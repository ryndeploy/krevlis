"""
KREVLIS — Gravehill Sawmill, the yard and the mill hall (step ⑤; design: 구조도 설계안, 제분소): one GLB,
public/assets/models/sawmill_yard.glb, in the site's own coordinates (src/world/sawmill.ts), so it is placed at 0,0,0.
  a counterbalance forklift between the gate's lane and the logs, x -1.4..-3.2 (its forks to -z), a snowed-in one, parked;
  on the mill hall: the sliding door's hangers, lamps over the door, gutters and downpipes, louvres, a personnel door
  (shut), and the sawdust cyclone at its west end with its pipe from the wall, over the heap;
  in the hall, seen dark through the half-open door: the saw line at z 36, x 16..0 (a roller bed, a log on the carriage,
  the head rig's band-wheel housing) and two posts.
+x is west, +z north. Uses the helpers at the top of station_props.py.

Run (then python tools/pack_models.py):
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -P art/blender/props/sawmill_yard.py
"""
import os
import math
import random

HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'station_props.py'), encoding='utf-8').read()
exec(src[: src.index('# ================================================================ office chair')])
PH.update(yard_paint='weathered_pvc_tank', yard_steel='blue_metal_plate', yard_metal='metal_plate_02', yard_galv='metal_plate_02')
random.seed(11)
reset()
paint = mat('yard_paint', (0.42, 0.21, 0.035), 0.55)
steel = mat('yard_steel', (0.10, 0.11, 0.11), 0.6, 0.3)
metal = mat('yard_metal', (0.40, 0.40, 0.39), 0.4, 0.8)
galv = mat('yard_galv', (0.36, 0.38, 0.38), 0.6, 0.5)
rubber = mat('yard_rubber', (0.022, 0.022, 0.023), 0.9)
seat = mat('yard_seat', (0.03, 0.03, 0.032), 0.7)
snow = mat('yard_snow', (0.60, 0.635, 0.645), 1.0)
lens = mat('yard_lens', (0.55, 0.55, 0.50), 0.25)
red = mat('yard_red', (0.28, 0.02, 0.015), 0.4)
dark = mat('yard_dark', (0.030, 0.032, 0.032), 0.95)
darkwood = mat('yard_darkwood', (0.060, 0.046, 0.032), 0.95)


def poly(pts, x0, x1, m, bevel=0.0):
    """A side outline [(z, y)...] pushed from x0 to x1 (game space)."""
    n = len(pts)
    vs = [g(x0, y, z) for z, y in pts] + [g(x1, y, z) for z, y in pts]
    fs = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    me = bpy.data.meshes.new('poly')
    me.from_pydata(vs, [], fs)
    o = bpy.data.objects.new('poly', me)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    for s in bpy.context.scene.objects:
        s.select_set(s == o)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    if bevel:
        md = o.modifiers.new('b', 'BEVEL')
        md.width, md.segments, md.limit_method, md.angle_limit = bevel, 2, 'ANGLE', math.radians(35)
        bpy.ops.object.modifier_apply(modifier='b')
    me.materials.append(m)
    PARTS.append(o)
    return o


def round_cyl(a, b, r, m, seg=24, bevel=0.0):
    o = cyl(a, b, r, m, seg)
    if bevel:
        bpy.context.view_layer.objects.active = o
        md = o.modifiers.new('b', 'BEVEL')
        md.width, md.segments, md.limit_method, md.angle_limit = bevel, 2, 'ANGLE', math.radians(50)
        bpy.ops.object.modifier_apply(modifier='b')
    for p in o.data.polygons:
        p.use_smooth = len(p.vertices) == 4
    return o


def cone(x, z, y0, y1, r0, r1, m, seg=28):
    bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r0, radius2=r1, depth=y1 - y0, location=g(x, (y0 + y1) / 2, z))
    o = bpy.context.object
    for p in o.data.polygons:
        p.use_smooth = len(p.vertices) == 4
    o.data.materials.append(m)
    PARTS.append(o)
    return o


