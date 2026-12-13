"""SRS §7.2 RF-3D-03. Measure above-ground returns from England's National LIDAR Programme.

In the canonical East/South metre frame each position is a *pixel centre*.
Never use single-return intensity as height, or rasterise a road-level object
as a building without a footprint. The original sensor and derived classes
are different things; the latter also use VOM and building polygons.
"""
import hashlib
import io
import json
import math
from pathlib import Path
import re
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[2] / ".cache"
sys.path[:0] = [str(ROOT / "atlas-libs"), str(ROOT / "atlas-ortho-las-libs")]
import cv2
import laspy
import numpy as np
from pyproj import Transformer, datadir

SURVEYS = ROOT / "atlas-ortho-surveys"
OUTPUT = ROOT / "atlas-lidar"
OUTPUT.mkdir(exist_ok=True)
GRID = ROOT / "atlas-ortho-docs" / "uk_os_OSTN15_NTv2_OSGBtoETRS.tif"
if GRID.is_file():
    datadir.append_data_dir(str(GRID.parent))
BNG = Transformer.from_crs(4326, 27700, always_xy=True, allow_ballpark=False)
cv2.setNumThreads(2)
NODATA = -9999.
SITES = {r["id"]:r for r in json.loads((Path(__file__).resolve().parents[1] / "sites.json").read_bytes())}
SOURCE = "Environment Agency National LIDAR Programme (England)"
CREDIT = ("Contains public sector information licensed under the Open Government Licence v3.0. "
          "© Environment Agency copyright and/or database right. Contains OS data © Crown copyright "
          "and database right. Building mask from the atlas context, © OpenStreetMap contributors "
          "and Overture Maps Foundation and contributors (ODbL).")


def world(id, x, z, n, projector=BNG, *, pitch=1.):
    """Densify a grid of true projected pixel centres, retaining sub-decimetre precision."""
    lat, lon = SITES[id]["lat"], SITES[id]["lon"]
    rad, a, e2 = math.pi/180, 6378137., 0.00669437999014
    d = 1 - e2 * math.sin(lat*rad)**2
    east, north = a*rad*math.cos(lat*rad)/math.sqrt(d), a*rad*(1-e2)/d**1.5
    ticks = np.linspace(.5,n-.5,65)*pitch
    a, b = np.meshgrid(lon+(ticks+x)/east, lat-(ticks+z)/north)
    eastings, northings = projector.transform(a,b)
    if projector is BNG and "OSTN15" not in BNG.get_last_used_operation().definition:
        raise ValueError(f"Download https://cdn.proj.org/{GRID.name} first")
    pixels = (np.arange(n) + .5)*pitch

    def densify(g):
        rows = np.stack([np.interp(pixels, ticks, line) for line in g])
        return np.ascontiguousarray(np.stack([np.interp(pixels, ticks, line) for line in rows.T]).T)

    gx, gy = densify(eastings), densify(northings)
    ii = np.arange(3,n,37)
    jj = (ii*17)%n
    ex, ey = projector.transform(lon+((ii+.5)*pitch+x)/east,lat-((jj+.5)*pitch+z)/north)
    error = np.hypot(ex-gx[jj,ii],ey-gy[jj,ii]).max()
    if error > .02:
        raise ValueError(f"excessive datum interpolation residual {error}")
    return gx, gy, float(error)


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def surface(path, bounds):
    """Stream native classified returns; each metre keeps the highest non-noise return."""
    west, south, east, north = bounds
    cols, rows = east-west,north-south
    top = np.full(cols*rows, np.int32(-2147483648), np.int32)
    flags = np.zeros(cols*rows, np.uint8)
    kept = 0
    with zipfile.ZipFile(path) as archive:
        raw = io.BytesIO(archive.read(next(n for n in archive.namelist() if n.lower().endswith(".laz"))))
    with laspy.open(raw, laz_backend=laspy.LazBackend.Lazrs) as las:
        points = las.header.point_count
        scales, offsets = las.header.scales, las.header.offsets
        for batch in las.chunk_iterator(600_000):
            px, py = batch.X, batch.Y
            if (px.min()*scales[0]+offsets[0] >= east or px.max()*scales[0]+offsets[0] < west or
                py.min()*scales[1]+offsets[1] >= north or py.max()*scales[1]+offsets[1] < south):
                continue
            x = np.floor(px*scales[0]+offsets[0]-west).astype(np.int32)
            y = rows-1-np.floor(py*scales[1]+offsets[1]-south).astype(np.int32)
            cls = np.asarray(batch.classification)
            mask = ((x >= 0) & (x < cols) & (y >= 0) & (y < rows) &
                    (cls != 7) & (cls != 18) & (np.asarray(batch.withheld) == 0))
            index = y[mask]*cols + x[mask]
            kind = cls[mask]
            kept += len(index)
            np.maximum.at(top,index,batch.Z[mask])
            # Nonexclusive evidence, e.g. a canopy and ground below it.
            bits = ((kind==2).astype(np.uint8) | (((kind>=3)&(kind<=5)).astype(np.uint8) << 1)
                    | ((kind==6).astype(np.uint8) << 2))
            np.bitwise_or.at(flags,index,bits)
        valid = top != np.int32(-2147483648)
        height = np.where(valid,top*scales[2]+offsets[2],NODATA).astype(np.float32)
    return height.reshape(rows,cols),flags.reshape(rows,cols),int(points),int(kept)


