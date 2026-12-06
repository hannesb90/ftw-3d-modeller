# Loungegrupp för altanen: hörnsoffa (lång del bak, schäslong till vänster),
# lågt soffbord i trä och en utomhusmatta. Framsidan (mot huset) mot -y.
# Ungefär 2,3 x 1,6 m, origo i mitten.
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
import bpy, math
from ftw import *
reset(ao_distance=0.3)
colors(dict(frame='#3a3f46', seat='#dcdedb', back='#d2d5d2', p1='#4f7f86', p2='#c9b48f', p3='#8b9a8c', teak='#a7774f', teak2='#97693f', leg='#30343b', rug='#8d9297', rug2='#7b8086'))
FH, SH, BH = 0.14, 0.17, 0.4      # ramens, sittdynans och ryggens höjd
# mattan
cube((2.6, 2.0, 0.012), (0, 0.05, 0.006), 'rug', 0.004, 1)
cube((2.3, 1.7, 0.004), (0, 0.05, 0.014), 'rug2', 0.002, 1)
def seat(x0, x1, y0, y1, back_side=None):
    # ram, sittdyna och eventuellt rygg på en sida ('bak' eller 'vänster')
    cx, cy, w, d = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0
    cube((w, d, FH), (cx, cy, FH / 2), 'frame', 0.02, 2)
    cube((w - 0.04, d - 0.04, SH), (cx, cy, FH + SH / 2), 'seat', 0.05, 3)
# lång del bak och schäslong till vänster
seat(-1.15, 1.15, 0.1, 0.9)
seat(-1.15, -0.35, -0.7, 0.1)
# sömmar mellan sittdynorna
for x in (-0.38, 0.38):
    cube((0.012, 0.74, 0.012), (x, 0.5, FH + SH + 0.002), 'back')
cube((0.74, 0.012, 0.012), (-0.75, 0.1, FH + SH + 0.002), 'back')
# ryggar: längs baksidan och vänster sida, med ram bakom
cube((2.3, 0.1, FH + SH + BH), (0, 0.85, (FH + SH + BH) / 2), 'frame', 0.025, 2)
cube((0.1, 1.6, FH + SH + BH), (-1.1, 0.1, (FH + SH + BH) / 2), 'frame', 0.025, 2)
for x in (-0.76, 0.0, 0.76):
    cube((0.74, 0.2, BH), (x, 0.7, FH + SH + BH / 2), 'back', 0.07, 3, rot=(-0.18, 0, 0))
for y in (-0.3, 0.45):
    cube((0.2, 0.72, BH), (-0.95, y, FH + SH + BH / 2), 'back', 0.07, 3, rot=(0, 0.18, 0))
# armstöd till höger
cube((0.12, 0.8, FH + SH + 0.2), (1.12, 0.5, (FH + SH + 0.2) / 2), 'frame', 0.03, 2)
# prydnadskuddar
for (x, y, rz, m) in ((-0.82, 0.55, 0.5, 'p1'), (-0.55, 0.6, 0.15, 'p2'), (0.62, 0.6, -0.1, 'p3'), (-0.9, -0.35, 1.3, 'p2')):
    cube((0.4, 0.13, 0.36), (x, y, FH + SH + 0.2), m, 0.06, 3, rot=(-0.35, 0, rz))
# soffbordet: ribbor av trä på mörka ben
TX, TY, TW, TD, TH = 0.3, -0.25, 1.0, 0.6, 0.34
for k in range(7):
    cube((TW, TD / 7 - 0.012, 0.035), (TX, TY - TD / 2 + TD / 14 + k * TD / 7, TH - 0.0175), 'teak' if k % 2 else 'teak2', 0.006, 1)
cube((TW, TD, 0.03), (TX, TY, TH - 0.05), 'leg', 0.005, 1)
for sx in (-1, 1):
    for sy in (-1, 1):
        cube((0.04, 0.04, TH - 0.05), (TX + sx * (TW / 2 - 0.05), TY + sy * (TD / 2 - 0.05), (TH - 0.05) / 2), 'leg', 0.008, 1)
# lykta och en skål på bordet
cyl(0.08, 0.22, (TX - 0.25, TY + 0.05, TH + 0.11), (0, 0, 0), 'frame', 16, 0.01)
cyl(0.12, 0.05, (TX + 0.22, TY - 0.05, TH + 0.025), (0, 0, 0), 'p2', 24, 0.015)
occluder_ground()
bake_export('lounge', res=512, ao_floor=0.42, min_island=0.06)
