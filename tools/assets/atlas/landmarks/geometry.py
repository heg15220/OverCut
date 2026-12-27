"""RF-3D-03 §7.2. Metric construction primitives for the surveyed landmarks.

Each local (u, v, h) frame rotates clockwise in the east/south plane. Edges
around a horizontal outline run clockwise in this plane. Blender reverses the
south axis, hence roof indices are reversed and exterior walls ascend first.
"""
from atlasgeo import np, math, shp
from blender_mesh import Batch

TAU = 2*math.pi
WHITE = "#e7e7e1"
PEARL = "#c8ccca"
SHADOW = "#7a8388"
IRON = "#495762"
INK = "#263239"
BLUE = "#49758a"


def ellipse(w, d, n, x=0, z=0, angle=0):
    return [(x+math.cos(angle+i*TAU/n)*w/2, z+math.sin(angle+i*TAU/n)*d/2)
            for i in range(n)]


def rectangle(x,z,w,d):
    return [(x-w/2,z-d/2), (x+w/2,z-d/2), (x+w/2,z+d/2), (x-w/2,z+d/2)]


def corners(x,z,w,d,clip):
    a,b=w/2,d/2
    return [(x-a+clip,z-b),(x+a-clip,z-b),(x+a,z-b+clip),(x+a,z+b-clip),
            (x+a-clip,z+b),(x-a+clip,z+b),(x-a,z+b-clip),(x-a,z-b+clip)]


def edges(points):
    for i,b in enumerate(points):
        yield points[i-1],b


def frame(site,record):
    center = site.local((record["lon"],record["lat"]))
    a = math.radians(record["headingDeg"])
    axis = np.array([math.sin(a),-math.cos(a)])
    side = np.array([-axis[1],axis[0]])
    back = record.get("setbackM")
    if back:
        # Metres away from the pit road, to leave the crews their room.
        route = shp.get_coordinates(site.pit.route)
        toward = route[int(np.argmin(np.sum((route-center)**2,axis=1)))]-center
        center = center-side*back*math.copysign(1.,toward@side)
    return center,axis,side


def plan(site,record,points=None):
    if points is None:
        points = rectangle(0,0,record["widthM"],record["depthM"])
    center,axis,side = frame(site,record)
    return shp.Polygon([center+axis*x+side*z for x,z in points])


def batches():
    return dict(
        mineral=Batch("landmark-masonry",roughness=.85),
        painted=Batch("landmark-enamel",roughness=.54,metalness=.18),
        metal=Batch("landmark-steel",roughness=.43,metalness=.48),
        glass=Batch("landmark-curtain-wall",roughness=.26,metalness=.34),
        panel=Batch("landmark-led",image="landmark-led.png",roughness=.69,metalness=.04)
    )


class Detail:
    def __init__(self,site,record,materials):
        self.site = site
        self.record = record
        self.w,self.d,self.h = record["widthM"],record["depthM"],record["heightM"]
        self.center,self.axis,self.side = frame(site,record)
        self.m = materials
        self.base = 0.
        # Build every span relative to the real road grade. For a building
        # use the median under its supports, avoiding any corner outlier.
        if record.get("crossing"):
            p = site.frames
            k = int(np.argmin(np.sum((p[:,:2]-self.center)**2,axis=1)))
            self.base = float(p[k,2])
        elif record["kind"]=="video":
            self.base = float(site.height(self.center))
        else:
            samples = rectangle(0,0,min(25,self.w*.76),min(17,self.d*.75))+[(0,0)]
            self.base = float(np.median(site.height([self.xy(x,z) for x,z in samples])))
        self.top = record.get("baseM",0.)

    def xy(self,x,z):
        a,b = self.axis
        return float(self.center[0]+x*a-z*b),float(self.center[1]+x*b+z*a)

    def point(self,x,z,h):
        return (*self.xy(x,z),self.base+h)

    def offset(self,wgs):
        p = self.site.local(wgs)-self.center
        return float(p@self.axis), float(p@self.side)

    def grade(self,x,z):
        return float(self.site.height(self.xy(x,z)))-self.base

    def floor(self,x,z,w,d):
        return min(self.grade(a,b) for a,b in rectangle(x,z,w,d)+[(x,z)])-.45

    def beam(self,a,b,width,color=PEARL,material="metal",depth=None,caps=False):
        self.m[material].beam(self.point(*a),self.point(*b),width,color,depth,caps)

    def quad(self,a,b,c,d,color,material="painted",uv=None):
        self.m[material].quad(self.point(*a),self.point(*b),self.point(*c),self.point(*d),color,uv)

    def face(self,a,b,low,high,color,material="painted",uv=None):
        self.quad((*a,low),(*a,high),(*b,high),(*b,low),color,material,uv)

    def sheet(self,outline,h,color,material="painted",down=False):
        # Convex sections only. Flat quads and triangles keep sharp eaves.
        points = [self.point(x,z,h) for x,z in outline]
        tris = [t for i in range(1,len(points)-1) for t in ((0,i,i+1) if down else (0,i+1,i))]
        self.m[material].add(points,tris,color)

    def taper(self,lower,upper,low,high,color,material="painted",caps=False):
        if len(lower)!=len(upper) or high<=low:
            raise ValueError(f"{self.record['name']} invalid section")
        for (a,b),(c,d) in zip(edges(lower),edges(upper)):
            self.quad((*a,low),(*c,high),(*d,high),(*b,low),color,material)
        if caps:
            self.sheet(lower,low,color,material,True)
            self.sheet(upper,high,color,material)

    def block(self,outline,low,high,color,material="painted",caps=True):
        self.taper(outline,outline,low,high,color,material,caps)

    def box(self,x,z,w,d,low,high,color,material="painted",caps=True):
        self.block(rectangle(x,z,w,d),low,high,color,material,caps)

    def post(self,x,z,diameter,low,high,color=PEARL,material="metal",sides=10):
        self.block(ellipse(diameter,diameter,sides,x,z),low,high,color,material)

    def rim(self,points,h,width,color=PEARL,material="metal",depth=None):
        for a,b in edges(points):
            self.beam((*a,h),(*b,h),width,color,material,depth)

    def rail(self,a,b,h,spacing=2.2,rise=1.12,color=PEARL):
        n = max(1,math.ceil(math.dist(a,b)/spacing))
        for i in range(n+1):
            t = i/n
            x,z = ((1-t)*u+t*v for u,v in zip(a,b))
            self.beam((x,z,h),(x,z,h+rise),.067,color)
        for t in (.5,1.):
            self.beam((*a,h+rise*t),(*b,h+rise*t),.063 if t<1 else .084,color)

    def panes(self,a,b,low,high,bay=1.8,color=BLUE,edge=IRON,split=.0):
        self.face(a,b,low,high,color,"glass")
        n = max(1,round(math.dist(a,b)/bay))
        for i in range(n+1):
            t = i/n
            x,z = ((1-t)*u+t*v for u,v in zip(a,b))
            self.beam((x,z,low),(x,z,high),.086,edge)
        if split:
            h = low+(high-low)*split
            self.beam((*a,h),(*b,h),.09,edge)

    def lamp(self,x,z,h,d=.13):
        self.post(x,z,d,h,h+.13,"#ee402c","painted",6)
