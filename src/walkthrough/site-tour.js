import { completeEntry } from '../entry-state.js';
import { reportLoadProgress, showControlsGuide } from './loading-ui.js';
import {serviceBaseForPage} from '../property/service-endpoints.js';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {createComplexContext} from './complex-context.js';
import {normalizeSelection,readSelection,writeSelection} from '../property/service-selection.js';
import {getBuildingUnits,lookupUnit,getUnitModelVariants,variantForUnit} from '../property/unit-catalog.js';
import {regionalComplex,regionalSite} from '../property/regional-complexes.js';
import registry from '../../assets/location/regional-complexes/registry.json' with { type: 'json' };
import {installFloorUnitPreview} from './floor-unit-preview.js';
import {installTrackpadOrbit} from './trackpad-orbit.js';
import './site-tour.css';

const serviceBase=serviceBaseForPage(location.href,import.meta.env.VITE_SERVICE_BASE_URL);
const $=id=>document.getElementById(id);
const esc=text=>String(text??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let guideReady=false,guideShown=false;
function showGuideOnce(){if(!guideReady||guideShown||!visible)return;guideShown=true;showControlsGuide({host:document.getElementById('tour-canvas'),right:'96px',bottom:'18px'});}
let selection=readSelection(location.href),view='site',visible=true,dirty=true,cameraOffset=0,previous=performance.now(),cutawayWanted=true,rendererClippingDuringFrame=false,selectionRevision=0;
// Acro is the default tour. A regional complex with a site model (12/6) reuses it with its own OSM site and example units.
const regional=regionalComplex(selection.locationId)?.siteReady?regionalComplex(selection.locationId):null;
const locationId=regional?.id||'acro-river-park',locationName=regional?.name||'아크로리버파크';
const addressSource=registry.complexes.find(complex=>complex.slug===(regional?.id||'seoul-seocho-acro-river-park'));
const roadAddress=String(addressSource?.address_road??'').replace(/\s*\(.*\)\s*$/,''),lotAddress=addressSource?.address_jibun??'';
selection.locationId=locationId;selection.locationName=locationName;selection.serviceView='site';
const parentOrigin=new URL(document.referrer||location.href).origin;
function post(type,extra={}){if(parent!==window)parent.postMessage({type,selectionRevision,...extra},parentOrigin);}
function save(){selectionRevision++;selection=normalizeSelection(selection);history.replaceState(null,'',writeSelection(location.href,selection));post('cortex:selection',{selection});}
// One side panel holds the address, building and floor, the area picker and the plan (12/6), so the 3D view gets the rest of the width.
document.body.className='site-tour';document.body.innerHTML=`<main id="site-tour"><header><div><h1>${esc(locationName)} <span>3D 단지투어</span></h1></div><div class="tour-header-actions"><button id="tour-back">뒤로 가기</button></div></header><section id="tour-canvas" aria-busy="true" aria-label="${esc(locationName)} 3D 단지"><div id="tour-views" role="group" aria-label="단지 시점"><button data-view="site">단지 전체</button><button data-view="focus">선택 동</button>${regional?'':'<button data-view="river">강변 방향</button><button data-view="street">도로 방향</button>'}</div><div id="tour-sun" role="group" aria-label="낮과 밤 (낮은 오늘 14시 해 위치)"><button data-sun="day">낮</button><button data-sun="night">밤</button></div><button id="tour-cutaway" type="button" aria-pressed="false" disabled title="외형 기준 층판입니다. 실제 세대, 홀 배치는 미확인입니다.">위층 숨기기</button><div id="tour-loading" role="status" aria-label="3D 단지 준비 중"><div class="load-progress" aria-hidden="true"><span>3D 단지를 불러오고 있어요</span><strong data-load-percent>0%</strong></div></div><div id="tour-floor-rail" aria-label="층 선택"></div></section><aside id="tour-controls" aria-label="동, 층, 세대 선택"><div class="tour-panel"><section class="tour-address" aria-label="단지 주소"><p><b>도로명</b><span>${esc(roadAddress)}</span></p>${lotAddress?`<p><b>지번</b><span>${esc(lotAddress)}</span></p>`:''}</section><div class="tour-pick"><label class="tour-field"><span class="tour-field-title">동</span><select id="tour-building"><option value="">동을 선택하세요</option></select></label><div class="tour-field"><span class="tour-field-title" id="tour-floor-label">층</span><div class="tour-floor-adjust" role="group" aria-labelledby="tour-floor-label"><button id="tour-down" type="button" aria-label="한 층 아래">−</button><output id="tour-floor-value" aria-live="polite">미선택</output><button id="tour-up" type="button" aria-label="한 층 위">＋</button></div></div></div><p id="tour-unit-note" class="tour-note" hidden></p><section id="tour-units" aria-labelledby="tour-unit-label"></section></div><div class="tour-actions"><button id="tour-interior" type="button" disabled>실내 3D로 보기 →</button></div></aside><p id="tour-notice" role="status" aria-live="polite" hidden></p></main>`;
completeEntry();
// 12/13: 로딩 진행률. 화면 코드 준비 35, 지역 단지 자료 55, 3D 단지 만들기 85, 첫 화면 100.
reportLoadProgress(35);
function service(view) {
  return writeSelection(serviceBase, {...selection, serviceView:view}).href;
}
let noticeTimer=0;
function notify(text){const note=$('tour-notice');note.textContent=text;note.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{note.hidden=true;},2800);}
$('tour-back').hidden = parent !== window;
// The studio's wide complex view; the parent map opens it at the chosen building and floor (12/6, the map side is S9's). Acro only for now.
// 12/13: '넓은 화면으로 보기' 버튼을 뺐다(지역 단지에서는 준비 중이고, 여는 화면 문구도 지금 사실과 달랐다).
$('tour-back').onclick = () => {
  if (document.referrer && history.length > 1 && [location.origin, serviceBase.origin].includes(new URL(document.referrer).origin)) history.back();
  else location.replace(service('map'));
};
(async()=>{try{
 // A regional site is fetched once (regionalSite, S9); without it the error notice below explains the failure.
 const regionalData=regional?await regionalSite(regional.id):null;if(regional&&!regionalData)throw new Error(`${regional.id} site data unavailable`);
 reportLoadProgress(55);
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(47,1,.5,1800);
 const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'low-power'});renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.VSMShadowMap;renderer.shadowMap.autoUpdate=false;renderer.setPixelRatio(Math.min(devicePixelRatio,innerWidth<650?1:1.5));$('tour-canvas').prepend(renderer.domElement);
 const controls=new OrbitControls(camera,renderer.domElement);controls.minDistance=55;controls.maxDistance=950;controls.maxPolarAngle=Math.PI*.48;controls.enableDamping=true;controls.dampingFactor=.1;controls.addEventListener('change',()=>dirty=true);installTrackpadOrbit(controls);
 const tower=createComplexContext(scene,()=>dirty=true,regionalData?{site:regionalData.site,surroundings:regionalData.surroundings}:{});reportLoadProgress(85);tower.group.visible=true;renderer.shadowMap.needsUpdate=true;
 // Soft shadows (12/7): VSM blurs the map once per shadow update, and shadows update only on change. PCF with a
 // radius dithers per pixel in r186. The studio keeps its own renderer and shadow type.
 tower.sun.shadow.radius=5;tower.sun.shadow.blurSamples=10;tower.sun.shadow.bias=-.0006;
 // Acro households come from its unit catalog. A regional complex has example units only; its building ids (101 and so on) must never reach the Acro catalog.
 const buildingUnits=id=>regional?[]:getBuildingUnits(id),findUnit=(building,floor,unit)=>regional?null:lookupUnit(building,floor,unit);
 const examples=regional?.units||[],selectedExample=()=>examples.find(unit=>unit.variant===selection.sampleVariant)||null;
 const selectable=tower.buildings.filter(building=>building.selectable!==false);
 const buildingTitle=id=>tower.buildings.find(building=>building.id===id)?.title||`${id}동`;
 const unitPreview=installFloorUnitPreview({host:$('tour-units'),serviceBase,examples:regional?examples:null,buildingTitle,onChooseUnit:(unit,variant)=>regional?chooseExample(variant):chooseUnit(unit,variant)});
 // Households without a prepared plan look like the others; choosing one says the plan is being prepared.
 function notifyPending(unit){notify(`${unit.building}동 ${unit.unit}호 평면은 준비 중입니다.`);}
 const maxFloor=building=>Math.max(building.floors,...buildingUnits(building.id).map(unit=>unit.floor));
 const selectedUnit=()=>findUnit(selection.building,selection.floor,selection.unit);
 function reconcile(next){
  next=normalizeSelection(next);next.locationId=locationId;next.locationName=locationName;next.serviceView='site';
  const building=selectable.find(item=>item.id===next.building);
  if(!building){next.building='';next.floor=null;next.unit='';next.unitType='unknown';return next;}
  if(next.floor!==null)next.floor=Math.max(1,Math.min(maxFloor(building),next.floor));
  const unit=findUnit(next.building,next.floor,next.unit);
  if(!unit){next.unit='';next.unitType='unknown';}
  else{next.unitType=unit.type;const variant=variantForUnit(unit,next.sampleVariant);if(variant)next.sampleVariant=variant;}
  return next;
 }
 for(const building of selectable){const o=document.createElement('option');o.value=building.id;o.textContent=building.title;$('tour-building').append(o);}
 // The floor rail covers the right edge of a wide 3D view, so the picture is drawn 90 px further left (the camera itself does not move),
 // and up to 240 px when a broad facade would still put its floor label under the rail. Close to a facade the label is
 // kept about 120 px wide (its overview size, 16 m, is the upper bound) instead of growing over the picture.
 // Picking follows, since rays use the same projection.
 let viewShift=0;
 function fitView(){
  const w=renderer.domElement.clientWidth,h=renderer.domElement.clientHeight;if(!w||!h)return;
  const apply=shift=>{viewShift=shift;if(shift)camera.setViewOffset(w,h,shift,0,w,h);else camera.clearViewOffset();camera.updateProjectionMatrix();};
  if(w<=520){apply(0);dirty=true;return;}
  apply(90);
  if(view==='focus'&&selection.floor!==null){
   const b=tower.selected,anchor=new THREE.Vector3(b.bounds.maxX+12,tower.floorHeight(b,selection.floor-.5),b.z);camera.updateMatrixWorld();
   const metresPerPixel=2*camera.position.distanceTo(anchor)*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))/h,width=Math.min(16,120*metresPerPixel);tower.floorLabel.scale.set(width,width*7/16,1);
   const right=(anchor.project(camera).x+1)/2*w+width/metresPerPixel/2,limit=w-96;if(right>limit)apply(Math.min(240,90+right-limit));
  }else tower.floorLabel.scale.set(16,7,1);
  dirty=true;
 }
 function resize(){const r=$('tour-canvas').getBoundingClientRect();if(!r.width||!r.height)return;renderer.setSize(r.width,r.height);camera.aspect=r.width/r.height;fitView();}
 new ResizeObserver(resize).observe($('tour-canvas'));
 // A selected building is a facade detail view, independent of Studio's overview camera.
 // Without a floor, start halfway up the facade; floor choices track their storey centre.
 function focusHeight(){return selection.floor===null?tower.selected.height_m*.45:tower.floorHeight(tower.selected,selection.floor-.5);}
 function focusPose(){
  const building=tower.selected,{bounds}=building,azimuth=new THREE.Vector2(105,135).normalize();
  // Project the actual envelope toward the camera, then keep a clear facade setback.
  // This stays outside broad buildings as well as narrow ones; no geometry is rescaled.
  const frontDepth=((bounds.maxX-bounds.minX)*azimuth.x+(bounds.maxZ-bounds.minZ)*azimuth.y)/2;
  const setback=38*Math.max(.85,Math.min(1.25,1/camera.aspect)),y=focusHeight();let distance=frontDepth+setback;
  // Regional buildings can be much broader than Acro's (Haeundae towers are about 90 m along x), so the camera also backs off until the
  // floor label beside the facade (12 m past its x edge) fits the visible width. Acro keeps its measured close-facade distance.
  if(regional){const half=(bounds.maxX-bounds.minX)/2+12,room=Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect*(renderer.domElement.clientWidth>520?1.1:.7);distance=Math.max(distance,half*azimuth.x+(half*azimuth.y+4)/room);}
  return {target:[building.x,y,building.z],position:[building.x+azimuth.x*distance,y+setback*.23,building.z+azimuth.y*distance]};
 }
 // Shadow map follows the view once the camera settles (12/7), see tower.fitShadow.
 function refitShadow(){if(tower.fitShadow(controls.target.x,controls.target.z,camera.position.distanceTo(controls.target))){renderer.shadowMap.needsUpdate=true;dirty=true;}}
 controls.addEventListener('end',refitShadow);
 function frame(next){
  controls.minDistance=55;view=next;cameraOffset=0;tower.setView(view);
  const pose=view==='focus'?focusPose():tower.viewpoint(view);camera.position.fromArray(pose.position);controls.target.fromArray(pose.target);controls.update();fitView();refitShadow();
  for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===view));dirty=true;renderer.shadowMap.needsUpdate=true;
 }
 function sync(){
  const chosen=Boolean(selection.building),floorChosen=chosen&&selection.floor!==null,maximum=maxFloor(tower.selected),beyondEnvelope=floorChosen&&selection.floor>tower.selected.floors;
  $('tour-building').value=selection.building;$('tour-floor-value').textContent=floorChosen?`${selection.floor}층`:'미선택';$('tour-down').disabled=!floorChosen||selection.floor===1;$('tour-up').disabled=!chosen||selection.floor===maximum;
  // Higher catalog floors remain selectable without inventing taller OSM geometry.
  tower.setFloor(selection.floor);tower.setSelectionVisible(floorChosen);tower.setCutawayEnabled(cutawayWanted);$('tour-cutaway').disabled=!floorChosen||beyondEnvelope;$('tour-cutaway').setAttribute('aria-pressed',String(tower.cutawayState.active));renderer.shadowMap.needsUpdate=true;const railTop=$('tour-floor-rail').scrollTop;$('tour-floor-rail').hidden=!chosen;$('tour-floor-rail').replaceChildren();
  if(chosen)for(let n=maximum;n>=1;n--){const b=document.createElement('button');b.textContent=`${n}F`;b.dataset.floor=n;b.setAttribute('aria-pressed',String(n===selection.floor));b.setAttribute('aria-label',`${n}층`);b.onclick=()=>chooseFloor(n);$('tour-floor-rail').append(b);}
  // The rail is rebuilt on every change: keep its scroll, and bring the chosen floor into view when it is outside (66 floors in Haeundae).
  {const rail=$('tour-floor-rail'),on=rail.querySelector('[aria-pressed="true"]');rail.scrollTop=railTop;if(on&&(on.offsetTop<rail.scrollTop||on.offsetTop+on.offsetHeight>rail.scrollTop+rail.clientHeight))rail.scrollTop=on.offsetTop-(rail.clientHeight-on.offsetHeight)/2;}
  $('tour-unit-note').hidden=!beyondEnvelope;$('tour-unit-note').textContent=beyondEnvelope?'이 층은 3D 외관 표시가 준비 중입니다. 세대와 평면은 볼 수 있어요.':'';
  const ready=regional?Boolean(floorChosen&&selectedExample()):Boolean(selectedUnit());
  $('tour-interior').disabled=!ready;
  unitPreview.render(selection);fitView();
  for(const b of document.querySelectorAll('[data-view="focus"]'))b.disabled=!chosen;
 }
 function chooseBuilding(id){cutawayWanted=true;selection.building=id;selection.floor=null;selection.unit='';selection.unitType='unknown';selection.buildingType='';selection.typeEvidence='';selection.typeScope='';if(id)tower.selectBuilding(id);tower.setFloor(1);sync();frame(id?'focus':'site');save();}
 function chooseFloor(value){if(!selection.building)return;const number=Number(value);if(!Number.isFinite(number))return;cutawayWanted=true;const old=focusHeight();selection.floor=Math.max(1,Math.min(maxFloor(tower.selected),Math.round(number)));selection.unit='';selection.unitType='unknown';selection.room='';selection.physicalRoom='';tower.setFloor(selection.floor);if(view==='focus')cameraOffset+=focusHeight()-old;else if(view!=='floor')frame('focus');sync();save();dirty=true;}
 function chooseUnit(value,requestedVariant){const unit=findUnit(selection.building,selection.floor,value);selection.unit=unit?.unit||'';selection.unitType=unit?.type||'unknown';selection.room='';selection.physicalRoom='';const variant=variantForUnit(unit,requestedVariant||selection.sampleVariant);if(variant)selection.sampleVariant=variant;selection.previewMode='unit';sync();save();if(unit&&!getUnitModelVariants(unit).length)notifyPending(unit);}
 // A regional example is a type, not a household: it is carried as sampleVariant (the map opens that type in the interior view).
 function chooseExample(variant){const example=examples.find(unit=>unit.variant===variant);if(!example)return;selection.sampleVariant=example.variant;selection.previewMode='sample';selection.unit='';selection.unitType='unknown';sync();save();}
 selection=reconcile(selection);
 if(selection.building){tower.selectBuilding(selection.building);if(selection.floor!==null)tower.setFloor(selection.floor);}
 resize();frame(selection.building?'focus':'site');sync();
 $('tour-cutaway').onclick=()=>{cutawayWanted=!cutawayWanted;sync();dirty=true;};
 $('tour-building').onchange=e=>chooseBuilding(e.target.value);
 $('tour-down').onclick=()=>chooseFloor(selection.floor-1);$('tour-up').onclick=()=>chooseFloor(selection.floor===null?1:selection.floor+1);
 // River and street views are framed for Acro; regional complexes say they are being prepared.
 // Sun at a clock hour today (12/7): real direction for this site, so a buyer sees which facades get light.
 const syncSun=()=>{for(const b of document.querySelectorAll('[data-sun]'))b.setAttribute('aria-pressed',String(b.dataset.sun===tower.sunState.mode));};
 document.querySelectorAll('[data-sun]').forEach(b=>b.onclick=()=>{tower.setTimeOfDay(b.dataset.sun);renderer.shadowMap.needsUpdate=true;dirty=true;syncSun();});syncSun();
 // 12/13: 지역 단지는 강변 방향, 도로 방향 버튼을 아예 만들지 않는다(위 마크업).
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>frame(b.dataset.view));
 const ray=new THREE.Raycaster();let down;
 renderer.domElement.addEventListener('pointerdown',e=>down=[e.clientX,e.clientY]);renderer.domElement.addEventListener('pointerup',e=>{if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)return;const r=renderer.domElement.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);const hit=tower.hitTest(ray);if(hit){const same=hit.id===selection.building;if(!same)chooseBuilding(hit.id);else chooseFloor(hit.floor);}});

 // 12/13: 2D 평면 버튼을 뺐다(지도 앱의 평면 탭 제거). 세대는 실내 3D로만 연다.
 function openUnitView(mode){
  if(mode!=='3d')return;
  if(regional){if(selection.floor===null||!selectedExample())return;}
  else{const unit=selectedUnit();if(!unit)return;if(!getUnitModelVariants(unit).length){notifyPending(unit);return;}}
  save();if(parent!==window)post('cortex:open-interior',{selection});else location.assign(service(mode));
 }
 $('tour-interior').onclick=()=>openUnitView('3d');
 window.addEventListener('message',e=>{if(e.source!==parent||e.origin!==parentOrigin)return;if(e.data?.type==='cortex:visibility'){visible=e.data.visible===true;document.body.dataset.serviceVisible=String(visible);if(visible){resize();showGuideOnce();}}if(e.data?.type==='cortex:selection'){if(Number.isSafeInteger(e.data.selectionRevision)){if(e.data.selectionRevision<selectionRevision)return;selectionRevision=e.data.selectionRevision;}
  // Another complex with a tour reloads this page for it; locations without a tour are ignored.
  const target=e.data.selection?.locationId;if(target&&target!==locationId){if(target==='acro-river-park'||regionalComplex(target)?.siteReady)location.replace(writeSelection(location.href,{...e.data.selection,serviceView:'site'}).href);return;}
  const next=reconcile(readSelection(writeSelection(location.href,e.data.selection)));const changed=next.building!==selection.building,oldHeight=focusHeight();if(next.floor!==selection.floor||changed)cutawayWanted=true;selection=next;if(selection.building)tower.selectBuilding(selection.building);tower.setFloor(selection.floor??1);sync();history.replaceState(null,'',writeSelection(location.href,selection));if(changed)frame(selection.building?'focus':'site');else if(view==='focus')cameraOffset+=focusHeight()-oldHeight;dirty=true;}});
 let frames=0;
 renderer.setAnimationLoop(now=>{const dt=Math.min(now-previous,64);previous=now;if(!visible||document.hidden)return;if(Math.abs(cameraOffset)>.005){const shift=cameraOffset*(1-Math.exp(-dt/70));camera.position.y+=shift;controls.target.y+=shift;cameraOffset-=shift;dirty=true;}controls.update();
  // Near plane follows the orbit distance (12/7): depth precision scales with it, so ground layers 4 cm apart
  // and distant walls stay separable out to the 950 m orbit limit (0.5 m fixed fought beyond about 300 m).
  {const orbit=camera.position.distanceTo(controls.target),near=THREE.MathUtils.clamp(orbit*.01,.5,8);if(Math.abs(near-camera.near)>near*.05){camera.near=near;camera.updateProjectionMatrix();tower.appearance.fitHaze(orbit);dirty=true;}}
  if(!dirty)return;const restore=scene.userData.contextAppearance?.(renderer);try{rendererClippingDuringFrame=renderer.localClippingEnabled;renderer.render(scene,camera);frames++;}finally{restore?.();}dirty=false;});
 $('tour-canvas').setAttribute('aria-busy','false');$('tour-loading').hidden=true;document.body.dataset.loadState='ready';reportLoadProgress(100);post('cortex:viewer-ready',{mode:'site'});
 // 12/13: 단지가 보이면 오른쪽 아래(층 막대 왼쪽)에 조작 방법을 3초 띄운다. 숨은 채로 열렸으면 처음 보일 때 띄운다.
 guideReady=true;showGuideOnce();
 if(import.meta.env.DEV&&new URL(location.href).searchParams.has('test'))window.__siteTour={state:()=>({locationId,selection,view,frames,sun:tower.sunState,shadowType:renderer.shadowMap.type,haze:tower.appearance.haze,near:camera.near,triangles:renderer.info.render.triangles,calls:renderer.info.render.calls,environment:tower.appearance.state,surroundings:tower.surroundings.inspect(),camera:camera.position.toArray(),target:controls.target.toArray(),cameraAspect:camera.aspect,focusHeight:focusHeight(),pendingCameraOffset:cameraOffset,cutaway:tower.inspectCutaway(),rendererClippingDuringFrame,rendererClippingAfterFrame:renderer.localClippingEnabled,visibleBuildings:tower.buildings.filter(b=>b.tower.visible).length,selectableBuildings:selectable.length,viewShift,floorLabelWidth:tower.floorLabel.scale.x,selectableMaxFloor:maxFloor(tower.selected),osmMaxFloor:tower.selected.floors}),chooseBuilding,chooseFloor,chooseUnit,chooseExample,ray:(origin,direction)=>{const ray=new THREE.Raycaster(new THREE.Vector3(...origin),new THREE.Vector3(...direction).normalize());ray.camera=camera;return tower.inspectRay(ray);},bounds:()=>({id:tower.selected.id,...tower.selected.bounds,height:tower.selected.height_m})};
}catch(error){console.error(error);$('tour-canvas').setAttribute('aria-busy','false');$('tour-loading').removeAttribute('aria-label');$('tour-loading').textContent='3D 단지를 열지 못했습니다. 지도로 돌아가 다시 시도해 주세요.';document.body.dataset.loadState='error';post('cortex:viewer-error');}})();
