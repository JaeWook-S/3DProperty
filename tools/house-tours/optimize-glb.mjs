// Lighter 집들이 GLBs for the web (2026-12-08). Simplifies each triangle mesh to a triangle
// budget with meshoptimizer (normals and texture coordinates weigh in, so seams and shading
// hold) and shrinks oversized textures; materials, extensions, nodes and everything else in
// the file stay byte for byte. The originals stay in git history.
//   node tools/house-tours/optimize-glb.mjs <in.glb> <out.glb> [--triangles 40000] [--error 0.01] [--texture 2048]
// Textures are resized with Pillow (the repo .venv, `--python` to point elsewhere).
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const ARRAYS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const align4 = (n) => (n + 3) & ~3;

export function readGlb(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB');
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
  const binStart = 20 + jsonLength;
  const bin = binStart < bytes.byteLength ? bytes.subarray(binStart + 8, binStart + 8 + view.getUint32(binStart, true)) : new Uint8Array();
  return { json, bin };
}

export function writeGlb(json, bin) {
  const text = new TextEncoder().encode(JSON.stringify(json));
  const jsonLength = align4(text.length), binLength = align4(bin.length);
  const out = new Uint8Array(12 + 8 + jsonLength + 8 + binLength);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true); view.setUint32(4, 2, true); view.setUint32(8, out.length, true);
  view.setUint32(12, jsonLength, true); view.setUint32(16, 0x4e4f534a, true);
  out.set(text, 20); out.fill(0x20, 20 + text.length, 20 + jsonLength);
  view.setUint32(20 + jsonLength, binLength, true); view.setUint32(24 + jsonLength, 0x004e4942, true);
  out.set(bin, 28 + jsonLength);
  return out;
}

// An accessor's elements as a tightly packed typed array (de-interleaved, normalisation kept as stored).
function readAccessor(json, bin, index) {
  const accessor = json.accessors[index], view = json.bufferViews[accessor.bufferView];
  const Array = ARRAYS[accessor.componentType], size = COMPONENTS[accessor.type], element = Array.BYTES_PER_ELEMENT * size;
  const stride = view.byteStride || element, start = (view.byteOffset || 0) + (accessor.byteOffset || 0);
  if (stride === element) return new Array(bin.buffer.slice(bin.byteOffset + start, bin.byteOffset + start + accessor.count * element));
  const out = new Array(accessor.count * size);
  for (let i = 0; i < accessor.count; i++) {
    const at = bin.byteOffset + start + i * stride;
    out.set(new Array(bin.buffer.slice(at, at + element)), i * size);
  }
  return out;
}
const asFloat = (array, accessor) => {
  if (array instanceof Float32Array) return array;
  const max = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[accessor.componentType] ?? 1;
  return Float32Array.from(array, (v) => (accessor.normalized ? Math.max(v / max, -1) : v));
};

