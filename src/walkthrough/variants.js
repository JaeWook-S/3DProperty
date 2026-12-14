import archisketchBasic from '../../assets/models/acro-river-park/168c/archisketch-details-v2/basic/model-info.json';
import archisketchExpanded from '../../assets/models/acro-river-park/168c/archisketch-vr-kitchen-v2/expanded/model-info.json';
import archisketch112Basic from '../../assets/models/acro-river-park/112a/archisketch-metric-v1/basic/model-info.json';
import archisketch112Expanded from '../../assets/models/acro-river-park/112a/archisketch-metric-v1/expanded/model-info.json';
import { archisketchWebData, bindArchisketchModel } from './archisketch-model.js';
import { REGIONAL_COMPLEXES } from '../property/regional-complexes.js';
import { ACRO_STRUCTURE_MODELS } from '../property/unit-catalog.js';
import { takesThemes } from '../concepts/unit-zones.js';
const archisketchNote = '아키스케치 좌표 기반 구조입니다. 천장 2.50m 일반 문짝 0.80×2.40m. 벽 두께, 일부 창호, 문 개폐 방향은 가정이며 확장형 VR을 참고해 주방, 욕실, 마감을 재현했으며 집기 치수는 배치 가정값입니다. 기본형은 같은 마감을 구조에 맞게 적용했습니다. 가구 치수와 문 하드웨어, 개폐 방식은 설계 가정/제안이며 실제 시공 상태는 확인되지 않았습니다.';

