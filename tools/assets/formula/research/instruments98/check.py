"""Blender 5.2 checks for RF-3D-01/02/04/05/06 and RNF-02/03/04.
SRS §7.2–7.3, ADR-001. Run from tools/assets/formula in background mode.

    blender --background --factory-startup --threads 4 --python-exit-code 2 \
        --python research/instruments98/check.py -- --cockpit --emit
    node research/instruments98/display.mjs

Use a year or chassis ID to select a subset. Without --emit this is read-only.
No production build, output directory or legacy car is touched.
"""
from collections import Counter
import json
from math import hypot, sin, cos
from pathlib import Path
import sys

from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np

HERE=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(HERE),str(HERE.parent/'.cache/atlas-libs')]
from PIL import Image
from build import Car,Finish
from design import CACHE,DATA,INDEX,research
import instruments
import instruments98 as boards
from livery import Brush,SWATCH,panel_bounds,uv_box
import pit


def data():
    keys={k for k,r in INDEX.items() if not r['existing'] and 1998<=r['year']<=2009}
    refs=json.loads(Path(__file__).with_name('references.json').read_text('utf8'))
    seen=set()
    stats=Counter()
    for year in range(1998,2010):
        table=boards._year(year)
        assert set(table)=={k for k in keys if INDEX[k]['year']==year},year
        for key,q in table.items():
            assert q['grade'] in ('photo','partial','inferred') and q['note'].strip(),key
            assert q['refs'] and all(refs[k]['url'].startswith('https://') for k in q['refs']),key
            assert 'basis' not in q or q['basis'] in keys and q['basis']!=key,key
            seen.update(q['refs'])
            stats[q['grade']]+=1
            assert all(button[2] in SWATCH for button in q['buttons']),key
            assert all(dial[3] in boards._RING for dial in q['dials']),key
            geometry(q,key)
    assert seen==set(refs),'unused source'
    print('Evidence',dict(stats),len(refs),'entries')
    return sorted(keys)


def clearance(edge,x,z):
    point=np.array([x,z])
    a=np.asarray(edge)
    ab=np.roll(a,-1,axis=0)-a
    at=np.sum((point-a)*ab,axis=1)/np.sum(ab*ab,axis=1)
    closest=a+ab*np.clip(at,0,1)[:,None]
    inside=False
    for (x0,z0),(x1,z1) in zip(edge,edge[1:]+edge[:1]):
        if (z0>z)!=(z1>z) and x<x0+(x1-x0)*(z-z0)/(z1-z0):
            inside=not inside
    return float(np.min(np.linalg.norm(closest-point,axis=1))) if inside else -1.


def geometry(q,key):
    edge=boards._corners(boards._mirror(boards._EDGES[q['plate']]),6,2)
    assert all(0<u<1 and 0<v<.935 for u,v in (boards._uv(*p) for p in edge)),key
    _,width,height,zc,*_=q['display']
    controls=[(x,z,7) for x,z,*_ in q['buttons']]+[(x,z,r) for x,z,r,*_ in q['dials']]
    for i,(x,z,r) in enumerate(controls):
        assert clearance(edge,x,z)>=r-.85,(key,'insufficient plate support',x,z)
        if not q['fixed']:
            distance=hypot(max(0,abs(x)-width*.5-7),max(0,abs(z-zc-4)-(height+17)*.5))
            assert distance>=r-.85,(key,'bezel clearance',x,z)
        for u,v,s in controls[i+1:]:
            assert hypot(x-u,z-v)>=r+s-1,(key,'overlapping controls',x,z,u,v)


def world(part):
    points=np.array(part.pts,dtype=float)
    if hasattr(part,'tilt'):
        s,c=sin(part.tilt),cos(part.tilt)
        origin=np.asarray(part.centre)
        points=(points-origin) @ np.array([[1.,0,0],[0,c,-s],[0,s,c]])+origin
    return points


def grips(d,p,arch):
    # Verify the generated sections themselves, independently of screen position.
    xyz=np.array(p.pts)
    n=d.level(16,9,5)
    anchors=[(105,-61,19),(119,-48,22),(121,-23,21),(121,6,19),(119,27,17),
             (122,48,21),(116,68,18),(93,73,17)]
    if arch:
        anchors.extend([(55,-75,16),(63,89,15)])
    else:
        anchors.extend([(75,-63,17),(75,67,16)])
    # Consecutive rows of the transported grip are circular sections with
    # their original 1.069 oval correction along the driver-facing vector.
    means=(np.cumsum(np.vstack([np.zeros((1,3)),xyz]),axis=0))
    centres=(means[n:]-means[:-n])/n
    for sign in (-1,1):
        for x,z,r in anchors:
            at=np.array([sign*x*.001,d.steerY-.002,d.steerZ+z*.001])
            index=np.argmin(np.sum((centres-at)**2,axis=1))
            ring=xyz[index:index+n]-at
            ring[:,1]/=1.069
            assert np.linalg.norm(centres[index]-at)<1e-6,(d.id,'grip centre',x,z)
            assert np.max(abs(np.linalg.norm(ring,axis=1)-.001*r))<1e-6,(d.id,'grip radius',x,z)


