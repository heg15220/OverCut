"""SRS §7.2 RF-3D-02/03/04 RNF-02/03/05/07. Spa-Francorchamps.

The 2024 SPW ortho and Overture locate the stands. The 2022 and 2023
building programme supplies the widths. Model the decks and undercrofts
independently of the hillside and publish the same levels to the crowd.
All dimensions are metres in the Atlas frame (east, south, height).
"""
import math
import numpy as np
from shapely.geometry import Polygon

SOURCES = [
    "https://geoportail.wallonie.be/catalogue/a12b5915-e56e-4827-8e4c-1f774934a2b1.html",
    "https://www.openstreetmap.org/way/323851541",
    "https://www.wust.be/fr/projets/tribune-raidillon",
    "https://www.pierreberger.com/reference/nouvelles-tribunes-spa-francorchamps-test-1/",
    "https://www.spa-francorchamps.be/fr/news/295_les-travaux-de-construction-de-la-tribune-et-des-gradins-endurance-ont-debute-au-circuit-de-spa-fran",
    "https://www.endurance-info.com/auto/article/106792-la-nouvelle-tribune-endurance-en-place-pour-les-6-heures-de-spa-francorchamps",
    "https://www.spagrandprix.com/en/tickets-gold",
    "https://oversteer48.com/gold-1-spa-francorchamps-pit-grandstand/",
    "https://oversteer48.com/gold-2-spa-francorchamps-gp2-grandstand/",
    "https://oversteer48.com/gold-3-spa-grand-prix-grandstand/",
]

# Surveyed Overture frontage endpoints, not roof corners. Relief displacement
# in a top-down ortho amounts to several metres at the high eaves. Bare
# seating dimensions by Wust, roof overhangs from SPW ORTHO 2024 at 25 cm.
PLANS = {
    "Gold 1": dict(a=(-406.81,-655.06), b=(-451.,-733.), area=1982,
                   width=89.5, start=.15, rows=26, rise=.407, ceiling=13.65,
                   roof=(-1.5,22.9), ribs=16, zones=[1]*9, chair="#aa3733"),
    "Endurance": dict(a=(-276.79,-872.64), b=(-201.02,-805.87), area=3039,
                       width=100., start=3.45, rows=23, rise=.413, ceiling=13.15,
                       roof=(.45,26.8), ribs=10, zones=[1]*6, chair="#c8ced0"),
    "Raidillon": dict(a=(75.99,-495.76), b=(110.08,-370.84), area=2678,
                      width=125., start=.30, rows=22, rise=.421, ceiling=12.96,
                      roof=(-4.4,24.3), ribs=13, zones=[20,45,45,45,45,20], chair="#c6ccce"),
}

WHITE="#e6e8e4"
IRON="#50565a"
ALLOY="#aeb6b8"
SLAB="#bdbeb8"
RED="#a63530"


def filter_trees(site,trees):
    """Exclude inferred crowns on the renewed canopies, before instancing."""
    if site.id!=87 or not trees:
        return trees
    coords=np.array([t[:2] for t in trees])
    blocked=np.zeros(len(trees),dtype=bool)
    for plan in PLANS.values():
        a,b=np.array(plan["a"]),np.array(plan["b"])
        u=(b-a)/np.linalg.norm(b-a)
        from_midpoint=coords-(a+b)*.5
        x=from_midpoint@u
        d=from_midpoint@np.array([u[1],-u[0]])
        front,back=plan["roof"]
        blocked|=(np.abs(x)<plan["width"]*.5)&(d>=front)&(d<=back)
    return [t for t,inside in zip(trees,blocked) if not inside or t[7] not in ("crown","grove")]


