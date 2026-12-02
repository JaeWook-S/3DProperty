// Background furniture jobs (가구 처리): one poller per page reads the server's shared job list.
// It polls only while something waits or runs. A job that leaves the list finished with furniture
// is announced once per browser session, even when several tabs watch the same server.
import { fetchFurnitureJob, fetchFurnitureJobs } from './furniture-registration.js';

const ACTIVE = new Set(['queued', 'running']);
const NOTIFIED_KEY = 'cortex.furniture.notified';

function sessionStore() {
  try { return globalThis.sessionStorage ?? null; } catch { return null; }
}

export function createFurnitureJobs({
  intervalMs = 3000, onChange = () => {}, onCompleted = () => {},
  // onError(error) when the list cannot be read (server off or unreachable); onError(null) once it can again.
  onError = () => {},
  fetchJobs = () => fetchFurnitureJobs(), fetchJob = (id) => fetchFurnitureJob(id),
  setTimer = (callback, ms) => setTimeout(callback, ms), clearTimer = (timer) => clearTimeout(timer),
  storage = sessionStore(),
} = {}) {
  let jobs = [], timer = null, running = null, again = false, failing = false;
  const notified = () => {
    try { return new Set(JSON.parse(storage?.getItem(NOTIFIED_KEY) ?? '[]')); } catch { return new Set(); }
  };
  const remember = (ids) => {
    try { storage?.setItem(NOTIFIED_KEY, JSON.stringify([...notified(), ...ids].slice(-200))); } catch { /* private mode */ }
  };
  const schedule = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
    if (jobs.some((job) => ACTIVE.has(job.status))) timer = setTimer(() => { timer = null; return refresh(); }, intervalMs);
  };

  async function announce(id) {
    let job;
    try { job = await fetchJob(id); } catch { return; }
    const assets = job?.status === 'completed' ? job.result?.generation?.assets ?? [] : [];
    const seen = notified(), fresh = assets.filter((asset) => asset?.asset_id && !seen.has(asset.asset_id));
    if (!fresh.length) return;
    remember(fresh.map((asset) => asset.asset_id));
    onCompleted({ job, assets: fresh });
  }

  async function poll() {
    let next;
    try {
      next = await fetchJobs();
    } catch (error) {
      // Keep what the screen shows; try again next interval while work was under way.
      failing = true;
      onError(error);
      if (timer === null && jobs.some((job) => ACTIVE.has(job.status))) timer = setTimer(() => { timer = null; return refresh(); }, intervalMs);
      return;
    }
    if (failing) { failing = false; onError(null); }
    const listed = new Set(next.map((job) => job.job_id));
    const left = jobs.filter((job) => ACTIVE.has(job.status) && !listed.has(job.job_id)).map((job) => job.job_id);
    jobs = next;
    onChange(jobs);
    schedule();
    for (const id of left) await announce(id);
  }

  /** Read the list now (after a registration, when 가구 처리 opens). One request at a time. */
  function refresh() {
    if (running) { again = true; return running; }
    running = (async () => {
      do { again = false; await poll(); } while (again);
    })().finally(() => { running = null; });
    return running;
  }

  return {
    refresh, start: refresh,
    stop() { if (timer !== null) clearTimer(timer); timer = null; },
    get jobs() { return jobs; },
  };
}
