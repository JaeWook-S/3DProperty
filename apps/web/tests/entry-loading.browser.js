import { test, expect } from '@playwright/test';

test('the service entry and its redirects draw the requested page before boot', async ({ page }) => {
  await page.route(/\/src\/service-entry\.js(?:\?|$)/, route => route.fulfill({ contentType: 'text/javascript', body: '' }));
  for (const [query, destination] of [
    ['', 'home'], ['home=mine', 'my-home'], ['tours=all', 'tours'], ['furniture=1', 'furniture'],
    ['serviceView=map', 'map'], ['test=1', 'map'],
    ['serviceView=plan&locationId=unknown', 'map'],
    ['serviceView=3d&locationId=inha-university', 'site'],
    ['serviceView=plan&locationId=acro-river-park&previewMode=sample', 'plan'],
  ]) {
    await page.goto('/?' + query);
    await expect(page.locator('html')).toHaveAttribute('data-entry-view', destination);
    await expect(page.locator('#entry-shell')).toBeVisible();
    await expect(page.locator('#entry-shell [data-outline]:visible')).toHaveCount(1);
    await expect(page.locator('#entry-retry')).toBeHidden();
  }
});

test('a map configuration failure gives an actionable retry at the same location', async ({ page }) => {
  await page.route('**/map-config.json', route => route.fulfill({ status: 503, body: 'Unavailable' }), { times: 1 });
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>',
  }));
  await page.goto('/?serviceView=map&locationId=acro-river-park');
  await expect(page.locator('html')).toHaveAttribute('data-entry-state', 'error');
  await expect(page.locator('#entry-message')).toBeVisible();
  await expect(page.locator('#entry-shell')).not.toHaveAttribute('aria-busy', 'true');
  await page.locator('#entry-retry').click();
  await expect(page.locator('#place-query')).toBeVisible();
  await expect(page.locator('#entry-shell')).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get('locationId')).toBe('acro-river-park');
});
