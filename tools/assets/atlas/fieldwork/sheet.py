"""RF-3D-02/03 RNF-07 SRS §7.2. Validator of the measured sheets.

sheet.py ID ...   schema, coverage of the lap, clearance and car evidence

Exits with 1 when a sheet cannot be built. Warnings list what is weak.
"""
import json, sys
from base import *

WALLS = {"concrete", "armco", "tecpro", "tyres", "fence", "building", "none"}
KERBS = {"flat", "raised", "sausage", "bevel", "stepped"}
GROUND = {"asphalt", "paint", "gravel", "grass", "turf", "paving", "cobble", "sand", "concrete"}
STRUCT = {"pit_building", "grandstand", "building", "bridge", "footbridge", "gantry", "screen", "crane", "tower", "tunnel",
          "hospitality", "landmark", "pontoon", "canopy", "statue", "fountain", "wall"}
CONF = {"S", "V", "NV"}


def dense(ref, edges, step=1.):
    """Edge offsets at every metre with a shape preserving periodic cubic."""
    from scipy.interpolate import PchipInterpolator
    e = sorted(edges, key=lambda v: v["s"])
    s = np.array([v["s"] for v in e], float)
    L = ref.length
    t = np.arange(0, L, step)
    out = []
    for k in "lr":
        v = np.array([v[k] for v in e], float)
        out.append(PchipInterpolator(np.r_[s[-3:]-L, s, s[:3]+L], np.r_[v[-3:], v, v[:3]])(t))
    return t, *out


def centre(ref, edges):
    """Modelled centreline and half width: midway between the measured edges."""
    s, l, r = dense(ref, edges)
    a, b = ref.xy(s, l), ref.xy(s, r)
    return s, (a+b)/2, np.linalg.norm(b-a, axis=1)/2


