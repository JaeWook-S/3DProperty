// iPad first-use stalls (2026-12-13): what each first interaction after a 집들이 costs on the main
// thread, measured in Chromium with touch emulation and a 4× slower CPU (an iPad's CPU is slower
// than a test machine). GPU timings are meaningless under SwiftShader, so this records signals
// that do not depend on the GPU:
//   - long tasks (count, total ms, longest) and the longest gaps between animation frames,
//   - shader programs and textures the renderer holds before/after the step (each one created
//     during an interaction is a compile or an upload, a stall on Safari),
//   - bytes downloaded during the step (GLB, images, other).
// Usage (dev server running: npm run dev):
//   node tools/perf/ipad-first-use.mjs [--throttle 4] [--out file.json] [--base http://127.0.0.1:5173]
// PW_EXECUTABLE=/path/to/chrome picks a browser other than Playwright's own (a cloud container).
import { chromium } from 'playwright';
import fs from 'node:fs';

const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const BASE = option('base', 'http://127.0.0.1:5173');
const THROTTLE = Number(option('throttle', '4'));
const OUT = option('out', null);
const SETTLE_MS = Number(option('settle', '2500'));
// --profile <regex>: record a CPU profile of each step whose name matches <regex> and print where its time went.
const PROFILE = option('profile', null);

const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true });
const page = await context.newPage();
await page.routeWebSocket('**/*', (socket) => socket.close());
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
await page.addInitScript(() => {
  window.__perf = { tasks: [], frames: [] };
  try {
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) window.__perf.tasks.push([entry.startTime, entry.duration]); }).observe({ type: 'longtask', buffered: true });
  } catch { /* no long task API */ }
  let last = 0;
  const tick = (now) => { if (last) window.__perf.frames.push([last, now - last]); last = now; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
const cdp = await context.newCDPSession(page);
await cdp.send('Network.enable');
const requests = new Map();
let bytes = { glb: 0, image: 0, other: 0, glbFiles: 0 };
cdp.on('Network.requestWillBeSent', ({ requestId, request }) => requests.set(requestId, request.url));
cdp.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
  const url = requests.get(requestId) ?? '', path = url.split('?')[0];
  if (/\.glb$/.test(path) && !url.includes('?import')) { bytes.glb += encodedDataLength; bytes.glbFiles++; }
  else if (/\.(webp|png|jpe?g|ktx2|avif)$/.test(path)) bytes.image += encodedDataLength;
  else bytes.other += encodedDataLength;
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const gl = () => page.evaluate(() => {
  const info = window.__surfaceMaterials?.renderer.info;
  return { programs: info?.programs?.length ?? 0, textures: info?.memory.textures ?? 0, geometries: info?.memory.geometries ?? 0, heapMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6) };
});
// One CDP session sends every touch (a touch left open by another session confuses the page's gestures).
async function fingers() {
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  return { down: (...p) => send('touchStart', p), move: (...p) => send('touchMove', p), up: () => send('touchEnd', []) };
}
async function tap(selector) {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) throw new Error(`${selector} is not visible`);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

const results = [];
async function step(name, run, { settle = SETTLE_MS } = {}) {
  const before = await gl();
  bytes = { glb: 0, image: 0, other: 0, glbFiles: 0 };
  await page.evaluate(() => { window.__perf.tasks.length = 0; window.__perf.frames.length = 0; window.__perf.start = performance.now(); });
  const profiling = PROFILE && new RegExp(PROFILE).test(name);
  if (profiling) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  const started = Date.now();
  await run();
  // What happened while the user acted (the gesture, the tap and its response) and what ran in the
  // idle time after it (background work such as warm-ups) are reported apart.
  const during = await gl();
  await page.evaluate(() => { window.__perf.end = performance.now(); });
  await sleep(settle);
  if (profiling) { const { profile } = await cdp.send('Profiler.stop'); console.log(name, JSON.stringify(summarize(profile))); }
  const wall = Date.now() - started;
  const perf = await page.evaluate(() => {
    const { start, end } = window.__perf;
    const tasks = window.__perf.tasks.filter(([at]) => at >= start), inside = tasks.filter(([at]) => at < end).map(([, duration]) => duration);
    const all = tasks.map(([, duration]) => duration);
    const gaps = window.__perf.frames.filter(([at]) => at >= start).map(([, gap]) => gap).sort((a, b) => b - a);
    const sum = (list) => Math.round(list.reduce((a, b) => a + b, 0));
    return { longTasks: all.length, longTaskMs: sum(all), longestTask: Math.round(Math.max(0, ...all)),
      duringTasks: inside.length, duringTaskMs: sum(inside), duringLongest: Math.round(Math.max(0, ...inside)),
      frameGaps: gaps.slice(0, 3).map(Math.round), frames: gaps.length };
  });
  const after = await gl();
  const row = { name, wallMs: wall, ...perf, ...(turned === null ? {} : { turned }), programs: `${before.programs}→${after.programs}`, newPrograms: after.programs - before.programs,
    duringPrograms: during.programs - before.programs, duringTextures: during.textures - before.textures,
    textures: `${before.textures}→${after.textures}`, newTextures: after.textures - before.textures, heapMB: after.heapMB,
    glbMB: +(bytes.glb / 1e6).toFixed(1), glbFiles: bytes.glbFiles, imageKB: Math.round(bytes.image / 1e3) };
  turned = null;
  results.push(row);
  console.log(JSON.stringify(row));
  return row;
}

