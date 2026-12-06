# Bilen: "Tesla 2018 Model 3" av Ameer Studio (Sketchfab, CC BY 4.0), se sketchfab/CREDITS.txt.
# Inredningen tas bort, rutorna blir mörkt tonade, lacken ljusgrå, modellen förenklas
# till ungefär 18 000 trianglar och skuggningen bakas in. Fronten mot -y, 4,3 m lång.
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
import bpy, math
from ftw import *
reset(ao_distance=0.35)
bpy.ops.import_scene.gltf(filepath=os.path.join(os.path.dirname(__file__), 'sketchfab', 'tesla-rensad.glb'))  # se sketchfab/rensa.py
INSIDE = ('steer', 'seat', 'carpet', 'lcd', 'button', 'belt', 'mirror_inside', 'suspensi', 'chassis', 'leather', 'putih', 'plastic', 'dvor')
def mats(o): return [m.name.lower() for m in o.data.materials if m]
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
gone = 0
for o in meshes:
    ms = mats(o)
    if ms and all(any(k in m for k in INSIDE) for m in ms):
        bpy.data.objects.remove(o); gone += 1
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
print('BORT', gone, 'KVAR', len(meshes))
total = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
for o in meshes:
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > 400:
        md = o.modifiers.new('d', 'DECIMATE'); md.ratio = max(0.03, 22000 / total)
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='d')
print('FÖRENKLAT', total, '->', sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes))
# materialen: lack, glas och svarta delar får egna färger, resten behåller sina
def setcol(m, hx, rough=0.5):
    if not m.use_nodes: m.use_nodes = True
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not b: return
    for l in list(b.inputs['Base Color'].links): m.node_tree.links.remove(l)
    b.inputs['Base Color'].default_value = (*[c ** 2.2 for c in hexc(hx)], 1)
for m in bpy.data.materials:
    n = m.name.lower()
    if n.startswith('primary') or n.startswith('door'): setcol(m, '#d6dce3')
    elif 'glass' in n or 'black_lights' in n: setcol(m, '#1d2530')
    elif 'wheels' in n or 'hub' in n: pass
# allt till ett objekt
bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.join()
car = bpy.context.object
for o in [o for o in bpy.context.scene.objects if o.type == 'EMPTY']: bpy.data.objects.remove(o)
tris = sum(len(p.vertices) - 2 for p in car.data.polygons)
# riktningen: längsta axeln ska vara y
xs = [v.co for v in car.data.vertices]
lo = [min(v[i] for v in xs) for i in range(3)]; hi = [max(v[i] for v in xs) for i in range(3)]
dims = [h - l for l, h in zip(lo, hi)]
print('TRI', tris, 'MÅTT', [round(d, 2) for d in dims])
if dims[0] > dims[1]:
    car.rotation_euler = (0, 0, math.pi / 2); bpy.ops.object.transform_apply(rotation=True)
    xs = [v.co for v in car.data.vertices]
    lo = [min(v[i] for v in xs) for i in range(3)]; hi = [max(v[i] for v in xs) for i in range(3)]
k = 4.3 / (hi[1] - lo[1])
for v in car.data.vertices:
    v.co.x = (v.co.x - (lo[0] + hi[0]) / 2) * k; v.co.y = (v.co.y - (lo[1] + hi[1]) / 2) * k; v.co.z = (v.co.z - lo[2]) * k
# fronten: strålkastarnas material ska ligga mot -y
fl = [p.center.y for p in car.data.polygons if p.material_index < len(car.data.materials) and car.data.materials[p.material_index] and 'front_light' in car.data.materials[p.material_index].name.lower()]
if fl and sum(fl) / len(fl) > 0:
    for v in car.data.vertices: v.co.x, v.co.y = -v.co.x, -v.co.y
print('FRONT', 'ok' if fl else 'okänd', round(sum(fl) / len(fl), 2) if fl else '')
# ---- hjulen: lägen och storlek, sedan bort ur formen (egna däck och fälgar läggs till) ----
import bmesh
from mathutils.bvhtree import BVHTree
wheelmat = {i for i, m in enumerate(car.data.materials) if m and (m.name.lower().startswith('wheels') or m.name.lower().startswith('hub'))}
bm = bmesh.new(); bm.from_mesh(car.data)
wf = [f for f in bm.faces if f.material_index in wheelmat]
groups = {}
for f in wf:
    c = f.calc_center_median(); key = (c.x > 0, c.y > 0)
    groups.setdefault(key, []).extend(v.co.copy() for v in f.verts)
