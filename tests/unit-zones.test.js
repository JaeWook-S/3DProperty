import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { UNIT_ZONES, TURN_NONE, TURN_SWAP, transformSpec, zonesFor, planKeyOf } from '../src/concepts/unit-zones.js';
import { conceptRoomId } from '../src/concepts/coordinate-plan.js';
import { snapshot, SNAPSHOT_PLANS, planInfo } from '../tools/house-tours/concept-input-snapshot.mjs';

const before = JSON.parse(readFileSync(new URL('./fixtures/concept-inputs-before.json', import.meta.url)));

test('the zone table reproduces the 112A and 168C concept inputs exactly', () => {
  const now = snapshot();
  assert.deepEqual(Object.keys(now), Object.keys(before));
  for (const [plan, concepts] of Object.entries(before)) {
    for (const [id, expected] of Object.entries(concepts)) assert.deepEqual(now[plan][id], expected, `${plan} ${id}`);
  }
});

test('transformSpec: none is identity, swap matches the old 168C turn, flips mirror anchors and faces', () => {
  const spec = { kind: 'sofa3', face: 'west', x: ['max', 0.04], z: ['mid', 0.3], variants: { basic: null }, candidates: [{ x: ['min', 0.1] }, { kind: 'loveseat' }] };
  assert.deepEqual(transformSpec(spec, TURN_NONE), spec);
  assert.deepEqual(transformSpec({ face: 'west', x: ['max', 0.04], z: ['mid', 0.3] }, { swap: false, flipX: true, flipZ: false }),
    { face: 'east', x: ['min', 0.04], z: ['mid', 0.3] });
  assert.deepEqual(transformSpec({ face: 'south', z: ['max', 0.1], x: ['mid', -0.2] }, { swap: false, flipX: false, flipZ: true }),
    { face: 'north', z: ['min', 0.1], x: ['mid', -0.2] });
  assert.deepEqual(transformSpec({ face: 'west', x: ['max', 0.04], z: ['mid', 0.3] }, TURN_SWAP),
    { face: 'north', z: ['max', 0.04], x: ['mid', 0.3] });
  // A mid offset mirrors with its axis; 'at' coordinates are the caller's and stay.
  assert.deepEqual(transformSpec({ x: ['mid', 0.4], z: ['at', 3] }, { swap: false, flipX: true, flipZ: true }), { x: ['mid', -0.4], z: ['at', 3] });
  // Candidates turn with the spec; plan overrides written for 112A are dropped once a spec turns.
  const turned = transformSpec(spec, TURN_SWAP);
  assert.equal(turned.variants, undefined);
  assert.deepEqual(turned.candidates, [{ z: ['min', 0.1] }, { kind: 'loveseat' }]);
  // Flip then swap: east wall → west wall → north wall.
  assert.deepEqual(transformSpec({ face: 'east', x: ['min', 0.04] }, { swap: true, flipX: true, flipZ: false }), { face: 'north', z: ['max', 0.04] });
});

test('plans are found by key, or from 112A and 168C model infos; zones name their model rooms', () => {
  for (const [plan, dir] of Object.entries(SNAPSHOT_PLANS)) {
    const info = planInfo(dir);
    assert.equal(planKeyOf(info), plan);
    assert.equal(planKeyOf({ ...info, planKey: 'x' }), 'x');
    const zones = zonesFor(plan, info);
    for (const zone of zones) assert.equal(conceptRoomId(zone.id, info), zone.sourceRoomId, `${plan} ${zone.id}`);
    assert.deepEqual(zones.map((z) => z.id), Object.keys(UNIT_ZONES[plan].zones));
  }
  assert.equal(zonesFor('no-such-plan', planInfo(SNAPSHOT_PLANS['112a-expanded-archisketch'])), null);
  assert.equal(conceptRoomId('Living front', { unitType: '84A', variant: 'basic', rooms: [] }), 'Living front');
});

// --- regional units (지역 단지 8세대) ---------------------------------------------------------
import { REGIONAL_PLANS } from '../src/concepts/unit-zones.js';
import { planSources, layoutOn } from '../tools/house-tours/zone-data.mjs';
import { TOURS } from '../src/house-tours/tours.js';
import { FURNITURE } from '../src/concepts/furniture-spec.js';
import { CLEARANCE_WARNING } from '../src/concepts/planner.js';
import { placementWarnings, doorFootprints } from '../src/walkthrough/layout.js';

const regional = planSources().filter((plan) => REGIONAL_PLANS.includes(plan.key));
const polygonArea = (room) => Math.abs(room.polygon_m.reduce((sum, [x1, z1], i, points) => {
  const [x2, z2] = points[(i + 1) % points.length];
  return sum + x1 * z2 - x2 * z1;
}, 0)) / 2;

