import bpy,sys,os
from mathutils import Vector
p=sys.argv[sys.argv.index('--')+1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(p))
objects=[o for o in bpy.context.scene.objects if o.type=='MESH']
print("MESHES",len(objects))
pts=[o.matrix_world@v.co for o in objects for v in o.data.vertices]
print("SIZE", [max(p[i] for p in pts)-min(p[i] for p in pts) for i in range(3)])
print("FACES",sum(len(o.data.polygons) for o in objects))
print("MATERIALS",len(bpy.data.materials))
bpy.context.scene.unit_settings.system='METRIC'
bpy.context.scene.unit_settings.length_unit='MILLIMETERS'
for screen in bpy.data.screens:
 for a in screen.areas:
  if a.type=='VIEW_3D':
   a.spaces.active.region_3d.view_distance=.3
   a.spaces.active.region_3d.view_location=(0,0,.02)
   a.spaces.active.clip_start=.0001
   a.spaces.active.shading.color_type='MATERIAL'
   a.spaces.active.overlay.show_overlays=False
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(os.path.splitext(p)[0]+'.blend'))
