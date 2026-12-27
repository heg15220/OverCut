"""RF-3D-02/03 §7.2. Longitudinal pit complexes following the surveyed grade.

The modular fronts share construction details, not a silhouette. Each
venue has its own massing, shutter schedule, terrace, roof and supports.
"""
from .geometry import (math, np, Detail, WHITE, PEARL, SHADOW, IRON, INK,
                       BLUE, edges, rectangle, corners, ellipse)

CONCRETE="#c6c3b9"
CLT="#b88d61"
GUN="#303a40"
RED="#ab3630"
DEEP="#243f48"


class PitGrade(Detail):
    def __init__(self,parent):
        super().__init__(parent.site,parent.record,parent.m)
        # Regress the frontage against the same finite terrain used by
        # Blender. A single sloping plane avoids steps through the garage
        # floor and prevents cameras seeing underground at Spa and Monza.
        x=np.linspace(-self.w*.475,self.w*.475,25)
        xyz=[self.xy(u,-self.d*.37) for u in x]
        y=self.site.height(xyz)-self.base
        slope,intercept=np.polyfit(x,y,1)
        error=np.abs(y-(slope*x+intercept))
        keep=error<max(.32,float(np.median(error))*2.25)
        if keep.sum()>=12:
            slope,intercept=np.polyfit(x[keep],y[keep],1)
        self.slope=float(np.clip(slope,-.044,.044))
        self.base+=float(intercept)
        parent.base=self.base

    def point(self,x,z,h):
        return super().point(x,z,h+x*self.slope)

    def grade(self,x,z):
        return super().grade(x,z)-x*self.slope


def ringglass(g,outline,a,b,pitch=2.4,tint=DEEP,metal=PEARL,split=0):
    for p,q in edges(outline):
        g.panes(p,q,a,b,pitch,tint,metal,split)


def slab(g,x,z,w,d,y,h,color=PEARL,material="painted"):
    g.box(x,z,w,d,y,y+h,color,material)


def garages(g,start,end,front,depth,n,door,fascia,top=4.4,glass=False,
            specials=(),opening=None):
    """Shutters recessed 0.6 m between piers with a darker service return."""
    pitch=(end-start)/n
    center=(start+end)/2
    z=front+depth/2
    rear=front+depth
    foot=min(g.grade(start+pitch*j,f) for j in range(n+1) for f in (front,rear))-.62
    low=min(foot,-.64)
    g.box(center,z+1.23,end-start,depth-2.46,low,top-.3,GUN,"mineral")
    g.box(center,z,end-start+.21,depth+.26,top-.52,top,fascia)
    for i in range(n):
        x=start+(i+.5)*pitch
        b=x-pitch/2
        w=opening or pitch-.51
        gap=(pitch-w)
        base=min(-.03,g.grade(x,front)-.12)
        # Short returns cast shadows on the garage face from either side.
        g.box(b+gap*.5,front+1.26,gap,2.52,low,top-.52,CONCRETE,"mineral")
        left,right=b+gap,b+pitch
        if i in specials:
            g.face((left,front+.28),(right,front+.28),base,top-.52,SHADOW)
            for y in (1.66,2.21,2.76):
                g.beam((left,front+.25,y),(right,front+.25,y),.148,IRON)
        elif glass:
            g.panes((left,front+.36),(right,front+.36),base,top-.52,w/3,"#43666b",INK,.35)
        else:
            # Separately modelled tracks, transom and shutter floor strip.
            h=top-.52
            y0=base if i%7 not in (2,3) else 2.92
            g.face((left,front+.56),(right,front+.56),y0,h,door)
            if y0>base:
                g.face((left,front+2.32),(right,front+2.32),base,y0,"#141d22")
                g.beam((left,front+1.26,2.68),(right,front+1.26,2.68),.086,"#e8e4cf")
            else:
                g.face((left,front+.52),(right,front+.52),1.81,2.32,DEEP,"glass")
                for k in (1,2,3):
                    a=left+k*w/4
                    g.beam((a,front+.51,1.8),(a,front+.51,2.33),.071,PEARL)
                g.face((left,front+.49),(right,front+.49),3.12,3.18,SHADOW)
            g.beam((left,front+.47,y0),(right,front+.47,y0),.091,IRON)
        g.beam((b+gap*.5,front,top-.54),(b+gap*.5,front+.84,top-1.11),.096,SHADOW)
        if i%2==0:
            g.face((x+pitch*.85,rear+.015),(x-pitch*.74,rear+.015),-.21,top-.78,SHADOW)
            g.face((x+pitch*.79,rear+.03),(x-pitch*.68,rear+.03),1.78,2.19,DEEP,"glass")
    g.box(end,front+1.26,.15,2.52,low,top-.52,CONCRETE,"mineral")


