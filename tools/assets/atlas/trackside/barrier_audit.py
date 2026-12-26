"""RF-3D-02/03 SRS §7.2. Which metres of each lap have no barrier in the built scene.

Reads the exported vertex buffers, not the build statistics. Every metre of
the lap looks outwards on both hands for the first wall, rail, fence, cushion
or building, and compares it with the barriers mapped for the venue.

    python trackside/barrier_audit.py [ids] [--tag NAME] [--jobs 8]
"""
import argparse
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from atlasgeo import CACHE, STAGE, cv, load, np, save, selection

BARRIER = ("steel", "concrete", "wire", "rail", "hedge", "wall-units", "fence-steel", "fence-mesh",
           "tyre-barrier", "foam-barrier", "bank-retaining", "tunnel", "venue-concrete", "pit-wall")
SOLID = ("facades", "relief-walls", "masonry", "stand-base", "towers", "landmark-masonry", "city-masonry",
         "infrastructure-masonry", "pit-bays", "grandstands", "clapboard", "district")
HARD = ("wall", "guard_rail", "retaining_wall")
CELL, REACH = .5, 95.
STEPS = np.arange(.25, REACH, CELL)


def triangles(root, name):
    p = root/f"atlas-{name}.position"
    if not p.exists():
        return None
    v = np.fromfile(p, "<f4").reshape(-1, 3)
    i = root/f"atlas-{name}.index"
    k = np.fromfile(i, "<u4").reshape(-1, 3) if i.exists() else np.arange(len(v)).reshape(-1, 3)
    return v[k]


def draw(root, names, origin, shape):
    out = np.zeros(shape, "u1")
    size = np.array(shape[::-1])*CELL
    for name in names:
        t = triangles(root, name)
        if t is None:
            continue
        q = t[:, :, [0, 2]]-origin
        q = q[((q.max(1) > 0) & (q.min(1) < size)).all(1)]
        q = np.rint(q/CELL*16).astype("i4")
        for tri in q:
            cv.polylines(out, [tri], True, 1, 1, shift=4)
    return out


def stretches(mask, closed):
    n = len(mask)
    if mask.all():
        return [[0, n]]
    if not mask.any():
        return []
    roll = int(np.argmin(mask)) if closed else 0
    m = np.r_[False, np.roll(mask, -roll), False].astype("i1")
    a, b = np.flatnonzero(np.diff(m) > 0), np.flatnonzero(np.diff(m) < 0)
    return [[int((x+roll) % n), int(y-x)] for x, y in zip(a, b)]


def audit(number):
    root = STAGE/"scene"/str(number)
    site = next(r for r in load(STAGE/"data/atlasCatalog.json") if r["id"] == number)
    site.update(load(STAGE/"data/atlas"/f"{number}.json"))
    d = load(root/"frames.json")
    f = np.array(d["ribbons"] if "ribbons" in d else d["frames"], float)
    half = f[:, 10] if f.shape[1] > 10 else np.full(len(f), site["width"]/2)
    s = np.arange(0, f[-1, 9], 1.)
    at = lambda c: np.interp(s, f[:, 9], c)
    xy = np.column_stack((at(f[:, 0]), at(f[:, 1])))
    nrm = np.column_stack((at(f[:, 3]), at(f[:, 4])))
    nrm /= np.linalg.norm(nrm, axis=1)[:, None]
    half = at(half)
    origin = xy.min(0)-REACH-20
    w, h = (np.ceil((xy.max(0)-xy.min(0)+2*REACH+40)/CELL)).astype(int)
    walls, solids = draw(root, BARRIER, origin, (h, w)), draw(root, SOLID, origin, (h, w))
    mapped = np.zeros_like(walls)
    context = CACHE/"atlas-context"/f"{number}.json"
    for g in load(context)["features"] if context.exists() else ():
        if g["kind"] == "barrier" and g.get("sub") in HARD and len(g["points"]) > 1:
            q = np.rint((np.asarray(g["points"], float)[:, :2]-origin)/CELL*16).astype("i4")
            cv.polylines(mapped, [q], False, 1, 2, shift=4)
    lap = np.zeros_like(walls)
    ring = np.rint((xy-origin)/CELL).astype("i4")
    cv.polylines(lap, [ring], bool(site["closed"]), 1, 3)
    closed = bool(site["closed"])
    sides = {}
    for side, label in ((-1, "left"), (1, "right")):
        p = xy[:, None]+side*nrm[:, None]*(half[:, None]+STEPS[None])[..., None]
        ij = np.rint((p-origin)/CELL).astype("i4")
        def first(raster):
            hit = raster[ij[..., 1].clip(0, h-1), ij[..., 0].clip(0, w-1)] > 0
            return np.where(hit.any(1), STEPS[hit.argmax(1)], np.inf)
        a, b, m, o = first(walls), first(solids), first(mapped), first(lap)
        # Another leg of the lap reached before any barrier: open infield.
        bare = np.minimum(a, b) > REACH
        between = bare & np.isfinite(o) | (o < np.minimum(a, b))
        lost = np.isfinite(m) & (np.minimum(a, b) > m+6)
        sides[label] = dict(bareM=int((bare | between).sum()), betweenLegsM=int(between.sum()),
                            mappedMissingM=int(lost.sum()), mappedM=int(np.isfinite(m).sum()),
                            onlyFacadeM=int((np.isfinite(b) & ~np.isfinite(a)).sum()),
                            medianM=round(float(np.median(a[np.isfinite(a)])), 1) if np.isfinite(a).any() else None,
                            gaps=[r for r in stretches(bare | between, closed) if r[1] >= 8],
                            lost=[r for r in stretches(lost, closed) if r[1] >= 8])
    return dict(id=number, name=site["name"], kind=site["kind"], surface=site["surface"], lapM=len(s), **sides)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="*", type=int)
    ap.add_argument("--tag", default="barriers")
    ap.add_argument("--jobs", type=int, default=8)
    a = ap.parse_args()
    ids = [i for i in selection(a.ids) if (STAGE/"scene"/str(i)/"frames.json").exists()]
    with ProcessPoolExecutor(a.jobs) as pool:
        rows = list(pool.map(audit, ids))
    out = STAGE/"qa"/f"{a.tag}.json"
    save(out, rows)
    print("id kind lap | left bare/between/lost | right bare/between/lost")
    for r in sorted(rows, key=lambda r: -(r["left"]["bareM"]+r["right"]["bareM"])/r["lapM"]):
        l, q = r["left"], r["right"]
        print(f'{r["id"]:4} {r["kind"]:9} {r["lapM"]:6} | {l["bareM"]:5} {l["betweenLegsM"]:5} {l["mappedMissingM"]:5} |'
              f' {q["bareM"]:5} {q["betweenLegsM"]:5} {q["mappedMissingM"]:5} | {r["name"][:40]}'.encode("ascii", "replace").decode())
