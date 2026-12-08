import { test, expect } from '@playwright/test';
import { TOURS } from '../src/house-tours/tours.js';

// A number key while walking applies that 집들이, whose GLBs load first (2026-12-08). The notice
// named the theme that was on before and never caught up; it names the chosen one once it is on.
test('a 테마 picked by number key while walking is announced once it is on, not the one before', async ({ page }) => {
  test.setTimeout(300000);
  await page.goto('/?studio=1&test=1&quality=light&entry=overview&variant=112a-expanded-archisketch');
  await page.waitForFunction(() => window.__concepts && window.__walkthrough && document.body.dataset.loadState === 'ready', null, { timeout: 120000 });
  await page.locator('#mode-tour').click();
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'tour', { timeout: 60000 });
  await expect(page.locator('#walk-themes')).toBeVisible();
  // With no theme on, the list has no 색감 row; it showed the word "null" in its place.
  await page.keyboard.press('KeyT');
  await expect(page.locator('#wt-body .wt-themes')).toBeVisible();
  expect(await page.locator('#wt-body').evaluate((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.includes('null')))).toBe(false);
  await page.keyboard.press('KeyT');
  const tour = TOURS[0];
  const label = await page.locator(`.wt-theme[data-theme="${tour.id}"] span`).textContent();
  await page.keyboard.press('Digit2');
  // While its furniture loads, the notice does not claim another theme is on.
  await expect(page.locator('.wt-flash')).not.toContainText('기본 배치로 돌아왔어요');
  await expect.poll(() => page.evaluate(() => window.__concepts.state().applied?.tour ?? null), { timeout: 180000 }).toBe(tour.id);
  await expect(page.locator('.wt-flash')).toContainText(label, { timeout: 5000 });
  await expect(page.locator('.wt-toggle')).toContainText(label);
});
