import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Mesh, BoxGeometry, SphereGeometry, Vector3 } from 'three';
import { Capsule } from 'three/addons/math/Capsule.js';
import { stagingAssets } from '../src/walkthrough/staging-assets.js';

// A walker 1.6 m tall with a 0.22 m body, standing at (x, z).
const body = (x, z) => new Capsule(new Vector3(x, 0.4, z), new Vector3(x, 1.4, z), 0.22);
// A piece of furniture whose mesh sits on the floor, centred on its group.
function piece(geometry, height) {
  const group = new Group(), mesh = new Mesh(geometry);
  mesh.position.y = height / 2; group.add(mesh);
  return group;
}
function setup() {
  const model = new Group();
  const staging = stagingAssets(model, { objects: {} });
  // A long low cabinet: 2 m along x, 0.4 m deep.
  staging.addTemplate('cabinet', { title: '수납장', group: piece(new BoxGeometry(2, 0.8, 0.4), 0.8), width: 2, depth: 0.4, height: 0.8 });
  return { model, staging };
}

test('walking collides with furniture where it stands now: after moving, turning, removing and restoring', () => {
  const { model, staging } = setup();
  const { item } = staging.place('cabinet', { id: 'added-1', x: 0, z: 0 });
  model.updateMatrixWorld(true); staging.rebuild(); // as the concept planner does after placing
  const hit = staging.capsuleIntersect(body(0, 0.3));
  assert.ok(hit, 'a body against the cabinet front is pushed back');
  assert.ok(hit.normal.z > 0.9 && hit.depth > 0.05 && hit.depth < 0.2, JSON.stringify(hit));
  assert.equal(staging.capsuleIntersect(body(0, 1)), false);
  assert.equal(staging.capsuleIntersect(body(0.9, 0.3)) !== false, true, 'the cabinet is 2 m wide');

  assert.equal(staging.move(item.id, { x: 3 }, { bounds_m: [-10, -10, 10, 10], polygon_m: [[-10, -10], [10, -10], [10, 10], [-10, 10]] }, true, true), null);
  assert.equal(staging.capsuleIntersect(body(0, 0.3)), false, 'nothing left where it stood');
  assert.ok(staging.capsuleIntersect(body(3, 0.3)), 'it blocks the way where it stands now');

  // Turned a quarter: now 2 m along z and 0.4 m along x.
  staging.move(item.id, { angle: Math.PI / 2 }, { bounds_m: [-10, -10, 10, 10], polygon_m: [[-10, -10], [10, -10], [10, 10], [-10, 10]] }, true, true);
  assert.ok(staging.capsuleIntersect(body(3, 0.9)), 'its long side now runs along z');
  assert.equal(staging.capsuleIntersect(body(3.9, 0)), false, 'and it is only 0.4 m deep along x');
  const side = staging.capsuleIntersect(body(3.3, 0));
  assert.ok(side && side.normal.x > 0.9, JSON.stringify(side));

  staging.remove(item.id);
  assert.equal(staging.capsuleIntersect(body(3.3, 0)), false, 'a removed piece does not block');
  staging.restore([{ id: 'added-1', kind: 'cabinet', x: -2, z: 0, angle: 0 }]);
  model.updateMatrixWorld(true);
  assert.ok(staging.capsuleIntersect(body(-2, 0.3)), 'a restored piece blocks again');
  assert.equal(staging.capsuleIntersect(body(3.3, 0)), false);
});

test('pieces flagged flat (rugs) and hidden pieces never block walking', () => {
  const { model, staging } = setup();
  const rug = piece(new BoxGeometry(2, 0.02, 2), 0.02);
  rug.traverse((o) => { if (o.isMesh) o.userData.collisionDisabled = true; });
  staging.addTemplate('rug', { title: '러그', group: rug, width: 2, depth: 2, height: 0.02 });
  staging.place('rug', { id: 'added-1', x: 0, z: 0 });
  const { item } = staging.place('cabinet', { id: 'added-2', x: 5, z: 0 });
  model.updateMatrixWorld(true); staging.rebuild();
  assert.equal(staging.capsuleIntersect(new Capsule(new Vector3(0, 0.01, 0), new Vector3(0, 1.4, 0), 0.22)), false);
  item.group.visible = false; staging.rebuild(); // as the concept planner hides pieces it drops
  assert.equal(staging.capsuleIntersect(body(5, 0.3)), false);
});

