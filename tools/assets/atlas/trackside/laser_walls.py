"""RF-3D-02/03 RNF-07 SRS §7.2. Barriers read from the laser returns.

A wall, rail or fence is a thin ridge that keeps its height and its distance
to the lap for many metres. Vehicles, hedgerows, crowns and buildings are
wider, shorter or irregular. Ridges are followed station by station along
the lap on both hands and stored as polylines in local metres.

    python trackside/laser_walls.py [ids] [--jobs 8]     writes laser_walls.json
"""
import argparse
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from atlasgeo import HERE, Venue, cv, np, selection
from scipy.ndimage import gaussian_filter1d, median_filter, minimum_filter1d

OUT = HERE/"trackside/laser_walls.json"
STEP, REACH = .5, 90.
OVAL_HIGH = 6.2          # catch fences of the superspeedways
LOW, HIGH = .16, 3.6     # a rail thinned by a 1 m cell .. a wall with its fence
FAINT = .38              # below this only long and very straight lines count
LEAST, SKIP = 18, 5      # shortest barrier and longest unseen stretch, m
WOBBLE = .62             # scatter of the measured offsets, m
OFF0 = 5                 # columns over the road itself


def heights(site):
    l = site.lidar
    if not l.present or l.ground is None or l.indoor or l.historic or l.step > 1.05:
        return None
    # `height` holds metres above ground in every normalised survey.
    return np.where(np.asarray(l.height) > -50, np.asarray(l.height), 0).astype("f4")


