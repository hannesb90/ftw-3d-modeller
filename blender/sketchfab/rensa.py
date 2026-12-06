# Tar bort inredningens delar ur Sketchfab-filen innan Blender läser in den (sparar minne).
import json, struct, sys
src, dst = sys.argv[1], sys.argv[2]
DROP = ('seat', 'carpet', 'lcd', 'button', 'belt', 'mirror_inside', 'suspensi', 'chassis', 'putih', 'plastic', 'dvorright', 'movsteer_1.0.0', 'wheels.6')
b = open(src, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); rest = b[20 + jl:]
mats = j['materials']; kept = 0; dropped = 0
for m in j['meshes']:
    keep = []
    for p in m['primitives']:
        name = mats[p['material']]['name'].lower() if 'material' in p else ''
        t = j['accessors'][p['indices']]['count'] // 3
        if any(k in name for k in DROP): dropped += t
        else: keep.append(p); kept += t
    m['primitives'] = keep
# inga texturer: färgerna sätts i Blender-skriptet, och bilderna kostar minne
for m in mats:
    pb = m.get('pbrMetallicRoughness', {})
    for k in ('baseColorTexture', 'metallicRoughnessTexture'): pb.pop(k, None)
    for k in ('normalTexture', 'occlusionTexture', 'emissiveTexture'): m.pop(k, None)
for k in ('images', 'textures', 'samplers'): j.pop(k, None)
empty = {i for i, m in enumerate(j['meshes']) if not m['primitives']}
for n in j['nodes']:
    if n.get('mesh') in empty: del n['mesh']
# tomma mesher får ett ofarligt innehåll kvar i listan men refereras inte längre
js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
out = b[:12] + struct.pack('<I', len(js)) + b'JSON' + js + rest
out = out[:8] + struct.pack('<I', len(out)) + out[12:]
open(dst, 'wb').write(out)
print('kvar', kept, 'borttaget', dropped)
