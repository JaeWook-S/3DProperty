import { test, expect } from '@playwright/test';

const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

test('가구 등록 sends a photo with typed dimensions only on the button, then clears for the next piece', async ({ page }, testInfo) => {
  test.setTimeout(180000);
  const writes = [], bodies = [];
  const jobId = 'a'.repeat(32);
  let rejectUpload = false;
  await page.route('**/furniture-registration.js*', async route => {
    const response = await route.fetch();
    const source = await response.text();
    const body = source.replace("measurementEnabled = import.meta.env?.VITE_FURNITURE_MEASUREMENT_ENABLED !== '0'", 'measurementEnabled = true');
    expect(body).not.toBe(source);
    await route.fulfill({ response, body });
  });
  await page.route('**/api/furniture/**', async (route) => {
    const url = route.request().url();
    if (url.endsWith('/assets')) { await route.fulfill({ json: { assets: [] } }); return; }
    if (url.endsWith('/jobs')) { await route.fulfill({ json: { jobs: [] } }); return; }
    if (route.request().method() === 'POST') {
      expect(route.request().headers()['content-type']).toContain('multipart/form-data');
      bodies.push(route.request().postDataBuffer().toString());
      await route.fulfill({ status: rejectUpload ? 503 : 202, json: rejectUpload ? { detail: '측정 서버 설정이 필요합니다.' }
        : { job_id: jobId, status: 'queued', stage: 'queued', mode: 'dimensions_text', position: 0 } });
      return;
    }
    await route.fulfill({ status: 404, json: { detail: 'not used' } });
  });
  page.on('request', (request) => {
    if (!['GET', 'HEAD'].includes(request.method())) writes.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });

  await page.goto('/?variant=112a-expanded-archisketch&test=1&quality=light');
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'complex', { timeout: 90000 });
  await expect(page.getByRole('button', { name: '가구 등록', exact: true })).toHaveCount(0);
  await page.locator('#open-my-home').click();
  const entry = page.locator('#open-furniture-registration');
  await expect(entry).toBeVisible();
  await page.locator('#room-edit').click();
  await entry.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('#register-furniture')).toHaveText('사진 선택');
  await expect(page.locator('#furniture-image-file')).toBeHidden();
  await expect(dialog.getByText('치수 파일 가져오기')).toHaveCount(0);
  await expect(dialog.locator('#choose-asset')).toHaveCount(0);
  const submit = dialog.locator('#submit-furniture');
  await expect(submit).toHaveText('가구 등록');
  await expect(submit).toBeDisabled();

  const chooserPromise = page.waitForEvent('filechooser');
  await dialog.locator('#register-furniture').click();
  await (await chooserPromise).setFiles({ name: 'my-bed.png', mimeType: 'image/png', buffer: ONE_PIXEL_PNG });
  await expect(page.locator('#furniture-image-preview')).toBeVisible();
  await expect(page.locator('#furniture-image-name')).toHaveText('my-bed.png');
  await expect(page.locator('#furniture-image-metadata')).toContainText('1 × 1px');
  expect(writes).toEqual([]);  // choosing a photo sends nothing

  const text = '침대 발판 높이\n43 cm\n침대 머리판 높이\n100 cm\n길이\n210 cm\n폭\n194 cm';
  await page.locator('#furniture-dimensions').fill(text);
  await submit.click();
  await expect(page.locator('#furniture-image-status')).toContainText('가구 처리에서 진행 상황', { timeout: 10000 });
  expect(writes).toEqual(['POST /api/furniture/measure']);
  expect(bodies[0]).toContain('my-bed.png');
  expect(bodies[0]).toContain('name="dimensions_text"');
  expect(bodies[0].replace(/\r\n/g, '\n')).toContain(text);  // form data sends line breaks as CRLF
  await expect(page.locator('#furniture-image-preview')).toBeHidden();
  await expect(page.locator('#furniture-dimensions')).toHaveValue('');
  await expect(submit).toBeDisabled();
  await expect(dialog).toBeVisible();  // stays open for the next piece
  await page.screenshot({ path: testInfo.outputPath('furniture-registration-submitted.png') });

  await page.locator('#furniture-image-file').setInputFiles({ name: 'not-an-image.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
  await expect(page.locator('#furniture-image-status')).toContainText('JPG, PNG, WebP');

  rejectUpload = true;
  await page.locator('#furniture-image-file').setInputFiles({ name: 'my-chair.png', mimeType: 'image/png', buffer: ONE_PIXEL_PNG });
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page.locator('#furniture-image-status')).toContainText('측정 서버 설정이 필요합니다.');
  await expect(page.locator('#furniture-image-name')).toHaveText('my-chair.png');
  await expect(submit).toBeEnabled();
  expect(bodies[1]).not.toContain('name="dimensions_text"');
});

