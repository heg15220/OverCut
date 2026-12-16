"""Nose verification, RF-3D-01/02/04/05/06, RNF-02/03/04, SRS §7, ADR-001.

From tools/assets/formula in Blender 5.2
    blender --background --factory-startup --threads 4 --python-exit-code 2 \
        --python research/nose98/check.py -- 2004 2005-red-bull-rb1
Use no filters for the full batch. No files are generated.
Checks the external mesh only, not the structure or its homologation.
"""
import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path

from mathutils.bvhtree import BVHTree
import numpy as np

HERE=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(HERE),str(HERE.parent/'.cache/atlas-libs')]
from build import Car
from design import INDEX, research
from nose98 import _Nose, _read, nose


def mesh(part):
    points=np.asarray(part.pts)
    assert np.isfinite(points).all() and np.isfinite(part.uv).all(),'non-finite asset'
    assert len(part.faces)==len(part.ids)==len(part.sm),'missing face data'
    assert sum(map(len,part.faces))==len(part.uv),'missing UV'
    corners=np.asarray([f[:3] for f in part.faces],dtype=int)
    a,b,c=(points[corners[:,i]] for i in range(3))
    area=np.linalg.norm(np.cross(a-b,a-c),axis=1)
    assert np.min(area)>1e-14,('collapsed triangle',np.min(area))
    return points


def topology(part,n):
    """The only allowed boundary of the complete shell is its cockpit joint."""
    part.join_skin()
    points=mesh(part)
    edges=Counter((f[j-1],k) for f in part.faces for j,k in enumerate(f))
    assert all(a!=b and k==1 for (a,b),k in edges.items()),'folded seam'
    holes=[(a,b) for a,b in edges if (b,a) not in edges]
    assert len(holes)==6*n,('hole',len(holes),6*n)
    y0=np.min(points[:,1])
    ring={i for i,y in enumerate(points[:,1]) if abs(y-y0)<1e-7}
    assert all(a in ring and b in ring for a,b in holes),'seam away from scuttle'
    tree=BVHTree.FromPolygons(points.tolist(),part.faces)
    incident=list(map(set,part.faces))
    folded=[(i,j) for i,j in tree.overlap(tree)
            if i<j and incident[i].isdisjoint(incident[j])]
    assert not folded,('self-intersections',len(folded),folded[:1])


def section(d,body):
    """Compute signed, full-ring areas at the actual tessellated stations."""
    rings=np.asarray(d.guide['noseSkin'])*1000.
    axis=rings[:,0,1]
    assert np.min(np.diff(axis))>0,'folded stations'
    assert np.allclose(rings[:,:,1],axis[:,None]),'skewed panel'
    x,z=rings[:,:,0],rings[:,:,2]
    assert np.max(abs(x[:,1:]+x[:,:0:-1]))<1e-5,'asymmetric beam'
    assert np.max(abs(z[:,1:]-z[:,:0:-1]))<1e-5,'asymmetric crown'
    # Front bulkhead proxy for art direction. A-A in the FIA drawing
    # references the cockpit template. There is no fixed XF for that line.
    bulk=np.argmin(abs(axis-(d.wb+.150)*1000.))
    assert abs(axis[bulk]-(d.wb+.150)*1000.)<.001,'bulkhead station'
    assert np.ptp(x[bulk])>=299.99 and np.ptp(z[bulk])>=274.99,'bulkhead size'
    areas=.5*np.sum(np.roll(z,1,axis=1)*x-np.roll(x,1,axis=1)*z,axis=1)
    assert np.all(areas>0),'folded meridian'
    plane=1000.*body.tip-50.
    i=np.argmin(abs(axis-plane))
    assert abs(axis[i]-plane)<1e-6,'missing reference plane'
    area=areas[i]
    assert area>=9000.,('50 mm area',area)
    # The frontal projection of any aperture on the 2009 shell
    # must fit in 1500 mm². Its outside lip is a conservative proxy.
    if d.year==2009 and 'feed' in body.spec:
        assert 'pair' not in body.spec and areas[-1]<=1500.,('inlet',areas[-1])
    if d.year==2009:
        pts=rings[axis>=d.wb*1000.+450.]
        fall=np.min(pts[:,:,2])-1000.*d.floorZ
        assert fall>=200.,('2009 clearance',fall)
    return area


