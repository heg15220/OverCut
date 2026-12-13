"""RF-3D-02/03/04 §7.2. Nürburgring start-straight roof survey.

Nordschleife (70) and GP (94) contain the same 459 m spectator footprint
and have different height datums. Infer the two eaves from local DOM1,
retaining the separate, lower roof by the photovoltaics. Only geometry
between that footprint and the seating edge is added. The rear buildings,
walkway, trackside boards, signage and racing surface are left untouched.
"""
import math
import numpy as np
import shapely as shp

SOURCES = [
    "https://geo4.service24.rlp.de/wms/rp_dop20.fcgi",
    "https://geobasis-rlp.de/data/dom1/current/tif/",
    "https://geobasis-rlp.de/data/dgm1/current/tif/",
    "https://www.govdata.de/dl-de/by-2-0",
    "https://www.nuerburgring-langstrecken-serie.de/language/de/2009/02/27/neue-haupttribuene-bietet-platz-fuer-5000-fans/",
    "https://www.bmw-m.com/en/topics/magazine-article-pool/25-jahre-bmw-m-und-nuerburgring.html",
    "https://www.speedheads.de/auto-news/nuerburgring-das-drohende-aus-und-die-folgen-0006957.html",
    "https://www.cup-tourenwagen-trophy.de/wp-content/uploads/2018/06/Fahrerlager2015.pdf#page=2",
    "https://www.mscadenau.de/files/info/2016/01_2016/MSC%20Adenau%20Info%2001_2016.pdf#page=29",
]
CREDIT = ("©GeoBasis-DE / LVermGeoRP (2026), dl-de/by-2-0, http://www.lvermgeo.rlp.de "
          "[Daten bearbeitet]. Overture Maps Foundation and contributors, © OpenStreetMap "
          "contributors. Visual references from Nürburgring Langstrecken-Serie, BMW M and Speed Heads.")
LICENSE = "dl-de/by-2-0 (DOP20, DOM1 and DGM1), ODbL 1.0 (mapped geometry)"

# Overture footprint, coordinates east and south of 6.9475 E, 50.33556 N.
A = np.array([-281.714,343.307])
B = np.array([45.772,21.651])
U = (B-A)/np.linalg.norm(B-A)
FRAME = np.array([U,[-U[1],U[0]]])
# Back edge shared with the envelopes in architecture.py. Truncate the
# roof over the stand here to avoid duplicating the glazed hall beyond.
STATIONS = (0.,32.78,83.23,172.37,250.95,319.43,459.2)
DEPTHS = (16.03,15.54,14.38,14.21,11.92,9.91,5.86)
SEAM = 330.25
STEEL = "#495157"
SILVER = "#bbc0bf"
GRAPHITE = "#373f46"
FASCIA = "#d5d5cd"

# The long covered outlet of the straight (T4) and the crescent at the
# first corner (T4a). Endpoints register the two seating sectors. Their
# floor levels vary by several metres even where the eave is almost flat.
T4 = np.array([[-454.626,505.385],[-332.324,381.275]])
T4A = np.array([[-532.718,514.118],[-453.115,517.335]])
ARC = np.array([41.14,11.48])
MST = np.linspace(-1.,139.1,7)


def _basis(pair):
    e = pair[1]-pair[0]
    e = e/np.linalg.norm(e)
    return np.array([e,[-e[1],e[0]]])


def _registered(site):
    return (site.id==94 and (site.lon,site.lat)==(6.9475,50.33556)
            and site.lidar.present and site.lidar.ground is not None
            and not site.lidar.historic)


def filter_trees(site,trees):
    """DOP20 shows roof supports at these unclassified DOM1 peaks."""
    if not _registered(site) or not len(trees):
        return trees
    xyz = np.asarray([[t[0],t[1],t[3]] for t in trees])
    x,z = ((xyz[:,:2]-T4[0])@_basis(T4).T).T
    # The 10 m mast rhythm, return at the pedestrian bridge, and the
    # eastern roof below the high metalwork, including the coaster loop.
    height = xyz[:,2]
    frame = ((x>-.5)&(x<184.8)&(z>29)&(z<33.7)&(height>18))
    passage = ((abs(x-162.5)<2.1)&(z>33.7)&(z<41.5)&(height>16))
    edge = ((x>182.5)&(x<213.5)&(z>5.5)&(z<43.5)&(height>17))
    u,v = ((xyz[:,:2]-T4A[0])@_basis(T4A).T-ARC).T
    radius = np.hypot(u,v)
    angle = np.degrees(np.arctan2(-v,-u))
    ring = (radius>10)&(radius<16.5)&(angle>-4)&(angle<141)&(height>12)
    return [t for t,masked in zip(trees,frame|passage|edge|ring)
            if not (masked and t[8] and t[7] in ("grove","crown"))]