// 8×4 px AVIF (Pillow 11.3). Chromium decodes AVIF, so the preview reads its size like any photo.
const SMALL_AVIF = Buffer.from(
  'AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADrbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAAAAAQAAAB5pbG9jAAAAAEQAAAEAAQAAAAEAAAETAAAAGgAAAChpaW5mAAAAAAABAAAAGmluZmUCAAAAAAEAAGF2MDFDb2xvcgAAAABqaXBycAAAAEtpcGNvAAAAFGlzcGUAAAAAAAAACAAAAAQAAAAQcGl4aQAAAAADCAgIAAAADGF2MUOBAAwAAAAAE2NvbHJuY2x4AAEADQAGgAAAABdpcG1hAAAAAAAAAAEAAQQBAoMEAAAAIm1kYXQSAAoFGAh+wIQyDxQAAwwwxAAAdtm51Pkjng==',
  'base64',
);

test('an AVIF photo previews and is sent like any other photo', async ({ page }) => {
  test.setTimeout(180000);
  const bodies = [];
  await page.route('**/furniture-registration.js*', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace("measurementEnabled = import.meta.env?.VITE_FURNITURE_MEASUREMENT_ENABLED !== '0'", 'measurementEnabled = true');
    await route.fulfill({ response, body });
  });
  await page.route('**/api/furniture/**', async (route) => {
    const url = route.request().url();
    if (url.endsWith('/assets')) { await route.fulfill({ json: { assets: [] } }); return; }
    if (url.endsWith('/jobs')) { await route.fulfill({ json: { jobs: [] } }); return; }
    if (route.request().method() === 'POST') {
      bodies.push(route.request().postDataBuffer().toString('latin1'));
      await route.fulfill({ status: 202, json: { job_id: 'b'.repeat(32), status: 'queued', stage: 'queued', mode: 'measure', position: 0 } });
      return;
    }
    await route.fulfill({ status: 404, json: { detail: 'not used' } });
  });

  await page.goto('/?variant=112a-expanded-archisketch&test=1&quality=light');
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'complex', { timeout: 90000 });
  await page.locator('#open-my-home').click();
  await page.locator('#room-edit').click();
  await page.locator('#open-furniture-registration').click();
  const dialog = page.getByRole('dialog');
  const accept = await page.locator('#furniture-image-file').getAttribute('accept');
  expect(accept.split(',')).toEqual(expect.arrayContaining(['image/avif', '.avif']));

  await page.locator('#furniture-image-file').setInputFiles({ name: 'sofa.avif', mimeType: 'image/avif', buffer: SMALL_AVIF });
  await expect(page.locator('#furniture-image-preview')).toBeVisible();
  await expect(page.locator('#furniture-image-metadata')).toContainText('8 × 4px');
  const submit = dialog.locator('#submit-furniture');
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page.locator('#furniture-image-status')).toContainText('가구 처리에서 진행 상황', { timeout: 10000 });
  expect(bodies).toHaveLength(1);
  expect(bodies[0]).toContain('filename="sofa.avif"');
  expect(bodies[0]).toContain('Content-Type: image/avif');
});
