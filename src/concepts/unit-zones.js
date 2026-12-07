// Where a concept's six catalog rooms land on each plan that takes themes.
//
// The catalog (catalog.js) and the 집들이 layouts are written once, in the frame of 112A: the
// living room runs east–west with its window on the south wall and the dining space to its
// north, and a bedroom has its window south. A plan's zone names the model room it uses, the
// planning rectangle inside that room, and the `turn` that carries a spec from that frame onto
// the plan (mirror east–west, mirror north–south, then swap the axes). Furniture is never
// rescaled: only anchors and facing directions turn.

const L = 'Living front', K = 'Kitchen', W = 'Bedroom west', C = 'Bedroom center', M = 'Master bedroom', B3 = 'Bedroom 3';

export const TURN_NONE = Object.freeze({ swap: false, flipX: false, flipZ: false });
/** 168C's living room and dining space: 112A x → z, 112A z → x. */
export const TURN_SWAP = Object.freeze({ swap: true, flipX: false, flipZ: false });
const turns = (turn) => Boolean(turn && (turn.swap || turn.flipX || turn.flipZ));

const OTHER_SIDE = { min: 'max', max: 'min' };
// 'at' coordinates are metres on the plan: they belong to the caller and stay.
const mirror = ([mode, value, ...rest]) => (mode === 'mid' ? [mode, value ? -value : value, ...rest] : OTHER_SIDE[mode] ? [OTHER_SIDE[mode], value, ...rest] : [mode, value, ...rest]);
const FLIP_X = { east: 'west', west: 'east' }, FLIP_Z = { north: 'south', south: 'north' };
const SWAP_FACE = { west: 'north', east: 'south', south: 'east', north: 'west' };
function turnPart(spec, turn) {
  const out = { ...spec };
  if (turn.flipX) { if (out.x) out.x = mirror(out.x); if (out.face) out.face = FLIP_X[out.face] ?? out.face; }
  if (turn.flipZ) { if (out.z) out.z = mirror(out.z); if (out.face) out.face = FLIP_Z[out.face] ?? out.face; }
  if (turn.swap) {
    const { x, z } = out;
    if (out.face) out.face = SWAP_FACE[out.face];
    if (x) out.z = x; else delete out.z;
    if (z) out.x = z; else delete out.x;
  }
  return out;
}
/**
 * A placement spec (and its candidates) carried from the 112A frame onto a zone. A spec that
 * turns loses its `variants`: those are overrides written for the 112A plans.
 */
export function transformSpec(spec, turn) {
  if (!turns(turn)) return spec;
  const turned = turnPart(spec, turn);
  if (spec.candidates) turned.candidates = spec.candidates.map((candidate) => turnPart(candidate, turn));
  delete turned.variants;
  return turned;
}

// --- 112A (기본형 · 확장형): the frame itself ------------------------------------------------
// The living zone starts 32 cm east of 침실 2 and 60 cm south of 안방's north wall line; the
// dining zone lies north of it, 80 cm short of the east wall. The table stands where the
// model's own dining table does.
const livingWest = (room) => room('bedroom-2').bounds_m[2] + 0.32, diningSouth = (room) => room('primary').bounds_m[1] + 0.6;
const PLAN_112A = {
  primaryBed: false, bedroom3: false,
  zones: {
    [L]: { room: 'living-kitchen-hall', turn: TURN_NONE,
      bounds: (room) => [livingWest(room), diningSouth(room), room('living-kitchen-hall').bounds_m[2], room('living-kitchen-hall').bounds_m[3]] },
    [K]: { room: 'living-kitchen-hall', turn: TURN_NONE,
      bounds: (room) => [livingWest(room), 2.9, room('living-kitchen-hall').bounds_m[2] - 0.8, diningSouth(room)],
      table: (info) => { const b = info.fixtures.find((f) => f.id === 'dining-table')?.bounds_m; return b ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] : [7.2, 4]; } },
    [W]: { room: 'bedroom-1', turn: TURN_NONE }, [C]: { room: 'bedroom-2', turn: TURN_NONE }, [M]: { room: 'primary', turn: TURN_NONE },
  },
};

