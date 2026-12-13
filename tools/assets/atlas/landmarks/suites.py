"""RF-3D-03 §7.2. Lift cores, roof profiles and the three turn complexes."""
from .geometry import (math, WHITE, PEARL, SHADOW, IRON, INK, corners, rectangle,
                       ellipse, edges)
from .pitblock import ringglass, aerials, CONCRETE
from .displays import panel


def loft(g,x,z,w,d,a,b,tint,trim,pitch=2.4):
    path=corners(x,z,w,d,min(1.45,d*.18))
    ringglass(g,path,a,b-.48,pitch,tint,trim,.73)
    g.block(corners(x,z,w+.68,d+.84,min(1.5,d*.18)),b-.48,b,trim)
    g.rim(path,a+.14,.26,IRON)


def riser(g,x,z,w,d,h,wall,trim):
    g.box(x,z,w,d,g.floor(x,z,w,d),h,wall,"mineral")
    g.box(x,z,w+.46,d+.46,h,h+.3,trim)
    n=round(h/4.42)
    a=x-w/2+.63
    b=x+w/2-.63
    z-=d/2+.024
    for j in range(1,n):
        y=j*h/n
        g.face((a,z),(b,z),y,y+.89,IRON,"glass")
        g.beam((a,z,y),(b,z,y),.16,PEARL)


def floodbank(g,x,z,y,width=2.4):
    # Static floodlight banks are separate from dynamic night lighting.
    for side in (-1,1):
        a=x+side*width*.36
        g.beam((a,z-1.6,y),(a,z,y+1.94),.135,IRON)
        g.beam((a,z,y),(a,z,y+1.94),.135,IRON)
    g.box(x,z,width,.46,y+1.7,y+2.32,IRON,"metal")
    for j in range(4):
        a=x+width*((j+.06)/4-.5)
        g.face((a+width*.217,z+.24),(a,z+.24),y+1.75,y+2.27,"#e8e2cd")


def gallery_roof(g):
    r=g.record
    key=r["design"]
    glass,trim=r["palette"]
    a,b,h=g.w/2,g.d/2,g.h
    levels={"atlanta":(36.1,33,36.1,33,36.1),"martinsville":(40.9,),
            "homestead":(35.9,39.7,35.9),"chicagoland":(49.8,55.8,50.1),
            "kansas":(35.1,40.5),"phoenix":(40.7,),"pocono":(27.5,26.8),
            "loudon":(25.3,34.2,25.9),"michigan":(31.4,39.8,31.4)}
    # Close the truss at concourse level and articulate any accessible
    # gallery where a wider public landing separates the two buildings.
    base=g.top
    z=b-.16
    g.beam((a,z,base-.87),(-a,z,base-.87),.21,trim,"metal",.83)
    if key in ("kansas","mile"):
        low=base-(5.42 if key=="kansas" else 3.48)
        g.panes((a-.34,z),(-a+.34,z),low,base-1.11,2.4,glass,PEARL,.67)
        g.box(0,z,g.w,.46,low-.41,low,trim)
        for j in range(7):
            x=(j/6-.5)*(g.w-.4)
            g.beam((x,z+.1,low-1.81),(x,z+.1,base-.61),.26,PEARL,"metal",.33)
    if key in ("talladega","kentucky"):
        # A plain place-name band, set in original type instead of logos
        # or advertising. Keep the rooftop viewing bar behind its rail.
        w=23.21 if key=="talladega" else 15.88
        height=w*226/2048
        g.box(0,b+.64,w,.52,h-.44,h-.44+height,IRON)
        panel(g,(w/2,b+.916),(-w/2,b+.916),h-.44,h-.44+height)
        if key=="talladega":
            for start,end in ((a,w/2),(-w/2,-a)):
                g.rail((start,b-.15),(end,b-.15),h,1.88,1.26,IRON)
            for x in (-a+2,-a+5,a-6,a-3):
                g.post(x,0,.129,h,h+3.68,IRON,"metal",8)
                g.lamp(x,0,h+3.68)
    for j,x in enumerate(r["cores"]):
        depth=5.1 if key in ("vegas","mile","pocono") else 9.3
        width=9.6 if key in ("atlanta","kansas","homestead","chicagoland") else 6.42
        z=-b-depth*.21
        top=levels[key][j] if key in levels else h-.73
        riser(g,x,z,width,depth,top,CONCRETE,trim)
    if key=="michigan":
        # Set-back service block and an almost square upper landing.
        g.box(0,-b-4.1,76.4,12.9,g.top-.42,31.48,SHADOW,"metal")
        g.box(-4,-b-10.6,14.3,11.8,26.1,39.8,PEARL)
        g.box(-4,-b-10.6,14.6,12.1,39.8,40.1,WHITE)
        for x in (-34.,32.):
            g.box(x,-b-7.6,4.87,4.64,g.floor(x,-b-7.6,4.87,4.64),g.top-.42,CONCRETE,"mineral")
    if key in ("fontana","atlanta","nashville","homestead","kansas","chicagoland"):
        for j in range(round(g.w/10)):
            x=g.w*((j+.5)/round(g.w/10)-.5)
            if any(abs(x-q[0])<q[2]*.5+1.6 for q in r["boxes"]):
                continue
            floodbank(g,x,b-.32,h)
    if key in ("phoenix","talladega","kansas","vegas","kentucky","loudon"):
        g.box(0,b+.1,g.w,.85,g.top-.75,g.top-.33,trim)
        g.rail((a-.15,b+.49),(.15-a,b+.49),g.top-.33,2.18,1.08,IRON)
    for k,(x,z,w,d,top) in enumerate(r["boxes"]):
        low=h
        for u,v,dx,dz,bottom in r["boxes"][:k]:
            if abs(x-u)<dx/2 and abs(z-v)<dz/2:
                low=bottom
        if key in ("mile","fontana") or z<-g.d*.25:
            g.box(x,z,w,d,low,top-.24,PEARL,"metal")
            g.box(x,z,w+.27,d+.27,top-.24,top,WHITE)
            for s in (-.24,.24):
                g.post(x+w*s,z,2.35,top,top+.41,IRON,"metal",10)
        else:
            loft(g,x,z,w,d,low,top,glass,trim,2.21)
    # Choose the highest accessible roof for the signal aerials.
    if r["boxes"]:
        x,z,w,d,top=max(r["boxes"],key=lambda q:q[-1])
        aerials(g,x,z,top)
    else:
        aerials(g,0,0,h)
    for i in range(round(g.w/30)):
        x=g.w*((i+.5)/round(g.w/30)-.5)
        if any(abs(x-box[0])<box[2]/2+2 for box in r["boxes"]):
            continue
        g.box(x,-b*.48,3.8,2.1,h,h+1.06,SHADOW)
        for s in (-1,1):
            g.post(x+s*.88,-b*.48,1.48,h+1.06,h+1.19,IRON)


