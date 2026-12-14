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
  // 결과 화면 3D는 manifest.display(같은 평형의 단지 마감 모델, 사용자 결정 12/14)가 있으면 그것을 띄운다.
  // 검사 그림과 벽, 문, 창 개수는 업로드한 도면을 실제로 처리한 결과(model.glb) 그대로다.
  return { ...manifest, checkUrls: manifest.checks.map(url), overviewUrl: url(manifest.overview), modelUrl: url(manifest.model),
    displayUrl: (manifest.display && url(manifest.display.model)) || url(manifest.model) };
});

const STEPS = [
  { id: 'read', label: '도면 읽기', detail: '치수선과 축척을 읽고 있어요.', ms: 2600 },
  { id: 'draft', label: '벽과 문 찾기', detail: '벽, 문, 창의 위치를 찾아 초안을 만들고 있어요.', ms: 4200 },
  { id: 'check', label: '검사하고 고치기', detail: '초안을 도면에 겹쳐 보고 맞지 않는 벽을 고치고 있어요.', ms: 6600 },
  { id: 'build', label: '3D 만들기', detail: '벽 높이와 문, 창을 넣어 3D로 만들고 있어요.', ms: 5600 },
];
const ORBIT_HINT = '끌어서 돌리고, 휠이나 두 손가락으로 확대해요.';
const WALK_HINT = '끌어서 둘러보고, 바닥을 누르면 그곳으로 걸어가요. 방향키로도 움직여요. Esc를 누르면 밖으로 나와요.';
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

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp01 = (t) => Math.min(1, Math.max(0, t));

