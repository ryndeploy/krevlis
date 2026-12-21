"""
Aaron for the game, from the Tripo model the user made (2026-12-21): C:/Users/231223/Downloads/에런밀러.glb (source, kept
outside the repo). Scales it to 1.80 m (it comes 1.0 tall), feet on y 0, cuts it to about 30k triangles, its maps to 1k,
and writes:
  public/assets/models/aaron.glb        the game copy (no rig yet)
  art/characters/aaron/aaron_mixamo.fbx  the same mesh for Mixamo's auto-rigger (T pose)
Run:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P art/blender/characters/aaron_from_tripo.py
"""
import bpy, os
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
SRC = os.path.join(os.path.expanduser('~'), 'Downloads', '에런밀러.glb')
TRIS = 30000

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
o = meshes[0]
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
s = 1.80 / o.dimensions.z
o.scale = [c * s for c in o.scale]
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
lo = min((o.matrix_world @ v.co).z for v in o.data.vertices)
o.location.z -= lo
bpy.ops.object.transform_apply(location=True)
before = sum(len(p.vertices) - 2 for p in o.data.polygons)
d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1.0, TRIS / before)
bpy.ops.object.modifier_apply(modifier='d')
after = sum(len(p.vertices) - 2 for p in o.data.polygons)
o.name = 'Aaron'
for im in bpy.data.images:
    if im.size[0] > 1024:
        im.scale(1024, 1024); im.pack()
for e in [e for e in bpy.context.scene.objects if e != o]:
    bpy.data.objects.remove(e)
print(f'[aaron] height {o.dimensions.z:.3f} m, tris {before} -> {after}')
glb = os.path.join(ROOT, 'public', 'assets', 'models', 'aaron.glb')
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', export_yup=True, export_image_format='JPEG', export_image_quality=85)
os.makedirs(os.path.join(ROOT, 'art', 'characters', 'aaron'), exist_ok=True)
fbx = os.path.join(ROOT, 'art', 'characters', 'aaron', 'aaron_mixamo.fbx')
bpy.ops.export_scene.fbx(filepath=fbx, path_mode='COPY', embed_textures=True, object_types={'MESH'})
print('[aaron] glb', os.path.getsize(glb), 'fbx', os.path.getsize(fbx))
