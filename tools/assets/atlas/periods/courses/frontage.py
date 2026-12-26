"""RF-3D-03 RF-SIM-12 SRS §7.2. Room for the pit lane beside mapped buildings.

Building footprints and the lane come from different surveys (or the lane is an
apron over the present verge). Cut back every wall that leaves a car no room,
and drop the sheds that end up under 30 m². The cut footprints are written to
context/history/<id>.json; they are estimates (NV).

  python frontage.py 218 225 ...   # after pit/registry.py, before the compile
"""
from pathlib import Path
import hashlib
import json
import sys

HERE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(HERE))
from atlasgeo import CACHE, STAGE, Venue, load, np, shp  # noqa: E402

ROOM = 4.2      # metres from the lane axis: a car, its mechanics' side and a margin
TIGHT = 3.2


def main(ids):
    lanes = load(STAGE/"qa/pit-lanes.json")
    for i in ids:
        site = Venue(i, False)
        lane = shp.LineString(lanes[str(i)]["points"])
        taken = shp.union_all([lane.buffer(ROOM), site.track.buffer(1.5)])
        out = []
        geo = lambda ring: np.round(site.geographic(np.asarray(ring)[:-1]), 8).tolist()
        for f in site.context["features"]:
            if f["kind"] not in ("building", "canopy") or f.get("historic") or len(f["points"]) < 3:
                continue
            shape = shp.make_valid(shp.Polygon(f["points"], f.get("holes")))
            if shape.distance(lane) >= TIGHT:
                continue
            # A small mark within the footprint takes the whole building away.
            c = shape.representative_point()
            out.append(dict(kind="remove", kinds=[f["kind"]], coordinates=geo(c.buffer(.2, quad_segs=1).exterior.coords)))
            rest = shape.difference(taken).buffer(-.8, join_style="mitre").buffer(.8, join_style="mitre")
            keep = [p for p in shp.get_parts(rest) if p.geom_type == "Polygon" and p.area > 30]
            for p in keep:
                p = p.simplify(.15)
                attrs = {k: v for k, v in f.items() if k not in ("points", "holes", "source", "historic")}
                out.append({**attrs, "coordinates": geo(p.exterior.coords)})
            print(i, f["kind"], round(shape.area), "->", [round(p.area) for p in keep])
        record = dict(id=i, source="Pit lane frontage", reference="https://www.openstreetmap.org/copyright",
                      metadata=dict(note="Present footprints cut back to leave the pit lane free (RF-SIM-12)."), features=out)
        view = json.loads((CACHE/f"atlas-ortho/{i}.json").read_text(encoding="utf8"))
        record.update(sha256=hashlib.sha256((CACHE/f"atlas-ortho/{i}.jpg").read_bytes()).hexdigest(), bbox=view["bbox"], pixels=view["width"])
        (HERE/f"context/history/{i}.json").write_text(json.dumps(record, ensure_ascii=False)+"\n", encoding="utf8")


if __name__ == "__main__":
    main([int(n) for n in sys.argv[1:]])
