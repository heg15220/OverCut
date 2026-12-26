"""RF-3D-03 RF-CAR-02 SRS §6.1 §7.2. Axis of a former layout.

Stretches that never moved keep the measured axis of the present circuit.
The rest follow the registered drawing (fit.py), closed onto both ends so the
line and its heading stay continuous. Reviewed guides in variants.json
replace the drawing where an aerial picture of the old road says better.

    python periods/layouts/splice.py [id ...] [--sheet out.jpg]
"""
import argparse
import json
import sys
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]))
sys.path.insert(0, str(HERE))
import numpy as np
from atlasgeo import CACHE, STAGE, Venue, cv, load
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree

WORK = CACHE/"atlas-periods"
STEP = 2.


def closed(p):
    return np.vstack((p, p[:1]))


def along(p):
    return np.r_[0, np.cumsum(np.linalg.norm(np.diff(closed(p), axis=0), axis=1))]


def resample(p, step=STEP):
    s = along(p)
    n = round(s[-1]/step)
    u = np.arange(n)*s[-1]/n
    q = closed(p)
    return np.column_stack([np.interp(u, s, q[:, k]) for k in (0, 1)])


def heading(p, span=3):
    d = np.roll(p, -span, 0)-np.roll(p, span, 0)
    return d/np.maximum(1e-9, np.linalg.norm(d, axis=1))[:, None]


def runs(mask):
    """Cyclic runs of a mask as (start, length, value)."""
    n = len(mask)
    edge = np.flatnonzero(mask != np.roll(mask, 1))
    if not len(edge):
        return [(0, n, bool(mask[0]))]
    return [(int(a), int((b-a) % n or n), bool(mask[a])) for a, b in zip(edge, np.roll(edge, -1))]


def tidy(keep, least, value):
    for a, m, v in runs(keep):
        if v == value and m*STEP < least:
            keep[(a+np.arange(m)) % len(keep)] = not value
    return keep


def splice(row):
    r = load(WORK/f"routes/{row['base']}.json")
    base = resample(np.array(r["path"][:-1]))
    fit = load(WORK/f"{row['layout']}.fit.json")
    old = resample(np.array(fit["points"]))
    for g in row.get("guides", []):
        old = guide(old, g)
    bt, bh = cKDTree(base), heading(base)
    d, j = bt.query(old)
    if np.median((heading(old)*bh[j]).sum(1)[d < 15]) < 0:
        old = old[::-1].copy()
        d, j = bt.query(old)
    same = (heading(old)*bh[j]).sum(1) > .86
    tol = row.get("tolM", 6.5)
    keep = (d < tol) & same
    for a, b in row.get("moved", []):         # metres along the drawing
        k = np.arange(len(old))*STEP
        keep &= ~((k >= a) & (k < b) if a < b else (k >= a) | (k < b))
    keep = tidy(tidy(keep, row.get("leastMovedM", 34), False), 50, True)
    # The present lap may wander off between two neighbouring matches (a loop
    # added later): never walk round it.
    slip = (np.roll(j, -3)-np.roll(j, 3)-6+len(base)/2) % len(base)-len(base)/2
    for k in np.flatnonzero(keep & (np.abs(slip) > 14)):
        keep[(k+np.arange(-6, 7)) % len(keep)] = False
    keep = tidy(keep, 50, True)
    n, out, wide, moved = len(base), [], [], []
    halves = None
    if r.get("halves"):
        p = np.array(r["path"][:-1])
        halves = np.array(r["halves"])[cKDTree(p).query(base)[1]]
    segs = runs(keep)
    if len(segs) == 1:
        if not segs[0][2]:
            raise SystemExit(f"{row['id']}: nothing in common with the present circuit")
        out, wide = [base], [halves]
    else:
        for q, (a, m, v) in enumerate(segs):
            k = (a+np.arange(m)) % len(old)
            if v:
                i, e = j[k[0]], j[k[-1]]
                if (e-i) % n > 1.6*m+60:
                    raise SystemExit(f"{row['id']}: folded match at {a*STEP:.0f} m")
                span = (i+np.arange((e-i) % n+1)) % n
                out.append(base[span])
                wide.append(None if halves is None else halves[span])
            else:
                # Shift both ends onto the measured axis and fade the offset.
                p, z = (k[0]-1) % len(old), (k[-1]+1) % len(old)
                ea, eb = base[j[p]]-old[p], base[j[z]]-old[z]
                t = ((np.arange(m)+1)/(m+1))[:, None]
                reach = min(1., 160/(m*STEP))
                fade = lambda u: .5+.5*np.cos(np.pi*np.clip(u/max(reach, .5 if m*STEP < 300 else 0), 0, 1))
                out.append(old[k]+ea*fade(t)+eb*fade(1-t))
                wide.append(None if halves is None else np.full(m, row.get("half", r["width"]/2)))
                moved.append((sum(map(len, out[:-1]))*STEP, m*STEP))
    path = np.vstack(out)
    # Ease the joints only: the measured stretches stay as they are.
    n = len(path)
    soft = gaussian_filter1d(path, 4, axis=0, mode="wrap")
    w = np.zeros(n)
    at = 0
    for part in out[:-1] if len(out) > 1 else []:
        at += len(part)
        w = np.maximum(w, np.exp(-((np.arange(n)-at+n/2) % n-n/2)**2/(2*9**2)))
    for part in moved:
        k = (np.arange(int(part[1]/STEP))+int(part[0]/STEP)) % n
        w[k] = np.maximum(w[k], .7)
    path = path+(soft-path)*w[:, None]
    if halves is not None:
        halves = gaussian_filter1d(np.concatenate(wide), 5, mode="wrap")
    if "twin" in row:
        path = twin(path, **row["twin"])
    return base, old, path, halves, moved


