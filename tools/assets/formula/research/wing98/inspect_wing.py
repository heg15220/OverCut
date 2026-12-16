"""Front-wing regressions on the finished Blender grids, at all three LODs.

No rendering or external input. SRS RF-3D-01/02/04/05/06 and ADR-001.
Run with --background --python-exit-code 2. See README.md for examples.
"""
from pathlib import Path
import sys

import numpy as np

HERE=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(HERE),str(HERE.parent/'.cache/atlas-libs')]

from build import Car, Finish
from design import INDEX, research
from frontfence import area
from hinges import nearest
from mount98 import underside
from probe import front_clearance, projected_side
from research.wing15.inspect_wing import actual, clearance, cut
from shell import shell
from wing98 import drawings
from wings import frontwing


def rim_distance(points,outline):
    """Signed distance in mm from a blade cross-section to the plate edge.
    The winding test also detects points in a deep concave notch.
    """
    poly=np.asarray(outline)
    p=points[:,None,:]
    u,v=poly[:,0],poly[:,1]
    x,y=np.roll(poly,-1,axis=0).T
    t=((p[:,:,0]-u)*(x-u)+(p[:,:,1]-v)*(y-v))/np.maximum(1e-14,(x-u)**2+(y-v)**2)
    foot=poly+np.stack((x-u,y-v),axis=1)*np.clip(t,0.,1.)[:,:,None]
    gap=1000.*np.linalg.norm(foot-p,axis=2).min(axis=1)
    crossing=((v>p[:,:,1])!=(y>p[:,:,1])) & (
        p[:,:,0]<u+(x-u)*(p[:,:,1]-v)/np.where(y==v,1.,y-v))
    return np.where(np.sum(crossing,axis=1)%2,gap,-gap)


def root_depth(section,points):
    """Clearances of the support midlines to both skins of the fixed blade."""
    x,y,z=np.asarray(points).T
    out=[]
    for j,skin in enumerate(section):
        walls=cut(skin,np.abs(x))
        h=[np.interp(v,row[::-1,0],row[::-1,1]) for row,v in zip(walls,y)]
        out.append((1 if j==0 else -1)*(np.asarray(h)-z))
    return round(1000.*float(np.min(out)),3)


def attachments(d,part,grids,m,faults):
    rail=m['mounting']
    if d.year==2009:
        pts=np.asarray(part.pts)
        main=[pts[i:i+n*w].reshape(n,w,3) for _,i,n,w in d.neutral_grid]
    else:
        main=grids[0]
    depth=root_depth(main,rail['feet'])
    if depth<-.01:
        faults['pylon outside blade']=depth
    if d.feature('walrus'):
        if not np.allclose(rail['crown'],d.guide['tusks'][1][-1],atol=1.e-7,rtol=0.):
            faults['tusk seam']=True
        centre=next(actual(part,[m['centreGrid']]))
        x,g=clearance(main[0],centre[1])
        if g.min()<.005 or g.max()>.015:
            faults['centre slot']=[float(g.min()),float(g.max())]
    else:
        skin=underside(d)
        if skin is None:
            faults['nose surface']='missing tessellated nose rings'
        else:
            for x,y,z in rail['crown']:
                for sign in (-1,1):
                    at=skin.ray_cast((sign*x,y,-.04),(0,0,1))[0]
                    if at is None or not .001<z-at.z<.011:
                        faults['unseated shoulder']=[sign*x,y,z]
            if d.year<2009:
                edge=rail['topEdge']
                for a,b in zip(edge,edge[1:]+edge[:1]):
                    for t in (0.,.25,.5,.75):
                        x,y,z=(u+t*(v-u) for u,v in zip(a,b))
                        for sign in (-1,1):
                            lo=skin.ray_cast((sign*x,y,-.04),(0,0,1))[0]
                            hi=skin.ray_cast((sign*x,y,1.2),(0,0,-1))[0]
                            if lo is None or hi is None or not lo.z+.0005<z<hi.z-.0005:
                                faults['outer shoulder']=[sign*x,y,z]
    if 'bridge' in m:
        skin=underside(d)
        if skin is not None:
            _,below=next(actual(part,[m['bridgeGrid']]))
            clear=[]
            for x,y,z in cut_points(below,0,.160):
                spot=skin.ray_cast((x,y,1.),(0,0,-1))[0]
                if spot is not None:
                    clear.append(z-spot.z)
            if clear and min(clear)<.001:
                faults['bridge over nose']=round(min(clear)*1000,3)
    if 'chinGrid' in m:
        upper,_=next(actual(part,[m['chinGrid']]))
        xs=np.linspace(0,upper[0,-1,0],51)
        gap=nearest(cut(upper,xs),cut(main[1],xs)).min()
        if gap<.002:
            faults['F2004M lower blade']=round(float(gap)*1000,3)
    return depth


def cut_points(rows,start,stop):
    xs=np.linspace(start,stop,1+round((stop-start)/.004))
    for x,wall in zip(xs,cut(rows,xs)):
        for y,z in wall:
            yield x,y,z


