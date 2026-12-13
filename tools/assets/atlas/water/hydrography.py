"""RF-3D-02/03 RNF-05/07 SRS §7.2. Register hydrography against both DEMs.

The z14 survey covers the entire inner grid. Retain islands and subtract
the tile buffer before union. Farther away only continue mapped water,
never extrapolate a shoreline from the shape of the elevation window.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))

from atlasgeo import CACHE, Venue, np, load, save, shp, polygons, selection

ROOT=CACHE/"atlas-hydro"
CREDIT="OpenFreeMap © OpenMapTiles, data © OpenStreetMap contributors (ODbL 1.0)"
KINDS=("ocean","river","lake","pond","dock","reservoir","canal","basin")


def combine(geoms):
    return shp.union_all(geoms,grid_size=.01) if geoms else shp.Polygon()


def band(tiles,zoom,frame):
    water=[]
    classes={}
    windows=[]
    for tile in tiles:
        if tile["z"]!=zoom:
            continue
        rect=shp.box(*tile["rect"])
        windows.append(rect)
        clip=rect.intersection(frame)
        if clip.area==0:
            continue
        for kind,rings in tile["shapes"]:
            if kind not in KINDS or not rings or len(rings[0])<4:
                continue
            p=shp.Polygon(rings[0],[r for r in rings[1:] if len(r)>=4])
            if not p.is_valid:
                p=shp.make_valid(p)
            if p.area<=10 or not clip.intersects(p):
                continue
            for part in polygons(shp.intersection(p,clip,grid_size=.01)):
                if part.area<=.1:
                    continue
                water.append(part)
                classes.setdefault(kind,[]).append(part)
    if frame.envelope.difference(combine(windows).buffer(.02)).area>1:
        raise ValueError(f"Incomplete tile coverage at z{zoom}")
    return combine(water),classes


def chart(site):
    source=load(ROOT/f"raw/{site.id}.json")
    if source["id"]!=site.id or not np.allclose(source["origin"],[site.lon,site.lat],atol=1.e-7,rtol=0):
        raise ValueError("Wrong hydrographic origin")
    outer=load(CACHE/f"atlas-distance/{site.id}.json")
    a,b,w=outer["x"],outer["z"],outer["size"]
    full=shp.box(a,b,a+w,b+w)
    near=site.window
    detailed,types=band(source["tiles"],14,near)
    horizon,far=band(source["tiles"],12,full)
    for k,p in far.items():
        types.setdefault(k,[]).extend(p)
    # Recent drainage in the replacement housing estate does not belong
    # to the old Oran Park. The local historical controls take precedence.
    if site.id==116:
        detailed=combine([p for f,p in site.parts(("water",))])
    shapes=combine([detailed,shp.difference(horizon,near,grid_size=.01)])
    parts=[]
    index={k:shp.STRtree(v) for k,v in types.items()}
    for p in polygons(shapes):
        if p.area<15:
            continue
        local=p.intersects(near) and p.intersection(near).area>=12
        if not local and p.area<100000:
            continue
        # These are map classes, not inferred ocean salinity or a depth.
        kind="lake"
        for k in KINDS:
            if k not in index:
                continue
            hits=index[k].query(p,predicate="intersects")
            if len(hits) and any(p.intersection(types[k][j]).area>.5 for j in hits):
                kind=k
                break
        if not local and p.area/p.length<8 and kind!="ocean":
            continue
        precision=.42 if local else 2.8
        shape=shp.set_precision(p.simplify(precision),.01)
        for q in polygons(shape):
            if q.area<12:
                continue
            rings=[np.round(np.array(r.coords)[:-1],2).tolist() for r in [q.exterior,*q.interiors]]
            parts.append(dict(kind=kind,areaM2=round(q.area,2),rings=rings))
    parts.sort(key=lambda t:(-t["areaM2"],t["kind"]))
    from water.levels import register
    register(site,parts)
    tiles=[{k:t[k] for k in ("z","x","y","sha256")} for t in source["tiles"]]
    return dict(id=site.id,origin=source["origin"],near=list(near.bounds),extent=list(full.bounds),
                tiles=tiles,source="https://tiles.openfreemap.org/planet",credit=CREDIT,
                license="https://opendatacommons.org/licenses/odbl/1-0/",bodies=parts)


if __name__=="__main__":
    for i in selection(sys.argv[1:]):
        item=chart(Venue(i,False))
        save(ROOT/f"{i}.json",item)
        print("WATER",i,len(item["bodies"]),round(sum(x["areaM2"] for x in item["bodies"])),flush=True)
