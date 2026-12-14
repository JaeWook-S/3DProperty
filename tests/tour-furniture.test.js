import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CONCEPTS, PALETTES } from '../src/concepts/catalog.js';
import { TOUR_FURNITURE_SPECS, TOUR_FURNITURE_SETS, TOUR_PIECES, conceptForTour } from '../src/concepts/tour-furniture-spec.js';
import { FURNITURE, expandPlacement } from '../src/concepts/furniture-spec.js';
import { TOUR_MODELS, TOUR_PARTS, LISTED_PARTS, loadTourFurniture, prepareTourModel, installTourTemplates, tourFurnitureLoadError, tourProp, tourCatalogKind } from '../src/concepts/tour-furniture.js';
import { createDressing } from '../src/concepts/dressing.js';
import { TOURS } from '../src/house-tours/tours.js';
import { stagingAssets } from '../src/walkthrough/staging-assets.js';
import { archisketchWebData } from '../src/walkthrough/archisketch-model.js';
import { tourPlanInput } from '../src/house-tours/plan-input.js';
import { planConcept } from '../src/concepts/planner.js';
import { applyPalette } from '../src/concepts/kit.js';
import { FINISHES } from '../src/interior/finish-catalog.js';

const tourOf = (id) => TOURS.find(t => t.id === id);
// The three 집들이 rebuilt with GLBs; the restored ones reuse those GLBs where their photos match.
const FEATURED = ['mountain-white', 'stone-walnut', 'olive-piano'];
const RESTORED = TOURS.filter(t => !t.featured).map(t => t.id);
const conceptOf = (id) => CONCEPTS.find(c => c.id === tourOf(id).concept);
// 112A set checks leave out the copies only 168C places (the 안방 bed, `only168c`).
// A table or desk set is one plan kind; staging holds its table and chairs as separate pieces.
// (The loft bed is both: a plan kind and its own piece, with a chair added under it.)
const planOnly = (kind) => Boolean(TOUR_PIECES[kind]) && TOUR_PIECES[kind][0][0] !== kind;
const pieceKinds = new Set(Object.entries(TOUR_PIECES).flatMap(([set, pieces]) => pieces.map(([kind]) => kind).filter(kind => kind !== set)));
// `legacy` copies only restore older saved layouts; no layout places them now.
const kindsOf = (set) => Object.keys(TOUR_FURNITURE_SPECS).filter(kind => TOUR_FURNITURE_SPECS[kind].set === set && !TOUR_FURNITURE_SPECS[kind].only168c && !TOUR_FURNITURE_SPECS[kind].legacy && !pieceKinds.has(kind)).sort();
const stagedKindsOf = (set) => Object.keys(TOUR_FURNITURE_SPECS).filter(kind => TOUR_FURNITURE_SPECS[kind].set === set && !TOUR_FURNITURE_SPECS[kind].only168c && !TOUR_FURNITURE_SPECS[kind].legacy && !planOnly(kind)).sort();
// Set pieces a featured 집들이's own layout does not place on 112A (2026-12-07: layouts follow the
// photos): mountain-white has no TV and a round table for four (mwRoundDiningSet), stone-walnut keeps the living room to sofa, rug, table and cabinet. The GLBs stay in
// the furniture catalog; stone-walnut's side table is still its lamp prop and its floor lamp
// stands in 168C's 침실 3.
// 2026-12-07 (2): a 집들이 no longer keeps the catalog's corner plants, so stone-walnut's plant
// stands only in 우리 집 (168C), where its living room is laid out by hand.
const NOT_PLACED = { 'mountain-white': ['mwDiningSet', 'mwDiningTable', 'mwTvConsole'], 'stone-walnut': ['swFloorLamp', 'swPlant', 'swSideTable'] };
const placed = (tour, kinds) => kinds.filter(kind => !NOT_PLACED[tour]?.includes(kind));
// 공용 GLB (set 'common', 2026-12-07) stand in every 집들이 for kit pieces; the set checks below
// look at a 집들이's own kinds.
const ownKind = (kind) => TOUR_FURNITURE_SPECS[kind] && TOUR_FURNITURE_SPECS[kind].set !== 'common';
const gltf = new GLTFLoader();
// Node checks the actual embedded geometry; the browser test decodes the images.
gltf.register(() => ({ name: 'test-image-placeholder', loadTexture: async () => new Texture() }));
const loader = { async loadAsync(url) { const b = readFileSync(new URL(url)); return gltf.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); } };
const planFor = (tour, variant) => {
  const raw = JSON.parse(readFileSync(new URL(`../assets/models/acro-river-park/112a/archisketch-metric-v1/${variant}/model-info.json`, import.meta.url)));
  const definition = { ...archisketchWebData(raw), coordinateBased: true };
  const input = tourPlanInput(conceptForTour(conceptOf(tour), tour), definition);
  return planConcept(input.concept, input);
};

