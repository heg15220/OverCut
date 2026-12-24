"""RF-3D-02/03 RNF-02/03/07 SRS §7.2. Naval Base Coronado, June 2026.

Hangar 340, the moored carrier, the event suites, pit crew row and the base
buildings that the course passes. Footprints come from fieldwork/4/sheet.json;
proportions and colours were read on the US Navy photographs of the race week
(DVIDS 9762748, 9762754, 9762763, 9763021, 9763654, 9764227, 9764231, 9763677,
9762798, public domain), the NASCAR build gallery of 16 June 2026 and the
Concrete Repair Bulletin of July 2003 (Hangar 340). Control tower, storage
tanks and pier: OpenStreetMap (ODbL). No photograph is stored or copied, and
every sponsor surface of the event is left as plain cloth.
"""
from atlasgeo import np, shp, math, polygons
from venues.city import City

WHITE, CREAM, TAN, STEEL, BLACK = "#eceae4", "#ddd3bf", "#cdb795", "#a9afb1", "#1c1d20"
NAVY, GOLD, HAZE, HAZE2 = "#1b2550", "#e0a62c", "#77828a", "#66717a"
LIME = "#c9dc3c"

OWN = {
    "Frontstretch suites west", "Frontstretch suites east", "Turn 4 suites south", "Turn 4 suites north",
    "Turn 11-12 suites east", "Turn 11-12 suites west", "Turn 8 double suite north", "Turn 8 double suite south",
    "Suites before the chicane", "Turn 9 inner decks", "Turn 12 inner decks", "Turn 14 viewing tents",
    "Pit crew row", "Pit stands service block", "Pit entry tent", "Cup garages", "Second series garages",
    "Truck series garages", "Fan zone main tent", "Kart track", "Helicopter display ring",
    "Banner and camera tower", "Flag stand", "Pier watch tower", "Scoring pylon south", "Scoring pylon north",
    "White quay column", "Bridge T2-T3", "Bridge T11-T12", "Bridge T16", "Hangar 340 valley",
    "T8 squadron hangar", "White tall hall by the quay road", "Rust coloured storage tank", "Corner cafe at T3",
    "Quay pavilion north", "Quay pavilion south", "Red roof warehouse", "Red roof shop", "Large salmon roof store",
    "Runway white hangar", "New hangar by the runway road", "Quay road pier",
}

DIGITS = {
    "0": [[(.25, 0), (.75, 0), (1, .3), (1, 1.3), (.75, 1.6), (.25, 1.6), (0, 1.3), (0, .3), (.25, 0)]],
    "1": [[(.2, 1.3), (.55, 1.6), (.55, 0)]],
    "2": [[(0, 1.3), (.25, 1.6), (.75, 1.6), (1, 1.3), (1, 1.), (0, 0), (1, 0)]],
    "3": [[(0, 1.6), (1, 1.6), (.5, .95), (1, .65), (1, .25), (.75, 0), (0, 0)]],
    "4": [[(.75, 0), (.75, 1.6), (0, .5), (1, .5)]],
    "5": [[(1, 1.6), (.1, 1.6), (.1, .9), (.75, .9), (1, .65), (1, .25), (.75, 0), (0, 0)]],
    "6": [[(.9, 1.6), (.4, 1.6), (0, 1.), (0, .25), (.25, 0), (.75, 0), (1, .25), (1, .65), (.75, .85), (0, .85)]],
    "7": [[(0, 1.6), (1, 1.6), (.35, 0)]],
    "8": [[(.25, 0), (.75, 0), (1, .3), (.8, .85), (1, 1.3), (.75, 1.6), (.25, 1.6), (0, 1.3), (.2, .85), (0, .3), (.25, 0)], [(.2, .85), (.8, .85)]],
    "9": [[(.1, 0), (.6, 0), (1, .6), (1, 1.35), (.75, 1.6), (.25, 1.6), (0, 1.35), (0, .95), (.25, .75), (1, .75)]],
}


def unit(v):
    v = np.asarray(v, float)
    return v/max(1e-9, np.hypot(*v))


class Frame:
    """Local metres: a along u, b to the right of u seen from above, h above y."""
    def __init__(self, g, c, u, y):
        self.g, self.c, self.u, self.y = g, np.asarray(c, float), unit(u), float(y)
        self.v = np.array([-self.u[1], self.u[0]])

    def xz(self, a, b):
        return self.c+self.u*a+self.v*b

    def p(self, a, b, h):
        q = self.xz(a, b)
        return float(q[0]), float(q[1]), self.y+h

    def ab(self, xz):
        d = np.asarray(xz, float)-self.c
        return np.stack((d@self.u, d@self.v), -1)

    def sub(self, a, b, turn=0., h=0.):
        r = math.radians(turn)
        return Frame(self.g, self.xz(a, b), self.u*math.cos(r)+self.v*math.sin(r), self.y+h)

    def quad(self, pts, tint, mat="painted", ref=None, two=False):
        """Four or three points (a, b, h). Faces away from ref when given."""
        q = [self.p(*k) for k in pts]
        if ref is not None:
            e = np.array([(x, -z, h) for x, z, h in q])
            r = self.p(*ref)
            n = np.cross(e[1]-e[0], e[2]-e[0])
            if np.linalg.norm(n) < 1e-9 and len(e) > 3:
                n = np.cross(e[2]-e[0], e[3]-e[0])
            if n@(e.mean(0)-(r[0], -r[1], r[2])) < 0:
                q = q[::-1]
        idx = (0, 1, 2) if len(q) == 3 else (0, 1, 2, 0, 2, 3)
        m = self.g.m[mat]
        m.add(q, idx, tint)
        if two:
            m.add(q[::-1], idx, tint if two is True else two)

    def box(self, a0, a1, b0, b1, h0, h1, tint, mat="painted", top=True, under=False):
        c = [self.xz(*k) for k in ((a0, b0), (a1, b0), (a1, b1), (a0, b1))]
        m = self.g.m[mat]
        lo, hi = self.y+h0, self.y+h1
        for i in range(4):
            m.face(c[i], c[(i+1) % 4], lo, hi, tint)
        if top:
            m.quad(*[(*c[i], hi) for i in (3, 2, 1, 0)], tint if top is True else top)
        if under:
            m.quad(*[(*k, lo) for k in c], tint)

    def beam(self, a, b, w, tint, mat="metal", deep=None):
        self.g.m[mat].beam(self.p(*a), self.p(*b), w, tint, deep)

    def body(self, cuts, tint, mat="painted", caps=True):
        """Loft of centred rectangles (a, half width, low, high[, offset b])."""
        rings = [[(a, o-w, lo), (a, o+w, lo), (a, o+w*k, hi), (a, o-w*k, hi)]
                 for a, w, lo, hi, o, k in ((*c, 0., .8)[:6] if len(c) == 4 else (*c, .8)[:6] for c in cuts)]
        for r, s in zip(rings, rings[1:]):
            mid = tuple(np.mean(r+s, 0))
            for i in range(4):
                j = (i+1) % 4
                self.quad([r[i], r[j], s[j], s[i]], tint, mat, mid)
        if caps:
            for r, s in ((rings[0], rings[1]), (rings[-1], rings[-2])):
                self.quad(r, tint, mat, tuple(np.mean(s, 0)))

    def drum(self, a, b, r, h0, h1, tint, mat="painted", sides=12, r2=None, cap=True):
        self.g.post(self.xz(a, b), r, self.y+h0, self.y+h1, tint, mat, sides, r2)

    def ball(self, a, b, h, r, tint=WHITE, sides=10):
        """Radome: three quarter sphere on its mount."""
        lat = [(-.75, .66), (-.25, .97), (.35, .94), (.78, .63), (.99, .06)]
        for (s0, c0), (s1, c1) in zip(lat, lat[1:]):
            for i in range(sides):
                t0, t1 = 2*math.pi*i/sides, 2*math.pi*(i+1)/sides
                q = [(a+r*c*math.cos(t), b+r*c*math.sin(t), h+r*s) for s, c, t in ((s0, c0, t0), (s0, c0, t1), (s1, c1, t1), (s1, c1, t0))]
                self.quad(q, tint, "painted", (a, b, h))

    def rail(self, a, b, h, tint=STEEL, rise=1.1, bay=2.):
        self.g.rail(self.xz(*a), self.xz(*b), self.y+h, tint, rise, bay)

    def text(self, word, a, b, h, size, across, tint, thick=.17, mat="painted", rise=(0, 0, 1), out=None, two=False):
        """Plain stroke numerals. across is the reading direction (a, b, h)."""
        across, rise = np.asarray(across, float), np.asarray(rise, float)
        o = np.array([a, b, h], float)
        n = np.cross(across, rise) if out is None else np.asarray(out, float)
        s = size/1.6
        for k, ch in enumerate(word):
            for line in DIGITS[ch]:
                for p, q in zip(line, line[1:]):
                    p, q = np.asarray(p, float), np.asarray(q, float)
                    d = (q-p)/np.hypot(*(q-p))
                    w = np.array([-d[1], d[0]])*thick/2
                    p, q = p-d*thick/2, q+d*thick/2
                    pts = [o+s*(across*(e[0]+k*1.35)+rise*e[1]) for e in (p-w, p+w, q+w, q-w)]
                    self.quad([tuple(e) for e in pts], tint, mat, tuple(pts[0]-n), two)


def frame(g, item, look=None):
    """Frame on the footprint: a along its long side, b away from the course."""
    poly = g.plan(item)
    c, u, v, long, deep = g.axes(poly)
    f = Frame(g, c, u, g.ground(c))
    if look is None:
        t = np.asarray(g.site.track.interpolate(g.site.track.project(shp.Point(c))).coords)[0]
    else:
        t = np.asarray(look, float)
    if (t-c)@f.v > 0:
        f = Frame(g, c, -u, f.y)
    return f, long, deep


def one(g, name):
    return next(v for v in g.items if v.get("name") == name)


def sides(g, item):
    """Front and rear polylines of a strip footprint, front nearest the course."""
    q = g.survey.points(item)
    k = len(q)//2
    a, b = q[:k], q[k:][::-1]
    away = lambda e: np.mean([g.site.track.distance(shp.Point(p)) for p in e])
    return (a, b) if away(a) <= away(b) else (b, a)


def bays(front, rear, step):
    """Equal parts of a strip as pairs of points, front running with b behind."""
    n = max(1, round(shp.LineString(front).length/step))
    a, b = shp.LineString(front), shp.LineString(rear)
    t = np.linspace(0, 1, n+1)
    A = np.array([a.interpolate(x, True).coords[0] for x in t])
    B = np.array([b.interpolate(x, True).coords[0] for x in t])
    d, w = A[1]-A[0], B[0]-A[0]
    if -d[1]*w[0]+d[0]*w[1] < 0:
        A, B = A[::-1], B[::-1]
    return A, B


# -- the carrier -------------------------------------------------------------
def jet(f, tint="#a9b0b4"):
    f.body([(-8.5, .9, 1.5, 2.7), (-3, 1.5, 1.2, 2.9), (3, 1.2, 1.2, 3.), (8.6, .15, 1.7, 2.)], tint)
    f.body([(1.2, .5, 2.8, 3.1), (3, .55, 2.8, 3.7), (5.4, .2, 2.5, 2.8)], "#2b343a", "glass")
    for s in (-1, 1):
        f.quad([(-3.4, s*1.4, 2.4), (-2.8, s*6.2, 2.35), (-.6, s*6.2, 2.35), (3.2, s*1.2, 2.4)], tint, two=True)
        f.quad([(-9.4, s*1., 1.9), (-9.8, s*3.4, 1.9), (-8.2, s*3.4, 1.9), (-6.4, s*1., 1.9)], tint, two=True)
        f.quad([(-7.6, s*1.1, 2.6), (-8.8, s*2.2, 5.2), (-7.2, s*2.2, 5.2), (-4.6, s*1.1, 2.7)], tint, two=True)
        f.beam((-2.4, s*1.5, 0), (-2.4, s*1.3, 1.5), .4, "#2b2d2f")
    f.beam((5.6, 0, 0), (5.4, 0, 1.6), .3, "#d8d9d6")


def helicopter(f, tint="#8b9296", folded=False):
    f.body([(-3.6, .55, 1.2, 2.5), (-2, 1.15, .7, 3.), (2.4, 1.15, .6, 3.), (4.6, .9, .7, 2.3), (5.3, .4, .9, 1.6)], tint)
    f.body([(-2.4, .7, 2.9, 3.5), (1.4, .7, 2.9, 3.7)], tint)
    f.quad([(2.5, -1.03, 2.9), (2.5, 1.03, 2.9), (4.35, .82, 2.25), (4.35, -.82, 2.25)], "#1f2930", "glass", (3, 0, 1))
    f.beam((-3.4, 0, 2.), (-9.4, 0, 2.3), .7, tint, "painted")
    f.quad([(-8.8, 0, 2.), (-10.8, 0, 4.9), (-9.8, 0, 4.9), (-8., 0, 2.5)], tint, two=True)
    f.quad([(-9.6, -2.2, 2.4), (-9.6, 2.2, 2.4), (-8.6, 2.2, 2.4), (-8.6, -2.2, 2.4)], tint, two=True)
    f.drum(0, 0, .25, 3.4, 4.1, "#3a3f42", "metal", 6)
    for k in range(4):
        t = math.radians(38+90*k) if not folded else math.radians(180+(k-1.5)*7)
        f.quad([(0, 0, 4.05), (8*math.cos(t)-.25*math.sin(t), 8*math.sin(t)+.25*math.cos(t), 3.75),
                (8*math.cos(t)+.25*math.sin(t), 8*math.sin(t)-.25*math.cos(t), 3.75)], "#34383a", two=True)
    for s in (-1.2, 1.2):
        f.beam((1.8, s, .35), (1.8, s*1.25, .35), .7, "#1d1f20", "stone")
    f.beam((-7.6, 0, .3), (-7.6, 0, 1.9), .3, "#2b2d2f")


def tiltrotor(f, tint="#c3c8c9"):
    f.body([(-9.5, .5, 2.2, 3.4), (-5, 1.3, .9, 3.4), (4.5, 1.35, .8, 3.3), (7.4, .7, .9, 2.4)], tint)
    f.box(-1.2, 1.2, -7.2, 7.2, 3.4, 3.8, tint, under=True)
    f.box(-10., -7.6, -2.9, 2.9, 3.3, 3.5, tint, under=True)
    for s in (-1, 1):
        f.quad([(-10.4, s*2.9, 2.4), (-10.4, s*2.9, 5.4), (-8.4, s*2.9, 5.4), (-7.4, s*2.9, 2.4)], tint, two=True)
        f.box(-.9, .9, s*7.2-.8, s*7.2+.8, 2.6, 6.2, tint)
        for k in range(3):
            t = math.radians(20+120*k)
            f.quad([(0, s*7.2, 6.5), (5.6*math.cos(t)-.3*math.sin(t), s*7.2+5.6*math.sin(t)+.3*math.cos(t), 6.4),
                    (5.6*math.cos(t)+.3*math.sin(t), s*7.2+5.6*math.sin(t)-.3*math.cos(t), 6.4)], "#3a3e40", two=True)
        f.beam((-1, s*1.6, 0), (-1, s*1.4, 1.2), .5, "#26282a")
    f.beam((5.5, 0, 0), (5.5, 0, 1.2), .4, "#26282a")


def bunting(f, pts, h, tall=1.15, closed=False, ref=None):
    """Red, white and blue cloth hung along an edge."""
    pts = [tuple(p) for p in pts]
    for p, q in zip(pts, pts[1:]+pts[:1] if closed else pts[1:]):
        r = ref or (sum(k[0] for k in pts)/len(pts), sum(k[1] for k in pts)/len(pts))
        for i, c in enumerate(("#2c3f86", "#e9e8e4", "#b7303a")):
            lo, hi = h+tall*i/3, h+tall*(i+1)/3
            f.quad([(*p, lo), (*p, hi), (*q, hi), (*q, lo)], c, "painted", (*r, lo))


