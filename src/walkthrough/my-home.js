// "우리 집": the home the viewer goes back to from the first screen and the header, and the
// themes applied to it.
// Until homes can be registered, it is one of the demo plans, saved in this browser when a
// unit is opened or picked as the home for a 집들이. The default is 168C 확장형 (decided 11/16).
// `themes`: 집들이 themes can be laid out on this plan. Only the 112A plans for now; 168C is
// to be added to the 집들이 (house-tours) side.
export const HOMES = {
  expanded: { complex: '아크로리버파크', unit: '112A 확장형', label: '아크로리버파크 112A 확장형', themes: true },
  basic: { complex: '아크로리버파크', unit: '112A 기본형', label: '아크로리버파크 112A 기본형', themes: true },
  '168c-expanded': { complex: '아크로리버파크', unit: '168C 확장형', label: '아크로리버파크 168C 확장형' },
  '168c-basic': { complex: '아크로리버파크', unit: '168C 기본형', label: '아크로리버파크 168C 기본형' },
};
export const DEFAULT_HOME = '168c-expanded';
const KEY = 'cortex-my-home';
// When the default home changes, browsers that saved an earlier pick switch to the new default
// once (the earlier pick is kept under `${KEY}:before-${REVISION}`); later picks are respected.
const REVISION_KEY = 'cortex-my-home-revision';
// b: picks saved while the start screen still opened 112A (before 11/30 evening) reset to 168C once more.
const REVISION = '168c-20261130b';
export function homePlan(value) {
  const aliases = {
    '112a-basic-archisketch': 'basic', '112a-expanded-archisketch': 'expanded',
    '168c-basic-archisketch': '168c-basic', '168c-expanded-archisketch': '168c-expanded',
  };
  const key = aliases[value] || value;
  return Object.hasOwn(HOMES,key) ? key : null;
}
export const supportsHomeThemes = (value) => Boolean(HOMES[homePlan(value)]?.themes);

export function readHome() {
  try {
    if (localStorage.getItem(REVISION_KEY) !== REVISION) {
      const previous = localStorage.getItem(KEY);
      if (previous !== null) localStorage.setItem(`${KEY}:before-${REVISION}`, previous);
      localStorage.setItem(KEY, DEFAULT_HOME);
      localStorage.setItem(REVISION_KEY, REVISION);
    }
    return homePlan(localStorage.getItem(KEY)) || DEFAULT_HOME;
  } catch { return DEFAULT_HOME; /* storage unavailable */ }
}
export function myHomeUrl(page, { furniture = false } = {}) {
  const source = new URL(page);
  const url = new URL(source.pathname, source.origin);
  for (const key of ['serviceUrl', 'quality', 'test']) {
    if (source.searchParams.has(key)) url.searchParams.set(key, source.searchParams.get(key));
  }
  url.searchParams.set('studio', '1');
  url.searchParams.set('home', 'mine');
  url.searchParams.set('entry', 'overview');
  if (furniture) url.searchParams.set('furniture', '1');
  return url;
}
export function saveHome(home) {
  home = homePlan(home);
  if (!home) return;
  try { localStorage.setItem(KEY, home); localStorage.setItem(REVISION_KEY, REVISION); } catch { /* storage unavailable */ }
  document.dispatchEvent(new CustomEvent('cortex:home', { detail: home }));
}

// Themes applied to 우리 집, newest first, so they can be applied again: one entry per concept,
// plan and 집들이 it came from (changing the colors updates the entry).
const THEMES_KEY = 'cortex-theme-history';
export const THEMES_KEPT = 12;
export function readThemes() {
  try {
    const list = JSON.parse(localStorage.getItem(THEMES_KEY));
    return Array.isArray(list) ? list.filter((entry) => supportsHomeThemes(entry?.plan)) : [];
  } catch { return []; }
}
export function rememberTheme({ concept, palette, plan, tour = null }) {
  plan = homePlan(plan);
  if (!plan || !supportsHomeThemes(plan)) return;
  const same = (entry) => entry.concept === concept && entry.plan === plan && (entry.tour ?? null) === tour;
  const list = [{ concept, palette, plan, tour, at: Date.now() }, ...readThemes().filter((entry) => !same(entry))];
  try { localStorage.setItem(THEMES_KEY, JSON.stringify(list.slice(0, THEMES_KEPT))); } catch { /* storage unavailable */ }
  document.dispatchEvent(new CustomEvent('cortex:themes'));
}
