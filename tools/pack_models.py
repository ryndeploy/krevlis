"""Shrinks the pictures inside the game's models and shares the ones several models use.

  python tools/pack_models.py            (every model in public/assets/models that still holds JPG or PNG pictures)

Every picture becomes WebP. One that two or more models hold (the same bytes, or one already in tex/) goes to
public/assets/models/tex/ once, and the models point at it: the browser downloads it once and src/game/textures.ts
uploads it to the graphics card once. Run it again after exporting a model from Blender. Geometry is not touched.
Models already packed one by one are looked at too: a WebP that two of them turn out to hold, or that is in a model
the game loads in more than one place (TWICE), goes to tex/ as it is.
"""
import glob, hashlib, io, json, os, re, struct
from PIL import Image

DIR = 'public/assets/models'
TEX = DIR + '/tex'
SKIP = {'aaron.glb', 'aaron_head.glb'}  # sources, not used by the game: left as they are
TWICE = {'chair_office.glb'}  # loaded once for each place it stands in

def read(f):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + n]), b[20 + n + 8:]

def write(f, j, views):
    bin_ = bytearray()
    for bv, d in zip(j['bufferViews'], views):
        bin_ += b'\0' * (-len(bin_) % 4); bv['byteOffset'] = len(bin_); bv['byteLength'] = len(d); bin_ += d
    bin_ += b'\0' * (-len(bin_) % 4); j['buffers'] = [{'byteLength': len(bin_)}]
    js = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode(); js += b' ' * (-len(js) % 4)
    open(f, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(bin_)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(bin_), b'BIN\0') + bin_)

def webp(d, name):
    im = Image.open(io.BytesIO(d))
    if im.format == 'WEBP': return d  # packed before: not a second time
    im = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') and 'A' in im.convert('RGBA').getbands() and im.convert('RGBA').getextrema()[3][0] < 255 else 'RGB')
    o = io.BytesIO(); im.save(o, 'WEBP', quality=94 if re.search(r'nor|nrm', name, re.I) else 88, method=6); return o.getvalue()

os.makedirs(TEX, exist_ok=True)
models = {}
packed = {}
for f in sorted(glob.glob(DIR + '/*.glb')):
    if os.path.basename(f) in SKIP: continue
    j, b = read(f)
    if any(i.get('mimeType') in ('image/jpeg', 'image/png') for i in j.get('images', [])) and 'EXT_meshopt_compression' not in j.get('extensionsUsed', []): models[f] = (j, b)
    elif j.get('images') and 'EXT_meshopt_compression' not in j.get('extensionsUsed', []): packed[f] = (j, b)
known = os.path.exists('tools/pack_models.json') and json.load(open('tools/pack_models.json')) or {}   # source picture's md5 -> file
uses = {}
def flat(j, b, f):
    """A roughness picture that is 0 all over (an export gone wrong: until 2026-12-29 most furniture shone like glass)."""
    for m in j.get('materials', []):
        t = m.get('pbrMetallicRoughness', {}).get('metallicRoughnessTexture')
        if not t: continue
        t = j['textures'][t['index']]; i = j['images'][t.get('source', t.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))]
        if 'bufferView' in i and Image.open(io.BytesIO(data(j, b, i))).convert('RGB').getextrema()[1][1] < 8:
            raise SystemExit(f"{f}: {m['name']} has a roughness picture of 0 all over; give it a plain number instead")
data = lambda j, b, i: b[(v := j['bufferViews'][i['bufferView']]).get('byteOffset', 0):][:v['byteLength']]
sums = lambda j, b: {hashlib.md5(data(j, b, i)).hexdigest() for i in j['images'] if 'bufferView' in i}
held = [h for f, (j, b) in packed.items() for h in list(sums(j, b)) * (2 if os.path.basename(f) in TWICE else 1)]
for f, (j, b) in packed.items():
    if any(held.count(h) > 1 or h in known for h in sums(j, b)): models[f] = (j, b)
for f, (j, b) in models.items():
    for h in {hashlib.md5(data(j, b, i)).hexdigest() for i in j['images'] if 'bufferView' in i}: uses[h] = uses.get(h, 0) + (2 if os.path.basename(f) in TWICE else 1)
before = after = 0
for f, (j, b) in models.items(): flat(j, b, f)
for f, (j, b) in models.items():
    before += os.path.getsize(f); drop = set(); new = {}
    for i in j['images']:
        if 'bufferView' not in i: continue
        d = data(j, b, i); h = hashlib.md5(d).hexdigest(); k = i.pop('bufferView')
        if uses[h] > 1 or h in known:
            if h not in known:
                n = re.sub(r'\W+', '_', i.get('name') or h[:8]).lower() + '.webp'; assert n not in known.values(), n
                open(f'{TEX}/{n}', 'wb').write(webp(d, i.get('name', ''))); known[h] = n
            i['uri'] = 'tex/' + known[h]; i.pop('mimeType', None); drop.add(k)
        else: i['bufferView'] = k; i['mimeType'] = 'image/webp'; new[k] = webp(d, i.get('name', ''))
    for t in j.get('textures', []):
        if 'source' in t and 'EXT_texture_webp' not in t.get('extensions', {}): t['extensions'] = {**t.get('extensions', {}), 'EXT_texture_webp': {'source': t.pop('source')}}
    for key in ('extensionsUsed', 'extensionsRequired'): j[key] = sorted({*j.get(key, []), 'EXT_texture_webp'})
    keep = [n for n in range(len(j['bufferViews'])) if n not in drop]; at = {n: k for k, n in enumerate(keep)}
    views = [new.get(n) or b[(v := j['bufferViews'][n]).get('byteOffset', 0):][:v['byteLength']] for n in keep]
    j['bufferViews'] = [j['bufferViews'][n] for n in keep]
    def fix(o):
        if isinstance(o, dict):
            if 'bufferView' in o: o['bufferView'] = at[o['bufferView']]
            for v in o.values(): fix(v)
        elif isinstance(o, list):
            for v in o: fix(v)
    fix({k: v for k, v in j.items() if k != 'bufferViews'})
    write(f, j, views); after += os.path.getsize(f)
    print(f'{os.path.basename(f):26s} {os.path.getsize(f) // 1024} KB')
json.dump(known, open('tools/pack_models.json', 'w'), indent=1, sort_keys=True)
print('models', before // 1024, '->', after // 1024, 'KB; shared', sum(os.path.getsize(f'{TEX}/{n}') for n in os.listdir(TEX) if n.endswith('.webp')) // 1024, 'KB in', len(known))
