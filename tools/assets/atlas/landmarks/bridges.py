"""RF-3D-03 §7.2. Road clearances, bridge decks, approaches and Jerez mirador."""
from .geometry import (math, TAU, PEARL, WHITE, IRON, SHADOW, INK, BLUE, ellipse,
                       edges, rectangle)


def pier(g,x,z,w,d,top):
    bottom=g.floor(x,z,w,d)
    if bottom>=top-.08:
        return
    g.box(x,z,w,d,bottom,top,"#adafa9","mineral")
    a=min(top-.05,max(bottom+.14,g.grade(x,z)+.36))
    if a>bottom:
        g.box(x,z,w+.28,d+.28,bottom,a,"#808680","mineral")


def stairs(g,x,z,dx,dz,top,width):
    # Straight treads sized to reach the actual hillside. The two outer
    # handrails and girders follow the gradient along the entire run.
    along=math.hypot(dx,dz)
    foot=g.grade(x+dx,z+dz)-.12
    ux,uz=dx/along,dz/along
    steps=max(3,round(abs(top-foot)/.175))
    def p(i,side,height):
        return x+dx*i/steps-side*uz,z+dz*i/steps+side*ux,height
    def y(i):
        return top+(foot-top)*i/steps
    w=width/2
    for i in range(steps):
        g.quad(p(i,-w,y(i)),p(i,w,y(i)),p(i+1,w,y(i)),p(i+1,-w,y(i)),PEARL,"mineral")
        if abs(y(i)-y(i+1))>.0001:
            g.quad(p(i+1,-w,y(i+1)),p(i+1,-w,y(i)),p(i+1,w,y(i)),p(i+1,w,y(i+1)),
                   SHADOW,"mineral")
    for s in (-w,w):
        g.beam(p(0,s,top+1.18),p(steps,s,foot+1.18),.081,IRON)
        g.beam(p(0,s,top+.54),p(steps,s,foot+.54),.056,PEARL)
        g.beam(p(0,s,top-.25),p(steps,s,foot-.25),.21,SHADOW,"metal",.51)
        for i in range(0,steps,max(2,round(steps*1.72/along))):
            g.beam(p(i,s,y(i)-.23),p(i,s,y(i)+1.2),.069,IRON)
    g.quad(p(0,-w,top-.42),p(steps,-w,foot-.42),p(steps,w,foot-.42),p(0,w,top-.42),IRON,"metal")


def arch(g):
    half=g.w/2
    depth=g.d/2
    h=g.top
    tire="#292f36"
    line="#dab338"
    n=48
    def section(i):
        # Sagitta of the crown set separately from the soffit of the deck.
        t=2*i/n-1
        return half*t,g.h-5.01*t*t,h+1.13*(1-t*t)
    g.box(0,0,g.w,g.d-.43,h,h+.69,SHADOW,"mineral")
    for i in range(n):
        x,y,b=section(i)
        u,v,c=section(i+1)
        for s in (-1,1):
            def strip(k,j,z,color):
                a=b+k*(y-b)
                d=c+k*(v-c)
                e=b+j*(y-b)
                f=c+j*(v-c)
                poly=[(x,z*s,a),(x,z*s,e),(u,z*s,f),(u,z*s,d)]
                g.quad(*(poly if s<0 else poly[::-1]),color)
            strip(0,1,depth,tire)
            strip(.84,.9,depth+.029,line)
            strip(.13,.185,depth+.024,line)
            strip(.96,1,depth+.017,"#3d4851")
            if i%2==0:
                strip(.23,.25,depth+.032,"#757f83")
            g.beam((x,s*(depth-.11),y-.07),(u,s*(depth-.11),v-.07),.19,INK)
        g.quad((x,-depth,y),(x,depth,y),(u,depth,v),(u,-depth,v),tire)
        g.quad((x,-depth,b),(u,-depth,c),(u,depth,c),(x,depth,b),SHADOW)
        if i%2==0:
            for s in (-1,1):
                g.beam((x,.2*s,y+.04),(u,depth*s,v+.04),.178,INK,"painted",.091)
    for s in (-1,1):
        a,b=s*(half-.78),s*half
        pier(g,a,0,1.15,g.d-.54,h)
        g.box(a,0,1.9,g.d-.21,h-.35,h+.21,PEARL,"mineral")
        g.box(b,0,.2,g.d,h+2.87,h+3.13,WHITE)
        stairs(g,b,0,s*19.1,0,h+.66,g.d-.81)


