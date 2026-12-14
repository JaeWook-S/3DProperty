import { displayText } from '../../../src/display-text.js';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './map-service.css';
import {createPlanMeasurements} from './plan-measurements.js';
import {mountFloorplanDemo} from './floorplan-demo.js';
import {appendPlanArchitecture} from './plan-architecture.js';
import {appendPlanRoomLabel} from './plan-room-labels.js';
import {ACRO,INHA,PREPARED_PLACES} from './place-search.js';
import {VARIANTS,DEFAULT_VARIANT,buildViewerUrl} from './viewer-url.js';
import {lookupUnit,getUnitModelVariants} from '../../../src/property/unit-catalog.js';
import {regionalComplex,regionalUnitOf} from '../../../src/property/regional-complexes.js';
import {normalizeSelection,readSelection,writeSelection} from '../../../src/property/service-selection.js';

const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
// The embedded tour and indoor viewer have the same three regions in different positions.
const frameOutline = `<div class="frame-outline" aria-hidden="true" hidden>
  <div class="frame-outline-header"><i></i><i></i></div>
  <div class="frame-outline-controls"><i></i><i></i><i></i></div>
  <div class="frame-outline-canvas"><div class="frame-progress"><span></span><strong>0%</strong></div></div>
</div>`;
const NS='http://www.w3.org/2000/svg';
export function createMapService({host,viewerBase}){
 const initialRoute = history.state?.mapRoute;
 const viewerOrigin = new URL(viewerBase).origin;
 const fromApp = initialRoute?.fromApp ?? (history.length > 1 && Boolean(document.referrer) &&
  [location.origin, viewerOrigin].includes(new URL(document.referrer).origin));
 let query = initialRoute?.query ?? new URL(location.href).searchParams.get('query') ?? '';
 let searchFinished = Boolean(initialRoute?.searchFinished);
 let depth = initialRoute?.depth ?? 0;
 let indoorCanGoBack = false;
 let openComplexNext=false,selection=readSelection(location.href),places=initialRoute?.places ?? [],selected=null,map=null,markers=new Map(),searchSequence=0,planSequence=0,frameKey='',planData=null,siteFrameLoaded=false,siteSelectionRevision=0;
 if(selection.locationId!==INHA.id&&!Object.hasOwn(VARIANTS,selection.sampleVariant))selection.sampleVariant=DEFAULT_VARIANT;
 // 지역 단지 평형(마포 84A 등)은 그 단지에서만 쓴다. 다른 단지로 옮기면 아크로 기본 평면으로 돌린다(12/7: 아크로 단지 화면에 마포 평형이 뜨던 문제).
 const foreignRegional=(variant,locationId)=>{const owner=regionalUnitOf(variant)?.complex.id;return Boolean(owner)&&owner!==locationId;};
 if(foreignRegional(selection.sampleVariant,selection.locationId))selection.sampleVariant=DEFAULT_VARIANT;
 // 12/13: 등록 단지만 고를 수 있다. 예전 주소에 남은 지도 위치나 검색 위치는 지도 화면으로 돌린다.
 function restorePlace() {
  selected = PREPARED_PLACES.find(p => p.id === selection.locationId) ?? null;
  if (selected) selection = normalizeSelection({...selection, locationName:selected.name, address:selected.address, lat:selected.lat, lon:selected.lon});
  else if (selection.locationId) selection = normalizeSelection({mapLat:selection.mapLat, mapLon:selection.mapLon, mapZoom:selection.mapZoom, sampleVariant:selection.sampleVariant});
 }
 restorePlace();
 host.innerHTML=`<div class="explore-shell"><aside class="place-sidebar"><h1>새로운 집 찾기</h1><form id="place-search"><label for="place-query" class="visually-hidden">지역, 주소, 단지, 학교 검색</label><div class="search-field"><span aria-hidden="true">⌕</span><input id="place-query" type="search" placeholder="지역, 주소, 단지 또는 학교 이름" maxlength="120" autocomplete="off"><button type="submit">검색</button></div></form><div class="search-examples"><button data-search="아크로리버파크">아크로리버파크</button><button data-search="인하대">인하대</button></div><p id="search-status" class="map-status" role="status" aria-live="polite"></p><section id="plan-upload-card"></section><div class="result-heading registered-heading"><h2>Cortex 등록 단지</h2><span id="registered-count"></span></div><p class="result-note">3D로 둘러볼 수 있는 단지예요.</p><div id="registered-results" aria-label="Cortex 등록 단지"></div></aside><section class="map-workspace" aria-label="지도와 3D 탐색"><div class="map-toolbar"><div class="view-switch" role="group" aria-label="보기 전환"><button data-service-view="map" aria-pressed="true">지도</button><button data-service-view="site" aria-pressed="false" disabled>단지투어</button><button data-service-view="3d" aria-pressed="false" disabled>실내 3D</button></div></div><div id="map-stage"><div id="location-map" aria-label="위치 선택 지도"></div><p id="tile-status" role="status" hidden></p></div><div id="plan-stage" hidden><div class="plan-title"><div><h2 id="plan-name"></h2></div><div class="plan-zoom"><button id="plan-zoom-out" aria-label="평면 축소">−</button><button id="plan-fit">전체</button><button id="plan-zoom-in" aria-label="평면 확대">＋</button></div></div><div id="plan-measure-toolbar" class="plan-measure-toolbar"></div><label class="plan-room-picker" for="plan-room-select">공간 선택<select id="plan-room-select" aria-label="평면에서 볼 공간 선택"><option value="">전체 평면</option></select></label><svg id="service-plan" role="img" aria-label="미터 좌표 기반 체험 평면"></svg><div class="plan-room-actions"><p id="plan-room-note" role="status"></p><button id="plan-open-3d" type="button" disabled>실내 3D 열기</button></div><div id="plan-measure-output" class="plan-measure-output"></div><details class="selection-sources"><summary>도면 출처 측정 기준</summary><p id="plan-source"></p><p class="measurement-basis">아키스케치 좌표를 방 안쪽으로 해석한 모델 경계 기준입니다. 가구, 문짝, 마감 두께와 통행 여유를 반영한 값이나 현장 실측값은 아닙니다.</p></details></div><div id="site-stage" hidden>${frameOutline}<p id="site-load-status" class="frame-status" role="status" hidden></p><iframe id="site-tour-frame" title="아크로리버파크 3D 단지투어" allow="fullscreen" allowfullscreen></iframe></div><div id="viewer-stage" hidden>${frameOutline}<p id="viewer-load-status" class="frame-status" role="status" hidden></p><iframe id="service-viewer" title="Cortex 3D 공간" allow="fullscreen" allowfullscreen></iframe></div><p id="map-feedback" class="map-feedback" role="status" hidden></p></section></div>`;
 const sidebar=host.querySelector('.place-sidebar');
 // 12/14 데모: 사이드바에서 도면을 올리면 처리 단계와 3D 결과를 지도 자리에 띄운다.
 mountFloorplanDemo({card:host.querySelector('#plan-upload-card'),workspace:host.querySelector('.map-workspace')});
 const $=id=>host.querySelector('#'+id);
 let frame=$('service-viewer'),siteFrame=$('site-tour-frame');
 $('place-query').value = query;
 $('search-status').textContent = initialRoute?.status ?? '';
 const measurements=createPlanMeasurements({svg:$('service-plan'),toolbar:$('plan-measure-toolbar'),output:$('plan-measure-output'),onSelectRoom:choosePlanRoom});
 function choosePlanRoom(room){selection.room=room.id;selection.physicalRoom=room.id;save();drawPlan();}
 const isCampus=()=>selected?.id===INHA.id;
 const isResidential=()=>selected?.id===ACRO.id&&selected.ready===true;
 // 지역 등록 단지: 단지 모델이 없으면 실내 3D만 열 수 있고 단지투어는 '준비 중'으로 안내한다.
 const isRegional=()=>selected?.kind==='regional';
 // 단지 모델이 있는 지역 단지(12/7 6곳)는 단지투어를 연다.
 const regionalTour=()=>isRegional()&&Boolean(regionalComplex(selected.id)?.siteReady);
 function save(push = false) {
  selection = normalizeSelection(selection);
  const next = writeSelection(location.href, selection);
  if (query) next.searchParams.set('query', query);
  else next.searchParams.delete('query');
  if (push) depth++;
  const state = {...history.state, mapRoute:{depth, fromApp, query, places, searchFinished, status:$('search-status').textContent}};
  history[push ? 'pushState' : 'replaceState'](state, '', next);
  try { sessionStorage.setItem('cortex-service-selection',JSON.stringify(selection)); } catch {}
  return next;
 }
 // 등록 단지 표시 아이콘(아파트 건물).
 const BUILDING_ICON='<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 21V5l8-3v19M12 8l8 3v10M2 21h20"/><path d="M7 8h2M7 12h2M7 16h2M15 13h2M15 17h2"/></svg>';
 // 등록 단지 중 검색어와 맞는 곳. 검색어가 없으면 전부 보여 준다(이 화면에서 무엇을 볼 수 있는지 바로 알 수 있게).
 const squash=t=>String(t??'').replaceAll(/\s/g,'').toLowerCase();
 function registeredFor(text){
  const q=squash(text);
  if(!q)return [...PREPARED_PLACES];
  return PREPARED_PLACES.filter(p=>[p.name,p.address,p.region,...(p.aliases??[])].some(w=>{const n=squash(w);return n&&(n.includes(q)||q.includes(n));}));
 }
 function feedback(text){$('map-feedback').textContent=text;$('map-feedback').hidden=false;}
 function syncMarkers(){if(!map)return;for(const m of markers.values())m.remove();markers.clear();const visible=new Map([...PREPARED_PLACES,...(selected?[selected]:[])].map(p=>[p.id,p]));for(const p of visible.values()){const active=selected?.id===p.id;const marker=L.marker([p.lat,p.lon],{icon:L.divIcon({className:'place-pin'+(p.ready?' ready':'')+(active?' selected':''),html:p.ready?BUILDING_ICON:'•',iconSize:p.ready?[36,36]:[28,28]}),title:displayText(p.name),keyboard:true}).addTo(map);marker.bindTooltip(el('span', displayText(p.name)),{direction:'top',permanent:p.ready,className:p.ready?'place-name-tip':''});marker.on('click',()=>select(p));markers.set(p.id,marker);}}
 function placeCard(place){
  const button=el('button',undefined,'place-card'+(selected?.id===place.id?' selected':''));
  button.type='button';button.dataset.placeId=place.id;button.setAttribute('aria-pressed',String(selected?.id===place.id));
  button.append(el('strong', displayText(place.name)),el('small', displayText(place.address)));
  if(place.ready)button.append(el('span',place.kind==='campus'?'캠퍼스 3D로 보기':'3D로 보기','place-card-state'));
  button.onclick=()=>select(place);
  return button;
 }
 // 12/13: 등록 단지만 보여 준다. 검색어와 맞는 곳이 없으면 등록 단지 전체를 보여 준다.
 const shownPlaces=()=>{const matched=registeredFor(query);return matched.length?matched:[...PREPARED_PLACES];};
 function renderResults(){
  const registered=shownPlaces();
  $('registered-results').replaceChildren(...registered.map(placeCard));
  $('registered-count').textContent=`${registered.length}곳`;
  syncMarkers();
 }
 function chosenUnit(){return selection.locationId===ACRO.id?lookupUnit(selection.building,selection.floor,selection.unit):null;}
 function modelReady(){return isRegional()||isResidential()&&(getUnitModelVariants(chosenUnit()).length>0||selection.previewMode==='sample'&&!selection.unit);}
 function renderSelection(){
  selection=normalizeSelection(selection);
  selection.buildingType='';
  if(!chosenUnit()){selection.typeEvidence='';selection.typeScope='';}
  const campus=isCampus();
  siteFrame.title=campus?'인하대학교 캠퍼스 외관 3D':'아크로리버파크 3D 단지투어';
  for(const button of host.querySelectorAll('[data-service-view]')){
   const view=button.dataset.serviceView;
   button.hidden=campus&&view==='3d';
   // 12/6: 실내 3D 탭은 세대 준비 여부와 상관없이 켜 두고, 준비 안 된 세대는 누를 때 '준비 중'으로 안내한다.
   button.disabled=view!=='map'&&!selected?.ready;
   if(view==='site') button.textContent=campus?'캠퍼스 3D':'단지투어';
  }
  $('plan-open-3d').disabled=!modelReady()||!planData;
  renderResults();
 }
 // A new browsing context avoids inserting an iframe-only step in the browser's Back stack.
 function freshFrame(iframe) {
  if (!iframe.hasAttribute('src')) return iframe;
  const replacement = iframe.cloneNode(false);
  replacement.removeAttribute('src');
  iframe.replaceWith(replacement);
  return replacement;
 }
 function resetLocation() {
  planSequence++;
  planData = null;
  measurements.setPlan(null);
  siteSelectionRevision = 0;
  frame = freshFrame(frame);
  frameKey = '';
  indoorCanGoBack = false;
  siteFrame = freshFrame(siteFrame);
  siteFrameLoaded = false;
  clearTimeout(siteTimer);
  clearTimeout(viewerTimer);
 }
 function select(p, {pan=true}={}) {
  const changed = selected?.id !== p.id;
  selected = p;
  selection = {...selection, locationId:p.id, locationName:p.name, address:p.address, lat:p.lat, lon:p.lon};
  if (changed) {
   Object.assign(selection, {building:'', floor:null, unit:'', unitType:'unknown', room:'', physicalRoom:''});
   if (p.kind === 'regional') Object.assign(selection, {sampleVariant:p.sampleVariant, previewMode:'sample'});
   else if (foreignRegional(selection.sampleVariant, p.id)) selection.sampleVariant = DEFAULT_VARIANT;
   resetLocation();
  }
  renderSelection();
  setView(p.ready ? (p.kind === 'regional' && !regionalComplex(p.id)?.siteReady ? '3d' : 'site') : 'map', {newSelection:changed});
  if (pan && map) map.setView([p.lat,p.lon],Math.max(map.getZoom(),15),{animate:false});
 }
 let viewerTimer,siteTimer;
 let zoom=1;
 let planVariant = '';
 function setPlanBusy(busy) {
  $('service-plan').setAttribute('aria-busy', String(busy));
  $('plan-room-note').classList.toggle('visually-hidden', busy);
  for (const button of host.querySelectorAll('.plan-zoom button')) button.disabled = busy || !planData;
 }
 async function renderPlan() {
  const variant = selection.sampleVariant;
  $('plan-name').textContent = VARIANTS[variant].title + (chosenUnit() ? ` ${selection.building}동 ${selection.unit}호` : ' 체험 평면');
  if (planData && planVariant === variant) { drawPlan(); return; }
  const seq = ++planSequence;
  planData = null;
  $('plan-room-note').textContent = '평면 준비 중';
  $('plan-open-3d').disabled = true;
  $('plan-room-select').disabled = true;
  $('plan-room-select').replaceChildren(new Option('전체 평면', ''));
  $('plan-open-3d').textContent = '실내 3D 열기';
  $('plan-source').textContent = '';
  $('service-plan').replaceChildren();
  measurements.setPlan(null);
  setPlanBusy(true);
  try {
   const response = await fetch(`${import.meta.env.BASE_URL}floorplans/${variant}.json`);
   if (!response.ok) throw Error('평면 자료를 불러오지 못했습니다.');
   const data = await response.json();
   if (seq !== planSequence) return;
   planData = {...data, basis: displayText(data.basis), rooms: data.rooms.map(room => ({...room, name: displayText(room.name)}))};
   planVariant = variant;
   measurements.setPlan(planData);
   zoom = 1;
   drawPlan();
  } catch (error) {
   if (seq === planSequence) {
    planData = null;
    $('service-plan').replaceChildren();
    $('plan-room-note').textContent = error.message;
   }
  } finally {
   if (seq === planSequence) setPlanBusy(false);
  }
 }
 function drawPlan(){
  const svg=$('service-plan'),d=planData;if(!d)return;
  svg.replaceChildren();
  const [x1,z1,x2,z2]=d.bounds,pad=.45,w=(x2-x1+2*pad)/zoom,h=(z2-z1+2*pad)/zoom;
  svg.setAttribute('viewBox',`${(x1+x2-w)/2} ${(z1+z2-h)/2} ${w} ${h}`);
  const picker=$('plan-room-select'),all=el('option','전체 평면');all.value='';picker.replaceChildren(all);picker.disabled=false;
  d.rooms.forEach((r,i)=>{
   if(!r.polygon_m?.length)return;
   const active=selection.room===r.id||selection.physicalRoom===r.id;
   const option=el('option',`${i+1}. ${r.name}`);option.value=r.id;picker.append(option);
   const group=document.createElementNS(NS,'g');
   for(const [k,v] of Object.entries({tabindex:'0',role:'button','aria-label':r.name,'aria-pressed':String(active)}))group.setAttribute(k,v);
   group.dataset.room=r.id;
   const polygon=document.createElementNS(NS,'polygon');polygon.classList.add('plan-room-shape');
   polygon.setAttribute('points',r.polygon_m.map(p=>p.join(',')).join(' '));
   polygon.setAttribute('fill',active?'#c4dfbc':['#ecece2','#e4ece8','#f1e9df'][i%3]);
   polygon.setAttribute('stroke','#9aaa9d');polygon.setAttribute('stroke-width','1');polygon.setAttribute('vector-effect','non-scaling-stroke');group.append(polygon);
   group.onclick=()=>choosePlanRoom(r);
   group.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();choosePlanRoom(r);[...svg.querySelectorAll('[data-room]')].find(n=>n.dataset.room===r.id)?.focus({preventScroll:true});}};
   svg.append(group);
   appendPlanRoomLabel({svg,group,room:r,index:i});
  });
  appendPlanArchitecture(svg,d.architecture);
  const room=d.rooms.find(r=>r.id===selection.room||r.id===selection.physicalRoom);picker.value=room?.id||'';
  $('plan-room-note').textContent=room?`${room.name}${room.polygon_area_m2?` 좌표상 면적 ${room.polygon_area_m2.toFixed(2)}m²`:''}`:'';
  $('plan-open-3d').textContent=room?`${room.name} 실내 3D 열기`:'실내 3D 열기';$('plan-open-3d').disabled=!selected?.ready||!modelReady();
  $('plan-source').textContent=d.basis;measurements.setRoom(room);
 }
 $('plan-room-select').onchange=e=>{const r=planData?.rooms.find(r=>r.id===e.target.value);if(r)choosePlanRoom(r);else{selection.room='';selection.physicalRoom='';save();drawPlan();}};
 let planResizeFrame=0;
 const planObserver=new ResizeObserver(entries=>{if(!planData||!entries[0].contentRect.width||!entries[0].contentRect.height)return;cancelAnimationFrame(planResizeFrame);planResizeFrame=requestAnimationFrame(drawPlan);});
 planObserver.observe($('service-plan'));
 document.fonts?.ready.then(()=>{if(planData)drawPlan();});
 function viewerUrl(mode){
  let url;
  if(isCampus()){
   url=writeSelection(viewerBase,selection);
   // Keep the configured origin/path and return endpoint, never an indoor route.
   for(const key of ['variant','studio','entry','finish','lighting','quality','tours','roomId'])url.searchParams.delete(key);
   url.searchParams.set('embedded','1');
  }else url=new URL(buildViewerUrl(viewerBase,selection.sampleVariant,{entry:mode==='site'?'complex':'overview',selection,embedded:true}));
  if(mode==='site')url.searchParams.set('serviceTour','1');
  if(import.meta.env.DEV&&new URL(location.href).searchParams.has('test'))url.searchParams.set('test','1');url.hash='';return url.href;
 }
 // 스튜디오의 단지 화면(동, 층 선택과 잘라 보기)을 고른 동과 층으로 연다(entry=complex, 12/7).
 function complexViewerUrl(){const url=new URL(viewerUrl('3d'));url.searchParams.set('entry','complex');return url.href;}
 // 12/13: 3D 화면이 알려 주는 로딩 진행률(cortex:viewer-progress)을 틀 가운데에 보여 준다. 숫자는 짧게 세어 올라가고,
 // 다 열리면 100%를 잠깐 보인 뒤 틀을 걷는다(그동안에도 3D 화면은 바로 조작된다).
 const frameProgress = new WeakMap();
 function setFrameProgress(iframe, percent) {
  const node = iframe.parentElement.querySelector('.frame-progress strong');
  let state = frameProgress.get(iframe);
  if (!state) frameProgress.set(iframe, state = { shown: 0, target: 0, raf: 0, hide: 0 });
  if (percent === 0) { cancelAnimationFrame(state.raf); clearTimeout(state.hide); Object.assign(state, { shown: 0, target: 0, raf: 0 }); node.textContent = '0%'; return state; }
  state.target = Math.max(state.target, Math.min(100, Math.round(percent)));
  const step = () => { state.raf = 0; state.shown = Math.min(state.target, state.shown + Math.max(1, Math.ceil((state.target - state.shown) / 5))); node.textContent = `${state.shown}%`; if (state.shown < state.target) state.raf = requestAnimationFrame(step); };
  if (!state.raf) state.raf = requestAnimationFrame(step);
  return state;
 }
 function setFrameLoading(iframe, busy, message = '') {
  const stage = iframe.parentElement;
  const status = stage.querySelector('.frame-status');
  const outline = stage.querySelector('.frame-outline');
  if (busy) {
   stage.querySelector('.frame-progress span').textContent = iframe === siteFrame ? '3D 단지를 불러오고 있어요' : '3D 세대 모델을 불러오고 있어요';
   setFrameProgress(iframe, 0); outline.classList.remove('frame-done'); outline.hidden = false;
  } else if (!outline.hidden && !message) {
   const state = setFrameProgress(iframe, 100); outline.classList.add('frame-done');
   state.hide = setTimeout(() => { outline.hidden = true; outline.classList.remove('frame-done'); }, 400);
  } else outline.hidden = true;
  iframe.setAttribute('aria-busy', String(busy));
  if (busy) iframe.setAttribute('aria-hidden', 'true');
  else iframe.removeAttribute('aria-hidden');
  iframe.inert = busy;
  status.classList.toggle('visually-hidden', busy);
  status.hidden = !message;
  status.textContent = message;
 }
 function setView(view, {record=true, newSelection=false}={}){
  // 12/13: 평면 탭을 뺐다. 예전 주소나 메시지가 평면을 열면 실내 3D로 연다.
  if(view==='plan')view='3d';
  if(isRegional()&&view==='site'&&!regionalTour()){feedback('이 단지의 단지투어는 준비 중이에요. 실내 3D로 둘러볼 수 있어요.');return;}
  if(view!=='map'&&!selected?.ready){feedback('이 위치에는 등록된 도면과 3D 모델이 없습니다.');return;}
  // 단지 화면(넓은 화면으로 보기)은 세대 모델 없이 열린다.
  const complexView=view==='3d'&&openComplexNext;openComplexNext=false;
  if(!complexView&&view==='3d'&&!modelReady()&&chosenUnit()){feedback(`${selection.building}동 ${selection.unit}호 실내 3D는 준비 중입니다.`);return;}
  if(!complexView&&view==='3d'&&!modelReady()){feedback(isCampus()?'인하대학교 실내 공간은 준비 중입니다. 캠퍼스 외관을 둘러보세요.':'단지투어에서 3D가 준비된 세대를 선택하세요.');view='site';}else $('map-feedback').hidden=true;
  const push = record && (view !== selection.serviceView || newSelection);
  selection.serviceView = view;
  sidebar.hidden = view !== 'map';
  save(push);
  if (frame.hasAttribute('src')) frame.contentWindow?.postMessage({type:'cortex:visibility', visible:view === '3d'}, viewerOrigin);
  if (siteFrame.hasAttribute('src')) siteFrame.contentWindow?.postMessage({type:'cortex:visibility', visible:view === 'site'}, viewerOrigin);
  $('map-stage').hidden=view!=='map';$('plan-stage').hidden=view!=='plan';$('site-stage').hidden=view!=='site';$('viewer-stage').hidden=view!=='3d';for(const b of host.querySelectorAll('[data-service-view]'))b.setAttribute('aria-pressed',String(b.dataset.serviceView===view));
  if (view === 'map') {
   requestAnimationFrame(() => map?.invalidateSize());
   if (query && !searchFinished) submitSearch(query, false);
  }
  if (view === 'plan') renderPlan();
  if (view === 'site') {
   if (!siteFrameLoaded) {
    siteFrameLoaded = true;
    siteFrame = freshFrame(siteFrame);
    setFrameLoading(siteFrame, true, isCampus() ? '캠퍼스 준비 중' : '단지투어 준비 중');
    clearTimeout(siteTimer);
    siteTimer = setTimeout(() => {
     siteFrameLoaded = false;
     setFrameLoading(siteFrame, false, '3D 공간 로딩이 오래 걸립니다. 지도에서 위치를 다시 선택하면 재시도합니다.');
    }, 45000);
    siteFrame.src = viewerUrl('site');
   } else siteFrame.contentWindow?.postMessage({type:'cortex:selection',selection,selectionRevision:siteSelectionRevision},new URL(viewerBase).origin);
  }
  if (view === '3d') {
   try {
    const url = complexView ? complexViewerUrl() : viewerUrl(view), key = JSON.stringify([selection.locationId, '3d', complexView ? 'complex' : 'unit']);
    if (key !== frameKey) {
     frameKey = key;
     frame = freshFrame(frame);
     indoorCanGoBack = false;
     setFrameLoading(frame, true, '실내 3D 준비 중');
     clearTimeout(viewerTimer);
     viewerTimer = setTimeout(() => setFrameLoading(frame, false, '로딩이 오래 걸립니다. 아래 별도 창 링크로 다시 열 수 있어요.'), 45000);
     frame.src = url;
    } else frame.contentWindow?.postMessage({type:'cortex:selection',selection},new URL(viewerBase).origin);
   } catch (error) { feedback(error.message); }
  }
 }
 // 12/13: 외부 지도 검색 없이 등록 단지에서만 찾는다.
 function submitSearch(text, record = true) {
  text = text.trim();
  $('place-query').value = text;
  ++searchSequence;
  const push = record && (text !== query || !searchFinished);
  places = [];
  query = text;
  searchFinished = true;
  $('search-status').textContent = !text || registeredFor(text).length ? '' : '등록된 단지가 아니에요. 아래 Cortex 등록 단지에서 골라 주세요.';
  save(push);
  renderResults();
  if (map && selection.serviceView === 'map') map.fitBounds(shownPlaces().map(p=>[p.lat,p.lon]),{padding:[70,70],maxZoom:15,animate:false});
 }
 $('place-search').onsubmit=e=>{e.preventDefault();submitSearch($('place-query').value);};host.querySelectorAll('[data-search]').forEach(b=>b.onclick=()=>submitSearch(b.dataset.search));
 host.querySelectorAll('[data-service-view]').forEach(button=>button.onclick=()=>setView(button.dataset.serviceView));
 $('plan-open-3d').onclick=()=>setView('3d');
 $('plan-zoom-in').onclick=()=>{zoom=Math.min(2.5,zoom*1.25);drawPlan();};$('plan-zoom-out').onclick=()=>{zoom=Math.max(.65,zoom/1.25);drawPlan();};$('plan-fit').onclick=()=>{zoom=1;drawPlan();};

 window.addEventListener('message',event=>{
  const fromSite=event.source===siteFrame.contentWindow,fromInterior=event.source===frame.contentWindow;if(event.origin!==viewerOrigin||!fromSite&&!fromInterior)return;const m=event.data;
  if(fromSite&&Number.isSafeInteger(m?.selectionRevision)){if(m.selectionRevision<siteSelectionRevision&&['cortex:selection','cortex:open-plan','cortex:open-interior'].includes(m.type))return;siteSelectionRevision=Math.max(siteSelectionRevision,m.selectionRevision);}
  if (m?.type === 'cortex:viewer-progress' && Number.isFinite(m.percent)) { const target = fromSite ? siteFrame : frame; if (target.getAttribute('aria-busy') === 'true') setFrameProgress(target, m.percent); return; }
  if(m?.type==='cortex:viewer-ready'){if(fromSite){clearTimeout(siteTimer);siteFrameLoaded=true;setFrameLoading(siteFrame,false);siteFrame.contentWindow.postMessage({type:'cortex:selection',selection,selectionRevision:siteSelectionRevision},viewerOrigin);siteFrame.contentWindow.postMessage({type:'cortex:visibility',visible:selection.serviceView==='site'},viewerOrigin);}else{clearTimeout(viewerTimer);setFrameLoading(frame,false);frame.contentWindow.postMessage({type:'cortex:visibility',visible:selection.serviceView==='3d'},viewerOrigin);}}
  if (m?.type === 'cortex:viewer-error') {
   if (fromSite) { clearTimeout(siteTimer); siteFrameLoaded = false; }
   else { clearTimeout(viewerTimer); frameKey = ''; }
   setFrameLoading(fromSite ? siteFrame : frame, false, '공간을 불러오지 못했습니다. 지도로 돌아가 다시 시도해 주세요.');
  }
  if (fromInterior && m?.type === 'cortex:viewer-history') indoorCanGoBack = m.canGoBack === true;
  if (selection.serviceView !== (fromSite ? 'site' : '3d')) return;
  if (m?.type === 'cortex:back') { goBack(); return; }
  if (m?.type === 'cortex:show-map') { setView('map'); return; }
  // 단지투어의 '넓은 화면으로 보기'(12/7, S11 버튼): 고른 동과 층으로 스튜디오의 단지 화면을 연다.
  if (fromSite && m?.type === 'cortex:open-complex' && isResidential()) {
   const building = typeof m.building === 'string' && m.building ? m.building : selection.building;
   const floor = Number.isSafeInteger(m.floor) && m.floor > 0 ? m.floor : null;
   if (building !== selection.building || floor !== selection.floor) selection = {...selection, building, floor: floor ?? selection.floor, unit: ''};
   renderSelection();
   openComplexNext = true;
   setView('3d');
   return;
  }
  // 지역 단지 단지투어: 동, 층과 예시 평형만 받는다. 평면과 넓은 화면은 아크로만 있어 무시한다(단지투어가 '준비 중' 안내).
  if (fromSite && regionalTour() && ['cortex:selection', 'cortex:open-interior'].includes(m?.type)) {
   const next = normalizeSelection(m.selection);
   if (next.locationId !== selection.locationId) return;
   const ownVariant = regionalUnitOf(next.sampleVariant)?.complex.id === selection.locationId;
   selection = {...selection, building:next.building, floor:next.floor, unit:'', unitType:'unknown', room:'', physicalRoom:'',
    previewMode:'sample', sampleVariant: ownVariant ? next.sampleVariant : selection.sampleVariant};
   renderSelection();
   save();
   if (m.type === 'cortex:open-interior' && ownVariant) setView('3d');
   return;
  }
  const chooseUnit = m?.type === 'cortex:selection' || m?.type === 'cortex:open-plan' || (fromSite && m?.type === 'cortex:open-interior');
  if (!chooseUnit || !isResidential()) return;
  const next = normalizeSelection(m.selection);
  if (next.locationId !== selection.locationId) return;
  if (fromInterior && (next.building !== selection.building || next.floor !== selection.floor || next.unit !== selection.unit)) return;
  selection = {...selection, building:next.building, floor:next.floor, unit:next.unit, unitType:next.unitType,
   renovationState:'unknown', previewMode:next.previewMode,
   sampleVariant:Object.hasOwn(VARIANTS,next.sampleVariant) ? next.sampleVariant : selection.sampleVariant,
   room:next.room, physicalRoom:next.physicalRoom};
  renderSelection();
  save();
  if (m.type === 'cortex:open-plan') setView('plan');
  else if (m.type === 'cortex:open-interior') setView('3d');
 });
 function goBack() {
  if (depth > 0 || fromApp || (selection.serviceView === '3d' && indoorCanGoBack)) {
   history.back();
   return;
  }
  // A shared URL opened in a new tab has no prior application screen.
  if (selection.serviceView === '3d' || selection.serviceView === 'plan') setView('site', {record:false});
  else if (selection.serviceView === 'site') setView('map', {record:false});
  else {
   const home = new URL(viewerBase);
   home.searchParams.set('studio', '1');
   location.replace(home);
  }
 }
 document.getElementById('service-back').onclick = goBack;
 window.addEventListener('popstate', event => {
  const route = event.state?.mapRoute;
  if (!route) return;
  const previous = selection;
  ++searchSequence;
  $('place-search button').disabled = false;
  selection = readSelection(location.href);
  depth = route.depth;
  places = route.places;
  query = route.query;
  searchFinished = route.searchFinished;
  $('place-query').value = query;
  $('search-status').textContent = route.status;
  restorePlace();
  if (previous.locationId !== selection.locationId) resetLocation();
  else siteSelectionRevision++;
  if (map && selection.serviceView === 'map') {
   map.setView([selection.mapLat ?? selected?.lat ?? ACRO.lat,selection.mapLon ?? selected?.lon ?? ACRO.lon],selection.mapZoom ?? 13,{animate:false});
  }
  renderSelection();
  setView(selection.serviceView, {record:false});
 });
 const ready = fetch(`${import.meta.env.BASE_URL}map-config.json`).then(response => {
  if (!response.ok) throw Error('지도 설정을 불러오지 못했습니다.');
  return response.json();
 }).then(config => {
  map = L.map($('location-map'),{zoomControl:false}).setView(
   [selection.mapLat ?? selected?.lat ?? ACRO.lat,selection.mapLon ?? selected?.lon ?? ACRO.lon], selection.mapZoom ?? 13);
  L.control.zoom({position:'bottomright'}).addTo(map);
  L.control.scale({imperial:false,position:'bottomleft'}).addTo(map);
  L.tileLayer(config.tileUrl,{maxZoom:config.maxZoom || 19, keepBuffer:0, updateWhenIdle:true, attribution:config.attribution})
   .on('tileerror', () => {
    $('tile-status').hidden = false;
    $('tile-status').textContent = '배경 지도를 불러오지 못했습니다. 검색 목록과 선택 정보는 계속 사용할 수 있어요.';
   }).addTo(map);
  map.on('moveend', () => {
   if (selection.serviceView !== 'map') return;
   const center = map.getCenter();
   selection.mapLat = +center.lat.toFixed(6);
   selection.mapLon = +center.lng.toFixed(6);
   selection.mapZoom = map.getZoom();
   save();
  });
  renderSelection();
  setView(selected?.ready ? selection.serviceView : 'map', {record:false});
 }).catch(error => { $('search-status').textContent = error.message; renderSelection(); throw error; });
 renderSelection();if(import.meta.env.DEV&&new URL(location.href).searchParams.has('test'))window.__mapService={state:()=>({selection,selected,places,loaded3d:Boolean(frame.src),loadedSite:Boolean(siteFrame.src),zoom:map?.getZoom()}),ready};
 return{selection:()=>selection,resize:()=>map?.invalidateSize(),ready};
}
