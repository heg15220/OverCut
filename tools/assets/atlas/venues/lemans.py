"""SRS §7.2 RF-3D-02/03/04 RNF-02/03/05. Circuit de la Sarthe, pit straight.

Distances below are metres along / right of the timing line, positive north
toward Dunlop. OSM footprints locate the T34 garage block and opposite
terraces. The IGN surface model resolves eaves, not individual storeys.
Preserve separate seating slices for the live crowd above the two glass
bands. No source photography is included in the exported materials.
"""
from copy import copy
from types import SimpleNamespace
from atlasgeo import np, math, cv

SOURCES = [
    "IGN BD ORTHO, ORTHOIMAGERY.ORTHOPHOTOS, EPSG:3857, 0.209 m ground pixel, Licence Ouverte 2.0. "
    "https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS"
    "&STYLES=&CRS=EPSG%3A3857&BBOX=22953.399,6098312.183,23291.282,6099264.777&WIDTH=1082&HEIGHT=3050&FORMAT=image%2Fjpeg",
    "IGN LiDAR HD, local 1 m height raster. OSM contributors and Overture, registered building outlines.",
    "https://www.24h-lemans.com/fr/actualites/24-heures-du-mans-les-lieux-mythiques-du-grand-circuit-la-ligne-droite-des-stands-19444",
    "https://www.24h-lemans.com/fr/actualites/24-heures-du-mans-comment-sont-attribues-les-62-stands-51750",
    "https://www.24h-lemans.com/fr/actualites/24-heures-du-mans-deux-nouveaux-stands-en-construction-51510",
    "https://www.24h-lemans.com/fr/actualites/24-heures-du-mans-record-de-participants-avec-62-voitures-en-piste-51703",
    "https://assets.lemans.org/explorer/pdf/entreprises/plaquettes/2019/plaquette-mice-2019.pdf",
    "https://www.endurance-info.com/auto/article/111334-le-nouveau-podium-des-24h-du-mans-en-place",
]

# Each record gives the measured endpoints of the leading edge, seating
# depth, podium lift, tread rise, and the two eaves above apron grade.
# T16 was demounted at the laser epoch. Its sister stands T14/15 have
# equal width and depth and provide a conservative roof section.
TIERS = {
    # OSM id,        start, end, front d0/d1, depth, lift, rise, eave, rear
    14:(225920301, 276.2,316.4,-29.6,-27.6,14.7, .95,.31, 8.95, 9.95),
    15:(225920237, 228.9,268.9,-29.9,-30.1,14.7, .95,.31, 8.95, 9.95),
    16:(225920252, 180.0,220.0,-29.8,-30.0,14.7, .95,.31, 8.95, 9.95),
    17:(225920186, 125.9,172.6,-29.8,-30.2,14.4,1.75,.36,10.65,11.86),
    18:(225920159,  62.0,124.1,-30.5,-31.8,20.8,1.65,.36,19.40,22.15),
    19:(225920119, -15.5, 42.2,-32.2,-33.3,11.0,2.52,.40,10.28,12.05),
    20:(225920120, -83.8,-25.9,-31.2,-32.2,11.0,2.52,.40,10.18,11.95),
    21:(225920213,-121.5,-91.3,-29.7,-30.2,11.4,2.52,.40,10.40,11.85),
    34:(482284892, -81.4,155.8, 26.0, 24.3,17.6,9.40,.36,20.85,20.58),
}

# The annexes have a height of only 3.2–3.5 m in the IGN profile.
# Entries give edge, end, number of openings and front / rear line.
BLOCKS = [
    (-92.40,-81.4, 2,26.12,26.0,42.80,42.70),
    (-81.40,155.8,46,26.00,24.3,44.78,42.02),
    (155.80,205.5,10,26.20,26.0,42.02,41.20),
    (205.50,228.1, 4,26.00,25.7,41.20,41.00),
]
ANNEXES = ("way/225920187","way/658919724")
PIT = ("way/354149765","way/777192901")
STAIRS = (-50.25,.95,52.4,103.9)


def _basis(site):
    n = site.frames[0,3:5]
    return np.column_stack((n[::-1]*[1,-1],n))


def filter_trees(site,trees):
    """Reject inferred canopy inside the paved pits and building envelope.

    Laser returns here follow the curved T34 roof edge at 21–22 m.
    Keep explicitly surveyed trees and those beyond the paddock alley.
    """
    if site.id != 3 or not len(trees):
        return trees
    points = np.asarray([t[:2] for t in trees])
    x,d = ((points-site.frames[0,:2])@_basis(site)).T
    incompatible = (x > -152) & (x < 229) & (d > 6) & (d < 49.5)
    return [t for t,bad in zip(trees,incompatible) if not bad or t[7] != "grove"]


