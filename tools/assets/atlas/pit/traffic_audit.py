"""RF-SIM-10/12/15, RF-3D-03/05, RNF-05/06/07, SRS §7.2.

Independent plan-view analysis of the actual worker and raceClock poses.
An overlapping LOD0 envelope is a candidate for review, not a verdict
on contact between body panels. Optional tyre evidence uses the convex
hulls of the lowest 5 cm of the installed tyre meshes (grid/mesh.mjs).
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path

ASSETS = Path(__file__).resolve().parents[2]
CACHE = ASSETS / ".cache"
sys.path.insert(0, str(CACHE / "atlas-libs"))
sys.dont_write_bytecode = True

import numpy as np

OUTPUT = CACHE / "atlas-pit-audit"
MANAGER = ASSETS.parents[1] / "overcut/frontend/src/modules/overcutManager"
FIELDS = ["car", "s", "x", "z", "yaw", "laneOffset", "phase", "speed", "queued", "box"]


def load_cars(tyres=None):
    """Metres about the axle midpoint. The positive driving axis is -Z in a car GLB."""
    metrics = json.loads((MANAGER / "data/manager-assets.json").read_bytes())["cars"]
    fleet = {}
    for car in metrics.values() if isinstance(metrics, dict) else metrics:
        if car["season"] != 2014:
            continue
        name, m = car["teamRef"], car["metrics"]
        front = -m["noseZ"] - m["wheelbaseM"] * .5
        rear = m["tailZ"] + m["wheelbaseM"] * .5
        half = .5 * m["widthM"]
        assert front > 0 and rear > 0 and np.hypot(max(front, rear), half) < 3.5
        discs = []
        if tyres:
            from scipy.spatial import ConvexHull
            points = np.fromfile(tyres / f"contact-{name}.f32", "<f4").reshape(-1, 3)[:, :2]
            for fwd, right in [(1, 1), (1, -1), (-1, 1), (-1, -1)]:
                patch = points[(points[:, 0] * fwd > 0) & (points[:, 1] * right > 0)]
                # Some LOD0 axle meshes (2014 McLaren rear) have no
                # points below 5 cm. Never invent a tyre where absent.
                if len(patch) < 3:
                    discs.append([0., 0., 0.])
                    continue
                hull = ConvexHull(patch)
                xy = patch[hull.vertices].mean(axis=0)
                # Largest disc centred at the vertex centroid and lying
                # entirely inside this tyre patch's plan-view hull.
                radius = -np.max(hull.equations[:, :2] @ xy + hull.equations[:, 2])
                assert 0 < radius < .3
                discs.append([*xy, radius])
        fleet[name] = ((front - rear) * .5, (front + rear) * .5, half, discs)
    return fleet


def projections(q, z, sizes):
    """SAT along both longitudinal and both transverse axes of the moving cars."""
    a, b = sizes[q[:, 0].astype(int)], sizes[z[:, 0].astype(int)]
    qa, za = q[:, 4], z[:, 4]
    cq, sq, cz, sz = np.cos(qa), np.sin(qa), np.cos(za), np.sin(za)
    dx = z[:, 2] + b[:, 0] * cz - q[:, 2] - a[:, 0] * cq
    dz = z[:, 3] + b[:, 0] * sz - q[:, 3] - a[:, 0] * sq
    dot, cross = abs(cq * cz + sq * sz), abs(cq * sz - sq * cz)
    return np.minimum.reduce([
        a[:, 1] + dot * b[:, 1] + cross * b[:, 2] - abs(dx * cq + dz * sq),
        a[:, 2] + dot * b[:, 2] + cross * b[:, 1] - abs(dx * sq - dz * cq),
        b[:, 1] + dot * a[:, 1] + cross * a[:, 2] - abs(dx * cz + dz * sz),
        b[:, 2] + dot * a[:, 2] + cross * a[:, 1] - abs(dx * sz - dz * cz),
    ])


def contacts(q, z, sat, patches):
    """Disc intersections are a strict subset of tyre hull intersections."""
    use = sat > 0
    touches = np.zeros(len(q), bool)
    if not len(patches) or not np.any(use):
        return touches

    def transform(cars):
        tyres = patches[cars[:, 0].astype(int)]
        yaw = cars[:, 4:5]
        for x, y, r in tyres.transpose(1, 2, 0):
            yield (cars[:, 2] + x * np.cos(yaw[:, 0]) - y * np.sin(yaw[:, 0]),
                   cars[:, 3] + x * np.sin(yaw[:, 0]) + y * np.cos(yaw[:, 0]), r)

    hit = np.zeros(use.sum(), bool)
    qs, zs = list(transform(q[use])), list(transform(z[use]))
    for x, y, r in qs:
        for xx, yy, rr in zs:
            hit |= (r > 0) & (rr > 0) & ((x - xx)**2 + (y - yy)**2 < (r + rr)**2)
    touches[use] = hit
    return touches


def inspect(path, fleet):
    info = json.loads(path.read_bytes())
    drivers, phases = info["vehicles"], info["phases"]
    columns = ["frame"] + [f"{car}_{field}" for car in "ab" for field in FIELDS]
    assert info["columns"] == columns and info["fps"] == 60 and info["year"] == 2014
    body = path.with_suffix(".f64").read_bytes()
    assert hashlib.sha256(body).hexdigest() == info["sha"], path
    data = np.frombuffer(body, "<f8").reshape(-1, len(columns))
    assert np.isfinite(data).all() and len(data) == info["counters"]["close"]
    fitted = [fleet[c["teamRef"]] for c in drivers]
    sizes = np.array([s[:3] for s in fitted])
    patches = np.array([s[3] for s in fitted]) if fitted[0][3] else []
    q, z = data[:, 1:11], data[:, 11:21]
    sat = projections(q, z, sizes)
    tyre = contacts(q, z, sat, patches)
    idx, jdx = q[:, 0].astype(int), z[:, 0].astype(int)
    key = idx * len(drivers) + jdx
    teams = np.array([c["team"] for c in drivers])
    same = teams[idx] == teams[jdx]
    xy = np.hypot(q[:, 2] - z[:, 2], q[:, 3] - z[:, 3])
    anchor = data[:, 0] % 15 == 0
    near = (xy < 1) & (abs(q[:, 1] - z[:, 1]) < .8)
    parked = phases.index("STATIONARY")
    occupied = (q[:, 6] == parked) & (z[:, 6] == parked)
    entering = (q[:, 6] == phases.index("ENTRY_ROAD")) & (z[:, 6] == phases.index("ENTRY_ROAD"))
    exiting = (q[:, 6] == phases.index("EXIT_ROAD")) & (z[:, 6] == phases.index("EXIT_ROAD"))

    def count(mask):
        return len(np.unique(key[mask]))

    counters = info["counters"]
    stats = {
        "poses": counters["poses"], "stops": len(info["stops"]), "servedAway": counters["servedAway"],
        "queued": sum(s["queue"] > 0 for s in info["stops"]),
        "pulledForward": counters.get("pulledForward", 0), "queueSamples": counters.get("queueSamples", 0),
        "unsafeGap": counters.get("unsafeGap", 0), "bypassSamples": counters.get("bypassSamples", 0),
        "simultaneousService": counters.get("simultaneousService", 0),
        "envelopePairs": count(sat > 0), "tyrePairs": count(tyre),
        "centrePairs": count(near), "tickPairs": count(near & anchor),
        "sameTeamPairs": count(near & same & anchor), "rivalPairs": count(near & ~same & anchor),
        "stationaryPairs": count(near & anchor & occupied),
        "entryPairs": count(near & anchor & entering), "exitPairs": count(near & anchor & exiting),
    }
    details = []
    # Record continuous candidate intervals and their deepest penetration.
    indices = np.flatnonzero(sat > 0)
    if len(indices):
        order = indices[np.lexsort((data[indices, 0], key[indices]))]
        cuts = np.flatnonzero((np.diff(key[order]) != 0) | (np.diff(data[order, 0]) > 1)) + 1
        for group in np.split(order, cuts):
            k = group[sat[group].argmax()]
            details.append({
                "drivers": [drivers[idx[k]]["driver"], drivers[jdx[k]]["driver"]],
                "seconds": [float(data[group[0], 0] / 60), float(data[group[-1], 0] / 60)],
                "clock": float(data[k, 0] / 60), "depth": float(sat[k]), "tyres": bool(tyre[group].any()),
                "centre": float(xy[k]), "s": [float(q[k, 1]), float(z[k, 1])],
                "offset": [float(q[k, 5]), float(z[k, 5])],
                "phases": [phases[int(q[k, 6])], phases[int(z[k, 6])]],
            })
    row = {"id": info["id"], "name": info["name"], "scenario": info["scenario"],
           "hash": info["pitHash"], **stats}
    return row, details


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag", default="current")
    parser.add_argument("--stage", action="store_true")
    parser.add_argument("--published", action="store_true")
    parser.add_argument("--strict", action="store_true")
    parser.add_argument("--tyres", type=Path, help="directory with grid/mesh.mjs contact-*.f32")
    parser.add_argument("ids", nargs="*", type=int)
    args = parser.parse_args()
    assert not (args.published and args.stage) and re.fullmatch(r"[a-zA-Z0-9_-]+", args.tag)
    source = OUTPUT / (args.tag + ("-stage" if args.stage else "") + ("-subset" if args.ids else ""))
    fleet = load_cars(args.tyres)
    rows, totals, venues = [], Counter(), Counter()
    paths = [source / f"traffic-{i}.json" for i in args.ids] if args.ids else sorted(
        source.glob("traffic-[0-9]*.json"), key=lambda p: int(p.stem.split("-")[1]))
    assert paths, source
    for p in paths:
        row, events = inspect(p, fleet)
        rows.append(row)
        values = {k: v for k, v in row.items() if isinstance(v, int) and k != "id"}
        totals.update(values)
        venues.update(k for k, v in values.items() if v)
        (source / f"contacts-{row['id']}.json").write_text(json.dumps(events, indent=2), encoding="utf-8")
    assert len({r["scenario"] for r in rows}) == 1
    summary = {"scenario": rows[0]["scenario"], "venues": len(rows),
               "tyreDiscs": bool(args.tyres), "totals": totals, "affected": venues}
    with (source / "audit-traffic.csv").open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=rows[0])
        writer.writeheader()
        writer.writerows(rows)
    text = json.dumps(summary, indent=2)
    (source / "traffic-summary.json").write_text(text, encoding="utf-8")
    print(text)
    if args.strict:
        assert len(rows) == (len(args.ids) if args.ids else 154)
        registry = (CACHE / "atlas-stage/data" if args.stage else MANAGER / "data") / "atlasPitLanes.json"
        current = json.loads(registry.read_bytes())
        changed = [r["id"] for r in rows if not r["hash"] or r["hash"] != current[str(r["id"])]["hash"]]
        assert not changed, f"outdated or missing lane profiles {changed}"
        assert totals["queued"] == totals["pulledForward"], "missed physical queue"
        assert not any(totals[k] for k in ("servedAway", "unsafeGap", "simultaneousService",
                                             "envelopePairs", "tyrePairs", "centrePairs")), "review contacts"


if __name__ == "__main__":
    main()
