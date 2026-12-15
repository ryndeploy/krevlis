"""Chapter 1 furniture, built as bevelled boxes in the game's own coordinates.

Every file here is a PLACEHOLDER: simple shapes standing in until real models
exist. The game only shows placeholders in dev / artifact / ?debug builds.

Run headless (writes four .glb files into the folder given by --outdir):
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup --python-exit-code 1 -P tools/blender/furniture_ch01.py -- --outdir public/assets/models

Coordinates: game (x, y, z) in metres, Y up. Blender is Z up, so
  Blender (x, y, z) = game (x, -z, y)
glTF export with "+Y up" turns it back into game axes. Every piece is placed
where the code-built box it replaces was (see src/chapters/ch01/scene.ts).

Names: COL_* objects become colliders in the game and are never drawn.
"""
import bpy
import bmesh
import sys
import math

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUTDIR = argv[argv.index("--outdir") + 1] if "--outdir" in argv else "."

# ------------------------------------------------------------------ materials
# Albedo kept dark on purpose: the CCTV pass in the game washes out bright surfaces.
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


WOOD_D = mat("wood_dark", (0.09, 0.06, 0.045), 0.6)
WOOD_M = mat("wood_mid", (0.17, 0.12, 0.085), 0.65)
FABRIC = mat("fabric_grey", (0.11, 0.12, 0.12), 0.95)
FABRIC2 = mat("fabric_dark", (0.07, 0.08, 0.08), 0.95)
SHEET = mat("bedding", (0.2, 0.21, 0.19), 0.98)
WHITE = mat("enamel_white", (0.28, 0.29, 0.28), 0.35)
METAL = mat("metal_brushed", (0.25, 0.26, 0.26), 0.35, 0.9)
BLACK = mat("black_plastic", (0.02, 0.02, 0.02), 0.5)
COL_MAT = None


def clean():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for me in list(bpy.data.meshes):
        if me.users == 0:
            bpy.data.meshes.remove(me)


