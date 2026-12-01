import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_FURNITURE_IMAGE_BYTES, MAX_DIMENSIONS_TEXT, formatFileSize, validateFurnitureImageFile, submitFurniture, fetchFurnitureJobs, dismissFurnitureJob, furnitureStageLabel, furnitureFormMarkup, setupFurnitureRegistrationForm } from '../src/walkthrough/furniture-registration.js';

const file = (overrides = {}) => ({ name: 'chair.png', type: 'image/png', size: 2048, ...overrides });

test('furniture image validation accepts supported image types and extension fallback', () => {
  assert.deepEqual(validateFurnitureImageFile(file()), { ok: true });
  assert.deepEqual(validateFurnitureImageFile(file({ name: 'SOFA.JPEG', type: '' })), { ok: true });
  assert.deepEqual(validateFurnitureImageFile(file({ name: 'table.webp', type: 'image/webp' })), { ok: true });
});

test('AVIF photos can be picked and pass validation, with or without a reported type', () => {
  assert.deepEqual(validateFurnitureImageFile(file({ name: 'sofa.avif', type: 'image/avif' })), { ok: true });
  assert.deepEqual(validateFurnitureImageFile(file({ name: 'SOFA.AVIF', type: '' })), { ok: true });
  const accept = furnitureFormMarkup({ pick: 'p', input: 'i', preview: 'v', name: 'n', metadata: 'm', dimensions: 'd', submit: 's', status: 't' })
    .match(/type="file" accept="([^"]+)"/)[1].split(',');
  assert.ok(accept.includes('image/avif') && accept.includes('.avif'), accept.join(','));
  assert.match(validateFurnitureImageFile(file({ name: 'notes.txt', type: 'text/plain' })).message, /AVIF/);
});

test('furniture image validation rejects empty, oversized and unsupported files', () => {
  assert.match(validateFurnitureImageFile(null).message, /선택/);
  assert.match(validateFurnitureImageFile(file({ size: 0 })).message, /비어/);
  assert.match(validateFurnitureImageFile(file({ size: MAX_FURNITURE_IMAGE_BYTES + 1 })).message, /20MB/);
  assert.match(validateFurnitureImageFile(file({ name: 'notes.txt', type: 'text/plain' })).message, /JPG/);
});

test('file sizes use compact readable units', () => {
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(1536), '1.5 KB');
  assert.equal(formatFileSize(2 * 1024 ** 2), '2.0 MB');
});

const imageFile = (name = 'chair.png') => new File(['image bytes'], name, { type: 'image/png' });
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const jobId = 'a'.repeat(32);

test('registration sends the image and the typed dimensions verbatim, or no dimensions when blank', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => { calls.push({ url, options }); return reply({ job_id: jobId, status: 'queued', position: 0 }, 202); };
  const text = '침대 발판 높이\n43 cm\n폭\n194 cm';
  const job = await submitFurniture(imageFile(), `\n${text}  `, { fetchImpl });
  assert.equal(job.job_id, jobId);
  assert.equal(calls[0].url, '/api/furniture/measure');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.body.get('image').name, 'chair.png');
  assert.equal(calls[0].options.body.get('dimensions_text'), text);
  await submitFurniture(imageFile(), '  \n ', { fetchImpl });
  assert.equal(calls[1].options.body.has('dimensions_text'), false);
});

test('registration reports the server reason, rejects bad job IDs and over-long dimensions before sending', async () => {
  await assert.rejects(submitFurniture(imageFile(), '', { fetchImpl: async () => reply({ detail: '처리할 가구가 많아요. 잠시 뒤 다시 등록해 주세요.' }, 429) }), /처리할 가구가 많아요/);
  await assert.rejects(submitFurniture(imageFile(), '', { fetchImpl: async () => reply({ job_id: '../unsafe' }, 202) }), /작업 ID/);
  let sent = 0;
  await assert.rejects(submitFurniture(imageFile(), '가'.repeat(MAX_DIMENSIONS_TEXT + 1), { fetchImpl: async () => { sent += 1; return reply({}); } }), /2,000자/);
  assert.equal(sent, 0);
});

test('job list and dismiss use the queue API', async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => { calls.push([url, options.method || 'GET']); return url.endsWith('/dismiss') ? reply({ ok: true }) : reply({ jobs: [{ job_id: jobId, status: 'running', stage: 'sam3' }] }); };
  assert.deepEqual((await fetchFurnitureJobs({ fetchImpl })).map(job => job.job_id), [jobId]);
  await dismissFurnitureJob(jobId, { fetchImpl });
  assert.deepEqual(calls, [['/api/furniture/jobs', 'GET'], [`/api/furniture/jobs/${jobId}/dismiss`, 'POST']]);
  await assert.rejects(fetchFurnitureJobs({ fetchImpl: async () => reply({ jobs: 'nope' }) }), /목록/);
  await assert.rejects(dismissFurnitureJob('../x', { fetchImpl }), /작업 ID/);
});