def quadratics(a,m,b):
    """Maxima of area polynomials from both ends and the midpoint.

    A cut triangle contributes a pair of linearly interpolated points
    between successive vertex planes. Its signed area term is quadratic.
    """
    q=2*(a+b-2*m)
    p=b-a-q
    u=np.clip(-p/np.where(np.abs(q)>1.e-11,2*q,1.),0.,1.)
    return np.maximum(np.maximum(a,b),a+u*(p+u*q))


def cut_areas(vertices,faces,xs):
    """Longitudinal YZ sections of a closed mesh (mm²). Sum consistently
    directed segment contributions, away from planes coincident with an
    entire face. Only the rolled skid and the local returns lie outboard.
    """
    triangles=np.array([(f[0],j,k) for f in faces for j,k in zip(f[1:],f[2:])])
    if not len(triangles):
        return np.zeros_like(xs)
    edges=vertices[triangles]
    a=edges.reshape(-1,3)
    b=np.roll(edges,-1,axis=1).reshape(-1,3)
    low=np.minimum(a[:,0],b[:,0])
    high=np.maximum(a[:,0],b[:,0])
    out=[]
    for x in xs:
        active=(low<=x)&(high>x)
        p,q=a[active],b[active]
        dy=q-p
        pts=p[:,1:]+dy[:,1:]*((x-p[:,0])/dy[:,0])[:,None]
        # Match the inward and outward cuts within one triangle.
        which=np.flatnonzero(active)//3
        forward=dy[:,0]>0
        if not np.array_equal(which[forward],which[~forward]):
            raise ValueError('Unpaired cut')
        u,v=pts[forward].T
        w,z=pts[~forward].T
        out.append(.5e6*(u@z-w@v))
    return np.asarray(out)


def foot_section(d,m):
    """3.7.7. Bound each vertical section by adding both closed areas.
    Overlap at the glued foot counts twice, giving a conservative result.
    """
    name,i,j=m['shoeRange']
    part=d.parts[name]
    v=np.asarray(part.pts)-[0.,d.wb,d.floorZ]
    knots=np.unique(np.r_[.840,v[v[:,0]>.840,0]])
    a,b=knots[:-1],knots[1:]
    valid=(b-a)>1.e-10
    a,b=a[valid],b[valid]
    xs=np.stack((np.nextafter(a,b),.5*(a+b),np.nextafter(b,a)),axis=0)
    faces=[f for f in part.faces if any(v[k,0]>.840 for k in f)]
    total=0.
    for shoe in (True,False):
        group=[f for f in faces if (i<=f[0]<j)==shoe]
        u,h,w=cut_areas(v,group,xs.ravel()).reshape(xs.shape)
        total+=np.maximum(quadratics(u,h,w),quadratics(-u,-h,-w))
    return round(float(total.max()),2)


def vertical_stems(m,d,faults):
    """3.7.2. The two upright contours are symmetric with matching
    fore-aft samples on both sides. Measure the combined area at all
    stations and test the section projected from 125 onto Drawing 7.
    """
    rings=np.asarray(m['mounting']['sections'])
    other=np.asarray(m['leftSections'])*[-1.,1.,1.]
    if not np.allclose(rings,other,atol=.000001,rtol=0.):
        faults['asymmetric mounts']=True
    if not np.array_equal(rings[0,:,:2],rings[1,:,:2]):
        faults['vertical projection']=True
    cut=rings[1:-1]
    heights=cut[:,0,2]-d.floorZ
    if abs(heights[0]-.125)>1.e-7 or heights[-1]<.2 or np.max(np.ptp(cut[:,:,2],axis=1))>1.e-7:
        faults['missing horizontal band']=True
    if cut[:,:,1].min()<d.wb+.450 or np.max(np.abs(cut[:,:,0]))>=.250:
        faults['pylon outside band']=True
    n=(len(cut[0])-1)//2
    side=cut[:,:n+1,:]
    other=cut[:,n:,:][:,::-1]
    if np.max(np.abs(side[:,:,1]-other[:,:,1]))>1.e-8 or np.any(np.diff(side[:,:,1],axis=1)>=0):
        faults['folded pylon']=True
    gauge=(side[:,:,0]-other[:,:,0]).max()*1000
    def both(rows):
        u,v=rows[:,:-1,0],rows[:,:-1,1]
        x,y=rows[:,1:,0],rows[:,1:,1]
        return 1.e6*np.abs((u*y-v*x).sum(axis=1))
    areas=both(cut)
    mid=both(.5*(cut[1:]+cut[:-1]))
    biggest=quadratics(areas[:-1],mid,areas[1:]).max()
    if gauge>25.0001 or biggest>5000.001:
        faults['paired stems']=[float(gauge),float(biggest)]
    return round(float(gauge),2),round(float(biggest),2)


