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
const now = () => performance.now();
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
  const gl = renderer.getContext(), parallel = renderer.extensions.has('KHR_parallel_shader_compile');
  let pace = 50; // ms a shader is given on the GPU before its first use (adapts to the GPU)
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
  // Work spans many slices: anything removed from the scene meanwhile (and maybe disposed) is
  // skipped, so a warm-up never brings a disposed material or texture back to the GPU.
  const attached = (object) => { let top = object; while (top.parent) top = top.parent; return top === scene; };
  // Uploads the textures the given objects' materials use (and `extra`), one per step.
  function* upload(objects, extra = []) {
    const textures = new Set(extra);
    for (const object of objects) {
      if (!attached(object)) continue;
      for (const material of materialsOf(object)) for (const key in material) { const value = material[key]; if (value?.isTexture && !value.isRenderTargetTexture) textures.add(value); }
    }
    yield;
    for (const texture of textures) {
      if (!(texture.version > 0) || !texture.image) continue;
      if (renderer.properties.get(texture).__version === texture.version) continue;
      renderer.initTexture(texture);
      stats.textures++;
      yield;
    }
  }
  // The current view first, its shaders and then its textures (pieces off screen come into view
  // with the first orbit), then the views the user can open next, then their textures.
  function* work() {
    const drawn = [], lightTextures = new Set();
    for (const [index, view] of views().entries()) {
      const done = compiled.get(view.id) ?? new Set();
      compiled.set(view.id, done);
      const objects = yield* visibleDrawables(view.roots);
      drawn.push(...objects);
      const pending = [];
      for (const object of objects) for (const material of materialsOf(object)) {
        const key = signature(object, material);
        if (!done.has(key)) { done.add(key); pending.push(object); }
      }
      // One object per compile call, so at most one new shader is ever waiting on the GPU: a GPU
      // that compiles in order (without KHR_parallel_shader_compile, or one process for all drawing)
      // would otherwise hold the user's next frames behind a whole batch of compiles.
      for (const object of pending) {
        if (!attached(object)) continue;
        const before = new Set(renderer.info.programs);
        view.enter(() => renderer.compile(new ObjectList([object]), camera, scene));
        stats.compiled++;
        // The view's lighting binds textures of its own (the area lights' lookup tables).
        for (const material of materialsOf(object)) {
          const uniforms = renderer.properties.get(material).uniforms ?? {};
          for (const name in uniforms) { const value = uniforms[name]?.value; if (value?.isTexture && !value.isRenderTargetTexture) lightTextures.add(value); }
        }
        const fresh = renderer.info.programs.filter((program) => !before.has(program));
        if (fresh.length) gl.flush();
        for (const program of fresh) {
          // Finish it (its first use reads the linked program) once the GPU reports it compiled
          // (KHR_parallel_shader_compile). Without that the first use waits for the GPU, so first
          // wait about as long as the last shader took, while the GPU compiles in its own process.
          const readyAt = now() + pace;
          while (parallel ? !program.isReady() : now() < readyAt) yield WAIT;
          const start = now();
          program.getUniforms();
          const blocked = now() - start;
          pace = blocked > 2 ? Math.min(1000, pace + blocked) : Math.max(16, pace * 0.8);
          stats.programs++;
        }
        yield;
      }
      if (index === 0) yield* upload(objects);
    }
    // The other views' textures, from what is still in the scene now.
    yield* upload(drawn, lightTextures);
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
