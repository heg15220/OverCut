"""RF-3D-03 §7.2. Elevated media suites, trilon leaderboards and victory lane."""
from .geometry import (math, TAU, PEARL, WHITE, SHADOW, IRON, INK, BLUE, ellipse,
                       edges, rectangle, corners)
from .pitblock import ringglass, aerials, CONCRETE
from .displays import panel
from .suites import gallery_roof


def pressbox(g):
    # The long axis is along the back of the grandstand. Positive local
    # depth faces the track. Supports stop under the slab, with an open
    # structure behind the spectators rather than a solid extrusion.
    y=g.top
    w,d=g.w,g.d
    daytona=g.record["design"]=="daytonaPress"
    clear=g.record["levels"]
    slab=.59 if daytona else .36
    height=(g.h-y-(1.64 if daytona else .56))/clear
    count=max(3,round(w/9.81))
    for k in range(count+1):
        x=(k/count-.5)*(w-1.42)
        for side in (-1,1):
            z=side*(d/2-.83)
            low=g.grade(x,z)-.86
            g.beam((x,z,low),(x,z,y),.51 if daytona else .36,SHADOW,"metal",.54,True)
            if k<count and k%3==0:
                u=x+(w-1.42)/count
                g.beam((x,z,low),(u,z,y),.25,IRON)
                g.beam((x,z,y),(u,z,low),.25,IRON)
        g.beam((x,-d*.5,y-.56),(x,d*.5,y-.56),.48,PEARL,"metal",.93)
        if k%4==0:
            g.beam((x,-d*.4,y*.63),(x,d*.44,y-.56),.29,IRON)
            g.beam((x,d*.4,y*.63),(x,-d*.44,y-.56),.29,IRON)
    # A continuous concourse wall and two recessed balcony bands close
    # the gap between the last public seating row and the first suite.
    z=d/2-.23
    g.face((w/2,z),(-w/2,z),-.41,y-.93,"#77818b","mineral")
    if daytona:
        for i in range(2):
            h=y-4.9*(i+1)
            g.panes((w/2-.35,z+.07),(.35-w/2,z+.07),h,h+2.91,3.54,
                    "#424f57",PEARL)
            g.beam((w/2,z+.18,h),(-w/2,z+.18,h),.33,PEARL,"metal",.57)
            g.beam((w/2,z+.18,h+3.16),(-w/2,z+.18,h+3.16),.37,SHADOW,"metal",.44)
    for k in range(clear):
        h=y+k*height
        depth=d if k==0 else d+.84
        g.box(0,0,w,depth,h-.33,h+slab,PEARL)
        tint=("#374e5f","#26455b","#2b4a60")[min(k,2)]
        metal=WHITE if k==0 else IRON
        if not daytona:
            tint,metal=g.record["palette"]
        glass=corners(0,0,w-.39,depth-.41,.93)
        ringglass(g,glass,h+slab,h+height-.33,2.77,tint,metal,.62)
        if k:
            g.rim(glass,h+height-.63,.17,IRON)
        for j in range(count+1):
            x=(j/count-.5)*(w-2.53)
            g.box(x,depth/2,.27,.39,h+slab,h+height-.33,metal)
    roof=y+clear*height
    g.box(0,0,w+.66,d+1.67,roof-.33,g.h,WHITE)
    g.rail((-w/2,-d*.45),(w/2,-d*.45),g.h,3.54,1.03,SHADOW)
    if daytona:
        # The 2018 returns show a raised equipment room off centre and
        # stepped rear masses. The checker band is original neutral signage.
        g.box(-40.6,-9.41,23.04,9.78,g.h,49.8,PEARL,"metal")
        g.box(16.2,-11.83,20.71,19.84,y,45.21,SHADOW,"metal")
        for x in (-65.1,-38.9,19.46,62.88):
            z=-d*.56
            g.box(x,z,7.44,6.35,g.floor(x,z,7.44,6.35),y,CONCRETE,"mineral")
            for j in range(6):
                h=3.1+j*4.44
                g.box(x,z-3.19,7.15,.22,h,h+.86,IRON,"metal")
            if x!=-38.9:
                g.box(x,z,11.38,4.52,g.h,g.h+1.62,SHADOW)
                g.post(x,z,1.32,g.h+1.58,g.h+1.77,INK,"metal",12)
            aerials(g,x,2.53,g.h)
        for j in range(28):
            x=-77.56+j*5.69
            g.beam((x,d*.49,g.h+.08),(x,d*.71,g.h+.46),.09,SHADOW)
            g.beam((x-1.21,d*.71,g.h+.46),(x+1.21,d*.71,g.h+.46),.29,INK)
        for left in (-74.33,58.74):
            for i in range(17):
                x=left+i*.875
                for j in range(2):
                    if (i+j)%2==0:
                        z=d/2+.86
                        h=roof-.26+j*.86
                        g.face((x+.875,z),(x,z),h,h+.86,INK)
    else:
        gallery_roof(g)


