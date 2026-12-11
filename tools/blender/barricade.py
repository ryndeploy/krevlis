"""Build barricade.glb: a folding A-frame police barricade (sawhorse) for chapter 1.

Run headless:
  blender -b --factory-startup --python-exit-code 1 -P tools/blender/barricade.py -- --out public/assets/models/barricade.glb

Blender Z-up, 1 unit = 1 m, origin on the floor at the centre. The board runs
along X (1.1 m), legs splay along Y. Game (x, y, z) = Blender (x, z, -y).
Placed twice by src/chapters/ch01/assets.ts. COL_barricade = its floor footprint.
"""
import bpy, bmesh, sys, math
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[argv.index("--out") + 1] if "--out" in argv else "barricade.glb"

for ob in list(bpy.data.objects):
    bpy.data.objects.remove(ob, do_unlink=True)
scn = bpy.context.scene.collection


def link(ob):
    scn.objects.link(ob)
    return ob


def mat_pbr(name, color, rough, metal=0.0, tex=None):
    m = bpy.data.materials.new(name)
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if tex is not None:
        t = m.node_tree.nodes.new("ShaderNodeTexImage")
        t.image = tex
        m.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"])
    return m


# ------------------------------------------------------------------ board texture
# diagonal orange / white reflective stripes, scuffed, a little road grime
TW, TH = 1024, 192
yy, xx = np.mgrid[0:TH, 0:TW]
stripe = ((xx + yy) // 96) % 2 == 0
img = np.zeros((TH, TW, 4), np.float32)
orange = np.array([0.80, 0.20, 0.02])  # linear; reads as safety orange after sRGB
white = np.array([0.85, 0.85, 0.82])
img[..., :3] = np.where(stripe[..., None], orange, white)
rs = np.random.RandomState(4)
grime = np.kron(rs.rand(TH // 8 + 1, TW // 8 + 1), np.ones((8, 8)))[:TH, :TW]
edge = np.clip(1 - np.minimum(yy, TH - 1 - yy) / 18, 0, 1)  # dirt collects at the edges
img[..., :3] *= (1 - 0.18 * grime[..., None] - 0.25 * edge[..., None])
for _ in range(60):  # scuffs: short pale scratches
    x0, y0 = rs.randint(0, TW), rs.randint(0, TH)
    ln = rs.randint(10, 60)
    for k in range(ln):
        x, y = min(TW - 1, x0 + k), min(TH - 1, y0 + int(k * rs.uniform(-0.2, 0.2)))
        img[y, x, :3] = img[y, x, :3] * 0.6 + 0.35
img[..., 3] = 1
board_img = bpy.data.images.new("T_BarricadeBoard", TW, TH, alpha=False)
board_img.pixels.foreach_set(img.ravel())
board_img.pack()

m_board = mat_pbr("M_BarricadeBoard", (1, 1, 1), 0.45, tex=board_img)
m_steel = mat_pbr("M_GalvSteel", (0.55, 0.56, 0.55), 0.42, 1.0)
m_black = mat_pbr("M_Lettering", (0.02, 0.02, 0.02), 0.6)
m_foot = mat_pbr("M_RubberFoot", (0.03, 0.03, 0.03), 0.85)

# ------------------------------------------------------------------ board
L, BH, BT, TOP = 1.1, 0.2, 0.022, 1.02
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1)
bmesh.ops.scale(bm, vec=(L, BT, BH), verts=bm.verts)
bmesh.ops.translate(bm, vec=(0, 0, TOP - BH / 2), verts=bm.verts)
bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.004, segments=2, affect="EDGES")
uvl = bm.loops.layers.uv.new("UVMap")
for f in bm.faces:  # front/back faces get the stripe strip, the rest a sliver of it
    for lo in f.loops:
        co = lo.vert.co
        lo[uvl].uv = ((co.x / L) + 0.5, (co.z - (TOP - BH)) / BH)
me = bpy.data.meshes.new("barricade_board")
bm.to_mesh(me)
bm.free()
board = link(bpy.data.objects.new("barricade_board", me))
me.materials.append(m_board)
for p in me.polygons:
    p.use_smooth = False

# lettering on both faces: "POLICE" in black, slightly proud of the board
for side in (1, -1):
    cu = bpy.data.curves.new("txt", "FONT")
    cu.body = "POLICE LINE"
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    cu.size = 0.105
    cu.extrude = 0.0008
    cu.space_character = 1.05
    tob = link(bpy.data.objects.new("txt", cu))
    tob.rotation_euler = (math.radians(90), 0, 0 if side == 1 else math.pi)
    tob.location = (0, -side * (BT / 2 + 0.0012), TOP - BH / 2)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    tm = bpy.data.meshes.new_from_object(tob.evaluated_get(dg))
    tm.transform(tob.matrix_world)
    bpy.data.objects.remove(tob, do_unlink=True)
    t2 = link(bpy.data.objects.new(f"barricade_text_{'front' if side == 1 else 'back'}", tm))
    tm.materials.append(m_black)
# a white panel behind the lettering so it reads over the stripes
for side in (1, -1):
    pb = bmesh.new()
    bmesh.ops.create_grid(pb, x_segments=1, y_segments=1, size=0.5)
    bmesh.ops.scale(pb, vec=(0.78, 0.13, 1), verts=pb.verts)
    bmesh.ops.rotate(pb, cent=(0, 0, 0), matrix=__import__("mathutils").Matrix.Rotation(math.radians(90) * side, 3, "X"), verts=pb.verts)
    bmesh.ops.translate(pb, vec=(0, -side * (BT / 2 + 0.0006), TOP - BH / 2), verts=pb.verts)
    pm = bpy.data.meshes.new("panel")
    pb.to_mesh(pm)
    pb.free()
    po = link(bpy.data.objects.new(f"barricade_panel_{side}", pm))
    pm.materials.append(mat_pbr("M_Panel", (0.8, 0.8, 0.77), 0.5) if side == 1 else bpy.data.materials["M_Panel"])


# ------------------------------------------------------------------ steel A-frame legs
def tube(name, a, b, r=0.0125, mat=m_steel):
    a, b = Vector(a), Vector(b)
    d = b - a
    tb = bmesh.new()
    bmesh.ops.create_cone(tb, cap_ends=True, segments=12, radius1=r, radius2=r, depth=d.length)
    rot = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix()
    bmesh.ops.rotate(tb, cent=(0, 0, 0), matrix=rot, verts=tb.verts)
    bmesh.ops.translate(tb, vec=(a + b) / 2, verts=tb.verts)
    tm = bpy.data.meshes.new(name)
    tb.to_mesh(tm)
    tb.free()
    for p in tm.polygons:
        p.use_smooth = True
    o = link(bpy.data.objects.new(name, tm))
    tm.materials.append(mat)
    return o


SPLAY = 0.27
for x in (-0.47, 0.47):
    hinge = (x, 0, TOP - BH - 0.02)
    for s in (1, -1):
        tube("leg", hinge, (x + 0.02 * np.sign(x), s * SPLAY, 0.02))
        # rubber foot
        tube("foot", (x + 0.02 * np.sign(x), s * SPLAY, 0.0), (x + 0.02 * np.sign(x), s * SPLAY, 0.035), r=0.02, mat=m_foot)
    # bracket holding the board, and the folding brace between the legs
    tube("bracket", (x, 0, TOP - BH - 0.03), (x, 0, TOP - 0.02), r=0.016)
    tube("brace", (x + 0.012 * np.sign(x), -SPLAY * 0.42, 0.42), (x + 0.012 * np.sign(x), SPLAY * 0.42, 0.42), r=0.008)
# lower stretcher along the length, one side
tube("stretcher", (-0.48, SPLAY * 0.62, 0.3), (0.48, SPLAY * 0.62, 0.3), r=0.01)

# join everything except the board/lettering into one steel mesh
steel = [o for o in bpy.data.objects if o.name.startswith(("leg", "foot", "bracket", "brace", "stretcher"))]
with bpy.context.temp_override(active_object=steel[0], selected_editable_objects=steel, selected_objects=steel):
    bpy.ops.object.join()
steel[0].name = "barricade_frame"

# ------------------------------------------------------------------ wiring: collider footprint
cb = bmesh.new()
bmesh.ops.create_cube(cb, size=1)
bmesh.ops.scale(cb, vec=(1.12, SPLAY * 2 + 0.06, 0.4), verts=cb.verts)
bmesh.ops.translate(cb, vec=(0, 0, 0.2), verts=cb.verts)
cm = bpy.data.meshes.new("COL_barricade")
cb.to_mesh(cm)
cb.free()
link(bpy.data.objects.new("COL_barricade", cm))

tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" and not o.name.startswith("COL_") for p in o.data.polygons)
print("@@TRIS", tris, [o.name for o in bpy.data.objects])
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True, export_apply=True)
print("@@OUT", OUT)