def box_mesh(name, mn, mx):
    """Axis-aligned box from game-space min/max corners, placed in Blender space."""
    x0, x1 = mn[0], mx[0]
    y0, y1 = -mx[2], -mn[2]   # game z is -Blender y
    z0, z1 = mn[1], mx[1]    # game y is Blender z
    me = bpy.data.meshes.new(name)
    verts = [
        (x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
        (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1),
    ]
    faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    me.from_pydata(verts, [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def part(name, mn, mx, m, parent=None, bevel=0.012):
    """A visible, softly bevelled box."""
    ob = box_mesh(name, mn, mx)
    ob.data.materials.append(m)
    if bevel > 0:
        mod = ob.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
    if parent is not None:
        ob.parent = parent
    return ob


def collider(name, mn, mx, parent=None):
    """Invisible collision box (COL_ prefix). Exported, read by the game, not drawn."""
    ob = box_mesh("COL_" + name, mn, mx)
    ob.hide_render = True
    if parent is not None:
        ob.parent = parent
    return ob


def empty(name, game_pos, rot_y=0.0):
    """Group node at a game-space position, turned about game Y (three.js rotation.y)."""
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.location = (game_pos[0], -game_pos[2], game_pos[1])
    e.rotation_euler = (0, 0, rot_y)
    return e


def export(path):
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=False,
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    print("wrote", path)


# ------------------------------------------------------------------ sets
SCREEN = mat("tv_screen", (0.01, 0.012, 0.014), 0.08)


def bedroom():
    # bed: frame, mattress, duvet, two pillows, headboard (scene.ts bed block)
    part("bed_frame", (-8.13, 0.0, -2.93), (-6.10, 0.32, -1.33), WOOD_M)
    part("bed_mattress", (-8.05, 0.32, -2.88), (-6.15, 0.50, -1.38), SHEET, bevel=0.03)
    part("bed_duvet", (-7.40, 0.50, -2.88), (-6.15, 0.57, -1.38), FABRIC, bevel=0.03)
    part("bed_pillow_a", (-7.90, 0.50, -2.73), (-7.50, 0.60, -2.33), WHITE, bevel=0.04)
    part("bed_pillow_b", (-7.90, 0.50, -2.18), (-7.50, 0.60, -1.78), WHITE, bevel=0.04)
    part("bed_headboard", (-8.13, 0.0, -2.93), (-8.03, 1.05, -1.33), WOOD_D)
    collider("bed", (-8.13, 0.0, -2.93), (-6.10, 1.05, -1.33))

    # nightstand, with a drawer front and a handle
    part("nightstand", (-8.10, 0.0, -1.23), (-7.60, 0.52, -0.78), WOOD_M)
    part("nightstand_drawer", (-8.07, 0.40, -1.21), (-7.63, 0.50, -0.8), WOOD_D, bevel=0.005)
    part("nightstand_pull", (-7.59, 0.44, -1.03), (-7.56, 0.47, -0.98), METAL, bevel=0.002)
    collider("nightstand", (-8.10, 0.0, -1.23), (-7.60, 0.52, -0.78))

    # wardrobe: two doors with a seam and small pulls
    part("wardrobe", (-1.75, 0.0, -2.93), (-1.20, 2.00, -1.60), WOOD_D)
    part("wardrobe_seam", (-1.77, 0.02, -2.28), (-1.74, 1.98, -2.25), BLACK, bevel=0.0)
    part("wardrobe_pull_l", (-1.78, 1.00, -2.35), (-1.74, 1.05, -2.31), METAL, bevel=0.002)
    part("wardrobe_pull_r", (-1.78, 1.00, -2.22), (-1.74, 1.05, -2.18), METAL, bevel=0.002)
    collider("wardrobe", (-1.75, 0.0, -2.93), (-1.20, 2.00, -1.60))

    # bookshelf: an open case (two sides, back, top, plinth) so what stands on the shelves shows: three
    # shelves, a row of books on the lowest, the framed photo (code prop) on the middle one
    part("shelf_side_w", (-3.20, 0.0, -2.95), (-3.17, 1.60, -2.65), WOOD_D)
    part("shelf_side_e", (-2.23, 0.0, -2.95), (-2.20, 1.60, -2.65), WOOD_D)
    part("shelf_back", (-3.17, 0.0, -2.95), (-2.23, 1.60, -2.93), WOOD_D)
    part("shelf_top", (-3.17, 1.575, -2.93), (-2.23, 1.60, -2.65), WOOD_D)
    part("shelf_plinth", (-3.17, 0.0, -2.93), (-2.23, 0.06, -2.65), WOOD_D)
    for i, y in enumerate([0.40, 0.80, 1.20]):
        part(f"shelf_{i}", (-3.17, y, -2.94), (-2.23, y + 0.025, -2.66), WOOD_M, bevel=0.002)
    for i in range(9):
        w = 0.03 + (i % 3) * 0.01
        x = -3.12 + i * 0.075
        part(f"book_{i}", (x, 0.425, -2.92), (x + w, 0.425 + 0.22 + (i % 2) * 0.04, -2.72), [FABRIC, FABRIC2, WOOD_M][i % 3], bevel=0.002)
    collider("bookshelf", (-3.20, 0.0, -2.95), (-2.20, 1.60, -2.65))
    return "furniture_bedroom.glb"


def living():
    # Layout: the TV stands on a low console against the EAST wall (the corridor wall, south of the shoe
    # cabinet), screen facing west. The sofa sits opposite with its back to the west, facing east at the
    # screen; seat to screen is about 2.6 m. The coffee table (with the phone) and the rug sit between.
    # Behind the sofa stays a clear path to the kitchen. The north wall keeps the blood writing and the
    # bedroom door, so nothing tall goes there. All of this is east of the widening line (x -4.5), so
    # these coordinates are the game's coordinates.
    # sofa: base, back (west), arms (north, south), two seat cushions, one loose cushion
    part("sofa_base", (-4.38, 0.0, 4.90), (-3.63, 0.42, 6.90), FABRIC)
    part("sofa_back", (-4.38, 0.42, 4.90), (-4.17, 0.86, 6.90), FABRIC)
    part("sofa_arm_n", (-4.38, 0.0, 4.90), (-3.63, 0.60, 5.08), FABRIC)
    part("sofa_arm_s", (-4.38, 0.0, 6.72), (-3.63, 0.60, 6.90), FABRIC)
    part("sofa_seat_a", (-4.17, 0.42, 5.08), (-3.73, 0.54, 5.89), FABRIC2, bevel=0.03)
    part("sofa_seat_b", (-4.17, 0.42, 5.91), (-3.73, 0.54, 6.72), FABRIC2, bevel=0.03)
    part("sofa_side_cushion", (-4.15, 0.42, 5.18), (-3.88, 0.70, 5.70), FABRIC2, bevel=0.04)
    collider("sofa", (-4.38, 0.0, 4.90), (-3.63, 0.86, 6.90))

    # coffee table between sofa and TV: top and four legs
    part("coffee_top", (-3.20, 0.38, 5.30), (-2.65, 0.42, 6.30), WOOD_M)
    for i, (x, z) in enumerate([(-3.16, 5.34), (-2.69, 5.34), (-3.16, 6.26), (-2.69, 6.26)]):
        part(f"coffee_leg_{i}", (x - 0.025, 0.0, z - 0.025), (x + 0.025, 0.38, z + 0.025), WOOD_D, bevel=0.003)
    collider("coffee", (-3.20, 0.0, 5.30), (-2.65, 0.42, 6.30))

    # TV console flush against the east wall, on short legs; doors and open shelf face west
    part("tv_cabinet", (-1.52, 0.10, 5.15), (-1.12, 0.46, 6.45), WOOD_D, bevel=0.006)
    for i, (x, z) in enumerate([(-1.48, 5.19), (-1.16, 5.19), (-1.48, 6.41), (-1.16, 6.41)]):
        part(f"tv_cabinet_leg_{i}", (x - 0.02, 0.0, z - 0.02), (x + 0.02, 0.10, z + 0.02), METAL, bevel=0.0)
    part("tv_cabinet_shelf", (-1.525, 0.16, 5.62), (-1.20, 0.40, 5.98), BLACK, bevel=0.0)
    for k, (z0, z1) in enumerate([(5.18, 5.60), (6.00, 6.42)]):
        part(f"tv_cabinet_door_{k}", (-1.535, 0.13, z0), (-1.525, 0.43, z1), WOOD_M, bevel=0.003)
        zz = z1 - 0.06 if k == 0 else z0 + 0.04
        part(f"tv_cabinet_pull_{k}", (-1.545, 0.26, zz), (-1.535, 0.30, zz + 0.02), METAL, bevel=0.0)
    part("tv_settop", (-1.48, 0.24, 5.68), (-1.23, 0.30, 5.92), BLACK, bevel=0.004)
    # flat-panel TV on a centre stand, screen facing west at the sofa
    part("tv_stand_foot", (-1.42, 0.46, 5.62), (-1.22, 0.475, 5.98), BLACK, bevel=0.004)
    part("tv_stand_neck", (-1.34, 0.475, 5.76), (-1.30, 0.58, 5.84), BLACK, bevel=0.0)
    part("tv_set", (-1.33, 0.56, 5.20), (-1.28, 1.20, 6.40), BLACK, bevel=0.006)
    part("tv_screen", (-1.336, 0.585, 5.23), (-1.330, 1.175, 6.37), SCREEN, bevel=0.0)
    collider("tv", (-1.545, 0.0, 5.15), (-1.12, 1.20, 6.45))
    return "furniture_living.glb"


def kitchen():
    # dining table: top and four legs
    part("dining_top", (-6.50, 0.72, 4.95), (-5.50, 0.76, 5.75), WOOD_M)
    for i, (x, z) in enumerate([(-6.45, 5.00), (-5.55, 5.00), (-6.45, 5.70), (-5.55, 5.70)]):
        part(f"dining_leg_{i}", (x - 0.025, 0.0, z - 0.025), (x + 0.025, 0.72, z + 0.025), WOOD_D, bevel=0.003)
    collider("dining", (-6.50, 0.0, 4.95), (-5.50, 0.76, 5.75))

    # two chairs, each a group turned to match the code placement
    # pushed in under the table (same as CHAIRS in scene.ts; the game also moves them there on load)
    for idx, (cx, cz, back, rot) in enumerate([(-6.00, 5.00, -1, 0.0), (-5.95, 5.70, 1, 0.0)]):
        g = empty(f"chair_{idx}", (cx, 0.0, cz), rot)
        part(f"chair_{idx}_seat", (-0.21, 0.44, -0.21), (0.21, 0.48, 0.21), WOOD_D, parent=g)
        part(f"chair_{idx}_back", (-0.21, 0.48, 0.18 * back - 0.02), (0.21, 0.95, 0.18 * back + 0.02), WOOD_D, parent=g)
        for j, (lx, lz) in enumerate([(-0.18, -0.18), (0.18, -0.18), (-0.18, 0.18), (0.18, 0.18)]):
            part(f"chair_{idx}_leg_{j}", (lx - 0.018, 0.0, lz - 0.018), (lx + 0.018, 0.44, lz + 0.018), WOOD_D, parent=g, bevel=0.002)
        collider(f"chair_{idx}", (-0.22, 0.0, -0.22), (0.22, 0.95, 0.22), parent=g)

    # kitchen counter (kept as-is in code; placed here for the same look).
    # The fridge is NOT here: it is built in code (props.ts makeFridge) so its doors open.
    part("counter", (-8.13, 0.0, 4.10), (-7.55, 0.88, 6.25), FABRIC2)
    part("counter_top", (-8.13, 0.88, 4.10), (-7.50, 0.92, 6.25), METAL, bevel=0.004)
    collider("counter", (-8.13, 0.0, 4.10), (-7.55, 0.88, 6.25))
    return "furniture_kitchen.glb"


def cyl(name, cx, cy, cz, rx, rz, h, m, verts=28, bevel=None):
    """Oval cylinder in game space: centre (cx, cz), base at height cy, radii rx (game x) and rz (game z).
    bevel: edge bevel width; default a quarter of the smaller radius (too wide for thin discs such as plates)."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=1.0, depth=h, location=(cx, -cz, cy + h / 2))
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (rx, rz, 1.0)
    ob.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    if bevel != 0:
        mod = ob.modifiers.new("bevel", "BEVEL")
        mod.width = min(rx, rz) * 0.25 if bevel is None else bevel
        mod.segments = 2
    return ob


WATER = mat("toilet_water", (0.02, 0.03, 0.03), 0.2)


def toilet():
    """Toilet from the reference photo: cistern on the wall, oval bowl in front, closed seat.

    Placed at the old sink spot, against the SOUTH wall (z 1.09): the cistern is on the wall and the bowl
    projects north into the room, as in the reference photo. It does not face the tub.
    """
    cx = -6.52  # centre line (game x)
    # floor base under the bowl, from the cistern side out to the bowl
    part("toilet_pedestal", (cx - 0.13, 0.0, 1.26), (cx + 0.13, 0.22, 1.56), WHITE, bevel=0.03)
    # bowl: an oval that projects into the room (its long side runs north-south)
    cyl("toilet_bowl", cx, 0.22, 1.56, 0.17, 0.24, 0.20, WHITE)
    cyl("toilet_water", cx, 0.40, 1.60, 0.11, 0.15, 0.03, WATER, verts=24)
    # closed seat ring on top of the bowl, with the dark opening toward the front (north)
    cyl("toilet_seat", cx, 0.42, 1.56, 0.19, 0.25, 0.025, WHITE)
    cyl("toilet_seat_hole", cx, 0.445, 1.60, 0.11, 0.15, 0.004, BLACK, verts=24)
    # back block joining the bowl to the cistern, so the two read as one piece
    part("toilet_neck", (cx - 0.15, 0.0, 1.26), (cx + 0.15, 0.44, 1.42), WHITE, bevel=0.03)
    # hinge bumps where the seat meets the cistern
    cyl("toilet_hinge_a", cx - 0.10, 0.445, 1.33, 0.02, 0.02, 0.03, METAL, verts=12)
    cyl("toilet_hinge_b", cx + 0.10, 0.445, 1.33, 0.02, 0.02, 0.03, METAL, verts=12)
    # cistern on the south wall, with a lid and a flush button on top
    part("toilet_tank", (cx - 0.18, 0.0, 1.10), (cx + 0.18, 0.84, 1.28), WHITE, bevel=0.03)
    part("toilet_tank_lid", (cx - 0.19, 0.84, 1.09), (cx + 0.19, 0.87, 1.30), WHITE, bevel=0.012)
    cyl("toilet_button", cx, 0.87, 1.19, 0.03, 0.03, 0.02, METAL, verts=16)
    collider("toilet", (cx - 0.20, 0.0, 1.09), (cx + 0.20, 0.87, 1.82))


BASIN = mat("basin_dark", (0.12, 0.13, 0.13), 0.5)


def sink():
    """Wall-hung rectangular basin under the mirror, with a tall single-lever tap on the wall.

    Generic shape (no brand marks), modelled on the reference photo: a flat white slab with a
    shallow rectangular basin, a slim chrome tap at the back. Back edge touches the north wall (z 3.51).
    """
    cx = -7.05
    # slab: the basin body, hung from the wall (no floor support)
    part("sink_slab", (cx - 0.30, 0.74, 3.15), (cx + 0.30, 0.90, 3.51), WHITE, bevel=0.015)
    # shallow basin: a darker inset on top, with a drain
    part("sink_basin_well", (cx - 0.22, 0.895, 3.19), (cx + 0.22, 0.905, 3.44), BASIN, bevel=0.0)
    cyl("sink_drain", cx, 0.91, 3.31, 0.018, 0.018, 0.006, METAL, verts=16)
    # tap: a tall column on the wall behind the basin, with a spout over the basin and a lever
    cyl("sink_tap_base", cx, 0.90, 3.47, 0.025, 0.025, 0.02, METAL, verts=16)
    cyl("sink_tap_stem", cx, 0.92, 3.47, 0.018, 0.018, 0.16, METAL, verts=12)
    part("sink_spout", (cx - 0.015, 1.06, 3.30), (cx + 0.015, 1.10, 3.47), METAL, bevel=0.008)
    part("sink_lever", (cx + 0.02, 1.00, 3.42), (cx + 0.05, 1.04, 3.47), METAL, bevel=0.006)
    collider("sink", (cx - 0.30, 0.0, 3.15), (cx + 0.30, 0.96, 3.51))


# ------------------------------------------------------------------ rugs
# Low-pile rugs: a field, a woven border band, a thin inner line and a fringe on the two short ends.
# Lifted 2 mm off the floor so the floor never shows through (no z-fighting).
RUG_FIELD_A = mat("rug_field_a", (0.11, 0.075, 0.06), 0.98)     # faded rust
RUG_BORDER_A = mat("rug_border_a", (0.05, 0.045, 0.045), 0.98)  # charcoal
RUG_LINE_A = mat("rug_line_a", (0.2, 0.17, 0.12), 0.98)         # sand
RUG_FIELD_B = mat("rug_field_b", (0.07, 0.085, 0.085), 0.98)    # slate blue-grey
RUG_BORDER_B = mat("rug_border_b", (0.13, 0.12, 0.1), 0.98)     # oatmeal
RUG_LINE_B = mat("rug_line_b", (0.04, 0.05, 0.05), 0.98)
FRINGE = mat("rug_fringe", (0.22, 0.2, 0.17), 0.95)


def rug(name, x0, z0, x1, z1, field, border, line, fringe_along_x):
    """One rug, exported as ONE mesh object named `name` (field, border, line, medallion and fringe joined).
    As loose parts the game merged each part with the same material elsewhere (the other rug's fringe),
    so moving the room apart could split a rug; joined, it always moves and draws as one piece."""
    before = set(bpy.data.objects)
    _rug_parts(name, x0, z0, x1, z1, field, border, line, fringe_along_x)
    parts = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    field_ob = bpy.data.objects[name + "_field"]
    # bake each part's own modifiers first: a join keeps only the active object's, which would bevel everything
    for o in parts:
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        for mod in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = field_ob
    bpy.ops.object.join()
    field_ob.name = name
    field_ob.data.name = name
    return field_ob


def _rug_parts(name, x0, z0, x1, z1, field, border, line, fringe_along_x):
    y0, t = 0.002, 0.01
    b = min(x1 - x0, z1 - z0) * 0.09   # border width
    part(name + "_field", (x0, y0, z0), (x1, y0 + t, z1), field, bevel=0.004)
    # border band: four strips, a hair above the field
    yb = y0 + t
    for k, (a, c) in enumerate((((x0, z0), (x1, z0 + b)), ((x0, z1 - b), (x1, z1)),
                                 ((x0, z0 + b), (x0 + b, z1 - b)), ((x1 - b, z0 + b), (x1, z1 - b)))):
        part(f"{name}_border_{k}", (a[0], yb - 0.0005, a[1]), (c[0], yb + 0.0015, c[1]), border, bevel=0.0)
    # thin inner line inside the border
    i0x, i0z, i1x, i1z = x0 + b * 1.6, z0 + b * 1.6, x1 - b * 1.6, z1 - b * 1.6
    w = 0.012
    for k, (a, c) in enumerate((((i0x, i0z), (i1x, i0z + w)), ((i0x, i1z - w), (i1x, i1z)),
                                 ((i0x, i0z), (i0x + w, i1z)), ((i1x - w, i0z), (i1x, i1z)))):
        part(f"{name}_line_{k}", (a[0], yb - 0.0005, a[1]), (c[0], yb + 0.001, c[1]), line, bevel=0.0)
    # centre medallion: a flat diamond
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    bpy.ops.mesh.primitive_cylinder_add(vertices=4, radius=min(x1 - x0, z1 - z0) * 0.18, depth=0.0015,
                                        location=(cx, -cz, yb + 0.0003))
    med = bpy.context.active_object
    med.name = name + "_medallion"
    med.scale = ((x1 - x0) / (z1 - z0), 1.0, 1.0) if (x1 - x0) > (z1 - z0) else (1.0, (z1 - z0) / (x1 - x0), 1.0)
    med.data.materials.append(line)
    # fringe: short tassels off the two short ends
    if fringe_along_x:   # short ends are at x0 and x1
        n = int((z1 - z0) / 0.03)
        for end, xa, xb in (("w", x0 - 0.045, x0), ("e", x1, x1 + 0.045)):
            for i in range(n):
                z = z0 + 0.015 + i * 0.03
                part(f"{name}_fringe_{end}_{i}", (xa, y0, z - 0.004), (xb, y0 + 0.003, z + 0.004), FRINGE, bevel=0.0)
    else:                # short ends are at z0 and z1
        n = int((x1 - x0) / 0.03)
        for end, za, zb in (("n", z0 - 0.045, z0), ("s", z1, z1 + 0.045)):
            for i in range(n):
                x = x0 + 0.015 + i * 0.03
                part(f"{name}_fringe_{end}_{i}", (x - 0.004, y0, za), (x + 0.004, y0 + 0.003, zb), FRINGE, bevel=0.0)


def upper_cabinet():
    """Kitchen wall cabinet over the counter, up to the ceiling (2.8 m): four bays, each a main cupboard with a short
    storage box above. The second bay is open shelving with plates, bowls and cups, so it reads as where the
    dishes go. Doors face the room (+x). 2026-12-14: was one floating box (1.45 .. 2.00 m)."""
    X0, X1 = -8.13, -7.80          # wall .. front face
    Y0, Y1 = 1.50, 2.795           # 38 cm over the microwave .. just under the ceiling
    Z0, Z1 = 4.10, 6.25
    YS = 2.38                      # main cupboard / top box split
    T = 0.018                      # board thickness
    FD = 0.02                      # door thickness, doors sit in front of the carcass
    G = 0.004                      # gap between doors
    XF = X1 - FD                   # carcass front
    part("ucab_side_s", (X0, Y0, Z0), (XF, Y1, Z0 + T), WOOD_D, bevel=0.002)
    part("ucab_side_n", (X0, Y0, Z1 - T), (XF, Y1, Z1), WOOD_D, bevel=0.002)
    part("ucab_bottom", (X0, Y0, Z0 + T), (XF, Y0 + T, Z1 - T), WOOD_D, bevel=0.0)
    part("ucab_top", (X0, Y1 - T, Z0 + T), (XF, Y1, Z1 - T), WOOD_D, bevel=0.0)
    part("ucab_back", (X0, Y0 + T, Z0 + T), (X0 + 0.01, Y1 - T, Z1 - T), WOOD_D, bevel=0.0)
    part("ucab_mid", (X0 + 0.01, YS - T / 2, Z0 + T), (XF, YS + T / 2, Z1 - T), WOOD_D, bevel=0.0)
    w = (Z1 - Z0) / 4
    OPEN = 1
    for k in range(4):
        b0, b1 = Z0 + k * w, Z0 + (k + 1) * w
        if k > 0:
            part(f"ucab_div_{k}", (X0 + 0.01, Y0 + T, b0 - T / 2), (XF, Y1 - T, b0 + T / 2), WOOD_D, bevel=0.0)
        z0, z1, zc = b0 + G, b1 - G, (b0 + b1) / 2
        # top box: a short door with a pull along its lower edge (it is reached from below)
        part(f"ucab_topdoor_{k}", (XF, YS + G, z0), (X1, Y1 - G, z1), WOOD_M, bevel=0.004)
        part(f"ucab_topdoor_pull_{k}", (X1, YS + 0.03, zc - 0.07), (X1 + 0.014, YS + 0.042, zc + 0.07), METAL, bevel=0.002)
        if k == OPEN:
            # this bay's door has come off (it lies in the corner by the counter, fallen_door()): its two hinges are
            # still screwed to the divider on the north side, bent a little out of line
            for j, hy in enumerate((Y0 + 0.09, YS - 0.11)):
                part(f"ucab_hinge_{j}", (XF - 0.046, hy, b1 - T / 2 - 0.004), (XF + 0.006, hy + 0.05, b1 - T / 2), METAL, bevel=0.0)
            # open shelving: two shelves, dishes on all three levels
            for j, y in enumerate((1.80, 2.09)):
                part(f"ucab_shelf_{j}", (X0 + 0.01, y - T / 2, b0 + T / 2), (XF - 0.01, y + T / 2, b1 - T / 2), WOOD_D, bevel=0.0)
            cx = (X0 + XF) / 2 + 0.01
            # bottom: a stack of dinner plates and a stack of bowls
            for i in range(6):
                cyl(f"ucab_plate_{i}", cx, Y0 + T + i * 0.012, zc - 0.11, 0.115, 0.115, 0.009, WHITE, verts=32, bevel=0.002)
            for i in range(3):
                cyl(f"ucab_bowl_{i}", cx, Y0 + T + i * 0.03, zc + 0.12, 0.075 - i * 0.004, 0.075 - i * 0.004, 0.05, WHITE, verts=28)
            # middle: cups in a row
            for i, dz in enumerate((-0.15, -0.05, 0.05, 0.15)):
                cyl(f"ucab_cup_{i}", cx - 0.03, 1.80 + T / 2, zc + dz, 0.038, 0.038, 0.09, WHITE if i % 2 == 0 else FABRIC, verts=24)
            # top: side plates standing in a small stack and two glasses
            for i in range(4):
                cyl(f"ucab_sideplate_{i}", cx, 2.09 + T / 2 + i * 0.011, zc - 0.08, 0.09, 0.09, 0.008, WHITE, verts=28, bevel=0.002)
            for i, dz in enumerate((0.09, 0.17)):
                cyl(f"ucab_glass_{i}", cx - 0.02, 2.09 + T / 2, zc + dz, 0.032, 0.032, 0.11, SCREEN, verts=20)
        else:
            part(f"ucab_door_{k}", (XF, Y0 + T + G, z0), (X1, YS - G, z1), WOOD_M, bevel=0.004)
            # a recessed panel line, then the handle near the lower corner on the side the door opens from
            part(f"ucab_door_inset_{k}", (X1, Y0 + 0.08, z0 + 0.06), (X1 + 0.003, YS - 0.08, z1 - 0.06), WOOD_D, bevel=0.0)
            hz = z1 - 0.035 if k in (0, 2) else z0 + 0.035
            part(f"ucab_handle_{k}", (X1, Y0 + 0.05, hz - 0.008), (X1 + 0.022, Y0 + 0.2, hz + 0.008), METAL, bevel=0.003)


def fallen_door():
    """The upper cabinet's second door (2026-12-14, user: "its door came off, drop it in the empty corner"): on the
    floor in the gap between the counter's south end (z 4.10) and the bathroom wall (z 3.53), its foot on the
    floor and its top against the west wall, face (panel and handle) toward the room. Same size and parts as the
    cabinet's doors; two torn-off hinge plates on its back edge."""
    FD, H, W = 0.02, 0.854, 0.53          # thickness, height, width (a main door of upper_cabinet())
    LEAN = math.radians(18)               # top leaning back onto the wall
    zc = (3.53 + 4.10) / 2
    xb = -8.125 + H * math.sin(LEAN)      # foot of the back face, so the top edge just meets the wall
    e = empty("fallen_door", (xb, 0.0, zc))
    e.rotation_euler = (0, -LEAN, 0)      # about game z: the top tips toward the wall (-x)
    # built standing in the empty's frame: back face on x 0, front face (toward the room) on x FD
    part("fallen_door_leaf", (0.0, 0.0, -W / 2), (FD, H, W / 2), WOOD_M, parent=e, bevel=0.004)
    part("fallen_door_inset", (FD, 0.06, -W / 2 + 0.06), (FD + 0.003, H - 0.06, W / 2 - 0.06), WOOD_D, parent=e, bevel=0.0)
    # handle near the lower corner on the side it opened from (as on the cabinet: the south side)
    part("fallen_door_handle", (FD, 0.03, -W / 2 + 0.027), (FD + 0.022, 0.18, -W / 2 + 0.043), METAL, parent=e, bevel=0.003)
    for j, hy in enumerate((0.07, H - 0.13)):
        part(f"fallen_door_hinge_{j}", (-0.003, hy, W / 2 - 0.05), (0.0, hy + 0.05, W / 2 - 0.006), METAL, parent=e, bevel=0.0)
    # bake the lean into the meshes and drop the group: the game merges plain meshes by parent and would lose the
    # group's turn (the door came out 2 m off, upright)
    bpy.context.view_layer.update()
    for ob in list(e.children):
        mw = ob.matrix_world.copy()
        ob.parent = None
        ob.data.transform(mw)
        ob.matrix_world.identity()
    bpy.data.objects.remove(e, do_unlink=True)
    collider("fallen_door", (-8.13, 0.0, 3.53), (-7.82, 0.86, 4.10))


def extras():
    """Loose furniture that fills the empty corners. Not replacing any code box."""
    # living room: rug under the coffee table (armchair and floor lamp removed: they blocked the way and the wall writing)
    rug("rug_living", -3.55, 5.00, -2.10, 6.60, RUG_FIELD_A, RUG_BORDER_A, RUG_LINE_A, fringe_along_x=False)
    part("plant_pot", (-1.55, 0.0, 6.52), (-1.20, 0.38, 6.88), WHITE, bevel=0.02)
    part("plant_leaves", (-1.50, 0.38, 6.55), (-1.25, 0.95, 6.85), WOOD_D, bevel=0.06)

    # bedroom: desk with a stool, beside the bookshelf (west of it, against the north wall: 2026-12-14; it stood in
    # front of the shelf and hid the photo frame), rug by the bed
    DX0, DX1, DZ0, DZ1 = -4.25, -3.35, -2.93, -2.28
    part("desk_top", (DX0, 0.72, DZ0), (DX1, 0.76, DZ1), WOOD_M)
    for i, (x, z) in enumerate([(DX0 + 0.05, DZ0 + 0.05), (DX1 - 0.05, DZ0 + 0.05), (DX0 + 0.05, DZ1 - 0.05), (DX1 - 0.05, DZ1 - 0.05)]):
        part(f"desk_leg_{i}", (x - 0.025, 0.0, z - 0.025), (x + 0.025, 0.72, z + 0.025), WOOD_D, bevel=0.003)
    collider("desk", (DX0, 0.0, DZ0), (DX1, 0.76, DZ1))
    SX0, SZ0 = -4.00, -2.12
    part("stool_seat", (SX0, 0.42, SZ0), (SX0 + 0.40, 0.46, SZ0 + 0.40), WOOD_M, bevel=0.01)
    for i, (x, z) in enumerate([(SX0 + 0.03, SZ0 + 0.03), (SX0 + 0.37, SZ0 + 0.03), (SX0 + 0.03, SZ0 + 0.37), (SX0 + 0.37, SZ0 + 0.37)]):
        part(f"stool_leg_{i}", (x - 0.02, 0.0, z - 0.02), (x + 0.02, 0.42, z + 0.02), WOOD_D, bevel=0.002)
    collider("stool", (SX0, 0.0, SZ0), (SX0 + 0.40, 0.46, SZ0 + 0.40))
    # wholly west of the widening line (x -4.5, fringe included): a rug across it is split by the merged meshes
    rug("rug_bedroom", -6.70, -2.20, -4.60, -0.95, RUG_FIELD_B, RUG_BORDER_B, RUG_LINE_B, fringe_along_x=True)

    # bathroom: the toilet on the square spot by the north wall, and the pedestal sink
    toilet()
    sink()

    # kitchen: upper cabinets on the west wall, a microwave on the counter
    upper_cabinet()
    fallen_door()
    part("microwave", (-8.00, 0.92, 4.40), (-7.60, 1.12, 4.90), METAL, bevel=0.01)
    collider("microwave", (-8.00, 0.92, 4.40), (-7.60, 1.12, 4.90))
    return "furniture_extra.glb"


def bath():
    """Bathtub, hollow (2026-12-16; it was a solid block with a metal slab on top, and the drain sat on the slab).

    An enamel shell 0.75 x 1.65 m, 0.55 m high, with walls 7 cm thick and a basin cut out of it: the basin's
    floor is at y 0.12 (43 cm deep), its inside corners rounded. The drain (code-built, scene.ts bathFittings)
    sits on that floor at the south end, under the taps.
    """
    shell = part("tub_shell", (-8.10, 0.0, 1.10), (-7.35, 0.55, 2.75), WHITE, bevel=0.02)
    cut = box_mesh("tub_cut", (-8.03, 0.12, 1.17), (-7.42, 0.80, 2.68))
    bev = cut.modifiers.new("round", "BEVEL")
    bev.width = 0.06
    bev.segments = 4
    boo = shell.modifiers.new("basin", "BOOLEAN")
    boo.operation = "DIFFERENCE"
    boo.solver = "EXACT"
    boo.object = cut
    # bake the cut into the shell's own mesh, then drop the cutter (it must not be exported)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(shell.evaluated_get(dg))
    shell.modifiers.clear()
    shell.data = me
    bpy.data.objects.remove(cut, do_unlink=True)
    for p in shell.data.polygons:
        p.use_smooth = False
    collider("tub", (-8.10, 0.0, 1.10), (-7.35, 0.55, 2.75))
    return "furniture_bath.glb"


# ------------------------------------------------------------------ fridge
# Same layout as the code-built fallback in props.ts makeFridge (game metres):
# body x -8.13 (back) .. -7.50 (front face), z 6.30 .. 6.86, height 1.75; doors in front, x -7.50 .. -7.45.
# Each door is an empty named DOOR_* whose ORIGIN IS THE HINGE (outer front corner, south side,
# game (-7.45, 0, 6.86)). The game turns that node about Y, so the doors swing into the room and
# never into the wall. Inspectable food is named ITEM_<id> (milk, eggs, cake).
F_BX0, F_BX1, F_FZ0, F_FZ1, F_FH = -8.13, -7.50, 6.30, 6.86, 1.75
F_DT, F_W = 0.05, 0.025
F_SPLIT = (1.18, 1.22)  # freezer divider: lower door top / upper door bottom

SHELL = mat("fridge_shell", (0.2, 0.21, 0.21), 0.3, 0.15)
LINER = mat("fridge_liner", (0.36, 0.39, 0.4), 0.55)
GLASS = mat("fridge_glass", (0.45, 0.5, 0.5), 0.08)
GASKET = mat("fridge_gasket", (0.05, 0.05, 0.05), 0.8)
CLEAR = mat("bin_clear", (0.4, 0.45, 0.46), 0.15)


def hang(ob, parent):
    """Parent while keeping the world position, so a door part pivots about its hinge."""
    ob.parent = parent
    ob.matrix_parent_inverse = parent.matrix_world.inverted()
    return ob


def fridge():
    bpy.context.view_layer.update()
    W = F_W
    # carcass: separate side walls of equal thickness, back, top, base; the front is open
    part("fridge_side_n", (F_BX0, 0.06, F_FZ0), (F_BX1, F_FH, F_FZ0 + W), SHELL, bevel=0.006)
    part("fridge_side_s", (F_BX0, 0.06, F_FZ1 - W), (F_BX1, F_FH, F_FZ1), SHELL, bevel=0.006)
    part("fridge_back", (F_BX0, 0.06, F_FZ0), (F_BX0 + W, F_FH, F_FZ1), SHELL, bevel=0.004)
    part("fridge_top", (F_BX0, F_FH - W, F_FZ0), (F_BX1, F_FH, F_FZ1), SHELL, bevel=0.008)
    part("fridge_base", (F_BX0 + 0.03, 0.0, F_FZ0 + 0.02), (F_BX1 - 0.02, 0.06, F_FZ1 - 0.02), BLACK, bevel=0.004)
    part("fridge_kick_vent", (F_BX1 - 0.025, 0.015, F_FZ0 + 0.08), (F_BX1 - 0.015, 0.05, F_FZ1 - 0.08), METAL, bevel=0.0)
    part("fridge_divider", (F_BX0 + W, F_SPLIT[0], F_FZ0 + W), (F_BX1, F_SPLIT[1], F_FZ1 - W), SHELL, bevel=0.004)
    # inner liner (lighter than the outside), one panel per inner face
    ix0, ix1 = F_BX0 + W, F_BX1 - 0.005
    iz0, iz1 = F_FZ0 + W, F_FZ1 - W
    part("liner_back", (ix0, 0.06, iz0), (ix0 + 0.006, F_FH - W, iz1), LINER, bevel=0.0)
    part("liner_n", (ix0, 0.06, iz0), (ix1, F_FH - W, iz0 + 0.004), LINER, bevel=0.0)
    part("liner_s", (ix0, 0.06, iz1 - 0.004), (ix1, F_FH - W, iz1), LINER, bevel=0.0)
    part("liner_floor", (ix0, 0.06, iz0), (ix1, 0.07, iz1), LINER, bevel=0.0)

    # glass shelves with a front trim, behind the door bins
    sx0, sx1 = ix0 + 0.01, F_BX1 - 0.08
    for i, y in enumerate((0.5, 0.82, 1.45)):
        part(f"shelf_{i}", (sx0, y, iz0 + 0.005), (sx1, y + 0.008, iz1 - 0.005), GLASS, bevel=0.0)
        part(f"shelf_trim_{i}", (sx1 - 0.012, y - 0.004, iz0 + 0.005), (sx1, y + 0.016, iz1 - 0.005), METAL, bevel=0.002)
    # two crisper drawers: clear tub with a solid front and a pull lip
    for i, (y0, y1) in enumerate(((0.075, 0.27), (0.285, 0.48))):
        part(f"crisper_{i}", (sx0, y0, iz0 + 0.01), (sx1 - 0.015, y1, iz1 - 0.01), CLEAR, bevel=0.006)
        part(f"crisper_front_{i}", (sx1 - 0.015, y0, iz0 + 0.01), (sx1, y1, iz1 - 0.01), CLEAR, bevel=0.004)
        part(f"crisper_pull_{i}", (sx1, y1 - 0.035, iz0 + 0.17), (sx1 + 0.01, y1 - 0.015, iz1 - 0.17), METAL, bevel=0.003)

    # food: inspectable items (ITEM_*) and everyday things
    milk = part("ITEM_milk", (-7.95, 0.508, 6.40), (-7.86, 0.72, 6.49), mat("milk_carton", (0.55, 0.57, 0.58), 0.55), bevel=0.003)
    # gable top of the carton
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.064, radius2=0.0, depth=0.04, location=(-7.905, -6.445, 0.74))
    roof = bpy.context.active_object
    roof.name = "milk_gable"
    roof.rotation_euler = (0, 0, math.pi / 4)
    roof.scale = (1.0, 1.0, 1.0)
    roof.data.materials.append(mat("milk_carton", (0.55, 0.57, 0.58), 0.55))
    roof.parent = milk
    roof.matrix_parent_inverse = milk.matrix_world.inverted()
    tray = part("ITEM_eggs", (-7.92, 0.828, 6.40), (-7.66, 0.85, 6.70), mat("egg_tray", (0.33, 0.29, 0.22), 0.9), bevel=0.003)
    egg_m = mat("egg_shell", (0.6, 0.55, 0.47), 0.6)
    for r in range(2):
        for c in range(5):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.022,
                                                 location=(-7.885 + r * 0.06 + 0.04, -(6.43 + c * 0.055), 0.872))
            e = bpy.context.active_object
            e.name = f"egg_{r}_{c}"
            e.scale = (1.0, 1.0, 1.3)
            e.data.materials.append(egg_m)
            bpy.ops.object.shade_smooth()
            e.parent = tray
            e.matrix_parent_inverse = tray.matrix_world.inverted()
    # half a round cake on a plate: a half-cylinder of sponge with pink icing on top
    plate = cyl("cake_plate", -7.78, 1.458, 6.52, 0.11, 0.11, 0.008, WHITE)
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.09, depth=0.09, location=(-7.78, -6.52, 1.511))
    cake = bpy.context.active_object
    cake.name = "ITEM_cake"
    cake.data.materials.append(mat("sponge", (0.55, 0.48, 0.4), 0.8))
    bisect = cake.modifiers.new("half", "BOOLEAN")
    cutter = box_mesh("cake_cut", (-7.70, 1.40, 6.40), (-7.60, 1.70, 6.70))  # removes the half nearest the door
    bisect.object = cutter
    bisect.operation = "DIFFERENCE"
    cutter.hide_render = True
    bpy.context.view_layer.objects.active = cake
    bpy.ops.object.modifier_apply(modifier="half")
    bpy.data.objects.remove(cutter, do_unlink=True)
    icing = cyl("cake_icing", -7.78, 1.556, 6.52, 0.091, 0.091, 0.012, mat("icing", (0.45, 0.2, 0.25), 0.5), verts=32)
    ic = icing.modifiers.new("half", "BOOLEAN")
    cutter = box_mesh("icing_cut", (-7.70, 1.40, 6.40), (-7.60, 1.70, 6.70))
    ic.object = cutter
    ic.operation = "DIFFERENCE"
    bpy.context.view_layer.objects.active = icing
    bpy.ops.object.modifier_apply(modifier="half")
    bpy.data.objects.remove(cutter, do_unlink=True)
    hang(icing, cake)
    plate.name = "cake_plate"
    # everyday things
    part("food_container", (-7.79, 0.508, 6.56), (-7.63, 0.59, 6.78), mat("container", (0.3, 0.24, 0.17), 0.6), bevel=0.01)
    part("food_container_lid", (-7.795, 0.59, 6.555), (-7.625, 0.605, 6.785), mat("lid_blue", (0.1, 0.16, 0.22), 0.5), bevel=0.004)
    cyl("jar", -7.88, 0.828, 6.78, 0.035, 0.035, 0.1, mat("jar_glass", (0.17, 0.23, 0.2), 0.15))
    cyl("jar_lid", -7.88, 0.928, 6.78, 0.037, 0.037, 0.015, METAL)
    part("frozen_pack", (-7.98, 1.23, 6.40), (-7.72, 1.30, 6.64), mat("frozen_bag", (0.3, 0.34, 0.38), 0.4), bevel=0.02)
    for i, (x, z) in enumerate(((-7.92, 6.45), (-7.82, 6.55), (-7.90, 6.66), (-7.78, 6.70))):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.045, location=(x, -z, 0.13))
        v = bpy.context.active_object
        v.name = f"veg_{i}"
        v.data.materials.append(mat("veg_green", (0.18, 0.26, 0.1), 0.7))
        bpy.ops.object.shade_smooth()

    collider("fridge", (F_BX0, 0.0, F_FZ0), (F_BX1 + F_DT, F_FH, F_FZ1))

    # doors: the hinge empties are the pivots
    dw = F_FZ1 - F_FZ0
    hx, hz = F_BX1 + F_DT, F_FZ1

    def door(name, y0, y1, bins):
        pivot = empty(name, (hx, 0.0, hz))
        bpy.context.view_layer.update()
        hang(part(name + "_panel", (F_BX1, y0, F_FZ0), (hx, y1, F_FZ1), SHELL, bevel=0.01), pivot)
        hang(part(name + "_gasket", (F_BX1 - 0.006, y0 + 0.015, F_FZ0 + 0.015), (F_BX1, y1 - 0.015, F_FZ1 - 0.015), GASKET, bevel=0.003), pivot)
        hang(part(name + "_inner", (F_BX1 - 0.008, y0 + 0.04, F_FZ0 + 0.04), (F_BX1 - 0.006, y1 - 0.04, F_FZ1 - 0.04), LINER, bevel=0.0), pivot)
        # vertical bar handle on the free (north) edge, standing off the door on two posts
        mid = (y0 + y1) / 2
        hl = min(0.22, (y1 - y0) / 2 - 0.08)
        hang(part(name + "_handle", (hx + 0.025, mid - hl, F_FZ0 + 0.045), (hx + 0.04, mid + hl, F_FZ0 + 0.065), METAL, bevel=0.005), pivot)
        for k, yy in enumerate((mid - hl + 0.02, mid + hl - 0.04)):
            hang(part(f"{name}_post_{k}", (hx, yy, F_FZ0 + 0.048), (hx + 0.025, yy + 0.02, F_FZ0 + 0.062), METAL, bevel=0.003), pivot)
        # hinge covers on the south corner, top and bottom of the door
        for k, yy in enumerate((y1 - 0.04, y0 + 0.01)):
            hang(part(f"{name}_hinge_{k}", (hx - 0.03, yy, hz - 0.03), (hx + 0.008, yy + 0.03, hz + 0.004), METAL, bevel=0.004), pivot)
        if bins:
            # door bins with a front lip, and bottles standing in them
            for k, y in enumerate((0.35, 0.65, 0.95)):
                hang(part(f"{name}_bin_{k}", (F_BX1 - 0.07, y, F_FZ0 + 0.05), (F_BX1 - 0.008, y + 0.012, F_FZ1 - 0.05), CLEAR, bevel=0.003), pivot)
                hang(part(f"{name}_lip_{k}", (F_BX1 - 0.075, y, F_FZ0 + 0.05), (F_BX1 - 0.068, y + 0.07, F_FZ1 - 0.05), CLEAR, bevel=0.002), pivot)
            for k, (y, z, rgb) in enumerate(((0.362, 6.42, (0.25, 0.14, 0.05)), (0.362, 6.52, (0.09, 0.22, 0.13)), (0.662, 6.58, (0.55, 0.54, 0.5)))):
                b = cyl(f"{name}_bottle_{k}", F_BX1 - 0.038, y, z, 0.022, 0.022, 0.2, mat(f"bottle_{k}", rgb, 0.2), verts=16)
                hang(b, pivot)
        return pivot

    door("DOOR_upper", F_SPLIT[1], F_FH, False)
    door("DOOR_lower", 0.0, F_SPLIT[0], True)
    return "fridge_ch01.glb"


