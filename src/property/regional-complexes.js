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
// 앱 자산 위치: assets/location/regional-complexes/<slug>/ (S12 complexes/<slug>/site/에서 JSON만 복사, 카드 그림은 webp로 변환).
const previewUrl = (slug, unitId) => new URL(`../../assets/location/regional-complexes/${slug}/previews/${unitId}.webp`, import.meta.url).href;
const siteContextUrl = (slug) => new URL(`../../assets/location/regional-complexes/${slug}/site-context.json`, import.meta.url).href;
const surroundingsUrl = (slug) => new URL(`../../assets/location/regional-complexes/${slug}/surroundings-context.json`, import.meta.url).href;
// 복층(levels가 2개 이상)은 아크로리버파크만 넣는다(12/7 아래층/위층 전환). 지역 단지에는 아직 복층이 없어 빼 둔다.
const singleLevel = (unit) => (unit.levels?.length ?? 1) <= 1;
const built = (unit) => ['structure', 'finished'].includes(unit.status);
const usable = (unit) => built(unit) && singleLevel(unit);
// 아크로리버파크 카탈로그 평형 원본 항목(복층 포함). 호수 연결은 unit-catalog.js가 한다.
export const ACRO_CATALOG_UNITS = Object.freeze((registry.complexes.find((complex) => complex.slug === ACRO_CATALOG_SLUG)?.units ?? []).filter(built));

export const REGIONAL_COMPLEXES = Object.freeze(registry.complexes.filter((complex) => complex.slug !== ACRO_CATALOG_SLUG && complex.units.some(usable)).map((complex) => {
  const units = complex.units.filter(usable).map((unit) => ({
    variant: regionalVariantKey(complex.slug, unit.unit_id), unitId: unit.unit_id,
    label: unit.label, areaType: unit.area_type, exclusive_m2: unit.exclusive_m2, supply_m2: unit.supply_m2,
    rooms: unit.rooms, finished: unit.status === 'finished', ceilingM: unit.ceiling_height_m ?? 2.6,
    modelDir: unit.suggested_app_path.replace(/\/$/, ''), glbName: unit.glb.split('/').pop(),
    // 단지투어 예시 평형 카드용(12/7). area_type은 areaType과 같은 값이다.
    area_type: unit.area_type,
    preview: unit.preview ? previewUrl(complex.slug, unit.unit_id) : null,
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
    siteReady: Boolean(complex.site_model),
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

// 지역 단지 단지투어 데이터(아크로 site-context, surroundings-context와 같은 형식). 처음 부를 때만 받고 캐시한다.
// 아크로나 단지 모델이 없는 단지는 null이다. load는 테스트에서 파일을 읽도록 바꿀 수 있다.
const fetchJson = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`단지 데이터를 불러오지 못했어요 (${response.status})`);
  return response.json();
};
const siteCache = new Map();
export function regionalSite(slug, {load = fetchJson} = {}) {
  const complex = regionalComplex(slug);
  if (!complex?.siteReady) return Promise.resolve(null);
  if (!siteCache.has(slug)) {
    const pending = Promise.all([load(siteContextUrl(slug)), load(surroundingsUrl(slug))])
      .then(([site, surroundings]) => ({ complex, site, surroundings }))
      .catch((error) => { siteCache.delete(slug); throw error; });
    siteCache.set(slug, pending);
  }
  return siteCache.get(slug);
}
