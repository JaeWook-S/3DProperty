import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TOUR_FURNITURE_SPECS, tourPropModel, tourPropModels, tourLabel } from './tour-furniture-spec.js';
import { buildDressing, buildTelevision } from './kit.js';
import { tourAssetSet } from '../mobile/device-profile.js';

// Each GLB also has a lighter copy for touch tablets and phones, <name>.mobile.glb next to it
// (textures ≤512 px, JPEG; the same meshes: tools/house-tours/optimize-glb.mjs --mobile-set).
// Vite resolves the URLs from these lists: the full files at once (a piece is named by its URL),
// the mobile copies only when a touch device loads one, so the dev server's first page load and
// a laptop fetch nothing extra. Node (tests, tools) has no import.meta.glob: files beside this module.
const FULL_GLBS = (() => { try { return import.meta.glob(['../../assets/house-tours/*/*.glb', '!../../assets/house-tours/*/*.mobile.glb'], { eager: true, query: '?url', import: 'default' }); } catch { return null; } })();
const MOBILE_GLBS = (() => { try { return import.meta.glob('../../assets/house-tours/*/*.mobile.glb', { query: '?url', import: 'default' }); } catch { return null; } })();
const mobileKeys = new Map();
const glb = (tour, file) => {
  const key = `../../assets/house-tours/${tour}/${file}`;
  const url = new URL(FULL_GLBS ? FULL_GLBS[key] : key, import.meta.url).href;
  mobileKeys.set(url, key.replace(/\.glb$/, '.mobile.glb'));
  return url;
};
/** Where a set model or part loads from: its own file, or (assets 'mobile') its <name>.mobile.glb copy. */
export async function tourModelUrl(definition, assets = tourAssetSet()) {
  const key = assets === 'mobile' && mobileKeys.get(definition.url);
  if (!key) return definition.url;
  return new URL(MOBILE_GLBS ? await MOBILE_GLBS[key]() : key, import.meta.url).href;
}

