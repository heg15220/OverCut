"""SRS §7.2 RF-3D-03 RNF-03. Disused Oran Park Raceway, before redevelopment.

Use radiometric calibration from the Landsat MTL, not a modern residential
ortho. The pan band resolves contrasts at 15 m, with broad RGB bands at
30 m. No claim of sub-metre precision or inventing individual structures.
"""
from pathlib import Path
import hashlib
import json
import math
import sys
import urllib.request

ROOT = Path(__file__).resolve().parents[2] / ".cache"
sys.path.insert(0, str(ROOT / "atlas-libs"))
import cv2
import numpy as np
from PIL import Image
from pyproj import Transformer

code = "LE07_L1TP_089084_20021201_20170127_01_T1"
prefix = f"https://storage.googleapis.com/gcp-public-data-landsat/LE07/01/089/084/{code}/{code}_"
folder = ROOT / "atlas-ortho-docs"
draft = ROOT / "atlas-ortho-draft"
source = "USGS Landsat 7 ETM+ 2002-12-01"
cv2.setNumThreads(2)


def main():
    folder.mkdir(exist_ok=True)
    draft.mkdir(exist_ok=True)
    inputs = []
    for suffix in ["MTL.txt", "B1.TIF", "B2.TIF", "B3.TIF", "B8.TIF"]:
        file = folder / f"{code}_{suffix}"
        if not file.exists():
            urllib.request.urlretrieve(prefix + suffix, file)
        inputs.append({"url": prefix + suffix, "sha256": hashlib.sha256(file.read_bytes()).hexdigest()})
    mtl = {}
    for line in (folder / f"{code}_MTL.txt").read_text().splitlines():
        if "=" in line:
            k, val = line.strip().split("=", 1)
            mtl[k.strip()] = val.strip().strip('"')
    if mtl["DATE_ACQUIRED"] != "2002-12-01" or int(mtl["IMAGE_QUALITY"]) != 9:
        raise ValueError("unexpected scene")
    base = json.loads((ROOT / "atlas-ortho" / "116.json").read_bytes())
    # Sample the sensor grid at twice its pitch only to retain fractional
    # geolocation on the final terrain. Actual optical limits stay in metadata.
    n = 4 * round(base["size"]/30)
    west, south, east, north = base["bbox"]
    u = (np.arange(n)+.5)/n
    x, y = np.meshgrid(west + u*(east-west), north + u*(south-north))
    # Collection 1 uses the north zone with negative northings in Australia.
    xx, yy = Transformer.from_crs(3857, 32600 + int(mtl["UTM_ZONE"]), always_xy=True).transform(x, y)
    cosz = math.sin(math.radians(float(mtl["SUN_ELEVATION"])))
    # Bound accepted TIFF dimensions using the known scene footprint.
    Image.MAX_IMAGE_PIXELS = 230_000_000

    def reflectance(band):
        scale = float(mtl[f"REFLECTANCE_MULT_BAND_{band}"])
        offset = float(mtl[f"REFLECTANCE_ADD_BAND_{band}"])
        with Image.open(folder / f"{code}_B{band}.TIF") as im:
            res, _, _ = im.tag_v2[33550]
            _, _, _, x0, y0, _ = im.tag_v2[33922]
            if res != (15 if band == 8 else 30):
                raise ValueError("unexpected pixel spacing")
            # This product's tie point is the centre of its first sample.
            mapx, mapy = (xx - x0)/res, (y0 - yy)/res
            i, j = int(mapx.min()) - 3, int(mapy.min()) - 3
            patch = np.asarray(im.crop((i, j, int(mapx.max()) + 4, int(mapy.max()) + 4)))
        if np.any(patch == 0):
            raise ValueError("no-data in footprint")
        radiance = (patch.astype(np.float32)*scale+offset)/cosz
        return cv2.remap(radiance, (mapx-i).astype("float32"), (mapy-j).astype("float32"), cv2.INTER_CUBIC)

    bgr = np.stack([reflectance(k) for k in (1, 2, 3)], axis=-1)
    pan = reflectance(8)
    # Subtract a dark-object path-radiance estimate for the three optical
    # bands. Preserve optical hue in the luminance detail fusion.
    floor = np.percentile(bgr, .5, axis=(0, 1))
    corrected = np.maximum(0, bgr - floor + .015)
    ratio = pan / np.maximum(.01, cv2.GaussianBlur(pan, (0, 0), 2.0))
    merged = corrected * np.clip(ratio, .56, 1.65)[:, :, None]
    display = np.clip(np.power(merged, 1/2.2)*365, 0, 255).astype(np.uint8)
    target = draft / "116.jpg"
    cv2.imwrite(str(target), display, [cv2.IMWRITE_JPEG_QUALITY, 98])
    cv2.imwrite(str(draft / "116.check.jpg"), cv2.resize(display, (500,500), interpolation=cv2.INTER_CUBIC))
    info = {k:base[k] for k in ("id","x","z","size","bbox")}
    info.update(source=source, width=n, url=prefix+"MTL.txt", opticalSpacingM=30, panSpacingM=15,
                acquisition=mtl["DATE_ACQUIRED"], geometricRmseM=float(mtl["GEOMETRIC_RMSE_MODEL"]),
                inputs=inputs, sha256=hashlib.sha256(target.read_bytes()).hexdigest())
    (draft / "116.json").write_text(json.dumps(info), encoding="utf-8")
    print(source, n, info["sha256"])


if __name__ == "__main__":
    main()
