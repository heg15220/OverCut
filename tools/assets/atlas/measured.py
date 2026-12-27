"""RF-3D-02/03/04 RNF-02/03/05/07 SRS §7.2. Street venues built from a survey.

fieldwork/<id>/sheet.json lists every wall, kerb, run-off and structure that
was measured. This module draws those entries and nothing else: where the
sheet says `none` there is an opening, and a bend without a kerb has none.
"""
from atlasgeo import HERE, load, np, math, shp, polygons
from scipy.ndimage import gaussian_filter1d, maximum_filter1d

FIELD = HERE/"fieldwork"
REACH = 46.
KEEP = {"building", "grandstand", "canopy"}


def available(number):
    return (FIELD/f"line/{number}.json").exists() and (FIELD/f"{number}/sheet.json").exists()


class Survey:
    """The sheet in the frame of the scene: metres east and south."""
    def __init__(self, site):
        import sys
        sys.path.insert(0, str(FIELD))
        from base import Ref
        self.ref = Ref(site.id)
        self.data = load(FIELD/f"{site.id}/sheet.json")
        self.line = load(FIELD/f"line/{site.id}.json")
        self.site = site

    def local(self, xy):
        return self.site.local(self.ref.lonlat(xy))

    def points(self, item):
        return self.local(self.ref.points(item))

    def polygon(self, item):
        p = self.points(item)
        return shp.make_valid(shp.Polygon(p)) if len(p) > 2 else shp.Polygon()

    def facing(self, item):
        """Unit vector towards which a structure looks, or None."""
        f = item.get("face")
        if not f:
            return None
        f = np.asarray(f, float)
        c = np.mean(self.ref.points(item), 0)
        v = f if np.hypot(*f) < 1.6 else f-c
        v = np.array([v[0], -v[1]])
        return v/max(1e-9, np.hypot(*v))


def survey(site):
    if not hasattr(site, "_survey"):
        site._survey = Survey(site)
    return site._survey


def features(site):
    """Mapped surroundings with the measured event structures in place."""
    s = survey(site)
    own, shapes = [], []
    for item in s.data["structures"]:
        kind = item["kind"]
        if kind not in ("grandstand", "building", "pit_building", "hospitality", "canopy"):
            continue
        poly = s.polygon(item)
        if poly.area < 4:
            continue
        tint = item.get("colours") or {}
        for part in polygons(poly):
            pts = np.asarray(part.exterior.coords)[:-1]
            row = dict(kind="grandstand" if kind == "grandstand" else "canopy" if kind == "canopy" else "building",
                       points=pts.tolist(), height=item.get("height"), levels=item.get("floors") or None,
                       name=item.get("name") or "", sub="pits" if kind == "pit_building" else kind, source="fieldwork",
                       colour=tint.get("wall"), roof_colour=tint.get("roof"), seat=tint.get("seat"), rows=item.get("rows"),
                       min_height=item.get("base") or 0, surveyed=kind)
            if kind == "grandstand":
                row["roof"] = "flat" if item.get("roof") else None
                look = s.facing(item)
                if look is not None and len(pts) == 4:
                    # Name the front edge, so an aisle is never read as the rail.
                    mids = (pts+np.roll(pts, -1, 0))/2-pts.mean(0)
                    k = int((mids@look/np.linalg.norm(mids, axis=1)).argmax())
                    q = np.roll(pts, -k, 0)
                    row.update(points=[*q[:2].tolist(), *q[2:].tolist()], front=2)
            own.append(row)
            shapes.append(part)
    site.surveyed = list(zip(own, shapes))
    tree = shp.STRtree(shapes) if shapes else None
    lane = site.lane(.4)
    shp.prepare(lane)
    kept = []
    for f in site.context["features"]:
        if f["kind"] in KEEP and len(f["points"]) > 2:
            foot = shp.make_valid(shp.Polygon(f["points"], f.get("holes")))
            if f["kind"] == "grandstand" or lane.intersects(foot) and foot.area < 900:
                continue    # event stands come from the sheet of that edition
            if tree is not None and any(foot.intersection(shapes[i]).area > .3*min(foot.area, shapes[i].area) for i in tree.query(foot)):
                continue
        kept.append(f)
    return kept+own


