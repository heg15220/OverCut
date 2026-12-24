"""RF-3D-02/03 RNF-02/03/07 SRS §6 §7.2. Jeddah Corniche Circuit, April 2025.

Footprints come from fieldwork/159/sheet.json and the 0.5 m radar scene of
9 March 2024 (Umbra open data, CC BY 4.0). Storeys, openings, roof shapes and
colours were read on the RaceFans and Motorsport Images galleries of 2023,
2024 and 2025 named in the sheet; none of those pictures is stored here.
Heights of the towers of the skyline are read against each other in the
oblique aerials (NV). Lettering is plain place names or OverCut.
"""
from atlasgeo import np, shp, math, polygons
from blender_mesh import Batch
from venues.city import City
from shapely.ops import substring

OWN = {"pit_building", "building", "canopy", "hospitality", "landmark", "screen", "bridge", "pontoon", "race",
       "Covered footbridge of turns 6 and 19", "Arch bridge of the pit entry", "Boarded footbridge of turn 25",
       "Telecom mast of the turn 13 park", "Observation drop tower of turn 14"}

SLAB, SAND, STONE, DECK = "#ece8dc", "#c9b391", "#d9d4c8", "#cfc7b6"
DARK, PANE, STEEL, GREY = "#1e262d", "#7d9094", "#a9afb1", "#b7b7b2"
WARM, COOL, GOLD, NAVY, PURPLE = "#ffe3b4", "#f4f8ff", "#d3a336", "#14233f", "#51298c"
WHITE, GREEN = "#f2f0ea", "#3f6a35"
UPPER = {}          # mapped blocks that the photographs show as mid-rise: index of centre -> look
MIDRISE = (((326, 962), 48, "#e8e6df", "#27406a"), ((306, 992), 45, "#e4dccb", "#4a5560"), ((332, 1087), 45, "#e6e1d6", "#3c4a55"),
           ((322, 1140), 52, "#ddd3bf", "#4a5560"), ((290, 966), 40, "#e4dccb", "#4a5560"))


def prepare(site):
    """Drop the mapped shells that this module replaces."""
    gone = [shp.Polygon(p) for p in (
        [(-122, 209), (6, 209), (6, 237), (-122, 237)],                      # bridge building of turns 2 and 22
        [(-78, 427), (34, 427), (34, 462), (-78, 462)],                      # bridge building of turn 23
        [(-130, 402), (-92, 402), (-92, 446), (-130, 446)],                  # mosque
        [(-36, -1030), (24, -1030), (24, -972), (-36, -972)],                # unfinished round tower
        [(-322, -1240), (-272, -1240), (-272, -1192), (-322, -1192)],        # mosque on the water
        [(380, 1560), (540, 1560), (540, 1720), (380, 1720)],                # sail tower
        [(-60, -135), (28, -135), (28, 5), (-60, 5)],                        # blue slab
        [(80, 290), (150, 290), (150, 356), (80, 356)],                      # glass tower of turn 1
        [(220, 730), (352, 730), (352, 812), (220, 812)])]
    kept = []
    for f in site.context["features"]:
        if f["kind"] == "building" and f.get("source") != "fieldwork" and len(f["points"]) > 2:
            c = shp.Point(np.mean(f["points"], 0))
            if any(p.contains(c) for p in gone):
                continue
            for at, high, wall, glass in MIDRISE:
                if math.dist(at, (c.x, c.y)) < 16 and shp.Polygon(f["points"]).buffer(0).area > 120:
                    f = {**f, "height": high, "levels": round(high/3.5), "colour": wall, "roof_colour": "#cfcabd"}
        elif f.get("name") == "Main grandstand":
            f = {**f, "roof": None}
        kept.append(f)
    site.context["features"] = kept


# -- tools --------------------------------------------------------------------
def ccw(p):
    return shp.orient_polygons(p if isinstance(p, shp.Polygon) else shp.Polygon(p))


def unit(v):
    v = np.asarray(v, float)
    return v/np.hypot(*v)


def rect(c, u, long, deep):
    c, u = np.asarray(c, float), np.asarray(u, float)
    v = np.array([-u[1], u[0]])
    return ccw([c+u*long/2*a+v*deep/2*b for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])


def soft(p, r, n=4):
    """Round the convex corners."""
    return p.buffer(-r).buffer(r, quad_segs=n).simplify(.04)


def run(ring, step, first=0.):
    """Points along a ring with their tangents."""
    line = shp.LineString(np.asarray(ring.coords)[:, :2])
    n = max(1, round(line.length/step))
    for i in range(n):
        s = line.length*(i+first)/n
        a = np.asarray(line.interpolate(s).coords)[0]
        b = np.asarray(line.interpolate(min(line.length, s+.05)).coords)[0]
        if np.hypot(*(b-a)) > 1e-6:
            yield a, unit(b-a)