// Placeable set pieces. `root` names the assembly node of older exports; `prefix` selects the
// parts of baked exports that flattened the assembly. Without either, the whole file is the piece.
export const TOUR_MODELS = {
  mwSofa: { url: glb('mountain-white', 'sofa.glb'), root: 'SOFA_Assembly_ROOT', prefix: 'SOFA_' },
  mwRug: { url: glb('mountain-white', 'rug.glb'), prefix: 'TVR_' },
  mwCoffeeTable: { url: glb('mountain-white', 'short_table.glb'), root: 'STBL_Table_ROOT', prefix: 'STBL_' },
  mwTvConsole: { url: glb('mountain-white', 'tv_shelves.glb'), root: 'TVC_Cabinet_ROOT', prefix: 'TVC_' },
  mwFloorLamp: { url: glb('mountain-white', 'floor_stance.glb'), root: 'TPL_Lamp_ROOT', prefix: 'TPL_' },
  mwDiningTable: { url: glb('mountain-white', 'wood_table.glb'), root: 'RDT_Table_ROOT', prefix: 'RDT_' },
  mwChair: { url: glb('mountain-white', 'black_chair.glb') }, // six around mwDiningTable
  mwBed: { url: glb('mountain-white', 'bed.glb'), root: 'BED_Bed_ROOT', prefix: 'BED_' },
  mwArmchair: { url: glb('mountain-white', 'armchair.glb') },
  mwPlant: { url: glb('mountain-white', 'monstera.glb') },
  mwSmallRug: { url: glb('mountain-white', 'small_rug.glb') },
  mwSingleBed: { url: glb('mountain-white', 'small_oak_bed.glb') },
  mwLoftBed: { url: glb('mountain-white', 'loft_bed.glb') },
  mwBookcase: { url: glb('mountain-white', 'black_bookcase.glb') },
  mwRoundTable: { url: glb('mountain-white', 'round_oak_table.glb') }, // four mwChair around it (mwRoundDiningSet)
  mwConsole: { url: glb('mountain-white', 'black_console.glb') },
  mwWindowChair: { url: glb('mountain-white', 'window_chair.glb') },
  swSofa: { url: glb('stone-walnut', 'orange_sofa.glb') },
  swRug: { url: glb('stone-walnut', 'white_rug.glb') },
  swCoffeeTable: { url: glb('stone-walnut', 'black_coffee_table.glb') },
  swSideTable: { url: glb('stone-walnut', 'dark_brown_circle_table.glb') },
  swSideboard: { url: glb('stone-walnut', 'walnut_sideboard.glb') },
  swFloorLamp: { url: glb('stone-walnut', 'black_lamp.glb') },
  swDiningTable: { url: glb('stone-walnut', 'oak_brown_table.glb') },
  swChair: { url: glb('stone-walnut', 'metal_black_chair.glb') }, // four at swDiningTable, one at swDesk
  swBed: { url: glb('stone-walnut', 'dark_brown_bed.glb') },
  swNightstand: { url: glb('stone-walnut', 'dark_brown_table.glb') },
  swGuestBed: { url: glb('stone-walnut', 'small_dark_brown_bed.glb') },
  swDesk: { url: glb('stone-walnut', 'dark_desk.glb') },
  swWardrobe: { url: glb('stone-walnut', 'small_black_wardrobe.glb') },
  swPlant: { url: glb('mountain-white', 'monstera.glb') }, // the same monstera, shared with mountain-white
  opSofa: { url: glb('olive-piano', 'green_sofa.glb') },
  opRug: { url: glb('olive-piano', 'grey_rug.glb') },
  opLoungeChair: { url: glb('olive-piano', 'lounge_chair.glb') },
  opDiningTable: { url: glb('olive-piano', 'black_table.glb') },
  opPiano: { url: glb('olive-piano', 'black_upright_piano.glb') },
  opStool: { url: glb('olive-piano', 'green_stool.glb') }, // at the piano
  // Shared with the other sets.
  opCoffeeTable: { url: glb('stone-walnut', 'black_coffee_table.glb') },
  opBookcase: { url: glb('mountain-white', 'black_bookcase.glb') }, // three side by side
  opFloorLamp: { url: glb('stone-walnut', 'black_lamp.glb') },
  opChair: { url: glb('mountain-white', 'black_chair.glb') }, // four at opDiningTable
  opSingleBed: { url: glb('mountain-white', 'small_oak_bed.glb') },
  opBed: { url: glb('stone-walnut', 'dark_brown_bed.glb') },
  opPlant: { url: glb('mountain-white', 'monstera.glb') },
  // 공용 GLB: one file per piece, shared by every 집들이 (COMMON_GLB in the spec).
  cmLoveseat: { url: glb('common', 'loveseat.glb') },
  cmSofaLow: { url: glb('common', 'sofalow.glb') },
  cmPlayMat: { url: glb('common', 'playmat_185x78x3.glb') },
  cmToyShelf: { url: glb('common', 'toyshelf.glb') },
  cmTeepee: { url: glb('common', 'teepee.glb') },
  cmCrib: { url: glb('common', 'crib.glb') },
  cmCatTower: { url: glb('common', 'cat_tower.glb') },
  cmPetBed: { url: glb('common', 'petbed.glb') },
  cmFloorMirror: { url: glb('common', 'floor_mirror.glb') },
  cmRugSmall: { url: glb('common', 'rug_small.glb') },
  cmDiningTable4: { url: glb('common', 'dining_table_140x78x74.glb') },
  cmRoundTable2: { url: glb('common', 'round_table_80cm.glb') },
  cmSideChair: { url: glb('common', 'side_chair.glb') },
  cmStudyDesk: { url: glb('common', 'study_desk.glb') },
  cmDeskDouble: { url: glb('common', 'desk_double.glb') },
  cmDeskDual: { url: glb('common', 'desk_dual.glb') },
  cmOfficeChair: { url: glb('common', 'office_chair.glb') },
  cmPlayTable: { url: glb('common', 'playtable_77x55x48.glb') },
  cmKidsChairBlue: { url: glb('common', 'kid_chair_blue.glb') },
  cmKidsChairPink: { url: glb('common', 'kid_chair_pink.glb') },
  cmVanityDresser: { url: glb('common', 'vanity_dresser.glb') },
  cmVanityStool: { url: glb('common', 'vanity_stool.glb') },
};
// The restored 집들이 load the same file as the set piece they reuse.
for (const [kind, spec] of Object.entries(TOUR_FURNITURE_SPECS)) if (spec.reuses && TOUR_MODELS[spec.reuses]) TOUR_MODELS[kind] = TOUR_MODELS[spec.reuses];
// Each 집들이 keeps its own kinds even where they load the same GLB (the monstera, the black
// chair, reused pieces). A furniture catalog (인테리어 > 가구) lists that GLB once, as the first
// kind that loads it.
const modelKey = (definition) => `${definition.url}|${definition.root ?? ''}|${definition.prefix ?? ''}`;
let listedKinds = null;
/** The kind a furniture catalog shows for a set kind: the first one loading the same GLB. Other kinds pass through. */
export function tourCatalogKind(kind) {
  if (!TOUR_MODELS[kind]) return kind;
  if (!listedKinds) {
    listedKinds = new Map();
    for (const [first, definition] of Object.entries(TOUR_MODELS)) if (!listedKinds.has(modelKey(definition))) listedKinds.set(modelKey(definition), first);
  }
  return listedKinds.get(modelKey(TOUR_MODELS[kind]));
}
// 인테리어 → 가구 shows each listed piece by a thumbnail rendered ahead (2026-12-13, iPad:
// tools/house-tours/render-furniture-thumbnails.mjs) instead of downloading every GLB to render it.
const THUMBNAILS = (() => { try { return import.meta.glob('../../assets/house-tours/thumbnails/*.webp', { eager: true, query: '?no-inline', import: 'default' }); } catch { return null; } })();
/** The list thumbnail of a listed set kind (see tourCatalogKind), or null. */
export function tourThumbnailUrl(kind) {
  if (!TOUR_MODELS[kind] && !LISTED_PARTS[kind]) return null;
  const key = `../../assets/house-tours/thumbnails/${kind}.webp`;
  if (THUMBNAILS && !THUMBNAILS[key]) return null;
  return new URL(THUMBNAILS ? THUMBNAILS[key] : key, import.meta.url).href;
}
/** True once a set model is loaded (as itself). */
export const tourModelLoaded = (kind) => templates.has(kind);
/** True when a set model can be placed without a download: its file is loaded (it may be shared). */
export const tourModelReady = (kind, assets = tourAssetSet()) => templates.has(kind) || parts.has(kind) || Boolean((TOUR_MODELS[kind] ?? TOUR_PARTS[kind]) && loadedFiles.has(`${assets}|${(TOUR_MODELS[kind] ?? TOUR_PARTS[kind]).url}`));
// Parts that only appear as a styling prop (see `props` in the spec). `keepHeight` keeps a
// hanging piece at its modeled height instead of standing it on the floor. `title` names the
// prop on its product card (P); its product is looked up by the part name.
export const TOUR_PARTS = {
  mwSideTable: { url: glb('mountain-white', 'small_black_side_table.glb'), title: '화이트 오크 - 블랙 보조 테이블' },
  mwNightstand: { url: glb('mountain-white', 'small_white_nightstand.glb'), title: '화이트 오크 - 화이트 협탁' },
  swPendant: { url: glb('stone-walnut', 'small_black_pendant.glb'), keepHeight: true, title: '다크 스톤 - 블랙 펜던트 조명' },
  mwPendant: { url: glb('mountain-white', 'small_pendant_lamp.glb'), keepHeight: true, title: '화이트 오크 - 블랙 펜던트 조명' },
  tableLamp: { url: glb('mountain-white', 'small_table_lamp.glb'), title: '화이트 탁상 조명' }, // on every set side table and nightstand
  mwFrame: { url: glb('mountain-white', 'oak_frame.glb'), title: '화이트 오크 - 오크 액자' },
  swFrame: { url: glb('stone-walnut', 'small_black_frame.glb'), title: '다크 스톤 - 블랙 액자' },
  swTriptych: { url: glb('stone-walnut', 'three_picture_frames.glb'), title: '다크 스톤 - 세 폭 액자' },
  swShelf: { url: glb('stone-walnut', 'wall_shelf.glb'), title: '다크 스톤 - 벽 선반' },
  opPendant: { url: glb('olive-piano', 'small_wood_pendant.glb'), keepHeight: true, title: '그레이 올리브 - 대나무 펜던트 조명' },
  // Shared with the other sets, named for this one on the product card.
  opSideTable: { url: glb('mountain-white', 'small_black_side_table.glb'), title: '그레이 올리브 - 블랙 보조 테이블' },
  opNightstand: { url: glb('mountain-white', 'small_white_nightstand.glb'), title: '그레이 올리브 - 화이트 협탁' },
  opFrame: { url: glb('stone-walnut', 'small_black_frame.glb'), title: '그레이 올리브 - 블랙 액자' },
};
// Parts the customer places as furniture too (2026-12-14): frames and the wall shelf go on a wall, pendants hang from
// the ceiling at their modeled height. One per model file (opFrame is swFrame's file).
export const LISTED_PARTS = { mwFrame: 'wall', swFrame: 'wall', swTriptych: 'wall', swShelf: 'wall', mwPendant: 'ceiling', swPendant: 'ceiling', opPendant: 'ceiling' };
export const tourPartLoaded = (name) => parts.has(name);
const templates = new Map();
const parts = new Map();
let loadError = null;

