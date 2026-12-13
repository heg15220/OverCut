"""SRS §7.2 RF-3D-02/03. Export bare-earth measurements to the shared datum.

The raster remains empty at gaps, even under forests or bridges. A single
vertical translation registers the data without changing native slopes.
"""
import json
import math
import sys

from lidar import (ROOT, OUTPUT, SURVEYS, NODATA, cv2, digest, np, raster,
                   Transformer, world)
from elevations import georef, read_tif
from surveys import CACHE, FRENCH, IDS

ENGLAND = (16,17,66,78,99,100,118,122)
STAGE = ROOT / "atlas-stage"


def sample(data, left, top, pitch, gx, gy):
    """Use continuous ground only where all four interpolation neighbours exist."""
    c=((gx-left)/pitch).astype("float32")
    r=((top-gy)/pitch).astype("float32")
    nearest=cv2.remap(data,np.floor(c),np.floor(r),cv2.INTER_NEAREST,
                      borderMode=cv2.BORDER_CONSTANT,borderValue=NODATA)
    c-=.5
    r-=.5
    smooth=cv2.remap(data,c,r,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    support=cv2.remap((data!=NODATA).astype(np.float32),c,r,cv2.INTER_LINEAR,
                      borderMode=cv2.BORDER_REPLICATE)
    return np.where((support>.999)&(nearest!=NODATA),smooth,nearest)


def england(site,x,z,n):
    gx,gy,interpolation=world(site,x,z,n)
    rows=json.loads((SURVEYS/f"{site}.json").read_bytes())["results"]
    ground=np.full((n,n),NODATA,np.float32)
    files=[]
    for row in sorted(rows,key=lambda row:row["year"]["id"]):
        if row["product"]["id"]!="national_lidar_programme_dtm":
            continue
        path=SURVEYS/(row["label"]+".zip")
        if not path.is_file():
            continue
        result=raster(path,"DTM",gx,gy)
        if result is None:
            continue
        grid,(l,_,_,t),dates=result
        values=sample(grid,l,t,1,gx,gy)
        np.copyto(ground,values,where=values!=NODATA)
        files.append({"file":path.name,"url":row["uri"],"sha256":digest(path),"dates":dates})
    return ground,files,interpolation


def local_ground(entries,gx,gy):
    west,south,east,north=gx.min(),gy.min(),gx.max(),gy.max()
    ground=np.full(gx.shape,NODATA,np.float32)
    for entry in entries:
        path=CACHE / entry["name"]
        (l,b,r,t),pitch,_=georef(path)
        if r<west or t<south or l>east or b>north:
            continue
        data=read_tif(path)
        # RER WCS marks the remaining partial blocks of each flight as 0.
        # Neither Misano nor Imola has sea-level ground in these bounds.
        if entry["url"].startswith("https://servizigis.regione.emilia-romagna.it/wcs/"):
            data=np.where(data==0,NODATA,data).astype(np.float32,copy=False)
        values=sample(data,l,t,pitch,gx,gy)
        np.copyto(ground,values,where=values!=NODATA)
    return ground


def regional(site,x,z,n):
    spec=json.loads((CACHE/(("ground" if site in FRENCH else "plan")+f"-{site}.json")).read_bytes())
    entries=[row["ground"] for row in spec["tiles"]]
    trans=Transformer.from_crs(4326,spec["epsg"],always_xy=True,allow_ballpark=False)
    for entry in entries:
        path=CACHE/entry["name"]
        checksum=digest(path)
        if entry.get("sha256",checksum)!=checksum:
            raise ValueError(f"Checksum mismatch: {path.name}")
        entry.update(sha256=checksum,sourceSpacingM=georef(path)[1])
    blocks=math.ceil(n/2048)
    while n%blocks:
        blocks+=1
    step=n//blocks
    ground=np.full((n,n),NODATA,np.float32)
    error=0.
    for j in range(0,n,step):
        for i in range(0,n,step):
            gx,gy,err=world(site,x+i,z+j,step,trans)
            error=max(error,err)
            ground[j:j+step,i:i+step]=local_ground(entries,gx,gy)
            del gx,gy
    read_tif.cache_clear()
    return ground,entries,error


def register(site,info,ground,files,error):
    """Compare native cell centres to the existing atlas grid, whose vertices
    lie on the boundaries. Do not mix the surface raster into the datum fit.
    """
    scene=STAGE/"scene"/str(site)
    grid=json.loads((scene/"frames.json").read_bytes())["grid"]
    layout=json.loads((STAGE/"data"/"atlas"/f"{site}.json").read_bytes())
    x,z,n=info["x"],info["z"],info["n"]
    # The route may have been refined since the imagery window was fixed.
    # Respect separate NW origins as does pointheight.Returns.grid().
    if not math.isclose(info["size"],n,abs_tol=.001) or ground.shape!=(n,n):
        raise ValueError(f"Misaligned reference grid {site}")
    ref=np.fromfile(scene/"grid.bin","<f4").reshape((grid["n"],grid["n"]))
    height_base=layout["heightBase"]
    axis=np.zeros((n,n),np.uint8)
    trace=np.asarray(layout["points"])[:,[0,2]]-[x+.5,z+.5]
    cv2.polylines(axis,[np.rint(trace).astype(np.int32)],layout["closed"],1,11)
    # Fit a robust vertical translation around the racing surface. Decimate
    # only for this check, keeping every measured elevation for export.
    stride=max(1,math.ceil(n/1800))
    ticks=np.arange(0,n,stride,dtype=np.float32)+.5
    c,r=np.meshgrid((ticks+x-grid["x"])/grid["step"],(ticks+z-grid["z"])/grid["step"])
    reference=cv2.remap(ref,c,r,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)+height_base
    sample_ground=ground[::stride,::stride]
    available=((sample_ground!=NODATA)&np.isfinite(sample_ground)&
               (c>=0)&(r>=0)&(c<=grid["n"]-1)&(r<=grid["n"]-1))
    area=cv2.dilate(axis[::stride,::stride],np.ones((max(3,201//stride),)*2,np.uint8))
    corridor=available&(area>0)
    if corridor.sum()<500:
        raise ValueError(f"No usable DTM over {site}")
    residual=(sample_ground-reference)[corridor]
    offset=float(np.median(residual))
    if abs(offset)>12:
        raise ValueError(f"Review vertical datum for {site}: mismatch {offset:.3f} m")
    valid=(ground!=NODATA)&np.isfinite(ground)
    if np.any(~valid & (ground!=NODATA)):
        raise ValueError("Non-finite DTM elevations")
    coverage=np.count_nonzero(valid & (axis>0))/np.count_nonzero(axis)
    temp=OUTPUT/f"{site}.ground.part"
    with temp.open("wb") as stream:
        for i in range(0,n,512):
            rows=slice(i,i+512)
            np.where(valid[rows],ground[rows]-height_base-offset,NODATA).astype("<f4").tofile(stream)
    info.update(heightBase=height_base,bareCells=int(valid.sum()),groundTiles=files,
                verticalOffsetM=round(offset,5),groundSha256=digest(temp),
                groundCoverage=round(coverage,6),groundInterpolationCheckM=round(error,5),
                groundDatumCheckMAD=round(float(np.median(np.abs(residual-offset))),4))
    if site in FRENCH:
        info["source"]="IGN France – LiDAR HD MNH / MNT 0.50 m"
        info["credit"]=info["credit"].replace("LiDAR HD (MNH)","LiDAR HD (MNH / MNT)")
    info["urls"]=list(dict.fromkeys([*info["urls"],*(r["url"] for r in files)]))
    metadata=OUTPUT/f"{site}.json.part"
    metadata.write_text(json.dumps(info,ensure_ascii=False),encoding="utf-8")
    temp.replace(OUTPUT/f"{site}.ground")
    metadata.replace(OUTPUT/f"{site}.json")
    print(site,"ground",info["bareCells"],"coverage",info["groundCoverage"],
          "datum",info["verticalOffsetM"],"MAD",info["groundDatumCheckMAD"],flush=True)


def build(site):
    info=json.loads((OUTPUT/f"{site}.json").read_bytes())
    method=england if site in ENGLAND else regional
    values,files,error=method(site,info["x"],info["z"],info["n"])
    register(site,info,values,files,error)


if __name__=="__main__":
    for number in map(int,sys.argv[1:] or [*ENGLAND,*IDS]):
        build(number)
