"""RF-3D-03 RF-SIM-12 RNF-05/07 §7.2. Register pit roads independently of the track axis.

Read the raw OSM snapshot used to build the atlas and store only the
chosen ways. Reuse attributed context coordinates if those are complete.
A mapped pit on the other course at a venue cannot be used here.
"""
import json
from hashlib import sha256
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from atlasgeo import CACHE, HERE, STAGE, LineString, Venue, np, shp, load, selection


# When a junction has >2 branches, line_merge stops at the junction.
# Explicitly select the correct entrances for the variant being modelled.
# Extra OSM labels include Stand, Boxengasse, Pitstraat and Bokszutca.
BRANCHES = {
    1: [799477739],
    3: [258179494, 849478718, 354149765, 777192900, 777192901, 257063576],
    20: [34402861],
    23: [230354597, 624348305, 624348303],
    26: [494787261],
    28: [38144527],
    36: [89254337],
    52: [15446020],
    53: [231417580],
    60: [289111668],
    69: [352067003, 198465568],
    70: [31009257, 32894824, 32894825, 710354617, 199642469, 199642470],
    71: [588780266, 1176980820, 588780264, 588780328, 588780327, 588780338, 588780337],
    73: [1577050070, 110390473],
    76: [116034339, 401660631, 1052107105, 401660628],
    86: [922994815],
    94: [30815119],
    98: [413000959],
    105: [1436851708, 1436851709, 903048485],
    121: [104503569, 489425984],
    124: [267173063],
    131: [33119615],
    139: [109915844],
    219: [107371138],
    235: [257057570, 849478718, 354149765, 777192900, 777192901, 257063576],
}

# Another track at the same complex, or a lane remote from the active
# start station. Only reference these after reviewing a different course.
EXCLUDE = {101, 103, 135, 147}

# Registered against the corresponding aerial image or the 2025 Norwegian
# surface model. 5 uses the taxiway to the right of the St Petersburg grid.
# These OSM-derived service lines are not tagged highway=raceway.
SERVICE = {5: [516], 30: [43], 37: [47, 100], 75: [26], 102: [7], 161: [89]}

# OpenStreetMap via OpenTrackData. At Buddh the parallel branch does
# not carry the usual pit_lane tag. Lusail also has a MotoGP entrance.
TRACK_WAYS = {
    154: ("baku", [1513267145]),
    155: ("singapore", [100484287]),
    156: ("buddh", [188019426]),
    157: ("lusail", [1037707300, 196193732]),
    158: ("monaco", [850261588]),
}

# Hash of the unadjusted local way, frontage relative to the timing
# station, then (metres from the first source node, shift to driver's
# right). These adjustments centre the 7.5 m deck between track and
# garages. Review them whenever a source way changes. See README.md.
FRONTAGES = {
    153: ("ef8c518a4fa5ed39", [-175,125],
          [(85,0.),(103,3.8),(125,4.28),(195,4.05),(232,3.98),
           (320,3.35),(512,2.95),(655,2.50),(760,.95),(827,0.)]),
    154: ("770db0aebfee2057", [-110,145],
          [(65,0.),(95,-1.15),(134,-2.16),(180,-2.41),(320,-1.87),(468,-1.90),
           (492,-1.9),(501,-1.55),(511,-1.85),(523,-.95),(540,0.)]),
    155: ("a8e7f089172270b6", [-195,123],
          [(190,0.),(220,.93),(235,1.05),(520,.85),(565,.82),(620,0.)]),
    156: ("b99e4a9d39355594", [-280,103],
          [(280,0.),(320,-1.7),(337,-1.89),(380,-1.35),(455,-.4),(515,0.)]),
    157: ("c3148efb7d993e16", [-185,194], []),
}


def fit_frontage(site, row):
    from scipy.ndimage import gaussian_filter1d
    from pit.registry import Road, ease, interpolate, length, normal

    signature, limits, controls = FRONTAGES[site.id]
    p = np.asarray(row["points"], dtype="<f8")
    if sha256(p.tobytes()).hexdigest()[:16] != signature:
        raise ValueError(f"{site.id}: review pit road against the new source")
    if controls:
        stations, offsets = np.array(controls).T
        d = length(p)
        u = np.unique(np.r_[d, stations])
        p = interpolate(u, d, p)
        p += normal(p)*np.interp(u, stations, offsets)[:, None]
    if site.id == 154:
        # Round the square corner before the exit joins turn 1.
        z = np.arange(483,531,2.)
        smooth = gaussian_filter1d(interpolate(z,u,p),2.6,axis=0,mode="nearest")
        p = np.vstack([p[u<487], smooth[2:-2], p[u>525]])
    if site.id == 157:
        # The first short branch cuts the track edge almost transversely.
        # Lead into that branch from the edge and rejoin at its eighth node.
        road = Road(site)
        along, lateral = road.project(p[[0,7]])
        a,b = road.signed(along)
        s = np.linspace(a-14,b,10)
        edge = road.half-1.3
        start = road.position(s, edge+(lateral[1]-edge)*ease((s-s[0])/(s[-1]-s[0])))
        p = np.vstack([start[:-1], p[7:]])
    row.update(points=np.round(p,2).tolist(), frontageM=limits)
    return row