class Board(City):
    def __init__(self, site, layer):
        super().__init__(site, layer)
        # Own names: the generic builder already writes atlas-city-*.
        self.m = dict(stone=Batch("jeddah-masonry", roughness=.84), painted=Batch("jeddah-enamel", roughness=.52, metalness=.1),
                      metal=Batch("jeddah-steel", roughness=.45, metalness=.45), glass=Batch("jeddah-glass", roughness=.2, metalness=.38),
                      lamp=Batch("jeddah-lamps", roughness=.4))
        self.room = self.keep.union(site.dress.cor.room())
        shp.prepare(self.room)
        self.rows, self.quads = [], []

    def clear(self, p, r=.6):
        return not self.room.intersects(shp.Point(p).buffer(r))

    def ring(self, poly, low, high, tint, mat="painted", out=0., back=False):
        """Upright faces round an outline, moved outwards by `out`."""
        for p in polygons(poly.buffer(out, join_style="mitre") if out else poly):
            for r in (ccw(p).exterior, *ccw(p).interiors):
                q = np.asarray(r.coords)[:, :2]
                for a, b in zip(q[:-1], q[1:]):
                    if np.hypot(*(b-a)) > .02:
                        self.m[mat].face(a, b, low, high, tint)
                        if back:
                            self.m[mat].face(b, a, low, high, tint)

    def slab(self, poly, low, high, edge, top, led=None, mat="stone", under=None):
        for p in polygons(poly):
            p = ccw(p)
            self.extrude(p, low, high, edge, mat, top)
            self.under(p, low, under or edge, mat)
            if led:
                self.ring(p, low+.08, low+.2, led, "lamp", .04)

    def glazing(self, poly, low, high, tint=DARK, frame="#3b4348", bay=2.4, mid=0.):
        self.ring(poly, low, high, tint, "glass")
        for p in polygons(poly):
            for r in (ccw(p).exterior, *ccw(p).interiors):
                for a, t in run(r, bay):
                    n = np.array([t[1], -t[0]])*.05
                    self.m["metal"].face(a+n-t*.06, a+n+t*.06, low, high, frame)
        if mid:
            self.ring(poly, mid, mid+.12, frame, "metal", .05)

    def balustrade(self, poly, h, tint=PANE, rise=1.08):
        inner = poly.buffer(-.18, join_style="mitre")
        self.ring(inner, h, h+rise-.06, tint, "glass", back=True)
        self.ring(inner, h+rise-.06, h+rise, "#d8dbd9", "metal", .035)

    def columns(self, poly, low, high, step, r, tint, sides=8, inset=.7, test=False):
        for p in polygons(poly.buffer(-inset, join_style="mitre")):
            for a, _ in run(ccw(p).exterior, step, .5):
                if not test or self.clear(a, r+.4):
                    self.post(a, r, low, high, tint, "stone", sides)

    def front(self, a, b, low, high, floors, bay, wall, glass, band=None, deep=.3, pier=.28, sill=.3, mat="stone"):
        """One recessed elevation, seen from the right hand side of a to b."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        t = unit(b-a)
        n = np.array([t[1], -t[0]])
        size = np.hypot(*(b-a))
        k = max(1, round(size/bay))
        w, tall = size/k*pier, (high-low)/floors
        self.m["glass"].face(a-n*deep, b-n*deep, low, high, glass)
        for i in range(k+1):
            c = a+t*np.clip(size*i/k, w/2, size-w/2)
            p, q = c-t*w/2, c+t*w/2
            self.m[mat].face(p, q, low, high, wall)
            self.m[mat].face(p-n*deep, p, low, high, wall)
            self.m[mat].face(q, q-n*deep, low, high, wall)
        for i in range(floors+1):
            lo, hi = max(low, low+tall*i-tall*sill/2), min(high, low+tall*i+tall*sill/2)
            o = n*.03
            self.m[mat].face(a+o, b+o, lo, hi, band or wall)
            if i < floors:
                self.m[mat].quad((*(a+o), hi), (*(a-n*deep), hi), (*(b-n*deep), hi), (*(b+o), hi), band or wall)

    def tower(self, poly, low, high, floors, band, glass, roof, share=.4, out=.35):
        """Far high-rise: glass prism with proud slab bands."""
        poly = ccw(poly)
        self.extrude(poly, low, high, glass, "glass")
        tall = (high-low)/floors
        for i in range(1, floors+1):
            self.ring(poly, low+tall*(i-share), low+tall*i, band, "stone", out)
        self.m["stone"].roof(ccw(poly.buffer(out, join_style="mitre")), high+.02, roof)

    def cut(self, a, b, low, high, holes, wall, deep=.5, back=DARK, mat="stone"):
        """Wall from a to b with arched openings, given as (s, h) rings."""
        import mapbox_earcut as earcut
        a, b = np.asarray(a, float), np.asarray(b, float)
        t = unit(b-a)
        n = np.array([t[1], -t[0]])
        size = np.hypot(*(b-a))
        at = lambda s, h, d=0.: (*(a+t*s-n*d), h)
        sheet = shp.Polygon([(0, low), (size, low), (size, high), (0, high)])
        for h in holes:
            sheet = sheet.difference(shp.Polygon(h))
        for p in polygons(sheet):
            rings = [np.asarray(r.coords)[:-1] for r in (p.exterior, *p.interiors)]
            v = np.vstack(rings)
            idx = earcut.triangulate_float64(v, np.cumsum([len(r) for r in rings], dtype="u4")).reshape(-1, 3)
            e, f, g = v[idx[:, 0]], v[idx[:, 1]], v[idx[:, 2]]
            turn = (f[:, 0]-e[:, 0])*(g[:, 1]-e[:, 1])-(f[:, 1]-e[:, 1])*(g[:, 0]-e[:, 0])
            idx = np.where((turn > 0)[:, None], idx[:, ::-1], idx)
            self.m[mat].add([at(*q) for q in v], idx.ravel().tolist(), wall)
        for h in holes:
            q = np.asarray(shp.orient_polygons(shp.Polygon(h)).exterior.coords)
            for p, r in zip(q[:-1], q[1:]):
                if min(p[1], r[1]) > low+.01 or abs(p[0]-r[0]) < .01:
                    self.m[mat].quad(at(*p), at(*r), at(*r, deep), at(*p, deep), wall)
            v = q[:-1]
            tris = [i for k in range(1, len(v)-1) for i in (0, k+1, k)]
            self.m["glass"].add([at(*p, deep) for p in v], tris, back)

    def dome(self, c, r, y, high, tint, point=0., sides=20, rings=7, mat="stone"):
        """Dome of radius r and height `high`; `point` sharpens the crown."""
        prof = []
        for i in range(rings+1):
            a = i/rings*math.pi/2
            prof.append((r*math.cos(a)*(1+.06*math.sin(2*a)), y+high*(math.sin(a)*(1-point)+point*(i/rings)**1.6)))
        self.lathe(c, prof, tint, sides, mat)

    def lathe(self, c, prof, tint, sides=16, mat="stone"):
        a = np.arange(sides)*2*math.pi/sides
        ring = np.column_stack((np.cos(a), np.sin(a)))
        for (r0, h0), (r1, h1) in zip(prof[:-1], prof[1:]):
            lo, hi = np.asarray(c)+ring*max(r0, .001), np.asarray(c)+ring*max(r1, .001)
            for i in range(sides):
                j = (i+1) % sides
                if r1 < .01:
                    self.m[mat].add(((*lo[i], h0), (*c, h1), (*lo[j], h0)), (0, 1, 2), tint)
                else:
                    self.m[mat].quad((*lo[i], h0), (*hi[i], h1), (*hi[j], h1), (*lo[j], h0), tint)

    def palm(self, p, high, seed):
        rng = np.random.default_rng(seed)
        y = self.ground(p)
        lean = rng.normal(0, .035, 2)*high
        top = np.asarray(p)+lean
        self.beam((*p, y-.2), (*top, y+high), .3, "#8b775c", "stone")
        turn = rng.uniform(0, 2)
        for i in range(9):
            a = turn+i*2*math.pi/9
            d = np.array([math.cos(a), math.sin(a)])
            s = np.array([-d[1], d[0]])*.42
            tone = ("#53703a", "#47632f", "#637a44")[i % 3]
            drop = rng.uniform(.2, 1.)
            line = [(top, y+high, .25), (top+d*1.5, y+high+.75-drop*.3, 1.), (top+d*3., y+high-.5-drop, .15)]
            for (q0, h0, w0), (q1, h1, w1) in zip(line[:-1], line[1:]):
                f = ((*(q0-s*w0), h0), (*(q1-s*w1), h1), (*(q1+s*w1), h1), (*(q0+s*w0), h0))
                self.m["stone"].quad(*f, tone)
                self.m["stone"].quad(*f[::-1], tone)

    # -- lettering: every text once in the sheet, used as often as needed -----
    def text(self, words, a, b, c, d, ground, ink, ratio):
        """Quad a (low, right), b (high, right), c (high, left), d (low, left)."""
        key = (words, ground, ink, round(ratio, 1))
        if key not in self.rows:
            self.rows.append(key)
        self.quads.append((self.rows.index(key), (a, b, c, d)))

    def plate(self, words, a, b, low, high, ground, ink):
        """On the wall from a to b, read from its right hand side."""
        self.text(words, (*a, low), (*a, high), (*b, high), (*b, low), ground, ink, math.dist(a, b)/(high-low))

    def signs(self):
        from atlasgeo import cv
        from trackside.kit import _type, rgb
        tall, wide, n = 128, 2048, len(self.rows)
        sheet = np.zeros((tall*n, wide, 3), "u1")
        board = Batch("jeddah-signs", image="jeddah-signs.png", roughness=.6)
        for i, (words, ground, ink, ratio) in enumerate(self.rows):
            row = np.empty((tall, wide, 3), "u1")
            row[:] = rgb(ground)
            w = _type(words, tall-20, rgb(ink), rgb(ground))
            fit = min(wide-30, max(8, round(w.shape[1]*wide/(tall*ratio))))
            w = cv.resize(w, (fit, tall-20), interpolation=cv.INTER_AREA)
            row[10:10+len(w), (wide-fit)//2:(wide-fit)//2+fit] = w
            sheet[i*tall:(i+1)*tall] = row
        for i, q in self.quads:
            v0, v1 = self.sign_row(i, n, .03)
            board.quad(*q, "#ffffff", [(1, v0), (1, v1), (0, v1), (0, v0)])
        assert cv.imwrite(str(self.site.path/"jeddah-signs.png"), sheet[:, :, ::-1])
        return [board.finish(self.site, self.layer)]


# -- pits ---------------------------------------------------------------------
def pits(g):
    q = np.asarray(g.survey.points(g.find("Pit building")[0]), float)
    a, b = q[0], q[1]                      # front line, south to north
    u, long = unit(b-a), math.dist(a, b)
    n = unit((a+b)/2-(q[2]+q[3])/2)
    deep = math.dist(b, q[2])
    y = float(np.median([g.ground(a+(b-a)*t+n*2) for t in np.linspace(0, 1, 9)]))
    P = lambda s, d: a+u*s+n*d
    def box(s0, s1, d0, d1, low, high, tint, mat="painted", roof=True):
        g.box(P((s0+s1)/2, (d0+d1)/2), u, s1-s0, abs(d1-d0), y+low, y+high, tint, mat, roof)
    # Quad between two points of the section, facing the lane or the sky.
    def strip(s0, s1, d0, h0, d1, h1, tint, mat="painted"):
        """Bottom or outer line first."""
        g.m[mat].quad((*P(s0, d0), y+h0), (*P(s0, d1), y+h1), (*P(s1, d1), y+h1), (*P(s1, d0), y+h0), tint)
    k = 45
    bay = long/k
    # Podium recess in the axis of the lattice canopy.
    c = np.asarray(g.plan(g.find("Podium and paddock")[0]).centroid.coords)[0]
    mid = float((c-a)@u)
    podium = (mid-9, mid+9)
    # Garages. Closed shutters only at the ends of the row.
    strip(0, long, 0, .04, -7.5, .04, "#8d9294", "stone")
    tones = ("#5a6066", "#6d2f33", "#2f4a63", "#8c8f91", "#2d5a54", "#7a5a2e", "#30363c", "#54497a", "#4b6a80", "#6a6f73")
    for i in range(k):
        s0, s1 = i*bay, (i+1)*bay
        tone = tones[(i//4) % len(tones)]
        box(s0-.28, s0+.28, -.75, 0, 0, 5.05, "#2b3035", roof=False)
        g.m["painted"].quad((*P(s0+.28, -7.5), y), (*P(s0+.28, 0), y), (*P(s0+.28, 0), y+4.4), (*P(s0+.28, -7.5), y+4.4), "#cfd2d2")
        g.m["painted"].quad((*P(s0-.28, 0), y), (*P(s0-.28, -7.5), y), (*P(s0-.28, -7.5), y+4.4), (*P(s0-.28, 0), y+4.4), "#cfd2d2")
        shut = i in (0, 1, k-1, k-2)
        if shut:
            strip(s0+.28, s1-.28, -.5, 0, -.5, 3.6, "#767d81", "metal")
            for h in np.arange(.4, 3.6, .4):
                strip(s0+.28, s1-.28, -.47, h, -.47, h+.05, "#5d6468", "metal")
        else:
            strip(s0, s1, -7.5, 0, -7.5, 4.4, "#dfe1e0")
            strip(s0+.6, s1-.6, -7.45, .9, -7.45, 2.5, tone)
            box(s0+.5, s0+1.5, -4.6, -2.2, 0, 1.15, tone)              # tool cabinets
            box(s1-1.3, s1-.6, -6.6, -4.4, 0, 1.9, "#3a4046")
            g.m["painted"].quad((*P(s0, -7.5), y+4.4), (*P(s1, -7.5), y+4.4), (*P(s1, 0), y+4.4), (*P(s0, 0), y+4.4), "#d8dad8")
            for d in (-2., -4.6):
                g.m["lamp"].quad((*P(s0+.9, d-.12), y+4.36), (*P(s1-.9, d-.12), y+4.36), (*P(s1-.9, d+.12), y+4.36), (*P(s0+.9, d+.12), y+4.36), COOL)
        strip(s0+.28, s1-.28, -.12, 3.55, -.12, 5.05, tone)            # header board
        strip(s0+.28, s1-.28, -.09, 3.55, -.09, 3.63, "#dcdedd")
        for f in (.25, .75):
            box(s0+bay*f-.07, s0+bay*f+.07, .1, 3.9, 4.86, 5.14, "#30363a", "metal", False)
            box(s0+bay*f-.55, s0+bay*f+.55, 1.1, 1.35, 5.03, 5.12, WARM, "lamp", False)
    # First floor gallery, second floor gallery and roof terrace.
    def gallery(h, lip, glass, top, s0, s1, tint=GOLD):
        box(s0, s1, -deep+3.3, lip, h-.42, h, "#d5d7d4", "stone", "#b9bab4")
        box(s0, s1, lip-.02, lip+.1, h-.35, h+1.22, tint)
        strip(s0, s1, lip+.13, h-.33, lip+.13, h-.27, WARM, "lamp")
        strip(s0, s1, lip-.05, h+1.22, lip-.05, h+1.27, "#dfe1df", "metal")
        strip(s0, s1, glass, h, glass, top, DARK, "glass")
        m = max(1, round((s1-s0)/2.64))
        for j in range(m):
            s = s0+(s1-s0)*(j+.5)/m
            strip(s-.06, s+.06, glass+.06, h+.3, glass+.06, top-.15, COOL, "lamp")
            if j % 3 == 1:
                box(s+1.1, s+1.5, glass, glass+.45, h, top, "#30363b", roof=False)
    for s0, s1 in ((0, podium[0]), (podium[1], long)):
        gallery(5.58, 4.1, -1.4, 9.5, s0, s1)
        gallery(10., 2.3, -3., 13.8, s0, s1)
        # Glossy raking soffit between the galleries.
        g.m["glass"].quad((*P(s0, -1.4), y+9.0), (*P(s1, -1.4), y+9.0), (*P(s1, 2.2), y+9.56), (*P(s0, 2.2), y+9.56), "#59636a")
    s0, s1 = podium
    box(s0, s1, -deep+3.3, 4.8, 5.16, 5.58, "#d5d7d4", "stone", "#4a4f54")
    box(s0, s1, 4.7, 4.8, 5.3, 6.4, NAVY)
    strip(s0, s1, -3.2, 5.58, -3.2, 13.8, "#1b2027")
    g.plate("SAUDI ARABIA", P(s0+2, -3.1), P(s1-2, -3.1), y+9.2, y+11., NAVY, "#f4f4f0")
    for i, (w, h) in enumerate(((9., .35), (6., .7), (2.6, 1.05))):
        box(mid-w/2, mid+w/2, -1.6+i*.05, 1.-i*.05, 5.58+(i and .35*i), 5.58+h, "#e4e6e4")
    for s in (s0, s1):
        box(s-.2, s+.2, -3.2, 3.4, 5.58, 13.8, "#c9cbc8", "stone", False)
    # Roof slab, its terrace and the glass parapet.
    box(0, long, -deep, .9, 13.8, 14.45, "#dadbd7", "stone", "#d8d1c1")
    strip(0, long, .93, 13.9, .93, 14., WARM, "lamp")
    strip(0, long, .75, 14.45, .75, 15.5, PANE, "glass")
    g.m["glass"].quad((*P(long, .75), y+14.45), (*P(long, .75), y+15.5), (*P(0, .75), y+15.5), (*P(0, .75), y+14.45), PANE)
    strip(0, long, .8, 15.5, .8, 15.57, "#dfe1df", "metal")
    roof = 14.45
    m = 8
    for i in range(m):
        s = long*(i+.5)/m
        if abs(s-mid) < 19:
            continue
        # Pergola of grey battens over a lounge.
        for ds in (-6.2, 6.2):
            for d in (-7., -17.):
                box(s+ds-.1, s+ds+.1, d-.1, d+.1, roof, roof+3.2, "#59605f", "metal", False)
        for d in (-6.6, -12., -17.4):
            g.beam((*P(s-6.8, d), y+roof+3.3), (*P(s+6.8, d), y+roof+3.3), .2, "#6d7470")
        for j in range(17):
            ds = -6.6+j*.825
            g.beam((*P(s+ds, -6.4), y+roof+3.47), (*P(s+ds, -17.6), y+roof+3.47), .34, "#8d9188", deep=.08)
        box(s-3.4, s+3.4, -15.5, -13.6, roof, roof+1.1, "#4a3f35", "stone")
        # Raking stair blades beside the edge.
        g.m["stone"].quad((*P(s+7.6, -1.6), y+roof), (*P(s+7.6, -1.6), y+roof+.3), (*P(s+13.6, -1.6), y+roof+3.4), (*P(s+13.6, -1.6), y+roof), WHITE)
        g.m["stone"].quad((*P(s+13.6, -4.), y+roof), (*P(s+13.6, -4.), y+roof+3.4), (*P(s+7.6, -4.), y+roof+.3), (*P(s+7.6, -4.), y+roof), WHITE)
        g.m["stone"].quad((*P(s+7.6, -1.6), y+roof+.3), (*P(s+7.6, -4.), y+roof+.3), (*P(s+13.6, -4.), y+roof+3.4), (*P(s+13.6, -1.6), y+roof+3.4), "#e2dfd6")
        g.m["stone"].quad((*P(s+13.6, -1.6), y+roof), (*P(s+13.6, -1.6), y+roof+3.4), (*P(s+13.6, -4.), y+roof+3.4), (*P(s+13.6, -4.), y+roof), DARK)
        # Service rooms of the rear edge with louvred yards between them.
        box(s-9.6, s+1., -deep+.6, -deep+6.6, roof, roof+3.5, WHITE, "stone", "#dfdcd2")
        for j in range(6):
            box(s+2.2+j*1.3, s+2.8+j*1.3, -deep+.8, -deep+6., roof+2.4, roof+2.5, "#8f9490", "metal")
        g.beam((*P(s+12, -10), y+roof), (*P(s+12, -10), y+roof+6), .12, STEEL)
    # Ends and the elevation to the paddock.
    e0, e1, f0, f1 = P(0, -.75), P(0, -deep), P(long, -.75), P(long, -deep)
    side = 1 if (u[0]*n[1]-u[1]*n[0]) > 0 else -1
    wall = lambda p, r, *v, **w: g.front(p, r, *v, **w) if side > 0 else g.front(r, p, *v, **w)
    wall(e1, e0, y-.3, y+13.8, 3, 4.2, "#5c6368", DARK, "#c9cbc8", mat="painted")
    wall(f0, f1, y-.3, y+13.8, 3, 4.2, "#5c6368", DARK, "#c9cbc8", mat="painted")
    wall(f1, e1, y-.3, y+13.8, 3, 5.28, "#4a5055", DARK, "#bfc2bf", mat="painted")
    for i in range(0, 22):
        s = long*(i+.5)/22+(1.4 if i % 3 else -1.1)
        h = (5., 9.6)[i % 2]
        box(s-.9, s+.9, -deep-.32, -deep-.05, h, h+4.2, "#d6d7d3")
    team_row(g, a, u, n, y)
    canopy(g, u, n, y, P, mid, deep)


def team_row(g, a, u, n, y):
    """Two-storey houses of the teams across the paddock street."""
    q = np.asarray(g.survey.points(g.find("Team buildings of the paddock")[0]), float)
    d = [float((p-a)@n) for p in q]
    s = [float((p-a)@u) for p in q]
    front, back, lo, hi = np.mean((d[0], d[3])), np.mean((d[1], d[2])), min(s)+4, max(s)-4
    P = lambda s, d: a+u*s+n*d
    w = (hi-lo)/10
    for i in range(10):
        s0, s1 = lo+w*i+1, lo+w*(i+1)-1
        p = rect(P((s0+s1)/2, (front+back)/2), u, s1-s0, front-back)
        base = y-.4
        g.extrude(p, base, y+8.6, "#e0ddd4", "stone", "#d5cfc0")
        c = P((s0+s1)/2, 0)
        A, B = P(s0+.3, front+.06), P(s1-.3, front+.06)
        g.box(P((s0+s1)/2, front+.7), u, s1-s0, 1.5, y+4.1, y+4.45, "#f0eee8", "stone")
        for h0, h1 in ((0, 4.1), (4.45, 8.1)):
            g.m["glass"].quad((*A, y+h0), (*A, y+h1), (*B, y+h1), (*B, y+h0), DARK)
            for t in np.linspace(0, 1, 7):
                m = A+(B-A)*t+n*.05
                g.m["metal"].quad((*(m-u*.07), y+h0), (*(m-u*.07), y+h1), (*(m+u*.07), y+h1), (*(m+u*.07), y+h0), "#4a5257")
        A, B = P(s0, front+1.4), P(s1, front+1.4)
        for p0, p1 in ((A, B), (B, A)):
            g.m["glass"].quad((*p0, y+4.45), (*p0, y+5.5), (*p1, y+5.5), (*p1, y+4.45), PANE)
        g.box(P((s0+s1)/2, front-7), u, 9, 7, y+11.3, y+11.45, "#5b615c", "metal")
        for ds in (-4.2, 4.2):
            for dd in (-3.8, -10.2):
                g.beam((*P((s0+s1)/2+ds, front+dd), y+8.6), (*P((s0+s1)/2+ds, front+dd), y+11.3), .14, "#4a5257")
        g.box(P(s0+3, back+2.4), u, 4, 3, y+8.6, y+10.4, "#c9ccca", "metal")


def canopy(g, u, n, y, P, mid, deep):
    """Gilt lattice with oval palm gardens on four funnels of tubes."""
    gilt, h = "#a08a5c", y+19.2
    s0, s1, d0, d1 = mid-11.5, mid+11.5, -57., 1.5
    for a, b in (((s0, d0), (s0, d1)), ((s1, d0), (s1, d1)), ((s0, d0), (s1, d0)), ((s0, d1), (s1, d1))):
        g.beam((*P(*a), h), (*P(*b), h), .22, gilt, deep=.6)
    area = shp.box(s0, d0, s1, d1)
    for angle in (0, 60, 120):
        w = np.array([math.cos(math.radians(angle)), math.sin(math.radians(angle))])
        v = np.array([-w[1], w[0]])
        for o in np.arange(-60, 60, 2.1):
            c = np.array([mid, (d0+d1)/2])+v*o
            cut = shp.LineString([c-w*90, c+w*90]).intersection(area)
            if cut.length > 1:
                p, q = np.asarray(cut.coords)
                g.beam((*P(*p), h+angle/2000), (*P(*q), h+angle/2000), .15, gilt, deep=.3)
    for i in range(3):
        for j in (-1, 1):
            c = P(mid+j*5.4, d0+10+i*19.5)
            el = shp.affinity.rotate(shp.affinity.scale(shp.Point(0, 0).buffer(1, quad_segs=5), 7.4, 3.2), math.degrees(math.atan2(n[1], n[0])))
            el = ccw(shp.affinity.translate(el, *c))
            g.extrude(el, h+.2, h+.3, GREEN, "stone", "#4d7a3c", True)
    for s, d in ((mid-6.5, -deep-4), (mid+6.5, -deep-4), (mid-6.5, d0+6), (mid+6.5, d0+6)):
        p = P(s, d)
        low = g.ground(p)-.2
        for i in range(10):
            t = 2*math.pi*i/10
            e = np.array([math.cos(t), math.sin(t)])
            line = [(p+e*.75, low), (p+e*.62, y+12), (p+e*1.7, y+16.6), (p+e*4.2, h-.1)]
            for (q0, h0), (q1, h1) in zip(line[:-1], line[1:]):
                g.beam((*q0, h0), (*q1, h1), .16, gilt)


def stand_roof(g):
    """White membrane on trusses with the name of the country across it."""
    q = np.asarray(g.survey.points(g.find("Main grandstand")[0]), float)
    a, b = q[7], q[0]                               # rear line, south to north
    u, long = unit(b-a), math.dist(a, b)
    n = np.array([u[1], -u[0]])
    if (q[4]-a)@n < 0:
        n = -n
    y = float(np.median([g.ground(a+(b-a)*t) for t in np.linspace(0, 1, 9)]))
    P = lambda s, d: a+u*s+n*d
    r0, r1, wide = y+18.1, y+18.9, 17.6
    F = lambda d: r0+(r1-r0)*(d+1.5)/(wide+1.5)
    k = round(long/6)
    tone = "#d3d5d1"
    for i in range(k):
        s0, s1 = long*i/k, long*(i+1)/k
        f = ((*P(s0, -1.5), r0), (*P(s0, wide), r1), (*P(s1, wide), r1), (*P(s1, -1.5), r0))
        turn = (u[0]*n[1]-u[1]*n[0]) > 0
        for t, h in ((f if turn else f[::-1], 0), (f[::-1] if turn else f, -.12)):
            g.m["painted"].quad(*[(p[0], p[1], p[2]+h) for p in t], tone if h == 0 else "#b9bdbd")
    g.beam((*P(0, wide), r1-.1), (*P(long, wide), r1-.1), .3, "#f0f1ee", "painted", .5)
    g.beam((*P(0, -1.5), r0-.1), (*P(long, -1.5), r0-.1), .3, "#f0f1ee", "painted", .5)
    for i in range(k+1):
        s = long*i/k
        g.beam((*P(s, -1.5), F(-1.5)+.05), (*P(s, wide), F(wide)+.05), .14, "#f0f1ee", "painted")
        foot = P(s, -.9)
        low = g.ground(foot)-.2
        g.beam((*foot, low), (*foot, r0-.1), .24, "#c5c9ca")
        g.beam((*foot, y+13.4), (*P(s, wide*.55), F(wide*.55)-.2), .16, "#c5c9ca")
        g.beam((*foot, r0-1.3), (*P(s, wide), F(wide)-.2), .13, "#c5c9ca")
        if i < k and i % 2:
            g.beam((*foot, low+1), (*P(s+long/k, -.9), r0-2), .1, "#c5c9ca")
    t0, t1, d0, d1 = 10, long-10, 3.4, 13.4         # S at the north end, tops to the east
    g.text("S  A  U  D  I     A  R  A  B  I  A", (*P(t0, d1), F(d1)+.2), (*P(t0, d0), F(d0)+.2), (*P(t1, d0), F(d0)+.2), (*P(t1, d1), F(d1)+.2),
           tone, "#33383d", (t1-t0)/(d1-d0))
    cloth = ccw([P(0, -.45), P(long, -.45), P(long, -.55), P(0, -.55)])
    for i in range(k):
        s0, s1 = long*i/k+.2, long*(i+1)/k-.2
        A, B = P(s0, -1.05), P(s1, -1.05)
        low = max(g.ground(A), g.ground(B))
        turn = np.array([(B-A)[1], -(B-A)[0]])@n < 0
        for p0, p1 in ((A, B) if turn else (B, A),):
            g.m["painted"].face(p0, p1, low+.15, y+11.5, "#3a2168")


def cloths(g):
    """Printed sides of the uncovered stands."""
    for name, high, tint in (("Turn 8 grandstand", 12.2, PURPLE), ("Turn 9 grandstand", 12.2, PURPLE), ("Grandstand before turn 1", 13.2, PURPLE),
                             ("Turn 4 grandstand", 11, "#7d858a"), ("Turn 5 grandstand", 10, "#7d858a")):
        item = g.find(name)[0]
        poly = g.plan(item)
        look = g.survey.facing(item)
        c, u, v, long, deep = g.axes(poly)
        if v@look < 0:
            v = -v
        if abs(v@look) < abs(u@look):
            u, v, long, deep = v, u, deep, long
        for end in (-1, 1):
            f, r = c+u*end*(long/2+.25)+v*deep/2, c+u*end*(long/2+.25)-v*(deep/2+.3)
            y0, y1 = g.ground(f), g.ground(r)
            face = ((*f, y0+.1), (*f, y0+2.6), (*r, y1+high), (*r, y1+.1))
            g.m["painted"].quad(*face, tint)
            g.m["painted"].quad(*face[::-1], tint)


# -- the terraces over turns 2 and 22 -----------------------------------------
def complex_(g):
    y = g.base(ccw([(-119, 212), (-20, 212), (-20, 234), (-119, 234)]))
    west = np.array([(-100.5, 228), (-109.2, 246), (-122.8, 306.5), (-128, 335), (-134.6, 371)])
    east = np.array([(-17, 230), (-14.6, 247), (6.4, 307.5)])
    def wing(path, deep, trim, grow=0.):
        line = shp.LineString(path)
        if trim > 0:
            line = substring(line, 0, line.length-trim)
        q = np.asarray(line.coords)
        t = np.gradient(q, axis=0)
        t /= np.linalg.norm(t, axis=1)[:, None]
        away = np.column_stack((-t[:, 1], t[:, 0]))
        if away[-1]@np.array(deep[1]) < 0:
            away = -away
        return ccw(np.vstack((q-away*grow, (q+away*deep[0])[::-1]))).buffer(0)
    W = lambda trim, grow=0.: wing(west, (21, (-1, 0)), trim, grow)
    E = lambda trim, grow=0.: wing(east, (17, (1, 0)), trim, grow)
    span = shp.box(-120, 212, 4, 234)
    t3 = ccw(g.plan(g.find("Terraces of turn 3")[0]))
    over = lambda *parts: soft(shp.union_all(parts).buffer(.4).buffer(-.4), 2.2)
    S = [over(span, W(0), E(0), t3), over(span, W(10), E(9), t3.buffer(-2.5)), over(span, W(21), E(18), t3.buffer(-5))]
    top = [y+8.2, y+12.6, y+17.]
    # Plinths: smooth sand walls with lines of light. Nothing inside the course.
    out = g.room.buffer(.5)
    for p, grow in ((W(0), 0), (E(0), 0), (t3, 0)):
        for body in polygons(soft(p.buffer(-.5), 2.2).difference(out).difference(shp.box(-101, 205, -20, 240))):
            if body.area < 60:
                continue
            low = min(g.ground(v) for v in np.asarray(body.exterior.coords)[::4])-.4
            g.extrude(body, low, top[0]-.7, SAND, "stone")
            for h in (2.4, 4., 5.6):
                g.ring(body, y+h, y+h+.11, WARM, "lamp", .04)
                g.ring(body, y+h-.35, y+h-.27, "#a8926f", "stone", .035)
    # Low tails that step down at the south ends.
    for path, deep, tail in ((west, (18, (-1, 0)), 9), (east, (14, (1, 0)), 7)):
        d = unit(path[-1]-path[-2])
        p = wing(np.array([path[-1]-d*6, path[-1]+d*tail]), deep, 0)
        for body in polygons(soft(p, 2.6).difference(out)):
            if body.area > 40:
                low = min(g.ground(v) for v in np.asarray(body.exterior.coords)[::3])-.4
                g.extrude(body, low, y+3.6, SAND, "stone")
                g.slab(body.buffer(.3), y+3.6, y+4.2, SLAB, DECK, WARM)
                g.balustrade(body.buffer(.3), y+4.2)
    for i in range(3):
        g.slab(S[i], top[i]-.7, top[i], SLAB, DECK, WARM)
        g.balustrade(S[i], top[i])
        if i < 2:
            for body in polygons(S[i+1].buffer(-3.1)):
                g.glazing(body, top[i], top[i+1]-.7, bay=3.2)
            g.columns(S[i+1], top[i], top[i+1]-.7, 5., .16, "#e6e3da", 6)
    # Solid sand parapets of the crossing, with the name of the place.
    for z, d in ((211.86, -1), (234.14, 1)):
        g.box((-60, z), (1, 0), 82, .16, top[0]-.75, top[0]+1.1, SAND, "stone")
        a, b = ((-44, z+d*.14), (-76, z+d*.14)) if d < 0 else ((-76, z+d*.14), (-44, z+d*.14))
        a, b = (b, a) if d > 0 else (a, b)
        p, q = (np.array(a), np.array(b))
        t = unit(q-p)
        if np.array([t[1], -t[0]])@np.array([0, d]) < 0:
            p, q = q, p
        g.plate("JEDDAH CORNICHE CIRCUIT", p, q, top[0]-.6, top[0]+.95, NAVY, "#f3f1ea")
    # Lamps recessed in the soffit.
    for x in np.arange(-98, -22, 5.):
        for z in (216.5, 223, 229.5):
            g.m["lamp"].quad((x, z, y+7.46), (x+1.6, z, y+7.46), (x+1.6, z+.22, y+7.46), (x, z+.22, y+7.46), COOL)
    last = None
    for x in np.arange(-117, 3, 1.):
        if (last is None or x-last > 7.5) and all(g.clear((x, z), .95) for z in (214.5, 231.5)):
            for z in (214.5, 223, 231.5):
                if g.clear((x, z), .95):
                    g.post((x, z), .6, g.ground((x, z))-.4, y+7.5, "#d8d3c6", "stone", 14)
            last = x
    # Roof rooms, awnings and planting.
    for c, u, w, d in (((-66, 223), (1, 0), 20, 10), ((-122, 266), (-.2, .98), 24, 9), ((-3, 262), (.33, .944), 20, 8), ((34, 186), unit((62-7, 180-209)), 26, 10)):
        p = rect(c, u, w, d)
        g.glazing(p, top[2], top[2]+3.3, bay=2.5)
        g.slab(p.buffer(1.4, join_style="mitre"), top[2]+3.3, top[2]+3.8, SLAB, "#d8d4c8", WARM)
    for i, x in enumerate(np.arange(-112, 0, 8.)):
        for z in (213.4, 232.6):
            g.box((x, z), (1, 0), 3.4, .8, top[2], top[2]+.55, "#8f8a80", "stone")
            g.box((x, z), (1, 0), 3.2, .7, top[2]+.55, top[2]+1.15, ("#55743c", "#66833f")[i % 2], "stone")
    # Slab hotel behind the terraces.
    p = ccw([(84, 217), (127, 200), (134, 218), (91, 236)])
    low = g.ground((108, 218))-.3
    q = np.asarray(p.exterior.coords)
    for a, b in zip(q[:-1], q[1:]):
        g.front(a, b, low, low+42, 12, 4.4, "#e6e0d3", "#33424d", "#efeae0", deep=.4)
    g.m["stone"].roof(p, low+42, "#cfcabd")
    g.box((108, 218), unit((43, -17)), 16, 9, low+42, low+46, "#ded8ca", "stone")


def bridge_south(g):
    poly = ccw(g.plan(g.find("South bridge building")[0]).simplify(.8))
    y = g.base(poly)
    s1, g1, s2 = y+8.5, y+12.1, y+13.2
    g.slab(poly, y+7.5, s1, GREY, GREY, "#dfe6ea", under="#8d8e8b")
    g.glazing(poly.buffer(-1.7, join_style="mitre"), s1, g1, bay=2.6, mid=y+9.6)
    top = poly.buffer(.7, join_style="mitre")
    g.slab(top, g1, s2, GREY, "#bfb8a8", "#dfe6ea", under="#8d8e8b")
    g.balustrade(top, s2)
    q = np.asarray(top.exterior.coords)[:, :2]              # joints of the fascia panels
    for r, low, high in ((top, g1, s2), (poly, y+7.5, s1)):
        for a, t in run(ccw(r).exterior, 3.):
            n = np.array([t[1], -t[0]])*.035
            g.m["metal"].face(a+n-t*.03, a+n+t*.03, low+.25, high, "#8d8f8d")
    c0, c1 = np.array((-74.3, 449.)), np.array((30.4, 440.6))
    u = unit(c1-c0)
    v = np.array([-u[1], u[0]])
    at = lambda s, d=0.: c0+u*s+v*d
    for s, w, d in ((66, 17, 10), (24, 13, 9)):
        p = rect(at(s, .5), u, w, d)
        g.glazing(p, s2, s2+3.2, bay=2.6)
        g.slab(p.buffer(1.5, join_style="mitre"), s2+3.2, s2+4., GREY, "#c4c2ba", under="#8d8e8b")
    for s in np.arange(6, 103, 6.5):
        for d in (-8.6, 8.6):
            p = at(s, d)
            if poly.contains(shp.Point(p).buffer(1.2)):
                g.box(p, u, 3.6, .8, s2, s2+.5, "#8a8780", "stone")
                g.box(p, u, 3.3, .7, s2+.5, s2+1.2, "#4f6e38", "stone")
    # Drum of fair-faced concrete.
    c = np.array((-9.5, 446.5))
    r = next((r for r in (5.6, 5, 4.4, 3.8, 3.) if g.clear(c, r+.6)), None)
    if r:
        g.post(c, r, g.ground(c)-.5, y+7.5, "#b3aa9b", "stone", 28)
        for h in (2.6, 5.1):
            g.ring(shp.Point(c).buffer(r, quad_segs=7), y+h, y+h+.05, "#958c7e", "stone", .035)
    # Stair and lift house: glass storeys between slabs shifted to and fro.
    h = g.ground(at(9))-.3
    levels = (h, y+3.4, y+7.5, y+12.1, y+17.2)
    for i, (lo, hi) in enumerate(zip(levels[:-1], levels[1:])):
        o = (-.9, 1.1, -.5, .6)[i]
        p = rect(at(7.5+o, .3*o), u, 13, 15)
        if not g.room.intersects(p):
            g.glazing(p, lo+(1. if i else 0), hi, bay=2.6)
            g.slab(rect(at(7.5+o*1.8, -.4*o), u, 16.4, 18.6).difference(g.keep.buffer(.4)), hi+(.03 if i in (1, 2) else 0), hi+1.02, GREY, "#c4c2ba", "#dfe6ea", under="#8d8e8b")
    # Raking pairs under the span.
    for s in (30, 42, 78, 90, 99):
        for d in (-7, 7):
            p = at(s, d)
            if g.clear(p, .8):
                g.beam((*p, g.ground(p)-.3), (*(p+u*2.2), y+7.6), .5, "#8f8d86", "stone")
                g.beam((*p, g.ground(p)-.3), (*(p-u*2.2), y+7.6), .5, "#8f8d86", "stone")


# -- mosques ------------------------------------------------------------------
def arch(c, w, low, spring, top, n=6):
    """Pointed arch in the plane of a wall."""
    left = [(c-w/2*math.cos(math.pi/2*i/n), spring+(top-spring)*math.sin(math.pi/2*i/n)**.92) for i in range(n+1)]
    return [(c-w/2, low)]+left+[(2*c-x, h) for x, h in left[-2::-1]]+[(c+w/2, low)]


def finial(g, c, y, high):
    gold = "#c08f34"
    g.lathe(c, [(.12, y), (.12, y+high*.3), (.34, y+high*.4), (.12, y+high*.52), (.24, y+high*.6), (.07, y+high*.7), (0, y+high)], gold, 8, "metal")


def mosque(g):
    """White mosque of turn 23: hall, dome, east apse and minaret."""
    u, v = np.array((.972, .236)), np.array((-.236, .972))
    o = np.array((-113.8, 430.2))
    y = g.ground(o)-.1
    at = lambda s, d: o+u*s+v*d
    q = np.asarray(rect(o, u, 14.5, 17).exterior.coords)
    for i, (a, b) in enumerate(zip(q[:-1], q[1:])):
        size = math.dist(a, b)
        holes = [arch(size*t, .8, y+3.4, y+4.8, y+5.5, 3) for t in (.2, .4, .6, .8)]
        if i == 1:
            holes[1] = arch(size*.4, 1.5, y+.02, y+2.4, y+3.1, 4)
        g.cut(a, b, y-.5, y+8.4, holes, WHITE, .35)
    # Rolled parapet between pyramid pinnacles.
    g.m["stone"].roof(ccw(shp.Polygon(q)), y+8.4, "#e9e6de")
    for a, b in zip(q[:-1], q[1:]):
        t = unit(b-a)
        n = np.array([t[1], -t[0]])
        prof = [(n*(-.75+.85*math.cos(k)), 8.4+1.05*math.sin(k)) for k in np.linspace(0, math.pi, 7)]
        for (e, h0), (f, h1) in zip(prof[:-1], prof[1:]):
            g.m["stone"].quad((*(a+e), y+h0), (*(a+f), y+h1), (*(b+f), y+h1), (*(b+e), y+h0), WHITE)
    for a in q[:-1]:
        c = a+(o-a)/np.hypot(*(o-a))*.9
        g.box(c, u, 1.5, 1.5, y+8.3, y+9.5, WHITE, "stone")
        g.lathe(c, [(1.05, y+9.5), (0, y+11.2)], WHITE, 4)
    c = at(-.6, 1.6)
    g.post(c, 5.3, y+8.4, y+9.7, WHITE, "stone", 24)
    g.dome(c, 5.1, y+9.7, 5.9, "#f5f3ee", .12, 24, 8)
    finial(g, c, y+15.5, 2.9)
    # East apse with the great green window.
    w = rect(at(10.2, -4.8), u, 6.4, 9.4)
    r = np.asarray(w.exterior.coords)
    for a, b in zip(r[:-1], r[1:]):
        out = unit((a+b)/2-at(10.2, -4.8))
        size = math.dist(a, b)
        great = abs(out@v) > .8 or out@u > .8
        g.cut(a, b, y-.5, y+6.6, [arch(size/2, min(4.4, size-1.6), y+.6, y+3.1, y+5.4)] if great else [], WHITE, .4, "#2f7f6c")
        if great:
            mid, t = (a+b)/2+out*-.3, unit(b-a)
            for s in (-1.1, 0, 1.1):
                g.beam((*(mid+t*s), y+.6), (*(mid+t*s), y+5.1-abs(s)*.4), .1, WHITE, "painted")
            g.beam((*(mid-t*2), y+3), (*(mid+t*2), y+3), .12, WHITE, "painted")
    g.m["stone"].roof(w, y+6.6, WHITE)
    g.post(at(10.2, -4.8), 3.2, y+6.6, y+7.1, WHITE, "stone", 18)
    g.dome(at(10.2, -4.8), 3.1, y+7.1, 3.4, "#f5f3ee", .08, 18, 6)
    # Minaret: flared foot, square shaft, corbelled gallery, lantern, cap.
    c = at(-4.4, -10.6)
    square = lambda r, h: [((c+(u*a+v*b)*r), y+h) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    prof = [(3.7, -.5), (3.1, 5), (2.65, 10), (2.45, 16.6), (2.6, 17.4), (3.15, 18.4), (3.15, 19.9)]
    for (r0, h0), (r1, h1) in zip(prof[:-1], prof[1:]):
        lo, hi = square(r0, h0), square(r1, h1)
        for i in range(4):
            j = (i+1) % 4
            g.m["stone"].quad((*lo[i][0], lo[i][1]), (*hi[i][0], hi[i][1]), (*hi[j][0], hi[j][1]), (*lo[j][0], lo[j][1]), WHITE)
    g.m["stone"].roof(ccw([p for p, _ in square(3.15, 0)]), y+19.9, "#e2dfd7")
    k = np.arange(8)*math.pi/4+math.pi/8
    lantern = ccw([c+(u*math.cos(t)+v*math.sin(t))*1.95 for t in k])
    p = np.asarray(lantern.exterior.coords)
    for a, b in zip(p[:-1], p[1:]):
        g.cut(a, b, y+19.9, y+24, [arch(math.dist(a, b)/2, .85, y+20.9, y+22.5, y+23.1, 3)], WHITE, .3, "#5a6268")
    g.lathe(c, [(2.2, y+24), (2.2, y+24.4), (1.85, y+24.5), (1.75, y+25.5), (1.3, y+27), (.55, y+28.3), (0, y+28.9)], "#f5f3ee", 16)
    finial(g, c, y+28.6, 3)
    # Pavilion with three dark arches beside it.
    c = np.array((-114.5, 456.5))
    t = unit((23, 8.5))
    r = np.asarray(rect(c, t, 21, 9).exterior.coords)
    y0 = g.ground(c)-.1
    if not g.room.intersects(shp.Polygon(r)):
        for a, b in zip(r[:-1], r[1:]):
            size = math.dist(a, b)
            holes = [arch(size*(i+.5)/3, 5, y0+.02, y0+2.7, y0+5.4) for i in range(3)] if size > 15 else []
            g.cut(a, b, y0-.4, y0+6.7, holes, WHITE, 1.2, "#23282b")
        g.m["stone"].roof(ccw(shp.Polygon(r)), y0+6.7, "#e4e1d8")


def floating_mosque(g):
    """Mosque on piles in the sea beside turn 13 (Al Rahmah)."""
    c = np.array((-299., -1216.))
    y = max(-.9, g.ground(c)+.2)+.9
    for i in range(16):
        t = 2*math.pi*i/16
        for r in (13, 24.5):
            p = c+np.array((math.cos(t), math.sin(t)))*r
            g.post(p, .5, -4., y, "#c9c5bb", "stone", 6)
    ring = lambda r, n=8, o=math.pi/8: ccw([c+np.array((math.cos(o+2*math.pi*i/n), math.sin(o+2*math.pi*i/n)))*r for i in range(n)])
    g.slab(ring(27), y-.6, y, "#dcd8cd", "#d9d4c6")
    hall = np.asarray(ring(23.5).exterior.coords)
    for a, b in zip(hall[:-1], hall[1:]):
        size = math.dist(a, b)
        g.cut(a, b, y, y+6.2, [arch(size*(i+.5)/4, 3.2, y+.05, y+2.9, y+4.9, 4) for i in range(4)], WHITE, 1.4, "#46565e")
        for i in range(4):
            p = a+(b-a)*(i+.5)/4
            p = p+(c-p)/np.hypot(*(c-p))*2.4
            g.dome(p, 1.75, y+6.2, 1.7, "#f3f1eb", .05, 10, 3)
    g.m["stone"].roof(ring(23.5), y+6.2, "#e4e1d8")
    g.extrude(ring(14), y+6.2, y+8.6, WHITE, "stone", "#e4e1d8")
    g.post(c, 11, y+8.6, y+10.4, WHITE, "stone", 32)
    g.ring(shp.Point(c).buffer(11, quad_segs=8), y+9., y+10., "#5b7681", "glass", .04)
    g.dome(c, 10.9, y+10.4, 8.2, "#ebe9e2", .05, 32, 8)
    finial(g, c, y+18.5, 3)
    m = c+np.array((14., -25.))                     # minaret on the landward corner
    prof = [(3.1, -3), (3.1, 12), (2.5, 13), (2.4, 23), (3.5, 24.6), (3.5, 26), (2.1, 26.1), (2.1, 33), (3., 34.4), (3., 35.6), (1.7, 35.7), (1.7, 38.6), (2., 39), (1.5, 41), (0, 43)]
    g.lathe(m, [(r, y+h) for r, h in prof], WHITE, 8)
    for t in np.arange(8)*math.pi/4:
        d = np.array((math.cos(t), math.sin(t)))
        g.box(m+d*2.02, np.array((-d[1], d[0])), .7, .3, y+27.4, y+31.6, "#5f6b70", "stone", False)
    finial(g, m, y+42.6, 3)
    g.beam((*(c+np.array((20, 10))), y-.3), (-262., -1200., y-.3), 5, "#d5d0c3", "stone", .5)


# -- wheel, pole and sculpture ------------------------------------------------
def wheel(g):
    item = g.find("Ferris wheel")[0]
    c = np.asarray(g.plan(item).centroid.coords)[0]
    u = unit((.88, -.48))                           # plane of the wheel, parallel to the turn 8 stand
    u = unit((-.866, -.5)) if False else u
    v = np.array([-u[1], u[0]])
    y = g.ground(c)
    hub, r, n = y+26.5, 21.4, 36
    p = lambda i, rad, d: (*(c+u*rad*math.sin(2*math.pi*i/n)+v*d), hub-rad*math.cos(2*math.pi*i/n))
    white = "#f4f4f1"
    for i in range(n):
        for d in (-1.05, 1.05):
            g.beam(p(i, r, d), p(i+1, r, d), .2, white)
            g.beam(p(i, r-1.25, d), p(i+1, r-1.25, d), .13, white)
            g.beam(p(i+(i % 2), r, d), p(i+1-(i % 2), r-1.25, d), .09, white)
            if i % 2 == 0:
                g.beam(p(i, 1.1, d*1.5), p(i, r-1.2, d), .13, white)
                g.beam(p(i, r*.55, d*1.25), p(i+2, r*.55, d*1.25), .06, white)
        if i % 2 == 0:
            for a, b in ((.18, .4), (.4, .62), (.62, .84)):
                g.beam(p(i, r*a, 1.5), p(i, r*b, -1.3), .06, white)
        g.beam(p(i, r, -1.05), p(i, r, 1.05), .12, white)
        # Cabin hung outside the rim, always level.
        x, z, h = p(i, r+1.55, 0)
        q = np.array((x, z))
        g.beam(p(i, r, 0), (x, z, h+.3), .14, white)
        g.box(q, u, 1.7, 1.75, h-1.35, h-.95, white)
        g.box(q, u, 1.75, 1.8, h-.95, h+.35, "#1a1c20", "glass", False)
        g.box(q, u, 1.6, 1.65, h+.35, h+.62, "#24272b")
    for d in (-1, 1):                               # hub drum and its white face
        ring = [p(i*2, 1.5, d*2.5) for i in range(18)]
        ring2 = [p(i*2, 1.5, 0) for i in range(18)]
        for i in range(18):
            j = (i+1) % 18
            f = (ring[i], ring[j], ring2[j], ring2[i])
            g.m["painted"].quad(*(f if d < 0 else f[::-1]), white)
        tri = [t for i in range(1, 17) for t in ((0, i, i+1) if d > 0 else (0, i+1, i))]
        g.m["painted"].add(ring, tri, white)
        g.m["painted"].add(ring, [t for i in range(1, 17) for t in ((0, i+1, i) if d > 0 else (0, i, i+1))], white)
        for s, w in ((-8.6, 5.6), (-3.6, 7.2), (3.6, 7.2), (8.6, 5.6)):
            foot = c+u*s+v*d*w
            g.beam((*foot, g.ground(foot)-.2), (*(c+v*d*2.6), hub-.2), .62, white, "painted")
            g.box(foot, u, 2.2, 2.2, g.ground(foot)-.3, g.ground(foot)+.6, "#9b9e9c", "stone")
    g.box(c, u, 21, 16, y-.2, y+1.1, "#e9e9e5", "painted", "#8f9496")
    g.box(c-u*13, v, 7, 3, y-.2, y+3, "#b3293c")
    # Maroon backdrop of the plaza.
    a, b = c+np.array((22, 12)), c+np.array((44, 30))
    g.box((a+b)/2, unit(b-a), math.dist(a, b), .5, y-.3, y+6, "#6d2338")


def flag(g):
    c = np.asarray(g.plan(g.find("Giant flagpole")[0]).centroid.coords)[0]
    y = g.ground(c)
    for r, h, t in ((13, .25, "#efeee9"), (6, .6, "#e3e1da"), (2.2, 1.6, "#d3d0c7")):
        g.post(c, r, y-.3, y+h, t, "stone", 36 if r > 3 else 16)
    g.post(c, .85, y+1.6, y+60, "#eff0ed", "painted", 14, .32)
    g.post(c, .55, y+60, y+60.7, "#c79a3c", "metal", 10)
    d, s = unit((.9, .45)), unit((-.45, .9))
    wave = lambda t: math.sin(t*7.2)*1.25*t**.6
    at = lambda i, k: (*(c+d*(.5+18.5*i/14)+s*wave(i/14)), y+59.3-1.6*(i/14)**1.5-12.6*(1-k))
    for i in range(14):
        for side in (0, 1):
            f = (at(i, 0), at(i, 1), at(i+1, 1), at(i+1, 0))
            g.m["painted"].quad(*(f if side else f[::-1]), "#0a6c3a")


def crown(g):
    """Crossed ribs, spire and crescent on a plinth of stone drums."""
    c = np.asarray(g.plan(g.find("Sculpture of the turn 27")[0]).centroid.coords)[0]
    y, bronze = g.ground(c), "#7d5a34"
    g.post(c, 8.6, y-.2, y+.18, "#a7a399", "stone", 32)
    for r, h, n in ((7.2, .85, 34), (6.1, 1.6, 28), (5., 2.5, 22)):
        for i in range(n):
            t = 2*math.pi*i/n
            g.post(c+np.array((math.cos(t), math.sin(t)))*r, .6, y+.1, y+h, ("#a3a19b", "#969490", "#adaaa3")[i % 3], "stone", 7)
    g.post(c, 4.5, y, y+2.5, "#9b9992", "stone", 20)
    for k in range(8):
        t = 2*math.pi*k/8
        d = np.array((math.cos(t), math.sin(t)))
        pts = [(c+d*(3.9*math.cos(a)**.8), y+2.5+9.2*math.sin(a)) for a in np.linspace(0, math.pi/2-.05, 9)]
        for (p, h0), (q, h1) in zip(pts[:-1], pts[1:]):
            g.beam((*p, h0), (*q, h1), .44, bronze, "metal", .62)
    g.lathe(c, [(.7, y+10.6), (.7, y+11.6), (.42, y+12.2), (.38, y+14.6), (.9, y+15.2), (.38, y+15.9), (.28, y+18.4), (.62, y+18.9), (.2, y+19.4), (.12, y+21.4)], bronze, 10, "metal")
    for i in range(12):                             # open crescent
        a, b = (-math.pi*.33+i*math.pi*1.66/12+math.pi*.0 for i in (i, i+1))
        f = lambda t: (c[0]+1.35*math.sin(t-math.pi*.5), c[1], y+22.7+1.35*math.cos(t-math.pi*.5)*-1)
        g.beam(f(a), f(b), .16+.2*math.sin(math.pi*(i+.5)/12), bronze)


# -- bridges ------------------------------------------------------------------
def pairs(points, k):
    return [(points[i], points[2*k-1-i]) for i in range(k)]


def weave(g):
    """Service road overpass behind a basket weave of white boards."""
    q = np.asarray(g.survey.points(g.find("Service road overpass")[0]), float)
    line = pairs(q, 8)
    dist = [0.]
    for (a, b), (c, d) in zip(line[:-1], line[1:]):
        dist.append(dist[-1]+math.dist((a+b)/2, (c+d)/2))
    total = dist[-1]
    y = max(g.road(shp.Polygon([(222, 1051), (244, 1049), (244, 1064), (222, 1064)])) or 0, .3)
    n = round(total/2.)
    s = np.linspace(0, total, n+1)
    L = np.column_stack([np.interp(s, dist, [p[0][k] for p in line]) for k in (0, 1)])
    R = np.column_stack([np.interp(s, dist, [p[1][k] for p in line]) for k in (0, 1)])
    land = np.array([g.ground((a+b)/2) for a, b in zip(L, R)])
    fall = dist[5]
    ease = lambda t: np.clip(t, 0, 1)**2*(3-2*np.clip(t, 0, 1))
    h = y+7.9-6.2*ease((s-fall)/(total-fall))
    h = np.minimum(h, y+7.9-5.*ease((42-s)/42))
    h = np.maximum(h, land+.35)
    over = [g.keep.intersects(shp.LineString([a, b]).buffer(1.)) for a, b in zip(L, R)]
    for i in range(n):
        a, b, c, d = L[i], L[i+1], R[i], R[i+1]
        g.m["stone"].quad((*a, h[i]), (*b, h[i+1]), (*d, h[i+1]), (*c, h[i]), "#5b5d5e")
        g.m["stone"].quad((*c, h[i]), (*d, h[i+1]), (*b, h[i+1]), (*a, h[i]), "#5b5d5e")
        g.m["metal"].quad((*c, h[i]-1.2), (*d, h[i+1]-1.2), (*b, h[i+1]-1.2), (*a, h[i]-1.2), "#3f4649")
        if h[i]-land[i] > 3 and i % 2 == 0:
            g.beam((*a, h[i]-1.32), (*c, h[i]-1.32), .22, "#2f3538", deep=.3)
        for p, q_, sgn in ((a, b, 1), (c, d, -1)):
            t = unit(q_-p)
            w = np.array([t[1], -t[0]])
            if w@(p-(L[i]+R[i])/2) < 0:
                w = -w
            clear = over[i] or over[i+1]
            low = lambda j: h[j]-1.45 if clear or h[j]-land[j] > 4.4 else land[j]-.2
            def wall(e, f, h0, h1, k0, k1, tint, out):
                e, f = e+w*out, f+w*out
                quad = ((*e, h0), (*e, k0), (*f, k1), (*f, h1))
                flip = np.array([(f-e)[1], -(f-e)[0]])@w < 0
                g.m["painted"].quad(*(quad[::-1] if flip else quad), tint)
                return quad, flip
            wall(p, q_, low(i), low(i+1), h[i]+2.5, h[i+1]+2.5, "#8c8f8d", 0)
            quad, flip = wall(p, q_, h[i]-.2, h[i+1]-.2, h[i]+2.5, h[i+1]+2.5, "#c9c9c4", -.12)
            g.m["painted"].quad(*(quad if flip else quad[::-1]), "#c9c9c4")
            rows = 7
            for r in range(rows):
                e0, e1 = h[i]+2.5-(r+1)*.565, h[i+1]+2.5-(r+1)*.565
                if min(e0-low(i), e1-low(i+1)) < -.05:
                    continue
                for j in range(2):                  # staggered boards
                    f0 = (j+(.5 if r % 2 else 0))/2+.03
                    f1 = f0+.38
                    A, B = p+(q_-p)*f0, p+(q_-p)*f1
                    m0, m1 = e0+(e1-e0)*f0, e0+(e1-e0)*f1
                    wall(A, B, m0+.03, m1+.03, m0+.52, m1+.52, "#f1f0ea", .09)
            wall(p, q_, h[i]+2.46, h[i+1]+2.46, h[i]+2.62, h[i+1]+2.62, "#f1f0ea", .1)
    step = 0
    for i in range(2, n-2):                         # raking steel clusters
        m = (L[i]+R[i])/2
        if h[i]-land[i] > 3.2 and i-step >= 7 and g.clear(m, 1.6):
            t = unit(R[i]-L[i])
            for e in (-1, 1):
                for f in (-.7, .7):
                    g.beam((*(m+t*e*.7+unit(L[i+1]-L[i])*f*.4), land[i]-.3), (*(m+t*e*2.8+unit(L[i+1]-L[i])*f), h[i]-1.3), .32, "#4d5558")
            step = i


def boards(g, poly, low, high, tint):
    """Closed printed sides on the long edges of a deck."""
    q = np.asarray(ccw(poly).exterior.coords)[:, :2]
    for a, b in zip(q[:-1], q[1:]):
        if math.dist(a, b) > 12:
            g.m["painted"].face(a, b, low, high, tint)
            g.m["painted"].face(b, a, low, high, tint)


def stairs(g, a, b, h0, h1, wide, tint="#8f9698"):
    a, b = np.asarray(a, float), np.asarray(b, float)
    g.beam((*a, h0), (*b, h1), wide, tint, deep=.2)
    t = unit(b-a)
    v = np.array([-t[1], t[0]])
    for o in (-wide/2, wide/2):
        g.beam((*(a+v*o), h0+1.1), (*(b+v*o), h1+1.1), .07, "#c3c8ca")
        g.beam((*(a+v*o), h0+.6), (*(b+v*o), h1+.6), .05, "#c3c8ca")


def arched(g):
    """Footbridge of the pit entry under a vault of steel lattice."""
    poly = ccw(g.plan(g.find("Arch bridge of the pit entry")[0]))
    c, u, v, long, deep = g.axes(poly)
    y = g.base(poly)
    deck = y+6.5
    g.slab(rect(c, u, long, deep), deck, deck+.5, "#6d7376", "#8d9092", mat="metal")
    boards(g, rect(c, u, long+.1, deep+.12), deck-.25, deck+2.5, PURPLE)
    for e in (-1, 1):
        p, q = c-u*11*1+v*e*(deep/2+.12), c+u*11+v*e*(deep/2+.12)
        if e > 0:
            p, q = q, p
        t = unit(q-p)
        if np.array([t[1], -t[0]])@(v*e) < 0:
            p, q = q, p
        g.plate("JEDDAH", p, q, deck+.35, deck+1.95, PURPLE, "#ffffff")
    n, half, rise = 22, long/2-.6, 8.2
    A = lambda i, o, k=0.: (*(c+u*(-half+2*half*i/n)+v*o), deck+2.2+(rise+k)*math.sin(math.pi*i/n)**.82)
    grey = "#66717a"
    for i in range(n):
        for o in (-deep/2+.3, deep/2-.3):
            g.beam(A(i, o), A(i+1, o), .2, grey)
            g.beam(A(i, o*.62, 1.1), A(i+1, o*.62, 1.1), .16, grey)
            g.beam(A(i, o), A(i+1, o*.62, 1.1), .08, grey)
            g.beam(A(i+1, o), A(i, o*.62, 1.1), .08, grey)
        g.beam(A(i, 0, 1.5), A(i+1, 0, 1.5), .13, grey)
        g.beam(A(i, -deep*.31+.2, 1.1), A(i, deep*.31-.2, 1.1), .08, grey)
        if 1 < i < n and i % 2 == 0:
            for o in (-deep/2+.3, deep/2-.3):
                g.beam((*A(i, o)[:2], deck+.4), A(i, o), .05, "#8a949b")
        if i % 2 == 0 and 1 < i < n-1:              # floodlights on the crown
            p = np.array(A(i, 0, 1.5))
            g.box(p[:2], v, .5, .4, p[2]+.05, p[2]+.6, "#23282b")
    for e in (-1, 1):
        p = c+u*e*(long/2+2.4)
        if g.clear(p, 1.8):
            low = g.ground(p)-.3
            g.extrude(rect(p, v, deep-1, 4.4), low, deck+2.5, "#2f3437", "painted", "#3c4245")
            g.ring(rect(p, v, deep-1, 4.4), deck+1.9, deck+2.5, PURPLE, "painted", .04)
    # Covered ramp of the inland side, running south.
    p = c+u*(long/2+4.)*(1 if u[0] > 0 else -1)
    d = unit((.2, .98))
    q = p+d*46
    if g.clear(p, 2) and g.clear(q, 2):
        for k in range(8):
            a, b = p+(q-p)*k/8, p+(q-p)*(k+1)/8
            h0, h1 = deck-(deck-g.ground(q))*k/8, deck-(deck-g.ground(q))*(k+1)/8
            if g.clear(a, 2) and g.clear(b, 2):
                s = np.array([-d[1], d[0]])*1.8
                g.m["metal"].quad((*(a-s), h0), (*(b-s), h1), (*(b+s), h1), (*(a+s), h0), "#8d9092")
                g.m["metal"].quad((*(a+s), h0), (*(b+s), h1), (*(b-s), h1), (*(a-s), h0), "#8d9092")
                for o in (-1, 1):
                    f = ((*(a+s*o), h0-.4), (*(a+s*o), h0+2.4), (*(b+s*o), h1+2.4), (*(b+s*o), h1-.4))
                    g.m["painted"].quad(*f, PURPLE)
                    g.m["painted"].quad(*f[::-1], PURPLE)
                if h0-g.ground(a) > 1.2:
                    for o in (-1, 1):
                        g.beam((*(a+s*o), g.ground(a)-.2), (*(a+s*o), h0-.3), .18, STEEL)


def spectator_bridge(g):
    """Ribbed box with a pitched roof of bronze battens, turns 6 and 19."""
    poly = ccw(g.plan(g.find("Covered footbridge of turns 6")[0]))
    c, u, v, long, deep = g.axes(poly)
    if u[0] < 0:
        u, v = -u, -v
    y = g.base(poly)
    deck, brown = y+6., "#6f492c"
    body = rect(c, u, long, deep)
    g.slab(body, deck, deck+.5, "#777c7e", "#8b8e8d", mat="metal")
    boards(g, body, deck-.1, deck+2.7, "#8b9092")
    q = np.asarray(body.exterior.coords)
    for a, b in zip(q[:-1], q[1:]):
        if math.dist(a, b) > 12:
            for p, t in run(shp.LinearRing([a, b, b+.001]), 1.5):
                if (p-a)@unit(b-a) > .1:
                    pass
            m = round(math.dist(a, b)/1.6)
            t = unit(b-a)
            n = np.array([t[1], -t[0]])*.06
            for i in range(m):
                p = a+(b-a)*(i+.5)/m
                g.m["metal"].face(p+n-t*.22, p+n+t*.22, deck, deck+2.6, "#9da2a3")
    eave, ridge = deck+4.2, deck+6.3
    def roof(p0, p1, side, e0, e1, wide, bays, lamps=True):
        """Open roof from p0 to p1 with eaves e0, e1."""
        for o, k in ((-1, 0), (-.66, .34), (-.33, .67), (0, 1), (.33, .67), (.66, .34), (1, 0)):
            z = (ridge-eave)*k
            g.beam((*(p0+side*o*wide/2), e0+z), (*(p1+side*o*wide/2), e1+z), .16, brown, "stone")
        for i in range(bays+1):
            p, e = p0+(p1-p0)*i/bays, e0+(e1-e0)*i/bays
            for o in (-1, 1):
                g.beam((*(p+side*o*wide/2), e), (*p, e+ridge-eave), .13, brown, "stone", .24)
                if i % 2 == 0:
                    g.beam((*(p+side*o*(wide/2-.35)), e-3.9), (*(p+side*o*(wide/2-.35)), e), .14, "#5b3c26", "stone")
        if lamps:
            for o, z in ((-1, .1), (1, .1), (0, ridge-eave+.12)):
                g.beam((*(p0+side*o*wide/2), e0+z), (*(p1+side*o*wide/2), e1+z), .09, WARM, "lamp")
    roof(c-u*long/2, c+u*long/2, v, eave, eave, deep+.8, round(long/2.6))
    last = -99
    for s in np.arange(-long/2+3, long/2-2, 1.):
        p = c+u*s
        if s-last > 17 and all(g.clear(p+v*o, 1.) for o in (-1.6, 0, 1.6)):
            low = g.ground(p)-.3
            for o in (-1, 1):
                g.beam((*(p+v*o*.4), low), (*(p+v*o*3.2+u*1.9), deck), .4, "#868c8e")
                g.beam((*(p+v*o*.4), low), (*(p+v*o*3.2-u*1.9), deck), .4, "#868c8e")
            last = s
    end = c+u*(long/2+3.2)
    if g.clear(end, 3):
        g.slab(rect(end, u, 6.4, deep), deck, deck+.5, "#777c7e", "#8b8e8d", mat="metal")
        for o in (-1, 1):
            a, b = end+v*o*(deep/2), end+v*o*(deep/2+13)
            low = g.ground(b)
            if g.clear(b, 2.4):
                stairs(g, b, a, low, deck+.4, 4)
                roof(b, a, u, low+4., eave, 5, 6)
        for o in (-1, 1):
            g.beam((*(end+v*o*3), g.ground(end)-.2), (*(end+v*o*3), deck), .4, "#868c8e")


def lagoon_bridge(g):
    """Boarded footbridge of turn 25, over the course and the corniche road."""
    found = g.find("Boarded footbridge of turn 25")
    if not found:
        return
    poly = ccw(g.plan(found[0]))
    c, u, v, long, deep = g.axes(poly)
    y = g.base(poly)
    deck = y+5.8
    body = rect(c, u, long, deep)
    g.slab(body, deck, deck+.4, "#5b6266", "#8b8e8d", mat="metal")
    boards(g, rect(c, u, long, deep+.1), deck-.3, deck+2.6, NAVY)
    q = np.asarray(rect(c, u, 18, deep+.24).exterior.coords)
    for a, b in ((q[0], q[1]), (q[2], q[3])):
        g.plate("JEDDAH", a, b, deck+.4, deck+1.9, NAVY, "#f3f1ea")
    for s in np.arange(-long/2+1.5, long/2, 1.):
        p = c+u*s
        if abs(s) in (long/2-1.5,) or g.clear(p, 1.6) and (abs(abs(s)-long/2+1.5) < .6 or abs(s+4.5) < .5):
            g.lattice(p, u, 1.8, g.ground(p)-.3, deck, STEEL, 2.)
    for (a, b) in (((-101.5, 858.5), (-105.2, 804.)), ((-157.5, 866.), (-152.5, 806.))):
        a, b = np.array(a), np.array(b)
        s = unit((b-a)[::-1]*(1, -1))*1.7
        for k in range(8):
            p, r = a+(b-a)*k/8, a+(b-a)*(k+1)/8
            e = g.ground(b)+.1
            h0, h1 = deck+.4-(deck+.4-e)*k/8, deck+.4-(deck+.4-e)*(k+1)/8
            if not (g.clear(p, 1.9) and g.clear(r, 1.9)):
                continue
            for f in (((*(p-s), h0), (*(r-s), h1), (*(r+s), h1), (*(p+s), h0)),):
                g.m["metal"].quad(*f, "#8b8e8d")
                g.m["metal"].quad(*f[::-1], "#8b8e8d")
            for o in (-1, 1):
                f = ((*(p+s*o), g.ground(p)-.3), (*(p+s*o), h0+1.5), (*(r+s*o), h1+1.5), (*(r+s*o), g.ground(r)-.3))
                g.m["painted"].quad(*f, NAVY)
                g.m["painted"].quad(*f[::-1], NAVY)


# -- screens, tents, towers ---------------------------------------------------
def screens(g):
    for name in ("Screen cube of turn 2", "Screen cube of turn 6"):
        item = g.find(name)[0]
        c, u, v, long, _ = g.axes(g.plan(item))
        if not g.clear(c, 1):
            c = c+0.
        y = g.ground(c)
        white = "turn 2" in name
        frame = "#f0f0ec" if white else "#1b1d20"
        w = 9.6
        cube = rect(c, u, w, w)
        g.box(c, u, 1.3, 1.3, y-.3, y+16, frame)
        for h in (y+9.6, y+15.7):
            q = np.asarray(cube.exterior.coords)
            for a, b in zip(q[:-1], q[1:]):
                g.beam((*a, h), (*b, h), .34, frame, "painted")
            g.beam((*q[0], h), (*q[2], h), .22, frame, "painted")
            g.beam((*q[1], h), (*q[3], h), .22, frame, "painted")
        for a, b in zip(q[:-1], q[1:]):
            g.beam((*a, y+9.6), (*a, y+15.7), .3, frame, "painted")
            t = unit(b-a)
            n = np.array([t[1], -t[0]])
            A, B = a+t*.4+n*.1, b-t*.4+n*.1
            g.m["painted"].face(B-n*.3, A-n*.3, y+9.9, y+15.4, "#2a2d30")
            screen(g, A, B, y+9.9, y+15.4)
    c = np.asarray(g.plan(g.find("Screen of turn 27")[0]).centroid.coords)[0]
    y = g.ground(c)
    if g.clear(c, 1.2):
        g.lattice(c, (1, 0), 1.6, y-.3, y+13.6, "#32363a", 1.9)
        q = [c+np.array((math.cos(t), math.sin(t)))*6.3 for t in (math.pi/2, math.pi*7/6, math.pi*11/6)]
        q = np.asarray(ccw(q).exterior.coords)
        for a, b in zip(q[:-1], q[1:]):
            for h in (y+7.4, y+13.7):
                g.beam((*a, h), (*b, h), .3, "#eeeeea", "painted")
            t = unit(b-a)
            screen(g, a+t*.4, b-t*.4, y+7.6, y+13.5)
            g.m["painted"].face(b-t*.4-np.array([t[1], -t[0]])*.1, a+t*.4-np.array([t[1], -t[0]])*.1, y+7.6, y+13.5, "#2a2d30")
    for name in ("Turn 13 screen tower 1", "Turn 13 screen tower 2"):
        poly = ccw(g.plan(g.find(name)[0]))
        c, u, v, long, deep = g.axes(poly)
        y = g.ground(c)
        if not g.room.intersects(poly):
            g.extrude(poly, y-.3, y+20, "#16181b", "painted", "#26282c")
            look = np.array((0, 1.)) if (v@(0, 1)) >= 0 else np.array((0, 1.))
            a, b = c-u*5+look*(deep/2+.06), c+u*5+look*(deep/2+.06)
            t = unit(b-a)
            if np.array([t[1], -t[0]])@look < 0:
                a, b = b, a
            screen(g, a, b, y+3, y+9)


def screen(g, a, b, low, high):
    """Video wall: a timing page of our own in plain blocks."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = unit(b-a)
    n = np.array([t[1], -t[0]])*.04
    w, h = math.dist(a, b), high-low
    g.m["lamp"].face(a, b, low, high, "#152033")
    g.m["lamp"].face(a+n+t*w*.34, b+n-t*w*.03, low+h*.08, low+h*.9, "#33527a")
    g.m["lamp"].face(a+n*2+t*w*.34, b+n*2-t*w*.03, low+h*.08, low+h*.42, "#3b3f44")
    for i in range(8):
        e = low+h*(.86-i*.1)
        g.m["lamp"].face(a+n+t*w*.04, a+n+t*w*.3, e, e+h*.06, ("#d3a336", "#e8e6df", "#c9ccd0")[min(2, i)])