const definitions = {
  '112a-basic-archisketch': {
    label:'기본형', unitType:'112A', ...archisketchWebData(archisketch112Basic),
    prepareModel:bindArchisketchModel, structureOnly:false, coordinateBased:true,
    url:new URL('../../assets/models/acro-river-park/112a/archisketch-metric-v1/basic/acro112a-basic.glb',import.meta.url).href,
    note:'아키스케치 기본형 좌표 기반 구조입니다. 천장 2.60m. 문, 창 높이는 카탈로그 기준이며 벽 두께, 창틀 여유는 가정값입니다. 최신 도면과 신발장 치수로 현관을 구분하고, 참고 이미지에 맞춰 아일랜드, 4인 식탁, 소파, 책상을 배치했습니다. 소파는 제품 규격이며 나머지 가구에는 설계 가정값이 포함됩니다. 좁은 미닫이문의 개폐 방식과 식탁 배치는 통로 확보를 위한 제안이며, 실제 시공 상태는 확인되지 않았습니다.',
  },
  '112a-expanded-archisketch': {
    label:'확장형', unitType:'112A', ...archisketchWebData(archisketch112Expanded),
    prepareModel:bindArchisketchModel, structureOnly:false, coordinateBased:true,
    url:new URL('../../assets/models/acro-river-park/112a/archisketch-metric-v1/expanded/acro112a-expanded.glb',import.meta.url).href,
    note:'아키스케치 확장형 좌표 기반 구조입니다. 천장 2.60m. 문, 창 높이는 카탈로그 기준이며 벽 두께, 창틀 여유는 가정값입니다. 최신 도면과 신발장 치수로 현관을 구분하고, 참고 이미지에 맞춰 아일랜드, 4인 식탁, 소파, 책상을 배치했습니다. 소파는 제품 규격이며 나머지 가구에는 설계 가정값이 포함됩니다. 좁은 미닫이문의 개폐 방식과 식탁 배치는 통로 확보를 위한 제안이며, 실제 시공 상태는 확인되지 않았습니다.',
  },
  '168c-basic-archisketch': {
    label: '기본형', unitType: '168C', ...archisketchWebData(archisketchBasic),
    prepareModel: bindArchisketchModel, structureOnly: false, coordinateBased: true,
    url: new URL('../../assets/models/acro-river-park/168c/archisketch-details-v2/basic/acro168c-basic.glb', import.meta.url).href,
    note: archisketchNote,
  },
  '168c-expanded-archisketch': {
    label: '확장형', unitType: '168C', ...archisketchWebData(archisketchExpanded),
    prepareModel: bindArchisketchModel, structureOnly: false, coordinateBased: true,
    url: new URL('../../assets/models/acro-river-park/168c/archisketch-vr-kitchen-v2/expanded/acro168c-expanded.glb', import.meta.url).href,
    note: archisketchNote,
  },
};
// 구조 평형(아크로리버파크 호수용 52개, 지역 단지 평형)은 수가 많아서, 모델 정보와 3D 파일 주소를 그 평면을
// 처음 열 때(load) 불러온다. 첫 화면에서 한꺼번에 받으면 시작이 느려진다.
// 복층 평형(12/7)은 catalog-duplex-v1에 있고 모델 정보에 층별 방(levels)이 들어 있다.
// 지역 단지 마감 평형(12/14, S12 finish-v1)은 finish-v1에 있다. 단지 목록(registry.json)의 suggested_app_path가 그 폴더를 가리킨다.
const lazyInfo = import.meta.glob(['../../assets/models/*/*/catalog-structure-v1/model-info.json', '../../assets/models/*/*/catalog-duplex-v1/model-info.json', '../../assets/models/*/*/finish-v1/model-info.json', '../../assets/models/acro-river-park/*/archisketch-structure-v1/*/model-info.json'], { import: 'default' });
const lazyGlb = import.meta.glob(['../../assets/models/*/*/catalog-structure-v1/*.glb', '../../assets/models/*/*/catalog-duplex-v1/*.glb', '../../assets/models/*/*/finish-v1/*.glb', '../../assets/models/acro-river-park/*/archisketch-structure-v1/*/*.glb'], { query: '?url', import: 'default' });
function lazyDefinition({ dir, glbName, unitType, ...fields }) {
  const readInfo = lazyInfo[`../../${dir}/model-info.json`], readUrl = lazyGlb[`../../${dir}/${glbName}`];
  if (!readInfo || !readUrl) return null;
  let loading = null, buffer = null;
  const definition = {
    unitType, prepareModel: bindArchisketchModel, structureOnly: true, coordinateBased: true, info: null, url: null, ...fields,
    load: () => loading ??= Promise.all([readInfo(), readUrl()])
      .then(([info, url]) => {
        Object.assign(definition, archisketchWebData({ ...info, unit_type: unitType }), { url });
        // The plan's row in src/concepts/unit-zones.js, for the concept planner.
        if (definition.planKey) definition.info.planKey = definition.planKey;
        return definition;
      })
      .catch((error) => { loading = null; throw error; }),
    // 호수를 고른 순간 3D 파일을 받아 두면 실내 3D를 열 때 기다리지 않는다. 받아 둔 것은 한 번 쓰면 비운다.
    prefetch: () => buffer ??= definition.load().then((d) => fetch(d.url)).then((response) => {
      if (!response.ok) throw new Error(`${response.status}`);
      return response.arrayBuffer();
    }).catch((error) => { buffer = null; throw error; }),
    takeBuffer: () => { const taken = buffer; buffer = null; return taken; },
  };
  return definition;
}
const formLabel = (form) => (form === 'basic' ? '기본형' : '확장형');
// unitOnly: 그 타입 호수를 골랐을 때만 평면 목록에 넣는다.
for (const model of ACRO_STRUCTURE_MODELS) {
  const definition = lazyDefinition({ dir: model.modelDir, glbName: model.glbName, unitType: model.label, label: formLabel(model.form),
    unitOnly: true, bakedLighting: !model.finished, area: { supplyM2: model.supplyM2, exclusiveM2: model.exclusiveM2 },
    duplex: model.levels > 1,
    note: `아크로리버파크 ${model.label} ${formLabel(model.form)}. 아키스케치 도면 좌표로 만든 구조${model.finished ? '에 바닥, 벽, 주방, 욕실 마감을 넣었습니다. 주방과 일부 설비 위치는 가정값입니다' : '입니다'}. 천장 ${model.ceilingM}m.${model.levels > 1 ? ' 복층이며 두 층의 외곽을 맞춰 층고 2.9m(가정)로 쌓았고 계단은 단순화했습니다.' : ''}` });
  if (definition) definitions[model.variant] = definition;
}
// 지역 등록 단지 평형. regional에 단지 id가 있고, 아크로리버파크 평면 목록에는 넣지 않는다.
for (const complex of REGIONAL_COMPLEXES) for (const unit of complex.units) {
  const definition = lazyDefinition({ dir: unit.modelDir, glbName: unit.glbName, unitType: unit.label,
    label: unit.title.slice(unit.label.length + 1), structureOnly: !unit.finished, regional: complex.id, complexName: complex.name,
    // 집들이 themes apply to these structure models: furniture, wall colour and floor finish.
    planKey: unit.variant, themeable: takesThemes(unit.variant),
    area: unit.supply_m2 && unit.exclusive_m2 ? { supplyM2: unit.supply_m2, exclusiveM2: unit.exclusive_m2 } : null,
    note: `${complex.name} ${unit.title}. 카탈로그 도면 좌표로 만든 구조${unit.finished ? '에 바닥, 벽, 주방, 욕실 마감을 넣었습니다. 주방과 일부 설비 위치는 가정값입니다' : '입니다'}. 천장 ${unit.ceilingM}m.` });
  if (definition) definitions[unit.variant] = definition;
}
export const DEFAULT_VARIANT = '112a-expanded-archisketch';
export const VARIANTS = definitions;
// Existing shared links now open the corresponding current coordinate-based model.
const previousKeys = {basic:'112a-basic-archisketch',expanded:'112a-expanded-archisketch','168c-basic':'168c-basic-archisketch','168c-expanded':'168c-expanded-archisketch'};
export function resolveVariant(key) {
  const current = previousKeys[key] || key;
  return Object.hasOwn(VARIANTS,current) ? current : DEFAULT_VARIANT;
}
export const variantTitle = definition => `${definition.complexName ? `${definition.complexName} ` : ''}${definition.unitType} ${definition.label}`;
// complex: 지역 단지 id(없으면 아크로리버파크). 그 단지의 평면만 넣는다.
// include: 고른 호수에 맞는 평면 키(없으면 호수 전용 평면은 빼고 전부). keep: 지금 열린 평면은 늘 넣는다.
export function populateVariantSelect(select, complex = null, { include = null, keep = null } = {}) {
  select.replaceChildren();
  for (const [key, definition] of Object.entries(VARIANTS)) {
    if ((definition.regional ?? null) !== complex) continue;
    if (key !== keep && (include ? !include.includes(key) : definition.unitOnly)) continue;
    const option = document.createElement('option'); option.value=key;
    option.textContent=variantTitle(definition); select.append(option);
  }
}
// 평면의 3D 파일을 미리 받아 둔다(처음 열 때 불러오는 평면만 해당). 실패해도 열 때 다시 받는다.
export function prefetchVariant(key) {
  VARIANTS[key]?.prefetch?.().catch(() => {});
}
