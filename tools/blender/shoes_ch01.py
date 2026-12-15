"""Chapter 1 shoes: Nathan Cole's work boots by the front door and the sneakers he kicked off by the sofa.

Nathan's flat is an American home where shoes stay on indoors: no slippers, no row of shoes at the door.
What is left on the floor is what a man who wears his shoes inside leaves: the work boots he came home
from the mill in, set side by side against the entry wall, and a pair of sneakers he toed off in front of
the sofa to put his feet up (one a little behind and turned from the other).

Each shoe is a real shoe shape, not boxes:
  - sole: a foot-shaped outline (heel cup, pinched medial arch, wide ball, toe point toward the big toe),
    a few mm wider than the upper, flat on the floor at the heel and lifted at the toe (toe spring);
    its top is the insole seen through the opening;
  - upper: lofted over the outline with a rounded-box section, open at the collar, with thickness
    (solidify) and a darker lining; a tongue in the throat and laces across the vamp;
  - left and right: the right shoe is built, the left is its mirror (big toe on the inside of each).
Boots: a high shaft, heel block, darker leather. Sneakers: a thick light midsole, a low collar.

Run headless (writes shoes_ch01.glb into --outdir):
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup --python-exit-code 1 -P tools/blender/shoes_ch01.py -- --outdir public/assets/models

Coordinates: game (x, y, z) in metres, Y up; Blender (x, y, z) = game (x, -z, y). Positions are BEFORE the
2 m widening of the flat (the game moves x < -4.5 west); both pairs stand east of that line.
"""
import bpy
import bmesh
import sys
import math

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUTDIR = argv[argv.index("--outdir") + 1] if "--outdir" in argv else "."

_MATS = {}


def mat(name, rgb, rough=0.85, metal=0.0):
    if name in _MATS:
        return _MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*rgb, 1.0)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    _MATS[name] = m
    return m


# albedo kept dark on purpose: the CCTV pass in the game washes out bright surfaces
BOOT_LEATHER = mat("boot_leather", (0.06, 0.036, 0.021), 0.8)  # worn, oiled-out leather: no glossy flashlight hotspot
BOOT_SOLE = mat("boot_sole", (0.025, 0.022, 0.02), 0.9)
BOOT_LACE = mat("boot_lace", (0.05, 0.04, 0.03), 0.8)
SNEAK_UPPER = mat("sneaker_canvas", (0.16, 0.17, 0.17), 0.9)
SNEAK_TRIM = mat("sneaker_trim", (0.06, 0.065, 0.07), 0.8)
SNEAK_SOLE = mat("sneaker_midsole", (0.36, 0.35, 0.32), 0.8)
SNEAK_LACE = mat("sneaker_lace", (0.3, 0.3, 0.28), 0.9)
LINING = mat("shoe_lining", (0.03, 0.03, 0.03), 0.95)
INSOLE = mat("shoe_insole", (0.06, 0.055, 0.05), 0.95)

# ------------------------------------------------------------------ the foot-shaped outline
# t: 0 at the heel, 1 at the toe. Half-widths as a fraction of half the shoe's width, for a RIGHT shoe:
# medial (big-toe side, -x) and lateral (+x). The medial side pinches at the arch and runs further forward,
# so the toe point sits toward the big toe.
_T = [0.0, 0.015, 0.05, 0.12, 0.25, 0.40, 0.52, 0.64, 0.74, 0.83, 0.90, 0.95, 0.985, 1.0]
_MED = [0.16, 0.46, 0.64, 0.70, 0.68, 0.56, 0.66, 0.86, 0.92, 0.88, 0.78, 0.64, 0.42, 0.20]
_LAT = [0.16, 0.46, 0.64, 0.72, 0.76, 0.78, 0.86, 0.94, 0.90, 0.80, 0.66, 0.50, 0.30, 0.12]