def _match(front,pair):
    if len(front)<2:
        return False
    ends = np.asarray([front[0],front[-1]])
    return min(np.linalg.norm(ends-pair),np.linalg.norm(ends-pair[::-1]))<1.


def _tier(site,front,value):
    if not _registered(site):
        return value
    # The 35-row bank climbs uphill. Limit the rise to the height available
    # below the measured soffit. The 39-row corner has a lower inner lip.
    if _match(front,T4):
        return min(value,.41)
    if _match(front,T4A):
        return min(value,.365)
    return value


def _main(site,front):
    if (site.id not in (70,94) or len(front)<2 or
            (site.lon,site.lat)!=(6.9475,50.33556) or not site.lidar.present or
            site.lidar.ground is None or site.lidar.historic):
        return False
    ends = np.asarray([front[0],front[-1]])
    return min(np.linalg.norm(ends-[A,B]),np.linalg.norm(ends-[B,A]))<1.6


def riser(site,front,value):
    # The generic p95 measures the roof and incorrectly raises the back
    # row into it. Keep row counts, entrances and the crowd profile coupled
    # to the deck geometry. The actual row rise is an estimate.
    return min(.38,value) if _main(site,front) else _tier(site,front,value)


def _samples(site,u,v,origin=A,axes=FRAME):
    # Compare against the actual elevation in each layout, never just the
    # height over ground. Terrain falls away below the western end.
    data = site.lidar
    xy = origin+np.stack(np.broadcast_arrays(u,v),axis=-1)@axes
    i,j = np.moveaxis(np.floor((xy-data.origin)/data.step).astype(int),-1,0)
    if np.any((i<0)|(j<0)|(i>=data.n)|(j>=data.n)):
        raise ValueError("Check extent of Nürburgring surface grid")
    ground = data.ground[j,i]
    above = data.height[j,i]
    measured = (ground>-9998)&(above>1.)
    offset = data.info["heightBase"]-site.site["heightBase"]
    return np.where(measured,ground+above+offset,np.nan)


def _fit(site,lower):
    # Keep away from the adjacent roofs and the rooftop installations.
    # Scan up to the first high return across the stand, then reject
    # interrupts such as the timing gantry before fitting a straight eave.
    u = np.arange(335.,456.) if lower else np.arange(10.,325.)
    v = np.arange(-3.,6.,.25) if lower else np.arange(-14.,3.,.25)
    top = _samples(site,u[None,:],v[:,None])
    ref = top[v>=(3. if lower else .5)]
    level = float(np.nanmedian(ref))
    valid = np.isfinite(ref)&(abs(ref-level)<.38)
    target = 630. if lower else 631.8
    if valid.mean()<.67 or abs(level+site.site["heightBase"]-target)>.72:
        raise ValueError("Verify Nürburgring DOM1 roof elevations")
    hits = top>=level-.68
    first = v[np.argmax(hits,axis=0)]
    good = hits.any(axis=0)&(first>v[0])
    for _ in range(2):
        if good.mean()<.8:
            raise ValueError("Verify Nürburgring eave support")
        slope,intercept = np.polyfit(u[good],first[good],1)
        error = abs(first-(slope*u+intercept))
        good &= error<1.1
    if not -.034<slope<-.011 or good.mean()<.8:
        raise ValueError("Verify alignment of the Nürburgring roof")
    return dict(levelM=round(level,3),slope=round(float(slope),6),
                interceptM=round(float(intercept),3),samples=int(good.sum()),
                p90ResidualM=round(float(np.percentile(error[good],90)),3))


def _rear(x):
    return float(np.interp(x,STATIONS,DEPTHS))-.035