def club(g):
    # Turn 1. The large rear block carries a forward projection stepped
    # down on the racetrack side. Keep the lower entry/terrace separate.
    a,b=g.w/2,g.d/2
    glass="#2b4856"
    red="#934239"
    shell="#c3b9a7"
    lower=g.floor(0,-7,g.w,27)
    g.block(corners(0,-7,g.w-1,27.8,2.4),lower,g.top,shell,"mineral")
    g.box(0,8,47,19,lower,g.top,PEARL,"mineral")
    for x in (-a+10,a-10):
        riser(g,x,-b+5,9.4,9.6,g.h-.69,shell,IRON)
    # The tall central glazing wraps the front and both splayed corners.
    for i in range(4):
        y=(i+.28)*5.02
        g.panes((-a+17,-20.97),(a-17,-20.97),y,y+2.45,3.3,glass,PEARL,.65)
        g.box(0,17.52,46.6,.41,y-.35,y,IRON)
        g.panes((23,17.62),(-23,17.62),y,y+2.9,2.62,glass,PEARL)
    g.box(0,9,54,24,g.top-.77,g.top,PEARL)
    for x in (-24.12,24.12):
        g.post(x,18.3,.76,g.grade(x,18.3)-.75,g.top,WHITE)
    g.rail((27,20.87),(-27,20.87),g.top,1.84,1.29,PEARL)
    dy=(g.h-g.top-.68)/5
    for level in range(5):
        h=g.top+level*dy
        lower=h+.57 if level==0 else h
        depth=30.4 if level<3 else 32.5
        w=42 if level<3 else 44.1
        g.block(corners(0,-6,g.w,depth,3.2),h,lower+.62,shell)
        ringglass(g,corners(0,-6,g.w-.53,depth-.5,3),lower+.62,h+dy,3.24,glass,PEARL)
        if level<4:
            g.block(corners(.81,13.4,w,17,2.6),h,h+.53,WHITE)
            ringglass(g,corners(.81,13.4,w-.39,16.9,2.6),h+.53,h+dy,2.6,glass,PEARL,.69)
        else:
            g.block(corners(.81,13.4,w+.7,17.7,2.6),h,h+.79,red)
            g.rim(corners(.81,13.4,w+.8,17.8,2.6),h+.8,.27,PEARL)
    g.block(corners(0,-6,g.w+.64,33.23,3.5),g.h-.68,g.h,red)
    g.sheet(corners(0,-6,g.w-.76,31.8,3.5),g.h+.035,"#41484b")
    g.box(0,-6,9,9.76,g.h,g.h+2.3,SHADOW)
    for x in (-16,-7,7,16):
        g.box(x,-10,5.6,3.6,g.h,g.h+1.48,IRON)
    aerials(g,0,-6,g.h+2.3)