def tent(g, poly, eave, ridge, tint="#f1f0eb", bays=None, side=True, cloth="#e5e4de"):
    """Frame marquee with a pitched roof along its long side."""
    c, u, v, long, deep = g.axes(poly)
    q = np.asarray(poly.exterior.coords)[:-1]
    y = float(np.median([g.ground(p) for p in q]))
    low = min(g.ground(p) for p in q)-.3
    A = lambda s, o: c+u*s*long/2+v*o*deep/2
    for o in (-1, 1):
        a, b = (A(-1, o), A(1, o)) if o < 0 else (A(1, o), A(-1, o))
        g.m["painted"].face(a, b, low, y+eave, cloth)
        e, f = a+v*o*.25, b+v*o*.25
        g.m["painted"].quad((*e, y+eave-.06), (*(c-u*o*-1*long/2*1), y+ridge), (*(c+u*o*-1*long/2*1), y+ridge), (*f, y+eave-.06), tint)
        n = bays or max(2, round(long/5))
        t = unit(b-a)
        w = np.array([t[1], -t[0]])*.05
        for i in range(n+1):
            p = a+(b-a)*i/n
            g.m["metal"].face(p+w-t*.09, p+w+t*.09, low, y+eave, "#b9bdbe")
            top = c+(p-c)@u*u
            g.beam((*p, y+eave+.02), (*top, y+ridge+.02), .12, "#d7d9d7", "painted")
    for s in (-1, 1):
        a, b = (A(s, 1), A(s, -1)) if s < 0 else (A(s, -1), A(s, 1))
        g.m["painted"].face(a, b, low, y+eave, cloth)
        g.m["painted"].add(((*a, y+eave), (*(c+u*s*long/2), y+ridge), (*b, y+eave)), (0, 1, 2), cloth)


