// Resolves concept layouts (catalog.js) onto a loaded plan and checks them with the
// studio's own advisory rules, so a concept never lands where the editor would warn.
// Pure functions: rooms, doors and kept furniture are passed in; fixed fittings that
// only exist in the GLB are checked by the browser tests.
import { FURNITURE, MODEL_FURNITURE, FACING, footprint } from './furniture-spec.js';
import { CONCEPTS, NEEDS, PALETTES } from './catalog.js';
import { placementWarnings, placementError, doorFootprints, doorOpenings, gapToSegment, overlap, corners } from '../walkthrough/layout.js';
import { pointInRoom } from '../walkthrough/minimap-geometry.js';

export const CLEARANCE_WARNING = '가구 사이 여유가 60cm 미만일 수 있어요.';
// Floor lamps and plants are dressing (kit pieces and 집들이 set pieces alike): they keep 60 cm
// off every doorway, on both sides, so walking through stays easy, and a lamp and a plant take
// separate spots rather than one corner together.
export const DOOR_CLEARANCE = 0.6;
export const DECOR_SPACING = 1.0;
const standingDecor = (kind) => {
  const base = FURNITURE[kind]?.baseKind ?? kind;
  return base === 'floorLamp' || base === 'plant' ? base : null;
};
// Where catalog decor stands (catalog.js corners()): four corners and the middles of the walls.
const ROOM_SPOTS = [['min', 'max'], ['max', 'max'], ['min', 'min'], ['max', 'min'], ['mid', 'max'], ['mid', 'min']]
  .map(([x, z]) => ({ x: [x, x === 'mid' ? 0 : .06], z: [z, .06] }));
// Offsets along the wall(s) a corner or wall spec stands against: 15 cm steps, nearest first.
const slides = (option) => {
  const walls = [['min', 'max'].includes(option.z?.[0]) && 'x', ['min', 'max'].includes(option.x?.[0]) && 'z'].filter(Boolean), steps = [];
  for (let k = 1; k <= 8; k++) for (const sign of [1, -1]) for (const axis of walls) steps.push({ axis, offset: sign * k * .15 });
  return steps;
};

function along([mode, value = 0], low, high, extent) {
  if (mode === 'min') return low + value + extent / 2;
  if (mode === 'max') return high - value - extent / 2;
  if (mode === 'mid') return (low + high) / 2 + value;
  if (mode === 'at') return value;
  throw new Error(`Unknown placement mode: ${mode}`);
}

/** Center, angle and local size of one placement spec inside a room. */
export function resolveSpec(spec, room) {
  const size = FURNITURE[spec.kind];
  if (!size) throw new Error(`Unknown furniture kind: ${spec.kind}`);
  const extent = footprint(spec.kind, spec.face);
  const [x1, z1, x2, z2] = room.bounds_m;
  return { kind: spec.kind, x: along(spec.x, x1, x2, extent.x), z: along(spec.z, z1, z2, extent.z),
    angle: FACING[spec.face], width: size.w, depth: size.d, height: size.h };
}

/**
 * Places a concept on one plan. `existing` lists model furniture the concept keeps
 * (studio staging items), so new pieces keep their distance from it too.
 * Each placement records its spec `index`, the `option` used (0 = the first spec,
 * n = candidate n) and whether a plan override replaced it, so two plans of the same
 * concept can be compared piece by piece (src/house-tours/fit.js).
 */