test('each furniture set stays inside its own 집들이; the shared concepts and other 집들이 keep the kit', () => {
  assert.deepEqual(TOUR_FURNITURE_SETS, [...FEATURED, ...RESTORED]);
  assert.equal(RESTORED.length, 12);
  assert.equal(CONCEPTS.length, 8);
  for (const tour of FEATURED) {
    const shared = conceptOf(tour), before = JSON.stringify(shared);
    const custom = conceptForTour(shared, tour);
    assert.notEqual(custom, shared);
    assert.equal(custom.furnitureSet, tour);
    assert.deepEqual([...new Set(custom.items.filter(p => ownKind(p.kind)).map(p => p.kind))].sort(), placed(tour, kindsOf(tour)));
    assert.deepEqual([...new Set(custom.items.filter(p => ownKind(p.kind)).flatMap(p => expandPlacement({ ...p, x: 0, z: 0 }, 'a').map(q => q.kind)))].sort(), placed(tour, stagedKindsOf(tour)));
    // Whatever else it places is a shared GLB or a kit piece without one, never another 집들이's kind.
    for (const p of custom.items) assert.ok(!TOUR_FURNITURE_SPECS[p.kind] || [tour, 'common'].includes(TOUR_FURNITURE_SPECS[p.kind].set), `${tour}: ${p.kind}`);
    assert.ok(!custom.keep.includes('king'), `${tour}: its own bed replaces the model king bed`);
    assert.equal(JSON.stringify(shared), before);
    // Another 집들이 (or none) gets the shared concept back.
    for (const other of FEATURED.filter(t => t !== tour)) assert.equal(conceptForTour(shared, other), shared, `${tour} under ${other}`);
    // A restored 집들이 on the same concept gets its own set, never this one.
    for (const other of RESTORED.filter(t => tourOf(t).concept === shared.id)) assert.equal(conceptForTour(shared, other).furnitureSet, other);
    assert.equal(conceptForTour(shared, null), shared);
    assert.equal(shared.furnitureSet, undefined);
    // The palette brings the photos' walls and floor, and the concept offers it.
    const palette = tourOf(tour).palette;
    assert.ok(shared.palettes.includes(palette));
    assert.equal(PALETTES[palette].finish, tour === 'stone-walnut' ? 'walnut' : 'oak');
  }
  // olive-piano: the cool grey wallpaper of its photos, offered in the interior finishes too.
  assert.equal(tourOf('olive-piano').palette, 'gray-olive');
  assert.equal(FINISHES.find(f => f.id === 'wp-silk-cool-gray').recipe.color, PALETTES['gray-olive'].wall);
});

test('legacy assembly roots and flattened baked parts preserve world transforms and exclude photography props', () => {
  for (const legacy of [true, false]) {
    const scene = new Group(), assembly = new Group();
    assembly.name = legacy ? 'BED_Bed_ROOT' : 'Baked_export';
    assembly.position.set(4, 2, -3);
    assembly.scale.set(2, 1, 3);
    scene.add(assembly);
    const bed = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial());
    bed.name = 'BED_Frame_GLB';
    assembly.add(bed);
    for (const name of ['BED_Floor_GLB', 'Cube']) {
      const prop = new Mesh(new BoxGeometry(20, 0.1, 20), new MeshStandardMaterial());
      prop.name = name;
      assembly.add(prop);
    }
    const group = prepareTourModel('mwBed', scene);
    const bounds = new Box3().setFromObject(group);
    assert.deepEqual(bounds.getSize(new Vector3()).toArray(), [2, 1, 3]);
    assert.deepEqual(bounds.min.toArray(), [-1, 0, -1.5]);
    assert.equal(group.getObjectByName('BED_Floor_GLB'), undefined);
    assert.equal(group.getObjectByName('Cube'), undefined);
  }
  assert.throws(() => prepareTourModel('mwBed', new Group()), /BED_ 가구 부품/);
  // A clean export without a root or prefix is the whole file, minus stray Cubes.
  const scene = new Group(), sofa = new Mesh(new BoxGeometry(2, 0.8, 0.9), new MeshStandardMaterial());
  sofa.position.set(1, 0.4, 1);
  scene.add(sofa, Object.assign(new Mesh(new BoxGeometry(9, 0.1, 9), new MeshStandardMaterial()), { name: 'Cube' }));
  const bounds = new Box3().setFromObject(prepareTourModel('swSofa', scene));
  assert.deepEqual(bounds.min.toArray().map(v => +v.toFixed(6)), [-1, 0, -0.45]);
});

