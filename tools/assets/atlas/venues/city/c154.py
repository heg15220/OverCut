"""RF-3D-02/03 RNF-02/03/07 SRS §7.2, §6. Baku City Circuit, edition of 2025.

Own models of the pit building, the monuments and the towers that identify the
lap. Footprints: Overture and the FIA drawings, both through the sheet
fieldwork/154. Proportions, storeys, openings and colours were read by eye on
photographs, none of which is stored or used as a texture:

* Wikimedia Commons, categories 2016 to 2019 and 2026 Azerbaijan Grand Prix
  (pit building, stands with their gallery, fortress gate, corner of the
  Philharmonic, hotel at turn 16, towers beyond turn 1, Flame Towers).
* Wikimedia Commons, Government House, Ismailiyya Palace, Philharmonic Hall,
  Maiden Tower and Park Bulvar.
* Baku City Circuit event guide 2024 and FIA pit lane drawing of 2024.

Estimated without a direct photograph: Museum Centre, City Hall, Puppet
Theatre, pyramid of the metro, race control and paddock units. Storeys of the
street blocks whose height is unknown in Overture follow the zone they are in.
Lettering is plain place names. There are no brands and no copied artwork.
"""
from atlasgeo import np, shp, cv, math, polygons
from blender_mesh import Batch
from . import City

OWN = {
    "pit_building", "hospitality", "landmark", "fountain",
    "Pit building end block", "Puppet Theatre", "City Hall",
}

STONE = "#d8c49c"
TRIM = "#e6d8b9"
PANE = "#3c4a53"
DARK = "#23282c"
TAU = 2*math.pi

# Towers whose mapped prism is replaced: centre in scene metres.
CURVED, CRESCENT = (1262, -455), (1306, -268)
# Overture lists 210 and 166 m. Resected on the photograph of 2026 from the
# Zafar stand against the 84 m hotel they read about 140 and 114 m.
CURVED_M, CRESCENT_M = 140., 114.


def seat_colour(*_):
    """Seats of every stand: one random colour each, as in 2017 to 2026."""
    tones = ("#c9508a", "#58b98a", "#3fa3a8", "#e9e9e4", "#c8403c", "#8fcf9f", "#e9e9e4", "#d98bb0")
    return lambda i, r: tones[(i*7919+r*104729+(i*r) % 13) % len(tones)]


# ---------------------------------------------------------------- surroundings
def storeys(s, d, gap, area, seed):
    """Floors of a street block without a surveyed height (art direction).

    Central Baku: three to six storeys of limestone, lower inside the walls.
    """
    if area < 130:
        return 1
    if d < 0 and 2540 < s < 2830 and gap > 26 or d < 0 and 4290 < s < 4700 and gap > 34:
        return 2
    if 540 < s < 1690:
        n = 5
    elif 5250 < s < 5830:
        n = 5
    elif 3290 < s < 4120:
        n = 5
    elif 4290 < s < 4700:
        n = 4
    else:
        n = 4
    if gap > 45:
        n -= 1
    return max(2, n+(-1 if seed % 7 == 0 else 1 if seed % 5 == 0 else 0))


def prepare(site):
    import landmarks
    import measured
    landmarks.seat_tint = seat_colour
    s = measured.survey(site)
    own = [s.polygon(v).buffer(.5) for v in s.data["structures"] if v["kind"] in OWN or v.get("name") in OWN]
    gone = shp.union_all(own)
    shp.prepare(gone)
    drop = [shp.Point(p) for p in (CURVED, CRESCENT)]
    walls = ("#d9c6a0", "#d2bd94", "#e0d1af", "#cbb68e", "#dccba9", "#d6c8ae")
    roofs = ("#8d8a83", "#9a968c", "#7f7d79", "#a59f92")
    f = site.ribbons
    near, rest = [], []
    for row in site.context["features"]:
        if row["kind"] != "building" or row.get("source") == "fieldwork" or len(row["points"]) < 3:
            rest.append(row)
            continue
        foot = shp.make_valid(shp.Polygon(row["points"], row.get("holes")))
        if foot.area < 3:
            rest.append(row)
            continue
        c = np.asarray(foot.centroid.coords)[0]
        if gone.intersects(foot) and foot.intersection(gone).area > .25*foot.area or any(foot.contains(p) for p in drop):
            continue
        gap = site.track.distance(foot)
        row = dict(row)
        seed = int(abs(c[0]*3.1+c[1]*7.7+foot.area))
        k = int(((f[:, :2]-c)**2).sum(1).argmin())
        lap, d = float(f[k, 9]), float((c-f[k, :2])@f[k, 3:5])
        known = row.get("height") not in (None, 0, 5)
        if gap < 330 and not known:
            n = storeys(lap, d, gap, foot.area, seed) if gap < 60 else 1 if foot.area < 130 else 3+seed % 3
            inside = d < 0 and 2540 < lap < 4290 and gap > 26
            if inside:
                n = min(n, 2+seed % 2)
            row["levels"], row["height"] = n, 4.4 if n == 1 else 4.1+(n-1)*3.75
        tall = float(row.get("height") or 5)
        if gap < 330 and tall < 40 and not row.get("colour"):
            row["colour"] = walls[seed % len(walls)]
            row["roof_colour"] = roofs[seed % len(roofs)]
            if row.get("levels") != 1:
                row["sub"] = "apartments"
        elif 40 <= tall and not row.get("colour"):
            row["colour"] = ("#d9ccb2", "#cfc0a4", "#d5d2c8", "#c9b48f")[seed % 4]
            row["sub"] = "apartments"
        near.append((gap, row))
    # The relief of the street fronts has a budget: spend it by distance.
    near.sort(key=lambda r: r[0])
    site.context["features"] = [r for _, r in near]+rest
    flatten_towers(site)


FLAMES = []


def flatten_towers(site):
    """Shrink the skyline prisms of the Flame Towers inside their new models."""
    import bpy
    from context import district
    FLAMES.clear()
    shapes = []
    for row in district.read(site):
        p = district.footprint(row)
        c = p.centroid
        if row["height"] > 150 and abs(c.x+1410) < 90 and abs(c.y-1050) < 130:
            shapes.append((row, p))
    for name in ("atlas-towers", "atlas-roofline"):
        ob = bpy.data.objects.get(name)
        if ob is None:
            continue
        v = np.empty((len(ob.data.vertices), 3), "f4")
        ob.data.vertices.foreach_get("co", v.ravel())
        for row, p in shapes:
            on = shp.contains_xy(p.buffer(.3), v[:, 0], -v[:, 1])
            if not on.any():
                continue
            if name == "atlas-towers":
                low = float(v[on, 2].min())
                FLAMES.append((np.asarray(p.exterior.coords)[:-1], low, float(row["height"])))
            else:
                low = float(v[on, 2].max())-row["height"]
            v[on, 2] = low+(v[on, 2]-low)*.3
        ob.data.vertices.foreach_set("co", v.ravel())
        ob.data.update()
        out = v.copy()
        out[:, 1] *= -1
        out[:, [0, 2, 1]].astype("<f4").tofile(site.path/(name+".position"))