def _interp(xs, ys, x):
    """Catmull-Rom through (xs, ys): a smooth outline from a few stations."""
    if x <= xs[0]:
        return ys[0]
    if x >= xs[-1]:
        return ys[-1]
    i = max(k for k in range(len(xs) - 1) if xs[k] <= x)
    t = (x - xs[i]) / (xs[i + 1] - xs[i])
    p0 = ys[max(i - 1, 0)]
    p1, p2 = ys[i], ys[i + 1]
    p3 = ys[min(i + 2, len(ys) - 1)]
    t2, t3 = t * t, t * t * t
    return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)


def smooth(a, b, x):
    k = min(1.0, max(0.0, (x - a) / (b - a)))
    return k * k * (3 - 2 * k)


class Spec:
    def __init__(self, **kw):
        self.__dict__.update(kw)


BOOT = Spec(
    length=0.305, width=0.112, sole=0.016, heel=0.012, flare=0.004, spring=0.014,
    # upper height above the sole top: shaft to 15.5 cm, vamp 7.5, toe 5
    height=[(0.0, 0.150), (0.30, 0.155), (0.40, 0.150), (0.48, 0.110), (0.58, 0.082), (0.75, 0.062), (0.92, 0.048), (1.0, 0.03)],
    # the foot goes in behind the throat (t < throat): there the upper is only walls, up to the collar line
    throat=0.42, collar=[(0.0, 0.150), (0.2, 0.155), (0.42, 0.148)],
    lace_t=(0.44, 0.62), laces=6, lace_m=BOOT_LACE,
    upper_m=BOOT_LEATHER, sole_m=BOOT_SOLE, trim_m=None, tongue_up=0.008, power=3.2,
)
SNEAKER = Spec(
    length=0.295, width=0.108, sole=0.026, heel=0.004, flare=0.005, spring=0.012,
    height=[(0.0, 0.068), (0.10, 0.066), (0.26, 0.052), (0.40, 0.072), (0.50, 0.074), (0.62, 0.064), (0.78, 0.052), (0.92, 0.04), (1.0, 0.024)],
    throat=0.43, collar=[(0.0, 0.070), (0.12, 0.062), (0.26, 0.046), (0.38, 0.058), (0.43, 0.066)],
    lace_t=(0.44, 0.66), laces=5, lace_m=SNEAK_LACE,
    upper_m=SNEAK_UPPER, sole_m=SNEAK_SOLE, trim_m=SNEAK_TRIM, tongue_up=0.01, power=2.6,
)

NT = 44  # stations along the shoe
NK = 22  # columns across the upper / sole


def _profile(pairs, t):
    xs = [p[0] for p in pairs]
    ys = [p[1] for p in pairs]
    return _interp(xs, ys, t)


def _halfw(spec, t, extra=0.0):
    hw = spec.width / 2
    return hw * _interp(_T, _MED, t) + extra, hw * _interp(_T, _LAT, t) + extra


def _ground(spec, t):
    """Underside height at station t: flat on the floor from the heel to the ball, lifted toward the toe."""
    return spec.spring * smooth(0.72, 1.0, t) ** 1.6


def _sole_top(spec, t):
    # the boot's heel block makes its back taller than its forefoot
    return _ground(spec, t) + spec.sole + spec.heel * (1 - smooth(0.22, 0.34, t))


def _ts():
    # denser at both ends where the outline turns fast
    return [0.5 - 0.5 * math.cos(math.pi * i / (NT - 1)) for i in range(NT)]


def _new_mesh(name, verts, faces, mats, face_mats):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for m in mats:
        ob.data.materials.append(m)
    for p, mi in zip(ob.data.polygons, face_mats):
        p.material_index = mi
    return ob