def clerestory(g,left,right,z,depth,base,h=3.63,tint=DEEP,wall=PEARL,post=IRON):
    w=right-left
    x=(left+right)*.5
    g.box(x,z+depth*.5,w,depth,base,base+.91,wall)
    ringglass(g,rectangle(x,z+depth*.5,w-.32,depth-.32),base+.91,base+h-.54,
              2.29,tint,post)
    g.box(x,z+depth*.5,w+.37,depth+.45,base+h-.54,base+h,wall)


def shade(g,left,right,z,y,overhang,tilt,color,posts):
    q=z-overhang
    g.quad((left,q,y+tilt),(left,z,y),(right,z,y),(right,q,y+tilt),color)
    g.quad((left,q,y+tilt-.08),(right,q,y+tilt-.08),(right,z,y-.08),(left,z,y-.08),SHADOW)
    g.beam((left,q,y+tilt),(right,q,y+tilt),.142,PEARL,"metal",.23)
    for i in range(posts+1):
        x=left+(right-left)*i/posts
        g.beam((x,z,y-.19),(x,q,y+tilt-.12),.139,PEARL,"metal",.21)


def aerials(g,x,z,h):
    for k in (-1,0,1):
        y=h+2.67+.78*(1-abs(k))
        g.post(x+k*1.23,z,.094,h,y,SHADOW,"metal",6)
        g.lamp(x+k*1.23,z,y,.127)


def pitblock(g):
    g=PitGrade(g)
    DESIGN[g.record["design"]](g,g.record["bays"])


def spa(g,n):
    garages(g,-155.8,140.8,-12.94,21.88,n,"#90979c",SHADOW)
    # Ribbed metal skin with a recess for the podium and F1 control suite.
    for left,right in ((-156,-64.1),(14.1,140.8)):
        x=(left+right)*.5
        w=right-left
        g.box(x,-1.62,w,22.94,4.4,11.91,"#9ba2a5","metal")
        for i in range(13):
            y=4.73+i*.56
            g.face((left,-13.106),(right,-13.106),y,y+.093,IRON,"metal")
        g.box(x,-1.74,w+.11,23.14,11.91,12.31,WHITE)
        ringglass(g,rectangle(x,-1.74,w-.44,22.6),12.31,15.92,4.1,"#33545a",WHITE)
        g.rail((left,-13.31),(right,-13.31),12.31,3.54,1.08,IRON)
        # Repeated shallow marquee ridges over the hospitality terraces.
        bays=round(w/11.78)
        for k in range(bays):
            a=left+k*w/bays
            b=left+(k+1)*w/bays
            g.quad((a,-13.56,16.06),(a,-1.74,18.55),(b,-1.74,18.55),(b,-13.56,16.06),WHITE)
            g.quad((a,-1.74,18.55),(a,10.1,16.06),(b,10.1,16.06),(b,-1.74,18.55),PEARL)
            g.beam((a,-13.68,16.07),(a,-1.74,18.61),.106,PEARL)
            g.beam((a,-1.74,18.61),(a,10.16,16.07),.106,SHADOW)
            if k%2==0:
                g.post(a,9.12,.08,16.01,20.23,WHITE)
    # Press suite with a long glazed return recessed behind the podium.
    g.box(-25.05,-1.25,78.1,22.22,4.4,7.66,SHADOW)
    g.box(-30.8,-2.61,46.6,26.24,7.66,8.05,PEARL)
    ringglass(g,rectangle(-30.8,-2.61,46.26,26.01),8.05,11.62,2.14,"#2c444d",INK)
    g.box(-25.05,-2.62,78.1,26.97,11.62,12.93,SHADOW,"metal")
    ringglass(g,rectangle(-25.05,-1.42,77.94,24.53),12.93,16.33,2.74,"#315858",INK)
    g.box(-25.05,-2.31,78.96,26.19,16.33,17.41,SHADOW,"metal")
    g.box(-18,1.13,13.21,6.8,17.41,19.71,PEARL)
    g.post(-17.23,1,.17,19.71,g.h,IRON)
    for x in (-58.83,6.36):
        g.box(x,-11.46,4.68,3.52,-.72,7.64,RED)
        g.box(x,-14.55,9.79,4.1,7.66,8.05,PEARL)
        g.rail((x-4.9,-16.31),(x+4.9,-16.31),8.05,1.94)
    for x in (-56.11,-7.41,77.66,119.78):
        g.box(x,12.45,3.72,6.47,g.floor(x,12.45,3.72,6.47),12.32,SHADOW)
        for h in (2.18,6.32,10.4):
            g.face((x+1.66,15.72),(x-1.66,15.72),h,h+1.53,BLUE,"glass")


