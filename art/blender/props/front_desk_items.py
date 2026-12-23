"""
KREVLIS — GRAVEHILL police station, what stands on and behind the front desk (user, 2026-12-24: the desk was bare).
One GLB, public/assets/models/front_desk_items.glb, in the lobby's own coordinates (src/world/world.ts), placed at 0,0,0.
  on the counter (top y 1.10, staff side of the glass): name plate, visitors' log, radio base with its desk microphone,
  two letter trays, binders, a printer, the lost + found box, a mug, tape, stapler, pens;
  on the lower work top (y 0.76, z 7.5..7.75): computer, keyboard, mouse, a lamp (no light), files;
  behind: two filing cabinets, a cork board and what the three posters say (the wall's face is z 8.93);
  to the visitors: the department's plate on the counter's front, two notices on the glass.
The sergeant sits at x 0.8 facing -z: nothing taller than the name plate stands between him and the glass, x 0.45..1.2.
The pictures are one atlas, tex/front_desk_items.png (front_desk_atlas.py). Helpers: station_props.py, sawmill_booth.py.

Run (then python tools/pack_models.py):
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -P art/blender/props/front_desk_items.py
"""
import os
import math
import random

HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'station_props.py'), encoding='utf-8').read()
exec(src[: src.index('# ================================================================ office chair')])
PH.update(fd_steel='blue_metal_plate', fd_metal='metal_plate_02')
random.seed(5)
reset()
steel = mat('fd_steel', (0.23, 0.25, 0.25), 0.55, 0.3)
metal = mat('fd_metal', (0.50, 0.50, 0.49), 0.35, 0.9)
case = mat('fd_case', (0.33, 0.32, 0.29), 0.55)
black = mat('fd_black', (0.024, 0.024, 0.027), 0.5)
white = mat('fd_paper', (0.56, 0.54, 0.48), 0.9)
manila = mat('fd_manila', (0.36, 0.27, 0.14), 0.9)
cork = mat('fd_cork', (0.27, 0.17, 0.09), 0.95, 0.0, (256, 0.16, 61))
carton = mat('fd_carton', (0.27, 0.18, 0.095), 0.9)
red = mat('fd_red', (0.30, 0.03, 0.02), 0.45)
led = mat('fd_led', (0.02, 0.3, 0.08), 0.4, 0.0, None, ((0.1, 1.0, 0.3), 1.5))
atlas = bpy.data.images.load(os.path.join(HERE, 'tex', 'front_desk_items.png'))
atlas.pack()
# pic, card, uv_all, ring, smooth_cyl: the booth's own
b_src = open(os.path.join(HERE, 'sawmill_booth.py'), encoding='utf-8').read()
exec(b_src[b_src.index('def pic('): b_src.index('paper, screen = pic(')])
paper, screen = pic('fd_print', 0), pic('fd_screen', 0.9)
exec(b_src[b_src.index('CARDS = []'): b_src.index('# ================================================================ the desk,')])


booth_card = card


def card(o, u, v, px, m, bulge=0.0, n=1):  # this atlas is 1536 tall, the booth's helper counts in 1024
    return booth_card(o, u, v, (px[0], px[1] / 1.5, px[2], px[3] / 1.5), m, bulge, n)


def turned(k, x, z, deg):
    """Turns every part made since PARTS[k] about the upright line through (x, z)."""
    from mathutils import Matrix
    p = Matrix.Translation(g(x, 0, z))
    m = p @ Matrix.Rotation(math.radians(deg), 4, 'Z') @ p.inverted()
    for o in PARTS[k:]:
        o.matrix_world = m @ o.matrix_world


def flat(x0, x1, z0, z1, y, px, m=None):  # a sheet read from the sergeant's side
    return card((x0, y, z0), (x1 - x0, 0, 0), (0, 0, z1 - z0), px, m or paper)


def to_staff(x0, x1, y0, y1, z, px, m=None):  # a picture facing +z
    return card((x0, y1, z), (x1 - x0, 0, 0), (0, y0 - y1, 0), px, m or paper)