def prepare(site):
    """Reserve only verified source features, leaving the rest to Atlas."""
    if site.id != 3 or hasattr(site,"lm"):
        return
    features = site.context["features"]
    index = {f.get("osm"):f for f in features if f.get("osm")}
    ids = {f"way/{r[0]}":key for key,r in TIERS.items()}
    for key in (*ids,*ANNEXES,*PIT):
        if key not in index:
            raise ValueError(f"Le Mans source {key} changed. Check registration against IGN.")
    def local(f):
        return (np.asarray(f["points"])-site.frames[0,:2])@_basis(site)
    # A moved timing line or changed heading invalidates all local offsets.
    # Fail loudly instead of offsetting a complete pit building onto the track.
    for key,n in ids.items():
        _,x,y,d,e,*_ = TIERS[n]
        points = local(index[key])
        if max(np.min(np.linalg.norm(points-a,axis=1)) for a in ((x,d),(y,e))) > 1:
            raise ValueError(f"Le Mans T{n} no longer registered to the start frame")
    for key in (*ids,*ANNEXES):
        index[key]["kind"] = "lm-structure"
    tower,stairs = [],[]
    for f in features:
        # The removable garages occupy the last section of the service
        # cut-through in race trim. Keep the route up to their rear doors.
        if f.get("kind") == "service" and len(f["points"])>1:
            edge = local(f)[-2:]
            if np.linalg.norm(edge[0]-[-88.35,49.56])<.5 and np.linalg.norm(edge[1]-[-88.49,14.27])<.5:
                a,b = np.asarray(f["points"][-2:])
                f["points"] = [*f["points"][:-1],(a+(b-a)*.192).tolist()]
        if f.get("kind") != "building" or f.get("source") != "Overture":
            continue
        p = local(f)
        x,d = p.mean(axis=0)
        if -150<x<-93 and 25<d<48 and p[:,1].min()>24:
            tower.append(f)
        elif min(abs(x-c) for c in STAIRS)<2 and 41<p[:,1].min()<45 and 76<p[:,1].max()<83:
            stairs.append(f)
        else:
            continue
        f["kind"] = "lm-structure"
    if len(tower)!=3 or len(stairs)!=4:
        raise ValueError("Check Le Mans control and stair tower footprints before rebuilding")
    # OSM has separate ways either side of the overhead podium. Join with
    # one short interval so access asphalt and markings are continuous.
    a,b = (index[k] for k in PIT)
    gap = math.dist(a["points"][-1],b["points"][0])
    if not 10<gap<12:
        raise ValueError("Recheck pit lane underneath the Le Mans podium")
    a["points"] = [*a["points"],*b["points"]]
    b["kind"] = "lm-merged"
    site.lm = SimpleNamespace(lane=local(a),gap=gap,control=tower,stairs=stairs)


WHITE = "#e3e3da"
SILVER = "#b6c0c5"
GRAPHITE = "#384652"
BLUE = "#16375b"
GREEN = "#094c41"
UV = ((0,1),(0,0),(1,0),(1,1))


