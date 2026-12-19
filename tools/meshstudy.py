import bpy, mathutils as mu, sys, os, math
from mathutils import Vector
from statistics import median
args=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(args[0]))
objects=[o for o in bpy.context.scene.objects if o.type=='MESH']
print("MESHES",len(objects))
def bounds(pts):
 mn=Vector(min(x[i] for x in pts) for i in range(3))
 mx=Vector(max(x[i] for x in pts) for i in range(3))
 print("size",list(mx-mn),"median",[median(x[i] for x in pts) for i in range(3)])
 return mn,mx
pts=[o.matrix_world@v.co for o in objects for v in o.data.vertices]
mn,mx=bounds(pts)
print("MAPS",[(k.name,tuple(k.size)) for k in bpy.data.images])
for i in range(3):
 cells=[0]*10
 for p in pts:cells[min(9,int((p[i]-mn[i])/(mx[i]-mn[i])*10))]+=1
 print("density",i,cells)
for i in [(0,1),(0,2),(1,2)]:
 grid=[[' ']*70 for j in range(21)]
 for p in pts:
  x,y=i
  grid[20-round((p[y]-mn[y])/(mx[y]-mn[y])*20)][round((p[x]-mn[x])/(mx[x]-mn[x])*69)]='#'
 print('\n'.join(''.join(line) for line in grid))