def lines(venue):
    i = venue.id
    if i == 153:
        source = load(CACHE/"atlas/osm/madring-pit.json")
        way = next(w for w in source["elements"] if w["id"] == 1552567031)
        xy = venue.local([[p["lon"], p["lat"]] for p in way["geometry"]])
        return [("way/1552567031", np.round(xy,2).tolist())]
    if i in TRACK_WAYS:
        name, ids = TRACK_WAYS[i]
        source = load(CACHE/f"atlas/tracks/geojson/{name}.geojson")
        ways = {f["properties"]["osm_id"]:f["geometry"]["coordinates"]
                for f in source["features"] if f["geometry"]["type"]=="LineString"
                and f["properties"].get("osm_id") in ids}
        return [(f"way/{key}", np.round(venue.local(np.array(ways[key])[:,:2]),2).tolist())
                for key in ids]
    if i in EXCLUDE:
        return []
    if i in SERVICE:
        result = []
        for j in SERVICE[i]:
            f = venue.context["features"][j]
            if f["source"] != "OpenMapTiles" or f["kind"] not in ("service", "road"):
                raise ValueError(f"{i}: verify the new service layer")
            q = f["points"]
            if i == 5:
                q = q[:15]
            if i == 37 and j == 100:
                q[0] = result[-1][1][-1]  # 1 cm at a vector tile boundary
            result.append((f"OpenMapTiles/{j}",q))
        return result
    if i in BRANCHES:
        source = load(CACHE/f"atlas/osm/{i}.json")
        ways = {w["id"]: w for w in source["elements"]}
        def coordinates(id):
            w = ways[id]
            pts = venue.local([[p["lon"], p["lat"]] for p in w["geometry"]])
            return np.round(pts, 2).tolist()
        return [("way/"+str(key), coordinates(key)) for key in BRANCHES[i]]
    return [(f.get("osm") or f["source"], f["points"])
            for f in venue.context["features"] if f["kind"] == "pit"]


def select(venue):
    ways = lines(venue)
    if not ways:
        return
    original = [LineString(pts) for _, pts in ways]
    parts = shp.get_parts(shp.line_merge(shp.MultiLineString(original)))
    start = shp.Point(venue.frames[0, :2])
    if (venue.id in BRANCHES or venue.id in SERVICE or venue.id in FRONTAGES) and len(parts) != 1:
        raise ValueError(f"{venue.id}: disconnected ways")
    # Prefer the nearest viable candidate rather than a short spur on
    # another access road. The game expects service either side of lap zero.
    candidates = []
    for line in parts:
        d = line.distance(start)
        if line.length < 105 or d > 165:
            continue
        at = line.project(start)
        a = line.interpolate(max(0, at-14))
        b = line.interpolate(min(line.length, at+14))
        f = venue.frames[0]
        if (b.x-a.x)*f[4] - (b.y-a.y)*f[3] < 0:
            line = shp.reverse(line)
        candidates.append((d, line))
    if not candidates:
        return
    _, route = min(candidates, key=lambda a: a[0])
    sources = [ways[j][0] for j, part in enumerate(original)
               if route.intersection(part).length > .5]
    row = dict(revision=venue.site["revision"], sources=sources,
               points=shp.get_coordinates(route).tolist())
    return fit_frontage(venue, row) if venue.id in FRONTAGES else row


if __name__ == "__main__":
    records = {}
    for i in selection([]):
        answer = select(Venue(i, False))
        if answer:
            records[i] = answer
    # One row per venue. Compare and review OSM revisions before replacing.
    path = STAGE/"qa"/"pit-ways.json"
    lines_out = [json.dumps(str(i))+":"+json.dumps(row, ensure_ascii=False, separators=(",",":"))
                 for i, row in records.items()]
    path.write_text("{\n"+",\n".join(lines_out)+"\n}\n", encoding="utf-8")
    print(len(records), "mapped lanes", path.name)
