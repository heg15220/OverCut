"""Sidepod regression in Blender. RF-3D-01/02/04/05/06 and SRS §7, ADR-001.

From tools/assets/formula, with optional model or season after -- :
    blender --background --factory-startup --threads 4 --python-exit-code 2 \
        --python research/side22/check.py -- 2026
Read-only. This is a geometric control on our skins, not FIA homologation.
"""
import json
import sys
from collections import Counter
from pathlib import Path

import numpy as np
from mathutils.bvhtree import BVHTree

HERE=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(HERE),str(HERE.parent/'.cache/atlas-libs')]
from build import Car, Finish
from design import INDEX, research
from shell import shell
from side22 import (_chimney, _coolers, _edge, _mouth, _outlet, _season,
                    _skin, _slit, _spec, boundaries, lookup, ratio, roof,
                    section, stations)


def catalogue():
    ids={key for key,v in INDEX.items() if not v['existing'] and 2022<=v['year']<=2026}
    signatures=set()
    for year in range(2022,2027):
        designs=_season(year)
        assert set(designs)=={k for k in ids if k.startswith(str(year)+'-')},year
        source=HERE/f'research/modern/{year}.json'
        evidence=json.loads(source.read_text(encoding='utf-8'))
        for key,row in designs.items():
            photos={v['sha256'][:16] for v in evidence[key]['sources'] if v.get('image')}
            assert len(set(row['source']))>=4 and set(row['source'])<=photos,key
            assert np.min(np.diff(np.asarray(row['sections'])[:,0]))>0,key
            assert len(row['sections'])>=10 and len(row['inlet'])==9,key
            signatures.add(json.dumps([row['sections'],row['profile'],row['inlet']]))
    assert len(signatures)==len(ids),'duplicate shoulder'
    return ids


def mesh(part):
    """The main shell, every louvre well and the internal screens must close."""
    part.join_skin()
    points=np.array(part.pts)
    assert np.isfinite(points).all() and np.isfinite(part.uv).all(),'non-finite mesh'
    _,inverse=np.unique(points.round(8),axis=0,return_inverse=True)
    ids=inverse.reshape(-1).tolist()
    edges=Counter((ids[f[j-1]],ids[k]) for f in part.faces for j,k in enumerate(f))
    repeated=[(a,b) for (a,b),n in edges.items() if a==b or n>1]
    open_edges=[(a,b) for a,b in edges if (b,a) not in edges]
    assert not repeated and not open_edges,('skin seams',len(repeated),len(open_edges))


def patches(part,first,last,label):
    """Reject collapsed quads, folds and non-neighbouring surface intersections."""
    faces=part.faces[first:last]
    quads=np.asarray([f for f in faces if len(f)==4])
    points=np.asarray(part.pts)
    a,b,c,d=points[quads].transpose(1,0,2)
    na,nb=np.cross(b-a,c-a),np.cross(c-a,d-a)
    assert min(np.linalg.norm(na,axis=1).min(),np.linalg.norm(nb,axis=1).min())>1e-12,label
    assert np.min(np.sum(na*nb,axis=1))>-1e-15,('folded',label)
    tri=BVHTree.FromPolygons(part.pts,faces)
    keys=[tuple(q) for q in points.round(7)]
    corners=[{keys[i] for i in f} for f in faces]
    crossing=[(i,j) for i,j in tri.overlap(tri) if i<j and not corners[i]&corners[j]]
    assert not crossing,('intersecting',label,crossing[:3])


def inlet(d,points):
    """Measure the flat 2026 aperture in its own local basis, C3.16.9."""
    line=np.asarray(points)
    vector=np.cross(line,np.roll(line,-1,axis=0)).sum(axis=0)*500000
    area=np.linalg.norm(vector)
    normal=vector/area
    axis=np.array([normal[1],-normal[0],0.])
    axis/=np.linalg.norm(axis)
    across=np.cross(normal,axis)
    span,height=np.ptp(line@axis)*1000,np.ptp(line@across)*1000
    yaw,pitch=np.rad2deg([np.arctan2(abs(normal[0]),abs(normal[1])),
                          np.arcsin(abs(normal[2]))])
    assert np.ptp(line@normal)<1.e-7,'non-planar inlet'
    assert yaw<=35 and pitch<=80,('inclination',yaw,pitch)
    assert span<=475 and height<=250 and area<=80000,('inlet',span,height,area)
    assert line[:,2].min()>=d.floorZ+.275 and line[:,1].min()>=d.wb-1.30,'inlet position'
    return area,span,height,yaw,pitch


def bounds(d,part):
    """Check all external and internal vertices of the main sidepod."""
    limits=boundaries(d)
    over=np.max([(x-lookup(limits,y),z-roof(d,y)) for x,y,z in part.pts],axis=0)
    assert np.max(over)<1e-6,('beam or roof',over*1000)


