import * as THREE from 'three';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';

// 12/7 (S11): decorative planting that reads like a Korean apartment complex. Positions are not surveyed.
//   broadleaf: zelkova and cherry, a round clustered canopy
//   pine: sonamu, a leaning trunk under flat cloud-like pads
//   columnar: metasequoia and ginkgo, tall and narrow
// Crowns are clustered lobes with canopy normals, baked shade inside and below, and a leaf-clump
// shader noise that fades out with distance. Two instanced meshes per species (near and far crowns, below)
// plus one for all trunks.

function random(seed){return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};}
function lobe(detail){
 let g=new THREE.IcosahedronGeometry(1,detail);const p=g.attributes.position;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),s=1+.12*Math.sin(x*11+y*7+z*13)+.06*Math.sin(x*23-z*19);p.setXYZ(i,x*s,y*s,z*s);}
 g.deleteAttribute('uv');g.deleteAttribute('normal');const merged=mergeVertices(g,1e-5);g.dispose();return merged;
}
// lobes: [x, y, z, sx, sy, sz, detail] in metres for a reference tree standing at the origin.
// Side lobes use the 20-face icosahedron: a crown stays near 200 triangles.
function crown(lobes){
 const bases=[lobe(0),lobe(1)],parts=lobes.map(([x,y,z,sx,sy,sz,detail=0])=>bases[detail].clone().scale(sx,sy,sz).translate(x,y,z));
 const g=mergeGeometries(parts);bases.forEach(base=>base.dispose());parts.forEach(part=>part.dispose());g.computeVertexNormals();g.computeBoundingBox();
 const box=g.boundingBox,centre=box.getCenter(new THREE.Vector3()),half=box.getSize(new THREE.Vector3()).multiplyScalar(.5);
 const p=g.attributes.position,n=g.attributes.normal,colors=new Float32Array(p.count*3),v=new THREE.Vector3(),r=new THREE.Vector3();
 for(let i=0;i<p.count;i++){
  v.fromBufferAttribute(p,i);r.subVectors(v,centre).divide(half);const outer=Math.min(1,r.length());r.normalize();
  // Canopy normals: lobes shade as one crown instead of separate balls.
  const normal=new THREE.Vector3().fromBufferAttribute(n,i).lerp(r,.55).normalize();n.setXYZ(i,normal.x,normal.y,normal.z);
  const height=(v.y-box.min.y)/(2*half.y),shade=(.5+.5*Math.min(1,height*.8+.25))*(.62+.38*outer);
  colors.set([shade,shade,shade],i*3);
 }
 g.setAttribute('color',new THREE.BufferAttribute(colors,3));return g;
}
function ring(count,radius,y,size,rand,flat=1){return Array.from({length:count},(_,i)=>{const a=i/count*Math.PI*2+rand()*.6,s=size*(.85+rand()*.3);return [Math.cos(a)*radius,y+rand()*.8,Math.sin(a)*radius,s,s*.88*flat,s];});}

const LEAF_NOISE=/* glsl */`
varying vec3 vLeaf;
float leafHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float leafNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
 return mix(mix(leafHash(i), leafHash(i + vec2(1., 0.)), f.x), mix(leafHash(i + vec2(0., 1.)), leafHash(i + vec2(1., 1.)), f.x), f.y); }`;
function foliageMaterial(){
 const material=new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.95,metalness:0});
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vLeaf;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\n#ifdef USE_INSTANCING\nvLeaf = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;\n#else\nvLeaf = (modelMatrix * vec4(transformed, 1.)).xyz;\n#endif');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>\n${LEAF_NOISE}`)
   .replace('#include <color_fragment>',`#include <color_fragment>
   vec2 leafUv = vLeaf.xz * 1.6 + vLeaf.y * .9; float leafFar = smoothstep(.45, 1.3, length(fwidth(leafUv)));
   float leaf = leafNoise(leafUv) * .6 + leafNoise(vLeaf.zy * 2.7 - vLeaf.x) * .4;
   diffuseColor.rgb *= mix(.72 + .5 * leaf, .97, leafFar);`);
 };
 material.customProgramCacheKey=()=>'site-foliage-v1';
 return material;
}

const SPECIES={
 broadleaf:{trunk:4,lean:0,bark:[.36,.32,.27],hsl:[[.21,.06],[.3,.14],[.27,.08]]},
 pine:{trunk:6.4,lean:.15,bark:[.47,.31,.23],hsl:[[.29,.05],[.22,.1],[.19,.05]]},
 columnar:{trunk:3,lean:0,bark:[.38,.3,.24],hsl:[[.19,.06],[.34,.12],[.26,.07]]},
};
function speciesGeometry(name,rand){
 if(name==='pine')return crown([[1,6.6,.3,2.5,.95,2.1,1],[-.2,5.3,-.6,1.8,.8,1.5],[1.9,5.6,1,1.4,.7,1.3],[.7,7.5,.1,1.5,.65,1.3],[-.6,6.2,.9,1.3,.6,1.2]]);
 if(name==='columnar')return crown([[0,4.6,0,1.45,2.6,1.45,1],[0,6.9,0,1.15,2.2,1.15,1],[0,8.8,0,.7,1.3,.7]]);
 return crown([[0,6,0,2.5,2.2,2.5,1],...ring(5,1.7,5.2,1.8,rand),[.3,7.4,-.2,1.7,1.4,1.7,1]]);
}
// Far crowns (12/7): the same envelope from 40 to 80 triangles instead of 160 to 260. Past FAR_FROM metres a
// crown is under about 30 pixels tall and the leaf noise has already faded, so only the outline is left.
const FAR_FROM=170,LOD_STEP=15;
function farGeometry(name){
 if(name==='pine')return crown([[1,6.6,.3,2.6,1,2.2],[-.2,5.3,-.6,1.9,.85,1.6],[1.9,5.6,1,1.5,.75,1.4]]);
 if(name==='columnar')return crown([[0,5.1,0,1.5,3.1,1.5],[0,7.9,0,1.1,2.3,1.1]]);
 return crown([[0,6,0,2.9,2.4,2.9],[1.5,5.4,.7,1.9,1.5,1.9],[-1.3,6.6,-.8,1.8,1.4,1.8],[-.2,5.2,1.6,1.6,1.3,1.6]]);
}

