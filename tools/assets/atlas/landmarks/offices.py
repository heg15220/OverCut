"""RF-3D-03 §7.2. Control and hospitality buildings surveyed by venue."""
from .geometry import (math, TAU, PEARL, WHITE, SHADOW, IRON, INK, BLUE, ellipse,
                       edges, rectangle, corners)
from .pitblock import (ringglass, clerestory, shade, aerials, CONCRETE, DEEP,
                       GUN, RED)


def railing(g,outline,h,col=PEARL):
    for a,b in edges(outline):
        g.rail(a,b,h,2.1,1.12,col)


def roof(g,x,z,w,d,y,h,color,clip=.2):
    # Two pitched sides with short hip returns across the ridge.
    base=rectangle(x,z,w,d)
    ridge=rectangle(x,z,w-clip*2,.24)
    g.taper(base,ridge,y,h,color)
    g.sheet(base,y,SHADOW,"metal",True)
    g.sheet(ridge,h,color)
    g.rim(base,y,.15,PEARL)


def baden(g):
    # Curved triangular perimeter digitised from OSM way 232009816.
    plan=[(9.1,-13.6),(12,-8.3),(13.7,-2.7),(13.7,5.3),(12.3,11.2),
          (11.1,13.6),(5,13.6),(.3,13),(-2,12),(-7.8,8.8),(-11.6,5.5),
          (-13.7,2.2),(-11,-3.3),(-7.5,-7.2),(-3.2,-10.1),(1.8,-12.6),(5.5,-13.6)]
    def inset(factor):
        return [(x*factor,z*factor) for x,z in plan]
    g.box(2.67,0,9.79,8.59,g.floor(2.67,0,9.79,8.59),18.27,"#494a49","mineral")
    for x,z in ((8.1,-12),(9.9,11.5),(-12.15,2.03)):
        g.post(x,z,1.46,g.grade(x,z)-.72,17.1,PEARL,"mineral",12)
        g.post(x,z,2.34,16.14,17.19,WHITE,"mineral",12)
    g.box(1,0,19.74,16.93,g.floor(1,0,19.74,16.93),4.1,CONCRETE,"mineral")
    clerestory(g,-9.41,11.42,-8.23,16.53,4.1,3.55,DEEP,PEARL,IRON)
    clerestory(g,-8.8,11.33,-7.62,15.92,7.65,3.51,DEEP,PEARL,IRON)
    g.box(1,0,21.13,17.03,11.16,11.72,INK)
    g.block(plan,16.91,17.84,WHITE)
    for k in range(2):
        y=17.84+k*4.31
        ringglass(g,inset(.986),y,y+2.67,2.19,"#425966" if k else "#2f4652",WHITE)
        g.block(plan,y+2.67,y+4.31,WHITE)
    g.block(inset(.71),g.h,29.24,IRON)
    g.block(inset(.73),29.24,29.48,PEARL)
    railing(g,inset(.964),g.h)
    aerials(g,2,1.11,29.48)


def ravenol(g):
    # Concrete podium, three-storey glazed administration wing and
    # two-storey timing office below the checked starter's panel.
    g.box(-8.57,.79,14.23,9.4,g.floor(-8,.79,14.3,9.4),.59,INK,"mineral")
    for j in range(3):
        y=.59+j*3.34
        clerestory(g,-16.3,-.89,-4.91,10.98,y,3.34,"#536873","#d0d5d4",WHITE)
    railing(g,rectangle(-8.6,.59,14.98,10.68),g.h,IRON)
    g.box(8.13,-1.92,14.37,8.78,g.floor(8,-1.92,14.37,8.78),2.95,CONCRETE,"mineral")
    clerestory(g,.78,16.27,-6.69,9.32,2.95,3.62,"#45606b","#d0d5d4",WHITE)
    railing(g,rectangle(8.54,-2.03,15.27,8.79),6.57,IRON)
    g.box(11.98,-4.92,6.37,.32,6.58,8.68,PEARL)
    for i in range(10):
        for j in range(4):
            if (i+j)%2:
                x=8.91+i*.617
                y=6.67+j*.48
                g.face((x,-5.12),(x+.617,-5.12),y,y+.48,INK)
    for x in (-1.84,2.21):
        g.box(x,-2.6,.76,.76,g.grade(x,-2.6)-.84,10.82,WHITE,"mineral")
    g.box(.48,-2.83,6.88,5.33,10.55,11.17,PEARL)
    # The tall gold can has a stepped shoulder and ridged lid. No brand art.
    sections=[(11.17,.54,5.96,4.22),(11.86,.54,6.1,4.36),(18.93,.54,5.96,4.22),
              (20.32,.36,5.76,4.06),(21.67,-.71,3.36,3.47),(22.25,-.87,3.01,3.1)]
    for (a,x,w,d),(b,u,c,t) in zip(sections,sections[1:]):
        g.taper(corners(x,-2.83,w,d,.71),corners(u,-2.83,c,t,.71),a,b,"#d4ab4e","metal")
    g.post(-.87,-2.83,3.01,22.17,23.09,"#2f424d","metal",18)
    for x,z in ellipse(3.04,3.04,20,-.87,-2.83):
        g.beam((x,z,22.27),(x,z,23.02),.085,IRON)


