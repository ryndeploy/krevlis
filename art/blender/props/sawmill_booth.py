"""
KREVLIS — Gravehill Sawmill, inside the guard booth (step ③; design: 구조도 설계안, 제분소): one GLB,
public/assets/models/sawmill_booth.glb, in the site's own coordinates (src/world/sawmill.ts), so it is placed at 0,0,0.
  the desk under the east window with the gate log, a visitors' clipboard, a lamp (its light is step ⑥), a radio charger,
  a mug, a flask, and the monitors of CHAPTER 01's photo "경비실 · 새벽 3시": 1 and 2 stacked, 3 beside them, off;
  the shift roster on the west wall, an oil heater under the south wall, the key board on the north wall, a small table
  for the phone (desk_phone.glb stands on it).
Room inside the walls: x 2.07..5.93, z 1.57..4.43. +x is west, +z north.
The pictures (screens, papers, labels) are one atlas, tex/sawmill_booth.png; the camera pictures are shots of the game.
Uses the helpers at the top of station_props.py.

Run (then python tools/pack_models.py):
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -P art/blender/props/sawmill_booth.py
"""
import os
import math
import random

HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'station_props.py'), encoding='utf-8').read()
exec(src[: src.index('# ================================================================ office chair')])
PH.update(booth_top='wood_table_001', booth_steel='blue_metal_plate', booth_heater='weathered_pvc_tank', booth_case='weathered_pvc_tank', booth_metal='metal_plate_02')
random.seed(7)
reset()
wood = mat('booth_top', (0.20, 0.135, 0.085), 0.62)
steel = mat('booth_steel', (0.20, 0.225, 0.215), 0.55, 0.3)
metal = mat('booth_metal', (0.50, 0.50, 0.49), 0.35, 0.9)
case = mat('booth_case', (0.085, 0.083, 0.078), 0.6)
heat = mat('booth_heater', (0.47, 0.45, 0.40), 0.55)
black = mat('booth_black', (0.022, 0.022, 0.024), 0.5)
white = mat('booth_china', (0.55, 0.54, 0.50), 0.3)
red = mat('booth_led', (0.5, 0.02, 0.01), 0.4, 0.0, None, ((1.0, 0.05, 0.02), 2.5))
dead = mat('booth_tube_off', (0.028, 0.033, 0.033), 0.12)
brass = mat('booth_brass', (0.42, 0.31, 0.13), 0.4, 0.8)
atlas = bpy.data.images.load(os.path.join(HERE, 'tex', 'sawmill_booth.png'))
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


paper, screen = pic('booth_paper', 0), pic('booth_screen', 0.9)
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


def ring(c, r, t, m, seg=14, axis='y'):
    """A thin ring (mug handle, key ring, gooseneck eye) of small cylinders."""
    p = [(c[0] + (math.cos(a) * r if axis != 'x' else 0), c[1] + (math.sin(a) * r if axis != 'y' else 0), c[2] + (math.sin(a) * r if axis == 'y' else math.cos(a) * r if axis == 'x' else 0)) for a in (2 * math.pi * i / seg for i in range(seg + 1))]
    for a, b in zip(p, p[1:]):
        cyl(a, b, t, m, 5)


def smooth_cyl(a, b, r, m, seg=20, bevel=0.0):
    o = cyl(a, b, r, m, seg)
    if bevel:
        bpy.context.view_layer.objects.active = o
        md = o.modifiers.new('b', 'BEVEL')
        md.width, md.segments, md.limit_method, md.angle_limit = bevel, 2, 'ANGLE', math.radians(50)
        bpy.ops.object.modifier_apply(modifier='b')
    for p in o.data.polygons:
        p.use_smooth = len(p.vertices) == 4
    return o


# ================================================================ the desk, x 2.08..3.05, z 1.75..4.42, top 0.76
TOP = 0.76
box((2.08, 0.725, 1.75), (3.05, TOP, 4.42), wood, 0.006)
box((3.02, 0.66, 1.79), (3.04, 0.725, 4.40), steel)
for z in (1.78, 4.36):
    box((2.10, 0, z), (3.02, 0.725, z + 0.03), steel, 0.003)