def zandvoort(g,n):
    charcoal="#38393d"
    garages(g,-83.3,69,-10.07,23.45,n,IRON,charcoal)
    clerestory(g,-83.3,69,-10.66,24.3,4.4,3.89,"#375961",charcoal,INK)
    for k in range(11):
        x=-83.3+k*15.23
        g.beam((x,-10.82,4.02),(x,-10.82,8.56),.28,INK)
    g.rail((-83,-10.14),(69,-10.14),8.29,2.87,1.18,INK)
    for i in range(3):
        x=-67.5+i*58
        g.box(x,6.18,11.27,5.63,8.28,9.46,SHADOW,"metal")
        for q in range(8):
            g.beam((x-4.57+q*1.28,4.03,9.51),(x-4.57+q*1.28,8.33,9.51),.21,IRON)
    # Six glazed infill doors at the Tarzan end, with a terrace above.
    garages(g,69,104,-12.18,22.94,6,INK,charcoal,4.85,True)
    g.box(85,0,31.9,24.94,4.85,5.62,charcoal)
    ringglass(g,rectangle(83.24,0,28.34,24.91),5.62,9.03,2.72,"#64858b",INK,.77)
    g.box(83.24,0,28.67,25.08,9.03,9.32,charcoal)
    for a,b in edges(rectangle(83.24,0,28.45,24.83)):
        g.rail(a,b,9.32,1.65,1.21,INK)
    g.rail((100.78,-12.03),(100.78,12.03),5.62,1.59,1.21,INK)
    # Smaller, projecting glass-fronted timing suite by the start end.
    g.box(-95,-4.58,20.31,14.18,g.floor(-95,-4.58,20.3,14),7.77,charcoal)
    g.box(-95,-6.61,22.54,14.42,7.77,8.24,PEARL,"metal")
    ringglass(g,corners(-95,-6.61,21.85,13.84,1.57),8.24,11.39,1.96,"#455c63",INK,.69)
    g.box(-95,-6.61,22.81,14.31,11.39,12.12,charcoal)
    g.box(-96.9,-2.61,8.11,4.32,12.12,g.h,IRON)
    aerials(g,-96,-2.61,g.h)