// --- 168C 확장형 (우리 집) -----------------------------------------------------------------
// Its living room runs north–south: TV on the north wall (z 5.03, beside 안방's door), sofa
// south, the big window east and dining west, so living and dining specs swap axes. Living: from
// the dining space to the window wall, its south edge 1.4 m short of the balcony door so the
// sofa leaves the way out. Dining: between the kitchen island (x ≤ 13.55) and the living room,
// north of the fridge (z ≥ 9.02). 침실 2 skips its west closet notch, 침실 3 its east wardrobe,
// 안방 the bathroom notch and the passage to the dressing room. The model has no bed in 안방
// and a third small bedroom.
const PLAN_168C = {
  primaryBed: true, bedroom3: true,
  zones: {
    // `hand`: the zone when a 집들이 lays this room out by hand (tour-furniture-spec.js `plans`):
    // the whole living floor down to the balcony door wall, and the dining space up to the island.
    [L]: { room: 'living-kitchen-hall', name_ko: '거실', turn: TURN_SWAP, bounds: [15.7, 5.03, 21.28, 9.2], hand: [15.7, 5.03, 21.28, 10.64] },
    [K]: { room: 'living-kitchen-hall', name_ko: '주방', turn: TURN_SWAP, bounds: [13.75, 5.25, 15.65, 8.95], hand: [13.62, 5.06, 15.7, 9.0] },
    [W]: { room: 'bedroom-1', name_ko: '침실 1', turn: TURN_NONE },
    [C]: { room: 'bedroom-2', name_ko: '침실 2', turn: TURN_NONE, bounds: [4.85, 6.48, 7.16, 10.9] },
    [M]: { room: 'primary', name_ko: '안방', turn: TURN_NONE, bounds: [14.45, 0.3, 19.22, 4.83] },
    [B3]: { room: 'bedroom-3', name_ko: '침실 3', turn: TURN_NONE, bounds: [7.36, 6.48, 10.1, 10.9] },
  },
};

// --- 지역 단지 8세대 (카탈로그 도면 구조 모델) ------------------------------------------------
// These models have walls, floors and openings only: no kitchen fittings and no bed. Each zone
// was drawn on the unit's plan picture (tools/house-tours/zone_sheet.py): the living zone beside
// its window, clear of the bedroom doors; the dining zone on the open floor next to where the
// picture shows the kitchen; bedrooms as their own rooms. Turns put the living window on the
// frame's south side with the sofa wall east and the TV wall west, a bedroom's window south
// with its door away from the north-west corner, and 안방's bed wall west.
const X = { swap: false, flipX: true, flipZ: false }, Z = { swap: false, flipX: false, flipZ: true }, XZ = { swap: false, flipX: true, flipZ: true };
const WEST_WINDOW = { swap: true, flipX: false, flipZ: true }, WEST_WINDOW_X = { swap: true, flipX: true, flipZ: true };
// 안방 has no bed in these models: the theme's bed stands with its head on the frame's west wall.
// It may stand close to the room's plant or lamp, and tries the wall opposite the window and
// the east wall when the west wall has no room.
const BED_WEST = { face: 'east', x: ['min', 0.06], z: ['mid', 0], allowClose: true,
  candidates: [{ face: 'south', x: ['mid', 0], z: ['min', 0.06] }, { face: 'west', x: ['max', 0.06], z: ['mid', 0] }] };
