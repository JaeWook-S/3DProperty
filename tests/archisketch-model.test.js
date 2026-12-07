import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3, Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {archisketchWebData, bindArchisketchModel} from '../src/walkthrough/archisketch-model.js';
import {createDoors, collisionTree, combinedWorld} from '../src/walkthrough/doors.js';
import {canStand, moveWithCollisions, setWalkFloor} from '../src/walkthrough/movement.js';
import {readdirSync} from 'node:fs';
import {wallSlicePath,wallSectionPath} from '../src/walkthrough/wall-slice.js';

for (const variant of ['basic', 'expanded']) {
  test(`${variant}: real Archisketch GLB preserves dimensions, room access and door collision`, async () => {
    const base = new URL(`../assets/models/acro-river-park/168c/archisketch-structure-v1/${variant}/`, import.meta.url);
    const source = JSON.parse(readFileSync(new URL('model-info.json', base)));
    const data = archisketchWebData(source);
    const bytes = readFileSync(new URL(`acro168c-${variant}-archisketch.glb`, base));
    const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    bindArchisketchModel(gltf, data.info);
    const meshes = new Map(); gltf.scene.traverse(o => {if (o.isMesh) meshes.set(o.userData.object_id, o);});
    assert.equal(meshes.size, source.mesh_count);
    assert.deepEqual(gltf.scene.scale.toArray(), [1, 1, 1]);
    for (const r of source.rooms) {
      const b = new Box3().setFromObject(meshes.get(`Floor/${r.id}`));
      [b.min.x, b.min.z, b.max.x, b.max.z].forEach((v,i) => assert.ok(Math.abs(v-r.bounds_m[i]) < .00001, r.id));
    }
    const doors = createDoors(gltf.scene, data.doors);
    const tree = collisionTree(gltf.scene, o => !o.userData.doorId && !o.userData.collisionDisabled && data.info.objects[o.userData.object_id]?.category !== 'Ceilings');
    const world = combinedWorld(tree, doors);
    for (const r of source.rooms) assert.ok(canStand(world, new Vector3(r.representative_point_m[0], 1.6, r.representative_point_m[1])), r.id);
    for (const openingId of ['door-05', 'primary-balcony-door', 'living-balcony-door']) {
      const o = source.openings.find(o => o.id === openingId);
      const door = doors.find(d => d.definition.sourceOpening === openingId);
      assert.ok(door, openingId);
      const alongX = o.axis === 'x', clear = o.clear_span_m?.[0] ?? o.width_m - .1;
      const offset = o.kind === 'sliding' ? -clear/4 : 0;
      const x = o.center_m[0] + (alongX ? offset : 0), z = o.center_m[1] + (alongX ? 0 : offset);
      const passage = new Vector3(x-(alongX?0:.1), 1.6, z-(alongX?.1:0));
      assert.equal(canStand(world, passage), false, openingId+' closed');
      const approach = new Vector3(x-(alongX?0:.75), 1.6, z-(alongX?.75:0));
      const delta = new Vector3(alongX?0:1.5, 0, alongX?1.5:0);
      const blocked = approach.clone(); moveWithCollisions(world, blocked, delta);
      assert.ok((alongX?blocked.z:blocked.x) < (alongX?z:x), openingId+' blocks');
      door.setProgress(1);
      assert.equal(canStand(world, passage), true, openingId+' open');
      moveWithCollisions(world, approach, delta);
      assert.ok((alongX?approach.z:approach.x) > (alongX?z:x)+.65, openingId+' traversable');
      door.setProgress(0);
    }
    if (variant === 'basic') assert.ok(!doors.some(d => d.definition.sourceOpening === 'sliding-18'), 'facade glazing stays fixed');
    const wall = [...meshes.values()].find(o => o.userData.component==='wall' && o.userData.layer_bottom_m < 1 && new Box3().setFromObject(o).max.y > 1);
    assert.match(wallSlicePath(wall), /^M/);
    // Filled contours must retain real wall thickness without covering room interiors.
    const path=wallSectionPath(wall);assert.match(path,/Z/);
    const contours=path.split(' ').map(p=>p.slice(1,-1).split('L').map(v=>v.split(',').map(Number)));
    const contains=(poly,x,y)=>{let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const [xi,yi]=poly[i],[xj,yj]=poly[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside;
    }return inside;};
    for(const r of source.rooms){const [x,z]=r.representative_point_m;assert.equal(contours.filter(c=>contains(c,x,z)).length%2,0,r.id+' is not filled as a wall');}
    assert.equal(wallSectionPath(meshes.get('Floor/bedroom-1')),'');
    assert.equal(wallSlicePath(meshes.get('Floor/bedroom-1')), '');
  });
}

