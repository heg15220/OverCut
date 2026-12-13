"""SRS §7.2 RF-3D-02/03 RNF-05/07. USGS 3DEP LiDAR Point Clouds.
Only public EPT resources. No authentication or commercial APIs.
https://registry.opendata.aws/usgs-lidar/
"""
from atlasgeo import CACHE, STAGE, np, math, sys, json, shp, cv, load, save, Venue, selection
from shapely.geometry import shape, Point
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from pathlib import Path
from datetime import datetime, timezone
import re, io, time, hashlib

sys.path.insert(0,str(CACHE/"atlas-ortho-las-libs"))
import laspy
INDEX="https://raw.githubusercontent.com/hobuinc/usgs-lidar/master/boundaries/resources.geojson"
S3="https://usgs-lidar-public.s3.us-west-2.amazonaws.com/"
INPUT=CACHE/"atlas-ept"
OUTPUT=CACHE/"atlas-lidar"
for d in (INPUT,OUTPUT):
    d.mkdir(exist_ok=True)
YEARS={61:2009,68:2017,82:2021,84:2018,101:2010,114:2021,130:2016,135:2010,136:2007,145:2007,146:2008,149:2009,150:2009}


def retrieve(url,path):
    if path.exists():
        return path.read_bytes()
    path.parent.mkdir(parents=True,exist_ok=True)
    for k in range(4):
        try:
            request=Request(url,headers={"User-Agent":"OverCut Atlas survey / 2.0"})
            with urlopen(request,timeout=60) as response:
                data=response.read()
                if not data:
                    raise ValueError(f"Empty {url}")
                path.write_bytes(data)
                return data
        except HTTPError as e:
            if k==3 or e.code==404:
                raise
            time.sleep(.8*(k+1))
        except OSError:
            if k==3:
                raise
            time.sleep(1.5*(k+1))


def catalog():
    source=json.loads(retrieve(INDEX,INPUT/"resources.geojson"))
    shapes=[]
    meta=[]
    for f in source["features"]:
        if not f["geometry"]:
            continue
        p=shape(f["geometry"])
        if not p.is_valid:
            p=shp.make_valid(p)
        if p.area<=0:
            continue
        m=f["properties"]
        name=m["name"]
        if not re.fullmatch(r"[a-zA-Z0-9._-]+",name):
            continue
        years=list(map(int,re.findall(r"(?:19|20)[0-9]{2}",name)))
        year=max([v for v in years if 1990<v<=2026] or [0])
        lat=p.centroid.y
        density=m["count"]/(p.area*111100**2*math.cos(math.radians(lat)))
        shapes.append(p)
        meta.append(dict(name=name,year=year,density=round(density,2)))
    tree=shp.STRtree(shapes)
    mapping={}
    for site in load(STAGE/"data/atlasCatalog.json"):
        if site["country"]!="US" or not site["available"]:
            continue
        origin=Point(site["lon"],site["lat"])
        ids=tree.query(origin,predicate="intersects")
        candidates=[meta[i] for i in ids]
        y=YEARS.get(site["id"],2026)
        def rank(m):
            # Prefer high density, but never let later redevelopment replace
            # an available survey from before a circuit closed.
            return abs(m["year"]-y) + (4 if m["year"]>y+1 else 0) - min(3,m["density"]*.18)
        mapping[str(site["id"])]=sorted(candidates,key=rank)
    save(INPUT/"selection.json",mapping)
    print("EPT catalog",len(mapping),"sites",sum(bool(v) for v in mapping.values()),"covered")
    print("without EPT",[k for k,v in mapping.items() if not v])
    return mapping


def description(key):
    return json.loads(retrieve(S3+key+"/ept.json",INPUT/key/"ept.json"))


from scipy.spatial import cKDTree
import threading
import http.client

pool=threading.local()


def block(name,host="usgs-lidar-public.s3.us-west-2.amazonaws.com",prefix=INPUT):
    """Reuse one HTTPS connection per reader; never depend on listing the bucket."""
    path=prefix/name
    if path.exists():
        return path.read_bytes()
    path.parent.mkdir(parents=True,exist_ok=True)
    for k in range(4):
        try:
            if not getattr(pool,"connection",None) or pool.connection.host!=host:
                pool.connection=http.client.HTTPSConnection(host,timeout=65)
            pool.connection.request("GET","/"+name,headers={"User-Agent":"OverCut Atlas survey / 2.0"})
            r=pool.connection.getresponse()
            data=r.read()
            if r.status!=200 or not data:
                raise IOError(f"HTTP {r.status} {name}")
            temp=path.with_suffix(path.suffix+".part")
            temp.write_bytes(data)
            temp.replace(path)
            return data
        except (OSError,http.client.HTTPException):
            if getattr(pool,"connection",None):
                pool.connection.close()
            pool.connection=None
            if k>=3:
                raise
            time.sleep(1.5*(k+1))