// 2026-12-08: every move, turn, removal or addition rebuilt one collision tree from every
// triangle of every piece in the home (6.7 s per edit with a 집들이 on 168C). Editing must not
// grow with the furniture's triangle count.
test('editing a heavy piece twenty times does not rebuild its collision geometry', () => {
  const { model, staging } = setup();
  staging.addTemplate('sculpture', { title: '조형물', group: piece(new SphereGeometry(0.5, 256, 128), 1), width: 1, depth: 1, height: 1 });
  const { item } = staging.place('sculpture', { id: 'added-9', x: 0, z: 0 });
  model.updateMatrixWorld(true); staging.rebuild();
  assert.ok(staging.capsuleIntersect(body(0, 0.6)), 'the sphere blocks');
  const room = { bounds_m: [-50, -50, 50, 50], polygon_m: [[-50, -50], [50, -50], [50, 50], [-50, 50]] };
  const start = performance.now();
  for (let i = 1; i <= 20; i++) {
    staging.move(item.id, { x: i, angle: i / 10 }, room, true, true);
    staging.capsuleIntersect(body(i, 0.6));
  }
  const elapsed = performance.now() - start;
  assert.ok(staging.capsuleIntersect(body(20, 0.6)), 'still blocks at its last spot');
  assert.ok(elapsed < 1000, `20 edits took ${elapsed.toFixed(0)} ms`);
});

// 2026-12-08: with collisions built on first use, entering 둘러보기 right after a 집들이 built
// every piece's tree in its first step (1–6 s). Placed pieces are prepared ahead, when idle.
test('placed pieces have their collision shapes ready before the first walk step', async () => {
  const { model, staging } = setup();
  staging.addTemplate('sculpture', { title: '조형물', group: piece(new SphereGeometry(0.5, 256, 128), 1), width: 1, depth: 1, height: 1 });
  staging.place('sculpture', { id: 'added-9', x: 0, z: 0 });
  model.updateMatrixWorld(true); staging.rebuild();
  await new Promise((resolve) => setTimeout(resolve, 3000));
  const start = performance.now();
  assert.ok(staging.capsuleIntersect(body(0, 0.6)), 'the sphere blocks');
  const elapsed = performance.now() - start;
  assert.ok(elapsed < 50, `the first walk step took ${elapsed.toFixed(0)} ms`);
});

// A piece with very many triangles (a woven cat tower) blocks walking by its parts' boxes: its
// exact tree took 1.6 s to build, one long freeze, for a body 22 cm wide that cannot slip into
// the weave anyway.
test('a very heavy piece blocks walking by its boxes and is ready at once', () => {
  const { model, staging } = setup();
  staging.addTemplate('tower', { title: '캣타워', group: piece(new SphereGeometry(0.5, 512, 256), 1), width: 1, depth: 1, height: 1 });
  staging.place('tower', { id: 'added-7', x: 0, z: 0 });
  model.updateMatrixWorld(true);
  const start = performance.now();
  const hit = staging.capsuleIntersect(body(0, 0.6));
  const elapsed = performance.now() - start;
  assert.ok(hit && hit.normal.z > 0.9, JSON.stringify(hit));
  assert.equal(staging.capsuleIntersect(body(0, 0.8)), false, 'clear of the box');
  assert.ok(elapsed < 100, `building its collision took ${elapsed.toFixed(0)} ms`);
});

