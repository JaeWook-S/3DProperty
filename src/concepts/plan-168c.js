// Concept layouts on 168C 확장형 (우리 집). The catalog writes layouts for 112A, where the
// living room runs east–west: TV on the west wall, sofa east, window south, dining north. In 168C
// it runs north–south: TV on the north wall (z 5.03, beside 안방's door), sofa south, the big
// window east and dining west. Living and dining specs therefore swap axes (112A x → 168C z,
// 112A z → 168C x), which keeps every side on its counterpart. The small bedrooms face the same
// way in both plans (window south, door north) and keep their specs. 168C has three small
// bedrooms, so `Bedroom 3` is a zone only this plan has, and it has no model bed to keep: 안방
// gets a bed of its own.

import { tourBed168c, tour168c, tourKind } from './tour-furniture-spec.js';

const L = 'Living front', K = 'Kitchen', B3 = 'Bedroom 3', M = 'Master bedroom';

/** Catalog zone → 168C model room. */
export const ZONE_ROOMS_168C = {
  [L]: 'living-kitchen-hall', [K]: 'living-kitchen-hall', 'Bedroom west': 'bedroom-1',
  'Bedroom center': 'bedroom-2', [M]: 'primary', [B3]: 'bedroom-3',
};
// Planning rectangles inside each model room (m). Living: from the dining space to the
// window wall, its south edge 1.4 m short of the balcony door so the sofa leaves the way out.
// Dining: between the kitchen island (x ≤ 13.55) and the living room, north of the fridge
// (z ≥ 9.02). Bedroom 2 skips its west closet notch, bedroom 3 its east wardrobe, 안방 the
// bathroom notch and the passage to the dressing room.
const ZONE_BOUNDS = {
  [L]: [15.7, 5.03, 21.28, 9.2],
  [K]: [13.75, 5.25, 15.65, 8.95],
  'Bedroom west': null,
  'Bedroom center': [4.85, 6.48, 7.16, 10.9],
  [M]: [14.45, 0.3, 19.22, 4.83],
  [B3]: [7.36, 6.48, 10.1, 10.9],
};
const ZONE_NAMES = { [L]: '거실', [K]: '주방', 'Bedroom west': '침실 1', 'Bedroom center': '침실 2', [M]: '안방', [B3]: '침실 3' };

/** Planning zones for the six catalog rooms on the 168C model. */
export function zones168c(info) {
  return Object.entries(ZONE_ROOMS_168C).map(([id, roomId]) => {
    const source = info.rooms.find((r) => r.id === roomId);
    return { ...source, id, name_ko: ZONE_NAMES[id], sourceRoomId: source.id, bounds_m: ZONE_BOUNDS[id] ?? source.bounds_m, validationRoom: source };
  });
}

// --- living and dining specs with their axes swapped --------------------------------------
const TURN_FACE = { west: 'north', east: 'south', south: 'east', north: 'west' };
const turnSpec = (spec) => {
  const out = { ...spec };
  if (spec.face) out.face = TURN_FACE[spec.face];
  if (spec.x) out.z = spec.x; else delete out.z;
  if (spec.z) out.x = spec.z; else delete out.x;
  return out;
};
/** A living or dining spec (and its candidates) in the 168C frame ('at' coordinates are the caller's). */
export function turn168c(item) {
  const turned = turnSpec(item);
  if (item.candidates) turned.candidates = item.candidates.map(turnSpec);
  delete turned.variants; // 112A 기본형 overrides do not apply to 168C
  return turned;
}

// --- what only 168C has: a bed in 안방 and 침실 3 -----------------------------------------
const corner = (kind, room) => ({ kind, room, face: 'north', optional: true, x: ['min', 0.06], z: ['max', 0.06],
  candidates: [{ x: ['max', 0.06], z: ['max', 0.06] }, { x: ['min', 0.06], z: ['mid', 0.4] }] });
