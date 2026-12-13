"""SRS §7.2 RF-3D-02/03/04 RNF-02/03/05/07. Registered spectator sites.

Three surveys distinguish narrow metal bleachers, a misclassified public
stand and stepped aggregate banks cut into the hillside. Coordinates use
Atlas east/south metres. See SPECTATOR_SITES.md for measurements, attribution
and the interpretation limits. The ground and the racing line stay immutable.
"""
from atlasgeo import np, math, shp, Polygon, footprint, polygons, cv

SOURCES = {
    26: [
        "IGN BD ORTHO, 192 m window, Licence Ouverte 2.0. "
        "https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS&STYLES=&CRS=EPSG%3A3857&BBOX=501214.7610759233%2C5453159.002478973%2C501480.83482175996%2C5453426.006266403&WIDTH=2048&HEIGHT=2048&FORMAT=image%2Fjpeg",
        "IGN LiDAR HD MNH / MNT, 26 May 2021, 21LHD7NP. "
        "https://geoservices.ign.fr/lidarhd",
        "https://www.petitfute.com/v18863-ledenon-30210/c1171-sports-loisirs/c1251-loisirs-et-sports-mecaniques/512066-circuit-de-ledenon/tous-les-avis.html",
    ],
    139: [
        "USDA NAIP 11 October 2025, ga_m_3408350_sw_17_030_20251011. "
        "https://planetarycomputer.microsoft.com/dataset/naip",
        "https://usgs-lidar-public.s3.us-west-2.amazonaws.com/GA_Statewide_B3_2018/ept.json",
        "https://www.roadatlanta.com/images/2022/MRRA-RV-Camper-Info-Non-Reserved.pdf#page=11",
        "https://www.roadracingworld.com/news/road-atlanta-adds-spectator-seating-in-chicane-pours-concrete-in-turn-seven/",
    ],
    140: [
        "USDA NAIP 21 June 2025, va_m_3907750_se_18_030_20250621. "
        "https://planetarycomputer.microsoft.com/dataset/naip",
        "https://usgs-lidar-public.s3.us-west-2.amazonaws.com/VA-WV-MD_FEMA_Region3_UTM18_2012/ept.json",
        "https://pcapotomac.org/images/2025-rock-the-summit-program.pdf#page=9",
    ],
}

ORIGINS = {26:(4.50583,43.92361),139:(-83.81778,34.14667),140:(-77.9752889,39.234389)}

# Photos give two front and two rear corners, in perimeter order. Rise and
# the first tread's level fit the measured relative heights. The step count
# is estimated where the laser raster cannot resolve individual seat planks.
BLEACHERS = {
    # Label, rows, rise, first tread above grade, aisle fractions, front A, B, back B, A.
    26: (
        ("Triple Gauche",9,.31,1.28,(.21,.775),
         ((-194,214.29),(-198.22,233.13),(-204.78,231.91),(-200.75,212.42))),
    ),
    140: (
        ("F · T9",18,.30,.31,(.5,),
         ((104.99,-718.07),(118.70,-733.71),(106.82,-741.94),(93.01,-726.50))),
        ("G · T5",10,.295,.33,(.5,),
         ((-50.70,-625.45),(-41.26,-640.08),(-47.86,-644.34),(-57.51,-630.02))),
        ("I · north",8,.265,.27,(.5,),
         ((154.35,-611.54),(152.83,-595.90),(159.33,-595.39),(160.75,-611.13))),
        ("I · south",8,.25,.25,(.5,),
         ((138.20,-493.84),(136.68,-479.72),(142.87,-479.01),(144.09,-493.12))),
    ),
}

# Two distinct, tapered embankments outside T10. The access road bends
# between them. The 2001 terracing predates both flight campaigns.
BANKS = (
    ("North",.58,((-116.7,-252.9),(-107,-263.9),(-98.3,-276.7),(-84.2,-294.8),
        (-73.6,-306.7),(-61.7,-314.5),(-49.2,-322.9),(-41.1,-327.9),(-30.4,-333.9),(-21.7,-340.7),
        (-23.9,-349.2),(-37.6,-351.4),(-54.2,-351.7),(-67,-349.2),(-83.3,-342),(-99.8,-333.2),
        (-112.3,-322),(-124.2,-309.2),(-131.4,-297),(-138.3,-283.3))),
    ("South",.44,((-166.4,-266.7),(-158.2,-254.5),(-147.6,-240.8),(-135.1,-228.9),
        (-121.1,-215.4),(-109.5,-200.4),(-102.9,-186.4),(-101.4,-172.6),(-100.1,-157),(-96.4,-142.9),(-91.4,-130.1),
        (-97.3,-127.3),(-103.6,-137),(-112.9,-147.3),(-119.2,-159.8),(-127.9,-174.2),(-138.9,-187.9),
        (-150.4,-202.6),(-159.8,-217.6),(-166.7,-232.9),(-171.1,-248.9),(-172.9,-263.6))),
)


