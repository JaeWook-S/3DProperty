import { test, expect } from '@playwright/test';
import { planSources } from '../tools/house-tours/zone-data.mjs';
import { zonesFor } from '../src/concepts/unit-zones.js';

// Recommended concepts (W7-06) and window photos (W7-07) in the studio. Since 2026-12-07 the
// 컨셉 보기 cards are the 15 집들이 (data-tour), each on the concept it is built on.
const CLEARANCE = '가구 사이 여유가 60cm 미만일 수 있어요.';
const PANORAMA_2X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAECAIAAAA8r+mnAAAATklEQVR4nA3JMQEAMQgEwVcSG9g4ETQ4oKbGATYQsU08faad7zTWqImmmmm2uc13EkuURFLJJJvcfOGYIyeccsZZ5/oLYUIiRIkRK674AYNyNXGc1jGYAAAAAElFTkSuQmCC', 'base64');

const inspect = (page) => page.evaluate(() => window.__studio.inspect());
const concepts = (page) => page.evaluate(() => window.__concepts.state());
async function openUnit(page, variant = '112a-expanded-archisketch', extra = '') {
  await page.goto(`/?studio=1&entry=overview&variant=${variant}&test=1&quality=light${extra}`);
  await expect(page.locator('body')).toHaveAttribute('data-load-state', 'ready', { timeout: 90000 });
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'overview', { timeout: 90000 });
}
// Desktop walking uses real pointer lock: it needs a focused browsing context in automated
// Chrome and no native lock prompt (as in tests/furniture-info.browser.js); otherwise the walk
// falls back to touch walking. Do not mock the API.
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-features=KeyboardAndPointerLockPrompt'] } });
function desktopPointerLock() {
  test.beforeEach(async ({ page, context }) => {
    const session = await context.newCDPSession(page);
    await session.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  });
}
async function hardWarnings(page) {
  return (await inspect(page)).warnings.flatMap((w) => w.messages.filter((m) => m !== CLEARANCE).map((m) => `${w.id}: ${m}`));
}

