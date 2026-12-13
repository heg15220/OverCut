"""RF-3D-02/03/04 RNF-02/03/05/07 §7.2. Open paddocks and finish buildings.

Dimensions are local metres along the home straight and to the driver's
right. Each station is bound to the corresponding survey revision. No
topology is inferred from the name of a venue. See OPEN_PITS.md.
"""
from atlasgeo import np, shp, math
from pit.inspect_map import basis

# Anchor inside the oriented bounding rectangle, area of the source feature.
SITES = {
    10: ("182d1ccae07a1f5b", [(68,45,156.87)], [
        "https://portlandraceway.com/file/197/2020_Policies_only_REV_1.pdf",
        "https://www.portland.gov/parks/documents/portland-international-raceway-pir-master-plan/download"]),
    14: ("f560dd7a311154a2", [(11,-37,944.60)], [
        "https://www.roadamerica.com/sites/main/files/file-attachments/2022-road-america-map.pdf",
        "https://www.roadamerica.com/race-day-hospitality"]),
    17: ("3644a19a6939e364", [(7,24,90.71),(-98,24,52.11)], [
        "https://docs.msv.com/Modified%20Live%20CP%205%20May%202025%20Programme_Map.pdf",
        "https://www.cadwellpark.co.uk/grandstands"]),
    30: ("dbd3f2a83b85c393", [(11,-75,249.73),(-149,-67,214.89),(88,-60,100.14)], [
        "https://calclub.com/html/html2/archives/2025/2025WillowSprings-DriversInfo.pdf",
        "https://willowspringsraceway.com/tracks/"]),
    92: ("2df6d9dc7d411e36", [(-13,-57,6291.53),(-205,135,2666.09)], [
        "https://www.theglen.com/facility-maps/",
        "https://www.theglen.com/wp-content/uploads/sites/1022/2025/02/11/WGI-25-Grandstand-Map.pdf"]),
    140: ("e164aab0f6abe565", [(-12,23,134.80)], [
        "https://nnjr-pca.com/wp-content/uploads/2020/08/How-to-Learn-a-new-track-Summit-Point-1.pdf"]),
}
# Station, outer supports, deck width, height to top edge above pavement.
SPANS = {10:(-301.4,-30.,31.,4.75,8.85),14:(-272.5,-13.,24.,3.12,6.65),
         92:(-273.,-18.,19.,3.64,7.55)}
PEARL, WHITE, IRON, DARK = "#cbcecd","#eae9e3","#546270","#25343c"
BLUE, GREEN, RED = "#5086ac","#467162","#a9413a"


def _records(site):
    revision,ctrl,_ = SITES[site.id]
    if site.site["revision"]!=revision:
        raise ValueError(f"{site.id} recheck start-line registration")
    candidates = [(f,p) for f,p in site.parts(("building",)) if f["source"]=="Overture"]
    for u,v,area in ctrl:
        center = site.frames[0,:2]+np.array([u,v])@basis(site)
        matches = [(f,p) for f,p in candidates if abs(p.area-area)<.08 and
                   p.minimum_rotated_rectangle.centroid.distance(shp.Point(center))<1.]
        if len(matches)!=1:
            raise ValueError(f"{site.id} recheck Overture building at {u},{v}")
        yield matches[0]


def filter_trees(site,trees):
    """Retain mapped trees and rows. Reject only inferred billboards through walls."""
    if site.id not in SITES or not site.lidar.present or site.lidar.historic:
        return trees
    shapes = [p for f,p in _records(site)]
    if site.id in SPANS:
        x,a,b,w,_ = SPANS[site.id]
        path = site.frames[0,:2]+np.array([[x,a-6],[x,b+6]])@basis(site)
        shapes.append(shp.LineString(path).buffer(w*.5))
    area = shp.union_all(shapes)
    pts = np.array([t[:2] for t in trees]).reshape(-1,2)
    distance = shp.distance(area,shp.points(pts))
    return [t for t,gap in zip(trees,distance) if t[7] not in ("crown","grove") or gap>t[4]*.55]


