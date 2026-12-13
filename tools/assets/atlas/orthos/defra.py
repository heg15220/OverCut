"""SRS §7.2 RF-3D-03 RNF-03. Georegister England's lidar and Sentinel measurements.

Intensity at the laser wavelength is not visible light. This produces a
decorrelated colour composite, not a 1 m photograph. Retain the source
resolution and the coverage ratio separately so it is labelled as such.
"""
import hashlib
import json
from pathlib import Path
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[2] / ".cache"
sys.path.insert(0, str(ROOT / "atlas-libs"))
import cv2
import numpy as np
from pyproj import Transformer, datadir

DIR = ROOT / "atlas-ortho-surveys"
DRAFT = ROOT / "atlas-ortho-draft"
BASE = ROOT / "atlas-ortho"
SOURCE = "Environment Agency 1 m LiDAR intensity / ESA WorldCover Sentinel-2 2021"
GRID = ROOT / "atlas-ortho-docs" / "uk_os_OSTN15_NTv2_OSGBtoETRS.tif"
if not GRID.is_file():
    raise FileNotFoundError(f"Download https://cdn.proj.org/{GRID.name} first")
datadir.append_data_dir(str(GRID.parent))
BNG = Transformer.from_crs(3857, 27700, always_xy=True, allow_ballpark=False)
cv2.setNumThreads(2)


def coordinates(bbox, n):
    """British National Grid coordinates at output pixel centres.

    Interpolate transformation residuals over short spans. Keep double
    precision until subtracting the origin of each 1 m survey tile.
    """
    west, south, east, north = bbox
    ticks = np.linspace(.5, n - .5, 65)
    a, b = np.meshgrid(west + ticks * (east-west)/n, north + ticks * (south-north)/n)
    xx, yy = BNG.transform(a, b)
    if "OSTN15" not in BNG.get_last_used_operation().definition:
        raise ValueError("OSTN15 datum transformation missing")
    pix = np.arange(n) + .5

    def grid(arr):
        cols = np.stack([np.interp(pix, ticks, line) for line in arr])
        return np.stack([np.interp(pix, ticks, line) for line in cols.T]).T
    return grid(xx), grid(yy)


def cloud(path):
    """The SU2545 source image is empty, derive the last-return intensity
    grid directly from the matching 2021 classified laser point cloud.
    Stream 68 million returns, keeping only the 5 km accumulation raster.
    """
    import io
    sys.path.insert(0, str(ROOT / "atlas-ortho-las-libs"))
    import laspy
    cache = path.with_suffix(".npz")
    if cache.exists():
        with np.load(cache) as data:
            return data["values"], float(data["x0"]), float(data["y0"])
    width = 5000
    count = np.zeros(width**2, dtype=np.int16)
    total = np.zeros(width**2, dtype=np.float32)
    with zipfile.ZipFile(path) as archive:
        raw = io.BytesIO(archive.read(next(n for n in archive.namelist() if n.lower().endswith(".laz"))))
    with laspy.open(raw, laz_backend=laspy.LazBackend.Lazrs) as las:
        x0, y0 = np.floor(las.header.mins[:2])
        for batch in las.chunk_iterator(1_000_000):
            keep = ((batch.return_number == batch.number_of_returns) &
                    (batch.classification != 7) & (batch.intensity > 0))
            col = np.floor(np.asarray(batch.x)[keep] - x0).astype(np.int32)
            row = width-1-np.floor(np.asarray(batch.y)[keep] - y0).astype(np.int32)
            inside = (col >= 0) & (col < width) & (row >= 0) & (row < width)
            index = (row[inside]*width + col[inside])
            np.add.at(total, index, batch.intensity[keep][inside])
            np.add.at(count, index, 1)
    values = (total / np.maximum(count, 1)).reshape(width, width)
    x0, y0 = x0+.5, y0+width-.5
    np.savez_compressed(cache, values=values, x0=x0, y0=y0)
    return values, x0, y0


def tile(path, xx, yy):
    if "point_cloud" in path.name:
        values, x0, y0 = cloud(path)
        return warp_to_site(values, xx, yy, x0, y0)
    with zipfile.ZipFile(path) as archive:
        tfw = next(n for n in archive.namelist() if n.lower().endswith(".tfw"))
        tif = next(n for n in archive.namelist() if n.lower().endswith(".tif"))
        sx, rot, skew, sy, x0, y0 = map(float, archive.read(tfw).split())
        if (sx, rot, skew, sy) != (1, 0, 0, -1):
            raise ValueError("unexpected raster orientation")
        raw = archive.read(tif)
        if raw[:4] == b"\x00" * 4 and not any(raw):
            return None
        values = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_UNCHANGED)
        if values is None or values.ndim != 2:
            raise ValueError(f"Not a readable 1 m intensity grid {path.name}")
    return warp_to_site(values, xx, yy, x0, y0)