def instrument_mesh(d):
    corners=[]
    triangles=0
    bounds=np.array(panel_bounds('dash'))/2048.
    mapper=uv_box('dash')
    expected=[mapper(x,z) for x,z in [(0,0),(1,0),(1,1),(0,1)]]
    for part in d.parts.values():
        pos=world(part)
        assert len(part.sm)==len(part.ids)==len(part.faces),'face attributes'
        assert sum(len(f) for f in part.faces)==len(part.uv),'UV loop count'
        assert np.isfinite(pos).all() and np.isfinite(part.uv).all(),'non-finite asset'
        assert np.min(part.uv)>=0 and np.max(part.uv)<=1,'UV overrun'
        faces=np.array([f[:3] for f in part.faces],dtype=int)
        a,b,c=(pos[faces[:,i]] for i in range(3))
        assert np.min(np.linalg.norm(np.cross(a-b,a-c),axis=1))>1.e-14,'collapsed triangle'
        triangles+=sum(len(f)-2 for f in part.faces)
        start=0
        for face,slot in zip(part.faces,part.ids):
            end=start+len(face)
            u,v=part.uv[start]
            if slot==part.slots.get('Paint') and bounds[0]<=u<=bounds[2] and bounds[1]<=1-v<=bounds[3]:
                assert len(face)==4 and np.allclose(part.uv[start:end],expected),'LCD UV'
                assert (part.name=='steering_wheel')!=d.steering['fixed'],'LCD parent'
                corners.append(pos[list(face)])
            start=end
    assert len(corners)==1,'expected one active display surface'
    return triangles,corners[0]


def visibility(d,corners,cam):
    vertices=[]
    faces=[]
    for part in d.parts.values():
        start=len(vertices)
        vertices.extend(world(part))
        faces.extend(tuple(i+start for i in f) for f in part.faces)
    tree=BVHTree.FromPolygons(vertices,faces)
    steering=d.steering
    def to_blender(v):
        return Vector((v[0],-v[2],v[1]))
    screen=to_blender(steering['screen'])
    axis=to_blender(steering['normal'])
    up=to_blender(steering['up'])
    lcd=steering['lcdM']
    assert np.linalg.norm(corners.mean(axis=0)-np.array(screen))<2.e-6,'metadata displacement'
    assert np.linalg.norm((corners[1]-corners[0])-np.array([lcd[0],0,0]))<2.e-6,'width'
    assert np.linalg.norm((corners[2]-corners[1])-lcd[1]*np.array(up))<2.e-6,'height'
    assert abs(axis.dot(up))<1.e-6 and abs(axis.length-1)<1.e-6,'basis'
    eye=Vector((0,d.steerY-d.eyeBehind,d.steerZ+cam['driverEye']['fromWheel']['aboveM']))
    cfg=cam['wheelDisplay']
    layout=next(e for e in cfg['byEra'] if e['from']<=d.year<=e['to'])
    w,h=layout.get('size',cfg['size'])
    width=min(lcd[0],lcd[1]*w/h)
    height=width*h/w
    lift=cfg['onRim']['liftM']
    for i in range(-4,5):
        for j in range(-3,4):
            q=screen+axis*lift+Vector((i*width/8,0,0))+up*(j*height/6)
            direction=q-eye
            hit=tree.ray_cast(eye,direction,direction.length-.0001)
            assert hit[0] is None,('live readout hidden',i,j)
    return eye


def check(d,lod,cam,cockpit):
    d.lod=lod
    d.parts,d.guide={},{}
    pit.wheel(d)
    steering=d.steering
    assert steering['fixed']==boards.external(d)
    arch=steering['layout']=='arch' or steering['layout']=='segment' and d.year<=2000
    assert steering['rimM']==[.286,.215 if arch else .188]
    assert steering['node']['name']=='steering_wheel' and steering['node']['pivot']==steering['centre']
    assert np.allclose(steering['centre'],[0,d.steerZ,-d.steerY],atol=6.e-6,rtol=0.)
    wheel=d.parts['steering_wheel']
    assert wheel.tilt==(.144 if arch else .103)
    grips(d,wheel,arch)
    triangles,corners=instrument_mesh(d)
    if not lod:
        instruments.legends(Brush(Image.new('RGB',(1084,468)),aspect=1.50),d)
        instruments.digital(Brush(Image.new('RGB',(488,376)),aspect=2.17),d)
    if cockpit:
        import flanks
        import shell
        flanks.floor(d)
        shell.nose_shell(d)
        shell.tub(d)
        pit.bucket(d)
    eye=visibility(d,corners,cam)
    def glb(p):
        return [float(p[0]),float(p[2]),-float(p[1])]
    result=dict(id=d.id,year=d.year,wb=d.wb,steering=steering,
                corners=[glb(q) for q in corners],eye=glb(eye))
    return triangles,result


def main():
    args=set(sys.argv[sys.argv.index('--')+1:]) if '--' in sys.argv else set()
    tags=args-{'--cockpit','--emit'}
    cam=json.loads((DATA/'balance/cameras.json').read_text('utf8'))
    report=[]
    counts=[]
    for key in data():
        row=INDEX[key]
        if tags and key not in tags and str(row['year']) not in tags:
            continue
        d=Car(row,research(row))
        d.finish=Finish.layout(d)
        totals=[]
        for lod in range(3):
            try:
                count,result=check(d,lod,cam,'--cockpit' in args)
                if not lod:
                    report.append(result)
                else:
                    assert result==report[-1],'metadata changed at distance'
                totals.append(count)
            except Exception:
                print('Check',key,'LOD',lod,flush=True)
                raise
        d.finish.mapping_for.cache_clear()
        assert totals[0]>totals[1]>totals[2],(key,totals)
        counts.append(totals)
        print('OK',key,flush=True)
    assert report,'No cars selected'
    print('LODs',3*len(counts),'max instrument triangles',np.max(counts,axis=0))
    if '--emit' in args:
        output=CACHE/'instruments98-qa'/'runtime.json'
        output.parent.mkdir(exist_ok=True,parents=True)
        output.write_text(json.dumps(report),encoding='utf8')


if __name__=='__main__':
    main()
