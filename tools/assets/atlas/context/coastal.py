"""RF-3D-02/03 RNF-05/07, SRS §7.2. NOAA public COPC archives via tile index.
The NOAA Digital Coast ZIP holds a set of simple five-point rectangles.
No shapefile paths are extracted to disk. Select the race corridor in UTM.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import re
import struct
import zipfile

from usgs import (CACHE, STAGE, ROOT, PAD, acquire, load, np, request,
                  route, save, shp, sys)
import pyproj

BASE = "https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/laz/geoid18/"
# Chosen surveys. Do not silently substitute a modern flight for a
# demolished venue, or a coastal topobathymetry subset for inland LiDAR.
TILES = {
    71: "2005_FL_SWFWMD_Polk",
    1124: "2010_California_Coastal",
    4814: "sc2014_horry",
    6209: "nc2015_phaseIII",
    6264: "me2016_usgs_me_ql2",
    8680: "fl2017_esc_santa_rosa",
    9480: "2021_ngs_topobathy_southTampaBay",
    10005: "2016_forest",
    10338: "fl2021_miami_dade",
    14835: "va2025_richmond",
}
SETS = {4: 1124, 5: 9480, 7: 10338, 49: 10005, 84: 4814, 123: 6209, 126: 14835,
        133: 10338, 134: 6264, 136: 71, 144: 8680, 145: 71}


def select(region, key):
    directory = BASE + str(key) + "/"
    path = ROOT / f"{key}.zip"
    if not path.exists():
        url = directory + f"tileindex_{TILES[key]}_m{key}.zip"
        with request(url) as data:
            path.write_bytes(data.read())
    with zipfile.ZipFile(path) as archive:
        def entry(extension):
            name = next(n for n in archive.namelist() if n.lower().endswith(extension))
            return archive.read(name)
        s, table, index = entry(".shp"), entry(".dbf"), entry(".shx")
        crs = pyproj.CRS.from_wkt(entry(".prj").decode())
    n, header, length = struct.unpack_from("<IHH", table, 4)
    if len(index) != 100 + 8*n:
        raise ValueError(f"{key} index does not match attribute table")
    offsets = np.frombuffer(index, dtype=">i4", offset=100)[::2] * 2
    forward = pyproj.Transformer.from_crs(4326, crs, always_xy=True)
    survey = shp.transform(region, forward.transform, interleaved=False)
    x0, y0, x1, y1 = survey.bounds
    boxes = np.asarray([struct.unpack_from("<4d", s, i+12) for i in offsets])
    match = (boxes[:,0] <= x1) & (boxes[:,2] >= x0) & (boxes[:,1] <= y1) & (boxes[:,3] >= y0)
    tiles = []
    areas = []
    for i in np.flatnonzero(match):
        if struct.unpack_from("<i",s,8 + offsets[i])[0] != 5:
            raise ValueError("Unexpected geometry")
        box = shp.box(*boxes[i])
        if not survey.intersects(box):
            continue
        row = table[header+i*length:header+(i+1)*length].decode("ascii").strip()
        url = row[row.index("https://"):]
        if not url.startswith(directory) or not re.fullmatch(r"[a-zA-Z0-9_./-]+[.]laz", url[len(directory):]):
            raise ValueError("Unexpected NOAA URL")
        item = {"sourceId": str(key), "metaUrl": directory + "index.html"}
        wgs = shp.transform(box, lambda x, y: forward.transform(x, y, direction="INVERSE"), interleaved=False)
        tiles.append((item, url, wgs))
        areas.append(box)
    coverage = shp.union_all(areas).intersection(survey).area / survey.area
    return tiles, coverage, crs.to_epsg()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ids", nargs="*", type=int)
    parser.add_argument("--download", action="store_true")
    args = parser.parse_args()
    chosen = args.ids or SETS.keys()
    ROOT.mkdir(exist_ok=True, parents=True)
    sites = {s["id"]: s for s in load(STAGE / "data/atlasCatalog.json") if s["available"]}
    sys.path.insert(0, str(CACHE / "atlas-ortho-las-libs"))
    with ThreadPoolExecutor(max_workers=2) as pool:
        for i in chosen:
            region = route(sites[i])
            key = SETS[i]
            tiles, coverage, epsg = select(region, key)
            print(i, "NOAA", key, epsg, len(tiles), round(coverage * 100, 2), flush=True)
            if coverage < 0.999 or not epsg:
                raise ValueError(f"{i}: incomplete survey or unknown CRS")
            if args.download:
                entries = list(pool.map(acquire, tiles))
                info = dict(id=i, project=f"NOAA_{key}", epsg=epsg,
                            margin=PAD, groundOnly=False, tiles=entries)
                target = ROOT / str(i) / "index.json"
                target.parent.mkdir(exist_ok=True)
                save(target, info)


if __name__ == "__main__":
    main()
