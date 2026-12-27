"""SRS §7.2 RF-3D-02/03/04, RNF-02/03/07. South Australian paddocks.

Register architecture on the existing local survey. The Adelaide event
traces are approximate. At Tailem Bend the relative garage, hotel and
control positions come from the paddock diagram, fitted to the in-game
Overture T-plan. All finishes and signs are drawn here. No reference photo
or commercial livery is embedded. Keep the normal stand/crowd pipeline.
"""
import math
import numpy as np
from shapely.geometry import LineString, Point, Polygon

SOURCES = {
    6: [
        # Victoria Park slab and modern grid, visual control only.
        "https://gis.cityofadelaide.com.au/image/rest/services/Aerial_Imagery/AERIAL_2025_05_WGS84_PUBLIC/ImageServer",
        "https://meetings.cityofadelaide.com.au/documents/s7150/Representation%20-%20Adelaide%20500.pdf#page=10",
        # HTS event structure, 40 shutter bays, curved air-filled membrane.
        "https://intentsmag.com/2009/08/01/unique-structure-built-for-australian-sporting-event/",
        "https://www.iedm.com.au/projects/500-adelaide-v8-supercar-event",
        "https://speedcafe.com/adelaide-500-pit-building-put-up-for-sale/",
        # Overall view and close views of the suites and pit exit.
        "https://assets.adelaide500.com.au/app/uploads/2024/09/23143940/VAILO-Adelaide-500-2024-Shared-Hospitality-Brochure-Version-23.09.pdf#page=2",
        "https://assets.adelaide500.com.au/app/uploads/2024/11/18110932/3076_WDMStudio_ADL500_2025_ExclusiveCorporatePackages_A4_v3.0.pdf#page=4",
    ],
    8: [
        # Plan view, architectural briefs, on-site cladding and glazing.
        "https://app-cdn.sportity.com/350b5e5f-3fa1-4653-8487-2a2b92cded75/abe177f3-e989-47ca-a27d-a641504b95f8_01_The%20Bend%20Paddock%20Overview_20221018-3.pdf",
        "https://www.rydges.com/accommodation/adelaide-sa/rydges-pit-lane-hotel/wp-content/uploads/sites/53/2020/04/Floor-Plans-Function-Spaces-Rydges-Pit-Lane-Hotel.pdf",
        "https://www.cycleonline.com.au/2017/02/06/construction-starts-bends-permanent-pit-building/",
        "https://steelselect.com.au/projects/askin-bend-motorsport-park",
        "https://www.thebend.com.au/rydges-pit-lane-hotel",
        "https://supercars.thebend.com.au/tickets/",
    ],
}

CHALK, ALLOY, STEEL, DARK = "#f3f1e9", "#c3cac9", "#676e70", "#343b3e"
WOODLAND, CONCRETE = "#494b46", "#d0cfc5"
UV = ((0,1),(1,1),(1,0),(0,0))


def prepare(site):
    """Call after the terrain pass and before architecture.build.

    The colour and roof of a named stand are customised below. Suppress the
    flat proxy canopy but retain its surveyed tread edges and crowd records.
    """
    if site.id not in SOURCES:
        return
    features=site.context["features"]
    if site.id==6:
        names={"Pit building "+suffix:suffix for suffix in ("south","central","north")}
        for f in features:
            if f["kind"]=="building" and f.get("name") in names:
                f["sa_model"]=names[f["name"]]
            if f["kind"]=="grandstand" and (f.get("name") or "").startswith("Barry Sheene "):
                f["roof"]="none"
    else:
        # Match the T footprint spatially, independent of feature order or
        # any future renumbering of the Overture building.
        q=site.frames[0,:2]
        for f in features:
            if f["kind"] not in ("building","canopy") or len(f["points"])<3:
                continue
            poly=Polygon(f["points"])
            if poly.distance(Point(q))<30 and 5100<poly.area<8400 and 680<poly.length<785:
                f["sa_model"]="bend"
        plan=next(f for f in features if f.get("sa_model")=="bend")
        # A long Overture pit wall straddles the 7.82 m road keep-out.
        # Fit only the grid-side run outside it, leaving the other barriers.
        for f in features:
            if f["kind"]!="barrier" or f.get("sub")!="wall" or f.get("saAligned"):
                continue
            line=LineString(f["points"])
            if not (380<line.length<410 and line.distance(Point(q))<9):
                continue
            pts=[]
            for xz in line.segmentize(7).coords:
                s=site.track.project(Point(xz))
                p=np.asarray(site.track.interpolate(s).coords[0])
                u=np.asarray(xz)-p
                pts.append((p+u*max(1,8.2/np.linalg.norm(u))).round(3).tolist())
            if LineString(pts).distance(site.track)<8.05:
                raise ValueError("Check The Bend pit-wall offset")
            f.update(points=pts,saAligned=True)
            # Photographs from the pit balcony show the open mesh above it.
            features.append(dict(kind="barrier",sub="fence",points=pts,height=3.05,
                                 source="The Bend pit photographs / Overture alignment"))
            break
        stem=Polygon(plan["points"])
        for f in features:
            if f["kind"]=="canopy":
                poly=Polygon(f["points"])
                if poly.distance(stem)<.5 and 62<poly.area<85:
                    f["sa_model"]="porch"


