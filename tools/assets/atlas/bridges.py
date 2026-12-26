"""SRS §7.2 RF-3D-02/03/04/05, RNF-02/03/05. Race track crossovers.

Only the two surveyed figure eights have a second racing deck. Reuse the
pavement stations in both directions. All tuples below are (east, south,
height), in metres. See BRIDGES.md for the photographic references and
which dimensions are reconstructed rather than measured.
"""
from atlasgeo import LineString, cv, math, np, shp


REFERENCES = {
    106: ["https://www.openstreetmap.org/way/175231434",
          "https://hiro.ldblog.jp/archives/17760061.html",
          "https://www.motorsport.com/f1/news/degner-suzuka-corners-hidden-history/10709382/"],
    116: ["https://www.openstreetmap.org/changeset/217362",
          "https://www.theracetorque.com/2021/05/what-happened-to-the-oran-park-bridge/",
          "https://www.racingcircuits.info/australasia/australia/oran-park.html"],
}


class Crossing:
    def __init__(self, site):
        f = site.frames
        raised = np.flatnonzero(f[:, 8])
        if len(raised) < 3 or not np.all(np.diff(raised) == 1):
            raise ValueError(f"{site.id} expected one uninterrupted bridge")
        self.site = site
        self.suzuka = site.id == 106
        self.a, self.b = int(raised[0]), int(raised[-1])
        self.deck = f[self.a:self.b+1]
        # The lower branch precedes the upper one, unless the venue says that
        # the deck comes first (site.crossing). Intersect
        # whole segments, as the nearest sampled pair can be several m away.
        lo, hi = (self.b+2, len(f)) if site.site.get("crossing")=="first" else (0, self.a-1)
        under = LineString(f[lo:hi, :2])
        over = LineString(self.deck[:, :2])
        point = over.intersection(under)
        if point.is_empty or point.geom_type != "Point":
            raise ValueError(f"{site.id} expected one crossing")
        self.origin = np.array(point.coords[0])
        self.i = lo+int(np.argmin(np.linalg.norm(f[lo:hi, :2]-self.origin, axis=1)))
        self.lower = f[self.i-6:self.i+7]
        self.line = LineString(self.lower[:, :2])
        # Skew the abutments to match the lower corridor. This axis points
        # across the lower track in the direction of travel of the upper one.
        self.axis = f[self.i, 3:5].copy()
        if self.axis @ (self.deck[-1, :2]-self.deck[0, :2]) < 0:
            self.axis *= -1
        self.half = site.width/2
        self.edge = self.half + 1.53
        self.opening = 10.65 if self.suzuka else 9.65
        self.base = float(f[self.i, 2])
        if np.min(self.deck[:, 2])-self.base < 6.4:
            raise ValueError(f"{site.id} check deck elevations")
        if np.min(self.deck[:, 6:8]) < self.half + 1.05:
            raise ValueError(f"{site.id} missing bridge apron")

    def strip(self, t):
        rows = self.deck
        return np.column_stack((rows[:, :2]+t*rows[:, 3:5],
                                rows[:, 2]+rows[:, 5]*np.clip(t, -self.half-.8, self.half+.8)))

    def at(self, u, t, lift=0.):
        """Intersect a bearing line with a polyline parallel to the upper road.

        u is distance along the abutment normal, t is right of the upper
        centreline. Cross slope and vertical profile come from the road.
        """
        p = self.strip(t)
        x = (p[:, :2]-self.origin) @ self.axis
        if not np.all(np.diff(x) > 0) or not x[0]-1.e-7 <= u <= x[-1]+1.e-7:
            raise ValueError(f"{self.site.id} skew abutment outside span {u} {t}")
        i = min(len(x)-2, max(0, np.searchsorted(x, u)-1))
        v = (u-x[i])/(x[i+1]-x[i])
        return p[i] + v*(p[i+1]-p[i]) + (0., 0., lift)

    def cut(self):
        # The TIN may touch the tunnel floor even when centre points and
        # cross-sections are clear. A triangle's height is bounded by the
        # heights at its three vertices. Clip every cell touching the lower
        # driving strip, including between stations. Remove the artificial
        # pits left by sampling both vertical levels into a single raster.
        g = self.site.ground
        tri = g.triangles
        xz = g.xz
        f = self.lower[2:-2]
        radius = self.half + 3.8
        # Include long cells straddling a boundary, even when none of
        # their vertices lies inside the central corridor.
        bounds = self.line.buffer(radius).bounds
        p = xz[tri]
        nearby = tri[np.all(p.max(axis=1)>=bounds[:2],axis=1) & np.all(p.min(axis=1)<=bounds[2:],axis=1)]
        shapes = shp.polygons(xz[nearby])
        ceiling = np.full(len(xz), np.inf)
        for a, b in zip(f, f[1:]):
            lane = LineString((a[:2], b[:2])).buffer(radius, cap_style="flat")
            cells = nearby[shp.intersects(shapes, lane)]
            y = min(r[2]-abs(r[5])*(self.half+.8) for r in (a, b))
            np.minimum.at(ceiling, cells.ravel(), y-.115)
        active = np.isfinite(ceiling)
        if not active.any():
            raise ValueError("No crossing terrain")
        # Keep the new surface below every apron it also touches. Extending
        # the span of the check at both ends protects the transition cells.
        for a, b in zip(self.lower, self.lower[1:]):
            polygon = shp.Polygon([r[:2]+s*r[3:5]*r[j]
                                   for r, s, j in ((a,-1,6), (b,-1,6), (b,1,7), (a,1,7))])
            cells = nearby[shp.intersects(shapes, polygon)]
            y = min(r[2]-abs(r[5])*(self.half+.8) for r in (a,b))
            np.minimum.at(ceiling, cells.ravel(), y-.115)
        g.h[active] = ceiling[active]
        self.cut_count = int(np.count_nonzero(active))


