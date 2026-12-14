import * as THREE from 'three';
import { BoundedOctree } from './bounded-octree.js';
import { placementError } from './layout.js';
import { pointInRoom } from './minimap-geometry.js';
import { userBusy, whenIdle } from './background-work.js';

// Walking collisions with furniture (2026-12-08). Each shape's triangles are kept in its own
// frame, built the first time a walk touches it and shared by every copy (copies are clones
// of one template group and share its geometry); a query moves the walker into each nearby
// piece's frame. Moving, turning, removing or adding a piece rebuilds nothing — one tree
// rebuilt from every triangle in the home took 6.7–20 s per edit once a 집들이 was placed.
// A shape with more triangles than this (a woven cat tower, a beaded pendant) collides by each
// part's box: its exact tree took over a second to build, and a 22 cm wide body cannot slip into
// the weave anyway.
// 2026-12-13 (iPad): a tree is built a few milliseconds at a time (BoundedOctree.buildSteps), and
// a walk step builds only the trees of pieces within the walker's reach, found by each shape's
// bounds; one piece's whole tree in one idle callback was up to 1.9 s on an iPad-speed CPU.
const EXACT_TRIANGLES=100000;
const shapeTrees=new WeakMap();  // shape → its finished tree, or null when it has nothing to collide with
const shapeBuilds=new WeakMap(); // shape → {tree, steps} while its tree is being built
const shapeBoxes=new WeakMap();  // shape → bounds of its colliding meshes in its own frame, or null
const triangleCount=g=>(g.index?g.index.count:g.attributes.position.count)/3;
function collisionMeshes(shape){
  const meshes=[];
  shape.traverse(o=>{
    if(!o.isMesh||o.userData.renderBatch)return;
    for(let p=o;p&&p!==shape.parent;p=p.parent)if(p.userData.collisionDisabled)return;
    meshes.push(o);
  });
  return meshes;
}
function shapeBounds(shape){
  if(shapeBoxes.has(shape))return shapeBoxes.get(shape);
  shape.updateWorldMatrix(true,true);
  const inverse=shape.matrixWorld.clone().invert(),box=new THREE.Box3(),part=new THREE.Box3(),relative=new THREE.Matrix4();
  for(const o of collisionMeshes(shape)){
    if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
    box.union(part.copy(o.geometry.boundingBox).applyMatrix4(relative.multiplyMatrices(inverse,o.matrixWorld)));
  }
  const bounds=box.isEmpty()?null:box;shapeBoxes.set(shape,bounds);return bounds;
}
function startBuild(shape){
  shape.updateWorldMatrix(true,true);
  const inverse=shape.matrixWorld.clone().invert(),meshes=collisionMeshes(shape);
  if(!meshes.length){shapeTrees.set(shape,null);return null;}
  const boxes=meshes.reduce((n,o)=>n+triangleCount(o.geometry),0)>EXACT_TRIANGLES,graph=new THREE.Group();
  for(const o of meshes){
    let geometry=o.geometry;
    if(boxes){
      if(!geometry.boundingBox)geometry.computeBoundingBox();
      const b=geometry.boundingBox,size=b.getSize(new THREE.Vector3()),center=b.getCenter(new THREE.Vector3());
      geometry=new THREE.BoxGeometry(size.x,size.y,size.z).translate(center.x,center.y,center.z);
    }
    const copy=new THREE.Mesh(geometry);copy.matrixAutoUpdate=false;copy.matrix.multiplyMatrices(inverse,o.matrixWorld);graph.add(copy);
  }
  const tree=new BoundedOctree(),build={tree,steps:tree.buildSteps(graph)};
  shapeBuilds.set(shape,build);return build;
}
/** Builds `shape`'s tree until `deadline` (performance.now()); true once it is ready. */
function stepShape(shape,deadline=Infinity){
  if(shapeTrees.has(shape))return true;
  const build=shapeBuilds.get(shape)??startBuild(shape);
  if(!build)return true;
  do{if(build.steps.next().done){shapeTrees.set(shape,build.tree);shapeBuilds.delete(shape);return true;}}while(performance.now()<deadline);
  return false;
}
function shapeTree(shape){stepShape(shape);return shapeTrees.get(shape);}
const _inverse=new THREE.Matrix4(),_scale=new THREE.Vector3(),_bounds=new THREE.Box3(),_reach=new THREE.Box3(),_center=new THREE.Vector3();

