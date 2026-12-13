"""RF-3D-02/03 §7.2. Dismantled raceway, not the contemporary suburb.

Plan observations in the 1600 px tall page frame of the December 2005
orthophoto. The photo is a visual reference only and is not distributed.
Fit the 2008 track centreline to 13 landmarks. Resolve objects adjacent
to the pit straight in the track frame to avoid copying plan error into it.
The widths, heights and occluded areas remain estimates.
"""
import numpy as np
from shapely.geometry import LineString,Polygon

SOURCES=[
    "https://hdp-au-prod-app-cam-matters-files.s3.ap-southeast-2.amazonaws.com/6016/4430/2528/Appendix_11_-_Oran_Park_House_Conservation_Management_Plan.pdf#page=49",
    "https://www.planning.nsw.gov.au/sites/default/files/2023-04/oran-park-precinct-heritage-assessment.pdf#page=64",
    "https://www.theracetorque.com/2021/05/what-happened-to-the-oran-park-bridge/",
    "https://www.racingcircuits.info/australasia/australia/oran-park.html",
    "https://www.planning.nsw.gov.au/sites/default/files/2023-04/oran-park-precinct-heritage-assessment.pdf#page=65",
    "https://camdenhistorynotes.com/2018/02/21/oran-park-nsw/",
    "https://mx5-cdn.s3.amazonaws.com/mx5/files/dmfile/Club_Torque_2010-04.pdf#page=19"
]

CONTROL=np.array([[230,851,302],[267,906,368],[192,805,388],[121,978,365],
    [133,960,351],[313,812,438],[360,711,388],[373,684,399],[414,644,506],
    [459,598,605],[472,613,628],[0,733,565],[100,951,430]],float)


