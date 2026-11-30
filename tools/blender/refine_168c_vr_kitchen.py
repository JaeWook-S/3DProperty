"""Photo-guided 168C expanded appliance correction. CPU, source scale unchanged.
Placement is a visual interpretation of pano_0022; cabinet dimensions are design
assumptions, not surveyed. Keep original buffers/architecture and old release.
"""
import copy,json,math,struct,hashlib
from pathlib import Path
import bpy
from mathutils import Matrix,Vector
from detail_168c_kitchen_pbr import read_glb
ROOT=Path(__file__).resolve().parents[2];SRC=ROOT/'assets/models/acro-river-park/168c/archisketch-metric-v1/expanded';OUT=SRC.parent.parent/'archisketch-vr-kitchen-v2/expanded';RUN=ROOT/'runtime/web-quality/2026-11-18-168c-details';OUT.mkdir(parents=True,exist_ok=True)
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write_glb(p,g,data):
 js=json.dumps(g,ensure_ascii=False,separators=(',',':')).encode();js+=b' '*(-len(js)%4);p.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(js)+len(data))+struct.pack('<II',len(js),0x4e4f534a)+js+struct.pack('<II',len(data),0x004e4942)+data)
def append_geometry(parent,addon,output):
 g,data=read_glb(parent);a,extra=read_glb(addon);old=copy.deepcopy(g);assert not a.get('images') and not a.get('textures')
 offsets={k:len(g[k])for k in ['bufferViews','accessors','meshes','nodes']};bo=len(data);assert bo%4==0
 materials={i:next(j for j,m in enumerate(g['materials'])if m['name']==v['name'])for i,v in enumerate(a['materials'])}
 for v in a['bufferViews']:v['byteOffset']=v.get('byteOffset',0)+bo
 for v in a['accessors']:v['bufferView']+=offsets['bufferViews']
 for m in a['meshes']:
  for v in m['primitives']:
   v['attributes']={k:i+offsets['accessors']for k,i in v['attributes'].items()};v['indices']+=offsets['accessors'];v['material']=materials[v['material']]
 for n in a['nodes']:
  if 'mesh'in n:n['mesh']+=offsets['meshes']
  if 'children'in n:n['children']=[i+offsets['nodes']for i in n['children']]
 for k in offsets:g[k].extend(a[k])
 g['scenes'][g.get('scene',0)]['nodes'].extend(i+offsets['nodes']for i in a['scenes'][a.get('scene',0)]['nodes']);g['buffers'][0]['byteLength']=len(data)+len(extra)
 write_glb(output,g,data+extra)
 return {'added_nodes':len(a['nodes']),'added_meshes':len(a['meshes']),'original_binary_bytes_preserved':len(data)}

source={p.name:sha(p)for p in [SRC/'acro168c-expanded.blend',SRC/'acro168c-expanded.glb',SRC/'model-info.json']}
bpy.ops.wm.open_mainfile(filepath=str(SRC/'acro168c-expanded.blend'),use_scripts=False);scene=bpy.context.scene;old={o.name:o.matrix_world.copy()for o in scene.objects if o.type=='MESH'}
fridge=Matrix.Translation(Vector((14.15,-9.515,0)))@Matrix.Rotation(math.pi/2,4,'Z')@Matrix.Translation(Vector((-13.625,9.2,0)))
island=Matrix.Translation(Vector((0,.55,0)));moved=[]
for o in scene.objects:
 if o.type!='MESH':continue
 if o.get('fixture_id')=='Refrigerator housing':o.matrix_world=fridge@o.matrix_world;moved.append(o.name)
 elif o.get('fixture_id')=='Living kitchen island':o.matrix_world=island@o.matrix_world;moved.append(o.name)