def montreal(g,n):
    roof=g.record["roofLengthM"]
    garages(g,-160.43,160.43,-12.16,22.97,n,"#6e777c",IRON,4.93)
    # Concrete slabs, club seating, recessed glass and a planted terrace.
    clerestory(g,-161.6,162.2,-6.91,17.97,4.93,4.42,"#527079",SHADOW,INK)
    g.box(0,-.7,324,25.23,9.35,9.69,PEARL)
    for y in (4.93,9.69):
        for j in range(4):
            z=-12.37+j*1.24
            g.box(0,z,321.3,1.27,y,y+.26+j*.43,"#535e61" if j%2 else IRON)
        g.face((-161.22,-13.05),(161.22,-13.05),y,y+1.14,"#537981","glass")
        g.rail((-161.2,-13.07),(161.2,-13.07),y,3.87,1.16,IRON)
    ringglass(g,rectangle(-6.47,2.76,239.8,15.31),9.69,13.46,3.18,"#41636f",IRON)
    g.box(135,2.3,42.84,14.1,9.69,9.96,"#557a55","mineral")
    for x in (-154.44,154.44):
        g.box(x,6,11.73,8.47,4.93,13.17,SHADOW)
        g.box(x,6,12.1,8.81,13.17,13.51,PEARL)
    # Glulam grid on alternating inclined steel supports. The roof itself
    # spans 300 m, unlike the longer ground slab mapped in OSM.
    g.box(0,-.77,roof,26.4,g.h-.34,g.h,WHITE)
    for i in range(51):
        x=-roof/2+i*roof/50
        g.beam((x,-13.9,g.h-.58),(x,12.3,g.h-.58),.24,CLT,"mineral",.48)
        if i<50:
            for j in range(3):
                z=-13.92+j*8.74
                g.beam((x,z,g.h-.61),(x+6,z+8.74,g.h-.61),.21,CLT,"mineral",.42)
                g.beam((x,z+8.74,g.h-.61),(x+6,z,g.h-.61),.21,CLT,"mineral",.42)
        if i%2==1:
            for s in (-1,1):
                g.beam((x,-8.24,9.7),(x+4.18*s,-11.62,g.h-.58),.216,IRON)
                g.beam((x,8.73,9.7),(x+4.18*s,10.38,g.h-.58),.214,IRON)
    g.beam((-150,-13.97,13.43),(150,-13.97,13.43),.21,CLT,"mineral",.63)
    for x in (-134,-70,-6,58,122):
        for k in range(4):
            g.box(x+3.46*k,9.1,3.18,2.94,g.h,g.h+.77,PEARL,"metal")


def hockenheim(g,n):
    # The circuit's plan separates 47 garages into 25 and 22 with three
    # service bays. Corrugated fabric spans each pair of modules.
    garages(g,-g.w/2,g.w/2,-9.41,18.86,n+3,GUN,INK,4.24,specials=(0,26,49))
    clerestory(g,-g.w/2,g.w/2,-10.39,20.8,4.24,3.37,DEEP,WHITE,WHITE)
    for i in range(26):
        x=-g.w/2+i*g.w/25
        if i<25:
            xx=x+g.w/25
            for z,tint in ((-10.83,WHITE),(10.83,PEARL)):
                a,b=(x,xx) if z<0 else (xx,x)
                g.quad((a,z,7.61),(a,0,g.h),(b,0,g.h),(b,z,7.61),tint)
        for z in (-10.83,10.83):
            g.beam((x,z,7.61),(x,0,g.h),.12,PEARL)
    for x,sign in ((-g.w/2,-1),(g.w/2,1)):
        p=[g.point(x,z,h) for z,h in ((-10.83,7.61),(0,g.h),(10.83,7.61))]
        g.m["painted"].add(p,(0,1,2) if sign<0 else (2,1,0),WHITE)


def island(g,n):
    garages(g,-126,131,-7.61,17.22,n,"#a4a8a6",PEARL,4.35)
    for start,end in ((-127,-43.1),(-42.82,44.9),(45.2,131)):
        clerestory(g,start,end,-7.89,17.86,4.35,3.82,"#29565f",WHITE,PEARL)
        shade(g,start,end,-7.84,7.36,1.91,-.44,PEARL,22)
        g.box((start+end)/2,-7.75,end-start,.24,8.17,g.h,WHITE)
        g.rail((start,8.84),(end,8.84),8.17,2.84,1.18,IRON)
    for x in (-86,0,86):
        for z in (-7.48,8.65):
            for sign in (-1,1):
                g.beam((x+sign*7.2,z,8.14),(x+sign*7.2,z,11.06),.16,WHITE)
                g.beam((x+sign*7.2,z,11.06),(x,z,13.6),.21,WHITE)
            g.beam((x-7.2,z,11.06),(x+7.2,z,11.06),.14,PEARL)
        g.beam((x,-7.48,13.6),(x,8.65,13.6),.14,WHITE)
        g.post(x,-7.48,.11,13.6,15.78,IRON)
    g.box(-131,.4,5.7,9.2,g.floor(-131,.4,5.7,9.2),9.55,PEARL,"metal")


