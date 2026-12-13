import { test, expect } from '@playwright/test';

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
