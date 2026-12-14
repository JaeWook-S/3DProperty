// 12/14 데모: 미리 처리해 둔 가구 사진을 '가구 처리'에 등록하면, 서버 대신 그 사진을 실제로 처리한 결과
// (assets/demo/furniture/<id>/의 asset.json과 model.glb, 팀원이 GPU 서버에서 만든 것)로 같은 단계를 보여 준다.
// 다른 사진은 지금처럼 서버로 보낸다. 작업 목록과 완성 알림은 서버 작업과 같은 형식이라 화면 코드는 그대로 쓴다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { registerGeneratedModelUrl } from './generated-furniture.js';

const manifests = import.meta.glob('../../assets/demo/furniture/*/manifest.json', { eager: true, import: 'default' });
const files = import.meta.glob('../../assets/demo/furniture/*/*.{png,jpg,jpeg,webp,avif,glb}', { eager: true, query: '?url', import: 'default' });

export const FURNITURE_SAMPLES = Object.entries(manifests).map(([path, manifest]) => {
  const dir = path.slice(0, path.lastIndexOf('/') + 1);
  return { ...manifest, photoUrl: files[dir + manifest.photo], modelUrl: files[dir + manifest.model] };
}).filter((sample) => sample.photoUrl && sample.modelUrl && sample.asset);

// 서버 단계 이름(furniture-registration.js STAGE_GROUPS)과 시작 시각(ms).
// 치수를 사진에서 잰 결과는 measure, 제품 규격이나 입력한 치수로 만든 결과는 서버처럼 치수 단계 없이
// dimensions_text로 보여 준다(재욱 12/14 예시는 제품 규격 치수라 dimensions_text).
const TIMELINES = {
  measure: [['preprocessing', 0], ['sam3', 2500], ['moge3_postprocessing', 8000], ['supermat', 12000],
    ['material_prompt', 19000], ['code_generation', 22000], ['blender_export', 34000], ['completed', 38000]],
  dimensions_text: [['preprocessing', 0], ['supermat', 2000], ['material_prompt', 9000], ['code_generation', 12000],
    ['blender_export', 24000], ['completed', 28000]],
};
const modeOf = (asset) => (['catalog', 'manual'].includes(asset.dimension_basis) ? 'dimensions_text' : 'measure');

async function sha256(file) {
  if (!globalThis.crypto?.subtle) return null;
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function matchFurniture(file, samples = FURNITURE_SAMPLES) {
  if (!samples.length) return null;
  const digest = await sha256(file);
  return samples.find((sample) => sample.uploads.some((upload) => (digest ? upload.sha256 === digest : upload.bytes === file.size))) ?? null;
}

const hex32 = () => [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, '0')).join('');

/** 예시 결과 하나를 새 작업 ID의 생성 가구로 만든다. 3D 파일은 레포의 예시 GLB를 쓴다.
 * 페이지를 새로 연 뒤(우리 집에 놓기가 바깥 창을 옮길 때) demo_sample로 같은 가구를 다시 만든다. */
export function createFurnitureDemoAsset(sampleId, { id = hex32(), filename, samples = FURNITURE_SAMPLES } = {}) {
  const sample = samples.find((item) => item.id === sampleId);
  if (!sample) return null;
  const assetId = `${id}-000`;
  const asset = { ...sample.asset, asset_id: assetId, object_index: 0, demo_sample: sample.id,
    ...(filename ? { source_filename: filename } : {}),
    model_uri: `/api/furniture/assets/${assetId}/model.glb`, manifest_uri: `/api/furniture/assets/${assetId}/asset.json` };
  registerGeneratedModelUrl(assetId, sample.modelUrl);
  return asset;
}

