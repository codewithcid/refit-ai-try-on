import bpy, os,sys
from mathutils import Vector,Matrix
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath('../design/models/Sienna-raw.glb'))
o=next(o for o in bpy.context.scene.objects if o.type=='MESH')
o.data.transform(o.matrix_world);o.matrix_world=Matrix.Identity(4)
bpy.context.view_layer.update()
for z in [.10,.085,.07,.06,.045,.035,.02,0,-.02,-.04,-.06,-.08,-.10]:
 print('Z',z)
 r=[]
 for i in range(0,39):
  x=i*.01
  hit,point,no,ind=o.ray_cast(Vector((x,-.8,z)),Vector((0,1,0)))
  h2,p2,_,_=o.ray_cast(Vector((x,-.30,z)),Vector((0,-1,0)))
  r.append(str(round(1000*(p2.y-point.y))) if hit and h2 else '-')
 print(' '.join(r))
print('material',[(node.type,node.name) for node in o.data.materials[0].node_tree.nodes])
