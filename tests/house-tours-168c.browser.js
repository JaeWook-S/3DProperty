import { test, expect } from '@playwright/test';
import { ROOMS_168C, themeFinishes168c } from '../src/interior/theme-finishes.js';

// 집들이 and concept themes on 우리 집 (168C 확장형): furniture in every room and real finish
// products per room, applied and undone together.
const plan = (page) => page.evaluate(() => window.__walkthrough.getState().variant);
async function open168c(page) {
  await page.goto('/?studio=1&test=1&quality=light&home=mine&entry=overview');
  await page.waitForFunction(() => window.__tours && window.__concepts && window.__themeFinishes && window.__walkthrough?.getState().variant === '168c-expanded-archisketch',
    null, { timeout: 120000 });
}
/** Finish id on every face of the bound plan, keyed by face key (null where nothing is applied). */
const assignments = (page) => page.evaluate(() => Object.fromEntries(window.__themeFinishes.interior.api.faces().map((f) => [f.key, window.__themeFinishes.interior.api.assignment(f.key)?.finishId ?? null])));

test('theme finishes reach every 168C room without opening the interior tab, and restore', async ({ page }) => {
  test.setTimeout(240000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open168c(page);
  const table = themeFinishes168c('white-oak');
  const before = await page.evaluate((t) => window.__themeFinishes.apply(t), table);
  const faces = await page.evaluate(() => window.__themeFinishes.interior.api.faces());
  const now = await assignments(page);
  const accent = await page.evaluate(() => window.__themeFinishes.interior.accentWall168c());
  for (const room of ROOMS_168C) {
    expect(now[`f|${room}`], room).toBe(table[room].floor);
    const walls = faces.filter((f) => f.kind === 'wall' && f.roomId === room).map((f) => f.key);
    expect(walls.length, room).toBeGreaterThan(0);
    for (const key of walls) expect(now[key], key).toBe(key === accent ? table[room].accent ?? table[room].wall : table[room].wall);
  }
  expect((await page.evaluate(() => window.__themeFinishes.interior.api.estimate())).totals.total).toBeGreaterThan(0);
  await page.evaluate((s) => window.__themeFinishes.restore(s), before);
  expect(Object.values(await assignments(page)).every((id) => id === null)).toBe(true);
  expect(errors).toEqual([]);
});

test('a theme accent lands on one room-sized feature wall of the 168C living room', async ({ page }) => {
  test.setTimeout(240000);
  await open168c(page);
  const table = themeFinishes168c('stone-walnut');
  await page.evaluate((t) => window.__themeFinishes.apply(t), table);
  const accent = await page.evaluate(() => window.__themeFinishes.interior.accentWall168c());
  const face = await page.evaluate((key) => window.__themeFinishes.interior.api.faces().find((f) => f.key === key), accent);
  expect(face.roomId).toBe('living-kitchen-hall');
  expect(face.area).toBeLessThan(12);
  const now = await assignments(page);
  expect(now[accent]).toBe('tl-dark-stone');
  expect(Object.entries(now).filter(([, id]) => id === 'tl-dark-stone').map(([key]) => key)).toEqual([accent]);
});

const L = 'living-kitchen-hall';
/** Model rooms holding the furniture a theme added. */
const themedRooms = (page) => page.evaluate(() => [...new Set(window.__themeFinishes.interior.api.furniture().filter((i) => i.id.startsWith('added-')).map((i) => i.room))].sort());
// A 집들이 theme lands once its GLB furniture has loaded (apply() may return before), so tests wait for it.
const appliedNow = (page) => page.evaluate(() => window.__concepts.state().applied);

test('컨셉 보기 works on 우리 집 168C: furniture in every room, room finishes, palette switch, clear', async ({ page }) => {
  test.setTimeout(240000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open168c(page);
  expect(await page.evaluate(() => window.__concepts.apply('newlywed', 'sage-white'))).toBe(true);
  expect(await themedRooms(page)).toEqual(expect.arrayContaining([L, 'bedroom-1', 'bedroom-2', 'bedroom-3', 'primary']));
  let now = await assignments(page);
  expect(now[`f|${L}`]).toBe(themeFinishes168c('sage-white')[L].floor);
  await page.evaluate(() => window.__concepts.setPalette('greige-terracotta'));
  now = await assignments(page);
  expect(now['f|primary']).toBe(themeFinishes168c('greige-terracotta').primary.floor);
  expect(now[`f|${L}`]).toBe(themeFinishes168c('greige-terracotta')[L].floor);
  await page.evaluate(() => window.__concepts.clear());
  expect(Object.values(await assignments(page)).every((id) => id === null)).toBe(true);
  expect(await appliedNow(page)).toBe(null);
  expect(errors).toEqual([]);
});

test('되돌리기 after a palette change goes back to before the theme', async ({ page }) => {
  test.setTimeout(240000);
  await open168c(page);
  const before = await page.evaluate(() => window.__concepts.snapshot());
  await page.evaluate(() => window.__concepts.apply('newlywed', 'sage-white', { tour: 'pink-small' }));
  await expect.poll(() => appliedNow(page), { timeout: 120000 }).toEqual({ concept: 'newlywed', palette: 'sage-white', tour: 'pink-small' });
  expect((await assignments(page))[`f|${L}`]).toBe(themeFinishes168c('sage-white', 'pink-small', 'sage-white')[L].floor);
  await page.evaluate(() => window.__concepts.setPalette('greige-terracotta'));
  await page.evaluate((s) => window.__concepts.restore(s), before);
  expect(Object.values(await assignments(page)).every((id) => id === null)).toBe(true);
  expect(await appliedNow(page)).toBe(null);
});

test('a saved 168C theme comes back after reload; unsaved goes away; an older saved layout still loads', async ({ page }) => {
  test.setTimeout(300000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // An older saved layout (no theme, no room finishes) loads as it was.
  await open168c(page);
  await page.evaluate(() => document.getElementById('save-layout').click());
  await page.reload();
  await open168c(page);
  expect(await appliedNow(page)).toBe(null);
  expect(Object.values(await assignments(page)).every((id) => id === null)).toBe(true);
  // Applied but not saved: a reload is back to before.
  await page.evaluate(() => window.__concepts.apply('newlywed', 'sage-white', { tour: 'pink-small' }));
  await expect.poll(() => appliedNow(page), { timeout: 120000 }).toEqual({ concept: 'newlywed', palette: 'sage-white', tour: 'pink-small' });
  await page.reload();
  await open168c(page);
  expect(await appliedNow(page)).toBe(null);
  // Saved: furniture, theme and room finishes come back together.
  await page.evaluate(() => window.__concepts.apply('newlywed', 'sage-white', { tour: 'pink-small' }));
  await expect.poll(() => appliedNow(page), { timeout: 120000 }).toEqual({ concept: 'newlywed', palette: 'sage-white', tour: 'pink-small' });
  const kinds = await page.evaluate(() => window.__themeFinishes.interior.api.furniture().map((i) => i.kind).sort());
  const finishes = await assignments(page);
  await page.evaluate(() => document.getElementById('save-layout').click());
  await page.reload();
  await open168c(page);
  await expect.poll(() => appliedNow(page), { timeout: 60000 }).toEqual({ concept: 'newlywed', palette: 'sage-white', tour: 'pink-small' });
  expect(await page.evaluate(() => window.__themeFinishes.interior.api.furniture().map((i) => i.kind).sort())).toEqual(kinds);
  expect(await assignments(page)).toEqual(finishes);
  expect(errors).toEqual([]);
});

test('우리 집에 적용하기 goes to 168C even when 112A is selected; 다른 세대 lets you pick a 112A plan', async ({ page }) => {
  test.setTimeout(300000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open168c(page);
  await page.evaluate(() => window.__tours.show('detail', 'olive-piano'));
  await expect(page.locator('.td-aside [data-home]')).toHaveCount(3);
  await expect(page.locator('.td-aside [data-home="168c-expanded"]')).toHaveAttribute('aria-checked', 'true'); // 168C by default
  await page.locator('.td-aside [data-home=basic]').click();
  await page.locator('#tour-apply-open').click();
  await expect(page.locator('#tour-apply-confirm')).toHaveText('우리 집(168C 확장형)에 적용하기');
  await expect(page.locator('#tour-apply [data-home]')).toHaveCount(0); // 우리 집 is 168C: nothing to pick
  await page.locator('#tour-apply-confirm').click();
  await expect.poll(() => plan(page), { timeout: 120000 }).toBe('168c-expanded-archisketch');
  await expect(page.locator('#tour-toast')).toContainText('우리 집(168C 확장형)에 적용했어요', { timeout: 120000 });
  await expect(page.locator('#tour-toast')).not.toContainText('그대로예요');
  await page.evaluate(() => window.__tours.show('detail', 'olive-piano'));
  await page.locator('#tour-apply-other').click();
  await expect(page.locator('#tour-apply [data-home]')).toHaveCount(10); // the two 112A plans and the eight regional units
  await expect(page.locator('#tour-apply [data-home=basic]')).toHaveAttribute('aria-checked', 'true'); // follows the 112A pick
  await expect(page.locator('#tour-apply-confirm')).toHaveText('112A 기본형에 적용하기');
  await page.locator('#tour-apply-confirm').click();
  await expect.poll(() => plan(page), { timeout: 120000 }).toBe('112a-basic-archisketch');
  await expect(page.locator('#tour-toast')).toContainText('우리 집(168C 확장형)은 그대로예요', { timeout: 120000 });
  expect(errors).toEqual([]);
});

test('applying a theme while walking on 168C keeps the walker standing', async ({ page }) => {
  test.setTimeout(240000);
  await open168c(page);
  await page.evaluate(() => { window.__studio.selectRoom?.('living-kitchen-hall'); document.getElementById('room-walk').click(); });
  await expect.poll(() => page.evaluate(() => window.__studio.inspect().mode)).toBe('tour');
  await page.evaluate(() => window.__concepts.apply('family-lounge', 'white-oak', { tour: 'mountain-white' }));
  await expect.poll(() => page.evaluate(() => window.__walkthrough.getState().standing)).toBe(true);
});

// The user's own finishes (a bathroom tile, a wall changed after the theme) are theirs: resetting,
// changing the palette or clearing the theme only puts back what the theme itself laid.
const seedTile = (page) => page.evaluate(() => { const it = window.__themeFinishes.interior; it.ensureBound(); it.api.applyFinish(['f|bathroom-1'], 'tl-hex-marble'); });

test('초기 배치 with no theme on 168C keeps the finishes the user set', async ({ page }) => {
  test.setTimeout(240000);
  await open168c(page);
  await seedTile(page);
  await page.evaluate(() => document.getElementById('reset-layout').click());
  expect((await assignments(page))['f|bathroom-1']).toBe('tl-hex-marble');
});

test('a palette change and clearing the theme keep the user\'s own finishes', async ({ page }) => {
  test.setTimeout(240000);
  await open168c(page);
  await seedTile(page);
  await page.evaluate(() => window.__concepts.apply('newlywed', 'sage-white'));
  const wall = await page.evaluate(() => window.__themeFinishes.interior.api.faces().find((f) => f.roomId === 'bedroom-1' && f.kind === 'wall').key);
  await page.evaluate((key) => window.__themeFinishes.interior.api.applyFinish([key], 'pa-green'), wall);
  await page.evaluate(() => window.__concepts.setPalette('greige-terracotta'));
  let now = await assignments(page);
  expect(now['f|bathroom-1']).toBe('tl-hex-marble');
  expect(now[wall]).toBe('pa-green');
  expect(now[`f|${L}`]).toBe(themeFinishes168c('greige-terracotta')[L].floor);
  await page.evaluate(() => window.__concepts.clear());
  now = await assignments(page);
  expect(now['f|bathroom-1']).toBe('tl-hex-marble');
  expect(now[wall]).toBe('pa-green');
  expect(now[`f|${L}`]).toBe(null);
});

test('되돌리기 from the first screen brings back the saved 168C layout and its finishes', async ({ page }) => {
  test.setTimeout(300000);
  await open168c(page);
  await seedTile(page);
  await page.evaluate(() => window.__themeFinishes.interior.api.moveFurniture('living-sofa', 18.4, 7.4));
  const sofa = await page.evaluate(() => window.__themeFinishes.interior.api.furniture().find((i) => i.id === 'living-sofa'));
  await page.evaluate(() => document.getElementById('save-layout').click());
  // The first screen: the interior is not bound yet, the saved layout not yet restored.
  await page.goto('/?studio=1&test=1&quality=light');
  await page.waitForFunction(() => window.__tours && window.__concepts && window.__themeFinishes && window.__walkthrough?.getState().variant === '168c-expanded-archisketch', null, { timeout: 120000 });
  await page.evaluate(() => window.__tours.applyToHome('pink-small', '168c-expanded'));
  await expect(page.locator('#tour-toast')).toBeVisible({ timeout: 120000 });
  await page.evaluate(() => document.querySelector('#tour-toast .tt-undo').click());
  const sofaNow = () => page.evaluate(() => { const i = window.__studio.inspect().items.find((it) => it.id === 'living-sofa'); return i && { x: i.x, z: i.z, deleted: i.deleted }; });
  await expect.poll(sofaNow, { timeout: 15000 }).toEqual({ x: sofa.x, z: sofa.z, deleted: false });
  expect((await assignments(page))['f|bathroom-1']).toBe('tl-hex-marble');
  expect(await appliedNow(page)).toBe(null);
});

test('the 168C detail page names 침실 3 the theme\'s way', async ({ page }) => {
  test.setTimeout(180000);
  await open168c(page);
  await page.evaluate(() => window.__tours.show('detail', 'pink-small'));
  await expect(page.locator('#tours-page')).toContainText('게스트룸');
  await expect(page.locator('#tours-page')).not.toContainText('Bedroom 3');
});

// 2026-12-07: 우리 집's living room, dining space, 안방 and 침실 1 are laid out by hand. Pieces of
// the theme's base layout left out of those rooms on purpose are drawn and listed as part of the
// new arrangement, not as furniture that cannot come along.
test('the 우리 집 sheet shows pieces left out of a hand-laid room as the new arrangement, not as excluded', async ({ page }) => {
  test.setTimeout(240000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open168c(page);
  await page.evaluate(() => window.__tours.show('detail', 'mountain-white'));
  await page.locator('#tour-apply-open').click();
  const sheet = page.locator('#tour-apply');
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('.pl-redesign').first()).toBeVisible({ timeout: 60000 });
  await expect(sheet.locator('.tp-legend .l-redesign')).toHaveText('우리 집 구성에서 뺌');
  // Nothing is left out because it does not fit, so no warning marks at all.
  await expect(sheet.locator('.pl-excluded')).toHaveCount(0);
  await expect(sheet.locator('li.s-excluded')).toHaveCount(0);
  await expect(sheet.locator('li.s-redesign em').first()).toHaveText('새 구성');
  expect(await sheet.locator('.pl-redesign').count()).toBe(await sheet.locator('li.s-redesign').count());
  expect(errors).toEqual([]);
});
