"""SRS §7.2 RF-3D-01/03 RNF-02/03/04/05/07. Predicted canopy only.

Extract metre grids from Meta/WRI 2024 CHM. Each sample represents canopy
height estimated from satellite images. Never use as ground, roof, LiDAR,
optical imagery, or evidence that a specific individual tree exists.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import re
import struct
import sys
from urllib.request import Request, urlopen
import zlib

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from atlasgeo import CACHE, Venue, np, save, shp

ROOT = CACHE / "atlas-ortho-revision"
PRODUCTION = CACHE / "atlas-canopy"
SITES = (6, 8, 21, 23, 29, 37, 40, 41, 53, 54, 72, 73, 75, 87, 93, 105, 106, 110, 124,
         154, 155, 156, 157, *range(218, 255), 262)
BASE = "https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/"
REGISTRY = "https://registry.opendata.aws/dataforgood-fb-forests/"
SOURCE = "Meta/WRI High Resolution Canopy Height Maps 2024 (satellite prediction)"
CREDIT = ("Meta and World Resources Institute (WRI), 2024. High Resolution Canopy Height Maps (CHM). "
          "Source imagery for CHM © 2016 Maxar. Cropped and reprojected. Predicted canopy height only.")
WORLD = math.tau * 6378137.
HEAD = 1052672
EMPTY = 255


def digest(data):
    return hashlib.sha256(data).hexdigest()


def load_canopy(site, side, root=PRODUCTION):
    """Sample a reviewed .u8 layer in scene coordinates, returning -9999 for unknown."""
    stem = root / str(site.id)
    if not stem.with_suffix(".json").exists():
        if stem.with_suffix(".u8").exists():
            raise ValueError(f"{site.id} orphan canopy grid")
        return None
    meta = json.loads(stem.with_suffix(".json").read_bytes())
    raw = stem.with_suffix(".u8").read_bytes()
    n = math.isqrt(len(raw))
    expected = dict(id=site.id, size=n, n=n, spacingM=1, nodata=EMPTY, source=SOURCE,
                    origin=[site.lon,site.lat], sha256=digest(raw))
    if not n or n*n != len(raw) or any(meta.get(k) != v for k,v in expected.items()):
        raise ValueError(f"{site.id} stale or misregistered canopy")
    data = np.frombuffer(raw, dtype="u1").reshape(n, n)
    ticks = (np.arange(side)+.5)*site.size/side
    uu = np.floor(site.x-meta["x"]+ticks).astype(int)
    vv = np.floor(site.z-meta["z"]+ticks).astype(int)
    result = data[np.ix_(vv.clip(0,n-1), uu.clip(0,n-1))].astype("f4")
    result[(vv<0)|(vv>=n),:] = EMPTY
    result[:,(uu<0)|(uu>=n)] = EMPTY
    result[result == EMPTY] = -9999
    return result


def keys(bbox):
    """CHM files follow the Web Mercator quadkey convention at level 9."""
    left, bottom, right, top = bbox
    first = math.floor((.5+left/WORLD)*512)
    last = math.ceil((.5+right/WORLD)*512)
    north = math.floor((.5-top/WORLD)*512)
    south = math.ceil((.5-bottom/WORLD)*512)
    for x in range(first, last):
        for y in range(north, south):
            yield "".join(str(((x >> i) & 1)+2*((y >> i) & 1)) for i in reversed(range(9)))


def fetch(path, url, acquire, span=None):
    if not path.exists():
        if not acquire:
            raise FileNotFoundError(f"{path.name} requires --acquire")
        headers = {} if span is None else {"Range":f"bytes={span[0]}-{span[1]}"}
        with urlopen(Request(url, headers=headers), timeout=90) as f:
            if span and (f.status != 206 or not f.headers.get("Content-Range", "").startswith(
                    f"bytes {span[0]}-{span[1]}/")):
                raise ValueError(f"Server did not return selected rows of {path.name}")
            data = f.read()
        if span and len(data) != span[1]-span[0]+1:
            raise ValueError(f"Short raster range {path.name}")
        path.write_bytes(data)
    return path.read_bytes()


def header(buf):
    """Validate the specific BigTIFF layout before decoding byte-predicted rows."""
    if buf[:8] != b"II+\x00\x08\x00\x00\x00":
        raise ValueError("Expected little endian BigTIFF")
    pos = struct.unpack_from("<Q", buf, 8)[0]
    count = struct.unpack_from("<Q", buf, pos)[0]
    tags = {}
    for i in range(count):
        tag, kind, n, val = struct.unpack_from("<HHQQ", buf, pos+8+20*i)
        tags[tag] = (kind, n, val)
    for tag, val in {256:65536, 257:65536, 258:8, 259:8, 277:1, 278:1, 317:2, 339:1}.items():
        if tags[tag][1:] != (1, val):
            raise ValueError(f"Unexpected CHM TIFF tag {tag}")
    for tag in (273, 279):
        if tags[tag][:2] != (16, 65536):
            raise ValueError(f"Unexpected row table {tag}")
    geo = struct.unpack_from("<32H", buf, tags[34735][2])
    if geo[4:12] != (1024,0,1,1,1025,0,1,1) or geo[24:28] != (3072,0,1,3857):
        raise ValueError("Expected PixelIsArea in EPSG:3857")
    sx, sy, _ = struct.unpack_from("<3d", buf, tags[33550][2])
    i, j, _, west, north, _ = struct.unpack_from("<6d", buf, tags[33922][2])
    if (i,j) != (0,0) or not np.allclose([sx,sy], WORLD/2**25, rtol=1e-8):
        raise ValueError("Unexpected CHM pixel geometry")
    return west, north, sx, sy, (np.frombuffer(buf, "<u8", 65536, tags[tag][2]) for tag in (273,279))


def date_footprints(source, bbox):
    # The source contains very large polygons. Read their geometry in GEOS and
    # only keep the acquisition dates that actually intersect this window.
    text = source.decode("utf-8")
    dates = re.findall(r'"acq_date"\s*:\s*"(\d{4}-\d\d-\d\d)"', text)
    shapes = shp.get_parts(shp.from_geojson(text))
    if len(dates) != len(shapes):
        raise ValueError("Unknown observation date schema")
    bounds = shp.box(*bbox)
    selected = sorted({date for date, use in zip(dates, shp.intersects(shapes, bounds)) if use})
    if not selected:
        raise ValueError("No matching date footprint")
    return selected


def make(site, acquire=False):
    if site.id not in SITES:
        raise ValueError("Only reviewed Atlas sites are enabled")
    n = round(site.size)
    if not math.isclose(n,site.size):
        raise ValueError("Incompatible local grid")
    destination = ROOT / "canopy"
    destination.mkdir(parents=True, exist_ok=True)
    # Older photo crops need not have the same corners as the current scene.
    # Always derive the grid from the actual local origin and span.
    w,north = site.geographic(site.origin)
    e,south = site.geographic(site.origin+site.size)
    def mercator(xz):
        lon,lat = np.radians(site.geographic(xz)).T
        return 6378137*lon, 6378137*np.arcsinh(np.tan(lat))
    left,top = mercator(site.origin)
    right,bottom = mercator(site.origin+site.size)
    xx, yy = mercator(site.origin+(np.arange(n)[:,None]+.5))
    files = []
    result = np.full((n,n), EMPTY, dtype="u1")
    for key in keys((left,bottom,right,top)):
        url = BASE+"chm/"+key+".tif"
        buf = fetch(ROOT/(key+".first"), url, acquire, (0, HEAD-1))
        x0,y0,sx,sy,(offsets,counts) = header(buf)
        cols = np.floor((xx-x0)/sx).astype(int)
        rows = np.floor((y0-yy)/sy).astype(int)
        px, = np.nonzero((cols >= 0) & (cols < 65536))
        py, = np.nonzero((rows >= 0) & (rows < 65536))
        if not len(px) or not len(py):
            continue
        a = max(0,math.floor((y0-top)/sy)-1)
        z = min(65536,math.ceil((y0-bottom)/sy)+1)
        lo,hi = int(offsets[a]),int(offsets[z-1]+counts[z-1])-1
        if not 0 < hi-lo < 100_000_000 or not np.array_equal(offsets[a+1:z], offsets[a:z-1]+counts[a:z-1]):
            raise ValueError("Expected contiguous strip range")
        body = fetch(ROOT/f"{key}.{lo}.{hi}.strips", url, acquire, (lo,hi))
        for v in py:
            row = rows[v]
            start = int(offsets[row])-lo
            compressed = body[start:start+int(counts[row])]
            unpacked = zlib.decompressobj().decompress(compressed, 65537)
            if len(unpacked) != 65536:
                raise ValueError("Damaged CHM strip")
            # TIFF predictor 2, horizontal deltas with unsigned byte wraparound.
            scan = np.cumsum(np.frombuffer(unpacked, "u1")[:cols[px[-1]]+1], dtype="u1")
            result[v,px] = scan[cols[px]]
        meta_url = BASE+"metadata/"+key+".geojson"
        geo = fetch(ROOT/(key+".geojson"), meta_url, acquire)
        dates = date_footprints(geo, (w,south,e,north))
        files.append(dict(url=url, headerRange=[0,HEAD-1], headerSha256=digest(buf), rowRange=[lo,hi],
                          rowSha256=digest(body), dateUrl=meta_url, dateSha256=digest(geo), dates=dates))
    if result.max() >= 120 or result.max() < 3:
        raise ValueError(f"{site.id} no or invalid coverage")
    raw = result.tobytes()
    meta = dict(id=site.id, x=site.x, z=site.z, size=n, n=n, spacingM=1,
                origin=[site.lon,site.lat], nodata=EMPTY, sha256=digest(raw),
                source=SOURCE, credit=CREDIT, license="CC BY 4.0", url=REGISTRY,
                terms="https://creativecommons.org/licenses/by/4.0/", dateAccessed="2026-12-13",
                units="metres above ground", method="Nearest source cell at each local metre centre",
                sourceGrid="Web Mercator, 1.194328567 projected metres per sample",
                canopyFraction3m=round(float((result >= 3).mean()),6), files=files)
    (destination/f"{site.id}.u8").write_bytes(raw)
    save(destination/f"{site.id}.json",meta)
    assert np.array_equal(load_canopy(site,n,destination),result)
    print("CANOPY", site.id, n, meta["canopyFraction3m"], int(result.max()), sorted(
        {d for entry in files for d in entry["dates"]}), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--acquire", action="store_true", help="Download missing public raster ranges")
    parser.add_argument("sites", type=int, nargs="*")
    args = parser.parse_args()
    for number in args.sites or SITES:
        make(Venue(number, with_returns=False), args.acquire)