// Flat pieces (rugs, play mats) lie a few millimetres above the floor. A floor finish is an overlay on the original
// floor pulled toward the camera (polygonOffset -2/-2, src/interior/finish-materials.js) so it wins over the floor
// under it; seen from afar at a slant that pull outgrew a 6-10 mm rug, which vanished in the interior view and only
// faded in when walked up to. The same pull on a flat piece keeps it above the finish at any distance (2026-12-14).
export const FLAT_HEIGHT=0.06;
export function biasFlat(group,height){
  if(!(height<FLAT_HEIGHT))return;
  const pulled=m=>{if(!m||m.userData?.flatBias)return m;const c=m.clone();c.polygonOffset=true;c.polygonOffsetFactor=-2;c.polygonOffsetUnits=-2;c.userData={...m.userData,flatBias:true};return c;};
  group.traverse(o=>{if(o.isMesh&&o.material)o.material=Array.isArray(o.material)?o.material.map(pulled):pulled(o.material);});
}
export function stagingAssets(model,info,{busy=userBusy}={}) {
  const items=[],templates=new Map(),obstacles=[];
  let serial=0;
  function register(objects,id,title,kind) {
    const group=new THREE.Group();model.add(group);model.updateMatrixWorld(true);
    const box=new THREE.Box3();for(const o of objects)box.union(new THREE.Box3().setFromObject(o));
    const center=box.getCenter(new THREE.Vector3());group.position.set(center.x,0,center.z);group.updateMatrixWorld(true);
    for(const o of objects)group.attach(o);
    group.userData.stagingId=id;
    const size=box.getSize(new THREE.Vector3());
    const item={id,title,kind,width:size.x,depth:size.z,height:size.y,x:center.x,z:center.z,angle:0,deleted:false,group,shape:group};
    biasFlat(group,size.y);
    item.y=0;item.base=0;item.initial={x:item.x,z:item.z,angle:0,y:0};items.push(item);
    if(!templates.has(kind))templates.set(kind,item);
    return item;
  }
  const catalog=[];model.traverse(o=>{if(o.userData.asset_id)catalog.push(o);});
  for(const o of catalog)register([o],o.userData.asset_id,o.userData.asset_id.includes('sofa')?'소파 2790':'스툴 980',o.userData.asset_id.includes('sofa')?'sofa':'stool');
  const referenceFurniture=[];model.traverse(o=>{if(o.userData.staging_id)referenceFurniture.push(o);});
  for(const o of referenceFurniture)register([o],o.userData.staging_id,o.userData.staging_title,o.userData.staging_kind);
  for(const [prefix,id,title,kind] of [['Master staged','king-bed','안방 킹 침대','king'],['West staged','single-west','서쪽 싱글 침대','single'],['Center staged','single-center','가운데 싱글 침대','single']]) {
    const objects=[];model.traverse(o=>{const name=info.objects[o.userData.object_id]?.name;if(name?.startsWith(prefix)&&!name.includes('nightstand'))objects.push(o);});
    if(objects.length)register(objects,id,title,kind);
  }
  model.updateMatrixWorld(true);
  model.traverse(o=>{
    if(!o.isMesh)return;
    let p=o;while(p){if(p.userData.stagingId)return;p=p.parent;}
    const meta=info.objects[o.userData.object_id];if(!meta)return;
    const fixed=['Kitchen','Bathrooms','Entry'].includes(meta.category)||meta.name.includes('nightstand')||meta.name.includes('wardrobe')||o.userData.wall_ref;
    if(!fixed)return;
    const b=new THREE.Box3().setFromObject(o),s=b.getSize(new THREE.Vector3()),c=b.getCenter(new THREE.Vector3());
    if(b.min.y>1.4||b.max.y<.10)return;
    obstacles.push({x:c.x,z:c.z,width:s.x,depth:s.z,angle:0});
  });
  // y (2026-12-14): how far the piece is raised from where it stands as modeled (0 on the floor; a hanging pendant
  // keeps its modeled height in `base`). Saved layouts without y load at 0.
  function apply(item) {item.group.position.set(item.x,Number.isFinite(item.y)?item.y:0,item.z);item.group.rotation.y=item.angle;item.group.visible=!item.deleted;item.group.updateWorldMatrix(true,true);}
  // Collisions read each piece's current transform, so nothing is rebuilt; callers call this after
  // placing, and the new pieces' shapes are prepared while the page is idle, so the first step of
  // a walk does not build them all at once (12/8). 12/13: a few milliseconds at a time, nearest
  // the walker first, and not while the user is touching the screen (src/walkthrough/background-work.js).
  let preparing=false,current=null,last=null;const waiters=[];
  function pending(){
    const shapes=new Map();
    for(const i of items){if(i.deleted||!i.group.visible)continue;const shape=i.shape??i.group;if(!shapeTrees.has(shape)&&!shapes.has(shape))shapes.set(shape,i);}
    return shapes;
  }
  function nextShape(){
    let best=null,distance=Infinity;
    for(const [shape,item] of pending()){
      if(!last)return shape;
      const d=Math.hypot(item.x-last.x,item.z-last.z);if(d<distance){best=shape;distance=d;}
    }
    return best;
  }
  function prepare(deadline){
    if(busy()){setTimeout(()=>whenIdle(prepare),150);return;}
    for(;;){
      if(!current||shapeTrees.has(current))current=nextShape();
      if(!current){preparing=false;for(const resolve of waiters.splice(0))resolve();return;}
      if(stepShape(current,deadline))current=null;
      if(performance.now()>=deadline)break;
    }
    whenIdle(prepare);
  }
  function rebuild(){if(!preparing){preparing=true;whenIdle(prepare);}}
  /** Resolves once every visible piece's collision shape is ready. */
  function whenPrepared(){if(!pending().size)return Promise.resolve();rebuild();return new Promise(resolve=>waiters.push(resolve));}
  function inspectCollision(){
    const shapes=new Set();for(const i of items)if(!i.deleted&&i.group.visible)shapes.add(i.shape??i.group);
    let ready=0;for(const shape of shapes)if(shapeTrees.has(shape))ready++;
    return {ready,waiting:shapes.size-ready};
  }
  // Pushes the walker out of every visible piece it overlaps, one piece after another, as
  // Octree.capsuleIntersect does triangle by triangle; returns the total push or false.
  function capsuleIntersect(body){
    const moved=body.clone();let hit=false;
    last=body.start;
    for(const item of items){
      if(item.deleted||!item.group.visible)continue;
      // A piece hung 1.2 m or more above the floor (pendant, frame, wall shelf) is walked under or beside.
      if((item.y??0)+(item.base??0)>=1.2)continue;
      const shape=item.shape??item.group,reach=shapeBounds(shape);if(!reach)continue;
      const world=item.group.matrixWorld;
      _reach.makeEmpty().expandByPoint(moved.start).expandByPoint(moved.end).expandByScalar(moved.radius);
      // Only pieces within reach need their exact tree now (built at once if not prepared yet).
      if(!_bounds.copy(reach).applyMatrix4(world).intersectsBox(_reach))continue;
      const tree=shapeTree(shape);if(!tree)continue;
      if(!_bounds.copy(tree.bounds).applyMatrix4(world).intersectsBox(_reach))continue;
      const scale=_scale.setFromMatrixScale(world).x,local=moved.clone();
      _inverse.copy(world).invert();local.start.applyMatrix4(_inverse);local.end.applyMatrix4(_inverse);local.radius=moved.radius/scale;
      const result=tree.capsuleIntersect(local);if(!result)continue;
      hit=true;moved.translate(result.normal.transformDirection(world).multiplyScalar(result.depth*scale));
    }
    if(!hit)return false;
    const offset=moved.getCenter(new THREE.Vector3()).sub(body.getCenter(_center)),depth=offset.length();
    return {normal:offset.normalize(),depth};
  }
  function snapshot(){return items.map(({id,title,kind,width,depth,height,x,z,angle,y,deleted})=>({id,title,kind,width,depth,height,x,z,angle,y:Number.isFinite(y)?y:0,deleted}));}
  // ---------------------------------------------------------------- walls (2026-12-14)
  // A room's walls as edges with the normal pointing into the room. A piece faces local +z, so backing onto a wall
  // turns it by atan2(nx, nz).
  function roomWalls(room){
    const b=room.bounds_m,poly=room.polygon_m??(b?[[b[0],b[1]],[b[2],b[1]],[b[2],b[3]],[b[0],b[3]]]:[]);
    return poly.map(([ax,az],i)=>{
      const [bx,bz]=poly[(i+1)%poly.length],length=Math.hypot(bx-ax,bz-az);if(length<.05)return null;
      const ux=(bx-ax)/length,uz=(bz-az)/length;let nx=-uz,nz=ux;
      if(!pointInRoom(room,(ax+bx)/2+nx*.05,(az+bz)/2+nz*.05)){nx=-nx;nz=-nz;}
      return {ax,az,ux,uz,nx,nz,length};
    }).filter(Boolean);
  }
  // Windows and doors on the wall within half a width of a spot (a frame does not hang over them).
  function overOpening(x,z,wall,width){
    return (info?.openings??[]).some(o=>{
      if(!Array.isArray(o.center_m))return false;
      const dx=o.center_m[0]-x,dz=o.center_m[1]-z;
      return Math.abs(dx*wall.nx+dz*wall.nz)<.35&&Math.abs(dx*wall.ux+dz*wall.uz)<(o.width_m??1)/2+width/2+.08;
    });
  }
  // The spot on wall `w` nearest (px, pz) for a piece `width` x `depth`, its back 2 cm off the wall.
  function onWall(w,px,pz,width,depth){
    const t=Math.max(width/2+.03,Math.min(w.length-width/2-.03,(px-w.ax)*w.ux+(pz-w.az)*w.uz));
    const wx=w.ax+w.ux*t,wz=w.az+w.uz*t;
    return {x:+(wx+w.nx*(depth/2+.02)).toFixed(3),z:+(wz+w.nz*(depth/2+.02)).toFixed(3),angle:+Math.atan2(w.nx,w.nz).toFixed(6),wx,wz,wall:w};
  }
  /** 벽에 붙이기: the move that backs the piece onto the nearest wall of `room`, facing into it (height kept). */
  function wallSpot(item,room){
    let best=null;
    for(const w of roomWalls(room)){if(w.length<item.width+.06)continue;const spot=onWall(w,item.x,item.z,item.width,item.depth),d=Math.hypot(item.x-spot.wx,item.z-spot.wz);if(!best||d<best.d)best={...spot,d};}
    return best?{x:best.x,z:best.z,angle:best.angle}:null;
  }
  /** For tests: the gap between the piece's back and the nearest wall, whether it faces into the room, and whether it hangs over an opening. */
  function wallGap(item,room){
    let best=null;
    for(const w of roomWalls(room)){
      const dx=item.x-w.ax,dz=item.z-w.az,along=dx*w.ux+dz*w.uz;if(along<-.01||along>w.length+.01)continue;
      const off=dx*w.nx+dz*w.nz,gap=Math.abs(off-item.depth/2);if(!best||gap<best.distance)best={distance:gap,wall:w};
    }
    if(!best)return null;
    const w=best.wall,fx=Math.sin(item.angle),fz=Math.cos(item.angle);
    return {distance:+best.distance.toFixed(3),facesRoom:fx*w.nx+fz*w.nz>.99,overOpening:overOpening(item.x,item.z,w,item.width)};
  }

  // 새 가구는 방(또는 within 구역)의 대표점에서 가까운 빈 자리부터 찾는다. 모서리부터 훑으면
  // 거실, 주방, 복도, 현관이 한 방으로 이어진 평면에서 현관 앞에 놓인다(12/6).
  function add(kind,room,allowOverlap=false,{near=null,within=null}={}) {
    const source=templates.get(kind);if(!source)return {error:'이 평면에서 사용할 수 없는 가구예요.'};
    const candidate={...source,id:`added-${++serial}`,deleted:false,angle:0};
    const [x1,z1,x2,z2]=room.bounds_m;let found=false;
    const [cx,cz]=near??room.representative_point_m??[(x1+x2)/2,(z1+z2)/2];
    const area=within?{polygon_m:within,bounds_m:[Math.min(...within.map(p=>p[0])),Math.min(...within.map(p=>p[1])),Math.max(...within.map(p=>p[0])),Math.max(...within.map(p=>p[1]))]}:null;
    const spots=[];
    if(source.mount==='wall'){
      // A frame or wall shelf: along the room's walls, clear of windows and doors, its centre 1.45 m up.
      candidate.y=Math.max(0,+(1.45-source.height/2-(source.base??0)).toFixed(3));
      for(const w of roomWalls(room))for(let t=source.width/2+.05;t<=w.length-source.width/2-.05;t+=.2){
        const spot=onWall(w,w.ax+w.ux*t,w.az+w.uz*t,source.width,source.depth);
        if(!overOpening(spot.wx,spot.wz,w,source.width)&&(!area||pointInRoom(area,spot.x,spot.z)))spots.push([spot.x,spot.z,spot.angle]);
      }
    }else{
      for(let z=z1+source.depth/2+.06;z<=z2-source.depth/2-.04;z+=.15)
        for(let x=x1+source.width/2+.06;x<=x2-source.width/2-.04;x+=.15)if(!area||pointInRoom(area,x,z))spots.push([x,z,0]);
    }
    spots.sort((a,b)=>Math.hypot(a[0]-cx,a[1]-cz)-Math.hypot(b[0]-cx,b[1]-cz));
    for(const [x,z,angle] of spots){candidate.x=x;candidate.z=z;candidate.angle=angle;if(!placementError(candidate,room,items,obstacles)){found=true;break;}}
    if(!found&&!allowOverlap)return {error:'이 방에는 겹치지 않게 배치할 공간이 부족해요.'};
    if(!found){candidate.x=cx;candidate.z=cz;}
    candidate.group=source.group.clone(true);candidate.group.userData.stagingId=candidate.id;
    candidate.group.traverse(o=>{delete o.userData.asset_id;});
    model.add(candidate.group);candidate.initial={x:candidate.x,z:candidate.z,angle:candidate.angle,y:candidate.y??0};items.push(candidate);apply(candidate);rebuild();return {item:candidate};
  }
  function move(id,patch,room,commit=true,allowOverlap=false) {
    const item=items.find(i=>i.id===id);if(!item)return '가구를 선택해 주세요.';
    const next={...item,...patch};
    if(![next.x,next.z,next.angle].every(Number.isFinite)||(next.y!=null&&!Number.isFinite(next.y)))return '위치와 회전값을 확인해 주세요.';
    const error=placementError(next,room,items,obstacles);if(error&&!allowOverlap)return error;
    Object.assign(item,patch);apply(item);if(commit)rebuild();return null;
  }
  function reset(){for(const i of items){if(i.id.startsWith('added-')){model.remove(i.group);}else{Object.assign(i,i.initial,{deleted:false});apply(i);}}for(let n=items.length-1;n>=0;n--)if(items[n].id.startsWith('added-'))items.splice(n,1);rebuild();}
  // Furniture built in code (src/concepts/kit.js) becomes an addable template. Its plan
  // size comes from the catalog spec so editor warnings match the concept planner.
  // `chair` pieces may stand under and beside `table` pieces (layout.js).
  // base: where the piece's bottom sits as modeled (a pendant hangs from the ceiling; 0 for anything standing).
  // mount: 'wall' (frames, wall shelves: placed against the nearest wall) or 'ceiling' (pendants).
  function addTemplate(kind,{title,label,group,width,depth,height,chair=false,table=false,base=0,mount=null}){
    if(templates.has(kind))return templates.get(kind);
    biasFlat(group,height);
    const template={id:`template-${kind}`,title,label,kind,width,depth,height,base,mount,chair:Boolean(chair),table:Boolean(table),x:0,z:0,angle:0,y:0,deleted:false,group,shape:group};
    templates.set(kind,template);return template;
  }
  // Places a copy of a template at an exact transform; ids starting with 'added-' are
  // removed again by reset() and recreated by restore().
  function place(kind,{id,x,z,angle=0,y=0}){
    const source=templates.get(kind);if(!source)return {error:'이 평면에서 사용할 수 없는 가구예요.'};
    const item={...source,id:id||`added-${++serial}`,x,z,angle,y,deleted:false,group:source.group.clone(true)};
    item.group.userData.stagingId=item.id;item.group.traverse(o=>{delete o.userData.asset_id;});
    model.add(item.group);item.initial={x,z,angle,y};items.push(item);apply(item);return {item};
  }
  rebuild();
  return {items,obstacles,templates,snapshot,rebuild,whenPrepared,inspectCollision,move,add,reset,addTemplate,place,wallSpot,wallGap,
    remove(id){const i=items.find(i=>i.id===id);if(i){i.deleted=true;apply(i);rebuild();}},
    restore(saved,rooms){
      // Replay finite transforms directly so intentional overlaps and swaps survive.
      reset();
      for(const p of saved){
        if(!p||typeof p.id!=='string'||![p.x,p.z,p.angle].every(Number.isFinite))continue;
        let item=items.find(i=>i.id===p.id);
        if(!item&&p.id.startsWith('added-')){
          const source=templates.get(p.kind);if(!source)continue;
          item={...source,id:p.id,group:source.group.clone(true),initial:{x:p.x,z:p.z,angle:p.angle,y:Number.isFinite(p.y)?p.y:0}};
          item.group.userData.stagingId=item.id;item.group.traverse(o=>{delete o.userData.asset_id;});
          model.add(item.group);items.push(item);serial=Math.max(serial,Number(p.id.slice(6))||0);
        }
        if(!item)continue;
        Object.assign(item,{x:p.x,z:p.z,angle:p.angle,y:Number.isFinite(p.y)?p.y:0,deleted:p.deleted===true});apply(item);
      }
      rebuild();
    },
    capsuleIntersect,
  };
}