def features(site):
    if abs(site.track.length-2590)>1 or len(site.frames)!=523:
        raise ValueError("Check historical map controls against alignment")
    augment=lambda xy:np.column_stack([xy,np.ones(len(xy))])
    ground=site.frames[CONTROL[:,0].astype(int),:2]
    transform=np.linalg.lstsq(augment(CONTROL[:,1:]),ground,rcond=None)[0]
    def photo(pts):
        return augment(np.array(pts).reshape(-1,2))@transform
    def at(m,d):
        f=site.frames
        u=m%f[-1,9]
        i=min(len(f)-2,np.searchsorted(f[:,9],u,side="right")-1)
        v=(u-f[i,9])/(f[i+1,9]-f[i,9])
        row=f[i]*(1-v)+v*f[i+1]
        return row[:2]+row[3:5]*d
    data=[]
    def add(kind,pts,**info):
        data.append(dict(kind=kind,historic=True,source="Oran Park 2005–2008",
                         points=np.round(np.asarray(pts),2).tolist(),**info))
    def loc(kind,*pts,**info):
        add(kind,photo(pts),**info)
    def station(kind,a,b,c,d,**kw):
        add(kind,[at(a,c),at(b,c),at(b,d),at(a,d)],**kw)
    def strip(kind,points,**info):
        add(kind,[at(m,v) for m,v in points],**info)
    def rail(a,b,offset,sub="guard_rail"):
        strip("barrier",[(m,offset) for m in np.linspace(a,b,int((b-a)/6)+2)],sub=sub)

    # Grandstand behind the grid, administration and the long garage roof.
    station("grandstand",-153,-50,15.2,27.5,front=2,roof="yes",height=9.6)
    station("building",-24,-1,18.5,28.5,name="Race control",height=9.85,colour="#f3efe0",sub="control",
            period_model="control")
    station("building",138,240,17.4,29.3,name="Pit garages",height=5.8,roof_colour="#ebe9df",
            period_model="uphill")
    station("building",240,337,17.4,29.3,name="Pit garages",height=5.8,roof_colour="#ebe9df",
            period_model="downhill")
    station("building",45,76,23,31,sub="workshop",height=4.5)
    station("building",81,101,21,30,sub="workshop",height=4.5)
    station("canopy",107,118,22,33,height=3.1)
    station("paved",-41,350,7,67)
    # Keep the 7.6 m entry between the curve and the straight grandstand.
    strip("pit",[(m,d) for m,d in [(-173,4),(-137,8),(-89,9.3),(-66,9.28),(-40,11.3),(0,11.6),
        (50,11.6),(130,11.7),(207,11.7),(269,11.7),(333,11.6),(365,9.3),(403,4)]],width=7.6)
    rail(-45,340,6.6)
    rail(-166,394,-8.6)
    strip("barrier",[(-148,13.3),(-108,13.3),(-88,13.35),(-69,13.3),(-65,13.3),(-60,13.55),
                     (-55,14.2),(-50,14.85),(-45,15.46),(-40,15.8),(-31,15.8)],sub="fence")
    # The low crash blocks in Fig 6.2 border the paddock before the pit shed.
    # A continuous barrier at this offset would shut every garage entrance.
    rail(9,21,17.8,"wall")
    rail(24,28,17.8,"wall")
    rail(33,112,17.8,"fence")
    # Pit lane and the broad paved paddock are linked at the two ends of the shed.
    strip("service",[(-210,22),(-178,32),(-123,37),(-57,39),(33,46),(151,40),(280,40),(337,35),(367,16)],width=5.3)
    strip("service",[(125,15),(126,38),(121,67)],width=4)
    for a,b,d in [(435,535,9.1),(575,675,11.5),(803,894,10.5),(930,986,12),
                   (1023,1124,11.3),(1435,1590,12),(1705,1938,11),
                   (1960,2120,14),(2180,2288,11),(2290,2366,17)]:
        rail(a,b,d)
    # Back access, infield karting loop, peripheral roads and operations.
    loc("service",578,662,607,662,657,641,706,605,748,584,780,557,860,515,914,478,940,445,width=6)
    loc("road",213,154,224,276,239,359,264,449,309,562,329,679,327,779,316,922,width=10)
    loc("road",294,541,401,485,441,474,518,476,577,474,width=6.9,name="Peter Brock Drive")
    loc("service",541,552,552,532,580,481,594,457,655,386,693,352,749,368,782,370,width=5)
    loc("service",549,695,544,633,556,564,573,509,607,427,600,347,559,335,width=4.6)
    loc("road",523,860,560,780,611,720,658,690,711,680,764,664,820,640,width=7.2)
    loc("road",340,948,441,924,519,897,578,891,681,931,765,933,828,899,879,882,944,828,width=8)
    loc("road",807,924,829,852,860,718,896,590,944,467,989,385,width=7.1)
    loc("service",567,327,565,301,571,286,588,281,610,290,617,306,610,334,598,342,570,336,
        565,330,567,316,573,306,577,293,584,291,592,296,586,311,593,318,600,299,
        607,303,604,323,594,329,577,321,567,327,width=5.8)
    loc("path",649,354,688,348,759,362,765,320,750,299,722,286,width=2)
    loc("service",433,477,449,547,476,642,506,699,559,738,width=3.8,sub="dirt")
    loc("service",641,733,679,790,706,830,733,869,747,904,width=4,sub="unpaved")
    loc("building",781,609,815,590,818,596,784,616,height=4.2,roof_colour="#f2f0e2")
    loc("building",568,656,574,649,586,655,581,664,height=4.3)
    loc("building",757,363,765,358,784,366,779,375,761,371,height=4.7)
    loc("building",642,342,647,337,655,342,649,348,height=3.7)
    loc("building",762,637,777,629,783,635,767,646,height=3.8)
    loc("canopy",831,558,844,549,853,561,841,570,height=4)
    loc("paved",750,609,804,577,833,608,819,651,782,677,758,667,741,639)
    loc("paved",515,696,593,647,667,642,717,663,677,693,641,701,557,750)
    loc("paved",762,292,805,303,791,343,756,325)
    loc("parking",634,709,698,682,798,700,780,768,696,738)
    loc("parking",787,548,872,501,894,539,858,602)
    loc("sand",531,399,552,274,636,293,607,367,578,409)
    loc("sand",840,728,866,712,832,861,802,851)
    # The 2005 image also records two farm dams and the trees along
    # South Creek. Retain the distinct open grass paddocks.
    loc("water",500,556,517,540,545,547,549,556,529,567,511,583,506,576)
    loc("water",335,469,345,455,361,458,359,483,351,489,340,487)
    loc("water",827,623,848,618,861,631,849,649,825,644)
    loc("wood",538,814,593,827,644,852,666,893,738,919,814,925,910,878,991,826,995,866,
        916,911,846,932,777,966,657,951,589,900,546,885,483,926,365,927,379,883,475,854)
    loc("wood",900,258,924,230,965,223,986,236,990,278,936,302,909,294)
    loc("wood",944,488,1003,418,1005,515,932,605,908,699,876,781,842,820,862,702)
    loc("wood",593,811,623,776,713,770,725,812,690,850,647,824)
    loc("wood",369,308,464,335,473,402,419,439,396,395,355,384)
    loc("tree_row",384,437,428,449,457,455,520,457)
    loc("tree_row",562,415,564,430,569,466,578,482)
    loc("tree_row",799,664,807,680,797,712,781,742)
    loc("tree_row",894,602,890,581,909,543,916,513)
    for x,z in [(702,435),(735,499),(744,371),(760,302),(708,287),(649,346),(548,404),(556,417),
                (619,457),(857,450),(588,794),(605,739),(646,761),(798,693),(730,793),(765,684),
                (895,551),(901,541),(923,551),(874,578),(864,592),(859,557),(847,570)]:
        loc("tree",x,z)
    return data