# ------------------------------------------------------------------ interior doors and the entryway
# walnut tones that sit with the bed, desk and nightstand (WOOD_M / WOOD_D)
DOOR_LEAF = mat("door_leaf", (0.13, 0.09, 0.065), 0.5)
CASING = mat("door_casing", (0.09, 0.065, 0.048), 0.55)
SHOE_BLACK = mat("shoe_leather", (0.03, 0.025, 0.02), 0.45)
SHOE_GREY = mat("sneaker_grey", (0.18, 0.18, 0.17), 0.85)
SOLE = mat("rubber_sole", (0.25, 0.24, 0.22), 0.9)


def casing_x(name, x, z0, z1, h):
    """Door frame trim on both faces of a wall running along x=const (opening z0..z1)."""
    for side, dx in (("a", -0.07), ("b", 0.07)):
        part(f"{name}_jamb0_{side}", (x + dx - 0.012, 0.0, z0 - 0.06), (x + dx + 0.012, h + 0.06, z0), CASING, bevel=0.004)
        part(f"{name}_jamb1_{side}", (x + dx - 0.012, 0.0, z1), (x + dx + 0.012, h + 0.06, z1 + 0.06), CASING, bevel=0.004)
        part(f"{name}_head_{side}", (x + dx - 0.012, h, z0 - 0.06), (x + dx + 0.012, h + 0.06, z1 + 0.06), CASING, bevel=0.004)


