"""
Aaron for the game, from the Tripo model the user made (2026-12-21): C:/Users/231223/Downloads/에런밀러.glb (source, kept
outside the repo). That file is a whole character sheet in one mesh: the big full body on the left, a big head-and-
shoulders bust top middle, and small heads, small turnarounds and a shoe on the right. Only the full body and the big
bust are kept; every other piece is dropped.
  - every loose piece goes by its centre: x < -0.05 is the full body; -0.05..0.27 with z > 0.56 is the bust
  - the body is scaled to 1.80 m, feet on y 0, centred; the bust is drawn about twice life size on the sheet, so it gets
    half the body's scale (a life-size head), its base on y 0
  - about 30k triangles for the body, 15k for the bust, maps 1k
Writes public/assets/models/aaron_head.glb only (2026-12-21, 룡: a better full body will come from a new Tripo run;
the body is still cut out here, but only to take its height for the bust's scale).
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
# the bust is not just decimated: Tripo's small UV islands crack under a plain decimate (dark seams on the face, found
# 2026-12-21), so the cut-down bust gets its own UVs and the full-detail bust is baked onto it (colour, normal, rough)
bpy.data.objects.remove(body)
hi = head; hi.name = 'AaronHeadHigh'
th0 = sum(len(p.vertices) - 2 for p in hi.data.polygons)
lo = hi.copy(); lo.data = hi.data.copy(); bpy.context.collection.objects.link(lo); lo.name = 'AaronHead'
lo.data.materials.clear()
bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo
d = lo.modifiers.new('d', 'DECIMATE'); d.ratio = min(1.0, 15000 / th0); bpy.ops.object.modifier_apply(modifier='d')
while lo.data.uv_layers: lo.data.uv_layers.remove(lo.data.uv_layers[0])
lo.data.uv_layers.new(name='UVMap')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.004); bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.shade_smooth()
RES = 1024
mat = bpy.data.materials.new('AaronHead'); mat.use_nodes = True; lo.data.materials.append(mat)
nt = mat.node_tree; bsdf = nt.nodes['Principled BSDF']
imgs = {}
for k, cs in (('color', 'sRGB'), ('normal', 'Non-Color'), ('rough', 'Non-Color')):
    im = bpy.data.images.new('aaronhead_' + k, RES, RES); im.colorspace_settings.name = cs; imgs[k] = im
tex = nt.nodes.new('ShaderNodeTexImage')
scn = bpy.context.scene; scn.render.engine = 'CYCLES'; scn.cycles.samples = 1; scn.cycles.device = 'CPU'
bk = scn.render.bake; bk.use_selected_to_active = True; bk.cage_extrusion = 0.01; bk.margin = 8
hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo
for k, typ in (('color', 'DIFFUSE'), ('normal', 'NORMAL'), ('rough', 'ROUGHNESS')):
    tex.image = imgs[k]; nt.nodes.active = tex
    if typ == 'DIFFUSE': bk.use_pass_direct = False; bk.use_pass_indirect = False; bk.use_pass_color = True
    bpy.ops.object.bake(type=typ)
tex.image = imgs['color']; nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
tr = nt.nodes.new('ShaderNodeTexImage'); tr.image = imgs['rough']; nt.links.new(tr.outputs['Color'], bsdf.inputs['Roughness'])
tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = imgs['normal']
nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
bsdf.inputs['Metallic'].default_value = 0.0
for im in imgs.values(): im.pack()
bpy.data.objects.remove(hi)
head = lo
print(f'[aaron] bust {head.dimensions.z:.3f} m tall, tris {th0} -> {sum(len(p.vertices) - 2 for p in head.data.polygons)}, baked {RES}')
def only(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
os.makedirs(ART, exist_ok=True)
only(head)
bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS, 'aaron_head.glb'), export_format='GLB', use_selection=True,
                          export_image_format='JPEG', export_image_quality=85)
for f in ('aaron_head.glb',): print('[aaron]', f, os.path.getsize(os.path.join(MODELS, f)))
