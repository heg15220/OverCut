"""SRS §7.2 RF-3D-03. Resolve open elevation sheets against real catalogue extents.

One plan per site, no global resampling and no external SDK or credentials.
The same native sheet can be reused by both Nürburgring layouts. Where the
publisher supplies checksums, the downloader must verify them before use.
"""
import argparse
from functools import lru_cache
import hashlib
import json
import math
from pathlib import Path
import subprocess
import xml.etree.ElementTree as ET
import zipfile

from lidar import ROOT, SITES, Transformer

CACHE = ROOT / "atlas-ortho-elevation"
CACHE.mkdir(exist_ok=True)
DOCS = ROOT / "atlas-ortho-docs"
FRENCH = (1, 3, 26, 33)
IDS = (26, 28, 143, 36, 20, 1, 33, 94, 3, 70, 60, 52)
GERMAN = "Datenlizenz Deutschland – Namensnennung – Version 2.0"
GERMAN_TERMS = "https://www.govdata.de/dl-de/by-2-0"


def source(epsg, name, credit, license, url, terms):
    return {"epsg":epsg, "source":name, "credit":credit, "license":license, "url":url, "terms":terms}


def product(site):
    if site in FRENCH:
        return source(2154, "IGN France – LiDAR HD MNH 0.50 m",
                      "© IGN, LiDAR HD (MNH), données adaptées, Licence Ouverte 2.0",
                      "Licence Ouverte / Open Licence 2.0",
                      "https://cartes.gouv.fr/telechargement/IGNF_MNH-LIDAR-HD",
                      "https://www.etalab.gouv.fr/licence-ouverte-open-licence/")
    if site in (70,94):
        return source(25832, "LVermGeo Rheinland-Pfalz – DOM1 / DGM1",
                      "©GeoBasis-DE / LVermGeoRP (2026), dl-de/by-2-0, http://www.lvermgeo.rlp.de [Daten bearbeitet]",
                      GERMAN,"https://lvermgeo.rlp.de/geodaten-geoshop/open-data",GERMAN_TERMS)
    if site == 52:
        return source(25832, "LGL Baden-Württemberg – DOM1 / DGM025",
                      "LGL-BW (2026), dl-de/by-2-0, www.lgl-bw.de [Daten bearbeitet]",
                      GERMAN,"https://www.lgl-bw.de/Produkte/Open-Data/",GERMAN_TERMS)
    if site == 60:
        return source(32633, "Land Steiermark – Airborne Laserscanning, Oberflächen- und Geländehöhe 1 m",
                      "Datenquelle: Land Steiermark – data.steiermark.gv.at, ALS 1 m, bearbeitet", "CC BY 4.0",
                      "https://www.landesentwicklung.steiermark.at/cms/beitrag/12803182/143660187/",
                      "https://creativecommons.org/licenses/by/4.0/")
    if site == 28:
        return source(28992, "Actueel Hoogtebestand Nederland – DSM / DTM 0.50 m",
                      "Actueel Hoogtebestand Nederland (AHN), via PDOK, bewerkt", "CC0 1.0",
                      "https://www.pdok.nl/introductie/-/article/actueel-hoogtebestand-nederland-ahn",
                      "https://creativecommons.org/publicdomain/zero/1.0/")
    if site == 143:
        return source(31370, "Digitaal Hoogtemodel Vlaanderen II – DSM / DTM 1 m",
                      "Bron: Digitaal Vlaanderen, Digitaal Hoogtemodel Vlaanderen II, DSM en DTM raster 1 m, bewerkt",
                      "Modellicentie voor gratis hergebruik",
                      "https://www.vlaanderen.be/digitaal-vlaanderen/onze-diensten-en-platformen/digitaal-hoogtemodel-dhm/download-het-dhm-vlaanderen",
                      "https://www.vlaanderen.be/digitaal-vlaanderen/onze-diensten-en-platformen/open-data/voorwaarden-voor-het-hergebruik-van-overheidsinformatie/modellicentie-gratis-hergebruik")
    if site == 36:
        return source(25832, "LVermGeo Sachsen-Anhalt – DOM1 / DGM1",
                      "© GeoBasis-DE / LVermGeo LSA, 2026, dl-de/by-2-0, www.lvermgeo.sachsen-anhalt.de [Daten bearbeitet]",
                      GERMAN, "https://geodatenportal.sachsen-anhalt.de/gfds/de/gdp-open-data.html", GERMAN_TERMS)
    if site == 20:
        return source(25833, "GeoSN Sachsen – DOM1 / DGM1",
                      "Quelle: GeoSN, dl-de/by-2-0, Digitale Höhenmodelle Sachsen (2026) [Daten bearbeitet]",
                      GERMAN, "https://www.geodaten.sachsen.de/downloadbereich-digitale-hoehenmodelle-4851.html",GERMAN_TERMS)
    raise ValueError(f"No public survey for {site}")


