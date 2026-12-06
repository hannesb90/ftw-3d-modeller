# Bilen: Kenneys "suv-luxury" ur Car Kit 3.1 (CC0, www.kenney.nl), skalad till
# 4,25 m, lacken omfärgad till ljusgrå och skuggningen (AO) inbakad.
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
import bpy, math
import numpy as np
from ftw import *
reset(ao_distance=0.35)
SRC = os.path.join(os.path.dirname(__file__), 'kenney', 'suv-luxury.glb')
bpy.ops.import_scene.gltf(filepath=SRC)
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.join()
car = bpy.context.object
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
# mått: längden längs y, ställ på marken och centrera
xs = [v.co for v in car.data.vertices]
lo = [min(v[i] for v in xs) for i in range(3)]; hi = [max(v[i] for v in xs) for i in range(3)]
k = 4.25 / (hi[1] - lo[1]); kx = 1.98 / (hi[0] - lo[0])  # hjulen är cylindrar runt x, så bara bredden skalas för sig
for v in car.data.vertices:
    v.co.x = (v.co.x - (lo[0] + hi[0]) / 2) * kx
    v.co.y = (v.co.y - (lo[1] + hi[1]) / 2) * k
    v.co.z = (v.co.z - lo[2]) * k
print('MÅTT', round((hi[0] - lo[0]) * kx, 2), round((hi[1] - lo[1]) * k, 2), round((hi[2] - lo[2]) * k, 2))
fr = [v.co for v in car.data.vertices if v.co.y < -4.25 / 2 + 0.12]; bk = [v.co for v in car.data.vertices if v.co.y > 4.25 / 2 - 0.12]
for nm, vv in (('FRONT', fr), ('BAK', bk)):
    print(nm, 'z', round(min(v.z for v in vv), 2), round(max(v.z for v in vv), 2), 'x', round(max(v.x for v in vv), 2))
parts.append(car)
occluder_ground()

# lacken: den kulör som täcker störst yta på bilen byts mot ljusgrå i texturen
img = next(n.image for m in car.data.materials for n in m.node_tree.nodes if n.type == 'TEX_IMAGE')
W, H = img.size; px = np.array(img.pixels[:]).reshape(H, W, 4)
uvl = car.data.uv_layers.active.data; area = {}
for p in car.data.polygons:
    u = sum(uvl[i].uv.x for i in p.loop_indices) / p.loop_total; v = sum(uvl[i].uv.y for i in p.loop_indices) / p.loop_total
    c = tuple(np.round(px[min(H - 1, int(v * H)), min(W - 1, int(u * W)), :3], 2))
    area[c] = area.get(c, 0) + p.area
print('YTOR', [(tuple(float(x) for x in c), round(a, 2)) for c, a in sorted(area.items(), key=lambda t: -t[1])[:8]])
# lacken är gul i några nyanser (en toning i texturen): alla gula pixlar blir ljusgrå med samma toning
r, g, b = px[..., 0], px[..., 1], px[..., 2]
hit = (r > 0.85) & (g > 0.55) & (g < 0.92) & (b < 0.5)
lum = (r + g + b)[hit] / 3; ref = lum.max()
paint = np.array(hexc('#d9dee5'))
px[hit, :3] = np.clip(paint[None, :] * (0.78 + 0.22 * lum / ref)[:, None], 0, 1)
c, a_ = 'gul', 0
img.pixels = px.ravel().tolist(); img.update()
print('LACK', c, round(a_, 2), 'm2', int(hit.sum()), 'pixlar')
bake_export('bil', res=512, ao_floor=0.45, smooth=40)
