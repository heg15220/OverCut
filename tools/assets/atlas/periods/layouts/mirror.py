"""RF-CAR-02 RF-3D-02/03 RNF-05/07 SRS §6.1 §7.2. Build the former layouts of a venue.

Each layout gets a working tree of its own under .cache/atlas-mirror/<id>, with
the code and the surveys of the present venue as links. There it is built
under the number of that venue, so every rule, landmark and measurement of the
site applies. Only what the period changes is written again:

    axis, start line, catalogue row and pit road
    aerial picture      road that did not exist yet is covered with the ground beside it
    mapped features     later buildings, walls and roads on the old course are taken away
    street sheets       stations moved to the old lap, walls added along the old streets

    python periods/layouts/mirror.py [--to blend] [--jobs 3] [--compile] id ...
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ATLAS = HERE.parents[1]
sys.path[:0] = [str(ATLAS), str(HERE), str(ATLAS/"fieldwork")]
import numpy as np
import atlasgeo
from atlasgeo import CACHE, Venue, cv, load, polygons, shp
from scipy import ndimage
from scipy.spatial import cKDTree

REPO = ATLAS.parents[2]
ROOT = CACHE/"atlas-mirror"
# Caches with one file (or folder) per venue. Anything else is shared.
OWN = ["atlas-ortho", "atlas-context", "atlas-lidar", "atlas-edges", "atlas-distance", "atlas-hydro",
       "atlas-skyline", "atlas-canopy", "atlas-ept"]
SHARED = ["atlas", "atlas-libs", "atlas-models", "atlas-elevation", "atlas-landmarks", "atlas-city", "atlas-js", "ktx", "atlas-python",
          "fonts", "atlas-ortho-libs", "atlas-cnig", "atlas-pmsp", "atlas-canada", "atlas-kartverket", "atlas-tz", "atlas-grid", "atlas-civil", "atlas-traces", "atlas-telemetry", "atlas-fieldwork"]
AREAS = {"building", "grandstand", "canopy", "grass", "water", "parking", "paved", "wood", "sand"}
SOLID = {"building", "grandstand", "canopy"}
FENCES = {"barrier", "wall", "fence", "guardrail", "hedge"}
SPEC = load(HERE/"variants.json")
NODE = shutil.which("node")


PALETTE = ATLAS.parents[2]/"overcut/frontend/src/modules/overcutManager/data/balance/atlas-kerbs.json"

def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.unlink(missing_ok=True)            # never through a link into the original
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def link(src, dst):
    dst.parent.mkdir(parents=True, exist_ok=True)
    if dst.exists():
        if os.path.samefile(src, dst):
            return
        dst.unlink()
    os.link(src, dst)


def junction(src, dst):
    if not dst.exists() and src.exists():
        dst.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["cmd", "/c", "mklink", "/J", str(dst), str(src)], check=True, stdout=subprocess.DEVNULL)


def survey(base):
    """Caches of the venue, or of its wider window (window.py)."""
    wide = CACHE/f"atlas-wide/{base}/tools/assets/.cache"
    return wide if wide.is_dir() else CACHE


GUARD = threading.Lock()


def present(base):
    """The present course as read from those caches."""
    with GUARD:
        kept = atlasgeo.CACHE, atlasgeo.STAGE
        atlasgeo.CACHE = survey(base)
        atlasgeo.STAGE = atlasgeo.CACHE/"atlas-stage"
        try:
            return Venue(base, False)
        finally:
            atlasgeo.CACHE, atlasgeo.STAGE = kept


def tree(row):
    """Links to the code and to the surveys of the venue."""
    top = ROOT/str(row["id"])
    home = top/"tools/assets"
    junction(REPO/"overcut", top/"overcut")
    for f in ATLAS.parent.glob("*.*"):
        if f.is_file():
            link(f, home/f.name)
    for base, folders, names in os.walk(ATLAS):
        folders[:] = [d for d in folders if d not in ("node_modules", "__pycache__", "layouts")]
        for n in names:
            link(Path(base)/n, home/"atlas"/Path(base).relative_to(ATLAS)/n)
    junction(ATLAS/"context/node_modules", home/"atlas/context/node_modules")
    for name in SHARED:
        junction(CACHE/name, home/".cache"/name)
    source = survey(row["base"])
    for name in OWN:
        if source != CACHE and name == "atlas-edges" and not (source/name).is_dir():
            continue
        for f in [*(source/name).glob(f"{row['base']}.*"), *(source/name).glob(f"{row['base']}-*")]:
            if f.is_file():
                link(f, home/".cache"/name/f.name)
        folder = source/name/str(row["base"])
        if folder.is_dir():
            for f in folder.rglob("*"):
                if f.is_file():
                    link(f, home/".cache"/name/str(row["base"])/f.relative_to(folder))
    return home


class Change:
    """What moved, in metres of the venue."""
    def __init__(self, row):
        self.row = row
        self.base = present(row["base"])
        self.trace = next(t for t in load(ATLAS/"traces/periods.json") if t["id"] == row["id"])
        self.path = self.base.local(np.array(self.trace["points"]))
        self.halves = np.array(self.trace.get("halves") or [row.get("half", self.base.width/2)]*len(self.path))
        if row.get("reverse"):               # the period ran the other way round (Indianapolis road course)
            self.path, self.halves = self.path[::-1], self.halves[::-1]
        self.start = np.array(row["start"], float) if "start" in row else self.base.frames[0, :2]
        if "startAt" in row:                # lap metres of the present course
            f = self.base.frames
            self.start = np.array([np.interp(row["startAt"] % f[-1, 9], f[:, 9], f[:, k]) for k in (0, 1)])
        if "startOf" in row:
            other = Venue(row["startOf"], False)
            self.start = self.base.local(other.geographic(other.frames[0, :2]))
        # Survey sheets of street courses count from the line itself.
        k = int(cKDTree(self.path).query(self.start)[1])
        ahead = self.path[(k+1) % len(self.path)]-self.path[k]
        if (self.start-self.path[k]) @ ahead > 0:
            k += 1
        self.path, self.halves = np.roll(self.path, -k, 0), np.roll(self.halves, -k)
        gap = np.linalg.norm(self.path[0]-self.start)
        if .4 < gap < 4:
            a, b = self.path[-1], self.path[0]
            t = np.clip((self.start-a) @ (b-a)/((b-a) @ (b-a)), .2, .8)
            self.path = np.vstack((a+(b-a)*t, self.path))
            self.halves = np.r_[self.halves[0], self.halves]
        self.line = shp.LineString(np.vstack((self.path, self.path[:1])))
        self.half = row.get("half", self.base.width/2)
        now = self.base.frames[:-1, :2]
        near = lambda g, p: cKDTree(shp.get_coordinates(g.segmentize(1.))).query(p)[0]
        self.new = self.strands(self.path, near(self.base.track, self.path) > 5)
        self.gone = self.strands(now, near(self.line, now) > 5)

    @staticmethod
    def strands(p, mask):
        n = len(p)
        if mask.all():
            return shp.LineString(np.vstack((p, p[:1])))
        k = int(np.flatnonzero(~mask)[0])
        out, run = [], []
        for i in range(k, k+n+1):
            if mask[i % n]:
                run.append(p[i % n])
            else:
                if len(run) > 1:
                    out.append(shp.LineString(run))
                run = []
        return shp.MultiLineString(out)


def patch(img, mask, blocked, soft):
    """Cover the mask with the ground beside it: mirror it over the nearest edge."""
    out = img.copy()
    avoid = mask | blocked
    where = ndimage.distance_transform_edt(avoid, return_distances=False, return_indices=True)
    ys, xs = np.nonzero(mask)
    ey, ex = where[:, ys, xs]
    H, W = mask.shape
    left = np.ones(len(ys), bool)
    for reach in (1., .6, .3, 1.7):
        sy = np.clip(np.round(ey+(ey-ys)*reach), 0, H-1).astype(int)
        sx = np.clip(np.round(ex+(ex-xs)*reach), 0, W-1).astype(int)
        ok = left & ~avoid[sy, sx]
        out[ys[ok], xs[ok]] = img[sy[ok], sx[ok]]
        left &= ~ok
    out[ys[left], xs[left]] = img[ey[left], ex[left]]
    # Fade the seam and even out the tone, keeping the grain.
    near = ndimage.gaussian_filter(mask.astype("f4"), soft)[..., None]
    low = np.dstack([ndimage.gaussian_filter(out[..., c].astype("f4"), soft*1.5) for c in range(3)])
    edge = 4*near*(1-near)*.45
    return np.clip(out*(1-edge)+low*edge, 0, 255).astype("u1")


def raster(areas, to_px, shape):
    m = np.zeros(shape, "u1")
    for g in areas:
        for poly in polygons(g):
            cv.fillPoly(m, [np.round(to_px(np.array(r.coords))*16).astype("i4") for r in (poly.exterior, *poly.interiors)], 1, cv.LINE_8, 4)
    return m.astype(bool)


def solid_left(ch):
    """Road that stays, with its verge."""
    return shp.union_all([ch.line.buffer(ch.half+14)])


def fade_paint(img, area):
    """Coloured run-off paint is recent: leave its bare asphalt."""
    hsv = cv.cvtColor(img, cv.COLOR_BGR2HSV)
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    paint = ((h < 7) | (h > 168)) & (s > 62) & (v > 90) | (h > 64) & (h < 128) & (s > 58) & (v > 95) | (h > 21) & (h < 32) & (s > 165) & (v > 190)
    k = np.ones((3, 3), "u1")
    m = cv.morphologyEx(cv.morphologyEx((paint & area).astype("u1"), cv.MORPH_OPEN, k), cv.MORPH_DILATE, k, iterations=2) > 0
    grey = np.clip(img.mean(-1)*.35+82, 0, 200)
    out = img.copy()
    out[m] = (grey[m][:, None]*(.97, 1., 1.02)).astype("u1")
    return out


def cleared(ch):
    """Ground whose later use is taken away: grounds inside the old lap, another course."""
    row, out = ch.row, []
    if row.get("clear") == "loop":
        inside = shp.make_valid(shp.Polygon(ch.path)).difference(shp.make_valid(shp.Polygon(ch.base.frames[:, :2])).buffer(45))
        out.append(inside.buffer(-8))
    elif row.get("clear"):
        out += [shp.Polygon(p) for p in row["clear"]]
    if "clearOf" in row:
        base, reach = row["clearOf"]
        other = Venue(base, False)
        out.append(shp.LineString(ch.base.local(other.geographic(other.frames[:, :2]))).buffer(reach))
    return shp.union_all(out).difference(ch.line.buffer(ch.half+14)) if out else shp.Polygon()


def quilt(ch, area, img):
    """Open ground of the venue laid over a large cleared area, in picture cells."""
    v = ch.base
    n = v.ortho["width"]
    cell = v.ortho["size"]/n
    px = lambda p: v.project(p)*n-.5
    ends = px(np.array(area.bounds).reshape(2, 2))
    x0, y0 = np.clip(np.floor(ends.min(0))-20, 0, n).astype(int)
    x1, y1 = np.clip(np.ceil(ends.max(0))+20, 0, n).astype(int)
    busy = [v.track.buffer(ch.half+22), ch.line.buffer(ch.half+16)]
    for f in v.context["features"]:
        p = np.array(f["points"])[:, :2]
        if f["kind"] in ("grass", "sand", "barrier", "tree") or len(p) < 2:
            continue
        area_like = f["kind"] in AREAS and len(p) > 2
        busy.append(shp.make_valid(shp.Polygon(p)) if area_like else shp.LineString(p).buffer(6))
    taken = raster(busy, px, (n, n))
    side = int(round(84/cell))
    free = cv.boxFilter(taken.astype("f4"), -1, (side, side)) < .004
    hsv = cv.cvtColor(img, cv.COLOR_BGR2HSV).astype("f4")
    green = ((hsv[..., 0] > 18) & (hsv[..., 0] < 75) & (hsv[..., 1] > 28) & (hsv[..., 2] > 55)).astype("f4")
    grey = cv.GaussianBlur(cv.cvtColor(img, cv.COLOR_BGR2GRAY).astype("f4"), (0, 0), 6/cell)
    mean = cv.boxFilter(grey, -1, (side, side))
    rough = np.sqrt(np.maximum(0, cv.boxFilter(grey*grey, -1, (side, side))-mean**2))
    away = shp.box(v.x+60, v.z+60, v.x+v.size-60, v.z+v.size-60)
    score = cv.boxFilter(green, -1, (side, side))-rough/40
    score[~(free & raster([away], px, (n, n)))] = -9
    picks = []
    for _ in range(5):
        y, x = np.unravel_index(score.argmax(), score.shape)
        if score[y, x] < -1:
            break
        picks.append(img[y-side//2:y+side//2, x-side//2:x+side//2].astype("f4"))
        score[max(0, y-side):y+side, max(0, x-side):x+side] = -9
    if not picks:
        raise ValueError(f"{ch.row['id']}: no open ground to copy")
    # One light over all the samples, or the seams would show.
    tone = np.mean([q.mean((0, 1)) for q in picks], 0)
    picks = [q-q.mean((0, 1))+tone for q in picks]
    rng = np.random.default_rng(ch.row["id"])
    s = int(side*.7)
    w = np.hanning(s+2)[1:-1]**.35
    w = np.outer(w, w)[..., None].astype("f4")
    out, sum_ = np.zeros((y1-y0+2*s, x1-x0+2*s, 3), "f4"), np.full((y1-y0+2*s, x1-x0+2*s, 1), 1e-4, "f4")
    for y in range(0, y1-y0+s, int(s*.78)):
        for x in range(0, x1-x0+s, int(s*.78)):
            q = picks[rng.integers(len(picks))]
            a, b = rng.integers(0, q.shape[0]-s+1), rng.integers(0, q.shape[1]-s+1)
            q = q[a:a+s, b:b+s]
            q = q[::-1] if rng.integers(2) else q
            q = q.transpose(1, 0, 2) if rng.integers(2) else q
            out[y:y+s, x:x+s] += q*w
            sum_[y:y+s, x:x+s] += w
    out = (out/sum_)[s//2:s//2+y1-y0, s//2:s//2+x1-x0]
    return np.clip(out, 0, 255), np.array([x0, y0])


def pictures(ch, home):
    """Aerial picture and its detail tiles without the later road."""
    v, row, i = ch.base, ch.row, ch.row["base"]
    keep = ch.line.buffer(ch.half+1.5)
    wipe = shp.union_all([ch.gone.buffer(ch.half+row.get("wipeM", 11)), cleared(ch)]).difference(keep)
    # Do not mirror roofs or the remaining road into a field.
    solid = shp.union_all([shp.make_valid(shp.Polygon(f["points"])) for f in v.context["features"]
                           if f["kind"] in SOLID | {"water"} and len(f["points"]) > 2])
    block = shp.union_all([solid.buffer(2), v.track.buffer(ch.half+2), keep])

    paints = v.track.buffer(ch.half+48).difference(solid.buffer(3)) if row["from"] < 2006 and v.ortho["size"]/v.ortho["width"] < 2 else shp.Polygon()
    if wipe.is_empty and paints.is_empty:
        return
    everything = shp.union_all([wipe, paints])
    large = cleared(ch).difference(solid_left(ch)).buffer(0)
    lawn, corner = quilt(ch, large, cv.imread(str(v.photo))) if not large.is_empty else (None, None)

    def paint(src, dst, size, shift, total):
        px = lambda p: v.project(p)*total-shift-.5
        ends = px(np.array(everything.bounds).reshape(2, 2))
        x0, y0 = np.clip(np.floor(ends.min(0))-90, 0, size).astype(int)
        x1, y1 = np.clip(np.ceil(ends.max(0))+90, 0, size).astype(int)
        if x1-x0 < 4 or y1-y0 < 4:
            return
        local = lambda p: px(p)-(x0, y0)
        m, near = raster([wipe], local, (y1-y0, x1-x0)), raster([paints], local, (y1-y0, x1-x0))
        if not m.any() and not near.any():
            return
        img = cv.imread(str(src))
        part = img[y0:y1, x0:x1]
        if near.any():
            part = fade_paint(part, near)
        if m.any():
            part = patch(part, m, raster([block], local, m.shape), max(1., 1.6*total/v.ortho["size"]))
        if lawn is not None:
            soft = raster([large], local, m.shape).astype("f4")
            if soft.any():
                k = total/v.ortho["width"]      # cells of this picture per cell of the venue's
                soft = cv.GaussianBlur(soft, (0, 0), 3*total/v.ortho["size"])[..., None]
                gx, gy = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
                lay = cv.remap(lawn.astype("f4"), ((gx+shift[0]+.5)/k-.5-corner[0]).astype("f4"), ((gy+shift[1]+.5)/k-.5-corner[1]).astype("f4"),
                               cv.INTER_CUBIC, borderMode=cv.BORDER_REFLECT)
                part = np.clip(part*(1-soft)+lay*soft, 0, 255).astype("u1")
        img[y0:y1, x0:x1] = part
        dst.unlink(missing_ok=True)
        cv.imwrite(str(dst), img, [cv.IMWRITE_JPEG_QUALITY, 93])

    n = v.ortho["width"]
    paint(v.photo, home/f".cache/atlas-ortho/{i}.jpg", n, np.zeros(2), n)
    index = survey(i)/f"atlas-edges/{i}/index.json"
    if index.exists():
        m = load(index)
        for t in m["entries"]:
            paint(index.parent/t["file"], home/f".cache/atlas-edges/{i}/{t['file']}", m["size"],
                  np.array([t["col"], t["row"]])*m["size"], m["n"]*m["size"])


def features(ch, home):
    """Mapped surroundings with the old course clear of later things."""
    row = ch.row
    file = f".cache/atlas-context/{row['base']}.json"
    ctx = load(survey(row["base"])/f"atlas-context/{row['base']}.json")
    lane, tight = ch.new.buffer(ch.half+7), ch.new.buffer(ch.half+2.6)
    left = ch.gone.buffer(ch.half+22).difference(ch.line.buffer(ch.half+14))
    apron = shp.union_all([tight, ch.gone.buffer(ch.half+14).difference(ch.line.buffer(ch.half+2))])
    clear = cleared(ch)
    cuts = {"fence": shp.union_all([tight, left, clear]), "paved": apron, "area": lane, "way": shp.union_all([tight, clear])}
    for g in (lane, clear, *cuts.values()):
        shp.prepare(g)
    out, dropped = [], {}
    for f in ctx["features"]:
        kind, pts = f["kind"], f["points"]
        g = shp.make_valid(shp.Polygon(pts, f.get("holes"))) if kind in AREAS and len(pts) > 2 else \
            shp.LineString(pts) if len(pts) > 1 else shp.Point(pts[0])
        if kind in SOLID:
            c = g.centroid
            yard = row.get("clear") == "loop" and shp.Polygon(ch.path).buffer(0).contains(c) and ch.base.track.distance(c) > 45
            if not (g.intersects(lane) or clear.intersects(c) or yard or
                    kind == "grandstand" and ch.gone.distance(c) < 45 and ch.line.distance(c) > 80):
                out.append(f)
                continue
            rest = None
        else:
            cut = cuts["fence" if kind in FENCES else "paved" if kind == "paved" else "area" if kind in AREAS else "way"]
            if not g.intersects(cut):
                out.append(f)
                continue
            rest = None if g.geom_type == "Point" else g.difference(cut)
        dropped[kind] = dropped.get(kind, 0)+1
        if rest is None:
            continue
        same = {k: x for k, x in f.items() if k not in ("points", "holes")}
        for part in getattr(rest, "geoms", [rest]):
            if kind in AREAS and part.geom_type == "Polygon" and part.area > 6:
                holes = [np.round(np.array(r.coords)[:-1], 2).tolist() for r in part.interiors]
                out.append({**same, "points": np.round(np.array(part.exterior.coords)[:-1], 2).tolist(), **({"holes": holes} if holes else {})})
            elif kind not in AREAS and part.geom_type == "LineString" and part.length > 3:
                out.append({**same, "points": np.round(np.array(part.coords), 2).tolist()})
    ctx["features"] = out
    ctx["period"] = {"layout": row["layout"], "changed": dropped}
    write(home/file, ctx)
    return dropped


def walls(ch, home):
    """Measured walls of the venue, without those of the later road."""
    i = str(ch.row["base"])
    off = shp.union_all([ch.new.buffer(ch.half+1.2), ch.gone.buffer(ch.half+26).difference(ch.line.buffer(ch.half+12)), cleared(ch)])
    road = ch.line.buffer(ch.half)

    def stays(w):
        g = shp.LineString(w["points"])
        return g.length and g.intersection(off).length < .3*g.length and not g.intersects(road)
    laser = load(ATLAS/"trackside/laser_walls.json").get(i)
    write(home/"atlas/trackside/laser_walls.json", {i: {**laser, "walls": [w for w in laser["walls"] if stays(w)]}} if laser else {})
    write(home/"atlas/trackside/wall_review.json", {"venues": {}})


def street(ch, home):
    """Survey sheet of a street course carried over to the old lap."""
    from base import Ref
    v, row, path = ch.base, ch.row, ch.path
    i = row["base"]
    line, sheet = load(ATLAS/f"fieldwork/line/{i}.json"), load(ATLAS/f"fieldwork/{i}/sheet.json")
    ref = Ref(i)
    there = lambda xy: v.local(ref.lonlat(xy))
    back = lambda xz: np.round(ref.local(v.geographic(np.asarray(xz))), 2).tolist()
    ring = lambda p: np.vstack((p, p[:1]))
    marks = lambda p: np.r_[0, np.cumsum(np.linalg.norm(np.diff(ring(p), axis=0), axis=1))]
    s, kd = marks(path), cKDTree(path)
    old = v.local(np.array(line["points"]))
    ol = marks(old)

    def carry(station):
        x = [np.interp(station % ol[-1], ol, ring(old)[:, k]) for k in (0, 1)]
        d, j = kd.query(x)
        return round(float(s[j]), 1) if d < 6 else None

    def spans(items):
        """Lap stations of kerbs and covered roads; None where the road changed."""
        out = []
        for a, b, *rest in items:
            p, q = carry(a), carry(b)
            fits = p is not None and q is not None and abs((q-p) % s[-1]-(b-a) % ol[-1]) < 14
            out.append([p, q, *rest] if fits else None)
        return out

    kerbs = spans(line["kerbs"])
    halves = ch.halves
    line.update(points=v.geographic(path).round(8).tolist(), halves=halves.round(3).tolist(), lapM=round(float(s[-1]), 2),
                kerbs=[k for k in kerbs if k], covered=[k for k in spans(line["covered"]) if k])
    sheet["kerbs"] = [k for k, ok in zip(sheet["kerbs"], kerbs) if ok]
    # Same places, with the paint seen in photographs of this layout. None of it where they show bare road.
    look = load(ATLAS/"trackside/kerb_sheets.json").get(str(row["id"]))
    paint = load(PALETTE)["venues"].get(str(row["id"])) if look else None
    if paint:
        tones = ["#%02x%02x%02x" % tuple(c) for c in paint["stripes"]]
        sheet["kerbs"] = [{**k, "colours": tones, "stripe": look.get("blockM", 1.2), "conf": paint["confidence"]} for k in sheet["kerbs"]]
    elif look:
        sheet["kerbs"], line["kerbs"] = [], []
    tight = ch.new.buffer(ch.half+1.)
    left = ch.gone.buffer(ch.half+9).difference(ch.line.buffer(ch.half+4))
    off = shp.union_all([tight, left])
    lit = []
    for spec in sheet["lights"]:
        n = max(2, int((spec["to"]-spec["from"]) % ref.length/20))
        at = there(ref.xy(np.linspace(spec["from"], spec["from"]+(spec["to"]-spec["from"]) % ref.length, n) % ref.length, np.zeros(n)))
        if (kd.query(at)[0] < 8).mean() > .6:
            lit.append(spec)
    sheet["lights"] = [] if row.get("night") is False else lit
    keep = []
    for w in sheet["walls"]:
        g = shp.LineString(there(ref.points(w)))
        if not g.intersects(off):
            keep.append(w)
            continue
        rest = {k: x for k, x in w.items() if k not in ("sd", "xy", "ll")}
        for part in getattr(g.difference(off), "geoms", [g.difference(off)]):
            if part.geom_type == "LineString" and part.length > 4:
                keep.append({**rest, "xy": back(part.coords)})
    body = ch.line.buffer(ch.half+.6)
    for part in getattr(ch.new, "geoms", [ch.new]):
        # The two sides of the old streets, up to the walls that stay.
        for side in (-1, 1):
            g = part.offset_curve(side*(ch.half+row.get("wallM", 1.1))).simplify(.05).difference(body)
            for q in getattr(g, "geoms", [g]):
                if q.geom_type == "LineString" and q.length > 6:
                    keep.append({"kind": "concrete", "side": "L" if side < 0 else "R", "xy": back(q.coords), "height": .85, "fence": 1.4,
                                 "src": ["period"], "conf": "NV", "note": "Period barrier along the former street, estimated"})
    # Leave the mouths of the pit lane open.
    way = load(ATLAS/"pit/ways.json").get(str(i))
    if way and row.get("pit") is not False:
        q = np.array(way["points"])
        ends = [np.vstack((a+(a-b)/np.linalg.norm(a-b)*30, a)) for a, b in ((q[0], q[min(3, len(q)-1)]), (q[-1], q[-min(4, len(q))]))]
        mouth = shp.union_all([shp.LineString(q).buffer(2.6), *(shp.LineString(e).buffer(2.6) for e in ends)])
        mouth = shp.union_all([mouth, *(shp.Point(x, z).buffer(r) for x, z, r in row.get("mouths", []))])
        cut = []
        for w in keep:
            g = shp.LineString(there(ref.points(w)))
            if w.get("src") != ["period"] or not g.intersects(mouth):
                cut.append(w)
                continue
            for part in getattr(g.difference(mouth), "geoms", [g.difference(mouth)]):
                if part.geom_type == "LineString" and part.length > 4:
                    cut.append({**w, "xy": back(part.coords)})
        keep = cut
    sheet["walls"] = keep
    if "pitStart" in row:                   # another way into the same garages
        own = np.array(sheet["pit"]["lane"], float)
        q = there(ref.xy(*own.T))
        q = shp.get_coordinates(shp.segmentize(shp.LineString(q), 4))
        first = np.array(row["pitStart"], float)
        near = int(np.linalg.norm(q-first[-1], axis=1).argmin())
        sheet["pit"]["xy"] = back(np.vstack((first, q[near+1:])))
    lane = ch.new.buffer(ch.half+4)
    for key in ("surfaces", "structures"):
        rest = []
        for it in sheet[key]:
            p = there(ref.points(it))
            g = shp.make_valid(shp.Polygon(p)) if len(p) > 2 else shp.LineString(p) if len(p) > 1 else shp.Point(p[0])
            c = g.centroid
            if g.intersects(lane if key == "structures" else tight) or it.get("name") in row.get("without", []):
                continue
            if ch.gone.distance(c) < ch.half+(6 if key == "surfaces" else 30) and ch.line.distance(c) > ch.half+(10 if key == "surfaces" else 60):
                continue
            rest.append(it)
        sheet[key] = rest
    write(home/f"atlas/fieldwork/line/{i}.json", line)
    write(home/f"atlas/fieldwork/{i}/sheet.json", sheet)


def data(ch, home):
    row, v = ch.row, ch.base
    i = row["base"]
    site = next(s for s in load(ATLAS/"sites.json") if s["id"] == i)
    years = f"{row['from']}–{row['to']}" if row["from"] != row["to"] else str(row["from"])
    site.update(name=f"{site['name']} ({years})", length=round(row["km"]*1000), window=[v.x, v.z, v.size], datum=v.site["heightBase"],
                kind=row.get("kind", site["kind"]), estimated=sorted({*site.get("estimated", []), "variant", "era"}))
    if "half" in row:
        site["width"] = 2*row["half"]
    for key in ("crossing", "crossingM"):
        if key in row:
            site[key] = row[key]
    if "banks" in row:                      # [[lap metres, degrees], ...], a right-hander leans to the negative
        whole = ch.line.length
        marks = [[0, row["banks"][0][1]], *row["banks"], [whole*1.001, row["banks"][-1][1]]]
        site["bank"] = max(site["bank"], *(abs(deg) for _, deg in row["banks"]))
        site["specification"] = dict(controls=[[round(m/whole, 6), deg] for m, deg in marks], note=row.get("banksNote", ""))
    # Distant volumes start where the mapped window ends: the old lap may reach them.
    city_ = home/f".cache/atlas-skyline/{i}.json"
    if city_.exists():
        far = load(city_)
        room = ch.line.buffer(ch.half+7)
        far["buildings"] = [b for b in far["buildings"] if not room.intersects(shp.make_valid(shp.Polygon(b["rings"][0])))]
        write(city_, far)
    if "pitRamp" in row:
        site["pitRamp"] = row["pitRamp"]
    write(home/"atlas/sites.json", [site])
    write(home/"atlas/names.json", [{"id": i, "name": site["name"]}])
    write(home/"atlas/traces/reviewed.json", [dict(id=i, points=v.geographic(ch.path).round(8).tolist(), source="Atlas axis + f1db layout", url=ch.trace["url"])])
    write(home/"atlas/traces/crosschecks.json", {})
    write(home/"atlas/traces/starts.json", {str(i): v.geographic(ch.start).round(8).tolist()})
    pits = load(ATLAS/"pit/ways.json")
    pit = dict(pits.get(str(i)) or {})
    if "pitOf" in row:
        other = Venue(row["pitOf"], False)
        pit = dict(pits[str(row["pitOf"])])
        pit["points"] = v.local(other.geographic(np.array(pit["points"]))).round(2).tolist()
    pit.update(row.get("pit") or {})
    for k, dx, dz in row.get("pitShift", []):   # mapped vertex, metres east and south
        x, z = pit["points"][k]
        pit["points"] = [*pit["points"][:k], [round(x+dx, 2), round(z+dz, 2)], *pit["points"][k+1:]]
    if row.get("reverse") and pit.get("points"):
        pit["points"] = pit["points"][::-1]
    if "pitFromM" in row:                   # leaves the old course this far before the line
        q, join, whole = np.array(pit["points"]), 70, ch.line.length
        lap = (shp.line_locate_point(ch.line, shp.points(q))+whole/2) % whole-whole/2
        gap = shp.distance(ch.line, shp.points(q))
        first = min(k for k in range(len(q)) if -row["pitFromM"] < lap[k] < 0 and gap[k] < 20)
        side = q[first]-shp.get_coordinates(ch.line.interpolate(lap[first] % whole))[0]
        s = np.arange(lap[first]-join, lap[first]-6, 7)
        ease = (s-s[0])/join
        ease = ease*ease*(3-2*ease)
        on = shp.get_coordinates(shp.line_interpolate_point(ch.line, s % whole))
        pit["points"] = np.vstack((on+side*ease[:, None], q[first:])).round(2).tolist()
    if "pitEndM" in row:                    # joins the old course this far beyond the line
        far, join = row["pitEndM"], 70
        q = np.array(pit["points"])
        lap = shp.line_locate_point(ch.line, shp.points(q))
        gap = shp.distance(ch.line, shp.points(q))
        last = max(k for k in range(len(q)) if lap[k] < far and gap[k] < 40)
        side = q[last]-shp.get_coordinates(ch.line.interpolate(lap[last]))[0]
        s = np.arange(lap[last]+7, lap[last]+join+1, 7)
        ease = 1-(s-lap[last])/join
        ease = ease*ease*(3-2*ease)
        on = shp.get_coordinates(shp.line_interpolate_point(ch.line, s))
        pit["points"] = np.vstack((q[:last+1], on+side*ease[:, None])).round(2).tolist()
    write(home/"atlas/pit/ways.json", {str(i): pit} if pit and row.get("pit") is not False else {})
    marks = load(ATLAS/"landmarks/catalog.json").get(str(i), [])
    write(home/"atlas/landmarks/catalog.json", {str(i): [m for m in marks if m["name"] in row.get("landmarks", [])]})
    (home/".cache/atlas-stage/data/atlas").mkdir(parents=True, exist_ok=True)
    if not (home/".cache/atlas-stage/data/atlasCatalog.json").exists():
        write(home/".cache/atlas-stage/data/atlasCatalog.json", [{**site, "available": True}])


ABSENT = '''

class Gone(IndexError):
    pass


class Nothing(list):
    """A structure that the period does not have."""
    def __getitem__(self, k):
        raise Gone(k)


def _find(self, name, inner=City.find):
    return inner(self, name) or Nothing()


City.find = _find


def of_period(module):
    """Leave out the facilities whose footprint is not on the period sheet."""
    from functools import wraps

    def lenient(fn):
        @wraps(fn)
        def call(*a, **k):
            try:
                return fn(*a, **k)
            except Gone:
                print("period: without", fn.__name__)
        return call
    for name, fn in list(vars(module).items()):
        if callable(fn) and getattr(fn, "__module__", "") == module.__name__ and not isinstance(fn, type) and name not in ("item", "build"):
            setattr(module, name, lenient(fn))
    return module
'''


def city(home, i):
    """City modules may ask for buildings that came later."""
    if not (home/f"atlas/venues/city/c{i:03}.py").exists():
        return
    call = 'importlib.import_module(f"venues.city.c{number:03}")'
    for name, old, new in (("reconstruct.py", call, f'importlib.import_module("venues.city").of_period({call})'),
                           ("venues/city/__init__.py", None, ABSENT)):
        f = home/"atlas"/name
        text = f.read_text(encoding="utf-8")
        if old and old not in text:
            raise ValueError("City loader has changed")
        f.unlink()
        f.write_text(text.replace(old, new) if old else text+new, encoding="utf-8")


# Checks tied to the revision of the present axis. The geometry checks remain.
ADAPT = [("pit/registry.py", "    if start<12 or end>d[-1]-12", "    start, end = max(start, 12.), min(end, d[-1]-12)\n    if start<12 or end>d[-1]-12"),
         ("venues/open_pits.py", 'if site.site["revision"]!=revision:', "if False:")]


# Coloured run-off paint and artificial turf strips came with the paved run-offs.
BEFORE_PAINT = [("trackside/circuit.py", 'PAINT = (("red", 342, 14), ("green", 146, 184), ("blue", 186, 255))', "PAINT = ()"),
                ("trackside/circuit.py", "    def _markings(self, put, i, a, b, side):\n", "    def _markings(self, put, i, a, b, side):\n        return\n")]
# Until the nineties a turn ran out on grass, and from the eighties on gravel.
PLAN = "            plan[side] = dict(gravel=self._bands(gravel, 1.6)"
BEFORE_TARMAC = [("trackside/circuit.py", PLAN, """            late = asphalt & (OFFS > 2.2)[None]
            asphalt &= ~late
            gravel |= late & (cor.outer(side)[:, None] > (.06 if TRAPS else 9))