test('three tabs and a whole-unit place; the concept tab ranks by household and keeps the list after applying', async ({ page }, testInfo) => {
  test.setTimeout(300000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await openUnit(page);
  // 꾸미기 moved into the interior page (인테리어 tab and button); the header shows three tabs.
  await expect(page.locator('.mode-switch button:visible')).toHaveText(['둘러보기', '인테리어', '컨셉 보기']);
  await expect(page.locator('#studio-room')).toHaveValue('whole');
  await expect(page.locator('#room-walk')).toHaveText('둘러보기');
  await expect(page.locator('#room-edit')).toHaveText('인테리어');
  await page.locator('#studio-room').selectOption('bedroom-1');
  await expect(page.locator('#room-walk')).toHaveText('이곳에서 둘러보기');
  await expect(page.locator('#room-edit')).toHaveText('이곳 인테리어');
  await page.locator('#room-edit').click();
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'interior');
  await page.locator('#back-from-interior').click();
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'overview');
  // The 2D placement view (edit) still goes back to the whole unit when 전체 보기 is picked.
  await page.evaluate(() => window.__studio.setMode('edit'));
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'edit');
  await page.locator('#studio-room').selectOption('whole');
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'overview');
  await expect(page.locator('#plan-pane')).toBeVisible();

  await page.locator('#mode-concepts').click();
  await expect(page.locator('body')).toHaveAttribute('data-concepts', 'open');
  await expect(page.locator('#mode-concepts')).toHaveClass(/selected/);
  await expect(page.locator('#concept-heading')).toHaveText('우리 가족에 맞춘 배치');
  await expect(page.locator('.concept-card')).toHaveCount(15);
  // The household ranks the concept each 집들이 is built on; among equals the 집들이 order stays.
  for (const [household, first, tour] of [['family4', 'family-lounge', 'mountain-white'], ['baby', 'kids-play', 'pink-nursery'], ['couple', 'hotel-minimal', 'stone-walnut'], ['solo', 'wfh-studio', 'oak-officetel']]) {
    await page.locator(`.concept-chip[data-value=${household}]`).click();
    await expect(page.locator('.concept-card').first()).toHaveAttribute('data-concept', first);
    await expect(page.locator('.concept-card').first()).toHaveAttribute('data-tour', tour);
    await expect(page.locator('.concept-card').first().locator('.concept-needs')).toContainText('충족');
  }
  await page.locator('.concept-chip[data-value=family4]').click();
  await page.locator('.concept-chip[data-value=classic]').click();
  expect((await page.evaluate(() => window.__concepts.ranked()))[0]).toEqual({ id: 'family-lounge', fit: 'best', palette: 'walnut-navy' });
  await page.locator('.concept-chip[data-value=classic]').click(); // mood is optional and toggles off
  await page.screenshot({ path: testInfo.outputPath('01-concept-list.png') });

  // Applying keeps the household list; the applied card offers its colors in place.
  const card = page.locator('.concept-card[data-tour=mountain-white]');
  await card.locator('.concept-apply').click();
  await expect(card).toHaveClass(/is-applied/, { timeout: 120000 }); // once the 집들이 furniture has loaded
  await expect(page.locator('#concept-heading')).toHaveText('우리 가족에 맞춘 배치');
  expect((await concepts(page)).view).toBe('list');
  await expect(card.locator('.concept-applied-tag')).toHaveText('적용됨');
  await expect(page.locator('body')).toHaveAttribute('data-finish-state', 'ready', { timeout: 60000 });
  expect(await page.locator('#finish').inputValue()).toBe('oak');
  const family = await inspect(page);
  const planned = await page.evaluate(() => window.__concepts.plan('family-lounge', 'mountain-white').placements.length);
  // A table set lands as separate pieces (`…-8`, `…-8-1` …): every planned placement is there.
  // 12/14: the 집들이's own frames and pendant come in as furniture too (`…-part-…`), apart from the plan.
  const added = family.items.filter((i) => !i.deleted && i.id.startsWith('added-family-lounge') && !i.id.includes('-part-'));
  expect(new Set(added.map((i) => i.id.replace(/^(added-family-lounge-\d+).*$/, '$1'))).size).toBe(planned);
  expect(family.items.some((i) => !i.deleted && i.id.startsWith('added-family-lounge-part-'))).toBe(true);
  expect(family.items.find((i) => i.id === 'living-sofa').deleted).toBe(true);
  // This 집들이 brings its own bed: its set sets the model's king aside.
  expect(family.items.find((i) => i.id === 'primary-king').deleted).toBe(true);
  expect(await hardWarnings(page)).toEqual([]);
  // The 2D plan draws every added piece, frames and pendant included.
  await expect(page.locator('#layout-plan [data-item^="added-family-lounge"]')).toHaveCount(family.items.filter((i) => !i.deleted && i.id.startsWith('added-family-lounge')).length);
  await page.screenshot({ path: testInfo.outputPath('02-family-lounge.png') });

  await card.locator('.concept-card-palette[data-palette=walnut-navy]').click();
  await expect.poll(async () => (await page.evaluate(() => window.__concepts.colors())).fabric).toBe('#34435c');
  await expect.poll(() => page.locator('#finish').inputValue()).toBe('stone');
  await expect(page.locator('body')).toHaveAttribute('data-finish-state', 'ready', { timeout: 60000 });
  await expect.poll(async () => (await page.evaluate(() => window.__concepts.colors())).fabric).toBe('#34435c');
  await expect(card.locator('.concept-card-palette-name')).toHaveText('월넛 & 네이비');
  expect((await page.evaluate(() => window.__concepts.state())).applied.palette).toBe('walnut-navy');
  expect(new URL(page.url()).searchParams.has('palette')).toBe(false); // a reload comes back to 우리 집

  // Details open only on request (a step of their own); ← 테마 목록 returns to the list.
  await card.locator('.concept-more').click();
  await expect(page.locator('#concept-heading')).toHaveText('창밖이 액자가 되는 집');
  // 4인 가족: beds, a table for four and a clean layout; the set's second desk has no room here.
  await expect(page.locator('.concept-checks li.ok')).toHaveCount(3);
  await expect(page.locator('.concept-checks li.short')).toHaveText([/공부 자리/]);
  await page.locator('.concept-segment button', { hasText: '해질녘' }).click();
  expect(await page.locator('#lighting').inputValue()).toBe('sunset');
  await page.screenshot({ path: testInfo.outputPath('03-detail.png') });
  await page.locator('.concept-back').click();
  await expect(page.locator('#concept-heading')).toHaveText('우리 가족에 맞춘 배치');

  // Closer than 60 cm is only a note; on this plan these pieces stand that close (the crib
  // beside the parents' bed among them).
  const close = { 'kids-play': ['added-kids-play-12', 'added-kids-play-2', 'added-kids-play-3', 'primary-king'], newlywed: ['added-newlywed-3', 'added-newlywed-5'], 'wfh-studio': ['added-wfh-studio-3'] };
  for (const id of ['kids-play', 'newlywed', 'wfh-studio']) {
    await page.evaluate((conceptId) => window.__concepts.apply(conceptId), id);
    const warnings = (await inspect(page)).warnings.filter((w) => w.messages.length);
    expect(await hardWarnings(page), id).toEqual([]);
    expect(warnings.map((w) => w.id).sort(), id).toEqual(close[id]);
    await page.screenshot({ path: testInfo.outputPath(`04-${id}.png`) });
  }

  await page.locator('.concept-reset').click();
  const reset = await inspect(page);
  expect(reset.items.some((i) => i.id.startsWith('added-'))).toBe(false);
  expect(reset.items.find((i) => i.id === 'living-sofa').deleted).toBe(false);
  expect((await concepts(page)).applied).toBe(null);
  await page.locator('.concept-close').click();
  await expect(page.locator('#mode-concepts')).not.toHaveClass(/selected/);
  expect(errors).toEqual([]);
});