class Corridor:
    """Measured edges and barriers, sampled every metre of the lap."""
    def __init__(self, site):
        from trackside.corridor import curvature, corners
        self.site = site
        f = site.ribbons
        self.closed = True
        self.s, self.k = curvature(f, True)
        self.length = float(f[-1, 9])
        col = lambda c: np.interp(self.s, f[:, 9], f[:, c])
        self.xy = np.column_stack((col(0), col(1)))
        n = np.column_stack((col(3), col(4)))
        self.n = n/np.linalg.norm(n, axis=1)[:, None]
        self.halves = col(10)
        self.half = float(np.median(self.halves))
        self.bridge = col(8) > .1
        self.corners = corners(self.s, self.k, True)
        self.lane = site.lane(0.)
        self._walls()

    def _walls(self):
        s = survey(self.site)
        self.walls = []
        cut = self.site.lane(.03)
        if self.site.pit:
            cut = cut.union(self.site.pit.drive).union(self.site.pit.service.buffer(.25))
        shp.prepare(cut)
        for item in s.data["walls"]:
            if item["kind"] in ("none", "building"):
                continue
            line = shp.LineString(s.points(item))
            if self.site.pit and self.site.pit.service.intersects(line):
                # A wall along the boxes moves behind the crews. Only what
                # crosses them, such as the end of a run, is left out.
                line = shp.LineString(self.site.pit.clear_of_crews(shp.get_coordinates(line.segmentize(1.))))
            line = line.difference(cut) if cut.intersects(line) else line
            for part in getattr(line, "geoms", [line]):
                if part.geom_type == "LineString" and part.length > .8:
                    self.walls.append((item, self._orient(np.asarray(part.segmentize(1.).coords), item["side"])))
        hard = [shp.LineString(q) for w, q in self.walls if w["kind"] not in ("tecpro", "tyres")]
        # Mapped facades that act as the barrier, as at Sainte-Dévote or Baku.
        hard += [shp.LineString(s.points(w)) for w in s.data["walls"] if w["kind"] == "building" and len(s.points(w)) > 1]
        tree = shp.STRtree(hard)
        self.wall, self.shared = {}, {}
        inner = self.lane.buffer(-.4)
        for side in (-1, 1):
            a = self.xy+side*self.n*(self.halves+.05)[:, None]
            ray = shp.linestrings(np.stack((a, a+side*self.n*REACH), 1))
            out = np.full(len(a), np.inf)
            i, j = tree.query(ray, predicate="intersects")
            d = shp.distance(shp.points(a[i]), shp.intersection(ray[i], np.asarray(hard, dtype=object)[j]))
            np.minimum.at(out, i, d)
            # The other leg of the lap, where nothing stands in between.
            hit = shp.intersection(shp.linestrings(np.stack((a+side*self.n*.8, a+side*self.n*REACH), 1)), inner)
            other = np.where(shp.is_empty(hit), np.inf, shp.distance(shp.points(a), hit))
            self.shared[side] = other < out
            self.wall[side] = np.minimum(out, other)
        self.free = {k: np.full(len(self.s), REACH) for k in (-1, 1)}

    def _orient(self, q, side):
        """Drive order as seen by a wall on that hand: the track lies inside."""
        from scipy.spatial import cKDTree
        if not hasattr(self, "tree"):
            self.tree = cKDTree(self.xy)
        t = np.gradient(q, axis=0)
        right = np.column_stack((-t[:, 1], t[:, 0]))
        hand = 1 if side == "R" else -1
        gap, i = self.tree.query(q)
        toward = ((self.xy[i]-q)*(-hand*right)).sum(1)/np.maximum(.5, gap)
        return q if toward.sum() > 0 else q[::-1]

    def platform(self, frames):
        """Verge distances of the graded bed, level with the course to the wall."""
        f = frames.copy()
        for side, col in ((-1, 6), (1, 7)):
            w = np.where(np.isfinite(self.wall[side]), self.wall[side], 5.)
            w = np.where(self.shared[side], w/2-.5, w)
            inside = side*self.k > .004
            w = np.where(inside, np.minimum(w, .8/np.maximum(1e-4, np.abs(self.k))-self.halves), w)
            w = np.where(self.bridge, np.minimum(w, .9), w).clip(.3, 40)
            soft = gaussian_filter1d(maximum_filter1d(w, 5, mode="wrap"), 3, mode="wrap")
            w = np.where(inside | self.shared[side], np.minimum(w, soft), soft)
            f[:, col] = np.maximum(f[:, col], f[:, 10]+np.interp(f[:, 9], self.s, w)+.6)
        return f

    def room(self):
        """Ground between the paint and the barriers, both hands."""
        cells = []
        for side in (-1, 1):
            w = np.where(np.isfinite(self.wall[side]), self.wall[side]+.12, 1.2)
            a = self.xy+side*self.n*(self.halves-.02)[:, None]
            b = self.xy+side*self.n*(self.halves+w)[:, None]
            a2, b2 = np.roll(a, -1, 0), np.roll(b, -1, 0)
            cells.append(shp.make_valid(shp.polygons(np.stack((a, a2, b2, b), 1))))
        return shp.union_all(np.concatenate(cells)).buffer(.03)