def bridge(g):
    # The current Laguna span crosses both asphalt and the pit lane. Set
    # all supports at the outer abutments, leaving the central span clear.
    half=g.w/2
    h=g.top
    top=g.h
    g.box(0,0,g.w,g.d,h,h+.58,"#adaea6","mineral")
    for s in (-1,1):
        x=s*(half-1.42)
        for v in (-1.62,1.62):
            pier(g,x,v,1.31,1.08,h)
        g.box(x,0,2.1,g.d+.24,h-.75,h+.05,PEARL,"mineral")
        z=s*(g.d/2-.16)
        g.beam((-half,z,h+.51),(half,z,h+.51),.21,IRON,"metal",.36)
        g.beam((-half,z,top),(half,z,top),.29,PEARL,"metal",.39,True)
        for i in range(17):
            u=-half+g.w*i/16
            g.beam((u,z,h+.57),(u,z,top),.17,WHITE)
            if i!=16:
                g.beam((u,z,h+.59 if i%2 else top),
                       (u+g.w/16,z,top if i%2 else h+.59),.139,PEARL)
        # Recessed coloured fascia modules without copied ad graphics.
        for i,shade in enumerate(("#224e77","#f1eee9","#b32c2e")):
            u=-g.w/3+i*g.w/3
            g.box(u,s*(g.d/2),g.w/3-.058,.16,h+.61,top-.32,shade)
            g.box(u,s*(g.d/2+.088),g.w/3-.18,.044,h+.81,h+.91,IRON)
        for i in range(7):
            u=(-3+i)*1.9
            g.beam((u-1.06,s*(g.d/2+.14),h+1.43),
                   (u+.2,s*(g.d/2+.14),top-.98),.47,INK if i!=5 else "#cb372e","painted",.07)
        stairs(g,x,g.d/2,0,23.5,h+.58,3.54)
        g.rail((s*half,-g.d/2),(s*half,g.d/2),h+.58,1.38)
    # Open steel overhead ties. Preserve daylight through the central space.
    for i in range(9):
        x=-half+g.w*i/8
        g.beam((x,-g.d/2,top),(x,g.d/2,top),.168,PEARL)


def skyway(g):
    h=g.top
    g.box(0,0,g.w,g.d,h,h+.43,WHITE)
    g.box(0,0,g.w,g.d,g.h-.49,g.h,WHITE)
    for s in (-1,1):
        z=s*(g.d/2-.23)
        g.panes((s*g.w/2,z),(-s*g.w/2,z),h+.43,g.h-.49,1.42,"#5b8399",PEARL,.67)
        for i in range(10):
            x=-g.w/2+g.w*i/10
            g.beam((x,z+.06*s,h+.35 if i%2 else g.h-.46),
                   (x+g.w/10,z+.06*s,g.h-.46 if i%2 else h+.35),.143,WHITE)
        g.box(s*(g.w/2-.73),0,1.46,g.d,h+.4,g.h-.42,IRON)
        g.box(s*(g.w/2-.81),0,1.82,g.d+.41,h-.64,h+.1,SHADOW)
        # Wing elevation changes across the garage forecourt. The eastern
        # landing is enclosed by a separate vestibule above the roof.
        if s==1:
            g.box(g.w/2-.33,0,3.26,g.d-.24,h-2.51,g.h-.11,BLUE,"glass")


def saucer(g):
    x=g.record["pierM"]
    # The stem lands at the infield side of the pit lane. The cantilever
    # carries the whole saucer, including the underside over the road.
    h=g.top
    g.post(x,0,5.63,g.floor(x,0,5.6,5.6),g.h-3.23,WHITE,"mineral",24)
    g.post(x,0,6.17,h+3.13,h+3.62,SHADOW,"metal",24)
    g.box(x/2,0,-x,5.74,h+2.8,h+3.65,WHITE)
    for s in (-1,1):
        g.beam((x,s*2.35,h-1.47),(-6.48,s*2.35,h+3.21),.89,WHITE,"painted",1.58,True)
        g.panes((x if s<0 else -12,s*2.51),(-12 if s<0 else x,s*2.51),
                h+3.65,g.h-2.78,1.39,"#4f7689",WHITE)
    g.box(x/2-4.1,0,-x-7.6,6.1,g.h-2.78,g.h-2.25,WHITE)
    n=56
    def circle(d):
        return ellipse(d,d,n)
    g.block(circle(9.7),h,h+.53,SHADOW)
    g.taper(circle(9.7),circle(25.71),h+.53,h+3.62,WHITE)
    g.block(circle(26.51),h+3.62,h+4.23,"#cad3d9")
    g.block(circle(26.83),h+4.23,h+4.51,INK)
    for a,b in edges(circle(25.8)):
        g.face(a,b,h+4.51,g.h-2.57,"#476f85","glass")
        g.beam((*a,h+4.49),(*a,g.h-2.57),.114,PEARL)
    g.block(circle(g.w),g.h-2.76,g.h-2.28,WHITE)
    g.taper(circle(g.w),circle(9.51),g.h-2.28,g.h-.64,"#dedfda")
    g.block(circle(9.62),g.h-.64,g.h,PEARL)
    g.block(circle(7.31),g.h,g.h+.12,WHITE)
    for i in range(0,n,2):
        a=i*TAU/n
        def p(r,y):
            return r*math.cos(a),r*math.sin(a),y
        g.beam(p(4.81,h+.48),p(12.81,h+3.62),.146,PEARL)
        g.beam(p(12.82,g.h-2.9),p(16.52,g.h-2.76),.12,PEARL)
