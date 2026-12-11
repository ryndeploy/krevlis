"""Build victim_body.glb for chapter 1 (Nathan Cole under a sheet + blood decal).

Run headless:
  blender -b --factory-startup --python-exit-code 1 -P tools/blender/victim_body.py -- --out public/assets/models/victim_body.glb

Coordinates: Blender Z-up, 1 unit = 1 m, origin (0,0,0); the game places it via
src/chapters/ch01/assets.ts. Game (x, y, z) = Blender (x, z, -y). Head toward +X (the door).
The body form is only a collision shape for the cloth sim and is NOT exported.
"""
import bpy, bmesh, sys, math, random
import numpy as np

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[argv.index("--out") + 1] if "--out" in argv else "victim_body.glb"
random.seed(7)
np.random.seed(7)

# ------------------------------------------------------------------ clean scene
for ob in list(bpy.data.objects):
    bpy.data.objects.remove(ob, do_unlink=True)
scene = bpy.context.scene
col = scene.collection


def link(ob):
    col.objects.link(ob)
    return ob


# ------------------------------------------------------------------ body form (metaballs, 178 cm, supine)
mb = bpy.data.metaballs.new("BodyForm")
mb.resolution = 0.03
mb.threshold = 0.6
body_mb = link(bpy.data.objects.new("BodyForm_mb", mb))


def ball(x, y, z, r, kind="BALL", sx=0, sy=0, sz=0):
    e = mb.elements.new(type=kind)
    e.co = (x, y, z)
    e.radius = r
    if kind == "ELLIPSOID":
        e.size_x, e.size_y, e.size_z = sx, sy, sz
    return e


# head is turned ~12 deg to the body's left; lying on its back
ball(0.80, 0.02, 0.11, 0.105)                      # head
ball(0.66, 0.0, 0.08, 0.06)                        # neck
ball(0.45, 0.0, 0.11, 0.2, "ELLIPSOID", 0.9, 1.25, 0.6)   # chest
ball(0.20, 0.0, 0.10, 0.18, "ELLIPSOID", 0.9, 1.05, 0.55)  # abdomen
ball(0.00, 0.0, 0.10, 0.18, "ELLIPSOID", 0.8, 1.15, 0.55)  # pelvis
for side in (-1, 1):
    ball(0.52, side * 0.21, 0.09, 0.07)            # shoulder
    for t in np.linspace(0, 1, 6):                 # arm along the side
        ball(0.48 - 0.5 * t, side * (0.25 + 0.03 * t), 0.06, 0.05 - 0.012 * t)
    for t in np.linspace(0, 1, 9):                 # leg
        ball(-0.12 - 0.72 * t, side * (0.1 + 0.02 * t), 0.08 - 0.03 * t, 0.085 - 0.04 * t)
    ball(-0.88, side * 0.12, 0.1, 0.05, "ELLIPSOID", 0.6, 0.8, 1.6)  # foot, toes up
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
body_mesh = bpy.data.meshes.new_from_object(body_mb.evaluated_get(dg))
body = link(bpy.data.objects.new("BodyForm", body_mesh))
bpy.data.objects.remove(body_mb, do_unlink=True)
body.modifiers.new("col", "COLLISION")
sm = body.modifiers.new("smooth", "SMOOTH")
sm.factor = 0.5
sm.iterations = 3
body.modifiers.move(len(body.modifiers) - 1, 0)
body.collision.thickness_outer = 0.02

floor = link(bpy.data.objects.new("Floor", bpy.data.meshes.new("Floor")))
bm = bmesh.new()
bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=3)
bm.to_mesh(floor.data)
bm.free()
floor.modifiers.new("col", "COLLISION")
floor.collision.thickness_outer = 0.004