def drift(x0, x1, z0, z1, y, h, m=snow, n=7):
    """Snow lying on a flat top: a low dome, its edge uneven."""
    vs, fs = [], []
    for j in range(n + 1):
        for i in range(n + 1):
            u, v = i / n, j / n
            e = min(1, 5 * min(u, 1 - u, v, 1 - v))
            k = 0.03 * (1 - e)
            vs.append(g(x0 + (x1 - x0) * u + random.uniform(-k, k), y + h * (math.sin(e * math.pi / 2) ** 0.7) * random.uniform(0.86, 1.0), z0 + (z1 - z0) * v + random.uniform(-k, k)))
    for j in range(n):
        for i in range(n):
            a = j * (n + 1) + i
            fs.append((a, a + n + 1, a + n + 2, a + 1))
    me = bpy.data.meshes.new('snow')
    me.from_pydata(vs, [], fs)
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(m)
    o = bpy.data.objects.new('snow', me)
    bpy.context.scene.collection.objects.link(o)
    if o.data.polygons[0].normal.z < 0:
        me.flip_normals()
    PARTS.append(o)


# ================================================================ the forklift, 2.5 t: 1.16 wide, 2.4 long without its forks
CX = -2.3
X0, X1 = CX - 0.56, CX + 0.56
F, R = 9.95, 11.55  # front (mast, to -z) and rear axles


def wheel(x, z, r, w):
    s = 1 if x > CX else -1
    round_cyl((x - w / 2, r, z), (x + w / 2, r, z), r, rubber, 28, 0.03)
    round_cyl((x + s * (w / 2 - 0.02), r, z), (x + s * (w / 2 + 0.006), r, z), r * 0.56, paint, 20, 0.008)
    round_cyl((x + s * (w / 2), r, z), (x + s * (w / 2 + 0.03), r, z), r * 0.2, steel, 12)
    for i in range(6):
        a = i * math.pi / 3
        y, zz = r + math.sin(a) * r * 0.36, z + math.cos(a) * r * 0.36
        cyl((x + s * (w / 2), y, zz), (x + s * (w / 2 + 0.018), y, zz), 0.012, metal, 6)
    for i in range(20):  # the tread's lugs
        a = i * math.pi / 10
        y, zz = r + math.sin(a) * r, z + math.cos(a) * r
        if y < 0.05:
            continue
        o = box((x - w / 2 + 0.01, y - 0.011, zz - 0.02), (x + w / 2 - 0.01, y + 0.011, zz + 0.02), rubber)
        me, (cx, cy, cz) = o.data, g(x, y, zz)
        for v in me.vertices:  # turned to lie on the tyre
            dy, dz = v.co.y - cy, v.co.z - cz
            t = a - math.pi / 2
            v.co.y = cy + dy * math.cos(t) + dz * math.sin(t) * 1
            v.co.z = cz - dy * math.sin(t) + dz * math.cos(t)


for s in (-1, 1):
    wheel(CX + s * 0.47, F, 0.33, 0.23)
    wheel(CX + s * 0.45, R, 0.27, 0.18)
# frame, floor, the counterweight at the back, the bonnet the seat stands on
box((X0 + 0.14, 0.22, F - 0.2), (X1 - 0.14, 0.50, R + 0.1), steel, 0.01)
poly([(F + 0.36, 0.30), (R - 0.32, 0.30), (R - 0.32, 0.62), (F + 0.72, 0.62), (F + 0.66, 0.56), (F + 0.36, 0.56)], X0, X1, paint, 0.02)
poly([(R - 0.30, 0.62), (R - 0.27, 0.98), (R + 0.34, 0.98), (R + 0.46, 0.86), (R + 0.46, 0.30), (R + 0.36, 0.20), (R + 0.30, 0.20), (R + 0.27, 0.42), (R + 0.14, 0.58), (R - 0.14, 0.58), (R - 0.27, 0.42)], X0, X1, steel, 0.03)
poly([(F + 0.72, 0.60), (F + 0.76, 0.90), (R - 0.24, 0.95), (R - 0.24, 0.60)], X0 + 0.07, X1 - 0.07, paint, 0.03)
for k in range(7):  # the radiator's slots
    box((CX - 0.26, 0.44 + k * 0.055, R + 0.455), (CX + 0.26, 0.465 + k * 0.055, R + 0.463), dark)
