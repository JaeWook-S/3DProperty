import { test, expect } from '@playwright/test';

// Furniture in 3D (2026-12-14): an X / Y / Z arrow handle (red, green, blue) moves the selected piece along one axis,
// height included; frames, a wall shelf and pendants are furniture too: a frame goes on the nearest wall (not over a
// window or door) and can be raised, a pendant hangs from the ceiling. 벽에 붙이기 backs any piece onto its wall.
const IPAD = { viewport: { width: 1180, height: 820 }, hasTouch: true };
test.beforeEach(async ({ page }) => { await page.routeWebSocket('**/*', socket => socket.close()); });

async function openFurniture(page, press = 'click') {
  await page.goto('/?studio=1&test=1&quality=light&home=mine&entry=overview');
  await page.waitForFunction(() => window.__studio && window.__interior && document.body.dataset.loadState === 'ready', null, { timeout: 120000 });
  await page.locator('#mode-interior')[press]();
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'interior', { timeout: 60000 });
  await page.locator('[data-tab="furniture"]')[press]();
  await expect.poll(() => page.evaluate(() => window.__interior.furniture().length), { timeout: 60000 }).toBeGreaterThan(0);
}
const piece = (page, id) => page.evaluate(id => window.__interior.furniture().find(f => f.id === id), id);
const camera = page => page.evaluate(() => JSON.stringify(window.__studio.inspect().contextCamera));
const sofaId = page => page.evaluate(() => window.__interior.furniture().find(f => /소파/.test(f.title))?.id);
// Adds a listed piece by its card and returns the new piece.
async function addByCard(page, kind) {
  const before = await page.evaluate(() => window.__interior.furniture().map(f => f.id));
  await page.locator(`#ix-fn-grid [data-kind="${kind}"]`).click();
  await expect.poll(() => page.evaluate(n => window.__interior.furniture().length > n.length, before), { timeout: 60000 }).toBe(true);
  return page.evaluate(before => window.__interior.furniture().find(f => !before.includes(f.id)), before);
}
// Distance from the piece's back edge to the nearest wall of its room and whether it faces into the room.
const onWall = (page, id) => page.evaluate(id => window.__interior.wallGap(id), id);
async function dragAxis(page, axis, dx, dy, touch = false) {
  const from = await page.evaluate(axis => window.__interior.gizmoPoint(axis), axis);
  expect(from, `${axis} handle on screen`).not.toBeNull();
  if (!touch) {
    await page.mouse.move(...from); await page.mouse.down();
    await page.mouse.move(from[0] + dx / 2, from[1] + dy / 2, { steps: 4 }); await page.mouse.move(from[0] + dx, from[1] + dy, { steps: 4 });
    await page.mouse.up();
    return;
  }
  const cdp = await page.context().newCDPSession(page);
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  await send('touchStart', [from]);
  for (let i = 1; i <= 8; i++) await send('touchMove', [[from[0] + dx * i / 8, from[1] + dy * i / 8]]);
  await send('touchEnd', []);
}

test('frames, the wall shelf and pendants are listed; a frame goes on a wall, a pendant hangs', async ({ page }, info) => {
  test.setTimeout(300000);
  await openFurniture(page);
  for (const kind of ['mwFrame', 'swFrame', 'swTriptych', 'swShelf', 'mwPendant', 'swPendant', 'opPendant']) {
    const card = page.locator(`#ix-fn-grid [data-kind="${kind}"]`);
    await expect(card, kind).toHaveCount(1);
    await expect(card.locator('.ix-fn-thumb'), `${kind} thumbnail`).toHaveAttribute('style', /background-image/);
  }
  const frame = await addByCard(page, 'mwFrame');
  expect(frame.title).toMatch(/액자/);
  // On a wall, facing into the room, its centre about 1.45 m up.
  const gap = await onWall(page, frame.id);
  expect(gap.distance).toBeLessThan(0.05);
  expect(gap.facesRoom).toBe(true);
  expect(gap.overOpening).toBe(false);
  expect(frame.y + frame.base + frame.height / 2).toBeCloseTo(1.45, 1);
  await expect(page.locator('#ix-fn-selection .ix-caution')).toHaveCount(0);
  const pendant = await addByCard(page, 'swPendant');
  expect(pendant.base).toBeGreaterThan(1.3);
  expect(pendant.y).toBe(0);
  await page.screenshot({ path: info.outputPath('frame-and-pendant.png') });
});

