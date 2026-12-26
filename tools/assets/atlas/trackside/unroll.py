"""RF-3D-02/03 SRS §7.2. Unrolled evidence strips for reading barriers by eye.

One row per venue: the orthophoto from the inner (or a chosen) edge of the lap
outwards, and below it the laser returns above ground. A real wall is a thin
continuous line at a steady distance. Lap metres are printed every 100 m.

    python trackside/unroll.py --out sheet.jpg [--hand in|out|left|right] ids...
"""
import argparse
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from atlasgeo import CACHE, STAGE, Venue, cv, load, np


def frame(site, reach, px, hand):
    f = site.ribbons
    L = f[-1, 9]
    s = np.linspace(0, L, px, endpoint=False)
    at = lambda c: np.interp(s, f[:, 9], f[:, c])
    area = np.sum(f[:-1, 0]*f[1:, 1]-f[:-1, 1]*f[1:, 0])
    inner = -1 if area < 0 else 1
    side = {"left": -1, "right": 1, "in": inner, "out": -inner}[hand]
    half = at(10)
    off = np.linspace(-3, reach, round((reach+3)*3))
    xy = np.column_stack((at(0), at(1)))[None]+side*np.column_stack((at(3), at(4)))[None]*(half[None]+off[:, None])[..., None]
    return s, off, xy, side


def strip(number, reach, px, hand):
    site = Venue(number)
    s, off, xy, side = frame(site, reach, px, hand)
    img = cv.imread(str(site.photo))
    uv = (site.project(xy)*len(img)-.5).astype("f4")
    a = cv.remap(img, uv[..., 0], uv[..., 1], cv.INTER_CUBIC, borderMode=cv.BORDER_REPLICATE)
    a = cv.createCLAHE(2., (2, 12)).apply(cv.cvtColor(a, cv.COLOR_BGR2GRAY))
    a = cv.cvtColor(a, cv.COLOR_GRAY2BGR)
    rows = [a]
    l = site.lidar
    if l.present and l.ground is not None and not l.indoor:
        g = ((xy-l.origin)/l.step-.5).astype("f4")
        pick = lambda v: cv.remap(np.asarray(v, "f4"), g[..., 0], g[..., 1], cv.INTER_NEAREST, borderMode=cv.BORDER_CONSTANT, borderValue=0)
        h = pick(l.height)
        if h.max() > 60:
            h = h-pick(l.ground)
        rows.append(cv.applyColorMap((h.clip(0, 4)*63).astype("u1"), cv.COLORMAP_INFERNO))
    # Lane and lap ruler.
    pit = STAGE/f"scene/{number}/pit.json"
    if pit.exists():
        q = np.array(load(pit)["points"])
        f = site.ribbons
        from scipy.spatial import cKDTree
        d, k = cKDTree(f[:, :2]).query(q)
        lat = side*((q-f[k, :2])*f[k, 3:5]).sum(1)-f[k, 10]
        for x, y in zip(f[k, 9]/f[-1, 9]*px, (lat+3)*3):
            if 0 <= y < len(a):
                cv.circle(a, (int(x), int(y)), 1, (60, 220, 60), -1)
    found = Path(__file__).with_name("laser_walls.json")
    walls = load(found).get(str(number), {}).get("walls", []) if found.exists() else []
    f = site.ribbons
    for w in walls:
        if w["side"] != side:
            continue
        q = np.array(w["points"])
        d = np.linalg.norm(q[:, None]-f[None, :, :2], axis=2)
        # Restrict the projection to the stations the wall was read from.
        d[:, (f[:, 9] < w["fromM"]-4) | (f[:, 9] > w["toM"]+4)] = 1e9
        k = d.argmin(1)
        lat = side*((q-f[k, :2])*f[k, 3:5]).sum(1)-f[k, 10]
        line = np.column_stack((f[k, 9]/f[-1, 9]*px, (lat+3)*3)).astype("i4")
        cv.polylines(rows[0], [line], False, (255, 200, 0), 1)
    out = np.vstack(rows)
    for m in range(0, int(site.ribbons[-1, 9]), 100):
        x = int(m/site.ribbons[-1, 9]*px)
        cv.line(out, (x, 0), (x, 7), (0, 255, 255), 1)
        if m % 200 == 0:
            cv.putText(out, str(m), (x+2, 10), 0, .32, (0, 255, 255), 1)
    head = np.zeros((14, px, 3), "u1")
    info = f"{number} {site.site['name'].encode('ascii','replace').decode()}  {hand}  photo + laser {l.info.get('date') if l.present else '-'} step {l.step if l.present else '-'}"
    cv.putText(head, info, (4, 11), 0, .4, (255, 255, 255), 1)
    return np.vstack((head, out))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="+", type=int)
    ap.add_argument("--out", required=True)
    ap.add_argument("--hand", default="in")
    ap.add_argument("--reach", type=float, default=45)
    ap.add_argument("--width", type=int, default=1500)
    a = ap.parse_args()
    cv.imwrite(a.out, np.vstack([strip(i, a.reach, a.width, a.hand) for i in a.ids]), [cv.IMWRITE_JPEG_QUALITY, 88])