def pennants(f, a, b, sag=1.6, n=34):
    a, b = np.asarray(a, float), np.asarray(b, float)
    tones = ("#c8372f", "#e8e6df", "#24478f", "#e2b32f", "#c8372f", "#2f6f55")
    at = lambda t: a+(b-a)*t-np.array([0, 0, sag*4*t*(1-t)])
    for i in range(6):
        f.beam(at(i/6), at((i+1)/6), .05, "#4a5055")
    for i in range(n):
        p, q = at((i+.12)/n), at((i+.82)/n)
        f.quad([tuple(p), tuple(q), tuple((p+q)/2-(0, 0, 1.25))], tones[i*5 % 6], two=True)


def carrier(g, water):
    hull, deck = one(g, "Aircraft carrier CVN-70, hull"), one(g, "Aircraft carrier CVN-70, flight deck")
    q = g.survey.points(hull)
    stern, bow = (q[0]+q[1])/2, q[5]
    f = Frame(g, stern, bow-stern, water)
    if f.ab(g.survey.points(one(g, "Aircraft carrier CVN-70, island"))).mean(0)[1] < 0:
        raise ValueError("carrier: island must stand to starboard")
    D, U = 19.5, 17.9
    # Shell. Fuller towards the deck, a raked stem and a transom undercut.
    levels = [(-.8, 0.), (1.5, .1), (6.5, .34), (11.5, .6), (U-.2, 1.)]
    stations = np.r_[np.linspace(0, 1, 9)*30, np.linspace(60, 215, 6), np.linspace(230, 1, 1), 246, 262, 276, 288, 298, 306, 312, 316, 320][:-1]
    stations = np.unique(np.r_[0, 14, 40, 90, 150, 215, 236, 252, 266, 278, 288, 296, 303, 309, 314, 318, 322.])

    def half(a, t):
        end = 297+25*t**1.25
        start = 7*(1-t)
        w = 20.4*np.clip((end-a)/(104-34*t), 0, 1)**(.86-.36*t)
        return w*np.clip(.8+.2*(a-start)/38, .8, 1) if a > start-.01 else None

    def ring(t):
        end, start = 297+25*t**1.25, 7*(1-t)
        s = np.clip(stations, start, end-.05)
        return [(a, half(a, t)) for a in s]
    rings = [(h, ring(t)) for h, t in levels]
    for k, ((h0, r0), (h1, r1)) in enumerate(zip(rings, rings[1:])):
        tint = "#23272a" if k == 0 else HAZE2 if k < 3 else HAZE
        for i in range(len(stations)-1):
            for s in (-1, 1):
                pts = [(r0[i][0], s*r0[i][1], h0), (r0[i+1][0], s*r0[i+1][1], h0), (r1[i+1][0], s*r1[i+1][1], h1), (r1[i][0], s*r1[i][1], h1)]
                f.quad(pts, tint, "painted", (r0[i][0], 0, h0+1))
        a0, w0, a1, w1 = *r0[0], *r1[0]
        f.quad([(a0, -w0, h0), (a0, w0, h0), (a1, w1, h1), (a1, -w1, h1)], tint, "painted", (60, 0, h0))
        a0, w0, a1, w1 = *r0[-1], *r1[-1]
        f.quad([(a0, -w0, h0), (a0, w0, h0), (a1, w1, h1), (a1, -w1, h1)], tint, "painted", (200, 0, h0))
    # Flight deck slab from its measured outline.
    outline = f.ab(g.survey.points(deck))
    poly = next(polygons(shp.Polygon([f.xz(*p) for p in outline])))
    g.extrude(poly, f.y+D-1.9, f.y+D, "#4d565c", "painted", "#3a3e41", True)
    edge = f.ab(np.asarray(poly.exterior.segmentize(14.).coords))
    shell = shp.Polygon([(a, w) for a, w in rings[-1][1]]+[(a, -w) for a, w in rings[-1][1]][::-1])
    lifts = [(44, 70), (149, 173), (188, 212)]
    port = [(38, 64)]
    under = lambda p: any(a0-2 < p[0] < a1+2 for a0, a1 in (lifts if p[1] > 0 else port))
    # Sponsons: the overhang folds back to the shell below the gallery deck.
    for p, r in zip(edge[:-1], edge[1:]):
        m = (p+r)/2
        if shell.contains(shp.Point(m)):
            continue
        near = [np.asarray(shell.exterior.interpolate(shell.exterior.project(shp.Point(k))).coords)[0] for k in (p, r)]
        out = max(np.hypot(*(p-near[0])), np.hypot(*(r-near[1])))
        if out < .4:
            continue
        drop = 1.6 if under(m) else min(6.2, 2.2+out*.42)
        f.quad([(*p, D-1.9), (*r, D-1.9), (*near[1], D-1.9-drop), (*near[0], D-1.9-drop)], "#59646b", "painted", (m[0], 0, D+6))
    # Hangar bay doors with rounded corners and the lifts at deck level above.
    for s, spans in ((1, lifts), (-1, port)):
        for a0, a1 in spans:
            b, c = s*20.52, 2.3
            door = [(a0+c, 8.2), (a1-c, 8.2), (a1, 8.2+c), (a1, 15-c), (a1-c, 15), (a0+c, 15), (a0, 15-c), (a0, 8.2+c)]
            mid = ((a0+a1)/2, b, 11.6)
            for k in range(8):
                f.quad([mid, (door[k][0], b, door[k][1]), (door[(k+1) % 8][0], b, door[(k+1) % 8][1])], "#0d1012", "stone", (mid[0], 0, 11.6))
            for k in range(8):
                f.beam((door[k][0], b+s*.1, door[k][1]), (door[(k+1) % 8][0], b+s*.1, door[(k+1) % 8][1]), .5, "#8b959b", "painted")
            for a in (a0-.6, a1+.6):
                f.beam((a, s*20.9, 6.8), (a, s*20.9, D-2), 1., "#69747b", "painted")
    # Openings, plating belts and rafts along the quay side.
    for a in np.arange(76, 146, 7.4):
        for h, w, t in ((13.2, 3.4, 1.5), (9.2, 4.6, 2.4)):
            if (round(a*7+h) % 3) or h < 10:
                f.quad([(a, 20.5, h), (a+w, 20.5, h), (a+w, 20.5, h+t), (a, 20.5, h+t)], "#171b1e", "stone", (a, 0, h))
    for a in np.arange(216, 262, 6.5):
        f.quad([(a, half(a, .6)+.55, 12.4), (a+2.8, half(a+2.8, .6)+.55, 12.4), (a+2.8, half(a+2.8, .7)+.5, 13.7), (a, half(a, .7)+.5, 13.7)], "#1b2023", "stone", (a, 0, 12))
    line = [(a, 1) for a in np.r_[np.arange(74, 146, 2.1), np.arange(214, 246, 2.1)]]+[(a, -1) for a in np.arange(70, 206, 4.2)]
    P = shp.Polygon(outline)
    for a, s in line:
        cut = shp.LineString([(a, 0), (a, s*60)]).intersection(P)
        b = max(abs(k[1]) for k in cut.coords)*s
        for h in (16.2, 15.):
            f.beam((a-.85, b+s*.45, h), (a+.85, b+s*.45, h), .95, "#dfe1de", "painted")
        if round(a) % 3 == 0:
            f.beam((a, b, 17.4), (a, b+s*1.5, 17.4), .16, "#8a9398")
    # Safety nets read as a pale outline round the deck.
    for p, r in zip(edge[:-1], edge[1:]):
        o = [k*(1+.9/max(8, np.hypot(*(k-(160, 0))))) if False else k+unit(k-np.array([np.clip(k[0], 20, 300), 0]))*1.05 for k in (p, r)]
        f.quad([(*p, D-.25), (*r, D-.25), (*o[1], D-.55), (*o[0], D-.55)], "#7e888d", "metal", two=True)
    # Deck paint: landing area nine degrees off the axis, bow tracks, hull number.
    z = D+.04
    t = math.radians(-9)
    A = f.sub(6, 3.4, -9)
    for b, w, tone in ((-12.2, .5, "#e4e3dc"), (12.2, .5, "#e4e3dc"), (0, .6, "#e0c25c")):
        for a in np.arange(2, 226, 14.):
            A.quad([(a, b-w, z), (a+(9 if not b else 14), b-w, z), (a+(9 if not b else 14), b+w, z), (a, b+w, z)], tone, "painted", (a, b, 0))
    for b in (-9.6, 9.6):
        for a in np.arange(8, 60, 6.):
            A.quad([(a, b-1.6, z), (a+2.6, b-1.6, z), (a+2.6, b+1.6, z), (a, b+1.6, z)], "#d9d8d1", "painted", (a, b, 0))
    for b0, b1 in ((-12, -14.5), (9, 6)):
        f.quad([(212, b0-.8, z), (308, b1-.8, z), (308, b1+.8, z), (212, b0+.8, z)], "#c9cbc6", "painted", (250, 0, 0))
    f.text("70", 292, -5.5, z, 13, (0, 1, 0), "#e6e5df", .2, rise=(1, 0, 0), out=(0, 0, 1))
    # Bunting on the open edges, as on race day.
    for a0, a1 in ((8, 40), (74, 100), (176, 214), (232, 262), (285, 316)):
        for s in (-1, 1):
            pts = []
            for a in np.linspace(a0, a1, 4):
                cut = shp.LineString([(a, 0), (a, s*60)]).intersection(P)
                if not cut.is_empty:
                    pts.append((a, s*max(abs(k[1]) for k in cut.coords)-s*.3))
            if len(pts) > 1:
                bunting(f, pts, D, 1.2, ref=(pts[0][0], 0))
    # Island. Lower block, a wider command level, bridges at the bow end.
    ab = f.ab(g.survey.points(one(g, "Aircraft carrier CVN-70, island")))
    i0, i1, b0, b1 = ab[:, 0].min()+4, ab[:, 0].max()-2.4, ab[:, 1].min()+1, ab[:, 1].max()-1.2
    f.box(i0, i1, b0, b1, D, D+10, HAZE)
    f.box(i0-4.4, i1+2, b0-1.2, b1+1.2, D+10, D+13, HAZE, top="#59636a", under=True)
    f.box(i0-3, i1+2.4, b0-.8, b1+.8, D+13, D+14.2, "#2a3238")
    f.box(i0-4, i1+2, b0-1, b1+1, D+14.2, D+16.4, HAZE, top="#59636a", under=True)
    for h, d in ((11.1, 3.2), (13.7, 4.2)):         # flag and navigating bridges
        f.box(i1-8, i1+d, b0-2.4, b1+2.4, D+h, D+h+2.2, HAZE, top="#59636a", under=True)
        for s, b in ((-1, b0-2.4), (1, b1+2.4)):
            for k in range(6):
                a = i1-7.6+k*(7.2+d)/6
                f.quad([(a, b+s*.05, D+h+.85), (a+(6+d)/6, b+s*.05, D+h+.85), (a+(6+d)/6, b+s*.05, D+h+1.8), (a, b+s*.05, D+h+1.8)], "#18242c", "glass", (a, (b0+b1)/2, D+h+1))
        for k in range(8):
            w = (b1-b0+4.8)/8
            b = b0-2.4+k*w
            f.quad([(i1+d+.05, b+.18, D+h+.85), (i1+d+.05, b+w-.18, D+h+.85), (i1+d+.05, b+w-.18, D+h+1.8), (i1+d+.05, b+.18, D+h+1.8)], "#18242c", "glass", (i1, 5, D+h+1))
    for h in (D+13, D+16.5):
        bunting(f, [(i0-4.2, b1+1.35), (i1-8, b1+1.35)], h-1.6, 1., ref=(i0, 0))
        bunting(f, [(i0-4.2, b0-1.35), (i1-8, b0-1.35)], h-1.6, 1., ref=(i0, 99))
    bunting(f, [(i1-8, b1+2.5), (i1+3.3, b1+2.5), (i1+3.3, b0-2.5), (i1-8, b0-2.5)], D+10., 1.05, ref=(i1-4, (b0+b1)/2))
    bunting(f, [(i0-.1, b0-.1), (i1+.1, b0-.1), (i1+.1, b1+.1), (i0-.1, b1+.1)], D+.05, 1.1, True)
    for a, h, w in ((i0+5, 6.2, 4), (i1-6, 5.2, 5), (i1-2, 7.4, 4)):
        f.box(a-w/2, a+w/2, b1, b1+1.7, D+h, D+h+.25, "#8b959a", under=True)
        f.rail((a-w/2, b1+1.6), (a+w/2, b1+1.6), D+h+.25, "#8b959a")
    for side, across, b, start in ((1, (1, 0, 0), b1+.09, (i0+i1)/2-4.3), (-1, (-1, 0, 0), b0-.09, (i0+i1)/2+4.3)):
        f.text("70", start+(.22 if side > 0 else -.22), b, D+2.75, 6.2, across, "#22292e", .2, out=(0, side, 0))
        f.text("70", start, b+side*.06, D+3., 6.2, across, "#f3f2ec", .2, out=(0, side, 0))
    # Enclosed main mast and its four yards.
    ma, mb, roof = i0+6.2, (b0+b1)/2, D+16.4
    f.body([(ma-1.9, 1.7, roof, roof+.1), (ma-1.9, 1.7, roof, roof+.1)], HAZE, caps=False)
    def shaft(a, b, w0, w1, h0, h1, tint=HAZE):
        lo = [(a-w0, b-w0, h0), (a+w0, b-w0, h0), (a+w0, b+w0, h0), (a-w0, b+w0, h0)]
        hi = [(a-w1, b-w1, h1), (a+w1, b-w1, h1), (a+w1, b+w1, h1), (a-w1, b+w1, h1)]
        for i in range(4):
            j = (i+1) % 4
            f.quad([lo[i], lo[j], hi[j], hi[i]], tint, "painted", (a, b, (h0+h1)/2))
    top = 62.5
    shaft(ma, mb, 2., .95, roof, 55)
    for h, r in ((44.6, 5.2), (50.4, 4.6), (54.6, 5.4)):
        f.drum(ma+.6, mb, r*.55, h-.9, h, "#59636a", sides=10, r2=r*.92)
        f.drum(ma+.6, mb, r*.92, h, h+.18, "#6d777e", sides=10)
        f.beam((ma, mb-r*1.35, h+.3), (ma, mb+r*1.35, h+.3), .35, "#7e888e")
        ringed = [(ma+.6+r*.9*math.cos(k*math.pi/4), mb+r*.9*math.sin(k*math.pi/4)) for k in range(8)]
        bunting(f, ringed, h+.1, .9, True)
        for k in range(0, 8, 2):
            f.beam((*ringed[k], h+1), (*ringed[k], h+2.4), .28, "#c5cacb")
    f.ball(ma+4.6, mb+1.4, 51.6, 1.05)
    f.drum(ma+.4, mb, .8, 55, 58.6, "#8a9398", sides=8, r2=.45)
    f.beam((ma-3.6, mb, 54.8), (ma-3.6, mb, top), .5, "#8a9398")
    for h, r in ((57.6, 1.1), (60.4, 1.5), (top, 1.)):
        f.drum(ma-3.6, mb, r, h-.25, h, "#6d777e", sides=8)
    # Flat array on the forward roof, tilted back.
    pa = i1-7.
    f.box(pa-1, pa+1, mb-1, mb+1, roof, roof+4, HAZE2)
    f.body([(pa-.3, 2.3, roof+4, roof+4.2), (pa+.1, 2.4, roof+4, roof+4.3)], HAZE2)
    f.quad([(pa+.6, mb-2.5, roof+3.6), (pa+.6, mb+2.5, roof+3.6), (pa-1.2, mb+2.5, roof+10.6), (pa-1.2, mb-2.5, roof+10.6)], "#4b555b", "painted", (pa-4, mb, roof+6))
    f.quad([(pa-.2, mb-2.5, roof+3.4), (pa-.2, mb+2.5, roof+3.4), (pa-2., mb+2.5, roof+10.4), (pa-2., mb-2.5, roof+10.4)], "#69747a", "painted", (pa+4, mb, roof+6))
    for s in (-2.5, 2.5):
        f.quad([(pa+.6, mb+s, roof+3.6), (pa-.2, mb+s, roof+3.4), (pa-2., mb+s, roof+10.4), (pa-1.2, mb+s, roof+10.6)], "#69747a", two=True)
    f.drum(i1-1, mb+3, 2.8, roof-.6, roof+.5, "#8a9398", sides=10, r2=3.4)
    f.ball(i1-1.4, mb+3.2, roof+2.3, 2.1)
    f.ball(i1+1.7, mb+1.2, roof+1.7, 1.2)
    f.ball(ma-3.4, b1-1, roof+1.6, 1.25)
    f.ball(i1-3, b0+1, roof+1.8, 1.3)
    f.box(i1+2, i1+6.6, b1-2.8, b1+1.6, D+7.4, D+7.7, "#8a9398", under=True)
    f.beam((i1, b1-.6, D+4.4), (i1+5.6, b1-.6, D+7.4), .4, "#8a9398")
    f.ball(i1+4.8, b1-.4, D+8.7, 1.)
    # Separate radar mast aft, flaring to its platforms.
    ta = i0-13
    shaft(ta, mb, 2.1, 1.7, D, D+11)
    shaft(ta, mb, 1.7, 3., D+11, D+17.2)
    f.box(ta-4.6, ta+4.6, mb-3.4, mb+3.4, D+17.2, D+17.7, "#69747a", under=True)
    f.box(ta-6.5, ta+.5, mb-2.6, mb+2.6, D+4.6, D+4.95, "#8a9398", under=True)
    f.box(ta-7.6, ta+.5, mb-2., mb+3.4, D+8.2, D+8.55, "#8a9398", under=True)
    f.box(ta-5.6, ta-1., mb-2.2, mb+2.2, D+12.6, D+12.9, "#8a9398", under=True)
    f.beam((ta-1.5, mb, D+5.6), (ta-7, mb, D+8.2), .35, "#8a9398")
    f.ball(ta-3.9, mb, D+15.1, 2.1)
    f.ball(ta-6.5, mb+2, D+9.7, 1.1)
    f.drum(ta-3, mb+.8, 1.1, D+5, D+7.2, "#dadcd9", sides=8)
    f.ball(ta+2.2, mb+3.2, D+13.2, 1.1)
    f.beam((ta+1, mb, D+17.7), (ta+1, mb, D+19.6), .5, "#8a9398")
    for k in range(7):                      # curved lattice reflector
        b = mb-4.2+k*1.4
        dip = .16*(k-3)**2*.35
        f.beam((ta+1+dip, b, D+19.4), (ta+2.2+dip, b, D+22.2), .16, "#7d878c")
    for h, o in ((19.4, 0), (20.8, .6), (22.2, 1.2)):
        f.beam((ta+1.2+o, mb-4.2, D+h), (ta+1.2+o, mb+4.2, D+h), .16, "#7d878c")
    for h in (4.95, 8.55, 17.7):
        bunting(f, [(ta-6.6, mb+3.45), (ta+4.6, mb+3.45)], D+h-1.1, .95, ref=(ta, mb))
        bunting(f, [(ta+4.6, mb-3.45), (ta-6.6, mb-3.45)], D+h-1.1, .95, ref=(ta, mb))
    pennants(f, (ma-3.6, mb, 57), (12, 4, D+1.5), 4, 44)
    pennants(f, (ma+1, mb, 54), (300, 0, D+1.5), 9, 70)
    # What stood on the deck: jets amidships and aft, the small stand, tents.
    for a, b, turn in ((232, 3, 160), (30, -8, 20), (200, -19, 70)):
        jet(f.sub(a, b, turn, D))
    f.sub(170, 6, 200, D)
    helicopter(f.sub(256, -10, 30, D), folded=True)
    for a in (143, 149.4):
        f.box(a, a+5, -9, -4, D, D+3, "#2f86c4")
    for k in range(8):
        f.box(3+k*.8, 3.8+k*.8, 2, 26, D, D+.5+(7-k)*.42, "#9aa1a4", "metal")
    f.box(2.6, 3, 2, 26, D, D+5., "#26282b")
    # Mobile crane and the tractor park abaft the island.
    f.box(i0-9, i0-3, b0+1, b0+4, D, D+1.6, "#c9432e")
    f.beam((i0-8, b0+2.5, D+1.6), (i0-3.5, b0+2.5, D+8.6), .5, "#d9d6cb")
    f.box(88, 96, 24, 28, D, D+2.4, "#d8c04a")
    # Brows to the quay, on their yellow towers.
    quay = g.ground(f.xz(120, 50))-f.y
    for a, side in ((128, 1), (178, -1)):
        end = 21+17.5
        f.beam((a, 20.6, 8.2), (a, end-2, quay+4.4), 1.5, "#c9ccca", "metal", .3)
        for o in (-.75, .75):
            f.beam((a+o, 20.6, 9.4), (a+o, end-2, quay+5.6), .08, "#dfe1dc")
            f.beam((a+o, 20.6, 8.8), (a+o, end-2, quay+5.), .06, "#dfe1dc")
        T = f.xz(a, end)
        g.lattice(T, f.u, 3.2, f.y+quay, f.y+quay+4.4, "#d9b43a", 1.5, .12)
        f.box(a-1.7, a+1.7, end-1.7, end+1.7, quay+4.3, quay+4.45, "#a7aba9", "metal")
        for k in range(2):
            x0, x1 = a+side*(1.7+k*4.6), a+side*(1.7+(k+1)*4.6)
            f.beam((x0, end, quay+4.4-k*2.2), (x1, end, quay+2.2-k*2.2), 1.3, "#b9bdbb", "metal", .2)
            for o in (-.65, .65):
                f.beam((x0, end+o, quay+5.4-k*2.2), (x1, end+o, quay+3.2-k*2.2), .07, "#d9b43a")
    # Camels between ship and quay, and the mooring lines.
    for a in (68, 146):
        f.box(a-8, a+8, 21, 36.5, -.6, 1.3, "#8d8f8b", "stone")
    for a, b, c in ((8, 17, -14), (14, 17, 30), (60, 20.4, 84), (170, 20.4, 150), (224, 20, 246), (300, 8, 326), (306, 6, 290)):
        f.beam((a, b, 13), (c, 41, quay+.6), .16, "#d8d3c4", "stone")
        f.drum(c, 41, .35, quay-.2, quay+.7, "#c9a52e", "stone", 8)
    return f


