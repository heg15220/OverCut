"""SRS §7.2 RF-3D-02/03 RNF-05/07. Estimate relief under elevated objects.

The Toscana photogrammetric DSM contains roof tops, trees and bridges.
Keep the validated pavement control cells. Outside them use progressive
morphological opening and mapped exclusions. These estimates are never
labelled as laser returns or an official bare-earth model.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import hashlib
from atlasgeo import CACHE, Venue, np, cv, save, load
from survey import draw,digest

PRIMARY=CACHE/"atlas-elevation/local"


def relief(surface,pavement,building):
    cur=cv.medianBlur(surface,3)
    known=(pavement>-9998)
    cur[known]=pavement[known]
    # Remove compact returns in stages. On sloping hills a morphological
    # opening follows the inclined surface. A simple low-pass would lower
    # peaks, lift hollows and imprint every pit building onto the track.
    for radius,edge in [(3,.44),(6,.8),(11,1.3),(18,1.94),(33,3.8),(54,6.1)]:
        k=cv.getStructuringElement(cv.MORPH_RECT,(2*radius+1,2*radius+1))
        opened=cv.morphologyEx(cur,cv.MORPH_OPEN,k)
        diff=(cur-opened)/edge
        w=np.clip((diff-.68)*1.45,0,1)
        w[known]=0
        cur+=(opened-cur)*w
    # Interpolate through roofs even where a long flat building spans
    # multiple openings. Use ground samples on both sides of the footprint.
    void=(cv.dilate(building,np.ones((5,5),"u1"))>0)&~known
    level=cur.copy()
    for sigma in (30,12,5):
        blur=lambda f:cv.GaussianBlur(f,(0,0),sigma)
        den=blur((~void).astype("f4"))
        smoothed=blur(np.where(void,0,cur))/np.maximum(.001,den)
        active=void&(den>.12)
        level[active]=smoothed[active]
    blend=cv.GaussianBlur(level,(0,0),1.25)
    blend[known]=pavement[known]
    return blend


def convert():
    site=Venue(24,with_returns=False)
    root=CACHE/"atlas-lidar"
    meta=load(root/"24.json")
    n=meta["n"]
    def get(ext,key):
        path=root/("24."+ext)
        if digest(path)!=meta[key]:
            raise ValueError(f"Stale {ext} file")
        return np.fromfile(path,"<f4").reshape(n,n)
    dsm=get("dsm","dsmSha256")
    road=get("ground","groundSha256")
    if np.min(dsm)<=-9998 or not np.isfinite(dsm).all():
        raise ValueError("Incomplete DSM")
    mask=np.zeros(dsm.shape,"u1")
    draw(mask,(f for f in site.context["features"] if f["kind"] in {"building","grandstand","canopy"}),
        lambda p:np.rint(site.uv(p)*n-.5).astype("i4"),255)
    dem=relief(dsm,road,mask)
    objects=np.maximum(0,dsm-dem).astype("<f4")
    PRIMARY.mkdir(exist_ok=True)
    file=PRIMARY/"24.dem"
    dem.astype("<f4").tofile(file)
    objects.tofile(PRIMARY/"24.objects")
    save(PRIMARY/"24.json",dict(id=24,source="Regione Toscana – DSM 2021, terreno filtrado",
         n=n,size=meta["size"],x=meta["x"],z=meta["z"],spacingM=meta["spacingM"],estimated=True,
         heightBase=meta["heightBase"],sha256=digest(file),objectSha=digest(PRIMARY/"24.objects"),
         inputs=[dict(url=meta["url"],sha256=meta["dsmSha256"],derived=True)],
         credit=meta["credit"],license=meta["license"],terms=meta["terms"],url=meta["url"]))
    print("Mugello",np.percentile(objects,[50,90,95,99,100]),int((road>-9998).sum()))


if __name__=="__main__":
    convert()
