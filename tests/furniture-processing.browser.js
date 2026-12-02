import { test, expect } from '@playwright/test';
import { displayText } from '../src/display-text.js';
import { generatedFixture } from './fixtures/generated-asset.js';

// 가구 처리 against a simulated queue API: stages, the finished notice, [우리 집에 놓기], failures.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const { asset: fixture, bytes } = generatedFixture();
const A = 'd'.repeat(32), B = 'e'.repeat(32);
// A customer's piece (not the stub test table): 내 가구.
const asset = { ...fixture, revision: 'provider-blender-v1', title: '내 가구 · my-desk', source_filename: 'my-desk.jpg' };
const job = (id, status, stage, extra = {}) => ({ job_id: id, status, stage, mode: 'measure', position: status === 'running' ? 0 : 1,
  filename: id === A ? 'my-desk.jpg' : 'bed.png', created_at: '2026-12-01T10:00:00+00:00', error: null, image_url: `/api/furniture/jobs/${id}/image`, ...extra });
const PHASES = [
  [job(A, 'running', 'sam3'), job(B, 'queued', 'queued', { mode: 'dimensions_text' })],
  [job(A, 'running', 'supermat'), job(B, 'queued', 'queued', { mode: 'dimensions_text' })],
  [job(A, 'running', 'blender_export'), job(B, 'queued', 'queued', { mode: 'dimensions_text' })],
  [job(B, 'running', 'preprocessing', { mode: 'dimensions_text' })],
  [job(B, 'failed', 'failed', { mode: 'dimensions_text', error: 'GPT 응답이 완료되지 않았습니다' })],
  [],
];

async function enableMeasurement(page) {
  for (const file of ['furniture-registration.js', 'furniture-processing.js']) {
    await page.route(`**/${file}*`, async route => {
      const response = await route.fetch(), source = await response.text();
      const body = source.replace("measurementEnabled = import.meta.env?.VITE_FURNITURE_MEASUREMENT_ENABLED !== '0'", 'measurementEnabled = true');
      expect(body).not.toBe(source);
      await route.fulfill({ response, body });
    });
  }
}

async function queueApi(page, state) {
  await page.route('**/api/furniture/**', async route => {
    const url = new URL(route.request().url()), path = url.pathname;
    if (path.endsWith('/assets')) return route.fulfill({ json: { assets: state.phase >= 3 ? [asset] : [] } });
    if (path.endsWith('/model.glb')) return route.fulfill({ contentType: 'model/gltf-binary', body: bytes });
    if (path.endsWith('/image')) return route.fulfill({ contentType: 'image/png', body: PNG });
    if (path.endsWith('/dismiss')) { state.dismissed.push(path.split('/').at(-2)); state.phase = 5; return route.fulfill({ json: { ok: true } }); }
    if (path === '/api/furniture/jobs') return route.fulfill({ json: { jobs: PHASES[state.phase] } });
    if (path === `/api/furniture/jobs/${A}`) return route.fulfill({ json: { job_id: A, status: 'completed', stage: 'completed',
      result: { outcome: 'measured', objects: [], generation: { status: 'completed', assets: [asset], errors: [] } } } });
    return route.fulfill({ json: { job_id: B, status: 'failed', stage: 'failed', error: 'GPT 응답이 완료되지 않았습니다' } });
  });
}

test('가구 처리 shows each piece with its stage, announces finished furniture and places it on request', async ({ page }, testInfo) => {
  test.setTimeout(240000);
  const state = { phase: 0, dismissed: [] };
  await enableMeasurement(page);
  await queueApi(page, state);
  await page.goto('/?variant=112a-expanded-archisketch&test=1&quality=light');
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'complex', { timeout: 90000 });
  const nav = page.locator('#nav-furniture');
  await expect(page.locator('.studio-header nav > *').last()).toHaveId('nav-furniture');
  await expect(nav.locator('.nav-badge')).toHaveText('2');
  await nav.click();
  const screen = page.locator('#furniture-processing');
  await expect(screen).toBeVisible();
  await expect(page).toHaveURL(/view=furniture/);
  const item = (id) => screen.locator(`.fp-job[data-job-id="${id}"]`);
  await expect(screen.locator('.fp-job')).toHaveCount(2);
  await expect(item(A).locator('.fp-stage')).toHaveText('치수 추정 중');
  await expect(item(A).locator('img')).toHaveAttribute('src', `/api/furniture/jobs/${A}/image`);
  await expect(item(B).locator('.fp-stage')).toHaveText('대기 중 (1번째)');
  await expect(item(B).locator('.fp-mode')).toHaveText('치수 직접 입력');
  await expect(screen.locator('#fp-submit')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('furniture-processing.png') });

  state.phase = 1;
  await expect(item(A).locator('.fp-stage')).toHaveText('재질 추정 중', { timeout: 10000 });
  state.phase = 2;
  await expect(item(A).locator('.fp-stage')).toHaveText('가구 3D 생성 중', { timeout: 10000 });
  state.phase = 3;
  await expect(item(A)).toHaveCount(0, { timeout: 10000 });
  await expect(item(B).locator('.fp-stage')).toHaveText('재질 추정 중');
  const toast = page.locator('#furniture-ready-toast');
  await expect(toast).toBeVisible({ timeout: 10000 });
  await expect(toast).toContainText('새 가구가 완성됐어요');
  await expect(toast).toContainText(displayText(asset.title));
  await expect(nav.locator('.nav-badge')).toHaveText('1');

  // [우리 집에 놓기]: 우리 집 → 인테리어 → 가구, one piece in the selected room.
  await toast.getByRole('button', { name: '우리 집에 놓기' }).click();
  await expect(screen).toBeHidden();
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'interior', { timeout: 90000 });
  await expect.poll(async () => (await page.evaluate(() => window.__studio.inspect())).items
    .filter(i => i.kind === `generated:${asset.asset_id}` && !i.deleted).length, { timeout: 30000 }).toBe(1);
  await expect(page.locator('#ix-fn-list')).toContainText(displayText(asset.title));

  // A failure stays listed with its reason until cleared.
  state.phase = 4;
  await nav.click();
  await expect(item(B).locator('.fp-stage')).toHaveText('실패: GPT 응답이 완료되지 않았습니다', { timeout: 10000 });
  await item(B).getByRole('button', { name: '지우기' }).click();
  await expect(screen.locator('.fp-empty')).toBeVisible({ timeout: 10000 });
  expect(state.dismissed).toEqual([B]);
  await expect(nav.locator('.nav-badge')).toBeHidden();

  // 집들이 and 가구 처리 replace each other.
  await page.locator('#nav-tours').click();
  await expect(page.locator('#tours-page')).toBeVisible();
  await expect(screen).toBeHidden();
  await nav.click();
  await expect(screen).toBeVisible();
  await expect(page.locator('#tours-page')).toBeHidden();
  await screen.locator('.fp-back').click();
  await expect(page.locator('#tours-page')).toBeVisible();
  await expect(screen).toBeHidden();
  await page.goForward();
  await expect(screen).toBeVisible();
});