test('basic plan explains its dining table, and a saved concept layout restores with its palette', async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1280, height: 860 });
  await openUnit(page, '112a-basic-archisketch');
  await page.locator('#mode-concepts').click();
  const card = page.locator('.concept-card[data-tour=mountain-white]');
  await card.locator('.concept-apply').click();
  await card.locator('.concept-more').click({ timeout: 120000 }); // offered once the theme is on
  // The 집들이's round table for four has no room in the basic plan's dining space: the detail says so.
  await expect(page.locator('.concept-note', { hasText: '원형 식탁과 블랙 의자' })).toContainText('공간이 부족해요');
  await expect(page.locator('.concept-checks li.short', { hasText: '4인 이상 식탁' })).toBeVisible();
  expect(await hardWarnings(page)).toEqual([]);

  await page.evaluate(() => window.__concepts.apply('newlywed', 'sage-white'));
  // The header's 꾸미기 left for the interior page; the 2D placement view keeps 저장 and 불러오기.
  await page.evaluate(() => window.__studio.setMode('edit'));
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'edit');
  await page.locator('#save-layout').click();
  const saved = (await inspect(page)).items.filter((i) => !i.deleted).map((i) => i.id).sort();
  await page.locator('#reset-layout').click();
  expect((await concepts(page)).applied).toBe(null);
  expect((await inspect(page)).items.some((i) => i.id.startsWith('added-'))).toBe(false);
  await page.locator('#restore-layout').click();
  expect((await inspect(page)).items.filter((i) => !i.deleted).map((i) => i.id).sort()).toEqual(saved);
  expect((await concepts(page)).applied).toEqual({ concept: 'newlywed', palette: 'sage-white' });
  expect((await page.evaluate(() => window.__concepts.colors())).fabric).toBe('#c8d1bf');
});

