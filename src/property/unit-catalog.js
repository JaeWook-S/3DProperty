import catalog from './acro-unit-catalog.json' with { type: 'json' };
import { ACRO_CATALOG_UNITS } from './regional-complexes.js';

// This is a small metadata lookup, not a set of Three.js scenes or GLB models.
const EMPTY = Object.freeze([]);
const VARIANTS = Object.freeze({
  '112A': Object.freeze(['112a-basic-archisketch', '112a-expanded-archisketch']),
  '168C': Object.freeze(['168c-basic-archisketch', '168c-expanded-archisketch']),
});
export const UNIT_CATALOG_SOURCE = Object.freeze({ ...catalog.source });

// 12/6: 검토를 마친 마감 모델(112A, 168C) 말고도 아키스케치 도면으로 만든 구조 모델을 같은 타입 호수에 붙인다.
// 화면에서는 구조 모델을 따로 구분하지 않는다. 카탈로그 타입 '110.68E'는 모델 이름 '110E'(정수 부분과 글자)로 맞춘다.
const typeLabel = (type) => {
  const match = /^(\d+)\.\d+([A-Z]+(?:-\d+)?)$/.exec(String(type));
  return match ? match[1] + match[2] : null;
};
// 79.24E 확장형은 아키스케치에 78E로 올라 있다(전용 59.98㎡로 같음).
// 318.75B-3은 아키스케치 도면이 없어 B-2 모델을 임시로 쓴다(12/6 사용자 결정). 공급, 전용, 방, 욕실 수와
// 같은 층 라인 구성이 B-2와 같아 같은 평면으로 추정하지만 좌우 반전 여부는 네이버 평면도로 확인 전이다.
const LABEL_BY_FORM = Object.freeze({
  '79.24E': Object.freeze({ expanded: '78E' }),
  '318.75B-3': Object.freeze({ basic: '318B-2', expanded: '318B-2' }),
});
const typeOfModel = (label, form) => catalog.types.find((t) => (LABEL_BY_FORM[t.type]?.[form] ?? typeLabel(t.type)) === label);
const structureModel = (fields) => {
  const type = typeOfModel(fields.label, fields.form);
  return Object.freeze({ ...fields, supplyM2: type?.supplyM2 ?? fields.supplyM2, exclusiveM2: type?.exclusiveM2 ?? fields.exclusiveM2 });
};
// 12/14: 앱 전용 평형 6개는 S12 finish-v1(바닥, 벽, 주방, 욕실 마감)을 연다. 168D 확장형은 원본 욕실 1의 두 번째
// 변기를 세면대로 고친 판이다. 같은 층 보기(src/paired-floor, floor-five-unit.js)는 자체 바닥, 벽, 문 덧씌우기가
// 있어 계속 구조 모델(archisketch-structure-v1)을 쓴다. 이 목록은 실내 3D에만 적용된다.
const FINISHED_APP_UNITS = new Set(['211A_basic', '211A_expanded', '145F_basic', '145F_expanded', '168D_basic', '168D_expanded']);
// 앱에 먼저 있던 구조 모델(층 미리보기용)과 S12가 카탈로그 도면으로 만든 46개.
export const ACRO_STRUCTURE_MODELS = Object.freeze([
  ...['145F', '168D', '211A'].flatMap((label) => ['basic', 'expanded'].map((form) => {
    const id = label.toLowerCase(), key = `${label}_${form}`;
    if (FINISHED_APP_UNITS.has(key)) return structureModel({ variant: `${id}-${form}-archisketch`, label, form, ceilingM: 2.6,
      modelDir: `assets/models/seoul-seocho-acro-river-park/${key}/finish-v1`, glbName: `seoul-seocho-acro-river-park-${key}-finish.glb`, finished: true });
    return structureModel({ variant: `${id}-${form}-archisketch`, label, form, ceilingM: 2.6,
      modelDir: `assets/models/acro-river-park/${id}/archisketch-structure-v1/${form}`, glbName: `acro${id}-${form}-archisketch.glb` });
  })),
  ...ACRO_CATALOG_UNITS.map((unit) => {
    const form = unit.area_type === '기본형' ? 'basic' : 'expanded';
    return structureModel({ variant: `${unit.label.toLowerCase()}-${form}-catalog`, label: unit.label, form,
      ceilingM: unit.ceiling_height_m ?? 2.6, supplyM2: unit.supply_m2, exclusiveM2: unit.exclusive_m2,
      modelDir: unit.suggested_app_path.replace(/\/$/, ''), glbName: unit.glb.split('/').pop(), levels: unit.levels?.length ?? 1,
      // 12/14: S12 finish-v1(바닥, 벽, 주방, 욕실 마감)이 들어간 평형.
      finished: unit.status === 'finished' });
  }),
]);
function structureVariants(type) {
  const pick = (form) => ACRO_STRUCTURE_MODELS.find((m) => m.form === form && m.label === (LABEL_BY_FORM[type]?.[form] ?? typeLabel(type)))?.variant;
  const keys = [pick('basic'), pick('expanded')].filter(Boolean);
  return keys.length ? Object.freeze(keys) : EMPTY;
}
const typeVariants = catalog.types.map((t) => (t.modelType ? VARIANTS[t.modelType] || EMPTY : structureVariants(t.type)));
const typeModel = catalog.types.map((t, index) => t.modelType ?? (typeVariants[index].length ? typeLabel(t.type) : null));
const recordVariants = new WeakMap();

