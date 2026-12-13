import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, copyFile, chmod, symlink, writeFile, readFile, rm, access, realpath } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';

const root = new URL('../', import.meta.url);
// The team's checkout lives under a Korean path. macOS keeps it on disk in one Unicode form (NFD)
// while a path typed in Terminal is often the other (NFC); both open the same folder.
const KOREAN = '인하대_학업';
// An `occupied` listener whose folder is the launcher's own folder, as lsof reports it.
const SELF = Symbol('launcher folder');

async function fixture(t, { mode = 'healthy', config = true, localPort = 8000, remotePort = 8000, llmHost = '', occupied = {}, args = [], env = {}, korean = false } = {}) {
  const base = await mkdtemp(join(tmpdir(), '3dproperty-launcher-'));
  let directory = base, launchFrom = base;
  if (korean) {
    directory = join(base, KOREAN.normalize('NFD'));
    launchFrom = join(base, KOREAN.normalize('NFC'));
    await mkdir(directory);
    if (!existsSync(launchFrom)) {
      await rm(base, { recursive: true, force: true });
      t.skip('this file system does not treat the two Unicode spellings as one folder');
      return null;
    }
  }
  const bin = join(directory, 'bin');
  const state = join(directory, 'state');
  await mkdir(bin);
  await mkdir(state);
  await copyFile(new URL('start.sh', root), join(directory, 'start.sh'));
  const fake = join(bin, 'launcher-command.cjs');
  await copyFile(new URL('tests/fixtures/launcher-command.cjs', root), fake);
  await chmod(fake, 0o755);
  for (const command of ['ssh', 'curl', 'lsof', 'npm', 'ipconfig']) await symlink(fake, join(bin, command));
  for (const app of ['', 'apps/web']) {
    const modules = join(directory, app, 'node_modules/.bin');
    await mkdir(modules, { recursive: true });
    await symlink(fake, join(modules, 'vite'));
  }
  if (config) {
    const service = join(directory, 'services/furniture_pipeline');
    await mkdir(service, { recursive: true });
    const pem = join(directory, 'test.pem');
    await writeFile(pem, 'fake test key (never used by SSH)');
    await writeFile(join(service, 'runyour.env'), `RUNYOUR_HOST=test.invalid\nRUNYOUR_USER=ubuntu\nRUNYOUR_PEM="${pem}"\nRUNYOUR_LOCAL_API_PORT=${localPort}\nRUNYOUR_REMOTE_API_PORT=${remotePort}\nRUNYOUR_LLM_HOST=${llmHost}\n`);
  }
  const occupants = {};
  for (const [port, value] of Object.entries(occupied)) {
    const { body, cwd, address, live } = typeof value === 'string' ? { body: value } : value;
    // A live occupant is a real idle process, so a launcher that stops it can be seen to.
    const process_ = live ? spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' }) : null;
    occupants[port] = { pid: process_?.pid ?? 2147483000, process: process_ };
    const entry = { pid: occupants[port].pid, body, address, cwd: cwd === SELF ? await realpath(directory) : cwd };
    await writeFile(join(state, `port-${port}.json`), JSON.stringify(entry));
  }
  let output = '';
  const child = spawn('/bin/bash', [join(launchFrom, 'start.sh'), ...args], {
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, TEST_LAUNCHER_STATE: state, TEST_LAUNCHER_MODE: mode, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  const finished = new Promise(resolve => child.on('close', (code, signal) => resolve({ code, signal })));
  const trace = async () => (await readFile(join(state, 'trace.jsonl'), 'utf8').catch(() => '')).trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
  const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
  async function stop(signal = 'SIGTERM') {
    if (child.exitCode === null && child.signalCode === null) child.kill(signal);
    const result = await Promise.race([finished, pause(5000).then(() => { throw new Error(`Launcher did not stop:\n${output}`); })]);
    return result;
  }
  t.after(async () => {
    await stop();
    // Each fake npm also forks a worker; cleanup must remove grandchildren.
    for (const entry of await trace()) {
      if (entry.worker_pid && alive(entry.worker_pid)) {
        process.kill(entry.worker_pid, 'SIGKILL');
        assert.fail(`Launcher orphaned worker ${entry.worker_pid}`);
      }
    }
    for (const { process: occupant } of Object.values(occupants)) occupant?.kill('SIGKILL');
    await rm(base, { recursive: true, force: true });
  });
  async function started() {
    const deadline = Date.now() + 12000;
    while (Date.now() < deadline) {
      // The launcher's last startup line; the summary (tablet address, preview-only notice) comes before it.
      if (output.includes('bash start.sh --stop 으로 끕니다')) return;
      if (child.exitCode !== null) assert.fail(`Launcher exited ${child.exitCode}:\n${output}`);
      await pause(40);
    }
    assert.fail(`Launcher startup timed out:\n${output}`);
  }
  // A launcher expected to exit on its own; one that keeps running fails instead of hanging the suite.
  const exited = () => Promise.race([finished, pause(12000).then(() => assert.fail(`Launcher kept running:\n${output}`))]);
  return { child, directory, state, trace, stop, started, finished, exited, occupants, output: () => output };
}

test('launcher checks GPU API, starts one tunnel and two webs, and Ctrl+C cleans process groups', async t => {
  const f = await fixture(t, { localPort: 8999, remotePort: 8123 });
  await f.started();
  const trace = await f.trace();
  const probes = trace.filter(entry => entry.command === 'ssh' && !entry.args.includes('-N'));
  const tunnels = trace.filter(entry => entry.command === 'ssh' && entry.args.includes('-N'));
  assert.equal(probes.length, 1);
  assert.match(probes[0].args.at(-1), /127\.0\.0\.1:8123\/health/);
  assert.equal(tunnels.length, 1);
  assert.ok(tunnels[0].args.includes('127.0.0.1:8999:127.0.0.1:8123'));
  assert.deepEqual(trace.filter(entry => entry.service).map(({ service, measurement, target }) => ({ service, measurement, target })), [
    { service: 'viewer', measurement: '1', target: 'http://127.0.0.1:8999' },
    { service: 'web', measurement: '1', target: 'http://127.0.0.1:8999' },
  ]);
  assert.equal((await f.stop('SIGINT')).code, 130);
  for (const port of [8999, 5173, 5185]) await assert.rejects(access(join(f.state, `port-${port}.json`)));
});

for (const mode of ['unreachable', 'not-ready', 'tunnel-fails']) {
  test(`launcher ${mode}: preserves both webs in preview-only mode`, async t => {
    const f = await fixture(t, { mode });
    await f.started();
    const trace = await f.trace();
    const webs = trace.filter(entry => entry.service);
    assert.equal(webs.length, 2);
    assert.ok(webs.every(entry => entry.measurement === '0'));
    assert.match(f.output(), /웹 전용 모드/);
    if (mode !== 'tunnel-fails') assert.equal(trace.filter(entry => entry.command === 'ssh' && entry.args.includes('-N')).length, 0);
  });
}

test('launcher without SSH configuration still starts both webs and never invokes SSH', async t => {
  const f = await fixture(t, { config: false });
  await f.started();
  const trace = await f.trace();
  assert.equal(trace.filter(entry => entry.command === 'ssh').length, 0);
  assert.deepEqual(trace.filter(entry => entry.service).map(entry => entry.measurement), ['0', '0']);
});

test('a lost tunnel is retired while both local webs stay running', async t => {
  const f = await fixture(t);
  await f.started();
  const tunnel = (await f.trace()).find(entry => entry.command === 'ssh' && entry.args.includes('-N'));
  process.kill(tunnel.pid, 'SIGTERM');
  const deadline = Date.now() + 5000;
  while (!f.output().includes('[연결 해제]') && Date.now() < deadline) await pause(40);
  assert.match(f.output(), /\[연결 해제\]/);
  assert.equal(f.child.exitCode, null);
  for (const port of [5173, 5185]) await access(join(f.state, `port-${port}.json`));
});

test('launcher connects the Cortex AI server when RUNYOUR_LLM_HOST is set', async t => {
  const f = await fixture(t, { llmHost: 'llm.invalid' });
  await f.started();
  const trace = await f.trace();
  const probes = trace.filter(entry => entry.command === 'ssh' && !entry.args.includes('-N'));
  const tunnels = trace.filter(entry => entry.command === 'ssh' && entry.args.includes('-N'));
  assert.equal(probes.length, 2);
  assert.match(probes[1].args.at(-1), /127\.0\.0\.1:8001\/v1\/models/);
  assert.equal(probes[1].args.at(-2), 'ubuntu@llm.invalid');
  assert.equal(tunnels.length, 2);
  assert.ok(tunnels[1].args.includes('127.0.0.1:8001:127.0.0.1:8001'));
  assert.equal(tunnels[1].args.at(-1), 'ubuntu@llm.invalid');
  assert.deepEqual(trace.filter(entry => entry.service).map(({ measurement, nl, nlTarget }) => ({ measurement, nl, nlTarget })), [
    { measurement: '1', nl: 'local', nlTarget: 'http://127.0.0.1:8001' },
    { measurement: '1', nl: 'local', nlTarget: 'http://127.0.0.1:8001' },
  ]);
  assert.match(f.output(), /Cortex AI: LLM 서버 연결됨/);
  assert.equal((await f.stop('SIGINT')).code, 130);
  for (const port of [8000, 8001, 5173, 5185]) await assert.rejects(access(join(f.state, `port-${port}.json`)));
});

test('without RUNYOUR_LLM_HOST the chat keeps its fake model and no LLM tunnel opens', async t => {
  const f = await fixture(t);
  await f.started();
  const trace = await f.trace();
  assert.equal(trace.filter(entry => entry.command === 'ssh' && entry.args.at(-1).includes('/v1/models')).length, 0);
  assert.ok(trace.filter(entry => entry.service).every(entry => entry.nl === null));
  assert.doesNotMatch(f.output(), /Cortex AI/);
});

test('an unreachable Cortex AI server keeps the fake model and the furniture tunnel', async t => {
  const f = await fixture(t, { llmHost: 'llm.invalid', mode: 'llm-unreachable' });
  await f.started();
  const trace = await f.trace();
  assert.equal(trace.filter(entry => entry.command === 'ssh' && entry.args.includes('-N')).length, 1);
  assert.ok(trace.filter(entry => entry.service).every(entry => entry.measurement === '1' && entry.nl === null));
  assert.match(f.output(), /LLM 서버 연결 실패, 가짜 모델/);
});

test('a lost Cortex AI tunnel is retired while the webs and furniture tunnel stay running', async t => {
  const f = await fixture(t, { llmHost: 'llm.invalid' });
  await f.started();
  const tunnel = (await f.trace()).find(entry => entry.command === 'ssh' && entry.args.includes('127.0.0.1:8001:127.0.0.1:8001'));
  process.kill(tunnel.pid, 'SIGTERM');
  const deadline = Date.now() + 5000;
  while (!f.output().includes('[연결 해제] LLM') && Date.now() < deadline) await pause(40);
  assert.match(f.output(), /\[연결 해제\] LLM/);
  assert.equal(f.child.exitCode, null);
  for (const port of [8000, 5173, 5185]) await access(join(f.state, `port-${port}.json`));
});

test('a newly rented server whose host key is unknown gets a one-time SSH hint', async t => {
  const f = await fixture(t, { mode: 'unknown-host' });
  await f.started();
  assert.match(f.output(), /처음 접속하는 서버면/);
  assert.match(f.output(), /ssh -i ".*test\.pem" -p 22 ubuntu@test\.invalid/);
  assert.match(f.output(), /웹 전용 모드/);
});

test('launcher reuses healthy existing services and does not remove them on shutdown', async t => {
  const occupied = { 8000: 'api', 5173: '<div id="viewport">', 5185: '<button id="map-service">' };
  const f = await fixture(t, { occupied });
  await f.started();
  const trace = await f.trace();
  assert.equal(trace.filter(entry => entry.command === 'npm').length, 0);
  assert.equal(trace.filter(entry => entry.command === 'ssh' && entry.args.includes('-N')).length, 0);
  await f.stop();
  for (const [port, body] of Object.entries(occupied)) {
    assert.equal(JSON.parse(await readFile(join(f.state, `port-${port}.json`), 'utf8')).body, body);
  }
});

test('an unrelated API port is untouched and the launcher falls back to web-only', async t => {
  const f = await fixture(t, { occupied: { 8000: 'unrelated service' } });
  await f.started();
  const trace = await f.trace();
  assert.equal(trace.filter(entry => entry.command === 'ssh' && entry.args.includes('-N')).length, 0);
  assert.ok(trace.filter(entry => entry.service).every(entry => entry.measurement === '0'));
  await f.stop();
  await access(join(f.state, 'port-8000.json'));
});

test('an unrelated web port aborts safely and cleans only newly launched processes', async t => {
  const f = await fixture(t, { occupied: { 5185: 'unrelated service' } });
  const result = await f.finished;
  assert.equal(result.code, 1, f.output());
  assert.match(f.output(), /포트 5185/);
  await access(join(f.state, 'port-5185.json'));
  for (const port of [8000, 5173]) await assert.rejects(access(join(f.state, `port-${port}.json`)));
});

// 2026-12-13: a server started from this folder was called "another folder" (and --stop left it
// running) because the Korean path was compared as text: typed NFC vs lsof's on-disk NFD, and
// lsof escapes non-ASCII names outright when the shell locale is not UTF-8.
for (const [locale, LANG] of [['a UTF-8', 'en_US.UTF-8'], ['the C', 'C']]) {
  test(`a server this folder started is recognised under a Korean path in ${locale} locale`, async t => {
    const occupied = { 5173: { body: '<div id="viewport">', cwd: SELF }, 5185: { body: '<button id="map-service">', cwd: SELF } };
    const f = await fixture(t, { korean: true, occupied, env: { LANG, LC_ALL: '', LC_CTYPE: '' } });
    if (!f) return;
    await f.started();
    assert.equal((await f.trace()).filter(entry => entry.command === 'npm').length, 0);
    assert.doesNotMatch(f.output(), /다른 폴더/);
  });
}

test('--stop stops a server this folder left running under a Korean path', async t => {
  const f = await fixture(t, { korean: true, args: ['--stop'], occupied: { 5173: { body: '<div id="viewport">', cwd: SELF, live: true } }, env: { LANG: 'C', LC_ALL: '', LC_CTYPE: '' } });
  if (!f) return;
  const result = await f.exited();
  assert.equal(result.code, 0, f.output());
  assert.match(f.output(), /\[포트 5173\] 이 폴더에서 띄운 서버를 껐습니다/);
  const { process: occupant } = f.occupants[5173];
  const deadline = Date.now() + 3000;
  while (occupant.exitCode === null && occupant.signalCode === null && Date.now() < deadline) await pause(40);
  assert.equal(occupant.signalCode, 'SIGTERM');
});

test('--stop leaves a server from another folder running', async t => {
  const f = await fixture(t, { args: ['--stop'], occupied: { 5173: { body: '<div id="viewport">', cwd: tmpdir(), live: true } } });
  const result = await f.exited();
  assert.equal(result.code, 0, f.output());
  assert.match(f.output(), /\[포트 5173\] 다른 곳/);
  await pause(200);
  assert.equal(f.occupants[5173].process.exitCode, null);
});

// 2026-12-13: `bash start.sh` stays PC-only; `bash start.sh --mobile` also opens both webs to the
// Wi-Fi for a tablet, with the same GPU-server checks and fallbacks.
test('plain launcher keeps both webs on this Mac only', async t => {
  const f = await fixture(t, { env: { TEST_LAUNCHER_LAN: '192.168.0.10' } });
  await f.started();
  assert.deepEqual((await f.trace()).filter(entry => entry.service).map(entry => entry.script), ['dev', 'dev']);
  assert.doesNotMatch(f.output(), /태블릿/);
});

test('--mobile opens both webs to the Wi-Fi, keeps the GPU services and prints the tablet address', async t => {
  const f = await fixture(t, { args: ['--mobile'], llmHost: 'llm.invalid', env: { TEST_LAUNCHER_LAN: '192.168.0.10' } });
  await f.started();
  assert.deepEqual((await f.trace()).filter(entry => entry.service).map(({ service, script, measurement, nl }) => ({ service, script, measurement, nl })), [
    { service: 'viewer', script: 'dev:mobile', measurement: '1', nl: 'local' },
    { service: 'web', script: 'dev:mobile', measurement: '1', nl: 'local' },
  ]);
  assert.match(f.output(), /태블릿\(같은 Wi-Fi\): http:\/\/192\.168\.0\.10:5185\//);
  assert.equal((await f.stop('SIGINT')).code, 130);
  for (const port of [8000, 8001, 5173, 5185]) await assert.rejects(access(join(f.state, `port-${port}.json`)));
});

test('--mobile without a GPU server still opens the webs to the Wi-Fi in preview-only mode', async t => {
  const f = await fixture(t, { args: ['--mobile'], mode: 'unreachable', env: { TEST_LAUNCHER_LAN: '192.168.0.10' } });
  await f.started();
  assert.deepEqual((await f.trace()).filter(entry => entry.service).map(({ script, measurement }) => [script, measurement]), [['dev:mobile', '0'], ['dev:mobile', '0']]);
  assert.match(f.output(), /웹 전용 모드/);
  assert.match(f.output(), /http:\/\/192\.168\.0\.10:5185\//);
});

test('--mobile without a Wi-Fi address still starts and says where to find it', async t => {
  const f = await fixture(t, { args: ['--mobile'] });
  await f.started();
  assert.match(f.output(), /Wi-Fi 주소를 찾지 못했습니다/);
});

test('--mobile does not reuse a server that only this Mac can reach', async t => {
  const f = await fixture(t, { args: ['--mobile'], occupied: { 5173: { body: '<div id="viewport">', address: '127.0.0.1' } } });
  const result = await f.exited();
  assert.equal(result.code, 1, f.output());
  assert.match(f.output(), /이 Mac에서만 열려/);
  await access(join(f.state, 'port-5173.json'));
});

test('plain launcher does not reuse a server that is open to the Wi-Fi', async t => {
  const f = await fixture(t, { occupied: { 5173: { body: '<div id="viewport">', address: '*' } } });
  const result = await f.exited();
  assert.equal(result.code, 1, f.output());
  assert.match(f.output(), /Wi-Fi에도 열려/);
  await access(join(f.state, 'port-5173.json'));
});

test('an unknown option prints the usage, including --mobile', async t => {
  const f = await fixture(t, { args: ['--tablet'] });
  const result = await f.exited();
  assert.equal(result.code, 1);
  assert.match(f.output(), /사용법: bash start\.sh \[--mobile \| --stop\]/);
});