def prepare(site):
    """Retire only registered proxies before generic extrusion."""
    if site.id not in SITES or hasattr(site,"open_pits") or not site.lidar.present or site.lidar.historic:
        return
    records = list(_records(site))
    for f,p in records:
        f["kind"]="open-paddock"
    site.open_pits = [p for f,p in records]
    if site.id==92:
        # The laser profile of the apparent depot resolves a steep open
        # seating rake and a narrower press building along its back edge.
        outline = np.array([[-83.5,-27.0],[56.3,-26.3],[56.47,-59.2],[-83.33,-59.9]])
        site.context["features"].append(dict(kind="grandstand",front=2,source="Overture / USGS LiDAR 2020",
            points=(site.frames[0,:2]+outline@basis(site)).tolist()))


def _frame(site,batches,p=None):
    """Clockwise local basis. On a building, negative depth faces the track."""
    from landmarks.geometry import Detail
    axis,side = basis(site)
    origin = site.frames[0,:2]
    g = Detail(site,dict(name="Open paddock",kind="crossing",crossing=True,widthM=1,
        depthM=1,heightM=1,lon=site.lon,lat=site.lat,headingDeg=0),batches)
    g.center,g.axis,g.side,g.base = origin,axis,side,0.
    if p is None:
        return g
    corners = np.asarray(p.minimum_rotated_rectangle.exterior.coords)[:4]
    center = corners.mean(axis=0)
    v = np.diff(corners[:3],axis=0)
    lengths = np.linalg.norm(v,axis=1)
    # The long side faces the track apart from Willow's narrow eastern hut.
    k = int(lengths.argmax())
    if site.id==30 and (center-origin)@axis>70:
        k = 1-k
    g.w,g.d = lengths[k],lengths[1-k]
    along = v[k]/g.w
    if np.dot(along,axis)*np.dot(center-origin,side)<0:
        along = -along
    g.center,g.axis,g.side = center,along,np.array([-along[1],along[0]])
    g.base = float(np.median(site.height(corners)))
    g.h = site.lidar.structure(p,"building")
    if not g.h:
        raise ValueError(f"No valid roof measurement at {site.id}")
    return g


def _storey(g,outline,bottom,top,trim,glass):
    from landmarks.geometry import edges
    if top-bottom<1.6:
        raise ValueError("Check opening height")
    g.block(outline,bottom,bottom+.68,trim)
    for a,b in edges(outline):
        g.panes(a,b,bottom+.68,top-.31,1.52,glass,PEARL,.72)
    g.block(outline,top-.31,top,trim)


def _ridge(g,z,h,rise,color):
    w,d = g.w*.5+.35,g.d*.5+.35
    for side in (-1,1):
        a,b = w*side,-w*side
        g.quad((a,z,h+rise),(b,z,h+rise),(b,z+side*d,h),(a,z+side*d,h),color)
        g.beam((a,z+side*d,h),(b,z+side*d,h),.14,PEARL,"metal",.23,True)
        g.m["painted"].add([g.point(b,z+side*d,h),g.point(b,z,h+rise),
                            g.point(b,z-side*d,h)],(0,1,2),PEARL)
        for x in np.linspace(-w,w,round(w*1.7)):
            g.beam((x,z,h+rise),(x,z+side*d,h),.038,IRON)
    g.beam((-w,z,h+rise),(w,z,h+rise),.11,color)


