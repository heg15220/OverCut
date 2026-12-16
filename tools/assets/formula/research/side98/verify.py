"""Blender validation of the 1998–2009 sidepod and cooling assemblies.

RF-3D-01/02/04/05/06 and RNF-02/03/04, SRS §7.2. Run with
--background --factory-startup --python-exit-code 1. Optional arguments
after -- select a subset of chassis by ID. No atlas, GLB or Blender output.
"""
import json
from math import cos, sin, radians
from pathlib import Path
import sys

import numpy as np


HERE = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(HERE), str(HERE.parent/'.cache'/'atlas-libs')]

import flanks
import side98
import upper98
from build import Car
from design import INDEX, research
from finish import Finish
from mirrors98 import settings
from pit import mirrors
from research.side15.verify import Casing, forbidden, mesh, mounted
from shell import backbone, nose_shell, tub
from surface import Part


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def validate_sources():
    base = HERE/'research'/'side98'
    v10 = base.parent/'v10'
    book = read(base/'references.json')
    extra = read(v10/'extra-views.json')
    keys = sorted(k for k,r in INDEX.items()
                  if 1998<=r['year']<=2009 and not r['existing'])
    if sorted(book['chassis'])!=keys:
        raise ValueError('Photographic coverage does not match the catalog')
    used = set()
    hashes = {}
    groups = set()
    for year in range(1998,2010):
        profiles = side98._season(year)
        photos = read(v10/f'{year}.json')
        dims = read(v10/'dimensions'/f'{year}.json')
        if sorted(profiles)!=[k for k in keys if INDEX[k]['year']==year]:
            raise ValueError(f'Chassis coverage in {year}')
        for k,r in profiles.items():
            ref = book['chassis'][k]
            sources = {i['url'] for i in photos[k]['sources']+extra.get(k,[])}
            sources.update(dims[k]['sources'])
            ids,views = set(),set()
            for item in ref['images']:
                photo,digest = item['id'],item['sha256']
                if (item['source'] not in sources or photo in ids or
                        len(digest)!=16 or hashes.setdefault(photo,digest)!=digest):
                    raise ValueError(f'Check image {photo} for {k}')
                ids.add(photo)
                views.update(item['view'])
            if (len(ids)<6 or ref['profile']!=dims[k]['profile']['photo'] or
                    ref['profile'] not in ids or not ref['technical'] or
                    not {'side','top'}<=views or not {'front','front3q'}&views or
                    not {'rear','rear3q'}&views):
                raise ValueError(f'Incomplete photographic review for {k}')
            if not ref['comparison']:
                raise ValueError(f'Missing comparison for {k}')
            used.update(ref['comparison'])
            for name,count in (('crown',7),('breadth',7),('waist',7),('roll',6),
                               ('intake',11),('rim',4)):
                if len(r[name])!=count:
                    raise ValueError(f'{k} invalid {name} station count')
            dimensions = tuple(tuple(r[j]) for j in ('crown','breadth','waist','intake'))
            if dimensions in groups:
                raise ValueError(f'Repeated side profile at {k}')
            groups.add(dimensions)
            if (settings(k)['stay'][0]=='v')!=('mirrorVane' in r):
                raise ValueError(f'{k} wrong mirror support')
            if year==2009:
                if set(r)&{'tower','gills','stack','fin','tray','flick','rail','shroud'}:
                    raise ValueError(f'{k} obsolete side devices')
                if 'pocket' not in r or not 450<r['entry']<625:
                    raise ValueError(f'{k} wrong position or exhaust type')
    if set(book['sketchfab'])!=used:
        raise ValueError('Missing or unused visual comparison')
    for k,item in book['sketchfab'].items():
        if (not item['source'].startswith('https://sketchfab.com/') or
                not all(item.get(f) for f in ('author','chassis','observation'))):
            raise ValueError(f'Check comparison {k}')
    print(f'{len(keys)} cars, {len(set(hashes.values()))} images, {len(used)} comparisons')
    return keys


