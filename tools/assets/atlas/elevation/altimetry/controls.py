"""SRS §7.2 RF-3D-02/03/04 RNF-05/07. Reproduce the Australian ATL03 checks.

Only reads Atlas geometry. All downloads and candidate results stay in the
cache. No NASA or PROJ services are involved in the regular layout build.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import re
import sys
import urllib.request

HERE = Path(__file__).resolve().parent
CACHE = HERE.parents[2] / ".cache"
sys.path[:0] = [str(CACHE / "atlas-libs"), str(CACHE / "atlas-ortho-libs")]
import numpy as np
from pyproj import Transformer
import shapely as shp

API = "https://openaltimetry.earthdatacloud.nasa.gov/data/api/icesat2/atl03"
GRIDS = {
    "egm08.tif": ("us_nga_egm08_25.tif", "4191d471eefebf24091b56dbc604353cb3b8cf8cc70e448bb9ae56a272bef17a"),
    "ga.tif": ("au_ga_AUSGeoid2020_20180201.tif", "1eb8bc33f6bf27e6f16d277ad4f38d92ffaec33a7e6e355b6f840a7ab79998af"),
}


def read(path):
    return json.loads(path.read_bytes())


def cached(path, url, fetch, limit):
    if not path.is_file():
        if not fetch:
            raise FileNotFoundError(f"{path} missing. Re-run with --fetch to acquire reviewed data.")
        with urllib.request.urlopen(url, timeout=100) as response:
            data = response.read(limit + 1)
        if not data or len(data) > limit:
            raise ValueError(f"Unexpected download length for {url}")
        path.write_bytes(data)
    return path


def geoid(cache, name, fetch):
    file, stamp = GRIDS[name]
    path = cached(cache / name, "https://cdn.proj.org/" + file, fetch, 90_000_000)
    if hashlib.sha256(path.read_bytes()).hexdigest() != stamp:
        raise ValueError(f"Changed PROJ grid {path}")
    # vgridshift subtracts the gridded geoid separation by default.
    grid = path.resolve().as_posix().replace(" ", "\\ ")
    return Transformer.from_pipeline("+proj=vgridshift +grids=" + grid)


def select_high(rows):
    """Hash ordered IEEE-754 triples, ignoring JSON and beam presentation order."""
    digest = hashlib.sha256()
    beams = {}
    for beam in sorted(rows, key=lambda row: row["beam_name"]):
        name = beam["beam_name"]
        high, = [v for v in beam["series"] if v["name"] == "High"]
        count = high["photon_count"]
        if not re.fullmatch("gt[123][lr]", name) or name in beams or len(high["data"]) != count:
            raise ValueError("Invalid ATL03 beam")
        if not count:
            continue
        data = np.asarray(sorted(high["data"]), dtype="<f8")
        if data.shape != (count, 3) or not np.isfinite(data).all():
            raise ValueError("Invalid ATL03 photons")
        digest.update(name.encode("ascii"))
        digest.update(data.tobytes())
        beams[name] = data
    return digest.hexdigest(), beams


def photons(cache, number, bbox, orbit, fetch):
    stamp, track = orbit["granule"].split("_")[1:3]
    date = f"{stamp[:4]}-{stamp[4:6]}-{stamp[6:8]}"
    rgt = int(track[:4])
    box = "&".join(f"{key}={value:.7f}" for key, value in zip(("minx", "miny", "maxx", "maxy"), bbox))
    url = f"{API}?date={date}&trackId={rgt}&{box}&photonConfidence=high&sampling=false&outputFormat=json"
    source = cached(cache / f"atl03-{number}-{rgt}-{date}.json", url, fetch, 10_000_000)
    stamp, data = select_high(read(source))
    if stamp != orbit["sha256"]:
        raise ValueError(f"Unreviewed OpenAltimetry response {source}")
    return data


def projection(lat):
    # Same tangent plane and axes as elevation.mjs and atlasgeo.Venue.
    r = math.pi / 180
    e2 = 0.00669437999014
    k = 1 - e2 * math.sin(lat * r) ** 2
    return np.array([6378137 * r * math.cos(lat * r) / math.sqrt(k),
                     -6378137 * r * (1 - e2) / (k ** 1.5)])


def quality(offset, heights):
    """Require measurements bracketing the crossing, without a broad vertical tail."""
    mad = np.median(np.abs(heights - np.median(heights)))
    if (len(heights) >= 6 and offset.min() <= -1.5 and offset.max() >= 1.5
            and np.ptp(offset) >= 5 and mad <= .19 and np.ptp(heights) < 1.6):
        return float(mad)
    return None


def crossings(site, track, corridor, photons, egm, ahd):
    if len(photons) < 6:
        return
    lat, lon, heights = photons.T
    scale = projection(site["lat"])
    origin = np.array([site["lon"], site["lat"]])
    p = (np.c_[lon, lat] - origin) * scale
    on_lane = shp.contains_xy(corridor, p[:, 0], p[:, 1])
    if not on_lane.any():
        return
    # In Australia these beams are nearly north-south. Sort by local z.
    # Require real returns on both sides, so a line across a gap cannot
    # generate an accepted point over a cloud or between road sections.
    _, order = np.unique(p[:, 1], return_index=True)
    if len(order) < 2:
        return
    beam = shp.LineString(p[order])
    for point in shp.get_parts(track.intersection(beam)):
        if point.geom_type != "Point":
            continue
        centre = np.asarray(point.coords[0])
        take = on_lane & (np.linalg.norm(p - centre, axis=1) < 8)
        if take.sum() < 6:
            continue
        mad = quality(p[take, 1] - centre[1], heights[take])
        if mad is None:
            continue
        args = lon[take], lat[take], heights[take]
        h_egm = egm.transform(*args, errcheck=True)[2]
        h_ahd = ahd.transform(*args, errcheck=True)[2]
        yield dict(s=round(track.project(point), 3), x=round(float(centre[0]), 3),
                   z=round(float(centre[1]), 3), photons=int(take.sum()), mad=round(mad, 3),
                   ellipsoid=round(float(np.median(heights[take])), 3),
                   egm2008=round(float(np.median(h_egm)), 3),
                   ahd=round(float(np.median(h_ahd)), 3))


def reproduce(cache, stage, fetch=False):
    catalog = {str(s["id"]): s for s in read(stage / "data/atlasCatalog.json")}
    egm = geoid(cache, "egm08.tif", fetch)
    ahd = geoid(cache, "ga.tif", fetch)
    output = {}
    for number, definition in read(HERE / "inputs.json").items():
        site = catalog[number] | read(stage / "data/atlas" / (number + ".json"))
        xyz = np.asarray(site["points"])[:, :3]
        if site["closed"]:
            xyz = np.vstack((xyz, xyz[0]))
        track = shp.LineString(xyz[:, [0, 2]])
        corridor = track.buffer(site["width"] * .5, quad_segs=8)
        shp.prepare(corridor)
        results = []
        for orbit in definition["passes"]:
            beams = photons(cache, number, definition["bounds"], orbit, fetch)
            for name, data in beams.items():
                for point in crossings(site, track, corridor, data, egm, ahd):
                    results.append(dict(granule=orbit["granule"], beam=name, **point))
        output[number] = sorted(results, key=lambda row: row["s"])
        stations = np.r_[0, np.cumsum(np.linalg.norm(np.diff(xyz[:, [0, 2]], axis=0), axis=1))]
        for hit in output[number]:
            h = float(np.interp(hit["s"], stations, xyz[:, 1])) + site["heightBase"]
            print(f"{number} {hit['granule'][6:14]} {hit['beam']} {hit['s']:.1f} m "
                  f"Atlas {h:.3f} EGM2008 {hit['egm2008']:.3f} AHD {hit['ahd']:.3f}")
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=CACHE / "atlas-altimetry")
    parser.add_argument("--stage", type=Path, default=CACHE / "atlas-stage")
    parser.add_argument("--fetch", action="store_true", help="Download missing public inputs.")
    args = parser.parse_args()
    args.cache.mkdir(exist_ok=True, parents=True)
    measured = reproduce(args.cache, args.stage, args.fetch)
    candidate = args.cache / "controls.candidate.json"
    candidate.write_text(json.dumps(measured, indent=2) + "\n", encoding="utf-8")
    if measured != read(HERE / "controls.json"):
        raise SystemExit(f"Review changed measurements in {candidate}")
    print("All reviewed control points reproduced.")
