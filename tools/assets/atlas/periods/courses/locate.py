"""RF-3D-03 RF-CAR-02 SRS §6.1 §7.2. Places former Grand Prix courses on the ground.

The f1db drawing (CC BY 4.0) gives the shape. Its position, turn and scale come
from the best match with the roads of OpenStreetMap (ODbL). The axis then
follows those roads wherever they still exist. The drawing only fills the gaps.

    python periods/courses/locate.py [layout ...] [--sheet out.jpg] [--jobs N]
"""
import argparse
import heapq
import json
import re
import sqlite3
import sys
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parents[1]), str(HERE.parent/"layouts")]
import numpy as np
from atlasgeo import CACHE, cv, load
from fit import DRAWN, drawing, path as trace, ring, solve
from scipy.spatial import cKDTree

OUT = CACHE/"atlas-courses"
GUIDES = HERE/"guides.json"
STEP = 4.


def shape_of(layout):
    """The drawing as one ring. Some files hold the lap in separate strokes."""
    text = (DRAWN/f"{layout}.svg").read_text("utf-8")
    d = re.findall(r'\sd="([^"]+)"', text)
    strokes = re.findall("[Mm][^Mm]*", d[0])
    if len(d) != 1 or len(strokes) < 2:
        return drawing(layout)
    parts, at = [], np.zeros(2)
    for s in strokes:
        q = trace(f"M{at[0]} {at[1]}"+s)[1:]
        at = q[-1]
        parts.append(q)
    size = [np.linalg.norm(np.diff(p, axis=0), axis=1).sum() for p in parts]
    parts = [p for p, s in zip(parts, size) if s > .01*max(size)]
    lap = parts.pop(int(np.argmax([len(p) for p in parts])))
    while parts:
        gaps = [(np.linalg.norm(q[0]-lap[-1]), i, q) for i, p in enumerate(parts) for q in (p, p[::-1])]
        gap, i, q = min(gaps, key=lambda v: v[0])
        if gap > 60:
            break
        lap = np.vstack((lap, q))
        parts.pop(i)
    return ring(lap)[0]


def local(rec):
    kx, ky = 111320*np.cos(np.radians(rec["lat"])), 111200.
    return lambda lon, lat: np.column_stack(((np.asarray(lon)-rec["lon"])*kx, (rec["lat"]-np.asarray(lat))*ky))


def back(rec, p):
    return np.column_stack((rec["lon"]+p[:, 0]/(111320*np.cos(np.radians(rec["lat"]))), rec["lat"]-p[:, 1]/111200))


def network(rec, drop=()):
    """Ways as local polylines (x east, z south) with their racing weight."""
    put, out = local(rec), []
    past = CACHE/f"atlas-courses/ohm/{rec['id']}.json"
    for w in rec["elements"]+(load(past) if past.exists() else []):
        g = [p for p in w.get("geometry") or [] if p]
        t = w.get("tags", {})
        if len(g) < 2 or w["id"] in drop:
            continue
        word = " ".join(map(str, t.values())).lower()
        kind = t.get("highway") or t.get("disused:highway") or t.get("abandoned:highway") or t.get("aeroway") or ""
        race = kind == "raceway" or "historic" in t and ("race" in word or "circuit" in word)
        if not kind and not race:
            continue
        if race and ("kart" in word or "motocross" in word or re.search(r"\bpit|\bboxes|boxengasse|drag", word)):
            continue
        out.append((w["id"], put([p["lon"] for p in g], [p["lat"] for p in g]), 3. if race else .35 if kind in ("footway", "path", "cycleway", "service", "track") else 1.))
    return out


def dots(p, gap=STEP):
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    u = np.linspace(0, s[-1], max(2, int(np.ceil(s[-1]/gap))+1))
    return np.column_stack([np.interp(u, s, p[:, k]) for k in (0, 1)])


