import { test, expect } from '@playwright/test';

// iPad parity (2026-12-13): what a laptop does with keys or hover, a touch-only tablet does by tapping.
// hasTouch makes Chromium answer (hover: none) and (pointer: coarse) like iPad Safari.
const IPAD = { viewport: { width: 1180, height: 820 }, hasTouch: true };
test.beforeEach(async ({ page }) => { await page.routeWebSocket('**/*', socket => socket.close()); });

const state = page => page.evaluate(() => window.__walkthrough.getState());
const ready = page => expect(page.locator('body')).toHaveAttribute('data-load-state', 'ready', { timeout: 90000 });
async function aimFurniture(page, kind = 'sofa') {
  const found = await page.evaluate(kind => {
    const tour = window.__walkthrough, item = tour.inspectStagedFurniture().find(item => item.kind === kind);
    if (!item) return false;
    const [x, y, z] = item.min.map((value, axis) => (value + item.max[axis]) / 2);
    for (const gap of [.7, 1, 1.5, 2]) for (const [px, pz] of [[item.min[0] - gap, z], [item.max[0] + gap, z], [x, item.min[2] - gap], [x, item.max[2] + gap]]) {
      try { tour.place(px, pz, x, z, y); if (tour.getState().furnitureTarget?.id === item.id) return true; } catch { /* next spot */ }
    }
    return false;
  }, kind);
  expect(found).toBe(true);
}
// Key hints styled to show (an ancestor may still be hidden at this moment).
const shown = (page, selector) => page.locator(selector).evaluateAll(nodes => nodes.filter(node => getComputedStyle(node).display !== 'none').length);