def pagoda(g, p, size=5., tint="#f4f3ee"):
    y = g.ground(p)
    if not g.clear(p, size*.8):
        return
    q = rect(p, (1, 0), size, size)
    for a in np.asarray(q.exterior.coords)[:-1]:
        g.beam((*a, y-.2), (*a, y+2.6), .1, "#c9cccc")
    r = size/2*math.sqrt(2)
    g.ring(q, y+2.35, y+2.65, tint, back=True)
    g.lathe(p, [(r, y+2.6), (r*.45, y+3.5), (r*.16, y+4.6), (0, y+5.4)], tint, 4, "painted")


def lathe45(points):
    return points


def tents(g):
    for name in ("Service tents between turns 6 and 19, east", "Service tents between turns 6 and 19, west"):
        tent(g, ccw(g.plan(g.find(name)[0])), 3.6, 6.8)
    for x, z in ((-206, -424), (-199, -425), (-192, -426)):
        pagoda(g, np.array((x, z), float))
    # Suites behind the turn 20 stand: flat boxes, glass to the sea.
    p = g.plan(g.find("Turn 20 sea suites")[0])
    q = np.asarray(g.survey.points(g.find("Turn 20 sea suites")[0]), float)
    k = len(q)//2
    for (a, b), (c, d) in zip(pairs(q, k)[:-1], pairs(q, k)[1:]):
        cell = ccw([a, c, d, b])
        cell = cell.buffer(-.35, join_style="mitre")
        y = g.ground((a+d)/2)
        g.extrude(cell, y-.4, y+4.6, WHITE, "painted", "#e9e8e2")
        g.ring(cell, y+.6, y+3.6, "#2c343b", "glass", .04)
        g.slab(cell.buffer(.3, join_style="mitre"), y+4.6, y+4.9, WHITE, "#f0efe9", mat="painted")
    # Marquees of the paddock and hospitality rows behind the grandstand.
    for name, eave, ridge, tint, cloth in (("Paddock marquee", 6, 10.5, "#c9b27c", "#b99f66"), ("White paddock tent", 4.6, 8, "#f1f0eb", "#e5e4de")):
        for item in g.find(name):
            tent(g, ccw(g.plan(item)), eave, ridge, tint, cloth=cloth)
    u = unit((.328, .945))
    for c, long, deep in (((160, 662), 46, 11), ((177, 702), 24, 11)):
        p = rect(c, u, long, deep)
        y = g.ground(c)
        g.extrude(p, y-.3, y+5, "#2f3338", "painted", "#4a4f54")
        q = np.asarray(p.exterior.coords)
        for a, b in zip(q[:-1], q[1:]):
            t = unit(b-a)
            n = np.array([t[1], -t[0]])*.05
            for i in range(max(1, round(math.dist(a, b)/5))):
                s = a+t*(1+i*5)
                if (b-s)@t > 3.6:
                    g.m["painted"].face(s+n, s+n+t*3.2, y+.3, y+4.2, "#e9e7df")
    # Compound inside turn 27: containers, pagodas and the white bridge.
    d = unit((.95, .31))
    tones = ("#e4e3dd", "#d9d8d1", "#8c3b34", "#5c6d77", "#e4e3dd", "#7b8186")
    for i in range(12):
        p = np.array((205., 1284.))+d*(i*2.75+(4 if i > 5 else 0))
        if g.clear(p, 3.4):
            g.box(p, np.array((-d[1], d[0])), 6, 2.44, g.ground(p)-.05, g.ground(p)+2.6, tones[i % 6])
    for x, z in ((176, 1254), (166, 1246), (240, 1262), (246, 1256)):
        pagoda(g, np.array((x, z), float), 5.5)
    a, b = np.array((172., 1232.)), np.array((228., 1246.))
    n = 14
    f = lambda i: a+(b-a)*i/n
    h = lambda i: max(g.ground(a), g.ground(b))+.6+3.2*math.sin(math.pi*i/n)
    s = unit((b-a)[::-1]*(1, -1))*2
    for i in range(n):
        q0, q1 = f(i), f(i+1)
        g.beam((*q0, h(i)), (*q1, h(i+1)), 4, "#e6e4dc", "stone", .4)
        for o in (-1, 1):
            g.beam((*(q0+s*o), h(i)+1.1), (*(q1+s*o), h(i+1)+1.1), .16, "#f4f3ee", "painted")
            g.beam((*(q0+s*o), h(i)), (*(q0+s*o), h(i)+1.1), .14, "#f4f3ee", "painted")
    # Letters afloat in the lagoon, white on a dark raft.
    c, u = np.array((14., 915.)), unit((.17, -.985))
    v = np.array([-u[1], u[0]])
    level = -1.15
    raft = rect(c, u, 46, 13)
    g.extrude(raft, level-.6, level, "#23282d", "painted", "#23282d")
    w = [c+u*s*21+v*o*4.6 for s, o in ((-1, 1), (-1, -1), (1, -1), (1, 1))]
    if v[0] < 0:
        w = [c+u*s*21-v*o*4.6 for s, o in ((-1, 1), (-1, -1), (1, -1), (1, 1))]
    f = [(*p, level+.08) for p in w]
    e1, e2 = np.array(w[1])-w[0], np.array(w[2])-w[0]
    f = f if e1[0]*e2[1]-e1[1]*e2[0] < 0 else [f[3], f[2], f[1], f[0]]
    g.text("JEDDAH", *f, "#23282d", "#f4f3ee", 42/9.2)