/** Simplifies every triangle primitive to share `triangles` in total; returns the new file and a report. */
// `flags`: meshoptimizer simplify flags (e.g. 'Permissive' lets collapses cross texture seams on
// meshes split into many small UV islands); `uvWeight` how much texture coordinates count.
export async function optimizeGlb(bytes, { triangles = 40000, error = 0.01, texture = 2048, resizeImage = null, flags = [], uvWeight = 1 } = {}) {
  await MeshoptSimplifier.ready;
  const { json, bin } = readGlb(bytes);
  const chunks = []; // [bufferView index → bytes] for the new BIN
  for (const [i, view] of (json.bufferViews ?? []).entries()) chunks[i] = bin.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
  // Primitives that read the same vertex arrays (Blender writes one primitive per material) are
  // simplified as one group: each keeps its own triangles, the group keeps one vertex array.
  const users = new Map(); // accessor → primitives that use it
  for (const mesh of json.meshes ?? []) for (const p of mesh.primitives) for (const a of [p.indices, ...Object.values(p.attributes)]) if (a != null) users.set(a, (users.get(a) ?? 0) + 1);
  const groups = new Map();
  for (const mesh of json.meshes ?? []) for (const p of mesh.primitives) {
    const key = JSON.stringify(p.attributes);
    if (!groups.has(key)) groups.set(key, { attributes: p.attributes, primitives: [], ok: true });
    const group = groups.get(key);
    group.primitives.push(p);
    if ((p.mode ?? 4) !== 4 || p.targets || p.extensions || p.attributes.POSITION == null) group.ok = false;
  }
  let before = 0, kept = 0;
  const work = [];
  for (const group of groups.values()) {
    const attributes = Object.values(group.attributes), n = group.primitives.length;
    const indices = group.primitives.map((p) => p.indices);
    // Leave a group alone when its data is shared outside it, sparse, or not plain floats.
    const ok = group.ok && json.accessors[group.attributes.POSITION]?.componentType === 5126
      && attributes.every((a) => users.get(a) === n && !json.accessors[a].sparse && json.accessors[a].bufferView != null)
      && indices.every((a) => a == null ? n === 1 : !json.accessors[a].sparse && json.accessors[a].bufferView != null);
    const count = json.accessors[group.attributes.POSITION]?.count ?? 0;
    const lists = group.primitives.map((p) => (p.indices != null ? Uint32Array.from(readAccessor(json, bin, p.indices)) : Uint32Array.from({ length: count }, (_, i) => i)));
    const total = lists.reduce((s, l) => s + l.length / 3, 0);
    before += total;
    if (ok) work.push({ group, lists, total }); else kept += total;
  }
  const report = { trianglesBefore: before, trianglesAfter: before, images: [] };
  const budget = Math.max(0, triangles - kept), simplifiable = before - kept;
  if (before > triangles && simplifiable > 0) {
    report.trianglesAfter = kept;
    for (const { group, lists } of work) {
      const positions = readAccessor(json, bin, group.attributes.POSITION);
      // Normals and UVs steer the simplifier so shading and texture seams survive.
      const extra = [], weights = [];
      if (group.attributes.NORMAL != null) { extra.push([asFloat(readAccessor(json, bin, group.attributes.NORMAL), json.accessors[group.attributes.NORMAL]), 3]); weights.push(0.5, 0.5, 0.5); }
      if (group.attributes.TEXCOORD_0 != null) { extra.push([asFloat(readAccessor(json, bin, group.attributes.TEXCOORD_0), json.accessors[group.attributes.TEXCOORD_0]), 2]); weights.push(uvWeight, uvWeight); }
      const vertexCount = positions.length / 3, stride = weights.length;
      const attributes = new Float32Array(vertexCount * stride);
      for (let v = 0; v < vertexCount; v++) { let o = 0; for (const [array, size] of extra) for (let k = 0; k < size; k++) attributes[v * stride + o++] = array[v * size + k]; }
      // The simplifier only removes vertices, so keeping the outermost one on each side keeps the
      // piece's exact size (sizes are product sizes; a shaggy rug's pile tips set its height).
      const lock = new Uint8Array(vertexCount), extreme = [];
      for (let k = 0; k < 3; k++) {
        let low = 0, high = 0;
        for (let v = 1; v < vertexCount; v++) { if (positions[v * 3 + k] < positions[low * 3 + k]) low = v; if (positions[v * 3 + k] > positions[high * 3 + k]) high = v; }
        extreme.push(low, high);
      }
      const used = new Uint8Array(vertexCount);
      for (const list of lists) for (const v of list) used[v] = 1;
      for (const v of extreme) if (used[v]) lock[v] = 1;
      const simplified = lists.map((list) => {
        const goal = Math.max(3, Math.floor(budget * (list.length / 3) / simplifiable) * 3);
        return MeshoptSimplifier.simplifyWithAttributes(list, positions, 3, attributes, stride, weights, lock, Math.min(goal, list.length), error, flags)[0];
      });
      // Keep only the vertices the simplified triangles use, in first-use order.
      const remap = new Uint32Array(vertexCount).fill(0xffffffff);
      let unique = 0;
      for (const list of simplified) for (const v of list) if (remap[v] === 0xffffffff) remap[v] = unique++;
      for (const [name, accessorIndex] of Object.entries(group.attributes)) {
        const accessor = json.accessors[accessorIndex], size = COMPONENTS[accessor.type];
        const source = readAccessor(json, bin, accessorIndex), out = new source.constructor(unique * size);
        for (let v = 0; v < vertexCount; v++) if (remap[v] !== 0xffffffff) for (let k = 0; k < size; k++) out[remap[v] * size + k] = source[v * size + k];
        chunks.push(new Uint8Array(out.buffer));
        json.bufferViews.push({ buffer: 0, byteLength: out.byteLength, target: 34962 });
        Object.assign(accessor, { bufferView: json.bufferViews.length - 1, byteOffset: 0, count: unique });
        if (name === 'POSITION') {
          const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
          for (let v = 0; v < unique; v++) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], out[v * 3 + k]); max[k] = Math.max(max[k], out[v * 3 + k]); }
          Object.assign(accessor, { min, max });
        } else if (accessor.min || accessor.max) { delete accessor.min; delete accessor.max; }
      }
      for (const [i, p] of group.primitives.entries()) {
        const mapped = Uint32Array.from(simplified[i], (v) => remap[v]);
        const index = unique > 65535 ? mapped : Uint16Array.from(mapped);
        chunks.push(new Uint8Array(index.buffer, index.byteOffset, index.byteLength));
        json.bufferViews.push({ buffer: 0, byteLength: index.byteLength, target: 34963 });
        const indexAccessor = { bufferView: json.bufferViews.length - 1, byteOffset: 0, componentType: index instanceof Uint16Array ? 5123 : 5125, count: index.length, type: 'SCALAR' };
        // A new index list: mirrored parts may share the old one.
        json.accessors.push(indexAccessor); p.indices = json.accessors.length - 1;
        report.trianglesAfter += index.length / 3;
      }
    }
  }
  // Accessors nothing reads any more (index lists replaced above) keep no data: glTF reads an
  // accessor without a bufferView as zeros, and loaders only fetch the ones a mesh uses.
  const read = new Set();
  for (const mesh of json.meshes ?? []) for (const p of mesh.primitives) {
    for (const a of [p.indices, ...Object.values(p.attributes), ...(p.targets ?? []).flatMap((t) => Object.values(t))]) if (a != null) read.add(a);
  }
  for (const skin of json.skins ?? []) if (skin.inverseBindMatrices != null) read.add(skin.inverseBindMatrices);
  for (const animation of json.animations ?? []) for (const sampler of animation.samplers) { read.add(sampler.input); read.add(sampler.output); }
  const unknownUse = JSON.stringify(json.extensions ?? {}).includes('accessor') || (json.meshes ?? []).some((m) => m.primitives.some((p) => p.extensions)) || (json.nodes ?? []).some((n) => n.extensions);
  if (!unknownUse) for (const [i, a] of (json.accessors ?? []).entries()) if (!read.has(i) && a.bufferView != null) { delete a.bufferView; delete a.byteOffset; }
  // Textures larger than `texture` on a side, shrunk in their own format.
  for (const [i, image] of (json.images ?? []).entries()) {
    if (image.bufferView == null || !resizeImage) continue;
    const resized = resizeImage(chunks[image.bufferView], image.mimeType, texture);
    if (resized) { report.images.push({ image: i, before: chunks[image.bufferView].length, after: resized.length }); chunks[image.bufferView] = resized; }
  }
  // Pack the bufferViews still in use into one new BIN.
  const used = new Set([...(json.accessors ?? []).map((a) => a.bufferView), ...(json.images ?? []).map((im) => im.bufferView)].filter((v) => v != null));
  const order = [...used].sort((a, b) => a - b), renumber = new Map();
  const views = [], parts = []; let offset = 0;
  for (const old of order) {
    const view = { ...json.bufferViews[old], buffer: 0, byteOffset: offset, byteLength: chunks[old].length };
    renumber.set(old, views.length); views.push(view); parts.push([offset, chunks[old]]); offset = align4(offset + chunks[old].length);
  }
  const out = new Uint8Array(offset);
  for (const [at, part] of parts) out.set(part, at);
  json.bufferViews = views;
  for (const a of json.accessors ?? []) if (a.bufferView != null) a.bufferView = renumber.get(a.bufferView);
  for (const im of json.images ?? []) if (im.bufferView != null) im.bufferView = renumber.get(im.bufferView);
  json.buffers = [{ byteLength: out.length }];
  return { bytes: writeGlb(json, out), report };
}

