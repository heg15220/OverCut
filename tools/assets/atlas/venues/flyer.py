"""RF-3D-03 §7.2. Singapore Flyer, registered on the mapped rim sections."""
from atlasgeo import np, shp, math

SOURCES = [
    "OpenMapTiles / OpenStreetMap contributors, six Singapore Flyer rim polygons",
    "https://www.singaporeflyer.com/en/fun-facts",
    "https://www.arup.com/globalassets/downloads/arup-journal/the-arup-journal-2008-issue-2.pdf#page=13",
    "https://www.worldconstructionnetwork.com/contractors/data//pressreleases/press19/",
]
WHITE = "#e3e6e5"
STEEL = "#b5bdc2"
SHADOW = "#738594"
COUNT = 28


def prepare(site):
    if site.id != 155 or hasattr(site,"flyer"):
        return
    anchor = shp.Point(site.local((103.86312571,1.2894104)))
    records = [(f,p) for f,p in site.parts(("building",))
               if f["source"]=="OpenMapTiles" and f.get("height") in (117,128,135,141)
               and 36<p.area<43 and p.centroid.distance(anchor)<78]
    ends = sorted([np.asarray(p.centroid.coords)[0] for f,p in records
                   if f.get("height")==117], key=lambda v:v[0])
    if len(records)!=6 or len(ends)!=2 or not 141<np.linalg.norm(ends[1]-ends[0])<143:
        raise ValueError("Check mapped Singapore Flyer rim against the new survey")
    center = np.mean(ends,axis=0)
    axis = ends[1]-ends[0]
    heading = math.degrees(math.atan2(axis[0],-axis[1]))
    lon,lat = site.geographic(center)
    site.flyer = dict(name="Singapore Flyer", kind="wheel", lon=float(lon), lat=float(lat),
                      widthM=150,depthM=30,heightM=165,headingDeg=heading)
    # Leave the separate podium and surrounding retail complex intact.
    for f,_ in records:
        f["kind"]="flyer-segment"


def capsule(g,x,h):
    from landmarks.wheel import axle
    # The long axis is parallel to the hub. Each capsule stays level.
    ring = [(x+2*math.cos(math.tau*i/12),h+2*math.sin(math.tau*i/12)) for i in range(12)]
    for i,(u,y) in enumerate(ring):
        v,t = ring[i-1]
        glass = ("#264758","#395d72","#588298","#7ea1ae")[min(3,max(0,int(y+t-2*h+1)))]
        opaque = i in (0,3,4,7,9,10)
        g.quad((v,-3.45,t),(u,-3.45,y),(u,3.45,y),(v,3.45,t),
               WHITE if opaque else glass,"painted" if opaque else "glass")
        for z in (-3.38,0,3.38):
            g.beam((v,z,t),(u,z,y),.11,STEEL)
        if i in (1,5,7,11):
            g.beam((u,-3.5,y),(u,3.5,y),.09,WHITE)
    for s in (-1,1):
        axle(g,x,s*3.45,h,2,.10,WHITE,12)
        axle(g,x,s*3.505,h,1.6,.035,"#40637a",12)


def wheel(g):
    from landmarks.wheel import axle
    hub = 90
    for s in (-1,1):
        foot = s*(10+hub*math.tan(math.radians(2)))
        g.box(0,foot,8,7,g.floor(0,foot,8,7),8.8,"#a4a8aa","mineral")
        g.beam((0,foot,8),(0,s*10,hub),3.7,WHITE,"painted",3.9,True)
        g.beam((1.85,foot,8),(1.85,s*10,hub),.18,STEEL,"metal",1.3)
        axle(g,0,s*10,hub,4,3.95,WHITE,24)
        axle(g,0,s*12,hub,2.4,.33,SHADOW,20)
        axle(g,0,s*6,hub,3.9,.86,STEEL,24)
    axle(g,0,0,hub,2.9,17,WHITE,24)
    g.box(0,0,27,15,6,12.7,"#adb3b5","mineral")
    g.box(0,0,28,16,12.7,12.91,WHITE)
    for s in (-1,1):
        g.beam((-13,s*7,14),(13,s*7,14),.12)
        for x in range(-13,14,2):
            g.beam((x,s*7,12.9),(x,s*7,14),.085)

    def point(i,r,z):
        a = i*math.tau/COUNT
        return r*math.sin(a),z,hub-r*math.cos(a)

    for i in range(COUNT):
        x,_,h = point(i,73,0)
        capsule(g,x,h)
        for s in (-1,1):
            z = s*2.7
            g.beam(point(i,70.6,z),point(i,72,z),.58,WHITE)
            for k in (i,i+.5):
                g.beam(point(k,70.6,z),point(k+.5,70.6,z),.56,WHITE)
                g.beam(point(k,67,0),point(k+.5,70.6,z),.26,STEEL)
                g.beam(point(k,70.6,z),point(k+.5,67,0),.26,STEEL)
                g.beam(point(k,67,0),point(k,3.65,s*6),.089,STEEL)
        for k in (i,i+.5):
            g.beam(point(k,67,0),point(k+.5,67,0),.48,WHITE)
            g.beam(point(k,70.6,-2.7),point(k,70.6,2.7),.29,STEEL)


