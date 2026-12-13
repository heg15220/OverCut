"""SRS §7.2 RF-3D-02/03 RNF-05/07. Ground and objects from regional LAS/LAZ.

Read the raw point records in chunks. Every local file is checksummed, and
its flight, coordinate system and vertical datum are retained for audit.
"""
from ept import Surface, laspy, OUTPUT, retrieve
from shapely.geometry import shape
from atlasgeo import CACHE, Venue, np, sys, json, load, save, LineString, box, math
from pathlib import Path
from urllib.request import Request, urlopen
from concurrent.futures import ThreadPoolExecutor
import hashlib
import shutil
import time
from pyproj import CRS, Transformer

US = CACHE/"atlas-context/lidar"
ES = CACHE/"atlas-cnig"
NAV = "https://filescartografia.navarra.es/5_LIDAR/5_6_2024_NAV_cam_EPSG25830/"
CAT = "https://datacloud.icgc.cat/datacloud/lidar-territorial/laz_unzip/"
METER = {"metre":1.0, "US survey foot":1200/3937, "foot":.3048}


def sha256(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f,"sha256").hexdigest()


def stream(item):
    path=item["path"]
    if path.exists():
        return path
    path.parent.mkdir(parents=True,exist_ok=True)
    temp=path.with_suffix(".laz.part")
    for attempt in range(4):
        try:
            request=Request(item["url"],headers={"User-Agent":"OverCut Atlas survey / 2.0"})
            with urlopen(request,timeout=120) as response, temp.open("wb") as target:
                shutil.copyfileobj(response,target,512*1024)
                size=response.headers.get("Content-Length")
            if size and int(size)!=temp.stat().st_size:
                raise IOError("Truncated flight data")
            with laspy.open(temp) as reader:
                if reader.header.point_count==0:
                    raise IOError("Empty cloud")
            temp.replace(path)
            print("LAS",path.name,path.stat().st_size,flush=True)
            return path
        except (OSError,laspy.errors.LaspyException):
            if attempt==3:
                raise
            time.sleep(2**attempt)


def noaa(site):
    obj=load(US/str(site.id)/"index.json")
    tiles=obj["tiles"]
    for t in tiles:
        t["path"]=US/"tiles"/t["file"]
    dates=sorted(set(t["file"][:4] for t in tiles if t["file"][:4].isdecimal()))
    urls=sorted(set(t["metadata"] for t in tiles))
    if not obj["project"].startswith("NOAA_"):
        # The National Map index uses each project's compound LAS CRS,
        # including state planes and US survey feet, instead of a NOAA ID.
        systems={CRS.from_wkt(t["wkt"]).to_2d().to_epsg() for t in tiles}
        if len(systems)!=1 or None in systems:
            raise ValueError(f"Unresolved horizontal CRS: {systems}")
        year=obj["project"][-4:]
        return systems.pop(),tiles,dict(source="USGS 3DEP / The National Map",
            project=obj["project"],date=int(year) if year.isdecimal() else None,
            credit="U.S. Geological Survey, National Geospatial Program",
            license="US Government Public Domain",urls=urls,groundOnly=obj["groundOnly"])
    return obj["epsg"],tiles,dict(source="NOAA Digital Coast / USGS 3DEP",
        project=obj["project"],date=int(dates[0]) if dates else None,years=dates,
        credit="NOAA Office for Coastal Management, Digital Coast and contributing agencies",
        license="US Government Public Domain",urls=urls,groundOnly=obj["groundOnly"])


def rediam():
    """Fetch the public download link from Junta de Andalucía's I. Ambiental directory."""
    from base64 import b64decode
    import re
    from urllib.parse import quote
    root="https://portalrediam.cica.es/descargas"
    folder="01_CARACTERIZACION_TERRITORIO/03_SENSORES_AEREOTRANSPORTADOS/03_LIDAR/"
    with urlopen(root+"?path="+quote("/"+folder,safe=""),timeout=90) as r:
        share=json.loads(b64decode(re.search(rb'initial-state-files_sharing-sharingToken.+?value="([^"]+)',r.read())[1]))
    area="01_PROYECTOS_REGIONALES/2020-21_AND_PNOA_LIDAR_V226_laz/InfGeografica/InfVectorial/ETRS89_30/LAZ_2x2km/SUR/"
    return root+"/public.php/dav/files/"+quote(share,safe="")+"/"+folder+area