def details(d,body):
    d.parts,d.guide={},{}
    nose(d)
    part=d.parts[body.p.name]
    points=mesh(part)
    spec=body.spec
    fins=d.guide.get('noseFins',[])
    assert len(fins)==2*len(spec.get('fins',[])),'missing fins'
    for inside,outside in fins:
        for x,y,z in inside:
            assert body.skin(y,z)>abs(x),'floating fin'
        assert min(abs(x) for x,y,z in outside)>max(abs(x) for x,y,z in inside),'buried fin'
    cameras=d.guide.get('noseCameras',[])
    sides=spec.get('cameraSides',[-1,1]) if 'camera' in spec else []
    assert len(cameras)==len(sides),'missing cameras'
    if d.year==2009:
        assert set(sides)=={-1,1},'missing 2009 position 2 housing'
    for name,i,j in cameras:
        pts=points[i:j]
        assert name==part.name and len(pts)>0
        # Test the actual moulding, independently of extra screws or lens.
        count=d.level(20,12,8)*d.level(8,6,4)
        offset=[abs(x)-body.skin(y,z) for x,y,z in pts[:count]]
        assert min(offset)<0<max(offset),'camera mounting'
        assert np.max(abs(pts[:,0]))<=.250001,'camera width'
    if spec.get('fork'):
        links=d.guide['tusks']
        assert set(links)=={-1,1}
        for s in (-1,1):
            z=np.asarray(links[s])[:,:,2]*1000.
            assert np.allclose(z,[[445.],[430.],[415.]]),'FW26 rails'
    x,y,z=points.T
    span=np.max(abs(x[y>=d.wb-.330]))
    assert span<=.250001,('lateral envelope',span)
    if d.year==2009:
        levels=(z[y>d.wb+.450]-d.floorZ)*1000.
        assert min(levels)>=200.,('2009 forward detail',min(levels))
    return sum(len(f)-2 for f in part.faces)


def check(d,lod):
    d.lod=lod
    d.parts,d.guide={},{}
    body=_Nose(d)
    # Omit separate wires and bars from the manifold test, but restore
    # these in the assembled mesh check. Keep inlet rims and blind wells.
    body.spec={k:v for k,v in body.spec.items() if k not in ('meshPitch','bars')}
    area=section(d,body)
    body.paint()
    topology(body.p,body.n)
    return area,details(d,body)


def sources(year,catalog):
    """Check page indices and photo identities without downloading any photos."""
    base=HERE/'research'/'v10'
    a=json.loads((base/f'{year}.json').read_text(encoding='utf8'))
    b=json.loads((base/'dimensions'/f'{year}.json').read_text(encoding='utf8'))
    records=_read(year)
    assert set(records)=={k for k in catalog if k.startswith(str(year))},year
    for key,spec in records.items():
        shots,pages=spec['photos'],spec['pages']
        assert len(shots)==len(set(shots))==len(pages)>=4,key
        profile=b[key]['profile']
        assert profile['photo'] in shots and spec['note'].strip(),key
        survey=[profile,*profile['forebody']['angles']]
        for identity,page in zip(shots,pages):
            assert re.fullmatch(r'[0-9a-f]{20}',identity),key
            code=re.fullmatch(r'([AD])(\d+)-([0-9a-f]{10})',page)
            assert code,(key,page)
            kind,number,digest=code.groups()
            n=int(number)
            ref=(a if kind=='A' else b)[key]['sources'][n]
            url=ref['url'] if isinstance(ref,dict) else ref
            assert hashlib.sha256(url.encode()).hexdigest()[:10]==digest,(key,page)
            if kind=='D':
                assert any(t['src']==n and t['photo']==identity for t in survey),key
            elif ref.get('samples'):
                assert identity in {p['id'] for p in ref['samples']},key
        rows=spec['rows']
        assert len(rows)>=7 and rows[1][0]==0 and rows[2][0]==150,key
        assert all(p[0]<q[0] for p,q in zip(rows,rows[1:])),key
        assert all(w>0 and lo<hi for _,w,lo,hi in rows),key


def main():
    tags=set(sys.argv[sys.argv.index('--')+1:]) if '--' in sys.argv else set()
    catalog={key for key,v in INDEX.items() if not v['existing'] and 1998<=v['year']<=2009}
    refs=json.loads(Path(__file__).with_name('references.json').read_text(encoding='utf8'))
    assert set(refs['supplement'])<=catalog,'unknown reference'
    for group in refs['supplement'].values():
        assert all(p['label'] and p['note'] and p['url'].startswith('https://') for p in group)
    for year in range(1998,2010):
        assert refs['rules'][str(year)].startswith('https://')
        sources(year,catalog)
    audit=[]
    for key in sorted(catalog):
        row=INDEX[key]
        if tags and key not in tags and str(row['year']) not in tags:
            continue
        d=Car(row,research(row))
        d.fit()
        for lod in range(3):
            try:
                audit.append(check(d,lod))
            except Exception:
                print('Check',key,'LOD',lod,flush=True)
                raise
        counts=[count for _,count in audit[-3:]]
        assert counts[0]>counts[1]>counts[2],(key,counts)
        d.finish.mapping_for.cache_clear()
        print('OK',key,flush=True)
    assert audit,'No selected car'
    area=min(a for a,_ in audit)
    counts=np.asarray([n for _,n in audit]).reshape(-1,3)
    print(f'{len(audit)} meshes, min area at 50 mm {area:.1f} mm², '
          f'max triangles by LOD {counts.max(axis=0).tolist()}')


if __name__=='__main__':
    main()