// Desk under the window, its chair facing it; shelves on the west wall clear of the door (NW).
const study = (title) => ({ title, items: [
  { kind: 'deskDouble', room: B3, face: 'north', x: ['mid', 0], z: ['max', 0.04], candidates: [{ kind: 'studyDesk' }] },
  { kind: 'officeChair', room: B3, face: 'south', x: ['mid', 0], z: ['max', 0.78] },
  { kind: 'bookshelf', room: B3, face: 'east', x: ['min', 0.03], z: ['mid', 0.9] },
  corner('plant', B3),
] });
// A guest bed along the west wall, head to the window wall.
const guest = (title, bed = 'singleBed') => ({ title, items: [
  { kind: bed, room: B3, face: 'north', x: ['min', 0.04], z: ['max', 0.04], candidates: [{ kind: 'singleBed' }] },
  { kind: 'rugSmall', room: B3, face: 'south', x: ['max', 0.2], z: ['mid', 0.3], optional: true },
  corner('floorLamp', B3),
] });
// An armchair by the window with shelves and a lamp: reading or listening.
const lounge = (title, shelf = 'bookshelfWide') => ({ title, items: [
  { kind: shelf, room: B3, face: 'east', x: ['min', 0.03], z: ['mid', 0.5], candidates: [{ kind: 'bookshelf' }] },
  { kind: 'armchair', room: B3, face: 'west', x: ['max', 0.3], z: ['max', 0.4] },
  { kind: 'rugSmall', room: B3, face: 'south', x: ['mid', 0.2], z: ['mid', 0.6], optional: true },
  corner('floorLamp', B3),
] });
const pets = (title) => ({ title, items: [
  { kind: 'catTower', room: B3, face: 'north', x: ['min', 0.04], z: ['max', 0.04] },
  { kind: 'petBed', room: B3, face: 'north', x: ['max', 0.3], z: ['max', 0.3] },
  { kind: 'rugSmall', room: B3, face: 'south', x: ['mid', 0], z: ['mid', 0.3], optional: true },
  corner('plant', B3),
] });

/**
 * Per catalog concept on 168C: the 안방 bed (a set GLB chosen by the concept's first palette)
 * and what 침실 3 becomes, from the household the concept is for.
 */
export const CONCEPT_168C = {
  'family-lounge': { bed: 'mwBed', room3: study('가족 서재') },
  'kids-play': { bed: 'mwBed', room3: guest('손님방') },
  newlywed: { bed: 'opBed', room3: guest('게스트룸', 'queenBed') },
  'wfh-studio': { bed: 'swBed', room3: lounge('독서 공간') },
  'hotel-minimal': { bed: 'swBed', room3: guest('게스트룸', 'queenBed') },
  'music-library': { bed: 'opBed', room3: lounge('음악 감상실') },
  'pet-lounge': { bed: 'mwBed', room3: pets('반려동물 방') },
  'home-gym': { bed: 'swBed', room3: guest('게스트룸') },
};

/** The 안방 bed spec: head to the solid north wall, clear of the bath and balcony doors. */
const bedSpec = (kind) => ({ kind, room: M, face: 'south', x: ['mid', 0.3], z: ['min', 0.04], candidates: [{ x: ['mid', -0.3] }] });

/**
 * Items 168C adds after the concept's own (so piece indices still match the 112A plan):
 * a bed in 안방 when the concept would keep the 112A model bed, then 침실 3. A 집들이 brings
 * its own bed and swaps 침실 3 pieces for the set pieces it uses elsewhere.
 */
export function extras168c(concept, tour = null) {
  const base = CONCEPT_168C[concept.id];
  if (!base) return [];
  const items = [];
  if (concept.keep.includes('king')) items.push(bedSpec((tour && tourBed168c(tour)) || base.bed));
  const room3 = (tour && tour168c(tour)?.bedroom3) ?? base.room3.items;
  const swap = (spec) => (tour ? { ...spec, kind: tourKind(tour, spec.kind) } : spec);
  items.push(...room3.map((spec) => ({ ...swap(spec), ...(spec.candidates ? { candidates: spec.candidates.map((c) => (c.kind ? swap(c) : c)) } : {}) })));
  return items;
}
/** Korean name of 침실 3 for a concept on 168C. */
export const room3Name = (concept) => CONCEPT_168C[concept.id]?.room3.title ?? '침실 3';
