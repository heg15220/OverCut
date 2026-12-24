"""RF-3D-02 RNF-07 SRS §7.2. Read kerb colours off the aerial photograph.

Samples the strip just outside the painted line in every corner and splits
the clearly tinted pixels by hue. A photograph coarser than 0.7 m per pixel
cannot resolve a kerb and is reported as such, never guessed.
python trackside/kerb_audit.py [ids]
"""
import sys
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from atlasgeo import CACHE, STAGE, Venue, cv, np, load, save

HUES = (("red", 345, 16), ("orange", 16, 40), ("yellow", 40, 66), ("green", 90, 175), ("blue", 185, 262))


def audit(i):
    site = Venue(i, False)
    meta = load(CACHE/f"atlas-ortho/{i}.json")
    img = cv.imread(str(CACHE/f"atlas-ortho/{i}.jpg"))
    pitch = meta["size"]/img.shape[1]
    row = dict(id=i, name=site.site["name"], source=meta["source"], metresPerPixel=round(pitch, 2))
    if pitch > .7:
        return dict(row, usable=False)
    f = site.frames
    xy, n = f[:, :2], f[:, 3:5]
    d = np.linalg.norm(np.diff(xy, axis=0), axis=1)
    s = np.r_[0, d.cumsum()]
    t = np.arange(0, s[-1], .4)
    P = np.column_stack([np.interp(t, s, c) for c in xy.T])
    N = np.column_stack([np.interp(t, s, c) for c in n.T])
    T = np.gradient(P, axis=0)
    a = np.unwrap(np.arctan2(T[:, 1], T[:, 0]))
    k = np.abs(np.convolve(np.gradient(a)/.4, np.ones(41)/41, "same")) > 1/260
    offs = np.arange(-1.2, 2.4, .3)
    q = (P[k][:, None, None]+N[k][:, None, None]*(np.array([-1, 1])[None, :, None]*(site.width/2+offs[None, None]))[..., None]).reshape(-1, 2)
    uv = site.project(q)*img.shape[1]-.5
    uv = uv[:len(uv)//1000*1000].astype("f4").reshape(-1, 1000, 2)   # OpenCV caps a side at 32767
    px = cv.remap(img, uv[..., 0].copy(), uv[..., 1].copy(), cv.INTER_LINEAR).reshape(-1, 3)
    hsv = cv.cvtColor(px[None], cv.COLOR_BGR2HSV)[0].astype(int)
    H, S, V = hsv[:, 0]*2, hsv[:, 1], hsv[:, 2]
    out = {}
    for name, a0, a1 in HUES:
        hue = (H >= a0) | (H < a1) if a0 > a1 else (H >= a0) & (H < a1)
        m = hue & (S > (95 if name in ("green", "yellow", "orange") else 80)) & (V > 80)
        if m.sum() > 25:
            out[name] = [int(m.sum()), "#%02x%02x%02x" % tuple(int(v) for v in np.median(px[m], axis=0)[::-1])]
    out["white"] = [int(((V > 205) & (S < 32)).sum()), "#f0f0ec"]
    return dict(row, usable=True, samples=len(px), tones=out)


if __name__ == "__main__":
    cat = [s for s in load(STAGE/"data/atlasCatalog.json") if s["available"] and s["surface"] == "asphalt" and s["kind"] in ("road", "street")]
    ids = [int(v) for v in sys.argv[1:]] or [s["id"] for s in cat]
    with ProcessPoolExecutor(5) as pool:
        rows = list(pool.map(audit, ids))
    save(STAGE/"qa/kerbs.json", rows)
    for r in rows:
        print(r["id"], r["name"][:34], r["metresPerPixel"], "sin resolucion" if not r["usable"] else {k: v for k, v in r["tones"].items()})