def unroll(site, h, side, s, off):
    f, l = site.ribbons, site.lidar
    at = lambda c: np.interp(s, f[:, 9], f[:, c])
    n = np.column_stack((at(3), at(4)))
    n /= np.linalg.norm(n, axis=1)[:, None]
    xy = np.column_stack((at(0), at(1)))[:, None]+side*n[:, None]*(at(10)[:, None]+off[None])[..., None]
    g = ((xy-l.origin)/l.step-.5).astype("f4")
    out = np.concatenate([cv.remap(h, p[..., 0], p[..., 1], cv.INTER_LINEAR, borderMode=cv.BORDER_CONSTANT, borderValue=0)
                          for p in np.array_split(g, 1+len(g)//30000)])
    return xy, out


def ridges(h, high=HIGH):
    """Thin crests of each cross-section, as station lists of (column, height)."""
    w = 5    # 2.5 m to either side
    pad = np.pad(h, ((0, 0), (w, w)), mode="edge")
    left = np.min([pad[:, w-k:pad.shape[1]-w-k] for k in (3, 4, 5)], 0)
    right = np.min([pad[:, w+k:pad.shape[1]-w+k] for k in (3, 4, 5)], 0)
    near = np.max([pad[:, w+k:pad.shape[1]-w+k] for k in (-2, -1, 1, 2)], 0)
    crest = (OFF0 < np.arange(h.shape[1])) & (h >= near-1e-4) & (h > LOW) & (h < high) & (left < .45*h) & (right < .45*h)
    out = []
    for i in range(len(h)):
        j, last = [], -9
        for k in np.flatnonzero(crest[i]):
            if k-last > 2:
                j.append(k)
                last = k
        out.append(j)
    return out


def follow(marks, h):
    """Link crests of successive metres. Slopes up to 45 degrees."""
    live, done = [], []
    for i, row in enumerate(marks):
        free = list(row)
        for t in live:
            gap = i-t[-1][0]
            trend = 0 if len(t) < 8 else (t[-1][1]-t[-8][1])/max(1, t[-1][0]-t[-8][0])
            guess = t[-1][1]+trend*gap
            if free:
                k = min(free, key=lambda c: abs(c-guess))
                if abs(k-guess) <= 1.6+.8*gap:
                    t.append((i, k))
                    free.remove(k)
        done += [t for t in live if i-t[-1][0] > SKIP]
        live = [t for t in live if i-t[-1][0] <= SKIP]+[[(i, k)] for k in free]
    return [np.array(t) for t in done+live]


def bridge(tracks, h):
    """Join stretches of one wall across faint returns. A gate or a crossing
    leaves nothing standing on the line between both ends and stays open."""
    tracks = sorted((t for t in tracks if t[-1][0]-t[0][0] >= 9), key=lambda t: t[0][0])
    out = []
    for t in tracks:
        best = None
        for q in out:
            gap = t[0][0]-q[-1][0]
            if not 0 < gap <= 45:
                continue
            tail, head = q[-10:], t[:10]
            slope = ((tail[-1][1]-tail[0][1])/max(1, tail[-1][0]-tail[0][0])
                     + (head[-1][1]-head[0][1])/max(1, head[-1][0]-head[0][0]))/2
            miss = abs(t[0][1]-q[-1][1]-slope*gap)
            if miss > 1.5+.06*gap:
                continue
            i = np.arange(q[-1][0]+1, t[0][0])
            k = np.interp(i, (q[-1][0], t[0][0]), (q[-1][1], t[0][1]))
            band = np.stack([h[i, np.clip(np.rint(k+d).astype(int), 0, h.shape[1]-1)] for d in (-2, -1, 0, 1, 2)], 1) if len(i) else np.ones((1, 5))
            if np.mean((band.max(1) > .1) & (band.max(1) < OVAL_HIGH)) >= .4 and (best is None or miss < best[0]):
                best = miss, q
        if best is None:
            out.append(t)
        else:
            at = next(n for n, q in enumerate(out) if q is best[1])
            out[at] = np.vstack((best[1], t))
    return out


def survey(number):
    site = Venue(number)
    h = heights(site)
    if h is None:
        return number, None
    s = np.arange(0, site.ribbons[-1, 9], 1.)
    # Three metres of road give the crest beside it a clean inner foot.
    off = np.arange(-2.7, REACH, STEP)
    rows = []
    for side in (-1, 1):
        xy, field = unroll(site, h, side, s, off)
        marks = ridges(field, OVAL_HIGH if site.site["kind"] in ("oval", "trioval") else HIGH)
        for t in bridge(follow(marks, field), field):
            i, k = t.T
            span = i[-1]-i[0]
            if span < LEAST or len(t) < .62*span:
                continue
            tall = field[i, k]
            at = np.interp(np.arange(i[0], i[-1]+1), i, off[k])
            calm = median_filter(at, 7, mode="nearest")
            loose = np.median(np.abs(at-gaussian_filter1d(calm, 3, mode="nearest")))
            if loose > WOBBLE:
                continue
            faint = np.median(tall) < FAINT
            if faint and (loose > .16 or span < 34 or len(t) < .74*span):
                continue
            # A line of parked cars changes height from one to the next.
            # Fence posts do too, but stand exactly in line.
            if loose > .22 and np.quantile(tall, .8)-np.quantile(tall, .2) > .55*np.median(tall)+.28:
                continue
            at = gaussian_filter1d(calm, 2.2, mode="nearest")
            f = site.ribbons
            st = s[i[0]:i[-1]+1]
            c = [np.interp(st, f[:, 9], f[:, q]) for q in (0, 1, 3, 4, 10)]
            q = np.column_stack((c[0]+side*c[2]*(c[4]+at), c[1]+side*c[3]*(c[4]+at)))
            from shapely.geometry import LineString
            line = LineString(q).simplify(.12)
            if line.length < LEAST:
                continue
            rows.append(dict(side=side, fromM=int(i[0]), toM=int(i[-1]), offM=[round(float(v), 1) for v in np.quantile(at, (0, .5, 1))],
                             heightM=round(float(np.quantile(tall, .7)), 2), seen=round(len(t)/span, 2),
                             points=[[round(float(v), 2) for v in p] for p in line.coords]))
    return number, dict(date=site.lidar.info.get("date"), stepM=site.lidar.step, walls=rows)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="*", type=int)
    ap.add_argument("--jobs", type=int, default=8)
    a = ap.parse_args()
    old = json.loads(OUT.read_bytes()) if OUT.exists() else {}
    with ProcessPoolExecutor(a.jobs) as pool:
        for number, row in pool.map(survey, selection(a.ids)):
            old.pop(str(number), None)
            if row is None:
                print(number, "no usable laser survey")
                continue
            old[str(number)] = row
            print(number, row["date"], row["stepM"], len(row["walls"]), "walls", round(sum(w["toM"]-w["fromM"] for w in row["walls"])), "m")
    OUT.write_text("{\n"+",\n".join(f'"{k}":{json.dumps(old[k], separators=(",", ":"))}' for k in sorted(old, key=int))+"\n}\n", encoding="utf-8")
