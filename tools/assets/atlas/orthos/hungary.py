"""SRS §7.2 RF-3D-03. Hungaroring, Lechner's CC BY 4.0 2.5 m public product.

Keep the request in the native Hungarian EOV metre grid to avoid a WMS
scale rounded below the licensed resolution. Higher resolution products
are licensed separately and are deliberately not requested.
"""
import argparse
import json
from urllib.request import Request, urlopen

from lidar import ROOT, cv2, digest, np, Transformer, world
from surveys import DOCS

SOURCE="Lechner Knowledge Center – Orthoimagery 2025, 2.5 m"
SERVICE="https://inspire.lechnerkozpont.hu/geoservices/orthoimagery_2025/service"
MANIFEST="https://inspire.lechnerkozpont.hu/inspire/hvd/orthoseries/manifest.json"
LICENSE=("https://inspire.lechnerkozpont.hu/geonetwork/srv/api/records/"
         "ortoseries_md-4f787b7b-d97e-45ec-a057-8b90c5d845ce/formatters/xml")
REQUEST=(SERVICE+"?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=OI_2025&STYLES=inspire_common%3ADEFAULT"
         "&CRS=EPSG:23700&BBOX=664100,247710,666300,249910&WIDTH=880&HEIGHT=880&FORMAT=image/png&TRANSPARENT=TRUE")
PITCH=2.5


def retrieve(path,url,acquire):
    if not path.is_file() and acquire:
        request=Request(url,headers={"User-Agent":"OverCut-geographic-catalogue/2.0"})
        with urlopen(request,timeout=60) as response:
            data=response.read(5_000_001)
        if not data or len(data)>5_000_000:
            raise ValueError(f"Unexpected download size: {path.name}")
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_bytes(data)
    return path.read_bytes()


def stage(acquire=False):
    base=json.loads((ROOT/"atlas-ortho"/"53.json").read_bytes())
    spec=json.loads(retrieve(DOCS/"huManifest.json",MANIFEST,acquire))
    if (spec.get("resolution_m"),spec.get("crs"),spec.get("license"))!=(PITCH,"EPSG:23700","CC BY 4.0"):
        raise ValueError("Check Lechner dataset and licence before updating")
    path=DOCS/"hu53_2025.png"
    img=cv2.imdecode(np.frombuffer(retrieve(path,REQUEST,acquire),np.uint8),cv2.IMREAD_UNCHANGED)
    if img is None or img.shape!=(880,880,4) or img[:,:,3].min()<255:
        raise ValueError("Incomplete 2025 aerial imagery")
    # Sample actual target pixel centres in the same east/south metre frame.
    # Each camera sample spans exactly 2.5 m in the target frame.
    size=round(base["size"])
    n=round(size/PITCH)
    if size!=2160 or n*PITCH!=size:
        raise ValueError("Review Hungaroring extent")
    trans=Transformer.from_crs(4326,23700,always_xy=True,allow_ballpark=False)
    gx,gy,_=world(53,base["x"],base["z"],n,trans,pitch=PITCH)
    u,v=((gx-664100)/PITCH-.5).astype("f4"),((249910-gy)/PITCH-.5).astype("f4")
    if min(u.min(),v.min())<0 or max(u.max(),v.max())>=879:
        raise ValueError("Crop leaves the Lechner footprint")
    result=cv2.remap(img[:,:,:3],u,v,cv2.INTER_LINEAR)
    if result.std()<15:
        raise ValueError("Blank Hungaroring response")
    draft=ROOT/"atlas-ortho-draft"
    draft.mkdir(exist_ok=True)
    for name,raster in [("53.jpg",result),("53.check.jpg",cv2.resize(result,(500,500),interpolation=cv2.INTER_AREA))]:
        if not cv2.imwrite(str(draft/name),raster,[cv2.IMWRITE_JPEG_QUALITY,96]):
            raise IOError(name)
    info={k:base[k] for k in ("id","x","z","size","bbox")}
    info.update(source=SOURCE,url=SERVICE,requests=[REQUEST],date="2025",sourceSpacingM=PITCH,
                metadata=LICENSE,manifest=MANIFEST,width=n,sha256=digest(draft/"53.jpg"),inputSha256=digest(path))
    (draft/"53.json").write_text(json.dumps(info,ensure_ascii=False),encoding="utf-8")
    print("Staged 53",n,info["sha256"])


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--acquire",action="store_true")
    stage(parser.parse_args().acquire)
