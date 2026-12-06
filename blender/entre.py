# Entrén: brevlåda, vägglampa och kruka med formklippt kon. Tre modeller.
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
import bpy, math
from ftw import *
# brevlådan: stolpe, låda med rundat lock och nummerskylt. Framsidan mot -y.
reset(ao_distance=0.2)
colors(dict(post='#2a2f38', box='#3b4048', lid='#454b54', plate='#c9a868', flag='#c8453c'))
cube((0.07, 0.07, 1.0), (0, 0, 0.5), 'post', 0.015, 2)
cube((0.3, 0.42, 0.26), (0, 0, 1.12), 'box', 0.03, 3)
cyl(0.152, 0.46, (0, 0, 1.25), X90, 'lid', 32, 0.01)
cube((0.16, 0.006, 0.06), (0, -0.224, 1.06), 'plate', 0.004, 1)
cube((0.012, 0.05, 0.12), (0.157, 0.1, 1.2), 'flag', 0.004, 1)
occluder_ground()
bake_export('brevlada', res=256, ao_floor=0.45)
# vägglampan: cylinder upp och ner på en fästplatta. Baksidan mot väggen i y = 0.
reset(ao_distance=0.15)
colors(dict(body='#2a2f38', plate='#30353e', lens='#f3e6c8'))
cube((0.08, 0.02, 0.14), (0, -0.01, 0), 'plate', 0.006, 2)
cube((0.04, 0.06, 0.04), (0, -0.05, 0), 'body', 0.008, 2)
cyl(0.045, 0.24, (0, -0.1, 0), (0, 0, 0), 'body', 28, 0.008)
cyl(0.034, 0.005, (0, -0.1, 0.121), (0, 0, 0), 'lens', 24)
cyl(0.034, 0.005, (0, -0.1, -0.121), (0, 0, 0), 'lens', 24)
bake_export('vagglampa', res=128, ao_floor=0.5)
# krukan: hög fiberbetong med en formklippt kon
reset(ao_distance=0.25)
colors(dict(pot='#8c9198', rim='#7d828a', soil='#3d3530', leaf='#4f7a5a', leaf2='#47704f'))
cube((0.46, 0.46, 0.62), (0, 0, 0.31), 'pot', 0.03, 3)
cube((0.48, 0.48, 0.04), (0, 0, 0.62), 'rim', 0.01, 2)
cube((0.4, 0.4, 0.02), (0, 0, 0.6), 'soil')
bpy.ops.mesh.primitive_cone_add(vertices=40, radius1=0.3, depth=1.0, location=(0, 0, 0.64 + 0.5))
c = bpy.context.object
md = c.modifiers.new('s', 'SUBSURF'); md.levels = 1
md = c.modifiers.new('d', 'DISPLACE'); tx = bpy.data.textures.new('n', 'CLOUDS'); tx.noise_scale = 0.08; md.texture = tx; md.strength = 0.03
c.data.materials.append(M['leaf']); parts.append(c)
occluder_ground()
bake_export('kruka', res=256, ao_floor=0.45)
