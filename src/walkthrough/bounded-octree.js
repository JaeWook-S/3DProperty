import { Box3, Triangle, Vector3 } from 'three';
import { Octree } from 'three/addons/math/Octree.js';

// Architectural meshes combine very large walls with tiny beveled fittings.
// Bounding the broad-phase depth avoids duplicating those wall triangles down
// microscopic cells. Exact triangle/capsule tests remain Three.js's originals.
// r186's Octree.split creates children with default limits; enforce the limits
// through the recursion here rather than only setting them on the root.
export class BoundedOctree extends Octree {
  constructor(box) {
    super(box);
    this.maxLevel = 7;
    this.trianglesPerLeaf = 32;
  }
  split(level = 0) {
    const splitNode = (node, depth) => {
      const half = node.box.getSize(new Vector3()).multiplyScalar(0.5);
      const children = [];
      for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 2; z++) {
        const min = node.box.min.clone().add(new Vector3(x, y, z).multiply(half));
        children.push(new Octree(new Box3(min, min.clone().add(half))));
      }
      for (const triangle of node.triangles) {
        for (const child of children) if (child.box.intersectsTriangle(triangle)) child.triangles.push(triangle);
      }
      node.triangles.length = 0;
      node.subTrees.length = 0;
      for (const child of children) {
        if (!child.triangles.length) continue;
        if (child.triangles.length > this.trianglesPerLeaf && depth + 1 < this.maxLevel) splitNode(child, depth + 1);
        node.subTrees.push(child);
      }
    };
    splitNode(this, level);
    return this;
  }
  /**
   * fromGraphNode() in small steps (2026-12-13): a generator that yields every few hundred
   * triangles, so a caller can build a furniture piece's tree a few milliseconds at a time on a
   * slow tablet instead of in one long task. Draining it gives exactly the tree fromGraphNode()
   * gives (same triangles in the same order, same nodes); indexed geometry is read through its
   * index instead of a non-indexed copy.
   */
  *buildSteps(group) {
    group.updateWorldMatrix(true, true);
    const meshes = [];
    group.traverse((object) => { if (object.isMesh === true && this.layers.test(object.layers)) meshes.push(object); });
    let count = 0;
    for (const mesh of meshes) {
      const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.index;
      const vertices = index ? index.count : position.count, at = index ? (i) => index.getX(i) : (i) => i;
      for (let i = 0; i + 2 < vertices; i += 3) {
        const a = new Vector3().fromBufferAttribute(position, at(i)).applyMatrix4(mesh.matrixWorld);
        const b = new Vector3().fromBufferAttribute(position, at(i + 1)).applyMatrix4(mesh.matrixWorld);
        const c = new Vector3().fromBufferAttribute(position, at(i + 2)).applyMatrix4(mesh.matrixWorld);
        this.addTriangle(new Triangle(a, b, c));
        if (++count % 256 === 0) yield;
      }
    }
    this.calcBox();
    // split() without recursion: each node is divided in turn; children join their parent's
    // subTrees in the same order as the recursive split, so the tree is the same.
    const queue = [[this, 0]];
    while (queue.length) {
      const [node, depth] = queue.pop();
      const half = node.box.getSize(new Vector3()).multiplyScalar(0.5);
      const children = [];
      for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 2; z++) {
        const min = node.box.min.clone().add(new Vector3(x, y, z).multiply(half));
        children.push(new Octree(new Box3(min, min.clone().add(half))));
      }
      for (const triangle of node.triangles) {
        for (const child of children) if (child.box.intersectsTriangle(triangle)) child.triangles.push(triangle);
        if (++count % 32 === 0) yield;
      }
      node.triangles.length = 0;
      node.subTrees.length = 0;
      for (const child of children) {
        if (!child.triangles.length) continue;
        if (child.triangles.length > this.trianglesPerLeaf && depth + 1 < this.maxLevel) queue.push([child, depth + 1]);
        node.subTrees.push(child);
      }
    }
    return this;
  }
}
