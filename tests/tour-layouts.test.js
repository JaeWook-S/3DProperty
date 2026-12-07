import test from 'node:test';
import assert from 'node:assert/strict';
import { CONCEPTS } from '../src/concepts/catalog.js';
import { adaptForTest, conceptForTour } from '../src/concepts/tour-furniture-spec.js';

const L = 'Living front', K = 'Kitchen', W = 'Bedroom west';
const concept = (id) => CONCEPTS.find((c) => c.id === id);

test('a tour layout replaces the concept items of its rooms only, where the room first stood', () => {
  const base = concept('family-lounge'), other = JSON.stringify(conceptForTour(base, 'river-view').items);
  const layout = {
    [L]: [{ kind: 'sofa3', room: L, face: 'south', x: ['mid', 0], z: ['min', 0.3] }, { kind: 'coffeeRound', room: L, face: 'south', x: ['mid', 0], z: ['mid', 0.4] }],
    [K]: [{ kind: 'dining6', room: K, face: 'south', x: ['at', 0], z: ['at', 0] }],
  };
  const adapted = adaptForTest(base, { concept: base.id, replace: { singleBed: 'mwSingleBed' }, tweak: {}, add: [], dropKeep: [], props: {}, layout });
  const rooms = (items) => items.map((item) => [].concat(item.room)[0]);
  assert.deepEqual(adapted.items.filter((item) => item.room === L), layout[L]);
  assert.deepEqual(adapted.items.filter((item) => item.room === K), layout[K]);
  // Living room first, then the dining space, as in the concept; bedrooms follow untouched but for `replace`.
  assert.deepEqual([...new Set(rooms(adapted.items))], [...new Set(rooms(base.items.filter((item) => item.kind !== 'plant')))]);
  const bedrooms = (items) => items.filter((item) => item.room !== L && item.room !== K);
  // A 집들이 leaves out the catalog's corner plants (it places plants in its own layouts).
  assert.equal(bedrooms(adapted.items).length, bedrooms(base.items).filter((item) => item.kind !== 'plant').length);
  assert.equal(bedrooms(adapted.items).find((item) => item.room === W).kind, 'mwSingleBed');
  // The shared concept and other 집들이 are not touched.
  assert.ok(base.items.some((item) => item.kind === 'sofa4' && item.room === L));
  assert.equal(JSON.stringify(conceptForTour(base, 'river-view').items), other);
});

test('a layout for a room the concept leaves empty is appended; `add` still places pieces after a layout piece', () => {
  const base = { ...concept('hotel-minimal'), items: concept('hotel-minimal').items.filter((item) => item.room !== K) };
  const table = { kind: 'dining6', room: K, face: 'south', x: ['at', 0], z: ['at', 0] };
  const lamp = { kind: 'floorLamp', room: L, face: 'south', x: ['min', 0.1], z: ['max', 0.1] };
  const adapted = adaptForTest(base, { concept: base.id, replace: {}, tweak: {}, dropKeep: [], props: {},
    layout: { [K]: [table], [L]: [{ kind: 'sofa3', room: L, face: 'west', x: ['max', 0.04], z: ['mid', 0] }] },
    add: [{ after: 'sofa3', item: lamp }] });
  assert.deepEqual(adapted.items.at(-1), table);
  assert.deepEqual(adapted.items.slice(0, 2).map((item) => item.kind), ['sofa3', 'floorLamp']);
});

// --- pieces without a GLB yet (docs/house-tours/glb-needed.md) --------------------------------
import { readFileSync } from 'node:fs';
import { Box3, Vector3 } from 'three';
import { FURNITURE, expandPlacement, isSetKind } from '../src/concepts/furniture-spec.js';
import { buildFurniture } from '../src/concepts/kit.js';
import { TOUR_MODELS } from '../src/concepts/tour-furniture.js';
import { parseFurnitureProducts } from '../src/walkthrough/furniture-products.js';

const products = parseFurnitureProducts(readFileSync(new URL('../public/furniture-products.yaml', import.meta.url), 'utf8')).products;
const needed = readFileSync(new URL('../docs/house-tours/glb-needed.md', import.meta.url), 'utf8');

