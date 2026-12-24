"""SRS §7.2 RF-3D-02/03 RNF-05/07. Vicmap Vegetation Tree Urban at Sandown.

Positions and canopy radii come from automated interpretation of 2019
photographs. Heights are assigned from a 2017–18 LiDAR-derived canopy
model. They are neither municipal inspections nor raw point returns.
Only the offline preparation step reads or downloads the original pages.
"""
from pathlib import Path
import hashlib
import json
import sys
from urllib.request import Request, urlopen

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from atlasgeo import CACHE, Venue, cv, load, np, save
from orthos.canopy import load_canopy


ROOT = CACHE / "atlas-city"
SOURCE = "Vicmap Vegetation Tree Urban"
CATALOG = "https://discover.data.vic.gov.au/dataset/vicmap-vegetation-tree-urban-rest-api"
TERMS = "https://creativecommons.org/licenses/by/4.0/"
SERVICE = "https://services-ap1.arcgis.com/P744lA0wf4LlBZ84/ArcGIS/rest/services/Vicmap_Vegetation_Tree_Urban/FeatureServer/0"
QUERY = ("/query?where=1%3D1&geometry=145.15461349%2C-37.96090248%2C145.18009958%2C-37.94072149"
         "&geometryType=esriGeometryEnvelope&inSR=7844&outSR=7844&spatialRel=esriSpatialRelIntersects"
         "&f=json&outFields=OBJECTID,canopy_radius_m,height_m,dense_canopy,source_md_id,source_begin_date,"
         "source_end_date,height_md_id,height_begin_date,height_end_date&returnGeometry=true"
         "&orderByFields=OBJECTID%20ASC&resultRecordCount=2000&resultOffset=")
INPUT_SHA = "ea5dfc1ed6cb1252bb4381ae21fe68841b3f5e6803a9c981dee78d42c2134aa3"
PHOTO = ("ANZVI0008103701","2019-10-23","2019-11-05")
HEIGHT = ("ANZVI0008103503","2017-11-28","2018-10-27")
SCHEMA = ["x","z","heightM","canopyRadiusM"]
COUNT = 12460


def digest(data):
    return hashlib.sha256(json.dumps(data,separators=(",",":")).encode()).hexdigest()


def read_pages(directory=None):
    rows,inputs = [],[]
    for start in range(0,COUNT,2000):
        url = SERVICE+QUERY+str(start)
        if directory is not None:
            data = (Path(directory)/f"trees40-{start}.json").read_bytes()
        else:
            with urlopen(Request(url,headers={"User-Agent":"geographic-catalogue/2.0"}),timeout=60) as response:
                data = response.read(2500000)
        page = json.loads(data)
        if (page.get("spatialReference",{}).get("wkid") != 7844 or
            len(page.get("features",[])) != min(2000,COUNT-start)):
            raise ValueError("Missing or incorrectly projected Vicmap Tree Urban data")
        rows.extend(page["features"])
        inputs.append(dict(url=url,sha256=hashlib.sha256(data).hexdigest()))
    if digest(inputs) != INPUT_SHA or len({r["attributes"]["OBJECTID"] for r in rows}) != COUNT:
        raise ValueError("Vicmap changed. Review source dates, licence and coverage before regeneration.")
    return rows,inputs


def records(site,features):
    out = {}
    for row in features:
        a,g = row["attributes"],row["geometry"]
        def source(prefix):
            return tuple(a[prefix+"_"+k] for k in ("md_id","begin_date","end_date"))
        if source("source") != PHOTO or source("height") != HEIGHT:
            raise ValueError("Unexpected capture period in Vicmap source")
        height,radius = a.get("height_m"),a.get("canopy_radius_m")
        if not height or not radius or not (2.4<=height<=42 and 0<radius<=16):
            continue
        p = site.local([g["x"],g["y"]])
        if not np.isfinite(p).all() or np.any((p<site.origin)|(p>=site.origin+site.size)):
            continue
        key = tuple(round(float(c),2) for c in p)
        out.setdefault(key,set()).add((round(height,2),round(radius,2)))
    return [[x,z,*next(iter(values))] for (x,z),values in sorted(out.items()) if len(values)==1]