box((CX - 0.05, 0.27, R + 0.45), (CX + 0.05, 0.34, R + 0.53), steel, 0.008)  # the towing pin's eye
cyl((CX, 0.24, R + 0.50), (CX, 0.40, R + 0.50), 0.014, metal, 8)
poly([(F + 0.10, 0.50), (F + 0.10, 1.10), (F + 0.17, 1.16), (F + 0.26, 1.12), (F + 0.30, 0.56), (F + 0.30, 0.50)], X0 + 0.1, X1 - 0.1, paint, 0.02)  # the cowl
box((X0 + 0.1, 0.55, F + 0.28), (X1 - 0.1, 0.57, F + 0.76), rubber)
for s in (-1, 1):  # the steps, the mudguards
    box((CX + s * 0.44 - 0.11, 0.33, F + 0.42), (CX + s * 0.44 + 0.13 * s if s > 0 else CX - 0.44 + 0.11, 0.35, F + 0.68), steel, 0.004)
    poly([(F - 0.30, 0.66), (F - 0.24, 0.72), (F + 0.22, 0.72), (F + 0.38, 0.58), (F + 0.38, 0.55), (F + 0.20, 0.69), (F - 0.23, 0.69), (F - 0.30, 0.63)], CX + s * 0.47 - 0.12, CX + s * 0.47 + 0.12, paint)
# seat, wheel, levers
box((CX - 0.24, 0.95, F + 0.86), (CX + 0.24, 1.07, F + 1.32), seat, 0.04)
poly([(F + 1.24, 1.02), (F + 1.33, 1.50), (F + 1.42, 1.50), (F + 1.38, 1.02)], CX - 0.23, CX + 0.23, seat, 0.035)
cyl((CX, 1.02, F + 0.24), (CX, 1.27, F + 0.48), 0.022, steel, 10)
C = np.array([CX, 1.28, F + 0.49])
ax = np.array([0, 0.72, 0.69])
u = np.array([1.0, 0, 0])
v = np.cross(ax, u)
rim = [C + 0.16 * (math.cos(a) * u + math.sin(a) * v) for a in (2 * math.pi * i / 18 for i in range(19))]
for a, b in zip(rim, rim[1:]):
    cyl(a, b, 0.013, seat, 7)
for i in (0, 6, 12):
    cyl(C, rim[i], 0.009, steel, 6)
for k in range(3):
    x = CX - 0.24 - k * 0.055
    cyl((x, 1.08, F + 0.22), (x, 1.27, F + 0.32), 0.007, metal, 6)
    round_cyl((x, 1.265, F + 0.318), (x, 1.30, F + 0.336), 0.014, rubber, 8)
# the overhead guard: four legs, a frame, bars
fl, rl = [(X, 1.12, F + 0.16) for X in (X0 + 0.13, X1 - 0.13)], [(X, 0.92, R + 0.02) for X in (X0 + 0.12, X1 - 0.12)]
top = 2.08
for (a, b) in zip(fl, rl):
    x = a[0]
    cyl(a, (x, top, F + 0.40), 0.027, steel, 10)
    cyl((x, top, F + 0.40), (x, top, R - 0.10), 0.027, steel, 10)
    cyl((x, top, R - 0.10), b, 0.027, steel, 10)
for z in (F + 0.40, R - 0.10):
    cyl((fl[0][0], top, z), (fl[1][0], top, z), 0.027, steel, 10)
for k in range(1, 8):
    x = fl[0][0] + (fl[1][0] - fl[0][0]) * k / 8
    box((x - 0.006, top - 0.02, F + 0.40), (x + 0.006, top + 0.02, R - 0.10), steel)
