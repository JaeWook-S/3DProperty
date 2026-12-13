import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {plantTrees} from './site-trees.js';
import {facadeMaterial,NEIGHBOUR_PALETTE,FACADE_KIND,appendPrism,facadeBuffer,bufferGeometry,contactShadeGeometry,contactShadeMaterial,edgeKind,flushCuts,signedArea} from './site-facade.js';
// Ground layers, bottom to top, 4 cm apart (12/7). The tour camera's near plane grows with distance, so 4 cm
// stays depth-separable across the whole view; 1 cm layers fought in the site view. complex-context.js keeps
// the base plane at -.2 and the bare parcel at -.15.
const GROUND_Y={lawn:-.11,grounds:-.07,curb:-.03,water:.01,walk:.05,road:.09,marking:.03};

export const surroundingsSourceUrl = new URL('../../assets/location/acro-river-park/surroundings-context.json', import.meta.url).href;
const MAX_TREES = 1350;
function random(seed=8731){return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};}
function inside([x,z],poly){let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;}
function bounds(poly){return {minX:Math.min(...poly.map(p=>p[0])),maxX:Math.max(...poly.map(p=>p[0])),minZ:Math.min(...poly.map(p=>p[1])),maxZ:Math.max(...poly.map(p=>p[1]))};}
function path(poly){const p=new THREE.Shape();poly.forEach(([x,z],i)=>i?p.lineTo(x,-z):p.moveTo(x,-z));p.closePath();return p;}
function shapeGeometry(poly,holes=[]){const shape=path(poly);shape.holes=holes.map(path);const g=new THREE.ShapeGeometry(shape);g.rotateX(-Math.PI/2);return g;}
function worldUV(g,metres){const p=g.attributes.position,uv=g.attributes.uv;for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/metres,p.getZ(i)/metres);return g;}
function grainMap(base,seed){const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const c=canvas.getContext('2d'),r=random(seed);c.fillStyle=base;c.fillRect(0,0,256,256);for(let i=0;i<9000;i++){const shade=r()>.5?'255,255,226':'34,45,27';c.fillStyle=`rgba(${shade},${.03+r()*.11})`;c.fillRect(r()*256,r()*256,1+r()*3,1+r()*3);}const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=2;return t;}
function waterNormal(){const size=128,data=new Uint8Array(size*size*4);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const a=x/size*Math.PI*2,b=y/size*Math.PI*2;const nx=.18*Math.cos(a*6+b*2)+.08*Math.cos(a*13-b*3),ny=.12*Math.cos(a*3+b*7);const n=new THREE.Vector3(nx,ny,1).normalize(),i=(y*size+x)*4;data[i]=(n.x*.5+.5)*255;data[i+1]=(n.y*.5+.5)*255;data[i+2]=(n.z*.5+.5)*255;data[i+3]=255;}const t=new THREE.DataTexture(data,size,size);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;}
function merge(group,name,geometries,material,shadows=false){if(!geometries.length)return null;const plain=geometries.map(g=>g.index?g.toNonIndexed():g);const g=mergeGeometries(plain);geometries.forEach(g=>g.dispose());plain.forEach(g=>g.dispose());if(!g)throw Error(`Surroundings merge failed: ${name}`);const mesh=new THREE.Mesh(g,material);mesh.name=name;mesh.receiveShadow=true;mesh.castShadow=shadows;group.add(mesh);return mesh;}
function strip(a,b,width,y){const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);const g=new THREE.PlaneGeometry(len+.2,width);g.rotateX(-Math.PI/2);g.rotateY(-Math.atan2(dz,dx));g.translate((a[0]+b[0])/2,y,(a[1]+b[1])/2);return worldUV(g,5);}
// Paving with planting beds: the ground between buildings inside a complex (12/7).
function groundsMap(seed){const size=512,canvas=document.createElement('canvas');canvas.width=canvas.height=size;const c=canvas.getContext('2d'),r=random(seed);
 c.fillStyle='#b9b4a6';c.fillRect(0,0,size,size);c.strokeStyle='rgba(80,76,66,.12)';c.lineWidth=1;
 for(let i=0;i<size;i+=8){c.beginPath();c.moveTo(i,0);c.lineTo(i,size);c.moveTo(0,i);c.lineTo(size,i);c.stroke();}
 for(let k=0;k<26;k++){const x=r()*size,y=r()*size,rad=18+r()*58;c.fillStyle='#667a4b';for(let j=0;j<7;j++){c.beginPath();c.ellipse(x+(r()-.5)*rad,y+(r()-.5)*rad,rad*(.45+r()*.4),rad*(.35+r()*.4),r()*3,0,Math.PI*2);c.fill();}
  for(let j=0;j<60;j++){c.fillStyle=`rgba(${r()>.5?'64,84,46':'120,140,86'},${.25+r()*.4})`;c.beginPath();c.arc(x+(r()-.5)*rad*1.4,y+(r()-.5)*rad*1.4,1.5+r()*4,0,Math.PI*2);c.fill();}}
 for(let i=0;i<5000;i++){c.fillStyle=`rgba(${r()>.5?'255,250,235':'40,40,30'},${.03+r()*.07})`;c.fillRect(r()*size,r()*size,1+r()*2,1+r()*2);}
 const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;return t;}
