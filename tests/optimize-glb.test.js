import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SphereGeometry, Box3, Mesh, Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { optimizeGlb, pillowMobileEncoder, readGlb, writeGlb } from '../tools/house-tours/optimize-glb.mjs';

// A dense sphere as a GLB, the way a generated furniture file stores it: positions, normals,
// UVs and indices in one BIN, and a material with an extension.
function denseGlb({ split = false } = {}) {
  const g = new SphereGeometry(0.5, 256, 128);
  const parts = [g.attributes.position.array, g.attributes.normal.array, g.attributes.uv.array, Uint32Array.from(g.index.array)];
  const bin = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
  let offset = 0; const views = [];
  for (const p of parts) { bin.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), offset); views.push({ buffer: 0, byteOffset: offset, byteLength: p.byteLength }); offset += p.byteLength; }
  const count = g.attributes.position.count, half = Math.floor(g.index.count / 6) * 3;
  const json = {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'Sphere' }],
    materials: [{ name: 'Velvet', pbrMetallicRoughness: { baseColorFactor: [0.6, 0.4, 0.3, 1] }, extensions: { KHR_materials_sheen: { sheenColorFactor: [1, 1, 1] } } }],
    extensionsUsed: ['KHR_materials_sheen'],
    meshes: [{ primitives: split
      ? [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 }, { attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 4, material: 0 }]
      : [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 }] }],
    accessors: [
      { bufferView: 0, componentType: 5126, count, type: 'VEC3', min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] },
      { bufferView: 1, componentType: 5126, count, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count, type: 'VEC2' },
      ...(split
        ? [{ bufferView: 3, componentType: 5125, count: half, type: 'SCALAR' }, { bufferView: 3, byteOffset: half * 4, componentType: 5125, count: g.index.count - half, type: 'SCALAR' }]
        : [{ bufferView: 3, componentType: 5125, count: g.index.count, type: 'SCALAR' }])],
    bufferViews: views, buffers: [{ byteLength: bin.length }],
  };
  return { bytes: writeGlb(json, bin), triangles: g.index.count / 3 };
}
// Node checks the geometry; images are not decoded here (as in tests/tour-furniture.test.js).
const loader = new GLTFLoader();
loader.register(() => ({ name: 'test-image-placeholder', loadTexture: async () => new Texture() }));
const parse = (bytes) => loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
const triangles = (scene) => { let n = 0; scene.traverse((o) => { if (o.isMesh) n += o.geometry.index.count / 3; }); return n; };

test('a dense mesh comes down to the triangle budget, keeps its size, and its material stays as it was', async () => {
  const { bytes, triangles: before } = denseGlb();
  assert.ok(before > 60000);
  const { bytes: out, report } = await optimizeGlb(bytes, { triangles: 4000, error: 0.01 });
  assert.equal(report.trianglesBefore, before);
  assert.ok(report.trianglesAfter <= 4000 && report.trianglesAfter > 1000, JSON.stringify(report));
  assert.ok(out.length < bytes.length / 5, `${out.length} vs ${bytes.length}`);
  assert.deepEqual(readGlb(out).json.materials, readGlb(bytes).json.materials);
  assert.deepEqual(readGlb(out).json.extensionsUsed, ['KHR_materials_sheen']);
  const [a, b] = await Promise.all([parse(bytes), parse(out)]);
  assert.equal(triangles(b.scene), report.trianglesAfter);
  const [sa, sb] = [new Box3().setFromObject(a.scene), new Box3().setFromObject(b.scene)];
  for (const k of ['x', 'y', 'z']) {
    // Exactly: furniture sizes are product sizes (tour-furniture.test.js checks them to 0.2 mm).
    assert.ok(Math.abs(sa.min[k] - sb.min[k]) < 1e-6 && Math.abs(sa.max[k] - sb.max[k]) < 1e-6, `${k}: ${sa.min[k]}..${sa.max[k]} vs ${sb.min[k]}..${sb.max[k]}`);
  }
  let mesh; b.scene.traverse((o) => { if (o.isMesh) mesh = o; });
  assert.ok(mesh instanceof Mesh && mesh.geometry.attributes.normal && mesh.geometry.attributes.uv, 'normals and UVs survive');
});

