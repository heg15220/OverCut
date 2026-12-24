"""RF-3D-02/04, RNF-07. European GP, Valencia harbour, 2012.

See fieldwork/163/port.py. Historic shed spans, yacht bases and approach
alignments from the PNOA flights. Architectural detailing, boats, cranes and
the temporary equipment are visual reconstructions.
"""
from atlasgeo import np, math, shp
from venues.city import City
from venues.city.waterfront import prepare, IVORY, BLUE, STEEL

OWN = {"landmark"}
OCHRE, NAVY, GLASS, IRON = "#d3b288", "#153758", "#355666", "#4a5053"


def sheds(g, item, p, y):
    """Continuous bays fronting the service lane under a folded zinc roof."""
    c,u,v,w,d = g.axes(p)
    # Choose the long face nearest the service lane from the measured plan.
    if g.site.pit.route.distance(shp.Point(c+v*d/2)) > g.site.pit.route.distance(shp.Point(c-v*d/2)):
        v = -v
    if np.linalg.det([u,v]) < 0:
        u = -u
    primary = item["name"] == "Tinglado 4"
    bays = 12 if primary else round(w/15)
    pitch=w/bays
    at=lambda t,x:c+u*t+v*x
    g.box(c-v*.8,u,w-1,d-2,y-1,y+7.7,"#938776","stone")
    for i in range(bays):
        a,b = -w/2+i*pitch,-w/2+(i+1)*pitch
        mid=(a+b)/2
        tint = "#bbc1c0" if primary and i>=bays//2 else "#b49a7d"
        for k in (-1,1):
            t=mid+k*pitch/2
            q=[(*at(x,z),y+h) for x,z,h in ((mid,-d/2,10.8),(mid,d/2,10.8),(t,d/2,8.6),(t,-d/2,8.6))]
            g.m["metal"].quad(*(q if k>0 else q[::-1]),tint)
            for s in np.linspace(mid,t,6):
                h=y+10.84-abs(s-mid)*4.4/pitch
                g.beam((*at(s,-d/2),h),(*at(s,d/2),h),.082,STEEL)
            for z in (-d/2,d/2):
                g.beam((*at(mid,z),y+10.8),(*at(t,z),y+8.6),.42,IVORY)
                g.beam((*at(t,z),y+8.6),(*at(mid,z),y+7.8),.13,IRON)
        g.beam((*at(mid,-d/2),y+10.8),(*at(mid,d/2),y+10.8),.36,IVORY)
        for z in (-d/2,d/2):
            g.truss(at(a,z),at(b,z),y+7.3,y+8.55,STEEL,.13,2.1)
            g.box(at(mid,z*.98),u,pitch,.5,y+5.1,y+7.3,OCHRE)
            for j in range(6):
                pos=at(a+(j+.5)*pitch/6,z*1.005)
                g.box(pos,u,pitch/6-.36,.19,y+5.5,y+6.85,GLASS,"glass")
            for t in (a,b):
                g.box(at(t,z),u,.52,.76,y-.9,y+8.5,IVORY,"stone")
        for j in [-1,1]:
            x=mid+j*pitch/4
            front=at(x,d*.483)
            g.box(front,u,pitch*.45,.45,y-.36,y+4.9,"#1c2127","stone")
            g.box(front+v*.28,u,pitch*.46,.3,y+4.32,y+4.94,BLUE if primary else OCHRE)
            for side in (-1,1):
                g.box(front+side*u*(pitch*.22)+v*.35,u,.22,.46,y-.7,y+4.92,IVORY)
            if primary:
                g.box(front+v*.65,u,pitch*.42,1.1,y+4.12,y+4.26,STEEL)
                g.box(front+v*.8,u,pitch*.31,.18,y+4.02,y+4.12,IVORY,"lamp")
    for side in (-1,1):
        end=side*(w/2-.15)
        g.box(at(end,0),u,.8,d,y-.6,y+9.5,OCHRE,"stone")
        for s in np.linspace(-d*.41,d*.41,9):
            g.box(at(end+side*.48,s),u,.25,d*.078,y+3,y+7.2,GLASS,"glass")
        for h in (2.6,7.6,9.5):
            g.box(at(end,0),u,1.3,d+.5,y+h-.24,y+h,IVORY)
    if primary:
        for i in range(3):
            m=(i-1)*w/3
            a,b=(at(m+t,d/2+.5) for t in (-w/6+1,w/6-1))
            g.sign("VALENCIA   STREET   CIRCUIT",b,a,y+7.24,y+8.94,NAVY,IVORY)
    return w