def towers(g):
    # Glass tower east of turn 1: pale ribbons on blue green glass.
    p = rect((130, 316), unit((.9, .43)), 30, 34)
    y = g.ground((130, 316))-.3
    g.extrude(p, y, y+14, "#d9d5ca", "stone", "#cfcabd")
    g.tower(rect((130, 316), unit((.9, .43)), 28, 32), y+14, y+232, 54, "#e4e2da", "#4d7f86", "#c9c9c2", .36)
    # Blue slab beside turn 4.
    p = rect((0, -66), unit((.97, -.24)), 42, 20)
    y = g.ground((0, -66))-.3
    g.tower(p, y, y+132, 34, "#4d86a8", "#2f6d95", "#8f9ba3", .22, .12)
    # Pair of turn 10: copper trimmed glass, and the beige block with its gate.
    c, u = np.array((-24., -846.)), unit((.94, -.34))
    y = g.ground(c)-.3
    v = np.array([-u[1], u[0]])
    g.extrude(rect(c, u, 40, 38), y, y+15, "#b06f48", "stone", "#cbb9a0")
    q = np.asarray(rect(c, u, 40.6, 38.6).exterior.coords)
    for a, b in zip(q[:-1], q[1:]):
        g.front(a, b, y+.2, y+14.6, 4, 5, "#b06f48", "#3a4650", "#c98d63", deep=.5)
    g.tower(rect(c-u*6, u, 18, 28), y+15, y+108, 27, "#d9cdb8", "#3f86bd", "#b87a50", .16, .5)
    g.tower(rect(c+u*9, u, 13, 31), y+15, y+115, 29, "#d9cdb8", "#4b93c8", "#b87a50", .16, .5)
    g.box(c-u*6, u, 19.6, 29.6, y+108, y+111, "#b87a50", "stone")
    g.box(c+u*9, u, 14.6, 32.6, y+115, y+118.6, "#b87a50", "stone")
    c = np.array((-12., -801.))
    y = g.ground(c)-.3
    beige, dark = "#cdbd9f", "#4f5a60"
    def block(o, w, low, high):
        p = rect(c+v*o, v, w, 24)
        q = np.asarray(p.exterior.coords)
        for a, b in zip(q[:-1], q[1:]):
            g.front(a, b, low, high, max(1, round((high-low)/3.6)), 4.6, beige, dark, "#d9cbb0", deep=.35, pier=.42, sill=.4)
        g.m["stone"].roof(p, high, "#c9bda6")
        g.under(p, low, beige, "stone")
    block(0, 32, y, y+72)
    block(-11, 10, y+72, y+94)
    block(11, 10, y+72, y+94)
    block(0, 32, y+94, y+116)
    g.post(c, 8, y+116, y+118.4, beige, "stone", 20)
    # Round concrete frame left unfinished beside turn 12.
    c = np.array((-8., -1001.))
    y = g.ground(c)-.3
    for k in range(15):
        h = y+4.1*k
        r = 21.5+1.6*math.cos(k*.8)
        a0 = k*.05
        p = ccw([c+np.array((math.cos(a0+2*math.pi*i/20), math.sin(a0+2*math.pi*i/20)))*r for i in range(20)])
        if k:
            g.slab(p, h-.45, h, "#a3937c", "#968a77")
        if k < 14:
            for i in range(20):
                t = 2*math.pi*i/20
                g.post(c+np.array((math.cos(t), math.sin(t)))*19, .5, h, h+3.65, "#94866f", "stone", 4)
            g.post(c, 7.5, h, h+3.65, "#8a7d69", "stone", 8)
            if k % 3 == 1:
                t = k*1.3
                d = np.array((math.cos(t), math.sin(t)))
                g.box(c+d*18.6, np.array((-d[1], d[0])), 7, .3, h, h+3.6, "#d8d4c8", "stone")
    # Row of slab blocks behind the paddock car parks.
    for i in range(6):
        c = np.array((236., 756.))+np.array((21.5, 5.))*i
        y = g.ground(c)-.3
        high = (92, 99, 96, 103, 97, 90)[i]
        g.tower(rect(c, unit((.97, .24)), 14, 24), y, y+high, 28, ("#dfe0dc", "#cdb48c")[i % 2], "#4c6377", "#c9c2b2", .46, .5)
        g.box(c, unit((.97, .24)), 6, 8, y+high, y+high+4, "#d6cfbf", "stone")
    # Sail tower: one raking edge, one upright.
    c, u = np.array((457., 1639.)), unit((.75, .66))
    v = np.array([-u[1], u[0]])
    y, H, n = g.ground(c)-.3, 262, 30
    west = lambda h: -62+34*(h/H)**.85*1.6
    for i in range(n):
        h0, h1 = H*i/n, H*(i+1)/n
        q0 = [c+u*west(h0)-v*17, c+u*40-v*17, c+u*40+v*17, c+u*west(h0)+v*17]
        q1 = [c+u*west(h1)-v*17, c+u*40-v*17, c+u*40+v*17, c+u*west(h1)+v*17]
        for k in range(4):
            j = (k+1) % 4
            m0 = h1-1.4
            mid = [a+(b-a)*(m0-h0)/(h1-h0) for a, b in zip(q0, q1)]
            g.m["glass"].quad((*q0[k], y+h0), (*mid[k], y+m0), (*mid[j], y+m0), (*q0[j], y+h0), "#2f6f9f")
            g.m["glass"].quad((*mid[k], y+m0), (*q1[k], y+h1), (*q1[j], y+h1), (*mid[j], y+m0), "#7fa9c4")
    g.m["stone"].roof(ccw(q1), y+H, "#93a4ae")
    # Marina hotel north of turn 13.
    p = ccw(g.plan(g.find("Hotel tower north")[0]))
    y = min(g.ground(p.centroid.coords[0]), 0)-.3
    g.tower(p, y, y+58, 16, "#f0eee6", "#2c3a46", "#d8d5cc", .42, 1.1)


