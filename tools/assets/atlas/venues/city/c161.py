"""RF-3D-02/03 RNF-02/03/07 SRS §6 §7.2. Albert Park, Melbourne, March 2025.

Pit building of 1996 (five bays, race control), team stands, start gantry,
event roofs and suites, the 1926 South Melbourne grandstand, Lakeside
Stadium, the Sports and Aquatic Centre, rowing sheds, lake walkways and
the palms of the shore. Positions come from fieldwork/161/sheet.json and
from the CC BY-SA 4.0 SkySat picture of 22 March 2018 named there (sky18).
Proportions and colours were read by eye on the photographs cited in the
sheet (pitbldg, demol26, main22, bird25, stands23) and on Commons views of
the old Lake Oval stand. Nothing is textured from a photograph. Sponsor
bands are left blank or carry the place name. Sizes below without a source
in the sheet are visual estimates (NV).
"""
from atlasgeo import np, shp, math, cv, polygons
from blender_mesh import Batch
from . import City
import measured

OWN = {"pit_building", "hospitality", "landmark", "canopy", "pontoon", "Pit lane team stands", "Start gantry",
       "Second gantry of the straight", "Gantry before the fast section", "Lakeside Stadium main stand",
       "Lakeside Stadium lake stand", "Access road under Turn 14"}
WHITE, CLOTH, STEEL, DARK, GLASS, NAVY = "#eeeeea", "#22272c", "#a9afb1", "#2a3036", "#27343d", "#1d2658"
# Stand: (seats end this far from the front edge, height of the seating).
TRIM = {"Brabham stand": (12.4, 9.0), "Jones stand": (11., 8.), "Mercedes-AMG stand and lounge": (8.6, 7.)}
ROOFS = {"Fangio stand": (8.6, 3.0), "Senna stand": (7.2, 3.0), "Prost stand": (9.5, 3.2), "Schumacher stand": (10.5, 3.0),
         "Ricciardo stand": (10., 2.9)}


def rot(v):
    return np.array([-v[1], v[0]])


class Frame:
    """Local axes of a building: u to the right of who looks at its front,
    v out of the front, h above its datum."""
    def __init__(self, g, o, front, y):
        self.g, self.o, self.v, self.y = g, np.asarray(o, float), np.asarray(front, float), y
        self.v = self.v/np.hypot(*self.v)
        self.u = np.array([self.v[1], -self.v[0]])

    @classmethod
    def of(cls, g, poly, look=None):
        """Front on the side of the tightest box that faces `look`."""
        q = np.asarray(poly.minimum_rotated_rectangle.exterior.coords)[:4]
        c = q.mean(0)
        a, b = q[1]-q[0], q[2]-q[1]
        la, lb = np.hypot(*a), np.hypot(*b)
        if look is None:
            look = b if la > lb else a
        sides = [(a/la, la, lb), (-a/la, la, lb), (b/lb, lb, la), (-b/lb, lb, la)]
        v, deep, long = max(sides, key=lambda k: k[0]@np.asarray(look))
        f = cls(g, c+v*deep/2, v, g.base(poly) if not poly.intersects(g.keep) else float(np.median(g.site.ground.height(q))))
        f.long, f.deep = float(long), float(deep)
        return f

    def shift(self, u, v=0., h=0.):
        return Frame(self.g, self.at(u, v), self.v, self.y+h)

    def at(self, u, v):
        return self.o+self.u*u+self.v*v

    def p(self, u, v, h):
        x, z = self.o+self.u*u+self.v*v
        return float(x), float(z), self.y+h

    def quad(self, pts, tint, mat="painted", out=(0, 0, 1)):
        """Flat panel turned towards `out` (u, v, h)."""
        q = np.asarray(pts, float)
        n = np.cross(q[1]-q[0], q[2]-q[0])+np.cross(q[2]-q[0], q[-1]-q[0])
        # (u, v, h) and (x, z, h) share their handedness; panels wind so.
        if n@np.asarray(out, float) > 0:
            q = q[::-1]
        w = [self.p(*r) for r in q]
        self.g.m[mat].add(w, [i for k in range(1, len(w)-1) for i in (0, k, k+1)], tint)

    def both(self, pts, tint, mat="painted", out=(0, 0, 1)):
        self.quad(pts, tint, mat, out)
        self.quad(pts, tint, mat, tuple(-c for c in out))

    def wall(self, u0, u1, v, lo, hi, tint, mat="painted", side=1):
        self.quad([(u0, v, lo), (u1, v, lo), (u1, v, hi), (u0, v, hi)], tint, mat, (0, side, 0))

    def side(self, v0, v1, u, lo, hi, tint, mat="painted", side=1):
        self.quad([(u, v0, lo), (u, v1, lo), (u, v1, hi), (u, v0, hi)], tint, mat, (side, 0, 0))

    def flat(self, u0, u1, v0, v1, h, tint, mat="painted", up=1):
        self.quad([(u0, v0, h), (u1, v0, h), (u1, v1, h), (u0, v1, h)], tint, mat, (0, 0, up))

    def box(self, u0, u1, v0, v1, lo, hi, tint, mat="painted", top=None, skip=""):
        """Letters in skip omit f(ront), b(ack), l(eft), r(ight), t(op), d(own)."""
        if "f" not in skip: self.wall(u0, u1, v1, lo, hi, tint, mat)
        if "b" not in skip: self.wall(u0, u1, v0, lo, hi, tint, mat, -1)
        if "l" not in skip: self.side(v0, v1, u0, lo, hi, tint, mat, -1)
        if "r" not in skip: self.side(v0, v1, u1, lo, hi, tint, mat)
        if "t" not in skip: self.flat(u0, u1, v0, v1, hi, top or tint, mat)
        if "d" not in skip: self.flat(u0, u1, v0, v1, lo, tint, mat, -1)

    def beam(self, a, b, wide, tint, mat="metal", deep=None):
        self.g.beam(self.p(*a), self.p(*b), wide, tint, mat, deep)

    def text(self, word, u0, u1, v, lo, hi, ground=NAVY, ink="#f4f4f0"):
        self.g.label(word, self.p(u0, v, 0)[:2], self.p(u1, v, 0)[:2], self.y+lo, self.y+hi, ground, ink)

    def mullions(self, u0, u1, v, lo, hi, step, tint="#3b464b", wide=.07, bars=(), lean=0.):
        n = max(1, round((u1-u0)/step))
        for i in range(n+1):
            u = u0+(u1-u0)*i/n
            self.quad([(u-wide, v+.05, lo), (u+wide, v+.05, lo), (u+wide, v+.05+lean, hi), (u-wide, v+.05+lean, hi)], tint, "metal", (0, 1, 0))
        for h in bars:
            d = lean*(h-lo)/(hi-lo)
            self.quad([(u0, v+.06+d, h-wide), (u1, v+.06+d, h-wide), (u1, v+.06+d, h+wide), (u0, v+.06+d, h+wide)], tint, "metal", (0, 1, 0))

    def ribs(self, u0, u1, step, low, high, tint="#cfd2cf"):
        """Seams of a sheeted slope from low=(v, h) to high=(v, h)."""
        n = max(1, round((u1-u0)/step))
        for i in range(n+1):
            u = u0+(u1-u0)*i/n
            self.quad([(u-.07, low[0], low[1]+.04), (u+.07, low[0], low[1]+.04), (u+.07, high[0], high[1]+.04), (u-.07, high[0], high[1]+.04)], tint)


class Board(City):
    """City with own mesh names and one row of lettering for each word."""
    def __init__(self, site, layer):
        super().__init__(site, layer)
        for b in self.m.values():       # the generic builder uses the same names
            b.name += "-161"
        self.words = {}
        self.labels = []

    def label(self, word, a, b, low, high, ground, ink):
        self.words.setdefault((word, ground, ink), len(self.words))
        self.labels.append(((word, ground, ink), a, b, low, high))

    def lettering(self):
        if not self.labels:
            return []
        from trackside.kit import _type, rgb
        tall, wide = 80, 1024
        n = len(self.words)
        sheet, reach = np.zeros((tall*n, wide, 3), "u1"), {}
        for (word, ground, ink), i in self.words.items():
            row = _type(word, tall, rgb(ink), rgb(ground))
            if row.shape[1] > wide:
                row = cv.resize(row, (wide, tall), interpolation=cv.INTER_AREA)
            sheet[i*tall:(i+1)*tall] = rgb(ground)
            sheet[i*tall:(i+1)*tall, :row.shape[1]] = row
            reach[(word, ground, ink)] = row.shape[1]/wide
        batch = Batch("city-signs-161", image="city-signs-161.png", roughness=.6)
        for key, a, b, low, high in self.labels:
            i, k = self.words[key], reach[key]
            v0, v1 = self.sign_row(i, n, .04)
            batch.quad((*b, low), (*b, high), (*a, high), (*a, low), "#ffffff", [(k-.002, v0), (k-.002, v1), (.002, v1), (.002, v0)])
        assert cv.imwrite(str(self.site.path/"city-signs-161.png"), sheet[:, :, ::-1])
        return [batch.finish(self.site, self.layer)]


