// What a plan needs beyond the catalog's five rooms: a bed in 안방 where the model has none,
// and furniture for a third small bedroom. Written for 168C 확장형 (우리 집), whose `Bedroom 3`
// zone only it had at first; the plans in unit-zones.js say which of the two they need
// (`primaryBed`, `bedroom3`), and their zones turn these specs like any other.

import { tourBed168c, tour168c, tourSpec } from './tour-furniture-spec.js';
import { TURN_SWAP, transformSpec } from './unit-zones.js';

const B3 = 'Bedroom 3', M = 'Master bedroom';

/** A living or dining spec (and its candidates) in the 168C frame: its axes swapped. */
export const turn168c = (item) => transformSpec(item, TURN_SWAP);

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
 * Items a plan adds after the concept's own (so piece indices still match the 112A plan):
 * a bed in 안방 when the plan has none (`primaryBed`: true for 168C's spot, or the plan's own
 * spec) and the concept would keep the 112A model bed, then 침실 3 where the plan has one (`bedroom3`). A 집들이 brings its own bed and swaps
 * 침실 3 pieces for the set pieces it uses elsewhere.
 */
export function extrasFor(concept, tour = null, { primaryBed = true, bedroom3 = true } = {}) {
  const base = CONCEPT_168C[concept.id];
  if (!base) return [];
  const items = [];
  if (primaryBed && concept.keep.includes('king')) {
    const kind = (tour && tourBed168c(tour)) || base.bed;
    items.push(primaryBed === true ? bedSpec(kind) : { kind, room: M, ...primaryBed });
  }
  if (!bedroom3) return items;
  const room3 = (tour && tour168c(tour)?.bedroom3) ?? base.room3.items;
  // A 집들이 leaves out the corner plant (it places plants in its own layouts).
  items.push(...room3.filter((spec) => !(tour && spec.kind === 'plant')).map((spec) => tourSpec(tour, spec)));
  return items;
}
/** Korean name of 침실 3 for a concept on 168C. */
export const room3Name = (concept) => CONCEPT_168C[concept.id]?.room3.title ?? '침실 3';