def to_glass(x0, x1, y0, y1, z, px):  # a picture facing -z
    return card((x1, y1, z), (x0 - x1, 0, 0), (0, y0 - y1, 0), px, paper)


def pile(x, z, w, d, y, n, mats, t=0.007):
    for i in range(n):
        k = len(PARTS)
        box((x - w / 2, y + i * t, z - d / 2), (x + w / 2, y + (i + 1) * t - 0.0012, z + d / 2), mats[i % len(mats)])
        turned(k, x, z, random.uniform(-5, 5))
    return y + n * t


C, T = 1.10, 0.76
RECEIPT, PERMIT, MEMO, ROSTER = (0, 712, 240, 1024), (240, 712, 480, 1024), (480, 712, 720, 1024), (512, 384, 768, 712)

# ================================================================ on the counter, from his right (+x) to his left
# the name plate, to the visitors
box((0.665, C, 6.885), (0.935, C + 0.012, 6.94), metal, 0.002)
box((0.67, C + 0.010, 6.905), (0.93, C + 0.068, 6.917), black, 0.002)
to_glass(0.674, 0.926, C + 0.0125, C + 0.0655, 6.9042, (0, 300, 512, 412))
# the binders between two bookends, their backs to him
for x in (1.985, 2.445):
    box((x - 0.002, C, 7.05), (x + 0.002, C + 0.20, 7.27), steel)
    box((x - (0 if x < 2.2 else 0.10), C, 7.05), (x + (0.10 if x < 2.2 else 0), C + 0.003, 7.27), steel)
for i in range(6):
    x = 1.990 + i * 0.0755
    lean = 0.0
    box((x, C + 0.003, 7.03), (x + 0.071, C + 0.315, 7.312), [black, red, black, steel, black, red][i], 0.003)
    box((x + 0.008, C + 0.012, 7.025), (x + 0.063, C + 0.30, 7.05), white)
    to_staff(x + 0.001, x + 0.070, C + 0.006, C + 0.312, 7.3132, (i * 80, 412, i * 80 + 80, 712))
# two letter trays, one on the other
for k, y in enumerate((C, C + 0.085)):
    x0, x1, z0, z1 = 1.50, 1.77, 6.98, 7.32
    box((x0, y + 0.010, z0), (x1, y + 0.014, z1), black)
    for a, b in (((x0, z0), (x0 + 0.004, z1)), ((x1 - 0.004, z0), (x1, z1)), ((x0, z0), (x1, z0 + 0.004))):
        box((a[0], y + 0.010, a[1]), (b[0], y + 0.062, b[1]), black)
    box((x0, y + 0.010, z1 - 0.004), (x1, y + 0.030, z1), black)
    to_staff(x0 + 0.09, x1 - 0.09, y + 0.009, y + 0.032, z1 + 0.0006, (720, 712, 848, 760) if k else (848, 712, 1024, 760))
    for a in (x0 + 0.006, x1 - 0.012):
        for b in (z0 + 0.006, z1 - 0.012):
            box((a, y, b), (a + 0.006, y + 0.085 if not k else y + 0.010, b + 0.006), black)
    top = pile((x0 + x1) / 2, 7.15, 0.21, 0.28, y + 0.015, 5 if k else 3, [white, manila, white], 0.006)
    flat(x0 + 0.032, x1 - 0.032, 7.01, 7.29, top + 0.0004, PERMIT if k else RECEIPT)
# pens in a cup, tape, stapler
smooth_cyl((1.33, C, 7.38), (1.33, C + 0.095, 7.38), 0.037, black, 20, 0.003)
for i in range(6):
    a = i * 1.05
    cyl((1.33 + math.cos(a) * 0.012, C + 0.02, 7.38 + math.sin(a) * 0.012), (1.33 + math.cos(a) * 0.036, C + 0.135 + 0.012 * (i % 3), 7.38 + math.sin(a) * 0.036), 0.0042, [red, white, metal, black, manila, steel][i], 6)
