"""RF-3D-03 RF-SIM-12 RNF-05/07 §7.2. Register pit roads independently of the track axis.

Read the raw OSM snapshot used to build the atlas and store only the
chosen ways. Reuse attributed context coordinates if those are complete.
A mapped pit on the other course at a venue cannot be used here.
"""
import json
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
    73: [1577050072, 1577050076, 1577050071],
    76: [116034339, 401660631, 1052107105, 401660628],
    86: [922994815],
    94: [30815119],
    98: [413000959],
    105: [1436851708, 1436851709, 903048485],
    121: [104503569, 489425984],
    124: [267173063],
    131: [33119615],
    139: [109915844],
}

# Another track at the same complex, or a lane remote from the active
# start station. Only reference these after reviewing a different course.
EXCLUDE = {101, 103, 135, 147}

# Registered against the corresponding aerial image or the 2025 Norwegian
# surface model. 5 uses the taxiway to the right of the St Petersburg grid.
# These OSM-derived service lines are not tagged highway=raceway.
SERVICE = {5: [516], 30: [43], 37: [47, 100], 75: [26], 102: [7]}


def lines(venue):
    i = venue.id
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
    if (venue.id in BRANCHES or venue.id in SERVICE) and len(parts) != 1:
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
    return dict(revision=venue.site["revision"], sources=sources,
                points=shp.get_coordinates(route).tolist())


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
