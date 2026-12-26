"""RF-3D-03 RF-CAR-02 SRS §6.1 §7.2. Registers a former layout on the measured axis.

f1db draws every Grand Prix layout (CC BY 4.0). A similarity transform with a
small affine correction, fitted only where the drawing follows the present
road, tells which stretches never moved (measured axis, kept as it is) and
gives a first position for those that did.

    python periods/layouts/fit.py [layout:site ...] [--sheet out.jpg]
"""
import argparse
import json
import re
import sys
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]))
import numpy as np
from atlasgeo import CACHE, STAGE, cv, load
from scipy.spatial import cKDTree

DRAWN = CACHE/"f1db/circuits"
N = 1600


def arc(p, q, r, tilt, large, sweep, k):
    c, s = np.cos(tilt), np.sin(tilt)
    turn = np.array([[c, s], [-s, c]])
    m = turn@(p-q)/2
    r = r*max(1, np.sqrt(((m/r)**2).sum()))
    f = max(0, (r[0]*r[1])**2-(r[0]*m[1])**2-(r[1]*m[0])**2)/((r[0]*m[1])**2+(r[1]*m[0])**2+1e-12)
    mid = np.sqrt(f)*(1 if large != sweep else -1)*np.array([r[0]*m[1]/r[1], -r[1]*m[0]/r[0]])
    a, b = (m-mid)/r, (-m-mid)/r
    lo, hi = np.arctan2(a[1], a[0]), np.arctan2(b[1], b[0])
    if sweep and hi < lo:
        hi += 2*np.pi
    if not sweep and hi > lo:
        hi -= 2*np.pi
    t = np.linspace(lo, hi, k+1)[1:]
    return (np.column_stack((np.cos(t), np.sin(t)))*r+mid)@turn+(p+q)/2


def path(d, k=14):
    """Absolute points of an SVG path made of lines and Bezier curves."""
    tok = re.findall(r"[a-zA-Z]|[-+]?(?:\d+\.\d*|\.\d+|\d+)(?:[eE][-+]?\d+)?", d)
    i, cmd, p, start, last, out = 0, "", np.zeros(2), np.zeros(2), None, []
    def num(n):
        nonlocal i
        v = np.array(tok[i:i+n], float)
        i += n
        return v
    while i < len(tok):
        if tok[i].isalpha():
            cmd = tok[i]
            i += 1
        c, rel = cmd.lower(), cmd.islower()
        base = p if rel else np.zeros(2)
        if c == "z":
            out.append(start)
            p, last = start, None
            continue
        if c == "m":
            p = base+num(2)
            start = p
            out.append(p)
            cmd, last = "l" if rel else "L", None
            continue
        if c in "lhv":
            q = p.copy()
            if c == "l":
                q = base+num(2)
            elif c == "h":
                q[0] = base[0]+num(1)[0]
            else:
                q[1] = base[1]+num(1)[0]
            out.append(q)
            p, last = q, None
            continue
        if c == "a":
            r = num(2)
            tilt, large, sweep = np.radians(num(1)[0]), num(1)[0], num(1)[0]
            q = base+num(2)
            out += list(arc(p, q, np.abs(r), tilt, large, sweep, k))
            p, last = q, None
            continue
        if c in "cs":
            a = base+num(2) if c == "c" else (2*p-last if last is not None else p)
            b, q = base+num(2), base+num(2)
            last = b
        elif c == "q":
            m, q = base+num(2), base+num(2)
            a, b, last = p+2/3*(m-p), q+2/3*(m-q), None
        else:
            raise ValueError("SVG command "+cmd)
        t = np.linspace(0, 1, k+1)[1:, None]
        out += list((1-t)**3*p+3*(1-t)**2*t*a+3*(1-t)*t*t*b+t**3*q)
        p = q
    return np.array(out)


def ring(p, n=N):
    p = p[np.r_[True, np.linalg.norm(np.diff(p, axis=0), axis=1) > 1e-6]]
    if np.linalg.norm(p[0]-p[-1]) > 1e-6:
        p = np.vstack((p, p[:1]))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    u = np.arange(n)*s[-1]/n
    return np.column_stack([np.interp(u, s, p[:, k]) for k in (0, 1)]), s[-1]


def drawing(layout):
    text = (DRAWN/f"{layout}.svg").read_text("utf-8")
    parts = [path(d) for d in re.findall(r'\sd="([^"]+)"', text)]
    return max((ring(p) for p in parts), key=lambda r: r[1])[0]


def axis(site):
    d = load(STAGE/f"data/atlas/{site}.json")
    return ring(np.array(d["points"])[:, [0, 2]])


def solve(a, b, w, affine):
    """Least squares a -> b."""
    if affine:
        m = np.column_stack((a, np.ones(len(a))))*np.sqrt(w)[:, None]
        return np.linalg.lstsq(m, b*np.sqrt(w)[:, None], rcond=None)[0]
    ca, cb = (a*w[:, None]).sum(0)/w.sum(), (b*w[:, None]).sum(0)/w.sum()
    x, y = a-ca, b-cb
    u, s, vt = np.linalg.svd((x*w[:, None]).T@y)
    d = np.diag([1, np.sign(np.linalg.det(u@vt))])
    r = u@d@vt
    k = (s*np.diag(d)).sum()/(w*(x*x).sum(1)).sum()
    return np.vstack((k*r, cb-ca@(k*r)))


