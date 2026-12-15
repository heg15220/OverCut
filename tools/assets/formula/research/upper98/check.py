"""Blender diagnostic for the 1998–2009 intake. Run with -- 1998 [year or id...].

Reads the project's real helmet geometry with its installed compression.
Tests the back of the helmet and ray casts through the open bore to the
mesh screen. Lighting, black body paint and the camera cannot mask a hit.
"""
from pathlib import Path
import json
import subprocess
import sys
import numpy as np
from mathutils.bvhtree import BVHTree

HERE=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(HERE),str(HERE.parent/'.cache/atlas-libs')]
from build import Car
from design import CACHE, DATA, ASSETS, INDEX, research, load
from series import selection, store
from finish import Finish
from flanks import floor
import cowling
from shell import backbone


def helmets():
    library=load(DATA/'manager-helmets.json')['helmets']
    seen={}
    for shell in ('1997','2003'):
        model=next(m for m in library if m['shell']==shell)
        for lod,asset in enumerate(model['lods']):
            blob=subprocess.check_output(['node',str(HERE/'research/chassis/measure.mjs'),
                                          str(ASSETS/asset['file']),asset['sha256']])
            head,buf=blob.split(b'\n',1)
            count=sum(n for node,mat,n in json.loads(head))
            vertices=np.frombuffer(buf,dtype='<f4').reshape((3*count,3))*.001
            # Only the rear hemisphere can touch the intake. The maximum
            # aft excursion includes a full 15 degree turn in either sense.
            turns=np.radians(np.arange(-15,16,5))
            y=(np.cos(turns[:,None])*vertices[:,1]+np.sin(turns[:,None])*vertices[:,0])
            seen[shell,lod]=np.stack((y.min(axis=0),vertices[:,2]),axis=1)
        # A two-level helmet uses its last mesh on the far chassis.
        for lod in range(len(model['lods']),3):
            seen[shell,lod]=seen[shell,lod-1]
    return seen


def check(d,casque):
    from mathutils import Vector
    neck=d.guide['throat98']
    throat=np.asarray(neck[-1][:-1],dtype=float)
    centre=np.mean(throat,axis=0)
    part=d.parts['Power unit • cowl']
    tree=BVHTree.FromPolygons(part.pts,part.faces)
    screen=next(i for i,row in enumerate(part.faces)
                if len(row)==len(throat) and np.allclose(np.array([part.pts[j] for j in row]),throat,atol=.000001))
    misses=[]
    for t in (0.,.42,.82):
        for x,y,z in centre+(throat-centre)*t:
            hit,_,face,_=tree.ray_cast(Vector((x,d.headY,z)),(0,-1,0))
            if face!=screen:
                misses.append((round(x*1000),round(z*1000),round(hit.y*1000) if hit else None,face))
        if t==0. and misses:
            break
    # Distance along the car to a conservative, transverse envelope of
    # the helmet. Interpolate the sampled aft limits with a 5 mm overlap.
    rear=d.headY+casque[:,0]
    z=d.headZ+casque[:,1]
    lo=np.arange(z.min(),z.max()+.003,.003)
    h=np.minimum.reduceat(rear[np.argsort(z)],np.minimum(np.searchsorted(np.sort(z),lo),len(z)-1))
    h=np.minimum.reduce([h,np.r_[h[0],h[:-1]],np.r_[h[1:],h[-1]]])
    pts=np.array(part.pts)
    m=pts[(pts[:,2]>=z.min())&(pts[:,2]<z.max())&(np.abs(pts[:,0])<=.154)]
    distance=(np.interp(m[:,2],lo,h)-m[:,1]).min()
    entry=d.guide['intakeRings'][0][-1]
    x,y,v=np.array(entry).T
    area=.5*abs(np.dot(x[:-1],v[1:])-np.dot(v[:-1],x[1:]))
    gap=round(float(distance*1000),2)
    if not .007<area<.035:
        raise ValueError(f'{d.id} projected area {area}')
    return dict(blocked=len(misses),sample=misses[:4],helmetMm=gap,
                openingMm2=round(float(area)*1e6),rays=3*len(throat))


def main():
    keys=selection(sys.argv[sys.argv.index('--')+1:]) if '--' in sys.argv else selection(['all'])
    keys=[key for key in keys if 1998<=INDEX[key]['year']<=2009]
    clearance=helmets()
    bad=[]
    rows=[]
    for key in keys:
        d=Car(INDEX[key],research(INDEX[key]))
        d.finish=Finish.layout(d)
        # Match the metrology fit before inspecting the simplified shells.
        d.fit()
        for level in range(3):
            d.lod=level
            d.parts={}
            d.guide={}
            floor(d)
            backbone(d)
            tag='1997' if d.year<2003 else '2003'
            result=check(d,clearance[tag,level])
            report=cowling.measurements(d)
            if result['blocked'] or result['helmetMm']<.5 or min(report['margins'].values())<0.:
                bad.append((key,level))
                print(key,level,result,report['margins'],flush=True)
            rows.append(dict(vehicle=key,level=level,**result))
        d.finish.mapping_for.cache_clear()
    store(CACHE/'upper98-audit.json',rows)
    print(f"{len(rows)} checks, {sum(r['rays'] for r in rows)} rays, minimum {min(r['helmetMm'] for r in rows)} mm")
    if bad:
        raise RuntimeError(f'{len(bad)} induction failures')


if __name__=='__main__':
    main()
