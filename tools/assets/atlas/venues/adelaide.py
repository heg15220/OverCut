"""SRS §7.2 RF-3D-02/03 RNF-02/03/05/07. Adelaide municipal tree inspections.

Run adelaide.py to regenerate the reviewed atlas-city/6.json. The offline
survey reads only local data. Inspection dates and accuracy per tree are
unknown. Treat the values as municipal records, never as laser returns.
"""
from pathlib import Path
import csv
import hashlib
import io
import json
import math
import sys
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from atlasgeo import CACHE, Venue, cv, load, np, save
from orthos.canopy import load_canopy


ROOT = CACHE / "atlas-city"
SOURCE = "City of Adelaide – Street Trees (inspection heights)"
CATALOG = "https://data.sa.gov.au/data/dataset/street-trees"
URL = "https://s3.ap-southeast-2.amazonaws.com/dmzweb.adelaidecitycouncil.com/OpenData/Street_Trees/Street_Trees.csv"
SHA = "11592f667645353a57191a5c056037d2c2aa666f62897db173b6dc3d4ae5f736"
TERMS = "https://creativecommons.org/licenses/by/4.0/"


def digest(rows):
    return hashlib.sha256(json.dumps(rows, separators=(",", ":")).encode()).hexdigest()


def records(site, data):
    """Keep local x, z, inspected height and palm flag. Do not copy asset IDs."""
    reader = csv.DictReader(io.StringIO(data.decode("latin-1"), newline=""))
    fields = {"Geometry", "Height (Inspection)", "Common Name (Inspection)"}
    if not fields.issubset(reader.fieldnames or []):
        raise ValueError("Unexpected council CSV schema")
    entries = {}
    for row in reader:
        # The CSV Geometry column is a projected Web Mercator WKT point.
        # The separate easting/northing columns are in a different CRS.
        point = row["Geometry"].strip()
        height = row["Height (Inspection)"].strip()
        if not height or not point.startswith("POINT (") or not point.endswith(")"):
            continue
        x, y = map(float, point[7:-1].split())
        h = float(height)
        if not (2.4 <= h <= 42 and abs(x) < 20100000 and abs(y) < 20100000):
            continue
        lon = math.degrees(x / 6378137)
        lat = math.degrees(math.atan(math.sinh(y / 6378137)))
        p = site.local([lon, lat])
        if np.any((p < site.origin) | (p >= site.origin + site.size)):
            continue
        key = tuple(round(float(c), 2) for c in p)
        obs = (h, int("palm" in row["Common Name (Inspection)"].lower()))
        values = entries.setdefault(key, set())
        values.add(obs)
    # A conflicting pair at one coordinate cannot be reliably disambiguated.
    return [[x, z, *next(iter(values))] for (x,z),values in sorted(entries.items()) if len(values) == 1]


def prepare(site, data):
    if site.id != 6 or hashlib.sha256(data).hexdigest() != SHA:
        raise ValueError("Recheck changed council data and licence before regenerating")
    rows = records(site, data)
    if not rows:
        raise ValueError("No municipal trees in window")
    return dict(id=6, source=SOURCE, credit="© City of Adelaide. Extracted and reprojected inspection records.",
                dateAccessed="2026-12-13", license="CC BY 4.0", terms=TERMS, url=CATALOG,
                inputs=[dict(url=URL, sha256=SHA)], origin=[site.lon,site.lat],
                x=site.x, z=site.z, size=round(site.size,3), schema=["x","z","heightM","palm"],
                sha256=digest(rows), trees=rows)


def observations(site, path):
    d = load(path)
    expected = dict(id=6, source=SOURCE, origin=[site.lon,site.lat], license="CC BY 4.0",
                    x=site.x, z=site.z, size=round(site.size,3), sha256=digest(d["trees"]),
                    inputs=[dict(url=URL,sha256=SHA)])
    if any(d.get(k) != v for k,v in expected.items()):
        raise ValueError("Stale, damaged or misregistered Adelaide tree survey")
    data = np.asarray(d["trees"], dtype=float)
    if (data.ndim != 2 or data.shape[1] != 4 or not np.isfinite(data).all() or
        np.any((data[:,2] < 2.4) | (data[:,2] > 42)) or not np.isin(data[:,3], (0,1)).all() or
        np.any((data[:,:2] < site.origin) | (data[:,:2] > site.origin+site.size))):
        raise ValueError("Invalid Adelaide tree survey")
    return data


def merge(site, items, records, chm):
    """Transfer heights only to unambiguous mutual neighbours.

    Unknown street trees need independent crown evidence. Never move an
    existing point, replace an explicit height, or infer trees across a
    road from a distant crown. Survey applies all surface exclusions later.
    """
    from scipy.spatial import cKDTree

    result = list(items)
    ix = [i for i,f in enumerate(items) if f["kind"] == "tree" and f["points"]]
    points = np.asarray([items[i]["points"][0] for i in ix]).reshape(-1,2)
    if not len(records):
        return result
    coords = records[:,:2]
    dist, near = cKDTree(points).query(coords, k=2)
    back_dist, back = cKDTree(coords).query(points, k=2)
    if chm is not None:
        # load_canopy requested at a metre per pixel. The trunk can lie
        # beside the highest pixel of its crown, particularly by a kerb.
        crown = cv.dilate(chm, cv.getStructuringElement(cv.MORPH_ELLIPSE,(7,7)))
    for i,(x,z,h,palm) in enumerate(records):
        j = near[i,0]
        if dist[i,0] <= 3.5:
            if (back[j,0] != i or dist[i,1]-dist[i,0] < .75 or
                back_dist[j,1]-back_dist[j,0] < .75 or items[ix[j]].get("height")):
                continue
            tree = dict(items[ix[j]], height=float(h), inspection=True)
            result[ix[j]] = tree
        elif dist[i,0] > 6 and chm is not None:
            u,v = np.floor(site.uv([x,z])*len(chm)).astype(int)
            if not (0 <= u < len(chm) and 0 <= v < len(chm) and crown[v,u] >= 3):
                continue
            tree = dict(source=SOURCE, kind="tree", points=[[float(x),float(z)]],
                        height=float(h), inspection=True)
            result.append(tree)
        else:
            continue
        if palm and not tree.get("sub"):
            tree["sub"] = "palm"
    return result


def annotate(site, items, root=ROOT):
    if site.id != 6:
        return items
    data = observations(site, root/"6.json")
    return merge(site, items, data, load_canopy(site, round(site.size)))


if __name__ == "__main__":
    if len(sys.argv) > 2:
        raise SystemExit("Usage: adelaide.py [Street_Trees.csv]")
    if len(sys.argv) == 2:
        data = Path(sys.argv[1]).read_bytes()
    else:
        with urlopen(Request(URL, headers={"User-Agent":"geographic-catalogue/2.0"}), timeout=60) as response:
            data = response.read(5000000)
    site = Venue(6, with_returns=False)
    info = prepare(site, data)
    ROOT.mkdir(exist_ok=True)
    save(ROOT/"6.json", info)
    print("Adelaide", len(info["trees"]), "municipal records", info["sha256"])
