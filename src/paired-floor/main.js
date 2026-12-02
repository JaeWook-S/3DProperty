import { displayText } from '../display-text.js';
import { bindReturnLink } from '../navigation/return-link.js';
import { mountTransportPanel } from './transport-panel.js';
import { createPairedScene } from './scene.js';
import { floorSlabs, transformPoint } from './geometry.js';

const params=new URLSearchParams(location.search);
// 가구 처리 lives in the studio and exists only where furniture uploads are on.
const furnitureLink=document.getElementById('floor-furniture');
if(furnitureLink)furnitureLink.hidden=import.meta.env?.VITE_FURNITURE_MEASUREMENT_ENABLED === '0';
let variant=params.get('variant')==='basic'?'basic':'expanded';
const serviceUrl = params.get('serviceUrl');
if (serviceUrl) {
  for (const link of document.querySelectorAll('.floor-header a:not([aria-current])')) {
    const url = new URL(link.href);
    url.searchParams.set('serviceUrl', serviceUrl);
    link.href = url.href;
  }
}
// Return to the selected floor without treating its label as placement evidence.
const back=document.createElement('a');
back.className='paired-return';
back.href=document.querySelector('.floor-brand').href;
back.textContent='← 이전 화면';
const returnValue=params.get('returnTo');
if(returnValue){
  try{
    const destination=new URL(returnValue,location.href);
    if(['http:','https:'].includes(destination.protocol)&&destination.origin===location.origin){
      back.href=destination.href;
      back.textContent='← 선택한 동과 층으로 돌아가기';
    }
  }catch{}
}
bindReturnLink(back);
document.querySelector('.floor-header').append(back);
const $=id=>document.getElementById(id);
const ns='http://www.w3.org/2000/svg';
let active=null,fixture=null,view=null;
const controls=document.querySelector('.workspace aside');
const cargoPanel=mountTransportPanel({getView:()=>view,getActive:()=>active});
function svgElement(tag,attributes){const node=document.createElementNS(ns,tag);for(const [key,value] of Object.entries(attributes))node.setAttribute(key,value);$('minimap').append(node);return node;}
function drawPlan(){
  const svg=$('minimap');svg.replaceChildren();if(!active)return;
  const points=[];
  for(const slab of floorSlabs(active.layout.commonArea)){
    const x=slab.center[0]-slab.size[0]/2,z=slab.center[1]-slab.size[1]/2;
    points.push([x,z],[x+slab.size[0],z+slab.size[1]]);
    svgElement('rect',{class:'hall',x,y:z,width:slab.size[0],height:slab.size[1]});
  }
  for(const unit of active.units){
    for(const room of unit.info.rooms){const polygon=room.polygon_m.map(point=>transformPoint(point,unit.placement));points.push(...polygon);svgElement('polygon',{class:'room',points:polygon.map(point=>point.join(',')).join(' ')});}
    const center=transformPoint(unit.info.spawn,unit.placement),label=svgElement('text',{x:center[0],y:center[1],'text-anchor':'middle'});label.textContent=unit.id.toUpperCase();
  }
  const minX=Math.min(...points.map(point=>point[0]))-1,minZ=Math.min(...points.map(point=>point[1]))-1,maxX=Math.max(...points.map(point=>point[0]))+1,maxZ=Math.max(...points.map(point=>point[1]))+1;
  svg.setAttribute('viewBox',`${minX} ${minZ} ${maxX-minX} ${maxZ-minZ}`);
  svgElement('circle',{id:'plan-person',class:'person',r:.38,cx:0,cy:0,visibility:'hidden'});
}
function sync(){
  if(!view)return;const state=view.inspect();
  for(const id of ['211a','168c']){
    const door=state.doors.find(door=>door.id.includes(`:${id}:`)&&door.id.endsWith(':door-00'));
    $(`entry-${id}-state`).textContent=door?door.progress>.98?'열림':door.progress<.02?'닫힘':'개폐 중':'미확인';
  }
  const elevator=state.doors.find(door=>door.id==='paired-floor:elevator');
  $('elevator-state').textContent=elevator?.progress>.98?'열림':elevator?.progress<.02?'닫힘':'개폐 중';
  $('resume').hidden=state.mode!=='walk'||state.locked;
}
function setLoadState(state) {
  document.body.dataset.loadState=state;
  $('viewport').setAttribute('aria-busy',String(state==='loading'));
  controls.inert=state!=='ready';
  $('loading').hidden=state!=='loading';
  $('floor-load-error').hidden=state!=='error';
}
function error(error) {
  $('floor-error-message').textContent=`공간을 불러오지 못했습니다. ${error.message}`;
  setLoadState('error');
  console.error(error);
}
function start(destination,roomId){if(!view.goTo(destination,roomId)){$('status').textContent='선택한 시작 위치를 확보하지 못했습니다. 다른 위치를 선택해 주세요.';return;}$('status').textContent='';sync();}
async function boot(){try{
  view=createPairedScene($('viewport'),{
    onLoading(loading){
      if(loading)cargoPanel.loading();
      setLoadState(loading?'loading':'ready');
    },
    onMode(mode) {
      if (mode === 'walk') cargoPanel.hide();
      document.body.dataset.view = mode;
      $('overview').setAttribute('aria-pressed', String(mode === 'overview'));
      $('top-view').setAttribute('aria-pressed', 'false');
      $('view-title').textContent = mode === 'overview' ? '공용층 전체 보기' : '눈높이로 걷기';
      $('status').textContent = '';
    },
    onReady(next){active=next;cargoPanel.ready();drawPlan();$('room-place').replaceChildren(new Option('방 선택',''));for(const unit of active.units){const group=document.createElement('optgroup');group.label=unit.id.toUpperCase();for(const room of unit.info.rooms)group.append(new Option(room.name_ko,`${unit.id}:${room.id}`));$('room-place').append(group);}$('view-subtitle').textContent=variant==='basic'?'기본형':'확장형';sync();},
    onChange:sync,onError:error,onDoorBlocked(){ $('status').textContent='문이 몸에 닿아 멈췄습니다. 한 걸음 물러난 뒤 다시 여세요.'; },
    onFrame({position,door,mode}){const person=$('plan-person');if(person){person.setAttribute('cx',position[0]);person.setAttribute('cy',position[2]);person.setAttribute('visibility',mode==='walk'?'visible':'hidden');}$('interaction').hidden=!door;$('interaction').textContent=door?`E ${door.name} ${door.target>.5?'닫기':'열기'}`:'';sync();},
  });
  const response=await fetch(new URL('./layout.json',import.meta.url));if(!response.ok)throw Error('공용층 배치 파일이 없습니다.');fixture=await response.json();
  if(fixture.note)$('layout-note').textContent=displayText(fixture.note);
  $('variant').value=variant;
  await view.load(variant,fixture);
}catch(cause){error(cause);}}
boot();
async function changeVariant(next){variant=next;const url=new URL(location.href);url.searchParams.set('variant',variant);history.replaceState(null,'',url);try{await view.load(variant,fixture);}catch{}}
$('variant').addEventListener('change',event=>changeVariant(event.target.value));
$('focus-common').addEventListener('click',()=>view.focusArea('common'));
$('focus-211a').addEventListener('click',()=>view.focusArea('211a'));
$('overview').addEventListener('click',()=>{view.frameAll();$('top-view').setAttribute('aria-pressed','false');});
$('top-view').addEventListener('click',()=>{view.frameAll(true);$('top-view').setAttribute('aria-pressed','true');$('overview').setAttribute('aria-pressed','false');});
for(const destination of ['hall','211a','168c','elevator'])$(`walk-${destination}`).addEventListener('click',()=>start(destination));
$('room-place').addEventListener('change',event=>{if(!event.target.value)return;const [unit,room]=event.target.value.split(':');start(unit,room);});
$('resume').addEventListener('click',()=>view.startPointer());
$('interaction').addEventListener('click',()=>view.interact());
$('turn-left').addEventListener('click',()=>view.turn(Math.PI/8));$('turn-right').addEventListener('click',()=>view.turn(-Math.PI/8));
for(const button of document.querySelectorAll('[data-move]')){button.addEventListener('pointerdown',event=>{event.preventDefault();button.setPointerCapture(event.pointerId);view.setTouchMovement(...button.dataset.move.split(',').map(Number));});for(const eventName of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(eventName,()=>view.setTouchMovement(0,0));}
window.__pairedFloor={inspect:()=>view.inspect(),transport:()=>cargoPanel.inspect(),transportGeometry:()=>view.transportGeometry(),focus:area=>view.focusArea(area),move:(x,z)=>view.move(x,z),place:(x,z,tx,tz)=>view.place([x,z],tx===undefined?null:[tx,tz]),look:(yaw,pitch)=>view.look(yaw,pitch),goTo:(unit,room)=>view.goTo(unit,room),door:(id,open)=>view.setDoor(id,open),pickDoor:()=>view.pickDoor(),interact:()=>view.interact(),setMode:mode=>view.setMode(mode)};
window.addEventListener('pagehide',()=>view?.dispose(),{once:true});