def prepare(site,directory=None):
    if site.id != 40:
        raise ValueError("The reviewed Vicmap extent covers Sandown only")
    features,inputs = read_pages(directory)
    rows = records(site,features)
    if not rows:
        raise ValueError("No Vicmap observations in Sandown window")
    return dict(id=40, source=SOURCE,
                project="2019 aerial detections, heights from the 2017–18 LiDAR canopy model",
                credit="© State of Victoria (Department of Transport and Planning). Cropped, filtered and reprojected.",
                dateAccessed="2026-12-13",license="CC BY 4.0",terms=TERMS,url=CATALOG,urls=[SERVICE],
                photo=PHOTO,heights=HEIGHT,crs="GDA2020 EPSG:7844",inputs=inputs,
                origin=[site.lon,site.lat],x=site.x,z=site.z,size=round(site.size,3),
                schema=SCHEMA,sha256=digest(rows),trees=rows)


def observations(site,path):
    d = load(path)
    expected = dict(id=40,source=SOURCE,license="CC BY 4.0",schema=SCHEMA,
                    origin=[site.lon,site.lat],x=site.x,z=site.z,size=round(site.size,3),
                    photo=list(PHOTO),heights=list(HEIGHT),sha256=digest(d["trees"]))
    if digest(d.get("inputs"))!=INPUT_SHA or any(d.get(k)!=v for k,v in expected.items()):
        raise ValueError("Stale, damaged or misregistered Sandown Vicmap trees")
    a = np.asarray(d["trees"],dtype=float)
    if (a.ndim!=2 or a.shape[1]!=4 or not np.isfinite(a).all() or
        np.any((a[:,2]<2.4)|(a[:,2]>42)|(a[:,3]<=0)|(a[:,3]>16)) or
        np.any((a[:,:2]<site.origin)|(a[:,:2]>site.origin+site.size))):
        raise ValueError("Invalid Vicmap tree geometry")
    return a


def merge(site,items,data,chm):
    """Use the same spatial tolerances as Adelaide. Tree Urban is a detection
    model (published F1 0.78), so do not import unsupported detections."""
    from scipy.spatial import cKDTree
    out = list(items)
    if not len(data):
        return out
    idx = [j for j,f in enumerate(items) if f["kind"]=="tree" and f["points"]]
    points = np.asarray([items[j]["points"][0] for j in idx]).reshape(-1,2)
    d,near = cKDTree(points).query(data[:,:2],k=2)
    db,back = cKDTree(data[:,:2]).query(points,k=2)
    # Do not place a tree between two plausible counterparts or move a
    # mapped trunk. Leave explicit heights untouched.
    for i in np.flatnonzero(d[:,0]<=3.5):
        j = near[i,0]
        if (back[j,0]!=i or d[i,1]-d[i,0]<.75 or db[j,1]-db[j,0]<.75 or
            items[idx[j]].get("height")):
            continue
        out[idx[j]] = dict(items[idx[j]],height=float(data[i,2]),
                           canopyDiameterM=float(data[i,3]*2),vicmap=True)
    if chm is None:
        return out
    # Corroborate new trunks with a nearby predicted crown, sampled on the
    # 1 metre grid. The common survey enforces water, road and building masks.
    crown = cv.dilate(chm,cv.getStructuringElement(cv.MORPH_ELLIPSE,(7,7)))
    pixels = np.floor(site.uv(data[:,:2])*len(chm)).astype(int)
    valid = (d[:,0]>6)&np.all((pixels>=0)&(pixels<len(chm)),axis=1)
    for i in np.flatnonzero(valid):
        u,v = pixels[i]
        if crown[v,u]>=3:
            x,z,h,r = map(float,data[i])
            out.append(dict(kind="tree",points=[[x,z]],source=SOURCE,height=h,
                            canopyDiameterM=2*r,vicmap=True))
    return out


def annotate(site,items,root=ROOT):
    if site.id != 40:
        return items
    data = observations(site,root/"40.json")
    return merge(site,items,data,load_canopy(site,round(site.size)))


if __name__=="__main__":
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pages",type=Path,help="Local directory of preserved ArcGIS pages")
    parser.add_argument("--out",type=Path,default=ROOT)
    args = parser.parse_args()
    info = prepare(Venue(40,with_returns=False),args.pages)
    args.out.mkdir(exist_ok=True,parents=True)
    save(args.out/"40.json",info)
    print("Sandown",len(info["trees"]),"Vicmap records",info["sha256"])