def carve(site):
    if site.id in REFERENCES or site.site.get("crossing"):
        site.crossing = Crossing(site)
        site.crossing.cut()
        if site.id == 106:
            # One mapped catch fence follows the back straight above
            # Degner. It has no Z coordinates. Replace just this span with
            # the fence attached to the deck, preserving the approaches.
            span = site.crossing
            zone = LineString(span.deck[:, :2]).buffer(span.edge+4,cap_style="flat")
            result = []
            for item in site.context["features"]:
                if item["kind"] == "barrier" and item.get("sub") == "fence" and len(item["points"])>1:
                    line = LineString(item["points"])
                    if line.crosses(span.line) and line.intersects(zone):
                        for part in shp.get_parts(line.difference(zone)):
                            if part.length > 0:
                                result.append(dict(item,points=np.asarray(part.coords).tolist()))
                        continue
                result.append(item)
            site.context["features"] = result


def rib(span, metal, t, depth, width):
    """I-section spanning between bearing pads, with top and bottom flanges."""
    lower = -.49-depth
    colors = ("#626e74", "#40474b") if span.suzuka else ("#974c3a", "#673c2e")
    us = (span.strip(t)[:, :2]-span.origin) @ span.axis
    bound = span.opening + .47
    knots = [-bound, *us[np.abs(us) < bound-.04], bound]
    for u, v in zip(knots, knots[1:]):
        for h, w, d, tone in ((-.48,width,.075,0),(lower,width,.09,0),
                              ((lower-.48)/2,.095,depth,1)):
            metal.beam(span.at(u,t,h), span.at(v,t,h), w, colors[tone], d, True)


