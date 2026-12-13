"""RF-3D-03 §7.2. Surveyed pedestrian spans, terraces and glazing."""
from atlasgeo import np, cv
from .geometry import (math, TAU, PEARL, WHITE, SHADOW, IRON, INK, BLUE, ellipse,
                       edges, rectangle, corners)
from .pitblock import ringglass, GUN
from .bridges import pier, stairs
from .displays import panel

RED="#ac2333"
STONE="#8e8f91"


def overpass_art(site):
    # Neutral geographic signs drawn in the venue's palette. The
    # individual advertising banners in event photos are not reproduced.
    name,bg,fg,mark={
        24:("MUGELLO",(228,228,222),(137,31,34),(0,111,76)),
        75:("MOUNT PANORAMA",(149,25,34),(239,238,232),(245,193,35)),
        105:("PHILLIP ISLAND",(21,44,106),(241,241,239),(35,132,180)),
        89:("TALLADEGA",(32,40,47),(241,241,231),(191,62,54)),
        115:("KENTUCKY",(26,49,81),(239,243,235),(191,62,54)),
        107:("MOSPORT",(172,38,47),(239,235,230),(225,227,217))
    }[site.id]
    # Basis transcoding to BCn on Windows requires full 4x4 blocks.
    w,h=2048,228
    pixels=np.empty((h,w,3),dtype="u1")
    pixels[:]=bg
    cv.rectangle(pixels,(0,0),(w-1,8),mark,-1)
    cv.rectangle(pixels,(0,h-9),(w-1,h-1),mark,-1)
    font=cv.FONT_HERSHEY_DUPLEX
    size=cv.getTextSize(name,font,1,1)[0]
    scale=min(1280/size[0],123/size[1])
    weight=int(round(scale*2.67))
    width,height=cv.getTextSize(name,font,scale,weight)[0]
    cv.putText(pixels,name,((w-width)//2,(h+height)//2),font,scale,fg,weight,cv.LINE_AA)
    for k in range(3):
        color=[mark,(241,240,239),(171,43,47)][k] if site.id==24 else mark
        for sign in (-1,1):
            x=61+k*79 if sign<0 else w-326+k*79
            p=np.array([(x,167),(x+69,167),(x+118,61),(x+49,61)],dtype="i4")
            cv.fillConvexPoly(pixels,p,color,cv.LINE_AA)
    if not cv.imwrite(str(site.path/"landmark-led.png"),pixels[:,:,::-1]):
        raise IOError("Cannot write overpass graphics")


def steel_support(g,x,d,h):
    half=1.38
    for s in (-1,1):
        z=s*d*.37
        lo=g.floor(x,z,3.54,.99)
        g.box(x,z,3.53,.99,lo,max(lo+.11,g.grade(x,z)+.39),STONE,"mineral")
        for t in (-1,1):
            p=x+t*half
            g.beam((p,z,lo+.21),(p,z,h+.1),.23,IRON)
            g.beam((p,z,.42),(x-t*half,z,h*.52),.16,SHADOW)
            g.beam((p,z,h*.52),(x-t*half,z,h),.16,SHADOW)
        g.beam((x-half,z,h*.52),(x+half,z,h*.52),.22,IRON)
        g.beam((x-half,z,h),(x+half,z,h),.27,IRON)
        g.beam((x+s*half,-d*.38,h),(x+s*half,d*.38,h),.22,IRON)


def overpass(g):
    a,d,h=g.w/2,g.d,g.top
    design=g.record["design"]
    is_concrete=design=="ricard"
    g.box(0,0,g.w,d,h,h+.44,PEARL,"mineral" if is_concrete else "metal")
    for s in (-1,1):
        x=s*(a-1.83)
        z=s*(d/2-.117)
        g.beam((-a,z,h+.06),(a,z,h+.06),.25,SHADOW,"metal",.35)
        if is_concrete:
            pier(g,x,0,1.31,d*.92,h)
            g.rail((-a,z),(a,z),h+.44,1.94,g.h-h-.44,IRON)
            for k in range(13):
                u=-a+k*g.w/13
                g.box(u+g.w/26,z,g.w/13-.022,.17,h+.41,h+1.11,STONE,"mineral")
        else:
            steel_support(g,x,d,h)
            g.box(0,z,g.w,.17,h+.41,g.h,WHITE)
            panel(g,(a*s,z+s*.11),(-a*s,z+s*.11),h+.56,g.h-.09)
            for j in range(12):
                u=-a+j*g.w/12
                g.beam((u,z-s*.12,h+.51),(u+g.w/12,z-s*.12,g.h-.17),.106,SHADOW)
            g.beam((-a,z,g.h),(a,z,g.h),.132,PEARL)
        if design=="mosport" and s<0:
            # Western ramp is bent at a right angle to the paddock.
            stairs(g,-a,0,-18.2,18.23,h+.44,d*.68)
        elif design=="bathurst" and s<0:
            g.box(-a-1.97,0,3.94,d,h,h+.44,PEARL)
            g.rail((-a-3.94,-d*.46),(-a,-d*.46),h+.44)
            g.rail((-a-3.94,d*.46),(-a,d*.46),h+.44)
        else:
            run=13.08 if is_concrete else 10.77
            stairs(g,a*s,0,run*s,0,h+.44,d*.78)
    if design=="island":
        for k in range(5):
            x=k*1.12-2.24
            g.box(x,0,1.02,1.13,h-.38,h,INK)
            g.post(x,0,.26,h-.47,h-.38,PEARL,"metal",8)


def mugelloSpan(g):
    a,d,h=g.w/2,g.d,g.top
    g.box(0,0,g.w,d,h,h+.43,IRON,"metal")
    for i in range(34):
        x=-a+i*g.w/34
        b=x+g.w/34
        for s in (-1,1):
            g.beam((x,s*d*.48,h-.17),(b,-s*d*.48,h-.17),.134,IRON)
        g.beam((x,-d*.48,h-.13),(x,d*.48,h-.13),.128,SHADOW)
    for s in (-1,1):
        x=2+s*13.97
        z=s*d*.49
        for side in (-1,1):
            o=side*(d/2+.24)
            g.post(x,o,.53,g.grade(x,o)-.45,g.h-.16,SHADOW,"metal",10)
            g.post(x,o,.94,g.grade(x,o)-.49,g.grade(x,o)+.41,STONE,"mineral",10)
        for t in (.26,.58,.96):
            g.beam((x,-d*.54,h*t),(x,d*.54,h*t),.31,SHADOW)
        g.panes((a*s,z),(-a*s,z),h+.43,g.h-1.42,1.91,"#657782",IRON,.53)
        g.box(0,z,g.w,.17,g.h-1.42,g.h-.13,WHITE)
        panel(g,(s*12.98,z+s*.098),(-s*12.98,z+s*.098),g.h-1.36,g.h-.2)
    g.box(0,0,g.w+.28,d+.28,g.h-.13,g.h,WHITE)


def rooftop(g):
    # The south tower is 30 m high from the low paddock side. It would
    # be considerably too tall if measured from the road at midspan.
    x,z=22.3,.33
    cap=g.record["heightM"]+g.grade(x,z)
    crown=max(18.5,min(25.1,cap))
    low=g.top
    # Both service cores are clear of the race surface. Buttresses pass
    # through the fitted hillside at the north end.
    for u,v,w,d in ((-28,-1.34,10.06,13.32),(22.3,.33,9.82,10.11)):
        y=g.floor(u,v,w,d)
        g.box(u,v,w,d,y,crown-4.37,STONE,"mineral")
        count=round((crown-4.37-y)/1.58)
        for k in range(count):
            if k%2==0:
                a=y+(crown-4.37-y)*k/count
                g.box(u,v,w+.096,d+.096,a,a+1.54,"#a3a4a8","metal")
    # Stairs outside the tower, intermediate landings and guarding.
    a,b=27.22,33.27
    level=g.grade(30,0)
    runs=max(3,round((low+5.23-level)/2.01))
    delta=(low+5.23-level)/runs
    for j in range(runs):
        h=level+j*delta
        u,v=(a,b) if j%2==0 else (b,a)
        f=-3.27 if j%2==0 else .03
        for k in range(12):
            x=u+(v-u)*(k+.5)/12
            g.box(x,f,abs(v-u)/12+.01,2.77,h+k*delta/12-.09,h+(k+1)*delta/12,PEARL)
        g.box(v,f+(.91 if j%2==0 else -.91),1.19,5.1,h+delta-.17,h+delta,SHADOW)
        for sign in (-1,1):
            s=f+sign*1.37
            g.beam((u,s,h),(v,s,h+delta),.14,IRON)
            g.beam((u,s,h+1.16),(v,s,h+delta+1.16),.09,IRON)
    for x in (a,b):
        for z in (-4.65,1.44):
            g.beam((x,z,g.grade(x,z)-.39),(x,z,low+5.3),.31,INK)
    # Trapezoidal plan follows way 1372681544. Split the concave corner
    # into the main span and the angled observation platform.
    body=[(-35.37,6.99),(-34.27,-10.89),(15.46,-8.19),(23.43,6.97)]
    platform=[(14.71,7.02),(15.5,-8.22),(23.93,-13.84),(35.37,2.73),(19.39,13.81)]
    g.box(-4.18,-.67,48.55,11.71,low,low+2.42,STONE,"mineral")
    g.box(-4.18,-.67,48.8,11.98,low+2.02,low+2.41,PEARL,"metal")
    for side in (-1,1):
        u=side*5.79-.67
        g.beam((-28.46,u,low+.25),(20.04,u,low+.25),.42,SHADOW)
        for k in range(10):
            x=-28.46+4.85*k
            g.beam((x,u,low+.25),(x+2.43,u,low+2.47),.22,PEARL)
            g.beam((x+4.85,u,low+.25),(x+2.43,u,low+2.47),.22,PEARL)
    for y in (low+2.41,low+7.13):
        g.block(body,y,y+.92,RED)
        g.block(platform,y+.036,y+.967,RED)
        for p,q in edges(platform):
            if p==platform[0]:
                continue
            g.rail(p,q,y+.967,1.71,1.12,PEARL)
    ringglass(g,rectangle(-8.14,-1.51,45.55,12.77),low+3.33,low+7.13,
              2.67,"#405463",INK,.57)
    for side in (-1,1):
        for i in range(11):
            x=-29.33+i*3.91
            g.beam((x,side*6.66-1.54,low+3.33),
                   (x+2.22,side*6.66-1.54,low+7.13),.23,PEARL)
    g.box(20.92,.31,12.5,10.73,low+8.07,crown-1.87,GUN)
    g.box(21.57,.14,18.2,14.68,crown-2.01,crown-1.37,INK)
    for k in range(4):
        x=17.6+k*2.72
        for side in (-1,1):
            g.box(x,.21+side*6.34,.42,2.11,low+7.47,crown,RED)
    for k in range(9):
        x=-30.66+k*4.63
        g.box(x,-1.56,4.14,8.35,low+8.06,low+8.26,"#435361","glass")
