// 가구 처리: register furniture and watch the server make it, from the top menu.
// The list is the server's (shared by everyone on that GPU server). A finished piece leaves the
// list, lands in 우리 집 인테리어 → 가구 → 내 가구, and a notice offers [우리 집에 놓기].
import './furniture-form.css';
import './furniture-processing.css';
import { displayText } from '../display-text.js';
import { backFromStudioPage, openStudioPage } from '../house-tours/page-route.js';
import { bindFurnitureForm } from './furniture-dialog.js';
import { createFurnitureJobs } from './furniture-jobs.js';
import { createFurnitureBuildVisual, createFurnitureDemoJobs } from './furniture-demo.js';
import { dismissFurnitureJob, fetchFurnitureJob, fetchFurnitureJobs, furnitureFormMarkup, furnitureStageLabel, setupFurnitureRegistrationForm } from './furniture-registration.js';

const FORM_IDS = { pick: 'fp-pick', input: 'fp-file', preview: 'fp-preview', name: 'fp-name', metadata: 'fp-metadata',
  dimensions: 'fp-dimensions', submit: 'fp-submit', status: 'fp-status' };
const STEPS = { measure: ['치수 추정', '재질 추정', '가구 3D 생성'], dimensions_text: ['재질 추정', '가구 3D 생성'] };
const STEP_OF = { '치수 추정 중': '치수 추정', '재질 추정 중': '재질 추정', '가구 3D 생성 중': '가구 3D 생성' };

function element(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'text') node.textContent = displayText(value);
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.filter(Boolean));
  return node;
}

const SERVER_OFF = '가구 처리 서버가 꺼져 있어요. 서버가 켜져야 가구를 등록하고 처리할 수 있어요.';
const SERVER_UNREACHABLE = '가구 처리 서버에 연결할 수 없어요. 서버가 꺼져 있는지 확인해 주세요.';

/**
 * hooks: ui (studio root), furnitureEvents ({submitted}), installGenerated(assets), placeGenerated(asset),
 * measurementEnabled (false: the menu stays, 처리 중 says the server is off, and nothing asks the server).
 */
