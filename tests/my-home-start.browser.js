import { test, expect } from '@playwright/test';

// 우리 집 is 168C 확장형 whatever happened before: a 112A value an earlier version saved, a
// 집들이 applied to a 112A plan, or a reload. A plan in the URL still opens that plan.
const plan = (page) => page.evaluate(() => window.__walkthrough.getState().variant);
async function open(page, query = '') {
  await page.goto(`/?studio=1&test=1&quality=light${query}`);
  await page.waitForFunction(() => window.__tours && window.__walkthrough?.getState().variant, null, { timeout: 120000 });
}

test('우리 집 stays 168C 확장형 after old saved values, applying a 집들이 and reloading', async ({ page }) => {
  test.setTimeout(300000);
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
  // The address still says home=mine (and the 112A plan last shown): the reload opens 우리 집, 168C.
  expect(new URL(page.url()).searchParams.get('home')).toBe('mine');
  await expect.poll(() => plan(page), { timeout: 120000 }).toBe('168c-expanded-archisketch');
  await expect(page.locator('.hm-name')).toHaveText('아크로리버파크 168C 확장형');

  await open(page, '&variant=168c-basic-archisketch');
  expect(await plan(page)).toBe('168c-basic-archisketch');

  // The walk-only viewer (studio=0) has no 우리 집 and keeps its 112A 확장형 default.
  await page.goto('/?studio=0&test=1&quality=light');
  await page.waitForFunction(() => window.__walkthrough?.getState().variant, null, { timeout: 120000 });
  expect(await plan(page)).toBe('112a-expanded-archisketch');
  expect(errors).toEqual([]);
});
