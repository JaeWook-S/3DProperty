import { test, expect } from '@playwright/test';
import { TOUR_MODELS, tourCatalogKind } from '../src/concepts/tour-furniture.js';

// iPad first use (2026-12-13): right after a 집들이 the first orbit, the first walk and the first
// furniture list stalled, and were smooth on a second visit. Shaders are compiled and textures
// uploaded ahead (in short idle slices), so a first orbit or walk creates none; the furniture
// list shows ready-made thumbnails and downloads a piece only when it is placed.
// hasTouch makes Chromium answer (hover: none) and (pointer: coarse) like an iPad.
const IPAD = { viewport: { width: 1180, height: 820 }, hasTouch: true };
test.use(IPAD);
test.beforeEach(async ({ page }) => { await page.routeWebSocket('**/*', (socket) => socket.close()); });

const gpu = (page) => page.evaluate(() => { const info = window.__surfaceMaterials.renderer.info; return { programs: info.programs.length, textures: info.memory.textures }; });
async function fingers(page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  return { down: (...p) => send('touchStart', p), move: (...p) => send('touchMove', p), up: () => send('touchEnd', []) };
}
async function openHome(page) {
  await page.goto('/?studio=1&test=1&home=mine&entry=overview');
  await page.waitForFunction(() => window.__concepts && window.__walkthrough?.getState().variant === '168c-expanded-archisketch' && document.body.dataset.loadState === 'ready', null, { timeout: 120000 });
}

test('after a 집들이 and its warm-up, the first orbit and the first walk compile no shader and upload no texture', async ({ page }) => {
  test.setTimeout(420000);
  const errors = []; page.on('pageerror', (error) => errors.push(error.message));
  await openHome(page);
  await page.evaluate(() => window.__concepts.apply('hotel-minimal', 'greige-terracotta', { tour: 'hotel-condo' }));
  await expect.poll(() => page.evaluate(() => window.__concepts.state().applied?.tour), { timeout: 180000 }).toBe('hotel-condo');
  // What runs in the background once the 집들이 is in place: shader and texture warm-up, collision shapes.
  await page.evaluate(() => Promise.all([window.__walkthrough.whenWarm(), window.__surfaceMaterials.getActive().staging.whenPrepared()]));
  const warm = await gpu(page);
  expect(warm.programs).toBeGreaterThan(20);

  const touch = await fingers(page);
  const box = await page.locator('#viewport canvas').boundingBox();
  await touch.down([box.x + box.width / 2, box.y + box.height / 2]);
  for (let i = 0; i < 40; i++) await touch.move([box.x + box.width / 2 + 200 * Math.sin(i / 8), box.y + box.height / 2 + 40 * Math.sin(i / 13)]);
  await touch.up();
  await page.waitForTimeout(500);
  expect(await gpu(page), 'a first orbit').toEqual(warm);

  await page.locator('#mode-tour').tap();
  await page.waitForFunction(() => window.__walkthrough.getState().touchWalking, null, { timeout: 60000 });
  const start = (await page.evaluate(() => window.__walkthrough.getState())).position;
  const stick = await page.locator('.touch-stick').boundingBox();
  await touch.down([stick.x + stick.width / 2, stick.y + stick.height / 2]);
  for (let i = 0; i < 30; i++) { await touch.move([stick.x + stick.width / 2 + 40 * Math.sin(i / 6), stick.y + stick.height / 2 - 80]); await page.waitForTimeout(50); }
  await touch.up();
  await page.waitForTimeout(500);
  const walked = await page.evaluate(() => window.__walkthrough.getState());
  expect(Math.hypot(walked.position[0] - start[0], walked.position[2] - start[2]), 'the walker moved').toBeGreaterThan(0.3);
  expect(walked.standing).toBe(true);
  expect(await gpu(page), 'a first walk').toEqual(warm);

  // 인테리어 draws the home as the plan does (its walls cut by a plane): nothing new either.
  await page.evaluate(() => window.__studio.setMode('overview'));
  await page.locator('#mode-interior').tap();
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'interior');
  await page.waitForTimeout(1000);
  expect(await gpu(page), 'opening 인테리어').toEqual(warm);
  expect(errors).toEqual([]);
});