# -- hangars and base buildings ----------------------------------------------
def vault(g, item):
    """Thin shell on seven outside arches, curtain walls set back at both ends."""
    q = g.survey.points(item)
    x0, x1, z0, z1 = q[:, 0].min(), q[:, 0].max(), q[:, 1].min(), q[:, 1].max()
    y = float(np.median([g.ground(p) for p in q]))
    f = Frame(g, ((x0+x1)/2, (z0+z1)/2), (1, 0), y)
    L, S, H = (x1-x0)/2, (z1-z0)/2, float(item["height"])
    R = (S*S+H*H)/(2*H)
    span = math.asin(S/R)
    N = 28
    th = np.linspace(-span, span, N+1)
    def at(t, drop):                        # point of the arc, drop inwards
        return (R-drop)*math.sin(t), (R-drop)*math.cos(t)-(R-H)
    depth = lambda t: 1.8+2.5*(abs(t)/span)**1.6
    shell = "#6e6e69"
    light, side = "#d2cec3", "#b1aea5"
    for i in range(N):
        a, b = at(th[i], depth(th[i])), at(th[i+1], depth(th[i+1]))
        a, b = (a[0], max(-.5, a[1])), (b[0], max(-.5, b[1]))
        ref = (0, 0, H-R)
        f.quad([(-L+.4, *a), (L-.4, *a), (L-.4, *b), (-L+.4, *b)], shell, "stone", ref)
        f.quad([(-L+.4, a[0]*.994, a[1]-.3), (L-.4, a[0]*.994, a[1]-.3), (L-.4, b[0]*.994, b[1]-.3), (-L+.4, b[0]*.994, b[1]-.3)], "#85837b", "stone", (0, 0, 99))
    for k in range(7):
        c = -L+1.05+k*(2*L-2.1)/6
        for i in range(N):
            t0, t1 = th[i], th[i+1]
            w0, w1 = (.62+.42*(abs(t)/span)**2 for t in (t0, t1))
            if k in (0, 6):
                w0, w1 = 1.05, 1.05
            e0, e1 = at(t0, 0), at(t1, 0)
            inn = 1.35 if k in (0, 6) else 0
            d0, d1 = at(t0, depth(t0)+inn), at(t1, depth(t1)+inn)
            mid = (c, *at((t0+t1)/2, 1))
            f.quad([(c-w0, *e0), (c+w0, *e0), (c+w1, *e1), (c-w1, *e1)], light, "stone", mid)
            for s in (-1, 1):
                f.quad([(c+s*w0, *e0), (c+s*w1, *e1), (c+s*w1, *d1), (c+s*w0, *d0)], light if k in (0, 6) else side, "stone", mid)
            if k in (0, 6):
                f.quad([(c-w0, *d0), (c+w0, *d0), (c+w1, *d1), (c-w1, *d1)], "#9b988f", "stone", (c, 0, 99))
    # End walls: panes over a deep lintel, sliding leaves below.
    door = 11.6
    top = lambda b: math.sqrt(max(0, (R-2.6)**2-b*b))-(R-H)
    reach = next(b for b in np.arange(S, 0, -.25) if top(b) > .3)
    for s in (-1, 1):
        x = s*(L-3.1)
        n = 26
        bb = np.linspace(-reach, reach, n+1)
        gap = {11, 12, 13, 14} if s < 0 else {9, 10, 11, 14, 15}
        for i in range(n):
            u, v = bb[i], bb[i+1]
            hu, hv = max(.2, top(u)), max(.2, top(v))
            lo = min(door, hu, hv)
            back = (0, (u+v)/2, 5)
            if hu > door or hv > door:
                f.quad([(x, u, lo), (x, v, lo), (x, v, max(lo, hv)), (x, u, max(lo, hu))], "#59645f" if i % 2 else "#525d59", "glass", back)
            if i in gap:                    # leaves run open, the hall behind
                f.quad([(x-s*3.4, u, 0), (x-s*3.4, v, 0), (x-s*3.4, v, lo), (x-s*3.4, u, lo)], "#14171a", "stone", back)
                if i-1 not in gap or i+1 not in gap:
                    e = u if i-1 not in gap else v
                    f.quad([(x, e, 0), (x-s*3.4, e, 0), (x-s*3.4, e, lo), (x, e, lo)], "#1c2022", "stone", two=True)
                f.quad([(x, u, lo), (x, v, lo), (x-s*3.4, v, lo), (x-s*3.4, u, lo)], "#1c2022", "stone", (x, u, 99))
                continue
            leaf = x+s*(.12 if i % 2 else -.12)
            f.quad([(leaf, u, -.4), (leaf, v, -.4), (leaf, v, lo), (leaf, u, lo)], "#6b746e" if i % 3 else "#79817a", "glass", back)
            f.beam((leaf+s*.05, u, 0), (leaf+s*.05, u, lo), .22, "#b9b29d", "painted")
            for h in (3.8, 7.6):
                if h < lo:
                    f.beam((leaf+s*.05, u, h), (leaf+s*.05, v, h), .1, "#a59f8d", "painted")
        w = next(b for b in np.arange(S, 0, -.25) if top(b) > door)
        f.box(x-.3, x+.3, -w, w, door-.55, door+.55, "#a8a596", "stone", under=True)
        for i in range(1, n*2):
            b = -reach+i*reach/n
            if top(b) > door+1:
                f.beam((x+s*.08, b, door+.5), (x+s*.08, b, top(b)), .09 if i % 4 else .24, "#a39d8a", "painted")
        for h in np.arange(door+2.2, top(0), 2.):
            r = math.sqrt((R-2.6)**2-(h+R-H)**2)
            f.beam((x+s*.08, -r, h), (x+s*.08, r, h), .09, "#a39d8a", "painted")
    f.beam((L-1, 0, H), (L-1, 0, H+4), .12, STEEL)
    return f


def valley(g, item):
    f, long, deep = frame(g, item)
    f.box(-long/2, long/2, -deep/2-1.4, deep/2+1.4, -.5, 8, "#c5c1b5", "stone", "#aeada7")
    f.box(-long/2+1, long/2-1, -.35, .35, 8, 8.05, "#eeeeea")
    for a in (-24, -4, 18):
        f.box(a, a+2.4, 1.2, 3., 8, 9.3, "#a7a9a6")


def annex(g):
    """Two storey cream lean-tos on the outer feet of Hangar 340."""
    for name, z in (("Twin arch hangar 340, north vault", -1), ("Twin arch hangar 340, south vault", 1)):
        q = g.survey.points(one(g, name))
        edge = q[:, 1].min() if z < 0 else q[:, 1].max()
        for x0, x1, h in ((q[:, 0].min()+8, q[:, 0].min()+36, 7.2), (q[:, 0].min()+40, q[:, 0].max()-5, 5.6)):
            p = shp.box(x0, min(edge, edge+z*9), x1, max(edge, edge+z*9))
            if g.keep.distance(p) < 2 or any(p.intersects(g.plan(v)) for v in g.items if v["kind"] in ("grandstand", "building") and "340" not in v["name"]):
                continue
            y = g.ground(np.asarray(p.centroid.coords)[0])
            g.facade(shp.orient_polygons(p), y-.4, y+h, 2, 3.4, CREAM, "#475359", "#c3beb1", sill=.55, pier=.55, deep=.15)


def gable(f, L, W, eave, ridge, wall, roof, mat="stone", over=.5):
    """Shed with its ridge along a; L and W are half sizes."""
    f.box(-L, L, -W, W, -.5, eave, wall, mat, top=False)
    for s in (-1, 1):
        f.quad([(s*L, -W, eave), (s*L, W, eave), (s*L, 0, ridge)], wall, mat, (0, 0, eave))
        k = (ridge-eave)/W
        f.quad([(-L-over, s*(W+over), eave-k*over), (L+over, s*(W+over), eave-k*over), (L+over, 0, ridge), (-L-over, 0, ridge)], roof, "painted", (0, 0, -40), roof)


def hipped(f, L, W, eave, ridge, tint, over=.8, back=None):
    k = max(0., L-W)
    a, b = L+over, W+over
    for s in (-1, 1):
        f.quad([(-a, s*b, eave), (a, s*b, eave), (k, 0, ridge), (-k, 0, ridge)], tint, "painted", (0, 0, -40), back or tint)
        f.quad([(s*a, -b, eave), (s*a, b, eave), (s*k, 0, ridge)], tint, "painted", (0, 0, -40), back or tint)


