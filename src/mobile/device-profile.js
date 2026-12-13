// Which device the viewer runs on, for what it loads and how hard it renders (2026-12-13).
// A touch tablet or phone (iPad Safari: no hover, coarse pointer) gets the lighter 집들이 GLBs
// (<name>.mobile.glb) and starts at the light quality; a laptop keeps the full files and balanced.

/** The same media query src/concepts/concepts.css uses for touch-only rules. */
export const TOUCH_QUERY = '(hover: none) and (pointer: coarse)';
const QUALITIES = ['light', 'balanced', 'high', 'ultra'];

export function isTouchDevice(win = globalThis) {
  return Boolean(win.matchMedia?.(TOUCH_QUERY).matches);
}

/** 'mobile' or 'full' 집들이 GLBs. `?assets=mobile|full` overrides the device (for testing). */
export function tourAssetSet({ search = globalThis.location?.search ?? '', touch = isTouchDevice() } = {}) {
  const forced = new URLSearchParams(search).get('assets');
  if (forced === 'mobile' || forced === 'full') return forced;
  return touch ? 'mobile' : 'full';
}

/** The quality a page starts at when neither the URL nor the user chose one. */
export function defaultQuality({ touch = isTouchDevice() } = {}) {
  return touch ? 'light' : 'balanced';
}

/** A valid `quality` from the URL (the user's or a link's choice), else the device default. */
export function initialQuality(params, { touch = isTouchDevice() } = {}) {
  const requested = params.get('quality');
  return QUALITIES.includes(requested) ? requested : defaultQuality({ touch });
}