def warp_to_site(values, xx, yy, x0, y0):
    values = values.astype(np.float32, copy=False)
    valid = np.isfinite(values) & (values > 0) & (values < 65535)
    values[~valid] = 0
    # Interpolate only inside valid support. Avoid dark seams where a
    # geometric no-data edge coincides with the 5 km UTM sheet boundary.
    relx = (xx - x0).astype(np.float32)
    rely = (y0 - yy).astype(np.float32)

    def warp(arr):
        return cv2.remap(arr, relx, rely, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)

    weight = warp(valid.astype(np.float32))
    signal = warp(values) / np.maximum(weight, .001)
    return signal, weight


def intensity(site, bbox, n):
    xx, yy = coordinates(bbox, n)
    cache = json.loads((DIR / f"{site}.json").read_bytes())
    records = sorted((r for r in cache["results"] if r["product"]["id"] == "national_lidar_programme_intensity"),
                     key=lambda r: int(r["year"]["id"]))
    if site == 16:
        records = [r for r in cache["results"] if
                   (r["product"]["id"], r["tile"]["id"]) in {
                       ("national_lidar_programme_intensity", "SU2540"),
                       ("national_lidar_programme_point_cloud", "SU2545")}]
    evidence = []
    layers = {}
    for record in records:
        path = DIR / (record["label"] + ".zip")
        array = tile(path, xx, yy)
        if array is None:
            continue
        data, weight = array
        if not (weight > .2).any():
            continue
        evidence.append({"uri": record["uri"], "year": record["year"]["id"], "name": path.name,
                         "sha256": hashlib.sha256(path.read_bytes()).hexdigest()})
        # Same campaign tiles share their optical return scale.
        key = record["year"]["id"]
        if key not in layers:
            layers[key] = np.zeros_like(data), np.zeros_like(weight)
        total, support = layers[key]
        total += weight * data
        support += weight
    z = np.zeros((n, n), dtype=np.float32)
    coverage = np.zeros_like(z)
    for year, (total, support) in layers.items():
        valid = support > .2
        total /= np.maximum(support, .001)
        sample = np.log1p(total[valid])
        q1, median, q3 = np.percentile(sample, (15, 50, 85))
        z[valid] = np.clip((sample - median) / max(.15, (q3-q1)/2), -2.35, 2.35)
        coverage[valid] = 1
    return z, coverage, evidence


def composite(site, source_name=SOURCE, measurement=intensity):
    meta = json.loads((BASE / f"{site}.json").read_bytes())
    source = BASE / f"{site}.jpg"
    if meta["source"] == source_name:
        meta = json.loads((DRAFT / f"{site}.previous.json").read_bytes())
        source = DRAFT / f"{site}.previous.jpg"
    if not meta["source"].startswith("ESA WorldCover"):
        raise ValueError("Only fuse the 2021 composite as RGB")
    n = round(meta["size"])
    z, coverage, evidence = measurement(site, meta["bbox"], n)
    ratio = float(coverage.mean())
    print(site, "intensity coverage", round(100 * ratio, 2), "%", len(evidence), "tiles", flush=True)
    data = cv2.imread(str(source), cv2.IMREAD_COLOR)
    rgb = cv2.resize(data, (n, n), interpolation=cv2.INTER_CUBIC).astype(np.float32)
    # Spatial residual, with a second, coarser scale to capture the contrast
    # of larger features like paddocks, agricultural fields and tree lines.
    def local(field, radius):
        return cv2.boxFilter(field, -1, (radius, radius))

    a = local(coverage, 17)
    b = local(coverage, 55)
    local_z = local(z, 17) / np.maximum(a, .01)
    wide_z = local(z, 55) / np.maximum(b, .01)
    detail = .55 * (z-local_z) + .45 * (z-wide_z)
    intensity_detail = np.clip(detail, -2.15, 2.15) * np.minimum(coverage, a)
    # A gain in luma only keeps the sensor's near-IR out of the RGB channels.
    # No vector overlays or procedurally seeded texture in the source raster.
    y = cv2.cvtColor(rgb, cv2.COLOR_BGR2GRAY)
    gain = 1 + .21 * intensity_detail * np.clip((235-y) / 140, .2, 1)
    result = np.clip(rgb * gain[:, :, None], 0, 255).astype(np.uint8)
    DRAFT.mkdir(exist_ok=True)
    path = DRAFT / f"{site}.jpg"
    cv2.imwrite(str(path), result, [cv2.IMWRITE_JPEG_QUALITY, 96])
    cv2.imwrite(str(DRAFT / f"{site}.check.jpg"), cv2.resize(result,(500, 500),interpolation=cv2.INTER_AREA))
    entry = {**meta, "source": source_name, "width": n, "lidar": evidence, "opticalSource": meta["source"],
             "opticalSpacingM": 10, "lidarSpacingM": 1, "lidarFraction": round(ratio, 5),
             "opticalSha256": hashlib.sha256(source.read_bytes()).hexdigest(),
             "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}
    (DRAFT / f"{site}.json").write_text(json.dumps(entry), encoding="utf-8")


if __name__ == "__main__":
    for site in map(int, sys.argv[1:] or [16,17,66,78,99,100,118,122]):
        composite(site)
