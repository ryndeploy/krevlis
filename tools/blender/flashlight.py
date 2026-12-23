"""Aaron's duty flashlight: a black aluminium police torch, 19 cm long, the grip 3.6 cm across (writes flashlight.glb into --outdir).

Built like the real thing, from the front: a crenellated bezel, a flat glass lens, a polished reflector with the
emitter at its foot, a finned head, a neck, a barrel with a cut diamond grip, a rubber push button on the side,
a waisted tail and a tail cap with a lanyard hole.

  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup --python-exit-code 1 -P tools/blender/flashlight.py -- --outdir public/assets/models [--shot out.png]

Blender +Y is the beam (glTF -Z); the origin is the middle of the grip; the glass is at y = 0.109. The
numbers below are the first, slimmer torch's (2.6 cm); THICK and LONG make it the size it is (2026-12-24, user: too thin).
src/game/torchArm.ts holds the fingers for a 1.8 cm radius: change both together.
"""
import bpy, bmesh, sys, math
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]; arg = lambda k, d=None: A[A.index(k) + 1] if k in A else d
bpy.ops.wm.read_factory_settings(use_empty=True)
SEG = 24
THICK, LONG = 1.4, 1.15

def mat(name, col, metal, rough, emit=0, alpha=1):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if emit: b.inputs['Emission Color'].default_value = (1, .95, .84, 1); b.inputs['Emission Strength'].default_value = emit
    return m
BODY = mat('torch_body', (.018, .019, .021), .75, .42); GRIP = mat('torch_grip', (.012, .013, .014), .6, .62); STEEL = mat('torch_reflector', (.78, .79, .8), 1, .12)
RUBBER = mat('torch_rubber', (.01, .01, .011), 0, .85); LENS = mat('torch_lens', (.55, .58, .58), 0, .06, 1)
parts = []

def lathe(name, prof, m, cap0=False, cap1=False, radius=None, sharp=40):
    """prof: (y, r) from front to back; radius(y_index, segment, r) may cut into it."""
    bm = bmesh.new(); rings = []
    for i, (y, r) in enumerate(prof):
        rings.append([bm.verts.new((math.cos(t) * R, y, math.sin(t) * R)) for s in range(SEG) for t in [2 * math.pi * s / SEG] for R in [radius(i, s, r) if radius else r]])
    for a, b in zip(rings, rings[1:]):
        for s in range(SEG): bm.faces.new((a[s], a[(s + 1) % SEG], b[(s + 1) % SEG], b[s]))
    if cap0: bm.faces.new(rings[0][::-1])
    if cap1: bm.faces.new(rings[-1])
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    for f in bm.faces: f.smooth = True
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(sharp): e.smooth = False
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(m); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); parts.append(o); return o

# head: bezel with eight teeth, five cooling fins, a cone down to the neck
teeth = lambda i, s, r: r
head = [(.0975, .0150), (.0985, .0158), (.0985, .0180), (.0950, .0186), (.0880, .0186), (.0870, .0178)]
for k in range(4): y = .0845 - k * .0045; head += [(y + .0012, .0178), (y + .0007, .0186), (y - .0013, .0186), (y - .0018, .0178)]
head += [(.0655, .0178), (.0600, .0150), (.0560, .0136), (.0530, .0136)]
h = lathe('head', head, BODY)
for v in h.data.vertices:      # the crenellated front edge
    if v.co.y > .097:
        a = math.degrees(math.atan2(v.co.z, v.co.x)) % 45
        if a < 22: v.co.y -= .0022
# inside: reflector bowl, emitter, glass
lathe('reflector', [(.0965, .0151), (.0950, .0149), (.0880, .0120), (.0800, .0075), (.0770, .0035)], STEEL, cap1=True).data.flip_normals()
lathe('lens', [(.0951, .0149), (.0950, .0001)], LENS)
# barrel: diamond-cut grip between two plain bands
lathe('band_front', [(.0530, .0136), (.0525, .0130), (.0440, .0130), (.0435, .0124)], BODY)
N = 22; y0, y1 = .0435, -.0400
lathe('grip', [(y0 + (y1 - y0) * i / N, .0130) for i in range(N + 1)], GRIP, radius=lambda i, s, r: .0124 if i in (0, N) else r - (.0009 if (i + s) % 2 else 0), sharp=180)
lathe('band_back', [(-.0400, .0124), (-.0405, .0130), (-.0480, .0130), (-.0490, .0119), (-.0520, .0119), (-.0530, .0134), (-.0650, .0134), (-.0670, .0126), (-.0675, .0090)], BODY, cap1=True)
# the push button on the side, in its ring (+Z)
for nm, r, z0, z1, m in (('ring', .0062, .0115, .0139, BODY), ('button', .0046, .0120, .0151, RUBBER)):
    bpy.ops.mesh.primitive_cone_add(vertices=14, radius1=r, radius2=r * .88, depth=z1 - z0, location=(0, .0482, (z0 + z1) / 2)); o = bpy.context.object; o.name = nm; o.data.materials.append(m); o.data.shade_auto_smooth() if hasattr(o.data, 'shade_auto_smooth') else None; parts.append(o)
bpy.ops.mesh.primitive_torus_add(major_segments=14, minor_segments=6, major_radius=.0052, minor_radius=.0011, location=(0, -.0705, 0), rotation=(0, math.pi / 2, 0)); o = bpy.context.object; o.name = 'lanyard_ring'; o.data.materials.append(STEEL); parts.append(o)
for o in parts:
    bm = bmesh.new(); bm.from_mesh(o.data)
    if o.name not in ('reflector', 'lens'): bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()
l = bpy.data.objects['lens'].data
if sum(p.normal.y for p in l.polygons) < 0: l.flip_normals()
r = bpy.data.objects['reflector'].data
if sum(p.normal.y for p in r.polygons) < 0: r.flip_normals()
bpy.ops.object.select_all(action='DESELECT')
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); T = bpy.context.object; T.name = 'flashlight'
for v in T.data.vertices: v.co.x *= THICK; v.co.z *= THICK; v.co.y *= LONG
T.data.update()
T.data.calc_loop_triangles(); print('TRIS', len(T.data.loop_triangles), 'SIZE', [round(x, 4) for x in T.dimensions])
bpy.ops.export_scene.gltf(filepath=arg('--outdir', '.') + '/flashlight.glb', export_format='GLB', use_selection=True, export_apply=True, export_texcoords=False)
if arg('--shot'):
    sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (.25, .27, .3, 1)
    ld = bpy.data.lights.new('a', 'AREA'); ld.energy = 3; ld.size = .3; lo = bpy.data.objects.new('a', ld); lo.location = (.25, .2, .35); lo.rotation_euler = (-lo.location).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(lo)
    cd = bpy.data.cameras.new('c'); cd.lens = 70; cd.clip_start = .01; c = bpy.data.objects.new('c', cd); c.location = (.3, .24, .16); c.rotation_euler = (Vector((0, .015, 0)) - c.location).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(c); sc.camera = c
    sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x, sc.render.resolution_y = 900, 600; sc.render.filepath = arg('--shot'); bpy.ops.render.render(write_still=True)