// positions: [x, z, size, zone] with zone 'site' (inside the complex) or 'park'. Size 2.3 to 5.2.
// lod.update(cameraPosition) moves each crown to its near or far mesh; it runs before a frame is culled
// (complex-context calls it from scene.onBeforeRender) and only when the camera has moved LOD_STEP metres.
export function plantTrees(group,positions,seed=20261207){
 const rand=random(seed),trees={broadleaf:[],pine:[],columnar:[]};
 for(const [x,z,size,zone] of positions){const r=rand(),name=zone==='site'?(r<.42?'pine':r<.85?'broadleaf':'columnar'):(r<.22?'pine':r<.85?'broadleaf':'columnar');trees[name].push([x,z,size/3]);}
 const foliage=foliageMaterial(),dummy=new THREE.Object3D(),color=new THREE.Color(),meshes=[],sets=[];
 const total=positions.length,trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.13,.22,1,6,1,true).translate(0,.5,0),new THREE.MeshStandardMaterial({color:0xffffff,roughness:1}),total);
 let t=0;
 for(const [name,list] of Object.entries(trees)){
  if(!list.length)continue;const spec=SPECIES[name];
  const crowns=new THREE.InstancedMesh(speciesGeometry(name,rand),foliage,list.length);crowns.name=`Decorative trees not surveyed / ${name}`;
  const far=new THREE.InstancedMesh(farGeometry(name),foliage,list.length);far.name=`Decorative trees not surveyed / ${name} far`;
  const items=[];
  list.forEach(([x,z,s],i)=>{
   const yaw=rand()*Math.PI*2,sx=s*(.9+rand()*.2),sy=s*(.85+rand()*.3);
   dummy.position.set(x,0,z);dummy.rotation.set(0,yaw,0);dummy.scale.set(sx,sy,sx*(.9+rand()*.2));dummy.updateMatrix();crowns.setMatrixAt(i,dummy.matrix);far.setMatrixAt(i,dummy.matrix);
   const [[h,dh],[sat,ds],[l,dl]]=spec.hsl;color.setHSL(h+rand()*dh,sat+rand()*ds,l+rand()*dl,THREE.SRGBColorSpace);crowns.setColorAt(i,color);far.setColorAt(i,color);
   items.push({x,y:6*sy,z,matrix:dummy.matrix.clone(),color:color.clone()});
   // Trunk: tilted first, then turned with the crown, so a pine leans under its pads.
   dummy.rotation.set(0,yaw,-spec.lean);dummy.scale.set(s,spec.trunk*sy,s);dummy.updateMatrix();trunks.setMatrixAt(t,dummy.matrix);
   color.setRGB(...spec.bark.map(c=>c*(.85+rand()*.3)),THREE.SRGBColorSpace);trunks.setColorAt(t++,color);
  });
  // Bounds cover every tree of the species, so either mesh stays correctly culled whatever it holds.
  for(const mesh of [crowns,far]){mesh.castShadow=mesh.receiveShadow=true;mesh.computeBoundingSphere();group.add(mesh);meshes.push(mesh);}
  far.count=0;sets.push({near:crowns,far,items,triangles:[crowns,far].map(mesh=>mesh.geometry.index.count/3)});
 }
 trunks.count=t;trunks.name='Tree trunks';trunks.castShadow=false;trunks.receiveShadow=true;trunks.computeBoundingSphere();group.add(trunks);meshes.push(trunks);
 const last=new THREE.Vector3(Infinity,0,0),local=new THREE.Vector3(),detail={near:t,far:0,triangles:sets.reduce((n,set)=>n+set.items.length*set.triangles[0],0)};
 function update(cameraPosition){
  local.copy(cameraPosition);group.worldToLocal(local);if(local.distanceToSquared(last)<LOD_STEP*LOD_STEP)return false;last.copy(local);
  detail.near=detail.far=detail.triangles=0;
  for(const {near,far,items,triangles} of sets){let n=0,f=0;
   for(const item of items){const close=(item.x-local.x)**2+(item.y-local.y)**2+(item.z-local.z)**2<FAR_FROM*FAR_FROM,mesh=close?near:far,i=close?n++:f++;mesh.setMatrixAt(i,item.matrix);mesh.setColorAt(i,item.color);}
   near.count=n;far.count=f;for(const mesh of [near,far]){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
   detail.near+=n;detail.far+=f;detail.triangles+=n*triangles[0]+f*triangles[1];}
  return true;
 }
 return {count:t,species:Object.fromEntries(Object.entries(trees).map(([name,list])=>[name,list.length])),meshes,lod:{update,get state(){return {...detail,farFrom:FAR_FROM};}}};
}