def monza(g,n):
    garages(g,-114.95,114.95,-11.65,23.61,n,IRON,"#9eaeb7",4.35)
    ringglass(g,rectangle(0,0,229.9,24.08),4.35,9.78,2.22,"#2f606b",PEARL,.67)
    # Continuous horizontal solar screens below the removable roof frames.
    for y in (4.71,6.83,8.15,9.66):
        g.beam((-115,-12.24,y),(115,-12.24,y),.216,PEARL,"metal",.154)
    g.box(0,0,230.1,25.34,9.78,10.31,"#dbdedb")
    g.rail((-114.89,-12.4),(114.89,-12.4),10.31,2.8,1.19,IRON)
    for i in range(41):
        x=-115+i*5.75
        for sign in (-1,1):
            z=sign*9.34
            g.beam((x,z,10.31),(x,z,13.43),.15,WHITE)
            g.beam((x,z,13.43),(x,0,g.h),.173,WHITE,"metal",.26)
            g.beam((x,z,12.41),(x,z*.69,14.01),.122,PEARL)
            if i%5==1 and i<40:
                xx=x+5.75
                g.beam((x,z,13.41),(xx,z,10.31),.103,PEARL)
                g.beam((x,z,10.31),(xx,z,13.41),.103,PEARL)
    for z in (-9.34,-5.27,0,5.27,9.34):
        y=g.h-1.97*abs(z)/9.34
        g.beam((-115,z,y),(115,z,y),.15,WHITE)
    for x in (-91,-43,5,53,101):
        for j in range(4):
            g.box(x+j*2.85,10.79,2.45,3.54,10.31,11.38,PEARL)
            g.beam((x+j*2.85,9.17,11.46),(x+j*2.85,12.34,11.46),.74,SHADOW,"metal",.18)


def fuji(g,n):
    w,d=g.record["garageM"]
    # Centres of 34 seven-metre openings. Include the service intervals in
    # the structural pitch, never by stretching the published door size.
    garages(g,-119.55,141.62,-15.71,d,n,"#a4a8a6",PEARL,4.53,opening=w)
    for x,z,b,s in ((-138.01,2.94,36.57,21.04),(148.3,-1.69,13.16,25.89)):
        g.box(x,z,b,s,g.floor(x,z,b,s),9.16,WHITE,"mineral")
    g.box(12,9.91,258.27,7.88,g.floor(12,9.91,258.27,7.88),9.31,SHADOW)
    for k in range(17):
        x=-111.87+k*15.37
        g.box(x,-4.76,15.25,24.91,4.53,5.14,WHITE)
        ringglass(g,rectangle(x,-4.76,14.96,24.47),5.14,8.52,4.97,"#3d6265",PEARL)
        g.box(x,-4.76,15.26,25.33,8.52,10.45,"#dbdfdf")
        if k in (3,10):
            g.box(x,-17.71,9.61,.39,4.59,10.41,WHITE)
            g.face((x-3.98,-17.93),(x+3.98,-17.93),5.03,9.97,RED)
        for z in (-13.74,9.9):
            g.post(x-7.47,z,.59,10.39,14.43,WHITE)
    g.box(0,-1.09,300.28,30.31,10.12,10.47,PEARL)
    g.box(0,-14.51,299.6,1.13,10.47,11.69,WHITE)
    g.rail((-146.7,-14.98),(146.7,-14.98),11.69,4.37,.67,PEARL)
    g.box(0,-2.62,300.12,34.07,13.62,15.43,WHITE)
    g.box(0,-2.67,300.44,34.27,15.27,g.h,IRON,"metal")
    g.face((-150.12,-19.79),(150.12,-19.79),15.08,15.27,RED)
    for s in (-1,1):
        cap=[(s*131.54,-19.79),(s*149.4,-19.79),(s*162.1,4.1),
             (s*155.7,20.8),(s*131.54,10.09)]
        if s<0:
            cap.reverse()
        g.block(cap,14.06,15.19,PEARL)
        for x,z in cap:
            if abs(x)>145:
                g.post(x*.98,z*.91,.42,max(0,g.grade(x*.98,z*.91))-.48,14.21,WHITE)
        for x in (136.8,146.97):
            g.post(s*x,-12.96,.72,9.02,14.02,WHITE)


