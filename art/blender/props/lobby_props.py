"""
KREVLIS — GRAVEHILL police station, 1F lobby and statement-room props (one GLB each, into public/assets/models/):
  seat_row3.glb      three moulded plastic seats on one steel beam, two legs        (front +Z, 1.6 long along X)
  front_desk.glb     the front desk's counter body, 5.0 x 0.8 x 1.1, kick plate, top (visitor side -Z)
  payphone.glb       wall payphone: box, handset on its hook, armoured cord, keypad   (front +Z, back on the wall at z 0)
  water_cooler.glb   floor water cooler with a blue bottle, two taps, a drip tray     (front +Z)
  leaflet_rack.glb   wall rack of three pockets with leaflets                         (front +Z, back at z 0)
  table_small.glb    the statement-room table, 1.2 x 0.75                             (centred)
  plant_pot.glb      a pot with a tired rubber plant                                  (centred)
  wall_clock.glb     a round wall clock, 0.32 across                                  (front +Z, back at z 0)
  tissue_box.glb     a tissue box                                                     (centred)
Uses the helpers at the top of station_props.py (same game-space boxes and cylinders).

Run:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -P art/blender/props/lobby_props.py
"""
import os
import math

HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'station_props.py'), encoding='utf-8').read()
exec(src[: src.index('# ================================================================ office chair')])


def rot(o, euler):
    # turn a part about its own centre (box() leaves the origin at the world origin, so a bare rotation_euler
    # swung the seat backs into the wall and threw the plant's leaves off the stem)
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY', center='BOUNDS')
    o.rotation_euler = euler

# ================================================================ three linked plastic seats
reset()
shell = mat('seat_shell', (0.2, 0.24, 0.3), 0.55, 0.0, (256, 0.05, 51))
steel = mat('seat_steel', (0.45, 0.46, 0.47), 0.4, 0.8)
box((-0.8, 0.36, -0.03), (0.8, 0.4, 0.03), steel)
for x in (-0.68, 0.68):
    box((x - 0.025, 0.0, -0.03), (x + 0.025, 0.36, 0.03), steel)
    box((x - 0.03, 0.0, -0.22), (x + 0.03, 0.02, 0.22), steel)
for i in range(3):
    cx = -0.52 + i * 0.52
    box((cx - 0.23, 0.4, -0.22), (cx + 0.23, 0.44, 0.2), shell, 0.015)
    # the back is 3 cm thick: a 1.5 cm bevel met in the middle and folded it away, so 0.008
    b = box((cx - 0.22, 0.46, -0.26), (cx + 0.22, 0.84, -0.23), shell, 0.008)
    rot(b, (math.radians(-10), 0, 0))
    box((cx - 0.02, 0.4, -0.25), (cx + 0.02, 0.5, -0.21), steel)
export('seat_row3.glb', 'SEAT_ROW3')

# ================================================================ the front desk's counter (visitor side -Z)
reset()
body = mat('desk_body', (0.34, 0.33, 0.3), 0.6, 0.0, (1024, 0.05, 52, True))
top = mat('desk_counter', (0.22, 0.2, 0.18), 0.45, 0.0, (1024, 0.06, 53, True))
kick = mat('desk_kick', (0.08, 0.08, 0.09), 0.7)
box((-2.5, 0.08, -0.4), (2.5, 1.06, 0.4), body)
box((-2.5, 0.0, -0.37), (2.5, 0.08, 0.4), kick)
box((-2.6, 1.06, -0.5), (2.6, 1.1, 0.5), top, 0.004)
for x in (-1.25, 0.0, 1.25):
    box((x - 0.01, 0.1, -0.41), (x + 0.01, 1.04, -0.4), kick)
# the staff side: a lower work top and a drawer bank
box((-2.4, 0.72, 0.4), (2.4, 0.76, 0.75), top)
box((-2.4, 0.0, 0.55), (-1.9, 0.72, 0.75), body)
export('front_desk.glb', 'FRONT_DESK')