test.describe('iPad', () => {
  test.use(IPAD);

  test('walking by touch: aiming at furniture shows a tappable info button that opens the product card, not a door', async ({ page }, info) => {
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.goto('/?studio=0&variant=112a-expanded-archisketch&entry=overview&test=1&quality=light');
    await ready(page);
    await aimFurniture(page);
    await page.locator('#start').tap();
    await expect.poll(async () => (await state(page)).touchWalking).toBe(true);
    const target = (await state(page)).furnitureTarget;
    expect(target).not.toBeNull();
    const button = page.locator('#touch-walk .touch-info');
    await expect(button).toBeVisible();
    await expect(button).toHaveText('가구 정보 보기');
    // The keyboard hint under the crosshair is replaced, not shown twice.
    await expect(page.locator('#furniture-info-hint')).toBeHidden();
    const doors = (await state(page)).doors.map(door => door.target);
    await button.tap();
    await expect(page.locator('#furniture-info-card')).toBeVisible();
    expect((await state(page)).furnitureInfo.id).toBe(target.id);
    expect((await state(page)).doors.map(door => door.target)).toEqual(doors);
    await expect(button).toBeHidden();
    // No key names on a tablet: the close button reads as a plain action.
    await expect(page.locator('#furniture-info-close')).toHaveText(/닫고 둘러보기 계속/);
    expect(await page.locator('#furniture-info-close').evaluate(node => node.innerText.trim())).toBe('닫고 둘러보기 계속');
    await page.screenshot({ path: info.outputPath('ipad-product-card.png') });
    await page.locator('#furniture-info-close').tap();
    await expect(page.locator('#furniture-info-layer')).toBeHidden();
    await expect.poll(async () => (await state(page)).touchWalking).toBe(true);
    await expect(button).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('no keyboard hints are shown to a touch-only tablet', async ({ page }) => {
    await page.goto('/?studio=1&variant=112a-expanded-archisketch&entry=overview&test=1&quality=light');
    await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'overview', { timeout: 90000 });
    for (const selector of ['#minimap-toggle kbd', '#furniture-info-hint kbd', '#furniture-info-close kbd', '#walk-themes kbd', '#ix-paint-chip kbd']) {
      expect(await shown(page, selector), selector).toBe(0);
    }
  });
});

// Overview/edit product tags (src/walkthrough/furniture-hover.js) were mouse-hover only.
async function tapFurniture(page, kind = 'sofa') {
  let found = null;
  await expect.poll(async () => {
    const item = (await page.evaluate(() => window.__walkthrough.inspectStagedFurniture())).find(item => item.kind === kind);
    if (!item) return false;
    const rect = await page.locator('#viewport').boundingBox();
    for (const point of item.screenPoints) {
      if (point.x < rect.x + 18 || point.x > rect.x + rect.width - 18 || point.y < rect.y + 18 || point.y > rect.y + rect.height - 18) continue;
      // Only taps on the 3D view itself (not on a tag another piece already shows).
      if (!await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', [point.x, point.y])) continue;
      await page.touchscreen.tap(point.x, point.y);
      const shown = await page.locator('#furniture-hover-plus').evaluate((button, id) => !button.hidden && button.dataset.itemId === id, item.id);
      if (shown) { found = item; return true; }
    }
    return false;
  }, { timeout: 20000 }).toBe(true);
  return found;
}
async function touchDrag(page, from, to) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  await send('touchStart', [from]);
  for (let i = 1; i <= 6; i++) await send('touchMove', [[from[0] + (to[0] - from[0]) * i / 6, from[1] + (to[1] - from[1]) * i / 6]]);
  await send('touchEnd', []);
}

test.describe('iPad product tags', () => {
  test.use(IPAD);
  test('a tap on furniture in the 3D overview shows its + tag; the card and its shop link open by tap; a drag still orbits', async ({ page }, info) => {
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.route('**/furniture-products.yaml', route => route.fulfill({ contentType: 'text/yaml', body: 'version: 1\ndefaults:\n  name: "테스트 상품"\n  price: 123456\n  seller: "테스트 판매처"\n  url: "https://example.org/product"\n  placeholder: false\nproducts: {}\n' }));
    await page.goto('/?studio=1&variant=112a-expanded-archisketch&entry=overview&test=1&quality=light');
    await expect(page.locator('body')).toHaveAttribute('data-load-state', 'ready', { timeout: 90000 });
    await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'overview');
    const before = await page.evaluate(() => window.__studio.inspect());
    const item = await tapFurniture(page);
    await expect(page.locator('#furniture-hover-card')).toBeHidden();
    await page.locator('#furniture-hover-plus').tap();
    await expect(page.locator('#furniture-hover-card')).toBeVisible();
    await expect(page.locator('#furniture-hover-card')).toHaveAttribute('data-item-id', item.id);
    await expect(page.locator('#furniture-hover-link')).toBeVisible();
    await expect(page.locator('#furniture-hover-link')).toHaveAttribute('href', 'https://example.org/product');
    expect((await page.evaluate(() => window.__studio.inspect())).items).toEqual(before.items);
    await page.screenshot({ path: info.outputPath('ipad-overview-product-card.png') });
    await page.locator('#furniture-hover-close').tap();
    await expect(page.locator('#furniture-hover-card')).toBeHidden();
    // A one-finger drag orbits the view and never leaves a tag behind.
    const rect = await page.locator('#viewport').boundingBox(), camera = (await page.evaluate(() => window.__studio.inspect())).contextCamera;
    await touchDrag(page, [rect.x + 60, rect.y + 120], [rect.x + 220, rect.y + 170]);
    await expect.poll(() => page.evaluate(() => window.__studio.inspect().contextCamera)).not.toEqual(camera);
    await expect(page.locator('#furniture-hover-plus')).toBeHidden();
    expect((await page.evaluate(() => window.__studio.inspect())).items).toEqual(before.items);
    expect(errors).toEqual([]);
  });

  test('edit view: a tap shows the tag without moving or deleting anything; the 2D plan still selects and drags', async ({ page }) => {
    await page.goto('/?studio=1&variant=112a-expanded-archisketch&entry=edit&test=1&quality=light');
    await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'edit', { timeout: 90000 });
    const before = await page.evaluate(() => window.__studio.inspect());
    await tapFurniture(page);
    expect((await page.evaluate(() => window.__studio.inspect())).items).toEqual(before.items);
    // Selecting and dragging a piece on the 2D plan by touch works as before.
    const piece = page.locator('#layout-plan [data-item]').first(), box = await piece.boundingBox();
    await touchDrag(page, [box.x + box.width / 2, box.y + box.height / 2], [box.x + box.width / 2 + 40, box.y + box.height / 2]);
    await expect.poll(async () => JSON.stringify((await page.evaluate(() => window.__studio.inspect())).items)).not.toBe(JSON.stringify(before.items));
  });
});

// 인테리어 (interior studio): what needed Shift or the arrow keys.
async function openInterior(page, tab) {
  await page.goto('/?studio=1&test=1&quality=light&home=mine&entry=overview');
  await page.waitForFunction(() => window.__studio && window.__interior && document.body.dataset.loadState === 'ready', null, { timeout: 120000 });
  await page.locator('#mode-interior').tap();
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'interior', { timeout: 60000 });
  await page.locator(`[data-tab="${tab}"]`).tap();
}
// Plan metres → screen pixels through the plan's own transform.
const toScreen = (page, x, z) => page.locator('#layout-plan').evaluate((svg, [x, z]) => { const p = svg.createSVGPoint(); p.x = x; p.y = z; const s = p.matrixTransform(svg.getScreenCTM()); return [s.x, s.y]; }, [x, z]);
const partitionAngles = page => page.evaluate(() => window.__interior.structure().partitions.map(p => Math.round(Math.atan2(p.b[1] - p.a[1], p.b[0] - p.a[0]) * 180 / Math.PI)));

