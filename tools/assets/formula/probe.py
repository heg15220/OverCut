"""RF-3D-01/02/04/05/06 and RNF-02/03/04, SRS §§7.2–7.3, ADR-001.
Evaluate the real surface equations (including moving parts) without rendering.
Example in Blender: --background --factory-startup --python probe.py -- 1999 2026
Diagnostic output is private and is not used as a substitute for the GLB audit.
"""
from pathlib import Path
import sys
import argparse
import time
import traceback
import numpy as np

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent/'.cache/atlas-libs')]
from build import Car
from design import CACHE, INDEX, research
from series import selection, store, sha, visual_hash
from finish import Finish
from rolling import rolling
import metrology


def surfaces(d):
    """UV-only surface palette for individual diagnostic tools."""
    d.finish=Finish.layout(d)


def underbody(d,clouds):
    """Report where internal parts protrude down through the undertray."""
    skins=d.guide['channels']
    yy=np.asarray([r[0][1] for r in skins])
    xx=np.asarray([[p[0] for p in r] for r in skins])
    zz=np.asarray([[p[2] for p in r] for r in skins])
    hits={}
    for k,data in clouds.items():
        if not k.startswith(('Monocoque','Flanks','suspension','Transmission','Power unit','Lower safety')):
            continue
        x,y,z=data.T
        x=np.abs(x)
        mask=(y>=yy[0])&(y<=yy[-1])&(z<zz.max())&(x<np.interp(y,yy,xx[:,-1])-.006)
        if not mask.any():
            continue
        x,y,z=(v[mask] for v in (x,y,z))
        low=np.clip(np.searchsorted(yy,y)-1,0,len(yy)-2)
        u=(y-yy[low])/(yy[low+1]-yy[low])
        def weighted(samples):
            return samples[low]+(samples[low+1]-samples[low])*u[:,None]
        a,b=weighted(xx),weighted(zz)
        start=np.arange(len(x))
        j=np.clip((x[:,None]>a).sum(axis=1)-1,0,a.shape[1]-2)
        f=(x-a[start,j])/np.maximum(.00001,a[start,j+1]-a[start,j])
        debt=b[start,j]+(b[start,j+1]-b[start,j])*f-z
        if debt.max()>.003:
            i=debt.argmax()
            hits[k.split()[0]]=[int((debt>.003).sum()),*[round(float(t[i])*1000,1) for t in (debt,x,y,z)]]
    return hits


def floor_margins(d):
    """Signed clearances in mm at the built mesh stations. A negative
    margin means that a plate misses its reference silhouette or the
    edge slot closed. Sample interpolated sections to catch LOD changes.
    """
    def silhouette(rows,begin,end,top,bottom):
        front=np.array([q[-1] for q in rows])
        low=np.array([q[0] for q in rows])
        x=np.linspace(begin,end,151)
        hi=np.interp(x,d.wb-front[:,1],front[:,2])-d.floorZ
        lo=np.interp(x,d.wb-low[:,1],low[:,2])-d.floorZ
        return min(np.min(hi-top(x)),np.min(bottom(x)-lo),
                   begin-(d.wb-front[0,1]),d.wb-front[-1,1]-end,
                   begin-(d.wb-low[0,1]),d.wb-low[-1,1]-end)
    if d.active:
        rows=d.guide['floorBoard']
        x,y,z=np.asarray(rows).reshape(-1,3).T
        xf=d.wb-y
        outer=.890-.14*np.maximum(0.,xf-.825)/.525
        inner=.8-.09*np.maximum(0.,xf-.75)/.60
        roof=np.minimum(.450,.20+(1.35-xf)*4/7)
        limits={
            'boardCover':silhouette(rows,.675,1.30,
                  lambda f:np.interp(f,[.675,1.05,1.30],[.325,.325,.160]),lambda f:.090),
            'boardWidth':min(np.min(outer-x),np.min(x-.0063-inner)),
            'boardHeight':min(np.min(d.floorZ+roof-z),np.min(z)-d.floorZ-.070)
        }
    else:
        ramps=d.guide['fences']
        assert len(ramps)==4
        # Compare each XZ slice to the adjacent one at the same XF.
        xf=np.linspace(.56,1.70,241)
        clear=.8
        prev=None
        for ramp in ramps:
            data=np.array(ramp)
            x=np.stack([np.interp(xf,d.wb-col[:,1],col[:,0],left=np.nan,right=np.nan)
                        for col in data.transpose(1,0,2)])
            if prev is not None:
                clear=min(clear,float(np.nanmin(x[:,None,:]-prev[None,:,:])))
            prev=x
        wing=np.array(d.guide['edgeWing'])
        foot=np.array([row[-1] for row in d.guide['channels']])
        xx=wing[:,0,0]
        span=xx-np.interp(wing[:,0,1],foot[:,1],foot[:,0])
        # Projection of the forward floor-fence template (§6 of Appendix 1).
        def top(x):
            r=(1.45**2+.125**2)/.25
            return np.minimum(.1+r-np.sqrt(r*r-(2.-x)**2),.060+.390*(1.29-x)/.790)
        def bottom(x):
            y=np.interp(x,d.wb-np.asarray(ramps[-1])[:,0,1],np.asarray(ramps[-1])[:,0,0])
            return .040-.03026*(x-.55)+.0311*y
        limits={
            'screen':silhouette(ramps[-1],.76,1.29,top,bottom),
            'guideSpacing':clear-.010,
            'edgeSlot':np.min(span)-.005,
            'edgeWidth':.8-np.max(wing[:,:,0]),
            'edgeHeight':d.floorZ+.090-np.max(wing[:,:,2])
        }
    return {name:round(float(v)*1000,3) for name,v in limits.items()}