// 2026-12-07: the three pieces of the mountain-white photos that waited for a GLB have one now.
test('the round table, shelf console and window chair of mountain-white are GLBs at the size of their IKEA product, with its card', () => {
  const pieces = {
    mwRoundTable: { size: [1.05, 1.05, 0.74], file: 'round_oak_table.glb', url: 'https://www.ikea.com/kr/ko/p/lisabo-table-ash-veneer-60416497/' },
    mwConsole: { size: [1.0, 0.36, 0.93], file: 'black_console.glb', url: 'https://www.ikea.com/kr/ko/p/vittsjoe-shelving-unit-black-brown-glass-20305806/' },
    mwWindowChair: { size: [0.71, 0.66, 0.73], file: 'window_chair.glb', url: 'https://www.ikea.com/kr/ko/p/herrakra-armchair-diseroed-dark-yellow-10535544/' },
  };
  for (const [kind, { size, file, url }] of Object.entries(pieces)) {
    const spec = TOUR_FURNITURE_SPECS[kind];
    assert.equal(spec?.set, 'mountain-white', kind);
    assert.deepEqual([spec.w, spec.d, spec.h], size, kind);
    assert.ok(TOUR_MODELS[kind].url.endsWith(`/mountain-white/${file}`), kind);
    assert.equal(FURNITURE[kind].standIn, undefined, `${kind} no longer waits for a GLB`);
    assert.throws(() => buildFurniture(kind), /No builder/, `${kind} has no code-built stand-in left`);
    assert.equal(products[kind]?.url, url, `${kind} product card`);
    assert.equal(products[kind].seller, 'IKEA');
    assert.equal(products[kind].placeholder, false);
  }
  // The restored 집들이 with the round table for four place their own copy of the set.
  for (const tour of ['pink-nursery', 'hotel-condo', 'pink-small']) {
    const prefix = Object.keys(TOUR_FURNITURE_SPECS).find((kind) => TOUR_FURNITURE_SPECS[kind].set === tour && TOUR_FURNITURE_SPECS[kind].reuses === 'mwRoundDiningSet');
    assert.ok(prefix, `${tour} has its own round table set`);
  }
});

test('the round dining set lands as its table and four chairs inside the planned footprint', () => {
  assert.equal(isSetKind('mwRoundDiningSet'), true);
  const set = FURNITURE.mwRoundDiningSet, pieces = expandPlacement({ kind: 'mwRoundDiningSet', x: 5, z: 5, angle: 0 }, 'set');
  assert.deepEqual(pieces.map((p) => p.kind), ['mwRoundTable', 'mwChair', 'mwChair', 'mwChair', 'mwChair']);
  assert.equal(set.dining, 4);
  assert.equal(set.baseKind, 'dining4');
  for (const piece of pieces) {
    const spec = FURNITURE[piece.kind], turned = Math.abs(Math.sin(piece.angle)) > 0.5;
    const halfX = (turned ? spec.d : spec.w) / 2, halfZ = (turned ? spec.w : spec.d) / 2;
    assert.ok(Math.abs(piece.x - 5) + halfX <= set.w / 2 + 0.001 && Math.abs(piece.z - 5) + halfZ <= set.d / 2 + 0.001, `${piece.kind} inside the set`);
  }
  assert.equal(FURNITURE.mwRoundTable.table, true);
});

// --- the three featured 집들이, laid out from their photos --------------------------------------
import { planSources, layoutOn } from '../tools/house-tours/zone-data.mjs';
import { zonesFor, transformSpec } from '../src/concepts/unit-zones.js';

const sources = planSources();
const PLAN_112A = sources.find((p) => p.key === '112a-expanded-archisketch'), PLAN_168C = sources.find((p) => p.key === '168c-expanded-archisketch');
const base = (kind) => FURNITURE[kind].baseKind ?? kind;
const rectOf = (p) => { const turned = Math.abs(Math.sin(p.angle)) > 0.5, w = turned ? p.depth : p.width, d = turned ? p.width : p.depth; return [p.x - w / 2, p.z - d / 2, p.x + w / 2, p.z + d / 2]; };
/** Free distance between two footprints (0 when they touch or overlap). */
const gapBetween = (a, b) => { const [ax1, az1, ax2, az2] = rectOf(a), [bx1, bz1, bx2, bz2] = rectOf(b); return Math.hypot(Math.max(0, bx1 - ax2, ax1 - bx2), Math.max(0, bz1 - az2, az1 - bz2)); };
/** A plan's living zone with the side its window is on (the frame's south). */
function livingOf(plan) {
  const zone = zonesFor(plan.key, plan.info).find((z) => z.id === L), south = transformSpec({ face: 'south', z: ['max', 0] }, zone.turn);
  const axis = south.z ? 'z' : 'x', [x1, z1, x2, z2] = zone.bounds_m, max = (south.z ?? south.x)[0] === 'max';
  return { zone, windowFace: south.face, toWindow: (p) => { const [rx1, rz1, rx2, rz2] = rectOf(p); return axis === 'z' ? (max ? z2 - rz2 : rz1 - z1) : (max ? x2 - rx2 : rx1 - x1); } };
}
const living = (placements) => placements.filter((p) => p.room === L);

