import bpy, os,sys,math
from mathutils import Vector,Matrix
from math import sin,cos,pi
os.makedirs('generated',exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath('../design/models/Sienna-raw.glb'))
o=next(o for o in bpy.context.scene.objects if o.type=='MESH')
o.data.transform(o.matrix_world);o.matrix_world=Matrix.Identity(4)
bpy.context.view_layer.update()
import bmesh
bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.000015);print('nonmanifold',sum(not a.is_manifold for a in bm.edges));bm.to_mesh(o.data);bm.free();o.data.update();bpy.context.view_layer.update()
o.name="Sienna | Honey tortoise"
mat=o.data.materials[0]
mat.name='Honey tortoise'
def glossy(m):
 bs=m.node_tree.nodes.get('Principled BSDF')
 bs.inputs['Roughness'].default_value=.237
 bs.inputs['Metallic'].default_value=.034
 bs.inputs['Coat Weight'].default_value=.42
 bs.inputs['Coat Roughness'].default_value=.16
 return bs
glossy(mat)
edge=bpy.data.materials.new('Polished acetate edge')
edge.use_nodes=True
glossy(edge).inputs['Base Color'].default_value=(.079,.024,.009,1)
o.data.materials.append(edge)
def thickness(x,z):
 hit,p,_,_=o.ray_cast(Vector((x,-.8,z)),Vector((0,1,0)))
 h2,p2,_,_=o.ray_cast(Vector((x,-.30,z)),Vector((0,-1,0)))
 return p2.y-p.y if hit and h2 else 0
n=180
def opening(s):
 angles=[2*pi*i/n for i in range(n)]
 def point(t,r):return (s*.20+r*cos(t),r*sin(t))
 samples=[]
 for t in angles:
  found=next((r*.0005 for r in range(118,430) if thickness(*point(t,r*.0005))>.012),None)
  if found is None:raise Exception('No edge at '+str(t))
  samples.append(found)
 for _ in range(4):
  samples=[sum(samples[(i+j)%n] for j in range(-2,3))/5 for i in range(n)]
 return [point(t,r+.0024) for t,r in zip(angles,samples)]
boundaries=[opening(s) for s in [-1,1]]
for coords in boundaries:
 verts=[(x,y,z) for y in (-.6,-.316) for x,z in coords]
 faces=[tuple(range(n)),tuple(reversed(range(n,n*2)))]
 for i in range(n):
  j=(i+1)%n
  faces.append((j,i,n+i,n+j))
 cut=bpy.data.meshes.new('Lens cutter')
 cut.from_pydata(verts,[],faces);cut.update()
 ob=bpy.data.objects.new('Lens cutter',cut)
 bpy.context.collection.objects.link(ob);ob.data.materials.append(mat);ob.data.materials.append(edge)
 for p in cut.polygons:p.material_index=1
 bpy.context.view_layer.objects.active=o
 mod=o.modifiers.new('Clear aperture','BOOLEAN')
 mod.operation='DIFFERENCE';mod.solver='EXACT';mod.use_hole_tolerant=True;mod.object=ob
 bpy.ops.object.modifier_apply(modifier=mod.name)
 bpy.data.objects.remove(ob,do_unlink=True)
 bpy.context.view_layer.update()
 print('post-boolean faces',len(o.data.polygons))
for s in [-1,1]:
 print('Remaining',s,sum(thickness(s*.2+j*.01,k*.01)!=0 for j in range(-7,8) for k in range(-6,7)),thickness(s*.2,0))
print('done measuring')
pts=[v.co.copy() for v in o.data.vertices]
mn=Vector(min(p[i] for p in pts) for i in range(3))
mx=Vector(max(p[i] for p in pts) for i in range(3))
scale=.14/(mx.x-mn.x)
mid=(mx+mn)*.5
mid.z=mn.z
o.data.transform(Matrix.Scale(scale,4)@Matrix.Translation(-mid))
o.data.update()
for p in o.data.polygons:
 if p.material_index==1:p.use_smooth=False
bpy.context.scene.unit_settings.system='METRIC'
bpy.context.scene.unit_settings.length_unit='MILLIMETERS'
for screen in bpy.data.screens:
 for a in screen.areas:
  if a.type=='VIEW_3D':
   a.spaces.active.region_3d.view_distance=.32
   a.spaces.active.region_3d.view_location=(0,0,.02)
   a.spaces.active.clip_start=.0001
   a.spaces.active.shading.type='MATERIAL'
   a.spaces.active.overlay.show_overlays=False
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('generated/Sienna.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.abspath('generated/Sienna.glb'),export_format='GLB',export_image_format='AUTO',export_yup=True)
print('complete')
