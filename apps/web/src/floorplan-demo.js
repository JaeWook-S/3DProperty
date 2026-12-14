// 12/14 데모: '새로운 집 찾기' 왼쪽 사이드바의 '도면으로 3D 만들기'.
// 미리 처리해 둔 도면 파일을 올리면 처리 단계를 차례로 보여 주고, 그 도면을 실제로 처리한 결과
// (검사 그림, 3D 모델)를 연다. 결과 파일은 floorplan-runs의 실행 산출물을 그대로 복사한 것이다
// (assets/demo/floorplans/<id>/manifest.json의 source). 준비되지 않은 도면은 처리할 수 없다고 알린다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import './floorplan-demo.css';

const manifests = import.meta.glob('../../../assets/demo/floorplans/*/manifest.json', { eager: true, import: 'default' });
const files = import.meta.glob('../../../assets/demo/floorplans/*/*.{png,jpg,glb}', { eager: true, query: '?url', import: 'default' });

export const FLOORPLAN_SAMPLES = Object.entries(manifests).map(([path, manifest]) => {
  const dir = path.slice(0, path.lastIndexOf('/') + 1);
  const url = (name) => files[dir + name];
  return { ...manifest, checkUrls: manifest.checks.map(url), overviewUrl: url(manifest.overview), modelUrl: url(manifest.model) };
});

const STEPS = [
  { id: 'read', label: '도면 읽기', detail: '치수선과 축척을 읽고 있어요.', ms: 2600 },
  { id: 'draft', label: '벽과 문 찾기', detail: '벽, 문, 창의 위치를 찾아 초안을 만들고 있어요.', ms: 4200 },
  { id: 'check', label: '검사하고 고치기', detail: '초안을 도면에 겹쳐 보고 맞지 않는 벽을 고치고 있어요.', ms: 6600 },
  { id: 'build', label: '3D 만들기', detail: '벽 높이와 문, 창을 넣어 3D로 만들고 있어요.', ms: 3200 },
];
const LEGEND = '<span class="fpd-key ok">도면과 맞는 벽</span><span class="fpd-key extra">도면에 없는 벽</span><span class="fpd-key miss">빠진 벽</span>';

async function sha256(file) {
  if (!globalThis.crypto?.subtle) return null;
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

// http로 열린 LAN 주소에서는 crypto.subtle이 없어서 파일 크기로 맞춘다.
export async function matchFloorplan(file, samples = FLOORPLAN_SAMPLES) {
  const digest = await sha256(file);
  return samples.find((sample) => sample.uploads.some((upload) => (digest ? upload.sha256 === digest : upload.bytes === file.size))) ?? null;
}

function element(tag, className, html) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html !== undefined) node.innerHTML = html;
  return node;
}

