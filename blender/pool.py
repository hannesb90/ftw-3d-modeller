# Poolkanten och stenramen, 6,4 x 4,3 m. Vattnet och badankan ritas i koden.
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
import bpy, math
from ftw import *
reset(ao_distance=0.3)
colors(dict(coping='#c3c6c9', edge='#eceae4', tile='#9fd2dd', deep='#3d7f93', steel='#d7dee6'))
# stenramen runt poolen, plattor med fogar
for i in range(8):
    for j in range(5):
        x = -3.2 + 0.4 + i * 0.8; y = -2.15 + 0.43 + j * 0.86
        if abs(x) < 2.75 and abs(y) < 1.65: continue
        cube((0.78, 0.84, 0.07), (x, y, 0.035), 'coping', 0.012, 1)
# den upphöjda kanten med kakel på insidan
rim = cube((5.52, 3.22, 0.27), (0, 0, 0.135), 'edge', 0.0)
inner = cube((5.08, 2.78, 0.6), (0, 0, 0.3), 'tile'); cut(rim, inner)
md = rim.modifiers.new('b', 'BEVEL'); md.width = 0.035; md.segments = 3; md.limit_method = 'ANGLE'
# mörk botten långt ner, syns genom vattnet
cube((5.06, 2.76, 0.02), (0, 0, 0.0), 'deep')
# trappsteg i ena hörnet
for k in range(3):
    cube((0.9, 0.32 - k * 0.0, 0.06), (2.05, 1.2 - k * 0.32, 0.05 + k * 0.05), 'edge', 0.015, 2)
# stegen: två böjda rör över kanten
for x in (-2.2, -1.95):
    tube([(x, -1.33, 0.02), (x, -1.33, 0.48), (x, -1.52, 0.62), (x, -1.7, 0.45), (x, -1.72, 0.07)], 0.022, 'steel', 10)
cube((0.36, 0.08, 0.03), (-2.075, -1.31, 0.12), 'steel', 0.01, 1)
occluder_ground()
bake_export('pool', res=512, ao_floor=0.45)
