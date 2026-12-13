import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MeshStandardMaterial } from 'three';
import { contactShadeGeometry, createFacade, flushCuts, shellGeometry, SITE_PALETTES } from '../src/walkthrough/site-facade.js';
import { koreaTime, solarPosition, sunDirection } from '../src/walkthrough/site-appearance.js';
const site = JSON.parse(readFileSync(new URL('../assets/location/acro-river-park/site-context.json', import.meta.url)));
const material = new MeshStandardMaterial();
const materials = { slab: material, roof: material };

// 12/7: windows are drawn by the wall shader. The facade group holds balcony slabs (inside the
// surveyed height) and rooftop parapets, crowns and cores (on the roof, at most 4.2 m above it).
test('facades preserve OSM data, keep slabs inside each roof height and use two meshes per building', () => {
  const original = JSON.stringify(site);
  for (const building of site.buildings) {
    const group = createFacade(building, materials);
    assert.equal(group.children.length, 2);
    assert.ok(group.userData.windowCount > 0);
    const [slabs, roofs] = group.children.map((mesh) => mesh.geometry.attributes.position.array);
    assert.ok(slabs.every(Number.isFinite) && roofs.every(Number.isFinite));
    for (let i = 1; i < slabs.length; i += 3) assert.ok(slabs[i] >= -.0001 && slabs[i] <= building.height_m + .0001);
    for (let i = 1; i < roofs.length; i += 3) assert.ok(roofs[i] >= Math.min(...building.parts.map((part) => part.height_m)) - .0001 && roofs[i] <= building.height_m + 4.2001);
    for (const part of building.parts) {
      const shell = shellGeometry(part, building.height_m / building.levels, SITE_PALETTES['acro-river-park']);
      assert.equal(shell.attributes.facade.count, shell.attributes.position.count);
      assert.ok(Math.abs(shell.boundingBox.max.y - part.height_m) < 1e-4 && Math.abs(shell.boundingBox.min.y) < 1e-4);
    }
  }
  assert.equal(JSON.stringify(site), original);
});

test('adjoining parts do not receive windows along their shared internal face', () => {
  const part = x => ({ footprint_m: [[x, 0], [x + 6, 0], [x + 6, 6], [x, 6]], height_m: 7, levels: 2 });
  const left = part(0), right = part(6);
  const isolated = createFacade({ height_m: 7, levels: 2, parts: [left] }, materials).userData.windowCount;
  const together = createFacade({ height_m: 7, levels: 2, parts: [left, right] }, materials).userData.windowCount;
  assert.equal(together, isolated * 1.5);
});

// 12/7: flush walls facing the same way fought in the depth buffer (Mapo has 6 part pairs).
test('a lower part leaves out the wall stretch it shares with a taller flush part', () => {
  const tall = { points: [[0, 0], [10, 0], [10, 8], [0, 8]], height: 60 };
  const low = { points: [[4, 0], [16, 0], [16, 5], [4, 5]], height: 30 };
  const cuts = flushCuts([tall, low]);
  assert.equal(cuts[0], null);
  // low's south edge (index 0, from x 4 to 16) is shared from x 4 to 10: 0 to 6 m along it.
  assert.deepEqual(cuts[1].get(0).map(([from, to]) => [+from.toFixed(6), +to.toFixed(6)]), [[0, 6]]);
  const part = { footprint_m: low.points, height_m: 30, levels: 10 };
  const whole = shellGeometry(part, 3, SITE_PALETTES['acro-river-park']), cut = shellGeometry(part, 3, SITE_PALETTES['acro-river-park'], 0, cuts[1]);
  assert.equal(cut.attributes.position.count, whole.attributes.position.count);
  const xs = [], p = cut.attributes.position, n = cut.attributes.normal;
  for (let i = 0; i < p.count; i++) if (n.getZ(i) < -.99) xs.push(p.getX(i));
  assert.deepEqual([Math.min(...xs), Math.max(...xs)], [10, 16]);
  // The kept stretch keeps the window grid of the whole edge: u from 6/12 of its modules.
  const u = []; for (let i = 0; i < p.count; i++) if (n.getZ(i) < -.99) u.push(cut.attributes.facade.getX(i));
  assert.ok(Math.abs(Math.min(...u) - Math.max(...u) / 2) < 1e-6);
  // Equal heights: only the later prism gives way; facing the other way is not flush.
  assert.equal(flushCuts([{ ...tall, height: 30 }, low])[0], null);
  assert.equal(flushCuts([tall, { points: [[4, 0], [4, -5], [16, -5], [16, 0]], height: 30 }]).every((c) => c === null), true);
});

// 12/7: contact shade skirts and tree discs; a concave corner gets no wedge.
test('contact shade puts a fading skirt around a footprint and a disc under a tree', () => {
  const square = contactShadeGeometry([{ points: [[0, 0], [10, 0], [10, 10], [0, 10]], width: 2, alpha: .3 }]);
  assert.equal(square.attributes.position.count, 4 * 6 + 4 * 3);
  const p = square.attributes.position, c = square.attributes.color;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), onWall = x >= 0 && x <= 10 && z >= 0 && z <= 10;
    assert.ok(Math.abs(p.getY(i) - .13) < 1e-6);
    assert.ok(Math.abs(c.getW(i) - (onWall ? .3 : 0)) < 1e-6, `${x}, ${z}`);
    assert.ok(x >= -2.0001 && x <= 12.0001 && z >= -2.0001 && z <= 12.0001);
  }
  const ell = contactShadeGeometry([{ points: [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]], width: 2, alpha: .3 }]);
  assert.equal(ell.attributes.position.count, 6 * 6 + 5 * 3);
  assert.equal(contactShadeGeometry([{ disc: [5, 5, 3], alpha: .3 }]).attributes.position.count, 24);
});

// 12/7: the tour sun. Known Seoul values: 75.9 degrees at the June solstice noon, 29.0 at the December one.
test('solar position matches the solstices in Seoul and points the sun the right way', () => {
  const deg = r => r * 180 / Math.PI;
  const june = solarPosition(126.98, 37.57, new Date('2026-06-21T03:32:00Z')), december = solarPosition(126.98, 37.57, new Date('2026-12-21T03:32:00Z'));
  assert.ok(Math.abs(deg(june.elevation) - 75.9) < .5 && Math.abs(deg(june.azimuth) - 180) < 4);
  assert.ok(Math.abs(deg(december.elevation) - 29) < .5 && Math.abs(deg(december.azimuth) - 180) < 2);
  const morning = solarPosition(126.99, 37.5, koreaTime(10, new Date('2026-12-07T03:00:00Z')));
  assert.ok(deg(morning.azimuth) < 180 && morning.elevation > 0);
  assert.equal(koreaTime(14, new Date('2026-12-07T20:00:00Z')).toISOString(), '2026-12-08T05:00:00.000Z');
  const south = sunDirection({ azimuth: Math.PI, elevation: 0 });
  assert.ok(Math.abs(south.x) < 1e-9 && Math.abs(south.y) < 1e-9 && Math.abs(south.z - 1) < 1e-9);
  const east = sunDirection(morning);
  assert.ok(east.x > 0 && east.z > 0 && east.y > 0);
});