function createViewer(host, url, onReady) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ecebe7');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 400);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.35;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.addEventListener('start', () => { controls.autoRotate = false; });
  const sun = new THREE.DirectionalLight('#ffffff', 1.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target, new THREE.HemisphereLight('#ffffff', '#d9d4ca', 0.5));
  let frame = 0, disposed = false;
  new GLTFLoader().load(url, (gltf) => {
    if (disposed) return;
    const root = gltf.scene;
    root.traverse((node) => { if (node.isMesh) { node.castShadow = true; node.receiveShadow = true; } });
    scene.add(root);
    const box = new THREE.Box3().setFromObject(root);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const radius = Math.hypot(size.x, size.z) / 2;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(radius * 6, radius * 6), new THREE.ShadowMaterial({ opacity: 0.12 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(center.x, box.min.y - 0.002, center.z);
    ground.receiveShadow = true;
    scene.add(ground);
    sun.position.set(center.x + radius * 0.6, box.max.y + radius * 1.6, center.z + radius * 0.9);
    sun.target.position.copy(center);
    Object.assign(sun.shadow.camera, { left: -radius * 1.3, right: radius * 1.3, top: radius * 1.3, bottom: -radius * 1.3, near: 0.1, far: radius * 6 });
    sun.shadow.camera.updateProjectionMatrix();
    controls.target.set(center.x, box.min.y + size.y * 0.2, center.z);
    camera.position.copy(controls.target).add(new THREE.Vector3(-0.38, 1.2, 1).normalize().multiplyScalar(radius * (host.clientWidth / Math.max(1, host.clientHeight) < 1.4 ? 3.1 : 2.5)));
    controls.minDistance = radius * 0.6;
    controls.maxDistance = radius * 5;
    controls.update();
    onReady?.();
  });
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  const loop = () => { frame = requestAnimationFrame(loop); controls.update(); renderer.render(scene, camera); };
  loop();
  return {
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      pmrem.dispose();
      scene.traverse((node) => {
        node.geometry?.dispose?.();
        for (const material of [node.material].flat().filter(Boolean)) {
          for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
          material.dispose();
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

/** card: 사이드바 자리(빈 요소), workspace: 결과 화면을 덮을 오른쪽 영역(.map-workspace). */
export function mountFloorplanDemo({ card, workspace, samples = FLOORPLAN_SAMPLES }) {
  card.classList.add('plan-upload');
  card.innerHTML = `<div class="pu-head"><span class="pu-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3 4h18v16H3z"/><path d="M3 11h7v9M10 4v4M14 11h7M14 11v4"/></svg></span><div><h2>도면으로 3D 만들기</h2><p>평면도 이미지를 올리면 벽, 문, 창을 읽어 3D로 만들어요.</p></div></div><button type="button" class="pu-pick">도면 올리기</button><input type="file" accept="image/png,image/jpeg,image/webp" hidden><p class="pu-status" role="status" aria-live="polite"></p>`;
  const pick = card.querySelector('.pu-pick');
  const input = card.querySelector('input');
  const status = card.querySelector('.pu-status');

  const stage = element('section', 'fpd');
  stage.id = 'floorplan-demo';
  stage.hidden = true;
  stage.setAttribute('aria-label', '도면으로 3D 만들기');
  stage.innerHTML = `<header class="fpd-head"><div><h2>도면으로 3D 만들기</h2><p class="fpd-file"></p></div><button type="button" class="fpd-close">닫기</button></header><div class="fpd-progress" aria-hidden="true"><span></span></div><div class="fpd-body"><ol class="fpd-steps">${STEPS.map((step) => `<li data-step="${step.id}"><span class="fpd-dot" aria-hidden="true"></span><div><strong>${step.label}</strong><small>${step.detail}</small></div></li>`).join('')}</ol><div class="fpd-visual"><figure class="fpd-figure"><img alt=""><figcaption></figcaption></figure><div class="fpd-viewer" hidden></div><div class="fpd-result" hidden></div></div></div>`;
  workspace.append(stage);
  const $ = (selector) => stage.querySelector(selector);
  const image = $('.fpd-figure img');
  const caption = $('.fpd-figure figcaption');
  const viewerHost = $('.fpd-viewer');
  const result = $('.fpd-result');
  const bar = $('.fpd-progress span');
  let timers = [], viewer = null, uploadUrl = null, current = null;

  function clearRun() {
    for (const timer of timers) clearTimeout(timer);
    timers = [];
    viewer?.dispose();
    viewer = null;
  }
  function close() {
    clearRun();
    stage.hidden = true;
    pick.disabled = false;
    pick.textContent = '도면 올리기';
    if (uploadUrl) URL.revokeObjectURL(uploadUrl);
    uploadUrl = null;
  }
  function show(src, text, scanning = false) {
    $('.fpd-figure').hidden = false;
    viewerHost.hidden = true;
    image.src = src;
    image.alt = text.replace(/<[^>]+>/g, '');
    caption.innerHTML = text;
    $('.fpd-figure').classList.toggle('scanning', scanning);
  }
  function mark(index) {
    stage.querySelectorAll('.fpd-steps li').forEach((item, i) => {
      item.classList.toggle('done', i < index);
      item.classList.toggle('active', i === index);
    });
  }
  function finish(sample) {
    mark(STEPS.length);
    bar.style.width = '100%';
    $('.fpd-figure').hidden = true;
    viewerHost.hidden = false;
    viewer = createViewer(viewerHost, sample.modelUrl);
    const [width, depth] = sample.dimensionsM;
    const { walls, swingDoors, slidingDoors, windows } = sample.counts;
    result.hidden = false;
    result.innerHTML = `<div><strong>3D 모델을 만들었어요</strong><p>전체 ${width.toFixed(1)}m × ${depth.toFixed(1)}m, 천장 높이 ${sample.wallHeightM}m</p><ul><li>벽 ${walls}개</li><li>여닫이문 ${swingDoors}개</li><li>미닫이문 ${slidingDoors}개</li><li>창 ${windows}개</li></ul></div><div class="fpd-tabs" role="group" aria-label="결과 보기"><button type="button" data-view="3d" aria-pressed="true">3D</button><button type="button" data-view="check" aria-pressed="false">도면과 비교</button><button type="button" data-view="plan" aria-pressed="false">원본 도면</button></div><p class="fpd-hint">끌어서 돌리고, 휠이나 두 손가락으로 확대해요.</p>`;
    result.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => {
      result.querySelectorAll('[data-view]').forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
      const view = button.dataset.view;
      if (view === '3d') { $('.fpd-figure').hidden = true; viewerHost.hidden = false; }
      else if (view === 'check') show(sample.checkUrls.at(-1), `완성된 모델을 도면에 겹친 결과 ${LEGEND}`);
      else show(uploadUrl, '올린 도면');
    }));
    pick.disabled = false;
    pick.textContent = '다른 도면 올리기';
  }
  function run(sample, file) {
    clearRun();
    current = sample;
    uploadUrl = URL.createObjectURL(file);
    stage.hidden = false;
    result.hidden = true;
    $('.fpd-file').textContent = file.name;
    pick.disabled = true;
    pick.textContent = '처리 중…';
    const total = STEPS.reduce((sum, step) => sum + step.ms, 0);
    let elapsed = 0;
    const at = (ms, fn) => timers.push(setTimeout(fn, ms));
    const checks = sample.checkUrls;
    STEPS.forEach((step, index) => {
      const start = elapsed;
      at(start, () => { mark(index); bar.style.width = `${Math.round((start / total) * 100)}%`; });
      if (step.id === 'read') at(start, () => show(uploadUrl, '도면을 읽는 중', true));
      if (step.id === 'draft') at(start, () => show(checks[0], `초안을 도면에 겹친 결과 ${LEGEND}`));
      if (step.id === 'check') checks.slice(1).forEach((src, i, rest) => at(start + (step.ms / rest.length) * i,
        () => show(src, `${i + 1}차 수정 후 도면과 비교 ${LEGEND}`)));
      if (step.id === 'build') at(start, () => show(sample.overviewUrl, '3D 모델을 만드는 중'));
      elapsed += step.ms;
    });
    at(total, () => finish(sample));
  }
  async function accept(file) {
    if (!file) return;
    status.textContent = '';
    if (!file.type.startsWith('image/')) { status.textContent = '이미지 파일(JPG, PNG)만 올릴 수 있어요.'; return; }
    const sample = await matchFloorplan(file, samples);
    if (!sample) { status.textContent = '지금은 이 도면을 3D로 만들 수 없어요.'; return; }
    run(sample, file);
  }

  pick.addEventListener('click', () => input.click());
  input.addEventListener('change', () => { accept(input.files?.[0]); input.value = ''; });
  card.addEventListener('dragover', (event) => { event.preventDefault(); card.classList.add('dragging'); });
  card.addEventListener('dragleave', () => card.classList.remove('dragging'));
  card.addEventListener('drop', (event) => { event.preventDefault(); card.classList.remove('dragging'); accept(event.dataTransfer?.files?.[0]); });
  $('.fpd-close').addEventListener('click', close);
  addEventListener('keydown', (event) => { if (event.key === 'Escape' && !stage.hidden) close(); });
  return { close, accept, get current() { return current; } };
}
