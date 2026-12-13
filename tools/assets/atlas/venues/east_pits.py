"""RF-3D-02/03/04 RNF-02/03/05/07 §7.2. Surveyed pit buildings.
The fixed east/south frames are independent of the direction of the route.
See EAST_PITS.md for footprint selection, dimensions and interpretation.
"""
from atlasgeo import np, cv, shp


# WGS84 origin, front edge control points (m), Overture footprint areas.
PLANS = {
    20: ((12.68889,50.79167),(-43.019,-54.230),(-223.304,69.056),(3303.409,230.821,202.148)),
    26: ((4.50583,43.92361),(-117.677,-178.132),(-149.514,-14.496),(2002.611,619.561)),
    36: ((11.27861,52.02722),(-108.380,-32.169),(93.097,33.472),(2498.453,468.239,81.047,201.105)),
    73: ((139.92139,36.15167),(-155.10,171.31),(-133.47055,73.67718),(538.207,375.919,225.613,164.562)),
    124: ((134.22111,34.915),(-153.926,341.922),(-172.292,87.985),(3567.361,1275.121)),
}

SOURCES = {
    20: ["https://www.sachsenring.de/sachsenring-inside/die-strecke/allgemein/",
         "https://www.sachsenring.de/miete-tagung/strecken-gebaeude/gebaeude-miete/"],
    26: ["https://www.ledenon.com/fr/article/ledenon/box/famille/location-box-./1003501.awp"],
    36: ["https://www.motorsportarena.com/Die-Arena/Ueber-uns/Boxengebaeude/Boxengebaeude.html",
         "https://www.motorsportarena.com/Die-Arena/Ueber-uns/Geschichte/Geschichte-der-Motorsport-Arena-Oschersleben.html",
         "https://www.motorsportarena.com/Erlebnis/VIP-Tickets/VIP-Angebote.html"],
    73: ["https://www.tsukuba-circuit.jp/race/withme/tot_top/race/images/2023/offiicialnotice/kaguraduki/2.pdf",
         "https://www.tsukuba-circuit.jp/ride-drive/course2000.html"],
    124: ["https://www.okayama-international-circuit.jp/guide/facilities06.html",
          "https://www.okayama-international-circuit.jp/php/public_info_pdf/1742195891.pdf"],
}

WHITE,PEARL,IRON,DARK = "#e7e8e4","#b6bfc2","#495762","#272e35"
GLAZING = ("#4e7182","#46677b","#3a5366","#5f7c89")


def filter_trees(site,trees):
    if site.id != 36:
        return trees
    # A single inferred crown coincides with the 15.4 m edge of the roof.
    return [t for t in trees if not (t[7]=="grove" and 14<t[3]<16
            and abs(t[0]-32.21)<.09 and abs(t[1]-11.6)<.09)]


def prepare(site):
    if site.id not in PLANS or hasattr(site,"east_pits"):
        return
    origin,a,b,areas = PLANS[site.id]
    if not np.allclose((site.lon,site.lat),origin,rtol=0,atol=1.e-7):
        raise ValueError(f"{site.id} recheck pit building datum")
    centre = np.asarray(a)
    direction = np.subtract(b,a)
    direction /= np.linalg.norm(direction)
    frame = np.array([direction,[-direction[1],direction[0]]])
    parts = {}
    for feature,p in site.parts(("building","grandstand")):
        if feature.get("source")!="Overture":
            continue
        x,z = (np.array(p.centroid.coords[0])-centre)@frame.T
        if not (-60<x<337 and -4<z<25):
            continue
        for area in areas:
            if abs(p.area-area)<.04:
                if area in parts:
                    raise ValueError(f"Ambiguous footprint {area}")
                parts[area] = feature
    if len(parts)!=len(areas):
        raise ValueError(f"{site.id} re-register pit buildings {set(areas)-parts.keys()}")
    site.east_pits = (centre,frame)
    replaced = {id(f) for f in parts.values()}
    site.context = dict(site.context,features=[f for f in site.context["features"] if id(f) not in replaced])


