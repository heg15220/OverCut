"""SRS §7.2 RF-3D-02/03 RNF-05/07. NDH 2022, venue 54.

Use the open paired height *models*, never imagery or restricted point clouds.
The LAS project grid is 25 cm. This is neither the measurement uncertainty nor
a promise that the operator surveyed every pixel.
"""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ATLAS = Path(__file__).resolve().parents[1]
CACHE = ATLAS.parent / ".cache"
sys.path[:0] = [str(ATLAS), str(CACHE / "atlas-libs"), str(CACHE / "atlas-ortho-libs")]
import cv2 as cv
import numpy as np
from PIL import Image
from pyproj import Transformer

cv.setNumThreads(1)
BASE = "https://hoydedata.no/arcgis/rest/services/Prosjekt_{}/ImageServer"
PROJECT = "NDH Trondheim-Malvik-Stjørdal 5pkt Midt 2022"
NUMBER = 5922
BOUNDS = (295655, 7036666, 296934, 7037945)
FACTOR = 4
ROOT = CACHE / "atlas-remote-qa13" / "norway"
NODATA = -9999.


def query(product):
    fields = ("NAME,LAS_PROJECT_ID,TYPE,TILGANG,AARSTALL,SISTEFLYDATO,"
              "PUNKTTETTHET,OPPLOSNING,LOWPS,OBJECTID")
    return BASE.format(product) + "/query?" + urlencode(dict(
        geometry=",".join(map(str, BOUNDS)), geometryType="esriGeometryEnvelope",
        inSR=25833, spatialRel="esriSpatialRelIntersects", returnGeometry="false",
        outFields=fields, where=f"LAS_PROJECT_ID={NUMBER} AND TILGANG='1'", f="json"))


def source_ids(catalogue):
    ids = []
    for feature in catalogue["features"]:
        a = feature["attributes"]
        if a["LAS_PROJECT_ID"] != NUMBER or a["LOWPS"] != .25:
            continue
        if not (a["TYPE"] == "1" and a["TILGANG"] == "1" and a["NAME"] == PROJECT
                and a["OPPLOSNING"] == .25 and a["PUNKTTETTHET"] == 5
                and a["AARSTALL"] == 2022 and a["SISTEFLYDATO"] == 1659052800000):
            raise ValueError("Check project edition, resolution and access rights")
        ids.append(int(a["OBJECTID"]))
    if len(set(ids)) != 2 or catalogue.get("exceededTransferLimit"):
        raise ValueError("Check native coverage in the project catalogue")
    return sorted(set(ids))


def tiles():
    # Bound the transfers independently of any ImageServer size limits.
    x, y, east, north = BOUNDS
    for west in range(x, east, 640):
        for south in range(y, north, 640):
            yield west, south, min(west+640, east), min(south+640, north)


def export_url(product, bbox, ids):
    x, y, east, north = bbox
    rule = dict(mosaicMethod="esriMosaicLockRaster", lockRasterIds=ids,
                mosaicOperation="MT_FIRST")
    return BASE.format(product) + "/exportImage?" + urlencode(dict(
        bbox=",".join(map(str, bbox)), bboxSR=25833, imageSR=25833,
        size=f"{(east-x)*FACTOR},{(north-y)*FACTOR}", format="tiff",
        pixelType="F32", interpolation="RSP_NearestNeighbor",
        renderingRule=json.dumps({"rasterFunction":"None"}, separators=(",",":")),
        mosaicRule=json.dumps(rule, separators=(",",":")), f="image"))


def download(url, target):
    request = Request(url, headers={"User-Agent":"OverCut-geographic-catalogue/2.0"})
    for retry in range(3):
        try:
            with urlopen(request, timeout=100) as response, target.open("wb") as stream:
                while data := response.read(1024*1024):
                    if stream.tell()+len(data) > 32*1024*1024:
                        raise ValueError("Unexpected ImageServer response size")
                    stream.write(data)
                size = response.headers.get("Content-Length")
                if size and stream.tell() != int(size):
                    raise OSError("Truncated transfer")
            return
        except (URLError, OSError) as exc:
            if retry == 2 or (isinstance(exc, HTTPError) and exc.code < 500):
                raise
            time.sleep(2**retry)


