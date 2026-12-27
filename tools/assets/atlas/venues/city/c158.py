"""RF-3D-02/03 RNF-02/03/07 SRS §6 §7.2. Circuit de Monaco, race week 2025.

Pit building, port, tunnel cover, Casino square and the fronts of the course.
Footprints and stations come from fieldwork/158/sheet.json. Proportions,
storeys, openings and colours were read from the CC0 photographs of 23 May
2022 on Wikimedia Commons (Category:Circuit de Monaco), "Hamilton FP2 Monaco
GP" (2025, CC BY 4.0), the 2019 "Start-Ziel Monaco" set (CC BY-SA) and the IGN
orthophotos of 2014 and 2023. Photographs were only looked at. Interiors,
rear walls, berth numbers and the bay counts of far fronts are estimates.
No sponsor, hotel or team marks: lettering is place names and OverCut.
"""
from atlasgeo import np, shp, math, polygons
from venues.city import City, tone, footbridge

OWN = {"pit_building", "building", "landmark", "statue", "wall", "pontoon", "tunnel",
       "Viaduct behind the chapel"}
# Overture footprints that this module draws itself, by point inside them.
REPLACED = ((177, -355), (221, -278), (88, -243), (120, -230), (134, -206), (330, -310), (345, -372), (300, -175),
            (322, -201), (170, -84), (-297, 265), (-372, 207), (-400, -88), (-315, -57), (-326, -62), (-212, 464),
            (-262, -76), (105, 25), (330, -5), (-110, -115), (107, -90))
CREAMS = ("#e4d6b8", "#dfc99c", "#e9dfca", "#d8b98c", "#e6cdb4", "#dbc3a4", "#ece6d8")
WATER = -4.


def prepare(site):
    """Drop replaced footprints and give the rest Riviera plaster."""
    keep = []
    for f in site.context["features"]:
        if f["kind"] == "building" and f.get("source") != "fieldwork" and len(f["points"]) > 2:
            p = shp.make_valid(shp.Polygon(f["points"]))
            if any(p.contains(shp.Point(q)) for q in REPLACED):
                continue
            c = p.centroid
            seed = int(abs(c.x*3.1+c.y*7.7))
            if site.track.distance(p) < 420:
                f = dict(f, sub="residential apartments", colour=f.get("colour") or CREAMS[seed % 7])
                high = float(f.get("height") or 0)
                if p.area < 700 and high < 26:
                    f["roof_colour"] = ("#b06a4a", "#bd7a55", "#a86246")[seed % 3]
                    f["roof"] = f.get("roof") or "hipped"
                elif high:
                    f["roof_colour"] = ("#cfc8ba", "#c4bbaa", "#b9b2a6")[seed % 3]
                if 26 < high < 42:
                    f["levels"] = 8
        keep.append(f)
    site.context["features"] = keep


def unit(v):
    v = np.asarray(v, float)
    return v/max(1e-9, np.hypot(*v))