// The shared rules, on 112A. 우리 집 (168C) has rooms of its own further down.
for (const plan of [PLAN_112A]) {
  test(`${plan.title} mountain-white: the sofa faces the window, no TV, a round table for four`, () => {
    const { placements, skipped } = layoutOn(plan, 'mountain-white'), room = living(placements), { windowFace } = livingOf(plan);
    assert.deepEqual(skipped.filter((s) => !s.optional && [L, K].includes(s.room)), [], 'nothing of the living room or dining space is lost');
    assert.equal(room.find((p) => p.kind === 'mwSofa').face, windowFace);
    assert.ok(!placements.some((p) => base(p.kind) === 'tvConsole'), 'no TV');
    for (const kind of ['mwRug', 'mwCoffeeTable', 'mwArmchair', 'mwConsole', 'mwWindowChair']) assert.ok(room.some((p) => p.kind === kind), kind);
    const table = placements.filter((p) => p.room === K && FURNITURE[p.kind].dining);
    assert.deepEqual(table.map((p) => p.kind), ['mwRoundDiningSet']);
    assert.deepEqual(expandPlacement(table[0], 't').map((p) => p.kind), ['mwRoundTable', 'mwChair', 'mwChair', 'mwChair', 'mwChair']);
  });

  test(`${plan.title} olive-piano: the piano stands beside the sofa by the window, the books moved to 침실 2`, () => {
    const { placements, skipped } = layoutOn(plan, 'olive-piano'), room = living(placements), { toWindow } = livingOf(plan);
    assert.deepEqual(skipped.filter((s) => !s.optional && [L, K].includes(s.room)), [], 'nothing of the living room or dining space is lost');
    const sofa = room.find((p) => p.kind === 'opSofa'), piano = room.find((p) => p.kind === 'opPianoSet');
    assert.ok(sofa && piano, 'sofa and piano in the living room');
    assert.equal(piano.face, sofa.face, 'on the same wall, facing the same way');
    assert.ok(gapBetween(sofa, piano) <= 0.6, `piano ${gapBetween(sofa, piano).toFixed(2)} m from the sofa`);
    assert.ok(toWindow(piano) <= 1.0, `piano ${toWindow(piano).toFixed(2)} m from the window wall`);
    assert.ok(toWindow(piano) < toWindow(sofa), 'the piano is the one nearer the window');
    assert.ok(!room.some((p) => p.kind === 'opBookcase'), 'no bookcases in the living room');
    assert.ok(placements.filter((p) => p.room === 'Bedroom center' && p.kind === 'opBookcase').length >= 2, 'books in 침실 2');
    assert.ok(!placements.some((p) => p.room === 'Bedroom center' && p.kind === 'opPianoSet'));
    assert.ok(placements.some((p) => p.room === K && p.kind === 'opDiningSet'));
  });

  test(`${plan.title} stone-walnut: sofa, rug, low table and the cabinet across, nothing else`, () => {
    const { placements, skipped } = layoutOn(plan, 'stone-walnut');
    assert.deepEqual(skipped.filter((s) => !s.optional && [L, K].includes(s.room)), [], 'nothing of the living room or dining space is lost');
    assert.deepEqual(living(placements).map((p) => p.kind).sort(), ['swCoffeeTable', 'swRug', 'swSideboard', 'swSofa']);
    assert.ok(placements.some((p) => p.room === K && p.kind === 'swDiningSet'));
  });

}
for (const plan of [PLAN_112A, PLAN_168C]) {
  test(`${plan.title}: the three featured living rooms are three different arrangements`, () => {
    const signature = (tour) => {
      const room = living(layoutOn(plan, tour).placements), sofa = room.find((p) => FURNITURE[p.kind].seats >= 2), { zone } = livingOf(plan);
      const [x1, z1, x2, z2] = zone.bounds_m;
      return JSON.stringify([sofa.face, Math.round(2 * (sofa.x - x1) / (x2 - x1)), Math.round(2 * (sofa.z - z1) / (z2 - z1)), [...new Set(room.map((p) => base(p.kind)))].sort()]);
    };
    const signatures = ['mountain-white', 'olive-piano', 'stone-walnut'].map(signature);
    assert.equal(new Set(signatures).size, 3, signatures.join('\n'));
    // What stands across from the sofa differs too: nothing but the window, a piano beside it, a cabinet.
    const kinds = (tour) => new Set(living(layoutOn(plan, tour).placements).map((p) => base(p.kind)));
    assert.ok(!kinds('mountain-white').has('sideboard') || kinds('mountain-white').has('armchair'));
    assert.ok(kinds('olive-piano').has('piano') && !kinds('stone-walnut').has('piano') && !kinds('mountain-white').has('piano'));
  });
}

