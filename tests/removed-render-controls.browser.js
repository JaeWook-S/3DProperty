import { test, expect } from '@playwright/test';

// 2026-12-07: two render entry points were taken out of the screens.
//   인테리어: the 3D view bar no longer has 사실적 렌더.
//   둘러보기 (걸어보기): no 완성 렌더 보기 button at the top left, on any plan.
async function openHome(page) {
  await page.goto('/?studio=1&test=1&quality=light&home=mine&entry=overview');
  await page.waitForFunction(() => window.__studio && window.__walkthrough?.getState().variant === '168c-expanded-archisketch' && document.body.dataset.loadState === 'ready', null, { timeout: 120000 });
}

test('인테리어 keeps its view buttons but has no 사실적 렌더', async ({ page }) => {
  test.setTimeout(240000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openHome(page);
  await page.locator('#mode-interior').click();
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'interior', { timeout: 60000 });
  await expect(page.locator('#ix-low')).toBeVisible();
  await expect(page.locator('#ix-viewbar [data-view], .ix-viewbar [data-view]').first()).toBeVisible();
  await expect(page.locator('#ix-render')).toHaveCount(0);
  await expect(page.getByText('사실적 렌더')).toHaveCount(0);
  // The other view buttons still work.
  await page.locator('#ix-low').click();
  await expect(page.locator('#ix-low')).toHaveAttribute('aria-pressed', /true|false/);
  expect(errors).toEqual([]);
});

test('둘러보기 has no 완성 렌더 보기 on 우리 집 or on another plan', async ({ page }) => {
  test.setTimeout(300000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openHome(page);
  for (const variant of ['168c-expanded-archisketch', '112a-expanded-archisketch']) {
    if (variant !== '168c-expanded-archisketch') {
      await page.goto(`/?studio=1&test=1&quality=light&variant=${variant}&entry=overview`);
      await page.waitForFunction((v) => window.__studio && window.__walkthrough?.getState().variant === v && document.body.dataset.loadState === 'ready', variant, { timeout: 120000 });
    }
    await page.locator('#mode-tour').click();
    await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'tour', { timeout: 60000 });
    await page.waitForTimeout(1500);
    await expect(page.locator('#render-preview-toggle'), variant).toHaveCount(0);
    await expect(page.locator('#render-preview-dialog'), variant).toHaveCount(0);
    await expect(page.getByText('완성 렌더 보기'), variant).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