def sails(g,p,y):
    # Offset white cantilevers, deep terraces and two cores of Veles e Vents.
    c,u,v,w,d=g.axes(p)
    for i,(dx,dz,span,depth) in enumerate([(0,0,1,1),(-.07,.08,1.10,.99),(.03,-.05,.96,.96),(.12,0,.91,.94)]):
        ctr=c+u*dx*w+v*dz*d
        a,b=w*span,d*depth
        h=y+i*5.65
        g.box(ctr,u,a,b,h-.8,h+.38,IVORY)
        g.box(ctr,u,a-.65,b-.65,h+.38,h+.52,"#b49673")
        g.box(ctr-v*3,u,a*.66,b*.48,h+.53,h+5.3,GLASS,"glass")
        for side in (-1,1):
            q=ctr+v*(side*b*.5)
            g.rail(q-u*a/2,q+u*a/2,h+.52,STEEL)
            r=ctr+u*(side*a*.5)
            g.rail(r-v*b/2,r+v*b/2,h+.52,STEEL)
            for t in np.arange(-a*.32,a*.33,2.15):
                pos=ctr+u*t+v*(side*b*.24-3)
                g.box(pos,u,.10,.26,h+.55,h+5.4,STEEL)
        for s in (-.24,.24):
            for t in (-.31,.31):
                g.box(c+u*s*w+v*t*d,u,1.8,1.6,h-1,h+5.5,IVORY)
    g.box(ctr,u,a,b,h+4.85,h+6.4,IVORY)
    g.box(ctr,u,a*.55,b*.44,h+6.4,h+7.65,STEEL)


def crossing(g,p):
    # Two 70 m leaves, shown closed. The playable surface is already in
    # the continuous strip, so only model the underside, parapets and braces.
    c,u,v,w,d=g.axes(p)
    datum=g.site.site["heightBase"]
    for s in (-1,1):
        pivot=c+s*u*51
        g.post(pivot,6.6,-datum-1,-1.47,IRON)
        g.box(c+s*u*35,u,69.96,18,-1.44,-.52,STEEL,"metal")
        for k in (-1,1):
            edge=pivot+v*k*9.65
            g.box(edge,u,10,1.35,-datum-1,.54,IVORY)
            g.post(edge,1.1,.54,1.15,STEEL)
            for a,b in [(edge-u*5,edge+u*5)]:
                g.beam((*a,1.2),(*b,1.2),.56,IVORY)
            start=c+v*k*9.16
            tip=start+s*u*69.7
            g.beam((*start,-.84),(*tip,-.84),.76,IVORY)
            g.truss(start,tip,-1.55,-.56,STEEL,.12,3.8)
            # Diagonal arms at the pivot, outside the two catch fences.
            top=edge+v*k*1.15-s*u*7
            g.beam((*edge,.5),(*top,5.9),.67,IVORY)
            g.beam((*top,5.9),(*(edge-s*u*37),.42),.63,IVORY)
            g.beam((*top,5.9),(*(edge+s*u*9),.5),.40,IVORY)
            for t in (8,15,22,29):
                q=edge-s*u*t
                g.beam((*q,.2),(*q,5.8-(t-7)*.177),.095,STEEL)


def yacht(g,c,u,length,h,idx):
    v=np.array([-u[1],u[0]])
    def pt(x,z,dh):
        return (*(c+length*(x*u+z*v)),h+dh*length)
    outline=[(-.49,-.105),(.22,-.124),(.4,-.085),(.51,0),(.4,.085),(.22,.124),(-.49,.105)]
    for i,(x,z) in enumerate(outline):
        a,b=outline[i-1]
        g.m["painted"].quad(pt(x,z*.78,-.03),pt(x,z,.079),pt(a,b,.079),pt(a,b*.78,-.03),IVORY)
        g.beam(pt(a,b,.08),pt(x,z,.08),.09,STEEL)
    g.m["stone"].roof(shp.Polygon([pt(x,z,0)[:2] for x,z in outline]),h+.078*length,"#be976a")
    for j in range(1+(length>20)):
        y=h+length*(.078+.074*j)
        a=c-u*length*.055*j
        for z1,z2,col in [(0,.036,IVORY),(.036,.065,GLASS),(.065,.074,IVORY)]:
            g.box(a,u,length*(.53-.16*j),length*(.19-.045*j),y+length*z1,y+length*z2,col)
    if idx%3==0:
        g.beam(pt(.056,0,.14),pt(.056,0,1.05),.13,STEEL)
        for s in (-1,1):
            g.beam(pt(.056,0,1.04),pt(.39*s,0,.081),.047,STEEL)
    else:
        g.post(c-u*2,.115,h+.12*length,h+.27*length,STEEL)
        g.post(c-u*2,.44,h+.27*length,h+.27*length+.64,IVORY)