def _section(g,roof,start,end,rear,lower):
    def front(x):
        return x*roof["slope"]+roof["interceptM"]
    def surface(x,z):
        # Slight fall from the fascia to the drainage line.
        return roof["levelM"]-.009*(z-front(x))+.049
    # The seams in the metal envelope are modelled separately from the
    # primary supports. The latter sit behind the final occupied row.
    posts = np.linspace(start+.48,end-.48,round((end-start)/12)+1)
    ticks = sorted({start,end,*[x for x in STATIONS if start<x<end],
                    *np.linspace(start,end,round((end-start)/6)+1)})
    for x0,x1 in zip(ticks,ticks[1:]):
        p,q,r,s = ((x0,front(x0)),(x0,_rear(x0)),(x1,_rear(x1)),(x1,front(x1)))
        up = [(*a,surface(*a)) for a in (p,q,r,s)]
        down = [(x,z,h-.19) for x,z,h in up]
        g.quad(*up,"#d1d1cb" if lower else "#50575c","painted")
        g.quad(*down[::-1],"#81878a" if lower else "#656b6d","painted")
        g.quad(up[1],up[2],down[2],down[1],SILVER,"painted")
        g.beam(up[0],up[3],.22,FASCIA,depth=.34)
        for t,depth,width,colour in ((.055,.25,.19,GRAPHITE),(.46,.13,.12,STEEL),
                                     (.78,.13,.12,STEEL),(.98,.35,.23,STEEL)):
            a,b = [(x,(1-t)*front(x)+t*_rear(x)) for x in (x0,x1)]
            g.beam((*a,surface(*a)-.29),(*b,surface(*b)-.29),width,colour,depth=depth)
        if x1==end:
            g.quad(up[2],up[3],down[3],down[2],SILVER,"painted")
        if x0==start:
            g.quad(up[0],up[1],down[1],down[0],SILVER,"painted")
    # Primary frame and the metal lip along the low side of each eave.
    for i,x in enumerate(np.linspace(start+.22,end-.22,round((end-start)/4)+1)):
        f,b = front(x)+.09,_rear(x)-.10
        g.beam((x,f,surface(x,f)-.29),(x,b,surface(x,b)-.29),.14,GRAPHITE,depth=.27)
        if i%2==0:
            g.beam((x,f+.12,surface(x,f)),(x,b-.1,surface(x,b)),.064,SILVER,depth=.062)
    margins = []
    for x in posts:
        # Locate each mast in the free band between the final row and
        # the wall. The outline tapers significantly at both ends.
        row = float(np.interp(x,rear[:,0],rear[:,1]))
        free = _rear(x)-row
        if free<.28:
            raise ValueError("Support inside Nürburgring seating envelope")
        z = _rear(x)-min(.34,free*.44)
        margins.append(z-row-.115)
        h = surface(x,z)
        foot = g.floor(x,z,.26,.23)
        g.beam((x,z,foot),(x,z,h-.18),.26,STEEL,depth=.22)
        g.beam((x,z,h-1.6),(x,z-3.6,h-.28),.15,STEEL,depth=.19)
    roof.update(rangeM=[start,end],posts=len(posts),minRearGapM=round(min(margins),3))
    return min(surface(x,_rear(x)) for x in ticks)-1.74


def _equipment(g,top):
    # Bright rectangular units recur in DOP20. Require individual height
    # support in DOM1. No grille, label or photograph is copied.
    items = []
    for x in (20.7,58.4,95.6,133.7,170.8,208.3,248.3):
        z = _rear(x)-4.5
        samples = _samples(g.site,np.arange(x-2,x+2,.5)[None,:],
                           np.arange(z-3,z+3,.5)[:,None])
        h = float(np.nanpercentile(samples,65))
        if not .85<h-top<3.6:
            continue
        g.box(x,z,3.8,6.65,top-.24,h-.19,STEEL)
        g.box(x,z,4.14,6.94,h-.19,h,SILVER)
        for f in (.35,.55,.75):
            y = top+f*(h-top)
            g.face((x-1.69,z-3.354),(x+1.69,z-3.354),y,y+.11,GRAPHITE,"metal")
        items.append(dict(uM=x,zM=round(z,2),topM=round(h,2)))
    return items


def _local_detail(site,pair,batches):
    from landmarks.geometry import Detail
    lon,lat = site.geographic(pair[0])
    dx,dz = pair[1]-pair[0]
    detail = Detail(site,dict(name="Nürburgring first turn",lon=lon,lat=lat,
        widthM=math.hypot(dx,dz),depthM=30.,heightM=20.,crossing=True,
        headingDeg=math.degrees(math.atan2(dx,-dz))),batches)
    detail.base = 0.
    return detail