def register(shape, km, ways, turns=None, room=None):
    pts = [dots(p) for _, p, _ in ways]
    ref, mass = np.vstack(pts), np.repeat([w for *_, w in ways], [len(p) for p in pts])
    tree = cKDTree(ref)
    own = np.linalg.norm(np.diff(np.vstack((shape, shape[:1])), axis=0), axis=1).sum()
    scale, cell = km*1000/own, 12. if km < 12 else 24.
    n = cv.getOptimalDFTSize(int((np.ptp(ref, axis=0).max()+1.1*scale*np.ptp(shape, axis=0).max())/cell)+8)
    def plot(p, w=1.):
        img = np.zeros((n, n), "f4")
        k = np.floor(p/cell).astype(int) % n
        np.maximum.at(img, (k[:, 1], k[:, 0]), w)
        return img
    low, room = ref.min(0), room or 500+60*km
    shift = np.arange(n)[:, None]
    shift = np.where(shift > n*.75, shift-n, shift)
    target = np.fft.rfft2(cv.GaussianBlur(plot(ref-low, mass.astype("f4")), (0, 0), 1.2))
    seeds = []
    for turn in np.radians(np.arange(0, 360, 3) if turns is None else turns):
        for k in (.94, .97, 1, 1.03, 1.06):
            r = k*scale*np.array([[np.cos(turn), np.sin(turn)], [-np.sin(turn), np.cos(turn)]])
            p = shape@r
            a = p.min(0)
            c = np.fft.irfft2(target*np.conj(np.fft.rfft2(plot(p-a))), (n, n))
            # The published position is good to a few hundred metres.
            mid = low-a+(a+p.max(0))/2
            c[(mid[1]+shift*cell)**2+(mid[0]+shift.T*cell)**2 > room**2] = 0
            for _ in range(2):
                y, x = np.unravel_index(c.argmax(), c.shape)
                t = np.array([x-n if x > n*.75 else x, y-n if y > n*.75 else y])*cell
                seeds.append((c[y, x], np.vstack((r, low+t-a))))
                c[max(0, y-4):y+5, max(0, x-4):x+5] = 0
    seeds.sort(key=lambda v: -v[0])
    use = lambda m, p: np.column_stack((p, np.ones(len(p))))@m
    best = []
    for _, m in seeds[:40]:
        for k in range(45):
            d, j = tree.query(use(m, shape[::3]))
            w = np.sqrt(mass[j])/(1+(d/(35 if k < 15 else 12))**2)**2+1e-9
            m = solve(shape[::3], ref[j], w, False)
        d, j = tree.query(use(m, shape))
        got = np.linalg.norm(m[0])/scale
        best.append((np.mean(np.exp(-(d/9)**2)*np.minimum(mass[j], 1.5))-3*max(0, abs(got-1)-.05), m))
    best.sort(key=lambda v: -v[0])
    m = best[0][1]
    other = next((s for s, q in best if np.linalg.norm(use(q, shape)-use(m, shape), axis=1).mean() > 60), 0)
    for k in range(40):
        d, j = tree.query(use(m, shape))
        w = np.sqrt(mass[j])/(1+(d/9)**2)**2+1e-9
        m = solve(shape, ref[j], w, k > 15 and np.mean(d < 20) > .6)
    return use(m, shape), best[0][0], other