# ------------------------------------------------------------------ sheet + cloth sim
sheet_me = bpy.data.meshes.new("victim_sheet")
bm = bmesh.new()
bm.loops.layers.uv.new("UVMap")  # calc_uvs fills an existing layer
bmesh.ops.create_grid(bm, x_segments=72, y_segments=46, size=1, calc_uvs=True)
bmesh.ops.scale(bm, vec=(1.2, 0.75, 1), verts=bm.verts)  # 2.4 x 1.5 m
bm.to_mesh(sheet_me)
bm.free()
sheet = link(bpy.data.objects.new("victim_sheet", sheet_me))
sheet.location = (-0.02, 0.0, 0.42)
sheet.rotation_euler = (0, 0, math.radians(1.5))
# a little crumple so it doesn't fall like a board
co = np.empty(len(sheet_me.vertices) * 3)
sheet_me.vertices.foreach_get("co", co)
co = co.reshape(-1, 3)
co[:, 2] += np.sin(co[:, 0] * 9.1) * 0.012 + np.cos(co[:, 1] * 13.7 + co[:, 0] * 3) * 0.01
sheet_me.vertices.foreach_set("co", co.ravel())

cloth = sheet.modifiers.new("cloth", "CLOTH")
s = cloth.settings
s.quality = 14
s.mass = 0.2
s.tension_stiffness = s.compression_stiffness = 12
s.shear_stiffness = 6
s.bending_stiffness = 0.12
s.air_damping = 2.0
cloth.collision_settings.distance_min = 0.012
cloth.collision_settings.collision_quality = 6
cloth.collision_settings.use_self_collision = True
cloth.collision_settings.self_distance_min = 0.008
cloth.point_cache.frame_start = 1
cloth.point_cache.frame_end = 90

for f in range(1, 91):
    scene.frame_set(f)

dg = bpy.context.evaluated_depsgraph_get()
draped = bpy.data.meshes.new_from_object(sheet.evaluated_get(dg))
sheet.modifiers.clear()
old = sheet.data
sheet.data = draped
bpy.data.meshes.remove(old)
sheet.data.name = "victim_sheet"
# bake the transform, give it a thin real thickness
sheet.data.transform(sheet.matrix_world)
sheet.matrix_world.identity()
sub = sheet.modifiers.new("sub", "SUBSURF")
sub.levels = 1
sm2 = sheet.modifiers.new("relax", "SMOOTH")
sm2.factor = 0.5
sm2.iterations = 2
for name in ("sub", "relax"):
    with bpy.context.temp_override(object=sheet, active_object=sheet, selected_objects=[sheet], selected_editable_objects=[sheet]):
        bpy.ops.object.modifier_apply(modifier=name)
sol = sheet.modifiers.new("thick", "SOLIDIFY")
sol.thickness = 0.003
sol.offset = 1
with bpy.context.temp_override(object=sheet, active_object=sheet, selected_objects=[sheet], selected_editable_objects=[sheet]):
    bpy.ops.object.modifier_apply(modifier="thick")
for p in sheet.data.polygons:
    p.use_smooth = True

# vertex colours: dull cotton, floor dust along the hem, blood soaked in under the head
me = sheet.data
ca = me.color_attributes.new("Col", "BYTE_COLOR", "POINT")
n = len(me.vertices)
co = np.empty(n * 3)
me.vertices.foreach_get("co", co)
co = co.reshape(-1, 3)
base = np.array([0.36, 0.355, 0.33])  # kept dark: the CCTV pass brightens and bleaches
noise = (np.sin(co[:, 0] * 31) * np.cos(co[:, 1] * 27) + np.sin(co[:, 0] * 7 + co[:, 1] * 5)) * 0.015
rgb = base[None, :] + noise[:, None]
hem = np.clip(1 - co[:, 2] / 0.05, 0, 1)
rgb = rgb * (1 - 0.25 * hem[:, None]) + np.array([0.2, 0.18, 0.15]) * 0.25 * hem[:, None]
d = np.hypot(co[:, 0] - 0.86, (co[:, 1] + 0.02) * 1.3)
wob = 1 + 0.25 * np.sin(np.arctan2(co[:, 1], co[:, 0] - 0.86) * 5) + 0.1 * np.sin(co[:, 0] * 41)
stain = np.clip((0.22 * wob - d) / 0.08, 0, 1) * np.clip(1 - co[:, 2] / 0.22, 0.2, 1)
rs = np.random.RandomState(21)
for _ in range(5):
    cx, cy = rs.uniform(0.45, 0.95), rs.choice([-1, 1]) * rs.uniform(0.15, 0.32)
    rad = rs.uniform(0.035, 0.07)
    dd = np.hypot(co[:, 0] - cx, (co[:, 1] - cy) * 1.2) / rad
    stain = np.maximum(stain, np.clip(1 - dd, 0, 1) ** 0.6 * 0.75 * np.clip(1 - co[:, 2] / 0.12, 0.3, 1))