def _plane(site):
    # Reject the narrow raised ties in the DOM, not the gradual changes
    # across and along the roof. Inlier residuals are relative to the
    # local DOM1 grid, not a claim about absolute geodetic accuracy.
    u,v = np.meshgrid(np.arange(4.,181.),np.arange(8.,29.))
    h = _samples(site,u,v,T4[0],_basis(T4))
    mat = np.stack((u,v,np.ones_like(u)),axis=-1)
    good = np.isfinite(h)&(h>10)&(h<15)
    for _ in range(3):
        if good.mean()<.68:
            raise ValueError("Check survey support over Nürburgring T4")
        fit = np.linalg.lstsq(mat[good],h[good],rcond=None)[0]
        error = np.abs(h-mat@fit)
        good &= error<.28
    if not (.007<fit[0]<.014 and -.06<fit[1]<-.04 and 12.9<fit[2]<13.4):
        raise ValueError("T4 slope or height differs from DOM1 survey")
    return fit,dict(samples=int(good.sum()),plane=fit.round(6).tolist(),
                    p90ResidualM=round(float(np.percentile(error[good],90)),3))


def _straight(g,bank):
    (along,across,top),result = _plane(g.site)
    def pt(x,z,dh=0.):
        return x,z,float(top+along*x+across*z+dh)
    # The roof returns run slightly beyond the seating ends. The lower
    # rows remain open. No extension into the huts or promenade behind.
    f,b = 6.35,31.55
    outline = [(-.35,f),(184.55,f),(184.55,b),(-.35,b)]
    upper = [pt(*p) for p in outline]
    lower = [pt(*p,-.21) for p in outline]
    g.quad(*upper[::-1],"#d4d7d4")
    g.quad(*lower,"#939b9e")
    for i in range(4):
        g.quad(upper[i-1],upper[i],lower[i],lower[i-1],SILVER)
    for z in np.linspace(f,b,6):
        g.beam(pt(-.35,z,-.29),pt(184.55,z,-.29),.20,STEEL,depth=.24)
    g.beam(pt(-.35,f,-.14),pt(184.55,f,-.14),.32,FASCIA,depth=.45,caps=True)
    # Nineteen ribs terminate in a higher mast every ten metres. Sample
    # the mast peaks independently to retain the rising rear skyline.
    posts = []
    masts = []
    for x in range(2,183,10):
        z = b-.21
        sample = _samples(g.site,np.arange(x-1.6,x+1.6,.5)[None,:],
                          np.arange(30.2,32.8,.5)[:,None],T4[0],_basis(T4))
        high = sample[np.isfinite(sample)&(sample>pt(x,z,3.)[2])&(sample<pt(x,z,8.)[2])]
        if len(high)<2:
            raise ValueError("Check Nürburgring T4 rear mast survey")
        tip = (x,z,float(np.percentile(high,85)))
        masts.append(round(tip[2],2))
        posts.append(g.xy(x,z))
        g.beam((x,z,g.floor(x,z,.42,.42)),tip,.38,STEEL,depth=.44,caps=True)
        g.beam(pt(x,z,-1.47),pt(x,z-3.98,-.31),.19,STEEL,depth=.25)
        g.beam(pt(x,f,-.28),pt(x,b,-.28),.25,STEEL,depth=.35)
        g.beam(pt(x,f,.05),pt(x,b,.05),.19,SILVER,depth=.16)
        g.beam(pt(x,f+.19,.14),tip,.17,STEEL,depth=.20,caps=True)
        for t in (.26,.56,.81):
            v = f+.19+t*(z-f-.19)
            u = (1-t)*pt(x,f+.19,.14)[2]+t*tip[2]
            g.beam(pt(x,v,.09),(x,v,u),.085,STEEL)
    # The roof plane and the rear profile are both linear on each span.
    # Compare each row to the lowest brace level at the same station.
    clearance = min(pt(u,b,-1.64)[2]-y for u,y in bank)
    result.update(rangeM=[-.35,184.55],depthM=round(b-f,2),mastLevelsM=masts)
    return result,posts,clearance


def _polar(angle,radius):
    a = np.radians(angle)
    return ARC[0]-radius*np.cos(a),ARC[1]-radius*np.sin(a)


