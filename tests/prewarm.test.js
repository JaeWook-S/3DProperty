import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Scene, Texture } from 'three';
import { createPrewarm } from '../src/walkthrough/prewarm.js';

// The shader and texture warm-up (src/walkthrough/prewarm.js) against a stand-in renderer that
// records what it is asked to compile and upload: each material once per view, only what is
// drawn, nothing while the user is touching the screen, nothing that has left the scene.
function fakeRenderer() {
  const compiled = [], uploaded = [], programs = [], properties = new Map(), keys = new Set();
  return {
    compiled, uploaded,
    info: { programs },
    extensions: { has: () => false },
    getContext: () => ({ flush() {} }),
    properties: { get: (object) => { if (!properties.has(object)) properties.set(object, {}); return properties.get(object); } },
    compile(list, camera, scene) {
      for (const object of list.objects) {
        compiled.push([scene.userData.view, object.name]);
        const key = `${scene.userData.view}|${object.material.uuid}`;
        if (!keys.has(key)) { keys.add(key); programs.push({ isReady: () => true, getUniforms() { this.used = true; } }); }
      }
    },
    initTexture(texture) { uploaded.push(texture.name); this.properties.get(texture).__version = texture.version; },
  };
}
function home() {
  const scene = new Scene(), model = new Group(), wood = new MeshStandardMaterial(), map = new Texture({ width: 4, height: 4 });
  map.name = 'oak'; map.needsUpdate = true; wood.map = map;
  const piece = (name, material = wood) => { const mesh = new Mesh(new BoxGeometry(), material); mesh.name = name; model.add(mesh); return mesh; };
  piece('table'); piece('chair');
  const lamp = piece('lamp', new MeshStandardMaterial());
  const rug = piece('rug', new MeshStandardMaterial()); rug.visible = false;
  scene.add(model);
  return { scene, model, lamp, rug };
}
const views = (scene, model, ids = ['plan', 'walk']) => () => ids.map((id) => ({ id, roots: [model], enter: (fn) => { scene.userData.view = id; try { return fn(); } finally { delete scene.userData.view; } } }));

test('each drawn material is compiled once per view, and its textures uploaded once', async () => {
  const { scene, model } = home(), renderer = fakeRenderer();
  const prewarm = createPrewarm({ renderer, scene, camera: null, views: views(scene, model), busy: () => false });
  prewarm.request(); await prewarm.whenWarm();
  // table and chair share one material: one of them stands for both; the hidden rug is not drawn.
  assert.deepEqual(renderer.compiled.map(([view]) => view), ['plan', 'plan', 'walk', 'walk']);
  assert.ok(renderer.compiled.every(([, name]) => name !== 'rug'));
  assert.ok(renderer.info.programs.every((program) => program.used), 'each new shader is finished (first use) in the background');
  assert.deepEqual(renderer.uploaded, ['oak']);
  prewarm.request(); await prewarm.whenWarm();
  assert.equal(renderer.compiled.length, 4, 'nothing new: nothing compiled again');
  assert.deepEqual(renderer.uploaded, ['oak']);
});

test('nothing is compiled while the user is touching the screen', async () => {
  const { scene, model } = home(), renderer = fakeRenderer();
  let touching = true;
  const prewarm = createPrewarm({ renderer, scene, camera: null, views: views(scene, model), busy: () => touching });
  prewarm.request();
  await new Promise((resolve) => setTimeout(resolve, 400));
  assert.deepEqual(renderer.compiled, []);
  touching = false;
  await prewarm.whenWarm();
  assert.equal(renderer.compiled.length, 4);
});

// The warm-up spans many slices; a piece removed meanwhile (its material maybe disposed) must not
// be compiled or have its textures uploaded, which would bring it back to the GPU.
test('what leaves the scene before its turn is not compiled or uploaded', async () => {
  const scene = new Scene(), model = new Group(), renderer = fakeRenderer();
  for (let i = 0; i < 6; i++) { const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial()); mesh.name = `piece-${i}`; model.add(mesh); }
  const bulb = new Texture({ width: 2, height: 2 }); bulb.name = 'bulb'; bulb.needsUpdate = true;
  const lamp = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ emissiveMap: bulb })); lamp.name = 'lamp'; model.add(lamp);
  scene.add(model);
  let slices = 0;
  // One step per slice: the first compiles the first piece, then the lamp is removed.
  const prewarm = createPrewarm({ renderer, scene, camera: null, views: views(scene, model, ['plan']), busy: () => { if (++slices === 2) model.remove(lamp); return false; }, slice: 0 });
  prewarm.request(); await prewarm.whenWarm();
  assert.deepEqual(renderer.compiled.map(([, name]) => name), ['piece-0', 'piece-1', 'piece-2', 'piece-3', 'piece-4', 'piece-5']);
  assert.deepEqual(renderer.uploaded, []);
});

// A GPU that compiles in order (no KHR_parallel_shader_compile, or one process for all drawing)
// would hold the user's next frames behind every shader handed to it: hand it one at a time.
test('at most one new shader is waiting on the GPU at a time', async () => {
  const scene = new Scene(), model = new Group(), renderer = fakeRenderer();
  for (let i = 0; i < 6; i++) { const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial()); mesh.name = `piece-${i}`; model.add(mesh); }
  scene.add(model);
  let waiting = 0, most = 0;
  const compile = renderer.compile.bind(renderer);
  renderer.compile = (list, camera, target) => {
    const before = renderer.info.programs.length;
    compile(list, camera, target);
    for (const program of renderer.info.programs.slice(before)) {
      waiting++; most = Math.max(most, waiting);
      const use = program.getUniforms;
      program.getUniforms = function () { waiting--; return use.call(this); };
    }
  };
  const prewarm = createPrewarm({ renderer, scene, camera: null, views: views(scene, model, ['plan']), busy: () => false });
  prewarm.request(); await prewarm.whenWarm();
  assert.equal(renderer.info.programs.length, 6);
  assert.equal(most, 1);
});

// Pieces off screen when a 집들이 is applied come into view with the first orbit: the current
// view's textures go up before the shaders of the views the user may open later.
test("the current view's textures are uploaded before the next view's shaders", async () => {
  const { scene, model } = home(), renderer = fakeRenderer(), events = [];
  const compile = renderer.compile.bind(renderer), upload = renderer.initTexture.bind(renderer);
  renderer.compile = (list, camera, target) => { events.push(`compile ${target.userData.view}`); compile(list, camera, target); };
  renderer.initTexture = (texture) => { events.push(`upload ${texture.name}`); upload(texture); };
  const prewarm = createPrewarm({ renderer, scene, camera: null, views: views(scene, model), busy: () => false });
  prewarm.request(); await prewarm.whenWarm();
  assert.ok(events.indexOf('upload oak') >= 0 && events.indexOf('upload oak') < events.indexOf('compile walk'), events.join(', '));
});
