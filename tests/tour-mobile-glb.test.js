import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Box3, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TOUR_MODELS, TOUR_PARTS, prepareTourModel } from '../src/concepts/tour-furniture.js';
import { TOUR_FURNITURE_SPECS } from '../src/concepts/tour-furniture-spec.js';
import { readGlb } from '../tools/house-tours/optimize-glb.mjs';

// The iPad/phone set (2026-12-13): every 집들이 GLB a tour loads has <name>.mobile.glb next to it,
// built by `node tools/house-tours/optimize-glb.mjs --mobile-set`.
const files = [...new Set([...Object.values(TOUR_MODELS), ...Object.values(TOUR_PARTS)].map((d) => fileURLToPath(d.url)))].sort();
const mobileOf = (file) => file.replace(/\.glb$/, '.mobile.glb');
const glb = (file) => readGlb(new Uint8Array(readFileSync(file)));
function size(bytes, mimeType) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (mimeType === 'image/png') return [view.getUint32(16), view.getUint32(20)];
  for (let i = 2; i < bytes.length;) {
    const marker = bytes[i + 1], length = view.getUint16(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return [view.getUint16(i + 7), view.getUint16(i + 5)];
    i += 2 + length;
  }
  throw new Error('no JPEG frame');
}
const imageBytes = ({ json, bin }, image) => { const v = json.bufferViews[image.bufferView]; return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); };
const accessorData = ({ json, bin }, index) => {
  const a = json.accessors[index]; if (a.bufferView == null) return null;
  const v = json.bufferViews[a.bufferView], start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  return Buffer.from(bin.subarray(start, start + v.byteLength - (a.byteOffset ?? 0))).toString('base64');
};

test('every 집들이 GLB has a mobile copy with the same meshes and materials, textures at most 512 px', () => {
  assert.equal(files.length, 68);
  for (const file of files) {
    const name = file.split('/house-tours/')[1];
    assert.ok(existsSync(mobileOf(file)), `${name}: missing ${mobileOf(file)}`);
    const full = glb(file), mobile = glb(mobileOf(file));
    for (const key of ['scene', 'scenes', 'nodes', 'meshes', 'materials', 'textures', 'samplers', 'extensionsUsed', 'extensionsRequired']) {
      assert.deepEqual(mobile.json[key], full.json[key], `${name}: ${key}`);
    }
    // The geometry is copied byte for byte, so every piece keeps its exact product size.
    const read = new Set(full.json.meshes.flatMap((m) => m.primitives.flatMap((p) => [p.indices, ...Object.values(p.attributes)]))).values();
    for (const index of read) if (index != null) {
      const { bufferView: _a, byteOffset: _b, ...fullAccessor } = full.json.accessors[index];
      const { bufferView: _c, byteOffset: _d, ...mobileAccessor } = mobile.json.accessors[index];
      assert.deepEqual(mobileAccessor, fullAccessor, `${name}: accessor ${index}`);
      assert.equal(accessorData(mobile, index), accessorData(full, index), `${name}: accessor ${index} data`);
    }
    assert.equal(mobile.json.images.length, full.json.images.length);
    for (const [i, image] of mobile.json.images.entries()) {
      const [w, h] = size(imageBytes(mobile, image), image.mimeType);
      const [fw, fh] = size(imageBytes(full, full.json.images[i]), full.json.images[i].mimeType);
      assert.ok(Math.max(w, h) <= 512, `${name}: image ${i} is ${w}x${h}`);
      // Same aspect ratio (within a pixel of rounding).
      assert.ok(Math.abs(w / h - fw / fh) < 2 / Math.min(w, h), `${name}: image ${i} ${w}x${h} from ${fw}x${fh}`);
    }
    assert.ok(readFileSync(mobileOf(file)).length < readFileSync(file).length, `${name}: mobile copy is smaller`);
  }
});

test('mobile colour maps of opaque materials are JPEG; the one cut-out (MASK) texture keeps its PNG alpha', () => {
  let jpeg = 0, png = 0;
  for (const file of files) {
    const { json } = glb(mobileOf(file));
    for (const material of json.materials ?? []) {
      const base = material.pbrMetallicRoughness?.baseColorTexture;
      if (!base) continue;
      const image = json.images[json.textures[base.index].source];
      if ((material.alphaMode ?? 'OPAQUE') === 'OPAQUE') { assert.equal(image.mimeType, 'image/jpeg', `${file}: ${material.name}`); jpeg++; }
    }
    for (const image of json.images) image.mimeType === 'image/png' ? png++ : null;
  }
  assert.ok(jpeg > 150, `${jpeg} opaque colour maps`);
  // small_black_wardrobe's MASK texture is the only image with transparent pixels.
  assert.equal(png, 1);
  const wardrobe = glb(mobileOf(files.find((f) => f.endsWith('stone-walnut/small_black_wardrobe.glb'))));
  const masked = wardrobe.json.materials.find((m) => m.alphaMode === 'MASK');
  assert.equal(wardrobe.json.images[wardrobe.json.textures[masked.pbrMetallicRoughness.baseColorTexture.index].source].mimeType, 'image/png');
});

test('mobile set pieces load at their product sizes', async () => {
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'test-image-placeholder', loadTexture: async () => new Texture() }));
  for (const [kind, definition] of Object.entries(TOUR_MODELS)) {
    const bytes = readFileSync(mobileOf(fileURLToPath(definition.url)));
    const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    const spec = TOUR_FURNITURE_SPECS[kind], b = new Box3().setFromObject(prepareTourModel(kind, scene)), s = b.getSize(new Vector3());
    assert.ok(s.toArray().every((v, i) => Math.abs(v - [spec.w, spec.h, spec.d][i]) < 0.0002), `${kind}: ${s.toArray()}`);
  }
});