k = len(PARTS)
box((1.27, C, 7.17), (1.33, C + 0.018, 7.31), black, 0.004)
box((1.275, C + 0.018, 7.18), (1.325, C + 0.050, 7.22), black, 0.006)
cyl((1.282, C + 0.052, 7.265), (1.318, C + 0.052, 7.265), 0.032, manila, 18)
turned(k, 1.30, 7.24, 24)
k = len(PARTS)
box((0.42, C, 7.345), (0.57, C + 0.014, 7.385), black, 0.004)
box((0.42, C + 0.026, 7.348), (0.565, C + 0.048, 7.382), red, 0.006)
box((0.42, C + 0.010, 7.352), (0.445, C + 0.040, 7.378), metal)
turned(k, 0.5, 7.36, -14)
# his mug
smooth_cyl((0.385, C, 7.19), (0.385, C + 0.095, 7.19), 0.041, steel, 20, 0.004)
cyl((0.385, C + 0.094, 7.19), (0.385, C + 0.0958, 7.19), 0.035, black, 20)
ring((0.335, C + 0.05, 7.19), 0.026, 0.005, steel, 12, 'z')
# the radio base: case, speaker slots, channel window, knobs, two lamps, whip aerial, the desk microphone
x0, x1, z0, z1 = -0.12, 0.24, 6.98, 7.24
box((x0, C + 0.012, z0), (x1, C + 0.125, z1), case, 0.006)
for x in (x0 + 0.03, x1 - 0.03):
    cyl((x, C, z1 - 0.04), (x, C + 0.013, z1 - 0.04), 0.012, black, 10)
    cyl((x, C, z0 + 0.04), (x, C + 0.013, z0 + 0.04), 0.012, black, 10)
box((x0 + 0.010, C + 0.022, z1 - 0.002), (x1 - 0.010, C + 0.115, z1 + 0.003), black, 0.002)
for i in range(7):
    box((x0 + 0.022, C + 0.034 + i * 0.011, z1 + 0.003), (x0 + 0.125, C + 0.039 + i * 0.011, z1 + 0.0055), case)
to_staff(0.03, 0.115, C + 0.070, C + 0.105, z1 + 0.0036, (880, 840, 1024, 920), screen)
for i in range(5):
    box((0.03 + i * 0.018, C + 0.038, z1 + 0.003), (0.043 + i * 0.018, C + 0.052, z1 + 0.008), white, 0.001)
for x, r in ((0.150, 0.014), (0.196, 0.018)):
    smooth_cyl((x, C + 0.068, z1 + 0.003), (x, C + 0.068, z1 + 0.022), r, metal, 18, 0.002)
cyl((0.150, C + 0.102, z1 + 0.003), (0.150, C + 0.102, z1 + 0.006), 0.004, led, 8)
cyl((0.205, C + 0.125, z0 + 0.03), (0.205, C + 0.52, z0 + 0.025), 0.0028, black, 6)
cyl((0.205, C + 0.125, z0 + 0.03), (0.205, C + 0.15, z0 + 0.03), 0.007, metal, 10)
box((0.03, C, 7.29), (0.13, C + 0.024, 7.42), black, 0.008)
box((0.055, C + 0.024, 7.375), (0.105, C + 0.031, 7.41), red, 0.002)
pts = [(0.08, C + 0.02, 7.315), (0.08, C + 0.11, 7.312), (0.08, C + 0.165, 7.33), (0.08, C + 0.19, 7.365)]
for a, b in zip(pts, pts[1:]):
    cyl(a, b, 0.0055, metal, 10)
smooth_cyl((0.08, C + 0.185, 7.355), (0.08, C + 0.205, 7.40), 0.013, black, 14, 0.003)
for i in range(9):  # the radio's back, to the visitors
    box((-0.09 + i * 0.02, C + 0.045, 6.9785), (-0.079 + i * 0.02, C + 0.10, 6.982), black)
cyl((0.17, C + 0.06, 6.982), (0.17, C + 0.06, 6.972), 0.011, metal, 12)
# the phone (desk_phone.glb) stands at x -0.40; the visitors' log, open, and its pen
box((-1.06, C, 6.985), (-0.62, C + 0.004, 7.325), black, 0.001)
for a, b in ((-1.055, -0.842), (-0.838, -0.625)):
    box((a, C + 0.004, 6.99), (b, C + 0.014, 7.32), white)
