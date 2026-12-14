import test from 'node:test';
import assert from 'node:assert/strict';
import { corners, overlap, placementError } from '../src/walkthrough/layout.js';
test('meter footprints rotate without resizing and reject wall crossing',()=>{
 const box={id:'a',x:2,z:2,width:2,depth:1,angle:Math.PI/2};
 const c=corners(box);assert.ok(Math.abs(Math.max(...c.map(p=>p[0]))-2.5)<1e-9);
 assert.equal(placementError(box,{bounds_m:[0,0,4,4]},[],[]),null);
 assert.match(placementError({...box,x:.1},{bounds_m:[0,0,4,4]},[],[]),/공간 안/);
 assert.ok(overlap(box,{...box,id:'b',z:2.5}));
 assert.equal(overlap(box,{...box,id:'b',x:3.5}),false);
});

// 2026-12-14: pieces can be raised (y) or hang at their modeled height (base): a frame on the wall over a sofa,
// a pendant over a table. They clash only with what is at their height.
test('raised pieces clash only with pieces at the same height and do not narrow a passage', async () => {
  const { placementWarnings } = await import('../src/walkthrough/layout.js');
  const room = { bounds_m: [0, 0, 6, 6] };
  const sofa = { id: 'sofa', x: 3, z: 1, width: 2.4, depth: 0.9, height: 0.8, angle: 0 };
  const frame = { id: 'frame', x: 3, z: 0.6, width: 1.0, depth: 0.04, height: 0.7, angle: 0, y: 1.2 };
  const pendant = { id: 'pendant', x: 3, z: 3, width: 0.4, depth: 0.4, height: 0.9, angle: 0, base: 1.6 };
  const table = { id: 'table', x: 3, z: 3, width: 1.4, depth: 0.8, height: 0.74, angle: 0 };
  assert.equal(placementError(frame, room, [sofa], []), null);
  assert.equal(placementError(pendant, room, [table], []), null);
  assert.deepEqual(placementWarnings(frame, room, [sofa], []), []);
  assert.deepEqual(placementWarnings(pendant, room, [table], []), []);
  // Two frames side by side at the same height still clash.
  assert.match(placementError({ ...frame, id: 'f2', x: 3.4 }, room, [frame], []), /겹쳐요/);
  // Raised onto the sofa's height they clash again.
  assert.match(placementError({ ...frame, y: 0.3 }, room, [sofa], []), /겹쳐요/);
  // A fixed fixture (a counter) under a frame does not block it.
  assert.equal(placementError(frame, room, [], [{ x: 3, z: 0.6, width: 2, depth: 0.6, angle: 0 }]), null);
});