const living = (bounds, turn = TURN_NONE) => ({ room: 'living-kitchen-hall', name_ko: '거실', turn, bounds });
const dining = (bounds, table, turn = TURN_NONE) => ({ room: 'living-kitchen-hall', name_ko: '주방', turn, bounds, table });
const bedroom = (room, name_ko, turn = TURN_NONE, bounds = null) => ({ room, name_ko, turn, bounds });
const regional = (zones, bedroom3 = false) => ({ primaryBed: BED_WEST, bedroom3, zones });
// 마포래미안푸르지오 84A: the kitchen runs north of the hall; the table stands between it and
// the living room, which fills the south bay (확장형: out to the former balcony line).
const MAPO_84A = (livingNorth, livingSouth) => regional({
  [L]: living([4.3, livingNorth, 8.8, livingSouth]), [K]: dining([5.1, 3.8, 8.5, 6.0], [6.6, 4.9]),
  [W]: bedroom('bedroom-01', '침실 1', X), [C]: bedroom('bedroom-02', '침실 2', Z),
  [M]: bedroom('primary', '안방', TURN_NONE, [0.3, 6.7, 4.0, 10.1]),
});
const REGIONAL = {
  'seoul-mapo-raemian-prugio--84a_basic_d2d896': MAPO_84A(6.2, 9.34),
  'seoul-mapo-raemian-prugio--84a_expanded_d4115c': MAPO_84A(6.6, 11.35),
  // 분당 파크뷰 84: living room south with the TV on 안방's wall (the picture's arrangement),
  // the table north-east by the big sliding window, the kitchen counter to its west.
  'gyeonggi-bundang-parkview--84_basic_45c751': regional({
    [L]: living([3.4, 6.5, 7.6, 9.4], X), [K]: dining([5.4, 2.4, 8.8, 5.0], [7.0, 3.7]),
    [W]: bedroom('bedroom-02', '침실 1', XZ), [C]: bedroom('bedroom-01', '침실 2'), [M]: bedroom('primary', '안방'),
  }),
  // 송도 더샵 퍼스트월드 84 (1): living room in the south bay between 안방 and 침실 1; the table
  // north of the hall crossing, beside the kitchen alcove.
  'incheon-songdo-thesharp-firstworld--84_basic_45f303': regional({
    [L]: living([4.25, 5.5, 7.95, 8.35]), [K]: dining([4.4, 1.8, 7.1, 4.6], [5.75, 3.2]),
    [W]: bedroom('bedroom-01', '침실 1', X), [C]: bedroom('bedroom-02', '침실 2', X), [M]: bedroom('primary', '안방'),
  }),
  // 송도 더샵 퍼스트월드 84 (2): one long room along the south windows: living room west (TV on
  // the outer wall), the table east beside 안방's wall. 안방's door is in its north-west corner,
  // so its bed takes the east wall.
  'incheon-songdo-thesharp-firstworld--84_basic_45f306': regional({
    [L]: living([0.25, 7.3, 4.3, 10.55]), [K]: dining([4.9, 7.3, 7.35, 10.5], [6.1, 8.9]),
    [W]: bedroom('bedroom-02', '침실 1', Z), [C]: bedroom('bedroom-01', '침실 2', Z), [M]: bedroom('primary', '안방', X),
  }),
  // 해운대 아이파크 121C: two bedrooms. Living room south of the partition stubs, the table
  // north of them; 안방's sleeping area is the south part of its long room.
  'busan-haeundae-ipark--121c_basic_b69b6e': regional({
    [L]: living([4.2, 5.8, 8.75, 10.4]), [K]: dining([5.2, 2.95, 9.2, 5.3], [7.0, 4.3]),
    [W]: bedroom('bedroom-01', '침실 1', TURN_NONE, [10.95, 6.4, 13.6, 10.3]),
    [M]: bedroom('primary', '안방', TURN_NONE, [0.4, 6.8, 3.85, 10.4]),
  }),
  // 범어 두산위브더제니스 166A1: living room in the middle south bay (TV on the partition), the
  // table in the west bay behind that partition (the hall to the kitchen stays clear). Three small bedrooms; 침실 3 and 안방 have
  // their windows on the west wall, and 안방's bed stands on its solid north wall.
  'daegu-beomeo-doosan-weve-zenith--166a1_basic_f1a7a3': regional({
    [L]: living([4.75, 9.4, 10.38, 13.75]), [K]: dining([0.4, 9.4, 4.4, 13.6], [2.4, 11.5]),
    [W]: bedroom('bedroom-02', '침실 1', X), [C]: bedroom('bedroom-03', '침실 2', X),
    [M]: bedroom('primary', '안방', WEST_WINDOW, [3.1, 0.3, 7.9, 4.6]),
    [B3]: bedroom('bedroom-01', '침실 3', WEST_WINDOW_X),
  }, true),
  // 도룡동 스마트시티 2단지 112: living room south with windows south and west: the sofa under
  // the west window, the TV on 안방's wall. The table in the hall north of it. Both small
  // bedrooms have their windows west; 안방's door is north-west, so its bed takes the east wall.
  'daejeon-doryong-smartcity-2--112_basic_774f5b': regional({
    [L]: living([3.0, 10.0, 6.95, 13.7], X), [K]: dining([2.1, 7.65, 6.1, 9.9], [4.0, 8.75]),
    [W]: bedroom('bedroom-01', '침실 1', WEST_WINDOW), [C]: bedroom('bedroom-02', '침실 2', WEST_WINDOW_X), [M]: bedroom('primary', '안방', X),
  }),
};

