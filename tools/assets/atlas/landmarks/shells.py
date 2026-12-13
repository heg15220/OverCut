"""RF-3D-03 §7.2. Large-span engineering, shell structures and geodesics."""
from .geometry import (math, np, TAU, PEARL, WHITE, IRON, SHADOW, INK, BLUE, ellipse,
                       edges, rectangle, corners)


def annulus(g,outside,inside,y,z,color,material="painted",reverse=False):
    for (a,b),(c,d) in zip(edges(outside),edges(inside)):
        p=[(*a,y),(*c,z),(*d,z),(*b,y)]
        g.quad(*(p[::-1] if reverse else p),color,material)


def stadium(g):
    h=g.record["roofM"]
    aperture=g.record["portal"]
    apron=corners(0,0,g.w-16,g.d-15,37)
    g.taper(corners(0,0,g.w-35,g.d-30,31),apron,g.floor(0,0,g.w-35,g.d-30),
            32.8,"#a3a39c","mineral")
    g.block(apron,32.8,37.4,"#57838a","glass",False)
    for y in (8.5,15.2,21.9,28.6,32.8,37.4):
        g.rim(corners(0,0,g.w-29+y*.42,g.d-26+y*.37,33.6),y,.72,WHITE,"painted",.82)
    # Genuine open bowl below the central aperture. Tiers and aisles
    # retain the geometry and colour accents visible from overhead.
    g.box(0,0,131.4,67.1,-.28,.05,"#407454","mineral")
    for x in range(-50,51,10):
        g.box(x,0,.108,48.7,.05,.083,"#dfdfcd")
    for s in (-1,1):
        g.box(0,s*24.4,109.8,.17,.05,.083,WHITE)
        g.box(s*49.87,0,9.71,48.7,.05,.083,"#268d8d")
        for t in (-1,1):
            g.box(s*84.2,t*63.3,25.8,6.17,20.56,36.16,INK)
            g.box(s*84.2,t*60.1,24.84,.93,21.1,35.86,"#348890","glass")
    prev=corners(0,0,131.35,67.1,8.85)
    for row in range(28):
        t=(row+1)/28
        next_row=corners(0,0,131.35+116*t,67.1+147*t,8.85+31*t)
        annulus(g,next_row,prev,(row+1)*1.3,row*1.3,
                "#e2d9bf" if row in (10,18) else "#086f7b" if row%3 else "#158289")
        prev=next_row
    # Structural outriggers, spandrels and glass strips around the perimeter.
    for a,b in edges(apron):
        count=round(math.dist(a,b)/8.1)
        for k in range(count):
            x,z=((1-k/count)*p+k/count*q for p,q in zip(a,b))
            g.beam((x*.928,z*.92,g.grade(x*.928,z*.92)-1.2),(x,z,33.7),.68,
                   PEARL,"mineral",.91,True)
            g.beam((x,z,33.7),(x*.94,z*.94,h-1.6),.5,PEARL)
        g.beam((*a,33.6),(*b,33.6),.82,WHITE)
    # The upper sheet is genuinely pierced. Each roof side has an outer
    # skin, sloping soffit, glazed inner band and real-depth perimeter box.
    outer=rectangle(0,0,g.w,g.d)
    inner=rectangle(0,0,*aperture)
    veil=rectangle(0,0,aperture[0]+22.9,aperture[1]+24.2)
    annulus(g,outer,veil,h,h-.12,"#e8e9e9")
    annulus(g,veil,inner,h-.12,h-.15,"#a5bac4","glass")
    annulus(g,outer,inner,h-2.84,h-1.24,SHADOW,"metal",True)
    for (a,b),(c,d) in zip(edges(outer),edges(inner)):
        g.face(a,b,h-2.84,h,WHITE)
        g.face(d,c,h-1.24,h-.15,PEARL)
        count=round(math.dist(c,d)/4.2)
        for k in range(count):
            t=k/count
            x,z=((1-t)*v+t*w for v,w in zip(c,d))
            u,v=((1-t)*m+t*n for m,n in zip(a,b))
            g.beam((x,z,h-.125),(u,v,h+.044),.129,WHITE)
            if k%3==0:
                g.beam((x,z,h-1.33),(u,v,h-2.94),.41,IRON)
    for foot in g.record["legs"]:
        x,z=g.offset(foot)
        sx,sz=math.copysign(1,x),math.copysign(1,z)
        g.post(x,z,3.8,g.grade(x,z)-.48,h+1.24,PEARL)
        g.taper(ellipse(4.07,4.07,12,x,z),ellipse(1.38,1.38,12,x,z),
                h,g.h,WHITE,"painted",True)
        g.post(x,z,9.71,h,h+.86,SHADOW,"metal",16)
        g.post(x,z,6.85,h+.86,h+2.01,WHITE,"painted",16)
        g.lamp(x,z,g.h,.38)
        # Each pennant of cable stays is anchored on the perimeter girder.
        for j in range(6):
            for tx,tz in ((sx*(g.w/2-2),sz*(g.d/2-5-j*20.8)),
                          (sx*(g.w/2-5-j*23.9),sz*(g.d/2-2))):
                g.beam((x,z,g.h-1.47-j*3.94),(tx,tz,h+.09),.169,PEARL)
        for j in range(4):
            for tx,tz in ((sx*aperture[0]/2,sz*(aperture[1]/2-12*j)),
                          (sx*(aperture[0]/2-j*17),sz*aperture[1]/2)):
                g.beam((x,z,g.h-23.6-j*4.44),(tx,tz,h-.09),.142,SHADOW)