def helicopter_hangar(g, item):
    """Three curved bays that roll over the door front, offices behind."""
    q = g.survey.points(item)
    a, b = q[0], q[-2]                      # the long front that faces the course
    y = float(np.median([g.ground(p) for p in q]))
    f = Frame(g, (a+b)/2, b-a, y)
    if f.ab(q).mean(0)[1] < 0:
        f = Frame(g, (a+b)/2, a-b, y)
    L, deep = np.hypot(*(b-a))/2, f.ab(q)[:, 1].max()
    D = min(35., deep-13)
    # Section from the front: quarter round, crest, S fall to the low side.
    front = [(0, 11.2), (.25, 12.9), (1.1, 14.6), (2.6, 16.), (4.6, 16.8), (7., 17.), (10., 16.7), (14, 15.4), (18.5, 13.4), (23, 11.4), (28, 9.9), (D, 9.1)]
    wall, metal, glass = "#a99c8f", "#c3cbd1", "#566661"
    f.box(-L, L, .9, D, -.5, 8.9, wall, "painted", top=False)
    n = 3
    for k in range(n):
        x0, x1 = -L+2*L*k/n, -L+2*L*(k+1)/n
        for (d0, h0), (d1, h1) in zip(front, front[1:]):
            drop = -.35 if d0 > 9 else 0
            f.quad([(x0+.5, d0, h0+drop), (x1-.5, d0, h0+drop), (x1-.5, d1, h1+drop), (x0+.5, d1, h1+drop)], metal if d0 < 9 else "#b9c0c4", "metal", ((x0+x1)/2, 14, 2))
        for x in np.linspace(x0+.5, x1-.5, 14):      # standing seams
            for (d0, h0), (d1, h1) in zip(front[1:6], front[2:7]):
                f.beam((x, d0, h0+.05), (x, d1, h1+.05), .1, "#a9b2b8")
        for x in (x0+.25, x1-.25):                   # party walls stand proud
            for (d0, h0), (d1, h1) in zip(front, front[1:]):
                f.beam((x, d0, h0+.12), (x, d1, h1+.12), .55, "#dfe3e5", "painted", .5)
        # Door front: louvred strip, six leaves of ribbed metal, dark track.
        f.quad([(x0, .9, 8.9), (x1, .9, 8.9), (x1, .9, 11.3), (x0, .9, 11.3)], glass, "glass", (x0, 9, 9))
        f.quad([(x0, .9, 11.25), (x1, .9, 11.25), (x1, 0, 11.25), (x0, 0, 11.25)], "#7d868a", "metal", (x0, 0, 99))
        for i in range(6):
            u0, u1 = x0+1.2+i*(x1-x0-2.4)/6, x0+1.2+(i+1)*(x1-x0-2.4)/6
            o = .55+.16*(i % 2)
            f.box(u0, u1, o, o+.14, 0, 8.4, "#bdb1a2" if i % 2 else "#b4a898")
        f.box(x0, x1, .35, .9, 8.4, 9., "#6f6a64", under=True)
        for i in range(24):
            u = x0+(x1-x0)*(i+.5)/24
            f.beam((u, .86, 9), (u, .86, 11.2), .1, "#8d9794", "painted")
    # Gable ends: cladding below, a glazed fin under the curve.
    for s in (-1, 1):
        for (d0, h0), (d1, h1) in zip(front, front[1:]):
            if d1 <= .9:
                continue
            d0 = max(d0, .9)
            f.quad([(s*(L-.05), d0, 8.9), (s*(L-.05), d1, 8.9), (s*(L-.05), d1, h1), (s*(L-.05), d0, h0)], glass, "glass", (0, d0, 9))
        for d in np.arange(2, D-6, 2.2):
            h = np.interp(d, [p[0] for p in front], [p[1] for p in front])
            f.beam((s*L, d, 8.9), (s*L, d, h), .14, "#c9cfcc", "painted")
        f.box(s*L-.12, s*L+.12, .9, D, 8.7, 9., "#7c736a", under=True)
        f.box(s*L-.1, s*L+.1, .9, D, 0, 1.1, "#87796c")
    for k in range(6):                      # solar fields on the low side
        x = -L*.86+k*L*1.72/6
        f.quad([(x, 21.5, 12.35), (x+L*.25, 21.5, 12.35), (x+L*.25, 31, 10.05), (x, 31, 10.05)], "#2b3f63", "glass", (x, 25, 0))
        for i in range(1, 5):
            f.beam((x, 21.5+i*1.9, 12.4-i*.46), (x+L*.25, 21.5+i*1.9, 12.4-i*.46), .09, "#aeb6bd")
    # Office strip with pylons, broken into blocks of two heights.
    x = -L*.8
    for i, (w, h, d) in enumerate(((30, 8.4, 13), (24, 7., 10), (34, 8.4, 13), (22, 7., 9), (32, 8.4, 13))):
        if x+w > L*.9:
            break
        p = shp.Polygon([f.xz(x, D), f.xz(x+w, D), f.xz(x+w, D+d), f.xz(x, D+d)])
        g.facade(shp.orient_polygons(p), y-.4, y+h, 2, 3., "#c2b299", "#46545a", "#d5d3cb", sill=.5, pier=.4, deep=.2)
        f.box(x+w-1.6, x+w+1.6, D+d-1, D+d+1.8, -.4, h+3., "#94877a", "stone")
        x += w+1.7


def squadron(g, item):
    """Block inside T8: hood towards the course, trussed bays towards the hangars."""
    q = g.survey.points(item)
    x0, x1, z0, z1 = q[:, 0].min(), q[:, 0].max(), q[:, 1].min(), q[:, 1].max()
    f = Frame(g, ((x0+x1)/2, (z0+z1)/2), (1, 0), g.ground(q.mean(0)))
    L, W, H = (x1-x0)/2, (z1-z0)/2, float(item["height"])
    grey, dark = "#74756f", "#24292c"
    f.box(-L+2, L-1.5, -W, W, -.5, H, grey, "stone", "#c4c3bb")
    for a0, a1, b0, b1, h in ((-L+8, -L+22, -14, 2, 2.6), (-4, 9, 4, 15, 2.2), (15, 24, -15, -6, 1.8)):
        f.box(a0, a1, b0, b1, H, H+h, "#8b8c86", "stone")
    # West: tall recess under a quarter round hood.
    f.box(-L+1.9, -L+2, -10, 10, 1, H-1, dark, "stone")
    for i in range(6):
        t0, t1 = math.pi/2*i/6, math.pi/2*(i+1)/6
        a = [(-L+2-3.2*math.sin(t), H-1.8+2.6*math.cos(t)) for t in (t0, t1)]
        f.quad([(a[0][0], -11, a[0][1]), (a[0][0], 11, a[0][1]), (a[1][0], 11, a[1][1]), (a[1][0], -11, a[1][1])], "#c9ccca", "metal", (-L+2, 0, 4), "#8f9494")
    for b in (-11, 11):
        f.box(-L-.9, -L+2, b-.25, b+.25, 0, H-1.8, "#8b8c86", "stone")
    for b in (-16, 16):
        f.quad([(-L+1.95, b-3.6, 2), (-L+1.95, b+3.6, 2), (-L+1.95, b+3.6, 9), (-L+1.95, b-3.6, 9)], "#2f3a40", "glass", (0, b, 5))
        for h in (4.3, 6.6):
            f.beam((-L+1.9, b-3.6, h), (-L+1.9, b+3.6, h), .16, "#a7a9a4", "painted")
    # East, north and south: two open bays and cream trussed canopies.
    for s in (-1, 1):
        f.quad([(L-1.45, s*W/2-9, 0), (L-1.45, s*W/2+9, 0), (L-1.45, s*W/2+9, 8.4), (L-1.45, s*W/2-9, 8.4)], dark, "stone", (0, 0, 4))
        c0, c1 = s*W/2-9.8, s*W/2+9.8
        f.quad([(L-1.5, c0, 10.4), (L-1.5, c1, 10.4), (L+8, c1, 9.2), (L+8, c0, 9.2)], "#e2ddcd", "painted", (L, 0, 0), "#a9a79d")
        for b in np.linspace(c0, c1, 5):
            f.beam((L-1.5, b, 8.6), (L+8, b, 9.1), .22, "#8d918e")
            f.beam((L+8, b, 9.1), (L-1.5, b, 10.3), .2, "#8d918e")
            f.beam((L+3, b, 8.9), (L+1, b, 10.1), .16, "#8d918e")
        for b in (c0, c1):
            f.beam((L+7.6, b, 0), (L+7.6, b, 9.1), .35, "#8d918e")
        for a in (-15, 15):
            f.quad([(a-10, s*(W+.05), 0), (a+10, s*(W+.05), 0), (a+10, s*(W+.05), 8.6), (a-10, s*(W+.05), 8.6)], dark, "stone", (a, 0, 4))
            f.beam((a-10, s*(W+.1), 9), (a+10, s*(W+.1), 9), .7, "#b8b7ae", "stone")
            f.beam((a, s*(W+.1), 0), (a, s*(W+.1), 8.6), .5, "#8b8c86", "stone")
    g.rail(f.xz(-L+2.2, -W+.2), f.xz(-L+2.2, W-.2), f.y+H, STEEL)
    for a, b in ((-L+7, -16), (-L+7, 9), (-6, -14), (4, -16)):
        parasol(f.sub(a, b, 0, H), 3.2)


def quay_hall(g, item):
    q = g.survey.points(item)
    f, long, deep = frame(g, item, (-300, -780))
    L, W, H = long/2, deep/2, float(item["height"])
    gable(f, L, W, H-1.4, H, WHITE, "#dcdfdf", "painted", .15)
    for a in np.arange(-L+1.5, L-.5, 1.5):
        for s in (-1, 1):
            f.beam((a, s*(W+.05), 0), (a, s*(W+.05), H-1.5), .13, "#dcdedd", "painted")
    for b in np.arange(-W+1.5, W-.5, 1.5):
        for s in (-1, 1):
            f.beam((s*(L+.05), b, 0), (s*(L+.05), b, H-1.5), .13, "#dcdedd", "painted")
    for s in (-1, 1):
        for a in (-7, 0, 7):
            f.box(a-1.1, a+1.1, s*(W+.12)-.1, s*(W+.12)+.1, H-6, H-3.8, "#3f4b50", "glass")
            f.beam((a, s*(W+.26), H-6), (a, s*(W+.26), H-3.8), .12, WHITE, "painted")
    f.box(-L-.2, -L-.08, -W+3, W-3, 3.4, H-4, "#e9e8e2")


