"""
Aaron for the game, from the Tripo model the user made (2026-12-21): C:/Users/231223/Downloads/에런밀러.glb (source, kept
outside the repo). That file is a whole character sheet in one mesh: the big full body on the left, a big head-and-
shoulders bust top middle, and small heads, small turnarounds and a shoe on the right. Only the full body and the big
bust are kept; every other piece is dropped.
  - every loose piece goes by its centre: x < -0.05 is the full body; -0.05..0.27 with z > 0.56 is the bust
  - the body is scaled to 1.80 m, feet on y 0, centred; the bust is drawn about twice life size on the sheet, so it gets
    half the body's scale (a life-size head), its base on y 0
  - about 30k triangles for the body, 15k for the bust, maps 1k
Writes public/assets/models/aaron.glb, public/assets/models/aaron_head.glb, art/characters/aaron/aaron_mixamo.fbx (body).
Run:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P art/blender/characters/aaron_from_tripo.py
"""
import bpy, bmesh, os
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
SRC = os.path.join(os.path.expanduser('~'), 'Downloads', '에런밀러.glb')
MODELS = os.path.join(ROOT, 'public', 'assets', 'models')
ART = os.path.join(ROOT, 'art', 'characters', 'aaron')

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
src = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
bpy.ops.object.select_all(action='DESELECT'); src.select_set(True); bpy.context.view_layer.objects.active = src
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for e in [e for e in bpy.context.scene.objects if e != src]: bpy.data.objects.remove(e)

def which(c):
    if c.x < -0.05: return 'body'
    if c.x < 0.27 and c.z > 0.56: return 'head'
    return None

def take(part):
    o = src.copy(); o.data = src.data.copy(); bpy.context.collection.objects.link(o)
    bm = bmesh.new(); bm.from_mesh(o.data)
    seen, drop = set(), []
    for v in bm.verts:
        if v.index in seen: continue
        st, vs = [v], []; seen.add(v.index)
        while st:
            a = st.pop(); vs.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b.index not in seen: seen.add(b.index); st.append(b)
        c = sum((x.co for x in vs), Vector()) / len(vs)
        if which(c) != part: drop += vs
    bmesh.ops.delete(bm, geom=drop, context='VERTS')
    bm.to_mesh(o.data); bm.free(); o.name = 'Aaron' if part == 'body' else 'AaronHead'
    return o

body, head = take('body'), take('head')
bpy.data.objects.remove(src)
s = 1.80 / body.dimensions.z
for o, k in ((body, 1.0), (head, 0.5)):
    bb = [o.matrix_world @ v.co for v in o.data.vertices]
    cx = (min(p.x for p in bb) + max(p.x for p in bb)) / 2; cy = (min(p.y for p in bb) + max(p.y for p in bb)) / 2
    lo = min(p.z for p in bb)
    for v in o.data.vertices:
        v.co = Vector(((v.co.x - cx) * s * k, (v.co.y - cy) * s * k, (v.co.z - lo) * s * k))
    o.data.update()
def decimate(o, n):
    t = sum(len(p.vertices) - 2 for p in o.data.polygons)
    bpy.context.view_layer.objects.active = o
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1.0, n / t)
    bpy.ops.object.modifier_apply(modifier='d')
    return t, sum(len(p.vertices) - 2 for p in o.data.polygons)
tb = decimate(body, 30000); th = decimate(head, 15000)
for im in bpy.data.images:
    if im.size[0] > 1024: im.scale(1024, 1024); im.pack()
print(f'[aaron] body {body.dimensions.z:.3f} m tall, tris {tb}; bust {head.dimensions.z:.3f} m tall, tris {th}')
def only(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
os.makedirs(ART, exist_ok=True)
only(body)
bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS, 'aaron.glb'), export_format='GLB', use_selection=True,
                          export_image_format='JPEG', export_image_quality=85)
bpy.ops.export_scene.fbx(filepath=os.path.join(ART, 'aaron_mixamo.fbx'), use_selection=True, path_mode='COPY',
                         embed_textures=True, object_types={'MESH'})
only(head)
bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS, 'aaron_head.glb'), export_format='GLB', use_selection=True,
                          export_image_format='JPEG', export_image_quality=85)
# review shots
scn = bpy.context.scene; scn.render.engine = 'BLENDER_EEVEE'; scn.render.resolution_x = 700; scn.render.resolution_y = 900
w = bpy.data.worlds.new('w'); scn.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
head.location.x = 0.7
bpy.ops.object.camera_add(location=(0.45, -4.2, 1.0)); c = bpy.context.object
c.rotation_euler = (1.5708, 0, 0); c.data.lens = 40; scn.camera = c
scn.render.filepath = os.path.join(ART, 'aaron_review.png'); bpy.ops.render.render(write_still=True)
for f in ('aaron.glb', 'aaron_head.glb'): print('[aaron]', f, os.path.getsize(os.path.join(MODELS, f)))
