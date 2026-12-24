"""
KREVLIS — the firs round Gravehill Sawmill (2026-12-24, user: the cone trees looked like plain Blender shapes).

1. The picture, src/assets/sawmill/fir.webp (1024 x 1024): four boughs modelled needle by needle here, with the night's
   snow on them, seen from above under an even sky (so it holds colour and the shade between twigs, no light direction);
   the bottom quarter is the trunk's bark (the log piles' bark.webp, Poly Haven pine_bark, CC0).
2. The trees, public/assets/models/fir_trees.glb: three firs 10 m tall (FIR_0..2) and the same three with fewer, larger
   boughs for the ones far off (FIR_FAR_0..2). A bough is that picture on a sheet bent along its stem and folded down
   either side of it. Trunk and boughs are one mesh with one material, so each kind is drawn in one call (sawmill.ts).

  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -P art/blender/props/fir_trees.py
Then: python art/blender/props/fir_atlas.py
"""
import bpy
import math
import os
import random
import tempfile
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
TMP = os.path.join(tempfile.gettempdir(), 'krevlis_fir')
os.makedirs(TMP, exist_ok=True)
ASPECT = 0.75  # a bough picture: 1 long, 0.75 wide


def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)


def colour(name, c, rough=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*c, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Specular IOR Level'].default_value = 0.0
    return m


def add(name, vs, fs, mats, idx=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(vs, [], fs)
    for m in mats:
        me.materials.append(m)
    if idx:
        me.polygons.foreach_set('material_index', idx)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


# ================================================================ 1. the boughs
def bough(seed, snowy):
    clear()
    rnd = random.Random(seed)
    greens = [colour(f'n{i}', c) for i, c in enumerate([(0.030, 0.062, 0.036), (0.040, 0.080, 0.044), (0.055, 0.095, 0.050), (0.060, 0.070, 0.036)])]
    wood = colour('w', (0.085, 0.058, 0.040))
    white = colour('s', (0.62, 0.66, 0.70))
    vs, fs, mi = [], [], []
    lumps = []

    def twig(a, b, r0, r1):
        d = (b - a).normalized()
        s = d.cross(Vector((0, 0, 1))).normalized()
        n = len(vs)
        vs.extend([a - s * r0, a + s * r0, b + s * r1, b - s * r1])
        fs.append((n, n + 1, n + 2, n + 3))
        mi.append(4)

    def needles(a, b, size):
        d = b - a
        ln = d.length
        d.normalize()
        s = d.cross(Vector((0, 0, 1))).normalized()
        k = int(ln / 0.0021)
        for i in range(k):
            t = i / k
            p = a.lerp(b, t)
            roll = rnd.uniform(-1.25, 1.25) + (math.pi if rnd.random() < 0.5 else 0)
            side = s * math.cos(roll) + Vector((0, 0, 1)) * abs(math.sin(roll)) * 0.8
            q = (d * rnd.uniform(0.55, 0.95) + side).normalized()
            l = size * rnd.uniform(0.75, 1.15) * (0.75 if t > 0.94 else 1)
            w = q.cross(Vector((0, 0, 1)))
            w = (w.normalized() if w.length > 1e-3 else s) * 0.00135
            n = len(vs)
            vs.extend([p - w, p + w, p + q * l + w * 0.4, p + q * l - w * 0.4])
            fs.append((n, n + 1, n + 2, n + 3))
            mi.append(rnd.choice((0, 0, 1, 1, 2, 3)) if t < 0.85 else rnd.choice((1, 2, 2)))
        # snow lies in lengths along the twig, with gaps
        t = rnd.uniform(0, 0.3)
        while t < 1:
            run = rnd.uniform(0.08, 0.34)
            if rnd.random() < snowy:
                u = t
                while u < min(1, t + run):
                    lumps.append((a.lerp(b, u) + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)) * 0.0022, rnd.uniform(0.0030, 0.0062) * (1.25 - 0.6 * abs(u - t - run / 2) / run)))
                    u += 0.0022 / max(ln, 0.02)
            t += run + rnd.uniform(0.04, 0.2)

    # the stem, a little crooked; side twigs in pairs, longest a third of the way out, each with its own short ones
    stem = [Vector((0.98 * i / 12, 0.012 * math.sin(i * 0.9 + seed), 0.0)) for i in range(13)]
    for i in range(12):
        twig(stem[i], stem[i + 1], 0.0085 * (1 - i / 13), 0.0085 * (1 - (i + 1) / 13))
        if i > 1:
            needles(stem[i], stem[i + 1], 0.019)
    x = 0.07
    while x < 0.95:
        i = min(11, int(x / 0.98 * 12))
        p = stem[i].lerp(stem[i + 1], x / 0.98 * 12 - i)
        for s in (-1, 1):
            if rnd.random() < 0.06:
                continue
            reach = 0.345 * min(1, (x + 0.05) / 0.26) * min(1, (1.02 - x) / 0.62) * rnd.uniform(0.78, 1.06)
            if reach < 0.03:
                continue
            a = math.radians(rnd.uniform(48, 60))
            d = Vector((math.cos(a), s * math.sin(a), rnd.uniform(-0.05, 0.05)))
            m = p + d * reach * 0.55
            q = m + (d + Vector((0.25, 0, 0))).normalized() * reach * 0.45
            q.y = max(-0.365, min(0.365, q.y))
            twig(p, m, 0.0038, 0.0028)
            twig(m, q, 0.0028, 0.0014)
            needles(p.lerp(m, 0.1), m, 0.018)
            needles(m, q, 0.018)
            v = 0.2
            while v < 0.9:
                c = p.lerp(q, v)
                for s2 in (-1, 1):
                    l2 = reach * 0.42 * (1 - v * 0.75) * rnd.uniform(0.6, 1.1)
                    if l2 < 0.018 or rnd.random() < 0.12:
                        continue
                    a2 = math.atan2(s * math.sin(a), math.cos(a)) + s2 * math.radians(rnd.uniform(38, 52))
                    e = c + Vector((math.cos(a2), math.sin(a2), rnd.uniform(-0.1, 0.05))) * l2
                    e.y = max(-0.37, min(0.37, e.y))
                    twig(c, e, 0.0018, 0.001)
                    needles(c, e, 0.0165)
                v += rnd.uniform(0.13, 0.2)
        x += rnd.uniform(0.042, 0.062)
    add('needles', vs, fs, [*greens, wood], mi)
    # the snow: soft flat lumps run together
    sv, sf = [], []
    for c, rad in lumps:
        n = len(sv)
        k = 7
        sv.append(c + Vector((0, 0, 0.022 + rad * 0.5)))
        off = rnd.random() * 6
        for j in range(k):
            t = off + j * 2 * math.pi / k
            rr = rad * rnd.uniform(0.8, 1.2)
            sv.append(c + Vector((math.cos(t) * rr, math.sin(t) * rr, 0.014)))
        sf += [(n, n + 1 + j, n + 1 + (j + 1) % k) for j in range(k)]
    if sv:
        o = add('snow', sv, sf, [white])
        for p in o.data.polygons:
            p.use_smooth = True


sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.samples = 24
sc.cycles.use_denoising = False
sc.render.film_transparent = True
sc.view_settings.view_transform = 'Standard'
sc.render.resolution_x, sc.render.resolution_y = 1024, 768
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
w = bpy.data.worlds.new('even')
w.use_nodes = True
next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs['Color'].default_value = (1, 1, 1, 1)
sc.world = w
if not os.environ.get('FIR_MESH_ONLY'):
    for i, snowy in enumerate((0.16, 0.30, 0.42, 0.24)):
        bough(11 + i, snowy)
        c = bpy.data.cameras.new('c')
        c.type = 'ORTHO'
        c.ortho_scale = 1.0
        o = bpy.data.objects.new('c', c)
        o.location = (0.5, 0, 2)
        sc.collection.objects.link(o)
        sc.camera = o
        sc.render.filepath = os.path.join(TMP, f'bough{i}.png')
        bpy.ops.render.render(write_still=True)
        print('[fir] bough', i)

# ================================================================ 2. the trees (Blender space: z up)
clear()
H = 10.0


def tree(name, seed, far):
    rnd = random.Random(seed)
    vs, fs, uv, nrm, col = [], [], [], [], []
    lean = Vector((rnd.uniform(-0.15, 0.15), rnd.uniform(-0.15, 0.15), 0))
    axis = lambda z: lean * (z / H) ** 2 + Vector((0, 0, z))
    # the trunk, flared at the foot; the bark strip is the picture's bottom quarter
    sides = 5 if far else 9
    rings = [0, 3, 9.6] if far else [0, 0.25, 1.2, 2.6, 4.4, 6.6, 9.6]
    rad = lambda z: 0.165 * (1 - z / 10.1) + 0.012 + 0.10 * math.exp(-z * 5)
    for j in range(len(rings) - 1):
        for i in range(sides):
            n = len(vs)
            for z, v in ((rings[j], j % 2), (rings[j + 1], (j + 1) % 2)):
                for k in (i, i + 1):
                    a = 2 * math.pi * k / sides
                    d = Vector((math.cos(a), math.sin(a), 0))
                    vs.append(axis(z) + d * rad(z) * (1 + 0.12 * math.sin(3 * a + seed) * (z < 1)))
                    uv.append((k / sides, 0.004 + 0.242 * v))
                    nrm.append(d)
                    col.append(0.55 if z > 1.5 else 0.8)
            fs.append((n, n + 1, n + 3, n + 2))

    def bough(z, a, ln, pitch, tile, width):
        """`pitch`: how it leaves the trunk (down is negative); it sags, and its tip lifts again."""
        out = Vector((math.cos(a), math.sin(a), 0))
        side = Vector((-math.sin(a), math.cos(a), 0))
        base = axis(z)
        segs = 2 if far else 3
        fold = math.radians(rnd.uniform(20, 34))
        roll = rnd.uniform(-0.22, 0.22)
        half = ln * ASPECT / 2 * width
        u0, v0 = (tile % 2) * 0.5, 0.25 + (tile // 2) * 0.375
        prev = None
        for s in range(segs + 1):
            t = s / segs
            sag = -0.20 * ln * math.sin(math.pi * min(1, t * 0.9))
            c = base + out * ln * t * math.cos(pitch) + Vector((0, 0, ln * t * math.sin(pitch) + sag + (0.10 * ln * t * t)))
            row = []
            for e in (-1, 0, 1):
                f = fold if e else 0
                p = c + side * e * half * math.cos(f) + Vector((0, 0, -abs(e) * half * math.sin(f) + e * roll * half))
                # shaded as part of the whole crown, not as a sheet: outward and up
                q = p - axis(max(0, z - ln * 0.5))
                p.z = max(p.z, 0.12 + 0.1 * abs(e))  # the lowest lie on the snow, not in it
                row.append(len(vs))
                vs.append(p)
                uv.append((u0 + 0.5 * (0.004 + 0.992 * t), v0 + 0.375 * (0.5 + e * 0.496)))
                nrm.append((q.normalized() + Vector((0, 0, 0.55))).normalized())
                col.append(0.34 + 0.66 * t ** 0.8)  # dark in by the trunk
            if prev:
                for k in (0, 1):
                    fs.append((prev[k], row[k], row[k + 1], prev[k + 1]))
            prev = row

    # whorls, closer together up the tree; crown radius 2 m at the foot of it, fuller below the middle
    z = rnd.uniform(0.95, 1.35)
    turn = rnd.random() * 6
    while z < 9.75:
        k = (z - 0.5) / 9.4
        r = 2.05 * (1 - k) ** 0.86 * min(1, 0.72 + k * 2.2) + 0.10
        n = (6 if k < 0.4 else 5 if k < 0.75 else 4) if far else (7 if k < 0.35 else 6 if k < 0.65 else 5 if k < 0.88 else 4)
        for i in range(n):
            a = turn + 2 * math.pi * i / n + rnd.uniform(-0.28, 0.28)
            ln = r * rnd.uniform(0.80, 1.10)
            pitch = math.radians(-16 + 62 * k ** 1.7 + rnd.uniform(-7, 7))
            bough(z + rnd.uniform(-0.13, 0.13), a, ln, pitch, rnd.choice((0, 1, 2, 3)), (1.4 if far else 1.25) + 0.25 * k)
        turn += 2.4
        z += (0.62 if far else 0.47) * (1 - 0.45 * k) * rnd.uniform(0.9, 1.1)
    for i in range(2 if far else 3):  # the leader
        bough(9.35, i * 2.1, 0.75, math.radians(82), 0, 0.8)

    me = bpy.data.meshes.new(name)
    me.from_pydata(vs, [], fs)
    lay = me.uv_layers.new(name='UVMap')
    for l in me.loops:
        lay.data[l.index].uv = uv[l.vertex_index]
    ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for i, c in enumerate(col):
        ca.data[i].color = (c, c, c, 1)
    me.color_attributes.active_color = ca
    for p in me.polygons:
        p.use_smooth = True
    me.normals_split_custom_set_from_vertices(nrm)
    m = bpy.data.materials.get('fir') or colour('fir', (1, 1, 1))
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    sc.collection.objects.link(o)
    reach = max(math.hypot(v[0], v[1]) for v in vs)
    print(f'[fir] {name}: {sum(len(f) - 2 for f in fs)} tris, reach {reach:.2f}, height {max(v[2] for v in vs):.2f}, lowest {min(v[2] for v in vs):.2f}')


for i in range(3):
    tree(f'FIR_{i}', 40 + i, False)
    tree(f'FIR_FAR_{i}', 40 + i, True)
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, 'public/assets/models/fir_trees.glb'), export_format='GLB', export_yup=True,
                          export_vertex_color='ACTIVE', export_normals=True, export_materials='EXPORT')
