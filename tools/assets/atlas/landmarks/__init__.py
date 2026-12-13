"""RF-3D-02/03 RNF-02/03 §7.2. Surveyed motorsport landmarks in Blender.

footprints(site) and crossings(site) are local east/south polygons. The former
selects building replacements, the latter locates spans above a race surface.
"""
from pathlib import Path
from atlasgeo import np, shp, load
from .geometry import Detail, batches, frame, plan, rectangle, ellipse
from .buildings import pagoda, wing, control, raceoffice, showroom
from .bridges import arch, bridge, skyway, saucer
from .wheel import wheel
from .tower import tower
from .shells import stadium, sphere, arena
from .sculpture import bull, fountain, lighthouse
from .coaster import coaster
from .spans import overpass, overpass_art, mugelloSpan, rooftop
from .pitblock import pitblock
from .offices import (baden, ravenol, sachs, rheinland, mosport, islandControl,
                      fujiControl, daytona, customs, lodge, signalTower, podium, hospitality)
from .displays import led_texture, pylon, starter, video
from .speedway import pressbox, trilon, screen, flagbox, victory
from .suites import club, residence

CATALOG = load(Path(__file__).with_name("catalog.json"))
BUILDERS = {builder.__name__:builder for builder in
            (pagoda,wing,control,raceoffice,showroom,arch,bridge,skyway,
             saucer,wheel,tower,pylon,starter,video,stadium,sphere,arena,
             bull,fountain,lighthouse,coaster,pitblock,baden,ravenol,sachs,
             rheinland,mosport,islandControl,fujiControl,daytona,customs,lodge,
             signalTower,podium,hospitality,pressbox,trilon,screen,flagbox,victory,
             overpass,mugelloSpan,rooftop,club,residence)}


def records(site):
    return CATALOG.get(str(site.id),())


def crossings(site):
    return [plan(site,r) for r in records(site) if r.get("crossing")]


def footprints(site):
    result=[]
    for r in records(site):
        kind=r["kind"]
        if kind in ("pylon","starter","video","bull","fountain","trilon","flagbox"):
            continue
        if kind=="tower":
            result.append(plan(site,r))
            # The fixed stage is included in the observation tower model.
            result.append(shp.Polygon([(253.9,-203.2),(270.2,-218.7),
                                      (287.5,-225.9),(290.7,-210.7),(267.5,-194.5)]))
        elif kind in ("saucer","arena","sphere","lighthouse","podium"):
            result.append(plan(site,r,ellipse(r["widthM"],r["depthM"],32)))
        elif kind=="wheel":
            # Use only the actual loading pad and supports, not the airborne rim.
            result.append(shp.MultiPoint([site.local(p) for p in r["legs"]]).convex_hull.buffer(1.38))
        elif kind=="skyway":
            result.append(plan(site,r,rectangle(0,0,r["widthM"]-4,r["depthM"])))
        else:
            result.append(plan(site,r))
    return result


def covered(site,front,direct,w,pitch):
    """Suppress a generic flat cover when a measured truss replaces it."""
    for r in records(site):
        if not r.get("standRoof"):
            continue
        center,axis,side=frame(site,r)
        samples=front+direct*(w*pitch*.5)[:,None]-center
        overlap=(np.abs(samples@axis)<r["widthM"]/2+1.25)&(np.abs(samples@side)<r["depthM"]/2+1.25)
        if np.mean(overlap)>.45:
            return True
    return False