// Neighbour types by height and footprint, with sRGB wall and roof colours seen in Seoul streets.
const NEIGHBOUR_TYPES={
 apartment:{storey:2.9,walls:[[.93,.92,.89],[.92,.88,.8],[.85,.86,.86],[.88,.83,.74],[.95,.95,.93]],roofs:[[.6,.62,.6],[.5,.52,.52],[.38,.5,.41]]},
 mid:{storey:3,walls:[[.88,.86,.82],[.8,.78,.74],[.9,.84,.74],[.74,.74,.74]],roofs:[[.58,.6,.6],[.36,.49,.4]]},
 villa:{storey:2.8,walls:[[.62,.4,.32],[.7,.52,.4],[.78,.68,.55],[.66,.63,.6],[.9,.88,.84]],roofs:[[.36,.5,.4],[.33,.46,.37],[.58,.6,.6],[.55,.36,.29]]},
 commercial:{storey:4,walls:[[.76,.75,.73],[.52,.55,.58],[.82,.79,.72],[.88,.88,.86]],roofs:[[.58,.6,.6],[.48,.5,.5]]},
};
const linear=rgb=>{const c=new THREE.Color().setRGB(...rgb,THREE.SRGBColorSpace);return [c.r,c.g,c.b];};
function neighbourType(h,area){return h>=27?'apartment':h>=9&&area>=900?'commercial':h<=14?'villa':'mid';}
function distanceToSegment(x,z,a,b){const dx=b[0]-a[0],dz=b[1]-a[1];const t=THREE.MathUtils.clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1);return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);}