drift(fl[0][0] - 0.02, fl[1][0] + 0.02, F + 0.38, R - 0.08, top + 0.015, 0.10)
drift(X0 + 0.03, X1 - 0.03, R - 0.06, R + 0.38, 0.965, 0.09)
for s in (-1, 1):  # head lamps on the front legs, tail lamps
    x = CX + s * 0.43
    round_cyl((x, 1.82, F + 0.24), (x, 1.82, F + 0.33), 0.06, steel, 16, 0.008)
    round_cyl((x, 1.82, F + 0.233), (x, 1.82, F + 0.243), 0.051, lens, 16)
    box((x - 0.05, 1.78, R + 0.01), (x + 0.05, 1.84, R + 0.05), red, 0.006)
# the mast: outer and inner channels, chains, the ram, cross pieces; the carriage and the forks on the ground
M = F - 0.36
for s in (-1, 1):
    x = CX + s * 0.36
    box((x - 0.035, 0.12, M - 0.07), (x + 0.035, 2.12, M + 0.07), steel, 0.006)
    box((x - s * 0.065 - 0.022, 0.14, M - 0.055), (x - s * 0.065 + 0.022, 2.06, M + 0.055), metal, 0.004)
    cyl((x - s * 0.13, 0.16, M + 0.02), (x - s * 0.13, 1.95, M + 0.02), 0.028, steel, 12)
    box((x - s * 0.19 - 0.012, 0.36, M - 0.012), (x - s * 0.19 + 0.012, 1.99, M + 0.004), dark)
    cyl((x, 0.52, M + 0.06), (CX + s * 0.30, 0.52, F + 0.12), 0.03, metal, 10)  # the tilt rams
for y in (0.20, 1.05, 2.03):
    box((CX - 0.36, y, M + 0.03), (CX + 0.36, y + 0.08, M + 0.065), steel, 0.004)
for y in (0.16, 0.50):
    box((CX - 0.50, y, M - 0.13), (CX + 0.50, y + 0.09, M - 0.085), steel, 0.004)
for x in (-0.48, -0.16, 0.16, 0.48):  # the load backrest
    cyl((CX + x, 0.58, M - 0.105), (CX + x, 1.12, M - 0.105), 0.013, steel, 6)
cyl((CX - 0.49, 1.12, M - 0.105), (CX + 0.49, 1.12, M - 0.105), 0.016, steel, 8)
for s in (-1, 1):
    x = CX + s * 0.27
    poly([(M - 0.13, 0.62), (M - 0.17, 0.62), (M - 0.17, 0.075), (M - 1.20, 0.045), (M - 1.20, 0.035), (M - 0.13, 0.035)], x - 0.055, x + 0.055, metal)
    drift(x - 0.05, x + 0.05, M - 1.19, M - 0.20, 0.055, 0.045, n=6)
round_cyl((CX + 0.33, 0.62 + 0.4, R + 0.14), (CX + 0.33, 1.75, R + 0.14), 0.03, steel, 12)  # the exhaust
round_cyl((CX - 0.24, 1.18, R + 0.17), (CX + 0.24, 1.18, R + 0.17), 0.155, galv, 22, 0.03)  # the gas bottle on its back
for x in (-0.13, 0.13):
    box((CX + x - 0.015, 0.97, R + 0.0), (CX + x + 0.015, 1.03, R + 0.34), steel)

# ================================================================ on the mill hall's south wall (its face z 24.93)
W = 24.93
for x in (9.5, 11.8):  # the sliding door's hangers on its rail
    box((x - 0.05, 4.50, 24.755), (x + 0.05, 4.84, 24.785), steel, 0.004)
    round_cyl((x, 4.79, 24.77), (x, 4.79, 24.84), 0.065, steel, 16, 0.008)
box((9.12, 1.05, 24.735), (9.16, 1.45, 24.76), metal, 0.004)  # its pull
for x in (5.0, 13.2):  # a lamp each side of the opening, off
    cyl((x, 5.35, W), (x, 5.35, W - 0.55), 0.025, steel, 10)
    cyl((x, 5.35, W - 0.55), (x, 5.20, W - 0.70), 0.025, steel, 10)
    cone(x, W - 0.72, 5.00, 5.20, 0.22, 0.05, steel, 22)
    round_cyl((x, 4.95, W - 0.72), (x, 5.02, W - 0.72), 0.05, lens, 12)