# ================================================================ payphone (back on the wall at z 0)
reset()
case = mat('phone_case', (0.5, 0.52, 0.55), 0.35, 0.8)
steel = mat('seat_steel', (0.45, 0.46, 0.47), 0.4, 0.8)
blk = mat('phone_black', (0.05, 0.05, 0.055), 0.5)
box((-0.17, -0.3, 0.0), (0.17, 0.3, 0.14), case, 0.01)
box((-0.13, 0.12, 0.14), (0.13, 0.25, 0.145), mat('phone_card', (0.85, 0.8, 0.5), 0.6))
for r in range(4):
    for c in range(3):
        box((-0.07 + c * 0.05, -0.05 - r * 0.045, 0.14), (-0.035 + c * 0.05, -0.015 - r * 0.045, 0.155), steel)
box((-0.03, -0.27, 0.14), (0.03, -0.24, 0.16), blk)
box((0.15, -0.2, 0.06), (0.22, 0.2, 0.13), blk, 0.02)
cyl((0.185, -0.2, 0.09), (0.17, -0.45, 0.09), 0.008, case, 6)
cyl((0.17, -0.45, 0.09), (0.12, -0.28, 0.07), 0.008, case, 6)
export('payphone.glb', 'PAYPHONE')

# ================================================================ water cooler
# 2026-12-21 (룡: more detail and a real texture): an office floor cooler. A bevelled cabinet in worn off-white
# plastic (tex/cooler_body.jpg, drawn with OpenAI's image model and made seamless), a dark recessed bay with a grille
# drip tray, a red and a blue tap each with a push paddle, a collar the bottle sits in, a ribbed 5-gallon bottle
# with its neck down in the collar, a cup tube on the right side, side vents, a darker plinth and a power cord.
reset()


