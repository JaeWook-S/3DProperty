import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Mesh, BoxGeometry, MeshStandardMaterial, Texture } from 'three';
import { createModelTints, MODEL_TINTS, LOOK_TINTS } from '../src/concepts/model-tints.js';

// A model with a plastered wall (palette tint), a door leaf and a kitchen front (a 집들이's look).
function model() {
  const wall = new MeshStandardMaterial({ name: '168C / Warm ivory plaster', color: 0xe4e0d9 });
  const door = new MeshStandardMaterial({ name: '168C / Smoked oak door', color: 0xffffff, map: new Texture() });
  const front = new MeshStandardMaterial({ name: 'Draft kitchen / front', color: 0xffffff, map: new Texture() });
  const frame = new MeshStandardMaterial({ name: '112A / Lacquer warm white', color: 0xeae8e0 });
  const group = new Group();
  for (const material of [wall, door, front, frame]) group.add(new Mesh(new BoxGeometry(), material));
  return { group, wall, door, front, frame };
}
const state = (m) => [m.color.getHex(), m.map];

test('the tables name the model materials a palette and a look repaint', () => {
  assert.ok(MODEL_TINTS.some(([p]) => p.test('168C / Warm ivory plaster')));
  for (const name of ['168C / Smoked oak door', '112A / Lacquer warm white', 'Draft kitchen / front', '168C / Charcoal lacquer', 'Draft kitchen / stone']) assert.ok(LOOK_TINTS.some(([p]) => p.test(name)), name);
});

test('a plain concept (no look) never touches the doors, frames or kitchen, whatever they hold', () => {
  const m = model(), tints = createModelTints();
  // A finish preset changed the frame before the theme.
  m.frame.color.setHex(0x123456);
  tints.paint(m.group, { wall: '#ffffff' }, null);
  assert.deepEqual(state(m.frame), [0x123456, null]);
  assert.deepEqual(state(m.door), [0xffffff, m.door.map]);
  // And after the finish changes it again, a repaint still leaves it alone.
  m.frame.color.setHex(0x654321);
  tints.forgetLook(); tints.paint(m.group, { wall: '#ffffff' }, null);
  assert.equal(m.frame.color.getHex(), 0x654321);
});

test('a look tints its slots only; a plain colour drops the texture; taking the look off restores both exactly', () => {
  const m = model(), tints = createModelTints(), doorMap = m.door.map, frontMap = m.front.map;
  tints.paint(m.group, {}, { wood: { color: '#f1efe9', plain: true }, kitchen: '#5a5a5c' });
  assert.deepEqual(state(m.door), [0xf1efe9, null]);
  assert.deepEqual(state(m.front), [0x5a5a5c, frontMap], 'a colour multiplies the texture');
  assert.equal(m.frame.color.getHex(), 0xeae8e0, 'no frame slot: the frame keeps its colour');
  // Another 집들이 without a kitchen colour: the kitchen goes back, the door takes the new look.
  tints.paint(m.group, {}, { wood: '#8a6248' });
  assert.deepEqual(state(m.front), [0xffffff, frontMap]);
  assert.deepEqual(state(m.door), [0x8a6248, doorMap], 'the texture comes back under a colour');
  tints.paint(m.group, {}, null);
  assert.deepEqual(state(m.door), [0xffffff, doorMap]);
});

test('after a finish preset resets the model, taking the look off keeps the finish, not the state before it', () => {
  const m = model(), tints = createModelTints();
  tints.paint(m.group, {}, { frame: '#3b3a39' });
  assert.equal(m.frame.color.getHex(), 0x3b3a39);
  // The finish library puts its own colour back on every material it owns, then the panel repaints.
  m.frame.color.setHex(0xe7e2d9);
  tints.forgetLook();
  tints.paint(m.group, {}, { frame: '#3b3a39' });
  assert.equal(m.frame.color.getHex(), 0x3b3a39);
  tints.paint(m.group, {}, null);
  assert.equal(m.frame.color.getHex(), 0xe7e2d9, 'the stone preset colour, not the original before it');
});

test('the palette wall tint sets the colour and puts back the first colour it saw; textures are never touched', () => {
  const m = model(), tints = createModelTints(), map = new Texture();
  m.wall.map = map;
  tints.paint(m.group, { wall: '#3c3d3f' }, null);
  assert.deepEqual(state(m.wall), [0x3c3d3f, map]);
  tints.paint(m.group, {}, null);
  assert.deepEqual(state(m.wall), [0xe4e0d9, map]);
});
