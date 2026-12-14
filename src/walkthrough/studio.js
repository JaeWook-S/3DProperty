import {serviceBaseForPage} from '../property/service-endpoints.js';
import { createDialogHistory } from '../navigation/dialog-history.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { corners, doorFootprints, placementWarnings } from './layout.js';
import { wallSectionPath } from './wall-slice.js';
import { navigationRooms, navigationPlaces, pointInRoom, hingedSegment } from './minimap-geometry.js';
import { installTrackpadOrbit } from './trackpad-orbit.js';
import { LOCATION, createFloorTower, createExterior } from './location.js';
import './studio.css';
import {VARIANTS,variantTitle,populateVariantSelect,resolveVariant,prefetchVariant} from './variants.js';
import { renderAreaSummary } from '../property/area-summary.js';
import './location.css';
import { installFloorControl } from './floor-control.js';
import { readSelection, writeSelection } from '../property/service-selection.js';
import {lookupUnit,getUnitModelVariants,variantForUnit} from '../property/unit-catalog.js';
import { regionalSite } from '../property/regional-complexes.js';
import {layoutScope,layoutStorageKey,createUnitLayoutState} from '../property/unit-layout-state.js';
import './workspace.css';
import { isTouchFirst } from '../mobile/touch-walk-controls.js';
// S3 extensions: recommended concepts (W7-06), window views (W7-07) and house tours, wired through `hooks` below.
import { createConceptStudio } from '../concepts/concept-panel.js';
import { createWindowView } from '../window-view/window-view.js';
import { createHouseTours } from '../house-tours/house-tours.js';
import { myHomeUrl, readHome } from './my-home.js';
import { createFurnitureDialog } from './furniture-dialog.js';
import { createFurnitureProcessing } from './furniture-processing.js';
import { fetchGeneratedAssets, generatedKind, installGeneratedTemplate, loadGeneratedModel } from './generated-furniture.js';
import { createFurnitureDemoAsset } from './furniture-demo.js';
import { CATALOG_FURNITURE, installCatalogTemplate } from './catalog-furniture.js';
import { createInteriorStudio } from '../interior/interior-studio.js';
import { createNaturalLanguageStudio } from '../natural-language/index.js';
import { planSegments, planWindows } from '../natural-language/command-format.js';
import { FINISHES } from '../interior/finish-catalog.js';
import { KIT_KINDS, buildFurniture } from '../concepts/kit.js';
import { FURNITURE, expandSaved } from '../concepts/furniture-spec.js';
import { planName } from './plan-label.js';
import { installTourTemplates, tourCatalogKind, loadTourFurniture, tourFurnitureNames, TOUR_MODELS, TOUR_PARTS, LISTED_PARTS, tourThumbnailUrl, tourModelLoaded, tourModelReady, tourPartLoaded } from '../concepts/tour-furniture.js';
import { TOUR_FURNITURE_SPECS } from '../concepts/tour-furniture-spec.js';
import { planThumbnailUrl } from './furniture-thumbnail.js';
import { themeFinishes168c } from '../interior/theme-finishes.js';

const catalogByKind=new Map(CATALOG_FURNITURE.map(asset=>[asset.kind,asset]));
// Code-built kit furniture (shared with concepts) is addable on every plan.
const kitGroups=new Map();
function ensureKitTemplates(staging){for(const kind of KIT_KINDS){if(staging.templates.has(kind))continue;const spec=FURNITURE[kind];if(!kitGroups.has(kind))kitGroups.set(kind,buildFurniture(kind));staging.addTemplate(kind,{title:spec.title,label:spec.label,group:kitGroups.get(kind),width:spec.w,depth:spec.d,height:spec.h,chair:spec.chair,table:spec.table});}installTourTemplates(staging);}
const catalogSize=asset=>{const d=asset.dimensions_m;return `모델 규격 너비 ${(d.width*100).toFixed(1)} × 깊이 ${(d.depth*100).toFixed(1)} × 높이 ${(d.height*100).toFixed(1)} cm`;};

