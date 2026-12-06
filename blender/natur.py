# Träd, buskar och blommor ur Kenneys Nature Kit 2.1 (CC0, www.kenney.nl),
# skalade till våra mått med inbakad skuggning.
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
import bpy
from ftw import *
D = os.path.join(os.path.dirname(__file__), 'kenney', 'nature')
for name, src, h in (('trad', 'tree_oak', 4.2), ('trad2', 'tree_detailed', 3.6), ('buske', 'plant_bushLarge', 0.75), ('buske2', 'plant_bushLarge', 0.5), ('blomma', 'flower_yellowA', 0.35), ('blomma2', 'flower_purpleA', 0.32)):
    reset(ao_distance=0.4 if h > 1 else 0.15)
    import_glb(os.path.join(D, src + '.glb'), height=h)
    occluder_ground()
    # Kenneys grönt är skarpt turkost; dämpa det mot trädgårdens gröna
    import numpy as np
    dim = (lambda im: im * np.array([0.58, 0.6, 0.56, 1.0])) if name.startswith(('trad', 'buske')) else None
    bake_export(name, res=256 if h > 1 else 128, ao_floor=0.5, recolor=dim)