def paddock(ground,xz,h,dist,edge):
    """Continue the graded apron across the Spa pit lane and garage sill.

    The OSM way runs between the F1 garages and the start straight. Crossing
    the boundary of the road cut here used to create up to 2.7 m difference
    between opposite edges of the lane. The pitch follows the track level
    at each local section. Keep the existing crossfall, the track itself,
    both ends of the pit lane and the Eau Rouge support lane independent.
    """
    import shapely as shp
    if ground.site.id!=87:
        return h
    features=ground.site.context["features"]
    path=next((x for x in features if x["kind"]=="pit" and x.get("osm")=="way/323851541"),None)
    if path is None:
        raise ValueError("Review updated Spa pit lane before rebuilding")
    line=shp.LineString(path["points"])
    if abs(line.length-720.63)>1 or math.dist(line.coords[0],(-326.47,-481.75))>1:
        raise ValueError("Review changes to the surveyed Spa pit lane")
    lo,hi=np.asarray(line.bounds).reshape(2,2)
    mask=np.flatnonzero((dist>edge+.02)&np.all((xz>lo-23)&(xz<hi+23),axis=1))
    pos=xz[mask]
    pts=shp.points(pos)
    offset=shp.distance(line,pts)
    along=shp.line_locate_point(line,pts)
    def ease(t):
        t=np.clip(t,0,1)
        return t*t*(3-2*t)
    # The apron widens in front of Stand F1. Stay narrow along the
    # access trench by the old chicane, widening again at La Source.
    width=6.9+7*ease((along-223)/28)*ease((598-along)/44)+1.6*ease((along-559)/25)
    ramp=ease((along-28)/34)*ease((611-along)/33)*ease((width+5-offset)/5)
    levels=ground.cross_section(pos)[0]
    h[mask]+=ramp*(levels-.115-h[mask])
    return h


def prepare(site):
    """Claim the three covered footprints before architecture and stands.

    Keep the adjacent open terraces, the La Source stands and all existing
    pit buildings. Fail closed on unmatched or ambiguous updated surveys.
    """
    if site.id != 87 or hasattr(site,"spa_decks"):
        return
    matches={}
    retained=[]
    for feature in site.context["features"]:
        name=None
        if feature["kind"]=="grandstand" and len(feature["points"])>=3:
            poly=Polygon(feature["points"])
            for key,plan in PLANS.items():
                if abs(poly.area-plan["area"])>5:
                    continue
                ends=np.array([plan["a"],plan["b"]])
                dist=np.linalg.norm(np.asarray(feature["points"])[:,None,:]-ends,axis=2)
                if np.all(dist.min(axis=0)<.1):
                    name=key
                    break
        if name is None:
            retained.append(feature)
        elif name in matches:
            raise ValueError("Duplicate Spa grandstand survey "+name)
        else:
            matches[name]=feature
    if set(matches)!=set(PLANS):
        raise ValueError("Review updated Spa grandstand footprints before rebuilding")
    site.spa_decks=matches
    site.context["features"]=retained


def shoulder(paint,photo,meters,along,side,aggregate):
    """Preserve the surveyed green grid margins and the red/yellow runoff.

    The general vegetation classifier mistakes the green paint for grass
    and the yellow paint for gravel. Scope corrections to the two measured
    runs of paving. Keep the existing kerb mesh, seam and outer edge blend.
    """
    def ramp(x):
        t=np.clip(x,0,1)
        return t*t*(3-2*t)
    def blend(rgb,weight):
        target=np.array(rgb,dtype="f4")+(aggregate*.72)[:,:,None]
        paint[:]+=(target-paint)*weight[:,:,None]
    # The origin lies inside the home straight. The previous lap's grid
    # boxes extend to approximately 170 m before the timing stripe.
    grid=np.where(along>6600,along-7005.63,along)
    inside=ramp((meters-.1)/.32)
    margin=ramp((grid+176)/12)*ramp((165-grid)/12)*inside
    blend((87,89,87),margin)
    stripe=ramp((meters-.52)/.13)*ramp((3.45-meters)/.16)
    blend((65,103,33),margin*stripe)
    if side>0:
        # Pit apron on the descent from La Source.
        blend((99,99,97),inside*ramp((along-475)/12)*ramp((906-along)/10))
    start,end=(925,1112) if side<0 else (1120,1280)
    if not ((along>=start)&(along<=end)).any():
        return paint
    zone=ramp((along-start)/5)*ramp((end-along)/5)*inside
    b,g,r=photo[:,:,0],photo[:,:,1],photo[:,:,2]
    yellow=ramp((r-b-23)/55)*ramp((g-b-12)/42)*ramp((r-125)/50)
    scarlet=ramp((r-g-19)/43)*ramp((r-b-20)/44)
    blend((38,39,186),scarlet*zone)
    blend((40,193,235),yellow*zone)
    return paint


