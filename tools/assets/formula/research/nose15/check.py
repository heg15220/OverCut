"""Front shell regression, RF-3D-01/02/04/05/06, RNF-02/03/04, SRS §7, ADR-001.

Run in Blender from tools/assets/formula with
    blender --background --factory-startup --threads 4 --python-exit-code 2 \
        --python research/nose15/check.py -- 2017
Omit the filter for the complete 2015–21 batch. No files are generated.
These are visual geometry checks, not a reconstruction of any internal
impact structure or a test of FIA homologation.
"""
import json
import sys
from collections import Counter
from pathlib import Path
import numpy as np

HERE=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(HERE),str(HERE.parent/'.cache/atlas-libs')]
from build import Car
from design import INDEX, research
from frontdatum import pylon_z
from metrology import read_sheet
from nose15 import _Forebody, _table, supports


def section_area(half,upper=False):
    """Trapezoid rule in the actual tessellated XZ polygon, in mm².

    Clip segments crossing the bottom edge of the upper 100 mm as well.
    The cheek returns can slope uphill, hence signed contributions.
    """
    x,z=half[:,:,0],half[:,:,2]
    dx=x[:,1:]-x[:,:-1]
    a,b=z[:,:-1],z[:,1:]
    if not upper:
        return np.sum((x[:,:-1]+x[:,1:])*(a-b),axis=1)
    cut=np.max(z,axis=1)[:,None]-100.
    delta=b-a
    f=np.clip(np.divide(cut-a,delta,out=np.zeros_like(delta),
                        where=np.abs(delta)>1e-8),0.,1.)
    crossing=x[:,:-1]+dx*f
    lo=np.where(a<cut,crossing,x[:,:-1])
    hi=np.where(b<cut,crossing,x[:,1:])
    return np.sum((lo+hi)*(np.maximum(a,cut)-np.maximum(b,cut)),axis=1)


def topology(part,opening):
    """No exposed edge inside the shell, through ducts or on a stay."""
    part.join_skin()
    pts=np.asarray(part.pts)
    assert np.isfinite(pts).all() and np.isfinite(part.uv).all(),part.name
    corners=np.asarray([face[:3] for face in part.faces],dtype=int)
    a,b,c=(pts[corners[:,i]] for i in range(3))
    area=np.linalg.norm(np.cross(a-b,a-c),axis=1)
    assert np.min(area)>1e-14,(part.name,'collapsed triangle')
    _,indices=np.unique(np.round(pts,8),axis=0,return_inverse=True)
    ids=indices.reshape(-1).tolist()
    edges=Counter((ids[face[j-1]],ids[k]) for face in part.faces for j,k in enumerate(face))
    assert all(a!=b and n==1 for (a,b),n in edges.items()),part.name
    holes=[(a,b) for a,b in edges if (b,a) not in edges]
    assert len(holes)==opening,(part.name,len(holes),opening)
    if opening:
        y0=np.min(pts[:,1])
        ring={ids[i] for i,v in enumerate(pts[:,1]) if abs(v-y0)<1e-7}
        assert all(a in ring and b in ring for a,b in holes),'seam away from scuttle'


def shell(d,body):
    body.geometry()
    rings=np.array([body.cross(i) for i in range(len(body.rows))])*1000
    axis=rings[:,0,1]
    assert np.min(np.diff(axis))>0,'folded stations'
    D=body.station(body.tip-.050)
    E=body.station(body.tip-.150)
    end=body.station(d.wb+.150)
    areas=section_area(rings[[D,E]],True)
    assert np.all(areas>[9000,20000]),('section area',areas)
    beam=2*rings[[D,E],:,0].max(axis=1)
    assert np.all(beam<=[140.001,330.001]),('width D/E',beam)
    low=rings[D,:,2].min()-d.floorZ*1000
    assert low>=134.999,('D height',low)
    # Include the midpoints of the actual skins between two sampled
    # stations. Duct walls and separate overlays are not structural.
    region=rings[end:E+1]
    region=np.concatenate((region,(region[1:]+region[:-1])*.5))
    target=np.interp(region[:,0,1],[axis[end],axis[E]],[60000,20000])
    margin=np.min(section_area(region)-target)
    assert margin>=0,('taper',margin)
    body.skin()
    topology(body.p,2*(len(body.half)-1))
    return *areas,margin


