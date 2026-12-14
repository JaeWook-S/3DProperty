import { test, expect } from '@playwright/test';

// 12/14: a 집들이's own frames, wall shelf and pendant were styling props drawn apart from the furniture, so they
// could not be selected or moved. They now go in as furniture where the props used to hang.
test.beforeEach(async ({ page }) => { await page.routeWebSocket('**/*', socket => socket.close()); });

test('a 집들이 frame, wall shelf and pendant are furniture: listed, selectable and movable', async ({ page }, info) => {
  test.setTimeout(300000);
  await page.goto('/?studio=1&test=1&quality=light&home=mine&entry=overview');
  await page.waitForFunction(() => window.__tours && window.__walkthrough?.getState().variant === '168c-expanded-archisketch', null, { timeout: 120000 });
  await page.evaluate(() => window.__tours.applyToHome('stone-walnut', 'expanded'));
  await page.waitForFunction(() => window.__walkthrough.inspectStagedFurniture().some(i => /Sofa/i.test(i.kind)), null, { timeout: 120000 });
  await page.locator('#mode-interior').click();
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode', 'interior', { timeout: 60000 });
  await page.locator('[data-tab="furniture"]').click();
  const parts = await page.evaluate(() => window.__interior.furniture().filter(f => ['swFrame', 'swTriptych', 'swShelf', 'swPendant'].includes(f.kind)));
  const kinds = new Set(parts.map(p => p.kind));
  for (const kind of ['swTriptych', 'swPendant']) expect(kinds.has(kind), kind).toBe(true);
  // Frames hang on a wall above the floor, facing into the room; the pendant hangs from the ceiling.
  for (const frame of parts.filter(p => p.mount === 'wall')) {
    expect(frame.y + frame.base, frame.kind).toBeGreaterThan(0.8);
    const gap = await page.evaluate(id => window.__interior.wallGap(id), frame.id);
    expect(gap.distance, frame.kind).toBeLessThan(0.08);
    expect(gap.facesRoom, frame.kind).toBe(true);
  }
  expect(parts.find(p => p.kind === 'swPendant').base).toBeGreaterThan(1.3);
  // Not drawn twice: the styling props no longer carry those models.
  const propsWithParts = await page.evaluate(() => { let n = 0; window.__surfaceMaterials.getActive().model.traverse(o => { if (o.userData?.furnitureInfo?.kind && ['swFrame', 'swTriptych', 'swShelf', 'swPendant', 'art', 'pendant', 'wallShelf'].includes(o.userData.furnitureInfo.kind) && !(() => { for (let p = o; p; p = p.parent) if (p.userData.stagingId) return true; return false; })()) n++; }); return n; });
  expect(propsWithParts).toBe(0);
  // Selectable and movable like any piece: raise the triptych along the green arrow.
  const triptych = parts.find(p => p.kind === 'swTriptych');
  await page.evaluate(id => window.__interior.selectFurniture(id), triptych.id);
  await expect(page.locator('#ix-fn-selection')).toContainText('세 폭 액자');
  const from = await page.evaluate(() => window.__interior.gizmoPoint('Y'));
  expect(from).not.toBeNull();
  await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(from[0], from[1] - 40, { steps: 6 }); await page.mouse.up();
  await expect.poll(async () => (await page.evaluate(id => window.__interior.furniture().find(f => f.id === id), triptych.id)).y).toBeGreaterThan(triptych.y + 0.03);
  await page.screenshot({ path: info.outputPath('tour-parts.png') });
});