def trilon(g):
    a=g.w/2
    b=g.w/math.sqrt(3)/2
    corners=[(-a,-b),(a,-b),(0,2*b)]
    led=g.record["panelM"]
    base=g.h-led-.4
    g.post(0,0,2.48,g.floor(0,0,2.62,2.62),.44,SHADOW,"mineral",12)
    g.post(0,0,1.36,.44,base,PEARL,"metal",12)
    g.block([(x*.964,z*.964) for x,z in corners],base-.21,g.h,INK)
    g.rim(corners,base,.12,PEARL)
    g.rim(corners,g.h-.38,.14,PEARL)
    for p,q in edges(corners):
        panel(g,p,q,base,g.h-.4,1286/1408,.002,1403/1408,.997)
        g.beam((*p,base-.29),(*p,g.h+.11),.126,IRON)
        g.beam((0,0,base-3.11),(*p,base-.12),.23,SHADOW)
        if g.record["era"]<2022:
            for j in range(10):
                h=base+(j+1)*led/11
                g.beam((*p,h),(*q,h),.063,SHADOW)
    g.lamp(0,0,g.h,.22)


def screen(g):
    # Dimension the rear lattice from the active face, with narrower
    # bays and two access catwalks on the larger Texas installation.
    w,h=g.record["panelM"]
    a=g.w/2
    z=-g.d*.31
    low=g.top
    large=w>40
    fields=9 if large else 3
    for j in range(fields+1):
        x=(j/fields-.5)*w*.89
        for sign in (-1,1):
            v=sign*g.d*.27
            g.box(x,v,1.58,1.67,g.floor(x,v,1.58,1.67),.36,PEARL,"mineral")
            g.post(x,v,.54,.36,g.h-.22,IRON,"metal",8)
            if j<fields:
                u=x+w*.89/fields
                joints=[.63,low]
                if large:
                    joints.extend([low+h/3,low+2*h/3])
                joints.append(g.h-.29)
                for y,top in zip(joints,joints[1:]):
                    g.beam((x,v,y),(u,v,top),.16,SHADOW)
                    g.beam((x,v,top),(u,v,y),.16,SHADOW)
        g.beam((x,-g.d*.27,.55),(x,g.d*.27,low-.35),.216,IRON)
        g.beam((x,g.d*.27,.55),(x,-g.d*.27,low-.35),.216,IRON)
    g.box(0,z+.31,g.w,.64,low-.32,g.h,INK,"metal")
    panel(g,(-w/2,z-.043),(w/2,z-.043),low,low+h,.001,.001,1279/1408,607/768)
    g.box(0,0,g.w,g.d,low-.48,low-.31,SHADOW,"metal")
    g.rail((a-.34,g.d*.45),(.34-a,g.d*.45),low-.31,1.62,1.08,PEARL)
    if large:
        for k in (1,2):
            y=low+k*h/3
            g.box(0,g.d*.36,g.w,2.1,y-.2,y,SHADOW,"metal")
            g.rail((a-.34,g.d*.48),(.34-a,g.d*.48),y,2.2,1.08,PEARL)
    for j in range(5):
        y=low+j*h/4
        g.beam((-a,g.d*.29,y),(a,g.d*.29,y),.22,PEARL)
    g.box(0,0,g.w,g.d,g.h-.19,g.h,PEARL)
    for x in (-a+.32,a-.32):
        g.lamp(x,0,g.h,.18)