export function createFurnitureProcessing({ ui, furnitureEvents, installGenerated = async () => {}, placeGenerated = async () => false,
  measurementEnabled = import.meta.env?.VITE_FURNITURE_MEASUREMENT_ENABLED !== '0', jobsOptions = {} }) {
  const header = ui.querySelector('.studio-header');
  const badge = element('span', { class: 'nav-badge', hidden: true, 'aria-hidden': 'true' });
  const navButton = element('button', { type: 'button', id: 'nav-furniture', onclick: () => open() }, '가구 처리', badge);
  header.querySelector('nav')?.append(navButton);

  const list = element('ul', { class: 'fp-list', 'aria-live': 'polite' });
  const empty = element('p', { class: 'fp-empty', text: '처리 중인 가구가 없어요.' });
  const offline = element('p', { class: 'fp-offline', role: 'alert', hidden: true });
  const count = element('span', { class: 'fp-count' });
  const register = element('section', { class: 'fp-register', 'aria-labelledby': 'fp-register-title' },
    element('h2', { id: 'fp-register-title', text: '가구 등록' }));
  register.insertAdjacentHTML('beforeend', furnitureFormMarkup(FORM_IDS));
  const page = element('section', { id: 'furniture-processing', hidden: true },
    element('div', { class: 'fp-inner' },
      element('button', { type: 'button', class: 'fp-back', text: '← 이전 화면',
        onclick: () => backFromStudioPage(() => openStudioPage({}, { replace: true })) }),
      element('h1', { id: 'fp-title', tabindex: '-1', text: '가구 처리' }),
      element('p', { class: 'fp-lead', text: '사진과 치수를 넣어 등록하면 서버에서 차례로 만들어요. 다 만들어지면 우리 집 인테리어의 내 가구에 생겨요.' }),
      register,
      element('section', { class: 'fp-queue', 'aria-labelledby': 'fp-list-title' },
        element('h2', { id: 'fp-list-title' }, '처리 중 ', count), offline, list, empty)));
  ui.append(page);
  const toast = element('div', { id: 'furniture-ready-toast', role: 'status', hidden: true });
  ui.append(toast);

  // 12/14 데모: 미리 처리한 가구 사진은 서버 대신 앱 안의 실제 처리 결과로 같은 목록에 나온다(furniture-demo.js).
  const demoJobs = jobsOptions.demoJobs ?? createFurnitureDemoJobs();
  const demoReady = demoJobs.enabled;
  // Without the server there is nothing to read: 처리 중 says so and no request is made.
  const jobs = measurementEnabled || demoReady
    ? createFurnitureJobs({ intervalMs: 1500, ...jobsOptions, onChange: render, onCompleted: completed, onError: unreachable,
      fetchJobs: async () => {
        const demo = demoJobs.list();
        if (!measurementEnabled) return demo;
        try { return [...await (jobsOptions.fetchJobs ?? fetchFurnitureJobs)(), ...demo]; } catch (error) { if (demo.length) return demo; throw error; }
      },
      fetchJob: async (id) => demoJobs.get(id) ?? (jobsOptions.fetchJob ?? fetchFurnitureJob)(id) })
    : { refresh: async () => {}, start() {}, get jobs() { return []; } };
  setupFurnitureRegistrationForm(bindFurnitureForm(page, FORM_IDS), { onSubmitted: () => jobs.refresh(), measurementEnabled,
    demo: demoReady ? (file) => demoJobs.submit(file) : null });
  furnitureEvents.submitted = () => jobs.refresh();
  if (!measurementEnabled && !demoReady) showOffline(SERVER_OFF);

  function showOffline(text) {
    if (offline.textContent !== text) offline.textContent = text;
    offline.hidden = !text;
    empty.hidden = Boolean(text) || jobs.jobs.length > 0;
  }
  function unreachable(error) { showOffline(error ? SERVER_UNREACHABLE : ''); }

  function steps(job, label) {
    const names = STEPS[job.mode] ?? STEPS.measure, current = STEP_OF[label];
    const at = names.indexOf(current);
    return element('ol', { class: 'fp-steps', 'aria-hidden': 'true' }, ...names.map((name, index) =>
      element('li', { 'data-state': job.status === 'queued' || at < 0 ? 'todo' : index < at ? 'done' : index === at ? 'current' : 'todo', text: name })));
  }
  // 예시 작업의 처리 장면(재질 읽기, 뼈대, 3D가 차오르는 모습). 목록을 새로 그려도 같은 장면을 옮겨 붙인다.
  const visuals = new Map();
  function visualFor(job) {
    if (!job.demo || job.status === 'failed') return null;
    if (!visuals.has(job.job_id)) visuals.set(job.job_id, createFurnitureBuildVisual(job.demo));
    return visuals.get(job.job_id).element;
  }
  function item(job) {
    const label = furnitureStageLabel(job), failed = job.status === 'failed';
    return element('li', { class: 'fp-job', 'data-job-id': job.job_id, 'data-status': job.status },
      element('img', { src: job.image_url, alt: `${job.filename ?? '가구'} 사진`, loading: 'lazy' }),
      element('div', { class: 'fp-job-body' },
        element('strong', { class: 'fp-name', text: job.filename ?? '가구 사진' }),
        element('span', { class: 'fp-mode', text: job.mode === 'dimensions_text' ? '치수 직접 입력' : '사진에서 치수 추정' }),
        element('span', { class: 'fp-stage', text: failed ? `실패: ${job.error || '이유를 알 수 없어요.'}` : label }),
        failed ? null : steps(job, label)),
      failed ? element('button', { type: 'button', class: 'fp-dismiss', text: '지우기', onclick: () => dismiss(job.job_id) }) : null,
      visualFor(job));
  }
  function render(current) {
    const active = current.filter((job) => job.status === 'queued' || job.status === 'running').length;
    badge.textContent = active ? String(active) : '';
    badge.hidden = active === 0;
    navButton.setAttribute('aria-label', active ? `가구 처리, ${active}개 처리 중` : '가구 처리');
    count.textContent = current.length ? String(current.length) : '';
    list.replaceChildren(...current.map(item));
    const listed = new Set(current.map((job) => job.job_id));
    for (const [id, visual] of visuals) if (!listed.has(id)) { visual.dispose(); visuals.delete(id); }
    empty.hidden = current.length > 0 || !offline.hidden;
  }
  async function dismiss(id) {
    try { await dismissFurnitureJob(id); } catch { /* the next refresh shows it again */ }
    await jobs.refresh();
  }

  let toastTimer;
  async function completed({ assets }) {
    try { await installGenerated(assets); } catch { /* the notice still offers to place it */ }
    const asset = assets[0];
    toast.replaceChildren(
      element('div', { class: 'fr-toast-text' }, element('strong', { text: '새 가구가 완성됐어요' }), element('span', { text: asset.title })),
      element('button', { type: 'button', class: 'fp-place', text: '우리 집에 놓기', onclick: () => {
        closeToast(); return placeGenerated(asset); } }),
      element('button', { type: 'button', class: 'fp-toast-close', 'aria-label': '알림 닫기', text: '닫기', onclick: closeToast }));
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(closeToast, 20000);
  }
  function closeToast() { toast.hidden = true; clearTimeout(toastTimer); }

  // --- routing: ?view=furniture opens the page; other menu items close it -----------------
  function open() { openStudioPage({ furniture: true }); }
  function display() {
    if (!page.hidden) return;
    page.hidden = false;
    document.body.dataset.furnitureProcessing = 'open';
    navButton.setAttribute('aria-current', 'page');
    jobs.refresh();
    page.querySelector('#fp-title').focus({ preventScroll: true });
  }
  function close() {
    if (page.hidden) return;
    page.hidden = true;
    delete document.body.dataset.furnitureProcessing;
    navButton.removeAttribute('aria-current');
  }
  const sync = () => { if (new URLSearchParams(location.search).get('view') === 'furniture') display(); else close(); };
  window.addEventListener('popstate', sync);
  window.addEventListener('cortex:studio-page', sync);
  sync();
  jobs.start();
  return { open, close, refresh: () => jobs.refresh(), get jobs() { return jobs.jobs; } };
}