def _arc(g,bank,occupied):
    # A circle fit to the outer DOM1 contour gives a radius of 32.08 m.
    # Sample the rising radial section between the inner curb and the lip.
    radii = [12.4,15.,18.,22.,26.,29.,32.1]
    a = np.arange(3.,135.)
    u,v = _polar(a[:,None],np.array([13.3,*radii[1:-1],31.2])[None,:])
    raw = _samples(g.site,u,v,T4A[0],_basis(T4A))
    if np.min(np.isfinite(raw).sum(axis=0))<110:
        raise ValueError("Check Nürburgring first-corner roof coverage")
    levels = np.nanmedian(raw,axis=0)
    if (not 7.9<levels[0]<8.9 or not 10.7<levels[-1]<11.6 or
            np.any(np.diff(levels)<-.12)):
        raise ValueError("Check Nürburgring radial canopy section")
    def pt(angle,radius,dh=0.):
        return (*_polar(angle,radius),float(np.interp(radius,radii,levels)+dh))
    # Six ventilated bays. The open fan at the exit is left uncovered.
    spokes = np.linspace(MST[0],MST[-1],37)
    for i,(a,b) in enumerate(zip(spokes,spokes[1:])):
        for j,(inner,outer) in enumerate(zip(radii,radii[1:])):
            rim = (pt(a,inner),pt(b,inner),pt(b,outer),pt(a,outer))
            g.quad(*rim,"#e4e4dc" if i%6<3 else "#dedfd9")
            if i%6==3:
                g.beam(pt(a,inner,-.14),pt(a,outer,-.14),.16,STEEL,depth=.25)
            if j in (0,3,5):
                g.beam(pt(a,inner,-.11),pt(b,inner,-.11),.14,SILVER,depth=.21)
        g.beam(pt(a,radii[-1],-.15),pt(b,radii[-1],-.15),.19,STEEL,depth=.36)
    posts = []
    masts = []
    for angle in MST:
        # Keep each support behind the actual tessellated tier, not just
        # behind an ideal circle. Only the upper bracket crosses the rows.
        for radius in np.arange(11.25,3.,-.25):
            base = _polar(angle,radius)
            post = g.xy(*base)
            if occupied.distance(shp.Point(post))>.65:
                break
        else:
            raise ValueError("No unobstructed support location at T4a")
        posts.append(post)
        u,v = _polar(angle+np.arange(-4.2,4.3,.5)[:,None],np.arange(11.,16.1,.5)[None,:])
        samples = _samples(g.site,u,v,T4A[0],_basis(T4A))
        # Ignore the high beacon beyond the final mast.
        high = samples[np.isfinite(samples)&(samples>11.45)&(samples<14.)]
        if len(high)<2:
            raise ValueError("No survey support for corner mast")
        tip = (*_polar(angle,13.4),float(np.percentile(high,67)))
        masts.append(round(tip[2],2))
        shoulder = (*base,float(levels[0]-.61))
        g.beam((*base,g.floor(*base,.41,.41)),shoulder,.35,STEEL,depth=.4)
        g.beam(shoulder,tip,.31,STEEL,depth=.36,caps=True)
        g.beam(shoulder,pt(angle,15,-.17),.25,STEEL)
        for x,y in zip(radii,radii[1:]):
            g.beam(pt(angle,x,-.15),pt(angle,y,-.15),.26,STEEL,depth=.34)
        for spread in (-2.4,2.4):
            t = np.clip(angle+spread,MST[0],MST[-1])
            # Terminate on the reinforced middle ring. A straight line
            # towards the lip would pierce the progressively flatter skin.
            joint = pt(t,22,.135)
            g.beam(tip,joint,.084,STEEL)
            g.beam(pt(t,22,-.11),joint,.18,SILVER,caps=True)
    result = dict(centreM=ARC.tolist(),radiiM=radii,levelsM=levels.astype(float).round(3).tolist(),
        mastLevelsM=masts,angleDeg=MST[[0,-1]].round(2).tolist(),samples=int(np.isfinite(raw).sum()))
    return result,posts,float(levels.min()-.9-bank)


def _road_clearance(site,batches,offsets):
    # A single convex hull over detached grandstands would also span
    # the tarmac between them. Test every separate structure instead.
    points = np.vstack([np.asarray(b.verts[start:])[:,:2]
                        for b,start in zip(batches.values(),offsets) if len(b.verts)>start])
    plan = shp.MultiPoint(points).convex_hull
    clear = float(plan.distance(site.track)-site.width/2)
    if clear<5:
        raise ValueError("Check Nürburgring roof edge against the race surface")
    return round(clear,3)


