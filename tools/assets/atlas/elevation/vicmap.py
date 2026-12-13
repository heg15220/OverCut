"""SRS §7.2 RF-3D-02/03 RNF-05/07. Sandown surveyed Victorian contours.

Interpolate the metro contours and survey spot levels on a local grid.
Keep a record of point residuals against a surface using contours alone.
A 4 m interpolation grid does not provide centimetric crossfall data.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from atlasgeo import CACHE, Venue, np, cv, save, load, LineString, shp
from survey import digest
from urllib.request import urlopen
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import map_coordinates
import datetime

BASE="https://services-ap1.arcgis.com/P744lA0wf4LlBZ84/ArcGIS/rest/services/Vicmap_Elevation_METRO_1_to_5_metre/FeatureServer"
PARAMS="?where=1%3D1&geometry=145.15%2C-37.965%2C145.185%2C-37.935&geometryType=esriGeometryEnvelope&inSR=4326&outSR=7844&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=true&f=json"
PRIMARY=CACHE/"atlas-elevation/local"


def inputs():
    directory=CACHE/"atlas-cnig"
    directory.mkdir(exist_ok=True)
    for k,name in [(1,"metro40"),(0,"metro40p")]:
        url=BASE+f"/{k}/query"+PARAMS
        file=directory/(name+".json")
        if not file.exists():
            with urlopen(url,timeout=90) as r:
                file.write_bytes(r.read())
        layer=load(file)
        if layer.get("exceededTransferLimit") or layer["spatialReference"]["wkid"]!=7844:
            raise ValueError("Missing or incorrectly projected Vicmap data")
        yield layer["features"],dict(url=url,sha256=digest(file)),file


def convert():
    site=Venue(40,with_returns=False)
    (lines,meta,file),(levels,ref,_)=inputs()
    samples=[]
    profiles=0
    bounds=site.window.buffer(165)
    for row in lines:
        height=row["attributes"]["altitude"]
        for path in row["geometry"]["paths"]:
            section=LineString(site.local(path)).intersection(bounds)
            for part in shp.get_parts(section):
                if part.geom_type!="LineString" or part.length<.5:
                    continue
                r=np.asarray(shp.segmentize(part,4).coords)
                samples.append(np.column_stack((r,np.full(len(r),height))))
                profiles+=1
    data=np.unique(np.vstack(samples),axis=0)
    spot=np.array([[*site.local([f["geometry"]["x"],f["geometry"]["y"]]),f["attributes"]["altitude"]]
                   for f in levels])
    spot=spot[np.all((spot[:,:2]>site.origin)&(spot[:,:2]<site.origin+site.size),axis=1)]
    if profiles<100 or len(spot)<5:
        raise ValueError("Insufficient control data")
    step=4
    origin=site.origin-3*step
    n=round(site.size/step)+6
    centres=origin+(np.arange(n)[:,None]+.5)*step
    x,z=np.meshgrid(*centres.T)

    def mesh(controls):
        grid=LinearNDInterpolator(controls[:,:2],controls[:,2])(x,z)
        if not np.all(np.isfinite(grid)):
            raise ValueError("Incomplete contour hull")
        # A small low pass reduces TIN faceting without cutting shallow banks.
        return cv.GaussianBlur(grid,(0,0),1.55)
    independent=mesh(data)
    delta=map_coordinates(independent,((spot[:,:2]-origin)/step-.5)[:,::-1].T,order=1)-spot[:,2]
    # A spot can also be the surveyed top of a local rise. Preserve those
    # levels without importing outliers from structures above the ground.
    keep=np.abs(delta)<1.5
    ground=mesh(np.vstack((data,spot[keep])))
    error=round(float(np.median(np.abs(delta))),3)
    if error>1:
        raise ValueError("Survey levels disagree with contours")
    PRIMARY.mkdir(exist_ok=True)
    alt=PRIMARY/"40.dem"
    ground.astype("<f4").tofile(alt)
    save(PRIMARY/"40.json",dict(id=40,source="Vicmap Elevation – Melbourne Metro 1–5 m",
        n=n,x=float(origin[0]),z=float(origin[1]),size=n*step,spacingM=step,
        estimated=True,sha256=digest(alt),contourIntervalM=1,profiles=profiles,
        checkLevels=len(spot),keptLevels=int(keep.sum()),medianSpotResidualM=error,
        dateAccessed=datetime.datetime.fromtimestamp(file.stat().st_mtime,datetime.timezone.utc).date().isoformat(),
        datum="AHD",crs="GDA2020",credit="© State of Victoria (Vicmap Elevation)",
        license="CC BY 4.0",terms="https://creativecommons.org/licenses/by/4.0/",
        url="https://discover.data.vic.gov.au/dataset/vicmap-elevation-rest-api",inputs=[meta,ref]))
    print("Sandown",profiles,ground.shape,float(ground.min()),float(ground.max()),
          len(spot),int(keep.sum()),error)


if __name__=="__main__":
    convert()