box((2.10, 0.30, 1.81), (2.12, 0.725, 4.36), steel)  # the back panel
box((2.14, 0.03, 3.86), (2.99, 0.70, 4.36), steel, 0.004)  # the drawers, north end
for y0, y1 in ((0.05, 0.31), (0.325, 0.50), (0.515, 0.69)):
    box((2.99, y0, 3.88), (3.008, y1, 4.34), steel, 0.004)
    cyl((3.03, (y0 + y1) / 2, 4.03), (3.03, (y0 + y1) / 2, 4.19), 0.006, metal, 8)
    for z in (4.03, 4.19):
        cyl((3.0, (y0 + y1) / 2, z), (3.03, (y0 + y1) / 2, z), 0.005, metal, 6)


# ================================================================ the monitors, their faces to the chair (+x)
def monitor(z0, y0, px, num):
    """A 0.42 x 0.35 CRT: a front frame, a sunk tube, a case narrowing to the back, two knobs, its number."""
    X, z1, y1 = 2.60, z0 + 0.42, y0 + 0.35
    f = 0.035
    a0, a1, b0, b1 = z0 + f, z1 - f, y0 + 0.05, y1 - 0.025
    box((X - 0.05, y0, z0), (X, b0, z1), case, 0.004)
    box((X - 0.05, b1, z0), (X, y1, z1), case, 0.004)
    box((X - 0.05, b0, z0), (X, b1, a0), case, 0.004)
    box((X - 0.05, b0, a1), (X, b1, z1), case, 0.004)
    b = box((2.22, y0 + 0.012, z0 + 0.012), (X - 0.045, y1 - 0.012, z1 - 0.012), case)
    cy, cz = -(z0 + z1) / 2, (y0 + y1) / 2  # game x is Blender x, game z is -y; box() leaves the origin at the world's
    for v in b.data.vertices:
        if v.co.x < 2.4:
            v.co.y = cy + (v.co.y - cy) * 0.72
            v.co.z = cz + (v.co.z - cz) * 0.74
    for k in range(5):
        box((2.50, y1 - 0.024, z0 + 0.09 + k * 0.055), (2.548, y1 - 0.0105, z0 + 0.105 + k * 0.055), black)
    # seen from the chair (looking -x) north is on the left
    card((X - 0.022, b1, a1), (0, 0, a0 - a1), (0, b0 - b1, 0), px or (300, 860, 310, 870), screen if px else dead, 0.014, 8)
    for z in (z0 + 0.06, z0 + 0.10):
        cyl((X - 0.002, y0 + 0.025, z), (X + 0.010, y0 + 0.025, z), 0.009, black, 10)
    card((X + 0.001, y0 + 0.038, z1 - 0.05), (0, 0, -0.03), (0, -0.026, 0), (440 + 64 * (num - 1), 784, 504 + 64 * (num - 1), 840), paper)
    if px:
        box((X, y0 + 0.021, z0 + 0.14), (X + 0.003, y0 + 0.027, z0 + 0.146), red)


box((2.18, TOP + 0.004, 3.55), (2.62, TOP + 0.10, 3.95), case, 0.004)  # the recorder under them
box((2.62, TOP + 0.03, 3.60), (2.623, TOP + 0.075, 3.80), black)
for k in range(5):
    box((2.62, TOP + 0.045, 3.825 + k * 0.022), (2.626, TOP + 0.06, 3.84 + k * 0.022), metal)
monitor(3.54, 0.862, (512, 0, 1024, 384), 2)
monitor(3.54, 1.214, (0, 0, 512, 384), 1)
monitor(3.985, TOP + 0.002, None, 3)
cyl((2.24, 0.80, 3.97), (2.12, 0.60, 3.97), 0.006, black, 6)

# ================================================================ on the desk
# the radio's charger with its two red lamps, a hand radio standing in it
box((2.20, TOP, 3.24), (2.38, TOP + 0.11, 3.47), case, 0.006)
for z in (3.31, 3.40):
    cyl((2.38, TOP + 0.075, z), (2.387, TOP + 0.075, z), 0.011, metal, 12)
    cyl((2.386, TOP + 0.075, z), (2.392, TOP + 0.075, z), 0.007, red, 10)