def _textures(site):
    """Procedural enamel, curtain walls and pit concrete at metre scale."""
    def save(name,rgb):
        if not cv.imwrite(str(site.path/("lm-"+name+".png")),np.clip(rgb,0,255).astype("uint8")[:,:,::-1]):
            raise OSError(name)
    rng = np.random.default_rng(7634)
    y,x = np.mgrid[:512,:512]
    grain = rng.normal(0,8,(512,512))
    fleck = cv.resize(rng.normal(0,3,(70,70)),(512,512),interpolation=cv.INTER_CUBIC)
    seams = ((x%256<2)|(y%256<2))*36
    save("apron",(grain+fleck-seams)[:,:,None]+[197,190,177])
    # Two four-pane courses, dark ceiling returns and interior light runs.
    pane = x%64
    h = y%256
    sky = (107+.21*h+28*np.sin(.043*x+.22*np.cos(.11*h))+18*np.sin(.07*h))
    sky[h>179] *= .55
    glass = sky[:,:,None]*[.56,.75,.86]
    glass[(h<12)|(h>246)|(pane<4)] = [43,54,59]
    glass[(pane==4)|(h==13)] = [169,181,187]
    glass[(h>44)&(h<48)&(pane>10)&(pane<57)&(x%256<192)] = [202,195,169]
    glass[(h>190)&(h<212)&(pane>16)&(pane<47)] *= [.52,.62,.68]
    save("glass",glass)
    sheet = np.empty((1024,1024,3),dtype="uint8")
    sheet[:] = [19,40,67]
    signs = {}
    def label(key,text,x,y,w,h,colour,bg=(19,40,67)):
        sheet[y:y+h,x:x+w] = bg
        font = cv.FONT_HERSHEY_DUPLEX
        scale = min((w-18)/cv.getTextSize(text,font,1,1)[0][0],(h-18)/24)
        pen = max(1,round(scale*1.65))
        (ww,hh),_ = cv.getTextSize(text,font,scale,pen)
        cv.putText(sheet,text,(x+(w-ww)//2,y+(h+hh)//2),font,scale,colour,pen,cv.LINE_AA)
        signs[key] = tuple(((x+u)/1024,(y+v)/1024) for u,v in ((3,h-3),(3,3),(w-3,3),(w-3,h-3)))
    for i in range(62):
        text = ("A","B")[i] if i<2 else f"{i-1:02d}"
        label(i,text,i%8*128,i//8*80,128,80,(242,243,235))
    label("pit","24 HEURES DU MANS",0,640,1024,108,(231,209,111),(10,77,66))
    label("port","LE MANS",0,748,512,108,(242,244,241))
    label("control","DIRECTION DE COURSE",512,748,512,108,(242,244,241))
    for j,key in enumerate(TIERS):
        label(key+100,"T"+str(key),j%9*112,856,112,88,(237,243,244),(26,74,114))
    label("aco","AUTOMOBILE CLUB DE L'OUEST",0,944,1024,80,(239,241,236),(140,37,42))
    save("signs",sheet)
    return signs


class _Frame:
    """One local basis for apron, structures and seats on the pit incline."""
    def __init__(self,site,b):
        self.site = site
        self.b = b
        self.axis = _basis(site)
        self.origin = site.frames[0,:2]
        self.signs = _textures(site)
        self.x = np.arange(-160,325,4.)
        self.grade = []
        for d in (25.,-31.):
            p = self.origin+np.column_stack((self.x,np.full(len(self.x),d)))@self.axis.T
            h = site.ground.upper(p)
            self.grade.append(np.convolve(np.pad(h,2,mode="edge"),[.10,.20,.40,.20,.10],"valid"))

    def xy(self,x,d):
        return self.origin+self.axis[:,0]*x+self.axis[:,1]*d

    def floor(self,xy):
        station,offset = ((xy-self.origin)@self.axis).T
        return np.interp(station,self.x,self.grade[int(offset.mean()<0)])

    def __call__(self,x,d,h):
        return (*self.xy(x,d),float(np.interp(x,self.x,self.grade[int(d<0)]))+h)

    def bar(self,a,c,w,col=SILVER,deep=None):
        self.b["steel"].beam(self(*a),self(*c),w,col,deep,True)

    def wall(self,a,c,lo,hi,col,batch="shell",uv=None):
        self.b[batch].quad(self(*a,lo),self(*a,hi),self(*c,hi),self(*c,lo),col,uv)

    def sign(self,key,a,c,lo,hi):
        self.wall(a,c,lo,hi,"#ffffff","enamel",self.signs[key])

    def glass(self,a,c,lo,hi,colour="#dcdee3"):
        w = max(.13,math.dist(a,c)/11)
        self.wall(a,c,lo,hi,colour,"glass",((0,.5),(0,0),(w,0),(w,.5)))

    def slab(self,ring,h,col,thick=0):
        points = [self(*q,h) for q in ring]
        self.b["shell"].quad(*points[::-1],col)
        if thick:
            for a,c in zip(ring,ring[1:]+ring[:1]):
                self.wall(a,c,h-thick,h,col)
            self.b["shell"].quad(*(self(*q,h-thick) for q in ring),GRAPHITE)


def _edges(x,y,u,v):
    return lambda s: u+(v-u)*(s-x)/(y-x)


def _pitwall(p):
    """The straight shoulder between the concrete wall and the pit road."""
    ref = next(f for f in p.site.context["features"] if f.get("osm")=="way/792170234")
    from atlasgeo import LineString
    # Match the wall simplification in roadside.barriers. Follow the
    # shoulder crossfall through the terrain transition in narrow strips.
    wall = (np.asarray(LineString(ref["points"]).simplify(.07).coords)-p.origin)@p.axis
    xs = np.linspace(-154.,224.,316)
    edge = np.interp(xs,*wall[wall[:,0]<250].T)
    side = np.interp(xs,*p.site.lm.lane.T)-3.75
    bands = np.linspace(edge,side,9).T
    x = np.broadcast_to(xs[:,None],bands.shape)
    xy = p.origin+np.stack((x,bands),axis=-1)@p.axis.T
    h = p.site.ground.upper(xy.reshape(-1,2)).reshape(x.shape)+.052
    # Carry the higher verge datum one sample beyond its lip before
    # dropping ~0.11 m to the lower TIN. Preserve the road edge exactly.
    h[:,1:-1] = np.maximum(h[:,1:-1],h[:,:-2])
    xyz = np.dstack((xy,h))
    for k in range(len(xs)-1):
        for j in range(bands.shape[1]-1):
            p.b["paint"].quad(xyz[k,j],xyz[k,j+1],xyz[k+1,j+1],xyz[k+1,j],"#8c8f8e")
    # Keep these enamel strips flush with the 0.125 m concrete face.
    # Avoid bridging the two short kinks beside the timing cabin.
    for s in np.linspace(-75.5,145.5,14):
        if 6<s<20:
            continue
        q = np.array([p.xy(x,np.interp(x,xs,edge)-.176) for x in (s+5.25,s)])
        high,low = p.site.ground.upper(q)
        p.b["enamel"].quad((*q[0],high+.44),(*q[0],high+1.23),
                           (*q[1],low+1.23),(*q[1],low+.44),"#ffffff",p.signs["port"])


def _hardstand(p):
    """Match the 7.5 m pit carriageway modelled by roadside.pavement."""
    lane = p.site.lm.lane
    surface = p.b["pavement"]
    # Extra half-metre overlap sits behind the threshold, never across
    # the pit line or a provenance-marked driving triangle.
    for a,c,_,da,dc,_,_ in [(-150,-92.4,0,29,29,0,0),*BLOCKS]:
        xs = np.linspace(a,c,math.ceil((c-a)/1.35)+1)
        edge = np.interp(xs,*lane.T)+3.75
        stop = np.linspace(da,dc,len(xs))+.65
        boundary = np.column_stack((edge,edge+.11,edge+1.12,edge+1.24,(edge+stop)*.5,stop))
        x = np.broadcast_to(xs[:,None],boundary.shape)
        xy = p.origin+np.stack((x,boundary),axis=-1)@p.axis.T
        heights = p.site.ground.upper(xy.reshape(-1,2)).reshape(boundary.shape)+.052
        xyz = np.dstack((xy,heights))
        for i in range(len(xs)-1):
            for j,col in enumerate((WHITE,"#2d9bd5",WHITE,None,None)):
                q = [(i,j),(i,j+1),(i+1,j+1),(i+1,j)]
                vertices = [xyz[k] for k in q]
                if col:
                    p.b["paint"].quad(*vertices,col)
                else:
                    surface.quad(*vertices,"#ffffff",[(x[k]/10,boundary[k]/10) for k in q])


def _garages(p):
    """Bind the timing plaques, roller shutters and fly trusses to each bay."""
    serial = 0
    for a,c,count,da,dc,ra,rc in BLOCKS:
        front,rear = _edges(a,c,da,dc),_edges(a,c,ra,rc)
        main = count == 46
        top = 9.84 if main else (4.38 if count==2 else 3.42)
        lintel = 3.09 if main else 2.71
        xs = np.linspace(a,c,count+1)
        for k,(x,y) in enumerate(zip(xs[:-1],xs[1:])):
            u,v = x+.22,y-.22
            centre = (x+y)*.5
            l,r = front(x),front(y)
            p.wall((x,l),(y,r),lintel,lintel+.56,WHITE)
            for s in (x+.11,y-.11):
                p.bar((s,front(s)+.05,-.36),(s,front(s)+.05,lintel),.23,WHITE,.38)
            p.sign(serial,(x+1.28,l-.045),(x+.27,l-.045),lintel+.035,lintel+.53)
            # Duplicate each identifier on the outward end of the service
            # rail, where it stays visible approaching from the fast lane.
            if k or a==-92.4:
                p.bar((x,l-4.89,lintel+.29),(x+.68,l-4.89,lintel+.29),.15,BLUE,.44)
                p.sign(serial,(x+.66,l-4.99),(x+.02,l-4.99),lintel+.09,lintel+.49)
            p.wall((x+1.3,l-.04),(y-.19,r-.04),lintel+.06,lintel+.51,
                   ("#133b5e","#246a85","#486373","#133b5e")[serial%4])
            if serial%9 in (0,5):
                p.wall((u,front(u)+.14),(v,front(v)+.14),-.13,lintel,
                       "#dadede","door",UV)
            else:
                # Deep openings, pit lighting strips, bright jambs and a
                # recessed workstation keep oblique light out of empty bays.
                for s in (u,v):
                    p.wall((s,front(s)+.06),(s,front(s)+6.24),-.46,lintel,"#989892")
                    p.wall((s,front(s)+.1),(s,front(s)+6.2),.63,1.14,BLUE)
                p.wall((u,l+6.23),(v,r+6.23),-.33,lintel,"#34404a")
                p.wall((u+.42,l+6.18),(v-.42,r+6.18),.45,1.36,"#586672")
                p.slab([(u,l),(v,r),(v,r+6.3),(u,l+6.3)],lintel-.015,"#50575c")
                p.slab([(u,l+.55),(v,r+.55),(v,r+6.3),(u,l+6.3)],.09,"#878a88")
                for depth in (1.2,3.8):
                    p.bar((u+.39,l+depth,lintel-.06),(v-.39,r+depth,lintel-.06),.11,"#fff9e0",.055)
            p.wall((y,rear(y)),(x,rear(x)),-.6,lintel,"#d7dcdf","door",UV)
            if main:
                # Two glazed bands with green spandrels above the garage.
                for lo,hi in ((3.66,5.76),(7.22,9.36)):
                    p.glass((x,l+.08),(y,r+.08),lo,hi)
                    p.bar((x,l,lo),(x,l,hi),.10,GRAPHITE)
                for lo,hi,col in ((5.76,7.22,GREEN),(9.36,9.84,WHITE)):
                    p.wall((x,l),(y,r),lo,hi,col)
                if k%3==1:
                    p.sign("pit",(y+3.12,front(y+3.12)-.03),(x-3.12,front(x-3.12)-.03),5.87,7.11)
                p.wall((y,rear(y)),(x,rear(x)),lintel,9.84,"#c0c5c6","ribs",UV)
                p.glass((y,rear(y)+.06),(x,rear(x)+.06),4.4,7.2)
                p.bar((x,l-.37,3.71),(y,r-.37,3.71),.35,WHITE,.16)
            else:
                p.wall((x,l),(y,r),lintel+.56,top,WHITE)
                p.wall((y,rear(y)),(x,rear(x)),lintel,top,"#abadac")
                if k%3==0:
                    p.bar((centre,l+6,top+.28),(centre,l+8.65,top+.28),1.25,"#b8bdbe",.54)
            # Telescopic service gantries carry work lights above the
            # stopping apron, well clear of the fast lane and podium.
            if k or a==-92.4:
                h = lintel+.08
                for z in (h,h+.31):
                    p.bar((x,l,z),(x,l-4.9,z),.065,WHITE)
                for j in range(7):
                    p.bar((x,l-.7*j,h+.31*(j%2)),(x,l-.7*(j+1),h+.31*(1-j%2)),.04,SILVER)
                p.bar((x,l-4.9,h),(x,l-4.9,h+.31),.1,GRAPHITE)
                p.bar((x-.3,l-4.88,h-.12),(x+.3,l-4.88,h-.12),.23,GRAPHITE,.17)
            ring = [(x,l),(y,r),(y,rear(y)),(x,rear(x))]
            p.slab(ring,top,"#959c9e" if main else "#747e84")
            serial += 1
        for s in (a,c):
            # Two 5 m firebreak walls enclose the ACO modular garages.
            h = 5 if count==2 else top
            inset = (.018 if s==a else -.018)
            p.wall((s+inset,front(s)),(s+inset,rear(s)),-.62,h,"#e2e4e0","ribs",
                   ((0,h/3),(0,0),(4,0),(4,h/3)))
            if main:
                p.glass((s+(.035 if s==c else -.035),front(s)+2.4),
                        (s+(.035 if s==c else -.035),rear(s)-1.4),5.34,8.35)
    return serial


def _control(p):
    """Rounded module sportif with wraparound observation floors."""
    # The western half of the plan is circular. Tangent curtain walls
    # continue to the media block. A narrower top storey steps back.
    for floor,(lo,hi) in enumerate(((-.7,3.8),(3.8,7.3),(7.3,10.8),
                                    (10.8,14.3),(14.3,17.8),(17.8,21.25))):
        x0,d0 = -133.7,37.28
        end = -113.45 if floor==5 else (-96.05 if floor==4 else -92.48)
        radius = 10.85 if floor==5 else 10.54
        arc = [(x0+radius*math.cos(u),d0+radius*math.sin(u))
               for u in np.linspace(math.pi/2,1.5*math.pi,19)]
        ring = arc+[(end,d0-radius),(end,d0+radius)]
        for a,c in zip(ring,ring[1:]+ring[:1]):
            span = math.dist(a,c)
            n = math.ceil(span/2.3)
            for i in range(n):
                b = tuple(np.asarray(a)+(np.asarray(c)-a)*i/n)
                p.bar((*b,lo+.61),(*b,hi-.27),.108,GRAPHITE)
            p.wall(a,c,lo,lo+.65,WHITE if floor else "#838a89")
            p.glass(a,c,lo+.65,hi-.27,"#acc1ce" if floor%2 else "#ced6db")
            p.bar((*a,hi-.125),(*c,hi-.125),.49,WHITE,.26)
            if floor in (1,3,5):
                p.bar((*a,lo+.45),(*c,lo+.45),.51,"#436278",.17)
        if floor>=3:
            p.b["shell"].add([p(*a,hi) for a in ring],
                             [j for i in range(1,len(ring)-1) for j in (0,i+1,i)],"#c8cbca")
    for x in (-137,-133,-117):
        p.bar((x,37,21.1),(x,37,25.35),.078,SILVER)
        p.bar((x-.45,37,24.32),(x+.45,37,24.32),.072,SILVER)
    for x in (-125.6,-117,-108.6,-100.1):
        p.bar((x,26.35,-.3),(x,26.35,14.55),.37,WHITE,.93)
    for h in (3.77,7.34,10.87,14.37):
        p.slab([(-125.8,25.42),(-99.3,25.42),(-99.3,26.97),(-125.8,26.97)],h,WHITE,.22)
        p.bar((-125.8,25.5,h+.88),(-99.3,25.5,h+.88),.067,SILVER)
        for x in np.linspace(-125.8,-99.3,13):
            p.bar((x,25.5,h),(x,25.5,h+.88),.054,GRAPHITE)
    p.sign("control",(-106.2,25.36),(-122.7,25.36),14.39,16.56)
    _podium(p)


def _podium(p):
    """2024 video wall, round balcony and starter's perch above pit lane."""
    x,d = -115.88,14.08
    top = 6.03
    angles = np.linspace(0,math.tau,37)
    ring = [(x+5.68*math.cos(t),d+4.74*math.sin(t)) for t in angles[:-1]]
    for i,(a,c) in enumerate(zip(ring,ring[1:]+ring[:1])):
        for h in (top,top-.82):
            p.b["shell"].add([p(x,d,h),p(*c,h),p(*a,h)],(0,1,2),SILVER if h==top else GRAPHITE)
        p.wall(a,c,top-.82,top,"#263543")
        for h in (top-.8,top-.04):
            p.bar((*a,h),(*c,h),.075,WHITE)
        if i not in (7,8,9,10,26,27):
            for h in (top+.47,top+.99):
                p.bar((*a,h),(*c,h),.038,SILVER)
            p.bar((*a,top),(*a,top+.99),.045,SILVER)
    for a,c,r in ((18.47,26.97,1.23),(6.56,9.43,.68)):
        p.slab([(x-r,a),(x+r,a),(x+r,c),(x-r,c)],top-.015,GRAPHITE,.72)
        for v in (x-r,x+r):
            p.bar((v,a,top+.9),(v,c,top+.9),.064,SILVER)
            for z in np.linspace(a,c,5):
                p.bar((v,z,top),(v,z,top+.9),.052,SILVER)
    # Inclined braces remain on the wall-side shoulder. No posts in the
    # 7.5 m fast lane. The soffit is 5.21 m above the local pit gradient.
    for s in (-1,1):
        p.bar((x+s*1.12,9.39,-.4),(x+s*3.03,9.94,5.35),.48,WHITE,.72)
    # The 2024 screen is oblique to the wall, facing the start line.
    # IGN image ties the panel to the south side of the round platform.
    def screen(u,v,h):
        return x-1.86+.422*u+.907*v,d+.86+.907*u-.422*v,h
    p.bar(screen(-4.1,0,top+2.42),screen(4.1,0,top+2.42),1.04,WHITE,4.84)
    a,c = [screen(u,.545,0)[:2] for u in (-3.82,3.82)]
    p.wall(a,c,top+.32,top+4.52,"#232e37")
    a,c = [screen(u,.578,0)[:2] for u in (3.62,-3.62)]
    p.sign("port",a,c,top+1.49,top+3.26)
    for j,height in enumerate((.47,.74,.28)):
        p.bar(screen(-2.27+j*1.54,2.38,top+height/2),screen(-.8+j*1.54,2.38,top+height/2),
              1.15,BLUE,height)


def _walkways(p):
    """Four covered stairs spanning the rear alley, with an open ground level."""
    back = _edges(-81.4,155.8,44.78,42.02)
    for x in STAIRS:
        a,c = back(x)-.3,back(x)+21.24
        l,r = x-3.23,x+3.23
        roof = _edges(a,c,14.12,10.45)
        for d in (a,c):
            p.bar((l,d,roof(d)),(r,d,roof(d)),.29,WHITE,.35)
        for u in (l,r):
            p.bar((u,a,roof(a)-.12),(u,c,roof(c)-.12),.22,WHITE,.27)
            p.bar((u,a,roof(a)-3.66),(u,c,roof(c)-3.66),.29,GRAPHITE,.61)
            for z in np.linspace(a,c,9):
                p.bar((u,z,roof(z)-3.7),(u,z,roof(z)),.12,SILVER)
            p.b["glass"].quad(p(u,a,roof(a)-3.46),p(u,a,roof(a)-.14),
                              p(u,c,roof(c)-.14),p(u,c,roof(c)-3.46),"#b9c9d1",
                              ((0,.5),(0,0),(2,0),(2,.5)))
        for delta in (0,-3.84):
            p.b["shell"].quad(p(l,a,roof(a)+delta),p(l,c,roof(c)+delta),
                              p(r,c,roof(c)+delta),p(r,a,roof(a)+delta),WHITE if not delta else GRAPHITE)
        tower = [(x-4.48,c),(x+4.48,c),(x+4.48,c+9.1),(x-4.48,c+9.1)]
        for u,v in zip(tower,tower[1:]+tower[:1]):
            p.wall(u,v,-.86,10.35,"#c6c8c3","ribs",((0,3),(0,0),(2,0),(2,3)))
            for h in (3.5,6.6,10.3):
                p.bar((*u,h),(*v,h),.27,GRAPHITE,.22)
        p.slab(tower,10.41,"#a4abaf",.16)


def _terrace(p,key,stands):
    """Elevate both Blender treads and exported seats on the same datum."""
    import stands as seating
    _,a,c,da,dc,depth,lift,rise,front_h,back_h = TIERS[key]
    s = 1 if key==34 else -1
    front = _edges(a,c,da,dc)
    if key==18:
        # The two ACO end towers occupy the sides of this footprint.
        a,c = 72.1,115.2
    shift = .36 if key==34 else 0
    f = np.array([p.xy(x,front(x)+s*shift) for x in (a,c)])
    rear = f+p.axis[:,1]*s*depth
    rows = math.floor((depth-.4)/seating.PITCH)
    local = copy(p.site)
    local.height = lambda xy: p.floor(xy)+lift
    local.ground = copy(p.site.ground)
    local.ground.upper = local.height
    if key==34:
        # Keep the foundation fit on the podium slab. The surveyed ground
        # and its triangles must remain untouched for pit and crowd exports.
        local.ground.h = local.ground.h+lift
    batches = [p.b[k] for k in ("seat","shell","steel","shell")]
    n = len(stands)
    seating.generate(local,{"source":f"OSM T{key}, IGN, ACO","roof":"none","height":1.5+rows*rise},
                     seating.resample_pairs(f,rear),batches,stands)
    if len(stands)!=n+1:
        raise ValueError(f"T{key} seating lost")
    stands[-1]["roof"] = True
    # Carry the front rail on an actual plinth. The masked T34 retaining
    # wall starts behind the glass, entirely above the workshop level.
    pitch = max(3,round((c-a)/(10.35 if key==34 else 7.8)))
    xs = np.linspace(a,c,pitch+1)
    rear_d = lambda x: front(x)+s*(shift+rows*seating.PITCH)
    cap = "#b43e3e" if key in (18,19,20,21) else ("#f0f3f1" if key==34 else BLUE)
    for x,y in zip(xs[:-1],xs[1:]):
        if key!=34:
            p.wall((x,front(x)+.25),(y,front(y)+.25),-1.6,lift+.61,"#c7c7bf")
            p.bar((x,front(x),-.85),(x,front(x),lift+.66),.34,WHITE,.76)
        p.bar((x,front(x)+s*shift,lift+1.66),(y,front(y)+s*shift,lift+1.66),.082,SILVER)
        p.bar((x,front(x)+s*shift,lift+.54),(y,front(y)+s*shift,lift+.54),.49,WHITE,.22)
    if key==18:
        _club(p,a,c,front,rear_d)
    # Close exposed concrete cheeks. Keep a gap under the demountable
    # northern stands, where the diagonal frame remains visible.
    if key>=17:
        for x in (a+.07,c-.07):
            f0 = front(x)+s*shift
            bottom = lift+.04 if key==34 else -.86
            tip = lift+.84
            p.b["shell"].quad(p(x,f0,bottom),p(x,f0,tip),
                              p(x,rear_d(x),tip+(rows-1)*rise),p(x,rear_d(x),bottom),WHITE)
    # Recessed seat backs on each tread. Leave the gangways clear.
    slices = stands[-1]["slices"]
    colour = "#e09e48" if key==34 else "#a4313f" if key==18 else "#3978a8"
    aisle = (c-a)/max(1,round((c-a)/16))
    for j in range(len(slices)-1):
        xa = a+(c-a)*j/(len(slices)-1)
        xb = a+(c-a)*(j+1)/(len(slices)-1)
        gap = int((xa-a+aisle*.5)/aisle)!=int((xb-a+aisle*.5)/aisle)
        intervals = [(xa+.035,xb-.035)]
        if gap:
            intervals = [(xa+.035,(xa+xb)/2-.62),((xa+xb)/2+.62,xb-.035)]
        for row in range(rows):
            offset = s*(shift+(row+.86)*seating.PITCH)
            base = lift+.74+row*rise
            for u,v in intervals:
                p.wall((u,front(u)+offset),(v,front(v)+offset),base-.015,base+.29,colour)
    # From the projected leading edge over the railing to the gutter.
    lead = 3.25 if key==34 else .54
    width = depth+lead+(.84 if key!=34 else 2.8)
    def roof(x,t):
        slope = (x-a)/(c-a)
        if key==34:
            # IGN MNH at the south and north ends has different height
            # relative to the rising pit lane. Ridge is left of mid-span.
            h = 21.35+.91*slope-5.0*(t-.427)**2
        else:
            h = front_h*(1-t)+back_h*t
        return (x,front(x)+s*(t*width-lead),h)
    parts = np.linspace(0,1,11 if key==34 else 3)
    cloth = ("#b8c2c7" if key==34 else "#79868e" if key==17 else "#f0f0ef")
    for x,y in zip(xs[:-1],xs[1:]):
        for u,v in zip(parts[:-1],parts[1:]):
            vertices = [p(*roof(x,u)),p(*roof(x,v)),p(*roof(y,v)),p(*roof(y,u))]
            uv = [((k-a)/8,j*width/7) for k,j in ((x,u),(x,v),(y,v),(y,u))]
            p.b["ribs"].quad(*vertices[::s],cloth,uv[::s])
        for t in (0,1):
            p.bar(roof(x,t),roof(y,t),.22,cap if not t else SILVER,.61 if not t else .31)
    for idx,x in enumerate(xs):
        # A lattice under the roof, tied to the rear columns. Keep the
        # lower chord above the top row even on the short T14–16 units.
        base = 9.76 if key==34 else -1.02
        h = roof(x,.93)[2]
        p.bar((x,rear_d(x)+s*.24,base),(x,rear_d(x)+s*.24,h-.12),.24,SILVER,.31)
        def chord(t,delta):
            u,v,r = roof(x,t)
            return (u,v,r-delta)
        ticks = np.linspace(0,1,11 if key==34 else 7)
        for j,(u,v) in enumerate(zip(ticks[:-1],ticks[1:])):
            thickness = .69 if key==34 else .46
            p.bar(chord(u,thickness),chord(v,thickness),.115,GRAPHITE)
            p.bar(chord(u,thickness if j%2 else .06),chord(v,.06 if j%2 else thickness),.079,GRAPHITE)
            if idx in (0,pitch):
                p.bar(chord(u,.09),chord(v,.09),.16,WHITE)
        if key!=18:
            p.bar((x,rear_d(x)+s*.24,h-1.44),chord(.57,.48),.17,GRAPHITE)
    sign_x = (a+c)*.5
    if key==34:
        for x in (-65,28,139):
            p.sign(100+key,(x+1.54,front(x+1.54)-.34),(x,front(x)-.34),9.38,10.48)
    else:
        p.sign(100+key,(sign_x-.84,front(sign_x-.84)+.46),
               (sign_x+.84,front(sign_x+.84)+.46),lift-.39,lift+.76)
    return (c-a)*width


def _club(p,a,c,front,back):
    """T18 upper ACO guest floors between two stepped end towers."""
    for x,y in ((62.,a),(c,124.1)):
        f,r = front,back
        # The 1 m MNH separates the flat 15 m rear and the taller glazed
        # turrets at each end of the higher centre section.
        for u,v in ((x,y),(y,x)):
            p.wall((u,f(u)),(u,r(u)),-1.7,15.1,"#d4d7d4","ribs",
                   ((0,3),(0,0),(5,0),(5,3)))
            p.wall((u,f(u)),(u,f(u)-11.8),15.1,18.43,WHITE)
            for h in (3.17,7.3,11.05,15.06,18.28):
                p.bar((u,f(u),h),(u,f(u)-(11.8 if h>15.1 else 20.8),h),.20,WHITE,.26)
        p.wall((y,r(y)),(x,r(x)),-1.7,15.1,"#b2bcc0")
        p.wall((y,f(y)-11.8),(x,f(x)-11.8),15.1,18.43,GRAPHITE)
        p.slab([(x,r(x)),(y,r(y)),(y,f(y)-11.8),(x,f(x)-11.8)],15.1,WHITE,.22)
        p.slab([(x,f(x)-11.8),(y,f(y)-11.8),(y,f(y)),(x,f(x))],18.49,WHITE,.31)
        p.wall((x,f(x)),(y,f(y)),-1.7,3.06,WHITE)
        for lo,hi in ((3.06,7.3),(7.3,11.05),(11.05,15.06),(15.06,18.32)):
            p.glass((x,f(x)),(y,f(y)),lo,hi)
            p.bar((x,f(x),lo),(y,f(y),lo),.62,WHITE,.43)
        for u in (x,(x+y)*.5,y):
            p.bar((u,f(u),-1.61),(u,f(u),18.33),.62,WHITE,.84)
    lo,hi = a,c
    p.slab([(lo,back(lo)),(hi,back(hi)),(hi,front(hi)),(lo,front(lo))],14.66,"#adb3b4",.45)
    for x in (lo,hi):
        p.wall((x,front(x)),(x,back(x)),14.58,18.96,WHITE)
        p.bar((x,front(x)+.11,-.83),(x,front(x)+.11,19.15),.65,WHITE,.91)
    p.wall((hi,back(hi)),(lo,back(lo)),14.6,20.36,GRAPHITE)
    p.wall((lo,front(lo)),(hi,front(hi)),14.65,15.95,"#952935")
    p.sign("aco",(lo+11,front(lo+11)+.04),(hi-11,front(hi-11)+.04),14.67,15.90)
    for x,y in zip(np.linspace(lo,hi,13)[:-1],np.linspace(lo,hi,13)[1:]):
        p.glass((x,front(x)),(y,front(y)),15.95,19.36)
        p.bar((x,front(x),15.94),(x,front(x),19.36),.16,WHITE)
        p.bar((x,front(x),16.01),(y,front(y),16.01),.68,WHITE,.18)


def build(site,layer,stats,stands):
    """After architecture and stands, before roadside.build."""
    if site.id != 3:
        return []
    from blender_mesh import Batch
    b = {
        "shell":Batch("lm-stone",roughness=.91),
        "seat":Batch("lm-tiers",roughness=.77),
        "steel":Batch("lm-truss",roughness=.56,metalness=.46),
        "ribs":Batch("lm-sheets",image="ribbed.png",repeat=True,roughness=.72,metalness=.28),
        "glass":Batch("lm-glass",image="lm-glass.png",repeat=True,roughness=.30,metalness=.30),
        "door":Batch("lm-shutters",image="garage.png",roughness=.74,metalness=.18),
        "enamel":Batch("lm-enamel",image="lm-signs.png",roughness=.56),
        "pavement":Batch("lm-hardstand",image="lm-apron.png",repeat=True,roughness=.91,
                         group="road",shadow=False),
        "paint":Batch("lm-pit-stripe",roughness=.86,group="road",shadow=False),
    }
    p = _Frame(site,b)
    _pitwall(p)
    _hardstand(p)
    bays = _garages(p)
    _control(p)
    _walkways(p)
    area = sum(_terrace(p,key,stands) for key in TIERS)
    stats["standFootprints"] += len(TIERS)
    stats["sectors"] = len(stands)
    stats["modelledSeats"] = sum(s["seats"] for s in stands)
    stats["buildings"] += len(BLOCKS)+1+len(STAIRS)
    stats["garages"] += len(BLOCKS)
    meshes = [q.finish(site,layer) for q in b.values() if q.verts]
    stats["leMans"] = dict(garageOpenings=bays,temporary=2,pitLaneJoinM=round(site.lm.gap,3),
        registeredStands=len(TIERS),coveredM2=round(area),t34=stands[-1]["id"],
        t34Rows=stands[-1]["rows"],traverses=len(STAIRS),podiumSoffitM=5.21,
        triangles=sum(q["triangles"] for q in meshes),sources=SOURCES,
        limitations="Race configuration with modular garages and the 2024 podium. "
                    "Roof profiles and footprints follow IGN and OSM. Storey levels, individual openings, "
                    "plaque numbering, colours, T16 roof, truss spacing and internal stairs are estimated. "
                    "Seat counts describe model capacity, not ticket allocations.")
    return meshes
