"""The pedestrian crossing in front of the West Tenements (street zone): road markings and the two signal poles.

Built in the street zone's own coordinates (game x, y, z in metres; Blender (x, y, z) = game (x, -z, y)),
so the game adds the file at the origin. Run headless:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup --python-exit-code 1 -P tools/blender/crossing_street.py -- --outdir public/assets/models

Road (world.ts buildStreet): z -15.25 (far kerb) .. -7.25 (near kerb), x -60 .. 14, the crossing x -31.9 .. -28.9.
Two lanes, one each way: the near lane runs +x, the far lane -x.

Names the game drives (world.ts crossingSignals): materials flash_a / flash_b (the two yellow lamps of each pole, lit
in turn), walk_red / walk_green (the pedestrian heads). Nodes ANIM_* stay separate meshes. COL_* become colliders.
"""
import bpy
import bmesh
import math
import os
import sys

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUTDIR = argv[argv.index("--outdir") + 1] if "--outdir" in argv else "."
TEX = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tex")

for ob in list(bpy.data.objects):
    bpy.data.objects.remove(ob, do_unlink=True)

_M = {}


def mat(name, rgb, rough=0.8, metal=0.0, img=None, alpha=False):
    if name in _M:
        return _M[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if img:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(os.path.join(TEX, img))
        nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
        if alpha:
            nt.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
            m.blend_method = "BLEND" if hasattr(m, "blend_method") else None
    _M[name] = m
    return m


POLE = mat("pole_steel", (0.16, 0.17, 0.17), 0.55, 0.6)
HOUSING = mat("signal_housing", (0.05, 0.055, 0.05), 0.6, 0.2)
FLASH_A = mat("flash_a", (0.55, 0.38, 0.05), 0.3)
FLASH_B = mat("flash_b", (0.55, 0.38, 0.05), 0.3)
RED = mat("walk_red", (1, 1, 1), 0.4, img="walk_red_s.png")
GREEN = mat("walk_green", (1, 1, 1), 0.4, img="walk_green_s.png")
SIGN = mat("xsign", (1, 1, 1), 0.7, img="xsign_s.png", alpha=True)
WHITE = mat("line_white", (1, 1, 1), 0.7, img="line_white.png", alpha=True)
YELLOW = mat("line_yellow", (1, 1, 1), 0.7, img="line_yellow.png", alpha=True)


def link(ob, parent=None):
    bpy.context.scene.collection.objects.link(ob)
    if parent:
        ob.parent = parent
    return ob


def g2b(x, y, z):
    return (x, -z, y)


def box(name, mn, mx, m, parent=None):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(m)
    ob = link(bpy.data.objects.new(name, me), parent)
    c = [(a + b) / 2 for a, b in zip(mn, mx)]
    s = [abs(b - a) for a, b in zip(mn, mx)]
    ob.location = g2b(*c)
    ob.scale = (s[0], s[2], s[1])
    return ob


def cyl(name, x, y0, y1, z, r, m, seg=16, parent=None):
    """Upright cylinder (game y up)."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=y1 - y0)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(m)
    ob = link(bpy.data.objects.new(name, me), parent)
    ob.location = g2b(x, (y0 + y1) / 2, z)
    return ob


def disc_x(name, x, y, z, r, m, facing):
    """A lens disc facing +x or -x (facing = 1 / -1), with a hood above it."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=r, radius2=r, depth=0.02)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(m)
    ob = link(bpy.data.objects.new(name, me))
    ob.location = g2b(x, y, z)
    ob.rotation_euler = (0, math.pi / 2, 0)
    box(name + "_hood", (x + facing * 0.0, y + r * 0.9, z - r * 1.1), (x + facing * 0.16, y + r * 1.05, z + r * 1.1), HOUSING)
    return ob


def quad(name, corners, m, u_len=1.0):
    """A flat quad from four game-space corners (counter-clockwise from above), u repeating u_len times."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([g2b(*c) for c in corners], [], [(0, 1, 2, 3)])
    me.update()
    uv = me.uv_layers.new()
    for i, (u, v) in enumerate([(0, 0), (u_len, 0), (u_len, 1), (0, 1)]):
        uv.data[i].uv = (u, v)
    me.materials.append(m)
    return link(bpy.data.objects.new(name, me))


Y = -0.012  # just above the road plane (-0.02), under the crossing bars (-0.008)


def line_x(name, x0, x1, zc, w, m):
    """A painted line along x."""
    quad(name, [(x0, Y, zc + w / 2), (x1, Y, zc + w / 2), (x1, Y, zc - w / 2), (x0, Y, zc - w / 2)], m, (x1 - x0) / 3.0)


def line_z(name, xc, z0, z1, w, m):
    """A painted line across the road (along z)."""
    quad(name, [(xc - w / 2, Y, z1), (xc - w / 2, Y, z0), (xc + w / 2, Y, z0), (xc + w / 2, Y, z1)], m, (z1 - z0) / 3.0)


# ------------------------------------------------------------------ markings
X0, X1 = -60.0, 14.0
GAP0, GAP1 = -32.4, -28.4  # lines stop short of the crossing bars
for k, (a, b) in enumerate([(X0, GAP0), (GAP1, X1)]):
    line_x(f"centre_n{k}", a, b, -11.14, 0.12, YELLOW)
    line_x(f"centre_s{k}", a, b, -11.36, 0.12, YELLOW)
    line_x(f"edge_n{k}", a, b, -8.05, 0.15, WHITE)
    line_x(f"edge_s{k}", a, b, -14.45, 0.15, WHITE)
# stop lines before the crossing, on the side each lane comes from
line_z("stop_near", -33.9, -11.0, -8.13, 0.45, WHITE)  # near lane, traffic heading +x
line_z("stop_far", -26.9, -14.37, -11.5, 0.45, WHITE)  # far lane, traffic heading -x


# ------------------------------------------------------------------ poles
def pole(tag, x, z, face):
    """A signal pole at (x, z); its pedestrian head faces the other kerb (face = +1: +z, -1: -z)."""
    root = link(bpy.data.objects.new("POLE_" + tag, None))
    cyl(f"{tag}_base", x, 0, 0.12, z, 0.11, POLE)
    cyl(f"{tag}_pole", x, 0, 3.55, z, 0.055, POLE)
    cyl(f"{tag}_cap", x, 3.55, 3.6, z, 0.07, POLE)
    # the two amber flashers on a short crossbar along z, lenses facing both ways along the road
    box(f"{tag}_bar", (x - 0.03, 3.33, z - 0.42), (x + 0.03, 3.39, z + 0.42), POLE)
    for k, (dz, m) in enumerate([(-0.3, FLASH_A), (0.3, FLASH_B)]):
        zc = z + dz
        box(f"{tag}_lamp{k}", (x - 0.1, 3.18, zc - 0.13), (x + 0.1, 3.44, zc + 0.13), HOUSING)
        for s in (1, -1):
            lens = disc_x(f"ANIM_{tag}_lens{k}{'pn'[s < 0]}", x + s * 0.105, 3.31, zc, 0.1, m, s)
            lens.parent = root
    # the pedestrian head: housing, red man above, green man below, a visor over each
    hz = z + face * 0.14
    box(f"{tag}_head", (x - 0.17, 2.15, hz - face * 0.1), (x + 0.17, 2.85, hz + face * 0.1), HOUSING)
    fz = hz + face * 0.101
    for name, y0, m in (("red", 2.52, RED), ("green", 2.18, GREEN)):
        c = [(x - 0.14, y0, fz), (x + 0.14, y0, fz), (x + 0.14, y0 + 0.3, fz), (x - 0.14, y0 + 0.3, fz)]
        if face < 0:
            c = [c[1], c[0], c[3], c[2]]
        q = quad(f"ANIM_{tag}_walk_{name}", [(p[0], p[1], p[2]) for p in c], m)
        q.parent = root
        box(f"{tag}_visor_{name}", (x - 0.16, y0 + 0.3, fz), (x + 0.16, y0 + 0.32, fz + face * 0.12), HOUSING)
    # the yellow crossing sign, facing the road (diamond texture on a square)
    sx = x + 0.07
    sz0, sz1 = z - 0.32, z + 0.32
    quad(f"{tag}_sign", [(sx, 1.55, sz1), (sx, 1.55, sz0), (sx, 2.05, sz0), (sx, 2.05, sz1)][::1], SIGN)
    # one quad, drawn on both sides in the game (world.ts)
    box(f"{tag}_sign_clamp", (x - 0.07, 1.75, z - 0.04), (x + 0.07, 1.85, z + 0.04), POLE)
    # collider (only the near pole stands where the player can walk)
    col = box("COL_" + tag, (x - 0.12, 0, z - 0.12), (x + 0.12, 1, z + 0.12), POLE)
    col.hide_render = True


pole("near", -32.4, -6.95, -1)
pole("far", -28.4, -15.55, 1)

bpy.ops.export_scene.gltf(
    filepath=os.path.join(OUTDIR, "crossing_street.glb"),
    export_format="GLB",
    export_yup=True,
    export_apply=True,
    export_materials="EXPORT",
    export_image_format="AUTO",
)
print("wrote crossing_street.glb")