def sachs(g):
    g.box(0,0,g.w,g.d,g.floor(0,0,g.w,g.d),1.12,PEARL,"mineral")
    ringglass(g,rectangle(0,0,g.w-.68,g.d-.61),1.12,3.61,2.56,"#53737a",WHITE)
    g.box(0,0,g.w,g.d,3.61,3.96,WHITE)
    railing(g,rectangle(0,0,g.w-.51,g.d-.51),3.96)
    ringglass(g,rectangle(0,0,20.03,17.49),3.96,6.62,2.51,"#35535f",IRON)
    g.box(0,0,21.23,18.75,6.62,g.h,WHITE)
    for k in (-1,1):
        g.box(k*3.65,2.33,2.76,1.68,g.h,8.24,SHADOW)
        g.post(k*3.65,2.33,1.4,8.24,8.42,IRON)


def rheinland(g):
    # Two staggered upper volumes, recessed toward the tower courtyard.
    shell=[(-13.7,-11.91),(-6.3,-13.92),(17.43,-13.92),(20.55,13.91),(-13.65,13.31)]
    g.block(shell,g.floor(1,0,33,26),4.23,SHADOW,"mineral")
    for j in range(5):
        h=4.23+j*4.07
        ringglass(g,shell,h,h+2.86,2.89,"#315061",PEARL)
        g.block(shell,h+2.86,h+4.07,"#d6d9d7","metal")
    wing=[(-20.45,-2.65),(-13.74,-2.65),(-13.74,5.9),(-20.37,5.6)]
    g.block(wing,g.floor(-17,2,6,8),5.87,IRON)
    for j in range(5):
        h=5.87+4.12*j
        ringglass(g,wing,h,h+3.01,1.92,"#27475b",PEARL)
        g.block(wing,h+3.01,h+4.12,PEARL)
    g.block(shell,24.58,26.99,SHADOW)
    g.block(shell,26.99,g.h,PEARL)
    for i in range(8):
        x=-9.08+i*3.69
        g.box(x,-14.13,.37,.45,4.26,g.h,PEARL)
    for y in (10.4,19.63,25.79):
        g.box(5.77,-14.51,23.16,.33,y,y+.46,"#34729b")
    g.box(-5.83,4.27,17.04,17.07,g.h,30.73,SHADOW)
    g.box(-5.83,4.27,17.94,17.47,30.73,31.33,IRON)
    aerials(g,-5.51,6.04,31.33)
    railing(g,rectangle(-5.83,4.27,17.39,17.05),31.33,IRON)


def mosport(g):
    g.box(-7.86,.41,62.43,14.72,g.floor(-7.86,.41,62.43,14.72),3.51,CONCRETE,"mineral")
    ringglass(g,rectangle(-7.86,.31,62.54,14.96),3.51,7.63,2.83,"#396374",PEARL,.69)
    g.taper(rectangle(-7.86,.14,63.84,16.98),rectangle(-7.86,.14,65.12,17.39),
            7.63,8.64,PEARL,"metal",True)
    shade(g,-39.89,24.52,-8.1,8.57,2.63,-.44,PEARL,18)
    g.box(-6.84,-8.09,65.62,4.24,3.3,3.64,WHITE)
    g.rail((-39.59,-10.13),(25.91,-10.13),3.64,1.82,1.08,IRON)
    for j in range(12):
        x=-39.1+5.88*j
        g.post(x,-9.09,.29,g.grade(x,-9.09)-.34,3.44,PEARL,"metal",8)
    base=corners(31.33,0,16.47,16.57,2.36)
    g.block(base,g.floor(31.33,0,16.47,16.57),4.43,IRON)
    for j in range(2):
        h=4.43+j*4.44
        ringglass(g,base,h,h+3.3,2.07,"#36596b",PEARL)
        g.block(base,h+3.3,h+4.44,PEARL)
    g.block(corners(31.33,0,17.08,17.94,2.36),13.31,14.08,WHITE)
    g.box(31.33,-4.97,16.16,6.36,14.08,g.h,SHADOW)
    g.rail((23.44,7.9),(39.11,7.9),14.08)
    aerials(g,31.83,-5.17,g.h)