def _control(g,second):
    from landmarks.geometry import rectangle
    i = g.site.id
    w,d,h = g.w,g.d,g.h
    trim = {10:"#45799b",17:RED,30:GREEN,140:RED}[i]
    rise = .95 if i in (30,140) else 0
    z = -d*.5
    sill = h-rise-(2.56 if h<7 else 2.92)
    base = g.floor(0,0,w,d)
    if i==17 and not second:
        # Cadwell's outer roof is lower than the square control room.
        low = 5.77
        g.box(0,0,w,d,base,2.77,"#b6b4af","mineral")
        _storey(g,rectangle(0,0,w,d),2.77,low,WHITE,"#455863")
        g.box(0,0,w+.36,d+.36,low,low+.14,DARK)
        _storey(g,rectangle(-1,.98,w-2.6,d-2.7),low+.14,h,WHITE,"#46647b")
        g.box(-1,.98,w-2.28,d-2.38,h-.08,h+.06,RED)
        g.rail((-w/2,z),(w/2,z),low+.14,1.95,.93,RED)
    else:
        g.box(0,0,w,d,base,sill-2.7 if sill>4.5 else sill,"#d1cfca","mineral")
        if sill>4.5:
            _storey(g,rectangle(0,0,w,d),sill-2.7,sill,WHITE,"#435969")
        _storey(g,rectangle(0,0,w,d),sill,h-rise,trim,"#4f6b7b")
        if rise:
            _ridge(g,0,h-rise,rise,trim)
        else:
            g.box(0,0,w+.47,d+.47,h-.09,h+.13,WHITE)
            g.rail((-w/2,z),(w/2,z),h+.13)
            for x in (-w*.29,w*.29):
                g.box(x,0,1.71,1.12,h+.13,h+.55,PEARL)
                for k in range(3):
                    g.beam((x-.71,-.56,h+.19+.12*k),(x+.71,-.56,h+.19+.12*k),.075,IRON)
    # Access panels, balustrades, sunshades and the control aerial.
    lowest = min(2.4,sill-.08)
    for x in np.linspace(-w*.39,w*.39,max(2,round(w/4.7))):
        g.box(x,z-.048,1.04,.09,lowest-1.94,lowest,DARK)
        g.box(x,z-.102,.85,.047,lowest-1.82,lowest-.12,IRON)
        g.box(x,z-.135,.65,.025,lowest-.81,lowest-.24,"#547487","glass")
    deck = 2.77 if i==17 and not second else sill
    g.box(0,z-.46,w,1.02,deck-.18,deck,WHITE)
    g.rail((-w/2,z-.96),(w/2,z-.96),deck,2.23,1.,PEARL)
    g.beam((w*.29,0,h-.6),(w*.29,0,h+2.35),.086,IRON)
    for x in np.linspace(-w*.44,w*.44,1+math.ceil(w/4)):
        g.beam((x,z,deck-.84),(x,z-.81,deck-.12),.085,IRON)


def _garage(g):
    # The long separate garages at Big Willow and Watkins Glen lie well
    # inside the paddock. Their bays do not designate simulated pit slots.
    w,d,h=g.w,g.d,g.h
    base=g.floor(0,0,w,d)
    g.box(0,0,w,d,base,h-.51,"#c0c3bd","mineral")
    color=GREEN if g.site.id==30 else WHITE
    _ridge(g,0,h-.51,.51,color)
    n=round(w/5.75)
    for sign in (-1,1):
        z=sign*(d/2+.009)
        for j in range(n):
            x=-w/2+(j+.5)*w/n
            a,b=x+sign*(w/n*.43),x-sign*(w/n*.43)
            u=.25*(j%4)
            g.face((a,z),(b,z),-.36,h-.68,WHITE,"doors",[(u,1),(u,0),(u+.25,0),(u+.25,1)])
            g.beam((a,z,-.38),(a,z,h-.62),.205,PEARL)
            g.box(x,z+sign*.25,w/n-.065,.57,h-.74,h-.61,color)
            g.beam((x-.62,z+sign*.14,h-.82),(x+.62,z+sign*.14,h-.82),.08,WHITE)


def _america(g):
    """Road America. Track-facing glazing, twin taller stair towers at the back."""
    from landmarks.geometry import rectangle
    # In the start frame the building fronts the track from the left.
    # Rotate 180 degrees so the local front is the same as other buildings.
    centre=np.array(g.xy(10.68,-25.25))
    g.center,g.axis,g.side=centre,-g.axis,-g.side
    g.base=float(g.site.height(centre))
    g.box(0,7.35,48.88,14.7,g.floor(0,7.35,48.88,14.7),3.24,"#a3abb0","mineral")
    for j in range(2):
        level=3.24+3.44*j
        _storey(g,rectangle(0,7.35,48.88,14.7),level,level+3.44,PEARL,"#485e6d")
        g.box(0,-.7,48.88,1.52,level-.24,level,WHITE)
        g.rail((-24.4,-1.45),(24.4,-1.45),level,1.96,1.08,IRON)
    for x in np.linspace(-23.8,23.8,13):
        g.box(x,-.3,.33,.79,g.floor(x,-.3,.33,.79),10.18,WHITE)
    g.box(0,6.85,49.51,16.58,10.12,10.48,WHITE)
    g.box(0,6.85,48.86,15.92,10.48,10.53,"#919a9f")
    for x,w,h in ((-21.42,6.1,16.25),(20.67,7.59,14.9),(0,16.53,11.67)):
        rear=23.23 if x else 19.8
        g.box(x,(rear+14.7)*.5,w,rear-14.7,g.floor(x,17,w,5),h,PEARL)
        g.box(x,12.58,w,4.24,10.53,h,PEARL)
        g.box(x,(rear+10.46)*.5,w+.37,rear-10.12,h,h+.27,WHITE)
        for k in range(3):
            g.box(x,10.41,w*.73,.105,h-.36-k*.24,h-.27-k*.24,IRON)
    g.rail((-24.,-.81),(24.,-.81),10.53)
    for x in (-19.,-8.,8.,19.):
        g.box(x,4.2,2.4,1.55,10.53,11.24,PEARL)


