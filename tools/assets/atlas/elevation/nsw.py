"""SRS §7.2 RF-3D-02/03 RNF-05/07. Mount Panorama, Bathurst map sheet 8831.

Use the NSW 5 m AHD terrain model in its own datum throughout the map.
Do not infer banking or tree heights from 5 m data. The 2 m contours in
the current distribution are derived from the same raster.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from atlasgeo import CACHE, Venue, np, save
from zipfile import ZipFile
from pyproj import CRS, Transformer
from urllib.request import urlopen
import hashlib
import shutil
import datetime

BASE="https://portal.spatial.nsw.gov.au/"
APP=BASE+"portal/apps/webappviewer/index.html?id=437c0697e6524d8ebf10ad0d915bc219"
DATA=BASE+"download/dem/55/Bathurst-DEM-AHD_55_5m.zip"
DIR=CACHE/"atlas-cnig"
PRIMARY=CACHE/"atlas-elevation/local"


def convert():
    site=Venue(75,with_returns=False)
    DIR.mkdir(exist_ok=True)
    file=DIR/"bathurst.zip"
    if not file.exists():
        tmp=file.with_suffix(".zip.part")
        with urlopen(DATA,timeout=150) as r,tmp.open("wb") as target:
            shutil.copyfileobj(r,target,length=1<<20)
        tmp.replace(file)
    with file.open("rb") as f:
        digest=hashlib.file_digest(f,"sha256").hexdigest()
    with ZipFile(file) as arch:
        crs=CRS.from_wkt(arch.read("Bathurst-DEM-AHD_55_5m.prj").decode())
        if not crs.equals(CRS(28355),ignore_axis_order=True):
            raise ValueError("MGA zone / datum changed")
        with arch.open("Bathurst-DEM-AHD_55_5m.asc") as data:
            hdr={}
            for _ in range(6):
                k,v=data.readline().decode().strip().split()
                hdr[k.lower()]=float(v)
            step=hdr["cellsize"]
            if step!=5:
                raise ValueError("Unexpected grid interval")
            # Modern geodetic coordinates to GDA94 / MGA55, with cell
            # centres at half an interval from the outer ASC boundaries.
            origin=site.origin-3*step
            n=round(site.size/step)+6
            px=origin+(np.arange(n)[:,None]+.5)*step
            lon,lat=site.geographic(px).T
            east,north=Transformer.from_crs(7844,28355,always_xy=True).transform(*np.meshgrid(lon,lat))
            x=(east-hdr["xllcorner"])/step-.5
            z=hdr["nrows"]-(north-hdr["yllcorner"])/step-.5
            i,j=np.floor(x).astype("i4"),np.floor(z).astype("i4")
            if i.min()<0 or i.max()+1>=hdr["ncols"] or j.min()<0 or j.max()+1>=hdr["nrows"]:
                raise ValueError("Venue outside map")
            # Read only rows intersecting the requested window. Reproject
            # once, without scaling the measured heights or re-levelling.
            a,b=i.min(),i.max()+2
            start=j.min()
            rows=[]
            for row in range(j.max()+2):
                line=data.readline()
                if row>=start:
                    rows.append(np.fromstring(line,sep=" ")[a:b])
            raw=np.asarray(rows)
            if np.any(raw==hdr["nodata_value"]):
                raise ValueError("Incomplete map sheet")
            u,v=x-i,z-j
            i-=a
            j-=start
            alt=((1-v)*((1-u)*raw[j,i]+u*raw[j,i+1])+v*((1-u)*raw[j+1,i]+u*raw[j+1,i+1])).astype("<f4")
    PRIMARY.mkdir(exist_ok=True)
    blob=alt.tobytes()
    (PRIMARY/"75.dem").write_bytes(blob)
    save(PRIMARY/"75.json",dict(id=75,source="DCS Spatial Services NSW – Bathurst DEM 5 m",
        n=n,x=float(origin[0]),z=float(origin[1]),size=n*step,spacingM=step,
        sha256=hashlib.sha256(blob).hexdigest(),dateAccessed=datetime.datetime.fromtimestamp(
            file.stat().st_mtime,datetime.timezone.utc).date().isoformat(),
        datum="AHD",crs="GDA94 / MGA zone 55",credit="© Department Customer Service, DCS Spatial Services, NSW",
        license="CC BY 3.0 AU",terms="https://creativecommons.org/licenses/by/3.0/au/",
        url=APP,inputs=[dict(url=DATA,sha256=digest)]))
    print("Bathurst",alt.shape,float(alt.min()),float(alt.max()),digest)


if __name__=="__main__":
    convert()