const excludedPart = node => /^Cube(?:$|\.)/.test(node.name) || /^BED_Floor(?:$|[_.])/.test(node.name) || node.isCamera || node.isLight;

export function tourFurnitureLoadError() { return loadError; }

/** The file's furniture as one object centered on its footprint, standing on y = 0. */
function extract(definition, scene, label) {
  scene.updateMatrixWorld(true);
  const root = definition.root && scene.getObjectByName(definition.root);
  const sources = new Set();
  if (root) sources.add(root);
  // Baked exports flatten the original assembly into separate *_GLB meshes.
  // Select furniture parts by prefix so photography floors and lights stay out.
  else if (definition.prefix) scene.traverse(node => { if (node.isMesh && node.name.startsWith(definition.prefix) && !excludedPart(node)) sources.add(node); });
  else for (const node of scene.children) if (!excludedPart(node)) sources.add(node);
  if (!sources.size) throw new Error(`${definition.prefix ?? label} 가구 부품을 찾을 수 없습니다.`);
  const object = new THREE.Group();
  for (const source of sources) {
    let nested = false;
    for (let parent = source.parent; parent; parent = parent.parent) if (sources.has(parent)) { nested = true; break; }
    if (nested) continue;
    const clone = source.clone(true);
    source.matrixWorld.decompose(clone.position, clone.quaternion, clone.scale);
    const excluded = [];
    clone.traverse(node => { if (excludedPart(node)) excluded.push(node); });
    for (const node of excluded) node.removeFromParent();
    object.add(clone);
  }
  const bounds = new THREE.Box3().setFromObject(object);
  if (bounds.isEmpty()) throw new Error(`${label}: 빈 가구 모델입니다.`);
  const center = bounds.getCenter(new THREE.Vector3());
  object.position.sub(new THREE.Vector3(center.x, definition.keepHeight ? 0 : bounds.min.y, center.z));
  // Dressing props reuse these meshes; their geometry and textures belong to the template.
  object.traverse(node => { if (node.isMesh) node.userData.sharedAsset = true; });
  return object;
}