def skypark(site,layer,stats):
    """Fit the continuous rooftop to the three retained district buildings."""
    from context import district
    from blender_mesh import Batch
    rows = [r for r in district.read(site) if r["height"]==193 and
            district.footprint(r).distance(shp.Point(380,830))<320]
    fitted = sorted([(p.centroid.y,p,top) for _,p,_,top in district.fit(site,rows)])
    if len(fitted)!=3:
        raise ValueError("Check Marina Bay Sands supports against the new skyline")
    centers = np.array([p.centroid.coords[0] for _,p,_ in fitted])
    levels = [top for _,_,top in fitted]
    deck = max(levels)+6
    d = np.r_[0,np.cumsum(np.linalg.norm(np.diff(centers,axis=0),axis=1))]
    a,b,c = np.polyfit(d,centers,2)
    m = Batch("skypark",roughness=.49,metalness=.13)
    for (x,z),top in zip(centers,levels):
        m.beam((x,z,top-.12),(x,z,deck-3),16,SHADOW,17)
    # Deck follows the surveyed arc. Interpolate the treads by arc length.
    knots = np.linspace(-105,270,500)
    arc = np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.outer(knots**2,a)+np.outer(knots,b),axis=0),axis=1))]
    north = np.interp(0,knots,arc)-94.
    last = None
    for i in range(69):
        t = np.interp(north+5*i,arc,knots)
        p = a*t*t+b*t+c
        axis = 2*a*t+b
        side = np.array([-axis[1],axis[0]])/np.linalg.norm(axis)
        w = 19*math.sqrt(1-max(0,(6-i)/6.1,(i-63)/5.1)**2)
        def q(r,h):
            return (*(p+r*w*side),deck+h)
        section=[q(-.71,-5.7),q(-1,-2),q(-1,0),q(1,0),q(1,-2),q(.71,-5.7)]
        if i in (0,68):
            m.add(section[::1 if i else -1],[k for j in range(1,5) for k in (0,j,j+1)],WHITE)
        if last:
            for k,tint in enumerate((STEEL,WHITE,"#beaa8c",WHITE,STEEL,SHADOW)):
                j=(k+1)%6
                m.quad(last[k],last[j],section[j],section[k],tint)
            for s in (-1,1):
                m.beam(rails[s],q(s,1.35),.27,"#678e9d",2.4)
                m.beam(edges[s],q(s,-1.7),.38,WHITE,.43)
            if 25<=i<=54:
                m.quad(pool[0],pool[1],q(.92,.08),q(.39,.08),"#4cb6c5")
        rails={s:q(s,1.35) for s in (-1,1)}
        edges={s:q(s,-1.7) for s in (-1,1)}
        pool=q(.39,.08),q(.92,.08)
        last=section
    clearance=shp.MultiPoint(np.asarray(m.verts)[:,:2]).convex_hull.distance(site.reserved.union(site.pit.drive))
    if clearance<1:
        raise ValueError("SkyPark overlaps driving envelope")
    obj=m.finish(site,layer)
    stats["skypark"]=dict(lengthM=340,widthM=38,towers=3,clearanceM=round(clearance,2),
                          deckM=deck,triangles=obj["triangles"],
                          sources=["Atlas district tower footprints",
                                   "https://www.arup.com/en-us/projects/marina-bay-sands-integrated-resort/",
                                   "https://www.arup.com/globalassets/downloads/arup-journal/the-arup-journal-2012-issue-1.pdf#page=10"],
                          limitations="Roof curve, transfer structure, deck finishes and pool positions approximated.")
    return obj


def build(site,layer,stats):
    if site.id!=155 or "flyer" in stats:
        return []
    from blender_mesh import Batch
    from landmarks.geometry import Detail
    m = {key:Batch("flyer-"+key,roughness=r,metalness=a) for key,r,a in (
        ("mineral",.88,0),("painted",.5,.18),("metal",.44,.45),("glass",.25,.33))}
    g = Detail(site,site.flyer,m)
    wheel(g)
    hull = shp.MultiPoint(np.asarray([p for b in m.values() for p in b.verts])[:,:2]).convex_hull
    clearance = hull.distance(site.reserved.union(site.pit.drive))
    if clearance<1:
        raise ValueError("Singapore Flyer intersects driving envelope")
    objects = [b.finish(site,layer) for b in m.values() if b.verts]
    stats["flyer"] = dict(**site.flyer,sources=SOURCES,baseM=g.base,clearanceM=round(clearance,2),
                          capsules=COUNT,triangles=sum(o["triangles"] for o in objects),
                          limitations="Static reconstruction. Section sizes, glazing, cable layout and boarding platform estimated.")
    return [*objects,skypark(site,layer,stats)]
