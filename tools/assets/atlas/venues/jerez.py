"""RF-3D-02/03/04 RNF-02/03/05/07 §7.2. Jerez pits and control tower.

Station zero is the Overture corner nearest the cantilever. Positive X runs
back towards pit entry, Z towards the paddock. See JEREZ.md for provenance.
"""
import math
import numpy as np
import shapely as shp

CREDIT = ("Derivado de LiDAR-PNOA 2020 CC BY 4.0 scne.es, © Instituto Geográfico "
          "Nacional y Junta de Andalucía (REDIAM). Overture Maps Foundation and "
          "contributors, © OpenStreetMap contributors. Circuito de Jerez-Ángel Nieto.")
LICENSE = "CC BY 4.0 (PNOA), ODbL 1.0 (mapped geometry)"
SOURCES = [
    "https://circuitodejerez.com/circuito/",
    "https://circuitoangelnieto.com/circuito/",
    "https://pnoa.ign.es/pnoa-lidar/segunda-cobertura",
    "https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf",
    "https://docs.overturemaps.org/guides/buildings/",
    "https://www.openstreetmap.org/way/2497138",
    "https://www.openstreetmap.org/way/1318772811",
    "https://www.openstreetmap.org/way/80864055",
]

A = np.array([96.1,-216.66])
U = np.array([213.52,63.])-A
LENGTH = float(np.linalg.norm(U))
U /= LENGTH
FRAME = np.array([U,[-U[1],U[0]]])
AREA = 6866.8551
WHITE,PEARL,ALLOY = "#e7e7e2","#c9d0d1","#88979d"
STEEL,INK,BLUE = "#465259","#222c32","#145491"
GLASS = ("#446880","#597d90","#507488","#395e75")


CORES = ((4.77,9.38,25.61),(150.63,9.92,25.12),(307,7.38,25.33))
TOWER = [(-37.68,-2.24),(-24.81,-.33),(-8.45,3.8),(-8.45,17.79),
             (-10.6,18.58),(-26.51,15.46),(-40.56,7.73)]


def filter_trees(site,trees):
    """Laser heights over the tower and OVNI support can read as canopy."""
    if site.id!=31 or not site.lidar.present or site.lidar.historic:
        return trees
    occupied = shp.union_all([shp.Polygon(TOWER),shp.box(-8.45,-1,0,11),
        shp.box(0,0,LENGTH,16.3),*(shp.box(x-w/2,15,x+w/2,d) for x,w,d in CORES)])
    def keep(t):
        if t[7]!="grove":
            return True
        x,z = (np.asarray(t[:2])-A)@FRAME.T
        return not (-50<x<330 and -10<z<35 and occupied.distance(shp.Point(x,z))<t[4]*.65)
    return [t for t in trees if keep(t)]


def _world(xz):
    return A+np.asarray(xz)@FRAME


def _roof(site,a,b,c,d):
    box = shp.Polygon(_world([(a,c),(b,c),(b,d),(a,d)]))
    samples = site.lidar.heights_in(box)
    if samples is None or len(samples)<8:
        raise ValueError("Check Jerez PNOA roof coverage")
    ground = np.median(site.height(_world([(x,(c+d)/2) for x in np.linspace(a,b,13)])))
    return round(float(ground+np.median(samples)),2)


def prepare(site):
    if (site.id!=31 or hasattr(site,"jerez") or not site.lidar.present or site.lidar.historic):
        return
    if (site.lon,site.lat,site.site["heightBase"])!=(-6.03417,36.70833,38):
        raise ValueError("Check Jerez coordinate system")
    # Overture unites the saucer, its bridge, the race office and the entire
    # pit block. Suppress only that exact composite, never nearby buildings.
    matching = [f for f,p in site.parts(("building",)) if f["source"]=="Overture"
                and abs(p.area-AREA)<.5 and p.centroid.distance(shp.Point(138.12,-105.29))<.2
                and all(p.boundary.distance(shp.Point(pt))<.05 for pt in _world([(0,0),(LENGTH,0)]))]
    if len(matching)!=1:
        raise ValueError("Review updated Jerez pit footprint")
    strips = [_roof(site,a,b,2,6) for a,b in ((4,60),(90,147),(161,210),(242,302))]
    roof = round(float(np.median(strips)),2)
    office = _roof(site,-35,-20,1,9)
    crown = _roof(site,-16,-9,8,15)
    huts = [_roof(site,a,b,7,13) for a,b in ((73,85),(218,229))]
    cores = [_roof(site,a,b,19,23) for a,b in ((4,9),(148,153),(305,310))]
    if not (9.3<min(strips)<=max(strips)<10.3 and 18.7<office<20 and 22<crown<25
            and 12<min(huts)<=max(huts)<13.6 and 13<min(cores)<=max(cores)<15):
        raise ValueError("Review updated Jerez PNOA roof levels")
    site.context = dict(site.context,features=[f for f in site.context["features"] if f is not matching[0]])
    site.jerez = dict(terrace=roof,samples=strips,office=office,crown=crown,huts=huts,stairs=cores)


