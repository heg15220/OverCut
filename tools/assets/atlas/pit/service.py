"""RF-SIM-12 RF-3D-02/03 RNF-05/07 SRS §7.2. Room for the crews at the boxes.

The engine spreads the teams over the whole registered row of garages, from
two to more than twenty, so a crew can work at any point of it. The strip
between the road and `garageM` past the stopped car (assets.config.json
atlasService, measured on every era's crew by pit/crew-audit.mjs) belongs to
them. Mapped outlines, fences and trees that reach into it are set back to
its edge: the map is no better than that at the foot of a wall, and the
lane and its boxes stay where the simulator has them.
"""
from atlasgeo import HERE, load, np, polygons, shp

RULE = load(HERE.parent/"assets.config.json")["atlasService"]
LANES = load(HERE.parents[2]/"overcut/frontend/src/modules/overcutManager/data/balance/atlas-pits.json")
OVERHEAD = 2.6          # a span above the crew is left alone


def depth(kind):
    """Metres from the centre of the pit road to the first wall."""
    return LANES[kind]["work"]+RULE["garageM"]+RULE["marginM"]


def strip(row, extra=0., inner=0.):
    """Working area on the garage side of a registered lane, as a polygon."""
    from pit.registry import interpolate, length, normal, sample
    q = sample(np.asarray(row["points"]), 1.05)
    s, n = length(q), normal(q)*row["side"]
    a = max(0., row["boxStartM"]-RULE["behindM"]-RULE["marginM"])
    b = min(s[-1], row["boxEndM"]+RULE["aheadM"]+RULE["marginM"])
    at = np.r_[a, s[(s > a+.05) & (s < b-.05)], b]
    p, v = interpolate(at, s, q), interpolate(at, s, n)
    lo, hi = p+v*inner, p+v*(depth(row["kind"])+extra)
    cells = shp.polygons(np.stack((lo[:-1], lo[1:], hi[1:], hi[:-1]), 1))
    return shp.union_all(shp.make_valid(cells)).buffer(.01)


def trees(row, items):
    """No trunk between a car and its garage, whatever its source."""
    if not items:
        return items
    area = strip(row)
    shp.prepare(area)
    # A fir is wide at the foot. Other crowns start above the crews.
    x, z = np.array([t[:2] for t in items]).T
    reach = np.array([.6+(.42*t[4] if t[5] == "conifer" else 0.) for t in items])
    return [t for t, hit in zip(items, shp.dwithin(shp.points(x, z), area, reach)) if not hit]


def clear(site):
    """Set the mapped buildings, roofs and stands back from the boxes."""
    lane = getattr(site, "pit", None)
    site.setback = dict(buildings=0, removed=0, maxM=0.)
    if not lane:
        return
    area = lane.service
    out = []
    for f in site.context["features"]:
        if (f["kind"] not in ("building", "canopy", "grandstand") or len(f["points"]) < 3
                or (f.get("min_height") or 0) > OVERHEAD):
            out.append(f)
            continue
        foot = shp.make_valid(shp.Polygon(np.asarray(f["points"])[:, :2], f.get("holes")))
        if not foot.intersects(area) or foot.intersection(area).area < .02:
            out.append(f)
            continue
        cut = foot.intersection(area)
        rest = [p for p in polygons(foot.difference(area)) if p.area > 6 and not p.buffer(-.7).is_empty]
        site.setback["buildings"] += 1
        site.setback["maxM"] = max(site.setback["maxM"], round(2*cut.area/max(1., cut.length), 2))
        if sum(p.area for p in rest) < .3*foot.area:
            # A hut or an awning that stood in the boxes themselves.
            site.setback["removed"] += 1
            continue
        for p in rest:
            row = {**f, "points": np.asarray(p.exterior.coords)[:-1].tolist()}
            row.pop("holes", None)
            row.pop("front", None)
            if p.interiors:
                row["holes"] = [np.asarray(r.coords)[:-1].tolist() for r in p.interiors]
            out.append(row)
    site.context["features"] = out