def _corners(site,stands,batches):
    if not _registered(site):
        return []
    parts = []
    for pair,name in ((T4,"T4"),(T4A,"T4a")):
        edge = lambda stand,k: np.array([(s[k]["x"],s[k]["z"]) for s in stand["slices"]])
        matches = [s for s in stands if _match(edge(s,"f"),pair)]
        if len(matches)>1:
            raise ValueError("Duplicate Nürburgring corner stand")
        if not matches or matches[0]["roof"]:
            continue
        s = matches[0]
        occupied = shp.Polygon(np.vstack((edge(s,"f"),edge(s,"b")[::-1])))
        stations = (edge(s,"b")-pair[0])@_basis(pair)[0]
        bank = [p["b"]["y"] for p in s["slices"]]
        offsets = [len(b.verts) for b in batches.values()]
        g = _local_detail(site,pair,batches)
        record,posts,clearance = (_straight(g,zip(stations,bank)) if name=="T4"
                                  else _arc(g,max(bank),occupied))
        supports = shp.MultiPoint(posts)
        paths = [shp.LineString(f["points"]) for f in site.context["features"]
                 if f["kind"] in ("service","pit") and len(f["points"])>1]
        gap = supports.distance(occupied)-.31
        access = min(supports.distance(line) for line in paths)-.31
        if gap<.26 or access<3.6 or clearance<1.98:
            raise ValueError(f"{name} support conflict: bank {gap}, road {access}, height {clearance}")
        record.update(name=name,stand=s["id"],posts=len(posts),rowRiseM=s["profile"][2],
                      roadClearanceM=_road_clearance(site,batches,offsets),
                      clearanceM=round(clearance,3),seatGapM=round(gap,3),serviceGapM=round(access,3))
        parts.append(record)
        s["roof"] = True
    return parts


def build(site,layer,stats,stands):
    if site.id not in (70,94) or "nuerburgring" in stats:
        return []
    matches = [s for s in stands if _main(site,[(p["f"]["x"],p["f"]["z"]) for p in s["slices"]])]
    if not matches:
        return []
    if len(matches)!=1:
        raise ValueError("Duplicate Nürburgring grandstand")
    stand = matches[0]
    if stand["roof"]:
        return []
    from blender_mesh import Batch
    from landmarks.geometry import Detail
    batches = dict(metal=Batch("ring-stand-steel",roughness=.45,metalness=.46),
                   painted=Batch("ring-stand-skin",roughness=.61,metalness=.16))
    lon,lat = site.geographic(A)
    g = Detail(site,dict(name="Nürburgring",lon=lon,lat=lat,widthM=459,depthM=22,
                         heightM=16,headingDeg=math.degrees(math.atan2(U[0],-U[1])),
                         crossing=True),batches)
    g.base = 0.
    back = [s["b"] for s in stand["slices"]]
    rear = (np.array([[v["x"],v["z"]] for v in back])-A)@FRAME.T
    rear = np.column_stack((rear,[v["y"] for v in back]))
    rear = rear[np.argsort(rear[:,0])]
    roofs = [_fit(site,False),_fit(site,True)]
    for i,(l,r) in enumerate(((6.4,SEAM),(SEAM,459.))):
        floor = _section(g,roofs[i],l,r,rear,i==1)
        occupied = rear[(rear[:,0]>=l-6.1)&(rear[:,0]<=r+6.1)]
        clear = floor-float(occupied[:,2].max())
        if clear<1.97:
            raise ValueError("Recheck Nürburgring roof clearance over the final row")
        roofs[i]["clearanceM"] = round(clear,3)
    units = _equipment(g,roofs[0]["levelM"])
    clear = _road_clearance(site,batches,[0]*len(batches))
    corners = _corners(site,stands,batches)
    groups = list(batches.values())
    stand["roof"] = True
    stats["nuerburgring"] = dict(stand=stand["id"],source=CREDIT,sources=SOURCES,license=LICENSE,
        surface="LVermGeo Rheinland-Pfalz DOM1 and DGM1, 2025, 1 m",
        datumM=site.site["heightBase"],roofs=roofs,equipment=units,corners=corners,
        roadClearanceM=min([clear]+[p["roadClearanceM"] for p in corners]),
        rowRiseM=stand["profile"][2],triangles=sum(len(b.tris)//3 for b in groups),
        limitations="Estimated riser, steel sections, post spacing, gutters, rooftop casings and finishes. "
                    "Main eaves stop at the adjacent buildings. Corner supports follow the existing rows.")
    return [batch.finish(site,layer) for batch in groups]