bpy.context.view_layer.update();made=[];col=bpy.data.collections.new('VR fridge wall cabinetry');scene.collection.children.link(col)
def box(name,x,z,w,d,b,h,mat,fixture='Refrigerator wall cabinetry',decor=False):
 bpy.ops.mesh.primitive_cube_add(size=1,location=(x,-z,b+h/2));o=bpy.context.object;o.name='VR kitchen / '+name;o.dimensions=(w,d,h);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 if min(w,d,h)>.006:
  mod=o.modifiers.new('Soft manufactured edge','BEVEL');mod.width=min(.003,min(w,d,h)/5);mod.segments=3;bpy.ops.object.modifier_apply(modifier=mod.name)
 for c in list(o.users_collection):c.objects.unlink(o)
 col.objects.link(o);o.data.materials.append(bpy.data.materials['168C / '+mat]);o['fixture_id']=fixture;o['room_id']='living-kitchen-hall';o['component']='decoration'if decor else'kitchen_fixture';o['collision']=not decor;o['dimension_basis']='VR_pano0022_guided_design_not_surveyed'
 uv=o.data.uv_layers.active or o.data.uv_layers.new(name='MetricUV')
 for f in o.data.polygons:
  axis=max(range(3),key=lambda i:abs(f.normal[i]))
  for j in f.loop_indices:
   p=o.matrix_world@o.data.vertices[o.data.loops[j].vertex_index].co;uv.data[j].uv=(p.x/1.2,-p.y/1.2)if axis==2 else((-p.y/1.2,p.z/1.2)if axis==0 else(p.x/1.2,p.z/1.2))
 made.append(o);return o
# Full-height flanking storage with toe-kick, recessed divisions and upper doors.
for side,x in [('left',13.275),('right',15.025)]:
 box(side+' carcass',x,9.545,.45,.79,.075,2.32,'Charcoal lacquer')
 box(side+' toe recess',x,9.61,.428,.65,0,.075,'Black glass')
 for name,b,h in [('bottom drawer',.09,.40),('middle drawer',.499,.32),('tall front',.828,1.32),('upper front',2.158,.225)]:
  box(side+' '+name,x,9.137,.435,.022,b,h,'Charcoal lacquer')
 for h in [.492,.822]:box(side+' recessed pull',x,9.14,.38,.012,h,.006,'Black glass',decor=True)
box('fridge top bridge',14.15,9.545,1.3,.79,2.225,.17,'Charcoal lacquer')
# A real panel subdivision and vent reads as a built-in stainless appliance.
box('fridge upper stainless fascia',14.15,9.064,1.282,.018,1.945,.18,'brushed nickel',decor=True)
for i in range(6):box('fridge toe vent '+str(i),14.15,9.071,1.24,.012,.035+i*.012,.004,'Black glass',decor=True)
# Recessed inset on right door, no logos or fictional measured product identity.
box('fridge dispenser surround',14.48,9.057,.31,.016,.98,.31,'brushed nickel',decor=True)
box('fridge dispenser inset',14.48,9.046,.265,.006,1.005,.26,'Charcoal lacquer',decor=True)
box('fridge dispenser lip',14.48,9.037,.27,.018,.994,.013,'brushed nickel',decor=True)
bpy.context.view_layer.update()
# Export ONLY appended objects; preserve original GLB indices and packed images.
bpy.ops.object.select_all(action='DESELECT')
for o in made:o.hide_set(False);o.hide_render=False;o.select_set(True)
addon=RUN/'kitchen-cabinet-addon.glb';bpy.ops.export_scene.gltf(filepath=str(addon),export_format='GLB',use_selection=True,export_extras=True,export_yup=True)
out=OUT/'acro168c-expanded.glb';appended=append_geometry(SRC/'acro168c-expanded.glb',addon,out);g,binary=read_glb(out);original,oldbin=read_glb(SRC/'acro168c-expanded.glb')
for n in g['nodes'][:len(original['nodes'])]:
 if n.get('name')not in moved:continue
 if n.get('extras',{}).get('fixture_id')=='Refrigerator housing':
  x,y,z=n.get('translation',[0,0,0]);n['translation']=[14.15+(z-9.2),y,9.515-(x-13.625)];n['rotation']=[0,math.sin(math.pi/4),0,math.cos(math.pi/4)]
 else:n['translation'][2]-=.55
