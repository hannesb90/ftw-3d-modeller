# Fyrkantigt spabad med grå paneler, nedsänkt i en trall med trappsteg och
# infällda lampor. Vattnet, bubblorna och lampornas sken ritas i koden.
# Lampornas lägen (x, y) finns också i koden: LAMPS nedan.
import sys, os, random; sys.path.insert(0, os.path.dirname(__file__))
import bpy, math
from ftw import *
reset(ao_distance=0.3)
random.seed(4)
colors(dict(d0='#9a7350', d1='#8d6747', d2='#a27a55', skirt='#7f5d40', panel='#5b6168', groove='#474c53', cap='#e3e6e8', basin='#d4e2e6', lamp='#f5ecd4', ring='#2b2f35'))
H, S = 0.36, 3.4            # trallens höjd och sida
TUB, TOP = 2.1, 0.66        # karets sida och överkant
# trallbrädor över hela ytan, med fogar
n = int(S / 0.145)
for i in range(n):
    x = -S / 2 + 0.0725 + i * 0.145
    cube((0.135, S, 0.04), (x, 0, H - 0.02), 'd%d' % random.randint(0, 2), 0.008, 1)
# stomme och sarg av stående brädor runt om
cube((S - 0.04, S - 0.04, H - 0.04), (0, 0, (H - 0.04) / 2), 'skirt')
for side in range(4):
    for k in range(int(S / 0.17)):
        t = -S / 2 + 0.085 + k * 0.17
        a = side * math.pi / 2
        x, y = math.cos(a) * (S / 2 + 0.005) - math.sin(a) * t, math.sin(a) * (S / 2 + 0.005) + math.cos(a) * t
        cube((0.16, 0.02, H - 0.05), (x, y, (H - 0.05) / 2), 'd%d' % random.randint(0, 2), 0, 1, rot=(0, 0, a + math.pi / 2))
# trappsteg framför
cube((1.5, 0.5, H / 2), (0, -S / 2 - 0.25, H / 4), 'skirt')
for k in range(3):
    cube((1.5, 0.155, 0.035), (0, -S / 2 - 0.08 - k * 0.165, H / 2 + 0.0), 'd%d' % k, 0.006, 1)
# karet: grå paneler med spår, ljus kant och invändig skål
tub = cube((TUB, TUB, TOP - H + 0.02), (0, 0.3, H + (TOP - H) / 2 - 0.01), 'panel', 0.02, 2)
for k in range(1, 3):
    z = H + k * (TOP - H) / 3
    for side in range(4):
        a = side * math.pi / 2
        cube((TUB - 0.1, 0.012, 0.012), (math.cos(a) * (TUB / 2 + 0.002), 0.3 + math.sin(a) * (TUB / 2 + 0.002), z), 'groove', rot=(0, 0, a + math.pi / 2))
cap = cube((TUB + 0.08, TUB + 0.08, 0.06), (0, 0.3, TOP + 0.02), 'cap', 0.0)
inner = cube((TUB - 0.3, TUB - 0.3, 0.8), (0, 0.3, TOP), 'basin', 0.0)
cut(cap, inner)
md = cap.modifiers.new('b', 'BEVEL'); md.width = 0.025; md.segments = 3; md.limit_method = 'ANGLE'
cube((TUB - 0.3, TUB - 0.3, 0.02), (0, 0.3, TOP - 0.25), 'basin')
# infällda lampor i trallen
LAMPS = [(-1.45, -1.45), (1.45, -1.45), (-1.45, 1.45), (1.45, 1.45), (-0.55, -1.95), (0.55, -1.95)]
for x, y in LAMPS:
    z = H if abs(y) < S / 2 else H / 2
    cyl(0.045, 0.012, (x, y, z + 0.003), (0, 0, 0), 'ring', 20)
    cyl(0.032, 0.012, (x, y, z + 0.007), (0, 0, 0), 'lamp', 20)
occluder_ground()
bake_export('spa', res=512, ao_floor=0.45)
