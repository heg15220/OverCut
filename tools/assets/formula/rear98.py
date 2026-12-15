"""Rear foils and exhaust outlets for 1998–2009, in the car's axle frame.

All profile distances are millimetres. Axial Y increases towards the nose.
A plate follows its photograph up to the tolerance of the measured station.
The upper assembly, its lower mounting beam and its load paths use separate
reference boxes. There is deliberately no DRS pivot on these cars.
"""
from functools import lru_cache
from math import cos, sin, pi, radians, tan
from design import HERE, load


@lru_cache(maxsize=12)
def _year(year):
    return load(HERE/'research'/'rear98'/f'{year}.json')


def profile(key):
    return _year(int(key[:4]))[key]


def shell(d,outer,full):
    """CCW side elevation. The two heels, shoulder and upwind radius
    are independent. Retain the RB5's deep skirt and curved top lip.
    """
    from surface import arc, samples
    a,b,style,r,h,k,heel=profile(d.id)['panel']
    aft=-outer
    if d.year<2004:
        fore=min(-.004,aft+d.form['rearChord']+.043+d.form.get('rearPlateExtension',0.))
    else:
        fore=-.142 if d.year==2004 else -.001
    low=d.form['plateHeel']
    if d.year<2009:
        low=max(d.floorZ+.3015,low)
    if d.feature('low-plates'):
        low=.071
    high=d.topR
    a,b,r,h,k,heel=[v*.001*full for v in (a,b,r,h,k,heel)]
    steps=d.level(8,6,4)
    if d.feature('low-plates'):
        # The skirt reaches the diffuser. The lower edge is nearly
        # horizontal and wraps around the shaft behind the wheel.
        pts=[(aft+heel,low+.014),(fore-k*.54,low+.008),
             (fore-.043,low+.037),(fore-.009,low+h*.61),(fore-.004,low+h*1.14),
             (fore-.035,low+.431),(fore-.025,low+.521),(fore,high-r)]
    else:
        pts=[(aft+heel,low),(fore-k,low)]
        for t in samples(steps)[1:]:
            pts.append((fore-k*(1.-t)**1.39,low+h*t*(.83+.17*t)))
        pts.append((fore,high-r))
    pts.extend((fore+r*(cos(t)-1.),high+r*(sin(t)-1.))
               for t in arc(steps,0.,pi*.5)[1:])
    if d.feature('low-plates'):
        pts.extend((fore-r+(aft+a-fore+r)*t,high-.036*full*sin(t*pi))
                   for t in samples(14)[1:-1])
    if style==1:
        # Trimmed rear corner with a ledge over the side mark.
        pts.extend([(aft+a+.009,high),(aft+a,high-.006),(aft+a-.009,high-b*.69),
                    (aft+a-.017,high-b*.82),(aft+.009,high-b*.89),(aft,high-b)])
    else:
        for t in samples(steps):
            if style==0:
                u,v=1.-sin(t*pi*.5),1.-cos(t*pi*.5)
            elif style==2:
                u,v=cos(t*pi*.5)**1.3,sin(t*pi*.5)
            else:
                u,v=1.-t,t*(1.34-.34*t)
            pts.append((aft+a*u,high-b*v))
    pts.extend([(aft,low+.089+heel*.25),(aft+heel*.14,low+.026)])
    return pts


def panel(d):
    # No credit for the louvre cuts, even for an oblique line of sight.
    from rearfoil import minimum_area,elevation_area
    minimum=minimum_area(d.year)
    outer=min(-d.tailY,d.plateAft or -d.tailY)
    limit=min(-d.tailY,(d.plateAft or -d.tailY)+d.tolerance.get('plateAft',0.))
    n,ch,dy=profile(d.id)['vents']
    reserve=minimum+520+n*(ch+dy)*7
    pts=shell(d,outer,1.)
    # First spend the photo tolerance. Only then soften the cutouts,
    # never changing the span or scaling the height to manufacture area.
    if elevation_area(d,pts)<reserve:
        def fit(make,a,b):
            best=make(b)
            for _ in range(13):
                mid=(a+b)*.5
                q=make(mid)
                if elevation_area(d,q)>=reserve:
                    b,best=mid,q
                else:
                    a=mid
            return best
        if outer<limit:
            pts=fit(lambda x:shell(d,x,1.),outer,limit)
        if elevation_area(d,pts)<reserve:
            pts=fit(lambda u:shell(d,limit,1.-u),0.,.88)
    d.min_plate_area=minimum
    d.plate_station=-min(y for y,z in pts)
    return pts


def section_bounds(d):
    # Zmin, Zmax relative to the reference plane, and the XR window.
    y=d.year
    return (.73 if y==2009 else .60 if y>=2001 else .504,
            .95 if y==2009 else .8,
            .15 if y==2004 else 0.,.35 if y>2004 else .50 if y==2004 else d.plate_station)


