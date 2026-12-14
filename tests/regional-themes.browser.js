import { test, expect } from '@playwright/test';
import { OTHER_UNITS } from '../src/house-tours/tours.js';

// 집들이 on the regional units (지역 단지 8세대): the 다른 세대에 적용하기 sheet lists them, draws the
// unit's plan picture with the theme's furniture on it, and applies furniture, wall colour and
// floor finish there. 우리 집 (168C) stays as it was.
const MAPO = 'seoul-mapo-raemian-prugio--84a_basic_d2d896', HAEUNDAE = 'busan-haeundae-ipark--121c_basic_b69b6e';
const SONGDO_1 = 'incheon-songdo-thesharp-firstworld--84_basic_45f303', SONGDO_2 = 'incheon-songdo-thesharp-firstworld--84_basic_45f306';
const DORYONG = 'daejeon-doryong-smartcity-2--112_basic_774f5b';
const TITLES = ['112A 기본형', '112A 확장형', '마포래미안푸르지오 84A 기본형', '마포래미안푸르지오 84A 확장형', '분당 파크뷰 84 기본형',
  '송도 더샵 퍼스트월드 84 기본형 1', '송도 더샵 퍼스트월드 84 기본형 2', '해운대 아이파크 121C 기본형', '범어 두산위브더제니스 166A1 기본형', '도룡동 스마트시티 2단지 112 기본형'];

async function openHome(page) {
  await page.goto('/?studio=1&test=1&quality=light&home=mine&entry=overview');
  await page.waitForFunction(() => window.__tours && window.__concepts && window.__studio && window.__walkthrough?.getState().variant === '168c-expanded-archisketch', null, { timeout: 120000 });
}
const sheet = (page) => page.locator('#tour-apply');
const chip = (page, title) => sheet(page).getByRole('radio', { name: title, exact: true });
async function openOtherSheet(page, tour) {
  await page.evaluate((id) => window.__tours.openSheet(id, 'other'), tour);
  await expect(sheet(page)).toBeVisible();
}
/** Picks a unit in the sheet and applies; resolves once the studio shows that unit with the theme. */
async function applyTo(page, tour, title, key) {
  await openOtherSheet(page, tour);
  await chip(page, title).click();
  const confirm = page.locator('#tour-apply-confirm');
  await expect(confirm).toBeEnabled({ timeout: 30000 });
  await expect(confirm).toHaveText(`${title}에 적용하기`);
  // A toast from an earlier apply may still be up: close it, so the wait below is for this one
  // (since 12/8 a unit loads within that toast's 12 s, and the old one passed for the new).
  await page.evaluate(() => { const toast = document.querySelector('#tour-toast'); if (!toast.hidden) toast.querySelector('.tt-close').click(); });
  await confirm.click();
  await page.waitForFunction((k) => window.__walkthrough.getState().variant === k && document.body.dataset.loadState === 'ready' && !document.querySelector('#tour-toast').hidden, key, { timeout: 120000 });
}
const kinds = (page) => page.evaluate(() => window.__studio.inspect().items.filter((i) => !i.deleted).map((i) => i.kind));
const layout = (page) => page.evaluate(() => window.__studio.inspect().items.filter((i) => !i.deleted).map((i) => [i.kind, Math.round(i.x * 100), Math.round(i.z * 100)]).sort());
const surfaces = (page) => page.evaluate(() => window.__walkthrough.inspectSurfaces());

