"""RF-3D-03 RF-SIM-07 RNF-07. Where the kerbs of every Atlas model lie, for the race engine.

python trackside/kerb_zones.py

Reads the built kerb mesh of each scene and writes data/atlasKerbs.json: per layout, the side (+ right),
the start and end of each kerb in shares of the lap, and its inner edge in metres from the axis. The engine lets a car in a fight use them.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from atlasgeo import np
from scipy.spatial import cKDTree

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
CACHE = ROOT/"tools/assets/.cache"
DATA = ROOT/"overcut/frontend/src/modules/overcutManager/data"
STEP, FINE, GAP, SHORT, NEAR = 1., .25, 4., 5., 22.   # metres: raster, lap samples, joined gap, shortest kerb kept, widest road edge


def mesh(folder):
    parts = [np.fromfile(f, "<f4").reshape(-1, 3) for f in sorted(folder.glob("atlas-*kerb*.position"))]
    return np.vstack(parts)[:, [0, 2]].astype(float) if parts else None


def spans(points, lap):
    p = np.array(points, float)[:, [0, 2]]
    ring = np.vstack((p, p[:1]))
    at = np.r_[0, np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=1))]
    total = at[-1]
    n = int(np.ceil(total/STEP))
    s = np.arange(0, total, FINE)
    axis = np.column_stack([np.interp(s, at, ring[:, k]) for k in (0, 1)])
    ahead = np.roll(axis, -1, axis=0)-np.roll(axis, 1, axis=0)
    ahead /= np.linalg.norm(ahead, axis=1)[:, None]
    _, j = cKDTree(axis).query(lap)
    rel = lap-axis[j]
    # + = right of travel, normal (-dz, dx), as engine/racingLineSolver.js.
    off = -ahead[j, 1]*rel[:, 0]+ahead[j, 0]*rel[:, 1]
    cell = (s[j]/STEP).astype(int) % n
    out = []
    for side in (-1, 1):
        mine = (off*side > 0) & (np.abs(off) < NEAR)
        edge = np.full(n, np.inf)
        np.minimum.at(edge, cell[mine], np.abs(off[mine]))
        idx = np.flatnonzero(np.isfinite(edge))
        if not len(idx):
            continue
        runs = np.split(idx, np.flatnonzero(np.diff(idx)*STEP > GAP)+1)
        if len(runs) > 1 and (runs[0][0]+n-runs[-1][-1])*STEP <= GAP:
            runs[0] = np.r_[runs.pop(), runs[0]+n]
        for r in runs:
            if (r[-1]-r[0]+1)*STEP >= SHORT:
                out.append([side, round(float(r[0]*STEP/total) % 1, 5), round(float((r[-1]+1)*STEP/total) % 1, 5),
                            round(float(np.median(edge[r % n])), 2)])
    return sorted(out, key=lambda z: z[1]), float(np.quantile(np.abs(off), .95))


def main():
    rows, far = {}, []
    variants = json.loads((HERE.parent/"periods/layouts/variants.json").read_text(encoding="utf-8"))
    variants = variants if isinstance(variants, list) else variants.get("layouts", variants)
    variants = variants if isinstance(variants, list) else [dict(id=k, **v) for k, v in variants.items()]
    base = {int(v["id"]): int(v["base"]) for v in variants}
    for site in json.loads((DATA/"atlasCatalog.json").read_text(encoding="utf-8")):
        i = site["id"]
        folder = (CACHE/f"atlas-mirror/{i}/tools/assets/.cache/atlas-stage/scene/{base[i]}" if i in base else CACHE/f"atlas-stage/scene/{i}")
        points = mesh(folder)
        if points is None:
            continue
        course = json.loads((DATA/f"atlas/{i}.json").read_text(encoding="utf-8"))
        found, worst = spans(course["points"], points)
        if worst > NEAR:
            far.append((i, round(worst, 1)))
        rows[str(i)] = found
    if len(far) > 3:
        raise ValueError(f"kerbs away from the road: {far}")
    print("also kerbs on side roads, left out:", far)
    text = "{\n"+",\n".join(f"  {json.dumps(k)}: {json.dumps(v, separators=(',', ':'))}" for k, v in rows.items())+"\n}\n"
    (DATA/"atlasKerbs.json").write_text(text, encoding="utf-8", newline="\n")
    print(len(rows), "layouts,", sum(map(len, rows.values())), "kerbs,", len(text), "bytes")


if __name__ == "__main__":
    sys.exit(main())
