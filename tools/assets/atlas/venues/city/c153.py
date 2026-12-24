"""RF-3D-02/03 RNF-02/03/07 SRS §6 and §7.2. MADRING, Madrid, September 2026.

Pit blocks from the official garage drawing (29 bays of 10,0 x 23,1 m, doors
6,00 x 2,75 m, clear height 5,60 m) and the event photographs listed in
fieldwork/153/sheet.json. Halls and the two entrances of the exhibition centre
from Overture outlines (ODbL). Finishes and subdivisions are read by eye. No
sponsor, team or venue logo is drawn: the lettering is plain place names.
"""
from atlasgeo import CACHE, load, np, shp, math, polygons
from venues.city import City

OWN = {"pit_building", "landmark", "hospitality", "footbridge", "gantry", "Race control", "Exhibition hall 12",
       "Exhibition hall 10 annex", "Petrol station", "Guyed mast by the pit building",
       *(f"Tower crane {i}" for i in range(1, 7))}

BLACK, CHAR, SLATE, STEEL = "#17191c", "#24272b", "#454c52", "#b4babc"
GLASS, SMOKE, TEAL = "#31454f", "#222d33", "#3f7c86"
WHITE, LINEN, STONE = "#e9e8e3", "#ece9df", "#cbbfa8"
RED, GOLD, NAVY = "#c4232b", "#efb21f", "#1b2542"
# Doors, header and fascia of a bay; levels of the two floors and the roof.
DOOR, HEAD, BAND, L1, L2, TOP = 2.75, 2.95, 4.55, 6.1, 9.9, 13.7
# Mapped halls: point inside, number, eaves, roof, skylights.
HALLS = [((60, 745), 1, 14, "#565b60", True), ((262, 722), 2, 14, "#565b60", True), ((40, 650), 3, 14, "#a39d93", False),
         ((255, 625), 4, 14, "#a39d93", False), ((50, 530), 5, 14, "#a39d93", False), ((-58, 550), 0, 8, "#c3c2bc", False),
         ((250, 500), 6, 14, "#a39d93", False), ((0, 410), 7, 14, "#a39d93", False), ((220, 380), 8, 14, "#a39d93", False),
         ((-30, 290), 9, 16, "#5b6065", True), ((200, 255), 10, 16, "#5b6065", True)]
VAULTS = [((445, 525), 14)]


def mapped():
    return [shp.make_valid(shp.Polygon(f["points"], f.get("holes"))) for f in
            load(CACHE/"atlas-context/153.json")["features"] if f["kind"] == "building" and len(f["points"]) > 2]


def prepare(site):
    """Mapped outlines this module draws itself, and the ground below them.

    The elevation model still holds the roofs of halls 10, 12 and 14 (up to
    28 m of relief) and the basement court of the south entrance. The floor
    under the exhibition centre is levelled from the ground around it.
    """
    s, rows = site._survey, mapped()
    site.madrid = {}
    for p, number, *_ in HALLS+[(q, n) for q, n in VAULTS]:
        hit = [r for r in rows if r.contains(shp.Point(p))]
        if hit:
            site.madrid[(number, p)] = max(polygons(hit[0]), key=lambda q: q.area)
    items = {v["name"]: s.polygon(v) for v in s.data["structures"] if v.get("name")}
    mine = list(site.madrid.values())+[items[n] for n in ("Puerta Sur, south entrance of the exhibition centre",
            "North entrance building", "Round headed hall of turn 3", "Exhibition hall 12", "Petrol station")]
    keep = []
    for f in site.context["features"]:
        if f["kind"] in ("building", "canopy") and f.get("source") != "fieldwork" and len(f["points"]) > 2:
            q = shp.make_valid(shp.Polygon(f["points"], f.get("holes")))
            if any(q.intersection(m).area > .3*min(q.area, m.area) for m in mine):
                continue
        keep.append(f)
    site.context["features"] = keep
    flat = shp.union_all([m.buffer(1) for m in mine[:-1] if m is not items["Round headed hall of turn 3"]])
    level(site, flat.buffer(15), flat)


def level(site, zone, inner):
    import bpy
    from scipy.interpolate import griddata
    g = site.ground
    y, dist, edge, bridge = g.cross_section(g.xz)
    room = zone.difference(site.pit.drive.buffer(4)) if site.pit else zone
    hit = shp.contains_xy(room, *g.xz.T) & (dist > edge+3)
    ring = shp.contains_xy(zone.buffer(26), *g.xz.T) & ~shp.contains_xy(zone, *g.xz.T)
    near = griddata(g.xz[ring], g.h[ring], g.xz[hit], method="linear")
    near = np.where(np.isfinite(near), near, griddata(g.xz[ring], g.h[ring], g.xz[hit], method="nearest"))
    under = shp.contains_xy(inner, *g.xz[hit].T)
    g.h[hit] = np.where(under, near, np.minimum(g.h[hit], near))
    mesh = bpy.data.objects["atlas-terrain"].data
    co = np.column_stack((g.xz[:, 0], -g.xz[:, 1], g.h)).astype("f4")
    mesh.vertices.foreach_set("co", co.ravel())
    mesh.update()
    for key, name in (("co", "position"), ("normal", "normal")):
        out = np.empty((len(co), 3), "f4")
        mesh.vertices.foreach_get(key, out.ravel())
        out[:, 1] *= -1
        out[:, [0, 2, 1]].tofile(site.path/("atlas-terrain."+name))
    # Trees planted on those roofs come down with them.
    for m in bpy.data.meshes:
        if m.name.endswith(" positions"):
            p = np.empty((len(m.vertices), 3), "f4")
            m.vertices.foreach_get("co", p.ravel())
            q = np.column_stack((p[:, 0], -p[:, 1]))
            i = shp.contains_xy(zone, *q.T)
            if i.any():
                p[i, 2] = site.height(q[i].astype("f8"))
                m.vertices.foreach_set("co", p.ravel())
                m.update()
    trees = load(site.path/"survey.json")["trees"]
    high, q = np.fromfile(site.path/"canopy.f32", "<f4"), np.array([t[:2] for t in trees])
    i = shp.contains_xy(zone, *q.T)
    if len(high) == len(q) and i.any():
        high[i] = site.height(q[i])
        high.astype("<f4").tofile(site.path/"canopy.f32")


class Plot:
    """Local metres: a along, b inwards, h above y."""
    def __init__(self, g, o, u, v, y):
        self.g, self.o, self.u, self.v, self.y = g, np.asarray(o, float), np.asarray(u, float), np.asarray(v, float), y

    def p(self, a, b):
        return self.o+self.u*a+self.v*b

    def at(self, a, b, h):
        return (*self.p(a, b), self.y+h)

    def poly(self, a0, a1, b0, b1):
        return shp.Polygon([self.p(a, b) for a, b in ((a0, b0), (a1, b0), (a1, b1), (a0, b1))])

    def box(self, a0, a1, b0, b1, h0, h1, tint, mat="painted", roof=True, floor=True):
        self.g.extrude(self.poly(a0, a1, b0, b1), self.y+h0, self.y+h1, tint, mat, tint if roof is True else roof, floor)

    def face(self, a0, a1, b, h0, h1, tint, mat="painted"):
        """Looks towards negative b."""
        self.g.m[mat].quad(self.at(a0, b, h0), self.at(a0, b, h1), self.at(a1, b, h1), self.at(a1, b, h0), tint)

    def flank(self, a, b0, b1, h0, h1, tint, mat="painted"):
        self.g.m[mat].quad(self.at(a, b0, h0), self.at(a, b0, h1), self.at(a, b1, h1), self.at(a, b1, h0), tint)

    def slab(self, a0, a1, b0, b1, h, tint, mat="painted", h2=None):
        h2 = h if h2 is None else h2
        self.g.m[mat].quad(self.at(a0, b0, h), self.at(a0, b1, h2), self.at(a1, b1, h2), self.at(a1, b0, h), tint)

    def bar(self, a, b, wide, tint, mat="metal", deep=None):
        self.g.beam(self.at(*a), self.at(*b), wide, tint, mat, deep)

    def glazing(self, a0, a1, b, h0, h1, step, glass=GLASS, frame=BLACK, rows=0):
        """Glass line with its mullions, 6 cm proud of the glass."""
        self.face(a0, a1, b, h0, h1, glass, "glass")
        n = max(1, round((a1-a0)/step))
        for i in range(n+1):
            a = a0+(a1-a0)*i/n
            self.box(a-.05, a+.05, b-.12, b-.0, h0, h1, frame, roof=False, floor=False)
        for j in range(1, rows+1):
            h = h0+(h1-h0)*j/(rows+1)
            self.box(a0, a1, b-.09, b, h-.05, h+.05, frame, roof=True, floor=True)

    def balustrade(self, a0, a1, b, h, step=2.5):
        self.face(a0, a1, b, h+.08, h+1.02, "#7f9ba1", "glass")
        self.bar((a0, b, h+1.08), (a1, b, h+1.08), .06, "#aeb5b6")
        for a in np.arange(a0, a1+.1, step):
            self.bar((a, b+.04, h), (a, b+.04, h+1.06), .05, "#8d9597")