flat(-1.053, -0.627, 6.992, 7.318, C + 0.0145, (512, 0, 1024, 384))
k = len(PARTS)
cyl((-0.80, C + 0.019, 7.16), (-0.67, C + 0.019, 7.16), 0.0045, red, 8)
turned(k, -0.73, 7.16, 38)
# the printer, a sheet in its mouth
x0, x1, z0, z1 = -1.72, -1.30, 6.90, 7.26
box((x0, C + 0.006, z0), (x1, C + 0.195, z1), case, 0.012)
box((x0 + 0.004, C + 0.197, z0 + 0.004), (x1 - 0.004, C + 0.222, z1 - 0.05), case, 0.008)
box((x0 + 0.01, C + 0.191, z0 - 0.001), (x1 - 0.01, C + 0.197, z1 - 0.04), black)
for i in range(8):
    box((x0 + 0.05 + i * 0.022, C + 0.10, z0 - 0.0015), (x0 + 0.062 + i * 0.022, C + 0.15, z0 + 0.002), black)
box((x1 - 0.09, C + 0.04, z0 - 0.0015), (x1 - 0.045, C + 0.075, z0 + 0.002), black)
box((x0 + 0.05, C + 0.055, z1 - 0.010), (x1 - 0.05, C + 0.105, z1 + 0.001), black)
box((x0 + 0.06, C + 0.045, z1 - 0.01), (x1 - 0.06, C + 0.052, z1 + 0.13), case, 0.002)
flat(x0 + 0.105, x1 - 0.105, z1 - 0.12, z1 + 0.115, C + 0.0535, MEMO)
box((x1 - 0.13, C + 0.135, z1 - 0.004), (x1 - 0.03, C + 0.17, z1 + 0.003), black, 0.001)
cyl((x1 - 0.045, C + 0.152, z1 + 0.003), (x1 - 0.045, C + 0.152, z1 + 0.005), 0.004, led, 8)
card((x1 + 0.0006, C + 0.17, z1 - 0.06), (0, 0, -0.075), (0, -0.075, 0), (720, 840, 800, 920), paper)
# lost + found: an open carton with what people leave, its name to the visitors
x0, x1, z0, z1, h = -2.36, -1.94, 6.93, 7.25, 0.235
for a, b in (((x0, z0), (x1, z0 + 0.005)), ((x0, z1 - 0.005), (x1, z1)), ((x0, z0), (x0 + 0.005, z1)), ((x1 - 0.005, z0), (x1, z1))):
    box((a[0], C, a[1]), (b[0], C + h, b[1]), carton)
box((x0, C, z0), (x1, C + 0.005, z1), carton)
to_glass(x0 + 0.07, x1 - 0.07, C + 0.075, C + 0.15, z0 - 0.0006, (720, 760, 1024, 840))
box((x0 + 0.02, C + 0.005, z0 + 0.02), (x1 - 0.02, C + 0.175, z1 - 0.02), black, 0.03)
box((x0 + 0.05, C + 0.16, z0 + 0.05), (x0 + 0.24, C + 0.215, z1 - 0.06), red, 0.022)
box((x0 + 0.23, C + 0.15, z0 + 0.09), (x1 - 0.05, C + 0.20, z1 - 0.04), steel, 0.018)
cyl((x1 - 0.06, C + 0.10, z1 - 0.05), (x1 - 0.12, C + 0.40, z0 + 0.10), 0.017, black, 10)
cyl((x1 - 0.12, C + 0.40, z0 + 0.10), (x1 - 0.136, C + 0.47, z0 + 0.066), 0.011, carton, 10)

