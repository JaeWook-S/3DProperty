import { Box3, Color, Frustum, Matrix4, PlaneGeometry, Vector3, Vector4 } from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

// Exact source identities: mirrors are opaque reflective surfaces, not glazing.
const FACINGS = new Map([
  ['primary-bath-fixtures/mirror', -1],
  ['bathroom-1-fixtures/mirror', 1],
  ['Dressing vanity/mirror', 1],
]);
export function mirrorMount(object) {
  const facing=FACINGS.get(object.userData.object_id);
  if(!facing || !object.isMesh || !object.material?.name?.endsWith(' / Mirror'))return null;
  const b=new Box3().setFromObject(object),size=b.getSize(new Vector3()),center=b.getCenter(new Vector3());
  if(size.x<=.02||size.y<=.02||size.z>.1)return null;
  return {id:object.userData.object_id,width:size.x-.008,height:size.y-.008,
    center:[center.x,center.y,(facing>0?b.max.z:b.min.z)+facing*.001],facing};
}

export function createInteriorMirrors(model, info) {
  const mounts=[];
  if(info.unitType==='168C')model.traverse(o=>{const m=mirrorMount(o);if(m)mounts.push(m);});
  const frustum=new Frustum(),matrix=new Matrix4(),normal=new Vector3(),toward=new Vector3();
  const entries=mounts.map(m=>({...m,reflector:null,box:new Box3().setFromCenterAndSize(new Vector3(...m.center),new Vector3(m.width,m.height,.02))}));
  let reflecting=false,selected=null,updates=0,failures=0;
  function ensure(entry,quality){
    if(entry.reflector)return entry.reflector;
    const plane=new Reflector(new PlaneGeometry(entry.width,entry.height),{
      textureWidth:quality==='light'?384:768,textureHeight:quality==='light'?256:512,
      multisample:0,clipBias:.0005,color:new Color().setRGB(.49,.495,.5),
    });
    plane.name='Interior reflection / '+entry.id;plane.position.fromArray(entry.center);if(entry.facing<0)plane.rotation.y=Math.PI;
    Object.assign(plane.userData,{noBatch:true,collisionDisabled:true,surfaceOverride:true,component:'decoration'});
    const render=plane.onBeforeRender;
    plane.onBeforeRender=function(renderer,scene,camera){
      if(reflecting||scene.overrideMaterial||entry!==selected)return;
      const target=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate,xr=renderer.xr.enabled;
      const viewport=renderer.getViewport(new Vector4());
      // Only one mirror is visible. The reflected render cannot recurse into it.
      reflecting=true;
      try { render.call(this,renderer,scene,camera);updates++; }
      catch(error){failures++;this.visible=false;console.warn('Mirror reflection unavailable',error);}
      finally { reflecting=false;renderer.setRenderTarget(target);renderer.shadowMap.autoUpdate=auto;renderer.xr.enabled=xr;renderer.setViewport(viewport); }
    };
    model.add(plane);plane.updateMatrixWorld(true);entry.reflector=plane;return plane;
  }
  return {
    update(camera,mode,quality){
      selected=null;
      if(mode==='tour'){
        camera.updateMatrixWorld(true);frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
        let best=Infinity;
        for(const e of entries){
          toward.copy(camera.position).sub(new Vector3(...e.center));normal.set(0,0,e.facing);
          const distance=toward.lengthSq();
          if(toward.dot(normal)>.025&&distance<36&&distance<best&&frustum.intersectsBox(e.box)){selected=e;best=distance;}
        }
      }
      for(const e of entries){if(e===selected)ensure(e,quality);if(e.reflector)e.reflector.visible=e===selected;}
    },
    inspect:()=>({available:entries.length,active:selected?.id??null,allocated:entries.filter(e=>e.reflector).length,updates,failures,maxConcurrentReflections:1}),
    dispose(){for(const e of entries)if(e.reflector){e.reflector.removeFromParent();e.reflector.geometry.dispose();e.reflector.dispose();}selected=null;},
  };
}
