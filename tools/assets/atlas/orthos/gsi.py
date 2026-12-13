"""SRS §7.2 RF-3D-03. Ground model from GSI Japan's public elevation PNGs.

The delivered geometry uses the 1 m atlas grid. Source resolution follows the
survey (DEM1A or DEM5A), never the resampling grid or the 1 cm PNG encoding.
See https://maps.gsi.go.jp/development/demtile.html for pixel conventions.
"""
import argparse
import json
import math

from bare import publish_ground
from lidar import ROOT, OUTPUT, NODATA, cv2, digest, np, Transformer, world
from surveys import CACHE, download, extent, source
from terrain import sample

SITES = (73,106,110,124)
RADIUS = 6378137.*math.pi
PRODUCTS = {"dem1a":(17,1), "dem5a":(15,5)}


def decode(bgr):
    if bgr is None or bgr.dtype!=np.uint8 or bgr.shape!=(256,256,3):
        raise ValueError("Expected 256×256 RGB elevation PNG")
    values=(bgr[:,:,2].astype(np.int32)<<16)+(bgr[:,:,1].astype(np.int32)<<8)+bgr[:,:,0]
    missing=values==0x800000
    values[values>0x800000]-=0x1000000
    data=values.astype(np.float32)/100
    data[missing]=NODATA
    return data


def tiles(site,product):
    zoom,spacing=PRODUCTS[product]
    dx=2*RADIUS/2**zoom
    l,b,r,t=extent(site,3857)
    for j in range(math.floor((RADIUS-t)/dx),math.floor((RADIUS-b)/dx)+1):
        for i in range(math.floor((l+RADIUS)/dx),math.floor((r+RADIUS)/dx)+1):
            yield {"name":f"gsi-{product}-{zoom}-{i}-{j}.png",
                   "url":f"https://cyberjapandata.gsi.go.jp/xyz/{product}_png/{zoom}/{i}/{j}.png",
                   "i":i, "j":j, "zoom":zoom, "product":product.upper(),
                   "sourceSpacingM":spacing, "allowEmpty":True}


def mosaic(entries,gx,gy):
    z=entries[0]["zoom"]
    dx=2*RADIUS/2**z
    i0,j0=min(e["i"] for e in entries),min(e["j"] for e in entries)
    n,m=max(e["i"] for e in entries)-i0+1,max(e["j"] for e in entries)-j0+1
    model=np.full((m*256,n*256),NODATA,np.float32)
    used=[]
    for e in entries:
        path=CACHE/e["name"]
        if not path.is_file():
            continue
        data=decode(cv2.imdecode(np.frombuffer(path.read_bytes(),np.uint8),cv2.IMREAD_UNCHANGED))
        if not (data!=NODATA).any():
            continue
        x,y=(e["i"]-i0)*256,(e["j"]-j0)*256
        model[y:y+256,x:x+256]=data
        used.append({**e,"sha256":digest(path)})
    return sample(model,i0*dx-RADIUS,RADIUS-j0*dx,dx/256,gx,gy),used


def build(site,acquire=False):
    base=json.loads((ROOT/"atlas-ortho"/f"{site}.json").read_bytes())
    gx,gy,error=world(site,base["x"],base["z"],round(base["size"]),
                      Transformer.from_crs(4326,3857,always_xy=True))
    ground=np.full(gx.shape,NODATA,np.float32)
    fine=np.zeros(gx.shape,np.uint8)
    files=[]
    coverage={}
    for product in PRODUCTS:
        entries=list(tiles(site,product))
        if acquire:
            if product=="dem1a":
                # Some prefectures have no 1 m coverage. Avoid requesting a
                # complete set of missing files when all probes return 404.
                cols=len({r["i"] for r in entries})
                probes=[entries[k] for k in sorted({0,cols-1,len(entries)//2,
                                                    len(entries)-cols,len(entries)-1})]
                download(probes)
                if not any((CACHE/e["name"]).is_file() for e in probes):
                    continue
            download(entries)
        heights,used=mosaic(entries,gx,gy)
        fill=(ground==NODATA)&(heights!=NODATA)
        if not fill.any():
            continue
        np.copyto(ground,heights,where=fill)
        if product=="dem1a":
            fine[fill]=1
        coverage[product.upper()]=round(float(fill.mean()),6)
        files.extend(used)
        if np.all(ground!=NODATA):
            break
    if np.mean(ground!=NODATA)<.95 or np.any((ground!=NODATA)&((ground<-5)|(ground>900))):
        raise ValueError(f"Incomplete GSI elevation model {site}: {coverage}")
    label=" / ".join(coverage)
    spec=source(3857,f"GSI Japan – {label} (terrain)",
                f"Source: Geospatial Information Authority of Japan (GSI), 地理院タイル（標高タイル {label}）を加工して作成",
                "Public Data License 1.0, Japan","https://maps.gsi.go.jp/development/ichiran.html#dem",
                "https://www.gsi.go.jp/kikakuchousei/kikakuchousei40182.html")
    spec.update(sourceSpacingM=max(e["sourceSpacingM"] for e in files),
                sourceFractions=coverage,method="GSI elevation tiles, interpolated from airborne laser DTM")
    # Keep a sample-level resolution mask. A single global spacing would
    # either discard detailed corners or invent crossfall from 5 m data.
    route=json.loads((ROOT/"atlas-stage"/"data"/"atlas"/f"{site}.json").read_bytes())
    centre=np.asarray(route["points"])[:,[0,2]]-[base["x"]+.5,base["z"]+.5]
    track=np.zeros_like(fine)
    cv2.polylines(track,[np.rint(centre).astype("i4")],route["closed"],1,11)
    fraction=float(fine[track==1].mean())
    path=OUTPUT/f"{site}.fine.part"
    fine.tofile(path)
    spec.update(hasFine=True,fineSha256=digest(path),fineCells=int(fine.sum()),
                fineCoverage=round(fraction,6),fineReference="uint8: 1 = DEM1A, 0 = DEM5A or void")
    publish_ground(site,spec,ground,files,error)
    path.replace(OUTPUT/f"{site}.fine")
    print(site,coverage,"1 m corridor fraction",spec["fineCoverage"],flush=True)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--acquire",action="store_true")
    parser.add_argument("sites",nargs="*",type=int)
    args=parser.parse_args()
    for number in args.sites or SITES:
        if number not in SITES:
            raise ValueError(f"No authorised GSI source for {number}")
        build(number,args.acquire)
