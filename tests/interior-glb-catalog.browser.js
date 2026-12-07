import { test, expect } from '@playwright/test';
import { KIT_KINDS } from '../src/concepts/kit.js';

// 인테리어 → 가구 offers GLB furniture only (2026-12-07): the code-built kit pieces (4인 소파,
// 서가 벽면장, 업라이트 피아노, ...) are gone from the list; 집들이 and shared GLBs, the CC0 models
// and the plan's own furniture stay. A theme that still places a kit piece keeps it in the room.
test('the interior furniture list has no code-built furniture', async ({ page }) => {
  test.setTimeout(300000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?studio=1&test=1&quality=light&home=mine&entry=overview');
  await page.waitForFunction(() => window.__studio && window.__walkthrough?.getState().variant === '168c-expanded-archisketch' && document.body.dataset.loadState === 'ready', null, { timeout: 120000 });
  await page.locator('#mode-interior').click();
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'interior', { timeout: 60000 });
  await page.locator('[data-tab="furniture"]').click();
  // The 집들이 GLBs arrive when the list first opens.
  await expect(page.locator('#ix-fn-grid .ix-card-furniture[data-kind="mwSofa"]')).toHaveCount(1, { timeout: 180000 });
  const kinds = await page.$$eval('#ix-fn-grid .ix-card-furniture', (cards) => cards.map((card) => card.dataset.kind));
  expect(kinds.filter((kind) => KIT_KINDS.includes(kind))).toEqual([]);
  for (const kind of ['mwRoundTable', 'mwConsole', 'mwWindowChair', 'swSofa', 'opPiano', 'cmLoveseat', 'cmTeepee']) expect(kinds, kind).toContain(kind);
  expect(kinds.some((kind) => kind.startsWith('cc0') || /catalog|chair|sofa/i.test(kind))).toBe(true);
  // A plain concept still lays out its kit pieces, and they stay movable: they are templates, just not offered.
  await page.evaluate(() => window.__concepts.apply('music-library', 'gray-olive'));
  await expect.poll(() => page.evaluate(() => window.__studio.inspect().items.some((p) => !p.deleted && p.kind === 'piano'))).toBe(true);
  // It has no product: the estimate leaves it out, and the price list has no code-built piece either.
  await page.locator('[data-tab="estimate"]').click();
  await expect(page.locator('#ix-lines')).not.toBeEmpty({ timeout: 30000 });
  await expect(page.locator('#ix-lines')).not.toContainText('업라이트 피아노');
  await expect(page.locator('#ix-lines')).not.toContainText('서가 벽면장');
  expect(errors).toEqual([]);
});

// The same in the older 꾸미기 (edit) screen: its 가구 추가 dropdown offers no code-built piece.
test('the 꾸미기 가구 추가 dropdown has no code-built furniture', async ({ page }) => {
  test.setTimeout(240000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?studio=1&test=1&quality=light&home=mine&entry=overview');
  await page.waitForFunction(() => window.__studio && window.__concepts && document.body.dataset.loadState === 'ready', null, { timeout: 120000 });
  // A plain concept registers the code-built pieces as templates (they lay out its rooms).
  await page.evaluate(() => window.__concepts.apply('music-library', 'gray-olive'));
  await expect.poll(() => page.evaluate(() => window.__studio.inspect().items.some((p) => !p.deleted && p.kind === 'piano'))).toBe(true);
  await page.evaluate(() => window.__studio.setMode('edit'));
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'edit', { timeout: 60000 });
  const options = await page.locator('#add-kind option').evaluateAll((nodes) => nodes.map((node) => node.value));
  expect(options.length).toBeGreaterThan(0);
  expect(options.filter((kind) => KIT_KINDS.includes(kind))).toEqual([]);
  expect(options).toContain('catalog:modern-arm-chair-01');
  expect(errors).toEqual([]);
});
