import { test, expect } from '@playwright/test';

async function expectNoMiddleDots(page) {
  expect(await page.locator('body').innerText()).not.toContain('\u00b7');
}

test('selected address opens the site tour without a second household panel on the map', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('https://cdn.jsdelivr.net/**', route => route.fulfill({contentType:'text/css', body:''}));
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"></svg>',
  }));
  await page.goto('/?serviceView=map&locationId=acro-river-park');
  const sidebar = page.locator('.place-sidebar');
  await expect(sidebar).toBeVisible();
  await expect(page.getByRole('button', { name: /가구 등록/ })).toHaveCount(0);
  await expectNoMiddleDots(page);
  await expect(sidebar).not.toContainText(/3D 체험 가능|가구 반입 검토|출처/);
  await expect(sidebar.locator('#registered-results')).toContainText('아크로리버파크');
  await expect(sidebar.locator('select')).toHaveCount(0);
  await page.locator('#place-query').fill('아크로리버파크');
  await page.locator('#place-search button').click();
  const result = page.locator('#registered-results [data-place-id="acro-river-park"]');
  await expect(result).toHaveCSS('background-color', 'rgb(233, 233, 233)');
  await result.click();
  await expect(sidebar).toBeHidden();
  const site = page.frameLocator('#site-tour-frame');
  await expect(site.locator('body')).toHaveAttribute('data-load-state', 'ready', { timeout: 90000 });
  await expect(site.locator('#tour-controls')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(site.locator('#tour-views [aria-pressed=true]')).toHaveCSS('background-color', 'rgb(38, 38, 38)');
  await site.locator('#tour-building').selectOption('104');
  await site.locator('#tour-floor-rail [data-floor="16"]').click();
  await site.locator('#tour-unit').click(); await site.locator('#tour-unit-list [data-unit="1604"]').click();
  await expect(site.locator('#tour-interior')).toBeEnabled();
  await expectNoMiddleDots(page);
  await page.locator('[data-service-view="map"]').click();
  await expect(sidebar).toBeVisible();
  await expect(sidebar.locator('select, #place-detail, #selection-sources')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('home, house tours and my home share a white background', async ({ page }) => {
  await page.goto('/');
  const home = page.locator('#location-hero');
  await expect(page.locator('#open-my-home')).toBeVisible({ timeout: 90000 });
  const background = 'rgb(255, 255, 255)';
  await expect(home).toHaveCSS('background-color', background);
  await expect(page.getByRole('button', { name: /가구 등록/ })).toHaveCount(0);
  await expectNoMiddleDots(page);
  await page.locator('#open-tours').click();
  await expect(page.locator('#tours-page')).toBeVisible();
  await expect(page.locator('#tours-page')).toHaveCSS('background-color', background);
  await expectNoMiddleDots(page);
  await page.locator('#nav-plan').click();
  await expect(page.locator('#plan-pane')).toBeVisible();
  await expect(page.locator('#plan-pane')).toHaveCSS('background-color', background);
  await expectNoMiddleDots(page);
  await page.getByRole('button', { name: /가구 등록/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectNoMiddleDots(page);
  await page.keyboard.press('Escape');
  // 12/13: '지도에서 위치 찾기' 버튼을 뺐다. 메뉴의 '새로운 집 찾기'로 지도에 간다.
  await expect(page.getByRole('link', { name: '지도에서 위치 찾기' })).toHaveCount(0);
  await page.locator('#nav-complex').click();
  await expect(page.locator('.place-sidebar')).toBeVisible();
  await expect(page.getByRole('button', { name: /가구 등록/ })).toHaveCount(0);
});

// 12/13 미팅: 링크 복사와 평면 탭을 빼고, 지도에는 Cortex 등록 단지만 띄운다(빈 곳 클릭, 외부 검색, 도면 요청 없음).
test('the map lists only registered complexes and offers no copy link or plan tab', async ({ page }) => {
  const errors = [], outside = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (/photon\.komoot\.io|nominatim/.test(request.url())) outside.push(request.url()); });
  await page.route('https://cdn.jsdelivr.net/**', route => route.fulfill({contentType:'text/css', body:''}));
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({contentType:'image/svg+xml', body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"></svg>'}));
  await page.goto('/?test=1&serviceView=map');
  await page.waitForFunction(() => window.__mapService, null, { timeout: 60000 });
  await page.evaluate(() => window.__mapService.ready);
  await expect(page.locator('#copy-location-link')).toHaveCount(0);
  await expect(page.locator('.map-issue, #standalone-viewer')).toHaveCount(0);
  await expect(page.locator('[data-service-view]')).toHaveText(['지도', '단지투어', '실내 3D']);
  await expect(page.locator('#plan-request, #place-results, #clear-selected-point')).toHaveCount(0);
  const registered = await page.locator('#registered-results .place-card').count();
  expect(registered).toBeGreaterThan(1);
  // An empty spot on the map selects nothing.
  const box = await page.locator('#location-map').boundingBox();
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.7);
  await expect(page.locator('.place-pin')).toHaveCount(registered);
  expect(await page.evaluate(() => window.__mapService.state().selected)).toBeNull();
  // A search that matches no registered complex says so and keeps the registered list.
  await page.locator('#place-query').fill('서울역');
  await page.locator('#place-search button').click();
  await expect(page.locator('#search-status')).toHaveText('등록된 단지가 아니에요. 아래 Cortex 등록 단지에서 골라 주세요.');
  await expect(page.locator('#registered-results .place-card')).toHaveCount(registered);
  await page.locator('#place-query').fill('아크로');
  await page.locator('#place-search button').click();
  await expect(page.locator('#search-status')).toHaveText('');
  await expect(page.locator('#registered-results .place-card')).toHaveCount(1);
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test('an old plan address opens the unit interior instead', async ({ page }) => {
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({contentType:'image/svg+xml', body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"></svg>'}));
  await page.goto('/?test=1&serviceView=plan&locationId=acro-river-park&building=104&floor=16&unit=1604');
  await page.waitForFunction(() => window.__mapService, null, { timeout: 60000 });
  await page.evaluate(() => window.__mapService.ready);
  await expect(page.locator('#plan-stage')).toBeHidden();
  await expect(page.locator('#viewer-stage')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__mapService.state().selection.serviceView)).toBe('3d');
});

test('regional complexes show no river or street view; the Acro tour keeps them', async ({ page }) => {
  test.setTimeout(180000);
  for (const [locationId, count] of [['seoul-mapo-raemian-prugio', 0], ['acro-river-park', 1]]) {
    await page.goto(`/?test=1&locationId=${locationId}&serviceView=site`);
    const site = page.frameLocator('#site-tour-frame');
    await expect(site.locator('#tour-views [data-view="site"]')).toBeVisible({ timeout: 90000 });
    await expect(site.locator('#tour-views [data-view="river"]'), locationId).toHaveCount(count);
    await expect(site.locator('#tour-views [data-view="street"]'), locationId).toHaveCount(count);
    await expect(site.locator('#tour-complex')).toHaveCount(0);
  }
});

test('3D frames count their loading up to 100% and then show the controls guide for three seconds', async ({ page }) => {
  test.setTimeout(180000);
  await page.addInitScript(() => { window.progress = []; addEventListener('message', (e) => { if (e.data?.type === 'cortex:viewer-progress') window.progress.push(e.data.percent); }); });
  await page.goto('/?test=1&locationId=seoul-mapo-raemian-prugio&serviceView=site');
  const site = page.frameLocator('#site-tour-frame');
  await expect(page.locator('#site-stage .frame-progress span')).toHaveText('3D 단지를 불러오고 있어요');
  await expect(site.locator('body')).toHaveAttribute('data-load-state', 'ready', { timeout: 90000 });
  const values = await page.evaluate(() => window.progress);
  expect(values.length).toBeGreaterThanOrEqual(3);
  expect(values).toEqual([...values].sort((a, b) => a - b));
  expect(values.at(-1)).toBe(100);
  await expect(page.locator('#site-stage .frame-outline')).toBeHidden();
  const guide = site.locator('.controls-guide');
  await expect(guide).toBeVisible();
  await expect(guide).toContainText('왼쪽 드래그');
  await expect(guide).toHaveCount(0, { timeout: 8000 });
  // The interior counts the model download too; its guide closes on X.
  await page.evaluate(() => { window.progress = []; });
  await page.goto('/?test=1&locationId=acro-river-park&building=104&floor=16&unit=1604&serviceView=3d');
  await expect(page.locator('#viewer-stage .frame-progress span')).toHaveText('3D 세대 모델을 불러오고 있어요');
  const viewer = page.frameLocator('#service-viewer');
  await expect(viewer.locator('body')).toHaveAttribute('data-load-state', 'ready', { timeout: 90000 });
  await expect.poll(() => page.evaluate(() => window.progress.at(-1))).toBe(100);
  await expect(viewer.locator('.controls-guide')).toBeVisible();
  await viewer.locator('.controls-guide .cg-close').click();
  await expect(viewer.locator('.controls-guide')).toHaveCount(0);
});
