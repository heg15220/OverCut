"""Regression tests for the 2022–26 nose paint and air-data equipment.

RF-3D-01/02/04/05/06 and RNF-02/03/04, SRS §7.2.
Run in Blender with --background --factory-startup --threads 4
--python-exit-code 1 --python research/nosepaint/verify.py.
Optional chassis IDs follow --. No files are exported.
"""
from pathlib import Path
import json
import sys
from unittest.mock import patch

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree


HERE = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(HERE), str(HERE.parent/'.cache'/'atlas-libs')]

from PIL import Image
from build import Car
from design import INDEX, research
from finish import Finish
from livery import Brush, panel_bounds, panel_aspects, region_colors
from paint.modern import nose22
from paint.modern.nose22 import Profile, Sheet, SENSORS
from paint.modern.nosepaint22 import PAINTERS, CHEEKS
from shell import nose_shell
from surface import Part


def layout_issues(key,sheet):
    probe=sheet.profile
    fairing,whips,tube=SENSORS[key]
    zones=[]
    if fairing:
        t,w,h,*_=fairing
        zones.append(('cover',t,0,w,h))
    for t,x,*_ in whips:
        zones.append(('aerial',t,x,22,22))
    if tube:
        t,_,chord,*_=tube
        zones.append(('pitot',t,0,29,chord*1.16))
    for label,t,x,w,h in sheet.marks:
        z=probe.distance(t)
        left,right=x-w*.5,x+w*.5
        a,b=z-h*.5,z+h*.5
        if a<0 or b>probe.height:
            yield f'{label} t={t:.3f} beyond top chart'
        for j in probe.joints:
            gap=abs(probe.distance(j)-z)-h*.5
            if gap<1.0:
                yield f'{label} t={t:.3f} seam {j:.3f} gap={gap:.1f} mm'
        arc=np.interp(np.linspace(a,b,13),probe.meridian,probe.arc[:,-1])
        margin=float(np.min(arc)-abs(x)-w*.5)
        if margin<.5:
            yield f'{label} t={t:.3f} edge {margin:.2f} mm'
        for kind,s,c,d,l in zones:
            hz=probe.distance(s)
            gap=max(left-c-d*.5,c-right-d*.5,abs(hz-z)-(l+h)*.5)
            if gap<.5:
                yield f'{label} t={t:.3f} overlaps {kind} by {-gap:.2f} mm'
    for i,(l1,t,x,w,h) in enumerate(sheet.marks):
        z=probe.distance(t)
        for l2,tt,xx,ww,hh in sheet.marks[:i]:
            gap=max(abs(z-probe.distance(tt))-(h+hh)*.5,abs(x-xx)-(w+ww)*.5)
            if gap<-.5:
                yield f'{l1} t={t:.3f} overlaps {l2} by {-gap:.2f} mm'


