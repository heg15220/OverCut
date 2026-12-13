"""SRS §7.2 RF-3D-02/03/04 RNF-02/03/05/07. Registered event crossings.

Two temporary street-race layouts and three measured pedestrian links at
Mount Panorama. Points are east/south metres. See URBAN.md for source dates,
registration uncertainty and the distinction between permanent and event
structures. Road, pit and terrain surfaces are only ever sampled.
"""
from atlasgeo import np, math, shp, cv
from blender_mesh import Batch
from landmarks.geometry import Detail, IRON, PEARL, SHADOW, WHITE
from landmarks.bridges import stairs
import stands as seating

SOURCES = {
    5: [
        "https://gpstpete.com/media/attachments/2026/02/09/gpspmap2026-2.pdf",
        "https://www.gpstpete.com/media/attachments/2025/02/18/gpspmap2025_v6.pdf",
        "https://gpstpete.com/seating-guide",
        "USDA NAIP 19 October 2025, fl_m_2708212_sw_17_030_20251019",
    ],
    47: [
        "https://www.nascarchicago.com/wp-content/uploads/sites/1039/2025/06/05/CHI-25-1288109-2025-CSR-Course-Map-Clubs-1.pdf",
        "https://chicago.suntimes.com/live/chicago-nascar-street-race-2023-live-updates-news",
        "USDA NAIP 3 August 2025, il_m_4108712_nw_16_060_20250803",
    ],
    75: [
        "https://assets.ctfassets.net/xd502h20t7lh/62A06gV7jESMipgNMAsyXO/b23940c1ab2bed7266c7b5fa566b2634/SC25-BATH-Track_Map-V3_compressed.pdf#page=2",
        "https://www.bathurst.nsw.gov.au/Services/Facilities/Mount-Panorama/Freqently-Asked-Questions",
        "https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Imagery/MapServer/export",
        "NSW Spatial Services, ADS Towns 12 February 2022. OpenStreetMap contributors via OpenMapTiles.",
    ],
}
ORIGINS = {5:(-82.62917,27.76639),47:(-87.62056,41.87583),75:(149.55639,-33.4475)}

# Crossing label, endpoints of the clear deck, width, approach run at
# either end, construction. Horizontal positions of temporary installations
# are fitted to the track map, streets, openings and available pavements.
SPANS = {
    5: (
        ("TURN 2",(-371.14,152.91),(-353.05,126.51),3.22,10.6,10.5,"festival"),
        ("TURN 3",(-440.90,99.25),(-420.62,82.89),2.69,10.5,10.4,"festival"),
        ("PIONEER PARK",(-413.45,-426.71),(-392.65,-442.31),3.36,11.0,11.0,"festival"),
        ("YACHT CLUB",(110.46,-74.84),(104.41,-50.59),2.85,9.3,9.3,"festival"),
    ),
    47: (
        ("COLUMBUS DR",(-32.,-259.),(6.,-259.),3.75,10.6,11.2,"festival"),
        ("BALBO DR",(137.,261.),(137.,305.),3.26,10.9,10.9,"festival"),
    ),
    75: (
        ("CONROD STRAIGHT",(380.68,-582.04),(414.60,-577.08),2.63,10.6,10.55,"bow"),
        ("HINTON RD",(-106.62,-972.28),(-112.11,-943.48),2.85,9.55,13.15,"open"),
        ("MOTOR RACING MUSEUM",(491.59,-927.27),(503.85,-894.25),6.34,12.0,11.56,"double"),
    ),
}


