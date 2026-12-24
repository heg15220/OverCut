"""RF-3D-02/03 RNF-02/03/07 SRS §6 §7.2. Adelaide Street Circuit, November 1994.

What made the place recognisable in race week. Pit row with its green and
yellow awnings, race control, the boxes along the top of the main stand, the
guest tower of the hairpin, the blue footbridges, the Stag Hotel, the East End
exchange and the grandstand of 1882 on Victoria Park. Plans and heights come
from fieldwork/6/sheet.json. Nothing here is copied from a photograph.

Looked at for proportion, storeys, openings and colour:
  pits, tower, boxes  commons.wikimedia.org File:1995_Australian_Grand_Prix_1.jpg
  garage modules      gpdestinations.com, 1985 visit, and racefans.net/?p=311063
  guest tower         planetf1.com, Adelaide hairpin from the stand, 1995
  bridges, boards     motorsportmagazine.com galleries of 1990, 1994 and 1995
  Stag Hotel          commons.wikimedia.org File:The_Stag_Hotel,_Adelaide.JPG
  Exchange            commons.wikimedia.org File:Adelaide_Fruit_and_Produce_Exchange_Building_Adelaide.jpg
  grandstand of 1882  City of Adelaide, Old Grandstand information sheet (1996 photographs)
  tents, racecourse   aerial frames 04869_00002 and 04869_00003, 13 November 1994

Not photographed in 1994 and therefore inferred: back of the pit row, inside of
the garages, rear of the Stag, racecourse club house, and digits of the boards.
"""
from atlasgeo import np, shp, math, polygons
from blender_mesh import Batch
from venues.city import City, tone

BUILT = ("Pantalla de la torre de invitados", "Cabinas de televisión sobre la tribuna principal", "Torre de tiempos de Rundle Road",
         "Torre de tiempos de la recta Brabham", "Semáforo de salida", "Pabellón del hipódromo junto a la curva 15",
         "Edificio social del hipódromo sur", "Edificio social del hipódromo este", "Nave del hipódromo")
OWN = {"pit_building", "hospitality", "landmark", "footbridge", "canopy", *BUILT}

WHITE, CREAM, STEEL, BLUE, YELLOW, GREEN = "#eeeee8", "#d9c7a0", "#b4babc", "#24388c", "#e3bd3a", "#2f7a4f"
DARK, FLOOR, CANVAS = "#23272a", "#9b9a95", "#f3f2ec"


def prepare(site):
    """Remove what was built later and give the mapped streets local finishes."""
    import measured
    s = measured.survey(site)
    marks = [s.polygon(v) for v in s.data["structures"] if v["kind"] in ("landmark", "building") and len(s.points(v)) > 2]
    kept = []
    for f in site.context["features"]:
        if f["kind"] not in ("building", "canopy") or f.get("source") == "fieldwork" or len(f["points"]) < 3:
            kept.append(f)
            continue
        poly = shp.make_valid(shp.Polygon(f["points"]))
        c = poly.centroid
        near = lambda x, z, r=6.: math.hypot(c.x-x, c.y-z) < r
        # The pit row of 2009, the flats that replaced the market yards and
        # the tower beside the brewery are absent from the 1994 frames.
        if "Pit building" in (f.get("name") or "") or near(-907, -777) or near(-411, -940) or near(-921, -773):
            continue
        if any(poly.intersection(m).area > .2*min(poly.area, m.area) for m in marks):
            continue
        d = site.track.distance(poly)
        if d < 190 and f["kind"] == "building":
            f = finish(dict(f), poly, c, d)
        kept.append(f)
    site.context["features"] = kept


def finish(f, poly, c, d):
    seed = int(abs(c.x*7.3+c.y*13.1))
    high = f.get("height") or 0
    if poly.area > 780 and high > 20 and (f.get("levels") or 9) < 4:
        f.update(height=9., levels=2)       # a spot height on a mast
    levels = f.get("levels") or max(1, round((f.get("height") or 5)/3.6))
    sub = f.get("sub") or ""
    home = levels <= 2 and poly.area < 460
    if not f.get("colour"):
        wall = ("#a5654c", "#cdb58c", "#dccfb2", "#8d8780", "#b98a63", "#c9c0ac", "#94573f") if home else \
               ("#a8674d", "#d6c5a1", "#c8bda6", "#97614b", "#dcd6c8", "#b7a486", "#a99a86")
        f["colour"] = wall[seed % 7]
    if not f.get("roof_colour"):
        f["roof_colour"] = ("#a4583a", "#8f9897", "#9c5238", "#a9adaa", "#7f8784")[seed//7 % 5] if home else ("#9a9c98", "#b3b1a8", "#8b8f8d")[seed % 3]
    if home and not f.get("roof") and poly.geom_type == "Polygon" and poly.area > 45 and "garage" not in sub and "carport" not in sub:
        box = poly.minimum_rotated_rectangle
        if poly.area > .72*box.area:
            f.update(roof="hipped", roof_height=round(min(3., .33*min(box.exterior.length/4, 9)), 2))
    return f


class Board(City):
    """City with lettering that is drawn once however often it is used."""
    def __init__(self, site, layer):
        super().__init__(site, layer)
        self.art, self.put = [], []

    def sign(self, text, a, b, low, high, ground, ink):
        span = math.dist(a, b)
        key = (text, round(span/(high-low), 1), ground, ink)
        if key not in self.art:
            self.art.append(key)
        self.put.append((self.art.index(key), a, b, low, high))

    def signs(self):
        if not self.put:
            return []
        from atlasgeo import cv
        from trackside.kit import _type, rgb
        tall, wide, n = 96, 1536, len(self.art)
        sheet = np.zeros((tall*n, wide, 3), "u1")
        board = Batch("city-signs", image="city-signs.png", roughness=.6)
        for i, (text, ratio, ground, ink) in enumerate(self.art):
            row = np.empty((tall, wide, 3), "u1")
            row[:] = rgb(ground)
            w = _type(text, tall-20, rgb(ink), rgb(ground))
            fit = min(wide-60, max(8, round(w.shape[1]*wide/(tall*ratio))))
            w = cv.resize(w, (fit, tall-20), interpolation=cv.INTER_AREA)
            row[10:10+len(w), (wide-fit)//2:(wide-fit)//2+fit] = w
            sheet[i*tall:(i+1)*tall] = row
        for i, a, b, low, high in self.put:
            v0, v1 = self.sign_row(i, n)
            board.quad((*a, low), (*a, high), (*b, high), (*b, low), "#ffffff", [(1, v0), (1, v1), (0, v1), (0, v0)])
        assert cv.imwrite(str(self.site.path/"city-signs.png"), sheet[:, :, ::-1])
        return [board.finish(self.site, self.layer)]


class Front:
    """Elevation as its viewer sees it: x to the right, h up, z towards him."""
    def __init__(self, g, left, right, slope=False, base=None, deep=6.):
        self.g, self.o = g, np.asarray(left, float)
        v = np.asarray(right, float)-self.o
        self.w = float(np.hypot(*v))
        self.r = v/self.w
        self.n = np.array([-self.r[1], self.r[0]])
        x = np.linspace(0, self.w, max(2, round(self.w/6)))
        q = np.vstack([self.o+self.r*x[:, None]+self.n*z for z in (.8, -deep*.5, -deep)])
        h = g.site.ground.height(q)
        if slope:
            self.k, self.b = np.polyfit(np.tile(x, 3), h, 1)
        else:
            self.k, self.b = 0., float(np.quantile(h, .7)) if base is None else base
        self.low = float(h.min()-(self.b+self.k*np.tile(x, 3)).max())-.5 if not slope else float((h-self.b-self.k*np.tile(x, 3)).min())-.5

    def at(self, x, z=0.):
        return self.o+self.r*x+self.n*z

    def p(self, x, z, h):
        return (*self.at(x, z), self.b+self.k*x+h)

    def quad(self, a, b, c, d, t, mat="painted"):
        self.g.m[mat].quad(*(self.p(*v) for v in (a, b, c, d)), t)

    def tri(self, a, b, c, t, mat="painted"):
        self.g.m[mat].add([self.p(*v) for v in (a, b, c)], (0, 1, 2), t)

    def face(self, x0, x1, z, h0, h1, t, mat="painted"):
        self.quad((x0, z, h0), (x1, z, h0), (x1, z, h1), (x0, z, h1), t, mat)

    def back(self, x0, x1, z, h0, h1, t, mat="painted"):
        self.quad((x1, z, h0), (x0, z, h0), (x0, z, h1), (x1, z, h1), t, mat)

    def side(self, x, z0, z1, h0, h1, way, t, mat="painted"):
        a, b = (z1, z0) if way > 0 else (z0, z1)
        self.quad((x, a, h0), (x, b, h0), (x, b, h1), (x, a, h1), t, mat)

    def top(self, x0, x1, z0, z1, h, t, mat="painted"):
        self.quad((x0, z1, h), (x1, z1, h), (x1, z0, h), (x0, z0, h), t, mat)

    def soffit(self, x0, x1, z0, z1, h, t, mat="painted"):
        self.quad((x0, z0, h), (x1, z0, h), (x1, z1, h), (x0, z1, h), t, mat)

    def box(self, x0, x1, z0, z1, h0, h1, t, mat="painted", roof=None, under=True):
        self.face(x0, x1, z1, h0, h1, t, mat)
        self.back(x0, x1, z0, h0, h1, t, mat)
        self.side(x0, z0, z1, h0, h1, -1, t, mat)
        self.side(x1, z0, z1, h0, h1, 1, t, mat)
        self.top(x0, x1, z0, z1, h1, roof or t, mat)
        if under:
            self.soffit(x0, x1, z0, z1, h0, t, mat)

    def slope(self, x0, x1, z0, h0, z1, h1, t, mat="painted", under=None):
        """Sheet from its low front edge (z0, h0) to its back edge (z1, h1)."""
        self.quad((x0, z0, h0), (x1, z0, h0), (x1, z1, h1), (x0, z1, h1), t, mat)
        if under:
            self.quad((x0, z1, h1-.03), (x1, z1, h1-.03), (x1, z0, h0-.03), (x0, z0, h0-.03), under, mat)

    def beam(self, a, b, wide, t, mat="metal", deep=None):
        self.g.m[mat].beam(self.p(*a), self.p(*b), wide, t, deep)

    def panel(self, shape, z, t, mat="stone", rear=False):
        """Flat sheet cut to any outline in (x, h)."""
        import mapbox_earcut as earcut
        for poly in polygons(shape):
            rings = [np.asarray(r.coords)[:-1, :2] for r in (poly.exterior, *poly.interiors)]
            q = np.vstack(rings)
            i = earcut.triangulate_float64(q, np.cumsum([len(r) for r in rings], dtype="u4")).reshape(-1, 3)
            a, b, c = q[i[:, 0]], q[i[:, 1]], q[i[:, 2]]
            turn = (b[:, 0]-a[:, 0])*(c[:, 1]-a[:, 1])-(b[:, 1]-a[:, 1])*(c[:, 0]-a[:, 0])
            i = i[np.abs(turn) > 1e-6]
            turn = turn[np.abs(turn) > 1e-6]
            wrong = (turn < 0) != rear
            i[wrong] = i[wrong][:, ::-1]
            self.g.m[mat].add([self.p(x, z, h) for x, h in q], i.ravel().tolist(), t)

    def reveal(self, shape, z0, z1, t, mat="stone", inward=True):
        """Thickness of a wall round an opening, or the edge of a slab."""
        for poly in polygons(shape):
            q = np.asarray(poly.exterior.coords)[:, :2]
            for (x0, h0), (x1, h1) in zip(q[:-1], q[1:]):
                a, b, c, d = (x0, z1, h0), (x1, z1, h1), (x1, z0, h1), (x0, z0, h0)
                self.quad(*((a, b, c, d) if inward else (d, c, b, a)), t, mat)

    def solid(self, shape, z0, z1, t, mat="stone"):
        self.panel(shape, z1, t, mat)
        self.panel(shape, z0, t, mat, True)
        self.reveal(shape, z0, z1, t, mat, False)

    def sign(self, text, x0, x1, z, h0, h1, ground, ink):
        m = self.b+self.k*(x0+x1)/2
        self.g.sign(text, tuple(self.at(x1, z)), tuple(self.at(x0, z)), m+h0, m+h1, ground, ink)

    def rail(self, x0, x1, z, h, t=STEEL, rise=1.05, bay=2.2, tube=.05):
        n = max(1, round(abs(x1-x0)/bay))
        for i in range(n+1):
            x = x0+(x1-x0)*i/n
            self.beam((x, z, h), (x, z, h+rise), tube, t)
        for k in (.5, 1):
            self.beam((x0, z, h+rise*k), (x1, z, h+rise*k), tube, t)

    def poly(self, x0, x1, z0, z1):
        return shp.orient_polygons(shp.Polygon([self.at(x, z) for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))]))


