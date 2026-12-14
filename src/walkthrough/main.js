import {completeEntry,failEntry} from '../entry-state.js';
import { reportLoadProgress, byteProgress, showControlsGuide } from './loading-ui.js';
import { createDialogHistory } from '../navigation/dialog-history.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { createDoors, collisionTree, combinedWorld } from './doors.js';
import { createEntryCommonArea } from './entry-common-area.js';
import { createInteriorMirrors } from './interior-mirrors.js';
import { batchStaticMeshes } from './static-batches.js';
import { createBakedLighting, lightingModelId } from './baked-lighting.js';
import { setupAppearance, refineMaterials, LIGHTING } from './appearance.js';
import { FinishLibrary, FINISHES } from './finishes.js';
import { prepareThemeSurfaces } from './theme-surfaces.js';
import { createSurfaceMaterials } from './surface-materials.js';
import { SurfaceMaterialLibrary } from './surface-material-library.js';
import { createQualityReview } from './quality-review.js';
import { guardBakedGeometry } from '../interior/structure-editor.js';
import { VARIANTS, resolveVariant, variantTitle, populateVariantSelect } from './variants.js';
import {readSelection} from '../property/service-selection.js';
import { readHome } from './my-home.js';
import {lookupUnit,getUnitModelVariants,variantForUnit} from '../property/unit-catalog.js';
import { renderAreaSummary } from '../property/area-summary.js';
import { SPAWN, BODY_RADIUS, DEFAULT_EYE_HEIGHT, movementVector, moveWithCollisions, canStand, bodyAt, setWalkFloor } from './movement.js';
import { verticalFromHorizontal, horizontalFromVertical, screenHorizontalFov } from './view-calibration.js';
import './style.css';
import { stagingAssets } from './staging-assets.js';
import { createStudio } from './studio.js';
import { createPrewarm } from './prewarm.js';
import { createMinimap } from './minimap.js';
import { studioPageOpen } from '../house-tours/page-route.js';
import { createFurnitureInfo } from './furniture-info.js';
import { createFurnitureHover } from './furniture-hover.js';
import {pointInRoom,roomAt,navigationPlaces} from './minimap-geometry.js';
// Phone/tablet walking (src/mobile). Imported last so its overrides follow the viewer styles.
import { TouchWalkControls } from '../mobile/touch-walk-controls.js';
import { initialQuality } from '../mobile/device-profile.js';

const $ = (id) => document.getElementById(id);
populateVariantSelect($('variant'));
const viewSettings = $('view-settings-dialog');
const settingsHistory = createDialogHistory(viewSettings);
$('view-settings').addEventListener('click', () => settingsHistory.open());
$('close-view-settings').addEventListener('click', () => settingsHistory.close());
settingsHistory.restore();
viewSettings.addEventListener('click', event => {
  if (event.target !== viewSettings) return;
  const { left, right, top, bottom } = viewSettings.getBoundingClientRect();
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) settingsHistory.close();
});
const keys = new Set();
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);
const params = new URLSearchParams(location.search);
const catalogFurnitureURL = new URL('../../assets/furniture/catalog-sofa2790-stool980-v1/living-furniture.glb', import.meta.url).href;
let initialVariant = params.get('variant');
if (params.get('studio') !== '0' && (params.get('home') === 'mine' || initialVariant === null)) {
  initialVariant = readHome();
}
const selected = {
  variant: resolveVariant(initialVariant),
  lighting: Object.hasOwn(LIGHTING, params.get('lighting')) ? params.get('lighting') : 'day',
  finish: Object.hasOwn(FINISHES, params.get('finish')) ? params.get('finish') : 'original',
  // A touch tablet or phone starts at light (pixel ratio 1, no AO) unless the URL or the user chose.
  quality: initialQuality(params),
};
let eyeHeight = DEFAULT_EYE_HEIGHT, active = null, ready = false, busy = false, toastTimer;
let bodyRadius=BODY_RADIUS,horizontalFov=85;
// 복층(12/7): 지금 서 있는 층의 바닥 높이. 한 층 평형은 늘 0이다. 카메라 높이는 바닥 + 눈높이.
let floorY = 0;
const setFloor = (y) => { floorY = y; setWalkFloor(y); };
const eyeY = () => floorY + eyeHeight;
const onLevel = (room) => (room.floor_y ?? 0) === floorY;
const position = new THREE.Vector3(SPAWN.x, eyeHeight, SPAWN.z);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.04, 80);
camera.rotation.order = 'YXZ';
camera.position.copy(position);
camera.rotation.set(0, Math.PI, 0);

function toast(message) {
  $('toast').textContent = message; $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4500);
}
function updateURL() {
  const url = new URL(location.href);
  for (const [key, value] of Object.entries(selected)) url.searchParams.set(key, value);
  history.replaceState(history.state, '', url);
}
// Structure models have no finishes to switch, except the regional units a 집들이 theme can
// colour (walls and living room and bedroom floors, src/walkthrough/theme-surfaces.js).
const fixedFinish = (definition) => definition?.structureOnly === true && !definition.themeable;
function setEnabled() {
  for (const id of ['start', 'eye', 'fov', 'body-width', 'reset', 'grid', 'quality', 'lighting', 'finish']) $(id).disabled = !ready || busy;
  $('finish').disabled ||= fixedFinish(active?.definition);
  if($('projection-mode').value==='screen')$('fov').disabled=true;
  $('variant').disabled = busy;
  $('living-view').disabled = !ready || busy || active?.key !== 'expanded';
  $('catalog-furniture').hidden = active?.key !== 'expanded';
}
function showError(error, stage) {
  console.error(error);
  if(parent!==window)parent.postMessage({type:'cortex:viewer-error',message:'공간을 불러오지 못했습니다. 별도 창에서 다시 시도해 주세요.'},new URL(document.referrer||location.href).origin);
  ready = false; busy = false; setEnabled();
  // Name the cause on screen as well: a phone has no console to read it from.
  const cause = [stage, error?.message].filter(Boolean).join(', ');
  $('status').textContent = `공간을 열지 못했습니다. 다른 평면을 선택하거나 새로고침해 주세요.${cause ? ` (원인: ${cause})` : ''}`;
  $('start').textContent = '불러오기 실패';
  document.body.dataset.loadState = 'error';
}