def casing_z(name, z, x0, x1, h):
    """Door frame trim on both faces of a wall running along z=const (opening x0..x1)."""
    for side, dz in (("a", -0.07), ("b", 0.07)):
        part(f"{name}_jamb0_{side}", (x0 - 0.06, 0.0, z + dz - 0.012), (x0, h + 0.06, z + dz + 0.012), CASING, bevel=0.004)
        part(f"{name}_jamb1_{side}", (x1, 0.0, z + dz - 0.012), (x1 + 0.06, h + 0.06, z + dz + 0.012), CASING, bevel=0.004)
        part(f"{name}_head_{side}", (x0 - 0.06, h, z + dz - 0.012), (x1 + 0.06, h + 0.06, z + dz + 0.012), CASING, bevel=0.004)


def lever(name, x, y, z, along_x):
    """Lever handle: round rose and a short bar, on both faces of the leaf.
    The rose (16 mm thick) sits flat on the 40 mm leaf: centre 24 mm from the leaf's middle; the bar 36 mm.
    (x, z) is the handle's centre, about 8 cm in from the leaf's free edge."""
    for k, s in enumerate((-1, 1)):
        off, bar = 0.024 * s, 0.036 * s
        if along_x:   # leaf lies in an x-y plane (thin in z)
            cyl(f"{name}_rose_{k}", x, y - 0.03, z + off, 0.028, 0.008, 0.06, METAL, verts=16)
            part(f"{name}_bar_{k}", (x - 0.11, y - 0.008, z + bar - 0.008), (x, y + 0.008, z + bar + 0.008), METAL, bevel=0.004)
        else:         # leaf lies in a z-y plane (thin in x)
            cyl(f"{name}_rose_{k}", x + off, y - 0.03, z, 0.008, 0.028, 0.06, METAL, verts=16)
            part(f"{name}_bar_{k}", (x + bar - 0.008, y - 0.008, z), (x + bar + 0.008, y + 0.008, z + 0.11), METAL, bevel=0.004)