def img_mat(name, path, rough, metal=0.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = bpy.data.images.load(path)
    t.image.pack()
    nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    MATS[name] = m
    return m


white = img_mat('cooler_body', os.path.join(HERE, 'tex', 'cooler_body.jpg'), 0.5)
dark = mat('cooler_dark', (0.09, 0.09, 0.1), 0.55)
grey = mat('cooler_grey', (0.32, 0.32, 0.33), 0.5, 0.2)
blue = mat('cooler_bottle', (0.38, 0.6, 0.8), 0.08)
cap = mat('cooler_cap', (0.15, 0.32, 0.62), 0.4)
red = mat('cooler_red', (0.72, 0.1, 0.08), 0.4)
tapb = mat('cooler_tapblue', (0.1, 0.28, 0.72), 0.4)
paper = mat('cooler_cups', (0.92, 0.92, 0.9), 0.8)
W, D = 0.16, 0.16
# plinth and cabinet
box((-W + 0.01, 0.0, -D + 0.01), (W - 0.01, 0.05, D - 0.01), dark)
box((-W, 0.05, -D), (W, 0.98, D), white, 0.012)
# the top: a slightly wider lid and the collar the bottle stands in
box((-W - 0.005, 0.98, -D - 0.005), (W + 0.005, 1.0, D + 0.005), white, 0.006)
cyl((0, 1.0, 0), (0, 1.03, 0), 0.115, grey, 20)
# the recessed bay on the front (z = D): back panel set in 6 cm, a roof, side cheeks
box((-0.12, 0.6, D - 0.06), (0.12, 0.88, D - 0.055), dark)
box((-0.125, 0.875, D - 0.06), (0.125, 0.885, D + 0.002), white)
box((-0.125, 0.6, D - 0.06), (-0.115, 0.885, D + 0.002), white)
box((0.115, 0.6, D - 0.06), (0.125, 0.885, D + 0.002), white)
# the drip tray: a shallow box with a grille of slats over it, sticking out a little
box((-0.11, 0.6, D - 0.055), (0.11, 0.62, D + 0.035), grey)
for k in range(7):
    x = -0.09 + k * 0.03
    box((x - 0.006, 0.62, D - 0.05), (x + 0.006, 0.626, D + 0.03), dark)
# the taps under the roof: a spout and a paddle each
for x, m in ((-0.05, red), (0.05, tapb)):
    cyl((x, 0.875, D - 0.03), (x, 0.84, D - 0.03), 0.012, m, 10)
    box((x - 0.02, 0.85, D - 0.012), (x + 0.02, 0.87, D + 0.004), m, 0.003)
    box((x - 0.012, 0.89, D + 0.0), (x + 0.012, 0.91, D + 0.004), m)  # the hot / cold dot over each
# a blank maker's plate on the lower front, and a vent grille under it
box((-0.07, 0.48, D), (0.07, 0.52, D + 0.003), grey)
for k in range(5):
    y = 0.12 + k * 0.03
    box((-0.1, y, D), (0.1, y + 0.012, D + 0.003), dark)
# side vents on the left (x = -W)
for k in range(6):
    y = 0.2 + k * 0.035
    box((-W - 0.003, y, -0.08), (-W, y + 0.014, 0.08), dark)
# the bottle: neck down into the collar, a body with two ribs, the shoulder and the base on top
cyl((0, 1.01, 0), (0, 1.08, 0), 0.03, cap, 12)
cyl((0, 1.08, 0), (0, 1.12, 0), 0.07, blue, 16)
cyl((0, 1.12, 0), (0, 1.17, 0), 0.115, blue, 20)
cyl((0, 1.17, 0), (0, 1.43, 0), 0.13, blue, 22)
for y in (1.24, 1.34):
    cyl((0, y, 0), (0, y + 0.015, 0), 0.134, blue, 22)
cyl((0, 1.43, 0), (0, 1.45, 0), 0.12, blue, 20)
# the cup tube on the right side (x = +W), a cup showing at its foot, and two clips
cyl((W + 0.04, 0.62, 0.02), (W + 0.04, 0.98, 0.02), 0.035, white, 14)
cyl((W + 0.04, 0.58, 0.02), (W + 0.04, 0.62, 0.02), 0.03, paper, 14)
for y in (0.7, 0.9):
    box((W, y, 0.0), (W + 0.012, y + 0.02, 0.04), grey)
# the power cord from the back to the floor
cyl((0.08, 0.25, -D), (0.08, 0.25, -D - 0.04), 0.006, dark, 6)
cyl((0.08, 0.25, -D - 0.04), (0.08, 0.005, -D - 0.06), 0.006, dark, 6)
export('water_cooler.glb', 'WATER_COOLER')

# ================================================================ leaflet rack (back at z 0)
reset()
wire = mat('rack_wire', (0.4, 0.4, 0.42), 0.4, 0.8)
box((-0.3, -0.45, 0.0), (0.3, 0.45, 0.02), wire)
leaf_cols = ((0.8, 0.75, 0.6), (0.6, 0.7, 0.8), (0.85, 0.82, 0.78))
for i in range(3):
    y = -0.4 + i * 0.3
    box((-0.28, y, 0.02), (0.28, y + 0.02, 0.09), wire)
    box((-0.28, y, 0.085), (0.28, y + 0.12, 0.09), wire)
    for k in range(3):
        box((-0.25 + k * 0.17, y + 0.02, 0.04), (-0.12 + k * 0.17, y + 0.22, 0.05), mat(f'leaflet{i}{k}', leaf_cols[(i + k) % 3], 0.9))
export('leaflet_rack.glb', 'LEAFLET_RACK')

# ================================================================ statement-room table
reset()
ttop = mat('stmt_top', (0.4, 0.33, 0.24), 0.55, 0.0, (512, 0.06, 55, True))
tleg = mat('stmt_leg', (0.3, 0.31, 0.32), 0.4, 0.7)
box((-0.6, 0.72, -0.375), (0.6, 0.75, 0.375), ttop, 0.004)
for x in (-0.54, 0.54):
    for z in (-0.31, 0.31):
        box((x - 0.025, 0.0, z - 0.025), (x + 0.025, 0.72, z + 0.025), tleg)
export('table_small.glb', 'TABLE_SMALL')

# ================================================================ plant in a pot
# a rubber plant (2026-12-20, remade: nine flat boxes turned about the wrong axis read as a bare stick with three
# cards). Three woody stems of different heights, each with alternate leaves: a pointed oval, folded a little along
# the midrib and drooping at the tip, on a short stalk. Built straight in Blender space (z up), the pot's centre at 0.
reset()
pot = mat('pot', (0.45, 0.25, 0.16), 0.8, 0.0, (128, 0.08, 56))
soil = mat('soil', (0.12, 0.09, 0.07), 1.0)
leaf = mat('leaf', (0.07, 0.16, 0.06), 0.35)
stemm = mat('stem', (0.25, 0.2, 0.12), 0.8)
cyl((0, 0.0, 0), (0, 0.36, 0), 0.16, pot, 20)
cyl((0, 0.36, 0), (0, 0.38, 0), 0.175, pot, 20)
cyl((0, 0.35, 0), (0, 0.365, 0), 0.15, soil, 20)


def leaf_mesh(base, yaw, pitch, L, W):
    """A leaf from `base` (Blender coords): along its length x, across y, up z, then pitched up and turned by yaw."""
    bm = bmesh.new()
    rows = []
    n = 7
    for k in range(n + 1):
        t = k / n
        half = W / 2 * math.sin(math.pi * min(1.0, t * 1.08)) ** 0.8  # wide in the middle, a point at the tip
        droop = -0.35 * L * t * t  # the tip hangs
        fold = 0.18 * half  # the halves lift a little either side of the midrib
        x = L * t
        rows.append([bm.verts.new((x, -half, droop + fold)), bm.verts.new((x, 0, droop)), bm.verts.new((x, half, droop + fold))])
    for k in range(n):
        a, b = rows[k], rows[k + 1]
        for c in range(2):
            if (a[c].co - a[c + 1].co).length < 1e-6 and (b[c].co - b[c + 1].co).length < 1e-6:
                continue
            bm.faces.new((a[c], b[c], b[c + 1], a[c + 1]))
    me = bpy.data.meshes.new('leaf')
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('part', me)
    bpy.context.collection.objects.link(o)
    o.rotation_euler = (0, -pitch, yaw)
    o.location = base
    bpy.context.view_layer.objects.active = o
    for s2 in bpy.context.scene.objects:
        s2.select_set(s2 == o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me.materials.append(leaf)
    PARTS.append(o)


GOLD = math.radians(137.5)
k = 0
for sx, sz, top, lean in ((0.0, 0.0, 1.0, (0.03, 0.02)), (0.06, -0.05, 0.82, (0.1, -0.07)), (-0.06, 0.04, 0.68, (-0.09, 0.08))):
    # a stem from the soil, leaning a little outward (game coords: x, y up, z)
    tip = (sx + lean[0], top, sz + lean[1])
    cyl((sx, 0.36, sz), tip, 0.011, stemm, 8)
    y = 0.5
    while y < top - 0.02:
        f = (y - 0.36) / (top - 0.36)
        px, pz = sx + lean[0] * f, sz + lean[1] * f
        yaw = k * GOLD
        k += 1
        # a short stalk out from the stem, then the leaf; low leaves big and drooping, high ones small and lifted
        dx, dz = math.cos(yaw), math.sin(yaw)
        stalk = (px + dx * 0.035, y + 0.012, pz + dz * 0.035)
        cyl((px, y, pz), stalk, 0.004, stemm, 5)
        L = 0.24 - 0.08 * f
        leaf_mesh(g(*stalk), -yaw if False else math.atan2(-dz, dx), math.radians(10 + 35 * f), L, L * 0.42)
        y += 0.07 - 0.02 * f
    # the folded new leaf at the top
    leaf_mesh(g(*tip), k * GOLD, math.radians(70), 0.09, 0.025)
export('plant_pot.glb', 'PLANT_POT')

# ================================================================ wall clock (back at z 0)
reset()
rim = mat('clock_rim', (0.08, 0.08, 0.09), 0.5)
face = mat('clock_face', (0.9, 0.89, 0.84), 0.6)
cyl((0, 0, 0.0), (0, 0, 0.05), 0.16, rim, 24)
cyl((0, 0, 0.05), (0, 0, 0.052), 0.145, face, 24)
for i in range(12):
    a = i * math.pi / 6
    box((math.sin(a) * 0.125 - 0.004, math.cos(a) * 0.125 - 0.012, 0.052), (math.sin(a) * 0.125 + 0.004, math.cos(a) * 0.125 + 0.012, 0.054), rim)
box((-0.004, -0.005, 0.054), (0.004, 0.09, 0.057), rim)
box((-0.004, -0.005, 0.057), (0.06, 0.004, 0.06), rim)
export('wall_clock.glb', 'WALL_CLOCK')

# ================================================================ tissue box
reset()
box((-0.12, 0.0, -0.06), (0.12, 0.09, 0.06), mat('tissue_box', (0.55, 0.62, 0.68), 0.7))
box((-0.03, 0.09, -0.02), (0.03, 0.13, 0.02), mat('tissue', (0.95, 0.95, 0.93), 0.9))
export('tissue_box.glb', 'TISSUE_BOX')
