"""SRS §7.2 RF-3D-03. Reproject north-up height products to the atlas metre grid.

No guessed heights, no filled data gaps. Digital surface and terrain models
are resampled independently because some providers use different grid origins.
The class layer is *derived*, distinct from a point classification by the agency.
"""
from functools import lru_cache
import io
import json
import math
from pathlib import Path
import sys
import zipfile

from lidar import ROOT, OUTPUT, NODATA, cv2, digest, footprint, np, Transformer, world
from surveys import CACHE, IDS, product
from PIL import Image

MASK_CREDIT = ("Vegetation and roof masks from the atlas context, © OpenStreetMap contributors "
               "and Overture Maps Foundation and contributors (ODbL).")
MASK_METHOD = ("Derived from height above ground, cartographic footprints and canopy texture. "
               "Not the surveyor's point classes. Class 0 marks ambiguous or unsupported cells.")


def bytes_of(path):
    if path.suffix==".zip":
        with zipfile.ZipFile(path) as archive:
            cands = [s for s in archive.namelist() if s.lower().endswith((".tif",".tiff"))]
            if len(cands)!=1:
                raise ValueError(f"Expected a single GeoTIFF in {path.name}")
            return archive.read(cands[0])
    return path.read_bytes()


@lru_cache(maxsize=256)
def georef(path):
    file = io.BytesIO(bytes_of(path)) if path.suffix==".zip" else path
    with Image.open(file) as im:
        t = im.tag_v2
        nodata = float(t[42113]) if 42113 in t else None
        px,py,_ = t[33550]
        i,j,_,left,top,_ = t[33922]
        w,h = im.size
        left, top = left-i*px, top+j*py
        if not (0 < px <= 5 and abs(px-py)<1e-8) or 34264 in t:
            raise ValueError(f"Unexpected GeoTIFF orientation or resolution {path.name}")
        keys = t.get(34735,())
        for offset in range(4,len(keys),4):
            key,loc,count,value = keys[offset:offset+4]
            # GeoTIFF RasterPixelIsPoint gives the position of the centre.
            if (key,loc,count,value)==(1025,0,1,2):
                left,top = left-px*.5,top+py*.5
    return (left,top-h*py,left+w*px,top),px,nodata


def sparse_float32(raw):
    """ArcGIS WCS can omit complete 128 px blocks at campaign boundaries.

    A zero tile pointer is an empty block, not a row of sea-level terrain.
    Validate the sample type and byte counts before using uncompressed data.
    """
    with Image.open(io.BytesIO(raw)) as im:
        tags=im.tag_v2
        if not (im.mode=="F" and tags.get(259)==1 and 324 in tags and 0 in tags[324]):
            return None
        width,height=im.size
        tw,th=tags[322],tags[323]
        cols,rows=math.ceil(width/tw),math.ceil(height/th)
        if len(tags[324])!=cols*rows or len(tags[325])!=cols*rows:
            raise ValueError("Malformed TIFF block index")
        output=np.full((rows*th,cols*tw),NODATA,np.float32)
        dtype="<f4" if raw[:2]==b"II" else ">f4"
        for k,(offset,size) in enumerate(zip(tags[324],tags[325])):
            if not offset and not size:
                continue
            if size!=tw*th*4 or not offset or offset+size>len(raw):
                raise ValueError("Corrupt uncompressed elevation block")
            j,i=divmod(k,cols)
            block=np.frombuffer(raw,dtype,tw*th,offset).reshape(th,tw)
            output[j*th:(j+1)*th,i*tw:(i+1)*tw]=block
        return output[:height,:width]


@lru_cache(maxsize=4)
def read_tif(path):
    bounds,pitch,nodata = georef(path)
    raw=bytes_of(path)
    grid=sparse_float32(raw)
    if grid is None:
        grid=cv2.imdecode(np.frombuffer(raw,np.uint8),cv2.IMREAD_UNCHANGED)
    if grid is None or grid.ndim!=2 or grid.dtype not in (np.float32,np.float64,np.int16,np.int32):
        raise ValueError(f"Not a single-band elevation raster {path.name}")
    grid=grid.astype(np.float32,copy=False)
    valid = np.isfinite(grid) & (grid>-500) & (grid<4000)
    if nodata is not None:
        valid &= grid!=nodata
    grid[~valid]=NODATA
    return grid


def sample(path,gx,gy):
    """Sample the pixel that actually contains the target centre.

    A nearest value retains the measured edge of a roof. Bilinear blending
    between a roof and the street would produce a fictitious vertical ramp.
    """
    (left,_,_,top),pitch,_=georef(path)
    c=np.floor((gx-left)/pitch).astype("float32")
    r=np.floor((top-gy)/pitch).astype("float32")
    return cv2.remap(read_tif(path),c,r,cv2.INTER_NEAREST,
                     borderMode=cv2.BORDER_CONSTANT,borderValue=NODATA)


def elevation(sheets, gx, gy):
    """Project only the relevant sheets; preserve gaps and unusable returns."""
    west,south,east,north=gx.min(),gy.min(),gx.max(),gy.max()
    layers={}
    for sheet in sheets:
        for kind,entry in sheet.items():
            path=CACHE / entry["name"]
            (l,b,r,t),_,_=georef(path)
            if r<west or t<south or l>east or b>north:
                continue
            if kind not in layers:
                layers[kind]=np.full(gx.shape,NODATA,np.float32)
            data=sample(path,gx,gy)
            np.copyto(layers[kind],data,where=data!=NODATA)
    if "height" in layers:
        rel=layers["height"]
    elif "surface" in layers and "ground" in layers:
        top,ground=layers["surface"],layers["ground"]
        rel=np.where((top!=NODATA)&(ground!=NODATA),top-ground,NODATA)
    else:
        return np.full(gx.shape,NODATA,np.float32)
    rel[(rel < -1.5) | (rel>150) | ~np.isfinite(rel)]=NODATA
    rel[(rel!=NODATA)&(rel<=.22)]=0
    return rel