def shoe(name, x, z, ang, m, length=0.28):
    """One shoe: sole, upper and a lower toe, turned about game Y by ang."""
    root = empty(name, (x, 0.0, z))
    bpy.context.view_layer.update()
    hl = length / 2
    hang(part(name + "_sole", (x - 0.05, 0.0, z - hl), (x + 0.05, 0.025, z + hl), SOLE, bevel=0.01), root)
    hang(part(name + "_upper", (x - 0.045, 0.025, z - hl + 0.02), (x + 0.045, 0.1, z + 0.02), m, bevel=0.03), root)
    hang(part(name + "_toe", (x - 0.043, 0.025, z + 0.02), (x + 0.043, 0.065, z + hl - 0.005), m, bevel=0.025), root)
    # parts were hung while the empty was unturned; turning it now turns the whole shoe about its centre
    root.rotation_euler = (0, 0, ang)
    return root


def doors():
    # bedroom door: opening x -3.4 .. -2.5 in the wall z 1.0; hinged on the west jamb, opened 90 degrees
    # into the bedroom so the leaf stands along x = -3.4 (z 1.0 -> 0.12), clear of the walkway
    casing_z("bed_casing", 1.0, -3.4, -2.5, 2.05)
    part("bed_door_leaf", (-3.395, 0.01, 0.12), (-3.355, 2.03, 0.98), DOOR_LEAF, bevel=0.006)
    # the same two raised panels on both faces of the leaf (west face, then east face)
    part("bed_door_panel_a", (-3.40, 0.25, 0.22), (-3.395, 0.95, 0.88), CASING, bevel=0.0)
    part("bed_door_panel_b", (-3.40, 1.1, 0.22), (-3.395, 1.9, 0.88), CASING, bevel=0.0)
    part("bed_door_panel_c", (-3.355, 0.25, 0.22), (-3.35, 0.95, 0.88), CASING, bevel=0.0)
    part("bed_door_panel_d", (-3.355, 1.1, 0.22), (-3.35, 1.9, 0.88), CASING, bevel=0.0)
    lever("bed_door_lever", -3.375, 1.0, 0.2, False)
    for k, y in enumerate((0.2, 1.8)):
        part(f"bed_door_hinge_{k}", (-3.40, y, 0.975), (-3.35, y + 0.09, 0.995), METAL, bevel=0.002)
    collider("bed_door", (-3.40, 0.0, 0.12), (-3.35, 2.03, 0.98))

    # bathroom door: opening z 2.5 .. 3.3 in the wall x -6.0; hinged on the south jamb and opened 90 degrees
    # OUT into the living room, so it takes no room inside the small bathroom. The leaf stands along
    # z = 2.5 (x -6.0 -> -5.22), flat against nothing in the living room's walkway.
    casing_x("bath_casing", -6.0, 2.5, 3.3, 2.05)
    part("bath_door_leaf", (-5.98, 0.01, 2.505), (-5.22, 2.03, 2.545), DOOR_LEAF, bevel=0.006)
    # the same panel on both faces (south face, then north face)
    part("bath_door_panel", (-5.88, 0.25, 2.545), (-5.32, 1.9, 2.55), CASING, bevel=0.0)
    part("bath_door_panel_n", (-5.88, 0.25, 2.50), (-5.32, 1.9, 2.505), CASING, bevel=0.0)
    # frosted strip near the top, as on many bathroom doors
    part("bath_door_glass", (-5.8, 1.55, 2.50), (-5.4, 1.85, 2.552), GLASS, bevel=0.0)
    lever("bath_door_lever", -5.30, 1.0, 2.525, True)
    for k, y in enumerate((0.2, 1.8)):
        part(f"bath_door_hinge_{k}", (-6.0, y, 2.50), (-5.975, y + 0.09, 2.55), METAL, bevel=0.002)
    collider("bath_door", (-6.0, 0.0, 2.50), (-5.22, 2.03, 2.55))

    # entryway: shoe cabinet against the east wall, south of the open front door, and shoes by the door
    part("shoe_cabinet", (-1.55, 0.06, 3.65), (-1.20, 1.0, 4.6), WOOD_M, bevel=0.008)
    part("shoe_cabinet_plinth", (-1.52, 0.0, 3.68), (-1.22, 0.06, 4.57), BLACK, bevel=0.0)
    part("shoe_cabinet_top", (-1.57, 1.0, 3.63), (-1.19, 1.03, 4.62), WOOD_D, bevel=0.004)
    for k, (z0, z1) in enumerate(((3.67, 4.12), (4.13, 4.58))):
        part(f"shoe_cabinet_door_{k}", (-1.56, 0.08, z0), (-1.55, 0.98, z1), WOOD_D, bevel=0.003)
        zz = z1 - 0.06 if k == 0 else z0 + 0.04
        part(f"shoe_cabinet_knob_{k}", (-1.575, 0.5, zz), (-1.56, 0.6, zz + 0.02), METAL, bevel=0.003)
    # vent slots in the cabinet doors
    for k, z0 in enumerate((3.75, 4.21)):
        for j in range(4):
            part(f"shoe_cabinet_vent_{k}_{j}", (-1.562, 0.8 + j * 0.03, z0), (-1.558, 0.81 + j * 0.03, z0 + 0.29), BLACK, bevel=0.0)
    collider("shoe_cabinet", (-1.57, 0.0, 3.63), (-1.19, 1.03, 4.62))
    # the victim's shoes on the floor just north of the doorway, toes to the wall, clear of the blood trail
    for k, (x, z, a, m) in enumerate(((-1.42, 2.22, 0.05, SHOE_BLACK), (-1.42, 2.36, -0.04, SHOE_BLACK),
                                      (-1.75, 2.10, 0.5, SHOE_GREY), (-1.80, 2.24, 0.42, SHOE_GREY))):
        shoe(f"shoe_{k}", x, z, a + math.pi / 2, m)
    coat()
    return "furniture_doors.glb"