def _signs(site,accent):
    # Number plates use one texture for the entire block. The numbers are
    # wayfinding artwork, not a reconstruction of an event's team allocations.
    img = np.empty((512,512,3),"u1")
    img[:] = [int(accent[k:k+2],16) for k in (5,3,1)]
    for i in range(40):
        xy = (i%8*64+5,i//8*96+62)
        cv.putText(img,f"{i+1:02}",xy,cv.FONT_HERSHEY_DUPLEX,1.30,(246,246,242),2,cv.LINE_AA)
    if not cv.imwrite(str(site.path/"pit-numbers.png"),img):
        raise IOError("Cannot write pit numbers")


def _sign(g,x,z,h,index):
    u,v = (index-1)%8*64,(index-1)//8*96
    uv = [((u+r)/512,(v+t)/512) for r,t in ((62,82),(62,14),(2,14),(2,82))]
    g.face((x-.41,z),(x+.41,z),h,h+.53,WHITE,"numbers",uv)


def _garage(g,a,b,count,width,depth,top,first=1,doors=1,front=.64):
    pitch = (b-a)/count
    lintel = top-.72
    # Recessed stalls with rear shutter, soffit, jambs and conduits.
    low = min(g.grade(x,z) for x in np.linspace(a,b,count+1) for z in (front,depth))-.48
    rear = front+depth
    g.box((a+b)/2,rear/2,b-a,rear+.54,lintel,top,WHITE)
    g.box((a+b)/2,-.28,b-a,.08,top-.64,top-.32,g.accent)
    g.box((a+b)/2,-.33,b-a,.08,top-.28,top-.15,IRON)
    g.box((a+b)/2,rear/2,b-a,rear,low,low+.09,IRON,"mineral")
    for j in range(count):
        x = a+(j+.5)*pitch
        left,right=x-width/2,x+width/2
        for start,end in ((a+j*pitch,left),(right,a+(j+1)*pitch)):
            g.box((start+end)/2,rear/2,end-start,rear+.02,low,lintel,PEARL,"mineral")
        for u in (left,right):
            g.box(u,front/2,.095,front+.18,low,lintel,IRON)
            g.beam((u,front+.15,lintel-.08),(u,rear-.16,lintel-.08),.09,PEARL)
        for k in range(doors):
            u,v = left+k*width/doors,left+(k+1)*width/doors
            uv = ((1,1),(1,0),(0,0),(0,1))
            g.face((v,rear),(u,rear),low,lintel,WHITE,"doors",uv)
            g.face((u,rear-.015),(v,rear-.015),low,lintel,"#737c82","doors",uv)
            if (j*3+k+g.site.id)%7 in (0,1,5):
                g.face((u,front),(v,front),low,lintel,WHITE,"doors",uv)
            else:
                g.box((u+v)/2,front,v-u,.11,lintel-.24,lintel,IRON)
                for z in (front+1.6,rear-1.6):
                    g.box((u+v)/2,z,(v-u)*.68,.17,lintel-.07,lintel-.02,"#fcf9de")
        _sign(g,x,-.385,top-.69,first+j)


def _suite(g,a,b,depth,base,h,floors=1,z=0):
    """Continuous gallery with spandrels, end lights and a projecting cornice."""
    mid = (a+b)/2
    g.box(mid,z+depth/2,b-a,depth,base,h,PEARL,"mineral")
    for j in range(floors):
        y = base+j*(h-base)/floors
        top = base+(j+1)*(h-base)/floors
        for k,(u,v) in enumerate((((a,z-.04),(b,z-.04)),((b,z+depth+.04),(a,z+depth+.04)),
                                  ((b+.04,z),(b+.04,z+depth)),((a-.04,z+depth),(a-.04,z)))):
            g.panes(u,v,y+.53,top-.43,1.57,GLAZING[(j+k)%4],WHITE,.68)
        g.box(mid,z+depth/2,b-a+.36,depth+.56,top-.33,top,WHITE)
        g.box(mid,z-.30,b-a,.08,top-.27,top-.14,g.accent)


def _sachsen(g):
    _garage(g,0,218.4,34,5,11,4.62,front=2.1)
    g.box(109.2,14.18,218.4,1.84,3.98,4.62,WHITE)
    g.rail((.15,.22),(218.25,.22),4.62)
    g.rail((218.25,14.95),(.15,14.95),4.62)
    # Five stair / service heads on the rear edge, visible in the DOM.
    for x in (39.7,83,126,169,213):
        g.box(x,11.9,8.35,6.3,4.61,7.16,PEARL)
        g.box(x,11.9,8.7,6.5,7.15,7.31,WHITE)
        g.panes((x-3.8,8.72),(x+3.8,8.72),5.41,6.88,1.28,GLAZING[1],WHITE)
    _suite(g,218.7,234.9,12.2,g.floor(226,7,16,12),9.16,2,.75)
    g.box(241.9,7.5,13.8,8.9,-1.2,4.6,PEARL)
    g.rail((235,3.1),(248.3,3.1),4.6)
    _suite(g,249.1,259.1,12.9,-1.4,18.75,5,-.35)
    g.box(257.8,10.5,2.58,3.75,18.63,22.94,WHITE)
    g.post(257.8,10.5,.18,22.94,26.67)
    g.lamp(257.8,10.5,26.67)


def _ledenon(g):
    # The LiDAR height above terrain decreases by about 2 m along the
    # main building. A garage fixed to the uphill datum would float.
    for j in range(6):
        a,b = 166.7*j/6,166.7*(j+1)/6
        level = (-1.48,-1.43,-1.40,-1.35,-1.26,-1.05)[j]
        _garage(g,a,b,5,5,12,level,1+j*5,front=.16)
        g.rail((a+.09,.1),(b-.09,.1),level,2.65)
    _suite(g,171.1,211,8.9,-4.5,5.55,2)
    _suite(g,211.45,218.18,9.3,-1.8,8.51,2)
    _suite(g,218.66,228.18,9.54,-1.15,14.32,4)
    g.box(232.06,5.65,7,6.25,-.6,4.22,PEARL)
    g.post(224,5,.13,14.32,17.1)
    g.lamp(224,5,17.1)


def _oschersleben(g):
    from landmarks.geometry import edges
    _garage(g,0,178.5,29,6,12,4.48,front=1.05)
    g.box(195.2,7,33.4,14,-.75,4.47,PEARL)
    g.panes((178.7,-.02),(211.5,-.02),.7,3.8,1.56,GLAZING[1],WHITE,.62)
    _suite(g,.24,211.69,12.7,4.48,9.12,1,.65)
    g.rail((.24,.15),(211.68,.15),4.48)
    g.rail((.24,.15),(211.68,.15),9.12)
    g.rail((.24,13.69),(211.68,13.69),9.12)
    # Continuous mono-pitch roof. The first and last returns differ by
    # almost four metres across the width of the accessible roof deck.
    for a,b in zip(np.linspace(0,211.9,31)[:-1],np.linspace(0,211.9,31)[1:]):
        front,back = 15.36,11.56
        g.quad((a,0,front),(a,14,back),(b,14,back),(b,0,front),"#5b6370","metal")
        g.quad((a,0,front-.22),(b,0,front-.22),(b,14,back-.22),(a,14,back-.22),PEARL)
        g.beam((a,0,front-.21),(a,14,back-.21),.22,WHITE,depth=.34)
    for x in np.linspace(.25,211.65,16):
        for z,h in ((1.2,14.9),(12.8,11.8)):
            g.post(x,z,.24,9.12,h+.25)
            g.beam((x,z,10.05),(x,6.8,13.09),.16,WHITE)
    g.box(105.95,.01,211.91,.24,14.86,15.38,g.accent)
    g.box(105.95,14,211.91,.24,11.11,11.61,PEARL)
    _suite(g,212.15,219.45,8.35,-.65,8.53,2,1.65)
    # Splayed facade follows the curved northern edge of race control.
    plan=[(219.08,-1.98),(222.5,-2.8),(225.1,-3.2),(227.8,-3.3),
          (230.4,-3.1),(233.1,-2.6),(235.7,-2.1),(231,12.7),(223.6,12.5)]
    g.block(plan,-.95,4.15,PEARL,"mineral")
    for j in range(3):
        h = 4.15+3.94*j
        for a,b in edges(plan):
            g.panes(a,b,h,h+3.34,1.42,GLAZING[j],WHITE,.36)
        g.block(plan,h+3.34,h+3.94,WHITE)
    g.box(227.24,11.81,3.3,7.5,15.88,19.37,PEARL)
    g.post(227.24,12,.16,19.37,22.02)


def _tsukuba(g):
    # The control tower separates two rows of open shelters.
    for left,right,z,d,n,start,h,roof in ((-57.63,-9.86,5,7.14,9,1,3.62,"#c4cdca"),
                                         (16.15,116.49,5.42,5.15,21,12,4.05,"#529895")):
        w = (right-left)/n
        g.box((left+right)/2,z+d/2,right-left,d,h-.21,h,roof)
        g.box((left+right)/2,z,right-left,.14,h-.51,h-.16,g.accent)
        for k in range(n+1):
            x = left+w*k
            for y in (z+.37,z+d-.38):
                g.post(x,y,.165,g.grade(x,y)-.55,h-.13,WHITE)
            g.beam((x,z,h-.27),(x,z+d,h-.27),.15,IRON,depth=.25)
            g.beam((x,z+.37,h-1.11),(x,z+1.94,h-.26),.086,WHITE)
            if k<n:
                _sign(g,x+w/2,z-.09,h-.65,start+k)
                g.beam((x+.4,z+1.7,h-.32),(x+w-.4,z+1.7,h-.32),.15,WHITE)
                for j in range(5):
                    u = x+w*(j+.5)/5
                    g.beam((u,z,h+.016),(u,z+d,h+.016),.046,PEARL)
    _suite(g,-4.18,3.79,14.7,-1.8,11.93,3,4.32)
    _suite(g,4.24,14.62,8.35,-1.8,4.4,1,4.7)
    g.box(.15,8.2,9.1,9.05,11.92,12.28,WHITE)
    g.rail((-4.08,4.01),(4.33,4.01),12.28)
    g.post(.2,8.35,.17,12.28,16.3)
    g.lamp(.2,8.35,16.3)


def _okayama(g):
    # Eighteen groups, two wide openings in each. The pit block steps
    # down with the paddock. Hospitality extends into a rounded end.
    for j in range(3):
        a,b = 254.4*j/3,254.4*(j+1)/3
        h = (5.43,4.9,4.42)[j]
        _garage(g,a,b,6,12.86,11.7,h,1+6*j,doors=2,front=.68)
        _suite(g,a+.225,b-.225,11.45,h,h+3.42,1,1.02)
        g.rail((a,.1),(b,.1),h)
        for x in np.linspace(a+.4,b-.4,12):
            g.beam((x,.36,h),(x,.36,h+3.32),.105,IRON)
        g.box((a+b)/2,.23,b-a,1.39,h+3.19,h+3.43,WHITE)
        g.box((a+b)/2,-.48,b-a,.08,h+3.11,h+3.43,g.accent)
    _suite(g,261.91,280.5,17.33,-2.18,14.54,4,-.79)
    g.box(271.11,3.2,19.65,9.77,14.5,14.88,WHITE)
    g.post(266.4,7.77,.16,14.88,18.42)
    g.lamp(266.4,7.77,18.42)
    from landmarks.geometry import edges
    plan=[(280.85,-.4),(321.4,.7),(326.9,2.3),(330.6,5.2),(332.6,10.1),
          (331.4,14.7),(328.4,18.3),(322.3,19.7),(280.85,17.96)]
    g.block(plan,-2.3,4.44,PEARL,"mineral")
    for a,b in edges(plan):
        g.panes(a,b,4.44,8.22,1.45,GLAZING[1],WHITE,.69)
    g.block(plan,8.22,8.75,WHITE)


SITES = {20:(_sachsen,34,218.4,"#245293"),26:(_ledenon,30,166.7,"#355690"),
         36:(_oschersleben,29,178.5,"#ac3630"),73:(_tsukuba,30,148.2,"#266c6b"),
         124:(_okayama,18,254.4,"#304d83")}


def build(site,layer,stats,stands):
    if not hasattr(site,"east_pits"):
        return []
    from blender_mesh import Batch
    from landmarks.geometry import Detail
    builder,count,span,color = SITES[site.id]
    _signs(site,color)
    materials = dict(
        mineral=Batch("pit-masonry",roughness=.84),
        painted=Batch("pit-panels",roughness=.58,metalness=.16),
        metal=Batch("pit-steel",roughness=.45,metalness=.45),
        glass=Batch("pit-glazing",roughness=.24,metalness=.31),
        doors=Batch("pit-shutters",image="garage.png",roughness=.62,metalness=.23),
        numbers=Batch("pit-signs",image="pit-numbers.png",roughness=.55))

    class Elevation(Detail):
        def __init__(self):
            self.site,self.m,self.base,self.accent = site,materials,0.,color
            self.center,frame = site.east_pits
            self.axis,self.side = frame
            self.record = {"name":"Pit building"}

    builder(Elevation())
    points = np.vstack([np.asarray(batch.verts)[:,:2] for batch in materials.values() if batch.verts])
    extent = shp.MultiPoint(points).convex_hull
    track = extent.distance(site.track)
    pit = extent.distance(site.pit.route)
    if extent.intersects(site.reserved) or pit<site.pit.half+.75:
        raise ValueError(f"{site.id} pit structure clearance {pit}, track {track}")
    stats["buildings"] += len(PLANS[site.id][3])-int(site.id==73)
    stats["garages"] += 2 if site.id==73 else 1
    stats["eastPits"] = dict(sources=SOURCES[site.id],frontM=span,modules=count,
        registration=site.site["revision"],heightModel=site.lidar.info["source"],
        trackAxisM=round(track,3),pitAxisM=round(pit,3),
        triangles=sum(len(batch.tris)//3 for batch in materials.values()),
        limitations="Estimated colours, numbering, joints, secondary forms and floor levels. "
                    "Japanese elevations and Ledenon module count are estimates.")
    return [batch.finish(site,layer) for batch in materials.values() if batch.verts]
