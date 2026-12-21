"""
KREVLIS — GRAVEHILL police station, briefing-room chair (stacking chair: steel tube legs, upholstered seat and back).

Run (writes the .blend next to this file and the GLB into public/assets/models/):
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -P art/blender/props/chair_briefing.py

Game axes: metres, Y up. The chair stands on the floor at its origin (feet at y 0), the sitter faces +Z (glTF),
which is Blender -Y; the back is on the Blender +Y side. Seat top 0.47 (the game's seated figures use that height).
Budget: under 1,500 triangles. Textures: 512 px (the seat and back fabric: base colour + normal), 1 m ~ 512 px.
"""
import bpy
import bmesh
import math
import os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT_GLB = os.path.join(ROOT, 'public', 'assets', 'models', 'chair_briefing.glb')
OUT_BLEND = os.path.join(HERE, 'chair_briefing.blend')

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'

# ---------------------------------------------------------------- materials (PBR)
def fabric_images(size=512, seed=7):
    """A dark charcoal woven fabric: base colour with slight mottling, and a normal map of a fine weave."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    weave = 0.5 + 0.25 * np.sin(x * 2 * np.pi / 4) * np.sign(np.sin(y * 2 * np.pi / 8)) + 0.25 * np.sin(y * 2 * np.pi / 4) * np.sign(np.sin(x * 2 * np.pi / 8))
    noise = rng.normal(0, 1, (size // 16, size // 16)).astype(np.float32)
    noise = np.kron(noise, np.ones((16, 16), np.float32))
    noise = (np.roll(noise, 8, 0) + noise + np.roll(noise, 8, 1)) / 3
    base = 0.085 + 0.012 * weave + 0.008 * noise
    col = np.stack([base * 0.98, base, base * 1.06, np.ones_like(base)], -1)
    h = weave * 0.6 + 0.4 * rng.random((size, size), dtype=np.float32)
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.6
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.6
    n = np.stack([-dx, -dy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    nrm = np.concatenate([n * 0.5 + 0.5, np.ones((size, size, 1), np.float32)], -1)
    out = []
    for name, arr, data in (('chair_fabric_col', col, False), ('chair_fabric_nrm', nrm, True)):
        img = bpy.data.images.new(name, size, size, alpha=False)
        img.pixels.foreach_set(arr.astype(np.float32).ravel())
        if data:
            img.colorspace_settings.is_data = True
        img.pack()
        out.append(img)
    return out


def pbr(name, color, rough, metal, base_img=None, nrm_img=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if base_img:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = base_img
        nt.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
    if nrm_img:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = nrm_img
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = 0.6
        nt.links.new(t.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    return m


col_img, nrm_img = fabric_images()
M_FABRIC = pbr('chair_fabric', (0.09, 0.09, 0.1), 0.9, 0.0, col_img, nrm_img)
M_STEEL = pbr('chair_steel', (0.32, 0.33, 0.34), 0.38, 1.0)
M_SHELL = pbr('chair_shell', (0.05, 0.05, 0.055), 0.55, 0.0)  # the black plastic under the seat and behind the back
M_RUBBER = pbr('chair_rubber', (0.03, 0.03, 0.03), 0.9, 0.0)

# ---------------------------------------------------------------- helpers (Blender coords: Z up, back toward +Y)
def tube(name, a, b, r=0.011, seg=10, mat=M_STEEL):
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    L = float(np.linalg.norm(d))
    bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=L, location=tuple((a + b) / 2))
    o = bpy.context.object
    o.name = name
    z = np.array([0, 0, 1.0])
    axis = np.cross(z, d / L)
    ang = math.acos(max(-1, min(1, float(np.dot(z, d / L)))))
    if np.linalg.norm(axis) > 1e-6:
        o.rotation_mode = 'AXIS_ANGLE'
        o.rotation_axis_angle = (ang, *(axis / np.linalg.norm(axis)))
    o.data.materials.append(mat)
    return o


def cushion(name, w, d, t, loc, tilt=0.0, bevel=0.012, fabric='top'):
    """A rounded pad: w across (X), d deep (Y), t thick (Z), tilted about X."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = (w, d, t)
    o.rotation_euler = (tilt, 0, 0)
    bpy.ops.object.transform_apply(scale=True)
    mod = o.modifiers.new('bevel', 'BEVEL')
    mod.width = bevel
    mod.segments = 2
    mod.limit_method = 'NONE'
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier='bevel')
    o.data.materials.append(M_FABRIC)
    o.data.materials.append(M_SHELL)
    # the fabric on top (seat) or in front (back); the shell elsewhere
    bm = bmesh.new()
    bm.from_mesh(o.data)
    for f in bm.faces:
        n = f.normal
        f.material_index = 0 if (n.z > 0.5 if fabric == 'top' else n.y < -0.5) else 1
    bm.to_mesh(o.data)
    bm.free()
    # UVs: a box projection at 1 m = 1 UV unit, so the 512 px weave keeps one density (1 m ~ 512 px)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.cube_project(cube_size=1.0, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    return o