def build_sole(spec, name):
    """Closed slab: bottom grid, top grid (the insole, material 1) and a side band all round."""
    L = spec.length
    ts = _ts()
    verts, faces, fm = [], [], []
    rows_b, rows_t = [], []
    for t in ts:
        m, l = _halfw(spec, t, spec.flare)
        z = -(L / 2 + spec.flare) + (L + 2 * spec.flare) * t  # flare past heel and toe too
        yb, yt = _ground(spec, t), _sole_top(spec, t)
        rb, rt = [], []
        for j in range(NK + 1):
            x = -m + (m + l) * j / NK
            rb.append(len(verts)); verts.append((x, yb, z))
            rt.append(len(verts)); verts.append((x, yt, z))
        rows_b.append(rb)
        rows_t.append(rt)
    for i in range(NT - 1):
        for j in range(NK):
            faces.append((rows_b[i][j], rows_b[i][j + 1], rows_b[i + 1][j + 1], rows_b[i + 1][j])); fm.append(0)
            faces.append((rows_t[i][j], rows_t[i + 1][j], rows_t[i + 1][j + 1], rows_t[i][j + 1])); fm.append(1)
    # side band: walk the rim (lateral edge heel->toe, toe row, medial edge toe->heel, heel row)
    rim = [(i, NK) for i in range(NT)] + [(NT - 1, j) for j in range(NK - 1, -1, -1)] + \
          [(i, 0) for i in range(NT - 2, -1, -1)] + [(0, j) for j in range(1, NK + 1)]
    for a, b in zip(rim, rim[1:]):
        faces.append((rows_b[a[0]][a[1]], rows_t[a[0]][a[1]], rows_t[b[0]][b[1]], rows_b[b[0]][b[1]])); fm.append(0)
    return _new_mesh(name, verts, faces, [spec.sole_m, INSOLE], fm)


def _band(spec, i, j, ts):
    """Material of an upper face: the sneaker's darker heel tab (round the back, up to the collar) and toe
    bumper (a low band round the toe) are faces of the upper itself, so nothing lies on top of it."""
    if spec.trim_m is None:
        return 0
    t = (ts[i] + ts[i + 1]) / 2
    up = math.sin(math.pi * (j + 0.5) / NK)  # 0 at the sole, 1 on top
    if t < 0.15:
        return 2
    if t > 0.82 and up < 0.55:
        return 2
    return 0


