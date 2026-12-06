import {REGIONAL_COMPLEXES} from '../../../src/property/regional-complexes.js';
export const ACRO={id:'acro-river-park',name:'아크로리버파크',address:'서울 서초구 신반포로15길 19',lat:37.50544718,lon:126.99321424,ready:true,source:'https://www.acro.co.kr/Posm_main.action?commonMap.CD_BIZ_LND=010366',sourceLabel:'ACRO 공식 소개 OSM 위치',basis:'준비된 체험 모델 실제 동, 층, 호수, 타입 대응 미확인'};
export const INHA={id:'inha-university',name:'인하대학교',address:'인천 미추홀구 인하로 100',lat:37.4501371,lon:126.6537133,kind:'campus',ready:true,source:'https://www.inha.ac.kr/kr/970/subview.do',sourceLabel:'인하대학교 공식 위치 안내',basis:'본캠퍼스 외관 체험 실내 준비 중'};
// 지역 등록 단지(12/6): 지도에서 고르면 대표 평형의 실내 3D로 연다. 단지투어와 평면은 준비 중이다.
export const REGIONAL_PLACES=Object.freeze(REGIONAL_COMPLEXES.map(c=>Object.freeze({id:c.id,name:c.name,address:c.address,lat:c.lat,lon:c.lon,ready:true,kind:'regional',region:c.region,aliases:c.aliases,sampleVariant:c.units[0].variant,source:`https://www.openstreetmap.org/?mlat=${c.lat}&mlon=${c.lon}`,sourceLabel:'OpenStreetMap 단지 경계 중심',basis:'카탈로그 도면 평형 3D'})));
export const PREPARED_PLACES=Object.freeze([ACRO,...REGIONAL_PLACES,INHA]);
const aliases=new Map([['아크로리버파크',ACRO],['인하대',INHA],['인하대학교',INHA],['인하대본캠퍼스',INHA],['인하대학교본캠퍼스',INHA],['inhauniversity',INHA]]);
const preparedPlace=query=>aliases.get(query.replaceAll(/\s/g,'').toLowerCase());
export function photonPlaces(data){
  if(!Array.isArray(data?.features))throw Error('검색 응답을 읽지 못했습니다.');
  const found=new Map();
  for(const f of data.features){const p=f.properties||{},[lon,lat]=f.geometry?.coordinates||[];if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)continue;
    const osmType={N:'node',W:'way',R:'relation'}[p.osm_type],id=String(p.osm_id||'');if(!osmType||!/^\d+$/.test(id))continue;
    const name=String(p.name||p.street||p.city||'선택한 위치').slice(0,180),address=[p.city,p.district,p.locality,p.street,p.housenumber].filter(Boolean).join(' ');
    const prepared=preparedPlace(name);
    if(prepared&&Math.hypot(lat-prepared.lat,lon-prepared.lon)<.006){found.set(prepared.id,prepared);continue;}
    const place={id:`osm:${osmType}:${id}`,name,address:address||p.country||'주소 정보 없음',lat,lon,ready:false,source:`https://www.openstreetmap.org/${osmType}/${id}`,sourceLabel:'OpenStreetMap Photon 검색',basis:'장소 정보 도면/3D 미등록'};found.set(place.id,place);
  }return [...found.values()];
}
export function createPlaceSearch(config){
 let last=0;
 return async query=>{
  query=query.trim();if(query.length<2||query.length>120)throw Error('검색어를 2~120자로 입력해 주세요.');
  // Prepared aliases never depend on a provider, API key, cached result or throttle.
  const prepared=preparedPlace(query);if(prepared)return [prepared];
  const key=`cortex-place-search-v2:${config.searchUrl}:${query}`;try{const cached=JSON.parse(localStorage.getItem(key));if(cached&&Date.now()-cached.at<86400000)return cached.places;}catch{}
  if(Date.now()-last<1100)throw Error('잠시 후 다시 검색해 주세요.');last=Date.now();
  const url=new URL(config.searchUrl);url.searchParams.set('q',query);url.searchParams.set('limit','8');
  // 브라우저 언어가 영어면 주소가 영어(Seoul Gwanghui-dong ...)로 오므로 현지 표기(한국어)로 고정한다.
  url.searchParams.set('lang','default');url.searchParams.set('lat',String(ACRO.lat));url.searchParams.set('lon',String(ACRO.lon));
  const response=await fetch(url,{signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error(`검색 연결 실패 (${response.status}). 지도에서 위치를 직접 선택할 수 있어요.`);
  const places=photonPlaces(await response.json());if(/아크로\s*리버파크/.test(query)&&!places.some(p=>p.ready))places.unshift(ACRO);
  try{localStorage.setItem(key,JSON.stringify({at:Date.now(),places}));}catch{}return places;
 };
}
