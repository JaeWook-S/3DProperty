import { test, expect } from '@playwright/test';

test('the first paint shows the destination layout before scripts or fonts arrive', async ({ page }, testInfo) => {
  // Keep the late resources out of the first paint even on a warm local server.
  let lateResources;
  await page.route(/\/src\/service-entry\.js(?:\?|$)|cdn\.jsdelivr\.net\//, async route => {
    await lateResources;
    await route.fulfill({ contentType: route.request().resourceType() === 'script' ? 'text/javascript' : 'text/css', body: '' });
  });
  for (const [view, query, width] of [
    ['home', '', 1280],
    ['my-home', 'studio=1&home=mine&entry=overview', 390],
    ['tours', 'tours=all', 1280],
    ['tour-detail', 'tours=pink-nursery', 390],
    ['home', 'tours=unknown-story', 390],
    ['furniture', 'studio=1&home=mine&entry=overview&furniture=1', 390],
    ['viewer', 'studio=0', 1280],
  ]) {
    let release;
    lateResources = new Promise(resolve => { release = resolve; });
    try {
      await page.setViewportSize({ width, height: 840 });
      await page.goto('/?' + query, { waitUntil: 'commit' });
      await expect(page.locator('html')).toHaveAttribute('data-entry-view', view);
      await expect(page.locator('html')).toHaveAttribute('data-entry-state', 'loading');
      const shell = page.locator('#entry-shell');
      await expect(shell).toBeVisible();
      await expect(shell).toHaveAttribute('aria-busy', 'true');
      await expect(shell.locator('[data-outline]:visible')).toHaveCount(1);
      await expect(page.locator('#entry-retry')).toBeHidden();
      const appearance = await shell.evaluate(element => {
        const message = element.querySelector('#entry-message');
        const messageStyle = getComputedStyle(message);
        const messageBox = message.getBoundingClientRect();
        const outlines = [...element.querySelectorAll('[aria-hidden="true"], [aria-hidden="true"] *')].filter(node => {
          const box = node.getBoundingClientRect();
          return box.width > 30 && box.height > 10 && box.y < innerHeight && box.bottom > 0;
        });
        return {
          hiddenMessage: messageBox.width <= 1 || messageBox.height <= 1 || messageStyle.clipPath !== 'none' || messageStyle.clip !== 'auto',
          outlines: outlines.length,
          fits: document.documentElement.scrollWidth === innerWidth,
        };
      });
      expect(appearance.hiddenMessage).toBe(true);
      expect(appearance.outlines).toBeGreaterThan(2);
      expect(appearance.fits).toBe(true);
    } finally {
      release();
    }
    await page.waitForLoadState('load');
    // The stub entry script leaves the outline in place. Capture after the font
    // request finishes so Playwright's screenshot does not wait on the held font.
    if (!query || view === 'my-home') await page.screenshot({ path: testInfo.outputPath(view + '-loading.png') });
  }
});

test('a failed studio import offers a retry and then reveals the requested home', async ({ page }) => {
  await page.route(/\/src\/walkthrough\/main\.js(?:\?|$)/, route => route.abort(), { times: 1 });
  await page.goto('/?studio=1&home=mine&entry=overview&quality=light');
  await expect(page.locator('html')).toHaveAttribute('data-entry-state', 'error');
  await expect(page.locator('#entry-message')).toBeVisible();
  await page.locator('#entry-retry').click();
  await expect(page.locator('#plan-pane')).toBeVisible({ timeout: 90000 });
  await expect(page.locator('#entry-shell')).toHaveCount(0);
});
