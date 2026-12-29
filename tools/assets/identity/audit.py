"""Audit every GLB, including alternate chassis, against the sealed originals.
SRS §3.3/7.2 RF-3D-01/02/04/05/06 and RNF-02/03/04. No game code needed.
"""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from functools import lru_cache
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import sys
import time

from models import (EXTERNAL, STAGED, SOURCE, STUDIO, RECEIPTS, Glb,
                    external_index, external_maps, formula_maps, encode, ktx, paint_surface, paths)
from vault import (BACKUP, CACHE, DATA, HERE, REPO, WEB, WORK, inventory, read,
                   rel, sha, write)

DOCS = ['manager-assets.json', 'formula-assets.json']
LEVELS = ['lod0', 'lod1', 'lod2', 'hero']
VIEWS = ['side','left','front','top','back']
Manifest = WORK/'manifests'
GALLERY = WORK/'gallery'
MAX_BYTES = 8_000_000


def ensure(test,message):
    if not test:
        raise ValueError(message)


def digest(content):
    return hashlib.sha256(content).hexdigest()


def signature(doc):
    # Same algorithms as build_assets.py and formula/publish.py. Don't
    # depend on loading bpy and its generation code just to hash JSON.
    formula = 'edition' in doc
    payload = dict(doc,hash='') if formula else [doc['cars'],doc['circuits']]
    return digest(json.dumps(payload,ensure_ascii=not formula,sort_keys=True).encode())[:16]


def formatted(doc):
    if 'edition' not in doc:
        return (json.dumps(doc,ensure_ascii=False,indent=1)+'\n').replace('\n','\r\n').encode()
    obj=doc.copy()
    cars=obj.pop('cars')
    encode_line=lambda item:json.dumps(item,separators=(',',':'),ensure_ascii=False)
    lines=[f'  "{k}": {encode_line(v)},' for k,v in obj.items()]
    rows=[f'    "{k}": {encode_line(v)}' for k,v in cars.items()]
    return ('{\n'+'\n'.join(lines)+'\n  "cars": {\n'+',\n'.join(rows)+'\n  }\n}\n').encode()


def stock_docs():
    docs=[]
    for name in DOCS:
        path=BACKUP/rel(DATA/name)
        doc=read(path)
        ensure(doc['hash']==signature(doc) and formatted(doc)==path.read_bytes(), 'Stock document drift '+name)
        docs.append(doc)
    return docs


def catalog():
    """Enumerate independent physical files. Never infer one car per constructor."""
    external, formula=stock_docs()
    rows={}
    for key,v in formula['cars'].items():
        loc='formula/'+key[:4]+'/'+key
        rows[key]=dict(team=v['team'],name=v['chassis'],group='formula',state='active',
                       thumbnail='thumbs/'+loc+'.png',
                       files={level:f'cars/{loc}.{level}.glb' for level in LEVELS})
    idx=external_index()
    legacy={str(c['season'])+'-'+c['teamRef']:c for c in external['cars']}
    for key,source in idx['models'].items():
        ensure(key not in rows,'Duplicate ID '+key)
        row=legacy.get(key,{})
        state='active' if key in formula['legacy'] else 'retired' if key in legacy else 'unlisted'
        ensure(state==source['state'],'Registry mismatch for '+key)
        if state!='unlisted':
            ensure(row.get('modified') and row.get('allowRecolor'),'Blocked source '+key)
            all_lods=row['lods']+([row['hero']] if row.get('hero') else [])
            ensure([e['file'] for e in all_lods]==[source['variants'][k] for k in LEVELS if k in source['variants']],
                   'Wrong registered LODs for '+key)
        rows[key]=dict(team=key[5:],name=row.get('chassis','C43'),group='external',state=state,
                       thumbnail=row.get('thumb','thumbs/'+key+'.png'),files=source['variants'])
    ensure(set(legacy)=={key for key,v in rows.items() if v['group']=='external' and v['state']!='unlisted'},'Extraneous external model')
    ensure(len(rows)==866 and set(int(k[:4]) for k in rows)==set(range(1976,2027)), 'Incomplete season coverage')
    files=[f for row in rows.values() for f in row['files'].values()]
    ensure(len(files)==len(set(files))==3416 and set(files)==set(paths('external',[]))|set(paths('formula',[])),
           'Physical inventory mismatch')
    return dict(sorted(rows.items()))


