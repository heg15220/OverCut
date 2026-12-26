"""RF-CAR-02 RF-3D-02/03 RNF-07 SRS 6.1 7.2. Enter the former Grand Prix venues in the Atlas.

Reads the axis of the first layout placed by locate.py and course.json
(start distance, width, landscape), then writes the rows of sites.json,
names.json and starts.json and the axes in traces/courses.json.
"""
import json
import sqlite3
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from locate import CACHE, OUT, back, load, local

ROOT = HERE.parents[1]


def ring(row, layout):
    """Axis in the direction of the race, metres from the venue."""
    rec = load(OUT/f"osm/{row['id']}.json")
    g = np.array(load(OUT/f"{layout}.json")["points"])
    p = local(rec)(g[:, 0], g[:, 1])
    area = np.sum(p[:, 0]*np.roll(p[:, 1], -1)-np.roll(p[:, 0], -1)*p[:, 1])
    return rec, p if (area > 0) != row["ccw"] else p[::-1]


def at(p, d):
    q = np.vstack((p, p[:1]))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    return np.array([[np.interp(d % s[-1], s, q[:, k]) for k in (0, 1)]])


def main():
    db = sqlite3.connect(CACHE/"f1db/f1db.db")
    facts = load(HERE/"course.json")
    sites, names, starts = (load(ROOT/f) for f in ("sites.json", "names.json", "traces/starts.json"))
    rows, axes = load(HERE/"venues.json")["venues"], []
    ids = {r["id"] for r in rows}
    sites = [s for s in sites if s["id"] not in ids]
    names = [s for s in names if s["id"] not in ids]
    for r in rows:
        f, layout = facts[str(r["id"])], r["layouts"][0]
        name, country, way = db.execute("select full_name, country_id, direction from circuit where id=?", (r["venue"],)).fetchone()
        km = db.execute("select length from circuit_layout where id=?", (layout,)).fetchone()[0]
        code = db.execute("select alpha2_code from country where id=?", (country,)).fetchone()[0]
        rec, p = ring({**r, "ccw": way != "CLOCKWISE"}, layout)
        name = f.get("name", name)
        ll = back(rec, at(p, f["startM"]))[0].round(7).tolist()
        mid = back(rec, ((p.min(0)+p.max(0))/2)[None])[0].round(7).tolist()
        names.append({"id": r["id"], "name": name})
        starts[str(r["id"])] = ll
        sites.append(dict(id=r["id"], name=name, lat=mid[1], lon=mid[0], country=code, kind=r.get("kind", "road"), surface="asphalt",
                          length=round(km*1000), heading=0, width=f["width"], bank=0, landscape=f["landscape"],
                          source="https://github.com/f1db/f1db", confidence="venue",
                          estimated=["heading", "width", "bank", *(["era"] if f.get("era") else [])]))
        axes.append(dict(id=r["id"], source=f.get("source", "OpenStreetMap / f1db (CC BY 4.0)"),
                         url=f.get("url", "https://www.openstreetmap.org/copyright"), points=back(rec, p).round(7).tolist()))
    def lines(path, data):
        path.write_text("[\n  "+",\n  ".join(json.dumps(x, ensure_ascii=False, separators=(",", ":")) for x in data)+"\n]\n", encoding="utf8", newline="\n")
    lines(ROOT/"sites.json", sorted(sites, key=lambda s: s["id"]))
    lines(ROOT/"names.json", sorted(names, key=lambda s: s["id"]))
    lines(ROOT/"traces/courses.json", axes)
    (ROOT/"traces/starts.json").write_text("{\n"+",\n".join(f'"{k}":'+json.dumps(v, separators=(",", ":")) for k, v in starts.items())+"\n}\n", encoding="utf8", newline="\n")
    print(len(axes), "venues")


if __name__ == "__main__":
    main()