box((2.26, TOP + 0.10, 3.27), (2.31, TOP + 0.25, 3.34), black, 0.006)
cyl((2.285, TOP + 0.24, 3.285), (2.285, TOP + 0.40, 3.285), 0.006, black, 8)
cyl((2.285, TOP + 0.24, 3.32), (2.285, TOP + 0.265, 3.32), 0.008, black, 8)
# the mug
o = smooth_cyl((2.44, TOP, 3.06), (2.44, TOP + 0.095, 3.06), 0.041, white, 20, 0.004)
cyl((2.44, TOP + 0.094, 3.06), (2.44, TOP + 0.0958, 3.06), 0.035, black, 20)
ring((2.44, TOP + 0.05, 3.012), 0.026, 0.005, white, 12, 'x')
# the flask
smooth_cyl((2.34, TOP, 2.84), (2.34, TOP + 0.215, 2.84), 0.047, metal, 24, 0.006)
smooth_cyl((2.34, TOP + 0.215, 2.84), (2.34, TOP + 0.232, 2.84), 0.040, black, 24, 0.003)
smooth_cyl((2.34, TOP + 0.232, 2.84), (2.34, TOP + 0.295, 2.84), 0.043, metal, 24, 0.008)
# the gate log: an open book, its right page written on; a pen across it
for s, px in ((1, None), (-1, (704, 384, 1024, 784))):  # the sitter's left hand is north
    z0, z1 = (2.50, 2.50 + 0.215 * s)
    lo, hi = min(z0, z1), max(z0, z1)
    box((2.60, TOP, lo), (2.90, TOP + 0.012, hi), white)
    box((2.594, TOP, lo if s < 0 else lo - 0.002), (2.906, TOP + 0.004, hi), black)
    card((2.602, TOP + 0.0125, 2.713 if s > 0 else 2.498), (0, 0, -0.211), (0.296, 0, 0), px or (320, 860, 620, 1000), paper)
cyl((2.70, TOP + 0.018, 2.30), (2.80, TOP + 0.018, 2.40), 0.0045, black, 8)
# the visitors' clipboard
box((2.66, TOP, 2.90), (2.98, TOP + 0.005, 3.13), wood)
card((2.69, TOP + 0.0056, 3.12), (0, 0, -0.21), (0.27, 0, 0), (0, 784, 240, 1024), paper)
box((2.662, TOP + 0.005, 2.97), (2.692, TOP + 0.016, 3.06), metal, 0.003)
# the lamp: a weighted foot, a neck in two arms, a shade over the log
smooth_cyl((2.24, TOP, 2.05), (2.24, TOP + 0.022, 2.05), 0.085, steel, 24, 0.006)
cyl((2.24, TOP + 0.02, 2.05), (2.20, TOP + 0.27, 2.11), 0.008, metal, 10)
cyl((2.20, TOP + 0.27, 2.11), (2.46, TOP + 0.41, 2.32), 0.008, metal, 10)
cyl((2.20, TOP + 0.27, 2.098), (2.20, TOP + 0.27, 2.122), 0.014, black, 12)
bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.085, radius2=0.032, depth=0.11, end_fill_type='NOTHING', location=g(2.475, TOP + 0.365, 2.333))
c = bpy.context.object
md = c.modifiers.new('s', 'SOLIDIFY')
md.thickness = 0.003
bpy.ops.object.modifier_apply(modifier='s')
for p in c.data.polygons:
    p.use_smooth = p.area > 1e-4
c.data.materials.append(steel)
PARTS.append(c)
cyl((2.475, TOP + 0.41, 2.333), (2.475, TOP + 0.44, 2.333), 0.026, steel, 16)
bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.028, location=g(2.475, TOP + 0.36, 2.333))
c = bpy.context.object
c.data.materials.append(white)
PARTS.append(c)

# ================================================================ the roster, west wall (its face to -x)
box((5.905, 1.12, 2.12), (5.93, 1.98, 3.58), wood, 0.004)
card((5.9035, 1.945, 2.155), (0, 0, 1.39), (0, -0.79, 0), (0, 384, 704, 784), paper)
for z in (2.18, 3.52):
    cyl((5.904, 1.92, z), (5.896, 1.92, z), 0.007, red if z < 3 else brass, 10)

# ================================================================ the heater, x 5.9..5.3, z 1.6..1.9
for k in range(9):
    x = 5.34 + k * 0.058
    box((x, 0.10, 1.62), (x + 0.040, 0.62, 1.78), heat, 0.012)