test('a mesh already under the budget is left exactly as it was', async () => {
  const { bytes } = denseGlb();
  const { bytes: out, report } = await optimizeGlb(bytes, { triangles: 1e6 });
  assert.equal(report.trianglesAfter, report.trianglesBefore);
  assert.deepEqual(readGlb(out).json.accessors, readGlb(bytes).json.accessors);
  assert.deepEqual(readGlb(out).bin, readGlb(bytes).bin);
});

test('a real 집들이 GLB stays loadable at its product size after simplifying', async () => {
  const bytes = new Uint8Array(readFileSync(new URL('../assets/house-tours/common/vanity_stool.glb', import.meta.url)));
  const { bytes: out, report } = await optimizeGlb(bytes, { triangles: 8000, error: 0.01 });
  assert.ok(report.trianglesAfter <= 8000 && report.trianglesAfter < report.trianglesBefore, JSON.stringify(report));
  const [a, b] = await Promise.all([parse(bytes), parse(out)]);
  const [sa, sb] = [new Box3().setFromObject(a.scene), new Box3().setFromObject(b.scene)];
  for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(sa.min[k] - sb.min[k]) < 1e-6 && Math.abs(sa.max[k] - sb.max[k]) < 1e-6, k);
  assert.deepEqual(readGlb(out).json.materials, readGlb(bytes).json.materials);
});

// Blender writes one primitive per material, all reading the same vertex arrays.
test('primitives that share their vertex arrays are simplified together', async () => {
  const { bytes, triangles: before } = denseGlb({ split: true });
  const { bytes: out, report } = await optimizeGlb(bytes, { triangles: 4000, error: 0.01 });
  assert.equal(report.trianglesBefore, before);
  assert.ok(report.trianglesAfter <= 4000, JSON.stringify(report));
  assert.ok(out.length < bytes.length / 5, `${out.length} vs ${bytes.length}`);
  const { json } = readGlb(out);
  const [a, b] = json.meshes[0].primitives;
  assert.equal(a.attributes.POSITION, b.attributes.POSITION, 'they still share one vertex array');
  const parsed = await parse(out);
  assert.equal(triangles(parsed.scene), report.trianglesAfter);
});

// Mirrored parts (two cushions) often keep their own vertices but share one index list.
test('meshes that share one index list are both simplified, and the old list leaves the file', async () => {
  const { bytes } = denseGlb();
  const { json, bin } = readGlb(bytes);
  // A second mesh: its own copy of the vertex arrays, the same index accessor.
  const copies = [0, 1, 2].map((a) => { const v = json.bufferViews[json.accessors[a].bufferView]; return bin.slice(v.byteOffset, v.byteOffset + v.byteLength); });
  const more = new Uint8Array(bin.length + copies.reduce((n, c) => n + c.length, 0)); more.set(bin);
  let offset = bin.length;
  for (const [a, c] of copies.entries()) {
    more.set(c, offset); json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: c.length }); offset += c.length;
    json.accessors.push({ ...json.accessors[a], bufferView: json.bufferViews.length - 1 });
  }
  const [p, n, u] = [json.accessors.length - 3, json.accessors.length - 2, json.accessors.length - 1];
  json.meshes.push({ primitives: [{ attributes: { POSITION: p, NORMAL: n, TEXCOORD_0: u }, indices: 3, material: 0 }] });
  json.nodes.push({ mesh: 1, translation: [2, 0, 0] }); json.scenes[0].nodes.push(1); json.buffers[0].byteLength = more.length;
  const twin = writeGlb(json, more), before = 2 * (json.accessors[3].count / 3);
  const { bytes: out, report } = await optimizeGlb(twin, { triangles: 8000, error: 0.01 });
  assert.equal(report.trianglesBefore, before);
  assert.ok(report.trianglesAfter <= 8000, JSON.stringify(report));
  assert.ok(out.length < twin.length / 5, `${out.length} vs ${twin.length}`);
  const parsed = await parse(out);
  assert.equal(triangles(parsed.scene), report.trianglesAfter);
});


