// Gallery, tour previews and furniture processing share the studio underneath.
// Each menu selection creates one entry, even when it replaces another menu.
export function openStudioPage({ tour = null, preview = null, furniture = false } = {}, { replace = false } = {}) {
  window.dispatchEvent(new Event('cortex:save-studio-screen'));
  const url = new URL(location.href);
  if (tour) url.searchParams.set('tours', tour);
  else url.searchParams.delete('tours');
  if (furniture) url.searchParams.set('view', 'furniture');
  else if (url.searchParams.get('view') === 'furniture') url.searchParams.delete('view');
  const state = { ...history.state };
  const previous = state.tourPreview;
  if (url.href === location.href && previous?.id === preview?.id && previous?.plan === preview?.plan && previous?.room === preview?.room) return;
  if (preview) state.tourPreview = preview;
  else delete state.tourPreview;
  if (replace) delete state.overlayBack;
  else state.overlayBack = true;
  history[replace ? 'replaceState' : 'pushState'](state, '', url);
  window.dispatchEvent(new Event('cortex:studio-page'));
}

/** True while the gallery, a 집들이 or 가구 처리 covers the studio (the studio keeps its mode underneath). */
export const studioPageOpen = () => Boolean(document.body.dataset.tours || document.body.dataset.furnitureProcessing);

export function backFromStudioPage(fallback) {
  if (!history.state?.overlayBack) {
    fallback();
    return Promise.resolve();
  }
  return new Promise(resolve => {
    window.addEventListener('popstate', resolve, { once: true });
    history.back();
  });
}