def upper(d,pts,span):
    import numpy as np
    from surface import mix, smooth, samples
    from wings import plate_window
    from hinges import fit_slot
    v=profile(d.id)
    count,depth,inc,droop,turn,notch=v['upper']
    lo,hi,start,end=section_bounds(d)
    f=d.form
    # In 2007 the shrouds need room above and below the profile.
    clr=.0124 if d.year>=2007 else .003
    lead=max(start+.003,0.)
    aft=min(d.plate_station-.012,end-clr)
    chord=min(f['rearChord'],aft-lead)
    sweep=f['rearSweep']
    peak=d.topR-max(.011,clr+.001)
    base=max(d.floorZ+lo+clr+.013-droop*.001,peak-f['rearRise'])
    split=f.get('rearSplit',.563)
    parts=[(.001*depth,.011+.215*depth*.001),(.069,.024)]
    if count==3:
        # The extra forward section is a shallow, short-chord vane,
        # followed by the two pressure surfaces bearing the team signs.
        parts.insert(0,(.072,.022))
    xs=[span*(2.*t-1.) for t in samples(d.level(36,20,10))]
    if notch:
        xs=sorted(set(xs+[0.,-.017,.017,-.036,.036]))
    blades=[[] for _ in parts]
    for x in xs:
        u=abs(x)/span
        tip=smooth((u-.71)/.29)
        fy=-aft+chord-sweep*(1.-u*u)
        by=-aft+.003*u**4
        low=base+droop*.001*(1.-u*u)
        cut=max(0.,1.-abs(x)/.036)*notch*.001
        high=peak-.001*turn*u**4-cut
        # The first and last 6 mm of the stack are embedded in solid
        # panel, even with a deep recess or a short nose radius.
        front=plate_window(pts,low+.003)
        tail=plate_window(pts,high+.003)
        if front:
            fy=mix(fy,min(fy,front[1]-.005),tip)
        if tail:
            by=mix(by,max(by,tail[0]+.006),tip)
        if by>=fy-.127 or low>=high-.055:
            raise ValueError(f'{d.id} short wing window {fy-by:.4f} by {high-low:.4f}')
        if count==3:
            delta=(fy-by)*(.318+.023*(1.-u*u))
            rise=(high-low)*.226
            blades[0].append((x,fy,low,delta,rise))
            fy-=delta-.011
            low+=rise+.010
        main=(fy-by)*(split+.014*(u*u-.5))
        dh=(high-low)*inc*.01
        blades[-2].append((x,fy,low,main,dh))
        lip=fy-main+.012
        h=low+dh+.012
        blades[-1].append((x,lip,h,lip-by,high-h))
    for j in range(1,len(blades)):
        gap=.0106 if j==1 and count==3 else .0119
        blades[j]=fit_slot(blades[j-1],blades[j],parts[j-1],parts[j],gap)
    return [(np.asarray(rows),shape) for rows,shape in zip(blades,parts)]


def lower(d,pts,span):
    import numpy as np
    from surface import samples,smooth,mix
    from wings import plate_window
    ch,bow,_=profile(d.id)['beam']
    # The 2009 beam occupies a shallower fore-aft box than in 2008.
    end=min(.346 if d.year==2009 else .495,d.plate_station-.024)
    depth=min(end-.155,ch*.001)
    z=d.floorZ+.318
    rise=.056 if d.year==2009 else .042
    rows=[]
    for t in samples(d.level(28,16,8)):
        x=span*(2*t-1)
        u=(x/span)**2
        tip=smooth((abs(x)/span-.66)/.34)
        h=z+bow*u*.001
        y=-end+depth-.008*(1.-u)
        aft=-end+.006*u
        limits=plate_window(pts,h-.010)
        if limits:
            y=mix(y,min(y,limits[1]-.003),tip)
            aft=mix(aft,max(aft,limits[0]+.003),tip)
        rows.append((x,y,h,y-aft,rise-u*bow*.00075))
    return np.asarray(rows),(.087,.027)


def section_shape(rows,params,x):
    from hinges import skin, sample
    from shapely import Polygon
    import numpy as np
    row=sample(rows,[x])
    return Polygon(np.vstack((skin(row,params,1,10)[0],skin(row,params,-1,10)[0,::-1])))


def cutouts(d,pts,edges):
    """Cut through the two skins. Stop a slit before a structural bond
    instead of drawing a black line over the tip of a flap.
    """
    from shapely import Polygon, LineString, union_all
    from surface import samples
    panel=Polygon(pts)
    if not panel.is_valid:
        raise ValueError(d.id+' invalid rear panel')
    n,ch,fall=profile(d.id)['vents']
    y=panel.bounds[2]-.012
    holes=[]
    if n:
        free=panel.buffer(-.006).difference(union_all(edges).buffer(.005))
        for i in range(n):
            z=d.topR-(.054 if d.feature('low-plates') else .021)-.0175*i
            path=LineString([(y-t*ch*.001,z-fall*.001*(.36*t+.64*t*t))
                             for t in samples(d.level(7,5,3))])
            line=path.intersection(free)
            if line.geom_type=='MultiLineString':
                line=max(line.geoms,key=lambda q:q.length)
            if line.length<.040:
                raise ValueError(f'{d.id} lost slot {i} ({line.length:.4f})')
            holes.append(line.buffer(.00275,quad_segs=d.level(3,2,1),join_style='mitre'))
    return panel.difference(union_all(holes)) if holes else panel


def sheet(wing,geometry,x0,x1,outside,inside,lip='raw',shade=.70):
    """Triangulate the sandwich around each actual opening. One UV field
    over the entire cheek keeps the lettering aligned on slotted panels.
    """
    from surface import ratio
    from shapely import constrained_delaunay_triangles
    from shapely.geometry.polygon import orient
    geo=orient(geometry)
    y0,z0,y1,z1=geo.bounds
    reverse=x1<x0
    for tri in constrained_delaunay_triangles(geo).geoms:
        ring=tri.exterior
        yz=list(ring.coords)[:3]
        uv=[(ratio(y,y1,y0) if reverse else ratio(y,y0,y1),ratio(z,z0,z1)) for y,z in yz]
        flip=ring.is_ccw==reverse
        wing.poly(outside,[(x1,y,z) for y,z in yz],flip,uv)
        wing.poly(inside,[(x0,y,z) for y,z in yz],not flip,uv,ao=shade)
    for loop in (geo.exterior,*geo.interiors):
        wing.grid(lip,[[(x,y,z) for y,z in loop.coords] for x in (x0,x1)],
                  flip=reverse,wrap=True,smooth=False)