def follow(guide, ways, reach=45., off=9., slack=25., hop=60.):
    """Cheapest route near the guide through the ways. Crossing open ground is
    possible and dear, so that a gap follows the guide itself. The lap is cut
    into stages that only see their own stretch of guide, so that a parallel
    straight or a crossing cannot swallow part of the course."""
    nodes, index, edges = [], {}, {}
    def node(p):
        k = (round(p[0], 1), round(p[1], 1))
        if k not in index:
            index[k] = len(nodes)
            nodes.append(p)
        return index[k]
    def link(a, b, length, cost):
        edges.setdefault(a, []).append((b, length, cost))
        edges.setdefault(b, []).append((a, length, cost))
    tree = cKDTree(guide)
    for _, p, mass in ways:
        q = [dots(p[i:i+2], 6)[:-1] for i in range(len(p)-1) if np.linalg.norm(p[i+1]-p[i]) > .05]
        if not q:
            continue
        q = np.vstack(q+[p[-1:]])
        d, _ = tree.query(q)
        for i in range(len(q)-1):
            if max(d[i], d[i+1]) < reach:
                link(node(q[i]), node(q[i+1]), np.linalg.norm(q[i+1]-q[i])*(1. if mass >= 1 else 1.6), 0.)
    real, n = len(nodes), len(guide)
    g = [len(nodes)+i for i in range(n)]
    nodes += list(guide)
    for i in range(n):
        link(g[i-1], g[i], 0., np.linalg.norm(guide[i]-guide[i-1])*off)
    xy = np.array(nodes)
    road = cKDTree(xy[:real]) if real else None
    for i, p in enumerate(guide):
        for j in (road.query_ball_point(p, 22) if real else []):
            link(g[i], j, 0., np.linalg.norm(xy[j]-p)*off+hop)
    if real:
        for j, i in enumerate(tree.query(xy[:real])[1]):
            link(g[i], j, 0., np.linalg.norm(xy[j]-guide[i])*off+hop)
    def route(a, b, lo, hi):
        w = np.arange(lo, hi+1) % n
        own, pos = cKDTree(guide[w]).query(xy, distance_upper_bound=reach)
        pos[real+w] = np.arange(len(w))
        toll = 1+(own/slack)**2
        inside = set(w.tolist())
        far, came, heap, done = {a: 0.}, {}, [(0., a)], set()
        while heap:
            c, u = heapq.heappop(heap)
            if u == b:
                break
            if u in done:
                continue
            done.add(u)
            for v, length, cost in edges[u]:
                if v < real:
                    if not np.isfinite(own[v]):
                        continue
                    cost = cost+length*toll[v]
                elif v-real not in inside:
                    continue
                # A link that skips part of the guide is a short cut.
                skip = abs(int(pos[u])-int(pos[v]))*5-3*length-20
                if skip > 0:
                    cost = cost+4*skip
                if c+cost < far.get(v, 1e18):
                    far[v], came[v] = c+cost, u
                    heapq.heappush(heap, (c+cost, v))
        out = [b]
        while out[-1] != a:
            out.append(came[out[-1]])
        return out[::-1]
    # Overlapping stages: keep the middle of each.
    stage = 60
    keys, anchor, path = list(range(0, n-stage//2, stage)), {}, []
    for k in keys:
        r = np.array(route(g[(k-stage) % n], g[(k+stage) % n], k-stage-2, k+stage+2))
        anchor[k] = int(r[np.linalg.norm(xy[r]-guide[k], axis=1).argmin()])
    for i, k in enumerate(keys):
        nxt = keys[(i+1) % len(keys)]
        path += route(anchor[k], anchor[nxt], k-30, k+((nxt-k) % n)+30)[:-1]
    path = np.array(path)
    return xy[path], path < real


def bend(guide, p, on, reach=40):
    """Moves the guide by the smoothed distance to the roads just found."""
    d, j = cKDTree(p).query(guide)
    gap, w = p[j]-guide, (on[j] & (d < 60)).astype(float)[:, None]
    k = np.exp(-.5*(np.arange(-3*reach, 3*reach+1)/reach)**2)
    wide = lambda v: np.column_stack([np.convolve(np.r_[c[-3*reach:], c, c[:3*reach]], k, "valid") for c in v.T])
    return guide+wide(gap*w)/(wide(w)+.15*k.sum())


def tidy(p, on, passes=6):
    """Even spacing and round joints. Never moves the line more than a metre or two."""
    keep = np.r_[True, np.linalg.norm(np.diff(p, axis=0), axis=1) > .3]
    p, on = p[keep], on[keep]
    q = np.vstack((p, p[:1]))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    n = int(round(s[-1]/5))
    u = np.arange(n)*s[-1]/n
    r = np.column_stack([np.interp(u, s, q[:, k]) for k in (0, 1)])
    f = np.interp(u, s, np.r_[on, on[:1]].astype(float))
    for _ in range(passes):
        r = .5*r+.25*(np.roll(r, 1, 0)+np.roll(r, -1, 0))
    return r, f > .5


def job(a):
    row, layout, km = a
    rec = load(OUT/f"osm/{row['id']}.json")
    hint = (load(GUIDES) if GUIDES.exists() else {}).get(layout, {})
    ways = network(rec, set(hint.get("drop", [])))
    if "race" in hint:
        ways = [w for w in ways if w[2] > 2]
    shape = shape_of(layout)
    if "points" in hint:                    # reviewed by hand, metres from the venue
        q, score, other = dots(np.vstack((hint["points"], hint["points"][:1])), 5)[:-1], 1, 0
    elif "chain" in hint:                   # OpenHistoricalMap ways, in order
        book, line = {e["id"]: e["geometry"] for e in load(CACHE/f"atlas-courses/ohm/{rec['id']}.json")}, None
        for i in hint["chain"]:
            q = local(rec)([p["lon"] for p in book[i]], [p["lat"] for p in book[i]])
            if line is None:
                line = q
                continue
            if len(line) == len(book[hint["chain"][0]]):
                ends = [np.linalg.norm(q[[0, -1]]-e, axis=1).min() for e in (line[0], line[-1])]
                line = line[::-1] if ends[0] < ends[1] else line
            q = q if np.linalg.norm(q[0]-line[-1]) < np.linalg.norm(q[-1]-line[-1]) else q[::-1]
            line = np.vstack((line, q[1:]))
        q, score, other = dots(np.vstack((line, line[:1])), 5)[:-1], 1, 0
    elif "map" in hint:                     # published centreline, bacinger/f1-circuits (MIT)
        f = next(f for f in load(CACHE/"atlas/f1.geojson")["features"] if f["properties"]["id"] == hint["map"])
        g = np.array(f["geometry"]["coordinates"])[:, :2]
        q, score, other = local(rec)(g[:, 0], g[:, 1])[:-1], 1, 0
    elif "place" in hint:                   # box centre in metres from the venue, north up
        k = km*1000/np.linalg.norm(np.diff(np.vstack((shape, shape[:1])), axis=0), axis=1).sum()
        a = np.radians(hint.get("turn", 0))
        q = shape@(k*np.array([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]]))
        q, score, other = q-(q.min(0)+q.max(0))/2+hint["place"], 1, 0
    else:
        near = hint.get("near")
        use = [w for w in ways if not near or np.linalg.norm(w[1]-near[:2], axis=1).min() < near[2]]
        if "like" in hint:                  # shares most of its road with a placed layout
            g = np.array(load(OUT/f"{hint['like']}.json")["points"])
            use = [(0, local(rec)(np.r_[g[:, 0], g[0, 0]], np.r_[g[:, 1], g[0, 1]]), 1.)]
        save = OUT/f"{layout}.fit.npz"
        key = json.dumps([km, near, hint.get("turns"), hint.get("drop"), hint.get("race"), hint.get("like"), hint.get("room"), len(rec["elements"])])
        kept = np.load(save) if save.exists() else None
        if kept is not None and str(kept["key"]) == key:
            q, score, other = kept["q"], float(kept["score"]), float(kept["other"])
        else:
            q, score, other = register(shape, km, use, hint.get("turns"), hint.get("room"))
            np.savez(save, q=q, score=score, other=other, key=key)
    if hint.get("open"):                    # nothing of it is left
        ways = []
    # A mapped racing surface beats any service road beside it.
    race = [w for w in ways if w[2] > 2]
    if race and not hint.get("all") and np.mean(cKDTree(np.vstack([dots(w[1]) for w in race])).query(q)[0] < 40) > .85:
        ways = race
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack((q, q[:1])), axis=0), axis=1))]
    n = int(round(s[-1]/5))
    u = np.arange(n)*s[-1]/n
    guide = np.column_stack([np.interp(u, s, np.r_[q[:, k], q[0, k]]) for k in (0, 1)])
    try:
        # Mapped racing surfaces have few neighbours to be mistaken for.
        wide = 2. if ways is race else 1.
        own = dict(off=25., hop=300.) if ways is race else {}
        for reach, slack in ((40, 25.), (16, 18.), (7, 12.)):
            p, on = follow(guide, ways, hint.get("reach", 45.)*wide, slack=slack*wide, **own)
            guide = bend(guide, p, on, reach)
        p, on = tidy(*follow(guide, ways, hint.get("reach", 45.)*wide, slack=9.*wide, **own))
    except KeyError:
        import traceback
        traceback.print_exc()
        print("NO ROUTE", layout)
        p, on = guide, np.zeros(len(guide), bool)
    length = np.linalg.norm(np.diff(np.vstack((p, p[:1])), axis=0), axis=1).sum()
    off = cKDTree(guide).query(p)[0]
    res = dict(id=row["id"], layout=layout, km=km, score=round(float(score), 2), other=round(float(other), 2), lengthM=round(float(length)),
               road=round(float(on.mean()), 2), offM=round(float(np.percentile(off, 95)), 1), points=back(rec, p).round(7).tolist(), on=on.astype(int).tolist())
    (OUT/f"{layout}.json").write_text(json.dumps(res))
    return res, picture(ways, guide, p, on, res)


