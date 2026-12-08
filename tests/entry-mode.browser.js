import { test, expect } from '@playwright/test';

const presets = 'variant=expanded&lighting=day&finish=original&quality=high';

// Model keys are the Archisketch ones now: the old `variant=expanded` link opens 112A 확장형, while
// a bare root opens the default home (168C 확장형) at the default quality (balanced).
for (const [name, url, variant, quality] of [
  ['root', '/', '168c-expanded-archisketch', 'balanced'],
  ['presets without studio', `/?${presets}`, '112a-expanded-archisketch', 'high'],
  ['explicit studio', `/?studio=1&${presets}`, '112a-expanded-archisketch', 'high'],
]) {
  test(`${name} opens the same default Studio screen`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'complex', { timeout: 90000 });
    await expect(page.locator('.studio-brand')).toContainText('CORTEX');
    // The home page leads to 우리 집, 새로운 집 찾기 and 집들이.
    await expect(page.locator('#open-my-home')).toBeVisible();
    await expect(page.locator('#hero-building')).toBeVisible();
    await expect(page.locator('#open-tours')).toBeVisible();
    await expect(page.locator('#panel')).toBeHidden();
    await expect(page.locator('#studio-variant')).toHaveValue(variant);
    for (const [id, value] of Object.entries({ lighting: 'day', finish: 'original', quality })) {
      await expect(page.locator(`#${id}`)).toHaveValue(value);
      expect(new URL(page.url()).searchParams.get(id)).toBe(value);
    }
    expect(errors).toEqual([]);
  });
}

test('default Studio honors non-default model and rendering presets', async ({ page }) => {
  await page.goto('/?test=1&variant=basic&lighting=night&finish=original&quality=light');
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'complex', { timeout: 90000 });
  await expect(page.locator('#studio-variant')).toHaveValue('112a-basic-archisketch');
  const state = await page.evaluate(() => window.__walkthrough.getState());
  expect(state.variant).toBe('112a-basic-archisketch');
  expect(state.lighting).toBe('night');
  expect(state.finish).toBe('original');
  expect(state.quality).toBe('light');
});

test('studio=0 explicitly retains the legacy walkthrough', async ({ page }) => {
  await page.goto('/?studio=0&test=1&quality=light');
  await expect(page.locator('body')).toHaveAttribute('data-load-state', 'ready', { timeout: 90000 });
  await expect(page.locator('#panel')).toBeVisible();
  await expect(page.locator('#start')).toBeEnabled();
  await expect(page.locator('#studio-ui')).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get('studio')).toBe('0');
});

for (const [name, viewport, query] of [
  ['desktop studio', { width: 1280, height: 850 }, 'studio=1&entry=overview'],
  ['phone walkthrough', { width: 390, height: 844 }, 'studio=0'],
]) {
  test(`${name} opens view settings and retains adjustments after dismissal`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/?' + query + '&test=1&quality=light');
    await expect(page.locator('body')).toHaveAttribute('data-load-state', 'ready', { timeout: 90000 });
    const opener = page.getByRole('button', { name: '보기 설정', exact: true });
    await opener.click();
    const dialog = page.getByRole('dialog', { name: '보기 설정' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('group', { name: '사람 크기' })).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    await dialog.locator('#eye').fill('1.64');
    await dialog.locator('#body-width').fill('40');
    await dialog.getByLabel('시야각 기준').selectOption('screen');
    await expect(dialog.locator('#screen-calibration')).toBeVisible();
    await expect(dialog.locator('#fov')).toBeDisabled();
    await dialog.getByLabel('시야각 기준').selectOption('explore');
    await dialog.locator('#fov').fill('77');
    await dialog.getByLabel('화면 품질').selectOption('balanced');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    await opener.click();
    await expect(dialog.locator('#eye')).toHaveValue('1.64');
    await expect(dialog.locator('#body-width')).toHaveValue('40');
    await expect(dialog.locator('#fov')).toHaveValue('77');
    await expect(dialog.getByLabel('화면 품질')).toHaveValue('balanced');
    await dialog.getByRole('button', { name: '닫기' }).click();
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });
}