class Port(City):
    # -- frames ------------------------------------------------------------
    def at(self, s, d=0.):
        f = self.site.ribbons
        v = [np.interp(s % f[-1, 9], f[:, 9], f[:, c]) for c in range(5)]
        return np.array([v[0]+v[3]*d, v[1]+v[4]*d])

    def level(self, s):
        f = self.site.ribbons
        return float(np.interp(s % f[-1, 9], f[:, 9], f[:, 2]))

    def wall_d(self, side, kind=None):
        """Offset of the measured barrier or facade along the lap."""
        rows = [p for w in self.survey.data["walls"] if w["side"] == side and w.get("sd") and (w["kind"] == "building") == bool(kind) for p in w["sd"]]
        rows = np.array(sorted(rows))
        return lambda s: float(np.interp(s, rows[:, 0], rows[:, 1]))

    def edges(self, poly):
        for p in polygons(poly):
            for ring in (p.exterior, *p.interiors):
                q = np.asarray(ring.coords)[:, :2]
                for a, b in zip(q[:-1], q[1:]):
                    size = math.dist(a, b)
                    if size > .05:
                        t = (b-a)/size
                        yield a, b, t, np.array([t[1], -t[0]]), size

    def seen(self, a, b, reach=135.):
        """True where a car on the course can look at this wall."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        t = unit(b-a)
        n = np.array([t[1], -t[0]])
        v = self.site.frames[::4, :2]-(a+b)/2
        d = np.hypot(*v.T)
        return bool(((d < reach) & (v@n > .12*d)).any())

    def foot(self, a, b=None):
        q = [a] if b is None else [a, (np.asarray(a)+b)/2, b]
        return min(self.ground(p) for p in q)-.4

    # -- walls -------------------------------------------------------------
    def skin(self, a, b, lo, hi, floors, wall, glass, bay=3.6, w=.42, h=.62, sill=.2, deep=.24, trim=None,
             hood=False, mat="stone", blind=None, margin=.0, near=None):
        """Wall with real window recesses where the course can see it."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        size = math.dist(a, b)
        t = unit(b-a)
        n = np.array([t[1], -t[0]])
        P = lambda s, d, y: (*(a+t*s+n*d), y)
        q, fh = self.m[mat], (hi-lo)/floors
        if near is None:
            near = self.seen(a, b)
        if size < 1.5:
            q.face(a, b, lo, hi, wall)
            return
        if not near:
            q.face(a, b, lo, hi, wall)
            k = max(1, round(size/(bay*2)))
            for i in range(k):
                s0, s1 = size*(i+.2)/k, size*(i+.8)/k
                for j in range(floors):
                    y = lo+fh*(j+sill)
                    self.m["glass"].face(a+t*s0+n*.05, a+t*s1+n*.05, y, y+fh*h, glass)
            return
        k = max(1, round((size-2*margin)/bay))
        cell = (size-2*margin)/k
        half = cell*w/2
        mids = margin+cell*(np.arange(k)+.5)
        low = lo
        for j in range(floors):
            y0 = lo+fh*(j+sill)
            y1 = y0+fh*h
            q.face(a, b, low, y0, wall)
            low = y1
            u = 0.
            for i, m in enumerate(mids):
                q.quad(P(u, 0, y0), P(u, 0, y1), P(m-half, 0, y1), P(m-half, 0, y0), wall)
                u = m+half
                s0, s1 = m-half, m+half
                self.m["glass"].quad(P(s0, -deep, y0), P(s0, -deep, y1), P(s1, -deep, y1), P(s1, -deep, y0), glass)
                c = trim or wall
                q.quad(P(s0, 0, y0), P(s0, 0, y1), P(s0, -deep, y1), P(s0, -deep, y0), c)
                q.quad(P(s1, -deep, y0), P(s1, -deep, y1), P(s1, 0, y1), P(s1, 0, y0), c)
                q.quad(P(s0, -deep, y0), P(s1, -deep, y0), P(s1, .06, y0), P(s0, .06, y0), c)
                q.quad(P(s0, 0, y1), P(s1, 0, y1), P(s1, -deep, y1), P(s0, -deep, y1), c)
                self.m["painted"].quad(P(m-.05, .03-deep, y0), P(m-.05, .03-deep, y1), P(m+.05, .03-deep, y1), P(m+.05, .03-deep, y0), c)
                if hood:
                    self.beam(P(s0-.15, .1, y1+.12), P(s1+.15, .1, y1+.12), .24, c, mat, .2)
                if blind and (i*7+j*5+int(size)) % 3 == 0:
                    drop = .35+.2*((i+j) % 3)
                    self.m["painted"].quad(P(s0, .02, y1), P(s1, .02, y1), P(s1, .75, y1-drop), P(s0, .75, y1-drop), blind)
            q.quad(P(u, 0, y0), P(u, 0, y1), P(size, 0, y1), P(size, 0, y0), wall)
        q.face(a, b, low, hi, wall)

    def arcade(self, a, b, lo, hi, bay, wide, crown, wall, glass, trim=None, deep=.45, seg=6, flat=1., mat="stone", base=0., near=None):
        """Row of arched openings. `flat` scales the rise of the arch."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        size, t = math.dist(a, b), unit(b-a)
        n = np.array([t[1], -t[0]])
        P = lambda s, d, y: (*(a+t*s+n*d), y)
        q = self.m[mat]
        if near is None:
            near = self.seen(a, b)
        k = max(1, round(size/bay))
        cell = size/k
        wide = min(wide, cell-.5)
        if not near:
            q.face(a, b, lo, hi, wall)
            for i in range(k):
                m = cell*(i+.5)
                self.m["glass"].face(a+t*(m-wide/2)+n*.05, a+t*(m+wide/2)+n*.05, lo+base, crown-.3, glass)
            return
        rise = wide/2*flat
        ang = np.linspace(math.pi, 0, seg+1)
        xs, ys = wide/2*np.cos(ang), crown-rise+rise*np.sin(ang)
        u, y0 = 0., lo+base
        if base:
            q.face(a, b, lo, y0, wall)
        for i in range(k):
            m = cell*(i+.5)
            q.quad(P(u, 0, y0), P(u, 0, hi), P(m-wide/2, 0, hi), P(m-wide/2, 0, y0), wall)
            u = m+wide/2
            c = trim or wall
            pts = [(m-wide/2, y0), *zip(m+xs, ys), (m+wide/2, y0)]
            for j in range(seg):
                (s0, h0), (s1, h1) = pts[j+1], pts[j+2]
                q.quad(P(s0, 0, h0), P(s0, 0, hi), P(s1, 0, hi), P(s1, 0, h1), wall)
                self.m["glass"].quad(P(s0, -deep, y0), P(s0, -deep, h0), P(s1, -deep, h1), P(s1, -deep, y0), glass)
                if trim:
                    o = 1+.34/(wide/2)
                    q.quad(P(s0, .05, h0), P(m+(s0-m)*o, .05, h0+(h0-crown+rise)*(o-1)), P(m+(s1-m)*o, .05, h1+(h1-crown+rise)*(o-1)), P(s1, .05, h1), trim)
            for (s0, h0), (s1, h1) in zip(pts[:-1], pts[1:]):
                q.quad(P(s0, -deep, h0), P(s0, .05, h0), P(s1, .05, h1), P(s1, -deep, h1), c)
            for s in (m-wide/6, m+wide/6):
                self.m["painted"].quad(P(s-.05, .04-deep, y0), P(s-.05, .04-deep, crown-rise*.15), P(s+.05, .04-deep, crown-rise*.15), P(s+.05, .04-deep, y0), c)
        q.quad(P(u, 0, y0), P(u, 0, hi), P(size, 0, hi), P(size, 0, y0), wall)

    def grow(self, poly, d):
        return max(polygons(poly.buffer(d, join_style="mitre", mitre_limit=2.)), key=lambda p: p.area, default=poly)

    def cornice(self, poly, h, out=.6, thick=.5, tint="#e6dcc6", mat="stone"):
        """Projecting course around a block, with its soffit."""
        for p in polygons(poly):
            o = self.grow(p, out)
            self.extrude(o, h, h+thick, tint, mat)
            for part in polygons(o.difference(p.buffer(-.3))):
                self.m[mat].roof(part, h+thick, tint)
                self.under(part, h, tint, mat)

    def balus(self, a, b, h, tint, rise=1., mat="stone", step=.42):
        a, b = np.asarray(a, float), np.asarray(b, float)
        size, t = math.dist(a, b), unit(b-a)
        self.beam((*a, h+rise-.09), (*b, h+rise-.09), .34, tint, mat, .18)
        self.beam((*a, h+.09), (*b, h+.09), .3, tint, mat, .18)
        k = max(1, round(size/3.2))
        for i in range(k+1):
            self.beam((*(a+t*size*i/k), h), (*(a+t*size*i/k), h+rise+.03), .38, tint, mat)
        if self.seen(a, b, 70):
            for s in np.arange(step, size-step/2, step):
                self.m[mat].face(a+t*(s-.09), a+t*(s+.09), h+.16, h+rise-.16, tint)

    def iron(self, a, b, h, out, tint="#23282a", slab="#e6dfd0", rise=1., bars=True):
        """Small balcony: consoles, slab and wrought iron."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        t = unit(b-a)
        n = np.array([t[1], -t[0]])
        self.box((a+b)/2+n*out/2, t, math.dist(a, b), out, h-.22, h, slab, "stone")
        c = [a+n*.02, a+n*(out-.05), b+n*(out-.05), b+n*.02]
        for p, q in zip(c[:-1], c[1:]):
            for y in (h+.12, h+rise):
                self.beam((*p, y), (*q, y), .06, tint)
            if bars:
                k = max(1, round(math.dist(p, q)/.26))
                for i in range(k+1):
                    s = p+(q-p)*i/k
                    v = unit(q-p)*.03
                    self.m["metal"].face(s-v, s+v, h+.1, h+rise, tint)

    def lathe(self, c, profile, tint, sides=12, mat="stone", turn=0., arc=None):
        """Surface of revolution from (radius, height[, tint]) rows."""
        c = np.asarray(c, float)
        a = turn+(np.linspace(*arc, sides+1) if arc else np.arange(sides+1)*2*math.pi/sides)
        ring = np.column_stack((np.cos(a), np.sin(a)))
        for lo, hi in zip(profile[:-1], profile[1:]):
            tt = hi[2] if len(hi) > 2 else tint
            for i in range(sides):
                p = [(*(c+ring[j]*r), y) for r, y, j in ((lo[0], lo[1], i), (hi[0], hi[1], i), (hi[0], hi[1], i+1), (lo[0], lo[1], i+1))]
                if hi[0] < .02:
                    self.m[mat].add((p[0], p[1], p[3]), (0, 1, 2), tt)
                elif lo[0] < .02:
                    self.m[mat].add((p[0], p[1], p[2]), (0, 1, 2), tt)
                else:
                    self.m[mat].quad(*p, tt)

    def dome(self, c, r, h, tall, tint, rib=None, sides=12, mat="painted", spike=1.6):
        rows = [(r*math.cos(x), h+tall*math.sin(x)) for x in np.linspace(0, math.pi/2*.93, 5)]
        self.lathe(c, rows+[(0, h+tall)], tint, sides, mat)
        if spike:
            self.post(c, .1, h+tall-.1, h+tall+spike, rib or tint, "metal", 5, .02)

    def slope(self, poly, lo, hi, inset, tint, top=None, mat="painted"):
        """Mansard or hip: every eave moves inwards by `inset`."""
        for p in polygons(poly):
            p = shp.orient_polygons(p.simplify(.6))
            q = np.asarray(p.exterior.coords)[:-1, :2]
            e = np.roll(q, -1, 0)-q
            t = e/np.maximum(1e-9, np.hypot(*e.T))[:, None]
            n = np.column_stack((t[:, 1], -t[:, 0]))
            m = n+np.roll(n, 1, 0)
            m /= np.maximum(.8, (m*m).sum(1)/2)[:, None]
            r = q-m*inset
            inner = shp.Polygon(r)
            if not inner.is_valid or inner.area < .5 or inner.area > p.area:
                self.extrude(self.grow(p, -.4), lo, lo+(hi-lo)*.6, tint, mat, top or tint)
                continue
            for i in range(len(q)):
                j = (i+1) % len(q)
                self.m[mat].quad((*q[i], lo), (*r[i], hi), (*r[j], hi), (*q[j], lo), tint)
            self.m[mat].roof(inner, hi, top or tint)

    def hip(self, c, u, long, deep, lo, hi, tint, ridge=None, over=.5, mat="painted"):
        """Hipped roof on a box, ridge along u."""
        c, u = np.asarray(c, float), unit(u)
        v = np.array([-u[1], u[0]])
        long, deep = long+2*over, deep+2*over
        r = (long-deep)/2*.98 if ridge is None else ridge/2
        A = [c+u*long/2*i+v*deep/2*j for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        r0, r1 = (*(c-u*r), hi), (*(c+u*r), hi)
        q = self.m[mat]
        q.quad((*A[0], lo), r0, r1, (*A[1], lo), tint)
        q.quad((*A[2], lo), r1, r0, (*A[3], lo), tint)
        q.add(((*A[1], lo), r1, (*A[2], lo)), (0, 1, 2), tint)
        q.add(((*A[3], lo), r0, (*A[0], lo)), (0, 1, 2), tint)
        self.under(shp.Polygon(A), lo, "#cfc4ae", "stone")

    def dormers(self, poly, lo, high, step, tint, trim="#e9e2d2", wide=1.3, back=1.6, reach=135.):
        for a, b, t, n, size in self.edges(poly):
            if size < step or not self.seen(a, b, reach):
                continue
            k = int(size/step)
            for i in range(k):
                p = a+t*size*(i+.5)/k-n*(back/2+.15)
                self.box(p, t, wide, back, lo, lo+high, trim, "stone", tint)
                f = p+n*(back/2+.04)
                self.m["glass"].face(f-t*wide*.32, f+t*wide*.32, lo+.3, lo+high-.35, "#39444b")

    def terraces(self, poly, lo, floors, fh, out, wall, rail, glass, slab=None, bay=4., posts=None, kind="solid", first=0., top="#cfc8b8", rise=1.0):
        """Tower of continuous balconies around a recessed glazed core."""
        slab = slab or wall
        hi = lo+first+floors*fh
        outer = max(polygons(poly.simplify(.25)), key=lambda p: p.area)
        core = self.grow(outer, -out)
        edges = list(self.edges(core))
        low = min(self.foot(a, b) for a, b, *_ in self.edges(outer))
        for a, b, t, n, size in edges:
            near = self.seen(a, b)
            self.m["glass"].face(a-n*.12, b-n*.12, lo, hi, glass)
            k = max(1, round(size/(bay if near else bay*2)))
            for i in range(k+1):
                p, h = a+t*size*i/k, .35 if 0 < i < k else .2
                self.m["stone"].face(p-t*h, p+t*h, lo, hi, wall)
        for j in range(floors+1):
            y = lo+first+j*fh
            ring = polygons(outer) if j < floors else polygons(self.grow(outer, .15))
            for p in ring:
                self.extrude(p, y-.28, y+(rise if kind == "solid" and j < floors else .12), rail if kind == "solid" else slab, "stone")
                self.under(p, y-.28, slab, "stone")
                self.m["stone"].roof(p, y, slab if j < floors else top)
                if kind != "solid" and j < floors:
                    for a, b, t, n, size in self.edges(self.grow(p, -.12)):
                        self.m["glass" if kind == "glass" else "metal"].face(a, b, y+.12, y+rise-.06, rail)
                        self.beam((*a, y+rise), (*b, y+rise), .08, "#d8dad6", "metal")
        if posts:
            for a, b, t, n, size in self.edges(self.grow(outer, -.35)):
                if self.seen(a, b):
                    for i in range(max(1, round(size/posts))):
                        self.beam((*(a+t*size*i/max(1, round(size/posts))), lo+first), (*(a+t*size*i/max(1, round(size/posts))), hi), .42, wall, "stone")
        return hi, low

    # -- planting ----------------------------------------------------------
    def pine(self, p, high=9., r=5., seed=0):
        """Umbrella pine of the port boulevard."""
        p, y = np.asarray(p, float), self.ground(p)-.2
        rng = np.random.default_rng(seed+31)
        fork = y+high*.42
        lean = rng.uniform(-.5, .5, 2)
        top = p+lean
        self.m["stone"].beam((*p, y), (*top, fork), .48, "#6b5444")
        for i in range(3):
            a = i*2.1+seed
            q = top+np.array([math.cos(a), math.sin(a)])*r*.42
            self.m["stone"].beam((*top, fork-.2), (*q, y+high*.8), .24, "#6b5444")
            c = q+rng.uniform(-.6, .6, 2)
            rr = r*rng.uniform(.58, .72)
            shade = ("#3f5a30", "#48663a", "#385029")[i]
            h0 = y+high*rng.uniform(.7, .78)
            self.lathe(c, [(rr*.35, h0-.1), (rr, h0+.75, "#2f4526"), (rr*.86, h0+1.7, shade), (rr*.42, h0+2.35, shade), (0, h0+2.55, shade)], shade, 9, "stone", a)

    def palm(self, p, high=8., seed=0, y=None):
        p = np.asarray(p, float)
        y = self.ground(p)-.1 if y is None else y
        self.post(p, .26, y, y+high, "#8a7a63", "stone", 6, .17)
        for i in range(10):
            a = i*2*math.pi/10+seed
            d = np.array([math.cos(a), math.sin(a)])
            w = np.array([-d[1], d[0]])*.32
            up = .9 if i % 2 else .35
            q = [(p+d*r, y+high+h) for r, h in ((0, 0), (1.3, up), (2.5, up*.4), (3.2, -1.1))]
            for (u, h0), (v, h1), k0, k1 in zip(q[:-1], q[1:], (.5, 1, .8), (1, .8, .1)):
                self.m["stone"].quad((*(u-w*k0), h0), (*(v-w*k1), h1), (*(v+w*k1), h1), (*(u+w*k0), h0), "#56733a" if i % 2 else "#48642f")

    def parasol(self, p, y, tint="#efe6d2", r=1.6):
        self.beam((*p, y), (*p, y+2.6), .07, "#7a6a55")
        self.lathe(p, [(r, y+2.25), (0, y+2.85)], tint, 4, "painted", .78)

    # -- water -------------------------------------------------------------
    def yacht(self, stern, u, long, wide=None, hull="#f2f3f1", decks=2, seed=0, fine=True):
        """Motor yacht with the transom at `stern`, bow along u."""
        o, u = np.asarray(stern, float), unit(u)
        v = np.array([-u[1], u[0]])
        wide = wide or max(2.6, long*.2)
        free = .9+long*.045
        n = 6 if fine else 4
        P = lambda x, y, h: (*(o+u*x*long+v*y*wide/2), WATER+h)
        X = np.linspace(0, 1, n+1)
        beam = np.array([.92 if x < .05 else 1-max(0, (x-.45)/.55)**2.1 for x in X])
        beam[-1] = .02
        q = self.m["painted"]
        deck = [free*(1+.35*x*x) for x in X]
        for i in range(n):
            x0, x1, b0, b1, h0, h1 = X[i], X[i+1], beam[i], beam[i+1], deck[i], deck[i+1]
            for s in (-1, 1):
                q.quad(P(x0-.0, s*b0*.82, -.4), P(x0, s*b0, h0), P(x1, s*b1, h1), P(x1-.03*x1, s*b1*.7, -.4), hull)
            q.quad(P(x0, -b0, h0), P(x0, b0, h0), P(x1, b1, h1), P(x1, -b1, h1), "#c9b391" if long > 16 else "#e9e6dd")
        q.quad(P(0, -.75, -.4), P(0, .75, -.4), P(0, beam[0], deck[0]), P(0, -beam[0], deck[0]), hull)
        a, b, w, y = .16, .74, .8, free
        for k in range(decks):
            tall = 2.05 if long > 14 else 1.3
            rake = 3.2/long if long > 14 else 1.6/long
            A = [(a, -w), (b, -w*.72), (b, w*.72), (a, w)]
            B = [(a+.01, -w*.94), (b-rake, -w*.68), (b-rake, w*.68), (a+.01, w*.94)]
            for i in range(4):
                (x0, y0), (x1, y1), (x2, y2), (x3, y3) = A[i], A[(i+1) % 4], B[(i+1) % 4], B[i]
                m0, m1 = [((x0*(1-c)+x3*c), (y0*(1-c)+y3*c)) for c in (.32, .8)]
                l0, l1 = [((x1*(1-c)+x2*c), (y1*(1-c)+y2*c)) for c in (.32, .8)]
                h = [y+tall*c for c in (0, .32, .8, 1)]
                q.quad(P(x0, y0, h[0]), P(*m0, h[1]), P(*l0, h[1]), P(x1, y1, h[0]), "#f4f4f1")
                self.m["glass"].quad(P(*m0, h[1]), P(*m1, h[2]), P(*l1, h[2]), P(*l0, h[1]), "#1c262e")
                q.quad(P(*m1, h[2]), P(x3, y3, h[3]), P(x2, y2, h[3]), P(*l1, h[2]), "#f4f4f1")
            r = [P(a-.07, -w, y+tall), P(a-.07, w, y+tall), P(b-rake*.8, w*.74, y+tall), P(b-rake*.8, -w*.74, y+tall)]
            q.quad(*r, "#f6f6f3")
            if fine:
                r2 = [(x, z, h+.16) for x, z, h in r]
                q.quad(*r2, "#f6f6f3")
                for i in range(4):
                    q.quad(r[i], r2[i], r2[(i+1) % 4], r[(i+1) % 4], "#f6f6f3")
            y += tall+.12
            a, b, w = a+.05, b-(.14 if k else .17), w*.82
        if long > 12:
            m = P((a+b)/2-.05, 0, y)
            for s in (-1, 1):
                self.beam(P((a+b)/2-.06, s*w*.6, y-.1), P((a+b)/2-.1, s*w*.35, y+1.7), .16, "#f4f4f1", "painted")
            self.beam(P((a+b)/2-.1, -w*.5, y+1.7), P((a+b)/2-.1, w*.5, y+1.7), .22, "#f4f4f1", "painted")
            self.beam(m, (m[0], m[1], m[2]+min(6, long*.13)), .08, "#dfe2e2")

    def sail(self, stern, u, long, seed=0):
        o, u = np.asarray(stern, float), unit(u)
        v = np.array([-u[1], u[0]])
        w = long*.24
        P = lambda x, y, h: (*(o+u*x*long+v*y*w/2), WATER+h)
        hull = ("#f2f2ee", "#22304a", "#f2f2ee")[seed % 3]
        X, B = (0, .4, .75, 1), (.7, 1, .7, .02)
        for i in range(3):
            for s in (-1, 1):
                self.m["painted"].quad(P(X[i], s*B[i]*.6, -.4), P(X[i], s*B[i], 1.1), P(X[i+1], s*B[i+1], 1.2), P(X[i+1]*.97, s*B[i+1]*.5, -.4), hull)
            self.m["painted"].quad(P(X[i], -B[i], 1.1), P(X[i], B[i], 1.1), P(X[i+1], B[i+1], 1.2), P(X[i+1], -B[i+1], 1.2), "#cbb692")
        self.beam(P(.55, 0, 1.1), P(.55, 0, long*1.25), .12, "#e4e6e4")
        self.beam(P(.1, 0, 2.2), P(.55, 0, 2.2), .3, "#2c3f63", "painted")
        self.beam(P(1, 0, 1.2), P(.55, 0, long*1.2), .04, "#c9cdcd")


# -- pit lane ---------------------------------------------------------------
TEAMS = ("#1f2f52", "#b32a24", "#23262b", "#d97a26", "#1d5e4b", "#2f62b0", "#1e4d8f", "#e7e7e4", "#3d8f3a", "#a32438", "#27304a", "#20262e", "#8b9196")


def pits(g):
    """Thirteen modules: two doors, curved balcony, tilted glass, red canopy."""
    q = g.survey.points(g.find("Pit building")[0])
    front = shp.LineString(q[14:28])
    back = q[13::-1]
    n, L = 13, front.length
    node = np.array([np.asarray(front.interpolate(L*k/n).coords)[0] for k in range(n+1)])
    rear = np.asarray([np.asarray(shp.LineString(back).interpolate(k/n, normalized=True).coords)[0] for k in range(n+1)])
    ink, chk = "#15181b", "#f3f3ef"
    for k in range(n):
        a, b = node[k], node[k+1]
        W = math.dist(a, b)
        t = (b-a)/W
        o = np.array([t[1], -t[0]])                 # towards the harbour
        y = max(g.ground(a+t*W*i/4+o*1.2) for i in range(5))+.03
        P = lambda s, d, h: (*(a+t*s+o*d), y+h)
        mt, st, gl, pa = g.m["metal"], g.m["stone"], g.m["glass"], g.m["painted"]
        team = TEAMS[k]
        low = -1.3
        # Garages, two per module.
        for i in range(2):
            s0, s1 = W*i/2+.3, W*(i+1)/2-.3
            pa.quad(P(s0, 0, .02), P(s1, 0, .02), P(s1, -8, .02), P(s0, -8, .02), "#a9adad")
            pa.quad(P(s0, -8, 0), P(s0, -8, 3.4), P(s1, -8, 3.4), P(s1, -8, 0), "#d9dbd9" if k % 2 else "#3a4046")
            pa.quad(P(s0, -7.95, 2.3), P(s0, -7.95, 2.9), P(s1, -7.95, 2.9), P(s1, -7.95, 2.3), team)
            pa.quad(P(s0, 0, 3.4), P(s1, 0, 3.4), P(s1, -8, 3.4), P(s0, -8, 3.4), "#c9cccb")
            for s in (s0, s1):
                pa.quad(P(s, 0, 0), P(s, 0, 3.4), P(s, -8, 3.4), P(s, -8, 0), "#c3c7c7")
            for d in (-2, -4.6):
                g.beam(P(s0+.8, d, 3.3), P(s1-.8, d, 3.3), .22, "#fbf7e6", "lamp", .06)
            for s, d, w, h, c in ((s0+.75, -4.5, 5.2, 1.05, team), (s1-.75, -4.5, 5.2, 1.05, team), ((s0+s1)/2, -7.3, 3.4, 1.7, "#22272b")):
                if s == (s0+s1)/2:
                    g.box(P(s, d, 0)[:2], t, w, .8, y, y+h, c)
                    pa.quad(P(s-1.5, d+.42, 1), P(s-1.5, d+.42, 1.6), P(s+1.5, d+.42, 1.6), P(s+1.5, d+.42, 1), "#3f7f9a")
                else:
                    g.box(P(s, d, 0)[:2], o, w, .7, y, y+h, c)
            # Rolled shutter above the door.
            mt.quad(P(s0, -.12, 2.75), P(s0, -.12, 3.4), P(s1, -.12, 3.4), P(s1, -.12, 2.75), "#8f9599")
        for s in (0, W/2, W):
            g.beam(P(s, -.05, low), P(s, -.05, 3.4), .5, "#aab0b2", "painted")
        # Fascia, red line and first floor.
        g.beam(P(0, .1, 3.62), P(W, .1, 3.62), .42, team, "painted", .86)
        g.beam(P(0, .12, 4.12), P(W, .12, 4.12), .5, "#c4252b", "painted", .1)
        gl.quad(P(0, -.35, 4.1), P(0, -.35, 7.2), P(W, -.35, 7.2), P(W, -.35, 4.1), "#33434d")
        st.quad(P(0, -.4, 4.18), P(W, -.4, 4.18), P(W, .3, 4.18), P(0, .3, 4.18), "#c9ccca")
        for s in np.linspace(W*.25, W*.75, 5):
            g.beam(P(s, -.25, 4.15), P(s, -.25, 7.2), .1, "#d5d8d6", "metal")
        for s in (W*.23, W*.77):
            g.beam(P(s, -.1, 4.15), P(s, 1.15, 10.9), .3, "#b9bfc1", "metal", .5)
        # Curved balcony, 8 m wide.
        seg = np.linspace(-1, 1, 9)
        bow = [(W/2+4*s, .35+1.15*(1-s*s)) for s in seg]
        for (s0, d0), (s1, d1) in zip(bow[:-1], bow[1:]):
            st.quad(P(s0, -.3, 7.25), P(s0, d0, 7.25), P(s1, d1, 7.25), P(s1, -.3, 7.25), "#f1f1ee")
            st.quad(P(s0, -2.2, 7.65), P(s1, -2.2, 7.65), P(s1, d1, 7.65), P(s0, d0, 7.65), "#b9bcba")
            pa.quad(P(s0, d0, 7.25), P(s0, d0, 7.65), P(s1, d1, 7.65), P(s1, d1, 7.25), chk)
            pa.quad(P(s0, d0+.04, 7.65), P(s0, d0+.04, 8.8), P(s1, d1+.04, 8.8), P(s1, d1+.04, 7.65), "#26374b")
            g.beam(P(s0, d0+.02, 8.84), P(s1, d1+.02, 8.84), .12, "#d9dcda", "metal")
            for c in (.0, .5):
                u0, u1 = c+.0, c+.25
                e = lambda u: P(s0+(s1-s0)*u, d0+(d1-d0)*u+.02, 0)
                p0, p1 = e(u0), e(u1)
                pa.face(p0[:2], p1[:2], y+7.27, y+7.45, ink)
                p0, p1 = e(u0+.25), e(u1+.25)
                pa.face(p0[:2], p1[:2], y+7.45, y+7.63, ink)
        gl.quad(P(W*.23, -2.2, 7.6), P(W*.23, -2.2, 10.7), P(W*.77, -2.2, 10.7), P(W*.77, -2.2, 7.6), "#2c3a44")
        for s in np.linspace(W*.23, W*.77, 6):
            g.beam(P(s, -2.12, 7.65), P(s, -2.12, 10.7), .09, "#d5d8d6", "metal")
        # Red canopy over the balcony.
        cn = [P(W*.24, 1.7, 10.75), P(W*.76, 1.7, 10.75), P(W*.76, -5.5, 11.85), P(W*.24, -5.5, 11.85)]
        pa.quad(cn[0], cn[3], cn[2], cn[1], "#cf2f33")
        pa.quad(*[(x, z, h-.22) for x, z, h in cn], "#eceeec")
        for i in range(4):
            c0, c1 = cn[i], cn[(i+1) % 4]
            pa.quad((*c0[:2], c0[2]-.22), c0, c1, (*c1[:2], c1[2]-.22), "#cf2f33" if i == 0 else "#e6e7e4")
        # Glass boxes leaning over the lane, either side of the module joint.
        for s0, s1 in ((0, W*.23), (W*.77, W)):
            m = (s0+s1)/2
            for h0, h1 in ((4.3, 7.1), (7.75, 10.85)):
                d0, d1 = .1+.18*(h0-4.1), .1+.18*(h1-4.1)
                gl.quad(P(s0, d0, h0), P(s0, d1, h1), P(s1, d1, h1), P(s1, d0, h0), "#1c2932")
                for h, d in ((h0, d0), (h1, d1)):
                    g.beam(P(s0, d, h), P(s1, d, h), .16, "#2a3036", "metal")
                g.beam(P(m, d0, h0), P(m, d1, h1), .12, "#2a3036", "metal")
            d = .1+.18*3.3
            pa.quad(P(s0, d, 7.2), P(s0, d+.05, 7.62), P(s1, d+.05, 7.62), P(s1, d, 7.2), chk)
            for i in range(9):
                u = s0+(s1-s0)*(i+.5*(i % 1))/9
                h = 7.22 if i % 2 else 7.41
                pa.quad(P(u, d+.05, h), P(u, d+.08, h+.19), P(u+(s1-s0)/9, d+.08, h+.19), P(u+(s1-s0)/9, d+.05, h), ink)
        # Roof, ends and the promenade side.
        A, B = rear[k], rear[k+1]
        roof = shp.Polygon([a, b, B, A])
        for p in polygons(roof):
            pa.roof(p, y+11., "#eceeec")
        pa.quad(P(0, 1.3, 10.95), P(0, 1.3, 11.15), P(W, 1.3, 11.15), P(W, 1.3, 10.95), "#f1f2f0")
        pa.quad(P(0, 0, 11.02), P(0, 1.3, 11.15), P(W, 1.3, 11.15), P(W, 0, 11.02), "#eceeec")
        base = g.foot(A, B)
        r = unit(A-B)
        R = lambda s, d, h: (*(B+r*s+np.array([r[1], -r[0]])*d), h)
        w = math.dist(A, B)
        top = y+12.1
        mt.quad(R(0, 0, base), R(0, 0, top), R(w, 0, top), R(w, 0, base), "#c6cacb")
        for h0, h1 in ((y+4.9, y+6.3), (y+8, y+9.4)):
            gl.quad(R(.6, .05, h0), R(.6, .05, h1), R(w-.6, .05, h1), R(w-.6, .05, h0), "#2c3a44")
        for s in np.linspace(0, w, 7)[:-1]:
            g.beam(R(s, .06, base), R(s, .06, y+10), .09, "#9aa1a4")
        pa.quad(R(0, .08, y+10), R(0, .08, top), R(w, .08, top), R(w, .08, y+10), "#f1f1ee")
        z = np.linspace(0, w, 9)
        f = lambda s: y+10.75+.35*math.sin(s/w*2*math.pi)
        for s0, s1 in zip(z[:-1], z[1:]):
            pa.quad(R(s0, .11, f(s0)-.22), R(s0, .11, f(s0)+.22), R(s1, .11, f(s1)+.22), R(s1, .11, f(s1)-.22), "#cf2f33")
        for s in (w*.3, w*.7):
            pa.quad(R(s-.6, .06, base), R(s-.6, .06, base+2.5), R(s+.6, .06, base+2.5), R(s+.6, .06, base), "#5e666b")
        if k in (0, n-1):
            i, j = (0, 0) if k == 0 else (1, 1)
            u, v = (A, a) if k == 0 else (b, B)
            pa.face(u, v, base-.3, y+11.6, "#dfe2e0")
        if k in (2, 6, 10):
            g.sign("OVERCUT" if k == 6 else "MONACO", P(W*.3, 2.3, 0)[:2], P(W*.7, 2.3, 0)[:2], y+7.85, y+8.6, "#26374b", "#f4f3ee")
    # Office block at the entry of the lane.
    p = g.plan(g.find("Pit entry office block")[0])
    c, u, v, long, deep = g.axes(p)
    y = g.ground(c)+.03
    if (np.array([-332, 330])-c)@u < 0:
        u = -u
    lowc, highc = c+u*long*.27, c-u*long*.25
    v = np.array([-u[1], u[0]])
    if v@(np.array([-230, 420])-c) < 0:
        v = -v
    g.box(lowc, u, long*.46, deep*.9, y-.6, y+3.5, "#aeb3b4", "metal")
    for i in range(3):
        w = lowc+u*(i-1)*4+v*(deep*.45+.05)
        g.m["metal"].face(w-u*1.6, w+u*1.6, y, y+2.9, "#7e868a")
    g.box(lowc, u, long*.46+.2, deep*.9+.5, y+3.5, y+4.3, "#1f2f52")
    g.box(lowc, u, long*.46, deep*.85, y+4.3, y+7.4, "#c9cdcd")
    w = lowc+v*(deep*.425+.06)
    g.m["glass"].quad((*(w-u*5), y+5), (*(w-u*5+v*.4), y+6.9), (*(w+u*5+v*.4), y+6.9), (*(w+u*5), y+5), "#2c3a44")
    g.box(lowc, u, long*.46+1, deep*.9+1.4, y+7.4, y+7.65, "#c4252b", "painted", "#e6e8e6")
    for a in (-1, 0, 1):
        for b in (-1, 1):
            q = highc+u*a*long*.2+v*b*deep*.38
            g.beam((*q, y-.4), (*q, y+3), .22, "#8f9698")
    g.box(highc, u, long*.46, deep*.86, y+3, y+4.4, "#3a4046")
    g.box(highc, u, long*.46+.06, deep*.86+.06, y+4.4, y+5.6, "#f1f2f0")
    g.box(highc, u, long*.46, deep*.86, y+5.6, y+6.4, "#3a4046", "painted", "#d4d7d5")
    for i in (-1.6, 1.6):
        w = highc-u*(long*.23+.08)+v*i
        g.m["glass"].face(w-v*.8, w+v*.8, y+3.5, y+4.9, "#26323a")
    q = highc+v*(deep*.43+.8)
    g.beam((*(q-u*3.4), y), (*(q+u*1.2), y+3), 1.1, "#9aa1a4", "metal", .12)
    g.rail(q-u*3.4+v*.5, q+u*1.2+v*.5, y+1.4, "#b4babc")


def exit_tower(g):
    """Four round decks under an oval membrane, next to the pool."""
    c = np.array([-331.8, 204.8])
    y = g.ground(c)
    r, white = 7., "#ecece8"
    for k in range(4):
        h = y+.2+k*3.9
        g.lathe(c, [(r-.3, h-.35), (r+.3, h-.35), (r+.3, h+.02), (0, h+.02)], white, 20, "painted")
        g.lathe(c, [(r+.33, h-.1), (r+.33, h+.0)], "#c4252b", 20, "painted")
        g.lathe(c, [(0, h-.35), (r, h-.35)], "#d9dad6", 20, "painted")
        g.lathe(c, [(r+.05, h+.05), (r+.05, h+1.1)], "#565e63", 20, "metal")
        g.lathe(c, [(r+.12, h+1.08), (r+.0, h+1.16)], white, 20, "painted")
        for i in range(10):
            a = i*2*math.pi/10
            p = c+np.array([math.cos(a), math.sin(a)])*(r-.3)
            g.post(p, .13, h, h+3.6, white, "painted", 6)
        g.lathe(c, [(r-3.4, h), (r-3.4, h+3.55)], "#3a4850", 12, "glass")
    h = y+16.6
    a = np.arange(24)*2*math.pi/24
    e = np.column_stack((np.cos(a)*9.6, np.sin(a)*8.2))
    q = g.m["painted"]
    for i in range(24):
        j = (i+1) % 24
        for r0, r1, z0, z1, tt in ((0, .55, 1.2, 1.0, "#ead9c4"), (.55, .7, 1.0, .8, "#d6453f"), (.7, .93, .8, .25, "#ead9c4"), (.93, 1, .25, 0, "#d6453f")):
            q.quad((*(c+e[i]*r0), h+z0), (*(c+e[i]*r1), h+z1), (*(c+e[j]*r1), h+z1), (*(c+e[j]*r0), h+z0), tt)
        if i % 2 == 0:
            g.beam((*c, h+1.05), (*(c+e[i]), h-.08), .1, "#c9cdcd")
    # Stair towers clad in slats, two metres taller than the decks.
    for p in ((-337.5, 212.5), (-329.5, 215.2)):
        p = np.array(p)
        b = g.ground(p)
        g.box(p, (0, 1), 4.6, 3.8, b-.4, y+18.4, "#8f979b", "metal")
        for i in range(8):
            s = -1.75+i*.5
            for z in (-2.36, 2.36):
                g.beam((p[0]+s, p[1]+z, b), (p[0]+s, p[1]+z, y+18.4), .12, "#b9bfc1")
    g.lathe((-333.5, 214), [(7, y+18.6), (5.4, y+19.6), (0, y+20.2)], "#e9dfc9", 16, "painted")
    # Low annex with tilted dark glass towards the lane.
    p = np.array([-323., 214.])
    if g.free(p, 3):
        b = g.ground(p)
        g.box(p, (0, 1), 9, 5, b-.3, b+3.2, "#e6e8e6")
        g.m["glass"].quad((-320.4, 218.2, b+1.), (-319.9, 218.2, b+2.8), (-319.9, 209.8, b+2.8), (-320.4, 209.8, b+1.), "#26323a")
    for i in range(6):
        p = np.array([-322.5, 176.+i*3.2])
        if g.free(p, .4):
            b = g.ground(p)
            g.post(p, .08, b, b+12, "#f0f0ee", "metal", 6, .05)
            g.m["painted"].quad((*p, b+10), (*p, b+11.8), (p[0]+.4, p[1]+2.6, b+11.6), (p[0]+.4, p[1]+2.6, b+9.8), ("#cf2f33", "#f3f3ef")[i % 2])


def race_control(g):
    """Glazed cabin on two slim columns under a white lens, over the grid."""
    c, u, v, long, deep = g.axes(g.plan(g.find("Race control")[0]))
    if u@np.array([1, 0]) < 0:
        u = -u
    v = np.array([-u[1], u[0]])
    y = g.ground(c)
    p = c+u*2.
    for s in (-1.1, 1.1):
        g.beam((*(p+v*s*.0+u*s), y-.4), (*(p+u*s), y+6), .55, "#2f3436", "painted")
    g.box(c-u*5, u, 3.4, 3.2, y-.4, y+7, "#cfcabb", "stone")
    lo = [p+u*3.6*a+v*1.7*b for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    hi = [p+u*4.3*a+v*2.3*b for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    g.box(p, u, 7.4, 3.6, y+5.55, y+5.85, "#e6e7e4")
    for i in range(4):
        j = (i+1) % 4
        g.m["glass"].quad((*lo[i], y+6.35), (*hi[i], y+8.5), (*hi[j], y+8.5), (*lo[j], y+6.35), "#1a2127")
        g.m["painted"].quad((*lo[i], y+5.85), (*lo[i], y+6.35), (*lo[j], y+6.35), (*lo[j], y+5.85), "#f3f3ef")
        k = 12 if i % 2 == 0 else 6
        d = unit(lo[j]-lo[i])
        n = np.array([d[1], -d[0]])*.03
        for s in range(k):
            a, b = lo[i]+(lo[j]-lo[i])*s/k+n, lo[i]+(lo[j]-lo[i])*(s+1)/k+n
            z = y+5.88+.22*(s % 2)
            g.m["painted"].face(a, b, z, z+.22, "#15181b")
        g.beam((*lo[i], y+6.35), (*hi[i], y+8.5), .12, "#2f3436")
    # Surfboard roof.
    e = np.linspace(0, 2*math.pi, 21)[:-1]
    rim = [p+u*6.2*np.sign(math.cos(a))*abs(math.cos(a))**.7+v*2.7*np.sign(math.sin(a))*abs(math.sin(a))**.8 for a in e]
    for i in range(20):
        j = (i+1) % 20
        A, B = p+(rim[i]-p)*.6, p+(rim[j]-p)*.6
        g.m["painted"].quad((*rim[i], y+8.75), (*A, y+9.3), (*B, y+9.3), (*rim[j], y+8.75), "#f2f2ef")
        g.m["painted"].add(((*A, y+9.3), (*p, y+9.45), (*B, y+9.3)), (0, 1, 2), "#f2f2ef")
        g.m["painted"].quad((*rim[i], y+8.72), (*A, y+8.5), (*B, y+8.5), (*rim[j], y+8.72), "#5d6366")
    # Marshal cabin on its stair.
    q = c+v*6.5+u*4.4
    if g.free(q, 1.6):
        b = g.ground(q)
        g.lattice(q, u, 2., b, b+2.6, "#b4babc", 1.4, .06)
        g.box(q, u, 2.6, 2.2, b+2.6, b+5., "#eceeec")
        g.m["glass"].face(q+u*1.33+v*.9, q+u*1.33-v*.9, b+3.5, b+4.6, "#26323a")
        g.box(q, u, 3, 2.6, b+5., b+5.15, "#c4252b")


# -- Casino square ------------------------------------------------------------
def casino(g):
    item = g.find("Casino de Monte-Carlo")[0]
    p = shp.orient_polygons(g.plan(item))
    wall, trim, green, glass = "#cdb893", "#e8dcc0", "#6d9a88", "#38454b"
    q = g.survey.points(item)
    y = 37.6
    u, v = unit(q[45]-q[37]), None            # along the building, away from the port
    v = np.array([-u[1], u[0]])               # towards the sea
    if v@np.array([1, 1]) < 0:
        v = -v
    top = y+15.4
    for a, b, t, n, size in g.edges(p):
        base = g.foot(a, b)
        g.m["stone"].face(a, b, base, y, "#bba988")
        near = g.seen(a, b, 170)
        if size < 3:
            g.m["stone"].face(a, b, y, top, wall)
            continue
        g.arcade(a, b, y, y+7.4, 4.4, 2.3, y+6., wall, glass, trim, .5, 6, near=near)
        g.beam((*(a+n*.12), y+7.55), (*(b+n*.12), y+7.55), .5, trim, "stone", .4)
        g.skin(a, b, y+7.4, top, 1, wall, glass, 4.4, .46, .56, .17, .4, trim, True, near=near, blind="#d9cfae")
        if near:
            k = max(1, round(size/4.4))
            for i in range(k+1):
                c = a+t*np.clip(size*i/k, .4, size-.4)+n*.1
                g.box(c, t, .75, .3, y, y+7.3, trim, "stone")
                g.box(c, t, .6, .24, y+7.75, top, trim, "stone")
        g.balus(a+n*.2, b+n*.2, top+.7, trim)
    g.cornice(p, top, .75, .7, trim)
    g.m["stone"].roof(p, top+.05, "#aeb3a6")
    # Copper roofs, from the 2023 orthophoto.
    for x, z, w, d, h, light in ((200, -243, 36, 33, 9.5, 0), (216, -279, 24, 23, 6, 1), (247, -326, 26, 25, 6, 1), (262, -350, 25, 21, 5, 0), (229, -311, 16, 15, 3, 0)):
        c = np.array([x, z], float)
        box = shp.Polygon([c+u*w/2*a+v*d/2*b for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        g.extrude(box, top, top+2.2, trim, "stone")
        g.cornice(box, top+2.2, .4, .3, trim)
        g.slope(box, top+2.5, top+2.5+h*.62, d*.18, green)
        g.slope(g.grow(box, -d*.18), top+2.5+h*.62, top+2.5+h, d*.2, "#36464a" if light else "#7faa96", "#2f3c40" if light else "#7faa96", "glass" if light else "painted")
        g.beam((*(c-u*(w/2-d*.4)), top+2.6+h), (*(c+u*(w/2-d*.4)), top+2.6+h), .4, "#557f70", "painted")
    # Entrance front: clock attic between two domed turrets.
    n = -v
    m = (q[40]+q[41])/2
    w = math.dist(q[40], q[41])
    g.box(m-n*2.2, u, w*.62, 4.4, top+.7, top+4.6, wall, "stone", trim)
    g.cornice(shp.Polygon([m+u*w*.31*a-n*(2.2+2.2*b) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]), top+4.6, .35, .4, trim)
    disc = m+n*.08
    def clock(c, y0, r, n, u):
        for r1, tt, o in ((r, "#cdb35e", 0), (r*.84, "#f4f2e8", .05)):
            e = np.linspace(0, 2*math.pi, 17)
            g.m["painted"].add([(*(c+n*o), y0)]+[(*(c+n*o+u*r1*math.cos(x)), y0+r1*math.sin(x)) for x in e], [k for i in range(16) for k in (0, i+1, i+2)], tt)
        g.beam((*(c+n*.1), y0), (*(c+n*.1), y0+r*.65), .09, "#1d2326")
        g.beam((*(c+n*.1), y0), (*(c+n*.1+u*r*.45), y0), .09, "#1d2326")
    clock(disc, top+2.8, 1.35, n, u)
    for s in (-1, 1):
        c = m+u*s*2.9+n*.5
        g.lathe(c, [(.5, top+.7), (.55, top+1.6), (.35, top+2.6), (.22, top+3.4)], "#4f7a6b", 6, "metal")
        c = m+u*s*w*.37-n*2.4
        g.box(c, u, 4.2, 4.2, top+.6, top+6.2, wall, "stone")
        for d, e in ((n, u), (-n, -u), (u, -n), (-u, n)):
            f = c+d*2.14
            g.m["glass"].face(f-e*.7, f+e*.7, top+1.9, top+4.4, glass)
            clock(f, top+5.2, .62, d, e)
        g.box(c, u, 4.9, 4.9, top+6.2, top+6.6, trim, "stone")
        g.dome(c, 2.1, top+6.6, 2.9, "#8fae98", "#cdb35e", 10)
    # Marquee and doors.
    c = m+n*3.
    g.box(c, u, 17, 6, y+5., y+5.35, "#2b3a38", "metal")
    for i in range(12):
        s = -8.2+i*16.4/11
        g.beam((*(c+u*s-n*3), y+5.9), (*(c+u*s+n*3.3), y+5.4), .1, "#2b3a38")
    for s in (-7.8, -2.7, 2.7, 7.8):
        g.post(c+u*s+n*2.6, .13, y, y+5, "#2b3a38", "metal", 8)
    for s in (-4.4, 0, 4.4):
        f = m+u*s+n*.12
        g.m["glass"].face(f-u*1.3, f+u*1.3, y+.3, y+4.6, "#6b4526")
        g.m["painted"].face(f-u*1.6-n*.05, f+u*1.6-n*.05, y, y+4.9, trim)
    for i in range(3):
        g.box(m+n*(1.6-i*.4), u, 16-i*.6, 3.2-i*.8, y-.3, y+.12*(i+1), "#ddd3bd", "stone")
    # Two slender towers of the opera house, on the sea front.
    for c in (np.array([207.5, -223.5]), np.array([228.5, -251.5])):
        g.box(c, u, 5.4, 5.4, y-6, top+5, wall, "stone")
        g.box(c, u, 6.2, 6.2, top+5, top+5.6, trim, "stone")
        for d, e in ((n, u), (-n, -u), (u, -n), (-u, n)):
            for lo, hi in ((top-6.5, top-2.5), (top+.6, top+3.8)):
                f = c+d*2.74
                g.m["glass"].face(f-e*.8, f+e*.8, lo, hi, glass)
            g.beam((*(c+d*2.1+e*2.1), top+5.6), (*(c+d*2.1+e*2.1), top+11.4), .85, trim, "stone")
            f = c+d*2.3
            g.m["stone"].face(f-e*2.1, f+e*2.1, top+9.9, top+11.4, wall)
            g.balus(f-e*1.8, f+e*1.8, top+5.6, trim, .9)
        g.box(c, u, 5.8, 5.8, top+11.4, top+12, trim, "stone")
        g.lathe(c, [(2.1, top+12), (2.1, top+13.6)], wall, 10)
        g.dome(c, 2.3, top+13.6, 2.6, "#cbb98f", "#cdb35e", 10, "stone", 0)
        g.lathe(c, [(.95, top+15.9), (.95, top+17.6), (1.2, top+17.7), (.7, top+18.8), (0, top+20.6)], trim, 8)
        g.post(c, .08, top+20.4, top+22.4, "#cdb35e", "metal", 5, .02)
    # Mirror disc, fountain and palms of the square.
    c = np.array([140.7, -293.4])
    b = g.ground(c)
    g.lathe(c, [(5.2, b-.2), (5.2, b+.45), (4.8, b+.45), (4.8, b+.3), (0, b+.3, "#3f7f86")], "#d6cdb9", 20)
    d = unit(m-c)
    e = np.array([-d[1], d[0]])
    ring = np.linspace(0, 2*math.pi, 21)
    for r0, r1, o0, o1, tt in ((0, 1, -.35, -.05, "#aebfca"), (1, 1.25, -.05, .1, "#d5dde1"), (0, 1.25, -.6, .1, "#9aa8b0")):
        for i in range(20):
            f = lambda r, o, x: (*(c+d*o+e*r*math.cos(x)), b+2.+r*math.sin(x))
            g.m["glass"].quad(f(r0, o0, ring[i]), f(r1, o1, ring[i]), f(r1, o1, ring[i+1]), f(r0, o0, ring[i+1]), tt)
    g.post(c-d*.3, .16, b+.3, b+1.2, "#8d979c", "metal")
    for i in range(6):
        a = i*math.pi/3+.5
        w = c+np.array([math.cos(a), math.sin(a)])*11
        if g.free(w, 1):
            g.lathe(w, [(1.1, b-.1), (1.1, b+.5), (0, b+.5, "#5b7d3c")], "#cfc5b0", 8)
            g.palm(w, 8.5, i)


def cafe(g):
    item = g.find("Cafe de Paris")[0]
    p, q = shp.orient_polygons(g.plan(item)), g.survey.points(item)
    wall, trim, green, glass = "#d3bf99", "#eae0c8", "#6d9a88", "#3f4d52"
    y, top = 37.4, 48.4
    for a, b, t, n, size in g.edges(p):
        base = g.foot(a, b)
        near = g.seen(a, b)
        g.m["stone"].face(a, b, base, min(y, base+20), "#c2ae8a")
        if size < 4:
            g.m["stone"].face(a, b, y, top, wall)
            continue
        g.arcade(a, b, y, y+7.2, 4.6, 2.7, y+6.3, wall, glass, trim, .4, 6, near=near)
        g.skin(a, b, y+7.2, top, 1, wall, glass, 4.6, .5, .55, .2, .3, trim, near=near)
        g.beam((*(a+n*.1), y+7.2), (*(b+n*.1), y+7.2), .45, trim, "stone", .35)
        if near:
            k = max(1, round(size/4.6))
            for i in range(k+1):
                g.box(a+t*np.clip(size*i/k, .35, size-.35)+n*.08, t, .6, .3, base, top, trim, "stone")
        g.balus(a, b, top+.5, trim)
    g.cornice(p, top, .5, .5, trim)
    g.m["stone"].roof(p, top+.05, "#b8b4a6")
    u = unit(q[1]-q[0])
    v = np.array([-u[1], u[0]])
    for x, z, w, d, h, tt in ((159, -360, 13, 13, 5.5, "#4f7567"), (176, -371, 17, 14, 5, green), (172, -350, 15, 11, 4.4, green), (182, -345, 13, 13, 6, "#4f7567"), (193, -363, 17, 12, 4, "#8f978e"), (196, -333, 12, 12, 4.5, "#c9b384")):
        g.box((x, z), u, w, d, top, top+1.5, trim, "stone")
        g.hip((x, z), u, w, d, top+1.5, top+1.5+h, tt, 0 if abs(w-d) < 1 else None, .4)
        g.post((x, z), .12, top+1.4+h, top+3+h, "#cdb35e", "metal", 5, .02)
    g.box((179, -327), u, 11, 9, top, top+1.2, "#e9ece8", "painted", "#6f9fbd")
    # Quarter circle glass verandas on the garden end.
    for x, z, r in ((190, -380), (209, -350)) and ((190., -379., 8.6), (208.5, -349., 7.)):
        g.lathe((x, z), [(r, y-4.5), (r, y+1)], wall, 16)
        g.lathe((x, z), [(r, y+1), (r, y+5), (r*.7, y+7.4), (0, y+8)], "#7fa6a4", 16, "glass")
        for i in range(16):
            a = i*math.pi/8
            e = np.array([math.cos(a), math.sin(a)])
            g.beam((x+e[0]*r, z+e[1]*r, y+1), (x+e[0]*r, z+e[1]*r, y+5), .14, "#4f7567")
            g.beam((x+e[0]*r, z+e[1]*r, y+5), (x+e[0]*r*.7, z+e[1]*r*.7, y+7.4), .12, "#4f7567")
    # Terrace towards the square.
    a, b = q[20], q[19]
    t = unit(b-a)
    n = np.array([-t[1], t[0]])
    if n@(np.array([140, -293])-a) < 0:
        n = -n
    L = math.dist(a, b)
    for i in range(int(L/4.4)):
        m = a+t*(4.4*i+2.4)
        g.m["painted"].quad((*(m-t*2), y+4.1), (*(m+t*2), y+4.1), (*(m+t*2+n*3), y+3.1), (*(m-t*2+n*3), y+3.1), "#e9e2d0" if i % 2 else "#b5483c")
    for i in range(int(L/3.6)):
        for j in range(3):
            w = a+t*(3.6*i+2)+n*(5+3.4*j)
            if g.free(w, 1.5):
                h = g.ground(w)
                g.parasol(w, h, "#f0e8d6" if (i+j) % 3 else "#c9584a", 1.7)
                g.box(w+t*.9, t, .8, .8, h, h+.74, "#7c6750", "stone")


def hotel(g):
    """Hotel de Paris: stucco wings, slate mansard, veranda and rotunda."""
    item = g.find("Hotel de Paris")[0]
    q = g.survey.points(item)
    whole = shp.orient_polygons(g.plan(item))
    wall, trim, slate, glass = "#efe9dc", "#d9cbab", "#555b62", "#414d53"
    c0, r0 = np.array([133.8, -205.5]), 19.2
    disc = shp.Point(c0).buffer(r0, quad_segs=9)
    body = max(polygons(whole.difference(shp.Point(c0).buffer(r0+1.2))), key=lambda p: p.area)
    y = 38.4
    # Wing storeys: rusticated ground floor, five floors, mansard.
    body = shp.orient_polygons(body.simplify(.5))
    cut = body
    top = y+5.4+5*3.6
    for a, b, t, n, size in g.edges(cut):
        base, near = g.foot(a, b), g.seen(a, b, 125)
        g.m["stone"].face(a, b, base, y, trim)
        if size < 2.2:
            g.m["stone"].face(a, b, y, top, wall)
            continue
        g.arcade(a, b, y, y+5.4, 4., 2., y+4.4, wall, glass, trim, .35, 5, near=near)
        if near:
            for h in (y+1, y+2, y+3):
                g.m["stone"].face(a+n*.02, b+n*.02, h, h+.09, "#cfc4ac")
        g.beam((*(a+n*.1), y+5.4), (*(b+n*.1), y+5.4), .5, trim, "stone", .4)
        g.skin(a, b, y+5.4, top, 5, wall, glass, 4., .36, .66, .1, .3, trim, near=near, blind="#f3efe4")
        if near:
            k = max(1, round(size/4.))
            for i in range(k):
                m = a+t*size*(i+.5)/k
                for j in range(5):
                    h = y+5.4+3.6*j+.3
                    if j in (0, 1, 2) or i % 3 == 1:
                        g.iron(m-t*1.15, m+t*1.15, h, .8, bars=g.seen(a, b, 45))
                    if j in (1, 3):
                        g.lathe(m+n*.12, [(.5, h+2.75), (0, h+3.35)], trim, 4)
            for i in range(0, k+1, 3):
                g.box(a+t*np.clip(size*i/k, .5, size-.5)+n*.12, t, .8, .35, y+5.6, top, "#f5f0e6", "stone")
    g.cornice(cut, top, .8, .55, trim)
    g.slope(cut, top+.55, top+6.4, 2.6, slate, "#8b9094")
    g.dormers(g.grow(cut, -.5), top+1., 2.4, 4., slate, "#efe9dc", 1.5, 2.2)
    # Domed corner towards the square.
    c = np.array([94.5, -287.])
    b0 = g.ground(c)-.6
    g.lathe(c, [(5.4, b0), (5.4, top+.4), (6.1, top+.4), (6.1, top+1), (5.3, top+1)], wall, 16)
    for j in range(5):
        h = y+6.4+j*3.6
        g.lathe(c, [(5.46, h), (5.46, h+2.2)], glass, 16, "glass", 0)
        for i in range(16):
            a = i*math.pi/8
            w = c+np.array([math.cos(a), math.sin(a)])*5.5
            g.beam((*w, h-.1), (*w, h+2.3), .95, wall, "stone")
    g.dome(c, 5.3, top+1, 6.2, slate, "#3b4046", 14)
    # Entrance: steps, pink granite columns, fan of iron and glass.
    a, b = q[29], q[30]
    t = unit(b-a)
    n = np.array([t[1], -t[0]])
    if n@(np.array([140, -293])-a) < 0:
        n = -n
    m = (a+b)/2
    for i in range(5):
        w = m+n*(1.3-.3*i)
        if g.free(w+n*(1.2-.1*i), .3):
            g.box(w, t, 9-.5*i, 2.4-.2*i, y-1, y-.35+.15*i, "#d8cdb8", "stone")
    for s in (-3.6, -1.5, 1.5, 3.6):
        p = m+t*s+n*.8
        g.post(p, .34, y, y+5.6, "#a9705f", "stone", 10)
        g.box(p, t, .95, .95, y+5.6, y+6.1, trim, "stone")
    fan = np.linspace(0, math.pi, 13)
    for x0, x1 in zip(fan[:-1], fan[1:]):
        P = lambda r, x, h: (*(m+t*r*1.55*math.cos(x)+n*(.6+r*.62*math.sin(x))), h)
        g.m["glass"].quad(P(.1, x0, y+7.6), P(4.2, x0, y+6.5), P(4.2, x1, y+6.5), P(.1, x1, y+7.6), "#93a7a8")
        g.beam(P(.1, x0, y+7.65), P(4.3, x0, y+6.5), .1, "#1f2628")
        g.beam(P(4.3, x0, y+6.45), P(4.3, x1, y+6.45), .22, "#1f2628")
    for s in (-1.2, 1.2):
        g.lathe(m+t*s+n*.5, [(.55, y+8.), (.6, y+8.8), (.3, y+9.9), (.28, y+10.4), (0, y+10.7)], "#efe6d3", 6)
    # Cast iron veranda along the course.
    a, b = q[24], q[25]
    t = unit(b-a)
    n = np.array([t[1], -t[0]])
    if n@(np.array([140, -293])-a) < 0:
        n = -n
    L, iron = math.dist(a, b), "#24483f"
    deep = 3.
    while deep > .8 and not all(g.free(a+t*s+n*deep, .4) for s in np.linspace(0, L, 8)):
        deep -= .4
    P = lambda s, d, h: (*(a+t*s+n*d), y+h)
    k = round(L/2.6)
    low = g.foot(a+n*deep, b+n*deep)-y
    g.m["painted"].quad(P(0, deep, low), P(0, deep, .9), P(L, deep, .9), P(L, deep, low), iron)
    g.m["glass"].quad(P(0, deep-.05, .9), P(0, deep-.05, 4.1), P(L, deep-.05, 4.1), P(L, deep-.05, .9), "#7e9692")
    g.m["glass"].quad(P(0, 0, 5.3), P(0, deep+.3, 4.2), P(L, deep+.3, 4.2), P(L, 0, 5.3), "#6f8a86")
    for s in (0, L):
        g.m["glass"].quad(P(s, 0, low), P(s, 0, 5.2), P(s, deep, 4.2), P(s, deep, low), "#55736d")
    for i in range(k+1):
        s = L*i/k
        g.beam(P(s, deep, 0), P(s, deep, 4.2), .2, iron, "painted")
        g.beam(P(s, deep+.3, 4.25), P(s, 0, 5.35), .1, iron, "painted")
        if i < k:
            for x0, x1 in zip(np.linspace(0, math.pi, 6)[:-1], np.linspace(0, math.pi, 6)[1:]):
                e = lambda x: P(s+L/k*(.5-.5*math.cos(x)), deep+.04, 3.1+.75*math.sin(x))
                g.beam(e(x0), e(x1), .08, iron, "painted")
    for h in (.9, 4.2):
        g.beam(P(0, deep, h), P(L, deep, h), .3, iron, "painted", .24)
    # Rotunda: eight storeys with balcony rings.
    b0, n0 = y-.6, 36
    g.lathe(c0, [(r0, b0), (r0, y+30)], wall, n0)
    for j in range(8):
        h = y+.6+j*3.7
        for i in range(n0):
            x = (i+.5)*2*math.pi/n0
            e = np.array([math.cos(x), math.sin(x)])
            w = np.array([-e[1], e[0]])
            f = c0+e*(r0+.05)
            if g.seen(f+w, f-w, 150) or g.seen(f-w, f+w, 150):
                g.m["glass"].face(f-w*.75, f+w*.75, h+.5, h+2.9, glass)
                g.beam((*(f-w*.95+e*.1), h+3.05), (*(f+w*.95+e*.1), h+3.05), .22, trim, "stone")
                if j % 2 and i % 2:
                    g.m["painted"].quad((*(f-w*.8), h+2.9), (*(f+w*.8), h+2.9), (*(f+w*.8+e*.8), h+2.4), (*(f-w*.8+e*.8), h+2.4), "#f3efe4")
        if j:
            out = 1.25 if j in (1, 3, 5, 6) else .5
            g.lathe(c0, [(r0, h-.35), (r0+out, h-.25), (r0+out, h), (r0, h)], "#f5f0e6", n0)
            if out > 1:
                g.lathe(c0, [(r0+out-.08, h+.1), (r0+out-.08, h+.95)], "#5a6062", n0, "metal")
                g.lathe(c0, [(r0+out-.12, h+.93), (r0+out, h+1.02)], "#24292b", n0, "metal")
    g.lathe(c0, [(r0, y+29.6), (r0+1.2, y+30), (r0+1.2, y+30.6), (r0-3, y+30.7)], trim, n0)
    g.lathe(c0, [(r0-3, y+30.7), (r0-3, y+33.4)], "#7e9298", n0, "glass")
    g.lathe(c0, [(r0-1.6, y+33.4), (r0-1.6, y+33.8), (0, y+34.2)], "#e6e2d6", n0)
    # Curved arcade of shops at its foot, terrace and palms on top.
    S = np.arange(692, 804, 5.6)
    stone, dark = "#d9ccb4", "#3a342e"
    for i, (s0, s1) in enumerate(zip(S[:-1], S[1:])):
        d0, d1 = -8.6, -16.5
        a, b, a1, b1 = g.at(s0, d0), g.at(s1, d0), g.at(s0, d1), g.at(s1, d1)
        lo, h = min(g.ground(a), g.ground(b))-.4, g.level((s0+s1)/2)+4.3
        t = unit(b-a)
        n = unit(g.at((s0+s1)/2)-(a+b)/2)
        g.m["glass"].face(a-n*.8, b-n*.8, lo, h-.5, "#2e3a3e")
        g.m["painted"].face(a-n*.7, b-n*.7, h-1.35, h-.5, dark)
        g.box(a, t, 1.1, 1.2, lo, h-.5, stone, "stone")
        g.m["painted"].quad((*(a+t*.7), h-1), (*(b-t*.7), h-1), (*(b-t*.7+n*1.5), h-1.6), (*(a+t*.7+n*1.5), h-1.6), "#eee7d8")
        g.m["stone"].quad((*(a+n*.7), h-.5), (*(a+n*.7), h), (*(b+n*.7), h), (*(b+n*.7), h-.5), "#e6dcc6")
        g.m["stone"].quad((*(a+n*.7), h), (*a1, h+.02), (*b1, h+.02), (*(b+n*.7), h), "#cfc3ad")
        g.m["stone"].quad((*(a+n*.7), h-.5), (*(b+n*.7), h-.5), (*(b-n*.8), h-.5), (*(a-n*.8), h-.5), "#d9ccb4")
        g.balus(a+n*.4, b+n*.4, h, "#e6dcc6", .85)
        g.lathe((a+b)/2-n*2.4, [(1.6, h), (2., h+1.1), (1.1, h+1.9), (0, h+2.1)], ("#4c6a35", "#5b7a40")[i % 2], 7, "stone", i)
        if i % 2:
            g.palm(a-n*3.4, 5.6, i, h)
        elif i % 4 == 0:
            g.parasol(b-n*4.4, h, "#f0e8d6")
    for s in (S[0], S[-1]):
        a, b = g.at(s, -8.2), g.at(s, -16.5)
        g.m["stone"].face(a, b, g.foot(a, b), g.level(s)+4.3, stone)


# -- hairpin, tunnel, chicane ---------------------------------------------------
def fairmont(g):
    item = g.find("Fairmont")[0]
    q = g.survey.points(item)
    whole = shp.orient_polygons(g.plan(item))
    wall, dark, slab = "#d2c3a4", "#2f3a40", "#d9ccb1"
    tube = g.plan(g.find("Tunnel")[-1]).buffer(1.)
    # Front bar towards the hairpin, 16 m deep.
    face = shp.LineString([q[0], q[1], q[2], q[3], q[4]])
    bar = max(polygons(face.buffer(-16, single_sided=True).intersection(whole)), key=lambda p: p.area, default=None)
    alt = max(polygons(face.buffer(16, single_sided=True).intersection(whole)), key=lambda p: p.area, default=None)
    bar = alt if bar is None or (alt is not None and alt.area > bar.area) else bar
    y0, fh = 13.6, 3.15
    y1 = y0+4.6
    pts = [q[1], q[2], q[3], q[4]]
    for a, b in zip(pts[:-1], pts[1:]):
        size, t = math.dist(a, b), unit(b-a)
        n = np.array([t[1], -t[0]])
        if n@(np.array([310, -395])-(a+b)/2) < 0:
            n = -n
        P = lambda s, d, h: (*(a+t*s+n*d), h)
        base = g.foot(a, b)
        # The ramp drops towards the tunnel mouth: solid base below the lobby.
        g.m["stone"].quad(P(0, 0, base-3), P(0, 0, y0), P(size, 0, y0), P(size, 0, base-3), wall)
        g.m["glass"].quad(P(0, -.6, y0), P(0, -.6, y1-.5), P(size, -.6, y1-.5), P(size, -.6, y0), "#33424a")
        k = max(2, round(size/3.9))
        for i in range(k+1):
            s = size*i/k
            g.beam(P(s, -.3, y0), P(s, -.3, y1), .45, wall, "stone")
            # Deep balconies between thin fins.
            g.m["stone"].quad(P(s, 0, y1), P(s, 0, y1+5*fh), P(s, -2, y1+5*fh), P(s, -2, y1), wall)
            g.beam(P(s, .02, y1), P(s, .02, y1+5*fh), .24, slab, "stone")
            if i < k:
                for j in range(5):
                    h = y1+j*fh
                    w = size/k
                    g.m["glass"].quad(P(s+.15, -1.9, h+.1), P(s+.15, -1.9, h+fh-.35), P(s+w-.15, -1.9, h+fh-.35), P(s+w-.15, -1.9, h+.1), dark)
                    if (i*5+j*3) % 4 == 0:
                        g.m["painted"].quad(P(s+.2, -1.85, h+.1), P(s+.2, -1.85, h+fh-.4), P(s+w*.45, -1.85, h+fh-.4), P(s+w*.45, -1.85, h+.1), "#cfc6b2")
                    g.m["metal"].quad(P(s+.1, -.1, h+.2), P(s+.1, -.1, h+1.), P(s+w-.1, -.1, h+1.), P(s+w-.1, -.1, h+.2), "#6b7376")
                    g.beam(P(s, -.05, h+1.05), P(s+w, -.05, h+1.05), .09, "#c9c4b6")
        for j in range(6):
            h = y1+j*fh
            g.beam(P(0, -.95, h-.02), P(size, -.95, h-.02), 2.2, slab, "stone", .42)
        g.beam(P(0, -.1, y1+5*fh+.5), P(size, -.1, y1+5*fh+.5), .5, slab, "stone", 1.1)
        # Penthouse behind a planted parapet.
        g.m["glass"].quad(P(1, -4.5, y1+5*fh), P(1, -4.5, y1+5*fh+3), P(size-1, -4.5, y1+5*fh+3), P(size-1, -4.5, y1+5*fh), "#42555e")
        g.beam(P(0, -5.5, y1+5*fh+3.2), P(size, -5.5, y1+5*fh+3.2), 4.2, slab, "stone", .5)
        for i in range(int(size/3)):
            g.lathe(P(3*i+1.5, -1.2, 0)[:2], [(1.1, y1+5*fh+.9), (.9, y1+5*fh+1.6), (0, y1+5*fh+1.9)], "#56753c", 5, "stone", i)
        # Green tinted canopy over the forecourt.
        far = 6.5 if n@(np.array([310, -395])-(a+b)/2) > 0 and b is not pts[-1] else 3.
        for i in range(k):
            s0, s1 = size*i/k, size*(i+1)/k
            c = P((s0+s1)/2, far, 0)[:2]
            if g.free(c, 1.):
                g.m["glass"].quad(P(s0, 0, y1-.5), P(s0, far, y1-.9), P(s1, far, y1-.9), P(s1, 0, y1-.5), "#5f9a8c")
                g.beam(P(s0, far, y1-.95), P(s1, far, y1-.95), .2, "#4a5a57", "metal", .5)
                g.beam(P(s0, 0, y1-.6), P(s0, far, y1-1), .12, "#4a5a57")
                if i % 2 == 0 and g.ground(c) > 11:
                    g.post(c, .14, g.ground(c)-.2, y1-1, "#c9c4b6", "metal", 8)
    if bar is not None:
        g.extrude(bar, y1, y1+5*fh, wall, "stone", "#c4bba8")
        g.extrude(g.grow(bar, -4.4), y1+5*fh, y1+5*fh+3.2, wall, "stone", "#cfc6b4")
    # South gables, blank and beige.
    top = y1+5*fh
    # Decks stepping to the sea above the road.
    rest = whole.difference(bar.buffer(.2)) if bar is not None else whole
    east = shp.Polygon([(318, -420), (420, -420), (420, -240), (335, -240), (322, -262), (345, -330), (352, -372)])
    sea = whole.intersection(east)
    for i, (inset, lo, hi) in enumerate(((0., 11.2, 14.4), (5., 14.4, 17.6), (10., 17.6, 20.8), (15., 20.8, 24.))):
        for p in polygons(sea.buffer(-inset, join_style="mitre").difference(bar.buffer(.3)) if bar is not None else sea):
            if p.area < 60:
                continue
            p = shp.orient_polygons(p.simplify(.4))
            core = g.grow(p, -1.6)
            g.under(p, lo, slab, "stone")
            for a, b, t, n, size in g.edges(core):
                g.m["glass"].face(a, b, lo, hi, dark)
                k = max(1, round(size/4))
                for s in range(k+1):
                    c = a+t*size*s/k
                    g.m["stone"].quad((*c, lo), (*c, hi), (*(c+n*1.5), hi), (*(c+n*1.5), lo), wall)
            for a, b, t, n, size in g.edges(p):
                g.m["stone"].face(a, b, lo-.4, lo+.95, slab)
                g.m["stone"].face(a, b, hi-.35, hi, slab)
            g.m["stone"].roof(p, hi, "#e4ddcd" if i < 3 else "#cbc2b0")
    # Pool of the north deck and its white cabanas.
    c = np.array([356., -371.])
    g.box(c, (.36, .93), 15, 5.4, 24, 24.35, "#efece2", "stone", "#2fa9bd")
    # Court roofs: two hexagons with white ribs.
    for x, z, r, h in ((320, -314, 16.5, 25.5), (305.5, -247, 15.5, 22.)):
        c = np.array([x, z], float)
        g.lathe(c, [(r+1, g.ground(c)-6), (r+1, h), (0, h+.02)], wall, 6)
        g.lathe(c, [(r+.4, h+.5), (r*.98, h+.9), (0, h+2.6)], "#cfc0a0", 6)
        for i in range(6):
            a0, a1 = i*math.pi/3, (i+1)*math.pi/3
            e = [np.array([math.cos(x), math.sin(x)]) for x in (a0, a1)]
            g.beam((*c, h+2.75), (*(c+e[0]*r*.97), h+1.), 1., "#f1ece0", "stone", .2)
            for k0 in (.45, .8):
                z0 = h+2.7-1.7*k0
                g.beam((*(c+e[0]*r*k0), z0), (*(c+e[1]*r*k0), z0), .8, "#f1ece0", "stone", .2)
    for i in range(5):
        p = np.array([322.+i*4, -388.+i*-1.])
        if g.free(p, 1.5):
            b = g.ground(p)
            g.post(p, .07, b, b+9, "#e9eaea", "metal", 6, .04)
            g.m["painted"].quad((*p, b+7.3), (*p, b+8.9), (p[0]+2.2, p[1]+.5, b+8.7), (p[0]+2.2, p[1]+.5, b+7.1), ("#cf2f33", "#f3f3ef", "#2f62b0")[i % 3])


def tunnel(g):
    """Road under the terraces: tiled land wall, lamps, columns to the sea."""
    land, sea = g.wall_d("R", True), g.wall_d("L")
    s0, s1 = 1522., 1899.
    n = round((s1-s0)/4)
    S = np.linspace(s0, s1, n+1)
    st, pa = g.m["stone"], g.m["painted"]
    rd = np.array([max(4.7, min(8.5, land(s))) for s in S])
    rd[S > 1875] = np.maximum(rd[S > 1875], 6.)
    ld = np.array([min(-6.4, max(-8.8, sea(s)-1.7)) for s in S])
    xy, y = [g.at(s) for s in S], np.array([g.level(s) for s in S])
    nn = [g.at(s, 1)-g.at(s) for s in S]
    P = lambda k, d, h: (*(xy[k]+nn[k]*d), y[k]+h)
    clear = 5.05
    # Deck level: hotel court and garden on the hill, terrace to the sea.
    hill = np.array([max(y[k]+6.3, min(18.6, g.ground(xy[k]+nn[k]*14))) for k in range(n+1)])
    foot = np.array([max(y[k]+6.2, min(13.5, max(g.ground(xy[k]-nn[k]*e) for e in (9, 12)))) for k in range(n+1)])
    smooth = lambda v: np.convolve(np.pad(v, 3, mode="edge"), np.ones(7)/7, "valid")
    hill, foot = smooth(hill), smooth(foot)
    opened = lambda s: 1572 < s < 1738 or 1838 < s < 1893
    for k in range(n):
        s, r0, r1, l0, l1 = S[k], rd[k], rd[k+1], ld[k], ld[k+1]
        q = lambda d0, d1, h0, h1, tt, m=st: m.quad(P(k, d0, h0), P(k, d1, h1), P(k+1, d1+(r1-r0 if d0 > 0 else l1-l0), h1), P(k+1, d0+(r1-r0 if d0 > 0 else l1-l0), h0), tt)
        door = k % 11 in (4, 5)
        # Land side: pale tiles with a black grid, duct band, concrete.
        q(r0, r0, -.3, 3.3, "#33383a" if door else "#dcd7c8")
        if not door:
            for h in (1.1, 2.2, 3.25):
                q(r0-.03, r0-.03, h, h+.06, "#2b2f30", pa)
            for u in (0, .33, .66):
                a = np.array(P(k, r0-.03, 0))*(1-u)+np.array(P(k+1, r1-.03, 0))*u
                b = a+(np.array(P(k+1, r1-.03, 0))-np.array(P(k, r0-.03, 0)))*.015
                pa.face(a[:2], b[:2], a[2], a[2]+3.3, "#2b2f30")
        else:
            q(r0-.05, r0-.05, 2.9, 3.35, "#3d5d9c" if k % 22 < 11 else "#b9a03c", pa)
        q(r0, r0-.35, 3.3, 3.5, "#8b8d8a")
        q(r0-.35, r0-.35, 3.5, 4.1, "#8b8d8a")
        q(r0-.35, r0, 4.1, 4.2, "#8b8d8a")
        q(r0, r0, 4.2, clear, "#8f8a7e")
        for u, tt in ((.2, "#fff6e0"), (.7, "#ffd08a")):
            a, b = [np.array(P(k, r0-.75, 4.35))*(1-w)+np.array(P(k+1, r1-.75, 4.35))*w for w in (u, u+.2)]
            g.beam(a, b, .42, tt, "lamp", .16)
        # Sea side.
        if opened(s):
            q(l0, l0, -.4, .25, "#a9a496")
            c = np.array(P(k, l0, 0))
            g.beam((*c[:2], c[2]-2.5), (*c[:2], c[2]+clear), .7, "#b9b3a4", "stone")
            q(l0, l0, clear-.6, clear, "#a9a496")
            g.beam(P(k, l0, .95), P(k+1, l1, .95), .08, "#b4babc")
        else:
            q(l0, l0, -.4, 1.2, "#8f8b80")
            q(l0, l0, 1.2, clear, "#b3aea0")
        st.quad(P(k, l0, clear), P(k, r0, clear), P(k+1, r1, clear), P(k+1, l1, clear), "#7a776f")
        if k % 3 == 0:
            g.beam(P(k, l0, clear-.12), P(k, r0, clear-.12), .5, "#6f6c65", "stone", .24)
        # Cover: lawn or paving from the terrace edge up to the hill.
        garden = s > 1712
        tt = "#6f8250" if garden else "#cdc1a8"
        A, B = (*P(k, l0-2.2, 0)[:2], foot[k]), (*P(k+1, l1-2.2, 0)[:2], foot[k+1])
        C, D = (*P(k, r0+5.5, 0)[:2], hill[k]), (*P(k+1, r1+5.5, 0)[:2], hill[k+1])
        M0, M1 = (*P(k, 1.5, 0)[:2], foot[k]*.55+hill[k]*.45), (*P(k+1, 1.5, 0)[:2], foot[k+1]*.55+hill[k+1]*.45)
        st.quad(A, M0, M1, B, tt)
        st.quad(M0, C, D, M1, tt)
        low = clear-.0
        st.quad((*A[:2], y[k]+low-.5), A, B, (*B[:2], y[k+1]+low-.5), "#d6cbb4")
        st.quad((*A[:2], y[k]+low-.5), P(k, l0, clear), P(k+1, l1, clear), (*B[:2], y[k+1]+low-.5), "#a9a496")
        g.beam((*A[:2], A[2]+.5), (*B[:2], B[2]+.5), .35, "#e2d8c3", "stone", 1.1)
        if garden and k % 2 == 0:
            rng = np.random.default_rng(k)
            c = np.array(M0[:2])+(np.array(C[:2])-M0[:2])*rng.uniform(.1, .8)
            r = rng.uniform(1.4, 2.6)
            h = M0[2]*.6+C[2]*.4
            g.lathe(c, [(r*.8, h-.8), (r, h+.9), (r*.6, h+2.), (0, h+2.4)], ("#4a6634", "#587541", "#41592d")[k % 3], 7, "stone", k)
    # Portals.
    for k, wide, tt in ((0, 9., "#8f2430"), (n, 8., "#22262b")):
        d0, d1 = ld[k], rd[k]
        a, b = np.array(P(k, d0-2.2, 0)), np.array(P(k, d1+5.5, 0))
        t = unit(b[:2]-a[:2])
        e = np.array([-t[1], t[0]])
        c = g.at(S[k]+(-6 if k == 0 else 6))
        if e@(c-a[:2]) < 0:
            e = -e
        hi = [foot[k]+.9, hill[k]+.9]
        for (u, v, h) in ((d0-2.2, d0, None), (d1, d1+5.5, None)):
            z = [foot[k]+.9, hill[k]+.9] if False else [max(y[k]+clear+1.2, foot[k]+1), max(y[k]+clear+1.2, hill[k]+1)][0 if u < 0 else 1]
            p, q = np.array(P(k, u, 0))[:2]+e*.05, np.array(P(k, v, 0))[:2]+e*.05
            st.face(p, q, y[k]-3, z, "#d2c6ad")
        p, q = np.array(P(k, d0, 0))[:2]+e*.05, np.array(P(k, d1, 0))[:2]+e*.05
        st.face(p, q, y[k]+clear-.02, max(y[k]+clear+1.2, (foot[k]+hill[k])/2+1), "#d2c6ad")
        m = (p+q)/2+e*.2
        w = min(wide, abs(d1-d0)-1)
        g.box(m, t, w+.4, .3, y[k]+clear+.12, y[k]+clear+1.75, tt)
        A, B = m-t*w/2+e*.2, m+t*w/2+e*.2
        if (np.array([(B-A)[1], -(B-A)[0]]))@e < 0:
            A, B = B, A
        g.sign("MONTE-CARLO" if k == 0 else "OVERCUT", A, B, y[k]+clear+.3, y[k]+clear+1.6, tt, "#f4f0e2")


def star(g):
    """White planted terraces over the tunnel exit (Monte Carlo Star)."""
    q = g.survey.points(g.find("Monte Carlo Star")[0])
    whole = shp.make_valid(shp.Polygon(q))
    edge = shp.LineString([q[14], q[15], q[16], q[18], q[19]])
    band = max(polygons(edge.buffer(24, cap_style="flat").intersection(whole)), key=lambda p: p.area)
    keep = g.site.lane(3.4)
    for j in range(6):
        lo, hi = 4.4+j*3.3, 4.4+(j+1)*3.3
        p = band.buffer(-.01-j*2.6, join_style="mitre")
        if lo < 12.:
            p = p.difference(keep)
        for p in polygons(p):
            if p.area < 40:
                continue
            p = shp.orient_polygons(p.simplify(.4))
            core = g.grow(p, -1.5)
            for a, b, t, n, size in g.edges(core):
                g.m["glass"].face(a, b, lo if j else g.foot(a, b), hi, "#46545a")
                for s in range(max(1, round(size/5))+1):
                    c = a+t*min(size, s*5)
                    g.m["stone"].quad((*c, lo), (*c, hi), (*(c+n*1.4), hi), (*(c+n*1.4), lo), "#efece2")
            for a, b, t, n, size in g.edges(p):
                g.m["stone"].face(a, b, hi-.35, hi+.95, "#f3f0e7")
                g.m["stone"].face(b-n*.35, a-n*.35, hi, hi+.95, "#e6e2d6")
                for s in np.arange(1.5, size-1, 4.4):
                    g.lathe(a+t*s-n*.9, [(.75, hi+.6), (.8, hi+1.2), (0, hi+1.6)], "#5d7d42", 5, "stone", s)
            g.m["stone"].roof(p, hi, "#c9bda6")
            g.under(p, hi-.35, "#e9e5da", "stone")


def auditorium(g):
    """Congress centre with the enamelled hexagon roof."""
    item = g.find("Auditorium Rainier III")[0]
    p = shp.orient_polygons(g.plan(item))
    lane = g.site.lane(3.2)
    top = 12.4
    p = max(polygons(p.difference(lane)), key=lambda x: x.area)
    for a, b, t, n, size in g.edges(p):
        base = min(g.foot(a, b), -1)
        g.m["stone"].face(a, b, base, top-3.6, "#cfc3aa")
        g.m["glass"].face(a-n*1.6, b-n*1.6, top-3.7, top, "#3c4a50")
        g.m["stone"].quad((*a, top-3.6), (*b, top-3.6), (*(b-n*1.7), top-3.6), (*(a-n*1.7), top-3.6), "#bdb196")
        for s in np.arange(0, size, 5.):
            g.beam((*(a+t*s-n*.3), top-3.6), (*(a+t*s-n*.3), top), .5, "#dcd0b8", "stone")
        g.m["stone"].face(a, b, top-.6, top+1., "#e0d5bd")
    g.m["stone"].roof(p, top, "#cdbfa6")
    g.under(p, top-.6, "#cfc3aa", "stone")
    # Rhombic bands seen on the orthophoto: warm to the west, blue to the sea.
    c, r = np.array([303.5, -174.]), 25.5
    west = ("#4f8a4a", "#d98f3a", "#d9542f", "#c8402c", "#a63a54", "#5f4c8f")
    east = ("#bfe0de", "#7fb4d6", "#5f8fd0", "#4c6fc4", "#4659ad", "#3f4b93")
    for i in range(6):
        a0, a1 = i*math.pi/3, (i+1)*math.pi/3
        e0, e1 = [np.array([math.cos(x), math.sin(x)]) for x in (a0, a1)]
        rows = np.linspace(1, .1, 7)
        for j in range(6):
            o, n0 = rows[j], rows[j+1]
            tt = (west if math.cos((a0+a1)/2) < -.1 else east)[j] if abs(math.cos((a0+a1)/2)) > .1 else (west if j % 2 else east)[j]
            h = top+.35+.9*(1-o)
            h1 = top+.35+.9*(1-n0)
            g.m["painted"].quad((*(c+e0*r*o), h), (*(c+e0*r*n0), h1), (*(c+e1*r*n0), h1), (*(c+e1*r*o), h), tt)
        g.beam((*(c+e0*r), top+.2), (*(c+e1*r), top+.2), .6, "#e9e2d2", "stone", .5)
    g.lathe(c, [(2.6, top+1.25), (2.6, top+1.6), (0, top+1.6)], "#2c2a3a", 6)
    # Sea terrace and rock armour.
    for a, b, t, n, size in g.edges(p):
        if n@np.array([.8, .35]) > .5:
            for s in np.arange(2, size, 5.):
                g.box(a+t*s+n*6, (n+t)/1.42, 3.4, 2.6, WATER-1, WATER+1.1+.5*((int(s)*7) % 3), "#a9a498", "stone")


def chicane(g):
    """White block along the braking zone: marble base, thick round balconies."""
    p = shp.orient_polygons(g.plan(g.find("White building")[0]).simplify(.35))
    wall, glass, soffit = "#f3f0e8", "#8fcfc9", "#5b3a28"
    y, first, fh, floors = 3.3, 8.2, 3.35, 6
    y1 = y+first
    core = g.grow(p, -1.9)
    for a, b, t, n, size in g.edges(p):
        base, near = g.foot(a, b), g.seen(a, b)
        if not near or size < 3:
            g.m["stone"].face(a, b, base, y1, "#a9afb3")
            continue
        g.m["stone"].face(a, b, base, y, "#9aa1a6")
        g.arcade(a, b, y, y1, 6., 2.9, y1-1.5, "#aab0b4", "#1d2428", None, .5, 6)
        for j in range(1, 15, 2):
            h = y+j*.52
            k = max(1, round(size/6.))
            u = 0.
            for i in range(k+1):
                e = size*(i+.5)/k-1.5 if i < k else size
                g.m["stone"].face(a+t*u+n*.03, a+t*e+n*.03, h, h+.26, "#d9dcdc")
                u = e+3.
        k = max(1, round(size/6.))
        for i in range(k):
            c = a+t*size*(i+.5)/k
            # Iron rosette in the arch, porthole on the pier.
            for x in np.linspace(0, math.pi, 7)[:-1]:
                e = t*1.25*math.cos(x)
                g.beam((*(c-e-n*.3), y1-3-1.25*math.sin(x)), (*(c+e-n*.3), y1-3+1.25*math.sin(x)), .07, "#c9cccb")
            if i:
                c = a+t*size*i/k+n*.06
                e = np.linspace(0, 2*math.pi, 13)
                for r, tt, o in ((.75, "#eceae3", 0), (.55, "#1d2428", .04)):
                    g.m["painted"].add([(*(c+n*o), y1-2)]+[(*(c+n*o+t*r*math.cos(x)), y1-2+r*math.sin(x)) for x in e], [z for m in range(12) for z in (0, m+1, m+2)], tt)
    for a, b, t, n, size in g.edges(core):
        near = g.seen(a, b)
        g.m["glass"].face(a, b, y1, y1+floors*fh, "#4d5b60")
        for i in range(max(1, round(size/(6 if near else 12)))+1):
            k = max(1, round(size/(6 if near else 12)))
            c = a+t*size*i/k
            g.m["stone"].face(c-t*.9, c+t*.9, y1, y1+floors*fh, wall)
    for j in range(floors+1):
        h = y1+j*fh
        o = p if j else g.grow(p, .5)
        # Three courses make the thick rounded edge.
        rows = ((g.grow(o, -.12), h-.55, h-.3), (g.grow(o, .1), h-.3, h+.3), (o, h+.3, h+(.95 if j < floors else .5)))
        for r, lo, hi in rows:
            g.extrude(r, lo, hi, wall, "stone")
        g.under(o, h-.55, soffit, "painted")
        g.m["stone"].roof(o, h, "#d9d3c4")
        if 0 < j < floors:
            for a, b, t, n, size in g.edges(g.grow(o, -.1)):
                if g.seen(a, b, 60):
                    g.beam((*a, h+1.15), (*b, h+1.15), .07, "#b9bfc0")
    # Turquoise half round bays between the balconies.
    for a, b, t, n, size in g.edges(p):
        if size > 9 and g.seen(a, b):
            k = max(1, round(size/13.))
            for i in range(k):
                c = a+t*size*(i+.5)/k-n*.5
                x = math.atan2(n[1], n[0])
                g.lathe(c, [(1.7, y1), (1.7, y1+floors*fh)], glass, 8, "glass", 0, (x-1.7, x+1.7))
                for j in range(floors+1):
                    h = y1+j*fh
                    g.lathe(c, [(1.75, h-.6), (2.05, h-.5), (2.05, h+.3), (1.75, h+.42)], wall, 8, "stone", 0, (x-1.7, x+1.7))
    top = y1+floors*fh
    g.extrude(g.grow(p, -4), top, top+3, wall, "stone", "#d6cfbf")
    for x, z in ((80, -100), (98, -104), (112, -112)):
        if p.contains(shp.Point(x, z)):
            g.box((x, z), (1, .25), 5, 4, top+3, top+5, "#d9d5ca")


def yacht_club(g):
    """Liner of long decks with a rounded bow over the harbour."""
    p = shp.orient_polygons(g.plan(g.find("Yacht Club de Monaco")[0]))
    c, u, v, long, deep = g.axes(p)
    if u[0] > 0:
        u = -u                                  # towards the bow
    v = np.array([-u[1], u[0]])
    if v[1] < 0:
        v = -v                                  # towards the harbour
    base = 3.2
    white = "#f3f3f0"
    P = lambda s, d: c+u*s+v*d
    def hull(stern, bow, half, r):
        a = np.linspace(-math.pi/2, math.pi/2, 9)
        return shp.Polygon([P(stern, -half), *[P(bow-r+r*math.cos(x), half*math.sin(x)) for x in a], P(stern, half)])
    rows = [(-long/2, long/2, deep*.46), (-long/2+4, long/2-3, deep*.44), (-long/2+16, long/2-7, deep*.41), (-long/2+30, long/2-13, deep*.36), (-long/2+46, long/2-22, deep*.3)]
    for j, (s, b, half) in enumerate(rows):
        lo, hi = base+j*3.7, base+(j+1)*3.7
        core = hull(s+2.4, b-3.2, half-2.3, 9)
        low = -2.2 if j == 0 else lo
        for a, d, t, n, size in g.edges(core):
            g.m["glass"].face(a, d, low, hi, "#5e7682")
            k = max(1, round(size/4.5))
            for i in range(k):
                e = a+t*size*i/k+n*.05
                g.m["painted"].face(e-t*.08, e+t*.08, low, hi, "#dfe3e2")
        slab = hull(s, b, half, 12)
        g.extrude(slab, hi-.42, hi, white, "painted", "#a8845f" if j < 4 else "#e4e2da", True)
        for a, d, t, n, size in g.edges(g.grow(slab, -.25)):
            if j < 4:
                g.m["glass"].face(a, d, hi+.1, hi+1., "#a9c1c8")
                g.beam((*a, hi+1.05), (*d, hi+1.05), .08, white, "painted")
            k = max(1, round(size/6))
            for i in range(k):
                e = a+t*size*i/k
                g.beam((*e, low if j else -2.2), (*e, hi-.4), .16, white, "painted")
    top = base+5*3.7
    # Two masts tied by cables.
    for s in (18, 34):
        for d in (-1.8, 1.8):
            g.beam((*P(s, d), top-.2), (*P(s, d*.25), top+24), .3, white, "painted")
        for h in range(5, 24, 5):
            g.beam((*P(s, -1.7*(1-h/32)), top+h), (*P(s, 1.7*(1-h/32)), top+h), .14, white, "painted")
        for e in (-26, 26):
            g.beam((*P(s, 0), top+23.6), (*P(s+e, 0), top), .06, "#d3d7d7")
    g.beam((*P(18, 0), top+22), (*P(34, 0), top+22), .1, "#d3d7d7")
    g.box(P(-6, 0), u, 22, 8, top, top+2.8, white)
    for i in range(6):
        g.parasol(P(-40-4*i, 3 if i % 2 else -3), base+4*3.7 if False else base+3*3.7, "#f3f3f0", 2.)


# -- port -----------------------------------------------------------------------
def rascasse(g):
    p = g.plan(g.find("La Rascasse")[-1])
    c, u, v, long, deep = g.axes(p)
    if u[0] < 0:
        u = -u                                  # towards the harbour
    v = np.array([-u[1], u[0]])                 # south, towards the hill road
    y = g.ground(c)
    lo = y-1.
    wall, blue, red = "#dcc49a", "#1f6fb0", "#b3262c"
    q = np.asarray(shp.orient_polygons(p).exterior.coords)[:, :2]
    for a, b in zip(q[:-1], q[1:]):
        t = unit(b-a)
        n = np.array([t[1], -t[0]])
        size = math.dist(a, b)
        g.m["stone"].face(a, b, lo, y+.3, "#b9a684")
        g.arcade(a, b, y+.3, y+3.4, 4.1, 2.5, y+3., wall, "#262d33", "#2a3445", .3, 5, .6)
        g.skin(a, b, y+3.4, y+6.4, 1, wall, "#30383d", 4.1, .4, .56, .24, .25, "#2a3445")
        # Race week panels on the terrace edge.
        g.m["painted"].face(a+n*.45, b+n*.45, y+3.3, y+4.25, blue)
        g.beam((*(a+n*.45), y+4.3), (*(b+n*.45), y+4.3), .1, "#d9dcdc")
    g.cornice(p, y+6.3, .5, .25, "#e9dcbf")
    g.hip(c-u*1.5, u, long-3, deep, y+6.5, y+9., "#b5694a", None, .7)
    for i in range(4):
        w = c+u*(1.5+i*1.9)
        for s in (-1, 1):
            a, b = w+v*s*1.4, w+v*s*3.6
            g.m["glass"].quad((*(a-u*.8), y+8.46), (*(a+u*.8), y+8.46), (*(b+u*.8), y+7.55), (*(b-u*.8), y+7.55), "#1f2c3d")
    # Rounded terrace at the harbour end under a steel awning.
    e = c+u*(long/2-.2)
    x = math.atan2(u[1], u[0])
    r = 4.4
    if g.free(e+u*r, .3):
        g.lathe(e, [(r, lo), (r, y+3.3)], wall, 10, "stone", 0, (x-1.57, x+1.57))
        g.lathe(e, [(r+.05, y+.8), (r+.05, y+2.7)], "#262d33", 10, "glass", 0, (x-1.4, x+1.4))
        g.lathe(e, [(0, y+3.3), (r, y+3.3)], "#a89a80", 10, "stone", 0, (x-1.57, x+1.57))
        g.lathe(e, [(r+.1, y+3.25), (r+.1, y+4.25)], red, 10, "painted", 0, (x-1.57, x+1.57))
        g.lathe(e, [(0, y+6.6), (r+.4, y+6.3), (r+.4, y+6.5), (0, y+6.85)], "#3a4145", 10, "metal", 0, (x-1.57, x+1.57))
        for a in (-1.4, -.7, 0, .7, 1.4):
            w = e+np.array([math.cos(x+a), math.sin(x+a)])*(r-.1)
            g.beam((*w, y+3.3), (*w, y+6.4), .14, "#3a4145")
    a, b = q[0], q[1]
    for a, b in zip(q[:-1], q[1:]):
        if math.dist(a, b) > 15:
            t = unit(b-a)
            n = np.array([t[1], -t[0]])
            m = (a+b)/2+n*.5
            g.sign("LA RASCASSE", m-t*4.5, m+t*4.5, y+3.4, y+4.2, blue, "#f4f3ee")
    # The jazz age car and its driver on the lawn of Noghes, and the port bronzes.
    racer(g, np.array([-254.4, 474.2]), unit([.93, -.37]), "#3d3d38", 3.7)
    racer(g, np.array([-328.3, -3.8]), unit([.1, -1]), "#3d3d38", 3.4)
    c = np.array([-270.9, 231.8])
    b = g.ground(c)
    g.box(c, (1, 0), 1.7, 1.7, b-.4, b+1.5, "#d9d2c2", "stone")
    man(g, c, b+1.5, "#454b45", 1.75, True, unit([-1, -.2]))


def man(g, c, y, tint, k=1., arms=False, look=(1, 0)):
    c, d = np.asarray(c, float), np.asarray(look, float)
    e = np.array([-d[1], d[0]])
    for s in (-1, 1):
        g.beam((*(c+e*s*.12*k), y), (*(c+e*s*.1*k), y+.85*k), .15*k, tint)
        w = c+e*s*(.85 if arms else .3)*k
        g.beam((*(c+e*s*.2*k), y+1.4*k), (*w, y+(1.55 if arms else .85)*k), .11*k, tint)
    g.lathe(c, [(.17*k, y+.8*k), (.2*k, y+1.2*k), (.24*k, y+1.42*k), (.08*k, y+1.5*k), (.08*k, y+1.56*k), (.12*k, y+1.68*k), (0, y+1.82*k)], tint, 7, "metal")


def racer(g, c, u, tint, long):
    """Open wheel car of the first races in bronze."""
    y = g.ground(c)
    v = np.array([-u[1], u[0]])
    g.box(c, u, long+1, 2.2, y-.2, y+.35, "#cfc5b0", "stone")
    y += .4
    rows = ((-.5, .05, .3), (-.38, .3, .55), (-.15, .42, .62), (.1, .38, .6), (.42, .3, .5), (.5, .22, .42))
    for (a, r, h), (b, s, k) in zip(rows[:-1], rows[1:]):
        g.m["metal"].beam((*(c+u*a*long), y+h*.75), (*(c+u*b*long), y+k*.75), r+s, tint)
    for a in (-.3, .33):
        for s in (-.72, .72):
            w = c+u*a*long+v*s
            e = np.linspace(0, 2*math.pi, 11)
            for i in range(10):
                p = [(*(w+v*o+u*.36*math.cos(x)), y+.36+.36*math.sin(x)) for x, o in ((e[i], -.08), (e[i], .08), (e[i+1], .08), (e[i+1], -.08))]
                g.m["metal"].quad(*p, tint)
                g.m["metal"].add(((*w, y+.36), p[1], p[2]), (0, 1, 2), tint)
    man(g, c-u*.1*long+v*1.05, y-.05, tint, 1., False, v)


def pool(g):
    p = shp.orient_polygons(g.plan(g.find("Pool")[0]))
    p = max(polygons(p.difference(g.keep.buffer(.7))), key=lambda x: x.area)
    q = g.survey.points(g.find("Pool")[0])
    u = unit(q[4]-q[0])
    v = np.array([-u[1], u[0]])                # west
    if v[0] > 0:
        v = -v
    c = np.array([-303.6, 236.])
    y = -1.1
    rect = lambda c, a, b: shp.Polygon([c+u*a/2*i+v*b/2*j for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    tank = rect(c, 50, 19)
    g.extrude(p.difference(tank), -3.4, y, "#efeade", "stone", "#e6dfcd")
    g.m["glass"].roof(tank, y-.28, "#25b3c8")
    for i in range(1, 8):
        w = c+v*(i-4)*2.4
        g.m["painted"].quad((*(w-u*24-v*.12), y-.24), (*(w-u*24+v*.12), y-.24), (*(w+u*24+v*.12), y-.24), (*(w+u*24-v*.12), y-.24), "#1b7f9c")
    g.balus(p.exterior.interpolate(0).coords[0], p.exterior.interpolate(.01).coords[0], y, "#efeade") if False else None
    for a, b, t, n, size in g.edges(g.grow(p, -.3)):
        if size > 4:
            g.rail(a, b, y, "#e9ebea", 1.05, 2.6)
    # Changing pavilions on the north and boulevard sides.
    for m, a, b in ((c-u*36, 5, 24), (c+v*13.4+u*2, 52, 3.4)):
        box = rect(m, a, b).intersection(g.grow(p, -.4))
        for w in polygons(box):
            for e0, e1, t, n, size in g.edges(w):
                g.skin(e0, e1, y, y+3.1, 1, "#f0ece1", "#54727e", 3.2, .55, .6, .2, .15, near=size > 4)
            g.m["stone"].roof(w, y+3.1, "#e9e4d6")
            g.cornice(w, y+3., .6, .25, "#f3f0e7")
    # Diving tower and the double spiral slide.
    w = c+u*29.5
    g.box(w, u, 2.4, 3.2, y, y+10, "#ece7da", "stone")
    for h, l in ((3, 4.5), (5, 5.5), (10, 6.5)):
        g.box(w-u*l/2, u, l, 2.2, y+h-.25, y+h, "#f3f0e7", "stone")
        g.rail(w-u*l+v*1.05, w+v*1.05, y+h, "#e9ebea", 1., 1.6)
        g.rail(w-u*l-v*1.05, w-v*1.05, y+h, "#e9ebea", 1., 1.6)
    for s in (0, math.pi):
        m = c+u*28-v*9
        x = np.linspace(0, 3.4*math.pi, 21)
        pts = [(*(m+u*2.6*math.cos(a+s)+v*2.6*math.sin(a+s)), y+6.5*(1-i/20)+.4) for i, a in enumerate(x)]
        for a, b in zip(pts[:-1], pts[1:]):
            g.beam(a, b, .9, "#f7f7f5", "painted", .3)
        g.post(m, .25, y, y+7, "#e9ebea", "metal", 8)
    rng = np.random.default_rng(5)
    for i in range(16):
        w = c-v*(12.5+3*(i % 2))+u*(-24+i*3)
        if p.buffer(-1.6).contains(shp.Point(w)):
            g.parasol(w, y, "#f3efe2" if i % 3 else "#3f8fb0", 1.4)
            g.box(w+u*1.2, v, 1.9, .65, y+.25, y+.35, "#f3f3f0")
    # A stair to the boulevard deck.


def promenade(g):
    """Restaurants under the pit promenade and the umbrella pines."""
    q = g.survey.points(g.find("Restaurants under")[0])
    face, back = q[:9], q[:8:-1]
    # The promenade above them is the back of the boxes in the race data.
    clear = g.site.pit.clear_of_crews(back)
    face, back = face+clear-back, clear
    top_at = lambda p: max(-.4, g.ground(p)+.4)
    for i in range(8):
        a, b = face[i], face[i+1]
        c, d = back[i], back[i+1]
        t = unit(b-a)
        n = np.array([t[1], -t[0]])
        if n@((a+b)/2-(c+d)/2) < 0:
            n = -n
        lo, hi = g.foot(a, b), .75
        if not all(g.free(a+(b-a)*s, .2) for s in (.05, .5, .95)):
            continue
        A, B = (b, a) if np.array([t[1], -t[0]])@n < 0 else (a, b)
        g.arcade(A, B, lo, hi, 5.4, 4.3, hi-.75, "#d6d0c1", "#20262a", "#e6e0d2", .7, 6, .35, near=True)
        g.m["stone"].quad((*a, hi), (*c, hi), (*d, hi), (*b, hi), "#b8a08c")
        g.beam((*a, hi+.35), (*b, hi+.35), .4, "#d6d0c1", "stone", .7)
        for s in np.arange(2, math.dist(a, b)-1, 4.6):
            w = a+t*s+n*1.9
            if g.free(w, 1.75):
                h = g.ground(w)
                g.parasol(w, h, "#e9dcc0", 1.5)
                g.box(w+t*1.9, t, 1.3, .5, h, h+.8, "#4c6a35", "stone")
    g.sign("PORT HERCULE", *(lambda a, b: (a+(b-a)*.2, a+(b-a)*.8))(*[p+np.array([.35, -.2]) for p in (face[3], face[2])]), -.35, .35, "#d6d0c1", "#3a3a36")
    stands = [shp.make_valid(g.plan(v)) for v in g.items if v["kind"] == "grandstand"]
    block = shp.union_all(stands+[g.plan(g.find("Pit building")[0]).buffer(.4)])
    k = 0
    for s in (*np.arange(3056, 3262, 8.6), *np.arange(44, 160, 9.5)):
        for d in ((9.6,) if s > 3000 else (7.6, 9.)):
            p = g.at(s+((k*37) % 5-2)*.5, d)
            if g.free(p, .5) and not block.buffer(.5).contains(shp.Point(p)):
                g.pine(p, 9.+(k*13 % 5)*.35, 4.6, k)
                b = g.ground(p)
                g.box(p, unit(g.at(s+1)-g.at(s-1)), 2.4, 1.6, b-.2, b+.5, "#b9b1a0", "stone", "#6b5a45")
                k += 1
                break
    # Pines on the harbour terrace inside Sainte-Devote.
    for i, p in enumerate(((-311, -13), (-318, -17), (-338, -20))):
        if g.free(p, 1.):
            g.pine(p, 10., 5.6, 60+i)
    for p in ((-263.6, 467.4), (-262.2, 465.8)):
        if g.free(p, .9):
            b = g.ground(p)
            g.lathe(p, [(.7, b), (.95, b+2.5), (.8, b+7), (0, b+10)], "#33502c", 8)


def harbour(g):
    """Piers and moored boats read on the 2023 orthophoto, race week density."""
    con = "#b9b3a6"
    def pier(a, b, w, h=1.5, tint=con):
        a, b = np.asarray(a, float), np.asarray(b, float)
        g.box((a+b)/2, unit(b-a), math.dist(a, b), w, WATER-.6, WATER+h, tint, "stone")
    pier((-100, -22), (-78, 96), 5)
    pier((94, 42), (124, -80+160), 1) if False else None
    pier((90, -38), (112, 84), 11, 2.2)
    g.lathe((113, 88), [(13, WATER-.6), (13, WATER+2.2), (0, WATER+2.2)], con, 8, "stone", .4)
    g.lathe((113, 88), [(3.2, WATER+2.2), (2.6, WATER+8.4), (3., WATER+8.6), (3., WATER+9.2), (0, WATER+11)], "#efe9da", 10)
    pier((277, -90), (331, 44), 11, 2.4)
    pier((-62, 280), (-24, 420), 3.4, .9)
    pier((-14, 292), (30, 414), 3.4, .9)
    pier((46, 306), (72, 392), 3.4, .9)
    # White breakwater arm with the big berths.
    pier((112, 200), (134, 330), 12, 2.2)
    navy = ("#f3f4f2", "#f3f4f2", "#1e2a40", "#e9ece9", "#33404a")
    rng = np.random.default_rng(158)
    count = 0
    def row(a, b, u, n, long, decks, fine=True, jitter=.12, sails=0):
        nonlocal count
        a, b = np.asarray(a, float), np.asarray(b, float)
        for i in range(n):
            p = a+(b-a)*(i+.5)/n
            l = long*rng.uniform(1-jitter, 1+jitter)
            gap = math.dist(a, b)/n
            if sails and i % sails == 1:
                g.sail(p, u, l, i)
            else:
                g.yacht(p, u, l, min(gap*.8, max(2.6, l*.21)), navy[int(rng.integers(5))] if l > 13 else "#f2f3f1", decks, i, fine)
            count += 1
    # Quay of the back straight: superyachts, then twenty to thirty metres.
    row((-154, -13), (-104, -20.5), (.13, 1), 4, 54, 3)
    row((-250, -2.5), (-190, -9.5), (.08, 1), 8, 27, 2)
    row((-292, 21), (-266, 1), (.72, .75), 5, 19, 2)
    row((-311, 118), (-301, 42), (.99, .08), 11, 14, 1)
    row((-95, -14), (-76, 92), (.98, -.12), 14, 24, 2, True, .1)
    row((-106, 40), (-86, 96), (-.98, .16), 6, 17, 1, False, .1, 3)
    # Pier of the club, both hands.
    row((83, -32), (100, 60), (-.98, .1), 10, 27, 2)
    row((97.5, -36), (117.5, 58), (.98, -.1), 11, 28, 2)
    row((150, -58), (240, -84), (.25, .97), 9, 18, 2, True, .2)
    row((278, -20), (315, 40), (-.95, .3), 8, 27, 2, False)
    # Pontoons in front of the pool and grandstand T.
    row((-268, 72), (-249, 200), (.98, -.12), 22, 7.5, 1, False, .15, 6)
    row((-227, 78), (-207, 178), (-.98, .14), 16, 11, 1, False, .15, 5)
    row((-224, 72), (-202, 190), (.98, -.14), 11, 26, 2, True, .25)
    row((-197, 208), (-180, 338), (.98, -.14), 13, 24, 2, True, .25)
    row((-205, 212), (-187, 338), (-.98, .14), 18, 9.5, 1, False, .15, 5)
    row((-250, 250), (-228, 352), (.98, -.16), 18, 7.5, 1, False, .15, 6)
    row((-60, 282), (-23, 418), (.96, -.26), 15, 14, 1, False, .15, 4)
    row((-65, 282), (-28, 418), (-.96, .26), 15, 15, 1, False, .15, 4)
    row((-12, 294), (31, 410), (.94, -.33), 13, 14, 1, False, .15, 5)
    row((-17, 296), (26, 412), (-.94, .33), 13, 14, 1, False, .15, 5)
    row((105, 206), (124, 300), (-.98, .15), 9, 22, 2, False)
    for p, u, l in (((230, 262), (.55, -.83), 86), ((205, 250), (.5, -.86), 62), ((214, 278), (.6, -.8), 48)):
        g.yacht(p, u, l, l*.17, "#f1f2f0", 3)
        count += 1
    return count


# -- fronts of the course ---------------------------------------------------------
def fronts(g):
    """Measured buildings along the course, each with its own order."""
    def block(name, y=None, floors=None, first=None, roof=None, top="flat", **k):
        item = g.find(name)[0]
        p = shp.orient_polygons(g.plan(item).simplify(.3))
        wall, glass = tone(item, "wall", "#e0d2b4"), tone(item, "glass", "#4c585c")
        floors = floors or int(item.get("floors") or 4)
        high = float(item["height"])
        feet = [g.foot(a, b) for a, b, *_ in g.edges(p)]
        lo = y if y is not None else float(np.quantile([g.ground(q) for q in np.asarray(p.exterior.coords)[:, :2]], .3))
        hi = max(lo+high, *[min(lo+high+4, f+1.5) for f in feet])
        trim = tone(item, "trim", "#efe6d2")
        ground = first or 0.
        for a, b, t, n, size in g.edges(p):
            base = g.foot(a, b)
            near = g.seen(a, b)
            if base < lo:
                g.m["stone"].face(a, b, base, lo, k.get("plinth", wall))
            s = lo
            if ground and near and size > 3:
                g.arcade(a, b, lo, lo+ground, k.get("bay", 4.), k.get("door", 2.6), lo+ground-.7, wall, "#2a3236", trim, .4, 5, k.get("flat", .8), near=True)
                g.beam((*(a+n*.08), lo+ground), (*(b+n*.08), lo+ground), .4, trim, "stone", .3)
                s = lo+ground
            g.skin(a, b, s, hi, max(1, floors-(1 if s > lo else 0)), wall, glass, k.get("bay", 4.), k.get("w", .4), k.get("h", .62), k.get("sill", .16), .26, trim, k.get("hood", False), near=near, blind=k.get("blind"))
            if near and k.get("balcony") and size > 4:
                fh = (hi-s)/max(1, floors-(1 if s > lo else 0))
                m = max(1, round(size/k.get("bay", 4.)))
                for j in range(1 if s == lo else 0, floors-(1 if s > lo else 0)):
                    h = s+fh*j+.12
                    if k["balcony"] == "long":
                        if g.free((a+b)/2+n*1.2, .1):
                            g.box((a+b)/2+n*.6, t, size-.4, 1.2, h-.2, h, trim, "stone")
                            g.m["stone" if k.get("rail") == "solid" else "glass"].face(a+n*1.15+t*.2, b+n*1.15-t*.2, h, h+.95, k.get("tint", "#a8bcc0"))
                            g.beam((*(a+n*1.15+t*.2), h+1.), (*(b+n*1.15-t*.2), h+1.), .09, "#d5d8d5")
                    else:
                        for i in range(m):
                            if (i+j) % k.get("every", 2) == 0:
                                c = a+t*size*(i+.5)/m
                                g.iron(c-t*1.2, c+t*1.2, h, .9, k.get("tint", "#30373a"), trim, bars=g.seen(a, b, 40))
        g.cornice(p, hi, .45, .45, trim)
        rt = roof or tone(item, "roof", "#c4bba8")
        if top == "hip":
            g.slope(g.grow(p, .5), hi+.45, hi+3., min(4.5, math.sqrt(p.area)*.24), rt)
        elif top == "mansard":
            g.slope(p, hi+.45, hi+5., 1.8, rt)
            g.dormers(g.grow(p, -.3), hi+.8, 2.3, 4.5, rt)
        else:
            g.m["stone"].roof(p, hi+.2, rt)
            for a, b, t, n, size in g.edges(p):
                g.m["stone"].face(a, b, hi+.3, hi+1.2, trim if k.get("parapet") else wall)
            c = p.representative_point().coords[0]
            g.box(c, (1, .2), 5, 3.4, hi+.2, hi+2.6, "#cfc8ba", "stone")
        return p, lo, hi
    # Start straight and Sainte-Devote.
    it = g.find("Ermanno")[0]
    p = g.plan(it)
    y = 1.6
    hi, low = g.terraces(p, y, 14, 3.1, 1.7, "#d6cbb2", "#cfc4a9", "#59686d", "#e2d9c4", 3.4, 3.4, "glass", 5.)
    g.extrude(g.grow(p, -1.9), low, y+5, "#5b6266", "glass")
    for i, (a, b, t, n, size) in enumerate(g.edges(g.grow(p, -1.2))):
        g.lathe(a, [(1.5, hi), (1.7, hi+1.2), (0, hi+2.2)], "#50703a", 6, "stone", i)
    p = g.plan(g.find("Le Panorama")[0])
    y = 9.5
    pod = shp.orient_polygons(g.grow(p, 1.))
    for a, b, t, n, size in g.edges(pod):
        base = min(g.foot(a, b), y-.5)
        g.m["stone"].face(a, b, base, y, "#eeeae0")
        if base < y-3:
            for h in np.arange(base+1.6, y-1.2, 3.2):
                g.m["glass"].face(a+t*.6+n*.04, b-t*.6+n*.04, h, h+1.3, "#46545a")
    g.m["stone"].roof(pod, y, "#d9d3c4")
    g.terraces(p, y, 15, 2.95, 1.8, "#cdb87c", "#d2bd80", "#55564a", "#efe8d4", 4.2, None, "solid", 0., rise=.85)
    p = g.plan(g.find("Les Caravelles")[0])
    y = 1.2
    hi, low = g.terraces(p, y, 15, 3.1, 1.5, "#d98a75", "#d8623a", "#46606e", "#e4d9cc", 3.6, 3.6, "solid", 3.6, rise=.8)
    c, u, v, long, deep = g.axes(p)
    for s in (-1, 1):
        g.box(c+u*s*(long/2-.4), v, deep+.3, .9, low, hi+1., "#d98a75", "stone")
    for a, b, t, n, size in g.edges(p):
        if size > 20 and g.seen(a, b):
            for i in range(9):
                for j in range(15):
                    if (i*3+j*5) % 7 < 2:
                        m, h = a+t*size*(i+.5)/9, y+3.6+j*3.1+2.7
                        g.m["painted"].quad((*(m-t*1.6), h), (*(m+t*1.6), h), (*(m+t*1.6+n*.9), h-.7), (*(m-t*1.6+n*.9), h-.7), "#3f86c4")
    g.extrude(g.grow(p, -1.6), low, y+3.6, "#39434a", "glass")
    p, lo, hi = block("Beige block at the start", -.2, 5, 3.4, bay=4.6, w=.62, h=.6, balcony="iron", every=2, tint="#dfcb95", door=3.8, flat=.05, blind="#2f74c4")
    c, u, v, long, deep = g.axes(p)
    for i in range(12):
        s = -long/2+2+i*(long-4)/11
        g.beam((*(c+u*s-v*4), hi+3), (*(c+u*s+v*4), hi+3), .16, "#f1f1ee")
        for e in (-4, 4):
            g.beam((*(c+u*s+v*e), hi), (*(c+u*s+v*e), hi+3), .12, "#f1f1ee")
    # Shangri-La: granite arcade, tower set back.
    p = shp.orient_polygons(g.plan(g.find("Shangri-La")[0]))
    c, u, v, long, deep = g.axes(p)
    if v@(np.array([-340, 290])-c) < 0:
        v = -v
    lo = -.5
    for a, b, t, n, size in g.edges(p):
        g.m["stone"].face(a, b, g.foot(a, b), lo, "#c98a78")
        g.arcade(a, b, lo, lo+8.4, 5., 3.5, lo+7.4, "#c98a78", "#2b3236", None, .9, 4, .08)
        g.beam((*(a+n*.1), lo+4.3), (*(b+n*.1), lo+4.3), .3, "#b87a69", "stone", .7)
    g.m["stone"].roof(p, lo+8.4, "#cdbfa9")
    for a, b, t, n, size in g.edges(p):
        g.balus(a-n*.3, b-n*.3, lo+8.4, "#e9d9cc", .9)
    m = c-v*deep*.17
    tower = shp.Polygon([m+u*long*.4*i+v*deep*.27*j for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    g.terraces(tower, lo+8.4, 12, 3.05, 1.5, "#ece4d2", "#f1ebdc", "#50606a", "#f1ebdc", 4.2, None, "solid")
    # Last corner.
    p = shp.orient_polygons(g.plan(g.find("Terraced school")[0]))
    c, u, v, long, deep = g.axes(p)
    if v@(np.array([-300, 400])-c) < 0:
        v = -v
    lo = .2
    for j in range(4):
        w = p.intersection(shp.Polygon([c+u*200*i-v*(3+3.5*j if k > 0 else 0)+v*(deep/2 if k > 0 else -200) for i, k in ((-1, -1), (1, -1), (1, 1), (-1, 1))]))
        for w in polygons(w):
            w = shp.orient_polygons(w)
            for a, b, t, n, size in g.edges(w):
                base = g.foot(a, b) if j == 0 else lo+j*4
                g.skin(a, b, min(base, lo+j*4), lo+(j+1)*4, 1, "#d9cfb6", "#4c565a", 4.4, .66, .42, .3, .3)
                g.m["stone"].face(a, b, lo+(j+1)*4, lo+(j+1)*4+.9, "#e6dcc4")
                for s in np.arange(1.2, size-1, 3.4):
                    if j and g.seen(a, b, 90):
                        g.lathe(a+t*s-n*.8, [(.8, lo+(j+1)*4+.4), (.9, lo+(j+1)*4+1.2), (0, lo+(j+1)*4+1.6)], "#55753c", 5, "stone", s)
            g.m["stone"].roof(w, lo+(j+1)*4, "#7f9a72")
    for i in range(16):
        s = 3016+i*2.6
        a, b = g.at(s, -9.), g.at(s, -15.)
        if not p.contains(shp.Point(b)):
            h = max(g.ground(a), g.ground(b))+4.2
            g.beam((*a, h), (*b, h), .3, "#e0d6c0", "stone", .5)
            if i % 3 == 0:
                g.beam((*b, g.ground(b)-.3), (*b, h), .4, "#e0d6c0", "stone")
                g.beam((*a, g.ground(a)-.3), (*a, h), .4, "#e0d6c0", "stone")
    block("Fire station", 4.5, 6, bay=4.4, w=.5, h=.74, sill=.08, roof="#c98a68")
    # Concrete blades behind the fixed footbridge.
    c, u, v, long, deep = g.axes(g.plan(g.find("Fixed footbridge")[0]))
    if u@np.array([-1, 0]) < 0:
        u = -u
    for i in range(3):
        a = c+u*(long/2+1.2+i*2.6)
        h = g.ground(a)
        g.m["stone"].quad((*(a-v*2.2), h), (*(a-v*2.2), h+13.4), (*(a+v*2.2), h+11.6), (*(a+v*2.2), h), "#ddd3bf")
        g.beam((*(a-v*2.2), h+13.4), (*(a+v*2.2), h+11.6), .5, "#ddd3bf", "stone")
        for s in (-2.2, 2.2):
            g.beam((*(a+v*s), h-.4), (*(a+v*s), h+(13.4 if s < 0 else 11.6)), .5, "#ddd3bf", "stone")
    block("Terracotta house", -.8, 3, 3., None, "hip", bay=3.4, w=.36, balcony=None, blind="#efe3cf", flat=.05)
    # Quai Antoine: pink stone and paired windows.
    p, lo, hi = block("Quai Antoine", -.9, 5, 4.4, bay=4.6, w=.56, h=.52, sill=.24, door=3.4, parapet=True, balcony="iron", every=5)
    c, u, v, long, deep = g.axes(p)
    for i in range(11):
        w = c+u*(-long/2+18+i*20)
        if p.contains(shp.Point(w)):
            g.hip(w, u, 4, 4, hi+3., hi+4.4, "#f4f3ee", 0, .1)
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                g.beam((*(w+u*2*a+v*2*b), hi), (*(w+u*2*a+v*2*b), hi+3), .1, "#e4e6e4")
    # The climb.
    block("Villa Colombe", 7.4, 4, 4., None, "hip", bay=3.8, balcony="iron", hood=True)
    block("Les Princes", 7.8, 6, bay=3.6, balcony="iron", every=3)
    block("Le Beau Rivage", 9.4, 8, 4.2, "#a35c48", bay=4.2, w=.62, h=.7, sill=.06, balcony="long", door=3., flat=.1, hood=False)
    p, lo, hi = block("Hermitage lower wing", 21.6, 3, 6.2, bay=6.6, door=4.6, flat=.55, w=.5, h=.8, sill=.1, parapet=True)
    for a, b, t, n, size in g.edges(p):
        if size > 40 and g.seen(a, b):
            for i in range(6):
                m = a+t*(4+i*3.7)+n*.55
                g.box(m, t, 3., 1.1, lo+7.2, hi-1.4, "#e9dcb9", "stone")
                f = m+n*.58
                g.m["glass"].face(f-t*1.3, f+t*1.3, lo+7.6, hi-1.8, "#4f7da3")
                for z in (lo+9.6, lo+12):
                    g.beam((*(f-t*1.35), z), (*(f+t*1.35), z), .1, "#e9dcb9", "stone")
            g.balus(a, b, hi+.5, "#e9dcb9")
    # The ornate hotel front stands behind and above it.
    a, b = np.array([-97., -110.]), np.array([-158., -107.])
    base, top = 33., 58.
    g.box((a+b)/2-np.array([0, 7.]), unit(b-a), 60, 13, base-4, top, "#ecd9b4", "stone", "#c9b99a")
    A, B = (a, b) if np.array([unit(b-a)[1], -unit(b-a)[0]])[1] > 0 else (b, a)
    o = np.array([0, .1])
    g.skin(A+o, B+o, base, top, 6, "#ecd9b4", "#5b6b70", 4., .4, .68, .1, .3, "#f3e8cd", True, near=True)
    for j in range(6):
        h = base+(top-base)/6*j+.3
        for i in range(0, 15, 2):
            m = A+(B-A)*(i+.5)/15+np.array([0, .15])
            g.iron(m-unit(B-A)*1.3, m+unit(B-A)*1.3, h, .9, "#efe6d2", "#f3e8cd", bars=False)
    g.balus(A+o, B+o, top, "#f3e8cd")
    for i in range(3):
        g.dome(A+(B-A)*(.08+.42*i)-np.array([0, 4]), 3.2, top, 3.4, "#3f8f78", "#cdb35e")
    p, lo, hi = block("Clinic on the climb", 24.6, 4, 5.6, bay=5.6, door=4.2, flat=.5, balcony="iron", every=2, tint="#e9dcc0", parapet=True)
    g.dome((-60, -95.5), 2.8, hi+.4, 3.2, "#3f8f78", "#cdb35e")
    p, lo, hi = block("Villa Les Aigles", 27.6, 4, 5.4, bay=4.4, door=2.8, flat=1., hood=True, parapet=True, balcony="iron", every=3)
    for x, z in ((-50, -99), (-18, -112.)):
        g.lathe((x, z), [(3., lo), (3., hi+2)], "#ecd9a6", 12)
        for h in np.arange(lo+6.4, hi, (hi-lo-5.4)/3):
            for i in range(12):
                e = np.array([math.cos(i*math.pi/6), math.sin(i*math.pi/6)])
                w = np.array([-e[1], e[0]])*.5
                f = np.array([x, z])+e*2.98
                g.m["glass"].face(f-w, f+w, h, h+2.2, "#4c585c")
        g.lathe((x, z), [(3.3, hi+1.6), (3.3, hi+2.1), (0, hi+2.1)], "#f4ead0", 12)
        g.dome((x, z), 3., hi+2.1, 3.4, "#3f8f78", "#cdb35e")
    belle(g)
    block("Le Portobello", -1.4, 6, 4.2, bay=4.6, door=3.2, w=.55, balcony="iron", every=1, tint="#e9dcc0")
    p, lo, hi = block("Quai Kennedy", -.8, 6, 4.4, "#8a9a68", bay=4.6, w=.6, h=.5, balcony="long", rail="solid", tint="#efeade", door=3.2, flat=.05)
    # Terrace block with the car park on top: blank wall with grey murals.
    p = shp.orient_polygons(g.plan(g.find("Auditorium of the climb")[0]))
    for a, b, t, n, size in g.edges(p):
        g.m["stone"].face(a, b, min(g.foot(a, b), 19), 34.2, "#efe9db")
        if n[1] > .5 and size > 8:
            for i in range(int(size/7)):
                m = a+t*(7*i+3.5)+n*.05
                s, h = (i % 3)-1, 26+(i % 2)*2
                g.m["painted"].add(((*(m-t*2.4), h-3), (*(m+t*s*2), h+3.4), (*(m+t*2.4), h-2+s)), (0, 1, 2), ("#a9b0b2", "#c9ccca", "#8e979a")[i % 3])
    g.m["stone"].roof(p, 33.4, "#8d8a83")
    # Casino descent, Mirabeau.
    p, lo, hi = block("Shops and arcade", None, 2, 4.6, "#c9c0ac", bay=4.6, door=3.6, flat=.12, w=.74, h=.72, sill=.16, parapet=True, blind=None)
    q = np.asarray(p.exterior.coords)
    for c in ((196, -452.5), (151, -408)):
        h = g.ground(c)
        u = unit([43, -57])
        g.box(c, u, 12, 12, h-3, h+12.6, "#efe6d4", "stone")
        for d, e in ((np.array([u[1], -u[0]]), u), (-np.array([u[1], -u[0]]), -u), (u, np.array([-u[1], u[0]])), (-u, -np.array([-u[1], u[0]]))):
            f = np.array(c)+d*6.04
            e = np.array([-d[1], d[0]])
            g.skin(f-e*6, f+e*6, h+1, h+12.4, 3, "#efe6d4", "#4c585c", 4., .36, .62, .18, .25, "#d9cbab", True)
        box = shp.Polygon([np.array(c)+u*6.4*a+np.array([-u[1], u[0]])*6.4*b for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        g.slope(box, h+12.6, h+17.6, 3., "#c4633f")
        g.dormers(g.grow(box, -.4), h+13, 2., 6, "#c4633f")
    p, lo, hi = block("Metropole residence", 30., 8, 5., "#8d9a86", "mansard", bay=4., hood=True, balcony="iron", every=2, tint="#e6d8b4", door=2.8)
    c = (209, -476)
    g.lathe(c, [(5, lo-4), (5, hi+3), (5.6, hi+3), (5.6, hi+3.6), (4.4, hi+3.6)], "#e0cc9e", 12)
    g.dome(c, 4.4, hi+3.6, 4.6, "#e4dcc4", "#cdb35e", 12, "stone", 0)
    g.lathe(c, [(1.5, hi+7.8), (1.5, hi+10.4), (1.9, hi+10.5), (0, hi+13)], "#7f9d8a", 8)
    # Le Mirabeau.
    p = shp.orient_polygons(g.plan(g.find("Le Mirabeau tower")[0]))
    y, hi = 10.6, 91.
    for a, b, t, n, size in g.edges(p):
        base, near = g.foot(a, b), g.seen(a, b, 220)
        g.m["stone"].face(a, b, min(base, y), y, "#c9ad84")
        g.skin(a, b, y, hi, 26 if near else 13, "#d8bd94", "#4d4a45", 4.6 if near else 9, .24, .8, .1, .18, near=near and size > 6)
        if size > 9 and near:
            for j in range(1, 26):
                h = y+(hi-y)/26*j
                for s in (.14, .86):
                    m = a+t*size*s+n*.7
                    g.box(m, t, 3.6, 1.4, h-.2, h+1., "#8a6547", "stone")
    g.m["stone"].roof(p, hi, "#c9bda6")
    g.extrude(g.grow(p, -4), hi, hi+4, "#c9ad84", "stone", "#b9ac94")
    # Sardanapale at the inside of the hairpin.
    p, lo, hi = block("Sardanapale", 7., 8, 4., "#cdbfa9", bay=4.2, w=.44, h=.6, balcony="iron", every=1, tint="#3f7f9e", door=3, flat=.1, blind="#5f8fc0")


def belle(g):
    """Palace with paired red marble columns and a slate mansard."""
    p = shp.orient_polygons(g.plan(g.find("Belle Epoque")[1] if len(g.find("Belle Epoque")) > 1 else g.find("Belle Epoque")[0]))
    if p.area < 200:
        p = max((g.plan(v) for v in g.find("Belle Epoque")), key=lambda x: x.area)
        p = shp.orient_polygons(p)
    wall, red, white, glass = "#e8d2b2", "#8e4a44", "#f3eee2", "#46555b"
    y = 32.6
    for a, b, t, n, size in g.edges(p):
        base, near = g.foot(a, b), g.seen(a, b)
        g.m["stone"].face(a, b, min(base, y), y, "#d6c09f")
        if size < 5 or not near:
            g.skin(a, b, y, y+18.6, 4, wall, glass, 4., near=False)
            continue
        k = max(1, round(size/7.2))
        g.skin(a, b, y, y+4.8, 1, wall, glass, size/k, .3, .5, .24, .3, "#f3e6cc")
        g.arcade(a, b, y+4.8, y+14.6, size/k, 3.5, y+13.2, wall, glass, "#f3e6cc", .5, 8)
        g.arcade(a, b, y+15.2, y+18.6, size/k/2, 1.7, y+18, wall, glass, "#f3e6cc", .5, 5)
        for h, o, w in ((4.8, .35, .5), (14.7, .7, .7)):
            g.box((a+b)/2+n*o/2, t, size, o+.1, y+h-.25, y+h+w-.25, "#efe0c4", "stone")
        for i in range(k+1):
            for e in (-.62, .62):
                s = size*i/k+e
                if .3 < s < size-.3:
                    c = a+t*s+n*.32
                    g.box(c, t, .95, .8, y+5.05, y+5.8, white, "stone")
                    g.post(c, .36, y+5.8, y+13.6, red, "stone", 10, .31)
                    g.box(c, t, .95, .8, y+13.6, y+14.5, white, "stone")
        g.balus(a+n*.2, b+n*.2, y+5.05, "#f3e6cc", .8)
        for s in np.linspace(3, size-3, 5):
            c = a+t*s+n*.5
            g.beam((*c, y+4.6), (*(c+n*1.6), y+8.4), .07, "#d9dcdc")
            d = c+n*1.6
            g.m["painted"].quad((*d, y+8.4), (*(d-n*.8), y+6.5), (*(d-n*.8+t*1.4), y+6.2), (*(d+t*1.4), y+8.1), "#cf2f33" if int(s) % 2 else "#f3f3ef")
    g.cornice(p, y+18.6, .7, .6, "#efe0c4")
    g.slope(p, y+19.2, y+26., 2.4, "#3b3d42", "#7b8086")
    g.dormers(g.grow(p, -.5), y+19.8, 2.8, 5.2, "#3b3d42", "#e8d2b2", 1.7, 2.4)


def chapel(g):
    """Sainte-Devote in the ravine, and the road viaduct that crosses it."""
    q = g.survey.points(g.find("Chapel of Sainte-Devote")[0])
    a, b = q[1], q[3]                            # front corners
    t = unit(b-a)
    n = np.array([t[1], -t[0]])
    if n@(np.array([-350, -40])-(a+b)/2) < 0:
        n = -n
    m, w = (a+b)/2, math.dist(a, b)
    y = max(g.ground(a), g.ground(b), g.ground(m+n*2))-.1
    wall, roof = "#ecdcb9", "#a8583f"
    long = 24.
    P = lambda s, d, h: (*(m+t*s-n*d), y+h)
    st = g.m["stone"]
    e, r = w/2, w/2+.5
    for s in (-1, 1):
        st.quad(P(s*e, 0, -2), P(s*e, 0, 8.4), P(s*e, long, 8.4), P(s*e, long, -2), wall)
        g.m["painted"].quad(P(s*r, -.4, 8.2), P(0, -.4, 12.4), P(0, long, 12.4), P(s*r, long, 8.2), roof)
        for d in np.arange(3, long-1, 4.4):
            g.m["glass"].quad(P(s*(e+.04), d, 3.4), P(s*(e+.04), d, 6.6), P(s*(e+.04), d+1.2, 6.6), P(s*(e+.04), d+1.2, 3.4), "#3d4a55")
    for d in (0, long):
        st.quad(P(-e, d, -2), P(-e, d, 8.4), P(e, d, 8.4), P(e, d, -2), wall)
        st.add((P(-e, d, 8.4), P(0, d, 12.2), P(e, d, 8.4)), (0, 1, 2), wall)
    # Front: pilasters, door with arch, rose window, cornice.
    for s in (-e+.3, -2., 2., e-.3):
        g.beam(P(s, -.12, 0), P(s, -.12, 8.2), .55, "#f3e8cd", "stone")
    g.beam(P(-e, -.15, 8.3), P(e, -.15, 8.3), .5, "#f3e8cd", "stone")
    x = np.linspace(0, math.pi, 9)
    door = [P(-1.2, -.1, 0), *[P(-1.2*math.cos(i), -.1, 3+1.2*math.sin(i)) for i in x], P(1.2, -.1, 0)]
    g.m["painted"].add(door, [k for i in range(1, len(door)-1) for k in (0, i, i+1)], "#5a3a26")
    ring = np.linspace(0, 2*math.pi, 13)
    for rr, tt, o in ((1.25, "#f3e8cd", -.1), (.95, "#33465e", -.14)):
        g.m["painted"].add([P(0, o, 6.6)]+[P(rr*math.cos(i), o, 6.6+rr*math.sin(i)) for i in ring], [k for i in range(12) for k in (0, i+1, i+2)], tt)
    for i in range(4):
        g.box(m+n*(1.6-.35*i), t, 6-.4*i, 2.6-.6*i, y-.8, y+.02+.14*i-.4, "#d8cdb8", "stone")
    # Bell tower.
    c = m-t*(e-1.6)-n*3.
    g.box(c, t, 3.6, 3.6, y-1, y+14, wall, "stone")
    for d, f in ((n, t), (-n, -t), (t, -n), (-t, n)):
        k = c+d*1.84
        g.m["glass"].face(k-f*.55, k+f*.55, y+11, y+13.2, "#2b3236")
        g.beam((*(k-f*1.8), y+10.2), (*(k+f*1.8), y+10.2), .3, "#f3e8cd", "stone")
    g.box(c, t, 4.2, 4.2, y+14, y+14.4, "#f3e8cd", "stone")
    g.dome(c, 1.7, y+14.4, 2.4, roof, "#cdb35e", 8)
    # Viaduct: level road on tall masonry arches between both shoulders.
    v = g.survey.points(g.find("Viaduct behind the chapel")[0])
    one, two = shp.LineString(v[:4]), shp.LineString(v[7:3:-1])
    k = 40
    A = np.array([one.interpolate(i/k, normalized=True).coords[0] for i in range(k+1)])
    B = np.array([two.interpolate(i/k, normalized=True).coords[0] for i in range(k+1)])
    h = np.linspace(19.6, 25.2, k+1)
    tint = "#cfc3a9"
    for side, o in ((A, B), (B, A)):
        for i in range(k):
            x0, x1 = [((i+j) % 8)/8 for j in (0, 1)]
            x1 = x1 or 1.
            arch = lambda x: 5.2-(5.2-1.5)*math.sin(math.pi*x)
            lo = [min(h[i+j]-arch(x)*1.35, h[i+j]-1.4) for j, x in enumerate((x0, x1))]
            st.quad((*side[i], lo[0]), (*side[i], h[i]+1), (*side[i+1], h[i+1]+1), (*side[i+1], lo[1]), tint)
            if side is A:
                st.quad((*A[i], lo[0]), (*B[i], lo[0]), (*B[i+1], lo[1]), (*A[i+1], lo[1]), "#b9ad93")
                st.quad((*A[i], h[i]), (*A[i+1], h[i+1]), (*B[i+1], h[i+1]), (*B[i], h[i]), "#74777a")
                g.beam((*A[i], h[i]+1), (*A[i+1], h[i+1]+1), .4, "#ded3bb", "stone", .24)
                g.beam((*B[i], h[i]+1), (*B[i+1], h[i+1]+1), .4, "#ded3bb", "stone", .24)
    for i in range(0, k+1, 8):
        c, d = (A[i]+B[i])/2, unit(B[i]-A[i])
        b = min(g.ground(A[i]), g.ground(B[i]))-1
        if b < h[i]-5 and g.free(c, 1.5):
            g.box(c, d, math.dist(A[i], B[i])-.1, 2.4, b, h[i]-5, tint, "stone")


def rubble(g):
    """Retaining walls of irregular stone, coursed in mixed tints."""
    rng = np.random.default_rng(12)
    tints = ("#c9b28a", "#bda67f", "#d3bf9b", "#b39b76", "#c4b196", "#a8916d")
    def wall(line, low, high, side):
        line = shp.LineString(line)
        n = max(1, round(line.length/1.7))
        q = np.array([line.interpolate(i/n, normalized=True).coords[0] for i in range(n+1)])
        lo, hi = [np.array([f(p) for p in q]) for f in (low, high)]
        hi = np.maximum(np.convolve(np.pad(hi, 2, mode="edge"), np.ones(5)/5, "valid"), lo+.6)
        for i in range(n):
            t = unit(q[i+1]-q[i])
            o = np.array([-t[1], t[0]])*side
            m = max(1, round((hi[i]-lo[i])/1.05))
            for j in range(m):
                y = [(lo[k]+(hi[k]-lo[k])*j/m, lo[k]+(hi[k]-lo[k])*(j+1)/m) for k in (i, i+1)]
                b = rng.uniform(0, .1)*o
                g.m["stone"].quad((*(q[i]+b), y[0][0]), (*(q[i]+b), y[0][1]), (*(q[i+1]+b), y[1][1]), (*(q[i+1]+b), y[1][0]), tints[int(rng.integers(6))])
            g.beam((*q[i], hi[i]+.15), (*q[i+1], hi[i+1]+.15), .7, "#ddcfb2", "stone", .32)
            if rng.uniform() < .22 and hi[i]-lo[i] > 3:
                c, h = (q[i]+q[i+1])/2+o*.1, rng.uniform(.5, .9)*(hi[i]-lo[i])+lo[i]
                g.lathe(c, [(.2, h-.8), (.75, h-.2), (.5, h+.5), (0, h+.7)], "#557339", 6, "stone", i)
    p = g.survey.points(g.find("Rubble retaining wall of the hairpin")[0])
    near = lambda q, a, b: min((g.level(s) for s in np.arange(a, b, 3.) if math.dist(g.at(s), q) < 16), default=None)
    line = p[5:10]
    low = lambda q: (near(q, 1262, 1345) or g.ground(q))-.6
    high = lambda q: (near(q, 1170, 1240) or g.ground(q))+.25
    wall(line, low, high, 1)
    p = g.survey.points(g.find("Rubble retaining wall after")[0])
    wall([p[21], p[0], p[1], p[2], p[3], p[4]], lambda q: near(q, 1890, 1960)-.6 if near(q, 1890, 1960) else g.ground(q)-.6, lambda q: max(16., min(25., g.ground(q+unit([.45, -.9])*14))), 1)


def build(site, layer, stats, stands):
    g = Port(site, layer)
    before, parts = 0, {}
    for f in (pits, exit_tower, race_control, casino, cafe, hotel, fairmont, tunnel, star, auditorium, chicane,
              yacht_club, rascasse, pool, promenade, harbour, fronts, chapel, rubble):
        f(g)
        now = sum(len(b.tris) for b in g.m.values())//3
        parts[f.__name__], before = now-before, now
    stats["monaco"] = dict(parts, triangles=before)
    return g.finish()+g.signs()