def build_upper(spec, name):
    """Lofted rounded-box section over the outline. In front of the throat it is a closed vamp over the toes;
    behind it only the two quarters (walls) rise, to a smooth collar line, and meet at the heel. Open along
    the bottom: it stands 5 mm down inside the sole."""
    L = spec.length
    ts = _ts()
    verts, faces, fm = [], [], []
    rows = []
    n = spec.power
    M = NK // 2 - 3  # columns 0..M are the medial quarter, NK-M..NK the lateral one
    quarter = [t < spec.throat for t in ts]
    for t, q in zip(ts, quarter):
        m, l = _halfw(spec, t)
        z = -L / 2 + L * t
        y0 = _sole_top(spec, t) - 0.005  # tucked 5 mm into the sole: no gap at the seam, no coplanar faces

        def pt(th, h):
            c, s_ = math.cos(th), math.sin(th)
            hw = m if c < 0 else l
            return (math.copysign(abs(c) ** (2 / n), c) * hw, y0 + h * abs(s_) ** (2 / n), z)

        row = []
        if q:
            col = _profile(spec.collar, t) + 0.005
            h = max(_profile(spec.height, t), col + 0.02)
            cut = math.asin(min(1.0, (col / h) ** (n / 2)))  # angle up from the sole where the wall meets the collar
            for j in range(NK + 1):
                if j <= M:
                    p_ = pt(math.pi - cut * j / M, h)
                elif j >= NK - M:
                    p_ = pt(cut * (NK - j) / M, h)
                else:  # not used by any face (the opening): kept so every row has the same columns
                    a_, b_ = pt(math.pi - cut, h), pt(cut, h)
                    u = (j - M) / (NK - 2 * M)
                    p_ = tuple(a_[k] + (b_[k] - a_[k]) * u for k in range(3))
                row.append(len(verts)); verts.append(p_)
        else:
            h = _profile(spec.height, t)
            for j in range(NK + 1):
                row.append(len(verts)); verts.append(pt(math.pi * (1 - j / NK), h))
        rows.append(row)
    for i in range(NT - 1):
        walls_only = quarter[i]  # the quarters, and the step from the last quarter row onto the vamp
        for j in range(NK):
            if walls_only and M <= j < NK - M:
                continue
            # wound so the normal points out of the shoe: the solidify below then grows inward
            faces.append((rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1])); fm.append(_band(spec, i, j, ts))
    # heel: the back of the two quarters, closed between them up to the collar
    r = rows[0]
    for j in range(M):
        faces.append((r[j], r[j + 1], r[NK - j - 1], r[NK - j])); fm.append(_band(spec, 0, j, ts))
    # toe: the front of the vamp, closed
    r = rows[-1]
    for j in range(NK // 2):
        if j + 1 == NK - j - 1:
            faces.append((r[j + 1], r[j], r[NK - j]))
        else:
            faces.append((r[j + 1], r[j], r[NK - j], r[NK - j - 1]))
        fm.append(_band(spec, NT - 2, j, ts))
    ob = _new_mesh(name, verts, faces, [spec.upper_m, LINING] + ([spec.trim_m, LINING] if spec.trim_m else []), fm)
    sol = ob.modifiers.new("leather", "SOLIDIFY")
    sol.thickness = 0.0035
    sol.offset = -1.0
    sol.material_offset = 1  # outer 0 -> lining 1, trim 2 -> lining 3
    sol.use_even_offset = True
    return ob


def build_tongue(spec, name):
    """A padded tongue rising out of the throat, under the laces."""
    L = spec.length
    t0, t1 = spec.throat - 0.07, spec.lace_t[1] + 0.02
    verts, faces = [], []
    rows = []
    N = 14
    for i in range(N + 1):
        t = t0 + (t1 - t0) * i / N
        m, l = _halfw(spec, t)
        hw = min(m, l) * 0.55
        z = -L / 2 + L * t
        top = _sole_top(spec, t) - 0.005 + _profile(spec.height, max(t, spec.throat))
        y = top + spec.tongue_up * (1 - smooth(spec.throat, t1, t)) - 0.003
        row = []
        for j in range(9):
            u = -1 + 2 * j / 8
            row.append(len(verts)); verts.append((u * hw, y - 0.012 * u * u, z))
        rows.append(row)
    for i in range(N):
        for j in range(8):
            faces.append((rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]))  # normal up
    ob = _new_mesh(name, verts, faces, [spec.upper_m, LINING], [0] * len(faces))
    sol = ob.modifiers.new("pad", "SOLIDIFY")
    sol.thickness = 0.005
    sol.offset = -1.0
    sol.material_offset = 1
    return ob


def build_laces(spec, name):
    """Crossing laces over the vamp: short flat bands from eyelet row to eyelet row."""
    L = spec.length
    verts, faces = [], []
    a, b = spec.lace_t
    for k in range(spec.laces):
        t = a + (b - a) * k / max(1, spec.laces - 1)
        m, l = _halfw(spec, t)
        z = -L / 2 + L * t
        y = _sole_top(spec, t) - 0.005 + _profile(spec.height, t) + 0.0015
        hw = min(m, l) * 0.55
        for s in (-1, 1):  # two diagonals: an X between eyelet rows
            dz = 0.006 * s
            lift = 0.0032 if s > 0 else 0.0  # the second lace crosses over the first
            x0, x1 = -hw, hw
            base = len(verts)
            w = 0.0035
            for x, zz in ((x0, z - dz), (x1, z + dz)):
                verts.append((x, y + lift - 0.006 * (abs(x) / hw), zz - w))
                verts.append((x, y + lift - 0.006 * (abs(x) / hw), zz + w))
            verts_top = [(vx, vy + 0.0025, vz) for (vx, vy, vz) in verts[base:base + 4]]
            verts.extend(verts_top)
            q = base
            faces += [(q, q + 2, q + 3, q + 1), (q + 4, q + 5, q + 7, q + 6), (q, q + 1, q + 5, q + 4),
                      (q + 2, q + 6, q + 7, q + 3), (q, q + 4, q + 6, q + 2), (q + 1, q + 3, q + 7, q + 5)]
    return _new_mesh(name, verts, faces, [spec.lace_m], [0] * len(faces))