def seen(g, item, look=None, **k):
    """Front of a rectangular footprint on the side that it looks to."""
    poly = g.plan(item) if isinstance(item, dict) else item
    c, u, v, long, deep = g.axes(poly)
    if look is None:
        look = g.survey.facing(item) if isinstance(item, dict) else None
    if look is None:
        p = shp.Point(c)
        q = np.asarray(g.site.track.interpolate(g.site.track.project(p)).coords[0])[:2]
        look = q-c
    n = max((u, -u, v, -v), key=lambda a: float(a@look))
    w, d = (deep, long) if abs(n@u) > .7 else (long, deep)
    r = np.array([n[1], -n[0]])
    f = Front(g, c-r*w/2+n*d/2, c+r*w/2+n*d/2, deep=d, **k)
    f.d = d
    return f


def arch(x0, x1, h0, spring, rise=None, n=10):
    """Opening with a round or segmental head, in (x, h)."""
    rise = (x1-x0)/2 if rise is None else rise
    a = np.linspace(0, math.pi, n+1)
    m, w = (x0+x1)/2, (x1-x0)/2
    return shp.Polygon([(x0, h0), (x1, h0), *zip(m+w*np.cos(a), spring+rise*np.sin(a))])


def rect(x0, x1, h0, h1):
    return shp.Polygon([(x0, h0), (x1, h0), (x1, h1), (x0, h1)])


# -- pits --------------------------------------------------------------------
def awning(f, x0, x1, z0, z1, eave, rise, skirt=.35, top=GREEN, edge=YELLOW, posts=0.):
    """Hipped square tent with a coloured skirt, as on the pit terrace."""
    q = [(x0, z1), (x1, z1), (x1, z0), (x0, z0)]
    m = np.array([(x0+x1)/2, (z0+z1)/2])
    inner = [tuple(m+(np.array(p)-m)*.74) for p in q]
    tip = [tuple(m+(np.array(p)-m)*.05) for p in q]
    for i in range(4):
        a, b, c, d, e, h = q[i], q[(i+1) % 4], inner[(i+1) % 4], inner[i], tip[(i+1) % 4], tip[i]
        f.quad((*a, eave), (*b, eave), (*c, eave+rise*.26), (*d, eave+rise*.26), edge)
        f.quad((*d, eave+rise*.26), (*c, eave+rise*.26), (*e, eave+rise), (*h, eave+rise), top)
        f.quad((*a, eave-skirt), (*b, eave-skirt), (*b, eave), (*a, eave), edge)
        f.quad((*b, eave-skirt), (*a, eave-skirt), (*a, eave), (*b, eave), edge)
        if posts:
            f.beam((*a, eave-posts), (*a, eave), .07, STEEL)
    f.soffit(x0, x1, z0, z1, eave-.02, "#9fae7c")


def shutter(f, x0, x1, z, h, t="#d6d8d4"):
    f.face(x0, x1, z, .0, h, t)
    for k in range(1, 7):
        f.face(x0, x1, z+.03, h*k/7-.025, h*k/7+.025, "#a9adab")


def bay(f, x0, x1, z, h, deep, seed):
    """Open garage with side walls, bench, lockers and lamps."""
    f.top(x0-.35, x1+.35, z-deep, z, .03, "#a9aaa6", "stone")
    f.face(x0-.35, x1+.35, z-deep, .0, h+.5, "#d3d5d1")
    f.side(x0-.35, z-deep, z, 0, h+.5, 1, "#c4c7c4")
    f.side(x1+.35, z-deep, z, 0, h+.5, -1, "#c4c7c4")
    f.soffit(x0-.35, x1+.35, z-deep, z, h+.5, "#8d9190")
    f.box(x0+.1, x1-.1, z-deep+.05, z-deep+.75, .05, .95, ("#2d4d86", "#8e2f2c", "#3a3f42")[seed % 3], under=False)
    f.box(x0+.3+seed % 3, x0+1.5+seed % 3, z-deep+.05, z-deep+.6, 1.4, 2.2, "#4b5356", under=False)
    for k in (.3, .7):
        x = x0+(x1-x0)*k
        f.box(x-.6, x+.6, z-deep*.55-.1, z-deep*.55+.1, h+.33, h+.43, "#fdfbe9", "lamp")


def garages(g):
    item = g.find("Edificio de boxes")[0]
    f = seen(g, item, slope=True)
    n = int(g.survey.data["pit"]["garages"]["count"])
    w, d, wall, trim = f.w/n, f.d, tone(item, "wall", WHITE), tone(item, "trim", BLUE)
    deck, door = 3.62, 2.75
    for m in range(n):
        x = m*w
        gap = (w-8.4)/2
        doors = [(x+gap*.5, x+gap*.5+4.2), (x+gap*1.5+4.2, x+gap*1.5+8.4)]
        piers = [(x, doors[0][0]), (doors[0][1], doors[1][0]), (doors[1][1], x+w)]
        for a, b in piers:
            f.box(a, b, -.3, 0, f.low, 3.3, wall, "painted", under=False)
            for k in range(1, 12):
                f.face(a, b, .03, k*.27, k*.27+.05, "#c9ccc9")
        for i, (a, b) in enumerate(doors):
            f.box(a, b, -.3, -.02, door, 3.3, wall, under=True)
            f.box(a+.05, b-.05, -.02, .05, door+.04, door+.46, DARK)
            f.face(a, b, .0, f.low, 0., "#a5a49d", "stone")
            if (m*2+i) % 5 == 3 or m in (0, n-1) and i == (m > 0):
                f.top(a, b, -.3, 0, 0., "#a5a49d", "stone")
                shutter(f, a, b, -.26, door)
            else:
                bay(f, a, b, -.0, door, 6.4, m*2+i)
        # Upstand of the terrace, the blue band that carries the name.
        f.box(x, x+w, -.35, .28, 3.3, 3.62, "#d9dbd8")
        f.box(x, x+w, .18, .28, 3.62, 4.5, trim)
        if m % 2 == 0:
            f.sign("ADELAIDE", x+w*.24, x+w*.76, .32, 3.68, 4.44, BLUE, "#f4f3ec")
        else:
            f.box(x+w*.44, x+w*.56, .28, .31, 3.75, 4.38, YELLOW)
        f.back(x, x+w, -d, f.low, 4.3, "#d5d6d1")
        for k, h in enumerate((2.2, 2.2)):
            a = x+w*(.2+.5*k)
            f.box(a, a+1.1, -d-.06, -d, 0, h, ("#5a6468", "#7f3a32")[(m+k) % 2], under=False)
        f.box(x+w*.42, x+w*.6, -d-.5, -d, 2.5, 3.1, "#b3b8b7")
    f.top(0, f.w, -d, .18, deck, "#8f918d", "stone")
    for way, x in ((-1, 0.), (1, f.w)):
        f.side(x, -d, -.3, f.low, 4.3, way, wall)
    f.rail(0, f.w, .23, 4.5, "#f1f1ec", .55, 2.7)
    f.rail(0, f.w, -d+.1, deck, "#d5d8d6", 1.05, 3.)
    # Square tents along the back of the terrace, drinks tables below them.
    count = round((f.w-1)/5.1)
    s = (f.w-1)/count
    for i in range(count):
        a = .5+i*s
        awning(f, a+.06, a+s-.06, -8.6, -3.5, deck+2.45, 1.55, posts=2.45)
        for z in (-4.9, -7.2):
            f.box(a+s*.3, a+s*.7, z-.35, z+.35, deck+.95, deck+1.02, "#f2f1ea", under=False)
            f.box(a+s*.46, a+s*.54, z-.06, z+.06, deck, deck+.95, STEEL, under=False)
        f.face(a, a+s, -8.75, deck, deck+1.15, ("#2f7a4f", "#ece9df")[i % 2])
        f.back(a, a+s, -8.8, deck, deck+1.15, "#dfddd2")
    # Outside stairs of the paddock side.
    for x in (f.w*.12, f.w*.5, f.w*.88):
        stair(f, x, -d-.75, 5.6, 0, deck, 1.2)
    return f


def stair(f, x, z, run, low, high, wide, way=1, t="#8f9698"):
    a, b = (x, z, low), (x+way*run, z, high)
    f.beam(a, b, wide, t, deep=.18)
    for o in (-wide/2, wide/2):
        f.beam((a[0], z+o, low+1), (b[0], z+o, high+1), .05, STEEL)
        for k in range(5):
            u = k/4
            q = (a[0]+(b[0]-a[0])*u, z+o, low+(high-low)*u)
            f.beam(q, (q[0], q[1], q[2]+1), .05, STEEL)