def _press(g,stands):
    tier=next(t for t in stands if t.get("provenance")=="Overture / USGS LiDAR 2020")
    top=max(s["b"]["y"] for s in tier["slices"])
    if not 14<top<20 or tier["rows"]<38:
        raise ValueError(f"Check Watkins frontstretch tier at {top}")
    # Rear gallery has a higher centre and two short wings. Place steel
    # uprights behind the last occupied row, with rear bracing to ground.
    from landmarks.geometry import rectangle
    level=max(18.9,top+1.12)
    for x in np.linspace(-64,38,18):
        for z in (-61.38,-69.1):
            g.box(x,z,.37,.37,g.floor(x,z,.37,.37),level,IRON,"metal")
        g.beam((x,-69.,1.4),(x,-61.38,level-.27),.16,PEARL)
        g.beam((x,-61.38,1.4),(x,-69.,level-.27),.16,PEARL)
    g.box(-13.,-65.4,103.45,10.33,level-.36,level,DARK)
    _storey(g,rectangle(-13,-64.25,102.7,7.25),level,level+3.9,WHITE,"#485d6c")
    g.box(-13,-64.25,103.6,8.5,level+3.9,level+4.18,PEARL)
    g.rail((-64,-70.44),(38,-70.44),level)
    for x in (-69,-20,43):
        g.box(x,-69,5.08,9.52,g.floor(x,-69,5.08,9.52),level+.23,PEARL)
        for y in range(3,18,3):
            g.box(x,-73.8,4.59,.094,y,y+.78,IRON)
    return dict(frontM=139.8,seats=tier["seats"],rows=tier["rows"],rearDeckM=round(level,2))