def picture(ways, guide, p, on, res, size=640):
    lo, hi = np.vstack((guide, p)).min(0)-150, np.vstack((guide, p)).max(0)+150
    k = size/(hi-lo).max()
    out = np.full((size, size, 3), 28, "u1")
    px = lambda q: [np.round((q-lo)*k*8).astype("i4")]
    for _, q, w in ways:
        cv.polylines(out, px(q), False, (90, 170, 90) if w > 2 else (105, 105, 105) if w >= 1 else (62, 62, 62), 1, cv.LINE_AA, 3)
    cv.polylines(out, px(guide), True, (90, 90, 255), 1, cv.LINE_AA, 3)
    for i in range(len(p)):
        cv.polylines(out, px(p[[i, (i+1) % len(p)]]), False, (0, 255, 255) if on[i] else (255, 120, 255), 2, cv.LINE_AA, 3)
    cv.drawMarker(out, tuple(int(v) for v in np.round(-lo*k)), (80, 80, 255), cv.MARKER_CROSS, 16, 2)
    for i, t in enumerate((f"{res['id']} {res['layout']}", f"{res['lengthM']} / {res['km']*1000:.0f} m  road {res['road']*100:.0f}%  fit {res['score']} vs {res['other']}")):
        cv.putText(out, t, (6, 18+18*i), 0, .48, (255, 255, 255), 1, cv.LINE_AA)
    return out