def _outlines(number):
    if number == 139:
        return [Polygon(p) for _,_,p in BANKS]
    return [Polygon(b[-1]) for b in BLEACHERS.get(number,())]


def filter_trees(venue, trees):
    """Suppress inferred trunks and crowns over rows, never measured trees outside them."""
    if venue.id not in SOURCES or not trees:
        return trees
    sites = shp.union_all(_outlines(venue.id))
    pts = shp.points(np.asarray([t[:2] for t in trees]))
    # Field 4 is crown diameter. Leave 40 cm for image sampling, the lean
    # of the live canopy and a guardrail, without clearing the whole hillside.
    margin = np.array([.5*t[4]+.40 if t[7] in ("grove","crown") else 0 for t in trees])
    bad = shp.distance(pts,sites) <= margin
    return [t for t,drop in zip(trees,bad) if not drop]


def prepare(site):
    """Reserve verified geometry before architecture.build, without changing source files."""
    if site.id not in SOURCES or hasattr(site,"spectator_sites"):
        return
    if not np.allclose((site.lon,site.lat),ORIGINS[site.id],atol=1.e-7,rtol=0):
        raise ValueError(f"{site.id} — re-register the spectator survey after the origin shift")
    shapes = _outlines(site.id)
    if any(not p.is_valid or p.intersects(site.reserved) for p in shapes):
        raise ValueError(f"{site.id} — invalid or track-intersecting spectator survey")
    reserved = shp.union_all(shapes)
    removed = 0
    for f in site.context["features"]:
        if f["kind"] not in ("building","canopy","grandstand") or len(f["points"]) < 3:
            continue
        poly = footprint(f)
        if not reserved.intersects(poly):
            continue
        area = reserved.intersection(poly).area
        # The Lédenon polygon also includes a few painted car spaces south
        # of the stand. IGN's orthophoto and surface both show that area open.
        if (site.id == 26 and f.get("source") == "Overture" and f["kind"] == "building"
                and area > .75*reserved.area and poly.area < 340):
            f["kind"] = "surveyed-bleacher"
            removed += 1
        elif area > 1:
            raise ValueError(f"{site.id} — inspect overlapping {f['kind']} and seating")
    site.spectator_sites = removed


