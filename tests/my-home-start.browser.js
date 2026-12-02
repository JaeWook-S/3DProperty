import { test, expect } from '@playwright/test';

// 우리 집 is 168C 확장형 whatever happened before: a 112A value an earlier version saved, a
// 집들이 applied to a 112A plan, or a reload. A plan in the URL still opens that plan.
const plan = (page) => page.evaluate(() => window.__walkthrough.getState().variant);
async function open(page, query = '') {
  await page.goto(`/?studio=1&test=1&quality=light${query}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__tours && window.__walkthrough?.getState().variant, null, { timeout: 120000 });
}

test('다른 집에서만 평면을 고르고 우리 집에서는 한 면적을 두 단위로 본다', async ({ page }) => {
  test.setTimeout(300000);
  await page.route(/^https:\/\//, route => route.abort());
  await open(page, '&entry=overview&locationId=acro-river-park&building=104&floor=16&unit=1604');
  const plans = page.locator('#studio-model');
  await expect(plans).toBeVisible();
  await expect(plans.locator('option')).toHaveCount(2);
  await plans.selectOption('112a-basic-archisketch');
  await expect.poll(() => plan(page), { timeout: 90000 }).toBe('112a-basic-archisketch');
  await page.locator('#nav-plan').click();
  await expect(page.locator('#studio-title')).toHaveText('우리 집', { timeout: 90000 });
  await expect(plans).toBeHidden();
  await expect(page.locator('label[for="studio-model"]')).toBeHidden();
  await expect(page.locator('#studio-area')).toHaveAccessibleName('168C 전용면적');
  await expect(page.locator('#studio-area')).toHaveText('129.96㎡ 약 39.31평');
  expect(await plan(page)).toBe('168c-expanded-archisketch');
});

test('우리 집 stays 168C 확장형 after old saved values, applying a 집들이 and reloading', async ({ page }) => {
  test.setTimeout(300000);
  await page.route(/^https:\/\//, route => route.abort());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  expect(await plan(page)).toBe('168c-expanded-archisketch');
  expect(new URL(page.url()).searchParams.get('variant')).toBe('168c-expanded-archisketch');
  await expect(page.locator('.hm-name')).toHaveText('아크로리버파크 168C 확장형');

  // A 112A 우리 집 saved by an earlier version is ignored.
  await page.evaluate(() => { localStorage.setItem('cortex-my-home', 'basic'); localStorage.setItem('cortex-my-home-revision', '168c-20261130'); });
  await open(page);
  expect(await plan(page)).toBe('168c-expanded-archisketch');

  // Applying a 집들이 shows it on the 112A plan; 우리 집 opens 168C, also after a reload.
  await page.evaluate(() => window.__tours.applyToHome('mountain-white', 'basic'));
  await expect.poll(() => plan(page), { timeout: 120000 }).toBe('112a-basic-archisketch');
  await expect(page.locator('#tour-toast')).toContainText('우리 집(168C 확장형)은 그대로예요');
  await page.locator('#nav-plan').click();
  await expect.poll(() => plan(page), { timeout: 120000 }).toBe('168c-expanded-archisketch');
  await page.evaluate(() => window.__tours.applyToHome('olive-piano', 'expanded'));
  await expect.poll(() => plan(page), { timeout: 120000 }).toBe('112a-expanded-archisketch');
  await page.reload();
  await page.waitForFunction(() => window.__tours && window.__walkthrough?.getState().variant, null, { timeout: 120000 });
  // Reload the other home's theme in place, then deliberately return to our own fixed plan.
  expect(new URL(page.url()).searchParams.has('home')).toBe(false);
  expect(await plan(page)).toBe('112a-expanded-archisketch');
  await expect(page.locator('#studio-model')).toBeVisible();
  await page.locator('#nav-plan').click();
  await expect.poll(() => plan(page), { timeout: 120000 }).toBe('168c-expanded-archisketch');
  await expect(page.locator('#studio-model')).toBeHidden();
  await expect(page.locator('.hm-name')).toHaveText('아크로리버파크 168C 확장형');

  await open(page, '&variant=168c-basic-archisketch');
  expect(await plan(page)).toBe('168c-basic-archisketch');

  // The walk-only viewer (studio=0) has no 우리 집 and keeps its 112A 확장형 default.
  await page.goto('/?studio=0&test=1&quality=light');
  await page.waitForFunction(() => window.__walkthrough?.getState().variant, null, { timeout: 120000 });
  expect(await plan(page)).toBe('112a-expanded-archisketch');
  expect(errors).toEqual([]);
});