# a gutter under the eave, downpipes at the corners with their shoes
box((-2.3, 7.72, W - 0.62), (20.3, 7.86, W - 0.50), galv, 0.01)
for x in (-1.8, 19.8):
    cyl((x, 7.74, W - 0.56), (x, 7.35, W - 0.09), 0.055, galv, 12)
    cyl((x, 7.35, W - 0.09), (x, 0.25, W - 0.09), 0.055, galv, 12)
    cyl((x, 0.27, W - 0.09), (x, 0.12, W - 0.26), 0.055, galv, 12)
    for y in (1.4, 3.6, 5.8):
        box((x - 0.085, y, W - 0.15), (x + 0.085, y + 0.04, W), steel)
for x in (0.6, 15.6, 18.0):  # louvres high up
    box((x - 0.62, 5.2, W - 0.05), (x + 0.62, 6.2, W), steel, 0.006)
    for k in range(9):
        o = box((x - 0.55, 5.27 + k * 0.10, W - 0.095), (x + 0.55, 5.285 + k * 0.10, W - 0.03), galv)
        zc = g(0, 0, W - 0.03)[1]
        for v in o.data.vertices:  # each blade slopes down to the outside
            v.co.z -= max(0, v.co.y - zc) * 0.75
# a door for people, shut, with its step and lintel
box((15.35, 0, W - 0.03), (16.45, 2.16, W), steel, 0.004)
box((15.42, 0.03, W - 0.055), (16.38, 2.10, W - 0.02), galv, 0.004)
for y in (0.25, 1.06, 1.85):
    cyl((16.39, y - 0.05, W - 0.06), (16.39, y + 0.05, W - 0.06), 0.016, metal, 10)
box((15.46, 0.98, W - 0.063), (15.54, 1.16, W - 0.053), metal, 0.003)
cyl((15.50, 1.04, W - 0.055), (15.50, 1.04, W - 0.11), 0.010, metal, 8)
cyl((15.50, 1.04, W - 0.105), (15.62, 1.04, W - 0.105), 0.010, metal, 8)
box((15.2, 2.22, W - 0.42), (16.6, 2.26, W), steel, 0.004)
drift(15.22, 16.58, W - 0.40, W - 0.02, 2.255, 0.09)
box((15.25, 0, W - 0.55), (16.55, 0.03, W), galv)
box((13.9, 1.3, W - 0.16), (14.3, 1.85, W), galv, 0.008)  # an electric box, its conduit
cyl((14.1, 1.85, W - 0.07), (14.1, 5.35, W - 0.07), 0.018, steel, 8)
cyl((14.1, 5.35, W - 0.07), (13.2, 5.35, W - 0.07), 0.018, steel, 8)

# ================================================================ the cyclone over the sawdust heap, x 22.4, z 34
CXX, CZ = 22.4, 34.0
round_cyl((CXX, 5.3, CZ), (CXX, 7.0, CZ), 0.80, galv, 32, 0.02)
cone(CXX, CZ, 3.2, 5.3, 0.16, 0.80, galv, 32)
round_cyl((CXX, 2.75, CZ), (CXX, 3.25, CZ), 0.16, galv, 18)
round_cyl((CXX, 7.0, CZ), (CXX, 7.55, CZ), 0.36, galv, 24)
cone(CXX, CZ, 7.75, 8.0, 0.55, 0.05, galv, 24)
for a in (0.5, 2.6, 4.7):
    x, z = CXX + math.cos(a) * 0.34, CZ + math.sin(a) * 0.34
    cyl((x, 7.5, z), (x, 7.80, z), 0.012, steel, 6)
for y in (5.32, 6.15, 6.95):
    round_cyl((CXX, y - 0.03, CZ), (CXX, y + 0.03, CZ), 0.825, steel, 32)
