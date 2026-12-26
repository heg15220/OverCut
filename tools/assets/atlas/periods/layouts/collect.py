"""RF-CAR-02 RF-3D-01/02/03 RNF-03/04/05 SRS §6.1 §7.2. Check and collect the former layouts.

Every layout is authored under the number of its venue. Here it passes the
same checks as the rest of the Atlas in its own tree, takes its own number
and is left in .cache/atlas-layouts/<id> for `release_data.py --install`.

    python periods/layouts/collect.py [--jobs 3] [--no-check] [id ...]
"""
import argparse
import hashlib
import json
import os
import re
import struct
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

from mirror import CACHE, NODE, ROOT, SPEC, load, write

OUT = CACHE/"atlas-layouts"
CREDIT = ["    Layout of the period: f1db circuit drawings | f1db contributors | CC BY 4.0",
          "    https://github.com/f1db/f1db",
          "    Aerial picture retouched where the road had not been built or has since been removed."]
KADASTER = ["    Southern loop: Topotijdreis 1980/1988 | Kadaster, Esri Nederland | CC BY 4.0", "    https://www.topotijdreis.nl"]


def run(home, *cmd):
    r = subprocess.run([str(c) for c in cmd], cwd=home/"atlas", stdin=subprocess.DEVNULL, capture_output=True, text=True, encoding="utf-8", errors="replace",
                       env={**os.environ, "ATLAS_STAGE": "1", "ATLAS_REQUIRE_TERRAIN": "1", "ATLAS_LAYOUT": "1", "PYTHONUTF8": "1"})
    if r.returncode:
        raise RuntimeError(f"{cmd[1]}: "+"\n   ".join((r.stdout+r.stderr).strip().splitlines()[-9:]))
    return r.stdout


def renumber(source, target, old, new):
    """Same model under its own number: only the JSON chunk changes."""
    data = source.read_bytes()
    size = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20+size])
    hits = [x["extras"] for k in ("scenes", "nodes", "meshes") for x in doc.get(k, []) if x.get("extras", {}).get("atlasId") == old]
    if not hits:
        raise ValueError("No atlasId in the model")
    for extras in hits:
        extras["atlasId"] = new
    text = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode()
    text += b" "*(-len(text) % 4)
    body = data[20+size:]
    out = struct.pack("<4sII", b"glTF", 2, 20+len(text)+len(body))+struct.pack("<I4s", len(text), b"JSON")+text+body
    target.write_bytes(out)
    return hashlib.sha256(out).hexdigest(), len(out)


def collect(row, checks):
    i, base = row["id"], row["base"]
    home = ROOT/str(i)/"tools/assets"
    py = sys.executable
    if checks:
        run(home, NODE, "compile.mjs", "--jobs=1", "--batch=1", "--to=check", base)
        run(home, py, "pit/pack.py")
        stage = home/".cache/atlas-stage"
        lane = load(stage/"data/atlasPitLanes.json")[str(base)]
        shown = load(stage/f"scene/{base}/web.json")
        shown["survey"] = dict(pit=dict(kind=lane["kind"], hash=lane["hash"]))
        write(stage/"data/atlasModels.json", dict(hash="layout", models={str(base): shown}))
        said = run(home, py, "pit/check.py", "--stage", "--strict", "--strict-wheels", "--tag", "layout", base)
        route = load(next((home/".cache/atlas-pit-audit").glob(f"layout-*/route-{base}.json")))
        if route["revision"] != load(home/f".cache/atlas-stage/scene/{base}/pit.json")["revision"]:
            raise ValueError("The audit drove another layout")
        run(home, NODE, "pit/weekend-audit.mjs", "--stage", "--strict", "--tag=layout", base)
        (home/".cache/atlas-stage/layout-check.txt").write_text(said, encoding="utf-8")
    export = home/".cache/atlas-stage/export.json"
    run(home, py, "release_data.py", "--export", export)
    entry = load(export)
    site, model = entry["site"], entry["model"]
    if site["id"] != base:
        raise ValueError("Unexpected site")
    out = OUT/str(i)
    out.mkdir(parents=True, exist_ok=True)
    for f in out.glob("*.glb"):
        f.unlink()
    name = re.sub(r"^\d{3}-", f"{i:03}-", model["path"].rsplit("/", 1)[1])
    model["sha256"], model["bytes"] = renumber(home/".cache/atlas-stage/web"/model["path"].rsplit("/", 1)[1], out/name, base, i)
    if model["bytes"] > 60_000_000:
        raise ValueError(f"{model['bytes']} bytes")
    model["path"] = "circuits/atlas/"+name
    for key in ("window", "datum"):
        site.pop(key, None)
    site.update(id=i, base=base, layout=row["layout"], seasons=[row["from"], row["to"]])
    data = load(home/f".cache/atlas-stage/data/atlas/{base}.json")
    data["id"] = i
    write(out/"layout.json", data)
    lines = entry["credit"].split("\n")
    lines[0] = f"{i:03}  {site['name']}"
    entry["credit"] = "\n".join(lines+(KADASTER if base == 28 else [])+CREDIT)
    write(out/"entry.json", entry)
    return model["bytes"]


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="*", type=int)
    ap.add_argument("--jobs", type=int, default=3)
    ap.add_argument("--no-check", action="store_true")
    a = ap.parse_args()
    failed = []

    def one(row):
        try:
            print(row["id"], row["layout"], f"{collect(row, not a.no_check)/1e6:.1f} MB", flush=True)
        except Exception as e:
            failed.append(row["id"])
            print(row["id"], row["layout"], "FAILED", type(e).__name__, e, flush=True)
    with ThreadPoolExecutor(max(1, min(4, a.jobs))) as pool:
        list(pool.map(one, [r for r in SPEC["layouts"] if not a.ids or r["id"] in a.ids]))
    print("collected", len(list(OUT.glob("*/entry.json"))), "failed", failed)
    sys.exit(1 if failed else 0)
