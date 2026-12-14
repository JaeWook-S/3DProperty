import {pointInRoom,hingedSegment} from './minimap-geometry.js';
// Plan coordinates use the same meter-valued X/Z axes as Three.js.
export function corners(item) {
  const c=Math.cos(item.angle),s=Math.sin(item.angle);
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>{
    x*=item.width/2;z*=item.depth/2;
    return [item.x+c*x+s*z,item.z-s*x+c*z];
  });
}
export function overlap(a,b,clearance=.015) {
  // Rectangle SAT without allocating corners/projection arrays for every obstacle.
  const dx=b.x-a.x,dz=b.z-a.z,ca=Math.cos(a.angle),sa=Math.sin(a.angle),cb=Math.cos(b.angle),sb=Math.sin(b.angle);
  const c=Math.abs(ca*cb+sa*sb),s=Math.abs(sa*cb-ca*sb);
  const aw=a.width/2,ad=a.depth/2,bw=b.width/2,bd=b.depth/2;
  if(Math.abs(dx*ca-dz*sa)>=aw+c*bw+s*bd-clearance)return false;
  if(Math.abs(dx*sa+dz*ca)>=ad+s*bw+c*bd-clearance)return false;
  if(Math.abs(dx*cb-dz*sb)>=bw+c*aw+s*ad-clearance)return false;
  if(Math.abs(dx*sb+dz*cb)>=bd+s*aw+c*ad-clearance)return false;
  return true;
}
// Rugs and play mats lie flat on the floor: furniture may stand on them and they do not
// narrow a passage, so they skip the furniture overlap and clearance checks.
const flat=o=>o.height<.05;
// A chair is its own piece but pulls up to a table or desk: it may stand partly under one,
// and chairs side by side around a table do not narrow a passage for each other.
const tucked=(a,b)=>(a.chair&&b.table)||(a.table&&b.chair);
const seated=(a,b)=>tucked(a,b)||(a.chair&&b.chair);
// Height (2026-12-14): a piece may be raised (y) or hang at its modeled height (base, pendants). Its band runs from
// its bottom to its top; two pieces clash only when their bands meet (a frame over a sofa, a pendant over a table
// do not). A raised piece (frame, wall shelf, pendant) neither narrows a passage nor sits on a fixed fixture.
const bottomOf=o=>(Number.isFinite(o.y)?o.y:0)+(Number.isFinite(o.base)?o.base:0);
const sameHeight=(a,b)=>{const a0=bottomOf(a),b0=bottomOf(b),ah=Number.isFinite(a.height)?a.height:2.4,bh=Number.isFinite(b.height)?b.height:2.4;return a0<b0+bh-.01&&b0<a0+ah-.01;};
export const raised=o=>bottomOf(o)>=.3;
export function placementError(item,room,others,obstacles) {
  if(![item.x,item.z,item.angle].every(Number.isFinite))return '위치와 회전값을 확인해 주세요.';
  const [x1,z1,x2,z2]=room.bounds_m;
  if(corners(item).some(([x,z])=>x<x1+.015||x>x2-.015||z<z1+.015||z>z2-.015||!pointInRoom(room,x,z)))return '가구 전체가 선택한 공간 안에 있어야 해요.';
  if(!flat(item)&&others.some(o=>o.id!==item.id&&!o.deleted&&!flat(o)&&!tucked(item,o)&&sameHeight(item,o)&&overlap(item,o)))return '다른 가구와 겹쳐요.';
  if(!raised(item)&&obstacles.some(o=>overlap(item,o)))return '벽이나 고정 집기와 겹쳐요.';
  return null;
}

