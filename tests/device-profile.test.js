import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TOUCH_QUERY, isTouchDevice, tourAssetSet, defaultQuality, initialQuality } from '../src/mobile/device-profile.js';
import { TOUR_MODELS, TOUR_PARTS, loadTourFurniture, tourFurnitureLoaded, tourModelUrl } from '../src/concepts/tour-furniture.js';
import { buildViewerUrl } from '../apps/web/src/viewer-url.js';

// A window whose matchMedia answers only the touch-tablet query (iPad: no hover, coarse pointer).
const screen = (touch) => ({ matchMedia: (query) => ({ matches: touch && query === TOUCH_QUERY, media: query }) });

test('a touch tablet or phone is a device with no hover and a coarse pointer; anything else is a laptop', () => {
  assert.equal(TOUCH_QUERY, '(hover: none) and (pointer: coarse)');
  assert.equal(isTouchDevice(screen(true)), true);
  assert.equal(isTouchDevice(screen(false)), false);
  assert.equal(isTouchDevice({}), false, 'no matchMedia (node, old browsers): laptop');
});

test('touch devices get the mobile 집들이 GLBs, laptops the full ones; ?assets= overrides either way', () => {
  assert.equal(tourAssetSet({ search: '', touch: true }), 'mobile');
  assert.equal(tourAssetSet({ search: '', touch: false }), 'full');
  assert.equal(tourAssetSet({ search: '?assets=mobile', touch: false }), 'mobile');
  assert.equal(tourAssetSet({ search: '?studio=1&assets=full', touch: true }), 'full');
  assert.equal(tourAssetSet({ search: '?assets=bogus', touch: true }), 'mobile');
});

test('touch devices start at light quality, laptops at balanced; a valid ?quality= is kept', () => {
  assert.equal(defaultQuality({ touch: true }), 'light');
  assert.equal(defaultQuality({ touch: false }), 'balanced');
  for (const touch of [true, false]) {
    for (const quality of ['light', 'balanced', 'high', 'ultra']) assert.equal(initialQuality(new URLSearchParams({ quality }), { touch }), quality);
    assert.equal(initialQuality(new URLSearchParams(), { touch }), touch ? 'light' : 'balanced');
    assert.equal(initialQuality(new URLSearchParams({ quality: 'max' }), { touch }), touch ? 'light' : 'balanced');
  }
});

test('the map web writes the device default quality into the viewer URL (light on a tablet, balanced on a laptop)', () => {
  assert.equal(new URL(buildViewerUrl('http://127.0.0.1:5173/', 'basic')).searchParams.get('quality'), 'balanced');
  assert.equal(new URL(buildViewerUrl('http://127.0.0.1:5173/', 'basic', { quality: defaultQuality({ touch: true }) })).searchParams.get('quality'), 'light');
  const original = globalThis.matchMedia;
  globalThis.matchMedia = screen(true).matchMedia;
  try { assert.equal(new URL(buildViewerUrl('http://127.0.0.1:5173/', 'basic')).searchParams.get('quality'), 'light'); }
  finally { if (original) globalThis.matchMedia = original; else delete globalThis.matchMedia; }
});

test('every set model and part loads from its .mobile.glb sibling with the mobile set, else its own file', async () => {
  for (const definition of [...Object.values(TOUR_MODELS), ...Object.values(TOUR_PARTS)]) {
    assert.equal(await tourModelUrl(definition, 'mobile'), definition.url.replace(/\.glb$/, '.mobile.glb'));
    assert.equal(await tourModelUrl(definition, 'full'), definition.url);
  }
});

test('with the mobile set the loader fetches <name>.mobile.glb, never the full file', async () => {
  const gltf = new GLTFLoader();
  gltf.register(() => ({ name: 'test-image-placeholder', loadTexture: async () => new Texture() }));
  const fetched = [];
  const loader = { async loadAsync(url) { fetched.push(url); const b = readFileSync(new URL(url)); return gltf.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); } };
  await loadTourFurniture(loader, ['cmPetBed', 'mwSideTable'], { assets: 'mobile' });
  assert.deepEqual(fetched.map((url) => fileURLToPath(url).split('/house-tours/')[1]).sort(), ['common/petbed.mobile.glb', 'mountain-white/small_black_side_table.mobile.glb']);
  assert.equal(tourFurnitureLoaded(['cmPetBed', 'mwSideTable']), true);
  await loadTourFurniture(loader, ['cmCrib'], { assets: 'full' });
  assert.equal(fileURLToPath(fetched.at(-1)).split('/house-tours/')[1], 'common/crib.glb');
});