/**
 * One placeable set piece from its loaded GLB scene: the GLB is the first child. Tables, desks
 * and chairs are separate pieces (TOUR_PIECES places the chairs of a *Set kind).
 */
export function prepareTourModel(kind, scene) {
  const definition = TOUR_MODELS[kind], spec = TOUR_FURNITURE_SPECS[kind];
  if (!definition || !spec) throw new Error(`Unknown tour furniture: ${kind}`);
  const group = new THREE.Group();
  group.add(extract(definition, scene, kind));
  if ((spec.reuses ?? kind) === 'mwTvConsole') group.add(buildTelevision(0.562));
  // Center the whole footprint (the console and its TV) on the plan position.
  const bounds = new THREE.Box3().setFromObject(group), center = bounds.getCenter(new THREE.Vector3());
  for (const child of group.children) child.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z));
  group.name = spec.title;
  group.userData.furnitureSet = spec.set;
  group.userData.baseKind = spec.baseKind;
  // A reused piece is sold as the product of the set piece it reuses (furniture-products.js).
  if (spec.reuses) group.userData.productKind = spec.reuses;
  group.traverse(node => { if (node.isMesh) { node.castShadow = !spec.flat; node.receiveShadow = true; if (spec.flat) node.userData.collisionDisabled = true; } });
  group.updateMatrixWorld(true);
  return group;
}