def geodesic_edges(n):
    from scipy.spatial import ConvexHull
    # Icosahedron with one vertex on the pole, using normalized barycentric
    # subdivisions. Interning shared edges avoids double-drawn steel tubes.
    r=2/math.sqrt(5)
    pts=[(0,0,1),(0,0,-1)]
    for sign in (-1,1):
        for k in range(5):
            angle=TAU*(k+(.5 if sign<0 else 0))/5
            pts.append((r*math.cos(angle),r*math.sin(angle),sign/math.sqrt(5)))
    verts=np.asarray(pts)
    unique=set()
    for i,j,k in ConvexHull(verts).simplices:
        a,b,c=verts[[i,j,k]]
        def p(u,v):
            point=(n-u-v)*a+u*b+v*c
            return tuple(np.round(point/np.linalg.norm(point),8))
        for u in range(n):
            for v in range(n-u):
                p0,p1,p2=p(u,v),p(u+1,v),p(u,v+1)
                for x,y in ((p0,p1),(p1,p2),(p2,p0)):
                    unique.add((x,y) if x<y else (y,x))
    assert len(unique)==30*n*n
    return sorted(unique)


def sphere(g):
    r=g.w/2
    cy=g.h-r
    ring=[]
    def point(p,radius):
        x,z,h=p
        return float(x*radius),float(z*radius),float(cy+h*radius)
    for u,v in geodesic_edges(g.record["frequency"]):
        a,b=point(u,r),point(v,r)
        if max(a[2],b[2])<0:
            continue
        if min(a[2],b[2])<0:
            if b[2]<0:
                a,b=b,a
            t=-a[2]/(b[2]-a[2])
            a=tuple(q*(1-t)+p*t for q,p in zip(a,b))
            ring.append(a[:2])
        g.beam(a,b,.235,WHITE,"metal")
    ring=sorted(set(ring),key=lambda p:math.atan2(p[1],p[0]))
    g.rim(ring,.17,.58,PEARL,"metal",.52)
    for i,(x,z) in enumerate(ring):
        if i%2==0:
            g.post(x,z,.64,min(.04,g.grade(x,z)-.5),.44,PEARL,"mineral",6)
    # Stepped museum decks can be seen through the unglazed lattice.
    g.box(0,0,38.04,25.8,g.floor(0,0,38,25),4.8,PEARL,"mineral")
    g.box(5.1,-6.5,11.67,9.4,4.77,29.3,"#93968d","mineral")
    for j in range(4):
        y=5+j*5.26
        w=34-j*3
        d=23-j*2
        g.box(0,0,w+2.4,d+2.4,y-.39,y+.16,WHITE,"mineral")
        for a,b in edges(rectangle(0,0,w,d)):
            g.panes(a,b,y+.16,y+4.92,2.44,"#496d79",IRON)
    g.box(0,0,26.6,18.42,25.61,26.15,WHITE)
    g.rail((-12.7,8.94),(12.7,8.94),26.15)


def arena(g):
    # A port-coloured abstract cladding treatment. No mural is reproduced.
    n=72
    g.block(ellipse(g.w,g.d,n),g.floor(0,0,g.w,g.d),4.36,SHADOW,"mineral")
    for i in range(n):
        def p(j,h):
            a=TAU*j/n
            return math.cos(a)*g.w/2,math.sin(a)*g.d/2,h
        def bands(j):
            a=TAU*j/n
            return [4.36,9.13+1.58*math.sin(3*a),14.66+2.14*math.sin(4*a+1),
                19.77+2.18*math.sin(3*a+2),23.67+1.66*math.sin(4*a+1.2),27.51]
        aa,bb=bands(i),bands(i+1)
        for k,col in enumerate(("#244565","#2b5b79","#377e94","#5ba7ad","#92bac1")):
            g.quad(p(i,aa[k]),p(i,aa[k+1]),p(i+1,bb[k+1]),p(i+1,bb[k]),col)
        if i%3==0:
            g.beam(p(i,0),p(i,5.63),.45,PEARL)
    g.block(ellipse(g.w+1.12,g.d+1.12,n),27.51,28.47,PEARL)
    g.taper(ellipse(g.w+.58,g.d+.58,n),ellipse(g.w*.86,g.d*.86,n),
            28.47,g.h,"#899699")
    g.block(ellipse(g.w*.86,g.d*.86,n),g.h-.12,g.h,WHITE)
    for k in range(-6,7):
        x=k*7.7
        dz=math.sqrt((g.w*.43)**2-x*x)
        g.beam((x,-dz,g.h),(x,dz,g.h),.12,PEARL)
