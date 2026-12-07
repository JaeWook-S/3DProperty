import { test, expect } from '@playwright/test';
import { COMMON_GLB } from '../src/concepts/tour-furniture-spec.js';
import { FURNITURE } from '../src/concepts/furniture-spec.js';

// 공용 GLB (assets/house-tours/common, 2026-12-07): a 집들이 places the GLB made for a kit piece
// instead of the code-built piece; a plain concept keeps the kit.
const kinds = (page) => page.evaluate(() => window.__studio.inspect().items.filter((p) => !p.deleted).map((p) => p.kind));
// World-space extent of each placed piece (long side, short side, height), from its mesh bounds.
const sizes = (page, wanted) => page.evaluate((wanted) => window.__surfaceMaterials.getActive().staging.items.filter((p) => !p.deleted && wanted.includes(p.kind)).map((item) => {
  const Vector3 = item.group.position.constructor, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  let meshes = 0;
  item.group.updateMatrixWorld(true);
  item.group.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const b = o.geometry.boundingBox;
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
      const p = new Vector3(x, y, z).applyMatrix4(o.matrixWorld).toArray();
      for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], p[i]); max[i] = Math.max(max[i], p[i]); }
    }
  });
  const [x, y, z] = [0, 1, 2].map((i) => max[i] - min[i]);
  return { kind: item.kind, meshes, size: [Math.max(x, z), Math.min(x, z), y].map((v) => +v.toFixed(2)) };
}), wanted);

test('a 집들이 places the shared GLBs for kit pieces; the plain concept keeps the kit', async ({ page }) => {
  test.setTimeout(420000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?studio=1&test=1&quality=light&home=mine&entry=overview');
  await page.waitForFunction(() => window.__tours && window.__concepts && window.__walkthrough?.getState().variant === '168c-expanded-archisketch' && document.body.dataset.loadState === 'ready', null, { timeout: 120000 });
  const shared = Object.values(COMMON_GLB), kit = Object.keys(COMMON_GLB);

  // 아기 방은 핑크: play mats, loveseat, toy shelf, tent, play table with two chairs, crib.
  // The GLBs load on first use (some are 40 MB): the theme lands once they are in.
  await page.evaluate(() => window.__concepts.apply('kids-play', 'cream-pastel', { tour: 'pink-nursery' }));
  await expect.poll(() => kinds(page), { timeout: 180000 }).toContain('cmLoveseat');
  let placed = await kinds(page);
  for (const kind of ['cmLoveseat', 'cmPlayMat', 'cmToyShelf', 'cmTeepee', 'cmPlayTable', 'cmKidsChairBlue', 'cmKidsChairPink', 'cmCrib']) expect(placed, kind).toContain(kind);
  expect(placed.filter((kind) => kind === 'cmPlayMat')).toHaveLength(2);
  expect(placed.filter((kind) => kit.includes(kind)), 'no kit piece that has a GLB').toEqual([]);
  // Each one is the GLB at its own size, not an empty or scaled group.
  for (const item of await sizes(page, shared)) {
    const spec = FURNITURE[item.kind];
    expect(item.meshes, item.kind).toBeGreaterThan(0);
    expect(item.size, item.kind).toEqual([Math.max(spec.w, spec.d), Math.min(spec.w, spec.d), spec.h].map((v) => +v.toFixed(2)));
  }

  // 고양이와 사는 17평: the cat house and the pet bed.
  await page.evaluate(() => window.__concepts.apply('pet-lounge', 'greige-terracotta', { tour: 'cat-gray' }));
  await expect.poll(() => kinds(page), { timeout: 180000 }).toContain('cmCatTower');
  placed = await kinds(page);
  for (const kind of ['cmCatTower', 'cmPetBed', 'cmDeskDouble', 'cmOfficeChair', 'cmFloorMirror']) expect(placed, kind).toContain(kind);
  expect(placed.filter((kind) => kit.includes(kind))).toEqual([]);

  // The same concept without a 집들이 is the kit furniture, as before.
  await page.evaluate(() => window.__concepts.apply('pet-lounge', 'greige-terracotta'));
  await expect.poll(() => kinds(page), { timeout: 60000 }).toContain('catTower');
  placed = await kinds(page);
  expect(placed.filter((kind) => shared.includes(kind)), 'no shared GLB in a plain concept').toEqual([]);
  for (const kind of ['catTower', 'petBed']) expect(placed, kind).toContain(kind);
  expect(errors).toEqual([]);
});