def seafront(g):
    """Pavilion of turn 14: raking roof on fins, tall canopy, glass wedge."""
    poly = ccw(g.plan(g.find("Seafront pavilion")[0]))
    c, u, v, long, deep = g.axes(poly)
    if u[1] > 0:
        u, v = -u, -v                                # u towards the north, the high end
    y = g.ground(c)
    top = lambda s: y+5+9*(s+long/2)/long
    A = lambda s, o, h: (*(c+u*s+v*o), h)
    w = deep/2
    glass, frame = "#33414f", "#8d9498"
    for o in (-1, 1):
        f = [A(-long/2+2, o*(w-1.6), y-.3), A(-long/2+2, o*(w-1.6), top(-long/2+2)), A(long/2-8, o*(w-1.6), top(long/2-8)), A(long/2-8, o*(w-1.6), y-.3)]
        g.m["glass"].quad(*f, glass)
        g.m["glass"].quad(*f[::-1], glass)
        for s in np.arange(-long/2+3, long/2-9, 5.):
            p, q = A(s, o*(w-1.5), y), A(s+5, o*(w-1.5), top(s+5))
            g.beam(p, q, .22, frame)
            g.beam(A(s, o*(w-1.5), top(s)), A(s+5, o*(w-1.5), y), .16, frame)
        for s in np.arange(long/2-6, long/2, 1.8):
            g.box(c+u*s+v*o*(w-.6), u, .35, 1.1, y-.3, top(s)-.1, "#b5b4ae", "stone", False)
    s = long/2-8
    f = [A(s, -w+1.6, y-.3), A(s, -w+1.6, top(s)), A(s, w-1.6, top(s)), A(s, w-1.6, y-.3)]
    g.m["glass"].quad(*f, "#20272e")
    g.m["glass"].quad(*f[::-1], "#20272e")
    for lift, tint, flip in ((.9, "#cfcbc0", 0), (0, "#6d5a45", 1)):
        f = [A(-long/2, -w, top(-long/2)+lift), A(long/2, -w, top(long/2)+lift), A(long/2, w, top(long/2)+lift), A(-long/2, w, top(-long/2)+lift)]
        g.m["stone"].quad(*(f if flip else f[::-1]), tint)
        if v[0]*u[1]-v[1]*u[0] > 0:
            pass
    for (s0, o0), (s1, o1) in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
        a, b = s0*long/2, s1*long/2
        f = [A(a, o0*w, top(a)), A(a, o0*w, top(a)+.9), A(b, o1*w, top(b)+.9), A(b, o1*w, top(b))]
        g.m["stone"].quad(*f, "#d5d1c6")
        g.m["stone"].quad(*f[::-1], "#d5d1c6")
    # Square canopy on tall fins beside its high end.
    d = c+u*(long/2+12)-v*0
    p = rect(d, u, 18, 16)
    if not g.room.intersects(p):
        g.slab(p, y+15.4, y+17.2, "#5b6166", "#b9b6ac", mat="painted", under="#4a3f36")
        g.glazing(rect(d, u, 12, 10), y-.3, y+9, "#29333b", bay=2.4)
        g.slab(rect(d, u, 13, 11), y+9, y+9.5, "#d9d6cc", "#cfcabd")
        for s in (-7.5, -2.5, 2.5, 7.5):
            for o in (-6.8, 6.8):
                g.box(d+u*s+v*o, v, 1.1, .4, y-.3, y+15.4, "#c4c3bd", "stone", False)
    # Telecom mast: green lattice drum on a pole.
    c = np.asarray(g.plan(g.find("Telecom mast")[0]).centroid.coords)[0]
    y = g.ground(c)
    if g.clear(c, 1.2):
        g.box(c, (1, 0), 5, 5, y-.3, y+.5, "#3e6b4a", "stone")
        g.post(c, .55, y+.5, y+19, "#e5e7e2", "painted", 12)
        g.post(c, 1.65, y+19, y+29, "#8fb9a2", "painted", 14)
        for h in np.arange(19.4, 28.8, 1.55):
            g.ring(shp.Point(c).buffer(1.65, quad_segs=4), y+h, y+h+.5, "#3f8c66", "painted", .05)
        g.post(c, 1.8, y+29, y+29.4, "#dfe3dc", "painted", 14)
        g.beam((*c, y+29.4), (*c, y+32), .12, STEEL)
    # Drop tower of the fun fair.
    c = np.asarray(g.plan(g.find("Observation drop tower")[0]).centroid.coords)[0]
    y = max(-1.2, g.ground(c))
    if g.clear(c, 4):
        g.post(c, 6, y-2, y+.9, "#7f8588", "stone", 24)
        g.lattice(c, (1, 0), 2, y+.9, y+62, "#c9ccce", 3.4, .15)
        g.lathe(c, [(1.6, y+51), (3.6, y+52), (3.6, y+54), (1.6, y+55)], "#24262a", 16, "painted")
        g.box(c, (1, 0), 3, 3, y+62, y+63.2, "#c0392f")


