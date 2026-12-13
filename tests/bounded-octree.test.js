import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Mesh, BoxGeometry, SphereGeometry, TorusKnotGeometry, Vector3 } from 'three';
import { BoundedOctree } from '../src/walkthrough/bounded-octree.js';
import { moveWithCollisions, canStand } from '../src/walkthrough/movement.js';

test('dense coplanar architectural geometry respects depth budget and still blocks the body', () => {
  const scene = new Group();
  const wall = new Mesh(new BoxGeometry(4, 2.7, 0.04, 32, 32, 1));
  wall.position.set(0, 1.35, -1); scene.add(wall);
  const tree = new BoundedOctree(); tree.maxLevel = 4;
  tree.fromGraphNode(scene);
  let depth = 0, nodes = 0;
  const inspect = (node, d = 0) => { depth = Math.max(depth, d); nodes++; node.subTrees.forEach((child) => inspect(child, d + 1)); };
  inspect(tree);
  assert.ok(depth <= 4); assert.ok(nodes < 5000);
  const player = new Vector3(0, 1.6, 0);
  moveWithCollisions(tree, player, new Vector3(0, 0, -2));
  assert.ok(player.z > -0.77 && player.z < -0.7);
  assert.ok(canStand(tree, player));
});

// 2026-12-13: furniture collision trees are built a few milliseconds at a time (buildSteps). The
// stepwise build must give exactly the tree the one-shot build gives.
test('a tree built step by step is the same tree as one built at once', () => {
  const scene = new Group();
  const knot = new Mesh(new TorusKnotGeometry(0.6, 0.2, 120, 16)); knot.position.set(1, 0.8, 0); knot.rotation.set(0.3, 0.5, 0); scene.add(knot);
  const ball = new Mesh(new SphereGeometry(0.4, 40, 20).toNonIndexed()); ball.position.set(-1, 0.4, 0.5); scene.add(ball);
  const shape = (tree) => { const out = []; const walk = (node, depth) => { out.push([depth, node.triangles.length, node.box?.min.toArray().map((v) => v.toFixed(6)).join(), node.triangles.map((t) => t.a.x.toFixed(6)).join()]); node.subTrees.forEach((child) => walk(child, depth + 1)); }; walk(tree, 0); return JSON.stringify(out); };
  const once = new BoundedOctree().fromGraphNode(scene);
  const stepped = new BoundedOctree(), steps = stepped.buildSteps(scene);
  let yields = 0; while (!steps.next().done) yields++;
  assert.ok(yields > 10, `the build yields along the way (${yields})`);
  assert.equal(shape(stepped), shape(once));
  assert.equal(stepped.bounds.min.toArray().join(), once.bounds.min.toArray().join());
});