def abutment(span, stone, metal, direction):
    """Skew concrete headwall, bearing ledge, plinth and splayed wing walls."""
    face = direction*span.opening
    bottom = span.base-1.6
    half = span.edge
    paint = ("#948f82","#a4a497","#a7a597") if span.suzuka else ("#b49d7d","#c0a885","#ada189")
    grid = np.linspace(-half, half, 10)
    def wall(t, h=None, offset=0):
        p = span.at(face+direction*offset,t)
        p[2] = bottom if h is None else p[2]+h
        return p
    for i, (t, r) in enumerate(zip(grid, grid[1:])):
        stone.quad(wall(t),wall(t,-1.62),wall(r,-1.62),wall(r),paint[i%3])
        stone.quad(wall(t,-1.62),wall(t,-1.62,.8),wall(r,-1.62,.8),wall(r,-1.62),"#888780")
        stone.quad(wall(t,-1.62,.8),wall(t,-.42,.8),wall(r,-.42,.8),wall(r,-1.62,.8),"#7e7b73")
        metal.beam(wall(t,-1.63,-.04),wall(r,-1.63,-.04),.084,"#595b58",.12)
        metal.beam(wall(t,-1.52,.25),wall(r,-1.52,.25),.38,"#434849",.24,True)
        stone.quad(wall(t,-1.76,-.022),wall(t,-1.70,-.022),wall(r,-1.70,-.022),
                   wall(r,-1.76,-.022),"#78756b")
    for side in (-1, 1):
        t = half*side
        p = wall(t,-.08)
        foot = wall(t)
        # Recede into the approach bank outside the skew opening, flaring
        # the retaining wall outward at both portals.
        nx, nz = span.axis
        end = p[:2] + direction*span.axis*5.7 + side*np.array([-nz,nx])*4.8
        y = max(span.base+.85, min(p[2]-.4, float(span.site.height(end))+.65))
        outer = (*end,y)
        stone.quad(foot, p, outer, (*end,bottom), "#aaa99d" if span.suzuka else "#ede8d9")
        stone.beam(p,outer,.24,"#b5b5a8",.20,True)
        stone.quad(foot, p, wall(t,-.08,.82),wall(t,offset=.82),"#979485")
        stone.beam(foot,p,.33,"#dedccd",.44,True)


def structure(span, stone, metal):
    a = span.edge
    left, right = span.strip(-a), span.strip(a)
    for i in range(len(left)-1):
        p, q, r, s = left[i], right[i], right[i+1], left[i+1]
        drop = (0.,0.,.49)
        stone.quad(p-drop,s-drop,r-drop,q-drop,"#716f69")
        for u,v in ((p,s),(r,q)):
            stone.quad(u-drop,u,v,v-drop,"#a4a39c")
    # End the structural slab into the bank where the skirt changes from
    # a shallow bridge fascia to the ground-level shoulder.
    for i in (0,-1):
        l,r = left[i],right[i]
        stone.quad(l,r,r-(0,0,4.7),l-(0,0,4.7),"#908e82")
    for direction in (-1,1):
        abutment(span,stone,metal,direction)
    for t in np.linspace(-a+.52,a-.52,8 if span.suzuka else 7):
        rib(span,metal,t,.87,.49)
    # Transverse diaphragms under the driving deck. Exposed reddish
    # open-web transverse bracing is characteristic of the Oran crossing.
    for u in (-8.,0.,8.):
        if span.suzuka:
            metal.beam(span.at(u,-a,-.96),span.at(u,a,-.96),.17,"#57646c",.7,True)
        else:
            for depth in (-.58,-1.31):
                metal.beam(span.at(u,-a,depth),span.at(u,a,depth),.155,"#85402e",.13,True)
            stops = np.linspace(-a,a,23)
            for i,(l,r) in enumerate(zip(stops,stops[1:])):
                h,k=(-.58,-1.31) if i%2 else (-1.31,-.58)
                metal.beam(span.at(u,l,h),span.at(u,r,k),.085,"#a75d41")


