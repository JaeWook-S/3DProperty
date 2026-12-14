import { test, expect } from '@playwright/test';

// Furniture rotation by any angle (2026-12-14): the 회전 button asks for an angle, and an arc on the floor
// wrapping the front of the selected piece in the 3D view (as in Archisketch) turns it as it is dragged
// along, by mouse or by finger.
const IPAD = { viewport: { width: 1180, height: 820 }, hasTouch: true };
const IPAD_PORTRAIT = { viewport: { width: 820, height: 1180 }, hasTouch: true };
test.beforeEach(async ({ page }) => { await page.routeWebSocket('**/*', socket => socket.close()); });

async function openFurniture(page, press = 'click') {
  await page.goto('/?studio=1&test=1&quality=light&home=mine&entry=overview');
  await page.waitForFunction(() => window.__studio && window.__interior && document.body.dataset.loadState === 'ready', null, { timeout: 120000 });
  await page.locator('#mode-interior')[press]();
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'interior', { timeout: 60000 });
  await page.locator('[data-tab="furniture"]')[press]();
  await expect.poll(() => page.evaluate(() => window.__interior.furniture().length), { timeout: 60000 }).toBeGreaterThan(0);
}
// Selects the sofa (the home's largest piece, so its handle sits inside the 3D view) and returns its id.
async function selectSofa(page) {
  const id = await page.evaluate(() => window.__interior.furniture().find(f => /소파/.test(f.title))?.id ?? window.__interior.furniture()[0].id);
  await page.evaluate(id => window.__interior.selectFurniture(id), id);
  await expect(page.locator('#ix-fn-selection')).toBeVisible();
  return id;
}
const angleOf = (page, id) => page.evaluate(id => window.__interior.furniture().find(f => f.id === id).angle, id);
// Degrees turned clockwise (seen from above) from one angle to another. A clockwise turn lowers the angle.
const turned = (from, to) => { let d = ((from - to) * 180 / Math.PI) % 360; if (d > 180) d -= 360; if (d <= -180) d += 360; return Math.round(d * 10) / 10 || 0; };
const camera = page => page.evaluate(() => JSON.stringify(window.__studio.inspect().contextCamera));
// Screen points along the arc, from its middle (0) to `deg` degrees clockwise around the piece, in steps.
const arcPath = (page, deg, steps = 8) => page.evaluate(([deg, steps]) => Array.from({ length: steps + 1 }, (_, i) => window.__interior.ringPoint(deg * i / steps)), [deg, steps]);
async function mouseAlong(page, path) {
  await page.mouse.move(...path[0]); await page.mouse.down();
  for (const point of path.slice(1)) await page.mouse.move(...point, { steps: 2 });
}
async function touchAlong(page, path) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  await send('touchStart', [path[0]]);
  for (const point of path.slice(1)) await send('touchMove', [point]);
  await send('touchEnd', []);
}

test('회전 asks for an angle and turns the piece by it either way, one undo step each', async ({ page }, info) => {
  test.setTimeout(240000);
  await openFurniture(page);
  const id = await selectSofa(page);
  const start = await angleOf(page, id);
  const panel = page.locator('#ix-fn-rotate');
  await expect(panel).toBeHidden();
  await page.locator('#ix-fn-selection').getByRole('button', { name: '회전', exact: true }).click();
  await expect(panel).toBeVisible();
  await page.locator('#ix-rotate-deg').fill('30');
  await page.locator('#ix-rotate-cw').click();
  await expect.poll(async () => turned(start, await angleOf(page, id))).toBe(30);
  await expect(page.locator('#ix-status')).toContainText('시계 방향으로 30°');
  // A preset fills the box; the other button turns the other way. The box stays open for the next turn.
  await panel.getByRole('button', { name: '45°', exact: true }).click();
  await expect(page.locator('#ix-rotate-deg')).toHaveValue('45');
  await page.locator('#ix-rotate-ccw').click();
  await expect.poll(async () => turned(start, await angleOf(page, id))).toBe(-15);
  await expect(panel).toBeVisible();
  // The card shows which way the piece now faces (clockwise from where the model faces at angle 0).
  const heading = (((Math.round(-start * 180 / Math.PI) - 15) % 360) + 360) % 360;
  await expect(page.locator('#ix-fn-selection')).toContainText(`방향 ${heading}°`);
  await page.screenshot({ path: info.outputPath('rotate-panel.png') });
  // Each turn is one undo step.
  await page.evaluate(() => window.__interior.undo());
  await expect.poll(async () => turned(start, await angleOf(page, id))).toBe(30);
  // Enter turns clockwise; an angle out of range turns nothing and says why.
  await page.locator('#ix-rotate-deg').fill('15');
  await page.locator('#ix-rotate-deg').press('Enter');
  await expect.poll(async () => turned(start, await angleOf(page, id))).toBe(45);
  await page.locator('#ix-rotate-deg').fill('0');
  await page.locator('#ix-rotate-cw').click();
  await expect(page.locator('#ix-status')).toHaveText('1~360 사이 각도를 넣어 주세요.');
  expect(turned(start, await angleOf(page, id))).toBe(45);
  // The list's turn button opens the same box for that piece.
  await page.locator('#ix-fn-list .ix-item-load').first().click();
  await expect(panel).toBeVisible();
  // Cortex AI turns by any angle through the same path.
  await page.evaluate(id => window.__interior.rotateFurniture(id, -45), id);
  await expect.poll(async () => turned(start, await angleOf(page, id))).toBe(0);
});

