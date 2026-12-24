"""RF-3D-02/03 RNF-02/03 SRS §7.2. The city floor around a street course.

An aerial picture has 0,5 to 8 m per pixel: enough from the helicopter, a
blur from the cockpit. Within REACH of the lap the floor is therefore drawn
from the mapped streets, pavements and lawns with repeating materials. Land
without a mapped cover takes the class and tone seen in the picture. The
picture itself is kept beyond, with its exposure and shadows levelled.
"""
from atlasgeo import np, cv, shp, polygons, math

REACH = 45.
WIDE = {"road": 7., "service": 4.5, "path": 2.2}
TONE = {"asphalt": "#66676a", "parking": "#727376", "paving": "#a9a49a", "paved": "#aba69c", "grass": "#64794a",
        "wood": "#566842", "sand": "#cdbb94", "hard": "#96928a"}
DRY = {"desert": "#b9a78a"}


def level(image, coarse=False):
    """Even out burnt concrete and baked shadows; hue is left alone."""
    f = image.astype("f4")
    lum = f@np.array([.114, .587, .299], "f4")
    broad = cv.GaussianBlur(lum, (0, 0), 6 if not coarse else 1)
    dark = np.clip((62-broad)/45, 0, 1)
    want = lum*(1+.75*dark)
    want = np.where(want > 118, 118+(want-118)*.42, want)
    return np.clip(f*(want/np.maximum(lum, 1))[..., None], 0, 255).astype("u1")


def clean(shape):
    """Areas only, on a 5 mm grid; outlines traced twice otherwise clash."""
    flat = shp.set_precision(shp.make_valid(shape), .005)
    parts = [p for p in polygons(shp.make_valid(flat)) if p.area > .01]
    return shp.MultiPolygon(parts) if parts else shp.Polygon()


def _lines(site, f):
    p = np.asarray(f["points"], float)
    if len(p) < 2:
        return None
    return shp.LineString(p).buffer((f.get("width") or WIDE[f["kind"]])/2, cap_style="flat", join_style="round", quad_segs=3)


def covers(site, near):
    """Mapped cover in drawing order: later classes lie on top."""
    rows = {k: [] for k in ("wood", "grass", "sand", "parking", "paving", "service", "walk", "road")}
    for f in site.context["features"]:
        kind, sub = f["kind"], f.get("sub") or ""
        if kind in ("grass", "wood", "sand", "parking", "paved"):
            if len(f["points"]) < 3 or sub in ("pier", "platform"):
                continue
            g = shp.make_valid(shp.Polygon(f["points"], [h for h in f.get("holes") or [] if len(h) > 2]))
            rows["paving" if kind == "paved" else kind].append(g)
        elif kind in WIDE and not f.get("tunnel") and not f.get("bridge"):
            g = _lines(site, f)
            if g is None:
                continue
            if kind == "path":
                if sub != "platform":
                    rows["walk"].append(g)
            else:
                rows[kind].append(g)
                if kind == "road":
                    # A city street has its pavement on both hands.
                    rows["walk"].append(g.buffer(2.1, quad_segs=2))
    return {k: clean(shp.intersection(clean(shp.union_all([clean(g) for g in v if g.intersects(near)], grid_size=.005)), near, grid_size=.005)) if v else shp.Polygon() for k, v in rows.items()}