def fascia(site, span, sign, stone):
    """Own venue graphics, with no extracted photos, sponsor marks or logos."""
    photo = np.empty((192,2048,3),"u1")
    ink, linen = (61,39,22), (226,236,237)
    light, dark = (linen,ink) if span.suzuka else (ink,linen)
    photo[:] = dark
    photo[:7] = photo[-7:] = light
    title = {93: "M O N Z A", 106: "S U Z U K A"}.get(site.id, "O R A N   P A R K")
    font = cv.FONT_HERSHEY_DUPLEX
    (width,height),_ = cv.getTextSize(title,font,4.55,9)
    cv.putText(photo,title,((2048-width)//2,94+height//2),font,4.55,light,9,cv.LINE_AA)
    for x in (185,1863):
        if span.suzuka:
            cv.circle(photo,(x,96),70,linen,-1,cv.LINE_AA)
            cv.circle(photo,(x,96),46,(64,44,189),-1,cv.LINE_AA)
        else:
            for k in range(3):
                for j in range(5):
                    if (k+j)%2:
                        a,b=x-80+30*j-7*k,51+30*k
                        cv.fillConvexPoly(photo,np.int32([[a,b],[a+30,b],[a+23,b+30],[a-7,b+30]]),
                                          ink if j<4 else (41,42,183),cv.LINE_AA)
    if not cv.imwrite(str(site.path/"crossover.png"),photo):
        raise IOError("Cannot write bridge panels")
    for direction in (-1,1):
        t = direction*(span.edge+.045)
        bound = span.opening+.74
        us = (span.strip(t)[:,:2]-span.origin) @ span.axis
        knots = [-bound, *us[np.abs(us)<bound-.05], bound]
        for u,v in zip(knots,knots[1:]):
            a,b = span.at(u,t),span.at(v,t)
            x,y = .5+direction*u/(2*bound),.5+direction*v/(2*bound)
            sign.quad(a-(0,0,1.35),a+(0,0,.74),b+(0,0,.74),b-(0,0,1.35),
                      "#ffffff",[(x,1),(x,0),(y,0),(y,1)])
            stone.beam(a+(0,0,.76),b+(0,0,.76),.12,"#c0c1ba",.071,True)
            stone.beam(a-(0,0,1.36),b-(0,0,1.36),.12,"#50595b",.071,True)
        strip = span.strip(direction*span.edge)
        ends = (strip[:,:2]-span.origin) @ span.axis
        for s in (-1,1):
            o = s*span.opening
            tail = [o]+sorted((x for x in ends if s*x>span.opening+.02),key=abs)
            for u,v in zip(tail,tail[1:]):
                a,b = span.at(u,direction*span.edge),span.at(v,direction*span.edge)
                stone.quad(a-(0,0,.46),b-(0,0,.46),(*b[:2],span.base-1.6),
                           (*a[:2],span.base-1.6),"#a7a89d")


def oran_arch(span, metal, paint, ties):
    """Two offset, open steel ribs carrying the historical white arches."""
    ends = {}
    for side in (-1,1):
        t = side*(span.edge+.27)
        # Keep the arches outside the barrier, including the tightening
        # radius of the upper road on exit.
        n = 36
        def arch(i, dy=0, inset=0):
            x = 2*i/n-1
            u = 12.22*x
            p = span.at(u,t-side*inset)
            # Width of the white cladding increases toward the feet.
            p[2] += .39 + 9.18*(1-x*x) - dy*(3.25+.47*x*x)
            return p
        for i in range(n):
            def band(l,r,color,inset):
                paint.quad(arch(i,l,inset),arch(i,r,inset),arch(i+1,r,inset),arch(i+1,l,inset),color)
            band(0,1,"#e8e5da" if i%2 else "#eeece2",0)
            band(0,1,"#878377",.24)
            for k in (0,1):
                paint.quad(arch(i,k),arch(i+1,k),arch(i+1,k,.24),arch(i,k,.24),"#b9b8b0")
                metal.beam(arch(i,k,.27),arch(i+1,k,.27),.15,"#5a5146")
            band(.035,.075,"#a6a8a4",-.018)
            band(.91,.97,"#272932",-.019)
            if 5<=i<9 or 27<=i<31:
                band(.12,.85,"#b83229" if i%2 else "#34353a",-.021)
            if i%3==0:
                metal.beam(arch(i,.04,.32),arch(i,.96,.32),.072,"#504943")
        for i in (0,n):
            paint.quad(arch(i),arch(i,1),arch(i,1,.24),arch(i,0,.24),"#bdb9ac")
        ends[side] = [arch(i,.87,.32) for i in range(9,28,3)]
    # Open lattice on the inside, tied well above the upper running line.
    l, r = ends[-1], ends[1]
    for i,(a,b) in enumerate(zip(l,r)):
        ties.beam(a,b,.133,"#473d36",.15)
        if i:
            ties.beam(l[i-1],b,.057,"#604232")
            ties.beam(r[i-1],a,.057,"#604232")


def protection(span, stone, metal, fence):
    f = span.site.frames
    for side in (-1,1):
        for upper in (True,False):
            rows = f[span.a-2:span.b+3] if upper else span.lower
            d = side*(span.half+(1.01 if upper else 3.38 if span.suzuka else 2.45))
            def at(i,y=0,offset=0):
                r = rows[i]
                pos = r[:2]+(d+side*offset)*r[3:5]
                return (*pos, r[2]+r[5]*np.clip(d,-span.half-.8,span.half+.8)+y)
            for i in range(len(rows)-1):
                j=i+1
                if upper:
                    stone.quad(at(i,.02,-.08),at(i,.02,.52),at(j,.02,.52),at(j,.02,-.08),"#b6b5ac")
                if not upper and not span.suzuka:
                    for low,high,c in ((-.23,.56,"#326553"),(.56,.8,"#3d715e"),(.8,.88,"#96a396")):
                        stone.quad(at(i,low),at(i,high),at(j,high),at(j,low),c)
                    stone.beam(at(i,.86,.14),at(j,.86,.14),.28,"#97a49c",.065,True)
                    continue
                for level in (.15,.38,.61):
                    hue = ("#d5d9d4","#f6f6f2","#a4aaa8") if span.suzuka else ("#91928c","#b4b1a2","#666963")
                    for y,(a,b) in enumerate(((0,-.078),(-.078,-.059),(-.059,0))):
                        low,high=level+y*.077,level+(y+1)*.077
                        metal.quad(at(i,low,a),at(i,high,b),at(j,high,b),at(j,low,a),hue[y])
                for k in (i, i+.5):
                    a,b = np.array(at(i,.03,.105)), np.array(at(j,.03,.105))
                    p = a+(b-a)*(k-i)
                    h = 3.48 if upper and span.suzuka else .88
                    metal.beam(p,p+(0,0,h),.126,"#394a42" if h>1 else "#727874",.14,True)
                if upper and span.suzuka:
                    st = rows[i,9]/.6,rows[j,9]/.6
                    fence.quad(at(i,.85,.11),at(i,3.52,.11),at(j,3.52,.11),at(j,.85,.11),
                               "#bcc7bf",[(st[0],4.45),(st[0],0),(st[1],0),(st[1],4.45)])
                    metal.beam(at(i,3.51,.1),at(j,3.51,.1),.061,"#3b4e43")
            if upper or span.suzuka:
                h = 3.5 if upper and span.suzuka else .9
                metal.beam(at(-1,.03,.105),at(-1,h,.105),.126,"#57635b",.14,True)


def tyre_packs(span, paint):
    """Short runs of stacked green tyres in front of Oran's lower wall."""
    circle = np.linspace(0,math.tau,13)
    ring = np.column_stack([np.cos(circle),np.sin(circle)])
    f = span.site.frames
    for direction in (-1,1):
        for side in (-1,1):
            # Keep each row outside the line of the kerb, including between
            # consecutive stations in the turn after the underpass.
            j = span.i+direction*2
            def spot(row):
                return row[:2]+(span.half+2.10)*side*row[3:5]
            a,b = spot(f[j]),spot(f[j+direction])
            step = (b-a)*.64/np.linalg.norm(b-a)
            for i in range(4):
                p = a+i*step
                h = f[j,2]+(f[j+direction,2]-f[j,2])*i*.64/np.linalg.norm(b-a)
                for k in range(3):
                    slab = h+k*.258
                    tint = ("#2b5b4b","#34705a","#2c6658")[(i+k)%3]
                    def rim(radius,dy):
                        return np.column_stack((p+ring*radius,np.full(len(ring),slab+dy)))
                    loops = [rim(.292,.005),rim(.318,.038),rim(.318,.212),rim(.283,.255)]
                    colors = ["#29483b",tint,"#55816f"]
                    if k==2:
                        loops.extend((rim(.175,.255),rim(.162,.168)))
                        colors.extend((tint,"#192422"))
                    for c,(bottom,top) in zip(colors,zip(loops,loops[1:])):
                        for m in range(12):
                            paint.quad(bottom[m],top[m],top[m+1],bottom[m+1],c)


def banks(span, turf):
    """Tie both sides of each embankment into the actual cut surface."""
    for side in (-1,1):
        across = side*np.array([-span.axis[1],span.axis[0]])
        s = span.strip(side*span.edge)
        for end in (-1,1):
            u = (s[:, :2]-span.origin) @ span.axis
            knots = [span.opening] + sorted(x for x in end*u if x>span.opening+.2)
            crown = span.at(end*span.opening, side*span.edge)
            outer = crown[:2] + end*span.axis*5.7 + across*4.8
            y = max(span.base+.85,min(crown[2]-.4,float(span.site.height(outer))+.65))
            border = np.array([*outer,y-.09])
            # Attach the first profile to the wing wall. Intermediate
            # profiles taper from the concrete cap to the hillside.
            prev = None
            for k, distance in enumerate(knots):
                a = span.at(end*distance,side*span.edge)
                foot = a[:2]+across*6.35+end*span.axis*5.8
                b = np.array([*foot,float(span.site.height(foot))-.19]) if k else border
                a[2] -= .055
                profile = [a,.58*a+.42*b+(0,0,.19 if k else 0),b]
                if prev:
                    for m in range(2):
                        pt=[prev[m],prev[m+1],profile[m+1],profile[m]]
                        # Grass is tiled in the plane of the bank to keep
                        # blades visible even where the slope steepens.
                        uv=[(p[:2] @ span.axis/4, (p[:2] @ across-.58*p[2])/4) for p in pt]
                        turf.quad(*pt,"#ffffff",uv)
                prev = profile


def finishes(site, stone):
    """Metric UVs on cast concrete and a small seed-stable turf tile."""
    rng = np.random.default_rng(216+site.id)
    def write(path, pixels):
        if not cv.imwrite(str(site.path / path), np.clip(pixels,0,255).astype("u1")):
            raise IOError("Cannot write "+path)
    def rough(cols, rows):
        # Wrap coarse noise before interpolation for continuity over 4 m.
        grid = rng.standard_normal((rows,cols),dtype="f4")
        xx,yy = np.meshgrid(np.arange(512,dtype="f4")*cols/512,np.arange(512,dtype="f4")*rows/512)
        return cv.remap(grid,xx,yy,cv.INTER_CUBIC,borderMode=cv.BORDER_WRAP)
    noise = rough(512,512)
    y,x = np.mgrid[:512,:512]
    joints = 46*((x%256<2)|(y%128<2)) - 10*((x%256==2)|(y%128==2))
    bolts = ((x%128-64)**2+(y%64-32)**2)
    mineral = 226+noise*7 + rough(15,13)*6 + rough(4,4)*10 + rough(161,5)*4
    mineral -= joints + 57*(bolts<=5)-16*((bolts>5)&(bolts<=8))
    # Window-wide vertical streaks on abutments and the retaining wall.
    mineral -= 13*np.maximum(rough(39,3)-.47,0)
    write("crossover-stone.png",np.stack([mineral*.96,mineral*.99,mineral],axis=2))
    seed = (43,83,60) if site.id==106 else (61,104,89)
    grass = 10*rough(9,8)+9*rough(26,37)+8*rough(102,131)+13*noise
    grass += np.where(noise>1.3,18,0)
    write("crossover-turf.png",np.array(seed)+grass[:,:,None])
    # Each quad has its own vertices, including the beam caps.
    for q in np.asarray(stone.verts).reshape(-1,4,3):
        normal = np.cross(q[1]-q[0],q[2]-q[0])
        axes = [(1,2),(0,2),(0,1)][np.argmax(np.abs(normal))]
        stone.uv.extend(q[:,axes]/[4.,-4.])


def build(site,layer,stats):
    if site.id not in REFERENCES and not site.site.get("crossing"):
        return []
    from blender_mesh import Batch
    span = site.crossing
    stone = Batch("crossover",roughness=.84,image="crossover-stone.png",repeat=True)
    grass = Batch("crossover-bank",roughness=.98,image="crossover-turf.png",repeat=True,shadow=False)
    paint = Batch("crossover-trim",roughness=.68)
    metal = Batch("crossover-steel",roughness=.57,metalness=.46)
    sign = Batch("crossover-panel",roughness=.71,image="crossover.png")
    wire = Batch("crossover-net",roughness=.72,image="wire.png",repeat=True,shadow=False)
    structure(span,stone,metal)
    fascia(site,span,sign,stone)
    ties = Batch("crossover-ties",roughness=.57,metalness=.46)
    if site.id == 116:
        oran_arch(span,metal,paint,ties)
        tyre_packs(span,paint)
    protection(span,paint,metal,wire)
    banks(span,grass)
    finishes(site,stone)
    batches = (stone,metal,paint,sign,wire,ties,grass)
    meshes = [b.finish(site,layer) for b in batches if b.verts]
    stats["crossover"] = dict(upperStations=[span.a,span.b], lowerStation=span.i,
        centreXZ=np.round(span.origin,4).tolist(), correctedTerrainVertices=span.cut_count,
        openingNormalM=2*span.opening, estimated=True, references=REFERENCES.get(site.id, []),
        triangles=sum(mesh["triangles"] for mesh in meshes))
    return meshes
