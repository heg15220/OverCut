"""SRS §7.2 RF-3D-03. Reproject Virtual Shizuoka LP into Fuji Speedway's window.

The imagery is a real 20 cm orthomosaic and the elevation a separate 50 cm
ground grid. The prefecture's 'Ground' LAS contains both terrain (class 2)
and above-ground returns. No projected image is used to invent geometry.
"""
import json
import sys
import zipfile

from shizuoka import CACHE, TERMS, CREDIT, plan
from lidar import ROOT, OUTPUT, NODATA, cv2, digest, laspy, np, Transformer, world
from terrain import sample, register
from elevations import labels, publish

DRAFT=ROOT/"atlas-ortho-draft"
SOURCE="Virtual Shizuoka 2019 LP – orthophotography 20 cm"
META=json.loads((ROOT/"atlas-ortho"/"38.json").read_bytes())
WEST,TOP=37600.,-68400.
WIDTH,HEIGHT=2400,2700


def inputs(kind):
    for entry in plan(kind):
        path=CACHE/entry["name"]
        if path.stat().st_size!=entry["size"]:
            raise ValueError(f"{path.name} size mismatch")
        entry["sha256"]=digest(path)
        yield entry,path


def orthophoto():
    # A two by two area filter at source resolution limits aliasing and RAM.
    # Neither the source TIFF nor the final RGB texture is colourised.
    mosaic=np.zeros((HEIGHT*5//2,WIDTH*5//2,3),np.uint8)
    tiles=[]
    for entry,path in inputs("Ortho"):
        with zipfile.ZipFile(path) as archive:
            image=next(k for k in archive.namelist() if k.endswith(".tif"))
            world_file=next(k for k in archive.namelist() if k.endswith(".tfw"))
            actual=list(map(float,archive.read(world_file).split()))
            expected=[.20,0.,0.,-.20,entry["left"]+.10,entry["top"]-.10]
            if not np.allclose(actual,expected,rtol=0,atol=.0001):
                raise ValueError(f"Rotated or unregistered ortho tile {path.name}")
            grid=cv2.imdecode(np.frombuffer(archive.read(image),np.uint8),cv2.IMREAD_COLOR)
            if grid.shape!=(1500,2000,3):
                raise ValueError(path.name)
        i,j=int((entry["left"]-WEST)*2.5),int((TOP-entry["top"])*2.5)
        mosaic[j:j+750,i:i+1000]=cv2.resize(grid,(1000,750),interpolation=cv2.INTER_AREA)
        tiles.append(entry)
    crs=Transformer.from_crs(3857,6676,always_xy=True,allow_ballpark=False)
    left,bottom,right,top=META["bbox"]
    n=4096
    out=np.empty((n,n,3),np.uint8)
    for start in range(0,n,128):
        gx,gy=np.meshgrid(left+(np.arange(n)+.5)*(right-left)/n,
                          top-(np.arange(start,start+128)+.5)*(top-bottom)/n)
        east,north=crs.transform(gx,gy)
        u=((east-WEST)*2.5-.5).astype("float32")
        v=((TOP-north)*2.5-.5).astype("float32")
        if min(u.min(),v.min())<1 or u.max()>=mosaic.shape[1]-2 or v.max()>=mosaic.shape[0]-2:
            raise ValueError("Insufficient orthophoto extent")
        out[start:start+128]=cv2.remap(mosaic,u,v,cv2.INTER_LINEAR)
    DRAFT.mkdir(exist_ok=True)
    file=DRAFT/"38.jpg"
    cv2.imwrite(str(file),out,[cv2.IMWRITE_JPEG_QUALITY,96])
    cv2.imwrite(str(DRAFT/"38.check.jpg"),cv2.resize(out,(500,500),interpolation=cv2.INTER_AREA))
    details={k:META[k] for k in ("id","x","z","size","bbox")}
    details.update(source=SOURCE,url=TERMS,width=n,tiles=tiles,sha256=digest(file),
                   opticalSpacingM=.2,flightYear=2019)
    (DRAFT/"38.json").write_text(json.dumps(details,ensure_ascii=False),encoding="utf-8")
    print("38 orthomosaic",len(tiles),"tiles",n,"px",flush=True)


def terrain():
    path=CACHE/"fuji-terrain.f32"
    info=CACHE/"fuji-terrain.json"
    if path.is_file() and info.is_file():
        record=json.loads(info.read_bytes())
        if digest(path)==record["sha256"]:
            return np.fromfile(path,"<f4").reshape((HEIGHT*2,WIDTH*2)),record["tiles"]
    output=np.full((HEIGHT*2,WIDTH*2),NODATA,np.float32)
    files=[]
    for entry,archive_path in inputs("Grid"):
        with zipfile.ZipFile(archive_path) as archive:
            name=next(k for k in archive.namelist() if k.endswith("_DEM.txt"))
            raw=np.loadtxt(archive.open(name),dtype=np.float64)
        if raw.ndim!=2 or raw.shape[1]!=3:
            raise ValueError(archive_path.name)
        east,north,height=raw.T
        c=(east-WEST)*2-.5
        r=(TOP-north)*2-.5
        ii,jj=np.rint(c).astype(np.int32),np.rint(r).astype(np.int32)
        if (np.max(abs(ii-c))>.01 or np.max(abs(jj-r))>.01 or
            min(ii.min(),jj.min())<0 or ii.max()>=WIDTH*2 or jj.max()>=HEIGHT*2):
            raise ValueError(f"Misregistered DTM {archive_path.name}")
        good=(height>250)&(height<1500)
        output[jj[good],ii[good]]=height[good]
        files.append(entry)
    if np.mean(output!=NODATA)<.95:
        raise ValueError("Unexpected gaps in Virtual Shizuoka terrain")
    output.astype("<f4",copy=False).tofile(path)
    info.write_text(json.dumps({"tiles":files,"sha256":digest(path)}),encoding="utf-8")
    print("38 ground",len(files),"tiles",flush=True)
    return output,files


def returns():
    ground,files=terrain()
    top=np.full(WIDTH*HEIGHT,NODATA,np.float32)
    support=np.zeros_like(top,dtype=np.uint8)
    tiles=[]
    for entry,archive_path in inputs("Ground"):
        with zipfile.ZipFile(archive_path) as archive:
            member=next(k for k in archive.namelist() if k.endswith(".las"))
            with archive.open(member) as stream, laspy.open(stream) as cloud:
                entry["pointCount"]=int(cloud.header.point_count)
                scale=cloud.header.scales
                offset=cloud.header.offsets
                for batch in cloud.chunk_iterator(600_000):
                    x=batch.X*scale[0]+offset[0]-WEST
                    y=TOP-(batch.Y*scale[1]+offset[1])
                    cls=np.asarray(batch.classification)
                    keep=((x>=0)&(x<WIDTH)&(y>=0)&(y<HEIGHT)&(cls!=7)&(cls!=18)&
                          (np.asarray(batch.withheld)==0))
                    x,y=x[keep],y[keep]
                    index=y.astype(np.int32)*WIDTH+x.astype(np.int32)
                    base=ground[(y*2).astype(np.int32),(x*2).astype(np.int32)]
                    delta=(batch.Z[keep]*scale[2]+offset[2]-base).astype(np.float32)
                    good=(base!=NODATA)&(delta>=-1.5)&(delta<140)
                    np.maximum.at(top,index[good],delta[good])
                    np.maximum.at(support,index[good],(cls[keep][good]==2).astype(np.uint8))
        tiles.append(entry)
        print(archive_path.name,entry["pointCount"],"points",flush=True)
    n=round(META["size"])
    x,z=META["x"],META["z"]
    gx,gy,error=world(38,x,z,n,Transformer.from_crs(4326,6676,always_xy=True,allow_ballpark=False))
    ground_out=sample(ground,WEST,TOP,.5,gx,gy)
    ix=(TOP-gy).astype(np.int32)*WIDTH+(gx-WEST).astype(np.int32)
    height=top[ix]
    bare=support[ix]>0
    height[(height!=NODATA)&((height<=.22)|(bare&(height<.5)))]=0
    # Reject unsupported sky returns. No extrapolation across voids.
    near=cv2.boxFilter((height>1.3).astype(np.uint8),-1,(5,5),normalize=False)
    height[(height>3)&(near<3)]=NODATA
    cls=labels(38,x,z,height)
    spec={"source":"Virtual Shizuoka 2019 LP – classified LAS and 0.50 m DEM",
          "epsg":6676,"credit":CREDIT,"license":"CC BY 4.0","url":TERMS,
          "terms":"https://creativecommons.org/licenses/by/4.0/",
          "pointCount":sum(r["pointCount"] for r in tiles),
          "tiles":[{"ground":a,"returns":b} for a,b in zip(files,tiles,strict=True)]}
    publish(38,spec,META,height,cls,error)
    published=json.loads((OUTPUT/"38.json").read_bytes())
    register(38,published,ground_out,files,error)


if __name__=="__main__":
    if "--terrain" in sys.argv:
        terrain()
    if "--ortho" in sys.argv:
        orthophoto()
    if "--cloud" in sys.argv:
        returns()
