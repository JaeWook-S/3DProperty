"""Repair under-resolved wall-layer irradiance in an existing atlas (CPU).

The 2K atlas allocates only 1–2 texels to several 5–8cm upper wall layers.
Extend reliable irradiance from the SAME signed wall plane into those layers.
No geometry/UV/material changes, no new bake, and no cross-room/opposite-face
sampling. Keep original 4096-sample/raw and clean-v2 files for reproducibility.
"""
import argparse,json,hashlib
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt
ROOT=Path(__file__).resolve().parents[2]
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def raster(t,w,h,expanded=False):
 uv=np.asarray(t['uv'])*[w,-h]+[0,h];lo=np.maximum(0,np.floor(uv.min(0)).astype(int)-(2 if expanded else 0));hi=np.minimum([w,h],np.ceil(uv.max(0)).astype(int)+(2 if expanded else 0))
 if np.any(hi<=lo):return None
 yy,xx=np.mgrid[lo[1]:hi[1],lo[0]:hi[0]];p,q,r=uv;u=q-p;v=r-p;det=np.cross(u,v)
 if abs(det)<1e-8:return None
 dx=xx+.5-p[0];dy=yy+.5-p[1];b=(dx*v[1]-dy*v[0])/det;c=(u[0]*dy-u[1]*dx)/det;mask=(b>=-1e-6)&(c>=-1e-6)&(b+c<=1+1e-6)
 if expanded:
  grid=np.stack([xx+.5,yy+.5],-1);candidates=[];weights=[]
  for i,j in [(0,1),(1,2),(2,0)]:
   edge=uv[j]-uv[i];alpha=np.clip(((grid-uv[i])*edge).sum(-1)/max(np.dot(edge,edge),1e-12),0,1);point=uv[i]+alpha[:,:,None]*edge
   candidates.append(((grid-point)**2).sum(-1));weight=np.zeros((*alpha.shape,3));weight[:,:,i]=1-alpha;weight[:,:,j]=alpha;weights.append(weight)
  nearest=np.argmin(candidates,axis=0);best=np.take_along_axis(np.stack(candidates),nearest[None],axis=0)[0]
  bary=np.stack([1-b-c,b,c],-1);edgeBary=np.take_along_axis(np.stack(weights),nearest[None,:,:,None],axis=0)[0]
  bary=np.where(mask[:,:,None],bary,edgeBary);mask=mask|(best<=4);b=bary[:,:,1];c=bary[:,:,2]
 ps=np.asarray(t['p']);world=ps[0]+b[mask,None]*(ps[1]-ps[0])+c[mask,None]*(ps[2]-ps[0])
 return yy[mask],xx[mask],world

def repair(model,out,report):
 folder=ROOT/'assets/lighting/indirect-v1'/model;src=folder/'indirect-clean-v2-rgbm.png';side=ROOT/'runtime/web-quality/2026-11-09-lightmaps/bakes'/model/'uv1-sidecar.json'
 entry=json.loads((folder.parent/'manifest.json').read_text())['models'][model];data=json.loads(side.read_text());rgba=np.asarray(Image.open(src).convert('RGBA'));h,w=rgba.shape[:2];linear=rgba[:,:,:3].astype(float)/255*(rgba[:,:,3,None]/255)*entry['range'];result=linear.copy();owner=np.zeros((h,w),np.int32);planes={};targets=[];planeIds={}
 for m in data['models']:
  for t in m['triangles']:
   r=raster(t,w,h)
   if r is None:continue
   y,x,p=r;owner[y,x]=1
   n=np.array(t['n']);axis=np.argmax(np.abs(n));ps=np.array(t['p']);height=np.ptp(ps[:,1])
   if m['component']!='wall' or axis==1 or abs(n[axis])<.99999:continue
   # Different planes (including two sides of a partition) never share samples.
   key=(int(axis),int(np.sign(n[axis])),round(float(ps[:,axis].mean()),4));along=2 if axis==0 else 0
   planeIds.setdefault(key,len(planeIds)+2);owner[y,x]=planeIds[key]
   if height>.5:
    good=(p[:,1]>=1.6)&(p[:,1]<=2.16)
    if good.any():planes.setdefault(key,[]).append((p[good][:,[along,1]],linear[y[good],x[good]]))
   if ps[:,1].max()>2.2:targets.append((key,along,t))
 trees={k:(cKDTree(np.concatenate([v[0]for v in a])),np.concatenate([v[1]for v in a]))for k,a in planes.items()};changed=np.zeros((h,w),bool);stats=[]
 for key,along,t in targets:
  expanded=raster(t,w,h,True)
  if expanded is None:continue
  y,x,p=expanded
  if key not in trees:continue
  tree,colors=trees[key];sample=p[:,[along,1]].copy();sample[:,1]=np.minimum(sample[:,1],2.12)
  dist,idx=tree.query(sample,k=min(4,len(colors)));dist=np.atleast_2d(dist)if dist.ndim==1 else dist;idx=np.atleast_2d(idx)if idx.ndim==1 else idx
  if len(p)!=len(dist):dist=dist.T;idx=idx.T
  good=(p[:,1]>=2.16)&(dist[:,0]<.35)&((owner[y,x]==0)|(owner[y,x]==planeIds[key]))
  if not good.any():continue
  weight=1/np.maximum(dist,.025)**2;light=(colors[idx]*weight[:,:,None]).sum(1)/weight.sum(1)[:,None]
  blend=np.clip((p[:,1]-2.16)/.08,0,1)[:,None]
  new=linear[y,x]*(1-blend)+light*blend
  result[y[good],x[good]]=new[good];changed[y[good],x[good]]=True
  stats.append({'plane':list(key),'pixels':int(good.sum())})
 # Extend changed wall texels only into empty atlas padding; never another face.
 distance,index=distance_transform_edt(~changed,return_indices=True);pad=(owner==0)&(distance<=6);result[pad]=result[index[0][pad],index[1][pad]]
 alpha=np.clip(np.ceil(np.max(result,axis=2)/entry['range']*255)/255,1/255,1);rgb=np.clip(result/(entry['range']*alpha[:,:,None]),0,1);encoded=np.uint8(np.rint(np.concatenate([rgb,alpha[:,:,None]],axis=2)*255));encoded[~(changed|pad)]=rgba[~(changed|pad)]
 Image.fromarray(encoded,'RGBA').save(out)
 d={'model':model,'source':str(src.relative_to(ROOT)),'sourceSha256':sha(src),'sidecarSha256':sha(side),'outputSha256':sha(out),'wallTexels':int(changed.sum()),'paddingTexels':int(pad.sum()),'otherTexelsByteIdentical':bool(np.array_equal(encoded[~(changed|pad)],rgba[~(changed|pad)])),'geometryUvChanged':False,'newBake':False,'sourceSamples':4096,'method':'same-signed-plane upper thin-chart irradiance extension from y1.6–2.16m; blend 2.16–2.24m; max along-plane distance0.35m; 2px triangle coverage including subpixel charts','planes':len(set(tuple(s['plane'])for s in stats))}
 Path(report).write_text(json.dumps(d,indent=2));print(json.dumps(d))
if __name__=='__main__':
 a=argparse.ArgumentParser();a.add_argument('--id',required=True);a.add_argument('--out',required=True);a.add_argument('--report',required=True);v=a.parse_args();repair(v.id,v.out,v.report)