test('every supplied GLB keeps its native scale and authored materials; the TV fills its footprint', async () => {
  assert.deepEqual(Object.keys(TOUR_PARTS).sort(), ['mwFrame', 'mwNightstand', 'mwPendant', 'mwSideTable', 'opFrame', 'opNightstand', 'opPendant', 'opSideTable',
    'swFrame', 'swPendant', 'swShelf', 'swTriptych', 'tableLamp']);
  await loadTourFurniture(loader);
  const groups = new Map();
  installTourTemplates({ addTemplate: (kind, template) => groups.set(kind, template.group) });
  // 12/14: frames, the wall shelf and pendants are furniture too (LISTED_PARTS).
  assert.deepEqual([...groups.keys()].sort(), [...Object.keys(TOUR_MODELS), ...Object.keys(LISTED_PARTS)].sort());
  for (const [kind, group] of groups) {
    if (LISTED_PARTS[kind]) continue;   // sized by their own model (no layout spec)
    const spec = TOUR_FURNITURE_SPECS[kind];
    const b = new Box3().setFromObject(group), size = b.getSize(new Vector3()), c = b.getCenter(new Vector3());
    assert.ok(size.toArray().every((v, i) => Math.abs(v - [spec.w, spec.h, spec.d][i]) < 0.0002), `${kind}: ${size.toArray()}`);
    assert.ok(Math.abs(c.x) < 1e-6 && Math.abs(c.z) < 1e-6 && Math.abs(b.min.y) < 1e-6, kind);
    assert.deepEqual(group.scale.toArray(), [1, 1, 1]);
    assert.equal(group.userData.furnitureSet, spec.set);
    // Everything that came from a supplied GLB keeps its textures and colors under any palette.
    const authored = [];
    group.traverse(o => { if (o.isMesh && !o.material.name?.startsWith('Kit ')) for (const m of [].concat(o.material)) authored.push([m, m.color.getHex(), m.roughness, m.metalness, m.map]); });
    // A colour texture, or plain colours with normal and roughness maps (mirror, plastic chairs, play mat).
    assert.ok(authored.some(([m, , , , map]) => map || m.normalMap || m.roughnessMap), `${kind}: embedded texture`);
    applyPalette({ wood: '#112233', fabric: '#445566', rug: '#778899' });
    for (const [m, color, roughness, metallic, map] of authored) {
      assert.deepEqual([m.color.getHex(), m.roughness, m.metalness], [color, roughness, metallic]);
      assert.equal(m.map, map);
    }
  }
  // Tables, desks and chairs are separate staging pieces: no template carries a chair inside it.
  assert.deepEqual([...groups.keys()].filter(kind => !LISTED_PARTS[kind]).sort(), Object.keys(TOUR_FURNITURE_SPECS).filter(kind => !planOnly(kind)).sort());
  for (const kind of ['mwDiningTable', 'swDiningTable', 'swDesk', 'opDiningTable', 'opPiano']) assert.equal(groups.get(kind).children.length, 1, kind);
  assert.equal(groups.get('mwTvConsole').children.length, 2);
});

test('a table, desk or piano set lands as its table and chairs, each inside the set footprint and facing the table', () => {
  // Six sets of the three featured 집들이 and seven shared ones; a restored 집들이 has its own copy of the featured ones it reuses.
  const own = Object.keys(TOUR_PIECES).filter(set => !TOUR_FURNITURE_SPECS[set].reuses).sort();
  assert.deepEqual(own, ['cmDeskPro', 'cmDeskSet', 'cmDeskWide', 'cmDining2', 'cmDining4', 'cmDresser', 'cmKidsTable', 'mwDiningSet', 'mwLoftBed', 'mwRoundDiningSet', 'opDiningSet', 'opPianoSet', 'swDeskSet', 'swDiningSet']);
  for (const set of Object.keys(TOUR_PIECES).filter(set => TOUR_FURNITURE_SPECS[set].reuses)) assert.ok(own.includes(TOUR_FURNITURE_SPECS[set].reuses), set);
  for (const set of ['goDeskSet', 'trDiningSet', 'rvDiningSet', 'cgDiningSet']) assert.ok(TOUR_PIECES[set], set);
  for (const [set, pieces] of Object.entries(TOUR_PIECES)) {
    const spec = TOUR_FURNITURE_SPECS[set], [[table], ...chairs] = pieces;
    assert.ok(TOUR_FURNITURE_SPECS[table].table, `${set}: ${table} lets chairs pull up`);
    // A restored 집들이's copy of a set (rvDiningSet, cgDiningSet, ...) has the chairs of the set it reuses.
    assert.equal(chairs.length, { mwDiningSet: 6, mwRoundDiningSet: 4, swDiningSet: 4, swDeskSet: 1, mwLoftBed: 1, opDiningSet: 4, opPianoSet: 1,
      cmDining4: 4, cmDining2: 2, cmDeskSet: 1, cmDeskWide: 2, cmDeskPro: 1, cmKidsTable: 2, cmDresser: 1 }[spec.reuses ?? set], set);
    for (const [kind, x, z, facing] of pieces) {
      const piece = TOUR_FURNITURE_SPECS[kind];
      assert.equal(piece.set, spec.set);
      // A piece turned a quarter (the side chairs of the round table for two) takes its depth along x.
      const side = Math.abs(Math.abs(facing) - Math.PI / 2) < 1e-9, [along, across] = side ? [piece.d, piece.w] : [piece.w, piece.d];
      assert.ok(Math.abs(x) + along / 2 <= spec.w / 2 + 1e-3 && Math.abs(z) + across / 2 <= spec.d / 2 + 1e-3, `${set}: ${kind} at ${x}, ${z}`);
    }
    for (const [kind, x, z, facing] of chairs) {
      assert.ok(TOUR_FURNITURE_SPECS[kind].chair, kind);
      // Front is +Z at facing 0: a chair on the -Z side looks at +Z, one on the +Z side turns around;
      // a chair at the table's side (z = 0) looks across it, +X from the -X side.
      assert.equal(facing, z < 0 ? 0 : z > 0 ? Math.PI : x < 0 ? Math.PI / 2 : -Math.PI / 2, `${set}: ${kind} at ${x}, ${z}`);
    }
    // Turned with the set: the east-facing set keeps every chair at its table.
    const placed = expandPlacement({ kind: set, x: 4, z: 6, angle: Math.PI / 2 }, 'added-test-0');
    assert.deepEqual(placed.map(p => p.id), pieces.map((_, n) => (n ? `added-test-0-${n}` : 'added-test-0')));
    for (const [n, p] of placed.entries()) {
      const [, x, z, facing] = pieces[n];
      assert.ok(Math.abs(p.x - (4 + z)) < 1e-9 && Math.abs(p.z - (6 - x)) < 1e-9, `${set} piece ${n}`);
      assert.ok(Math.abs(p.angle - ((Math.PI / 2 + facing) % (Math.PI * 2))) < 1e-9);
    }
  }
});