def marina(g):
    from water.surface import basins
    sea=next(b for b in basins(g.site) if b.kind=="ocean")
    occupied=[g.plan(i) for i in g.find("pier")]
    vessels=0
    # Quay berths follow the curved wall between the bridge and the railway.
    for s in range(1885,2370,14):
        i=np.abs(g.site.frames[:,9]-s).argmin()
        x,z,_,dx,dz=g.site.frames[i,:5]
        u=-np.array([dx,dz])/math.hypot(dx,dz)
        length=16+(s*7)%17
        for gap in (19,24,29,34):
            c=np.array([x,z])+u*(gap+length/2)
            limit=shp.LineString([c-u*length/2,c+u*length/2]).buffer(length*.15)
            if not sea.shape.contains(limit) or any(t.intersects(limit) for t in occupied):
                continue
            yacht(g,c,u,length,float(sea.level(c[None])[0]),vessels)
            occupied.append(limit)
            vessels+=1
            break
    for pier in g.find("pier"):
        p=g.plan(pier)
        c,u,v,w,d=g.axes(p)
        h=float(sea.level(c[None])[0])
        g.extrude(p,h-.55,h+1.4,STEEL,"stone","#b98e64")
        for t in np.arange(-w*.45,w*.46,14):
            for sign in (-1,1):
                a=v*sign
                center=c+u*t+a*(d/2+12.6)
                limit=shp.LineString([center-a*10,center+a*10]).buffer(3.2)
                if sea.shape.contains(limit) and not any(b.intersects(limit) for b in occupied):
                    yacht(g,center,a,20,h,vessels)
                    occupied.append(limit)
                    vessels+=1
    return vessels


def build(site,layer,stats,stands):
    g=City(site,layer)
    report={}
    for item in g.items:
        if item["kind"]!="landmark":
            continue
        name=item["name"]
        p=shp.orient_polygons(g.plan(item))
        c,u,v,w,d=g.axes(p)
        y,h=g.base(p),item["height"]
        if name.startswith("Tinglado"):
            report[name]=round(sheds(g,item,p,y),2)
        elif name=="Veles e Vents":
            sails(g,p,y)
        elif name=="La Marina swing bridge":
            crossing(g,p)
        elif name.startswith("Base"):
            glass=("#284756","#465969","#435d5c")[int(name[-1])%3]
            g.facade(p,y-.4,y+h,round(h/3.7),3.7,IVORY,glass,STEEL,sill=.28)
            g.box(c,u,w*.6,d*.75,y+h,y+h+.95,IVORY)
        elif name=="Muelle del reloj":
            g.facade(p,y-.7,y+10,2,4,OCHRE,GLASS,IVORY)
            for wide,low,top,col in [(8,10,17,IVORY),(6.7,17,20,OCHRE),(7.7,20,20.8,IVORY),(4,20.8,22,IRON)]:
                g.box(c,u,wide,wide,y+low,y+top,col)
            for side in (-1,1):
                at=c+v*side*4.08
                for a,b in zip(np.linspace(0,math.tau,25)[:-1],np.linspace(0,math.tau,25)[1:]):
                    g.beam((*(at+u*1.45*math.cos(a)),y+14+1.45*math.sin(a)),
                           (*(at+u*1.45*math.cos(b)),y+14+1.45*math.sin(b)),.14,IRON)
                for t,r in [(1.2,.92),(3.8,1.28)]:
                    g.beam((*at,y+14),(*(at+r*u*math.cos(t)),y+14+r*math.sin(t)),.13,IRON)
        elif name=="Quay viaduct":
            g.box(c,u,w,d,y+4.2,y+5.4,STEEL,"stone")
            for sign in (-1,1):
                g.box(c+sign*v*d/2,u,w,.6,y+5.4,y+6.5,IVORY,"stone")
            for t in np.arange(-w*.44,w*.45,17):
                g.box(c+t*u,u,2.3,d*.6,y-2,y+4.2,STEEL,"stone")
        elif name=="Rail terminal":
            for k in range(5):
                mid=c+u*(k-2)*23
                for sign in (-1,1):
                    q=mid+sign*v*12
                    g.lattice(q,u,2.2,y-1,y+15,"#d69a36",3,.17)
                g.box(mid,v,38,2.4,y+14.8,y+16.3,"#d6902e")
                g.box(mid+v*8,u,3,3,y+12.5,y+14.9,BLUE)
    report["yachts"]=marina(g)
    stats["valencia"]=report
    return g.finish()+g.signs()
