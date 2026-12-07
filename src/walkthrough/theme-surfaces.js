// Surfaces a 집들이 theme changes on the regional structure models (catalog plans).
// Those models paint walls, ceiling and base with one material and carry no texture
// coordinates, so a wall tint would also darken the ceiling and a floor finish would have
// nothing to lay its planks on. Before the model is batched, walls get a material of their own
// and the living room and bedroom floors get plank coordinates in metres (x, z), which is what
// the floor finishes expect (src/walkthrough/finishes.js). Balcony, bathroom and utility floors
// stay as modelled.
import { BufferAttribute } from 'three';

export const WALL_MATERIAL = 'Regional wall';
const THEMED_FLOOR = /^Review \/ (living|bedroom) floor$/;

/** Returns how many wall meshes and floor meshes it changed (none on a second pass). */
export function prepareThemeSurfaces(model) {
  let wall = null, walls = 0, floors = 0;
  model.traverse((object) => {
    if (!object.isMesh || Array.isArray(object.material)) return;
    if (object.userData.component === 'wall' && object.material.name !== WALL_MATERIAL) {
      wall ??= Object.assign(object.material.clone(), { name: WALL_MATERIAL });
      object.material = wall;
      walls += 1;
    }
    if (object.userData.component === 'floor' && THEMED_FLOOR.test(object.material.name) && !object.geometry.attributes.uv) {
      const { position } = object.geometry.attributes, uv = new Float32Array(position.count * 2);
      for (let i = 0; i < position.count; i++) { uv[2 * i] = position.getX(i); uv[2 * i + 1] = position.getZ(i); }
      object.geometry.setAttribute('uv', new BufferAttribute(uv, 2));
      floors += 1;
    }
  });
  return { walls, floors };
}