// --- Mobile textures (2026-12-13): the iPad set, `--mobile` ---
// A GLB with one plain mesh and the material setups the 집들이 files use: an opaque colour map
// with normal and roughness maps, and a colour map whose alpha cuts out a shape (MASK).
function texturedGlb() {
  const g = new SphereGeometry(0.5, 8, 4);
  const parts = [g.attributes.position.array, g.attributes.normal.array, g.attributes.uv.array, Uint32Array.from(g.index.array)];
  const images = [0, 1, 2, 3].map((i) => Uint8Array.from([0x89, 0x50, 0x4e, 0x47, i]));
  const chunks = [...parts.map((p) => new Uint8Array(p.buffer, p.byteOffset, p.byteLength)), ...images];
  const views = []; let offset = 0;
  for (const c of chunks) { views.push({ buffer: 0, byteOffset: offset, byteLength: c.length }); offset += (c.length + 3) & ~3; }
  const bin = new Uint8Array(offset); chunks.forEach((c, i) => bin.set(c, views[i].byteOffset));
  const count = g.attributes.position.count, primitive = { attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3 };
  const json = {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0, 1] }], nodes: [{ mesh: 0 }, { mesh: 1, translation: [2, 0, 0] }],
    meshes: [{ primitives: [{ ...primitive, material: 0 }] }, { primitives: [{ ...primitive, material: 1 }] }],
    materials: [
      { name: 'Oak', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 2 } }, normalTexture: { index: 1 } },
      { name: 'Leaf', alphaMode: 'MASK', pbrMetallicRoughness: { baseColorTexture: { index: 3 } } },
    ],
    textures: [0, 1, 2, 3].map((source) => ({ source })),
    images: [0, 1, 2, 3].map((i) => ({ bufferView: 4 + i, mimeType: 'image/png' })),
    accessors: [
      { bufferView: 0, componentType: 5126, count, type: 'VEC3', min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] },
      { bufferView: 1, componentType: 5126, count, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count, type: 'VEC2' },
      { bufferView: 3, componentType: 5125, count: g.index.count, type: 'SCALAR' }],
    bufferViews: views, buffers: [{ byteLength: bin.length }],
  };
  return writeGlb(json, bin);
}
const accessorBytes = ({ json, bin }) => json.accessors.map((a) => { const v = json.bufferViews[a.bufferView]; return [...bin.subarray(v.byteOffset, v.byteOffset + v.byteLength)].join(','); });

test('mobile textures: each image goes to the encoder with how the materials use it, and its new format is written back', async () => {
  const bytes = texturedGlb(), uses = [];
  const resizeImage = (data, mimeType, max, use) => {
    uses.push({ tag: data[4], mimeType, max, use });
    // The encoder decides: here an opaque colour map becomes a JPEG, the rest stay as they are.
    return use.color && !use.alpha ? { bytes: Uint8Array.from([0xff, 0xd8, 0xff, data[4]]), mimeType: 'image/jpeg' } : null;
  };
  const { bytes: out } = await optimizeGlb(bytes, { triangles: Infinity, texture: 512, resizeImage });
  assert.deepEqual(uses, [
    { tag: 0, mimeType: 'image/png', max: 512, use: { color: true, alpha: false, data: false } },
    { tag: 1, mimeType: 'image/png', max: 512, use: { color: false, alpha: false, data: true } },
    { tag: 2, mimeType: 'image/png', max: 512, use: { color: false, alpha: false, data: true } },
    { tag: 3, mimeType: 'image/png', max: 512, use: { color: true, alpha: true, data: false } },
  ]);
  const before = readGlb(bytes), after = readGlb(out);
  assert.deepEqual(after.json.images.map((im) => im.mimeType), ['image/jpeg', 'image/png', 'image/png', 'image/png']);
  const image0 = after.json.bufferViews[after.json.images[0].bufferView];
  assert.deepEqual([...after.bin.subarray(image0.byteOffset, image0.byteOffset + image0.byteLength)], [0xff, 0xd8, 0xff, 0]);
  // Geometry and materials are untouched: the piece keeps its exact size.
  assert.deepEqual(after.json.materials, before.json.materials);
  assert.deepEqual(after.json.accessors, before.json.accessors);
  assert.deepEqual(accessorBytes(after), accessorBytes(before));
});