// Self and inclusive time per function (ms), the 25 largest of each.
function summarize(profile) {
  const nodes = new Map(profile.nodes.map((node) => [node.id, node]));
  const parent = new Map();
  for (const node of profile.nodes) for (const child of node.children ?? []) parent.set(child, node.id);
  const self = new Map(), total = new Map();
  const label = (node) => { const f = node.callFrame; return `${f.functionName || '(anonymous)'} ${f.url.split('/').slice(-2).join('/').split('?')[0]}:${f.lineNumber + 1}`; };
  const deltas = profile.timeDeltas;
  profile.samples.forEach((id, i) => {
    const ms = (deltas[i + 1] ?? 0) / 1000;
    const leaf = nodes.get(id); self.set(label(leaf), (self.get(label(leaf)) ?? 0) + ms);
    const seen = new Set();
    for (let n = id; n !== undefined; n = parent.get(n)) { const key = label(nodes.get(n)); if (seen.has(key)) continue; seen.add(key); total.set(key, (total.get(key) ?? 0) + ms); }
  });
  const top = (map) => [...map].filter(([key]) => !/^\((idle|program|root)\)/.test(key)).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([key, ms]) => `${Math.round(ms)} ${key}`);
  // The longest busy stretches (no idle sample in between), each with the entry points (the
  // outermost function of each sample) and the functions that took its time.
  const entry = (id) => { let last = null; for (let n = id; n !== undefined; n = parent.get(n)) { const name = nodes.get(n).callFrame.functionName; if (name && name !== '(root)') last = n; } return last === null ? '(none)' : label(nodes.get(last)); };
  const stretches = [];
  let current = null, time = profile.startTime;
  profile.samples.forEach((id, i) => {
    time += profile.timeDeltas[i] ?? 0;
    const ms = (deltas[i + 1] ?? 0) / 1000, leaf = label(nodes.get(id));
    if (/^\(idle\)/.test(leaf)) { current = null; return; }
    if (!current) stretches.push(current = { start: time, ms: 0, entries: new Map(), leaves: new Map() });
    current.ms += ms;
    const e = entry(id); current.entries.set(e, (current.entries.get(e) ?? 0) + ms);
    current.leaves.set(leaf, (current.leaves.get(leaf) ?? 0) + ms);
  });
  const brief = (map) => [...map].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([key, ms]) => `${Math.round(ms)} ${key}`);
  const longest = stretches.sort((a, b) => b.ms - a.ms).slice(0, 5).map((s) => ({ ms: Math.round(s.ms), entries: brief(s.entries), leaves: brief(s.leaves) }));
  return { self: top(self), total: top(total), longest };
}
let turned = null;
async function orbit(ms = 3000) {
  const touch = await fingers();
  // A point the canvas itself receives (a floating panel such as Cortex AI may cover the middle).
  const [cx, cy] = await page.evaluate(() => {
    const canvas = document.querySelector('#viewport canvas'), box = canvas.getBoundingClientRect();
    for (const fy of [0.5, 0.4, 0.6, 0.3, 0.7]) for (const fx of [0.5, 0.4, 0.3, 0.6, 0.25, 0.7]) {
      const x = box.left + box.width * fx, y = box.top + box.height * fy;
      if (document.elementFromPoint(x, y) === canvas) return [x, y];
    }
    throw new Error('the 3D view is covered');
  });
  const pose = () => page.evaluate(() => [...window.__surfaceMaterials.camera.position.toArray(), ...window.__surfaceMaterials.camera.quaternion.toArray()]);
  const from = await pose();
  await touch.down([cx, cy]);
  const start = Date.now();
  for (let i = 0; Date.now() - start < ms; i++) { await touch.move([cx + 160 * Math.sin(i / 12), cy + 40 * Math.sin(i / 20)]); await sleep(33); }
  await touch.up();
  // Seen from straight above (the plan's top view) turning moves the camera hardly at all: compare its direction too.
  const to = await pose(), turn = 2 * Math.acos(Math.min(1, Math.abs(from[3] * to[3] + from[4] * to[4] + from[5] * to[5] + from[6] * to[6])));
  // Reported with the step: a view that did not turn drew nothing, so its numbers say nothing.
  turned = Math.hypot(to[0] - from[0], to[2] - from[2]) >= 0.05 || turn >= 0.05;
}
async function walk(ms = 3000) {
  await tap('#mode-tour');
  await page.waitForFunction(() => document.body.dataset.studioMode === 'tour', null, { timeout: 60000 });
  if (!(await page.evaluate(() => window.__walkthrough.getState().touchWalking))) await tap('#start').catch(() => {});
  await page.waitForFunction(() => window.__walkthrough.getState().touchWalking, null, { timeout: 60000 });
  const touch = await fingers();
  const box = await page.locator('.touch-stick').boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await touch.down([x, y]);
  const start = Date.now();
  // Forward, drifting left and right so the walker turns through the rooms instead of stopping at one wall.
  for (let i = 0; Date.now() - start < ms; i++) { await touch.move([x + 50 * Math.sin(i / 15), y - 80]); await sleep(33); }
  await touch.up();
}
async function leaveWalk() {
  await page.evaluate(() => window.__studio.setMode('overview'));
  await page.waitForFunction(() => document.body.dataset.studioMode === 'overview', null, { timeout: 60000 });
}
async function furnitureTab() {
  await tap('#mode-interior');
  await page.waitForFunction(() => document.body.dataset.studioMode === 'interior', null, { timeout: 60000 });
  await tap('[data-tab="furniture"]');
  // The list is done when every 집들이 card is in it (today: once all set GLBs have loaded) and has a thumbnail.
  await page.waitForFunction(() => {
    const cards = [...document.querySelectorAll('#ix-fn-grid .ix-card-furniture')];
    return cards.some((card) => card.dataset.kind === 'cmTeepee') && cards.every((card) => card.querySelector('.ix-thumb')?.style.backgroundImage);
  }, null, { timeout: 600000, polling: 500 });
}
async function cortex(text) {
  if (!(await page.locator('.cortex-ai-panel').isVisible())) await tap('#mode-cortex');
  const replies = await page.locator('.nl-log li.nl-msg').count();
  await page.locator('.nl-input').fill(text);
  await tap('.nl-send');
  await page.waitForFunction((n) => document.querySelectorAll('.nl-log li.nl-msg').length >= n + 2 && !document.querySelector('.nl-input').disabled, replies, { timeout: 120000 });
  return page.locator('.nl-log li.nl-msg').last().innerText();
}
async function apply(tour = 'hotel-condo', concept = 'hotel-minimal', palette = 'greige-terracotta') {
  await page.evaluate(([c, p, t]) => window.__concepts.apply(c, p, { tour: t }), [concept, palette, tour]);
  await page.waitForFunction((t) => window.__concepts.state().applied?.tour === t, tour, { timeout: 300000 });
}