def chart(key,d):
    profile=Profile(d)
    if not (np.diff(profile.t).min()>0 and np.diff(profile.axis).min()>0 and
            np.diff(profile.arc).min()>0 and np.diff(profile.shoulder).min()>0 and
            np.diff(profile.meridian).min()>0 and profile.arc.max()<.5*Sheet.WIDTH):
        raise ValueError(f'{key} UV fold or insufficient chart area')
    plate=Sheet(profile)
    colors=region_colors(d,False)
    PAINTERS[key](plate,d,colors)
    issues=list(layout_issues(key,plate))
    if issues:
        raise ValueError(f'{key} ' + ', '.join(issues))

    def tile(name):
        u,v,a,z=panel_bounds(name)
        return Image.new('RGB',((a-u)*2,(z-v)*2),'#FF00FE')

    # A horizontal flip here reverses every driver's number. Test the
    # actual transfer function with asymmetric reference patches.
    src=Image.new('RGB',(480,1800),'#FF8000')
    src.paste('#FFBBCC',(240,0,480,1800))
    src.paste('#FFEEEE',(0,0,480,720))
    dst=tile('nose')
    profile.transfer(src,dst)
    probes=np.asarray(dst)[[dst.height//5,3*dst.height//5,3*dst.height//5],
                           [dst.width//4,dst.width//4,3*dst.width//4]]
    if not np.array_equal(probes,[(255,238,238),(255,128,0),(255,187,204)]):
        raise ValueError(f'{key} wrong direction on nose chart')
    if dst.getextrema()[0][0]<254:
        raise ValueError(f'{key} transfer samples outside the nose, check cooler lip')
    profile.transfer(plate.img,dst)
    if dst.getbbox()!=(0,0,*dst.size):
        raise ValueError(f'{key} incomplete nose coverage')
    if key in CHEEKS:
        for side in (True,False):
            img=tile('tub')
            b=Brush(img,side,panel_aspects(d)['tub'])
            if not nose22.draw(b,'tub',d,colors,d.art.get('labels',{}),False):
                raise ValueError(f'{key} missing flank')
    return len(plate.marks)


def contact(sensor,body):
    """Trace each disconnected solid to a physical intersection with the nose."""
    points=np.asarray(sensor.pts)
    if not (np.isfinite(points).all() and np.isfinite(sensor.uv).all() and
            len(sensor.uv)==sum(map(len,sensor.faces))):
        raise ValueError('Bad equipment UV or vertex data')
    parents=list(range(len(points)+1))
    root=len(points)

    def ancestor(i):
        while parents[i]!=i:
            parents[i]=parents[parents[i]]
            i=parents[i]
        return i

    def link(a,b):
        x,y=ancestor(a),ancestor(b)
        parents[max(x,y)]=min(x,y)

    # Weld the end caps for component tests only. UV islands and normals
    # in the exported mesh remain separate.
    coincident={}
    for i,pt in enumerate(np.rint(points*1e7).astype(int)):
        link(i,coincident.setdefault(pt.tobytes(),i))
    for f in sensor.faces:
        for i in f[1:]:
            link(f[0],i)
    tree=BVHTree.FromPolygons(points,sensor.faces,epsilon=.00002)
    skin=BVHTree.FromPolygons(body.pts,body.faces)
    for a,b in tree.overlap(tree):
        link(sensor.faces[a][0],sensor.faces[b][0])
    for a,_ in tree.overlap(skin):
        link(sensor.faces[a][0],root)
    loose={ancestor(i) for i in range(len(points))}-{ancestor(root)}
    if loose:
        raise ValueError(f'Airborne fittings at {np.round(1000*points[sorted(loose)])} mm')
    mesh=bpy.data.meshes.new('Nose instrumentation')
    try:
        mesh.from_pydata(sensor.pts,[],sensor.faces)
        mesh.calc_loop_triangles()
        tri=np.zeros((len(mesh.loop_triangles),3),dtype=np.int32)
        mesh.loop_triangles.foreach_get('vertices',tri.ravel())
        a,b,c=points[tri].transpose(1,0,2)
        norms=np.linalg.norm(np.cross(a-b,a-c),axis=1)
        if norms.min()<1e-11:
            raise ValueError('Degenerate sensor triangles')
        return len(tri)
    finally:
        bpy.data.meshes.remove(mesh)


def check(key):
    d=Car(INDEX[key],research(INDEX[key]))
    d.finish=Finish.layout(d)
    counts=[]
    # Intercept the actual hook, keeping accessories in an independent
    # buffer so contact with the body cannot be satisfied by self-contact.
    original=nose22.aerials
    for lod in range(3):
        d.lod,d.guide,d.parts=lod,{},{}
        piece=Part(d,'Probe assembly')
        def collect(build,part,row):
            original(build,piece,row)
        with patch.object(nose22,'aerials',collect):
            nose_shell(d)
        if not lod:
            marks=chart(key,d)
        if lod==2:
            if piece.pts:
                raise ValueError(f'{key} instruments on the distant LOD')
            counts.append(0)
        else:
            if not piece.pts:
                raise ValueError(f'{key} missing fixtures')
            try:
                counts.append(contact(piece,d.parts['Monocoque • nose']))
            except ValueError as exc:
                raise ValueError(f'{key} LOD{lod} {exc}') from exc
    if not counts[0]>counts[1]>counts[2]:
        raise ValueError(f'{key} bad LOD sequence {counts}')
    print('NOSE',key,marks,*counts,flush=True)
    return marks,counts


def references(keys):
    path=Path(__file__).with_name('references.json')
    rows=json.loads(path.read_text(encoding='utf-8'))['chassis']
    if sorted(rows)!=keys:
        raise ValueError('Missing source list')
    seen=set()
    for key in keys:
        sources=rows[key]['sources']
        if not rows[key]['variant'].strip() or len(sources)<3:
            raise ValueError(f'{key} missing variant information')
        angles={row['view'] for row in sources}
        if 'plan' not in angles or not angles.intersection({'front','front3q'}):
            raise ValueError(f'{key} missing complementary views')
        for row in sources:
            code=row['sha256']
            if (not row['page'].startswith(('https://','http://')) or
                    len(code)!=64 or any(c not in '0123456789abcdef' for c in code) or
                    code in seen):
                raise ValueError(f'{key} invalid or repeated photograph')
            seen.add(code)
    print('SOURCES',len(seen),flush=True)


def main():
    keys=sorted(k for k,v in INDEX.items() if not v['existing'] and 2022<=v['year']<=2026)
    if not (sorted(PAINTERS)==sorted(SENSORS)==keys and set(CHEEKS)<=set(keys)):
        raise ValueError('Invalid car selection')
    references(keys)
    if '--' in sys.argv and sys.argv.index('--')+1<len(sys.argv):
        keys=sys.argv[sys.argv.index('--')+1:]
    checked=[check(key) for key in keys]
    print('OK',len(checked),'chassis',3*len(checked),'LODs',
          sum(row[0] for row in checked),'registered marks')


if __name__=='__main__':
    main()