def fujib(g,n):
    w,d=g.record["garageM"]
    garages(g,-47.16,47.16,-5.42,d,n,"#899699",PEARL,4.62,opening=w)
    g.box(0,0,97.93,13.24,4.62,5.27,WHITE)
    g.rail((-48.31,-6.27),(48.31,-6.27),5.27,2.27,g.h-5.27,IRON)
    for x in (-39.62,0,39.62):
        g.box(x,3.84,8.11,4.71,5.27,6.36,SHADOW)
        for j in (-1,1):
            g.post(x+1.97*j,3.84,1.66,6.36,6.52,IRON,"metal",8)


def ricard(g,n):
    # The OSM bounding rectangle includes a deep paddock with projecting
    # service wings. Only the front 20 metres form a continuous building.
    garages(g,-127.6,112.8,-23.28,19.87,n,"#717a82","#d1c7b5",4.64)
    clerestory(g,-127.8,113.1,-22.87,18.79,4.64,4.45,"#516371","#dfd2b9",IRON)
    g.box(-7.35,-13.53,241.7,19.32,9.09,g.h,"#c49d79")
    shade(g,-127,113,-22.57,8.48,2.1,-.28,"#cec6b8",34)
    g.rail((-127,-22.95),(113,-22.95),g.h,3.54,1.04,PEARL)
    for x in (-108.3,-80.13,-51.67,-23.8,4.83,33.18,62.1,90.13):
        g.box(x,2.13,5.97,13.33,g.floor(x,2.13,5.97,13.33),9.33,"#c1b09c","mineral")
        for i in range(3):
            y=1.36+i*2.88
            g.face((x+2.22,8.83),(x-2.22,8.83),y,y+1.57,DEEP,"glass")
    g.box(3.21,6.61,18.85,22.72,g.floor(3.21,6.61,18.85,22.72),10.75,PEARL)
    for x in (-110.55,-4.01,96.24):
        g.box(x,-11.24,17.1,8.83,g.h,12.95,"#bdb6af")
        g.box(x,-11.24,17.81,9.1,12.95,13.21,WHITE)
        for k in range(3):
            g.post(x-4.1+k*4.12,-11.24,1.59,13.21,13.47,SHADOW)
    g.box(121.71,-15.27,17.42,12.48,g.floor(121.71,-15.27,17.42,12.48),7.8,PEARL)


def ricardExtension(g,n):
    garages(g,-45.76,45.76,-6.09,12.58,n*2+2,"#7f8e98",PEARL,4.27,specials=(0,11))
    clerestory(g,-46.11,46.21,-6.39,12.78,4.27,3.86,"#385f69","#d4c6b6",WHITE)
    for j in range(5):
        x=-23.75+j*14.19
        g.box(x,-3.78,7.53,4.82,8.13,8.76,PEARL)
        ringglass(g,rectangle(x,-3.78,7.41,4.53),8.76,g.h-.32,2.62,"#365c6f",IRON)
        g.box(x,-3.78,7.94,5.18,g.h-.32,g.h,WHITE)
    g.rail((-45.94,6.17),(45.94,6.17),8.13,2.52)
    g.box(-36.36,-4.01,14.25,8.08,8.13,8.67,PEARL)
    g.box(-36.36,-.59,14.11,.57,8.67,11.56,BLUE)
    g.rail((-43.16,-7.77),(-29.56,-7.77),8.67,1.21,.97,IRON)
    for x,h in ((-38.34,.32),(-36.36,.63),(-34.38,.21)):
        g.box(x,-4.71,1.95,1.27,8.67,8.67+h,SHADOW)


