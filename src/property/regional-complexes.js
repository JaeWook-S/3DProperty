// 지역 등록 단지(12/6, 카탈로그 도면으로 만든 평형 모델). 지도 검색의 'Cortex 등록 단지', 홈 검색,
// 실내 3D 평면 목록에 쓴다. 마감 없이 구조만 있는 평형은 화면에서 따로 구분하지 않고 코드에서만
// finished(false)와 평면 정의의 structureOnly로 다룬다.
import registry from '../../assets/location/regional-complexes/registry.json' with { type: 'json' };

export const regionalVariantKey = (slug, unitId) => `${slug}--${unitId.toLowerCase()}`;
// 도로명 주소의 괄호(동, 단지 이름)는 목록에서 길어서 뺀다.
const shortAddress = (address) => String(address ?? '').replace(/\s*\(.*\)\s*$/, '').trim();

// 아크로리버파크 카탈로그 평형은 이미 있는 아크로 단지(호수 목록)에 붙일 것이라 지역 단지로 따로 세우지 않는다.
// 복층 위아래가 떨어진 도면처럼 검토가 필요한 평형(needs_review)은 넣지 않는다.
const ACRO_CATALOG_SLUG = 'seoul-seocho-acro-river-park';
const usable = (unit) => ['structure', 'finished'].includes(unit.status);
// 아크로리버파크 카탈로그 평형 원본 항목. 호수 연결은 unit-catalog.js가 한다.
export const ACRO_CATALOG_UNITS = Object.freeze((registry.complexes.find((complex) => complex.slug === ACRO_CATALOG_SLUG)?.units ?? []).filter(usable));

export const REGIONAL_COMPLEXES = Object.freeze(registry.complexes.filter((complex) => complex.slug !== ACRO_CATALOG_SLUG && complex.units.some(usable)).map((complex) => {
  const units = complex.units.filter(usable).map((unit) => ({
    variant: regionalVariantKey(complex.slug, unit.unit_id), unitId: unit.unit_id,
    label: unit.label, areaType: unit.area_type, exclusive_m2: unit.exclusive_m2, supply_m2: unit.supply_m2,
    rooms: unit.rooms, finished: unit.status === 'finished', ceilingM: unit.ceiling_height_m ?? 2.6,
    modelDir: unit.suggested_app_path.replace(/\/$/, ''), glbName: unit.glb.split('/').pop(),
  }));
  // 같은 이름의 평형이 둘이면(송도 84 두 장) 번호를 붙여 고를 수 있게 한다.
  for (const unit of units) {
    const same = units.filter((u) => u.label === unit.label && u.areaType === unit.areaType);
    unit.title = `${unit.label} ${unit.areaType}${same.length > 1 ? ` ${same.indexOf(unit) + 1}` : ''}`;
  }
  return Object.freeze({
    id: complex.slug, name: complex.name, region: complex.region,
    address: shortAddress(complex.address_road), lat: complex.lat, lon: complex.lon,
    aliases: [complex.catalog_name, complex.address_jibun].filter(Boolean),
    units: Object.freeze(units),
  });
}));

export const regionalComplex = (id) => REGIONAL_COMPLEXES.find((c) => c.id === id) ?? null;
export const regionalUnitOf = (variant) => {
  for (const complex of REGIONAL_COMPLEXES) {
    const unit = complex.units.find((u) => u.variant === variant);
    if (unit) return { complex, unit };
  }
  return null;
};