// build: true면 모델을 바닥 높이에서 잘라 둔 채 기다렸다가 build(ms)에서 짓는 장면을 보여 준다.
// 도면처럼 거의 위에서 내려다본 시점에서 시작해 벽, 문, 창이 바닥부터 차오르고(잘라 내는 높이를 올림),
// 그 높이를 따라 파란 스캔 면이 올라간 뒤, 카메라가 비스듬한 3D 시점으로 내려온다.
function createViewer(host, url, { onReady, build = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.localClippingEnabled = build;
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
  const hemi = new THREE.HemisphereLight('#ffffff', '#d9d4ca', 0.5);
  scene.add(sun, sun.target, hemi);
  let frame = 0, disposed = false, scene3 = null, anim = null, pendingBuild = null, model = null;
  const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  new GLTFLoader().load(url, (gltf) => {
    if (disposed) return;
    const root = gltf.scene;
    root.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = true; node.receiveShadow = true;
      if (build) for (const material of [node.material].flat()) Object.assign(material, { clippingPlanes: [cut], clipShadows: true, needsUpdate: true });
    });
    scene.add(root);
    // 안에서 둘러보기용: 노드 이름으로 바닥(floor_*)과 문짝(door_N, door_N_panel, 손잡이)을 나누고,
    // 나머지(벽, 창, 문틀, 기둥)는 지나갈 수 없게 한다.
    // 마감 모델은 Floor/방, Ceiling/방, door-NN/leaf, sliding-NN/glass-0 식 이름인데, three.js가 이름의 '/'를 지워 sliding-NNglass-0처럼 읽힌다.
    // 천장과 매달린 조명은 밖에서 볼 때 숨긴다.
    const label = (node) => { for (let o = node; o && o !== root; o = o.parent) if (/^(wall|window|door|floor|column|sliding|ceiling)/i.test(o.name)) return o.name.toLowerCase(); return ''; };
    // 문 묶음 이름: door-NN, sliding-NN, door_N(생성 모델), living-balcony-door처럼 방 이름이 앞에 붙은 것(168C 마감 모델).
    const doorKey = (node) => { for (const o of [node, node.parent]) { const m = o && /^((?:door|sliding)[-_]\d+|[a-z0-9-]+-door)/i.exec(o.name); if (m) return m[1].toLowerCase(); } return null; };
    model = { floors: [], obstacles: [], doorParts: [], ceilings: [] };
    root.traverse((node) => {
      if (!node.isMesh) return;
      const name = (node.userData.label = label(node)), door = (node.userData.door = doorKey(node));
      if (name.startsWith('floor')) model.floors.push(node);
      else if (name.startsWith('ceiling') || /pendant|light panel|downlight/i.test(`${node.name} ${node.parent?.name}`)) { model.ceilings.push(node); model.obstacles.push(node); node.visible = false; }
      else if (door && !/frame|jamb|head/i.test(`${node.parent?.name}|${node.name}`)) model.doorParts.push(node);
      else model.obstacles.push(node);
    });
    const box = new THREE.Box3().setFromObject(root);
    model.top = box.max.y;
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
    const distance = radius * (host.clientWidth / Math.max(1, host.clientHeight) < 1.4 ? 3.1 : 2.5);
    camera.position.copy(controls.target).add(new THREE.Vector3(-0.38, 1.2, 1).normalize().multiplyScalar(distance));
    controls.minDistance = radius * 0.6;
    controls.maxDistance = radius * 5;
    controls.update();
    if (build) {
      const end = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
      const start = new THREE.Spherical(distance * 1.12, 0.32, 0);
      const scan = new THREE.Group();
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(size.x * 1.06, size.z * 1.06),
        new THREE.MeshBasicMaterial({ color: '#3d7bfd', transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }));
      const [hx, hz] = [size.x * 0.53, size.z * 0.53];
      const edge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([x, z]) => new THREE.Vector3(x, 0, z))),
        new THREE.LineBasicMaterial({ color: '#2f6bf0', transparent: true, opacity: 0.9 }));
      sheet.rotation.x = -Math.PI / 2;
      scan.add(sheet, edge);
      scan.position.set(center.x, box.min.y, center.z);
      scan.visible = false;
      scene.add(scan);
      cut.constant = box.min.y + 0.001;
      controls.enabled = false;
      controls.autoRotate = false;
      camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(start));
      camera.lookAt(controls.target);
      scene3 = { box, size, scan, sheet, edge, start, end, radius };
      if (pendingBuild) startBuild(pendingBuild);
    }
    onReady?.();
  });
  function startBuild(ms) {
    pendingBuild = ms;
    if (!scene3 || anim) return;
    // 숨긴 채 불러와 화면 비율을 몰랐으니, 보이기 시작한 지금 크기와 비율로 맞춘다(첫 장면이 늘어나 보이지 않게).
    resize();
    const distance = scene3.radius * (host.clientWidth / Math.max(1, host.clientHeight) < 1.4 ? 3.1 : 2.5);
    scene3.end.radius = distance;
    scene3.start.radius = distance * 1.12;
    anim = { begin: performance.now(), ms };
    scene3.scan.visible = true;
  }
  function stepBuild(now) {
    const { box, size, scan, sheet, edge, start, end } = scene3;
    const t = clamp01((now - anim.begin) / anim.ms);
    const rise = ease(clamp01(t / 0.7));
    cut.constant = box.min.y + (size.y + 0.02) * rise;
    scan.position.y = cut.constant;
    const fade = 1 - clamp01((t - 0.7) / 0.12);
    sheet.material.opacity = 0.14 * fade;
    edge.material.opacity = 0.9 * fade;
    const move = ease(clamp01((t - 0.32) / 0.68));
    const view = new THREE.Spherical(start.radius + (end.radius - start.radius) * move,
      start.phi + (end.phi - start.phi) * move, start.theta + (end.theta - start.theta) * move);
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(view));
    camera.lookAt(controls.target);
    if (t < 1) return;
    anim = null;
    scene3.scan.visible = false;
    cut.constant = box.max.y + 10;
    controls.enabled = true;
    controls.autoRotate = true;
    controls.update();
  }
  // 안에서 둘러보기: 거실 바닥에서 벽과 가장 먼 곳, 눈높이 1.5m에서 시작한다. 끌어서 둘러보고,
  // 바닥을 누르면 그곳으로 걷고, 방향키(위아래 앞뒤, 좌우 회전)와 WASD로도 움직인다. 문짝은 열어 둔 것처럼 숨긴다.
  const EYE = 1.5, SPEED = 1.6, BODY = 0.28, WALK_FOV = 68;
  const ray = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0), keys = new Set();
  let walk = null, saved = null, lastNow = 0, drag = null;
  function floorAt(x, z, list = model.floors) {
    ray.set(new THREE.Vector3(x, model.top + 1, z), DOWN); ray.far = Infinity;
    return ray.intersectObjects(list, false)[0]?.point.y ?? null;
  }
  function wallDistance(origin, direction, far, list = model.obstacles) {
    ray.set(origin, direction); ray.far = far;
    return ray.intersectObjects(list, false)[0]?.distance ?? Infinity;
  }
  function blocked(x, z, nx, nz) {
    const dx = nx - x, dz = nz - z, length = Math.hypot(dx, dz);
    if (!length) return false;
    const direction = new THREE.Vector3(dx / length, 0, dz / length);
    if ([0.35, 1.1].some((h) => wallDistance(new THREE.Vector3(x, walk.floorY + h, z), direction, length + BODY) < Infinity)) return true;
    const y = floorAt(nx, nz);
    if (y === null) {
      // 마감 모델은 방마다 바닥이 따로라 문 아래(벽 두께)에는 바닥 면이 없다. 바로 앞에 바닥이 이어지면 문턱으로 보고 지나간다.
      const ahead = floorAt(nx + direction.x * 0.4, nz + direction.z * 0.4);
      return ahead === null || Math.abs(ahead - walk.floorY) > 0.35;
    }
    return Math.abs(y - walk.floorY) > 0.35;
  }
  // 문 열린 곳: 문마다 문틀(문짝 뺀 부분) 가운데에서 양쪽으로 0.5m 나간 두 지점. 바닥을 눌렀을 때 다른 방으로 가는 길을 찾는 데 쓴다.
  function doorways() {
    if (model.doorways) return model.doorways;
    const groups = new Map();
    for (const mesh of [...model.obstacles, ...model.doorParts]) {
      const key = mesh.userData.door;
      if (!key) continue;
      if (!groups.has(key)) groups.set(key, { frame: new THREE.Box3(), all: new THREE.Box3() });
      const box = new THREE.Box3().setFromObject(mesh), group = groups.get(key);
      group.all.union(box);
      if (!model.doorParts.includes(mesh)) group.frame.union(box);
    }
    model.doorways = [];
    for (const { frame, all } of groups.values()) {
      const box = frame.isEmpty() ? all : frame, center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
      const normal = size.x < size.z ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
      const sides = [-1, 1].map((k) => {
        const p = center.clone().addScaledVector(normal, 0.5 * k), y = floorAt(p.x, p.z);
        return y === null ? null : new THREE.Vector3(p.x, y, p.z);
      });
      if (sides.every(Boolean)) model.doorways.push(sides);
    }
    return model.doorways;
  }
  function clearLine(a, b) {
    const direction = new THREE.Vector3(b.x - a.x, 0, b.z - a.z), length = direction.length();
    if (length < 1e-3) return true;
    direction.divideScalar(length);
    // 몸 가운데 선만 보면 문틀을 스치는 길도 트였다고 보고, 걷다가 문틀에 걸려 옆으로 밀린다. 좌우 0.15m 선까지 본다.
    const side = new THREE.Vector3(-direction.z, 0, direction.x);
    return [0, -0.15, 0.15].every((k) => [0.35, 1.1].every((h) => wallDistance(new THREE.Vector3(a.x + side.x * k, a.y + h, a.z + side.z * k), direction, length) === Infinity));
  }
  // 문 없이 트인 복도나 모퉁이를 돌아가는 길: 바닥 위 0.6m 간격 격자 중 벽과 가구에서 0.3m 넘게 떨어진 지점(모델마다 한 번 계산).
  function gridPoints() {
    if (model.gridPoints) return model.gridPoints;
    const box = new THREE.Box3();
    for (const floor of model.floors) box.expandByObject(floor);
    const dirs = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(Math.cos((i * Math.PI) / 4), 0, Math.sin((i * Math.PI) / 4)));
    model.gridPoints = [];
    for (let x = box.min.x + 0.3; x < box.max.x; x += 0.6) for (let z = box.min.z + 0.3; z < box.max.z; z += 0.6) {
      const y = floorAt(x, z);
      if (y === null) continue;
      if (dirs.every((d) => [0.35, 1.1].every((h) => wallDistance(new THREE.Vector3(x, y + h, z), d, 0.3) === Infinity))) model.gridPoints.push(new THREE.Vector3(x, y, z));
    }
    return model.gridPoints;
  }
  // 눌린 바닥까지 곧장 갈 수 없으면 문 지점만으로 먼저 길을 찾고, 없으면 격자 지점까지 넣어 찾는다(A*, 직선 통과 여부는 모델마다 저장).
  function routeTo(target) {
    const start = new THREE.Vector3(camera.position.x, walk.floorY, camera.position.z);
    if (clearLine(start, target)) return [target];
    const doors = doorways().flat();
    const found = search(start, target, doors, doors.length) ?? search(start, target, [...doors, ...gridPoints()], doors.length);
    if (!found) return null;
    // 격자를 따라 꺾이지 않게, 곧장 갈 수 있는 가장 먼 지점으로 건너뛴다.
    const path = [];
    for (let from = start, i = 0; i < found.length;) {
      let j = found.length - 1;
      while (j > i && !clearLine(from, found[j])) j -= 1;
      path.push(found[j]); from = found[j]; i = j + 1;
    }
    return path;
  }
  function search(start, target, points, doorCount) {
    const nodes = [start, target, ...points], count = nodes.length, grid = points.length > doorCount;
    const cost = new Float64Array(count).fill(Infinity), prev = new Int32Array(count).fill(-1), done = new Uint8Array(count);
    const flat = (i, j) => Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z);
    const isDoor = (i) => i >= 2 && i < 2 + doorCount;
    model.lineCache ??= new Map();
    const reach = (i, j) => (!grid ? Infinity : i < 2 || j < 2 ? 3 : isDoor(i) || isDoor(j) ? 1.6 : 1.3);
    const linked = (i, j) => {
      if (i < 2 || j < 2) return clearLine(nodes[i], nodes[j]);
      if (isDoor(i) && isDoor(j) && (i - 2) >> 1 === (j - 2) >> 1) return true;
      const key = i < j ? `${i},${j}` : `${j},${i}`;
      if (!model.lineCache.has(key)) model.lineCache.set(key, clearLine(nodes[i], nodes[j]));
      return model.lineCache.get(key);
    };
    cost[0] = 0;
    for (;;) {
      let u = -1, best = Infinity;
      for (let i = 0; i < count; i += 1) if (!done[i] && cost[i] < Infinity && cost[i] + flat(i, 1) < best) { best = cost[i] + flat(i, 1); u = i; }
      if (u < 0) return null;
      if (u === 1) break;
      done[u] = 1;
      for (let v = 0; v < count; v += 1) {
        if (done[v]) continue;
        const d = flat(u, v), samePair = isDoor(u) && isDoor(v) && (u - 2) >> 1 === (v - 2) >> 1;
        if (!samePair && d > reach(u, v)) continue;
        if (cost[u] + d < cost[v] && linked(u, v)) { cost[v] = cost[u] + d; prev[v] = u; }
      }
    }
    const path = [];
    for (let i = 1; i !== 0; i = prev[i]) path.unshift(nodes[i]);
    return path;
  }
  function moveBy(dx, dz) {
    const { x, z } = camera.position;
    let nx = x + dx, nz = z + dz;
    if (blocked(x, z, nx, nz)) {
      if (dx && !blocked(x, z, x + dx, z)) nz = z;
      else if (dz && !blocked(x, z, x, z + dz)) nx = x;
      else return false;
    }
    walk.floorY = floorAt(nx, nz) ?? walk.floorY;
    camera.position.set(nx, walk.floorY + EYE, nz);
    return true;
  }
  function spawnPoint() {
    const rooms = model.floors.filter((mesh) => !/slab|foundation/.test(mesh.userData.label));
    const area = (mesh) => { const s = new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3()); return s.x * s.z; };
    const living = rooms.find((mesh) => /living/.test(mesh.userData.label)) ?? rooms.find((mesh) => /main$/.test(mesh.userData.label))
      ?? [...rooms].sort((a, b) => area(b) - area(a))[0] ?? model.floors[0];
    if (!living) return null;
    const bounds = new THREE.Box3().setFromObject(living);
    const directions = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(Math.cos((i * Math.PI) / 4), 0, Math.sin((i * Math.PI) / 4)));
    let best = null;
    for (let i = 1; i < 14; i += 1) for (let j = 1; j < 14; j += 1) {
      const x = bounds.min.x + ((bounds.max.x - bounds.min.x) * i) / 14, z = bounds.min.z + ((bounds.max.z - bounds.min.z) * j) / 14;
      const y = floorAt(x, z, [living]);
      if (y === null) continue;
      // 시작 방향은 닫힌 문도 막힌 것으로 보고 가장 멀리 트인 쪽(거실을 가로지르는 쪽)을 본다.
      const reach = directions.map((d) => Math.min(30, wallDistance(new THREE.Vector3(x, y + 1.1, z), d, 30, [...model.obstacles, ...model.doorParts])));
      // 소파처럼 1.1m보다 낮은 가구 안에 서지 않도록 무릎 높이(0.35m)도 본다(168C 마감 모델은 거실 소파 안에서 시작해 움직이지 못했다).
      const knee = directions.map((d) => wallDistance(new THREE.Vector3(x, y + 0.35, z), d, 30));
      const clear = Math.min(...reach, ...knee);
      if (!best || clear > best.clear) {
        const far = directions[reach.indexOf(Math.max(...reach))];
        best = { x, y, z, clear, yaw: Math.atan2(-far.x, -far.z) };
      }
    }
    return best;
  }
  const walkQuaternion = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(walk.pitch, walk.yaw, 0, 'YXZ'));
  function setWalking(on) {
    if (!model || anim || Boolean(walk) === on) return Boolean(walk);
    if (on) {
      const spot = spawnPoint();
      if (!spot) return false;
      saved = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov, autoRotate: controls.autoRotate };
      controls.enabled = false;
      controls.autoRotate = false;
      for (const part of model.doorParts) part.visible = false;
      // 안에서는 천장을 덮고, 해 그림자 대신 고른 실내 밝기로 본다.
      for (const ceiling of model.ceilings) ceiling.visible = true;
      sun.castShadow = false;
      hemi.intensity = 1.25;
      walk = { floorY: spot.y, yaw: spot.yaw, pitch: -0.06, path: null,
        fly: { begin: performance.now(), from: camera.position.clone(), fromQ: camera.quaternion.clone(), fromFov: camera.fov, to: new THREE.Vector3(spot.x, spot.y + EYE, spot.z) } };
      renderer.domElement.style.cursor = 'pointer';
    } else {
      walk = null;
      keys.clear();
      for (const part of model.doorParts) part.visible = true;
      for (const ceiling of model.ceilings) ceiling.visible = false;
      sun.castShadow = true;
      hemi.intensity = 0.5;
      camera.position.copy(saved.position);
      camera.quaternion.copy(saved.quaternion);
      camera.fov = saved.fov;
      camera.updateProjectionMatrix();
      controls.enabled = true;
      controls.autoRotate = saved.autoRotate;
      controls.update();
      renderer.domElement.style.cursor = '';
    }
    return Boolean(walk);
  }
  function stepWalk(now) {
    const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
    if (walk.fly) {
      const t = clamp01((now - walk.fly.begin) / 1400), e = ease(t);
      camera.position.lerpVectors(walk.fly.from, walk.fly.to, e);
      camera.quaternion.slerpQuaternions(walk.fly.fromQ, walkQuaternion(), e);
      camera.fov = walk.fly.fromFov + (WALK_FOV - walk.fly.fromFov) * e;
      camera.updateProjectionMatrix();
      if (t >= 1) walk.fly = null;
      return;
    }
    const forward = new THREE.Vector3(-Math.sin(walk.yaw), 0, -Math.cos(walk.yaw)), right = new THREE.Vector3(-forward.z, 0, forward.x);
    const move = new THREE.Vector3();
    if (keys.has('ArrowUp') || keys.has('KeyW')) move.add(forward);
    if (keys.has('ArrowDown') || keys.has('KeyS')) move.sub(forward);
    if (keys.has('KeyD')) move.add(right);
    if (keys.has('KeyA')) move.sub(right);
    if (keys.has('ArrowLeft')) walk.yaw += 1.6 * dt;
    if (keys.has('ArrowRight')) walk.yaw -= 1.6 * dt;
    if (move.lengthSq()) {
      walk.path = null;
      move.normalize().multiplyScalar(SPEED * dt);
      moveBy(move.x, move.z);
    } else if (walk.path?.length) {
      const next = walk.path[0], dx = next.x - camera.position.x, dz = next.z - camera.position.z, distance = Math.hypot(dx, dz);
      if (distance > 0.3) {
        const turnTo = Math.atan2(-dx, -dz), turn = Math.atan2(Math.sin(turnTo - walk.yaw), Math.cos(turnTo - walk.yaw));
        walk.yaw += turn * Math.min(1, dt * 5);
      }
      const step = Math.min(distance, SPEED * dt);
      if (distance < 0.05) walk.path.shift();
      else if (!moveBy((dx / distance) * step, (dz / distance) * step)) walk.path = null;
    }
    camera.quaternion.copy(walkQuaternion());
  }
  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', (event) => {
    if (!walk) return;
    drag = { x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY, moved: false };
    canvas.setPointerCapture?.(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!walk || !drag || walk.fly) return;
    if (Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y) > 5) drag.moved = true;
    if (drag.moved) {
      walk.yaw += (event.clientX - drag.lastX) * 0.0045;
      walk.pitch = Math.max(-1, Math.min(0.9, walk.pitch + (event.clientY - drag.lastY) * 0.0035));
      walk.path = null;
    }
    drag.lastX = event.clientX; drag.lastY = event.clientY;
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!walk || !drag) return;
    const moved = drag.moved;
    drag = null;
    if (moved || walk.fly) return;
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1), camera);
    ray.far = 40;
    const hit = ray.intersectObjects([...model.floors, ...model.obstacles], false)[0];
    if (!hit || !model.floors.includes(hit.object)) return;
    walk.path = routeTo(hit.point.clone()) ?? [hit.point.clone()];
  });
  const WALK_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];
  const onKey = (event) => {
    if (!walk || host.hidden || !WALK_KEYS.includes(event.code) || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName)) return;
    event.preventDefault();
    if (event.type === 'keydown') keys.add(event.code); else keys.delete(event.code);
  };
  addEventListener('keydown', onKey);
  addEventListener('keyup', onKey);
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
  const loop = (now) => {
    frame = requestAnimationFrame(loop);
    if (host.hidden || !host.clientWidth) return;
    const time = now ?? performance.now();
    if (anim) stepBuild(time); else if (walk) stepWalk(time); else controls.update();
    lastNow = time;
    renderer.render(scene, camera);
  };
  loop();
  // 개발 서버에서만: 브라우저 검사 스크립트가 방마다 걸어 들어가는지 확인할 수 있게 연다(배포 빌드에서는 빠진다).
  if (import.meta.env.DEV) host.fpdWalkDebug = {
    rooms: () => model?.floors.filter((m) => !/slab|foundation/.test(m.userData.label)).map((m) => {
      // 방에서 가구와 벽에서 가장 먼 바닥 지점(사람이 실제로 누를 만한 곳)
      const b = new THREE.Box3().setFromObject(m), dirs = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(Math.cos((i * Math.PI) / 4), 0, Math.sin((i * Math.PI) / 4)));
      let best = { label: m.userData.label, clear: -1 };
      for (let i = 1; i < 12; i += 1) for (let j = 1; j < 12; j += 1) {
        const x = b.min.x + ((b.max.x - b.min.x) * i) / 12, z = b.min.z + ((b.max.z - b.min.z) * j) / 12, y = floorAt(x, z, [m]);
        if (y === null || floorAt(x, z) !== y) continue;
        const clear = Math.min(...dirs.map((d) => Math.min(3, wallDistance(new THREE.Vector3(x, y + 0.35, z), d, 3))));
        if (clear > best.clear) best = { label: m.userData.label, x, y, z, clear };
      }
      return best;
    }),
    route: (x, y, z) => (walk ? routeTo(new THREE.Vector3(x, y, z))?.length ?? -1 : null),
    walkTo: (x, y, z) => { if (walk) walk.path = routeTo(new THREE.Vector3(x, y, z)) ?? [new THREE.Vector3(x, y, z)]; return walk?.path?.length ?? 0; },
    state: () => {
      const { x, z } = camera.position;
      ray.set(new THREE.Vector3(x, model.top + 1, z), DOWN); ray.far = Infinity;
      return { x, z, moving: Boolean(walk?.path?.length), room: ray.intersectObjects(model.floors, false)[0]?.object.userData.label ?? null };
    },
  };
  return {
    build: startBuild,
    walk: setWalking,
    get walking() { return Boolean(walk); },
    dispose() {
      disposed = true;
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKey);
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
  let timers = [], viewer = null, uploadUrl = null, current = null, syncWalk = () => {};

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
    viewer ??= createViewer(viewerHost, sample.displayUrl);
    const [width, depth] = sample.dimensionsM;
    const { walls, swingDoors, slidingDoors, windows } = sample.counts;
    result.hidden = false;
    result.innerHTML = `<div><strong>3D 모델을 만들었어요</strong><p>전체 ${width.toFixed(1)}m × ${depth.toFixed(1)}m, 천장 높이 ${sample.wallHeightM}m</p><ul><li>벽 ${walls}개</li><li>여닫이문 ${swingDoors}개</li><li>미닫이문 ${slidingDoors}개</li><li>창 ${windows}개</li></ul></div><div class="fpd-tabs" role="group" aria-label="결과 보기"><button type="button" data-view="3d" aria-pressed="true">3D</button><button type="button" data-view="check" aria-pressed="false">도면과 비교</button><button type="button" data-view="plan" aria-pressed="false">원본 도면</button></div><button type="button" class="fpd-walk" aria-pressed="false">안에서 둘러보기</button><p class="fpd-hint">${ORBIT_HINT}</p>`;
    const walkButton = result.querySelector('.fpd-walk'), hint = result.querySelector('.fpd-hint');
    syncWalk = (on) => {
      walkButton.textContent = on ? '밖에서 보기' : '안에서 둘러보기';
      walkButton.setAttribute('aria-pressed', String(on));
      hint.textContent = on ? WALK_HINT : ORBIT_HINT;
    };
    const show3d = () => {
      result.querySelectorAll('[data-view]').forEach((other) => other.setAttribute('aria-pressed', String(other.dataset.view === '3d')));
      $('.fpd-figure').hidden = true; viewerHost.hidden = false;
    };
    walkButton.addEventListener('click', () => { show3d(); syncWalk(viewer.walk(!viewer.walking)); });
    result.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => {
      result.querySelectorAll('[data-view]').forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
      const view = button.dataset.view;
      if (view !== '3d' && viewer?.walking) syncWalk(viewer.walk(false));
      if (view === '3d') show3d();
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
    // 3D 모델은 처음부터 받아 두고(화면에는 숨김) 4단계에서 짓는 장면을 보여 준다.
    viewer = createViewer(viewerHost, sample.displayUrl, { build: true });
    STEPS.forEach((step, index) => {
      const start = elapsed;
      at(start, () => { mark(index); bar.style.width = `${Math.round((start / total) * 100)}%`; });
      if (step.id === 'read') at(start, () => show(uploadUrl, '도면을 읽는 중', true));
      if (step.id === 'draft') at(start, () => show(checks[0], `초안을 도면에 겹친 결과 ${LEGEND}`));
      if (step.id === 'check') checks.slice(1).forEach((src, i, rest) => at(start + (step.ms / rest.length) * i,
        () => show(src, `${i + 1}차 수정 후 도면과 비교 ${LEGEND}`)));
      if (step.id === 'build') at(start, () => { $('.fpd-figure').hidden = true; viewerHost.hidden = false; viewer.build(step.ms - 400); });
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
  addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || stage.hidden) return;
    if (viewer?.walking) syncWalk(viewer.walk(false)); else close();
  });
  return { close, accept, get current() { return current; } };
}