test('small_ variants made from the supplied GLBs keep their edited sizes', async () => {
  const size = async (tour, file) => {
    const { scene } = await loader.loadAsync(new URL(`../assets/house-tours/${tour}/${file}`, import.meta.url).href);
    const b = new Box3().setFromObject(scene);
    return [...b.getSize(new Vector3()).toArray(), b.min.y].map(v => +v.toFixed(3));
  };
  assert.deepEqual(await size('mountain-white', 'small_rug.glb'), [1.02, 0.01, 1.44, 0]);
  assert.deepEqual(await size('mountain-white', 'small_black_side_table.glb'), [0.4, 0.48, 0.4, 0]);
  assert.deepEqual(await size('mountain-white', 'small_white_nightstand.glb'), [0.42, 0.56, 0.36, 0]);
  assert.deepEqual(await size('stone-walnut', 'small_dark_brown_bed.glb'), [1.51, 1.12, 2.07, 0]);
  // The pendant hangs from a 2.6 m ceiling: shade from 1.59 m, cord and canopy up to 2.6 m.
  assert.deepEqual(await size('stone-walnut', 'small_black_pendant.glb'), [0.44, 1.01, 0.44, 1.59]);
  // Fixed copies of supplied GLBs: drawer pushed in, doors closed, cord shortened, frame stained black.
  assert.deepEqual(await size('mountain-white', 'small_oak_bed.glb'), [1.05, 1, 2.09, 0]);
  assert.deepEqual(await size('stone-walnut', 'small_black_wardrobe.glb'), [2.508, 2.012, 0.612, 0]);
  assert.deepEqual(await size('mountain-white', 'small_pendant_lamp.glb'), [0.38, 1, 0.38, 1.6]);
  assert.deepEqual(await size('stone-walnut', 'small_black_frame.glb'), [0.52, 0.72, 0.03, 0]);
  // The bamboo shade 86 cm over the 74 cm olive-piano table, its canopy on the 2.6 m ceiling.
  assert.deepEqual(await size('olive-piano', 'small_wood_pendant.glb'), [0.45, 1, 0.45, 1.6]);
});

test('a 집들이 swaps styling props for its own models and never disposes their shared meshes', async () => {
  await loadTourFurniture(loader);
  const pendant = tourProp('stone-walnut', 'pendant');
  assert.ok(pendant);
  assert.ok(Math.abs(new Box3().setFromObject(pendant).min.y - 1.59) < 0.005, 'the pendant keeps its hanging height');
  for (const [tour, kind, top] of [['mountain-white', 'sideLamp', 0.48], ['mountain-white', 'nightLamp', 0.56], ['stone-walnut', 'nightLamp', 0.63]]) {
    const prop = tourProp(tour, kind);
    assert.equal(prop.children.length, 2, `${tour} ${kind}: the model and a kit lamp`);
    const lamp = new Box3().setFromObject(prop.children[1]);
    assert.ok(Math.abs(lamp.min.y - top) < 0.005, `${tour} ${kind}: lamp stands on the ${top} m top`);
  }
  assert.ok(Math.abs(new Box3().setFromObject(tourProp('mountain-white', 'pendant')).min.y - 1.6) < 0.005);
  // Art: the triptych over the stone-walnut sofa, black frames over its beds; small oak frames
  // repeat to fill the width planned over the mountain-white sofa. Centered on the prop height.
  const art = (tour, over, w) => tourProp(tour, 'art', { options: { over, w } });
  assert.match(art('stone-walnut', 'sofa', 0.9).name, /swTriptych/);
  assert.match(art('stone-walnut', 'bed', 1.0).name, /swFrame/);
  assert.equal(art('mountain-white', 'sofa', 1.2).children.length, 2);
  assert.equal(art('mountain-white', 'bed', 1.0).children.length, 1);
  const frame = new Box3().setFromObject(art('mountain-white', 'bed', 1.0));
  assert.ok(Math.abs(frame.min.y + frame.max.y) < 0.005, 'centered on the prop height');
  // The shelf's board sits at the prop origin with its back on the wall, 3 cm behind the origin.
  const shelf = new Box3().setFromObject(tourProp('stone-walnut', 'wallShelf'));
  assert.ok(Math.abs(shelf.max.y - 0.0125) < 0.005 && Math.abs(shelf.min.z + 0.03) < 0.005);
  assert.equal(tourProp('mountain-white', 'wallShelf'), null);
  // Each prop and the lamp on a prop table carry their own product kind for the P card.
  const side = tourProp('mountain-white', 'sideLamp');
  assert.deepEqual([side.userData.furnitureInfo.kind, side.children[1].userData.furnitureInfo.kind], ['mwSideTable', 'tableLamp']);
  assert.equal(tourProp('stone-walnut', 'nightLamp').userData.furnitureInfo.title, TOUR_FURNITURE_SPECS.swNightstand.title);
  assert.equal(tourProp('stone-walnut', 'wallShelf').userData.furnitureInfo.kind, 'swShelf');
  // olive-piano: the bamboo pendant hangs over its table; black frames on every wall.
  assert.ok(Math.abs(new Box3().setFromObject(tourProp('olive-piano', 'pendant')).min.y - 1.6) < 0.005);
  assert.match(art('olive-piano', 'piano', 0.7).name, /opFrame/);
  assert.deepEqual(tourProp('olive-piano', 'sideLamp').children.map(c => c.userData.furnitureInfo?.kind ?? null), [null, 'tableLamp']);
  assert.equal(tourProp('olive-piano', 'nightLamp').userData.furnitureInfo.kind, 'opNightstand');
  assert.equal(tourProp('olive-piano', 'wallShelf'), null);
  assert.equal(tourProp(null, 'nightLamp'), null);
  // Building and clearing the props leaves the template geometry usable, and the group is never batched.
  const model = new Group(), dressing = createDressing();
  const geometry = (prop) => { let g; prop.traverse(o => { if (!g && o.isMesh) g = o.geometry; }); return g; };
  const shared = geometry(pendant);
  let disposed = false;
  shared.addEventListener('dispose', () => { disposed = true; });
  const group = dressing.build(model, [{ kind: 'pendant', x: 1, y: 0, z: 2, angle: 0 }, { kind: 'nightLamp', x: 0, y: 0, z: 0, angle: 0 }, { kind: 'rod', x: 0, y: 2.45, z: 0, angle: 0, options: { length: 2 } }],
    {}, (prop) => (prop.kind === 'rod' ? null : tourProp('stone-walnut', prop.kind)));
  assert.equal(group.userData.noBatch, true);
  const infos = []; group.traverse(o => { if (o.userData.furnitureInfo) infos.push([o.userData.furnitureInfo.id, o.userData.furnitureInfo.kind]); });
  assert.deepEqual(infos, [['styling-0', 'swPendant'], ['styling-1', 'swNightstand'], ['styling-1-1', 'tableLamp']]); // the curtain rod has no card
  assert.equal(geometry(group), shared);
  dressing.clear(model);
  assert.equal(disposed, false);
  assert.equal(model.children.length, 0);
});

