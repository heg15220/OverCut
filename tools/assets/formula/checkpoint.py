"""Package an installed group of seasons between complete Studio releases.

This is a checkpoint of real local binary outputs, not a rebuild of a
possibly newer generator. Retain the source receipts and validate each
delivery against the current game files and WebGL readback.
"""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import struct
import zipfile

from bundles import WORK, KINDS, selected, web_members, folder_for, filename
from series import STUDIO, load, guard, sha, CACHE, DATA, ASSETS
from publish import EDITIONS, signature, atomic
from fleet_check import verify_runtime

DEST=CACHE/('checkpoint-'+STUDIO)
GROUPS=((2015,2021),(2022,2026))


def verify(key,car):
    base=WORK/key
    stamp=load(base/'source.json')
    if stamp['inputs']!=load(base/'compressed.json')['inputs']:
        raise ValueError('Different export and packing inputs '+key)
    delivery=load(base/'delivery.json')
    expected=[[r['bytes'],r['sha256'],r.get('triangles',0)] for r in map(delivery.get,EDITIONS)]
    if car['files']!=expected:
        raise ValueError('Different game index '+key)
    verify_runtime(key,base,delivery,True)
    if sha(base/(key+'.blend'))!=stamp['blend']:
        raise ValueError('Unexpected Blender file '+key)
    for src,name in web_members(key,base):
        if sha(src)!=sha(ASSETS/name):
            raise ValueError('Not installed '+name)
    return dict(source=stamp,delivery=sha(base/'delivery.json'),
                installed=sha(base/'webgl-installed.json'))


def members(kind,keys):
    for key in keys:
        base=WORK/key
        if kind=='Web':
            yield from web_members(key,base)
        elif kind=='Blender':
            yield base/(key+'.blend'),folder_for(key)+key+'.blend'
        else:
            for n in range(3):
                src=base/f'level{n}.glb'
                with src.open('rb') as f:
                    if struct.unpack('<4sII',f.read(12))!=(b'glTF',2,src.stat().st_size):
                        raise ValueError('Invalid GLB '+str(src))
                yield src,folder_for(key)+key+('' if not n else f'.lod{n}')+'.glb'


def pack(params):
    kind,a,b=params
    files=list(members(kind,selected(a,b)))
    out=DEST/filename(kind,a,b)
    tmp=out.with_suffix('.partial')
    raw=kind=='GLB'
    with zipfile.ZipFile(tmp,'w',zipfile.ZIP_DEFLATED if raw else zipfile.ZIP_STORED,
                         compresslevel=2 if raw else None,allowZip64=False) as archive:
        for src,target in files:
            archive.write(src,target)
    with zipfile.ZipFile(tmp) as archive:
        if archive.namelist()!=[name for _,name in files] or tmp.stat().st_size>=2_000_000_000:
            raise ValueError('Unexpected size or files '+out.name)
        for src,target in files:
            with archive.open(target) as part:
                if hashlib.file_digest(part,'sha256').hexdigest()!=sha(src):
                    raise ValueError('Cannot reproduce '+target)
    tmp.replace(out)
    print(out.name,out.stat().st_size,len(files),flush=True)
    return out


def main():
    DEST.mkdir(parents=True,exist_ok=True)
    path=DATA/'formula-assets.json'
    doc=load(path)
    prev=load(CACHE/'studio-2-comparison'/'formula-assets.json')
    if (doc['edition']!=STUDIO or signature(doc)!=doc['hash'] or signature(prev)!=prev['hash']
            or set(doc['cars'])!=set(prev['cars']) or doc['legacy']!=prev['legacy']):
        raise ValueError('Index mismatch')
    changed={k for k,r in doc['cars'].items() if r['files']!=prev['cars'][k]['files']}
    keys=[key for a,b in GROUPS for key in selected(a,b)]
    if set(keys)!=changed:
        raise ValueError('Wrong incremental range '+str(sorted(set(keys)^changed)))
    receipts={key:verify(key,doc['cars'][key]) for key in keys}
    print('Installed and verified',len(receipts),doc['hash'],flush=True)
    checkpoint=DEST/'checkpoint.json'
    data=dict(base=prev['hash'],current=doc['hash'],receipts=receipts)
    atomic(checkpoint,content=json.dumps(data,sort_keys=True,indent=2).encode())
    atomic(DEST/path.name,path)
    jobs=[(kind,a,b) for kind in KINDS for a,b in GROUPS]
    with ThreadPoolExecutor(max_workers=6) as pool:
        targets=[*pool.map(pack,jobs),checkpoint,DEST/path.name]
    guard()
    atomic(DEST/'SHA256SUMS.txt',content=''.join(sha(t)+'  '+t.name+'\n' for t in sorted(targets)).encode())
    print('Verified',len(targets),'files',sum(t.stat().st_size for t in targets),'bytes')


if __name__=='__main__':
    main()