def raster(path, kind, xx, yy, align=None):
    """Use world-file origin (centre) rather than assuming a fixed pixel registration."""
    with zipfile.ZipFile(path) as z:
        tif = next(n for n in z.namelist() if Path(n).name.startswith(kind+"_") and
                   "_HS_" not in n and n.lower().endswith(".tif"))
        world = tif[:-4] + ".tfw"
        sx, rot, skew, sy, x0, y0 = map(float,z.read(world).split())
        if (sx,rot,skew,sy) != (1,0,0,-1):
            raise ValueError(f"non-standard world file in {path.name}")
        raw = z.read(tif)
    # Rare source sheets are all zeros including the TIFF header.
    grid = cv2.imdecode(np.frombuffer(raw,np.uint8),cv2.IMREAD_UNCHANGED)
    if grid is None:
        if not any(raw):
            return None
        raise ValueError(f"bad {kind} raster {path.name}")
    if grid.ndim != 2 or grid.dtype != np.float32:
        raise ValueError(f"unexpected {kind} raster format {path.name}")
    dates = re.findall(r"20\d{6}", tif)
    if align is not None:
        # Some official VOM sheets have a fractional world-file shift.
        # Sample their actual grid at the DTM centres; no shared-origin guess.
        l,b,r,t = align
        mx, my = np.meshgrid(np.arange(l,r)+.5-x0, y0-(np.arange(t,b,-1)-.5))
        clipped = cv2.remap(grid,mx.astype(np.float32),my.astype(np.float32),cv2.INTER_NEAREST,
                            borderMode=cv2.BORDER_CONSTANT,borderValue=NODATA)
        return clipped, align, dates
    if max(abs(x0-.5-round(x0-.5)),abs(y0+.5-round(y0+.5)))>.02:
        raise ValueError(f"unregistered DTM sheet {path.name}")
    x0 = int(round(x0-.5))
    y0 = int(round(y0+.5))
    x1, y1 = x0+grid.shape[1], y0-grid.shape[0]
    l = max(int(np.floor(xx.min()))-2,x0)
    r = min(int(np.ceil(xx.max()))+2,x1)
    b = max(int(np.floor(yy.min()))-2,y1)
    t = min(int(np.ceil(yy.max()))+2,y0)
    if r<=l or t<=b:
        return None
    clipped = grid[y0-t:y0-b,l-x0:r-x0].copy()
    clipped[(clipped < -500) | (clipped > 1000) | ~np.isfinite(clipped)] = NODATA
    return clipped,(l,b,r,t),dates


def footprint(id, x, z, n, kinds=("building","grandstand","canopy")):
    """Only mark positive-height roofs. The polygon alone never adds elevation."""
    data = json.loads((ROOT / "atlas-context" / f"{id}.json").read_bytes())
    if not np.allclose(data["origin"],[SITES[id]["lon"],SITES[id]["lat"]],atol=1e-8,rtol=0):
        raise ValueError("context origin mismatch")
    buildings = np.zeros((n,n),np.uint8)
    for feature in data["features"]:
        if feature["kind"] not in kinds or len(feature["points"])<3:
            continue
        paths = []
        for ring in [feature["points"],*(feature.get("holes") or [])]:
            if len(ring) < 3:
                continue
            pts = np.rint((np.asarray(ring)[:,:2]-[x+.5,z+.5])*32).astype(np.int32)
            paths.append(pts.reshape(-1,1,2))
        if paths:
            cv2.fillPoly(buildings,paths,1,shift=5)
    return buildings.astype(bool)