export function planConcept(concept, { variant, rooms, doors = [], existing = [], obstacles = [], search = false }) {
  const doorAreas = doorFootprints(doors), doorways = doorOpenings(doors);
  const placed = existing.map((item) => ({ ...item }));
  const placements = [], skipped = [], notes = [], moving = [];
  // A floor lamp or plant spot is refused beside a doorway or beside the other kind in its room.
  const crowdsDecor = (item, kind, roomId) => {
    const decor = standingDecor(kind);
    if (!decor) return false;
    if (doorways.some(({ segment }) => gapToSegment(item, segment) < DOOR_CLEARANCE)) return true;
    const reach = { ...item, width: item.width + 2 * DECOR_SPACING, depth: item.depth + 2 * DECOR_SPACING };
    return placements.some((p) => p.room === roomId && standingDecor(p.kind) && standingDecor(p.kind) !== decor && overlap(reach, p, 0));
  };
  concept.items.forEach((base, index) => {
    let spec = base;
    if (base.variants && Object.hasOwn(base.variants, variant)) {
      const override = base.variants[variant];
      if (override?.note) notes.push(override.note);
      if (override === null) { skipped.push({ index, kind: base.kind, room: base.room, reason: '이 평면에서는 생략해요.' }); return; }
      spec = { ...base, ...override };
    }
    const overridden = spec !== base;
    // `room` may list rooms in order of preference (e.g. a basic-plan balcony, else the living room).
    const room = [].concat(spec.room).map((id) => rooms.find((r) => r.id === id)).find(Boolean);
    if (!room) { skipped.push({ index, kind: spec.kind, room: [].concat(spec.room)[0], reason: '이 평면에 없는 공간이에요.' }); return; }
    const options = [spec, ...(spec.candidates ?? []).map((candidate) => ({ ...spec, ...candidate }))];
    const poses = options.map((option, optionIndex) => ({ option, optionIndex, item: { id: `${concept.id}-${index}`, ...resolveSpec(option, room) } }));
    const candidates = [...poses];
    // Search near catalog poses against the actual cupboards and hinges. Keep the
    // original option index when moving a candidate so house tours can compare it.
    if (search && !spec.optional) {
      for (const [optionIndex, option] of options.entries()) {
        const preferred = resolveSpec(option, room), extent = footprint(option.kind, option.face);
        const [x1, z1, x2, z2] = room.bounds_m, nearby = [];
        for (let z = z1 + extent.z / 2 + .04; z <= z2 - extent.z / 2 - .04; z += .15) {
          for (let x = x1 + extent.x / 2 + .04; x <= x2 - extent.x / 2 - .04; x += .15) {
            nearby.push({ option, optionIndex, item: { id: `${concept.id}-${index}`, ...preferred, x, z } });
          }
        }
        const distance = ({item}) => Math.hypot(item.x - preferred.x, item.z - preferred.z);
        nearby.sort((a, b) => distance(a) - distance(b));
        candidates.push(...nearby);
      }
    }
    const fits = ({ option, item }, { close = false, others = placed } = {}) => !placementError(item, room, others, obstacles)
      && !placementWarnings(item, room.validationRoom || room, others, obstacles, doorAreas)
        .some((message) => !((option.allowClose || close) && message === CLEARANCE_WARNING));
    const place = ({ option, optionIndex, item }, close = false) => {
      placed.push(item);
      if(option.kind!==spec.kind)notes.push(FURNITURE[spec.kind].title+' 대신 '+FURNITURE[option.kind].title+'으로 공간에 맞췄어요.');
      placements.push({ ...item, index, option: optionIndex, overridden, note: overridden ? spec.note : undefined,
        room: room.id, face: option.face, title: FURNITURE[option.kind].title,
        allowClose: Boolean(option.allowClose || close), why: option.why });
    };
    const lacking = { index, kind: spec.kind, room: room.id, optional: Boolean(spec.optional), reason: '이 평면에서는 공간이 부족해요.' };
    const found = candidates.find((candidate) => fits(candidate));
    if (!found) { skipped.push(lacking); return; }
    // A floor lamp or plant whose spot crowds a doorway or the other kind holds that spot while
    // the rest is placed, so furniture lands exactly as before, and then moves (below).
    if (crowdsDecor(found.item, found.option.kind, room.id)) {
      const hold = { ...found.item, id: `${found.item.id}:held` };
      // Its own spots first, then the room's corners and wall middles (a set piece names one spot),
      // real corners before wall middles before spots on a planning zone's open edge.
      const walls = (item) => {
        const c = corners(item), xs = c.map((p) => p[0]), zs = c.map((p) => p[1]), wall = room.validationRoom || room;
        const [x1, x2, z1, z2] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)], mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
        return [[x1 - .1, mz], [x2 + .1, mz], [mx, z1 - .1], [mx, z2 + .1]].filter(([x, z]) => !pointInRoom(wall, x, z)).length;
      };
      const spots = [...poses, ...ROOM_SPOTS.map((spot, i) => {
        const option = { ...spec, ...spot };
        return { option, optionIndex: poses.length + i, item: { id: found.item.id, ...resolveSpec(option, room) } };
      }).sort((a, b) => walls(b.item) - walls(a.item))];
      placed.push(hold);
      moving.push({ hold, spots, fits, place, room, lacking });
      return;
    }
    place(found);
  });
  // Moving lamps and plants slide sideways along the wall they stand against (nearest first, up to
  // 1.2 m) before trying the next corner. They keep 60 cm from furniture where they can and else
  // stand nearer to it, as the 집들이 sets' pieces do, so a moved piece is not dropped.
  for (const { hold } of moving) placed.splice(placed.indexOf(hold), 1);
  for (const { spots, fits, place, room, lacking } of moving) {
    const candidates = spots.flatMap((pose) => [pose, ...slides(pose.option).map(({ axis, offset }) => ({ ...pose, item: { ...pose.item, [axis]: pose.item[axis] + offset } }))]);
    const clear = (candidate) => !crowdsDecor(candidate.item, candidate.option.kind, room.id);
    const found = candidates.find((candidate) => fits(candidate) && clear(candidate))
      ?? candidates.find((candidate) => fits(candidate, { close: true }) && clear(candidate));
    if (found) place(found, !fits(found));
    else skipped.push(lacking);
  }
  const byIndex = (a, b) => a.index - b.index;
  return { placements: placements.sort(byIndex), skipped: skipped.sort(byIndex), notes };
}

