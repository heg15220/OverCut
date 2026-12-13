"""SRS §7.2 RF-3D-03. Knockhill, Scottish Public Sector LiDAR Phase 5.

Register classified returns to the matching 50 cm DTM. These files provide
laser intensity but no RGB values. Report optical and laser resolutions
separately in the composite, exactly as with the Environment Agency data.
"""
import json

from lidar import ROOT, OUTPUT, NODATA, cv2, digest, laspy, np, world
from surveys import CACHE, DOCS
from elevations import georef, labels, publish
from terrain import sample, register
from defra import composite, coordinates, warp_to_site

CREDIT = ("Contains public sector information licensed under the Open Government Licence v3.0. "
          "Scottish Government, Scottish Public Sector LiDAR Phase 5, SP Energy Networks / "
          "Fugro 2020–2021. British National Grid transformation via OSTN15 © Ordnance Survey.")
SOURCE = "Scottish Government Phase 5 LiDAR intensity / ESA WorldCover Sentinel-2 2021"


def rasterize(files):
    cols,rows=3000,2000
    z=np.full(rows*cols,NODATA,np.float32)
    count=np.zeros(rows*cols,np.uint16)
    total=np.zeros(rows*cols,np.float32)
    support=np.zeros(rows*cols,np.uint8)
    for entry in files:
        path=CACHE/entry["name"]
        if path.suffix!=".laz":
            continue
        with laspy.open(path,laz_backend=laspy.LazBackend.Lazrs) as las:
            entry["pointCount"]=las.header.point_count
            for batch in las.chunk_iterator(600_000):
                col=np.floor(np.asarray(batch.x)-305000).astype(np.int32)
                row=rows-1-np.floor(np.asarray(batch.y)-693000).astype(np.int32)
                cls=np.asarray(batch.classification)
                valid=((col>=0)&(col<cols)&(row>=0)&(row<rows)&(cls!=7)&(cls!=18)&
                       (np.asarray(batch.withheld)==0))
                index=col+row*cols
                np.maximum.at(z,index[valid],np.asarray(batch.z)[valid].astype(np.float32))
                np.maximum.at(support,index[valid],(cls==2)[valid].astype(np.uint8))
                signal=valid&(batch.intensity>0)&(batch.return_number==batch.number_of_returns)
                np.add.at(total,index[signal],batch.intensity[signal])
                np.add.at(count,index[signal],1)
    return (z.reshape(rows,cols),support.reshape(rows,cols),
            (total/np.maximum(count,1)).reshape(rows,cols))


def build():
    site=45
    files=json.loads((DOCS/"scot45-inputs.json").read_bytes())
    for entry in files:
        path=CACHE/entry["name"]
        if path.stat().st_size!=entry["size"]:
            raise ValueError(f"Incomplete provider tile {entry['name']}")
        entry.update(sha256=digest(path),date="2020–2021")
    meta=json.loads((ROOT/"atlas-ortho"/"45.json").read_bytes())
    x,z,n=meta["x"],meta["z"],round(meta["size"])
    gx,gy,error=world(site,x,z,n)
    ground_file=next(e for e in files if e["name"].endswith(".tif"))
    path=CACHE/ground_file["name"]
    bounds,pitch,nodata=georef(path)
    if bounds!=(305000,690000,310000,695000) or pitch!=.5 or nodata!=NODATA:
        raise ValueError("Check British Grid registration")
    raw=cv2.imread(str(path),cv2.IMREAD_UNCHANGED)
    if raw is None or raw.dtype!=np.float32 or raw.shape!=(10000,10000):
        raise ValueError("Expected 0.5 m Scottish DTM")
    # Read only the six 1 km² LAS sheets needed over the course.
    ground=sample(raw[:4000,:6000],305000,695000,.5,gx,gy)
    del raw
    top,support,signal=rasterize(files)
    cols=np.floor(gx-305000).astype(np.int32)
    rows=1999-np.floor(gy-693000).astype(np.int32)
    top=top[rows,cols]
    valid=(top!=NODATA)&(ground!=NODATA)
    height=top-ground
    valid&=(height>-1.5)&(height<150)
    height[~valid]=NODATA
    height[valid&((height<=.22)|((height<.5)&(support[rows,cols]>0)))]=0
    cls=labels(site,x,z,height)
    info={"source":"Scottish Government – Scottish Public Sector LiDAR Phase 5 (2020–2021)",
          "epsg":27700,"credit":CREDIT,"license":"OGL v3.0",
          "terms":"https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
          "url":"https://remotesensingdata.gov.scot/",
          "pointCount":sum(r.get("pointCount",0) for r in files),
          "tiles":[{"ground" if f is ground_file else "returns":f} for f in files]}
    publish(site,info,meta,height,cls,error)
    published=json.loads((OUTPUT/"45.json").read_bytes())
    register(site,published,ground,[ground_file],error)

    def intensity(site,bbox,n):
        xx,yy=coordinates(bbox,n)
        values,weight=warp_to_site(signal,xx,yy,305000.5,694999.5)
        ok=weight>.2
        scaled=np.log1p(values[ok])
        lo,mid,hi=np.percentile(scaled,[15,50,85])
        values[ok]=np.clip((scaled-mid)/max(.15,(hi-lo)/2),-2.35,2.35)
        values[~ok]=0
        sources=[{"uri":r["url"],"year":"2020–2021","name":r["name"],"sha256":r["sha256"]}
                 for r in files if r is not ground_file]
        return values,ok.astype(np.float32),sources
    composite(site,SOURCE,intensity)


if __name__=="__main__":
    build()
