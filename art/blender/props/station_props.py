"""
KREVLIS — GRAVEHILL police station props, one GLB each (written into public/assets/models/):
  chair_office.glb   swivel office chair: five-star base, casters, gas cylinder, seat, back, arms   (front +Z)
  desk_homicide.glb  steel desk 1.8 x 0.8 with a drawer pedestal, a monitor (its screen a mesh 'screen'),
                     keyboard, mouse, a tower under the desk, paper piles                           (sitter at -Z)
  desk_phone.glb     beige desk phone with a coiled cord                                           (front -Z)
  table_meeting.glb  the briefing table, 1.4 x 6.0, top at 0.77, steel legs and apron                (long along Z)
  whiteboard.glb     the whiteboard's aluminium frame, pen tray, three markers, an eraser           (front +Z)
  caseboard.glb      the case board's frame and cork behind it, 5.0 x 1.2 inside                    (front +Z)
  lamp_pendant.glb   a hanging fluorescent fitting: housing, diffuser, two cables 'PROP_cable_*'     (top at y 0)
                     each cable 1 m tall from y 0 up; the game stretches them to the ceiling

Run:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -P art/blender/props/station_props.py

Everything is written in GAME coordinates (metres, Y up, +Z forward); g() turns them into Blender's (Z up),
and the glTF exporter turns them back. Origins sit on the floor (y 0) except the lamp and the wall boards.
"""
import bpy
import bmesh
import math
import os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'assets', 'models')


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def g(x, y, z):
    """game (x, y up, z) -> Blender (x, -z, y)"""
    return (x, -z, y)


MATS = {}


