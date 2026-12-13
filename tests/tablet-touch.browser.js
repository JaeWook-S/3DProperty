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