# ================================================================ on the work top
# the computer, turned a little to him; its back shows over the counter
k = len(PARTS)
x = 1.47
box((x - 0.10, T, 7.525), (x + 0.10, T + 0.010, 7.635), black, 0.004)
box((x - 0.022, T + 0.01, 7.535), (x + 0.022, T + 0.20, 7.55), black, 0.003)
box((x - 0.27, T + 0.105, 7.553), (x + 0.27, T + 0.435, 7.583), black, 0.006)
box((x - 0.15, T + 0.17, 7.535), (x + 0.15, T + 0.36, 7.555), black, 0.008)
to_staff(x - 0.258, x + 0.258, T + 0.128, T + 0.423, 7.5836, (0, 0, 512, 300), screen)
to_staff(x + 0.185, x + 0.25, T + 0.085, T + 0.150, 7.5846, (720, 840, 800, 920))
to_staff(x - 0.25, x - 0.19, T + 0.080, T + 0.140, 7.5846, (800, 840, 880, 920))
box((x - 0.22, T, 7.645), (x + 0.20, T + 0.012, 7.745), black, 0.003)
for r in range(4):
    for c in range(14):
        a = x - 0.212 + c * 0.0292
        if r == 3 and 4 <= c <= 8:
            if c > 4:
                continue
            box((a, T + 0.012, 7.652 + r * 0.023), (a + 0.142, T + 0.017, 7.671 + r * 0.023), case)
            continue
        box((a, T + 0.012, 7.652 + r * 0.023), (a + 0.025, T + 0.017, 7.671 + r * 0.023), case)
box((x - 0.31, T, 7.655), (x - 0.25, T + 0.028, 7.74), black, 0.012)
turned(k, x, 7.62, -9)
# files at the far right, and a lamp and more files to his left
pile(2.10, 7.62, 0.30, 0.22, T, 9, [manila, white, manila, white, white])
flat(1.98, 2.20, 7.53, 7.72, T + 9 * 0.007 + 0.001, RECEIPT)
smooth_cyl((-0.16, T, 7.63), (-0.16, T + 0.022, 7.63), 0.075, steel, 24, 0.006)
cyl((-0.16, T + 0.02, 7.63), (-0.24, T + 0.30, 7.60), 0.007, metal, 10)
cyl((-0.24, T + 0.30, 7.60), (0.02, T + 0.47, 7.62), 0.007, metal, 10)
cyl((-0.24, T + 0.30, 7.588), (-0.24, T + 0.30, 7.612), 0.013, black, 12)
bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.080, radius2=0.030, depth=0.10, end_fill_type='NOTHING', location=g(0.035, T + 0.43, 7.62))
c = bpy.context.object
md = c.modifiers.new('s', 'SOLIDIFY')
md.thickness = 0.003
bpy.ops.object.modifier_apply(modifier='s')
for p in c.data.polygons:
    p.use_smooth = p.area > 1e-4
c.data.materials.append(steel)
PARTS.append(c)
cyl((0.035, T + 0.47, 7.62), (0.035, T + 0.50, 7.62), 0.024, steel, 16)
pile(-0.62, 7.62, 0.31, 0.22, T, 14, [manila, manila, white, manila], 0.008)
pile(-1.02, 7.62, 0.30, 0.22, T, 6, [white, manila], 0.007)
flat(-1.13, -0.93, 7.53, 7.72, T + 6 * 0.007 + 0.001, PERMIT)
for i in range(5):
    x = -1.62 + i * 0.055
    box((x, T, 7.51), (x + 0.050, T + 0.285, 7.74), [black, steel, red, black, steel][i], 0.003)
    box((x + 0.010, T + 0.15, 7.7402), (x + 0.040, T + 0.25, 7.741), white)

# ================================================================ behind him: two filing cabinets, x -1.12..-0.18, z 8.35..8.925
for n, x0 in enumerate((-1.12, -0.645)):
    x1, z0, z1 = x0 + 0.465, 8.37, 8.925
    box((x0, 0.0, z0), (x1, 1.32, z1), steel, 0.004)
    for r in range(4):
        y0 = 0.05 + r * 0.315
        box((x0 + 0.015, y0, z0 - 0.018), (x1 - 0.015, y0 + 0.300, z0), steel, 0.004)
        xm = (x0 + x1) / 2
        box((xm - 0.055, y0 + 0.155, z0 - 0.040), (xm + 0.055, y0 + 0.168, z0 - 0.018), metal, 0.003)
        box((xm - 0.045, y0 + 0.205, z0 - 0.020), (xm + 0.045, y0 + 0.250, z0 - 0.0175), metal)
        to_glass(xm - 0.040, xm + 0.040, y0 + 0.209, y0 + 0.246, z0 - 0.0206, (720, 968, 880, 1024) if r == 0 else (720, 920, 880, 968) if n else (880, 920, 1024, 968))
    cyl((x1 - 0.05, 1.285, z0 - 0.018), (x1 - 0.05, 1.285, z0 - 0.024), 0.009, metal, 12)