async function loadScene(loader, url) {
  try {
    return (await loader.loadAsync(url)).scene;
  } catch (error) {
    const file = new URL(url).pathname.split('/').pop();
    throw new Error(`${file}: ${error.message}`, { cause: error });
  }
}

// 12/6: the sets are 43 files, about 457MB. They used to load whenever a home opened; now a
// caller loads only what it is about to show (a 집들이's pieces and props, the furniture catalog,
// saved furniture). Each file loads once, even when two pieces share it.
const files = new Map();
const loadedFiles = new Set();
const pending = new Map();
const ALL_NAMES = [...Object.keys(TOUR_PARTS), ...Object.keys(TOUR_MODELS)];
const loadedName = (name) => parts.has(name) || templates.has(name);

function loadName(loader, name, assets) {
  if (loadedName(name)) return Promise.resolve();
  if (!pending.has(name)) {
    const part = TOUR_PARTS[name], definition = part ?? TOUR_MODELS[name];
    const file = `${assets}|${definition.url}`;
    if (!files.has(file)) files.set(file, tourModelUrl(definition, assets).then((url) => loadScene(loader, url)).then((scene) => { loadedFiles.add(file); return scene; }).catch((error) => { files.delete(file); throw error; }));
    pending.set(name, files.get(file).then((scene) => {
      if (part) parts.set(name, extract(part, scene, name));
      else templates.set(name, prepareTourModel(name, scene));
    }).finally(() => pending.delete(name)));
  }
  return pending.get(name);
}

/** The set models and parts a 집들이 needs: its pieces among `kinds`, plus its styling props. */
export function tourFurnitureNames(kinds = [], tour = null) {
  const names = new Set(kinds.filter((kind) => TOUR_MODELS[kind] || LISTED_PARTS[kind]));
  const props = tourPropModels(tour);
  for (const name of props) names.add(name);
  // tourProp puts the set's table lamp on every side table and nightstand.
  if (props.length) names.add('tableLamp');
  return [...names].filter((name) => TOUR_MODELS[name] || TOUR_PARTS[name]);
}
/** True once every named model is loaded (names outside the sets count as loaded). */
export const tourFurnitureLoaded = (names = ALL_NAMES) => names.every((name) => !(TOUR_MODELS[name] || TOUR_PARTS[name]) || loadedName(name));

