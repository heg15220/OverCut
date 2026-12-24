"""RF-3D-02/03 RNF-02/03/07 SRS §7.2. Marina Bay, Singapore, October 2025.

Footprints, storeys and heights come from fieldwork/155/sheet.json. Shapes and
colours were compared with dated photographs, which were only looked at:
Wikimedia Commons (BugWarp 01-25, August 2023; pit straight from the Flyer,
September 2024; circuit near the Flyer, July 2026), the rental kit of the pit
building (Singapore Tourism Board, September 2025), spectator views of
oversteer48.com and roots.gov.sg for the protected monuments. Singapore Flyer:
Arup Journal 2/2008. SkyPark: Arup Journal 1/2012. Sections, glazing, plant and
the state of the NS Square works are estimates.
"""
from atlasgeo import np, math, shp, polygons
from venues.city import City

O = shp.orient_polygons
WHITE, PALE, GREY, STEEL = "#e8e9e5", "#cfd3d2", "#a5aaab", "#b9c0c3"
MINT, MINT2, PANE = "#7fcdb2", "#74c1a6", "#33454d"
CONCRETE, DARK = "#c3bfb2", "#2a3035"

OWN = {
    "truss", "bridge", "tunnel", "NS Square crane 40", "NS Square crane 150", "NS Square crane 215",
    "Covered link at Millenia Walk", "Victoria clock tower",
    "The Ritz-Carlton, Millenia Singapore", "Mandarin Oriental", "Pan Pacific Singapore", "Millenia Walk",
    "Swissotel The Stamford", "South Beach North Tower", "South Beach South Tower", "Singapore Recreation Club",
    "Saint Andrew's Cathedral", "Supreme Court of Singapore", "Asian Civilisations Museum", "The Cenotaph",
    "Esplanade base and mall", "Singtel Waterfront Theatre", "NS Square, under construction",
}
# Mapped volumes that a model of this module replaces.
REPLACED = (
    "F1 Pit Building", "Singapore Flyer, terminal", "The Ritz-Carlton", "Suntec", "One Raffles Link",
    "Civilian War Memorial", "former City Hall", "former Supreme Court", "Singapore Cricket Club", "Victoria Theatre",
    "The Fullerton Hotel", "Waterboat House", "One Fullerton", "Esplanade Theatre dome", "Esplanade Concert Hall dome",
    "Covered link", "Merlion", "Padang Stage",
)


def prepare(site):
    import measured
    survey = measured.survey(site)
    zones = [O(max(polygons(survey.polygon(v)), key=lambda p: p.area)) for v in survey.data["structures"]
             if any(k in (v.get("name") or "") for k in REPLACED)]
    kept = []
    for f in site.context["features"]:
        if f["kind"] in ("building", "canopy") and f.get("source") != "fieldwork" and len(f["points"]) > 2:
            foot = shp.make_valid(shp.Polygon(f["points"], f.get("holes")))
            c = np.asarray(foot.centroid.coords)[0]
            if any(foot.intersection(z).area > .45*foot.area for z in zones):
                continue
            if f.get("levels") == 41 and np.hypot(*(c-(261, -213))) < 25 or np.hypot(*(c-(690, 105))) < 14:
                f = {**f, "kind": "modelled"}
            elif np.hypot(*(c-(-129, -96))) < 20:
                f = {**f, "height": 17, "levels": 4, "colour": "#d9cdb8", "roof_colour": "#b9b6ac"}
            elif np.hypot(*(c-(198, -10))) < 20:
                f = {**f, "colour": "#cfc6b4", "roof_colour": "#8f9a84"}
        kept.append(f)
    site.context["features"] = kept


class Frame:
    """Local board: s along the front, d towards the viewer, h over y."""
    def __init__(self, g, o, t, y):
        self.g, self.o, self.y = g, np.asarray(o, float), float(y)
        self.t = np.asarray(t, float)/np.hypot(*t)
        self.n = np.array([self.t[1], -self.t[0]])

    def xy(self, s, d=0.):
        return self.o+self.t*s+self.n*d

    def P(self, s, d, h):
        return (*self.xy(s, d), self.y+h)

    def quad(self, a, b, c, d, tint, mat="painted"):
        self.g.m[mat].quad(*(self.P(*v) for v in (a, b, c, d)), tint)

    def wall(self, s0, s1, h0, h1, d, tint, mat="painted"):
        self.quad((s0, d, h0), (s0, d, h1), (s1, d, h1), (s1, d, h0), tint, mat)

    def sweep(self, s0, s1, prof, tint, mat="painted"):
        """Profile of (d, h) drawn upwards on the viewer's side."""
        for i, (a, b) in enumerate(zip(prof[:-1], prof[1:])):
            c = tint if isinstance(tint, str) else tint[i]
            if c:
                self.quad((s0, *a), (s0, *b), (s1, *b), (s1, *a), c, mat)

    def cap(self, s, prof, tint, mat="painted", end=1):
        import mapbox_earcut as earcut
        q = np.asarray(prof, float)
        idx = earcut.triangulate_float64(q, np.array([len(q)], dtype="u4")).reshape(-1, 3)
        out = np.array([*(self.t*end), 0])
        v = np.array([self.P(s, *p) for p in q])
        a, b, c = v[idx[:, 0]], v[idx[:, 1]], v[idx[:, 2]]
        turn = (-np.cross(b-a, c-a)@out) < 0
        idx[turn] = idx[turn][:, ::-1]
        self.g.m[mat].add([tuple(p) for p in v], idx.ravel().tolist(), tint)

    def poly(self, *pts):
        return O(shp.Polygon([self.xy(*p) for p in pts]))

    def rect(self, s0, s1, d0, d1):
        return self.poly((s0, d0), (s1, d0), (s1, d1), (s0, d1))

    def box(self, s0, s1, d0, d1, h0, h1, tint, mat="painted", roof=True, floor=False):
        self.g.extrude(self.rect(s0, s1, d0, d1), self.y+h0, self.y+h1, tint, mat, tint if roof is True else roof or None, floor)

    def beam(self, a, b, w, tint, mat="metal", deep=None):
        self.g.m[mat].beam(self.P(*a), self.P(*b), w, tint, deep)

    def column(self, s, d, r, h0, h1, tint, sides=8):
        """Shaft on a square plinth, with a flared capital."""
        g, p = self.g, self.xy(s, d)
        g.box(p, self.t, r*2.7, r*2.7, self.y+h0, self.y+h0+r*.8, tint, "stone")
        g.post(p, r, self.y+h0+r*.8, self.y+h1-r*2.4, tint, "stone", sides, r*.86)
        g.post(p, r*.86, self.y+h1-r*2.4, self.y+h1-r*.6, tint, "stone", sides, r*1.45)
        g.box(p, self.t, r*3, r*3, self.y+h1-r*.6, self.y+h1, tint, "stone")


def frame(g, a, b, y):
    a, b = np.asarray(a, float), np.asarray(b, float)
    return Frame(g, a, b-a, y), float(np.hypot(*(b-a)))


def item(g, name):
    return g.find(name)[0]


def ring(p):
    return np.asarray(p.exterior.coords)[:-1, :2]


def low(g, poly):
    return float(np.min(g.site.ground.height(ring(O(poly.segmentize(6))))))-.4


def level(g, poly, q=.4):
    """Ground at the side that looks at the course, not at the mound behind."""
    p = ring(O(poly.segmentize(5)))
    d = shp.distance(g.site.track, shp.points(p))
    near = p[d < d.min()+12]
    return float(np.quantile(g.site.ground.height(near), q))


def body(g, poly, y, h0, h1, floors, bay, wall, glass=PANE, roof=GREY, foot=None, **k):
    """Storeys over a plinth that follows the ground down."""
    poly = O(poly)
    if foot is not None:
        g.extrude(poly, foot, y+h0, wall, "stone")
    g.facade(poly, y+h0, y+h1, floors, bay, wall, glass, roof, **k)


def loft(g, a, h0, b, h1, tint, mat="painted", top=None):
    """Walls between two rings with the same number of corners."""
    n = len(a)
    for i in range(n):
        j = (i+1) % n
        g.m[mat].quad((*a[i], h0), (*b[i], h1), (*b[j], h1), (*a[j], h0), tint)
    if top:
        g.m[mat].roof(shp.Polygon(b), h1, top)


def disc(c, r, n=16, rz=None, turn=0.):
    a = turn+np.arange(n)*2*math.pi/n
    return np.asarray(c)+np.column_stack((np.cos(a)*r, np.sin(a)*(rz or r)))


def dome(g, c, r, h0, h1, tint, sides=18, rows=5, mat="painted"):
    last = disc(c, r, sides)
    for i in range(1, rows+1):
        a0, a1 = (i-1)*math.pi/2/rows, i*math.pi/2/rows
        q = disc(c, max(.02, r*math.cos(a1)), sides)
        loft(g, last, h0+(h1-h0)*math.sin(a0), q, h0+(h1-h0)*math.sin(a1), tint, mat)
        last = q


def hip(g, c, u, long, deep, h0, rise, tint, eave=.9, ridge=None):
    """Hipped roof with its ridge along u."""
    c, u = np.asarray(c, float), np.asarray(u, float)/np.hypot(*u)
    v = np.array([-u[1], u[0]])
    a, b = long/2+eave, deep/2+eave
    k = max(.01, a-b) if ridge is None else ridge/2
    q = [c-u*a-v*b, c+u*a-v*b, c+u*a+v*b, c-u*a+v*b]
    r = [c-u*k, c+u*k]
    m, h1 = g.m["painted"], h0+rise
    P = lambda p, h: (*p, h)
    m.quad(P(q[0], h0), P(r[0], h1), P(r[1], h1), P(q[1], h0), tint)
    m.quad(P(q[2], h0), P(r[1], h1), P(r[0], h1), P(q[3], h0), tint)
    m.add([P(q[1], h0), P(r[1], h1), P(q[2], h0)], [0, 1, 2], tint)
    m.add([P(q[3], h0), P(r[0], h1), P(q[0], h0)], [0, 1, 2], tint)
    g.under(shp.Polygon(q), h0-.02, "#b9b5aa", "stone")


# -- the course: lighting and viaducts ---------------------------------------

def trusses(g):
    """Continuous aluminium truss ten metres over the wall, projectors 4 m apart."""
    from scipy.ndimage import gaussian_filter1d, median_filter
    site, cor, survey = g.site, g.site.dress.cor, g.survey
    n = len(cor.s)
    decks = shp.union_all([g.plan(v) for v in g.items if v["kind"] in ("bridge", "tunnel", "footbridge")
                           and "Anderson" not in v["name"]]).buffer(1.2)
    solid = shp.STRtree([p for _, p in site.parts(("building", "grandstand"))])
    f = site.ribbons
    road = np.interp(cor.s, f[:, 9], f[:, 2])
    offs = {}
    for side in (-1, 1):
        o = np.where(cor.shared[side], np.nan, cor.wall[side]).astype(float)
        ok = np.isfinite(o)
        o = np.interp(np.arange(n), np.flatnonzero(ok), o[ok], period=n)
        offs[side] = gaussian_filter1d(median_filter(np.minimum(o, 30), 31, mode="wrap"), 9, mode="wrap")
    alu, lens, m = "#c6cbcd", "#fff9ea", g.m["metal"]
    posts = 0
    for spec in survey.data["lights"]:
        if spec["kind"] != "truss":
            continue
        q = survey.local(survey.ref.xy(np.array([spec["from"], spec["to"]]) % survey.ref.length, np.zeros(2)))
        a, b = cor.s[cor.tree.query(q)[1]]
        span = (b-a) % cor.length or cor.length
        side = -1 if spec["side"] == "L" else 1
        k = max(1, round(span/8))
        idx = np.rint(a+np.linspace(0, span, k+1)).astype(int) % n
        base = cor.xy[idx]+side*cor.n[idx]*(cor.halves[idx]+offs[side][idx]+spec["off"])[:, None]
        y = road[idx]+spec["height"]
        dead = shp.contains_xy(decks, *base.T)
        for i in range(k):
            if dead[i] or dead[i+1]:
                continue
            p, q, h0, h1 = base[i], base[i+1], y[i], y[i+1]
            size = np.hypot(*(q-p))
            if size < 1:
                continue
            t = (q-p)/size
            v = np.array([t[1], -t[0]])*.26
            for o in (-1, 1):
                for r in (0, .5):
                    m.beam((*(p+v*o), h0+r), (*(q+v*o), h1+r), .06, alu)
            for j in range(6):
                u0, u1 = j/6, (j+1)/6
                e0, e1 = p+(q-p)*u0, p+(q-p)*u1
                z0, z1 = h0+(h1-h0)*u0, h0+(h1-h0)*u1
                o = 1 if j % 2 else -1
                w = t*.05
                m.quad((*(e0-v*o-w), z0), (*(e1+v*o-w), z1), (*(e1+v*o+w), z1), (*(e0-v*o+w), z0), alu)
                lo, hi = (0, .5) if j % 2 else (.5, 0)
                s = np.sign(np.dot(cor.xy[idx[i]]-p, v)) or 1
                m.quad((*(e0+v*s-w), z0+lo), (*(e1+v*s-w), z1+hi), (*(e1+v*s+w), z1+hi), (*(e0+v*s+w), z0+lo), alu)
            into = np.sign(np.dot(cor.xy[idx[i]]-p, v))*v/.26
            for u in (.25, .75):
                e, z = p+(q-p)*u, h0+(h1-h0)*u
                c = e+into*.62
                m.beam((*(e+into*.2), z+.02), (*c, z-.1), .06, "#50565a")
                m.beam((*(c-t*.42), z-.24), (*(c+t*.42), z-.24), .44, "#3a4044", .2, True)
                g.m["lamp"].quad(*(((*(c+t*.36*x+into*.17*w), z-.36)) for x, w in ((-1, -1), (-1, 1), (1, 1), (1, -1))), lens)
        step = max(1, round(spec["pitch"]/8))
        for i in range(0, k+1, step):
            for j in (i, i+1, i-1, i+2):
                if not 0 <= j <= k or dead[j]:
                    continue
                p = base[j]+side*cor.n[idx[j]]*.55
                if g.free(p, .4) and not len(solid.query(shp.Point(p).buffer(.3), predicate="intersects")):
                    gr = g.ground(p)
                    g.post(p, .17, gr-.3, y[j]+1.9, "#8f9698", "metal", 6)
                    m.beam((*p, y[j]+.2), (*base[j], y[j]+.2), .16, "#8f9698")
                    g.m["lamp"].beam((*p, y[j]+1.9), (*p, y[j]+2.25), .16, "#49b46b" if posts % 2 else "#d8503c", caps=True)
                    posts += 1
                    break
    return posts