def _plates(site):
    """One original number atlas with wide gutters for trilinear filtering."""
    from atlasgeo import cv
    img = np.full((512,512,3),(121,62,12),dtype="u1")
    for i in range(43):
        x,y = i%8*64,i//8*80
        cv.putText(img,f"{i+1:02}",(x+6,y+54),cv.FONT_HERSHEY_DUPLEX,1.27,
                   (242,242,242),2,cv.LINE_AA)
    if not cv.imwrite(str(site.path/"jerez-bays.png"),img):
        raise OSError("Jerez number atlas")


def _bays(g):
    low = min(g.grade(x,z) for x in range(0,304,6) for z in (1,15))-.55
    # Twelve metres between the door planes. The clear width excludes the
    # jambs. Keep real depth in the open garages, also seen from the pits.
    pitch = 6.56
    start = (LENGTH-43*pitch)/2
    lintel = g.h-5.65
    for side in (-1,1):
        x = LENGTH/2+side*(LENGTH-start)/2
        g.box(x,8.1,start,15.92,low,lintel+.05,PEARL,"mineral")
        for j in range(4):
            u = x-4.1+j*2.7
            g.face((u,.11),(u+1.93,.11),.88,2.95,GLASS[j],"glass")
    g.box(LENGTH/2,8.09,LENGTH,16.2,lintel,lintel+.56,WHITE)
    g.box(LENGTH/2,.01,LENGTH,.24,lintel+.26,lintel+.47,BLUE)
    g.box(LENGTH/2,7.77,LENGTH-2*start,12.58,low,low+.09,STEEL,"mineral")
    for i in range(44):
        x = start+i*pitch
        g.box(x,7.77,.56,12.7,low,lintel+.02,ALLOY,"mineral")
        g.box(x,.45,.61,.35,low,lintel+.01,WHITE)
        if i==43:
            break
        x += pitch/2
        a,b = x-3,x+3
        grade = g.grade(x,1.77)
        uv = ((0,1),(0,0),(1,0),(1,1))
        g.face((b,13.77),(a,13.77),low,lintel,WHITE,"shutters",uv)
        opened = i%9 not in (0,5,8)
        bottom = grade+3.26 if opened else low
        g.face((a,1.77),(b,1.77),bottom,lintel,PEARL,"shutters",uv)
        if opened:
            g.face((a,13.71),(b,13.71),low,lintel,INK)
            g.box(x,7.78,5.99,11.98,low+.11,grade+.045,"#767b7b","mineral")
            g.box(x,11.9,5.37,1.5,grade,grade+2.6,STEEL)
            g.box(x,11.1,5.4,.15,grade+2.15,grade+2.31,BLUE)
            for z in (3.3,8.7):
                g.box(x,z,3.8,.18,lintel-.22,lintel-.12,"#f1f1db")
        # From the fast lane increasing X is screen left.
        u,v = (i%8)*64,(i//8)*80
        tile = [((u+r)/512,(v+t)/512) for r,t in ((61,74),(61,6),(3,6),(3,74))]
        g.face((x-.46,-.13),(x+.46,-.13),lintel+.02,lintel+.58,WHITE,"plates",tile)
        g.beam((a,.44,lintel-.1),(a,.44,grade),.115,STEEL)
        g.beam((b,.44,lintel-.1),(b,.44,grade),.115,STEEL)


def _upper(g):
    h = g.h
    g.box(LENGTH/2,8.9,LENGTH,13.9,h-5.12,h-.41,PEARL)
    g.box(LENGTH/2,8.1,LENGTH,16.23,h-.53,h,WHITE)
    g.box(LENGTH/2,8.1,LENGTH-.42,15.85,h-.04,h+.02,"#acaeab","mineral")
    g.rail((.1,.16),(LENGTH-.1,.16),h,2.94)
    g.rail((.1,16),(LENGTH-.1,16),h,3.5)
    # Continuous glazing in the media wing, twelve private balcony divisions
    # on the other half. Recessed windows, spandrels, rails and soffits.
    for i in range(25):
        a,b = 1.65+12*i,13.65+12*i
        g.panes((a,1.91),(b-.14,1.91),h-4.98,h-.69,1.49,GLASS[i%4],PEARL,.75)
        g.panes((b-.14,15.89),(a,15.89),h-4,h-1.42,2.4,GLASS[(i+2)%4],ALLOY)
        g.box(a-.07,1.04,.24,1.91,h-5.14,h-.5,WHITE)
        if i<12:
            g.rail((a,.18),(b-.16,.18),h-5.1,2.4,1.18,ALLOY)
            g.box(a,.98,.14,1.85,h-5.1,h-3.72,PEARL)
        else:
            g.box((a+b)/2,.23,11.91,.24,h-5.12,h-4.23,WHITE)
    g.box(LENGTH/2,.01,LENGTH,.15,h-.73,h-.51,STEEL)
    # PNOA returns resolve two service sheds and three raised rear cores.
    for x,top in zip((78.7,223.2),g.site.jerez["huts"]):
        g.box(x,10.36,14.18,8.41,h,top-.14,ALLOY)
        g.box(x,10.36,14.61,8.86,top-.18,top,WHITE)
        for k in range(8):
            g.face((x-6.64,6.12),(x+6.64,6.12),h+.49+k*.25,h+.6+k*.25,STEEL)
    g.box(309.4,11.49,12.2,17.04,g.floor(309,11,12,17),h-.05,PEARL)
    for (x,w,d),top in zip(CORES,g.site.jerez["stairs"]):
        g.box(x,(d+15)/2,w,d-15,g.floor(x,20,w,10),h+.04,PEARL)
        g.box(x,21,4.78,5.63,h,top-.21,WHITE)
        g.box(x,21,5.25,6.1,top-.24,top,PEARL)
        g.panes((x+w*.37,d+.04),(x-w*.37,d+.04),1,h-.53,1.45,GLASS[2],WHITE,.51)
        g.face((x-.87,18.16),(x+.87,18.16),h+.05,h+2.55,STEEL)


def _tower(g):
    from landmarks.geometry import edges
    # Cut back to station -8.45. This protects both the stem and the upper
    # cantilever built by landmarks.bridges, whose rear cap reaches Z=10.74.
    shell = TOWER
    top = g.site.jerez["office"]
    crown = g.site.jerez["crown"]
    base = g.floor(-24,8,31,16)
    g.block(shell,base,3.62,PEARL,"mineral")
    for i in range(4):
        y = 3.62+(top-3.62)*i/4
        high = y+(top-3.62)/4
        for a,b in edges(shell):
            g.panes(a,b,y,high-.78,1.52,GLASS[i],PEARL,.71)
        lip = [(x+(x+24)*.022,z+(z-8)*.04) for x,z in shell]
        g.block(lip,high-.8,high,WHITE if i!=1 else BLUE)
    cab = [(-16.5,5.64),(-8.64,7.66),(-8.64,16.76),(-18.9,14.55)]
    for a,b in edges(cab):
        g.panes(a,b,top,crown-.59,1.27,GLASS[3],WHITE,.66)
    g.block(cab,crown-.62,crown,WHITE)
    g.rail((-37.31,-1.96),(-24.81,.03),top)
    g.rail((-24.81,.03),(-8.72,4.11),top)


def build(site,layer,stats,stands):
    if site.id!=31 or "jerez" in stats or not hasattr(site,"jerez"):
        return []
    from blender_mesh import Batch
    from landmarks.geometry import Detail
    _plates(site)
    batches = dict(metal=Batch("jerez-steel",roughness=.45,metalness=.48),
        painted=Batch("jerez-enamel",roughness=.52,metalness=.18),
        mineral=Batch("jerez-concrete",roughness=.84),
        glass=Batch("jerez-glass",roughness=.25,metalness=.33),
        shutters=Batch("jerez-shutters",image="garage.png",roughness=.6,metalness=.18),
        plates=Batch("jerez-plates",image="jerez-bays.png",roughness=.56,metalness=.13))
    lon,lat = site.geographic(A)
    g = Detail(site,dict(name="Jerez",lon=lon,lat=lat,widthM=LENGTH,depthM=16.2,
        heightM=site.jerez["terrace"],headingDeg=math.degrees(math.atan2(U[0],-U[1])),
        crossing=True),batches)
    g.base = 0.  # Roof stations already reference the scene datum.
    _bays(g)
    _upper(g)
    _tower(g)
    points = np.vstack([np.asarray(b.verts)[:,:2] for b in batches.values()])
    local = (points-A)@FRAME.T
    gap = float(np.min(np.maximum(local[:,0],-local[:,0]-7.65)))
    plan = shp.MultiPoint(points).convex_hull
    pit = plan.distance(site.pit.route)
    track = plan.distance(site.track)
    if gap<-.3 or pit<site.pit.half+1.6 or track<19:
        raise ValueError(f"Jerez clearances pit {pit}, track {track}, bridge {gap}")
    stats["buildings"] += 1
    stats["garages"] += 1
    stats["jerez"] = dict(source=CREDIT,license=LICENSE,sources=SOURCES,
        replacedFootprintM2=round(AREA,2),lengthM=round(LENGTH,2),garages=43,
        bayWidthM=6,bayDepthM=12,vipRooms=12,control="north",roofLevelsM=site.jerez,
        clearance=dict(pitAxisM=round(pit,3),trackAxisM=round(track,3)),
        triangles=sum(len(b.tris)//3 for b in batches.values()),
        limitations="Estimated garage arrangement, openings, materials, glass, rails and floor levels.")
    return [batch.finish(site,layer) for batch in batches.values()]
