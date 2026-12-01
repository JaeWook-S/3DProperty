import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CONCEPTS} from '../src/concepts/catalog.js';
import {coordinateConceptInput,conceptRoomId} from '../src/concepts/coordinate-plan.js';
import {turn168c} from '../src/concepts/plan-168c.js';
import {FURNITURE} from '../src/concepts/furniture-spec.js';
import {planDressing} from '../src/concepts/dressing.js';
import {planConcept,CLEARANCE_WARNING} from '../src/concepts/planner.js';
import {archisketchWebData} from '../src/walkthrough/archisketch-model.js';
import {placementWarnings,doorFootprints} from '../src/walkthrough/layout.js';
for(const variant of ['basic','expanded']){
 const source=JSON.parse(readFileSync(new URL('../assets/models/acro-river-park/112a/archisketch-metric-v1/'+variant+'/model-info.json',import.meta.url)));
 const {info,doors}=archisketchWebData(source);
 const make=f=>{const [x,z,x2,z2]=f.bounds_m;return {id:f.id,kind:'king',x:(x+x2)/2,z:(z+z2)/2,width:x2-x,depth:z2-z,height:f.top_m,angle:0};};
 const existing=[make(source.fixtures.find(f=>f.id==='primary-king'))];
 const obstacles=source.fixtures.filter(f=>!f.movable&&f.bottom_m<=1.4&&f.top_m>=.1).flatMap(f=>(f.collision_footprints_m||[f.bounds_m]).map(bounds_m=>make({...f,bounds_m})));
 for(const concept of CONCEPTS)test(variant+' '+concept.id+': current polygons, fixed fittings and hinges bound the concept',()=>{
  const original=JSON.stringify(source),adapted=coordinateConceptInput(concept,info);
  const plan=planConcept(adapted.concept,{...adapted,existing,obstacles,doors});
  assert.ok(plan.placements.length>=5,'must contain a useful layout');
  assert.ok(plan.placements.some(p=>p.kind.startsWith('sofa')||p.kind==='loveseat'));
  assert.ok(plan.placements.some(p=>p.kind.startsWith('dining')));
  assert.ok(plan.placements.every(p=>[p.x,p.z,p.width,p.depth].every(Number.isFinite)));
  for(const p of plan.placements){
    assert.equal(p.width,FURNITURE[p.kind].w,'catalog width must not be rescaled');
    assert.equal(p.depth,FURNITURE[p.kind].d,'catalog depth must not be rescaled');
    assert.equal(p.height,FURNITURE[p.kind].h,'catalog height must not be rescaled');
    assert.ok(Number.isInteger(p.index)&&Number.isInteger(p.option),'house-tour comparison provenance is preserved');
    assert.ok(info.rooms.some(r=>r.id===conceptRoomId(p.room,info)),'semantic room maps to an actual metric room');
  }
  const props=planDressing(plan.placements.map(p=>({...p,room:conceptRoomId(p.room,info)})),info.rooms,{kept:existing,doors});
  assert.ok(props.some(p=>p.kind==='pendant'),'coordinate dining placements keep upstream dressing');
  assert.ok(props.every(p=>[p.x,p.y,p.z,p.angle].every(Number.isFinite)));
  const placed=[...existing,...plan.placements];
  for(const p of plan.placements){
    const room=adapted.rooms.find(r=>r.id===p.room);
    const issues=placementWarnings(p,room.validationRoom,placed,obstacles,doorFootprints(doors)).filter(m=>m!==CLEARANCE_WARNING);
    assert.deepEqual(issues,[],p.kind+' '+p.room);
  }
  assert.equal(JSON.stringify(source),original);
 });
}
// 168C 확장형 (우리 집): every concept furnishes all six zones (incl. 침실 3), puts one bed in
// 안방 (the model has no king to keep) and stays clear of fittings, walls and door swings.
{
 const source=JSON.parse(readFileSync(new URL('../assets/models/acro-river-park/168c/archisketch-vr-kitchen-v2/expanded/model-info.json',import.meta.url)));
 const {info,doors}=archisketchWebData(source);
 const make=f=>{const [x,z,x2,z2]=f.bounds_m;return {id:f.id,kind:f.id,x:(x+x2)/2,z:(z+z2)/2,width:x2-x,depth:z2-z,height:f.top_m,angle:0};};
 const obstacles=source.fixtures.filter(f=>!f.movable&&f.bottom_m<=1.4&&f.top_m>=.1).flatMap(f=>(f.collision_footprints_m||[f.bounds_m]).map(bounds_m=>make({...f,bounds_m})));
 const ZONES=['Living front','Kitchen','Bedroom west','Bedroom center','Master bedroom','Bedroom 3'];
 for(const concept of CONCEPTS)test('168c '+concept.id+': all six zones furnished, one bed in 안방, nothing on fittings or doors',()=>{
  const adapted=coordinateConceptInput(concept,info);
  const plan=planConcept(adapted.concept,{...adapted,existing:[],obstacles,doors});
  const zones=new Set(plan.placements.map(p=>p.room));
  for(const zone of ZONES)assert.ok(zones.has(zone),zone);
  assert.equal(plan.placements.filter(p=>p.room==='Master bedroom'&&/^[a-z]{2}Bed$/.test(p.kind)).length,1,'one set bed in 안방');
  for(const p of plan.placements)assert.ok(info.rooms.some(r=>r.id===conceptRoomId(p.room,info)),p.room);
  for(const p of plan.placements){
   const room=adapted.rooms.find(r=>r.id===p.room);
   const issues=placementWarnings(p,room.validationRoom,plan.placements,obstacles,doorFootprints(doors)).filter(m=>m!==CLEARANCE_WARNING);
   assert.deepEqual(issues,[],p.kind+' '+p.room);
  }
 });
 test('168C concept zones map to the model rooms',()=>{
  assert.equal(conceptRoomId('Bedroom 3',info),'bedroom-3');
  assert.equal(conceptRoomId('Master bedroom',info),'primary');
  assert.equal(conceptRoomId('Kitchen',info),'living-kitchen-hall');
  assert.equal(conceptRoomId('Bedroom west',info),'bedroom-1');
  assert.equal(conceptRoomId('Bedroom center',info),'bedroom-2');
 });
}

// 112A's living room runs east–west with its window south and dining north; 168C's runs
// north–south with its big window east and dining west. Swapping the axes keeps every side on
// its counterpart: TV wall west → north, sofa east → south, window south → east, dining north → west.
test('168C maps the 112A living layout so the window side stays by the window and the TV wall north',()=>{
  assert.deepEqual(turn168c({kind:'plant',room:'Living front',face:'south',x:['min',0.06],z:['max',0.06]}),{kind:'plant',room:'Living front',face:'east',z:['min',0.06],x:['max',0.06]});
  assert.equal(turn168c({face:'west'}).face,'north'); // the sofa faces the TV
  assert.equal(turn168c({face:'east'}).face,'south'); // the TV faces the room
  assert.equal(turn168c({face:'north'}).face,'west');
  assert.deepEqual(turn168c({z:['mid',0.3]}).x,['mid',0.3]);
});