def control(g):
    """Race control: blind base, leaning glazed bridge and a small upper cab."""
    item = g.find("Torre de dirección")[0]
    f = seen(g, item)
    w, d, wall, glass = f.w, f.d, tone(item, "wall", WHITE), tone(item, "glass", "#3a454e")
    f.box(0, w, -d, 0, f.low, 4.5, wall, under=False)
    for k in range(1, 15):
        f.face(0, w, .03, k*.3, k*.3+.05, "#cfd2d2")
    shutter(f, 1., 5., .06, 2.75)
    f.box(w-3.2, w-2.1, .0, .07, 0, 2.2, "#4d585d")
    f.box(-.1, w+.1, -.2, .3, 3.62, 4.5, BLUE)
    f.sign("RACE CONTROL", w*.18, w*.82, .34, 3.7, 4.42, BLUE, "#f4f3ec")
    # Main floor hangs over the lane, its glass leans out.
    z = 1.35
    f.box(-.4, w+.4, -d-.2, z, 4.5, 5.55, "#e3e6e7")
    lean(f, -.4, w+.4, z, 5.55, 7.35, .5, glass, 8)
    for way, x in ((-1, -.4), (1, w+.4)):
        f.side(x, -d-.2, z, 5.55, 7.35, way, glass, "glass")
        for u in np.linspace(-d-.2, z, 5):
            f.beam((x+way*.02, u, 5.55), (x+way*.02, u, 7.35), .12, "#e3e6e7", "painted")
    f.back(-.4, w+.4, -d-.2, 5.55, 7.35, wall)
    f.box(-.55, w+.55, -d-.35, z+.6, 7.35, 7.95, "#e3e6e7", roof="#c9ccce")
    for x in np.linspace(.6, w-.6, 5):
        f.beam((x, .0, 3.3), (x, z-.1, 4.5), .16, STEEL)
    f.rail(-.4, w+.4, z+.45, 7.95, "#eceeec", 1., 1.6)
    # Cab
    a, b, r = 2.6, w-1.6, -1.1
    f.box(a, b, -d+1.2, r, 7.95, 8.95, wall, under=False)
    lean(f, a, b, r, 8.95, 10.9, .45, glass, 6)
    for way, x in ((-1, a), (1, b)):
        f.side(x, -d+1.2, r, 8.95, 10.9, way, glass, "glass")
        for u in np.linspace(-d+1.2, r, 4):
            f.beam((x+way*.02, u, 8.95), (x+way*.02, u, 10.9), .1, WHITE, "painted")
    f.back(a, b, -d+1.2, 8.95, 10.9, glass, "glass")
    f.box(a-.8, b+.8, -d+.4, r+1.25, 10.9, 11.2, "#dfe2e3")
    f.box(a+1, a+3, -d+2, -d+4, 11.2, 12.1, "#b9bebf")
    for x, h in ((a+.4, 4.2), (b-.6, 5.6), (b-2., 3.)):
        f.beam((x, -d+1.6, 11.2), (x, -d+1.6, 11.2+h), .06, STEEL)
    # Offices behind, with a guest terrace on the roof.
    q = f.poly(-9.5, w+.6, -d-9.4, -d-.45)
    y = f.b
    g.facade(q, y+f.low, y+6.3, 2, 2.6, "#e4e5e1", "#465157", "#a7aaa6", mat="painted")
    for x0, x1 in ((-9.4, w+.5),):
        f.rail(x0, x1, -d-.6, 6.3, "#eceeec")
        f.rail(x0, x1, -d-9.3, 6.3, "#eceeec")
    s = (w+10)/5
    for i in range(5):
        awning(f, -9.3+i*s, -9.3+i*s+s-.15, -d-8.4, -d-3.4, 8.7, 1.5, posts=2.4)
    p = f.at(-3.4, -d+2)
    if g.free(p, 1.):
        g.lattice(p, f.r, .75, y+f.low, y+25, "#c9cdce", 2.4, .07)


def lean(f, x0, x1, z, h0, h1, out, glass, bays, frame="#e3e6e7"):
    """Glazed front that leans towards the viewer."""
    f.quad((x0, z, h0), (x1, z, h0), (x1, z+out, h1), (x0, z+out, h1), glass, "glass")
    for x, way in ((x0, -1), (x1, 1)):
        p = [(x, z, h0), (x, z, h1), (x, z+out, h1)]
        f.tri(*(p if way > 0 else p[::-1])[:3][::-1], frame)
    for i in range(bays+1):
        x = x0+(x1-x0)*i/bays
        f.beam((x, z+.02, h0), (x, z+out+.02, h1), .1, frame, "painted")
    f.soffit(x0, x1, z, z+out, h1, frame)


def support(g):
    """Second row, single storey with a white roof, for the support races."""
    item = g.find("Segundo edificio")[0]
    q = g.survey.points(item)
    for a, b in ((q[2], q[1]), (q[1], q[0])):
        f = Front(g, a, b, slope=True, deep=9.)
        d, n = 9.2, round(f.w/5.3)
        s = f.w/n
        for i in range(n):
            x = i*s
            f.box(x, x+.95, -.25, 0, f.low, 3., "#f0efe9", under=False)
            f.box(x+.95, x+s, -.25, 0, 2.75, 3.95, "#f0efe9")
            f.face(x+.95, x+s, 0, f.low, 0, "#a5a49d", "stone")
            if i % 4 == 1:
                bay(f, x+.95, x+s, 0, 2.75, 5.6, i)
            else:
                f.top(x+.95, x+s, -.25, 0, 0, "#a5a49d", "stone")
                shutter(f, x+.95, x+s, -.22, 2.75)
            f.slope(x+.1, x+s-.1, 1.75, 2.75, .02, 3.35, "#f4f3ee", under="#c9cac5")
            f.box(x+.1, x+s-.1, 1.7, 1.75, 2.5, 2.75, (BLUE, YELLOW, "#c33a31")[i % 3])
            for u in (x+.15, x+s-.15):
                f.beam((u, .02, 2.2), (u, 1.7, 2.72), .05, STEEL)
        f.slope(-.1, f.w+.1, .35, 4., -d-.3, 3.35, "#f7f6f0", under="#d5d5cf")
        f.face(-.1, f.w+.1, .35, 3.75, 4., "#e3e4df")
        f.back(0, f.w, -d, f.low, 3.35, "#e8e7e0")
        for x, way in ((0, -1), (f.w, 1)):
            f.quad(*[(x, z, h) for z, h in (((0, f.low), (-d, f.low), (-d, 3.35), (0, 3.95)) if way > 0 else ((-d, f.low), (0, f.low), (0, 3.95), (-d, 3.35)))], "#e8e7e0")


# -- main straight -------------------------------------------------------------
def rear_line(g, stands):
    """Back edge of the main stand as built: points and height of the last row."""
    poly = g.plan(g.find("Tribuna principal")[0]).buffer(1.5)
    rows = [((s["b"]["x"], s["b"]["z"]), s["b"]["y"]) for st in stands for s in st["slices"]
            if poly.contains(shp.Point(s["b"]["x"], s["b"]["z"])) and poly.contains(shp.Point(s["f"]["x"], s["f"]["z"]))]
    return np.array([p for p, _ in rows]), np.array([h for _, h in rows])


def boxes(g, stands):
    """Open corporate boxes, one long roofed row above the last seats."""
    a, b = np.array([62.8, 128.2]), np.array([-110.5, -100.9])
    f = Front(g, a, b, slope=True, deep=5.)
    pts, tops = rear_line(g, stands)
    along = (pts-f.o)@f.r
    k, c = np.polyfit(along, tops, 1)
    f.k, f.b = k, c                                 # h is measured from the last row
    lo, hi = max(1., along.min()+.4), min(f.w-1, along.max()-.4)
    n = round((hi-lo)/5)
    s, d = (hi-lo)/n, 3.4
    under = lambda x, z: float(g.site.ground.height(np.array([f.at(x, z)]))[0]-c-k*x)-.4
    for i in range(n):
        x = lo+i*s
        f.box(x, x+s, -d, .12, -.05, .2, "#c9c3ae")
        f.face(x, x+s, -d+.1, .2, 3., "#c08a35")
        f.back(x, x+s, -d, .2, 3.05, "#cfc9b4")
        f.box(x+.55, x+s-.55, .0, .1, .2, .95, "#f0eee6", under=False)
        f.beam((x, .05, .2), (x, .05, 3.), .16, "#7b6a45", "painted")
        f.side(x+.04, -d+.1, -.6, .2, 3., 1, "#b17c2d")
        f.side(x-.04, -d+.1, -.6, .2, 3., -1, "#b17c2d")
        f.box(x+.9, x+s-.9, -1.9, -1.2, .2, .95, "#8e7c5a", under=False)
        # Tubular scaffold, open to the park.
        for z in (-d+.1,):
            h = under(x, z)
            f.beam((x, z, h), (x, z, -.05), .11, "#b0654a")
            f.beam((x, z, h+.6 if i % 2 else -.1), (x+s, z, -.1 if i % 2 else under(x+s, z)+.6), .07, "#b0654a")
            for m in (.33, .66):
                f.beam((x, z, h*m), (x+s, z, h*m), .07, "#b0654a")
        f.beam((x, -d+.1, -2.6), (x, 0, -.1), .08, "#b0654a")
    f.box(lo-.3, hi+.3, -d-.25, .75, 3.02, 3.22, "#ddd8c8", roof="#cfcabb")
    f.box(lo-.3, hi+.3, .7, .8, 2.86, 3.3, "#efece1")
    for x, way in ((lo, -1), (hi, 1)):
        f.side(x, -d, 0, .2, 3.02, way, "#d8d2be")
    # Camera platforms, seen as railed sections on the roof.
    for u in (.12, .34, .8, .93):
        x = lo+(hi-lo)*u
        f.box(x-3.4, x+3.4, -2.9, -.3, 3.6, 3.72, "#8b9092", "metal")
        for z in (-2.8, -.4):
            f.rail(x-3.3, x+3.3, z, 3.72, STEEL)
        for e in (-3.2, 0, 3.2):
            for z in (-2.7, -.5):
                f.beam((x+e, z, 3.2), (x+e, z, 3.6), .08, STEEL)
    for i, x in enumerate(np.linspace(lo+4, hi-4, 14)):
        flag(f, x, -d-.05, 3.1, 4.4, (BLUE, YELLOW, "#f2f1ea", GREEN)[i % 4])
    press(g, f)
    return f


def flag(f, x, z, h, high, t):
    f.beam((x, z, h), (x, z, h+high), .06, "#d9dcdc")
    q = [(x+.05, z, h+high-1.25), (x+1.1, z+.16, h+high-1.4), (x+2., z-.05, h+high-1.2)]
    for a, b in zip(q[:-1], q[1:]):
        up = [(p[0], p[1], p[2]+1.1) for p in (b, a)]
        f.quad(a, b, *up, t)
        f.quad(b, a, up[1], up[0], t)


def press(g, s):
    """White commentary cabins on their own scaffold behind the boxes."""
    c = np.asarray(g.plan(g.find("Cabinas de televisión")[0]).centroid.coords)[0]
    m = float((c-s.o)@s.r)
    f, a, b = s, m-12, m+12
    lo, hi = 3.75, 6.9
    f.box(a, b, -5., -.35, lo, lo+1.05, WHITE)
    lean(f, a, b-5, -.35, lo+1.05, hi-.45, .55, "#38424b", 9)
    f.box(b-5, b, -5., -.35, lo+1.05, hi+.9, WHITE)
    f.box(a-.2, b-5, -5.2, .35, hi-.45, hi-.1, "#dfe1e3")
    f.back(a, b-5, -5., lo+1.05, hi-.45, WHITE)
    f.side(a, -5., -.35, lo+1.05, hi-.45, -1, WHITE)
    f.rail(a, b-5, .2, hi-.1, STEEL, 1., 2.)
    ground = lambda x, z: float(g.site.ground.height(np.array([f.at(x, z)]))[0])-f.b-f.k*x-.4
    for x in np.linspace(a+.3, b-.3, 7):
        f.beam((x, -4.9, ground(x, -4.9)), (x, -4.9, lo), .14, "#b0654a")
        f.beam((x, -.6, 3.22), (x, -.6, lo), .14, STEEL)
        f.beam((x, -4.9, 0), (x, -3.5, 2.8), .08, "#b0654a")