class _Front:
    """An orthonormal building grid. The terrace floor is h=0."""
    def __init__(self,site,name,batches,pitch):
        self.site=site
        self.name=name
        self.plan=p=PLANS[name]
        self.b=batches
        self.width=p["width"]
        self.pitch=pitch
        self.start=p["start"]
        self.depth=self.start+p["rows"]*pitch
        self.top=(p["rows"]-1)*p["rise"]
        a,b=np.array(p["a"]),np.array(p["b"])
        self.u=(b-a)/np.linalg.norm(b-a)
        self.v=np.array([self.u[1],-self.u[0]])
        self.origin=(a+b-self.width*self.u)/2
        # The 2022 and 2023 terraces are level, unlike the steep natural
        # ground. Sample front, tread and rear corners, including intermediate
        # sections over the cut. Allow room for the first structural slab.
        x,d=np.meshgrid(np.linspace(0,self.width,151),
                        np.arange(p["rows"]*2+1)*pitch*.5+self.start)
        samples=self.origin+self.u*x[:,:,None]+self.v*d[:,:,None]
        terrain=site.height(samples.reshape(-1,2)).reshape(x.shape)
        step=np.minimum(p["rows"]-1,np.arange(len(x))//2)*p["rise"]
        self.base=float(np.max(terrain-step[:,None]))+1.05
        self.ribs=np.linspace(0,self.width,p["ribs"]+1)
        if name=="Raidillon":
            # 12 ten-metre spans and the short transfer bay visible at the
            # Kemmel end. The steel cantilevers span the entire grandstand.
            self.ribs=np.r_[np.arange(0.,111.,10.),115.,125.]

    def point(self,x,d,h):
        a,b=self.origin+x*self.u+d*self.v
        return float(a),float(b),float(self.base+h)

    def floor(self,x,d):
        return float(self.site.height(np.array(self.point(x,d,0)[:2])))-self.base

    def face(self,part,a,b,c,d,colour,uv=None):
        self.b[part].quad(*(self.point(*q) for q in (a,b,c,d)),colour,uv)

    def beam(self,a,b,width,colour=ALLOY,height=None,part="steel"):
        self.b[part].beam(self.point(*a),self.point(*b),width,colour,height,True)

    def slab(self,x0,x1,d0,d1,h,thickness=.24,colour=SLAB):
        a,b,c,d=(x0,d0,h),(x1,d0,h),(x1,d1,h),(x0,d1,h)
        self.face("concrete",a,b,c,d,colour)
        low=h-thickness
        self.face("concrete",(x0,d1,low),(x1,d1,low),(x1,d0,low),(x0,d0,low),IRON)
        for start,end in ((a,b),(b,c),(c,d),(d,a)):
            self.face("concrete",(*start[:2],low),(*end[:2],low),end,start,colour)

    def rail(self,x0,x1,d,h,colour=ALLOY):
        for delta in (.52,1.08):
            self.beam((x0,d,h+delta),(x1,d,h+delta),.049,colour)
        for x in np.linspace(x0,x1,max(2,math.ceil((x1-x0)/2.25)+1)):
            self.beam((x,d,h-.05),(x,d,h+1.10),.061,colour)


def _seating(p,stands,chair):
    from stands import grid_point
    plan=p.plan
    rise,rows=plan["rise"],plan["rows"]
    # Leave an unoccupied stair up the middle of each pair of blocks.
    # Real spectators in the game use the same half-pitch tread samples.
    units=np.array(plan["zones"])
    gap=1.12 if p.name=="Gold 1" else 1.49
    run=p.width-.92-gap*(len(units)-1)
    start=.46
    count=0
    for block,share in enumerate(units/units.sum()):
        stop=start+run*share
        n=int((stop-start)/chair)
        profile=[round(min(rows-1,k//2)*rise,4) for k in range(2*rows+1)]
        cuts=[]
        for x in (start,stop):
            a=p.point(x,p.start,0)
            b=p.point(x,p.depth,p.top)
            cuts.append(dict(f=grid_point(a[:2],a[2]),b=grid_point(b[:2],b[2])))
        seats=n*rows
        count+=seats
        stands.append(dict(id=f"atlas-87-{len(stands)}",rows=rows,slices=cuts,
                           profile=profile,profileStepM=p.pitch*.5,seats=seats,roof=True,
                           procedural=False,provenance="Overture / SPW 2024 / "+p.name))
        for r in range(rows):
            h=r*rise
            d=p.start+r*p.pitch
            e=d+p.pitch
            lo=start if block else 0
            hi=stop if block<len(units)-1 else p.width
            p.face("concrete",(lo,d,h),(hi,d,h),(hi,e,h),(lo,e,h),"#cbcac4")
            p.face("concrete",(lo,d,h-rise),(hi,d,h-rise),(hi,d,h),(lo,d,h),SLAB)
            # Moulded, backless seats. Continuous aluminium support behind
            # the lip and individual shallow pans matching the crowd pitch.
            p.face("chairs",(start,e-.43,h+.012),(stop,e-.43,h+.012),
                   (stop,e-.43,h+.274),(start,e-.43,h+.274),IRON)
            if p.name=="Gold 1":
                # The red rolled lip is visible from below, even when the
                # shallow seat surfaces themselves are hidden by the rake.
                p.face("chairs",(start,e-.47,h+.18),(stop,e-.47,h+.18),
                       (stop,e-.48,h+.278),(start,e-.48,h+.278),plan["chair"])
            for k in range(n):
                x=start+(stop-start-n*chair)*.5+(k+.5)*chair
                a,b=x-chair*.464,x+chair*.464
                tint=plan["chair"] if (k+r)%7 else ("#9f3332" if p.name=="Gold 1" else "#b8bfc3")
                p.face("chairs",(a,e-.48,h+.278),(b,e-.48,h+.278),
                       (b,e-.072,h+.32),(a,e-.072,h+.32),tint)
            if block<len(units)-1:
                for j in (0,1):
                    a,b=stop,stop+gap
                    y=h+j*rise/2
                    c=d+j*p.pitch/2
                    p.face("concrete",(a,c,y),(b,c,y),(b,c+p.pitch/2,y),(a,c+p.pitch/2,y),WHITE)
                    p.face("concrete",(a,c,y-rise/2),(b,c,y-rise/2),(b,c,y),(a,c,y),SLAB)
        if block<len(units)-1:
            x=stop+gap*.5
            for r in range(3,rows-3,6):
                a=p.start+(r+.5)*p.pitch
                b=a+3*p.pitch
                p.beam((x,a,r*rise+.9),(x,b,(r+3)*rise+.9),.044)
                for d,h in ((a,r*rise),(b,(r+3)*rise)):
                    p.beam((x,d,h),(x,d,h+.91),.046)
        start=stop+gap
    p.rail(0,p.width,p.start-.45,0)
    p.rail(0,p.width,p.depth+.05,p.top)
    # Raking concrete beams, precast side cheeks and underside. Keep at
    # least one riser between the sloped soffit and the horizontal treads.
    p.face("concrete",(0,p.depth,p.top-.82),(p.width,p.depth,p.top-.82),
           (p.width,p.start,-.82),(0,p.start,-.82),"#898b86")
    for x in p.ribs:
        p.beam((x,p.start,-.71),(x,p.depth,p.top-.71),.37,SLAB,.59,"concrete")
    for x in (0,p.width):
        p.beam((x,p.start,.99),(x,p.depth,p.top+.99),.06)
        for i in range(0,rows,2):
            d=p.start+i*p.pitch
            p.beam((x,d,i*rise-.65),(x,d,i*rise+1.04),.064)
    return count


def _gallery(p):
    """Undercroft and the accessible hospitality level on the downhill side."""
    w=p.width
    front=p.start-1.42
    p.slab(0,w,front,p.depth+.85,-.043,.39)
    # Close the plinth to the local cut with independently sampled lower
    # corners, avoiding a floating rectangular box over the falling grade.
    pit=p.name=="Gold 1"
    if pit:
        lo,hi=0.,0.
    elif p.name=="Raidillon":
        lo,hi=0.,w
    else:
        lo,hi=60.,w
    foot=front+.23 if pit else front+2.42
    for a,b in zip(p.ribs,p.ribs[1:]):
        if a<lo or b>hi:
            base=min(-.65,p.floor(a,foot)-1.,p.floor(b,foot)-1.)
            p.face("concrete",(a,foot,base),(b,foot,base),(b,foot,-.33),(a,foot,-.33),SLAB)
            p.beam((a,foot-.035,base),(a,foot-.035,-.34),.066,"#888984")
    if not pit:
        p.slab(lo,hi,front-1.28,p.depth-1.,-4.39,.42)
        p.rail(lo,hi,front-1.24,-4.39)
        # Recessed windows with exposed columns and a cantilevered terrace.
        for a,b in zip(p.ribs,p.ribs[1:]):
            if a<lo or b>hi:
                continue
            z=front+2.56
            for i,(l,r) in enumerate(zip(np.linspace(a,b,6)[:-1],np.linspace(a,b,6)[1:])):
                p.face("glass",(l,z,-4.38),(r,z,-4.38),(r,z,-.47),(l,z,-.47),
                       ("#344953","#405965","#394d57","#425c67","#384f5c")[i])
                p.beam((l,z-.045,-4.42),(l,z-.045,-.47),.069,IRON)
            for h in (-4.2,-1.34):
                p.beam((a,z-.048,h),(b,z-.048,h),.085,IRON)
            # Piers stop at the ground interface. The open lower floor on
            # the hillside is visible below the lounge at either venue.
            for x in (a,a+(b-a)*.5):
                ground=p.floor(x,z)
                if ground<-.55:
                    p.beam((x,z-.25,ground-.72),(x,z-.25,-.31),.42,SLAB,.48,"concrete")
            rear=z+5.4
            bottom=min(-5.,p.floor(a,rear)-1.4,p.floor(b,rear)-1.4)
            p.face("concrete",(a,rear,bottom),(b,rear,bottom),(b,rear,-4.78),(a,rear,-4.78),"#777873")
        for x in (lo,hi):
            p.face("glass",(x,front+2.56,-4.36),(x,p.depth-1.,-4.36),
                   (x,p.depth-1.,-.46),(x,front+2.56,-.46),"#3b525a")
    # Open concrete frame beneath the rear half of the bleachers.
    for x in p.ribs:
        for d in (p.depth*.63,p.depth-.34):
            top=p.top*(d-p.start)/(p.depth-p.start)-.77
            bottom=min(-.41,p.floor(x,d)-.6)
            p.beam((x,d,bottom),(x,d,top),.36,SLAB,.42,"concrete")
    for x in (0.,w):
        for d in (p.start+.55,p.depth-.2):
            low=min(-1.,p.floor(x,d)-.70)
            p.beam((x,d,low),(x,d,-.22),.48,SLAB,.53,"concrete")


def _canopy(p):
    """Folded white cantilevers at Eau Rouge. Red post-and-truss at Gold 1."""
    w=p.width
    front,back=p.plan["roof"]
    pit=p.name=="Gold 1"
    edge=RED if pit else WHITE
    rear=p.plan["ceiling"]
    lip=rear+(.77 if pit else 1.53)
    cover="#b33231" if pit else "#808685"
    for j,(a,b) in enumerate(zip(p.ribs,p.ribs[1:])):
        # Roof membrane and ribbed soffit have opposing outward normals.
        # The standing seams follow each surveyed structural bay.
        tile=((0.,0.),((b-a)/4,0.),((b-a)/4,(back-front)/5.),(0.,(back-front)/5.))
        p.face("skin",(a,front,lip),(b,front,lip),(b,back,rear),(a,back,rear),cover,tile)
        p.face("skin",(a,back,rear-.16),(b,back,rear-.16),(b,front,lip-.16),
               (a,front,lip-.16),"#dbdcd7",tile)
        p.beam((a,front,lip-.11),(b,front,lip-.11),.19,edge,.29)
        p.beam((a,back,rear-.13),(b,back,rear-.13),.18,edge,.32)
        for t in (.23,.5,.75):
            d=front+(back-front)*t
            h=lip+t*(rear-lip)-.24
            p.beam((a,d,h),(b,d,h),.082,edge if pit else ALLOY,.12)
        # The real canopy has rows of linear luminaires under the sheet.
        if not pit or j%2==0:
            x=(a+b)*.5
            for t in (.09,.42,.71):
                d=front+(back-front)*t
                h=lip+t*(rear-lip)-.237
                p.beam((x-1.43,d,h),(x+1.43,d,h),.12,"#fffbea",.081)
        if pit:
            # Solid corrugated weather screen behind the older seats.
            p.face("skin",(a,back,p.top-.42),(b,back,p.top-.42),(b,back,rear),
                   (a,back,rear),"#cecfc8",((0,1),(1,1),(1,0),(0,0)))
    for j,x in enumerate(p.ribs):
        floor=min(-.4,p.floor(x,back)-.9)
        if pit:
            p.beam((x,back,floor),(x,back,rear),.14,IRON)
            p.beam((x,front,lip-.27),(x,back,rear-.27),.16,RED,.28)
            if j%4==0:
                p.beam((x,front+.17,p.floor(x,front+.17)-.7),(x,front+.17,lip-.13),.18,RED)
                p.beam((x,front+.17,lip-1.82),(x,front+3.1,lip-.3),.12,RED)
                p.beam((x,front+3.1,lip-.3),(x,front+10.,lip-1.72),.13,RED)
                p.beam((x,front+10.,lip-1.72),(x,back,rear-.21),.13,RED)
                p.beam((x,front+10.,lip-1.72),(x,front+10.,lip-.47),.10,RED)
        else:
            p.beam((x,back,floor),(x,back,rear+.96),.39,WHITE,.49)
            # An exposed tapered web sits above the roof, with no view-
            # blocking front post. Narrow flanges and a rear knee close it.
            for offset in (-.122,.122):
                p.face("steel",(x+offset,front,lip-.05),(x+offset,back,rear-.05),
                       (x+offset,back,rear+.94),(x+offset,front,lip+.13),WHITE)
            p.beam((x,front,lip+.13),(x,back,rear+.94),.34,WHITE,.086)
            p.beam((x,back,rear-2.37),(x,back-2.6,rear-.11),.25,WHITE)


def build(site,layer,stats,stands):
    from blender_mesh import Batch
    from stands import PITCH,CHAIR
    if site.id!=87:
        return []
    if set(getattr(site,"spa_decks",{}))!=set(PLANS):
        raise ValueError("Run Spa footprint registration before seating.build")
    batches=dict(
        concrete=Batch("spa-precast",roughness=.86),
        steel=Batch("spa-structure",roughness=.44,metalness=.5),
        chairs=Batch("spa-pans",roughness=.67),
        glass=Batch("spa-lounges",roughness=.22,metalness=.32),
        skin=Batch("spa-sheet",roughness=.56,metalness=.19,image="ribbed.png",repeat=True),
    )
    summary=[]
    for name in PLANS:
        p=_Front(site,name,batches,PITCH)
        count=_seating(p,stands,CHAIR)
        _gallery(p)
        _canopy(p)
        summary.append(dict(name=name,frontageM=p.width,firstTreadM=round(p.base,3),
                            rows=p.plan["rows"],roofBays=len(p.ribs)-1,modelledSeats=count))
    stats["standFootprints"]+=len(summary)
    stats["sectors"]=len(stands)
    stats["modelledSeats"]=sum(t["seats"] for t in stands)
    stats["spa"]=dict(
        source="© SPW Wallonie ORTHO 2024 (CC BY 4.0), © OpenStreetMap contributors (ODbL), Overture, Wust, Circuit de Spa-Francorchamps",
        sources=SOURCES,stands=summary,
        limitations="Estimated pit crossfall, storey levels, seat spacing, aisle widths, roof profiles, finishes and concealed support structure",
        triangles=sum(len(b.tris)//3 for b in batches.values()))
    return [b.finish(site,layer) for b in batches.values()]