test('dragging the arc around a selected piece in 3D turns it with the pointer, not the camera', async ({ page }, info) => {
  test.setTimeout(240000);
  await openFurniture(page);
  const id = await selectSofa(page);
  // The arc is drawn for the selection, on the side facing the camera, inside the 3D view.
  const middle = await page.evaluate(() => window.__interior.ringPoint(0));
  expect(middle).not.toBeNull();
  const view = await page.locator('#viewport canvas').boundingBox();
  expect(middle[0]).toBeGreaterThan(view.x); expect(middle[0]).toBeLessThan(view.x + view.width);
  expect(middle[1]).toBeGreaterThan(view.y); expect(middle[1]).toBeLessThan(view.y + view.height);
  expect(await page.locator('#ix-rotate-handle').count()).toBe(0);
  const start = await angleOf(page, id), cam = await camera(page);
  await mouseAlong(page, await arcPath(page, 60));
  await expect(page.locator('#ix-tooltip')).toContainText('시계 60°');
  await page.screenshot({ path: info.outputPath('rotate-arc-drag.png') });
  await page.mouse.up();
  await expect.poll(async () => turned(start, await angleOf(page, id))).toBe(60);
  expect(await camera(page)).toBe(cam);
  // Back along the arc turns the other way; near a multiple of 45° it lands on it.
  await mouseAlong(page, await arcPath(page, -17)); await page.mouse.up();
  await expect.poll(async () => turned(start, await angleOf(page, id))).toBe(45);
  // One drag is one undo step.
  await page.evaluate(() => window.__interior.undo());
  await expect.poll(async () => turned(start, await angleOf(page, id))).toBe(60);
  // A tap on the arc opens the angle box.
  await page.mouse.click(...await page.evaluate(() => window.__interior.ringPoint(0)));
  await expect(page.locator('#ix-fn-rotate')).toBeVisible();
  // No arc without a selection, or on another tab.
  await page.evaluate(() => window.__interior.selectFurniture(null));
  await expect.poll(() => page.evaluate(() => window.__interior.ringPoint(0))).toBeNull();
  await page.evaluate(id => window.__interior.selectFurniture(id), id);
  await expect.poll(() => page.evaluate(() => window.__interior.ringPoint(0))).not.toBeNull();
  await page.locator('[data-tab="finish"]').click();
  await expect.poll(() => page.evaluate(() => window.__interior.ringPoint(0))).toBeNull();
});

test.describe('iPad', () => {
  test.use(IPAD);
  test('a finger drags the arc; the angle box fits a finger and does not zoom the page', async ({ page }, info) => {
    test.setTimeout(240000);
    await openFurniture(page, 'tap');
    const id = await selectSofa(page);
    const start = await angleOf(page, id), cam = await camera(page);
    // A finger a little off the drawn line still grabs the arc (its touch band is wider than the line).
    const path = await arcPath(page, 90);
    await touchAlong(page, [[path[0][0], path[0][1] + 8], ...path.slice(1)]);
    await expect.poll(async () => turned(start, await angleOf(page, id))).toBe(90);
    expect(await camera(page)).toBe(cam);
    await page.locator('#ix-fn-selection').getByRole('button', { name: '회전', exact: true }).tap();
    const input = page.locator('#ix-rotate-deg');
    await expect(input).toBeVisible();
    // 16px keeps iPad Safari from zooming into the field; the buttons are finger-sized.
    expect(parseFloat(await input.evaluate(node => getComputedStyle(node).fontSize))).toBeGreaterThanOrEqual(16);
    expect(await input.getAttribute('inputmode')).toBe('decimal');
    for (const button of await page.locator('#ix-fn-rotate button').all()) expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(36);
    await page.locator('#ix-fn-rotate').getByRole('button', { name: '15°', exact: true }).tap();
    await page.locator('#ix-rotate-ccw').tap();
    await expect.poll(async () => turned(start, await angleOf(page, id))).toBe(75);
    await page.screenshot({ path: info.outputPath('ipad-rotate.png') });
  });
});

test.describe('iPad portrait', () => {
  test.use(IPAD_PORTRAIT);
  test('the arc shows and turns the piece in portrait too', async ({ page }, info) => {
    test.setTimeout(240000);
    await openFurniture(page, 'tap');
    const id = await selectSofa(page);
    const path = await arcPath(page, -30);
    expect(path.every(Boolean)).toBe(true);
    // The arc is on the 3D view itself, not under the side sheet.
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, path[0])).toBe('CANVAS');
    const start = await angleOf(page, id);
    await touchAlong(page, path);
    await expect.poll(async () => turned(start, await angleOf(page, id))).toBe(-30);
    await page.screenshot({ path: info.outputPath('ipad-portrait-rotate.png') });
  });
});