def tiled(shape, step=2.):
    """Polygons no larger than the relief below them, sharing grid vertices."""
    shape = shp.MultiPolygon(list(polygons(shp.make_valid(shape))))
    if shape.is_empty:
        return
    x0, z0, x1, z1 = shape.bounds
    X, Z = np.meshgrid(np.arange(math.floor(x0/step), math.ceil(x1/step))*step, np.arange(math.floor(z0/step), math.ceil(z1/step))*step)
    cells = shp.box(X.ravel(), Z.ravel(), X.ravel()+step, Z.ravel()+step)
    shp.prepare(shape)
    full = shp.contains_properly(shape, cells)
    edge = shp.intersects(shape, cells) & ~full
    yield from cells[full]
    for piece in shp.intersection(shape, cells[edge]):
        for p in polygons(piece):
            if p.area > .003:
                yield p


def drape(site, batch, shape, tint, lift, size, step=2.):
    """Lay a polygon on the graded ground. Returns the area in square metres."""
    import mapbox_earcut as earcut
    pts, tris, n, total = [], [], 0, 0.
    for p in tiled(shape, step):
        rings = [np.asarray(r.coords)[:-1, :2] for r in (p.exterior, *p.interiors)]
        xz = np.vstack(rings)
        idx = (np.array([0, 1, 2, 0, 2, 3]) if len(xz) == 4 and len(rings) == 1 and p.area > step*step-.01 else
               earcut.triangulate_float64(xz, np.cumsum([len(r) for r in rings], dtype="u4")).astype(int)).reshape(-1, 3)
        a, b, c = (xz[idx[:, k]] for k in range(3))
        turn = (b[:, 0]-a[:, 0])*(c[:, 1]-a[:, 1])-(b[:, 1]-a[:, 1])*(c[:, 0]-a[:, 0])
        idx = np.where((turn > 0)[:, None], idx[:, ::-1], idx)
        pts.append(xz)
        tris.append(idx+n)
        n += len(xz)
        total += p.area
    if not pts:
        return 0.
    xz = np.vstack(pts)
    key, first, inv = np.unique(np.rint(xz*500).astype("i8"), axis=0, return_index=True, return_inverse=True)
    xz, tri = xz[first], inv.ravel()[np.vstack(tris)]
    tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
    h = site.ground.upper(xz)+lift
    # Pavements end at the foot of a retaining wall, they do not climb it.
    rise = h[tri].max(1)-h[tri].min(1)
    run = np.ptp(xz[tri], axis=1).max(1)
    tri = tri[rise < np.maximum(.25, .55*run)]
    batch.add([tuple(v) for v in np.column_stack((xz, h))], tri.ravel().tolist(), tint, [tuple(v) for v in xz/size])
    return total


def lawn(tint):
    """Living grass as a camera sees it, whatever the picture was graded to."""
    import colorsys
    h, s, v = colorsys.rgb_to_hsv(*(int(tint[i:i+2], 16)/255 for i in (1, 3, 5)))
    return "#%02x%02x%02x" % tuple(round(c*255) for c in colorsys.hsv_to_rgb(min(h, .3), min(s, .44), min(max(v, .36), .5)))


