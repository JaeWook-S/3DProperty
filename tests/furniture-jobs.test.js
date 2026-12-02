import test from 'node:test';
import assert from 'node:assert/strict';
import { createFurnitureJobs } from '../src/walkthrough/furniture-jobs.js';

const id = (n) => String(n).repeat(32);
const asset = (n) => ({ asset_id: `${id(n)}-000`, title: `내 가구 · ${n}` });

// Timers the test fires by hand, and a session store the pollers can share.
function harness({ lists, jobs = {} }) {
  const timers = [], calls = [], completed = [], changes = [];
  const store = new Map();
  const options = {
    intervalMs: 3000,
    fetchJobs: async () => { calls.push('list'); const next = lists.shift(); if (next instanceof Error) throw next; return next; },
    fetchJob: async (jobId) => { calls.push(jobId); return jobs[jobId]; },
    onCompleted: (event) => completed.push(event),
    onChange: (list) => changes.push(list.map((job) => job.job_id)),
    setTimer: (callback, ms) => { timers.push({ callback, ms }); return timers.length; },
    clearTimer: () => {},
    storage: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) },
  };
  return { timers, calls, completed, changes, store, options };
}
const fire = async (timers) => { const timer = timers.shift(); await timer.callback(); };

test('polls every interval only while something waits or runs', async () => {
  const h = harness({ lists: [[{ job_id: id(1), status: 'running', stage: 'sam3' }], [{ job_id: id(1), status: 'failed', error: 'x' }]] });
  const jobs = createFurnitureJobs(h.options);
  await jobs.refresh();
  assert.equal(h.timers.length, 1);
  assert.equal(h.timers[0].ms, 3000);
  await fire(h.timers);
  assert.equal(h.timers.length, 0, 'only a failure is left: polling stops');
  assert.deepEqual(h.changes, [[id(1)], [id(1)]]);
});

test('a job that leaves the list finished with furniture is announced once, also across pollers', async () => {
  const finished = { job_id: id(2), status: 'completed', result: { generation: { status: 'completed', assets: [asset(2)] } } };
  const h = harness({ lists: [[{ job_id: id(2), status: 'running', stage: 'blender_export' }], [], [{ job_id: id(2), status: 'running' }], []],
    jobs: { [id(2)]: finished } });
  const jobs = createFurnitureJobs(h.options);
  await jobs.refresh();
  await fire(h.timers);
  assert.equal(h.completed.length, 1);
  assert.deepEqual(h.completed[0].assets, [asset(2)]);
  assert.equal(h.completed[0].job.job_id, id(2));
  // Another tab (same session store) sees the same job finish: no second notice.
  const other = createFurnitureJobs(h.options);
  await other.refresh();
  await fire(h.timers);
  assert.equal(h.completed.length, 1);
});

test('a job that leaves the list without furniture is not announced', async () => {
  const h = harness({ lists: [[{ job_id: id(3), status: 'queued', position: 1 }], []],
    jobs: { [id(3)]: { job_id: id(3), status: 'failed', error: 'SAM3 crashed' } } });
  const jobs = createFurnitureJobs(h.options);
  await jobs.refresh();
  await fire(h.timers);
  assert.equal(h.completed.length, 0);
});

test('a network error keeps the last list and tries again next interval', async () => {
  const h = harness({ lists: [[{ job_id: id(4), status: 'running' }], new Error('offline'), [{ job_id: id(4), status: 'running' }]] });
  const jobs = createFurnitureJobs(h.options);
  await jobs.refresh();
  await fire(h.timers);
  assert.deepEqual(jobs.jobs.map((job) => job.job_id), [id(4)]);
  assert.equal(h.timers.length, 1, 'retries after an error');
  await fire(h.timers);
  assert.deepEqual(h.calls.filter((call) => call === 'list').length, 3);
});

test('refreshing while a request is in flight runs one more request, not two at once', async () => {
  let release;
  const h = harness({ lists: [] });
  let inFlight = 0, peak = 0;
  h.options.fetchJobs = async () => { inFlight += 1; peak = Math.max(peak, inFlight); await new Promise((resolve) => { release = resolve; }); inFlight -= 1; return []; };
  const jobs = createFurnitureJobs(h.options);
  const first = jobs.refresh();
  const second = jobs.refresh();
  release(); await new Promise((resolve) => setImmediate(resolve));
  release(); await Promise.all([first, second]);
  assert.equal(peak, 1);
});

test('a list that cannot be read is reported, and the next good read clears it', async () => {
  const errors = [];
  const h = harness({ lists: [new Error('502'), []] });
  const jobs = createFurnitureJobs({ ...h.options, onError: (error) => errors.push(error?.message ?? null) });
  await jobs.refresh();
  assert.deepEqual(errors, ['502']);
  assert.deepEqual(h.changes, [], 'nothing is shown as an empty list while the server is unreachable');
  await jobs.refresh();
  assert.deepEqual(errors, ['502', null], 'a good read reports the server back');
  assert.deepEqual(h.changes, [[]]);
});