class Ept:
    def __init__(self,site,item):
        self.site=site
        self.key=item["name"]
        self.item=item
        self.desc=description(self.key)
        if str(self.desc["srs"].get("horizontal"))!="3857" or self.desc["dataType"]!="laszip":
            raise ValueError(f"{self.key} incompatible CRS")
        self.base=np.array(self.desc["bounds"][:3])
        self.width=self.desc["bounds"][3]-self.base[0]
        self.scale=math.cos(math.radians(site.lat))
        self.step=float(self.desc["span"])
        self.track=cKDTree(np.asarray(site.site["points"])[::4,[0,2]])
        self.lower=site.site["heightBase"]+site.grid.min()-95
        self.upper=site.site["heightBase"]+site.grid.max()+310

    def overlaps(self,key):
        depth,i,j,k=map(int,key.split("-"))
        d=self.width/(2**depth)
        x,y,h=self.base+d*(np.array((i,j,k))+.5)
        if h-d*.5>self.upper or h+d*.5<self.lower:
            return False
        lon=math.degrees(x/6378137)
        lat=math.degrees(math.atan(math.sinh(y/6378137)))
        x,z=self.site.local([lon,lat])
        gap=self.track.query((x,z))[0]-d*self.scale*.72
        # Reserve full point density for immediate structures. Outer samples
        # provide context and never drive lane placement.
        spacing=d*self.scale/self.step
        return gap<=275 and (gap<130 or spacing>=.35) and spacing>=.12

    def tile(self,subpath):
        return block(self.key+"/"+subpath)

    def index(self):
        names=["0-0-0-0"]
        tiles={}
        while names:
            key=names.pop()
            obj=json.loads(self.tile("ept-hierarchy/"+key+".json"))
            for code,count in obj.items():
                if not self.overlaps(code):
                    continue
                if count<0:
                    if code==key:
                        raise ValueError(f"Recursive hierarchy {self.key}/{key}")
                    names.append(code)
                elif count>0:
                    tiles[code]=count
        return tiles

    def download(self,key):
        return self.tile("ept-data/"+key+".laz")


