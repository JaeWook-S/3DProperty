import { test, expect } from '@playwright/test';

// Cortex AI edits 우리 집 from the plan (overview) and 인테리어 (2026-12-08). Elsewhere — 집들이,
// 가구 처리, 둘러보기 — it is out of the way, and coming back brings it back unless × closed it.
// × closes it where it is, without going back to the screen it was opened on.
test('Cortex AI shows on the plan and in 인테리어 only, comes back after a visit elsewhere, and × closes it in place', async ({ page }) => {
  test.setTimeout(300000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?studio=1&test=1&quality=light&home=mine&entry=overview');
  await page.waitForFunction(() => window.__studio && window.__walkthrough?.getState().variant === '168c-expanded-archisketch' && document.body.dataset.loadState === 'ready', null, { timeout: 120000 });
  const body = page.locator('body'), panel = page.locator('.cortex-ai-panel'), launcher = page.locator('#mode-cortex');
  await launcher.click();
  await expect(panel).toBeVisible();
  // Pages that cover the studio hide it; going back shows it again.
  for (const [nav, flag] of [['#nav-tours', 'data-tours'], ['#nav-furniture', 'data-furniture-processing']]) {
    await page.locator(nav).click();
    await expect(body, nav).toHaveAttribute(flag, /.+/);
    await expect(panel, nav).toBeHidden();
    await expect(launcher, nav).toBeHidden();
    await page.goBack();
    await expect(body, nav).not.toHaveAttribute(flag, /.+/);
    await expect(panel, nav).toBeVisible();
  }
  // 둘러보기 hides it; back on the plan it is there again.
  await page.locator('#mode-tour').click();
  await expect(body).toHaveAttribute('data-studio-mode', 'tour', { timeout: 60000 });
  await expect(panel).toBeHidden();
  await page.goBack();
  await expect(body).toHaveAttribute('data-studio-mode', 'overview');
  await expect(panel).toBeVisible();
  // 인테리어 keeps it; × there closes it without leaving 인테리어.
  await page.locator('#mode-interior').click();
  await expect(body).toHaveAttribute('data-studio-mode', 'interior');
  await expect(panel).toBeVisible();
  await page.locator('.cortex-ai-close').click();
  await expect(panel).toBeHidden();
  await expect(body).toHaveAttribute('data-studio-mode', 'interior');
  await expect(launcher).toBeVisible();
  // Closed stays closed after a visit elsewhere.
  await page.locator('#nav-tours').click();
  await expect(body).toHaveAttribute('data-tours', /.+/);
  await page.goBack();
  await expect(body).toHaveAttribute('data-studio-mode', 'interior');
  await expect(panel).toBeHidden();
  await expect(launcher).toBeVisible();
  expect(errors).toEqual([]);
});