def viaducts(g):
    """Decks of the expressway: ribbed cantilevers over rows of splayed legs."""
    for it in g.items:
        if it["kind"] != "bridge" or "Anderson" in it["name"]:
            continue
        poly = O(g.plan(it).simplify(.2))
        y = g.base(poly)
        bottom, top = y+it["base"], y+it["height"]
        deck, rim = top-.95, bottom+.95
        inner = poly.buffer(-2.4, join_style="mitre")
        inside = poly.buffer(-.35, join_style="mitre")
        g.extrude(poly, rim, top, "#cbc7ba", "stone")
        for p in polygons(inside):
            g.m["stone"].roof(p, deck, "#6d7072")
            q = np.asarray(p.exterior.coords)[:, :2]
            for a, b in zip(q[:-1], q[1:]):
                g.m["stone"].face(b, a, deck, top, "#bcb8ab")
        for p in polygons(poly.difference(inside)):
            g.m["stone"].roof(p, top, "#cbc7ba")
        for p in polygons(poly.difference(inner)):
            g.under(p, rim, "#a5a195", "stone")
        g.extrude(inner, bottom, rim, "#aca89b", "stone", None, True)
        c, u, v, long, deep = g.axes(poly)
        q = np.asarray(poly.exterior.coords)[:, :2]
        for a, b in zip(q[:-1], q[1:]):
            size = np.hypot(*(b-a))
            if size < 1 or abs(np.dot(b-a, u))/size < .55:
                continue        # the joint with the next span carries no rail
            t = (b-a)/size
            n = np.array([t[1], -t[0]])
            for r in (.35, .7):
                g.m["metal"].beam((*(a-n*.18), top+r), (*(b-n*.18), top+r), .07, "#d5d8d6")
            for s in np.arange(1.5, size, 3.):
                p = a+t*s
                g.m["metal"].face(p-n*.18-t*.04, p-n*.18+t*.04, top, top+.7, "#d5d8d6")
                # Tapered rib below the cantilever.
                m, w = g.m["stone"], t*.14
                e, i = p-n*.05, p-n*2.4
                m.add([(*(e-w), rim), (*(i-w), rim), (*(i-w), bottom+.1), (*(e+w), rim), (*(i+w), rim), (*(i+w), bottom+.1)],
                      [0, 1, 2, 5, 4, 3, 0, 2, 5, 0, 5, 3], "#b7b3a6")
        n = max(1, round(long/27))
        for i in range(n):
            s = -long/2+long*(i+.5)/n
            cut = shp.LineString([c+u*s-v*300, c+u*s+v*300]).intersection(inner)
            for part in getattr(cut, "geoms", [cut]):
                if part.geom_type != "LineString" or part.length < 3:
                    continue
                e = np.asarray(part.coords)[[0, -1]]
                rows = max(2, round(part.length/4.6))
                for j in range(rows):
                    p = e[0]+(e[1]-e[0])*(j+.5)/rows
                    gr = g.ground(p)
                    if bottom-gr < 2.4 or not g.free(p, 1.):
                        continue
                    lean = min(5.2, (bottom-gr)*.55)
                    ivy = "#5c6d48" if (i+j) % 5 == 0 else "#b9b5a8"
                    for o in (-1, 1):
                        tip = p+u*o*lean
                        mid = p+(tip-p)*min(1, 4.8/(bottom-gr))
                        if g.free(mid, .7) and poly.contains(shp.Point(tip)):
                            g.beam((*(p+u*o*.5), gr-.4), (*tip, bottom+.05), 1.05, ivy, "stone", .8)
                        elif o > 0:
                            g.beam((*p, gr-.4), (*p, bottom+.05), 1.1, "#b9b5a8", "stone", .9)
                    g.box(p, v, 1.7, 2.6, gr-.5, gr+.5, "#a9a598", "stone")


def link(g):
    """Storeys of the shopping centre across Raffles Boulevard, on columns."""
    it = item(g, "Marina Square link")
    poly = O(g.plan(it))
    y = g.road(poly)
    c, u, v, long, deep = g.axes(poly)
    f = g.site.frames
    k = int(((f[:, :2]-c)**2).sum(1).argmin())
    t = f[min(k+6, len(f)-1), :2]-f[k-6, :2]
    F = Frame(g, c, t, y)
    half = [np.array([[(p-c)@F.t, (p-c)@F.n] for p in ring(poly)])[:, i] for i in (0, 1)]
    S, D = float(np.abs(half[0]).max())-2, float(np.abs(half[1]).max())
    clear = 5.6
    B = F.rect(-S, S, -D, D)
    g.extrude(B, y+clear+.05, y+clear+1.5, "#e2dccb", "stone", None, True)
    g.facade(B, y+clear+1.5, y+14, 2, 5.2, "#d5c7a8", "#5b6b72", "#b7b3a8", band="#e2dccb", sill=.4, pier=.3)
    g.extrude(B, y+14, y+14.7, "#d5c7a8", "stone", None)
    # Cross beams with the wavy lower edge, lit from below.
    for s in np.arange(-S+1.5, S-1, 6.):
        for o in range(-3, 3):
            d0, d1 = o*D/3, (o+1)*D/3
            for e in (-.2, .2):
                F.quad((s+e, d0, clear-.02), (s+e, d0, clear-.75), (s+e, (d0+d1)/2, clear-.4), (s+e, (d0+d1)/2, clear-.02), WHITE)
                F.quad((s+e, (d0+d1)/2, clear-.02), (s+e, (d0+d1)/2, clear-.4), (s+e, d1, clear-.75), (s+e, d1, clear-.02), WHITE)
        for d in (-6.4, 6.4):
            g.m["lamp"].beam(F.P(s+2.6, d-1.4, clear-.1), F.P(s+2.6, d+1.4, clear-.1), .22, "#fdf3ff", .1, True)
    for s in np.arange(-S+1.5, S-1, 6.):
        for d in np.arange(8.6, D, 1.):
            for o in (-1, 1):
                p = F.xy(s, o*d)
                if g.free(p, .6):
                    g.post(p, .45, g.ground(p)-.3, y+clear+.1, "#4f7f55" if o < 0 else "#d9d4c6", "stone", 10)
                    break
            else:
                continue
    # Shop fronts behind both pavements close the view into the block.
    for o in (-1, 1):
        a, b = (-S, S) if o < 0 else (S, -S)
        G = Frame(g, F.xy(0, o*(D-.4)), F.t*-o, y)
        G.wall(-S, S, -1.2, clear+.1, 0, "#8d8676", "stone")
        for s in np.arange(-S+1, S-4, 5.2):
            G.wall(s, s+4.4, .5, 3.6, .06, "#3c4d55", "glass")
            g.m["lamp"].beam(G.P(s, .3, 4.1), G.P(s+4.4, .3, 4.1), .3, "#ffe3b0", .5, True)
    for s, e in ((-S-.08, 1), (S+.08, -1)):
        a, b = F.xy(s, 3.2*e), F.xy(s, -3.2*e)
        g.sign("MARINA BAY", b, a, y+clear+.3, y+clear+1.3, "#e2dccb", "#2b3d4c")


def millenia_link(g):
    it = item(g, "Covered link at Millenia")
    p = O(g.plan(it))
    y = g.road(p)
    g.extrude(p, y+5.5, y+6.4, "#c8a17c", "stone", None, True)
    g.facade(p, y+6.4, y+10.4, 1, 3., "#d9cbb4", "#5b6b72", "#b5a68f", sill=.12, pier=.12)
    g.extrude(O(p.buffer(.5, join_style="mitre")), y+10.4, y+10.9, "#c8a17c", "stone", "#b5a68f", True)


# -- pit building -------------------------------------------------------------

GLYPH = {   # strokes on a 6 x 10 grid
    "S": [(6, 9), (5, 10), (1, 10), (0, 9), (0, 6), (1, 5), (5, 5), (6, 4), (6, 1), (5, 0), (1, 0), (0, 1)],
    "I": [(3, 0), (3, 10)], "N": [(0, 0), (0, 10), (6, 0), (6, 10)],
    "G": [(6, 8.5), (5, 10), (1, 10), (0, 9), (0, 1), (1, 0), (5, 0), (6, 1), (6, 5), (3.4, 5)],
    "A": [(0, 0), (3, 10), (6, 0), (4.8, 3.6), (1.2, 3.6)],
    "P": [(0, 0), (0, 10), (5, 10), (6, 9), (6, 6), (5, 5), (0, 5)],
    "O": [(1, 0), (0, 1), (0, 9), (1, 10), (5, 10), (6, 9), (6, 1), (5, 0), (1, 0)],
    "R": [(0, 0), (0, 10), (5, 10), (6, 9), (6, 6), (5, 5), (0, 5), (3, 5), (6, 0)],
    "E": [(6, 10), (0, 10), (0, 5), (4.8, 5), (0, 5), (0, 0), (6, 0)],
}
BAY, WING, CORE = 6., 54., 9.
# Front of the upper storeys, from the slab over the garages to the rear eave.
UPPER = [(-.9, 8.1), (-.45, 9.2), (-.85, 9.25), (-.35, 11.1), (.05, 11.1), (.62, 14.1), (.45, 14.75), (-.35, 15.1)]


def upper(F, s0, s1, back, open_ends=True, front=WHITE):
    """Leaning gallery: mint balustrade, glass, white fascia, rolled eave."""
    F.sweep(s0, s1, UPPER, [MINT, PALE, None, PALE, front, PALE, PALE])
    F.sweep(s0, s1, UPPER[2:4], PANE, "glass")
    n = max(1, round((s1-s0)/3))
    for i in range(n+1):
        s = min(s1-.1, max(s0+.1, s0+(s1-s0)*i/n))
        F.beam((s, -.72, 9.2), (s, -.24, 11.1), .13, MINT if i % 2 else MINT2, "painted", .2)
    for i in range(1, round((s1-s0)/6)):
        s = s0+i*6
        F.quad((s-.03, .09, 11.2), (s-.03, .64, 14.05), (s+.03, .64, 14.05), (s+.03, .09, 11.2), "#b7bcbb")
    # Standing seam roof falls towards the paddock.
    m = max(1, round((s1-s0)/3))
    for i in range(m):
        a, b = s0+(s1-s0)*i/m, s0+(s1-s0)*(i+1)/m
        F.sweep(a, b, [(-.35, 15.1), (-7, 14.6), (-back, 12.2)], MINT if i % 2 else "#86d2b9")
    F.wall(s1, s0, 0, 12.2, -back, GREY, "stone")
    if open_ends:
        shape = [(-back, 8.1), *UPPER, (-7, 14.6), (-back, 12.2)]
        for s, e in ((s0, -1), (s1, 1)):
            F.cap(s, shape, MINT2, end=e)
            for a, b in zip(UPPER[:-1], UPPER[1:]):
                F.beam((s, *a), (s, *b), .42, "#d9dddb", "painted", .34)
            F.beam((s, -.35, 15.1), (s, -7, 14.6), .42, "#d9dddb", "painted", .34)
            for d in (-3.2, -6.2, -9.2):
                x = s+e*.03
                q = [(x, d-1.2, 9.4), (x, d-1.2, 10.9), (x, d+1.2, 10.9), (x, d+1.2, 9.4)]
                F.quad(*(q if e < 0 else q[::-1]), PANE, "glass")