// preloaded: a regional complex's surroundings object (12/6); Acro still fetches its file.
export function createSiteSurroundings(parent,site,invalidate=()=>{},preloaded=null) {
 const group=new THREE.Group();group.name='Mapped neighbourhood OSM / decorative surfaces';parent.add(group);
 let planted=null;
 const status={state:'loading',source:preloaded?`regional:${site.slug}`:surroundingsSourceUrl,treePositionsSurveyed:false,continuousAnimation:false,counts:{}};
 const ready=(preloaded?Promise.resolve(preloaded):fetch(surroundingsSourceUrl).then(r=>{if(!r.ok)throw Error(`Surroundings HTTP ${r.status}`);return r.json();})).then(data=>{
  const grass=new THREE.MeshStandardMaterial({color:0xaab98f,map:grainMap('#6e8452',9),roughness:1});
  const grounds=new THREE.MeshStandardMaterial({map:groundsMap(41),roughness:.95});
  const asphalt=new THREE.MeshStandardMaterial({color:0xa2a5a3,map:grainMap('#636a6b',24),roughness:.94});
  const pavement=new THREE.MeshStandardMaterial({color:0xa6a499,roughness:.92});
  const pathMat=new THREE.MeshStandardMaterial({color:0xc6bca6,map:grainMap('#c7c2b1',83),roughness:1});
  const water=new THREE.MeshPhysicalMaterial({color:0x597e87,roughness:.21,metalness:.23,clearcoat:.65,clearcoatRoughness:.17,normalMap:waterNormal(),normalScale:new THREE.Vector2(.55,.55),envMapIntensity:1.15});
  const waters=data.water.map(w=>{const g=worldUV(shapeGeometry(w.outer,w.holes),28);g.translate(0,GROUND_Y.water,0);return g;});merge(group,'Han River / mapped water and island holes',waters,water);
  const lawns=data.green.map(p=>{const g=worldUV(shapeGeometry(p.polygon),22);g.translate(0,GROUND_Y.lawn,0);return g;});
  merge(group,'Mapped park lawns',lawns,grass);
  const parcel=worldUV(shapeGeometry(site.site_boundary_m),70);parcel.translate(0,GROUND_Y.grounds,0);merge(group,'Site parcel paving and planting beds illustrative',[parcel],grounds);
  const roads=[],walks=[],curbs=[],lanes=[],piers=[];
  for(const r of data.roads){const walk=['footway','path','cycleway','pedestrian'].includes(r.kind),y=(r.bridge?6:0)+(walk?GROUND_Y.walk:GROUND_Y.road);
   for(const [a,b] of r.segments){(walk?walks:roads).push(strip(a,b,r.width_m,y));
    if(!walk&&!r.bridge)curbs.push(strip(a,b,r.width_m+1.5,GROUND_Y.curb));
    if(!walk&&r.width_m>=10){const len=Math.hypot(b[0]-a[0],b[1]-a[1]);for(let t=3;t<len-3;t+=14){const end=Math.min(t+4,len-2);lanes.push(strip([a[0]+(b[0]-a[0])*t/len,a[1]+(b[1]-a[1])*t/len],[a[0]+(b[0]-a[0])*end/len,a[1]+(b[1]-a[1])*end/len],.14,y+GROUND_Y.marking));}}
    if(r.bridge&&Math.hypot(b[0]-a[0],b[1]-a[1])>25){const g=new THREE.BoxGeometry(Math.max(1,r.width_m*.12),6,1.2);g.translate((a[0]+b[0])/2,3,(a[1]+b[1])/2);piers.push(g);}
   }
  }
  merge(group,'Road shoulders',curbs,pavement);merge(group,'Mapped roads',roads,asphalt);merge(group,'Mapped walking and cycling paths',walks,pathMat);merge(group,'Indicative road markings',lanes,new THREE.MeshStandardMaterial({color:0xe6dbc0,roughness:.9}));merge(group,'Indicative bridge supports',piers,pavement);
  // Mapped neighbours: one mesh, each building with its own type, wall and roof colour (illustrative facades).
  const neighbours=facadeBuffer(),pick=(list,r)=>linear(list[Math.floor(r*list.length)%list.length]),K=FACADE_KIND;const shade=random(7741);
  const cuts=flushCuts(data.buildings.map(b=>({points:b.polygon,height:b.height_m})));
  data.buildings.forEach((b,i)=>{const h=b.height_m,type=neighbourType(h,Math.abs(signedArea(b.polygon))/2),spec=NEIGHBOUR_TYPES[type],tint=pick(spec.walls,shade()),render=tint[0]>.7&&tint[2]>.6;
   const kindFor=(nx,nz,length)=>type==='apartment'?edgeKind(nx,nz,length,'balcony'):length<3?K.plain:type==='commercial'?K.ribbon:type==='villa'&&!render?K.brick:K.punched;
   appendPrism(neighbours,b.polygon,{height:h,storey:spec.storey,seed:i%97,tint,roofTint:pick(spec.roofs,shade()),kindFor,cuts:cuts[i]});});
  if(neighbours.position.length){const mesh=new THREE.Mesh(bufferGeometry(neighbours),facadeMaterial(NEIGHBOUR_PALETTE));mesh.name='Neighbour buildings approximate heights / illustrative facades';mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);}
  const occupied=[...data.buildings.map(b=>b.polygon),...site.buildings.flatMap(b=>b.parts.map(p=>p.footprint_m))].map(p=>({polygon:p,...bounds(p)}));
  const land=[{polygon:site.site_boundary_m,kind:'site'},...data.green.filter(p=>p.kind!=='pitch')];const positions=[],used=new Set(),rand=random(20261025);
  const waterAt=(x,z)=>data.water.some(w=>inside([x,z],w.outer)&&!w.holes.some(h=>inside([x,z],h)));
  const roadSegments=data.roads.filter(r=>!r.bridge).flatMap(r=>r.segments.map(([a,b])=>({a,b,width:r.width_m/2+2,minX:Math.min(a[0],b[0])-r.width_m/2-2,maxX:Math.max(a[0],b[0])+r.width_m/2+2,minZ:Math.min(a[1],b[1])-r.width_m/2-2,maxZ:Math.max(a[1],b[1])+r.width_m/2+2})));
  for(const zone of land){const b=bounds(zone.polygon),step=zone.kind==='site'?13:19;
   for(let x0=b.minX+step/2;x0<b.maxX;x0+=step)for(let z0=b.minZ+step/2;z0<b.maxZ;z0+=step){
    const x=x0+(rand()-.5)*step*.65,z=z0+(rand()-.5)*step*.65,key=`${Math.floor(x/9)},${Math.floor(z/9)}`;
    if(positions.length>=MAX_TREES||used.has(key)||!inside([x,z],zone.polygon)||waterAt(x,z))continue;
    if(occupied.some(b=>x>b.minX-3&&x<b.maxX+3&&z>b.minZ-3&&z<b.maxZ+3))continue;
    if(roadSegments.some(r=>x>r.minX&&x<r.maxX&&z>r.minZ&&z<r.maxZ&&distanceToSegment(x,z,r.a,r.b)<r.width))continue;
    used.add(key);positions.push([x,z,zone.kind==='site'?2.3+rand()*1.5:2.8+rand()*2.4,zone.kind==='site'?'site':'park']);
   }
  }
  planted=plantTrees(group,positions);
  // Contact shade (12/7): around neighbours within 500 m of the site (farther ones are under a pixel) and a
  // soft disc under each tree crown. One mesh, no per-frame cost.
  {const sb=bounds(site.site_boundary_m),cx=(sb.minX+sb.maxX)/2,cz=(sb.minZ+sb.maxZ)/2;
   const items=[...data.buildings.filter(b=>Math.hypot(b.polygon[0][0]-cx,b.polygon[0][1]-cz)<500).map(b=>({points:b.polygon,width:THREE.MathUtils.clamp(b.height_m*.07,1.2,5),alpha:.26})),
    ...positions.map(([x,z,size])=>({disc:[x,z,size*.8],alpha:.3}))];
   if(items.length){const shade=new THREE.Mesh(contactShadeGeometry(items),contactShadeMaterial());shade.name='Contact shade around neighbours and under trees / ambient occlusion illustrative';shade.renderOrder=-1;group.add(shade);}}
  status.state='ready';status.counts={water:data.water.length,green:data.green.length,buildings:data.buildings.length,roads:data.roads.length,trees:planted.count,drawObjects:group.children.length};status.treeSpecies=planted.species;status.geometryTriangles=group.children.reduce((n,o)=>n+((o.geometry?.index?.count||o.geometry?.attributes.position?.count||0)/3)*(o.isInstancedMesh?o.count:1),0);status.waterHoleCount=data.water.reduce((n,w)=>n+w.holes.length,0);status.treeBoundsChecked=true;
  parent.userData.surroundingsShadowsDirty=true;invalidate();return status;
 }).catch(error=>{status.state='fallback';status.error=error.message;invalidate();return status;});
 // Near or far tree crowns for this camera (12/7); false when nothing changed.
 return {group,ready,updateDetail:position=>planted?.lod.update(position)??false,inspect:()=>({...status,treeDetail:planted?.lod.state??null})};
}
