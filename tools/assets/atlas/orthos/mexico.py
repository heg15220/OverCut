"""SRS §7.2 RF-3D-03. INEGI elevation sheet E14A39C3 for Ciudad de México.

The 2020 1.5 m GeoTIFFs have a '/lidar/' download URL but the agency metadata
specifies satellite photogrammetry. Compare against the actual 2011 5 m LiDAR
DTM without treating changes between the two acquisitions as measurement error.
"""
import argparse
import json
import zipfile

from lidar import ROOT, OUTPUT, NODATA, digest, cv2, np, Transformer, world
from surveys import CACHE, download, source
from terrain import sample, register
from elevations import elevation, georef, labels, publish, read_tif

BASE = ("https://www.inegi.org.mx/contenidos/productos/prod_serv/contenidos/"
        "espanol/bvinegi/productos/geografia/imagen_cartografica/1_10_000/lidar/")


def record(upc,folder,year):
    modern=year==2020
    return {"name":f"mx-{upc}.zip","url":BASE+folder+str(upc)+("_t.zip" if modern else "_as.zip"),
            "catalogue":"https://www.inegi.org.mx/app/biblioteca/ficha.html?upc="+str(upc),
            "date":str(year),"sourceSpacingM":1.5 if modern else 5,
            "sensor":"photogrammetry" if modern else "LiDAR"}


def historical(record,gx,gy):
    """The historic XYZ file is in ITRF92 with explicitly listed cell centres."""
    with zipfile.ZipFile(CACHE/record["name"]) as archive:
        raw=archive.read(next(n for n in archive.namelist() if n.lower().endswith(".xyz")))
    xyz=np.fromstring(raw,dtype=np.float64,sep=" ").reshape(-1,3)
    x,y,v=xyz.T
    i,j=(x-x.min())/5,(y.max()-y)/5
    if np.any((i!=np.rint(i))|(j!=np.rint(j))) or max(i.max(),j.max())>1800:
        raise ValueError("Unexpected INEGI XYZ spacing")
    data=np.full((int(j.max())+1,int(i.max())+1),NODATA,"f4")
    data[j.astype(int),i.astype(int)]=np.where((v>2000)&(v<2500),v,NODATA)
    return sample(data,x.min()-2.5,y.max()+2.5,5,gx,gy)


def build(acquire=False):
    meta=json.loads((ROOT/"atlas-ortho"/"9.json").read_bytes())
    spec=source(6369,"INEGI México – MDE fotogramétricos de terreno y superficie 1.5 m",
                "Fuente: INEGI, Modelos digitales de elevación E14A39C3, 2020, "
                "1.5 m, datos procesados. Contraste con LiDAR de 5 m de 2011",
                "Términos de Libre Uso de la Información del INEGI",
                "https://www.inegi.org.mx/app/geo2/elevacionesmex/",
                "https://www.inegi.org.mx/inegi/terminos.html")
    modern={"ground":record(889463846604,"1_5m/terreno/",2020),
            "surface":record(889463843221,"1_5m/Superficie/",2020)}
    old={"ground":record(702825771928,"Terreno_ASCII/",2011),
         "surface":record(702825771904,"",2011)}
    records=[*modern.values(),*old.values()]
    if acquire:
        download(records)
    for entry in records:
        entry.update(sha256=digest(CACHE/entry["name"]))
    spec.update(tiles=[modern],sourceSpacingM=1.5)
    x,z,n=meta["x"],meta["z"],round(meta["size"])
    gx,gy,error=world(9,x,z,n,Transformer.from_crs(4326,6369,always_xy=True,allow_ballpark=False))
    height=elevation([modern],gx,gy)
    path=CACHE/modern["ground"]["name"]
    (l,b,r,t),pitch,_=georef(path)
    if pitch!=1.5 or l>gx.min() or r<gx.max() or b>gy.min() or t<gy.max():
        raise ValueError("INEGI footprint changed")
    ground=sample(read_tif(path),l,t,pitch,gx,gy)
    if np.mean(height!=NODATA)<.98 or np.mean(ground!=NODATA)<.98:
        raise ValueError("Insufficient INEGI coverage")
    read_tif.cache_clear()
    gx,gy,_=world(9,x,z,n,Transformer.from_crs(4326,4487,always_xy=True,allow_ballpark=False))
    bare2011=historical(old["ground"],gx,gy)
    top2011=historical(old["surface"],gx,gy)
    valid=(bare2011!=NODATA)&(top2011!=NODATA)&(ground!=NODATA)&(height!=NODATA)
    datum=(ground-bare2011)[valid]
    diff=(height-(top2011-bare2011))[valid]
    spec.update(comparison={"tiles":old, "epsg":4487, "validFraction":round(float(valid.mean()),6),
                            "heightDeltaMedianM":round(float(np.median(diff)),3),
                            "terrainDeltaMedianM":round(float(np.median(datum)),3),
                            "terrainDeltaMadM":round(float(np.median(abs(datum-np.median(datum)))),3)})
    print("2011–2020",np.percentile(datum,[5,50,95]),np.percentile(diff,[5,50,95]),flush=True)
    publish(9,spec,meta,height,labels(9,x,z,height),error)
    register(9,json.loads((OUTPUT/"9.json").read_bytes()),ground,[modern["ground"]],error)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--acquire",action="store_true")
    build(parser.parse_args().acquire)