const buildings = new Map(), byUnit = new Map(), byFloor = new Map();
for (const [building, rows] of Object.entries(catalog.buildings)) {
  const records = rows.map(([floor, line, unit, typeIndex]) => {
    const record = Object.freeze({ building, floor, line, unit, ...catalog.types[typeIndex], modelType: typeModel[typeIndex] });
    recordVariants.set(record, typeVariants[typeIndex]);
    return record;
  });
  buildings.set(building, Object.freeze(records));
  for (const record of records) {
    byUnit.set(`${building}/${record.floor}/${record.unit}`, record);
    const key = `${building}/${record.floor}`;
    if (!byFloor.has(key)) byFloor.set(key, []);
    byFloor.get(key).push(record);
  }
}
for (const [key, rows] of byFloor) byFloor.set(key, Object.freeze(rows));

function validBuilding(value) {
  return typeof value === 'string' && buildings.has(value);
}
function floorNumber(value) {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^[1-9]\d*$/.test(value))) return null;
  const floor = Number(value);
  return Number.isInteger(floor) && floor > 0 && floor <= 100 ? floor : null;
}
export function getBuildingUnits(building) {
  return validBuilding(building) ? buildings.get(building) : EMPTY;
}
export function getFloorUnits(building, floor) {
  floor = floorNumber(floor);
  return validBuilding(building) && floor !== null ? byFloor.get(`${building}/${floor}`) || EMPTY : EMPTY;
}
export function lookupUnit(building, floor, unit) {
  floor = floorNumber(floor);
  if (!validBuilding(building) || floor === null || typeof unit !== 'string') return null;
  return byUnit.get(`${building}/${floor}/${unit}`) || null;
}
export function getUnitModelVariants(record) {
  // Verify the record comes from this catalog, including its model/type fields.
  if (!record || lookupUnit(record.building, record.floor, record.unit) !== record) return EMPTY;
  return recordVariants.get(record) || EMPTY;
}
export function variantForUnit(record, requested) {
  const allowed = getUnitModelVariants(record);
  if (!allowed.length) return null;
  if (allowed.includes(requested)) return requested;
  // 기본형을 고르던 중이면 기본형, 아니면 확장형. 한쪽만 있는 타입(114F)은 있는 쪽을 쓴다.
  const basic = typeof requested === 'string' && (requested === 'basic' || /-basic(?:-|$)/.test(requested));
  return allowed.find((key) => key.includes(basic ? '-basic-' : '-expanded-')) ?? allowed[0];
}
