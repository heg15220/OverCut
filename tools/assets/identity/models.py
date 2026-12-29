"""Bake graphics into the installed car assets offline (ADR-001).
RF-3D-01/02/04/05/06, SRS §7.2, RNF-02/03/04.

Always read the independent stock copy. No mesh decoding, repacking, UV
generation, node changes or edits to the artist's original are needed.
"""
import argparse
from bisect import bisect_right
from concurrent.futures import ThreadPoolExecutor, as_completed
from copy import deepcopy
from functools import lru_cache
import hashlib
import json
import os
from pathlib import Path
import struct
import subprocess
import threading
import time

from vault import BACKUP, CACHE, DATA, WEB, WORK, read, rel, sha, write

STAGED = WORK / 'stage'
SOURCE = BACKUP / rel(WEB)
STUDIO = WORK / 'studio'
EXTERNAL = WORK / 'external'
RECEIPTS = WORK / 'receipts'
TOKTX = Path(os.environ.get('TOKTX', CACHE / 'ktx/bin/toktx.exe'))
MESHOPT = 'EXT_meshopt_compression'
cache_locks = [threading.Lock() for _ in range(256)]

class Glb:
    def __init__(self, data):
        magic, version, length, size, kind = struct.unpack_from('<4sIII4s', data)
        if (magic, version, length, kind) != (b'glTF', 2, len(data), b'JSON'):
            raise ValueError('Bad GLB header')
        self.obj = json.loads(data[20:20+size])
        blen, label = struct.unpack_from('<I4s', data, 20+size)
        self.bin = memoryview(data)[28+size:]
        if label != b'BIN\0' or blen != len(self.bin) or not 0 <= blen-self.obj['buffers'][0]['byteLength'] <= 3:
            raise ValueError('Bad binary length')

    def index(self, material, role):
        tex = self.obj['textures'][material['pbrMetallicRoughness'][role]['index']]
        return tex['extensions']['KHR_texture_basisu']['source']

    def image_view(self, index):
        image = self.obj['images'][index]
        view = self.obj['bufferViews'][image['bufferView']]
        if view.get('buffer', 0) != 0 or image['mimeType'] != 'image/ktx2':
            raise ValueError('Expected embedded KTX2')
        return image['bufferView']

    def data(self, view):
        start = view.get('byteOffset', 0)
        end = start+view['byteLength']
        if end > len(self.bin):
            raise ValueError('Invalid bufferView')
        return self.bin[start:end]

    def image(self, i):
        return self.data(self.obj['bufferViews'][self.image_view(i)])

    def bake(self, images):
        obj = deepcopy(self.obj)
        views = obj['bufferViews']
        payloads = {self.image_view(i):raw for i,raw in images.items()}
        if len(payloads) != len(images):
            raise ValueError('Aliased texture assignment')
        changes = sorted((views[k].get('byteOffset', 0), views[k]['byteLength'], k, raw) for k,raw in payloads.items())
        edits, shifts = [], [0]
        cursor = 0
        body = bytearray()
        for start, old, k, raw in changes:
            if start < cursor:
                raise ValueError('Overlapping maps')
            body.extend(self.bin[cursor:start])
            body.extend(raw)
            # Preserve alignment (including 8-byte KTX2 requirements) and
            # retain the original padding before the next unmodified slice.
            body.extend(b'\0' * ((old - len(raw)) % 8))
            cursor = start+old
            edits.append(cursor)
            shifts.append(len(body)-cursor)
            views[k]['byteLength'] = len(raw)
        body.extend(self.bin[cursor:])
        for v in views:
            for piece in (v, v.get('extensions', {}).get(MESHOPT)):
                if not piece or piece.get('buffer', 0) != 0:
                    continue
                pos = piece.get('byteOffset', 0)
                offset = shifts[bisect_right(edits,pos)]
                if offset:
                    piece['byteOffset'] = pos + offset
        obj['buffers'][0]['byteLength'] += shifts[-1]
        chunk = json.dumps(obj, ensure_ascii=False, separators=(',',':'), allow_nan=False).encode()
        chunk += b' '*(-len(chunk)%4)
        head = struct.pack('<4sIII4s', b'glTF', 2, 28+len(chunk)+len(body), len(chunk), b'JSON')
        result = head + chunk + struct.pack('<I4s', len(body), b'BIN\0') + body
        after = Glb(result)
        if self.structure() != after.structure():
            raise ValueError('Changed geometry, materials or rig')
        for k,raw in payloads.items():
            if raw != after.data(after.obj['bufferViews'][k]):
                raise ValueError('Wrong image payload')
        return result

    def structure(self):
        """Hash everything except embedded paint, padding and physical offsets.

        A meshopt view addresses a virtual buffer and stores its actual bytes
        under the extension. Test both representations, including offsets into
        the virtual buffer and the full *compressed* geometry bytes.
        """
        obj = deepcopy(self.obj)
        h = hashlib.sha256()
        obj['buffers'][0].pop('byteLength')
        maps = {i['bufferView'] for i in obj.get('images', [])}
        for k,view in enumerate(obj['bufferViews']):
            if k in maps:
                del view['byteLength']
                view.pop('byteOffset', None)
                continue
            for piece in (view, view.get('extensions', {}).get(MESHOPT)):
                if piece and piece.get('buffer', 0) == 0:
                    h.update(self.data(piece))
                    piece.pop('byteOffset', None)
        h.update(json.dumps(obj, sort_keys=True, separators=(',',':')).encode())
        return h.hexdigest()