def geometry(d,tri,label):
    """Clip entire triangles against the stepped limits, including LOD2."""
    x,y,z = tri.transpose(2,0,1)
    x,h = abs(x),z-d.floorZ
    cutoff = .375 if d.year==2009 else .5
    zones = {
        'width': (x-.7,),
        'rear 800': (x-cutoff,.8-y,h-.5),
        'rear 400': (x-cutoff,.4-y,h-.3),
        'height': (x-.3,h-.6),
    }
    if d.year==2009:
        cc = y-d.backY
        zones['taper'] = (cc-.625,.875-cc,x-.415+.7*(cc-.625))
        zones['front'] = (cc-.875,x-.24+.0787017*(cc-.875))
    else:
        zones['front wheel'] = (y-d.wb+.8,x-.4)
    if 'tower' in side98._spec(d) and label=='A':
        # The four 1998 configurations retain the pre-ban X wings.
        zones['height'] = (x-.3,h-.95)
    for name,constraints in zones.items():
        bad = forbidden(tri,constraints)
        if bad:
            yield f'{label} {name} at {bad} mm'
    a,b,c = tri.transpose(1,0,2)
    norm = np.linalg.norm(np.cross(a-b,a-c),axis=1)
    if (norm<1e-10).any():
        yield f'{label} {int((norm<1e-10).sum())} degenerate triangles'


class Skin(Casing):
    # The small screw heads seat through the flange, just as the rubber
    # hems sit in the duct. Both remain in the complete envelope check.
    def rod(self,*args,**kwargs):
        pass


def aperture_area(spec,rings):
    """Project both nominal exhaust apertures onto the curved deck.

    Subdivide the untrimmed surface, with the same eccentricity and
    separate radii as the recess in side98._deck_skin. Return mm².
    """
    half,front,rear,_ = side98._mm(spec['pocket'])
    cx,cy = side98._mm(spec['pipe'][:2])
    loops = []
    for r in np.linspace(0.,1.,9):
        ring = []
        for a in side98.arc(64):
            v = r*cos(a)
            x = cx+half*r*sin(a)*(1.+.11*v)
            y = cy+(front if v>=0 else rear)*v
            ring.append((x,y,side98._roof(rings,x,y)))
        loops.append(ring)
    p = np.asarray(loops)
    a,b,c,e = p[:-1,:-1],p[1:,:-1],p[1:,1:],p[:-1,1:]
    twice = np.linalg.norm(np.cross(b-a,c-a),axis=2).sum()
    twice += np.linalg.norm(np.cross(c-a,e-a),axis=2).sum()
    return twice*1e6


def skin(d,trees):
    """Check all non-neighbouring triangles on the positive half-shell.

    Port geometry, recesses and small appliances are reflected in X.
    Compare the airway with assembled parts, including the mirror mount.
    """
    rings = d.guide['side98'][1]
    clean = Skin(d,'Skin')
    spec = side98._spec(d)
    inside = side98._housing(d,clean,1,spec,d.podStations,rings)
    tri,tree = mesh(clean)
    hits = np.asarray(tree.overlap(tree))
    if hits.size:
        pairs = hits[hits[:,1]>hits[:,0]]
        a,b = tri[pairs].transpose(1,0,2,3)
        common = (abs(a[:,:,None]-b[:,None,:])<1e-7).all(axis=3).any(axis=(1,2))
        if not common.all():
            yield f'intersecting casing triangles {pairs[~common][0]}'
    duct = Part(d,'Interior')
    duct.grid('weave',side98._closed(inside),wrap=True)
    side98._cap(duct,inside[-1],'duct',False)
    _,port = mesh(duct)
    for label in ('tub','mirror','A'):
        if port.overlap(trees[label]):
            yield f'{label} enters the radiator'
    if 'mirrorVane' in spec and not trees['mirror'].overlap(trees['A']):
        yield 'detached external mirror'
    vents = Part(d,'Secondary outlets')
    if 'stack' in spec:
        side98._outlet(d,vents,1,spec,rings)
    if 'scoop' in spec:
        side98._scoop(d,vents,1,spec,rings)
    side98._vents(d,vents,1,rings,spec)
    if vents.pts:
        yield from mounted(d,vents,[tree])
    if d.year==2009:
        area = aperture_area(spec,rings)
        if area>50000:
            yield f'exhaust openings cover {area:.1f} mm²'
        for y,w,b,h,cut,stem,r,lift in d.podStations:
            if y<=d.backY+.45 and min(r,w-stem-.033,h-b-.037)<.075:
                yield f'insufficient shoulder radius at {y:.4f}'
    if d.exhaust=='low':
        return
    if trees['A'].overlap(trees['E']):
        yield 'vane through exhaust'
    # Probe 240 mm along the hot gas axis at 80.8 % of the bore. The
    # darker inner pipe, including its seating flange, is intentionally
    # retained outside the checked radius.
    sx,sy,angle,bore,clear,finish = spec['pipe']
    x,y,r,lift = side98._mm((sx,sy,bore*.5,clear))
    sn,cs = sin(radians(angle)),cos(radians(angle))
    pocket = 'pocket' in spec
    z = side98._roof(rings,x,y)+(lift if pocket else max(lift,r*cs+.013))
    if pocket:
        y += .022
    port = Part(d,'Exhaust clearance')
    rows = []
    for t in (0.,.042,.118,.24):
        rad = r*.808
        rows.append([(x+rad*sin(v),y-cs*t+rad*sn*cos(v),z+sn*t+rad*cs*cos(v))
                     for v in side98.arc(16)])
    port.grid('weave',rows,wrap=True)
    _,axis = mesh(port)
    for label,part in [('vane',trees['A']),('casing',tree),('engine cover',trees['cowl'])]:
        if axis.overlap(part):
            yield f'blocked exhaust by {label}'