export function createFurnitureDemoJobs({ now = () => Date.now(), samples = FURNITURE_SAMPLES } = {}) {
  const runs = new Map();
  function view(run) {
    const elapsed = now() - run.started;
    const stage = [...TIMELINES[run.mode]].reverse().find(([, at]) => elapsed >= at)[0];
    const done = stage === 'completed';
    const job = { job_id: run.id, status: done ? 'completed' : 'running', stage, mode: run.mode,
      filename: run.filename, image_url: run.imageUrl, created_at: new Date(run.started).toISOString() };
    if (done) job.result = { generation: { status: 'completed', assets: [run.asset] } };
    // 처리 중 카드의 시각화(createFurnitureBuildVisual)가 쓰는 값. 서버 작업에는 없다.
    job.demo = { started: run.started, mode: run.mode, modelUrl: run.modelUrl, photoUrl: run.imageUrl };
    return job;
  }
  return {
    enabled: samples.length > 0,
    /** 미리 처리한 사진이면 작업을 시작하고 서버 응답과 같은 모양의 작업을 돌려준다. 아니면 null. */
    async submit(file) {
      const sample = await matchFurniture(file, samples);
      if (!sample) return null;
      // 같은 탭에서 다시 시연해도 완성 알림이 다시 뜨도록 실행마다 새 작업 ID를 쓴다(완성 알림은 asset_id당 한 번).
      const id = hex32();
      const asset = createFurnitureDemoAsset(sample.id, { id, filename: file.name, samples });
      const run = { id, started: now(), filename: file.name, imageUrl: sample.photoUrl, modelUrl: sample.modelUrl, asset, mode: modeOf(sample.asset) };
      runs.set(id, run);
      return view(run);
    },
    /** 처리 중인 작업만 목록에 둔다. 서버처럼 완성된 작업은 목록에서 빠지고 get으로 결과를 읽는다. */
    list() { return [...runs.values()].map(view).filter((job) => job.status !== 'completed'); },
    get(id) { const run = runs.get(id); return run ? view(run) : null; },
    get active() { return this.list().length > 0; },
  };
}

// 처리 중 카드의 시각화(12/14). 단계 시각은 위 TIMELINES와 같다.
// 재질 추정: 사진 위로 스캔 선이 지나가고, 결과 GLB에 실제로 들어간 재질 이름이 하나씩 나타난다.
// 코드 생성: 결과 모델의 뼈대(와이어)가 바닥부터 그려진다. 내보내기: 재질을 입은 면이 바닥부터 차오른다.
const cleanMaterial = (name) => String(name || '').split('|')[0].replace(/[_.-]+/g, ' ').replace(/\b(PBR|GLB|assumed|mat|material|\d+)\b/gi, ' ').replace(/\s+/g, ' ').trim();
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const CAPTIONS = { material: '사진에서 재질을 읽고 있어요', code: '모양을 만드는 코드를 쓰고 있어요', export: '재질을 입혀 3D 파일로 내보내고 있어요' };