def flagbox(g):
    y=g.top
    a=g.w/2
    b=g.d/2
    x=-g.record["postSetback"]
    # On a bank the footing belongs to the verge, not to the deck's
    # centre projected onto the lower, cambered racing surface.
    g.base+=g.grade(x,0)
    # A coarse fallback grid can sample beneath the banked back of
    # the verge. Preserve the deck clearance in both terrain modes
    # and extend the footing down to its true surface. The RX variant
    # uses a different course about 300 m away from this flag stand.
    frames=g.site.frames
    d2=((frames[:,:2]-g.center)**2).sum(axis=1)
    k=d2.argmin()
    if d2[k]<20**2:
        g.base=max(g.base,float(frames[k,2]))
    low=g.floor(x,0,1.31,g.d)
    g.box(x,0,1.31,g.d,low,.49,PEARL,"mineral")
    for s in (-1,1):
        z=s*b*.79
        g.beam((x,z,.44),(x,z,y),.29,SHADOW)
        g.beam((x,z,y-.51),(a-.21,z,y-.51),.223,IRON,"metal",.32)
        g.beam((x,z,y-2.49),(a-.48,z,y-.63),.18,PEARL)
        g.beam((a-.11,z,y),(a-.11,z,g.h-.23),.094,PEARL)
        g.beam((-a+.11,z,y),(-a+.11,z,g.h-.23),.094,PEARL)
        g.rail((x,z),(a,z),y,1.27,1.09,IRON)
    g.box((x+a)*.5,0,a-x,g.d,y-.31,y,SHADOW,"metal")
    g.box(0,0,g.w,g.d,y,y+.86,IRON)
    g.box(0,0,g.w+.32,g.d+.24,g.h-.21,g.h,SHADOW,"metal")
    for k in range(15):
        h=y*k/15
        g.beam((x-.48,-.41,h),(x-.48,.41,h),.089,PEARL)
    for s in (-1,1):
        g.beam((x-.48,s*.41,.14),(x-.48,s*.41,y+1.13),.089,IRON)
    for i in range(5):
        z=-b+i*g.d/5
        for j in range(2):
            h=y+j*.41
            g.face((a+.02,z),(a+.02,z+g.d/5),h,h+.41,WHITE if (i+j)%2 else INK)


def victory(g):
    a=g.w/2
    d=g.d/2
    g.box(0,0,g.w,g.d,g.floor(0,0,g.w,g.d),.096,"#777e83","mineral")
    for j in range(5):
        y=.41*(j+1)
        g.box(5.42,-d+.58+j*.91,32.91,.944,.096,y,SHADOW if j%2 else IRON)
        g.box(a-.58-j*.91,1.71,.944,13.33,.096,y,SHADOW if j%2 else IRON)
    g.rail((-10.91,-d+.12),(a-.17,-d+.12),2.05,1.46,1.14,PEARL)
    g.rail((a-.17,-d+.12),(a-.17,d-.11),2.05,1.46,1.14,PEARL)
    g.box(4.44,d-.58,20.62,1.07,.096,g.h,IRON)
    for j in range(17):
        x=-5.66+j*1.17
        for k in range(3):
            y=.21+k*1.12
            if (j+k)%2:
                g.face((x,d-1.14),(x+1.17,d-1.14),y,y+1.12,WHITE)
    for sign in (-1,1):
        g.post(-17.51,sign*4.32,.19,g.grade(-17.51,sign*4.32)-.25,4.65,SHADOW,"metal",8)
        g.lamp(-17.51,sign*4.32,4.65,.21)
