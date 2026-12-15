"""RF-3D-01/02/05. Section C geometric checks for the 2026 cars.

All coordinates are from the meshes and their defining sections, not
bounding boxes of the entire assembly. Test the reference projections at
each station, including their corners, and report margins in millimetres.
This is visual QA. A sampled clearance is not the FIA's spherical gauge.
"""
import numpy as np
from hinges import skin, sample, nearest


def points(data):
    return np.asarray(data).reshape(-1,3).T


def silhouette(x,y,required,at=None):
    """Minimum overlap of a contour with a reference mask at height y.
    The edges can be concave. Do not count space across a hole as covered.
    """
    poly=np.column_stack([x,y])
    ref=np.asarray(required)
    if at is None:
        at=[ref[:,1].min(),ref[:,1].max()]
    heights=np.unique(np.r_[y,ref[:,1],np.linspace(*at,61)])
    def cuts(loop,h):
        return sorted(a+(b-a)*((h-u)/(v-u)) for (a,u),(b,v) in zip(loop,np.roll(loop,1,axis=0))
                      if min(u,v)<=h<max(u,v))
    margin=1.
    for h in heights:
        if h<at[0]-1e-8 or h>at[1]+1e-8:
            continue
        h=np.clip(h,at[0]+1e-8,at[1]-1e-8)
        mask=cuts(ref,h)
        cross=cuts(poly,h)
        for a,b in zip(mask[::2],mask[1::2]):
            if not cross:
                return -min(abs(y-h))
            overlap=max(min(a-low,high-b) for low,high in zip(cross[::2],cross[1::2]))
            margin=min(margin,overlap)
    return margin


def sections(blades,shapes,clearance):
    values=[]
    for i in range(len(blades)-1):
        a,b=blades[i:i+2]
        lo=max(a[0][0],b[0][0])
        hi=min(a[-1][0],b[-1][0])
        stations=np.unique([lo,hi,*[p[0] for rows in [a,b] for p in rows if lo<p[0]<hi]])
        x=np.unique(np.r_[stations,(stations[:-1]+stations[1:])*.5])
        gap=nearest(skin(sample(a,x),shapes[i],1,10),skin(sample(b,x),shapes[i+1],-1,10))
        values.extend([gap.min()-clearance[0],clearance[1]-gap.max()])
    return min(values)


def margins(d):
    m={}
    def test(name,*values):
        m[name]=min([m.get(name,1.),*(np.min(v) for v in values)])
    def front(x,y,z):
        ahead=y-d.wb
        return np.minimum.reduce([ahead-.3,1.25-ahead,1.2875-.375*x-ahead,
                                  np.hypot(ahead,z-.360)-.4625])
    def side_roof(y):
        return np.minimum(.375,.375-(y-d.wb-.750)*5/12)
    f=d.aero_section['front']
    s=d.aero_section['rear']
    # §§21–26 and the three corresponding reference surfaces. The main
    # profiles are cut at the endplate, i.e. evaluate up to that join.
    profiles=[f['profile']]+f['leaves']
    shapes=[(.091,.041),(.064,.032),(.064,.032)]
    for i,layer in enumerate(profiles):
        if i and layer[0][0]>0:
            layer=profiles[i]=f['centre'][i-1 if len(f['centre'])==2 else 0]+layer
        a=np.asarray(layer)
        x,y,h,c,r=a.T
        low=skin(a,shapes[i],-1,10)
        high=skin(a,shapes[i],1,10)
        zmin=low[:,:,1].min(1)-d.floorZ
        zmax=high[:,:,1].max(1)-d.floorZ
        test('frontSkin',zmin-np.interp(x,[0,.100,.675],[.060,.060,.115]),
             np.interp(x,[0,.400,.675],[.200,.300,.275])-zmax,.675-x)
        test('frontPlan',np.minimum(1.25,1.2875-.375*x)-(y-d.wb),
             y-d.wb-c-np.maximum(.475,.750-.625*x))
        if i==0:
            test('frontLeadingCover',y-d.wb-(1.225-.225*x/.675))
        if i==2:
            test('frontTrailingCover',.850-.150*x/.675-(y-d.wb-c))
    test('frontSlots',sections(profiles,shapes,(.005,.015)))
    x,y,z=points(d.front_skins)
    z-=d.floorZ
    test('frontPlate',front(x,y,z),z-.075,side_roof(y)-z,x-.575,.680-x)
    x,y,z=points(f['plate'])
    test('frontPlateCover',silhouette(y-d.wb,z-d.floorZ,
        [[.95,.08],[.975,.175],[.625,.35],[.475,.35],[.460,.225],[.4,.08]]))
    x,y,z=points(d.foot_skins)
    z-=d.floorZ
    test('frontShoe',front(x,y,z),z-.075,np.where(x>.750,.170,.120)-z,x-.560,.900-x)
    rows=np.asarray(d.foot_skins[0])
    x,y,_=points(np.concatenate([rows[:,0],rows[::-1,-1]]))
    test('frontShoeCover',silhouette(y-d.wb,x,[[.875,.895],[.425,.895],[.425,.670],[1.,.670]]))
    for layer,t in d.dive_skins:
        a=np.asarray(layer)
        x,y,h,c,r=a.T
        high=skin(a,(t,.034),1,6)
        low=skin(a,(t,.034),-1,6)
        test('frontDive',x-.575,.900-x,.95-(y-d.wb),y-d.wb-c-.550,
             low[:,:,1]-d.floorZ-.175,np.minimum(.340,side_roof(high[:,:,0]))-(high[:,:,1]-d.floorZ),
             .050-(high[:,:,1].max()-low[:,:,1].min()))
    # §§30–31. Active surfaces in the closed pose and the two fixed tabs.
    rears=[s['profile'],s['flap']]+s['additional']
    for i,blade in enumerate(rears):
        sample_rows=blade+d.rear_tabs[i-1] if i>0 else blade
        a=np.asarray(sample_rows)
        x,y,h,c,r=a.T
        low=skin(a,d.rear_skins[i],-1,10)
        high=skin(a,d.rear_skins[i],1,10)
        zmin=low[:,:,1].min(1)-d.floorZ
        zmax=high[:,:,1].max(1)-d.floorZ
        test('rearSkin',zmin-np.interp(abs(x),[.150,.575],[.725,.785]),.880-zmax,
             .575-abs(x),-y-.165,.630+y-c)
    test('rearSlots',sections(rears,d.rear_skins,(.008,.012)),
         sections([s['profile']]+d.rear_tabs,d.rear_skins,(.008,.012)))
    x,y,z=points(d.cheek_skins)
    a=-y
    z-=d.floorZ
    test('rearCheek',x-np.interp(z,[.425,.700],[.345,.535]),
         np.interp(z,[.375,.675],[.375,.575])-x,z-.250,.880-z)
    test('rearShape',a-.150,.750-a,a-.375+(z-.250)*.215/.450,
         .625+(z-.250)/3-a,z-.250-(a-.450)*.25)
    x,y,z=points(s['plate'])
    test('rearCover',silhouette(-y,z-d.floorZ,
         [[.250,.870],[.740,.870],[.625,.310],[.375,.310],[.165,.700],[.165,.800]]))
    return {k:round(float(v)*1e3,3) for k,v in m.items()}