blood = np.array([0.075, 0.012, 0.009])  # soaked cotton goes dark red-brown, not pink
rgb = rgb * (1 - 0.97 * stain[:, None]) + blood * 0.97 * stain[:, None]
rgba = np.concatenate([np.clip(rgb, 0, 1), np.ones((n, 1))], axis=1)
ca.data.foreach_set("color", rgba.ravel())
me.color_attributes.active_color = ca

# spatter texture in the sheet's UV space (UV = position on the flat sheet before
# draping: u across 2.4 m in X, v across 1.5 m in Y). Multiplied with the vertex colours.
TW, TH = 2048, 1280
uu, vv = np.meshgrid((np.arange(TW) + 0.5) / TW, (np.arange(TH) + 0.5) / TH)
px = (uu - 0.5) * 2.4 - 0.02
py = (vv - 0.5) * 1.5
spl = np.zeros((TH, TW), np.float32)
ts = np.random.RandomState(33)
fine = ts.rand(TH // 8 + 1, TW // 8 + 1)
grain = np.kron(fine, np.ones((8, 8)))[:TH, :TW]
for _ in range(160):
    cx = 0.98 - abs(ts.normal(0, 0.36))          # densest at the head, thinning toward the legs
    cy = ts.normal(0, 0.27)
    rad = 0.002 + ts.gamma(1.5, 0.0035)          # 2 mm .. ~2 cm, mostly small
    ang = ts.uniform(0, np.pi)
    elong = 1 + ts.gamma(1.1, 0.9)               # flicks are stretched, with a tail
    x0, x1 = int(((cx - rad * elong * 3 + 0.02) / 2.4 + 0.5) * TW), int(((cx + rad * elong * 3 + 0.02) / 2.4 + 0.5) * TW)
    y0, y1 = int((cy - rad * elong * 3) / 1.5 * TH + TH / 2), int((cy + rad * elong * 3) / 1.5 * TH + TH / 2)
    x0, y0 = max(x0, 0), max(y0, 0)
    x1, y1 = min(x1 + 1, TW), min(y1 + 1, TH)
    if x0 >= x1 or y0 >= y1:
        continue
    dx, dy = px[y0:y1, x0:x1] - cx, py[y0:y1, x0:x1] - cy
    u = dx * np.cos(ang) + dy * np.sin(ang)
    v = -dx * np.sin(ang) + dy * np.cos(ang)
    dd = np.sqrt((u / (rad * elong)) ** 2 + (v / rad) ** 2)
    edge = 0.9 + 0.25 * grain[y0:y1, x0:x1]       # cotton wicks the edge unevenly
    spl[y0:y1, x0:x1] = np.maximum(spl[y0:y1, x0:x1], np.clip((edge - dd) / 0.18, 0, 1) * ts.uniform(0.8, 1.0))
# blood on cotton: dark red-brown core, slightly lighter wicked rim
tint = np.array([0.20, 0.03, 0.025])
img_s = np.ones((TH, TW, 4), np.float32)
img_s[..., :3] = 1 - spl[..., None] * (1 - tint[None, None, :])
simg = bpy.data.images.new("T_SheetSpatter", TW, TH, alpha=False)
simg.colorspace_settings.name = "sRGB"
simg.pixels.foreach_set(img_s.ravel())
simg.file_format = "PNG"
simg.pack()

mat = bpy.data.materials.new("M_Sheet")
nt = mat.node_tree
bsdf = next(nd for nd in nt.nodes if nd.type == "BSDF_PRINCIPLED")
vc = nt.nodes.new("ShaderNodeVertexColor")
vc.layer_name = "Col"
stex = nt.nodes.new("ShaderNodeTexImage")
stex.image = simg
mul = nt.nodes.new("ShaderNodeMix")
mul.data_type = "RGBA"
mul.blend_type = "MULTIPLY"
mul.inputs["Factor"].default_value = 1.0
nt.links.new(vc.outputs["Color"], mul.inputs[6])
nt.links.new(stex.outputs["Color"], mul.inputs[7])
nt.links.new(mul.outputs[2], bsdf.inputs["Base Color"])
bsdf.inputs["Roughness"].default_value = 0.95
bsdf.inputs["Sheen Weight"].default_value = 0.3
mat.use_backface_culling = False
me.materials.append(mat)

# ------------------------------------------------------------------ blood decal (alpha PNG)
R = 512
yy, xx = np.mgrid[0:R, 0:R] / R * 2 - 1
field = np.exp(-((xx * 1.05) ** 2 + (yy * 1.25) ** 2) * 3.2)
for _ in range(9):  # lobes
    cx, cy, r = np.random.uniform(-0.45, 0.45), np.random.uniform(-0.35, 0.35), np.random.uniform(0.12, 0.3)
    field += 0.55 * np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (r * r))
