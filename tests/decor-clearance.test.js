// Floor lamps and plants (kit pieces and 집들이 set pieces alike) must leave every door one can
// walk through clear, and a lamp and a plant do not huddle in one spot. Checked for every 집들이
// on all three plans it can be applied to.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CONCEPTS} from '../src/concepts/catalog.js';
import {TOURS} from '../src/house-tours/tours.js';
import {FURNITURE} from '../src/concepts/furniture-spec.js';
import {conceptForTour} from '../src/concepts/tour-furniture-spec.js';
import {planConcept} from '../src/concepts/planner.js';
import {tourPlanInput} from '../src/house-tours/plan-input.js';
import {archisketchWebData} from '../src/walkthrough/archisketch-model.js';
import {corners} from '../src/walkthrough/layout.js';

const PLANS = {
  '168c-expanded': '168c/archisketch-vr-kitchen-v2/expanded',
  basic: '112a/archisketch-metric-v1/basic',
  expanded: '112a/archisketch-metric-v1/expanded',
};
// 112A 기본형 oak-officetel: the living room's south side is the balcony door, its north corners sit
// by two bedroom doors, a 2.4 m bookshelf and the sofa take the side walls and the lamp the north
// middle, so the plant has no spot that keeps a door clear and the lamp apart. It stays out.
const NO_SPOT_LEFT = new Set(['basic oak-officetel #5']);
const standing = (kind) => {const base = FURNITURE[kind]?.baseKind ?? kind; return base === 'floorLamp' || base === 'plant' ? base : null;};
const pointToSegment = ([px, pz], [ax, az, bx, bz]) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
};
// Smallest distance between a placement's footprint and a door opening (sampled edges, 1 cm).
const gapToSegment = (item, segment) => {
  const c = corners(item);
  let gap = Infinity;
  for (let i = 0; i < 4; i++) {
    const [x1, z1] = c[i], [x2, z2] = c[(i + 1) % 4], steps = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / .01);
    for (let s = 0; s <= steps; s++) gap = Math.min(gap, pointToSegment([x1 + (x2 - x1) * s / steps, z1 + (z2 - z1) * s / steps], segment));
  }
  return gap;
};
const gapBetween = (a, b) => {
  const box = (p) => {const c = corners(p); return [Math.min(...c.map((v) => v[0])), Math.min(...c.map((v) => v[1])), Math.max(...c.map((v) => v[0])), Math.max(...c.map((v) => v[1]))];};
  const [ax1, az1, ax2, az2] = box(a), [bx1, bz1, bx2, bz2] = box(b);
  return Math.hypot(Math.max(0, bx1 - ax2, ax1 - bx2), Math.max(0, bz1 - az2, az1 - bz2));
};

for (const [plan, path] of Object.entries(PLANS)) {
  const source = JSON.parse(readFileSync(new URL(`../assets/models/acro-river-park/${path}/model-info.json`, import.meta.url)));
  const definition = {...archisketchWebData(source), coordinateBased: true};
  // Openings of the doors the viewer can open (hinged and sliding), straight from the model.
  const openings = definition.doors.map((door) => {
    const o = source.openings.find((opening) => opening.id === door.sourceOpening), [x, z] = o.center_m, h = o.width_m / 2;
    return {name: door.name, segment: o.axis === 'x' ? [x - h, z, x + h, z] : [x, z - h, x, z + h]};
  });
  for (const tour of TOURS) {
    const concept = conceptForTour(CONCEPTS.find((c) => c.id === tour.concept), tour.id);
    const input = tourPlanInput(concept, definition);
    const {placements} = planConcept(input.concept ?? concept, input);
    const decor = placements.filter((p) => standing(p.kind));

    test(`${plan} ${tour.id}: floor lamps and plants stay 60 cm clear of every door`, () => {
      for (const p of decor) for (const door of openings) {
        const gap = gapToSegment(p, door.segment);
        assert.ok(gap >= .6 - 1e-6, `${p.kind} in ${p.room} is ${gap.toFixed(2)} m from ${door.name}`);
      }
    });

    // The same plan with the doorways unknown (door swings still checked): keeping doorways clear
    // moves lamps and plants, never drops one, and never moves other furniture.
    const blind = planConcept(input.concept ?? concept, {...input, doors: input.doors.map(({opening, ...door}) => door)});
    test(`${plan} ${tour.id}: clearing doorways moves lamps and plants without dropping them`, () => {
      const kept = new Set(decor.map((p) => p.index));
      for (const p of blind.placements.filter((q) => standing(q.kind)))
        if (!NO_SPOT_LEFT.has(`${plan} ${tour.id} #${p.index}`)) assert.ok(kept.has(p.index), `${p.kind} #${p.index} in ${p.room} was dropped`);
    });
    test(`${plan} ${tour.id}: lamps and plants never push other furniture around`, () => {
      const pose = (list) => list.filter((p) => !standing(p.kind)).map(({index, kind, x, z, angle}) => [index, kind, x, z, angle]);
      assert.deepEqual(pose(placements), pose(blind.placements));
    });

    test(`${plan} ${tour.id}: a floor lamp and a plant never stand together`, () => {
      for (const lamp of decor.filter((p) => standing(p.kind) === 'floorLamp'))
        for (const plant of decor.filter((p) => standing(p.kind) === 'plant' && p.room === lamp.room)) {
          const gap = gapBetween(lamp, plant);
          assert.ok(gap >= 1 - 1e-6, `${lamp.kind} and ${plant.kind} in ${lamp.room} are ${gap.toFixed(2)} m apart`);
        }
    });
  }
}
