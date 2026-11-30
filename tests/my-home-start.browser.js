import { test, expect } from '@playwright/test';

// Opened without a plan in the URL, the viewer starts on 우리 집: 168C 확장형 by default, or the
// plan saved as 우리 집. A plan in the URL still wins.
const plan = (page) => page.evaluate(() => window.__walkthrough.getState().variant);
async function open(page, query = '') {
  await page.goto(`/?studio=1&test=1&quality=light${query}`);
  await page.waitForFunction(() => window.__walkthrough?.getState().variant, null, { timeout: 120000 });
}

test('the viewer opens 우리 집 when the URL names no plan', async ({ page }) => {
  test.setTimeout(300000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  expect(await plan(page)).toBe('168c-expanded-archisketch');
  expect(new URL(page.url()).searchParams.get('variant')).toBe('168c-expanded-archisketch');
  expect(await page.locator('.hm-name').textContent()).toBe('아크로리버파크 168C 확장형');

  await page.evaluate(() => localStorage.setItem('cortex-my-home', 'basic'));
  await open(page);
  expect(await plan(page)).toBe('112a-basic-archisketch');

  await open(page, '&variant=168c-basic-archisketch');
  expect(await plan(page)).toBe('168c-basic-archisketch');

  // The walk-only viewer (studio=0) has no 우리 집 and keeps its 112A 확장형 default.
  await page.goto('/?studio=0&test=1&quality=light');
  await page.waitForFunction(() => window.__walkthrough?.getState().variant, null, { timeout: 120000 });
  expect(await plan(page)).toBe('112a-expanded-archisketch');
  expect(errors).toEqual([]);
});
