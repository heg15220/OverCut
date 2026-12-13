"""RF-3D-02/03 RNF-05/07, SRS §7.2. USGS 3DEP source LAZ for areas outside EPT.

Find public-domain point clouds intersecting the raceway + 250 m on each
side in the original USGS distribution. Retain the survey's actual CRS.
https://www.usgs.gov/the-national-map-data-delivery/gis-data-download
"""
import argparse
import hashlib
from http.client import HTTPException
import json
import math
from pathlib import Path
import re
import sys
import time
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from atlasgeo import CACHE, STAGE, np, shp, load, save

ROOT = CACHE / "atlas-context/lidar"
ENDPOINT = "https://tnmaccess.nationalmap.gov/api/v1/products"
SITES = [76, 103, 130]
PAD = 250
PROJECTS = {
    76: "NC_Phase4_Cabarrus_2016",
    103: "NC_Phase4_Cabarrus_2016",
    130: "NC_Phase4_Cabarrus_2016",
    # Other gaps in 3DEP are covered by NOAA via coastal.py.
}


def request(url, headers=None):
    if urlsplit(url).scheme != "https" or urlsplit(url).hostname not in {
        "tnmaccess.nationalmap.gov", "rockyweb.usgs.gov", "prd-tnm.s3.amazonaws.com",
        "noaa-nos-coastal-lidar-pds.s3.amazonaws.com"
    }:
        raise ValueError(f"Unknown distribution host: {url}")
    for attempt in range(6):
        try:
            req = Request(url, headers={"User-Agent": "OverCut Atlas survey / 2.0", **(headers or {})})
            return urlopen(req, timeout=100)
        except (OSError, HTTPException) as exc:
            if attempt == 5:
                raise
            delay = 2 ** (attempt + 1)
            if isinstance(exc, HTTPError):
                if exc.code not in {408, 429, 500, 502, 503, 504}:
                    raise
                if exc.code == 429:
                    after = exc.headers.get("Retry-After", "")
                    delay = max(60 * (attempt + 1), int(after) if after.isdecimal() else 0)
            print(url.split("/")[-1][:100], str(exc), "retry in", delay, "seconds", flush=True)
            time.sleep(delay)


def route(site):
    lat, lon, key = site["lat"], site["lon"], str(site["id"])
    rad = math.pi / 180
    e2 = 0.00669437999014
    d = 1 - e2 * math.sin(lat * rad)**2
    east = 6378137 * rad * math.cos(lat * rad) / math.sqrt(d)
    north = 6378137 * rad * (1 - e2) / d**1.5
    scale = np.array([east, -north])
    layout = load(STAGE / "data/atlas" / (key+".json"))
    samples = np.asarray(layout["points"])[:, [0, 2]]
    if layout["closed"]:
        samples = np.vstack([samples, samples[0]])
    corridor = shp.LineString(samples).buffer(PAD + site["width"] / 2 + 5)
    region = shp.transform(corridor, lambda v: v / scale + [lon, lat])
    return region


def survey(site):
    key = str(site["id"])
    region = route(site)
    folder = ROOT / key
    folder.mkdir(exist_ok=True, parents=True)
    params = dict(datasets="Lidar Point Cloud (LPC)", outputFormat="JSON", max=1000,
                  bbox=",".join(f"{n:.8f}" for n in region.bounds))
    url = ENDPOINT + "?" + urlencode(params)
    path = folder / "products.json"
    if not path.exists() or load(path)["url"] != url:
        for attempt in range(4):
            with request(url) as response:
                result = json.load(response)
            if "total" in result and (int(result["total"] or 0) == len(result["items"]) or result.get("filteredOut")):
                break
            if attempt == 3:
                print(key, "failed", str(result)[:800], flush=True)
                return {}
            time.sleep(8 * (2**attempt))
        save(path, {"url": url, "results": result["items"]})
    groups = {}
    for item in load(path)["results"]:
        obj = item.get("downloadLazURL") or item.get("downloadURL")
        if not obj or not obj.lower().endswith(".laz"):
            continue
        b = item["boundingBox"]
        box = shp.box(b["minX"], b["minY"], b["maxX"], b["maxY"])
        if not region.intersects(box):
            continue
        project = obj.split("/")[-3]
        groups.setdefault(project, []).append((item, obj, box))
    print(key, [(name, len(items), round(sum(t[0]["sizeInBytes"] for t in items) / 1e6),
                 round(100 * shp.union_all([t[-1] for t in items]).intersection(region).area / region.area, 2))
                for name, items in groups.items()], flush=True)
    return groups