def request(url, **extra):
    name = hashlib.sha256(url.encode()).hexdigest()[:24]
    extension = "zip" if url.lower().endswith(".zip") else "tif"
    return {"name":f"{name}.{extension}", "url":url, **extra}


def download(requests):
    missing = [obj for obj in requests if not (CACHE / obj["name"]).is_file() or obj.get("sha256")]
    if not missing:
        return
    subprocess.run(["node", str(Path(__file__).with_name("surveyTiles.mjs"))],
                   input=json.dumps(missing).encode(), check=True)


def extent(site, epsg):
    meta = json.loads((ROOT / "atlas-ortho" / f"{site}.json").read_bytes())
    # Orthophoto window already describes the physical rectangle including its offsets.
    bounds = Transformer.from_crs(3857,epsg,always_xy=True).transform_bounds(*meta["bbox"], densify_pts=21)
    return tuple((math.floor(b-2) if i<2 else math.ceil(b+2)) for i,b in enumerate(bounds))


def kilometres(bounds):
    west,south,east,north = bounds
    for i in range(math.floor(west/1000),math.ceil(east/1000)):
        for j in range(math.floor(south/1000),math.ceil(north/1000)):
            yield i,j


def catalogue(name, url):
    path = DOCS / name
    if not path.exists():
        path = CACHE / name
        download([{"url":url,"name":name}])
    return path


@lru_cache
def rlp(kind):
    url = f"https://geobasis-rlp.de/data/{kind}/current/meta4/{kind}_tif_07.meta4"
    index = catalogue("rp"+kind[:3].upper()+".xml",url)
    result = {}
    ns = "{urn:ietf:params:xml:ns:metalink}"
    for _,node in ET.iterparse(index, events=["end"]):
        if node.tag!=ns+"file":
            continue
        name=node.attrib["name"]
        if name.endswith(".tif"):
            _,zone,east,north,_,_,year=name.split("_")
            assert zone=="32"
            entry = request(node.findtext(ns+"url"),sha256=node.findtext(ns+"hash"),
                            size=int(node.findtext(ns+"size")), date=year[:4])
            result[int(east),int(north)] = entry
        node.clear()
    return result


def france(site, bounds, terrain=False):
    west,south,east,north = Transformer.from_crs(2154,4326,always_xy=True).transform_bounds(*bounds)
    url = ("https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&"
           "TYPENAMES=IGNF_LIDAR-HD_METADONNEE:metadata&OUTPUTFORMAT=application/json"
           f"&COUNT=1000&BBOX={west-.002:.6f},{south-.002:.6f},{east+.002:.6f},{north+.002:.6f},EPSG:4326")
    data = json.loads(catalogue(f"frMap{site}.json",url).read_bytes())
    look = {}
    for row in data["features"]:
        info = row["properties"]
        e,n = map(int, info["coordonnees_nw"].split("-"))
        field="url_mnt" if terrain else "url_mnh"
        if info.get(field):
            look[e,n-1]=request(info[field],date=info["date_fin_acquisition"][:10],
                                cloud=info.get("url_npl"), campaign=info["code_mission"],
                                pointCount=info.get("nombre_points"))
    return [{"ground" if terrain else "height":look[k]} for k in kilometres(bounds)]


def saxony(bounds):
    root = ("https://geodienste.sachsen.de/ags-relay/ArcGISServer/guest/arcgis/rest/services/"
            "geosn/rest_geosn_downloadlinks/MapServer")
    output = {}
    for key,index in [("surface",4),("ground",6)]:
        bbox = ",".join(map(str,bounds))
        url = (f"{root}/{index}/query?f=json&geometryType=esriGeometryEnvelope&geometry={bbox}"
               "&inSR=25833&outFields=*&returnGeometry=false")
        data = json.loads(catalogue(f"sax{index}.json",url).read_bytes())
        for row in data["features"]:
            info = row["attributes"]
            tile = info["Kachel"]
            west, south = int(tile[:3])*1000, int(tile[3:])*1000
            east, north = west+2000, south+2000
            if east<bounds[0] or north<bounds[1] or west>bounds[2] or south>bounds[3]:
                continue
            output.setdefault(info["Kachel"],{})[key]=request(info["Download"],date=info["Stand"])
    return list(output.values())


