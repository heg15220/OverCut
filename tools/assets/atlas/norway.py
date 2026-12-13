"""SRS §7.2 RF-3D-02/03 RNF-05/07. Kartverket national 1 m DOM minus DTM.

The published rasters are a derived height product, not individual returns.
Keep the mask unclassified and do not infer a point count or survey year.
"""
from atlasgeo import CACHE, Venue, np, cv, sys, json, save
from ept import retrieve, OUTPUT
from pyproj import Transformer
import hashlib
from datetime import datetime, timezone

BASE="https://hoydedata.no/arcgis/rest/services/NHM_{}_25833/ImageServer"
CREDIT="© Kartverket"
INPUT=CACHE/"atlas-kartverket"


def process(site):
    n=round(site.size)
    grid=site.origin+(np.arange(n)[:,None]+.5)*(site.size/n)
    lon,lat=site.geographic(grid).T
    easting,northing=Transformer.from_crs(4326,25833,always_xy=True).transform(*np.meshgrid(lon,lat))
    x=round(easting.min())-3
    y=round(northing.min())-3
    w=round(easting.max())+3-x
    h=round(northing.max())+3-y
    if max(h,w)>4096:
        raise ValueError(f"{site.id} export exceeds published maximum")
    u=np.float32(easting-x-.5)
    v=np.float32(y+h-northing-.5)
    layers={}
    files=[]
    for name in ("DOM","DTM"):
        url=BASE.format(name)+f"/exportImage?bbox={x},{y},{x+w},{y+h}&bboxSR=25833&imageSR=25833&size={w},{h}&format=tiff&pixelType=F32&interpolation=RSP_NearestNeighbor&f=image"
        data=retrieve(url,INPUT/f"{site.id}-{x}-{y}-{w}-{h}-{name}.tif")
        img=cv.imdecode(np.frombuffer(data,"u1"),cv.IMREAD_UNCHANGED)
        if img is None or img.shape!=(h,w) or img.dtype!=np.float32:
            raise ValueError(f"Bad surface {url}")
        layers[name]=cv.remap(img,u,v,cv.INTER_NEAREST)
        files.append(dict(url=url,sha256=hashlib.sha256(data).hexdigest()))
    base=layers["DTM"]
    surface=layers["DOM"]
    valid=(base>-300)&(base<2500)&(surface>-300)&(surface<2500)
    relief=np.maximum(0,surface-base)
    good=valid&(relief<160)
    ref=cv.resize(site.grid,(n,n),interpolation=cv.INTER_LINEAR)+site.site["heightBase"]
    offset=float(np.median((base-ref)[valid]))
    if abs(offset)>12 or good.mean()<.65:
        raise ValueError(f"{site.id} check registration, offset={offset} valid={good.mean()}")
    stem=OUTPUT/str(site.id)
    np.where(good,relief,-9999).astype("<f4").tofile(stem.with_suffix(".f32"))
    np.where(valid,base-offset-site.site["heightBase"],-9999).astype("<f4").tofile(stem.with_suffix(".ground"))
    report=dict(id=site.id,x=site.x,z=site.z,size=site.size,n=n,spacingM=1,hasClasses=False,
        heightBase=site.site["heightBase"],dateAccessed=datetime.now(timezone.utc).isoformat()[:10],
        observedFraction=round(float(good.mean()),5),verticalOffsetM=round(offset,3),epsg=25833,
        source="Kartverket NHM DOM/DTM 1 m",credit=CREDIT,license="CC BY 4.0",files=files,
        urls=[BASE.format("DOM"),BASE.format("DTM"),"https://kartverket.no/api-og-data/vilkar-for-bruk"])
    save(stem.with_suffix(".json"),report)
    print("Kartverket",site.id,report["observedFraction"],report["verticalOffsetM"],np.percentile(relief[good],[25,60,90,99]))


if __name__=="__main__":
    for number in [37,54]:
        process(Venue(number,with_returns=False))
