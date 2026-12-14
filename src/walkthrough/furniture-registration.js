import { displayText } from '../display-text.js';
export const MAX_FURNITURE_IMAGE_BYTES = 20 * 1024 * 1024;

const MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'avif']);

function extensionOf(name = '') {
  const match = String(name).toLowerCase().match(/\.([a-z0-9]+)$/);
  return match?.[1] ?? '';
}

export function validateFurnitureImageFile(file) {
  if (!file) return { ok: false, message: '이미지 파일을 선택해 주세요.' };
  if (!Number.isFinite(file.size) || file.size <= 0) return { ok: false, message: '비어 있거나 읽을 수 없는 파일이에요.' };
  if (file.size > MAX_FURNITURE_IMAGE_BYTES) return { ok: false, message: '이미지는 20MB 이하로 선택해 주세요.' };
  const mime = String(file.type || '').toLowerCase();
  const supported = mime ? MIME_TYPES.has(mime) : EXTENSIONS.has(extensionOf(file.name));
  if (!supported) return { ok: false, message: 'JPG, PNG, WebP, AVIF 이미지만 선택할 수 있어요.' };
  return { ok: true };
}

export function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(bytes < 10 * 1024 ** 2 ? 1 : 0)} MB`;
}

function probeImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error('decode'));
    image.src = url;
  });
}

export const MAX_DIMENSIONS_TEXT = 2000;
const JOB_ID = /^[a-f0-9]{32}$/;

async function readResponse(response) {
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = typeof body?.detail === 'string' ? body.detail : '측정 서버에 연결하지 못했습니다. 서버 연결을 확인해 주세요.';
    throw new Error(detail);
  }
  if (!body) throw new Error('측정 서버가 올바른 응답을 보내지 않았습니다.');
  return body;
}

// The browser talks to Vite's same-origin proxy, not directly to a GPU host.
/** Queue one piece: the photo, and the dimensions as typed (any format) when there are any. */
export async function submitFurniture(file, dimensionsText = '', { fetchImpl = globalThis.fetch, signal } = {}) {
  const text = String(dimensionsText ?? '').trim();
  if (text.length > MAX_DIMENSIONS_TEXT) throw new Error(`치수는 ${MAX_DIMENSIONS_TEXT.toLocaleString('ko-KR')}자 이하로 입력해 주세요.`);
  const form = new FormData();
  form.append('image', file, file.name);
  if (text) form.append('dimensions_text', text);
  const job = await readResponse(await fetchImpl('/api/furniture/measure', { method: 'POST', body: form, signal }));
  if (!JOB_ID.test(job.job_id)) throw new Error('등록한 가구의 작업 ID를 확인하지 못했습니다.');
  return job;
}

/** Pieces waiting or being made, and failures nobody cleared (shared by everyone on the server). */
export async function fetchFurnitureJobs({ fetchImpl = globalThis.fetch, signal } = {}) {
  const body = await readResponse(await fetchImpl('/api/furniture/jobs', { signal, cache: 'no-store' }));
  if (!Array.isArray(body.jobs)) throw new Error('가구 처리 목록을 읽지 못했습니다.');
  return body.jobs.filter(job => JOB_ID.test(job?.job_id));
}

export async function fetchFurnitureJob(id, { fetchImpl = globalThis.fetch, signal } = {}) {
  if (!JOB_ID.test(id)) throw new Error('작업 ID가 올바르지 않습니다.');
  return readResponse(await fetchImpl(`/api/furniture/jobs/${id}`, { signal, cache: 'no-store' }));
}

export async function dismissFurnitureJob(id, { fetchImpl = globalThis.fetch } = {}) {
  if (!JOB_ID.test(id)) throw new Error('작업 ID가 올바르지 않습니다.');
  return readResponse(await fetchImpl(`/api/furniture/jobs/${id}/dismiss`, { method: 'POST' }));
}

const STAGE_GROUPS = {
  dimensions: ['sam3', 'moge3_postprocessing'],
  materials: ['supermat', 'supermat_disabled', 'material_prompt'],
  model: ['code_generation', 'gpt_stub', 'blender_export'],
};
/** What a job is doing, in the words of the 가구 처리 screen. */
export function furnitureStageLabel(job) {
  if (job.status === 'failed') return '실패';
  if (job.status === 'completed') return '완성';
  if (job.status === 'queued') return job.position > 0 ? `대기 중 (${job.position}번째)` : job.position === 0 ? '곧 시작해요' : '대기 중';
  // Typed dimensions skip SAM3/MoGe-3: preparing the photo already belongs to the material step.
  if (job.stage === 'preprocessing') return job.mode === 'dimensions_text' ? '재질 추정 중' : '치수 추정 중';
  if (STAGE_GROUPS.dimensions.includes(job.stage)) return '치수 추정 중';
  if (STAGE_GROUPS.materials.includes(job.stage)) return '재질 추정 중';
  if (STAGE_GROUPS.model.includes(job.stage)) return '가구 3D 생성 중';
  return '처리 중';
}

/** The form's markup; `ids` names each part (the dialog keeps its long-standing ids). */
export function furnitureFormMarkup(ids) {
  return `<div class="fr-row"><button id="${ids.pick}" class="fr-pick" type="button" aria-controls="${ids.input}">사진 선택</button>
  <input id="${ids.input}" class="fr-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif,.jpg,.jpeg,.png,.webp,.avif" aria-label="등록할 가구 사진 선택" hidden></div>
  <figure id="${ids.preview}" class="measurement-preview fr-preview" hidden><img alt=""><figcaption><strong id="${ids.name}"></strong><span id="${ids.metadata}"></span></figcaption></figure>
  <label class="fr-label" for="${ids.dimensions}">치수 <small>(선택) 비워 두면 사진에서 치수를 추정해요.</small></label>
  <textarea id="${ids.dimensions}" class="fr-dimensions" rows="5" maxlength="${MAX_DIMENSIONS_TEXT}" placeholder="형식은 자유예요. 상품 페이지의 치수를 그대로 붙여 넣어도 돼요.&#10;예) 폭&#10;194 cm&#10;길이&#10;210 cm&#10;높이&#10;100 cm"></textarea>
  <div class="fr-actions"><button id="${ids.submit}" class="fr-submit primary" type="button" disabled>가구 등록</button></div>
  <p id="${ids.status}" class="measurement-status fr-status" role="status" aria-live="polite"></p>`;
}

/**
 * Photo + optional dimensions; nothing is sent until [가구 등록]. A successful registration clears
 * the form for the next piece; the work goes on in the background (가구 처리).
 */
export function setupFurnitureRegistrationForm(el, {
  onSubmitted = () => {}, fetchImpl = globalThis.fetch,
  measurementEnabled = import.meta.env?.VITE_FURNITURE_MEASUREMENT_ENABLED !== '0',
  // 12/14 데모: demo(file)가 작업을 돌려주면 서버에 보내지 않는다(furniture-demo.js). 서버가 꺼져 있어도 등록 버튼을 켠다.
  demo = null,
} = {}) {
  let selectedFile = null, previewUrl = null, busy = false, checking = 0;
  const message = (text, state) => { el.status.textContent = displayText(text); el.status.dataset.state = state; };
  const canSubmit = measurementEnabled || Boolean(demo);
  const refresh = () => { el.submit.disabled = busy || !selectedFile || !canSubmit; el.pick.disabled = busy; };
  function reset() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null; selectedFile = null;
    el.preview.hidden = true;
    el.previewImage.removeAttribute('src');
    el.name.textContent = ''; el.metadata.textContent = ''; el.dimensions.value = '';
    refresh();
  }
  el.pick.addEventListener('click', () => {
    // Reset only the native control so choosing the same file again emits change.
    el.input.value = '';
    el.input.click();
  });
  el.input.addEventListener('change', async () => {
    const file = el.input.files?.[0];
    el.input.value = '';
    if (!file || busy) return;
    const validation = validateFurnitureImageFile(file);
    if (!validation.ok) { message(validation.message, 'error'); return; }
    const candidateUrl = URL.createObjectURL(file), token = ++checking;
    message('이미지를 확인하는 중…', 'loading');
    try {
      const size = await probeImage(candidateUrl);
      if (token !== checking) { URL.revokeObjectURL(candidateUrl); return; }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = candidateUrl; selectedFile = file;
      el.previewImage.src = previewUrl;
      el.previewImage.alt = `등록할 가구 미리보기: ${file.name}`;
      el.name.textContent = file.name;
      el.metadata.textContent = `${size.width} × ${size.height}px ${formatFileSize(file.size)} ${file.type || extensionOf(file.name).toUpperCase()}`;
      el.preview.hidden = false;
      message(canSubmit ? '치수를 넣거나 비워 두고 [가구 등록]을 눌러 주세요.'
        : '이 기기에서는 사진만 미리 볼 수 있어요. 가구 등록은 측정 서버가 연결된 곳에서 할 수 있어요.', canSubmit ? '' : 'offline');
    } catch {
      URL.revokeObjectURL(candidateUrl);
      message('이미지 내용을 읽지 못했습니다. 다른 파일을 선택해 주세요.', 'error');
    } finally { refresh(); }
  });
  el.submit.addEventListener('click', async () => {
    if (busy || !selectedFile || !canSubmit) return;
    busy = true; refresh();
    message('가구를 등록하는 중…', 'loading');
    try {
      let job = demo ? await demo(selectedFile, el.dimensions.value) : null;
      if (!job && !measurementEnabled) throw new Error('가구 처리 서버가 꺼져 있어 이 사진은 지금 처리할 수 없어요.');
      job ??= await submitFurniture(selectedFile, el.dimensions.value, { fetchImpl });
      busy = false;
      reset();
      message('등록했어요. 가구 처리에서 진행 상황을 볼 수 있어요.', 'ready');
      onSubmitted(job);
    } catch (error) {
      message(error.message || '측정 서버에 연결하지 못했습니다.', 'error');
    } finally { busy = false; refresh(); }
  });
  globalThis.window?.addEventListener('pagehide', () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, { once: true });
  refresh();
  return { reset, get selectedFile() { return selectedFile; } };
}