test.describe('desktop walk', () => {
  desktopPointerLock();

  test('a 집들이 link applies its theme; walking, number keys and C switch themes in place', async ({ page }, testInfo) => {
    test.setTimeout(240000);
    await page.setViewportSize({ width: 1440, height: 900 });
    // A plain ?concept= link applies the concept but marks no card; conceptTour names the 집들이 card.
    await page.goto('/?studio=1&variant=112a-expanded-archisketch&test=1&quality=light&concept=kids-play&palette=sage-white&conceptTour=pink-nursery');
    await expect.poll(() => page.evaluate(() => window.__concepts?.state().applied ?? null), { timeout: 120000 }).toEqual({ concept: 'kids-play', palette: 'sage-white', tour: 'pink-nursery' });
    await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'overview');
    await expect(page.locator('#concept-heading')).toHaveText('우리 가족에 맞춘 배치');
    await expect(page.locator('.concept-card[data-tour=pink-nursery]')).toHaveClass(/is-applied/);

    await page.locator('.concept-card[data-tour=pink-nursery] .concept-walk').click();
    await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'tour');
    const start = await page.evaluate(() => window.__walkthrough.getState());
    expect(start.standing).toBe(true);
    // The walk starts in the planner's living zone (on this model 거실, 주방 and 복도 are one room).
    const plan = planSources().find((p) => p.key === '112a-expanded-archisketch');
    const [x1, z1, x2, z2] = zonesFor(plan.key, plan.info).find((z) => z.id === 'Living front').bounds_m;
    const [x, , z] = start.position;
    expect(x > x1 && x < x2 && z > z1 && z < z2, `(${x.toFixed(2)}, ${z.toFixed(2)}) in [${x1}, ${z1}, ${x2}, ${z2}]`).toBe(true);
    await expect(page.locator('#walk-themes')).toBeVisible();
    // A small bar with the current theme; the list stays closed until T or a click.
    await expect(page.locator('.wt-toggle')).toContainText('아기 방은 핑크');
    await expect(page.locator('.wt-body')).toBeHidden();
    const bar = await page.locator('.wt-bar').boundingBox();
    expect(bar.height).toBeLessThanOrEqual(44);
    expect(bar.width).toBeLessThan(520);
    await expect(page.locator('.wt-theme[data-theme=pink-nursery]')).toHaveAttribute('aria-checked', 'true');
    await page.screenshot({ path: testInfo.outputPath('walk-kids.png') });

    // 4 is the third 집들이; its furniture loads first, and the theme is announced once it is on.
    await page.keyboard.press('Digit4');
    await expect.poll(async () => (await concepts(page)).applied?.tour, { timeout: 120000 }).toBe('stone-walnut');
    expect((await concepts(page)).applied.concept).toBe('hotel-minimal');
    await expect(page.locator('.wt-flash')).toHaveText('호텔 같은 고급스러움 다크 스톤 & 월넛');
    expect(await page.evaluate(() => window.__walkthrough.getState().standing)).toBe(true);
    expect(await hardWarnings(page)).toEqual([]);
    const before = (await concepts(page)).applied.palette;
    await page.keyboard.press('KeyC');
    expect((await concepts(page)).applied.palette).not.toBe(before);
    await page.screenshot({ path: testInfo.outputPath('walk-stone-walnut.png') });

    await page.keyboard.press('Digit1');
    expect((await concepts(page)).applied).toBe(null);
    expect((await inspect(page)).items.find((i) => i.id === 'living-sofa').deleted).toBe(false);
    expect(await page.evaluate(() => window.__walkthrough.getState().standing)).toBe(true);
    await page.keyboard.press('KeyT');
    await expect(page.locator('.wt-body')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('walk-theme-list.png') });
    // A click needs the pointer back: walking holds pointer lock until Esc, and the list stays open.
    await page.evaluate(() => document.exitPointerLock?.());
    await expect.poll(async () => (await page.evaluate(() => window.__walkthrough.getState())).locked).toBe(false);
    await expect(page.locator('.wt-body')).toBeVisible();
    await page.locator('.wt-theme[data-theme=oak-officetel]').click();
    await expect.poll(async () => (await concepts(page)).applied?.concept, { timeout: 120000 }).toBe('wfh-studio');
    await page.keyboard.press('KeyT');
    await expect(page.locator('.wt-body')).toBeHidden();

    await page.evaluate(() => document.exitPointerLock?.()); // the sidebar shows once walking stops
    await page.locator('#studio-room').selectOption('whole');
    await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'overview');
    await expect(page.locator('#walk-themes')).toBeHidden();
  });

  test('window: the official photo is the main view; an own 360° photo can replace it and be turned back', async ({ page }) => {
    test.setTimeout(240000);
    await page.setViewportSize({ width: 1280, height: 800 });
    await openUnit(page, undefined, '&windowPhoto=1&windowSite=0'); // 12/13: 360° 사진은 데모에서 숨김, 12/15: 단지 풍경 대신 참고 사진
    await page.locator('#room-walk').click();
    await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'tour');
    await page.evaluate(() => document.exitPointerLock?.());
    await expect(page.locator('#window-view')).toBeVisible();
    const view = () => page.evaluate(() => window.__windowView.state());
    const official = (await view()).badge;
    expect(await view()).toMatchObject({ custom: false, sphereVisible: false, photoVisible: true });
    expect(official).toContain('한강 사진');
    expect(official).not.toContain('예시');

    await page.locator('#window-view summary').click();
    await page.locator('#wv-file').setInputFiles({ name: 'room-360.png', mimeType: 'image/png', buffer: PANORAMA_2X1 });
    await expect.poll(async () => (await view()).custom).toBe(true);
    expect(await view()).toMatchObject({ sphereVisible: true, photoVisible: false });
    expect((await view()).badge).toContain('360°');
    await expect(page.locator('#wv-file-status')).toContainText('적용됨');
    await page.locator('#wv-photo-heading').fill('90');
    expect((await view()).rotation).toBeCloseTo(Math.PI / 2, 6);
    await page.locator('#wv-reset').click();
    expect(await view()).toMatchObject({ custom: false, sphereVisible: false, photoVisible: true, badge: official });
  });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('concept sheet folds after applying; while walking a 테마 button opens the theme list', async ({ page }, testInfo) => {
    test.setTimeout(180000);
    await openUnit(page);
    await expect(page.locator('#mode-concepts')).toBeVisible();
    await page.locator('#mode-concepts').tap();
    // The sheet slides up from the bottom edge.
    await expect.poll(async () => { const sheet = await page.locator('#concept-panel').boundingBox(); return Math.round(sheet.y + sheet.height); }).toBe(844);
    expect(await page.locator('.concept-results').evaluate((list) => list.scrollWidth > list.clientWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('phone-list.png') });
    await page.locator('.concept-card').first().locator('.concept-apply').tap();
    // The sheet folds once the theme is on (its 집들이 furniture loads first).
    await expect(page.locator('#concept-panel')).toHaveAttribute('data-sheet', 'peek', { timeout: 120000 });
    await expect(page.locator('#concept-heading')).toHaveText('우리 가족에 맞춘 배치');
    const folded = await page.locator('#concept-panel').boundingBox();
    const view = await page.locator('#viewport').boundingBox();
    expect(view.y + view.height).toBeLessThanOrEqual(folded.y + 1);
    expect(view.height).toBeGreaterThan(150);
    await page.screenshot({ path: testInfo.outputPath('phone-applied.png') });

    await page.locator('.concept-card').first().locator('.concept-walk').tap();
    await expect(page.locator('body')).toHaveClass(/touch-walking/);
    await expect(page.locator('.wt-toggle')).toBeVisible();
    await expect(page.locator('.wt-body')).toBeHidden();
    await page.locator('.wt-toggle').tap();
    await expect(page.locator('.wt-body')).toBeVisible();
    await page.locator('.wt-theme[data-theme=mauve-gallery]').tap(); // a 집들이 on 신혼 갤러리
    await expect.poll(async () => (await concepts(page)).applied?.concept, { timeout: 120000 }).toBe('newlywed');
    await expect(page.locator('.wt-toggle')).toContainText('모브 벽에 그림을 건 19평');
    expect(await page.evaluate(() => window.__walkthrough.getState().touchWalking)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('phone-walk-themes.png') });
  });
});