async function boot() {
  // 12/13: 로딩 진행률. 화면 코드 35, 모델 정보 40, 3D 파일 받기 40~75(받은 바이트), 마감 90, 첫 화면 100.
  reportLoadProgress(35);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  $('viewport').appendChild(renderer.domElement);
  const controls = new PointerLockControls(camera, renderer.domElement);
  // iPhone Safari has no Pointer Lock API. unlock() runs before every load and on blur,
  // so make it a no-op there instead of throwing; walking then uses the touch controls.
  if (!document.exitPointerLock) controls.unlock = () => {};
  let needsRender = true, studio = null, prewarm = null, commonArea = null, commonWorld = null, furnitureInfo=null, furnitureHover=null, qualityReview=null;
  // The original world is returned unchanged until the explicit outside tour.
  const walkingWorld = () => commonWorld ?? active?.world;
  const walkingDoors = () => [...(active?.doors ?? []), ...(commonArea?.doors ?? [])];
  function clearCommonArea() {
    if (!commonArea) return;
    commonArea.dispose(); commonArea = null; commonWorld = null;
    appearance.invalidateShadows(); needsRender = true;
  }
  function openCommonArea() {
    if (!active || busy || (studio?.mode ?? document.body.dataset.studioMode) !== 'tour') return false;
    const entrance = active.doors.find(d => d.definition.sourceOpening === 'door-00');
    if (!entrance) return false;
    const added = commonArea ?? createEntryCommonArea(active.definition.info);
    if (!added) return false;
    let safe = null;
    // A safe indoor position is checked against the unchanged apartment world.
    for (const distance of [1.2, 1, .8, 1.4, .6]) {
      for (const offset of [0, -.12, .12, -.24, .24]) {
        const [x,z] = added.layout.point(offset,-distance), candidate = new THREE.Vector3(x,eyeY(),z);
        if (active.definition.info.rooms.some(r=>onLevel(r)&&pointInRoom(r,x,z)) && canStand(active.world,candidate,eyeHeight,bodyRadius)) { safe=candidate; break; }
      }
      if (safe) break;
    }
    if (!safe) { if (!commonArea) added.dispose(); return false; }
    if (!commonArea) {
      commonArea=added;scene.add(added.group);
      commonWorld={capsuleIntersect(body){const a=active.world.capsuleIntersect(body),b=added.world.capsuleIntersect(body);return b&&(!a||b.depth>a.depth)?b:a;}};
    }
    keys.clear();position.copy(safe);camera.position.copy(position);
    const [x,z]=added.layout.point(0,2);camera.lookAt(x,eyeY(),z);
    entrance.target=1;syncProjection();appearance.invalidateShadows();needsRender=true;updateRoom();
    return true;
  }
  const minimap = createMinimap();
  controls.addEventListener('change', () => { needsRender = true; });
  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault(); release();
    renderer.setAnimationLoop(null);
    showError(new Error('WebGL context lost. Reload to recover.'));
  });
  controls.pointerSpeed = 0.6;
  controls.minPolarAngle = 0.2;
  controls.maxPolarAngle = Math.PI - 0.2;
  // Touch walking: stick at bottom-left, drag elsewhere to look, tap or button for doors.
  const touch = new TouchWalkControls(camera, {
    surface: renderer.domElement, minPolarAngle: controls.minPolarAngle, maxPolarAngle: controls.maxPolarAngle,
    onTap: ({ x, y }) => interact(new THREE.Vector2(x, y)), onAction: () => interact(),
    // Touch has no P key: a button opens the product card of the furniture in view.
    onInfo: () => furnitureInfo?.openTarget(),
  });
  touch.addEventListener('change', () => { needsRender = true; });
  const walking = () => !furnitureInfo?.isOpen && (controls.isLocked || touch.isLocked);
  const release = () => { controls.unlock(); touch.unlock(); };
  // A touch (or a browser without Pointer Lock) walks with the on-screen controls; a mouse locks the pointer.
  const startWalking = () => {
    if (furnitureInfo?.isOpen) return;
    if (touch.preferred() || !renderer.domElement.requestPointerLock) return touch.lock();
    renderer.domElement.requestPointerLock({ unadjustedMovement: false })?.catch?.(() => {});
  };
  const onLock = () => {
    keys.clear(); document.body.classList.add('walking'); $('pause').hidden = false;
    if (studio) requestAnimationFrame(resizeViewport);
  };
  const onUnlock = () => {
    keys.clear();
    $('pause').hidden = true; $('interaction').hidden = true;
    // Keep the walking viewport stable while product information releases the cursor.
    if (furnitureInfo?.isOpen) return;
    document.body.classList.remove('walking');
    $('start').innerHTML = '이어서 둘러보기 <span>↗</span>';
    if (studio) requestAnimationFrame(resizeViewport);
  };
  for (const source of [controls, touch]) { source.addEventListener('lock', onLock); source.addEventListener('unlock', onUnlock); }
  furnitureInfo = createFurnitureInfo({
    viewport: $('viewport'), camera, getActive: () => active,
    eligible: () => ready && !busy && !surfaceEditor.editing && (!studio || studio.mode === 'tour'),
    walking, occluders: () => commonArea ? [commonArea.group] : [],
    pause: () => { keys.clear(); controls.enabled = false; release(); needsRender = true; },
    resume: () => { controls.enabled = true; onUnlock(); startWalking(); },
    paused: () => { controls.enabled = true; onUnlock(); },
    onHint: (shown) => touch.setInfo(shown ? '가구 정보 보기' : null),
  });
  furnitureHover = createFurnitureHover({
    viewport: $('viewport'), renderer, camera, getActive: () => active,
    eligible: () => ready && !busy && !surfaceEditor.editing && !furnitureInfo.isOpen && ['overview', 'edit'].includes(studio?.mode),
  });
  // Embedded browsers may refuse Pointer Lock: walk with drag-to-look and the on-screen stick instead.
  document.addEventListener('pointerlockerror', () => {
    if (furnitureInfo.isOpen) return;
    onUnlock();
    if (studio?.mode === 'tour' || !studio) touch.lock();
  });
  $('start').addEventListener('click', () => {
    if (!ready || busy) return;
    startWalking();
  });
  $('pause').addEventListener('click', release);
  document.addEventListener('keydown', (event) => {
    if (!walking() || busy) return;
    if (event.code === 'KeyE' && !event.repeat) { event.preventDefault(); interact(); return; }
    if (!movementKeys.has(event.code)) return;
    event.preventDefault(); keys.add(event.code);
  });
  document.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => { keys.clear(); controls.unlock(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { keys.clear(); controls.unlock(); } });

  const appearance = setupAppearance(renderer, scene, camera);
  appearance.setQuality(selected.quality); appearance.setLighting(selected.lighting);
  const finishes = new FinishLibrary(renderer);
  let materialDock = null;
  const surfaceEditor = createSurfaceMaterials({
    library: new SurfaceMaterialLibrary({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) }),
    invalidate: () => { needsRender = true; }, onChange: () => materialDock?.sync(),
  });
  let loadSequence=0,finishSequence=0,finishWork=Promise.resolve();
  function updateBakedLighting(mode = studio?.mode ?? 'tour') {
    if (!active) return;
    // Baked indirect light describes the original walls; a remodelled plan falls back to live lighting.
    const show = ['overview', 'edit', 'tour', 'interior'].includes(mode) && selected.lighting === 'day' && !active.interiorEdited;
    active.bakedLighting.setEnabled(show);
    if (show) void active.bakedLighting.ensure();
  }
  // A late texture download must finish before the next household's material restore.
  function applyFinish(model,preset){
    const work=finishWork.catch(()=>{}).then(()=>finishes.apply(model,preset));
    finishWork=work;return work;
  }
  for (const [key, value] of Object.entries(selected)) $(key).value = value;
  $('quality').addEventListener('change', (event) => {
    selected.quality = event.target.value; appearance.setQuality(selected.quality); needsRender = true; updateURL();
  });
  $('lighting').addEventListener('change', (event) => {
    selected.lighting = event.target.value; appearance.setLighting(selected.lighting); studio?.setLighting(selected.lighting); updateBakedLighting(); needsRender = true; updateURL();
  });
  $('finish').addEventListener('change', async (event) => {
    const requested = event.target.value,target=active,sequence=++finishSequence,loadAtStart=loadSequence;
    busy = true; keys.clear(); setEnabled();
    document.body.dataset.finishState = 'loading';
    $('status').textContent = '선택한 마감을 적용하는 중…';
    try {
      await applyFinish(target.model, requested);
      if(sequence!==finishSequence||loadAtStart!==loadSequence||active!==target)return;
      selected.finish = requested; needsRender = true; updateURL();
      $('status').textContent = '마감이 적용됐어요. 공간 치수는 그대로입니다.';
      document.body.dataset.finishState = 'ready';
    } catch (error) {
      console.error(error); $('finish').value = selected.finish;
      $('status').textContent = '재질을 불러오지 못해 이전 마감을 유지했어요. 다시 선택해 주세요.';
      document.body.dataset.finishState = 'error';
    } finally { busy = false; setEnabled(); }
  });

  const grid = new THREE.GridHelper(24, 24, 0x365447, 0x739078);
  grid.position.set(6, 0.027, 5); grid.material.transparent = true; grid.material.opacity = 0.65; grid.visible = false;
  scene.add(grid);
  $('grid').addEventListener('click', () => {
    grid.visible = !grid.visible; needsRender = true;
    $('grid').setAttribute('aria-pressed', String(grid.visible));
  });

  // Cache the registered models; a failed load never replaces the active world.
  const cache = new Map();
  let loadingStage = 'idle';
  function showLivingFurniture() {
    if (active?.key !== 'expanded') return;
    const next = new THREE.Vector3(6.35, eyeY(), 6.4);
    if (!canStand(walkingWorld(), next, eyeHeight, bodyRadius)) {
      toast('이 위치로 이동할 수 없어요. 시작 위치에서 거실로 걸어가 주세요.'); return;
    }
    keys.clear(); release();
    position.copy(next); camera.position.copy(next); camera.lookAt(9.05, eyeY(), 7.52);
    needsRender = true; updateRoom();
    const url = new URL(location.href); url.searchParams.set('view', 'living'); history.replaceState(history.state, '', url);
  }
  $('living-view').addEventListener('click', showLivingFurniture);
  async function prepareVariant(key) {
    const definition = VARIANTS[key];
    loadingStage = `fetch:${key}`;
    // 구조 평형은 모델 정보와 3D 파일 주소를 이때 불러온다. 미리 받아 둔 3D 파일이 있으면 그것을 쓴다.
    if (definition.load) await definition.load();
    reportLoadProgress(40);
    const loader = new GLTFLoader(), prefetched = await definition.takeBuffer?.()?.catch(() => null);
    const gltf = prefetched ? await loader.parseAsync(prefetched, THREE.LoaderUtils.extractUrlBase(definition.url)) : await loader.loadAsync(definition.url, byteProgress(40, 75));
    reportLoadProgress(75);
    definition.prepareModel?.(gltf, definition.info);
    // Regional units a theme can be applied to: walls and floors a theme can colour.
    if (definition.themeable) prepareThemeSurfaces(gltf.scene);
    loadingStage = `prepare:${key}`;
    const model = gltf.scene;
    model.userData.variant = key;
    let catalogFurniture = null;
    if (key === 'expanded') {
      loadingStage = 'furniture:expanded';
      const furniture = await new GLTFLoader().loadAsync(catalogFurnitureURL);
      catalogFurniture = furniture.scene;
      catalogFurniture.name = 'Catalog living furniture';
      // Exported world coordinates are already in glTF meters/Y-up.
      // Add before collision and picking preparation so furniture blocks walking.
      model.add(catalogFurniture);
    }
    model.updateMatrixWorld(true);
    let meshCount = 0;
    model.traverse((object) => {
      if (!object.isMesh) return;
      meshCount++;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      object.castShadow = !materials.some((m) => m.transmission > 0 || m.transparent);
      object.receiveShadow = true;
    });
    refineMaterials(model, renderer);
    const mirrors = createInteriorMirrors(model, definition.info);
    const staging = stagingAssets(model, definition.info);
    const doors = createDoors(model, definition.doors);
    const collides = (object) => {
      let owner = object;
      while (owner) {
        if (owner.userData.doorId || owner.userData.collisionDisabled || owner.userData.stagingId) return false;
        owner = owner.parent;
      }
      let source = object;
      while (source && !source.userData.object_id) source = source.parent;
      const info = definition.info.objects[source?.userData.object_id];
      if (['Lighting', 'Ceilings', 'Reference'].includes(info?.category)) return false;
      if (info?.category === 'Doors_Windows' && /rail|sill cap/.test(info.name)) {
        if (new THREE.Box3().setFromObject(object).max.y < 0.1) return false;
      }
      if (definition.unitType==='168C' && ['window_frame','wall'].includes(object.userData.component) && /frame-bottom|\/sill$/.test(info?.name||'') && new THREE.Box3().setFromObject(object).max.y<.15) return false;
      return true;
    };
    let staticTree = collisionTree(model, collides);
    // Batched sources stay pickable; interior overlays and hidden (demolished) parts do not.
    const pickMeshes = [];
    function collectPickMeshes() {
      pickMeshes.length = 0;
      model.traverse((object) => {
        if (!object.isMesh || object.userData.renderBatch) return;
        let parent = object;
        while (parent) { if ((!parent.visible && !parent.userData.renderBatched) || parent.userData.surfaceOverride) return; parent = parent.parent; }
        pickMeshes.push(object);
      });
    }
    collectPickMeshes();
    let batching = batchStaticMeshes(model);
    // 마감 모델(12/14)은 구조 모델로 구운 조명 지도와 맞지 않아(천장이 어둡고 벽에 얼룩) 실시간 조명만 쓴다.
    const bakedLighting = createBakedLighting(gltf, definition.bakedLighting === false ? null : lightingModelId(definition.unitType, definition.info.variant), {
      invalidate: () => { needsRender = true; },
      rebuild: () => {
        batching.restore(); guardBakedGeometry(model); batching = batchStaticMeshes(model); result.batching = batching;
        if (active?.model === model) { void surfaceEditor.refreshLighting(); studio?.refreshInterior(); }
      },
    });
    let architectureWorld = combinedWorld(staticTree, doors), collisionDirty = false;
    // The collision octree takes ~0.4 s to build, so remodelling only marks it
    // stale; it is rebuilt the first time walking or placement needs it.
    function refreshCollision() {
      if (!collisionDirty) return;
      collisionDirty = false;
      staticTree = collisionTree(model, collides);
      architectureWorld = combinedWorld(staticTree, doors.filter((d) => !d.disabled));
    }
    const world = { capsuleIntersect(body) {
      refreshCollision();
      const a=architectureWorld.capsuleIntersect(body), b=staging.capsuleIntersect(body);
      return b && (!a || b.depth>a.depth) ? b : a;
    } };
    const result = { key, model, doors, pickMeshes, definition, meshCount, catalogFurniture, staging, batching, bakedLighting, mirrors,
      world, doorById: new Map(doors.map((d) => [d.definition.id, d])), interiorEdited: false };
    // Interior structure edits mutate the model between an unbatched restore
    // and a fresh batch, then rebuild collision and picking from the result.
    result.rebuildStructure = (mutate) => {
      const t = [performance.now()];
      batching.restore(); t.push(performance.now());
      try { mutate(); }
      finally {
        t.push(performance.now());
        model.updateMatrixWorld(true); guardBakedGeometry(model);
        collisionDirty = true; t.push(performance.now());
        collectPickMeshes();
        batching = batchStaticMeshes(model); result.batching = batching; t.push(performance.now());
        result.lastRebuild = { restoreMs: t[1] - t[0], mutateMs: t[2] - t[1], batchMs: t[4] - t[3] };
        if (active === result) { appearance.invalidateShadows(); needsRender = true; }
      }
    };
    return result;
  }
  async function loadVariant(key) {
    furnitureInfo?.close();
    furnitureHover?.clear();
    const context=studio?.getSelection()??readSelection(location.href);
    if(context.locationId==='acro-river-park'&&context.unit){
      const unit=lookupUnit(context.building,context.floor,context.unit);
      if(!unit||!getUnitModelVariants(unit).length){
        if(!active)showError(new Error('선택한 호수의 실내 모델은 아직 준비되지 않았습니다.'),'unit');
        return;
      }
      key=variantForUnit(unit,key);
    }
    if(!Object.hasOwn(VARIANTS,key))return;
    const sequence = ++loadSequence;
    surfaceEditor.beginLoad();
    busy = true; keys.clear(); release(); setEnabled();
    document.body.dataset.loadState = 'loading';
    $('status').textContent = `${VARIANTS[key].label} 공간을 불러오는 중…`;
    try {
      if (!cache.has(key)) cache.set(key, prepareVariant(key).catch((error) => { cache.delete(key); throw error; }));
      const next = await cache.get(key);
      if (sequence !== loadSequence) return;
      loadingStage = `finish:${key}`;
      await applyFinish(next.model, fixedFinish(next.definition) ? 'original' : selected.finish);
      reportLoadProgress(90);
      loadingStage = `activate:${key}`;
      if (sequence !== loadSequence) return;
      for (const door of next.doors) { door.setProgress(0); door.target = 0; }
      const [sx,sz]=next.definition.info.spawn || [SPAWN.x,SPAWN.z];
      setFloor(0); const spawn = new THREE.Vector3(sx, eyeHeight, sz);
      if (!studio && !canStand(next.world, spawn, eyeHeight, bodyRadius)) throw new Error('Spawn intersects selected model');
      clearCommonArea();
      if (active) { active.bakedLighting.setEnabled(false); scene.remove(active.model); }
      active = next; selected.variant = key;
      if (fixedFinish(next.definition)) selected.finish = 'original';
      $('finish').value = selected.finish;
      scene.add(active.model); scene.userData.interiorMirrors=active.mirrors; appearance.setModel(active.definition.info); appearance.invalidateShadows();
      position.copy(spawn); camera.position.copy(position); camera.rotation.set(0, Math.PI, 0);
      if (params.get('view') === 'living' && key === 'expanded') showLivingFurniture();
      ready = true; needsRender = true;
      if (![...$('variant').options].some((option) => option.value === key)) populateVariantSelect($('variant'), VARIANTS[key].regional ?? null, { keep: key });
      $('variant').value = key;
      $('project-variant').textContent = variantTitle(VARIANTS[key]);
      renderAreaSummary($('viewer-area'), active.definition.unitType, { area: active.definition.area });
      $('start').innerHTML = '공간에 들어가기 <span>↗</span>';
      $('status').textContent = '';
      document.body.dataset.loadState = 'ready'; document.body.dataset.finishState = 'ready';
      loadingStage = 'idle'; updateRoom(); updateURL(); studio?.onVariant(); if(studio||params.get('studio')==='0')updateBakedLighting();
      prewarm?.request();
      return true;
    } catch (error) {
      if (sequence !== loadSequence) return;
      console.error(error);
      if (active) {
        surfaceEditor.activate(active, surfaceEditor.state().scope);
        $('variant').value = active.key;
        $('status').textContent = '선택한 평면을 불러오지 못해 이전 공간을 유지했어요. 다시 선택해 주세요.';
        document.body.dataset.loadState = 'ready';
      } else showError(error, loadingStage);
    } finally {
      if (sequence === loadSequence) { busy = false; setEnabled(); }
    }
  }
  $('variant').addEventListener('change', (event) => loadVariant(event.target.value));

  const raycaster = new THREE.Raycaster(); raycaster.far = 2.2;
  function pickDoor(pointer = new THREE.Vector2()) {
    if (!active || busy) return;
    scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(commonArea ? [...active.pickMeshes, ...commonArea.pickMeshes] : active.pickMeshes, false)[0];
    let object = hit?.object;
    while (object && !object.userData.doorId) object = object.parent;
    return active.doorById.get(object?.userData.doorId) ?? commonArea?.doorById.get(object?.userData.doorId);
  }
  function interact(pointer) { if (surfaceEditor.editing || furnitureInfo.isOpen) return; const door = pickDoor(pointer); if (door) { door.toggle(); updateInteraction(); } }
  function updateInteraction() {
    const door = walking() && pickDoor();
    const label = door && `${door.definition.name} ${door.target >= 0.5 ? '닫기' : '열기'}`;
    $('interaction').hidden = !door;
    if (door) $('interaction').textContent = `E / 클릭 ${label}`;
    touch.setAction(label);
  }
  renderer.domElement.addEventListener('pointerdown', (event) => {
    if (!ready || busy || surfaceEditor.editing || event.button !== 0) return;
    if (studio && studio.mode !== 'tour') return;
    const rect = renderer.domElement.getBoundingClientRect();
    interact(controls.isLocked ? undefined : new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1));
  });
  $('eye').addEventListener('input', (event) => {
    const proposed = Number(event.target.value);
    if (!canStand(walkingWorld(), position.clone().setY(floorY + proposed), proposed, bodyRadius)) { event.target.value = String(eyeHeight); toast('머리 위 장애물 때문에 더 높일 수 없어요.'); return; }
    eyeHeight = proposed; position.y = eyeY();if(!studio||studio.mode==='tour')camera.position.copy(position); needsRender = true;
    $('eye-value').textContent = $('hud-eye').textContent = `${eyeHeight.toFixed(2)} m`;
    syncProjection();
  });
  $('fov').addEventListener('input', (event) => {
    horizontalFov=Number(event.target.value);syncProjection();
  });
  $('body-width').addEventListener('input',event=>{
    const proposed=Number(event.target.value)/200;
    if(!canStand(walkingWorld(),position,eyeHeight,proposed)){event.target.value=bodyRadius*200;toast('현재 위치에서는 이 몸체 폭이 주변 물체와 겹쳐요. 넓은 곳에서 바꿔 주세요.');return;}
    bodyRadius=proposed;$('body-width-value').textContent=`${Math.round(bodyRadius*200)} cm`;syncProjection();
  });
  function syncProjection(){
    const calibrated=$('projection-mode').value==='screen';$('screen-calibration').hidden=!calibrated;
    $('fov').disabled=calibrated||!ready||busy;
    let h=horizontalFov;
    if(calibrated){
      const width=Number($('display-width').value),distance=Number($('view-distance').value);
      if(width<10||width>200||distance<20||distance>200){$('perception-metrics').textContent='모니터 너비 10–200cm, 시청 거리 20–200cm 범위로 입력해 주세요.';return;}
      h=screenHorizontalFov(width,distance,$('viewport').getBoundingClientRect().width/window.screen.width);
    }
    const v=verticalFromHorizontal(h,camera.aspect);
    camera.fov=!studio||studio.mode==='tour'?v:60;camera.updateProjectionMatrix();
    $('fov').value=h;$('fov-value').textContent=`${h.toFixed(1)}°`;
    $('perception-metrics').textContent=`보행 시 가로 ${h.toFixed(1)}° / 세로 ${v.toFixed(1)}° 몸체 폭 ${Math.round(bodyRadius*200)}cm 머리 위 ${(eyeHeight+.12).toFixed(2)}m`;
    needsRender=true;
  }
  for(const id of ['projection-mode','display-width','view-distance'])$(id).addEventListener('input',syncProjection);
  $('reset').addEventListener('click', () => {
    keys.clear(); const [sx,sz]=active.definition.info.spawn || [SPAWN.x,SPAWN.z]; setFloor(0); position.set(sx, eyeY(), sz); camera.position.copy(position);
    camera.rotation.set(0, Math.PI, 0); needsRender = true;
  });
  function resizeViewport() {
    const rect=$('viewport').getBoundingClientRect();
    camera.aspect = rect.width / rect.height;syncProjection();
    appearance.resize(); needsRender = true;
  }
  window.addEventListener('resize', resizeViewport);
  new ResizeObserver(resizeViewport).observe($('viewport'));
  function enterRoom(room, { capture = true, pose } = {}) {
    const previousFloor = floorY; setFloor(room.floor_y ?? 0);
    const previous = pose && new THREE.Vector3().fromArray(pose.position).setY(eyeY());
    if (previous && canStand(walkingWorld(), previous, eyeHeight, bodyRadius)) {
      position.copy(previous);camera.position.copy(previous);camera.quaternion.fromArray(pose.rotation);
    } else {
      const [x1,z1,x2,z2]=room.bounds_m;
      const cx=(x1+x2)/2,cz=(z1+z2)/2,candidates=[];
      const margin=bodyRadius+.08;
      for(let z=z1+margin;z<z2-margin;z+=.12)for(let x=x1+margin;x<x2-margin;x+=.12)candidates.push(new THREE.Vector3(x,eyeY(),z));
      candidates.sort((a,b)=>Math.hypot(a.x-cx,a.z-cz)-Math.hypot(b.x-cx,b.z-cz));
      // 데이터가 정해 둔 시작점(walk_start_m)이 있고 설 수 있으면 먼저 쓴다. 가운데가 소파 위인 거실처럼
      // 가운데에서 가까운 자리가 가구 뒤가 되는 경우를 피한다(12/6, 168C 구역).
      const start=Array.isArray(room.walk_start_m)?new THREE.Vector3(room.walk_start_m[0],eyeY(),room.walk_start_m[1]):null;
      if(start)candidates.unshift(start);
      const next=candidates.find(p=>pointInRoom(room,p.x,p.z)&&canStand(walkingWorld(),p,eyeHeight,bodyRadius));if(!next){setFloor(previousFloor);return false;}
      position.copy(next);camera.position.copy(next);
      let [tx,tz]=room.viewTarget ?? [cx,cz+.8];
      // Prefer a view across the room when its target is on the standing point.
      if(Math.hypot(tx-next.x,tz-next.z)<.6){tx=x2-.35;tz=z2-.35;}
      camera.lookAt(tx,eyeY(),tz);
    }
    keys.clear();syncProjection();needsRender=true;updateRoom();
    if (capture) startWalking();
    return true;
  }
  // Furniture can change while walking (concept themes): step out of anything that now
  // overlaps the body, preferring a spot in the same room so walls are never crossed.
  function settle() {
    if (!active || canStand(walkingWorld(), position, eyeHeight, bodyRadius)) return true;
    const here = roomAt(active.definition.info.rooms.filter(onLevel),position.x,position.z);
    const inRoom = (p) => !here || pointInRoom(here,p.x,p.z);
    for (const sameRoom of [true, false]) for (let r = 0.1; r <= 2.4; r += 0.1) for (let a = 0; a < 16; a++) {
      const p = new THREE.Vector3(position.x + Math.cos(a * Math.PI / 8) * r, eyeY(), position.z + Math.sin(a * Math.PI / 8) * r);
      if ((sameRoom && !inRoom(p)) || !canStand(walkingWorld(), p, eyeHeight, bodyRadius)) continue;
      position.copy(p); camera.position.copy(p); needsRender = true; updateRoom();
      return true;
    }
    return false;
  }
  // Stand at a chosen viewpoint (e.g. a corner that shows the furniture); false if the body does not fit.
  // `drop` lowers the look target below eye level (0 looks level, as an interior photo would).
  function standAt(x, z, targetX, targetZ, drop = 0.5) {
    const next = new THREE.Vector3(x, eyeY(), z);
    if (!active || !canStand(walkingWorld(), next, eyeHeight, bodyRadius)) return false;
    keys.clear(); position.copy(next); camera.position.copy(next); camera.lookAt(targetX, eyeY() - drop, targetZ);
    needsRender = true; updateRoom();
    return true;
  }
  function updateRoom() {
    if (!active) return;
    const room = roomAt(navigationPlaces(active.definition.info).filter(onLevel),position.x,position.z);
    $('room').textContent = commonArea?.contains(position.x,position.z) ? '예시 공용부 실제 동과 층 배치 아님' : room?.name_ko ?? '복도 주방 연결 공간';
  }
  let serviceVisible=true;
  window.addEventListener('message',event=>{if(parent===window||event.source!==parent||event.origin!==new URL(document.referrer||location.href).origin||event.data?.type!=='cortex:visibility')return;serviceVisible=event.data.visible===true;document.body.dataset.serviceVisible=String(serviceVisible);if(!serviceVisible){keys.clear();release();}else{resizeViewport();needsRender=true;}});
  let previous = performance.now(), lastHUD = 0, knownPrograms = 0;
  renderer.setAnimationLoop((now) => {
    const elapsed = Math.max((now - previous) / 1000, 0), dt = Math.min(elapsed, 0.05); previous = now;
    if (document.hidden || !serviceVisible) return;
    if (walking() && ready && !busy) {
      // The touch stick adds analog input (0 when idle); movementVector caps the sum at walking speed.
      const forward = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown')) + touch.forward;
      const right = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft')) + touch.right;
      if (forward || right) {
        moveWithCollisions(walkingWorld(), position, movementVector(forward, right, camera.rotation.y, dt), eyeHeight, bodyRadius);
        camera.position.copy(position); needsRender = true;
      }
    }
    const movingDoors = active && !busy ? walkingDoors().filter(d => Math.abs(d.target-d.progress)>1e-6) : [];
    const body = movingDoors.length ? bodyAt(position, eyeHeight, bodyRadius) : null;
    for (const door of movingDoors) {
      const result = door.update(Math.min(elapsed, 0.25), body);
      if (result.changed) { appearance.invalidateShadows(); needsRender = true; }
      if (result.blocked) toast('문이 몸에 닿아 멈췄어요. 조금 물러나 다시 여닫아 주세요.');
    }
    minimap.update({active,position,level:floorY,yaw:camera.rotation.y,horizontalFov:horizontalFromVertical(camera.fov,camera.aspect),
      // 둘러보기 only: a page opened from the menu (집들이, 가구 처리) covers the studio without leaving tour mode.
      visible:ready&&!busy&&!studioPageOpen()&&!commonArea?.contains(position.x,position.z)&&(studio?studio.mode==='tour':walking())});
    if (now-lastHUD >= 100) { if (walking()) { updateRoom(); updateInteraction(); } furnitureInfo.update(); lastHUD=now; }
    if (furnitureInfo.isOpen) furnitureInfo.update();
    furnitureHover.update();
    if(active){
      const currentMode=studio?.mode??'tour';appearance.setMode(studio?.appearanceMode??currentMode);
      if(needsRender)appearance.updateFocus(camera.position);
      // The path tracer runs only for the interior inside view; it falls back to raster on any change.
      const traced=qualityReview?.renderFrame({dirty:needsRender,activeMode:studio?.qualityMode??'off',busy,editing:surfaceEditor.editing,dt})??false;
      if(needsRender&&!traced){active.bakedLighting.sync();appearance.render(dt);}needsRender=false;
      // A frame that compiled a shader drew something new (a finish, a piece): warm up its other views too.
      if(renderer.info.programs.length!==knownPrograms){knownPrograms=renderer.info.programs.length;prewarm?.request();}
    }
  });
  if (import.meta.env.DEV && params.has('test')) {
    window.__walkthrough = {
      getState: () => ({ position: position.toArray(), eyeHeight, floorY, fov: camera.fov,horizontalFov:horizontalFromVertical(camera.fov,camera.aspect),bodyRadius,headTop:eyeHeight+.12,pitch:camera.rotation.x,
        scale: active?.model.scale.toArray(), meshCount: active?.meshCount, locked: controls.isLocked,
        touchWalking: touch.isLocked, touchInput: [touch.forward, touch.right], yaw: camera.rotation.y,
        furnitureInfo: furnitureInfo.inspect(), furnitureTarget: furnitureInfo.target(),
        furnitureHover: furnitureHover.inspect(),
        standing: active ? canStand(walkingWorld(), position, eyeHeight, bodyRadius) : false,
        bakedLighting:active?.bakedLighting.inspect(), mirrors:active?.mirrors.inspect(), loadingStage, variant: active?.key, finish: active?.model.userData.finish, lighting: appearance.lighting,
        quality: appearance.quality, resolution: appearance.resolution,
        renderStats: appearance.stats, interiorLighting:appearance.interiorLighting, batching: active && {sourceMeshes:active.batching.sourceMeshes,drawMeshes:active.batching.drawMeshes,savedDraws:active.batching.savedDraws},
        doors: walkingDoors().map((d) => d.getState()), commonArea:commonArea?.inspect()??null, triangles: renderer.info.render.triangles,
        visibleVariants: scene.children.filter((o) => o.userData.variant).length, prewarm: prewarm?.inspect() ?? null }),
      // Resolves once the shader and texture warm-up has nothing left to do.
      whenWarm: () => prewarm?.whenWarm(),
      inspectInterior: () => {
        const materials=new Set(),textures=new Set(),handles=[];
        active.model.traverse(o=>{
          if(!o.isMesh)return;
          for(const m of Array.isArray(o.material)?o.material:[o.material]){
            materials.add(m.name);if(m.map)textures.add(m.map.uuid);
          }
          if(o.userData.component==='door_accessory')handles.push({id:o.userData.object_id,door:o.userData.doorId,hinge:o.parent.name});
        });
        return {finishRevision:active.definition.info.finishRevision,fixtures:active.definition.info.fixtures.length,
          materials:[...materials],textures:textures.size,handles};
      },
      // Colour and texture of the model's own surfaces by structural part (wall, ceiling, floor, ...):
      // what a theme's wall tint and floor finish changed. Batched render copies share these materials.
      inspectSurfaces: () => {
        const parts = {};
        active.model.traverse((o) => {
          if (!o.isMesh || o.userData.renderBatch || !o.userData.component || Array.isArray(o.material)) return;
          const key = o.userData.component === 'floor' ? `floor:${o.userData.room_id ?? o.userData.object_id}` : o.userData.component;
          parts[key] ??= { material: o.material.name, color: `#${o.material.color.getHexString()}`, textured: Boolean(o.material.map) };
        });
        return parts;
      },
      inspectFurniture: () => {
        const items = [];
        active?.model?.traverse((object) => {
          if (!object.userData.asset_id) return;
          const bounds = new THREE.Box3().setFromObject(object);
          items.push({ asset_id: object.userData.asset_id, basis: object.userData.dimension_basis,
            sizeWorld: bounds.getSize(new THREE.Vector3()).toArray(),
            min: bounds.min.toArray(), max: bounds.max.toArray(), scale: object.scale.toArray() });
        });
        return items;
      },
      inspectStagedFurniture: () => active.staging.items.filter(item => !item.deleted).map(item => {
        const bounds = new THREE.Box3().setFromObject(item.group);
        const rect = renderer.domElement.getBoundingClientRect(), center = bounds.getCenter(new THREE.Vector3());
        const screenPoints = [center, new THREE.Vector3(center.x, bounds.max.y, center.z),
          ...[.25,.75].flatMap(x => [.25,.75].map(z => new THREE.Vector3(
            THREE.MathUtils.lerp(bounds.min.x,bounds.max.x,x), bounds.max.y, THREE.MathUtils.lerp(bounds.min.z,bounds.max.z,z))))
        ].map(point => { const p=point.clone().project(camera);return {x:rect.left+(p.x+1)*rect.width/2,y:rect.top+(1-p.y)*rect.height/2}; });
        return { id: item.id, kind: item.kind, min: bounds.min.toArray(), max: bounds.max.toArray(), screenPoints };
      }),
      textureInfo: () => {
        const found = new Map();
        active.model.traverse((object) => {
          if (!object.isMesh) return;
          for (const m of Array.isArray(object.material) ? object.material : [object.material]) {
            if (m.map?.name.startsWith('generated-')) found.set(m.map.name, { name: m.map.name, width: m.map.image.width, height: m.map.image.height });
          }
        });
        return [...found.values()];
      },
      inspectRoom: (id) => {
        const info = active.definition.info;
        const room = info.rooms.find((item) => item.id === id);
        const [objectId] = Object.entries(info.objects).find(([, o]) => o.name === room.floor_object);
        let object; active.model.traverse((item) => { if (item.userData.object_id === objectId) object = item; });
        return new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3()).toArray();
      },
      move: (dx, dz) => { moveWithCollisions(walkingWorld(), position, new THREE.Vector3(dx, 0, dz), eyeHeight, bodyRadius); camera.position.copy(position); needsRender = true; },
      look: (yaw, pitch = 0) => { camera.rotation.set(pitch, yaw, 0); needsRender = true; },
      place: (x, z, targetX, targetZ, targetY = 1.1) => {
        const next = new THREE.Vector3(x, eyeY(), z);
        if (!canStand(walkingWorld(), next, eyeHeight, bodyRadius)) throw new Error('Test position intersects geometry');
        position.copy(next); camera.position.copy(next); camera.lookAt(targetX, targetY, targetZ); needsRender = true;
      },
      pickDoor: () => pickDoor()?.definition.id, interact: () => interact(),
      // Render now and summarise the frame (works while the page is not painted).
      sampleFrame: (size = 48) => {
        appearance.render(0);
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
        const context = canvas.getContext('2d'); context.drawImage(renderer.domElement, 0, 0, size, size);
        const data = context.getImageData(0, 0, size, size).data; let sum = 0, square = 0;
        for (let i = 0; i < data.length; i += 4) { const v = (data[i] + data[i + 1] + data[i + 2]) / 3; sum += v; square += v * v; }
        const n = data.length / 4; return { mean: sum / n, std: Math.sqrt(square / n - (sum / n) ** 2), image: canvas.toDataURL('image/png') };
      },
      commonPoint:(t,s)=>commonArea?.layout.point(t,s),
    };
  }
  await loadVariant(selected.variant);
  // 집들이 가구(43개 파일, 약 457MB)는 여기서 받지 않는다(12/6). 집들이를 적용할 때 그 집들이 가구만,
  // 인테리어 가구 목록을 열 때 전체를, 저장된 배치를 되살릴 때 거기 쓰인 가구만 받는다(concepts/tour-furniture.js).
  // Studio is the default for every entry URL; the legacy viewer is opt-in.
  if (params.get('studio') !== '0' && active) {
    qualityReview=createQualityReview({renderer,camera,getActive:()=>active,getLights:()=>appearance.pathtraceLights,getLighting:()=>selected.lighting,rasterize:dt=>appearance.render(dt),invalidate:()=>{needsRender=true;}});
    const interiorHooks={
      realistic:qualityReview,
      onStructureChange:()=>{active.interiorEdited=Boolean(studio?.interiorEdited);updateBakedLighting();qualityReview.invalidateScene();appearance.invalidateShadows();needsRender=true;},
      // Raster snapshot for the quote (drawn in the same task, so no preserveDrawingBuffer is needed).
      snapshotImage:()=>{
        appearance.render(0);const source=renderer.domElement,width=Math.min(1280,source.width),height=Math.round(source.height*width/source.width);
        const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;canvas.getContext('2d').drawImage(source,0,0,width,height);
        needsRender=true;return canvas.toDataURL('image/jpeg',.86);
      },
    };
    studio=createStudio({scene,camera,renderer,surfaceEditor,interiorHooks,initialMode:params.get('entry'),lighting:selected.lighting,getActive:()=>active,loadVariant,resize:resizeViewport,
      // A change that moves shadows (a home, a 집들이, furniture, a mode) also asks for a shader warm-up.
      invalidate:(shadows=false)=>{if(shadows){appearance.invalidateShadows();prewarm?.request();}needsRender=true;},enterRoom,unlock:()=>{keys.clear();release();},
      settle,standAt,openCommonArea,closeCommonArea:clearCommonArea,onModeChange:mode=>{furnitureHover.clear();if(mode!=='tour'){furnitureInfo.close();clearCommonArea();}updateBakedLighting(mode);requestAnimationFrame(syncControlsGuide);},resume:()=>{if(ready&&!busy&&!walking())startWalking();}});
    // iPad (2026-12-13): compile shaders and upload textures for the views the user can open next
    // while the page is idle, so a first walk or orbit after a 집들이 does not stall.
    prewarm=createPrewarm({renderer,scene,camera,views:()=>studio.prewarmViews().map(view=>({id:view.id,roots:view.roots,enter:fn=>view.enter(()=>appearance.compileWith(view.appearance,fn))}))});
    prewarm.request();
    // Finishes are edited in the interior mode (procedural PBR library); the
    // former image-based dock depended on texture files that are not shipped.
    if(import.meta.env.DEV&&params.has('test'))window.__surfaceMaterials={editor:surfaceEditor,camera,renderer,getActive:()=>active};
    if(import.meta.env.DEV&&params.has('test')){window.__studio=studio;window.__interior=studio.interior;window.__qualityReview=qualityReview;}
  }
}
// 12/13: 3D가 보이는 화면(전체 보기, 단지 3D)이 처음 열리면 오른쪽 아래(Cortex AI 버튼 위)에 조작 방법을 3초 띄운다.
// 12/14: 홈(단지 첫 화면, #location-hero)도 studioMode가 complex라서 홈에 안내가 떴다. 홈, 집들이, 가구 처리 화면이
// 덮고 있으면 띄우지 않고, 그 화면으로 나가면 떠 있던 안내를 닫는다. 홈에서 3D로 처음 들어갈 때 한 번 띄운다.
let controlsGuide = null, controlsGuideShown = false, entryRevealed = false;
function syncControlsGuide() {
  const covered = document.getElementById('location-hero')?.hidden === false || document.body.dataset.tours || document.body.dataset.furnitureProcessing;
  if (covered) { controlsGuide?.close(); controlsGuide = null; return; }
  if (!entryRevealed || controlsGuideShown || !['overview', 'complex'].includes(document.body.dataset.studioMode)) return;
  controlsGuideShown = true; controlsGuide = showControlsGuide({ bottom: '76px' });
}
boot().then(() => {
  if (!active) { failEntry(); return; }
  // Deep links settle in a microtask before revealing the completed initial view.
  requestAnimationFrame(() => {
    completeEntry();reportLoadProgress(100);
    entryRevealed = true; syncControlsGuide();
  });
}).catch(error => { showError(error); failEntry(); });