def projected_side(d):
    """3.7.4. Project only the shell lying in the inner 150 mm band.
    Clip crossing faces at both stations. A union prevents double-counting
    overlapping skin, flap and bracket triangles. One symmetric half is
    sufficient as neither the decal nor the UV changes the shape.
    """
    import shapely
    def clip(poly,edge,left):
        fresh=[]
        for a,b in zip(poly,poly[1:]+poly[:1]):
            test=(a[0]<edge)==left
            if test:
                fresh.append(a)
            if ((b[0]<edge)==left)!=test:
                t=(edge-a[0])/(b[0]-a[0])
                fresh.append(a+t*(b-a))
        return fresh
    polygons=[]
    for k,part in d.parts.items():
        if not k.startswith('front_wing') or not part.pts:
            continue
        v=np.asarray(part.pts,dtype=float)*1000
        if v[:,0].min()>400 or v[:,0].max()<250:
            continue
        v[:,1]-=d.wb*1000
        v[:,2]-=d.floorZ*1000
        for face in part.faces:
            x=v[face,0]
            if x.min()>=400 or x.max()<=250:
                continue
            pts=v[list(face)]
            for j in range(2,len(face)):
                q=[pts[0],pts[j-1],pts[j]]
                if x.min()<250:
                    q=clip(q,250,False)
                if x.max()>400:
                    q=clip(q,400,True)
                if len(q)<3:
                    continue
                vertices=np.stack(q)[:,1:]
                polygons.append(shapely.Polygon(vertices))
    silhouette=shapely.union_all(polygons,grid_size=.003)
    return round(silhouette.intersection(shapely.box(450,75,1000,275)).area,1)


