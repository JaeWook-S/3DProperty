import test from 'node:test';
import assert from 'node:assert/strict';
import { planSources, layoutOn } from '../tools/house-tours/zone-data.mjs';
import { TOURS } from '../src/house-tours/tours.js';
import { planDressing, styleProps } from '../src/concepts/dressing.js';
import { pointInRoom } from '../src/walkthrough/minimap-geometry.js';

// Styling props (액자, 벽 선반, 탁상 조명) on every plan a 집들이 can be applied to.
// 2026-12-07: frames hung across windows where a bed or sofa stood on a window wall, and a
// table lamp stood beside every sofa and armchair.
const plans = planSources();
const front = (angle) => [Math.round(Math.sin(angle)), Math.round(Math.cos(angle))];
const widthOf = (prop) => prop.options?.w ?? 0.6;
/** Openings a wall-hung prop crosses: on its wall line and inside its width. */
const crossed = (prop, openings) => {
  const [fx, fz] = front(prop.angle), alongX = fz !== 0;
  return openings.filter((o) => {
    if ((o.axis === 'x') !== alongX) return false;
    const [ox, oz] = o.center_m, across = alongX ? Math.abs(oz - prop.z) : Math.abs(ox - prop.x), along = alongX ? Math.abs(ox - prop.x) : Math.abs(oz - prop.z);
    return across < 0.45 && along < widthOf(prop) / 2 + o.width_m / 2;
  });
};

for (const plan of plans) {
  test(`${plan.title}: frames and wall shelves hang on a wall, clear of windows and doors; one table lamp per room at most`, () => {
    for (const tour of TOURS) {
      const props = styleProps(layoutOn(plan, tour.id).placements, plan, { planKey: plan.key });
      for (const prop of props.filter((p) => p.kind === 'art' || p.kind === 'wallShelf')) {
        const [fx, fz] = front(prop.angle);
        const room = plan.info.rooms.find((r) => pointInRoom(r, prop.x + fx * 0.1, prop.z + fz * 0.1));
        assert.ok(room, `${tour.id}: ${prop.kind} at ${prop.x.toFixed(2)}, ${prop.z.toFixed(2)} faces a room`);
        // Behind it is the wall: across the whole width the point 12 cm back is outside the room.
        for (const side of [-0.45, 0, 0.45]) {
          const x = prop.x - fx * 0.12 + fz * side * widthOf(prop), z = prop.z - fz * 0.12 - fx * side * widthOf(prop);
          assert.ok(!pointInRoom(room, x, z), `${tour.id}: ${prop.kind} in ${room.id} at ${prop.x.toFixed(2)}, ${prop.z.toFixed(2)} has no wall behind it`);
        }
        assert.deepEqual(crossed(prop, plan.raw.openings).map((o) => o.id), [], `${tour.id}: ${prop.kind} in ${room.id} at ${prop.x.toFixed(2)}, ${prop.z.toFixed(2)}`);
      }
      const lamps = new Map();
      for (const prop of props.filter((p) => p.kind === 'sideLamp')) {
        const room = plan.info.rooms.find((r) => pointInRoom(r, prop.x, prop.z))?.id;
        lamps.set(room, (lamps.get(room) ?? 0) + 1);
      }
      for (const [room, count] of lamps) assert.ok(count <= 1, `${tour.id}: ${count} table lamps in ${room}`);
    }
  });
}

test('art over a bed: none on a window wall, moved aside when a window takes part of the wall, centred on a clear wall', () => {
  const room = { id: 'r', bounds_m: [0, 0, 4, 4], polygon_m: [[0, 0], [4, 0], [4, 4], [0, 4]] };
  const bed = (x) => ({ kind: 'queenBed', room: 'r', x, z: 3.0 - 0.04, width: 1.65, depth: 2.0, height: 1, angle: Math.PI }); // head on the south wall (z = 4)
  const art = (openings, x = 2) => planDressing([bed(x)], [room], { openings }).filter((p) => p.kind === 'art');
  assert.equal(art([]).length, 1);
  assert.ok(Math.abs(art([])[0].x - 2) < 1e-9, 'centred over the bed');
  // A window across the bed's head: no frame.
  assert.deepEqual(art([{ id: 'w', kind: 'window', axis: 'x', center_m: [2, 4.1], width_m: 1.8 }]), []);
  // A door at the far end of the wall: the frame stays.
  assert.equal(art([{ id: 'd', kind: 'door', axis: 'x', center_m: [0.45, 4.05], width_m: 0.8 }]).length, 1);
  // A window overlapping one end of the bed: the frame slides to the clear part, still over the bed.
  const [shifted] = art([{ id: 'w', kind: 'window', axis: 'x', center_m: [1.2, 4.1], width_m: 0.9 }]);
  assert.ok(shifted && shifted.x - 0.5 > 1.65 && shifted.x + 0.5 <= 2 + 1.65 / 2 + 0.11, `x ${shifted?.x}`);
  // A window on another wall does not matter.
  assert.equal(art([{ id: 'w', kind: 'window', axis: 'z', center_m: [4.1, 2], width_m: 2 }]).length, 1);
});

test('a piece away from every wall gets no frame; armchairs get no table lamp', () => {
  const room = { id: 'r', bounds_m: [0, 0, 6, 6], polygon_m: [[0, 0], [6, 0], [6, 6], [0, 6]] };
  const sofa = { kind: 'sofa3', room: 'r', x: 3, z: 3, width: 2.2, depth: 0.95, height: 0.8, angle: 0 };
  const chair = { kind: 'armchair', room: 'r', x: 1, z: 1, width: 0.8, depth: 0.82, height: 0.78, angle: 0 };
  const props = planDressing([sofa, chair, { ...sofa, x: 3, z: 5.4, angle: Math.PI }], [room], {});
  assert.equal(props.filter((p) => p.kind === 'art').length, 1, 'only the sofa on the wall');
  assert.equal(props.filter((p) => p.kind === 'sideLamp').length, 1, 'one lamp, beside the first sofa');
});
