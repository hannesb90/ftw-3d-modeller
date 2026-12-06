# Värmepumpens utedel, 0,92 x 0,34 x 0,66 m. Framsidan mot -Y (blir +Z i glTF).
# Skuggningen (ambient occlusion) bakas in i texturen tillsammans med färgerna.
import bpy, bmesh, math, sys, os
import numpy as np
OUT = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = 0.25
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 48

def material(name, rgb, rough=0.6):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*[c ** 2.2 for c in rgb], 1); b.inputs['Roughness'].default_value = rough
    return m
def hexc(h): return tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))
M = {k: material(k, hexc(v)) for k, v in dict(body='#eceef1', lid='#f4f5f7', dark='#2a2e35', grille='#3a4049', panel='#d9dde3', foot='#343a44', copper='#b8774a', insul='#e9e9e6').items()}

parts = []
def cube(name, size, loc, mat, bevel=0.0, seg=3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object; o.name = name; o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        md = o.modifiers.new('b', 'BEVEL'); md.width = bevel; md.segments = seg; md.limit_method = 'ANGLE'
    o.data.materials.append(M[mat]); parts.append(o); return o
def cyl(name, r, depth, loc, rot, mat, verts=40, bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    o = bpy.context.object; o.name = name
    if bevel:
        md = o.modifiers.new('b', 'BEVEL'); md.width = bevel; md.segments = 2; md.limit_method = 'ANGLE'
    o.data.materials.append(M[mat]); parts.append(o); return o
def torus(name, R, r, loc, rot, mat):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=48, minor_segments=10, location=loc, rotation=rot)
    o = bpy.context.object; o.name = name; o.data.materials.append(M[mat]); parts.append(o); return o

X90 = (math.pi / 2, 0, 0)
body = cube('body', (0.92, 0.34, 0.64), (0, 0, 0.12 + 0.32), 'body', 0.035)
cube('lid', (0.95, 0.37, 0.035), (0, 0, 0.12 + 0.64 + 0.012), 'lid', 0.012)
# fläktöppningen: mörk skål, ring och galler
fx, fz, fy = 0.08, 0.45, -0.17
cyl('bowl', 0.235, 0.03, (fx, fy + 0.008, fz), X90, 'dark', 48)
torus('ring', 0.245, 0.016, (fx, fy - 0.004, fz), X90, 'grille')
for i in range(-4, 5):
    zz = fz + i * 0.05
    half = math.sqrt(max(0.0, 0.235 ** 2 - (i * 0.05) ** 2))
    if half > 0.03: cyl('bar%d' % i, 0.0045, half * 2, (fx, fy - 0.012, zz), (0, math.pi / 2, 0), 'grille', 8)
cyl('hub', 0.045, 0.02, (fx, fy - 0.006, fz), X90, 'grille', 24, 0.004)
# servicepanelen till höger och en liten skylt
cube('panel', (0.2, 0.012, 0.42), (-0.33, fy - 0.004, 0.44), 'panel', 0.004, 2)
cube('badge', (0.07, 0.006, 0.018), (-0.33, fy - 0.012, 0.69), 'dark', 0.002, 1)
# ventilationsspalter på vänster gavel
for i in range(7):
    cube('slat%d' % i, (0.012, 0.26, 0.012), (0.46 + 0.003, 0, 0.22 + i * 0.06), 'grille', 0.003, 1)
# fötter
for sx in (-0.34, 0.34):
    cube('foot', (0.08, 0.32, 0.12), (sx, 0, 0.06), 'foot', 0.012, 2)
# rören in i väggen bakom
for i, zz in enumerate((0.3, 0.38)):
    cyl('pipe%d' % i, 0.022, 0.2, (-0.38, 0.27, zz), X90, 'insul', 16)
    cyl('cu%d' % i, 0.009, 0.05, (-0.38, 0.17, zz), X90, 'copper', 12)

# allt till ett objekt
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active = body
for o in parts:
    bpy.context.view_layer.objects.active = o; 
    for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
unit = bpy.context.object; unit.name = 'varmepump'
bpy.ops.object.shade_auto_smooth(angle=math.radians(35))

# mark och vägg som skuggar men inte exporteras
bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, 0)); ground = bpy.context.object
bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0.34, 1), rotation=X90); wall = bpy.context.object

# UV och bakning
bpy.ops.object.select_all(action='DESELECT'); unit.select_set(True); bpy.context.view_layer.objects.active = unit
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
bpy.ops.object.mode_set(mode='OBJECT')
RES = 512
def bake(kind, img_name):
    img = bpy.data.images.new(img_name, RES, RES, alpha=False)
    for m in unit.data.materials:
        nt = m.node_tree
        n = nt.nodes.get('bake') or nt.nodes.new('ShaderNodeTexImage'); n.name = 'bake'; n.image = img
        nt.nodes.active = n
    if kind == 'DIFFUSE':
        sc.render.bake.use_pass_direct = False; sc.render.bake.use_pass_indirect = False; sc.render.bake.use_pass_color = True
    sc.render.bake.margin = 4
    bpy.ops.object.bake(type=kind)
    return np.array(img.pixels[:]).reshape(RES, RES, 4)
alb = bake('DIFFUSE', 'alb')
ao = bake('AO', 'ao')
out = alb.copy(); out[..., :3] = alb[..., :3] * (0.42 + 0.58 * ao[..., :1])
final = bpy.data.images.new('varmepump_tex', RES, RES, alpha=False)
final.pixels = out.ravel().tolist()
final.filepath_raw = os.path.join(OUT, 'varmepump.png'); final.file_format = 'PNG'; final.save()

# ett enda material med den bakade texturen
fm = bpy.data.materials.new('varmepump'); fm.use_nodes = True
tn = fm.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = final
bs = fm.node_tree.nodes['Principled BSDF']; bs.inputs['Roughness'].default_value = 0.55
fm.node_tree.links.new(tn.outputs['Color'], bs.inputs['Base Color'])
unit.data.materials.clear(); unit.data.materials.append(fm)
for p in unit.data.polygons: p.material_index = 0
bpy.ops.object.select_all(action='DESELECT'); unit.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'varmepump.glb'), use_selection=True, export_format='GLB', export_image_format='NONE', export_materials='EXPORT', export_normals=True, export_apply=True)
print('KLAR', len(unit.data.vertices), 'hörn')
