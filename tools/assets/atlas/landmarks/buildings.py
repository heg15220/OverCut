"""RF-3D-03 §7.2. Venue-specific buildings and pit architecture."""
from .geometry import (math, TAU, PEARL, WHITE, IRON, SHADOW, INK, BLUE, ellipse,
                       edges, rectangle, corners)


def pagoda(g):
    # Every projecting canopy covers a *pair* of storeys. The rear elevation
    # has a continuous central glass spine, with exterior catwalks and
    # exposed posts supporting the outer eaves. Dimensions above the OSM
    # footprint are estimates from the IMS plaza and orthographic roof.
    floor=g.record["floorM"]
    g.box(0,0,g.w-2,g.d-5,g.floor(0,0,g.w,g.d),floor,
          "#c9c7bc","mineral")
    g.box(0,0,17.4,16.3,floor,10*floor+1.93,"#71848a","mineral")
    # Ground floor entrance and the large display above the east plaza.
    for sign in (-1,1):
        z=sign*(g.d/2-2.37)
        g.box(0,z,9.75,.28,.09,floor-.13,INK)
        for j in range(6):
            g.box((j-2.5)*1.5,z+sign*.17,1.37,.14,.21,floor-.4,BLUE,"glass")
    glass=("#3f647a","#7096a5","#547b8a","#4a727f","#5d8291")
    wings=[(56.,31.7,51.8,25.9),(57.5,33.6,35.6,24.8),
           (46.65,29.4,31.8,22.2),(37.9,25.4,26.8,20.36),(23.55,21.8,18.3,18.15)]
    for k,(w,d,cw,cd) in enumerate(wings):
        y=(2*k+2)*floor+1.25
        low=.04 if k==0 else y-2*floor+.3
        z=-1.24 if k else 0
        # The core leaves open balconies on each side. Structural shelf
        # beams fan out beneath the canopy rather than floating at its edge.
        for i,(a,b) in enumerate(edges(rectangle(0,z,cw,cd))):
            g.panes(a,b,low,y-.75,2.1,glass[k],PEARL,.5)
            if i in (0,2):
                g.beam((*a,y-floor),(*b,y-floor),.13,WHITE,"painted",.87)
        if k:
            g.box(0,z+cd/2+.63,17.84,1.96,low,y-.83,BLUE,"glass")
            g.panes((8.98,z+cd/2+1.65),(-8.98,z+cd/2+1.65),
                    low,y-.69,1.49,glass[k],WHITE,.53)
            g.box(0,z+cd/2+1.68,17.98,.12,y-floor-.45,y-floor+.25,"#b8ced1")
        g.box(0,z,w,d,y-.43,y+.09,SHADOW,"metal")
        g.box(0,z,w+.14,d+.14,y-.21,y+.11,WHITE)
        for sign in (-1,1):
            # Two longitudinal columns per corner bank and branch struts.
            v=z+sign*(cd/2-.62)
            for s in (-1,1):
                u=s*(w/2-4.34)
                g.beam((u,v,low),(u,v,y-.38),.33,IRON)
                g.beam((u,v,y-2.27),(s*(w/2-.48),z+sign*(d/2-.36),y-.52),.26,IRON)
            for j in range(13):
                x=(j-6)*(w-.59)/12
                g.beam((x,z+sign*(d/2-.16),y-.58),(x,z+sign*(cd/2-.7),y-.58),.21,IRON,"metal",.35)
            if k<4:
                g.rail((-w/2+.43,z+sign*(d/2-.47)),(w/2-.43,z+sign*(d/2-.47)),y+.13,2.82,1.02,IRON)
        if k==0:
            g.box(0,13.21,39.58,.44,floor+.12,y-.64,"#253342")
            for j in range(-9,10):
                h=floor+1.97+.39*math.sin(j*.73)
                g.box(j*1.94,13.47,1.29,.07,h,h+.24,"#b2c2ca")
    h=10*floor+1.36
    # Ten timing windows on both sides and steel antenna poles.
    for s in (-1,1):
        v=-1.24+9.74*s
        g.box(0,v,18.95,.36,h-3.68,h-.94,INK)
        for j in range(10):
            x=(j-4.5)*1.81
            g.box(x,v+s*.211,1.7,.08,h-3.47,h-1.11,"#1c272d")
            for t in (-1,1):
                g.box(x+t*.29,v+s*.27,.42,.065,h-2.65,h-2.47,"#d4cda6")
    g.post(0,0,1.21,h,h+2.17,PEARL)
    g.post(0,0,.24,h+2.17,g.h,WHITE)
    for i in range(4):
        x,z=3.88*math.cos(i*TAU/4),3.88*math.sin(i*TAU/4)
        g.beam((x,z,h),(0,0,g.h-6.02),.061,PEARL)
    for pole in (-1,1):
        u=3.46*pole
        top=h+9.87
        g.post(u,-.76,.154,h,top,PEARL,sides=8)
        # Form a rippled fabric surface with freely hanging edges.
        for j in range(12):
            def tip(i,k):
                t=i/12
                return (u+.12+4.71*t,-.76+.49*t*math.sin(9*t+.9*k/13),
                        top-.21-2.47*k/13-.63*t*t+.21*t*math.sin(t*7))
            for k in range(13):
                shade="#193a66" if pole>0 or (k<7 and j<5) else WHITE if k%2 else "#ba3334"
                flag=[tip(j,k),tip(j+1,k),tip(j+1,k+1),tip(j,k+1)]
                g.quad(*flag,shade)
                g.quad(*flag[::-1],shade)
    g.lamp(0,0,g.h-.03,.23)


