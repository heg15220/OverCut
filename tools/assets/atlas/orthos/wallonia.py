"""SRS §7.2 RF-3D-03. Read Spa's LiDAR strip window, without storing a province.

SPW publishes the point cloud as an enormous single ZIP. Its 0.50 m derived
surface and terrain models are each in their own provincial ZIP: a single
DEFLATE member containing little-endian LZW BigTIFF strips with no byte-range
support. Only the required strips are decoded, and only the site's bounding
box is persisted. Stop the transfer immediately after the final strip.
"""
import argparse
import json
import struct
import time
from urllib.request import Request, urlopen
import zlib

from lidar import ROOT, OUTPUT, NODATA, digest, cv2, np, Transformer, world
from surveys import CACHE, extent, source
from terrain import sample, register
from elevations import labels, publish

IDS = {"MNT":"a004e570-99d6-4fe5-b83d-49b774409278", "MNS":"5a4c28fe-d30c-493e-861e-a80ebc703b64"}
IDS["MNS2013"]="7d23d8ab-962a-493f-8771-2054e06ad36f"
BASE = "https://geoservices.wallonie.be/geotraitement/spwdatadownload/results/"
BLOCK = 1024 * 1024


def url(kind):
    if kind=="MNS2013":
        return BASE+IDS[kind]+"/RELIEF_WALLONIE_MNS_2013_2014_GEOTIFF_31370_PROV_LIEGE.zip"
    return BASE+IDS[kind]+f"/RELIEF_WALLONIE_{kind}_50CM_2021_2022_GEOTIFF_3812_PROV_LIEGE.zip"


def exact(input_stream, length):
    data=input_stream.read(length)
    if len(data)!=length:
        raise IOError(f"Expected {length} bytes, got {len(data)}")
    return data


def seek_image(stream,kind):
    """Walk local ZIP headers only. Never extract arbitrary member names."""
    used=0
    while used<16*BLOCK:
        header=exact(stream,30)
        sig,_,flags,method,_,_,_,size,_,n,m=struct.unpack("<I5H3I2H",header)
        if sig!=0x04034b50 or flags & 9:
            raise ValueError("Unsupported SPW ZIP layout")
        name=exact(stream,n).decode("utf-8")
        exact(stream,m)
        used+=30+n+m
        if name.endswith(".tif"):
            expected="_MNS_2013_2014" if kind=="MNS2013" else f"_{kind}_50CM_"
            if method!=8 or expected not in name:
                raise ValueError(f"Unexpected image {name}")
            return used
        if size>16*BLOCK:
            raise ValueError(f"Unexpected large member {name}")
        exact(stream,size)
        used+=size
    raise ValueError("SPW image not found")


def directory(data,legacy=False):
    if data[:8]!=b"II+\x00\x08\x00\x00\x00":
        raise ValueError("Not a little-endian BigTIFF")
    offset=struct.unpack_from("<Q",data,8)[0]
    # The 2013 file has a duplicate IFD after the final strip. The original
    # IFD at byte 16 contains the same complete contiguous strip tables.
    duplicate=offset if legacy else None
    if legacy:
        offset=16
    count=struct.unpack_from("<Q",data,offset)[0]
    if count>80:
        raise ValueError("Unexpected BigTIFF entry count")
    entries={}
    for i in range(count):
        tag,dtype,number,value=struct.unpack_from("<HHQQ",data,offset+8+20*i)
        entries[tag]=(dtype,number,value)
    for tag,expected in [(258,32),(259,5),(262,1),(274,1),(277,1),(317,1),(339,3)]:
        if entries[tag][2]!=expected:
            raise ValueError(f"Check SPW encoding tag {tag}")
    if struct.pack("<Q",entries[42113][2]).rstrip(b"\0")!=b"-9999":
        raise ValueError("Nodata marker changed")
    keys=dict((a,d) for a,b,c,d in struct.iter_unpack("<4H",data[
        entries[34735][2]+8:entries[34735][2]+2*entries[34735][1]]))
    if keys[1025]!=(1 if legacy else 2):
        raise ValueError("Unexpected SPW pixel registration")
    pitch=struct.unpack_from("<3d",data,entries[33550][2])
    if pitch[:2]!=((1.,1.) if legacy else (.5,.5)):
        raise ValueError("SPW pixel pitch changed")
    _,_,_,x,y,_=struct.unpack_from("<6d",data,entries[33922][2])
    cols,h=entries[256][2],entries[278][2]
    off,length=[np.frombuffer(data,"<u8",entries[tag][1],entries[tag][2])
                for tag in [273,279] if entries[tag][0]==16]
    if len(off)!=len(length) or np.any(off[:-1]+length[:-1]!=off[1:]):
        raise ValueError("Discontinuous BigTIFF strips")
    if legacy:
        if duplicate-int(off[-1]+length[-1]) not in (0,1):
            raise ValueError("Invalid 2013 strip table")
        return cols,h,x,y,off,length
    return cols,h,x-.25,y+.25,off,length