def labels(site,x,z,h):
    n=h.shape[0]
    known_roof=footprint(site,x,z,n)
    known_wood=footprint(site,x,z,n,("wood",))
    result=np.zeros((n,n),np.uint8)
    result[h==0]=1
    result[(h>=1.8)&known_roof]=3
    # Treetops have local relief, even away from a forest's outer boundary.
    # Avoid interpreting roof edges or a hill as crowns. Kernels exclude the
    # nodata sentinel, and a classification never changes a measured height.
    kernel=np.ones((5,5),np.uint8)
    for start in range(0,n,512):
        end=min(start+512,n)
        a,b=max(0,start-8),min(end+8,n)
        chunk=h[a:b]
        canopy=(chunk>=2.5)&(chunk<70)
        near_roof=cv2.dilate(known_roof[a:b].astype(np.uint8),kernel)>0
        low=cv2.erode(np.where(canopy,chunk,np.float32(100)),kernel)
        high=cv2.dilate(np.where(canopy,chunk,np.float32(0)),kernel)
        crowns=(cv2.boxFilter(canopy.astype(np.float32),-1,(7,7))>.4)&((high-low)>2.0)
        tree=canopy & ~known_roof[a:b] & (known_wood[a:b] | (~near_roof & crowns))
        result[start:end][tree[start-a:end-a]]=2
    return result


def publish(site, spec, meta, out, classes, interpolation, *, method=MASK_METHOD):
    n=out.shape[0]
    observed=out!=NODATA
    if not observed.any() or not np.isfinite(out).all() or out.shape!=(n,n) or classes.shape!=out.shape:
        raise ValueError(f"Missing height data for {site}")
    if np.any((classes>3) | ((classes>0)&~observed) | ((classes==1)&(out!=0))):
        raise ValueError(f"Invalid height labels for {site}")
    paths=[OUTPUT/f"{site}.{end}" for end in ("f32","u8","json")]
    layer,mask,metadata=[p.with_suffix(p.suffix+".part") for p in paths]
    out.astype("<f4",copy=False).tofile(layer)
    classes.astype("u1",copy=False).tofile(mask)
    entries=[entry for row in spec["tiles"] for entry in row.values()]
    details={k:meta[k] for k in ("x","z","size")}
    details.update(spec)
    details.update({"id":site,"n":n,"spacingM":1,"nodata":NODATA,
                    "credit":spec["credit"]+". "+MASK_CREDIT,
                    "license":spec["license"]+" (heights), ODbL 1.0 (mapped masks)",
                    "date":sorted({e["date"] for e in entries if e.get("date")}),
                    "urls":[entry["url"] for entry in entries],
                    "hasClasses":True,"observedFraction":round(float(observed.mean()),6),
                    "heightReference":"above terrain at cell centre, m",
                    "classMethod":method,"classCounts":np.bincount(classes.ravel(),minlength=4).tolist(),
                    "classNames":["unknown","ground","vegetation over 2.5 m","building"],
                    "interpolationCheckM":round(interpolation,5),
                    "sha256":digest(layer),"classSha256":digest(mask)})
    metadata.write_text(json.dumps(details,ensure_ascii=False),encoding="utf-8")
    for path in paths:
        path.with_suffix(path.suffix+".part").replace(path)
    print(site,"complete",details["observedFraction"],details["classCounts"],flush=True)


def build(site):
    spec=json.loads((CACHE/f"plan-{site}.json").read_bytes())
    spec.update(product(site))
    for tile in spec["tiles"]:
        for entry in tile.values():
            path=CACHE/entry["name"]
            checksum=digest(path)
            if entry.get("sha256",checksum)!=checksum:
                raise ValueError(f"Checksum mismatch: {path.name}")
            entry.update(sha256=checksum,sourceSpacingM=georef(path)[1])
    meta=json.loads((ROOT/"atlas-ortho"/f"{site}.json").read_bytes())
    x,z,size=meta["x"],meta["z"],meta["size"]
    n=round(size)
    if abs(size-n)>.001:
        raise ValueError("Non-integral metre extent")
    trans=Transformer.from_crs(4326,spec["epsg"],always_xy=True,allow_ballpark=False)
    # Keep memory bounded also for the 49.6 million cells on the Nordschleife.
    blocks=math.ceil(n/2048)
    while n%blocks:
        blocks+=1
    step=n//blocks
    out=np.full((n,n),NODATA,np.float32)
    error=0.
    for j in range(0,n,step):
        for i in range(0,n,step):
            gx,gy,interpolation=world(site,x+i,z+j,step,trans)
            error=max(error,interpolation)
            out[j:j+step,i:i+step]=elevation(spec["tiles"],gx,gy)
            del gx,gy
    read_tif.cache_clear()
    classes=labels(site,x,z,out)
    publish(site,spec,meta,out,classes,error)


if __name__=="__main__":
    for number in map(int,sys.argv[1:] or IDS):
        build(number)