def noise_img(name, size, base, amp, seed, scale=8, streak=False):
    rng = np.random.default_rng(seed)
    n = rng.normal(0, 1, (size // scale, size // scale)).astype(np.float32)
    n = np.kron(n, np.ones((scale, scale), np.float32))
    for k in (1, 2, 3):
        n = (n + np.roll(n, scale // 2, 0) + np.roll(n, scale // 2, 1)) / 3
    fine = rng.normal(0, 1, (size, size)).astype(np.float32)
    v = n * 0.7 + fine * 0.3
    if streak:
        v = v * 0.5 + np.repeat(rng.normal(0, 1, (1, size)).astype(np.float32), size, 0) * 0.5
    rgb = np.clip(np.array(base, np.float32)[None, None, :] * (1 + amp * v[..., None]), 0, 1)
    arr = np.concatenate([rgb, np.ones((size, size, 1), np.float32)], -1)
    img = bpy.data.images.new(name, size, size, alpha=False)
    img.pixels.foreach_set(arr.ravel())
    img.pack()
    return img


# Poly Haven CC0 surfaces (2026-12-21, art/textures/polyhaven/, listed in art/textures/CREDITS.md): material name ->
# asset. Each picture is brought to the material's own colour and roughness on average (its grain, scratches and
# weave kept), so the props keep the look the design gave them and gain a real surface; one tile covers 1 m.
PH_DIR = os.path.join(ROOT, 'art', 'textures', 'polyhaven')
PH = {
    'desk_top': 'wood_table_001', 'table_top': 'wood_table_001', 'desk_counter': 'wood_table_001',
    'stmt_top': 'wood_table_001', 'board_frame': 'wood_table_001',
    'desk_steel': 'blue_metal_plate', 'phone_case': 'blue_metal_plate',
    'chair_chrome': 'metal_plate_02', 'desk_chrome': 'metal_plate_02', 'board_alu': 'metal_plate_02',
    'seat_steel': 'metal_plate_02', 'table_steel': 'metal_plate_02', 'stmt_leg': 'metal_plate_02',
    'rack_wire': 'metal_plate_02',
    'chair_mesh': 'fabric_pattern_07',
    'seat_shell': 'weathered_pvc_tank',
}


def ph_img(name, file, target, data):
    """Loads a Poly Haven map and rescales it so its mean is `target` (per channel for colour, one value for data)."""
    src = bpy.data.images.load(os.path.join(PH_DIR, file))
    w, h = src.size
    a = np.array(src.pixels[:], np.float32).reshape(h, w, 4)
    bpy.data.images.remove(src)
    if data:
        v = a[..., :3].mean(-1, keepdims=True)
        v = np.clip(v * (target / max(1e-4, float(v.mean()))), 0.35, 1.0)  # a floor: glossy specks glinted white
        rgb = np.repeat(v, 3, -1)
    else:
        mean = a[..., :3].reshape(-1, 3).mean(0)
        rgb = np.clip(a[..., :3] * (np.array(target, np.float32) / np.maximum(mean, 1e-4)), 0, 1)
    img = bpy.data.images.new(name, w, h, alpha=False, is_data=data)
    img.pixels.foreach_set(np.concatenate([rgb, np.ones((h, w, 1), np.float32)], -1).ravel())
    if data:
        img.colorspace_settings.is_data = True
    img.pack()
    return img


def mat(name, color, rough, metal=0.0, tex=None, emit=None):
    """PBR material; tex = (size, amp, seed[, streak]) adds a base-colour image with fine variation. A name in PH
    takes its Poly Haven colour, roughness and normal maps instead."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if name in PH:
        a = PH[name]
        c = nt.nodes.new('ShaderNodeTexImage')
        c.image = ph_img(name + '_col', f'{a}_diff_1k.jpg', color, False)
        nt.links.new(c.outputs['Color'], b.inputs['Base Color'])
        r = nt.nodes.new('ShaderNodeTexImage')
        r.image = ph_img(name + '_rough', f'{a}_rough_1k.jpg', rough, True)
        nt.links.new(r.outputs['Color'], b.inputs['Roughness'])
        nimg = bpy.data.images.load(os.path.join(PH_DIR, f'{a}_nor_gl_1k.jpg'))
        nimg.colorspace_settings.is_data = True
        nimg.pack()
        nn = nt.nodes.new('ShaderNodeTexImage')
        nn.image = nimg
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = 0.4  # full strength sparkled at a distance
        nt.links.new(nn.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    elif tex:
        img = noise_img(name + '_col', tex[0], color, tex[1], tex[2], streak=len(tex) > 3 and tex[3])
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = img
        nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    if emit:
        b.inputs['Emission Color'].default_value = (*emit[0], 1)
        b.inputs['Emission Strength'].default_value = emit[1]
    MATS[name] = m
    return m


PARTS = []


def box(mn, mx, m, bevel=0.0, name='part'):
    """An axis-aligned box from game-space corners."""
    cx, cy, cz = [(a + b) / 2 for a, b in zip(mn, mx)]
    sx, sy, sz = [abs(b - a) for a, b in zip(mn, mx)]
    bpy.ops.mesh.primitive_cube_add(size=1, location=g(cx, cy, cz))
    o = bpy.context.object
    o.name = name
    o.scale = (sx, sz, sy)
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        md = o.modifiers.new('b', 'BEVEL')
        md.width = bevel
        md.segments = 1
        md.limit_method = 'ANGLE'
        bpy.ops.object.modifier_apply(modifier='b')
    o.data.materials.append(m)
    PARTS.append(o)
    return o


def cyl(a, b, r, m, seg=10, name='part'):
    """A cylinder between two game-space points."""
    A, B = np.array(g(*a), float), np.array(g(*b), float)
    d = B - A
    L = float(np.linalg.norm(d))
    bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=L, location=tuple((A + B) / 2))
    o = bpy.context.object
    o.name = name
    z = np.array([0, 0, 1.0])
    u = d / L
    ax = np.cross(z, u)
    if np.linalg.norm(ax) > 1e-6:
        o.rotation_mode = 'AXIS_ANGLE'
        o.rotation_axis_angle = (math.acos(max(-1, min(1, float(u @ z)))), *(ax / np.linalg.norm(ax)))
    elif u[2] < 0:
        o.rotation_euler = (math.pi, 0, 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    o.data.materials.append(m)
    PARTS.append(o)
    return o


def uv_all():
    for o in PARTS:
        bpy.context.view_layer.objects.active = o
        for s in bpy.context.scene.objects:
            s.select_set(s == o)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.cube_project(cube_size=1.0, scale_to_bounds=False)
        bpy.ops.object.mode_set(mode='OBJECT')


def export(fname, root_name, keep=()):
    """Joins every part not named in `keep` into one mesh, then writes the GLB; prints tris and lowest point."""
    uv_all()
    rest = [o for o in PARTS if not any(o.name.startswith(k) for k in keep)]
    for s in bpy.context.scene.objects:
        s.select_set(s in rest)
    bpy.context.view_layer.objects.active = rest[0]
    bpy.ops.object.join()
    main = bpy.context.object
    main.name = root_name
    tris = 0
    lowest = 1e9
    for o in bpy.context.scene.objects:
        if o.type != 'MESH':
            continue
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        tris += len(bm.faces)
        lowest = min(lowest, min((o.matrix_world @ v.co).z for v in bm.verts))
        bm.free()
    path = os.path.join(OUT, fname)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True,
                              export_image_format='JPEG', export_image_quality=85)  # PNG made the textured props 2-6 MB each
    print(f'[props] {fname}: {tris} tris, lowest y {lowest:.3f}')
    PARTS.clear()
    MATS.clear()


# ================================================================ office chair (front +Z, seat top 0.48)
reset()
mesh_blk = mat('chair_mesh', (0.06, 0.06, 0.065), 0.8, 0.0, (256, 0.25, 3))
plast = mat('chair_plastic', (0.04, 0.04, 0.045), 0.5)
chrome = mat('chair_chrome', (0.55, 0.56, 0.58), 0.25, 1.0)
for i in range(5):
    a = i * 2 * math.pi / 5
    ex, ez = math.sin(a) * 0.3, math.cos(a) * 0.3
    cyl((0, 0.09, 0), (ex, 0.065, ez), 0.018, plast, 8)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=5, radius=0.028, location=g(ex, 0.028, ez))
    c = bpy.context.object
    c.data.materials.append(plast)
    PARTS.append(c)
cyl((0, 0.08, 0), (0, 0.3, 0), 0.03, plast, 10)
cyl((0, 0.3, 0), (0, 0.42, 0), 0.016, chrome, 10)
box((-0.12, 0.42, -0.12), (0.12, 0.44, 0.12), plast)
box((-0.25, 0.44, -0.24), (0.25, 0.48, 0.24), mesh_blk, 0.015)
# back (2026-12-21, 룡: it floated with nothing joining it to the seat): an L-shaped spine, a bar under the seat from
# the mechanism plate out behind the seat, then up behind the back, and the padded back screwed to its face; no tilt
# (a tilted back left a gap at its foot)
box((-0.03, 0.4, -0.13), (0.03, 0.43, -0.3), plast)
box((-0.03, 0.4, -0.33), (0.03, 0.86, -0.29), plast)
box((-0.23, 0.56, -0.29), (0.23, 1.04, -0.25), mesh_blk, 0.015)
# arms: a bracket under the seat out to each side, the post up from it, and the pad
for sx in (-1, 1):
    box((sx * 0.11 if sx > 0 else -0.27, 0.41, -0.04), (0.27 if sx > 0 else -0.11, 0.43, 0.0), plast)
    box((sx * 0.25 - 0.015, 0.41, -0.04), (sx * 0.25 + 0.015, 0.66, 0.0), plast)
    box((sx * 0.25 - 0.035, 0.66, -0.16), (sx * 0.25 + 0.035, 0.69, 0.1), plast, 0.01)
export('chair_office.glb', 'CHAIR_OFFICE')

# ================================================================ Homicide desk + computer set (sitter at -Z)
reset()
steel = mat('desk_steel', (0.36, 0.38, 0.37), 0.5, 0.6, (512, 0.08, 11))
lam = mat('desk_top', (0.42, 0.4, 0.35), 0.6, 0.0, (512, 0.06, 12, True))
blk = mat('pc_black', (0.035, 0.035, 0.04), 0.45)
beige = mat('pc_beige', (0.58, 0.55, 0.47), 0.6, 0.0, (256, 0.05, 13))
paper = mat('paper', (0.82, 0.8, 0.72), 0.9, 0.0, (256, 0.05, 14))
folder = mat('folder', (0.55, 0.42, 0.22), 0.8)
chrome = mat('desk_chrome', (0.55, 0.56, 0.58), 0.25, 1.0)
screen = mat('screen', (0.02, 0.04, 0.05), 0.2, 0.0, None, ((0.2, 0.3, 0.32), 0.6))
box((-0.9, 0.72, -0.4), (0.9, 0.76, 0.4), lam, 0.004)
# pedestal (left, three drawers on the sitter's side), right end panel, modesty panel at the back
box((-0.88, 0.0, -0.38), (-0.44, 0.72, 0.38), steel)
for i, (y0, y1) in enumerate(((0.04, 0.3), (0.32, 0.5), (0.52, 0.7))):
    box((-0.86, y0, -0.395), (-0.46, y1, -0.38), steel, name='drawer')
    box((-0.7, y1 - 0.06, -0.41), (-0.62, y1 - 0.045, -0.395), chrome, name='pull')
box((0.8, 0.0, -0.38), (0.88, 0.72, 0.38), steel)
box((-0.44, 0.3, 0.33), (0.8, 0.7, 0.35), steel)
# monitor: CRT-era beige box would be too old; a 2000s flat panel on a stand
box((-0.08, 0.76, 0.14), (0.08, 0.775, 0.26), blk)
box((-0.025, 0.775, 0.22), (0.025, 0.98, 0.25), blk)
box((-0.3, 0.97, 0.21), (0.3, 1.35, 0.26), blk, 0.008)
scr = box((-0.27, 1.0, 0.205), (0.27, 1.32, 0.21), screen, name='screen')
# keyboard, mouse and its pad, a tower on the floor, paper piles and a folder
box((-0.23, 0.76, -0.22), (0.23, 0.785, -0.06), beige, 0.004)
box((-0.22, 0.785, -0.21), (0.22, 0.79, -0.07), mat('keys', (0.5, 0.48, 0.42), 0.7))
box((0.3, 0.76, -0.2), (0.5, 0.763, -0.02), blk)
box((0.38, 0.763, -0.14), (0.44, 0.785, -0.05), beige, 0.008)
box((0.45, 0.0, -0.15), (0.65, 0.45, 0.3), beige, 0.006)  # clear of the modesty panel (z 0.33)
box((0.47, 0.38, -0.105), (0.63, 0.4, -0.1), blk)
box((-0.75, 0.76, -0.25), (-0.47, 0.82, 0.12), paper)
box((-0.73, 0.82, -0.23), (-0.49, 0.85, 0.1), paper)
box((0.55, 0.76, 0.05), (0.85, 0.79, 0.3), folder)
export('desk_homicide.glb', 'DESK_HOMICIDE', keep=('screen',))

# ================================================================ desk phone (front -Z: the keypad faces the sitter)
reset()
pb = mat('phone_beige', (0.62, 0.58, 0.48), 0.55, 0.0, (128, 0.05, 21))
pk = mat('phone_keys', (0.3, 0.29, 0.26), 0.6)
box((-0.11, 0.0, -0.12), (0.11, 0.05, 0.12), pb, 0.01)
box((-0.1, 0.05, -0.11), (0.1, 0.07, 0.02), pb, 0.008)
for r in range(4):
    for c in range(3):
        box((-0.06 + c * 0.04, 0.07, -0.1 + r * 0.03), (-0.035 + c * 0.04, 0.076, -0.08 + r * 0.03), pk)
# the handset across the top, its ends in the cradle
box((-0.12, 0.07, 0.04), (0.12, 0.1, 0.1), pb, 0.012)
box((-0.12, 0.05, 0.03), (-0.07, 0.075, 0.11), pb, 0.01)
box((0.07, 0.05, 0.03), (0.12, 0.075, 0.11), pb, 0.01)
# the coiled cord: a short helix from the side of the base to the handset
pts = []
for i in range(28):
    t = i / 27
    a = t * 14 * math.pi
    pts.append((-0.13 - 0.05 * t + 0.008 * math.cos(a), 0.03 + 0.008 * math.sin(a), 0.05 - 0.06 * t))
for a, b in zip(pts, pts[1:]):
    cyl(a, b, 0.003, pk, 4)
export('desk_phone.glb', 'DESK_PHONE')

# ================================================================ briefing table (centred, long along Z)
reset()
top = mat('table_top', (0.18, 0.18, 0.19), 0.45, 0.0, (512, 0.06, 31, True))
leg = mat('table_steel', (0.12, 0.12, 0.13), 0.4, 0.7)
box((-0.7, 0.72, -3.0), (0.7, 0.77, 3.0), top, 0.005)
for z in (-2.85, 0.0, 2.85):
    for x in (-0.62, 0.62):
        box((x - 0.03, 0.0, z - 0.03), (x + 0.03, 0.72, z + 0.03), leg)
    box((-0.62, 0.66, z - 0.02), (0.62, 0.72, z + 0.02), leg)
    box((-0.66, 0.0, z - 0.04), (-0.58, 0.02, z + 0.04), leg)
    box((0.58, 0.0, z - 0.04), (0.66, 0.02, z + 0.04), leg)
for x in (-0.62, 0.62):
    box((x - 0.015, 0.66, -2.85), (x + 0.015, 0.72, 2.85), leg)
export('table_meeting.glb', 'TABLE_MEETING')

# ================================================================ whiteboard frame, tray, markers (front +Z, centre at 0, 0)
reset()
alu = mat('board_alu', (0.62, 0.63, 0.64), 0.35, 0.9)
W, H = 3.0, 1.5
for (mn, mx) in (((-W / 2 - 0.03, -H / 2 - 0.03, -0.02), (W / 2 + 0.03, -H / 2, 0.025)),
                 ((-W / 2 - 0.03, H / 2, -0.02), (W / 2 + 0.03, H / 2 + 0.03, 0.025)),
                 ((-W / 2 - 0.03, -H / 2, -0.02), (-W / 2, H / 2, 0.025)),
                 ((W / 2, -H / 2, -0.02), (W / 2 + 0.03, H / 2, 0.025))):
    box(mn, mx, alu, 0.004)
box((-1.0, -H / 2 - 0.06, 0.0), (1.0, -H / 2 - 0.03, 0.08), alu)
box((-1.0, -H / 2 - 0.03, 0.06), (1.0, -H / 2 - 0.01, 0.08), alu)
for i, col in enumerate(((0.05, 0.05, 0.06), (0.6, 0.06, 0.05), (0.05, 0.15, 0.5))):
    cyl((-0.6 + i * 0.16, -H / 2 - 0.015, 0.035), (-0.48 + i * 0.16, -H / 2 - 0.015, 0.035), 0.009, mat(f'marker{i}', col, 0.5), 8)
box((0.3, -H / 2 - 0.03, 0.01), (0.45, -H / 2 + 0.01, 0.06), mat('eraser', (0.1, 0.1, 0.11), 0.8))
export('whiteboard.glb', 'WHITEBOARD')

# ================================================================ case board: frame and cork (front +Z, centre at 0, 0)
reset()
cork = mat('cork', (0.48, 0.34, 0.2), 0.95, 0.0, (512, 0.25, 41))
wood = mat('board_frame', (0.25, 0.18, 0.12), 0.7, 0.0, (256, 0.08, 42, True))
W, H = 5.0, 1.2
box((-W / 2, -H / 2, -0.03), (W / 2, H / 2, -0.012), cork)
for (mn, mx) in (((-W / 2 - 0.05, -H / 2 - 0.05, -0.03), (W / 2 + 0.05, -H / 2, 0.02)),
                 ((-W / 2 - 0.05, H / 2, -0.03), (W / 2 + 0.05, H / 2 + 0.05, 0.02)),
                 ((-W / 2 - 0.05, -H / 2, -0.03), (-W / 2, H / 2, 0.02)),
                 ((W / 2, -H / 2, -0.03), (W / 2 + 0.05, H / 2, 0.02))):
    box(mn, mx, wood, 0.006)
export('caseboard.glb', 'CASEBOARD')

# ================================================================ pendant fluorescent fitting (top at y 0, hangs below)
reset()
house = mat('lamp_housing', (0.75, 0.75, 0.72), 0.45, 0.3)
diff = mat('lamp_diffuser', (0.9, 0.89, 0.84), 0.3, 0.0, None, ((0.95, 0.94, 0.86), 4.0))
box((-0.62, -0.1, -0.16), (0.62, 0.0, 0.16), house, 0.006)
box((-0.6, -0.11, -0.14), (0.6, -0.1, 0.14), diff)
for e in (-0.6, 0.6):
    box((e - 0.02, -0.105, -0.16), (e + 0.02, 0.0, 0.16), house)
for x in (-0.45, 0.45):
    box((x - 0.03, 0.0, -0.03), (x + 0.03, 0.02, 0.03), house)
    cyl((x, 0.0, 0.0), (x, 1.0, 0.0), 0.0025, mat('cable', (0.6, 0.6, 0.62), 0.3, 1.0), 4, name=f'PROP_cable_{"w" if x < 0 else "e"}')
export('lamp_pendant.glb', 'LAMP_PENDANT', keep=('PROP_cable',))