def check(number):
    ref, bad, weak = Ref(number), [], []
    d = json.loads((HERE/f"{number}/sheet.json").read_text("utf-8"))
    for k in ("id", "edition", "lengthM", "sources", "start", "edges", "turns", "walls", "kerbs", "surfaces", "structures", "lights", "pit", "gaps"):
        if k not in d:
            bad.append("missing "+k)
    if bad:
        return bad, weak, {}
    src = d["sources"]
    def cite(tag, v):
        if v.get("conf") not in CONF:
            bad.append(f"{tag}: conf")
        for k in (v["src"] if isinstance(v.get("src"), list) else [v.get("src")]):
            if k not in src and v.get("conf") != "NV":
                bad.append(f"{tag}: unknown src {k}")
    for name, kinds in (("walls", WALLS), ("kerbs", KERBS), ("surfaces", GROUND), ("structures", STRUCT)):
        for i, v in enumerate(d[name]):
            cite(f"{name}[{i}]", v)
            if v.get("kind") not in kinds:
                bad.append(f"{name}[{i}]: kind {v.get('kind')}")
            if name != "kerbs":
                try:
                    q = ref.points(v)
                    if not np.isfinite(q).all() or len(q) < 2 or np.abs(ref.sd(q)[:, 1]).max() > 900:
                        bad.append(f"{name}[{i}]: geometry")
                except Exception as e:
                    bad.append(f"{name}[{i}]: {e}")
    e = sorted(d["edges"], key=lambda v: v["s"])
    for i, v in enumerate(e):
        cite(f"edges[{i}]", v)
        if not 5.5 < v["r"]-v["l"] < 34:
            bad.append(f"edges s={v['s']}: width {v['r']-v['l']:.1f}")
    s = np.array([v["s"] for v in e])
    gap = np.diff(np.r_[s, s[0]+ref.length])
    if len(e) < 30 or gap.max() > 60:
        bad.append(f"edges: {len(e)} rows, largest gap {gap.max():.0f} m at s={s[gap.argmax()]}")
    if bad:
        return bad, weak, {}
    t, c, half = centre(ref, e)
    lap = float(np.linalg.norm(np.roll(c, -1, 0)-c, axis=1).sum())
    if abs(lap/d["lengthM"]-1) > .01:
        weak.append(f"centreline {lap:.0f} m against {d['lengthM']} m published")
    h = np.unwrap(np.arctan2(*np.roll(c, -3, 0).T[::-1]-c.T[::-1]))
    kink = np.abs(np.roll(h, -3)[:-6]-h[:-6])/3
    if kink.max() > .22:
        weak.append(f"radius {1/kink.max():.1f} m at s={t[kink.argmax()]:.0f}: edges are noisy or it is a hairpin")
    # Walls seen from the measured centreline, both hands.
    dr = np.roll(c, -2, 0)-np.roll(c, 2, 0)
    dr /= np.linalg.norm(dr, axis=1)[:, None]
    nr = np.column_stack((dr[:, 1], -dr[:, 0]))
    lines = [shp.LineString(ref.points(w)) for w in d["walls"] if w["kind"] != "none" and len(ref.points(w)) > 1]
    tree = shp.STRtree(lines)
    cover = {}
    for side, name in ((-1, "L"), (1, "R")):
        ray = shp.linestrings(np.stack((c, c+side*nr*(half+90)[:, None]), 1))
        i, j = tree.query(ray, predicate="intersects")
        cover[name] = round(len(set(i.tolist()))/len(c), 3)
    road = shp.Polygon(np.vstack((ref.xy(t, dense(ref, e)[1])))), shp.Polygon(ref.xy(t, dense(ref, e)[2]))
    lane = shp.make_valid(road[0]).symmetric_difference(shp.make_valid(road[1])).buffer(-.15)
    for i, w in enumerate(d["walls"]):
        if w["kind"] == "none":
            continue
        cut = shp.LineString(ref.points(w)).intersection(lane).length
        if cut > 1.:
            bad.append(f"walls[{i}] {w['kind']} runs {cut:.0f} m inside the track near s={ref.sd(ref.points(w))[0, 0]:.0f}")
    for i, k in enumerate(d["kerbs"]):
        if k["side"] not in "LR" or not .1 < k["width"] < 5 or not 1 < (k["to"]-k["from"]) % ref.length < 400:
            bad.append(f"kerbs[{i}]: side, width or extent")
    import telemetry
    cars = telemetry.cached(number)
    out = {}
    if cars:
        p = np.vstack(cars)
        dist = shp.distance(shp.points(p), shp.unary_union([lane]))
        out = dict(positions=len(p), over1m=round(float((dist > 1).mean()), 4), over3m=round(float((dist > 3).mean()), 4))
        far = ref.sd(p[dist > 2.5])[:, 0]
        if len(far):
            n, b = np.histogram(far, bins=np.arange(0, ref.length+50, 50))
            worst = [(int(b[i]), int(n[i])) for i in np.argsort(-n)[:6] if n[i] > 20]
            if worst:
                weak.append(f"cars more than 2,5 m outside your edges at (s, count) {worst}")
    conf = {k: {c: sum(v["conf"] == c for v in d[k]) for c in ("S", "V", "NV")} for k in ("edges", "walls", "kerbs", "surfaces", "structures")}
    return bad, weak, dict(lap=round(lap), width=[round(float(v), 1) for v in np.percentile(2*half, [0, 50, 100])], wallCover=cover,
                           turns=len(d["turns"]), counts={k: len(d[k]) for k in conf}, conf=conf, cars=out)


if __name__ == "__main__":
    fail = False
    for n in map(int, sys.argv[1:]):
        bad, weak, info = check(n)
        print(n, "FAIL" if bad else "OK", json.dumps(info, ensure_ascii=False))
        for v in bad[:40]:
            print("  error", v)
        for v in weak:
            print("  warn ", v)
        fail |= bool(bad)
    sys.exit(fail)
