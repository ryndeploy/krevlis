"""Aaron's own smartphone: 15.0 x 7.2 x 0.8 cm, black glass in a worn dark case (writes phone.glb into --outdir).

Built like the real thing: an aluminium frame with rounded corners, a flat glass front with a thin black border and the
lit display in it, a rubber case open to the front with a raised lip, a camera island with three lenses and a flash,
the power key and the volume rocker on the right side, the port and the speaker holes at the foot.

  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup --python-exit-code 1 -P tools/blender/smartphone.py -- --outdir public/assets/models [--shot out.png]

Blender +Z is the top of the phone (glTF +Y), -Y the display (glTF +Z); the origin is its middle.
src/game/torchArm.ts holds the fingers for this size: change both together.
"""
import bpy, bmesh, sys, math
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]; arg = lambda k, d=None: A[A.index(k) + 1] if k in A else d
bpy.ops.wm.read_factory_settings(use_empty=True)
W, H, D = .072, .150, .0080   # the phone
R = .0095                     # its corners
CASE = .0013                  # the case round it

def mat(name, col, metal, rough, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 1
    return m
FRAME = mat('phone_frame', (.05, .052, .056), .85, .35); GLASS = mat('phone_glass', (.004, .004, .005), 0, .08); CASEM = mat('phone_case', (.014, .016, .018), 0, .78)
SCREEN = mat('phone_screen', (.01, .02, .022), 0, .1, (.16, .33, .34)); LENS = mat('phone_lens', (.003, .003, .006), .2, .05); FLASH = mat('phone_flash', (.75, .7, .55), 0, .3)
parts = []

def outline(w, h, r, n=5):
    """A rounded rectangle, counter-clockwise seen from the front (-Y)."""
    out = []
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        out += [(cx + math.cos(math.radians(a0 + 90 * i / n)) * r, cz + math.sin(math.radians(a0 + 90 * i / n)) * r) for i in range(n + 1)]
    return out

def skin(name, loops, m, cap0=False, cap1=False, at=(0, 0), sharp=35):
    """loops: (y, w, h, r), one after the other; the first may be closed in front, the last at the back."""
    bm = bmesh.new(); rings = [[bm.verts.new((x + at[0], y, z + at[1])) for x, z in outline(w, h, r)] for y, w, h, r in loops]; n = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if cap0: bm.faces.new(rings[0])
    if cap1: bm.faces.new(rings[-1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces: f.smooth = True
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(sharp): e.smooth = False
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(m); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); parts.append(o); return o

f = -D / 2
def facing(o, y):
    """A flat part whose front must look along y."""
    if sum(p.normal.y * p.area for p in o.data.polygons) * y < 0: o.data.flip_normals()
# the front glass with its soft edge, the metal round it (only the lip of it shows over the case)
facing(skin('glass', [(f, W - .0022, H - .0022, R - .0011), (f + .0005, W - .0006, H - .0006, R - .0003)], GLASS, cap0=True), -1)
skin('frame', [(f + .0005, W - .0006, H - .0006, R - .0003), (f + .0011, W, H, R), (f + .0024, W, H, R)], FRAME)
facing(skin('screen', [(f - .00006, W - .0062, H - .0066, R - .0026)], SCREEN, cap0=True), -1)
# the case: lip, side, rounded back edge, back
w, h, r = W + CASE * 2, H + CASE * 2, R + CASE
skin('case', [(f + .0010, W - .0001, H - .0001, R), (f - .0002, W + .0006, H + .0006, R + .0003), (f - .0004, W + .0014, H + .0014, R + .0007), (f + .0006, w, h, r),
              (D / 2 - .0006, w, h, r), (D / 2 + .0007, w - .0008, h - .0008, r - .0004), (D / 2 + .0013, w - .0030, h - .0030, r - .0015)], CASEM, cap1=True)
# the camera island in the case's opening, its three lenses and the flash (seen from behind: top left)
b = D / 2 + .0013; ix, iz = .0185, .0530
skin('island_ring', [(b - .0001, .0290, .0310, .0080), (b + .0009, .0284, .0304, .0078), (b + .0009, .0262, .0282, .0068), (b + .0002, .0258, .0278, .0066)], CASEM, at=(ix, iz))
facing(skin('island', [(b + .0003, .0260, .0280, .0067)], GLASS, cap1=True, at=(ix, iz)), 1)
def disc(name, x, z, rad, y0, y1, m, seg=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=rad, depth=y1 - y0, location=(x, (y0 + y1) / 2, z), rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; o.name = name; o.data.materials.append(m); o.data.shade_smooth()
    bpy.ops.object.transform_apply(rotation=True, location=True)
    bm = bmesh.new(); bm.from_mesh(o.data)
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > .6: e.smooth = False
    bm.to_mesh(o.data); bm.free(); parts.append(o)
for i, (x, z) in enumerate(((ix + .0062, iz + .0068), (ix + .0062, iz - .0068), (ix - .0062, iz))):
    disc(f'rim{i}', x, z, .0052, b + .0002, b + .0015, FRAME); disc(f'lens{i}', x, z, .0042, b + .0012, b + .00165, LENS)
disc('flash', ix - .0062, iz + .0095, .0017, b + .0002, b + .0007, FLASH, 10)
# keys on the right side (seen from the front), through the case: power and volume
for nm, z, l in (('power', .020, .0105), ('volume', .042, .0210)):
    o = skin(nm, [(-.0012, .0016, l, .0007), (.0012, .0016, l, .0007)], CASEM, True, True); o.location = (w / 2 + .0002, 0, z)
# the foot: the port, and the speaker holes beside it, set into the case
def slot(nm, x, wx, wy, m=LENS):
    bm = bmesh.new(); pts = [(x + a, y) for a, y in ((-wx / 2, -wy / 2), (wx / 2, -wy / 2), (wx / 2, wy / 2), (-wx / 2, wy / 2))]
    bm.faces.new([bm.verts.new((px, py, -h / 2 - .00008)) for px, py in pts]); me = bpy.data.meshes.new(nm); bm.to_mesh(me); bm.free(); me.materials.append(m); o = bpy.data.objects.new(nm, me); bpy.context.collection.objects.link(o); parts.append(o)
    if me.polygons[0].normal.z > 0: me.flip_normals()
slot('port', 0, .0090, .0030)
for i in range(5): slot(f'hole{i}', .0110 + i * .0026, .0013, .0013)
bpy.ops.object.select_all(action='DESELECT')
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.join(); T = bpy.context.object; T.name = 'phone'
T.data.calc_loop_triangles(); print('TRIS', len(T.data.loop_triangles), 'SIZE', [round(x, 4) for x in T.dimensions])
bpy.ops.export_scene.gltf(filepath=arg('--outdir', '.') + '/phone.glb', export_format='GLB', use_selection=True, export_apply=True, export_texcoords=False)
if arg('--shot'):
    sc = bpy.context.scene; wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; next(n for n in wd.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (.35, .37, .4, 1)
    T2 = T.copy(); sc.collection.objects.link(T2); T2.location = (.11, 0, 0); T2.rotation_euler = (0, 0, math.pi * .88); T.rotation_euler = (0, 0, .35)
    for p, e in (((.2, -.35, .35), 5), ((-.3, -.3, .1), 2)):
        ld = bpy.data.lights.new('a', 'AREA'); ld.energy = e; ld.size = .3; lo = bpy.data.objects.new('a', ld); lo.location = p; lo.rotation_euler = (-lo.location).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(lo)
    cd = bpy.data.cameras.new('c'); cd.lens = 70; cd.clip_start = .01; c = bpy.data.objects.new('c', cd); c.location = (.055, -.50, .06); c.rotation_euler = (Vector((.055, 0, 0)) - c.location).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(c); sc.camera = c
    sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x, sc.render.resolution_y = 1000, 800; sc.render.filepath = arg('--shot'); bpy.ops.render.render(write_still=True)
