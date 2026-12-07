import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLAN_IMAGE_KEYS, planImageFrame } from '../src/house-tours/plan-images.js';
import { UNIT_ZONES } from '../src/concepts/unit-zones.js';
import { planSources } from '../tools/house-tours/zone-data.mjs';

const boxes = JSON.parse(readFileSync(new URL('../src/house-tours/plan-image-boxes.json', import.meta.url)));
const near = (a, b) => Math.abs(a - b) < 0.02;

test('every plan a 집들이 applies to has a plan picture', () => {
  assert.deepEqual([...PLAN_IMAGE_KEYS].sort(), Object.keys(UNIT_ZONES).sort());
  assert.equal(planImageFrame('no-such-plan', [0, 0, 1, 1]), null);
});

test('each plan picture maps its unit box onto the model bounds', () => {
  for (const plan of planSources()) {
    const bounds = plan.raw.bounds_m, frame = planImageFrame(plan.key, bounds), { size, box } = boxes[plan.key];
    assert.ok(frame, plan.key);
    const metres = (px, py) => [frame.x + px * frame.width / size[0], frame.y + py * frame.height / size[1]];
    const [x0, z0] = metres(box[0], box[1]), [x1, z1] = metres(box[2], box[3]);
    assert.ok(near(x0, bounds[0]) && near(z0, bounds[1]) && near(x1, bounds[2]) && near(z1, bounds[3]), `${plan.key} ${[x0, z0, x1, z1]} vs ${bounds}`);
    assert.deepEqual(frame.viewBox, [bounds[0], bounds[1], bounds[2] - bounds[0], bounds[3] - bounds[1]]);
    // The picture is drawn close to its own proportions (the 112A 확장형 picture is 1.5% wider).
    const stretch = (frame.width / size[0]) / (frame.height / size[1]);
    assert.ok(Math.abs(stretch - 1) < 0.02, `${plan.key} stretched ${stretch.toFixed(3)}`);
  }
});

test('분당 파크뷰 84: the picture also shows the shared corridor, so its unit box is set by hand', () => {
  const entry = boxes['gyeonggi-bundang-parkview--84_basic_45c751'];
  assert.equal(entry.adjusted, true);
  assert.deepEqual(entry.box, [182, 260, 626, 700]);
  assert.ok(entry.box[1] > 0 && entry.box[0] > 0, 'the corridor above and left of the unit is outside the box');
});