def read_tile(path, bbox):
    x, y, east, north = bbox
    with Image.open(path) as im:
        tags = im.tag_v2
        keys = tags[34735]
        geo = {keys[k]:keys[k+3] for k in range(4,len(keys),4) if keys[k+1]==0}
        if (im.mode != "F" or im.size != ((east-x)*FACTOR,(north-y)*FACTOR)
                or geo.get(1025) != 1 or geo.get(3072) != 25833
                or tags[33550][:2] != (.25,.25)
                or tags[33922][:5] != (0,0,0,x,north)):
            raise ValueError(f"{path.name}: unexpected CRS, size or grid registration")
        data = np.asarray(im, dtype=np.float32)
    if not ((data > -100) & (data < 2500)).all():
        raise ValueError(f"{path.name}: incomplete coverage")
    return data


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def acquire(root):
    root.mkdir(exist_ok=True, parents=True)
    records = {}
    for product in ("DTM","DOM"):
        catalog = root / f"{product}.json"
        if not catalog.exists():
            temp = catalog.with_suffix(".part")
            download(query(product), temp)
            source_ids(json.loads(temp.read_bytes()))
            temp.replace(catalog)
        ids = source_ids(json.loads(catalog.read_bytes()))
        for bbox in tiles():
            path = root / f"{product}-{bbox[0]}-{bbox[1]}.tif"
            url = export_url(product, bbox, ids)
            if not path.exists():
                temp = path.with_suffix(".part")
                download(url, temp)
                read_tile(temp, bbox)
                temp.replace(path)
            records[path.name] = dict(url=url, sha256=digest(path))
            print(path.name, records[path.name]["sha256"], flush=True)
    manifest = root / "files.json"
    if manifest.exists():
        if json.loads(manifest.read_bytes())["files"] != records:
            raise ValueError("The local project changed since acquisition")
    else:
        info = dict(files=records, dateAccessed=datetime.now(timezone.utc).date().isoformat())
        manifest.write_text(json.dumps(info,indent=2)+"\n", encoding="utf-8")


# Pin actual float samples. ImageServer may repack TIFFs without changing
# measurements. Hash the bytes again, independently, for source attribution.
SAMPLES = "12a3c82d2006bb53e703469ee78b1b6ca00a7b775fb85d67bd0bdd15dde08a45"
# Fit measured on the NHM baseline before fitting new track cross sections.
# Reapplying that fit to its own output would accumulate a datum shift.
REFERENCE_FIT = (-.01396,.0848)


def mosaic(root):
    manifest = json.loads((root / "files.json").read_bytes())
    h = hashlib.sha256()
    west, south, east, north = BOUNDS
    layers = []
    for product in ("DTM","DOM"):
        layer = np.empty(((north-south)*FACTOR, (east-west)*FACTOR), dtype="f4")
        ids = source_ids(json.loads((root / f"{product}.json").read_bytes()))
        for bbox in tiles():
            x, y, right, top = bbox
            path = root / f"{product}-{x}-{y}.tif"
            record = manifest["files"][path.name]
            if record["sha256"] != digest(path) or record["url"] != export_url(product,bbox,ids):
                raise ValueError(f"{path.name}: inconsistent source")
            tile = read_tile(path,bbox)
            h.update(np.ascontiguousarray(tile, dtype="<f4"))
            layer[(north-top)*FACTOR:(north-y)*FACTOR, (x-west)*FACTOR:(right-west)*FACTOR] = tile
        layers.append(layer)
    if h.hexdigest() != SAMPLES:
        raise ValueError("Check updated NDH survey before rebuilding")
    ground, height = layers
    # Subtract at matching native centres. Never smooth roofs or crowns into
    # neighbouring asphalt by interpolating across a vertical discontinuity.
    height -= ground
    if height.max() >= 160:
        raise ValueError("Unexpected surface elevations")
    np.maximum(height,0,out=height)
    return ground, height, manifest


def uv(east, north):
    u = (east-BOUNDS[0])*FACTOR-.5
    v = (BOUNDS[3]-north)*FACTOR-.5
    if not ((u>=0).all() and (u<(BOUNDS[2]-BOUNDS[0])*FACTOR-1).all()
            and (v>=0).all() and (v<(BOUNDS[3]-BOUNDS[1])*FACTOR-1).all()):
        raise ValueError("Requested area outside NDH project")
    return u.astype("f4"), v.astype("f4")