// The Pillow encoder needs Python with Pillow (`--python`, the repo .venv, or $PYTHON); skipped without it.
const python = [process.env.PYTHON, fileURLToPath(new URL('../.venv/bin/python', import.meta.url)), 'python3']
  .find((candidate) => candidate && spawnSync(candidate, ['-I', '-c', 'import PIL'], { encoding: 'utf8' }).status === 0);
const pillowImage = (spec) => {
  // spec: [mode, width, height, alphaValue|null]; a gradient so JPEG has detail to keep.
  const script = 'import sys,io\nfrom PIL import Image\nm,w,h,a=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4]\nim=Image.new(m,(w,h))\nim.putdata([((x*255)//w,(y*255)//h,128)+((int(a) if x<w//2 else 255,) if m=="RGBA" else ()) for y in range(h) for x in range(w)])\nb=io.BytesIO();im.save(b,"PNG");sys.stdout.buffer.write(b.getvalue())';
  return new Uint8Array(spawnSync(python, ['-I', '-c', script, ...spec.map(String)]).stdout);
};
const imageInfo = (bytes) => {
  const script = 'import sys,io\nfrom PIL import Image\nim=Image.open(io.BytesIO(sys.stdin.buffer.read()))\nprint(im.format,im.width,im.height,im.mode,(im.getchannel("A").getextrema()[0] if "A" in im.mode else 255),getattr(im,"layer",None) and "".join(str(l[1])+str(l[2]) for l in im.layer))';
  return spawnSync(python, ['-I', '-c', script], { input: bytes, encoding: 'utf8' }).stdout.trim().split(' ');
};

test('Pillow mobile encoder: at most 512 px; opaque colour and data maps become JPEG, cut-out alpha stays PNG', { skip: !python && 'no Python with Pillow' }, () => {
  const encode = pillowMobileEncoder(python);
  try {
    const opaque = encode(pillowImage(['RGB', 1024, 1024, 0]), 'image/png', 512, { color: true, alpha: false, data: false });
    assert.equal(opaque.mimeType, 'image/jpeg');
    assert.deepEqual(imageInfo(opaque.bytes).slice(0, 3), ['JPEG', '512', '512']);
    // Normal and roughness/metal maps keep every channel at full resolution (JPEG 4:4:4):
    // their channels are separate data, not colour, so chroma subsampling would blur them.
    const normal = encode(pillowImage(['RGB', 1024, 512, 0]), 'image/png', 512, { color: false, alpha: false, data: true });
    assert.equal(normal.mimeType, 'image/jpeg');
    assert.deepEqual(imageInfo(normal.bytes).slice(0, 3), ['JPEG', '512', '256']);
    assert.equal(imageInfo(normal.bytes)[5], '111111', 'no chroma subsampling for data maps');
    // An alpha channel the material does not use (OPAQUE) is dropped; a used one with real cut-outs stays.
    const ignored = encode(pillowImage(['RGBA', 256, 256, 0]), 'image/png', 512, { color: true, alpha: false, data: false });
    assert.equal(ignored.mimeType, 'image/jpeg');
    const cutout = encode(pillowImage(['RGBA', 1024, 1024, 0]), 'image/png', 512, { color: true, alpha: true, data: false });
    assert.equal(cutout.mimeType, 'image/png');
    assert.deepEqual(imageInfo(cutout.bytes).slice(0, 5), ['PNG', '512', '512', 'RGBA', '0']);
    // A small PNG that must keep its alpha is left exactly as it was.
    assert.equal(encode(pillowImage(['RGBA', 128, 128, 0]), 'image/png', 512, { color: true, alpha: true, data: false }), null);
    // Alpha the material uses, but every pixel opaque: nothing to cut out, so JPEG.
    assert.equal(encode(pillowImage(['RGBA', 256, 256, 255]), 'image/png', 512, { color: true, alpha: true, data: false }).mimeType, 'image/jpeg');
  } finally { encode.dispose(); }
});