def control(g):
    # Hexagonal timing tower and the continuous viewing deck. Actual
    # footprint is a six-corner polygon with a slight rotation.
    floor=g.h/g.record["levels"]
    shell=ellipse(g.w,g.d,6)
    g.block(ellipse(g.w*.66,g.d*.66,6),g.floor(0,0,g.w,g.d),floor,"#cebba4","mineral")
    for k in range(1,g.record["levels"]):
        y=k*floor
        extent=1 if k==4 else .9 if k==3 else .82
        inner=ellipse(g.w*extent*.83,g.d*extent*.83,6)
        g.block(ellipse(g.w*extent,g.d*extent,6),y-.26,y+.08,WHITE)
        for a,b in edges(inner):
            g.panes(a,b,y+.08,y+floor-.21,1.44,"#497081" if k>2 else "#6c8286",IRON,.71)
        for x,z in inner:
            g.beam((x,z,y),(x,z,y+floor),.24,PEARL)
        if k==4:
            g.rim(shell,y+1.01,.087,IRON)
            for x,z in shell:
                g.beam((x,z,y),(x,z,y+1.04),.086,IRON)
    g.block(ellipse(g.w*1.12,g.d*1.12,6),g.h-.31,g.h,PEARL)
    g.taper(ellipse(g.w*1.1,g.d*1.1,6),ellipse(1.47,1.41,6),g.h,g.h+1.1,"#a48067")
    g.post(0,0,.13,g.h+1.02,g.h+3.46,PEARL,sides=6)
    g.lamp(0,0,g.h+3.45)


def raceoffice(g):
    g.box(0,0,g.w,g.d,g.floor(0,0,g.w,g.d),g.h,"#d4c7b7","mineral")
    for s in (-1,1):
        for i in range(6):
            x=(i-2.5)*g.w/6
            g.box(x,s*(g.d/2+.035),2.09,.076,1.12,2.93,IRON)
            g.box(x,s*(g.d/2+.082),1.85,.039,1.26,2.78,BLUE,"glass")
            g.box(x,s*(g.d/2+.11),.095,.055,1.26,2.78,WHITE)
        g.box(s*(g.w/2+.044),0,.097,1.98,.02,3.02,IRON)
        g.box(s*(g.w/2+.11),0,.041,1.71,1.11,2.87,BLUE,"glass")
        x=s*(g.w/2+.45)
        g.quad((x,s*(g.d/2+.45),g.h),
               (x,0,g.h+1.31),
               (-x,0,g.h+1.31),
               (-x,s*(g.d/2+.45),g.h),
               "#9d6652","painted")
    for i in range(34):
        x=(i-16.5)*(g.w+.85)/33
        for sign in (-1,1):
            g.beam((x,0,g.h+1.31),(x,sign*(g.d/2+.45),g.h),.08,"#b47a5f","painted")


def showroom(g):
    # Long two-storey cantilever at the Ford chicanes. Track on -v.
    for i in range(8):
        x=(i-3.5)*7.53
        for z in (-11.54,0,11.54):
            g.box(x,z,.85,.85,g.floor(x,z,.85,.85),2.66,"#9d9d97","mineral")
    g.box(0,1.07,59.42,23.08,g.floor(0,0,60,24),2.54,INK)
    for i,(w,d,h,top) in enumerate([(g.w,g.d,2.42,8.25),(54.7,29.35,8.25,g.h)]):
        g.box(0,0,w,d,h,h+.91,WHITE)
        for a,b in edges(rectangle(0,0,w-1.11,d-1.41)):
            g.panes(a,b,h+.91,top-.94,2.41,"#344953","#929d9e",.77)
        g.box(0,0,w,d,top-.94,top,WHITE)
        g.box(0,0,w+.12,d+.12,top-.98,top-.87,INK)
        for j in range(12):
            x=(j-5.5)*w/12
            g.box(x,-d/2-.035,.039,.08,top-.94,top,"#949b9c")
    for i in range(3):
        g.box((i-1)*7.65,5,6.72,6.26,g.h,g.h+.94,SHADOW,"metal")