test('the expanded plan uses every piece of each set; the basic plan never swaps in a kit dining set', () => {
  for (const tour of TOUR_FURNITURE_SETS) {
    const expanded = planFor(tour, 'expanded');
    assert.deepEqual([...new Set(expanded.placements.filter(p => ownKind(p.kind)).map(p => p.kind))].sort(), placed(tour, kindsOf(tour)), tour);
    if (!FEATURED.includes(tour)) continue;
    const basic = planFor(tour, 'basic');
    const dining = { 'mountain-white': 'mwRoundDiningSet', 'stone-walnut': 'swDiningSet', 'olive-piano': 'opDiningSet' }[tour];
    assert.ok(basic.skipped.some(p => p.kind === dining), `${tour}: the basic kitchen is too small for the set's table`);
    assert.ok(!basic.placements.some(p => /^(cmD|d)ining[246]$/.test(p.kind)), tour);
  }
});

test('load failures identify the affected GLB and allow a retry', async () => {
  // A fresh module instance would be cleaner; the failed promise resets the shared one.
  const fresh = await import(`../src/concepts/tour-furniture.js?retry=${Date.now()}`);
  await assert.rejects(fresh.loadTourFurniture({ async loadAsync() { throw new Error('HTTP 404'); } }), /small_black_side_table\.glb: HTTP 404/);
  assert.match(fresh.tourFurnitureLoadError().message, /small_black_side_table\.glb: HTTP 404/);
});

test('set kinds survive placement snapshots and restore with their GLB geometry', async () => {
  await loadTourFurniture(loader);
  assert.equal(tourFurnitureLoadError(), null);
  const staging = stagingAssets(new Group(), { objects: {} });
  installTourTemplates(staging);
  const kinds = Object.keys(TOUR_MODELS).sort();
  // Twenty at a time: every placed piece holds its own copy of the model, and all 150 kinds at
  // once run a test process out of memory.
  for (let start = 0; start < kinds.length; start += 20) {
    const batch = kinds.slice(start, start + 20);
    batch.forEach((kind, i) => staging.place(kind, { id: `added-test-${start + i}`, x: i * 3, z: 0 }));
    const saved = staging.snapshot();
    staging.reset();
    staging.restore(saved, []);
    assert.deepEqual(staging.snapshot(), saved);
    assert.deepEqual(staging.items.map(p => p.group.userData.furnitureSet), batch.map(kind => TOUR_FURNITURE_SPECS[kind].set));
    staging.reset();
  }
});

