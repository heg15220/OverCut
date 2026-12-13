"""RF-SIM-10, RF-3D-02/03/04, RNF-05/07, SRS §7.2.

Reproduce the 2014 Atlas grid and the first two seconds of all launches.
Requires Blender's Python, the local Atlas dependencies and Node.js.
"""
import argparse
import csv
import json
from pathlib import Path
import subprocess
import sys
import time

TOOLS = Path(__file__).resolve().parent
CACHE = TOOLS.parents[1] / ".cache"
sys.path.insert(0, str(CACHE / "atlas-libs"))
sys.dont_write_bytecode = True

import numpy as np
from geometry import Fleet, Road, read, visual_checks


def worker_checks(root, code, run, fps, road, fleet):
    n = run["n"]
    frames = np.fromfile(root / f"view-{code}-{n}.f32", "<f4").reshape((2*fps, n, 8))
    assert np.isfinite(frames).all()
    assert len(run["samples"]) == 8
    weave = 0.
    for sample in run["samples"]:
        at = frames[round(fps*sample["t"])-1]
        for j, p in enumerate(sample["row"]):
            observed = at[j, :2].astype(float)
            expected = np.linalg.norm(observed-[p["vx"], p["vz"]])
            assert expected < .0004, ("worker mismatch", code, n, j, sample["t"], expected)
            delta = np.linalg.norm(observed-[p["x"], p["y"]])
            if delta > .001:
                assert run["wet"] and p["weave"], ("unexpected visual offset", code, j)
                weave = max(weave, float(delta))
    candidates = visual_checks(road, fleet, run, frames)
    return dict(viewSamples=len(frames)*n, pairCandidates=candidates, wetWeave=weave,
                maxCorrection=run["peakPush"])


def minima(metrics):
    return {key: round(float(value.min()), 5) if np.isfinite(value).any() else None
            for key, value in metrics.items()}


def venue(root, code, fleet, config):
    game = read(root / f"race-{code}.json")
    data = read(root / f"road-{code}.json")
    assert game["id"] == code == data["id"]
    source = read(CACHE / "atlas-stage" / "scene" / str(code) / "web.json")
    assert source["sha256"] == data["sha"], "GLB changed during test"
    road = Road(root, data)
    assert [r["n"] for r in game["games"]] == config["fieldSizes"]
    assert all(r["current"]["inBox"] for r in data["marks"]), "misaligned baked marks"
    assert all(r["inBox"] for r in data["extras"]), "misaligned extra marks"
    rows = []
    for run in game["games"]:
        n = run["n"]
        assert len(run["slots"]) == len(run["start"]) == n
        extras = [t for t in data["extras"] if t["n"] == n]
        assert len(data["marks"])+len(extras) == (0 if game["surface"] == "dirt" else n)
        heights = road.marks(extras)
        current = road.measure([t["center"] for t in run["slots"]], fleet, n)
        before = road.measure([t["prev"] for t in run["slots"]], fleet, n)
        positions = [p for sample in run["samples"] for p in sample["row"]]
        assert len(positions) == 8*n
        dynamic = road.measure(positions, fleet, n)
        row = dict(id=code, name=game["name"], n=n, kind=game["kind"], surface=game["surface"],
                   width=game["width"], baked=len(data["marks"]), extra=len(extras),
                   mismatchedBefore=sum(not p["before"]["inBox"] for p in data["marks"]),
                   markMin=min(heights, default=None), markMax=max(heights, default=None),
                   parkedClose=int(np.sum(current["edge"] < .5)),
                   priorClose=int(np.sum(before["edge"] < .5)), engineSamples=len(positions))
        for name, result in [("prior", before), ("parked", current), ("launch", dynamic)]:
            row.update({name+k.title(): v for k, v in minima(result).items()})
        row.update(worker_checks(root, code, run, config["fps"], road, fleet))
        rows.append(row)
    return rows


def summary(rows, config):
    report = dict(venues=len(config["ids"]), mode=config["mode"], seed=config["seed"],
                  year=config["year"], models=len(config["cars"]), groups={})
    for n in config["fieldSizes"]:
        data = [r for r in rows if r["n"] == n]
        assert [r["id"] for r in data] == config["ids"]
        order = ["prior", "parked", "launch"]
        low = {}
        for key in ["markMin"]+[a+b for a in order for b in ["Edge", "Tread", "Wall", "Gap"]]:
            low[key] = min((r[key] for r in data if r[key] is not None), default=None)
        stats = {k: sum(r[k] for r in data) for k in (
            "baked", "extra", "mismatchedBefore", "engineSamples", "viewSamples",
            "priorClose", "parkedClose", "pairCandidates"
        )}
        stats.update(minima=low, markMax=max((r["markMax"] for r in data if r["extra"]), default=None),
                     wetWeaveIds=[r["id"] for r in data if r["wetWeave"]],
                     maxCorrection=max(r["maxCorrection"] for r in data))
        report["groups"][n] = stats
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--published", action="store_true", help="check the installed frontend layouts")
    parser.add_argument("--check-only", action="store_true", help="reuse previously extracted meshes and poses")
    parser.add_argument("ids", type=int, nargs="*", help="closed circuit IDs, default is the entire catalogue")
    args = parser.parse_args()
    if not __debug__:
        raise RuntimeError("Run without Python -O, assertions are required")
    mode = ("published" if args.published else "staged") + ("-subset" if args.ids else "")
    root = CACHE / "atlas-grid" / mode
    start = time.monotonic()
    if not args.check_only:
        flags = (["--published"] if args.published else []) + list(map(str, args.ids))
        for script in ("launch.mjs", "mesh.mjs"):
            print(f"[{time.monotonic()-start:6.1f}s] {script}", flush=True)
            subprocess.run(["node", str(TOOLS / script), *flags], check=True)
    config = read(root / "config.json")
    assert config["mode"] == mode and config["fieldSizes"] == [20, 22] and config["fps"] == 60
    assert (config["ids"] == sorted(args.ids)) if args.ids else len(set(config["ids"])) == 149
    fleet = Fleet(root, config["cars"])
    rows = []
    for code in config["ids"]:
        try:
            rows.extend(venue(root, code, fleet, config))
        except Exception as error:
            raise RuntimeError(f"Atlas grid QA failed at circuit {code}") from error
        if code % 25 == 0:
            print(f"[{time.monotonic()-start:6.1f}s] checked {code}", flush=True)
    report = summary(rows, config)
    (root / "audit-summary.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    with (root / "audit-grid.csv").open("w", encoding="utf-8-sig", newline="") as fp:
        writer = csv.DictWriter(fp, fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)
    print("Verified", len(config["ids"]), "circuits,", len(rows), "race fields,",
          sum(r["viewSamples"] for r in rows), "interpolated positions")
    print("See audit-summary.json and audit-grid.csv in", root)


if __name__ == "__main__":
    main()
