# Laddstolpe med laddbox: smal stolpe, rundad box med mörk front och statusring,
# kabelhållare på sidan. Framsidan mot -y. Statusljuset och sladden ritas i koden.
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
import bpy, math
from ftw import *
reset(ao_distance=0.2)
colors(dict(post='#2b313c', unit='#e8ecf1', front='#1d222a', ring='#cfd6de', holder='#3a404a', plug='#2a2f37', base='#5d636c', logo='#9aa3ad'))
cube((0.26, 0.22, 0.03), (0, 0, 0.015), 'base', 0.01, 2)
cube((0.16, 0.12, 1.25), (0, 0.0, 0.625), 'post', 0.03, 3)
cube((0.28, 0.2, 0.44), (0, -0.03, 1.08), 'unit', 0.06, 4)
cube((0.2, 0.01, 0.3), (0, -0.131, 1.1), 'front', 0.03, 3)
torus(0.055, 0.008, (0, -0.138, 1.13), X90, 'ring', 40, 8)
cube((0.07, 0.006, 0.012), (0, -0.137, 0.99), 'logo', 0.003, 1)
# kabelhållare och kontakt på höger sida
cube((0.06, 0.09, 0.12), (0.17, -0.02, 0.95), 'holder', 0.02, 2)
cyl(0.028, 0.12, (0.17, -0.02, 0.97), (0, 0, 0), 'plug', 16, 0.008)
occluder_ground()
bake_export('laddbox', res=256, ao_floor=0.45)