test('the 다른 세대 sheet offers ten units and draws the real plan with the theme on it', async ({ page }) => {
  test.setTimeout(240000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  expect(OTHER_UNITS).toHaveLength(10);
  // Hold the unit's model info back a moment so the waiting line is on screen.
  await page.route(/121C_basic_b69b6e\/.*model-info\.json/, async (route) => { await new Promise((resolve) => setTimeout(resolve, 1200)); await route.continue(); });
  await openHome(page);
  await openOtherSheet(page, 'stone-walnut');
  await expect(sheet(page).getByRole('radio')).toHaveText(TITLES);
  // The first unit is ready at once (112A 확장형): both figures are plan pictures with furniture.
  const figures = sheet(page).locator('.tp-compare figure');
  await expect(figures.nth(0).locator('image')).toHaveAttribute('href', /112A_expanded.*\.webp/);
  await expect(figures.nth(1).locator('image')).toHaveAttribute('href', /112A_expanded.*\.webp/);
  // A regional unit loads when picked.
  await chip(page, '해운대 아이파크 121C 기본형').click();
  await expect(sheet(page).locator('.tp-sheet-status')).toHaveText('도면을 불러오는 중…');
  await expect(figures.nth(1).locator('image')).toHaveAttribute('href', /121C_basic_b69b6e.*\.webp/, { timeout: 30000 });
  expect(await figures.nth(1).locator('.pl-item').count()).toBeGreaterThanOrEqual(8);
  await expect(figures.nth(1).locator('figcaption')).toHaveText('해운대 아이파크 121C 기본형');
  await expect(page.locator('#tour-apply-confirm')).toHaveText('해운대 아이파크 121C 기본형에 적용하기');
  await expect(sheet(page).locator('.tp-warning')).toHaveText('해운대 아이파크 121C 기본형 배치가 이 테마로 바뀌어요. 우리 집(168C 확장형)은 그대로예요.');
  // The reasons speak of this unit, not 우리 집.
  await expect(sheet(page).locator('.fit-verdict')).not.toContainText('우리 집');
  // Furniture is drawn inside the picture's unit: every piece within the plan's view box.
  const inside = await figures.nth(1).locator('svg').evaluate((svg) => {
    const { x, y, width, height } = svg.viewBox.baseVal;
    return [...svg.querySelectorAll('.pl-item')].every((item) => [...item.points].every((p) => p.x >= x && p.x <= x + width && p.y >= y && p.y <= y + height));
  });
  expect(inside).toBe(true);
  // Two units share a name but not a plan: each chip is its own unit.
  const hrefs = [];
  for (const title of ['송도 더샵 퍼스트월드 84 기본형 1', '송도 더샵 퍼스트월드 84 기본형 2']) {
    await chip(page, title).click();
    await expect(page.locator('#tour-apply-confirm')).toHaveText(`${title}에 적용하기`, { timeout: 30000 });
    await expect(page.locator('#tour-apply-confirm')).toBeEnabled({ timeout: 30000 });
    hrefs.push(await figures.nth(1).locator('image').getAttribute('href'));
  }
  expect(hrefs[0]).toMatch(/84_basic_45f303/);
  expect(hrefs[1]).toMatch(/84_basic_45f306/);
  // The plan buttons on the 집들이 pages stay the three plans.
  await sheet(page).locator('.tp-close').click();
  await page.evaluate(() => window.__tours.show('detail', 'stone-walnut'));
  await expect(page.locator('#tours-page .fit-card .tp-seg button')).toHaveText(['168C 확장형', '112A 기본형', '112A 확장형']);
  expect(errors).toEqual([]);
});

test('a plan that fails to load says so and keeps the sheet usable', async ({ page }) => {
  test.setTimeout(240000);
  await page.route(/121C_basic_b69b6e\/.*model-info\.json/, (route) => route.abort());
  await openHome(page);
  await openOtherSheet(page, 'olive-piano');
  await chip(page, '해운대 아이파크 121C 기본형').click();
  await expect(sheet(page).locator('.tp-sheet-status')).toHaveText('도면을 불러오지 못했어요.', { timeout: 30000 });
  await expect(page.locator('#tour-apply-retry')).toBeVisible();
  await expect(page.locator('#tour-apply-confirm')).toHaveCount(0);
  // Other units still work.
  await chip(page, '마포래미안푸르지오 84A 기본형').click();
  await expect(sheet(page).locator('.tp-compare figure').nth(1).locator('image')).toHaveAttribute('href', /84A_basic_d2d896/, { timeout: 30000 });
  await expect(page.locator('#tour-apply-confirm')).toBeEnabled();
});

test('a 집들이 applies to 마포 84A 기본형 with its furniture, walls and floor, and 되돌리기 restores the model', async ({ page }) => {
  test.setTimeout(300000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openHome(page);
  const home = await layout(page);
  await applyTo(page, 'stone-walnut', '마포래미안푸르지오 84A 기본형', MAPO);
  const placed = await kinds(page);
  for (const kind of ['swSofa', 'swRug', 'swCoffeeTable', 'swSideboard', 'swDiningTable', 'swChair', 'swBed', 'swGuestBed']) expect(placed, kind).toContain(kind);
  await expect(page.locator('#tour-toast')).toContainText('마포래미안푸르지오 84A 기본형에 적용했어요');
  await expect(page.locator('#tour-toast')).toContainText('우리 집(168C 확장형)은 그대로예요');
  // Walls take the palette's stone grey, living room and bedroom floors the walnut planks;
  // the ceiling, balcony and bathroom floors stay as modelled. 12/14: 마포 84A 기본형은 마감본(finish-v1)이라
  // 바닥마다 원래 무늬(마루, 타일)가 있다. 발코니와 욕실 바닥은 되돌린 뒤와 같은지로 본다.
  await expect.poll(async () => (await surfaces(page)).wall.color, { timeout: 30000 }).toBe('#3c3d3f');
  const themed = await surfaces(page);
  expect(themed.wall.material).toBe('Regional wall');
  expect(themed.ceiling.color).not.toBe('#3c3d3f');
  expect(themed['floor:living-kitchen-hall'].textured).toBe(true);
  expect(themed['floor:bedroom-01'].textured).toBe(true);
  expect(await page.evaluate(() => window.__walkthrough.getState().finish)).toBe('walnut');
  // 되돌리기: no theme furniture, the model's own colours again.
  await page.locator('#tour-toast .tt-undo').click();
  await expect.poll(async () => (await kinds(page)).filter((kind) => kind.startsWith('sw')).length, { timeout: 30000 }).toBe(0);
  await expect.poll(async () => (await surfaces(page))['floor:living-kitchen-hall'].color, { timeout: 30000 }).not.toBe(themed['floor:living-kitchen-hall'].color);
  const restored = await surfaces(page);
  expect(restored.wall.color).toBe(restored.ceiling.color);
  expect(restored['floor:balcony-01']).toEqual(themed['floor:balcony-01']);
  expect(restored['floor:bathroom-01']).toEqual(themed['floor:bathroom-01']);
  expect(await page.evaluate(() => window.__walkthrough.getState().finish)).toBe('original');
  // 우리 집 is as it was.
  await page.locator('#nav-plan').click();
  await page.waitForFunction(() => window.__walkthrough.getState().variant === '168c-expanded-archisketch' && document.body.dataset.loadState === 'ready', null, { timeout: 120000 });
  expect(await layout(page)).toEqual(home);
  expect(errors).toEqual([]);
});

test('우리 집 keeps its own theme, finishes and history after a 집들이 goes onto a regional unit', async ({ page }) => {
  test.setTimeout(300000);
  await openHome(page);
  await page.evaluate(() => window.__tours.applyToHome('mountain-white', '168c-expanded'));
  await page.waitForFunction(() => !document.querySelector('#tour-toast').hidden, null, { timeout: 120000 });
  const before = { layout: await layout(page), history: await page.evaluate(() => localStorage.getItem('cortex-theme-history')),
    finishes: await page.evaluate(() => JSON.stringify(window.__themeFinishes.interior.api.faces().map((f) => [f.key, window.__themeFinishes.interior.api.assignment(f.key)?.finishId ?? null]))) };
  expect(before.layout.some(([kind]) => kind === 'mwSofa')).toBe(true);
  await applyTo(page, 'olive-piano', '해운대 아이파크 121C 기본형', HAEUNDAE);
  expect(await kinds(page)).toContain('opSofa');
  expect(await page.evaluate(() => localStorage.getItem('cortex-theme-history'))).toBe(before.history);
  await page.locator('#nav-plan').click();
  await page.waitForFunction(() => window.__walkthrough.getState().variant === '168c-expanded-archisketch' && document.body.dataset.loadState === 'ready', null, { timeout: 120000 });
  expect(await layout(page)).toEqual(before.layout);
  expect(await page.evaluate(() => JSON.stringify(window.__themeFinishes.interior.api.faces().map((f) => [f.key, window.__themeFinishes.interior.api.assignment(f.key)?.finishId ?? null])))).toBe(before.finishes);
});

test('a regional layout with 집들이 pieces is saved and comes back after a reload', async ({ page }) => {
  test.setTimeout(300000);
  await openHome(page);
  await applyTo(page, 'mountain-white', '도룡동 스마트시티 2단지 112 기본형', DORYONG);
  const applied = await layout(page);
  expect(applied.some(([kind]) => kind === 'mwSofa')).toBe(true);
  await page.locator('#save-layout').evaluate((button) => button.click());
  await page.reload();
  await page.waitForFunction((k) => window.__studio && window.__walkthrough?.getState().variant === k && document.body.dataset.loadState === 'ready', DORYONG, { timeout: 120000 });
  expect((await layout(page)).some(([kind]) => kind === 'mwSofa')).toBe(false);
  await page.locator('#restore-layout').evaluate((button) => button.click());
  await expect.poll(() => layout(page), { timeout: 60000 }).toEqual(applied);
});