def seat_tint(site,front,direct,w,pitch):
    """Seating patterns observed in the aerial views and venue photographs."""
    if site.id in (85,149):
        r=next((x for x in records(site) if x.get("design")=="pocono"),None)
        if r is not None:
            center,axis,side=frame(site,r)
            along=(front-center)@axis
            radial=(front-center)@side
            squares=np.floor((along+2.2)/5.65).astype(int)
            def checks(i,row):
                if 0<radial[i]<119:
                    return ("#dfdfdc","#999b9b")[(squares[i]+row//7)%2]
                return "#c0c4c4"
            return checks
    if site.id==104:
        def kansas(i,row):
            if row<w[i]*.48:
                return ("#63a88d","#5b9f82","#88b19e")[(i//3+row//8)%3]
            return ("#3975a8","#417aaf","#d6d4c7","#e1decf")[(i//2+row//3)%4]
        return kansas
    if site.id==89:
        seat=("#d5d9d6","#b74942","#415d88","#a34842","#cdc9c0","#364976")
        return lambda i,row:seat[(i*53+row*27+i*row*31+row//3)%len(seat)]
    if site.id==58:
        seat=("#e6e5de","#d4d7d2","#d8d9d0","#9e4847","#8e4045")
        return lambda i,row:seat[(i//2+row//15)%len(seat) if row>w[i]*.41 else i%3]
    if site.id==133:
        seat=("#d7b534","#d4b142","#3988ac","#3c87a9","#d7c468")
        return lambda i,row:seat[(i//2+row//18)%len(seat)]
    if site.id==131:
        seat=("#5881ad","#5d86ad","#4376ab","#81a0bc")
        return lambda i,row:seat[(i//3+row//24)%len(seat)]
    if site.id not in (69,147):
        return None
    r=next((x for x in records(site) if x.get("design")=="daytonaPress"),None)
    if r is None:
        return None
    center,axis,side=frame(site,r)
    along=(front-center)@axis
    radial=(front-center)@side
    check=(np.abs(along)<r["widthM"]*.49)&(radial>0)&(radial<130)
    xsteps=np.floor((along+2.32)/5.46).astype(int)
    swatches=("#c3312e","#3074aa","#ecbd36","#dfe2e2","#439475","#4361a2","#bd3c31")
    def tint(i,row):
        if check[i] and row>w[i]*.32:
            return ("#e5e6e3","#3b414a")[(xsteps[i]+row//7)%2]
        return swatches[(i*53+row*27+i*row*31+row//3)%len(swatches)]
    return tint


def seating(site,front,direct,w,pitch,claimed):
    """Stop the last physical row before a surveyed press box.

    Intersect each rearward ray with the box in its own local frame. Both
    the crowd and the seats consume these integer row counts. The nominal
    height includes the suite roof in the LiDAR data, so use its lower
    balcony as a separate upper bound for the bank of seating in front.
    """
    constraints=[]
    for r in records(site):
        if not r.get("aboveStand"):
            continue
        center,axis,side=frame(site,r)
        transform=np.stack((axis,side),axis=1)
        p=(front-center)@transform
        d=direct@transform
        dim=np.array([r["widthM"]/2+.17,r["depthM"]/2+.62])
        divisors=np.where(np.abs(d)<1e-10,1e-10,d)
        a,b=(-dim-p)/divisors,(dim-p)/divisors
        near=np.minimum(a,b).max(axis=1)
        far=np.maximum(a,b).min(axis=1)
        # A tiny detached Overture sector in Texas covers the inside of
        # the club itself. Its entire front edge is within the surveyed
        # building, so there is no seating ray to retain in that sector.
        if np.all((near<=0)&(far>=0)):
            return np.zeros_like(w),claimed
        # Some outlines end at the lower deck. Returns show a stepped
        # upper terrace filling the gap in these measured frontages.
        fill={"kansas":11.2,"loudon":17.4,"homestead":5.5}.get(r["design"])
        in_front=(near>1.1)&(near<=far)&(near<=w*pitch+(fill or 2.5))
        if not np.any(in_front):
            continue
        cap=np.floor(np.maximum(0,near[in_front])/pitch).astype(int)
        w=w.copy()
        limit=81 if fill else w[in_front]
        w[in_front]=np.maximum(1,np.minimum(limit,cap))
        constraints.append((in_front,r))
        # Blend the last few bays on either side of the press box into
        # the shorter centre section. A hard count step would shear the
        # rear rail and make an implausibly steep seat at the transition.
        span=np.hypot(*np.diff(front,axis=0).T)
        for k in range(1,len(w)):
            w[k]=min(w[k],w[k-1]+max(1,int(span[k-1]*1.04)))
        for k in range(len(w)-2,-1,-1):
            w[k]=min(w[k],w[k+1]+max(1,int(span[k]*1.04)))
    if constraints and w.max()>5:
        # All rows in one physical sector must share a single riser.
        # Estimate it at the *front* (track-side) ground elevation, then
        # use the surveyed balcony datum at the back. Taking the top
        # LiDAR return of the entire elevated box as a seat height can
        # hide a complete storey or leave a conspicuous blank wall.
        height=site.ground.upper(front) if hasattr(site,"ground") else site.height(front)
        proposals=[]
        for mask,r in constraints:
            top=Detail(site,r,None).base+r["baseM"]
            clear=1.86 if r["kind"]!="club" else 3.45
            rise=(top-clear-height[mask]-.74)/np.maximum(w[mask]-1,1)
            proposals.append(float(np.quantile(rise,.16)))
        claimed=1.5+float(w.max())*np.clip(min(proposals),.23,.54)
    return w,claimed


def detail(site,r,materials):
    g=Detail(site,r,materials)
    # OSM places the IMS pylon only 0.5 m from the modelled asphalt.
    # Preserve the measured WGS84 control, move the 2.15 m section into
    # the verge as little as necessary to leave a 1.1 m margin.
    shift=0.
    if r["kind"]=="pylon":
        p=shp.Point(g.center)
        closest=site.track.interpolate(site.track.project(p))
        separation=p.distance(closest)
        radius=r["depthM"]*.515
        shift=max(0.,site.width/2+1.12+radius-separation)
        if shift>2.65 or separation<.1:
            raise ValueError(f"{site.id} pylon requires a new survey")
        if shift:
            g.center+=shift*(g.center-np.array(closest.coords[0]))/separation
            g.base=float(site.height(g.center))
    return g,shift


def build(site,layer,stats):
    selected=records(site)
    stats["landmarks"]=len(selected)
    if not selected:
        return []
    materials=batches()
    stats["landmarkSources"]=[]
    for record in selected:
        g,shift=detail(site,record,materials)
        BUILDERS[record["kind"]](g)
        info=dict(record)
        info["datumM"]=round(g.base,3)
        info["setbackM"]=round(shift,3)
        stats["landmarkSources"].append(info)
    if materials["panel"].verts:
        if site.id in (24,75,89,105,107,115):
            overpass_art(site)
        else:
            led_texture(site)
    return [batch.finish(site,layer) for batch in materials.values() if batch.verts]