def post_2008(d,m,faults):
    side=projected_side(d)
    if side>20000:
        faults['inner section area']=side
    if abs(area(m['plate'])*1.e6-m['sideMm2'])>.1 or m['sideMm2']<95000:
        faults['plate area']=m['sideMm2']
    if m['shoeMm2']<28000 or m['shoeUnderside']>.1:
        faults['shoe area or height']=m['shoeMm2']
    stems=vertical_stems(m,d,faults)
    bound=foot_section(d,m)
    if bound>15000.:
        faults['outboard section']=bound
    return dict(inner=side,gauge=stems[0],combined=stems[1],outer=bound)


def inspect(d):
    m=d.aero_section['front']
    spec=drawings(d.year)[d.id]
    part=d.parts['front_wing']
    grids=list(actual(part,m['grids']))
    clouds={k:np.asarray(p.pts) for k,p in d.parts.items() if k.startswith('front_wing')}
    faults={k:v for k,v in front_clearance(d,clouds).items() if v<-.01}
    for name,p in ((k,d.parts[k]) for k in clouds):
        if (sum(map(len,p.faces))!=len(p.uv) or not np.isfinite(p.uv).all() or
                not np.isfinite(p.pts).all()):
            faults[name]='surface or UV'
        if np.max(np.abs(clouds[name][:,0]))>d.wingF*.5+.0001:
            faults[name]='front width'
        # A slender tie can touch the narrow tip well ahead of the
        # endplate limit. Article 3.14.2 only applies outside X200.
        xy=clouds[name][:,:2]
        limit=d.bounds['outerFront']
        lead=1000.*(xy[:,1]-d.wb)
        forward=lead[np.abs(xy[:,0])>.2].max()
        if lead.max()>limit:
            for f in p.faces:
                for i,j in zip(f,f[1:]+f[:1]):
                    a,b=abs(xy[i,0]),abs(xy[j,0])
                    if a<=.2<b or b<=.2<a:
                        front=lead[i]+(lead[j]-lead[i])*(.2-a)/(b-a)
                        forward=max(forward,front)
        if forward>limit+.1 or lead.max()>d.bounds['front']+.1:
            faults[name+' overhang']=[round(forward,3),round(lead.max(),3)]
    n=len(spec['starts']) if d.year==2009 else len(spec.get('split',[]))+1
    if m['elements']!=n+1 or len(grids)!=m['elements']:
        faults['elements']=len(grids)
    if len(m.get('ears',[]))!=len(spec.get('ears',[])):
        faults['outer profiles']=True
    if len(m.get('cascades',[]))!=len(spec.get('foils',[]))+int(d.id=='2009-red-bull-rb5'):
        faults['raised planes']=True
    if ('bridge' in m)!=('bridge' in spec):
        faults['bridge']=True
    at_plate=np.vstack([q[:,-1,1:] for pair in grids for q in pair])
    clearance_at_rim=float(rim_distance(at_plate,m['plate']).min())
    if clearance_at_rim<-.02:
        faults['unseated tip']=round(clearance_at_rim,3)
    gaps=[]
    for i,((upper,_),(_,lower)) in enumerate(zip(grids,grids[1:]),1):
        try:
            xs,values=clearance(upper,lower)
        except ValueError as ex:
            faults[f'pair {i}']=str(ex)
            continue
        gaps.extend(values*1000)
        if min(values)<.005 or max(values)>.015:
            faults[f'gap {i}']=[round(float(t),3) for t in (values.min()*1000,values.max()*1000)]
    depth=attachments(d,part,grids,m,faults)
    return dict(gap=[round(float(f(gaps or [0.])),3) for f in (min,max)],
                cuts=len(gaps),faults=faults,seat=round(clearance_at_rim,3),depth=depth,
                limits=post_2008(d,m,faults) if d.year==2009 else {})


def check(key,lod):
    d=Car(INDEX[key],research(INDEX[key]))
    d.lod=lod
    d.finish=Finish.layout(d)
    d.paint_flap=True
    d.parts,d.aero_section,d.guide={},{},{}
    shell(d)
    frontwing(d)
    result=inspect(d)
    Finish.mapping_for.cache_clear()
    return result


def main(args):
    chosen=[k for k,r in INDEX.items() if not r['existing'] and 1998<=r['year']<=2009
            and (not args or k in args or str(r['year']) in args)]
    if not chosen:
        raise ValueError('Select an original chassis or year in 1998–2009')
    stats=[]
    failed=0
    for key in chosen:
        for lod in range(3):
            result=check(key,lod)
            stats.append(result)
            if result['faults']:
                failed+=1
                print(key,lod,result['faults'],flush=True)
    print(len(chosen),'chassis,',len(stats),'cases,',sum(q['cuts'] for q in stats),
          'section pairs,',min(q['gap'][0] for q in stats),'to',max(q['gap'][1] for q in stats),
          'mm. Minimum seat',min(q['seat'] for q in stats),
          'mm. Minimum insertion',min(q['depth'] for q in stats),'mm.')
    detail=[q['limits'] for q in stats if q['limits']]
    if detail:
        print('2009 maxima', {k:max(row[k] for row in detail) for k in detail[0]})
    if failed:
        raise ValueError(f'{failed} front-wing checks failed')


if __name__=='__main__':
    main(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