def bands(shape, item):
    """Split a painted area into its measured pattern: (tint, polygon)."""
    tones = [c for c in item.get("colours") or [] if c]
    if item.get("colour") and item["colour"] not in tones:
        tones = [item["colour"], *tones]
    how = item.get("pattern") or "solid"
    if how == "solid" or len(tones) < 2 or shape.is_empty:
        yield (tones or ["#7a7b7c"])[0], shape
        return
    box = np.asarray(shape.minimum_rotated_rectangle.exterior.coords)[:4]
    e = np.roll(box, -1, 0)-box
    long = e[np.linalg.norm(e, axis=1).argmax()]
    u = long/np.linalg.norm(long)
    v = np.array([-u[1], u[0]])
    wide = float(item.get("stripe") or 1.2)
    p = np.asarray(shp.get_coordinates(shape))
    if how == "chevron":
        u, v = (u+v)/math.sqrt(2), (v-u)/math.sqrt(2)
    lo, hi = (p@u).min(), (p@u).max()
    c, d = (p@v).min()-1, (p@v).max()+1
    rows = np.arange(c, d, wide) if how == "chequer" else [c]
    sets = [[] for _ in tones]
    for i, a in enumerate(np.arange(lo, hi, wide)):
        for j, b in enumerate(rows):
            top = b+wide if how == "chequer" else d
            sets[(i+j) % len(tones)].append(shp.Polygon([u*a+v*b, u*(a+wide)+v*b, u*(a+wide)+v*top, u*a+v*top]))
    for tone, cells in zip(tones, sets):
        yield tone, shape.intersection(shp.union_all(cells))