def check(d,lod):
    d.lod,d.guide,d.parts = lod,{},{}
    flanks.floor(d)
    nose_shell(d)
    tub(d)
    backbone(d)
    flanks.pods(d)
    mirrors(d)
    trees = {}
    for key,part in [('tub','Monocoque • nose'),('mirror','Mirrors'),('cowl','Power unit • cowl')]:
        _,trees[key] = mesh(d.parts[part])
    # Isolate side hardware from the central mid-wing and the low outlets
    # at the diffuser. Both belong to separate assemblies.
    air,pipes = d.part('Air'),d.part('Pipes')
    if (d.exhaust!='low')!=('pipe' in side98._spec(d)):
        raise ValueError(f'{d.id} incorrect exhaust type')
    for s in (-1,1):
        side98.flow(d,air,s)
        if d.exhaust!='low':
            side98.periscope(d,pipes,s)
    issues = []
    budget = 0
    pieces = [('F',d.parts['Floor • plank and diffuser']),
              ('R',d.parts['Flanks • radiators']),('A',air),('E',pipes)]
    for key,part in pieces:
        if part.pts:
            tri,trees[key] = mesh(part)
            budget += len(tri)
            issues.extend(geometry(d,tri,key))
    issues.extend(mounted(d,air,[trees['F'],trees['R'],trees['tub']]))
    if pipes.pts:
        issues.extend(mounted(d,pipes,[trees['R']]))
    high = Part(d,'Airbox fins')
    upper98.sailplanes(d,high,upper98.profile(d.id))
    if high.pts:
        _,wings = mesh(high)
        for key in ('R','A','E'):
            if key in trees and wings.overlap(trees[key]):
                issues.append(f'{key} overlaps airbox fins')
    issues.extend(skin(d,trees))
    return budget,issues


def main():
    keys = validate_sources()
    requested = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    results = []
    errors = 0
    for key in requested or keys:
        if key not in keys:
            raise ValueError(f'Not a new 1998–2009 chassis: {key}')
        d = Car(INDEX[key],research(INDEX[key]))
        d.finish = Finish.layout(d)
        counts = []
        for lod in range(3):
            budget,issues = check(d,lod)
            errors += len(issues)
            if issues:
                print('FAIL',key,lod,', '.join(issues),flush=True)
            counts.append(budget)
        if not counts[0]>counts[1]>counts[2]:
            raise ValueError(f'{key} LOD sequence {counts}')
        print('TRI',key,*counts,flush=True)
        results.append(counts)
    if errors:
        raise ValueError(f'{errors} faults on {len(results)} chassis')
    print('Verified',len(results),'chassis, maximum triangles by LOD',np.max(results,axis=0))


if __name__=='__main__':
    main()