def envelope(d,body,points,mode):
    x,y,z=np.asarray(points).T
    xf=(y-d.wb)*1000
    lateral=np.abs(x)*1000
    h=(z-d.floorZ)*1000
    a=read_sheet('modern',d.year)[d.id]['loftGuide']['xaAheadMm']
    slope=330./((body.tip-d.wb)*1000-50-a)
    ceiling=np.where(xf<a,625.,np.maximum(220.,550.-(xf-a)*slope))
    if mode=='camera':
        assert xf.min()>=150 and xf.max()<=450 and lateral.min()>150,'camera location'
        if d.year==2015:
            ceiling[:]=525.
        assert h.min()>=325,'camera bottom'
    elif mode=='cape':
        bound=np.maximum(165.,240.-(xf+430.)*np.tan(np.deg2rad(4.5)))
        assert np.all(lateral<=bound+.01),('cape width',np.max(lateral-bound))
        assert np.all(h>=135.-.01),'cape clearance'
    assert np.all(h<=ceiling+.01),(mode,'height',np.max(h-ceiling))


def details(d,body):
    def group(tag):
        _,a,b=tag
        return body.p.pts[a:b]
    if body.spec.get('cape'):
        body.cape()
        envelope(d,body,group(d.guide['cape']),'cape')
    if body.spec.get('fins'):
        body.horns()
        for fin in d.guide['noseFins']:
            envelope(d,body,group(fin),'fins')
    body.cameras()
    assert len(d.guide['noseCameras'])==2
    for camera in d.guide['noseCameras']:
        envelope(d,body,group(camera),'camera')


def stays(d):
    part=d.part('front_wing')
    supports(d,part)
    topology(part,0)
    pts=np.asarray(part.pts)
    for x,y,z in pts[pts[:,2]<d.floorZ+.125-1e-6]:
        assert abs(z-pylon_z(d,x,y))<1e-7,'floating foot'
    x,y,z=pts.T
    halves=[]
    for side in (-1,1):
        a,b=[pts[(side*x>0)&(np.abs(z-d.floorZ-mm*.001)<1e-6),:2]*1000 for mm in (125,135)]
        assert len(a)>=8 and np.allclose(a,b),'stay section'
        assert np.ptp(a[:,0])<=25.,'stay thickness'
        u,v=(a-a.mean(axis=0)).T
        order=np.argsort(np.arctan2(v,u))
        u,v=u[order],v[order]
        halves.append(.5*abs(np.dot(u,np.roll(v,1))-np.dot(v,np.roll(u,1))))
    assert abs(halves[0]-halves[1])<.001 and sum(halves)<5000.,('stay total',halves)
    return sum(halves)


def references(catalog):
    refs=_table('references')
    assert set(refs['models'])==catalog,'references index'
    for year in range(2015,2022):
        source=HERE/f'research/modern/{year}.json'
        evidence=json.loads(source.read_text(encoding='utf-8'))
        assert refs['rules'][str(year)].startswith('https://')
        for key in catalog:
            if not key.startswith(str(year)):
                continue
            row=refs['models'][key]
            photos={v['sha256'][:16] for v in evidence[key]['sources'] if v.get('image')}
            assert len(row['photos'])>=3 and set(row['photos'])<=photos,key
            assert set(row['links'])<=set(refs['articles']),key


def main():
    tags=set(sys.argv[sys.argv.index('--')+1:]) if '--' in sys.argv else set()
    catalog={key for key,v in INDEX.items() if not v['existing'] and 2015<=v['year']<=2021}
    assert set(_table('sections'))==set(_table('mounting'))==catalog
    references(catalog)
    audit=[]
    for key in sorted(catalog):
        row=INDEX[key]
        if tags and key not in tags and str(row['year']) not in tags:
            continue
        d=Car(row,research(row))
        d.fit()
        for lod in range(3):
            d.lod=lod
            d.parts,d.guide={},{}
            try:
                body=_Forebody(d)
                profile=shell(d,body)
                details(d,body)
                audit.append((*profile,stays(d)))
            except Exception:
                print('Check',key,'LOD',lod,flush=True)
                raise
        d.finish.mapping_for.cache_clear()
        print('OK',key,flush=True)
    assert audit,'No selected car'
    lower=np.min(audit,axis=0)
    print(f'{len(audit)} meshes, min D/E {lower[0]:.1f}/{lower[1]:.1f} mm², '
          f'min taper margin {lower[2]:.1f} mm², max pair {np.max(audit,axis=0)[3]:.1f} mm²')


if __name__=='__main__':
    main()
