"""Check the workshop drawings and credit trail with standard Python.

SRS RF-3D-01, RF-3D-02, RF-3D-04/05/06, RNF-02/03/04, §7.2–7.3 and
ADR-001. No model or image downloads. See inspect_wing.py for Blender.
"""
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import urlparse


HERE=Path(__file__).resolve().parent
BASE=HERE.parents[1]


def require(test,reason):
    if not test:
        raise ValueError(reason)


def read(path):
    def unique(rows):
        obj=dict(rows)
        require(len(obj)==len(rows),f'{path} duplicate JSON field')
        return obj
    return json.loads(path.read_text('utf-8'),object_pairs_hook=unique)


def link(url):
    p=urlparse(url)
    require(p.scheme in ('http','https') and p.hostname,f'Invalid source {url}')
    return p.hostname


def sources(key,spec,main,dim):
    """The page can contain more than one photograph. Keep both the
    original image id and an explicit, stable pointer to the public page.
    The digest guards against accidental reordering of the shared records.
    """
    refs=spec['pages']
    targets=spec['photos']
    require(len(refs)==len(targets)==len(set(targets))>=4,f'{key} photo count')
    require(dim['profile']['photo'] in targets,f'{key} missing side calibration')
    for photo,code in zip(targets,refs):
        require(re.fullmatch(r'[0-9a-f]{20}',photo),f'{key} image id {photo}')
        match=re.fullmatch(r'([ADE])(\d+)-([0-9a-f]{10})',code)
        require(match,f'{key} missing pointer to photo {photo}')
        kind,number,digest=match.groups()
        j=int(number)
        if kind=='A':
            item=main['sources'][j]
            url=item['url']
            require(item.get('views'),f'{key} missing view on {code}')
        elif kind=='D':
            url=dim['sources'][j]
        else:
            image,url=spec['extra'][j]
            require(image==photo,f'{key} wrong extra photo {code}')
        link(url)
        require(hashlib.sha256(url.encode()).hexdigest().startswith(digest),
                f'{key} page changed for {photo} ({code})')
    for url in spec.get('source',[]):
        link(url)
    return targets


def sections(key,rows,size):
    require(len(rows)>=3 and all(len(r)==size for r in rows),f'{key} incomplete sections')
    require(all(a[0]<b[0] for a,b in zip(rows,rows[1:])),f'{key} reversed section')


def drawing(key,r,year,form):
    require(len(r['reading'])>=90,f'{key} missing photo interpretation')
    if key=='2004-williams-fw26':
        require(len(r['tusk'])==5 and 'mount' not in r,f'{key} walrus mounting')
    else:
        require(len(r['mount'])==7 and 'tusk' not in r,f'{key} pylon layout')
    require(sorted(set(r['stays']))==r['stays'] and r['stays'],f'{key} spacer positions')
    for extra in r.get('foils',[]):
        sections(key,extra['trace'],5)
        require(extra.get('face') and all(q[3]>0 for q in extra['trace']),
                f'{key} incomplete upper plane')
    if year<2009:
        bed=r['bed']
        lips=r['loading']
        sections(key,bed,5)
        sections(key,lips,3)
        require(bed[0][0]==0 and bed[-1][0]==lips[-1][0]==700,f'{key} missed wall')
        require(all(p[3]>0 for p in bed) and len(r['cheek'])==6,f'{key} bed or foot')
        split=r.get('split',[])
        for shares in (split,r.get('outer',split)):
            require(len(shares)==len(split) and sum(shares)<100 and all(v>0 for v in shares),
                    f'{key} chord distribution')
        if 'cuts' in r:
            require(len(r['cuts'])==len(split),f'{key} partial blade count')
        for ear in r.get('ears',[]):
            sections(key,ear['trace'],5)
            require(ear['trace'][0][0]==0 and ear['trace'][-1][0]==1000,
                    f'{key} unanchored outboard foil')
        require(('bridge' in r)==('bridgeStations' in form),f'{key} bridge')
        return [bed,lips]
    n=form['flaps']
    require(len(r['starts'])==len(set(r['starts']))==n,f'{key} tips')
    require(len(r['split'])==2 and len(r['paint'])==n+1,f'{key} painted blade count')
    for q in [*r['split'],r['loading']]:
        require(len(q)==n and sum(q)==100 and min(q)>0,f'{key} load or chord share')
    require(len(r['primary'])==3 and len(r['reach'])==5 and len(r['arch'])==4,
            f'{key} neutral section extension')
    for _,lip in r['rolls']:
        require(lip[0][0]==832 and len(lip)>=4 and all(len(q)==4 and q[3]>10 for q in lip),
                f'{key} lower outlet')
    return [r['primary'],r['reach'],r['arch'],r['starts']]


def main():
    catalogue=read(BASE/'catalog.json')
    counts=Counter()
    seen={}
    photos=set()
    for year in range(1998,2010):
        drawings=read(HERE/f'{year}.json')
        art=read(HERE.parent/'v10'/f'{year}.json')
        dims=read(HERE.parent/'v10'/'dimensions'/f'{year}.json')
        forms=read(BASE/'forms'/f'{year}.json')
        expected={row['id'] for row in catalogue if not row['existing'] and row['year']==year}
        require(set(drawings)==expected,f'{year} roster mismatch {set(drawings)^expected}')
        for key,spec in drawings.items():
            shape=json.dumps(drawing(key,spec,year,forms[key]))
            require(shape not in seen,f'{key} repeats plan and section of {seen.get(shape)}')
            seen[shape]=key
            photos.update(sources(key,spec,art[key],dims[key]))
            counts['photo records']+=len(spec['photos'])
            counts['supplementary pages']+=len(spec.get('source',[]))
            counts['arches']+=int('bridge' in spec)
            counts['short cantilevers']+=len(spec.get('ears',[]))
            counts['inboard planes']+=len(spec.get('foils',[]))+int(key=='2009-red-bull-rb5')
            counts['nose ties']+=sum('tether' in t for t in spec.get('foils',[]))
            counts['lower turns']+=len(spec.get('rolls',[]))
    require(len(seen)==93,'Number of original cars changed')
    refs=read(HERE/'references.json')
    for section,entries in refs.items():
        for item in entries:
            host=link(item['url'])
            if section in ('catalogue','publicPreviews'):
                require(host=='sketchfab.com' and item['author'],f'{item} missing credit')
                counts['Sketchfab credits']+=1
                if section=='catalogue':
                    require(.25<item['ratio300to450']<1.6,f'{item} reference ratio')
                else:
                    require(item['chassis'] in seen.values(),f'{item} unrelated preview')
    print(len(seen),'designs,',len(photos),'distinct image ids,',
          ', '.join(f'{v} {k}' for k,v in counts.items()))


if __name__=='__main__':
    main()