def _seats(site, stands, name, front, rear, h, rows, rise):
    import stands as seating
    # The game's automatic stair mask only applies to atlas-ID-index.
    # These descriptors already exclude the exact open aisle intervals.
    source = "IGN BD ORTHO, LiDAR HD" if site.id == 26 else "USDA NAIP, USGS 3DEP"
    slices = [dict(f=seating.grid_point(a,h),b=seating.grid_point(b,h+(rows-1)*rise))
              for a,b in zip(front,rear)]
    capacity = rows*sum(max(1,math.floor(math.hypot(a["f"]["x"]-b["f"]["x"],
                        a["f"]["z"]-b["f"]["z"])/seating.CHAIR)) for a,b in zip(slices,slices[1:]))
    stands.append(dict(id=f"atlas-{site.id}-survey-{len(stands)}",rows=rows,slices=slices,
        profile=[round(min(rows-1,k//2)*rise,4) for k in range(2*rows+1)],
        profileStepM=seating.PITCH*.5,seats=capacity,roof=False,procedural=False,
        provenance=f"{name} · {source}"))


def _deck(batch, pts, colour):
    a,b,c,d = pts
    if (b[0]-a[0])*(d[1]-a[1]) > (b[1]-a[1])*(d[0]-a[0]):
        a,b,c,d = d,c,b,a
    batch.quad(a,b,c,d,colour)


def _bleacher(site, spec, stands, deck, steel):
    """Metal treads, separate access flights, stringers, cross braces and guards."""
    import stands as seating
    import stand_support
    name, rows, rise, lift, aisles, corners = spec
    a,b,c,d = np.asarray(corners)
    pitch = seating.PITCH
    front = np.array([a,b])
    direct = np.array([d-a,c-b])
    direct /= np.linalg.norm(direct,axis=1)[:,None]
    length = float(np.linalg.norm(b-a))
    depth = rows*pitch
    ground = site.ground.upper(front)
    # A level truss across two to five metres of cross-slope is essential
    # here. Fit every tread to the final triangle mesh, then level the pair.
    h = float(np.max(ground))+lift
    high,_,rise = stand_support.fit(site,front,direct,np.array([rows,rows]),pitch,
                                    np.full(2,h),ground,rise)
    h = float(np.max(high))
    def xy(x,z):
        t = x/length
        return (a+direct[0]*z)*(1-t)+(b+direct[1]*z)*t
    def at(x,z,y):
        return (*xy(x,z),h+y)
    def bar(a,b,width,tint="#82898b",thickness=None):
        steel.beam(at(*a),at(*b),width,tint,thickness,True)
    spans = []
    left = .10
    for offset in aisles:
        middle = length*offset
        spans.append((left,middle-.57))
        left = middle+.57
    spans.append((left,length-.10))
    for u,v in spans:
        _seats(site,stands,name,[xy(u,0),xy(v,0)],[xy(u,depth),xy(v,depth)],h,rows,rise)
    aluminium = ("#c1c5c6","#b7bdbd") if site.id == 26 else ("#aea99c","#b7b3a5")
    for row in range(rows):
        z,y = pitch*row,rise*row
        _deck(deck,[at(t,w,y) for t,w in ((0,z),(length,z),(length,z+pitch),(0,z+pitch))],aluminium[row%2])
        deck.quad(at(0,z,y),at(length,z,y),at(length,z,y-rise),at(0,z,y-rise),"#757c81")
        bar((0,z,y-.018),(length,z,y-.018),.07,"#cfd0c8",.047)
        for u,v in spans:
            # Thin plank immediately behind the runtime's fixed seat pan.
            back = z+pitch-.045
            bar((u,back,y+.348),(v,back,y+.348),.085,"#a3aaab",.07)
            for x in np.linspace(u+.05,v-.05,max(2,math.ceil((v-u)/2))):
                bar((x,back,y),(x,back,y+.33),.047)
        for station in aisles:
            x = station*length
            if row+1 < rows:
                bar((x-.55,z+.6,y+rise*.25),(x+.55,z+.6,y+rise*.25),.397,"#939b9c",rise*.5)
                bar((x-.55,z+.405,y+rise*.5),(x+.55,z+.405,y+rise*.5),.05,"#dfd7ae",.016)
    top = (rows-1)*rise
    stringers = np.linspace(.075,length-.075,math.ceil(length/3)+1)
    base = float(np.min(site.height(np.array([xy(x,z) for x in stringers for z in (0,depth*.5,depth)]))))-h-.65
    for x in stringers:
        bar((x,.035,-rise-.08),(x,depth-.035,top-.08),.126,"#707b82",.21)
        for w in (.08,depth*.51,depth-.09):
            bar((x,w,base),(x,w,rise*(w/pitch-1)-.08),.12,"#747b7c")
        bar((x,.08,base),(x,depth-.09,top-.2),.075)
        bar((x,depth,top-.14),(x,depth,top+1.02),.051)
    for u,v in zip(stringers,stringers[1:]):
        for left,right in ((u,v),(v,u)):
            bar((left,depth-.155,base),(right,depth-.155,top-.23),.068)
    # Leave an opening in the front guard at each stair flight. Each
    # approach finishes on the sampled terrain, including the raised deck
    # at Lédenon and the crossfall below Summit's southernmost structure.
    for u,v in spans:
        for y in (.16,.56,1.00):
            bar((u,0,y),(v,0,y),.047,"#adb3b4")
        for x in np.linspace(u,v,math.ceil((v-u)/1.8)+1):
            bar((x,0,-.02),(x,0,1.02),.044)
    for station in aisles:
        x = station*length
        run = .30
        def drop(z):
            return h-float(site.height(np.array([xy(x,z)]))[0])
        steps = max(2,math.ceil(drop(0)/.18))
        outer = -(steps-1)*run
        fall = drop(outer)
        if not 0 < fall/steps <= .205:
            raise ValueError(f"{name} — check stair flight against grade")
        for i in range(1,steps):
            z = -i*run
            y = -i*fall/steps
            bar((x-.545,z+run*.5,y-.027),(x+.545,z+run*.5,y-.027),run-.004,"#949da1",.054)
            bar((x-.545,z+.022,y+.006),(x+.545,z+.022,y+.006),.042,"#e1d3a9",.012)
        for side in (-.57,.57):
            u = x+side
            bar((u,0,-.08),(u,outer,-fall-.05),.072,"#677278",.17)
            bar((u,outer,-fall-.16),(u,outer,1.-fall),.046)
            for y in (.56,1.):
                bar((u,0,y),(u,outer,y-fall),.047,"#adb3b4")
    for y in (.16,.56,1.00):
        bar((0,depth,top+y),(length,depth,top+y),.047,"#adb3b4")
    for x in np.linspace(.035,length-.035,math.ceil(length/1.8)+1):
        bar((x,depth,top-.02),(x,depth,top+1.02),.044)
    for x in (.035,length-.035):
        for y in (.58,1.00):
            bar((x,0,y),(x,depth,y+top),.048)
        for w in np.linspace(.2,depth-.2,max(3,rows//2)):
            bar((x,w,w/pitch*rise-rise),(x,w,w/depth*top+1),.044)
    return dict(name=name,frontM=round(length,2),depthM=round(depth,2),rows=rows,
                firstM=round(h,3),lastM=round(h+top,3),riseM=round(float(rise),4))


def _cut(face, h, up):
    """Clip an exported ground triangle by a horizontal plane."""
    out = []
    a = face[-1]
    for b in face:
        if (a[2]<h) != (b[2]<h):
            out.append(a+(b-a)*((h-a[2])/(b[2]-a[2])))
        if (b[2]>=h) == up:
            out.append(b)
        a = b
    return np.asarray(out)


def _bands(site, polygon, step):
    """Drape each unroofed tread over an elevation band of the actual TIN.

    The hillside itself supplies the bearing surface. Each strip's front
    starts at the lower contour and its rear stops at the higher one.
    """
    g = site.ground
    ix = g.triangles
    xz = g.xz[ix]
    x0,z0,x1,z1 = polygon.bounds
    low,high = xz.min(axis=1),xz.max(axis=1)
    mask = (low[:,0]<=x1)&(low[:,1]<=z1)&(high[:,0]>=x0)&(high[:,1]>=z0)
    ix = ix[mask]
    ix = ix[shp.intersects(shp.polygons(g.xz[ix]),polygon)]
    faces = np.concatenate((g.xz[ix],g.h[ix,None]),axis=2)
    lo,hi = faces[:,:,2].min(axis=1),faces[:,:,2].max(axis=1)
    base = math.floor(lo.min()/step)*step
    for level in np.arange(base,hi.max(),step):
        pieces = []
        for face in faces[(lo<level+step)&(hi>=level)]:
            clipped = _cut(face,level,True)
            if len(clipped)<3:
                continue
            clipped = _cut(clipped,level+step,False)
            if len(clipped)>=3:
                pieces.append(Polygon(clipped[:,:2]))
        if not pieces:
            continue
        band = shp.union_all(pieces,grid_size=.003).intersection(polygon)
        for part in polygons(band):
            if part.area >= 1.5:
                yield float(level),shp.orient_polygons(part.simplify(.018))


def _lip_seats(site, stands, name, polygon, line, h):
    """One line of spectators on a broad terrace, open gravel behind."""
    from stands import PITCH
    if line.length < 2.8:
        return
    stations = np.linspace(.25,line.length-.25,math.ceil(line.length/3.6)+1)
    def points(d):
        return shp.get_coordinates(shp.line_interpolate_point(line,d))
    edge = points(stations)
    tangent = points(stations+.22)-points(stations-.22)
    length = np.linalg.norm(tangent,axis=1)
    if np.min(length)<.05:
        return
    inward = tangent[:,::-1]*[-1,1]/length[:,None]
    front = edge+inward*.25
    rear = edge+inward*(.25+PITCH)
    start = 0
    for i in range(len(stations)):
        if i+1<len(stations):
            strip = Polygon([front[i],front[i+1],rear[i+1],rear[i]])
            if strip.is_valid and polygon.covers(strip):
                continue
        if i>start:
            _seats(site,stands,name,front[start:i+1],rear[start:i+1],h,1,0.)
        start = i+1


def _terrace(site, bank, stands, gravel, concrete):
    name,rise,outline = bank
    shape = Polygon(outline)
    area = 0.
    levels = set()
    for lo,part in _bands(site,shape,rise):
        h = lo+rise+.075
        area += part.area
        levels.add(round(h,2))
        gravel.roof(part,h,"#e1c49f" if name=="North" else "#d7ba92",lambda p:p/2.7)
        ring = np.asarray(part.exterior.coords)
        height = site.height(ring)
        low = np.abs(height-lo)<.045
        # The upper contour abuts the riser of the next terrace. Exclude
        # that shared face and keep the exposed lower and side edges.
        upper = np.abs(height-(lo+rise))<.045
        lip = low[:-1]&low[1:]
        high = upper[:-1]&upper[1:]
        # Walk the ring starting at a break so the end never loses seats.
        breaks = np.flatnonzero(~lip)
        start = int(breaks[0])+1 if len(breaks) else 0
        points = []
        for k in range(len(lip)):
            j = (start+k)%len(lip)
            a,b = ring[j],ring[j+1]
            if math.dist(a,b)<.006:
                continue
            if not high[j]:
                concrete.face(a,b,lo-.11,h,"#aaa195")
            if lip[j]:
                if not points:
                    points.append(a)
                points.append(b)
                concrete.beam((*a,h-.011),(*b,h-.011),.18,"#d1c9b9",.068)
            if points and (not lip[j] or k==len(lip)-1):
                _lip_seats(site,stands,"T10 "+name,part,shp.LineString(points),h)
                points = []
    if area < shape.area*.985 or not levels:
        raise ValueError(f"T10 {name} lost survey coverage")
    return dict(name=name,levels=len(levels),stepM=rise,areaM2=round(area),
                lowM=min(levels),highM=max(levels))


def _aggregate(site):
    """A repeating, neutral 2.7 m field of small aggregate, without aerial cars or people."""
    rng = np.random.default_rng(139)
    tile = rng.normal(210,14,(512,512))
    for scale,gain in ((128,10),(32,6),(8,4)):
        grain = rng.normal(0,gain,(scale,scale))
        periodic = np.pad(grain,1,mode="wrap")
        repeat = 512//scale
        tile += cv.resize(periodic,((scale+2)*repeat,)*2,interpolation=cv.INTER_CUBIC)[repeat:-repeat,repeat:-repeat]
    if not cv.imwrite(str(site.path/"terrace-gravel.png"),tile.clip(0,255).astype("u1")):
        raise ValueError("T10 aggregate texture")


def build(site, layer, stats, stands):
    """Called after stands.build and before the roadside survey is emitted."""
    if site.id not in SOURCES:
        return []
    from blender_mesh import Batch
    first = len(stands)
    if site.id == 139:
        _aggregate(site)
        deck = Batch("bank-gravel",image="terrace-gravel.png",repeat=True,roughness=.97)
        frame = Batch("bank-retaining",roughness=.91)
        rows = [_terrace(site,bank,stands,deck,frame) for bank in BANKS]
        note = ("Photointerpreted T10 hillside extents. Measured terrain contours. "
                "Riser levels and seating on the broad terraces are estimated, not ticket capacity.")
    else:
        deck = Batch("bleacher-treads",roughness=.61,metalness=.31)
        frame = Batch("bleacher-frame",roughness=.52,metalness=.47)
        rows = [_bleacher(site,spec,stands,deck,frame) for spec in BLEACHERS[site.id]]
        note = ("Registered edges and height profile. Estimated plank counts, stairs, "
                "supports, finish and colours. No unverified event seating.")
    if len(stands)<=first:
        raise ValueError(f"{site.id} — missing spectator sites")
    meshes = [mesh.finish(site,layer) for mesh in (deck,frame)]
    stats["standFootprints"] += len(rows)
    stats["surveyedTerraces"] = dict(banks=rows,sources=SOURCES[site.id],
        replacedProxies=site.spectator_sites,limitations=note,sectors=len(stands)-first,
        modelledSeats=sum(s["seats"] for s in stands[first:]),
        triangles=sum(m["triangles"] for m in meshes))
    return meshes
