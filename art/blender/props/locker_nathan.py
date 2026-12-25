"""
KREVLIS — Gravehill Sawmill, Nathan's locker (ACT 03): one GLB, public/assets/models/locker_nathan.glb, in the site's own
coordinates (src/world/sawmill.ts), so it is placed at 0,0,0; the locker itself is sawmill_break.glb.
  FORMS         his three shift change requests (E-23), folded once, leaning against the back on the shelf
  ANIM_LOCK     the padlock on his door's staple, its origin the middle of its body; under it
  ANIM_WHEEL_1..4  the number wheels, left to right as seen (rotation.x = digit * 36 degrees shows the digit)
  ANIM_SHACKLE  (moves up 8 mm when it opens) and ANIM_KEY (the master key in the hole at the bottom, for the one who has it)
The pictures are locker_nathan_atlas.py's sheet. Uses the helpers at the top of station_props.py.

Run (then python tools/pack_models.py):
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -P art/blender/props/locker_nathan.py
"""
import os
import math

HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'station_props.py'), encoding='utf-8').read()
exec(src[: src.index('# ================================================================ office chair')])
from mathutils import Matrix, Vector
reset()
metal = mat('nathan_steel', (0.52, 0.52, 0.51), 0.32, 0.9)
body = mat('nathan_lock', (0.055, 0.057, 0.062), 0.42, 0.5)
brass = mat('nathan_brass', (0.42, 0.31, 0.13), 0.4, 0.8)
back = mat('nathan_paper', (0.60, 0.575, 0.50), 0.9)
atlas = bpy.data.images.load(os.path.join(HERE, 'tex', 'locker_nathan.png'))
atlas.pack()


def pic(name, emit):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    t = m.node_tree.nodes.new('ShaderNodeTexImage')
    t.image = atlas
    b.inputs['Roughness'].default_value = 0.2 if emit else 0.9
    if emit:
        b.inputs['Base Color'].default_value = (0.02, 0.02, 0.02, 1)
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = emit
    else:
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    return m


paper = pic('nathan_forms', 0)
CARDS = []


def card(o, u, v, px, m, bulge=0.0, n=1):
    """A picture: o its top left corner, u along its top, v down its side (game space); px its box in the atlas."""
    o, u, v = (np.array(a, float) for a in (o, u, v))
    out = np.cross(v, u)
    out /= np.linalg.norm(out)
    vs, uv = [], []
    for j in range(n + 1):
        for i in range(n + 1):
            a, b = i / n, j / n
            vs.append(g(*(o + u * a + v * b + out * bulge * math.sin(math.pi * a) * math.sin(math.pi * b))))
            uv.append(((px[0] + (px[2] - px[0]) * a) / 1024, 1 - (px[1] + (px[3] - px[1]) * b) / 1024))
    w = n + 1
    me = bpy.data.meshes.new('card')
    me.from_pydata(vs, [], [(j * w + i, (j + 1) * w + i, (j + 1) * w + i + 1, j * w + i + 1) for j in range(n) for i in range(n)])
    me.materials.append(m)
    ob = bpy.data.objects.new('card', me)
    bpy.context.scene.collection.objects.link(ob)
    if n > 1:
        for p in me.polygons:
            p.use_smooth = True
    PARTS.append(ob)
    CARDS.append((ob, uv))
    return ob


cube_uv = uv_all


def uv_all():
    cube_uv()
    for ob, uv in CARDS:
        d = ob.data.uv_layers.active.data
        for l in ob.data.loops:
            d[l.index].uv = uv[l.vertex_index]