def prepare(site):
    """Seats of the event stands stay generic, their roofs are drawn here."""
    s = measured.survey(site)
    marks = [s.polygon(v).buffer(1) for v in s.data["structures"] if v["kind"] == "landmark"]
    rows = []
    for f in site.context["features"]:
        name = f.get("name") or ""
        if f["kind"] == "building" and f.get("source") != "fieldwork" and len(f["points"]) > 2:
            foot = shp.make_valid(shp.Polygon(f["points"]))
            if any(foot.intersection(m).area > .3*foot.area for m in marks):
                continue
            x, z = foot.centroid.coords[0]
            if math.dist((x, z), (-268, -473)) < 20:        # The Point: two storeys, mapped as 41 m
                f.update(height=8., levels=2, colour="#e6e6e1", roof_colour="#c9cccb")
            elif math.dist((x, z), (-268, -57)) < 20:       # lakeside function hall
                f.update(height=6., levels=1, colour="#e9e8e2", roof_colour="#efefec")
            elif -310 < x < -270 and -700 < z < -500:       # sailing club sheds
                f.update(height=6.5, levels=2, colour="#d9dad4", roof_colour="#d5d7d6")
            elif math.dist((x, z), (541, 249)) < 30:        # golf clubhouse
                f.update(height=6.5, levels=2, colour="#cfc4b0", roof_colour="#b9bcbb")
        elif f["kind"] == "grandstand" and f.get("source") == "fieldwork":
            if name in TRIM:
                deep, high = TRIM[name]
                q = np.asarray(f["points"], float)
                d = q[3]-q[0]
                d = d/np.hypot(*d)*deep
                f.update(points=[q[0].tolist(), q[1].tolist(), (q[1]+d).tolist(), (q[0]+d).tolist()], front=2, height=high, roof=None)
            elif f.get("roof"):
                f.update(roof=None, height=max(5., (f.get("height") or 8)-2.6))
            f.setdefault("seat", None)
        rows.append(f)
    site.context["features"] = rows
    prost = next(v for v in s.data["structures"] if v.get("name") == "Prost stand")
    q = s.points(prost)
    site.context["features"].append(dict(kind="grandstand", sub="grandstand", name="Turn 14 stand", source="survey-161", points=q.tolist(),
        front=len(q)//2, height=9.9, roof=None, seat="#2f62ae", rows=24, colour=CLOTH))


# -- shared pieces -----------------------------------------------------------
def tent(f, long, deep, eave, ridge, floors=1, skirt="#e4e4df", front="glass", bay=5., back=True, trim=1.):
    """Clear-span marquee, ridge along its front. Origin at the front centre."""
    u0, u1, m = -long/2, long/2, -deep/2
    n = max(1, round(long/bay))
    o = .25*trim
    for v, w in ((o, 1), (-deep-o, -1)):
        f.quad([(u0-o, v, eave), (u1+o, v, eave), (u1+o, m, ridge), (u0-o, m, ridge)], WHITE, out=(0, w, 3))
        f.wall(u0-o, u1+o, v, eave-.32, eave, "#dcdcd7", side=w)
    if trim:
        f.ribs(u0, u1, bay, (o, eave), (m, ridge))
        f.ribs(u0, u1, bay, (-deep-o, eave), (m, ridge))
    for u, w in ((u0, -1), (u1, 1)):
        f.both([(u, 0, eave-.3), (u, -deep, eave-.3), (u, -deep, eave), (u, m, ridge-.03), (u, 0, eave)], "#e6e6e1", out=(w, 0, 0))
    first = 3.4 if floors > 1 else 0.
    if back:
        f.wall(u0, u1, -deep, -.5, eave-.3, "#dfdfda", side=-1)
        for u, w in ((u0, -1), (u1, 1)):
            f.side(-deep, 0 if floors < 2 else -2.6, u, -.5, eave-.3, "#dfdfda", side=w)
    if floors > 1:
        for u, w in ((u0, -1), (u1, 1)):
            f.side(-2.6, 0, u, -.5, first, skirt, side=w)
        # Dark printed skirt, glazed lower level and an open balcony above.
        f.wall(u0, u1, 0, -.5, .95, skirt)
        f.wall(u0, u1, -.12, .95, 2.9, GLASS, "glass")
        f.wall(u0, u1, 0, 2.9, first, "#d9dad6")
        f.flat(u0, u1, -2.6, 0, first, "#8c8f8d", "stone")
        f.flat(u0, u1, -2.6, 0, eave-.32, "#d5d5cf", up=-1)
        f.wall(u0, u1, -2.6, first, eave-.3, GLASS, "glass")
        f.mullions(u0, u1, -2.6, first, eave-.3, bay/2, "#e6e6e2", .05)
        f.wall(u0, u1, .02, first+.12, first+1.02, "#7d949c", "glass")
        f.wall(u0, u1, -.04, first+.12, first+1.02, "#7d949c", "glass", -1)
        f.beam((u0, 0, first+1.08), (u1, 0, first+1.08), .07, STEEL)
        f.mullions(u0, u1, 0, .95, 2.9, bay/2, "#e6e6e2", .05)
    elif front == "glass":
        f.wall(u0, u1, -.1, -.5, eave-.3, GLASS, "glass")
        f.mullions(u0, u1, -.05, 0, eave-.3, bay/2, "#e6e6e2", .05, (2.3,))
        f.wall(u0, u1, .0, -.5, .35, skirt)
    else:
        f.wall(u0, u1, 0, -.5, eave-.3, skirt)
    for i in range(n+1):
        u = u0+long*i/n
        f.box(u-.08, u+.08, -.06, .1, -.3, eave-.3, "#e9e9e5", skip="tdb")


def peaked(f, w, eave=2.8, tip=5.4):
    """Square pagoda tent with a concave peak."""
    a, b = w/2, w/6
    mid = eave+(tip-eave)*.33
    for i in range(4):
        c, s = ((1, 0), (0, 1), (-1, 0), (0, -1))[i]
        r = lambda x, y, h: (c*x-s*y, s*x+c*y-a, h)
        f.quad([r(-a, a, eave), r(a, a, eave), r(b, b, mid), r(-b, b, mid)], WHITE, out=(-s, c, 1.5))
        f.quad([r(-b, b, mid), r(b, b, mid), r(0, 0, tip)], WHITE, out=(-s, c, .6))
        f.both([r(-a, a, -.3), r(a, a, -.3), r(a, a, eave), r(-a, a, eave)], "#e2e2dd" if i else "#59666c", out=(-s, c, 0))


def slab_roof(f, u0, u1, v0, v1, h0, h1, posts, tint=WHITE, post="#1f2428", thick=.24, from_=0., lines=None):
    """Thin single plane from h0 (rear, v0) to h1 (front, v1) on slim posts."""
    f.quad([(u0, v0, h0), (u1, v0, h0), (u1, v1, h1), (u0, v1, h1)], tint)
    f.quad([(u0, v0, h0-thick), (u1, v0, h0-thick), (u1, v1, h1-thick), (u0, v1, h1-thick)], "#cfd0cc", out=(0, 0, -1))
    f.wall(u0, u1, v1, h1-thick, h1, tint)
    f.wall(u0, u1, v0, h0-thick, h0, tint, side=-1)
    for u, w in ((u0, -1), (u1, 1)):
        f.quad([(u, v0, h0-thick), (u, v1, h1-thick), (u, v1, h1), (u, v0, h0)], tint, out=(w, 0, 0))
    n = max(1, round((u1-u0-.6)/posts))
    for i in range(n+1):
        u = u0+.3+(u1-u0-.6)*i/n
        for v in lines or (v0+.3, v1-.4):
            top = h0+(h1-h0)*(v-v0)/(v1-v0)-thick
            f.beam((u, v, from_), (u, v, top), .13, post)


def vault(f, u0, u1, v0, v1, spring, crown, tint, n=10, over=.35, ends=None, low=None, seams=0.):
    """Barrel roof whose axis runs along u. Returns its height at v."""
    c, half = (v0+v1)/2, (v1-v0)/2
    rise = crown-spring
    r = (half*half+rise*rise)/(2*rise)
    height = lambda v: spring+math.sqrt(max(0., r*r-(v-c)**2))-(r-rise)
    vs = np.linspace(v0, v1, n+1)
    hs = [height(v) for v in vs]
    for a, b, h, k in zip(vs[:-1], vs[1:], hs[:-1], hs[1:]):
        f.quad([(u0-over, a, h), (u1+over, a, h), (u1+over, b, k), (u0-over, b, k)], tint)
    for v, h, w in ((v0, hs[0], -1), (v1, hs[-1], 1)):
        f.wall(u0-over, u1+over, v+.02*w, h-.3, h, "#d4d7d6", side=w)
    if ends:
        for u, w in ((u0, -1), (u1, 1)):
            f.quad([(u, v0, low), *[(u, v, h-.02) for v, h in zip(vs, hs)], (u, v1, low)], ends, "stone", (w, 0, 0))
    if seams:
        for u in np.arange(u0+seams, u1, seams):
            for a, b, h, k in zip(vs[:-1:2], vs[2::2], hs[:-1:2], hs[2::2]):
                f.quad([(u-.05, a, h+.05), (u+.05, a, h+.05), (u+.05, b, k+.05), (u-.05, b, k+.05)], "#d6dad8")
    return lambda v: np.interp(v, vs, hs), vs


GLYPH = dict(M="0,0 0,7 2.5,3.2 5,7 5,0", E="4.6,0 0,0 0,7 4.6,7|0,3.6 3.8,3.6", L="0,7 0,0 4.4,0",
             B="0,0 0,7 3.4,7 4.6,6.2 4.6,4.6 3.6,3.7 0,3.7|3.6,3.7 5,2.7 5,1 3.8,0 0,0", O="1.4,0 0,1.4 0,5.6 1.4,7 3.6,7 5,5.6 5,1.4 3.6,0 1.4,0",
             U="0,7 0,1.4 1.4,0 3.6,0 5,1.4 5,7", R="0,0 0,7 3.6,7 5,5.9 5,4.5 3.8,3.4 0,3.4|2.6,3.4 5,0", N="0,0 0,7 5,0 5,7")


def glyph(f, letter, u, v0, v1, wide, height, vs, tint="#2f66b4"):
    """Letter painted on a vault, foot at v1 (front), head at v0."""
    k = (v1-v0)/7
    lines = [shp.LineString([(u+(float(a)-2.5)*wide/5, v1-float(b)*k) for a, b in (q.split(",") for q in part.split())]) for part in GLYPH[letter].split("|")]
    shape = shp.union_all([l.buffer(wide*.115, cap_style="flat", join_style="mitre") for l in lines])
    for a, b in zip(vs[:-1], vs[1:]):
        for p in polygons(shape.intersection(shp.box(u-99, a, u+99, b))):
            ring = lambda r: [f.at(x, y) for x, y in np.asarray(r.coords)[:, :2]]
            f.g.m["painted"].roof(shp.Polygon(ring(p.exterior), [ring(i) for i in p.interiors]),
                                  lambda xz: f.y+.05+height((xz-f.o)@f.v), tint)


# -- pit building ------------------------------------------------------------
FLAGS = [("#009246", "#f3f3ef", "#ce2b37"), ("#0055a4", "#f3f3ef", "#ef4135"), ("#1c1c1c", "#d8232a", "#f5c400"), ("#ae1c28", "#f3f3ef", "#21468b"),
         ("#ed2939", "#f3f3ef", "#ed2939"), ("#c60b1e", "#ffc400", "#c60b1e"), ("#1c1c1c", "#fae042", "#ed2939"), ("#006847", "#f3f3ef", "#ce1126"),
         ("#cd2a3e", "#f3f3ef", "#436f4d"), ("#0057b7", "#0057b7", "#ffd700")]


def unit(g, item, word, index):
    f = Frame.of(g, g.plan(item), g.survey.facing(item))
    L, D = f.long, f.deep
    f.y = float(np.median(g.site.ground.height(np.array([f.at(u, 1.) for u in np.linspace(-L/2, L/2, 9)]))))
    a, b = -L/2+.7, L/2-.7
    n, door = 8, -2.2
    pitch = (b-a)/n
    wall, trim = "#8d9091", "#2d86a5"
    # Concrete apron as far as the fast lane.
    f.flat(-L/2-3, L/2, -9.2, 1.75, .055, "#9d9c97", "stone")
    for i in range(1, 9):
        u = -L/2+L*i/9
        f.flat(u-.03, u+.03, door, 1.7, .062, "#777873", "stone")
    f.flat(a, b, door, 0, 4.0, "#b9bbb8", up=-1)
    # Garages: one opening of 3.9 m between every pair of blade walls.
    back = -9.
    f.wall(a, b, back, 0, 3.9, "#39424a")
    f.flat(a, b, back, door, .07, "#50565a", "stone")
    f.flat(a, b, back, door, 3.85, "#3a4045", up=-1)
    for i in range(n+1):
        u = a+pitch*i
        f.box(u-.32, u+.32, door-.3, door+.05, 0, 4.0, wall, "stone", skip="tdb")
        if i % 2 == 0:
            f.side(back, door-.3, u-.06, 0, 3.85, "#e2e4e3", side=-1)
            f.side(back, door-.3, u+.06, 0, 3.85, "#e2e4e3")
        # Raked blue fin, wider at the head.
        for w in (-1, 1):
            f.quad([(u+.13*w, door+.05, 0), (u+.13*w, door+.45, 0), (u+.13*w, -.25, 4.0), (u+.13*w, door+.05, 4.0)], trim, out=(w, 0, 0))
        f.quad([(u-.13, door+.45, 0), (u+.13, door+.45, 0), (u+.13, -.25, 4.0), (u-.13, -.25, 4.0)], trim, out=(0, 1, -.3))
    for i in range(n):
        u = a+pitch*(i+.5)
        f.wall(u-pitch/2+.32, u+pitch/2-.32, door, 3.55, 4.0, "#6f7678", "metal")      # rolled shutter
        f.flat(u-1.4, u+1.4, -6.6, -6.4, 3.8, "#fff8e4", "lamp", -1)
        f.flat(u-1.4, u+1.4, -3.9, -3.7, 3.8, "#fff8e4", "lamp", -1)
        f.wall(u-1.7, u+1.7, back+.05, 1.0, 2.9, "#d9dcdc")
        f.box(u-1.9, u-.2, back+.1, back+.8, 0, .95, ("#a83232", "#30363b")[i % 2], skip="bd")
        f.box(u+.5, u+1.9, back+.1, back+.8, 0, 1.7, "#4b5359", skip="bd")
    # First floor over the working lane.
    e0, e1 = -L/2, L/2
    f.wall(e0, e1, .02, 3.95, 4.5, "#eceeea")
    f.wall(e0+.5, e1-.5, 0, 4.5, 5.6, "#e0ae2c")
    f.mullions(e0+.5, e1-.5, 0, 4.5, 5.6, pitch, "#b08a26", .03)
    f.wall(e0+.5, e1-.5, 0, 5.6, 8.35, GLASS, "glass")
    f.mullions(e0+.5, e1-.5, 0, 5.6, 8.35, pitch/3, "#46535a", .045, (5.65, 7.65, 8.3))
    f.wall(e0, e1, .02, 8.35, 8.75, "#9aa09f")
    f.quad([(e0, 0, 8.75), (e1, 0, 8.75), (e1, .3, 9.95), (e0, .3, 9.95)], NAVY, out=(0, 1, 0))
    for i in range(6):
        u = e0+L*(i+.5)/6
        f.text("MELBOURNE", u-2., u+2., .32, 8.95, 9.78)
    f.quad([(e0, -.05, 8.75), (e1, -.05, 8.75), (e1, .25, 9.95), (e0, .25, 9.95)], "#59636a", out=(0, -1, 0))
    f.flat(e0, e1, -.05, .3, 9.95, STEEL, "metal")
    f.beam((e0, .1, 10.35), (e1, .1, 10.35), .06, STEEL)
    # Mesh sunshade: brackets and thin slats.
    for i in range(n+1):
        u = a+pitch*i
        f.beam((u, 0, 8.55), (u, 1.45, 8.72), .08, "#5b6669")
        f.beam((u, 0, 7.75), (u, 1.2, 8.62), .06, "#5b6669")
        f.beam((u, .1, 9.9), (u, .1, 10.35), .05, STEEL)
    for v in (.45, .8, 1.15, 1.45):
        f.quad([(e0+.4, v-.13, 8.6+v*.1), (e1-.4, v-.13, 8.6+v*.1), (e1-.4, v+.1, 8.66+v*.1), (e0+.4, v+.1, 8.66+v*.1)], "#7e8a8c", "metal")
        f.quad([(e0+.4, v-.13, 8.59+v*.1), (e1-.4, v-.13, 8.59+v*.1), (e1-.4, v+.1, 8.65+v*.1), (e0+.4, v+.1, 8.65+v*.1)], "#58646a", "metal", (0, 0, -1))
    f.flat(e0, e1, -9.6, 0, 8.72, "#a5a6a2", "stone")
    f.wall(e0, e1, -9.55, 8.72, 9.75, "#7d8486")
    # Vaulted hall behind the terrace.
    height, vs = vault(f, e0, e1, -D, -9.6, 9.6, 12.1, "#a9adae", 10, .3, wall, -.6, 3.05)
    for k, letter in enumerate(word):
        u = 0 if len(word) == 1 else (-9.1, 9.1)[k]
        glyph(f, letter, u, -D+3., -12.4, 11.6, height, vs)
    for v in (-D+1., -10.6):
        h = float(height(v))
        f.beam((e0, v, h+1.0), (e1, v, h+1.0), .05, "#c6cbca")
        for u in np.linspace(e0, e1, 7):
            f.beam((u, v, h), (u, v, h+1.), .05, "#c6cbca")
    f.wall(e0, e1, -D, -.6, 9.6, wall, "stone", -1)
    f.wall(e0+1, e1-1, -D-.03, 5.4, 7.6, GLASS, "glass", -1)
    for i in range(n):
        u = a+pitch*(i+.5)
        f.wall(u-1.7, u+1.7, -D-.03, 0, 3.6, "#c2c6c6", "metal", -1)
    # Ends of the front block, with their glazed return.
    for u, w in ((e0, -1), (e1, 1)):
        f.side(-9.6, door, u, -.6, 8.75, wall, "stone", w)
        f.side(door, 0, u, 4.0, 5.6, "#dfe1dd", side=w)
        f.side(door, 0, u, 5.6, 8.75, GLASS, "glass", w)
        f.side(-9.6, .1, u, 8.72, 9.9, "#4a555c", side=w)
        for v in (-5.8, -13, -20, -27):
            f.side(v-.04, v+.04, u+.03*w, 0, 9., "#6d7273", side=w)
        # The upper floor flies over the crews: the ends rest at the doors.
        f.box(u-.3, u+.3, -.3, .3, 3.9, 8.75, "#3c4a4b", "metal", skip="t")
        f.box(u-.3, u+.3, door-.5, door, 0, 4.0, "#3c4a4b", "metal", skip="td")
    # Stair gap up to the next unit (towards Turn 1).
    g0, g1 = e0-3., e0
    f.wall(g0, g1, -4.6, -.6, 8.7, "#4c5557", "stone")
    f.flat(g0, g1, -D, -4.6, 8.7, "#8f9392", "stone")
    f.wall(g0, g1, -D+.2, -.6, 8.7, wall, "stone", -1)
    for k in range(4):
        lo, hi = k*2.2, (k+1)*2.2
        v = -2.8-k % 2*1.2
        f.beam((g0+.4 if k % 2 else g1-.4, v, lo), (g1-.4 if k % 2 else g0+.4, v, hi), 1.15, "#8b9294", "metal", .14)
    f.beam((g0, 0, 8.72), (g1, 0, 8.72), .3, "#3c4a4b")
    f.beam((g0, .1, 9.8), (g1, .1, 9.8), .06, STEEL)
    # Flags along the terrace rail.
    for i in range(6):
        u = e0+L*(i+.5)/6+1.
        f.beam((u, -.25, 8.8), (u, -.25, 13.2), .06, "#d9dcdb")
        tones = FLAGS[(index*6+i) % len(FLAGS)]
        for k, tone in enumerate(tones):
            f.both([(u-.55*k, -.25-.06*k, 11.9), (u-.55*(k+1), -.25-.06*(k+1), 11.82), (u-.55*(k+1), -.25-.06*(k+1), 13.0), (u-.55*k, -.25-.06*k, 13.1)], tone, out=(0, 1, 0))


def control(g, item):
    """Race control: ground floor on raked columns and two glass bands."""
    f = Frame.of(g, g.plan(item), g.survey.facing(item))
    L, D = f.long, f.deep
    f.y = float(np.median(g.site.ground.height(np.array([f.at(u, 1.) for u in np.linspace(-L/2, L/2, 9)]))))
    e0, e1 = -L/2, L/2
    pale, fascia, frame = "#b9bcbc", "#c9cbc8", "#4a565c"
    teal = "#4f8486"
    f.flat(e0, e1, -2.4, 1.6, .055, "#9d9c97", "stone")
    f.wall(e0+.4, e1-.4, -3.2, -.6, 3.8, "#a9acab", "stone")
    f.wall(e0+.9, e1-.9, -3.16, 1.0, 3.2, teal, "glass")
    f.mullions(e0+.9, e1-.9, -3.16, 1.0, 3.2, 2.9, frame, .05)
    f.flat(e0, e1, -3.2, 0, 3.8, "#c4c6c2", up=-1)
    for u in np.linspace(e0+.6, e1-.6, 10):
        f.beam((u, -2.9, 0), (u, -1.3, 3.8), .26, "#45525a", deep=.34)
    f.wall(e0, e1, 0, 3.8, 4.3, fascia)
    for lo, hi, v0, lean in ((4.3, 7.0, .05, .35), (8.0, 11.4, .3, .75)):
        ret = 6.
        f.quad([(e0, v0, lo), (e1, v0, lo), (e1, v0+lean, hi), (e0, v0+lean, hi)], teal, "glass", (0, 1, 0))
        f.mullions(e0, e1, v0, lo, hi, 1.5, "#33403f", .045, (lo+(hi-lo)*.36, lo+(hi-lo)*.7), lean)
        f.flat(e0, e1, -2, v0, lo, "#b4b6b2", up=-1)
        f.flat(e0, e1, -2, v0+lean, hi, fascia)
        for u, w in ((e0-.03, -1), (e1+.03, 1)):
            f.quad([(u, -ret, lo), (u, v0, lo), (u, v0+lean, hi), (u, -ret, hi)], teal, "glass", (w, 0, 0))
            for k in range(5):
                v = -ret+(ret+v0)*k/4
                f.side(v-.05, v+.05, u+.04*w, lo, hi, "#33403f", "metal", w)
            f.side(-ret, v0, u+.04*w, (lo+hi)/2-.05, (lo+hi)/2+.05, "#33403f", "metal", w)
    f.wall(e0, e1, 0, 7.0, 8.0, fascia)
    for u, w in ((e0, -1), (e1, 1)):
        f.side(-D, -3.2, u, -.6, 12.0, pale, "stone", w)
        f.side(-3.2, 0, u, 3.8, 12.0, pale, "stone", w)
        for v in np.arange(-D+4, -6, 4.):
            f.side(v-.03, v+.03, u+.03*w, 0, 12., "#949998", side=w)
        f.side(-20.4, -17.6, u+.04*w, 1.1, 3.1, teal, "glass", w)
        f.box(u-.25, u+.25, -.5, .1, 3.8, 12., "#5a666a", "metal", skip="t")
    f.wall(e0, e1, -D, -.6, 12.0, pale, "stone", -1)
    f.wall(e0+2, e1-2, -D-.03, 5, 7, GLASS, "glass", -1)
    f.wall(e0+2, e1-2, -D-.03, 8.8, 10.6, GLASS, "glass", -1)
    # Light front roof, a lower grey one with plant and solar panels behind.
    f.box(e0-.3, e1+.3, -9., .6, 11.9, 12.4, "#d9dcda", "metal")
    f.flat(e0, e1, -D, -9, 11.6, "#8f9291", "stone")
    f.box(e0, e1, -D, -D+.25, 11.4, 12.1, fascia, skip="d")
    for i in range(12):
        u = e0+2+i*(L-4)/12
        f.beam((u, .5, 12.1), (u, 1.9, 12.0), .07, "#6e7a7d")
    for v in (.9, 1.3, 1.7):
        f.quad([(e0, v-.14, 12.13), (e1, v-.14, 12.13), (e1, v+.1, 12.13), (e0, v+.1, 12.13)], "#7e8a8c", "metal")
        f.quad([(e0, v-.14, 12.1), (e1, v-.14, 12.1), (e1, v+.1, 12.1), (e0, v+.1, 12.1)], "#5d686b", "metal", (0, 0, -1))
    for r in range(3):
        for c in range(4):
            u, v = e0+3.5+c*8, -14-r*5
            f.quad([(u, v-2.6, 11.8), (u+6.4, v-2.6, 11.8), (u+6.4, v, 12.5), (u, v, 12.5)], "#1d2c42", "glass", (0, -1, 3))
            f.wall(u, u+6.4, v, 11.6, 12.5, "#6f7578")
    for u, v, w, d, h in ((-9, -29, 4, 2.4, 1.6), (0, -29, 3, 2.4, 2.), (8, -28.6, 5, 2.2, 1.4)):
        f.box(u, u+w, v, v+d, 11.6, 11.6+h, "#c5c8c6", "metal", skip="d")
    # External stair and blue landing box on the Turn 1 end.
    u = e0
    f.box(u-.2, u+3.5, -10.4, -6.4, 8.0, 12.9, "#3f74a8", skip="d")
    f.box(u-2.2, u, -10.6, -6.2, 7.65, 7.9, "#8b9294", "metal")
    f.g.rail(f.at(u-2.2, -10.6), f.at(u-2.2, -6.2), f.y+7.9, STEEL)
    f.beam((u-1.1, -10.6, 7.8), (u-1.1, -17.4, 4.0), 1.5, "#8b9294", deep=.2)
    f.box(u-2.2, u, -19.2, -17.4, 3.85, 4.05, "#8b9294", "metal")
    f.beam((u-1.1, -19.2, 3.9), (u-1.1, -26.2, .1), 1.5, "#8b9294", deep=.2)
    for w in (-1.85, -.35):
        f.beam((u+w, -10.6, 8.9), (u+w, -17.4, 5.0), .06, STEEL)
        f.beam((u+w, -17.4, 5.0), (u+w, -19.2, 5.0), .06, STEEL)
        f.beam((u+w, -19.2, 5.0), (u+w, -26.2, 1.1), .06, STEEL)
    for v in (-6.6, -10.4, -18.3):
        f.beam((u-1.9, v, 0), (u-1.9, v, 7.7 if v > -12 else 3.9), .16, "#5a666a")


def perches(g, item):
    """Ten covered team stands on the pit wall, monitors towards the track."""
    f = Frame.of(g, g.plan(item), None)
    look = g.site.pit.drive.centroid.coords[0]-f.o if g.site.pit else f.v
    if f.v@np.asarray(look) < 0:
        f = Frame.of(g, g.plan(item), -f.v)
    # Front of the frame is the pit lane, its back the wall.
    count = 10
    tones = ("#1f2f4a", "#8f2020", "#23282e", "#c96a1d", "#1f5a4c", "#2b5b8c", "#3a3f46", "#2f3c78", "#24282c", "#3c7d3c")
    for i in range(count):
        u = -f.long/2+f.long*(i+.5)/count
        k = f.shift(u, -.15)
        k.y = g.ground(k.at(0, -.7))
        t = tones[i]
        k.box(-3, 3, -1.45, 0, 0, .55, "#4d5458", "metal", skip="d")
        k.box(-3, 3, -1.55, .15, 2.95, 3.15, t)
        k.wall(-3, 3, -1.45, .55, 2.95, "#2a3138", side=1)
        k.wall(-3, 3, -1.47, .55, 1.6, t, side=-1)
        for w in (-1, 1):
            k.box(3*w-.05, 3*w+.05, -1.45, -.2, .55, 2.95, t, skip="td")
        for j in range(6):
            x = -2.5+j
            k.box(x-.42, x+.42, -1.4, -1.32, 1.75, 2.35, "#0c0f12", "glass", skip="bd")
            k.box(x-.2, x+.2, -.75, -.4, 1.05, 1.15, "#9b2f2f" if i == 1 else "#3a4249", skip="b")
            k.beam((x, -.58, .55), (x, -.58, 1.05), .07, STEEL)
        k.beam((-3, -.95, 1.42), (3, -.95, 1.42), .5, "#30373c", deep=.05)


def gantry(g, item, beam, lights, word=None):
    """Two posts and a box beam across the course."""
    q = g.survey.points(item)
    a, b = (q[0]+q[1])/2, (q[2]+q[3])/2
    f = Frame(g, (a+b)/2, rot((b-a)/np.hypot(*(b-a))), 0)
    s = g.site.frames
    k = int(((s[:, :2]-f.o)**2).sum(1).argmin())
    travel = rot(s[k, 3:5])*-1        # normal to the right of travel
    if f.v@travel > 0:
        f = Frame(g, f.o, -f.v, 0)      # the front meets the oncoming cars
    f.y = float(s[k, 2])
    half = math.dist(a, b)/2
    while half < 16 and not (g.free(f.at(half, 0), .35) and g.free(f.at(-half, 0), .35)):
        half += .25
    for u in (-half, half):
        y = g.ground(f.at(u, 0))-f.y
        g.post(f.at(u, 0), .3, f.y+y-.3, f.y+7.6, "#8d979c", "metal")
        f.box(u-.6, u+.6, -.6, .6, y-.2, y+.35, "#a7a6a0", "stone", skip="d")
    f.box(-half-.3, half+.3, -.45, .45, 6.5, 7.7, beam)
    if word:
        for w in (-.5, .5):
            c = w*half
            f.text(word, c-2.6, c+2.6, .47, 6.65, 7.55, beam)
    else:
        for i in range(8):
            u = -half+2*half*i/8
            f.quad([(u+.1, .47, 6.55), (u+.35, .47, 6.55), (u+half/4, .47, 7.6), (u+half/4-.25, .47, 7.6)], "#d5d9d8", out=(0, 1, 0))
    if lights:
        for u in (-2.6, 2.6):
            f.beam((u, .1, 6.5), (u, .1, 6.1), .08, "#30363a")
        f.beam((-3.2, .1, 6.12), (3.2, .1, 6.12), .1, "#30363a")
        for i in range(5):
            u = -1.2+i*.6
            f.box(u-.27, u+.27, -.05, .18, 4.95, 6.1, "#15181b")
            for h, tone in ((5.85, "#6b5520"), (5.6, "#245b38"), (5.35, "#8f1f1a"), (5.1, "#8f1f1a")):
                f.wall(u-.1, u+.1, .2, h-.09, h+.09, tone, "lamp")


# -- event stands ------------------------------------------------------------
def dressing(g, stands):
    """Roofs, cloth and suites over the seating of the generic builder."""
    survey = g.survey
    for item in g.items:
        name = item.get("name") or ""
        if item["kind"] != "grandstand" and name != "Prost stand":
            continue
        foot = g.plan(item).buffer(1.)
        rows = [s for s in stands if foot.contains(shp.Point(s["slices"][len(s["slices"])//2]["f"]["x"], s["slices"][len(s["slices"])//2]["f"]["z"]).buffer(.1))
                or foot.contains(shp.Point(np.mean([[c["f"]["x"], c["f"]["z"]] for c in s["slices"]], 0)).buffer(.1))]
        for s in rows:
            F = np.array([[c["f"]["x"], c["f"]["z"], c["f"]["y"]] for c in s["slices"]])
            B = np.array([[c["b"]["x"], c["b"]["z"], c["b"]["y"]] for c in s["slices"]])
            if name in ROOFS:
                canopy(g, F, B, *ROOFS[name], raking=name == "Prost stand")
                s["roof"] = True
            if name == "Lauda stand":
                n = len(F)
                canopy(g, F[n//2-3:n//2+3], B[n//2-3:n//2+3], 4.5, 2.6)
            if name in ("Fangio stand", "Senna stand", "Prost stand"):
                premium(g, F, B, s["rows"], 9 if name == "Fangio stand" else 7)
            cloth(g, F, B, 2.9 if name in ROOFS else 1., name)
            if name == "Brabham stand":
                suites(g, F, B, 6, "vault")
            elif name == "Jones stand":
                suites(g, F, B, 6, "gable")
            elif name.startswith("Mercedes"):
                suites(g, F, B, 2, "flat")


def panel(g, pts, tint, out, mat="painted", both=False):
    """World space panel turned towards out (x, z, h)."""
    q = np.asarray(pts, float)
    n = np.cross(q[1]-q[0], q[2]-q[0])+np.cross(q[2]-q[0], q[-1]-q[0])
    if n@np.asarray(out, float) > 0:
        q = q[::-1]
    for w in ([q, q[::-1]] if both else [q]):
        g.m[mat].add([tuple(map(float, r)) for r in w], [i for k in range(1, len(w)-1) for i in (0, k, k+1)], tint)


def outward(F, B):
    d = B[:, :2]-F[:, :2]
    return d/np.hypot(*d.T)[:, None]


def canopy(g, F, B, deep, rise, raking=False):
    """Continuous white mono-pitch: high at the back, thin, on white posts."""
    d = outward(F, B)
    size = np.hypot(*(B-F)[:, :2].T)
    deep = np.minimum(deep, size-.5)
    slope = (B[:, 2]-F[:, 2])/size
    rear = np.column_stack((B[:, :2]+d*.7, B[:, 2]+rise+.35))
    front = np.column_stack((B[:, :2]-d*deep[:, None], B[:, 2]+rise-.25))
    foot = np.column_stack((B[:, :2]-d*(deep-.5)[:, None], B[:, 2]-slope*(deep-.5)))
    low = np.array([0, 0, .28])
    for i in range(len(F)-1):
        o = (*d[i], 0)
        panel(g, (front[i], front[i+1], rear[i+1], rear[i]), WHITE, (0, 0, 1), "painted")
        panel(g, (front[i]-low, front[i+1]-low, rear[i+1]-low, rear[i]-low), "#d3d5d1", (0, 0, -1))
        panel(g, (front[i]-low, front[i+1]-low, front[i+1], front[i]), "#f4f4f0", tuple(-c for c in o))
        panel(g, (rear[i]-low, rear[i+1]-low, rear[i+1], rear[i]), "#e2e3df", o)
    for i in range(len(F)):
        # seams, rafters and posts
        g.beam(front[i]+(0, 0, .03), rear[i]+(0, 0, .03), .12, "#cdd0cd", "painted", .05)
        g.beam(front[i]-low*1.4, rear[i]-low*1.4, .1, "#e6e7e3", "painted", .24)
        g.beam(foot[i], (foot[i, 0], foot[i, 1], front[i, 2]-.25), .12, "#e9e9e5", "painted")
        if raking:
            g.beam((*(B[i, :2]+d[i]*1.6), g.ground(B[i, :2]+d[i]*1.6)), rear[i]-low, .2, "#e4e5e1", "painted")
        else:
            g.beam((*(B[i, :2]+d[i]*.15), B[i, 2]), rear[i]-low, .12, "#e9e9e5", "painted")
    for i in (0, len(F)-1):
        t = F[i, :2]-F[1 if i == 0 else -2, :2]
        panel(g, (front[i]-low, rear[i]-low, rear[i], front[i]), "#e8e8e4", (*t, 0), both=True)


def premium(g, F, B, count, last, tint="#b23038"):
    """Red seats on the rear rows. Treads follow stands.py pitch."""
    from stands import PITCH
    d = outward(F, B)
    size = np.hypot(*(B-F)[:, :2].T)
    n = np.maximum(2, np.rint(size/PITCH)).astype(int)
    rise = (B[:, 2]-F[:, 2])/(n-1)
    for i in range(len(F)-1):
        for r in range(max(0, min(n[i], n[i+1])-last), min(n[i], n[i+1])):
            q = [(*(F[j, :2]+d[j]*(r+e)*PITCH), F[j, 2]+r*rise[j]+.035) for j, e in ((i, .12), (i+1, .12), (i+1, .97), (i, .97))]
            panel(g, q, tint, (0, 0, 1))


def cloth(g, F, B, over, name):
    """Black shade cloth on the rear and the ends, with a pale printed band."""
    d = outward(F, B)
    R = np.column_stack((B[:, :2]+d*.32, B[:, 2]+over))
    low = np.array([g.ground(p)-.3 for p in R[:, :2]])
    for i in range(len(F)-1):
        if name in ("Brabham stand", "Jones stand") or name.startswith("Mercedes"):
            break
        o = (*(d[i]+d[i+1]), 0)
        q = lambda j, h: (R[j, 0], R[j, 1], h)
        panel(g, (q(i, low[i]), q(i+1, low[i+1]), q(i+1, R[i+1, 2]), q(i, R[i, 2])), CLOTH, o, "stone")
        panel(g, (q(i, B[i, 2]), q(i+1, B[i+1, 2]), q(i+1, R[i+1, 2]), q(i, R[i, 2])), "#33393e", tuple(-c for c in o), "stone")
        if i % 3 == 1:
            e = d[i]*.05
            h = low[i]+2.2
            panel(g, [(R[j, 0]+e[0], R[j, 1]+e[1], k) for j, k in ((i, h), (i+1, h), (i+1, h+1.5), (i, h+1.5))], "#d9dcda", o)
    for i, j in ((0, 1), (-1, -2)):
        t = F[i, :2]-F[j, :2]
        t = t/np.hypot(*t)*.3
        a, b = F[i, :2]+t, R[i, :2]+t
        if not g.free((a+b)/2, .2) or not g.free(a, .2):
            continue
        ha, hb = g.ground(a)-.3, g.ground(b)-.3
        panel(g, ((*a, ha), (*b, hb), (*b, B[i, 2]+1.), (*a, F[i, 2]+.9)), CLOTH, (*t, 0), "stone", True)


def suites(g, F, B, count, style):
    """Private boxes on the platform behind and above the open rows."""
    d = outward(F, B).mean(0)
    c = (B[0, :2]+B[-1, :2])/2
    f = Frame(g, c, -d, 0)
    long = math.dist(B[0, :2], B[-1, :2])
    low = min(g.ground(f.at(u, -4)) for u in np.linspace(-long/2, long/2, 7))
    f.y = float(B[:, 2].max())+.25
    under = low-f.y-.3
    deep = dict(vault=9.2, gable=6.8, flat=5.6)[style]
    pitch = long/count
    for i in range(count):
        gap = .5 if style == "gable" else 1.6
        if style == "gable" and i == count-1:
            continue        # the last block carries no boxes
        k = f.shift(-long/2+pitch*(i+.5), -.5)
        a, b = -pitch/2+gap/2, pitch/2-gap/2
        k.box(a, b, -deep, 0, -.3, 0, "#80868a", "metal", skip="t")
        k.flat(a, b, -deep, 0, 0, "#8c8f8d", "stone")
        k.wall(a, b, 0, under if style == "vault" else -.9, -.3, CLOTH, "stone")
        k.wall(a, b, -deep, under, 3.0, CLOTH if style != "vault" else "#c9ccca", "stone", -1)
        for u, w in ((a, -1), (b, 1)):
            k.side(-deep, 0, u, under, -.3, CLOTH, "stone", w)
            k.side(-deep, -1.6, u, 0, 2.9, "#e4e4df", side=w)
        k.wall(a, b, -1.6, 0, 2.9, GLASS, "glass")
        k.mullions(a, b, -1.6, 0, 2.9, 2.6, "#e6e6e2", .05)
        k.beam((a, -.05, 1.05), (b, -.05, 1.05), .07, STEEL)
        k.wall(a, b, -.03, .12, 1.0, "#7d949c", "glass")
        for u in (a+.1, (a+b)/2, b-.1):
            k.beam((u, -.1, 0), (u, -.1, 2.95), .1, "#e9e9e5", "painted")
        if style == "vault":
            # The barrel spans the block, its axis points at the track.
            q = Frame(g, k.at((a+b)/2, -deep/2), k.u, k.y)
            vault(q, -deep/2-.2, deep/2+.5, -(b-a)/2, (b-a)/2, 2.9, 5.1, WHITE, 8, .2, "#e2e2dd", 2.8)
        elif style == "gable":
            for s0, s1, out in ((.4, -deep/2, 1), (-deep-.3, -deep/2, -1)):
                k.quad([(a-.25, s0, 2.95), (b+.25, s0, 2.95), (b+.25, s1, 4.6), (a-.25, s1, 4.6)], WHITE, out=(0, out, 3))
                k.wall(a-.25, b+.25, s0, 2.65, 2.95, "#dcdcd7", side=out)
            for u, w in ((a, -1), (b, 1)):
                k.both([(u, .3, 2.9), (u, -deep-.2, 2.9), (u, -deep/2, 4.55)], "#e6e6e1", out=(w, 0, 0))
        else:
            slab_roof(k, a-.4, b+.4, -deep-.3, 1.6, 3.0, 3.45, 5., post="#e4e4e0", lines=(-deep+.2,))


# -- hospitality -------------------------------------------------------------
def runs(g, item, cuts):
    """Frames of a pavilion that follows the bends of its front edge."""
    q = g.survey.points(item)
    look = g.survey.facing(item)
    front = q[cuts]
    deep = float(np.median([shp.LineString(q).distance(shp.Point(p)) for p in [g.plan(item).representative_point().coords[0]]]))
    for a, b in zip(front[:-1], front[1:]):
        v = rot((b-a)/math.dist(a, b))
        if v@look < 0:
            v = -v
        f = Frame(g, (a+b)/2, v, 0)
        f.y = float(np.median(g.site.ground.height(np.array([f.at(u, -deep) for u in np.linspace(-20, 20, 7)]))))
        f.long = math.dist(a, b)
        yield f


def hospitality(g):
    find = lambda n: g.find(n)[0]
    frame = lambda n: Frame.of(g, g.plan(find(n)), g.survey.facing(find(n)))
    for f in runs(g, find("Pit entry suites"), [0, 1, 3, 6, 9]):
        tent(f, f.long, 14., 6.9, 9., 2, "#23292f")
    exits = list(runs(g, find("Pit exit suites"), [0, 1, 2]))
    for f in exits:
        tent(f, f.long, 19., 6.8, 9.6, 2, "#23292f")
    f = frame("Chicane pavilion")
    tent(f, f.long, f.deep, 6.8, 10., 2, "#23292f")
    f = frame("DRS club")
    n = max(1, round(f.long/15))
    for i in range(n):
        tent(f.shift(-f.long/2+f.long*(i+.5)/n), f.long/n-1, min(12., f.deep), 3.4, 5.8, 1)
    f = frame("Ricciardo suites")
    f.o = f.at(0, -1)
    f.flat(-f.long/2, f.long/2, -f.deep+2, 1, 1.5, "#8c8f8d", "stone")
    f.box(-f.long/2, f.long/2, -f.deep+2, 1, -.5, 1.48, CLOTH, "stone", skip="td")
    for i in range(3):
        k = f.shift(-f.long/2+f.long*(i+.5)/3, 0, 1.5)
        L = f.long/3-1.2
        tent(k, L, min(9., f.deep-3.4), 2.9, 4.8, 1)
    f = frame("Tent at Turn 13")
    tent(f, f.long, f.deep, 3.4, 6., 1, DARK, "panel")
    # Terrace inside Turns 12 and 13: two gabled runs and a deck.
    q = g.survey.points(find("The terrace"))
    for a, b, d, h in ((q[0], q[1], 7., 5.), (q[2], q[3], 9.5, 6.)):
        v = rot((b-a)/math.dist(a, b))
        f = Frame(g, (a+b)/2, v if g.plan(find("The terrace")).distance(shp.Point((a+b)/2+v*3)) > 1 else -v, 0)
        f.y = g.ground(f.at(0, -d/2))
        tent(f, math.dist(a, b), d, 3., h, 1)
        k = Frame(g, f.at(0, -d), -f.v, f.y)
        k.box(-math.dist(a, b)/2, math.dist(a, b)/2, 0, 7., -.4, .35, "#a48b6b", "stone", skip="db")
        for u in np.linspace(-math.dist(a, b)/2+3, math.dist(a, b)/2-3, 5):
            g.beam(k.p(u, 4, .35), k.p(u, 4, 2.6), .06, STEEL)
            k.quad([(u-1.5, 2.5, 2.4), (u+1.5, 2.5, 2.4), (u, 4, 3.)], "#f1f1ec", out=(0, -1, 2))
            k.quad([(u-1.5, 5.5, 2.4), (u+1.5, 5.5, 2.4), (u, 4, 3.)], "#f1f1ec", out=(0, 1, 2))
            for w in (-1.5, 1.5):
                k.quad([(u+w, 2.5, 2.4), (u+w, 5.5, 2.4), (u, 4, 3.)], "#f1f1ec", out=(w, 0, 2))
    laneway(g, frame("Laneway"))
    deck13(frame("Deck @13"))
    raceclub(frame("Race club suites"))
    item = find("Accessible platform")
    for f in runs(g, item, [0, 1, 2, 3]):
        f.y -= 0
        a, b = -f.long/2, f.long/2
        f.box(a, b, -6.4, 0, -.4, 1.2, DARK, skip="d", top="#8d918f")
        f.beam((a, -.1, 2.25), (b, -.1, 2.25), .07, STEEL)
        f.beam((a, -.1, 1.75), (b, -.1, 1.75), .05, STEEL)
        slab_roof(f, a, b, -6.6, .3, 4.25, 4.5, 4.2, post="#d9dcda", from_=1.2)
        f.wall(a, b, -6.35, 1.2, 4.0, "#e2e3df", side=-1)
        f.wall(a, b, -6.3, 1.2, 4.0, "#c6cac8")
    f.box(b+1, b+7, -4, -1.5, -.3, 2.6, "#24599a", skip="d")


def laneway(g, f):
    """Row of branded two-level pavilions, no brand shown."""
    x, w = -f.long/2, (11, 8, 13, 9, 10, 12, 9, 13)
    k = f.long/sum(w)
    looks = ((DARK, True), (WHITE, False), ("#3f5866", True), ("#e6e2d8", False), ("#5c1f24", True), (WHITE, True), (DARK, False), ("#e9e9e4", True))
    for s, (tone, terrace) in zip(w, looks):
        a, b = x+.35, x+s*k-.35
        x += s*k
        d = min(10., f.deep-.6)
        f.box(a, b, -d, 0, -.5, 3.5, tone, skip="fdt")
        f.wall(a, b, 0, -.5, .3, tone)
        f.wall(a, b, -.15, .3, 2.9, GLASS, "glass")
        f.mullions(a, b, -.1, .3, 2.9, 2.1, "#dfe1dd", .05)
        f.wall(a, b, 0, 2.9, 3.5, tone)
        f.flat(a, b, -d, 0, 3.5, "#8c8f8d", "stone")
        r = -4. if terrace else -.05
        f.box(a, b, -d, r, 3.5, 6.7, tone, skip="fd", top="#dcdedb")
        f.wall(a, b, r-.1, 3.5, 6.7, GLASS, "glass")
        f.mullions(a, b, r-.05, 3.5, 6.7, 2.1, "#dfe1dd", .05, (6.1,))
        f.wall(a, b, r+.02, 6.15, 6.72, tone)
        if terrace:
            f.wall(a, b, -.05, 3.6, 4.5, "#7d949c", "glass")
            f.beam((a, -.05, 4.58), (b, -.05, 4.58), .07, STEEL)
            slab_roof(f, a, b, r-.2, .2, 6.55, 6.3, 4., post="#dfe1dd", from_=3.5, lines=(-.1,))
        f.box(a+1, a+2.6, -d+1, -d+2.4, 6.7, 7.5, "#a9adac", "metal", skip="d")
    f.text("THE LANEWAY", -5, 5, .04, 2.95, 3.45, "#20262b")


def deck13(f):
    """Two-deck terrace of Turn 13 under one thin white roof."""
    a, b, D = -f.long/2, f.long/2, f.deep
    f.box(a, b, -D, 0, -.6, 4.3, "#24303c", skip="fdt")
    f.wall(a, b, 0, -.6, 1.0, "#24303c")
    f.wall(a, b, -.25, 1.0, 3.7, "#2c3b46", "glass")
    f.mullions(a, b, -.2, 1.0, 3.7, 2.5, "#11161a", .05)
    f.box(a, b, -.3, .35, 3.7, 4.3, "#e4e5e1", skip="b")
    f.flat(a, b, -D, 0, 4.3, "#8c8f8d", "stone")
    f.wall(a, b, .3, 4.4, 5.35, "#7d949c", "glass")
    f.wall(a, b, .24, 4.4, 5.35, "#7d949c", "glass", -1)
    f.beam((a, .27, 5.42), (b, .27, 5.42), .07, STEEL)
    f.wall(a, b, -D+3, 4.3, 7.9, GLASS, "glass")
    f.mullions(a, b, -D+3, 4.3, 7.9, 5., "#11161a", .06)
    f.wall(a, b, -D, 4.3, 8.0, "#24303c", side=-1)
    for u, w in ((a, -1), (b, 1)):
        f.side(-D, -D+3, u, 4.3, 7.9, "#24303c", side=w)
    slab_roof(f, a-.5, b+.5, -D-.4, 1.0, 8.3, 9., 5., from_=4.3, lines=(-.4,))
    for u in np.arange(a+10, b, 20.):
        f.text("ALBERT PARK", u-3, u+3, .03, -.02, .85, "#24303c")
    stairs(f, b+.3, 4.3, 1)


def stairs(f, u, top, w):
    """Two flights of scaffold stair beside the end wall."""
    for k in range(2):
        v = -2.2-k*2.
        p, q = (u+.8*w, u+5.8*w) if k == 0 else (u+5.8*w, u+.8*w)
        f.beam((p, v, 0+top/2*k), (q, v, top/2*(k+1)), 1.5, "#8f9698", deep=.16)
        for s in (-.72, .72):
            f.beam((p, v+s, 1+top/2*k), (q, v+s, 1+top/2*(k+1)), .05, STEEL)
    for c, h in ((u+.8*w, top), (u+5.8*w, top/2)):
        for v in (-1.4, -5.):
            f.beam((c, v, -.3), (c, v, h+1), .08, STEEL)


def raceclub(f):
    """Modular double-deck club outside Turn 11."""
    a, b, D = -f.long/2, f.long/2, f.deep
    f.box(a, b, -D, 0, -.5, 3.3, "#e2e3df", skip="fdt")
    f.wall(a, b, 0, -.5, .7, "#f0f0ec")
    f.wall(a, b, -.15, .7, 2.8, GLASS, "glass")
    f.mullions(a, b, -.1, .7, 2.8, 3., "#f0f0ec", .09)
    f.wall(a, b, 0, 2.8, 3.3, "#f0f0ec")
    f.flat(a, b, -D, 0, 3.3, "#8c8f8d", "stone")
    for v in (-.06, -D+.06):
        f.beam((a, v, 4.4), (b, v, 4.4), .07, "#2b3135")
        f.beam((a, v, 3.85), (b, v, 3.85), .05, "#2b3135")
        for u in np.arange(a, b+.1, 3.):
            f.beam((u, v, 3.3), (u, v, 4.4), .06, "#2b3135")
    slab_roof(f, a/2, b/2, -D+.3, .2, 6.7, 6.9, 5., post="#e4e4e0", from_=3.3)
    stairs(f, b+.2, 3.3, 1)


def compound(g):
    """Paddock marquees and support paddock, read on the 2018 picture."""
    face = np.array([-.713, .701])
    # Team hospitality behind the pits: x, z of the centre, length, depth.
    rows = [(-30.5, 428, 26, 15), (-10., 451, 38, 15), (16.5, 480, 33, 15), (40, 507, 25, 15)]
    for x, z, l, d in rows:
        f = Frame(g, (x, z), -face, g.ground((x, z)))
        n = max(1, round(l/9))
        for i in range(n):
            tent(f.shift(-l/2+l*(i+.5)/n, d/2), l/n-.4, d, 3.6, 6., 1, "#dfe1dd", trim=0)
    for x, z, l, d, e, r in ((-75, 384, 30, 21, 4, 7.4), (-31, 392, 45, 12, 3.6, 6.), (3, 412, 17, 12, 3.6, 6), (64, 458, 20, 15, 4, 7),
                             (81, 545, 20, 13, 3.4, 5.6), (62, 596, 16, 11, 3.4, 5.6), (-98, 296, 36, 20, 4.4, 8), (-160, 286, 22, 20, 4, 7),
                             (-133, 257, 20, 14, 3.4, 5.6), (-203, 246, 34, 10, 3.2, 5), (-164, 240, 38, 10, 3.2, 5), (-88, 338, 14, 9, 3, 5),
                             (-99, 348, 14, 9, 3, 5), (-105, 339, 14, 9, 3, 5)):
        f = Frame(g, (x, z), face if r > 5.5 else rot(face), g.ground((x, z)))
        if x == -203:
            f = Frame(g, (x, z), (.25, .97), f.y)
        if x == -164:
            f = Frame(g, (x, z), (-.36, .93), f.y)
        if g.free(f.o, 6):
            tent(f.shift(0, d/2), l, d, e, r, 1, "#dfe1dd", "panel", trim=0)
    # Grey office modules of the broadcast area.
    for x, z in ((33, 422), (45, 434), (22, 436), (34, 448), (46, 460), (58, 432)):
        Frame(g, (x, z), face, g.ground((x, z))).box(-8, 8, -5, 5, -.4, 3.2, "#a2a59f", "metal", skip="d", top="#b5b7b0")
    # Transporters of the support categories in two ranks.
    tones = (WHITE, "#d9dbd8", "#e8e6de", WHITE, "#b8322c", "#d8b13a", "#2f3f5c", WHITE, "#c9ccca", "#3c4247")
    for (x0, z0), (x1, z1), n in (((82, 556), (126, 598), 12), ((150, 632), (190, 674), 11)):
        for i in range(n):
            t = i/(n-1)
            c = np.array([x0+(x1-x0)*t, z0+(z1-z0)*t])
            f = Frame(g, c, rot(face), g.ground(c))
            tone = tones[(i*7+n) % len(tones)] if n == 11 else tones[i % 4]
            f = Frame(g, c, (.75, -.66), f.y)
            f.box(-1.25, 1.25, -7, 6.6, 1.15, 4.0, tone, skip="d", top=WHITE)
            f.box(-1.2, 1.2, 7.2, 9.4, .5, 3.2, tones[(i*3+1) % len(tones)], skip="d")
            f.box(-1.1, 1.1, -6.4, -3, .1, 1.15, "#202326", "stone", skip="td")
            f.box(-1.1, 1.1, 5, 8.8, .1, 1.15, "#202326", "stone", skip="td")


# -- permanent landmarks -----------------------------------------------------
def heritage(g, item):
    """Lake Oval stand of 1926: brick base, red hipped roof, timbered gables."""
    q = g.survey.points(item)
    look = np.array([-1., 0.])
    back = [np.array(p) for p in ((-568.3, -647.), (-567.1, -603.), (-539.7, -560.3))]
    brick, tile, cream, red = "#8f4334", "#94433a", "#e6e0d2", "#7d2f2a"
    D = 21.
    for n, (a, b) in enumerate(zip(back[:-1], back[1:])):
        v = rot((b-a)/math.dist(a, b))
        v = v if v@look > 0 else -v
        f = Frame(g, (a+b)/2, v, 0)
        L = math.dist(a, b)
        f.y = float(np.median([g.ground(f.at(u, -D/2)) for u in (-L/2, 0, L/2)]))
        # The bend is at the south end of the first wing and north of the second.
        s = 1 if f.u@(b-a) > 0 else -1
        e0, e1 = -L/2, L/2
        # Rear wall to the course: brick, arched openings, cream band above.
        f.wall(e0, e1, 0, -.6, 6.2, brick, "stone")
        f.wall(e0, e1, -.05, 6.2, 7.9, cream)
        f.mullions(e0, e1, -.05, 6.2, 7.9, 1.6, red, .07, (6.25, 7.85))
        m = max(3, round(L/5.2))
        for i in range(m):
            u = e0+L*(i+.5)/m
            arc = [(u+1.15*math.cos(t), .04, 2.6+1.15*math.sin(t)) for t in np.linspace(0, math.pi, 8)]
            f.quad([(u-1.4, .03, 0), (u+1.4, .03, 0), *[(u+1.4*math.cos(t), .03, 2.6+1.4*math.sin(t)) for t in np.linspace(0, math.pi, 8)]], cream, out=(0, 1, 0))
            f.quad([(u-1.15, .06, 0), (u+1.15, .06, 0), *[(x, .06, h) for x, _, h in arc]], "#2d2a28", out=(0, 1, 0))
            f.box(u+L/m/2-.3, u+L/m/2+.3, 0, .3, -.4, 6.2, "#7f3a2d", "stone", skip="tdb")
        # Raked benches towards the oval.
        for r in range(11):
            v0 = -D-3.+r*1.15
            h = 1.9+r*.42
            f.flat(e0, e1, v0, v0+1.15, h, "#c9c5b8", "stone")
            f.wall(e0, e1, v0, h-.42, h, "#8d8a80", "stone", -1)
        f.wall(e0, e1, -D-3., -.6, 1.6, brick, "stone", -1)
        f.wall(e0, e1, -D+9.7, 6.1, 7.6, "#4a3f39", side=-1)
        for u, w in ((e0, -1), (e1, 1)):
            f.quad([(u, 0, -.6), (u, -D-3., -.6), (u, -D-3., 1.9), (u, -D+9.7, 6.9), (u, 0, 6.9)], brick, "stone", (w, 0, 0))
        for u in np.linspace(e0+1, e1-1, 6):
            f.beam((u, -D-1.6, 1.6), (u, -D-1.6, 7.7), .22, "#5d2b26", "painted")
        # Hipped roof with deep eaves.
        o, eave, ridge, mid = 1.8, 7.7, 12.6, -D/2-.8
        rear, front = 1.2, -D-3.2
        hip0 = 8.5 if (s > 0) == (n == 0) else 0.
        hip1 = 8.5 if (s > 0) == (n == 1) else 0.
        x0, x1 = e0-(o if hip0 else 2.2), e1+(o if hip1 else 2.2)
        r0, r1 = x0+hip0, x1-hip1
        f.quad([(x0, rear, eave), (x1, rear, eave), (r1, mid, ridge), (r0, mid, ridge)], tile, "stone", (0, 1, 2))
        f.quad([(x0, front, eave), (x1, front, eave), (r1, mid, ridge), (r0, mid, ridge)], tile, "stone", (0, -1, 2))
        if hip0:
            f.quad([(x0, rear, eave), (x0, front, eave), (r0, mid, ridge)], tile, "stone", (-1, 0, 1))
        if hip1:
            f.quad([(x1, rear, eave), (x1, front, eave), (r1, mid, ridge)], tile, "stone", (1, 0, 1))
        f.flat(x0, x1, front, rear, eave-.05, "#3b3532", up=-1)
        for v, w in ((rear, 1), (front, -1)):
            f.wall(x0, x1, v, eave-.35, eave, "#e8e3d6", side=w)
        f.beam((r0, mid, ridge+.05), (r1, mid, ridge+.05), .3, red, "painted", .2)
        # Half-timbered gables over both long sides, lanterns on the ridge.
        for u in ((0.,) if n else (-L*.18,)) + ((L*.32*(-1 if hip0 else 1),) if n == 0 else ()):
            for v, w in ((rear, 1), (front, -1)):
                gable(f, u, v-.6*w, w, eave, mid, ridge, tile, cream, red)
        for u in ((r0+3, r1-3) if n == 0 else (r0+4,)):
            f.box(u-1.1, u+1.1, mid-1.1, mid+1.1, ridge-.9, ridge+1.3, cream, skip="d")
            for h in (ridge+.1, ridge+.5, ridge+.9):
                f.box(u-1.14, u+1.14, mid-1.14, mid+1.14, h, h+.14, red, skip="td")
            for w, z in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                p = [(u-1.6, mid-1.6), (u+1.6, mid-1.6), (u+1.6, mid+1.6), (u-1.6, mid+1.6)]
                i = {(0, -1): 0, (1, 0): 1, (0, 1): 2, (-1, 0): 3}[(w, z)]
                f.quad([(*p[i], ridge+1.3), (*p[(i+1) % 4], ridge+1.3), (u, mid, ridge+2.5)], tile, "stone", (w, z, 1))
            f.beam((u, mid, ridge+2.4), (u, mid, ridge+3.4), .08, red)


def gable(f, u, v, w, eave, mid, ridge, tile, cream, red):
    """Dormer gable that dies into the main slope."""
    half, tip = 4.6, eave+3.1
    slope = (ridge-eave)/abs(mid-v)
    k = v-w*(tip-eave)/slope
    f.quad([(u-half, v, eave), (u+half, v, eave), (u, v, tip)], cream, out=(0, w, 0))
    for s in (-1, 1):
        f.quad([(u+s*(half+.5), v+.5*w, eave-.25), (u, v+.5*w, tip+.1), (u, k, tip+.1), (u+s*half, v-.2*w, eave)], tile, "stone", (s, 0, 1.4))
        f.beam((u+s*(half+.4), v+.45*w, eave-.2), (u, v+.45*w, tip+.1), .16, "#efeadd", "painted", .3)
        for t in (.25, .5, .75):
            f.wall(u+s*half*t-.09, u+s*half*t+.09, v+.04*w, eave, eave+3.1*(1-t)-.12, red, side=w)
    f.wall(u-half*.93, u+half*.93, v+.05*w, eave, eave+.22, red, side=w)
    f.wall(u-.75, u+.75, v+.06*w, eave+.6, eave+1.7, "#5b2622", side=w)


def stadium(g):
    """Lakeside Stadium: blue track, folded roof stand and the lake stand."""
    c, v = np.array([-441.5, -628.]), np.array([.928, .372])
    blue = Batch("city-oval-161", roughness=.92, shadow=False, group="road")
    core = shp.LineString([c-v*42, c+v*42])
    outer, inner = core.buffer(46), core.buffer(36.5)
    from measured import drape
    keep = g.keep.buffer(1)
    for shape, tint, lift in ((outer.difference(inner), "#5f7fb8", .10), (inner, "#6d8a4a", .10)):
        drape(g.site, blue, shape.difference(keep), tint, lift, 4., 9.)
    obj = blue
    f = Frame.of(g, g.plan(g.find("Lakeside Stadium main stand")[0]), g.survey.facing(g.find("Lakeside Stadium main stand")[0]))
    a, b = -f.long/2, f.long/2
    for r in range(14):
        h = 1.2+r*.42
        f.flat(a, b, 3.5-(r+1)*.95, 3.5-r*.95, h, "#2c5aa6" if r % 7 else "#d8dad8")
        f.wall(a, b, 3.5-r*.95, h-.42, h, "#9a9f9f", "stone")
    f.wall(a, b, 3.5, -.5, .8, "#b9bcbb", "stone")
    f.wall(a, b, -f.deep, -.6, 8.6, "#c4c7c8", "stone", -1)
    f.wall(a, b, -9.8, 6.6, 8.6, GLASS, "glass")
    for u, w in ((a, -1), (b, 1)):
        f.quad([(u, 3.5, -.5), (u, 3.5, .9), (u, -9.8, 7.1), (u, -9.8, 8.6), (u, -f.deep, 8.6), (u, -f.deep, -.5)], "#c4c7c8", "stone", (w, 0, 0))
    n = 18
    for i in range(n):
        u0, u1 = a+f.long*i/n, a+f.long*(i+1)/n
        m = (u0+u1)/2
        for p, q, h, k in ((u0, m, 0, .9), (m, u1, .9, 0)):
            pts = [(p, -f.deep-.4, 9.4+h), (q, -f.deep-.4, 9.4+k), (q, 3.2, 11+k), (p, 3.2, 11+h)]
            f.quad(pts, "#e6e8e7", "metal")
            f.quad([(x, y, z-.12) for x, y, z in pts], "#bfc4c4", "metal", (0, 0, -1))
        f.beam((u0, -f.deep+.4, 8.6), (u0, -f.deep+.4, 9.5), .2, "#dfe2e2")
        f.beam((u0, -f.deep+.6, 8.7), (u0, 1.5, 10.8), .16, "#dfe2e2")
    item = g.find("Lakeside Stadium lake stand")[0]
    poly = shp.orient_polygons(g.plan(item))
    y = g.base(poly)
    k = Frame.of(g, poly, g.survey.facing(item))
    k.y = y
    # Offices with a red roof along the back, open terrace under a light roof.
    rear = poly.intersection(shp.Polygon([k.at(-99, -99), k.at(99, -99), k.at(99, -k.deep*.45), k.at(-99, -k.deep*.45)]))
    for p in polygons(rear):
        g.facade(shp.orient_polygons(p), y-.5, y+8.2, 2, 4.2, "#c9c6bd", "#3a4a55", "#a5564c", sill=.4)
    a, b = -k.long/2+3, k.long/2-3
    for r in range(12):
        h = .9+r*.46
        s0 = -1.-r*(k.deep*.45-1.5)/12
        k.flat(a, b, s0-(k.deep*.45-1.5)/12, s0, h, "#2c5aa6")
        k.wall(a, b, s0, h-.46 if r else -.4, h, "#9a9f9f", "stone")
    for i in range(12):
        u0, u1 = a+(b-a)*i/12, a+(b-a)*(i+1)/12
        slab_roof(k, u0+.15, u1-.15, -k.deep*.5, -2.5, 9.4, 10.4, 99, "#dfe3e3", "#aab1b3", from_=6.6, lines=(-k.deep*.5+.4,))
    return obj


def aquatic(g, item):
    """Sports and Aquatic Centre: shells laid out on the 2018 picture."""
    poly = shp.orient_polygons(g.plan(item).simplify(.8))
    y = g.base(poly)
    pale, green, rim = "#c9c8bf", "#8e9c8b", "#b9beb8"
    g.extrude(poly, y-.6, y+6.4, pale, "stone", "#93a08f")
    ring = np.asarray(poly.exterior.coords)[:, :2]
    for a, b in zip(ring[:-1], ring[1:]):
        size = math.dist(a, b)
        if size < 1.5:
            continue
        t = (b-a)/size
        n = np.array([t[1], -t[0]])*.05
        m = g.m
        m["glass"].face(a+t*.4+n, b-t*.4+n, y+3.3, y+4.9, "#3c5358")
        m["glass"].face(a+t*.4+n, b-t*.4+n, y+.7, y+2.5, "#3c5358")
        m["painted"].face(a+n*2, b+n*2, y+5.9, y+6.5, rim)
        for i in range(1, int(size/3)):
            p = a+t*size*i/int(size/3)
            m["stone"].face(p-t*.12+n*1.6, p+t*.12+n*1.6, y+.6, y+5, pale)
    # centre, axis, length, width, springing, crown, skylights
    shells = [((-812, -385), (.12, 1), 95, 48, 8.2, 13., "long"), ((-778, -390), (.2, 1), 56, 20, 7.4, 10.2, "long"),
              ((-757, -374), (.2, 1), 40, 17, 6.8, 9., "long"),
              ((-806, -232), (.47, .88), 128, 62, 8.6, 13.2, "cross"), ((-758, -222), (.47, .88), 104, 32, 7.6, 9.8, None),
              ((-712, -232), (.47, .88), 54, 34, 6.8, 9.4, None)]
    for (x, z), axis, long, wide, spring, crown, sky in shells:
        ax = np.array(axis)/np.hypot(*axis)
        f = Frame(g, (x, z), (ax[1], -ax[0]), y)
        if f.u@ax < 0:
            f = Frame(g, (x, z), -f.v, y)
        height, vs = vault(f, -long/2, long/2, -wide/2, wide/2, spring, crown, green, 12, .6, "#b7bab1", 5.8, 6.5)
        for v, w in ((-wide/2, -1), (wide/2, 1)):
            f.wall(-long/2, long/2, v-.05*w, 5.8, spring, "#6d7f7f", "glass", w)
        def strip(u0, u1, v0, v1):
            cuts = np.unique(np.r_[v0, vs[(vs > v0) & (vs < v1)], v1])
            for p, q in zip(cuts[:-1], cuts[1:]):
                f.quad([(u0, p, float(height(p))+.09), (u1, p, float(height(p))+.09), (u1, q, float(height(q))+.09), (u0, q, float(height(q))+.09)], "#e9ecea")
        if sky == "long":
            strip(-long*.36, long*.36, -wide*.1, wide*.1)
        elif sky:
            for i in range(7):
                u = -long*.02+i*8.2
                strip(u, u+2.2, wide*.08, wide*.4)
                strip(u, u+2.2, -wide*.4, -wide*.08)
    # Rounded entrance volume with its ringed rotunda, towards Turn 3.
    for r, lo, hi, tone in ((14., 0, 8.4, pale), (15., 7.6, 8.5, "#d7dad6"), (6., 8.4, 10.2, rim)):
        g.post((-771, -340), r, y+lo-.3*(lo == 0), y+hi, tone, "stone", 24)
    g.post((-771, -340), 14.08, y+1., y+4.2, "#3c5358", "glass", 24)
    # Outdoor pool: tensile cones on raking masts.
    pool = g.plan(g.find("Outdoor pool")[0]).simplify(1.)
    y = g.base(pool)
    cx, cz = pool.centroid.coords[0]
    tips = [np.array([cx+dx, cz+dz]) for dx in (-20, 1, 22) for dz in (-13, 13)]
    rim = [np.asarray(shp.Point(p).buffer(1.4, 3).exterior.coords)[:-1, :2] for p in tips]
    hull = np.asarray(pool.exterior.segmentize(8.).coords)[:-1, :2]
    pts, high = [], []
    for i, p in enumerate(hull):
        pts.append(p), high.append(4.6 if i % 2 else 6.0)
    for p in np.array(np.meshgrid(np.arange(-36, 37, 6.), np.arange(-34, 35, 6.))).reshape(2, -1).T+(cx, cz):
        if pool.buffer(-3).contains(shp.Point(p)):
            d = min(np.hypot(*(p-t)) for t in tips)
            pts.append(p), high.append(5.2+7.6*math.exp(-d/4.2))
    for t in tips:
        pts.append(t), high.append(13.4)
    from scipy.spatial import Delaunay
    P, H = np.array(pts), np.array(high)
    tri = Delaunay(P).simplices
    keep = pool.buffer(.4)
    for t in tri:
        if keep.contains(shp.Point(P[t].mean(0))):
            q = [(*P[i], y+H[i]) for i in t]
            panel(g, q, "#f0f0ec", (0, 0, 1))
            panel(g, [(a, b, c-.06) for a, b, c in q], "#dadbd6", (0, 0, -1))
    for t in tips:
        g.beam((*t, y), (*t, y+14.8), .3, STEEL)
    for i in range(0, len(hull), 2):
        o = hull[i]-(cx, cz)
        g.beam((*(hull[i]+o/np.hypot(*o)*2.2), g.ground(hull[i])-.2), (*hull[i], y+6.), .16, STEEL)


def powerhouse(g, item):
    """Rowing sheds: white flat and sawtooth roofs stepped to the water."""
    poly = g.plan(item)
    f = Frame.of(g, poly, -g.survey.facing(item))     # front to the course
    L, D = f.long, min(26., f.deep)
    f.y = float(np.median([g.ground(f.at(u, -2)) for u in np.linspace(-L/2, L/2, 7)]))
    f = f.shift(0, -(f.deep-D)*.35)
    n, x = 9, -L/2
    for i in range(n):
        w = L/n
        a, b = x, x+w
        x = b
        h = (6.2, 7.6, 6.6, 7.9, 6.2, 7.2, 6.0, 7.6, 5.6)[i]
        tone = ("#e4e3dd", "#d9dad6", "#efeee9")[i % 3]
        s = (0, -.8, 0, -1.4, -.4, 0, -1., 0, -.6)[i]
        saw = i % 2 == 1
        f.wall(a, b, s, -.6, h, tone, "stone")
        f.wall(a, b, -D, -.8, 5.6, tone, "stone", -1)
        f.wall(a+.5, b-.5, -D-.04, .2, 4.8, "#33454f", "glass", -1)
        for u in np.linspace(a+.5, b-.5, 4):
            f.wall(u-.06, u+.06, -D-.07, .2, 4.8, "#f0f0ec", side=-1)
        r = h-.2 if saw else h
        f.quad([(a, s, h), (b, s, h), (b, -D-1.6, r-1.5), (a, -D-1.6, r-1.5)], WHITE if i % 3 else "#d9dcda")
        f.wall(a, b, s+.06, h-.35, h+.05, "#f4f4f0")
        for u, t in ((a, -1), (b, 1)):
            f.quad([(u, s, -.6), (u, s, h), (u, -D, r-1.4), (u, -D, -.6)], tone, "stone", (t, 0, 0))
        if saw:
            for k in range(3):
                v = s-3-k*6
                f.quad([(a+.3, v, h+.9-k*.4), (b-.3, v, h+.9-k*.4), (b-.3, v-5, h-.45-k*.4), (a+.3, v-5, h-.45-k*.4)], "#f1f1ec", out=(0, -1, 3))
                f.wall(a+.3, b-.3, v, h-.5-k*.4, h+.9-k*.4, "#5b727c", "glass")
        if i in (2, 5, 7):
            f.wall(a+1, b-1, s+.05, 0, 3.1, "#5d6b70", "metal")
            f.beam((a+.6, s+.4, 3.3), (b-.6, s+.4, 3.3), .8, "#d0d3d0", "painted", .12)
        elif i % 2 == 0:
            f.wall(a+1.6, b-1.6, s+.05, 4.0, 4.9, "#33454f", "glass")
    f.box(-L/2, L/2, -D-5.5, -D, -.5, .3, "#9c8569", "stone", skip="d")


def walkway(g, item):
    """Two floating footways across the lake; the visitor map shows a pair."""
    q = g.survey.points(item)
    a, b = (q[0]+q[1])/2, (q[2]+q[3])/2
    d = (b-a)/math.dist(a, b)
    for shift in (0., -34.):
        p, r = a+rot(d)*shift, b+rot(d)*shift
        # Find both shores: the walkway ends where the ground is dry.
        y = min(g.ground(p+(r-p)*t) for t in np.linspace(.2, .8, 9))
        level = lake_level(g)
        y = level if level is not None else y+.5
        n = round(math.dist(p, r)/6)
        for i in range(n):
            s, e = p+(r-p)*(i+.02)/n, p+(r-p)*(i+.98)/n
            f = Frame(g, (s+e)/2, rot(d), y)
            h = math.dist(s, e)/2
            f.box(-h, h, -1.75, 1.75, .06, .62, "#b8bcbe", skip="d", top="#c6c9ca")
            for w in (-1.68, 1.68):
                f.beam((-h, w, 1.7), (h, w, 1.7), .06, "#dfe2e2")
                f.beam((-h, w, 1.2), (h, w, 1.2), .05, "#dfe2e2")
                f.beam((-h, w, .6), (-h, w, 1.72), .07, "#dfe2e2")
        for end, o in ((p, -d), (r, d)):
            c = end+o*5
            if g.free(c, 1.5):
                g.beam((*end, y+.55), (*c, g.ground(c)+.1), 3.2, "#b8bcbe", "metal", .16)


def lake_level(g):
    ponds = getattr(g.site.ground, "ponds", None) or []
    best = None
    for p in ponds if isinstance(ponds, (list, tuple)) else ponds.values():
        poly = next((v for v in (p if isinstance(p, (list, tuple)) else p.values() if isinstance(p, dict) else ()) if hasattr(v, "contains")), None)
        nums = [float(v) for v in (p if isinstance(p, (list, tuple)) else p.values() if isinstance(p, dict) else ()) if isinstance(v, (int, float, np.floating))]
        if poly is not None and nums and poly.distance(shp.Point(27, 112)) < 5:
            best = nums[0]
    return best


def underpass(g, item):
    """Service road below Turn 14: retaining walls and green fence outside the track walls."""
    poly = g.plan(item)
    c, u, v, long, deep = g.axes(poly)
    for s in (-1, 1):
        for w in (-1, 1):
            line = shp.LineString([c+u*s*3+v*w*4.6, c+u*s*long/2+v*w*4.6]).difference(g.keep.buffer(3.2))
            for part in getattr(line, "geoms", [line]):
                if part.geom_type != "LineString" or part.length < 5:
                    continue
                q = np.asarray(part.segmentize(6.).coords)
                for a, b in zip(q[:-1], q[1:]):
                    ga, gb = g.ground(a), g.ground(b)
                    g.beam((*a, ga+.45), (*b, gb+.45), .35, "#a5a39d", "stone", 1.5)
                    g.beam((*a, ga+2.3), (*b, gb+2.3), .06, "#2f6b4a")
                    g.beam((*a, ga+1.), (*a, ga+2.35), .07, "#2f6b4a")


# -- shore -------------------------------------------------------------------
def palm(g, p, high, seed):
    """Canary Island date palm: thick trunk and arching crown."""
    r = np.random.default_rng(seed)
    y = g.ground(p)
    g.post(p, .42, y-.3, y+high, "#6d5b48", "stone", 6, .34)
    g.post(p, .34, y+high, y+high+.8, "#8a7046", "stone", 6, .7)
    top = np.array([*p, y+high+.7])
    n = 13
    for i in range(n):
        a = 2*math.pi*(i+r.uniform(-.2, .2))/n
        for ring in (0, 1):
            if ring and i % 2:
                continue
            d = np.array([math.cos(a+ring*.24), math.sin(a+ring*.24)])
            w = np.array([-d[1], d[0]])
            reach = r.uniform(3.2, 3.9)*(1 if not ring else .8)
            rise = r.uniform(.5, 1.) if not ring else r.uniform(1.7, 2.3)
            fall = r.uniform(-1.9, -1.1) if not ring else .6
            mid = top+(*(d*reach*.5), rise)
            tip = top+(*(d*reach), fall)
            tone = ("#4f6a34", "#5c773b", "#456030")[i % 3]
            e, f = np.array([*(w*.16), 0]), np.array([*(w*.62), -.22])
            for s in (-1, 1):
                panel(g, (top, mid+s*f, mid), tone, (*(w*s*.2), 1), both=True)
                panel(g, (mid, mid+s*f, tip+s*e*.4, tip), tone, (*(w*s*.2), 1), both=True)


def shore(g):
    """Row of palms between the course and the lake, every 24 m (gap note)."""
    water = [p for _, p in g.site.parts(("water",))]
    wet = shp.union_all(water) if water else shp.Polygon()
    ref = g.survey.ref
    n = 0
    for k, s in enumerate(np.arange(2380, 3290, 24.)):
        for d in (17., 14., 21., 11.5):
            p = g.survey.local(ref.xy(np.array([s]), np.array([d])))[0]
            if g.free(p, 1.2) and not wet.buffer(1.).contains(shp.Point(p)):
                palm(g, p, 6.2+(k*37 % 10)*.16, k)
                n += 1
                break
    return n


def build(site, layer, stats, stands):
    g = Board(site, layer)
    units = [v for v in g.items if v["kind"] == "pit_building"]
    # Unit 1 is nearest to Turn 14, the name starts at the Turn 1 end.
    for i, (item, word) in enumerate(zip(units, ("E", "RN", "OU", "LB", "ME"))):
        unit(g, item, word, i)
    control(g, g.find("Race control")[0])
    perches(g, g.find("Pit lane team stands")[0])
    gantry(g, g.find("Start gantry")[0], "#1f7a55", True, "MELBOURNE")
    gantry(g, g.find("Second gantry")[0], "#7f898e", True)
    gantry(g, g.find("Gantry before")[0], "#7f898e", False)
    dressing(g, stands)
    hospitality(g)
    compound(g)
    heritage(g, g.find("Former South Melbourne")[0])
    oval = stadium(g)
    aquatic(g, g.find("Melbourne Sports")[0])
    powerhouse(g, g.find("Powerhouse")[0])
    walkway(g, g.find("Lake pontoon")[0])
    underpass(g, g.find("Access road")[0])
    palms = shore(g)
    count = sum(len(b.tris) for b in (*g.m.values(), oval))//3+2*len(g.labels)
    stats["albertPark"] = dict(triangles=count, palms=palms, pitBays=8*len(units))
    print("C161", count, palms, lake_level(g), {k: len(b.tris)//3 for k, b in g.m.items()}, flush=True)
    return g.finish()+[oval.finish(site, layer)]+g.lettering()