pile(-0.90, 8.65, 0.31, 0.24, 1.32, 11, [manila, white, manila, manila], 0.009)
box((-0.60, 1.32, 8.46), (-0.28, 1.53, 8.86), carton, 0.004)
box((-0.61, 1.49, 8.45), (-0.27, 1.55, 8.87), carton, 0.004)
to_glass(-0.53, -0.35, 1.38, 1.44, 8.4594, (720, 968, 880, 1024))

# ================================================================ the cork board, x 0.20..1.50, y 1.22..1.98, its face to -z
X0, X1, Y0, Y1 = 0.20, 1.50, 1.22, 1.98
box((X0, Y0, 8.900), (X1, Y1, 8.925), cork)
for a, b in (((X0, Y0), (X1, Y0 + 0.03)), ((X0, Y1 - 0.03), (X1, Y1)), ((X0, Y0), (X0 + 0.03, Y1)), ((X1 - 0.03, Y0), (X1, Y1))):
    box((a[0], a[1], 8.885), (b[0], b[1], 8.925), metal, 0.002)


def pinned(xc, y1, w, h, px, deg, m):
    """A sheet on the board, a little crooked, with its pin."""
    s, co = math.sin(math.radians(deg)), math.cos(math.radians(deg))
    z = 8.8985 - 0.0006 * len(CARDS) % 0.004
    u, v = (-w * co, -w * s, 0), (h * s, -h * co, 0)
    card((xc + w / 2 * co, y1 + w / 2 * s, z), u, v, px, paper)
    cyl((xc, y1 - 0.014, z), (xc, y1 - 0.014, z - 0.010), 0.006, m, 10)


pinned(1.24, 1.92, 0.36, 0.46, ROSTER, 0.6, red)
pinned(0.88, 1.90, 0.29, 0.185, (768, 384, 1024, 548), -1.5, metal)
pinned(0.87, 1.67, 0.29, 0.185, (768, 548, 1024, 712), 1.2, red)
pinned(0.56, 1.91, 0.21, 0.27, MEMO, 2.0, metal)
pinned(0.36, 1.86, 0.21, 0.27, PERMIT, -2.4, red)
pinned(0.52, 1.58, 0.21, 0.27, RECEIPT, -1.0, metal)
pinned(0.80, 1.43, 0.075, 0.075, (720, 840, 800, 920), 4, red)
pinned(0.32, 1.50, 0.075, 0.075, (800, 840, 880, 920), -5, red)
pinned(1.06, 1.40, 0.075, 0.075, (720, 840, 800, 920), -3, metal)

# ================================================================ to the visitors
box((-1.12, 0.62, 6.578), (1.12, 0.955, 6.592), black, 0.003)
to_glass(-1.105, 1.105, 0.626, 0.949, 6.5774, (0, 1024, 1024, 1174))
for xc, y1, px in ((2.10, 1.98, (768, 548, 1024, 712)), (-1.90, 1.98, (768, 384, 1024, 548))):  # notices taped to the glass
    box((xc - 0.205, y1 - 0.262, 6.5535), (xc + 0.205, y1, 6.5555), white)
    to_glass(xc - 0.205, xc + 0.205, y1 - 0.262, y1, 6.5530, px)
for i, xc in enumerate((-1.6, -2.4, -3.2)):  # the lobby's three posters (world.ts, their face z 8.90)
    to_glass(xc - 0.298, xc + 0.298, 1.352, 2.098, 8.8985, (i * 341, 1174, i * 341 + 341, 1536))

export('front_desk_items.glb', 'FRONT_DESK_ITEMS')
