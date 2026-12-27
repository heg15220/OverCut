"""RF-3D-02/03/04 RNF-02/03/07 SRS §7.2. Facilities of the measured street venues.

`generic` draws the footbridges, viaducts, cranes and masts of the sheet from
their measured footprint, height and colours. `c<id>.py` adds what is unique
to a venue: its pit building, landmarks and temporary structures. Names or
kinds listed in its OWN are left out of every generic builder.
"""
from atlasgeo import np, shp, math, polygons
from blender_mesh import Batch


class City:
    """Drawing board in scene metres: x east, z south, h absolute height."""
    def __init__(self, site, layer):
        import measured
        self.site, self.layer, self.survey = site, layer, measured.survey(site)
        self.items = self.survey.data["structures"]
        self.m = dict(stone=Batch("city-masonry", roughness=.86), painted=Batch("city-enamel", roughness=.55, metalness=.12),
                      metal=Batch("city-steel", roughness=.45, metalness=.5), glass=Batch("city-glass", roughness=.22, metalness=.36),
                      lamp=Batch("city-lamps", roughness=.4))
        self.keep = site.lane(.6)
        if site.pit:
            self.keep = self.keep.union(site.pit.drive.buffer(.3)).union(site.pit.service)
        shp.prepare(self.keep)

    def finish(self):
        return [o for o in (b.finish(self.site, self.layer) for b in self.m.values()) if o]

    # -- reading the sheet ---------------------------------------------------
    def find(self, name):
        """Entries of the sheet whose name contains the text."""
        return [v for v in self.items if name.lower() in (v.get("name") or "").lower()]

    def plan(self, item):
        """Footprint of an entry, shapely polygon in scene metres."""
        parts = list(polygons(self.survey.polygon(item)))
        return max(parts, key=lambda p: p.area) if parts else shp.Polygon()

    def axes(self, poly):
        """Centre, long axis, short axis, length and depth of the tightest box."""
        q = np.asarray(poly.minimum_rotated_rectangle.exterior.coords)[:4]
        a, b = q[1]-q[0], q[2]-q[1]
        if np.hypot(*a) < np.hypot(*b):
            a, b = b, a
        return q.mean(0), a/np.hypot(*a), b/np.hypot(*b), float(np.hypot(*a)), float(np.hypot(*b))

    def ground(self, p):
        return float(self.site.ground.height(np.asarray(p, float)[None])[0])

    def road(self, poly):
        """Level of the course below a span, or None if it does not cross."""
        f = self.site.frames
        i = shp.contains_xy(poly.buffer(.5), f[:, 0], f[:, 1])
        if i.any():
            return float(f[i, 2].max())
        c = np.asarray(poly.centroid.coords)[0]
        k = int(((f[:, :2]-c)**2).sum(1).argmin())
        return float(f[k, 2]) if poly.intersects(self.keep) else None

    def base(self, poly):
        level = self.road(poly)
        return level if level is not None else float(np.median(self.site.ground.height(np.asarray(poly.exterior.coords)[:, :2])))

    def free(self, p, r=.6):
        """True where a support stands clear of the course and the pit lane."""
        return not self.keep.intersects(shp.Point(p).buffer(r))

    # -- solids --------------------------------------------------------------
    def extrude(self, poly, low, high, tint, mat="painted", roof=None, floor=False):
        """Upright prism. `roof` is its top colour, None leaves it open."""
        b = self.m[mat]
        for p in polygons(poly):
            for ring in (p.exterior, *p.interiors):
                q = np.asarray(ring.coords)[:, :2]
                for u, v in zip(q[:-1], q[1:]):
                    if np.hypot(*(v-u)) > .02:
                        b.face(u, v, low, high, tint)
            if roof:
                b.roof(p, high, roof)
            if floor:
                self.under(p, low, tint, mat)

    def under(self, poly, h, tint, mat="painted"):
        import mapbox_earcut as earcut
        rings = [np.asarray(r.coords)[:-1, :2] for r in (poly.exterior, *poly.interiors)]
        xz = np.vstack(rings)
        idx = earcut.triangulate_float64(xz, np.cumsum([len(r) for r in rings], dtype="u4")).reshape(-1, 3)
        self.m[mat].add(np.column_stack((xz, np.full(len(xz), h))), idx.ravel().tolist(), tint)

    def box(self, c, u, long, deep, low, high, tint, mat="painted", roof=True):
        """Box centred at c, its long side along the unit vector u."""
        c, u = np.asarray(c, float), np.asarray(u, float)
        v = np.array([-u[1], u[0]])
        q = shp.Polygon([c+u*long/2*a+v*deep/2*b for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        self.extrude(q, low, high, tint, mat, tint if roof is True else roof, True)

    def beam(self, a, b, wide, tint, mat="metal", deep=None):
        """Section between two points (x, z, h)."""
        self.m[mat].beam(tuple(map(float, a)), tuple(map(float, b)), wide, tint, deep)

    def post(self, p, r, low, high, tint, mat="stone", sides=12, top=None):
        a = np.arange(sides)*2*math.pi/sides
        ring = np.column_stack((np.cos(a), np.sin(a)))
        lo, hi = np.asarray(p)+ring*r, np.asarray(p)+ring*(r if top is None else top)
        for i in range(sides):
            j = (i+1) % sides
            self.m[mat].quad((*lo[i], low), (*hi[i], high), (*hi[j], high), (*lo[j], low), tint)
        if top is None or top > .02:
            self.m[mat].roof(shp.Polygon(hi), high, tint)

    def lattice(self, p, u, wide, low, high, tint, step=1.8, tube=.09):
        """Square braced mast or stair tower, standing on p."""
        p, u = np.asarray(p, float), np.asarray(u, float)
        v = np.array([-u[1], u[0]])
        q = [p+u*wide/2*a+v*wide/2*b for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for c in q:
            self.beam((*c, low), (*c, high), tube*1.3, tint)
        n = max(1, round((high-low)/step))
        for i in range(n):
            a, b = low+(high-low)*i/n, low+(high-low)*(i+1)/n
            for j in range(4):
                c, d = (q[j], q[(j+1) % 4]) if i % 2 else (q[(j+1) % 4], q[j])
                self.beam((*c, a), (*d, b), tube*.6, tint)
                self.beam((*c, b), (*d, b), tube*.8, tint)

    def truss(self, a, b, low, high, tint, tube=.1, bay=2.):
        """Vertical braced panel from a to b."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        n = max(1, round(np.hypot(*(b-a))/bay))
        for h in (low, high):
            self.beam((*a, h), (*b, h), tube*1.4, tint)
        for i in range(n+1):
            p = a+(b-a)*i/n
            self.beam((*p, low), (*p, high), tube, tint)
            if i < n:
                q = a+(b-a)*(i+1)/n
                self.beam((*p, low if i % 2 else high), (*q, high if i % 2 else low), tube*.8, tint)

    def rail(self, a, b, h, tint, rise=1.1, bay=2.):
        a, b = np.asarray(a, float), np.asarray(b, float)
        n = max(1, round(np.hypot(*(b-a))/bay))
        for i in range(n+1):
            p = a+(b-a)*i/n
            self.beam((*p, h), (*p, h+rise), .05, tint)
        for t in (.5, 1):
            self.beam((*a, h+rise*t), (*b, h+rise*t), .05, tint)

    def facade(self, poly, low, high, floors, bay, wall, glass, roof, band=None, sill=.28, pier=.22, deep=.22, mat="stone", first=None):
        """Storeys with recessed windows: sill and pier are shares of a cell.

        `first` is an optional ground floor glass height. `band` tints the
        slab edges. Rows of real depth only where they can be told apart.
        """
        tall = (high-low)/floors
        for p in polygons(poly):
            self.m[mat].roof(p, high, roof)
            for ring in (p.exterior, *p.interiors):
                q = np.asarray(ring.coords)[:, :2]
                for u, v in zip(q[:-1], q[1:]):
                    size = np.hypot(*(v-u))
                    if size < .05:
                        continue
                    t = (v-u)/size
                    n = np.array([t[1], -t[0]])
                    inner = lambda s: u+t*s-n*deep
                    self.m["glass"].face(inner(0), inner(size), low, high, glass)
                    k = max(1, round(size/bay))
                    w = size/k*pier
                    for i in range(k+1):
                        s = np.clip(size*i/k, w/2, size-w/2) if size > w else size/2
                        a, b = u+t*max(0, s-w/2), u+t*min(size, s+w/2)
                        self.m[mat].face(a, b, low, high, wall)
                        self.m[mat].face(a-n*deep, a, low, high, wall)
                        self.m[mat].face(b, b-n*deep, low, high, wall)
                    for i in range(floors+1):
                        a = low+tall*i-(tall*sill/2 if i else 0)
                        b = min(high, low+tall*i+tall*sill/2)
                        if first and i == 1:
                            a, b = low+first, max(b, low+first+.4)
                        o = n*.03
                        self.m[mat].face(u+o, v+o, a, b, band or wall)
                        self.m[mat].quad((*(u+o), b), (*(v+o), b), (*(v-n*deep), b), (*(u-n*deep), b), band or wall)

    @staticmethod
    def sign_row(index, count, inset=.02):
        """Bottom and top of a printed row. glTF V grows down from the PNG top."""
        return (index+1-inset)/count, (index+inset)/count

    def sign(self, text, a, b, low, high, ground, ink):
        """Lettering on the wall from a to b, read from its right hand side."""
        if not hasattr(self, "art"):
            self.art = []
        self.art.append((text, tuple(a), tuple(b), low, high, ground, ink))

    def signs(self):
        """One texture for every lettering of the venue."""
        if not getattr(self, "art", None):
            return []
        from atlasgeo import cv
        from trackside.kit import _type, rgb
        tall, wide = 96, 2048
        sheet = np.zeros((tall*len(self.art), wide, 3), "u1")
        board = Batch("city-signs", image="city-signs.png", roughness=.6)
        for i, (text, a, b, low, high, ground, ink) in enumerate(self.art):
            span = math.dist(a, b)
            row = np.empty((tall, wide, 3), "u1")
            row[:] = rgb(ground)
            w = _type(text, tall-12, rgb(ink), rgb(ground))
            fit = min(wide-20, max(8, round(w.shape[1]*wide/(tall*span/(high-low)))))
            w = cv.resize(w, (fit, tall-12), interpolation=cv.INTER_AREA)
            row[6:6+len(w), (wide-fit)//2:(wide-fit)//2+fit] = w
            sheet[i*tall:(i+1)*tall] = row
            n = len(self.art)
            v0, v1 = self.sign_row(i, n)
            board.quad((*a, low), (*a, high), (*b, high), (*b, low), "#ffffff", [(1, v0), (1, v1), (0, v1), (0, v0)])
        assert cv.imwrite(str(self.site.path/"city-signs.png"), sheet[:, :, ::-1])
        return [board.finish(self.site, self.layer)]


def tone(item, key, default):
    c = item.get("colours")
    return (c.get(key) if isinstance(c, dict) else None) or default


def footbridge(g, item):
    """Deck, sides and stair towers. A covered one has a roof."""
    poly = g.plan(item)
    if poly.area < 4:
        return False
    c, u, v, long, deep = g.axes(poly)
    y = g.base(poly)
    low = y+float(item.get("base") or 5.5)
    high = max(low+1.5, y+float(item.get("height") or 8))
    steel, side = tone(item, "wall", "#9aa1a4"), tone(item, "panel", tone(item, "wall", "#9aa1a4"))
    text = (item.get("detail") or "").lower()
    covered = high-low > 2.7 and any(k in text for k in ("covered", "enclosed", "roof", "closed"))
    temporary = any(k in text for k in ("scaffold", "truss", "temporary", "lattice", "steel"))
    outline = poly.simplify(.3)
    g.extrude(outline, low, low+.35, "#8b9092", "stone" if not temporary else "metal", "#7d7f7f", True)
    q = np.asarray(shp.orient_polygons(outline).exterior.coords)[:, :2]
    top = high if covered else min(high, low+2.6 if temporary else low+1.5)
    for a, b in zip(q[:-1], q[1:]):
        size = np.hypot(*(b-a))
        if size < 6 and len(q) == 5 or size < 1:
            continue        # open ends, where the stairs arrive
        if temporary:
            g.truss(a, b, low+.1, top, "#b4babc")
            t = (b-a)/size
            n = np.array([t[1], -t[0]])*.09
            g.m["painted"].face(a+n, b+n, low, low+1.55, side)
            g.m["painted"].face(b+n, a+n, low, low+1.55, side)
        else:
            g.m["stone"].face(a, b, low, low+1.25, steel)
            g.m["stone"].face(b, a, low, low+1.25, steel)
    if covered:
        g.extrude(outline.buffer(.25, join_style="mitre"), top, top+.22, tone(item, "roof", "#c9cccb"), "metal", tone(item, "roof", "#c9cccb"), True)
    for end in (-1, 1):
        p = c+u*end*(long/2-1.1)
        if not g.free(p, 1.6):
            continue
        g0 = g.ground(p)
        if low-g0 < 1.2:
            continue
        if temporary:
            g.lattice(p, u, min(2.4, deep), g0-.3, low, "#b4babc")
        else:
            g.box(p, v, min(deep, 3), .9, g0-.3, low, steel, "stone")
        # Two flights folded beside the tower.
        for k, (h0, h1) in enumerate(((g0, (g0+low)/2), ((g0+low)/2, low))):
            run = (h1-h0)*1.55
            s = v*(deep/2+.9+k*1.5)
            a, b = p+s, p+s+u*end*run
            if k:
                a, b = b, a
            if not (g.free(a, .8) and g.free(b, .8)):
                break
            g.beam((*a, h0), (*b, h1), 1.3, "#8f9698", deep=.16)
            for o in (-.65, .65):
                g.beam((*(a+v*o), h0+1), (*(b+v*o), h1+1), .05, "#b4babc")
    return True


def viaduct(g, item):
    """Permanent deck with parapets and piers clear of the course."""
    poly = g.plan(item)
    if poly.area < 8:
        return False
    y = g.base(poly)
    low = y+float(item.get("base") or 5.)
    high = max(low+1.4, y+float(item.get("height") or 7.5))
    wall, road = tone(item, "wall", "#c3bbab"), tone(item, "roof", "#74777a")
    deck = high-1.
    outer = shp.orient_polygons(poly.simplify(.15))
    g.extrude(outer, low, high, wall, "stone", None, True)
    inner = outer.buffer(-.3, join_style="mitre")
    for p in polygons(inner):
        g.m["stone"].roof(p, deck, road)
        q = np.asarray(p.exterior.coords)[:, :2]
        for a, b in zip(q[:-1], q[1:]):
            g.m["stone"].face(b, a, deck, high, wall)
    for p in polygons(outer.difference(inner)):
        g.m["stone"].roof(p, high, wall)
    c, u, v, long, deep = g.axes(outer)
    for s in np.arange(-long/2+3, long/2-2, 18.):
        cut = shp.LineString([c+u*s-v*200, c+u*s+v*200]).intersection(outer)
        for part in getattr(cut, "geoms", [cut]):
            if part.geom_type != "LineString" or part.length < 2:
                continue
            p = np.asarray(part.centroid.coords)[0]
            g0 = g.ground(p)
            if g.free(p, .9) and low-g0 > 1:
                g.post(p, .62, g0-.4, low-.8, wall)
                a, b = np.asarray(part.coords)[[0, -1]]
                g.beam((*(p+(a-p)*.8), low-.4), (*(p+(b-p)*.8), low-.4), 1.1, wall, "stone", .8)
    return True


def crane(g, item):
    """Mobile recovery crane, or a tower crane above forty metres."""
    c = np.asarray(g.plan(item).centroid.coords)[0]
    if not g.free(c, 2):
        return False
    _, u, v, _, _ = g.axes(g.plan(item))
    y, high, col = g.ground(c), float(item.get("height") or 18), tone(item, "wall", "#e0a21b")
    if high > 40:
        g.lattice(c, u, 2.2, y, y+high-9, col, 3.2, .16)
        g.truss(c-u*12, c+u*42, y+high-9, y+high-6.6, col, .14, 3.4)
        g.box(c-u*11, u, 4, 2, y+high-11, y+high-8.4, "#8c8e8c", "stone")
        g.beam((*c, y+high-7), (*c, y+high), .5, col)
        for s in (-11, 38):
            g.beam((*c, y+high), (*(c+u*s), y+high-6.6), .09, "#51585b")
        return True
    g.box(c, u, 8.4, 2.5, y+.75, y+1.5, col, roof=True)
    g.box(c+u*3.3, u, 1.8, 2.4, y+1.5, y+2.8, "#26313a", "glass")
    g.box(c-u*1.6, u, 3., 2.2, y+1.5, y+3.1, col)
    for s in (-3.2, -1.7, 1.5, 3.1):
        for o in (-1.05, 1.05):
            p = c+u*s+v*o
            g.beam((*(p-v*.2), y+.52), (*(p+v*.2), y+.52), 1., "#1e2123", "stone")
    tip = c+u*(high*.35)
    g.beam((*(c-u*2.2), y+3), (*(c+(tip-c)*.45-u*1.2), y+high*.55), .62, col, "painted")
    g.beam((*(c+(tip-c)*.45-u*1.2), y+high*.55), (*tip, y+high), .4, "#d9dbd6", "painted")
    g.beam((*tip, y+high), (*tip, y+high*.62), .05, "#3b4043")
    return True


def mast(g, item):
    poly = g.plan(item)
    c, u, v, long, deep = g.axes(poly)
    text = (item.get("detail") or "").lower()
    if not g.free(c, .8):
        return False
    y, high = g.ground(c), float(item.get("height") or 8)
    if any(k in text for k in ("lattice", "mast", "scaffold", "camera")) or long < 3.2:
        g.lattice(c, u, min(2.4, max(1.2, deep)), y-.3, y+high-.4, tone(item, "wall", "#a7abad"))
        g.box(c, u, max(2., deep), max(2., deep), y+high-.5, y+high-.3, "#8b9092", "metal")
        return True
    floors = max(1, round(high/3.4))
    g.facade(shp.orient_polygons(poly), y-.4, y+high, floors, 2.6, tone(item, "wall", "#d9d7cf"), tone(item, "glass", "#3d5460"), tone(item, "roof", "#9c9d9a"))
    return True


GENERIC = dict(footbridge=footbridge, bridge=viaduct, crane=crane, tower=mast)


def generic(site, layer, stats):
    own = getattr(site.city, "OWN", ()) if site.city else ()
    g, count = City(site, layer), {}
    # Each batch writes a binary file per attribute under its mesh name.
    # Keep shared infrastructure separate from the venue's own materials.
    for batch in g.m.values():
        batch.name = batch.name.replace("atlas-city-", "atlas-infrastructure-")
    for item in g.items:
        if item["kind"] in GENERIC and item["kind"] not in own and item.get("name") not in own:
            if GENERIC[item["kind"]](g, item):
                count[item["kind"]] = count.get(item["kind"], 0)+1
    stats["facilities"] = count
    return g.finish()+g.signs()