// 2026-12-13 (iPad): a piece's whole collision tree was built in one idle callback — up to 1.9 s
// of main thread on an iPad-speed CPU while the user's first orbit or walk began. The build is now
// done a few milliseconds at a time; no single timer callback may hold the thread for long.
function timeCallbacks() {
  const durations = [], original = globalThis.setTimeout, originalIdle = globalThis.requestIdleCallback;
  const timed = (callback) => (...args) => { const start = performance.now(); try { return callback(...args); } finally { durations.push(performance.now() - start); } };
  globalThis.setTimeout = (callback, ms, ...rest) => original(timed(callback), ms, ...rest);
  if (originalIdle) globalThis.requestIdleCallback = (callback, options) => originalIdle(timed(callback), options);
  return { durations, restore() { globalThis.setTimeout = original; if (originalIdle) globalThis.requestIdleCallback = originalIdle; } };
}
const sculpture = () => piece(new SphereGeometry(0.5, 256, 128), 1); // 65,280 triangles: an exact tree

test('collision shapes are prepared in short slices, and the first walk step then finds them ready', async () => {
  const { model, staging } = setup();
  staging.addTemplate('sculpture', { title: '조형물', group: sculpture(), width: 1, depth: 1, height: 1 });
  staging.addTemplate('urn', { title: '항아리', group: piece(new SphereGeometry(0.4, 200, 120), 0.8), width: 0.8, depth: 0.8, height: 0.8 });
  staging.place('sculpture', { id: 'added-1', x: 0, z: 0 });
  staging.place('urn', { id: 'added-2', x: 3, z: 0 });
  model.updateMatrixWorld(true);
  const timer = timeCallbacks();
  try {
    staging.rebuild();
    await staging.whenPrepared();
  } finally { timer.restore(); }
  // A slice works ~5 ms; 50 ms leaves room for other test files running at the same time (one
  // piece built in one go took ~450 ms here).
  const longest = Math.max(...timer.durations);
  assert.ok(longest < 50, `the longest slice took ${longest.toFixed(0)} ms`);
  assert.ok(timer.durations.length > 20, `the work was split into ${timer.durations.length} slices`);
  assert.deepEqual(staging.inspectCollision(), { ready: 2, waiting: 0 });
  const start = performance.now();
  assert.ok(staging.capsuleIntersect(body(0, 0.6)), 'the sculpture blocks');
  assert.ok(staging.capsuleIntersect(body(3, 0.55)), 'the urn blocks');
  assert.equal(staging.capsuleIntersect(body(1.5, 0)), false, 'between them is free');
  assert.ok(performance.now() - start < 50);
});

// While a finger or the mouse is down (an orbit, a walk), preparation waits; it goes on after.
test('collision preparation pauses while the user is touching the screen', async () => {
  let touching = true;
  const model = new Group();
  const staging = stagingAssets(model, { objects: {} }, { busy: () => touching });
  staging.addTemplate('sculpture', { title: '조형물', group: sculpture(), width: 1, depth: 1, height: 1 });
  staging.place('sculpture', { id: 'added-1', x: 0, z: 0 });
  model.updateMatrixWorld(true); staging.rebuild();
  await new Promise((resolve) => setTimeout(resolve, 600));
  assert.deepEqual(staging.inspectCollision(), { ready: 0, waiting: 1 }, 'nothing is built while touching');
  touching = false;
  await staging.whenPrepared();
  assert.deepEqual(staging.inspectCollision(), { ready: 1, waiting: 0 });
});

// The first walk step only needs the pieces the walker can reach: a far piece's tree is not built
// then (every visible piece's tree used to be built in that one step).
test('a walk step builds collision only for pieces within reach', () => {
  const { model, staging } = setup();
  staging.addTemplate('sculpture', { title: '조형물', group: sculpture(), width: 1, depth: 1, height: 1 });
  staging.place('cabinet', { id: 'added-1', x: 0, z: 0 });
  staging.place('sculpture', { id: 'added-2', x: 8, z: 0 });
  model.updateMatrixWorld(true);
  const start = performance.now();
  const hit = staging.capsuleIntersect(body(0, 0.3));
  assert.ok(hit && hit.normal.z > 0.9, JSON.stringify(hit));
  assert.ok(performance.now() - start < 50, 'the far sculpture is not built for this step');
  assert.deepEqual(staging.inspectCollision(), { ready: 1, waiting: 1 });
  assert.ok(staging.capsuleIntersect(body(8, 0.6)), 'walking up to it still collides');
});