const $=id=>document.getElementById(id);
const NS='http://www.w3.org/2000/svg';
function svg(tag,attrs,text){const n=document.createElementNS(NS,tag);for(const [k,v]of Object.entries(attrs))n.setAttribute(k,v);if(text)n.textContent=text;return n;}
export function createStudio({scene,camera,renderer,getActive,loadVariant,resize,invalidate,enterRoom,unlock,surfaceEditor=null,settle=()=>true,standAt=()=>false,resume=()=>{},openCommonArea=()=>false,closeCommonArea=()=>{},onModeChange=()=>{},initialMode='complex',lighting='day',interiorHooks={}}) {
  document.body.classList.add('studio');
  const ui=document.createElement('section');ui.id='studio-ui';
  ui.innerHTML=`<header class="studio-header"><a href="?studio=1" class="studio-brand">CORTEX</a><nav class="site-nav" aria-label="주요 메뉴"><button id="nav-plan">우리 집</button><button id="nav-complex"><span class="nav-long">새로운 </span>집 찾기</button></nav><div class="mode-switch"><button id="mode-tour">둘러보기</button><button id="mode-edit" hidden>꾸미기</button><button id="mode-interior">인테리어</button></div></header>
  <aside id="studio-sidebar"><button type="button" id="studio-back" hidden>← 뒤로</button><button type="button" id="back-from-interior" hidden>← 이전 화면</button><h1 id="studio-title"></h1>
  <section id="unit-picker"><button id="select-building">동과 층 선택 시작</button><div id="unit-options" hidden><label for="studio-variant">동, 층과 별개인 체험 평면 선택</label><select id="studio-variant"><option value="expanded">112A 확장형</option><option value="basic">112A 기본형</option><option value="168c-expanded">168C 확장형</option></select><button id="open-unit" class="studio-primary">체험 평면 열기 →</button></div></section>
  <button id="open-furniture-registration" class="register-furniture-button" type="button" aria-haspopup="dialog" aria-controls="furniture-panel" hidden>가구 등록</button>
  <section id="room-picker" hidden><label for="studio-model">평면 선택</label><select id="studio-model"></select><label for="studio-room">장소 선택</label><select id="studio-room"></select><p id="studio-room-dimensions" class="evidence-note" hidden></p><p id="studio-dimension-note" class="evidence-note" hidden></p><div class="room-actions"><button id="room-walk" class="studio-primary">이곳에서 둘러보기</button><button id="room-edit">이곳 꾸미기</button></div></section>
  <section id="editor-tools" hidden><div class="editor-row"><label for="add-kind">가구 추가</label><select id="add-kind"></select><button id="add-item">＋ 추가</button></div><label for="selected-item">배치한 가구</label><select id="selected-item"></select><p id="item-size"></p><div class="coordinate-inputs"><label>X (m)<input id="item-x" type="number" step="0.01"></label><label>Z (m)<input id="item-z" type="number" step="0.01"></label></div><div class="editor-row"><button id="apply-position">위치 적용</button><button id="rotate-item">90° 회전</button><button id="remove-item">삭제</button></div><div class="editor-row"><button id="save-layout">배치 저장</button><button id="restore-layout">저장 불러오기</button><button id="reset-layout">초기 배치</button></div></section>

  <p id="studio-status" role="status" aria-live="polite"></p></aside>
  <section id="plan-pane" hidden><div class="pane-label"><strong id="plan-title">2D 배치도</strong></div><svg id="layout-plan" role="img" aria-label="공간과 가구 배치도"></svg></section><div id="three-label" class="pane-label"><strong>단지 둘러보기</strong></div><button id="back-plan" hidden>← 세대 전체 보기</button><button id="back-interior" hidden>← 인테리어로 돌아가기</button><button id="tour-edit" hidden>이곳 꾸미기</button>`;
  document.body.append(ui);
  // 12/13: 데모에서 '현관 밖 둘러보기 예시 공용부'를 숨긴다. 주소에 commonArea=1을 붙이면 보인다(테스트용).
  const showCommonArea=new URLSearchParams(location.search).get('commonArea')==='1';
  const commonStart=document.createElement('button');commonStart.id='common-area-start';commonStart.hidden=true;
  commonStart.textContent='현관 밖 둘러보기 예시 공용부';
  commonStart.style.cssText='position:fixed;z-index:31;bottom:76px;right:24px;max-width:calc(100% - 48px);border:1px solid #d7d5d2;background:#fff;padding:12px 18px;border-radius:8px;color:#292826;pointer-events:auto';
  const commonBadge=document.createElement('p');commonBadge.id='common-area-badge';commonBadge.hidden=true;
  commonBadge.textContent='예시 공용부';
  commonBadge.style.cssText='position:fixed;z-index:31;pointer-events:none;bottom:126px;right:24px;max-width:calc(100% - 48px);padding:8px 12px;border-radius:7px;background:#fffffff0;color:#292826;font-size:12px;line-height:1.5';
  if(isTouchFirst()){commonStart.style.bottom='160px';commonBadge.style.bottom='210px';}
  else{commonStart.style.top='84px';commonStart.style.bottom='auto';commonStart.style.padding='8px 14px';commonStart.style.fontSize='12px';commonBadge.style.top='120px';commonBadge.style.bottom='auto';commonBadge.style.margin='0';commonBadge.style.padding='2px 8px';commonBadge.style.fontSize='11px';}
  document.body.append(commonStart,commonBadge);
  commonStart.onclick=()=>{
    if(mode!=='tour')return;
    const origin=screenSnapshot();
    if(!openCommonArea()){status('현관 주변에 안전한 시작 위치를 찾지 못했습니다.');return;}
    if(commonBadge.hidden){
      beginScreen('tour',new URL(location.href),{force:true,origin});
      fromInterior=false;$('back-plan').hidden=false;$('back-plan').textContent='← 둘러보기로 돌아가기';$('back-interior').hidden=true;
    }
    const entrance=places().find(p=>p.id==='entrance'||p.name_ko==='현관')??places().find(p=>pointInRoom(p,camera.position.x,camera.position.z));
    if(entrance)chooseRoom(entrance.id);
    $('studio-title').textContent='현관 공용부 둘러보기';
    commonStart.textContent='현관에서 다시 시작';commonBadge.hidden=false;
    saveScreen();resume();
  };
  const catalogNote=document.createElement('p');catalogNote.id='catalog-add-note';catalogNote.className='evidence-note';catalogNote.hidden=true;
  $('add-kind').closest('.editor-row').after(catalogNote);$('add-kind').setAttribute('aria-describedby',catalogNote.id);
  function updateCatalogNote(){
    const asset=catalogByKind.get($('add-kind').value);catalogNote.hidden=true;catalogNote.replaceChildren();
    if(!asset)return;
    catalogNote.append(`${catalogSize(asset)}. 원본 비율로 추가합니다. 제품 실측값은 확인되지 않았습니다. `);
    const source=document.createElement('a');source.href=asset.source.official_page;source.target='_blank';source.rel='noopener';source.textContent='Poly Haven CC0 ↗';catalogNote.append(source);
  }
  $('add-kind').onchange=updateCatalogNote;
  let furniturePending=false;
  function setFurniturePending(operation){
    furniturePending=Boolean(operation);
    for(const id of ['add-kind','add-item','restore-layout','save-layout','reset-layout'])$(id).disabled=furniturePending;
    $('editor-tools').setAttribute('aria-busy',String(furniturePending));
    $('add-item').textContent=operation==='add'?'불러오는 중…':'＋ 추가';
    $('restore-layout').textContent=operation==='restore'?'불러오는 중…':'저장 불러오기';
  }
  const registrationButton=$('open-furniture-registration');
  let registrationHistory;
  // 가구 처리 (src/walkthrough/furniture-processing.js) listens here for new registrations.
  const furnitureEvents={submitted:()=>{}};
  function openRegistration(){
    if(registrationButton.hidden)return;
    if(!registrationHistory){
      const registrationDialog=createFurnitureDialog({
        // The piece is made in the background; 가구 처리 shows its progress.
        onSubmitted(job){status('등록했어요. 가구 처리에서 진행 상황을 볼 수 있어요.');furnitureEvents.submitted(job);},
      });
      registrationDialog.addEventListener('close',()=>{
        if(!registrationButton.hidden)registrationButton.focus();
      });
      registrationHistory=createDialogHistory(registrationDialog,{urlFor(open){
        const url=new URL(location.href);
        if(open)url.searchParams.set('furniture','1');
        else url.searchParams.delete('furniture');
        return url;
      }});
    }
    registrationHistory.open();
  }
  registrationButton.onclick=openRegistration;
  // Forward can reach registration even after reloading the previous screen.
  window.addEventListener('popstate',event=>{
    if(!registrationHistory&&event.state?.cortexDialog?.id==='furniture-panel')openRegistration();
  });
  const initialParams=new URLSearchParams(location.search);
  let viewingHome=initialParams.get('home')==='mine'&&parent===window&&!initialParams.get('locationId')&&!initialParams.has('embedded');
  let mode='complex',roomId='Living front',placeId=null,selection=null,drag=null,ready=false,fromInterior=false;
  // 둘러보기와 편집 오가기(12/6): 둘러보다 편집으로 간 자리(tourResume)에서 다시 걷고,
  // 편집으로 돌아갈 때는 지금 서 있는 구역(editHere)을 편집한다.
  let tourResume=null,editHere=null;
  let walkStartPlaceId=null;
  const initialScreen=history.state?.studioRoute;
  const newScreenId=()=>crypto.getRandomValues(new Uint32Array(2)).join('-');
  let screenId=initialScreen?.id??newScreenId(),previousScreen=initialScreen?.previous??null;
  let restoringScreen=false,combinedNavigation=false,navigationRevision=0;
  const screenMemory=new Map();
  // The room select also offers the first unit screen: the whole 2D plan beside the 3D model.
  const WHOLE='whole';let whole=true;
  let serviceSelection=readSelection(location.href);
  let floor=serviceSelection.floor??1,buildingSelected=false,allowOverlap=true;
  const serviceURL = serviceBaseForPage(location.href, import.meta.env.VITE_SERVICE_BASE_URL);
  const mapURL = () => writeSelection(serviceURL, {...serviceSelection, serviceView: 'map'});
  const mapLink = document.createElement('a');
  function notifySelection() {
    serviceSelection = {...serviceSelection, sampleVariant: current()?.key ?? serviceSelection.sampleVariant};
    history.replaceState(history.state, '', writeSelection(location.href, serviceSelection));
    mapLink.href = mapURL().href;
    if (parent !== window) parent.postMessage({type: 'cortex:selection', selection: serviceSelection}, new URL(document.referrer || location.href).origin);
  }
  const assignments=new Map();
  const layoutState=createUnitLayoutState();
  let scopedTarget=null,pendingServiceSelection=null,selectionEpoch=0,selectionRequest=0;
  const actualUnit=()=>serviceSelection.locationId==='acro-river-park'?lookupUnit(serviceSelection.building,serviceSelection.floor,serviceSelection.unit):null;
  const operationToken=()=>({layout:layoutState.token(),epoch:selectionEpoch});
  const operationCurrent=token=>Boolean(token&&token.epoch===selectionEpoch&&layoutState.isCurrent(token.layout));
  function syncLayout(target){
    const scope=layoutScope(serviceSelection,target.key,target.definition.info.finishRevision||1);
    const previous=scopedTarget;
    const changed=layoutState.switchTo(scope,{
      capture:()=>({items:previous.staging.snapshot(),assignments:[...assignments],finish:$('finish').value}),
      restore:saved=>{
        scopedTarget=target;assignments.clear();drag=null;selection=null;
        if(saved){target.staging.restore(saved.items,navigationRooms(target.definition.info));for(const [id,value]of saved.assignments)assignments.set(id,value);}
        else if(previous)target.staging.reset();
        // Lighting/quality are viewing preferences; saved material finish belongs to this layout.
        const finish=saved?.finish||(previous?'original':$('finish').value);
        if($('finish').value!==finish){$('finish').value=finish;$('finish').dispatchEvent(new Event('change'));}
      },
    });
    if(changed)selectionEpoch++;
    surfaceEditor?.activate(target,scope);
    return changed;
  }
  function restrictVariants(){
    const complex=current().definition.regional??null;
    const unit=complex?null:actualUnit(),include=unit?getUnitModelVariants(unit):null;
    for(const id of ['studio-model','studio-variant','variant']){
      const select=$(id);populateVariantSelect(select,complex,{include,keep:current().key});
      select.value=current().key;
    }
    // 같은 호수의 다른 평면(기본형, 확장형) 3D 파일을 미리 받아 두어 바꿀 때 기다리지 않게 한다.
    for(const key of include??[])if(key!==current().key)prefetchVariant(key);
    $('room-picker').querySelector('label[for="studio-model"]').textContent=unit?'기본형 / 확장형 보기':'평면 선택';
  }
  const generatedModels=new Map();
  camera.far=1200;camera.updateProjectionMatrix();
  $('unit-picker').innerHTML=`<p class="location-address">${LOCATION.address}</p><button id="select-building">동과 층 시각화 선택</button><div id="unit-options" hidden><label for="floor-range">층 선택 <strong id="floor-value">1층</strong></label><div class="floor-adjust"><button id="floor-down" type="button" aria-label="한 층 아래">−</button><input id="floor-range" type="range" min="1" max="${LOCATION.maxFloor}" value="${LOCATION.initialFloor}" step="1"><button id="floor-up" type="button" aria-label="한 층 위">＋</button></div><label for="studio-variant">동, 층과 별개인 체험 평면 선택</label><select id="studio-variant"><option value="expanded">112A 확장형</option><option value="basic">112A 기본형</option><option value="168c-expanded">168C 확장형</option></select><button id="open-unit" class="studio-primary">체험 평면 열기 →</button></div><details class="studio-source-details" hidden><summary>출처</summary><p id="floor-availability"></p><p class="evidence-note" id="building-evidence"></p><a href="${LOCATION.map}" target="_blank" rel="noopener">지도에서 위치 확인 ↗</a></details>`;

  const hero=document.createElement('section');hero.id='location-hero';
  hero.innerHTML=`<img src="${LOCATION.riverside}" alt="ACRO 공식 아크로 리버파크 단지 전경"><div class="location-caption"><h2>아크로 리버파크</h2><button id="hero-building">동과 층 선택 →</button></div><a class="photo-credit" href="${LOCATION.source}" target="_blank" rel="noopener">출처: ACRO 공식 소개 특정 동 선택 위치를 뜻하지 않습니다 ↗</a><p id="photo-error" hidden>전경을 불러오지 못했어요. 공식 소개 또는 지도 링크에서 확인해 주세요.</p>`;ui.append(hero);
  hero.querySelector('img').onerror=()=>{$('photo-error').hidden=false;};
  const rail=document.createElement('div');rail.id='floor-rail';rail.hidden=true;rail.setAttribute('aria-label','층 선택 목록');
  for(let n=LOCATION.maxFloor;n>=1;n--){const b=document.createElement('button');b.textContent=`${n}F`;b.dataset.floor=n;b.onclick=()=>selectFloor(n);rail.append(b);}ui.append(rail);
  const badge=document.createElement('p');badge.id='exterior-note';badge.hidden=true;badge.textContent='창밖: 아크로 리버파크 공식 참고 사진';ui.append(badge);

  $('room-picker').append($('view-settings'));
  const warningControl=document.createElement('div');warningControl.innerHTML='<label class="placement-toggle"><input id="allow-overlap" type="checkbox" checked> 겹침 허용 경고로 확인</label><div id="placement-warnings" role="status" aria-live="polite"></div>';$('editor-tools').append(warningControl);
  const orbit=new OrbitControls(camera,renderer.domElement);orbit.enableDamping=false;orbit.maxPolarAngle=Math.PI*.48;orbit.minDistance=2;orbit.maxDistance=90;
  // 단지 보기는 550m까지 멀어져 near 0.04로는 깊이 해상도가 모자라 바닥과 벽이 깜빡인다(S11 12/7). 궤도 거리에 맞춰 near를 올리고, 다른 화면은 0.04.
  function syncNear(){const near=mode==='complex'?THREE.MathUtils.clamp(camera.position.distanceTo(orbit.target)*.01,.1,8):.04;if(Math.abs(near-camera.near)>near*.05){camera.near=near;camera.updateProjectionMatrix();}}
  orbit.addEventListener('change',()=>{syncNear();invalidate();});
  installTrackpadOrbit(orbit);
  const clipping=new THREE.Plane(new THREE.Vector3(0,-1,0),1.35);
  const tower=createFloorTower(scene,()=>dirty(true),{lazy:true});let complex=tower.group;
  if(serviceSelection.building)tower.selectBuilding(serviceSelection.building);tower.setFloor(floor);
  const contextBar=document.createElement('section');contextBar.id='context-toolbar';contextBar.hidden=true;
  contextBar.innerHTML='<div class="context-views" role="group" aria-label="단지 시점"><button data-view="focus">선택 동</button><button data-view="site">단지 전체</button><button data-view="river">강변 방향</button><button data-view="street">도로 방향</button><button id="context-photo">공식 전경</button><button id="context-cutaway" aria-pressed="true" title="외형 기준 층판 실제 세대/홀 배치 미확인">위층 숨기기</button></div><div class="context-credits"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a><details class="studio-source-details" hidden><summary>출처</summary><p>건물 외형은 지도 자료를 바탕으로 표현했으며 외벽, 창호, 조경은 참고 디자인입니다.</p><a href="https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky" target="_blank" rel="noopener">하늘과 반사 Poly Haven CC0 ↗</a></details></div>';ui.append(contextBar);
  $('context-cutaway').onclick=()=>{tower.setCutawayEnabled(!tower.cutawayEnabled);$('context-cutaway').setAttribute('aria-pressed',String(tower.cutawayState.active));dirty(true);};
  const buildingSelect=document.createElement('select');buildingSelect.id='context-building';buildingSelect.setAttribute('aria-label','둘러볼 동');
  for(const b of tower.buildings){const o=document.createElement('option');o.value=b.id;o.textContent=b.title;buildingSelect.append(o);}buildingSelect.value=tower.selected.id;
  $('unit-options').prepend(buildingSelect);
  for (const [selectId, areaId] of [['studio-variant', 'unit-area'], ['studio-model', 'studio-area']]) {
    const area = document.createElement('section'); area.id = areaId; $(selectId).after(area);
  }
  $('studio-variant').addEventListener('change', () => renderAreaSummary($('unit-area'), VARIANTS[$('studio-variant').value].unitType, {area: VARIANTS[$('studio-variant').value].area}));
  const photoPanel=document.createElement('section');photoPanel.id='context-photo-panel';photoPanel.hidden=true;
  photoPanel.innerHTML=`<img src="${LOCATION.night}" alt="ACRO 공식 단지 야경"><div><button id="close-context-photo">3D로 돌아가기</button><a href="${LOCATION.source}" target="_blank" rel="noopener">ACRO 공식 소개 ↗</a></div>`;ui.append(photoPanel);
  let contextView='focus',floorCameraFrame=0,floorCameraOffset=0;
  function stopFloorCamera(){cancelAnimationFrame(floorCameraFrame);floorCameraFrame=0;floorCameraOffset=0;}
  function followFloorHeight(delta){
    floorCameraOffset+=delta;
    if(floorCameraFrame)return;
    let previous=performance.now();
    function step(now){
      const dt=Math.min(64,now-previous);previous=now;
      const settled=Math.abs(floorCameraOffset)<.01;
      const shift=settled?floorCameraOffset:floorCameraOffset*(1-Math.exp(-dt/70));
      floorCameraOffset-=shift;camera.position.y+=shift;orbit.target.y+=shift;orbit.update();dirty();
      if(settled){floorCameraFrame=0;return;}
      floorCameraFrame=requestAnimationFrame(step);
    }
    floorCameraFrame=requestAnimationFrame(step);
  }
  function setContextView(view){stopFloorCamera();contextView=view;tower.setView(view);const pose=tower.viewpoint(view);orbit.maxDistance=550;orbit.target.fromArray(pose.target);camera.position.fromArray(pose.position);orbit.update();contextBar.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));dirty(true);}
  contextBar.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setContextView(b.dataset.view));
  $('context-photo').onclick=()=>navigatePanel(()=>{photoPanel.hidden=false;$('close-context-photo').focus();});
  $('close-context-photo').onclick=back;
  photoPanel.addEventListener('keydown',e=>{if(e.key==='Escape')back();});
  // 단지투어에서 동을 고르지 않고 넓은 화면으로 열면(12/7) 사용자가 동을 고를 때까지 단지 전체 시점을 유지한다.
  let wideComplexView=false;
  function chooseBuilding(id){wideComplexView=false;tower.selectBuilding(id);buildingSelect.value=tower.selected.id;selectFloor(floor,{focus:true});}
  buildingSelect.onchange=e=>chooseBuilding(e.target.value);

  // Reuse the existing controls and listeners, moving frequent actions next to
  // the plan/viewport while keeping furniture properties in the sidebar.
  const dock=document.createElement('section');dock.id='editor-dock';dock.hidden=true;dock.setAttribute('aria-label','배치 작업 도구');
  dock.innerHTML='<div class="editor-pane-actions"><div id="plan-action-bar" aria-label="2D 배치 도구"><span>2D 배치</span></div><div id="view-action-bar" aria-label="3D 보기 도구"><button id="frame-room">방 전체 보기</button></div></div><div class="layout-action-bar"><div id="layout-save-actions"></div><label class="dock-overlap"><input id="dock-overlap-placeholder" type="checkbox"> 겹침 허용</label></div><div id="dock-warnings"></div><div id="dock-status"></div>';ui.append(dock);
  $('plan-action-bar').append($('rotate-item'),$('remove-item'));
  $('layout-save-actions').append($('save-layout'),$('restore-layout'),$('reset-layout'));
  $('dock-overlap-placeholder').replaceWith($('allow-overlap'));
  $('dock-warnings').append($('placement-warnings'));
  warningControl.remove();
  $('frame-room').onclick=()=>frame(room().bounds_m);
  const originalWalkHost=$('room-walk').parentElement;
  const exterior=createExterior(scene,invalidate,state=>{badge.textContent=state.note;},lighting);

  const raycaster=new THREE.Raycaster();
  const current=()=>getActive();
  const unitBounds=()=>current().definition.info.bounds_m || [-.2,0,13.7,10.2];
  // 12/15: 창밖에 그 단지의 동 배치와 주변(OSM)을 고른 동과 층 기준으로 둔다(location.js setSite).
  let windowSiteRequest=0;
  async function syncWindowSite(){
    const definition=current()?.definition,request=++windowSiteRequest;if(!definition)return;
    // windowSite=0이면 예전 참고 사진 창밖을 쓴다(테스트, 느린 기기용).
    if(new URLSearchParams(location.search).get('windowSite')==='0'){exterior.clearSite();return;}
    try{
      const data=definition.regional?await regionalSite(definition.regional):{site:null,surroundings:null};
      if(request!==windowSiteRequest)return;
      if(definition.regional&&!data?.site){exterior.clearSite();return;}
      const here=definition.regional?serviceSelection.locationId===definition.regional:serviceSelection.locationId==='acro-river-park';
      exterior.setSite(data.site,data.surroundings,{unitType:definition.unitType,info:definition.info,
        building:here?serviceSelection.building:null,floor:here?serviceSelection.floor:null,unit:here?serviceSelection.unit:null});
    }catch(error){if(request===windowSiteRequest){console.warn('창밖 단지 풍경을 만들지 못했어요',error);exterior.clearSite();}}
  }
  function syncModelUI(){
    void syncWindowSite();
    restrictVariants();
    serviceSelection.sampleVariant=current().key;
    notifySelection();
    exterior.setUnit?.(current().definition.coordinateBased?'structure':current().definition.unitType);
    $('studio-model').value=$('studio-variant').value=current().key;
    $('nav-plan').textContent='우리 집';$('nav-plan').title=(actualUnit()?`${actualUnit().building}동 ${actualUnit().unit}호 `:'')+variantTitle(current().definition);
    renderAreaSummary($('unit-area'), current().definition.unitType, {area: current().definition.area});
    $('studio-dimension-note').textContent=(actualUnit()?'동과 호수의 타입은 제공 자료 기준입니다. 실제 확장 여부, 좌우 반전, 내부 시공 상태는 미확인으로 기본형/확장형을 선택해 비교합니다. ':'')+(current().definition.coordinateBased ? current().definition.note : current().definition.unitType==='168C' ? '천장고 2.50m 일반 문짝 0.80×2.40m. VR을 참고한 마감이며 주방 집기, 일부 창호 치수는 임시값입니다.' : '천장고 2.6m 문 개구부 2.1m 가정. 안방 킹 167×207.5cm 작은 방은 빈 방/서재. 집기 세부 치수는 가정입니다.');
  }
  populateVariantSelect($('studio-model'));populateVariantSelect($('studio-variant'));
  $('studio-model').onchange=async e=>{const value=e.target.value;e.target.disabled=true;try{await loadVariant(value);}finally{e.target.disabled=false;syncModelUI();}};
  function rooms(){return current()?navigationRooms(current().definition.info):[];}
  const room=()=>rooms().find(r=>r.id===roomId)||rooms()[0];
  const places=()=>current()?navigationPlaces(current().definition.info):[];
  // 복층(12/7): 평면, 장소 목록, 단면 높이는 고른 층(planLevel, 그 층 바닥 높이) 기준이다. 한 층 평형은 늘 0.
  // 둘러보기에서는 서 있는 층을 따라간다.
  let planLevel=0,levelKey=null;
  const levels=()=>current()?.definition.info.levels??null;
  const onPlanLevel=r=>(r.floor_y??0)===planLevel;
  const levelPlaces=()=>places().filter(onPlanLevel);
  const doorOnPlanLevel=d=>!d.hinge||(d.hinge[1]>=planLevel&&d.hinge[1]<planLevel+2.5);
  const levelBar=document.createElement('div');levelBar.id='studio-levels';levelBar.className='studio-levels';levelBar.setAttribute('role','group');levelBar.setAttribute('aria-label','층 선택');levelBar.hidden=true;
  $('room-picker').querySelector('label[for="studio-room"]').before(levelBar);
  // 둘러보기(1인칭) 화면에서는 사이드바가 숨으니 오른쪽 위에 층 이동 버튼을 둔다. 계단 오르기는 아직 없다.
  const levelJump=document.createElement('button');levelJump.id='level-jump';levelJump.type='button';levelJump.hidden=true;document.body.append(levelJump);
  levelJump.onclick=()=>{const other=levels()?.find(l=>l.floorY!==planLevel);if(other)setPlanLevel(other.floorY);};
  function renderLevels(){
    const list=levels(),other=list?.find(l=>l.floorY!==planLevel);
    levelJump.hidden=!list||mode!=='tour';if(other)levelJump.textContent=`${other.name}으로 이동`;
    // 복층은 인테리어로 가는 버튼을 끄고, 위층에서는 현관 공용부(아래층 현관 밖) 버튼도 숨긴다.
    const upper=Boolean(list)&&planLevel!==0;
    if(list){commonStart.hidden=upper||mode!=='tour';$('tour-edit').hidden=true;}
    $('room-edit').disabled=Boolean(list);$('mode-interior').disabled=mode==='complex'||Boolean(list);
    levelBar.hidden=!list;levelBar.replaceChildren();if(!list)return;
    for(const l of list){const b=document.createElement('button');b.type='button';b.textContent=l.name;b.dataset.level=String(l.floorY);b.setAttribute('aria-pressed',String(l.floorY===planLevel));b.classList.toggle('selected',l.floorY===planLevel);b.onclick=()=>setPlanLevel(l.floorY);levelBar.append(b);}
  }
  // 그 층에서 처음 보여 줄 장소: 아래층은 정해 둔 거실, 위층은 발코니를 뺀 가장 넓은 방.
  function levelStart(){
    const list=levelPlaces(),fixed=list.find(p=>p.id===current().definition.info.defaultRoom);if(fixed)return fixed;
    const size=p=>p.polygon_area_m2??(p.bounds_m[2]-p.bounds_m[0])*(p.bounds_m[3]-p.bounds_m[1]);
    return [...list].filter(p=>!/balcony/.test(p.kind??'')).sort((a,b)=>size(b)-size(a))[0]??list[0];
  }
  function applyPlanLevel(y){planLevel=levels()?.some(l=>l.floorY===y)?y:0;clipping.constant=planLevel+1.35;}
  function setPlanLevel(y){
    if(!levels()||y===planLevel)return;
    applyPlanLevel(y);const start=levelStart();placeId=start.id;roomId=start.source_room_id||start.id;
    refreshRooms();
    if(mode==='tour')walk({record:false});
    else if(mode==='edit')setMode('edit');
    else{whole=mode==='overview';$('studio-room').value=whole?WHOLE:placeId;roomActions();renderPlan();if(mode==='overview')frame(unitBounds(),true);}
    status(`${levels().find(l=>l.floorY===planLevel).name}을 보고 있어요.`);dirty(true);
  }
  const selectedPlace=()=>places().find(p=>p.id===placeId)||room();
  const item=()=>current()?.staging.items.find(i=>i.id===selection&&!i.deleted);
  const key=()=>layoutStorageKey(serviceSelection,current().key,current().definition.info.finishRevision||1);
  function placementRoom(i){const saved=assignments.get(i.id);return rooms().find(r=>r.id===saved)||rooms().find(r=>inside(i,r))||room();}
  const doorAreas=new WeakMap();
  function clearances(){const definitions=current().definition.doors;if(!doorAreas.has(definitions))doorAreas.set(definitions,new Map());const cache=doorAreas.get(definitions);if(!cache.has(planLevel))cache.set(planLevel,doorFootprints(levels()?definitions.filter(doorOnPlanLevel):definitions));return cache.get(planLevel);}
  function warnings(i){return placementWarnings(i,placementRoom(i),current().staging.items,current().staging.obstacles,clearances());}
  function showWarnings(){
    const host=$('placement-warnings');host.replaceChildren();
    const messages=current().staging.items.filter(i=>!i.deleted).flatMap(i=>warnings(i).map(message=>`${i.title}: ${message}`));
    host.classList.toggle('has-warnings',messages.length>0);
    const title=document.createElement('strong');title.textContent=messages.length?`배치 확인 필요 ${messages.length}건`:'배치 경고 없음';host.append(title);
    if(messages.length){const list=document.createElement('ul');for(const message of messages){const li=document.createElement('li');li.textContent=message;list.append(li);}host.append(list);}
  }
  function selectFloor(value,{focus=false}={}){
    const previousHeight=tower.floorHeight(tower.selected,floor);
    floor=Math.max(1,Math.min(tower.selected.floors,Math.round(Number(value))));tower.setFloor(floor);tower.setCutawayEnabled(true);$('context-cutaway').setAttribute('aria-pressed',String(tower.cutawayState.active));$('floor-range').max=tower.selected.floors;$('floor-range').value=floor;$('floor-value').textContent=`${tower.selected.title} ${floor}층`;$('floor-range').setAttribute('aria-valuetext',`${floor}층`);$('floor-down').disabled=floor===1;$('floor-up').disabled=floor===tower.selected.floors;
    $('building-evidence').textContent=`${tower.selected.title} OSM ${tower.selected.floors}층 / ${tower.selected.height_m.toFixed(0)}m 표시 층간격 약 ${(tower.selected.height_m/tower.selected.floors).toFixed(2)}m${tower.selected.data_warnings?.length?' 파트 층수 상충 있음':''}`;
    $('open-unit').disabled=false;$('studio-variant').disabled=false;
    $('floor-availability').textContent=`${tower.selected.title} ${floor}층의 실제 호수와 타입은 확인되지 않았습니다. 아래 체험 평면은 이 층의 세대를 뜻하지 않습니다.`;
    $('open-unit').textContent='선택한 체험 평면 열기 →';
    $('studio-variant').hidden=false;$('unit-options').querySelector('label[for="studio-variant"]').hidden=false;$('unit-area').hidden=false;
    for(const b of rail.children){const n=Number(b.dataset.floor);b.hidden=n>tower.selected.floors;b.textContent=`${n}F`;b.classList.toggle('selected',n===floor);b.classList.remove('demo-floor');b.setAttribute('aria-pressed',String(n===floor));}
    if(buildingSelected){serviceSelection={...serviceSelection,building:tower.selected.id,floor,unit:'',unitType:'unknown',buildingType:'',typeEvidence:'',typeScope:''};notifySelection();}
    if(mode==='complex'&&buildingSelected){$('three-label').querySelector('strong').textContent=`${tower.selected.title} ${floor}층 강조`;if(focus)setContextView(wideComplexView?'site':'focus');else followFloorHeight(tower.floorHeight(tower.selected,floor)-previousHeight);}dirty(true);
  }
  function status(text){$('studio-status').textContent=text;}
  function dirty(shadows=false){invalidate(shadows);}
  function frame(bounds,top=false){const [x1,z1,x2,z2]=bounds,cx=(x1+x2)/2,cz=(z1+z2)/2,span=Math.max(x2-x1,z2-z1);const fit=Math.max(z2-z1,(x2-x1)/camera.aspect)/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)))*1.18;orbit.target.set(cx,planLevel+.2,cz);camera.up.set(0,1,0);camera.position.set(cx+(top?0:span*.7),planLevel+(top?fit:Math.max(span,fit*.65)),cz+(top?.001:span*.8));camera.lookAt(orbit.target);orbit.update();dirty();}
  function setMode(next){
    if(!current())return;
    if(next==='complex'&&viewingHome){
      viewingHome=false;
      const url=new URL(location.href);
      for(const key of ['home','entry','furniture'])url.searchParams.delete(key);
      history.replaceState(history.state,'',url);
    }
    surfaceEditor?.setEditing(false);
    stopFloorCamera();unlock();mode=next;onModeChange(mode);document.body.dataset.studioMode=mode;
    // A saved interior design is what the user expects to see and walk, even before opening the interior tab.
    if(interior&&(mode==='tour'||mode==='overview')&&hooks.savedInterior?.()){try{interior.ensureBound();}catch(error){console.warn('Saved interior not applied:',error);}}
    commonStart.hidden=!showCommonArea||mode!=='tour';
    if(mode!=='tour'){commonBadge.hidden=true;commonStart.textContent='현관 밖 둘러보기 예시 공용부';}orbit.enabled=mode!=='tour';
    if(mode==='overview')whole=true;$('studio-room').value=mode==='overview'?WHOLE:placeId;roomActions();
    camera.far=mode==='complex'?1200:mode==='tour'?350:80;camera.updateProjectionMatrix();syncNear();
    if(mode==='complex'&&buildingSelected){tower.ensure();complex=tower.group;}
    complex.visible=mode==='complex'&&buildingSelected;current().model.visible=mode!=='complex';
    hero.hidden=mode!=='complex'||buildingSelected;rail.hidden=mode!=='complex'||!buildingSelected;
    // 12/13: '지도에서 위치 찾기' 버튼을 뺐다. 메뉴의 '새로운 집 찾기'가 같은 일을 한다.
    mapLink.remove();
    contextBar.hidden=rail.hidden;photoPanel.hidden=true;
    dock.hidden=mode!=='edit';
    if(mode==='edit'){$('view-action-bar').append($('room-walk'));$('dock-status').append($('studio-status'));}
    else{originalWalkHost.prepend($('room-walk'));$('studio-sidebar').append($('studio-status'));}
    orbit.maxDistance=mode==='complex'?550:90;
    exterior.group.visible=mode==='tour';badge.hidden=!exterior.group.visible;
    renderer.clippingPlanes=['overview','edit'].includes(mode)?[clipping]:[];dirty(true);
    $('unit-picker').hidden=mode!=='complex';$('room-picker').hidden=mode==='complex'||mode==='interior';$('editor-tools').hidden=mode!=='edit';
    const ownHome=viewingHome&&current().key===resolveVariant(readHome());
    $('studio-model').hidden=ownHome;
    $('room-picker').querySelector('label[for="studio-model"]').hidden=ownHome;
    renderAreaSummary($('studio-area'), current().definition.unitType, {exclusiveOnly:ownHome, area: current().definition.area});
    if(mode==='interior')ui.querySelector('#interior-panel [data-pane="furniture"]').prepend(registrationButton);
    else $('room-picker').before(registrationButton);
    registrationButton.hidden=!ownHome||!['overview','edit','interior'].includes(mode);
    $('plan-pane').hidden=!['overview','edit','interior'].includes(mode);$('back-plan').hidden=mode!=='tour'||fromInterior;$('back-interior').hidden=mode!=='tour'||!fromInterior;$('tour-edit').hidden=mode!=='tour'||fromInterior;if(['overview','complex'].includes(mode))fromInterior=false;
    $('back-plan').textContent=previousScreen==='tour'?'← 둘러보기로 돌아가기':!previousScreen||previousScreen==='overview'?'← 평면으로 돌아가기':'← 이전 화면';
    $('back-from-interior').hidden=mode!=='interior';
    $('back-from-interior').textContent=previousScreen==='tour'?'← 둘러보기로 돌아가기':'← 이전 화면';
    const mainPage=mode==='complex'&&!buildingSelected;
    const studioBack=$('studio-back');
    if(mainPage)hero.prepend(studioBack);else $('studio-sidebar').prepend(studioBack);
    // 12/14: 홈(단지 첫 화면)에는 뒤로 버튼을 두지 않는다. 홈이 맨 처음 화면이라 돌아갈 곳이 없다.
    studioBack.hidden=mainPage||!['overview','edit','complex'].includes(mode);
    $('mode-edit').disabled=mode==='complex';$('mode-tour').disabled=mode==='complex';$('mode-interior').disabled=mode==='complex';$('mode-interior').classList.toggle('selected',mode==='interior');
    $('mode-edit').classList.toggle('selected',mode==='edit');$('mode-tour').classList.toggle('selected',mode==='tour');
    const homeTitle=ownHome?'우리 집':variantTitle(current().definition);
    $('studio-title').textContent=mode==='complex'?'집 찾기':mode==='overview'?homeTitle:mode==='edit'?`${room().name_ko} 꾸미기`:mode==='interior'?`${homeTitle} 인테리어`:`${selectedPlace().name_ko} 둘러보기`;
    $('three-label').querySelector('strong').textContent=mode==='complex'?(buildingSelected?`${tower.selected.title} ${floor}층 강조`:'아크로 리버파크'):mode==='overview'?(actualUnit()?`${actualUnit().building}동 ${actualUnit().unit}호 ${current().definition.unitType}`:'체험 평면 3D'):mode==='edit'?'실시간 3D':mode==='interior'?'인테리어 3D':'1인칭 둘러보기';

    requestAnimationFrame(()=>{resize();if(mode==='complex')selectFloor(floor,{focus:true});else if(mode==='overview')frame(unitBounds(),true);else if(mode==='edit')frame(room().bounds_m);dirty();});
    if(mode==='edit'){selection=current().staging.items.find(i=>!i.deleted&&inside(i,room()))?.id||null;}
    renderPlan();refreshItems();showWarnings();status('');
    if(mode==='interior')resize();
    renderLevels();
    for(const extension of extensions)extension.onMode?.(mode);
  }
  function roomActions(){
    const r=selectedPlace();
    const all=mode==='overview'&&whole;
    $('studio-room-dimensions').textContent=!all&&r?`${r.source_room_id?'구역':'방'} 최대 외곽 범위 ${(r.width_m??r.bounds_m[2]-r.bounds_m[0]).toFixed(3)} m × ${(r.depth_m??r.bounds_m[3]-r.bounds_m[1]).toFixed(3)} m 천장 ${(current().definition.info.ceilingHeight_m??current().definition.info.ceiling_m??2.6).toFixed(2)} m. ${current().definition.coordinateBased?'아키스케치 좌표':'모델 경계'} 기준입니다. 위치별 벽 사이 폭은 달라질 수 있으며, 가구 여유폭이나 실측값을 뜻하지 않습니다.`:'';
    $('room-walk').textContent=all?'둘러보기':'이곳에서 둘러보기';$('room-walk').dataset.short='둘러보기';
    $('room-edit').textContent=all?'인테리어':'이곳 인테리어';
  }
  function inside(i,r){return pointInRoom(r,i.x,i.z);}
  function refreshRooms(){
    const value=roomId;
    // 평면을 바꾸면 아래층부터 본다.
    if(current().key!==levelKey){levelKey=current().key;applyPlanLevel(0);}
    renderLevels();
    $('studio-room').replaceChildren();
    const all=document.createElement('option');all.value=WHOLE;all.textContent=levels()?`${levels().find(l=>l.floorY===planLevel).name} 전체 보기 2D/3D 평면`:'전체 보기 2D/3D 평면';$('studio-room').append(all);
    for(const r of levelPlaces()){const o=document.createElement('option');o.value=r.id;o.textContent=r.name_ko;$('studio-room').append(o);}
    roomId=rooms().some(r=>r.id===value)?value:(current().definition.info.defaultRoom||rooms()[0].id);
    if(!levelPlaces().some(p=>p.id===placeId))placeId=levelPlaces().find(p=>(p.source_room_id||p.id)===roomId)?.id||levelStart().id;
    $('studio-room').value=mode==='overview'&&whole?WHOLE:placeId;
    for(const i of current().staging.items){const k=i.id;if(!assignments.has(k))assignments.set(k,placementRoom(i).id);}
  }
  function chooseRoom(id){
    if(id===WHOLE){serviceSelection.room='';serviceSelection.physicalRoom='';notifySelection();if(mode==='overview'){whole=true;$('studio-room').value=WHOLE;roomActions();renderPlan();frame(unitBounds(),true);status('');}else setMode('overview');return;}
    const place=places().find(p=>p.id===id)||places().find(p=>p.source_room_id===id);
    if(!place)return;
    if(!onPlanLevel(place)){applyPlanLevel(place.floor_y??0);placeId=place.id;refreshRooms();}
    placeId=place.id;roomId=place.source_room_id||place.id;serviceSelection.room=place.id;serviceSelection.physicalRoom=roomId;notifySelection();whole=false;$('studio-room').value=placeId;roomActions();
    if(mode==='edit')setMode('edit');else{renderPlan();status(`${place.name_ko} 선택됨. 둘러보기 또는 인테리어를 눌러 주세요.`);}
  }
  function refreshItems(){
    if(!current())return;const host=$('selected-item');host.replaceChildren();
    for(const i of current().staging.items.filter(i=>!i.deleted&&placementRoom(i).id===roomId)){const o=document.createElement('option');o.value=i.id;o.textContent=i.title;host.append(o);}
    if(!item()||placementRoom(item()).id!==roomId)selection=host.options[0]?.value||null;
    host.value=selection||'';const selected=item();
    const catalog=selected&&catalogByKind.get(selected.kind);
    $('item-size').textContent=catalog?`${selected.title} ${catalogSize(catalog).replace('모델 규격 ','')}`:selected?`${selected.title} 외곽 ${(selected.width*100).toFixed(1)} × ${(selected.depth*100).toFixed(1)}cm`:'배치할 가구를 추가해 보세요.';
    $('item-x').value=selected?selected.x.toFixed(2):'';$('item-z').value=selected?selected.z.toFixed(2):'';
    for(const id of ['apply-position','rotate-item','remove-item','item-x','item-z'])$(id).disabled=!selected;
    const old=$('add-kind').value;$('add-kind').replaceChildren();
    // GLB furniture only, as in 인테리어 → 가구: the code-built kit pieces (KIT_KINDS) are not offered (2026-12-07).
    for(const [kind,source] of current().staging.templates){if(catalogByKind.has(kind)||KIT_KINDS.includes(kind))continue;const o=document.createElement('option');o.value=kind;o.textContent=source.title.replace('안방 ','').replace('서쪽 ','');$('add-kind').append(o);}
    const catalogOptions=document.createElement('optgroup');catalogOptions.label='CC0 모델 가구';
    for(const asset of CATALOG_FURNITURE){const o=document.createElement('option');o.value=asset.kind;o.textContent=asset.title;catalogOptions.append(o);}$('add-kind').append(catalogOptions);
    if([...$('add-kind').options].some(o=>o.value===old))$('add-kind').value=old;
    updateCatalogNote();
  }
  const wallPaths=new WeakMap();
  let interior=null;
  function renderPlan(){
    if(!current()||!room())return;
    if(mode==='interior'){$('plan-title').textContent='구조 2D 평면';interior?.renderPlan();return;}
    const plan=$('layout-plan'),b=[...(mode==='edit'?room().bounds_m:unitBounds())],pad=.25;
    // Keep freely dragged furniture visible and selectable beyond the room edge.
    if(mode==='edit'&&!drag)for(const i of current().staging.items.filter(i=>!i.deleted&&placementRoom(i).id===roomId))for(const [x,z] of corners(i)){b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],z);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],z);}
    plan.setAttribute('viewBox',drag?.viewBox||`${b[0]-pad} ${b[1]-pad} ${b[2]-b[0]+2*pad} ${b[3]-b[1]+2*pad}`);plan.replaceChildren();
    $('plan-title').textContent=mode==='edit'?`${room().name_ko} 2D 배치도`:'세대 평면';
    for(const r of mode==='edit'?current().definition.info.rooms:levelPlaces()){
      if(mode==='edit'&&r.id!==roomId)continue;
      const [x,z,x2,z2]=r.bounds_m;const group=svg('g',{'data-room':r.id,class:`plan-room ${r.kind==='balcony'||r.kind==='open_balcony'?'balcony':''} ${r.id===(mode==='edit'?roomId:placeId)&&!(mode==='overview'&&whole)?'active':''}`});
      group.append(r.polygon_m?svg('polygon',{points:r.polygon_m.map(p=>p.join(',')).join(' ')}):svg('rect',{x,y:z,width:x2-x,height:z2-z,rx:.03}),svg('text',{x:(x+x2)/2,y:z+.27,'text-anchor':'middle'},r.id==='entrance'&&current().definition.info.entryReview?'':r.name_ko));
      group.addEventListener('click',()=>{if(mode==='overview')chooseRoom(r.id);});plan.append(group);
    }
    const entry=current().definition.info.entryReview;
    if(entry&&(mode!=='edit'||roomId==='living-kitchen-hall')){
      const [x,z,x2,z2]=entry.gross_bounds_m;
      plan.append(svg('rect',{x,y:z,width:x2-x,height:z2-z,class:'plan-entry'}));
      plan.append(svg('text',{x:(x+x2)/2,y:(z+z2)/2,'text-anchor':'middle',class:'plan-entry-label'},'현관'));
    }
    for(const o of current().staging.obstacles){const x=Math.max(b[0],o.x-o.width/2),z=Math.max(b[1],o.z-o.depth/2),x2=Math.min(b[2],o.x+o.width/2),z2=Math.min(b[3],o.z+o.depth/2);if(x2>x&&z2>z)plan.append(svg('rect',{x,y:z,width:x2-x,height:z2-z,class:'plan-fixed'}));}
    if(current().definition.info.wallSlice){
      // Interior remodel (removed/new walls) shows in every plan once edited.
      if(interior?.edited)plan.append(interior.planWalls());
      else{
        const walls=svg('g',{class:'plan-walls','fill-rule':'evenodd'});
        current().model.traverse(o=>{
          if(!o.isMesh||current().definition.info.objects[o.userData.object_id]?.category!=='Structure')return;
          if(o.userData.level&&o.userData.level!==(levels()?.find(l=>l.floorY===planLevel)?.level??1))return;
          if(!wallPaths.has(o.geometry))wallPaths.set(o.geometry,wallSectionPath(o,planLevel+1));
          const d=wallPaths.get(o.geometry);if(d)walls.append(svg('path',{d}));
        });plan.append(walls);
      }
      const hiddenOpenings=interior?.edited?interior.hiddenOpenings():new Set();
      for(const o of current().definition.info.openings ?? []){
        if(!['window','sliding'].includes(o.kind)||hiddenOpenings.has(o.id)||!onPlanLevel(o))continue;
        const [x,z]=o.center_m,dx=o.axis==='x'?o.width_m/2:0,dz=o.axis==='z'?o.width_m/2:0;
        plan.append(svg('line',{x1:x-dx,y1:z-dz,x2:x+dx,y2:z+dz,class:'plan-window'}));
      }
      for(const door of current().doors.filter(d=>d.definition.type==='hinged'&&!d.disabled&&doorOnPlanLevel(d.definition))){
        const [x1,y1,x2,y2]=hingedSegment(door.definition,door.progress);
        plan.append(svg('line',{x1,y1,x2,y2,class:'plan-door-leaf'}));
        if(door.definition.operationBasis==='furnished_reference_plan_image'){
          const points=Array.from({length:17},(_,i)=>hingedSegment(door.definition,i/16).slice(2).join(',')).join(' ');
          plan.append(svg('polyline',{points,class:'plan-door-swing'}));
        }
      }
    }
    for(const d of clearances()){if(mode==='edit'&&!inside(d,room()))continue;plan.append(svg('polygon',{points:corners(d).map(p=>p.join(',')).join(' '),class:'plan-door-clearance'}));}
    for(const i of current().staging.items){
      if(i.deleted||mode==='edit'&&placementRoom(i).id!==roomId)continue;
      const g=svg('g',{'data-item':i.id,class:`plan-item ${i.height<.05?'flat':''} ${selection===i.id?'selected':''} ${warnings(i).length?'warning':''}`,tabindex:mode==='edit'?0:-1,role:'button','aria-label':`${i.title}, X ${i.x.toFixed(2)}m, Z ${i.z.toFixed(2)}m`});
      g.append(svg('polygon',{points:corners(i).map(p=>p.join(',')).join(' ')}),svg('text',{x:i.x,y:i.z,'text-anchor':'middle','dominant-baseline':'middle'},catalogByKind.get(i.kind)?.title??(i.label||null)??(TOUR_MODELS[i.kind]||LISTED_PARTS[i.kind]?planName(i.title,Math.max(2,Math.floor((Math.abs(Math.cos(i.angle))*i.width+Math.abs(Math.sin(i.angle))*i.depth-.06)/.135))):null)??(i.kind==='sofa'?'소파':i.kind==='stool'?'스툴':i.kind==='king'?'킹':i.kind==='desk'?'책상':i.kind==='chair'?'의자':i.kind==='coffee-table'?'테이블':i.kind==='dining-table'?'식탁':i.label||i.title)));
      g.addEventListener('pointerdown',e=>{if(mode!=='edit')return;e.preventDefault();selection=i.id;const p=planPoint(e);drag={id:i.id,dx:i.x-p.x,dz:i.z-p.y,viewBox:plan.getAttribute('viewBox')};plan.setPointerCapture(e.pointerId);refreshItems();renderPlan();});
      g.addEventListener('keydown',e=>{if(mode!=='edit')return;const d={ArrowLeft:[-.05,0],ArrowRight:[.05,0],ArrowUp:[0,-.05],ArrowDown:[0,.05]}[e.key];if(!d)return;e.preventDefault();selection=i.id;moveSelected({x:i.x+d[0],z:i.z+d[1]});plan.querySelector(`[data-item="${i.id}"]`)?.focus();});plan.append(g);
    }
  }
  function planPoint(e){const p=new DOMPoint(e.clientX,e.clientY);return p.matrixTransform($('layout-plan').getScreenCTM().inverse());}
  function moveSelected(patch,commit=true){
    const candidate=item()?{...item(),...patch}:null;
    const doorError=candidate&&!allowOverlap?placementWarnings(candidate,room(),[],[],clearances()).find(s=>s.includes('개방 범위')):null;
    const error=doorError||current().staging.move(selection,patch,room(),commit,allowOverlap);
    status(error||'배치가 3D에 반영됐어요.');refreshItems();renderPlan();showWarnings();dirty(true);return error;
  }
  let pendingDrag=null,dragFrame=0;
  function flushDrag(){dragFrame=0;if(!drag||!pendingDrag)return;const p=pendingDrag;pendingDrag=null;selection=drag.id;moveSelected({x:Math.round((p.x+drag.dx)*100)/100,z:Math.round((p.y+drag.dz)*100)/100},false);}
  $('layout-plan').addEventListener('pointermove',e=>{if(!drag)return;pendingDrag=planPoint(e);if(!dragFrame)dragFrame=requestAnimationFrame(flushDrag);});
  function endDrag(){if(!drag)return;if(dragFrame)cancelAnimationFrame(dragFrame);flushDrag();drag=null;current().staging.rebuild();renderPlan();dirty(true);}
  $('layout-plan').addEventListener('pointerup',endDrag);$('layout-plan').addEventListener('pointercancel',endDrag);$('layout-plan').addEventListener('lostpointercapture',endDrag);
  $('select-building').onclick=()=>{beginScreen('complex',new URL(location.href),{force:!buildingSelected});buildingSelected=true;buildingSelect.value=tower.selected.id;$('unit-options').hidden=false;setMode('complex');selectFloor(floor);saveScreen();requestAnimationFrame(()=>rail.querySelector(`[data-floor="${floor}"]`)?.scrollIntoView({block:'center'}));};
  $('hero-building').onclick=()=>$('select-building').click();
  installFloorControl({input:$('floor-range'),down:$('floor-down'),up:$('floor-up'),onChange:selectFloor});
  $('allow-overlap').onchange=e=>{allowOverlap=e.target.checked;status(allowOverlap?'겹침을 허용하고 경고로 안내합니다.':'이후 이동에서 겹침과 문 개방 간섭을 제한합니다. 기존 배치는 유지됩니다.');showWarnings();};
  $('open-unit').onclick=async()=>{const button=$('open-unit');button.disabled=true;try{await openOverview($('studio-variant').value,{own:false});}finally{button.disabled=false;}};
  $('studio-room').onchange=e=>chooseRoom(e.target.value);
  function findHome(query = '') {
    if(parent!==window){parent.postMessage({type:'cortex:show-map'},new URL(document.referrer||location.href).origin);return;}
    const url = mapURL();
    if(query)url.searchParams.set('query',query);
    // 지도 화면 서버가 꺼져 있으면 빈 오류 화면 대신 안내한다(12/6: 5180만 터널로 열었을 때 생긴 문제).
    fetch(url.origin+'/',{mode:'no-cors',cache:'no-store',signal:AbortSignal.timeout(3000)})
      .then(()=>{location.href=url.href;})
      .catch(()=>notice(`지도 화면(${url.host})에 연결하지 못했어요. ./start.sh로 실행하면 지도 화면도 함께 켜져요.`));
  }
  // 잠깐 보였다 사라지는 안내(화면 아래 가운데).
  function notice(text){
    let box=document.getElementById('studio-notice');
    if(!box){box=document.createElement('div');box.id='studio-notice';box.setAttribute('role','status');document.body.append(box);}
    box.textContent=text;box.hidden=false;clearTimeout(notice.timer);notice.timer=setTimeout(()=>{box.hidden=true;},6000);
  }
  function screenSnapshot(){
    const place=mode==='overview'&&whole?null:selectedPlace();
    return {id:screenId,previous:previousScreen,mode,home:viewingHome,variant:current().key,
      placeId:place?.id??null,buildingSelected,building:tower.selected.id,floor,photo:!photoPanel.hidden,common:!commonBadge.hidden,
      scroll:$('studio-sidebar').scrollTop,orbitView:mode==='tour'?null:{position:camera.position.toArray(),target:orbit.target.toArray()},
      pose:mode==='tour'?{position:camera.position.toArray(),rotation:camera.quaternion.toArray()}:null,
      editor:mode==='interior'?interior.navigation:null,concepts:concepts.navigation?.()??null,cortex:cortexWanted};
  }
  function saveScreen(route){
    if(!ready||restoringScreen||history.state?.tourPreview||document.body.dataset.houseTour)return;
    if(!route?.mode)route=screenSnapshot();
    screenMemory.set(route.id,route);
    const url=new URL(location.href);
    if(mode==='interior'&&!urlHasOverlay())url.searchParams.set('studioTab',route.editor.tab);
    history.replaceState({...history.state,studioRoute:route},'',url);
  }
  function hasAppReferrer(){
    return document.referrer&&history.length>1&&[location.origin,serviceURL.origin].includes(new URL(document.referrer).origin);
  }
  function tellParentHistory(){
    if(parent!==window)parent.postMessage({type:'cortex:viewer-history',canGoBack:Boolean(previousScreen||history.state?.cortexDialog||history.state?.overlayBack)},new URL(document.referrer||location.href).origin);
  }
  function beginScreen(next,url=new URL(location.href),{force=false,replace=false,origin}={}){
    const overlay=urlHasOverlay();
    const push=!combinedNavigation&&!replace&&(force||mode!==next||overlay);
    if(push){
      saveScreen(origin);
      previousScreen=overlay?'overlay':mode;screenId=newScreenId();
    }
    restoringScreen=false;
    for(const name of ['tours','furniture','studioTab'])url.searchParams.delete(name);
    if(url.searchParams.get('view')==='furniture')url.searchParams.delete('view');
    if(next==='complex'){url.searchParams.delete('entry');url.searchParams.delete('home');}
    else url.searchParams.set('entry',next);
    const {overlayBack,tourPreview,cortexDialog,...state}=push?{}:history.state??{};
    history[push?'pushState':'replaceState']({...state,studioRoute:{id:screenId,previous:previousScreen,mode:next}},'',url);
    $('back-from-interior').textContent=previousScreen==='tour'?'← 둘러보기로 돌아가기':'← 이전 화면';
    if(overlay)window.dispatchEvent(new Event('cortex:studio-page'));
    tellParentHistory();
    return ++navigationRevision;
  }
  function urlHasOverlay(){
    const params=new URLSearchParams(location.search);
    return params.has('tours')||params.get('view')==='furniture'||Boolean(history.state?.tourPreview);
  }
  function navigatePanel(action){
    beginScreen(mode,new URL(location.href),{force:true});
    const outer=combinedNavigation;combinedNavigation=true;
    try{return action();}
    finally{combinedNavigation=outer;saveScreen();}
  }
  function goMain({replace=false}={}){
    beginScreen('complex',new URL(location.href),{replace,force:buildingSelected});
    buildingSelected=false;$('unit-options').hidden=true;setMode('complex');saveScreen();
  }
  async function openOverview(plan,{own=resolveVariant(plan)===resolveVariant(readHome()),after,replace=false}={}){
    const variant=resolveVariant(plan),unit=actualUnit();
    if(unit&&!getUnitModelVariants(unit).includes(variant))return false;
    const ownHome=own&&parent===window&&!serviceSelection.locationId;
    const url=ownHome?myHomeUrl(location.href):new URL(location.href);
    if(!ownHome)url.searchParams.delete('home');
    url.searchParams.set('variant',variant);
    const revision=beginScreen('overview',url,{replace,force:variant!==current().key||viewingHome!==ownHome});
    if(current().key!==variant||document.body.dataset.loadState==='loading'){
      const loaded=await loadVariant(variant);
      if(revision!==navigationRevision)return false;
      if(!loaded||current().key!==variant){back();return false;}
      refreshRooms();
    }
    viewingHome=ownHome;
    $('studio-variant').value=current().key;setMode('overview');chooseRoom(WHOLE);
    saveScreen();
    if(typeof after==='function'){
      combinedNavigation=true;let result;
      try{result=after();}finally{combinedNavigation=false;}
      await result;
    }
    return true;
  }
  async function goHome(options={}){
    if(parent!==window||serviceSelection.locationId||initialParams.has('embedded')){
      window.top.location.href=myHomeUrl(location.href).href;
      return false;
    }
    return openOverview(readHome(),{own:true,after:options.after});
  }
  ui.querySelector('.studio-brand').onclick=e=>{e.preventDefault();goMain();};
  $('nav-complex').onclick=()=>findHome();$('hero-building').onclick=()=>findHome();
  $('nav-plan').onclick=goHome;
  function walk({capture=true,pose,record=true}={}){
    if(record)beginScreen('tour');
    // 복층에서 층 전체를 보던 중이면 그 층의 시작 장소에서 걷는다.
    if(mode==='overview'&&whole)chooseRoom(levels()?levelStart().id:current().definition.info.defaultRoom);
    setMode('tour');walkStartPlaceId=placeId;
    if(levels()&&!onPlanLevel(selectedPlace())){applyPlanLevel(selectedPlace().floor_y??0);refreshRooms();}
    const entered=enterRoom(selectedPlace(),{capture,pose});
    if(!entered)status('이 공간에서 안전한 시작 위치를 찾지 못했어요. 다른 장소를 선택해 주세요.');
    if(record)saveScreen();
    return entered;
  }
  const placeHere=()=>levelPlaces().find(p=>pointInRoom(p,camera.position.x,camera.position.z))??null;
  // 둘러보기에서 편집으로 넘어갈 때 지금 자리와 방향을 기억한다.
  function rememberTour(){
    const here=placeHere();
    tourResume={placeId:here?.id??placeId,pose:{position:camera.position.toArray(),rotation:camera.quaternion.toArray()}};
    return here;
  }
  function enterInterior(tab=interior.tab){
    if(mode==='interior'&&!urlHasOverlay())return;
    // 복층 인테리어는 아직 없다(12/7). 인테리어 화면의 평면과 구조 편집이 한 층 기준이라 두 층이 겹쳐 보인다.
    if(levels()){status('복층 인테리어는 준비 중이에요. 평면과 둘러보기로 두 층을 볼 수 있어요.');return;}
    let place=mode==='complex'||mode==='overview'&&whole?null:selectedPlace();
    if(mode==='tour')place=placeHere()??place;
    beginScreen('interior');
    const url=new URL(location.href);url.searchParams.set('studioTab',tab);history.replaceState(history.state,'',url);
    if(place)chooseRoom(place.id);
    interior.open(tab,place);saveScreen();
  }
  function back(){
    if(previousScreen||history.state?.overlayBack){history.back();return;}
    if(parent===window&&hasAppReferrer()){history.back();return;}
    if(mode==='tour'||mode==='interior'||mode==='edit'){
      beginScreen('overview',new URL(location.href),{replace:true});
      setMode('overview');if(serviceSelection.room)chooseRoom(serviceSelection.room);saveScreen();return;
    }
    if(parent!==window){parent.postMessage({type:'cortex:back'},new URL(document.referrer||location.href).origin);return;}
    goMain({replace:true});
  }
  async function restoreScreen(route){
    if(!route?.variant||!Object.hasOwn(VARIANTS,route.variant))return false;
    const revision=++navigationRevision;
    restoringScreen=true;
    screenId=route.id;previousScreen=route.previous;
    serviceSelection=readSelection(location.href);
    try{
      if(current().key!==route.variant||document.body.dataset.loadState==='loading'){
        if(!await loadVariant(route.variant)||revision!==navigationRevision)return false;
        refreshRooms();
      }
      viewingHome=route.home;
      syncLayout(current());syncModelUI();
      buildingSelected=route.buildingSelected;$('unit-options').hidden=!buildingSelected;
      if(buildingSelected){tower.selectBuilding(route.building);floor=route.floor;}
      const place=places().find(p=>p.id===route.placeId);
      placeId=place?.id??placeId;roomId=place?.source_room_id??place?.id??roomId;
      fromInterior=route.mode==='tour'&&route.previous==='interior';
      if(route.mode==='tour'){
        closeCommonArea();commonBadge.hidden=true;commonStart.textContent='현관 밖 둘러보기 예시 공용부';
        walk({capture:false,pose:route.common?null:route.pose,record:false});
        if(route.common&&openCommonArea()){
          $('studio-title').textContent='현관 공용부 둘러보기';
          commonStart.textContent='현관에서 다시 시작';commonBadge.hidden=false;
          enterRoom(selectedPlace(),{capture:false,pose:route.pose});
        }
      }
      else if(route.mode==='interior'&&route.editor){
        const here=editHere?places().find(p=>p.id===editHere):null;editHere=null;
        const editor=here?{...route.editor,placeId:here.id,roomId:here.source_room_id??here.id}:route.editor;
        if(here){placeId=here.id;roomId=here.source_room_id||here.id;}
        interior.restoreNavigation(editor,places().find(p=>p.id===editor.placeId));
      }else{
        setMode(route.mode);
        if(route.mode==='overview')chooseRoom(route.placeId??WHOLE);
      }
      concepts.restoreNavigation?.(route.concepts??null);
      cortexWanted=Boolean(route.cortex);syncCortex();
      if(route.photo&&buildingSelected)photoPanel.hidden=false;
      requestAnimationFrame(()=>{
        if(revision!==navigationRevision)return;
        $('studio-sidebar').scrollTop=route.scroll??0;
        if(route.orbitView){camera.position.fromArray(route.orbitView.position);orbit.target.fromArray(route.orbitView.target);orbit.update();dirty();}
      });
      tellParentHistory();return true;
    }finally{if(revision===navigationRevision)restoringScreen=false;}
  }
  $('back-from-interior').onclick=$('back-plan').onclick=$('studio-back').onclick=back;
  $('tour-edit').onclick=()=>{if(mode!=='tour')return;rememberTour();enterInterior('furniture');};
  // 편집에서 둘러보기로 왔다면 편집 화면으로 돌아가되, 지금 서 있는 구역을 편집한다.
  $('back-interior').onclick=()=>{if(mode==='tour')editHere=rememberTour()?.id??null;back();};
  const touchBack=document.createElement('button');touchBack.type='button';touchBack.id='touch-studio-back';touchBack.textContent='← 뒤로';touchBack.onclick=back;
  document.querySelector('#touch-walk .touch-top')?.prepend(touchBack);
  const pauseTouch=document.querySelector('#touch-walk .touch-exit');if(pauseTouch)pauseTouch.textContent='일시정지';
  $('pause').textContent='일시정지 (Esc)';
  window.addEventListener('popstate',event=>{
    const route=event.state?.studioRoute;
    if(!route||route.id===screenId||event.state.tourPreview||document.body.dataset.houseTour)return;
    if(!restoringScreen)screenMemory.set(screenId,screenSnapshot());
    void restoreScreen(screenMemory.get(route.id)??route);
  });
  window.addEventListener('pagehide',saveScreen);
  window.addEventListener('cortex:save-studio-screen',saveScreen);
  window.addEventListener('cortex:before-dialog-navigation',saveScreen);
  window.addEventListener('cortex:studio-page',tellParentHistory);
  window.addEventListener('cortex:before-dialog-navigation',saveScreen);
  window.addEventListener('cortex:dialog-navigation',tellParentHistory);
  window.addEventListener('popstate',tellParentHistory);
  $('room-walk').onclick=()=>walk();$('mode-tour').onclick=()=>mode==='interior'?$('ix-walk').click():walk();$('mode-interior').onclick=()=>enterInterior();
  $('mode-edit').onclick=$('room-edit').onclick=()=>enterInterior('furniture');
  $('selected-item').onchange=e=>{selection=e.target.value;refreshItems();renderPlan();};
  $('apply-position').onclick=()=>moveSelected({x:Number($('item-x').value),z:Number($('item-z').value)});
  $('rotate-item').onclick=()=>{if(item())moveSelected({angle:(item().angle+Math.PI/2)%(Math.PI*2)});};
  $('remove-item').onclick=()=>{current().staging.remove(selection);selection=null;refreshItems();renderPlan();showWarnings();dirty(true);status('가구를 제거했어요.');};
  // Shared by the interior furniture tab: add a template (or CC0 catalog model) to a room.
  // targetRoom은 방이거나 방 안의 구역(거실, 주방처럼 source_room_id가 있는 것)이다.
  // 구역이면 그 구역 안에서 구역 대표점에 가까운 자리에 놓고, 충돌 검사는 실제 방으로 한다.
  async function addFurniture(kind,targetRoom){
    if(furniturePending)return {error:'가구를 불러오는 중이에요.'};
    const target=current(),token=operationToken(),asset=catalogByKind.get(kind);
    // A 집들이 piece listed but not loaded yet (12/13): its GLB downloads now.
    // 12/14: frames, the wall shelf and pendants (LISTED_PARTS) download the same way.
    const tour=Boolean(TOUR_MODELS[kind]||LISTED_PARTS[kind])&&!target.staging.templates.has(kind);
    const zone=targetRoom?.source_room_id?targetRoom:null;
    const physical=zone?rooms().find(r=>r.id===zone.source_room_id)??targetRoom:targetRoom;
    try{
      if(asset){setFurniturePending('add');await installCatalogTemplate(target.staging,kind);if(!operationCurrent(token)||current()!==target)return {error:'평면이 바뀌어 추가하지 않았어요.'};}
      if(tour){
        setFurniturePending('add');
        if(!tourModelLoaded(kind)&&!tourPartLoaded(kind))await loadTourFurniture(undefined,[kind]);
        installTourTemplates(target.staging);
        if(!operationCurrent(token)||current()!==target)return {error:'평면이 바뀌어 추가하지 않았어요.'};
      }
      const result=target.staging.add(kind,physical,true,zone?{near:zone.representative_point_m??null,within:zone.polygon_m??null}:{});
      if(result.error)return result;
      selection=result.item.id;assignments.set(selection,physical.id);dirty(true);return result;
    }catch(error){return {error:`가구를 불러오지 못했어요. ${error.message}`};}
    finally{if(asset||tour)setFurniturePending(null);}
  }
  $('add-item').onclick=async()=>{
    if(furniturePending)return;
    const target=current(),token=operationToken(),targetRoom=room(),targetRoomId=roomId,targetPlaceId=placeId,kind=$('add-kind').value;
    const asset=catalogByKind.get(kind);
    try{
      if(asset){
        setFurniturePending('add');status(`${asset.title}를 불러오는 중이에요. 처음 사용 시 약 ${(asset.model_bytes/1e6).toFixed(1)} MB를 내려받습니다.`);
        await installCatalogTemplate(target.staging,kind);
        if(!operationCurrent(token)||current()!==target||roomId!==targetRoomId||placeId!==targetPlaceId||mode!=='edit'){
          status('선택한 공간이 바뀌어 추가하지 않았어요. 원하는 공간에서 다시 추가해 주세요.');return;
        }
      }
      const result=target.staging.add(kind,targetRoom,allowOverlap);
      if(result.error){status(result.error);return;}
      selection=result.item.id;assignments.set(selection,targetRoomId);
      refreshItems();renderPlan();showWarnings();dirty(true);
      status(asset?`${asset.title}를 원본 모델 크기로 추가했어요. 제품 실측값은 미확인입니다.`:'가구를 추가했어요.');
    }catch(error){status(`가구를 추가하지 못했어요. ${error.message}`);}
    finally{if(asset)setFurniturePending(null);}
  };
  $('save-layout').onclick=()=>{
    if(surfaceEditor?.pending||surfaceEditor?.loading){status('마감을 불러오는 중이에요. 완료 후 저장해 주세요.');return;}
    try{interior?.ensureBound();localStorage.setItem(key(),JSON.stringify({revision:3,items:current().staging.snapshot().map(i=>({...i,roomId:placementRoom(i).id})),interior:interior?.snapshot()??null}));status(actualUnit()?`${actualUnit().building}동 ${actualUnit().unit}호 ${current().definition.label} 인테리어와 가구 배치를 이 브라우저에 저장했어요.`:'이 브라우저에 인테리어와 가구 배치를 저장했어요.');}catch{status('브라우저 저장 공간을 사용할 수 없어요.');}
  };
  $('restore-layout').onclick=async()=>{
    if(furniturePending)return;
    const target=current(),token=operationToken(),savedKey=key();let catalogLoading=false,surfaceRestore=null;
    setFurniturePending('restore');
    try{
      const data=JSON.parse(localStorage.getItem(savedKey));
      if(![1,2,3].includes(data?.revision)||!Array.isArray(data.items))throw Error();
      await generatedReady;
      if(!operationCurrent(token)||current()!==target)throw Error('평면이 바뀌어 복원하지 않았어요. 원하는 평면에서 다시 불러와 주세요.');
      if(data.items.some(i=>i?.kind?.startsWith('generated:')&&!target.staging.templates.has(i.kind)))throw Error('생성 가구를 불러오지 못했습니다. 모델이 저장된 서버 API, 터널을 확인하세요.');
      const catalogKinds=[...new Set(data.items.filter(i=>i?.deleted!==true&&typeof i?.kind==='string'&&i.kind.startsWith('catalog:')).map(i=>i.kind))];
      // Resolve required templates before restoring, so a failed download leaves the current layout intact.
      for(const kind of catalogKinds){catalogLoading=true;status('저장된 CC0 가구를 불러오는 중이에요.');await installCatalogTemplate(target.staging,kind);}
      // 저장된 배치에 쓰인 집들이 가구도 복원 전에 받는다(12/6: 처음부터 받지 않음).
      const tourNames=tourFurnitureNames(expandSaved(data.items).filter(i=>i?.deleted!==true).map(i=>i?.kind));
      if(tourNames.length){catalogLoading=true;status('저장된 집들이 가구를 불러오는 중이에요.');await loadTourFurniture(undefined,tourNames);}
      if(!operationCurrent(token)||current()!==target)throw Error('평면이 바뀌어 복원하지 않았어요. 원하는 평면에서 다시 불러와 주세요.');
      // Revision 2 surface finishes used the retired image library; revision 3 stores the interior design.
      surfaceRestore=await surfaceEditor?.prepareRestore(null);
      if(!operationCurrent(token)||current()!==target)throw Error('평면이 바뀌어 복원하지 않았어요. 원하는 평면에서 다시 불러와 주세요.');
      if(surfaceEditor&&!surfaceRestore)throw Error('마감 선택이 바뀌어 복원하지 않았어요. 다시 불러와 주세요.');
      if(surfaceRestore&&!surfaceRestore.commit())throw Error('마감 선택이 바뀌어 복원하지 않았어요. 다시 불러와 주세요.');
      const savedItems=expandSaved(data.items);
      ensureKitTemplates(target.staging);target.staging.restore(savedItems,rooms());
      for(const i of savedItems)if(rooms().some(r=>r.id===i?.roomId))assignments.set(i.id,i.roomId);
      let interiorNote='';
      if(data.revision===3&&data.interior){try{interior.ensureBound();interior.restore(data.interior);}catch(error){interiorNote=` 인테리어는 불러오지 못했어요. (${error.message})`;}}
      refreshRooms();refreshItems();renderPlan();showWarnings();dirty(true);status(`저장한 인테리어와 배치를 불러왔어요.${interiorNote}`);
    }catch(error){status(error.message?.includes('생성 가구')||error.message?.includes('평면이 바뀌어')||error.message?.includes('마감')?error.message:catalogLoading?`저장된 가구를 불러오지 못해 배치를 복원하지 않았어요. ${error.message}`:'이 평면에 저장된 유효한 배치가 없어요.');}
    finally{surfaceRestore?.discard();setFurniturePending(null);}
  };
  $('reset-layout').onclick=()=>{current().staging.reset();assignments.clear();refreshRooms();refreshItems();renderPlan();showWarnings();dirty(true);status('초기 배치로 되돌렸어요. 저장한 배치는 유지돼요.');};
  let pointerStart;
  renderer.domElement.addEventListener('pointerdown',e=>{pointerStart=[e.clientX,e.clientY];});
  renderer.domElement.addEventListener('pointerup',e=>{
    if(surfaceEditor?.editing)return;
    if(!pointerStart||Math.hypot(e.clientX-pointerStart[0],e.clientY-pointerStart[1])>5)return;
    const rect=renderer.domElement.getBoundingClientRect();raycaster.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),camera);
    if(mode==='complex'&&buildingSelected){const hit=tower.hitTest(raycaster);if(hit){if(hit.id!==tower.selected.id)chooseBuilding(hit.id);selectFloor(hit.floor);}}
    if(mode==='overview'){const p=new THREE.Vector3();if(raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),0),p)){const r=places().find(r=>inside({x:p.x,z:p.z},r));if(r)chooseRoom(r.id);}}
  });
  function installGeneratedTemplates(){
    for(const {asset,group} of generatedModels.values())installGeneratedTemplate(current().staging,asset,group);
  }
  async function importGeneratedAssets(assets,place=false,targetRoom=null){
    const token=operationToken(),imported=[];
    for(const asset of assets){
      try{
        const group=await loadGeneratedModel(asset);
        generatedModels.set(asset.asset_id,{asset,group});imported.push(asset);
      }catch(error){status(`측정 결과는 보존했습니다. GLB 연결 실패: ${error.message}`);}
    }
    installGeneratedTemplates();refreshItems();
    if(place&&!operationCurrent(token)){status('세대가 바뀌었습니다. 등록한 가구는 가구 추가 목록에서 선택하세요.');return imported;}
    if(place&&imported.length){
      if(targetRoom&&targetRoom!==roomId)chooseRoom(targetRoom);
      setMode('edit');
      let placed=0;
      const placementErrors=[];
      for(const asset of imported){
        const kind=generatedKind(asset);
        const existing=current().staging.items.find(i=>i.kind===kind&&!i.deleted);
        const result=existing?{item:existing}:current().staging.add(kind,room(),allowOverlap);
        if(result.error){placementErrors.push(result.error);continue;}
        selection=result.item.id;assignments.set(selection,roomId);
        placed++;
      }
      refreshItems();renderPlan();showWarnings();dirty(true);
      status(`테스트 모델 ${placed}개를 배치했어요. 측정 치수를 사용한 예시 모델입니다.${placementErrors.length?` 배치 실패: ${placementErrors.join(' ')}`:''}`);
    }
    return imported;
  }
  // 우리 집에 놓기가 바깥 창을 새로 열었을 때(placeGenerated): 화면이 다 열리면 그 가구를 인테리어 → 가구에 놓는다.
  async function placeAfterReload(token){
    await new Promise(resolve=>{const check=()=>document.body.dataset.loadState==='ready'&&mode==='overview'?resolve():setTimeout(check,200);check();});
    let asset=null;
    if(token.startsWith('demo:'))asset=createFurnitureDemoAsset(token.slice(5));
    else{try{asset=(await fetchGeneratedAssets()).find(a=>a.asset_id===token)??null;}catch{asset=null;}}
    if(!asset){status('놓으려던 가구를 찾지 못했어요. 인테리어 → 가구 → 내 가구에서 골라 주세요.');return;}
    enterInterior('furniture');
    await importGeneratedAssets([asset],false);
    await interior.api.addFurniture(generatedKind(asset),null);
  }
  async function initializeGeneratedAssets(){
    const pendingPlace=new URLSearchParams(location.search).get('placeFurniture');
    if(pendingPlace){
      const clean=new URL(location.href);clean.searchParams.delete('placeFurniture');history.replaceState(history.state,'',clean);
      placeAfterReload(pendingPlace).catch(error=>status(error.message));
    }
    const requested=new URLSearchParams(location.search).get('furnitureAsset');
    if(import.meta.env.VITE_FURNITURE_MEASUREMENT_ENABLED==='0'&&!requested)return;
    try{
      const assets=await fetchGeneratedAssets();
      await importGeneratedAssets(assets);
      if(requested){
        const asset=assets.find(a=>a.asset_id===requested);
        if(!asset)throw Error('요청한 생성 가구가 없습니다. 서버 API와 모델 파일을 확인하세요.');
        await importGeneratedAssets([asset],true);
      }
    }catch(error){if(requested)status(error.message);}
  }
  const hooks={ui,current,goHome,openOverview,navigatePanel,findHome,furnitureEvents,openRegistration,get buildingSelected(){return buildingSelected;},
    backFromPanel(){if(!previousScreen)return false;back();return true;},
    restoreRoute:()=>history.state?.tourPreview?false:restoreScreen(history.state?.studioRoute),
    async loadVariant(key){
      const canonical=resolveVariant(key),unit=actualUnit();
      if(unit&&!getUnitModelVariants(unit).includes(canonical)){status('선택한 세대에서는 이 평면을 지원하지 않아요. 새로운 집 찾기에서 다른 체험 평면을 선택해 주세요.');return false;}
      if(current()?.key!==canonical)await loadVariant(canonical);
      $('studio-variant').value=current().key;return current().key===canonical;
    },
    get layoutScope(){return layoutState.current;},rooms,frame,status,exterior,setMode,selectRoom:chooseRoom,invalidate:dirty,settle,standAt,resume,previewRoom:()=>walk({capture:isTouchFirst(),record:false}),get mode(){return mode;},
    refreshLayout(){assignments.clear();refreshRooms();refreshItems();renderPlan();showWarnings();dirty(true);interior?.refreshFurniture();},
    warnings:()=>current().staging.items.filter(i=>!i.deleted).map(i=>({id:i.id,title:i.title,messages:warnings(i)}))};
  syncLayout(current());
  const concepts=createConceptStudio(hooks);
  Object.assign(hooks,{camera,renderer,orbit,getSelection:()=>pendingServiceSelection??serviceSelection,
    save:()=>$('save-layout').onclick(),
    savedInterior:()=>{try{const data=JSON.parse(localStorage.getItem(key()));return data?.revision===3?data.interior:null;}catch{return null;}},
    // Interior → walk: start in the room being designed, with a way back.
    walk(target){const place=places().find(p=>p.id===target)||places().find(p=>p.source_room_id===target);if(place){placeId=place.id;roomId=place.source_room_id||place.id;}fromInterior=true;
      // 이 구역을 둘러보다 편집으로 왔다면 그 자리와 방향에서 이어서 걷는다.
      const pose=tourResume&&tourResume.placeId===placeId?tourResume.pose:undefined;
      return walk({pose});},
    furniture:{
      items:()=>current().staging.items.filter(i=>!i.deleted),
      // One card per 집들이 GLB: kinds of other 집들이 that load the same model stay out of the catalog.
      // GLB furniture only (2026-12-07): the code-built kit pieces (KIT_KINDS) are not offered here. They
      // stay templates, so layouts and themes saved with them still restore and can be moved.
      // 12/13 (iPad): every 집들이 piece is listed whether or not its GLB is loaded, from its spec and a
      // thumbnail rendered ahead (`preview`); `download` marks a piece whose GLB loads when it is placed.
      kinds(){
        const staging=current().staging;ensureKitTemplates(staging);
        const card=(kind,source)=>({kind,title:source.title.replace(/^(안방|서쪽|가운데|동쪽|작은 방 \d) /,''),group:source.group,width:source.width,depth:source.depth,catalog:false});
        // The plan's own pieces (and generated ones) are loaded already; a plan's have a thumbnail rendered ahead too.
        return [...[...staging.templates].filter(([kind])=>!catalogByKind.has(kind)&&!KIT_KINDS.includes(kind)&&!TOUR_MODELS[kind]).map(([kind,source])=>({...card(kind,source),preview:planThumbnailUrl(current().key,kind)??undefined})),
        ...Object.keys(TOUR_MODELS).filter(kind=>tourCatalogKind(kind)===kind).map(kind=>{
          const source=staging.templates.get(kind),spec=TOUR_FURNITURE_SPECS[kind];
          return {...card(kind,source??{title:spec.title,width:spec.w,depth:spec.d}),preview:tourThumbnailUrl(kind)??undefined,download:!source&&!tourModelReady(kind)};
        }),
        // Frames, the wall shelf and pendants (12/14): a frame or shelf goes on a wall, a pendant hangs.
        ...Object.keys(LISTED_PARTS).map(kind=>{const source=staging.templates.get(kind);return {...card(kind,source??{title:TOUR_PARTS[kind].title}),preview:tourThumbnailUrl(kind)??undefined,download:!source&&!tourModelReady(kind)};}),
        ...CATALOG_FURNITURE.map(asset=>({kind:asset.kind,catalogId:asset.id,title:asset.title,preview:asset.previewUrl,width:asset.dimensions_m.width,depth:asset.dimensions_m.depth,catalog:true}))];},
      roomOf:i=>placementRoom(i).id,
      // 벽에 붙이기 (12/14): the patch that backs the piece onto the nearest wall of its room, facing into it.
      toWall(id){const i=current().staging.items.find(x=>x.id===id);return i?current().staging.wallSpot(i,placementRoom(i)):null;},
      // For tests: how far the piece's back is from the nearest wall of its room, whether it faces into the room,
      // and whether it sits over a window or door.
      wallGap(id){const i=current().staging.items.find(x=>x.id===id);return i?current().staging.wallGap(i,placementRoom(i)):null;},
      ceiling:()=>current()?.definition?.info?.ceiling_height_m??2.5,
      warnings:id=>{const i=current().staging.items.find(x=>x.id===id);return i?warnings(i):[];},
      add:(kind,target)=>addFurniture(kind,target),
      move(id,patch,commit=true){
        const i=current().staging.items.find(x=>x.id===id);if(!i)return '가구를 선택해 주세요.';
        const next={...i,...patch},r=rooms().find(r=>inside(next,r))||placementRoom(i);
        const error=current().staging.move(id,patch,r,commit,true);if(!error)assignments.set(id,r.id);
        selection=id;dirty(true);return error;
      },
      remove(id){current().staging.remove(id);if(selection===id)selection=null;dirty(true);},
      snapshot:()=>current().staging.snapshot(),
      restore(saved){ensureKitTemplates(current().staging);current().staging.restore(saved,rooms());for(const i of current().staging.items)if(!i.deleted)assignments.set(i.id,placementRoom(i).id);dirty(true);},
      // The saved interior reopens with its furniture, unless furniture was already moved this session.
      async restoreSaved(){
        const target=current(),pristine=target.staging.items.every(i=>!i.id.startsWith('added-')&&!i.deleted&&i.x===i.initial.x&&i.z===i.initial.z&&i.angle===i.initial.angle);
        let data=null;try{data=JSON.parse(localStorage.getItem(key()));}catch{return false;}
        if(!pristine||data?.revision!==3||!Array.isArray(data.items))return false;
        if(data.items.some(i=>i?.kind?.startsWith('generated:')&&!target.staging.templates.has(i.kind)))return false;
        try{for(const kind of new Set(data.items.filter(i=>i?.deleted!==true&&i?.kind?.startsWith('catalog:')).map(i=>i.kind)))await installCatalogTemplate(target.staging,kind);}catch{return false;}
        const savedItems=expandSaved(data.items);
        try{await loadTourFurniture(undefined,tourFurnitureNames(savedItems.filter(i=>i?.deleted!==true).map(i=>i?.kind)));}catch{return false;}
        if(current()!==target)return false;
        ensureKitTemplates(target.staging);target.staging.restore(savedItems,rooms());
        for(const i of savedItems)if(rooms().some(r=>r.id===i?.roomId))assignments.set(i.id,i.roomId);
        refreshItems();renderPlan();dirty(true);hooks.onLayoutRestored?.();return true;
      },
    },
    ...interiorHooks});
  interior=createInteriorStudio(hooks);interior.bindPlan($('layout-plan'));
  // Room finishes a theme brings to 168C (src/interior/theme-finishes.js), through the interior editor.
  hooks.themeFinishes={apply:(table,options)=>interior.applyThemeFinishes(table,options),restore:record=>interior.restoreThemeFinishes(record),clear:table=>interior.clearThemeFinishes(table),snapshot:()=>interior.themeFinishesSnapshot(),restoreSnapshot:snapshot=>interior.restoreFinishesSnapshot(snapshot)};
  if(import.meta.env.DEV&&new URLSearchParams(location.search).has('test'))window.__themeFinishes={table:themeFinishes168c,...hooks.themeFinishes,interior};
  const openInterior=document.createElement('button');openInterior.id='open-interior';openInterior.type='button';openInterior.textContent='벽, 마감재 인테리어 →';openInterior.dataset.short='인테리어 →';openInterior.onclick=()=>enterInterior('structure');$('view-action-bar').append(openInterior);
  const extensions=[concepts,createWindowView(hooks),createHouseTours(hooks,concepts.api),interior];
  // 가구 처리 (top menu): furniture made in the background lands in 인테리어 → 가구 → 내 가구, and a
  // notice offers to place it in 우리 집 (nothing is placed on its own).
  createFurnitureProcessing({ui,furnitureEvents,
    installGenerated:async assets=>{const imported=await importGeneratedAssets(assets,false);interior.refreshFurniture();return imported;},
    // Into the space picked in 인테리어 → 가구, else 거실 (spec 2026-12-01). Opening 우리 집's
    // interior clears the pick, so it is read first; a space this plan does not have falls back.
    async placeGenerated(asset){
      // 12/14: 지도 서비스 안(iframe)이나 단지를 골라 들어온 화면에서는 우리 집이 바깥 창을 새로 연다(goHome).
      // 그러면 놓을 가구를 잊으므로 주소에 실어 보내고, 새 화면이 열린 뒤 인테리어 → 가구에 놓는다.
      if(parent!==window||serviceSelection.locationId||initialParams.has('embedded')){
        const url=myHomeUrl(location.href);
        url.searchParams.set('placeFurniture',asset.demo_sample?`demo:${asset.demo_sample}`:asset.asset_id);
        window.top.location.href=url.href;return false;
      }
      const picked=interior.navigation.roomId;
      if(await goHome({after:()=>enterInterior('furniture')})===false)return false;
      await importGeneratedAssets([asset],false);
      await interior.api.addFurniture(generatedKind(asset),rooms().some(r=>r.id===picked)?picked:null);
      return true;
    }});
  // Cortex AI: 자연어 편집 패널. 우리 집 첫 화면(2D 평면, 3D)과 인테리어 화면에서 쓰고,
  // 화면 오른쪽 아래의 'Cortex AI' 버튼으로 연다(12/6 결정: 자동으로 열지 않음).
  // 좌표는 코드가 계산하므로 방 중심, 허물 수 있는 벽, 창 위치, 가구 크기를 컨텍스트에 싣는다.
  // 다각형 넓이 무게중심. 점이 셋 미만이거나 넓이가 0이면 null.
  function polygonCentroid(p){
    if(!Array.isArray(p)||p.length<3)return null;let a=0,x=0,z=0;
    for(let i=0,j=p.length-1;i<p.length;j=i++){const c=p[j][0]*p[i][1]-p[i][0]*p[j][1];a+=c;x+=(p[j][0]+p[i][0])*c;z+=(p[j][1]+p[i][1])*c;}
    return Math.abs(a)<1e-9?null:[x/(3*a),z/(3*a)];
  }
  // 장소 목록(places)을 쓴다: 거실, 주방, 복도, 현관처럼 한 방을 나눈 구역이 있으면 그 방 대신 구역이 들어간다.
  // 가운데는 구역이면 구역 대표점, 방이면 도형 무게중심(밖이면 외곽 범위 가운데).
  const cortexRooms=()=>places().map(r=>{
    const src=r.source_room_id?rooms().find(x=>x.id===r.source_room_id):null;
    const box=Array.isArray(r.bounds_m)?[(r.bounds_m[0]+r.bounds_m[2])/2,(r.bounds_m[1]+r.bounds_m[3])/2]:null;
    const mid=polygonCentroid(r.polygon_m);
    const center=r.source_room_id&&r.representative_point_m?r.representative_point_m:mid&&pointInRoom(r,mid[0],mid[1])?mid:box;
    return {id:r.id,name:r.name_ko||r.name||r.id,kind:r.kind??null,center,bounds:r.bounds_m??null,polygon:r.polygon_m??null,
      source:r.source_room_id??null,sourceName:src?(src.name_ko||src.name||src.id):null};
  });
  // Pieces placed without a download first (12/13): "의자 놔줘" takes a loaded 집들이 chair, as before
  // the furniture list showed pieces that are not loaded yet.
  const cortexKinds=()=>(hooks.furniture?.kinds?.()??[]).sort((a,b)=>Number(Boolean(a.download))-Number(Boolean(b.download))).map(k=>({kind:k.kind,title:k.title,width:k.width??null,depth:k.depth??null}));
  const cortexFinishes=()=>FINISHES.map(f=>({id:f.id,label:f.name,surfaces:f.surfaces}));
  const cortexModes=['overview','interior'];
  // Whether the customer keeps Cortex AI on (the button turns it on, × off; 12/8). Screens that
  // do not edit 우리 집 (둘러보기, and 집들이 or 가구 처리 over the studio: studio.css) only hide
  // it; back on the plan or in 인테리어 it is as they left it.
  let cortexWanted=false,cortexStep=null;
  function syncCortexButton(){cortexBtn.hidden=!cortexModes.includes(mode)||cortex.isOpen();}
  function syncCortex(){
    if(cortexWanted&&cortexModes.includes(mode)){if(!cortex.isOpen())cortex.open({focus:false});}
    else if(cortex.isOpen())cortex.close();
    syncCortexButton();
  }
  // × on the screen that opening it made goes back that step (as the browser's back does: the
  // screen before has it off, and forward brings it back); anywhere else it closes where it is.
  function dismissCortex(){
    if(screenId===cortexStep&&hooks.backFromPanel())return;
    cortexWanted=false;cortex.close();syncCortexButton();saveScreen();
  }
  const cortex=createNaturalLanguageStudio({interior,ui,onRequestClose:dismissCortex,
    // 첫 화면에서는 인테리어 편집기를 연 적이 없을 수 있어 요청마다 마감 면을 먼저 묶고, 처리 뒤 2D를 다시 그린다.
    onAfterSend:()=>{if(mode!=='interior')renderPlan();dirty(true);},
    rooms:cortexRooms,kinds:cortexKinds,finishes:cortexFinishes,
    getContext:()=>{
      interior.ensureBound();
      return {
        furniture:interior.api.furniture?.()??[],
        faces:interior.api.faces?.()??[],
        rooms:cortexRooms(),kinds:cortexKinds(),finishes:cortexFinishes(),
        // 장소 선택에서 고른 곳(집 전체면 없음). 방을 말하지 않은 "의자 놔줘"는 여기에 놓는다.
        currentPlace:!whole&&selectedPlace()?selectedPlace().id:null,
        segments:planSegments(interior.api.segments?.(),interior.api.structure?.()?.removed??[]),
        windows:planWindows(current()?.definition?.info)};
    }});
  const cortexBtn=document.createElement('button');cortexBtn.id='mode-cortex';cortexBtn.type='button';cortexBtn.className='cortex-ai-launcher';cortexBtn.textContent='Cortex AI';
  cortexBtn.onclick=()=>{
    if(cortex.isOpen()){dismissCortex();return;}
    // Turned on inside the step, so the screen before it is saved with Cortex AI off.
    hooks.navigatePanel(()=>{cortexWanted=true;cortex.open();syncCortexButton();});
    cortexStep=screenId;
  };
  ui.append(cortexBtn);syncCortexButton();
  extensions.push({onMode:()=>syncCortex()});
  refreshRooms();syncModelUI();setMode(viewingHome||['overview','tour','edit','interior'].includes(initialMode)?'overview':'complex');ready=true;
  if(serviceSelection.room)chooseRoom(serviceSelection.room);
  if(initialScreen?.variant&&!history.state?.tourPreview)void restoreScreen(initialScreen);
  else if(initialMode==='tour')walk({capture:false,record:false});
  else if(initialMode==='interior')interior.open(['finish','furniture','estimate'].includes(initialParams.get('studioTab'))?initialParams.get('studioTab'):'structure',whole?null:selectedPlace());
  else if(initialMode==='edit')setMode('edit');
  // 지도가 단지투어의 '넓은 화면으로 보기'로 열면(entry=complex, 12/7) 고른 동과 층을 바로 보여 준다.
  // 동을 고르지 않았으면 단지 전체 시점으로 연다(wideComplexView, 동을 고르면 풀림).
  else if(initialMode==='complex'){if(serviceSelection.building)tower.selectBuilding(serviceSelection.building);else wideComplexView=true;$('select-building').click();}
  saveScreen();tellParentHistory();
  if(viewingHome&&initialParams.get('furniture')==='1')openRegistration();
  mapLink.id = 'service-map-link';
  mapLink.href = mapURL().href;
  mapLink.setAttribute('aria-label', '지도에서 위치 찾기');
  mapLink.title = '지도에서 위치 찾기';
  mapLink.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.4"/></svg><span>지도에서 위치 찾기</span>';
  mapLink.addEventListener('click', event => {
    if (parent !== window && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      parent.postMessage({type: 'cortex:show-map'}, new URL(document.referrer || location.href).origin);
    }
  });
  const parentOrigin=new URL(document.referrer||location.href).origin;
  window.addEventListener('message',async event=>{
    if(parent===window||event.source!==parent||event.origin!==parentOrigin||event.data?.type!=='cortex:selection')return;
    const next=readSelection(writeSelection(location.href,event.data.selection).href);
    const unit=next.locationId==='acro-river-park'?lookupUnit(next.building,next.floor,next.unit):null;
    if(next.unit&&next.locationId==='acro-river-park'&&(!unit||!getUnitModelVariants(unit).length)){
      status('선택한 호수의 실내 모델은 준비되지 않았어요. 지도에서 지원하는 세대를 선택해 주세요.');return;
    }
    const requested=unit?variantForUnit(unit,next.sampleVariant):next.sampleVariant;
    if(!Object.hasOwn(VARIANTS,requested))return;
    const sameUnit=next.locationId===serviceSelection.locationId&&next.building===serviceSelection.building&&next.floor===serviceSelection.floor&&next.unit===serviceSelection.unit;
    if(sameUnit&&requested===current().key&&!pendingServiceSelection){
      const roomChanged=next.room!==serviceSelection.room;
      serviceSelection=next;
      if(roomChanged)chooseRoom(next.room||WHOLE);
      parent.postMessage({type:'cortex:viewer-ready',variant:current().key},parentOrigin);
      tellParentHistory();return;
    }
    const previousSelection=serviceSelection;
    const request=++selectionRequest;selectionEpoch++;
    pendingServiceSelection={...next,sampleVariant:requested};
    // Even a cached same-type request cancels an older pending type load.
    const loaded=await loadVariant(requested);if(request!==selectionRequest)return;
    if(!loaded||current().key!==requested){pendingServiceSelection=null;serviceSelection=previousSelection;syncModelUI();parent.postMessage({type:'cortex:viewer-error'},parentOrigin);return;}
    if(serviceSelection.building)tower.selectBuilding(serviceSelection.building);
    if(serviceSelection.floor)floor=serviceSelection.floor;
    if(syncLayout(current())){for(const door of current().doors){door.setProgress(0);door.target=0;}refreshRooms();for(const extension of extensions)extension.onVariant?.();setMode('overview');}
    if(!sameUnit){
      screenId=newScreenId();previousScreen=null;fromInterior=false;setMode('overview');
    }
    syncModelUI();refreshItems();renderPlan();showWarnings();dirty(true);
    if(serviceSelection.room)chooseRoom(serviceSelection.room);else chooseRoom(WHOLE);
    notifySelection();saveScreen();tellParentHistory();parent.postMessage({type:'cortex:viewer-ready',variant:current().key},parentOrigin);
  });
  if(parent!==window)parent.postMessage({type:'cortex:viewer-ready',variant:current().key},parentOrigin);


  const generatedReady=initializeGeneratedAssets();
  return {getSelection:()=>pendingServiceSelection??serviceSelection,onVariant(){if(!ready)return;if(pendingServiceSelection){serviceSelection=pendingServiceSelection;pendingServiceSelection=null;}syncLayout(current());installGeneratedTemplates();refreshRooms();syncModelUI();setMode(mode==='tour'?'overview':mode);for(const extension of extensions)extension.onVariant?.();refreshItems();},get mode(){return mode;},
    inspect:()=>({layoutScope:layoutState.current,layoutEpoch:layoutState.epoch,storageKey:key(),siteBuilt:tower.built,serviceSelection,mode,roomId,placeId,selection,floor,contextView,cutaway:tower.inspectCutaway(),rendererLocalClipping:renderer.localClippingEnabled,contextCamera:{position_m:camera.position.toArray(),target_m:orbit.target.toArray()},visibleBuildings:tower.buildings.filter(b=>b.tower.visible).map(b=>b.id),buildingPresentation:tower.buildings.map(b=>({id:b.id,opacity:b.material.opacity,depthWrite:b.material.depthWrite})),buildingId:tower.selected.id,buildingCount:tower.buildings.length,siteAppearance:{environment:tower.appearance.state,facadeWindows:tower.buildings.reduce((sum,b)=>sum+b.facade.userData.windowCount,0)},building:{id:tower.selected.id,floors:tower.selected.floors,height_m:tower.selected.height_m,floorHeight_m:tower.floorHeight(tower.selected,floor)},allowOverlap,exteriorVisible:exterior.group.visible,warnings:current().staging.items.filter(i=>!i.deleted).map(i=>({id:i.id,messages:warnings(i)})),items:current().staging.snapshot(),positions:current().staging.items.map(i=>({id:i.id,position:i.group.position.toArray(),rotation:i.group.rotation.y,visible:i.group.visible}))}),
    selectRoom:chooseRoom,setMode,moveSelected,setLighting:exterior.setLighting,
    get appearanceMode(){return mode==='interior'?interior.appearanceMode:mode;},
    // The views the user can open next from here, the current one first, for the shader warm-up
    // (src/walkthrough/prewarm.js), by what decides their shaders: the lighting (둘러보기's, or the
    // plan's), the clipping plane (plan, 꾸미기 and 인테리어 cut the walls; 둘러보기 and 인테리어's inside
    // view do not) and the window views. 인테리어 sets its own plane (interior-studio.js setClip).
    prewarmViews(){
      if(!current()||mode==='complex')return [];
      const views=[mode,'tour','interior'].map(view=>{
        const inside=view==='tour'||(view==='interior'&&interior.appearanceMode==='tour');
        const look=inside?'tour':view==='edit'?'edit':'overview';
        return {id:`${look}:${inside?'open':'clipped'}`,appearance:look,roots:inside?[current().model,exterior.group]:[current().model],
          enter(fn){
            const planes=renderer.clippingPlanes,outside=exterior.group.visible;
            renderer.clippingPlanes=inside?[]:[clipping];exterior.group.visible=inside;
            try{return fn();}finally{renderer.clippingPlanes=planes;exterior.group.visible=outside;}
          }};
      });
      return views.filter((view,i)=>views.findIndex(other=>other.id===view.id)===i);
    },
    get qualityMode(){return mode==='interior'?interior.qualityMode:'off';},
    get interiorEdited(){return Boolean(interior?.edited);},
    refreshInterior(){interior?.refreshLighting();},interior:interior.api};
}
