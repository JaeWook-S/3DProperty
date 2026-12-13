import { test, expect } from '@playwright/test';

// An iPad opens the dev server at http://<Mac IP>:5173. That is not a secure context, so the
// page has no crypto.subtle. Remove it here before any app code runs to reproduce that page.
test.beforeEach(async ({ page }) => {
  await page.routeWebSocket('**/*', socket => socket.close());
  await page.addInitScript(() => { delete Crypto.prototype.subtle; });
});

test('without crypto.subtle baked lighting and registered furniture still pass their SHA-256 checks', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?studio=0&variant=112a-expanded-archisketch&test=1&quality=light&finish=original');
  await expect(page.locator('body')).toHaveAttribute('data-load-state', 'ready', { timeout: 90000 });
  expect(await page.evaluate(() => typeof crypto.subtle)).toBe('undefined');
  // The UV buffer is verified with SHA-256 before baked lighting may turn on.
  await expect.poll(() => page.evaluate(() => window.__walkthrough.getState().bakedLighting?.status), { timeout: 60000 }).toBe('ready');
  const furniture = await page.evaluate(async () => {
    const { CATALOG_FURNITURE, loadCatalogFurniture } = await import('/src/walkthrough/catalog-furniture.js');
    const results = [];
    for (const asset of CATALOG_FURNITURE) {
      try { const group = await loadCatalogFurniture(asset.id); results.push({ id: asset.id, ok: Boolean(group.children.length) }); }
      catch (error) { results.push({ id: asset.id, ok: false, error: error.message }); }
    }
    return results;
  });
  expect(furniture.length).toBeGreaterThan(0);
  for (const item of furniture) expect(item, item.id).toEqual({ id: item.id, ok: true });
  expect(errors).toEqual([]);
});