ang = np.arctan2(yy, xx)
field *= 1 + 0.04 * np.sin(ang * 3 + 0.7) + 0.03 * np.sin(ang * 11 + 1)
for _ in range(14):  # spatter drops
    cx, cy, r = np.random.uniform(-0.95, 0.95), np.random.uniform(-0.95, 0.95), np.random.uniform(0.012, 0.035)
    field += 1.2 * np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (r * r))
alpha = np.clip((field - 0.62) / 0.06, 0, 1)
dark = np.clip((field - 0.62) / 0.9, 0, 1)
img_rgb = np.stack([0.16 - 0.1 * dark, 0.025 - 0.015 * dark, 0.02 - 0.012 * dark], axis=-1)
img_rgb = np.clip(img_rgb, 0, 1)
pix = np.concatenate([img_rgb, alpha[..., None]], axis=-1).astype(np.float32)
img = bpy.data.images.new("T_BloodPool", R, R, alpha=True)
img.pixels.foreach_set(pix[::-1].ravel())  # Blender stores rows bottom-up
img.file_format = "PNG"
img.pack()

pool = link(bpy.data.objects.new("blood_pool", bpy.data.meshes.new("blood_pool")))
bm = bmesh.new()
bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
bmesh.ops.scale(bm, vec=(1.0, 0.9, 1), verts=bm.verts)  # 1.0 x 0.9 m
uv = bm.loops.layers.uv.new("UVMap")
for f in bm.faces:
    for l in f.loops:
        l[uv].uv = (l.vert.co.x / 1.0 + 0.5, l.vert.co.y / 0.9 + 0.5)
bm.to_mesh(pool.data)
bm.free()
pool.location = (0.98, 0.0, 0.0025)
bmat = bpy.data.materials.new("M_BloodPool")
bnt = bmat.node_tree
bb = next(nd for nd in bnt.nodes if nd.type == "BSDF_PRINCIPLED")
tex = bnt.nodes.new("ShaderNodeTexImage")
tex.image = img
bnt.links.new(tex.outputs["Color"], bb.inputs["Base Color"])
bnt.links.new(tex.outputs["Alpha"], bb.inputs["Alpha"])
bb.inputs["Roughness"].default_value = 0.3
bmat.surface_render_method = "BLENDED"
pool.data.materials.append(bmat)

# ------------------------------------------------------------------ game wiring objects
def box(name, x0, x1, y0, y1, z0, z1):
    ob = link(bpy.data.objects.new(name, bpy.data.meshes.new(name)))
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(x1 - x0, y1 - y0, z1 - z0), verts=bm.verts)
    bmesh.ops.translate(bm, vec=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), verts=bm.verts)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


box("COL_body", -0.92, 0.98, -0.36, 0.36, 0, 0.3)
box("INSPECT_body", -1.0, 1.0, -0.45, 0.45, 0, 0.45)
cam = link(bpy.data.objects.new("CAM_body", None))
cam.location = (0.78, 0.0, 0.15)

# ------------------------------------------------------------------ export (body form + floor stay out)
for ob in (body, floor):
    bpy.data.objects.remove(ob, do_unlink=True)
kw = dict(filepath=OUT, export_format="GLB", export_yup=True, export_apply=True, export_extras=False)
try:
    bpy.ops.export_scene.gltf(**kw, export_vertex_color="ACTIVE")
except TypeError:
    bpy.ops.export_scene.gltf(**kw)

tris = sum(len(p.vertices) - 2 for p in sheet.data.polygons)
print("@@JSON@@", {"out": OUT, "sheet_tris": tris, "sheet_dims": tuple(round(v, 3) for v in sheet.dimensions)})