def _bridge(g):
    site=g.site
    x,left,right,w,target=SPANS[site.id]
    # Profile of the existing deck, sampled above the track at the
    # reconstructed station. Leave an uninterrupted opening over both roads.
    box=shp.Polygon([g.xy(x+a,b) for a,b in [(-w/2,-6),(w/2,-6),(w/2,6),(-w/2,6)]])
    sample=site.lidar.heights_in(box)
    observed=float(np.median(sample)) if sample is not None else 0
    if abs(observed-target)>.85:
        raise ValueError(f"Check span at {site.id} ({observed})")
    q=np.array(g.xy(x,0))
    k=np.linalg.norm(site.frames[:,:2]-q,axis=1).argmin()
    base=site.frames[k,2]
    road=max(float(base),*(g.grade(x,v) for v in np.arange(-8,21,2)))
    height=max(5.34,observed-2.82)
    low=road+height
    deck=low+.49
    depth=max(1.02,observed-height-.49)
    mid=(left+right)*.5
    tint={10:"#e3e1d8",14:"#799484",92:"#5487ac"}[site.id]
    g.box(x,mid,w,right-left+1.,low,deck,IRON,"metal")
    for v in (left,right):
        sign=-1 if v<0 else 1
        g.box(x,v,w+.32,1.25,low-.58,low,PEARL,"mineral")
        for u in (-1,1):
            sx=x+u*(w*.5-.38)
            foot=g.floor(sx,v,.95,1.4)
            g.box(sx,v,.81,.94,foot,low-.58,"#acb0af","mineral")
            g.box(sx,v,1.04,1.27,foot,foot+.86,IRON,"mineral")
        # Stair flights stay on the spectator side of each bearing.
        run=5.1
        ground=g.grade(x,v+sign*(2*run+.65))
        for j in range(2):
            a=v+sign*(.65+j*run)
            b=a+sign*run
            h0=deck+(ground-deck)*j/2
            h1=deck+(ground-deck)*(j+1)/2
            g.beam((x,a,h0-.17),(x,b,h1-.17),w*.58,IRON,"metal",.23,True)
            for n in range(17):
                z=a+(b-a)*(n+.5)/17
                h=h0+(h1-h0)*n/17
                g.box(x,z,w*.58,run/17,h-.127,h,PEARL)
            for u in (-1,1):
                sx=x+u*(w*.29)
                g.beam((sx,a,h0+1),(sx,b,h1+1),.072,PEARL)
                for n in range(4):
                    z=a+(b-a)*n/3
                    h=h0+(h1-h0)*n/3
                    g.beam((sx,z,h-.2),(sx,z,h+1),.072,PEARL)
        g.box(x,v+sign*.37,w*.58,.8,deck-.19,deck,tint)
        g.box(x,v+sign*5.75,.46,.54,g.floor(x,v+sign*5.75,.46,.54),(deck+ground)*.5-.16,IRON)
    n=math.ceil((right-left)/3.17)
    beams=np.linspace(left,right,n+1)
    for z in beams:
        g.box(x,z,w-.1,.17,low-.11,low,PEARL)
        if site.id==10:
            g.box(x,z,w,.16,deck+depth-.21,deck+depth-.08,PEARL)
    for sign in (-1,1):
        a=x+sign*(w*.5-.12)
        g.box(a,mid,.17,right-left,deck+depth-.15,deck+depth,tint)
        for z,t in zip(beams,beams[1:]):
            g.box(a,(t+z)/2,.098,t-z-.06,deck+.04,deck+min(.77,depth-.2),tint)
            g.box(a,z,.15,.15,deck,deck+depth,PEARL)
            g.beam((a,z,deck+.12),(a,t,deck+depth-.12),.108,WHITE)
            for p in (1,2,3):
                g.beam((a,z+(t-z)*p/4,deck+.11),(a,z+(t-z)*p/4,deck+depth-.11),.038,IRON)
    if site.id==10:
        g.box(x,mid,w+.28,right-left+.58,deck+depth,deck+depth+.13,WHITE)
    return dict(stationM=x,widthM=w,observedM=round(observed,2),samples=int(len(sample)),
                clearanceM=round(float(height-.11),2))


def build(site,layer,stats,stands):
    if not hasattr(site,"open_pits") or "openPits" in stats:
        return []
    from blender_mesh import Batch
    groups=dict(mineral=Batch("paddock-concrete",roughness=.83),
                painted=Batch("paddock-enamel",roughness=.58,metalness=.1),
                glass=Batch("paddock-glazing",roughness=.24,metalness=.37),
                metal=Batch("paddock-metal",roughness=.47,metalness=.45),
                doors=Batch("paddock-bays",image="bays.png",repeat=True,roughness=.64,metalness=.12))
    report=dict(sources=SITES[site.id][2],roofHeightsM=[],
        source="Overture Maps Foundation, OpenStreetMap contributors, "+site.ortho["source"],
        license="See imagery, LiDAR and vector credits for this site",
        limitations="Visual estimates of stairs, trusses, floor heights, doors, finishes, glazing and seats.")
    for j,p in enumerate(site.open_pits):
        if site.id==92 and j==0:
            report["frontstretch"]=_press(_frame(site,groups),stands)
            continue
        if site.id==14:
            _america(_frame(site,groups))
            report["roofHeightsM"].append(site.lidar.structure(p,"building"))
        else:
            building=_frame(site,groups,p)
            report["roofHeightsM"].append(building.h)
            if j==1 and site.id in (30,92):
                _garage(building)
            else:
                _control(building,j>0)
        stats["buildings"]+=1
    if site.id in SPANS:
        report["crossing"]=_bridge(_frame(site,groups))
    report["triangles"]=sum(len(g.tris)//3 for g in groups.values())
    stats["openPits"]=report
    return [batch.finish(site,layer) for batch in groups.values() if batch.verts]
