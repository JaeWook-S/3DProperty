import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\//, route => route.abort());
});

test('registration, settings and the price list return to their opening room or editor tab', async ({ page }) => {
  await page.goto('/?studio=1&home=mine&entry=overview&quality=light', { waitUntil: 'domcontentloaded' });
  const rooms = page.locator('#studio-room');
  await rooms.selectOption('hall-pantry');
  await page.locator('#open-furniture-registration').click();
  await expect(page.locator('#furniture-panel')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#furniture-panel')).toBeHidden();
  await expect(rooms).toHaveValue('hall-pantry');
  await page.goForward();
  await expect(page.locator('#furniture-panel')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(url => !url.searchParams.has('furniture'));
  await page.locator('#view-settings').click();
  await expect(page.locator('#view-settings-dialog')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#view-settings-dialog')).toBeHidden();
  await expect(rooms).toHaveValue('hall-pantry');

  await page.locator('#room-edit').click();
  const estimate = page.locator('#interior-panel [data-tab=estimate]');
  await estimate.click();
  await page.locator('#ix-prices').click();
  await expect(page.locator('#ix-price-dialog')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#ix-price-dialog')).toBeHidden();
  await expect(estimate).toHaveAttribute('aria-selected', 'true');
  await page.goForward();
  await expect(page.locator('#ix-price-dialog')).toBeVisible();
  await page.locator('#ix-price-close').click();
  await expect(page.locator('#ix-price-dialog')).toBeHidden();
  await page.locator('#ix-quote-open').click();
  const entries = await page.evaluate(() => history.length);
  await page.locator('#ix-customer').fill('김민수');
  await expect(page.frameLocator('#ix-quote-frame').locator('body')).toContainText('김민수');
  expect(await page.evaluate(() => history.length)).toBe(entries);
  await page.goBack();
  await expect(page.locator('#ix-quote-dialog')).toBeHidden();
  await expect(estimate).toHaveAttribute('aria-selected', 'true');
});

test('theme and AI shortcuts go back to the screen where they were opened', async ({ page }) => {
  await page.goto('/?studio=1&quality=light', { waitUntil: 'domcontentloaded' });
  const panel = page.locator('#concept-panel');
  await page.locator('#quick-concepts').click();
  await expect(panel).toBeVisible();
  await panel.locator('.concept-apply').first().click();
  await panel.locator('.concept-more').click();
  await expect(panel.locator('.concept-back')).toBeVisible();
  await panel.locator('.concept-back').click();
  await expect(panel.locator('.concept-results')).toBeVisible();
  await panel.locator('.concept-close').click();
  await expect(page.locator('#location-hero')).toBeVisible();
  await page.goForward();
  await expect(panel).toBeVisible();
  await page.goBack();
  await page.locator('#open-my-home').click();
  // Cortex AI는 저절로 열리지 않고, 오른쪽 아래 버튼으로 열고 닫기는 화면을 떠나지 않는다.
  await expect(page.locator('#mode-cortex')).toBeVisible();
  await expect(page.locator('.cortex-ai-panel')).toBeHidden();
  await page.locator('#studio-room').selectOption('bedroom-1');
  await page.locator('#mode-cortex').click();
  await expect(page.locator('.cortex-ai-panel')).toBeVisible();
  await expect(page.locator('.cortex-ai-beta')).toHaveText('Beta');
  await expect(page.locator('#mode-cortex')).toBeHidden();
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode','overview');
  await page.locator('.cortex-ai-close').click();
  await expect(page.locator('.cortex-ai-panel')).toBeHidden();
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode','overview');
  await expect(page.locator('#studio-room')).toHaveValue('bedroom-1');
  await page.goForward();
  await expect(page.locator('.cortex-ai-panel')).toBeVisible();
});