COAT = mat("coat_wool", (0.045, 0.055, 0.058), 0.97)
COAT_D = mat("coat_wool_dark", (0.025, 0.03, 0.032), 0.97)
HANGER = mat("hanger_wood", (0.14, 0.09, 0.05), 0.6)


def loft(name, rings, m, n=28, cap=True):
    """A closed tube through rings (game y, centre x, centre z, half-width along z, half-depth along x, squareness).
    Each ring is a superellipse in the x-z plane at height y; the tube is smoothed by a subdivision modifier."""
    verts, faces = [], []
    for (y, cx, cz, hw, hd, e) in rings:
        for i in range(n):
            a = 2 * math.pi * i / n
            c, sn = math.cos(a), math.sin(a)
            gx = cx + hd * math.copysign(abs(c) ** (2 / e), c)
            gz = cz + hw * math.copysign(abs(sn) ** (2 / e), sn)
            verts.append((gx, -gz, y))
    R = len(rings)
    for r in range(R - 1):
        for i in range(n):
            a0, a1 = r * n + i, r * n + (i + 1) % n
            faces.append((a0, a1, a1 + n, a0 + n))
    if cap:
        faces.append(tuple(range(n))[::-1])
        faces.append(tuple(range((R - 1) * n, R * n)))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.data.materials.append(m)
    for poly in me.polygons:
        poly.use_smooth = True
    sub = ob.modifiers.new("subd", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    return ob


def solid_tube(name, rings, n, caps=True):
    """A closed tube (both ends capped) through rings (game y, centre x, centre z, half-width z, half-depth x,
    squareness), n verts a ring. A volume for the coat's remesh, not drawn as it is."""
    verts, faces = [], []
    for (y, cx, cz, hw, hd, e) in rings:
        for i in range(n):
            a = 2 * math.pi * i / n
            c, sn = math.cos(a), math.sin(a)
            verts.append((cx + hd * math.copysign(abs(c) ** (2 / e), c), -(cz + hw * math.copysign(abs(sn) ** (2 / e), sn)), y))
    for r in range(len(rings) - 1):
        for i in range(n):
            a0, a1 = r * n + i, r * n + (i + 1) % n
            faces.append((a0, a0 + n, a1 + n, a1))
    if caps:
        faces.append(tuple(range(n)))
        faces.append(tuple(range((len(rings) - 1) * n, len(rings) * n))[::-1])
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def resample(rings, step):
    """Rings every `step` m down the tube, each value interpolated linearly between the given rings."""
    out = []
    for (a, b) in zip(rings, rings[1:]):
        k = max(1, round((a[0] - b[0]) / step))
        for j in range(k):
            t = j / k
            out.append(tuple(a[q] + (b[q] - a[q]) * t for q in range(len(a))))
    out.append(rings[-1])
    return out


def coat():
    """The coat on the hook by the door, over the shoe cabinet (top 1.03). Back against the wall (x -1.205),
    front toward the room (-x); hook at z 4.20.
    2026-12-14 (third pass; user: "like a real coat, like cloth", "the sleeves are not sewn on"): one piece of
    cloth. The body (flat, as a coat hangs empty on a hanger, the shoulders following the hanger's slope) and the
    two sleeves are fused into a single surface by a voxel remesh, so the sleeves are set into the armholes with
    no gap. Then the seams are pressed in as shallow grooves (shoulder seams along the top, armhole seams round
    each sleeve, the side seams), gravity folds run down the front and back (deeper toward the hem), and the
    lapels, placket, pocket flaps and cuffs are the darker cloth, raised a couple of millimetres."""
    XB = -1.205                      # wall behind the coat
    ZC = 4.20
    # the hanger: a wooden bar inside the shoulders and a wire hook up to the hook on the rail (y 1.66 .. 1.71)
    part("coat_hanger_bar", (XB - 0.062, 1.618, ZC - 0.17), (XB - 0.038, 1.638, ZC + 0.17), HANGER, bevel=0.006)
    part("coat_hanger_neck", (XB - 0.062, 1.628, ZC - 0.014), (XB - 0.038, 1.672, ZC + 0.014), HANGER, bevel=0.004)
    # the wire: up out of the neck block, over the top and down onto the wall hook (code box x -1.2 .. -1.15,
    # y 1.66 .. 1.71 at z 4.20), so the coat visibly hangs from it
    hook_pts = [(XB - 0.05, 1.665), (XB - 0.05, 1.72), (XB - 0.046, 1.738), (XB - 0.032, 1.748), (XB - 0.016, 1.744),
                (XB - 0.007, 1.73), (XB - 0.006, 1.715)]
    cu = bpy.data.curves.new("coat_hanger_hook", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = 0.0019
    cu.bevel_resolution = 2
    sp = cu.splines.new("POLY")
    sp.points.add(len(hook_pts) - 1)
    for pt, (hx, hy) in zip(sp.points, hook_pts):
        pt.co = (hx, -ZC, hy, 1.0)
    hk = bpy.data.objects.new("coat_hanger_hook", cu)
    bpy.context.scene.collection.objects.link(hk)
    hk.data.materials.append(METAL)
    bpy.ops.object.select_all(action="DESELECT")
    hk.select_set(True)
    bpy.context.view_layer.objects.active = hk
    bpy.ops.object.convert(target="MESH")
    CX = XB - 0.05                   # centre of the coat's depth (the bar's middle)
    SH = 0.188                       # half-width at the shoulder seam
    # body: (y, half-width z, half-depth x, squareness). Neck, shoulders sloping down the hanger, then flat to a
    # hem a little wider than the chest.
    body = [(1.672, 0.042, 0.024, 2.2), (1.662, 0.095, 0.03, 2.6), (1.645, 0.15, 0.036, 3.0), (1.625, SH, 0.04, 3.4),
            (1.58, 0.192, 0.043, 3.6), (1.45, 0.19, 0.044, 3.6), (1.30, 0.194, 0.043, 3.4), (1.15, 0.205, 0.041, 3.2),
            (1.075, 0.212, 0.04, 3.0), (1.066, 0.21, 0.036, 2.6)]
    parts = [solid_tube("coat_body_v", resample([(y, CX, ZC, hw, hd, e) for (y, hw, hd, e) in body], 0.02), 48)]
    # sleeves: their tops sit inside the shoulders (fused by the remesh), hanging a little in front of the sides
    for side in (-1, 1):
        sl = [(1.632, 0.0, 0.16, 0.045, 0.028), (1.60, -0.004, 0.196, 0.054, 0.034), (1.52, -0.012, 0.212, 0.052, 0.033),
              (1.40, -0.02, 0.216, 0.047, 0.031), (1.265, -0.026, 0.217, 0.043, 0.029), (1.255, -0.026, 0.217, 0.038, 0.025)]
        parts.append(solid_tube(f"coat_sleeve_v{side}", resample([(y, CX + dx, ZC + side * dz, hw, hd, 2.6)
                                                                for (y, dx, dz, hw, hd) in sl], 0.02), 28))
    bpy.ops.object.select_all(action="DESELECT")   # only the coat's volumes are joined
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ob = bpy.context.active_object
    ob.name = "coat_body"
    rm = ob.modifiers.new("remesh", "REMESH")
    rm.mode = "VOXEL"
    rm.voxel_size = 0.005
    rm.adaptivity = 0.0
    sm = ob.modifiers.new("smooth", "CORRECTIVE_SMOOTH")
    sm.iterations = 6
    sm.use_only_smooth = True
    with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob]):
        bpy.ops.object.modifier_apply(modifier="remesh")
        bpy.ops.object.modifier_apply(modifier="smooth")
    ob.data.materials.append(COAT)
    ob.data.materials.append(COAT_D)

    # shaping on the fused surface
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.normal_update()
    def gz(v):                       # game z of a vertex, relative to the centre line
        return -v.co.y - ZC
    def fold(y, z, side):            # gravity folds: vertical, a few running down from each shoulder blade
        k = min(1.0, max(0.0, (1.56 - y) / 0.42))
        ph = 1.3 if side < 0 else 0.4
        return k * (0.0045 * math.sin(z * 38 + ph) + 0.0025 * math.sin(z * 83 + 2.1 * ph + y * 3)
                    + 0.0015 * math.sin(z * 151 + y * 9))
    moves = {}
    for v in bm.verts:
        x, y, z = v.co.x, v.co.z, gz(v)
        n = v.normal
        d = 0.0
        on_body = abs(z) < SH - 0.012
        # folds on the front and back of the body and down the sleeves (a lighter version)
        if abs(n.x) > 0.5 and on_body:
            d += fold(y, z, 1 if n.x < 0 else -1)
        elif abs(z) > SH - 0.012 and y < 1.58:
            d += 0.4 * fold(y, z * 1.7, 1)
        # seams: shoulder seam along the top ridge, armhole seam round each sleeve, side seams
        seam = False
        if y > 1.60 and abs(x - CX) < 0.003 and n.z > 0.3 and abs(z) < SH:
            seam = True
        if 1.47 < y < 1.64 and abs(abs(z) - (SH - 0.004)) < 0.0028 and n.x < 0.2:
            seam = True
        if y < 1.47 and abs(x - CX) < 0.0025 and abs(n.z) > 0.6 and abs(z) < SH + 0.02:
            seam = True
        if seam:
            d -= 0.0018
        moves[v] = d
    for v, d in moves.items():
        v.co += v.normal * d
    bm.normal_update()
    for f in bm.faces:
        c = f.calc_center_median()
        x, y, z = c.x, c.z, -c.y - ZC
        n = f.normal
        dark = False
        if n.x < -0.55 and abs(z) < SH - 0.01:
            if 1.43 < y < 1.66:                       # lapels: a band widening upward, the V between them stays light
                inner = 0.006 + (y - 1.43) * 0.22
                dark = inner < abs(z) < inner + 0.05
            elif 1.08 < y <= 1.43:
                dark = abs(z) < 0.009 or (1.215 < y < 1.245 and 0.055 < abs(z) < 0.165)   # placket, pocket flaps
        if abs(z) > SH and y < 1.30:                    # cuffs
            dark = True
        if dark:
            f.material_index = 1
    # open the hem, the cuffs and the neck: a coat is a shell of cloth with edges, not a sealed volume (it looked
    # wrapped in plastic). Solidify below gives the edges their thickness.
    cut = []
    for f in bm.faces:
        c = f.calc_center_median()
        y, z = c.z, -c.y - ZC
        if f.normal.z < -0.6 and (y < 1.071 or (abs(z) > SH - 0.03 and y < 1.262)):
            cut.append(f)
        elif f.normal.z > 0.6 and y > 1.664 and abs(z) < 0.04 and abs(c.x - CX) < 0.022:
            cut.append(f)
    bmesh.ops.delete(bm, geom=cut, context="FACES")
    # the darker pieces stand a little proud of the cloth
    raised = {v for f in bm.faces if f.material_index == 1 and abs(-f.calc_center_median().y - ZC) < SH for v in f.verts}
    for v in raised:
        v.co += v.normal * 0.0015
    bm.to_mesh(ob.data)
    bm.free()
    for poly in ob.data.polygons:
        poly.use_smooth = True
    # game budget: the remesh is dense; keep about 5k triangles a side (the solidify below doubles them)
    dc = ob.modifiers.new("decimate", "DECIMATE")
    dc.ratio = 5000 / max(1, len(ob.data.polygons) * 2)
    with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob]):
        bpy.ops.object.modifier_apply(modifier="decimate")
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)   # the collapse can leave a face or two wound the other way
    bm.to_mesh(ob.data)
    bm.free()
    # buttons: on the cloth's surface down the placket, found by casting toward the coat from the room
    dg = bpy.context.evaluated_depsgraph_get()
    for k, y in enumerate((1.40, 1.30, 1.20)):
        hit, loc, _n, _i, _o, _m = bpy.context.scene.ray_cast(dg, (XB - 0.6, -ZC, y), (1.0, 0.0, 0.0))
        gx = loc.x if hit else XB - 0.1
        part(f"coat_button_{k}", (gx - 0.008, y - 0.01, ZC - 0.01), (gx + 0.002, y + 0.01, ZC + 0.01), BLACK, bevel=0.004)
    # wool thickness behind the open edges (inward, so the outside keeps its shape)
    sol = ob.modifiers.new("thick", "SOLIDIFY")
    sol.thickness = 0.004
    sol.offset = -1.0
    sol.use_even_offset = True
    sol.material_offset = 1          # the inside of the coat is the darker cloth
    sol.material_offset_rim = 1
    # a standing collar round the open neck, darker, the hanger's neck block showing inside it
    col = solid_tube("coat_collar", [(1.684, CX, ZC, 0.048, 0.03, 2.4), (1.662, CX, ZC, 0.058, 0.036, 2.4),
                                     (1.648, CX, ZC, 0.07, 0.04, 2.4)], 32, caps=False)
    col.data.materials.append(COAT_D)
    for poly in col.data.polygons:
        poly.use_smooth = True
    cs = col.modifiers.new("thick", "SOLIDIFY")
    cs.thickness = 0.005
    cs.offset = -1.0

