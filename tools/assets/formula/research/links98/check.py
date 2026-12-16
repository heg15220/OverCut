"""Front pickups and driver sight lines in Blender at static ride height.

RF-3D-01/02/04/05/06, RNF-02/03/04, SRS §§7.2–7.3 and ADR-001.
The cockpit eye is the game datum. The test checks geometry against the
loaded surfaces, not the resolution of real-time reflections.
"""
from pathlib import Path
import sys
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(HERE),str(HERE.parent/'.cache/atlas-libs')]
from shapely import Polygon, union_all
from build import Car
from design import CACHE, INDEX, research
from series import selection, store
from probe import link_seats
from mirrors98 import eye, settings
from rolling import rolling


def ray_scene(d):
    # The front wing is below the light paths. Filter by Z extent while
    # keeping both the head surround and the oblique edges of the wheels.
    vertices=[]
    faces=[]
    regions=[]
    for name,p in d.parts.items():
        start=len(vertices)
        vertices.extend(p.pts)
        faces.extend(tuple(i+start for i in f) for f in p.faces
                     if any(p.pts[j][2]>.394 for j in f))
        regions.append((len(faces),name))
    tree=BVHTree.FromPolygons(vertices,faces)

    def trace(pt,axis,limit):
        hit,_,index,_=tree.ray_cast(pt,axis,limit)
        return next((name for end,name in regions if index is not None and end>index),None)
    return trace


def projection(part,a,b,axes):
    # Project actual facets, including the stalk, not the rectangle
    # enclosing the mirror or a convex hull across the foot of the stalk.
    pts=np.asarray(part.pts)[:,axes]*1000.
    return round(float(union_all([Polygon(pts[list(f)]).convex_hull
                                  for f in part.faces[a:b]]).area),2)


def main_checks(d):
    row=link_seats(d)
    faults=row['crossings'][:]
    faults.extend(name for name,v in row['depthsMm'].items() if v<3.)
    blocked=[]
    reflected=[]
    row.update(mirrors=[],blocked=blocked,reflected=reflected)
    trace=ray_scene(d)
    me=eye(d)
    p=d.parts['Mirrors']
    spec=settings(d.id)
    for s,mirror in sorted(d.guide['mirrors98'].items()):
        lens=mirror['glass']
        a,b=mirror['body']
        plan=projection(p,a,mirror['end'],[0,1])
        edge=projection(p,a,mirror['end'],[1,2])
        centre=mirror['eye']
        h,v,n=(mirror[k] for k in ('across','up','normal'))
        flat=np.asarray([((point-centre).dot(h),(point-centre).dot(v)) for point in lens])*1000
        size=np.ptp(flat,0)
        corner=spec['glass'][2]
        width=150 if d.year>=2002 else 120
        if size[0]<width-.01 or size[1]<49.99 or corner>10:
            faults.append(f'glass {s}')
        if np.max(abs(size-np.array(spec['glass'][:2])))>.02:
            faults.append(f'distorted {s}')
        if plan>(12000 if d.year>=2002 else 9000) or (d.year==2009 and edge>14000):
            faults.append(f'area {s} {plan} {edge}')
        if d.year>=2002 and (min(abs(q.x) for q in lens)<.25 or max(q.y for q in lens)-d.backY>.75):
            faults.append(f'position {s}')
        if (centre-me).normalized().reflect(n).dot((mirror['target']-centre).normalized())<.99999:
            faults.append(f'aim {s}')
        # A pinching stalk or upright must actually enter the housing.
        housing=BVHTree.FromPolygons(p.pts,p.faces[a:b])
        head=mirror['head']
        hit,normal,_,_=housing.find_nearest(head)
        seat=1000*(hit-head).dot(normal)
        if seat<1.:
            faults.append(f'head {s} {seat:.2f}')
        if 'mirrorVane' in d.guide:
            blade=d.parts['Aero • flow conditioners']
            point=BVHTree.FromPolygons(blade.pts,blade.faces).find_nearest(mirror['root'])
            reach=1000*point[3]
            if reach>5.:
                faults.append(f'fin {s} {reach:.1f}')
        else:
            body=d.parts['Monocoque • nose']
            hit,normal,_,_=BVHTree.FromPolygons(body.pts,body.faces).find_nearest(mirror['root'])
            reach=1000*(hit-mirror['root']).dot(normal)
            if reach<2.5:
                faults.append(f'foot {s} {reach:.1f}')
        aim=0
        for i in (-1,0,1):
            for j in (-1,0,1):
                q=centre+h*(i*.000357*size[0])+v*(j*.000307*size[1])
                inc=(q-me).normalized()
                forward=trace(me,inc,(q-me).length-.0006)
                if forward:
                    blocked.append((s,i,j,forward))
                bounce=inc.reflect(n)
                rear=trace(q+bounce*.001,bounce,9.)
                if rear:
                    reflected.append((s,i,j,rear))
                if not forward and not rear:
                    aim+=1
                if not i and not j and (forward or rear):
                    faults.append(f'centre {s} {forward or rear}')
        if aim<5:
            faults.append(f'field {s} {aim}/9')
        row['mirrors'].append(dict(side=s,planMm2=plan,sideMm2=edge,
                                  widthMm=round(float(size[0]),2),heightMm=round(float(size[1]),2),
                                  footMm=round(reach,3),headMm=round(seat,3),visible=aim))
    row['flags']=faults
    return row


def main():
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    keys=[key for key in selection(args or ['all']) if 1998<=INDEX[key]['year']<=2009]
    if not keys:
        raise ValueError('Specify at least one 1998–2009 chassis')
    rows=[]
    bad=[]
    for i,key in enumerate(keys):
        d=Car(INDEX[key],research(INDEX[key]))
        d.fit()
        for level in range(3):
            d.lod=level
            d.body()
            rolling(d)
            row=main_checks(d)
            if row['flags']:
                bad.append((key,level))
                print(key,level,row['flags'],flush=True)
            rows.append(dict(vehicle=key,level=level,**row))
        d.finish.mapping_for.cache_clear()
        if (i+1)%10==0:
            print(f'Checked {i+1}/{len(keys)}',flush=True)
    store(CACHE/'links98-audit.json',rows)
    print(f"{len(rows)} checks, {sum(r['links'] for r in rows)} links, {len(bad)} issues")
    if bad:
        raise RuntimeError(f'{len(bad)} front assembly failures')


if __name__=='__main__':
    main()