def seen(site, area):
    """Lawn and pavement tones read from the picture, 1 m cells."""
    x0, z0, x1, z1 = area.bounds
    n, m = math.ceil(x1-x0), math.ceil(z1-z0)
    X, Z = np.meshgrid(x0+np.arange(n)+.5, z0+np.arange(m)+.5)
    img = level(cv.imread(str(site.path/"ortho.png")))
    uv = site.uv(np.column_stack((X.ravel(), Z.ravel())))*len(img)-.5
    px = cv.remap(img, uv.astype("f4").reshape(m, n, 2), None, cv.INTER_AREA).astype("f4")
    px = cv.GaussianBlur(cv.medianBlur(px.astype("u1"), 5), (0, 0), 1.6).astype("f4")
    b, g, r = px[..., 0], px[..., 1], px[..., 2]
    lum = (r+g+b)/3
    green = (2*g-r-b > 9) & (g >= r-3)
    soil = ~green & (r-b > 26)
    out = []
    for name, mask, cuts in (("turf", green, (78, 100)), ("runoff", soil, (110,)), ("runoff", ~green & ~soil, (100,))):
        mask = cv.morphologyEx(mask.astype("u1"), cv.MORPH_OPEN, np.ones((3, 3), "u1")) if name == "turf" else mask.astype("u1")
        for lo, hi in zip((-1, *cuts), (*cuts, 999)):
            sel = (mask > 0) & (lum > lo) & (lum <= hi)
            sel = cv.morphologyEx(cv.morphologyEx(sel.astype("u1"), cv.MORPH_CLOSE, np.ones((9, 9), "u1")), cv.MORPH_OPEN, np.ones((9, 9), "u1"))
            if sel.sum() < 30:
                continue
            rgb = np.median(px[sel > 0], axis=0)[::-1]
            base = np.array((95, 122, 64) if name == "turf" else rgb*.35+rgb.mean()*.65)
            tone = np.clip(rgb*.55+base*.45, 48, 178).astype(int)
            rings, tree = cv.findContours(cv.resize(sel, None, fx=2, fy=2, interpolation=cv.INTER_NEAREST), cv.RETR_CCOMP, cv.CHAIN_APPROX_SIMPLE)
            cells = []
            for i, ring in enumerate(rings):
                if tree[0][i][3] >= 0 or len(ring) < 3 or cv.contourArea(ring) < 240:
                    continue
                holes, j = [], tree[0][i][2]
                while j >= 0:
                    if len(rings[j]) > 3 and cv.contourArea(rings[j]) > 160:
                        holes.append(rings[j][:, 0]/2+[x0, z0])
                    j = tree[0][j][0]
                cells.append(shp.make_valid(shp.Polygon(ring[:, 0]/2+[x0, z0], holes)).simplify(.7))
            if cells:
                out.append((name, "#%02x%02x%02x" % tuple(tone), shp.union_all(cells).buffer(.5, quad_segs=1)))
    return out


def build(site, ground, taken):
    """Lay the floor of the city, from the barriers out to REACH."""
    from trackside.ground import SIZE
    from measured import drape
    near = site.lane(REACH)
    solid = [p for _, p in site.parts(("building", "grandstand"))]
    # Leave a hair under each facade, never a gap.
    block = shp.union_all([p.buffer(-.4) for p in solid if p.intersects(near)]+[p.buffer(.3) for p in site.ground.ponds]+
                          [shp.make_valid(shp.Polygon(f["points"], f.get("holes"))) for f in site.context["features"]
                           if f["kind"] == "water" and len(f["points"]) > 2])
    room = near
    for cut in (taken.buffer(.02), block):
        room = clean(shp.difference(clean(room), clean(cut), grid_size=.005))
    room = clean(shp.intersection(room, site.window, grid_size=.005))
    c = covers(site, near)
    order = [("road", "runoff", TONE["asphalt"]), ("walk", "paving", TONE["paving"]), ("service", "runoff", "#707174"),
             ("parking", "runoff", TONE["parking"]), ("paving", "paving", TONE["paved"]), ("sand", "gravel", TONE["sand"]),
             ("grass", "turf", TONE["grass"]), ("wood", "turf", TONE["wood"])]
    rows = []
    for key, batch, tone in order:
        shape = clean(shp.intersection(room, clean(c[key]), grid_size=.005))
        room = clean(shp.difference(room, shape, grid_size=.005))
        rows.append((batch, tone, shape))
    if not room.is_empty:
        fine = site.ortho["size"]/site.ortho["width"] < 2
        for batch, tone, shape in seen(site, room) if fine else ():
            piece = clean(shp.intersection(room, clean(shape), grid_size=.005))
            room = clean(shp.difference(room, piece, grid_size=.005))
            rows.append((batch, tone, piece))
        rows.append(("paving" if not fine else "runoff", DRY.get(site.site["landscape"], TONE["hard"]), room))
    step = 2. if np.ptp(site.frames[:, 2]) > 25 else 3.
    for batch, tone, shape in rows:
        shape = shp.MultiPolygon([p for p in polygons(shape) if p.area > .5])
        if not shape.is_empty:
            ground.area["city"] = ground.area.get("city", 0)+drape(site, ground.batches[batch], shape, tone, .035, SIZE[batch], step=step)