# §7.2 RF-3D-02/03 RNF-02/03. Independent reconstruction of the straight.
# Fig. 6.2 of the NSW heritage assessment locates the lattice tower, lights
# and mono-pitch shed. Fig. 6.5 records the rear of the Mission-style block.
# Its front balcony and pantiles are also visible in Camden's 1997 photo.
# The MX-5 Club photo from closing weekend confirms the roof form. Keep
# the green 2007 livery. Unseen interiors and dimensions are estimates.
WHITE, TRIM, STEEL = "#f4f1e7", "#bcc4c4", "#40474d"


class _Frame:
    """Metres along and across a four-corner registration, plus local height."""
    def __init__(self,site,corners):
        self.q=np.asarray(corners)
        self.w,self.d=np.linalg.norm(self.q[[1,3]]-self.q[0],axis=1)
        self.levels=site.height(self.q)
        self.base=float(np.mean(self.levels))

    def __call__(self,x,z,y):
        a,b,c,d=self.q
        u,v=x/self.w,z/self.d
        p=((1-u)*a+u*b)*(1-v)+((1-u)*d+u*c)*v
        return (*p,self.base+y)


def _trim_texture(site):
    """Own enamel lettering and terracotta, no photo pixels."""
    from atlasgeo import cv
    rng=np.random.default_rng(116)
    atlas=np.full((512,1024,3),238.0)
    def inscription(y,text,rgb,ink,w,h):
        panel=atlas[y:y+128]
        panel[:]=rgb
        panel[[4,123]]*=.76
        font=cv.FONT_HERSHEY_DUPLEX
        weight=8 if y==128 else 5
        (tw,th),_=cv.getTextSize(text,font,3,weight)
        alpha=np.zeros((th+10,tw+8),np.uint8)
        cv.putText(alpha,text,(4,th+4),font,3,255,weight,cv.LINE_AA)
        mask=cv.resize(alpha,(w,h),interpolation=cv.INTER_AREA)[:,:,None]/255.
        patch=panel[64-h//2:64+h//2,512-w//2:512+w//2]
        patch+=mask*(ink-patch)
    inscription(0,"ORAN PARK RACEWAY",[31,87,72],[251,249,242],444,84)
    inscription(128,"ORAN  PARK",[244,242,230],[45,91,143],846,78)
    inscription(256,"ORAN PARK",[29,59,101],[245,248,249],852,62)
    y,x=np.mgrid[:128,:1024]
    # A row of pantiles, with lip shadows and a hand-fired colour range.
    tile=rng.uniform(.85,1.08,(1,48))[0,(x*48//1024)]
    relief=(.90+.17*np.sin(x*48*np.pi/512)-.32*np.exp(-y/11)+.09*(y>115)-.24*(y>123))
    atlas[384:]=(tile*relief)[:,:,None]*[181,101,63]
    atlas+=rng.normal(0,2.4,(512,1024,1))
    if not cv.imwrite(str(site.path/"oran.png"),np.clip(atlas[:,:,::-1],0,255).astype("u1")):
        raise OSError("Oran Park finish")


def _band(index):
    top,bottom=(index*128+2)/512,(index*128+126)/512
    return ((0,bottom),(1,bottom),(1,top),(0,top))


def _rectangle(mesh,p,x1,x2,z1,z2,y1,y2,shade,roof=None):
    loop=[(x1,z1),(x2,z1),(x2,z2),(x1,z2)]
    for i,b in enumerate(loop):
        a=loop[i-1]
        mesh.quad(p(*a,y1),p(*a,y2),p(*b,y2),p(*b,y1),shade)
    mesh.quad(*(p(*a,y2) for a in reversed(loop)),roof or shade)
    mesh.quad(*(p(*a,y1) for a in loop),shade)


def _office(b,p):
    solid,metal,pane,paint=b[:4]
    w,d=p.w,p.d
    low=min(p.levels)-p.base-.45
    # Solid inner rooms with recessed glazing. Outer, open ground-floor
    # galleries have segmented reveals through the full depth of the piers.
    _rectangle(solid,p,.24,w-.24,1.53,d-1.53,low,3.01,"#c6c3b9")
    _rectangle(solid,p,0,w,0,d,3.01,3.96,WHITE)
    _rectangle(solid,p,-.42,w+.42,-.50,d+.50,6.14,6.32,WHITE,"#a8a397")
    def arch(x1,x2,z,sign,base,spring,crown,cap,depth,top=False):
        z2=z+sign*depth
        def arc(angle):
            return ((x1+x2)/2+(x2-x1)*.5*np.sin(angle),spring+(crown-spring)*np.cos(angle))
        points=[(x1,base)]+[arc(a) for a in np.linspace(-np.pi/2,np.pi/2,13)]+[(x2,base)]
        for i,((x,y),(xx,yy)) in enumerate(zip(points,points[1:])):
            solid.quad(p(x,z,y),p(xx,z,yy),p(xx,z2,yy),p(x,z2,y),"#cecbbf")
            if 0<i<len(points)-2:
                solid.quad(p(x,z,y),p(x,z,cap),p(xx,z,cap),p(xx,z,yy),WHITE)
                solid.quad(p(x,z2,y),p(xx,z2,yy),p(xx,z2,cap),p(x,z2,cap),"#deddd5")
        g=z+sign*(depth+.015 if top else 1.514)
        pane.quad(p(x1,g,base),p(x2,g,base),p(x2,g,cap-.015),p(x1,g,cap-.015),
                  "#284655" if top else "#34434a")
        for t in ((.33,.67) if x2-x1>3 else (.5,)):
            x=x1+t*(x2-x1)
            metal.beam(p(x,g,base),p(x,g,crown),.086,TRIM)
        metal.beam(p(x1,g,spring-.58),p(x2,g,spring-.58),.086,TRIM)

    def side_light(x,z,radius,base,top):
        """Tall side lights with a semicircular head and an aluminium frame."""
        arc=[(z-radius,base)]
        arc.extend((z-radius*np.cos(a),top-radius+radius*np.sin(a)) for a in np.linspace(0,np.pi,11))
        arc.append((z+radius,base))
        center=p(x,z,(base+top)/2)
        for i,q in enumerate(arc):
            a,c=p(x,*arc[i-1]),p(x,*q)
            pane.add((a,c,center),(0,1,2),"#2c434d")
            metal.beam(a,c,.086,TRIM)
        metal.beam(p(x,z,base),p(x,z,top),.065,TRIM)
        for y in np.arange(top-radius,base,-.97):
            metal.beam(p(x,z-radius,y),p(x,z+radius,y),.063,TRIM)

    # Seven pairs of split windows facing the paddock. The circuit side
    # has a recessed timing floor, a loggia and a short balustrade.
    for z,sign in ((0,1),(d,-1)):
        intervals=np.array([[.026,.218],[.253,.435],[.565,.747],[.782,.974]])*w
        last=0
        for a,c in intervals:
            _rectangle(solid,p,last,a,min(z,z+sign*.36),max(z,z+sign*.36),low,3.01,WHITE)
            arch(a,c,z,sign,low,2.29,2.92,3.01,.36)
            last=c
        _rectangle(solid,p,last,w,min(z,z+sign*.36),max(z,z+sign*.36),low,3.01,WHITE)
        row=z+(1.04 if sign>0 else -.10)
        for i in range(7):
            a,c=i*w/7,(i+1)*w/7
            pane.quad(p(a,row,3.955),p(c,row,3.955),p(c,row,6.15),p(a,row,6.15),
                      ("#334551","#374b56","#374957")[i%3])
            for x,width in ((a+.095,.23),((a+c)/2,.068),(c-.05,.13)):
                metal.beam(p(x,row,3.96),p(x,row,6.14),width,WHITE)
        for x in (0,w):
            metal.beam(p(x,z,low),p(x,z,6.27),.13,TRIM)
        if sign<0:
            for a,c in ((.1,.24*w),(.76*w,w-.1)):
                for h in (3.28,3.54,3.80):
                    metal.beam(p(a,d+.027,h),p(c,d+.027,h),.055,"#274f43")
            paint.quad(p(0,d+.01,3.07),p(w,d+.01,3.07),p(w,d+.01,3.91),p(0,d+.01,3.91),WHITE,_band(0))
        else:
            paint.quad(p(.686*w,-.016,3.10),p(.314*w,-.016,3.10),p(.314*w,-.016,3.91),
                       p(.686*w,-.016,3.91),WHITE,_band(1))
            for a,c in ((0,.307*w),(.693*w,w)):
                metal.beam(p(a,.075,4.62),p(c,.075,4.62),.19,WHITE,caps=True)
                for x in np.linspace(a+.09,c-.09,17):
                    metal.beam(p(x,.075,3.92),p(x,.075,4.58),.105,WHITE)
                # Sloping awning above the gallery, visible from the grid.
                paint.quad(p(a,-.42,5.67),p(c,-.42,5.67),p(c,1.23,6.12),p(a,1.23,6.12),WHITE,_band(3))
                metal.beam(p(a,-.42,5.67),p(c,-.42,5.67),.11,"#773d27")
    for x in (0,w):
        k=1 if x==0 else -1
        # The downpipes sit in front of two side arches. Leave both open.
        solid.quad(p(x,1.53,low),p(x,d-1.53,low),p(x,d-1.53,3.01),p(x,1.53,3.01),WHITE)
        for z in (.945,d-.945):
            arc=[(z-.585*np.cos(a),2.42+.46*np.sin(a)) for a in np.linspace(0,np.pi,11)]
            for (s,h),(t,v) in zip(arc,arc[1:]):
                solid.quad(p(x,s,h),p(x,t,v),p(x,t,3.01),p(x,s,3.01),WHITE)
                solid.quad(p(x,s,h),p(x,t,v),p(x+k*.24,t,v),p(x+k*.24,s,h),TRIM)
        solid.quad(p(x,0,3.96),p(x,d,3.96),p(x,d,6.14),p(x,0,6.14),WHITE)
        # A tall narrow light next to the return of the rear gallery.
        side_light(x-k*.045,d*.54,.47,.74,5.91)
        for z in (.35,d-3.54):
            pane.quad(p(x-k*.03,z,4.16),p(x-k*.03,z+3.18,4.16),
                      p(x-k*.03,z+3.18,5.99),p(x-k*.03,z,5.99),"#354955")
            metal.beam(p(x-k*.03,z+1.59,4.16),p(x-k*.03,z+1.59,5.99),.084,TRIM)
    # Smaller belvedere with Italianate windows and a four-sided hip roof.
    a,c=.242*w,.758*w
    _rectangle(solid,p,a,c,1.43,d-1.43,6.32,8.94,WHITE)
    for x in (a-.028,c+.028):
        for z in (2.76,d-2.76):
            side_light(x,z,.72,6.42,8.56)
    for z,sign in ((1.15,1),(d-1.15,-1)):
        last=a
        for x1,x2 in ((a+.64,a+3.12),(a+3.68,c-3.68),(c-3.12,c-.64)):
            _rectangle(solid,p,last,x1,min(z,z+sign*.28),max(z,z+sign*.28),6.32,8.94,WHITE)
            arch(x1,x2,z,sign,6.32,8.22,8.71,8.94,.19,True)
            last=x2
        _rectangle(solid,p,last,c,min(z,z+sign*.28),max(z,z+sign*.28),6.32,8.94,WHITE)
    corners=[(a-.63,.49),(c+.63,.49),(c+.63,d-.49),(a-.63,d-.49)]
    ridge=[(a+3.15,d/2-.05),(c-3.15,d/2-.05),(c-3.15,d/2+.05),(a+3.15,d/2+.05)]
    for i,edge in enumerate(corners):
        aa,bb=corners[i-1],edge
        rr,ss=ridge[i-1],ridge[i]
        metal.beam(p(*aa,8.88),p(*bb,8.88),.17,"#694231")
        metal.beam(p(*bb,8.91),p(*ss,9.85),.15,"#a25836")
        for j in range(11):
            def strip(x,y,t):
                return p(*((np.array(x)*(11-t)+np.array(y)*t)/11),8.91+.94*t/11)
            paint.quad(strip(aa,rr,j),strip(bb,ss,j),strip(bb,ss,j+1),strip(aa,rr,j+1),WHITE,_band(3))
    metal.beam(p(*ridge[0],9.85),p(*ridge[1],9.85),.16,"#ad603a",caps=True)
    for x in (1.14,w-1.14):
        metal.beam(p(x,d*.56,6.32),p(x,d*.56,10.22),.06,STEEL)
        for y in (9.56,9.86):
            metal.beam(p(x-.46,d*.56,y),p(x+.46,d*.56,y),.04,STEEL)


def _shed(site,b,p,bays,first):
    """The pit apron descends over 6 m. Register each portal to its own station.
    Both contiguous roof strips interpolate the same height at the shared joint.
    """
    solid,metal,pane,paint,sheet,shutter=b
    w,d=p.w,p.d
    u=np.linspace(0,w,bays+1)
    ground=site.height(np.array([p(x,0,0)[:2] for x in u]))
    ends=site.height(np.array([p(x,d,0)[:2] for x in u]))
    def pos(i,z,h):
        return p(u[i],z,h+ground[i]-p.base)
    def sill(i,z):
        return pos(i,z,min(0,ends[i]-ground[i])-.68)
    uv=((0,1),(1,1),(1,0),(0,0))
    for i in range(bays):
        k=i+1
        def panel(mesh,z,h1,h2,tint,st=None):
            mesh.quad(pos(i,z,h1),pos(k,z,h1),pos(k,z,h2),pos(i,z,h2),tint,st)
        def roof(mesh,z1,z2,h1,h2,tint,st=None):
            mesh.quad(pos(i,z1,h1),pos(i,z2,h2),pos(k,z2,h2),pos(k,z1,h1),tint,st)
        # Single continuous rake and a deep eave above the gallery.
        roof(sheet,-1.23,d+.36,5.8,5.08,"#ebe9df",((0,0),(0,2.4),(1.36,2.4),(1.36,0)))
        panel(metal,-1.23,5.62,5.8,TRIM)
        panel(metal,d+.36,4.91,5.08,TRIM)
        panel(sheet,d,3.04,5.1,"#e2e1d8",uv)
        panel(pane,.35,3.43,5.61,("#3f555f","#445a62","#42575c","#39505c")[i%4])
        panel(solid,.35,5.61,5.72,TRIM)
        panel(solid,.35,3.23,3.43,WHITE)
        panel(solid,0,2.94,3.23,WHITE)
        roof(solid,0,.36,3.23,3.23,WHITE)
        for t in (0,.25,.5,.75):
            a,c=pos(i,.31,3.43),pos(i,.31,5.61)
            def divide(x,y):
                return np.array(x)*(1-t)+np.array(y)*t
            metal.beam(divide(a,pos(k,.31,3.43)),divide(c,pos(k,.31,5.61)),.16 if t==0 else .058,TRIM)
        # Shadow box, roller door and clear access. Inset the raised shutters
        # and build the inner reveals instead of painting on a black aperture.
        door=1.19
        solid.quad(sill(i,door),sill(k,door),pos(k,door,0),pos(i,door,0),STEEL)
        solid.quad(sill(i,d),sill(k,d),pos(k,d,0),pos(i,d,0),STEEL)
        panel(shutter,d,0,3.04,"#e1e2dd",uv)
        # Share the divider between adjoining bays. The two end walls below
        # are clad separately, with no second coplanar surface behind them.
        if i or not first:
            solid.quad(sill(i,0),sill(i,d),pos(i,d,2.94),pos(i,0,2.94),"#737573")
        if (i+(0 if first else 16))%5 in (1,2):
            panel(shutter,door,0,2.95,"#dfdfda",uv)
        else:
            panel(solid,d-.03,0,2.93,"#303537")
            roof(solid,0,d,2.94,2.94,"#686764")
            roof(solid,.02,d,.065,.065,"#6d6c68")
            panel(solid,.02,-.26,.065,"#959392")
            panel(solid,d-.08,.8,1.05,"#a3aba9")
            metal.beam(pos(i,1,2.71),pos(k,1,2.71),.14,"#d9d4c8",.36)
            metal.beam(pos(i,4,2.81),pos(k,4,2.81),.14,"#d5d3c8")
        metal.beam(sill(i,.08),pos(i,.08,5.70),.26,TRIM)
        metal.beam(pos(i,.08,4.84),pos(i,-1.12,5.69),.104,STEEL)
        metal.beam(pos(i,.08,5.68),pos(i,-1.22,5.68),.15,TRIM)
        metal.beam(sill(i,d),pos(i,d,5.05),.19,TRIM)
    j=0 if first else bays
    if not first:
        metal.beam(sill(j,.08),pos(j,.08,5.70),.26,TRIM)
        metal.beam(sill(j,d),pos(j,d,5.05),.19,TRIM)
    sheet.quad(sill(j,0),sill(j,d),pos(j,d,5.1),pos(j,0,5.73),WHITE,((0,1),(2,1),(2,0),(0,0)))
    # High end window over a lower service door, visible in Fig 6.2.
    x=u[j]+(-.024 if first else .024)
    def end(z,h):
        return p(x,z,h+ground[j]-p.base)
    pane.quad(end(d-4.1,3.14),end(d-1.1,3.14),end(d-1.1,4.59),end(d-4.1,4.59),"#303e44")
    metal.beam(end(d-2.6,3.14),end(d-2.6,4.59),.075,TRIM)
    shutter.quad(end(d-5.62,-.3),end(d-.55,-.3),end(d-.55,2.78),end(d-5.62,2.78),"#c1c3bd",uv)
    return float(ground[0]-ground[-1])


def _lattice(site,b):
    """The steel observation post opposite the timing block (NSW Fig 6.2)."""
    solid,metal,pane,paint=b[:4]
    f=site.frames[0]
    n=f[3:5]
    straight=np.array([n[1],-n[0]])
    def corner(t,z):
        return f[:2]+t*straight+z*n
    p=_Frame(site,[corner(t,z) for t,z in ((-5.67,-12.65),(-2.33,-12.65),(-2.33,-9.31),(-5.67,-9.31))])
    s=p.w
    def square(inset=0):
        a,c=inset,s-inset
        return [(a,a),(c,a),(c,c),(a,c)]
    def post(a,c,base,top,width=.066,color=STEEL):
        metal.beam(p(*a,base),p(*c,top),width,color)
    for h in (2.68,8.35,10.94):
        _rectangle(solid,p,-.26,s+.26,-.26,s+.26,h,h+.15,STEEL,"#6b7172")
    _rectangle(solid,p,-.37,s+.37,-.37,s+.37,7.23,8.35,"#213959")
    _rectangle(solid,p,.005,s-.005,.005,s-.005,8.5,9.37,"#e1ded1")
    _rectangle(solid,p,-.04,s+.04,-.04,s+.04,10.48,10.94,"#97383a")
    ring=square()
    signs=square(-.385)
    for i,c in enumerate(ring):
        a=ring[i-1]
        post(a,a,min(p.levels)-p.base-.42,11.99,.11)
        for h in (.2,2.7,3.8,5.13,7.23,9.37,10.47,11.49,11.97):
            post(a,c,h,h,.085 if h<11 else .043)
        for h,top in ((.21,2.69),(2.84,5.13),(5.13,7.31)):
            post(a,c,h,top)
            post(c,a,h,top)
        post(a,c,3.36,3.36,.043)
        for t in (.25,.5,.75):
            x=(1-t)*np.array(a)+t*np.array(c)
            post(x,x,2.8,3.8,.047)
            post(x,x,9.37,11.98,.047)
        pane.quad(p(*a,9.37),p(*c,9.37),p(*c,10.48),p(*a,10.48),"#58717c")
        x,z=signs[i-1],signs[i]
        paint.quad(p(*z,7.28),p(*x,7.28),p(*x,8.30),p(*z,8.30),WHITE,_band(2))
    # Ladder to the marshal's landing, then a second rising flight.
    for h,top,x1,x2 in ((0,2.82,.35,2.96),(2.82,8.52,2.96,.29)):
        for z in (.52,1.27):
            post((x1,z),(x2,z),h,top,.09,TRIM)
        for t in np.arange(.1,.99,.28/(top-h)):
            x,y=x1+(x2-x1)*t,h+(top-h)*t
            post((x,.52),(x,1.27),y,y,.12,TRIM)
    # Sun visor and signal column beside the tower, outside the barrier.
    post((s-.14,s-.14),(s+1.93,s-.14),3.72,3.72,.085)
    _rectangle(solid,p,s+1.42,s+1.93,s-.34,s-.02,2.35,3.71,"#23292b")
    for h,colour in ((2.60,"#25463a"),(3.02,"#483a26"),(3.44,"#472629")):
        angles=np.linspace(0,np.pi*2,17)
        def lens(angle,x):
            return p(s+x,s-.18+.126*np.cos(angle),h+.126*np.sin(angle))
        for i in range(16):
            a,c=angles[i:i+2]
            pane.add((p(s+1.40,s-.18,h),lens(a,1.40),lens(c,1.40)),(0,1,2),colour)
            if i<8:
                metal.quad(lens(a,1.41),lens(c,1.41),lens(c,1.22),lens(a,1.22),"#171e20")


def _lights(site,b):
    """Stepped columns, lamps, PA boxes and sagging cable along the pit apron."""
    solid,metal=b[:2]
    frame=site.frames
    prev=None
    for m in (21,43,65,87,109,131):
        i=np.argmin(abs(frame[:,9]-m))
        n=frame[i,3:5]
        t=np.array([n[1],-n[0]])
        c=frame[i,:2]+18.22*n
        p=_Frame(site,[c+x*t+z*n for x,z in ((0,0),(1,0),(1,1),(0,1))])
        for h,y,width in ((-.48,4.35,.124),(4.35,8.25,.085)):
            metal.beam(p(0,0,h),p(0,0,y),width,STEEL)
        _rectangle(metal,p,-.12,.12,-.29,-.036,4.06,4.44,STEEL)
        _rectangle(metal,p,-.30,.30,-.20,.12,8.2,8.64,STEEL)
        solid.quad(p(-.27,-.28,8.26),p(.27,-.28,8.26),p(.27,-.21,8.61),p(-.27,-.21,8.61),"#e0e1d8")
        q=np.array(p(0,0,4.42))
        if prev is not None:
            start=prev
            for u in np.linspace(.125,1,8):
                end=prev*(1-u)+q*u-np.array([0,0,1.65*u*(1-u)])
                metal.beam(start,end,.018,STEEL)
                start=end
        prev=q


def build(site,layer,stats):
    """Keep the other historic buildings on the shared architecture path."""
    from blender_mesh import Batch
    item={q["period_model"]:q for q in site.context["features"] if q.get("period_model")}
    if site.id!=116 or set(item)!={"control","uphill","downhill"}:
        raise ValueError("Check Oran Park paddock registration")
    plots={k:_Frame(site,v["points"]) for k,v in item.items()}
    for q in plots.values():
        if site.reserved.intersects(Polygon(q.q)):
            raise ValueError("Oran Park paddock overlaps road")
    lane=next(q for q in site.context["features"] if q["kind"]=="pit")
    pit=LineString(lane["points"])
    for q in site.context["features"]:
        if q["kind"] not in ("barrier","grandstand","building"):
            continue
        shape=LineString(q["points"]) if q["kind"]=="barrier" else Polygon(q["points"])
        if shape.distance(pit)<lane["width"]*.5+.15:
            raise ValueError(f"Oran Park pit access obstructed by {q['kind']}")
    _trim_texture(site)
    b=(Batch("oran-plaster"),Batch("oran-steel",roughness=.56,metalness=.52),
       Batch("oran-glass",roughness=.26,metalness=.21),Batch("oran-trim",image="oran.png",roughness=.71),
       Batch("oran-ribs",image="ribbed.png",repeat=True,roughness=.72,metalness=.14),
       Batch("oran-doors",image="garage.png",roughness=.63,metalness=.18))
    _office(b,plots["control"])
    _lattice(site,b)
    _lights(site,b)
    drop=_shed(site,b,plots["uphill"],16,True)+_shed(site,b,plots["downhill"],15,False)
    stats["buildings"]+=len(plots)
    stats["garages"]+=2
    stats["oranPaddock"]=dict(registeredBuildings=len(plots),observedLatticeTowers=1,
        modelledApronDropM=round(drop,2),estimatedBays=31,estimatedLightColumns=6,
        evidence="NSW figs 6.2, 6.5; Camden 1997; aerial 20 Dec 2005; Club Torque Apr 2010 p.19",
        limitations="Heights, bay and light spacing, finishes and hidden facades estimated")
    return [batch.finish(site,layer) for batch in b]
