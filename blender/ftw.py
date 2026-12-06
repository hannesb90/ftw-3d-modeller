# Gemensamt för FTW:s Blender-modeller: material, enkla former, bakning av färg
# och skuggning (AO) till en textur, och export till glb.
# Koordinater: x åt sidan, -y är framsidan (blir +z i three.js), z uppåt, mått i meter.
import bpy, bmesh, math, os, sys
import numpy as np

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else '.'
X90 = (math.pi / 2, 0, 0)
Y90 = (0, math.pi / 2, 0)
parts = []
M = {}

def reset(ao_distance=0.25, samples=48):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = ao_distance
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples
    parts.clear(); M.clear()

def hexc(h): return tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))

def material(name, hx):
    if name in M: return M[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*[c ** 2.2 for c in hexc(hx)], 1)
    M[name] = m
    return m

def colors(d):
    for k, v in d.items(): material(k, v)

def _finish(o, mat, bevel, seg, add=True):
    if bevel:
        md = o.modifiers.new('b', 'BEVEL'); md.width = bevel; md.segments = seg; md.limit_method = 'ANGLE'
    if mat: o.data.materials.append(M[mat])
    if add: parts.append(o)
    return o

def cube(size, loc, mat, bevel=0.0, seg=3, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object; o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return _finish(o, mat, bevel, seg)

def cyl(r, depth, loc, rot, mat, verts=40, bevel=0.0, seg=2):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    return _finish(bpy.context.object, mat, bevel, seg)

def torus(R, r, loc, rot, mat, seg=48, minor=10, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=seg, minor_segments=minor, location=loc, rotation=rot)
    o = bpy.context.object; o.scale = scale; bpy.ops.object.transform_apply(scale=True)
    return _finish(o, mat, 0, 0)

def tube(points, r, mat, res=8):
    cu = bpy.data.curves.new('c', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 3; cu.use_fill_caps = True
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(points) - 1)
    for bp, p in zip(sp.bezier_points, points):
        bp.co = p; bp.handle_left_type = bp.handle_right_type = 'AUTO'
    sp.resolution_u = res
    o = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.convert(target='MESH'); o.select_set(False)
    o.data.materials.append(M[mat]); parts.append(o)
    return o

def cut(obj, cutter):
    # tar bort cutter ur obj; ytorna som blir kvar efter snittet får cutterns material
    md = obj.modifiers.new('cut', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = cutter; md.solver = 'EXACT'
    md.material_mode = 'TRANSFER'
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier='cut')
    if cutter in parts: parts.remove(cutter)
    bpy.data.objects.remove(cutter)

def apply_mods(o):
    bpy.context.view_layer.objects.active = o
    for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)

def occluder_ground(size=12):
    bpy.ops.mesh.primitive_plane_add(size=size, location=(0, 0, 0))
    return bpy.context.object

def bake_export(name, res=512, ao_floor=0.42, smooth=35, rough=None, recolor=None, uv_angle=66, min_island=0.0):
    for o in parts: apply_mods(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    unit = bpy.context.object; unit.name = name
    if min_island > 0:
        # tar bort lösa småbitar (spökgeometri efter booleans och fasningar)
        import bmesh
        bm = bmesh.new(); bm.from_mesh(unit.data); seen = set(); kill = []
        for v0 in bm.verts:
            if v0.index in seen: continue
            comp = [v0]; seen.add(v0.index); i = 0
            while i < len(comp):
                for e in comp[i].link_edges:
                    w = e.other_vert(comp[i])
                    if w.index not in seen: seen.add(w.index); comp.append(w)
                i += 1
            xs = [v.co for v in comp]
            d = max(max(c[k] for c in xs) - min(c[k] for c in xs) for k in range(3))
            if d < min_island: kill += comp
        if kill: print('SMABITAR', name, len(kill))
        bmesh.ops.delete(bm, geom=kill, context='VERTS'); bm.to_mesh(unit.data); bm.free()
    bpy.ops.object.shade_smooth()
    bpy.ops.object.shade_auto_smooth(angle=math.radians(smooth))
    bpy.ops.object.select_all(action='DESELECT'); unit.select_set(True); bpy.context.view_layer.objects.active = unit
    # en egen uv-karta för bakningen; den ursprungliga lämnas åt materialens texturer
    if unit.data.uv_layers:
        for l in unit.data.uv_layers: l.active_render = True; break
    bake_uv = unit.data.uv_layers.new(name='bake'); unit.data.uv_layers.active = bake_uv
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(uv_angle), island_margin=0.015)
    bpy.ops.object.mode_set(mode='OBJECT')
    sc = bpy.context.scene
    def bake(kind):
        img = bpy.data.images.new(kind, res, res, alpha=False)
        for m in unit.data.materials:
            m.use_nodes = True
            nt = m.node_tree
            n = nt.nodes.get('bake') or nt.nodes.new('ShaderNodeTexImage'); n.name = 'bake'; n.image = img
            nt.nodes.active = n
        if kind == 'DIFFUSE':
            sc.render.bake.use_pass_direct = False; sc.render.bake.use_pass_indirect = False; sc.render.bake.use_pass_color = True
        sc.render.bake.margin = 4
        bpy.ops.object.bake(type=kind)
        return np.array(img.pixels[:]).reshape(res, res, 4)
    alb = bake('DIFFUSE'); ao = bake('AO')
    if recolor: alb = recolor(alb)
    out = alb.copy(); out[..., :3] = alb[..., :3] * (ao_floor + (1 - ao_floor) * ao[..., :1])
    final = bpy.data.images.new(name + '_tex', res, res, alpha=False)
    final.pixels = out.ravel().tolist()
    final.filepath_raw = os.path.join(OUT, name + '.png'); final.file_format = 'PNG'; final.save()
    fm = bpy.data.materials.new(name); fm.use_nodes = True
    tn = fm.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = final
    fm.node_tree.links.new(tn.outputs['Color'], fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    for l in [l for l in unit.data.uv_layers if l.name != 'bake']: unit.data.uv_layers.remove(l)
    unit.data.materials.clear(); unit.data.materials.append(fm)
    for p in unit.data.polygons: p.material_index = 0
    bpy.ops.object.select_all(action='DESELECT'); unit.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), use_selection=True, export_format='GLB', export_image_format='NONE', export_materials='EXPORT', export_normals=True, export_apply=True)
    print('KLAR', name, len(unit.data.vertices), 'hörn')

def import_glb(path, height=None, width=None):
    # läser in en färdig modell, slår ihop den och ställer den på marken med mitten i origo
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    objs = [o for o in bpy.context.scene.objects if o not in before and o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.object
    for e in [e for e in bpy.context.scene.objects if e not in before and e.type == 'EMPTY']: bpy.data.objects.remove(e)
    vs = [v.co for v in o.data.vertices]
    lo = [min(v[i] for v in vs) for i in range(3)]; hi = [max(v[i] for v in vs) for i in range(3)]
    k = height / (hi[2] - lo[2]) if height else (width / (hi[0] - lo[0]) if width else 1.0)
    for v in o.data.vertices:
        v.co.x = (v.co.x - (lo[0] + hi[0]) / 2) * k; v.co.y = (v.co.y - (lo[1] + hi[1]) / 2) * k; v.co.z = (v.co.z - lo[2]) * k
    # importerade glTF-material bakas svarta: bygg om dem som enkla färgmaterial
    for i, m in enumerate(list(o.data.materials)):
        col = tuple(m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value)
        nm = bpy.data.materials.new('n_' + m.name); nm.use_nodes = True
        nm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = col
        nm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.8
        o.data.materials[i] = nm
    parts.append(o)
    return o
