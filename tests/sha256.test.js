import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { sha256Hex } from '../src/walkthrough/sha256.js';
import { CATALOG_FURNITURE, decodeCatalogFurniture } from '../src/walkthrough/catalog-furniture.js';
import { decodeGeneratedModel } from '../src/walkthrough/generated-furniture.js';
import { generatedFixture } from './fixtures/generated-asset.js';

// A tablet that opens the dev server at http://<LAN IP>:5173 is not a secure context, so
// crypto.subtle is undefined there. `subtle: null` forces the same path here.
const noSubtle = { subtle: null };
const text = value => new TextEncoder().encode(value);

// FIPS 180-2 / NIST published vectors (literal, independent of any implementation here).
const VECTORS = [
  ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
  ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
  ['abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq', '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'],
  ['abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu',
    'cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1'],
];

test('pure-JS SHA-256 matches the published FIPS 180-2 vectors when crypto.subtle is missing', async () => {
  for (const [input, digest] of VECTORS) assert.equal(await sha256Hex(text(input), noSubtle), digest, JSON.stringify(input));
  assert.equal(await sha256Hex(new Uint8Array(1_000_000).fill(0x61), noSubtle),
    'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0');
});

test('pure-JS SHA-256 handles every padding boundary (0-200 bytes) like node:crypto', async () => {
  const bytes = Uint8Array.from({ length: 200 }, (_, i) => (i * 131 + 7) & 255);
  for (let length = 0; length <= 200; length++) {
    const slice = bytes.slice(0, length);
    assert.equal(await sha256Hex(slice, noSubtle), createHash('sha256').update(slice).digest('hex'), `length ${length}`);
  }
});

test('ArrayBuffer and offset views hash only the viewed bytes', async () => {
  const whole = text('xxabcyy');
  const view = whole.subarray(2, 5);
  const expected = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  assert.equal(await sha256Hex(view, noSubtle), expected);
  assert.equal(await sha256Hex(new DataView(whole.buffer, 2, 3), noSubtle), expected);
  assert.equal(await sha256Hex(text('abc').buffer, noSubtle), expected);
  // The secure-context path gets the same viewed bytes, not the whole backing buffer.
  assert.equal(await sha256Hex(view), expected);
});

test('crypto.subtle is used when present', async () => {
  let called = 0;
  const subtle = { digest: async (algorithm, data) => { called++; assert.equal(algorithm, 'SHA-256'); return new Uint8Array(32).fill(1).buffer; } };
  assert.equal(await sha256Hex(text('abc'), { subtle }), '01'.repeat(32));
  assert.equal(called, 1);
});

async function withoutSubtle(run) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  Object.defineProperty(globalThis, 'crypto', { value: { getRandomValues: globalThis.crypto.getRandomValues.bind(globalThis.crypto) }, configurable: true });
  try { return await run(); } finally { Object.defineProperty(globalThis, 'crypto', descriptor); }
}

test('registered furniture GLBs still verify (and still reject corruption) without crypto.subtle', async () => {
  const asset = CATALOG_FURNITURE[0];
  const data = readFileSync(new URL('../assets/furniture/cc0/modern-arm-chair-01/model.glb', import.meta.url));
  const bytes = () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  const parsed = { parseAsync: async () => { const { Group, Mesh, BoxGeometry } = await import('three');
    const d = asset.dimensions_m, scene = new Group(); scene.add(new Mesh(new BoxGeometry(d.width, d.height, d.depth))); return { scene }; } };
  await withoutSubtle(async () => {
    assert.equal(globalThis.crypto.subtle, undefined);
    assert.ok(await decodeCatalogFurniture(asset.id, bytes(), parsed));
    const corrupted = bytes(); new Uint8Array(corrupted)[corrupted.byteLength - 20] ^= 1;
    await assert.rejects(decodeCatalogFurniture(asset.id, corrupted, parsed), /해시/);
    const generated = generatedFixture();
    const buffer = generated.bytes.buffer.slice(generated.bytes.byteOffset, generated.bytes.byteOffset + generated.bytes.byteLength);
    assert.ok(await decodeGeneratedModel(generated.asset, buffer));
    await assert.rejects(decodeGeneratedModel({ ...generated.asset, model_sha256: '0'.repeat(64) }, buffer), /해시/);
  });
});