def build(id):
    meta = json.loads((ROOT / "atlas-ortho" / f"{id}.json").read_bytes())
    x,z,size = meta["x"],meta["z"],meta["size"]
    n = round(size)
    if abs(size-n)>.001:
        raise ValueError("cannot represent this extent at one metre")
    if id == 100 and (OUTPUT / "66.json").is_file():
        other = json.loads((OUTPUT / "66.json").read_bytes())
        if [other[k] for k in ("x","z","size")]==[x,z,size] and all(SITES[100][k]==SITES[66][k] for k in ("lat","lon")):
            for ext in ("f32","u8"):
                (OUTPUT/f"{id}.{ext}").write_bytes((OUTPUT/f"66.{ext}").read_bytes())
            other.update(id=id, sharedSurvey=66, eraMismatch=True)
            (OUTPUT/f"{id}.json").write_text(json.dumps(other,ensure_ascii=False),encoding="utf-8")
            print(id,"same geographic window as 66, contemporary survey",flush=True)
            return
    gx, gy, interpolation = world(id,x,z,n)
    hood = footprint(id,x,z,n)
    rows = json.loads((SURVEYS / f"{id}.json").read_bytes())["results"]
    groups = {}
    for item in rows:
        kind = item["product"]["id"].removeprefix("national_lidar_programme_")
        if kind in {"dtm","point_cloud","vom"}:
            groups.setdefault((item["year"]["id"],item["tile"]["id"]),{})[kind]=item
    out = np.full((n,n),NODATA,np.float32)
    classes = np.zeros((n,n),np.uint8)
    evidence = []
    for (year,tile),group in sorted(groups.items()):
        paths = {k:SURVEYS/(r["label"]+".zip") for k,r in group.items()}
        for p in paths.values():
            if not p.exists():
                if any(next_tile==tile and next_year>year for next_year,next_tile in groups):
                    print(id,tile,year,"unavailable, checking later coverage",flush=True)
                    break
                raise FileNotFoundError(p)
        if not all(p.exists() for p in paths.values()):
            continue
        base = raster(paths["dtm"],"DTM",gx,gy)
        if base is None:
            continue
        dtm,bounds,dates=base
        vom = raster(paths["vom"],"VOM",gx,gy,align=bounds) if "vom" in paths else None
        if vom and vom[1]!=bounds:
            raise ValueError("misregistered VOM grid")
        canopy = vom[0] if vom else np.zeros_like(dtm)
        top,flags,points,inside = surface(paths["point_cloud"],bounds)
        l,b,r,t = bounds
        rel = top-dtm
        valid = (dtm != NODATA) & (top != NODATA) & (rel > -1.5) & (rel < 150)
        on_ground = valid & ((rel <= .22) | (((flags&1)>0) & (rel < .5)))
        trees = (canopy >= 2.5) & (canopy < 80) & (dtm != NODATA)
        # VOM is a published terrain-normalised canopy model from the same
        # campaign. It also provides support between individual point returns.
        valid |= trees
        rel = np.where(trees,canopy,np.where(on_ground,0,np.maximum(rel,0)))
        kind = np.zeros_like(flags)
        kind[on_ground]=1
        kind[trees]=2
        kind[valid & (rel >= 1.8) & ((flags&4)>0) & ~trees]=3
        if not vom:
            kind[valid & (rel >= 2.5) & ((flags&2)>0) & ((flags&4)==0)]=2
        rel[~valid]=NODATA
        mapx,mapy=(gx-l-.5).astype("float32"),(t-.5-gy).astype("float32")
        measured=cv2.remap(rel,mapx,mapy,cv2.INTER_NEAREST,borderMode=cv2.BORDER_CONSTANT,borderValue=NODATA)
        labels=cv2.remap(kind,mapx,mapy,cv2.INTER_NEAREST,borderMode=cv2.BORDER_CONSTANT)
        keep=measured!=NODATA
        labels[keep & hood & (measured>=1.8) & (labels==0)]=3
        out[keep]=measured[keep]
        classes[keep]=labels[keep]
        evidence.append({"year":int(year),"sheet":tile,"flightDates":dates,"totalCloudPoints":points,
                         "pointsInWindow":inside,"cells":int(keep.sum()),
                         "sources":[{"file":p.name,"uri":group[k]["uri"],"sha256":digest(p)} for k,p in paths.items()]})
        print(id,tile,year,inside,"points",int(keep.sum()),"cells",flush=True)
    observed=out!=NODATA
    if not observed.any() or not np.isfinite(out).all():
        raise ValueError(f"missing heights in {id}")
    layer=OUTPUT/f"{id}.f32"
    labels=OUTPUT/f"{id}.u8"
    out.astype("<f4",copy=False).tofile(layer)
    classes.tofile(labels)
    info={"id":id,"x":x,"z":z,"size":size,"n":n,"spacingM":1,"nodata":NODATA,"source":SOURCE,
          "credit":CREDIT,"license":"OGL v3.0 (laser data), ODbL 1.0 (mapped building mask)",
          "date":sorted({date for r in evidence for date in r["flightDates"]}),
          "urls":[f["uri"] for r in evidence for f in r["sources"]],
          "hasClasses":True,"observedFraction":round(float(observed.mean()),6),
          "heightReference":"above terrain at cell centre, m",
          "classCounts":np.bincount(classes.ravel(),minlength=4).tolist(),
          "classNames":["unknown","ground","vegetation over 2.5 m","building"],
          "interpolationCheckM":round(interpolation,5),"tiles":evidence,
          "sha256":digest(layer),"classSha256":digest(labels)}
    (OUTPUT/f"{id}.json").write_text(json.dumps(info,ensure_ascii=False),encoding="utf-8")
    print(id,"complete",info["observedFraction"],info["classCounts"],flush=True)


if __name__=="__main__":
    for number in map(int,sys.argv[1:] or [16,17,66,100,78,99,118,122]):
        build(number)