def refresh(rows,info):
    docs=stock_docs()
    raw,formula=docs
    for v in raw['cars']:
        key=str(v['season'])+'-'+v['teamRef']
        for lod in v['lods']+([v['hero']] if v.get('hero') else []):
            path=lod['file']
            file=info[path]
            ensure((file['original'][:16],file['sourceBytes'])==(lod['sha256'],lod['bytes']), 'External archive mismatch '+key)
            lod.update(sha256=file['sha256'][:16],bytes=file['bytes'])
    for key,v in formula['cars'].items():
        row=rows[key]
        files=[row['files'][k] for k in LEVELS]+[row['thumbnail']]
        for path,entry in zip(files,v['files'],strict=True):
            file=info[path]
            ensure((file['sourceBytes'],file['original'][:16])==tuple(entry[:2]),'Formula archive mismatch '+path)
            entry[:2]=[file['bytes'],file['sha256'][:16]]
    for name,doc in zip(DOCS,docs):
        doc['hash']=signature(doc)
        result=formatted(doc)
        ensure(json.loads(result)==doc,'Registry round trip '+name)
        write(Manifest/name,result)
    return docs


def check_paint(key):
    folder=STUDIO/key
    log=read(folder/'identity.json')
    ensure(log['id']==key and log['wordmarks'] and log['badges'],'No lettering or insignia '+key)
    for area,old,new in log['wordmarks']:
        ensure(old!=new and new.strip() and area.rstrip('+') not in ('tyre','dash'), 'Protected chart '+key)
    for name,layer in log['layers'].items():
        ensure(layer['originalSHA256']==sha(CACHE/'formula/build'/key/'textures'/name), 'Changed studio source '+key)
        ensure(layer['sha256']==sha(folder/name), 'Modified paint '+key)
        if name.endswith('coachwork.png'):
            panels=layer.get('panels',{})
            ensure(not {'tyre','dash'}&set(panels) and sum(panels.values())==layer['changedPixels']>0,
                   'Wrong UV mask '+key)
    return len(log['wordmarks']),len(log['badges'])


@lru_cache(maxsize=1)
def gallery_revision():
    return digest((HERE/'gallery.mjs').read_bytes()+(HERE/'view.mjs').read_bytes())


def check_photo(key,row,level,meta,summary):
    name=f'{key}.{level}.glb.json'
    report=read(GALLERY/'stage/reports'/name)
    ensure((report['id'],report['level'],report['bytes'],report['sha256'],report['revision'])==
           (key,level,meta['bytes'],meta['sha256'],gallery_revision()),'Stale browser proof '+name)
    ensure(report['triangles']>0 and report['calls']>0, 'Empty WebGL '+name)
    if level!=('hero' if 'hero' in row['files'] else 'lod0'):
        return
    before=read(GALLERY/'stock/reports'/name)
    ensure((before['revision'],before['sha256'])==(gallery_revision(),meta['original']), 'Bad initial WebGL '+name)
    for prop in ['extent','steering','wheels','missing','flaps','compound']:
        ensure(report[prop]==before[prop], f'Lost {prop} {name}')
    for view in VIEWS:
        for folder,test in [('stock',before),('stage',report)]:
            ensure(sha(GALLERY/folder/key/(view+'.webp'))==test['images'][view], 'Stale '+folder+' '+view+' '+key)
    different=sum(before['images'][v]!=report['images'][v] for v in VIEWS)
    ensure(different>0,'No change from any angle '+key)
    photo=STAGED/row['thumbnail']
    ensure(sha(photo)==report['images']['thumb'], 'Wrong thumbnail '+key)
    buf=photo.read_bytes()
    target=(720,405) if row['group']=='formula' else (640,360)
    ensure(buf[:8]==b'\x89PNG\r\n\x1a\n' and struct.unpack_from('>2I',buf,16)==target and buf[25]==6,'Bad thumbnail '+key)
    summary.update(angles=different,dimensions=report['extent'],wheels=report['wheels'],steering=report['steering'])