SEGMENT = {"0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd", "6": "afgedc", "7": "abc", "8": "abcdefg", "9": "abfgcd"}


def digits(q, text, a, b, h, tall, ink, turn=1):
    """Plain block numerals on a wall seen from the front; turn -1 mirrors a."""
    w, t = tall*.55, tall*.17
    bars = dict(a=(0, w, tall-t, tall), d=(0, w, 0, t), g=(0, w, (tall-t)/2, (tall+t)/2), f=(0, t, tall/2, tall),
                e=(0, t, 0, tall/2), b=(w-t, w, tall/2, tall), c=(w-t, w, 0, tall/2))
    span = len(text)*(w+t)-t
    for i, ch in enumerate(text):
        for k in SEGMENT[ch]:
            x0, x1, y0, y1 = bars[k]
            s = i*(w+t)-span/2
            q.face(a+turn*(s+x0), a+turn*(s+x1), b, h+y0, h+y1, ink)


# -- pit lane ----------------------------------------------------------------
def garage(q, a, k):
    """One bay of the official drawing, open 9 m deep."""
    team = ("#30363d", "#26364f", "#4a4d51", "#5b2126", "#2d4a44", "#3d4c63")[k//2 % 6]
    q.face(a, a+2, 0, 0, HEAD, SLATE)
    q.face(a+8, a+10, 0, 0, HEAD, SLATE)
    q.face(a+2, a+8, 0, DOOR, HEAD, CHAR)
    for s in (a+2, a+8):
        q.flank(s, 0, .6, 0, DOOR, "#9aa0a3")
    for s in (a+.06, a+9.94):
        q.flank(s, .3, 9, .04, 4.4, "#d8d9d6")
    q.box(a+.06, a+3.2, .7, 9, .04, 2.7, team, roof="#c9cac7", floor=False)
    q.box(a+6.8, a+9.94, .7, 9, .04, 2.7, team, roof="#c9cac7", floor=False)
    q.face(a, a+10, 9, .04, 4.4, "#b9bcba")
    q.face(a+3.6, a+6.4, 8.9, .1, 2.5, team)
    q.face(a+3.9, a+6.1, 8.84, 1.45, 2.2, "#0f1418", "glass")
    q.slab(a, a+10, 0, 9, .04, "#a9adae", "stone")
    q.slab(a, a+10, .3, 9, 4.4, "#d5d6d2")
    for s in (3.4, 6.4):
        q.box(a+s, a+s+.25, .9, 6.5, 2.86, 2.96, "#f4f1e4", "lamp")
    # Paddock side, 4,00 x 2,64 m, and the service duct over it.
    q.face(a+3, a+7, 23.16, 0, 2.64, "#7d8386")


def floors(q, a0, a1, temporary):
    """Two hospitality floors behind balconies, and the terrace."""
    q.box(a0, a1, 2.5, 23.1, L1, TOP, BLACK if temporary else CHAR, roof="#8d8f8d")
    if temporary:
        for h in (L1, L2):
            q.box(a0, a1, -.1, 2.5, h-.45, h, BLACK, roof="#4b4d4e")
            q.balustrade(a0, a1, 0, h)
            q.glazing(a0+.1, a1-.1, 2.44, h, h+3.3, 1.25, SMOKE, BLACK, 1)
            for a in np.arange(a0+2.5, a1, 5):
                q.bar((a, 0, h-.45), (a, 2.4, h-1.25), .1, BLACK)
                q.bar((a, .1, h), (a, .1, h+3.4), .1, BLACK)
        # Flat black eave over the last floor, white membrane behind.
        q.box(a0-.2, a1+.2, -1.1, 6, TOP-.1, TOP+.38, BLACK)
        for lo, hi, h0, h1 in ((6.2, 14.6, 14.1, 17.2), (23.1, 14.6, 14.1, 17.2)):
            q.slab(a0, a1, lo, hi, h0, LINEN, h2=h1)
        for a in (a0, a1):
            q.g.m["painted"].add([q.at(a, 6.2, 13.7), q.at(a, 6.2, 14.1), q.at(a, 14.6, 17.2), q.at(a, 23.1, 14.1), q.at(a, 23.1, 13.7)],
                                 (0, 1, 2, 0, 2, 3, 0, 3, 4), LINEN)
        for a in np.arange(a0+5, a1-1, 5):
            for lo, hi in ((6.2, 14.6), (23.1, 14.6)):
                q.bar((a, lo, 14.13), (a, hi, 17.23), .14, "#c9c8c1", "painted", .06)
        return
    for h, low, high in ((L1, 5.35, 6.25), (L2, 8.95, 10.6)):
        q.box(a0, a1, -.15, 2.5, low, h, SLATE, roof="#6d7173")
        q.box(a0, a1, -.15, 0, h, high, SLATE)
        for a in np.arange(a0+1.7, a1, 3.3):
            q.box(a-.09, a+.09, 1.1, 1.28, low-.03, low-.01, "#fff4d8", "lamp")
    q.balustrade(a0, a1, .06, L1+.15)
    q.balustrade(a0, a1, -.02, 10.6)
    q.box(a0, a1, -.19, -.16, 9.55, 9.72, RED)
    q.glazing(a0+.1, a1-.1, 2.44, L1, 8.95, 1.7, GLASS, BLACK)
    q.glazing(a0+.1, a1-.1, 2.44, L2, 12.75, 1.7, GLASS, BLACK)
    q.box(a0, a1, .4, 2.6, 12.7, TOP, SLATE, roof="#6d7173")
    q.box(a0, a1, .4, .55, TOP, 14.3, SLATE)
    for a in np.arange(a0+5, a1-2, 10):
        q.box(a-.2, a+.2, .5, .9, L1, 8.95, BLACK, roof=False)
    # Lattice canopy tilted up to the straight.
    b0, b1, h0, h1 = 15., -1.6, 15.2, 19.6
    lift = lambda b: h0+(h1-h0)*(b0-b)/(b0-b1)
    rows = np.linspace(b0, b1, 7)
    marks = np.linspace(a0+.6, a1-.6, max(2, round((a1-a0)/5))+1)
    for i, a in enumerate(marks):
        q.bar((a, b0, h0), (a, b1, h1), .2, CHAR, deep=.34)
        q.bar((a, 2.2, TOP), (a, 2.2, lift(2.2)), .2, CHAR)
        q.bar((a, 12.5, TOP), (a, 12.5, lift(12.5)), .2, CHAR)
        q.bar((a, 2.2, 16.2), (a, -.6, lift(-.6)), .12, CHAR)
    for b in rows:
        q.bar((marks[0], b, lift(b)+.2), (marks[-1], b, lift(b)+.2), .11, SLATE)
    for i in range(len(marks)-1):
        for j in range(6):
            a, c = marks[i], marks[i+1]
            u, v = rows[j], rows[j+1]
            if (i*5+j*3) % 7 in (0, 3, 5) or j in (1, 2):
                q.slab(a+.15, c-.15, u-.12, v+.12, lift(u)+.27, ("#a92f31", "#8f2a2c", "#bb4440")[(i+2*j) % 3], h2=lift(v)+.27)
            elif j % 2 == i % 2:
                q.bar((a, u, lift(u)+.2), (c, v, lift(v)+.2), .07, SLATE)
    for a in np.arange(a0+9, a1-6, 17):
        q.box(a, a+5, 17, 21.5, TOP, TOP+2.3, "#c6c9c8")
        q.box(a+.5, a+2.1, 17.5, 19.1, TOP+2.3, TOP+2.6, "#7e8586")


def pits(g, item, bays, cores, first, temporary):
    c = np.asarray(g.survey.points(item))
    o, u, v = c[0], c[1]-c[0], c[3]-c[0]
    long = np.hypot(*u)
    u, v = u/long, v/np.hypot(*v)
    q = Plot(g, o, u, v, float(np.median(g.site.ground.height(np.linspace(c[0], c[1], 9)-v*1.)))+.05)
    q.box(0, long, .0, 23.1, -.8, .02, "#9a9d9d", "stone", floor=False)
    for k, a in enumerate(bays):
        garage(q, a, first+k)
        digits(q, str(first+k), a+1, -.04, 1.9, .62, WHITE, -1)
    for a, b in cores:
        q.box(a, b, 0, 9, 0, 5.6, CHAR, roof=False, floor=False)
        q.box(a+.8, a+2, -.07, 0, .05, 2.3, "#6e7579")
        q.box((a+b)/2, (a+b)/2+1.3, -.06, 0, 3., 5.2, GLASS, "glass")
    q.box(0, long, 9.05, 23.1, 0, 5.6, WHITE if temporary else "#8f9496", "stone", roof=False, floor=False)
    # Continuous fascia over the doors and the dark service band.
    for a, b in ((min(bays[i::4])+0, 0) for i in ()):
        pass
    runs = []
    for a in bays:
        if runs and abs(runs[-1][1]-a) < .2:
            runs[-1][1] = a+10
        else:
            runs.append([a, a+10])
    for a, b in runs:
        q.box(a, b, -.16, .0, HEAD, BAND, GOLD)
        g.sign("MADRID", q.p((a+b)/2-6.5, -.19), q.p((a+b)/2+6.5, -.19), q.y+HEAD+.2, q.y+BAND-.2, GOLD, "#8f1d22")
        for s in (a+.4, b-4.4):
            q.face(s, s+4, -.19, HEAD+.25, HEAD+.55, "#8f1d22")
            q.face(s, s+4, -.19, HEAD+.75, HEAD+1.05, "#8f1d22")
    q.box(0, long, -.02, 9, BAND, 5.65, CHAR, roof=False)
    floors(q, 0, long, temporary)
    # Stairs folded on the free end.
    return q, long


def scaffold_stairs(q, a0, a1, b0, b1, high):
    """Open black stair tower at the end of a temporary block."""
    for a in (a0, a1):
        for b in (b0, (b0+b1)/2, b1):
            q.bar((a, b, -.3), (a, b, high), .12, BLACK)
    n = max(2, round(high/3.4))
    for i in range(n):
        h, e = high*i/n, high*(i+1)/n
        lo, hi = (b0+1, b1-1) if i % 2 else (b1-1, b0+1)
        q.bar(((a0+a1)/2, lo, h), ((a0+a1)/2, hi, e), abs(a1-a0)*.72, "#4b4f52", deep=.16)
        for a in (a0, a1):
            q.bar((a, lo, h+1), (a, hi, e+1), .06, STEEL)
            q.bar((a, b0, e), (a, b1, e), .1, BLACK)
            q.bar((a, b0, h), (a, b1, e), .05, BLACK)
        q.box(a0, a1, hi-1 if i % 2 else hi-1, hi+1, e-.1, e, "#4b4f52")


def race_control(g, item):
    q, long = pits(g, item, [7.6], [(0, 7.6), (17.6, 17.95)], 1, True)
    # End wall over the pit entry: storeys of glass between black panels.
    for h in (L1, L2):
        for b0, b1 in ((3., 9.4), (10.2, 16.4)):
            q.box(-.1, 0, b0, b1, h+.5, h+3., GLASS, "glass")
            for b in np.linspace(b0, b1, 5):
                q.box(-.17, -.1, b-.05, b+.05, h+.5, h+3., BLACK)
        q.box(-.14, 0, 2.5, 23, h-.5, h, "#5a6065")
    q.box(-.14, 0, 2.5, 23, TOP-.6, TOP, "#5a6065")
    # Its membrane is orange.
    for lo, hi in ((6.1, 14.6), (23.2, 14.6)):
        q.slab(-.15, long, lo, hi, 14.17, "#d9772c", h2=17.27)
    q.box(4, 9, .5, 3.2, TOP+.4, TOP+2.4, CHAR)
    q.bar((6.5, 1.8, TOP+2), (6.5, 1.8, TOP+6), .1, STEEL)


def gantry(g, item):
    """Black box over the grid, its lights, and the walk to the building."""
    p = g.plan(item)
    c, u, v, long, deep = g.axes(p)
    f = g.site.frames
    k = int(((f[:, :2]-c)**2).sum(1).argmin())
    n = f[k, 3:5]/np.hypot(*f[k, 3:5])
    t = np.array([-n[1], n[0]])
    if t@(f[(k+3) % len(f), :2]-f[k-3, :2]) < 0:
        t = -t
    half = float(f[k, 10])
    q = Plot(g, f[k, :2], n, t, float(f[k, 2]))
    left, right = -half-2.4, half+1.7
    q.box(left, right, -1.5, 1.5, 6.3, 8.1, BLACK)
    for b, s in ((-1.53, -1), (1.53, 1)):
        a, c2 = q.p(-6 if s < 0 else 6, b), q.p(6 if s < 0 else -6, b)
        g.sign("OVERCUT", a if s > 0 else a, c2, q.y+6.55, q.y+7.85, BLACK, "#e8e4d8")
    for a in (left+.4, right-.35):
        for b in (-1.1, 1.1):
            if g.free(q.p(a, b), .3):
                q.box(a-.28, a+.28, b-.28, b+.28, -.5, 6.3, BLACK, roof=False, floor=False)
    for i in range(5):
        a = (i-2)*1.05
        q.box(a-.3, a+.3, -1.85, -1.3, 4.7, 6.2, "#0d0f11")
        for h in (5.05, 5.75):
            q.box(a-.2, a+.2, -1.88, -1.85, h-.2, h+.2, "#5a1512", "lamp")
    q.bar((-3.2, -1.6, 6.24), (3.2, -1.6, 6.24), .12, STEEL)
    # Walkway over the pit lane, about 1 m deep, open rails.
    reach = 23.
    q.box(right, reach, -.9, .9, 6.3, 6.9, "#23262a", "metal")
    for b in (-.9, .9):
        g.rail(q.p(right, b), q.p(reach, b), q.y+6.9, "#7d8488")


# -- exhibition centre --------------------------------------------------------
def curtain(g, poly, low, high, step, bands, glass, frame):
    """Curtain wall of real panes on every side of a footprint."""
    m = g.m
    for ring in (shp.orient_polygons(poly).exterior,):
        c = np.asarray(ring.coords)[:, :2]
        for a, b in zip(c[:-1], c[1:]):
            size = np.hypot(*(b-a))
            if size < .5:
                continue
            q = Plot(g, a, (b-a)/size, np.array([-(b-a)[1], (b-a)[0]])/size, low)
            tone = lambda i, j: glass[(i*7+j*5+i*j) % len(glass)]
            n = max(1, round(size/step))
            for i in range(n):
                for j in range(len(bands)-1):
                    q.face(size*i/n, size*(i+1)/n, 0, bands[j], bands[j+1], tone(i, j), "glass")
            for i in range(n+1):
                x = min(max(size*i/n, .05), size-.05)
                q.box(x-.05, x+.05, -.14, 0, 0, high-low, frame, roof=False, floor=False)
            for h in bands[1:-1]:
                q.box(0, size, -.1, 0, h-.05, h+.05, frame)


def puerta_sur(g, item):
    poly = shp.orient_polygons(g.plan(item))
    c = np.asarray(g.survey.points(item))
    o, u, v = c[1], c[0]-c[1], c[2]-c[1]       # east front corner, west, inwards
    long, deep = np.hypot(*u), np.hypot(*v)
    u, v = u/long, v/deep
    y = float(np.median(g.site.ground.height(np.linspace(c[0], c[1], 7)-v*2)))
    q, high = Plot(g, o, u, v, y), 21.5
    q.box(-.4, long+.4, -.4, deep+.4, -1.5, .12, "#a8a59d", "stone", floor=False)
    tones = ("#4c7078", "#547a82", "#476a73", "#5b838a", "#4f757d")
    curtain(g, poly, y+.1, y+high, 4.1, [0, 5.4, 10.8, 16.2, high-.1], tones, "#30383d")
    q.box(-.25, long+.25, -.25, deep+.25, high, high+.35, "#2f3f86")
    q.box(.5, long-.5, .5, deep-.5, high+.35, high+.42, "#a29c91", "stone")
    # Tubular masts and blue horizontal rails of the front.
    for a in np.arange(2.05, long, 8.2):
        q.bar((a, -.75, .1), (a, -.75, high+.9), .24, "#dfe2e1")
        for h in (5.4, 10.8, 16.2, high-.4):
            q.bar((a, -.75, h), (a, 0, h), .08, "#dfe2e1")
        q.bar((a, -.75, high+.9), (a, -2, high+1.2), .07, STEEL)
        q.box(a-.35, a+.35, -2.3, -1.9, high+1.05, high+1.3, "#5b6164")
    # Event screen and the name of the gate.
    q.box(long/2-1, long/2+17, -1.5, -1.05, 8.3, 17.3, "#101317")
    for i, (h0, h1, t) in enumerate(((8.6, 11.4, "#6d1d2a"), (11.4, 14.2, "#a52a30"), (14.2, 17., "#d98a2b"))):
        q.face(long/2-.7, long/2+16.7, -1.53, h0, h1, t)
    g.sign("MADRID 2026", q.p(long/2+1, -1.56), q.p(long/2+15, -1.56), y+11.7, y+13.9, "#a52a30", "#f3ead6")
    q.box(long/2-22, long/2-9, -1.2, -.85, 11, 13.2, "#26313a")
    g.sign("PUERTA SUR", q.p(long/2-21.8, -1.23), q.p(long/2-9.2, -1.23), y+11.15, y+13.05, "#26313a", "#f1f1ec")
    # Drum with a sloping cap, plant and solar rows.
    d = q.p(long/2-1, deep*.52)
    a = np.linspace(0, 2*math.pi, 49)[:-1]
    ring = d+21*np.column_stack((np.cos(a), np.sin(a)))
    cap = lambda p: y+high+4.6+(np.asarray(p)-d)@(-u)*.085
    for i in range(48):
        b = (i+1) % 48
        h0, h1 = float(cap(ring[i])), float(cap(ring[b]))
        g.m["painted"].quad((*ring[i], y+high+.3), (*ring[i], h0), (*ring[b], h1), (*ring[b], y+high+.3), "#6e7579" if i % 2 else "#757c80")
    g.m["stone"].roof(shp.Polygon(ring), lambda p: np.asarray([cap(r) for r in p]), "#b5ab9b")
    for a0, a1, b0, b1 in ((26, 56, 5, 17), (27, 57, 66, 78)):
        for b in np.arange(b0, b1, 1.9):
            q.slab(a0, a1, b, b+1.4, high+.6, "#26303a", "glass", high+1.1)
    for a0, a1, b0, b1, h in ((4, 14, 4, 34, 3), (70, 80, 4, 36, 3), (4, 15, 58, 76, 2.4), (68, 80, 56, 76, 2.6)):
        q.box(a0, a1, b0, b1, high+.4, high+.4+h, "#d3d4d0")
        for b in np.arange(b0+2, b1-2, 5):
            q.box(a0+2, a0+5, b, b+2.6, high+.4+h, high+1.2+h, "#8b9192")


def hall(g, poly, number, high, tone, sky):
    """Box hall: ribbed wall, plinth, parapet and the skylights seen from above."""
    poly = shp.orient_polygons(poly.simplify(.4))
    y = float(np.median(g.site.ground.height(np.asarray(poly.exterior.coords)[:, :2])))
    c = np.asarray(poly.exterior.coords)[:, :2]
    g.extrude(poly.buffer(.12, join_style="mitre"), y-1, y+1.1, "#83888a", "stone", "#83888a")
    g.extrude(poly, y+1.1, y+high+.7, "#bfc3c4")
    for a, b in zip(c[:-1], c[1:]):
        size = np.hypot(*(b-a))
        if size < 4:
            continue
        q = Plot(g, a, (b-a)/size, np.array([-(b-a)[1], (b-a)[0]])/size, y)
        q.box(0, size, -.1, 0, high-1.6, high+.72, "#8d9396")
        q.face(0, size, -.06, high-3.6, high-1.9, "#56717b", "glass")
        if number and size > 25:
            for s in np.arange(6, size-6, 12):
                q.box(s-.18, s+.18, -.2, 0, 1.1, high-1.6, "#a9aeb0", roof=False, floor=False)
                if int(s) % 3 == 0 and size > 60:
                    q.box(s+2.5, s+7.5, -.12, 0, 0, 5, "#6d7478")
    inner = poly.buffer(-.5, join_style="mitre")
    for p in polygons(inner):
        g.m["stone"].roof(p, y+high, tone)
    ctr, u, v, long, deep = g.axes(poly)
    if sky:
        for i in np.arange(-long/2+12, long/2-8, 19.5):
            for j in np.arange(-deep/2+11, deep/2-8, 21):
                p = ctr+u*i+v*j
                if inner.contains(shp.Point(p).buffer(4)):
                    g.box(p, u, 4, 3.4, y+high, y+high+.8, "#d9d6cc")
    else:
        for i in np.arange(-long/2+16, long/2-12, 27):
            for j in np.arange(-deep/2+13, deep/2-10, 21):
                p = ctr+u*i+v*j
                if inner.contains(shp.Point(p).buffer(9)):
                    g.box(p, u, 11, 17, y+high, y+high+.25, "#8f9296")
                    g.box(p+v*9, u, 11, 1.2, y+high, y+high+1.7, "#3e4347")
    return y


def vault(g, poly, number, eave, crest):
    """Halls 12 and 14: plain ribbed walls below a very flat dome."""
    from measured import tiled
    import mapbox_earcut as earcut
    poly = shp.orient_polygons(poly.simplify(.6))
    ctr, u, v, long, deep = g.axes(poly)
    y = float(np.median(g.site.ground.height(np.asarray(poly.exterior.coords)[:, :2])))
    top = lambda p: y+eave+(crest-eave)*np.clip((1-(((p-ctr)@u)/(long*.55))**2)*(1-(((p-ctr)@v)/(deep*.55))**2), 0, 1)
    c = np.asarray(poly.segmentize(9.5).exterior.coords)[:, :2]
    h = top(c)
    for i in range(len(c)-1):
        a, b = c[i], c[i+1]
        size = np.hypot(*(b-a))
        g.m["stone"].face(a, b, y-1.2, y+1.6, "#8c9193")
        g.m["painted"].quad((*a, y+1.6), (*a, h[i]), (*b, h[i+1]), (*b, y+1.6), "#c7cacb" if i % 2 else "#cdd0d0")
        if size > 3:
            q = Plot(g, a, (b-a)/size, np.array([-(b-a)[1], (b-a)[0]])/size, y)
            q.box(-.12, .12, -.25, 0, 0, eave-.4, "#9aa0a3", roof=False, floor=False)
            q.face(0, size, -.05, eave-4.4, eave-3.2, "#6b7479")
            if i % 3 == 1 and size > 8:
                q.box(1.6, size-1.6, -.14, 0, 0, 5.4, "#737b80")
                for t in np.arange(.9, 5.2, .9):
                    q.box(1.6, size-1.6, -.17, -.14, t, t+.06, "#5a6266")
        g.beam((*a, h[i]+.1), (*b, h[i+1]+.1), .7, "#e2e1dc", "painted", .5)
    m = g.m["stone"]
    for p in tiled(poly, 14.):
        xz = np.asarray(p.exterior.coords)[:-1, :2]
        if len(xz) < 3:
            continue
        idx = earcut.triangulate_float64(xz, np.array([len(xz)], "u4")).reshape(-1, 3)[:, ::-1]
        m.add([(*r, t) for r, t in zip(xz, top(xz))], idx.ravel().tolist(), "#b9b6af")
    return y


def number_plate(g, poly, y, toward, text, high):
    """Dark square with the hall number, on the wall that looks at a point."""
    c = np.asarray(shp.orient_polygons(poly.simplify(1)).exterior.coords)[:, :2]
    best = min(zip(c[:-1], c[1:]), key=lambda s: math.dist((s[0]+s[1])/2, toward) if math.dist(*s) > 20 else 1e9)
    a, b = best
    size = math.dist(a, b)
    q = Plot(g, a, (b-a)/size, np.array([-(b-a)[1], (b-a)[0]])/size, y)
    s = 8 if math.dist(a, toward) < math.dist(b, toward) else size-8
    q.box(s-4.4, s+4.4, -.4, 0, high-9, high-1, NAVY)
    digits(q, text, s, -.44, high-7, 4, WHITE)


def north_entrance(g, item):
    c = np.asarray(g.survey.points(item))
    # Front (towards turn 18) from the east end to the west.
    f = sorted(range(4), key=lambda i: c[i][1])[:2]
    e, w = sorted(f, key=lambda i: -c[i][0])
    o, u = c[e], c[w]-c[e]
    long = np.hypot(*u)
    u = u/long
    v = np.array([u[1], -u[0]])
    if v@(c.mean(0)-o) < 0:
        v = -v
    y = float(np.median(g.site.ground.height(np.linspace(c[e], c[w], 9)-v*3)))
    q, deep, high = Plot(g, o, u, v, y), 50., 21.5
    q.box(-1, long+1, -6, deep, -1.5, .1, "#a7a399", "stone", floor=False)
    # Closed navy box with thin strips of glass.
    q.box(0, 26, 0, deep, .1, high, "#1f2940", roof="#6f8597")
    for h in (4.2, 9.4, 14.6):
        q.box(1.5, 24, -.05, 0, h, h+.55, "#3d97a4", "glass")
    for h in np.arange(2.6, high, 2.6):
        q.box(0, 26, -.03, 0, h-.03, h+.03, "#141c2e")
    g.sign("PUERTA NORTE", q.p(12.5, -.08), q.p(24, -.08), y+11.4, y+13, "#1f2940", "#dfe5ea")
    # Porch: deep flat roof on slim columns, glass leaning outwards.
    q.box(26, long, 8, deep, .1, high-1.4, "#26324b", roof=False)
    q.box(26, long+1.2, -1.2, deep, high-1.4, high, "#1a2236", roof="#6f8597")
    for a in np.arange(29, long, 13):
        q.box(a-.28, a+.28, 0, .56, .1, high-1.4, "#1a2236", roof=False, floor=False)
    for a in np.arange(28, long, 4.3):
        q.box(a, a+.2, .6, 7, high-1.46, high-1.42, "#fff3d4", "lamp")
    n, rows = round((long-26)/3.05), 9
    step, lean = (long-26)/n, lambda h: 7.9-2.6*(h-4.6)/(high-6)
    tones = ("#2f8f9d", "#3aa0ac", "#28818f", "#46aab3", "#2b8896")
    hs = np.linspace(4.6, high-1.45, rows)
    for i in range(n):
        for j in range(rows-1):
            a = 26+step*i
            g.m["glass"].quad(q.at(a, lean(hs[j]), hs[j]), q.at(a, lean(hs[j+1]), hs[j+1]), q.at(a+step, lean(hs[j+1]), hs[j+1]),
                              q.at(a+step, lean(hs[j]), hs[j]), tones[(i*3+j*7+i//4) % 5])
    for i in range(n+1):
        a = 26+step*i
        q.bar((a, lean(4.6)-.06, 4.6), (a, lean(high-1.45)-.06, high-1.45), .1, "#1c3a44")
    for h in hs[:-1]:
        q.bar((26, lean(h)-.06, h), (long, lean(h)-.06, h), .1, "#1c3a44")
    q.glazing(26, long, 7.94, .1, 4.5, 3.05, "#2c4c55", "#1a2236")
    q.box(26, long, 7.2, 8, 4.4, 4.7, "#1a2236")
    # Solar field on the east part, plant to the west.
    for a in range(3, 24, 3):
        q.slab(a, a+2.2, 6, 44, high+.35, "#243044", "glass")
    for a in np.arange(34, long-10, 14):
        q.box(a, a+8, 30, 36, high, high+1.6, "#a7aeb2")
        q.slab(a, a+11, 6, 24, high+.12, "#87a2b3", "glass")


def round_hall(g, item):
    c = np.array([-192.3, 809.7])
    y = float(np.median(g.site.ground.height(c+30*np.column_stack((np.cos(np.arange(8)), np.sin(np.arange(8)))))))
    disc = lambda r, n=72, o=c: shp.Polygon(o+r*np.column_stack((np.cos(np.linspace(0, 2*math.pi, n+1)[:-1]), np.sin(np.linspace(0, 2*math.pi, n+1)[:-1]))))
    # The long hall it closes, with a saw tooth roof.
    tail = [r for r in mapped() if r.contains(shp.Point(-225, 640))]
    g.extrude(disc(31, 60), y-1, y+9.2, "#22303a", "glass", None)
    g.extrude(disc(33.4), y-1.2, y+.5, STONE, "stone", "#b9ad97")
    for a in np.linspace(0, 2*math.pi, 37)[:-1]:
        d = np.array([math.cos(a), math.sin(a)])
        g.post(c+d*32.2, .34, y+.4, y+9.2, "#8d857a", sides=8)
        for s in (1, 2):
            e = a+s*math.pi/54
            p = c+31.06*np.array([math.cos(e), math.sin(e)])
            g.beam((*p, y+.4), (*p, y+9.2), .1, BLACK)
    for h in (3.2, 6.2):
        for i in range(60):
            a, b = i*math.pi/30, (i+1)*math.pi/30
            g.beam((*(c+31.08*np.array([math.cos(a), math.sin(a)])), y+h), (*(c+31.08*np.array([math.cos(b), math.sin(b)])), y+h), .1, BLACK)
    # Slab like a disc with a coffered soffit.
    ring = disc(35).difference(disc(25, 48))
    lip = np.linspace(0, 2*math.pi, 73)
    for i in range(72):
        p, r = (np.array([math.cos(lip[i+k]), math.sin(lip[i+k])]) for k in (0, 1))
        for r0, h0, r1, h1, t in ((31, 9.2, 34.4, 10., "#a5967c"), (34.4, 10., 35.1, 10.3, "#cbbfa8"), (35.1, 10.3, 35.1, 11.3, "#d3c8b3"),
                                  (35.1, 11.3, 27.5, 12.1, "#dcd4c4")):
            g.m["stone"].quad((*(c+p*r0), y+h0), (*(c+p*r1), y+h1), (*(c+r*r1), y+h1), (*(c+r*r0), y+h0), t)
        if i % 3 == 0:
            g.beam((*(c+p*31.2), y+9.2), (*(c+p*34.4), y+9.96), .1, "#4f473c")
    # Closed drum with a ribbed skin; its plant and white cylinders above.
    r, h0, h1 = 27.5, 11.6, 19.2
    wall = disc(r)
    g.extrude(wall, y+h0, y+h1, "#33373c", "painted", None)
    g.m["stone"].roof(disc(r), y+h1, "#8f877b")
    for a in np.linspace(0, 2*math.pi, 97)[:-1]:
        d = np.array([math.cos(a), math.sin(a)])
        g.beam((*(c+d*(r+.02)), y+h0+.4), (*(c+d*(r+.02)), y+h1), .1, "#24272b", "painted")
    for a in range(48):
        p, q = (c+(r-.3)*np.array([math.cos(t*math.pi/24), math.sin(t*math.pi/24)]) for t in (a, a+1))
        g.rail(p, q, y+h1, "#dfe1de", 1.2, 4)
    # Red neon tangle all round, an abstract drawing without letters.
    rng = np.random.default_rng(153)
    spot = lambda t, h: (*(c+(r+.17)*np.array([math.cos(t), math.sin(t)])), y+h)
    t = .1
    while t < 3.3:
        w = rng.uniform(.075, .125)
        lo, hi = 13.1, 17.8
        path = [[(0, lo), (.35, hi), (.7, lo), (.98, hi)], [(0, hi), (.5, hi), (.85, 15.4), (.45, lo), (0, 15.2)],
                [(0, lo), (.55, hi), (.9, hi-1.2), (.6, 14.8), (.95, lo)]][rng.integers(3)]
        for (a, h), (b, k) in zip(path[:-1], path[1:]):
            m = 2
            for i in range(m):
                g.beam(spot(t+w*(a+(b-a)*i/m), h+(k-h)*i/m), spot(t+w*(a+(b-a)*(i+1)/m), h+(k-h)*(i+1)/m), .26, "#ff3d3a", "lamp", .1)
        t += w*1.12
    for i in range(7):
        a = .55+i*.34
        p = c+22.5*np.array([math.cos(a), math.sin(a)])
        g.post(p, 2.05, y+h1, y+h1+2.8, "#eceeec", "painted", 20)
        g.post(p, 1.5, y+h1+2.8, y+h1+3.3, "#c9cdcb", "painted", 14)
    # Olive trees at the foot, on the side of the course.
    for a in np.arange(.2, 3.1, .24):
        p = c+36.4*np.array([math.cos(a), math.sin(a)])
        if g.free(p, 1.3):
            z = g.ground(p)
            olive(g, p, z)
    if tail:
        body = tail[0].difference(disc(35.5))
        for p in polygons(body):
            if p.area > 200:
                hall(g, p, 0, 10, "#8f8b83", False)


def olive(g, p, z, s=1.):
    g.beam((*p, z-.2), (*(p+.15), z+1.7*s), .22*s, "#6f6350", "stone")
    for i, (dx, dz, h, r) in enumerate(((0, 0, 2.5, 1.05), (.7, .3, 2.1, .7), (-.5, .55, 2.2, .75))):
        o = p+np.array([dx, dz])*s
        a = np.arange(6)*math.pi/3+i
        ring = np.column_stack((np.cos(a), np.sin(a)))*r*s
        for k in range(6):
            q, w = o+ring[k], o+ring[(k+1) % 6]
            g.m["stone"].add([(*q, z+h*s), (*w, z+h*s), (*o, z+(h+r*.8)*s), (*o, z+(h-r*.7)*s)], (0, 2, 1, 0, 1, 3), "#75805f" if (i+k) % 2 else "#66724f")


def flag(g, item):
    c = np.asarray(g.plan(item).centroid.coords)[0]
    y = g.ground(c)
    g.post(c, 2.2, y-.4, y+.5, "#c9c4b8")
    hs = np.linspace(.5, 50, 9)
    for a, b in zip(hs[:-1], hs[1:]):
        r = lambda h: .45-.28*h/50
        g.post(c, r(a), y+a, y+b, "#f1f1ee", "painted", 12, r(b))
    g.post(c, .32, y+50, y+50.5, "#d8b44a", "metal", 10)
    # Fourteen by nine metres, red, gold twice as wide, red.
    d = np.array([.92, .39])
    n = np.array([-d[1], d[0]])
    X, U = np.linspace(0, 1, 19), np.array([0, .25, .5, .75, 1.])
    def at(s, t):
        x = 14*s
        p = c+d*(x*.965+.3)+n*(math.sin(x*.95-t*.8)*.62*(.25+s)+.35*math.sin(x*.42))
        return (*p, y+49.4-9*t-1.5*s*s-.25*math.sin(x*.8+1)*s)
    for i in range(18):
        for j in range(4):
            g.m["painted"].quad(at(X[i], U[j+1]), at(X[i], U[j]), at(X[i+1], U[j]), at(X[i+1], U[j+1]), "#b8141d" if j in (0, 3) else "#f2b800")
    # Arms reduced to their masses: shield, columns and crown.
    side = lambda s, t, o: tuple(np.add(at(s, t), (*(n*o), 0)))
    for o in (.05, -.05):
        for s0, s1, t0, t1, tone in ((.25, .35, .4, .62, "#a8232a"), (.25, .3, .4, .5, "#c9a545"), (.3, .35, .5, .6, "#c9a545"), (.215, .235, .38, .62, "#d8d4c6"),
                                     (.365, .385, .38, .62, "#d8d4c6"), (.262, .338, .32, .39, "#9a2026")):
            o2 = o*(1.5 if tone == "#c9a545" else 1)
            g.m["painted"].quad(side(s0, t1, o2), side(s0, t0, o2), side(s1, t0, o2), side(s1, t1, o2), tone)


# -- bridges ------------------------------------------------------------------
def bridge(g, item, taken):
    """Box truss of the event, both faces clad, with its stair towers."""
    from venues.city import tone
    poly = g.plan(item)
    c, u, v, long, deep = g.axes(poly)
    y = g.base(poly)
    low, high = y+float(item.get("base") or 6), y+float(item.get("height") or 9.2)
    skin = tone(item, "wall", NAVY)
    dark = "#%02x%02x%02x" % tuple(int(int(skin[i:i+2], 16)*.8) for i in (1, 3, 5))
    q = Plot(g, c, u, v, 0)
    h, d = long/2, deep/2
    q.box(-h, h, -d, d, low, low+.35, "#9da3a5", "metal", "#77797a")
    q.box(-h, h, -d-.08, d+.08, high-.12, high, "#9da3a5", "metal", "#b9bcba")
    for s in (-1, 1):
        q.box(-h, h, s*(d+.02)-.06, s*(d+.02)+.06, low-.3, high+.12, skin)
        q.box(-h, h, s*(d+.12)-.03, s*(d+.12)+.03, low-.3, low+.05, WHITE)
        for a in np.arange(-h+3, h-1, 3):
            q.box(a-.025, a+.025, s*(d+.095)-.015, s*(d+.095)+.015, low+.05, high+.12, dark, roof=False, floor=False)
    for a in np.arange(-h, h+.1, long/max(2, round(long/2.6))):
        q.bar((a, -d, low-.05), (a, d, low-.05), .14, STEEL)
    for e in (-1, 1):
        a0, a1 = sorted((e*h, e*(h+4.6)))
        foot = q.poly(a0, a1, -d-.6, d+.6)
        if g.keep.intersects(foot) or any(foot.intersects(t) for t in taken):
            # No room for the tower: four posts where the ground is clear.
            for b in (-d+.2, d-.2):
                p = q.p(e*(h-.4), b)
                if g.free(p, .5):
                    g.beam((*p, g.ground(p)-.3), (*p, low), .3, STEEL)
            continue
        z = g.ground(q.p((a0+a1)/2, 0))
        q.box(a0, a1, -d-.6, d+.6, z+.4, high+.3, skin, roof="#a3a8a9")
        q.box(a0, a1, -d-.7, d+.7, z-.4, z+.4, "#a9aaa6", "stone")
        for s in (-1, 1):
            q.box(a0-.05, a1+.05, s*(d+.66)-.04, s*(d+.66)+.04, z+3.2, z+3.35, dark)
            for a in (a0+1.5, a1-1.5):
                q.box(a-.04, a+.04, s*(d+.66)-.04, s*(d+.66)+.04, z+.4, high+.3, dark, roof=False)
        # Clad flight going away from the course, or folded beside the tower.
        for run in ("out", 1, -1):
            if run == "out":
                f = (a1, a1+14) if e > 0 else (a0, a0-14)
                shape = q.poly(min(f), max(f), -1.6, 1.6)
                r = Plot(g, q.p(f[0], 0), u*e, v, 0)
            else:
                shape = q.poly(a0+.5, a1-.5, min(run*(d+.7), run*(d+14.7)), max(run*(d+.7), run*(d+14.7)))
                r = Plot(g, q.p((a0+a1)/2, run*(d+.7)), v*run, u, 0)
            if g.keep.intersects(shape.buffer(.4)) or any(shape.intersects(t) for t in taken):
                continue
            zz = g.ground(r.p(14, 0))
            r.bar((0, 0, low-.1), (13.6, 0, zz+.1), 3., "#7f8587", deep=.2)
            for b in (-1.6, 1.6):
                g.m["painted"].quad(r.at(0, b, z), r.at(0, b, low+1.6), r.at(13.8, b, zz+1.7), r.at(13.8, b, zz), skin)
                r.bar((0, b, low+1.7), (13.8, b, zz+1.75), .08, STEEL)
                for a in (3.4, 6.8, 10.2):
                    top = low+1.6+(zz+1.7-low-1.6)*a/13.8
                    r.bar((a, b*1.03, zz-.1), (a, b*1.03, top), .08, dark, "painted")
            break


def portals(g):
    """M-11 underpasses: lintel, blue rail, noise screens and wing walls."""
    f = g.site.ribbons
    s = f[:, 9]
    for item, lintels in ((g.find("underpass turn 6")[0], ("#17308c", "#17308c")), (g.find("underpass turn 17")[0], ("#0f6b38", "#17308c"))):
        i = np.flatnonzero(shp.contains_xy(g.survey.polygon(item).buffer(.5), f[:, 0], f[:, 1]))
        if len(i) < 8:
            continue
        for k, e, tint in ((i[0], -1, lintels[0]), (i[-1], 1, lintels[1])):
            n = f[k, 3:5]/np.hypot(*f[k, 3:5])
            t = f[min(k+2, len(f)-1), :2]-f[k-2, :2]
            t = t/np.hypot(*t)*e               # out of the tunnel
            q = Plot(g, f[k, :2]+t*.35, n*-e if False else n, -t, float(f[k, 2]))
            half = float(np.median(f[i, 10]))
            wide, reach = half+1.5, half+1.5+3
            low, high = 5.25, 7.1
            q.box(-reach, reach, -.05, .25, high-.5, high+.35, "#d6cbb4", "stone")
            q.box(-wide-.6, wide+.6, -.25, -.02, low-.25, high-.5, tint)
            g.sign("MADRID", q.p(-3.2, -.28) if e else 0, q.p(3.2, -.28), q.y+low, q.y+high-.7, tint, "#eceae2")
            # Deck edge: blue bridge rail and green framed screens.
            for h in (.45, .8, 1.1):
                q.bar((-reach, .3, high+.35+h), (reach, .3, high+.35+h), .11, "#24509b")
            for a in np.linspace(-reach, reach, 12):
                q.bar((a, .3, high+.3), (a, .3, high+1.5), .13, "#24509b")
                q.bar((a, .9, high+.3), (a, .9, high+3.1), .1, "#1f8a5b")
            q.face(-reach, reach, .9, high+.7, high+3., "#a9c9bd", "glass")
            for h in (.7, 3.05):
                q.bar((-reach, .9, high+h), (reach, .9, high+h), .09, "#1f8a5b")
            # Wing walls down the banks.
            for side in (-1, 1):
                a = side*(wide+.35)
                for j in range(3):
                    p, r = q.p(a+side*j*1.7, -j*3), q.p(a+side*(j+1)*1.7, -(j+1)*3)
                    if not (g.free(p, .5) and g.free(r, .5)):
                        break
                    h0, h1 = high+.3-1.9*j, high+.3-1.9*(j+1)
                    y0, y1 = g.ground(p)-.6, g.ground(r)-.6
                    if q.y+h1 > y1:
                        g.m["stone"].quad((*p, y0), (*p, q.y+h0), (*r, q.y+h1), (*r, y1), "#c8bfae")
                        g.beam((*p, q.y+h0), (*r, q.y+h1), .45, "#d6cbb4", "stone", .25)


def lids(g):
    """Carriageway over the two underpasses, so the motorway goes on."""
    f = g.site.ribbons
    for item in (g.find("underpass turn 6")[0], g.find("underpass turn 17")[0]):
        i = np.flatnonzero(shp.contains_xy(g.survey.polygon(item).buffer(.5), f[:, 0], f[:, 1]))
        if len(i) < 8:
            continue
        n = f[i, 3:5]/np.hypot(*f[i, 3:5].T)[:, None]
        reach = float(np.median(f[i, 10]))+4.5
        y = f[i, 2]+5.2+.80
        a, b = f[i, :2]-n*reach, f[i, :2]+n*reach
        for k in range(len(i)-1):
            g.m["stone"].quad((*a[k], y[k]), (*b[k], y[k]), (*b[k+1], y[k+1]), (*a[k+1], y[k+1]), "#6f7274")


# -- event structures ---------------------------------------------------------
def pavilion(g, item, y=None, floors=2, wall=WHITE, terrace=None):
    """Modular hospitality: frames, glass, deck and a rail."""
    poly = shp.orient_polygons(g.plan(item))
    c = np.asarray(poly.exterior.coords)[:, :2]
    y = g.base(poly) if y is None else y
    y = float(np.median(g.site.ground.height(c)))
    tall = float(item.get("height") or 9)
    body, step = tall-2.4, (tall-2.4)/floors
    g.extrude(poly, y-1, y+.3, "#8f918f", "stone", "#8f918f")
    inner = poly.buffer(-2., join_style="mitre")
    for k in range(floors):
        for p in polygons(inner):
            g.extrude(p, y+.3+k*step, y+.3+(k+1)*step-.3, GLASS, "glass")
        g.extrude(poly, y+(k+1)*step, y+(k+1)*step+.3, wall, "painted", "#6e7173", True)
    top = y+body+.3
    for a, b in zip(c[:-1], c[1:]):
        size = np.hypot(*(b-a))
        n = max(1, round(size/5))
        for i in range(n):
            p = a+(b-a)*i/n
            g.beam((*p, y), (*p, top+2.4 if terrace else top), .22, wall, "painted")
        if size > 1:
            for k in range(1, floors+1):
                g.rail(a, b, y+k*step+.3, "#9aa2a4", 1.05, 2.5)
    return poly, y, top


def oval(g, item):
    """Pavilion inside the bowl, waves of white membrane over its terrace."""
    poly, y, top = pavilion(g, item, wall="#dcdcd6", terrace=True)
    c, u, v, long, deep = g.axes(poly)
    q = Plot(g, c, u, v, top)
    n = 14
    rise = lambda a, b: 2.7+.75*math.cos(a*2*math.pi/12)-.0028*b*b
    for i in range(n*2):
        a0, a1 = -long/2-1+(long+2)*i/(2*n), -long/2-1+(long+2)*(i+1)/(2*n)
        w = lambda a: deep/2*math.sqrt(max(.12, 1-(max(0, abs(a)-(long-deep)/2)/(deep/2+1))**2))
        for s in np.linspace(-1, 1, 7)[:-1]:
            t = s+1/3
            g.m["painted"].quad(q.at(a0, s*w(a0), rise(a0, s*w(a0))), q.at(a0, t*w(a0), rise(a0, t*w(a0))),
                                q.at(a1, t*w(a1), rise(a1, t*w(a1))), q.at(a1, s*w(a1), rise(a1, s*w(a1))), "#ecebe4" if i % 4 < 2 else "#dedcd3")


def deck15(g, item):
    pavilion(g, item, wall=BLACK)


def feathers(g):
    """Feather banners along the top row of the open stands."""
    tones = ("#d8b32c", "#c9284f", "#1f3a7a", "#e0803a", "#2d66b8")
    names = ("GE1-GE3", "GE4", "GE5", "GE6", "GE7", "GE8", "GE9", "GE10", "GE11", "GE17", "GE18", "GE14", "GE20", "GK", "GC3", "GF3", "GC1")
    k = 0
    for item in g.items:
        if item["kind"] != "grandstand" or item.get("roof") or not item["name"].startswith(names):
            continue
        c = np.asarray(g.survey.points(item))
        look = g.survey.facing(item)
        if look is None or len(c) != 4:
            continue
        mids = (c+np.roll(c, -1, 0))/2-c.mean(0)
        i = int((mids@-look/np.linalg.norm(mids, axis=1)).argmax())
        a, b = c[i], c[(i+1) % 4]
        top = float(item["height"])
        n = max(2, round(math.dist(a, b)/8))
        t = (b-a)/math.dist(a, b)
        for j in range(n):
            p = a+(b-a)*(j+.5)/n-look*.45
            y = g.ground(p)
            k += 1
            if not g.free(p, .5):
                continue
            g.beam((*p, y-.2), (*p, y+top+3.6), .07, "#cfd3d3")
            z = y+top+.6
            w = t*(.95 if k % 2 else .85)+look*.12*(k % 3-1)
            shape = [(0, 0), (.75, .15), (1, 1.1), (.95, 2.1), (.55, 2.8), (0, 3.)]
            pts = [(*(p+w*s), z+h) for s, h in shape]
            g.m["painted"].add(pts, (0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5), tones[k % 5])


def tower_crane(g, item, k):
    c = np.asarray(g.plan(item).centroid.coords)[0]
    y, high = g.ground(c), float(item["height"])
    a = (.35, 1.2, 2.6, .1, 2.1, 5.6)[k]
    u = np.array([math.cos(a), math.sin(a)])
    step = 6.
    for i in range(int(high/step)):
        g.lattice(c, u, 2., y+i*step, y+min(high, (i+1)*step), RED if i % 2 else WHITE, 3., .15)
    top = y+high
    g.box(c+np.array([-u[1], u[0]])*1.4, u, 2., 1.5, top-2, top+.3, "#dfe2df")
    luff = k in (1, 3, 4)
    slope = .95 if luff else 0
    for i in range(8):
        p, q = c+u*(i*5.6)*(.62 if luff else 1), c+u*((i+1)*5.6)*(.62 if luff else 1)
        h0, h1 = top+i*5.6*slope*.8, top+(i+1)*5.6*slope*.8
        tint = RED if i % 2 else WHITE
        n = np.array([-u[1], u[0]])*.6
        for o, h in ((n, 0), (-n, 0), (n*0, 1.3)):
            g.beam((*(p+o), h0+h), (*(q+o), h1+h), .16, tint)
        g.beam((*(p+n), h0), (*(q), h1+1.3), .09, tint)
        g.beam((*p, h0+1.3), (*(q-n), h1), .09, tint)
    g.truss(c, c-u*13, top, top+1.2, WHITE, .14, 3)
    g.box(c-u*11.5, u, 3, 1.8, top-2.2, top, "#8c8e8c", "stone")
    g.beam((*c, top), (*c, top+7), .5, RED)
    for s, h in ((-12, 1), (24 if not luff else 20, 1.3 if not luff else 24)):
        g.beam((*c, top+7), (*(c+u*s), top+h), .07, "#51585b")
    if not luff:
        g.beam((*(c+u*30), top), (*(c+u*30), top-15), .05, "#33383a")


def flats(g):
    """Homes going up north of the banking, seven and eight storeys."""
    y0 = float(np.median(g.site.ground.height(np.array([[-560., -965.], [-480, -965], [-400, -965]]))))
    def block(x0, x1, z0, z1, floors, kind):
        poly = shp.orient_polygons(shp.Polygon([(x0, -z0), (x1, -z0), (x1, -z1), (x0, -z1)]))
        y = float(np.median(g.site.ground.height(np.asarray(poly.exterior.coords)[:, :2])))
        high = floors*3.1+.8
        if kind == "frame":
            for k in range(floors+1):
                g.extrude(poly, y+k*3.1-.1, y+k*3.1+.18, "#b9b3a8", "stone", "#aaa59b", True)
            g.extrude(poly.buffer(-5, join_style="mitre"), y, y+high-2, "#5c6063", "stone", None)
            for x in np.arange(x0+.6, x1, 5.5):
                for z in (z0+.5, z1-.5):
                    g.beam((x, -z, y), (x, -z, y+high-.6), .4, "#a7a196", "stone")
            q = Plot(g, (x0, -z0), (1, 0), (0, -1), y)
            for i, x in enumerate(np.arange(0, x1-x0-6, 7.3)):
                for k in range(floors):
                    if (i*3+k*5) % 4 < 2:
                        q.face(x, x+7, -.15, k*3.1+.3, k*3.1+3., "#2f6ea0" if (i+k) % 3 else "#7fa7b8")
        else:
            wall = {"white": "#e8e6df", "brick": "#8c3f2c"}[kind]
            g.facade(poly, y-.6, y+high, floors, 3.4, wall, "#39464e", "#b6b1a6", sill=.42, pier=.52, deep=.3)
            q = Plot(g, (x0, -z0), (1, 0), (0, -1), y)
            for x in np.arange(3, x1-x0-3, 10.2):
                for k in range(1, floors):
                    q.box(x, x+3, -1.2, 0, k*3.1-.05, k*3.1+.12, "#d6d3ca")
                    q.face(x, x+3, -1.2, k*3.1+.12, k*3.1+1.1, "#8c3f2c" if kind == "white" else "#e8e6df")
            for x in (x0+8, x1-10):
                g.box((x, -(z0+z1)/2), (1, 0), 5, 4, y+high, y+high+2.4, wall, "stone")
    block(-568, -522, 962, 977, 7, "frame")
    block(-519, -501, 962, 990, 9, "frame")
    block(-498, -470, 961, 978, 6, "white")
    block(-469.5, -441, 961, 978, 7, "white")
    block(-440.5, -418, 961, 978, 7, "brick")
    block(-417.5, -389, 961, 978, 7, "white")
    block(-494, -434, 1012, 1030, 8, "white")
    block(-430, -386, 1012, 1030, 7, "brick")


def memorial(g, item):
    c = np.array([-562., -303.])
    c = np.asarray(g.plan(item).centroid.coords)[0]
    a = np.linspace(0, 2*math.pi, 41)[:-1]
    ring = np.column_stack((np.cos(a), np.sin(a)))
    grade = lambda p: float(g.site.ground.upper(np.asarray(p)[None])[0])
    pts = [[(*(c+d*r), grade(c+d*r)+h) for r, h in ((15.6, .05), (14.2, .75), (12.6, .75), (11.4, .06))] for d in ring]
    for i in range(40):
        for j in range(3):
            g.m["stone"].quad(pts[i][j], pts[i][j+1], pts[(i+1) % 40][j+1], pts[(i+1) % 40][j], "#a98f63" if j != 1 else "#8f8a5c")
        g.m["stone"].add([pts[i][3], pts[(i+1) % 40][3], (*c, grade(c)+.1)], (0, 1, 2), "#d8c3a0")
    y = grade(c)
    for u, long, o in ((np.array([1., -.06]), 13, (0, 0)), (np.array([.06, 1.]), 11, (0, 5.5))):
        g.box(c+np.array(o)*[1, 1], u/np.hypot(*u), long, 1.2, y-.3, y+2.1, "#cfc6b6", "stone")
    for i in range(0, 40, 4):
        olive(g, c+ring[i]*13.4, grade(c+ring[i]*13.4)+.6, .55)


def petrol(g, item):
    poly = g.plan(item)
    c, u, v, long, deep = g.axes(poly)
    y = float(np.median(g.site.ground.height(np.asarray(poly.exterior.coords)[:, :2])))
    g.extrude(shp.orient_polygons(poly), y+4.7, y+5.5, "#c62129", "painted", "#a63a35", True)
    g.extrude(shp.orient_polygons(poly).buffer(.04, join_style="mitre"), y+4.95, y+5.12, "#f0c62c")
    for a in (-6, 0, 6):
        for b in (-4, 4):
            p = c+u*a+v*b
            g.post(p, .22, y-.2, y+4.7, "#d9dad6", "painted", 10)
            g.box(p+u*1.4, u, 1., .55, y, y+1.9, "#e6e4dd")
            g.box(p+u*1.4, u, 1.6, 1.3, y-.1, y+.16, "#b6b5af", "stone")
    e = np.array([1., 0.])
    shop = np.array([-478., -143.])
    g.box(shop, e, 11, 14, y-.5, y+4.3, WHITE)
    g.box(shop-np.array([5.55, 0]), np.array([0, 1.]), 11, .1, y+.2, y+3, GLASS, "glass")
    g.box(shop, e, 11.4, 14.4, y+3.4, y+4.1, "#c62129", roof="#c9c8c2")
    for i in range(5):
        g.box((-466+i*5.4, -139), np.array([0, 1.]), 10, .3, y-.3, y+3.6, WHITE)
    g.box((-455, -139), e, 27, 11, y+3.6, y+4, "#dfe0dc")
    # Price sign by the road, plain panels.
    f = g.site.frames
    k = int(((f[:, :2]-(c+u*0))**2).sum(1).argmin())
    n = c-f[k, :2]
    n /= np.hypot(*n)
    for d in np.arange(11, 24, .5):
        p = f[k, :2]+n*d
        if g.free(p, 1.6):
            z = g.ground(p)
            t = np.array([-n[1], n[0]])
            g.box(p, n, 1.9, .5, z-.3, z+8, "#f0eee8")
            g.box(p, n, 1.94, .54, z+6.2, z+8.05, "#f0c62c")
            g.box(p, n, 1.94, .54, z+3.9, z+5.6, "#c62129")
            for h in (1.1, 2., 2.9):
                g.box(p, n, 1.96, .56, z+h, z+h+.55, "#22262a")
            break


def guyed_mast(g, item):
    c = np.asarray(g.plan(item).centroid.coords)[0]
    y = g.ground(c)
    u = np.array([.985, -.172])
    g.box(c, u, 2.4, 2.4, y-.4, y+.5, "#a9aaa6", "stone")
    for i in range(5):
        g.lattice(c, u, 1.2, y+.5+7.8*i, y+.5+7.8*(i+1), "#b4babc" if i % 2 == 0 else "#c5cacb", 1.3, .07)
    g.box(c, u, 1.7, 1.7, y+39.5, y+39.7, "#8b9092", "metal")
    g.beam((*c, y+39.7), (*c, y+43), .08, STEEL)
    for h in (31, 36):
        g.box(c+u*.9, u, .4, .5, y+h, y+h+1.6, WHITE)
    # Guys run back over the paddock and along the building, never over the lane.
    for a in (np.array([-.55, -.83]), np.array([.3, -.95]), np.array([-.985, -.12])):
        for h, d in ((14, 12), (26, 18), (38.5, 24)):
            p = c+a*d
            g.beam((*c, y+h), (*p, max(g.ground(p), y)+(14.2 if a[1] > -.5 else 0)), .035, "#7d8385")


def motorhomes(g, taken):
    """Team units in the paddock west of the garages. Plain colours only."""
    o = np.array([-82., 806.])
    u, v = np.array([-.985, .1727]), np.array([-.1727, -.985])
    tones = ("#30363d", "#26364f", "#7a2328", "#d9d9d4", "#2d4a44", "#3d4c63", "#cc6f2c", "#5a6166", "#1f3f77", "#8f9496", "#26282c")
    for i in range(11):
        a, b = (0, 26)[i % 2], 4+(i//2)*18
        q = Plot(g, o, u, v, 0)
        poly = q.poly(a, a+17, b, b+13)
        if g.keep.intersects(poly.buffer(1)) or any(poly.intersects(t) for t in taken):
            continue
        y = float(np.median(g.site.ground.height(np.asarray(poly.exterior.coords)[:, :2])))
        g.facade(shp.orient_polygons(poly), y-.5, y+7.6, 2, 2.6, tones[i], "#2b3a43", "#b9bab6", sill=.34, pier=.16, deep=.25, mat="painted")
        q.y = y
        for s in (.3, 16.7):
            q.bar((a+s, b+.3, 7.6), (a+s, b+.3, 10), .1, STEEL)
        q.slab(a+1, a+16, b+1.5, b+11, 10, WHITE, h2=9.6)
        for s in (1, 16):
            for t in (1.5, 11):
                q.bar((a+s, b+t, 7.6), (a+s, b+t, 9.8), .09, STEEL)


def tent(g, item):
    poly, y, top = pavilion(g, item, wall=WHITE, terrace=True)
    c, u, v, long, deep = g.axes(poly)
    q = Plot(g, c, u, v, top)
    for s in (-1, 1):
        q.slab(-long/2-.4, long/2+.4, s*(deep/2+.4), 0, 2.4, LINEN, h2=4.2)
    for a in (-long/2, long/2):
        g.m["painted"].add([q.at(a, -deep/2, 2.4), q.at(a, 0, 4.2), q.at(a, deep/2, 2.4)], (0, 1, 2), LINEN)


def build(site, layer, stats, stands):
    g = City(site, layer)
    by = {v.get("name"): v for v in g.items}
    count = lambda: sum(len(b.tris) for b in g.m.values())//3
    tally, last = {}, 0
    def done(name):
        nonlocal last
        now = count()
        tally[name] = tally.get(name, 0)+now-last
        last = now
    pits(g, by["Pit building BB"], [1.6+10*i for i in range(6)], [(0, 1.6), (61.6, 62.)], 2, True)
    pits(g, by["Pit building B"], [10+10*i for i in range(4)]+[61+10*i for i in range(4)], [(0, 10), (50, 61), (101, 110)], 8, False)
    pits(g, by["Pit building A"], [12+10*i for i in range(4)]+[62+10*i for i in range(4)], [(0, 12), (52, 62), (102, 108)], 16, False)
    q, long = pits(g, by["Pit building AA"], [3.4+10*i for i in range(6)], [(0, 3.4), (63.4, 70.4)], 24, True)
    scaffold_stairs(q, long+.3, long+3.5, 6, 18, 13.7)
    race_control(g, by["Race control"])
    done("pits")
    gantry(g, by["Start gantry"])
    guyed_mast(g, by["Guyed mast by the pit building"])
    done("gantry")
    puerta_sur(g, by["Puerta Sur, south entrance of the exhibition centre"])
    north_entrance(g, by["North entrance building"])
    done("entrances")
    for p, number, high, tone, sky in HALLS:
        poly = site.madrid.get((number, p))
        if poly is None:
            continue
        if number in (1, 2):
            for n in "ABAABB":
                pass
            poly = max(polygons(poly.difference(shp.union_all([g.plan(by["Pit building "+n]).buffer(.6) for n in ("A", "B", "AA", "BB")]))), key=lambda r: r.area)
        if number == 10:
            poly = max(polygons(poly.difference(g.keep.buffer(2.5))), key=lambda r: r.area)
        y = hall(g, poly, number, high, tone, sky)
        if number == 10:
            number_plate(g, poly, y, (300, 200), "10", high)
        elif number == 8:
            number_plate(g, poly, y, (325, 440), "8", high)
    north = shp.make_valid(site.madrid[(14, VAULTS[0][0])])
    y = vault(g, north, 14, 23.5, 27.3)
    number_plate(g, north, y, (530, 520), "14", 22)
    south = g.plan(by["Exhibition hall 12"])
    y = vault(g, south, 12, 24.5, 27.8)
    number_plate(g, south, y, (420, 745), "12", 23)
    number_plate(g, south, y, (545, 690), "12", 23)
    done("halls")
    round_hall(g, by["Round headed hall of turn 3"])
    flag(g, by["Great flag of turn 3"])
    done("turn3")
    taken = [g.plan(v) for v in g.items if v["kind"] in ("grandstand", "building", "pit_building", "hospitality") and v.get("name") != "La Monumental banked turn"]
    for v in g.items:
        if v["kind"] == "footbridge":
            bridge(g, v, taken)
    done("bridges")
    portals(g)
    lids(g)
    done("portals")
    oval(g, by["La Monumental hospitality oval"])
    deck15(g, by["Hospitality deck turn 15"])
    tent(g, by["Hospitality building behind turn 2"])
    tent(g, by["Hospitality building behind turn 3"])
    done("hospitality")
    feathers(g)
    done("banners")
    for i in range(6):
        tower_crane(g, by[f"Tower crane {i+1}"], i)
    flats(g)
    done("building site")
    memorial(g, by["Memorial of the Civil War bunkers"])
    petrol(g, by["Petrol station"])
    motorhomes(g, taken)
    done("rest")
    stats["madring"] = dict(tally, total=count(), garages=29)
    print("MADRING", stats["madring"], flush=True)
    return g.finish()+g.signs()