test('without the measurement server there is no 가구 처리 menu and no polling', async ({ page }) => {
  const requests = [];
  page.on('request', request => { if (request.url().includes('/api/furniture/jobs')) requests.push(request.url()); });
  await page.route('**/furniture-processing.js*', async route => {
    const response = await route.fetch(), source = await response.text();
    const body = source.replace("measurementEnabled = import.meta.env?.VITE_FURNITURE_MEASUREMENT_ENABLED !== '0'", 'measurementEnabled = false');
    expect(body).not.toBe(source);
    await route.fulfill({ response, body });
  });
  await page.goto('/?variant=112a-expanded-archisketch&test=1&quality=light');
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'complex', { timeout: 90000 });
  await expect(page.locator('#nav-furniture')).toHaveCount(0);
  await page.waitForTimeout(1500);
  expect(requests).toEqual([]);
});

test('a piece finishing while the interior furniture tab is open shows up under 내 가구; [우리 집에 놓기] from 집들이 leaves 집들이', async ({ page }) => {
  test.setTimeout(240000);
  const second = { ...asset, asset_id: `${B}-000`, model_uri: `/api/furniture/assets/${B}-000/model.glb`, manifest_uri: `/api/furniture/assets/${B}-000/asset.json`, title: '내 가구 · my-bed' };
  const state = { phase: 0 };
  const lists = [[job(A, 'running', 'blender_export')], [job(B, 'running', 'blender_export')], [job(B, 'running', 'blender_export')], []];
  await enableMeasurement(page);
  await page.route('**/api/furniture/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/assets')) return route.fulfill({ json: { assets: [] } });
    if (path.endsWith('/model.glb')) return route.fulfill({ contentType: 'model/gltf-binary', body: bytes });
    if (path.endsWith('/image')) return route.fulfill({ contentType: 'image/png', body: PNG });
    if (path === '/api/furniture/jobs') return route.fulfill({ json: { jobs: lists[state.phase] } });
    const id = path.split('/').at(-1);
    return route.fulfill({ json: { job_id: id, status: 'completed', result: { generation: { status: 'completed', assets: [id === A ? asset : second], errors: [] } } } });
  });
  await page.goto('/?variant=112a-expanded-archisketch&test=1&quality=light');
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'complex', { timeout: 90000 });
  await page.locator('#open-my-home').click();
  await page.locator('#room-edit').click();
  await expect(page.locator('#ix-fn-cats')).toBeVisible();
  await expect(page.locator('#ix-fn-cats').getByRole('tab', { name: '내 가구' })).toHaveCount(0);
  state.phase = 1;  // A finishes while the furniture tab is open
  await expect(page.locator('#ix-fn-cats').getByRole('tab', { name: '내 가구' })).toBeVisible({ timeout: 15000 });
  await page.locator('#furniture-ready-toast .fp-toast-close').click();
  await page.locator('#nav-tours').click();
  await expect(page.locator('#tours-page')).toBeVisible();
  state.phase = 3;  // B finishes while 집들이 is open
  const toast = page.locator('#furniture-ready-toast');
  await expect(toast).toContainText(displayText(second.title), { timeout: 15000 });
  await toast.getByRole('button', { name: '우리 집에 놓기' }).click();
  await expect(page.locator('#tours-page')).toBeHidden({ timeout: 15000 });
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'interior');
  await expect.poll(async () => (await page.evaluate(() => window.__studio.inspect())).items
    .filter(i => i.kind === `generated:${second.asset_id}` && !i.deleted).length, { timeout: 30000 }).toBe(1);
});

test('한 층 보기 links to 가구 처리 only where uploads are on', async ({ page }) => {
  await page.goto('/paired-floor-review.html');
  await expect(page.locator('.floor-header a', { hasText: '가구 처리' })).toBeVisible({ timeout: 60000 });
  await page.route('**/src/paired-floor/main.js*', async route => {
    const response = await route.fetch(), source = await response.text();
    const body = source.replace("import.meta.env?.VITE_FURNITURE_MEASUREMENT_ENABLED === '0'", 'true');
    expect(body).not.toBe(source);
    await route.fulfill({ response, body });
  });
  await page.goto('/paired-floor-review.html');
  await expect(page.locator('.floor-header nav')).toBeVisible({ timeout: 60000 });
  await page.waitForTimeout(1000);
  await expect(page.locator('.floor-header a', { hasText: '가구 처리' })).toBeHidden();
});