def bridge(g, item, text, solid=False, plain=False):
    """Scaffold footbridge inside a straight box of blue canvas."""
    poly = g.plan(item)
    c, u, v, long, deep = g.axes(poly)
    if long > 50 or deep > 9:
        return
    y = g.base(poly)
    low, high = float(item["base"]), float(item["height"])
    f = Front(g, c-u*long/2+v*0, c+u*long/2, base=y)
    d, cloth = max(1.5, deep/2), tone(item, "wall", BLUE)
    if abs(f.n@v) < .9:
        raise ValueError("bridge frame")
    f.box(0, long, -d, d, low, low+.22, "#8f9593", "metal")
    for x in np.arange(1, long, 2.4):
        f.beam((x, -d, low-.08), (x, d, low-.08), .12, STEEL)
    for z, way in ((d, 1), (-d, -1)):
        if plain:
            g.truss(f.at(0, z), f.at(long, z), y+low+.2, y+min(high, low+2.4), STEEL, .09, 2.4)
            continue
        a, b = (2.4, long-2.4) if solid else (0., long)
        hang = low-.25
        (f.face if way > 0 else f.back)(a, b, z+way*.08, hang, high, cloth)
        (f.back if way > 0 else f.face)(a, b, z-way*.02, hang, high, "#1f2f74")
        f.beam((a, z, high), (b, z, high), .12, STEEL)
        for x in (a, b):
            f.beam((x, z, hang), (x, z, high), .12, STEEL)
        # Name on both faces, read from the approaching and the leaving side.
        e = Front(g, f.at(0, z), f.at(long, z), base=y) if way > 0 else Front(g, f.at(long, z), f.at(0, z), base=y)
        tall = min(high-hang-.5, 3.2)
        m = (hang+high)/2
        parts = 1 if solid else 2
        for k in range(parts):
            x = long*(k+.5)/parts
            wide = min(tall*5.4, (b-a)/parts-.8)
            e.sign(text, x-wide/2, x+wide/2, .13, m-tall/2, m+tall/2, cloth, "#f4f3ec")
    if not plain:
        for x in np.arange(2.4, long-2, 4.8):
            f.beam((x, -d, high), (x, d, high), .08, STEEL)
    for x, out in ((1.25, -1), (long-1.25, 1)):
        for step in (0, 1.2, 2.4):
            p = f.at(x+out*step)
            if g.free(p, 1.5):
                break
        else:
            continue
        x += out*step
        ground = g.ground(f.at(x))-y-.3
        g.lattice(f.at(x), f.r, min(2.4, 2*d), y+ground, y+low, STEEL, 2.1, .08)
        run = (low-ground)*1.25
        q = f.at(x+out*(1.2+run))
        if not g.free(q, 1.) or blocked(g, f.at(x+out*1.2), q):
            # No room to run outwards: fold the flights beside the tower.
            for k, zz in enumerate((d+.8, -d-.8)):
                if g.free(f.at(x, zz), 1.) and g.free(f.at(x+out*run*.5, zz), 1.):
                    stair(f, x+out*run*.5, zz, run*.5, ground+.3, low, 1.2, -out)
                    break
            continue
        stair(f, x+out*(1.2+run), 0, run, g.ground(q)-y, low, 1.8, -out)
        if not plain:
            # Sloped canvas over the flight.
            foot = g.ground(q)-y
            tip = [(x+out*(1.2+run), foot), (x+out*(1.2+run), foot+1.9), (x+out*1.2, min(high, low+2.6)), (x+out*1.2, low-1.2)]
            for z in (1.05, -1.05):
                f.panel(shp.Polygon(tip), z, cloth, "painted")
                f.panel(shp.Polygon(tip), z-.02, cloth, "painted", True)


def blocked(g, a, b):
    line = shp.LineString([a, b]).buffer(1.2)
    return any(line.intersects(g.plan(v)) for v in g.items if v["kind"] in ("grandstand", "building", "hospitality", "landmark", "pit_building"))


SEGMENTS = {c: s for c, s in zip("0123456789", ("abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg", "abcdfg"))}


def digits(f, text, x0, x1, z, h0, h1, t="#f0c23a"):
    """Seven segment figures as raised strips."""
    n = len(text)
    s = (x1-x0)/n
    for i, ch in enumerate(text):
        a, b, m, k = x0+s*(i+.16), x0+s*(i+.84), (h0+h1)/2, .1*(h1-h0)
        if ch == ":":
            for h in (h0+(h1-h0)*.3, h0+(h1-h0)*.7):
                f.face((a+b)/2-k/2, (a+b)/2+k/2, z, h-k/2, h+k/2, t, "lamp")
            continue
        bars = dict(a=(a, b, h1-k, h1), g=(a, b, m-k/2, m+k/2), d=(a, b, h0, h0+k), f=(a, a+k, m, h1), b=(b-k, b, m, h1), e=(a, a+k, h0, m), c=(b-k, b, h0, m))
        for c in SEGMENTS.get(ch, ""):
            p = bars[c]
            f.face(p[0], p[1], z, p[2], p[3], t, "lamp")


def board(g, item, lines):
    """Vertical timing board on a steel mast, well above the trees."""
    c = np.asarray(g.plan(item).centroid.coords)[0]
    look = g.survey.facing(item)
    r = np.array([look[1], -look[0]])
    f = Front(g, c-r*1.5, c+r*1.5, base=g.ground(c))
    high = float(item["height"])
    low = high-9
    g.lattice(c-look*.9, r, .9, f.b-.4, f.b+high-1, "#6f777a", 1.9, .09)
    f.box(0, 3, -.45, .35, low, high, "#17191a")
    f.box(-.08, 3.08, -.5, .3, high, high+.14, "#3a3f42")
    s = 9/len(lines)
    for i, t in enumerate(lines):
        h = high-s*(i+1)
        digits(f, t.rjust(4), .25, 2.75, .39, h+s*.16, h+s*.86)
        f.box(.1, 2.9, .35, .38, h-.02, h+.02, "#34383a", under=False)


def signal(g):
    """Bent grey pole beside the pit wall with the hanging start lights."""
    c = np.asarray(g.survey.points(g.find("Semáforo")[0])).mean(0)
    t = g.site.track
    q = np.asarray(t.interpolate(t.project(shp.Point(c))).coords[0])[:2]
    v = (q-c)/np.hypot(*(q-c))
    while not g.free(c, .25):
        c = c-v*.3
    y = g.ground(c)
    path = [(0, 0), (0, 5.6), (.25, 6.4), (.9, 6.95), (1.8, 7.1), (3.2, 7.1)]
    for a, b in zip(path[:-1], path[1:]):
        g.beam((*(c+v*a[0]), y+a[1]), (*(c+v*b[0]), y+b[1]), .17, "#8b9195")
    tan = np.array([v[1], -v[0]])
    for way in (1, -1):
        n = tan*way
        r = np.array([n[1], -n[0]])
        f = Front(g, c+v*2.9-r*.45+n*.14, c+v*2.9+r*.45+n*.14, base=y)
        if way > 0:
            f.box(0, .9, -.28, 0, 5.1, 6.75, "#141414")
        for h, t in ((6.35, "#c3271f"), (5.85, "#c3271f"), (5.35, "#1e8f4a")):
            for x in (.25, .65):
                f.face(x-.13, x+.13, .03, h-.13, h+.13, t, "lamp")
    g.beam((*(c+v*2.9), y+6.7), (*(c+v*2.9), y+7.1), .08, "#8b9195")


# -- hairpin -------------------------------------------------------------------
def guests(g):
    """Scaffold tower with three open terraces, giant screen and blue panel."""
    item = g.find("Torre de invitados")[0]
    f = seen(g, item)
    w, d, green = f.w, f.d, tone(item, "wall", "#1f6b52")
    for x in np.linspace(0, w, 6):
        for z in (0, -d):
            f.beam((x, z, f.low), (x, z, 12.6), .1, STEEL)
    f.face(.1, w-.1, -.06, f.low, 3.1, "#f0f0ea")
    f.back(.1, w-.1, -d+.06, f.low, 3.1, "#f0f0ea")
    for way, x in ((-1, .06), (1, w-.06)):
        f.side(x, -d, 0, f.low, 3.1, way, "#e4e6e0")
    for i in range(5):
        a = w*i/5
        if i % 2:
            f.box(a+.15, a+w/5-.15, -.06, -.0, .1, 2.9, "#7fb3ab")
        f.beam((a, .01, .2 if i % 2 else 3.), (a+w/5, .01, 3. if i % 2 else .2), .06, STEEL)
    for k in range(4):
        h = 3.1+3.05*k
        f.box(-.1, w+.1, -d-.1, .12, h, h+.16, "#8b9092", "metal", roof="#a09a8b")
        if k < 3:
            for z in (.08, -d-.06):
                f.box(0, w, z-.03, z+.03, h+.2, h+1.15, green)
            for x in (0, w):
                f.box(x-.03, x+.03, -d, 0, h+.2, h+1.15, green)
            f.face(.1, w-.1, -d+.9, h+.16, h+3.05, "#3c4347")
            f.box(1, w-1, -d+1.6, -d+2.2, h+.16, h+1.1, "#e8e6dc", under=False)
            f.box(-.05, w+.05, .1, .2, h+2.72, h+3.05, green)
        else:
            f.rail(0, w, .05, h+.16, STEEL)
    base = 3.1+3.05*3+.16
    s = g.find("Pantalla de la torre")[0]
    wide, tall = 8., float(s["height"])
    a = (w-wide)/2
    f.box(a, a+wide, -4., -3.1, base+.7, base+.7+tall, "#121416")
    f.box(a+.35, a+wide-.35, -3.1, -3.06, base+1., base+.4+tall, "#2b3338", "glass")
    f.box(a-.15, a+wide+.15, -3.2, -2.75, base+.55+tall+.15, base+.7+tall+.2, "#33393c")
    for x in np.linspace(a+.3, a+wide-.3, 5):
        f.beam((x, -4.1, base), (x, -4.1, base+tall+.6), .13, STEEL)
        f.beam((x, -6.4, base), (x, -4.1, base+tall*.7), .09, STEEL)
    # Blue panel on the right hand, standing on its own frame.
    p = [f.at(w+x, -1.4) for x in (.6, 5, 9.4)]
    if all(g.free(q, .8) for q in p):
        low = min(g.ground(q) for q in p)-f.b
        f.box(w+.5, w+9.5, -1.55, -1.4, low+1.2, low+8.4, BLUE)
        f.sign("ADELAIDE", w+1., w+9., -1.36, low+4., low+5.8, BLUE, "#f4f3ec")
        f.box(w+.5, w+9.5, -1.4, -1.36, low+1.6, low+2., YELLOW)
        for x in (w+.7, w+3.6, w+6.4, w+9.3):
            f.beam((x, -1.65, low-.4), (x, -1.65, low+8.3), .12, STEEL)
            f.beam((x, -4.2, low-.4), (x, -1.65, low+5), .09, STEEL)