if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor
    ap = argparse.ArgumentParser()
    ap.add_argument("only", nargs="*")
    ap.add_argument("--sheet")
    ap.add_argument("--jobs", type=int, default=6)
    a = ap.parse_args()
    db = sqlite3.connect(CACHE/"f1db/f1db.db")
    kms = dict(db.execute("select id, length from circuit_layout"))
    todo = [(r, x, float(kms[x])) for r in load(HERE/"venues.json")["venues"] for x in r["layouts"]
            if (not a.only or x in a.only) and (OUT/f"osm/{r['id']}.json").exists()]
    pics = []
    with ProcessPoolExecutor(a.jobs) as pool:
        for res, pic in pool.map(job, todo):
            print(f"{res['id']} {res['layout']:20} {res['lengthM']:6} / {res['km']*1000:6.0f} {100*(res['lengthM']/res['km']/1000-1):+5.1f}%  road {res['road']:.2f}  off95 {res['offM']:5.1f}  fit {res['score']} vs {res['other']}", flush=True)
            pics.append(pic)
    if a.sheet and pics:
        while len(pics) % 3:
            pics.append(np.zeros_like(pics[0]))
        for k in range(0, len(pics), 9):
            block = pics[k:k+9]
            cv.imwrite(a.sheet.replace(".jpg", f"-{k//9}.jpg"), np.vstack([np.hstack(block[i:i+3]) for i in range(0, len(block), 3)]), [cv.IMWRITE_JPEG_QUALITY, 85])