def islandControl(g):
    # The low wing faces pit exit. The taller glass shaft is a separate
    # volume beside the pyramidal observation room.
    anthracite="#252a30"
    glass="#285b63"
    g.box(0,0,g.w,g.d,g.floor(0,0,g.w,g.d),3.49,anthracite)
    clerestory(g,-5.7,6.69,-5.54,10.97,3.49,3.48,glass,anthracite,PEARL)
    g.box(1.71,.41,8.48,9.87,6.97,8.12,anthracite)
    for k in range(2):
        y=8.12+2.9*k
        plan=corners(1.52,.23,8.56,9.46,1.21)
        ringglass(g,plan,y,y+1.53,3.02,glass,PEARL)
        g.block(plan,y+1.53,y+2.9,anthracite)
        g.rim(plan,y+1.53,.1,PEARL)
        if k==0:
            shade(g,-2.16,5.21,-4.57,y+1.7,1.42,-.31,PEARL,6)
    roof(g,1.53,.25,9.08,9.79,13.92,g.h,"#88959e",4.4)
    for k in range(-4,5):
        h=g.h-abs(k)*.391
        g.beam((1.53+k,-4.65,13.94),(1.53+k,.17,h),.063,PEARL)
    g.box(-4.33,1.98,4.52,6.33,6.97,12.33,anthracite)
    ringglass(g,rectangle(-4.16,-2.79,3.61,4.17),6.97,13.79,3.66,glass,PEARL,.49)
    g.box(-4.16,-2.79,3.86,4.45,13.79,14.06,PEARL)
    shade(g,-5.66,6.84,-5.57,6.91,1.84,-.51,PEARL,7)
    aerials(g,1.41,.2,g.h)


def fujiControl(g):
    base=corners(0,.1,g.w-.98,g.d-.43,1.8)
    g.block(base,g.floor(0,0,g.w,g.d),4.09,PEARL,"mineral")
    for j in range(4):
        y=4.09+j*4
        ringglass(g,base,y,y+2.54,2.4,"#2a4b5c",PEARL,.71)
        g.block(base,y+2.54,y+4,WHITE)
        g.rim(base,y+3.89,.18,"#b8bdbc","metal")
    for x in (-15.46,-5.21,5.21,15.46):
        g.box(x,-6.79,.57,.45,.47,20.01,PEARL)
    g.box(0,.1,g.w,g.d,20.09,g.h,SHADOW)
    g.beam((-17.51,-6.86,20.3),(17.51,-6.86,20.3),.15,RED,"painted")
    railing(g,rectangle(0,.16,g.w-.62,g.d-.61),g.h,IRON)
    for x in (-11.6,12.44):
        g.box(x,3.04,4.94,3.45,g.h,g.h+1.54,PEARL)
    aerials(g,-9.41,-2.46,g.h)


def daytona(g):
    g.box(0,1.01,68.12,10.59,g.floor(0,1,68,10.6),4.13,WHITE,"mineral")
    g.box(4.44,9.64,58.74,7.99,g.floor(4.44,9.64,58.74,7.99),4.4,PEARL,"mineral")
    g.box(7.87,8.63,31.12,9.07,4.4,8.74,"#d1d1cb")
    g.box(3.96,-6.49,49.41,13.49,g.floor(4,-6,49.5,13.5),4.14,IRON)
    footprint=corners(4.04,-6.49,49.8,13.99,2.19)
    for i in range(2):
        y=4.14+i*5.42
        g.block(footprint,y,y+.78,WHITE)
        ringglass(g,footprint,y+.78,y+4.71,2.54,"#365c6a",INK,.64)
        g.block(footprint,y+4.71,y+5.42,WHITE)
    g.block(footprint,14.98,16.08,SHADOW)
    g.block(corners(4.04,-6.49,50.35,14.55,2.32),16.08,16.54,WHITE)
    for j in range(7):
        x=-17.1+7.13*j
        g.box(x,-13.58,.29,.45,.21,16.57,PEARL)
        if j in (0,1,4,5):
            g.box(x,-5.56,4.32,5.47,16.54,g.h,PEARL)
            g.post(x,-5.56,2,17.42,17.63,IRON)
    # Dark-framed ceremonial entrance at the rear and segmented checkers.
    for s in (-1,1):
        g.box(s*6.31+5.9,13.9,1.54,1.32,-.38,7.54,GUN)
    g.box(5.9,13.94,14.19,1.64,7.54,9.59,INK)
    for i in range(20):
        x=-1.05+i*.687
        for j in range(2):
            y=7.66+j*.81
            if (i+j)%2:
                g.face((x+.687,14.79),(x,14.79),y,y+.81,WHITE)