# -- tents ---------------------------------------------------------------------
def tent(g, poly, eave=3., rise=2.2, look=None, wide_open=False, decks=1, plinth=.0):
    """Framed marquee. Long ones have a ridge, square ones a swept peak."""
    f = seen(g, poly, look) if not isinstance(poly, dict) else seen(g, poly)
    w, d = f.w, f.d
    lift = 0.
    if decks == 2:
        lift = 3.5
        f.box(0, w, -d, 0, lift-.2, lift, "#a9a69a", "stone")
        for x in np.linspace(0, w, max(2, round(w/4)+1)):
            for z in (0, -d):
                f.beam((x, z, f.low), (x, z, lift), .1, STEEL)
            f.beam((x, 0, 0.), (min(w, x+3), 0, lift-.2), .06, STEEL)
        f.face(.3, w-.3, -2.6, f.low, lift-.2, "#dfe0da")
        f.back(0, w, -d+.05, f.low, lift-.2, "#e9e8e1")
        f.rail(0, w, .05, lift, "#f1f1ec")
    n = max(1, round(w/5))
    s = w/n
    square = max(w, d) < 14.5 and min(w, d) > 7
    top = lift+eave
    low = lift if decks == 2 else f.low
    if not wide_open:
        f.face(0, w, 0, low, lift+.5, CANVAS)
        for i in range(n):
            a = i*s
            f.box(a, a+.14, -.1, .04, low, top, "#d6d8d5", under=False)
            f.face(a+.14, a+s, -.02, lift+.5, lift+2.35, "#8fa0a6", "glass")
            f.face(a+.14, a+s, 0, lift+2.35, top, CANVAS)
            f.beam((a+s*.5, .01, lift+.5), (a+s*.5, .01, lift+2.35), .08, CANVAS, "painted")
    else:
        f.top(0, w, -d, .6, .14, "#a08c6c", "stone")
        f.face(0, w, .6, f.low, .14, "#7f6e54", "stone")
        f.face(.1, w-.1, -d+.1, .14, top, "#e4e3db")
        f.side(.05, -d, 0, .14, top, 1, "#dcdbd3")
        f.side(w-.05, -d, 0, .14, top, -1, "#dcdbd3")
        f.box(0, w, -.06, .06, top-.35, top, CANVAS)
        for i in range(n+1):
            f.beam((i*s, 0, .14), (i*s, 0, top), .12, "#d6d8d5")
        for i in range(n):
            f.box(i*s+s*.25, i*s+s*.75, -d*.55, -d*.4, .9, .97, "#f7f5ee", under=False)
            f.box(i*s+s*.48, i*s+s*.52, -d*.5, -d*.46, .14, .9, "#8b9092", under=False)
    f.back(0, w, -d, low, top, CANVAS)
    for x, way in ((0, -1), (w, 1)):
        f.side(x, -d, 0, low, top, way, CANVAS)
    if square:
        m = np.array([w/2, -d/2])
        ring = np.array([(0, 0), (w, 0), (w, -d), (0, -d)], float)
        last, h = m+(ring-m)*1.03, top
        for k, up in ((.62, .24), (.3, .55), (.02, 1.)):
            now, hh = m+(ring-m)*k, top+rise*1.35*up
            for i in range(4):
                j = (i+1) % 4
                f.quad((*last[i], h), (*last[j], h), (*now[j], hh), (*now[i], hh), CANVAS)
            last, h = now, hh
        f.soffit(-.2, w+.2, -d-.2, .2, top-.03, "#d9d8d0")
    elif w >= d:
        rise = min(rise*1.2, d*.24)
        f.slope(-.2, w+.2, .25, top, -d/2, top+rise, CANVAS, under="#d9d8d0")
        f.quad((w+.2, -d-.25, top), (-.2, -d-.25, top), (-.2, -d/2, top+rise), (w+.2, -d/2, top+rise), "#e9e8e1")
        for x, way in ((0, -1), (w, 1)):
            q = [(x, 0, top), (x, -d, top), (x, -d/2, top+rise)]
            f.tri(*(q if way > 0 else q[::-1]), "#e4e3db")
        for i in range(1, n):
            f.beam((i*s, .25, top+.03), (i*s, -d/2, top+rise+.03), .07, "#cfd1cd", "painted")
    else:
        rise = min(rise*1.2, w*.24)
        for a, b in ((-.25, w/2), (w+.25, w/2)):
            q = [(a, .2, top), (b, .2, top+rise), (b, -d-.2, top+rise), (a, -d-.2, top)]
            f.quad(*(q[::-1] if a < b else q), CANVAS)
        f.tri((0, 0, top), (w, 0, top), (w/2, 0, top+rise), "#e4e3db")
        f.tri((w, -d, top), (0, -d, top), (w/2, -d, top+rise), "#e4e3db")
        f.soffit(0, w, -d, 0, top-.02, "#d9d8d0")
    return f