# ------------------------------------------------------------------- toolkit
def tiles(site):
    """Two procedural limestone sheets of 4 m: dressed courses and rubble."""
    rng = np.random.default_rng(1540)
    n = 512
    y, x = np.mgrid[:n, :n]
    grit = rng.standard_normal((n, n), dtype="f4")
    soft = cv.GaussianBlur(np.tile(grit, (3, 3)), (0, 0), 9)[n:2*n, n:2*n]
    soft /= soft.std()

    def courses(high, wide, vary, joint, dark):
        rows = n//high
        out = np.full((n, n), 0., "f4")
        for r in range(rows):
            cuts = np.sort((np.arange(n//wide)*wide+rng.integers(-wide//4, wide//4+1, n//wide)+(r % 2)*wide//2) % n)
            xx = np.arange(n)
            k = np.searchsorted(cuts, xx, side="right") % len(cuts)
            tone = rng.normal(0, vary, len(cuts))[k]
            gap = np.abs((xx[:, None]-cuts[None]+n//2) % n-n//2).min(1) < joint
            band = np.repeat(tone[None], high, 0)
            band[:, gap] = dark
            band[:joint] = dark
            out[r*high:(r+1)*high] = band
        return out
    ashlar = 228+courses(64, 128, 6, 2, -34)+grit*3+soft*4
    rubble = 206+courses(32, 52, 19, 3, -62)+grit*9+soft*11
    for name, v in (("city-ashlar.png", ashlar), ("city-rubble.png", rubble)):
        assert cv.imwrite(str(site.path/name), np.repeat(np.clip(v, 0, 255).astype("u1")[..., None], 3, 2))


class Course(Batch):
    """Masonry batch that lays its own coordinates, 4 m to the sheet."""
    def add(self, verts, triangles, tint, uv=None):
        v = np.asarray([tuple(map(float, p)) for p in verts])
        i = list(triangles[:3]) if len(triangles) else [0, 0, 0]
        n = np.cross(v[i[1]]-v[i[0]], v[i[2]]-v[i[0]])
        size = np.linalg.norm(n)
        n = n/size if size > 1e-9 else np.array([1., 0, 0])
        if abs(n[2]) > .75:
            st = np.column_stack((v[:, 0]/4, v[:, 1]/4))
        else:
            t = np.array([-n[1], n[0]])
            t /= max(1e-9, np.hypot(*t))
            st = np.column_stack((v[:, :2]@t/4, -v[:, 2]/4))
        super().add(verts, triangles, tint, st.tolist())


class Front:
    """A vertical wall from a to b, seen from its right hand side."""
    def __init__(self, g, a, b, mat="stone"):
        self.g, self.mat = g, mat
        self.a, b = np.asarray(a, float), np.asarray(b, float)
        self.size = float(np.hypot(*(b-self.a)))
        self.t = (b-self.a)/max(1e-9, self.size)
        self.n = np.array([self.t[1], -self.t[0]])

    def p(self, u, h, d=0.):
        q = self.a+self.t*u+self.n*d
        return (float(q[0]), float(q[1]), float(h))

    def panel(self, u0, u1, h0, h1, tint, d=0., mat=None):
        if u1-u0 > .01 and h1-h0 > .01:
            self.g.m[mat or self.mat].quad(self.p(u0, h0, d), self.p(u0, h1, d), self.p(u1, h1, d), self.p(u1, h0, d), tint)

    def box(self, u0, u1, h0, h1, d0, d1, tint, mat=None):
        q, p = self.g.m[mat or self.mat].quad, self.p
        q(p(u0, h0, d1), p(u0, h1, d1), p(u1, h1, d1), p(u1, h0, d1), tint)
        q(p(u0, h1, d1), p(u0, h1, d0), p(u1, h1, d0), p(u1, h1, d1), tint)
        q(p(u0, h0, d0), p(u0, h0, d1), p(u1, h0, d1), p(u1, h0, d0), tint)
        q(p(u0, h0, d0), p(u0, h1, d0), p(u0, h1, d1), p(u0, h0, d1), tint)
        q(p(u1, h0, d1), p(u1, h1, d1), p(u1, h1, d0), p(u1, h0, d0), tint)

    def band(self, h0, h1, d, tint, over=0., mat=None):
        self.box(-over, self.size+over, h0, h1, -.02, d, tint, mat)

    def bay(self, u0, u1, h0, h1, w, sill, spring, tint, rise=None, deep=.35, trim=None, glass=PANE, seg=6,
            pointed=False, bars=0, frame=None, ledge=False):
        """A piece of wall with one opening. `rise` None is a flat lintel."""
        c = (u0+u1)/2
        a, b = c-w/2, c+w/2
        trim = trim or tint
        if rise is None:
            arc = [(a, spring), (b, spring)]
        elif pointed:
            arc = [(a+w*k/seg, spring+rise*(1-abs(2*k/seg-1)**1.75)) for k in range(seg+1)]
        else:
            arc = [(c-w/2*math.cos(k*math.pi/seg), spring+rise*math.sin(k*math.pi/seg)) for k in range(seg+1)]
        P, m = self.p, self.g.m[self.mat]
        self.panel(u0, a, h0, h1, tint)
        self.panel(b, u1, h0, h1, tint)
        if sill > h0+.01:
            self.panel(a, b, h0, sill, tint)
        for (p0, y0), (p1, y1) in zip(arc, arc[1:]):
            m.quad(P(p0, y0), P(p0, h1), P(p1, h1), P(p1, y1), tint)
            m.quad(P(p0, y0, -deep), P(p0, y0), P(p1, y1), P(p1, y1, -deep), trim)
        m.quad(P(a, sill, -deep), P(a, sill), P(a, spring), P(a, spring, -deep), trim)
        m.quad(P(b, sill, -deep), P(b, spring, -deep), P(b, spring), P(b, sill), trim)
        m.quad(P(a, sill, -deep), P(b, sill, -deep), P(b, sill), P(a, sill), trim)
        ring = [P(a, sill, -deep)]+[P(p, y, -deep) for p, y in arc]+[P(b, sill, -deep)]
        self.g.m["glass"].add(ring, [i for k in range(1, len(ring)-1) for i in (0, k, k+1)], glass)
        top = spring+(rise or 0)
        for k in range(bars):
            u = a+w*(k+1)/(bars+1)
            self.panel(u-.05, u+.05, sill, spring+(rise or 0)*.8, frame or "#e9e4d6", -deep+.04, "painted")
        if bars and top-sill > 2:
            self.panel(a, b, spring-.06, spring+.06, frame or "#e9e4d6", -deep+.05, "painted")
        if ledge:
            self.box(a-.15, b+.15, sill-.14, sill, 0, .14, trim)

    def row(self, u0, u1, count, h0, h1, w, sill, spring, tint, **kw):
        for k in range(count):
            a, b = u0+(u1-u0)*k/count, u0+(u1-u0)*(k+1)/count
            self.bay(a, b, h0, h1, min(w, (b-a)*.86), sill, spring, tint, **kw)

    def balcony(self, u0, u1, h, d, slab, rail, mat="painted"):
        self.box(u0, u1, h-.18, h, 0, d, slab)
        self.box(u0, u1, h+.95, h+1.02, d-.08, d, rail, mat)
        n = max(2, round((u1-u0)/.55))
        for k in range(n+1):
            u = min(u1-.03, max(u0+.03, u0+(u1-u0)*k/n))
            self.panel(u-.03, u+.03, h, h+.95, rail, d-.04, mat)

    def balusters(self, u0, u1, h, tint, d=0., high=.95, pitch=.6):
        """Stone balustrade: plinth, posts and a hand rail."""
        self.box(u0, u1, h, h+.14, d-.3, d, tint)
        self.box(u0, u1, h+high-.14, h+high, d-.32, d+.02, tint)
        n = max(2, round((u1-u0)/pitch))
        for k in range(n+1):
            u = min(u1-.1, max(u0+.1, u0+(u1-u0)*k/n))
            self.panel(u-.09, u+.09, h+.14, h+high-.14, tint, d-.08)
            self.g.m[self.mat].quad(self.p(u+.09, h+.14, d-.24), self.p(u+.09, h+high-.14, d-.24),
                                    self.p(u-.09, h+high-.14, d-.24), self.p(u-.09, h+.14, d-.24), tint)


class Baku(City):
    def __init__(self, site, layer):
        super().__init__(site, layer)
        tiles(site)
        self.m["stone"] = Course("city-masonry", image="city-ashlar.png", repeat=True, roughness=.86)
        self.m["rubble"] = Course("city-rubble", image="city-rubble.png", repeat=True, roughness=.93)

    def one(self, name):
        matches = self.find(name)
        return next((v for v in matches if v["name"].casefold() == name.casefold()), matches[0])

    def frame(self, item):
        """Plan and a map from (x along the front, y towards it) to the scene."""
        poly = shp.orient_polygons(self.plan(item))
        n = self.survey.facing(item)
        c = np.asarray(poly.minimum_rotated_rectangle.centroid.coords)[0]
        return poly, Local(c, n)

    def fronts(self, ring, mat="stone"):
        q = np.asarray(ring, float)
        return [Front(self, a, b, mat) for a, b in zip(q, np.roll(q, -1, 0)) if np.hypot(*(b-a)) > .05]

    def low(self, ring):
        return float(np.min(self.site.ground.height(np.asarray(ring, float))))

    def mid(self, ring):
        return float(np.median(self.site.ground.height(np.asarray(ring, float))))

    def lid(self, ring, h, tint, mat="stone"):
        self.m[mat].roof(shp.orient_polygons(shp.Polygon(ring)), h, tint)

    def loft(self, rings, tint, mat="stone", cap=True):
        """Skin between horizontal rings [(points, height)], all of one count."""
        q = self.m[mat].quad
        for (r0, h0), (r1, h1) in zip(rings, rings[1:]):
            for i in range(len(r0)):
                j = (i+1) % len(r0)
                q((*r0[i], h0), (*r1[i], h1), (*r1[j], h1), (*r0[j], h0), tint)
        if cap:
            self.lid(rings[-1][0], rings[-1][1], tint, mat)

    def drum(self, c, prof, tint, mat="stone", sides=16, cap=True, turn=0.):
        """Surface of revolution from a list of (radius, height)."""
        a = np.arange(sides)*TAU/sides+turn
        ring = np.column_stack((np.cos(a), np.sin(a)))
        c = np.asarray(c, float)
        self.loft([(c+ring*max(r, .015), h) for r, h in prof], tint, mat, cap and prof[-1][0] > .05)

    def flag(self, p, h, rise, along):
        """National tricolour on a pole."""
        self.beam((*p, h), (*p, h+rise), .09, "#d9dcdb")
        u = np.asarray(along, float)
        for k, tone in enumerate(("#3f9b52", "#c8313b", "#2f9bc4")):
            for s in range(3):
                a, b = np.asarray(p)+u*(s*.75+.05), np.asarray(p)+u*(s*.75+.8)
                w = np.array([-u[1], u[0]])*.22
                a, b = a+w*math.sin(s*1.9), b+w*math.sin((s+1)*1.9)
                lo = h+rise-1.65+k*.53
                self.m["painted"].face(a, b, lo, lo+.53, tone)
                self.m["painted"].face(b, a, lo, lo+.53, tone)


class Local:
    def __init__(self, c, n):
        self.c, self.n = np.asarray(c, float), np.asarray(n, float)
        self.u = np.array([-self.n[1], self.n[0]])

    def __call__(self, x, y):
        return self.c+self.u*x+self.n*y

    def to(self, p):
        q = np.asarray(p, float)-self.c
        return np.column_stack((q@self.u, q@self.n)) if q.ndim > 1 else (float(q@self.u), float(q@self.n))

    def rect(self, x0, x1, y0, y1):
        """Front edge first, then right, back and left as seen from outside."""
        return [self(x0, y1), self(x1, y1), self(x1, y0), self(x0, y0)]


# ------------------------------------------------------------- pit and paddock
def pit_block(g, item, count, podium):
    """Garages, balcony, glazed lounges and the waved membrane on timber ribs."""
    poly, f = g.frame(item)
    q = f.to(np.asarray(poly.exterior.coords)[:-1])
    x0, y0 = q.min(0)
    x1, y1 = q.max(0)
    ring = f.rect(x0, x1, y0, y1)
    front, right, back, left = g.fronts(ring, "painted")
    size, bay = front.size, front.size/count
    at = lambda u: g.ground(f(x0+u, y1+.8))
    base = max(at(u) for u in np.linspace(0, size, 9))+.03
    grey, fascia, white = "#cfd2d3", "#24282d", "#f1f1ed"
    first, roof = base+4.7, base+8.3
    for k in range(count):
        a, b = k*bay, (k+1)*bay
        floor = at(a+bay/2)+.035
        w = min(5.5, bay-.42)
        c0, c1 = (a+b-w)/2, (a+b+w)/2
        head = base+3.55
        front.panel(a, c0, floor-.6, first, "#b9bec0")
        front.panel(c1, b, floor-.6, first, "#b9bec0")
        front.panel(c0, c1, head, first, fascia)
        # Working garage: painted floor, light walls, tool line and lights.
        deep = 7.2
        P, m = front.p, g.m["painted"]
        shut = (k*7+count) % 11 == 0
        if shut:
            for s in range(6):
                front.panel(c0, c1, floor+(head-floor)*s/6, floor+(head-floor)*(s+1)/6, ("#aab0b3", "#b7bcbe")[s % 2], -.25)
            m.quad(P(c0, floor, -.25), P(c0, floor), P(c0, head), P(c0, head, -.25), grey)
            m.quad(P(c1, floor, -.25), P(c1, head, -.25), P(c1, head), P(c1, floor), grey)
            m.quad(P(c0, head, -.25), P(c0, head), P(c1, head), P(c1, head, -.25), fascia)
        else:
            tone = ("#d7dadb", "#c9cdd0", "#dfe0de")[(k//2) % 3]
            m.quad(P(c0, floor, -deep), P(c1, floor, -deep), P(c1, floor), P(c0, floor), "#5d6367")
            m.quad(P(c0, head, -deep), P(c0, head), P(c1, head), P(c1, head, -deep), "#8d9396")
            m.quad(P(c0, floor, -deep), P(c0, floor), P(c0, head), P(c0, head, -deep), tone)
            m.quad(P(c1, floor, -deep), P(c1, head, -deep), P(c1, head), P(c1, floor), tone)
            front.panel(c0, c1, floor, head, tone, -deep)
            front.panel(c0+.3, c1-.3, floor+.05, floor+1.05, ("#27364a", "#6d2a2b", "#2f3336", "#30504a")[(k//4) % 4], -deep+.5)
            front.panel(c0+.6, c1-.6, floor+1.5, floor+2.6, "#1d2730", -deep+.05, "glass")
            for s in (-1.3, 1.3):
                u = (a+b)/2+s
                g.m["lamp"].quad(P(u-.12, head-.03, -deep+.8), P(u-.12, head-.03, -.8), P(u+.12, head-.03, -.8), P(u+.12, head-.03, -deep+.8), "#f7f7f2")
            front.box(c0, c1, head-.42, head, -.5, -.03, "#9ba1a4")
        front.panel(a+bay/2-.45, a+bay/2+.45, base+3.75, base+4.35, "#d9a63a", .035)
    # Balcony above the working lane with its dark closed parapet.
    front.box(0, size, first-.32, first, 0, 2.1, "#3a3f44")
    front.box(0, size, first, first+1.05, 1.98, 2.1, fascia)
    front.box(0, size, first+1.05, first+1.14, 1.93, 2.15, "#c5cacb", "metal")
    for k in range(0, count, 2):
        front.panel(k*bay+.5, k*bay+bay*1.4, first+.18, first+.86, ("#d9a63a", "#1c3158")[(k//2) % 2], 2.14)
    # Set back lounge: glass between white mullions.
    inset = -1.4
    front.panel(0, size, first, roof, "#41606e", inset, "glass")
    n = round(size/1.9)
    for k in range(n+1):
        u = min(size-.06, max(.06, size*k/n))
        front.panel(u-.055, u+.055, first, roof, "#e2e5e5", inset+.07)
    for h in (first+2.25, roof-.14):
        front.box(0, size, h, h+.12, inset, inset+.1, "#e2e5e5")
    front.box(0, size, first-.02, first+.03, inset, 0, "#6d7275")
    # The back and the ends.
    lo = g.low(ring)-.4
    bays = round(size/6)
    for k in range(bays):
        a, b = size*k/bays, size*(k+1)/bays
        back.panel(a, b, lo, base+.2, "#8f9596")
        back.bay(a, b, base+.2, first, (b-a)*.55, base+.2, base+3.1, grey, deep=.3, glass=("#46606c", "#8d9599")[k % 3 == 0])
        back.bay(a, b, first, roof, (b-a)*.82, first+.7, roof-.5, grey, deep=.2, glass="#41606e", bars=2)
    back.band(first-.2, first+.15, .14, "#aeb4b6")
    for end in (right, left):
        end.panel(0, end.size, lo, roof, grey)
        for h in np.arange(base+1.1, roof, 1.1):
            end.box(0, end.size, h, h+.05, 0, .03, "#aeb4b6")
    # Membrane. A shallow wave every two garages, ribs on the lines between.
    waves = count//2
    step = size/waves
    span = [(-(y1-y0), 1.1), (-(y1-y0)*.62, 2.), (-(y1-y0)*.3, 2.35), (-1.4, 2.15), (.9, 1.75), (2.7, 1.05), (4.1, .15)]
    ts = np.linspace(0, 1, 7)
    grid = [[(k*step+t*step, d, roof+h-.55+(.62+.1*max(0, d))*(1-(2*t-1)**2)) for t in ts] for k in range(1) for d, h in span]
    up, down = g.m["painted"], g.m["painted"]
    for k in range(waves):
        for r0, r1 in zip(grid, grid[1:]):
            for i in range(6):
                a, b, c, d = r0[i], r0[i+1], r1[i+1], r1[i]
                v = [front.p(u+k*step, h, y) for u, y, h in (a, b, c, d)]
                up.quad(v[0], v[1], v[2], v[3], white)
                w = [(x, z, h-.07) for x, z, h in v]
                down.quad(w[3], w[2], w[1], w[0], "#d9d8d1")
        # Front lip.
        for i in range(6):
            a, b = grid[-1][i], grid[-1][i+1]
            p, q2 = front.p(a[0]+k*step, a[2], a[1]), front.p(b[0]+k*step, b[2], b[1])
            up.quad((*p[:2], p[2]-.16), p, q2, (*q2[:2], q2[2]-.16), "#e2e1da")
    for k in range(waves+1):
        u = min(size-.12, max(.12, k*step))
        for (d0, h0), (d1, h1) in zip(span, span[1:]):
            tone = "#b8743a" if d0 >= -1.5 else "#a9adae"
            g.beam(front.p(u, roof+h0-.74, d0), front.p(u, roof+h1-.74, d1), .22, tone, "painted", .36)
        g.beam(front.p(u, roof-.1, inset+.1), front.p(u, roof+.72, 1.4), .13, "#dfe3e3")
        g.beam(front.p(u, first, inset+.12), front.p(u, roof+1.35, inset+.12), .16, "#dfe3e3")
        g.beam(front.p(u, first+1.1, 1.95), front.p(u, roof+.62, 1.95), .08, "#dfe3e3")
    # Close the roof over the back and the end walls.
    for end, flip in ((right, 1), (left, 0)):
        pts = [(d, roof+h-.55) for d, h in span if d <= .01]
        for (d0, h0), (d1, h1) in zip(pts, pts[1:]):
            u0, u1 = (-d0, -d1) if flip else (end.size+d0, end.size+d1)
            if u0 > u1:
                u0, u1, h0, h1 = u1, u0, h1, h0
            m = g.m["painted"]
            m.quad(end.p(u0, roof, -.05), end.p(u0, h0, -.05), end.p(u1, h1, -.05), end.p(u1, roof, -.05), grey)
    back.panel(0, size, roof, roof+.55, grey)
    # Plant on the back third, below the crown of the membrane.
    for k in range(1, count, 5):
        back.box(k*bay, k*bay+2.6, base+.1, base+1.9, .3, 1.6, "#a7acad", "metal")
    if podium:
        podium_deck(g, front, size, first, roof, at)
    return base


def podium_deck(g, front, size, first, roof, at):
    """Deck across the walkway, with its curved white backdrop."""
    mid, half = size+3., 6.4
    a, b = mid-half, mid+half
    front.box(a, b, first-.42, first+.02, .02, 5.6, "#2b2f34")
    front.box(a, b, first+.02, first+.16, 5.45, 5.6, "#c9ccce")
    for u in (a+.2, mid, b-.2):
        g.beam(front.p(u, first+.1, 5.5), front.p(u, first+1.1, 5.5), .06, "#dfe3e3")
    for h in (.45, .8, 1.1):
        g.beam(front.p(a, first+h, 5.5), front.p(b, first+h, 5.5), .05, "#dfe3e3")
    for u in (a+.4, b-.4):
        lo = at(u)-.2
        g.beam(front.p(u, lo, 4.9), front.p(u, first-.42, 4.9), .28, "#aab0b2")
    # Concave backdrop in vertical strips.
    seg = 12
    pts = [(mid+half*.92*math.sin(t), 2.3+2.1*(1-math.cos(t))/(1-math.cos(1.05))) for t in np.linspace(-1.05, 1.05, seg+1)]
    m = g.m["painted"]
    top = roof+1.5
    for k, ((u0, d0), (u1, d1)) in enumerate(zip(pts, pts[1:])):
        for h0, h1, tone in ((first, first+.7, "#e7e8e6"), (first+.7, first+3., "#1c3158"), (first+3., first+3.12, "#d9a63a"), (first+3.12, top, "#ececE8")):
            m.quad(front.p(u0, h0, d0), front.p(u0, h1, d0), front.p(u1, h1, d1), front.p(u1, h0, d1), tone)
        m.quad(front.p(u1, first, d1-.15), front.p(u1, top, d1-.15), front.p(u0, top, d0-.15), front.p(u0, first, d0-.15), "#b9bec0")
        m.quad(front.p(u0, top, d0), front.p(u0, top, d0-.15), front.p(u1, top, d1-.15), front.p(u1, top, d1), "#b9bec0")
        if 1 < k < 10 and k % 2:
            m.quad(front.p(u0, first+3.4, d0+.04), front.p(u0, first+4.5, d0+.04), front.p(u1, first+4.5, d1+.04), front.p(u1, first+3.4, d1+.04),
                   ("#3f9b52", "#c8313b", "#2f9bc4", "#d9a63a")[(k//2) % 4])
    for u, w, h in ((mid, 1.5, .62), (mid-1.55, 1.5, .4), (mid+1.55, 1.5, .28)):
        front.box(u-w/2, u+w/2, first+.02, first+h, 2.9, 4.2, "#33393f")
    # Canopy over the deck.
    front.box(a-.2, b+.2, top+.1, top+.28, 1., 5.4, "#eeeeea")
    for u in (a, b):
        g.beam(front.p(u, top+.1, 1.2), front.p(u, first, 1.2), .2, "#cfd2d3")
        g.beam(front.p(u, top+.1, 5.1), front.p(u, first+3.4, 1.3), .12, "#dfe3e3")
    q0, q1 = front.p(mid-3.4, 0, 5.66), front.p(mid+3.4, 0, 5.66)
    g.sign("BAKU CITY CIRCUIT", q0[:2], q1[:2], first-.38, first-.02, "#1c2230", "#f2eee2")


def race_control(g, item):
    poly, f = g.frame(item)
    q = f.to(np.asarray(poly.exterior.coords)[:-1])
    (x0, y0), (x1, y1) = q.min(0), q.max(0)
    ring = f.rect(x0, x1, y0, y1)
    lo, base = g.low(ring)-.4, g.mid(ring)
    top = base+11.2
    for k, w in enumerate(g.fronts(ring, "painted")):
        n = 5
        w.panel(0, w.size, lo, base+.4, "#8f9596")
        w.row(0, w.size, n, base+.4, base+4., 2.6, base+.5, base+3., "#cfd2d3", deep=.25, glass="#46606c")
        w.row(0, w.size, n, base+4., base+7.5, 3.4, base+5., base+6.7, "#cfd2d3", deep=.2, glass="#41606e", bars=1)
        # Control room: a continuous raked band towards the lane.
        w.panel(0, w.size, base+7.5, base+8.2, "#3a4046")
        w.panel(0, w.size, base+8.2, top-.6, "#35525f", -.12, "glass")
        m = round(w.size/2.2)
        for i in range(m+1):
            u = min(w.size-.06, max(.06, w.size*i/m))
            w.box(u-.05, u+.05, base+8.2, top-.6, -.12, .02, "#e2e5e5")
        w.panel(0, w.size, top-.6, top, "#e6e7e5")
        w.band(base+3.85, base+4.15, .12, "#aeb4b6")
        w.band(base+7.4, base+7.6, .3, "#e6e7e5")
    outer = f.rect(x0-.6, x1+.6, y0-.6, y1+1.8)
    g.extrude(shp.Polygon(outer), top, top+.35, "#f1f1ed", "painted", "#e4e5e1", True)
    c = f((x0+x1)/2, (y0+y1)/2)
    g.box(c, f.u, 7, 5, top+.35, top+2.4, "#a7acad", "metal")
    for s in (-5, 5):
        p = f((x0+x1)/2+s, (y0+y1)/2-3)
        g.beam((*p, top+.3), (*p, top+6.5), .12, "#c3c8ca")
        g.beam((*(p-f.u*.8), top+5.6), (*(p+f.u*.8), top+5.6), .06, "#c3c8ca")
    front = g.fronts(ring, "painted")[0]
    g.sign("RACE CONTROL", front.p(front.size*.28, 0, .06)[:2], front.p(front.size*.72, 0, .06)[:2], base+7.62, base+8.1, "#3a4046", "#e8e8e2")


def end_block(g, item):
    poly, f = g.frame(item)
    q = f.to(np.asarray(poly.exterior.coords)[:-1])
    (x0, y0), (x1, y1) = q.min(0), q.max(0)
    ring = f.rect(x0+.15, x1, y0, y1)
    lo, base = g.low(ring)-.4, g.mid(ring)
    for w in g.fronts(ring, "painted"):
        n = max(2, round(w.size/4.5))
        w.panel(0, w.size, lo, base+.3, "#8f9596")
        w.row(0, w.size, n, base+.3, base+4.6, 1.2, base+.4, base+2.6, "#cfd2d3", deep=.2, glass="#70797d")
        w.row(0, w.size, n, base+4.6, base+8.6, 2.2, base+5.6, base+7.4, "#cfd2d3", deep=.2, glass="#41606e")
        w.band(base+4.5, base+4.7, .08, "#aeb4b6")
    g.lid(ring, base+8.6, "#d4d6d3", "painted")
    # External stair on the side of turn 1.
    side = g.fronts(ring, "painted")[1]
    for k in range(2):
        u0, u1 = (2., 9.) if k == 0 else (9., 2.)
        h0, h1 = base+k*2.35, base+(k+1)*2.35
        d = .9+k*1.3
        if g.free(side.p(9, 0, d)[:2], .9) and g.free(side.p(2, 0, d)[:2], .9):
            g.beam(side.p(u0, h0, d), side.p(u1, h1, d), 1.15, "#8f9698", deep=.14)
            for o in (-.55, .55):
                g.beam(side.p(u0, h0+1, d+o), side.p(u1, h1+1, d+o), .05, "#c3c8ca")


def team_unit(g, item, k):
    """Two storey paddock house with a glazed front and a roof terrace."""
    poly = g.plan(item)
    c, _, _, _, _ = g.axes(poly)
    # They look to the paddock lane, behind the garages.
    pits = np.asarray(g.plan(g.one("garages 1 to 20")).centroid.coords)[0]
    n = g.survey.facing(g.one("garages 1 to 20"))
    f = Local(c, n)
    q = f.to(np.asarray(poly.exterior.coords)[:-1])
    (x0, y0), (x1, y1) = q.min(0), q.max(0)
    ring = f.rect(x0, x1, y0, y1)
    lo, base = g.low(ring)-.4, max(g.site.ground.height(np.asarray(ring)))+.02
    skin = ("#eceded", "#30363c", "#e7e4dc", "#23365a", "#eceded", "#59626a", "#e3e6e6", "#7c2f30")[k % 8]
    trim = "#d9dcdc" if k % 2 else "#4b5258"
    for i, w in enumerate(g.fronts(ring, "painted")):
        w.panel(0, w.size, lo, base+.25, "#7d8385")
        if i in (0, 2):
            n2 = max(3, round(w.size/3))
            w.row(0, w.size, n2, base+.25, base+3.6, 2.6, base+.35, base+3.1, skin, deep=.18, glass="#3e4f58")
            w.row(0, w.size, n2, base+3.6, base+7., 2.7, base+3.9, base+6.5, skin, deep=.18, glass="#3e4f58")
        else:
            w.panel(0, w.size, base+.25, base+7., skin)
            w.box(w.size*.3, w.size*.7, base+4.4, base+6., 0, .06, trim)
        w.band(base+3.5, base+3.75, .1, trim)
        w.box(0, w.size, base+7., base+7.5, -.15, .06, trim)
    g.lid(ring, base+7.02, "#d6d7d3", "painted")
    front = g.fronts(ring, "painted")[0]
    front.box(1, front.size-1, base+3.25, base+3.4, 0, 1.9, trim)
    for u in (1.2, front.size-1.2):
        p = front.p(u, 0, 1.75)
        g.beam((*p[:2], g.ground(p[:2])-.1), (*p[:2], base+3.3), .1, "#c3c8ca")
    g.box(f((x0+x1)/2+(-3 if k % 2 else 3), (y0+y1)/2-2), f.u, 4.5, 3, base+7.02, base+8.6, "#b9bdbd", "metal")


def gallery(g, item):
    """Containers with windows on steel columns above the last rows."""
    poly, f = g.frame(item)
    q = f.to(np.asarray(poly.exterior.coords)[:-1])
    (x0, y0), (x1, _) = q.min(0), q.max(0)
    base = g.ground(f((x0+x1)/2, y0))
    base = max(base, g.road(poly.buffer(16)) or base)
    low, top = base+5.6, base+8.5
    ya, yb = y0-1.6, y0+1.5
    ring = f.rect(x0, x1, ya, yb)
    front, right, back, left = g.fronts(ring, "painted")
    n = max(2, round(front.size/6.05))
    g.extrude(shp.Polygon(f.rect(x0-.1, x1+.1, ya-.9, yb+.12)), low-.35, low, "#aeb3b5", "metal", "#8f9596", True)
    for w in (front, back):
        for k in range(n):
            a, b = w.size*k/n, w.size*(k+1)/n
            w.bay(a, b, low, top, 3.9, low+.95, low+2.2, "#e9eae7", deep=.12, glass="#33454f")
            w.panel(a, a+.12, low, top, "#b9bdbd", .03)
            w.panel(b-.12, b, low, top, "#b9bdbd", .03)
        w.box(0, w.size, top-.14, top+.06, -.1, .05, "#c4c8c8")
    for w in (right, left):
        w.panel(0, w.size, low, top, "#e9eae7")
        w.panel(w.size*.35, w.size*.65, low+.1, low+2.2, "#7c878c", .035)
    g.lid(ring, top, "#dcddd9", "painted")
    for k in range(n+1):
        x = x0+(x1-x0)*k/n
        for y in (ya+.1, yb-.12):
            p = f(x, y)
            g.beam((*p, g.ground(p)-.3), (*p, low-.3), .2, "#a7acae")
    # Walkway rail behind and a stair tower at one end.
    e, d = f(x0, ya-.82), f(x1, ya-.82)
    g.rail(d, e, low, "#c3c8ca", bay=3.)
    p = f(x0-1.4, ya-.2)
    if g.free(p, 1.6):
        g.lattice(p, f.u, 2.2, g.ground(p)-.2, low+1., "#a7acae", 1.9)


# --------------------------------------------------------------------- palaces
def government_house(g, item):
    """U plan: rear wing, two side wings and four stepped arcaded towers."""
    poly, f = g.frame(item)
    pts = np.asarray(item_points(g, item))
    q = f.to(pts)
    wall, trim, shade = "#dcc7a0", "#e8d8b6", "#4c4a47"
    front_y = q[:, 1].max()
    ring = f.rect(q[:, 0].min()-14, q[:, 0].max()+14, front_y, front_y+12)
    base = g.mid(ring)
    lo = min(g.low(ring), g.low(pts))-.6
    socle = base+10.6
    # Wings: nine floors of small regular windows over the socle.
    roof = base+37.
    outline = shp.orient_polygons(shp.Polygon(pts))
    e = np.asarray(outline.exterior.coords)[:, :2]
    for a, b in zip(e[:-1], e[1:]):
        w = Front(g, a, b)
        w.panel(0, w.size, lo, socle, wall)
        if w.size < 6:
            w.panel(0, w.size, socle, roof, wall)
            continue
        floors, n = 8, max(2, round(w.size/3.3))
        fh = (roof-1.2-socle)/floors
        inner = w.n@f.n > -.5 and not on_edge(w, f, q)
        for i in range(floors):
            h0, h1 = socle+i*fh, socle+(i+1)*fh
            if inner:
                w.row(0, w.size, n, h0, h1, 1.35, h0+.95, h1-.55, wall, deep=.3, trim=trim, glass=shade, seg=4,
                      rise=.45 if i < 2 else None)
            else:
                w.panel(0, w.size, h0, h1, wall)
                for k in range(n):
                    u = w.size*(k+.5)/n
                    w.panel(u-.68, u+.68, h0+.95, h1-.55, shade, .03, "glass")
        w.panel(0, w.size, roof-1.2, roof, wall)
        w.band(socle+fh*2-.12, socle+fh*2+.12, .22, trim)
        w.band(roof-.4, roof, .55, trim)
        for u in np.arange(1.5, w.size-1, 3.3):
            w.box(u-.16, u+.16, roof, roof+1.5, -.4, -.08, trim)
    g.lid(e[:-1], roof, "#9c8f79")
    # Towers. The corners come from the plan: front pair, then the rear pair.
    groups = [(16, 17, 18, 19), (8, 9, 10, 11), (22, 23, 0, 21), (3, 4, 5, 6)]
    for t, ids in enumerate(groups):
        x, y = q[list(ids)].T
        x0, x1, y0, y1 = x.min(), x.max(), y.min(), y.max()
        if t < 2:
            tower_front(g, f, x0-.3, x1+.3, y0-.3, y1+.3, lo, base, wall, trim, shade)
        else:
            r = f.rect(x0-.35, x1+.35, y0-.35, y1+.35)
            for w in g.fronts(r):
                w.panel(0, w.size, lo, roof+.1, wall)
                n = 5
                for h in np.arange(socle, roof-2, 3.3):
                    for k in range(n):
                        u = w.size*(k+.5)/n
                        w.panel(u-.6, u+.6, h+1, h+2.7, shade, .03, "glass")
                w.row(0, w.size, 5, roof+.1, roof+6., 2.2, roof+1.2, roof+3.7, wall, rise=1.1, deep=.6, trim=trim, glass="#6a5f50", seg=5)
                w.band(roof-.2, roof+.2, .5, trim)
                w.band(roof+5.6, roof+6.1, .5, trim)
            g.lid(r, roof+6., "#a8987c")
            pinnacles(g, r, roof+6., 3.4, trim)
    # Terrace between the front towers, the tribune and the long podium.
    a, b = q[18], q[9]
    xa, xb = q[[17, 18, 9, 10], 0].min(), q[[17, 18, 9, 10], 0].max()
    left_in, right_in = q[[16, 17], 0].max(), q[[10, 11], 0].min()
    y1 = front_y
    podium = f.rect(xa-14, xb+14, y1-24, y1+11)
    for w in g.fronts(podium):
        w.panel(0, w.size, lo, base+5.6, trim)
        w.band(base+5.1, base+5.6, .3, "#eee0c2")
    fr = g.fronts(podium)[0]
    for s in (.04, .2, .8, .96):
        u = fr.size*s
        fr.box(u-2.2, u+2.2, lo, base+4.4, 0, .12, wall)
        fr.bay(u-1.6, u+1.6, base-.4, base+4.2, 2.2, base-.3, base+1.9, wall, rise=1.1, deep=.0, glass="#2f2c29", seg=6)
    hollow = shp.Polygon(podium).difference(shp.Polygon(pts))
    for p in polygons(hollow):
        g.m["stone"].roof(p, base+5.6, "#d9c9a6")
    # Broad stairs on both sides of the centre.
    for x0, x1 in ((left_in-2, -7), (7, right_in+2)):
        for k in range(8):
            r = f.rect(x0, x1, y1+11, y1+11+(8-k)*.62)
            h = base+.35+k*.6
            for w in g.fronts(r)[:1]+[g.fronts(r)[1], g.fronts(r)[3]]:
                w.panel(0, w.size, h-.62 if k else lo, h, "#dccca9")
            g.lid(r, h, "#e2d4b4")
    # Upper terrace and the central tribune with its flag.
    up = f.rect(left_in-.5, right_in+.5, y1-24, y1-1)
    for w in g.fronts(up):
        w.panel(0, w.size, base+5.6, socle, trim)
    fr = g.fronts(up)[0]
    fr.balusters(0, fr.size, socle, trim, pitch=1.6)
    g.lid(up, socle, "#d9c9a6")
    for wide, d, top in ((15, 9.2, 7.6), (11, 7.4, 11.2), (7.6, 5.6, 14.4)):
        r = f.rect(-wide/2, wide/2, y1-1.2, y1-1+d)
        for w in g.fronts(r):
            w.panel(0, w.size, base+5.6, base+top, trim)
            w.band(base+top-.35, base+top, .25, "#eee0c2")
        g.lid(r, base+top, "#d9c9a6")
    g.flag(f(0, y1+.6), base+14.4, 17, f.u)


def item_points(g, item):
    p = g.survey.points(item)
    area = np.sum(p[:, 0]*np.roll(p[:, 1], -1)-np.roll(p[:, 0], -1)*p[:, 1])
    return p if area > 0 else p[::-1]


def on_edge(w, f, q):
    """True on the outer flanks and the back, seen only from far away."""
    m = f.to(w.p(w.size/2, 0)[:2])
    lo, hi = q.min(0), q.max(0)
    return m[0] < lo[0]+7 or m[0] > hi[0]-7 or m[1] < lo[1]+7


def pinnacles(g, ring, h, high, tint):
    for p in ring:
        c = np.mean(ring, 0)
        q = np.asarray(p)+(c-p)/np.hypot(*(c-p))*.9
        g.drum(q, [(.75, h), (.7, h+high*.35), (.3, h+high*.4), (.04, h+high)], tint, sides=6)


def tower_front(g, f, x0, x1, y0, y1, lo, base, wall, trim, shade):
    """Socle, two tiers of deep arcades, a third with paired arches, frieze."""
    t1, t2, t3, t4 = base+10.6, base+22.6, base+35.4, base+46.6
    r = f.rect(x0-1.3, x1+1.3, y0-1.3, y1+1.3)
    for w in g.fronts(r):
        w.panel(0, w.size, lo, base+5.6, trim)
        w.row(0, w.size, 3, base+5.6, t1, 2.8, base+6.8, base+8.7, trim, deep=.3, glass=shade)
        w.band(t1-.5, t1, .3, trim)
        # Wide round arches on paired columns.
        w.row(0, w.size, 3, t1, t2, w.size/3-1.9, t1+.5, t1+7.4, wall, rise=(w.size/3-1.9)/2*.92, deep=2.2, trim=trim, glass="#5b5348", seg=8)
        for k in range(4):
            u = min(w.size-.95, max(.95, w.size*k/3))
            for o in (-.42, .42):
                g.post(w.p(u+o, 0, .22)[:2], .3, t1+.5, t1+7.2, trim, sides=8)
            w.box(u-.9, u+.9, t1, t1+.5, 0, .6, trim)
            w.box(u-.9, u+.9, t1+7.2, t1+7.7, 0, .6, trim)
        w.band(t2-.8, t2, .75, trim)
        w.balusters(0, w.size, t2, trim, d=.5, pitch=1.5)
    g.lid(r, t2, "#c9b68f")
    r = f.rect(x0, x1, y0, y1)
    for w in g.fronts(r):
        third = w.size/3
        for h0, h1, low_arch in ((t2, t3, True), (t3, t4, False)):
            # Tall central window with its arch, side openings with columns.
            w.bay(third, 2*third, h0, h1, 3.5, h0+.9, h0+8.2, wall, rise=1.75, deep=.9, trim=trim, glass=shade, seg=8, bars=2)
            w.box(third+1.2, 2*third-1.2, h0+4.9, h0+5.6, -.88, .15, trim)
            for s in (0, 2*third):
                if low_arch:
                    w.bay(s, s+third, h0, h1, 2.7, h0+.5, h0+4.9, wall, rise=1.35, deep=1.7, trim=trim, glass="#5b5348", seg=6)
                    w.box(s+third/2-.7, s+third/2+.7, h0+8.4, h0+9.8, 0, .12, trim)
                else:
                    half = third/2
                    for o in (0, half):
                        w.bay(s+o, s+o+half, h0, h1, 1.9, h0+.6, h0+5.6, wall, rise=.95, deep=1.7, trim=trim, glass="#5b5348", seg=5)
                    g.post(w.p(s+half, 0, .1)[:2], .27, h0+.6, h0+5.9, trim, sides=8)
                w.balusters(s+.8, s+third-.8, h0+.35, trim, d=.12, pitch=1.1)
            w.band(h1-.7, h1, .6, trim)
        w.row(0, w.size, 9, t4, t4+4., 1.05, t4+1., t4+2.4, wall, rise=.52, deep=.4, trim=trim, glass=shade, seg=4)
        w.band(t4+3.5, t4+4.1, .7, trim)
        for u in np.arange(1.3, w.size-1, 1.7):
            w.box(u-.2, u+.2, t4+4.1, t4+5., -.2, .2, trim)
    g.lid(r, t4+4., "#b3a182")
    pinnacles(g, r, t4+4.1, 5.2, trim)


def ismailiyya(g, item):
    """Venetian gothic front on the avenue: seven bays between two gables."""
    pts = item_points(g, item)
    k = min(range(len(pts)), key=lambda i: g.site.track.distance(shp.LineString([pts[i-1], pts[i]]))+(100 if np.hypot(*(pts[i]-pts[i-1])) < 25 else 0))
    wall, trim, glass = "#cdb878", "#dccb94", "#3d3a35"
    base = float(np.mean([g.ground(p) for p in (pts[k-1], pts[k])]))
    lo = g.low(pts)-.6
    top = base+18.6
    ring = shp.orient_polygons(shp.Polygon(pts))
    e = np.asarray(ring.exterior.coords)[:, :2]
    for a, b in zip(e[:-1], e[1:]):
        w = Front(g, a, b)
        if w.size < 12:
            w.panel(0, w.size, lo, top-2, wall)
            continue
        if np.hypot(*(a-pts[k-1]))+np.hypot(*(b-pts[k])) > .5:
            n = max(2, round(w.size/4.6))
            w.panel(0, w.size, lo, base+.6, wall)
            w.row(0, w.size, n, base+.6, base+7.4, 2., base+1.6, base+4.6, wall, rise=1., deep=.35, trim=trim, glass=glass, ledge=True)
            w.row(0, w.size, n, base+7.4, top-2, 1.7, base+9., base+12.6, wall, rise=1.3, pointed=True, deep=.35, trim=trim, glass=glass, ledge=True)
            w.band(base+7.2, base+7.6, .3, trim)
            w.band(top-2.4, top-2, .4, trim)
            continue
        W, side = w.size, w.size*.235
        w.panel(0, W, lo, base+.7, "#b8a56c")
        first = base+7.6
        # Ground floor: wide round arches, the portal in the middle.
        w.bay(0, side, base+.7, first, 4.4, base+.8, base+4., wall, rise=2.2, deep=.7, trim=trim, glass=glass, seg=8, bars=2, frame="#6d5a35")
        w.bay(W-side, W, base+.7, first, 4.4, base+.8, base+4., wall, rise=2.2, deep=.7, trim=trim, glass=glass, seg=8, bars=2, frame="#6d5a35")
        for i in range(3):
            a0, a1 = side+(W-2*side)*i/3, side+(W-2*side)*(i+1)/3
            w.bay(a0, a1, base+.7, first, 4., base+.8, base+4., wall, rise=2., deep=.7 if i != 1 else 1.1, trim=trim, glass=glass, seg=8, bars=2, frame="#6d5a35")
        w.band(first-.5, first, .4, trim)
        w.band(first+.02, first+.35, .2, trim)
        # First floor: loggia of pointed arches with rosettes over it.
        cols = 6
        for i in range(cols):
            a0, a1 = side+(W-2*side)*i/cols, side+(W-2*side)*(i+1)/cols
            w.bay(a0, a1, first+.35, first+6.7, (a1-a0)*.74, first+1.4, first+4.3, wall, rise=1.7, pointed=True, deep=.55, trim=trim, glass=glass, seg=8, bars=2, frame="#6d5a35")
            w.balusters(a0+.35, a1-.35, first+.35, trim, d=.18, high=1., pitch=.45)
        w.panel(side, W-side, first+6.7, top-1.7, wall)
        for i in range(cols+1):
            u = side+(W-2*side)*i/cols
            g.post(w.p(min(W-side-.3, max(side+.3, u)), 0, .12)[:2], .24, first+.4, first+4.5, trim, sides=8)
        for i in range(1, cols):
            u = side+(W-2*side)*i/cols
            rosette(g, w, u, first+7.35, 1.3, trim, "#4a463c")
        for i in (0, cols):
            rosette(g, w, side+(W-2*side)*i/cols+(.9 if i == 0 else -.9), first+7.35, .75, trim, "#4a463c")
        w.box(side, W-side, top-1.7, top-.5, 0, .1, "#8a5f3f")
        w.box(side-.2, W-side+.2, top-.5, top, 0, .55, trim)
        for i in range(9):
            u = side+(W-2*side)*(i+.5)/9
            w.box(u-.65, u+.65, top, top+.5, -.3, .1, trim)
            w.box(u-.3, u+.3, top+.5, top+1.4, -.25, .05, trim)
            g.beam(w.p(u, top+1.4, -.1), w.p(u, top+2.2, -.1), .16, trim, "stone")
            g.beam(w.p(u+1.15, top, -.1), w.p(u+1.15, top+1.5, -.1), .14, trim, "stone")
        # End bays stand forward: gothic window, carved panel, stepped gable.
        for u0 in (0, W-side):
            u1 = u0+side
            c = (u0+u1)/2
            sub = Front(g, w.p(u0, 0, .7)[:2], w.p(u1, 0, .7)[:2])
            sub.bay(0, side, first, top, 2.7, first+1.7, first+4.7, wall, rise=2., pointed=True, deep=.6, trim=trim, glass=glass, seg=8, bars=1, frame="#6d5a35")
            sub.box(side/2-2., side/2+2., first+7.4, top-1., 0, .08, "#dfd3a8")
            sub.box(side/2-1.7, side/2+1.7, first+1.3, first+1.6, 0, .9, trim)
            sub.balusters(side/2-1.6, side/2+1.6, first+1.6, trim, d=.85, pitch=.4)
            for s, flip in ((0, 1), (side, 0)):
                p, q = sub.p(s, 0)[:2], sub.p(s, 0, -.75)[:2]
                r = Front(g, q, p) if flip else Front(g, p, q)
                r.panel(0, r.size, first, top, wall)
            sub.box(-.3, side+.3, top-.55, top, -.6, .4, trim)
            for i, (half, rise) in enumerate(((3.4, 1.6), (2.5, 3.2), (1.6, 4.9), (.75, 6.4))):
                prev = (0, 1.6, 3.2, 4.9)[i]
                sub.box(side/2-half, side/2+half, top+prev, top+rise, -.55, .02, wall)
                for s in (-1, 1):
                    g.drum(sub.p(side/2+s*(half-.25), 0, -.26)[:2], [(.26, top+rise), (.05, top+rise+.9)], trim, sides=6)
            g.drum(sub.p(side/2, 0, -.26)[:2], [(.35, top+6.4), (.4, top+6.9), (.05, top+8.)], trim, sides=6)
            rosette(g, sub, side/2, top+3.7, .5, trim, "#3b372f")
            for s in (.25, side-.25):
                p = sub.p(s, 0, -.05)[:2]
                g.drum(p, [(.42, first), (.42, top-.5), (.75, top), (.6, top+2.), (.75, top+2.1), (.05, top+5.2)], trim, sides=8)
    g.lid(e[:-1], top-1.6, "#8d8672")
    # Parapet back so that the crown is not a bare plane from above.
    for a, b in zip(e[:-1], e[1:]):
        w = Front(g, a, b)
        if w.size > 12:
            w.box(0, w.size, top-2., top-1., -.4, -.02, wall)


def rosette(g, w, u, h, r, trim, dark):
    m = g.m["stone"]
    n = 10
    for i in range(n):
        a, b = TAU*i/n, TAU*(i+1)/n
        o = [(u+math.cos(t)*k, h+math.sin(t)*k) for t in (a, b) for k in (r*.72, r)]
        m.quad(w.p(*o[0], .1), w.p(*o[2], .1), w.p(*o[3], .1), w.p(*o[1], .1), trim)
        g.m["glass"].add([w.p(u, h, .05), w.p(*o[2], .05), w.p(*o[0], .05)], (0, 1, 2), dark)


def philharmonic(g, item):
    pts = item_points(g, item)
    wall, white, wood, gold = "#e2aa31", "#f3f0e6", "#4a2a1e", "#b9872f"
    ground = lambda p: g.ground(p)
    lo = g.low(pts)-.6
    # Corners of the plan (order of the sheet is kept when it was clockwise).
    near = lambda x, z: int(((pts-np.array([x, z]))**2).sum(1).argmin())
    corner, east, north = pts[near(-1002.5, 606.1)], pts[near(-952.8, 629.9)], pts[near(-926.1, 578.8)]
    inner, joint = pts[near(-996.5, 594.6)], pts[near(-984.2, 557.7)]
    base = ground(corner)
    c = np.array([-991.5, 580.])
    # Long wing along the street of turn 15: three rows of windows.
    top = base+13.8
    back = pts[near(-995.9, 539.0)]
    block = shp.orient_polygons(shp.Polygon([corner, east, north, back, joint, inner]))
    e = np.asarray(block.exterior.coords)[:, :2]
    for a, b in zip(e[:-1], e[1:]):
        w = Front(g, a, b)
        street = np.hypot(*(a-east))+np.hypot(*(b-corner)) < 1 or np.hypot(*(a-corner))+np.hypot(*(b-east)) < 1
        n = max(1, round(w.size/3.7))
        w.panel(0, w.size, lo, base+.6, wall)
        w.row(0, w.size, n, base+.6, base+4.2, 1.15, base+1.5, base+2.9, wall, rise=.5, deep=.25, trim=wall, glass=wood, seg=5)
        w.row(0, w.size, n, base+4.2, base+8., 1.25, base+5., base+7.2, wall, deep=.25, trim=white, glass=wood, bars=1)
        w.band(base+4.05, base+4.3, .15, white)
        w.band(base+7.9, base+8.3, .35, white)
        if street:
            # Dark wood gallery between two arched end bays.
            W = w.size
            for u0, u1 in ((0, 6.2), (W-6.2, W)):
                w.bay(u0, u1, base+8.3, top, 1.9, base+9.2, base+11.7, wall, rise=.95, deep=.3, trim=white, glass=wood, bars=1)
                for u in (u0+.5, u1-.5):
                    w.box(u-.42, u+.42, base+8.3, top, 0, .16, white)
                w.box(u0+1.6, u1-1.6, base+8.6, base+8.8, 0, .5, white)
            w.panel(6.2, W-6.2, base+8.3, base+9., wall)
            w.panel(6.2, W-6.2, top-.9, top, wall)
            w.box(6.6, W-6.6, base+8.5, base+9.6, -.05, .75, wood, "painted")
            w.panel(6.6, W-6.6, base+9.6, base+12.1, "#5a6468", .55, "glass")
            w.box(6.6, W-6.6, base+12.1, top-.5, -.05, .8, wood, "painted")
            m = round((W-13.2)/1.25)
            for i in range(m+1):
                u = min(W-6.7, max(6.7, 6.6+(W-13.2)*i/m))
                w.box(u-.07, u+.07, base+9.6, base+12.1, .5, .72, wood, "painted")
            for u in (6.6, W-6.6):
                w.box(u-.1, u+.1, base+9.6, base+12.1, -.05, .72, wood, "painted")
        else:
            w.row(0, w.size, n, base+8.3, top, 1.4, base+9.4, base+11.6, wall, rise=.7, deep=.25, trim=white, glass=wood, bars=1)
        w.box(0, w.size, top-.45, top, -.3, .55, white)
        w.box(0, w.size, top, top+.75, -.35, .02, wall)
    g.lid(e[:-1], top, "#b7923d")
    # Block of the corner, one step higher, with obelisks.
    f = Front(g, corner, east)
    t = f.t
    nrm = -f.n if (np.mean(pts, 0)-corner)@f.n > 0 else f.n
    f = Local((corner+t*7.8-nrm*5.4), nrm)
    r = f.rect(-7.6, 7.6, -5.2, 5.2)
    for w in g.fronts(r):
        w.panel(0, w.size, top, top+3.2, wall)
        w.box(0, w.size, top+2.7, top+3.2, -.2, .4, white)
        w.balusters(0, w.size, top+3.2, white, pitch=.7, high=1.)
    g.lid(r, top+3.2, "#c79a35")
    for x in (-6.4, 6.4):
        p = f(x, -3.6)
        g.drum(p, [(1.35, top+3.2), (1.1, top+5.4), (.8, top+7.2), (.6, top+7.3)], wall, sides=4, turn=math.atan2(t[1], t[0])+math.pi/4)
        g.drum(p, [(.1, top+7.3), (.1, top+9.6)], "#5e6468", "metal", 6)
        for h in (7.9, 8.5, 9.1):
            g.drum(p, [(.55, top+h), (.55, top+h+.08)], "#5e6468", "metal", 8)
    # Polygonal bay in dark wood on the corner of turn 15.
    p = corner+t*2.3-nrm*1.9
    oct_ = 10
    g.drum(p, [(3.5, base+8.), (4., base+8.5)], white, sides=oct_)
    g.drum(p, [(3.9, base+8.5), (3.9, base+9.7)], wood, "painted", oct_)
    g.drum(p, [(3.75, base+9.7), (3.75, base+12.4)], "#5a6468", "glass", oct_)
    g.drum(p, [(4.05, base+12.4), (4.05, base+13.7), (4.2, base+13.9)], wood, "painted", oct_)
    g.drum(p, [(4.2, base+13.9), (2.9, base+15.2), (.9, base+15.9)], gold, sides=oct_)
    for i in range(oct_):
        a = TAU*i/oct_
        for o in (0, .31):
            q = p+np.array([math.cos(a+o), math.sin(a+o)])*(3.85 if o == 0 else 3.68)
            g.beam((*q, base+9.7), (*q, base+12.4), .17, wood, "painted")
    # Rotunda: loggia with paired columns, balustraded terrace, drum, dome.
    b0 = ground(c+np.array([-14.5, 0]))
    R, n = 13.6, 28
    ang = [TAU*i/n for i in range(n)]
    ring = lambda r: [c+np.array([math.cos(a), math.sin(a)])*r for a in ang]
    hall = b0+6.6
    g.loft([(ring(R+.35), lo), (ring(R+.35), b0+1.)], white, cap=False)
    g.loft([(ring(R+.3), b0+1.02), (ring(R-1.7), b0+1.03)], white, cap=False)
    outer = ring(R)
    body = shp.Polygon(outer)
    for i, (a, b) in enumerate(zip(outer, np.roll(outer, -1, 0))):
        m = (a+b)/2
        if block.buffer(-1).contains(shp.Point(m)):
            continue
        w = Front(g, a, b)
        inner_w = Front(g, c+(a-c)*(1-1.7/R), c+(b-c)*(1-1.7/R))
        if i % 2:
            inner_w.bay(0, inner_w.size, b0+1., hall-.9, 1.6, b0+1.6, b0+4.4, wall, deep=.2, trim=white, glass=wood, bars=1)
        else:
            inner_w.panel(0, inner_w.size, b0+1., hall-.9, wall)
            for u in (.75, w.size-.75):
                q = w.p(u, 0, -.35)[:2]
                g.post(q, .27, b0+1.03, hall-1.25, white, sides=8)
                g.box(q, w.t, .8, .8, hall-1.25, hall-.95, white, "stone")
        w.box(0, w.size, hall-.95, hall, -1.75, .1, white)
        w.box(0, w.size, hall-.2, hall, 0, .5, white)
        w.balusters(0, w.size, hall, white, d=.35, pitch=.55)
        # Drum with blind arched panels.
        d0, d1 = c+(a-c)*.8, c+(b-c)*.8
        v = Front(g, d0, d1)
        if i % 2:
            v.bay(0, v.size, hall, b0+12.2, 1.75, hall+.9, hall+2.9, wall, rise=.87, deep=.14, trim=white, glass=white, seg=6)
        else:
            v.panel(0, v.size, hall, b0+12.2, wall)
        v.box(-.05, v.size+.05, b0+11.5, b0+12.2, 0, .55, white)
        v.box(0, v.size, b0+12.2, b0+13., -.3, .1, wall)
    g.lid(ring(R-.2), hall+.02, "#d8cdb0")
    dome = [(R*.8, b0+12.6)]+[(R*.76*math.cos(t_), b0+12.7+4.3*math.sin(t_)) for t_ in np.linspace(0, 1.32, 7)]
    g.drum(c, dome, gold, "metal", 28)
    for i in range(14):
        a = TAU*i/14
        for (r0, h0), (r1, h1) in zip(dome[1:-1], dome[2:]):
            u = np.array([math.cos(a), math.sin(a)])
            g.beam((*(c+u*r0), h0+.04), (*(c+u*r1), h1+.04), .16, "#d0a24a")
    h = dome[-1][1]
    g.drum(c, [(2.1, h-.2), (1.9, h+1.4), (2.2, h+1.5), (1.4, h+2.5), (.25, h+3.1), (.06, h+4.4)], "#c79a35", "metal", 10)
    # The belvedere and the lower tower at the far side of the rotunda.
    belvedere(g, inner+(c-inner)*.05+np.array([2.6, -1.6]), t, base, lo, 3.05, 22., 34., wall, white, gold)
    belvedere(g, joint+np.array([3.6, 1.6]), t, base, lo, 2.4, 16.5, 26., wall, white, gold)
    # Low round pavilion at the north end.
    p = pts[near(-1005.9, 547.3)]+np.array([6., -.6])
    b1 = ground(p)
    g.drum(p, [(5.7, lo), (5.7, b1+5.6)], wall, sides=16)
    g.drum(p, [(6.1, b1+5.2), (6.1, b1+5.8)], white, sides=16)
    g.drum(p, [(6., b1+5.8), (3.8, b1+7.6), (.6, b1+8.4)], gold, "metal", 16)


def belvedere(g, c, t, base, lo, half, shaft, high, wall, white, gold):
    """Square shaft, arched lantern with balconies, round upper lantern."""
    f = Local(c, np.array([t[1], -t[0]]))
    s = high/34
    r = f.rect(-half, half, -half, half)
    for w in g.fronts(r):
        w.panel(0, w.size, lo, base+shaft, wall)
        w.panel(w.size/2-.25, w.size/2+.25, base+shaft-6, base+shaft-2.6, "#4a3a22", .03)
        w.box(-.35, w.size+.35, base+shaft-.4, base+shaft, 0, .5, white)
    h = base+shaft
    k = f.rect(-half*.98, half*.98, -half*.98, half*.98)
    for w in g.fronts(k):
        w.bay(0, w.size, h, h+4.9*s+.6, w.size*.5, h+.2, h+2.8*s, white, rise=w.size*.25, deep=.5, trim=white, glass="#8a7a55", seg=8)
        w.box(w.size/2-1.5*s, w.size/2+1.5*s, h-.1, h+.12, 0, 1.1*s, white)
        w.balusters(w.size/2-1.5*s, w.size/2+1.5*s, h+.12, white, d=1.05*s, pitch=.4)
        w.box(-.45, w.size+.45, h+4.9*s+.2, h+4.9*s+.7, 0, .5, white)
        w.balusters(0, w.size, h+4.9*s+.7, white, d=.35, pitch=.5, high=.85)
    g.lid(k, h+4.9*s+.62, white)
    h2 = h+4.9*s+.65
    g.drum(f(0, 0), [(half*.3, h2), (half*.3, h2+3.4*s)], "#d9cfb6", sides=8)
    for i in range(8):
        a = TAU*i/8
        g.post(f(math.cos(a)*half*.62, math.sin(a)*half*.62), .17, h2, h2+3.4*s, white, sides=6)
    g.drum(f(0, 0), [(half*.8, h2+3.4*s), (half*.85, h2+3.9*s), (half*.45, h2+4.5*s), (.25, h2+5.*s)], white, sides=8)
    g.drum(f(0, 0), [(.3, h2+5.*s), (.5, h2+5.8*s), (.35, h2+6.4*s), (.04, h2+7.2*s)], "#d0a02f", "metal", 8)


def four_seasons(g, item):
    """Arcaded base, five floors, cornice and a copper mansard with domes."""
    pts = item_points(g, item)
    wall, trim, copper, glass = "#dccfae", "#e9dfc4", "#5f9684", "#38434a"
    lo = g.low(pts)-.6
    i = lambda x, z: int(((pts-np.array([x, z]))**2).sum(1).argmin())
    main = [pts[i(-686., 624.9)], pts[i(-657., 638.6)], pts[i(-655.2, 641.)], pts[i(-654.9, 644.3)], pts[i(-655.4, 646.9)],
            pts[i(-678.8, 695.8)], pts[i(-680.4, 697.9)], pts[i(-683.1, 699.2)], pts[i(-686.3, 699.7)], pts[i(-722.5, 682.7)]]
    annex = [pts[i(-681.9, 597.2)], pts[i(-640.8, 616.5)], pts[i(-649.5, 634.8)], pts[i(-683.2, 619.)]]
    for ring, drop in ((main, 0.), (annex, 3.6)):
        ring = np.asarray(shp.orient_polygons(shp.Polygon(ring)).exterior.coords)[:-1, :2]
        base = g.mid(ring)
        first, eaves, top = base+9.4, base+28.-drop, base+33.6-drop
        for w in g.fronts(ring):
            near = g.site.track.distance(shp.LineString([w.p(0, 0)[:2], w.p(w.size, 0)[:2]])) < 60 and (
                np.asarray(g.site.track.interpolate(g.site.track.project(shp.Point(w.p(w.size/2, 0)[:2]))).coords)[0]-w.p(w.size/2, 0)[:2])@w.n > 0
            w.panel(0, w.size, lo, base+.3, trim)
            if w.size < 5:
                w.panel(0, w.size, base+.3, eaves, wall)
                for h in np.arange(first+1, eaves-2.4, 3.5):
                    if w.size > 2:
                        w.panel(w.size/2-.55, w.size/2+.55, h, h+2.2, glass, .03, "glass")
            else:
                n = max(2, round(w.size/5.2))
                w.row(0, w.size, n, base+.3, first, 3.7, base+.35, base+5.5, wall, rise=1.85, deep=2.4 if near else .4, trim=trim,
                      glass="#4a4840" if near else glass, seg=8 if near else 4)
                m = max(3, round(w.size/3.4))
                fh = (eaves-1.-first)/5
                for k in range(5):
                    h = first+fh*k
                    if near:
                        w.row(0, w.size, m, h, h+fh, 1.3, h+.75, h+fh-.6, wall, deep=.3, trim=trim, glass=glass, bars=1, frame="#6d675c")
                        for j in range(m):
                            u = w.size*(j+.5)/m
                            if (j+k) % 2 == 0 and 0 < k < 4:
                                w.box(u-.95, u+.95, h+.55, h+.72, 0, .75, trim)
                                w.panel(u-.95, u+.95, h+1.6, h+1.66, "#26292b", .72, "painted")
                                for s in np.linspace(-.9, .9, 6):
                                    w.panel(u+s-.025, u+s+.025, h+.72, h+1.62, "#26292b", .72, "painted")
                    else:
                        w.panel(0, w.size, h, h+fh, wall)
                        for j in range(m):
                            u = w.size*(j+.5)/m
                            w.panel(u-.65, u+.65, h+.75, h+fh-.6, glass, .03, "glass")
                w.panel(0, w.size, eaves-1., eaves, wall)
            w.band(first-.45, first, .45, trim)
            w.band(first+(eaves-1-first)/5-.15, first+(eaves-1-first)/5+.1, .22, trim)
            w.box(-.1, w.size+.1, eaves-.75, eaves, -.02, 1.05, trim)
            if near and w.size > 5:
                w.balusters(0, w.size, eaves, trim, d=.6, pitch=1.)
        # Mansard leans back, round dormers in the slope.
        poly = shp.Polygon(ring)
        c = np.asarray(poly.centroid.coords)[0]
        inner = np.asarray(ring)
        sl = 2.2
        lean = [tuple(p) for p in inset_ring(inner, sl)]
        for a, b, q0, q1 in zip(inner, np.roll(inner, -1, 0), np.asarray(lean), np.roll(np.asarray(lean), -1, 0)):
            g.m["painted"].quad((*a, eaves), (*q0, top), (*q1, top), (*b, eaves), copper)
            w = Front(g, a, b, "painted")
            if w.size > 6:
                for j in range(round(w.size/4.4)):
                    u = w.size*(j+.5)/round(w.size/4.4)
                    w.bay(u-.95, u+.95, eaves+.4, eaves+3.4, 1.2, eaves+.9, eaves+2.1, "#d9d3bd", rise=.6, deep=.12, glass=glass, seg=5)
                    w.box(u-.95, u+.95, eaves+3.4, eaves+3.6, -1.6, .1, copper)
                    for s, fl in ((-.95, 1), (.95, 0)):
                        p, q = w.p(u+s, 0)[:2], w.p(u+s, 0, -1.7)[:2]
                        (Front(g, q, p, "painted") if fl else Front(g, p, q, "painted")).panel(0, 1.7, eaves+.4, eaves+3.4, "#d9d3bd")
        g.lid(lean, top, "#86a096", "painted")
        w0 = g.fronts(lean, "painted")
        for w in w0:
            w.box(0, w.size, top, top+.3, -.3, .1, "#7fae9e")
        for s in (-.25, .1, .4):
            p = c+(inner[0]-c)*s
            g.box(p, w0[0].t, 5, 3, top, top+2., "#c9c3b0", "painted")
    # Rounded corner towers of the main block, the southern one is the tallest.
    base = g.mid(np.asarray(main))
    eaves = base+28.
    for p, r, big in ((np.array([-683.6, 696.2]), 4.3, 1.), (np.array([-658.2, 643.3]), 3.9, .55), (np.array([-719.6, 681.6]), 3.2, .5)):
        g.drum(p, [(r, base+9.4), (r, eaves-.7), (r+.8, eaves-.6), (r+.8, eaves)], wall, sides=16, cap=False)
        n = 16
        for i in range(n):
            a = TAU*(i+.5)/n
            u = np.array([math.cos(a), math.sin(a)])
            for k in range(5):
                h = base+10.4+k*3.5
                if i % 2:
                    q = p+u*(r*math.cos(math.pi/n)+.04)
                    s = np.array([-u[1], u[0]])
                    g.m["glass"].face(q-s*.5, q+s*.5, h, h+2.2, glass)
        g.drum(p, [(r+.1, eaves), (r, eaves+3.8*big+1.6)], wall if big == 1. else copper, sides=16)
        h = eaves+3.8*big+1.6
        if big == 1.:
            for i in range(8):
                a = TAU*(i+.5)/8
                u = np.array([math.cos(a), math.sin(a)])
                s = np.array([-u[1], u[0]])
                g.m["glass"].face(p+u*(r+.05)-s*.6, p+u*(r+.05)+s*.6, eaves+1.2, h-1., glass)
            g.drum(p, [(r+.6, h-.3), (r+.6, h)], trim, sides=16)
        z = 5.2*(.55+.45*big)
        g.drum(p, [(r*math.cos(t)+.1, h+z*math.sin(t)) for t in np.linspace(0, 1.25, 6)], copper, "painted", 16)
        h += z*.95
        g.drum(p, [(1.1*big+.2, h), (1.1*big+.2, h+1.9*big+.6)], trim, "painted", 8)
        h += 1.9*big+.6
        g.drum(p, [(1.4*big+.2, h), (.8*big, h+1.2*big+.2), (.12, h+2.2*big+.3), (.04, h+6.*big+1)], copper, "painted", 8)


def inset_ring(ring, d):
    """Move every edge of a counter-clockwise ring inwards, same count."""
    q = np.asarray(ring, float)
    out = []
    for i in range(len(q)):
        a, b, c = q[i-1], q[i], q[(i+1) % len(q)]
        t0, t1 = (b-a)/np.hypot(*(b-a)), (c-b)/np.hypot(*(c-b))
        n0, n1 = np.array([-t0[1], t0[0]]), np.array([-t1[1], t1[0]])
        m = n0+n1
        m /= np.hypot(*m)
        out.append(b+m*min(d/max(.35, m@n0), 2.4*d))
    return out


def museum(g, item):
    """Stone temple of 1961: giant order over a high base with steps."""
    poly, f = g.frame(item)
    q = f.to(np.asarray(poly.exterior.coords)[:-1])
    (x0, y0), (x1, y1) = q.min(0), q.max(0)
    ring = f.rect(x0, x1, y0, y1)
    wall, trim, glass = "#d8caa8", "#e5d9bb", "#444a4d"
    lo = g.low(ring)-.6
    base = max(g.ground(f(0, y1+1)), g.ground(f(0, y0-1)))
    first, cap, top = base+3.6, base+16.4, base+21.6
    setback = 3.4
    core = f.rect(x0+setback, x1-setback, y0+setback, y1-setback)
    for k, w in enumerate(g.fronts(ring)):
        w.panel(0, w.size, lo, first, trim)
        w.band(first-.4, first, .25, "#eee4ca")
        n = round(w.size/4.9)
        for i in range(n+1):
            u = min(w.size-1.1, max(1.1, w.size*i/n))
            p = w.p(u, 0, -1.1)[:2]
            g.box(p, w.t, 1.9, 1.9, first, first+.5, trim, "stone")
            g.drum(p, [(.78, first+.5), (.66, cap-1.7), (.8, cap-1.5), (1.05, cap-.45)], trim, sides=12, cap=False)
            g.box(p, w.t, 2.1, 2.1, cap-.45, cap, trim, "stone")
        w.box(0, w.size, cap, cap+1.6, -2.2, 0, trim)
        w.box(-.5, w.size+.5, cap+1.6, cap+2.3, -2.2, .8, "#eee4ca")
        w.panel(.4, w.size-.4, cap+2.3, top, wall, -.4)
        for u in np.arange(.9, w.size-.5, 1.4):
            w.box(u-.2, u+.2, cap+1.25, cap+1.6, 0, .55, "#eee4ca")
        w.box(.3, w.size-.3, top-.4, top, -.8, -.2, "#eee4ca")
    g.lid(ring, first, "#c9bda0")
    g.lid(f.rect(x0+.4, x1-.4, y0+.4, y1-.4), top-.1, "#a59d8d")
    g.under(shp.orient_polygons(shp.Polygon(ring)), cap, "#c4b795", "stone")
    for w in g.fronts(core):
        n = round(w.size/4.9)
        w.row(0, w.size, n, first, cap, 2.1, first+1., first+5.2, wall, deep=.35, trim=trim, glass=glass, bars=1)
        for i in range(n):
            u = w.size*(i+.5)/n
            w.box(u-1.3, u+1.3, first+7.2, first+10.4, 0, .1, trim)
            w.panel(u-.95, u+.95, first+7.5, first+10.1, glass, .13, "glass")
    # Dome between the two courts.
    c = f((x0+x1)/2, (y0+y1)/2)
    g.drum(c, [(9.4, top-.2), (9.4, top+2.6), (9.8, top+2.7)], trim, sides=24)
    g.drum(c, [(9.2*math.cos(t), top+2.7+5.2*math.sin(t)) for t in np.linspace(0, 1.45, 7)], "#e9e8e2", "painted", 24)
    # Steps down to the avenue, clear of the stand in front of it.
    w = g.fronts(ring)[0]
    taken = shp.union_all([g.plan(v) for v in g.items if v["kind"] == "grandstand"]).union(g.keep)
    for k in range(7):
        r = f.rect(x0+6, x1-6, y1, y1+(7-k)*.75)
        if shp.Polygon(r).intersects(taken.buffer(.3)):
            continue
        h = first-.5*(7-k)
        for s in (0, 1, 3):
            v = g.fronts(r)[s]
            v.panel(0, v.size, lo, h, "#d9cdae")
        g.lid(r, h, "#e2d8bd")


def hajinski(g, item):
    """Gothic mansion of 1912: gable, bow windows and the belvedere tower."""
    pts = item_points(g, item)
    wall, trim, glass, silver = "#d9c7a0", "#e7dabb", "#3f4648", "#b4babd"
    base = float(np.min(g.site.ground.height(np.asarray(pts))))+.4
    lo = base-1.4
    top = base+21.
    hs = [0, 4.6, 8.8, 13., 17.1, 21.]
    ring = np.asarray(shp.orient_polygons(shp.Polygon(pts)).exterior.coords)[:-1, :2]
    for w in g.fronts(ring):
        n = max(2, round(w.size/3.1))
        w.panel(0, w.size, lo, base, "#b9a884")
        for k in range(5):
            h0, h1 = base+hs[k], base+hs[k+1]
            kind = dict(rise=.65) if k in (0, 3) else dict(rise=.8, pointed=True) if k == 4 else {}
            w.row(0, w.size, n, h0, h1, 1.35, h0+(1.1 if k else .5), h1-1.5, wall, deep=.35, trim=trim, glass=glass, bars=1, seg=6, ledge=k > 0, **kind)
            if k:
                w.band(h0-.14, h0+.1, .18, trim)
        w.box(-.2, w.size+.2, top-.5, top, -.02, .6, trim)
        for u in np.arange(.8, w.size-.4, .95):
            w.box(u-.17, u+.17, top-1.05, top-.5, 0, .32, trim)
        for u in np.arange(.6, w.size-.4, 1.5):
            w.box(u-.42, u+.42, top, top+.8, -.35, 0, trim)
    # Steep metal roof set back from the parapet.
    inner = inset_ring(ring, 1.1)
    ridge = inset_ring(ring, 3.6)
    g.loft([(inner, top), (ridge, top+2.6)], "#8a8f92", "metal")
    # Bow windows and gables on the two long street fronts.
    i = lambda x, z: int(((ring-np.array([x, z]))**2).sum(1).argmin())
    south = Front(g, ring[i(-430.8, 351.9)], ring[i(-460.7, 347.8)])
    if (np.mean(ring, 0)-ring[i(-430.8, 351.9)])@south.n > 0:
        south = Front(g, ring[i(-460.7, 347.8)], ring[i(-430.8, 351.9)])
    east = Front(g, ring[i(-430.8, 351.9)], ring[i(-428.1, 333.)])
    if (np.mean(ring, 0)-ring[i(-430.8, 351.9)])@east.n > 0:
        east = Front(g, ring[i(-428.1, 333.)], ring[i(-430.8, 351.9)])
    corner = ring[i(-430.8, 351.9)]
    for w, u in ((south, south.size*.42), (east, east.size*.5)):
        for k in range(1, 4):
            h0, h1 = base+hs[k], base+hs[k+1]
            p0, p1, p2, p3 = (w.p(u+a, 0, d)[:2] for a, d in ((-2.3, 0), (-1.4, 1.2), (1.4, 1.2), (2.3, 0)))
            for a, b in ((p0, p1), (p1, p2), (p2, p3)):
                s = Front(g, a, b)
                s.row(0, s.size, 2 if s.size > 2 else 1, h0, h1, .95, h0+1.1, h1-1.1, trim, rise=.45, deep=.2, trim=trim, glass=glass, seg=5)
                s.band(h0-.15, h0+.2, .12, wall)
        g.under(shp.orient_polygons(shp.Polygon([p0, p1, p2, p3])), base+hs[1], trim, "stone")
        g.lid([p0, p1, p2, p3], base+hs[4], trim)
        w.balcony(u-1.5, u+1.5, base+hs[4]+.05, 1.1, trim, "#2c3032")
        for a, b, d in ((4.6, 1.9, 0), (3.6, 3.5, 1.9), (2.5, 5., 3.5), (1.3, 6.3, 5.)):
            w.box(u-a, u+a, top+d, top+b, -.6, .06, wall)
            for s in (-1, 1):
                g.drum(w.p(u+s*(a-.25), 0, -.27)[:2], [(.24, top+b), (.04, top+b+.9)], trim, sides=6)
        g.drum(w.p(u, 0, -.27)[:2], [(.4, top+6.3), (.3, top+7.), (.04, top+8.4)], trim, sides=6)
        rosette(g, w, u, top+2.7, 1.05, trim, "#4a4f50")
        for s in (-4.9, 4.9):
            q = w.p(u+s, 0, .1)[:2]
            g.drum(q, [(.1, top-3.4), (.5, top-2.6), (.5, top+2.), (.62, top+2.1), (.05, top+3.8)], trim, sides=8)
        for s in (-7.6, 7.6):
            if 1.4 < u+s < w.size-1.4:
                for k in (1, 2, 3):
                    w.balcony(u+s-1.05, u+s+1.05, base+hs[k]+.9, .9, trim, "#2c3032")
    # Corner tower.
    c = corner+(np.mean(ring, 0)-corner)/np.hypot(*(np.mean(ring, 0)-corner))*1.6
    turn = math.pi/8
    g.drum(c, [(2.75, lo), (2.75, top+2.)], wall, sides=8, turn=turn, cap=False)
    for k in range(8):
        a = TAU*k/8
        u = np.array([math.cos(a), math.sin(a)])
        s = np.array([-u[1], u[0]])
        q = c+u*(2.75*math.cos(math.pi/8)+.04)
        for h in hs[1:5]:
            g.m["glass"].face(q-s*.5, q+s*.5, base+h+1., base+h+2.9, glass)
        # Open belvedere: piers and a dark round arch on every side.
        r = 2.75*math.cos(math.pi/8)
        a0, a1 = c+u*r-s*r*.414, c+u*r+s*r*.414
        w = Front(g, a0, a1)
        if w.n@u < 0:
            w = Front(g, a1, a0)
        w.bay(0, w.size, top+2., top+7.2, 1.35, top+3., top+5.2, trim, rise=.68, deep=.5, trim=wall, glass="#5a5140", seg=6)
        w.balusters(.1, w.size-.1, top+2.1, trim, d=.45, pitch=.45)
    for h in (top+1.7, top+7.):
        g.drum(c, [(3.3, h), (3.3, h+.35)], trim, sides=8, turn=turn)
        g.under(shp.orient_polygons(shp.Polygon([c+3.3*np.array([math.cos(turn+TAU*k/8), math.sin(turn+TAU*k/8)]) for k in range(8)])), h, trim, "stone")
    h = top+7.35
    g.drum(c, [(2.5, h), (2.6, h+.8), (2.1, h+1.5), (1.5, h+1.9), (1.5, h+3.1)], silver, "metal", 12)
    g.drum(c, [(1.75, h+3.1), (1.95, h+3.8), (1.5, h+4.7), (.5, h+5.3), (.12, h+5.9), (.03, h+8.4)], silver, "metal", 12)


def city_hall(g, item):
    """Baroque town hall of 1904: brick panels, stone orders, clock tower."""
    pts = item_points(g, item)
    poly, f = g.frame(item)
    brick, stone, glass, roof = "#a96a4e", "#dccfae", "#40464a", "#7f8486"
    ring = np.asarray(shp.orient_polygons(shp.Polygon(pts)).exterior.coords)[:-1, :2]
    q = f.to(ring)
    face = ring[q[:, 1] > q[:, 1].max()-9]
    base = g.mid(face)
    lo = g.low(ring)-.6
    top = base+18.4
    hs = (0, 6., 12.6, 17.2)
    for w in g.fronts(ring):
        if w.size < 6:
            w.panel(0, w.size, lo, top, stone)
            w.box(0, w.size, top-.8, top, 0, .7, stone)
            continue
        street = w.n@f.n > .5 and f.to(w.p(w.size/2, 0)[:2])[1] > q[:, 1].max()-9
        n = max(2, round(w.size/4.3))
        w.panel(0, w.size, lo, base, "#a89c80")
        w.row(0, w.size, n, base, base+hs[1], 1.9, base+1., base+3.7, stone, rise=.95, deep=.4, trim=stone, glass=glass, bars=1)
        w.row(0, w.size, n, base+hs[1], base+hs[2], 1.7, base+hs[1]+1., base+hs[1]+4., brick, rise=.85, deep=.35, trim=stone, glass=glass, bars=1, ledge=True)
        w.row(0, w.size, n, base+hs[2], top, 1.5, base+hs[2]+1., base+hs[2]+3.4, brick, deep=.3, trim=stone, glass=glass, bars=1, ledge=True)
        for i in range(n+1):
            u = min(w.size-.45, max(.45, w.size*i/n))
            if street:
                for o in ((-.0,) if 0 < i < n else (0,)):
                    g.post(w.p(u+o, 0, .28)[:2], .36, base+hs[1]+.2, top-1.4, stone, sides=8)
                w.box(u-.45, u+.45, top-1.4, top-.8, 0, .72, stone)
            else:
                w.box(u-.35, u+.35, base+hs[1], top-.8, 0, .18, stone)
        w.box(-.1, w.size+.1, base+hs[1]-.45, base+hs[1]+.1, 0, .6 if street else .3, stone)
        w.box(-.1, w.size+.1, top-.8, top, -.02, .85, stone)
        w.balusters(0, w.size, top, stone, d=.3, pitch=1.1 if street else 2.4)
    g.loft([(ring, top), (inset_ring(ring, 2.2), top+2.4)], roof, "metal")
    # Clock tower over the portal in the projecting centre.
    front = max((w for w in g.fronts(ring) if w.size > 12 and w.n@f.n > .9), key=lambda w: f.to(w.p(w.size/2, 0)[:2])[1])
    c = front.p(front.size/2, 0, -3.9)[:2]
    k = Local(c, front.n)
    front.box(front.size/2-3.8, front.size/2+3.8, top, top+1.4, -.6, .3, stone)
    r = k.rect(-3.5, 3.5, -3.5, 3.5)
    for w in g.fronts(r):
        w.panel(0, w.size, top, top+3.4, brick)
        for u in (.5, w.size-.5):
            w.box(u-.5, u+.5, top, top+11.6, 0, .2, stone)
        w.bay(0, w.size, top+3.4, top+7.6, 2., top+4., top+5.8, brick, rise=1., deep=.5, trim=stone, glass=glass)
        w.panel(0, w.size, top+7.6, top+11.6, stone)
        n = 14
        disc = [w.p(w.size/2+1.35*math.cos(TAU*i/n), top+9.5+1.35*math.sin(TAU*i/n), .08) for i in range(n)]
        g.m["painted"].add(disc, [i for j in range(1, n-1) for i in (0, j+1, j)], "#f1efe6")
        g.beam(w.p(w.size/2, top+9.5, .13), w.p(w.size/2+.3, top+10.5, .13), .1, "#23282c", "painted", .04)
        g.beam(w.p(w.size/2, top+9.5, .13), w.p(w.size/2-.7, top+9.8, .13), .12, "#23282c", "painted", .04)
        w.box(-.4, w.size+.4, top+11.3, top+12., 0, .6, stone)
        w.box(-.3, w.size+.3, top+3.1, top+3.5, 0, .4, stone)
    g.lid(r, top+12., stone)
    t = math.atan2(k.u[1], k.u[0])+math.pi/4
    g.drum(c, [(4.6, top+12.), (4.3, top+13.6), (3.1, top+15.4), (2.1, top+16.2)], roof, "metal", 4, turn=t)
    g.drum(c, [(1.5, top+16.2), (1.5, top+18.6)], stone, sides=8)
    g.drum(c, [(1.9, top+18.6), (1.5, top+19.8), (.4, top+20.6), (.05, top+24.)], roof, "metal", 8)
    for w, s in ((front, 1.6), (front, front.size-1.6)):
        p = w.p(s, 0, -1.8)[:2]
        g.drum(p, [(2.3, top), (2.3, top+1.6), (2., top+3.), (.9, top+4.4), (.1, top+5.), (.04, top+7.)], roof, "metal", 10)


def puppet_theatre(g, item):
    """Old seafront cinema: two high floors, arches, statues on the parapet."""
    pts = item_points(g, item)
    poly, f = g.frame(item)
    wall, trim, glass = "#e4dbc4", "#f0ead9", "#4a4f52"
    ring = np.asarray(shp.orient_polygons(shp.Polygon(pts)).exterior.coords)[:-1, :2]
    base, lo = g.mid(ring), g.low(ring)-.6
    top = base+12.4
    for w in g.fronts(ring):
        w.panel(0, w.size, lo, base+.9, "#c9bfa6")
        if w.size < 5:
            w.panel(0, w.size, base+.9, top, wall)
        else:
            n = max(1, round(w.size/4.1))
            w.row(0, w.size, n, base+.9, base+6.6, 2.1, base+1., base+4.3, wall, rise=1.05, deep=.45, trim=trim, glass=glass, bars=1)
            w.row(0, w.size, n, base+6.6, top, 1.6, base+7.8, base+10.2, wall, rise=.8, deep=.35, trim=trim, glass=glass, bars=1, ledge=True)
            for i in range(n+1):
                u = min(w.size-.4, max(.4, w.size*i/n))
                w.box(u-.32, u+.32, base+6.8, top-.7, 0, .16, trim)
        w.band(base+6.35, base+6.75, .3, trim)
        w.box(-.1, w.size+.1, top-.65, top, -.02, .7, trim)
        w.balusters(0, w.size, top, trim, d=.25, pitch=1.2)
    g.lid(ring, top, "#c9c4b8")
    q = f.to(ring)
    front = max(g.fronts(ring), key=lambda w: w.size*(w.n@f.n > .9))
    W = front.size
    # Entrance porch with four columns and figures above.
    if g.free(front.p(W/2, 0, 3.)[:2], 1.):
        front.box(W/2-6., W/2+6., base+6., base+6.7, 0, 2.8, trim)
        front.balusters(W/2-6., W/2+6., base+6.7, trim, d=2.7, pitch=.7)
        for u in (-5.4, -1.9, 1.9, 5.4):
            p = front.p(W/2+u, 0, 2.3)[:2]
            g.drum(p, [(.48, g.ground(p)-.3), (.48, base+.5), (.38, base+.6), (.33, base+5.5), (.55, base+6.)], trim, sides=10)
    front.box(W/2-6.2, W/2+6.2, top, top+2.2, -.7, .1, wall)
    front.box(W/2-6.5, W/2+6.5, top+2.2, top+2.5, -.9, .3, trim)
    for u in (-W/2+1.2, -5.4, -1.8, 1.8, 5.4, W/2-1.2):
        h = top+(2.5 if abs(u) < 6 else .95)
        figure(g, front.p(W/2+u, 0, -.3)[:2], h, 2.2, "#d9d2be")


def figure(g, p, h, high, tint, mat="stone"):
    """Draped standing figure, only a silhouette."""
    s = high/2.2
    g.drum(p, [(.34*s, h), (.27*s, h+1.*s), (.34*s, h+1.5*s), (.14*s, h+1.76*s), (.17*s, h+1.95*s), (.05, h+2.2*s)], tint, mat, 6)


def metro(g, item):
    """Glass pyramid that rises from the pavement, white ribs."""
    pts = item_points(g, item)
    base = g.mid(pts)
    lo = g.low(pts)-.3
    c = np.mean(pts, 0)
    apex = np.array([*(c+(pts[int(((pts-c)**2).sum(1).argmin())]-c)*.35), base+10.4])
    n = 9
    for a, b in zip(pts, np.roll(pts, -1, 0)):
        w = Front(g, a, b)
        w.panel(0, w.size, lo, base+.5, "#c9c5ba")
        A, B = np.array([*a, base+.5]), np.array([*b, base+.5])
        g.m["glass"].add([tuple(A), tuple(apex), tuple(B)], (0, 1, 2), "#6fa3ab")
        off = np.array([*(w.n*.07), .05])
        for i in range(1, n):
            t = i/n
            p, q = A+(apex-A)*t, B+(apex-B)*t
            g.beam(tuple(p+off), tuple(q+off), .13, "#eef0ee", "painted")
        m = round(w.size/3)
        for i in range(1, m):
            t = i/m
            p = A+(B-A)*t
            # Rods parallel to the hips stop at the opposite hip.
            q = A+(apex-A)*(1-t)*1. if False else p+(apex-A)*(1-t)
            g.beam(tuple(p+off), tuple(q+off), .07, "#dfe6e6", "painted")
        g.beam(tuple(A), tuple(apex), .28, "#eef0ee", "painted")


def park_bulvar(g, item):
    """Two long barrel roofs, egg shaped glass atria and the white fins."""
    poly, f = g.frame(item)
    q = f.to(np.asarray(poly.exterior.coords)[:-1])
    (x0, y0), (x1, y1) = q.min(0), q.max(0)
    ring = f.rect(x0, x1, y0, y1)
    base = max(g.mid(ring), float(np.median(g.site.ground.height(np.array([f(x, y1+4) for x in np.linspace(x0, x1, 9)]))))-.5)
    lo = g.low(ring)-.8
    grey, white, teal = "#9da4a8", "#e4e7e7", "#4f9aa0"
    xa, xb = x0+20, x1-24
    depth = y1-y0
    # Solid base storey of the whole mall, glazed with balconies at the ends.
    body = f.rect(xa, xb, y0+4, y1-4)
    for w in g.fronts(body, "painted"):
        n = max(4, round(w.size/7))
        w.panel(0, w.size, lo, base+.4, "#a9adad")
        for k in range(3):
            h = base+.4+k*5
            w.panel(0, w.size, h, h+5, "#3f6a72", 0, "glass")
            w.box(0, w.size, h+4.1, h+5, -.1, .9, white)
            for i in range(n+1):
                u = min(w.size-.15, max(.15, w.size*i/n))
                w.box(u-.13, u+.13, h, h+4.1, 0, .2, white)
    g.lid(body, base+15.4, "#a2a6a6", "painted")
    # Barrel halves: a quarter ellipse falling to the avenue and to the sea.
    segs = 9
    for side in (1, -1):
        for part in ((xa-7, (xa+xb)/2-13), ((xa+xb)/2+13, xb+7)):
            mid = (part[0]+part[1])/2
            ys, hs = [], []
            for t in np.linspace(0, math.pi/2, segs):
                ys.append((depth*.12)+(depth*.42)*math.sin(t))
                hs.append(base+7.5+15.5*math.cos(t))
            for (ya, ha), (yb, hb) in zip(zip(ys, hs), zip(ys[1:], hs[1:])):
                for k in range(6):
                    p0 = part[0]+(part[1]-part[0])*k/6
                    p1 = part[0]+(part[1]-part[0])*(k+1)/6
                    bend = lambda x: 1.8*(1-((x-mid)/(part[1]-part[0])*2)**2)
                    a = [(*f(x, side*(y0+y1)/2*0+side*y), h+bend(x)) for x, y, h in ((p0, ya, ha), (p1, ya, ha), (p1, yb, hb), (p0, yb, hb))]
                    a = a if side > 0 else a[::-1]
                    g.m["metal"].quad(*a, grey if k % 2 else "#a8afb2")
                    under = [(x, z, h-.6) for x, z, h in a[::-1]]
                    g.m["painted"].quad(*under, "#c9cdcd")
            # Ribbed white wall that leans under the shell.
            wy = side*(depth*.5-.5)
            A, B = f(part[0]+3, wy), f(part[1]-3, wy)
            w = Front(g, A, B, "painted") if side < 0 else Front(g, f(part[0]+3, wy), f(part[1]-3, wy), "painted")
            if w.n@f.n*side < 0:
                w = Front(g, B, A, "painted")
            for k in range(5):
                h = base+.3+k*1.75
                w.box(0, w.size, h, h+1.45, -1.6-k*.5, .3-k*.28, white)
                w.panel(0, w.size, h+1.45, h+1.75, "#39464b", -.2-k*.3)
            # Arched gable at both ends of the shell.
            for x, s in ((part[0], -1), (part[1], 1)):
                fan = [f(x-s*2.5, side*ys[0]), *[f(x-s*2.5, side*y) for y in ys]]
                hh = [base+7.5, *[h for h in hs]]
                pts3 = [(*p, h-.4) for p, h in zip(fan, hh)]
                idx = [i for k in range(1, len(pts3)-1) for i in (0, k, k+1)]
                g.m["glass"].add(pts3, idx, "#3f6a72")
                g.m["glass"].add(pts3, idx[::-1], "#3f6a72")
    # Skylight over the central block and a fin on each side of it.
    c = (xa+xb)/2
    r = f.rect(c-13, c+13, y0+10, y1-10)
    for w in g.fronts(r, "painted"):
        w.panel(0, w.size, base+15.4, base+19.5, "#3f6a72", 0, "glass")
        w.box(0, w.size, base+19.5, base+20.2, -.4, .5, white)
    g.lid(r, base+19.8, "#8fb0b3", "painted")
    for side in (1, -1):
        for x in (c-12.6, c+12.6):
            foot, tip = side*(depth*.5-1), side*(depth*.5-15)
            for flip in (0, 1):
                p = [(*f(x, foot), base+.2), (*f(x, foot), base+17.), (*f(x, foot-side*3), base+27.5), (*f(x, tip), base+15.4), (*f(x, tip), base+.2)]
                p = p[::-1] if flip else p
                g.m["painted"].add([(a+(.2 if flip else -.2)*f.u[0], b+(.2 if flip else -.2)*f.u[1], h) for a, b, h in p], (0, 1, 2, 0, 2, 3, 0, 3, 4), white)
    # Egg shaped atria, triangulated panes in two teals.
    for x, r in ((xa-6, 12.), (xb+10, 14.)):
        cc = f(x, 0)
        prof = [(r*math.cos(t)**.75, base+.2+(24. if r > 13 else 21.)*math.sin(t)) for t in np.linspace(0, 1.5, 9)]
        n = 18
        for j, ((r0, h0), (r1, h1)) in enumerate(zip(prof, prof[1:])):
            for i in range(n):
                a0, a1 = TAU*(i+.5*(j % 2))/n, TAU*(i+1+.5*(j % 2))/n
                b0, b1 = TAU*(i+.5*((j+1) % 2)+(j % 2))/n, TAU*(i+1+.5*((j+1) % 2)+(j % 2))/n
                P = lambda a, rr, h: (*(cc+np.array([math.cos(a), math.sin(a)])*rr), h)
                g.m["glass"].add([P(a0, r0, h0), P(b0, r1, h1), P(a1, r0, h0)], (0, 1, 2), teal if (i+j) % 3 else "#86c4c4")
                g.m["glass"].add([P(b0, r1, h1), P(b1, r1, h1), P(a1, r0, h0)], (0, 1, 2), "#3f858c" if (i+2*j) % 4 else "#9fd2d0")


# --------------------------------------------------------------------- fortress
def merlons(g, w, h, d, tint, pitch=1.75, wide=1.12, high=1.25, thick=.5):
    """Rounded battlements along a wall, both faces."""
    n = max(1, round(w.size/pitch))
    m = g.m["rubble"]
    for i in range(n):
        c = w.size*(i+.5)/n
        arc = [(c-wide/2*math.cos(k*math.pi/4), h+high-wide*.42+wide*.42*math.sin(k*math.pi/4)) for k in range(5)]
        pts = [(c-wide/2, h)]+arc+[(c+wide/2, h)]
        for off, flip in ((d, 0), (d-thick, 1)):
            idx = [q for k in range(1, len(pts)-1) for q in (0, k, k+1)]
            m.add([w.p(u, y, off) for u, y in pts], idx[::-1] if flip else idx, tint)
        for (u0, y0), (u1, y1) in zip(pts, pts[1:]):
            m.quad(w.p(u0, y0, d-thick), w.p(u1, y1, d-thick), w.p(u1, y1, d), w.p(u0, y0, d), tint)
    return n


def rampart(g, a, b, high, tint, lo=None, arches=()):
    """Curtain with walk, parapet and slits. The outside is on the right."""
    w = Front(g, a, b, "rubble")
    h = [g.ground(w.p(u, 0, .6)[:2]) for u in np.linspace(0, w.size, 5)]
    base = float(np.median(h))
    lo = min(h+[g.ground(w.p(u, 0, -3)[:2]) for u in (0, w.size/2, w.size)])-.7
    top = base+high
    thick = 2.4
    u = 0.
    for c, wide, spring in arches:
        w.panel(u, c-wide/2-.9, lo, top, tint)
        w.bay(c-wide/2-.9, c+wide/2+.9, base-.05, top, wide, base-.02, base+spring, tint, rise=wide*.56, pointed=True,
              deep=thick, trim="#a89068", glass="#3a332a", seg=8)
        w.panel(c-wide/2-.9, c+wide/2+.9, lo, base-.05, tint)
        u = c+wide/2+.9
    w.panel(u, w.size, lo, top, tint)
    back = Front(g, w.p(w.size, 0, -thick)[:2], w.p(0, 0, -thick)[:2], "rubble")
    back.panel(0, back.size, lo, top-1.1, tint)
    g.m["rubble"].quad(w.p(0, top-1.1, -thick), w.p(w.size, top-1.1, -thick), w.p(w.size, top-1.1, -.55), w.p(0, top-1.1, -.55), "#a5906b")
    g.m["rubble"].quad(w.p(w.size, top-1.1, -.55), w.p(w.size, top, -.55), w.p(0, top, -.55), w.p(0, top-1.1, -.55), tint)
    g.m["rubble"].quad(w.p(0, top, 0), w.p(0, top, -.55), w.p(w.size, top, -.55), w.p(w.size, top, 0), "#a5906b")
    n = merlons(g, w, top, 0., tint)
    for i in range(n):
        s = w.size*(i+.5)/n
        if i % 2 == 0:
            w.panel(s-.28, s+.28, top-.85, top-.25, "#4a4032", .03)
    return w, base, top


def round_tower(g, c, r, base, lo, high, tint, flag=None):
    n = 20
    top = base+high
    g.drum(c, [(r*1.05, lo), (r, base+2.), (r*.97, top-2.6)], tint, "rubble", n, cap=False)
    a = [TAU*i/n for i in range(n)]
    ring = lambda k: [np.asarray(c)+np.array([math.cos(t), math.sin(t)])*k for t in a]
    # Corbel table and the wider head.
    for i in range(n):
        t = TAU*(i+.5)/n
        u = np.array([math.cos(t), math.sin(t)])
        p = np.asarray(c)+u*(r+.12)
        g.box(p, np.array([-u[1], u[0]]), .5, .6, top-2.75, top-1.95, "#a89068", "rubble")
    g.drum(c, [(r*.97, top-2.1), (r+.45, top-1.95), (r+.45, top)], tint, "rubble", n, cap=False)
    g.loft([(ring(r+.45), top), (ring(r-.1), top)], "#a5906b", "rubble", cap=False)
    g.loft([(ring(r-.1)[::-1], top-1.2), (ring(r-.1)[::-1], top)], tint, "rubble", cap=False)
    g.lid(ring(r-.1), top-1.2, "#a5906b", "rubble")
    q = ring(r+.45)
    for i in range(0, n, 2):
        # One merlon over two facets keeps the round head smooth.
        s0, s1 = np.asarray(q[i]), np.asarray(q[(i+1) % n])
        merlons(g, Front(g, s0, s1, "rubble"), top, 0., tint, pitch=9, wide=min(1.15, np.hypot(*(s1-s0))*.98), high=1.2)
    for t in np.arange(0, TAU, TAU/6):
        u = np.array([math.cos(t), math.sin(t)])
        s = np.array([-u[1], u[0]])
        p = np.asarray(c)+u*(r+.05)
        g.m["rubble"].face(p-s*.35, p+s*.35, top-5.2, top-3.9, "#3f372b")
    if flag is not None:
        g.flag(c, top-1.2, 9., flag)
    return top


def fortress(g):
    """Walls of Icherisheher along turns 8 to 13, with the double gate."""
    tint = "#bba47a"
    east, west = g.one("east part"), g.one("west part")
    # Outer line, from the west to the east, read from the mapped outline.
    line = [(-742.9, 119.6), (-723.0, 113.2), (-697.0, 101.4), (-672.2, 88.4), (-647.0, 75.4), (-618.6, 67.8), (-589.2, 68.1),
            (-559.4, 68.0), (-529.6, 67.4), (-516.4, 80.2), (-508.2, 84.2)]
    off = g.local_shift if hasattr(g, "local_shift") else (0, 0)
    line = [np.array(p)+off for p in line]
    keep = g.keep
    highs = [8.6, 8.6, 8.8, 8.8, 9., 9., 9.4, 9., 9., 8.6]
    for i, (a, b) in enumerate(zip(line, line[1:])):
        # Outside is north: walk from west to east with the street on the left,
        # so the wall is drawn from b to a.
        if i == 6:
            size = np.hypot(*(b-a))
            w, base, top = rampart(g, b, a, highs[i], tint, arches=((8.6, 4.1, 2.9), (20.6, 4.1, 2.9)))
            for c in (8.6, 20.6):
                # Machicolation box on pointed corbels.
                w.box(c-2.9, c+2.9, top-3.3, top-.1, 0, .75, tint)
                for k in range(9):
                    u = c-2.6+k*.65
                    w.box(u-.17, u+.17, top-4.3, top-3.3, 0, .6, "#a08a62")
                    w.panel(u+.17, u+.48, top-4., top-3.3, "#463c2e", .035)
                w.box(c-1.7, c+1.7, top-2.2, top-1.3, .74, .8, "#cbb891")
                w.box(c-3., c+3., base+6., base+6.2, 0, .12, "#a08a62")
        else:
            rampart(g, b, a, highs[i], tint)
    for i, p in enumerate(line[1:-1], 1):
        gate = i in (6, 7)
        r = 3.9 if gate else 3.4
        out = np.array([0, -1.]) if i > 4 else np.array([-.35, -.94])
        c = p-out*(.8 if gate else .4)
        while r > 2 and keep.intersects(shp.Point(c).buffer(r+.75)):
            r -= .1
        base = g.ground(p+out*(r+.5))
        round_tower(g, c, r, base, g.low([c, c+out*r, c-out*r])-.8, 14.2 if gate else 12. if i == 8 else 11., tint,
                    flag=np.array([.94, .34]) if gate else None)


def maiden_tower(g, item):
    pts = item_points(g, item)
    ring = np.asarray(shp.orient_polygons(shp.Polygon(pts)).exterior.coords)[:-1, :2]
    tint, rib = "#c2ab80", "#b09768"
    base, lo = g.mid(ring), g.low(ring)-.8
    c = np.array([-495.7, 359.6])
    grow = lambda r, k: r+(r-c)/np.linalg.norm(r-c, axis=1)[:, None]*k
    g.loft([(grow(ring, .35), lo), (grow(ring, .2), base+4), (grow(ring, .1), base+11)], tint, "rubble", cap=False)
    # Upper courses: one projecting, one recessed.
    h, n = base+11., 24
    step = (base+28.6-h)/n
    for k in range(n):
        o, i = grow(ring, .16), grow(ring, -.02)
        g.loft([(i, h), (o, h), (o, h+step*.5), (i, h+step*.5), (i, h+step)], tint if k % 3 else rib, "rubble", cap=False)
        h += step
    g.loft([(ring, h), (ring, h+.9)], tint, "rubble")
    # Slits on the drum and the glass rail of the viewing deck.
    for a, y in ((.4, 7), (.9, 13), (1.4, 19), (2.4, 10), (3., 16), (3.9, 8), (4.6, 14), (5.2, 21)):
        u = np.array([math.cos(a), math.sin(a)])
        s = np.array([-u[1], u[0]])
        p = c+u*8.45
        g.m["rubble"].face(p-s*.28, p+s*.28, base+y, base+y+1.5, "#2f281e")
    top = [c+np.array([math.cos(t), math.sin(t)])*7.2 for t in np.arange(16)*TAU/16]
    for a, b in zip(top, np.roll(top, -1, 0)):
        g.m["glass"].face(a, b, h+.9, h+2., "#8fb3b8")
        g.m["glass"].face(b, a, h+.9, h+2., "#8fb3b8")
        g.beam((*a, h+2.02), (*b, h+2.02), .07, "#c9cfd0")
    # Low remains of the old outworks around the foot.
    for a, b, t in ((np.array([-484, 371]), np.array([-497, 375.5]), 1.5), (np.array([-506, 372]), np.array([-511.5, 362]), 1.2), (np.array([-474, 361]), np.array([-478, 371]), 1.1)):
        w = Front(g, a, b, "rubble")
        y = min(g.ground(a), g.ground(b))
        w.box(0, w.size, y-.6, y+t, -1., 0, tint)


# ----------------------------------------------------------------------- towers
def hilton(g, item):
    """Two blue glass wings and a taller round core; stone at foot and crown."""
    pts = item_points(g, item)
    i = lambda x, z: pts[int(((pts-np.array([x, z]))**2).sum(1).argmin())]
    blue, line, cream = "#2f73a3", "#cfcdb8", "#dcd2b4"
    base, lo = g.mid(pts), g.low(pts)-.6
    south = [i(554.5, -257.9), i(550.6, -267.2)]
    a = [i(532.6, -342.4), i(550.2, -349.1), i(562.4, -317.), i(563.6, -306.3), i(565.2, -299.7), i(568., -294.9), i(578.7, -266.8)]
    e = Front(g, i(578.7, -266.8), i(554.5, -257.9))
    b = [i(559.9, -271.), i(555.9, -280.6), i(555., -284.4), i(541.8, -316.9)]
    tower = shp.orient_polygons(shp.Polygon(a+b).buffer(0))
    ring = np.asarray(tower.simplify(.2).exterior.coords)[:, :2]
    foot, crown, roof = base+15, base+77., base+84.
    for p, q in zip(ring[:-1], ring[1:]):
        w = Front(g, p, q, "painted")
        w.panel(0, w.size, foot, crown, blue, 0, "glass")
        w.panel(0, w.size, crown+3.4, roof, "#2a5f86", 0, "glass")
        n = 18
        for k in range(n):
            h = foot+(crown-foot)*(k+1)/n
            w.box(0, w.size, h-.14, h+.14, 0, .12, line)
        for u in np.arange(2.4, w.size-1, 2.4):
            w.panel(u-.04, u+.04, foot, crown, "#245a80", .02)
        w.box(0, w.size, crown, crown+3.4, -.1, .2, cream)
        for u in np.arange(1.8, w.size-1, 3.2):
            w.panel(u-.65, u+.65, crown+1., crown+2.4, "#8c8670", .23)
    # Stone base with small square windows.
    for p, q in zip(ring[:-1], ring[1:]):
        w = Front(g, p, q)
        w.panel(0, w.size, lo, base+.5, cream)
        n = max(1, round(w.size/3.6))
        for k in range(4):
            h = base+.5+k*3.62
            w.row(0, w.size, n, h, h+3.62, 1.7, h+.9, h+2.7, cream, deep=.25, glass="#3a4c58")
        w.band(foot-.3, foot+.1, .25, "#e9e2ca")
    g.lid(ring[:-1], roof, "#b8bcba", "painted")
    c = np.array([557.6, -301.6])
    # Roof slab over the wings, held back from the core.
    slab = np.asarray(tower.buffer(-1.2, join_style="mitre").exterior.coords)[:-1, :2]
    g.extrude(shp.Polygon(slab), roof+2.3, roof+2.75, "#e6e7e3", "painted", "#d9dad6", True)
    g.extrude(shp.Polygon(slab).buffer(-2.2), roof, roof+2.3, "#35556a", "glass")
    g.drum(c, [(10.6, foot-1), (10.6, base+101.)], "#2c6c9b", "glass", 24, cap=False)
    for k in range(24):
        t = TAU*k/24
        u = np.array([math.cos(t), math.sin(t)])
        g.beam((*(c+u*10.65), foot), (*(c+u*10.65), base+101), .12, "#5b93b8")
    g.drum(c, [(10.8, base+97.6), (11.9, base+98.), (11.9, base+99.4), (10.8, base+99.8)], "#d8dbdc", "painted", 24)
    g.drum(c, [(10.6, base+101.), (9.4, base+101.8)], "#cfd3d3", "painted", 24)
    # Low podium towards the avenue.
    r = [i(554.5, -257.9), i(550.6, -267.2), i(559.9, -271.), i(578.7, -266.8)]
    r = np.asarray(shp.orient_polygons(shp.Polygon(r).convex_hull).exterior.coords)[:-1, :2]
    for w in g.fronts(r):
        n = max(1, round(w.size/4.5))
        w.panel(0, w.size, lo, base+.4, cream)
        w.row(0, w.size, n, base+.4, base+9., 3., base+.6, base+6., cream, rise=1.4, deep=.5, glass="#3a4c58", trim="#e9e2ca", seg=6)
        w.band(base+8.4, base+9., .4, "#e9e2ca")
    g.lid(r, base+9., "#c5c2b4")


def absheron(g, item):
    """Cream hotel with two rounded drums of balconies and a plain centre."""
    pts = item_points(g, item)
    ring = np.asarray(shp.orient_polygons(shp.Polygon(pts)).simplify(.45).exterior.coords)[:-1, :2]
    base, lo = g.mid(ring), g.low(ring)-.8
    cream, glass = "#ece6d8", "#54707a"
    floors, top = 20, base+78.
    fh = (top-base-8)/floors
    core = np.asarray(inset_ring(ring, 1.4))
    g.loft([(ring, lo), (ring, base+8)], "#ddd5c2", cap=False)
    for w in g.fronts(ring):
        if w.size > 3:
            for u in np.arange(1.6, w.size-1, 3.6):
                w.panel(u-1.1, u+1.1, base+1, base+6.4, "#46535a", .04, "glass")
    g.lid(ring, base+8, cream, "painted")
    c = np.mean(ring, 0)
    # The long straight sides carry a flat stone face between the drums.
    for p, q, p2, q2 in zip(core, np.roll(core, -1, 0), ring, np.roll(ring, -1, 0)):
        w = Front(g, p, q, "painted")
        o = Front(g, p2, q2, "painted")
        flat = o.size > 14
        w.panel(0, w.size, base+8, top, glass, 0, "glass")
        for k in range(floors+1):
            h = base+8+k*fh
            if flat and k < floors:
                continue
            o.panel(0, o.size, h-.42, h+.62, cream)
            g.m["painted"].quad(o.p(0, h+.62), w.p(0, h+.62), w.p(w.size, h+.62), o.p(o.size, h+.62), cream)
            g.m["painted"].quad(w.p(0, h-.42), o.p(0, h-.42), o.p(o.size, h-.42), w.p(w.size, h-.42), "#d3ccbd")
        if flat:
            o.panel(0, o.size, base+8, top, cream, -.1)
            for k in range(floors):
                h = base+8+k*fh
                for u in np.arange(2.2, o.size-1.5, 3.5):
                    o.panel(u-.8, u+.8, h+1., h+2.8, glass, -.05, "glass")
            for s, fl in ((0, 1), (o.size, 0)):
                a, b = o.p(s, 0, -.1)[:2], o.p(s, 0, -1.5)[:2]
                (Front(g, b, a, "painted") if fl else Front(g, a, b, "painted")).panel(0, 1.4, base+8, top, cream)
    roof = np.asarray(ring)+(np.asarray(ring)-c)/np.linalg.norm(np.asarray(ring)-c, axis=1)[:, None]*1.5
    g.lid(ring, top+.5, "#c9c4b8", "painted")
    g.extrude(shp.Polygon(np.asarray(inset_ring(ring, 3.5))), top+.5, top+4.2, "#6a8088", "glass")
    g.extrude(shp.Polygon(roof), top+4.2, top+4.9, "#f1ede2", "painted", "#dcd8cc", True)


def curved_tower(g):
    """Glass tower beyond turn 1: lens plan, slight belly, raked crown."""
    c, n = np.array(CURVED, float), 28
    base = g.ground(c)
    long, deep = 21.5, 12.5
    head = np.array([-.55, .835])
    side = np.array([-head[1], head[0]])
    rings = []
    m = 34
    for k in range(m+1):
        t = k/m
        s = 1+.05*math.sin(min(1, t/.55)*math.pi/2)-.17*max(0, (t-.55)/.45)**1.7
        ring = []
        for i in range(n):
            a = TAU*i/n
            ring.append(c+side*math.cos(a)*long*s+head*np.sign(math.sin(a))*abs(math.sin(a))**.8*deep*s)
        rings.append(np.asarray(ring))
    cut = lambda p, h: h
    tone = ("#4f7f9b", "#6f9cb3")
    # The bulging intermediate rings extend beyond the footprint.
    top = lambda p: base+CURVED_M-9*np.clip((1-(p-c)@side/long)/2, 0., 1.)**1.5
    q = g.m["glass"].quad
    for k in range(m):
        for i in range(n):
            j = (i+1) % n
            h = [base+(top(p)-base)*z/m for p, z in ((rings[k][i], k), (rings[k+1][i], k+1), (rings[k+1][j], k+1), (rings[k][j], k))]
            q((*rings[k][i], h[0]), (*rings[k+1][i], h[1]), (*rings[k+1][j], h[2]), (*rings[k][j], h[3]), tone[k % 2])
    last = rings[-1]
    g.m["painted"].roof(shp.orient_polygons(shp.Polygon(last)), lambda xz: np.array([top(p) for p in xz])-1.5, "#6f7d84")
    # Slim service spine that shows on the city side.
    p = c-side*(long*.96)
    g.box(p, head, 9, 6, base, base+CURVED_M*.72, "#5d7f92", "glass", "#6f7d84")


def crescent(g):
    """Arch shaped hotel on the bay, thicker on one leg."""
    c = np.array(CRESCENT, float)
    base = g.ground(c)
    foot = None
    # The mapped plan gives its long side; the arch stands across it.
    import json
    from atlasgeo import CACHE
    ctx = json.loads((CACHE/"atlas-context/154.json").read_bytes())
    for r in ctx["features"]:
        if r["kind"] == "building" and len(r["points"]) > 3:
            p = shp.make_valid(shp.Polygon(r["points"]))
            if p.contains(shp.Point(c)):
                foot = p
                break
    if foot is not None:
        c, u, v, long, deep = g.axes(foot)
    else:
        u, v, long, deep = np.array([1., 0]), np.array([0, 1.]), 110., 50.
    half, H, d = min(long, 120.)/2, CRESCENT_M, min(deep, 30.)/2
    n = 26
    arc = [(math.cos(t), max(0., math.sin(t))) for t in np.linspace(0, math.pi, n+1)]
    out = [(-half*c, H*s**.82) for c, s in arc]
    inn = [(-half*.60*c+half*.10, H*.70*s**.9) for c, s in arc]
    P = lambda x, y, h: (*(c+u*x+v*y), base+h)
    m = g.m["glass"]
    for k in range(n):
        (a, ha), (b, hb) = out[k], out[k+1]
        (e, he), (f, hf) = inn[k], inn[k+1]
        t = ("#567f92", "#6d97a8")[k % 2]
        da, db = d*(1-.35*ha/H), d*(1-.35*hb/H)
        for y, flip in ((1, 0), (-1, 1)):
            q = [P(a, y*da, ha), P(b, y*db, hb), P(f, y*db, hf), P(e, y*da, he)]
            m.quad(*(q[::-1] if flip else q), t)
        m.quad(P(a, -da, ha), P(b, -db, hb), P(b, db, hb), P(a, da, ha), "#86a9b5")
        m.quad(P(e, da, he), P(f, db, hf), P(f, -db, hf), P(e, -da, he), "#44606c")


def flame_towers(g):
    """Three glass flames on the hill, tips turned away from each other."""
    if not FLAMES:
        return 0
    centre = np.mean([p.mean(0) for p, _, _ in FLAMES], 0)
    for ring, base, high in FLAMES:
        ring = np.asarray(shp.orient_polygons(shp.Polygon(ring)).exterior.coords)[:-1, :2]
        # Even samples keep the skin smooth.
        line = shp.LineString(np.vstack((ring, ring[:1])))
        n = 20
        ring = np.array([line.interpolate(k/n, normalized=True).coords[0] for k in range(n)])
        c = ring.mean(0)
        away = (c-centre)/max(1e-6, np.hypot(*(c-centre)))
        reach = ((ring-c)@away).max()
        m = 36
        rings = []
        for k in range(m+1):
            t = k/m
            s = 1.12+.07*math.sin(math.pi*min(1, t/.62))-.0
            if t > .3:
                s *= max(.02, 1-((t-.3)/.7)**2.1)
            shift = away*reach*(1.10-s)*.86 if t > .3 else away*0
            rings.append((c+(ring-c)*s+shift, base+high*(t if t < .999 else 1.)))
        for k, (a, b) in enumerate(zip(rings, rings[1:])):
            g.loft([a, b], ("#56707f", "#7892a0")[k % 2], "glass", cap=k == m-1)
    return len(FLAMES)


# ------------------------------------------------------------------ public space
def fountain(g, item):
    poly = shp.orient_polygons(g.plan(item))
    if g.keep.intersects(poly):
        return
    pts = np.asarray(poly.exterior.coords)[:-1]
    y = float(np.max(g.site.ground.height(pts)))
    lo = g.low(pts)-.4
    h = y+.55
    stone, water = "#d6ccb6", "#5fb0ad"
    inner = np.asarray(inset_ring(pts, .55))
    g.loft([(pts, lo), (pts, h), (inner, h)], stone, cap=False)
    g.loft([(inner[::-1], h-.25), (inner[::-1], h)], stone, cap=False)
    g.lid(inner, h-.22, water, "glass")
    c = np.asarray(poly.centroid.coords)[0]
    if poly.area > 300 and "round" in (item.get("name") or "").lower():
        # Broad tiers with three figures, only as a dark silhouette.
        g.drum(c, [(5., h-.3), (4.6, h+.5), (3.2, h+.7), (3., h+1.6)], stone, sides=20)
        for k in range(3):
            t = TAU*k/3
            figure(g, c+np.array([math.cos(t), math.sin(t)])*1.5, h+1.6, 3.4, "#4d5148", "metal")
    else:
        g.drum(c, [(1.4, h-.3), (1.1, h+.6), (1.5, h+.7), (.3, h+.75), (.12, h+1.8)], stone, sides=12)
    _, u, v, long, deep = g.axes(poly)
    for s in np.linspace(-.38, .38, 7):
        p = c+u*long*s
        if np.hypot(*(p-c)) > 5.2 or long > 26:
            g.beam((*p, h-.2), (*p, h+1.1), .07, "#dff0f0", "painted")


def crowns(g):
    """Domes and chimneys on the two palaces of the square at turn 16."""
    # Long three storey palace with a mansard, and the block with a dome.
    for (x, z), kind in (((-736., 760.), "palace"), ((-800., 755.), "dome")):
        best = None
        for row, p in g.site.parts(("building",)):
            if row.get("source") == "fieldwork" or p.area < 900:
                continue
            d = p.distance(shp.Point(x, z))
            if best is None or d < best[0]:
                best = (d, row, p)
        if best is None or best[0] > 30:
            continue
        _, row, p = best
        p = shp.orient_polygons(p.simplify(.4))
        e = np.asarray(p.exterior.coords)[:-1, :2]
        heights = g.site.height(e)
        top = max(float(np.quantile(heights, .43))+row["height"], float(np.percentile(heights, 90))+.55)+.05
        c, u, v, long, deep = g.axes(p)
        track = g.site.track
        order = sorted(range(len(e)), key=lambda k: track.distance(shp.Point(e[k])))
        if kind == "palace":
            for k in order[:3]:
                q = e[k]+(c-e[k])/np.hypot(*(c-e[k]))*4
                if p.buffer(-1.).contains(shp.Point(q)):
                    g.drum(q, [(3.1, top), (3.2, top+1.8), (2.7, top+3.4), (1.4, top+4.8), (.2, top+5.4), (.04, top+7.6)], "#7d868a", "metal", 12)
            line = shp.LineString(p.buffer(-1.6).exterior.coords) if p.buffer(-1.6).geom_type == "Polygon" else None
            if line:
                for s in np.arange(3, line.length, 6.5):
                    q = np.asarray(line.interpolate(s).coords)[0]
                    if track.distance(shp.Point(q)) < 45:
                        g.box(q, u, 1.1, .8, top, top+2.3, "#cdbd9b", "stone")
        else:
            q = e[order[0]]+(c-e[order[0]])/np.hypot(*(c-e[order[0]]))*6.5
            if p.contains(shp.Point(q)):
                g.drum(q, [(4.6, top), (4.6, top+2.6), (4.9, top+2.8)], "#d9c9a6", sides=16)
                g.drum(q, [(4.6*math.cos(t), top+2.8+4.6*math.sin(t)) for t in np.linspace(0, 1.4, 6)]+[(.3, top+8.4), (.04, top+11.5)], "#7d868a", "metal", 16)


def build(site, layer, stats, stands):
    g = Baku(site, layer)
    count = {}

    def tally(name, fn, *a):
        before = sum(len(b.tris) for b in g.m.values())
        fn(*a)
        count[name] = (sum(len(b.tris) for b in g.m.values())-before)//3
    tally("pit west", pit_block, g, g.one("garages 1 to 20"), 20, True)
    tally("pit east", pit_block, g, g.one("garages 21 to 44"), 24, False)
    tally("race control", race_control, g, g.one("Race control"))
    tally("end block", end_block, g, g.one("Pit building end block"))
    for k, item in enumerate(g.find("Paddock team unit")):
        tally(f"unit {k+1}", team_unit, g, item, k)
    for item in g.items:
        if item["kind"] == "grandstand" and (item.get("name") or "") in {"Absheron "+c for c in "ABCDE"}:
            tally("gallery "+item["name"][-1], gallery, g, item)
    tally("government house", government_house, g, g.one("Government House"))
    tally("fortress", fortress, g)
    tally("maiden tower", maiden_tower, g, g.one("Maiden Tower"))
    tally("hajinski", hajinski, g, g.one("Hajinski"))
    tally("philharmonic", philharmonic, g, g.one("Philharmonic"))
    tally("four seasons", four_seasons, g, g.one("Four Seasons"))
    tally("ismailiyya", ismailiyya, g, g.one("Ismailiyya"))
    tally("museum", museum, g, g.one("Museum Centre"))
    tally("city hall", city_hall, g, g.one("City Hall"))
    tally("puppet theatre", puppet_theatre, g, g.one("Puppet Theatre"))
    tally("metro", metro, g, g.one("metro station"))
    tally("park bulvar", park_bulvar, g, g.one("Park Bulvar"))
    tally("hilton", hilton, g, g.one("Hilton"))
    tally("absheron", absheron, g, g.one("Seafront hotel"))
    tally("curved tower", curved_tower, g)
    tally("crescent", crescent, g)
    tally("flames", flame_towers, g)
    tally("crowns", crowns, g)
    for item in g.items:
        if item["kind"] == "fountain":
            tally(item["name"], fountain, g, item)
    count["total"] = sum(count.values())
    stats["baku"] = count
    print("BAKU", count, flush=True)
    return g.finish()+g.signs()
