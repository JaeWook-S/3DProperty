// Styling props for a laid-out concept: art above sofas, beds, sideboards and pianos,
// curtains on window walls, a pendant over the dining table, lamps beside sofas, beds and
// lounge chairs, and shelves above desks. Decoration only — they are not staging items, colliders or plan
// furniture. planDressing() is pure; createDressing() builds and swaps the props on a model.
import { Group } from 'three';
import { FURNITURE, FACING } from './furniture-spec.js';
import { buildDressing } from './kit.js';
import { doorFootprints, corners } from '../walkthrough/layout.js';
import { conceptRoomId } from './coordinate-plan.js';
import { pointInRoom } from '../walkthrough/minimap-geometry.js';

// Product-card names of the kit props; P shows their card like any furniture (the rod is part
// of the curtain). A 집들이's own prop models name themselves (tourProp).
const PROP_TITLES = { art: '액자', curtain: '커튼', pendant: '펜던트 조명', sideLamp: '사이드 테이블과 조명', nightLamp: '협탁과 조명', wallShelf: '벽 선반', tableLamp: '탁상 조명' };
const SOFAS = new Set(['sofa4', 'sofa3', 'loveseat', 'sofaLow']);
const BEDS = new Set(['singleBed', 'queenBed']);
const DESKS = new Set(['deskSet', 'deskWide', 'deskPro']);
const DINING = new Set(['dining6', 'dining4', 'dining2']);
const WINDOW_ROOMS = ['Living front', 'Bedroom west', 'Bedroom center', 'Master bedroom']; // glazing on the south wall

const front = (angle) => [Math.round(Math.sin(angle)), Math.round(Math.cos(angle))];
const extent = (p) => { const turned = Math.abs(Math.sin(p.angle)) > 0.5; return { x: turned ? p.depth : p.width, z: turned ? p.width : p.depth }; };
const rect = (x, z, w, d) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
const overlaps = (a, b, gap = 0) => a.x0 < b.x1 + gap && a.x1 > b.x0 - gap && a.z0 < b.z1 + gap && a.z1 > b.z0 - gap;
const footprintRect = (p) => { const e = extent(p); return rect(p.x, p.z, e.x, e.z); };
const cornersRect = (item) => { const c = corners(item), xs = c.map((v) => v[0]), zs = c.map((v) => v[1]); return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; };

/**
 * placements: the concept's planned pieces (planner output) on this plan; kept: model
 * furniture the concept keeps (the king bed, headboard on the west). `openings`: the plan's
 * windows and doors ({ kind, axis, center_m, width_m }); frames and shelves keep off them.
 * Returns props as { kind, x, y, z, angle, options }.
 */