test('stages read as waiting, dimensions, materials, 3D or failure', () => {
  const label = (status, stage, extra = {}) => furnitureStageLabel({ status, stage, ...extra });
  assert.equal(label('queued', 'queued', { position: 2 }), '대기 중 (2번째)');
  assert.equal(label('queued', 'queued', { position: 0 }), '곧 시작해요');
  for (const stage of ['preprocessing', 'sam3', 'moge3_postprocessing']) assert.equal(label('running', stage, { mode: 'measure' }), '치수 추정 중');
  assert.equal(label('running', 'preprocessing', { mode: 'dimensions_text' }), '재질 추정 중');
  for (const stage of ['supermat', 'supermat_disabled', 'material_prompt']) assert.equal(label('running', stage), '재질 추정 중');
  for (const stage of ['code_generation', 'gpt_stub', 'blender_export']) assert.equal(label('running', stage), '가구 3D 생성 중');
  assert.equal(label('failed', 'failed', { error: 'x' }), '실패');
  assert.equal(label('running', 'something-new'), '처리 중');
});

// A tiny element double: enough DOM for the form (no jsdom in this repo).
function element(extra = {}) {
  return { dataset: {}, listeners: {}, hidden: false, disabled: false, value: '', textContent: '', src: '',
    addEventListener(event, callback) { this.listeners[event] = callback; }, removeAttribute(name) { this[name] = ''; }, click() { this.clicked = (this.clicked || 0) + 1; }, ...extra };
}
function formElements() {
  return { pick: element(), input: element(), preview: element({ hidden: true }), previewImage: element(), name: element(), metadata: element(),
    dimensions: element(), submit: element(), status: element() };
}
function fakeBrowser(t) {
  const originalImage = globalThis.Image, originalWindow = globalThis.window;
  globalThis.Image = class { naturalWidth = 640; naturalHeight = 480; set src(value) { queueMicrotask(() => this.onload()); } };
  const listeners = {};
  globalThis.window = { addEventListener: (event, callback) => { listeners[event] = callback; } };
  t.after(() => {
    listeners.pagehide?.();
    if (originalImage === undefined) delete globalThis.Image; else globalThis.Image = originalImage;
    if (originalWindow === undefined) delete globalThis.window; else globalThis.window = originalWindow;
  });
}

test('the form sends only on [가구 등록], once, then clears itself for the next piece', async t => {
  fakeBrowser(t);
  const el = formElements(), sent = [], submitted = [];
  let release;
  const fetchImpl = async (url, options) => { sent.push(options.body); await new Promise(resolve => { release = resolve; }); return reply({ job_id: jobId, status: 'queued' }, 202); };
  setupFurnitureRegistrationForm(el, { measurementEnabled: true, fetchImpl, onSubmitted: job => submitted.push(job.job_id) });
  assert.equal(el.submit.disabled, true);
  el.input.files = [imageFile('bed.png')];
  await el.input.listeners.change();
  assert.equal(sent.length, 0, 'choosing a photo never uploads');
  assert.equal(el.preview.hidden, false);
  assert.equal(el.name.textContent, 'bed.png');
  assert.match(el.metadata.textContent, /640 × 480px/);
  assert.equal(el.submit.disabled, false);
  el.dimensions.value = '폭\n194 cm';
  const first = el.submit.listeners.click();
  el.submit.listeners.click();  // a second press while sending is ignored
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sent.length, 1);
  assert.equal(el.submit.disabled, true);
  assert.equal(el.pick.disabled, true);
  release();
  await first;
  assert.equal(sent[0].get('dimensions_text'), '폭\n194 cm');
  assert.deepEqual(submitted, [jobId]);
  assert.equal(el.preview.hidden, true);
  assert.equal(el.dimensions.value, '');
  assert.equal(el.name.textContent, '');
  assert.equal(el.submit.disabled, true);
  assert.equal(el.pick.disabled, false);
  assert.match(el.status.textContent, /가구 처리에서 진행 상황/);
});

test('a failed registration keeps the photo and dimensions and says why', async t => {
  fakeBrowser(t);
  const el = formElements();
  setupFurnitureRegistrationForm(el, { measurementEnabled: true, fetchImpl: async () => reply({ detail: '서버 모델 환경 설치가 필요합니다' }, 503) });
  el.input.files = [imageFile()];
  await el.input.listeners.change();
  el.dimensions.value = '폭 80 cm';
  await el.submit.listeners.click();
  assert.equal(el.preview.hidden, false);
  assert.equal(el.dimensions.value, '폭 80 cm');
  assert.equal(el.status.dataset.state, 'error');
  assert.match(el.status.textContent, /서버 모델 환경/);
  assert.equal(el.submit.disabled, false);
});

test('an invalid file keeps the previous photo; web-only mode previews but never sends', async t => {
  fakeBrowser(t);
  let sent = 0;
  const el = formElements();
  setupFurnitureRegistrationForm(el, { measurementEnabled: false, fetchImpl: async () => { sent += 1; return reply({}); } });
  el.input.files = [imageFile()];
  await el.input.listeners.change();
  assert.equal(el.preview.hidden, false);
  assert.equal(el.submit.disabled, true);
  assert.match(el.status.textContent, /측정 서버/);
  el.input.files = [new File(['x'], 'notes.txt', { type: 'text/plain' })];
  await el.input.listeners.change();
  assert.match(el.status.textContent, /JPG, PNG, WebP/);
  assert.equal(el.name.textContent, 'chair.png');
  await el.submit.listeners.click();
  assert.equal(sent, 0);
});