for y in (0.17, 0.55):
    cyl((5.34, y, 1.70), (5.84, y, 1.70), 0.022, heat, 10)
box((5.28, 0.12, 1.625), (5.34, 0.61, 1.775), case, 0.006)
cyl((5.272, 0.50, 1.70), (5.281, 0.50, 1.70), 0.022, black, 14)
cyl((5.272, 0.42, 1.70), (5.281, 0.42, 1.70), 0.010, red, 10)
for x in (5.38, 5.80):
    box((x - 0.012, 0.055, 1.605), (x + 0.012, 0.10, 1.795), black)
    for z in (1.62, 1.78):
        cyl((x - 0.02, 0.028, z), (x + 0.02, 0.028, z), 0.028, black, 12)
pts = [(5.30, 0.16, 1.63), (5.24, 0.03, 1.60), (5.12, 0.012, 1.60), (5.06, 0.012, 1.59), (5.02, 0.20, 1.582), (5.02, 0.30, 1.582)]
for a, b in zip(pts, pts[1:]):
    cyl(a, b, 0.005, black, 6)
box((4.98, 0.27, 1.57), (5.06, 0.38, 1.578), white, 0.002)
box((5.0, 0.285, 1.578), (5.04, 0.325, 1.60), black, 0.003)

# ================================================================ the key board, north wall (its face to -z)
KX0, KX1, KY0, KY1 = 2.76, 3.40, 1.32, 1.86
box((KX0, KY0, 4.405), (KX1, KY1, 4.43), wood)
for a, b in (((KX0, KY0), (KX1, KY0 + 0.025)), ((KX0, KY1 - 0.025), (KX1, KY1)), ((KX0, KY0), (KX0 + 0.025, KY1)), ((KX1 - 0.025, KY0), (KX1, KY1))):
    box((a[0], a[1], 4.355), (b[0], b[1], 4.43), steel)
card((3.18, 1.925, 4.4285), (-0.20, 0, 0), (0, -0.056, 0), (240, 784, 440, 840), paper)  # looking north, west is on the left
for row in range(3):
    for k in range(8):
        x, y = KX0 + 0.075 + k * 0.07, KY1 - 0.065 - row * 0.155
        cyl((x, y, 4.406), (x, y + 0.004, 4.375), 0.0025, brass, 6)
        if random.random() < 0.2:
            continue
        ring((x, y - 0.012, 4.383), 0.012, 0.0012, metal, 8, 'z')
        m = random.choice((brass, metal, metal))
        dx = random.uniform(-0.004, 0.004)
        cyl((x + dx, y - 0.034, 4.381), (x + dx, y - 0.034, 4.3835), 0.011, m, 10)
        box((x + dx - 0.003, y - 0.078, 4.3813), (x + dx + 0.003, y - 0.042, 4.3833), m)
        box((x + dx + 0.003, y - 0.075, 4.3813), (x + dx + 0.0065, y - 0.058, 4.3833), m)
        box((x - 0.011, y - 0.062, 4.386), (x + 0.011, y - 0.024, 4.3885), random.choice((white, red if False else steel, white)))

# ================================================================ the phone's table, x 5.93..5.48, z 3.84..4.42
box((5.48, 0.70, 3.84), (5.93, 0.725, 4.42), wood, 0.004)
for x in (5.50, 5.90):
    for z in (3.86, 4.39):
        box((x - 0.012, 0, z - 0.012), (x + 0.012, 0.70, z + 0.012), steel)
box((5.49, 0.20, 3.85), (5.92, 0.215, 4.41), steel)
box((5.55, 0.215, 3.95), (5.83, 0.33, 4.25), wood, 0.004)  # a box of old forms on its shelf
card((5.52, 0.7255, 4.02), (0, 0, -0.12), (0.16, 0, 0), (320, 860, 420, 980), paper)

# ================================================================ a tube light on the ceiling, off (its light is step ⑥)
box((3.4, 2.45, 2.94), (4.6, 2.50, 3.06), white, 0.004)
for z in (2.975, 3.025):
    cyl((3.44, 2.432, z), (4.56, 2.432, z), 0.013, white, 10)

export('sawmill_booth.glb', 'SAWMILL_BOOTH')