def picture(site, image):
    """The floor seen from above: levelled, with crisp mapped streets."""
    side, scale = len(image), len(image)/site.size
    coarse = site.ortho["size"]/site.ortho["width"] > 3
    out = level(image, coarse)
    px = lambda p: np.rint((site.uv(np.asarray(p))*side-.5)*16).astype("i4")
    bgr = lambda t: tuple(int(t[k:k+2], 16) for k in (5, 3, 1))
    c = covers(site, site.window)
    cover = out.copy()
    if coarse:
        # Ten metre pixels carry the tone of a block, not its shape.
        cover = np.clip(cover*.45+np.array(bgr(DRY.get(site.site["landscape"], TONE["hard"])))*.55, 0, 255).astype("u1")
    names = (("wood", "wood"), ("grass", "grass"), ("sand", "sand"), ("parking", "parking"), ("paving", "paved"),
             ("service", "parking"), ("walk", "paving"), ("road", "asphalt"))
    for key, tone in names:
        for p in polygons(c[key]):
            cv.fillPoly(cover, [px(p.exterior.coords)]+[px(h.coords) for h in p.interiors], bgr(TONE[tone]), cv.LINE_AA, 4)
    share = .9 if coarse else .45
    return cv.addWeighted(cover, share, out, 1-share, 0)


def clear_trees(site, trees):
    """No trunk stands on the course, a run-off or a measured facility."""
    if not trees:
        return trees
    import measured
    s = measured.survey(site)
    hard = [s.polygon(v).buffer(1.2) for v in s.data["surfaces"] if v["kind"] in ("asphalt", "paint", "concrete", "gravel", "sand")]
    hard += [s.polygon(v).buffer(.8) for v in s.data["structures"] if v["kind"] not in ("crane", "screen", "gantry") and len(s.points(v)) > 2]
    lines = [shp.LineString(s.points(w)) for w in s.data["walls"] if w["kind"] not in ("none", "building")]
    hard += [w.buffer(1.4) for w in lines]
    # Between the paint and the first barrier on each hand.
    f, tree = site.ribbons, shp.STRtree(lines)
    n = f[:, 3:5]/np.linalg.norm(f[:, 3:5], axis=1)[:, None]
    for side in (-1, 1):
        a = f[:, :2]+side*n*f[:, 10:11]
        rays = shp.linestrings(np.stack((a, a+side*n*40), 1))
        reach = np.full(len(a), 3.)
        i, j = tree.query(rays, predicate="intersects")
        d = shp.distance(shp.points(a[i]), shp.intersection(rays[i], np.asarray(lines, dtype=object)[j]))
        got = np.full(len(a), np.inf)
        np.minimum.at(got, i, d)
        reach = np.where(np.isfinite(got), got, reach)
        b = a+side*n*reach[:, None]
        hard += list(shp.make_valid(shp.polygons(np.stack((a[:-1], a[1:], b[1:], b[:-1]), 1))))
    zone = shp.union_all([shp.make_valid(h) for h in hard])
    shp.prepare(zone)
    x, z = np.array([t[:2] for t in trees]).T
    return [t for t, hit in zip(trees, shp.intersects_xy(zone, x, z)) if not hit]