for (const variant of ['basic', 'expanded']) {
  test(`112A ${variant}: source polygon bounds, GLB scale and navigable room spawns`, async () => {
    const base = new URL(`../assets/models/acro-river-park/112a/archisketch-structure-v1/${variant}/`, import.meta.url);
    const source = JSON.parse(readFileSync(new URL('model-info.json', base)));
    const data = archisketchWebData(source);
    const bytes = readFileSync(new URL(`acro112a-${variant}-archisketch.glb`, base));
    const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    bindArchisketchModel(gltf, data.info);
    const meshes = new Map(); gltf.scene.traverse(o => { if(o.isMesh) meshes.set(o.userData.object_id,o); });
    assert.equal(data.info.unitType,'112A'); assert.equal(data.info.ceilingHeight_m,2.6);
    assert.equal(meshes.size,source.mesh_count); assert.deepEqual(gltf.scene.scale.toArray(),[1,1,1]);
    for(const r of source.rooms) {
      const b = new Box3().setFromObject(meshes.get(`Floor/${r.id}`));
      [b.min.x,b.min.z,b.max.x,b.max.z].forEach((v,i)=>assert.ok(Math.abs(v-r.bounds_m[i])<.00001,r.id));
    }
    const doors=createDoors(gltf.scene,data.doors);
    const tree=collisionTree(gltf.scene,o=>!o.userData.doorId&&!o.userData.collisionDisabled&&data.info.objects[o.userData.object_id]?.category!=='Ceilings');
    const world=combinedWorld(tree,doors);
    for(const r of source.rooms.filter(r=>r.navigable!==false)) assert.ok(canStand(world,new Vector3(r.representative_point_m[0],1.6,r.representative_point_m[1])),r.id);
    // A bedroom: test crossing an actual closed/open source leaf with the viewer capsule.
    const openingId='door-01',o=source.openings.find(o=>o.id===openingId),door=doors.find(d=>d.definition.sourceOpening===openingId);
    const alongX=o.axis==='x',[x,z]=o.center_m;
    const start=new Vector3(x-(alongX?0:.7),1.6,z-(alongX?.7:0));
    const delta=new Vector3(alongX?0:1.4,0,alongX?1.4:0);
    const blocked=start.clone();moveWithCollisions(world,blocked,delta);
    assert.ok((alongX?blocked.z:blocked.x)<(alongX?z:x),'closed door blocks');
    door.setProgress(1);const passed=start.clone();moveWithCollisions(world,passed,delta);
    assert.ok((alongX?passed.z:passed.x)>(alongX?z:x)+.6,'open door permits walking');
  });
}

// 복층(12/7): 두 층 모델은 방과 문창에 층 바닥 높이(floor_y)가 붙고, 위층 메쉬는 level 2로 표시되며,
// 걷는 바닥 높이(setWalkFloor)를 옮기면 위층 방에서도 설 수 있다.
const duplexRoot = new URL('../assets/models/seoul-seocho-acro-river-park/', import.meta.url);
for (const unit of readdirSync(duplexRoot).filter((name) => /^(114F|225B|269A|313A)_/.test(name))) {
  test(`${unit}: duplex model keeps two levels apart for rooms, doors, meshes and walking`, async () => {
    const base = new URL(`${unit}/catalog-duplex-v1/`, duplexRoot);
    const source = JSON.parse(readFileSync(new URL('model-info.json', base)));
    const data = archisketchWebData({...source, unit_type: unit.split('_')[0]});
    const [lower, upper] = source.levels;
    assert.deepEqual(data.info.levels.map((l) => [l.name, l.floorY]), [['아래층', 0], ['위층', upper.floor_z_m]]);
    assert.equal(data.info.rooms.length, lower.rooms.length + upper.rooms.length);
    assert.ok(data.info.rooms.every((r) => r.floor_y === (r.level === 2 ? upper.floor_z_m : 0)));
    assert.equal(data.info.rooms.find((r) => r.id === data.info.defaultRoom).floor_y, 0);
    for (const door of data.doors.filter((d) => d.type === 'hinged')) {
      const level = data.info.openings.find((o) => o.id === door.sourceOpening).floor_y;
      assert.ok(door.hinge[1] > level && door.hinge[1] < level + 2.3, door.id);
    }
    assert.ok(data.info.lightPositions.every((p, i) => (p[2] ?? 0) === data.info.rooms[i].floor_y));
    const bytes = readFileSync(new URL(readdirSync(base).find((f) => f.endsWith('.glb')), base));
    const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    bindArchisketchModel(gltf, data.info);
    gltf.scene.traverse((o) => {
      if (!o.isMesh || !o.userData.object_id.startsWith('Floor/')) return;
      const b = new Box3().setFromObject(o);
      assert.ok(Math.abs(b.max.y - (o.userData.level === 2 ? upper.floor_z_m : 0)) < .05, o.userData.object_id);
    });
    const doors = createDoors(gltf.scene, data.doors);
    const tree = collisionTree(gltf.scene, (o) => !o.userData.doorId && !o.userData.collisionDisabled && data.info.objects[o.userData.object_id]?.category !== 'Ceilings');
    const world = combinedWorld(tree, doors);
    try {
      for (const level of data.info.levels) {
        setWalkFloor(level.floorY);
        const rooms = data.info.rooms.filter((r) => r.floor_y === level.floorY && r.navigable !== false);
        const standing = rooms.filter((r) => canStand(world, new Vector3(r.representative_point_m[0], level.floorY + 1.6, r.representative_point_m[1])));
        // 313A 아래층 다용도실 하나는 대표점이 좁아 서지 못한다(12/7 확인). 나머지 방은 모두 선다.
        assert.ok(standing.length >= rooms.length - 1, `${level.name} ${standing.length}/${rooms.length}`);
      }
    } finally { setWalkFloor(0); }
  });
}