write_glb(out,g,binary)
# Save editable source with original geometry/materials and reviewed transforms.
for o in scene.objects:
 if o.type=='MESH'and o.name not in moved and o not in made:assert all(abs(a-b)<1e-7 for a,b in zip(sum((list(r)for r in o.matrix_world),[]),sum((list(r)for r in old[o.name]),[]))),o.name
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'acro168c-expanded.blend'),compress=True)
info=json.loads((SRC/'model-info.json').read_text());info['revision']='archisketch-vr-kitchen-v2';info['parent_revision']='archisketch-metric-v1'
def fixture(ids,id,title):
 os=[o for o in scene.objects if o.type=='MESH'and o.name in ids];boxes=[]
 for o in os:
  p=[o.matrix_world@Vector(q)for q in o.bound_box];boxes.append([min(v.x for v in p),-max(v.y for v in p),max(v.x for v in p),-min(v.y for v in p),min(v.z for v in p),max(v.z for v in p)])
 return {'id':id,'title':title,'room_id':'living-kitchen-hall','component':'kitchen_fixture','bounds_m':[min(b[0]for b in boxes),min(b[1]for b in boxes),max(b[2]for b in boxes),max(b[3]for b in boxes)],'bottom_m':min(b[4]for b in boxes),'top_m':max(b[5]for b in boxes),'footprints_m':[b[:4]for b in boxes],'collision_footprints_m':[b[:4]for b,o in zip(boxes,os)if o.get('collision',True)and b[4]<1.72 and b[5]>.12],'mesh_names':[o.name for o in os],'movable':False,'dimension_basis':'VR_pano0022_guided_design_not_surveyed'}
for i,f in enumerate(info['fixtures']):
 if f['id'] in ['Refrigerator housing','Living kitchen island']:info['fixtures'][i]=fixture(f['mesh_names'],f['id'],f['title'])
info['fixtures'].append(fixture([o.name for o in made],'Refrigerator wall cabinetry','냉장고 벽면 수납장'))
info['glb_sha256']=sha(out);info['blend_sha256']=sha(OUT/'acro168c-expanded.blend');info['vr_kitchen_revision']={'reference':'pano_0022_cube6x1.jpg face5','fridge_front_glTF':[0,0,-1],'fridge_back_wall_z_m':9.972,'fridge_back_clearance_m':.032,'island_translation_xz_m':[0,-.55],'island_to_front_min_z_m':1.02,'cabinet_dimensions_measured':False,'structure_openings_room_coordinates_unchanged':True,'lighting_binding_compatibility':'134 original architecture primitives retain node/mesh/accessor/BIN identity; moved fixtures are not baked receivers; old indirect occlusion is an approximation'}
(OUT/'model-info.json').write_text(json.dumps(info,ensure_ascii=False,indent=2)+'\n')
new,newbin=read_glb(out);assert newbin[:len(oldbin)]==oldbin
for k in ['meshes','accessors','bufferViews']:assert new[k][:len(original[k])]==original[k]
for k in ['materials','images','textures','samplers']:assert new[k]==original[k]
for i,n in enumerate(original['nodes']):
 if n.get('name')not in moved:assert new['nodes'][i]==n
report={'passed':True,'source':source,'original_sources_unchanged':all(sha(SRC/k)==v for k,v in source.items()),'added':appended,'moved_meshes':moved,'source_binary_prefix_unchanged':True,'original_materials_images_unchanged':True,'structure_rooms_openings_unchanged':all(info[k]==json.loads((SRC/'model-info.json').read_text())[k]for k in ['rooms','openings','bounds_m']),'glb_sha256':info['glb_sha256'],'blend_sha256':info['blend_sha256'],'metadata_sha256':sha(OUT/'model-info.json'),'output':str(OUT)}
(RUN/'kitchen-model-verification.json').write_text(json.dumps(report,indent=2));print(json.dumps(report),flush=True)