def blocks(img):
    h,w = img.shape
    return img.reshape(h//FACTOR,FACTOR,w//FACTOR,FACTOR).transpose(
        0,2,1,3).reshape(h//FACTOR,w//FACTOR,FACTOR*FACTOR)


def aggregate(dtm, objects):
    # A trimmed mean preserves affine slopes. The upper median is an actual
    # height at a footprint boundary, never the average of roof and street.
    ground = np.partition(blocks(dtm), (2,13), axis=-1)[...,2:14].mean(axis=-1)
    height = np.partition(blocks(objects), 8, axis=-1)[...,8]
    return ground, height


def strips(site, ground, height):
    trans = Transformer.from_crs(4326,25833,always_xy=True,allow_ballpark=False)
    n = round(site.size)
    ticks = (np.arange(n*FACTOR)+.5)/FACTOR
    lon, lat = site.geographic(site.origin + ticks[:,None]).T
    for start in range(0,n,32):
        rows = slice(start,min(n,start+32))
        grid = np.meshgrid(lon,lat[rows.start*FACTOR:rows.stop*FACTOR])
        a,b = uv(*trans.transform(*grid))
        yield rows, cv.remap(ground,a,b,cv.INTER_LINEAR), cv.remap(height,a,b,cv.INTER_NEAREST)


def register(site, ground):
    # The scene mesh is deliberately cut below the race deck. Register to
    # its actual centreline, never to the artificial depression under it.
    trace = site.frames[:,:2]-site.origin-.5
    if not ((trace>=0) & (trace<len(ground)-1)).all():
        raise ValueError("Check road extent against survey")
    u,v = trace.T.astype("f4")
    measured = cv.remap(ground,u,v,cv.INTER_LINEAR).reshape(-1)
    delta = measured - site.site["heightBase"] - site.frames[:,2]
    offset = round(float(np.median(delta)),5)
    residual = np.abs(delta-offset)
    mad = round(float(np.median(residual)),5)
    if not (len(delta) > 250 and abs(offset)<.25 and mad<.15 and np.max(residual)<.65):
        raise ValueError(f"Check datum shift {offset} m and residual {mad} m")
    return offset, mad


def prepare(root=ROOT):
    from atlasgeo import Venue
    site = Venue(54,with_returns=False)
    if (site.x,site.z,site.size,site.site["heightBase"]) != (-621,-701,1200,161):
        raise ValueError("Recheck venue frame against survey")
    dtm, objects, manifest = mosaic(root / "raw")
    n = round(site.size)
    ground = np.empty((n,n),dtype="<f4")
    height = np.empty_like(ground)
    for rows, base, above in strips(site, dtm, objects):
        ground[rows], height[rows] = aggregate(base,above)
    if not np.allclose(register(site,ground),REFERENCE_FIT,rtol=0,atol=.015):
        raise ValueError("Check road against the recorded NDH registration")
    offset, mad = REFERENCE_FIT
    ground -= site.site["heightBase"] + offset
    folder = root / "candidate" / "atlas-lidar"
    folder.mkdir(exist_ok=True,parents=True)
    ground.tofile(folder/"54.ground")
    height.tofile(folder/"54.f32")
    report = dict(id=54,x=site.x,z=site.z,size=site.size,n=n,spacingM=1,sourceSpacingM=.25,
        hasClasses=False,heightBase=site.site["heightBase"],date=2022,
        lastFlight="2022-07-29",dateAccessed=manifest["dateAccessed"],
        observedFraction=1.,groundCoverage=1.,verticalOffsetM=offset,groundDatumCheckMAD=mad,
        nodata=NODATA,bareCells=n*n,groundSha256=digest(folder/"54.ground"),
        sha256=digest(folder/"54.f32"),
        epsg=25833,projectId=NUMBER,source=f"Kartverket · {PROJECT} · DOM/DTM 0.25 m",
        credit="© Kartverket, 2022. Cropped, reprojected and aggregated by OverCut.",
        license="CC BY 4.0",terms="https://creativecommons.org/licenses/by/4.0/",
        files=list(manifest["files"].values()),
        urls=[BASE.format("DOM"),BASE.format("DTM"),
              "https://www.kartverket.no/api-og-data/vilkar-for-bruk",
              "https://kartkatalog.geonorge.no/no/metadata/91bd03b1-54b5-4393-9fd0-3c927b4bb608"])
    (folder/"54.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(folder, "offset",offset,"MAD",mad,"coverage",report["observedFraction"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--acquire",action="store_true",help="retrieve public NDH tiles before processing")
    args = parser.parse_args()
    if args.acquire:
        acquire(ROOT / "raw")
    prepare()