/**
 * Plan key (src/walkthrough/variants.js) → its zones.
 *   primaryBed: the model has no bed in 안방, so a theme brings one: true for 168C's own spot
 *               (plan-168c.js), or the bed's spec in the 112A frame.
 *   bedroom3  : the plan has a third small bedroom a theme furnishes.
 *   zone      : { room (model room id), bounds ([x1, z1, x2, z2] | (room, info) => bounds | none:
 *               the whole room), turn, name_ko?, table? (the dining table's spot, [x, z] or
 *               (info) => [x, z]; default: the middle of the zone) }
 */
export const UNIT_ZONES = {
  '112a-basic-archisketch': PLAN_112A,
  '112a-expanded-archisketch': PLAN_112A,
  '168c-expanded-archisketch': PLAN_168C,
  ...REGIONAL,
};
/** The regional units a 집들이 can be applied to, in the order the sheet lists them. */
export const REGIONAL_PLANS = Object.keys(REGIONAL);
/** True for a structure model that takes themes anyway: furniture, a wall colour and a floor finish. */
export const takesThemes = (planKey) => Object.hasOwn(REGIONAL, planKey);

/** The plan a model info belongs to: its own `planKey`, else the 112A and 168C models by type. */
export const planKeyOf = (info) => info.planKey
  ?? (info.unitType === '168C' ? '168c-expanded-archisketch' : info.unitType === '112A' && info.wallSlice ? `112a-${info.variant}-archisketch` : null);

/**
 * Planning zones of a plan on its model info (rooms for planConcept), or null without a table.
 * `hand` lists zones laid out by hand for this plan: they take their `hand` bounds where the
 * table has them.
 */
export function zonesFor(planKey, info, hand = []) {
  const plan = UNIT_ZONES[planKey];
  if (!plan) return null;
  const room = (id) => info.rooms.find((r) => r.id === id);
  return Object.entries(plan.zones).map(([id, zone]) => {
    const source = room(zone.room);
    const bounds = hand.includes(id) && zone.hand ? zone.hand : typeof zone.bounds === 'function' ? zone.bounds(room, info) : zone.bounds;
    return { ...source, id, ...(zone.name_ko ? { name_ko: zone.name_ko } : {}), sourceRoomId: source.id,
      bounds_m: bounds ?? source.bounds_m, validationRoom: source, turn: zone.turn ?? TURN_NONE };
  });
}
/** Where the dining table stands in a plan's dining zone. */
export function tableSpot(planKey, info, zones = zonesFor(planKey, info)) {
  const table = UNIT_ZONES[planKey].zones[K].table;
  if (table) return typeof table === 'function' ? table(info) : table;
  const [x1, z1, x2, z2] = zones.find((zone) => zone.id === K).bounds_m;
  return [(x1 + x2) / 2, (z1 + z2) / 2];
}