"""+PLAN)]


def adapt(home, row):
    changes = list(ADAPT)
    if row["from"] < 2006:
        changes += BEFORE_PAINT
        file = home/"atlas/trackside/permanent.json"
        sheets = load(file)
        if str(row["base"]) in sheets:
            sheets[str(row["base"])].update(cushion="tyres", foam=["#25272a", "#f2f1e7"])
            write(file, sheets)
    # Kerbs seen in photographs of this layout replace those of the present venue.
    kerbs = home/"atlas/trackside/kerb_sheets.json"
    looks = load(kerbs)
    look = looks.pop(str(row["id"]), None)
    looks.pop(str(row["base"]), None)
    if look:
        looks[str(row["base"])] = look
        changes.append(("trackside/edges.py", "    palette = PALETTE[str(site.id)]\n",
                        f"    palette = PALETTE.get('{row['id']}', PALETTE[str(site.id)])\n"))
    write(kerbs, looks)
    if row.get("kerbs") and not look:
        tones = [[int(c[k:k+2], 16) for k in (1, 3, 5)] for c in row["kerbs"]]
        changes.append(("trackside/edges.py", "    palette = PALETTE[str(site.id)]\n",
                        f"    palette = {{**PALETTE[str(site.id)], 'stripes': {tones}, 'confidence': 'NV'}}\n"))
    if row["from"] < 2000:
        changes += [(f, old, new.replace("TRAPS", str(row["to"] >= 1984))) for f, old, new in BEFORE_TARMAC]
    for name, old, new in changes:
        f = home/"atlas"/name
        text = f.read_text(encoding="utf-8")
        if text.count(old) != 1:
            raise ValueError(f"{name} has changed")
        f.unlink()
        f.write_text(text.replace(old, new), encoding="utf-8")


def run(home, *cmd):
    log = home/".cache/atlas-stage/build.log"
    with open(log, "ab") as f:
        f.write((" ".join(map(str, cmd))+"\n").encode())
        f.flush()
        r = subprocess.run([str(c) for c in cmd], cwd=home/"atlas", stdin=subprocess.DEVNULL, stdout=f, stderr=subprocess.STDOUT,
                           env={**os.environ, "ATLAS_STAGE": "1", "ATLAS_REQUIRE_TERRAIN": "1", "PYTHONUTF8": "1"})
    if r.returncode:
        raise RuntimeError(f"{cmd[1]}\n   "+"\n   ".join(log.read_text(encoding="utf-8", errors="replace").splitlines()[-9:]))


def pin(home, i):
    """The pit record belongs to the axis that has just been written."""
    pits = load(home/"atlas/pit/ways.json")
    if str(i) in pits:
        pits[str(i)]["revision"] = load(home/".cache/atlas-stage/data/atlasCatalog.json")[0]["revision"]
        write(home/"atlas/pit/ways.json", pits)


def build(row, goal, prepare):
    i = row["base"]
    home = tree(row) if prepare else ROOT/str(row["id"])/"tools/assets"
    if prepare:
        ch = Change(row)
        data(ch, home)
        adapt(home, row)
        if ch.base.measured:
            street(ch, home)
            city(home, i)
        pictures(ch, home)
        gone = features(ch, home)
        walls(ch, home)
        print(row["id"], row["layout"], f"new road {ch.new.length:.0f} m, later road {ch.gone.length:.0f} m, changed", gone, flush=True)
        (home/f".cache/atlas-sections/{i}.json").unlink(missing_ok=True)
        run(home, NODE, "context/provision.mjs", "--fetch", i)
        # The cross sections need the frames, and then settle the heights.
        for pass_ in range(2):
            run(home, NODE, "build.mjs", i)
            pin(home, i)
            run(home, NODE, "frames.mjs", i)
            if not pass_:
                run(home, sys.executable, "sections.py", i)
    run(home, NODE, "compile.mjs", "--jobs=1", "--batch=1", f"--to={goal}", i)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="+", type=int)
    ap.add_argument("--to", default="blend")
    ap.add_argument("--jobs", type=int, default=3)
    ap.add_argument("--compile", action="store_true", help="skip the preparation")
    a = ap.parse_args()
    failed = []

    def one(row):
        try:
            build(row, a.to, not a.compile)
            print(row["id"], row["layout"], "ready", flush=True)
        except Exception as e:
            failed.append(row["id"])
            print(row["id"], row["layout"], "FAILED", type(e).__name__, e, flush=True)
    with ThreadPoolExecutor(max(1, min(4, a.jobs))) as pool:
        list(pool.map(one, [r for r in SPEC["layouts"] if r["id"] in a.ids]))
    sys.exit(1 if failed else 0)
