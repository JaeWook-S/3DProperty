import { test, expect } from '@playwright/test';
import { displayText } from '../src/display-text.js';
import { generatedFixture } from './fixtures/generated-asset.js';

const { asset, bytes } = generatedFixture();

test('a registered photo is made in the background and [우리 집에 놓기] places it in the selected room', async ({ page }) => {
  test.setTimeout(240000);
  const jobId = asset.asset_id.slice(0, 32);
  let done = false;
  for (const file of ['furniture-registration.js', 'furniture-processing.js']) {
    await page.route(`**/${file}*`, async route => {
      const response = await route.fetch();
      const source = await response.text();
      const body = source.replace("measurementEnabled = import.meta.env?.VITE_FURNITURE_MEASUREMENT_ENABLED !== '0'", 'measurementEnabled = true');
      expect(body).not.toBe(source);
      await route.fulfill({ response, body });
    });
  }
  await page.route('**/api/furniture/**', route => {
    const url = new URL(route.request().url()).pathname;
    if (url.endsWith('/assets')) return route.fulfill({ json: { assets: done ? [asset] : [] } });
    if (url.endsWith('/model.glb')) return route.fulfill({ contentType: 'model/gltf-binary', body: bytes });
    if (url.endsWith('/image')) return route.fulfill({ status: 404, json: {} });
    if (route.request().method() === 'POST') return route.fulfill({ status: 202, json: { job_id: jobId, status: 'queued', stage: 'queued', mode: 'measure', position: 0 } });
    if (url === '/api/furniture/jobs') {
      const jobs = done ? [] : [{ job_id: jobId, status: 'running', stage: 'blender_export', mode: 'measure', position: 0, filename: 'table.png', image_url: `/api/furniture/jobs/${jobId}/image` }];
      done = true;  // the next look finds it finished
      return route.fulfill({ json: { jobs } });
    }
    return route.fulfill({ json: { job_id: jobId, status: 'completed', result: { outcome: 'measured',
      objects: [{ status: 'ok', width_m: .8, depth_m: .6, height_m: .75 }],
      generation: { status: 'completed', provider: 'stub-no-api', assets: [asset], errors: [] } } } });
  });
  await page.goto('/?variant=112a-expanded-archisketch&test=1&quality=light');
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'complex', { timeout: 90000 });
  await page.locator('#open-my-home').click();
  await page.locator('#room-edit').click();
  const [room] = await page.locator('#ix-fn-room').selectOption({ index: 2 });
  await page.locator('#open-furniture-registration').click();
  await page.locator('#furniture-image-file').setInputFiles({ name: 'table.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64') });
  await page.locator('#submit-furniture').click();
  await expect(page.locator('#furniture-image-status')).toContainText('가구 처리에서 진행 상황');
  const before = (await page.evaluate(() => window.__studio.inspect())).items.filter(item => item.kind === `generated:${asset.asset_id}`);
  expect(before).toHaveLength(0);  // nothing is placed on its own
  await page.locator('#close-furniture-registration').click();
  const toast = page.locator('#furniture-ready-toast');
  await expect(toast).toBeVisible({ timeout: 15000 });
  await toast.getByRole('button', { name: '우리 집에 놓기' }).click();
  await expect.poll(async () => (await page.evaluate(() => window.__studio.inspect())).items
    .filter(item => item.kind === `generated:${asset.asset_id}` && !item.deleted).length, { timeout: 30000 }).toBe(1);
  await expect(page.locator('#ix-fn-room')).toHaveValue(room);
  await expect(page.locator('#ix-fn-list')).toContainText(displayText(asset.title));
});

test('a generated GLB opens in Studio, moves, rotates and restores after reload', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/furniture/assets**', route => route.fulfill(route.request().url().endsWith('/model.glb')
    ? { contentType: 'model/gltf-binary', body: bytes } : { json: { assets: [asset] } }));
  await page.goto(`/?variant=112a-expanded-archisketch&test=1&quality=light&furnitureAsset=${asset.asset_id}`);
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'edit', { timeout: 90000 });
  await expect(page.locator('#selected-item option')).toContainText([displayText(asset.title)]);
  await expect(page.locator('#studio-status')).toContainText('테스트 모델');
  const inspect = () => page.evaluate(() => window.__studio.inspect());
  let state = await inspect();
  const generated = state.items.find(item => item.kind === `generated:${asset.asset_id}`);
  expect(generated.width).toBe(.8); expect(generated.depth).toBe(.6); expect(generated.height).toBe(.75);
  await page.locator('#item-x').fill('6.1'); await page.locator('#item-z').fill('6.2');
  await page.locator('#apply-position').click(); await page.locator('#rotate-item').click();
  await page.locator('#save-layout').click();
  await page.locator('#remove-item').click();
  await page.locator('#restore-layout').click();
  await expect(page.locator('#studio-status')).toContainText('저장한 인테리어와 배치를 불러왔어요');
  state = await inspect();
  const restored = state.items.find(item => item.kind === generated.kind);
  expect(restored.x).toBe(6.1); expect(restored.z).toBe(6.2); expect(restored.angle).toBeCloseTo(Math.PI / 2);
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'edit', { timeout: 90000 });
  await page.locator('#restore-layout').click();
  await expect(page.locator('#studio-status')).toContainText('저장한 인테리어와 배치를 불러왔어요');
  expect((await inspect()).items.find(item => item.kind === generated.kind).x).toBe(6.1);
  await page.screenshot({ path: testInfo.outputPath('generated-furniture-in-studio.png') });
  expect(errors).toEqual([]);
});