// 인테리어 → 가구 used to download every 집들이 GLB (50 files, 92 MB on an iPad) and render each
// thumbnail in a second WebGL context (7 s of PNG encoding). The list is now built from the specs
// with thumbnails rendered ahead (tools/house-tours/render-furniture-thumbnails.mjs); a piece's GLB
// downloads when it is placed, while its card shows that it is loading.
test('the furniture list shows every piece at once from thumbnails and downloads a piece only when it is placed', async ({ page }) => {
  test.setTimeout(300000);
  const errors = []; page.on('pageerror', (error) => errors.push(error.message));
  const glbs = [];
  page.on('request', (request) => { const path = new URL(request.url()).pathname; if (request.resourceType() === 'fetch' && path.includes('/assets/house-tours/') && path.endsWith('.glb')) glbs.push(path.split('/house-tours/')[1]); });
  await openHome(page);
  await page.locator('#mode-interior').tap();
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'interior');
  // No piece is drawn in the page: the plan's own pieces (168C's sofa and table) have thumbnails
  // rendered ahead too, so no second WebGL canvas draws and encodes one. (The finish swatches,
  // 132 px 2D canvases, are not counted.)
  await page.evaluate(() => {
    window.__encodes = 0;
    for (const name of ['toDataURL', 'toBlob']) {
      const encode = HTMLCanvasElement.prototype[name];
      HTMLCanvasElement.prototype[name] = function (...args) { if (this.width >= 300) window.__encodes++; return encode.apply(this, args); };
    }
  });
  await page.locator('[data-tab="furniture"]').tap();
  const listed = Object.keys(TOUR_MODELS).filter((kind) => tourCatalogKind(kind) === kind);
  await expect(page.locator('#ix-fn-grid .ix-card-furniture[data-kind="cmTeepee"]')).toHaveCount(1, { timeout: 10000 });
  const cards = await page.$$eval('#ix-fn-grid .ix-card-furniture', (nodes) => nodes.map((card) => ({ kind: card.dataset.kind, thumb: card.querySelector('.ix-thumb').style.backgroundImage })));
  for (const kind of listed) expect(cards.map((card) => card.kind), kind).toContain(kind);
  for (const card of cards.filter((card) => listed.includes(card.kind))) expect(card.thumb, card.kind).toMatch(new RegExp(`thumbnails/${card.kind}\\.webp`));
  for (const kind of ['sofa', 'coffee-table']) expect(cards.find((card) => card.kind === kind)?.thumb, kind).toMatch(new RegExp(`plan-thumbnails/168c-expanded-archisketch/${kind}\\.webp`));
  await expect.poll(() => page.$$eval('#ix-fn-grid .ix-card-furniture .ix-thumb', (thumbs) => thumbs.every((thumb) => thumb.style.backgroundImage)), { timeout: 30000 }).toBe(true);
  expect(await page.evaluate(() => window.__encodes), 'furniture thumbnails drawn in the page').toBe(0);
  await page.waitForTimeout(1500);
  expect(glbs, 'opening the list downloads no GLB').toEqual([]);

  // Placing a piece downloads its own file only; its card says it is loading meanwhile.
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route('**/common/teepee*.glb', async (route) => { await held; await route.continue(); });
  const card = page.locator('#ix-fn-grid .ix-card-furniture[data-kind="cmTeepee"]');
  await card.tap();
  await expect(card).toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('#interior-panel')).toContainText('불러오는 중');
  release();
  await expect.poll(() => page.evaluate(() => window.__studio.inspect().items.some((item) => !item.deleted && item.kind === 'cmTeepee')), { timeout: 60000 }).toBe(true);
  expect(glbs).toEqual(['common/teepee.mobile.glb']);
  await expect(page.locator('#ix-fn-grid .ix-card-furniture[data-kind="cmTeepee"]')).not.toHaveAttribute('aria-busy', 'true');
  expect(errors).toEqual([]);
});

// Cortex AI places a piece the home already has loaded when one fits (a 집들이's chair), as before
// the list showed pieces that are not loaded yet: "의자 놔줘" downloads nothing.
test('Cortex AI prefers a loaded piece: adding a chair after a 집들이 downloads no GLB', async ({ page }) => {
  test.setTimeout(300000);
  const errors = []; page.on('pageerror', (error) => errors.push(error.message));
  await openHome(page);
  await page.evaluate(() => window.__concepts.apply('hotel-minimal', 'greige-terracotta', { tour: 'hotel-condo' }));
  await expect.poll(() => page.evaluate(() => window.__concepts.state().applied?.tour), { timeout: 180000 }).toBe('hotel-condo');
  const glbs = [];
  page.on('request', (request) => { const path = new URL(request.url()).pathname; if (path.endsWith('.glb')) glbs.push(path); });
  const before = await page.evaluate(() => window.__studio.inspect().items.filter((item) => !item.deleted).length);
  await page.locator('#mode-cortex').tap();
  await page.locator('.nl-input').fill('거실에 의자 놔줘');
  await page.locator('.nl-send').tap();
  await expect(page.locator('.nl-log li.nl-msg').last()).toContainText('적용했어요', { timeout: 60000 });
  await expect.poll(() => page.evaluate(() => window.__studio.inspect().items.filter((item) => !item.deleted).length)).toBe(before + 1);
  expect(glbs).toEqual([]);
  expect(errors).toEqual([]);
});
