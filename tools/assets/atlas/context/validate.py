"""RF-3D-02/03 RNF-05/07 §7.2. Verify the surveyed stands independently.
Run review.mjs first. Flags non-simple terraces, contradictory source
coordinates, front/rear discontinuities, overlapping seats and track intrusion.
"""
from pathlib import Path
import hashlib
import sys
import argparse

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from atlasgeo import CACHE, STAGE, np, shp, load, footprint

DIRECTORY = Path(__file__).parent / "stands"
HISTORY = Path(__file__).parent / "history"
CURRENT = CACHE / "atlas-context"
AREAS = {"wood", "paved", "water", "building", "canopy", "parking", "sand", "grass"}


def check_photo(survey):
    i = survey["id"]
    choices = [CACHE / group / f"{i}{suffix}" for group, suffix in
               [("atlas-ortho", ""), ("atlas-ortho-draft", ".previous"),
                ("atlas-naip", ".wide"), ("atlas-naip", ".period"), ("atlas-naip", "")]]
    for stem in choices:
        raster = Path(str(stem)+".jpg")
        if not raster.exists():
            continue
        with raster.open("rb") as f:
            if hashlib.file_digest(f, "sha256").hexdigest() != survey["sha256"]:
                continue
        info = load(Path(str(stem)+".json"))
        if info["bbox"] != survey["bbox"] or info["width"] != survey["pixels"]:
            continue
        dates = sorted({f["date"] for f in info.get("flights", [])})
        if dates and dates != survey.get("dates"):
            continue
        return True
    return False


def inspect(site, args):
    number = site["id"]
    name = str(number) + ".json"
    survey = load(DIRECTORY / name) if (DIRECTORY / name).exists() else None
    history = load(HISTORY / name) if (HISTORY / name).exists() else None
    errors = []
    for label, src in [("grandstand", survey), ("historic", history)]:
        if src and (src["id"] != number or (args.photos and not check_photo(src))):
            errors.append(f"{label} reference")
    layout = load(STAGE / "data/atlas" / name)
    line = np.asarray(layout["points"])[:, [0, 2]]
    if layout["closed"]:
        line = np.vstack([line, line[0]])
    lane = shp.LineString(line)
    region = lane.buffer(site["width"] / 2)
    raw = load((CURRENT if args.final else CURRENT / "confirmed") / name)
    if not np.allclose(raw["origin"], [site["lon"], site["lat"]], rtol=0, atol=1e-8):
        errors.append("origin")
    all_seats = [f for f in raw["features"] if f["kind"] == "grandstand"]
    blocks = [f for f in all_seats if f["source"] == "Orthophoto"]
    if len(blocks) != (len(survey["features"]) if survey else 0):
        errors.append("count")
    smallest = float("inf")
    prior = [("base", footprint(f)) for f in all_seats if f["source"] != "Orthophoto"]
    structures = [footprint(f) for f in raw["features"] if f["kind"] in {"building", "canopy"}]
    tree = shp.STRtree(structures)
    pits = [shp.LineString(f["points"]).buffer((f.get("width") or 7.5)*.5)
            for f in raw["features"] if f["kind"] == "pit"]
    for k, f in enumerate(blocks, 1):
        p = np.array(f["points"])
        n = f["front"]
        block = shp.Polygon(p)
        if not block.is_valid or block.area < 3 or n*2 != len(p):
            errors.append(f"{k} polygon {shp.is_valid_reason(block)}")
            continue
        clearance = round(block.distance(lane) - site["width"] / 2, 2)
        smallest = min(smallest, clearance)
        if clearance < 0:
            errors.append(f"{k} lane {clearance}m ({block.intersection(region).area:.1f}m2)")
        if any(block.intersection(pit).area > 1 for pit in pits):
            errors.append(f"{k} intersects pit lane")
        for j in range(1, n):
            section = shp.Polygon([p[j-1], p[j], p[-1-j], p[-j]])
            if not section.is_valid or section.area < .1:
                errors.append(f"{k}.{j} rail")
        for label, other in prior:
            shared = block.intersection(other).area
            if shared > .25:
                errors.append(f"{k}/{label} overlap {shared:.1f}m2")
        prior.append((k, block))
        for index in tree.query(block, predicate="intersects"):
            other = structures[index]
            shared = block.intersection(other).area
            if args.buildings and shared > max(4, .10*min(block.area, other.area)):
                print("Check", number, k, f"building {index} {shared:.0f}m2")
        if args.facing:
            front = shp.LineString(p[:n]).distance(lane)
            back = shp.LineString(p[n:]).distance(lane)
            if back + 2 < front:
                print("Check", number, k, f"rear closer by {front-back:.1f}m")
    historic = [f for f in raw["features"] if f.get("historic")]
    if history:
        expected = [f for f in history["features"] if f["kind"] != "remove"]
        if len(historic) != len(expected):
            errors.append("historical count")
        for i, mask in enumerate(history["features"]):
            if mask["kind"] == "remove" and not shp.Polygon(mask["coordinates"]).is_valid:
                errors.append(f"invalid removal mask {i}")
        for i, f in enumerate(historic):
            kind, points = f["kind"], f["points"]
            label = f"{kind} #{i}"
            if kind not in AREAS:
                if not shp.LineString(points).is_simple:
                    errors.append(label+" crosses itself")
                continue
            polygon = shp.Polygon(points)
            if not polygon.is_valid or polygon.area < 1:
                errors.append(label+" "+shp.is_valid_reason(polygon))
                continue
            if kind not in {"building", "water", "canopy"}:
                continue
            if polygon.intersects(region):
                errors.append(label+" overlaps raceway")
            for k, other in prior:
                if polygon.intersection(other).area > 2:
                    errors.append(label+f" overlaps stand {k}")
            for j in tree.query(polygon, predicate="intersects"):
                other = structures[j]
                if not polygon.equals(other) and polygon.intersection(other).area > 0.1 * min(polygon.area, other.area):
                    errors.append(label+f" overlaps structure {j}")
    if errors:
        print("Issues", number, *errors)
    return len(errors), len(blocks), smallest, len(historic)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ids", type=int, nargs="*")
    parser.add_argument("--photos", action="store_true")
    parser.add_argument("--buildings", action="store_true")
    parser.add_argument("--facing", action="store_true")
    parser.add_argument("--final", action="store_true")
    args = parser.parse_args()
    ids = {int(p.stem) for d in (DIRECTORY, HISTORY) for p in d.glob("*.json")}
    if args.ids:
        ids = ids.intersection(args.ids)
    results = [inspect(s, args) for s in load(STAGE / "data/atlasCatalog.json")
               if s["id"] in ids]
    if not results or len(results) != len(ids):
        raise SystemExit("Missing site metadata")
    errors, stands, gap, historic = zip(*results)
    print(len(results), "venues", sum(stands), "blocks", sum(historic), "historical features",
          min(gap), "m clearance", sum(errors), "issues")
    if sum(errors):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