# -- lamps and palms ----------------------------------------------------------
def lamps(g):
    """Slim masts with a T arm and flat heads, about every twelve metres."""
    cor, ref = g.site.dress.cor, g.survey.ref
    solid = shp.STRtree([p for _, p in g.site.parts(("building", "grandstand"))])
    count = 0
    for spec in g.survey.data["lights"]:
        if spec["kind"] != "race":
            continue
        q = g.survey.local(ref.xy(np.array([spec["from"], spec["to"]]) % ref.length, np.zeros(2)))
        a, b = cor.s[cor.tree.query(q)[1]]
        span = (b-a) % cor.length or cor.length
        side = -1 if spec.get("side") == "L" else 1
        for k, s in enumerate(np.arange(0, span+.1, float(spec["pitch"]))):
            i = int(round(a+s)) % len(cor.s)
            off = cor.wall[side][i]
            if not np.isfinite(off) or cor.shared[side][i] or cor.bridge[i] or off > 44:
                continue
            p = cor.xy[i]+side*cor.n[i]*(cor.halves[i]+off+float(spec.get("off") or 1))
            body = shp.Point(p).buffer(.4)
            if g.keep.intersects(body) or len(solid.query(body, predicate="intersects")) or any(z.intersects(body) for z in g.solid):
                continue
            n = -side*cor.n[i]
            t = np.array([n[1], -n[0]])
            y, high = g.ground(p), 12.+.25*math.sin(k*2.1)
            g.box(p, t, .9, .7, y-.1, y+.75, "#bcb9b0", "stone")
            g.beam((*p, y+.7), (*p, y+high), .17, "#868d91")
            g.beam((*(p-t*1.75), y+high), (*(p+t*1.75), y+high), .1, "#868d91")
            for o in (-1.6, 1.6):
                e = p+t*o
                g.beam((*(e-n*.1), y+high-.06), (*(e+n*.75), y+high-.3), .42, "#4a5156", "metal", .16)
                g.m["lamp"].quad(*[(*(e+t*x+n*z), y+high-.2-.28*z) for x, z in ((-.17, .1), (.17, .1), (.17, .7), (-.17, .7))], COOL)
            if k % 2 == 0:
                g.beam((*p, y+high+.05), (*p, y+high+.75), .34, "#1f2326", "metal")
            count += 1
    return count


