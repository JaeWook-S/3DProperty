import { test, expect } from '@playwright/test';

const unit = 'locationId=acro-river-park&building=107&floor=11&unit=1104&sampleVariant=112a-basic-archisketch';

// 12/13: 지도 앱의 평면 탭을 뺐다(da4f133). 평면 화면 코드는 데모 뒤 정리할 때 이 테스트와 함께 지운다.
test.skip('the plan reserves its canvas while loading, exposes failures and reuses the ready plan', async ({ page }) => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  let requests = 0;
  await page.route('**/floorplans/*.json', async route => {
    if (++requests === 1) {
      await pending;
      return route.fulfill({ status: 503, body: '' });
    }
    return route.continue();
  });
  await page.goto(`/?serviceView=plan&${unit}`, { waitUntil: 'domcontentloaded' });
  const plan = page.locator('#service-plan');
  await expect(plan).toHaveAttribute('aria-busy', 'true');
  await expect(plan).toHaveCSS('outline-style', 'solid');
  await expect(page.locator('#plan-room-note')).toHaveClass(/visually-hidden/);
  release();
  await expect(plan).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('#plan-room-note')).toHaveText('평면 자료를 불러오지 못했습니다.');
  await expect(page.locator('#plan-room-note')).not.toHaveClass(/visually-hidden/);
  await page.locator('[data-service-view="plan"]').click();
  await expect(plan.locator('[data-room]').first()).toBeVisible();
  await page.locator('[data-service-view="map"]').click();
  await page.locator('[data-service-view="plan"]').click();
  await expect(plan.locator('[data-room]').first()).toBeVisible();
  expect(requests).toBe(2);
});

test('mobile tour and indoor placeholders give way to the corresponding frame on its ready message', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const viewer = 'http://127.0.0.1:15739/viewer/';
  await page.route(url => url.origin === new URL(viewer).origin, route =>
    route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><html lang="ko"><body>공간</body></html>' }));
  await page.goto(`/?serviceView=site&${unit}&viewerUrl=${encodeURIComponent(viewer)}`);
  for (const [view, stage, frame] of [['site', 'site-stage', 'site-tour-frame'], ['3d', 'viewer-stage', 'service-viewer']]) {
    await page.locator(`[data-service-view="${view}"]`).click();
    const outline = page.locator(`#${stage} .frame-outline`);
    const viewport = page.locator(`#${frame}`);
    await expect(outline).toBeVisible();
    await expect(outline).toHaveAttribute('aria-hidden', 'true');
    await expect(viewport).toHaveAttribute('aria-busy', 'true');
    const content = page.frameLocator(`#${frame}`).locator('body');
    await expect(content).toHaveText('공간');
    await content.evaluate(() => parent.postMessage({ type: 'cortex:viewer-ready' }, new URL(document.referrer).origin));
    await expect(outline).toBeHidden();
    await expect(viewport).toHaveAttribute('aria-busy', 'false');
    await expect(viewport).not.toHaveAttribute('inert', '');
  }
  await page.locator('[data-service-view="site"]').click();
  await expect(page.locator('#site-stage .frame-outline')).toBeHidden();
});
