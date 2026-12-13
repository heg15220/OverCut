"""SRS §7.2 RF-3D-02/03 RNF-05/07. Reconstruct the historical contour surface.

Use the 2 m contours (1975, source accuracy code 1) rather than the
post-demolition subdivision, or the overlapping 10 m 2000 contours.
The crossing and bridge decks are separate work in layout.mjs.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from atlasgeo import CACHE, Venue, np, cv, save, load, box, LineString, shp
from survey import digest
from urllib.request import urlopen
from scipy.interpolate import LinearNDInterpolator,NearestNDInterpolator
import datetime

BASE="https://portal.spatial.nsw.gov.au/server/rest/services/NSW_Elevation_and_Depth_Theme_multiCRS/FeatureServer/"
DATA=BASE+"2/query?where=1%3D1&geometry=150.72,-34.016,150.746,-33.996&geometryType=esriGeometryEnvelope&inSR=4326&outSR=7844&spatialRel=esriSpatialRelIntersects&outFields=*&f=json"
PRIMARY=CACHE/"atlas-elevation/local"


def convert():
    site=Venue(116,with_returns=False)
    folder=CACHE/"atlas-cnig"
    folder.mkdir(exist_ok=True)
    file=folder/"ORAN.json"
    if not file.exists():
        with urlopen(DATA,timeout=90) as r:
            file.write_bytes(r.read())
    layer=load(file)
    if layer.get("exceededTransferLimit") or layer["spatialReference"]["wkid"]!=7844:
        raise ValueError("Missing or incorrectly projected historical contours")
    pts=[]
    nlines=0
    bounds=site.window.buffer(450)
    for record in layer["features"]:
        f=record["attributes"]
        year=datetime.datetime.fromtimestamp(f["featurereliabilitydate"]/1000,datetime.timezone.utc).year
        if f["verticalaccuracy"]!=1 or year!=1975:
            continue
        for line in record["geometry"]["paths"]:
            section=LineString(site.local(line)).intersection(bounds)
            for part in shp.get_parts(section):
                if part.geom_type!="LineString" or part.length<2:
                    continue
                path=np.asarray(shp.segmentize(part,6).coords)
                pts.append(np.column_stack((path,np.full(len(path),f["elevation"]))))
                nlines+=1
    data=np.unique(np.vstack(pts),axis=0)
    if nlines<50:
        raise ValueError("Unexpected contour count")
    step=5
    origin=site.origin-3*step
    n=round(site.size/step)+6
    centres=origin+(np.arange(n)[:,None]+.5)*step
    x,z=np.meshgrid(*centres.T)
    linear=LinearNDInterpolator(data[:,:2],data[:,2])(x,z)
    unknown=~np.isfinite(linear)
    if unknown.mean()>.01:
        raise ValueError("Incomplete contour hull")
    if unknown.any():
        linear[unknown]=NearestNDInterpolator(data[:,:2],data[:,2])(x[unknown],z[unknown])
    # Remove TIN facets while keeping the 2 m contour controls local.
    # No absolute level or track-length corrections from other surveys.
    ground=cv.GaussianBlur(linear,(0,0),2.1)
    PRIMARY.mkdir(exist_ok=True)
    alt=PRIMARY/"116.dem"
    ground.astype("<f4").tofile(alt)
    save(PRIMARY/"116.json",dict(id=116,source="DCS Spatial Services NSW – 1975, curvas de nivel de 2 m",
        n=n,x=float(origin[0]),z=float(origin[1]),size=n*step,spacingM=step,
        estimated=True,sha256=digest(alt),contourIntervalM=2,profiles=nlines,
        dateAccessed=datetime.datetime.fromtimestamp(file.stat().st_mtime,datetime.timezone.utc).date().isoformat(),
        datum="AHD",crs="GDA2020",credit="© State of New South Wales (Spatial Services, a business unit of the Department of Customer Service NSW). For current information go to spatial.nsw.gov.au",
        license="Creative Commons",terms="https://data.nsw.gov.au/data/dataset/1-85ca688f5e9c43e28363dda4bbf23d42",
        url=BASE+"2",inputs=[dict(url=DATA,sha256=digest(file))]))
    print("Oran Park",nlines,ground.shape,float(ground.min()),float(ground.max()))


if __name__=="__main__":
    convert()
