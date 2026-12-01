// Semantic catalog rooms mapped onto the current coordinate model. Planning zones
// only: no wall, room polygon or furniture dimensions are rescaled.
import {ZONE_ROOMS_168C,zones168c,turn168c,extras168c,room3Name} from './plan-168c.js';
const aliases={'Living front':'living-kitchen-hall','Kitchen':'living-kitchen-hall','Bedroom west':'bedroom-1','Bedroom center':'bedroom-2','Master bedroom':'primary'};
export function conceptRoomId(id,info){
  if(info.unitType==='168C')return ZONE_ROOMS_168C[id]||id;
  return info.unitType==='112A' && info.wallSlice ? aliases[id] || id : id;
}
// A featured 집들이 set keeps its own table; kit concepts and reused GLBs fall back to the kit tables.
const diningCandidates=(concept,item,[x,z])=>concept.furnitureSet && !concept.kitFallback ? item.candidates
  : [{kind:'dining4',x:['at',x],z:['at',z]},{kind:'dining2',x:['at',x],z:['at',z]}];
// 168C: living and dining specs in its frame (axes swapped), the dining table centred in the dining
// space, and the 안방 bed and 침실 3 appended (src/concepts/plan-168c.js).
function input168c(concept,info){
  const rooms=zones168c(info),[x1,z1,x2,z2]=rooms.find(r=>r.id==='Kitchen').bounds_m,center=[(x1+x2)/2,(z1+z2)/2];
  const items=concept.items.map(item=>{
    // The table's face turns with the room; its spot is the dining space's centre, set after turning.
    if(item.room==='Kitchen'){const at={x:['at',center[0]],z:['at',center[1]]};
      return {...turn168c(item),...at,candidates:(diningCandidates(concept,item,center)??[]).map(c=>({...turn168c(c),...at}))};}
    return item.room==='Living front'?turn168c(item):item;
  });
  return {concept:{...concept,keep:concept.keep.filter(k=>k!=='king'),rooms:{...concept.rooms,'Bedroom 3':room3Name(concept)},items:[...items,...extras168c(concept,concept.furnitureSet??null)]},
    rooms,variant:info.variant,search:true};
}
export function coordinateConceptInput(concept,info){
  if(info.unitType==='168C')return input168c(concept,info);
  const get=id=>info.rooms.find(r=>r.id===id),shared=get('living-kitchen-hall');
  if(!shared)return {concept,rooms:info.rooms,variant:info.variant,search:false};
  const study=get('bedroom-2'),primary=get('primary'),table=info.fixtures.find(f=>f.id==='dining-table');
  const zone=(id,bounds)=>{
    const source=get(aliases[id]);
    return {...source,id,sourceRoomId:source.id,bounds_m:bounds || source.bounds_m,validationRoom:source};
  };
  const rooms=[
    zone('Living front',[study.bounds_m[2]+.32,primary.bounds_m[1]+.6,shared.bounds_m[2],shared.bounds_m[3]]),
    zone('Kitchen',[study.bounds_m[2]+.32,2.9,shared.bounds_m[2]-.8,primary.bounds_m[1]+.6]),
    zone('Bedroom west'),zone('Bedroom center'),zone('Master bedroom'),
  ];
  const items=concept.items.map(item=>{
    if(item.room!=='Kitchen')return item;
    const b=table?.bounds_m,center=b?[(b[0]+b[2])/2,(b[1]+b[3])/2]:[7.2,4];
    return {...item,x:['at',center[0]],z:['at',center[1]],variants:undefined,candidates:diningCandidates(concept,item,center)};
  });
  return {concept:{...concept,items},rooms,variant:info.variant,search:true};
}