def palms(g):
    rng = np.random.default_rng(159)
    near = g.room.buffer(2.6)
    blocked = shp.union_all([p for _, p in g.site.parts(("building", "grandstand"))]+[p for p in g.solid]).buffer(2.4)
    shp.prepare(near), shp.prepare(blocked)
    plots = [([(-141, -1098), (-100, -1098), (-88, -1290), (-104, -1356), (-160, -1352), (-178, -1290)], 50),      # park of turn 13
             ([(-150, -905), (-112, -905), (-104, -1060), (-124, -1085)], 16),
             ([(-46, 366), (-4, 372), (20, 430), (30, 520), (10, 540), (-8, 505), (-30, 440)], 34),               # garden of turn 23
             ([(-30, 540), (0, 555), (-40, 665), (-60, 655)], 8), ([(-140, 470), (-92, 470), (-60, 560), (-110, 640), (-140, 600)], 18),
             ([(-92, -40), (-70, -40), (-62, 150), (-86, 190)], 14), ([(72, 850), (110, 850), (150, 940), (130, 950)], 12),
             ([(140, 1070), (196, 1070), (200, 1120), (150, 1150), (110, 1120)], 20), ([(140, 1190), (200, 1185), (215, 1215), (160, 1225)], 10),
             ([(-128, 775), (-70, 775), (-68, 840), (-80, 920), (-100, 930)], 10), ([(-262, -640), (-240, -640), (-262, -560), (-275, -590)], 6)]
    done = []
    for poly, n in plots:
        area = shp.Polygon(poly).difference(near).difference(blocked)
        for _ in range(n*14):
            if n <= 0 or area.is_empty:
                break
            x0, z0, x1, z1 = area.bounds
            p = rng.uniform((x0, z0), (x1, z1))
            if area.contains(shp.Point(p)) and all(math.dist(p, q) > 5.2 for q in done) and g.ground(p) > -1.9:
                g.palm(p, rng.uniform(5.5, 8.5), len(done))
                done.append(p)
                n -= 1
    return len(done)


def build(site, layer, stats, stands):
    g = Board(site, layer)
    g.solid = [ccw(g.plan(v)) for v in g.items if v["kind"] in ("building", "pit_building", "hospitality", "landmark", "grandstand") and g.plan(v).area > 4]
    g.solid += [shp.box(-120, 208, 6, 237), ccw(g.plan(g.find("Arch bridge of the pit entry")[0])).buffer(2), ccw(g.plan(g.find("Service road overpass")[0])).buffer(1),
                ccw(g.plan(g.find("Covered footbridge of turns 6")[0])).buffer(1)]
    used, last = {}, 0
    for part in (pits, stand_roof, cloths, complex_, bridge_south, mosque, floating_mosque, wheel, flag, crown, weave, arched, spectator_bridge,
                 lagoon_bridge, screens, tents, towers, seafront, lamps, palms):
        got = part(g)
        total = sum(len(b.tris)//3 for b in g.m.values())
        used[part.__name__] = total-last if got is None else [total-last, got]
        last = total
    stats["jeddah"] = dict(triangles=last+2*len(g.quads), parts=used)
    print("JEDDAH", stats["jeddah"])
    return g.finish()+g.signs()
