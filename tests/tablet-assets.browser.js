import { test, expect } from '@playwright/test';
import { TOUR_FURNITURE_SPECS } from '../src/concepts/tour-furniture-spec.js';

// iPad (touch only) vs laptop: which 집들이 GLBs a tour loads and the quality a page starts at.
// hasTouch makes Chromium answer (hover: none) and (pointer: coarse) like an iPad.
const IPAD = { viewport: { width: 1180, height: 820 }, hasTouch: true };
test.beforeEach(async ({ page }) => { await page.routeWebSocket('**/*', socket => socket.close()); });

async function applyHotel(page, query = '') {
  const glbs = [];
  // The GLB downloads themselves (the dev server also serves `?import&url` modules that only name them).
  page.on('request', request => { const path = new URL(request.url()).pathname; if (request.resourceType() === 'fetch' && path.includes('/assets/house-tours/') && path.endsWith('.glb')) glbs.push(path.split('/house-tours/')[1]); });
  // Anything at all that names a mobile copy (a download or a dev-server URL module).
  glbs.mobileRequests = [];
  page.on('request', request => { if (request.url().includes('.mobile.glb')) glbs.mobileRequests.push(request.url()); });
  await page.goto(`/?studio=1&test=1${query}`);
  await page.waitForFunction(() => window.__concepts && document.body.dataset.loadState === 'ready', null, { timeout: 120000 });
  await page.evaluate(() => window.__concepts.apply('hotel-minimal', 'greige-terracotta', { tour: 'hotel-condo' }));
  await expect.poll(() => page.evaluate(() => window.__concepts.state().applied?.tour), { timeout: 120000 }).toBe('hotel-condo');
  return glbs;
}
const quality = page => page.evaluate(() => window.__walkthrough.getState().quality);

test.describe('iPad', () => {
  test.use(IPAD);
  test('a touch tablet loads the mobile 집들이 GLBs and starts at light quality, which the user can raise', async ({ page }) => {
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    const glbs = await applyHotel(page);
    expect(glbs.length).toBeGreaterThan(10);
    expect(glbs.filter(file => !file.endsWith('.mobile.glb'))).toEqual([]);
    expect(await quality(page)).toBe('light');
    await expect(page.locator('#quality')).toHaveValue('light');
    // The 집들이 pieces still show their (smaller) textures.
    const textured = await page.evaluate((specs) => {
      let largest = 0;
      for (const item of window.__surfaceMaterials.getActive().staging.items) if (!item.deleted && specs[item.kind]) item.group.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) for (const t of [m.map, m.normalMap, m.roughnessMap]) largest = Math.max(largest, t?.image?.width ?? 0, t?.image?.height ?? 0); });
      return largest;
    }, TOUR_FURNITURE_SPECS);
    expect(textured).toBeGreaterThan(0);
    expect(textured).toBeLessThanOrEqual(512);
    // The quality control still raises it, and the choice is kept in the URL.
    await page.evaluate(() => { const select = document.getElementById('quality'); select.value = 'high'; select.dispatchEvent(new Event('change')); });
    expect(await quality(page)).toBe('high');
    expect(new URL(page.url()).searchParams.get('quality')).toBe('high');
    expect(errors).toEqual([]);
  });
  test('?assets=full and ?quality= override the touch defaults', async ({ page }) => {
    const glbs = await applyHotel(page, '&assets=full&quality=balanced');
    expect(glbs.length).toBeGreaterThan(10);
    expect(glbs.filter(file => file.endsWith('.mobile.glb'))).toEqual([]);
    expect(await quality(page)).toBe('balanced');
  });
});

test.describe('laptop', () => {
  test('a laptop keeps the full GLBs and balanced quality; ?assets=mobile tries the mobile set', async ({ page, browser }) => {
    const glbs = await applyHotel(page);
    expect(glbs.length).toBeGreaterThan(10);
    expect(glbs.filter(file => file.endsWith('.mobile.glb'))).toEqual([]);
    // The mobile copies cost a laptop nothing, not even a dev-server request naming them.
    expect(glbs.mobileRequests).toEqual([]);
    expect(await quality(page)).toBe('balanced');
    const other = await browser.newPage();
    await other.routeWebSocket('**/*', socket => socket.close());
    const mobile = await applyHotel(other, '&assets=mobile');
    expect(mobile.filter(file => !file.endsWith('.mobile.glb'))).toEqual([]);
    expect(await quality(other)).toBe('balanced');
    await other.close();
  });
});
