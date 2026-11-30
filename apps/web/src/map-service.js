import { displayText } from '../../../src/display-text.js';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './map-service.css';
import {createPlanMeasurements} from './plan-measurements.js';
import {appendPlanArchitecture} from './plan-architecture.js';
import {appendPlanRoomLabel} from './plan-room-labels.js';
import {ACRO,INHA,PREPARED_PLACES,createPlaceSearch} from './place-search.js';
import {VARIANTS,DEFAULT_VARIANT,buildViewerUrl} from './viewer-url.js';
import {lookupUnit,getUnitModelVariants} from '../../../src/property/unit-catalog.js';
import {normalizeSelection,readSelection,writeSelection} from '../../../src/property/service-selection.js';

const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
// The embedded tour and indoor viewer have the same three regions in different positions.
const frameOutline = `<div class="frame-outline" aria-hidden="true" hidden>
  <div class="frame-outline-header"><i></i><i></i></div>
  <div class="frame-outline-controls"><i></i><i></i><i></i></div>
  <div class="frame-outline-canvas"></div>
</div>`;
const NS='http://www.w3.org/2000/svg';
export function createMapService({host,viewerBase}){
 let selection=readSelection(location.href),places=[],selected=null,map=null,markers=new Map(),search,searchSequence=0,planSequence=0,frameKey='',planData=null,siteFrameLoaded=false,siteSelectionRevision=0;
 if(selection.locationId!==INHA.id&&!Object.hasOwn(VARIANTS,selection.sampleVariant))selection.sampleVariant=DEFAULT_VARIANT;
 const prepared=PREPARED_PLACES.find(p=>p.id===selection.locationId);
 if(prepared){selected=prepared;selection=normalizeSelection({...selection,locationName:prepared.name,address:prepared.address,lat:prepared.lat,lon:prepared.lon});}
 else if(selection.locationId&&selection.lat!==null&&selection.lon!==null){selected={id:selection.locationId,name:selection.locationName||'선택한 위치',address:selection.address,lat:selection.lat,lon:selection.lon,ready:false,source:`https://www.openstreetmap.org/?mlat=${selection.lat}&mlon=${selection.lon}`,sourceLabel:'URL에 저장한 위치 세대 정보 미확인'};}
 host.innerHTML=`<div class="explore-shell"><aside class="place-sidebar"><h1>새로운 집 찾기</h1><form id="place-search"><label for="place-query" class="visually-hidden">지역, 주소, 단지, 학교 검색</label><div class="search-field"><span aria-hidden="true">⌕</span><input id="place-query" type="search" placeholder="지역, 주소, 단지 또는 학교 이름" maxlength="120" autocomplete="off"><button type="submit">검색</button></div></form><div class="search-examples"><button data-search="서울역">서울역</button><button data-search="인하대">인하대</button></div><p id="search-status" class="map-status" role="status" aria-live="polite"></p><div class="result-heading" hidden><h2>검색 결과</h2><span id="result-count"></span></div><div id="place-results" aria-label="위치 검색 결과"></div><button id="clear-selected-point" class="subtle" type="button" hidden>위치 선택 해제</button>
  <section id="plan-request" hidden><h3>등록된 도면 없음</h3>
    <button id="save-plan-request">도면 요청 초안 저장</button>
    <p id="request-status" role="status"></p>
    <a id="download-plan-request" hidden download="cortex-floorplan-request.json">요청서 다운로드</a>
  </section></aside><section class="map-workspace" aria-label="지도와 평면 탐색"><div class="map-toolbar"><div class="view-switch" role="group" aria-label="보기 전환"><button data-service-view="map" aria-pressed="true">지도</button><button data-service-view="site" aria-pressed="false" disabled>단지투어</button><button data-service-view="plan" aria-pressed="false" disabled>평면</button><button data-service-view="3d" aria-pressed="false" disabled>실내 3D</button></div><button id="copy-location-link" title="현재 선택 링크 복사">링크 복사</button></div><div id="map-stage"><div id="location-map" aria-label="위치 선택 지도"></div><p id="tile-status" role="status" hidden></p><a class="map-issue" href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">지도 오류 알리기 ↗</a></div><div id="plan-stage" hidden><div class="plan-title"><div><h2 id="plan-name"></h2></div><div class="plan-zoom"><button id="plan-zoom-out" aria-label="평면 축소">−</button><button id="plan-fit">전체</button><button id="plan-zoom-in" aria-label="평면 확대">＋</button></div></div><div id="plan-measure-toolbar" class="plan-measure-toolbar"></div><label class="plan-room-picker" for="plan-room-select">공간 선택<select id="plan-room-select" aria-label="평면에서 볼 공간 선택"><option value="">전체 평면</option></select></label><svg id="service-plan" role="img" aria-label="미터 좌표 기반 체험 평면"></svg><div class="plan-room-actions"><p id="plan-room-note" role="status"></p><button id="plan-open-3d" type="button" disabled>실내 3D 열기</button></div><div id="plan-measure-output" class="plan-measure-output"></div><details class="selection-sources"><summary>도면 출처 측정 기준</summary><p id="plan-source"></p><p class="measurement-basis">아키스케치 좌표를 방 안쪽으로 해석한 모델 경계 기준입니다. 가구, 문짝, 마감 두께와 통행 여유를 반영한 값이나 현장 실측값은 아닙니다.</p></details></div><div id="site-stage" hidden>${frameOutline}<p id="site-load-status" class="frame-status" role="status" hidden></p><iframe id="site-tour-frame" title="아크로리버파크 3D 단지투어" allow="fullscreen" allowfullscreen></iframe></div><div id="viewer-stage" hidden>${frameOutline}<p id="viewer-load-status" class="frame-status" role="status" hidden></p><iframe id="service-viewer" title="Cortex 3D 공간" allow="fullscreen" allowfullscreen></iframe><div class="viewer-recovery"><a id="standalone-viewer" target="_blank" rel="noopener">별도 창으로 열기 ↗</a></div></div><p id="map-feedback" class="map-feedback" role="status" hidden></p></section></div>`;
 const sidebar=host.querySelector('.place-sidebar');
 const $=id=>host.querySelector('#'+id),frame=$('service-viewer'),siteFrame=$('site-tour-frame');
 const measurements=createPlanMeasurements({svg:$('service-plan'),toolbar:$('plan-measure-toolbar'),output:$('plan-measure-output'),onSelectRoom:choosePlanRoom});
 function choosePlanRoom(room){selection.room=room.id;selection.physicalRoom=room.id;save();drawPlan();}
 const isCampus=()=>selected?.id===INHA.id;
 const isResidential=()=>selected?.id===ACRO.id&&selected.ready===true;
 function save(){selection=normalizeSelection(selection);const next=writeSelection(location.href,selection);history.replaceState(null,'',next);try{sessionStorage.setItem('cortex-service-selection',JSON.stringify(selection));}catch{}return next;}
 function feedback(text){$('map-feedback').textContent=text;$('map-feedback').hidden=false;}
 const isPoint=p=>p?.id?.startsWith('point:')===true;
 function syncMarkers(){if(!map)return;for(const m of markers.values())m.remove();markers.clear();const visible=new Map([...PREPARED_PLACES,...places,...(selected?[selected]:[])].map(p=>[p.id,p]));for(const p of visible.values()){const active=selected?.id===p.id;const marker=L.marker([p.lat,p.lon],{icon:L.divIcon({className:'place-pin'+(p.ready?' ready':'')+(isPoint(p)?' point':'')+(active?' selected':''),html:p.ready?'3D':isPoint(p)?'+':'•',iconSize:p.ready?[42,30]:[28,28]}),title:displayText(p.name),keyboard:true}).addTo(map);marker.bindTooltip(el('span', displayText(p.name)),{direction:'top'});marker.on('click',()=>select(p));markers.set(p.id,marker);}}
 function renderResults(){
  const list=$('place-results');
  const listed=places.filter(p=>!isPoint(p));
  list.replaceChildren();
  host.querySelector('.result-heading').hidden=!listed.length;
  $('result-count').textContent=`${listed.length}곳`;
  for(const place of listed){
   const button=el('button',undefined,'place-card'+(selected?.id===place.id?' selected':''));
   button.type='button';
   button.dataset.placeId=place.id;
   button.setAttribute('aria-pressed',String(selected?.id===place.id));
   button.append(el('strong', displayText(place.name)));
   if(!place.ready) button.append(el('small', displayText(place.address)));
   button.onclick=()=>select(place);
   list.append(button);
  }
  syncMarkers();
 }
 function chosenUnit(){return selection.locationId===ACRO.id?lookupUnit(selection.building,selection.floor,selection.unit):null;}
 function modelReady(){return isResidential()&&(getUnitModelVariants(chosenUnit()).length>0||selection.previewMode==='sample'&&!selection.unit);}
 function renderSelection(){
  selection=normalizeSelection(selection);
  selection.buildingType='';
  if(!chosenUnit()){selection.typeEvidence='';selection.typeScope='';}
  const campus=isCampus();
  $('clear-selected-point').hidden=!isPoint(selected);
  $('plan-request').hidden=!selected||selected.ready;
  siteFrame.title=campus?'인하대학교 캠퍼스 외관 3D':'아크로리버파크 3D 단지투어';
  for(const button of host.querySelectorAll('[data-service-view]')){
   const view=button.dataset.serviceView;
   const interior=view==='plan'||view==='3d';
   button.hidden=campus&&interior;
   button.disabled=view!=='map'&&(!selected?.ready||interior&&!modelReady());
   if(view==='site') button.textContent=campus?'캠퍼스 3D':'단지투어';
  }
  $('plan-open-3d').disabled=!modelReady()||!planData;
  renderResults();
 }
 function select(p,{pan=true,reset=true,openTour=true}={}){const changed=selected?.id!==p.id;selected=p;selection={...selection,locationId:p.id,locationName:p.name,address:p.address,lat:p.lat,lon:p.lon,...(changed&&reset?{building:'',floor:null,unit:'',unitType:'unknown',room:'',physicalRoom:''}:{})};if(changed){planSequence++;planData=null;measurements.setPlan(null);selection=normalizeSelection(selection);siteSelectionRevision=0;frame.removeAttribute('src');frameKey='';siteFrame.removeAttribute('src');siteFrameLoaded=false;clearTimeout(siteTimer);clearTimeout(viewerTimer);$('download-plan-request').hidden=true;$('request-status').textContent='';}renderSelection();if(pan&&map)map.setView([p.lat,p.lon],Math.max(map.getZoom(),15));if(p.ready&&openTour)setView('site');else if(!p.ready&&selection.serviceView!=='map')setView('map');else save();}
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
 function setFrameLoading(iframe, busy, message = '') {
  const stage = iframe.parentElement;
  const status = stage.querySelector('.frame-status');
  stage.querySelector('.frame-outline').hidden = !busy;
  iframe.setAttribute('aria-busy', String(busy));
  if (busy) iframe.setAttribute('aria-hidden', 'true');
  else iframe.removeAttribute('aria-hidden');
  iframe.inert = busy;
  status.classList.toggle('visually-hidden', busy);
  status.hidden = !message;
  status.textContent = message;
 }
 function setView(view){
  if(view!=='map'&&!selected?.ready){feedback('이 위치에는 등록된 도면과 3D 모델이 없습니다.');return;}
  if(['plan','3d'].includes(view)&&!modelReady()){feedback(isCampus()?'인하대학교 실내 공간은 준비 중입니다. 캠퍼스 외관을 둘러보세요.':'단지투어에서 평면이 등록된 세대를 선택하세요.');view='site';}else $('map-feedback').hidden=true;
  selection.serviceView=view;sidebar.hidden=view!=='map';save();frame.contentWindow?.postMessage({type:'cortex:visibility',visible:view==='3d'},new URL(viewerBase).origin);siteFrame.contentWindow?.postMessage({type:'cortex:visibility',visible:view==='site'},new URL(viewerBase).origin);
  $('map-stage').hidden=view!=='map';$('plan-stage').hidden=view!=='plan';$('site-stage').hidden=view!=='site';$('viewer-stage').hidden=view!=='3d';for(const b of host.querySelectorAll('[data-service-view]'))b.setAttribute('aria-pressed',String(b.dataset.serviceView===view));
  if(view==='map')requestAnimationFrame(()=>map?.invalidateSize());if(view==='plan')renderPlan();
  if (view === 'site') {
   if (!siteFrameLoaded) {
    siteFrameLoaded = true;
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
    const url = viewerUrl(view), key = JSON.stringify([selection.locationId, '3d']);
    $('standalone-viewer').href = url;
    if (key !== frameKey) {
     frameKey = key;
     setFrameLoading(frame, true, '실내 3D 준비 중');
     clearTimeout(viewerTimer);
     viewerTimer = setTimeout(() => setFrameLoading(frame, false, '로딩이 오래 걸립니다. 아래 별도 창 링크로 다시 열 수 있어요.'), 45000);
     frame.src = url;
    } else frame.contentWindow?.postMessage({type:'cortex:selection',selection},new URL(viewerBase).origin);
   } catch (error) { feedback(error.message); }
  }
 }
 async function submitSearch(q){$('place-query').value=q;const seq=++searchSequence;if(!search){feedback('지도 검색 연결을 준비하고 있습니다.');return;}$('search-status').textContent='검색 중…';$('place-search button').disabled=true;try{const found=await search(q);if(seq!==searchSequence)return;places=found;$('search-status').textContent=found.length ? '' : '검색 결과가 없습니다.';renderResults();if(found.length&&map)map.fitBounds(found.map(p=>[p.lat,p.lon]),{padding:[70,70],maxZoom:15});}catch(e){if(seq===searchSequence)$('search-status').textContent=e.message;}finally{if(seq===searchSequence)$('place-search button').disabled=false;}}
 $('place-search').onsubmit=e=>{e.preventDefault();submitSearch($('place-query').value);};host.querySelectorAll('[data-search]').forEach(b=>b.onclick=()=>submitSearch(b.dataset.search));
 $('clear-selected-point').onclick=()=>{if(!isPoint(selected))return;selected=null;selection=normalizeSelection({mapLat:selection.mapLat,mapLon:selection.mapLon,mapZoom:selection.mapZoom,sampleVariant:selection.sampleVariant});renderSelection();setView('map');$('search-status').textContent='위치 선택을 해제했습니다.';$('location-map').focus();};
 host.querySelectorAll('[data-service-view]').forEach(button=>button.onclick=()=>setView(button.dataset.serviceView));
 $('plan-open-3d').onclick=()=>setView('3d');
 $('plan-zoom-in').onclick=()=>{zoom=Math.min(2.5,zoom*1.25);drawPlan();};$('plan-zoom-out').onclick=()=>{zoom=Math.max(.65,zoom/1.25);drawPlan();};$('plan-fit').onclick=()=>{zoom=1;drawPlan();};
 let requestBlob; $('save-plan-request').onclick=()=>{const request={schema:'cortex.floorplan-request.draft.v1',createdAt:new Date().toISOString(),status:'local_draft_not_submitted',selection,source:selected?.source,requested:['floorplan','unit_mapping','3d_model']};try{localStorage.setItem('cortex-floorplan-request:'+selection.locationId,JSON.stringify(request));if(requestBlob)URL.revokeObjectURL(requestBlob);requestBlob=URL.createObjectURL(new Blob([JSON.stringify(request,null,2)],{type:'application/json'}));$('download-plan-request').href=requestBlob;$('download-plan-request').hidden=false;$('request-status').textContent='요청 초안을 이 브라우저에 저장했습니다. JSON으로 내려받을 수 있으며 서버에는 접수되지 않았습니다.';}catch{$('request-status').textContent='브라우저 저장 공간을 사용할 수 없습니다.';}};
 $('copy-location-link').onclick=async()=>{const url=save();try{await navigator.clipboard.writeText(url.href);feedback('현재 위치와 보기의 링크를 복사했습니다.');}catch{feedback('주소창의 URL에 현재 선택이 저장되어 있습니다. 주소를 복사해 주세요.');}};
 const viewerOrigin=new URL(viewerBase).origin;
 window.addEventListener('message',event=>{
  const fromSite=event.source===siteFrame.contentWindow,fromInterior=event.source===frame.contentWindow;if(event.origin!==viewerOrigin||!fromSite&&!fromInterior)return;const m=event.data;
  if(fromSite&&Number.isSafeInteger(m?.selectionRevision)){if(m.selectionRevision<siteSelectionRevision&&['cortex:selection','cortex:open-plan','cortex:open-interior'].includes(m.type))return;siteSelectionRevision=Math.max(siteSelectionRevision,m.selectionRevision);}
  if(m?.type==='cortex:viewer-ready'){if(fromSite){clearTimeout(siteTimer);siteFrameLoaded=true;setFrameLoading(siteFrame,false);siteFrame.contentWindow.postMessage({type:'cortex:selection',selection,selectionRevision:siteSelectionRevision},viewerOrigin);siteFrame.contentWindow.postMessage({type:'cortex:visibility',visible:selection.serviceView==='site'},viewerOrigin);}else{clearTimeout(viewerTimer);setFrameLoading(frame,false);frame.contentWindow.postMessage({type:'cortex:visibility',visible:selection.serviceView==='3d'},viewerOrigin);}}
  if (m?.type === 'cortex:viewer-error') {
   if (fromSite) { clearTimeout(siteTimer); siteFrameLoaded = false; }
   else { clearTimeout(viewerTimer); frameKey = ''; }
   setFrameLoading(fromSite ? siteFrame : frame, false, '공간을 불러오지 못했습니다. 지도로 돌아가 다시 시도해 주세요.');
  }
  if(m?.type==='cortex:show-map')setView('map');
  if((['cortex:selection','cortex:open-plan'].includes(m?.type)||(fromSite&&m?.type==='cortex:open-interior'))&&isResidential()){const next=normalizeSelection(m.selection);if(next.locationId!==selection.locationId)return;if(fromInterior&&(next.building!==selection.building||next.floor!==selection.floor||next.unit!==selection.unit))return;selection={...selection,building:next.building,floor:next.floor,unit:next.unit,unitType:next.unitType,renovationState:'unknown',previewMode:next.previewMode,sampleVariant:Object.hasOwn(VARIANTS,next.sampleVariant)?next.sampleVariant:selection.sampleVariant,room:next.room,physicalRoom:next.physicalRoom};if(fromInterior&&frameKey){/* Keep the same iframe/model cache across basic/expanded and household changes. */}renderSelection();save();if(m.type==='cortex:open-plan')setView('plan');else if(m.type==='cortex:open-interior')setView('3d');}
 });
 window.addEventListener('popstate',()=>{const next=readSelection(location.href);if(next.locationId!==selection.locationId){location.reload();return;}selection=next;renderSelection();setView(selection.serviceView);});
 const ready=fetch(`${import.meta.env.BASE_URL}map-config.json`).then(r=>{if(!r.ok)throw Error('지도 설정을 불러오지 못했습니다.');return r.json();}).then(config=>{search=createPlaceSearch(config);map=L.map($('location-map'),{zoomControl:false}).setView([selection.mapLat??selected?.lat??ACRO.lat,selection.mapLon??selected?.lon??ACRO.lon],selection.mapZoom??13);L.control.zoom({position:'bottomright'}).addTo(map);L.control.scale({imperial:false,position:'bottomleft'}).addTo(map);L.tileLayer(config.tileUrl,{maxZoom:config.maxZoom||19,keepBuffer:0,updateWhenIdle:true,attribution:config.attribution}).on('tileerror',()=>{$('tile-status').hidden=false;$('tile-status').textContent='배경 지도를 불러오지 못했습니다. 검색 목록과 선택 정보는 계속 사용할 수 있어요.';}).addTo(map);map.on('moveend',()=>{const c=map.getCenter();selection.mapLat=+c.lat.toFixed(6);selection.mapLon=+c.lng.toFixed(6);selection.mapZoom=map.getZoom();save();});map.on('click',e=>{const lat=+e.latlng.lat.toFixed(6),lon=+e.latlng.lng.toFixed(6);select({id:`point:${lat},${lon}`,name:'지도에서 선택한 위치',address:`위도 ${lat} 경도 ${lon}`,lat,lon,ready:false,source:`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`,sourceLabel:'OpenStreetMap 선택 좌표'}, {pan:false});});renderSelection();if(selection.serviceView!=='map'&&selected?.ready)setView(selection.serviceView);else setView('map');}).catch(e=>{$('search-status').textContent=e.message;renderSelection();throw e;});
 renderSelection();if(import.meta.env.DEV&&new URL(location.href).searchParams.has('test'))window.__mapService={state:()=>({selection,selected,places,loaded3d:Boolean(frame.src),loadedSite:Boolean(siteFrame.src),zoom:map?.getZoom()}),choosePoint:(lat,lon)=>map.fire('click',{latlng:L.latLng(lat,lon)}),ready};
 return{selection:()=>selection,resize:()=>map?.invalidateSize(),ready};
}