def twin(path, fromM, toM, gapM, farM=45, ease=5):
    """Two carriageways of one straight: hold the pass between two lap marks a
    fixed distance off the other pass."""
    n = len(path)
    s = along(path)[:-1]
    here = (s > fromM) & (s < toM)
    rest = ~((s > fromM-200) & (s < toM+200))
    d, j = cKDTree(path[rest]).query(path[here])
    other = path[rest][j]
    want = np.where(d > farM, d, np.interp(d, (0, 18, farM), (gapM, gapM, farM)))
    move = np.zeros((n, 2))
    move[here] = (path[here]-other)*(want/np.maximum(d, .1)-1)[:, None]
    return path+gaussian_filter1d(move, ease, axis=0, mode="wrap")


def guide(old, g):
    """Swap the drawing between its nearest points to both ends of a guide."""
    q = np.array(g["points"], float)
    t = cKDTree(old)
    a, b = t.query(q[0])[1], t.query(q[-1])[1]
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    # Centripetal spline through the reviewed points.
    from scipy.interpolate import CubicSpline
    u = np.r_[0, np.cumsum(np.sqrt(np.linalg.norm(np.diff(q, axis=0), axis=1)))]
    f = CubicSpline(u, q)(np.linspace(0, u[-1], max(8, int(s[-1]/STEP))))
    n = len(old)
    rest = (b+1+np.arange((a-b-1) % n)) % n
    return resample(np.vstack((f, old[rest])))


def picture(row, base, path, moved, size=640):
    v = Venue(row["base"], False)
    pts = np.vstack((base, path))
    lo, hi = pts.min(0)-80, pts.max(0)+80
    k = size/(hi-lo).max()
    g = (np.arange(size)+.5)/k
    x, y = np.meshgrid(lo[0]+g, lo[1]+g)
    img = cv.imread(str(v.photo))
    uv = (v.project(np.dstack((x, y)))*len(img)-.5).astype("f4")
    out = cv.remap(img, uv[..., 0], uv[..., 1], cv.INTER_AREA)//2+30
    line = lambda p, c, shut=True: cv.polylines(out, [np.round(((closed(p) if shut else p)-lo)*k*8).astype("i4")], False, c, 1, cv.LINE_AA, 3)
    line(base, (0, 255, 255))
    line(path, (255, 170, 60))
    for a, m in moved:
        i = (np.arange(int(m/STEP))+int(a/STEP)) % len(path)
        line(path[i], (60, 60, 255), False)
    L = along(path)[-1]
    cv.putText(out, f"{row['id']} {row['layout']} {L:.0f}/{row['km']*1000:.0f} ({(L/row['km']/1000-1)*100:+.1f}%)", (6, 16), 0, .46, (255, 255, 255), 1, cv.LINE_AA)
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="*", type=int)
    ap.add_argument("--sheet")
    a = ap.parse_args()
    rows = load(HERE/"variants.json")["layouts"]
    pics = []
    dest = HERE.parents[1]/"traces/periods.json"
    done = {r["id"]: r for r in (load(dest) if dest.exists() else [])}
    for row in rows:
        if a.ids and row["id"] not in a.ids:
            continue
        base, old, path, halves, moved = splice(row)
        L = along(path)[-1]
        print(f"{row['id']} {row['layout']:20} {L:6.0f} / {row['km']*1000:6.0f} {(L/row['km']/1000-1)*100:+5.1f}%  moved", " ".join(f"{s:.0f}+{m:.0f}" for s, m in moved))
        v = Venue(row["base"], False)
        geo = v.geographic(path)
        done[row["id"]] = dict(id=row["id"], points=geo.round(8).tolist(), **({} if halves is None else {"halves": halves.round(2).tolist()}),
                               movedM=[[round(s), round(m)] for s, m in moved], source="Atlas axis + f1db layout", url=f"https://github.com/f1db/f1db/blob/main/src/assets/circuits/black/{row['layout']}.svg")
        if a.sheet:
            pics.append(picture(row, base, path, moved))
    dest.write_text("[\n"+",\n".join(json.dumps(done[k], separators=(",", ":")) for k in sorted(done))+"\n]\n", encoding="utf-8")
    if pics:
        while len(pics) % 4:
            pics.append(np.zeros_like(pics[0]))
        for n in range(0, len(pics), 12):
            part = pics[n:n+12]
            cv.imwrite(a.sheet.replace(".jpg", f"{n//12}.jpg"), np.vstack([np.hstack(part[i:i+4]) for i in range(0, len(part), 4)]), [cv.IMWRITE_JPEG_QUALITY, 85])