def customs(g):
    stone="#88827a"
    g.box(0,0,g.w,g.d,g.floor(0,0,g.w,g.d),6.68,stone,"mineral")
    for side in (-1,1):
        z=side*g.d/2
        for j in range(7):
            x=-9.75+j*3.25
            for y in (.91,4.08):
                low=-.16 if j==3 and y<1 else y
                g.box(x,z,1.62,.11,low,y+1.89,"#b5aaa0","mineral")
                g.box(x,z,1.31,.16,low+.09,y+1.74,DEEP,"glass")
                g.box(x,z,.073,.19,low+.09,y+1.78,WHITE)
                g.box(x,z,1.41,.19,y+.91,y+1.01,WHITE)
        g.beam((-11.91,z,6.58),(11.91,z,6.58),.14,IRON)
    roof(g,0,0,g.w+.64,g.d+.69,6.68,g.h,GUN,1.04)
    for x in (-8.74,7.49):
        g.box(x,1.03,1.13,1.21,g.h-1.6,g.h+.85,stone,"mineral")
        g.box(x,1.03,1.38,1.45,g.h+.85,g.h+1.03,PEARL)


def lodge(g):
    # Half-timbered villa, low semicircular extension and twin gables.
    stucco="#e4dfd1"
    timber="#272a29"
    slate="#383a3f"
    stone="#888478"
    g.box(-.61,-2.1,49.39,23.41,g.floor(-.61,-2.1,49.39,23.41),1.31,stone,"mineral")
    ringglass(g,rectangle(-.61,-2.1,49.39,23.41),1.31,4.29,1.69,"#394a49",timber)
    g.box(-.61,-2.1,49.92,23.94,4.29,4.74,stucco)
    wing=ellipse(32.83,24.34,32,-4.19,7.97)
    g.block(wing,g.floor(-4.19,9.3,25,16),1.29,stone,"mineral")
    ringglass(g,wing,1.29,4.03,2.54,"#314e50",timber)
    g.block(wing,4.03,4.44,stucco)
    railing(g,wing,4.44,timber)
    x,z=1.86,-3.11
    g.box(x,z,33.94,16.57,4.74,9.42,stucco)
    roof(g,x,z,35.14,17.61,9.42,14.68,slate,1.16)
    for s in (-1,1):
        front=z+8.29*s
        for j in range(19):
            u=x-16.66+j*1.85
            g.box(u,front,.18,.18,4.74,9.43,timber)
            if j in (1,4,7,10,13,16):
                g.box(u+.88,front,1.41,.23,5.13,8.16,timber)
                g.box(u+.88,front,1.12,.28,5.27,8.01,BLUE,"glass")
                g.box(u+.88,front,.083,.32,5.26,8.04,PEARL)
        g.beam((-15.21,front,8.96),(18.93,front,8.96),.17,timber)
        # Truncated gable peaks across the main roof with glazed windows.
        for u in (-8.46,11.96):
            a=front+s*.34
            h=g.h-.52
            g.box(u,a,7.63,1.04,4.74,9.42,stucco)
            g.taper(rectangle(u,a,7.63,1.04),rectangle(u,a,3.06,1.04),9.42,h,stucco)
            for side in (-1,1):
                g.beam((u+side*3.98,a+s*.56,9.31),(u+side*1.56,a+s*.56,h+.11),.28,timber)
                g.beam((u+side*1.48,a+s*.54,4.76),(u+side*1.48,a+s*.54,h),.19,timber)
            g.box(u,a+s*.56,2.33,.16,9.31,12.45,timber)
            g.box(u,a+s*.64,2.07,.13,9.56,12.24,DEEP,"glass")
            g.box(u,a+s*.71,.091,.11,9.59,12.25,PEARL)
            g.box(u,a+s*.59,2.42,.19,5.34,8.39,DEEP,"glass")
            g.box(u,a,3.38,1.83,h,h+.33,slate)
    # Main gallery projects toward Eau Rouge and rests on separate posts.
    front=22.91
    g.box(front,-1.89,6.88,21.41,4.11,4.64,stucco)
    for j in range(6):
        z=-11.63+j*3.86
        g.post(25.71,z,.28,g.grade(25.71,z)-.35,4.11,timber,"metal",8)
        g.post(25.71,z,.46,3.64,4.11,timber,"metal",8)
    g.rail((26.11,-12.17),(26.11,8.41),4.64,.72,1.18,timber)