test('the mountain-white loft bed stands with its back on the west wall in the corner, a chair at its desk', () => {
  for (const variant of ['expanded', 'basic']) {
    const raw = JSON.parse(readFileSync(new URL(`../assets/models/acro-river-park/112a/archisketch-metric-v1/${variant}/model-info.json`, import.meta.url)));
    const input = tourPlanInput(conceptForTour(conceptOf('mountain-white'), 'mountain-white'), { ...archisketchWebData(raw), coordinateBased: true });
    const bed = planConcept(input.concept, input).placements.find(p => p.kind === 'mwLoftBed');
    const [x1, z1] = input.rooms.find(r => r.id === bed.room).bounds_m;
    assert.equal(bed.room, 'Bedroom center');
    assert.ok(Math.abs(bed.angle - Math.PI / 2) < 1e-9, `${variant}: faces east, back on the west wall`);
    assert.ok(bed.x - bed.depth / 2 - x1 < 0.065 && bed.z - bed.width / 2 - z1 < 0.025, `${variant}: ${bed.x}, ${bed.z} in the north-west corner`);
    const [frame, chair] = expandPlacement(bed, 'added-test');
    assert.equal(frame.kind, 'mwLoftBed');
    assert.equal(chair.kind, 'mwChair');
    // Under the bed, facing the desk on the wall side.
    assert.ok(chair.x > bed.x && chair.x < bed.x + bed.depth / 2 && Math.abs(Math.sin(chair.angle) + 1) < 1e-9, variant);
  }
});

test('olive-piano: the piano and its stool stand in the living room by the window, the lounge chair across; two bookcases furnish 침실 2', () => {
  for (const variant of ['expanded', 'basic']) {
    const { placements } = planFor('olive-piano', variant);
    const living = placements.filter(p => p.room === 'Living front');
    assert.equal(living.filter(p => p.kind === 'opBookcase').length, 0, variant);
    const [sofa, table, chair, piano] = ['opSofa', 'opCoffeeTable', 'opLoungeChair', 'opPianoSet'].map(kind => living.find(p => p.kind === kind));
    // The sofa faces west with the table close in front of it; the chair by the window faces east.
    assert.ok(Math.abs(sofa.angle - 3 * Math.PI / 2) < 1e-9 && Math.abs(chair.angle - Math.PI / 2) < 1e-9, variant);
    assert.ok(sofa.x - sofa.depth / 2 - (table.x + table.depth / 2) < 0.4, `${variant}: the table sits close to the sofa`);
    // (기본형: the piano takes the chair's window corner, so the chair moves to the other end.)
    if (variant === 'expanded') assert.ok(chair.z > sofa.z, `${variant}: the lounge chair is at the window end`);
    // The piano is at the window end too: on the sofa's wall where it fits (확장형), else across (기본형).
    assert.ok(piano && piano.z > sofa.z, `${variant}: the piano is nearer the window than the sofa`);
    assert.equal(Math.abs(piano.angle - sofa.angle) < 1e-9, variant === 'expanded', `${variant}: piano wall`);
    const [keys, stool] = expandPlacement(piano, 'added-test');
    assert.deepEqual([keys.kind, stool.kind], ['opPiano', 'opStool']);
    assert.ok(variant === 'expanded' ? stool.x < keys.x : stool.x > keys.x, `${variant}: the stool stands in front of the keyboard`);
    // 침실 2 is the reading room now: bookcases on one wall, a lounge chair.
    const reading = placements.filter(p => p.room === 'Bedroom center');
    assert.equal(reading.filter(p => p.kind === 'opBookcase').length, 2, variant);
    assert.ok(reading.some(p => p.kind === 'opLoungeChair'), variant);
    assert.ok(!reading.some(p => p.kind === 'opPianoSet'), variant);
  }
});

test('restored 집들이 reuse GLBs where their photos match, keep the rest of their kit and never lose a piece', () => {
  for (const tour of RESTORED) {
    const shared = conceptOf(tour), custom = conceptForTour(shared, tour);
    assert.equal(custom.furnitureSet, tour);
    assert.equal(custom.kitFallback, true);
    assert.deepEqual(custom.keep, shared.keep, `${tour}: the model king bed stays`);
    const own = kindsOf(tour);
    assert.ok(own.length > 0, tour);
    for (const kind of Object.keys(TOUR_FURNITURE_SPECS).filter(k => TOUR_FURNITURE_SPECS[k].set === tour)) {
      const spec = TOUR_FURNITURE_SPECS[kind], source = TOUR_FURNITURE_SPECS[spec.reuses];
      // Same GLB and size as the piece it reuses, named for this 집들이's palette.
      assert.ok(FEATURED.includes(source.set), `${kind} reuses ${spec.reuses}`);
      assert.deepEqual([spec.w, spec.d, spec.h, spec.baseKind], [source.w, source.d, source.h, source.baseKind]);
      assert.ok(TOUR_PIECES[kind] || TOUR_MODELS[kind] === TOUR_MODELS[spec.reuses], kind);
      assert.equal(spec.title.split(' - ')[1], source.title.split(' - ').pop());
      assert.notEqual(spec.title.split(' - ')[0], source.title.split(' - ')[0], kind);
    }
    // The living room is the 집들이's own layout (2026-12-07). In the other rooms a GLB that does
    // not fit falls back to the kit piece, so they never hold fewer pieces than the shared concept.
    for (const variant of ['expanded', 'basic']) {
      const raw = JSON.parse(readFileSync(new URL(`../assets/models/acro-river-park/112a/archisketch-metric-v1/${variant}/model-info.json`, import.meta.url)));
      const definition = { ...archisketchWebData(raw), coordinateBased: true };
      const kit = tourPlanInput(shared, definition), set = tourPlanInput(custom, definition);
      const before = planConcept(kit.concept, kit), after = planConcept(set.concept, set);
      // Corner plants aside: a 집들이 leaves the catalog's out (it places plants in its own layouts).
      const elsewhere = (list) => list.filter(p => p.room !== 'Living front' && p.room !== 'Kitchen' && (FURNITURE[p.kind]?.baseKind ?? p.kind) !== 'plant');
      assert.ok(elsewhere(after.placements).length >= elsewhere(before.placements).length, `${tour} ${variant}: ${elsewhere(after.placements).length} < ${elsewhere(before.placements).length}`);
      // The same pieces are left out as in the shared concept (a shared GLB counts as the kit piece it replaces).
      const kitKind = (p) => (TOUR_FURNITURE_SPECS[p.kind]?.set === 'common' ? TOUR_FURNITURE_SPECS[p.kind].baseKind : p.kind);
      assert.deepEqual(elsewhere(after.skipped).filter(p => !p.optional).map(kitKind), elsewhere(before.skipped).filter(p => !p.optional).map(kitKind), `${tour} ${variant}`);
      const living = after.placements.filter(p => p.room === 'Living front');
      assert.ok(living.length >= 4 && living.some(p => FURNITURE[p.kind].seats >= 2), `${tour} ${variant}: a furnished living room`);
      assert.deepEqual(after.skipped.filter(p => p.room === 'Living front' && !p.optional), [], `${tour} ${variant}: no living room piece is lost`);
      assert.ok(after.placements.some(p => p.room === 'Kitchen' && FURNITURE[p.kind].dining), `${tour} ${variant}: a dining table`);
    }
  }
  // terrazzo-red's black round table fits the expanded kitchen; the basic one falls back to a shared table (the kit table's GLB).
  assert.ok(planFor('terrazzo-red', 'expanded').placements.some(p => p.kind === 'trDiningSet'));
  assert.ok(planFor('terrazzo-red', 'basic').placements.some(p => /^cmDining[24]$/.test(p.kind)));
});