// Advisory footprints follow the viewer's inferred door hinges, not a survey.
export function doorFootprints(definitions) {
  return definitions.filter(d=>d.type==='hinged').flatMap(d=>
    d.adapter==='exported' ? Array.from({length:25},(_,i)=>{const [x,z,x2,z2]=hingedSegment(d,i/24);return {x:(x+x2)/2,z:(z+z2)/2,width:d.width,depth:.08,angle:Math.atan2(-(z2-z),x2-x),title:d.name};}) :
    Array.from({length:25},(_,i)=>{
      const angle=i*Math.PI/48*(d.hingeSide==='right'?-1:1),w=d.width,[x,,z]=d.hinge;
      return d.axis==='H'
        ? {x:x+Math.sin(angle)*w/2,z:z+Math.cos(angle)*w/2,width:.08,depth:w,angle,title:d.name}
        : {x:x-Math.cos(angle)*w/2,z:z+Math.sin(angle)*w/2,width:w,depth:.08,angle,title:d.name};
    }));
}

// Doorways one walks through, as segments across the wall (exported plans record them).
export function doorOpenings(definitions) {
  return definitions.filter(d=>d.opening).map(d=>({segment:d.opening,title:d.name}));
}
const pointToSegment=(px,pz,[ax,az,bx,bz])=>{
  const dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((px-ax)*dx+(pz-az)*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(px-ax-t*dx,pz-az-t*dz);
};
const crosses=([ax,az,bx,bz],[cx,cz,dx,dz])=>{
  const side=(px,pz,qx,qz,rx,rz)=>Math.sign((qx-px)*(rz-pz)-(qz-pz)*(rx-px));
  return side(ax,az,bx,bz,cx,cz)!==side(ax,az,bx,bz,dx,dz)&&side(cx,cz,dx,dz,ax,az)!==side(cx,cz,dx,dz,bx,bz);
};
/** Shortest distance (m) between an item's footprint and a segment; 0 when they touch. */
export function gapToSegment(item,segment) {
  const c=corners(item),edges=c.map((p,i)=>[...p,...c[(i+1)%4]]);
  if(edges.some(e=>crosses(e,segment))||pointInFootprint(item,segment[0],segment[1]))return 0;
  return Math.min(...c.map(([x,z])=>pointToSegment(x,z,segment)),
    ...edges.flatMap(e=>[pointToSegment(segment[0],segment[1],e),pointToSegment(segment[2],segment[3],e)]));
}
const pointInFootprint=(item,x,z)=>{
  const c=Math.cos(item.angle),s=Math.sin(item.angle),dx=x-item.x,dz=z-item.z;
  return Math.abs(dx*c-dz*s)<=item.width/2&&Math.abs(dx*s+dz*c)<=item.depth/2;
};

export function placementWarnings(item,room,others,obstacles,doors=[],clearance=.6) {
  if(![item.x,item.z,item.angle].every(Number.isFinite))return ['위치와 회전값을 확인해 주세요.'];
  const warnings=[], [x1,z1,x2,z2]=room.bounds_m;
  if(corners(item).some(([x,z])=>!pointInRoom(room,x,z)))warnings.push('선택한 공간의 경계를 벗어났어요.');
  const furniture=flat(item)?[]:others.filter(o=>o.id!==item.id&&!o.deleted&&!flat(o));
  if(furniture.some(o=>!tucked(item,o)&&sameHeight(item,o)&&overlap(item,o,0)))warnings.push('다른 가구와 겹쳐요.');
  if(!raised(item)&&obstacles.some(o=>overlap(item,o,0)))warnings.push('벽이나 고정 집기와 겹쳐요.');
  const hits=bottomOf(item)>=2.05?[]:[...new Set(doors.filter(o=>overlap(item,o,0)).map(o=>o.title))];
  if(hits.length)warnings.push(`${hits.join(', ')} 개방 범위에 걸려요. (문 방향 가정)`);
  // Walls separate rooms, so only furniture standing in the same room narrows a passage.
  const sameRoom=o=>o.x>=x1&&o.x<=x2&&o.z>=z1&&o.z<=z2;
  const envelope={...item,width:item.width+2*clearance,depth:item.depth+2*clearance};
  if(!raised(item)&&furniture.some(o=>!raised(o)&&sameRoom(o)&&!seated(item,o)&&!overlap(item,o,0)&&overlap(envelope,o,0)))warnings.push('가구 사이 여유가 60cm 미만일 수 있어요.');
  return warnings;
}