def residence(g):
    # Both buildings turn slightly about their central lobby. The span
    # of each faceted wing follows chords of the orthophoto, not the
    # centre-line's radius. Local positive depth is the racing side.
    tx=g.record["design"]=="loneStar"
    wall=WHITE if tx else "#dbd3bf"
    roof="#5189ad" if tx else "#466d63"
    glass="#34576a" if tx else "#324e56"
    accent="#ad3a32" if tx else "#b8b2a1"
    levels=g.record["levels"]
    office=g.record["officeLevels"]
    n=7 if tx else 5
    a=g.w*.5
    depth=17.1 if tx else 17.96
    z0=1.6 if tx else 1.26
    flex=6.9 if tx else 3.08
    cap=g.h-3.46
    dz=(cap-1.9)/levels
    def pos(x,z):
        return x,z+z0+abs(x)*flex/a
    back=-depth/2
    front=depth/2
    for sign in (-1,1):
        x1,x2=sorted([0,sign*a])
        foot=[pos(x1,back),pos(x2,back),pos(x2,front),pos(x1,front)]
        low=min(g.grade(x,z) for x,z in foot)-.92
        g.block(foot,low,1.9,CONCRETE,"mineral")
        for i in range(levels):
            y=1.9+i*dz
            g.block(foot,y,y+.64,wall)
            g.block(foot,y+.64,y+dz,glass,"glass",False)
            for j in range(n*2+1):
                x=sign*a*j/(n*2)
                for side in (-1,1):
                    p=pos(x,side*depth/2)
                    g.beam((*p,y+.64),(*p,y+dz),.18 if j%2 else .48,wall)
            p=pos(sign*a,back)
            q=pos(sign*a,front)
            for t in (0,.18,.82):
                v=(p[1]*(1-t)+q[1]*t)
                g.box(p[0],v+1.5,.39,3,y+.64,y+dz,wall)
            if i>=office:
                # Rear apartments, with a red railing along Lone Star's
                # continuous balconies and recessed returns on both wings.
                p=pos(sign*9,back-1.96)
                q=pos(sign*(a-.64),back-1.96)
                path=[p,q,(q[0],q[1]+2.16),(p[0],p[1]+2.16)]
                g.block(path if sign>0 else path[::-1],y-.08,y+.27,wall)
                g.rail(p,q,y+.27,2.12,1.16,accent)
                for j in range(n+1):
                    x=9+(a-9.64)*j/n
                    p=pos(sign*x,back-1.81)
                    g.beam((*p,y+.27),(*p,y+dz),.36,wall)
                    g.beam((*p,y+.78),(*pos(sign*x,back),y+.78),.1,accent)
        g.block(foot,cap,cap+.64,wall)
        for j in range(3 if tx else 4):
            x=sign*a*(j+.63)/(3 if tx else 4)
            z=pos(x,2)[1]
            g.box(x,z,3.95,4.62,cap+.64,cap+1.62,PEARL)
            g.post(x,z,2.36,cap+1.62,cap+1.82,IRON)
        # Standing seams in the slanted rear return.
        p,q=pos(x1,back+.4),pos(x2,back+.4)
        g.quad((*p,cap+.66),(*pos(x1,back+5),g.h),(*pos(x2,back+5),g.h),(*q,cap+.66),roof,"metal")
        for j in range(n*3+1):
            x=sign*a*j/(n*3)
            g.beam((*pos(x,back+.4),cap+.72),(*pos(x,back+5),g.h+.03),.095,roof)
        xx,z=pos(sign*(a-.85),0)
        g.box(xx,z,2.11,depth+.57,.61,g.h,wall)
    # The main stairwell is deliberately distinct. The blue atrium in
    # Texas has an angular crown. Tara Place has a curved glazed return.
    z=-g.d/2+4.18
    high=g.h+(5.2 if tx else 5.7)
    shell=corners(0,z+2,18.5,14.06,1.7) if tx else ellipse(17.6,16.8,24,0,z+2.9)
    g.block(shell,g.floor(0,z+2,17,13),1.9,wall,"mineral")
    ringglass(g,shell,1.9,high-3,2.74,glass,PEARL)
    for i in range(1,levels+1):
        g.rim(shell,1.9+i*dz,.24,wall)
    g.block(shell,high-3,high-2.67,wall)
    crown=corners(0,z+2,2,2,.32) if tx else ellipse(14,13,24,0,z+2.9)
    g.taper(shell,crown,high-2.67,high,roof,"metal",True)
    g.box(0,z+8.8,13.9,8.5,g.floor(0,z+8.8,13.9,8.5),cap,wall)
    hood=ellipse(15.1,10.45,24,0,z-2.84)
    g.block(hood,5.51,6.12,roof)
    for x in (-5.1,5.1):
        g.post(x,z-5.73,.46,g.grade(x,z-5.73)-.63,5.51,PEARL)
    for s in (-1,1):
        g.lamp(s*(a-1),pos(s*a,0)[1],g.h,.19)