def aperture(d,x,y,z):
    """2022–25 Appendix 1 §15 or 2026 Appendix C2 §18, positive inside."""
    if d.year<2026:
        rear,front=.85,d.backY+.4
        low=.1+.30*ratio(y,rear,front)
        high=.4+.275*ratio(y,rear,d.backY)
        z1=d.floorZ+.7-(x-.10)/12
        z0=max(d.floorZ+.4,roof(d,y)-.2)
    else:
        rear,front=.8,d.wb-1.4
        low=.08+.30*ratio(y,rear,front)
        high=.4+.2*ratio(y,rear,1.65)
        z1=d.floorZ+.7
        z0=d.floorZ+.375
    return min(x-low,high-x,z-z0,z1-z,y-rear,front-y)


def outlets(d,spec,source):
    """Measure the skin area replaced by wells, before rolling back their lips."""
    rings,ports=_coolers(d,spec,source)
    assert len(ports)==sum(k[2] for k in spec.get('gills',[])),'slot count'
    surface=0.
    for j,(lo,hi,depth,_) in ports.items():
        a,b=rings[j],rings[j+1]
        margin=min(aperture(d,*q) for r in (a,b) for q in r[lo:hi+1])
        assert margin>=0 and 0<depth<=.05,('deck slot',j,margin*1000)
        for k in range(lo,hi):
            p,q,r,s=np.array([a[k],a[k+1],b[k+1],b[k]])
            surface+=.5*(np.linalg.norm(np.cross(q-p,r-p))+np.linalg.norm(np.cross(s-p,r-p)))
    assert surface<=.150,('deck aperture area',surface*1e6)
    if 'chimney' in spec:
        part=d.part('Test shoulder')
        openings=_chimney(d,part,1,spec)
        patches(part,0,len(part.faces),'shoulder blades')
        for opening in openings:
            margin,point=min((aperture(d,*q),q) for row in opening for q in row)
            assert margin>=0,('shoulder slot',margin*1000,point)
            q=np.asarray(opening)
            u,v=q[:-1,:-1],q[1:,1:]
            a,b=q[1:,:-1],q[:-1,1:]
            surface+=.5*(np.linalg.norm(np.cross(a-u,v-u),axis=2).sum()+
                         np.linalg.norm(np.cross(b-u,v-u),axis=2).sum())
        assert surface<=.150,('slot bank area',surface*1e6)
    return surface*1e6


def verify(d):
    spec=_spec(d)
    d.parts,d.mounts,d.aero_section,d.guide={},{},{},{}
    shell(d)
    guide=d.guide['side22']
    assert np.allclose(np.array(guide[1])*[-1,1,1],guide[-1]),'port symmetry'
    if not d.feature('mirror-spar'):
        assert set(d.guide['mirror'])=={-1,1},'mounts'
    src=[section(d,1,r) for r in stations(d)]
    surface=outlets(d,spec,src)
    part=d.part('Test sidepod')
    rings=_skin(d,part,1,spec,src)
    assert np.min(np.diff(np.array(rings)[:,:,1],axis=0))>0,'folded rib'
    assert np.allclose(_edge(spec),rings[-1]),'loose lip'
    a=len(part.faces)
    throat=_mouth(d,part,1,spec,rings[-1])
    b=len(part.faces)
    _outlet(d,part,1,rings[0])
    assert np.allclose(throat,guide[1]),'installed geometry'
    bounds(d,part)
    patches(part,0,a,'deck and shoulder')
    patches(part,a,b,'inlet and duct')
    patches(part,b,len(part.faces),'tail outlet')
    mesh(part)
    if 'stem' in spec:
        slit=d.part('Test vertical inlet')
        _slit(d,slit,1,spec)
        patches(slit,0,len(slit.faces),'stem')
        bounds(d,slit)
    return surface,inlet(d,throat) if d.year==2026 else None


def main():
    tags=set(sys.argv[sys.argv.index('--')+1:]) if '--' in sys.argv else set()
    ducts,slots=[],[]
    for key in sorted(catalogue()):
        row=INDEX[key]
        if tags and key not in tags and str(row['year']) not in tags:
            continue
        d=Car(row,research(row))
        d.finish=Finish.layout(d)
        for lod in range(3):
            d.lod=lod
            try:
                area,aperture_26=verify(d)
                slots.append(area)
                if aperture_26 is not None:
                    ducts.append(aperture_26)
            except Exception:
                print('Check',key,'LOD',lod,flush=True)
                raise
        d.finish.mapping_for.cache_clear()
        print('OK',key,flush=True)
    assert slots,'No selected car'
    print(f'{len(slots)} meshes, largest slot area in side22 {max(slots):.1f} mm²')
    if ducts:
        area,width,height,yaw,pitch=np.max(ducts,axis=0)
        print(f'2026 maximum opening {area:.1f} mm², width {width:.1f} mm, height {height:.1f} mm, '
              f'yaw {yaw:.1f}°, pitch {pitch:.1f}°')


if __name__=='__main__':
    main()