# ------------------------------------------------------------------ small props (evidence and dressing)
# Each prop is built AT THE ORIGIN under an empty PROP_<id>, in the prop's own game-space frame (the same
# frame the code-built version in props.ts uses). The game clones PROP_<id> into the code prop's group, so
# position and turn come from the game. Faces that carry a picture or text are separate planes named
# SKIN_<key>; the game paints them with its own canvas textures (so the text stays bilingual).
PLASTIC = mat("plastic_dark", (0.03, 0.035, 0.035), 0.5)
CERAMIC = mat("ceramic_white", (0.55, 0.54, 0.5), 0.3)
CERAMIC2 = mat("ceramic_teal", (0.16, 0.2, 0.2), 0.3)
COFFEE = mat("coffee", (0.03, 0.015, 0.01), 0.1)
STAIN = mat("coffee_ring", (0.06, 0.035, 0.02), 0.6)
LEATHER = mat("wallet_leather", (0.035, 0.025, 0.018), 0.75)
FRAME = mat("frame_wood", (0.05, 0.035, 0.025), 0.65)
SHADE = mat("lamp_shade", (0.45, 0.4, 0.3), 0.9)
PAPER = mat("newsprint", (0.5, 0.48, 0.42), 1.0)
SKIN_MAT = mat("skin_slot", (0.5, 0.5, 0.5), 0.6)