class Surface:
    """Derive a height-above-ground raster using only returns from this flight."""
    def __init__(self,site):
        self.site=site
        self.n=round(site.size)
        dim=(self.n,self.n)
        self.dtm=np.full(dim,1.e5,"f4")
        self.dsm=np.full(dim,-1.e5,"f4")
        self.cls=np.zeros(dim,np.uint8)
        self.atlas=np.zeros(dim,np.uint16)
        self.pts=0
        self.ground=0
        self.size=0
        self.files=[]

    def ingest(self,data,key,expected=0,convert=None):
        self.size+=len(data)
        cloud=laspy.read(io.BytesIO(data),laz_backend=laspy.LazBackend.Lazrs)
        if expected and len(cloud.points)!=expected:
            raise ValueError(f"Point count mismatch {key}")
        self.files.append([key,len(cloud.points),hashlib.sha256(data).hexdigest()])
        self.extract(cloud,convert)

    def extract(self,cloud,convert=None,vertical_scale=1.):
        site=self.site
        x,y=np.asarray(cloud.x),np.asarray(cloud.y)
        if convert is None:
            lon=np.degrees(x/6378137)
            lat=np.degrees(np.arctan(np.sinh(y/6378137)))
        else:
            lon,lat=convert(x,y)
        ix=np.floor((lon-site.lon)*site.east-site.x).astype("i4")
        iz=np.floor((site.lat-lat)*site.north-site.z).astype("i4")
        h=np.asarray(cloud.z,dtype="f4")*np.float32(vertical_scale)
        classification=np.asarray(cloud.classification)
        valid=(ix>=0)&(ix<self.n)&(iz>=0)&(iz<self.n)&(h>site.site["heightBase"]+site.grid.min()-90)&(
            h<site.site["heightBase"]+site.grid.max()+300)&(classification!=7)&(classification!=18)&(
            (classification<40)|(classification>45))&(np.asarray(cloud.withheld)==0)
        if not valid.any():
            return
        a,b,v,c=iz[valid],ix[valid],h[valid],classification[valid]
        self.pts+=len(a)
        bare=(c==2)|(c==9)
        self.ground+=int(bare.sum())
        np.minimum.at(self.dtm,(a[bare],b[bare]),v[bare])
        np.maximum.at(self.dsm,(a,b),v)
        np.maximum.at(self.atlas,(a,b),np.asarray(cloud.intensity)[valid])
        np.maximum.at(self.cls,(a,b),np.where(c==6,3,np.where((c>=3)&(c<=5),2,np.where(bare,1,0))).astype("u1"))

    def write(self,meta):
        s=self.site
        if self.ground<300:
            raise ValueError("No classified ground returns")
        bare=self.dtm<9.e4
        hit=self.dsm>-9.e4
        # Nearest within 6 m, with a lightly smoothed DTM across larger canopy
        # gaps. For buildings use interpolated ground under the roof, tied to
        # the same local datum by comparing the flight and 3DEP at bare cells.
        ground=cv.resize(np.array(s.site["terrain"]["heights"],"f4").reshape((241,241)),(self.n,self.n),
                         interpolation=cv.INTER_LINEAR)+s.site["heightBase"]
        offset=float(np.median((self.dtm-ground)[bare]))
        if abs(offset)>(90 if meta.get("ellipsoidal") else 12):
            raise ValueError(f"Vertical datum disagreement {offset:.2f}m")
        diff=np.where(bare,self.dtm-ground-offset,0).astype("f4")
        low=cv.boxFilter(diff,-1,(15,15),normalize=False)
        weight=cv.boxFilter(bare.astype("f4"),-1,(15,15),normalize=False)
        dtm=np.where(bare,self.dtm,ground+offset+np.clip(low/np.maximum(weight,1),-3,3))
        height=np.where(hit,np.maximum(0,self.dsm-dtm),-9999)
        # Discard isolated airborne/noise returns. A real stand, tree or tower
        # has adjacent elevated hits even at moderate point density.
        near=cv.boxFilter((height>1.3).astype("u1"),-1,(5,5),normalize=False)
        height[(height>3)&(near<3)]=-9999
        self.cls[(height>1.5)&(self.cls==1)]=0
        self.cls[height<0]=0
        hitline=np.array(s.site["points"])[:,[0,2]]-s.origin
        mask=np.zeros_like(self.cls)
        cv.polylines(mask,[np.rint(hitline).astype("i4")],s.site["closed"],1,215)
        m=mask>0
        coverage=float(np.mean(cv.dilate(hit.astype("u1"),np.ones((3,3),"u1"))[m]))
        if coverage<.1:
            raise ValueError(f"No usable flight over the track ({coverage:.2%})")
        stem=OUTPUT/str(s.id)
        if stem.with_suffix(".json").exists() and "--prefer-coverage" in sys.argv:
            old=load(stem.with_suffix(".json"))
            if old.get("coverage",0)>round(coverage,5):
                print(f"Keep {s.id}: {old['coverage']:.3f} > {coverage:.3f}",flush=True)
                return
        height.astype("<f4").tofile(stem.with_suffix(".f32"))
        self.cls.tofile(stem.with_suffix(".u8"))
        self.atlas.astype("<u2").tofile(stem.with_suffix(".intensity"))
        np.where(bare,self.dtm-offset-s.site["heightBase"],-9999).astype("<f4").tofile(stem.with_suffix(".ground"))
        evidence=INPUT/(str(s.id)+"-sources.json")
        save(evidence,self.files)
        report=dict(id=s.id,x=s.x,z=s.z,size=s.size,n=self.n,spacingM=1,hasClasses=True,
                    heightBase=s.site["heightBase"],pointCount=self.pts,groundPoints=self.ground,
                    dateAccessed=datetime.now(timezone.utc).isoformat()[:10],
                    coverage=round(coverage,5),bareCells=int(bare.sum()),verticalOffsetM=round(offset,3),
                    bytes=self.size,blocks=len(self.files),filesHash=hashlib.sha256(evidence.read_bytes()).hexdigest(),**meta)
        save(stem.with_suffix(".json"),report)
        print("CLOUD",s.id,self.pts,self.ground,len(self.files),round(coverage,4),round(offset,2),flush=True)


def process(site,item,workers,only_index=False,source_class=Ept):
    e=source_class(site,item)
    ids=e.index()
    print("EPT",site.id,e.key,len(ids),sum(ids.values()),flush=True)
    if only_index:
        return
    if not ids:
        raise ValueError("No overlapping EPT tiles")
    surface=Surface(site)
    keys=sorted(ids)
    # Bound in-flight tile buffers even on the largest ovals and road courses.
    for i in range(0,len(keys),18):
        batch=keys[i:i+18]
        for key,data in zip(batch,workers.map(e.download,batch)):
            surface.ingest(data,key,ids[key],getattr(e,"convert",None))
    surface.write(getattr(e,"meta",dict(source="USGS 3DEP LiDAR Point Clouds",project=e.key,
        date=item["year"] or None,credit="USGS 3DEP LiDAR Point Clouds",
        license="US Government Public Domain",urls=[S3+e.key+"/ept.json","https://registry.opendata.aws/usgs-lidar/"])))


if __name__=="__main__":
    mapping=catalog() if not (INPUT/"selection.json").exists() or "--index" in sys.argv else load(INPUT/"selection.json")
    ids=[n for n in sys.argv[1:] if n.isdecimal()] or list(mapping)
    with ThreadPoolExecutor(max_workers=6) as workers:
        for arg in ids:
            if not mapping.get(arg):
                continue
            if (OUTPUT/(arg+".json")).exists() and "--refresh" not in sys.argv:
                continue
            for item in mapping[arg]:
                if "--project" in sys.argv and item["name"]!=sys.argv[sys.argv.index("--project")+1]:
                    continue
                try:
                    process(Venue(int(arg),with_returns=False),item,workers,"--plan" in sys.argv)
                    break
                except Exception as e:
                    print("MISS",arg,item["name"],type(e).__name__,str(e)[:150],flush=True)