def _textures(site):
    """Generate the enamel atlas, sealed tinted glazing and paved surfaces."""
    from atlasgeo import cv
    rng=np.random.default_rng(60908)
    def write(name,rgb):
        if not cv.imwrite(str(site.path/(name+".png")),np.clip(rgb[:,:,::-1],0,255).astype("u1")):
            raise OSError("South Australia material "+name)

    image=np.zeros((1024,1024,3),float)
    def enamel(text,x,y,w,h,tint,colour=(248,248,245),margin=.13):
        panel=image[y:y+h,x:x+w]
        panel[:]=tint
        panel[[1,-2]]*=.77
        font=cv.FONT_HERSHEY_DUPLEX
        (tw,th),_=cv.getTextSize(text,font,3,7)
        stroke=np.zeros((th+14,tw+14),np.uint8)
        cv.putText(stroke,text,(7,th+6),font,3,255,7,cv.LINE_AA)
        a,b=round(w*margin),round(h*.18)
        mask=cv.resize(stroke,(w-2*a,h-2*b),interpolation=cv.INTER_AREA)[:,:,None]/255.
        panel[b:h-b,a:w-a]+=mask*(colour-panel[b:h-b,a:w-a])

    for i,(label,bg) in enumerate((
        ("ADELAIDE",(198,38,43)),("ADELAIDE",(45,49,56)),
        ("THE BEND",(41,44,47)),("WELCOME CENTRE",(63,66,64)),
        ("RACE CONTROL",(55,60,61)),("PIT LANE",(33,42,49)),
    )):
        enamel(label,0,i*96,1024,96,bg)
    for i in range(40):
        enamel(f"{i+1:02}",(i%8)*128,576+(i//8)*88,128,88,(39,44,48),margin=.21)
    write("sa-enamel",image+rng.normal(0,1.3,(1024,1024,1)))
    y,x=np.mgrid[:256,:512]
    # The long window wall is broken by metal joint seals and a cool
    # horizon. Unequal blind heights break up the reflection at bay scale.
    col=x//128
    glass=(.66+.25*np.sin(y*.016)+.22*np.tanh((133-y+5*np.sin(x*.024))*.09)
           +.05*np.cos(x*.023+y*.016)-.28*np.exp(-y/22))
    glass[(((x+18)%128)<28)&(col!=3)]*=.79
    pane=glass[:,:,None]*[79,107,125]
    pane[(x%128<4)|(y<5)|(y>250)]=[36,44,50]
    pane[(x%128==4)|(y==6)]=[187,199,200]
    write("sa-glass",pane+rng.normal(0,.92,(256,512,1)))
    stone=(235-24*(x%256==0)-22*(y==0)+rng.normal(0,6.7,x.shape)
           +4*np.cos(x*np.pi/128)*np.sin(y*np.pi/64))
    stone[rng.random(x.shape)<.006]-=29
    write("sa-paving",np.repeat(stone[:,:,None],3,axis=2))
    if site.id==6:
        # Inflated white shade panels with raised longitudinal seams.
        fabric=(.99-.14*np.exp(-np.minimum(x,511-x)/19)-.18*np.exp(-np.minimum(y,255-y)/14)
                +.015*np.cos(2*np.pi*x/512)+.005*np.sin(.52*x))
        fabric[(x==8)|(x==503)]*=.89
        write("sa-membrane",fabric[:,:,None]*[241,241,236]+rng.normal(0,1.5,(256,512,1)))


def _label_uv(slot):
    if slot>=6:
        x,y,w,h=((slot-6)%8)*128,576+((slot-6)//8)*88,128,88
    else:
        x,y,w,h=0,slot*96,1024,96
    return tuple(((x+3+a*(w-6))/1024,(y+3+b*(h-6))/1024) for a,b in UV)


class _Plot:
    """Frontage station x, depth z and height above the local grade."""
    def __init__(self,site,b,front,end,back):
        self.b=b
        self.o=np.asarray(front)
        self.w=math.dist(front,end)
        self.t=(np.asarray(end)-self.o)/self.w
        self.n=np.array([-self.t[1],self.t[0]])
        self.d=float((np.array(back)-self.o)@self.n)
        if self.d<0:
            self.n*=-1
            self.d*=-1
        self.samples=np.linspace(0,self.w,math.ceil(self.w/8)+1)
        self.grade=site.height(self.o+self.samples[:,None]*self.t+self.n*3)


    def __call__(self,x,z,h):
        return (*(self.o+x*self.t+z*self.n),float(np.interp(x,self.samples,self.grade))+h)

    def bar(self,a,c,width,tint=ALLOY,depth=None):
        self.b["steel"].beam(self(*a),self(*c),width,tint,depth)

    def face(self,a,c,z,h,y,tint,kind="base",uv=None):
        self.b[kind].quad(self(a,z,h),self(c,z,h),self(c,z,y),self(a,z,y),tint,uv)

    def slab(self,a,c,z1,z2,h,y,tint,roof=None):
        loop=((a,z1),(c,z1),(c,z2),(a,z2))
        mesh=self.b["base"]
        for i,k in enumerate(loop):
            j=loop[i-1]
            mesh.quad(self(*j,h),self(*j,y),self(*k,y),self(*k,h),tint)
        mesh.quad(*(self(*s,y) for s in reversed(loop)),roof or tint)
        mesh.quad(*(self(*s,h) for s in loop),tint)

    def panes(self,a,c,z,h,y,tilt=0,shade="#fafbff"):
        repeat=max(1,round(abs(c-a)/6.7))
        self.b["glass"].quad(self(a,z,h),self(c,z,h),self(c,z+tilt,y),self(a,z+tilt,y),
                             shade,((0,1),(repeat,1),(repeat,0),(0,0)))

    def sign(self,a,c,z,h,y,slot,rear=False):
        if (self.t[0]*self.n[1]-self.t[1]*self.n[0]>0)!=rear:
            a,c=c,a
        self.face(a,c,z,h,y,"#ffffff","enamel",_label_uv(slot))

    def rail(self,a,c,z,h,glass=False):
        self.bar((a,z,h+.99),(c,z,h+.99),.064)
        if glass:
            self.panes(a,c,z,h+.05,h+.96,shade="#c7ddde")
            self.bar((a,z,h+.11),(c,z,h+.11),.056,STEEL)
        else:
            self.bar((a,z,h+.46),(c,z,h+.46),.044)
        for x in np.linspace(a,c,max(2,math.ceil((c-a)/2.12)+1)):
            self.bar((x,z,h),(x,z,h+1.01),.05)

    def garage(self,a,c,z,end,number):
        """Recessed steel shutters alternate with open lit maintenance bays."""
        mesh=self.b["base"]
        frame=(c-a)*.045
        opening=3.07
        self.face(a,c,z,opening,3.8,CONCRETE)
        mid=(a+c)*.5
        self.sign(mid-.43,mid+.43,z-.045,3.14,3.60,5+number)
        self.slab(a,a+frame,z,z+.43,-.74,opening,CONCRETE)
        self.slab(c-frame,c,z,z+.43,-.74,opening,CONCRETE)
        # One divider on either side of the opening. The reveals sit
        # inside the concrete portals, with the roller tucked above.
        for x in (a+frame,c-frame):
            mesh.quad(self(x,z+.43,-.7),self(x,end,-.7),self(x,end,opening),
                      self(x,z+.43,opening),"#767e82")
        self.face(a,c,end,-1.15,3.79,"#c7c9c4","door",UV)
        if number%7 in (0,1,5):
            self.face(a+frame,c-frame,z+.35,-.65,opening,"#e7e8e5","door",UV)
        else:
            self.face(a+frame,c-frame,end-.09,-.45,3.07,"#31393c")
            self.face(a+frame,c-frame,end-.15,.83,1.11,"#777c7e")
            self.bar((a+frame,z+.73,2.88),(c-frame,z+.73,2.88),.29,ALLOY,.32)
            for x in (a+1.2,c-1.2):
                self.bar((x,z+1.4,2.97),(x,end-1.2,2.97),.099,CHALK)
            mesh.quad(self(a,z,opening),self(a,end,opening),self(c,end,opening),
                      self(c,z,opening),"#616364")
            mesh.quad(self(a+frame,z,.067),self(c-frame,z,.067),self(c-frame,end,.067),
                      self(a+frame,end,.067),"#676d70")
            self.face(a+frame,c-frame,z,-.75,.067,"#9f9e96")


def _apron(site,b,p,threshold,rear_service=None):
    """Connect doors straight to the surveyed pit lane. Each strip follows
    the terrain, leaving the road and the rear service route unobstructed.
    """
    lane=LineString(next(f["points"] for f in site.context["features"]
                         if f["kind"]=="pit" and f.get("name")=="Pit Lane"))
    samples=np.linspace(0,p.w,math.ceil(p.w/2.2)+1)
    def offset(line,x):
        start=p.o+p.t*x
        hit=line.interpolate(line.project(Point(start)))
        return np.dot(np.array(hit.coords[0])-start,p.n)
    lo=np.array([offset(lane,x)+3.74 for x in samples])
    hi=np.full_like(lo,threshold+.06)
    def path(d):
        xz=p.o+p.t*samples[:,None]+p.n*d[:,None]
        return np.column_stack([xz,site.ground.upper(xz)+.037])
    def strip(d1,d2,tint):
        start,end=path(d1),path(d2)
        for k in range(len(start)-1):
            u,v=samples[k:k+2]/7.2
            s,t=d1[k:k+2]/3.6
            a,c=d2[k:k+2]/3.6
            b["paving"].quad(start[k],start[k+1],end[k+1],end[k],tint,((u,s),(v,t),(v,c),(u,a)))
    if site.id==8:
        strip(lo,lo+.09,CHALK)
        strip(lo+.09,lo+.47,"#bb3a3b")
        strip(lo+.47,lo+.56,CHALK)
        lo+=.56
    if np.min(hi-lo)<.08:
        raise ValueError(f"{site.id} — check pit surface at doors")
    strip(lo,hi,"#bbb7ac" if site.id==8 else "#9d9c99")
    if rear_service is not None:
        a=np.full_like(lo,p.d-.02)
        c=np.array([offset(rear_service,x)-2.22 for x in samples])
        for k in range(6):
            strip(a+(c-a)*k/6,a+(c-a)*(k+1)/6,"#878682")


def _fabric(p,start,end,near,far,eave,rise,fall,truss=False):
    """Segmented barrel vault with an aluminium bow at every fabric joint."""
    width=far-near
    segments=10
    count=max(1,round((end-start)/(9.5 if truss else 5.1)))
    stations=np.linspace(start,end,count+1)
    def edge(x,k):
        f=k/segments
        return x,near+f*width,eave+4*rise*f*(1-f)+fall*f
    for i,x in enumerate(stations):
        for j in range(segments):
            a,c=edge(x,j),edge(x,j+1)
            p.bar(a,c,.105 if truss else .074,ALLOY,.14)
            if i:
                y=stations[i-1]
                hi,lo=j/segments,(j+1)/segments
                p.b["roof"].quad(p(*edge(y,j)),p(*edge(y,j+1)),p(*c),p(*a),
                                 "#fdfcf9",((0,hi),(0,lo),(1,lo),(1,hi)))
            if truss:
                # The bottom chord and the alternating web are separate members.
                h=eave-.8+fall*j/segments
                u,v=(x,a[1],h),(x,c[1],h+fall/segments)
                p.bar(u,v,.085)
                p.bar(a if j%2 else u,v if j%2 else c,.063)
        if truss:
            for z,h in ((near+.67,eave-.78),(far-.76,eave+fall-.78)):
                p.bar((x,z,-.75),(x,z,h),.147)
                p.bar((x,z,h-1.42),(x,z+(2 if z<0 else -2),h),.104)
        if i:
            for z,h in ((near,eave),(far,eave+fall)):
                p.bar((stations[i-1],z,h-.07),(x,z,h-.07),.19,ALLOY,.18)


def _pavilion(site,b,parts):
    """Forty HTS portals in three registered sections, with two distinct
    balcony treatments. The southern and central decks look over the grid.
    The lower dark unit and open railings face the pit exit.
    """
    used=0
    for section,count in (("south",13),("central",14),("north",13)):
        q=np.array(parts[section]["points"])
        p=_Plot(site,b,q[1],q[0],q[2])
        w,d=p.w,p.d
        route=min((LineString(f["points"]) for f in site.context["features"]
                   if f["kind"]=="service" and len(f["points"])>1),
                  key=lambda line:line.distance(Point(p(w/2,d+11,0)[:2])))
        _apron(site,b,p,1.30,route)
        levels=1 if section=="north" else 2
        eave=3.82+3.26*levels
        for i in range(count):
            a,c=w*i/count,w*(i+1)/count
            used+=1
            p.garage(a,c,1.30,d,used)
            for k in range(levels):
                h=3.82+k*3.26
                # Covered external balcony with the red Adelaide enamel
                # fascia, upright glazing on level one, canted on level two.
                p.slab(a,c,0,d,h-.13,h+.14,ALLOY,"#93979a")
                p.panes(a,c,2.52,h+.14,h+3.19,-.32*k)
                p.panes(a,c,d,h+.46,h+2.67,shade="#c3c6c6")
                p.face(a,c,d,h+.14,h+.46,CHALK)
                p.face(a,c,d,h+2.67,h+3.30,CHALK)
                p.bar((a,2.5,h),(a,2.5-.32*k,h+3.21),.09,ALLOY)
                p.rail(a,c,.18,h+.14)
                p.bar((a,.56,h),(a,.56,h+3.28),.125,STEEL)
                if levels==2:
                    p.sign(a,c,-.03,h+.04,h+.79,0)
                else:
                    p.face(a,c,-.025,h-.12,h+.25,DARK)
            p.bar((a,0,3.55),(a,1.46,3.55),.14,STEEL,.23)
            if i%2==0:
                p.bar((a,.57,3.1),(a,1.35,3.53),.098,STEEL)
        for x in (0,w):
            b["base"].quad(p(x,1.30,-.91),p(x,d,-.91),p(x,d,3.79),p(x,1.30,3.79),CHALK)
            p.bar((x,.56,3.72),(x,.56,eave),.16,STEEL)
            for k in range(levels):
                h=3.96+k*3.26
                b["glass"].quad(p(x,2.5,h),p(x,d,h),p(x,d,h+3.12),p(x,2.5,h+3.12),
                                "#d5d7d9",((0,1),(3,1),(3,0),(0,0)))
                p.bar((x,.02,h+1.01),(x,2.54,h+1.01),.076)
        _fabric(p,0,w,-.66,d+.45,eave,.86,.04)
        if section=="south":
            # Hairpin-facing end of the split-level suite.
            p.slab(-3.64,-.03,1.29,d,-.86,3.98,DARK,"#7f8484")
            b["glass"].quad(p(-.05,2.52,4.12),p(-.05,d-.7,4.12),
                            p(-.05,d-.7,6.83),p(-.05,2.52,6.83),CHALK,((0,1),(3,1),(3,0),(0,0)))
            for z in np.linspace(1.34,d-.05,9):
                p.bar((-3.55,z,3.97),(-3.55,z,5.02),.073)
            for h in (4.38,4.98):
                p.bar((-3.55,1.3,h),(-3.55,d,h),.064)
            b["enamel"].quad(p(-3.66,1.69,1.28),p(-3.66,d-.41,1.28),
                             p(-3.66,d-.41,3.49),p(-3.66,1.69,3.49),"#ffffff",_label_uv(1))
        # Rear services seen in the event aerial. Pod size and stairs
        # are estimated from the adjacent 5 m spans of the pavilion.
        if levels==2:
            for a,height in ((.14*w,6.69),(.50*w,9.3),(.77*w,6.71)):
                p.slab(a,a+8.8,d+.03,d+5.33,3.29,height,"#c0c6c9",CHALK)
                p.panes(a+.04,a+8.76,d+5.34,4.14,5.81)
                for x in (a+.33,a+8.43):
                    p.bar((x,d+4.94,-.66),(x,d+4.94,3.46),.22,STEEL)
                    p.bar((x,d+.28,.08),(x,d+4.94,3.46),.11,STEEL)
            for j in range(21):
                height=(j+1)*3.95/21
                p.slab(w*.32+j*.29,w*.32+(j+1)*.29,d+.03,d+1.62,
                       height-.21,height,"#a3abb0")
            for z in (d+.03,d+1.62):
                p.bar((w*.32,z,1.02),(w*.32+6.11,z,4.96),.092)
                p.bar((w*.32,z,-.09),(w*.32+6.11,z,3.82),.19,STEEL)
    return used


def _welcome(p,lo,hi,rear,porch):
    """Folded, charcoal-clad entrance elevation with a recessed glazed lobby."""
    b=p.b
    for x in (lo,hi):
        b["ribs"].quad(p(x,16.75,-1.05),p(x,rear,-1.05),p(x,rear,8.05),
                       p(x,16.75,8.05),"#595b58",((0,1),(4,1),(4,0),(0,0)))
    p.slab(lo,hi,16.64,rear,7.99,8.22,WOODLAND,"#949591")
    p.panes(lo,hi,rear-.16,.19,6.85)
    p.face(lo,hi,rear-.16,-.98,.19,CONCRETE)
    p.face(lo,hi,rear-.10,4.27,8.03,"#454846")
    # Two asymmetric bindings. Their diagonal shadow lines are a distinctive
    # part of the Welcome Centre entrance in the facade manufacturer's photos.
    for x,s in ((lo,1),(hi,-1)):
        pts=((x,-.71),(x+s*.26,8.24),(x+s*6.28,8.24),(x+s*.64,-.71))
        b["ribs"].quad(*(p(u,rear+.04,y) for u,y in pts),"#5d605c",
                       ((0,1),(0,0),(1.2,0),(.13,1)))
        p.bar((x+s*.64,rear+.10,.02),(x+s*6.28,rear+.10,8.24),.32,WOODLAND,.57)
    p.bar((lo,rear+.14,8.06),(hi,rear+.14,8.06),.46,WOODLAND,.51)
    b["base"].add((p(hi-5.67,rear,7.69),p(hi-19.32,rear,7.69),
                   p(hi-5.67,rear,6.41)),(0,1,2),"#ac2d33")
    p.sign(hi-20.2,hi-6.0,rear+.03,5.48,6.49,3,rear=True)
    for x in np.linspace(lo+5,hi-5,10):
        p.bar((x,rear-.10,.14),(x,rear-.10,4.28),.095)
    a,c,far=porch
    p.slab(a,c,rear-.14,far,3.98,4.37,CHALK)
    p.bar((a+.5,far-.55,.04),(a+2.01,far-.55,4.17),.25,"#b98747")
    p.bar((c-.51,far-.55,.04),(c-.51,far-.55,4.17),.25,CHALK)
    for j in range(3):
        p.slab(a-.43,c+.35,rear-.18,far+.11-j*.34,j*.13-.34,j*.13+.11,CONCRETE)
    p.bar((a-.08,far-.02,1.02),(a-.08,rear,1.41),.063)
    p.bar((c+.09,far-.02,1.02),(c+.09,rear,1.41),.063)


def _hotel(p,start,stop,depth):
    """Two rows of track-facing balconies above the function level."""
    b=p.b
    for h in (8,11.37):
        for a,c in zip(np.linspace(start,stop,37)[:-1],np.linspace(start,stop,37)[1:]):
            p.panes(a,c,.58,h+.07,h+2.72)
            p.face(a,c,.58,h+2.72,h+3.28,WOODLAND)
            p.bar((a,.51,h+.08),(a,.51,h+2.74),.085,ALLOY)
            p.slab(a,c,-.76,depth,h-.04,h+.13,CONCRETE)
            p.rail(a+.05,c-.05,-.65,h+.13,True)
            p.face(a,c,.51,h+2.94,h+3.12,"#303430")
            p.face(a,c,depth,h+.13,h+3.32,WOODLAND)
            if a<start+42 or a>stop-38:
                p.panes(a+.29,c-.29,depth+.029,h+.54,h+2.75,shade="#c9cac9")
        for x in (start,stop):
            b["glass"].quad(p(x,.58,h+.03),p(x,depth,h+.03),p(x,depth,h+2.76),
                            p(x,.58,h+2.76),CHALK,((0,1),(3,1),(3,0),(0,0)))
            b["base"].quad(p(x,.58,h+2.76),p(x,depth,h+2.76),p(x,depth,h+3.32),
                           p(x,.58,h+3.32),WOODLAND)
    p.slab(start-.16,stop+.16,.36,depth+.11,14.61,14.83,WOODLAND,"#bbb7ab")
    p.rail(start,stop,.43,14.84,True)
    p.rail(start,stop,depth,14.84,True)
    for x in (start+6,start+29,stop-29,stop-10):
        p.slab(x,x+5.68,depth-4.9,depth-.67,14.72,16.34,"#676c67")
        p.face(x+.2,x+5.48,depth-4.93,15.11,15.94,DARK)
        for h in (15.27,15.49,15.71):
            p.bar((x+.2,depth-4.95,h),(x+5.48,depth-4.95,h),.063,STEEL)


def _bend(site,b,parts):
    """Fit the four numbered door runs to the 2022 Motorsport Australia plan.

    The diagram's left is north. A local x-coordinate increases towards
    race control. Normalise along the observed footprint. The building is
    variously described as 300 or 320 metres in print. The mapped elevation
    is 302.65 m long, so it remains the source of longitudinal registration.
    """
    poly=Polygon(parts["bend"]["points"])
    q=site.frames[0,:2]
    n=site.frames[0,3:5]
    t=np.array([n[1],-n[0]])
    verts=np.asarray(poly.exterior.coords)[:-1]
    near=verts[(verts-q)@n>-19]
    p=_Plot(site,b,near[np.argmax((near-q)@t)],near[np.argmin((near-q)@t)],poly.centroid.coords[0])
    def local(points):
        return (np.asarray(points)-p.o)@np.column_stack([p.t,p.n])
    stem=local(verts)
    ends=stem[stem[:,1]>41]
    if len(ends)<2 or not 297<p.w<312:
        raise ValueError("Check The Bend T-plan and longitudinal baseline")
    lo,hi=ends[:,0].min(),ends[:,0].max()
    back=ends[:,1].mean()
    canopy=local(parts["porch"]["points"])
    porch=(canopy[:,0].min(),canopy[:,0].max(),canopy[:,1].max())
    def x(pixel):
        # 1320px reference frame. The 2022 plan and the stem corners
        # agree to within one service bay. Keep actual mapped rear limits.
        return (pixel-245)*p.w/746
    def depth(station):
        return 16.83 if station<lo else 20.60
    # A 12 m garage box is set back under the eave to leave a continuous
    # pit lane. Draw a full-depth rear to the control-side bays.
    _apron(site,b,p,4.57)
    garage=0
    prev=0
    for start,stop,count in ((264,478,14),(492,598,7),(695,776,5),(791,913,8)):
        a,c=x(start),x(stop)
        d=depth(a)
        if a>prev:
            p.slab(prev,a,4.57,d,-1.03,3.76,CONCRETE)
            if count==5:
                # The drivers' briefing room occupies the intervening span.
                p.panes(prev+.22,a-.26,4.53,.81,2.61)
                p.face(prev,a,4.55,2.64,3.74,WOODLAND)
                p.bar((prev,4.48,1.78),(a,4.48,1.78),.061,ALLOY)
                for u in np.linspace(a-7.6,a-.72,5):
                    # Hoops along the wall, out of the way of the crews.
                    p.bar((u-.6,4.42,.05),(u-.6,4.42,.99),.05)
                    p.bar((u-.6,4.42,.99),(u+.6,4.42,.99),.05)
                    p.bar((u+.6,4.42,.99),(u+.6,4.42,.05),.05)
            else:
                p.panes(prev+.41,a-.39,4.51,.01,2.93,shade="#b6c4cf")
        for j in range(count):
            u,v=a+(c-a)*j/count,a+(c-a)*(j+1)/count
            garage+=1
            p.garage(u,v,4.57,d,garage)
        prev=c
    # Ground floor control suite and return walls under the two end bays.
    p.slab(prev,p.w,4.57,20.60,-1.08,3.77,CONCRETE)
    p.panes(prev+.36,p.w-.35,4.53,.83,2.69)
    p.sign(prev+5.09,p.w-5.09,4.51,2.80,3.64,4)
    for u,d in ((0,16.83),(p.w,20.60)):
        b["base"].quad(p(u,4.57,-1.08),p(u,d,-1.08),p(u,d,3.84),p(u,4.57,3.84),CONCRETE)
        b["glass"].quad(p(u,1.51,3.85),p(u,d,3.85),p(u,d,7.96),p(u,1.51,7.96),
                        "#dededa",((0,1),(3,1),(3,0),(0,0)))
    # Long function suite with a glazed balcony and vent strip. The
    # stepped skyline leaves two open roof terraces beside the hotel.
    for a,c,d in ((0,lo,16.83),(lo,hi,20.60),(hi,p.w,20.60)):
        for u,v in zip(*_runs(a,c,8.2)):
            p.slab(u,v,.06,d,3.72,3.97,CONCRETE)
            p.slab(u,v,.03,d,7.74,8.01,CONCRETE,"#b4b5ad")
            p.rail(u,v,.14,3.97,True)
            p.panes(u,v,2.31,3.97,6.97)
            p.face(u,v,2.31,6.97,7.75,WOODLAND)
            mid=(u+v)*.5
            p.face(mid-1.10,mid+1.10,2.27,7.21,7.39,"#202420")
            p.bar((mid-.44,.09,7.51),(mid+.44,.09,7.51),.31,DARK,.43)
            if a!=lo:
                p.panes(u,v,d,3.92,6.79,shade="#cbcfd0")
                p.face(u,v,d,6.79,7.83,WOODLAND)
    _hotel(p,lo-47,hi+45,16.5)
    for a,c,d in ((0,lo-47,16.83),(hi+45,p.w,20.60)):
        p.rail(a,c,.17,8.02,True)
        p.slab(a+1.13,c-1.13,9.69,d-.4,8.01,11.76,WOODLAND)
        p.panes(a+2.13,c-2.13,9.65,8.72,10.48)
        centre=(a+c)*.5
        p.sign(centre-5.67,centre+5.67,9.58,10.69,11.61,2)
    _welcome(p,lo,hi,back,porch)
    # Vertical blade, antenna mast and two small lift overruns.
    p.slab(lo+1,lo+6,21.9,28.4,8.19,16.42,CONCRETE)
    p.slab(hi-10,hi-4,17.1,21.3,8.19,15.18,WOODLAND)
    p.bar((lo+3.5,23,16.39),(lo+3.5,23,19.74),.093,STEEL)
    p.bar((lo+2.5,23,18.64),(lo+4.5,23,18.64),.06,STEEL)
    return garage


def _runs(start,end,width):
    divisions=np.linspace(start,end,math.ceil((end-start)/width)+1)
    return divisions[:-1],divisions[1:]


def _seating(site,b,stands):
    """Retain the seats and sightlines from stands.py. Work in each actual
    cross section, including the slight skew and rise of the three sawhorse
    tribunes at The Bend. Backrests sit behind the live occupant positions.
    """
    from stands import CHAIR
    targets=[]
    for f in site.context["features"]:
        if f["kind"]!="grandstand":
            continue
        if site.id==6 and not (f.get("name") or "").startswith("Barry Sheene "):
            continue
        targets.append((f,Polygon(f["points"])))
    count=0
    covered=0.
    for stand in stands:
        slices=stand["slices"]
        def points(edge):
            return np.array([[s[edge][k] for k in ("x","z","y")] for s in slices])
        front,rear=points("f"),points("b")
        centre=Point((front[:,:2].mean(0)+rear[:,:2].mean(0))*.5)
        tag=next((f for f,poly in targets if poly.distance(centre)<.22),None)
        if not tag:
            continue
        count+=1
        p=_Plot(site,b,front[0,:2],front[-1,:2],rear[0,:2])
        station=(front[:,:2]-p.o)@p.t
        p.samples=station
        p.grade=front[:,2]
        width=p.w
        depth=rear[:,:2]-front[:,:2]
        length=np.linalg.norm(depth,axis=1)
        pitch=stand["profileStepM"]*2
        steps=stand["profile"]
        # Match the aisle cadence of the underlying tread model.
        spacing=width/max(1,round(width/16))
        colours=("#4183af","#245a85","#2c729f") if site.id==6 else ("#7b8182","#b0b4b1","#929a9d")
        for i in range(len(slices)-1):
            delta=station[i+1]-station[i]
            if delta<CHAIR:
                continue
            t=np.arange(CHAIR*.5,delta-.05,CHAIR)/delta
            edges=front[i,:2]+(front[i+1,:2]-front[i,:2])*t[:,None]
            normal=depth[i]+(depth[i+1]-depth[i])*t[:,None]
            normal/=np.linalg.norm(normal,axis=1)[:,None]
            floor=front[i,2]+(front[i+1,2]-front[i,2])*t
            aisle=int((station[i]+spacing*.5)/spacing)!=int((station[i+1]+spacing*.5)/spacing)
            for j in range(stand["rows"]):
                distance=(j+.86)*pitch
                if distance>min(length[i],length[i+1]):
                    break
                positions=edges+normal*distance
                # A continuous support beneath each bank, interrupted at stairs.
                for lo,hi in (((0,.5-.62/delta),(.5+.62/delta,1)) if aisle else ((0,1),)):
                    if hi<=lo:
                        continue
                    def support(r,y):
                        xyz=(front[i]*(1-r)+front[i+1]*r).copy()
                        u=depth[i]*(1-r)+depth[i+1]*r
                        xyz[:2]+=u*(distance-.17)/np.linalg.norm(u)
                        xyz[2]+=steps[2*j]+y
                        return xyz
                    b["seats"].quad(support(lo,0),support(hi,0),support(hi,.34),support(lo,.34),STEEL)
                for k,s in enumerate(t):
                    along=station[i]+s*delta
                    if aisle and abs(s-.5)*delta<.61:
                        continue
                    a,c=positions[k]-p.t*.218,positions[k]+p.t*.218
                    y=floor[k]+steps[2*j]+.34
                    shift=normal[k]*.051
                    shade=colours[(j//6+int(along/spacing))%3]
                    b["seats"].quad((*a,y),(*c,y),(*(c+shift),y+.34),(*(a+shift),y+.34),shade)
                    cushion=normal[k]*.39
                    b["seats"].quad((*a,y),(*(a-cushion),y-.02),(*(c-cushion),y-.02),(*c,y),shade)
        if site.id==6:
            # The event aerial shows a break between the southern canopy
            # and the longer northern shade, with uncovered seating below.
            a=8 if tag["name"]=="Barry Sheene D" else 0
            c=width-8 if tag["name"]=="Barry Sheene C" else width
            near,far=-1.52,p.d+1.36
            height=max(rear[:,2]-front[:,2])+3.47
            _fabric(p,a,c,near,far,height,.45,-.42,True)
            for u,v in zip(*_runs(a,c,8.52)):
                p.sign(u,v,near-.12,height-.81,height-.03,1)
            covered+=(c-a)*(far-near)
            stand["roof"]=True
        else:
            # Open steel bleachers. Terminate end rails at the height
            # of the highest tread, not at a fixed absolute altitude.
            for x,i in ((0,0),(width,-1)):
                high=rear[i,2]-front[i,2]
                for h in (.48,1.00):
                    p.bar((x,0,h),(x,p.d,h+high),.076,ALLOY)
                for t in np.linspace(.08,.98,5):
                    p.bar((x,p.d*t,t*high-.24),(x,p.d*t,t*high+1),.064,ALLOY)
            for u,v in zip(*_runs(0,width,9)):
                p.sign(u,v,-.033,-.61,-.08,2)
                p.bar((u,p.d+.05,-1.23),(v,p.d+.05,steps[-1]-.14),.088,STEEL)
                p.bar((v,p.d+.05,-1.23),(u,p.d+.05,steps[-1]-.14),.088,STEEL)
    if count!=len(targets):
        raise ValueError(f"{site.id} — check pit stand registration ({count}/{len(targets)})")
    return count,round(covered,1)


def build(site,layer,stats,stands):
    """Call after architecture and seating. Reuse shared roller-door sheets."""
    from blender_mesh import Batch
    if site.id not in SOURCES:
        return []
    parts={f["sa_model"]:f for f in site.context["features"] if f.get("sa_model")}
    expected={"south","central","north"} if site.id==6 else {"bend","porch"}
    if set(parts)!=expected:
        raise ValueError(f"{site.id} — check South Australian paddock registration")
    _textures(site)
    b={
        "base":Batch("sa-envelope",roughness=.82),
        "steel":Batch("sa-frame",roughness=.56,metalness=.48),
        "glass":Batch("sa-glazing",image="sa-glass.png",repeat=True,roughness=.26,metalness=.34),
        "door":Batch("sa-shutters",image="garage.png",roughness=.66,metalness=.18),
        "enamel":Batch("sa-enamel",image="sa-enamel.png",roughness=.57),
        "seats":Batch("sa-chairs",roughness=.71),
        "paving":Batch("sa-paddock",image="sa-paving.png",repeat=True,roughness=.91,
                       group="road",shadow=False),
    }
    if site.id==6:
        b["roof"]=Batch("sa-membrane",image="sa-membrane.png",repeat=True,roughness=.78)
        bays=_pavilion(site,b,parts)
    else:
        b["ribs"]=Batch("sa-cladding",image="ribbed.png",repeat=True,roughness=.68,metalness=.25)
        bays=_bend(site,b,parts)
    count,area=_seating(site,b,stands)
    buildings=sum(f["kind"]=="building" for f in parts.values())
    stats["buildings"]+=buildings
    stats["canopies"]+=len(parts)-buildings
    stats["garages"]+=buildings
    stats["southAustralia"]=dict(
        sources=SOURCES[site.id],garageOpenings=bays,registeredStands=count,
        projectedShadeM2=area,registeredFootprints=len(parts),
        source="Adelaide 500 hospitality aerial and HTS description" if site.id==6 else
               "Overture footprint, Motorsport Australia 2022 and ASKIN elevations",
        limitations="Vertical dimensions, floor breaks, shutter states, seat colours, unseen elevations and finishes estimated",
        triangles=sum(len(batch.tris)//3 for batch in b.values()))
    if bays!=(40 if site.id==6 else 34):
        raise ValueError(f"{site.id} — check pit opening count against event plans")
    return [batch.finish(site,layer) for batch in b.values()]