# ---------------------------------------------------------------- the chair
SEAT_TOP = 0.47
SW, SD, ST = 0.46, 0.44, 0.05  # seat width, depth, thickness
parts = []
seat = cushion('seat', SW, SD, ST, (0, 0, SEAT_TOP - ST / 2))
parts.append(seat)

# legs: front pair straight down with a slight splay; back pair go on up as the back's uprights
fx, bx = 0.2, 0.2
fy, by = -0.19, 0.19  # front (-Y), back (+Y)
y_under = SEAT_TOP - ST
for sx in (-1, 1):
    parts.append(tube(f'leg_front_{sx}', (sx * (fx + 0.015), fy - 0.02, 0.012), (sx * fx, fy, y_under)))
    # back leg: floor -> seat -> up to the top of the back, leaning back a little
    parts.append(tube(f'leg_back_{sx}', (sx * (bx + 0.015), by + 0.05, 0.012), (sx * bx, by, y_under)))
    parts.append(tube(f'upright_{sx}', (sx * bx, by, y_under), (sx * bx, by + 0.06, 0.86)))
    # side rail under the seat, front leg to back leg
    parts.append(tube(f'rail_{sx}', (sx * fx, fy, y_under - 0.005), (sx * bx, by, y_under - 0.005)))
    # rubber feet
    for (yy, xx) in ((fy - 0.02, fx + 0.015), (by + 0.05, bx + 0.015)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.014, depth=0.012, location=(sx * xx, yy, 0.006))
        f = bpy.context.object
        f.name = 'foot'
        f.data.materials.append(M_RUBBER)
        parts.append(f)
# a cross rail between the back legs
parts.append(tube('rail_back', (-bx, by, y_under - 0.005), (bx, by, y_under - 0.005)))
# the back pad between the uprights, leaning back like them
back = cushion('back', 0.42, 0.035, 0.26, (0, by + 0.045, 0.73), tilt=math.radians(-6), fabric='front')
parts.append(back)

# ---------------------------------------------------------------- one mesh, origin on the floor
for o in bpy.context.scene.objects:
    o.select_set(o in parts)
bpy.context.view_layer.objects.active = seat
bpy.ops.object.convert(target='MESH')
bpy.ops.object.join()
chair = bpy.context.object
chair.name = 'CHAIR_BRIEFING'
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
bpy.context.scene.cursor.location = (0, 0, 0)
bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
bm = bmesh.new()
bm.from_mesh(chair.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bmesh.ops.triangulate(bm, faces=bm.faces)
tris = len(bm.faces)
minz = min(v.co.z for v in bm.verts)
bm.free()
print(f'[chair] triangles {tris}, lowest point z {minz:.4f}, size {tuple(round(v, 3) for v in chair.dimensions)}')

bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', export_yup=True, export_apply=True)
print('[chair] wrote', OUT_GLB)
