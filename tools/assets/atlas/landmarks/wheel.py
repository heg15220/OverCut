"""RF-3D-03 §7.2. Paired truss rims, inclined bearings and suspended cabins."""
from .geometry import math, TAU, WHITE, PEARL, SHADOW, IRON, INK, corners, edges, rectangle


def axle(g,u,v,h,r,length,color,segments):
    # Circular profile in the vertical plane. The tube runs along +v.
    side = length/2
    circle = [(u+r*math.cos(TAU*i/segments),h+r*math.sin(TAU*i/segments)) for i in range(segments)]
    for (x,y),(xx,yy) in edges(circle):
        g.quad((x,v-side,y),(xx,v-side,yy),(xx,v+side,yy),(x,v+side,y),color)
    for sign in (-1,1):
        p = [g.point(x,v+side*sign,y) for x,y in circle]
        tris = [t for i in range(1,len(p)-1) for t in ((0,i,i+1) if sign>0 else (0,i+1,i))]
        g.m["painted"].add(p,tris,color)


def cabin(g,x,h,body,trim):
    # Separate window band and tapered sill. The hinge remains horizontal
    # around the whole rim, so the cars hang vertically at every station.
    w = g.record["cabinM"]
    low = corners(x,0,w*.78,1.54,.34)
    belt = corners(x,0,w,1.91,.39)
    cap = corners(x,0,w*.94,1.84,.38)
    g.taper(low,belt,h-2.17,h-1.56,body)
    g.sheet(low,h-2.17,IRON,"metal",True)
    g.taper(belt,cap,h-1.56,h-.55,"#375a70","glass")
    g.taper(cap,low,h-.55,h-.33,body)
    g.sheet(low,h-.33,trim)
    for i in (0,1,4,5):
        g.beam((*belt[i],h-1.57),(*cap[i],h-.52),.06,trim,"painted")
    for s in (-1,1):
        g.beam((x,s*.53,h-.33),(x,s*.53,h+.01),.11,trim)
        g.beam((x-.59,s*.955,h-1.57),(x+.59,s*.955,h-1.57),.048,trim)
    g.beam((x,-1.34,h),(x,1.34,h),.155,IRON)


def wheel(g):
    jp = g.site.id==106
    pike = g.site.id==151
    colors = ("#d34439","#e1bd46","#3799a4","#3769a3","#864992","#d56e3d")
    n = g.record["cabins"]
    body = "#c92829" if jp else "#e1e3df"
    trim = "#e7e6db" if jp else "#3589aa"
    rim = "#ebede9" if jp else "#bbc6cc"
    r = (g.record["diameterM"]-2.32)/2
    hub = g.h-1.08-r
    feet = [g.offset(p) for p in g.record["legs"]]
    for x,z in feet:
        sign = 1 if z>0 else -1
        grade = g.grade(x,z)
        foot = g.floor(x,z,2.4,2.4)
        g.box(x,z,2.42,2.42,foot,grade+.28,"#a3a6a2","mineral")
        g.box(x,z,1.64,1.64,grade+.28,grade+.56,IRON,"metal")
        g.beam((x,z,grade+.56),(0,sign*3.23,hub),.78,WHITE,"painted",.91,True)
        g.beam((x,z,grade+.56),(0,sign*2.35,hub-.32),.25,SHADOW)
        for t in (.26,.57,.79):
            y=(grade+.56)*(1-t)+hub*t
            g.beam(((1-t)*x,(1-t)*z+t*sign*3.23,y),
                   ((1-t)*x,(1-t)*z+t*sign*2.35,y-.32*t),.21,PEARL)
        if x>0:
            g.beam((x,z,grade+.68),(-x,z,g.grade(-x,z)+.68),.34,SHADOW)
    axle(g,0,0,hub,1.13,7.64,IRON,18)
    for sign in (-1,1):
        axle(g,0,sign*3.26,hub,1.57,.79,WHITE,20)
        axle(g,0,sign*3.94,hub,2.03,.22,body,24)
        axle(g,0,sign*4.11,hub,1.51,.17,WHITE if jp else "#efad31",20)
        axle(g,0,sign*4.24,hub,.73,.11,body,16)
    def p(i,radius,v):
        a=TAU*i/n
        return radius*math.sin(a),v,hub-radius*math.cos(a)
    for i in range(n):
        for s in (-1,1):
            v=1.34*s
            for radius,width in ((r,.18),(r-1.36,.15),(r*.72,.087),(r*.42,.068)):
                g.beam(p(i,radius,v),p(i+1,radius,v),width,rim)
            # Alternating members close the outer triangle and inner star.
            g.beam(p(i,r,v),p(i+1,r-1.36,v),.087,rim)
            g.beam(p(i,r-1.36,v),p(i+1,r,v),.069,rim)
            g.beam(p(i,1,s*.79),p(i,r,v),.132 if i%2==0 else .094,rim)
            g.beam(p(i,2.3,s*.83),p(i+1,r*.72,v),.054,PEARL)
            if i%2==0:
                g.beam(p(i,r,v),p(i+1,r,-v),.084,PEARL)
        g.beam(p(i,r-1.36,-1.34),p(i,r-1.36,1.34),.091,rim)
        x,_,h=p(i,r,0)
        cabin(g,x,h,colors[i%len(colors)] if pike else body,WHITE if pike else trim)
    # Loading stage follows the height of the lowest floor. Clearance to
    # the rim stays open. Use the surveyed terrain under each column.
    deck = hub-r-2.22
    g.box(0,0,13.7,7.9,deck-.24,deck,SHADOW,"metal")
    for x in (-5.85,-1.95,1.95,5.85):
        for z in (-3.46,3.46):
            g.beam((x,z,min(deck-.32,g.grade(x,z)-.35)),(x,z,deck),.32,IRON)
    for s in (-1,1):
        g.rail((-6.82,3.89*s),(6.82,3.89*s),deck,1.9)
        for x in (-6.6,0,6.6):
            g.beam((x,3.61*s,deck),(x,3.61*s,deck+2.81),.14,PEARL)
        g.box(0,3.13*s,13.76,1.92,deck+2.68,deck+2.85,body)
