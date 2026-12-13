"""SRS §7.2 RF-3D-03. Export DTM-only products and explicitly mark no above-ground data."""
import argparse
import json

from lidar import ROOT, OUTPUT, NODATA, digest, np
from surveys import CACHE, download, extent, kilometres, request, source
from terrain import regional, register


def emilia(site):
    bounds=extent(site,7791)
    spec=source(7791, "Regione Emilia-Romagna – DTM LiDAR 0.50 m",
                "Regione Emilia-Romagna, Settore Trasformazione Digitale, Sistemi Informativi e Data "
                "Governance, DTM RER "+("2022 e " if site==72 else "")+"2023–2024, rielaborazione",
                "CC BY 4.0", "https://geoportale.regione.emilia-romagna.it/approfondimenti/rer23_24",
                "https://creativecommons.org/licenses/by/4.0/")
    sheets=[]
    for year in (["2023_24","2022"] if site==72 else ["2023_24"]):
        for i,j in kilometres(bounds):
            bbox=f"{i*1000},{j*1000},{(i+1)*1000},{(j+1)*1000}"
            url=(f"https://servizigis.regione.emilia-romagna.it/wcs/dtmrer{year}"
                 "?SERVICE=WCS&VERSION=1.0.0&REQUEST=GetCoverage&COVERAGE=1&FORMAT=GeoTIFF"
                 f"&CRS=EPSG:7791&BBOX={bbox}&WIDTH=2000&HEIGHT=2000")
            sheets.append({"ground":request(url,date=year.replace("_","–"))})
    spec.update(id=site,bounds=bounds,tiles=sheets)
    return spec


def publish_ground(site,spec,ground,entries,error):
    base=json.loads((ROOT/"atlas-ortho"/f"{site}.json").read_bytes())
    info={k:base[k] for k in ("x","z","size")}
    n=round(info["size"])
    path=OUTPUT/f"{site}.f32"
    descriptor=OUTPUT/f"{site}.json"
    if descriptor.is_file() and not json.loads(descriptor.read_bytes()).get("groundOnly"):
        raise ValueError(f"{site} has surface measurements; do not overwrite")
    unknown=np.full((n,n),NODATA,"<f4")
    unknown.tofile(path)
    info.update(spec)
    info.update(id=site,n=n,spacingM=1,nodata=NODATA,observedFraction=0.,
                hasClasses=False,groundOnly=True,sha256=digest(path),
                date=sorted({e.get("date") for e in entries if e.get("date")}),
                urls=[r["url"] for r in entries])
    register(site,info,ground,entries,error)


def build(site,acquire=False):
    if site not in (23,72):
        raise ValueError(f"No DTM-only product configured for {site}")
    spec=emilia(site)
    if acquire:
        download([t["ground"] for t in spec["tiles"]])
        (CACHE/f"plan-{site}.json").write_text(json.dumps(spec,ensure_ascii=False),encoding="utf-8")
    base=json.loads((ROOT/"atlas-ortho"/f"{site}.json").read_bytes())
    ground,entries,error=regional(site,base["x"],base["z"],round(base["size"]))
    if np.any((ground!=NODATA)&((ground<2)|(ground>500))):
        raise ValueError(f"Unmarked voids or elevations outside plausible local range: {site}")
    publish_ground(site,spec,ground,entries,error)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--acquire",action="store_true")
    parser.add_argument("sites",nargs="*",type=int)
    args=parser.parse_args()
    for number in args.sites or [23,72]:
        build(number,args.acquire)
