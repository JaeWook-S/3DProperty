import { test, expect } from '@playwright/test';
import { displayText } from '../src/display-text.js';
import { generatedFixture } from './fixtures/generated-asset.js';

// A customer's own piece (made by 가구 등록): 내 가구, 고객 소유 instead of a price, out of the
// quote, and the P card says it is not for sale.
// As in tests/furniture-info.browser.js: real pointer lock needs a focused context and no lock prompt.
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-features=KeyboardAndPointerLockPrompt'] } });
test.beforeEach(async ({ page, context }) => {
  const session = await context.newCDPSession(page);
  await session.send('Emulation.setFocusEmulationEnabled', { enabled: true });
});

const { asset: fixture, bytes } = generatedFixture();
const asset = { ...fixture, revision: 'provider-blender-v1', title: '내 가구 · my-desk', source_filename: 'my-desk.jpg' };

async function enableMeasurement(page) {
  for (const file of ['furniture-registration.js', 'furniture-processing.js']) {
    await page.route(`**/${file}*`, async route => {
      const response = await route.fetch(), source = await response.text();
      const body = source.replace("measurementEnabled = import.meta.env?.VITE_FURNITURE_MEASUREMENT_ENABLED !== '0'", 'measurementEnabled = true');
      expect(body).not.toBe(source);
      await route.fulfill({ response, body });
    });
  }
  // Studio also skips loading registered pieces when measurement is off (src/walkthrough/studio.js
  // initializeGeneratedAssets), so turn that gate on too; the API below is mocked.
  await page.route(/\/src\/walkthrough\/studio\.js(?:\?|$)/, async route => {
    const response = await route.fetch(), source = await response.text();
    const body = source.replace("import.meta.env.VITE_FURNITURE_MEASUREMENT_ENABLED==='0'", 'false');
    expect(body).not.toBe(source);
    await route.fulfill({ response, body });
  });
}

test("a customer's own piece is under 내 가구, priced as 고객 소유, left out of the quote and shown so on the P card", async ({ page }) => {
  test.setTimeout(240000);
  await enableMeasurement(page);
  await page.route('**/api/furniture/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/assets')) return route.fulfill({ json: { assets: [asset] } });
    if (path.endsWith('/model.glb')) return route.fulfill({ contentType: 'model/gltf-binary', body: bytes });
    return route.fulfill({ json: { jobs: [] } });
  });
  await page.goto('/?variant=112a-expanded-archisketch&test=1&quality=light');
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'complex', { timeout: 90000 });
  await page.locator('#open-my-home').click();
  await page.locator('#room-edit').click();
  const mine = page.locator('#ix-fn-cats').getByRole('tab', { name: '내 가구' });
  await expect(mine).toBeVisible({ timeout: 30000 });
  await mine.click();
  const card = page.locator(`.ix-card-furniture[data-kind="generated:${asset.asset_id}"]`);
  await expect(page.locator('#ix-fn-grid .ix-card-furniture')).toHaveCount(1);
  await expect(card).toContainText('고객 소유');
  await card.click();
  await expect(page.locator('#ix-fn-list')).toContainText(displayText(asset.title));
  await expect(page.locator('#ix-fn-list li', { hasText: displayText(asset.title) }).locator('.ix-tag')).toHaveText('소유');
  await page.locator('[data-tab="estimate"]').click();
  await expect(page.locator('#ix-lines')).not.toBeEmpty({ timeout: 30000 });
  await expect(page.locator('#ix-lines')).not.toContainText(displayText(asset.title));
  // P in a walk: the card says it is the customer's own, with no price or shop.
  await page.locator('#mode-tour').click();
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'tour', { timeout: 30000 });
  await expect.poll(async () => (await page.evaluate(() => window.__walkthrough.getState())).locked, { timeout: 30000 }).toBe(true);
  const aimed = await page.evaluate(kind => {
    const tour = window.__walkthrough, item = tour.inspectStagedFurniture().find(i => i.kind === kind);
    if (!item) return false;
    const [x, y, z] = item.min.map((v, axis) => (v + item.max[axis]) / 2);
    for (const gap of [.7, 1, 1.5, 2]) for (const [px, pz] of [[item.min[0] - gap, z], [item.max[0] + gap, z], [x, item.min[2] - gap], [x, item.max[2] + gap]]) {
      try { tour.place(px, pz, x, z, y); if (tour.getState().furnitureTarget?.id === item.id) return true; } catch { /* next spot */ }
    }
    return false;
  }, `generated:${asset.asset_id}`);
  expect(aimed).toBe(true);
  await page.keyboard.press('p');
  await expect(page.locator('#furniture-info-card')).toBeVisible();
  await expect(page.locator('#furniture-info-owned')).toBeVisible();
  await expect(page.locator('#furniture-info-owned')).toContainText('고객 소유 가구');
  await expect(page.locator('#furniture-info-price')).toBeHidden();
  await expect(page.locator('#furniture-info-seller')).toHaveText('고객 소유');
});
