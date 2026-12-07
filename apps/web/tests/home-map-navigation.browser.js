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
  await site.locator('#tour-plan').click();
  await expect(page.locator('#plan-name')).toContainText('104동 1604호');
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
  await page.getByRole('link', { name: '지도에서 위치 찾기' }).click();
  await expect(page.locator('.place-sidebar')).toBeVisible();
  await expect(page.getByRole('button', { name: /가구 등록/ })).toHaveCount(0);
});
