"""Front assembly development tool for Blender, no scene export.

RF-3D-01/02/04/05/06, RNF-02/03/04, SRS §§7.2–7.3, ADR-001.
"""
from pathlib import Path
import sys
import numpy as np
from mathutils.bvhtree import BVHTree

HERE=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(HERE),str(HERE.parent/'.cache/atlas-libs')]
from build import Car, Finish, INDEX, research
from probe import front_clearance
from series import selection
from shell import nose_shell
from wings import frontwing


def margins(key,lod):
    d=Car(INDEX[key],research(INDEX[key]))
    d.finish=Finish.layout(d)
    d.lod=lod
    d.parts={}
    d.aero_section={}
    nose_shell(d)
    frontwing(d)
    data={name:np.asarray(p.pts) for name,p in d.parts.items() if p.pts}
    if not all(np.isfinite(v).all() for v in data.values()):
        raise ValueError(f'Invalid mesh {key}')
    limits=front_clearance(d,data)
    def tree(part):
        return BVHTree.FromPolygons(part.pts,part.faces)
    shell=tree(next(p for key,p in d.parts.items() if not key.startswith('front_wing')))
    blade=tree(d.parts['front_wing'])
    checks={'nose':shell,'left':tree(d.parts['front_wing_ep_l']),'right':tree(d.parts['front_wing_ep_r'])}
    for name,obj in checks.items():
        if not blade.overlap(obj):
            print(key,lod,'missing',name)
            limits[name]=-1
    vertex=np.concatenate([v for k,v in data.items() if k.startswith('front_wing')])
    wheel=vertex[np.abs(vertex[:,0])>(d.axles[0]-d.tyreF)*.5]
    if len(wheel):
        limits['tyre']=float(1000*(np.hypot(wheel[:,1]-d.wb,wheel[:,2]-d.radF).min()-d.radF))
    for lo,hi in d.aero_section['front']['gapsMm']:
        limits.update(lowerGap=lo-5,upperGap=15-hi)
    d.finish.mapping_for.cache_clear()
    return limits


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:]
    cars=selection(args)
    count=0
    worst={}
    for key in cars:
        if not 1988<=INDEX[key]['year']<=1996:
            raise ValueError(key)
        for lod in range(3):
            limits=margins(key,lod)
            for k,v in limits.items():
                worst[k]=min(worst.get(k,(float('inf'),key,lod)),(round(v,3),key,lod))
            count+=1
    print(count,'front assemblies, smallest margins (mm)',worst)
    if any(v[0]<-.1 for v in worst.values()):
        raise ValueError('Front assembly outside envelope')