def tank(g, item):
    """Cream drum weeping rust under a low red cone, caged ladder."""
    p = g.plan(item)
    c = np.asarray(p.centroid.coords)[0]
    r = math.sqrt(p.area/math.pi)
    f = Frame(g, c, (1, 0), g.ground(c))
    H = float(item["height"])-1
    n = 32
    for i in range(n):
        a = [(r*math.cos(2*math.pi*k/n), r*math.sin(2*math.pi*k/n)) for k in (i, i+1)]
        f.quad([(*a[0], -.4), (*a[1], -.4), (*a[1], H), (*a[0], H)], ("#b7a98c", "#a98f6c", "#bcae93", "#9d7a55")[(i*7+i//3) % 4], "painted", (0, 0, H/2))
        f.quad([(*a[0], H), (*a[1], H), (0, 0, H+1.1)], "#a3533a", "painted", (0, 0, 0))
        f.beam((*a[0], H+.05), (*a[1], H+.05), .22, "#8d4a35", "painted")
    g.lattice(f.xz(r+1.3, 0), f.u, 1.8, f.y, f.y+H+1, "#a7a69c", 2.2, .07)
    f.drum(0, 0, .6, H+.8, H+1.8, "#8d4a35", sides=8)


def white_tank(g, c, r, h):
    f = Frame(g, c, (1, 0), g.ground(c))
    f.drum(0, 0, r, -.4, h, "#e7e8e4", sides=28 if r > 8 else 16)
    ring = [(math.cos(k*math.pi/8)*(r-.2), math.sin(k*math.pi/8)*(r-.2)) for k in range(17)]
    for p, q in zip(ring, ring[1:]):
        f.beam((*p, h), (*p, h+1.1), .06, "#d6d8d4")
        f.beam((*p, h+1.1), (*q, h+1.1), .06, "#d6d8d4")
    f.drum(0, 0, .8, h, h+.6, "#d6d8d4", sides=8)
    for k in range(6):
        t = k*.16
        f.beam((r*math.cos(t)*1.03, r*math.sin(t)*1.03, h*k/6), (r*math.cos(t+.16)*1.03, r*math.sin(t+.16)*1.03, h*(k+1)/6), .5, "#c9ccc8", "metal", .15)


def barracks(g, item):
    poly = shp.orient_polygons(g.plan(item).simplify(.6))
    y = g.base(poly)
    h = float(item["height"])
    tall = h/7
    g.facade(poly, y-.4, y+tall*2, 2, 3.6, "#b98f5e", "#46535a", "#cfcac2", sill=.58, pier=.66, deep=.2)
    g.facade(poly, y+tall*2, y+h, 5, 3.6, "#dcbb87", "#46535a", "#cfcac2", sill=.56, pier=.66, deep=.2)
    rim = poly.difference(poly.buffer(-.35, join_style="mitre"))
    g.extrude(rim, y+h, y+h+1.1, "#d8b684", "stone", "#cfc3ad")
    c, u, v, long, deep = g.axes(poly)
    # Service cores above the parapet and terracotta strips at the corners.
    inner = poly.buffer(-4)
    for p in polygons(inner.buffer(-1.5).buffer(1)):
        b = np.asarray(p.minimum_rotated_rectangle.exterior.coords)[:4]
        for k in (0, 2):
            m = b[k]*.86+b[(k+2) % 4]*.14
            box = shp.Point(m).buffer(4.4, quad_segs=1).intersection(inner)
            if box.area > 12:
                g.extrude(box, y+h, y+h+3.2, "#d3b07c", "stone", "#cfcac2")
    pts = np.asarray(poly.exterior.coords)[:-1]
    for i, p in enumerate(pts):
        a, b = pts[i-1]-p, pts[(i+1) % len(pts)]-p
        if min(np.hypot(*a), np.hypot(*b)) > 9 and shp.contains_xy(poly, *(p+unit(a)+unit(b))):
            n = -(unit(a)+unit(b))*.12
            g.box(p+(unit(a)+unit(b))*.5+n, unit(a), 1.3, 1.3, y-.3, y+h+1.4, "#a8583b", "stone")
    for k in range(9):                      # chillers on the long wing
        m = np.asarray(inner.representative_point().coords)[0]+u*(k-4)*5.2
        if shp.contains_xy(inner, *m):
            g.box(m, u, 3.6, 2.4, y+h, y+h+2.1, "#b7bab7", "metal")


def cafe(g, item):
    """Corner building at T3: rust metal roof on deep eaves, block walls."""
    poly = g.plan(item)
    f, long, deep = frame(g, item)
    y = g.base(poly)
    f.y = y
    L, W = long/2, deep/2
    for c, l, r in ((-L*.62, L*.36, 5.2), (L*.34, L*.62, 6.2)):
        s = f.sub(c, 0)
        s.box(-l, l, -W+.8, W-.8, -.4, 3.5, "#ab8467", "stone")
        for h in np.arange(.5, 3.4, .6):
            for b in (-W+.77, W-.77):
                s.beam((-l, b, h), (l, b, h), .05, "#8a6a52", "stone")
        hipped(s, l, W-.8, 3.3, r, "#b5452f", 1.5, "#6d5a4c")
        for a in np.arange(-l-1, l+1, 1.3):          # raised seams
            t = min(1, max(0, (l+1.5-abs(a))/(W+.7)))
            for q in (-1, 1):
                s.beam((a, q*(W+.7), 3.36), (a, q*(W+.7)*(1-t), 3.36+(r-3.3)*t), .1, "#9c3a28", "painted")
        for a in np.arange(-l+2, l-1, 3.4):
            for q in (-1, 1):
                s.box(a-.6, a+.6, q*(W-.78)-.06, q*(W-.78)+.06, 1.5, 2.5, "#25292b", "glass")
        for a in (-l*.3, l*.3):
            s.drum(a, 1, .55, r-1.2, r+.7, "#9ea3a4", "metal", 10)
            s.drum(a, 1, .8, r+.7, r+.9, "#b7bbbb", "metal", 10)


def pavilion(g, item):
    f, long, deep = frame(g, item)
    L, W = long/2, deep/2
    hipped(f, L-.8, W-.8, 2.9, float(item["height"])+.2, "#b0563a", 1.2, "#7d5a45")
    for a in (-L+.9, L-.9):
        for b in (-W+.9, W-.9):
            f.box(a-.35, a+.35, b-.35, b+.35, -.3, 2.95, "#b89c7a", "stone")
    f.box(-L+.9, L-.9, W-1.2, W-.8, -.3, 1.1, "#b89c7a", "stone")
    f.box(-L*.3, L*.3, -1.2, 1.4, -.3, 2.6, "#a78a69", "stone")
    f.box(-L*.45, L*.45, -W+1.6, -W+2.1, .4, .5, "#6d5a48")


def watch_tower(g, item):
    p = np.asarray(g.plan(item).centroid.coords)[0]
    f = Frame(g, p, (1, 0), g.ground(p))
    f.drum(0, 0, 1.65, -.4, 8.4, "#c08a68", "stone", 8)
    f.drum(0, 0, 1.9, 0, 1.1, "#a5745a", "stone", 8)
    f.drum(0, 0, 3.1, 8.2, 8.5, "#a9735a", "stone", 8)
    f.drum(0, 0, 2.2, 8.5, 9.5, "#b98f72", "stone", 8)
    f.drum(0, 0, 2.15, 9.5, 11.1, "#26333a", "glass", 8)
    f.drum(0, 0, 3.4, 11.1, 11.25, "#8d3f2b", "painted", 8)
    f.drum(0, 0, 3.4, 11.25, 13., "#9c4a31", "painted", 8, .1)
    pts = [(3*math.cos(k*math.pi/4), 3*math.sin(k*math.pi/4)) for k in range(9)]
    for a, b in zip(pts, pts[1:]):
        f.rail(a, b, 8.5, "#7c4a38", 1.1, 2.4)


def store(g, name, eave, ridge, doors=True, panes=0):
    item = one(g, name)
    f, long, deep = frame(g, item)
    L, W = long/2, deep/2
    c = item["colours"]
    gable(f, L, W, eave, ridge, c["wall"], c["roof"], over=.4)
    k = (ridge-eave)/W
    n = max(2, round(long/9))
    for i in range(n):
        a = -L+long*(i+.5)/n
        for s in (-1, 1):
            if doors and (i+s) % 2:
                f.box(a-2, a+2, s*(W+.06)-.05, s*(W+.06)+.05, 0, 4.2, "#9b9485")
            f.box(a-1.4, a+1.4, s*(W+.06)-.05, s*(W+.06)+.05, eave-2, eave-.8, "#4b575c", "glass")
        if panes and i % max(1, n//panes) == 0:
            for s in (-1, 1):
                b0, b1 = W*.35, W*.6
                f.quad([(a-1, s*b0, ridge-k*b0+.06), (a+1, s*b0, ridge-k*b0+.06), (a+1, s*b1, ridge-k*b1+.06), (a-1, s*b1, ridge-k*b1+.06)], "#d8d8d0", "painted", (a, 0, 0))


def white_hall(g, item):
    """Cream block with full height crimson bays along the course."""
    q = g.survey.points(item)
    f, long, deep = frame(g, item)
    f.y = float(np.median([g.ground(p) for p in q]))
    L, W, H = long/2, deep/2-1, float(item["height"])
    red = "#ab1f36"
    f.box(-L, L, -W, W, -.5, H, "#e2dccd", "stone", "#d3d1c9")
    f.box(-L, L, -W-.04, W+.04, 0, 1.2, "#b9b2a3", "stone", False)
    for a in np.arange(-L+4, L-2, 4.4):
        f.beam((a, -W-.03, 1.2), (a, -W-.03, H), .1, "#cfc8b8", "stone")
    ends = f.sub(0, 0)
    west = -1 if f.xz(-L, 0)[0] < f.xz(L, 0)[0] else 1
    for k in range(4):
        a = west*(L-3.5-k*(long-7)/4)
        f.box(a-3.5, a+3.5, -W-1.6, -W+.5, -.5, H+.7, red, "painted")
        for o in np.arange(-3, 3.1, 1):
            f.beam((a+o, -W-1.64, 0), (a+o, -W-1.64, H+.6), .09, "#8d1a2d", "painted")
    e = -west*L
    f.box(min(e, e-west*1.4), max(e, e-west*1.4), -W, W, -.5, H+.7, red, "painted")
    f.box(-L, L, -W, -W+.4, H, H+.7, "#e2dccd", "stone")
    f.box(-L, L, W-.4, W, H, H+.7, "#e2dccd", "stone")
    for a in np.arange(-L+9, L-8, 7.6):
        f.box(a, a+4.4, -3, 1.2, H, H+3.4, "#c4c7c4", "metal")
        f.drum(a+2.2, -.9, 1.3, H+3.4, H+3.9, "#888d8d", "metal", 8)


def runway_hangar(g, item):
    f, long, deep = frame(g, item)
    L, W, H = long/2, deep/2, 14.
    gable(f, L, W, H-1.8, H, "#ddd9cf", "#ecece8", over=.3)
    # Folding doors on the side of the runway road, brown posts at the ends.
    front = -W-.06
    n = 12
    for i in range(n):
        a = -L+4+(long-8)*i/n
        o = .12*(i % 2)
        f.box(a, a+(long-8)/n, front-.3-o, front-.1-o, 0, 10.4, "#e4e1d8" if i % 2 else "#d5d1c7")
        f.box(a+.8, a+(long-8)/n-.8, front-.34-o, front-.3-o, 6.2, 8.2, "#66757a", "glass")
    f.box(-L+3, L-3, front-.7, front, 10.4, 11.3, "#a7a59c", "stone", under=True)
    for a in (-L+1.6, L-1.6):
        f.box(a-1.5, a+1.5, front-.9, front+.3, -.4, H-1.5, "#6d2b26", "painted")
    for a in np.arange(-L+8, L-6, 9):
        f.box(a, a+1.4, W+.02, W+.1, 6, 7.4, "#5a686d", "glass")


def new_hangar(g, item):
    """Finished look assumed: door hall to the apron, white end blocks."""
    ab = np.array([(-1062, 18), (-1082, 62), (-985, 125), (-917, 148), (-897, 108), (-1040, 22)], float)
    base = Frame(g, (-985., -66.), (142., -78.), 0)
    f = Frame(g, base.c, base.u, g.ground(base.c))
    f.box(-60, 72, -6, 34, -.5, 13, "#dcdcd6", "painted", "#bfc6ca")
    f.box(-60, 72, -8, -5.9, 11.4, 15.2, "#c9ced3", "metal", under=True)
    f.quad([(-60, -6, 15.2), (72, -6, 15.2), (72, 34, 13.2), (-60, 34, 13.2)], "#b8c2c9", "metal", (0, 0, 0))
    for s in (-60, 72):
        f.quad([(s, -6, 13), (s, 34, 13), (s, 34, 13.2), (s, -6, 15.2)], "#c9ced3", "metal", (0, 10, 13))
    for i in range(16):
        a = -58+i*8.05
        o = .14*(i % 2)
        f.box(a, a+7.9, 34.1+o, 34.4+o, 0, 11, "#b9bfc1" if i % 2 else "#aeb5b8", "metal")
    front = 34.5
    f.box(-60, 72, 34, 35.2, 11, 12.2, "#8f979b", "metal", under=True)
    for a0, a1, h in ((-78, -60, 16), (72, 88, 16)):
        f.box(a0, a1, -8, 30, -.5, h, "#eeeeea", "painted", "#d9dad6")
        for h0 in (3, 7.4, 11.8):
            for a in np.arange(a0+1.5, a1-2, 3.2):
                f.quad([(a, 30.05, h0), (a+2, 30.05, h0), (a+2, 30.05, h0+1.7), (a, 30.05, h0+1.7)], "#46545b", "glass", (a, 0, h0))
    f.box(-60, -20, -20, -6, -.5, 9, "#e3e2dc", "stone", "#cfd0cc")


def control_tower(g, pts):
    """North Island tower, west of the taxiway: cream shaft, flared dark cab."""
    c = np.asarray(pts, float)
    f = Frame(g, c, (.78, -.62), g.ground(c))
    f.box(-3.6, 3.6, -3.6, 3.6, -.5, 25, "#d8cbb2", "stone")
    for s in (-1, 1):
        for h in range(5):
            f.quad([(-1, s*3.65, 3+h*4.4), (1, s*3.65, 3+h*4.4), (1, s*3.65, 5+h*4.4), (-1, s*3.65, 5+h*4.4)], "#4a565b", "glass", (0, 0, 4))
            f.quad([(s*3.65, -1, 3+h*4.4), (s*3.65, 1, 3+h*4.4), (s*3.65, 1, 5+h*4.4), (s*3.65, -1, 5+h*4.4)], "#4a565b", "glass", (0, 0, 4))
    f.drum(0, 0, 5.4, 24.4, 25.6, "#b7ab95", "stone", 8, 5.9)
    f.drum(0, 0, 4.7, 25.6, 26.8, "#d8cbb2", "stone", 8)
    f.drum(0, 0, 4.5, 26.8, 30, "#233038", "glass", 8, 5.3)
    f.drum(0, 0, 5.8, 30, 30.9, "#54595a", "stone", 8)
    pts = [(5.7*math.cos(k*math.pi/4), 5.7*math.sin(k*math.pi/4)) for k in range(9)]
    for a, b in zip(pts, pts[1:]):
        f.rail(a, b, 25.6, "#8f9290", 1.1, 3)
    for a, h in ((-2, 5), (1.5, 7), (2.6, 4)):
        f.beam((a, 0, 30.9), (a, 0, 30.9+h), .12, "#c9ccc8")
    f.box(-16, 16, 3.6, 15, -.5, 7.6, "#d3c6ad", "stone", "#cbc8be")
    f.box(3.6, 20, -9, 3.6, -.5, 4.6, "#d3c6ad", "stone", "#cbc8be")


def pier(g, item, water):
    q = g.survey.points(item)
    a, b = (q[0]+q[3])/2, (q[1]+q[2])/2
    f = Frame(g, a, b-a, water)
    L, W = np.hypot(*(b-a)), 7.5
    top = max(2.2, g.ground(a)-water+.12)
    f.box(-1, L, -W, W, top-.9, top, "#9b958b", "stone", "#aaa69d", True)
    f.box(L-14, L, W, W+14, top-.9, top, "#9b958b", "stone", "#aaa69d", True)
    for s in np.arange(6, L, 8):
        for o in (-W+1, 0, W-1):
            f.drum(s, o, .38, -4, top-.8, "#7f7a70", "stone", 8)
        f.box(s-.6, s+.6, -W, W, top-1.6, top-.8, "#8d887e", "stone", under=True)
    for p, r in (((1, -W+.2), (L, -W+.2)), ((1, W-.2), (L-14, W-.2)), ((L-.2, -W), (L-.2, W+14))):
        f.rail(p, r, top, "#8b9092", 1.1, 3)


# -- event structures --------------------------------------------------------
def pagoda(f, w=2.5, tint="#f3f3f0", eave=2.4):
    """White peaked tent of side 2w standing on the frame."""
    for s in (-1, 1):
        for t in (-1, 1):
            f.beam((s*(w-.08), t*(w-.08), 0), (s*(w-.08), t*(w-.08), eave), .1, "#d3d6d5")
    c = [(-w, -w), (w, -w), (w, w), (-w, w)]
    for i in range(4):
        p, q = c[i], c[(i+1) % 4]
        k = .34
        P, Q = (p[0]*k, p[1]*k), (q[0]*k, q[1]*k)
        f.quad([(*p, eave), (*q, eave), (*Q, eave+.95), (*P, eave+.95)], tint, "painted", (0, 0, 0), "#d9dad8")
        f.quad([(*P, eave+.95), (*Q, eave+.95), (0, 0, eave+2.3)], tint, "painted", (0, 0, 0))
        f.quad([(*p, eave-.32), (*q, eave-.32), (*q, eave), (*p, eave)], tint, "painted", (0, 0, eave), True)


def parasol(f, w=2.8, tint="#f4f3ee", h=2.6):
    r = w/2
    c = [(-r, -r), (r, -r), (r, r), (-r, r)]
    f.beam((0, 0, 0), (0, 0, h+.5), .07, "#a9adac")
    for i in range(4):
        f.quad([(*c[i], h-.1), (*c[(i+1) % 4], h-.1), (0, 0, h+.55)], tint, "painted", (0, 0, 0), "#d2d1cb")


def strip_deck(g, A, B, y, h, floor="#8f8a80", skirt=BLACK):
    """Raised floor over a strip with its black skirt."""
    m = g.m["painted"]
    for i in range(len(A)-1):
        g.m["stone"].quad((*A[i], y+h), (*B[i], y+h), (*B[i+1], y+h), (*A[i+1], y+h), floor)
        low = min(g.ground(A[i]), g.ground(B[i]))-.3
        m.face(A[i], A[i+1], low, y+h, skirt)
        m.face(B[i+1], B[i], low, y+h, skirt)
    m.face(B[0], A[0], y-.4, y+h, skirt)
    m.face(A[-1], B[-1], y-.4, y+h, skirt)


def tented(g, A, B, eave, rise, tint="#f4f4f1", ridge=.5, valance=.38, post=True, floor=0., over=.35):
    """White clear span roof over a strip, seamed at every bay."""
    m = g.m["painted"]
    A, B = np.asarray(A), np.asarray(B)
    out = np.array([unit(a-b) for a, b in zip(A, B)])
    P, Q, R = A+out*over, B-out*over, A+(B-A)*ridge
    n = len(A)
    for i in range(n-1):
        for a, b, c, d in (((*P[i], eave), (*R[i], eave+rise), (*R[i+1], eave+rise), (*P[i+1], eave)),
                           ((*R[i], eave+rise), (*Q[i], eave), (*Q[i+1], eave), (*R[i+1], eave+rise))):
            m.quad(a, b, c, d, tint)
            m.quad(d, c, b, a, "#d4d5d2")
        if valance:
            m.face(P[i], P[i+1], eave-valance, eave, tint)
            m.face(P[i+1], P[i], eave-valance, eave, "#d4d5d2")
            m.face(Q[i+1], Q[i], eave-valance, eave, tint)
    for i in range(n):
        g.beam((*P[i], eave+.03), (*R[i], eave+rise+.03), .1, "#dcdedd", "painted")
        g.beam((*R[i], eave+rise+.03), (*Q[i], eave+.03), .1, "#dcdedd", "painted")
        if post:
            for p in (A[i]-out[i]*.15, B[i]+out[i]*.15):
                g.beam((*p, floor), (*p, eave), .13, "#e4e6e4", "painted")
    for i, flip in ((0, False), (n-1, True)):
        t = [(*P[i], eave), (*R[i], eave+rise), (*Q[i], eave)]
        for k in (t, t[::-1]):
            m.add(k, (0, 1, 2), "#e9e9e6")


def suite(g, item, turf=False):
    """Long hospitality deck under a white roof, lounge and garden behind."""
    front, rear = sides(g, item)
    A, B = bays(front, rear, 5.4)
    y = float(np.median([g.ground(p) for p in A]))
    dy = 1.35
    strip_deck(g, A, B, y, dy)
    eave = y+float(item["height"])-1.25
    tented(g, A, B, eave, 1.2, floor=y+dy)
    m = g.m["painted"]
    for i in range(len(A)-1):
        t, o = unit(A[i+1]-A[i]), unit(B[i]-A[i])
        size = np.hypot(*(A[i+1]-A[i]))
        g.rail(A[i]+o*.12, A[i+1]+o*.12, y+dy, "#b7bcbd", 1.1, 1.9)
        f = Frame(g, (A[i]+A[i+1])/2, t, y+dy)
        f.box(-1.9, .1, 2.5, 3.3, 0, .72, "#232427")
        f.box(-1.9, .1, 3.1, 3.4, .72, 1.05, "#232427")
        f.box(.9, 1.6, 1., 1.7, .98, 1.05, "#efefec")
        f.beam((1.25, 1.35, 0), (1.25, 1.35, 1.), .09, "#8d9293")
        if i % 3 == 1:
            f.box(-size/2+.4, size/2-.4, 6.1, 6.8, 0, 1.15, "#efefec")
        w = np.hypot(*(B[i]-A[i]))
        if i % 3 == 0:                      # printed end and back panels
            m.face(B[i+1]-o*.1, B[i]-o*.1, y+dy, eave, "#e9e9e6")
            m.face(B[i]-o*.12, B[i+1]-o*.12, y+dy, eave, "#d9dad8")
        else:
            g.rail(B[i]-o*.15, B[i+1]-o*.15, y+dy, "#b7bcbd", 1.1, 2.7)
        if turf:
            G = Frame(g, B[i]+(B[i+1]-B[i])/2, t, 0)
            for r in range(2):
                for a in (-1.4, 1.4):
                    p = G.xz(a, 2.2+r*3.1)
                    if g.free(p, 1.8):
                        parasol(Frame(g, p, t, g.ground(p)), 2.5, "#f4f3ee" if (i*3+r) % 7 else "#c23a35")
    for i in range(1, len(A)-1, 5):         # steps at the back
        o = unit(B[i]-A[i])
        f = Frame(g, B[i], unit(B[i]-B[i-1]), y)
        for k in range(5):
            f.box(-1.1, 1.1, .02+k*.3, .32+k*.3, -.2, dy*(5-k)/6, "#6f7476", "metal")


def lawn_strip(g, item, deep=10):
    """Artificial turf behind a suite, laid a hand above the apron."""
    front, rear = sides(g, item)
    A, B = bays(front, rear, 8)
    for i in range(len(A)-1):
        o, o2 = unit(B[i]-A[i]), unit(B[i+1]-A[i+1])
        q = [B[i]+o*1.9, B[i+1]+o2*1.9, B[i+1]+o2*deep, B[i]+o*deep]
        if g.keep.intersects(shp.Polygon(q).buffer(.5)):
            continue
        top = max(g.ground(p) for p in q)+.07
        g.m["stone"].quad(*[(*p, top) for p in (q[0], q[3], q[2], q[1])], "#4e9a45")


def double_suite(g, item):
    front, rear = sides(g, item)
    A, B = bays(front, rear, 5.2)
    y = float(np.median([g.ground(p) for p in A]))
    strip_deck(g, A, B, y, .5)
    mid, m = y+4., g.m["painted"]
    M = A+(B-A)*.42
    for i in range(len(A)-1):
        t, o = unit(A[i+1]-A[i]), unit(B[i]-A[i])
        g.m["stone"].quad((*A[i], mid), (*B[i], mid), (*B[i+1], mid), (*A[i+1], mid), "#77736b")
        g.m["stone"].quad((*A[i+1], mid-.4), (*B[i+1], mid-.4), (*B[i], mid-.4), (*A[i], mid-.4), "#3a3c3f")
        m.face(A[i], A[i+1], mid-.4, mid+1.1, BLACK)
        m.face(A[i+1], A[i], mid, mid+1.1, "#303236")
        m.face(B[i+1], B[i], mid-.4, mid+1.1, BLACK)
        m.face(B[i+1]-o*.3, B[i]-o*.3, y+.5, mid-.4, "#2a2c30")
        m.face(B[i]-o*.32, B[i+1]-o*.32, y+.5, mid-.4, "#3c3f43")
        f = Frame(g, (A[i]+A[i+1])/2, t, y)
        f.box(-1.9, 1.9, 5, 5.8, .5, 1.6, "#e9e9e6")
        f.box(-1.4, -.5, 1.4, 2.3, .5, 1.45, "#3a3c3f")
        parasol(Frame(g, f.xz(-1.2, 2.6), t, mid), 2.6)
        parasol(Frame(g, f.xz(1.5, 2.6), t, mid), 2.6)
        g.rail(A[i]+o*.1, A[i+1]+o*.1, y+.5, "#9aa1a3", 1.1, 1.8)
    for p in np.vstack((A, B)):
        g.beam((*p, y), (*p, mid), .2, "#3a3c3f")
    tented(g, M, B, mid+2.9, 1.2, floor=mid)


def covered_stand(g):
    """Roof bodies, lounge and gables round the seats of the main stand."""
    item = one(g, "Frontstretch covered stand")
    front, rear = sides(g, item)
    A, B = bays(front, rear, 5.2)
    y = float(np.median([g.ground(p) for p in A]))
    m = g.m["painted"]
    L = np.r_[0, np.cumsum(np.hypot(*np.diff(A, axis=0).T))]
    west = 0 if A[0][0] < A[-1][0] else 1
    cut = int(np.argmin(abs((L if not west else L[-1]-L)-33)))
    west_part = (slice(0, cut+1), slice(cut, None))
    for part in west_part:
        a, b = A[part], B[part]
        flat = L[-1]*.4 > np.hypot(*(a[-1]-a[0]))
        eave, rise = (9.3, 1.7) if flat else (9.7, 3.6)
        tented(g, a, b, y+eave, rise, ridge=.5, valance=.5, floor=y-.2, over=.9)
        for e, s in ((0, 1), (-1, -1)):     # navy gables with a gold sweep
            p, q = a[e], b[e]
            c = (p+q)/2
            for k in range(2):
                tri = [(*p, y+eave-.1), (*c, y+eave+rise-.3), (*q, y+eave-.1)]
                m.add(tri if k else tri[::-1], (0, 1, 2), NAVY)
            u = unit(q-p)
            o = np.array([-u[1], u[0]])
            if s*((b[0]+a[0])/2-(b[-1]+a[-1])/2)@o < 0:
                o = -o
            g.sign("CORONADO", *( (p+u*3.4+o*.12, q-u*3.4+o*.12) if ((q-p)[0]*o[1]-(q-p)[1]*o[0]) < 0 else (q-u*3.4+o*.12, p+u*3.4+o*.12)), y+eave-.05, y+eave+rise*.42, NAVY, GOLD)
    # Lounge in the rear third: glazed upper floor over a skirted store.
    D = np.hypot(*(B[0]-A[0]))
    C = A+(B-A)*.70
    lo, hi = y+5.1, y+9.3
    for i in range(len(A)-1):
        o = unit(B[i]-A[i])
        m.face(B[i+1], B[i], y-.4, lo, NAVY if i % 4 else "#2b2e33")
        g.m["glass"].face(B[i+1]-o*.12, B[i]-o*.12, lo, hi, "#33424b")
        g.m["glass"].face(C[i], C[i+1], lo+.9, hi, "#3d4c55")
        m.face(C[i], C[i+1], lo-2., lo+.9, "#e3e5e3")
        g.m["stone"].quad((*C[i], lo), (*B[i], lo), (*B[i+1], lo), (*C[i+1], lo), "#6e6a63")
        for t in (0, .5):
            p = B[i]+(B[i+1]-B[i])*t
            g.beam((*p, lo), (*p, hi), .14, "#eceeec", "painted")
            p = C[i]+(C[i+1]-C[i])*t-o*.06
            g.beam((*p, lo+.9), (*p, hi), .12, "#eceeec", "painted")
        g.beam((*B[i], lo), (*B[i+1], lo), .35, "#eceeec", "painted")
        g.beam((*(C[i]-o*.06), lo+.9), (*(C[i+1]-o*.06), lo+.9), .14, "#eceeec", "painted")
    for e in (0, -1):                       # glazed gable end of the lounge
        for k in range(2):
            p, q = (C[e], B[e]) if k else (B[e], C[e])
            g.m["glass"].face(p, q, lo, hi+.4, "#33424b")
            m.face(p, q, y-.4, lo, NAVY)
        for t in np.linspace(0, 1, 5):
            p = C[e]+(B[e]-C[e])*t
            g.beam((*p, lo), (*p, hi+.4), .2, "#eceeec", "painted")
    # Black skirt under the front row.
    for i in range(len(A)-1):
        m.face(A[i], A[i+1], y-.4, y+1.4, BLACK)


def camera_tower(g, item):
    f, long, deep = frame(g, item)
    L, W, H = long/2, deep/2, float(item["height"])
    for a in (-L+.2, L-.2):
        for b in (-W+.2, W-.2):
            f.beam((a, b, -.3), (a, b, H+1.1), .14, STEEL)
    for h in np.arange(3.4, H, 3.4):
        for b in (-W+.2, W-.2):
            f.beam((-L+.2, b, h), (L-.2, b, h), .1, STEEL)
    for k in range(5):                      # zigzag stair on the open side
        a0, a1 = (-L+1, L-1) if k % 2 else (L-1, -L+1)
        f.beam((a0, W-1, k*3.4), (a1, W-1, (k+1)*3.4), .9, "#9aa1a3", "metal", .15)
        f.beam((a0, W-.5, k*3.4+1), (a1, W-.5, (k+1)*3.4+1), .06, STEEL)
    f.box(-L, L, -W, W, H-.15, H, "#8f9596", "metal", under=True)
    for p, q in (((-L, -W), (L, -W)), ((L, -W), (L, W)), ((L, W), (-L, W)), ((-L, W), (-L, -W))):
        f.rail(p, q, H, STEEL)
    f.box(-L-.1, L+.1, -W-.12, -W, 2., H, NAVY, under=True)
    for s in (-1, 1):
        f.box(s*(L+.06)-.06, s*(L+.06)+.06, -W, W-1.4, 2., H, NAVY, under=True)
        e = s*(L+.14)
        ends = (f.xz(e, W-2), f.xz(e, -W+.6)) if s > 0 else (f.xz(e, -W+.6), f.xz(e, W-2))
        for text, h, tall, ink in (("CORONADO", 11.6, 1.5, WHITE), ("SAN DIEGO", 9.3, 1.5, GOLD), ("JUNE 2026", 7.2, 1.2, WHITE)):
            g.sign(text, ends[1], ends[0], f.y+h, f.y+h+tall, NAVY, ink)
    for text, h, tall, ink in (("CORONADO", 11.6, 1.6, WHITE), ("SAN DIEGO", 9.2, 1.6, GOLD), ("JUNE 2026", 7., 1.3, WHITE)):
        g.sign(text, f.xz(L-.5, -W-.16), f.xz(-L+.5, -W-.16), f.y+h, f.y+h+tall, NAVY, ink)
    for a in (-1.5, 1.2):                   # cameras with their operators' hides
        f.box(a, a+.9, -W+.6, -W+1.6, H, H+1.5, "#26282b")


def flag_stand(g, item):
    f, long, deep = frame(g, item)
    y = 2.6
    f.box(-1.5, 1.5, -.95, .95, y-.15, y, "#9aa1a3", "metal", under=True)
    f.box(-1.55, 1.55, -1.02, -.96, y, y+1.05, "#2454a6", under=True)
    for s in (-1.5, 1.5):
        f.box(s-.03, s+.03, -.96, .5, y, y+1.05, "#2454a6", under=True)
        for b in (-.9, .9):
            f.beam((s*.95, b, -.2), (s*.95, b, y-.1), .11, "#c6cbcc")
        f.beam((s*.95, -.9, 0), (s*.95, .9, y-.2), .07, "#c6cbcc")
    f.rail((-1.5, .95), (.7, .95), y, "#dfe2e1")
    for o in (-.3, .3):
        f.beam((1.1+o*.8, 2.1, 0), (1.1+o*.8, 1., y+1), .07, "#c6cbcc")
    for k in range(7):
        f.beam((.86, 2.1-k*.15, .35+k*.35), (1.34, 2.1-k*.15, .35+k*.35), .05, "#c6cbcc")
    f.beam((-1.2, -.6, y), (-1.2, -.6, y+3), .06, "#dfe2e1")
    for i in range(4):
        for j in range(3):
            f.quad([(-1.17+i*.3, -.6, y+2.1+j*.3), (-.87+i*.3, -.6, y+2.1+j*.3), (-.87+i*.3, -.6, y+2.4+j*.3), (-1.17+i*.3, -.6, y+2.4+j*.3)], "#111214" if (i+j) % 2 else "#f4f4f2", two=True)


def crews(g, item):
    """41 stalls: pit box with its bent awning, tyres, board over the wall."""
    front, rear = sides(g, item)
    A, B = shp.LineString(front), shp.LineString(rear)
    n = 43                                  # stalls and the two empty places
    tones = ("#b7262b", "#1f4fa0", "#e2b32f", "#e8e8e4", "#1b1c1f", "#2f8f4e", "#d9682a", "#5b2f86", "#6aa6d8")
    number = 0
    for k in range(n):
        if k in (7, 33):
            continue
        number += 1
        t = (k+.5)/n
        a, b = (np.asarray(e.interpolate(t, True).coords)[0] for e in (A, B))
        d = np.asarray(A.interpolate(min(1, t+.01), True).coords)[0]-np.asarray(A.interpolate(max(0, t-.01), True).coords)[0]
        u = unit(d)
        if np.array([-u[1], u[0]])@(b-a) < 0:
            u = -u
        f = Frame(g, a, u, g.ground(a))
        tone = tones[(k*5+2) % 9]
        r = min(3.2, np.hypot(*(b-a))+.6)
        f.box(-1.8, 1.8, .7, 2.3, .15, 2.2, "#17181b")
        f.box(-1.83, 1.83, .66, .7, .9, 1.7, tone, under=True)
        f.box(-1.8, 1.8, .6, 2.4, 2.2, 2.32, "#8d9293", "metal", under=True)
        for s in (-1.5, 1.5):
            f.beam((s, .9, 0), (s, .9, .2), .3, "#0f1011", "stone")
        for s in (-1.1, 0, 1.1):            # stools of the crew chief's bench
            f.box(s-.28, s+.28, 1.2, 1.7, 2.75, 2.85, "#2b2d30", under=True)
            f.beam((s, 1.45, 2.3), (s, 1.45, 2.75), .08, "#8d9293")
        f.rail((-1.7, 2.3), (1.7, 2.3), 2.3, "#8d9293", .9, 1.7)
        arch = [(-.9, 4.1), (-.1, 4.62), (1.1, 4.85), (2.3, 4.7), (3., 4.35)]
        cloth = ("#232427", "#26282b", "#1d1e21", tone, "#2b2d31")[k % 5]
        for (b0, h0), (b1, h1) in zip(arch, arch[1:]):
            f.quad([(-2.3, b0, h0), (2.3, b0, h0), (2.3, b1, h1), (-2.3, b1, h1)], cloth, "painted", (0, 1, 0), "#36383b")
        for s in (-1.75, 1.75):
            f.beam((s, 2.2, 2.3), (s, 1.4, 4.75), .09, "#8d9293")
        for s, h in ((-3.1, 4), (-3.9, 4), (3., 3)):
            f.drum(s, 1.4, .36, 0, h*.3, "#151617", "stone", 8)
            f.drum(s, 1.4, .17, h*.3, h*.3+.02, "#c9a52e" if k % 2 else "#c3c7c8", "metal", 6)
        f.box(2.5, 2.9, 1.9, 2.3, 0, .95, "#c9372f")
        f.box(3.3, 3.7, 1.9, 2.3, 0, .95, "#c9372f")
        # Board: pole anchored on the box, sign above the stall.
        pole = "#e2c22f" if k % 3 else "#26282b"
        f.beam((2., 1., 2.3), (2.3, -3.9, 3.7), .08, pole)
        f.beam((-2.05, .9, 0), (-2.05, .9, 7.2 if k % 4 == 0 else 5.6), .07, "#26282b")
        f.box(1.75, 2.85, -4.02, -3.92, 3.35, 4.35, ("#101113", "#f1f1ee")[k % 2], under=True)
        word = str((number*37) % 99+1)
        w = (len(word)*1.35-.35)*.42
        ink = tone if tone not in ("#1b1c1f", "#e8e8e4") else "#e2862a"
        f.text(word, 2.3+w/2, -4.06, 3.52, .67, (-1, 0, 0), ink, .22, out=(0, -1, 0))
        f.text(word, 2.3-w/2, -3.88, 3.52, .67, (1, 0, 0), ink, .22, out=(0, 1, 0))
        if k % 6 == 3:
            f.box(-2.05, -1.0, .88, .92, 6.0 if k % 4 == 0 else 4.9, 6.7 if k % 4 == 0 else 5.5, tone, under=True)


def cabins(g, item):
    f, long, deep = frame(g, item)
    n = int(long//2.6)
    for i in range(n):
        a = -long/2+(i+.5)*long/n
        if i % 5 < 3:
            f.box(a-.6, a+.6, -deep/2+.6, -deep/2+1.8, 0, 2.2, "#3a5f8e" if i % 2 else "#8b8f93")
            f.box(a-.62, a+.62, -deep/2+.58, -deep/2+1.82, 2.2, 2.35, "#dfe1df")
    for a in (-long/4, long/4):
        s = f.sub(a, deep/2-1.8)
        s.box(-3.1, 3.1, -1.25, 1.25, .1, 2.8, "#e2e4e3")
        for o in (-1.6, 1.6):
            s.box(o-.45, o+.45, -1.3, -1.26, .3, 2.3, "#8b8f93")
    f.box(-long/2, long/2, deep/2-.05, deep/2+.02, 0, 1.9, BLACK)


def hauler(f, tint, stripe=None, cab=False):
    """Race transporter, rear at a=0, running forward along a."""
    f.box(0, 14.6, -1.3, 1.3, 1.1, 4.1, tint, under=True)
    f.box(1, 14.6, -1.2, 1.2, .5, 1.1, "#2a2c2f")
    if stripe:
        for s in (-1.33, 1.33):
            f.box(.4, 14.2, s-.02, s+.02, 1.6, 2.5, stripe)
    for a in (2.2, 3.6):
        f.beam((a, -1.25, .5), (a, 1.25, .5), .95, "#141516", "stone")
    if cab:
        f.box(14.9, 19.6, -1.25, 1.25, .8, 3.5, tint if tint != "#efefec" else (stripe or tint))
        f.box(19.6, 20.9, -1.1, 1.1, .7, 2., tint)
        f.box(19.58, 19.63, -1., 1., 2.1, 3.1, "#26323a", "glass")
        for a in (15.7, 16.9, 20.2):
            f.beam((a, -1.25, .5), (a, 1.25, .5), .95, "#141516", "stone")


HAULERS = ("#efefec", "#1b1c1f", "#1f3f86", "#efefec", "#b3262c", "#25272b", "#efefec", "#d9a12a", "#2a6b8f", "#1b1c1f", "#d8d9d6")


def garages(g, item, cup=False):
    """Rows of work awnings with a transporter behind each."""
    f, long, deep = frame(g, item, np.asarray(g.site.frames[0, :2]))
    n = int((long-2)//(4.4 if cup else 4.1))
    for i in range(n):
        a = -long/2+1.2+(i+.5)*(long-2.4)/n
        tint, stripe = HAULERS[(i*7+3*cup) % 11], HAULERS[(i*4+1) % 11]
        rows = ((-1, 1),) if not cup else ((-1, 1),)
        s = f.sub(a, -deep/2+7.2, 90)
        hauler(s.sub(0, 0), tint, stripe, True)
        s.box(-6.6, -.2, -1.95, 1.95, 2.95, 3.05, "#f1f1ee", under=True)
        s.box(-6.7, -6.6, -1.95, 1.95, 2.6, 3.1, "#f1f1ee" if i % 3 else stripe, under=True)
        for o in (-1.9, 1.9):
            s.beam((-6.6, o, 0), (-6.6, o, 2.95), .08, "#c6cbcb")
        s.box(-5.4, -4.3, -1.2, 1.2, 0, 1., "#26282b" if i % 2 else "#a4252a")
        if i % 3 == 1:                      # car on stands under the awning
            s.body([(-4, .9, .3, .8), (-2.4, .95, .3, 1.25), (-.6, .9, .3, .85)], stripe)


def big_tent(g, item, eave, rise, entrance=False):
    f, long, deep = frame(g, item)
    n = max(3, round(long/5))
    A = [f.xz(-long/2+long*i/n, -deep/2) for i in range(n+1)]
    B = [f.xz(-long/2+long*i/n, deep/2) for i in range(n+1)]
    tented(g, A, B, f.y+eave, rise, floor=f.y, over=.05)
    m = g.m["painted"]
    for i in range(n):
        if entrance or i % 2:
            m.face(A[i], A[i+1], f.y, f.y+eave, "#f0f0ee")
            m.face(B[i+1], B[i], f.y, f.y+eave, "#f0f0ee")
            m.face(A[i+1], A[i], f.y, f.y+eave, "#d9dad8")
            m.face(B[i], B[i+1], f.y, f.y+eave, "#d9dad8")
    if entrance:
        for e in (-1, 1):
            f.quad([(e*long/2, -deep/2, 0), (e*long/2, deep/2, 0), (e*long/2, deep/2, eave), (e*long/2, -deep/2, eave)], "#eeeeec", "painted", (0, 0, 2))
            for s in (-1, 1):
                f.quad([(e*(long/2+.1), 0, 6.4), (e*(long/2+.1), s*5, 2.9), (e*(long/2+5), s*3.4, 2.7), (e*(long/2+5), 0, 4.8)], "#2f62a8", "painted", (e*long/2, 0, 0), True)
                f.beam((e*(long/2+5), s*3.4, 0), (e*(long/2+5), s*3.4, 2.7), .12, STEEL)
            f.box(min(e*(long/2+.06), e*(long/2+.12)), max(e*(long/2+.06), e*(long/2+.12)), -2.6, 2.6, 0, 3, "#23262a")


def karts(g, item):
    """Loop of red and white water barriers and the dark timing arch."""
    q = g.survey.points(item)
    p = shp.Polygon(q)
    y = g.ground(np.asarray(p.centroid.coords)[0])
    c, u, v, long, deep = g.axes(p)
    f = Frame(g, c, u, y)
    path = [(-.42, .1), (-.36, -.3), (-.1, -.34), (.02, -.05), (.14, .12), (.24, -.05), (.2, -.32), (.38, -.36), (.43, -.05), (.36, .28), (.1, .34), (-.02, .16), (-.16, .02), (-.24, .22), (-.36, .3), (-.42, .1)]
    ring = shp.LinearRing([(a*long, b*deep) for a, b in path]).buffer(4).buffer(-2.4).buffer(1.4)
    for shape in polygons(ring):
        for e in (shape.exterior, *shape.interiors):
            n = int(e.length//2.2)
            pts = np.array([e.interpolate(i/n, True).coords[0] for i in range(n+1)])
            for i, (a, b) in enumerate(zip(pts, pts[1:])):
                g.m["painted"].beam((*f.xz(*a), y+.38), (*f.xz(*b), y+.38), .42, "#c22d2f" if i//2 % 2 else "#efefec", .7)
    for s in (-3.2, 3.2):
        f.box(long*.3-.5, long*.3+.5, deep*.33+s-.5, deep*.33+s+.5, 0, 4.2, "#1c1e22")
    f.box(long*.3-.6, long*.3+.6, deep*.33-3.7, deep*.33+3.7, 4.2, 5.4, "#1c1e22", under=True)
    for k in range(5):
        a = -long*.3+k*7
        pagoda(f.sub(a, deep*.62), 2.4)


def heli_ring(g, item):
    q = g.survey.points(item)
    c = q.mean(0)
    f = Frame(g, c, (.94, .34), g.ground(c))
    p = f.ab(q)
    for a, b in zip(p, np.roll(p, -1, 0)):
        f.quad([(*a, 0), (*b, 0), (*b, 1.1), (*a, 1.1)], "#2a2c31", two=True)
    helicopter(f)


def stage(g, item):
    f, long, deep = frame(g, item, g.survey.local([-245, -625]))
    # b runs away from the audience.
    navy, silver = "#243a7a", "#8fa3c4"
    f.box(-long/2-3, long/2+3, -4, deep/2, -.2, 2, BLACK)
    for k in range(6):
        f.box(-3.4, 3.4, -4-.34*(k+1), -4-.34*k, -.2, 2-.33*(k+1), "#33363a")
    f.box(-10, 10, 2.4, 3.4, 2, 13, navy, under=True)
    f.box(-10.2, 10.2, 2.2, 2.45, 2, 2.9, silver)
    f.box(-10.2, 10.2, 2.2, 2.45, 11.6, 13.2, silver, under=True)
    for s in (-1, 1):
        f.box(s*8.6-1.5, s*8.6+1.5, 2.2, 2.45, 2.9, 11.6, silver)
        for k, h in enumerate((9, 7.5)):
            f.box(s*(12+k*2.3)-.9, s*(12+k*2.3)+.9, 2-k*.8, 2.7-k*.8, 2, 2+h, "#16181c")
            f.quad([(s*(12+k*2.3)-.75, 1.95-k*.8, 2.4), (s*(12+k*2.3)+.75, 1.95-k*.8, 2.4), (s*(12+k*2.3)+.75, 1.95-k*.8, 1.7+h), (s*(12+k*2.3)-.75, 1.95-k*.8, 1.7+h)], "#2f6fc4", "lamp", (0, 9, 5))
    f.box(-6, 6, 2.1, 2.42, 4.3, 10.8, "#101f45", under=True)
    f.box(-1.2, 1.2, 2.1, 2.42, 2, 4.2, "#0e1013")
    g.sign("SAN DIEGO", f.xz(5.8, 2.04), f.xz(-5.8, 2.04), f.y+6.6, f.y+8.6, "#101f45", WHITE)
    for a in np.linspace(-9, 9, 7):
        f.box(a-.3, a+.3, 2.5, 3.1, 13.2, 13.9, "#26282b")
    g.truss(f.xz(-10, 2.9), f.xz(10, 2.9), f.y+13.9, f.y+14.6, "#3a3d41", .08, 1.6)


def pylon(g, item, blue=False):
    p = np.asarray(g.plan(item).centroid.coords)[0]
    f = Frame(g, p, g.site.frames[0, 3:5] if g.site.frames.shape[1] > 5 else (1, 0), g.ground(p))
    H = float(item["height"])
    f.box(-1.3, 1.3, -1.3, 1.3, -.2, .8, "#8b8f8f", "stone")
    f.box(-.8, .8, -.8, .8, .8, H, "#16181c")
    if blue:
        f.box(-.84, .84, -.84, .84, H*.66, H+.1, "#2456a8")
    for s in (-1, 1):
        for i in range(int(H*.6)):
            h = 1.6+i
            f.quad([(-.6, s*.86, h), (-.1, s*.86, h), (-.1, s*.86, h+.55), (-.6, s*.86, h+.55)], "#e2a92c", "lamp", (0, 0, h))
            f.quad([(.05, s*.86, h+.1), (.6, s*.86, h+.1), (.6, s*.86, h+.45), (.05, s*.86, h+.45)], "#cfd4d6", "lamp", (0, 0, h))


def cloth_bridge(g, item, tint, ends=None, stripes=False, stair="along"):
    """Modular bridge: closed cloth sides on a truss, open towers, long stairs."""
    poly = g.plan(item)
    c, u, v, long, deep = g.axes(poly)
    y = g.base(poly)
    f = Frame(g, c, u, y)
    lo, hi, W = float(item["base"]), float(item["height"]), 2.
    L = long/2
    f.box(-L, L, -W, W, lo-.35, lo, "#8b9092", "metal", "#6f7476", True)
    for s in (-1, 1):
        b = s*W
        f.box(-L, L, b-.05, b+.05, lo-.45, hi, tint, under=True)
        if stripes:                         # dark head band and slanted bars
            f.box(-L, L, b+s*.07-.02, b+s*.07+.02, hi-1., hi, "#17191e", under=True)
            for k in range(7):
                a = -L*.2+k*.95
                f.quad([(a, b+s*.12, hi-.9), (a+.55, b+s*.12, hi-.9), (a+1.05, b+s*.12, hi-.1), (a+.5, b+s*.12, hi-.1)], LIME, "painted", (a, 0, hi))
            for a in np.arange(-L+4, L-3, 7):
                f.beam((a, b+s*.08, lo-.4), (a, b+s*.08, hi-1), .06, "#d2d3cf", "painted")
        else:
            f.box(-L, L, b+s*.07-.02, b+s*.07+.02, hi-.18, hi, "#e9e4e2", under=True)
        g.truss(f.xz(-L, b*.93), f.xz(L, b*.93), y+lo, y+hi-.25, "#b4babc", .07, 2.4)
    for a in np.arange(-L+1, L, 4.):
        f.beam((a, -W, lo-.55), (a, W, lo-.55), .2, "#a7adaf")
    for e in (-1, 1):
        for k in (1.6, 4.2):
            p = f.xz(e*(L-k), 0)
            if not g.free(p, 2.3):
                continue
            for s in (-1, 1):
                q = f.xz(e*(L-k), s*(W+.1))
                g.beam((*q, g.ground(q)-.3), (*q, y+hi), .13, "#b4babc")
            g0 = g.ground(p)
            for h in np.arange(1.8, lo, 1.8):
                f.beam((e*(L-k), -W, g0-y+h), (e*(L-k), W, g0-y+h), .08, "#b4babc")
            f.beam((e*(L-k), -W, g0-y+.2), (e*(L-k), W, lo-.4), .07, "#b4babc")
        # Straight flight of 34 steps with its own cloth parapets.
        run = 11.
        for turn in ((e, 0), (0, -1), (0, 1)) if stair == "along" else ((0, -1), (0, 1), (e, 0)):
            d = np.array(turn, float)
            s0 = np.array([e*(L-(0 if turn[0] else 2.)), 0 if turn[0] else turn[1]*W])
            s1 = s0+d*run
            side = np.array([-d[1], d[0]])*1.05
            box = shp.Polygon([f.xz(*k) for k in (s0+side*1.2+d*.4, s1+side*1.2, s1-side*1.2, s0-side*1.2+d*.4)])
            if g.keep.distance(box) < 1.2 or any(box.intersects(g.plan(v)) for v in g.items if v["kind"] in ("grandstand", "hospitality") and v["name"] != item["name"]):
                continue
            g1 = g.ground(f.xz(*s1))-y
            for k in range(12):
                a, b = s0+(s1-s0)*k/12, s0+(s1-s0)*(k+1)/12
                h = lo+(g1-lo)*(k+.5)/12
                f.quad([(*(a-side), h), (*(a+side), h), (*(b+side), h), (*(b-side), h)], "#9aa1a3", "metal", (*a, h-5), "#6f7476")
            for s in (-1, 1):
                a, b = s0+side*s, s1+side*s
                f.quad([(*a, lo-.5), (*b, g1-.05), (*b, g1+1.15), (*a, lo+1.9)], tint, "painted", two=True)
                f.beam((*(a+(b-a)*.5), g1), (*(a+(b-a)*.5), (lo+g1)/2), .1, "#b4babc")
            break


def house(g, item):
    """Three level pavilion inside T16, timber deck towards the course."""
    poly = shp.orient_polygons(g.plan(item))
    f, long, deep = frame(g, item)
    y = f.y
    L, W = long/2, deep/2
    wall, dark, glass = "#4b4540", "#3f3a36", "#23497a"
    H = 8.6
    # Building in the rear part, terrace deck in front.
    b0 = -W+9.
    f.box(-L, L, b0, W, -.4, H, wall, "metal", "#5a564f")
    def face(axis, at, lo, hi, out):
        """Relief of broad facets and grouped windows on one wall."""
        def P(t, h, d=0.):
            return (t, at+out*d, h) if axis == "a" else (at+out*d, t, h)
        ref = P((lo+hi)/2, 4, -5)
        n = max(2, round((hi-lo)/5))
        for i in range(n):
            t0, t1 = lo+(hi-lo)*i/n, lo+(hi-lo)*(i+1)/n
            for h0 in (0, 4.3):
                tone = dark if (i+(h0 > 1)) % 2 else "#554f49"
                f.quad([P(t0, h0, .04), P(t1, h0, .04), P((t0+t1)/2, h0+4.2, .22)], tone, "metal", ref)
                f.quad([P(t0, h0, .04), P((t0+t1)/2, h0+4.2, .22), P(t0, h0+4.2, .04)], wall, "metal", ref)
                f.quad([P(t1, h0, .04), P(t1, h0+4.2, .04), P((t0+t1)/2, h0+4.2, .22)], wall, "metal", ref)
        t = lo+1.4
        k = 0
        while t < hi-4:
            m = (3, 2, 4, 2)[k % 4]
            for h0 in (1.1, 5.4):
                if (k+(h0 > 2)) % 5 == 4:
                    continue
                a0, a1 = sorted((t-.12, t+m*1.25+.1))
                q = [P(a0, h0-.12, .26), P(a1, h0-.12, .26), P(a1, h0+2.12, .26), P(a0, h0+2.12, .26)]
                f.quad(q, "#121416", "stone", ref)
                for j in range(m):
                    f.quad([P(t+j*1.25, h0, .3), P(t+j*1.25+1.12, h0, .3), P(t+j*1.25+1.12, h0+2, .3), P(t+j*1.25, h0+2, .3)], glass if (j+k) % 3 else "#16283f", "glass", ref)
            t += m*1.25+(1.6, 2.6, 1.2)[k % 3]
            k += 1
    face("a", b0, -L, L, -1)
    face("a", W, -L, L, 1)
    face("b", -L, b0, W, -1)
    face("b", L, b0, W, 1)
    f.box(-L-.25, L+.25, b0-.25, W+.25, H, H+1., "#2a2a2b", "metal", False)
    f.box(-L+.1, L-.1, b0+.1, W-.1, H+.02, H+.05, "#8a7d68", "stone")
    for a in np.linspace(-L+.6, L-.6, 7):
        for b in np.linspace(b0+.6, W-.6, 5):
            if abs(a) > L-1 or b in (b0+.6, W-.6):
                f.box(a-.17, a+.17, b-.17, b+.17, H, H+4., "#cfcac0", "stone", False)
    f.box(-L-2, L+2, b0-2, W+2, H+4., H+4.35, "#2a2a2b", "metal", "#333335", True)
    f.box(-L-2.05, L+2.05, b0-2.05, W+2.05, H+4.12, H+4.24, "#d9d7d0", "painted", False)
    e = 1 if f.xz(L, 0)[0] > f.xz(-L, 0)[0] else -1
    f.box(*sorted((e*L-e*.4, e*L-e*7)), b0+.9, W-.9, H+1, H+4, "#2d5f97", "glass", False)
    f.box(-3, 5, 2, 5, H, H+1.2, "#e8e6e0")
    # Entrance with a flat canopy.
    f.box(-L+2, -L+9, b0-.36, b0-.3, 1.2, 4., "#1a3350", "glass")
    f.box(-L+1.5, -L+9.5, b0-3.4, b0, 4.1, 4.4, BLACK, "metal", under=True)
    for a in (-L+1.8, -L+9.2):
        f.beam((a, b0-3.2, 1.2), (a, b0-3.2, 4.1), .16, BLACK)
    # Raised deck with rail, stairs and bars.
    f.box(-L-3, L, -W, b0-.05, -.4, 1.2, BLACK, "painted", "#b39c78")
    f.rail((-L-3, -W+.1), (L, -W+.1), 1.2, "#b7bcbd", 1.1, 1.9)
    f.rail((L-.1, -W+.1), (L-.1, b0-.2), 1.2, "#b7bcbd", 1.1, 1.9)
    for k in range(6):
        f.box(-L-3.3-k*.32, -L-3-k*.32, -W+1.5, -W+5.5, -.3, 1.2-(k+1)*.19, "#7c8183", "metal")
    for a in (-L+12, 1, L-9):
        f.box(a, a+4.6, -W+4.2, -W+5., 1.2, 2.3, "#efefec")
        parasol(f.sub(a+2.3, -W+2.3, 0, 1.2), 2.6, "#26282c")


def decks(g, item, n, floors, canopy):
    f, long, deep = frame(g, item)
    step = long/n
    if floors == 1:
        top = max(g.ground(f.xz(a, b)) for a in (-long/2, long/2) for b in (-deep/2, deep/2))-f.y+.07
        g.m["stone"].quad(*[f.p(a, b, top) for a, b in ((-long/2, -deep/2-1), (-long/2, deep/2+1.6), (long/2, deep/2+1.6), (long/2, -deep/2-1))], "#4e9a45")
    for i in range(n):
        s = f.sub(-long/2+(i+.5)*step, 0)
        a, b = min(3., step/2-.5), deep/2-1.2
        for k in range(floors):
            h = .9+k*2.9
            s.box(-a, a, -b, b, h-.18, h, "#2a2c30", "metal", "#4a4c4f", True)
            for p, q in (((-a, -b), (a, -b)), ((a, -b), (a, b)), ((-a, b), (-a, -b))):
                s.rail(p, q, h, "#26282c", 1.05, 2.4)
        s.box(-a, a, -b, b, -.2, .72, BLACK)
        H = .9+(floors-1)*2.9+2.6
        for x in (-a, a):
            for z in (-b, b):
                s.beam((x, z, 0), (x, z, H), .12, "#26282c")
        s.box(-a-.3, a+.3, -b-.3, b+.3, H, H+.16, canopy, under=True)
        for k in range(6):
            s.beam((-a+.2+k*.5, b+.5, .9*floors*1.1*(k+1)/6), (-a+.2+k*.5, b+1.3, .9*floors*1.1*(k+1)/6), .3, "#6f7476", "metal", .06)


def concessions(g, item):
    front, rear = sides(g, item)
    A, B = bays(front, rear, 6.2)
    for i in range(len(A)-1):
        t = unit(A[i+1]-A[i])
        c = (A[i]+A[i+1]+B[i]+B[i+1])/4
        f = Frame(g, c, t, g.ground(c))
        if i % 4 == 3:
            for a in (-1.8, -.4, 1.):
                f.box(a, a+1.15, -.6, .6, 0, 2.3, "#8b8f93", top="#e4e6e4")
        elif i % 4 == 1:
            f.box(-2.7, 2.7, -1.2, 1.2, .5, 3., "#ecece8")
            f.box(-1.8, 1.8, -1.24, -1.2, 1.5, 2.6, "#2a2c30")
            f.quad([(-1.9, -1.25, 2.7), (1.9, -1.25, 2.7), (1.9, -2.5, 2.4), (-1.9, -2.5, 2.4)], ("#c23a35", "#24478f")[i % 3 > 0], two=True)
        else:
            pagoda(f, 2.4)
            f.box(-1.8, 1.8, -1.9, -1.4, 0, 1., "#e2e3e0")


def scissor(g, p, h, tint, toward):
    """Self propelled lift with a camera on its platform."""
    if not g.free(p, 1.9):
        return
    f = Frame(g, p, toward, g.ground(p))
    f.box(-1.3, 1.3, -.8, .8, .3, 1., tint)
    for a in (-.95, .95):
        f.beam((a, -.85, .35), (a, .85, .35), .7, "#17181a", "stone")
    n = max(2, round((h-1)/1.5))
    s = (h-1.2)/n
    for k in range(n):
        for b in (-.55, .55):
            f.beam((-1.1, b, 1+k*s), (1.1, b, 1+(k+1)*s), .13, "#3a3d40")
            f.beam((1.1, b, 1+k*s), (-1.1, b, 1+(k+1)*s), .13, "#3a3d40")
    f.box(-1.4, 1.4, -.8, .8, h-.2, h, tint, under=True)
    for a, b in (((-1.4, -.8), (1.4, -.8)), ((1.4, -.8), (1.4, .8)), ((1.4, .8), (-1.4, .8)), ((-1.4, .8), (-1.4, -.8))):
        f.rail(a, b, h, tint, 1.1, 1.4)
    f.box(.5, 1.1, -.25, .25, h, h+1.5, "#1c1d1f")


def quay_plant(g):
    """Equipment enclosures and store sheds between the street and the quay."""
    S = g.survey
    for x, y0, turn, kind in ((559, -274, -18, "plant"), (584, -278, -18, "vans"), (490, -240, -20, "shed"), (470, -222, -40, "vans"), (709, -329, -20, "plant"), (742, -322, -20, "vans")):
        c = S.local(S.ref.lonlat([[x, y0]]))[0]
        if not g.free(c, 9):
            continue
        r = math.radians(-turn)
        f = Frame(g, c, (math.cos(r), math.sin(r)), g.ground(c))
        if kind == "plant":                 # block walls, louvres and steel flues
            f.box(-8, 8, -4, 4, -.3, 4.2, "#c7ad8a", "stone", "#b9b6ac")
            for s in (-1, 1):
                for h in np.arange(.6, 3.8, .3):
                    f.beam((-7.4, s*4.03, h), (-1, s*4.03, h), .12, "#a08b70", "stone")
                f.box(1, 6.8, s*4.03-.03, s*4.03+.03, .5, 3.4, "#8b7a63", "stone")
            for a in (-5, -1.6, 3):
                f.drum(a, 0, .75, 4.2, 6.9, "#a9aeaf", "metal", 12)
                f.drum(a, 0, 1.1, 6.9, 7.1, "#bfc3c3", "metal", 12, .3)
        elif kind == "shed":
            gable(f, 11, 5.5, 4.4, 5.6, "#d9cba6", "#e4dfcf", over=.2)
            f.box(-3, 3, -5.6, -5.52, 0, 3.6, "#b8ab8c")
            for a in (-8, 8):
                f.box(a-.9, a+.9, -5.6, -5.52, 1.6, 2.9, "#4c5a60", "glass")
        else:
            for k, tone in enumerate(("#e8e9e6", "#8d3b2f", "#e8e9e6", "#c9cbc6", "#5f6f58")):
                s = f.sub(-7+k*3.4, 0, 90)
                s.box(-3, 3, -1.2, 1.2, .1, 2.6, tone)
                s.box(-3.02, -2.98, -1.1, 1.1, .3, 2.4, "#b5b7b3" if k % 2 else "#d5d6d2")


# -- entry points ------------------------------------------------------------
TANKS = {}


def prepare(site):
    """Colour of the base: cream and tan walls, pale roofs, few storeys."""
    import measured
    rows = []
    cream = ("#d9cfba", "#cfc3aa", "#ddd6c6", "#c9b999", "#d5cab5", "#c8c4b8", "#e0dccf")
    TANKS.clear()
    for f in site.context["features"]:
        if f["kind"] == "canopy" and f.get("source") == "Overture":
            f.setdefault("colour", "#cfd2cf")
        if f["kind"] == "grandstand" and f.get("name") == "Frontstretch covered stand":
            # Seats fill the front of the footprint, the lounge its rear third.
            q = np.asarray(f["points"], float)
            k = len(q)//2
            a, b = q[:k], q[k:][::-1]
            d = lambda e: np.mean([site.track.distance(shp.Point(p)) for p in e])
            if d(a) > d(b):
                a, b = b, a
            b = a+(b-a)*.68
            f["points"] = [*a.tolist(), *b[::-1].tolist()]
            f.update(roof=None, height=9.2)
        if f["kind"] != "building" or f.get("source") == "fieldwork":
            rows.append(f)
            continue
        p = shp.Polygon(f["points"])
        c = np.asarray(p.centroid.coords)[0]
        # Mapped as buildings, really drums: redrawn as such.
        if any(np.hypot(*(c-t)) < 4 for t in ((-588, 615), (-544, 606), (-408, 387), (-388, 384), (-395, 387), (-386, 363))):
            TANKS[tuple(np.round(c, 1))] = (math.sqrt(p.area/math.pi), 10.5 if p.area > 300 else 7.4)
            continue
        if np.hypot(*(c-(-1132, 749))) < 12:
            continue
        if site.track.distance(p) < 700:
            seed = int(abs(c[0]*3.1+c[1]*7.7))
            f["colour"] = f.get("colour") or cream[seed % len(cream)]
            if p.area > 700 and not f.get("levels"):
                f["levels"] = 1 if p.area > 2600 else 2
            if -160 < c[0] < 0 and -560 < c[1] < -430:      # officers' quarters
                f.update(colour="#e2d8c3", roof="hipped", roof_height=2.4, roof_colour="#a9573f", levels=2)
        rows.append(f)
    site.context["features"] = rows


def build(site, layer, stats, stands):
    g = City(site, layer)
    S = g.survey
    q = S.points(one(g, "Aircraft carrier CVN-70, hull"))
    water = float(np.median(site.height(q)))
    count = {}
    def tally(name):
        total = sum(len(b.tris) for b in g.m.values())//3
        count[name] = total-sum(count.values())
    carrier(g, water)
    tally("carrier")
    for n in ("north", "south"):
        vault(g, one(g, f"Twin arch hangar 340, {n} vault"))
    valley(g, one(g, "Hangar 340 valley"))
    annex(g)
    tally("hangar 340")
    covered_stand(g)
    camera_tower(g, one(g, "Banner and camera tower"))
    flag_stand(g, one(g, "Flag stand"))
    tally("main stand")
    crews(g, one(g, "Pit crew row"))
    cabins(g, one(g, "Pit stands service block"))
    tally("pit crews")
    for name in ("Frontstretch suites west", "Frontstretch suites east", "Turn 4 suites south", "Turn 4 suites north",
                 "Turn 11-12 suites east", "Turn 11-12 suites west", "Suites before the chicane"):
        item = one(g, name)
        turf = "11-12" in name or "Frontstretch" in name
        if turf:
            lawn_strip(g, item)
        suite(g, item, turf)
    for name in ("Turn 8 double suite north", "Turn 8 double suite south"):
        double_suite(g, one(g, name))
    decks(g, one(g, "Turn 9 inner decks"), 8, 1, "#ecece8")
    decks(g, one(g, "Turn 12 inner decks"), 3, 2, "#1b1c1f")
    concessions(g, one(g, "Turn 14 viewing tents"))
    tally("suites")
    house(g, one(g, "Turn 16 hospitality house"))
    big_tent(g, one(g, "Pit entry tent"), 3., 2.)
    big_tent(g, one(g, "Fan zone main tent"), 4.6, 4.2, True)
    tally("tents and house")
    garages(g, one(g, "Cup garages"), True)
    garages(g, one(g, "Second series garages"))
    garages(g, one(g, "Truck series garages"))
    tally("garages")
    stage(g, one(g, "Main stage"))
    pylon(g, one(g, "Scoring pylon south"))
    pylon(g, one(g, "Scoring pylon north"), True)
    karts(g, one(g, "Kart track"))
    heli_ring(g, one(g, "Helicopter display ring"))
    tally("paddock")
    cloth_bridge(g, one(g, "Bridge T2-T3"), "#d9dad6", stripes=True, stair="side")
    cloth_bridge(g, one(g, "Bridge T11-T12"), "#c81f68")
    cloth_bridge(g, one(g, "Bridge T16"), "#a3202b", stair="side")
    tally("bridges")
    helicopter_hangar(g, one(g, "Wave roof hangar (HSC)"))
    squadron(g, one(g, "T8 squadron hangar"))
    quay_hall(g, one(g, "White tall hall by the quay road"))
    tank(g, one(g, "Rust coloured storage tank"))
    barracks(g, one(g, "Barracks Andrew Mills Hall"))
    cafe(g, one(g, "Corner cafe at T3"))
    pavilion(g, one(g, "Quay pavilion north"))
    pavilion(g, one(g, "Quay pavilion south"))
    watch_tower(g, one(g, "Pier watch tower"))
    store(g, "Red roof warehouse", 7.5, 11, panes=8)
    store(g, "Red roof shop", 7.5, 12)
    store(g, "Large salmon roof store", 7.2, 10)
    white_hall(g, one(g, "White hall with red bays"))
    runway_hangar(g, one(g, "Runway white hangar"))
    new_hangar(g, one(g, "New hangar by the runway road"))
    control_tower(g, (-1132, 749))
    tally("base")
    pier(g, one(g, "Quay road pier"), water)
    p = np.asarray(g.plan(one(g, "White quay column")).centroid.coords)[0]
    g.box(p, (1, 0), 2.2, 2.2, g.ground(p)-.4, g.ground(p)+1.1, "#b9b7af", "stone")
    g.box(p, (1, 0), 1.2, 1.2, g.ground(p)+1.1, g.ground(p)+15, "#eceae5")
    for c, (r, h) in TANKS.items():
        white_tank(g, np.array(c), r, h)
    quay_plant(g)
    # Parked aircraft where the 2024 orthophoto shows the flight line.
    for x, y, turn, kind in ((-1101, -221, 60, 1), (-1086, -226, 60, 1), (-1140, -270, 95, 0), (-1200, -325, 80, 0)):
        c = np.array([x, -y], float)
        r = math.radians(turn)
        f = Frame(g, c, (math.cos(r), -math.sin(r)), g.ground(c))
        (helicopter if kind else tiltrotor)(f)
    at = lambda s, d: S.points({"sd": [[s, d]]})[0]
    for s, d, h, tint in ((95, -13, 9.5, "#e07a28"), (60, -22, 11, "#c23a35"), (205, 13, 5.5, "#2f6db0"), (5215, -17, 9, "#e07a28"),
                          (930, 15, 5., "#c23a35"), (3330, -21, 8, "#e07a28"), (4560, 12, 7, "#2f6db0"), (2660, -15, 6, "#e07a28")):
        p = at(s, d)
        t = at(s+4, d)-p
        if not any(g.plan(v).distance(shp.Point(p)) < 2 for v in g.items if v["kind"] in ("grandstand", "hospitality", "building", "landmark")):
            scissor(g, p, h, tint, t)
    tally("quay and aprons")
    stats["cityModel"] = {**count, "triangles": sum(count.values())}
    print("CITY004", stats["cityModel"])
    return g.finish()+g.signs()