test.describe('iPad interior', () => {
  test.use(IPAD);
  test('the wall tool has an on-screen free-angle switch (Shift on a keyboard): partitions snap to 15° with it, 90° without', async ({ page }, info) => {
    test.setTimeout(240000);
    await openInterior(page, 'structure');
    await page.locator('[data-tool="build"]').tap();
    const toggle = page.locator('#ix-free-angle');
    await expect(toggle).toBeVisible();
    await expect(toggle).not.toBeChecked();
    // The largest room's middle, 30° from the x axis.
    const room = await page.locator('#layout-plan [data-room]').evaluateAll(nodes => {
      const boxes = nodes.map(node => node.getBBox()).sort((a, b) => b.width * b.height - a.width * a.height);
      return { x: boxes[0].x + boxes[0].width / 2, z: boxes[0].y + boxes[0].height / 2 };
    });
    const draw = async (dz) => {
      const from = await toScreen(page, room.x - 0.5, room.z + dz), to = await toScreen(page, room.x + 0.5, room.z + dz + 0.58);
      await touchDrag(page, from, to);
    };
    await draw(-0.6);
    await expect.poll(() => partitionAngles(page)).toHaveLength(1);
    expect(Math.abs((await partitionAngles(page))[0]) % 90).toBe(0);
    await toggle.tap();
    await expect(toggle).toBeChecked();
    await draw(0.2);
    await expect.poll(() => partitionAngles(page)).toHaveLength(2);
    expect((await partitionAngles(page))[1]).toBe(30);
    await page.screenshot({ path: info.outputPath('ipad-free-angle-partition.png') });
  });

  test('a selected piece of furniture moves 5 cm (or 1 cm) per tap of the on-screen arrows', async ({ page }) => {
    test.setTimeout(240000);
    await openInterior(page, 'furniture');
    await expect.poll(() => page.evaluate(() => window.__interior.furniture().length), { timeout: 60000 }).toBeGreaterThan(0);
    await page.locator('#ix-fn-list .ix-item-main').first().tap();
    const id = await page.evaluate(() => window.__interior.furniture().find(f => document.querySelector('#ix-fn-selection strong')?.textContent === f.title)?.id);
    expect(id).toBeTruthy();
    const at = () => page.evaluate(id => { const f = window.__interior.furniture().find(f => f.id === id); return [f.x, f.z]; }, id);
    const start = await at();
    const nudge = direction => page.locator(`#ix-fn-selection [data-nudge="${direction}"]`).tap();
    await nudge('right');
    await expect.poll(at).toEqual([+(start[0] + 0.05).toFixed(3), start[1]]);
    await nudge('left');
    await expect.poll(at).toEqual(start);
    const fine = page.locator('#ix-fn-selection #ix-nudge-fine');
    await expect(fine).toHaveAttribute('aria-pressed', 'false');
    await fine.tap();
    await expect(fine).toHaveAttribute('aria-pressed', 'true');
    await nudge('down');
    await expect.poll(at).toEqual([start[0], +(start[1] + 0.01).toFixed(3)]);
    await nudge('up');
    await expect.poll(at).toEqual(start);
    // Still selected after nudging, and the 1 cm choice stays on for the next taps.
    await expect(page.locator('#ix-fn-selection #ix-nudge-fine')).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('laptop', () => {
  test('keyboard hints stay as they were', async ({ page }) => {
    await page.goto('/?studio=0&variant=112a-expanded-archisketch&entry=overview&test=1&quality=light');
    await ready(page);
    expect(await page.locator('#furniture-info-hint').evaluate(node => node.textContent.replace(/\s+/g, ' ').trim())).toBe('P 가구 정보 보기');
    expect(await page.locator('#furniture-info-close').evaluate(node => node.textContent.replace(/\s+/g, ' ').trim())).toBe('P 닫고 둘러보기 계속');
    expect(await shown(page, '#minimap-toggle kbd')).toBe(await page.locator('#minimap-toggle kbd').count());
    await expect(page.locator('#touch-walk .touch-info')).toBeHidden();
  });
});
