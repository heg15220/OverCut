"""Offline provenance and build-table audit. Requires only Python 3."""
from collections import Counter
import json
from pathlib import Path
import re
from urllib.parse import urlparse


HERE=Path(__file__).resolve().parent
BASE=HERE.parents[1]


def require(test,problem):
    if not test:
        raise ValueError(problem)


def read(path):
    def unique(records):
        require(len(dict(records))==len(records),f'{path} duplicate JSON key')
        return dict(records)
    return json.loads(path.read_text(encoding='utf-8'),object_pairs_hook=unique)


def sources(key,spec,main,extra):
    rows=[*main['sources'],*extra.get('sources',[])]
    targets=spec['sources']
    require(len(targets)==len(set(targets)),f'{key} duplicate image')
    views=set()
    used=[]
    for stem in targets:
        require(re.fullmatch('[a-f0-9]{16}',stem),f'{key} bad digest prefix')
        candidates=[r for r in rows if r.get('image') and r.get('sha256','').startswith(stem)]
        require(len(candidates)==1,f'{key} missing or ambiguous photo {stem}')
        result=candidates[0]
        require(result.get('url') and result.get('views'),f'{key} missing source metadata')
        views.update(result['views'])
        used.append(result['sha256'])
    require({'side','front','front3q','top'}<=views,f'{key} incomplete views {views}')
    return used


def check(year,key,spec,form):
    n=form['flaps']
    require(len(spec['reading'])>=90,f'{key} missing interpretation')
    require(len(spec['starts'])==n and len(set(spec['starts']))==n,f'{key} flap roots')
    require(len(spec['split'])==2,f'{key} missing chord distribution')
    for row in [*spec['split'],spec['loading']]:
        require(len(row)==n and sum(row)==100 and min(row)>0,f'{key} distribution {row}')
    for name,length in (('reach',5),('primary',3),('arch',4)):
        require(len(spec[name])==length,f'{key} {name} station count')
    require(len(spec.get('paint',[None]*(n+1)))==n+1,f'{key} coating sequence')
    for panel in ('@frontWing','@frontFlap'):
        if panel in spec:
            a,b=spec[panel]
            require(0<=a<b<=1000,f'{key} {panel} span')
        if panel in spec.get('film',{}):
            a,b=spec['film'][panel]
            require(0<=a<b<=1,f'{key} {panel} crop')
    if 'stop' in spec:
        require(spec['adjuster']<spec['stop'] and max(spec['starts'])<spec['stop'],
                f'{key} actuator or root outside short blade')
    racks=spec.get('racks',[])
    if year<2019:
        require(racks and spec['strakes'],f'{key} missing outer structures')
        for r in racks:
            lo,hi=r['span']
            require(400<lo and (not hi or lo<hi),f'{key} cascade span')
            require(len(r['arc'])==5 and len(r['shelf'])==6 and len(r['wall'])==2,
                    f'{key} cascade profile')
            require(r['foils'] in (1,2,3) and r['shelf'][1]>r['arc'][-1],
                    f'{key} cascade count or span')
    else:
        require(n==4 and not racks and 'strakes' not in spec,f'{key} post-2018 element count')
        require(n*len(spec['bridges'])<=16,f'{key} separator count')
    return tuple(tuple(spec[z]) for z in ('arch','reach','primary','starts'))


def main():
    rows=read(BASE/'catalog.json')
    extra=read(HERE.parent/'modern/extra-views.json')
    seen={}
    totals=Counter()
    hashes=set()
    for year in range(2015,2022):
        designs=read(HERE/f'{year}.json')
        art=read(HERE.parent/'modern'/f'{year}.json')
        forms=read(BASE/'forms'/f'{year}.json')
        keys={r['id'] for r in rows if r['year']==year and not r['existing']}
        require(set(designs)==keys,f'{year} roster mismatch {set(designs)^keys}')
        for key,spec in designs.items():
            shape=check(year,key,spec,forms[key])
            require(shape not in seen,f'{key} duplicates {seen.get(shape)}')
            seen[shape]=key
            photos=sources(key,spec,art[key],extra.get(key,{}))
            hashes.update(photos)
            totals['images']+=len(photos)
            totals['banks']+=len(spec.get('racks',[]))
            totals['partial tips']+=int('stop' in spec)
            totals['sensors']+=int('sensor' in spec)
    citations=read(HERE/'references.json')
    for family,records in citations.items():
        for item in records:
            host=urlparse(item['url']).hostname
            require(host,f'{family} missing link')
            if family in ('catalogue','publicPreviews'):
                require(host=='sketchfab.com' and item['author'],f'{family} missing credit')
            if family=='publicPreviews':
                require(item['chassis'] in seen.values(),f'{family} wrong chassis')
            if family=='catalogue':
                require(.3<item['ratio300to700']<.9,f'{family} invalid reference ratio')
    print(len(seen),'designs,',len(hashes),'unique image digests,',
          ', '.join(f'{n} {name}' for name,n in totals.items()))


if __name__=='__main__':
    main()
