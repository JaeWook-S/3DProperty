import { test, expect } from '@playwright/test';

// Rugs under floor finishes (2026-12-14): a floor finish is an overlay on the original floor, pulled toward the
// camera (polygonOffset) to win over it. Seen from afar at a slant that pull grew past a 6-10 mm rug, so rugs
// vanished in the interior view and faded in only when walked up to. Flat pieces now get the same pull, so a
// rug stays above the floor finish at any distance.
test.beforeEach(async ({ page }) => { await page.routeWebSocket('**/*', socket => socket.close()); });

test('rugs keep showing over a floor finish in the interior view', async ({ page }, info) => {
  test.setTimeout(300000);
  await page.goto('/?studio=1&test=1&quality=light&home=mine&entry=overview');
  await page.waitForFunction(() => window.__tours && window.__walkthrough?.getState().variant === '168c-expanded-archisketch', null, { timeout: 120000 });
  await page.evaluate(() => window.__tours.applyToHome('mountain-white', 'expanded'));
  await page.waitForFunction(() => window.__walkthrough.inspectStagedFurniture().some(i => /Rug/i.test(i.kind)), null, { timeout: 120000 });
  await page.locator('#mode-interior').click();
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'interior', { timeout: 60000 });
  await page.evaluate(() => { const api = window.__interior; api.applyFinish(api.faces().filter(f => f.kind === 'floor').map(f => f.key), 'fl-oak-white'); });
  // Every floor overlay and every rug draw with the same pull, so the rug's few millimetres decide.
  const bias = () => page.evaluate(() => {
    const floors = new Set(), rugs = new Set();
    window.__surfaceMaterials.getActive().model.traverse(o => {
      if (!o.isMesh || !o.material) return;
      const tag = m => `${m.polygonOffset ? 1 : 0}/${m.polygonOffsetFactor}/${m.polygonOffsetUnits}`;
      if (o.userData.interiorOverlay) floors.add(tag(o.material));
      for (let p = o; p; p = p.parent) if (p.userData.stagingId && /rug/i.test(window.__walkthrough.inspectStagedFurniture().find(i => i.id === p.userData.stagingId)?.kind ?? '')) { for (const m of [o.material].flat()) rugs.add(tag(m)); break; }
    });
    return { floors: [...floors], rugs: [...rugs] };
  });
  await expect.poll(async () => (await bias()).floors.length, { timeout: 30000 }).toBeGreaterThan(0);
  const { floors, rugs } = await bias();
  expect(floors).toEqual(['1/-2/-2']);
  expect(rugs).toEqual(['1/-2/-2']);
  // A piece that stands on the floor keeps its own materials (no pull).
  const sofa = await page.evaluate(() => {
    const id = window.__walkthrough.inspectStagedFurniture().find(i => /Sofa/i.test(i.kind))?.id; let tag = null;
    window.__surfaceMaterials.getActive().model.traverse(o => { if (!tag && o.isMesh && o.material) for (let p = o; p; p = p.parent) if (p.userData.stagingId === id) { tag = o.material.polygonOffset; break; } });
    return tag;
  });
  expect(sofa).toBe(false);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: info.outputPath('interior-rugs.png') });
  // The 2D plan names each piece (12/14: every 집들이 piece read "화이트", the first word of "화이트 오크 - 사각 러그").
  await page.locator('[data-tab="furniture"]').click();
  await expect.poll(() => page.locator('.ix-fn-label').count()).toBeGreaterThan(3);
  const labels = await page.locator('.ix-fn-label').allTextContents();
  expect(labels.filter(t => t === '화이트')).toEqual([]);
  expect(labels.some(t => /러그/.test(t))).toBe(true);
  expect(labels.some(t => /소파/.test(t))).toBe(true);
  await page.locator('#layout-plan').screenshot({ path: info.outputPath('plan-labels.png') });
});
