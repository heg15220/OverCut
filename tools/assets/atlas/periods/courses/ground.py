"""RF-3D-02/03 RNF-05 SRS §7.2. Ground of the circuits that were built over.

Jacarepaguá, Caesars Palace, Nivelles and Riverside are now an Olympic park,
hotels, an industrial estate and a shopping centre. The present buildings,
roads and rooftops do not belong to the race years. Remove the mapped
features inside the old grounds (context/history/<id>.json) and lay a plain
surface over the aerial. Tones are estimates (NV), listed in course.json.

  python ground.py            # writes the masks and paints the aerials
"""
from pathlib import Path
import hashlib
import json
import sys

HERE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(HERE))
from atlasgeo import CACHE, Venue, cv, np, shp, Polygon  # noqa: E402

KINDS = ["building", "grandstand", "canopy", "grass", "water", "parking", "paved", "wood", "sand",
         "road", "service", "path", "pit", "barrier", "tree", "tree_row", "rail"]


def noise(rng, size, cell):
    n = max(2, size//cell)
    return cv.resize(rng.normal(0, 1, (n, n)).astype("f4"), (size, size), interpolation=cv.INTER_CUBIC)


def main():
    course = json.loads((HERE/"periods/courses/course.json").read_text(encoding="utf8"))
    for key, row in course.items():
        plan = row.get("cleared")
        if not plan:
            continue
        site = Venue(int(key), False)
        track = site.track
        area = shp.union_all([Polygon(site.frames[:, :2]).buffer(0), track.buffer(1)]).buffer(plan["marginM"])
        ring = np.asarray(Polygon(area.exterior).simplify(4).exterior.coords)[:-1]
        wgs = np.round(site.geographic(ring), 7).tolist()
        record = dict(id=int(key), source=plan["source"], reference=plan["url"],
                      metadata=dict(note="Built over after the races. Present-day features inside the old grounds removed; nothing is redrawn."),
                      features=[dict(kind="remove", kinds=KINDS, coordinates=wgs)])
        view = json.loads((CACHE/f"atlas-ortho/{key}.json").read_text(encoding="utf8"))
        record.update(sha256=hashlib.sha256((CACHE/f"atlas-ortho/{key}.jpg").read_bytes()).hexdigest(), bbox=view["bbox"], pixels=view["width"])
        (HERE/f"context/history/{key}.json").write_text(json.dumps(record, ensure_ascii=False)+"\n", encoding="utf8")
        photo, meta = CACHE/f"atlas-ortho/{key}.jpg", CACHE/f"atlas-ortho/{key}.json"
        kept = CACHE/f"atlas-courses/ortho/{key}.jpg"
        kept.parent.mkdir(parents=True, exist_ok=True)
        if not kept.exists():
            kept.write_bytes(photo.read_bytes())
        image = cv.imread(str(kept)).astype("f4")
        h, w = image.shape[:2]
        uv = site.project(ring)*(w, h)
        ends = site.project(np.array([[0., 0.], [1000., 0.]]))
        metre = abs(ends[1, 0]-ends[0, 0])*w/1000
        mask = np.zeros((h, w), "f4")
        cv.fillPoly(mask, [np.rint(uv).astype("i4")], 1.)
        soft = max(3, int(24*metre))
        mask = cv.GaussianBlur(mask, (0, 0), soft)[..., None]
        rng = np.random.default_rng(int(key))
        tone = np.array([int(plan["tone"][k:k+2], 16) for k in (5, 3, 1)], "f4")
        grain = sum(a*noise(rng, w, max(1, int(c*metre))) for c, a in ((90, 7), (22, 5), (5, 4), (1, 4)))
        ground = tone+grain[:h, :w, None]*(1., 1.05, 1.1)
        out = np.clip(image*(1-mask)+ground*mask, 0, 255).astype("u1")
        cv.imwrite(str(photo), out, [cv.IMWRITE_JPEG_QUALITY, 90])
        info = json.loads(meta.read_text(encoding="utf8"))
        for field in ("sha256", "sha", "bytes"):
            if field in info:
                info[field] = photo.stat().st_size if field == "bytes" else hashlib.sha256(photo.read_bytes()).hexdigest()
        info["cleared"] = plan["source"]
        meta.write_text(json.dumps(info, ensure_ascii=False), encoding="utf8")
        print(key, len(ring), "vertices", round(area.area/1e4), "ha")


if __name__ == "__main__":
    main()
