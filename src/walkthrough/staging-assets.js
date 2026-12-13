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
    item.initial={x:item.x,z:item.z,angle:0};items.push(item);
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
  function apply(item) {item.group.position.set(item.x,0,item.z);item.group.rotation.y=item.angle;item.group.visible=!item.deleted;item.group.updateWorldMatrix(true,true);}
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
  function snapshot(){return items.map(({id,title,kind,width,depth,height,x,z,angle,deleted})=>({id,title,kind,width,depth,height,x,z,angle,deleted}));}
  // 새 가구는 방(또는 within 구역)의 대표점에서 가까운 빈 자리부터 찾는다. 모서리부터 훑으면
  // 거실, 주방, 복도, 현관이 한 방으로 이어진 평면에서 현관 앞에 놓인다(12/6).
  function add(kind,room,allowOverlap=false,{near=null,within=null}={}) {
    const source=templates.get(kind);if(!source)return {error:'이 평면에서 사용할 수 없는 가구예요.'};
    const candidate={...source,id:`added-${++serial}`,deleted:false,angle:0};
    const [x1,z1,x2,z2]=room.bounds_m;let found=false;
    const [cx,cz]=near??room.representative_point_m??[(x1+x2)/2,(z1+z2)/2];
    const area=within?{polygon_m:within,bounds_m:[Math.min(...within.map(p=>p[0])),Math.min(...within.map(p=>p[1])),Math.max(...within.map(p=>p[0])),Math.max(...within.map(p=>p[1]))]}:null;
    const spots=[];
    for(let z=z1+source.depth/2+.06;z<=z2-source.depth/2-.04;z+=.15)
      for(let x=x1+source.width/2+.06;x<=x2-source.width/2-.04;x+=.15)if(!area||pointInRoom(area,x,z))spots.push([x,z]);
    spots.sort((a,b)=>Math.hypot(a[0]-cx,a[1]-cz)-Math.hypot(b[0]-cx,b[1]-cz));
    for(const [x,z] of spots){candidate.x=x;candidate.z=z;if(!placementError(candidate,room,items,obstacles)){found=true;break;}}
    if(!found&&!allowOverlap)return {error:'이 방에는 겹치지 않게 배치할 공간이 부족해요.'};
    if(!found){candidate.x=cx;candidate.z=cz;}
    candidate.group=source.group.clone(true);candidate.group.userData.stagingId=candidate.id;
    candidate.group.traverse(o=>{delete o.userData.asset_id;});
    model.add(candidate.group);candidate.initial={x:candidate.x,z:candidate.z,angle:0};items.push(candidate);apply(candidate);rebuild();return {item:candidate};
  }
  function move(id,patch,room,commit=true,allowOverlap=false) {
    const item=items.find(i=>i.id===id);if(!item)return '가구를 선택해 주세요.';
    const next={...item,...patch};
    if(![next.x,next.z,next.angle].every(Number.isFinite))return '위치와 회전값을 확인해 주세요.';
    const error=placementError(next,room,items,obstacles);if(error&&!allowOverlap)return error;
    Object.assign(item,patch);apply(item);if(commit)rebuild();return null;
  }
  function reset(){for(const i of items){if(i.id.startsWith('added-')){model.remove(i.group);}else{Object.assign(i,i.initial,{deleted:false});apply(i);}}for(let n=items.length-1;n>=0;n--)if(items[n].id.startsWith('added-'))items.splice(n,1);rebuild();}
  // Furniture built in code (src/concepts/kit.js) becomes an addable template. Its plan
  // size comes from the catalog spec so editor warnings match the concept planner.
  // `chair` pieces may stand under and beside `table` pieces (layout.js).
  function addTemplate(kind,{title,label,group,width,depth,height,chair=false,table=false}){
    if(templates.has(kind))return templates.get(kind);
    const template={id:`template-${kind}`,title,label,kind,width,depth,height,chair:Boolean(chair),table:Boolean(table),x:0,z:0,angle:0,deleted:false,group,shape:group};
    templates.set(kind,template);return template;
  }
  // Places a copy of a template at an exact transform; ids starting with 'added-' are
  // removed again by reset() and recreated by restore().
  function place(kind,{id,x,z,angle=0}){
    const source=templates.get(kind);if(!source)return {error:'이 평면에서 사용할 수 없는 가구예요.'};
    const item={...source,id:id||`added-${++serial}`,x,z,angle,deleted:false,group:source.group.clone(true)};
    item.group.userData.stagingId=item.id;item.group.traverse(o=>{delete o.userData.asset_id;});
    model.add(item.group);item.initial={x,z,angle};items.push(item);apply(item);return {item};
  }
  rebuild();
  return {items,obstacles,templates,snapshot,rebuild,whenPrepared,inspectCollision,move,add,reset,addTemplate,place,
    remove(id){const i=items.find(i=>i.id===id);if(i){i.deleted=true;apply(i);rebuild();}},
    restore(saved,rooms){
      // Replay finite transforms directly so intentional overlaps and swaps survive.
      reset();
      for(const p of saved){
        if(!p||typeof p.id!=='string'||![p.x,p.z,p.angle].every(Number.isFinite))continue;
        let item=items.find(i=>i.id===p.id);
        if(!item&&p.id.startsWith('added-')){
          const source=templates.get(p.kind);if(!source)continue;
          item={...source,id:p.id,group:source.group.clone(true),initial:{x:p.x,z:p.z,angle:p.angle}};
          item.group.userData.stagingId=item.id;item.group.traverse(o=>{delete o.userData.asset_id;});
          model.add(item.group);items.push(item);serial=Math.max(serial,Number(p.id.slice(6))||0);
        }
        if(!item)continue;
        Object.assign(item,{x:p.x,z:p.z,angle:p.angle,deleted:p.deleted===true});apply(item);
      }
      rebuild();
    },
    capsuleIntersect,
  };
}