def front_clearance(d,clouds):
    """Signed clearances of the actual skins including shoes and fixings.
    Before the stepped floor the lateral check uses the front rim lip.
    Drawing 7 is compared at every tabulated station on both surfaces.
    """
    import frontdatum as fd
    data=np.concatenate([v for k,v in clouds.items() if k.startswith('front_wing')])
    x,y,z=data.astype(float).T
    x=np.abs(x)
    y-=d.wb
    if d.year<1995:
        return {'outerRim':round(float((d.radF+d.lipRadius-z[x>.55001].max())*1000),3)}
    lower,upper=fd.box(d.year,d.floorZ)
    outer=x>.25001
    metrics=dict(wingFloor=z[outer].min()-lower,wingRoof=upper-z[outer].max())
    if 2005<=d.year<=2008:
        metrics['centreFloor']=z.min()-d.floorZ-.05
    if 2017<=d.year:
        b,m=fd.diagonal(d.year)
        p=(y+m*x)[outer]
        metrics.update(diagonalLead=b-p.max(),diagonalTrail=p.min()-.65)
    if 2009<=d.year:
        m=d.aero_section['front']
        nx=m['plateX']
        if d.year<2014:
            xa,xb=.750,.840
        elif d.year<2017:
            xa,xb=.685,.775
        elif d.year<2019:
            xa,xb=.760,.850
        else:
            xa,xb=.910,.950
        metrics.update(virtualPlate=min(nx-xa,xb-nx))
        if d.year<=2016:
            metrics['footBelow']=.1-m['shoeUnderside']
        if d.year>=2019:
            part,i,j=m['shoeRange']
            sx,_,sz=clouds[part][i:j].T
            sz=sz-d.floorZ
            metrics.update(footInboard=min(sx.min()-nx+.03,.085-sz[sx<nx-.00001].max()),
                           footHeight=.11-sz.max(),
                           wingTips=.95-float(np.abs(clouds['front_wing'][:,0]).max()))
        cross=delta=curve=0.
        for (k,start,n,h),knots in zip(d.neutral_grid,(fd.UPPER,fd.LOWER)):
            grid=clouds[k][start:start+n*h].astype(float).reshape(n,h,3)
            center=grid[:,h//2,1:]
            section=(center-(d.wb+fd.edge(d.year,0.)-fd.CHORD,d.floorZ+fd.LOW_TE))*1000
            a,b=section[:-1],section[1:]
            v=b-a
            q=np.asarray(knots)[:,None,:]-a
            t=np.clip(np.sum(q*v,axis=-1)/np.sum(v*v,axis=-1),0.,1.)
            cross=max(cross,np.linalg.norm(q-t[:,:,None]*v,axis=-1).min(axis=1).max()*.001)
            # Sweep at every generated slice. Check every mid-span chord too
            # to catch a faceted substitute for the radius on low LODs.
            lead=grid[0]
            pos=np.array([fd.edge(d.year,r) for r in lead[:,0]])
            delta=max(delta,np.abs(grid[:,:,2]-center[:,1,None]).max(),
                np.abs(grid[:,:,1]-center[:,0,None]-pos[None,:]+fd.edge(d.year,0.)).max())
            mid=.5*(lead[:-1]+lead[1:])
            curve=max(curve,max(abs(v-d.wb-fd.edge(d.year,r)) for r,v,_ in mid))
        metrics.update(neutralKnots=.0003-cross,neutralAlignment=.0005-delta,
                       neutralRadius=.0005-curve)
    return {key:round(float(value)*1000,3) for key,value in metrics.items()}


def wing_projection(d):
    """Minimum signed distances (mm) to the sampled projections from
    FIA Appendix 1 §§21–25. Positive values are on the covered side. Use
    real skin vertices for the two thickness checks in the 300 mm band.
    These are construction diagnostics, not a legality certificate.
    """
    from front22 import SHAPES
    from hinges import skin
    m=d.aero_section['front']
    panels=[np.asarray(rows) for rows in [m['profile']]+m['leaves']]
    x,a,h,c,r=panels[0].T
    width=x<=.900001
    narrow=x<=.300001
    lead=a-d.wb
    trail=panels[-1][:,1]-panels[-1][:,3]-d.wb
    zmax=d.floorZ+.280+.035*np.clip(x/.25,0.,1.)-.115*np.clip((x-.650)/.250,0.,1.)
    metrics={
        'profileCoverAhead':np.min((lead-1.320+.330*x/.900)[width]),
        'profileCoverAft':np.min((1.320-.795*np.minimum(1.,x/.800)-trail)[width]),
        'profileClearAhead':np.min(1.350-.375*x/.975-lead),
        'profileClearAft':np.min(trail-np.interp(x,[0,.35,.9],[.8,.55,.475])),
    }
    for i,layer in enumerate(panels):
        up=skin(layer,SHAPES[i],1,10 if not i else 6)
        under=skin(layer,SHAPES[i],-1,10 if not i else 6)
        if i<2:
            metrics[f'thickness{i+1}']=np.min(np.max((up-under)[narrow,:,1],axis=1))-.025
        clearance=zmax-up[:,:,1].max(axis=1)
        key='profileCeiling'
        metrics[key]=min(metrics.get(key,.5),np.min(clearance[width]))
    # Sample the side projection at every corner and in between. Include
    # the curved upper edge where the two envelope slopes change.
    edge=np.asarray(m['plate'])-[d.wb,d.floorZ]
    ys=np.unique([.525,.775,.950,*np.linspace(.525,.950,107),*edge[:,0]])
    for y in ys:
        if y<.525-1e-8 or y>.950+1e-8:continue
        cuts=[u+(v-u)*(y-a)/(b-a) for (a,u),(b,v) in zip(edge,np.roll(edge,1,axis=0))
              if min(a,b)<=y<max(a,b)]
        z=np.interp(y,[.525,.775,.950],[.470,.425,.200])
        metrics['plateCover']=min(metrics.get('plateCover',.5),
                                  max(cuts)-z,.2-min(cuts))
    metrics['plateBack']=edge[:,0].min()-.475
    metrics['plateFore']=np.min(.975-.15*np.clip((edge[:,1]-.2)/.275,0.,1.)-edge[:,0])
    x,y,z=np.asarray(m['diveplane']).T
    y-=d.wb
    out=.999 if d.year==2022 else .997
    metrics['diveplane']=min(x[(y>.532)&(y<.852)].min()-out,.535-y[0],y[-1]-.850)
    metrics['diveplaneRise']=z[0]-z[-1]-.075
    # At the outer corner the blade thickness turns into the endplate.
    # Vertical slot distances alone miss intersections between two arches.
    from mathutils.bvhtree import BVHTree
    cheek=d.parts['front_wing_ep_r']
    tips=[]
    wall=m['wallMm']*.001
    edge=np.asarray(m['plate'])
    margin=[]
    for start,end,seam in m['links']:
        tips.append(BVHTree.FromPolygons(cheek.pts,cheek.faces[start:end]))
        for x,y,z in seam:
            heights=[u+(v-u)*(y-a)/(b-a) for (a,u),(b,v) in zip(edge,np.roll(edge,-1,axis=0))
                     if min(a,b)<=y<max(a,b)]
            margin.extend((x-wall+.011,wall-x))
            margin.append(min(z-min(heights),max(heights)-z) if heights else -.1)
    metrics['tipSeat']=min(margin)
    metrics['tipIntersections']=-.001*sum(len(l.overlap(r)) for i,l in enumerate(tips) for r in tips[:i])
    return {key:round(float(value)*1000,3) for key,value in metrics.items()}


def rear_period(d):
    """RF-3D-05, SRS §7.2. Check the actual blades in the axle frame.
    The older rear area limit is an upper bound in rear elevation. From
    2004 a different, minimum area applies to the longitudinal projection.
    """
    from hinges import skin,sample,nearest
    from rear98 import section_bounds
    import shapely
    leaves,beam,plate,ends,bridges=d.guide['rear98']
    lo,hi,start,end=section_bounds(d)
    m={}
    gaps=[]
    edge=leaves[0][0][:,0]
    stations=np.sort(np.r_[edge,(edge[1:]+edge[:-1])*.5])
    upper=None
    for j,(rows,profile) in enumerate(leaves):
        cols=sample(rows,stations)
        low=skin(cols,profile,-1,10)
        high=skin(cols,profile,1,10)
        m[f'foil{j}']=min(-low[:,:,0].max()-start,end+low[:,:,0].min(),
                          low[:,:,1].min()-d.floorZ-lo,hi+d.floorZ-high[:,:,1].max())
        if upper is not None:
            measured=nearest(upper,low)
            gaps.append([round(1000*float(f(measured)),3) for f in (np.min,np.max)])
        upper=high
    cols,profile=beam
    low=skin(cols,profile,-1,10)
    high=skin(cols,profile,1,10)
    m['beamLow']=low[:,:,1].min()-d.floorZ-.300
    if d.year>=2001:
        m['beamHigh']=d.floorZ+(.400 if d.year==2009 else .375)-high[:,:,1].max()
        m['plateInside']=d.wingR*.5-.010-(.355 if d.year==2009 else .480)
    if d.year>=2004:
        m['beamReach']=min(-high[:,:,0].max()-.15,high[:,:,0].min()+(.350 if d.year==2009 else .500))
    margins={k:round(float(v)*1000,3) for k,v in m.items()}
    for j,(lower,higher) in enumerate(gaps):
        margins[f'channel{j}Min']=round(lower-6.,3)
        if d.year>=2004:
            margins[f'channel{j}Max']=round(15.-higher,3)
    if d.year>=2007:
        limit=.200 if d.year==2009 else .250
        half=leaves[0][0][-1,0]
        if len(bridges)!=2:
            raise ValueError(f'{d.id} missing rigid spacers')
        distance=max(half+bridges[0],half-bridges[1],(bridges[1]-bridges[0])*.5)
        margins['bridgeReach']=round(1000*float(limit-distance),3)
    margins['bond']=round(1000*min(plate.boundary.distance(t) if plate.contains(t)
                                      else -1. for t in ends),3)
    if d.year<2001:
        # Project the real section extrema along the span, including the
        # solid strips at each end, before comparing to the 70 percent cap.
        bands=[]
        for cols,profile in leaves:
            bottom=skin(cols,profile,-1,10)[:,:,1].min(axis=1)-d.floorZ
            top=skin(cols,profile,1,10)[:,:,1].max(axis=1)-d.floorZ
            outline=list(zip(cols[:,0],top))+list(zip(cols[:,0],bottom))[::-1]
            bands.append(shapely.Polygon(outline))
        for x in [-.5*d.wingR,.5*d.wingR-.010]:
            bands.append(shapely.box(x,.5,x+.010,.8))
        elevation=shapely.union_all(bands).intersection(shapely.box(-.5,.5,.5,.8))
        # Express remaining projected area as height at one metre span.
        margins['rearAreaEquivalent']=round((.210-elevation.area)*1000,3)
    return margins,gaps


def rear_projection(d):
    """FIA appendix 1 §§27–32. Use the actual swept edges of the closed
    elements, the two inner skins and both faces of the riser. XR aft is
    positive, Z is relative to the reference plane, not ground level.
    """
    from hinges import skin,sample
    m=d.aero_section['rear']
    def roof(a):
        return .825+.085*np.clip((a-.355)/.175,0.,1.)
    def dims(points):
        x,y,z=np.asarray(points).reshape(-1,3).T
        return x,-y,z-d.floorZ
    metrics={}
    lower=m['profile']
    upper=m['flap']
    xs=np.linspace(0,min(.480,lower[-1][0]),99)
    def chord(mat):
        return np.hypot(*sample(mat,xs).T[3:])
    metrics['rearChordOrder']=np.min(chord(lower)-chord(upper))
    for k in ('profile','flap'):
        layer=np.asarray(m[k])
        shape=(.101,.042) if k=='profile' else (.075,.023)
        top=skin(layer,shape,1,10)
        low=skin(layer,shape,-1,10)
        a=-top[:,:,0]
        metrics['rear'+k.title()]=min(np.min(roof(a)-top[:,:,1])+d.floorZ,
                                     np.min(low[:,:,1])-d.floorZ-.670,
                                     a.min()-.140,.555-a.max())
    # Both margins of the side mask must be hidden at every height.
    edge=np.asarray(m['plate'])
    side=edge.shape[0]//2
    z=edge[:side,2]-d.floorZ
    heights=np.unique([.370,.400,.770,*z[(z>=.370)&(z<=.770)]])
    edge0=np.interp(heights,z,-edge[:side,1])
    edge1=np.interp(heights,z,-edge[side:,1][::-1])
    metrics['rearCover']=min(np.min(edge0-np.interp(heights,[.370,.400,.770],[.290,.625,.670])),
                             np.min(np.interp(heights,[.370,.770],[.290,.150])-edge1))
    x,a,z=dims(d.cheek_skins)
    bounds=[.325,.515,.660,.775]
    lower=np.interp(z,bounds,[.410,.430,.480,.480])
    upper=np.interp(z,bounds,[.460,.490,.555,.615])
    xr=np.interp(z,[.325,.660],[.270,.140])
    tail=np.interp(z,[.325,.375],[.470,.680])
    metrics['rearBody']=min(np.min(a-xr),np.min(tail-a),np.min(z)-.325)
    metrics['rearInside']=np.min(x-lower)
    metrics['rearOutside']=np.min(upper-x)
    metrics['rearTipCut']=np.min(np.maximum.reduce([.555-a,x-.580,x+.205-z]))
    metrics['rearTipRoof']=np.min(roof(a)-z)
    x,a,z=dims(d.return_skins)
    metrics['rearShoulder']=min(np.min(roof(a)-z),np.min(z)-.660,
                                 np.min(np.interp(z,[.660,.775],[.555,.615])-x))
    x,a,z=dims(d.corner_skins)
    metrics['rearCorner']=min(np.min(roof(a)-z),np.min(z)-.660,np.min(.555-a),
                               np.min(np.interp(z,[.660,.775],[.555,.615])-x))
    # A lower bound on coverage. Exclude the overlap of the two beam
    # profiles by counting just the first blade. Trapezoidal area of its
    # projection, clipped to Y=460. The reference measures 280 x 460 mm.
    mat=np.asarray(m['beams'][0])
    x=mat[:,0]
    chord=mat[:,3]
    assert x[-1]<=.460 and np.min(-mat[:,1])>=.270 and np.max(-mat[:,1]+chord)<=.550
    cover=np.sum(np.diff(x)*(chord[:-1]+chord[1:])*.5)
    metrics['beamCover']=cover-(.280*.460-.080)
    for layer in m['beams']:
        mat=np.asarray(layer)
        up=skin(mat,(.093,.032),1,6)
        low=skin(mat,(.093,.032),-1,6)
        a=-up[:,:,0]
        z=low[:,:,1]-d.floorZ
        metrics['beamSkin']=min(metrics.get('beamSkin',.5),
            np.min(z-np.interp(a,[.470,.680],[.325,.375])),.500+d.floorZ-np.max(up[:,:,1]),
            np.min(a)-.270,.550-np.max(a),np.min(.460+.030*(z-.325)/.190-mat[:,0,None]))
    return {key:round(float(value)*(1e6 if key=='beamCover' else 1e3),3) for key,value in metrics.items()}


def rim_sections(d,clouds):
    """Measure each physical rim flange and bead centre before packing."""
    spec=metrology.ENVELOPES['rimMounts'].get(str(d.year))
    result={}
    for k,(i,j) in d.guide['rims'].items():
        position=d.wheels[k][0]
        x,y,z=(clouds[k][i:j].astype(float)-position).T
        x*=1 if position[0]>0 else -1
        radius=np.hypot(y,z)
        # A retained station on the bead wall, two mm below the flange OD.
        small=d.id in ('1976-tyrrell-p34','1977-tyrrell-p34') and k[-2]!='r'
        lip=.1409 if small else d.lipRadius
        bead=x[np.abs(radius-(lip-.002))<1e-5]
        dimensions=np.array([bead.max()-bead.min(),2*radius.max(),
                             x.max()-bead.max(),bead.min()-x.min()])*1e3
        expected=d.bead['R' if k[-2]=='r' else 'F']*1e3,lip*2000
        if spec and not small:
            expected=spec[int(k[-2]=='r')],d.wheel_rules['lipDiameter']
        if not np.allclose(dimensions[:2],expected,atol=.01):
            raise ValueError(f'{k} bead spacing or lip diameter {dimensions} / {expected}')
        if d.active and not np.allclose(dimensions[2:],[8.5,10.5],atol=.01):
            raise ValueError(f'{k} outside/inside lip {dimensions}')
        result[k[-2:]]=[round(float(t),3) for t in dimensions]
    return result


def cover_projection(d):
    """3.5.1(d), in mm². Project the actual faces and count a folded
    or overlapping surface once. Keep the concave sail as one polygon.
    No part of the driver, camera, tyre or wing can contribute.
    """
    import shapely
    part=d.parts['Power unit • cowl']
    v=np.asarray(part.pts)[:,1:]*1000
    v[:,1]-=1000*d.floorZ
    x,z=v.T
    polygons=[]
    for face in part.faces:
        if not any(x[j]>200 for j in face) or not any(x[j]<450 for j in face):
            continue
        if not any(z[j]>550 for j in face) or not any(z[j]<730 for j in face):
            continue
        pts=v[list(face)]
        if len(pts)==4:
            polygons.extend((shapely.Polygon(pts[:3]),shapely.Polygon(pts[[0,2,3]])))
        else:
            poly=shapely.Polygon(pts)
            polygons.append(poly if poly.is_valid else shapely.make_valid(poly))
    union=shapely.union_all(polygons,grid_size=.0001)
    return round(union.intersection(shapely.box(200,550,450,730)).area,3)


def link_seats(d,rear=False):
    """RF-3D-01/05. Measure both ends of twelve links per axle at rest."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    from links98 import structure

    def depth(tree,point):
        q,normal,_,_=tree.find_nearest(point)
        return (q-Vector(point)).dot(normal)*1000.

    def solid(rows,flip=False):
        # Use the actual skin. A nearby antenna foot or the fixing itself
        # can otherwise be mistaken for the surface carrying the load.
        n=len(rows[0])-1
        pts=[x for r in rows for x in r[:-1]]
        faces=[]
        for i in range(0,len(pts)-n,n):
            for j in range(n):
                e=i+(j+1)%n
                faces.append((i+j,e,e+n,i+j+n))
        faces.extend([tuple(range(n-1,-1,-1)),tuple(range(len(pts)-n,len(pts)))])
        return BVHTree.FromPolygons(pts,[f[::-1] for f in faces] if flip else faces)

    def captured(extent):
        part,first,end=extent
        return BVHTree.FromPolygons(part.pts,part.faces[first:end])

    if rear:
        from rear98 import profile
        how='gearbox'
        tub=solid(d.guide['rearBox98'])
        floor=d.parts['Floor • plank and diffuser']
        tray=BVHTree.FromPolygons(floor.pts,floor.faces)
        carriers,spans=d.guide['rearCarriers98'],d.guide['rearLinks98']
        actuator='pull' if d.feature('pullrod-rear') else 'push'
        control,pins='toe',d.guide['rearToe98']
        need_pipe='outlet' in profile(d.id)
    else:
        how=structure(d)
        carriers,spans=d.guide['frontCarriers98'],d.guide['links98']
        actuator='pull' if d.feature('pullrod-front') else 'push'
        control,pins='rack',d.guide['steeringJoint98']
        tub=solid([r+r[:1] for r in d.guide['noseSkin']])
    keels=[] if rear else d.guide.get('keels98',[])
    fins=[solid(r,r[0][0][0]<r[0][-2][0]) for r in keels]
    root=[]
    contact=[]
    carrier=[]
    crossings=[]
    for rows in keels:
        contact.append(min(depth(tub,r[idx]) for r in rows[1:-1] for idx in (0,-2)))
    for s in (-1,1):
        upright=captured(carriers[s])
        links=spans[s]
        if set(links)!={'upper0','upper1','lower0','lower1',control,actuator}:
            raise ValueError(f'{d.id} missing suspension link at {control}')
        shapes={}
        if rear:
            shapes['shaft']=captured(d.guide['rearShafts98'][s])
            shapes['tray']=tray
            if need_pipe:
                shapes['exhaust']=captured(d.guide['rearOutlets98'][s])
                if shapes['exhaust'].overlap(shapes['shaft']):
                    crossings.append(f'exhaust x shaft ({s})')
        for name,(start,end,rows) in links.items():
            if not rear and name.startswith('lower') and how not in ('zero','hybrid'):
                root.append(max(depth(f,start) for f in fins))
            else:
                root.append(depth(tub,start))
            joint=pins[s] if name==control else end
            carrier.append(depth(upright,joint))
            shape=solid(rows,s<0)
            for other,obj in shapes.items():
                # Legs of each triangle share one outboard clevis.
                if name[:-1]!=other[:-1] and shape.overlap(obj):
                    crossings.append(f'{name} x {other} ({s})')
            shapes[name]=shape
    seats={'root':min(root),'upright':min(carrier)}
    if contact:
        seats['bridge']=min(contact)
    return dict(style=how,links=len(root),depthsMm={k:round(v,3) for k,v in seats.items()},
                crossings=crossings)


def measure(key,lod):
    row=INDEX[key]
    d=Car(row,research(row))
    d.fit()
    d.lod=lod
    d.body()
    d.as_built=metrology.station_bounds(d)
    rolling(d)
    clouds={name:np.asarray(p.pts,dtype='f') for name,p in d.parts.items() if p.pts}
    if not all(np.isfinite(a).all() for a in clouds.values()):
        raise ValueError(f'non finite {key}')
    low=np.min([t.min(0) for t in clouds.values()],axis=0)
    high=np.max([t.max(0) for t in clouds.values()],axis=0)
    metrics=dict(lengthM=float(high[1]-low[1]),widthM=float(high[0]-low[0]),
                 heightM=float(high[2]-low[2]),wheelbaseM=d.wb,
                 trackFrontM=d.axles[0],trackRearM=d.axles[1])
    rec=metrology.report(d,metrics)
    rec['chassis']=key
    rec['lod']=lod
    rec['shapeHash']=visual_hash(key)
    rec['probeHash']=sha(HERE/'probe.py')
    # From 2022 the overall width test excludes the tyres and rims. Measure
    # both sides from the centre, including the front endplates and carriers.
    # Keep the complete stance as an independent visual measurement.
    chassis=[v[:,0] for k,v in clouds.items() if not k.startswith(('wheel_','tyre_'))]
    rec['lateralMm']=[round(float(min(x.min() for x in chassis))*1000,3),
                      round(float(max(x.max() for x in chassis))*1000,3)]
    rec['rims']=rim_sections(d,clouds)
    rec['lowerZ']=round(float(low[2])*1000,3)
    rec['highest']=max(clouds,key=lambda k:clouds[k][:,2].max())
    rec['controls']={k:round(getattr(d,k)*1000,2) for k in ('front','rear','wingF','wingR','topR','backbone')}
    rec['fit']={k:round(rec['built'][k]-v,2) for k,v in rec['targets'].items()}
    # A vertex touching a front tyre in the zero-steer pose warrants review,
    # even if it is only a single vane of the endplate. Use a cylinder with a
    # 3 mm inset inside the bulge to avoid treating tyre lettering as a contact.
    clear={}
    for f in (True,False):
        (_,_,z),w,r=d.wheels['wheel_fr' if f else 'wheel_rr']
        inner=(d.axles[0 if f else 1]-w)*.5
        prefixes=('front_wing','front_flap') if f else ('Rear wing','rear_flap')
        vertices=np.concatenate([v for k,v in clouds.items() if k.startswith(prefixes)])
        at=vertices[np.abs(vertices[:,0])>=inner+.003]
        if len(at):
            minimum=np.hypot(at[:,1]-(d.wb if f else 0),at[:,2]-z).min()-r
            clear['front' if f else 'rear']=round(float(minimum)*1000,1)
        if f:
            broad=vertices[np.abs(vertices[:,0])>.2001]
            rec['outerFront']=round((float(np.max(broad[:,1]))-d.wb)*1000,2)
    rec['clearance']=clear
    rec['below']=underbody(d,clouds)
    rec['intervals']={k:round(v*1000,2) for k,v in d.tolerance.items()}
    rec['flags']=[]
    if d.venturi:
        rec['floorMargins']=floor_margins(d)
        for field,value in rec['floorMargins'].items():
            if value<-.05:
                rec['flags'].append(f'floor {field} {value} mm')
    import cowling
    rec['cover']=cowling.measurements(d)
    if d.year in (2020,2021):
        area=rec['cover']['projectedAreaMm2']=cover_projection(d)
        if area<=44990:
            rec['flags'].append(f'engine cover projection {area} mm²')
    if d.year==2026:
        # C2.3.4 and C2.3.5. The outer mesh locates XF and XC, not
        # the hidden bulkhead. Check existence of a common XA datum.
        delta=1000*(d.wb-d.backY)
        a,b=max(0.,1830-delta),min(150.,2030-delta)
        rec['compatibleXaMm']=[round(a,2),round(b,2)]
        if a>b+1.e-6:
            rec['flags'].append(f'incompatible cockpit and axle {delta} mm')
    for field,slack in rec['cover']['margins'].items():
        if slack<-.25:
            rec['flags'].append(f'cover {field} {slack} mm')
    for part,(_,depth,*_) in rec['below'].items():
        rec['flags'].append(f'{part} through floor by {depth} mm')
    front=d.aero_section['front']
    if d.year<=2021:
        rec['frontMargins']=front_clearance(d,clouds)
        for field,value in rec['frontMargins'].items():
            if value<-.1:
                rec['flags'].append(f'{field} {value} mm')
        for field in ('side','shoe'):
            minimum='min'+field.title()+'Mm2'
            if minimum in front:
                used=front[field+'Mm2']
                rec[field+'Area']=[used,front[minimum]]
                if used<front[minimum]:
                    rec['flags'].append(f'front {field} area {used} mm²')
    if d.year==2026:
        from inspection26 import margins
        rec['activeMargins']=margins(d)
        for field,value in rec['activeMargins'].items():
            if value<-.1:
                rec['flags'].append(f'{field} {value} mm')
    if 2022<=d.year<=2025:
        rec['frontMargins']=wing_projection(d)
        rec['rearMargins']=rear_projection(d)
        for field,value in {**rec['frontMargins'],**rec['rearMargins']}.items():
            if value<-.1:
                rec['flags'].append(f'{field} {value} mm')
    if 2009<=d.year<=2016:
        rec['innerProjection']=projected_side(d)
        if rec['innerProjection']>20000:
            rec['flags'].append(f'inner projection {rec["innerProjection"]} mm²')
    if 'gapsMm' in front:
        rec['frontSlots']=front['gapsMm']
        rec['frontIncidence']=[round(min(q[4]/q[3] for q in c),5) for c in front['leaves']]
        for lo,hi in rec['frontSlots']:
            if lo<5. or hi>15.:
                rec['flags'].append(f'flap slot {lo}..{hi}')
    elif 'slot' in front:
        rec['frontSlots']=[front['slot']['closedMm']]
        rec['frontOpen']=front['slot']['openMm']
        rec['bearings']=front['supports']
    if hasattr(d,'slot'):
        rec['slot']=d.slot
        rec['motion']=d.mounts
        if d.drs:
            closed,opened=(d.slot[key] for key in ('closedMm','openMm'))
            lo,hi=(9.4,13.) if d.year==2025 else (10.,15.)
            if closed[0]<lo or closed[1]>hi:
                rec['flags'].append(f'closed DRS gap {closed}')
            if opened[0]<lo or opened[1]>d.slot['maxGapMm']:
                rec['flags'].append(f'open DRS gap {opened}')
    if hasattr(d,'plate_area'):
        rec['projection']=[d.plate_area,d.min_plate_area]
        if d.plate_area<=d.min_plate_area:
            rec['flags'].append('plate area '+str(d.plate_area))
    if 1998<=d.year<=2009:
        for field in ('frontLinks','rearLinks'):
            links=link_seats(d,rear=field=='rearLinks')
            rec[field]=links
            for joint,value in links['depthsMm'].items():
                if value<3.:
                    rec['flags'].append(f'{field} {joint} {value} mm')
            rec['flags'].extend(f'{field} {issue}' for issue in links['crossings'])
        rec['rearMargins'],rec['rearSlots']=rear_period(d)
        for field,value in rec['rearMargins'].items():
            if value<-.05:
                rec['flags'].append(f'rear {field} {value} mm')
    if max(map(abs,rec['lateralMm']))>.5*d.bounds['width']+.1:
        rec['flags'].append('chassis outside lateral plane')
    if d.year<2022 and rec['built']['width']>d.bounds['width']+.1:
        rec['flags'].append('width limit')
    if rec['built']['front']>d.bounds['front']+1:
        rec['flags'].append('front limit')
    cap=metrology.ENVELOPES['maxWheelbase'].get(str(d.year))
    if cap and rec['built']['wheelbase']>cap+.1:
        rec['flags'].append('wheelbase limit')
    if abs(rec['built']['front']+rec['built']['rear']+rec['built']['wheelbase']-rec['built']['length'])>.1:
        rec['flags'].append('axle and overhang sum')
    if rec['built']['rear']+1<d.bounds['minRear'] or rec['built']['rear']>d.bounds['rear']+1:
        rec['flags'].append('rear limit')
    for field,error in rec['residual'].items():
        if abs(error)>max(1.,rec['intervals'][field]):
            rec['flags'].append(field+' residual '+str(error))
    for field,error in rec['fit'].items():
        if abs(error)>1.:
            rec['flags'].append(field+' fit '+str(error))
    for field,value in clear.items():
        if value<0:
            rec['flags'].append(field+' wheel overlap '+str(value))
    if abs(rec['lowerZ'])>1:
        rec['flags'].append('contact')
    if d.bounds['outerFront'] and rec['outerFront']>d.bounds['outerFront']+1:
        rec['flags'].append('outerFront limit')
    d.finish.mapping_for.cache_clear()
    return rec


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('cars',nargs='+')
    parser.add_argument('--lod',type=int,default=0,choices=[0,1,2])
    parser.add_argument('--tag',default='design')
    parser.add_argument('--strict',action='store_true',help='Also fail on clearance or target discrepancies')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    if not args.tag.replace('-','').isalnum():
        raise ValueError('Bad inspection name')
    root=CACHE/'probes'/args.tag
    root.mkdir(exist_ok=True,parents=True)
    keys=selection(args.cars)
    failed=[]
    flagged=[]
    start=time.monotonic()
    for i,k in enumerate(keys):
        try:
            record=measure(k,args.lod)
            store(root/(k+'.json'),record)
            if record['flags']:
                print(k,record['flags'],flush=True)
                flagged.append(k)
        except Exception:
            failed.append(k)
            traceback.print_exc()
        if (i+1)%20==0:
            print(f'Checked {i+1}/{len(keys)}, {time.monotonic()-start:.1f} s',flush=True)
    print(f'{len(keys)} measured, {len(flagged)} requiring inspection, {len(failed)} failed in {time.monotonic()-start:.1f}s')
    if failed:
        raise RuntimeError(failed)
    if args.strict and flagged:
        raise RuntimeError(f'Inspection required for {flagged}')


if __name__=='__main__':
    main()