def mesh(vs, fs, m, smooth=False, name='mesh'):
    """vs in game space."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([g(*v) for v in vs], [], fs)
    me.materials.append(m)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = smooth
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    PARTS.append(o)
    return o


def lathe(prof, x, y, z, m, seg=20, sx=1.0, sz=1.0):
    """A turned shape: prof = (radius, height) points, up the outside then down the inside; sx, sz squash it."""
    vs, fs, n = [], [], len(prof)
    for i in range(seg):
        a = 2 * math.pi * i / seg
        vs += [(x + math.cos(a) * r * sx, y + h, z + math.sin(a) * r * sz) for r, h in prof]
    for i in range(seg):
        j = (i + 1) % seg
        fs += [(i * n + k, j * n + k, j * n + k + 1, i * n + k + 1) for k in range(n - 1)]
    o = mesh(vs, fs, m, True)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for e in bm.edges:
        e.smooth = e.calc_face_angle(0) < math.radians(50)
    bm.to_mesh(o.data)
    bm.free()
    return o


def pipe(pts, r, m, seg=8):
    for a, b in zip(pts, pts[1:]):
        cyl(a, b, r, m, seg)
    for p in pts[1:-1]:
        lathe([(0, -r), (r * 0.7, -r * 0.7), (r, 0), (r * 0.7, r * 0.7), (0, r)], *p, m, seg)


def unit(name, parts, at):
    """These parts as one mesh with its origin at `at` (game space)."""
    global CARDS
    uv_all()
    for o in parts:
        PARTS.remove(o)
    CARDS = [c for c in CARDS if c[0] not in parts]
    for o in bpy.context.scene.objects:
        o.select_set(o in parts)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    o = bpy.context.object
    o.name = o.data.name = name
    v = Vector(g(*at))
    o.data.transform(Matrix.Translation(-v) @ o.matrix_world)
    o.matrix_world = Matrix.Translation(v)
    return o


# ================================================================ the padlock: 36 x 42 x 20 mm, on the staple at x 8.592
LX, LY, LZ = 8.592, 0.938, 19.500
C = (LX, LY, LZ)
n0 = len(PARTS)
# the body stands round a window for the wheels
box((LX - 0.018, LY + 0.0065, LZ - 0.010), (LX + 0.018, LY + 0.021, LZ + 0.010), body, 0.002)
box((LX - 0.018, LY - 0.021, LZ - 0.010), (LX + 0.018, LY - 0.0065, LZ + 0.010), body, 0.002)
box((LX - 0.018, LY - 0.0075, LZ - 0.010), (LX - 0.0142, LY + 0.0075, LZ + 0.010), body)
box((LX + 0.0142, LY - 0.0075, LZ - 0.010), (LX + 0.018, LY + 0.0075, LZ + 0.010), body)
box((LX - 0.015, LY - 0.0075, LZ + 0.0088), (LX + 0.015, LY + 0.0075, LZ + 0.010), body)
cyl((LX, LY - 0.0205, LZ), (LX, LY - 0.0216, LZ), 0.0055, brass, 14)
lockb = unit('ANIM_LOCK', PARTS[n0:], C)
n0 = len(PARTS)
pipe([(LX - 0.011, LY + 0.012, LZ), (LX - 0.011, LY + 0.050, LZ), (LX - 0.0085, LY + 0.058, LZ), (LX, LY + 0.0615, LZ), (LX + 0.0085, LY + 0.058, LZ), (LX + 0.011, LY + 0.050, LZ), (LX + 0.011, LY + 0.022, LZ)], 0.0028, metal, 10)
sh = unit('ANIM_SHACKLE', PARTS[n0:], C)
n0 = len(PARTS)
box((LX - 0.0035, LY - 0.034, LZ - 0.0009), (LX + 0.0035, LY - 0.0205, LZ + 0.0009), metal)
cyl((LX, LY - 0.043, LZ - 0.0011), (LX, LY - 0.043, LZ + 0.0011), 0.0115, metal, 18)
key = unit('ANIM_KEY', PARTS[n0:], (LX, LY - 0.0205, LZ))
for w in range(4):  # looking north, west (+x) is on the left
    cx, hw, r = LX + 0.0105 - w * 0.0070, 0.0031, 0.0084
    vs, fs, uv = [], [], []
    for i in range(10):
        a0, a1 = (math.radians(36 * i + s * 18) for s in (-1, 1))  # digit i's face is at (y, z) = (-sin, -cos); a1 is its lower edge
        for x_, a_, u_, v_ in ((hw, a0, 700, 0), (hw, a1, 700, 48), (-hw, a1, 760, 48), (-hw, a0, 760, 0)):
            vs.append(g(cx + x_, LY - math.sin(a_) * r, LZ - math.cos(a_) * r))
            uv.append((u_ / 1024, 1 - (i * 48 + v_) / 1024))
        fs.append((4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 3))
    me = bpy.data.meshes.new('wheel')
    me.from_pydata(vs, [], fs)
    me.materials.append(paper)
    ob = bpy.data.objects.new('wheel', me)
    bpy.context.scene.collection.objects.link(ob)
    PARTS.append(ob)
    CARDS.append((ob, uv))
    unit(f'ANIM_WHEEL_{w + 1}', [ob], (cx, LY, LZ))
for o in bpy.context.scene.objects:
    if o.name.startswith('ANIM_') and o != lockb:
        m = o.matrix_world.copy()
        o.parent = lockb
        o.matrix_parent_inverse = Matrix()
        o.matrix_basis = lockb.matrix_world.inverted() @ m

# ================================================================ the three forms, 216 x 140 mm folded, on the shelf (top y 1.592)
for k in range(3):
    left = 8.982 - k * 0.129  # the first is the furthest back and to the left
    zb, zt, y1 = 19.868 - k * 0.007, 19.914 - k * 0.007, 1.592 + 0.1325
    lean = (0.002, -0.001, 0.0025)[k]
    card((left, y1 + lean, zt), (-0.216, -2 * lean, 0), (0, -0.1325, zb - zt), (0, k * 332, 640, k * 332 + 332), paper, 0.0035, 5)
    card((left - 0.216, y1 - lean, zt + 0.0005), (0.216, 2 * lean, 0), (0, -0.1325, zb - zt + 0.005), (660, 600, 690, 630), paper, 0.002, 3)
export('locker_nathan.glb', 'FORMS', keep=('ANIM_',))
