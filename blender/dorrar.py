# Entrédörr (klassisk med fyllningar och modern med glasspringa) och garageport.
# Dörrbladen är neutralt ljusa; koden färgar dem efter husets stil. Framsidan mot -y,
# origo nere i mitten.
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
import bpy, math
from ftw import *
# klassisk dörr: ram, två fyllningar, litet fönster upptill, handtag
reset(ao_distance=0.1)
colors(dict(leaf='#efefef', panel='#f6f6f6', glass='#3a4552', metal='#c9b68a'))
cube((1.0, 0.05, 2.1), (0, 0, 1.05), 'leaf', 0.01, 2)
for z0, z1 in ((0.2, 0.85), (1.0, 1.5)):
    cube((0.62, 0.02, z1 - z0), (0, -0.03, (z0 + z1) / 2), 'panel', 0.02, 3)
cube((0.42, 0.02, 0.34), (0, -0.026, 1.79), 'glass', 0.01, 1)
cyl(0.022, 0.06, (0.36, -0.05, 1.02), X90, 'metal', 16, 0.004)
cube((0.14, 0.02, 0.025), (0.31, -0.08, 1.02), 'metal', 0.008, 1)
bake_export('dorr', res=256, ao_floor=0.5)
# modern dörr: slät med lodrät glasspringa och långt stånghandtag
reset(ao_distance=0.1)
colors(dict(leaf='#efefef', glass='#3a4552', steel='#cfd5dc'))
cube((1.0, 0.05, 2.1), (0, 0, 1.05), 'leaf', 0.006, 2)
cube((0.12, 0.02, 1.5), (0.3, -0.022, 1.1), 'glass', 0.008, 1)
cube((0.03, 0.03, 0.9), (-0.32, -0.07, 1.05), 'steel', 0.012, 2)
for z in (0.7, 1.4):
    cube((0.02, 0.05, 0.02), (-0.32, -0.04, z), 'steel', 0.005, 1)
bake_export('dorr_mod', res=256, ao_floor=0.5)
# garageport: fyra sektioner med spår, fönsterrad upptill och handtag
reset(ao_distance=0.15)
colors(dict(door='#efefef', groove='#d6d6d6', glass='#3a4552', handle='#3a3f46', frame='#e2e2e2'))
H = 2.05 / 4
for i in range(4):
    cube((3.5, 0.06, H - 0.02), (0, 0, i * H + H / 2), 'door', 0.012, 2)
    for k in range(1, 3):
        cube((3.4, 0.01, 0.012), (0, -0.032, i * H + k * H / 3), 'groove', 0.002, 1)
for k in range(5):
    cube((0.46, 0.012, 0.26), (-1.4 + k * 0.7, -0.033, 3 * H + H / 2), 'glass', 0.02, 2)
cube((0.4, 0.04, 0.05), (0, -0.05, 0.3), 'handle', 0.015, 2)
bake_export('garageport', res=512, ao_floor=0.5)
