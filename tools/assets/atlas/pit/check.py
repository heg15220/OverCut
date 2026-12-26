"""RF-SIM-10/12, RF-3D-02/03/04, RNF-05/07, SRS §7.2.

Audit the race fast lane, both joins and the working lane at every 2014
custom (20) and capacity-control (22) team stall. Only writes to .cache.
"""
import argparse
import csv
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

TOOLS = Path(__file__).resolve().parent
CACHE = TOOLS.parents[1] / ".cache"
MANAGER = TOOLS.parents[3] / "overcut/frontend/src/modules/overcutManager/data"
sys.dont_write_bytecode = True
sys.path.insert(0, str(CACHE / "atlas-libs"))

import numpy as np
from geometry_audit import Obstacles, Surface, WALL, envelope, patch_check, swept, widths


def read(path):
    return json.loads(path.read_bytes())


def load(path, expected, dtype, shape):
    data = path.read_bytes()
    assert hashlib.sha256(data).hexdigest() == expected, path
    return np.frombuffer(data, dtype).reshape(shape).astype(float)


def save(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False), encoding="utf-8")


def tabulate(path, rows):
    with path.open("w", newline="", encoding="utf-8-sig") as file:
        writer = csv.DictWriter(file, fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)


def span(poses, flags, obstacles, box, criterion):
    """Report contiguous encounters, not a count of re-tessellated faces."""
    hit = np.flatnonzero(flags)
    if not len(hit):
        return []
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(poses[:, 1:3], axis=0), axis=1))]
    groups = np.split(hit, np.flatnonzero(np.diff(along[hit]) > .6)+1)
    events = []
    for group in groups:
        a, b = group[0], group[-1]
        mid = poses[group[len(group)//2]]
        names = obstacles.materials(np.bitwise_or.reduce(flags[group]))
        events.append(dict(test=criterion, box=box, start=round(float(poses[a, 0]), 3),
                           end=round(float(poses[b, 0]), 3), x=round(float(mid[1]), 3),
                           z=round(float(mid[2]), 3), parts=names))
    return events


def wheel_peaks(route, base, patches):
    """Report each of the four physical sample positions, including clean passes."""
    for path in route["files"]:
        a, b = path["start"], path["end"]
        for corner, name in enumerate(("FL", "FR", "RL", "RR")):
            residual = patches["error"][a:b, corner]
            gap = np.abs(residual)
            missing = ~np.isfinite(gap)
            i = a + int(np.argmax(np.where(missing, np.inf, gap)))
            def sample(key):
                value = patches[key][i, corner]
                return round(float(value), 5) if np.isfinite(value) else None

            yield dict(id=route["id"], name=route["name"], segment=route["modes"][int(base[i, 5])],
                       box=path["box"], corner=name, samples=b-a, missing=int(missing.sum()),
                       over5cm=int((gap > .05).sum()), over25cm=int((gap > .25).sum()),
                       s=round(float(base[i, 0]), 3), x=sample("x"), z=sample("z"),
                       surface=patches["cover"][i, corner], stacked=bool(patches["stacked"][i, corner]),
                       deck=sample("deck"), rendered=sample("rendered"), gap=sample("error"))


def measure(route, model, base, levels, faces, car):
    surface = Surface(faces, model["ranges"])
    obstacles = Obstacles(faces, model["ranges"], car)
    wall = obstacles.select(WALL)
    deck, cover, split = surface.at(base[:, 1:3], base[:, 4])
    delta = levels[:, 0]-deck
    half_fast, half_work = widths(base, route["pit"], car)
    nominal = route["working"]["width"]
    patches = patch_check(base, levels, model["axles"], surface) if "axles" in model else None
    step = np.linalg.norm(np.diff(base[:, 1:3], axis=0), axis=1)
    weights = np.zeros(len(base))
    events, rows = [], []
    mode = route["modes"]
    band = base[:, 5].astype(int)
    legacy = np.isnan(levels[:, 1])
    assert legacy.sum() == model["missing"]
    if levels.shape[1] > 2:
        fallback = levels[:, 2] == 0
        assert fallback.sum() == model["noSupport"]
        previous = levels[:, 3]-deck
    else:
        fallback, previous = legacy, delta

    def metrics(pick, poses, checks, tag, box=None):
        active = pick & np.isfinite(delta)
        assert np.any(pick)
        support = cover[pick]
        if active.any():
            i = np.argmax(np.where(active, abs(delta), -np.inf))
            peak = dict(maxGap=round(float(abs(delta[i])), 4),
                        high=round(float(delta[active].max()), 4),
                        low=round(float(delta[active].min()), 4),
                        p95=round(float(np.quantile(abs(delta[active]), .95)), 4),
                        peakS=round(float(base[i, 0]), 3),
                        peakX=round(float(base[i, 1]), 3), peakZ=round(float(base[i, 2]), 3),
                        peakCover=cover[i], peakFallback=bool(fallback[i]))
        else:
            peak = dict(maxGap=None, high=None, low=None, p95=None,
                        peakS=None, peakX=None, peakZ=None, peakCover=None, peakFallback=None)

        def metres(condition):
            return round(float(weights[condition & pick].sum()), 3)

        p = base[pick]
        fast, work = float(half_fast[pick].max()), float(half_work[pick].max())
        worst = np.argmax(np.maximum(half_fast[pick], half_work[pick]))
        wheel = np.abs(patches["error"][pick]) if patches is not None else None
        row = dict(id=route["id"], name=route["name"], segment=tag, box=box,
                   pitKind=route["pit"].get("kind", "procedural"), nominal=nominal,
                   kmhIn=round(float(p[0, 6]*3.6), 2), kmhOut=round(float(p[-1, 6]*3.6), 2),
                   kmhMax=round(float(p[:, 6].max()*3.6), 2),
                   elapsed=round(float(p[-1, 7]-p[0, 7]), 4),
                   fastM=round(fast, 3), workM=round(work, 3), requiredM=round(2*max(fast, work), 3),
                   widthPeakS=round(float(p[worst, 0]), 3), widthMargin=round(nominal/2-max(fast, work), 3),
                   wheelPeak=round(float(np.nanmax(wheel)), 4) if wheel is not None else None,
                   wheelMissing=int(np.isnan(wheel).sum()) if wheel is not None else None,
                   wheel5cm=int((wheel > .05).sum()) if wheel is not None else None,
                   wheel25cm=int((wheel > .25).sum()) if wheel is not None else None,
                   samples=int(pick.sum()), metres=metres(pick), missing=int((support == "missing").sum()),
                   fallback=int((fallback & pick).sum()), stacked=int((split & pick).sum()),
                   previousFallback=int((legacy & pick).sum()),
                   previous25cmM=metres(abs(previous) > .25),
                   previousGap=round(float(abs(previous[active]).max()), 4) if active.any() else None,
                   bareM=metres(cover == "terrain"), shoulderM=metres(cover == "shoulder"),
                   over10cmM=metres(abs(delta) > .10), over25cmM=metres(abs(delta) > .25),
                   over50cmM=metres(abs(delta) > .50), **peak)
        for key, flags in checks.items():
            runs = span(poses, flags, obstacles, box, key)
            row[key] = len(runs)
            row[key+"Wall"] = len(span(poses, flags & wall, obstacles, box, key))
            row[key+"Other"] = len(span(poses, flags & ~wall, obstacles, box, key))
            if tag in ("drive", "box"):
                events.extend(runs)
        rows.append(row)

    for path in route["files"]:
        box, a, b = path["box"], path["start"], path["end"]
        weights[a:b-1] += .5*step[a:b-1]
        weights[a+1:b] += .5*step[a:b-1]
        poses, y, ground = swept(base[a:b], levels[a:b, 0], deck[a:b])
        checks = obstacles.hits(poses, y, ground)
        within = np.zeros(len(base), bool)
        within[a:b] = True
        if box is None:
            metrics(within, poses, checks, "drive")
            for k, tag in enumerate(mode[:3]):
                part = poses[:, 5] == k
                if part.any():
                    metrics(within & (band == k), poses[part], {q: f[part] for q, f in checks.items()}, tag)
        else:
            metrics(within, poses, checks, "box", round(box, 4))
    return rows, events, list(wheel_peaks(route, base, patches)) if patches is not None else []


def venue(root, code, car):
    route = read(root / f"route-{code}.json")
    model = read(root / f"mesh-{code}.json")
    assert route["id"] == model["id"] == code
    assert route["sha"] == model["route"]
    assert route["columns"] == ["s", "x", "z", "yaw", "reference", "phase", "speed", "time", "progress", "offset"]
    assert len(route["files"]) == 20
    base = load(root / f"route-{code}.f64", route["sha"], "<f8", (-1, 10))
    faces = load(root / f"mesh-{code}.f32", model["positions"], "<f4", (-1, 3, 3))
    count = len(model.get("fields", ["ground", "floor"]))
    levels = load(root / f"height-{code}.f64", model["heights"], "<f8", (-1, count))
    assert len(base) == len(levels) == route["files"][-1]["end"]
    assert np.isfinite(base).all() and np.isfinite(levels[:, 0]).all() and np.isfinite(faces).all()
    rows, events, wheels = measure(route, model, base, levels, faces, car)
    save(root / f"events-{code}.json", events)
    boxes = [r for r in rows if r["segment"] == "box"]
    drive = rows[0]
    line = route["lane"]
    out = dict(id=code, name=route["name"], kind=route["kind"], surface=route["surface"],
               source=line["source"], length=round(line["total"], 3),
               gap11=round((line["slotTo"]-line["slotFrom"])/10, 3),
               gap10=round((line["slotTo"]-line["slotFrom"])/9, 3))
    out.update({k: v for k, v in drive.items() if k not in {"id", "name", "segment", "box"}})
    end = route["files"][0]["end"]
    rise = np.diff(levels[:end, 0])
    length = np.linalg.norm(np.diff(base[:end, 1:3], axis=0), axis=1)
    grade = np.divide(abs(rise), length, out=np.zeros_like(rise), where=length >= .05)
    peak = np.argmax(grade)
    out.update(gradePct=round(float(100*grade[peak]), 2), gradeS=round(float(base[peak, 0]), 3),
               riseFrameM=round(float(abs(rise).max()), 4))
    for join, i, sign in (("entry", 0, 1), ("exit", end-1, -1)):
        meta = route["joins"].get(join, {})
        out[join+"JoinM"] = round(meta["distance"], 4) if "distance" in meta else None
        out[join+"RiseM"] = round(sign*(float(levels[i, 0])-meta["ground"]), 4) if "ground" in meta else None
    box_max = max(boxes, key=lambda row: row["requiredM"])
    out.update(boxFastM=max(r["fastM"] for r in boxes), boxWorkM=max(r["workM"] for r in boxes),
               boxRequiredM=box_max["requiredM"], boxWidthPeakS=box_max["widthPeakS"],
               widthAllM=max(drive["requiredM"], box_max["requiredM"]),
               boxWheelPeak=max((r["wheelPeak"] for r in boxes if r["wheelPeak"] is not None), default=None),
               boxWheel5cm=sum(r["wheel5cm"] or 0 for r in boxes),
               boxWheel25cm=sum(r["wheel25cm"] or 0 for r in boxes),
               boxGap=max((r["maxGap"] for r in boxes if r["maxGap"] is not None), default=None),
               boxMissing=sum(r["missing"] for r in boxes),
               boxFallback=sum(r["fallback"] for r in boxes),
               boxSamples=sum(r["samples"] for r in boxes))
    for k in ("body", "core", "seated"):
        out["boxes"+k.title()] = sum(bool(r[k]) for r in boxes)
        out["boxes"+k.title()+"Wall"] = sum(bool(r[k+"Wall"]) for r in boxes)
    return out, rows, wheels


def summary(data, details, config, car):
    report = dict(circuits=len(data), atlas=config["hash"], year=config["year"], seed=config["seed"],
                  fps=config["fps"], car=car, samples=sum(r["samples"]+r["boxSamples"] for r in data),
                  firstToLastBelow10CarLengths=[r["id"] for r in data if r["gap11"] < car["front"]+car["rear"]],
                  missing=sum(r["missing"]+r["boxMissing"] for r in data),
                  fallback=sum(r["fallback"]+r["boxFallback"] for r in data))
    for name in ("drive", "entry", "limiter", "exit", "box"):
        part = [r for r in details if r["segment"] == name]
        stats = {"paths": len(part)}
        for key in ("metres", "bareM", "shoulderM", "over10cmM", "over25cmM", "over50cmM", "previous25cmM"):
            stats[key] = round(sum(r[key] for r in part), 2)
        for key in ("body", "core", "seated"):
            for suffix in ("", "Wall", "Other"):
                k = key+suffix
                stats[k] = len({r["id"] for r in part if r[k]})
                stats[k+"Runs"] = sum(r[k] for r in part)
        for cm in [10, 25, 50, 100]:
            stats[f"above{cm}cm"] = len({r["id"] for r in part if r["maxGap"] and r["maxGap"] > cm/100})
        report[name] = stats
    for key in ("body", "core", "seated"):
        report[key+"Ids"] = [r["id"] for r in data if r[key] or r["boxes"+key.title()]]
    report["outsideNominal"] = [r["id"] for r in data if r["widthAllM"] > r["nominal"]]
    report["procedural"] = [r["id"] for r in data if r["source"] != "atlas"]
    report["wheels5cm"] = sum((r["wheel5cm"] or 0)+r["boxWheel5cm"] for r in data)
    report["wheels25cm"] = sum((r["wheel25cm"] or 0)+r["boxWheel25cm"] for r in data)
    report["above25cmIds"] = [r["id"] for r in data if max(r["maxGap"] or 0, r["boxGap"] or 0) > .25]
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag", default="current", help="distinct cache directory for a comparison run")
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--stage", action="store_true", help="use staged Atlas data and per-venue Web GLBs")
    source.add_argument("--published", action="store_true", help="use installed manager data and GLBs (default)")
    parser.add_argument("--reuse-routes", action="store_true", help="decode new Web GLBs for existing samples")
    parser.add_argument("--check-only", action="store_true", help="rerun only the independent geometry checks")
    parser.add_argument("--strict", action="store_true", help="require Atlas lanes, no envelope hits and gaps within 10 cm")
    parser.add_argument("--strict-wheels", action="store_true", help="require four supports within 5 cm after suspension")
    parser.add_argument("ids", type=int, nargs="*")
    args = parser.parse_args()
    if not __debug__ or not re.fullmatch(r"[a-zA-Z0-9_-]+", args.tag):
        raise ValueError("use Python without -O and a simple directory label")
    folder = args.tag + ("-stage" if args.stage else "") + ("-subset" if args.ids else "")
    root = CACHE / "atlas-pit-audit" / folder
    if not args.check_only:
        flags = ["--tag="+args.tag]+(["--reuse-routes"] if args.reuse_routes else [])
        flags.append("--stage" if args.stage else "--published")
        subprocess.run(["node", str(TOOLS / "check.mjs"), *flags, *map(str, args.ids)], check=True)
    config = read(root / "config.json")
    assert bool(config.get("staging")) == args.stage
    assert (config["ids"] == sorted(args.ids)) if args.ids else len(set(config["ids"])) in (197, 277)
    metrics = [v["metrics"] for v in read(MANAGER / "manager-assets.json")["cars"] if v["season"] == config["year"]]
    assert len(metrics) == 11
    car = envelope(metrics)
    data, details, wheels = [], [], []
    for code in config["ids"]:
        try:
            row, runs, corners = venue(root, code, car)
        except Exception as error:
            raise RuntimeError(f"Pit audit failed at circuit {code}") from error
        data.append(row)
        details.extend(runs)
        wheels.extend(corners)
        if args.ids or code % 25 == 0:
            print("Checked", code, flush=True)
    result = summary(data, details, config, car)
    if wheels:
        result["wheelSamples"] = sum(row["samples"] for row in wheels)
        result["wheelMissing"] = sum(row["missing"] for row in wheels)
        for cm in [5, 25]:
            key = "wheels"+str(cm)+"cm"
            assert result[key] == sum(row["over"+str(cm)+"cm"] for row in wheels)
            result[key+"Ids"] = sorted({row["id"] for row in wheels if row["over"+str(cm)+"cm"]})
        assert result["wheelSamples"] == result["samples"]*4
        tabulate(root / "audit-wheels.csv", wheels)
    tabulate(root / "audit-pit.csv", data)
    tabulate(root / "audit-phases.csv", details)
    save(root / "audit-summary.json", result)
    print("Circuits", len(data), "samples", result["samples"], "missing", result["missing"])
    for key in ("bodyIds", "coreIds", "seatedIds", "above25cmIds"):
        print(key, len(result[key]))
    if wheels:
        print("Wheels", result["wheelSamples"], "missing", result["wheelMissing"],
              "over 5cm", result["wheels5cm"], "over 25cm", result["wheels25cm"])
    print("See", root)
    if args.strict_wheels:
        assert wheels and not result["wheelMissing"], "wheel coverage incomplete"
        assert not result["wheels5cm"], "review contact in audit-wheels.csv"
    if args.strict:
        assert not result["procedural"], "expected Atlas lane for each site"
        assert not result["missing"], "no ground under part of a path"
        assert not result["bodyIds"] and not result["seatedIds"], "check obstacle events"
        assert not (result["drive"]["above10cm"] or result["box"]["above10cm"]), "height error"


if __name__ == "__main__":
    main()