await page.goto(`${BASE}/?studio=1&test=1&home=mine&entry=overview`);
await page.waitForFunction(() => window.__concepts && window.__walkthrough?.getState().variant === '168c-expanded-archisketch' && document.body.dataset.loadState === 'ready', null, { timeout: 180000 });
await sleep(3000);
if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
console.log(JSON.stringify({ quality: await page.evaluate(() => window.__walkthrough.getState().quality), throttle: THROTTLE, ...(await gl()) }));

const cold = {}, warm = {};
cold.apply = await step('(a) 집들이 적용 hotel-condo', () => apply());
cold.orbit = await step('(a) 첫 한 손가락 회전 3초', () => orbit());
// The same gesture again right away: the warm reference for an orbit.
cold.orbitAgain = await step('(a) 바로 이어 두 번째 회전 3초', () => orbit());
cold.walk = await step('(a) 첫 걷기 3초', () => walk());
await leaveWalk();
cold.furniture = await step('(b) 인테리어 → 가구 탭', () => furnitureTab(), { settle: 3000 });
cold.finish = await step('(c) Cortex AI 첫 마감 변경', async () => console.log(await cortex('거실 바닥을 헤링본 마루 라이트 오크로 바꿔줘')));
cold.add = await step('(c) Cortex AI 첫 가구 추가', async () => console.log(await cortex('거실에 의자 놔줘')));
await page.evaluate(() => window.__studio.setMode('overview'));
await sleep(1500);
warm.apply = await step('(d) 다시 적용 hotel-condo', () => apply('hotel-condo'));
warm.orbit = await step('(d) 회전 3초 (두 번째)', () => orbit());
warm.walk = await step('(d) 걷기 3초 (두 번째)', () => walk());
await leaveWalk();
warm.furniture = await step('(d) 인테리어 → 가구 탭 (두 번째)', () => furnitureTab(), { settle: 3000 });
warm.finish = await step('(d) Cortex AI 마감 변경 (두 번째)', async () => console.log(await cortex('침실 1 바닥을 헤링본 마루 라이트 오크로 바꿔줘')));
warm.add = await step('(d) Cortex AI 가구 추가 (두 번째)', async () => console.log(await cortex('거실에 의자 놔줘')));
console.log(JSON.stringify({ errors }));
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ throttle: THROTTLE, results, errors }, null, 2));
await browser.close();