test('restored 집들이 style with the GLB props they reuse, titled for their own palette', async () => {
  await loadTourFurniture(loader);
  const side = tourProp('golden-dog', 'sideLamp');
  assert.equal(side.userData.furnitureInfo.kind, 'mwSideTable');
  assert.equal(side.userData.furnitureInfo.title, '세이지 화이트 - 블랙 보조 테이블');
  assert.equal(side.children[1].userData.furnitureInfo.title, TOUR_PARTS.tableLamp.title);
  assert.equal(tourProp('river-view', 'art', { options: { over: 'sofa', w: 1.2 } }).userData.furnitureInfo.title, '월넛 네이비 - 블랙 액자');
  assert.equal(tourProp('cat-gray', 'pendant'), null); // no matching pendant: the kit one stays
  // The featured sets keep their own titles.
  assert.equal(tourProp('mountain-white', 'sideLamp').userData.furnitureInfo.title, TOUR_PARTS.mwSideTable.title);
  // A reused piece is placed from the same GLB and sold as the original product.
  const staging = stagingAssets(new Group(), { objects: {} });
  installTourTemplates(staging);
  staging.place('psSofa', { id: 'added-test-ps', x: 0, z: 0 });
  const [item] = staging.items;
  assert.equal(item.group.userData.productKind, 'mwSofa');
  assert.equal(item.group.userData.furnitureSet, 'pink-small');
});

test('the furniture catalog (인테리어 > 가구) lists each 집들이 GLB once; every 집들이 keeps its own kinds', () => {
  const listed = Object.keys(TOUR_MODELS).filter(kind => tourCatalogKind(kind) === kind);
  // One card per GLB file, and every file has its card.
  assert.equal(new Set(listed.map(kind => TOUR_MODELS[kind].url)).size, listed.length);
  assert.equal(new Set(Object.values(TOUR_MODELS).map(d => d.url)).size, listed.length);
  for (const kind of Object.keys(TOUR_MODELS)) {
    const shown = tourCatalogKind(kind);
    assert.equal(TOUR_MODELS[shown].url, TOUR_MODELS[kind].url, kind);
    assert.deepEqual(['w', 'd', 'h'].map(k => TOUR_FURNITURE_SPECS[shown][k]), ['w', 'd', 'h'].map(k => TOUR_FURNITURE_SPECS[kind][k]), kind);
  }
  // The monstera under fifteen names, the black chair and a reused sofa each show as their first kind.
  for (const kind of ['swPlant', 'opPlant', 'pnPlant', 'trPlant']) assert.equal(tourCatalogKind(kind), 'mwPlant');
  assert.deepEqual(['opChair', 'trChair', 'psSofa', 'opBed', 'trDiningTable'].map(tourCatalogKind), ['mwChair', 'mwChair', 'mwSofa', 'swBed', 'opDiningTable']);
  assert.equal(tourCatalogKind('sofa3'), 'sofa3'); // kit and catalog kinds pass through
  // The 집들이 themselves still place their own kinds.
  assert.ok(planFor('olive-piano', 'expanded').placements.some(p => p.kind === 'opPlant'));
  assert.ok(planFor('pink-small', 'expanded').placements.some(p => p.kind === 'psSofa'));
});

