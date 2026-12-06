# Solstol: ram i aluminium, trä under och tjock dyna med uppfälld rygg.
# 0,66 x 1,95 m. Fotänden mot -y (blir +z i koden), ryggen mot +y.
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
import bpy, math
from ftw import *
reset(ao_distance=0.25)
colors(dict(alu='#c4c9cf', teak='#a7774f', teak2='#97693f', cushion='#eef0ea', piping='#d9dbd5', wheel='#3a3f46'))
# ram: två sidobalkar och ben
for x in (-0.3, 0.3):
    cube((0.04, 1.9, 0.05), (x, 0, 0.3), 'alu', 0.012, 2)
    for y in (-0.85, 0.55):
        cube((0.04, 0.04, 0.3), (x, y, 0.15), 'alu', 0.01, 2)
    cyl(0.06, 0.03, (x, 0.88, 0.07), Y90, 'wheel', 16, 0.008)
# träribbor
for k in range(12):
    y = -0.9 + k * 0.1
    cube((0.6, 0.075, 0.025), (0, y, 0.335), 'teak' if k % 2 else 'teak2', 0.005, 1)
# dyna: sittdel och rygg som lutar
cube((0.58, 1.15, 0.09), (0, -0.33, 0.395), 'cushion', 0.04, 3)
cube((0.58, 0.66, 0.08), (0, 0.6, 0.55), 'cushion', 0.04, 3, rot=(-0.62, 0, 0))
cube((0.6, 0.025, 0.04), (0, 0.27, 0.4), 'piping', 0.01, 1)
# ryggstöd under dynan
cube((0.56, 0.6, 0.025), (0, 0.6, 0.48), 'teak2', 0.005, 1, rot=(-0.62, 0, 0))
occluder_ground()
bake_export('solstol', res=256, ao_floor=0.45)
