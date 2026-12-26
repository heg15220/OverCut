"""RF-3D-02/03 RNF-03/05/07 SRS §7.2. Survey a wider window around a venue.

The old Hockenheimring and the Österreichring leave the area surveyed for
the present course. The same public products are read again for a larger
square, in a tree of its own: .cache/atlas-wide/<venue>. Nothing in the
caches of the present venue is written, and `mirror.py` takes the survey
from here for the layouts that need it.

    python periods/layouts/window.py 52 60 [--from 3]
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import mirror
from mirror import ATLAS, CACHE, HERE, NODE, OWN, REPO, SHARED, junction, link, load, np, run, shp, write

ROOT = CACHE/"atlas-wide"
WINDOWS = load(HERE/"windows.json")         # venue: [x, z, size] in local metres
# Written while surveying, so they are copies and never links.
FRESH = ["atlas-ortho", "atlas-lidar", "atlas-distance", "atlas-hydro", "atlas-skyline", "atlas-canopy"]


def tree(i):
    top = ROOT/str(i)
    home = top/"tools/assets"
    junction(REPO/"overcut", top/"overcut")
    for f in ATLAS.parent.glob("*.*"):
        if f.is_file():
            link(f, home/f.name)
    for base, folders, names in os.walk(ATLAS):
        folders[:] = [d for d in folders if d not in ("node_modules", "__pycache__", "layouts")]
        for n in names:
            link(mirror.Path(base)/n, home/"atlas"/mirror.Path(base).relative_to(ATLAS)/n)
    junction(ATLAS/"context/node_modules", home/"atlas/context/node_modules")
    junction(ATLAS.parent/"node_modules", home/"node_modules")
    for name in [*SHARED, "atlas-ortho-las-libs", "atlas-ortho-surveys"]:
        junction(CACHE/name, home/".cache"/name)
    # Tiles are only added under the hash of their address. Plans are ours.
    for name in ("atlas-ortho-elevation", "atlas-ortho-docs"):
        for f in (CACHE/name).iterdir():
            if f.is_file() and not (home/".cache"/name/f.name).exists():
                if f.suffix == ".json":
                    (home/".cache"/name).mkdir(parents=True, exist_ok=True)
                    shutil.copy2(f, home/".cache"/name/f.name)
                else:
                    link(f, home/".cache"/name/f.name)
    out = home/".cache/atlas-context"
    out.mkdir(parents=True, exist_ok=True)
    for f in (CACHE/"atlas-context").iterdir():
        if f.is_dir() and f.name not in ("raw", "preview", "confirmed", "tmp"):
            junction(f, out/f.name)
        elif f.suffix == ".json" and not f.stem.isdigit() or f.stem == str(i):
            shutil.copy2(f, out/f.name)
    for name in FRESH:
        (home/".cache"/name/"raw").mkdir(parents=True, exist_ok=True)
    (home/".cache/atlas-stage/data/atlas").mkdir(parents=True, exist_ok=True)
    (home/".cache/atlas-sections").mkdir(exist_ok=True)
    site = next(s for s in load(ATLAS/"sites.json") if s["id"] == i)
    write(home/"atlas/sites.json", [{**site, "window": WINDOWS[str(i)]}])
    return home


def layout(home, i):
    """Present course, once for the terrain tiles and again on them."""
    sites = load(home/"atlas/sites.json")
    # The seed covers a circle whose radius follows the length of the course.
    write(home/"atlas/sites.json", [{**sites[0], "length": max(sites[0]["length"], WINDOWS[str(i)][2]*3.4)}])
    run(home, NODE, "elevation/fetch-webp.mjs", "--seed", i)
    write(home/"atlas/sites.json", sites)
    run(home, NODE, "build.mjs", i)
    run(home, NODE, "elevation/fetch-webp.mjs", i)
    run(home, NODE, "build.mjs", i)
    run(home, NODE, "frames.mjs", i)


def bbox(i, x, z, size):
    v = mirror.Venue(i, False)
    lon, lat = v.geographic(np.array([[x, z+size], [x+size, z]])).T
    north = np.arcsinh(np.tan(np.radians(lat)))*6378137
    east = np.radians(lon)*6378137
    return [east[0], north[0], east[1], north[1]]


def picture(home, i):
    x, z, size = WINDOWS[str(i)]
    out = home/".cache/atlas-ortho"
    for f in out.glob(f"{i}.*"):
        f.unlink()
    if i == 52:
        run(home, NODE, "orthophoto.mjs", i)
    else:
        # The regional reader starts from the frame of an earlier picture.
        write(out/f"{i}.json", dict(id=i, source="window", bbox=bbox(i, x, z, size), x=x, z=z, size=size, width=4096))
        shutil.copy2(CACHE/f"atlas-ortho/{i}.jpg", out/f"{i}.jpg")
        run(home, NODE, "orthos/regional.mjs", i)
        run(home, NODE, "orthos/regional.mjs", "--apply", i)
    got = load(out/f"{i}.json")
    assert (got["x"], got["z"], got["size"]) == (x, z, size) and got["source"] != "window", "No picture"


def both(home, i):
    """Mapped features beside the present and the older courses."""
    v = mirror.Venue(i, False)
    ids = [r["id"] for r in mirror.SPEC["layouts"] if r["base"] == i]
    old = [v.local(np.array(t["points"])) for t in load(ATLAS/"traces/periods.json") if t["id"] in ids]
    data = home/f".cache/atlas-stage/data/atlas/{i}.json"
    was = load(data)
    more = [[float(a), 0., float(b)] for p in old for a, b in p]
    write(data, {**was, "points": was["points"]+more})
    try:
        run(home, NODE, "context/provision.mjs", "--fetch", i)
        run(home, NODE, "context/extract.mjs", "--preview", i)
    finally:
        write(data, was)
    base = load(CACHE/f"atlas-context/{i}.json")
    found = load(home/f".cache/atlas-context/preview/{i}.json")
    def shape(f):
        p = np.array(f["points"])[:, :2]
        g = shp.make_valid(shp.Polygon(p)) if f["kind"] in mirror.AREAS and len(p) > 2 else shp.LineString(p) if len(p) > 1 else shp.Point(p[0])
        return g
    # The reviewed features stay. Only what was out of reach is added.
    kept = {}
    for f in base["features"]:
        kept.setdefault(f["kind"], []).append(shape(f))
    kept = {k: (shp.STRtree(g), g) for k, g in kept.items()}
    added = []
    for f in found["features"]:
        g = shape(f)
        index, geoms = kept.get(f["kind"], (None, []))
        near = [geoms[k] for k in index.query(g, predicate="dwithin", distance=1.)] if index is not None else []
        if f["kind"] in mirror.AREAS:
            fresh = sum(n.intersection(g).area for n in near) < .25*g.area
        else:
            fresh = not near or g.difference(shp.union_all(near).buffer(2)).length > .5*g.length and f["kind"] != "tree"
        if fresh:
            added.append(f)
    print(i, "context", len(base["features"]), "+", len(added), "of", len(found["features"]), flush=True)
    write(home/f".cache/atlas-context/{i}.json", {**base, "tiles": found["tiles"], "features": base["features"]+added})


def heights(home, i):
    py = sys.executable
    if i == 52:
        x, z, size = WINDOWS["52"]
        v = mirror.Venue(i, False)
        from pyproj import Transformer
        c = v.geographic(np.array([[x, z], [x+size, z], [x+size, z+size], [x, z+size]]))
        e, n = Transformer.from_crs(4326, 25832, always_xy=True).transform(*c.T)
        lo, hi = (np.floor((np.array([min(e), min(n)])-10)/1000).astype(int), np.floor((np.array([max(e), max(n)])+10)/1000).astype(int))
        # The published sheets are 2 km wide, from odd eastings and even northings.
        sheets = sorted({(a-(a+1) % 2, b-b % 2) for a in range(lo[0], hi[0]+1) for b in range(lo[1], hi[1]+1)})
        run(home, NODE, "orthos/baden.mjs", "--acquire", "--sheets="+",".join(f"{a}-{b}" for a, b in sheets))
    for step in (["orthos/surveys.py", "--acquire", i], ["orthos/elevations.py", i], ["orthos/terrain.py", i]):
        run(home, py, *step)


def far(home, i):
    run(home, NODE, "elevation/distance.mjs", i)
    for script in ("water/shoreline.mjs", "context/skyline.mjs"):
        run(home, NODE, script, "--fetch", i)
    run(home, sys.executable, "water/hydrography.py", i)
    run(home, sys.executable, "context/skyline.py", i)


def edges(home, i):
    """Fine tiles along the road of every period."""
    if i != 52:
        return
    v = mirror.Venue(i, False)
    file = home/f".cache/atlas-stage/scene/{i}/frames.json"
    was = load(file)
    ids = [r["id"] for r in mirror.SPEC["layouts"] if r["base"] == i]
    old = [v.local(np.array(t["points"])).tolist() for t in load(ATLAS/"traces/periods.json") if t["id"] in ids]
    write(file, {**was, "ribbons": was["ribbons"]+[p for o in old for p in o]})
    try:
        run(home, NODE, "trackside/detail.mjs", i)
    finally:
        write(file, was)


STEPS = [layout, picture, both, heights, far, edges]

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="+", type=int)
    ap.add_argument("--from", dest="first", type=int, default=0)
    a = ap.parse_args()

    def one(i):
        try:
            home = tree(i)
            for k, step in enumerate(STEPS):
                if k >= a.first:
                    step(home, i)
                    print(i, k, step.__name__, "done", flush=True)
        except Exception as e:
            print(i, "FAILED", type(e).__name__, e, flush=True)
            return 1
    with ThreadPoolExecutor(2) as pool:
        sys.exit(max(r or 0 for r in pool.map(one, a.ids)))
