import { test, expect } from '@playwright/test';
import { planSources } from '../tools/house-tours/zone-data.mjs';
import { zonesFor } from '../src/concepts/unit-zones.js';

// 컨셉 보기 → 이 집에서 걸어보기 starts in the living room (2026-12-08). On the current models the
// living room, kitchen and hall are one model room; the walk started from that room's corner, at
// the far end of the hall facing a wall. It starts in the planner's living zone, as 집들이 previews do.
for (const variant of ['112a-expanded-archisketch', '168c-expanded-archisketch']) {
  test(`${variant}: 이 집에서 걸어보기 starts in the living room`, async ({ page }) => {
    test.setTimeout(240000);
    const plan = planSources().find((p) => p.key === variant);
    const [x1, z1, x2, z2] = zonesFor(variant, plan.info).find((z) => z.id === 'Living front').bounds_m;
    await page.goto(`/?studio=1&test=1&quality=light&entry=overview&variant=${variant}`);
    await page.waitForFunction(() => window.__concepts && window.__walkthrough && document.body.dataset.loadState === 'ready', null, { timeout: 120000 });
    await page.locator('#mode-concepts').click();
    // A card offers the walk once its 집들이 is applied (the GLBs load first).
    await page.locator('.concept-card').first().locator('.concept-apply').click();
    await expect(page.locator('.concept-card.is-applied .concept-walk')).toBeVisible({ timeout: 120000 });
    await page.locator('.concept-card.is-applied .concept-walk').click();
    await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'tour', { timeout: 120000 });
    await expect.poll(() => page.evaluate(() => window.__walkthrough.getState().standing), { timeout: 30000 }).toBe(true);
    const [x, , z] = (await page.evaluate(() => window.__walkthrough.getState())).position;
    expect(x > x1 && x < x2 && z > z1 && z < z2, `(${x.toFixed(2)}, ${z.toFixed(2)}) in [${x1}, ${z1}, ${x2}, ${z2}]`).toBe(true);
  });
}
