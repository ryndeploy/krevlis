"""
Aaron's head bust for the game, from the user's Tripo character sheet (2026-12-21): C:/Users/231223/Downloads/에런밀러.glb
(source, kept outside the repo, read in place). The sheet is one mesh holding a big full body, a big head-and-shoulders
bust top middle, small front/side/back views and a shoe. Only the big bust is kept:
  - the mesh is split into its loose parts (1300); the parts whose centre sits at x -0.05..0.27, z > 0.56 are the bust
    (523 parts: hair, face, shirt, tie, coat collar) and are joined into one object; every other part is deleted
  - no decimate, no retopology, the source's UVs and 4k maps as they are (a decimate cracked the face along Tripo's
    small UV islands, so that way was dropped)
  - only scaled to a life-size head: 0.375 m tall, centred, its base on y 0
Writes public/assets/models/aaron_head.glb.
Run:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P art/blender/characters/aaron_from_tripo.py
"""
import bpy, os
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
SRC = os.path.join(os.path.expanduser('~'), 'Downloads', '에런밀러.glb')
OUT = os.path.join(ROOT, 'public', 'assets', 'models', 'aaron_head.glb')
HEIGHT = 0.375

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
o = [x for x in bpy.context.scene.objects if x.type == 'MESH'][0]
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for e in [e for e in bpy.context.scene.objects if e != o]: bpy.data.objects.remove(e)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT')
parts = [x for x in bpy.context.scene.objects if x.type == 'MESH']
bust = []
for p in parts:
    c = sum((v.co for v in p.data.vertices), Vector()) / len(p.data.vertices)
    if -0.05 <= c.x < 0.27 and c.z > 0.56: bust.append(p)
    else: bpy.data.objects.remove(p)
bpy.ops.object.select_all(action='DESELECT')
for p in bust: p.select_set(True)
bpy.context.view_layer.objects.active = bust[0]; bpy.ops.object.join()
h = bpy.context.view_layer.objects.active; h.name = 'AaronHead'
P = [v.co for v in h.data.vertices]
mn = Vector([min(p[i] for p in P) for i in range(3)]); mx = Vector([max(p[i] for p in P) for i in range(3)])
s = HEIGHT / (mx.z - mn.z); c = (mn + mx) / 2
for v in h.data.vertices: v.co = Vector(((v.co.x - c.x) * s, (v.co.y - c.y) * s, (v.co.z - mn.z) * s))
h.data.update()
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True,
                          export_image_format='JPEG', export_image_quality=85)
print(f'[aaron] bust {len(bust)} of {len(parts)} parts, {h.dimensions.z:.3f} m tall, '
      f'tris {sum(len(f.vertices) - 2 for f in h.data.polygons)}, {os.path.getsize(OUT)} bytes')