export function planDressing(placements, rooms, { kept = [], doors = [], openings = [], seed = 1 } = {}) {
  const props = [];
  const roomOf = (id) => rooms.find((r) => r.id === id);
  const blockers = [...kept.map(footprintRect), ...placements.filter((p) => !FURNITURE[p.kind]?.flat).map(footprintRect)];
  const doorRects = doorFootprints(doors).map(cornersRect);
  const free = (r, room) => {
    const [x1, z1, x2, z2] = room.bounds_m;
    return r.x0 >= x1 + 0.02 && r.x1 <= x2 - 0.02 && r.z0 >= z1 + 0.02 && r.z1 <= z2 - 0.02
      && !blockers.some((b) => overlaps(r, b, 0.04)) && !doorRects.some((d) => overlaps(r, d, 0.02));
  };
  const take = (r) => blockers.push(r);
  let art = seed;

  // The wall a piece backs onto, if it stands within 30 cm of one: found on the room's outline
  // (a planning zone's edge in an open room is not a wall). `span` is the piece's width along it.
  function wallBehind(p, room) {
    const [fx, fz] = front(p.angle), e = extent(p);
    const bx = p.x - fx * e.x / 2, bz = p.z - fz * e.z / 2;
    for (let gap = 0; gap <= 0.3 + 1e-9; gap += 0.01) {
      if (pointInRoom(room, bx - fx * (gap + 0.01), bz - fz * (gap + 0.01))) continue;
      return { x: bx - fx * (gap - 0.03), z: bz - fz * (gap - 0.03), angle: p.angle, fx, fz, span: fz ? e.x : e.z, room };
    }
    return null;
  }
  // Where something `width` wide can hang on that wall: centred behind the piece, else slid
  // along the wall (still over the piece) until it is on solid wall, clear of every window and
  // door. Returns [x, z, angle] or null.
  function onWall(wall, width) {
    if (!wall) return null;
    const { fx, fz, room } = wall, alongX = fz !== 0;
    const at = (shift) => (alongX ? [wall.x + shift, wall.z] : [wall.x, wall.z + shift]);
    const clear = (shift) => {
      const [cx, cz] = at(shift);
      // Solid wall behind the whole width, room in front of it.
      for (const t of [-0.5, 0, 0.5]) {
        const x = cx + (alongX ? t * width : 0), z = cz + (alongX ? 0 : t * width);
        if (pointInRoom(room, x - fx * 0.15, z - fz * 0.15) || !pointInRoom(room, x + fx * 0.05, z + fz * 0.05)) return false;
      }
      return !openings.some((o) => {
        if ((o.axis === 'x') !== alongX) return false;
        const [ox, oz] = o.center_m, across = alongX ? Math.abs(oz - cz) : Math.abs(ox - cx), along = alongX ? Math.abs(ox - cx) : Math.abs(oz - cz);
        return across < 0.45 && along < width / 2 + o.width_m / 2 + 0.08;
      });
    };
    const reach = Math.max(0, (wall.span - width) / 2 + 0.1);
    for (let step = 0; step <= reach + 1e-9; step += 0.05) for (const shift of step ? [step, -step] : [0]) if (clear(shift)) return [...at(shift), wall.angle];
    return null;
  }
  // Beside a piece along its width, level with its back: tries both ends.
  // `count`: how many ends to use (a double bed takes a nightstand on each side).
  function besides(p, room, size, count = 1, inset = 0.04) {
    const [fx, fz] = front(p.angle), e = extent(p), lateral = [fz, -fx], spots = [];
    const along = (fx ? e.z : e.x) / 2 + inset + size / 2;
    const backShift = ((fx ? e.x : e.z) - size) / 2; // align the prop's back with the piece's back
    for (const side of [1, -1]) {
      if (spots.length >= count) break;
      const x = p.x + lateral[0] * along * side - fx * backShift, z = p.z + lateral[1] * along * side - fz * backShift;
      const r = rect(x, z, size, size);
      if (free(r, room)) { take(r); spots.push([x, z]); }
    }
    return spots;
  }
  const beside = (p, room, size) => besides(p, room, size)[0] ?? null;
  // `over` records what the art hangs above, so a 집들이 can pick its own print per wall.
  const addArt = (wall, y, w, h, over) => { const spot = onWall(wall, w); if (spot) props.push({ kind: 'art', x: spot[0], y, z: spot[1], angle: spot[2], options: { w, h, seed: art++, over } }); };
  // One table lamp per room, beside its first sofa: a lamp at every seat reads as clutter.
  const lit = new Set();

  for (const p of placements) {
    const room = roomOf(p.room);
    if (!room) continue;
    if (SOFAS.has(p.kind)) {
      addArt(wallBehind(p, room), 1.5, p.width >= 2.2 ? 1.2 : 0.9, p.width >= 2.2 ? 0.8 : 0.65, 'sofa');
      const spot = lit.has(room.id) ? null : beside(p, room, 0.46);
      if (spot) { lit.add(room.id); props.push({ kind: 'sideLamp', x: spot[0], y: 0, z: spot[1], angle: p.angle }); }
    } else if (BEDS.has(p.kind)) {
      addArt(wallBehind(p, room), 1.5, p.width > 1.4 ? 1.0 : 0.7, p.width > 1.4 ? 0.65 : 0.5, 'bed');
      for (const spot of besides(p, room, 0.44, p.width > 1.4 ? 2 : 1)) props.push({ kind: 'nightLamp', x: spot[0], y: 0, z: spot[1], angle: p.angle });
    } else if (p.kind === 'sideboard' || p.kind === 'piano' || p.kind === 'toyShelf' || p.kind === 'dresser') {
      const tall = p.kind === 'piano' ? 1.7 : p.kind === 'dresser' ? null : 1.4;
      if (tall) addArt(wallBehind(p, room), tall, p.kind === 'sideboard' ? 1.0 : 0.7, p.kind === 'sideboard' ? 0.7 : 0.5, p.kind);
    } else if (DESKS.has(p.kind)) {
      const w = Math.min(0.9, p.width * 0.6), spot = onWall(wallBehind(p, room), w);
      if (spot) props.push({ kind: 'wallShelf', x: spot[0], y: 1.5, z: spot[1], angle: spot[2], options: { w } });
    } else if (DINING.has(p.kind)) {
      props.push({ kind: 'pendant', x: p.x, y: 0, z: p.z, angle: 0 });
    }
  }
  // The kept king bed: headboard on the west wall, art above it and a nightstand on each side.
  for (const k of kept.filter((item) => item.kind === 'king')) {
    const room = rooms.find((r) => k.x > r.bounds_m[0] && k.x < r.bounds_m[2] && k.z > r.bounds_m[1] && k.z < r.bounds_m[3]);
    if (!room) continue;
    addArt({ x: room.bounds_m[0] + 0.03, z: k.z, angle: FACING.east, fx: 1, fz: 0, span: k.depth, room }, 1.55, 1.1, 0.7, 'bed');
    for (const side of [-1, 1]) {
      const z = k.z + side * (k.depth / 2 + 0.27), x = k.x - k.width / 2 + 0.22, r = rect(x, z, 0.44, 0.44);
      if (free(r, room)) { take(r); props.push({ kind: 'nightLamp', x, y: 0, z, angle: FACING.east }); }
    }
  }
  // Curtains at both ends of each south window wall, with a rod across.
  for (const id of WINDOW_ROOMS) {
    const room = roomOf(id);
    if (!room) continue;
    const [x1, , x2, z2] = room.bounds_m;
    if (openings.length && !openings.some((o) => o.kind !== 'door' && o.axis === 'x' && Math.abs(o.center_m[1] - z2) < 0.45 && o.center_m[0] > x1 && o.center_m[0] < x2)) continue;
    let hung = 0;
    for (const xs of [[x1 + 0.3, x1 + 0.62], [x2 - 0.3, x2 - 0.62]]) {
      for (const x of xs) {
        const r = rect(x, z2 - 0.1, 0.54, 0.16);
        if (!free(r, room)) continue;
        take(r); hung += 1;
        props.push({ kind: 'curtain', x, y: 0, z: z2 - 0.1, angle: FACING.north });
        break;
      }
    }
    if (hung) props.push({ kind: 'rod', x: (x1 + x2) / 2, y: 2.45, z: z2 - 0.1, angle: 0, options: { length: x2 - x1 - 0.2 } });
  }
  return props;
}