def _tile(site):
    """Geographical labels in original artwork. No commercial panels."""
    colours = {5:((25,66,103),(239,136,68)),47:((24,48,71),(202,64,59)),75:((65,66,69),(231,178,78))}
    label = {5:"ST. PETERSBURG",47:"CHICAGO",75:"MOUNT PANORAMA"}[site.id]
    ink,accent = colours[site.id]
    face = np.full((256,2048,3),ink,dtype="u1")
    face[:9] = accent
    face[-9:] = accent
    for side in (-1,1):
        for j in range(3):
            edge = 1024+side*(819+56*j)
            strip = np.array(((edge-43,194),(edge-5,194),(edge+53,62),(edge+15,62)),dtype="i4")
            cv.fillConvexPoly(face,strip,accent if j!=1 else (231,230,218),cv.LINE_AA)
    font=cv.FONT_HERSHEY_DUPLEX
    size=cv.getTextSize(label,font,1,1)[0]
    scale=min(1440/size[0],138/size[1])
    weight=round(scale*2.35)
    w,h=cv.getTextSize(label,font,scale,weight)[0]
    cv.putText(face,label,((2048-w)//2,(256+h)//2),font,scale,(238,237,226),weight,cv.LINE_AA)
    if not cv.imwrite(str(site.path/"event-bridge.png"),face[:,:,::-1]):
        raise IOError("Cannot write event fascia")


def _frame(site, a, b, depth, name, materials):
    a,b = np.asarray(a),np.asarray(b)
    delta = b-a
    angle = math.degrees(math.atan2(delta[0],-delta[1]))
    lon,lat = site.geographic((a+b)*.5)
    record = dict(kind="overpass",name=name,lon=lon,lat=lat,headingDeg=angle,
                  widthM=math.dist(a,b),depthM=depth,heightM=8.,crossing=True)
    return Detail(site,record,materials)


def _tower(g, x, depth, soffit, cross):
    """Spread feet, isolated knees and two transverse bearing frames."""
    for side in (-1,1):
        z=side*depth*.366
        base=g.floor(x,z,1.9,.78)
        lo=base+.58
        g.box(x,z,1.93,.79,base,lo,"#8d8c86","mineral")
        for t in (-1,1):
            u=x+t*.67
            g.box(u,z,.43,.48,lo,lo+.09,IRON,"metal")
            g.beam((u,z,lo+.085),(u,z,soffit-.06),.177,PEARL,"metal",.192)
            g.beam((u,z,lo+.18),(x-t*.67,z,(soffit+lo)*.5),.084,SHADOW)
            g.beam((u,z,(soffit+lo)*.5),(x-t*.67,z,soffit-.12),.084,SHADOW)
        g.beam((x-.72,z,soffit-.18),(x+.72,z,soffit-.18),.24,IRON,"metal",.26)
    for dx in (-.67,.67):
        w=depth*.45
        g.beam((x+dx,-w,soffit-.094),(x+dx,w,soffit-.094),.210,SHADOW,"metal",.188)
        if cross:
            for t in (-1,1):
                g.beam((x+dx,t*w*.8,soffit-.2),(x+dx,-t*w*.8,soffit-1.42),.095,IRON)


def _rail(g, x, d, cap, deck, accent, open_truss):
    z0=d/2-.078
    bays=max(6,math.ceil(2*x/2.48))
    step=2*x/bays
    sides=(-z0,z0) if d<5 else (-z0,0,z0)
    for z in sides:
        for i in range(bays):
            u,v=-x+i*step,-x+(i+1)*step
            y0,y1=cap(u),cap(v)
            g.beam((u,z,y0),(v,z,y1),.124,accent,"metal",.172)
            g.beam((u,z,deck+.11),(v,z,deck+.11),.154,IRON,"metal",.21)
            g.beam((u,z,deck+.13),(u,z,y0),.091,PEARL)
            g.beam((u,z,deck+.15 if i%2 else y0),(v,z,y1 if i%2 else deck+.15),.103,PEARL)
            if open_truss:
                for h in (.48,1.08):
                    g.beam((u,z,deck+h),(v,z,deck+h),.073,PEARL)
            if z==z0:
                g.beam((u,-z0,deck-.40),(u,z0,deck-.40),.186,SHADOW,"metal",.21)
        g.beam((x,z,deck+.13),(x,z,cap(x)),.091,PEARL)
    if open_truss:
        for lo,hi in zip(sides,sides[1:]):
            for i in range(bays):
                u,v=-x+i*step,-x+(i+1)*step
                g.beam((u,lo,cap(u)),(v,hi,cap(v)),.085,PEARL)
                g.beam((u,hi,cap(u)),(v,lo,cap(v)),.085,PEARL)


def _fascia(g,x,d,deck,bow):
    # Slightly offset from the uprights. Keep the end bays open on the
    # curved Conrod frame and leave the transfer landings visible.
    span=min(8.7,x-2) if bow else min(x-1.35,11.85)
    h=deck+(.41 if bow else .28)
    for t in (-1,1):
        z=t*(d/2+.065)
        if bow:
            # A solid back keeps the far face from reading backwards
            # through the open frame in approaches above the crest.
            g.box(0,z,span*2+.09,.106,h-.047,h+1.897,SHADOW,"metal")
        else:
            g.box(0,z,x*2-.21,.096,deck+.14,deck+2.42,"#203547")
            for j in (-1,1):
                end=(span+x)*.5*j
                for level in (.42,2.1):
                    g.box(end,z+t*.06,x-span-.04,.035,deck+level,deck+level+.075,"#a4b9c3")
        p=z+t*.075
        top=h+(1.85 if bow else 2.12)
        g.quad((span*t,p,h),(span*t,p,top),(-span*t,p,top),(-span*t,p,h),
               WHITE,"panel",[(1,1),(1,0),(0,0),(0,1)])


def _span(site,materials,spec):
    name,a,b,depth,run1,run2,kind=spec
    g=_frame(site,a,b,depth,name,materials)
    half=g.w*.5
    bow=kind=="bow"
    permanent=kind in ("open","double")
    samples=np.linspace(a,b,math.ceil(g.w)+1)
    ground=site.ground.upper(samples)
    soffit=float(np.max(ground))-g.base+(5.48 if permanent else 5.68)
    deck=soffit+.42
    g.box(0,0,g.w,depth,soffit,deck,"#a3a099","mineral")
    for t in (-1,1):
        z=t*(depth/2-.116)
        g.beam((-half,z,soffit+.13),(half,z,soffit+.13),.245,IRON,"metal",.48)
        g.box(0,z,g.w,.14,deck,deck+.16,PEARL,"metal")
        # The Museum's twin flights straddle a wall to the north and
        # a boundary fence to the south. Keep both pairs of trestles in
        # the intervening clear verges, under the same measured span.
        setback=(3.81 if t<0 else 2.64) if kind=="double" else 1.23
        _tower(g,t*(half-setback),depth,soffit,not permanent)
        run=run1 if t<0 else run2
        if kind=="double":
            for side in (-1,1):
                stairs(g,t*half,side*depth*.25,t*run,0,deck,depth*.435)
        else:
            stairs(g,t*half,0,t*run,0,deck,depth*.83)
    def cap(x):
        return deck+(1.26+1.57*(1-(x/half)**2) if bow else 2.67)
    _rail(g,half,depth,cap,deck,"#986c42" if bow else PEARL,permanent)
    if not permanent:
        _fascia(g,half,depth,deck,bow)
    if bow:
        for t in (-1,1):
            z=t*(depth/2-.08)
            g.rail((-half,z),(half,z),deck,1.78,1.1,IRON)
    if kind=="festival":
        # Cross-bracing under the slab and continuous drip rails along
        # the lower stringers are visible from the on-board camera.
        bays=math.ceil(g.w/2.5)
        for t in (-1,1):
            edge=t*(depth/2-.22)
            g.beam((-half,edge,soffit-.095),(half,edge,soffit-.095),.084,PEARL)
            for i in range(bays):
                u=-half+g.w*i/bays
                g.beam((u,edge,soffit-.037),(u+g.w/bays,-edge,soffit-.037),.074,SHADOW)
    margin=min(float(shp.Point(p).distance(site.track)) for p in (a,b))-site.width*.5
    if margin<4:
        raise ValueError(f"{site.id} — check {name} landing against racing surface")
    return dict(name=name,start=a,end=b,widthM=depth,lengthM=round(g.w,3),
                style=kind,soffitM=round(soffit+g.base,3),deckM=round(deck+g.base,3),
                nearLaneM=round(margin,3),runM=[run1,run2])


def _pit_link(site,materials):
    # The existing Harris Park bridge already reaches the roof of the
    # complex. OSM continues down the paddock side to the footpath. Extend
    # only its south landing, without a second deck over the pit lane.
    import landmarks
    record=next(r for r in landmarks.records(site) if r["kind"]=="overpass")
    g=Detail(site,record,materials)
    start=-g.w*.5-3.94
    height=g.top+.44
    run=-10.64
    stairs(g,start,0,run,0,height,g.d*.752)
    for t in (-1,1):
        g.rail((start,t*g.d*.376),(start,t*g.d*.46),height)
    return dict(fromM=g.xy(start,0),toM=g.xy(start+run,0),source=record["sources"][0])


def _florida(site,layer,stats,stands):
    """Match the promoter's PL3–PL7 sequence, Turn 1 and Turn 10."""
    parts=(Batch("event-stands"),Batch("event-base"),
           Batch("event-bracing",metalness=.46,roughness=.54),Batch("event-roof"))
    f=site.frames[0]
    axis=np.array([[f[4],-f[3]],f[3:5]])
    first=len(stands)
    def bleachers(label,a,b,back,rows,rise):
        a,b=np.asarray(a),np.asarray(b)
        rear=np.asarray(back)/np.linalg.norm(back)*(rows*seating.PITCH+.5)
        meta=dict(source="St Petersburg festival map · "+label,height=1.5+rows*rise)
        sector=seating.resample_pairs(np.array([a,b]),np.array([a+rear,b+rear]))
        seating.generate(site,meta,sector,parts,stands)
    for k,(u,v) in enumerate(((-132,-65),(-62,4),(7,37),(40,69),(72,103)),3):
        a,b=np.array([[u,49.0],[v,49.0]])@axis+f[:2]
        bleachers("PL"+str(k),a,b,axis[1],19,.335)
    bleachers("Turn 1",(-354.5,175.),(-354.5,235.),(-1,0),17,.305)
    bleachers("Turn 10",(-112.,22.),(-95.,47.),(25,-17),13,.31)
    if len(stands)-first!=7:
        raise ValueError("Check St Petersburg event seating")
    stats["standFootprints"]+=7
    stats["eventStands"]=[s["id"] for s in stands[first:]]
    return [batch.finish(site,layer) for batch in parts if batch.verts]


def build(site,layer,stats,stands):
    """Build after general seating. No shared roadway or wall is generated."""
    if site.id not in SPANS:
        return []
    if not np.allclose((site.lon,site.lat),ORIGINS[site.id],atol=1.e-7,rtol=0):
        raise ValueError(f"{site.id} — re-register the event bridges after the origin shift")
    _tile(site)
    materials=dict(
        metal=Batch("event-steel",roughness=.49,metalness=.52),
        painted=Batch("event-casing",roughness=.68,metalness=.15),
        mineral=Batch("event-decks",roughness=.85),
        panel=Batch("event-signs",roughness=.72,image="event-bridge.png"))
    links=[_span(site,materials,record) for record in SPANS[site.id]]
    link=_pit_link(site,materials) if site.id==75 else None
    meshes=[part.finish(site,layer) for part in materials.values() if part.verts]
    stats["eventBridges"]=dict(spans=links,sources=SOURCES[site.id],pitLink=link,
        triangles=sum(m["triangles"] for m in meshes),
        limitations=("OSM footpaths and NSW imagery, estimated clearance, trusses, stairs and finish."
                     if site.id==75 else "Event map fitted to visible streets, airfield and openings. "
                     "Estimated positions, proportions, temporary structures and geographical signs."))
    if site.id==5:
        meshes.extend(_florida(site,layer,stats,stands))
    return meshes
