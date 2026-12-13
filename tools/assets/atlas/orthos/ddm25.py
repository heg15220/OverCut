"""RF-3D-02/03 RNF-05/07 SRS §7.2. Bare-earth heights for Hungaroring.

Open national 25 m product. The tile is PixelIsPoint, not PixelIsArea.
Use its true cell centres and a single vertical datum for track and terrain.
"""
import argparse
import hashlib
import io
import json
from urllib.request import Request, urlopen
from zipfile import ZipFile

from lidar import ROOT, Transformer, digest, np, world
from PIL import Image

SOURCE = "Lechner Knowledge Center · DDM25"
URL = "https://inspire.lechnerkozpont.hu/inspire/atom/data/ddm/out_25m.zip"
META = ("https://inspire.lechnerkozpont.hu/geonetwork/srv/eng/csw?"
        "service=CSW&request=GetRecordById&version=2.0.2&outputSchema=http://www.isotc211.org/2005/gmd"
        "&elementSetName=full&id=ddm25md-8def1182-149f-49fd-b0b0-3ce27cc2601e")
SHA = "8040a3b2ba124d499fbc01bf861eac096025cb8cbb018088c0919dab0a4c46f5"
TILE = "65-2_ddm25"
CACHE = ROOT/"atlas-ortho-docs"
ARCHIVE = CACHE/"hu25-official.zip"
OUTPUT = ROOT/"atlas-elevation/local"


def read_tile(acquire=False):
    if not ARCHIVE.exists() and acquire:
        CACHE.mkdir(parents=True, exist_ok=True)
        request = Request(URL, headers={"User-Agent":"OverCut-geographic-catalogue/2.0"})
        temp = ARCHIVE.with_suffix(".part")
        with urlopen(request, timeout=120) as stream, temp.open("wb") as target:
            while chunk := stream.read(1024 * 1024):
                if target.tell()+len(chunk) > 372436382:
                    raise ValueError("Check updated DDM25 release")
                target.write(chunk)
        if digest(temp) != SHA:
            raise ValueError("DDM25 transfer changed or incomplete")
        temp.replace(ARCHIVE)
    if digest(ARCHIVE) != SHA:
        raise ValueError("Unknown edition of DDM25")
    with ZipFile(ARCHIVE) as z:
        tile = z.read(TILE+".tif")
        tfw = [float(v) for v in z.read(TILE+".tfw").splitlines()]
    with Image.open(io.BytesIO(tile)) as im:
        tags = im.tag_v2
        keys = tags[34735]
        geo = {keys[k]:keys[k+3] for k in range(4,len(keys),4) if keys[k+1]==0}
        if (im.size != (960,640) or geo.get(1025)!=2 or geo.get(3072)!=23700
                or tfw != [25,0,0,-25,648010,255990] or tags[33550][:2] != (25,25)
                or tags[33922][3:5] != tuple(tfw[-2:])):
            raise ValueError("DDM25 projection, grid origin or tile changed")
        return np.asarray(im, dtype=np.float64), hashlib.sha256(tile).hexdigest()


def sample(points, east, north):
    u, v = (east-648010)/25, (255990-north)/25
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    if i.min()<0 or j.min()<0 or i.max()+1>=points.shape[1] or j.max()+1>=points.shape[0]:
        raise ValueError("Grid outside DEM")
    a, b = u-i, v-j
    neighbours = (points[j,i], points[j,i+1], points[j+1,i], points[j+1,i+1])
    if not all(np.isfinite(p).all() and p.min()>0 and p.max()<1000 for p in neighbours):
        raise ValueError("Invalid DDM25 neighbours")
    nw, ne, sw, se = neighbours
    return ((1-a)*nw+a*ne)*(1-b)+((1-a)*sw+a*se)*b


def prepare(acquire=False):
    heights, tile_sha = read_tile(acquire)
    info = json.loads((ROOT/"atlas-ortho/53.json").read_bytes())
    # One native pixel of padding around the 2160 m terrain window.
    x, z = info["x"]-25, info["z"]-25
    size, pitch = info["size"] + 50, 5
    n = round(size/pitch)
    if n*pitch!=size or size!=2210:
        raise ValueError("Check local terrain extent")
    trans = Transformer.from_crs(4326,23700,always_xy=True,allow_ballpark=False)
    east, north, error = world(53,x,z,n,trans,pitch=pitch)
    result = sample(heights,east,north).astype("<f4")
    OUTPUT.mkdir(exist_ok=True,parents=True)
    data = OUTPUT/"53.dem"
    result.tofile(data)
    meta = dict(id=53, source=SOURCE, sourceSpacingM=25, n=n, x=x, z=z, size=size, heightBase=0,
                sha256=digest(data), reprojectionResidualM=round(error,6), crs="EPSG:23700",
                inputs=[dict(url=URL,sha256=SHA,tile=TILE+".tif",tileSha256=tile_sha)],
                credit="© Lechner Knowledge Center. DDM25, cropped and reprojected by OverCut",
                license="CC BY 4.0", terms="https://creativecommons.org/licenses/by/4.0/",
                url="https://data.lechnerkozpont.hu/adatkor/ingyenes-domborzatmodell-25m",
                urls=[META, URL], dateAccessed="2026-12-13")
    (OUTPUT/"53.json").write_text(json.dumps(meta,ensure_ascii=False,indent=2)+"\n", encoding="utf-8")
    print("DDM25", n, result.min(), result.max(), meta["sha256"])


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--acquire", action="store_true")
    prepare(cli.parse_args().acquire)