def pitbay(g,x,w,d,y,k):
    z=-d/2
    g.box(x,0,w+.005,d,y-1.8,y+5.23,"#858b8e","mineral")
    g.box(x,z-.063,w-.52,.11,y+.02,y+4.54,INK,"metal")
    if k%11!=3:
        g.box(x,z-.143,w-.81,.08,y+.03,y+4.29,PEARL,"metal")
        for i in range(4):
            g.box(x+(i-1.5)*(w-.86)/4,z-.193,(w-.86)/4-.2,.064,y+1.83,y+2.39,
                  "#36494f","glass")
        for h in (.28,.76,1.26,1.72,2.52,2.98,3.46,3.92):
            g.face((x-w/2+.41,z-.2),(x+w/2-.41,z-.2),y+h,y+h+.038,SHADOW,"metal")
    g.box(x,z-.17,w-.7,.27,y+4.43,y+4.87,"#bd332d" if k<5 else "#3c647e")
    g.box(x-w/2+.07,z-.18,.39,.61,y,y+6.61,WHITE)
    g.box(x,z-.66,w,1.78,y+5.12,y+5.56,PEARL)
    for s in (-1,1):
        side=s*(d*.5-.53)
        g.panes((x+s*w/2,side),(x-s*w/2,side),y+5.55,y+9.85,2.18,"#596e7a",IRON,.72)
        g.box(x,side,w,.39,y+9.83,y+10.42,WHITE)
        g.panes((x+s*w/2,side),(x-s*w/2,side),y+10.42,y+13.8,2.18,"#445968",IRON)
    g.box(x,0,w,d,y+13.79,y+14.28,SHADOW)


def wing(g):
    # The 41 garage modules use the grade at each column. The nose and
    # tail of the upper roof project beyond the 359.4 m main envelope.
    n=41
    w=g.w/n
    for i in range(n):
        x=(i-(n-1)/2)*w
        pitbay(g,x,w,g.d,g.grade(x,-g.d/2-.7),i)
    for s in (-1,1):
        x=s*g.w/2
        y=g.grade(x,0)
        g.box(x,0,.38,g.d,y-.85,y+14.21,"#92999e","metal")
    # Fold planes in metres, reconstructed from OSM building:part heights.
    folds=[(-207.8,30.,4.),(-181.,22.6,15.4),(-143.,20.,16.),(-116.,22.9,16.),
           (-101.,20.1,16.),(-67.,26.8,16.5),(-36.,25.7,16.5),(-5.,16.2,15.7),
           (32.,16.9,15.4),(86.,17.2,15.9),(140.,16.6,15.55),(182.2,16.2,15.52)]
    def section(x,h,d):
        grade=g.grade(max(-g.w/2,min(g.w/2,x)),0)
        return [(x,-d,h+grade),(x,-.4,grade+14.8),(x,d,grade+min(h-1.02,16.68))]
    for (x,y,z),(u,v,w0) in zip(folds,folds[1:]):
        left,right=section(x,y,z),section(u,v,w0)
        for j in (0,1):
            a,b,c,d=left[j],left[j+1],right[j+1],right[j]
            g.quad(a,b,c,d,"#939b9e" if j==0 else "#838c91","metal")
            g.quad((d[0],d[1],d[2]-.41),(c[0],c[1],c[2]-.41),
                   (b[0],b[1],b[2]-.41),(a[0],a[1],a[2]-.41),SHADOW,"metal")
            g.beam(a,b,.19,PEARL)
            g.beam(c,d,.19,PEARL)
        for j in (0,2):
            a,b=left[j],right[j]
            g.beam(a,b,.41,WHITE,"painted",.91,True)
            if x<-180:
                continue
            center=(x+u)/2
            bottom=g.grade(center,0)+14.05
            s=-1 if j==0 else 1
            slope=[(x,12.88*s,bottom),a,b,(u,12.88*s,bottom)]
            g.quad(*(slope if j==0 else slope[::-1]),"#384850","glass")
            n=max(1,int((u-x)/3.2))
            for k in range(n):
                t=k/n
                tip=tuple(p*(1-t)+q*t for p,q in zip(a,b))
                g.beam((tip[0],s*12.88,bottom),tip,.109,PEARL)
    for x,h in [(-138,22),(-78,24.6),(-39,21.7)]:
        g.box(x,1,14.4,12.5,g.grade(x,0)+14.05,g.grade(x,0)+h,IRON,"metal")