// --- all fifteen 집들이 ------------------------------------------------------------------------
import { TOURS } from '../src/house-tours/tours.js';
import { TOUR_FURNITURE_SPECS } from '../src/concepts/tour-furniture-spec.js';

/** Seats of a living room on a 3×3 grid of its zone, with the way each faces, and the kinds placed. */
function arrangement(plan, tour) {
  const room = living(layoutOn(plan, tour).placements), { zone } = livingOf(plan), [x1, z1, x2, z2] = zone.bounds_m;
  const cell = (p) => `${Math.round(2 * (p.x - x1) / (x2 - x1))},${Math.round(2 * (p.z - z1) / (z2 - z1))}`;
  const seats = room.filter((p) => FURNITURE[p.kind].seats).map((p) => `${base(p.kind)}:${p.face}:${cell(p)}`).sort();
  return { seats, kinds: [...new Set(room.map((p) => base(p.kind)))].sort(), main: seats.length ? room.find((p) => FURNITURE[p.kind].seats >= 2) : null, cell };
}

test('every 집들이 has a living room of its own: no two share seats, facing and pieces', () => {
  for (const plan of [PLAN_112A, PLAN_168C]) {
    const seen = new Map();
    for (const tour of TOURS) {
      const { seats, kinds } = arrangement(plan, tour.id), key = JSON.stringify([seats, kinds]);
      assert.ok(seats.length, `${tour.id} has a seat in the living room`);
      assert.ok(!seen.has(key), `${plan.title}: ${tour.id} is laid out like ${seen.get(key)}`);
      seen.set(key, tour.id);
    }
  }
});

test('집들이 that share a concept seat the living room differently', () => {
  const byConcept = Map.groupBy(TOURS, (tour) => tour.concept);
  for (const [concept, tours] of byConcept) {
    // Who sits where and looks which way: a sofa alone on the wall is not a sofa facing two armchairs.
    const seatings = tours.map((tour) => arrangement(PLAN_112A, tour.id).seats.join(' '));
    assert.equal(new Set(seatings).size, tours.length, `${concept}: ${tours.map((t, i) => `${t.id} [${seatings[i]}]`).join(', ')}`);
  }
});

// IKEA Korea sells no pet furniture: these rows link another IKEA market and say so.
const NOT_SOLD_IN_KOREA = ['catTower', 'petBed'];

