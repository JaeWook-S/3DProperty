import { Object3D } from 'three';
import { runInSlices, userBusy, WAIT } from './background-work.js';

// Shader and texture warm-up (2026-12-13, iPad). Three.js compiles a material's shader and uploads
// its textures the first time it is drawn, and again for each new lighting setup: 둘러보기 lights the
// home with area lights, AgX and the outdoor sky, the plan with point lights and a clipping plane.
// So after a 집들이 the first walk compiled ~22 shaders in one frame (3.5 s on an iPad-speed CPU)
// and a first orbit uploaded the textures of pieces that had been off screen.
//
// This compiles, while the page is idle and a few milliseconds at a time, what the home will
// draw in the views the user can reach next (the current one first, then 둘러보기 and 인테리어),
// waits for each new shader to finish (KHR_parallel_shader_compile where available), and
// uploads the textures those materials use. It touches only what is already in the scene.

/** A list of objects handed to renderer.compile() as if it were a scene graph. */
class ObjectList extends Object3D {
  constructor(objects) { super(); this.objects = objects; }
  traverse(callback) { for (const object of this.objects) callback(object); }
  traverseVisible() {}
}
const drawable = (object) => object.isMesh || object.isPoints || object.isLine || object.isSprite;
const materialsOf = (object) => (Array.isArray(object.material) ? object.material : object.material ? [object.material] : []);
// Program variants depend on the object as well as the material (instancing, skinning, attributes).
const signature = (object, material) => {
  const geometry = object.geometry ?? {};
  return `${material.uuid}|${object.isInstancedMesh ? 'i' : ''}${object.isBatchedMesh ? 'b' : ''}${object.isSkinnedMesh ? 's' : ''}|${Object.keys(geometry.attributes ?? {}).join()}|${Object.keys(geometry.morphAttributes ?? {}).join()}`;
};

/**
 * renderer, scene, camera: the viewer's. views(): the views to prepare, most urgent first, each
 * { id, roots: [Object3D], enter(fn) } where enter runs fn with the scene set up as that view
 * renders it (lights, tone mapping, clipping) and puts everything back before returning.
 */
export function createPrewarm({ renderer, scene, camera, views, busy = userBusy, slice = 5 }) {
  const compiled = new Map(); // view id → Set of signatures compiled for it
  let running = null, again = false, stats = { compiled: 0, programs: 0, textures: 0, runs: 0 };

  function* visibleDrawables(roots) {
    const stack = [...roots].reverse(), found = [];
    let count = 0;
    while (stack.length) {
      const object = stack.pop();
      if (!object.visible && !roots.includes(object)) continue;
      if (drawable(object)) found.push(object);
      for (let i = object.children.length - 1; i >= 0; i--) stack.push(object.children[i]);
      if (++count % 400 === 0) yield;
    }
    return found;
  }
  function* work() {
    const textures = new Set();
    for (const view of views()) {
      const done = compiled.get(view.id) ?? new Set();
      compiled.set(view.id, done);
      const objects = yield* visibleDrawables(view.roots);
      const pending = [];
      for (const object of objects) for (const material of materialsOf(object)) {
        for (const key in material) { const value = material[key]; if (value?.isTexture && !value.isRenderTargetTexture) textures.add(value); }
        const key = signature(object, material);
        if (!done.has(key)) { done.add(key); pending.push(object); }
      }
      // A few objects per compile call; each new shader is then finished on its own step.
      for (let i = 0; i < pending.length; i += 8) {
        const before = new Set(renderer.info.programs), chunk = pending.slice(i, i + 8);
        view.enter(() => renderer.compile(new ObjectList(chunk), camera, scene));
        stats.compiled += chunk.length;
        // The view's lighting binds textures of its own (the area lights' lookup tables).
        for (const object of chunk) for (const material of materialsOf(object)) {
          const uniforms = renderer.properties.get(material).uniforms ?? {};
          for (const name in uniforms) { const value = uniforms[name]?.value; if (value?.isTexture && !value.isRenderTargetTexture) textures.add(value); }
        }
        yield;
        for (const program of renderer.info.programs) {
          if (before.has(program)) continue;
          while (!program.isReady()) yield WAIT;
          program.getUniforms(); // the first use: waits for the link if the browser compiles synchronously
          stats.programs++;
          yield;
        }
      }
    }
    for (const texture of textures) {
      if (!(texture.version > 0) || !texture.image) continue;
      if (renderer.properties.get(texture).__version === texture.version) continue;
      renderer.initTexture(texture);
      stats.textures++;
      yield;
    }
  }
  function start() {
    again = false; stats.runs++;
    running = runInSlices(work(), { busy, slice }).catch((error) => { console.warn('Shader warm-up stopped:', error); })
      .then(() => { running = null; if (again) start(); });
  }
  return {
    /** Something new is in the scene (a home, a 집들이, furniture): warm up what it will draw. */
    request() { if (running) again = true; else start(); },
    /** Resolves when nothing is left to warm up. */
    async whenWarm() { while (running) await running; },
    inspect: () => ({ running: Boolean(running), ...stats }),
  };
}