def ktx(raw):
    if bytes(raw[:12]) != b'\xabKTX 20\xbb\r\n\x1a\n':
        raise ValueError('Missing KTX2 identifier')
    w,h,depth,layers,faces,levels,codec = struct.unpack_from('<7I', raw, 20)
    if depth or layers or faces != 1 or codec not in (1,2) or not levels:
        raise ValueError('Unsupported KTX2 layout')
    for i in range(levels):
        start,count = struct.unpack_from('<QQ', raw, 80+i*24)
        if not count or start+count>len(raw):
            raise ValueError('Incomplete texture')
    return w,h,levels,codec

def encode(path, dimensions, linear=False, quality=None):
    width,height,levels,codec = dimensions
    if quality is None:
        quality = (2 if width>2048 else 1) if codec==2 else 255
    space='linear' if linear else 'srgb'
    token=sha(path)
    tile = WORK/'tiles'/f'{token}-{width}x{height}-{levels}-{codec}-{space}-{quality}.ktx2'
    with cache_locks[int(token[:2],16)]:
        if not tile.exists():
            tile.parent.mkdir(parents=True,exist_ok=True)
            temp = tile.with_suffix(f'.{os.getpid()}.{threading.get_ident()}.ktx2')
            opts=(['--encode','uastc','--uastc_quality',str(quality),'--zcmp','10'] if codec==2
                  else ['--encode','etc1s','--qlevel',str(quality)])
            if levels>1:
                opts += ['--genmipmap']
            cmd=[str(TOKTX),'--t2',*opts,'--threads',os.environ.get('KTX_THREADS','3'),
                 '--assign_oetf',space,'--resize',f'{width}x{height}',str(temp),str(path)]
            res=subprocess.run(cmd,capture_output=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
            if res.returncode:
                raise RuntimeError(f'{path}: {res.stderr.decode(errors="replace")[:400]}')
            buf=temp.read_bytes()
            if ktx(buf)!=dimensions:
                raise ValueError(f'Unexpected levels {path} {ktx(buf)} vs {dimensions}')
            temp.replace(tile)
        else:
            buf=tile.read_bytes()
        if ktx(buf)!=dimensions:
            raise ValueError('Bad KTX2 cache entry')
        return buf

def formula_maps(g,car):
    maps={}
    for material in g.obj['materials']:
        if material['name'] not in ('Enamel','Enamel+'):
            continue
        folder = STUDIO/car
        if material['name']=='Enamel+':
            folder=folder/'right'
        for prop, name in [('baseColorTexture','coachwork'),('metallicRoughnessTexture','finish')]:
            k=g.index(material,prop)
            maps[k]=(folder/(name+'.png'),name=='finish')
    if not maps:
        raise ValueError('No livery on '+car)
    return maps

@lru_cache(maxsize=1)
def external_index():
    return read(EXTERNAL/'index.json')

@lru_cache(maxsize=1)
def layers():
    return read(EXTERNAL/'decals.json')

@lru_cache(maxsize=None)
def painted(name):
    p = EXTERNAL/'paint'/(name+'.png')
    proof = read(p.with_suffix('.json'))
    labels = [z['label'] for z in layers()[name]]
    if not labels or labels != [stamp['label'] for stamp in proof['stamps']] or proof['sha256'] != sha(p):
        raise ValueError(f'Print and review {name} before exporting')
    return p

def external_maps(path):
    ids=external_index()['files'][path]
    return {int(i):(painted(name),False) for i,name in ids.items() if name in layers()}

def ready(path):
    try:
        return bool(external_maps(path))
    except (FileNotFoundError,ValueError):
        return False

def paint_surface(g, path):
    """Only the retired SF90's opaque RGB paint was tagged as translucent.

    With BLEND on Main the renderer sorts wing and body labels through the
    opposite side. Its actual cutouts are on Decals. Keep that alpha layer,
    wheels and every material property other than this one flag intact.
    """
    if path in {f'cars/2019/2019-ferrari.{k}.glb' for k in ('hero','lod0','lod1','lod2')}:
        main, = (m for m in g.obj['materials'] if m.get('name')=='Main')
        if main.get('alphaMode')!='BLEND' or g.index(main,'baseColorTexture')!=1:
            raise ValueError(f'Unexpected archived SF90 surface {path}')
        del main['alphaMode']
        return ['Main.alphaMode']
    return []

def build(path):
    staged=STAGED/path
    car=staged.name.split('.')[0]
    formula='/formula/' in path
    stock=(SOURCE/path).read_bytes()
    g=Glb(stock)
    paint_changes=paint_surface(g,path)
    assignments=formula_maps(g,car) if formula else external_maps(path)
    if not assignments:
        raise ValueError(f'No reviewed graphics assigned to {path}')
    patches={}
    for i,(p,linear) in assignments.items():
        spec=ktx(g.image(i))
        # The asymmetric 1999 BAR colour on the right was originally packed
        # as a detail tile. Give both sides the same lettering resolution.
        if formula and car=='1999-bar-01' and not linear:
            spec=ktx(g.image(0))
        patches[i]=encode(p,spec,linear)
    result=g.bake(patches)
    if not staged.exists() or staged.read_bytes()!=result:
        write(staged,result)
    meta=dict(file=path, original=hashlib.sha256(stock).hexdigest(),
              bytes=len(result),sha256=hashlib.sha256(result).hexdigest(),
              sourceBytes=len(stock), structure=g.structure(),
              replaced={str(i):rel(p) for i,(p,_) in assignments.items()})
    if paint_changes:
        meta['paintChanges']=paint_changes
    write(RECEIPTS/(path+'.json'),json.dumps(meta,sort_keys=True,indent=2).encode())
    return meta

def paths(group,selection):
    for p in sorted((SOURCE/'cars').rglob('*.glb')):
        if 'own' in p.parts or ('formula' in p.parts)!=(group=='formula'):
            continue
        if not selection or p.name.split('.')[0] in selection or p.name[:4] in selection:
            yield p.relative_to(SOURCE).as_posix()

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('group',choices=['formula','external'])
    parser.add_argument('ids',nargs='*')
    parser.add_argument('--jobs',type=int,default=3)
    parser.add_argument('--ready',action='store_true',help='Only completed art')
    parser.add_argument('--missing',action='store_true',help='Skip previously staged GLB')
    op=parser.parse_args()
    files=list(paths(op.group,op.ids))
    if op.ready:
        files=[f for f in files if (STUDIO/Path(f).name.split('.')[0]/'finish.png').is_file()] if op.group=='formula' else [f for f in files if ready(f)]
    if op.missing:
        files=[f for f in files if not (RECEIPTS/(f+'.json')).exists()]
    print(len(files),'jobs',flush=True)
    t=time.monotonic()
    errors=[]
    with ThreadPoolExecutor(op.jobs) as executor:
        futures={executor.submit(build,f):f for f in files}
        for i,future in enumerate(as_completed(futures)):
            f=futures[future]
            try:
                item=future.result()
                print(i+1,round(time.monotonic()-t,1),item['bytes'],len(item['replaced']),f,flush=True)
            except Exception as e:
                print('ERROR',f,str(e),flush=True)
                errors.append(f)
                if len(errors)>=8:
                    for job in futures: job.cancel()
                    raise
    if errors:
        raise SystemExit('Failed '+str(errors))
