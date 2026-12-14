import { test, expect } from '@playwright/test';

// The minimap, the 현관 밖 둘러보기 button and the 테마 bar (C to switch) belong to 둘러보기 (walk
// mode). 2026-12-07: after Esc, opening 집들이 or 가구 처리 from the menu left the first two
// floating over that page, because the page covers the studio without changing its mode;
// 2026-12-08: the 테마 bar too.
test('the minimap, the 현관 밖 둘러보기 button and the 테마 bar show in 둘러보기 only, not over 집들이 or 가구 처리', async ({ page }) => {
  test.setTimeout(300000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?studio=1&test=1&quality=light&home=mine&entry=overview&commonArea=1'); // 12/13: 현관 밖 둘러보기는 데모에서 숨김
  await page.waitForFunction(() => window.__studio && window.__walkthrough?.getState().variant === '168c-expanded-archisketch' && document.body.dataset.loadState === 'ready', null, { timeout: 120000 });
  const body = page.locator('body'), minimap = page.locator('#walk-minimap'), common = page.locator('#common-area-start'), badge = page.locator('#common-area-badge'), themes = page.locator('#walk-themes');
  // Not in the other studio modes.
  await expect(minimap).toBeHidden();
  await expect(common).toBeHidden();
  await page.locator('#mode-tour').click();
  await expect(body).toHaveAttribute('data-studio-mode', 'tour', { timeout: 60000 });
  await expect(minimap).toBeVisible({ timeout: 60000 });
  await expect(common).toBeVisible();
  await expect(themes).toBeVisible();
  // Esc stops walking but stays in 둘러보기: both remain.
  await page.keyboard.press('Escape');
  await expect(minimap).toBeVisible();
  await expect(common).toBeVisible();
  await expect(themes).toBeVisible();
  for (const [nav, flag] of [['#nav-tours', 'data-tours'], ['#nav-furniture', 'data-furniture-processing']]) {
    await page.locator(nav).click();
    await expect(body, nav).toHaveAttribute(flag, /.+/);
    await expect(minimap, nav).toBeHidden();
    await expect(common, nav).toBeHidden();
    await expect(badge, nav).toBeHidden();
    await expect(themes, nav).toBeHidden();
    // M folds the minimap only while it is on screen.
    const folded = await minimap.evaluate((node) => node.classList.contains('is-collapsed'));
    await page.keyboard.press('KeyM');
    expect(await minimap.evaluate((node) => node.classList.contains('is-collapsed')), nav).toBe(folded);
    // Back in 둘러보기 they return.
    await page.goBack();
    await expect(body, nav).not.toHaveAttribute(flag, /.+/);
    await expect(body).toHaveAttribute('data-studio-mode', 'tour');
    await expect(minimap, nav).toBeVisible();
    await expect(common, nav).toBeVisible();
    await expect(themes, nav).toBeVisible();
  }
  expect(errors).toEqual([]);
});
