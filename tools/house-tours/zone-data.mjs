// Plans a 집들이 can be applied to, with their model rooms, openings, plan image and planning
// zones (src/concepts/unit-zones.js), as JSON for the Python image tools in this folder.
//   node tools/house-tours/zone-data.mjs [tour-id]   (with a tour: also its placements per plan)
import { readFileSync } from 'node:fs';
import { REGIONAL_COMPLEXES } from '../../src/property/regional-complexes.js';
import { archisketchWebData } from '../../src/walkthrough/archisketch-model.js';
import { UNIT_ZONES, zonesFor } from '../../src/concepts/unit-zones.js';
import { CONCEPTS } from '../../src/concepts/catalog.js';
import { conceptForTour } from '../../src/concepts/tour-furniture-spec.js';
import { coordinateConceptInput } from '../../src/concepts/coordinate-plan.js';
import { planConcept } from '../../src/concepts/planner.js';
import { TOURS } from '../../src/house-tours/tours.js';

const root = new URL('../../', import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, root)));
const ACRO = [
  ['112a-basic-archisketch', '112A 기본형', 'assets/models/acro-river-park/112a/archisketch-metric-v1/basic', 'apps/web/public/previews/acro-types/112A_basic.webp'],
  ['112a-expanded-archisketch', '112A 확장형', 'assets/models/acro-river-park/112a/archisketch-metric-v1/expanded', 'apps/web/public/previews/acro-types/112A_expanded.webp'],
  ['168c-expanded-archisketch', '168C 확장형', 'assets/models/acro-river-park/168c/archisketch-vr-kitchen-v2/expanded', 'apps/web/public/previews/acro-types/168C_expanded.webp'],
];
/** Every plan with a plan image: key, title, model info (web form), doors, raw info, image path. */
export function planSources() {
  const plans = ACRO.map(([key, title, dir, image]) => ({ key, title, raw: read(`${dir}/model-info.json`), image }));
  for (const complex of REGIONAL_COMPLEXES) for (const unit of complex.units) {
    plans.push({ key: unit.variant, title: `${complex.name} ${unit.title}`, raw: { ...read(`${unit.modelDir}/model-info.json`), unit_type: unit.label },
      image: `assets/location/regional-complexes/${complex.id}/previews/${unit.unitId}.webp` });
  }
  return plans.map((plan) => ({ ...plan, ...archisketchWebData(plan.raw) }));
}
const fixedFittings = (raw) => (raw.fixtures ?? []).filter((f) => !f.movable && f.bottom_m <= 1.4 && f.top_m >= .1)
  .flatMap((f) => (f.collision_footprints_m || [f.bounds_m]).map(([x1, z1, x2, z2]) => ({ id: f.id, kind: f.id, x: (x1 + x2) / 2, z: (z1 + z2) / 2, width: x2 - x1, depth: z2 - z1, height: f.top_m, angle: 0 })));
export function layoutOn(plan, tourId) {
  const tour = TOURS.find((t) => t.id === tourId), concept = conceptForTour(CONCEPTS.find((c) => c.id === tour.concept), tour.id);
  const adapted = coordinateConceptInput(concept, plan.info, plan.key);
  const king = (plan.raw.fixtures ?? []).find((f) => f.id === 'primary-king');
  const existing = concept.keep.includes('king') && king ? fixedFittings({ fixtures: [{ ...king, movable: false }] }).map((k) => ({ ...k, kind: 'king' })) : [];
  return planConcept(adapted.concept, { ...adapted, doors: plan.doors, existing, obstacles: fixedFittings(plan.raw) });
}
if (process.argv[1]?.endsWith('zone-data.mjs')) {
  const tourId = process.argv[2] ?? null;
  process.stdout.write(JSON.stringify(planSources().map((plan) => ({
    key: plan.key, title: plan.title, image: plan.image, bounds: plan.raw.bounds_m,
    rooms: plan.info.rooms.map((r) => ({ id: r.id, kind: r.kind, polygon: r.polygon_m, bounds: r.bounds_m })),
    openings: plan.raw.openings.map((o) => ({ id: o.id, kind: o.kind, center: o.center_m, axis: o.axis, width: o.width_m })),
    zones: UNIT_ZONES[plan.key] ? zonesFor(plan.key, plan.info).map((z) => ({ id: z.id, bounds: z.bounds_m, turn: z.turn })) : [],
    placements: tourId && UNIT_ZONES[plan.key] ? layoutOn(plan, tourId).placements.map((p) => ({ kind: p.kind, x: p.x, z: p.z, width: p.width, depth: p.depth, angle: p.angle, room: p.room })) : [],
  }))));
}