for x in (CXX - 0.80, CXX + 0.80):
    for z in (CZ - 0.80, CZ + 0.80):
        cyl((x, 0, z), (x, 6.2, z), 0.05, steel, 10)
for y in (2.4, 5.2):
    for d in (-0.80, 0.80):
        cyl((CXX - 0.80, y, CZ + d), (CXX + 0.80, y, CZ + d), 0.035, steel, 8)
        cyl((CXX + d, y, CZ - 0.80), (CXX + d, y, CZ + 0.80), 0.035, steel, 8)
for d in (-0.80, 0.80):
    cyl((CXX - 0.80, 2.4, CZ + d), (CXX + 0.80, 5.2, CZ + d), 0.02, steel, 6)
round_cyl((20.0, 6.6, CZ + 0.5), (22.4, 6.6, CZ + 0.5), 0.24, galv, 20)
round_cyl((20.07, 6.6, CZ + 0.5), (20.16, 6.6, CZ + 0.5), 0.31, steel, 20)
drift(CXX - 0.5, CXX + 0.5, CZ - 0.5, CZ + 0.5, 7.86, 0.13)

# ================================================================ inside, dark: the saw line at z 36, x 16..0
for x in (15.5, 12.5, 9.5, 6.5, 3.5, 0.6):  # the bed on its trestles
    for z in (35.55, 36.45):
        box((x - 0.06, 0, z - 0.06), (x + 0.06, 0.80, z + 0.06), dark)
    box((x - 0.05, 0.40, 35.55), (x + 0.05, 0.48, 36.45), dark)
for z in (35.50, 36.50):
    box((0, 0.78, z - 0.06), (16, 0.96, z + 0.06), dark)
for k in range(30):
    x = 0.4 + k * 0.53
    round_cyl((x, 0.90, 35.55), (x, 0.90, 36.45), 0.07, galv if 6 < x < 12 and k % 3 == 0 else dark, 12)
round_cyl((9.7, 1.24, 36.0), (13.6, 1.24, 36.0), 0.27, darkwood, 16)  # a log on it
# the head rig: two band wheels in one housing, the blade's guard, a guide arm, a control stand
box((7.55, 0, 36.62), (8.45, 3.55, 37.30), dark, 0.03)
round_cyl((8.0, 0.92, 36.55), (8.0, 0.92, 37.36), 0.74, dark, 28, 0.03)
round_cyl((8.0, 2.95, 36.55), (8.0, 2.95, 37.36), 0.74, dark, 28, 0.03)
box((8.62, 0.9, 35.50), (8.74, 2.9, 36.60), dark, 0.01)
box((8.66, 1.0, 35.40), (8.70, 2.8, 35.50), galv)
box((6.1, 0, 34.55), (6.5, 1.05, 34.85), dark, 0.02)
poly([(34.50, 1.05), (34.50, 1.12), (34.88, 1.28), (34.88, 1.05)], 6.05, 6.55, galv)
for x in (6.2, 6.3, 6.4):
    cyl((x, 1.18, 34.66), (x, 1.215, 34.65), 0.018, red, 10)
for x in (5.0, 13.0):  # two posts of the hall and a beam with an unlit lamp
    box((x - 0.14, 0, 31.86), (x + 0.14, 7.6, 32.14), dark, 0.02)
box((-1.6, 5.2, 31.9), (19.6, 5.45, 32.1), dark)
cyl((9.2, 5.2, 32.0), (9.2, 4.3, 32.0), 0.012, dark, 6)
cone(9.2, 32.0, 4.05, 4.3, 0.26, 0.05, dark, 20)
box((10.2, 0, 29.6), (11.6, 0.9, 30.5), darkwood, 0.02)  # a stack of boards near the door
for k in range(5):
    box((10.1 + 0.05 * (k % 2), 0.9 + k * 0.055, 29.55), (11.7, 0.94 + k * 0.055, 30.55), darkwood)

export('sawmill_yard.glb', 'SAWMILL_YARD')
