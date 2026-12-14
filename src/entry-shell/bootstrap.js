// This script runs synchronously in the document head, before the first paint.
(() => {
  const root = document.documentElement;
  const q = new URLSearchParams(location.search);
  const service = root.dataset.entryApp === 'service';
  const mapKeys = ['serviceView', 'locationId', 'address', 'lat', 'lon', 'building', 'floor', 'unit', 'mapLat', 'mapLon', 'mapZoom', 'sampleVariant', 'query', 'test'];
  const tourIds = /* TOUR_IDS */ [];
  let target = 'studio';
  let view = 'home';

  if (!service && q.get('serviceTour') === '1') {
    target = q.get('locationId') === 'inha-university' ? 'campus' : 'site-tour';
    view = 'site';
  } else if (service && q.get('furniture') === '1') {
    target = 'registration';
    view = 'furniture';
  } else if (service ? mapKeys.some(key => q.has(key)) : !q.has('studio') && ['map', 'site'].includes(q.get('serviceView'))) {
    target = 'map-service';
    const mode = q.get('serviceView');
    const residential = q.get('locationId') === 'acro-river-park';
    view = 'map';
    if (residential || q.get('locationId') === 'inha-university') {
      if (mode === 'site') view = 'site';
      if (mode === '3d' || mode === 'plan') {
        view = residential && (q.has('unit') || q.get('previewMode') === 'sample') ? (mode === '3d' ? 'viewer' : 'plan') : 'site';
      }
    }
  } else if (!service && q.get('studio') === '0') {
    view = 'viewer';
  } else if (q.get('tours') === 'all') {
    view = 'tours';
  } else if (tourIds.includes(q.get('tours'))) {
    view = 'tour-detail';
  } else if (q.get('home') === 'mine' || (!service && q.get('entry') === 'overview') || q.get('concept')) {
    view = q.get('home') === 'mine' && q.get('furniture') === '1' ? 'furniture' : 'my-home';
  }
  root.dataset.entryTarget = target;
  root.dataset.entryView = view;
  root.dataset.entryState = 'loading';
  // 12/13: 지도 앱 안의 3D 화면이면 화면 코드를 받기 시작했다고 지도 앱 로딩 틀에 알린다(진행률 10).
  if (window.parent !== window && ['site', 'viewer', 'my-home'].includes(view)) {
    try { parent.postMessage({ type: 'cortex:viewer-progress', percent: 10 }, new URL(document.referrer || location.href).origin); } catch {}
  }

  // Keep a retry available even if the entry module itself cannot be downloaded.
  window.addEventListener('error', event => {
    if (root.dataset.entryState === 'loading' && event.target?.tagName === 'SCRIPT' && event.target.type === 'module') {
      root.dataset.entryState = 'error';
      document.getElementById('entry-shell')?.setAttribute('aria-busy', 'false');
    }
  }, true);
})();