def register(layout, site, km):
    """Robust ICP from many turns. North is up in most, not all, drawings."""
    a = drawing(layout)
    ref, length = axis(site)
    tree = cKDTree(ref)
    apply = lambda m, p: np.column_stack((p, np.ones(len(p))))@m
    own = np.linalg.norm(np.diff(np.vstack((a, a[:1])), axis=0), axis=1).sum()
    scale = km*1000/own
    # Correlate the drawing with the present road for every turn and a few
    # scales. The published length fixes the scale to a few percent.
    cell = 14.
    span = (np.vstack((ref, )).max(0)-ref.min(0)).max()+scale*np.ptp(a, axis=0).max()
    n = int(2**np.ceil(np.log2(span/cell+8)))
    def plot(p):
        img = np.zeros((n, n), "f4")
        k = np.floor(p/cell).astype(int) % n
        img[k[:, 1], k[:, 0]] = 1
        return img
    target = np.fft.rfft2(cv.GaussianBlur(plot(ref-ref.min(0)), (0, 0), 1.1))
    seeds = []
    for turn in np.radians(np.arange(0, 360, 4)):
        for k in (.94, .97, 1, 1.03, 1.06):
            r = k*scale*np.array([[np.cos(turn), np.sin(turn)], [-np.sin(turn), np.cos(turn)]])
            p = a@r
            low = p.min(0)
            c = np.fft.irfft2(target*np.conj(np.fft.rfft2(plot(p-low))), (n, n))
            y, x = np.unravel_index(c.argmax(), c.shape)
            t = np.array([x-n if x > n/2 else x, y-n if y > n/2 else y])*cell
            seeds.append((c.max(), -turn, np.vstack((r, ref.min(0)+t-low))))
    seeds.sort(key=lambda v: -v[0])
    best = None
    for _, _, m in seeds[:24]:
        for k in range(40):
            q = apply(m, a[::3])
            d, j = tree.query(q)
            w = 1/(1+(d/(30 if k < 12 else 9))**2)**2+1e-9
            m = solve(a[::3], ref[j], w, False)
        got = np.linalg.norm(m[0])/scale
        d, _ = tree.query(apply(m, a))
        score = np.mean(np.exp(-(d/7)**2))-3*max(0, abs(got-1)-.04)
        if best is None or score > best[0]:
            best = score, m
    m = best[1]
    for k in range(40):
        q = apply(m, a)
        d, j = tree.query(q)
        w = 1/(1+(d/6)**2)**2+1e-9
        # The affine step needs the kept part to span the site.
        m = solve(a, ref[j], w, k > 20 and np.mean(d < 12) > .6)
    q = apply(m, a)
    d, _ = tree.query(q)
    return q, d, ref, length


def dense(p):
    return np.vstack((p, p[:1]))


def picture(layout, site, q, d, ref):
    from atlasgeo import Venue
    v = Venue(site, False)
    lo, hi = np.vstack((q, ref)).min(0)-120, np.vstack((q, ref)).max(0)+120
    k = 700/(hi-lo).max()
    size = 700
    g = (np.arange(size)+.5)/k
    x, y = np.meshgrid(lo[0]+g, lo[1]+g)
    img = cv.imread(str(v.photo))
    uv = (v.project(np.dstack((x, y)))*len(img)-.5).astype("f4")
    out = cv.remap(img, uv[..., 0], uv[..., 1], cv.INTER_LINEAR)
    line = lambda p, c, t: cv.polylines(out, [np.round((dense(p)-lo)*k*8).astype("i4")], False, c, t, cv.LINE_AA, 3)
    line(ref, (0, 255, 255), 1)
    line(q, (60, 60, 255), 1)
    cv.putText(out, f"{layout} on {site}  med {np.median(d):.1f} m", (6, 18), 0, .5, (255, 255, 255), 1, cv.LINE_AA)
    return out


def job(a):
    layout, site, km = a
    q, d, ref, length = register(layout, site, km)
    arc = np.linalg.norm(np.diff(dense(q), axis=0), axis=1).sum()
    return a, q, d, ref, arc


if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor
    ap = argparse.ArgumentParser()
    ap.add_argument("only", nargs="*")
    ap.add_argument("--sheet")
    a = ap.parse_args()
    rows = load(HERE/"wanted.json")
    todo = [(r["layout"], r["site"], r["km"]) for r in rows if not a.only or r["layout"] in a.only]
    pics = []
    out = CACHE/"atlas-periods"
    out.mkdir(exist_ok=True)
    with ProcessPoolExecutor(8) as pool:
        for (layout, site, km), q, d, ref, arc in pool.map(job, todo):
            print(f"{layout:22} on {site:3}  length {arc:7.0f} / {km*1000:6.0f}  median {np.median(d):5.1f}  <8 m {np.mean(d<8)*100:3.0f}%  <20 m {np.mean(d<20)*100:3.0f}%")
            (out/f"{layout}.fit.json").write_text(json.dumps(dict(layout=layout, site=site, points=q.round(2).tolist(), offM=d.round(1).tolist())))
            if a.sheet:
                pics.append(picture(layout, site, q, d, ref))
    if pics:
        while len(pics) % 3:
            pics.append(np.zeros_like(pics[0]))
        cv.imwrite(a.sheet, np.vstack([np.hstack(pics[i:i+3]) for i in range(0, len(pics), 3)]), [cv.IMWRITE_JPEG_QUALITY, 85])