def tents(g):
    skip = ("Segundo edificio",)
    for item in g.items:
        if item["kind"] != "hospitality" or any(k in item["name"] for k in skip):
            continue
        poly = g.plan(item)
        high = float(item.get("height") or 5)
        name = item["name"]
        if "Carpa interior de la chicane" in name:
            c, u, v, long, deep = g.axes(poly)
            for o in (-1, 1):
                q = shp.Polygon([c+v*o*4.1+u*a*13+v*b*3.8 for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
                tent(g, q, 3., 1.9)
        elif "Suites blancas" in name:
            tent(g, item, 2.6, 1.7, decks=2)
        elif "Carpa grande de invitados" in name:
            c, u, v, long, deep = g.axes(poly)
            n = 4
            for k in range(n):
                o = deep*((k+.5)/n-.5)
                q = shp.Polygon([c+v*o+u*a*long/2+v*b*(deep/n/2-.12) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
                tent(g, q, 3.6, 2.4)
        else:
            box = poly.minimum_rotated_rectangle
            if poly.area < .8*box.area:
                box = shp.make_valid(box.intersection(poly.buffer(1.2))).minimum_rotated_rectangle.buffer(-.6, join_style="mitre")
            if any(k in name for k in ("chicane", "Wakefield")):
                tent(g, box, 3.4, 2., look=g.survey.facing(item), wide_open="Carpas de la chicane" in name)
            else:
                tent(g, box, 2.9 if high < 5.2 else 3.3, 1.9, look=g.survey.facing(item))


# -- East End --------------------------------------------------------------------
TILE, BRICK = "#b05f3b", "#8e3b2c"


def gablet(f, x0, x1, z0, z1, eave, ridge, tile=TILE, boards=CREAM, truss=True):
    """Small gabled roof running into the main one."""
    m = (x0+x1)/2
    f.quad((x0, z0, eave), (m, z0, ridge), (m, z1, ridge), (x0, z1, eave), tile, "stone")
    f.quad((x0, z1, eave), (m, z1, ridge), (m, z0, ridge), (x0, z0, eave), "#7a4a35", "stone")
    f.quad((m, z0, ridge), (x1, z0, eave), (x1, z1, eave), (m, z1, ridge), tile, "stone")
    f.quad((m, z1, ridge), (x1, z1, eave), (x1, z0, eave), (m, z0, ridge), "#7a4a35", "stone")
    for a, b in (((x0, eave), (m, ridge)), ((m, ridge), (x1, eave))):
        f.beam((a[0], z0, a[1]), (b[0], z0, b[1]), .2, boards, "painted", .26)
    f.tri((x0, z0-.25, eave), (x1, z0-.25, eave), (m, z0-.25, ridge), boards)
    if truss:
        f.beam((x0, z0-.1, eave+.05), (x1, z0-.1, eave+.05), .16, boards, "painted")
        for k in np.linspace(.18, .82, 7):
            x = x0+(x1-x0)*k
            f.beam((x, z0-.18, eave), (x, z0-.18, eave+(ridge-eave)*(1-abs(2*k-1))), .1, "#8f7a58", "painted")


def sash(f, x0, x1, h0, h1, rise, trim, holes, z=0., glass="#3b3230"):
    """Segment headed window: opening, reveal, surround, glass and bars."""
    q = arch(x0, x1, h0, h1, rise, 6)
    holes.append(q)
    f.reveal(q, z-.28, z, trim)
    f.panel(q, z-.28, glass, "glass")
    ring = shp.Polygon(np.asarray(q.buffer(.2, join_style="mitre").exterior.coords)).difference(q)
    f.panel(ring, z+.04, trim, "painted")
    m = (h0+h1)/2
    f.beam((x0, z-.24, m), (x1, z-.24, m), .08, "#e8e0cc", "painted")
    f.box(x0-.25, x1+.25, z, z+.16, h0-.2, h0-.02, trim)


def exchange(g):
    """Market front of 1904: brick, cream cement, tiles and three portals."""
    item = g.find("Fruit and Produce")[0]
    f = seen(g, item)
    w, d, k = f.w, f.d, f.w/69.
    X = lambda v: v*k
    trim, eave, ridge = tone(item, "trim", CREAM), 7.2, 11.3
    # Bays from the south end (left) to the north: see the module notes.
    small, main, tall = [(4.5, 11.), (48.5, 55.)], (24.5, 34.5), (58.5, 66.)
    holes = []
    for a, b in small:
        q = arch(X(a+1.2), X(b-1.2), 0, 3.6, None, 12)
        holes.append(q)
        portal(f, q, trim, 5.5)
    q = arch(X(main[0]+1.9), X(main[1]-1.9), 0, 3.9, None, 14)
    holes.append(q)
    portal(f, q, trim, 7.)
    q = arch(X(tall[0]+1.1), X(tall[1]-1.1), 0, 4.2, None, 14)
    holes.append(q)
    portal(f, q, trim, 7.)
    for x in (1.3, 13.2, 15.7, 19.3, 21.8, 37.2, 39.7, 43.3, 45.8, 56.7, 67.4):
        wide = .62 if x not in (56.7, 67.4, 1.3) else .55
        sash(f, X(x)-wide, X(x)+wide, 4.75, 6.3, .3, trim, holes)
    for a, b in ((.4, 4.1), (12., 17.2), (18., 23.6), (35.4, 40.9), (41.9, 47.6), (55.4, 58.1), (66.3, 68.7)):
        q = rect(X(a), X(b), .7, 2.9)                   # shop fronts below the verandah
        holes.append(q)
        f.reveal(q, -.4, 0, "#5e2a22")
        f.panel(q, -.4, "#2f2b2a", "glass")
        for x in np.linspace(X(a), X(b), max(2, round((b-a)/1.6)+1)):
            f.beam((x, -.36, .7), (x, -.36, 2.9), .09, "#6d2b2a", "painted")
    whole = shp.union_all([rect(0, X(tall[0]-3), f.low, eave), rect(X(tall[0]-3), w, f.low, 8.2)])
    f.panel(whole.difference(shp.union_all(holes)), 0, BRICK)
    f.back(0, w, -d, f.low, eave, "#8a4a3a", "stone")
    for x, way in ((0, -1), (w, 1)):
        h = eave if way < 0 else 8.2
        f.side(x, -d, 0, f.low, h, way, BRICK, "stone")
    # Bands, impost, cornice and piers.
    for h0, h1, z in ((3.55, 3.85, .1), (4.35, 4.5, .08), (6.95, 7.2, .28)):
        for a, b in ((0, small[0][0]), (small[0][1], main[0]), (main[1], small[1][0]), (small[1][1], tall[0])):
            f.box(X(a), X(b), 0, z, h0, h1, trim)
    f.box(X(tall[0]-3), w, 0, .3, 7.95, 8.2, trim)
    f.box(X(tall[1]), w, 0, .1, 3.55, 3.85, trim)
    for x in (.3, 4.4, 11.1, 17.6, 23.9, 35.1, 41.4, 48.4, 55.1, 58.3, 66.1, 68.6):
        top = 9.1 if x in (17.6, 41.4) else 8.2 if x > 55 else eave
        f.box(X(x)-.3, X(x)+.3, 0, .2, 0, top, trim, under=False)
        if top > 9:
            f.box(X(x)-.45, X(x)+.45, -.5, .32, 9.1, 9.35, trim)
            f.box(X(x)-.3, X(x)+.3, -.4, .2, 9.35, 9.8, trim)
    for text, a, b in (("ADELAIDE", 11.6, 17.2), ("FRUIT AND", 18., 23.5), ("PRODUCE", 35.6, 41.), ("EXCHANGE", 41.9, 48.)):
        f.sign(text, X(a), X(b), .1, 3.88, 4.34, "#7c3527", trim)
    # Roofs: a low range, a taller north end.
    for a, b, e, r in ((-.3, X(tall[0]-3), eave, ridge), (X(tall[0]-3), w+.3, 8.2, 12.1)):
        f.slope(a, b, .5, e-.05, -d/2, r, TILE, "stone")
        f.quad((b, -d-.4, e-.05), (a, -d-.4, e-.05), (a, -d/2, r), (b, -d/2, r), "#a65a39", "stone")
        f.beam((a, -d/2, r+.05), (b, -d/2, r+.05), .25, "#a04f31", "stone")
        for x, way in ((a+.3, -1), (b-.3, 1)):
            q = [(x, 0, e), (x, -d, e), (x, -d/2, r)]
            f.tri(*(q if way > 0 else q[::-1]), "#cdbb95")
        f.quad((a, -.1, e-.1), (b, -.1, e-.1), (b, .5, e-.1), (a, .5, e-.1), "#6e4a38", "stone")
    for a, b in small:
        gablet(f, X(a)-.2, X(b)+.2, 1.9, -4.2, 6.7, 10.2)
        for x, s in ((X(a)+.35, 1), (X(b)-.35, -1)):
            f.beam((x, .1, 4.9), (x, 1.7, 6.6), .2, trim, "painted")
            f.beam((x, .1, 6.6), (x, 1.7, 6.6), .16, trim, "painted")
    for x in (8., 20., 44., 61.):
        r = 9.6 if x < 58 else 10.6
        if x == 8.:
            x = 2.3
        gablet(f, X(x)-1.2, X(x)+1.2, -.9, -3.6, r-1.5, r, boards="#e9e2d0", truss=False)
    # Centre: rusticated piers, entablature, pediment and urns.
    a, b, m = X(main[0]), X(main[1]), X(sum(main)/2)
    for x0, x1 in ((a, a+1.5), (b-1.5, b)):
        f.box(x0, x1, 0, .45, 0, 7.9, trim, under=False)
        for h in np.arange(.5, 7.6, .62):
            f.box(x0-.04, x1+.04, .0, .5, h, h+.42, "#cdb98f", under=False)
    f.box(a-.2, b+.2, -.5, .62, 7.9, 8.75, trim)
    f.box(a-.35, b+.35, -.5, .85, 8.75, 9., "#e3d4b2")
    f.solid(shp.Polygon([(a+.6, 9.), (b-.6, 9.), (m, 11.9)]), -.8, .5, trim)
    for p, q in (((a+.3, 8.95), (m, 12.05)), ((m, 12.05), (b-.3, 8.95))):
        f.beam((p[0], .1, p[1]), (q[0], .1, q[1]), 1.5, "#e3d4b2", "stone", .28)
    f.panel(shp.Polygon([(a+2.2, 9.35), (b-2.2, 9.35), (m, 11.1)]), .54, "#bfa97d")
    for x in np.linspace(m-1.9, m+1.9, 7):
        r = .28-.05*abs(x-m)
        f.box(x-r, x+r, .5, .66, 9.6, 9.6+max(.3, 1.-.4*abs(x-m)), "#eadfc4", under=False)
    for x in (a+.1, b-.1):
        f.box(x-.5, x+.5, -.6, .4, 9., 10.3, trim, under=False)
        p = f.at(x, -.1)
        g.post(p, .16, f.b+10.3, f.b+10.65, trim, "stone", 8, .42)
        g.post(p, .42, f.b+10.65, f.b+11.1, trim, "stone", 8, .3)
    # Verandah along the pavement.
    f.slope(0, w, 3.5, 3.25, .05, 3.95, "#7a3a33", "metal", under="#5d3a33")
    f.box(0, w, 3.4, 3.52, 3.02, 3.25, "#6d2b2a")
    n = round(w/4)
    for i in range(n+1):
        x = w*i/n
        f.beam((x, 3.4, f.low), (x, 3.4, 3.05), .16, "#7d8f99", "painted")
        for s in (-.55, .55):
            f.beam((x, 3.4, 2.5), (min(w, max(0, x+s)), 3.4, 3.), .07, "#7d8f99", "painted")
        if i < n:
            f.beam((x+w/n/2, 3.5, 3.27), (x+w/n/2, .1, 3.97), .05, "#93564b", "painted")
    # Chimneys behind the ridge.
    for x in (14., 45.):
        f.box(X(x)-.5, X(x)+.5, -d/2-1.2, -d/2-.4, 10., 12.6, trim)
        f.box(X(x)-.65, X(x)+.65, -d/2-1.35, -d/2-.25, 12.6, 12.9, "#e3d4b2")


def portal(f, q, trim, deep):
    """Vaulted passage with a moulded ring and a keystone."""
    f.reveal(q, -deep, 0, "#7a3a2e")
    f.panel(q, -deep, "#2a2220", "stone")
    x0, h0, x1, h1 = q.bounds
    ring = q.buffer(.42).difference(q)
    ring = ring.intersection(rect(x0-1, x1+1, .0, h1+1))
    f.panel(ring, .06, trim)
    f.reveal(q, 0, .06, trim)
    f.reveal(q.buffer(.42).intersection(rect(x0-1, x1+1, 0, h1+1)), 0, .06, trim, inward=False)
    m = (x0+x1)/2
    f.solid(shp.Polygon([(m-.22, h1-.1), (m+.22, h1-.1), (m+.32, h1+.75), (m-.32, h1+.75)]), .05, .25, "#e3d4b2")


def terraces(g):
    """White guest awnings on the pavement before the market."""
    item = g.find("Terrazas ante el Exchange")[0]
    e = seen(g, g.find("Fruit and Produce")[0])
    q = g.survey.points(item)
    x = (q-e.o)@e.r
    a, b = sorted((x.min(), x.max()))
    for lo, hi in ((a, a+(b-a)*.5-1), (a+(b-a)*.5+2, b)):
        n = round((hi-lo)/4.6)
        s = (hi-lo)/n
        for i in range(n):
            p = e.at(lo+(i+.5)*s, 5.6)
            if g.free(p, 2.2):
                awning(e, lo+i*s+.05, lo+(i+1)*s-.05, 3.75, 7.3, 2.75, 1.25, .3, CANVAS, "#fbfaf6", posts=3.1)
                e.box(lo+(i+.3)*s, lo+(i+.7)*s, 5.2, 5.9, .72, .78, "#f2f1ea", under=False)
                e.box(lo+(i+.48)*s, lo+(i+.52)*s, 5.5, 5.6, 0, .72, STEEL, under=False)


def ring_in(q, d):
    """Offset of a ccw ring towards its inside, vertex by vertex."""
    out = []
    n = len(q)
    for i in range(n):
        a, b, c = q[i-1], q[i], q[(i+1) % n]
        t0, t1 = (b-a)/np.hypot(*(b-a)), (c-b)/np.hypot(*(c-b))
        n0, n1 = np.array([-t0[1], t0[0]]), np.array([-t1[1], t1[0]])
        m = n0+n1
        out.append(b+m*d/max(.35, 1+n0@n1))
    return np.array(out)


def stag(g):
    """Corner hotel of 1903 with its two storey verandah, mansard and turret."""
    item = g.find("Stag Hotel")[0]
    wall, tile, trim = tone(item, "wall", "#cda873"), tone(item, "roof", "#b3602f"), tone(item, "trim", "#7c2f22")
    pale = "#e2cf9f"
    q = np.asarray(shp.orient_polygons(g.plan(item)).exterior.coords)[:-1, :2]
    base = float(np.quantile(g.site.ground.height(q), .6))
    n = len(q)
    street = []
    centre = np.asarray(g.plan(item).centroid.coords)[0]
    H1, H2, H3 = 4.3, 8.4, 10.1
    for i in range(n):
        a, b = q[i], q[(i+1) % n]                       # outside on the right of a to b
        f = Front(g, b, a, base=base)
        m, size = (a+b)/2, f.w
        # East Terrace, the splay and Rundle Street carry the verandah.
        public = m[0] > -901.5 or m[1] < -892 or size < 5 and m[1] < -890
        holes = []
        if public:
            k = max(1, round(size/3.2))
            s = size/k
            for j in range(k):
                x = (j+.5)*s
                gate = j % 3 == 1 or k == 1
                sash(f, x-.62, x+.62, .15 if gate else .9, 2.75, .35, pale, holes)
                sash(f, x-.55, x+.55, H1+.25, H1+2.75, .12, pale, holes)
            street.append((i, f))
        f.panel(rect(0, size, f.low, H2).difference(shp.union_all(holes)) if holes else rect(0, size, f.low, H2), 0, wall)
        f.face(0, size, .03, f.low, .55, "#8a5a45", "stone")
        # Parapet with two dark mouldings.
        f.box(0, size, -.35, .22, H2, H2+.3, trim)
        f.box(0, size, -.35, .06, H2+.3, H3-.25, pale, under=False)
        f.box(-.05, size+.05, -.4, .24, H3-.25, H3, trim)
    # Mansard over the whole plan, then a shallow hip.
    r0, r1 = ring_in(q, .45), ring_in(q, 3.1)
    m = g.m["stone"]
    for i in range(n):
        j = (i+1) % n
        m.quad((*r0[j], base+H3-.4), (*r0[i], base+H3-.4), (*r1[i], base+12.6), (*r1[j], base+12.6), tile)
    m.roof(shp.Polygon(r1), base+12.6, "#8f8a80")
    pitch = Front(g, q[0], q[1], base=base)
    # Verandah: one deck and one curved roof, mitred round the splay.
    out = ring_in(q, -3.)
    idx = [i for i, _ in street]
    for i, f in street:
        j = (i+1) % n
        a, b = out[i].copy(), out[j].copy()
        # Finish square against the neighbours at the two free ends.
        if (i-1) % n not in idx:
            a = q[i]+f.n*3.
        if j not in idx:
            b = q[j]+f.n*3.
        e = Front(g, b, a, base=base)
        A, B = q[i], q[j]
        P = lambda p, h: (*p, base+h)
        me = g.m["painted"]
        for h0, h1, t in ((H1-.42, H1-.1, "#6d5a48"),):
            me.quad(P(a, h1), P(A, h1), P(B, h1), P(b, h1), "#a5937a")
            me.quad(P(b, h0), P(B, h0), P(A, h0), P(a, h0), "#7d6a55")
        e.box(0, e.w, -.1, .06, H1-.62, H1-.02, trim)
        if e.w > 9:
            e.sign("STAG HOTEL", e.w*.3, e.w*.7, .1, H1-.56, H1-.08, trim, "#ead8a6")
        # Bull nosed iron roof in three folds.
        steps = ((0., 7.05), (.12, 7.5), (.45, 7.85), (1., 8.25))
        for (s0, h0), (s1, h1) in zip(steps[:-1], steps[1:]):
            mix = lambda s: (a+(A-a)*s, b+(B-b)*s)
            (a0, b0), (a1, b1) = mix(s0), mix(s1)
            g.m["metal"].quad(P(b0, h0), P(a0, h0), P(a1, h1), P(b1, h1), "#93463a")
            g.m["metal"].quad(P(a0, h0-.03), P(b0, h0-.03), P(b1, h1-.03), P(a1, h1-.03), "#c7b48a")
        k = max(1, round(e.w/2.9))
        for c in range(k+1):
            x = e.w*c/k
            e.beam((x, 0, -.5), (x, 0, H1-.6), .17, trim, "painted")
            e.beam((x, 0, H1-.1), (x, 0, 7.1), .13, trim, "painted")
            for s in (-.5, .5):
                if 0 <= x+s <= e.w:
                    e.beam((x, 0, H1-1.25), (x+s, 0, H1-.68), .08, pale, "painted")
                    e.beam((x, 0, 6.5), (x+s, 0, 7.), .07, pale, "painted")
        e.beam((0, 0, H1+.98), (e.w, 0, H1+.98), .1, trim, "painted")
        e.beam((0, 0, H1+.08), (e.w, 0, H1+.08), .07, trim, "painted")
        for x in np.arange(.15, e.w, .3):
            e.beam((x, 0, H1+.1), (x, 0, H1+.95), .045, "#b7c8bd", "painted", .03)
        for h in (.35, .72):
            e.beam((0, 0, H1+h), (e.w, 0, H1+h), .05, "#b7c8bd", "painted")
        # Dormers with a plain gable and finials.
        inner = f.w
        d = max(1, round(inner/3.4)) if inner > 5 else 0
        for c in range(d):
            x = inner*(c+.5)/d
            dormer(f, x, 1.5, H3-.1, 12.1, wall, pale, trim, tile)
    # Turret on the splay.
    i = min(range(n), key=lambda i: np.hypot(*(q[(i+1) % n]-q[i])) if q[i][1] < -890 else 99)
    a, b = q[i], q[(i+1) % n]
    f = Front(g, b, a, base=base)
    c = f.at(f.w/2, -2.6)
    angle = math.atan2(f.n[1], f.n[0])+math.pi/8
    tower = lambda r: np.array([c+r*np.array([math.cos(angle+k*math.pi/4), math.sin(angle+k*math.pi/4)]) for k in range(8)])
    for (r, h), (s, k), t in (((3.3, H3-.6), (2.75, 11.4), tile), ((2.75, 11.4), (1.75, 14.6), tile), ((1.75, 14.6), (2.05, 14.85), pale),
                              ((2.05, 14.85), (2.05, 15.2), pale), ((2.05, 15.2), (1.8, 15.35), pale)):
        lo, hi = tower(r), tower(s)
        for x in range(8):
            y = (x+1) % 8
            m.quad((*lo[y], base+h), (*lo[x], base+h), (*hi[x], base+k), (*hi[y], base+k), t)
    top = tower(1.8)
    m.roof(shp.Polygon(top), base+15.35, "#8f8a80")
    for x in range(8):
        u, v = top[x], top[(x+1) % 8]
        for h in (15.5, 16.4):
            g.beam((*u, base+h), (*v, base+h), .06, trim, "painted")
        for s in np.linspace(0, 1, 5)[:-1]:
            p = u+(v-u)*s
            g.beam((*p, base+15.35), (*p, base+16.4+(.35 if s == 0 else 0)), .05, trim, "painted")
    g.beam((*c, base+15.3), (*c, base+21.5), .1, trim, "painted")
    dormer(f, f.w/2, 2.5, H3-.1, 12.9, pale, pale, trim, tile, deep=3.)
    # Moulded chimneys on the party walls.
    for x, z in ((-918.6, -891.), (-918.2, -879.), (-901.6, -874.2), (-908., -883.)):
        p = np.array([x, z])
        g.box(p, (1, 0), 1.3, .8, base+9.5, base+14.2, pale, "stone")
        g.box(p, (1, 0), 1.7, 1.15, base+13.3, base+13.55, trim, "stone")
        g.box(p, (1, 0), 1.7, 1.15, base+14.2, base+14.5, pale, "stone")


def dormer(f, x, wide, h0, h1, wall, pale, trim, tile, deep=2.4):
    a, b = x-wide/2, x+wide/2
    z = -.38
    f.box(a, b, z-deep, z, h0, h1, wall, "stone", under=False)
    q = rect(a+.3, b-.3, h0+.55, h1-.35)
    f.panel(q, z+.04, "#3a2c26", "glass")
    for u in (a+.3, x, b-.3):
        f.beam((u, z+.06, h0+.55), (u, z+.06, h1-.35), .07, trim, "painted")
    f.box(a-.12, b+.12, z-.3, z+.12, h1-.12, h1+.08, pale)
    f.solid(shp.Polygon([(a, h1+.08), (b, h1+.08), (x+wide*.16, h1+.75), (x-wide*.16, h1+.75)]), z-.3, z+.05, pale)
    f.box(x-wide*.2, x+wide*.2, z-.32, z+.1, h1+.75, h1+.9, trim)
    m = (a+b)/2
    f.quad((a, z-.3, h1+.02), (m, z-.3, h1+.5), (m, z-deep, h1+.5), (a, z-deep, h1+.02), tile, "stone")
    f.quad((m, z-.3, h1+.5), (b, z-.3, h1+.02), (b, z-deep, h1+.02), (m, z-deep, h1+.5), tile, "stone")


# -- racecourse --------------------------------------------------------------------
IRON, SLATE, BLUESTONE = "#e6e2cf", "#7d8586", "#77736f"


def heritage(g):
    """Victoria Park grandstand of 1882: bluestone, cast iron and one gable."""
    item = g.find("Tribuna histórica")[0]
    q = g.survey.points(item)
    f = Front(g, q[0], q[1], deep=14.)
    w, d, deck, eave, ridge = f.w, 13.4, 2.35, 6.35, 8.2
    gx0, gx1 = 43.6, 55.2
    # Base with its quoined openings.
    f.box(0, w, -d, 0, f.low, deck, BLUESTONE, "stone", roof="#6e6257")
    for x in np.arange(2.2, w-1, 3.3):
        if gx0-1 < x < gx1+1:
            continue
        f.box(x-.75, x+.75, 0, .05, .75, 1.85, "#d8b06c", "stone")
        f.box(x-.42, x+.42, .05, .08, .95, 1.65, "#3a4145", "glass")
    f.box(0, w, 0, .09, deck-.22, deck, "#d8b06c", "stone")
    # Seating tiers up to the rear wall.
    tiers = 7
    for i in range(tiers):
        z1, h = -1.6-i*1.35, deck+.34*(i+1)
        f.face(.5, w-.5, z1, h-.34, h, "#5b5048")
        f.top(.5, w-.5, z1-1.35, z1, h, "#7d7063")
        f.box(.8, w-.8, z1-.75, z1-.4, h+.4, h+.46, "#8c4a35", under=False)
    f.face(0, w, -d+.35, deck, eave+.7, "#b7b98f")
    for x in np.arange(3, w-1, 3.3):
        f.box(x-.6, x+.6, -d+.35, -d+.42, 5.2, 5.9, "#dfe6e6", "glass", under=False)
    f.back(0, w, -d, f.low, eave+.2, "#b98a50", "stone")
    for x in np.arange(2.2, w-1, 3.6):
        f.box(x-.7, x+.7, -d-.06, -d, 1., 2.6, "#ece6d6", under=False)
        f.box(x-.45, x+.45, -d-.09, -d-.06, 1.15, 2.45, "#3a4145", "glass", under=False)
    for x, way in ((0, -1), (w, 1)):
        prof = [(0, f.low), (0, deck+.9), (-1.7, deck+1.), (-d+2.6, 5.1), (-d+1.4, 5.1), (-d+1.4, eave), (-d, eave), (-d, f.low)]
        for s in (0, .4):
            u = x-way*s
            pts = [f.p(u, z, h) for z, h in prof]
            fan = [t for i in range(1, len(prof)-1) for t in (0, i, i+1)]
            # Star shaped from the rear foot, which sees the whole profile.
            pts = pts[-1:]+pts[:-1]
            up = (way > 0) == (s == 0)
            f.g.m["stone"].add(pts, fan if up else fan[::-1], BLUESTONE)
        f.beam((x, -1.7, deck+1.05), (x, -d+2.6, 5.15), .5, "#d8b06c", "stone", .14)
    # Columns, spandrels and balustrade.
    left, right = np.linspace(0, gx0, 14), np.linspace(gx1, w, 6)
    for line in (left, right):
        for x in line:
            column(f, x, 0., deck, eave)
        for a, b in zip(line[:-1], line[1:]):
            spandrel(f, a, b, 0., eave)
            iron(f, a, b, .02, deck)
    # Roof: hipped iron with a ridge cresting.
    e, back = .9, -d-.4
    mid = -d*.52
    f.quad((-.6, e, eave), (w+.6, e, eave), (w-5, mid, ridge), (5, mid, ridge), SLATE, "metal")
    f.quad((w+.6, back, eave), (-.6, back, eave), (5, mid, ridge), (w-5, mid, ridge), SLATE, "metal")
    f.tri((-.6, back, eave), (-.6, e, eave), (5, mid, ridge), SLATE, "metal")
    f.tri((w+.6, e, eave), (w+.6, back, eave), (w-5, mid, ridge), SLATE, "metal")
    f.soffit(-.6, w+.6, back, e, eave-.04, "#8f8f72")
    for z in (e, back):
        f.beam((-.6, z, eave-.1), (w+.6, z, eave-.1), .1, IRON, "painted", .26)
    for x in (-.6, w+.6):
        f.beam((x, back, eave-.1), (x, e, eave-.1), .1, IRON, "painted", .26)
    f.beam((5, mid, ridge+.28), (w-5, mid, ridge+.28), .04, IRON, "painted")
    for x in np.arange(5, w-4.9, .8):
        f.beam((x, mid, ridge), (x, mid, ridge+.5), .04, IRON, "painted")
    # Entrance gable carried on a round boarded arch.
    m, z = (gx0+gx1)/2, 3.4
    top = 10.4
    f.box(gx0+1.6, gx1-1.6, 0, z-.4, f.low, deck, "#d8b06c", "stone", roof="#6e6257", under=False)
    for x in (m-2.6, m+1.2):
        f.box(x, x+1.4, z-.4, z-.34, .9, 2., "#3a4145", "glass")
    f.box(m-.8, m+.8, z-.4, z-.33, 0, 2.05, "#33291f")
    gable = shp.Polygon([(gx0-.7, eave+.35), (gx1+.7, eave+.35), (m, top)])
    hole = arch(m-3.3, m+3.3, deck, eave-.35, 3., 14)
    f.panel(gable.difference(hole), z, "#d9d6bd", "painted")
    f.panel(gable.difference(hole), z-.12, "#c9c6ad", "painted", True)
    f.reveal(hole.intersection(rect(gx0, gx1, eave, 12)), -.2, z, "#cfccb2", "painted")
    for a, b in (((gx0-1., eave+.1), (m, top+.1)), ((m, top+.1), (gx1+1., eave+.1))):
        f.beam((a[0], z+.12, a[1]), (b[0], z+.12, b[1]), .22, IRON, "painted", .34)
    f.quad((gx0-1., z+.2, eave+.15), (m, z+.2, top+.15), (m, mid, top+.15), (gx0-1., mid, eave+.15), SLATE, "metal")
    f.quad((m, z+.2, top+.15), (gx1+1., z+.2, eave+.15), (gx1+1., mid, eave+.15), (m, mid, top+.15), SLATE, "metal")
    f.tri((gx1+1, mid, eave+.15), (gx0-1, mid, eave+.15), (m, mid, top+.15), SLATE, "metal")
    for x in (gx0+.5, gx0+2.3, gx1-2.3, gx1-.5):
        column(f, x, z-.2, 0 if x in (gx0+.5, gx1-.5) else deck, eave+.2)
        f.box(x-.35, x+.35, z-.55, z+.15, f.low, 1.5, "#d8b06c", "stone")
    iron(f, gx0+2.3, gx1-2.3, z-.2, deck)
    f.beam((m, z+.15, top), (m, z+.15, top+4.6), .09, IRON, "painted")
    f.box(m-.16, m+.16, z-.05, z+.3, top-.2, top+.8, IRON)
    for x in (6.6, 16.5, 29.7, gx0-.4, gx1+.4, 65.2):
        flight(f, x, deck)
    for x in (10, 31, 62):
        f.box(x-.5, x+.5, -d-.55, -d+.25, f.low, 9.6, "#9a4c39", "stone")
        f.box(x-.65, x+.65, -d-.7, -d+.4, 9.1, 9.35, "#a9563f", "stone")


def column(f, x, z, h0, h1):
    f.g.post(f.at(x, z), .085, f.b+h0, f.b+h1, IRON, "painted", 6)
    for h, r in ((h0+.12, .17), (h1-1.35, .16)):
        f.g.post(f.at(x, z), r, f.b+h-.12, f.b+h+.08, IRON, "painted", 6)


def spandrel(f, a, b, z, h):
    """Pierced brackets that make an arch between two posts."""
    r = min((b-a)/2, 1.55)
    t = np.linspace(0, math.pi/2, 5)
    for x, s in ((a, 1), (b, -1)):
        curve = [(x+s*r*(1-math.cos(k)), h-1.25+1.15*math.sin(k)) for k in t]
        for p, q in zip(curve[:-1], curve[1:]):
            f.beam((p[0], z, p[1]), (q[0], z, q[1]), .09, IRON, "painted", .06)
        for p in curve[1:-1]:
            f.beam((p[0], z, p[1]), (p[0]-s*.12, z, h-.08), .05, IRON, "painted")
            f.beam((p[0], z, p[1]), (x, z, p[1]+.25), .05, IRON, "painted")


def iron(f, a, b, z, h, step=.62):
    for k in (.08, .92):
        f.beam((a, z, h+k), (b, z, h+k), .08 if k > .5 else .06, "#6f3528", "painted")
    n = max(2, round((b-a)/step))
    for i in range(n):
        x, y = a+(b-a)*i/n, a+(b-a)*(i+1)/n
        f.beam((x, z, h+.1), (y, z, h+.9), .045, IRON, "painted")
        f.beam((y, z, h+.1), (x, z, h+.9), .045, IRON, "painted")


def flight(f, x, deck):
    z0, z1 = 3., .05
    f.quad((x-.85, z0, 0), (x+.85, z0, 0), (x+.85, z1, deck), (x-.85, z1, deck), "#54483f", "stone")
    for i in range(1, 9):
        z, h = z0+(z1-z0)*i/9, deck*i/9
        f.box(x-.85, x+.85, z, z+.05, h, h+.05, "#d9d3c1", under=False)
    for s in (-.88, .88):
        f.beam((x+s, z0, .0), (x+s, z1, deck), .08, "#6f3528", "painted", .3)
        f.beam((x+s, z0, .95), (x+s, z1, deck+.95), .08, "#6f3528", "painted")
        for i in range(8):
            z, h = z0+(z1-z0)*i/7, deck*i/7
            f.beam((x+s, z, h), (x+s, z, h+.95), .05, IRON, "painted")


def racecourse(g):
    """Low pavilion inside the paddock, club house, shed and running rail."""
    for item in g.find("Pabellón del hipódromo"):
        f = seen(g, item)
        low_house(f, f.w, f.d, 3., .75, 1.1, "#cbb892", "#c9b184", "#4b463e")
    for item in g.find("Edificio social del hipódromo"):
        f = seen(g, item)
        low_house(f, f.w, f.d, 6.2, 1.8, .9, "#d8d3c4", "#dedbcc", "#46535a", 2)
    for item in g.find("Nave del hipódromo"):
        f = seen(g, item)
        n = 3
        s = f.w/n
        for i in range(n):
            x = i*s
            f.face(x, x+s, 0, f.low, 4.6, "#cfcbb8", "metal")
            f.back(x, x+s, -f.d, f.low, 4.6, "#cfcbb8", "metal")
            f.box(x+s*.2, x+s*.8, 0, .06, 0, 3.6, "#6b6f6d", under=False)
            for a, b in ((x, x+s/2), (x+s, x+s/2)):
                q = [(a, .3, 4.6), (b, .3, 6.9), (b, -f.d-.3, 6.9), (a, -f.d-.3, 4.6)]
                f.quad(*(q[::-1] if a < b else q), "#dcdac3", "metal")
            f.tri((x, 0, 4.6), (x+s, 0, 4.6), (x+s/2, 0, 6.9), "#cfcbb8", "metal")
            f.tri((x+s, -f.d, 4.6), (x, -f.d, 4.6), (x+s/2, -f.d, 6.9), "#cfcbb8", "metal")
        for x, way in ((0, -1), (f.w, 1)):
            f.side(x, -f.d, 0, f.low, 4.6, way, "#cfcbb8", "metal")
    # White rail of the turf course where the 1994 frame shows its edge.
    line = shp.LineString([(118, -160), (137, -147), (152, -130), (163, -109), (172, -84), (177, -58), (181, -28), (184, 2), (186, 40), (188, 92)])
    keep = shp.union_all([g.plan(v) for v in g.items if v["kind"] in ("building", "hospitality", "grandstand")]+[g.site.lane(14)])
    line = line.segmentize(3.)
    q = np.asarray(line.coords)
    for a, b in zip(q[:-1], q[1:]):
        if keep.intersects(shp.LineString([a, b])):
            continue
        ya, yb = g.ground(a), g.ground(b)
        g.beam((*a, ya-.3), (*a, ya+1.15), .1, "#efefe8", "painted")
        g.beam((*a, ya+1.15), (*b, yb+1.15), .09, "#f3f3ec", "painted", .14)
        g.beam((*a, ya+.62), (*b, yb+.62), .07, "#efefe8", "painted")


def low_house(f, w, d, eave, rise, over, wall, roof, glass, floors=1):
    q = f.poly(0, w, -d, 0)
    f.g.facade(q, f.b+f.low, f.b+eave, floors, 2.9, wall, glass, roof, mat="stone")
    a, b, z0, z1 = -over, w+over, over, -d-over
    ins = min(w, d)/2+over
    ring = [(a, z0), (b, z0), (b, z1), (a, z1)]
    top = [(a+ins*.98, z0-ins*.98), (b-ins*.98, z0-ins*.98), (b-ins*.98, z1+ins*.98), (a+ins*.98, z1+ins*.98)]
    for i in range(4):
        j = (i+1) % 4
        f.quad((*ring[i], eave+.05), (*ring[j], eave+.05), (*top[j], eave+rise), (*top[i], eave+rise), roof, "metal")
        f.quad((*ring[j], eave-.2), (*ring[i], eave-.2), (*ring[i], eave+.05), (*ring[j], eave+.05), "#8d7c5a")
        f.quad((*ring[i], eave-.2), (*ring[j], eave-.2), (*ring[j], eave+.05), (*ring[i], eave+.05), "#a5946f")
    f.soffit(a, b, z1, z0, eave-.21, "#8f856c")


# -- paddock -------------------------------------------------------------------------
def freight(g, f):
    """Air freight crates and steel containers behind the garages (NV)."""
    solid = shp.union_all([g.plan(v) for v in g.items if len(g.survey.points(v)) > 2]).buffer(1.)
    tones = ("#8a4436", "#d8d9d4", "#3e5a80", "#b9bdba", "#6f7a72", "#c8a24a")
    for i, x in enumerate(np.arange(8, f.w-8, 7.6)):
        z = -f.d-7.2-(i % 3)*.5
        q = f.poly(x-3, x+3, z-1.25, z+1.25)
        if solid.intersects(q) or g.keep.intersects(q):
            continue
        y = g.ground(f.at(x, z))-f.b-f.k*x
        t = tones[(i*5+i//3) % 6]
        f.box(x-3, x+3, z-1.22, z+1.22, y-.2, y+2.5, t, under=False)
        for k in np.linspace(-2.7, 2.7, 9):
            f.box(x+k-.06, x+k+.06, z-1.26, z+1.26, y, y+2.45, t, under=False)


def build(site, layer, stats, stands):
    g = Board(site, layer)
    f = garages(g)
    control(g)
    support(g)
    boxes(g, stands)
    guests(g)
    signal(g)
    for item in g.items:
        if item["kind"] == "footbridge":
            name = item["name"]
            bridge(g, item, "OVERCUT" if any(k in name for k in ("Brabham", "Hutt")) else "ADELAIDE",
                   solid="recta de boxes" in name, plain="hipódromo" in name)
    board(g, g.find("Torre de tiempos de la recta Brabham")[0], ("2", "1:18", "076", "20", "1:18", "147", "1"))
    board(g, g.find("Torre de tiempos de Rundle")[0], ("620", "14", "1:16", "725", "7"))
    tents(g)
    exchange(g)
    terraces(g)
    stag(g)
    heritage(g)
    racecourse(g)
    freight(g, f)
    stats["cityTriangles"] = sum(len(b.tris) for b in g.m.values())//3+2*len(g.put)
    print("CITY 6 triangles", stats["cityTriangles"])
    return g.finish()+g.signs()
