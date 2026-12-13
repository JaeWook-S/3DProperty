import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// The furniture of a plan's own model (112A, 168C: sofa, coffee table, ...) as rendered ahead for
// 인테리어 → 가구 (tools/house-tours/render-furniture-thumbnails.mjs), by plan (variant key) and kind.
const PLAN_THUMBNAILS = (() => { try { return import.meta.glob('../../assets/furniture/plan-thumbnails/*/*.webp', { eager: true, query: '?no-inline', import: 'default' }); } catch { return null; } })();
/** A plan's own piece's list thumbnail, or null when there is none (the list then renders it). */
export function planThumbnailUrl(variant, kind) {
  const url = PLAN_THUMBNAILS?.[`../../assets/furniture/plan-thumbnails/${variant}/${kind}.webp`];
  return url ? new URL(url, import.meta.url).href : null;
}

// Render the selected model itself; geometry, materials and the walking renderer stay unchanged.
// The 집들이 pieces' list thumbnails are rendered ahead with this (tools/house-tours/
// render-furniture-thumbnails.mjs: a smaller WebP); in the page it renders the rest (480×320 PNG).
export function createFurnitureThumbnail({ width = 480, height = 320, type = 'image/png', quality } = {}) {
  let renderer, environment;
  function draw(group) {
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
      renderer.setSize(width, height);
      renderer.setPixelRatio(1);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      const room = new RoomEnvironment();
      const pmrem = new THREE.PMREMGenerator(renderer);
      environment = pmrem.fromScene(room);
      room.dispose(); pmrem.dispose();
    }
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#edf0e9');
    scene.environment = environment.texture;
    const model = group.clone(true);
    model.position.set(0, 0, 0);
    model.rotation.set(0, 0, 0);
    scene.add(model);
    model.updateWorldMatrix(true, true);
    const bounds = new THREE.Box3().setFromObject(model);
    if (bounds.isEmpty()) throw new Error('가구 모델의 경계가 없습니다.');
    const size = bounds.getSize(new THREE.Vector3()), center = bounds.getCenter(new THREE.Vector3());
    const span = Math.max(size.x, size.y, size.z, .1);
    const camera = new THREE.PerspectiveCamera(35, width / height, span / 100, span * 20);
    const radius = size.length() / 2;
    const distance = radius / Math.sin(THREE.MathUtils.degToRad(35 / 2)) * 1.12;
    camera.position.copy(center).add(new THREE.Vector3(1, .72, 1.2).normalize().multiplyScalar(distance));
    camera.lookAt(center);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x7f8b76, 2));
    const light = new THREE.DirectionalLight(0xffffff, 3);
    light.position.copy(center).add(new THREE.Vector3(span, span * 2, span));
    light.target.position.copy(center); scene.add(light, light.target);
    renderer.render(scene, camera);
    scene.remove(model);
  }
  /** The picture as a data URL, encoded now. */
  const render = group => { draw(group); return renderer.domElement.toDataURL(type, quality); };
  /**
   * The same picture as an object URL, encoded off the main thread (2026-12-13, iPad: a PNG encode
   * held the page for ~0.5 s). canvas.toBlob copies the frame at once, so the next draw cannot
   * change it.
   */
  render.blobURL = group => {
    draw(group);
    return new Promise((resolve, reject) => renderer.domElement.toBlob(blob => (blob ? resolve(URL.createObjectURL(blob)) : reject(new Error('가구 썸네일을 만들지 못했습니다.'))), type, quality));
  };
  return render;
}