// 168C 확장형 (우리 집): each 집들이 lays out with a bed of its own kind in 안방 (a set GLB; 168C
// has no model bed to keep) and furniture in 침실 3.
const source168c = JSON.parse(readFileSync(new URL('../assets/models/acro-river-park/168c/archisketch-vr-kitchen-v2/expanded/model-info.json', import.meta.url)));
const def168c = () => { const { info, doors } = archisketchWebData(source168c); return { info, doors, coordinateBased: true }; };
test('every 집들이 lays out on 168C with its own set bed in 안방 and furniture in 침실 3', () => {
  for (const tour of TOURS) {
    const concept = conceptForTour(conceptOf(tour.id), tour.id);
    const input = tourPlanInput(concept, def168c());
    const result = planConcept(input.concept, input);
    const beds = result.placements.filter((p) => p.room === 'Master bedroom' && /^[a-z]{2}Bed$/.test(p.kind));
    assert.equal(beds.length, 1, tour.id);
    assert.ok(TOUR_MODELS[beds[0].kind], `${tour.id}: the bed is a GLB`);
    assert.equal(TOUR_FURNITURE_SPECS[beds[0].kind].set, tour.id, `${tour.id}: the bed is the 집들이's own kind`);
    assert.ok(result.placements.some((p) => p.room === 'Bedroom 3'), `${tour.id}: 침실 3`);
  }
});

test('every 집들이 sets its dining table in the middle of the 168C dining space; set tables stay set tables', () => {
  for (const tour of TOURS) {
    const concept = conceptForTour(conceptOf(tour.id), tour.id);
    const input = tourPlanInput(concept, def168c());
    const spec = input.concept.items.find((i) => i.room === 'Kitchen');
    const dining = planConcept(input.concept, input).placements.find((p) => p.room === 'Kitchen');
    assert.ok(dining, `${tour.id}: a dining table`);
    const [x1, z1, x2, z2] = input.rooms.find((r) => r.id === 'Kitchen').bounds_m;
    assert.ok(Math.hypot(dining.x - (x1 + x2) / 2, dining.z - (z1 + z2) / 2) < 0.3, `${tour.id}: centred, got ${dining.x.toFixed(2)},${dining.z.toFixed(2)}`);
    if (TOUR_FURNITURE_SPECS[spec.kind]) assert.equal(dining.kind, spec.kind, `${tour.id}: keeps its set table`);
  }
});

// Layouts saved before 2026-12-07 name the 집들이 kinds of e501334 (localStorage). Each must still
// exist as the same piece: the same GLB it reuses, the same size. A missing kind is skipped on
// restore (staging-assets.js) and the piece silently disappears.
test('every 집들이 kind of a layout saved before the layout rework still restores as the same piece', () => {
  const before = JSON.parse(readFileSync(new URL('./fixtures/tour-kinds-e501334.json', import.meta.url)));
  for (const [kind, was] of Object.entries(before)) {
    const spec = TOUR_FURNITURE_SPECS[kind];
    assert.ok(spec, `${kind} still exists`);
    assert.deepEqual([spec.reuses ?? null, spec.w, spec.d, spec.h], [was.reuses, was.w, was.d, was.h], kind);
    if (was.file) assert.ok(TOUR_MODELS[kind]?.url.endsWith(`/assets/${was.file}`), `${kind} loads ${was.file}`);
  }
});

// 2026-12-13 (iPad): 인테리어 → 가구 shows each listed piece by a thumbnail rendered ahead
// (tools/house-tours/render-furniture-thumbnails.mjs) and downloads its GLB only when it is placed.
test('every listed 집들이 piece has a small list thumbnail', async () => {
  const fs = await import('node:fs');
  const { tourThumbnailUrl } = await import('../src/concepts/tour-furniture.js');
  const listed = Object.keys(TOUR_MODELS).filter(kind => tourCatalogKind(kind) === kind);
  let total = 0;
  for (const kind of listed) {
    const url = tourThumbnailUrl(kind);
    assert.ok(url?.endsWith(`/assets/house-tours/thumbnails/${kind}.webp`), `${kind}: ${url}`);
    const bytes = fs.statSync(new URL(url)).size;
    assert.ok(bytes > 500 && bytes < 20000, `${kind}: ${bytes} bytes`);
    total += bytes;
  }
  assert.ok(total < 300000, `${total} bytes in all`);
  assert.equal(tourThumbnailUrl('sofa3'), null, 'kit and catalog kinds have none');
});

// The furniture a plan's own model carries (staging_kind in the GLB: 112A, 168C) is listed by a
// thumbnail rendered ahead too, one per plan and kind.
test('every plan with its own furniture has a list thumbnail for each kind', async () => {
  const fs = await import('node:fs');
  const source = fs.readFileSync(new URL('../src/walkthrough/variants.js', import.meta.url), 'utf8');
  const plans = [...source.matchAll(/'([a-z0-9-]+)':\s*\{[^}]*?url:\s*new URL\('\.\.\/\.\.\/([^']+\.glb)'/g)].map(([, key, file]) => ({ key, file }));
  assert.ok(plans.length >= 4, JSON.stringify(plans));
  for (const { key, file } of plans) {
    const glb = fs.readFileSync(new URL(`../${file}`, import.meta.url));
    const json = glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8');
    const kinds = [...new Set([...json.matchAll(/"staging_kind":"([^"]+)"/g)].map(([, kind]) => kind))].sort();
    const dir = new URL(`../assets/furniture/plan-thumbnails/${key}/`, import.meta.url);
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).map((name) => name.replace(/\.webp$/, '')).sort() : [];
    assert.deepEqual(files, kinds, key);
    for (const name of files) assert.ok(fs.statSync(new URL(`${name}.webp`, dir)).size < 20000, `${key}/${name}`);
  }
});