class Dressing:
    def __init__(self, site, sheet, trees=()):
        self.site, self.sheet = site, {**sheet, "concrete": "#e3e1da"}
        self.sheet.pop("tunnels", None)
        self.survey = survey(site)
        self.cor = Corridor(site)
        self.zone = site.lane(12.)

    def fronts(self):
        from trackside.facades import Relief
        self.relief = Relief(self.site, self.sheet)

    # -- barriers ----------------------------------------------------------
    def frame(self, q, back=0.):
        from trackside.kit import Frame
        item, q = q
        side = 1 if item["side"] == "R" else -1
        if back:
            t = np.gradient(q, axis=0)
            t /= np.maximum(1e-9, np.linalg.norm(t, axis=1))[:, None]
            q = q+side*back*np.column_stack((-t[:, 1], t[:, 0]))
        keep = np.r_[True, np.linalg.norm(np.diff(q, axis=0), axis=1) > .12]
        q = q[keep]
        return Frame(q, self.site.ground.upper(q), side) if len(q) > 1 else None

    def barriers(self, kit):
        ground = None
        for k, (item, q) in enumerate(self.cor.walls):
            kind, tones = item["kind"], [c for c in item.get("colours") or [] if c]
            fence = item.get("fence")
            rise = float(fence) if isinstance(fence, (int, float)) and not isinstance(fence, bool) else self.sheet["fenceM"]
            if kind == "concrete":
                fr = self.frame((item, q), .15)
                if fr is None:
                    continue
                top = float(item.get("height") or 1.05)
                if len(tones) > 1:
                    pick = lambda s, k=k: 3+(int(s//16)+k) % 5
                    kit.concrete(fr, top, pick)
                else:
                    pick = lambda s, k=k: 2 if (int(s//12)*7+k) % 5 == 0 else 0
                    kit.concrete(fr, top, pick, tones[0] if tones else "#c9c7bf")
            elif kind == "armco":
                fr = self.frame((item, q), .0)
                if fr is None:
                    continue
                top = kit.armco(fr, int(item.get("rails") or self.sheet["rails"]), tones[0] if tones else None)
            elif kind == "tecpro":
                fr = self.frame((item, q))
                if fr is not None:
                    kit.tecpro(fr, tones or self.sheet["foam"])
                continue
            elif kind == "tyres":
                fr = self.frame((item, q))
                if fr is not None:
                    kit.tyres(fr, int(item.get("rows") or 2), tones or None)
                continue
            else:
                fr = self.frame((item, q))
                if fr is None:
                    continue
                high = float(item.get("height") or 2.6)
                kit.fence(fr, .06, high-.06, .62 if high > 2.8 else 0.)
                continue
            if fence:
                kit.fence(fr, top, rise)

    # -- ground ------------------------------------------------------------
    def surfaces(self, ground):
        site, cor = self.site, self.cor
        out = site.lane(-.02)
        if site.pit:
            out = out.union(site.pit.route.buffer(site.pit.half+.05, quad_segs=4))
        taken = shp.Polygon()
        look = dict(asphalt=("runoff", "#6d6e6e"), paint=("runoff", "#7a7b7c"), concrete=("runoff", "#b9b6ac"), gravel=("gravel", "#c9b48c"),
                    sand=("gravel", "#d8c49a"), grass=("turf", "#5f7a3c"), turf=("turf", "#3f8a45"), paving=("paving", "#b5b0a6"), cobble=("paving", "#a08f82"))
        rows = []
        for item in reversed(self.survey.data["surfaces"]):
            shape = self.survey.polygon(item).difference(taken)
            taken = taken.union(shape)
            rows.append((item, shape.difference(out)))
        for item, shape in rows[::-1]:
            batch, tone = look[item["kind"]]
            if item["kind"] == "grass" and item.get("colour"):
                item = {**item, "colour": lawn(item["colour"])}
            for tint, piece in bands(shape, {**item, "colour": item.get("colour") or tone}):
                self.lay(ground, batch, piece, tint, item["kind"])
        room = cor.room()
        self.lay(ground, "runoff", room.difference(out).difference(taken), self.sheet["asphalt"], "asphalt")
        import groundwork
        groundwork.build(site, ground, shp.union_all([out, taken, room]))

    def lay(self, ground, batch, shape, tint, name):
        from trackside.ground import SIZE
        ground.area[name] = ground.area.get(name, 0)+drape(self.site, ground.batches[batch], shape, tint, .026, SIZE[batch])

    def kerbs(self, kit):
        """Cast units with their own profile, colours and stripe length."""
        cor, count = self.cor, 0
        shapes = dict(flat=((0, 0), (.06, 1), (.94, 1), (1, 0)), bevel=((0, 0), (.45, .55), (.92, 1), (1, .1)),
                      raised=((0, 0), (.22, .75), (.7, 1), (.95, .9), (1, 0)), stepped=((0, 0), (.08, .5), (.45, .55), (.5, 1), (.95, 1), (1, 0)),
                      sausage=((0, 0), (.12, .6), (.35, .96), (.65, .96), (.88, .6), (1, 0)))
        at = lambda s, a: np.interp(s % cor.length, cor.s, a)
        for item, (a, b, side, wide, high) in zip(self.survey.data["kerbs"], self.survey.line["kerbs"]):
            tones = item.get("colours") or self.sheet["kerb"]
            # Stripe zero: the colours run along the lap, side by side.
            along = item.get("stripe") == 0 and len(tones) > 1
            stripe = float(item.get("stripe") or 1.)
            prof = np.array(shapes[item["kind"]])
            if along:
                cut = np.unique(np.r_[prof[:, 0], np.arange(1, len(tones))/len(tones)])
                prof = np.column_stack((cut, np.interp(cut, *prof.T)))
            span = (b-a) % cor.length
            parts = max(1, math.ceil(stripe/.8))
            marks = np.arange(0, span+1e-6, stripe/parts)
            if len(marks) < 2:
                continue
            S = a+marks
            p = np.column_stack((at(S, cor.xy[:, 0]), at(S, cor.xy[:, 1])))
            n = np.column_stack((at(S, cor.n[:, 0]), at(S, cor.n[:, 1])))
            w = np.minimum(wide, np.maximum(.1, at(S, np.where(np.isfinite(cor.wall[side]), cor.wall[side], 9.))-.06))
            ramp = np.clip(np.minimum(marks, marks[-1]-marks)/1.6, .12, 1)
            off = at(S, cor.halves)[:, None]+w[:, None]*prof[None, :, 0]
            q = p[:, None]+side*n[:, None]*off[..., None]
            h = self.site.ground.upper(q.reshape(-1, 2)).reshape(off.shape)+.016+.014*(prof[:, 0] > 0)+high*ramp[:, None]*prof[None, :, 1]
            # Leave a flush join where the surveyed pit lane crosses the
            # striped edge. Keep kerbs on the far side of the junction.
            pit = self.site.pit
            cut = (shp.intersects_xy(pit.drive, q[..., 0], q[..., 1]).any(axis=1)
                   if pit else np.zeros(len(S), dtype=bool))
            for i in range(len(S)-1):
                if cut[i] or cut[i+1]:
                    continue
                for j in range(len(prof)-1):
                    tone = tones[min(len(tones)-1, int((prof[j, 0]+prof[j+1, 0])/2*len(tones)))] if along else tones[(i//parts) % len(tones)]
                    c = [(*q[r, m], h[r, m]) for r, m in ((i, j), (i, j+1), (i+1, j+1), (i+1, j))]
                    kit.kerb.quad(*(c if side < 0 else c[::-1]), tone)
            count += 1
        return count

    # -- furniture ---------------------------------------------------------
    def build(self, layer, stats):
        from trackside.kit import Kit
        from trackside.ground import Surfaces
        from trackside.tunnel import Tunnel
        site, sheet, cor = self.site, self.sheet, self.cor
        data = self.survey.data
        kit, ground, street = Kit(site, sheet), Surfaces(site, turf=True), furniture(site, sheet, cor)
        self.barriers(kit)
        self.surfaces(ground)
        kerbs = self.kerbs(kit)
        own = getattr(getattr(site, "city", None), "OWN", ())
        skip = lambda v: v["kind"] in own or v.get("name") in own
        tubes = []
        for item in data["structures"]:
            if skip(item):
                continue
            if item["kind"] == "gantry":
                p = np.mean(self.survey.points(item), 0)
                street.gantry(float(cor.s[cor.tree.query(p)[1]]))
            elif item["kind"] == "screen":
                street.screen(self.survey.points(item), self.survey.facing(item), item)
            elif item["kind"] == "tunnel" and (item.get("height") or 5) > 3:
                i = np.flatnonzero(shp.contains_xy(self.survey.polygon(item).buffer(.5), *cor.xy.T))
                if len(i) > 8:
                    tubes.append({**(item.get("tube") or {}), "from": float(cor.s[i[0]]), "to": float(cor.s[i[-1]]),
                                  "heightM": min(float(item.get("height") or 5.2), 5.6), "coverM": 3})
        out = []
        tunnel = Tunnel(site, {**sheet, "tunnels": tubes}, cor, street.lamp)
        street.count["tunnelM"] = tunnel.build()
        for spec in data["lights"]:
            if not skip(spec):
                street.row(spec, self.survey)
        street.marshals()
        street.plates()
        out += kit.finish(layer)+ground.finish(layer)+street.finish(layer)+tunnel.finish(layer)+self.relief.finish(layer)
        stats["trackside"] = dict(measured=data["edition"], barrierM={k: round(v) for k, v in kit.metres.items()},
            surfaceM2={k: round(v) for k, v in ground.area.items()}, kerbs=kerbs, reliefWalls=self.relief.count, **street.count)
        return out


def furniture(site, sheet, cor):
    from trackside.street import Street
    from trackside.kit import brick, Frame

    class Measured(Street):
        def __init__(self):
            super().__init__(site, sheet, cor)
            solid = [p for _, p in site.parts(("building", "grandstand"))]
            self.solid_tree = shp.STRtree(solid)
            self.keep = site.lane(.7)
            if site.pit:
                self.keep = self.keep.union(site.pit.drive.buffer(.3))
            shp.prepare(self.keep)
            self.count.update(screens=0)

        def spot(self, s, side, extra):
            i = int(round(s)) % len(cor.s)
            off = cor.wall[side][i]
            if not np.isfinite(off) or cor.shared[side][i] or cor.bridge[i] or off > REACH-2:
                return None
            p = cor.xy[i]+side*cor.n[i]*(cor.halves[i]+off+extra)
            body = shp.Point(p).buffer(.45)
            if self.keep.intersects(body) or len(self.solid_tree.query(body, predicate="intersects")):
                return None
            t = np.array([cor.n[i][1], -cor.n[i][0]])
            return i, p, t, -side*cor.n[i], float(site.ground.height(p[None])[0])

        def row(self, spec, survey):
            """Lamps of one measured run: from, to, side, pitch and offset."""
            q = survey.local(survey.ref.xy(np.array([spec["from"], spec["to"]]) % survey.ref.length, np.zeros(2)))
            a, b = cor.s[cor.tree.query(q)[1]]
            span = (b-a) % cor.length or cor.length
            sides = {"L": (-1,), "R": (1,)}.get(spec.get("side"), (-1, 1))
            pitch = max(6., float(spec.get("pitch") or 36))
            for k, s in enumerate(np.arange(0, span+.1, pitch)):
                for side in sides if spec.get("side") != "alternate" else (1 if k % 2 else -1,):
                    got = self.spot(a+s, side, max(.6, float(spec.get("off") or 1.1)))
                    if got:
                        self.mast(got, spec)

        def mast(self, got, spec):
            _, p, t, n, y = got
            pt = lambda d, h, u=0.: (*(p+n*d+t*u), y+h)
            high, kind = float(spec.get("height") or 9), spec["kind"]
            tone = spec.get("colour") or "#8d9496"
            if kind == "street":
                self.metal.beam(pt(0, -.2), pt(0, .9), .24, tone)
                self.metal.beam(pt(0, .9), pt(0, high), .13, tone)
                self.metal.beam(pt(0, high), pt(1.7, high+.35), .08, tone)
                self.metal.beam(pt(1.5, high+.3), pt(2.25, high+.36), .3, "#3c4143", .12, True)
                self.lamp.beam(pt(1.6, high+.235), pt(2.15, high+.28), .22, "#fff2cf", .02, True)
            else:
                heads = 6 if kind == "race" else 10 if kind == "mast" else 4
                if kind == "mast":
                    self.metal.beam(pt(0, -.4), pt(0, high*.5), .55, tone)
                    self.metal.beam(pt(0, high*.5), pt(0, high), .34, tone)
                else:
                    for u, d in ((-.35, 0), (.35, 0), (0, -.6)):
                        self.metal.beam(pt(d, -.4, u), pt(d, high, u*.8), .075, tone)
                    for j in range(int(high/1.6)):
                        for (u0, d0), (u1, d1) in (((-.35, 0), (.35, 0)), ((.35, 0), (0, -.6)), ((0, -.6), (-.35, 0))):
                            self.metal.beam(pt(d0, j*1.6, u0), pt(d1, j*1.6+1.6, u1), .035, tone)
                reach = .32*heads
                self.metal.beam(pt(.3, high, -reach), pt(.3, high, reach), .12, tone)
                for u in np.linspace(-reach+.15, reach-.15, heads):
                    self.metal.beam(pt(.42, high-.08, u), pt(.75, high-.42, u), .46, "#3b4043", .5, True)
                    self.lamp.beam(pt(.75, high-.42, u), pt(.78, high-.45, u), .4, "#fff6dc", .44, True)
            self.count["lamps"] += 1

        def screen(self, pts, look, item):
            """Video wall on a braced scaffold. Shows OverCut's own fascia."""
            c = pts.mean(0)
            if look is None:
                v = cor.xy[cor.tree.query(c)[1]]-c
                look = v/max(1e-6, np.linalg.norm(v))
            t = np.array([-look[1], look[0]])
            wide = float(np.ptp(pts@t).clip(4, 16))
            high = float(item.get("height") or 8)
            tall = min(high-1.6, wide*.58)
            y = float(site.ground.height(c[None])[0])
            fr = Frame([c-t*wide/2, c+t*wide/2], [y, y], 1)
            m = fr.module(0, fr.length)
            sign = 1 if np.dot(np.subtract(m(.5, 1, 0)[:2], m(.5, 0, 0)[:2]), look) > 0 else -1
            for u in np.linspace(.04, .96, 4):
                self.metal.beam(m(u, -.4*sign, -.4), m(u, -.4*sign, high), .1, "#8d9496")
                self.metal.beam(m(u, -2.2*sign, -.3), m(u, -.4*sign, high*.8), .08, "#8d9496")
            lo, hi = sorted((-.25*sign, .1*sign))
            brick(self.solid, m, 0, 1, lo, hi, high-tall, high, "#14181d")
            d = .13*sign
            q = [m(.02, d, high-tall+.15), m(.02, d, high-.15), m(.98, d, high-.15), m(.98, d, high-tall+.15)]
            uv = [(0, .748), (0, .502), (1, .502), (1, .748)]
            a, b, e = np.array(q[0]), np.array(q[1]), np.array(q[3])
            left = np.dot((e-a)[:2], [-look[1], look[0]])
            self.sign.quad(*q, "#c9d3df", uv if left < 0 else [(1-u, v) for u, v in uv])
            self.count["screens"] += 1

    return Measured()


def pit_record(site):
    """Service road of the sheet, for pit/registry.py."""
    s = survey(site)
    pit = s.data["pit"]
    plan = pit.get("xy") or pit.get("laneXY") or []
    if not pit or max(len(plan), len(pit.get("lane") or [])) < 4:
        return None
    lane = s.local(np.array(plan, float) if len(plan) > 3 else s.ref.xy(*np.array(pit["lane"], float).T))
    out = dict(revision=site.site["revision"], sources=["fieldwork/"+str(site.id)], points=lane.tolist(), measured=True,
               side=1 if pit["side"] == "R" else -1)
    g = pit.get("garages") or {}
    if g.get("from") is not None and g.get("to") is not None:
        out["garages"] = s.local(s.ref.xy(np.array([g["from"], g["to"]]) % s.ref.length, np.full(2, float(g.get("d") or 0)))).tolist()
    return out