test('a 집들이 places a GLB wherever it has one; every other piece is listed for a GLB with its IKEA product', () => {
  const listed = new Set([...needed.matchAll(/^\| `([A-Za-z0-9]+)` \|/gm)].map((m) => m[1]));
  const placed = new Set();
  for (const plan of sources) for (const tour of TOURS) {
    for (const p of layoutOn(plan, tour.id).placements) for (const piece of expandPlacement(p, 'p')) {
      if (!TOUR_FURNITURE_SPECS[piece.kind]) placed.add(piece.kind);
    }
  }
  assert.deepEqual([...placed].filter((kind) => !listed.has(kind)).sort(), [], 'kit pieces without a row in docs/house-tours/glb-needed.md');
  assert.deepEqual([...listed].filter((kind) => !placed.has(kind)).sort(), [], 'rows for pieces no 집들이 places any more');
  // 2026-12-07: every piece a 집들이 places is a GLB now; the list is empty.
  assert.deepEqual([...placed].sort(), [], 'kit pieces a 집들이 still places');
  for (const kind of listed) {
    assert.ok(FURNITURE[kind] && !TOUR_FURNITURE_SPECS[kind], `${kind} is a kit piece`);
    const row = needed.match(new RegExp(`^\\| \`${kind}\` \\|.*$`, 'm'))[0];
    if (NOT_SOLD_IN_KOREA.includes(kind)) {
      assert.match(row, /https:\/\/www\.ikea\.com\/[a-z]{2}\/[a-z]{2}\/p\//, `${kind} links an IKEA product`);
      assert.match(row, /한국 미판매/, `${kind} says IKEA Korea does not sell it`);
    } else {
      assert.match(row, /https:\/\/www\.ikea\.com\/kr\/ko\/p\//, `${kind} has an IKEA Korea link`);
    }
    // The product's own size, so a GLB made from it can be checked against the row.
    assert.match(row, /\d(\.\d+)? × \d(\.\d+)? × \d(\.\d+)?/, `${kind} gives the product size`);
  }
});

// --- shared GLBs (assets/house-tours/common, 2026-12-07) -------------------------------------
import { COMMON_GLB, tourSpec } from '../src/concepts/tour-furniture-spec.js';
import { footprint, PIECES } from '../src/concepts/furniture-spec.js';

test('a 집들이 swaps kit pieces for the shared GLBs: items, candidates and plan overrides; plain concepts keep the kit', () => {
  const M = 'Master bedroom', C = 'Bedroom center';
  const base = { id: 'test', keep: [], rooms: {}, items: [
    { kind: 'sofa3', room: L, face: 'west', x: ['max', 0.04], z: ['mid', 0], candidates: [{ kind: 'loveseat' }] },
    { kind: 'crib', room: M, face: 'south', x: ['max', 0.05], z: ['mid', 0], candidates: [{ z: ['mid', 0.3] }, { face: 'west', x: ['min', 0.05] }] },
    { kind: 'dining4', room: K, face: 'south', x: ['at', 1], z: ['at', 2], variants: { basic: { kind: 'dining2', note: 'n' }, other: null } },
    { kind: 'deskDouble', room: C, face: 'north', x: ['mid', 0], z: ['max', 0.04], candidates: [{ kind: 'studyDesk' }] },
    { kind: 'armchair', room: L, face: 'west', x: ['max', 0.3], z: ['max', 0.4] },
  ] };
  const before = JSON.stringify(base);
  const { items } = adaptForTest(base, { concept: 'test', replace: { sofa3: 'mwSofa' }, tweak: {}, add: [], dropKeep: [], props: {}, fallback: true });
  assert.deepEqual(items[0], { ...base.items[0], kind: 'mwSofa', candidates: [{ kind: 'cmLoveseat' }] });
  // The crib GLB runs its long side along its width (the kit crib along its depth): a quarter
  // turn keeps the footprint, for the piece and for a candidate that names its own facing.
  assert.deepEqual(items[1], { ...base.items[1], kind: 'cmCrib', face: 'east', candidates: [{ z: ['mid', 0.3] }, { face: 'north', x: ['min', 0.05] }] });
  assert.deepEqual(items[2], { ...base.items[2], kind: 'cmDining4', variants: { basic: { kind: 'cmDining2', note: 'n' }, other: null } });
  assert.deepEqual(items[3], { ...base.items[3], kind: 'cmDeskDouble', candidates: [{ kind: 'cmStudyDesk' }] });
  assert.deepEqual(items[4], base.items[4]);
  assert.equal(JSON.stringify(base), before, 'the shared concept is not touched');
  // What a plan appends (침실 3, src/concepts/plan-168c.js) goes through the same swap.
  assert.deepEqual(tourSpec('cat-gray', { kind: 'rugSmall', room: 'Bedroom 3', face: 'south', x: ['mid', 0], z: ['mid', 0.3] }).kind, 'cgSmallRug'); // its own swap first
  assert.deepEqual(tourSpec('stone-walnut', { kind: 'rugSmall', room: 'Bedroom 3', face: 'south', x: ['mid', 0], z: ['mid', 0.3] }),
    { kind: 'cmRugSmall', room: 'Bedroom 3', face: 'east', x: ['mid', 0], z: ['mid', 0.3] });
  assert.deepEqual(tourSpec('cat-gray', { kind: 'catTower', room: 'Bedroom 3', face: 'north', x: ['min', 0.04], z: ['max', 0.04] }).kind, 'cmCatTower');
  assert.equal(tourSpec(null, base.items[1]), base.items[1]);
});

test('each shared GLB stands for one kit piece, at its product size, with an IKEA card', () => {
  for (const [kit, kind] of Object.entries(COMMON_GLB)) {
    const spec = FURNITURE[kind], old = FURNITURE[kit];
    assert.ok(old && !TOUR_FURNITURE_SPECS[kit], `${kit} is a kit kind`);
    assert.equal(spec.set, 'common', kind);
    assert.equal(spec.baseKind ?? kit, kit, `${kind} names the kit piece it replaces`);
    for (const flag of ['seats', 'sleeps', 'infant', 'desks', 'dining', 'play', 'storage', 'pet', 'flat', 'table', 'chair']) assert.equal(spec[flag], old[flag], `${kind}.${flag}`);
    // A set is swapped for a set with the same pieces; a turned GLB keeps the kit footprint's long side.
    assert.equal(Boolean(PIECES[kind]), Boolean(PIECES[kit]), kind);
    if (PIECES[kind]) assert.deepEqual(PIECES[kind].map(([piece]) => piece), PIECES[kit].map(([piece]) => COMMON_GLB[piece]), kind);
    else {
      assert.ok(products[kind]?.url?.startsWith('https://www.ikea.com/'), `${kind} has a product card`);
      assert.equal(products[kind].seller, 'IKEA');
      assert.equal(products[kind].placeholder, false);
    }
  }
  for (const [kit, face] of [['crib', 'south'], ['playMat', 'south'], ['rugSmall', 'south']]) {
    const turned = tourSpec('stone-walnut', { kind: kit, room: L, face, x: ['mid', 0], z: ['mid', 0] }); // a 집들이 without a swap of its own for these
    const was = footprint(kit, face), now = footprint(turned.kind, turned.face);
    assert.equal(now.x > now.z, was.x > was.z, `${kit}: the long side keeps its direction`);
  }
});

// --- 우리 집 (168C 확장형): living room, dining space and 안방 laid out by hand (2026-12-07) -----
import { HOME } from '../src/concepts/tour-furniture-spec.js';
import { coordinateConceptInput } from '../src/concepts/coordinate-plan.js';

const HAND = [L, K, 'Master bedroom', 'Bedroom west'];
const homeOf = (tourId) => {
  const tour = TOURS.find((t) => t.id === tourId), concept = conceptForTour(CONCEPTS.find((c) => c.id === tour.concept), tour.id);
  return { concept, input: coordinateConceptInput(concept, PLAN_168C.info, PLAN_168C.key), ...layoutOn(PLAN_168C, tourId) };
};

test('우리 집: every 집들이 lays out the living room, dining space and 안방 by hand, and each piece lands where it was put', () => {
  assert.equal(HOME, PLAN_168C.key);
  for (const tour of TOURS) {
    const { concept, input, placements, skipped } = homeOf(tour.id), own = concept.planLayouts?.[HOME];
    assert.deepEqual(Object.keys(own ?? {}).sort(), [...HAND].sort(), tour.id);
    assert.deepEqual([...input.ownZones].sort(), [...HAND].sort(), tour.id);
    // The hand-laid rooms hold exactly the pieces written for them: no generic piece, no appended bed.
    for (const zone of HAND) {
      const written = input.concept.items.filter((item) => item.room === zone), keys = input.keys.filter((key, i) => input.concept.items[i].room === zone);
      assert.equal(written.length, own[zone].length, `${tour.id} ${zone}`);
      assert.ok(keys.every((key) => key.startsWith(`own:${zone}#`)), `${tour.id} ${zone}: ${keys}`);
    }
    assert.equal(new Set(input.keys).size, input.keys.length, `${tour.id}: every item has its own key`);
    assert.deepEqual(skipped.filter((s) => !s.optional && HAND.includes(s.room)).map((s) => `${s.kind}@${s.room}`), [], `${tour.id}: nothing is lost`);
    // The planner did not have to move anything: the layout is valid as written.
    for (const p of placements.filter((q) => HAND.includes(q.room))) {
      const spec = input.concept.items[p.index];
      assert.equal(p.option, 0, `${tour.id} ${p.kind}: first choice`);
      assert.ok(Math.abs(p.x - spec.x[1]) < 0.02 && Math.abs(p.z - spec.z[1]) < 0.02, `${tour.id} ${p.kind} moved from ${spec.x[1]}, ${spec.z[1]} to ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`);
    }
  }
});

test('우리 집: a furnished living room, a table for at least four and a full 안방 in every 집들이', () => {
  for (const tour of TOURS) {
    const { placements } = homeOf(tour.id), room = (id) => placements.filter((p) => p.room === id);
    const living = room(L), solid = living.filter((p) => !FURNITURE[p.kind].flat);
    assert.ok(living.some((p) => FURNITURE[p.kind].seats >= 2), `${tour.id}: a sofa`);
    assert.ok(solid.length >= 6, `${tour.id}: ${solid.length} pieces in a 5.5 × 5.6 m living room`);
    // The furniture reaches across the floor instead of crowding one corner.
    const xs = solid.flatMap((p) => [rectOf(p)[0], rectOf(p)[2]]), zs = solid.flatMap((p) => [rectOf(p)[1], rectOf(p)[3]]);
    assert.ok(Math.max(...xs) - Math.min(...xs) >= 3.6 && Math.max(...zs) - Math.min(...zs) >= 3.6, `${tour.id}: spans ${(Math.max(...xs) - Math.min(...xs)).toFixed(1)} × ${(Math.max(...zs) - Math.min(...zs)).toFixed(1)} m`);
    assert.ok(room(K).some((p) => FURNITURE[p.kind].dining >= 4), `${tour.id}: a table for four or more`);
    const primary = room('Master bedroom');
    assert.ok(primary.some((p) => FURNITURE[p.kind].sleeps >= 2) && primary.length >= 3, `${tour.id}: 안방 has ${primary.map((p) => p.kind)}`);
    // At most two plants in the living room, except the 집들이 whose theme is plants.
    const plants = living.filter((p) => base(p.kind) === 'plant').length;
    assert.ok(plants <= (tour.id === 'plant-jungle' ? 4 : 2), `${tour.id}: ${plants} plants`);
  }
});

test('우리 집: the three featured living rooms follow their photos', () => {
  const room = (tour) => homeOf(tour).placements.filter((p) => p.room === L);
  // 창밖이 액자가 되는 집: the sofa looks out of the east window, a white armchair on each side, no TV.
  const white = room('mountain-white');
  assert.equal(white.find((p) => p.kind === 'mwSofa').face, 'east');
  assert.equal(white.filter((p) => p.kind === 'mwArmchair').length, 2);
  assert.ok(!white.some((p) => base(p.kind) === 'tvConsole'));
  assert.ok(homeOf('mountain-white').placements.some((p) => p.room === K && p.kind === 'mwDiningSet'), 'the oak table for six');
  // 호텔 같은 고급스러움: the sofa on the long wall, two lounge chairs facing it, the cabinet by the balcony door.
  const stone = room('stone-walnut'), sofa = stone.find((p) => p.kind === 'swSofa'), chairs = stone.filter((p) => p.kind === 'swLoungeChair');
  assert.equal(sofa.face, 'south');
  assert.ok(sofa.z < 5.7, 'on the north wall');
  assert.equal(chairs.length, 2);
  assert.ok(chairs.every((p) => p.face === 'north' && p.z > sofa.z + 2), 'facing the sofa across the table');
  // 올리브 소파 옆 피아노: sofa and piano on the same wall, the piano at the window end.
  const olive = room('olive-piano'), piano = olive.find((p) => p.kind === 'opPianoSet'), green = olive.find((p) => p.kind === 'opSofa');
  assert.equal(piano.face, green.face);
  assert.ok(piano.x > green.x && gapBetween(piano, green) < 0.4, 'beside the sofa, nearer the window');
});

test('a hand-laid room is used on its own plan only; other plans keep the shared rules', () => {
  const tour = TOURS.find((t) => t.id === 'stone-walnut'), concept = conceptForTour(CONCEPTS.find((c) => c.id === tour.concept), tour.id);
  for (const plan of sources.filter((p) => p.key !== HOME)) {
    const input = coordinateConceptInput(concept, plan.info, plan.key);
    assert.deepEqual(input.ownZones, [], plan.title);
    assert.ok(input.keys.every((key) => !key.startsWith('own:')), plan.title);
    assert.ok(!input.concept.items.some((item) => item.kind === 'swLoungeChair'), `${plan.title}: the lounge chairs are 우리 집's`);
  }
  // Without a 집들이 the plain concept has no hand-laid rooms either.
  const plain = coordinateConceptInput(CONCEPTS.find((c) => c.id === tour.concept), PLAN_168C.info, PLAN_168C.key);
  assert.deepEqual(plain.ownZones, []);
});
