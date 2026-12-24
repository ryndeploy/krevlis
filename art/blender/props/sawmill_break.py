"""
KREVLIS — Gravehill Sawmill, inside the break building (step ④; design: 구조도 설계안, 제분소): one GLB,
public/assets/models/sawmill_break.glb, in the site's own coordinates (src/world/sawmill.ts), so it is placed at 0,0,0.
  14 steel lockers along the north wall; Nathan's (x 8.5..9.0) has its own door, DOOR_NATHAN, its origin on the hinge, and
  a real inside behind it (empty: what is in it and how it opens belong to ACT 03);
  the bench before them, hooks with vests and hard hats on the east wall, the coffee corner, the table with four chairs,
  two fluorescent fittings (their light is step ⑥), a heater, posters; the toilet: a bowl, a basin, a steel mirror.
Room inside the walls: x 5.07..14.93, z 14.07..19.93 (toilet x 12.67..14.93, z 17.07..19.93). +x is west, +z north.
The pictures (posters, papers, labels) are one atlas, tex/sawmill_break.png (sawmill_break_atlas.py).
Uses the helpers at the top of station_props.py.

Run (then python tools/pack_models.py):
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -P art/blender/props/sawmill_break.py
"""
import os
import math
import random
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'station_props.py'), encoding='utf-8').read()
exec(src[: src.index('# ================================================================ office chair')])
PH.update(break_wood='wood_table_001', break_ply='wood_table_001', break_locker='blue_metal_plate', break_steel='blue_metal_plate',
          break_metal='metal_plate_02', break_case='weathered_pvc_tank', break_heater='weathered_pvc_tank')
random.seed(23)
reset()
wood = mat('break_wood', (0.27, 0.185, 0.11), 0.6)
ply = mat('break_ply', (0.34, 0.235, 0.135), 0.5)
lock = mat('break_locker', (0.30, 0.375, 0.345), 0.5, 0.1)
steel = mat('break_steel', (0.17, 0.18, 0.18), 0.55, 0.15)
metal = mat('break_metal', (0.50, 0.50, 0.49), 0.38, 0.35)
case = mat('break_case', (0.085, 0.083, 0.078), 0.6)
heat = mat('break_heater', (0.45, 0.43, 0.38), 0.55)
vest = mat('break_vest', (0.72, 0.16, 0.015), 0.9)
band = mat('break_band', (0.55, 0.56, 0.50), 0.45)
black = mat('break_black', (0.022, 0.022, 0.024), 0.5)
white = mat('break_china', (0.62, 0.61, 0.57), 0.22)
tube = mat('break_tube', (0.60, 0.61, 0.58), 0.4)
yellow = mat('break_hat_y', (0.55, 0.36, 0.05), 0.45)
offwhite = mat('break_hat_w', (0.50, 0.49, 0.44), 0.45)
red = mat('break_red', (0.35, 0.03, 0.02), 0.4)
coffee = mat('break_coffee', (0.035, 0.018, 0.010), 0.15)
carton = mat('break_carton', (0.30, 0.20, 0.115), 0.9)
lam = mat('break_laminate', (0.42, 0.41, 0.36), 0.42)
dark = mat('break_inside', (0.03, 0.036, 0.034), 0.8)
atlas = bpy.data.images.load(os.path.join(HERE, 'tex', 'sawmill_break.png'))
atlas.pack()
paper = bpy.data.materials.new('break_paper')
paper.use_nodes = True
_b, _t = paper.node_tree.nodes['Principled BSDF'], paper.node_tree.nodes.new('ShaderNodeTexImage')
_t.image = atlas
_b.inputs['Roughness'].default_value = 0.85
paper.node_tree.links.new(_t.outputs['Color'], _b.inputs['Base Color'])
CARDS = {}
ALONG = set()  # boards whose grain runs along x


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


def _solid(bm, m, smooth=False):
    me = bpy.data.meshes.new('part')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = smooth
    o = bpy.data.objects.new('part', me)
    bpy.context.scene.collection.objects.link(o)
    PARTS.append(o)
    return o


def box(mn, mx, m, bevel=0.0):
    """station_props' box without its operators (they take a minute over a room's thousand parts)."""
    a, b = Vector(g(*mn)), Vector(g(*mx))
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((a + b) / 2) @ Matrix.Diagonal((*(abs(k) for k in b - a), 1)))
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect='EDGES', profile=0.5)
    return _solid(bm, m)