# ------------------------------------------------------------------ placing
def place(obs, side, gx, gz, ang, lift=0.0008):
    """Mirror for the left shoe, turn about game Y by ang (toe toward (sin ang, cos ang)), move to (gx, gz),
    and write Blender coordinates. Every piece is baked (modifiers applied) so the floor check is exact."""
    out = []
    for ob in obs:
        bpy.context.view_layer.objects.active = ob
        for o in bpy.context.selected_objects:
            o.select_set(False)
        ob.select_set(True)
        for md in list(ob.modifiers):
            bpy.ops.object.modifier_apply(modifier=md.name)
        me = ob.data
        ca, sa = math.cos(ang), math.sin(ang)
        for v in me.vertices:
            x, y, z = v.co
            if side == "L":
                x = -x
            gx_ = gx + x * ca + z * sa
            gz_ = gz - x * sa + z * ca
            v.co = (gx_, -gz_, y + lift)
        bm = bmesh.new()
        bm.from_mesh(me)
        # grid points left unused by the openings (collar, heel tab) are dropped
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        if side == "L":
            for f in bm.faces:
                f.normal_flip()
        # outer shells only (the solidified lining keeps facing in); the sole is one closed slab
        outer = [f for f in bm.faces if ob.name.endswith("_sole") or f.material_index in (0, 2)]
        bmesh.ops.recalc_face_normals(bm, faces=outer)
        bm.to_mesh(me)
        bm.free()
        me.update()
        for p in me.polygons:
            p.use_smooth = True
        out.append(ob)
    return out


def shoe(spec, kind, side, gx, gz, ang, lift=0.0008):
    tag = f"shoe_{kind}_{side}"
    parts = [build_sole(spec, tag + "_sole"), build_upper(spec, tag + "_upper"),
             build_tongue(spec, tag + "_tongue"), build_laces(spec, tag + "_laces")]
    return place(parts, side, gx, gz, ang, lift)


def clean():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)


def export(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=False, export_yup=True,
                              export_apply=True, export_materials="EXPORT")
    print("wrote", path)


def report():
    """Lowest and highest point of every shoe: the floor check (y must sit on 0..1 mm, never below)."""
    for ob in bpy.data.objects:
        if ob.type != "MESH":
            continue
        ys = [v.co.z for v in ob.data.vertices]
        print(f"{ob.name:28s} y {min(ys):.4f} .. {max(ys):.4f}  verts {len(ys)}")


clean()
# entry: the work boots side by side against the east wall just north of the door, toes to the wall
# (toward +x), clear of the drag trail (it runs west from the doorway further south)
shoe(BOOT, "boot", "R", -1.40, 2.205, math.pi / 2 + 0.04)
shoe(BOOT, "boot", "L", -1.41, 2.345, math.pi / 2 - 0.03)
# living room: sneakers toed off on the rug in front of the sofa's south seat, toes away from the sofa
# (sofa front x -3.63, coffee table from x -3.20, rug x -3.55..-2.10 / z 5.00..6.60), well south of the
# blood at the sofa's north end. They stand on the rug: its border top is 13.5 mm above the floor.
RUG_TOP = 0.0135
shoe(SNEAKER, "sneaker", "R", -3.36, 6.47, math.pi / 2 + 0.18, RUG_TOP + 0.0008)
shoe(SNEAKER, "sneaker", "L", -3.40, 6.25, math.pi / 2 - 0.42, RUG_TOP + 0.0008)
report()
export(OUTDIR.rstrip("/\\") + "/shoes_ch01.glb")
if "--blend" in argv:  # for the QA scripts (blender-asset-qa): keep a .blend of what was exported
    bpy.ops.wm.save_as_mainfile(filepath=argv[argv.index("--blend") + 1])