def garages(F, s0, count, first):
    """Open bays, six metres each: rolled door, lit box and tool wall."""
    d, back = -3.2, -11.2
    s1 = s0+count*BAY
    kit = ("#dfe3e5", "#2c3d58", "#8c2f2c", "#2d5b50", "#d8dbd9", "#49545c", "#b8763a", "#34406b", "#cfd5d8")
    F.wall(s0, s1, 3.35, 3.9, d, GREY, "stone")
    F.quad((s0, d, .04), (s0, back, .04), (s1, back, .04), (s1, d, .04), "#b9bcbb", "stone")
    F.quad((s0, back, 3.35), (s0, d, 3.35), (s1, d, 3.35), (s1, back, 3.35), "#c9cccb")
    for i in range(count):
        a, b, k = s0+i*BAY, s0+(i+1)*BAY, first+i
        tone = kit[(k//4) % len(kit)]
        for o0, o1 in ((a, a+.32), (b-.32, b)):
            F.wall(o0, o1, 0, 3.35, d, "#b4b8b7", "stone")
        F.wall(a+.32, b-.32, 0, 3.35, back, "#e9ebea")
        F.wall(a+.32, b-.32, 2.25, 3.0, back+.04, tone)
        F.wall(a+.32, b-.32, 2.92, 3.35, d-.12, "#eef0ef")
        for q in ([(a+.32, d, 0), (a+.32, d, 3.35), (a+.32, back, 3.35), (a+.32, back, 0)],
                  [(b-.32, back, 0), (b-.32, back, 3.35), (b-.32, d, 3.35), (b-.32, d, 0)]):
            F.quad(*q[::-1], "#d3d7d8")
        F.box(a+.5, a+2.1, back+.1, back+.9, .04, 1.15, tone)
        F.box(b-2.6, b-.5, back+.1, back+.8, .04, 1.9, "#3a4349")
        F.g.m["lamp"].beam(F.P(a+1, d-3.4, 3.28), F.P(b-1, d-3.4, 3.28), .24, "#fffdf4", .06, True)
        F.wall(a+2.7, a+3.3, 3.42, 3.82, d+.04, "#e9ebe8")


def pit(g):
    q = ring(max(polygons(g.survey.polygon(item(g, "F1 Pit Building"))), key=lambda p: p.area))
    north, south = q[np.argmin(q[:, 1]+0*q[:, 0])], None
    q = np.asarray(g.survey.local(g.survey.ref.points(item(g, "F1 Pit Building"))))
    north, south = q[8], q[7]
    y = float(np.median(g.site.ground.height(np.array([north+(south-north)*k/12+(9, 0) for k in range(13)]))))
    F, L = frame(g, north, south, y)
    foot = -2.6
    starts = [k*(WING+CORE) for k in range(4)]
    back = 24.
    # Plinth under the long level floor, where the ground falls away.
    F.box(0, L, -back, -3.24, foot, 0, "#a9aba7", "stone", False)
    F.box(0, L, -3.24, -1.2, -1.2, .02, "#b9bab6", "stone")
    for k, s0 in enumerate(starts):
        s1 = s0+WING
        garages(F, s0, 9, k*9)
        F.sweep(s0, s1, [(-3.2, 3.9), (-1., 3.9), (-.6, 4.3), (-.45, 5.35), (-.75, 5.38), (-2.2, 5.3)], [PALE, PALE, MINT, PALE, GREY])
        F.wall(s0, s1, 5.3, 7.55, -2.2, PANE, "glass")
        for i in range(19):
            s = s0+WING*i/18
            F.beam((s, -2.15, 5.3), (s, -1.9, 7.55), .13, MINT if i % 3 == 0 else PALE, "painted", .16)
        F.sweep(s0, s1, [(-2.2, 7.55), (-.2, 7.55), (.1, 7.75), (.1, 8.1), (-.9, 8.1)], [GREY, PALE, "#dde0de", PALE])
        for i in range(9):      # columns of the arcade
            F.beam((s0+3+i*6, -1.1, 0), (s0+3+i*6, -1.1, 3.9), .3, PALE, "stone")
        upper(F, s0, s1, back)
        # Strip truss with projectors on the slab edge.
        for r in (7.85, 8.2):
            F.beam((s0, .5, r), (s1, .5, r), .07, STEEL)
        for i in range(18):
            s = s0+1.5+i*3
            F.quad((s-1.5, .5, 7.85), (s-1.42, .5, 7.85), (s, .5, 8.2), (s-.08, .5, 8.2), STEEL, "metal")
            F.quad((s-.08, .5, 8.2), (s, .5, 8.2), (s+1.5, .5, 7.85), (s+1.42, .5, 7.85), STEEL, "metal")
            if i % 2:
                F.beam((s-.35, .8, 7.95), (s+.35, .8, 7.95), .34, "#3a4044", deep=.2)
        a, b = s0+(4 if k % 2 else 26), s0+(26 if k % 2 else 50)
        g.sign("SINGAPORE" if k % 2 else "OVERCUT", F.xy(a+4, .5), F.xy(b-4, .5), y+12.15, y+13.35, "#e8e9e5", "#c4322f" if k % 2 else "#33406b")
        # Rear galleries with rails, seen from the paddock and the Flyer.
        R = Frame(g, F.xy(s1, -back), -F.t, y)
        for h in (4., 8.):
            R.box(0, WING, 0, 1.9, h-.25, h, PALE, "stone", True, True)
            for r in (.55, 1.05):
                R.beam((0, 1.8, h+r), (WING, 1.8, h+r), .06, WHITE)
            R.wall(1, WING-1, h+.6, h+2.6, .04, PANE, "glass")
        for i in range(10):
            R.beam((WING*i/9, 1.8, foot), (WING*i/9, 1.8, 12), .22, PALE, "stone")
            if i < 9:
                R.wall(WING*i/9+.8, WING*(i+1)/9-.8, 0, 3.2, .04, "#d9dbd9")
        F.g.under(F.rect(s0, s1, -back-2.4, -back), y+12.1, PALE)
        R.quad((0, 2.4, 12.12), (0, 0, 12.2), (WING, 0, 12.2), (WING, 2.4, 12.12), MINT2)
        # Dark solar arrays on the slope.
        for i in range(4):
            a, b = s0+3+i*12.6, s0+3+i*12.6+10
            F.quad((a, -8, 14.32), (a, -13, 12.85), (b, -13, 12.85), (b, -8, 14.32), "#26344a", "glass")
    for s0 in [v+WING for v in starts[:3]]:
        s1 = s0+CORE        # service core: stairs, open terrace and plant
        F.box(s0, s1, -back+1, -4, 0, 8.1, "#a2a7a7", "stone")
        F.box(s0, s1, -4, -1.4, 7.6, 8.1, PALE, "stone", True, True)
        for a in (s0+.8, s0+4.7):
            F.wall(a, a+3.4, .1, 2.9, -3.96, "#e6e8e6")
            F.wall(a, a+3.4, 4.6, 7., -3.96, PANE, "glass")
        g.rail(F.xy(s0, -1.5), F.xy(s1, -1.5), y+8.1, WHITE)
        F.box(s0+.8, s1-.8, -back+3, -9, 8.1, 13.4, "#6d7476", "metal")
        for h in np.arange(8.8, 13.2, .75):
            F.wall(s0+.8, s1-.8, h, h+.3, -8.95, "#969d9e", "metal")
        F.beam((s0+.4, -.6, 8), (s0+.4, -1.1, 4), .5, PALE, "stone")
    # Low barrel between the wings and the race control end.
    s0, s1 = starts[3]+WING, 266.
    F.box(s0, s1, -back, -3.2, 0, 8.1, "#a7abab", "stone")
    F.box(s0, s1, -3.2, -.9, 7.6, 8.1, PALE, "stone", True, True)
    F.box(s0, s1, -3.2, -1.2, 3.8, 4.2, PALE, "stone", True, True)
    g.rail(F.xy(s0, -1), F.xy(s1, -1), y+8.1, WHITE)
    g.rail(F.xy(s0, -1.3), F.xy(s1, -1.3), y+4.2, WHITE)
    F.wall(s0+6, s0+14, 4.4, 7.4, -3.12, PANE, "glass")
    for i in range(5):
        F.beam((s0+6+i*2, -3.05, 4.3), (s0+6+i*2, -3.05, 7.5), .18, MINT, "painted")
    for i in range(5):
        F.wall(s0+2+i*4.2, s0+5+i*4.2, .1, 3., -3.14, WHITE)
        F.wall(s0+2+i*4.2, s0+5+i*4.2, .95, 1.02, -3.1, "#b6bbbb")
    arc = [(-4.4+4.2*math.cos(a)-4.2, 8.1+4.1*math.sin(a)) for a in np.linspace(0, math.pi/2, 6)]
    for i in range(8):
        F.sweep(s0+(s1-s0)*i/8, s0+(s1-s0)*(i+1)/8, [*arc, (-back, 11.6)], MINT if i % 2 else "#86d2b9")
    F.wall(s1, s0, 0, 11.6, -back, GREY, "stone")
    F.quad((s0, -.4, 8.1), (s0+2.2, -.4, 8.1), (s0+9.4, -1.6, 0), (s0+6.6, -1.6, 0), "#d2d6d5", "stone")
    F.quad((s0+6.6, -1.6, 0), (s0+9.4, -1.6, 0), (s0+9.4, -3.1, 0), (s0+6.6, -3.1, 0), GREY, "stone")
    F.quad((s0+2.2, -.4, 8.1), (s0+2.2, -3.1, 8.1), (s0+9.4, -3.1, 0), (s0+9.4, -1.6, 0), "#b9bfbf", "stone")
    # Race control end: solid grey base, the same leaning storey above.
    s2 = L
    F.box(s1, s2, -back, -2.2, 0, 8.1, "#b3b7b7", "stone")
    F.box(s1, s2, -2.2, -.9, 3.7, 4.5, "#8f9696", "stone", True, True)
    for i in range(4):
        F.wall(s1+2+i*8, s1+8+i*8, 4.9, 7.3, -2.14, "#7f9aa0", "glass")
        for j in range(4):
            F.beam((s1+2+i*8+j*2, -2.1, 4.9), (s1+2+i*8+j*2, -2.1, 7.3), .12, WHITE, "painted")
        F.wall(s1+2.6+i*8, s1+5.6+i*8, .05, 3., -2.15, WHITE)
    upper(F, s1, s2, back, True, "#e3e6e4")
    g.sign("SINGAPORE", F.xy(s1+7, .5), F.xy(s2-7, .5), y+12.1, y+13.4, "#e8e9e5", "#c4322f")
    pavilion(g, F, L)
    # Red tubes that spell the city on the roof, foot of the letters to the east.
    for i, ch in enumerate("SINGAPORE"):
        s = 232-i*26.6
        for a, b in zip(GLYPH[ch][:-1], GLYPH[ch][1:]):
            P = lambda p: (s-p[0]*.95, -10.4-p[1]*1.02, 14.62-(3.4+p[1]*1.02)*.1412+.32)
            F.beam(P(a), P(b), .5, "#c8372f", "painted", .3)


def pavilion(g, F, L):
    """Glass room on braced steel legs beside the last corner, under a rolled shell."""
    s0, s1, d0, d1, h = L+.8, L+31, -20., 2.4, 7.6
    F.box(s0, s1, d0, d1, h-.7, h, "#8e9594", "metal", "#b9bcb8", True)
    for i in range(5):
        s = s0+1+(s1-s0-2)*i/4
        for d in (d0+1, -9, d1-1):
            p = F.xy(s, d)
            if not g.free(p, .4):
                continue
            gr = g.ground(p)-F.y
            F.beam((s, d, gr-.4), (s, d, h-.7), .4, "#d6d9d6", "painted")
            if i < 4 and d != -9:
                e = s+(s1-s0-2)/4
                F.beam((s, d, gr+.5), (e, d, h-1), .16, "#d6d9d6", "painted")
                F.beam((e, d, gr+.5), (s, d, h-1), .16, "#d6d9d6", "painted")
    F.box(s0, s0+11, d0+1, -4, 0, h-.7, "#4b6f61", "painted", False)
    a, b, c, d = s0+.5, s1-5.5, d0+1.5, d1-5.5
    for e0, e1 in (((a, d), (b, d)), ((b, d), (b, c)), ((b, c), (a, c))):
        n = max(2, round(math.dist(e0, e1)/3))
        G, size = frame(g, F.xy(*e0), F.xy(*e1), F.y)
        G.wall(0, size, h, h+4.1, 0, "#4f6b73", "glass")
        for i in range(n+1):
            G.beam((size*i/n, .05, h), (size*i/n, .05, h+4.1), .16, WHITE, "painted")
        G.box(0, size, -.4, .4, h+4.1, h+4.5, WHITE)
    for e0, e1 in (((s0, d1-.2), (s1-.2, d1-.2)), ((s1-.2, d1-.2), (s1-.2, d0+.2))):
        g.rail(F.xy(*e0), F.xy(*e1), F.y+h, WHITE, 1.15, 2.2)
    # The shell starts over the terrace, rises to the west and rolls under.
    roll = [(d1-3.6, h+4.55), (-8, h+6.3), (d0+4, h+8.3)]
    roll += [(d0+4-3.6*math.sin(t), h+4.9+3.4*math.cos(t)) for t in np.linspace(.35, math.pi*.98, 8)]
    n = 9
    for i in range(n):
        x0, x1 = s0+.2+(s1-s0-3)*i/n, s0+.2+(s1-s0-3)*(i+1)/n
        F.sweep(x0, x1, roll, "#7fae93" if i % 2 else "#86b59a")
        F.sweep(x1, x0, [(p[0], p[1]-.35) for p in roll], "#dfe3df")
    for x in (s0+.2, s1-2.8):
        for p, q in zip(roll[:-1], roll[1:]):
            F.beam((x, p[0], p[1]-.18), (x, q[0], q[1]-.18), .3, WHITE, "painted", .42)
    for i in range(7):
        F.beam((s1-3+.1, d0+2.5+i*3, h+4.4), (s1-2.9, d0+4+i*3, h+7.8-i*.62), .1, WHITE)
    # Covered bridge and lift tower to the paddock.
    F.box(s1-9, s1-6, d0-13, d0, h+.2, h+3.2, "#7fae93", "painted", True, True)
    p = F.xy(s1-7.5, d0-15)
    if g.free(p, 3):
        g.box(p, F.t, 4.6, 4.6, g.ground(p)-.5, F.y+h+4.6, "#7a9b80")


def corner_house(g):
    """Two storey event pavilion at the foot of the final corner."""
    q = [(p, f) for f, p in g.site.parts(("modelled",)) if 650 < p.centroid.x < 730]
    if not q:
        return
    p = O(q[0][0].simplify(.8).buffer(-.6, join_style="mitre"))
    if g.keep.intersects(p):
        p = O(max(polygons(p.difference(g.keep.buffer(1.5))), key=lambda v: v.area))
    y = level(g, p)
    g.extrude(p, low(g, p), y+.4, "#6f7577", "stone")
    g.facade(p, y+.4, y+3.4, 1, 2.6, "#31383c", "#3f5560", GREY, sill=.12, pier=.08, mat="metal")
    for h, grow in ((3.4, .9), (7.2, 1.7)):
        w = O(p.buffer(grow, join_style="mitre"))
        if g.keep.intersects(w):
            w = O(max(polygons(w.difference(g.keep.buffer(.5))), key=lambda v: v.area))
        g.extrude(w, y+h, y+h+.42, "#eef0ec", "painted", "#d6d9d5", True)
    g.facade(O(p.buffer(-.5)), y+3.82, y+7.2, 1, 2.6, "#dfe2df", "#3f5560", GREY, sill=.1, pier=.06, mat="metal")
    up = O(p.buffer(-5, join_style="mitre"))
    if up.area > 60:
        g.facade(up, y+7.6, y+10.2, 1, 2.6, "#dfe2df", "#3f5560", GREY, sill=.12, pier=.07, mat="metal")
        g.extrude(O(up.buffer(1.4)), y+10.2, y+10.6, "#eef0ec", "painted", "#d6d9d5", True)


# -- bayfront -----------------------------------------------------------------

def flyer(g):
    """Wheel of 150 m on two raked columns over the round terminal."""
    p = O(g.plan(item(g, "Singapore Flyer, terminal")).buffer(-1.8).simplify(.7))
    c, u, v, long, _ = g.axes(g.plan(item(g, "Singapore Flyer, wheel")))
    y = level(g, p, .5)
    foot = low(g, p)
    hole = O(shp.Polygon(disc(p.centroid.coords[0], 17, 18)))
    last = p
    for k, (h, back) in enumerate(((0, 3.), (4.6, 5.4), (9.2, 8.6))):
        room = O(p.buffer(-back))
        g.facade(O(room.difference(hole)), (foot if k == 0 else y+h+.2), y+h+3.8, 1, 4.2, "#cfc8b8", "#46545a", "#8f8f86", sill=.1, pier=.1, mat="metal", deep=.15)
        slab = O(p.buffer(0 if k == 0 else 3.-back+(1.2 if k == 1 else 1.6)).difference(hole))
        g.extrude(slab, y+h+3.7, y+h+4.75, WHITE, "stone", "#7d9068" if k < 2 else "#c7c5bb", None)
        g.under(slab, y+h+3.7, "#b08a63", "stone")
        last = slab
        rim = O(slab.buffer(-.4))
        g.extrude(shp.Polygon(rim.exterior.coords), y+h+4.75, y+h+5.5, "#a9c0c4", "glass")
    hub, F = y+90, Frame(g, c, u, y)
    n, R = 28, 70.5
    w, m = "#e3e7e8", g.m["painted"]
    P = lambda i, r, d: (*F.xy(r*math.sin(i*math.tau/n), d), hub-r*math.cos(i*math.tau/n))
    def drum(x, h, r, d0, d1, tint, sides, mat="painted"):
        for i in range(sides):
            a, b = i*math.tau/sides, (i+1)*math.tau/sides
            A, B = (x+r*math.cos(a), h+r*math.sin(a)), (x+r*math.cos(b), h+r*math.sin(b))
            g.m[mat].quad((*F.xy(A[0], d0), A[1]), (*F.xy(A[0], d1), A[1]), (*F.xy(B[0], d1), B[1]), (*F.xy(B[0], d0), B[1]), tint)
        for d, e in ((d0, 1), (d1, -1)):
            pts = [(*F.xy(x+r*math.cos(i*math.tau/sides), d), h+r*math.sin(i*math.tau/sides)) for i in range(sides)][::e]
            g.m[mat].add(pts, [k for i in range(1, sides-1) for k in (0, i, i+1)], tint)
    for s in (-1, 1):
        base = F.xy(0, s*16)
        g.box(base, u, 9, 8, g.ground(base)-1, y+4, "#a4a8aa", "stone")
        g.beam((*base, y+3.5), (*F.xy(0, s*11), hub), 3.4, w, "painted", 3.6)
        drum(0, hub, 3., s*6, s*14, w, 16)
        for e in (-1, 1):
            far = F.xy(e*46, s*44)
            if g.free(far, 1):
                g.beam((*F.xy(0, s*12), hub), (*far, g.ground(far)+.4), .38, w, "painted")
    drum(0, hub, 1.9, -11, 11, w, 14)
    for i in range(n):
        for s in (-1, 1):
            d = s*2.6
            m.beam(P(i, R, d), P(i+1, R, d), .62, w)
            m.beam(P(i, R-4, d*.55), P(i+1, R-4, d*.55), .4, w)
            m.beam(P(i, R-4, d*.55), P(i+.5, R, d), .26, w)
            m.beam(P(i+.5, R, d), P(i+1, R-4, d*.55), .26, w)
            if i % 1 == 0:
                a, b = P(i, R-4, d*.4), P(i+(.5 if s > 0 else -.5), 2.6, s*5)
                g.m["metal"].beam(a, b, .1, STEEL)
        m.beam(P(i, R, -2.6), P(i, R, 2.6), .34, w)
        m.beam(P(i+.5, R, -2.6), P(i+.5, R, 2.6), .26, w)
        # Level capsule outside the rim, its long axis parallel to the spindle.
        a = i*math.tau/n
        x, h = (R+2.9)*math.sin(a), hub-(R+2.9)*math.cos(a)
        drum(x, h, 1.95, -3.4, 3.4, "#4f7484", 10, "glass")
        for d in (-3.42, 0, 3.3):
            for k in range(10):
                e, f = k*math.tau/10, (k+1)*math.tau/10
                q = [(*F.xy(x+2.03*math.cos(e), d+o), h+2.03*math.sin(e)) for o in (0, .3)]
                r = [(*F.xy(x+2.03*math.cos(f), d+o), h+2.03*math.sin(f)) for o in (0, .3)]
                m.quad(q[0], q[1], r[1], r[0], w)
        m.quad(*((*F.xy(x+o*1.3, e*3.3), h-1.6) for o, e in ((-1, -1), (-1, 1), (1, 1), (1, -1))), w)


def shell(g, name, tall):
    """Rounded glass shell under rows of folded aluminium shades."""
    p = O(g.plan(item(g, name)).buffer(1.5).buffer(-1.5))
    y, c = level(g, p, .3), np.asarray(p.centroid.coords)[0]
    n, rows = 60, 13
    a = np.arange(n*2)*math.pi/n
    edge = []
    for e in a:
        ray = shp.LineString([c, c+200*np.array([math.cos(e), math.sin(e)])]).intersection(p.exterior)
        edge.append(max(np.hypot(*(np.asarray(q.coords)[0]-c)) for q in getattr(ray, "geoms", [ray])))
    edge = np.asarray(edge)
    edge = (edge+np.roll(edge, 1)+np.roll(edge, -1))/3
    base = y+5.2
    def at(i, r, out=0.):
        w = r/rows*math.pi/2
        f = math.cos(w)**.62
        q = c+(edge[i % (2*n)]*f+out*math.cos(w))*np.array([math.cos(a[i % (2*n)]), math.sin(a[i % (2*n)])])
        return (*q, base+tall*math.sin(w)**.92+out*math.sin(w))
    last = rows-1
    for r in range(last):
        for k in range(n):
            i = 2*k
            g.m["glass"].quad(at(i, r), at(i, r+1), at(i+2, r+1), at(i+2, r), "#56706f")
            j = i+(r % 2)
            tip = at(j+1, r+.12, 1.15)
            tone = ("#c3c1b0", "#b4b2a2", "#cbc9ba")[(k+r) % 3]
            # Two flaps fold down from the upper corners to one point.
            g.m["metal"].add([at(j, r+1.05, .12), tip, at(j+1, r+1.12, .34)], [0, 2, 1], tone)
            g.m["metal"].add([at(j+1, r+1.12, .34), tip, at(j+2, r+1.05, .12)], [0, 2, 1], "#a6a596")
    top = [at(2*k, last) for k in range(n)]
    g.m["metal"].add([*top, (*c, base+tall+.2)], [v for k in range(n) for v in (k, n, (k+1) % n)], "#b9b8a8")
    # Stone drum with a glass foyer below the shell.
    g.extrude(O(p.buffer(-2.2)), low(g, p), y+1.2, "#ad9585", "stone")
    g.facade(O(p.buffer(-2.2).simplify(.4)), y+1.2, y+5.2, 1, 5, "#b9a08e", "#43575c", "#a39d8f", sill=.1, pier=.14)
    w = O(p.buffer(.5).simplify(.3))
    g.extrude(w, y+5., y+5.75, "#c9c3b2", "stone", "#c9c3b2", True)


def esplanade(g):
    base = O(g.plan(item(g, "Esplanade base and mall")).simplify(.4))
    base = max(polygons(base), key=lambda p: p.area)
    y = level(g, base, .3)
    body(g, base, y, 0, 11, 3, 6.2, "#b39a86", "#40525a", "#a59a8a", foot=low(g, base), sill=.62, pier=.4, deep=.5)
    g.extrude(O(base.buffer(.35)), y+10.4, y+11.5, "#c7b39f", "stone", "#a59a8a", True)
    shell(g, "Esplanade Theatre dome", 27)
    shell(g, "Esplanade Concert Hall dome", 27)
    p = O(g.plan(item(g, "Singtel Waterfront Theatre")))
    y = level(g, p)
    body(g, p, y, 4.5, 18, 5, 2.4, "#a8735f", "#8d5b4a", "#77716a", foot=None, sill=.12, pier=.3, deep=.3)
    body(g, O(p.buffer(-2)), y, 0, 4.5, 1, 4, "#5d5751", PANE, "#77716a", foot=low(g, p))
    # Merlion on its wave, water jet over the bay.
    c = np.asarray(g.plan(item(g, "Merlion")).centroid.coords)[0]
    y, F = g.ground(c), None
    y = max(y, -2.2)
    u = np.array([.7, .7])
    F, w = Frame(g, c, (-u[1], u[0]), y), "#f1f0ea"
    g.post(c, 5.5, y-3, y+.8, "#c9c6bb", "stone", 16)
    for h, r, e, r2, e2, h2 in ((.8, 2.6, 0, 1.9, .3, 2.2), (2.2, 1.9, .3, 1.35, -.35, 4.2), (4.2, 1.35, -.35, 1.7, .1, 6.2)):
        loft(g, disc(F.xy(0, e), r, 10), y+h, disc(F.xy(0, e2), r2, 10), y+h2, w, "stone")
    dome(g, F.xy(0, .1), 1.75, y+6.2, y+8.6, w, 10, 4, "stone")
    F.box(-.8, .8, 1.2, 2.5, 6.1, 7.4, w, "stone", True, True)
    for s in (-1.1, 1.1):
        F.box(s-.3, s+.3, -.2, .5, 7.8, 8.9, w, "stone")
    for i in range(6):
        a, b = i*1.9, (i+1)*1.9
        f = lambda d: 6.6+.18*d-.055*d*d
        F.beam((0, 2.4+a, f(a)), (0, 2.4+b, f(b)), .4+.06*i, "#dce9ee", "glass")


def works(g):
    """NS Square in 2025: hoarding, raw concrete frame and luffing cranes."""
    p = O(max(polygons(g.plan(item(g, "NS Square, under"))), key=lambda v: v.area))
    q = np.asarray(p.exterior.coords)[:, :2]
    for a, b in zip(q[:-1], q[1:]):
        size = np.hypot(*(b-a))
        if size < 2 or g.site.track.distance(shp.LineString([a, b])) > 40:
            continue
        n = max(1, round(size/6))
        for i in range(n):
            e, f = a+(b-a)*i/n, a+(b-a)*(i+1)/n
            if g.keep.intersects(shp.LineString([e, f])):
                continue
            h = [max(g.ground(e), -.5), max(g.ground(f), -.5)]
            w = "#e9ebe8" if i % 4 else "#d3d9da"
            for o in (0, 1):
                x, z = (e, f) if not o else (f, e)
                k = h if not o else h[::-1]
                g.m["painted"].quad((*x, k[0]-.6), (*x, k[0]+4), (*z, k[1]+4), (*z, k[1]-.6), w)
            g.beam((*e, h[0]-.3), (*e, h[0]+4.1), .14, "#9aa1a4")
    # Terraces of the future stand face the water, away from the course.
    a, b = np.array([8., 141.]), np.array([196., 151.])
    y = 3.4
    F, L = frame(g, b, a, y)
    n, C = 22, "#b9b6ac"
    for i in range(n):
        s = L*i/(n-1)
        F.beam((s, -3, -4), (s, -3, 13.5 if 4 < i < 17 else 9), .7, C, "stone")
        F.beam((s, -14, -6), (s, -14, 9), .7, C, "stone")
        F.beam((s, -26, -7), (s, -26, 3.4), .7, C, "stone")
        F.beam((s, -2, 9.2), (s, -30, 1.2), .7, "#a8a59b", "stone", 1.)
        if 4 < i < 17:
            F.beam((s, -3, 13.4), (s, -3, 15), .1, "#8a5a3c")
    for h, d0, d1 in ((4.2, -14, -1.5), (8.7, -9, -1.5)):
        F.box(0, L, d0, d1, h-.35, h, C, "stone", True, True)
        g.rail(F.xy(0, -1.6), F.xy(L, -1.6), y+h, "#d98b2b", 1.1, 6)
    F.box(L*5/21, L*16/21, -8, -1.5, 13.1, 13.45, C, "stone", True, True)
    for k in range(9):
        s0, s1 = L*k/9+.4, L*(k+1)/9-.4
        if k not in (2, 6, 7):
            F.quad((s0, -29, 1.75), (s1, -29, 1.75), (s1, -6, 8.3), (s0, -6, 8.3), "#c9c6bb", "stone")
    for i in range(0, n-1, 2):
        s = L*i/(n-1)
        F.wall(s, s+L/(n-1), 4.4, 8.3, -1.4, "#4f7c5a")
    for name, tint, turn, reach in (("crane 40", "#c8372f", .5, 44), ("crane 150", "#e5e6e2", 2.3, 40), ("crane 215", "#c8372f", 1.4, 42)):
        c = np.asarray(g.plan(item(g, name)).centroid.coords)[0]
        y0 = max(-3.5, g.ground(c))
        d = np.array([math.cos(turn), math.sin(turn)])
        g.lattice(c, (1, 0), 2., y0-1, y0+42, tint, 3.4, .16)
        top = y0+42
        g.box(c-d*3.2, d, 9.5, 2.6, top, top+.7, tint)
        g.box(c-d*6.4, d, 2.6, 2.4, top-.6, top+2.2, "#8c8e8c", "stone")
        g.box(c+d*.9+np.array([-d[1], d[0]])*1.9, d, 1.8, 1.4, top+.7, top+2.8, "#e9ebe8")
        a, tip = c+d*1.4, c+d*reach*.74
        side = np.array([-d[1], d[0]])*.75
        up = np.array([*(-d*1.1), 1.1])
        e0, e1 = np.array([*a, top+.9]), np.array([*tip, top+reach*.72])
        for o in (-side, side):
            g.beam(e0+(*o, 0), e1+(*(o*.4), 0), .16, tint)
        g.beam(e0+up, e1, .16, tint)
        for i in range(12):
            u0, u1 = i/12, (i+1)/12
            s0, s1 = side*(1-.6*u0), side*(1-.6*u1)
            g.beam(e0+(e1-e0)*u0+(*s0, 0), e0+up*(1-u1)+(e1-e0)*u1, .08, tint)
            g.beam(e0+(e1-e0)*u0-(*s0, 0), e0+up*(1-u1)+(e1-e0)*u1, .08, tint)
        mast = np.array([*(c-d*4.4), top+9])
        g.beam((*(c-d*.6), top+.7), mast, .3, tint)
        g.beam((*(c-d*6), top+.7), mast, .22, tint)
        g.beam(mast, e1, .1, "#50565a")
        g.beam(e1, (e1[0], e1[1], y0+18), .07, "#50565a")


def sands(g):
    """Three splayed towers that lean together under the SkyPark."""
    from venues.flyer import skypark
    from context import district
    site = g.site
    rows = [r for r in district.read(site) if r["height"] == 193 and district.footprint(r).distance(shp.Point(300, 780)) < 320]
    got = sorted([(p.centroid.y, p, base, top) for _, p, base, top in district.fit(site, rows)], key=lambda r: r[0])
    if len(got) != 3:
        return []
    for _, p, base, top in got:
        c, u, v, long, deep = g.axes(p)
        y0 = max(base, -4)
        if v[0] > 0:            # the city side leans inwards from the west
            v = -v
        n = 14
        for i in range(n):
            f = lambda k: 26*(1-k)**2.2
            k0, k1 = i/n, (i+1)/n
            h0, h1 = y0+(top-y0)*k0, y0+(top-y0)*k1
            for o, w0, w1, tint, mat in ((1, deep/2+.8+f(k0), deep/2+.8+f(k1), "#8fa3ad" if i % 2 else "#7f96a2", "glass"),
                                         (-1, -deep/2-.8, -deep/2-.8, "#c9ccc6" if i % 2 else "#a7b39c", "stone")):
                a, b = c-u*long/2*1.02, c+u*long/2*1.02
                q = [(*(a+v*w0), h0), (*(a+v*w1), h1), (*(b+v*w1), h1), (*(b+v*w0), h0)]
                g.m[mat].quad(*(q if o < 0 else q[::-1]), tint)
            for e in (-1, 1):
                a = c+u*e*long/2*1.02
                q = [(*(a-v*(deep/2+.8)), h0), (*(a-v*(deep/2+.8)), h1), (*(a+v*(deep/2+.8+f(k1))), h1), (*(a+v*(deep/2+.8+f(k0))), h0)]
                g.m["stone"].quad(*(q if e > 0 else q[::-1]), "#dcdcd5")
    return [skypark(site, g.layer, {})]


# -- civic district -----------------------------------------------------------

STONE, STONE2, SHADE = "#cdc7b8", "#bfb8a8", "#4b4a45"


def pediment(F, s0, s1, d, h, rise, tint, deep=1.2):
    m = (s0+s1)/2
    a, b, c = (s0, d, h), (m, d, h+rise), (s1, d, h)
    F.g.m["stone"].add([F.P(*a), F.P(*b), F.P(*c)], [0, 1, 2], tint)
    F.beam((s0, d-.1, h), (m, d-.1, h+rise), .5, tint, "stone", .5)
    F.beam((m, d-.1, h+rise), (s1, d-.1, h), .5, tint, "stone", .5)
    for p, q in (((s0, h), (m, h+rise)), ((m, h+rise), (s1, h))):
        F.quad((p[0], d, p[1]), (p[0], d-deep, p[1]), (q[0], d-deep, q[1]), (q[0], d, q[1]), "#9aa39b", "stone")


def steps(F, s0, s1, d0, d1, h0, h1, tint, n=8):
    for i in range(n):
        F.box(s0, s1, d0, d0+(d1-d0)*(i+1)/n, h1-(h1-h0)*(i+1)/n-.4, h1-(h1-h0)*i/n, tint, "stone")


def gallery(g):
    """City Hall, the old Supreme Court and the golden veil between them."""
    q = np.asarray(g.survey.local(g.survey.ref.points(item(g, "former City Hall"))))
    # Front from the north corner to the joint with the court.
    north, south = q[np.argmax(q@np.array([.87, -.5]))], q[np.argmax(q@np.array([.5, .87]))]
    front = O(shp.Polygon(q))
    y = level(g, front, .5)-.6
    south = max(q, key=lambda p: (p-north)@np.array([-.49, .87])-abs((p-north)@np.array([.87, .49]))*.2)
    F, L = frame(g, north, south, y)
    foot = low(g, front)
    deep = 63.
    wing = 17.
    a, b = wing, L-wing
    for s0, s1, d in ((0, a, 0), (b, L, 0), (a, b, -4.2)):
        p = F.rect(s0, s1, -deep, d)
        body(g, p, y, 0, 6.4, 1, 5.33, STONE2, SHADE, STONE, foot=foot, sill=.34, pier=.55, deep=.45)
        body(g, p, y, 6.4, 20.6, 2, 5.33, STONE, SHADE, STONE, sill=.3, pier=.5, deep=.5)
    # Rustication and the base below the giant order.
    F.box(a, b, -4.2, -.2, 5.4, 6.4, STONE, "stone")
    n = 9
    for i in range(n):
        s = a+(b-a)*(i+.5)/n
        F.box(s-3, s-1.6, -4.2, -.3, -1.5, 5.4, STONE2, "stone", False)
        F.box(s+1.6, s+3, -4.2, -.3, -1.5, 5.4, STONE2, "stone", False)
    for i in range(18):
        F.column(a+2+(b-a-4)*i/17, -1.5, .78, 6.4, 20.6, "#d8d2c4")
    for d, s0, s1 in ((-.2, 0, L),):
        for h0, h1, out in ((20.6, 21.5, .5), (21.5, 22.3, 1.3)):
            F.box(s0-out, s1+out, -deep-out, d+out, h0, h1, "#d6d0c2", "stone", STONE, True)
    F.box(a+.5, b-.5, -6, -1.4, 22.3, 25.4, STONE, "stone")
    for i in range(18):
        s = a+3+(b-a-8)*i/17
        F.wall(s, s+1.9, 23, 24.8, -1.36, SHADE, "glass")
    for s0, s1 in ((.8, a-1), (b+1, L-.8)):
        F.box(s0, s1, -14, -.8, 22.3, 24, STONE, "stone")
        for i in range(3):
            F.column(s0+2.4+i*(s1-s0-4.8)/2, .35, .55, 6.4, 20.6, "#d8d2c4")
        F.box(s0, s1, 0, 1.1, 5.8, 6.4, STONE, "stone", True, True)
    steps(F, L/2-16, L/2+16, -.4, 6.4, -.8, 5.6, "#c9c4b8", 10)
    for s in (L/2-17.6, L/2+16):
        F.box(s, s+1.6, -.4, 6.8, -1.6, 4., STONE, "stone")
    # Roof terrace under its gold and glass canopy.
    F.box(8, L-4, -deep+6, -12, 24.6, 25., "#b99a5b", "metal", "#cbb27a", True)
    for i in range(12):
        for d in (-13, -deep+7):
            F.beam((9+i*(L-15)/11, d, 22.3), (9+i*(L-15)/11, d, 24.6), .3, "#a9813c")
    F.beam((L/2, -3, 25.4), (L/2, -3, 38), .22, WHITE, "painted")
    F.quad((L/2+.2, -3, 35.6), (L/2+.2, -3, 37.8), (L/2+3.4, -3, 37.8), (L/2+3.4, -3, 36.7), "#e9e6e0")
    F.quad((L/2+.2, -3, 36.7), (L/2+.2, -3, 37.8), (L/2+3.4, -3.02, 37.8), (L/2+3.4, -3.02, 36.7), "#d43a35")
    court(g, F, L, foot)
    # Disc of the present Supreme Court behind.
    p = O(g.plan(item(g, "Supreme Court of Singapore")))
    c, base = np.asarray(p.centroid.coords)[0], F.y
    g.facade(O(shp.Polygon(disc(c, 13, 20))), base+18, base+41, 6, 3.6, "#c9ccc8", "#6d7d82", GREY, sill=.25, pier=.12)
    g.facade(O(shp.box(c[0]-34, c[1]-30, c[0]+30, c[1]+34)), min(low(g, p), base), base+30, 8, 4.6, "#d9d7cf", "#66757a", GREY, sill=.3, pier=.25)
    a, b, e = disc(c, 17, 32), disc(c, 26.5, 32), disc(c, 24.5, 32)
    loft(g, a, base+41, b, base+44.6, "#d7dad8")
    loft(g, b, base+44.6, b, base+45.9, "#5d6e74", "glass")
    loft(g, b, base+45.9, e, base+48.4, "#e3e5e2", top="#c4c8c6")


def court(g, F, s0, foot):
    """Former Supreme Court: portico, side wings and green copper dome."""
    deep, L = 58., 80.
    v0, w0 = s0+1., s0+15.5
    # Gold mesh veil hung from the roof, sweeping out over the entrance.
    n, m = 9, 10
    curve = [(-1.5-7.5*(1-k)**.5+13.*max(0, .62-k)**1.7*2.1, 1.5+25.2*k) for k in np.linspace(0, 1, m+1)]
    for i in range(n):
        a, b = v0+(w0-v0)*i/n, v0+(w0-v0)*(i+1)/n
        for j in range(m):
            tint = ("#b5822f", "#a8762a", "#c29140")[(i+j) % 3]
            F.quad((a, *curve[j]), (a, *curve[j+1]), (b, *curve[j+1]), (b, *curve[j]), tint, "metal")
    F.box(v0-.5, w0+.5, -deep+10, -9.5, 0, 25.6, "#8a98a0", "glass", "#c9b27d")
    for s in (v0+3, (v0+w0)/2, w0-3):
        F.beam((s, -5, -1), (s, -5, 8), .5, "#a8762a")
    a, b = w0+.5, s0+L
    mid = s0+42.
    for x0, x1, d in ((a, mid-13, 0), (mid+13, b, 0), (mid-13, mid+13, -2.6)):
        p = F.rect(x0, x1, -deep, d)
        body(g, p, F.y, 0, 6.4, 1, 4.6, STONE2, SHADE, STONE, foot=foot, sill=.34, pier=.5, deep=.45)
        body(g, p, F.y, 6.4, 19.4, 2, 4.6, STONE, SHADE, STONE, sill=.3, pier=.48, deep=.45)
        F.box(x0-.4, x1+.4, -deep, d+.9, 19.4, 21.2, "#d6d0c2", "stone", STONE, True)
    # Wings: six engaged Ionic columns each and hipped copper roofs.
    for x0, x1 in ((a, mid-13), (mid+13, b)):
        k = max(4, round((x1-x0)/4.4))
        for i in range(k):
            F.column(x0+1.6+(x1-x0-3.2)*i/(k-1), .7, .6, 6.4, 19.4, "#d8d2c4")
        F.box(x0, x1, 0, 1.6, 5.7, 6.4, STONE, "stone", True, True)
        F.box(x0, x1, -13, .2, 21.2, 23.2, STONE, "stone")
        hip(g, F.xy((x0+x1)/2, -6.5), F.t, x1-x0, 13, F.y+23.2, 4.2, "#8d9b8f")
    F.box(mid-14, mid+14, -2.6, 5.2, -1.5, 5.6, STONE2, "stone", "#d2ccbe")
    steps(F, mid-9, mid+9, 5.2, 10.2, -.8, 5.6, "#c9c4b8", 9)
    for i in range(6):
        F.column(mid-11+i*4.4, 3.6, .95, 5.6, 19.4, "#dcd6c8", 10)
    F.box(mid-14, mid+14, -2.6, 5.2, 19.4, 21.8, "#d6d0c2", "stone", STONE, True)
    pediment(F, mid-14, mid+14, 5.2, 21.8, 5., "#dcd6c8", 9)
    c = F.xy(mid, -22)
    F.box(mid-14, mid+14, -36, -8, 21.2, 25.5, STONE, "stone")
    g.post(c, 11, F.y+25.5, F.y+27, STONE, "stone", 24)
    g.post(c, 8.6, F.y+27, F.y+35, "#c7c1b2", "stone", 24)
    for q in disc(c, 10, 16):
        g.post(q, .5, F.y+27, F.y+34.4, "#dcd6c8", "stone", 6)
    g.post(c, 10.6, F.y+34.4, F.y+35.4, "#d6d0c2", "stone", 24)
    dome(g, c, 8.9, F.y+35.4, F.y+44.6, "#7fa38c", 24, 6)
    g.post(c, 1.6, F.y+44.2, F.y+47.4, "#d6d0c2", "stone", 10)
    dome(g, c, 1.8, F.y+47.4, F.y+49.4, "#7fa38c", 10, 3)
    c = F.xy(mid, -48)
    g.post(c, 5.2, F.y+21, F.y+27, "#c7c1b2", "stone", 16)
    dome(g, c, 5.4, F.y+27, F.y+32, "#7fa38c", 16, 4)


def victoria(g):
    """Twin halls with the clock tower between their fronts."""
    p = O(g.plan(item(g, "Victoria Theatre")))
    y, foot = level(g, p, .3), low(g, p)
    t = np.array([-.555, .832])
    F = Frame(g, (-707, 260), t, y)
    q = np.array([[(v-F.o)@F.t, (v-F.o)@F.n] for v in ring(p)])
    f0, b0, W = 30.5, -30., 38.
    w = "#efede4"
    for e in (-1, 1):
        s0, s1 = sorted((e*8.5, e*W))
        body(g, F.rect(s0, s1, b0, f0-7), y, 0, 13.2, 2, 4.2, w, "#4f5a5c", "#cfcdc4", foot=foot, sill=.36, pier=.5, deep=.4)
        F.box(s0-.5, s1+.5, b0-.5, f0-6.4, 13.2, 14.2, "#f7f6f0", "stone", True, True)
        c = F.xy((s0+s1)/2, (b0+f0-7)/2)
        hip(g, c, F.n, f0-7-b0, s1-s0, F.y+14.2, 6, "#8c8f8c", .2)
        # Portico: three arches below, Corinthian order and pediment above.
        m = (s0+s1)/2
        x0, x1 = m-9.5, m+9.5
        for s in (x0+.8, x0+6.6, x1-6.6, x1-.8):
            F.box(s-.8, s+.8, f0-7, f0, -1, 6.6, w, "stone", False)
            F.column(s, f0-1.1, .55, 6.6, 13.2, "#f7f6f0")
        for i in range(3):
            a, b = (x0+1.6, x0+5.8) if i == 0 else (x0+7.4, x1-7.4) if i == 1 else (x1-5.8, x1-1.6)
            r, c0 = (b-a)/2, (a+b)/2
            arch = [(c0-r*math.cos(k), 4.3+r*.95*math.sin(k)) for k in np.linspace(0, math.pi, 9)]
            for (s, h), (s2, h2) in zip(arch[:-1], arch[1:]):
                F.quad((s, f0-.05, h), (s, f0-.05, 6.6), (s2, f0-.05, 6.6), (s2, f0-.05, h2), w, "stone")
            F.wall(a, b, 0, 6.2, f0-6.96, "#3a4143", "glass")
        F.box(x0, x1, f0-7, f0, 6.4, 7., "#f7f6f0", "stone", True, True)
        F.box(x0, x1, f0-7, f0, 13.2, 14.4, "#f7f6f0", "stone", True, True)
        pediment(F, x0-.4, x1+.4, f0+.1, 14.4, 3.6, w, 9)
        g.rail(F.xy(x0, f0-.2), F.xy(x1, f0-.2), y+7, w, 1., 1.2)
    F.box(-8.5, 8.5, b0+8, 6, 0, 9.5, w, "stone", "#c9cdca")
    F.wall(-6, 6, .4, 7.5, 6.05, "#46585e", "glass")
    # Tower.
    c, k = F.xy(0, 13), 4.1
    for h0, h1, r in ((-1.5, 14, k+.35), (14, 33, k), (34.2, 42, k-.25), (43, 48, 3.1)):
        g.box(c, F.t, 2*r, 2*r, y+h0, y+h1, w, "stone")
    for h, r in ((14, k+.8), (33, k+.7), (42, k+.8), (48, 3.7)):
        g.box(c, F.t, 2*r, 2*r, y+h, y+h+(1.2 if h == 33 else .9), "#f7f6f0", "stone")
    for t2, n2 in ((F.t, F.n), (F.n, -F.t), (-F.t, -F.n), (-F.n, F.t)):
        G = Frame(g, c, t2, y)
        for h in (16, 20.5, 25, 29.2):
            G.wall(-.8, .8, h, h+2.6, k+.03, "#4f5a5c", "glass")
        for s in (-k+.5, k-.5):
            G.beam((s, k+.05, 14.9), (s, k+.05, 33), .6, "#f7f6f0", "stone", .3)
        d = k-.25+.05
        for r, tint, o in ((2.15, "#d8c48c", 0), (1.95, "#fbfaf4", .03)):
            g.m["painted"].add([G.P(r*math.cos(a), d+o, 38+r*math.sin(a)) for a in -np.arange(16)*math.tau/16],
                               [v for i in range(1, 15) for v in (0, i, i+1)], tint)
        G.beam((0, d+.08, 38), (.9, d+.08, 38.9), .12, "#26282a", "painted")
        G.beam((0, d+.08, 38), (-.3, d+.08, 39.6), .1, "#26282a", "painted")
        G.wall(-1.3, 1.3, 43.6, 47, 3.14, "#3f484a", "glass")
    g.post(c, 3., y+48.9, y+49.6, w, "stone", 12)
    dome(g, c, 2.9, y+49.6, y+52.6, w, 14, 4, "stone")
    g.beam((*c, y+52.4), (*c, y+55.4), .18, "#c9a94f")
    # Bronze founder on a plinth before the portico.
    s = F.xy(0, f0+3)
    if g.free(s, 1.4):
        g0 = g.ground(s)
        g.box(s, F.t, 2, 2, g0-.3, g0+2.6, "#d9d6cb", "stone")
        g.post(s, .42, g0+2.6, g0+4.6, "#3b3a31", "metal", 8, .5)
        dome(g, s, .3, g0+4.7, g0+5.3, "#3b3a31", 8, 3, "metal")


def clubs(g):
    # Singapore Cricket Club: tiled hips over deep verandas.
    p = O(g.plan(item(g, "Singapore Cricket Club")))
    y, foot = level(g, p, .3), low(g, p)
    t = -np.array([.875, .485])
    F = Frame(g, p.centroid.coords[0], t, y)
    q = np.array([[(v-F.o)@F.t, (v-F.o)@F.n] for v in ring(p)])
    cream, tile, blind = "#efe6cf", "#b5583a", "#7fae98"
    c = np.array([-1., .6])
    parts = [(-37, -11, -13, 8), (-11, 11, -12, 12), (11, 34, -12, 14)]
    for i, (s0, s1, d0, d1) in enumerate(parts):
        b = F.rect(s0+.2, s1-.2, d0+.4, d1-3.4).intersection(p.buffer(3))
        if b.is_empty:
            continue
        b = O(max(polygons(b), key=lambda v: v.area).simplify(.5))
        body(g, b, y, 0, 8.6, 2, 3.8, cream, "#4d5a50", cream, foot=foot, sill=.3, pier=.4, deep=.3)
        for e, d in ((1, d1), ):
            for k in range(max(2, round((s1-s0)/4))+1):
                s = s0+.4+(s1-s0-.8)*k/max(2, round((s1-s0)/4))
                if g.free(F.xy(s, d-.3), .4):
                    F.beam((s, d-.3, -2), (s, d-.3, 8.6), .34, WHITE, "painted")
            F.box(s0, s1, d-3.4, d, 4., 4.35, cream, "stone", True, True)
            g.rail(F.xy(s0, d-.3), F.xy(s1, d-.3), y+4.35, WHITE, 1., 1.4)
            for k in range(round((s1-s0)/4)):
                F.wall(s0+.8+k*4, s0+3.8+k*4, 7., 8.4, d-.25, blind)
                F.wall(s0+.8+k*4, s0+3.8+k*4, 2.6, 3.9, d-.25, blind)
        long, deep = max(s1-s0, d1-d0), min(s1-s0, d1-d0)
        hip(g, F.xy((s0+s1)/2, (d0+d1)/2), F.t if s1-s0 >= d1-d0 else F.n, long, deep, y+8.6, 5.8 if i == 1 else 5., tile)
    s = F.xy(0, 0)
    g.box(s, F.t, 3., 3., y+13.6, y+16, WHITE, "stone")
    dome(g, s, 2., y+16, y+18.2, "#7fa38c", 10, 3)
    # Singapore Recreation Club: slate hips and a green glass centre.
    p = O(g.plan(item(g, "Singapore Recreation Club")))
    q = ring(p)
    d = shp.distance(shp.Point(-560, -20), shp.points(q))
    edge = sorted(range(len(q)), key=lambda i: -np.hypot(*(q[i]-q[i-1])))[0]
    a, b = q[edge-1], q[edge]
    y = level(g, p, .3)
    F, L = frame(g, a, b, y)
    if (np.asarray(p.centroid.coords)[0]-F.o)@F.n > 0:
        F, L = frame(g, b, a, y)
    foot, wall = low(g, p), "#d8cfb9"
    body(g, O(p.buffer(-.4, join_style="mitre")), y, 0, 12.4, 3, 4., wall, "#3e5a55", "#8c9194", foot=foot, sill=.42, pier=.42, deep=.3)
    F.box(L/2-15, L/2+15, -12, .3, -1, 14.6, "#4f7a70", "glass", "#8c9194")
    for i in range(7):
        F.column(L/2-15+5*i, .9, .5, 0, 13.6, wall)
    F.box(L/2-16, L/2+16, -12, 1.8, 13.6, 14.8, wall, "stone", True, True)
    slate = "#66747d"
    for s0, s1, d, h, r in ((1, 26, 14, 12.4, 4.2), (L-26, L-1, 14, 12.4, 4.2), (26, L-26, 13, 14.8, 6.)):
        hip(g, F.xy((s0+s1)/2, -d/2+.2), F.t, s1-s0, d, y+h, r, slate, .8)
        F.box(s0, s1, -d+.5, -.3, h-.6, h, wall, "stone", None)


def cathedral(g):
    p = O(g.plan(item(g, "Saint Andrew")))
    y, foot, w = level(g, p, .4), low(g, p), "#f4f3ee"
    a, b = np.array([-654., -149.]), np.array([-622., -207.])
    F, L = frame(g, a, b, y)
    def nave(o, t, s0, s1, half, eave, ridge):
        G = Frame(g, o, t, y)
        body(g, G.rect(s0, s1, -half, half), y, 0, eave, 1, 4.4, w, "#5d6a73", "#a9aeb1", foot=foot, sill=.2, pier=.6, deep=.35)
        for e in (-1, 1):
            q = [(s0, e*(half+.4), eave), (s0, 0, ridge), (s1, 0, ridge), (s1, e*(half+.4), eave)]
            G.quad(*(q if e > 0 else q[::-1]), "#8f979b", "stone")
        for s, e in ((s0, -1), (s1, 1)):
            G.cap(s+e*.05, [(-half, eave), (0, ridge+.6), (half, eave)], w, "stone", e)
        n = max(1, round((s1-s0)/4.4))
        for i in range(n+1):
            for e in (-1, 1):
                s = s0+(s1-s0)*i/n
                G.beam((s, e*(half+.45), -2), (s, e*(half+.45), eave+.6), .8, w, "stone")
                G.beam((s, e*(half+.45), eave+.6), (s, e*(half+.45), eave+3.2), .4, w, "stone")
    nave(F.o, F.t, 6, L-2, 9.5, 8, 11.5)
    nave(F.o, F.t, 4, L-1, 5.6, 14, 21)
    nave(F.xy(L*.6), F.n, -26, 26, 5.4, 13, 19.5)
    c = F.xy(3)
    g.box(c, F.t, 9.6, 9.6, foot, y+30, w, "stone")
    for t2 in (F.t, F.n, -F.t, -F.n):
        G = Frame(g, c, t2, y)
        for h0, h1 in ((3, 9), (12, 18), (20.5, 28)):
            for s in (-1.7, 1.7):
                G.wall(s-.8, s+.8, h0, h1, 4.85, "#5d6a73", "glass")
                g.m["glass"].add([G.P(s-.8, 4.85, h1), G.P(s, 4.85, h1+1.5), G.P(s+.8, 4.85, h1)], [0, 1, 2], "#5d6a73")
    ring4 = [c+F.t*x*4.6+F.n*z*4.6 for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for q in ring4:
        g.post(q, .9, y+30, y+35, w, "stone", 6)
        g.post(q, .9, y+35, y+40, w, "stone", 6, .03)
    g.post(c, 4.2, y+30, y+63, w, "stone", 8, .05)


def monuments(g):
    p = O(g.plan(item(g, "Civilian War Memorial")))
    c, u, v, _, _ = g.axes(p)
    y, w = g.ground(c), "#eeece4"
    g.box(c, u, 21, 21, y-.8, y+.7, "#c9c6bc", "stone")
    g.box(c, u, 13, 13, y+.7, y+1.4, "#dcd9ce", "stone")
    for a in (-1, 1):
        for b in (-1, 1):
            o = c+u*a*1.75+v*b*1.75
            sq = lambda r, k: O(shp.Polygon([k+u*x*r+v*z*r for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]))
            loft(g, ring(sq(1.45, o)), y+1.4, ring(sq(.95, c+(o-c)*.72)), y+67, w, "stone", w)
    p = g.plan(item(g, "The Cenotaph"))
    c, u, v, _, _ = g.axes(p)
    y, w = g.ground(c), "#cfcdc3"
    for i, r in enumerate((9.5, 8, 6.6, 5.2)):
        g.box(c, u, r*2, r*1.5, y-.5 if not i else y+i*.45-.45, y+(i+1)*.45, w, "stone")
    g.box(c, u, 5, 3.8, y+1.8, y+6, w, "stone")
    g.box(c, u, 4.2, 3., y+6, y+16, w, "stone")
    g.box(c, u, 3.6, 2.4, y+16, y+17.2, w, "stone")
    g.box(c, u, 2.4, 1.6, y+17.2, y+18, w, "stone")
    # White stone obelisk and the bronze elephant on its pedestal.
    c = np.asarray(g.plan(item(g, "Dalhousie Obelisk")).centroid.coords)[0]
    y, w = g.ground(c), "#eceae0"
    for i, r in enumerate((3.4, 2.7, 2)):
        g.box(c, (1, 0), r*2, r*2, y-.4 if not i else y+i*.4-.4, y+(i+1)*.4, w, "stone")
    g.box(c, (1, 0), 2.4, 2.4, y+1.2, y+4.6, w, "stone")
    g.box(c, (1, 0), 2.9, 2.9, y+4.6, y+5, w, "stone")
    loft(g, ring(O(shp.box(*(c-.85), *(c+.85)))), y+5, ring(O(shp.box(*(c-.5), *(c+.5)))), y+13.6, w, "stone")
    g.post(c, .7, y+13.6, y+15, w, "stone", 4, .02)
    c = np.asarray(g.plan(item(g, "Chulalongkorn")).centroid.coords)[0]
    if g.free(c, 1.8):
        y, F = g.ground(c), Frame(g, c, (0, -1), 0)
        F.y = y
        for r, h0, h1 in ((1.8, -.4, .5), (1.4, .5, 1), (1.05, 1, 4.6), (1.4, 4.6, 5)):
            F.box(-r*1.25, r*1.25, -r, r, h0, h1, "#e8e4d8", "stone")
        z = "#4e4a3d"
        for s, d in ((-.7, -.32), (-.7, .32), (.6, -.32), (.6, .32)):
            F.beam((s, d, 5), (s, d, 5.8), .34, z, "metal")
        g.post(F.xy(-.05), .62, y+5.65, y+6.7, z, "metal", 10, .5)
        F.box(-.95, .85, -.5, .5, 5.7, 6.5, z, "metal")
        F.box(.8, 1.45, -.36, .36, 6, 6.8, z, "metal", True, True)
        F.beam((1.45, 0, 6.4), (1.7, 0, 5.1), .2, z, "metal")


# -- river mouth --------------------------------------------------------------

def anderson(g):
    """Three riveted bow trusses, lattice portals over both bays and white gates."""
    deck = O(g.plan(item(g, "Anderson Bridge, deck")))
    y = float(np.median([g.site.frames[int(((g.site.frames[:, :2]-p)**2).sum(1).argmin()), 2]
                         for p in ring(O(g.plan(item(g, "north arch"))))]))
    paint, m = "#e3e6e4", g.m["painted"]
    free = O(max(polygons(deck.difference(g.site.lane(.35))), key=lambda p: p.area))
    g.extrude(deck, y-2.4, y-.9, "#b9b8b0", "stone", None, True)
    lines = []
    for name in ("north arch", "central truss", "south truss"):
        q = ring(O(g.plan(item(g, "Anderson Bridge, "+name))))
        c, u, v, long, _ = g.axes(shp.Polygon(q))
        if u[0] < 0:
            u = -u
        lines.append((c, u, long))
        n, rise = 14, 7.2
        top = lambda k: 2.1+(rise-2.1)*(1-abs(2*k/n-1)**2.3)
        at = lambda k: c+u*(k/n-.5)*(long-1.2)
        g.beam((*at(0), y+.25), (*at(n), y+.25), .55, paint, "painted", .7)
        for k in range(n):
            a, b = (*at(k), y+top(k)), (*at(k+1), y+top(k+1))
            m.beam(a, b, .6, paint, .62)
            for x0, x1, h0, h1 in ((k, k+1, .5, top(k+1)-.2), (k, k+1, top(k)-.2, .5)):
                if (k < n/2) == (h0 < h1) or k in (n//2-1, n//2):
                    m.beam((*at(x0), y+h0), (*at(x1), y+h1), .16, paint, .48)
            m.quad((*at(k), y+top(k)-1.), (*at(k), y+top(k)-.3), (*at(k+.32), y+top(k+.32)-.3), (*at(k+.06), y+top(k)-1.1), paint)
        for k in range(1, n):
            for o in (-.16, .16):
                m.beam((*(at(k)+u*o), y+.5), (*(at(k)+u*o), y+top(k)-.2), .07, paint, .4)
            z = max(1, round((top(k)-.8)/.8))
            for i in range(z):
                h0, h1 = .55+(top(k)-.8)*i/z, .55+(top(k)-.8)*(i+1)/z
                e = -1 if i % 2 else 1
                p, q2 = at(k)-u*.16*e, at(k)+u*.16*e
                m.quad((*p, y+h0-.05), (*p, y+h0+.05), (*q2, y+h1+.05), (*q2, y+h1-.05), paint)
        for r in (.75, 1.05):
            g.beam((*at(.3), y+r), (*at(n-.3), y+r), .07, "#cfd3d1")
    # Lattice arches with a lantern under each crown.
    for (c0, u0, long), (c1, _, _) in zip(lines[:-1], lines[1:]):
        for k in (3, 4.6, 6.2, 7.8, 9.4, 11):
            a, b = c0+u0*(k/14-.5)*(long-1.2), c1+u0*(k/14-.5)*(long-1.2)
            h = 2.1+5.1*(1-abs(2*k/14-1)**2.3)
            arc = lambda t, r: (*(a+(b-a)*t), y+h+r+3.1*math.sin(math.pi*t)**.85)
            z = 12
            for i in range(z):
                t0, t1 = i/z, (i+1)/z
                m.beam(arc(t0, 0), arc(t1, 0), .15, paint)
                m.beam(arc(t0, .62), arc(t1, .62), .15, paint)
                p, q = (arc(t0, 0), arc(t1, .62)) if i % 2 else (arc(t0, .62), arc(t1, 0))
                m.beam(p, q, .07, paint)
            p = (a+b)/2
            g.beam((*p, y+h+3.1), (*p, y+h+2.3), .05, "#5b6463")
            g.post(p, .24, y+h+1.75, y+h+2.3, "#eef3ea", "lamp", 8, .3)
    for name in ("west gate, north", "west gate, south", "east gate, north", "east gate, south"):
        p = O(g.plan(item(g, name)))
        c, u, v, long, deep = g.axes(p)
        G, w = Frame(g, c, u, min(y, g.ground(c)+.3)), "#e6e7e2"
        for e in (-1, 1):
            G.box(*sorted((e*long/2, e*(long/2-1.05))), -deep/2, deep/2, -1, 5.6, w, "stone")
            for i in range(6):
                G.box(*sorted((e*(long/2+.07), e*(long/2-1.12))), -deep/2-.07, deep/2+.07, .3+i*.88, .85+i*.88, "#eff0ec", "stone", True, True)
        G.box(-long/2, long/2, -deep/2, deep/2, 4.4, 6.3, w, "stone", True, True)
        for h, o in ((6.3, .45), (6.9, .2), (7.6, .35)):
            G.box(-long/2-o, long/2+o, -deep/2-o, deep/2+o, h, h+(.6 if h < 7 else .35), "#f3f4f0", "stone", True, True)
        g.post(G.xy(0), .7, G.y+7.95, G.y+8.7, w, "stone", 8, .15)
    for name in ("east central pier", "west central pier"):
        c = np.asarray(g.plan(item(g, name)).centroid.coords)[0]
        if g.free(c, .55):
            h = min(y, g.ground(c)+.3)
            g.box(c, lines[0][1], 1.25, 1.25, h-.8, h+1.1, "#e6e7e2", "stone")
            g.post(c, .5, h+1.1, h+5, "#eceded", "stone", 10, .42)
            g.box(c, lines[0][1], 1.2, 1.2, h+5, h+5.4, "#e6e7e2", "stone")
            g.post(c, .28, h+5.4, h+6.3, "#eef3ea", "lamp", 8, .36)


def fullerton(g):
    p = O(g.plan(item(g, "Fullerton Hotel")).simplify(1.2))
    y, foot = level(g, p, .35), low(g, p)
    stone, light = "#c9c5b9", "#d6d2c7"
    body(g, O(p.buffer(-1.5, join_style="mitre")), y, 8.8, 27.5, 4, 4.6, stone, "#54564f", stone, sill=.34, pier=.52, deep=.45)
    body(g, p, y, 0, 8.2, 2, 4.6, stone, "#4a4a45", light, foot=foot, sill=.4, pier=.56, deep=.6)
    g.extrude(O(p.buffer(.35, join_style="mitre")), y+8.2, y+8.8, light, "stone", light, True)
    q = np.asarray(p.exterior.coords)[:, :2]
    for a, b in zip(q[:-1], q[1:]):
        size = np.hypot(*(b-a))
        if size < 9 or g.site.track.distance(shp.LineString([a, b])) > 95:
            continue
        F, _ = frame(g, a, b, y)
        n = max(2, round(size/4.6))
        for i in range(n+1):
            F.column(.9+(size-1.8)*i/n, -.75, .72, 8.8, 23.8, "#dad6cb", 8)
    g.extrude(O(p.buffer(-.2, join_style="mitre")), y+23.8, y+25.4, light, "stone", light, True)
    g.extrude(O(p.buffer(.9, join_style="mitre")), y+25.4, y+26.3, "#e0dcd2", "stone", light, True)
    # Red tiled mansard, then the white upper storeys.
    a, b = O(p.buffer(-1.2, join_style="mitre")), O(p.buffer(-5.4, join_style="mitre"))
    for k, d in enumerate(np.linspace(1.2, 5.2, 4)[:-1]):
        s = O(p.buffer(-d-.2, join_style="mitre"))
        g.extrude(s, y+27.4+k*1.2, y+28.6+k*1.2, "#a4523d", "stone", "#ab5a43")
    b = O(max(polygons(b), key=lambda v: v.area).simplify(1.5))
    g.facade(b, y+30.8, y+38, 2, 4.6, "#e9e7df", "#54564f", "#a3a19a", sill=.42, pier=.5, deep=.35)
    g.extrude(O(b.buffer(.7, join_style="mitre")), y+38, y+38.7, "#efede6", "stone", "#a3a19a", True)
    # Corner pavilions with pierced lanterns.
    for c in ((-553, 440), (-531, 441), (-516, 478), (-516, 505)):
        g.box(c, (1, 0), 7, 7, y+26, y+34, stone, "stone")
        g.box(c, (1, 0), 8, 8, y+34, y+34.6, light, "stone")
        g.box(c, (1, 0), 4.4, 4.4, y+34.6, y+38.4, stone, "stone")
        g.box(c, (1, 0), 6, 6, y+38.4, y+38.9, light, "stone")
    # Waterboat House: rounded white decks.
    p = O(g.plan(item(g, "Waterboat House")).simplify(.6))
    y, w = level(g, p), "#f2f0e8"
    body(g, O(p.buffer(-.8)), y, 0, 10.4, 3, 2.4, w, "#4f5f66", "#c8c5bb", foot=low(g, p), sill=.5, pier=.1, deep=.3)
    for h in (3.4, 6.9, 10.4):
        s = O(p.buffer(.5 if h < 10 else .1))
        if g.keep.intersects(s):
            s = p
        g.extrude(s, y+h-.18, y+h+.32, w, "stone", "#c8c5bb", True)
        e = np.asarray(s.exterior.coords)[:, :2]
        for a, b in zip(e[:-1], e[1:]):
            g.beam((*a, y+h+1.2), (*b, y+h+1.2), .07, "#dfe2df")
            g.beam((*a, y+h+.75), (*b, y+h+.75), .05, "#dfe2df")
            g.beam((*a, y+h+.3), (*a, y+h+1.2), .06, "#dfe2df")
    c = np.asarray(p.centroid.coords)[0]
    g.post(c, 3.6, y+10.7, y+13.4, "#5d7078", "glass", 16)
    g.post(c, 4.6, y+13.4, y+13.9, w, "stone", 16)
    # One Fullerton: waves of blue grey metal over glass.
    p = O(g.plan(item(g, "One Fullerton")))
    c, u, v, long, deep = g.axes(p)
    y = max(-1.2, level(g, p, .6))
    body(g, O(p.buffer(-3)), y, 0, 8.4, 2, 4, "#b8bab8", "#5b6d75", GREY, foot=low(g, p), sill=.16, pier=.08, deep=.3)
    u = u if u[1] > 0 else -u
    F = Frame(g, c-u*long/2, u, y)
    for k in range(4):
        s0, s1 = long*k/4+.6, long*(k+1)/4+2.6
        last = None
        for i in range(9):
            t = i/8
            s = s0+(s1-s0)*t
            h = 8.8+k*.05+3.4*math.sin(math.pi*min(1, t*1.08))**1.2+(1.2*t)
            if last:
                for d0, d1, z0, z1 in ((-deep/2-.6, 0, 0, .9), (0, deep/2+.6, .9, 0)):
                    F.quad((last[0], d1, last[1]+z1), (last[0], d0, last[1]+z0), (s, d0, h+z0), (s, d1, h+z1), "#8d98a2" if i % 2 else "#98a3ac", "metal")
                    F.quad((last[0], d0, last[1]+z0-.3), (last[0], d1, last[1]+z1-.3), (s, d1, h+z1-.3), (s, d0, h+z0-.3), "#d5d7d4")
                for d in (-deep/2-.6, deep/2+.6):
                    F.beam((last[0], d, last[1]-.15), (s, d, h-.15), .3, "#e1e3e0", "painted")
            last = (s, h)


# -- hotels, halls and the Padang ---------------------------------------------

def towers(g):
    # Ritz-Carlton: slab with a tall portal through its lower middle.
    p = O(g.plan(item(g, "Ritz-Carlton")))
    c, u, v, long, deep = g.axes(p)
    y = float(np.quantile(g.site.ground.height(ring(p)), .3))
    F = Frame(g, c, u, y)
    k = dict(sill=.42, pier=.46, deep=.35)
    for s0, s1, h0, h1, n in ((-long/2, -14, 0, 104, 24), (14, long/2, 0, 104, 24), (-long/2, long/2, 104, 140, 8)):
        g.facade(F.rect(s0, s1, -deep/2, deep/2), y+(h0 if h0 else -6), y+h1, n, 4.4, "#c6cfd4", "#4a5a63", "#aeb4b6", **k)
    g.under(F.rect(-14, 14, -deep/2, deep/2), y+104, "#b5bdc1", "stone")
    g.facade(F.rect(-14, 14, -deep/2+5, deep/2-5), y-6, y+30, 6, 4, "#aeb8bd", "#4a5a63", "#aeb4b6", sill=.2, pier=.15)
    for s in (-long/2+6, long/2-6):
        F.box(s-6, s+6, -deep/2+3, deep/2-3, 140, 145, "#b9c2c7", "stone")
    # Mandarin Oriental: open fan of floors over a podium.
    p = O(g.plan(item(g, "Mandarin Oriental")))
    c, u, v, long, deep = g.axes(p)
    y = level(g, p, .2)
    w, base = "#ebe9e0", O(p.buffer(-4, join_style="mitre"))
    body(g, p, y, 0, 15, 4, 5, w, "#6f7a85", "#b9b8ae", foot=min(low(g, p), y-1), sill=.4, pier=.25, deep=.5)
    for i in range(17):
        h = 15+i*3.35
        f = 11-i*.55
        a = O(p.buffer(-f, join_style="mitre"))
        g.extrude(a, y+h+2.35, y+h+3.35, w, "stone", None, True)
        g.extrude(O(p.buffer(-f-1.6, join_style="mitre")), y+h, y+h+2.35, "#7e8790", "glass", None)
        if i < 16:
            g.m["stone"].roof(a, y+h+3.36, "#c9c7bc")
    top = O(p.buffer(-2, join_style="mitre"))
    g.extrude(top, y+72, y+74, w, "stone", "#b9b8ae", True)
    # Pan Pacific: white slab with folded bay windows.
    p = O(g.plan(item(g, "Pan Pacific")).simplify(1.5))
    y = level(g, p)
    g.facade(p, min(low(g, p), y), y+146, 38, 4.2, "#eef0ee", "#8496a0", "#b9bdbd", sill=.36, pier=.36, deep=.7)
    g.facade(O(p.buffer(-5, join_style="mitre")), y+146, y+152, 1, 5, "#eef0ee", "#8496a0", "#b9bdbd")
    # Centennial neighbour with the pyramid cap.
    for f, q in g.site.parts(("modelled",)):
        if f.get("levels") == 41:
            q = O(q.simplify(1))
            y = level(g, q)
            g.facade(q, min(low(g, q), y), y+190, 41, 3.6, "#b3a497", "#4d565c", "#9d8e8b", sill=.4, pier=.42, deep=.3)
            c, u, v, long, deep = g.axes(q)
            for r0, r1, h0, h1 in ((.5, .47, 190, 196), (.47, .16, 196, 222)):
                sq = lambda r: [c+u*x*long*r+v*z*deep*r for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                a, b = ring(O(shp.Polygon(sq(r0)))), ring(O(shp.Polygon(sq(r1))))
                loft(g, a, y+h0, b, y+h1, "#a89a8e", "stone", "#9d8e8b")
    # Swissotel The Stamford: rings of balconies.
    p = O(g.plan(item(g, "Swissotel")))
    c = np.asarray(p.centroid.coords)[0]
    r = math.sqrt(p.area/math.pi)
    y = level(g, p)
    q = O(shp.Polygon(disc(c, r, 24)))
    g.facade(q, y-6, y+218, 36, 9, "#dfe2e4", "#6d7c85", "#c3c7c9", sill=.46, pier=.1, deep=1.1)
    g.extrude(O(shp.Polygon(disc(c, r*.72, 20))), y+218, y+226, "#d3d7d9", "stone", "#c3c7c9")
    # South Beach: two leaning glass blades with slanted louvres.
    for name, lean in (("South Beach North", 1), ("South Beach South", -1)):
        p = O(g.plan(item(g, name)))
        y, q = level(g, p), ring(p)
        c, u, v, long, deep = g.axes(p)
        n = 22
        for i in range(n):
            f0, f1 = i/n, (i+1)/n
            o = lambda f: u*lean*9*(f**1.6)
            tint = ("#7d929c", "#91a4ac")[i % 2]
            loft(g, q+o(f0), y+216*f0-(4 if not i else 0), q+o(f1), y+216*f1, tint, "glass", "#aab2b5" if i == n-1 else None)
            s = c+(q+o(f1)-c)*1.02
            for a, b in zip(s, np.roll(s, -1, 0)):
                g.beam((*a, y+216*f1), (*b, y+216*f1), .5, "#c5cccf")
    # Millenia Walk: row of steep pyramid roofs.
    p = O(g.plan(item(g, "Millenia Walk")))
    if not isinstance(p, shp.Polygon) or p.area < 1000:
        p = O(g.plan(next(v for v in g.items if v["name"] == "Millenia Walk")))
    c, u, v, long, deep = g.axes(p)
    y = level(g, p)
    body(g, p, y, 0, 15, 2, 6, "#c8a17c", "#51636b", "#b59a7d", foot=low(g, p), sill=.34, pier=.3, deep=.5)
    for i in range(7):
        s = c+u*long*((i+.5)/7-.5)
        if not p.contains(shp.Point(s)):
            continue
        g.box(s, u, 14.6, 14.6, y+15, y+18, "#d3b391", "stone", "#b59a7d")
        g.post(s, 9.6, y+18, y+31, "#7d9a92", "painted", 4, .05)


def halls(g):
    # Suntec convention centre: finned walls and a field of steel pyramids.
    p = O(g.plan(item(g, "Suntec")).simplify(1.5))
    y, foot = level(g, p, .3), low(g, p)
    body(g, p, y, 0, 6.5, 1, 7, "#8b8f90", "#3f4d52", GREY, foot=foot, sill=.2, pier=.25, deep=1.)
    g.facade(p, y+6.5, y+23.5, 3, 3.5, "#9aa5aa", "#51636a", "#a7adaf", band="#b6bfc3", sill=.16, pier=.13, deep=.5, mat="metal")
    c, u, v, long, deep = g.axes(p)
    nu, nv = 8, 6
    for i in range(nu):
        for j in range(nv):
            a, b = long/nu, deep/nv
            m = c+u*(i+.5-nu/2)*a+v*(j+.5-nv/2)*b
            if not p.buffer(4).contains(shp.Point(m)):
                continue
            q = [m-u*a/2-v*b/2, m+u*a/2-v*b/2, m+u*a/2+v*b/2, m-u*a/2+v*b/2]
            edge = i in (0, nu-1) or j in (0, nv-1)
            tip = (*m, y+33.5)
            for k in range(4):
                e, f = q[k], q[(k+1) % 4]
                g.m["painted"].add([(*e, y+25.4), tip, (*f, y+25.4)], [0, 1, 2], "#dfe3e4" if k % 2 else "#cdd3d5")
                if edge:
                    g.beam((*e, y+25.4), tip, .4, WHITE)
                    g.beam((*e, y+25.4), (*f, y+25.4), .4, WHITE)
                    h = (e+f)/2
                    g.beam((*h, y+23.4), (*e, y+25.4), .3, WHITE)
                    g.beam((*h, y+23.4), (*f, y+25.4), .3, WHITE)
    a = np.array([-172., -262.])
    F = Frame(g, a, (107, 61), y)
    G, L = frame(g, (-72.6, -202.1), (-177.5, -261.8), y)
    if (c-G.o)@G.n > 0:
        G, L = frame(g, (-177.5, -261.8), (-72.6, -202.1), y)
    s = L-19 if np.hypot(*(G.xy(L)-a)) < 20 else 4
    G.box(s, s+15, .1, .9, 8, 22, "#15181b", "painted", True, True)
    G.wall(s+.4, s+14.6, 8.4, 21.6, .94, "#27323d", "glass")
    # One Raffles Link: louvred wedge with a floating roof blade.
    p = O(g.plan(item(g, "One Raffles Link")).simplify(.8))
    y, foot = level(g, p, .3), low(g, p)
    body(g, O(p.buffer(-2.6, join_style="mitre")), y, 0, 5.4, 1, 6, "#a79f8e", "#38444a", GREY, foot=foot, sill=.15, pier=.2)
    g.extrude(O(p.buffer(.2, join_style="mitre")), y+5.4, y+6.4, "#c3c7c6", "stone", None, True)
    g.facade(p, y+6.4, y+35.6, 7, 3., "#d4d8d7", "#4a585f", "#aeb4b6", sill=.34, pier=.1, deep=.6, mat="metal")
    for i in range(7):
        h = y+6.4+29.2*(i+.62)/7
        s = O(p.buffer(.75, join_style="mitre"))
        q = np.asarray(s.exterior.coords)[:, :2]
        for a, b in zip(q[:-1], q[1:]):
            if g.site.track.distance(shp.LineString([a, b])) < 75:
                g.beam((*a, h), (*b, h), .5, "#dfe3e2", deep=.09)
                g.beam((*a, h-.55), (*b, h-.55), .4, "#dfe3e2", deep=.07)
    g.extrude(O(p.buffer(-3, join_style="mitre")), y+35.6, y+37.8, "#8f9a9e", "glass", None)
    g.extrude(O(p.buffer(3, join_style="mitre")), y+37.8, y+38.5, "#e3e6e4", "metal", "#c1c6c6", True)
    # Asian Civilisations Museum.
    p = O(g.plan(item(g, "Asian Civilisations")).simplify(.8))
    y = level(g, p)
    body(g, p, y, 0, 13.4, 3, 4.4, "#f1ede2", "#5a6462", "#b9674a", foot=low(g, p), sill=.36, pier=.48, deep=.5)
    g.extrude(O(p.buffer(.6, join_style="mitre")), y+13.4, y+14.2, "#f7f5ee", "stone", "#b9674a", True)
    for d, h in ((1.2, 1.3), (3., 2.6), (4.8, 3.9)):
        for s in polygons(p.buffer(-d, join_style="mitre")):
            g.extrude(O(s), y+14.2+h-1.3, y+14.2+h, "#b9674a", "stone", "#c0704f")


def stage(g):
    """Concert stage of the Padang, its scaffold back turned to the course."""
    p = O(g.plan(item(g, "Padang Stage")))
    c, u, v, long, deep = g.axes(p)
    to = g.site.frames[int(((g.site.frames[:, :2]-c)**2).sum(1).argmin()), :2]-c
    if (Frame(g, c, u, 0).n@to) < 0:
        u = -u
    y = level(g, p)
    F = Frame(g, c, u, y)
    a, b = long/2, deep/2
    F.box(-a, a, -b, b, -1.5, 1.8, "#1c1d20", "painted")
    for s in np.linspace(-a, a, 8):
        for d in (-b, b):
            F.beam((s, d, -1), (s, d, 14.5), .3, "#8d9498")
        F.beam((s, b, 14.5), (s, -b, 14.5), .2, "#8d9498")
    F.wall(-a, a, 1.8, 14.2, b+.05, "#1f2124")
    for h in (4.2, 8.2, 12.2):
        F.beam((-a, b+.25, h), (a, b+.25, h), .14, "#8d9498")
    for i in range(7):
        e, f = -a+2*a*i/7, -a+2*a*(i+1)/7
        F.beam((e, b+.25, 0), (f, b+.25, 14), .1, "#6f767a")
        F.wall(e+.1, e+.16, 1.8, 14.2, b+.09, "#33373b")
    for s, e in ((-a, -1), (a, 1)):
        F.quad(*[(s, d, h) for d, h in ((-b, 1.8), (-b, 13), (b, 13), (b, 1.8))][::e], "#232529")
    # Barrel membrane with its ribs, curved across the short side.
    arc = [(-(b+1.4)*math.cos(t), 13.8+5.4*math.sin(t)) for t in np.linspace(0, math.pi, 11)]
    for i in range(6):
        F.sweep(-a+2*a*i/6, -a+2*a*(i+1)/6, arc[::-1], "#a9adae" if i % 2 else "#b6babb")
    for i in range(7):
        s = -a+2*a*i/6
        for e, f in zip(arc[:-1], arc[1:]):
            F.beam((s, *e), (s, *f), .32, "#d5d9da")
    for s, e in ((-a, -1), (a, 1)):
        F.cap(s, arc, "#8f9495", end=e)
    F.box(-a+3, a-3, -b+1.5, -b+2, 11.6, 12.4, "#30343a", "painted", True, True)


def build(site, layer, stats, stands):
    g = City(site, layer)
    count, extra = {}, []
    size = lambda: sum(len(b.tris) for b in g.m.values())//3
    for make in (trusses, viaducts, link, millenia_link, pit, corner_house, flyer, esplanade, works, gallery, victoria,
                 clubs, cathedral, monuments, anderson, fullerton, towers, halls, stage, sands):
        before = size()
        got = make(g)
        count[make.__name__] = size()-before
        if make is sands:
            extra = [o for o in got if o]
    # Nothing solid may stand below 4.6 m over the course or the pit lane.
    inside = {}
    f = site.ribbons
    for name, b in g.m.items():
        q = np.asarray(b.verts)
        hit = shp.contains_xy(site.lane(.1).union(site.pit.drive), q[:, 0], q[:, 1])
        for p in q[hit]:
            k = ((f[:, :2]-p[:2])**2).sum(1).argmin()
            if f[k, 2]-.3 < p[2]-.35 < f[k, 2]+4.2:
                inside.setdefault(name, []).append([round(float(v), 1) for v in p])
    stats["city"] = dict(triangles=count, total=sum(count.values())+sum(o["triangles"] for o in extra),
                         inside={k: v[:12]+[len(v)] for k, v in inside.items()}, limitations="Sections, glazing, plant and works estimated.")
    print("CITY155", stats["city"])
    return g.finish()+g.signs()+extra