def cyl(a, b, r, m, seg=10):
    A, B = Vector(g(*a)), Vector(g(*b))
    d = B - A
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=d.length,
                          matrix=Matrix.Translation((A + B) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
    o = _solid(bm, m)
    for p in o.data.polygons:
        p.use_smooth = len(p.vertices) == 4 and seg > 4
    return o


def card(o, u, v, px):
    """A picture: o its top left corner as the reader sees it, u along its top, v down its side; px its box in the atlas."""
    o, u, v = (np.array(a, float) for a in (o, u, v))
    me = bpy.data.meshes.new('card')
    me.from_pydata([g(*(o + v)), g(*(o + v + u)), g(*(o + u)), g(*o)], [], [(0, 1, 2, 3)])
    me.materials.append(paper)
    ob = bpy.data.objects.new('card', me)
    bpy.context.scene.collection.objects.link(ob)
    PARTS.append(ob)
    x0, y0, x1, y1 = px
    CARDS[ob.name] = [(a / 1024, 1 - b / 1024) for a, b in ((x0, y1), (x1, y1), (x1, y0), (x0, y0))]
    return ob


def uv_all(parts=None):
    """One tile a metre, by each face's main direction (the operator goes object by object and takes minutes here)."""
    for o in PARTS if parts is None else parts:
        me = o.data
        if not me.uv_layers:
            me.uv_layers.new(name='UVMap')
        d = me.uv_layers.active.data
        mw = o.matrix_world
        for p in me.polygons:
            n = mw.to_3x3() @ p.normal
            k = max(range(3), key=lambda i: abs(n[i]))
            for li in p.loop_indices:
                vi = me.loops[li].vertex_index
                if o.name in CARDS:
                    d[li].uv = CARDS[o.name][vi]
                    continue
                c = mw @ me.vertices[vi].co
                if o.name in ALONG and k:
                    d[li].uv = (c[1] if k == 2 else c[2], c[0])
                    continue
                d[li].uv = (c[1], c[2]) if k == 0 else (c[0], c[2]) if k == 1 else (c[0], c[1])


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


def turn(start, x, z, ry=0.0, y=0.0):
    """Moves every part made since `start` (made round the origin) to a place, turned ry about the upright."""
    M = Matrix.Translation(g(x, y, z)) @ Matrix.Rotation(ry, 4, 'Z')
    for o in PARTS[start:]:
        o.data.transform(M @ o.matrix_world)
        o.matrix_world = Matrix.Identity(4)


def mug(x, y, z, m, a=0.0, full=False):
    s = len(PARTS)
    lathe([(0, 0), (0.036, 0), (0.040, 0.006), (0.040, 0.094), (0.0385, 0.096), (0.036, 0.094), (0.035, 0.010), (0, 0.010)], 0, 0, 0, m, 18)
    pipe([(0.038, 0.074, 0), (0.062, 0.068, 0), (0.066, 0.048, 0), (0.058, 0.028, 0), (0.038, 0.022, 0)], 0.005, m, 6)
    if full:
        cyl((0, 0.070, 0), (0, 0.072, 0), 0.0355, coffee, 18)
    turn(s, x, z, a, y)


# ================================================================ the lockers, x 5.5..12.5, z 19.50..19.93, faces to -z
LW, N, NATHAN = 0.50, 14, 6  # his is the seventh from the east, x 8.5..9.0; the row stands round it
LX0 = 8.5 - LW * NATHAN
FZ, BZ = 19.52, 19.925  # the doors' plane, the back
Y0, Y1 = 0.10, 1.90


def locker_door(x0, x1, own=False):
    """A pressed door x0..x1 on the plane z FZ (its face to -z): folded edges, louvres high and low, a cup and lever, a
    card in its holder. Seen from the room the hinges are on the left, so west (+x)."""
    a, b, z = x0 + 0.004, x1 - 0.004, FZ
    s = len(PARTS)
    box((a, Y0 + 0.012, z - 0.004), (b, Y1 - 0.012, z), lock, 0.0015)
    for q0, q1, r0, r1 in ((a, a + 0.018, Y0 + 0.012, Y1 - 0.012), (b - 0.018, b, Y0 + 0.012, Y1 - 0.012), (a + 0.018, b - 0.018, Y0 + 0.012, Y0 + 0.030), (a + 0.018, b - 0.018, Y1 - 0.030, Y1 - 0.012)):
        box((q0, r0, z - 0.001), (q1, r1, z + 0.016), lock)
    c = (a + b) / 2
    for y in [Y1 - 0.16 - k * 0.032 for k in range(6)] + [Y0 + 0.14 + k * 0.032 for k in range(6)]:
        # a louvre: a hood over a dark slot
        box((c - 0.12, y - 0.011, z - 0.0046), (c + 0.12, y + 0.001, z - 0.0038), dark)
        mesh([(c - 0.125, y + 0.010, z - 0.004), (c + 0.125, y + 0.010, z - 0.004), (c + 0.122, y - 0.006, z - 0.015), (c - 0.122, y - 0.006, z - 0.015),
              (c - 0.125, y - 0.002, z - 0.004), (c + 0.125, y - 0.002, z - 0.004)], [(0, 1, 2, 3), (3, 2, 5, 4), (0, 3, 4), (1, 5, 2)], lock)
    # the lever in its cup, on the east side
    hx = a + 0.055
    box((hx - 0.026, 0.93, z - 0.0055), (hx + 0.026, 1.09, z - 0.003), metal, 0.001)
    box((hx - 0.018, 0.945, z - 0.0062), (hx + 0.018, 1.075, z - 0.0050), dark)
    box((hx - 0.011, 0.955, z - 0.018), (hx + 0.011, 1.06, z - 0.009), metal, 0.003)
    box((hx - 0.011, 1.045, z - 0.018), (hx + 0.011, 1.06, z - 0.004), metal)
    # the staple a padlock goes through
    box((hx + 0.030, 0.985, z - 0.022), (hx + 0.036, 1.015, z - 0.003), metal)
    # the card's holder
    box((c - 0.052, 1.565, z - 0.0062), (c + 0.052, 1.615, z - 0.0035), metal)
    card((c + 0.046, 1.6105, z - 0.0066), (-0.092, 0, 0), (0, -0.041, 0), (896, 704, 1023, 767))
    for y in (0.32, 1.0, 1.68):
        cyl((b + 0.003, y - 0.035, z - 0.004), (b + 0.003, y + 0.035, z - 0.004), 0.0055, metal, 8)
    return PARTS[s:]


for i in range(N + 1):
    x = LX0 + i * LW
    box((x - 0.002 if 0 < i < N else (x if i == 0 else x - 0.004), Y0, FZ + 0.017), (x + 0.002 if 0 < i < N else (x + 0.004 if i == 0 else x), Y1, BZ), lock)
    box((max(LX0, x - 0.004), Y0, FZ + 0.001), (min(LX0 + N * LW, x + 0.004), Y1, FZ + 0.018), lock)  # the frame's upright
LX1 = LX0 + N * LW
box((LX0, Y0 - 0.02, FZ + 0.001), (LX1, Y0 + 0.012, BZ), lock)
box((LX0, Y1 - 0.012, FZ + 0.001), (LX1, Y1 + 0.006, BZ), lock, 0.002)
box((LX0, Y0, BZ - 0.004), (LX1, Y1, BZ), lock)
box((LX0 + 0.02, 0, FZ + 0.05), (LX1 - 0.02, Y0 - 0.02, BZ), steel)
for i in range(N):
    x = LX0 + i * LW
    if i == NATHAN:
        # a real inside: the shelf, the rail, two hooks
        box((x + 0.003, 1.58, FZ + 0.03), (x + LW - 0.003, 1.592, BZ - 0.004), lock)
        cyl((x + 0.002, 1.50, FZ + 0.21), (x + LW - 0.002, 1.50, FZ + 0.21), 0.010, metal, 10)
        for hx in (x + 0.14, x + 0.36):
            pipe([(hx, 1.40, BZ - 0.004), (hx, 1.385, BZ - 0.035), (hx, 1.41, BZ - 0.045)], 0.004, metal, 6)
        continue
    locker_door(x, x + LW)
    if i in (0, 2, 3, 5, 8, 9, 11, 13):  # padlocks on the ones in use
        hx, z = x + 0.004 + 0.055 + 0.033, FZ - 0.0145
        box((hx - 0.018, 0.925, z - 0.009), (hx + 0.018, 0.965, z + 0.009), metal if i % 3 else black, 0.003)
        pipe([(hx - 0.011, 0.962, z), (hx - 0.011, 0.992, z), (hx - 0.004, 1.002, z), (hx + 0.004, 1.002, z), (hx + 0.011, 0.992, z), (hx + 0.011, 0.962, z)], 0.003, metal, 6)
nd = locker_door(LX0 + NATHAN * LW, LX0 + (NATHAN + 1) * LW)


def hat(x, y, z, m, a=0.0):
    s = len(PARTS)
    lathe([(0.118, 0), (0.121, 0.012), (0.116, 0.055), (0.098, 0.098), (0.062, 0.128), (0, 0.140), (0, 0.134), (0.058, 0.122), (0.092, 0.094), (0.110, 0.054), (0.115, 0.002)], 0, 0, 0, m, 24, 0.92, 1.12)
    vs = []
    for k in range(13):  # the peak
        t = math.radians(-65 + 130 * k / 12)
        w = 0.055 * math.cos(math.radians(-65 + 130 * k / 12) * 1.25)
        for r in (0, w):
            vs.append((math.sin(t) * (0.112 + r) * 0.95, 0.008 - r * 0.25, math.cos(t) * (0.135 + r)))
    mesh(vs, [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(12)], m, True)
    for sx in (-0.022, 0.0, 0.022):  # ribs over the crown
        pipe([(sx, 0.055, 0.128), (sx, 0.100, 0.106), (sx, 0.130, 0.060), (sx, 0.139, 0.0), (sx, 0.130, -0.060), (sx, 0.100, -0.106)], 0.004, m, 6)
    turn(s, x, z, a, y)


hat(6.15, Y1 + 0.006, 19.72, yellow, math.pi + 0.3)
hat(9.72, Y1 + 0.006, 19.74, offwhite, math.pi - 0.5)
box((10.55, Y1 + 0.006, 19.58), (10.98, Y1 + 0.236, 19.88), carton, 0.003)  # a carton
box((10.56, Y1 + 0.236, 19.725), (10.97, Y1 + 0.2375, 19.735), heat)

# ================================================================ the bench, x 6.5..11.5, z 17.3..17.7, seat 0.45
for z0 in (17.300, 17.437, 17.574):
    box((6.5, 0.412, z0), (11.5, 0.450, z0 + 0.126), ply, 0.006)
    ALONG.add(PARTS[-1].name)
for x in (6.9, 8.25, 9.75, 11.1):
    cyl((x, 0.012, 17.5), (x, 0.40, 17.5), 0.030, steel, 14)
    box((x - 0.09, 0, 17.38), (x + 0.09, 0.012, 17.62), steel, 0.003)
    box((x - 0.03, 0.396, 17.31), (x + 0.03, 0.412, 17.69), steel, 0.003)
    for sx, sz in ((-0.06, 17.41), (0.06, 17.41), (-0.06, 17.59), (0.06, 17.59)):
        cyl((x + sx, 0.012, sz), (x + sx, 0.019, sz), 0.008, metal, 6)


def boot(x, z, a, lean=0.0):
    s = len(PARTS)
    lathe([(0, 0.03), (0.050, 0.03), (0.052, 0.10), (0.050, 0.16), (0.056, 0.225), (0.058, 0.232), (0.052, 0.232), (0.046, 0.16), (0.044, 0.08), (0, 0.08)], 0, 0, 0, case, 14, 0.9, 1.05)
    o = lathe([(0, 0.024), (0.052, 0.024), (0.055, 0.045), (0.050, 0.075), (0.030, 0.100), (0, 0.106)], 0, 0, 0.10, case, 14, 0.92, 1.55)
    lathe([(0, 0), (0.056, 0), (0.058, 0.012), (0.056, 0.027), (0, 0.027)], 0, 0, 0.10, black, 14, 0.95, 1.55)
    lathe([(0, 0), (0.050, 0), (0.052, 0.012), (0.051, 0.032), (0, 0.032)], 0, 0, -0.005, black, 14, 0.95, 1.1)
    for y, zz in ((0.118, 0.055), (0.145, 0.050), (0.172, 0.052), (0.198, 0.056)):
        cyl((-0.026, y, zz), (0.026, y, zz + 0.002), 0.0035, heat, 6)
    turn(s, x, z, a, 0.013)


boot(10.25, 17.42, 0.10)  # under the bench, where nobody walks through them
boot(10.40, 17.44, -0.12)

# ================================================================ the east wall, x 5.07: hooks, vests, hats; z 16.3..18.9
WX = 5.07
box((WX, 1.60, 16.40), (WX + 0.022, 1.72, 18.80), wood, 0.004)
hooks = [16.62 + k * 0.33 for k in range(7)]
for z in hooks:
    box((WX + 0.022, 1.625, z - 0.012), (WX + 0.027, 1.695, z + 0.012), steel)
    pipe([(WX + 0.027, 1.645, z), (WX + 0.075, 1.640, z), (WX + 0.095, 1.672, z)], 0.006, steel, 8)


def hung(z, m, seed):
    """A vest on its hook, its back to the wall: shoulders, arm holes, a front open in a V and closed by a zip, two
    reflective bands and one over each shoulder. Bands go by the grid's rows and columns, so they follow the folds."""
    rnd = random.Random(seed)
    ph = [rnd.uniform(0, 6.28) for _ in range(3)]
    R = 30
    lerp = lambda t, pts: next((y0 + (y1 - y0) * (0.5 - 0.5 * math.cos(math.pi * (t - t0) / (t1 - t0))) for (t0, y0), (t1, y1) in zip(pts, pts[1:]) if t <= t1), pts[-1][1])
    outer = lambda t: lerp(t, [(0, 0.160), (0.10, 0.150), (0.24, 0.142), (0.36, 0.205), (0.45, 0.222), (1, 0.212)])
    neck = lambda t: lerp(t, [(0, 0.070), (0.06, 0.066), (0.34, 0.004), (1, 0.003)])

    def at(w, t, front):
        fold = (math.sin(w * 30 + ph[0]) * 0.6 + math.sin(w * 53 + ph[1]) * 0.35) * 0.013 * (0.15 + t)
        k = min(1, abs(w) / 0.22)
        x = WX + 0.066 + (0.026 * (1 - k * k) * min(1, 0.25 + t * 2.5) + fold if front else -0.022 * (1 - k * k) * min(1, 0.25 + t * 2) + fold * 0.3)
        y = 1.662 - 0.30 * max(0, abs(w) - 0.05) * (1 - t) ** 2 - t * 0.64 + 0.008 * math.sin(w * 22 + ph[2]) * t
        return (max(WX + 0.028, x), y, z + w)

    def panel(lo, hi, front, C):
        vs = [at(lo(j / R) + (hi(j / R) - lo(j / R)) * i / C, j / R, front) for j in range(R + 1) for i in range(C + 1)]
        w = C + 1
        fs = [(j * w + i, j * w + i + 1, j * w + w + i + 1, j * w + w + i) for j in range(R) for i in range(C)]
        o = mesh(vs, fs, m, True)
        o.data.materials.append(band)
        for p in o.data.polygons:
            j, i = divmod(p.index, C)
            p.material_index = int(j in (16, 17, 23, 24) or (front and j < 16 and (i if lo is neck else C - 1 - i) in (6, 7, 8)))
        so = o.modifiers.new('cloth', 'SOLIDIFY')  # both sides seen, an edge to the cloth
        so.thickness = 0.003
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        o.modifiers.clear()
        o.data = me
    panel(lambda t: -outer(t), outer, False, 24)
    panel(neck, outer, True, 14)
    panel(lambda t: -outer(t), lambda t: -neck(t), True, 14)
    pipe([at(0, 0.36 + 0.064 * k, True) for k in range(11)], 0.0035, black, 6)  # the zip
    pipe([(WX + 0.045, 1.655, z - 0.03), (WX + 0.083, 1.652, z), (WX + 0.045, 1.655, z + 0.03)], 0.004, black, 6)  # its loop


hung(hooks[0], vest, 1)
hung(hooks[1] + 0.13, vest, 2)
hung(hooks[4], vest, 5)
hat(WX + 0.115, 1.585, hooks[6], yellow, math.pi / 2)
box((WX, 1.98, 17.05), (WX + 0.24, 2.0, 18.75), wood, 0.003)  # the shelf over them
for z in (17.2, 18.6):
    box((WX, 1.80, z - 0.012), (WX + 0.004, 1.98, z + 0.012), steel)
    cyl((WX + 0.004, 1.82, z), (WX + 0.20, 1.975, z), 0.006, steel, 8)
hat(WX + 0.13, 2.0, 17.35, offwhite, 1.2)
hat(WX + 0.13, 2.0, 17.72, yellow, 1.9)
hat(WX + 0.13, 2.0, 18.42, yellow, 1.5)

# ================================================================ the coffee corner, x 5.07..5.62, z 14.12..15.32
CX = 5.60
box((WX, 0.08, 14.12), (CX - 0.02, 0.86, 15.30), heat, 0.003)
box((WX, 0, 14.14), (CX - 0.07, 0.08, 15.28), steel)
box((WX, 0.86, 14.10), (CX, 0.895, 15.32), wood, 0.005)
box((WX, 0.895, 14.10), (WX + 0.015, 0.97, 15.32), wood, 0.003)
for z0, z1, hz in ((14.135, 14.703, 14.66), (14.717, 15.285, 14.76)):
    box((CX - 0.02, 0.10, z0), (CX - 0.002, 0.845, z1), heat, 0.004)
    cyl((CX + 0.022, 0.66, hz), (CX + 0.022, 0.78, hz), 0.005, metal, 8)
    for y in (0.66, 0.78):
        cyl((CX - 0.002, y, hz), (CX + 0.022, y, hz), 0.0045, metal, 6)
T = 0.895
# the machine: a base with its plate, a column, the head with the basket under it; its face to +x
mz = 14.55
box((5.12, T, mz - 0.10), (5.50, T + 0.045, mz + 0.10), case, 0.006)
cyl((5.41, T + 0.045, mz), (5.41, T + 0.050, mz), 0.070, black, 24)
box((5.12, T + 0.045, mz - 0.10), (5.25, T + 0.40, mz + 0.10), case, 0.006)
box((5.12, T + 0.31, mz - 0.10), (5.50, T + 0.43, mz + 0.10), metal, 0.008)
lathe([(0, 0), (0.040, 0), (0.072, 0.075), (0.072, 0.080), (0, 0.080)], 5.41, T + 0.232, mz, case, 20)
box((5.478, T + 0.245, mz - 0.012), (5.545, T + 0.275, mz + 0.012), black, 0.004)
card((5.5015, T + 0.405, mz + 0.045), (0, 0, -0.09), (0, -0.030, 0), (384, 704, 575, 767))
for k, m in ((-0.07, red), (0.07, black)):
    box((5.499, T + 0.345, mz + k - 0.009), (5.505, T + 0.375, mz + k + 0.009), m, 0.001)
glass = bpy.data.materials.new('break_glass')
glass.use_nodes = True
_b = glass.node_tree.nodes['Principled BSDF']
_b.inputs['Base Color'].default_value = (0.55, 0.60, 0.60, 1)
_b.inputs['Roughness'].default_value = 0.08
_b.inputs['Alpha'].default_value = 0.28
glass.surface_render_method = 'BLENDED'
lathe([(0, 0), (0.060, 0), (0.074, 0.020), (0.074, 0.060), (0.052, 0.115), (0.050, 0.130)], 5.41, T + 0.052, mz, glass, 24)
lathe([(0, 0.003), (0.057, 0.003), (0.071, 0.020), (0.0715, 0.048), (0, 0.048)], 5.41, T + 0.052, mz, coffee, 24)
lathe([(0.0515, 0.112), (0.056, 0.114), (0.056, 0.128), (0.051, 0.130)], 5.41, T + 0.052, mz, black, 24)
lathe([(0, 0.128), (0.051, 0.128), (0.047, 0.138), (0, 0.140)], 5.41, T + 0.052, mz, black, 24)
pipe([(5.463, T + 0.172, mz), (5.525, T + 0.170, mz), (5.535, T + 0.150, mz), (5.525, T + 0.085, mz)], 0.0085, black, 8)
pipe([(WX + 0.05, T + 0.05, mz + 0.05), (WX + 0.03, T + 0.02, mz + 0.16), (WX + 0.02, T + 0.10, mz + 0.22), (WX + 0.012, 1.13, mz + 0.24)], 0.004, black, 6)
box((WX, 1.10, mz + 0.205), (WX + 0.008, 1.21, mz + 0.275), white, 0.002)
box((WX + 0.008, 1.115, mz + 0.222), (WX + 0.028, 1.15, mz + 0.258), black, 0.003)
# cups, sugar, the coffee's carton, filters, a tray with spoons
for k in range(9):
    lathe([(0.0275, 0), (0.0385, 0.088), (0.0395, 0.090), (0.0375, 0.088), (0.0265, 0.002)], 5.22, T + 0.001 + k * 0.0115, 14.83, white, 16)
lathe([(0, 0), (0.044, 0), (0.046, 0.004), (0.046, 0.105), (0.040, 0.118), (0, 0.118)], 5.24, T, 15.06, white, 20)
lathe([(0.042, 0.112), (0.045, 0.112), (0.045, 0.130), (0, 0.133)], 5.24, T, 15.06, metal, 20)
card((5.2875, T + 0.080, 15.088), (0, 0, -0.056), (0, -0.030, 0), (576, 704, 703, 767))
box((5.11, T, 15.15), (5.21, T + 0.165, 15.29), wood, 0.002)
card((5.2106, T + 0.160, 15.288), (0, 0, -0.136), (0, -0.155, 0), (704, 704, 895, 831))
box((5.11, T, 14.16), (5.27, T + 0.055, 14.36), ply, 0.002)
card((5.2706, T + 0.050, 14.355), (0, 0, -0.19), (0, -0.045, 0), (512, 768, 703, 863))
mug(5.47, T, 15.02, white, 0.6)
mug(5.44, T, 15.17, red, -1.1)
mug(5.50, T, 14.28, case, 2.4)
# the bin beside it
lathe([(0, 0), (0.135, 0), (0.165, 0.50), (0.170, 0.505), (0.170, 0.520), (0.160, 0.520), (0.158, 0.50), (0.130, 0.012), (0, 0.012)], 5.30, 0.013, 15.60, steel, 24)
lathe([(0, 0.40), (0.08, 0.44), (0.15, 0.42), (0.153, 0.43)], 5.30, 0.013, 15.60, black, 16)


# ================================================================ the table, x 12.9..14.6, z 14.6..16.0, top 0.75; four chairs
box((12.9, 0.722, 14.62), (14.6, 0.75, 15.98), lam, 0.006)
box((12.897, 0.724, 14.617), (14.603, 0.746, 15.983), metal, 0.003)
box((13.0, 0.66, 14.72), (14.5, 0.722, 14.74), steel)
box((13.0, 0.66, 15.86), (14.5, 0.722, 15.88), steel)
box((13.0, 0.66, 14.74), (13.02, 0.722, 15.86), steel)
box((14.48, 0.66, 14.74), (14.5, 0.722, 15.86), steel)
for x in (13.01, 14.49):
    for z in (14.73, 15.87):
        cyl((x, 0.0, z), (x, 0.722, z), 0.019, metal, 12)
        cyl((x, 0.0, z), (x, 0.028, z), 0.024, black, 12)


def chair(x, z, ry):
    """A stacking chair, its front to +z: bent plywood on a tube frame."""
    s = len(PARTS)
    for sx in (-1, 1):
        pipe([(sx * 0.20, 0.012, 0.21), (sx * 0.185, 0.43, 0.17), (sx * 0.185, 0.435, -0.14)], 0.0105, metal, 8)
        pipe([(sx * 0.205, 0.012, -0.24), (sx * 0.185, 0.435, -0.15), (sx * 0.185, 0.60, -0.185), (sx * 0.180, 0.79, -0.225)], 0.0105, metal, 8)
        for zz in (0.21, -0.24):
            cyl((sx * (0.20 if zz > 0 else 0.205), 0, zz), (sx * (0.20 if zz > 0 else 0.205), 0.03, zz), 0.014, black, 8)
    cyl((-0.185, 0.432, 0.10), (0.185, 0.432, 0.10), 0.009, metal, 8)
    cyl((-0.185, 0.432, -0.12), (0.185, 0.432, -0.12), 0.009, metal, 8)

    def slab(f, nu, nv, t):  # a bent sheet: f(u, v) -> middle point, thickened by t along its normal
        P = [[np.array(f(i / nu * 2 - 1, j / nv * 2 - 1)) for i in range(nu + 1)] for j in range(nv + 1)]
        top, bot = [], []
        for j in range(nv + 1):
            for i in range(nu + 1):
                du = P[j][min(nu, i + 1)] - P[j][max(0, i - 1)]
                dv = P[min(nv, j + 1)][i] - P[max(0, j - 1)][i]
                n = np.cross(dv, du)
                n = n / np.linalg.norm(n)
                top.append(tuple(P[j][i] + n * t / 2))
                bot.append(tuple(P[j][i] - n * t / 2))
        w, n = nu + 1, len(top)
        fs = []
        for j in range(nv):
            for i in range(nu):
                a = j * w + i
                fs += [(a, a + 1, a + w + 1, a + w), (n + a, n + a + w, n + a + w + 1, n + a + 1)]
        ring = [i for i in range(w)] + [j * w + nu for j in range(1, nv + 1)] + [nv * w + i for i in range(nu - 1, -1, -1)] + [j * w for j in range(nv - 1, 0, -1)]
        fs += [(a, b, n + b, n + a) for a, b in zip(ring, ring[1:] + ring[:1])]
        o = mesh(top + bot, fs, ply, True)
        for p in o.data.polygons:
            p.use_smooth = p.index < 2 * nu * nv

    def corner(u, v):  # rounds a sheet's corners
        k = max(0, abs(u) + abs(v) - 1.55) * 0.35
        return u * (1 - k), v * (1 - k)

    def seat(u, v):
        u, v = corner(u, v)
        return (u * 0.205, 0.452 + 0.012 * u * u - 0.006 * (1 - v * v) - (0.03 * (v - 0.7) ** 2 / 0.09 if v > 0.7 else 0), v * 0.20 + 0.01)

    def rest(u, v):
        u, v = corner(u, v)
        return (u * 0.205, 0.715 + v * 0.105, -0.196 - 0.022 * v - 0.020 * (1 - u * u))
    slab(seat, 10, 10, 0.011)
    slab(rest, 10, 6, 0.011)
    turn(s, x, z, ry)


chair(13.35, 16.22, math.pi + 0.06)
chair(14.15, 16.34, math.pi - 0.30)
chair(12.62, 15.25, math.pi / 2 - 0.10)
chair(13.80, 14.50, 0.05)

# on it: the paper, a hand of cards, mugs, a lunch box, a flask, salt and pepper
TT = 0.75
s = len(PARTS)
box((-0.15, 0, -0.19), (0.15, 0.004, 0.19), heat)
card((0.15, 0.0046, 0.19), (-0.30, 0, 0), (0, 0, -0.38), (0, 384, 384, 864))
turn(s, 13.42, 15.68, 0.12, TT)
for k, (x, z, a) in enumerate(((14.02, 15.40, 0.3), (14.10, 15.44, -0.1), (14.18, 15.36, 0.5), (13.92, 15.18, 1.2))):
    s = len(PARTS)
    card((-0.031, 0.001 + k * 0.0004, -0.044), (0.062, 0, 0), (0, 0, 0.088), (708 + 78 * k, 836, 779 + 78 * k, 939))
    turn(s, x, z, a, TT)
box((14.22, TT, 15.13), (14.284, TT + 0.016, 15.218), red, 0.002)  # the rest of the deck
mug(14.30, TT, 15.62, white, 0.9, True)
mug(13.10, TT, 15.05, case, 2.6)
box((13.62, TT, 14.76), (13.90, TT + 0.10, 14.94), red, 0.012)
box((13.615, TT + 0.10, 14.755), (13.905, TT + 0.155, 14.945), red, 0.018)
pipe([(13.70, TT + 0.150, 14.85), (13.70, TT + 0.185, 14.85), (13.82, TT + 0.185, 14.85), (13.82, TT + 0.150, 14.85)], 0.005, metal, 8)
for x in (13.68, 13.84):
    box((x - 0.012, TT + 0.075, 14.943), (x + 0.012, TT + 0.118, 14.949), metal, 0.001)
lathe([(0, 0), (0.042, 0), (0.044, 0.006), (0.044, 0.200), (0.034, 0.222), (0.034, 0.232), (0.037, 0.234), (0.037, 0.290), (0.030, 0.298), (0, 0.298)], 14.08, TT, 14.80, metal, 22)
for x, m in ((13.70, white), (13.76, black)):
    lathe([(0, 0), (0.017, 0), (0.019, 0.004), (0.014, 0.055), (0.015, 0.058), (0.012, 0.072), (0, 0.075)], x, TT, 15.30, m, 12)

# ================================================================ the south wall: a heater under the big window, posters, the extinguisher
for k in range(16):
    x = 11.12 + k * 0.105
    box((x, 0.12, 14.085), (x + 0.085, 0.72, 14.155), heat, 0.014)
for y in (0.19, 0.65):
    cyl((11.12, y, 14.12), (12.79, y, 14.12), 0.020, heat, 10)
for x in (11.3, 12.6):
    box((x - 0.012, 0.0, 14.09), (x + 0.012, 0.13, 14.15), steel)
pipe([(12.79, 0.19, 14.12), (12.86, 0.19, 14.12), (12.86, 0.014, 14.12)], 0.011, metal, 8)
cyl((12.79, 0.65, 14.12), (12.86, 0.65, 14.12), 0.018, metal, 10)
SZ = 14.0745
# facing north off the south wall: the reader looks south, west is on the right hand
card((10.02, 1.98, SZ), (0.44, 0, 0), (0, -0.66, 0), (0, 0, 256, 384))
card((13.50, 2.02, SZ), (0.42, 0, 0), (0, -0.63, 0), (768, 0, 1024, 384))
card((7.32, 1.98, SZ), (0.44, 0, 0), (0, -0.66, 0), (256, 0, 512, 384))
ex = 8.12
lathe([(0, 0), (0.060, 0), (0.066, 0.010), (0.066, 0.36), (0.050, 0.41), (0.022, 0.425), (0.022, 0.45), (0, 0.45)], ex, 0.62, 14.165, red, 22)
box((ex - 0.018, 1.065, 14.14), (ex + 0.018, 1.10, 14.19), metal, 0.003)
box((ex - 0.008, 1.10, 14.15), (ex + 0.008, 1.112, 14.285), black, 0.002)
box((ex - 0.008, 1.075, 14.19), (ex + 0.008, 1.087, 14.27), black, 0.002)
pipe([(ex + 0.018, 1.08, 14.165), (ex + 0.075, 1.06, 14.17), (ex + 0.085, 0.90, 14.18), (ex + 0.080, 0.74, 14.18)], 0.009, black, 8)
box((ex - 0.035, 0.98, 14.07), (ex + 0.035, 1.02, 14.105), steel)
box((ex - 0.070, 0.80, 14.07), (ex + 0.070, 0.83, 14.10), steel)
# the mat inside, past the door's swing (its leaf clears the floor by less than the mat's height)
box((8.35, 0.013, 15.08), (9.65, 0.022, 15.84), black, 0.003)
for k in range(24):
    box((8.39, 0.022, 15.105 + k * 0.030), (9.61, 0.0245, 15.117 + k * 0.030), case)
# the switch by the door
box((9.66, 1.10, 14.07), (9.74, 1.22, 14.078), white, 0.002)
box((9.692, 1.145, 14.078), (9.708, 1.175, 14.086), white, 0.001)

# ================================================================ the partition's faces: a pin board on the toilet's south wall (z 16.93, facing south)
PZ = 16.93
box((12.95, 1.10, PZ - 0.018), (14.35, 1.95, PZ), ply)
for a, b in (((12.93, 1.08), (14.37, 1.10)), ((12.93, 1.95), (14.37, 1.97)), ((12.93, 1.10), (12.95, 1.95)), ((14.35, 1.10), (14.37, 1.95))):
    box((a[0], a[1], PZ - 0.026), (b[0], b[1], PZ), wood)
for o_, w, h_, px, a in (((14.22, 1.88), 0.40, 0.50, (384, 384, 640, 704), 0.0), ((13.74, 1.86), 0.27, 0.45, (640, 384, 832, 704), 0.02), ((13.40, 1.82), 0.27, 0.45, (832, 384, 1024, 704), -0.03)):
    card((o_[0], o_[1], PZ - 0.0190), (-w, a * w, 0), (-a * h_, -h_, 0), px)
    cyl((o_[0] - w / 2, o_[1] - 0.02, PZ - 0.019), (o_[0] - w / 2, o_[1] - 0.02, PZ - 0.028), 0.006, red, 8)
WW = 14.9255  # the west wall's face
card((WW, 1.98, 15.05), (0, 0, 0.44), (0, -0.66, 0), (512, 0, 768, 384))
box((WW - 0.11, 1.35, 16.25), (WW + 0.003, 1.72, 16.55), white, 0.006)  # the first aid box
card((WW - 0.1106, 1.64, 16.31), (0, 0, 0.18), (0, -0.18, 0), (384, 768, 512, 896))

# ================================================================ the ceiling's two fluorescent fittings, off
for x in (7.6, 11.4):
    box((x - 0.62, 2.63, 16.12), (x + 0.62, 2.69, 16.28), white, 0.005)
    box((x - 0.62, 2.555, 16.17), (x - 0.585, 2.63, 16.23), white, 0.003)
    box((x + 0.585, 2.555, 16.17), (x + 0.62, 2.63, 16.23), white, 0.003)
    mesh([(x - 0.585, 2.628, 16.13), (x + 0.585, 2.628, 16.13), (x + 0.585, 2.595, 16.2), (x - 0.585, 2.595, 16.2), (x - 0.585, 2.628, 16.27), (x + 0.585, 2.628, 16.27)], [(0, 1, 2, 3), (3, 2, 5, 4)], white)
    for z in (16.155, 16.245):
        cyl((x - 0.585, 2.578, z), (x + 0.585, 2.578, z), 0.013, tube, 12)
        for e in (x - 0.585, x + 0.550):
            cyl((e, 2.578, z), (e + 0.035, 2.578, z), 0.0138, metal, 12)
pipe([(8.22, 2.675, 16.2), (10.78, 2.675, 16.2)], 0.010, steel, 8)
pipe([(9.70, 1.22, 14.082), (9.70, 2.675, 14.082), (9.70, 2.675, 16.2)], 0.009, steel, 8)

# ================================================================ the toilet, x 12.67..14.93, z 17.07..19.93
# the bowl against the west wall, its front to the east
bz = 17.62
box((14.72, 0.40, bz - 0.21), (14.915, 0.76, bz + 0.21), white, 0.016)
box((14.71, 0.76, bz - 0.22), (14.92, 0.79, bz + 0.22), white, 0.010)
cyl((14.712, 0.70, bz + 0.15), (14.695, 0.70, bz + 0.15), 0.011, metal, 10)
box((14.688, 0.692, bz + 0.075), (14.697, 0.708, bz + 0.16), metal, 0.002)
lathe([(0, 0), (0.115, 0), (0.118, 0.02), (0.095, 0.09), (0.100, 0.20), (0.165, 0.33), (0.182, 0.375), (0.182, 0.390), (0.140, 0.390), (0.120, 0.33), (0.060, 0.22), (0, 0.205)], 14.46, 0.013, bz, white, 28, 1.32, 1.0)
box((14.56, 0.013, bz - 0.095), (14.88, 0.36, bz + 0.095), white, 0.02)
box((14.60, 0.33, bz - 0.175), (14.80, 0.403, bz + 0.175), white, 0.02)
cyl((14.46, 0.262, bz), (14.46, 0.264, bz), 0.079, tube, 20)
lathe([(0.118, 0), (0.186, 0), (0.189, 0.008), (0.184, 0.017), (0.124, 0.017), (0.118, 0.010), (0.118, 0)], 14.46, 0.404, bz, case, 28, 1.32, 1.0)
s = len(PARTS)  # the lid, up against the tank
lathe([(0, 0), (0.186, 0), (0.188, 0.006), (0.180, 0.014), (0, 0.016)], 0, 0, 0, case, 28, 1.32, 1.0)
M = Matrix.Translation(g(14.690, 0.640, bz)) @ Matrix.Rotation(math.radians(-86), 4, 'Y')
for o in PARTS[s:]:
    o.data.transform(M)
pipe([(14.90, 0.18, bz + 0.17), (14.86, 0.18, bz + 0.17), (14.86, 0.40, bz + 0.17)], 0.007, metal, 8)
# the roll on the south wall
rx = 14.18
for sx in (-1, 1):
    box((rx + sx * 0.068 - 0.003, 0.70, 17.07), (rx + sx * 0.068 + 0.003, 0.75, 17.155), metal, 0.001)
lathe([(0.020, 0), (0.052, 0), (0.052, 0.10), (0.020, 0.10), (0.020, 0)], 0, 0, 0, white, 20)
o = PARTS[-1]
o.data.transform(Matrix.Translation(g(rx - 0.05, 0.72, 17.135)) @ Matrix.Rotation(math.pi / 2, 4, 'Y'))
cyl((rx - 0.07, 0.72, 17.135), (rx + 0.07, 0.72, 17.135), 0.006, metal, 8)
# the basin on the west wall, its trap, taps, a steel mirror over it
wz = 19.08
lathe([(0, 0), (0.075, 0), (0.17, 0.05), (0.232, 0.135), (0.238, 0.155), (0.232, 0.160), (0.205, 0.158), (0.150, 0.075), (0.060, 0.035), (0, 0.032)], 14.665, 0.68, wz, white, 30, 0.92, 1.06)
box((14.80, 0.72, wz - 0.24), (14.925, 0.845, wz + 0.24), white, 0.014)
cyl((14.665, 0.7125, wz), (14.665, 0.7145, wz), 0.020, metal, 14)
for k, m in ((-0.10, metal), (0.10, metal)):
    cyl((14.86, 0.845, wz + k), (14.86, 0.885, wz + k), 0.013, metal, 12)
    lathe([(0, 0), (0.026, 0), (0.028, 0.006), (0.024, 0.016), (0, 0.020)], 14.86, 0.885, wz + k, metal, 8)
pipe([(14.86, 0.845, wz), (14.86, 0.925, wz), (14.82, 0.945, wz), (14.745, 0.935, wz), (14.735, 0.905, wz)], 0.0105, metal, 10)
pipe([(14.665, 0.69, wz), (14.665, 0.52, wz), (14.70, 0.485, wz), (14.75, 0.52, wz), (14.75, 0.56, wz), (14.80, 0.58, wz), (14.925, 0.58, wz)], 0.017, metal, 10)
for k in (-0.10, 0.10):
    pipe([(14.86, 0.72, wz + k), (14.86, 0.36, wz + k), (14.925, 0.36, wz + k)], 0.007, metal, 8)
mirror = mat('break_mirror', (0.40, 0.43, 0.43), 0.22, 0.4)
box((14.912, 1.18, wz - 0.22), (14.922, 1.78, wz + 0.22), mirror)
for a, b in (((1.165, -0.235), (1.18, 0.235)), ((1.78, -0.235), (1.795, 0.235)), ((1.18, -0.235), (1.78, -0.22)), ((1.18, 0.22), (1.78, 0.235))):
    box((14.905, a[0], wz + a[1]), (14.926, b[0], wz + b[1]), metal, 0.002)
# paper towels on the north wall, a bin under them, soap by the taps
box((14.10, 1.22, 19.80), (14.38, 1.58, 19.928), metal, 0.008)
box((14.13, 1.212, 19.83), (14.35, 1.221, 19.90), dark)
box((14.135, 1.155, 19.862), (14.345, 1.215, 19.864), white)
lathe([(0, 0), (0.105, 0), (0.125, 0.33), (0.129, 0.334), (0.125, 0.338), (0.120, 0.33), (0.100, 0.010), (0, 0.010)], 14.26, 0.013, 19.74, steel, 20)
lathe([(0, 0), (0.024, 0), (0.026, 0.004), (0.026, 0.075), (0.014, 0.092), (0.010, 0.094), (0.010, 0.112), (0, 0.112)], 14.865, 0.845, wz + 0.19, heat, 14)
lathe([(0.10, 0), (0.092, -0.05), (0.05, -0.085), (0, -0.095)], 13.65, 2.665, 18.5, tube, 20)
lathe([(0, 0.022), (0.108, 0.022), (0.108, 0), (0.098, -0.004)], 13.65, 2.665, 18.5, white, 20)
box((12.665, 1.10, 18.52), (12.674, 1.22, 18.60), white, 0.002)

# ================================================================ Nathan's door: one mesh, its origin on the hinge line
uv_all(nd)
for o in nd:
    PARTS.remove(o)
for o in bpy.context.scene.objects:
    o.select_set(o in nd)
bpy.context.view_layer.objects.active = nd[0]
bpy.ops.object.join()
door = bpy.context.object
door.name = door.data.name = 'DOOR_NATHAN'
at = Vector(g(LX0 + (NATHAN + 1) * LW - 0.001, 0, FZ - 0.004))
door.data.transform(Matrix.Translation(-at) @ door.matrix_world)
door.matrix_world = Matrix.Translation(at)
export('sawmill_break.glb', 'SAWMILL_BREAK')
