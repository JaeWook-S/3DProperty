// Snapshot of what the plan adapter (src/concepts/coordinate-plan.js) hands the planner for the
// catalog concepts on the finished plans. tests/unit-zones.test.js compares against it, so a
// change to the zone table that moves 112A or 168C layouts shows up as a diff.
//   node tools/house-tours/concept-input-snapshot.mjs            → prints the bare-concept snapshot
//   node tools/house-tours/concept-input-snapshot.mjs --tours    → also every 집들이 (for one-off comparisons)
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CONCEPTS } from '../../src/concepts/catalog.js';
import { conceptForTour, TOUR_FURNITURE_SETS } from '../../src/concepts/tour-furniture-spec.js';
import { TOURS } from '../../src/house-tours/tours.js';
import { coordinateConceptInput } from '../../src/concepts/coordinate-plan.js';
import { archisketchWebData } from '../../src/walkthrough/archisketch-model.js';

export const SNAPSHOT_PLANS = {
  '112a-basic-archisketch': 'acro-river-park/112a/archisketch-metric-v1/basic',
  '112a-expanded-archisketch': 'acro-river-park/112a/archisketch-metric-v1/expanded',
  '168c-expanded-archisketch': 'acro-river-park/168c/archisketch-vr-kitchen-v2/expanded',
};
export const planInfo = (dir) => archisketchWebData(JSON.parse(readFileSync(new URL(`../../assets/models/${dir}/model-info.json`, import.meta.url)))).info;
// What the planner reads: zone ids and bounds, the items, the kept kinds and room names.
// JSON drops undefined; an empty candidate list means the same as none.
export function normalize(input) {
  const item = ({ candidates, ...rest }) => (candidates?.length ? { ...rest, candidates } : rest);
  return JSON.parse(JSON.stringify({
    variant: input.variant, search: input.search, keep: input.concept.keep, roomNames: input.concept.rooms,
    rooms: input.rooms.map((r) => ({ id: r.id, sourceRoomId: r.sourceRoomId ?? null, name_ko: r.name_ko ?? null, bounds_m: r.bounds_m, validation: r.validationRoom?.id ?? null })),
    items: input.concept.items.map(item),
  }));
}
export function snapshot({ tours = false } = {}) {
  const out = {};
  for (const [plan, dir] of Object.entries(SNAPSHOT_PLANS)) {
    const info = planInfo(dir);
    out[plan] = {};
    for (const concept of CONCEPTS) out[plan][concept.id] = normalize(coordinateConceptInput(concept, info, plan));
    if (tours) for (const tour of TOURS) {
      const concept = conceptForTour(CONCEPTS.find((c) => c.id === tour.concept), tour.id);
      out[plan][`tour:${tour.id}`] = normalize(coordinateConceptInput(concept, info, plan));
    }
  }
  return out;
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) process.stdout.write(JSON.stringify(snapshot({ tours: process.argv.includes('--tours') })));