/**
 * Loads the named set models and parts (all of them by default); a failure names the file and the
 * next call retries. `assets`: 'mobile' loads the <name>.mobile.glb copies (touch devices, ?assets=).
 */
export function loadTourFurniture(loader = new GLTFLoader(), names = ALL_NAMES, { assets = tourAssetSet() } = {}) {
  const wanted = names.filter((name) => TOUR_MODELS[name] || TOUR_PARTS[name]);
  return Promise.all(wanted.map((name) => loadName(loader, name, assets)))
    .then(() => { loadError = null; })
    .catch((error) => { loadError = error; throw error; });
}

/**
 * The set's own model for a styling prop of a 집들이 (see `props` in the spec), placed the way
 * the kit prop would be, or null to keep the kit prop:
 *   sideLamp / nightLamp  the table with the set's table lamp on top
 *   art                   centered on the prop's height; small frames repeat to fill the planned width
 *   wallShelf             board level with the prop's origin, back against the wall
 *   pendant               as modeled, hanging from the ceiling
 */
export function tourProp(tour, kind, prop = {}) {
  const name = tourPropModel(tour, kind, prop.options?.over);
  const source = name && (parts.get(name) ?? templates.get(name));
  if (!source) return null;
  const group = new THREE.Group(), box = new THREE.Box3().setFromObject(source), size = box.getSize(new THREE.Vector3());
  if (kind === 'art') {
    const gap = 0.12, width = prop.options?.w ?? size.x;
    const count = Math.max(1, Math.min(3, Math.floor((width + gap) / (size.x + gap))));
    for (let i = 0; i < count; i++) {
      const frame = source.clone(true);
      frame.position.set((i - (count - 1) / 2) * (size.x + gap), -size.y / 2, 0);
      group.add(frame);
    }
  } else if (kind === 'wallShelf') {
    const shelf = source.clone(true);
    shelf.position.set(0, -box.max.y + 0.0125, -0.03 - box.min.z);
    group.add(shelf);
  } else {
    group.add(source.clone(true));
  }
  // The table and the lamp on it are separate products, each with its own card.
  if (kind === 'sideLamp' || kind === 'nightLamp') {
    const lamp = parts.get('tableLamp');
    const placed = lamp ? lamp.clone(true) : buildDressing('tableLamp', { height: box.max.y });
    if (lamp) placed.position.y = box.max.y;
    placed.userData.furnitureInfo = { kind: 'tableLamp', title: TOUR_PARTS.tableLamp.title };
    group.add(placed);
  }
  group.name = `Dressing ${kind} - ${name}`;
  group.userData.dressing = kind;
  // A restored 집들이 names the styling it reuses after its own palette.
  const title = TOUR_PARTS[name]?.title ?? TOUR_FURNITURE_SPECS[name]?.title ?? name, label = tourLabel(tour);
  group.userData.furnitureInfo = { kind: name, title: label && title.includes(' - ') ? `${label} - ${title.split(' - ').pop()}` : title };
  return group;
}

export function installTourTemplates(staging) {
  for (const [kind, group] of templates) {
    const spec = TOUR_FURNITURE_SPECS[kind];
    staging.addTemplate(kind, { title: spec.title, label: spec.label, group, width: spec.w, depth: spec.d, height: spec.h, chair: spec.chair, table: spec.table });
  }
  // Listed parts: sized by their model; `base` is where a hanging pendant's bottom sits.
  for (const [kind, mount] of Object.entries(LISTED_PARTS)) {
    const group = parts.get(kind); if (!group || staging.templates?.has(kind)) continue;
    const box = new THREE.Box3().setFromObject(group), size = box.getSize(new THREE.Vector3());
    staging.addTemplate(kind, { title: TOUR_PARTS[kind].title, label: '', group, width: size.x, depth: size.z, height: size.y, base: Math.max(0, box.min.y), mount });
  }
}