def signalTower(g):
    # Both original timing towers survive with a later glazed enclosure.
    outline=corners(0,0,g.w-.42,g.d-.43,.55)
    g.block(outline,g.floor(0,0,g.w,g.d),3.49,PEARL,"mineral")
    g.box(0,-g.d*.49,1.56,.31,.12,2.89,INK)
    for k in range(3):
        y=3.49+k*3.35
        ringglass(g,outline,y,y+2.93,2.12,"#335d6f",PEARL,.59)
        g.block(outline,y+2.93,y+3.35,SHADOW)
        g.rim(outline,y+3.34,.16,PEARL)
    g.box(0,0,g.w,g.d,13.54,14.01,WHITE)
    g.box(0,.27,g.w-.88,g.d-1.11,14.01,g.h,WHITE)
    g.box(0,.23,g.w-.37,g.d-.56,g.h,g.h+.19,PEARL)
    for sign in (-1,1):
        g.post(sign*g.w*.34,1.71,.11,g.h+.11,g.h+2.88,IRON,"metal",6)
    for j in range(4):
        g.beam((-g.w*.39,-g.d*.5,2.91+j*3.23),(g.w*.39,-g.d*.5,2.91+j*3.23),.16,WHITE)


def podium(g):
    # The ceremonial balcony stands above the pit wall, linked by a
    # narrow walkway to the garage roof. It is not a racing-line bridge.
    y=g.h-2.67
    g.post(0,0,2.87,g.floor(0,0,3.8,3.8),y-1.81,SHADOW,"mineral",16)
    g.taper(ellipse(2.84,2.84,24),ellipse(10.27,10.22,24),y-1.81,y-.75,PEARL,"metal")
    balcony=ellipse(g.w,g.d,32)
    g.block(balcony,y-.75,y,WHITE)
    g.rim(balcony,y-.62,.19,RED)
    for a,b in edges(balcony):
        if a[1]<5.1 and b[1]<5.1:
            g.face(a,b,y,y+1.01,"#51737d","glass")
            g.beam((*a,y+1.03),(*b,y+1.03),.078,PEARL)
            g.beam((*a,y),(*a,y+1.03),.064,PEARL)
    # OSM way 219396384. The pit building rises slightly along its length.
    g.box(0,8.95,2.92,7.81,y-.56,y,PEARL)
    for s in (-1,1):
        g.rail((1.41*s,5.08),(1.41*s,12.85),y,1.71)
    for x,h in ((-1.46,.32),(0,.62),(1.46,.21)):
        g.box(x,-1.34,1.41,1.24,y,y+h,SHADOW)
        g.box(x,-1.34,1.42,1.28,y+h,y+h+.07,WHITE)
    g.box(0,1.09,6.21,.23,y,g.h,INK)
    for j in range(13):
        for k in range(5):
            if (j+k)%2==0:
                x=-3.06+j*.471
                h=y+.15+k*.471
                g.face((x,.96),(x+.471,.96),h,h+.471,PEARL)


def hospitality(g):
    # Rounded glass end at the garage side. The track elevation and
    # cantilevered VIP stands are deliberately separate volumes.
    glazing=corners(0,0,g.w-2.1,g.d-2.18,6.55)
    g.block(glazing,g.floor(0,0,g.w,g.d),3.16,SHADOW)
    for j in range(3):
        y=3.16+4.07*j
        ringglass(g,glazing,y,y+3.31,2.49,"#324e5e",IRON,.71)
        g.block(glazing,y+3.31,y+4.07,PEARL)
        g.rim(glazing,y+3.51,.19,WHITE)
    for x in (-40.1,40.1):
        for y in (8.14,12.21):
            g.block(ellipse(11.17,12.53,18,x,-5.61),y,y+.25,PEARL)
            ringglass(g,ellipse(10.88,12.24,18,x,-5.61),y+.25,y+3.96,2.92,DEEP,PEARL)
    g.box(0,0,g.w,g.d,15.37,16.76,WHITE)
    # Upper outdoor seating over the glass face, white tilted eaves.
    for j in range(6):
        g.box(0,-14.16+j*1.03,g.w-1.22,1.04,16.76,17.04+j*.65,
              "#346489" if j%2 else "#2b5575")
    g.box(0,3.26,g.w-1.26,19.91,16.76,19.16,"#c1c5c6")
    for x in (-43.3,-22,0,22,43.3):
        g.post(x,-7.05,.42,16.86,22.86,WHITE)
        g.post(x,9.41,.42,19.1,22.86,WHITE)
    roof(g,0,0,g.w+3.27,g.d+5.23,22.31,g.h,"#d4d7d4",1.13)