def artwork(key,row):
    if row['group']=='formula':
        words,badges=check_paint(key)
        return dict(words=words,badges=badges)
    atlas=external_index()['files']
    maps={name for f in row['files'].values() for name in atlas[f].values() if (EXTERNAL/'paint'/(name+'.json')).exists()}
    from models import layers
    maps.intersection_update(layers())
    stamps=[z for m in sorted(maps) for z in layers()[m]]
    ensure(stamps,'No decal plan '+key)
    return dict(maps=sorted(maps),placements=len(stamps))


def check_one(key,row):
    own=row['group']=='formula'
    summary=artwork(key,row)
    files={}
    for level,path in row['files'].items():
        stock=(SOURCE/path).read_bytes()
        new=(STAGED/path).read_bytes()
        meta=read(RECEIPTS/(path+'.json'))
        ensure((meta['file'],meta['original'],meta['sha256'],meta['bytes'],meta['sourceBytes'])==
               (path,digest(stock),digest(new),len(new),len(stock)) and stock!=new,'Stale GLB or identical '+path)
        ensure(level=='hero' or len(new)<=MAX_BYTES,'LOD over budget '+path)
        before,after=Glb(stock),Glb(new)
        allowed=paint_surface(before,path)
        ensure(allowed==meta.get('paintChanges',[]) and before.structure()==after.structure()==meta['structure'],
               'Different geometry, rig or material '+path)
        expected=formula_maps(before,key) if own else external_maps(path)
        ensure(meta['replaced']=={str(i):rel(p) for i,(p,_) in expected.items()},'Wrong map assignment '+path)
        for i in range(len(before.obj['images'])):
            data=after.image(i)
            if i not in expected:
                ensure(data==before.image(i),f'Unrelated image {i} on {path}')
                continue
            p,linear=expected[i]
            spec=ktx(before.image(0 if key=='1999-bar-01' and not linear else i))
            ensure(ktx(data)==spec and data==encode(p,spec,linear),f'KTX2 mismatch {path} map {i}')
        check_photo(key,row,level,meta,summary)
        files[path]=meta
    p=row['thumbnail']
    files[p]=dict(original=sha(SOURCE/p),sourceBytes=(SOURCE/p).stat().st_size,
                  sha256=sha(STAGED/p),bytes=(STAGED/p).stat().st_size)
    nbytes=sum(files[p]['bytes'] for level,p in row['files'].items() if level!='hero')
    original=sum(files[p]['sourceBytes'] for level,p in row['files'].items() if level!='hero')
    ensure(nbytes<=MAX_BYTES or not own and original>MAX_BYTES,'New LOD budget overrun '+key)
    summary.update(trackBytes=nbytes,beforeBytes=original)
    return files,summary


def audit(keys=None,jobs=3):
    start=time.monotonic()
    rows=catalog()
    if keys:
        rows={k:v for k,v in rows.items() if k in keys or k[:4] in keys}
        ensure(rows,'No corresponding cars')
    else:
        import zones
        zones.compile_zones()
        ensure(not read(EXTERNAL/'missing.json'),'Unknown signs')
        subprocess.run(['node',str(HERE/'print.mjs'),'--verify'],check=True,cwd=HERE)
    files={}
    with ThreadPoolExecutor(jobs) as pool:
        for i,(key,(part,summary)) in enumerate(zip(rows,pool.map(check_one,rows,rows.values())),1):
            files.update(part)
            rows[key].update(summary)
            if i%50==0:
                print(i,key,round(time.monotonic()-start,1),flush=True)
    stock=inventory()
    for path,entry in files.items():
        rec=stock[rel(WEB/path)]
        ensure((entry['original'],entry['sourceBytes'])==(rec['sha256'],rec['size']),'Stock media mismatch '+path)
    if not keys:
        ensure(len(files)==4282,'Missing files')
        docs=refresh(rows,files)
        result=dict(cars=rows,manifests={k:v['hash'] for k,v in zip(DOCS,docs)})
        write(WORK/'audit.json',json.dumps(result,indent=1,ensure_ascii=False).encode())
        print(result['manifests'])
    print(len(rows),'cars',len(files),'files validated',round(time.monotonic()-start,1),'s')
    return rows,files


if __name__=='__main__':
    audit(sys.argv[1:])