def mugello(g,n):
    # Twenty twelve-metre boxes, each with a pair of rolling shutters.
    w,d=g.record["garageM"]
    garages(g,-n*w/2,n*w/2,-6.26,d,2*n,"#8d393c",WHITE,4.44)
    clerestory(g,-124.7,124.7,-6.95,14.08,4.44,4.19,"#425963",WHITE,INK)
    for k in range(10):
        x=-124.3+k*18.31
        shade(g,x,x+18.28,-6.89,8.36,.74,-.41,PEARL,3)
        for j,tint in enumerate(("#209762",WHITE,"#be3834")):
            u=x+6.11*j
            g.box(u+3.06,-6.84,6.1,.37,8.63,10.45,tint)
        g.box(x+9.12,0,18.22,13.91,8.63,9.3,PEARL)
    # Race control rises at the north-eastern end, distinctly above the
    # long terrace in the regional surface model.
    for j in range(3):
        y=8.63+j*3.93
        g.box(92.28,0,64.56,14.32,y,y+.94,WHITE)
        ringglass(g,rectangle(92.28,0,64.41,14.19),y+.94,y+3.67,
                  1.98,"#335161",INK)
        shade(g,60.12,124.46,-6.98,y+3.67,1.09,-.37,PEARL,22)
        g.box(92.28,0,64.56,14.39,y+3.67,y+3.93,PEARL)
    g.box(92.28,0,64.82,14.68,20.42,g.h,WHITE)
    g.rail((60.17,-6.91),(124.3,-6.91),g.h,2.25)
    aerials(g,110.13,3.64,g.h)
    for x in (63.41,122.46):
        # The shafts project over the lane from the first floor up only.
        g.box(x,-5.52,3.73,1.45,.03,4.44,SHADOW)
        g.box(x,-6.84,3.73,1.45,4.44,g.h,SHADOW)
    g.box(92.46,-7.28,21.97,.41,18.81,g.h,WHITE)


def hungary(g,n):
    # 36 numbered garages plus five ancillary boxes on pit lane and
    # five access cores. Garage F is only on the paddock side.
    access=(4,12,25,32,39)
    garages(g,-168.6,168.6,-8.71,17.52,n+len(access),"#45494d",INK,4.76,specials=access)
    for x in (-135.7,-77.05,18.37,69.65,120.93):
        g.box(x,7.72,5.16,4.08,4.76,17.12,GUN)
    for j in range(3):
        y=4.76+3.89*j
        left=-169.8+1.17*j
        right=169.8-1.17*j
        g.box(0,0,right-left,19.31,y,y+.67,"#777d80","metal")
        ringglass(g,corners(0,.71,right-left-.33,16.79,2.41),
                  y+.67,y+3.72,3.14,"#374c55",INK)
        g.box(0,0,right-left,19.13,y+3.72,y+3.89,INK)
        g.face((left,-9.6),(right,-9.6),y+.67,y+1.71,"#48616b","glass")
        g.beam((left,-9.62,y+1.72),(right,-9.62,y+1.72),.091,IRON)
        for i in range(27):
            x=left+(right-left)*(i+.35)/27
            g.beam((x,-8.94,y+.63),(x+1.34,-8.94,y+3.8),.284,PEARL)
    for k in range(8):
        x=-140+k*40
        g.box(x,2.33,30.34,12.61,16.43,17.14,GUN)
        ringglass(g,rectangle(x,2.33,30.06,12.45),17.14,19.43,3.14,"#304f59",SHADOW)
        g.box(x,.79,32.83,16.11,19.43,g.h,"#d1d2d3")
        shade(g,x-16.39,x+16.39,-7.15,20.18,3.31,-.27,WHITE,6)
    g.rail((-167.48,-9.19),(167.48,-9.19),16.43,3.81,1.02,IRON)


def bathurst(g,n):
    garages(g,-152.87,151.8,-11.58,15.08,n,"#acb0af",WHITE,4.8)
    clerestory(g,-152.87,151.91,-11.83,15.33,4.8,4.18,"#41606f",WHITE,PEARL)
    shade(g,-152.87,151.9,-11.41,8.84,2.18,-.34,WHITE,36)
    g.box(0,-4.21,305.99,16.31,8.98,9.56,PEARL)
    for x in (-84.55,-17.29,49.71,117.16):
        g.box(x,7.41,9.93,9.37,g.floor(x,7.41,9.93,9.37),9.67,PEARL)
        g.box(x,7.41,10.43,9.82,9.67,g.h,SHADOW)
        for h in (1.51,5.47):
            g.panes((x+3.84,12.16),(x-3.84,12.16),h,h+2.34,1.76,BLUE,PEARL)
    g.rail((-152,-11.96),(152,-11.96),9.56,2.88,1.18,IRON)
    for k in range(18):
        x=-145.13+k*17.09
        g.box(x,.17,4.31,2.54,9.55,10.26,SHADOW)
        g.post(x,.17,1.64,10.26,10.49,IRON,"metal",10)


DESIGN={f.__name__:f for f in (spa,zandvoort,montreal,hockenheim,monza,fuji,fujib,
                                 island,ricard,ricardExtension,mugello,hungary,bathurst)}
