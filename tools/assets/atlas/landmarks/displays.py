"""RF-3D-03 §7.2. LED displays, signal tower and suspended Bristol board.

Textures contain neutral venue artwork. No static driver order or simulated
time is baked into the race environment.
"""
from atlasgeo import np, cv
from .geometry import math, TAU, PEARL, WHITE, IRON, SHADOW, INK, ellipse, edges


def led_texture(site):
    # Different physical layouts, one sRGB texture per venue. Artwork is
    # drawn directly at final resolution from the surveyed circuit splines.
    if site.id in (69,83,121,147):
        daytona=site.id in (69,147)
        w,h=1280,768
        y,x = np.mgrid[:h,:w]
        pixels = np.zeros((h,w,3),dtype='u1')
        light = np.exp(-((x-955)**2+(y-290)**2)/(368**2))
        pixels[:]=[15,33,57]+light[:,:,None]*[12,40,67]
        for j in range(12):
            col=(35,81,119) if j%2==0 else (24,56,86)
            cv.line(pixels,(158+j*86,0),(-78+j*86,608),col,7,cv.LINE_AA)
        def label(value,x,y,scale,weight,color):
            cv.putText(pixels,value,(x,y),cv.FONT_HERSHEY_DUPLEX,scale,color,weight,cv.LINE_AA)
        white=(235,240,244)
        amber=(245,179,38)
        cv.rectangle(pixels,(0,0),(1279,21),amber,-1)
        cv.rectangle(pixels,(0,586),(1279,607),amber,-1)
        if daytona:
            label("DAYTONA",62,305,4.62,13,white)
            if site.id==147:
                label("RALLYCROSS",73,387,2.54,5,amber)
            else:
                label("INTERNATIONAL SPEEDWAY",73,383,1.42,4,amber)
        elif site.id==121:
            label("TEXAS",62,305,5.78,13,white)
            label("MOTOR SPEEDWAY",73,383,2.1,5,amber)
        else:
            label("BRISTOL",62,305,5.08,13,white)
            label("MOTOR SPEEDWAY",73,383,2.1,5,amber)
        for i in range(13):
            for j in (0,1):
                if (i+j)%2==0:
                    cv.rectangle(pixels,(74+i*17,146+j*17),(90+i*17,162+j*17),white,-1)
        cv.line(pixels,(326,162),(664,162),amber,9)
        pts=site.frames[:,:2]
        pts=pts-pts.mean(axis=0)
        pts=pts*min(390/np.ptp(pts[:,0]),442/np.ptp(pts[:,1]))+[966,300]
        path=np.rint(pts).astype('i4').reshape(-1,1,2)
        cv.polylines(pixels,[path],True,(3,14,26),54,cv.LINE_AA)
        cv.polylines(pixels,[path],True,white,37,cv.LINE_AA)
        cv.polylines(pixels,[path],True,(48,133,173),28,cv.LINE_AA)
        cv.circle(pixels,tuple(path[0,0]),19,amber,-1,cv.LINE_AA)
        cv.rectangle(pixels,(0,616),(1279,767),(26,60,101),-1)
        for j in range(9):
            u,v=j*146,620
            cv.fillConvexPoly(pixels,np.array([(u,v),(u+40,v),(u+92,v+72),
                (u+40,v+144),(u,v+144),(u+52,v+72)],dtype='i4'),amber,cv.LINE_AA)
        if daytona or site.id==121:
            # One atlas for the panoramic screens and narrow scoring faces.
            # Keep each counter idle until a runtime telemetry feed exists.
            w=1408
            pixels=np.pad(pixels,((0,0),(0,128),(0,0)))
            y,x=np.mgrid[:h,:w]
            pixels[:,1280:]=[13,23,29]
            cv.rectangle(pixels,(1288,3),(1401,40),amber,-1)
            label("DIS" if daytona else "TMS",1310,32,1,2,(19,35,47))
            for j in range(20):
                v=45+j*36
                label(f"{j+1:02d}",1297,v+26,.75,2,white)
                cv.rectangle(pixels,(1344,v+14),(1387,v+19),amber,-1)
                cv.line(pixels,(1289,v),(1396,v),(51,74,79),2)
    else:
        w,h=256,2048
        pixels=np.full((h,w,3),[15,22,25],dtype="u1")
        y,x=np.mgrid[:h,:w]
        accent={71:(231,188,58),3:(66,168,209),106:(233,91,67)}[site.id]
        short={71:'IMS',3:'24H',106:'GP'}[site.id]
        cv.rectangle(pixels,(0,0),(255,114),accent,-1)
        cv.putText(pixels,short,(41,87),cv.FONT_HERSHEY_DUPLEX,2.61,(27,34,40),6,cv.LINE_AA)
        rows=33 if site.id==71 else 24
        for i in range(rows):
            top=int(120+1916*i/rows)
            bottom=int(120+1916*(i+1)/rows)
            cv.line(pixels,(0,top),(255,top),(45,60,69),3,cv.LINE_AA)
            cv.rectangle(pixels,(0,top+3),(9,bottom-3),accent,-1)
            cv.putText(pixels,f"{i+1:02d}",(24,bottom-12),cv.FONT_HERSHEY_DUPLEX,1.39,
                       (215,220,203),3,cv.LINE_AA)
            for k in (0,1):
                cv.rectangle(pixels,(139+49*k,(bottom+top)//2-3),
                             (167+49*k,(bottom+top)//2+3),(122,113,88),-1)
    # Subpixel raster pattern, staggered row current and darker screen edges.
    intensity=1-.18*(x%4==0)-.14*(y%4==0)-.11*np.exp(-np.minimum(x,w-x)/11)
    rgb=np.clip(pixels*intensity[:,:,None],0,255).astype("u1")
    if not cv.imwrite(str(site.path/"landmark-led.png"),rgb[:,:,::-1]):
        raise IOError("Cannot write landmark graphics")


def panel(g,a,b,low,top,u0=0,v0=0,u1=1,v1=1):
    # The panels are seen from the exterior of a clockwise X/Z outline.
    # In that view local edge endpoint b is at the left of the display.
    g.face(a,b,low,top,"#ffffff","panel",[(u1,v1),(u1,v0),(u0,v0),(u0,v1)])


def pylon(g):
    ims=g.site.id==71
    low=g.floor(0,0,g.w,g.d)
    base=1.02 if ims else 3.26
    g.box(0,0,g.w*1.03,g.d*1.03,low,.34,"#a4a39c","mineral")
    g.post(0,0,min(g.d*.73,1.35),.32,base+.24,SHADOW)
    g.box(0,0,g.w,g.d,base,g.h,INK,"metal")
    for s in (-1,1):
        for t in (-1,1):
            g.beam((g.w*.5*s,g.d*.5*t,base),(g.w*.5*s,g.d*.5*t,g.h),
                   .103,"#bec8cd" if ims else WHITE)
        panel(g,(-s*g.w*.454,-s*(g.d/2+.028)),(s*g.w*.454,-s*(g.d/2+.028)),
              base+.19,g.h-.29)
        if ims:
            panel(g,(s*(g.w/2+.029),-s*g.d*.449),(s*(g.w/2+.029),s*g.d*.449),
                  base+.19,g.h-.29)
        else:
            for k in range(9):
                v0,v1=(base+(g.h-base)*t/9 for t in (k,k+1))
                g.beam((s*(g.w/2+.045),-g.d*.44,v0),(s*(g.w/2+.045),g.d*.44,v1),.101,SHADOW)
    g.box(0,0,g.w+.21,g.d+.21,g.h-.24,g.h+.03,PEARL,"metal")
    if ims:
        g.post(0,0,.101,g.h,g.h+2.01,PEARL)
        for k in range(5):
            def ring(j,t):
                radius=.37-.042*j
                return (.29+.62*j,radius*math.cos(t),g.h+1.6-.048*j*j+radius*math.sin(t))
            for j in range(10):
                a,b=j*TAU/10,(j+1)*TAU/10
                g.quad(ring(k,a),ring(k+1,a),ring(k+1,b),ring(k,b),
                       "#ef6b2d" if k%2==0 else WHITE)
    else:
        g.lamp(0,0,g.h+.02,.25)


def starter(g):
    # The outer starter support stays outside the racing surface. The box
    # extends only at marshal height over the wall, as at the Yard of Bricks.
    x=-g.w*.37
    low=g.floor(x,0,1.24,1.31)
    g.box(x,0,1.24,1.31,low,.41,SHADOW,"mineral")
    g.post(x,0,.62,.34,g.top,PEARL)
    g.beam((x,0,3.98),(g.w*.25,0,g.top),.28,IRON)
    g.box(0,0,g.w,g.d,g.top-.29,g.top,WHITE)
    for s in (-1,1):
        g.rail((-g.w/2,s*g.d/2),(g.w/2,s*g.d/2),g.top,1.16)
        for t in (-1,1):
            g.beam((s*g.w*.44,t*g.d*.41,g.top),(s*g.w*.44,t*g.d*.41,g.h),.08,PEARL)
    g.box(0,0,g.w+.26,g.d+.16,g.h-.18,g.h,INK)
    for k in range(14):
        for j in range(2):
            c=WHITE if (k+j)%2 else INK
            g.box(-g.w/2+.17+k*g.w/14,-g.d/2,g.w/14,.13,g.top+j*.33,g.top+(j+1)*.33,c)


def cable(g,a,b,sag,width):
    def point(t):
        return (a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,
                a[2]+(b[2]-a[2])*t-4*t*(1-t)*sag)
    for j in range(12):
        g.beam(point(j/12),point((j+1)/12),width,SHADOW)


def video(g):
    h=g.top
    radius=g.record["ringM"]/2
    belt=g.record["beltM"]
    size=g.w/2
    # Separate lower annulus. The dark centre remains open to the frame.
    for i in range(48):
        a,b=i*TAU/48,(i+1)*TAU/48
        p,q=(radius*math.cos(a),radius*math.sin(a)),(radius*math.cos(b),radius*math.sin(b))
        panel(g,p,q,h,h+belt,(i%12)/12,.805,((i%12)+1)/12,.995)
        g.beam((*p,h),(*q,h),.18,INK)
        g.beam((*p,h+belt),(*q,h+belt),.19,IRON)
        if i%4==0:
            g.beam((*p,h+belt),(*p,h+3.1),.18,IRON)
    low=h+belt+1.1
    high=low+g.record["screenM"]
    g.box(0,0,g.w,g.w,low-.22,high+.32,INK,"metal")
    for s in (-1,1):
        panel(g,(-size*s,-(size+.04)*s),(size*s,-(size+.04)*s),low,high,0,0,1,.79)
        panel(g,((size+.04)*s,-size*s),((size+.04)*s,size*s),low,high,0,0,1,.79)
        for t in (-1,1):
            g.box(s*size,t*size,.38,.38,low-.30,high+.46,PEARL)
            g.beam((s*size,t*size,high+.43),(s*2.35,t*2.35,g.h+1.93),.24,IRON)
        g.beam((s*size,-size,high+.62),(s*size,size,high+.62),.19,WHITE)
        g.beam((-size,s*size,high+.62),(size,s*size,high+.62),.19,WHITE)
        g.beam((-size,s*size,low-.39),(size,s*size,low-.39),.20,INK)
        g.beam((s*size,-size,low-.39),(s*size,size,low-.39),.20,INK)
    for j in range(-4,5):
        g.box(j*1.97,0,1.72,g.w*.86,high+.32,high+.63,SHADOW)
    # Real-scale steel towers, cap trusses and two main strands to each
    # corner assembly. Both rear stays descend to the sampled terrain.
    for lon,lat,height in g.record["masts"]:
        x,z=g.offset((lon,lat))
        grade=g.grade(x,z)
        top=grade+height
        d=math.hypot(x,z)
        ux,uz=x/d,z/d
        assembly=(math.copysign(size,x),math.copysign(size,z),high+.69)
        for side in (-1,1):
            px,pz=x-side*2.38*uz,z+side*2.38*ux
            g.box(px,pz,3.8,3.8,g.floor(px,pz,3.8,3.8),grade+1.03,SHADOW,"mineral")
            g.beam((px,pz,grade+.83),(px,pz,top),.88,PEARL,"metal",1.24)
            ax,az=px+ux*24-uz*side*6,pz+uz*24+ux*side*6
            cable(g,(px,pz,top),(ax,az,g.grade(ax,az)),.49,.104)
            cable(g,(px,pz,top),assembly,2.05,.146)
            for n in range(9):
                a,b=grade+height*n/9,grade+height*(n+1)/9
                g.beam((px,pz,a),(x+side*2.38*uz,z-side*2.38*ux,b),.21,PEARL)
        g.beam((x-uz*3,z+ux*3,top),(x+uz*3,z-ux*3,top),.93,IRON,"metal",1.3,True)
        g.lamp(x,z,top+.66,.28)