test('the eight regional units a 집들이 applies to, in the order the sheet lists them', () => {
  assert.deepEqual(REGIONAL_PLANS, [
    'seoul-mapo-raemian-prugio--84a_basic_d2d896', 'seoul-mapo-raemian-prugio--84a_expanded_d4115c', 'gyeonggi-bundang-parkview--84_basic_45c751',
    'incheon-songdo-thesharp-firstworld--84_basic_45f303', 'incheon-songdo-thesharp-firstworld--84_basic_45f306', 'busan-haeundae-ipark--121c_basic_b69b6e',
    'daegu-beomeo-doosan-weve-zenith--166a1_basic_f1a7a3', 'daejeon-doryong-smartcity-2--112_basic_774f5b']);
  assert.deepEqual(regional.map((plan) => plan.key), REGIONAL_PLANS);
});

for (const plan of regional) {
  const zones = zonesFor(plan.key, plan.info), zone = (id) => zones.find((z) => z.id === id);

  test(`${plan.title}: zones sit inside their model rooms; living and dining do not overlap`, () => {
    for (const z of zones) {
      const room = plan.info.rooms.find((r) => r.id === z.sourceRoomId);
      assert.ok(room, `${z.id} names a model room`);
      const [x1, z1, x2, z2] = z.bounds_m, [rx1, rz1, rx2, rz2] = room.bounds_m;
      assert.ok(x1 < x2 && z1 < z2 && x1 >= rx1 - 0.01 && z1 >= rz1 - 0.01 && x2 <= rx2 + 0.01 && z2 <= rz2 + 0.01, `${z.id} ${z.bounds_m} in ${room.bounds_m}`);
    }
    const [a, b] = [zone('Living front').bounds_m, zone('Kitchen').bounds_m];
    assert.ok(Math.min(a[2], b[2]) <= Math.max(a[0], b[0]) || Math.min(a[3], b[3]) <= Math.max(a[1], b[1]), 'living and dining zones are apart');
    assert.ok(zone('Kitchen').bounds_m[2] - zone('Kitchen').bounds_m[0] >= 1.8 && zone('Kitchen').bounds_m[3] - zone('Kitchen').bounds_m[1] >= 1.8, 'room for a table');
  });

  test(`${plan.title}: the frame's window side of the living zone is a window or balcony door`, () => {
    const living = zone('Living front'), [x1, z1, x2, z2] = living.bounds_m;
    // Where a spec on the frame's south side (the window wall) lands on this plan.
    const south = transformSpec({ z: ['max', 0] }, living.turn);
    const axis = south.z ? 'z' : 'x', side = (south.z ?? south.x)[0];
    const line = axis === 'z' ? (side === 'max' ? z2 : z1) : (side === 'max' ? x2 : x1), [from, to] = axis === 'z' ? [x1, x2] : [z1, z2];
    const glazing = plan.raw.openings.filter((o) => o.kind !== 'door' && o.axis === (axis === 'z' ? 'x' : 'z')).filter((o) => {
      const [x, z] = o.center_m, across = axis === 'z' ? z : x, along = axis === 'z' ? x : z;
      return Math.abs(across - line) < 0.6 && along + o.width_m / 2 > from && along - o.width_m / 2 < to;
    });
    assert.ok(glazing.length, `${axis} ${side} edge at ${line}`);
  });

  test(`${plan.title}: 안방 is the primary room, the other bedrooms largest first`, () => {
    assert.equal(zone('Master bedroom').sourceRoomId, 'primary');
    const others = plan.info.rooms.filter((r) => r.kind === 'bedroom' && r.id !== 'primary').sort((a, b) => polygonArea(b) - polygonArea(a)).map((r) => r.id);
    const used = ['Bedroom west', 'Bedroom center', 'Bedroom 3'].map((id) => zone(id)?.sourceRoomId).filter(Boolean);
    assert.deepEqual(used, others);
    assert.equal(UNIT_ZONES[plan.key].bedroom3, others.length > 2);
    assert.ok(UNIT_ZONES[plan.key].primaryBed, 'the model has no bed: the theme brings one');
  });

  test(`${plan.title}: every 집들이 lays out with a seat, a table and a bed, losing at most two pieces to small rooms`, () => {
    const doorAreas = doorFootprints(plan.doors);
    for (const tour of TOURS) {
      const { placements, skipped } = layoutOn(plan, tour.id);
      const kinds = (room) => placements.filter((p) => p.room === room).map((p) => FURNITURE[p.kind]);
      assert.ok(kinds('Living front').some((spec) => spec.seats >= 2), `${tour.id}: a sofa in the living room`);
      assert.ok(kinds('Kitchen').some((spec) => spec.dining), `${tour.id}: a dining table`);
      assert.ok(kinds('Master bedroom').some((spec) => spec.sleeps >= 2), `${tour.id}: a bed in 안방`);
      const lost = skipped.filter((s) => !s.optional && s.reason !== '이 평면에 없는 공간이에요.');
      assert.ok(lost.length <= 2, `${tour.id} loses ${lost.map((s) => `${s.kind}@${s.room}`)}`);
      for (const p of placements) {
        const issues = placementWarnings(p, zone(p.room).validationRoom, placements, [], doorAreas).filter((message) => message !== CLEARANCE_WARNING);
        assert.deepEqual(issues, [], `${tour.id} ${p.kind} ${p.room}`);
      }
    }
  });
}