export function createFurnitureBuildVisual({ started, mode, modelUrl, photoUrl }, { now = () => Date.now() } = {}) {
  const at = Object.fromEntries(TIMELINES[mode] ?? TIMELINES.measure);
  const materialAt = at.supermat ?? 0, codeAt = at.code_generation, exportAt = at.blender_export, doneAt = at.completed;
  const element = document.createElement('div');
  element.className = 'fp-visual';
  element.setAttribute('aria-hidden', 'true');
  element.innerHTML = '<div class="fpv-photo"><img alt=""><span class="fpv-scan"></span></div><ul class="fpv-materials"></ul><div class="fpv-3d"></div><p class="fpv-caption"></p>';
  element.querySelector('img').src = photoUrl;
  const chips = element.querySelector('.fpv-materials'), scan = element.querySelector('.fpv-scan'), caption = element.querySelector('.fpv-caption'), host = element.querySelector('.fpv-3d');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.localClippingEnabled = true;
  host.append(renderer.domElement);
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const sun = new THREE.DirectionalLight('#ffffff', 1.2);
  sun.position.set(2, 4, 3);
  scene.add(sun, new THREE.HemisphereLight('#ffffff', '#d9d4ca', 0.6));
  const camera = new THREE.PerspectiveCamera(30, 2, 0.01, 100);
  const turntable = new THREE.Group();
  scene.add(turntable);
  const solidCut = new THREE.Plane(new THREE.Vector3(0, -1, 0), -10), wireCut = new THREE.Plane(new THREE.Vector3(0, -1, 0), -10);
  // 뼈대는 삼각형 전부가 아니라 모서리(25도 이상 꺾인 곳)만 그린다. 면이 많은 소파도 덩어리로 뭉치지 않게.
  const wireMaterial = new THREE.LineBasicMaterial({ color: '#2f6bf0', transparent: true, opacity: 0.85, clippingPlanes: [wireCut] });
  // 둥근 가구는 꺾인 모서리가 적어 선만으로는 흩어지므로, 옅은 파란 실루엣을 같이 세운다.
  const ghost = new THREE.MeshBasicMaterial({ color: '#3d7bfd', transparent: true, opacity: 0.16, depthWrite: false, clippingPlanes: [wireCut] });
  let bounds = null, names = [], frame = 0, last = 0, disposed = false;
  new GLTFLoader().load(modelUrl, (gltf) => {
    if (disposed) return;
    names = [...new Set((gltf.parser.json.materials ?? []).map((m) => cleanMaterial(m.name)).filter(Boolean))].slice(0, 4);
    const solid = gltf.scene;
    solid.traverse((node) => { if (node.isMesh) for (const material of [node.material].flat()) Object.assign(material, { clippingPlanes: [solidCut], needsUpdate: true }); });
    const box = new THREE.Box3().setFromObject(solid), center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    solid.position.sub(new THREE.Vector3(center.x, box.min.y, center.z));
    const wire = solid.clone(true);
    const meshes = [];
    wire.traverse((node) => { if (node.isMesh) meshes.push(node); });
    for (const mesh of meshes) { mesh.material = ghost; mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 25), wireMaterial)); }
    turntable.add(solid, wire);
    bounds = { height: size.y };
    const radius = Math.max(size.x, size.y, size.z);
    camera.position.set(radius * 1.35, radius * 0.95, radius * 2.0);
    camera.lookAt(0, size.y * 0.45, 0);
  });
  function resize() {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  function loop(time) {
    frame = requestAnimationFrame(loop);
    const elapsed = now() - started, dt = Math.min(0.1, Math.max(0, (time - last) / 1000 || 0));
    last = time;
    const phase = elapsed < codeAt ? 'material' : elapsed < exportAt ? 'code' : 'export';
    if (element.dataset.phase !== phase) { element.dataset.phase = phase; caption.textContent = CAPTIONS[phase]; }
    const shown = phase === 'material' ? Math.max(0, Math.floor((elapsed - materialAt) / 1600) + 1) : names.length;
    // 목록이 1.5초마다 다시 그려지며 이 요소를 옮겨 붙이므로 CSS 애니메이션 대신 여기서 움직인다(옮기면 CSS 애니메이션은 처음부터 다시 시작).
    if (phase === 'material') scan.style.top = `${6 + 88 * (0.5 - 0.5 * Math.cos((elapsed / 2400) * Math.PI))}%`;
    if (chips.children.length < Math.min(shown, names.length)) chips.append(Object.assign(document.createElement('li'), { textContent: names[chips.children.length] }));
    if (!bounds || phase === 'material' || !element.isConnected) return;
    const h = bounds.height + 0.01;
    if (phase === 'code') { wireCut.constant = h * easeInOut(clamp01((elapsed - codeAt) / (exportAt - codeAt))); solidCut.constant = -0.01; wireMaterial.opacity = 0.85; ghost.opacity = 0.16; }
    else { const t = easeInOut(clamp01((elapsed - exportAt) / (doneAt - exportAt))); wireCut.constant = h; solidCut.constant = h * t; wireMaterial.opacity = 0.85 * (1 - t); ghost.opacity = 0.16 * (1 - t); }
    turntable.rotation.y += dt * 0.6;
    renderer.render(scene, camera);
  }
  frame = requestAnimationFrame(loop);
  return {
    element,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      pmrem.dispose();
      scene.traverse((node) => { node.geometry?.dispose?.(); for (const material of [node.material].flat().filter(Boolean)) material.dispose(); });
      wireMaterial.dispose();
      ghost.dispose();
      renderer.dispose();
      element.remove();
    },
  };
}
