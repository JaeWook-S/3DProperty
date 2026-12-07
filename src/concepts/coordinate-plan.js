// Semantic catalog rooms mapped onto the current coordinate model. Planning zones
// only: no wall, room polygon or furniture dimensions are rescaled. Which model room and
// rectangle each zone uses, and how its specs turn, is the plan's row in unit-zones.js.
import { UNIT_ZONES, TURN_NONE, planKeyOf, transformSpec, zonesFor, tableSpot } from './unit-zones.js';
import { extrasFor, room3Name } from './plan-168c.js';
import { tourKind, layOut } from './tour-furniture-spec.js';

export function conceptRoomId(id, info, planKey = planKeyOf(info)) {
  return UNIT_ZONES[planKey]?.zones[id]?.room ?? id;
}
// A featured 집들이 set keeps its own table; kit concepts fall back to the kit tables, and a
// restored 집들이 to the same tables as the shared GLBs.
const diningCandidates = (concept, item, [x, z]) => (concept.furnitureSet && !concept.kitFallback ? item.candidates
  : ['dining4', 'dining2'].map((kind) => ({ kind: tourKind(concept.furnitureSet ?? null, kind), x: ['at', x], z: ['at', z] })));

/**
 * A concept ready for planConcept on one plan: its zones, the living, dining and bedroom specs
 * turned into the plan's frame, the dining table on the plan's table spot, and what only that
 * plan needs appended (a bed where 안방 has none, 침실 3 where there is one).
 *
 * A 집들이 may lay out rooms for one plan itself (`concept.planLayouts[planKey]`, zone -> specs
 * written in that plan's own metres): those specs replace the zone's generic pieces as they are,
 * and a zone laid out that way gets no appended bed or 침실 3 pieces. `keys` names each item
 * across plans (`zone#n` for the generic pieces, `own:` and `extra:` for the others) and
 * `ownZones` lists the zones laid out for this plan, for the fit comparison (house-tours/fit.js).
 */
export function coordinateConceptInput(concept, info, planKey = planKeyOf(info)) {
  const plan = UNIT_ZONES[planKey];
  if (!plan) return { concept, rooms: info.rooms, variant: info.variant, search: false };
  const own = concept.planLayouts?.[planKey] ?? null;
  const rooms = zonesFor(planKey, info, own ? Object.keys(own) : []), center = tableSpot(planKey, info, rooms);
  const turnOf = (item) => plan.zones[[].concat(item.room).find((id) => plan.zones[id])]?.turn ?? TURN_NONE;
  const at = { x: ['at', center[0]], z: ['at', center[1]] };
  const counts = new Map(), keyOf = new Map();
  const named = (item, prefix = '') => {
    const zone = [].concat(item.room)[0], n = counts.get(prefix + zone) ?? 0;
    counts.set(prefix + zone, n + 1);
    keyOf.set(item, `${prefix}${zone}#${n}`);
    return item;
  };
  const generic = concept.items.map((item) => named(item));
  const ownSpecs = new Set();
  const laid = own ? layOut(generic, Object.fromEntries(Object.entries(own).map(([zone, specs]) => [zone, specs.map((spec) => { ownSpecs.add(spec); return named(spec, 'own:'); })]))) : generic;
  const keys = [];
  const items = laid.map((item) => {
    keys.push(keyOf.get(item));
    if (ownSpecs.has(item)) return item;
    if (item.room !== 'Kitchen') return transformSpec(item, turnOf(item));
    // The table's face turns with the room; its spot is the plan's, set after turning. Plan
    // overrides written for a 112A kitchen do not apply to a table that stands on that spot.
    const { variants, ...table } = transformSpec(item, turnOf(item));
    return { ...table, ...at, candidates: (diningCandidates(concept, item, center) ?? []).map((c) => ({ ...transformSpec(c, turnOf(item)), ...at })) };
  });
  const extras = extrasFor(concept, concept.furnitureSet ?? null, { primaryBed: own?.['Master bedroom'] ? false : plan.primaryBed, bedroom3: own?.['Bedroom 3'] ? false : plan.bedroom3 })
    .map((item) => { keys.push(keyOf.get(named(item, 'extra:'))); return transformSpec(item, turnOf(item)); });
  return { concept: { ...concept, keep: plan.primaryBed ? concept.keep.filter((kind) => kind !== 'king') : concept.keep,
    rooms: plan.bedroom3 ? { ...concept.rooms, 'Bedroom 3': room3Name(concept) } : concept.rooms, items: [...items, ...extras] },
  rooms, variant: info.variant, search: true, keys, ownZones: own ? Object.keys(own) : [] };
}