/** Sleeping places, desks, dining seats and play/storage pieces a layout provides. */
export function summarize(placements, keptKinds = []) {
  const total = { sleeps: 0, infant: 0, desks: 0, dining: 0, seats: 0, play: 0, storage: 0 };
  const add = (spec) => {
    for (const key of ['sleeps', 'infant', 'desks', 'dining', 'seats']) total[key] += spec[key] ?? 0;
    if (spec.play) total.play += 1;
    if (spec.storage) total.storage += 1;
  };
  for (const p of placements) add(FURNITURE[p.kind]);
  for (const kind of keptKinds) if (MODEL_FURNITURE[kind]) add(MODEL_FURNITURE[kind]);
  return total;
}

export function checkNeeds(summary, household) {
  return (NEEDS[household] ?? []).map((need) => ({ ...need, value: summary[need.key], ok: summary[need.key] >= need.min }));
}

export function pickPalette(concept, mood) {
  return concept.palettes.find((id) => PALETTES[id].mood === mood) ?? concept.palettes[0];
}

/**
 * Orders concepts for a household and mood. Household fit counts most, then the share
 * of that household's needs the laid-out furniture meets, then a palette in the mood.
 * Ties keep catalog order (Array#sort is stable).
 */
export function rankConcepts({ household = null, mood = null } = {}, summaries = new Map()) {
  return CONCEPTS.map((concept) => {
    let score = 0;
    const needs = household ? checkNeeds(summaries.get(concept.id) ?? summarize([]), household) : [];
    if (household) {
      if (concept.households.includes(household)) score += 3;
      else if (concept.also?.includes(household)) score += 1.5;
      score += 2 * needs.filter((n) => n.ok).length / Math.max(1, needs.length);
    }
    if (mood && concept.palettes.some((id) => PALETTES[id].mood === mood)) score += 1;
    const fit = !household ? null : concept.households.includes(household) ? 'best'
      : concept.also?.includes(household) ? 'good' : 'other';
    return { concept, score, fit, needs, palette: pickPalette(concept, mood) };
  }).sort((a, b) => b.score - a.score);
}