def skin(name, centre, w, h, facing, parent):
    """Picture plane (w x h) at a game-space centre. facing: 'up' (+y), 'front' (+z) or 'back' (-z)."""
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(centre[0], -centre[2], centre[1]))
    ob = bpy.context.active_object
    ob.name = "SKIN_" + name
    ob.scale = (w, h, 1.0)
    if facing == "front":
        ob.rotation_euler = (math.pi / 2, 0, 0)
    elif facing == "back":
        ob.rotation_euler = (math.pi / 2, 0, math.pi)
    ob.data.materials.append(SKIN_MAT)
    return hang(ob, parent)


def prop_root(pid):
    e = empty("PROP_" + pid, (0.0, 0.0, 0.0))
    bpy.context.view_layer.update()
    return e


def props():
    # --- portable cassette recorder (0.15 x 0.035 x 0.095), keys on the right, window on the left
    r = prop_root("recorder")
    hang(part("rec_body", (-0.075, -0.0175, -0.0475), (0.075, 0.0175, 0.0475), PLASTIC, bevel=0.006), r)
    hang(part("rec_window_bezel", (-0.064, 0.0172, -0.032), (0.034, 0.0185, 0.032), BLACK, bevel=0.002), r)
    skin("recorder_window", (-0.015, 0.0187, 0.0), 0.09, 0.056, "up", r)
    for i in range(4):
        x = 0.045 + (i % 2) * 0.018
        z = -0.03 + (i // 2) * 0.025
        km = mat("rec_key_red", (0.25, 0.03, 0.03), 0.5) if i == 1 else METAL
        hang(part(f"rec_key_{i}", (x - 0.007, 0.0165, z - 0.011), (x + 0.007, 0.0235, z + 0.011), km, bevel=0.0015), r)
    hang(cyl("rec_speaker", 0.054, 0.0168, 0.03, 0.018, 0.018, 0.003, BLACK, verts=24), r)
    for k in range(5):   # speaker slots
        hang(part(f"rec_slot_{k}", (0.042, 0.0196, 0.022 + k * 0.004), (0.066, 0.0199, 0.0235 + k * 0.004), PLASTIC, bevel=0.0), r)
    hang(part("rec_mic", (-0.075, 0.004, -0.006), (-0.078, 0.012, 0.006), METAL, bevel=0.0008), r)
    hang(part("rec_strap_lug", (0.07, -0.006, -0.05), (0.078, 0.006, -0.042), METAL, bevel=0.001), r)

    # --- two mugs on the table: an empty pale one with a dried ring, a dark one still half full
    c = prop_root("cups")
    for name, m, full, x, rot in (("cup_a", CERAMIC, False, -0.07, 0.4), ("cup_b", CERAMIC2, True, 0.08, 2.2)):
        e = empty(name, (x, 0.0, 0.0))
        e.parent = c
        bpy.context.view_layer.update()
        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.042, depth=0.095, location=(x, 0, 0.0475))
        wall = bpy.context.active_object
        wall.name = name + "_wall"
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="DESELECT")
        bpy.ops.object.mode_set(mode="OBJECT")
        for f in wall.data.polygons:   # open the top so the mug is a vessel
            f.select = f.normal.z > 0.9
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.delete(type="FACE")
        bpy.ops.object.mode_set(mode="OBJECT")
        sol = wall.modifiers.new("wall", "SOLIDIFY")
        sol.thickness = 0.004
        wall.data.materials.append(m)
        bpy.ops.object.shade_smooth()
        hang(wall, e)
        if full:
            hang(cyl(name + "_coffee", x, 0.07, 0.0, 0.038, 0.038, 0.002, COFFEE, verts=32), e)
        else:
            hang(cyl(name + "_ring", x, 0.0045, 0.0, 0.036, 0.036, 0.0015, STAIN, verts=32), e)
        bpy.ops.mesh.primitive_torus_add(major_radius=0.024, minor_radius=0.0055, location=(x + 0.046, 0, 0.05),
                                         rotation=(math.pi / 2, 0, 0), major_segments=20, minor_segments=8)
        hd = bpy.context.active_object
        hd.name = name + "_handle"
        hd.data.materials.append(m)
        bpy.ops.object.shade_smooth()
        hang(hd, e)
        e.rotation_euler = (0, 0, rot)

    # --- phone lying face up (0.075 x 0.009 x 0.155)
    p = prop_root("phone")
    hang(part("phone_body", (-0.0375, -0.0045, -0.0775), (0.0375, 0.0045, 0.0775), mat("phone_frame", (0.02, 0.022, 0.024), 0.3, 0.5), bevel=0.006), p)
    hang(part("phone_glass", (-0.036, 0.0044, -0.076), (0.036, 0.0047, 0.076), BLACK, bevel=0.002), p)
    skin("phone_screen", (0.0, 0.0049, 0.0), 0.068, 0.142, "up", p)
    hang(part("phone_cam_bump", (-0.03, -0.0058, -0.07), (-0.012, -0.0045, -0.045), BLACK, bevel=0.003), p)
    for k, y0 in enumerate((0.03, 0.05)):   # volume / power keys on the side
        hang(part(f"phone_key_{k}", (0.0375, -0.0015, -y0), (0.039, 0.0015, -y0 + 0.014), METAL, bevel=0.0005), p)

    # --- ID card in a leather wallet, and the card alone (the hand-held copy)
    w = prop_root("idcard")
    hang(part("wallet", (-0.055, -0.006, -0.045), (0.055, 0.006, 0.045), LEATHER, bevel=0.004), w)
    hang(part("wallet_stitch", (-0.052, 0.0058, -0.042), (0.052, 0.0062, 0.042), mat("stitch", (0.08, 0.06, 0.04), 0.9), bevel=0.0), w)
    card = empty("idcard_card", (0.006, 0.0075, 0.002), 0.12)
    card.parent = w
    bpy.context.view_layer.update()
    hang(part("card_body", (0.006 - 0.043, 0.0075 - 0.00075, 0.002 - 0.027), (0.006 + 0.043, 0.0075 + 0.00075, 0.002 + 0.027), mat("card_pvc", (0.45, 0.44, 0.4), 0.5), bevel=0.0006), card)
    skin("idcard_front", (0.006, 0.0083, 0.002), 0.086, 0.054, "up", card)
    h = prop_root("idcard_hand")
    hang(part("hcard_body", (-0.043, -0.00075, -0.027), (0.043, 0.00075, 0.027), mat("card_pvc", (0.45, 0.44, 0.4), 0.5), bevel=0.0006), h)
    skin("idcard_front", (0.0, 0.0008, 0.0), 0.086, 0.054, "up", h)

    # --- standing photo frame facing +z, with a pencilled note on the back board
    f = prop_root("photo")
    fw, fh = 0.24, 0.18
    hang(part("frame_back", (-(fw + 0.03) / 2, -(fh + 0.03) / 2, -0.006), ((fw + 0.03) / 2, (fh + 0.03) / 2, 0.006), FRAME, bevel=0.002), f)
    for k, (x0, y0, x1, y1) in enumerate((
        (-(fw + 0.03) / 2, (fh) / 2, (fw + 0.03) / 2, (fh + 0.03) / 2),
        (-(fw + 0.03) / 2, -(fh + 0.03) / 2, (fw + 0.03) / 2, -(fh) / 2),
        (-(fw + 0.03) / 2, -(fh) / 2, -(fw) / 2, (fh) / 2),
        ((fw) / 2, -(fh) / 2, (fw + 0.03) / 2, (fh) / 2),
    )):
        hang(part(f"frame_moulding_{k}", (x0, y0, 0.006), (x1, y1, 0.012), FRAME, bevel=0.003), f)
    skin("photo_front", (0.0, 0.0, 0.0065), fw, fh, "front", f)
    skin("photo_back", (0.0, 0.0, -0.0065), fw, fh, "back", f)
    st = part("frame_stand", (-0.015, -0.092, -0.043), (0.015, 0.052, -0.037), FRAME, bevel=0.002)
    hang(st, f)

    # --- bedside lamp: round base, thin stem, fabric shade (built around its foot at the origin)
    l = prop_root("lamp")
    hang(cyl("lamp_base", 0.0, 0.0, 0.0, 0.06, 0.06, 0.02, METAL, verts=32), l)
    hang(cyl("lamp_stem", 0.0, 0.02, 0.0, 0.008, 0.008, 0.2, METAL, verts=16), l)
    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=0.11, radius2=0.07, depth=0.14, end_fill_type="NOTHING", location=(0, 0, 0.28))
    shade = bpy.context.active_object
    shade.name = "lamp_shade"
    shade.data.materials.append(SHADE)
    sol = shade.modifiers.new("cloth", "SOLIDIFY")
    sol.thickness = 0.003
    bpy.ops.object.shade_smooth()
    hang(shade, l)
    hang(cyl("lamp_bulb", 0.0, 0.2, 0.0, 0.022, 0.022, 0.05, mat("bulb", (0.9, 0.85, 0.7), 0.2), verts=16), l)

    # --- three days of folded newspapers, stacked a little askew
    n = prop_root("news")
    for k, (x, z, y, r_, shade_rgb) in enumerate(((0.0, -0.03, 0.0, 0.12, (0.4, 0.38, 0.33)),
                                                   (-0.02, 0.04, 0.022, -0.2, (0.46, 0.44, 0.38)),
                                                   (0.02, 0.0, 0.044, 0.35, (0.52, 0.5, 0.44)))):
        e = empty(f"news_{k}", (x, 0.0, z))
        e.parent = n
        bpy.context.view_layer.update()
        hang(part(f"news_{k}_fold", (x - 0.15, y, z - 0.1), (x + 0.15, y + 0.02, z + 0.1), mat(f"newsprint_{k}", shade_rgb, 1.0), bevel=0.006), e)
        skin(f"news_front_{k}", (x, y + 0.0205, z), 0.29, 0.19, "up", e).name = "SKIN_news_front"
        e.rotation_euler = (0, 0, r_ + math.pi / 2)
    return "props_ch01.glb"


SETS = [bedroom, living, kitchen, bath, extras, fridge, doors, props]

for build in SETS:
    clean()
    fname = build()
    export(OUTDIR.rstrip("/\\") + "/" + fname)