def spanish(site):
    if site.id==18:
        epsg=25830
        meta=dict(source="LiDAR Navarra 2024",project="5_6_2024_NAV_cam_EPSG25830",date=2024,
                  credit="Fuente de los datos: SITNA – Gobierno de Navarra",license="CC BY 4.0",
                  urls=[NAV,"https://geoportal.navarra.es/es/aviso-legal"],ellipsoidal=True)
    elif site.id==31:
        epsg=25830
        root=rediam()
        # The complete racing ribbon, including the pit area and all
        # run-offs, lies in the single 2 km ETRS89 tile 228-4068.
        url=root+"PNOA_2020_AND-S_228-4068_ORT-CLA-EDIT-IRC_h30.laz"
        tiles=[dict(url=url,path=ES/"tiles"/url.rsplit("/",1)[1],units=["metre"]*3)]
        return epsg,tiles,dict(source="PNOA LiDAR Andalucía Sur 2020",project="AND-S 2020, segunda cobertura",date=2020,
            credit="Derivado de LiDAR-PNOA 2020 CC BY 4.0 scne.es, © Instituto Geográfico Nacional y Junta de Andalucía (REDIAM)",
            license="CC BY 4.0",urls=["https://pnoa.ign.es/pnoa-lidar/segunda-cobertura",
                "https://www.juntadeandalucia.es/medioambiente/portal/boletin-rediam/-/blogs/disponible-la-cobertura-lidar-andalucia-2020-2021",
                "https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf"])
    elif site.id==48:
        epsg=25831
        meta=dict(source="LiDAR territorial de Catalunya",project="v3r1 2021–2023",date="2021–2023",
                  credit="Institut Cartogràfic i Geològic de Catalunya (ICGC)",
                  license="CC BY 4.0",urls=[CAT])
    else:
        raise ValueError(f"No regional plan for {site.id}")
    p=Transformer.from_crs(4326,epsg,always_xy=True).transform(*site.geographic(site.frames[:,:2]).T)
    corridor=LineString(np.stack(p,axis=1)).buffer(280)
    west,south,east,north=corridor.bounds
    tiles=[]
    for x in range(math.floor(west/1000),math.ceil(east/1000)):
        for y in range(math.floor(south/1000),math.ceil(north/1000)):
            if not corridor.intersects(box(x*1000,y*1000,(x+1)*1000,(y+1)*1000)):
                continue
            if site.id==18:
                url=NAV+f"las_cam_{x}-{y+1}_2024_NAV_EPSG25830.laz"
            elif site.id==48:
                url=CAT+f"full10km{x//10}{(y%1000)//10:02}/lidar-territorial-v3r1-full1km{x}{y%1000:03}-2021-2023.laz"
            tiles.append(dict(url=url,path=ES/"tiles"/url.rsplit("/",1)[1],units=["metre"]*3))
    return epsg,tiles,meta


def canada(site,full_window=False):
    root="https://maps-cartes.services.geo.ca/server_serveur/rest/services/NRCan/lidar_point_cloud_canelevation_en/MapServer"
    bbox=",".join(str(x) for x in (site.lon-.025,site.lat-.025,site.lon+.025,site.lat+.025))
    url=root+"/1/query?geometry="+bbox+"&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&outFields=*&spatialRel=esriSpatialRelIntersects&f=geojson"
    layer=json.loads(retrieve(url,ES/("ca"+str(site.id))))
    window=site.window if full_window else site.track.buffer(285)
    area=shape({"type":"Polygon","coordinates":[site.geographic(window.exterior.coords).tolist()]})
    chosen={}
    for feat in layer["features"]:
        f=feat["properties"]
        if site.id==107 and f["project"]!="Central_East_2025":
            continue
        if not shape(feat["geometry"]).intersects(area):
            continue
        link=f["url"]
        if not link.startswith("https://canelevation-lidar-point-clouds.s3.ca-central-1.amazonaws.com/pointclouds_nuagespoints/"):
            raise ValueError(f"Unexpected provider {link}")
        chosen[link]=f
    if not chosen:
        raise ValueError("No current coverage")
    years=sorted({v["project"][-4:] for v in chosen.values()})
    tiles=[dict(url=url,path=CACHE/"atlas-canada"/url.rsplit("/",1)[1],units=["metre"]*3) for url in sorted(chosen)]
    meta=dict(source="CanElevation LiDAR Point Clouds",project=", ".join(sorted({v["project"] for v in chosen.values()})),
              date="–".join(years),credit="Natural Resources Canada / "+", ".join(sorted({v["provider"] for v in chosen.values()})),
              license="Open Government Licence – Canada",urls=[root,"https://open.canada.ca/data/en/dataset/7069387e-9986-4297-9f55-0288e9676947",
                  "https://open.canada.ca/en/open-government-licence-canada"])
    return None,tiles,meta


def process(site):
    epsg,tiles,meta={"US":noaa,"CA":canada,"ES":spanish}[site.site["country"]](site)
    print("LAS plan",site.id,epsg,len(tiles),flush=True)
    transform=Transformer.from_crs(epsg,4326,always_xy=True).transform if epsg else None
    if "--plan" in sys.argv:
        print([t["url"] for t in tiles])
        return
    surface=Surface(site)
    with ThreadPoolExecutor(max_workers=2) as pool:
        for t,path in zip(tiles,pool.map(stream,tiles)):
            sha=sha256(path)
            if t.get("sha256",sha)!=sha:
                raise ValueError(f"Bad checksum {path.name}")
            with laspy.open(path,laz_backend=laspy.LazBackend.Lazrs) as reader:
                crs=reader.header.parse_crs()
                if not epsg:
                    epsg=crs.to_2d().to_epsg()
                    if not epsg or not crs.is_projected or crs.axis_info[0].unit_name!="metre":
                        raise ValueError(f"Unknown projected CRS {crs.name}")
                    transform=Transformer.from_crs(epsg,4326,always_xy=True).transform
                if crs is not None and crs.to_2d().to_epsg()!=epsg and not crs.to_2d().equals(CRS(epsg),ignore_axis_order=True):
                    raise ValueError(f"Unexpected CRS {crs.name}, expected EPSG:{epsg}")
                count=0
                for chunk in reader.chunk_iterator(600000):
                    count+=len(chunk)
                    surface.extract(chunk,transform,METER[t["units"][-1]])
                if count!=reader.header.point_count:
                    raise ValueError(f"Bad record count {path.name}")
            surface.size+=path.stat().st_size
            surface.files.append([t["url"],count,sha])
    surface.write(dict(epsg=epsg,**meta))


if __name__=="__main__":
    failed=[]
    for arg in sys.argv[1:]:
        if not arg.isdecimal() or ((OUTPUT/f"{arg}.json").exists() and "--refresh" not in sys.argv):
            continue
        try:
            process(Venue(int(arg),with_returns=False))
        except Exception as e:
            print("MISS",arg,type(e).__name__,str(e)[:250],flush=True)
            failed.append(arg)
    if failed:
        sys.exit("Unprocessed: "+",".join(failed))