test('the X / Y / Z arrows move the selected piece along one axis, one undo step each', async ({ page }, info) => {
  test.setTimeout(300000);
  await openFurniture(page);
  const id = await sofaId(page);
  await page.evaluate(id => window.__interior.selectFurniture(id), id);
  for (const axis of ['X', 'Y', 'Z']) expect(await page.evaluate(axis => window.__interior.gizmoPoint(axis), axis), axis).not.toBeNull();
  const start = await piece(page, id), cam = await camera(page);
  // Up the screen along the green arrow raises it.
  await dragAxis(page, 'Y', 0, -70);
  await expect.poll(async () => (await piece(page, id)).y).toBeGreaterThan(0.1);
  let now = await piece(page, id);
  expect([now.x, now.z]).toEqual([start.x, start.z]);
  expect(await camera(page)).toBe(cam);
  await page.screenshot({ path: info.outputPath('gizmo-raised.png') });
  // Along the red arrow only x changes.
  const raised = now;
  await dragAxis(page, 'X', 70, 0);
  await expect.poll(async () => (await piece(page, id)).x).not.toBe(raised.x);
  now = await piece(page, id);
  expect([now.z, now.y]).toEqual([raised.z, raised.y]);
  // Each drag is one undo step.
  await page.evaluate(() => window.__interior.undo());
  await expect.poll(async () => (await piece(page, id)).x).toBe(raised.x);
  await page.evaluate(() => window.__interior.undo());
  await expect.poll(async () => (await piece(page, id)).y).toBe(0);
  // Never below the floor.
  await dragAxis(page, 'Y', 0, 120);
  await expect.poll(async () => (await piece(page, id)).y).toBe(0);
  // No arrows without a selection or on another tab.
  await page.evaluate(() => window.__interior.selectFurniture(null));
  await expect.poll(() => page.evaluate(() => window.__interior.gizmoPoint('Y'))).toBeNull();
  await page.evaluate(id => window.__interior.selectFurniture(id), id);
  await page.locator('[data-tab="finish"]').click();
  await expect.poll(() => page.evaluate(() => window.__interior.gizmoPoint('Y'))).toBeNull();
});

test('벽에 붙이기 backs a piece onto its nearest wall, facing into the room', async ({ page }) => {
  test.setTimeout(240000);
  await openFurniture(page);
  const id = await sofaId(page);
  await page.evaluate(id => window.__interior.selectFurniture(id), id);
  await page.locator('#ix-fn-selection').getByRole('button', { name: '벽에 붙이기' }).click();
  const gap = await onWall(page, id);
  expect(gap.distance).toBeLessThan(0.05);
  expect(gap.facesRoom).toBe(true);
  await page.evaluate(() => window.__interior.undo());
  expect((await onWall(page, id)).distance).toBeGreaterThan(0.05);
});

test.describe('iPad', () => {
  test.use(IPAD);
  test('a finger drags the green arrow to raise a frame', async ({ page }, info) => {
    test.setTimeout(300000);
    await openFurniture(page, 'tap');
    const frame = await addByCard(page, 'swFrame');
    await page.evaluate(id => window.__interior.selectFurniture(id), frame.id);
    const cam = await camera(page);
    await dragAxis(page, 'Y', 0, -60, true);
    await expect.poll(async () => (await piece(page, frame.id)).y).toBeGreaterThan(frame.y + 0.05);
    expect(await camera(page)).toBe(cam);
    // Still on its wall.
    expect((await onWall(page, frame.id)).distance).toBeLessThan(0.05);
    await page.screenshot({ path: info.outputPath('ipad-frame-raised.png') });
  });
});