/** Pillow resize keeping the format; null when the image is already small enough. */
export function pillowResizer(python) {
  const dir = mkdtempSync(join(tmpdir(), 'glb-tex-'));
  const script = 'import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]);m=int(sys.argv[3])\nif max(im.size)<=m: sys.exit(3)\ns=m/max(im.size);im=im.resize((max(1,round(im.width*s)),max(1,round(im.height*s))),Image.LANCZOS)\nfmt=im.format or ("PNG" if sys.argv[1].endswith(".png") else "JPEG")\nim.save(sys.argv[2],format="PNG" if sys.argv[1].endswith(".png") else "JPEG",**({"optimize":True} if sys.argv[1].endswith(".png") else {"quality":90}))\n';
  const resize = (bytes, mimeType, max) => {
    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/jpeg' ? 'jpg' : null;
    if (!ext) return null;
    const input = join(dir, `in.${ext}`), output = join(dir, `out.${ext}`);
    writeFileSync(input, bytes);
    const run = spawnSync(python, ['-I', '-c', script, input, output, String(max)], { encoding: 'utf8' });
    if (run.status === 3) return null;
    if (run.status !== 0) throw new Error(`texture resize failed (${python}): ${run.error?.message ?? run.stderr}`);
    return new Uint8Array(readFileSync(output));
  };
  resize.dispose = () => rmSync(dir, { recursive: true, force: true });
  return resize;
}

if (process.argv[1]?.endsWith('optimize-glb.mjs')) {
  const [input, output, ...rest] = process.argv.slice(2);
  if (!input || !output) { console.error('usage: optimize-glb.mjs <in.glb> <out.glb> [--triangles N] [--error E] [--texture PX] [--flags Permissive] [--uv-weight W] [--python PATH]'); process.exit(2); }
  const option = (name, fallback) => { const i = rest.indexOf(`--${name}`); return i >= 0 ? rest[i + 1] : fallback; };
  const python = option('python', fileURLToPath(new URL('../../.venv/bin/python', import.meta.url)));
  const resizeImage = pillowResizer(python);
  try {
    const { bytes, report } = await optimizeGlb(readFileSync(input), { triangles: Number(option('triangles', 40000)), error: Number(option('error', 0.01)), texture: Number(option('texture', 2048)), resizeImage, flags: option('flags', '').split(',').filter(Boolean), uvWeight: Number(option('uv-weight', 1)) });
    writeFileSync(output, bytes);
    console.log(JSON.stringify({ input, output, ...report, mbBefore: +(readFileSync(input).length / 1048576).toFixed(2), mbAfter: +(bytes.length / 1048576).toFixed(2) }));
  } finally { resizeImage.dispose(); }
}
