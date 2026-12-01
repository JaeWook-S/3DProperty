import { test, expect } from '@playwright/test';
import { generatedFixture } from '../../../tests/fixtures/generated-asset.js';

const image = {
  name: 'my-chair.png', mimeType: 'image/png',
  buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'),
};
const jobId = 'a'.repeat(32);

// These tests supply a simulated API, independent of whether a real GPU is online.
test.beforeEach(async({page},testInfo)=>{
  await page.route('https://**/*',route=>route.abort());
  if(testInfo.title.startsWith('web-only mode'))return;
  await page.route('**/furniture-registration.js*',async route=>{
    const response=await route.fetch(),source=await response.text();
    const body=source.replace("measurementEnabled = import.meta.env?.VITE_FURNITURE_MEASUREMENT_ENABLED !== '0'",'measurementEnabled = true');
    expect(body).not.toBe(source);await route.fulfill({response,body});
  });
});


// 가구 등록 (2026-12): a photo and optional typed dimensions are sent only on [가구 등록]; the
// piece is made in the background and shows up under 가구 처리, so the dialog shows no
// measurement result, GLB preview or JSON import any more.
test('service registration sends the photo and typed dimensions only on 가구 등록, and a refused upload stays retryable', async ({ page }) => {
  const bodies = [];
  let refuse = false;
  await page.route('**/api/furniture/**', async route => {
    const url = route.request().url();
    if (route.request().method() === 'POST' && url.endsWith('/measure')) {
      bodies.push(route.request().postDataBuffer().toString().replace(/\r\n/g, '\n'));
      return route.fulfill(refuse ? { status: 503, json: { detail: '측정 서버에 연결할 수 없습니다.' } }
        : { status: 202, json: { job_id: jobId, status: 'queued', stage: 'queued', mode: 'dimensions_text', position: 0 } });
    }
    return route.fulfill({ json: url.endsWith('/jobs') ? { jobs: [] } : { assets: [] } });
  });
  await page.goto('/?furniture=1');
  await expect(page.getByRole('dialog', { name: '가구 등록' })).toBeVisible({ timeout: 90000 });
  await expect(page.locator('#load-example')).toHaveCount(0);
  await page.locator('#furniture-image-file').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not an image') });
  await expect(page.locator('#furniture-image-status')).toContainText('JPG, PNG, WebP');
  await page.locator('#furniture-image-file').setInputFiles(image);
  await expect(page.locator('#furniture-image-name')).toHaveText(image.name);
  expect(bodies).toEqual([]);
  await page.locator('#furniture-dimensions').fill('폭\n80 cm\n높이\n75 cm');
  await page.locator('#submit-furniture').click();
  await expect(page.locator('#furniture-image-status')).toContainText('가구 처리에서 진행 상황');
  expect(bodies).toHaveLength(1);
  expect(bodies[0]).toContain('폭\n80 cm\n높이\n75 cm');
  await expect(page.locator('#furniture-image-preview')).toBeHidden();
  refuse = true;
  await page.locator('#furniture-image-file').setInputFiles(image);
  await page.locator('#submit-furniture').click();
  await expect(page.locator('#furniture-image-status')).toContainText('측정 서버에 연결할 수 없습니다.');
  await expect(page.locator('#submit-furniture')).toBeEnabled();
  await expect(page.locator('#furniture-image-name')).toHaveText(image.name);
});

test('web-only mode keeps the image preview without sending an API request', async ({ page }) => {
  let requests = 0;
  // Only uploads count: the studio's startup look-up of finished furniture is not a registration.
  await page.route('**/api/furniture/**', route => { if (route.request().method() !== 'GET') requests += 1; return route.abort(); });
  // Test the launcher's disabled setting without changing the user's Vite server.
  await page.route('**/furniture-registration.js*', async route => {
    const response = await route.fetch();
    const source = await response.text();
    const body = source.replace("measurementEnabled = import.meta.env?.VITE_FURNITURE_MEASUREMENT_ENABLED !== '0'", 'measurementEnabled = false');
    expect(body).not.toBe(source);
    await route.fulfill({ response, body });
  });
  await page.goto('/?furniture=1');
  await expect(page.locator('#space-panel')).toBeHidden();
  await expect(page.getByRole('dialog', {name: '가구 등록'})).toBeVisible({timeout:90000});
  await page.locator('#furniture-image-file').setInputFiles(image);
  await expect(page.locator('#furniture-image-preview')).toBeVisible();
  await expect(page.locator('#furniture-image-name')).toHaveText(image.name);
  await expect(page.locator('#furniture-image-status')).toContainText('사진만 미리 볼 수 있어요');
  await expect(page.locator('#submit-furniture')).toBeDisabled();
  expect(requests).toBe(0);
});
