"""Blender rear assembly checks. SRS RF-3D-01/05, RNF-02/03/04, §7.2 and ADR-001.

Measure three actual body LODs. This checks exterior geometry and camera
visibility. It is not a CFD or a homologation test.
"""
from pathlib import Path
import sys
import math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(HERE),str(HERE.parent/'.cache/atlas-libs')]
from build import Car
from design import CACHE, INDEX, research
from series import selection, store
from probe import rear_period, underbody
from finish import Finish
from rear98 import profile


def casting(d):
    points=[]
    faces=[]
    for part in d.parts.values():
        offset=len(points)
        points.extend(part.pts)
        faces.extend(tuple(offset+i for i in row) for row in part.faces
                     if any(part.pts[i][1]<0. for i in row))
    return BVHTree.FromPolygons(points,faces)


def check(d):
    margins,slots=rear_period(d)
    m=profile(d.id)
    data={name:np.asarray(p.pts) for name,p in d.parts.items() if p.pts}
    hits=underbody(d,data)
    collector=d.guide.get('collector98')
    stations,vanes=d.guide['diffuser98']
    if bool(collector)!=(d.year<2009) or ('deck' in m)!=('upperDuct98' in d.guide):
        raise ValueError(f'{d.id} incorrect tail topology')
    floor=np.asarray(d.guide['channels'])
    if np.min(np.diff(floor[:,:,0],axis=1))<=0 or np.min(np.diff(floor[:,0,1]))<=0:
        raise ValueError(f'{d.id} reversed tray station')
    reach,peak,side,count,sweep=m['diffuser']
    if len(vanes)!=count:
        raise ValueError(f'{d.id} passage count')
    if collector:
        margins['inboardWidth']=round(150-1000*max(row[-1][0] for row in collector),3)
        margins['outboardEnd']=round(stations[0][0][1]*1000,3)
    else:
        margins['rearward']=round(350+stations[0][0][1]*1000,3)
        margins['halfWidth']=round(500-1000*max(row[-1][0] for row in stations),3)
    if d.year>=2005:
        margins['underRise']=round((175 if d.year==2009 else 125)-
                                   1000*(max(pt[2] for r in stations for pt in r)-d.floorZ),3)
    for k,(crest,sole) in enumerate(vanes):
        margins[f'vein{k}']=round(min(pt[-1]-z for pt,z in zip(crest,sole))*1000,3)
    tree=casting(d)
    blocked=[]
    outlets=d.guide.get('outlets98',[])
    if len(outlets)!=(2 if d.exhaust=='low' else 0):
        raise ValueError(f'{d.id} low outlet count')
    rays=0
    for origin,alpha,r,rows in outlets:
        # The ring at the end of the bore is a planar cap, 93 mm in.
        axis=Vector((0.,math.cos(alpha),-math.sin(alpha)))
        for k in range(13):
            phi=math.tau*k/12
            dx=.66*r*math.sin(phi) if k else 0.
            dz=.66*r*math.cos(phi) if k else 0.
            q=Vector(origin)+Vector((dx,dz*math.sin(alpha),dz*math.cos(alpha)))
            hit,_,_,distance=tree.ray_cast(q-.42*axis,axis)
            rays+=1
            if hit is None or abs(distance-.513)>.001:
                blocked.append(('outlet',k,round(hit.y*1000) if hit else None))
    # Also look along the car's axis, not just down the bore, to detect
    # a support, rain lamp or boxed-in tail masking a round opening.
    for origin,_,_,_ in outlets:
        hit,_,_,_=tree.ray_cast(Vector(origin)-Vector((0,.42,0)),(0,1,0))
        rays+=1
        if hit is None or hit.y<=origin[1]+.025:
            blocked.append(('rear',0,round(hit.y*1000) if hit else None))
    z=d.floorZ+(.355 if d.year<=2006 else .300)
    for dx in (-.03,0.,.03):
        for dz in (-.035,0.,.035):
            hit,_,_,_=tree.ray_cast((dx,-.88,z+dz),(0,1,0))
            rays+=1
            if hit is None or abs(hit.y-d.tailY)>.012:
                blocked.append(('lamp',dx,round(hit.y*1000) if hit else None))
    return dict(margins=margins,slotMm=slots,blocked=blocked,below=hits,
                rays=rays,vents=len(d.guide['rear98'][2].interiors),outlets=len(outlets),
                reachMm=round(-(collector or stations)[0][0][1]*1000,2))


def main():
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    keys=[key for key in selection(args or ['all']) if 1998<=INDEX[key]['year']<=2009]
    if not keys:
        raise ValueError('Specify at least one 1998–2009 chassis')
    rows=[]
    bad=[]
    for key in keys:
        d=Car(INDEX[key],research(INDEX[key]))
        d.finish=Finish.layout(d)
        d.fit()
        for level in range(3):
            d.lod=level
            d.body()
            row=check(d)
            margins={name:v for name,v in row['margins'].items() if v<-.05}
            if row['blocked'] or row['below'] or margins:
                bad.append((key,level))
                print(key,level,row['blocked'][:3],row['below'],margins,flush=True)
            rows.append(dict(vehicle=key,level=level,**row))
        d.finish.mapping_for.cache_clear()
    store(CACHE/'rear98-audit.json',rows)
    print(f"{len(rows)} checks, {sum(r['rays'] for r in rows)} rays, {len(bad)} issues")
    if bad:
        raise RuntimeError(f'{len(bad)} rear assembly failures')


if __name__=='__main__':
    main()