def chunks(url, part, size):
    """The original LAZ distribution can time out on long full-file reads.
    Resume at the last byte received and validate each response before append.
    """
    position = part.stat().st_size if part.exists() else 0
    if position > size:
        raise ValueError(f"Oversized partial file: {part}")
    with part.open("ab") as out:
        while position < size:
            last = min(position + 16777216, size) - 1
            header = {"Range": f"bytes={position}-{last}"}
            with request(url, header) as response:
                if response.status != 206 or response.headers.get("Content-Range") != f"bytes {position}-{last}/{size}":
                    raise IOError(f"Unexpected range for {part.name}: {response.headers.get('Content-Range')}")
                while position <= last:
                    buf = response.read(min(1048576, last + 1 - position))
                    if not buf:
                        raise IOError(f"Short range for {part.name}")
                    out.write(buf)
                    out.flush()
                    position += len(buf)


def acquire(obj):
    import laspy
    item, url, box = obj
    name = urlsplit(url).path.split("/")[-1]
    if not re.fullmatch(r"[a-zA-Z0-9._-]+[.]laz", name, re.I):
        raise ValueError(f"Unknown point cloud name: {name}")
    dest = ROOT / "tiles" / name
    dest.parent.mkdir(exist_ok=True)
    ranged = urlsplit(url).hostname == "rockyweb.usgs.gov"
    part = dest.with_suffix(".ranges" if ranged else ".part")
    if not dest.exists():
        for trial in range(3):
            try:
                if ranged:
                    chunks(url, part, item["sizeInBytes"])
                else:
                    with request(url) as src, part.open("wb") as out:
                        while block := src.read(1048576):
                            out.write(block)
                with laspy.open(part) as cloud:
                    if cloud.header.point_count < 1:
                        raise ValueError(f"Empty point cloud {name}")
                part.replace(dest)
                break
            except (OSError, HTTPException):
                if trial == 2:
                    raise
                time.sleep(3)
    metadata = dest.with_suffix(".json")
    if metadata.exists():
        saved = load(metadata)
        if saved["bytes"] == dest.stat().st_size:
            return saved
    counts = np.zeros(256, dtype=np.int64)
    with laspy.open(dest, laz_backend=laspy.LazBackend.Lazrs) as cloud:
        hdr = cloud.header
        crs = hdr.parse_crs()
        for block in cloud.chunk_iterator(1000000):
            counts += np.bincount(np.asarray(block.classification), minlength=256)
        if counts.sum() != hdr.point_count:
            raise ValueError(f"Invalid point count {name}")
    with dest.open("rb") as stream:
        sha = hashlib.file_digest(stream, "sha256").hexdigest()
    result = dict(file=name, url=url, sourceId=item["sourceId"], metadata=item["metaUrl"],
                  bytes=dest.stat().st_size, sha256=sha, crs=crs.to_string() if crs else None,
                  wkt=crs.to_wkt() if crs else None, units=[a.unit_name for a in crs.axis_info] if crs else None,
                  bbox=list(box.bounds), mins=hdr.mins.tolist(), maxs=hdr.maxs.tolist(),
                  classes={str(i): int(n) for i, n in enumerate(counts) if n})
    print(name, result["crs"][:45] if crs else None, result["units"], result["classes"], flush=True)
    save(metadata, result)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ids", nargs="*", type=int)
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--workers", type=int, choices=[1, 2, 3], default=2)
    args = parser.parse_args()
    chosen = args.ids or SITES
    sites = [s for s in load(STAGE / "data/atlasCatalog.json")
             if s["available"] and s["country"] == "US" and s["id"] in chosen]
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        selections = list(pool.map(survey, sites))
        if not args.download:
            return
        sys.path.insert(0, str(CACHE / "atlas-ortho-las-libs"))
        for site, groups in zip(sites, selections):
            number = site["id"]
            project = PROJECTS.get(number)
            if project not in groups:
                print(number, "No selected source", flush=True)
                continue
            tiles = list(pool.map(acquire, groups[project]))
            result = dict(id=number, project=project, margin=PAD,
                          groundOnly=False, tiles=tiles)
            save(ROOT / str(number) / "index.json", result)


if __name__ == "__main__":
    main()