def decode_strip(data,cols,rows):
    """Delegate TIFF LZW to the native codec using a one-strip 32-bit IFD."""
    tags=[(256,4,cols),(257,4,rows),(258,3,32),(259,3,5),(262,3,1),
          (273,4,0),(277,3,1),(278,4,rows),(279,4,len(data)),(339,3,3)]
    payload=14+12*len(tags)
    tags[5]=(273,4,payload)
    header=(struct.pack("<2sHIH",b"II",42,8,len(tags))+
            b"".join(struct.pack("<HHII",t,d,1,v) for t,d,v in tags)+b"\0"*4)
    raster=cv2.imdecode(np.frombuffer(header+data,np.uint8),cv2.IMREAD_UNCHANGED)
    if raster is None or raster.shape!=(rows,cols) or raster.dtype!=np.float32:
        raise ValueError("Cannot decode provincial strip")
    return raster


def acquire(kind):
    legacy=kind=="MNS2013"
    epsg,mult=(31370,1) if legacy else (3812,2)
    bounds=extent(87,epsg)
    west,south,east,north=bounds
    rows,cols=mult*(north-south),mult*(east-west)
    path=CACHE/f"spa-87-{kind}.f32"
    info=path.with_suffix(".json")
    if info.exists() and path.is_file():
        record=json.loads(info.read_bytes())
        if record["sha256"]==digest(path) and record["bounds"]==list(bounds):
            return record
    request=Request(url(kind),headers={"User-Agent":"OverCut-geographic-catalogue/2.0"})
    started=time.monotonic()
    with urlopen(request,timeout=140) as stream:
        if stream.status!=200:
            raise IOError(f"SPW status {stream.status}")
        received=seek_image(stream,kind)
        decoder=zlib.decompressobj(-15)
        pending=b""
        while len(pending)<BLOCK:
            chunk=exact(stream,BLOCK)
            pending+=decoder.decompress(chunk)
            received+=len(chunk)
        width,h,l,t,offsets,lengths=directory(pending,legacy)
        u0,v0=round((west-l)*mult),round((t-north)*mult)
        begin,end=v0//h,(v0+rows-1)//h
        if begin<0 or end>=len(offsets) or u0<0 or u0+cols>width:
            raise ValueError(f"Requested crop outside provincial raster: {bounds}")
        # Test the decoder against a complete strip before reading any further.
        a,b=int(offsets[0]),int(lengths[0])
        decode_strip(pending[a:a+b],width,h)
        limit=int(offsets[end]+lengths[end])
        print(kind,"decoding local strips",begin,end,"of",len(offsets),
              "target",round(limit/1e9,2),"GB before ZIP compression",flush=True)
        index,position=begin,0
        values=np.full((rows,cols),NODATA,"<f4")
        buffer=bytearray()
        next_report=500_000_000
        while index<=end:
            stop=position+len(pending)
            if stop>int(offsets[begin]):
                buffer.extend(pending[max(0,int(offsets[begin])-position):])
            while index<=end and stop>=int(offsets[index]+lengths[index]):
                count=int(lengths[index])
                block=decode_strip(buffer[:count],width,h)
                del buffer[:count]
                start=index*h-v0
                lo,hi=max(start,0),min(rows,start+h)
                values[lo:hi]=block[lo-start:hi-start,u0:u0+cols]
                index+=1
            position=stop
            if position>=next_report:
                elapsed=time.monotonic()-started
                print(kind,round(position/limit*100,1),"%",round(received/1e9,2),
                      "GB transferred",round(received/elapsed/1e6,1),"MB/s",flush=True)
                next_report+=2_000_000_000
            if index>end:
                break
            ceiling=10_000_000_000 if legacy else 49_000_000_000
            if received>ceiling or time.monotonic()-started>21600:
                raise TimeoutError("Unexpected provincial archive size or throughput")
            chunk=exact(stream,BLOCK)
            received+=len(chunk)
            pending=decoder.decompress(chunk)
    good=(values!=NODATA)&np.isfinite(values)
    if good.mean()<.98 or np.any((values[good]<200)|(values[good]>800)):
        raise ValueError("Unexpected Spa elevations or poor coverage")
    part=path.with_suffix(".part")
    values.tofile(part)
    part.replace(path)
    record={"name":path.name,"url":url(kind),"sha256":digest(path),"bounds":bounds,
            "sourceSpacingM":1/mult,"date":"2013–2014" if legacy else "2021–2022",
            "epsg":epsg,"sensor":"SPW LiDAR",
            "bytesTransferred":received,"sourceStrips":[begin,end],"hashScope":"decoded crop"}
    info.write_text(json.dumps(record,ensure_ascii=False),encoding="utf-8")
    print(kind,"crop complete",received,"bytes transferred",path.stat().st_size,"stored",flush=True)
    return record