def baden(bounds):
    entries=json.loads((DOCS/"de52-inputs.json").read_bytes())
    wanted=set(kilometres(bounds))
    tiles={}
    for entry in entries:
        with zipfile.ZipFile(CACHE/entry["name"]) as archive:
            for member in archive.namelist():
                if not member.lower().endswith(".tif"):
                    continue
                name=Path(member).name
                kind,zone,i,j,_,_,year=name.split("_")
                key=int(i),int(j)
                if key not in wanted or zone!="32":
                    continue
                payload=archive.read(member)
                (CACHE/name).write_bytes(payload)
                dates=archive.read(member[:-4]+".csv").splitlines()[1].decode("latin-1").split(";")
                layer="ground" if kind=="dgm025" else "surface"
                tiles.setdefault(key,{})[layer]=dict(name=name,archive=entry["name"],url=entry["url"],
                                                     original=dates[1],date=dates[3] or year[:4])
    if set(tiles)!=wanted:
        raise ValueError("Missing BW sheets")
    return list(tiles.values())


def coverage(site, epsg, i, j):
    if site==28:
        base="https://service.pdok.nl/rws/ahn/wcs/v1_0"
        names=["dsm_05m","dtm_05m"]
        fmt,width,date="GEOTIFF",2000,None
    elif site==143:
        base="https://geo.api.vlaanderen.be/dhmv/wcs"
        names=["DHMVII_DSM_1m","DHMVII_DTM_1m"]
        fmt,width,date="GeoTIFF",1000,"2013–2015"
    elif site==60:
        base="https://gis.stmk.gv.at/arcgis/services/OGD/ALS{}information_1m_UTM33N/MapServer/WCSServer"
        names=["Hoehen","Gelaende"]
        fmt,width,date="GeoTIFF",1000,None
    elif site==36:
        base="https://geodatenportal.sachsen-anhalt.de/ows_WCS_ST_{}"
        names=["DOM1","DGM1"]
        fmt,width,date="GeoTIFF",1000,None
    else:
        raise ValueError(site)
    res={}
    for key,name in zip(("surface","ground"),names):
        layer = {"DOM1":"1","DGM1":"ST_DGM1", "Hoehen":"Oberflaechenhoehe_Gesamtmodell",
                 "Gelaende":"Gelaendehoehe_Gesamtmodell"}.get(name,name)
        box=f"{i*1000},{j*1000},{(i+1)*1000},{(j+1)*1000}"
        url=(base.format(name)+"?SERVICE=WCS&VERSION=1.0.0&REQUEST=GetCoverage"
             f"&COVERAGE={layer}&FORMAT={fmt}&CRS=EPSG:{epsg}&BBOX={box}&WIDTH={width}&HEIGHT={width}")
        res[key]=request(url,date=date)
    return res


def plan(site):
    info=product(site)
    bounds=extent(site,info["epsg"])
    if site in FRENCH:
        sheets=france(site,bounds)
    elif site in (70,94):
        sheets=[{"surface":rlp("dom1")[k],"ground":rlp("dgm1")[k]} for k in kilometres(bounds)]
    elif site==20:
        sheets=saxony(bounds)
    elif site==52:
        sheets=baden(bounds)
    else:
        sheets=[coverage(site,info["epsg"],*k) for k in kilometres(bounds)]
    if not sheets or any(set(row) not in ({"height"},{"surface","ground"}) for row in sheets):
        raise ValueError("incomplete product")
    return {"id":site,"bounds":bounds,"tiles":sheets,**info}


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sites",nargs="*",type=int)
    parser.add_argument("--acquire",action="store_true",help="retrieve selected public tiles")
    parser.add_argument("--terrain",action="store_true",help="retrieve the French 0.50 m MNT along with the MNH")
    args=parser.parse_args()
    for site in args.sites or (FRENCH if args.terrain else IDS):
        spec=plan(site)
        if args.terrain:
            if site not in FRENCH:
                raise ValueError("Other products include the terrain already")
            spec["tiles"]=france(site,spec["bounds"],terrain=True)
            spec["source"]="IGN France – LiDAR HD MNT 0.50 m"
        print(site, spec["bounds"],len(spec["tiles"]), "sheets", flush=True)
        if args.acquire:
            download([item for row in spec["tiles"] for item in row.values()])
            name=("ground" if args.terrain else "plan")+f"-{site}.json"
            (CACHE/name).write_text(json.dumps(spec,ensure_ascii=False),encoding="utf-8")
