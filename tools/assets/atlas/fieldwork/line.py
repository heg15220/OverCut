"""RF-3D-03 RNF-05/07 SRS §7.2. Centreline and width from the measured edges.

line.py ID ...   writes line/<id>.json for build.mjs, starting on the finish line

The two edge curves are faired as one: curvature of the centre is regularised
inside a tolerance that depends on the confidence of each row. Kerbs travel as
lap metres so the browser fallback draws the same ones as the model.
"""
import json, sys
from base import *
from sheet import centre, dense, check

STEP = 2.
SLACK = {"S": .12, "V": .25, "NV": .5}


def fair(p, slack, passes=2500):
    """Least change of curvature inside a disc around every sample."""
    q = p.copy()
    for k in range(passes):
        for lane in range(3):
            i = np.arange(lane, len(p)-len(p) % 3, 3)
            near = np.take(q, i-1, 0, mode="wrap")+np.take(q, i+1, 0, mode="wrap")
            far = np.take(q, i-2, 0, mode="wrap")+np.take(q, i+2, 0, mode="wrap")
            q[i] += .7*((4*near-far)/6-q[i])
            d = q[i]-p[i]
            r = np.linalg.norm(d, axis=1)
            over = r > slack[i]
            q[i[over]] = p[i[over]]+d[over]*(slack[i][over]/r[over])[:, None]
    return q


def write(number):
    bad, weak, info = check(number)
    if bad:
        raise SystemExit(f"{number}: sheet has errors: {bad[:3]}")
    ref = Ref(number)
    d = json.loads((HERE/f"{number}/sheet.json").read_text("utf-8"))
    s, c, half = centre(ref, d["edges"])
    e = sorted(d["edges"], key=lambda v: v["s"])
    at = np.array([v["s"] for v in e], float)
    tol = np.array([SLACK[v["conf"]] for v in e])
    arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack((c, c[:1])), axis=0), axis=1))]
    n = 3*round(arc[-1]/STEP/3)
    u = np.arange(n)*arc[-1]/n
    ring = lambda a: np.interp(u, arc, np.r_[a, a[:1]])
    p = np.column_stack((ring(c[:, 0]), ring(c[:, 1])))
    st = np.interp(u, arc, np.r_[s, ref.length])
    q = fair(p, np.interp(st, at, tol, period=ref.length))
    # Widths follow the drawn edges, seen from the faired centre.
    from scipy.ndimage import gaussian_filter1d
    w = gaussian_filter1d(ring(half), 2.5, mode="wrap")
    # Roll to the finish line, by projection on the centreline.
    fin = ref.xy(np.array([d["start"]["s"]]), np.array([0.]))[0]
    k = int(np.linalg.norm(q-fin, axis=1).argmin())
    q, w, st = np.roll(q, -k, 0), np.roll(w, -k), np.roll(st, -k)
    area = float((q[:, 0]*np.roll(q[:, 1], -1)-np.roll(q[:, 0], -1)*q[:, 1]).sum())
    if d.get("direction") and (area < 0) != (d["direction"] in ("cw", "clockwise")):
        raise SystemExit(f"{number}: direction does not match the reference")
    lap = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack((q, q[:1])), axis=0), axis=1))]
    from scipy.spatial import cKDTree
    tree = cKDTree(q)
    rise = dict(flat=.025, bevel=.05, raised=.075, stepped=.09, sausage=.11)
    metre = lambda v: float(lap[tree.query(ref.xy(np.array([v % ref.length]), np.array([0.]))[0])[1]])
    kerbs = [[round(metre(v["from"]), 1), round(metre(v["to"]), 1), -1 if v["side"] == "L" else 1, v["width"], rise[v["kind"]]] for v in d["kerbs"]]
    lids = []
    for v in d["structures"]:
        if v["kind"] == "tunnel" and (v.get("height") or 0) > 3:
            inside = np.flatnonzero(shp.contains_xy(shp.make_valid(shp.Polygon(ref.points(v))).buffer(.5), *q.T))
            if len(inside)*lap[-1]/n > 20:
                lids.append([round(float(lap[inside[0]])-6, 1), round(float(lap[inside[-1]])+6, 1)])
    out = dict(id=number, covered=lids, source="OverCut fieldwork "+str(d["edition"]), reference=next((v.get("url") for v in d["sources"].values() if v.get("url")), None),
               lapM=round(float(lap[-1]), 2), moved=round(float(np.linalg.norm(q-np.roll(p, -k, 0), axis=1).max()), 2),
               points=np.round(ref.lonlat(q), 8).tolist(), halves=np.round(w, 3).tolist(), kerbs=kerbs)
    path = HERE/f"line/{number}.json"
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False), "utf-8")
    h = np.unwrap(np.arctan2(*(np.roll(q, -1, 0)-q).T[::-1]))
    print(number, "lap", out["lapM"], "of", d["lengthM"], "faired up to", out["moved"], "m, tightest radius", round(float(1/np.abs((np.roll(h, -2)-h)[:-4]/(2*lap[-1]/n)).max()), 1))


if __name__ == "__main__":
    for v in map(int, sys.argv[1:]):
        write(v)