def build():
    meta=json.loads((ROOT/"atlas-ortho"/"87.json").read_bytes())
    gx,gy,error=world(87,meta["x"],meta["z"],round(meta["size"]),
                      Transformer.from_crs(4326,3812,always_xy=True,allow_ballpark=False))
    entries={}
    values={}
    for layer,kind in [("ground","MNT"),("surface","MNS")]:
        record=json.loads((CACHE/f"spa-87-{kind}.json").read_bytes())
        p=CACHE/record["name"]
        if record["sha256"]!=digest(p):
            raise ValueError(f"Changed crop: {p.name}")
        l,b,r,t=record["bounds"]
        values[layer]=np.fromfile(p,"<f4").reshape((t-b)*2,(r-l)*2)
        entries[layer]=record
    if entries["ground"]["bounds"]!=entries["surface"]["bounds"]:
        raise ValueError("Different SPW crop extents")
    raw=values["ground"]
    top=values["surface"]
    ground=sample(raw,l,t,.5,gx,gy)
    rel=np.where((raw!=NODATA)&(top!=NODATA),top-raw,NODATA).astype(np.float32)
    height=cv2.remap(rel,np.floor((gx-l)*2).astype("f4"),np.floor((t-gy)*2).astype("f4"),
                     cv2.INTER_NEAREST,borderMode=cv2.BORDER_CONSTANT,borderValue=NODATA)
    height[(height < -1.5)|(height>150)|~np.isfinite(height)]=NODATA
    height[(height!=NODATA)&(height<=.22)]=0
    spec=source(3812,"SPW Wallonie – LiDAR MNS / MNT 0.50 m",
                "Source : Service public de Wallonie (SPW) - Relief de la Wallonie - "
                "Modèles Numériques de Terrain (MNT) et de Surface (MNS) 2021–2022 "
                "(2024-01-23), données adaptées. "+
                " ".join("https://geodata.wallonie.be/id/"+IDS[k] for k in ("MNS","MNT")),
                "CC BY 4.0","https://geoportail.wallonie.be/lidar",
                "https://creativecommons.org/licenses/by/4.0/")
    spec.update(tiles=[entries],bounds=entries["ground"]["bounds"],sourceSpacingM=.5)
    publish(87,spec,meta,height,labels(87,meta["x"],meta["z"],height),error)
    register(87,json.loads((OUTPUT/"87.json").read_bytes()),ground,[entries["ground"]],error)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--acquire",choices=list(IDS),nargs="+")
    parser.add_argument("--build",action="store_true")
    args=parser.parse_args()
    for product in args.acquire or []:
        acquire(product)
    if args.build:
        build()