/**
 * The props for a planned 집들이 or concept on one plan: `placements` from the planner (zone
 * ids), `definition` the plan's { info, doors }. Pieces count as the kit piece they stand for.
 */
export function styleProps(placements, { info, doors = [] }, { kept = [], seed = 1, planKey, rooms = info.rooms } = {}) {
  const pieces = placements.map((p) => ({ ...p, room: conceptRoomId(p.room, info, planKey), kind: FURNITURE[p.kind]?.baseKind ?? p.kind }));
  return planDressing(pieces, rooms, { kept, doors, seed, openings: info.openings ?? [] });
}

/** Keeps one group of props on the active model; build() replaces whatever was there. */
export function createDressing() {
  const groups = new WeakMap();
  function clear(model) {
    const group = groups.get(model);
    if (!group) return;
    model.remove(group);
    // Set models (GLB side tables, nightstands, pendants) share their template's geometry and textures.
    group.traverse((o) => { if (o.isMesh && !o.userData.sharedAsset) { o.geometry.dispose(); if (o.material.map) { o.material.map.dispose(); o.material.dispose(); } } });
    groups.delete(model);
  }
  return {
    clear,
    // `own(prop)` may return a 집들이's own model for a prop; otherwise the kit builds it.
    build(model, props, colors, own = () => null) {
      clear(model);
      const group = new Group();
      group.name = 'Concept styling';
      // Props change with every theme; merged into the static batches they would outlive clear().
      group.userData.noBatch = true;
      for (const [index, prop] of props.entries()) {
        const piece = own(prop) ?? buildDressing(prop.kind, { ...prop.options, colors });
        piece.position.set(prop.x, prop.y, prop.z);
        piece.rotation.y = prop.angle;
        if (!piece.userData.furnitureInfo && PROP_TITLES[prop.kind]) piece.userData.furnitureInfo = { kind: prop.kind, title: PROP_TITLES[prop.kind] };
        let part = 0;
        piece.traverse((o) => {
          if (o.isMesh) { o.castShadow = prop.kind !== 'rod'; o.receiveShadow = true; }
          // Not staging items, but P picks them by this id and product kind (furniture-picker.js).
          if (o.userData.furnitureInfo) o.userData.furnitureInfo = { ...o.userData.furnitureInfo, id: `styling-${index}${part++ ? `-${part - 1}` : ''}` };
        });
        group.add(piece);
      }
      model.add(group);
      groups.set(model, group);
      return group;
    },
  };
}