WHEELS = []
for key, vs in groups.items():
    lo_ = [min(v[i] for v in vs) for i in range(3)]; hi_ = [max(v[i] for v in vs) for i in range(3)]
    WHEELS.append(((lo_[0] + hi_[0]) / 2, (lo_[1] + hi_[1]) / 2, (hi_[2] - lo_[2]) / 2, hi_[0] - lo_[0]))
print('HJUL', [tuple(round(x, 2) for x in w) for w in WHEELS])
bmesh.ops.delete(bm, geom=wf, context='FACES')
bm.to_mesh(car.data); bm.free()
# ---- en fylld kropp: ytan räknas om i ett rutnät och får originalets färger ----
src = car
solid = src.copy(); solid.data = src.data.copy(); bpy.context.collection.objects.link(solid)
md = solid.modifiers.new('r', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = 0.022; md.adaptivity = 0
bpy.context.view_layer.objects.active = solid; bpy.ops.object.modifier_apply(modifier='r')
md = solid.modifiers.new('s', 'SMOOTH'); md.iterations = 3; md.factor = 0.5
bpy.ops.object.modifier_apply(modifier='s')
n0 = len(solid.data.polygons)
md = solid.modifiers.new('d', 'DECIMATE'); md.ratio = min(1.0, 16000 / max(1, n0 * 2))
bpy.ops.object.modifier_apply(modifier='d')
print('FYLLD', n0, '->', sum(len(p.vertices) - 2 for p in solid.data.polygons), 'tri')
bm = bmesh.new(); bm.from_mesh(src.data); tree = BVHTree.FromBMesh(bm)
srcmat = [f.material_index for f in bm.faces]
for p in solid.data.polygons:
    hit = tree.find_nearest(p.center)
    if hit[2] is not None: p.material_index = srcmat[hit[2]]
bm.free()
# lampornas lägen (mitten av varje lampas ytor) till koden, i three.js-koordinater (x, z, -y)
import json
lamps = {'fram': ('front_light',), 'bak': ('rear_light', 'breaklight', 'tembus_red')}
pts = {}
for kind, keys in lamps.items():
    for side in (-1, 1):
        cs = [p.center for p in src.data.polygons if p.material_index < len(src.data.materials) and src.data.materials[p.material_index]
              and any(k in src.data.materials[p.material_index].name.lower() for k in keys) and p.center.x * side > 0.2]
        cs = [c for c in cs if (c.y < -1.4 if kind == 'fram' else c.y > 1.4)]
        cs = sorted(cs, key=lambda c: abs(c.y), reverse=True)[:max(1, len(cs) // 3)]  # den yttersta tredjedelen
        if cs:
            c = [sum(v[i] for v in cs) / len(cs) for i in range(3)]
            pts.setdefault(kind, []).append([round(c[0], 3), round(c[2], 3), round(-c[1], 3)])
print('LAMPOR', pts)
json.dump({'pts': pts}, open(os.path.join(OUT, 'bil.json'), 'w'))
bpy.data.objects.remove(src)
car = solid
# ---- däck med fälgar ----
colors(dict(tyre='#16181c', rim='#b4bbc4', hub='#2f343b', spoke='#9aa2ac'))
for x, y, r, wdt in WHEELS:
    s_ = 1 if x > 0 else -1; wdt = max(0.18, min(0.26, wdt))
    cyl(r * 0.98, wdt, (x, y, r * 0.98), Y90, 'tyre', 36, 0.05, 2)
    cyl(r * 0.68, 0.03, (x + s_ * wdt / 2, y, r * 0.98), Y90, 'rim', 32, 0.01)
    cyl(r * 0.16, 0.03, (x + s_ * (wdt / 2 + 0.012), y, r * 0.98), Y90, 'hub', 16)
    for k in range(5):
        a = k * 2 * math.pi / 5
        cube((0.025, 0.06, r * 0.5), (x + s_ * (wdt / 2 + 0.01), y + math.sin(a) * r * 0.36, r * 0.98 + math.cos(a) * r * 0.36), 'spoke', 0, 1, rot=(a, 0, 0))
xs = [v.co for v in car.data.vertices]
print('SLUTMÅTT', [round(max(v[i] for v in xs) - min(v[i] for v in xs), 2) for i in range(3)])
parts.insert(0, car)
occluder_ground()
bake_export('bil', res=1024, ao_floor=0.45, smooth=40, uv_angle=85)
