# Hembatteri, växelriktare och elmätare på husväggen, med kabelkanaler.
# Baksidan mot väggen i y = 0, framsidan mot -y. Statusljusen ritas i koden:
# batteriets list i x = -0.13, y 0.55-0.95; växelriktarens display i x = 0.45, y 1.25.
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
import bpy, math
from ftw import *
reset(ao_distance=0.2)
colors(dict(bat='#eef0f2', inv='#d9dde2', meter='#c3c8cf', dark='#20252c', duct='#cfd3d8', fin='#b9bec6', glassm='#2d3a44', seam='#c9cdd3'))
# batteriet
cube((0.62, 0.16, 1.05), (-0.35, -0.08, 0.3 + 0.525), 'bat', 0.045, 4)
cube((0.6, 0.006, 0.01), (-0.35, -0.162, 0.62), 'seam', 0.002, 1)
cube((0.03, 0.008, 0.42), (-0.13, -0.163, 0.75), 'dark', 0.01, 2)
# växelriktaren med kylflänsar
cube((0.44, 0.17, 0.52), (0.45, -0.085, 0.85 + 0.26), 'inv', 0.035, 3)
cube((0.14, 0.006, 0.07), (0.45, -0.172, 1.25), 'dark', 0.008, 2)
for i in range(6):
    cube((0.012, 0.13, 0.4), (0.45 + 0.235, -0.085, 0.86 + 0.26), 'fin', 0.003, 1) if i == 0 else None
for i in range(5):
    cube((0.4, 0.008, 0.012), (0.45, -0.172, 0.92 + i * 0.05), 'fin', 0.002, 1)
# elmätaren med fönster
cube((0.24, 0.11, 0.32), (0.45, -0.055, 0.3 + 0.16), 'meter', 0.02, 2)
cube((0.14, 0.006, 0.1), (0.45, -0.112, 0.52), 'glassm', 0.01, 2)
# kabelkanaler: från batteriet till växelriktaren och ner i marken
cube((0.36, 0.05, 0.05), (0.05, -0.025, 1.0), 'duct', 0.012, 2)
cube((0.05, 0.05, 0.25), (0.45, -0.025, 0.72), 'duct', 0.012, 2)
cube((0.05, 0.05, 0.3), (0.45, -0.025, 0.15), 'duct', 0.012, 2)
cube((0.05, 0.05, 0.3), (-0.35, -0.025, 0.15), 'duct', 0.012, 2)
occluder_ground()
bpy.ops.mesh.primitive_plane_add(size=4, location=(0, 0.002, 1), rotation=X90)
bake_export('teknik', res=512, ao_floor=0.42)
