import { test, expect } from '@playwright/test';

// The 2D placement dock on a phone (2026-12-08): since 벽, 마감재 인테리어 → joined the 3D buttons
// (11/15) the row ran off a 390 px screen — 둘러보기 squeezed to 20 px and past the edge, 회전
// over 배치 저장. Every control stays on screen, wide enough to read, and apart from the others.
test.use({ viewport: { width: 390, height: 844 } });
test('the 2D placement dock fits a phone: every control on screen, none squeezed or overlapping', async ({ page }) => {
  test.setTimeout(240000);
  await page.goto('/?studio=1&entry=edit&variant=112a-expanded-archisketch&test=1&quality=light');
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'edit', { timeout: 120000 });
  await expect(page.locator('#room-walk')).toBeVisible();
  const boxes = await page.evaluate(() => [...document.querySelectorAll('#editor-dock button, #editor-dock label')]
    .filter((e) => e.offsetParent && getComputedStyle(e).visibility !== 'hidden')
    .map((e) => { const r = e.getBoundingClientRect(); return { name: e.id || e.textContent.trim().slice(0, 14), l: r.left, r: r.right, t: r.top, b: r.bottom }; }));
  expect(boxes.length).toBeGreaterThan(5);
  for (const b of boxes) {
    expect(b.l >= 0 && b.r <= 390, `${b.name} ${b.l.toFixed(0)}–${b.r.toFixed(0)}`).toBe(true);
    expect(b.r - b.l, `${b.name} width`).toBeGreaterThan(40);
  }
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) {
    if (a.l === b.l && a.r === b.r && a.t === b.t && a.b === b.b) continue; // a label and its own box
    const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
    expect(w > 1 && h > 1, `${a.name} overlaps ${b.name}`).toBe(false);
  }
});
