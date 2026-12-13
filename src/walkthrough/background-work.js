// Background work that must not stall the user (2026-12-13, iPad). Furniture collision and shader
// warm-up run a few milliseconds at a time while the page is idle, and wait while a finger, a
// mouse button or a movement key is down (an orbit, a walk, a drag): on an iPad's CPU one long
// task in the middle of a gesture is a visible stall.

const pointers = new Set(), keys = new Set();
let lastInput = 0, wheelUntil = 0;
const now = () => globalThis.performance?.now() ?? Date.now();
// A gesture whose pointerup never arrived (the element went away, a system gesture took over)
// stops counting after this long without any pointer event.
const STUCK_MS = 15000;

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  const options = { capture: true, passive: true };
  window.addEventListener('pointerdown', (event) => { pointers.add(event.pointerId); lastInput = now(); }, options);
  window.addEventListener('pointermove', () => { if (pointers.size) lastInput = now(); }, options);
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (event) => { pointers.delete(event.pointerId); lastInput = now(); }, options);
  window.addEventListener('wheel', () => { wheelUntil = now() + 250; }, options);
  window.addEventListener('keydown', (event) => { if (!event.repeat) keys.add(event.code); lastInput = now(); }, options);
  window.addEventListener('keyup', (event) => { keys.delete(event.code); }, options);
  window.addEventListener('blur', () => { pointers.clear(); keys.clear(); });
}

/** True while the user is touching, clicking, scrolling or holding a key. */
export function userBusy() {
  const t = now();
  if (t < wheelUntil) return true;
  if ((pointers.size || keys.size) && t - lastInput < STUCK_MS) return true;
  return false;
}

/** Runs `callback(deadline)` when the page is idle; `deadline` is the time (performance.now) to stop by. */
export function whenIdle(callback, { slice = 5, timeout = 1000 } = {}) {
  if (typeof globalThis.requestIdleCallback === 'function') {
    return globalThis.requestIdleCallback((idle) => callback(now() + Math.max(1, Math.min(slice, idle.timeRemaining()))), { timeout });
  }
  // Safari has no requestIdleCallback: a short timer leaves room for frames between slices.
  return setTimeout(() => callback(now() + slice), 8);
}

/** Yielded by a step that is waiting on something else (the GPU): the slice ends early. */
export const WAIT = Symbol('wait');

/**
 * Drives `steps` (an iterator: each next() is a small piece of work; done ends it) in idle slices
 * of about `slice` ms, pausing while `busy()`. Resolves when the iterator is done.
 */
export function runInSlices(steps, { busy = userBusy, slice = 5, pause = 150 } = {}) {
  return new Promise((resolve, reject) => {
    const run = (deadline) => {
      if (busy()) { setTimeout(() => whenIdle(run, { slice }), pause); return; }
      try {
        for (;;) {
          const step = steps.next();
          if (step.done) { resolve(); return; }
          if (step.value === WAIT || now() >= deadline) break;
        }
      } catch (error) { reject(error); return; }
      whenIdle(run, { slice });
    };
    whenIdle(run, { slice });
  });
}
