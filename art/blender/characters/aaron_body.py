"""
Aaron's full body from the user's second Tripo model (2026-12-21): C:/Users/231223/Downloads/에런밀러전신.glb (source,
kept outside the repo). Scaled to 1.80 m, feet on y 0, centred, about 30k triangles with its own UVs and maps baked from the source (2k). Writes
public/assets/models/aaron.glb (no rig yet) and art/characters/aaron/aaron_mixamo.fbx for Mixamo's auto-rigger.
Run:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P art/blender/characters/aaron_body.py
"""
import bpy, os
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
SRC = os.path.join(os.path.expanduser('~'), 'Downloads', '에런밀러전신.glb')
MODELS = os.path.join(ROOT, 'public', 'assets', 'models')
ART = os.path.join(ROOT, 'art', 'characters', 'aaron')

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
ms = [o for o in bpy.context.scene.objects if o.type == 'MESH']
print('[aaron] meshes', len(ms), 'armatures', sum(o.type == 'ARMATURE' for o in bpy.context.scene.objects))
bpy.ops.object.select_all(action='DESELECT')
for o in ms: o.select_set(True)
bpy.context.view_layer.objects.active = ms[0]
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
if len(ms) > 1: bpy.ops.object.join()
o = bpy.context.view_layer.objects.active
for e in [e for e in bpy.context.scene.objects if e != o]: bpy.data.objects.remove(e)
P = [v.co for v in o.data.vertices]
mn = Vector([min(p[i] for p in P) for i in range(3)]); mx = Vector([max(p[i] for p in P) for i in range(3)])
print('[aaron] source size', tuple(round(x, 3) for x in (mx - mn)))
s = 1.80 / (mx.z - mn.z)
c = (mn + mx) / 2
for v in o.data.vertices:
    v.co = Vector(((v.co.x - c.x) * s, (v.co.y - c.y) * s, (v.co.z - mn.z) * s))
o.data.update(); o.name = 'Aaron'
t0 = sum(len(p.vertices) - 2 for p in o.data.polygons)
# Tripo's UVs are cut into many small islands: a plain decimate makes triangles that span two islands and pick up the
# light gaps between them (white streaks on the coat and face, found 2026-12-21). So the cut-down copy gets its own
# UVs, and the source's colour, normal and roughness are baked onto it (selected to active, Cycles).
hi = o; hi.name = 'AaronHigh'
lo = hi.copy(); lo.data = hi.data.copy(); bpy.context.collection.objects.link(lo); lo.name = 'Aaron'
lo.data.materials.clear()
bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo
d = lo.modifiers.new('d', 'DECIMATE'); d.ratio = min(1.0, 30000 / t0); bpy.ops.object.modifier_apply(modifier='d')
t1 = sum(len(p.vertices) - 2 for p in lo.data.polygons)
while lo.data.uv_layers: lo.data.uv_layers.remove(lo.data.uv_layers[0])
lo.data.uv_layers.new(name='UVMap')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.004); bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.shade_smooth()
RES = 2048
mat = bpy.data.materials.new('Aaron'); mat.use_nodes = True; lo.data.materials.append(mat)
nt = mat.node_tree; bsdf = nt.nodes['Principled BSDF']
imgs = {}
for k, cs in (('color', 'sRGB'), ('normal', 'Non-Color'), ('rough', 'Non-Color')):
    im = bpy.data.images.new('aaron_' + k, RES, RES); im.colorspace_settings.name = cs; imgs[k] = im
tex = nt.nodes.new('ShaderNodeTexImage')
scn = bpy.context.scene; scn.render.engine = 'CYCLES'; scn.cycles.samples = 1; scn.cycles.device = 'CPU'
bk = scn.render.bake; bk.use_selected_to_active = True; bk.cage_extrusion = 0.02; bk.margin = 8
hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo
for k, typ in (('color', 'DIFFUSE'), ('normal', 'NORMAL'), ('rough', 'ROUGHNESS')):
    tex.image = imgs[k]; nt.nodes.active = tex
    if typ == 'DIFFUSE': bk.use_pass_direct = False; bk.use_pass_indirect = False; bk.use_pass_color = True
    bpy.ops.object.bake(type=typ)
    print('[aaron] baked', k)
tex.image = imgs['color']; nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
tr = nt.nodes.new('ShaderNodeTexImage'); tr.image = imgs['rough']; nt.links.new(tr.outputs['Color'], bsdf.inputs['Roughness'])
tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = imgs['normal']
nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
bsdf.inputs['Metallic'].default_value = 0.0
for im in imgs.values(): im.pack()
bpy.data.objects.remove(hi)
o = lo
print(f'[aaron] {o.dimensions.z:.3f} m tall, {o.dimensions.x:.3f} m wide, tris {t0} -> {t1}, maps {RES}')
os.makedirs(ART, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS, 'aaron.glb'), export_format='GLB',
                          export_image_format='JPEG', export_image_quality=85)
bpy.ops.export_scene.fbx(filepath=os.path.join(ART, 'aaron_mixamo.fbx'), path_mode='COPY', embed_textures=True,
                         object_types={'MESH'})
for f in (os.path.join(MODELS, 'aaron.glb'), os.path.join(ART, 'aaron_mixamo.fbx')): print('[aaron]', f, os.path.getsize(f))
# a review shot, kept out of the repo (scratch path)
scn.render.engine = 'BLENDER_EEVEE'; scn.render.resolution_x = 600; scn.render.resolution_y = 900
w = bpy.data.worlds.new('w'); scn.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Strength'].default_value = 2.0
bpy.ops.object.camera_add(location=(0, -4.6, 0.95), rotation=(1.5708, 0, 0)); scn.camera = bpy.context.object
scn.camera.data.lens = 45
scn.render.filepath = os.environ.get('AARON_REVIEW', os.path.join(os.environ.get('TEMP', '.'), 'aaron_review.png'))
bpy.ops.render.render(write_still=True)
