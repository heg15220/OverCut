"""RF-3D-02/03/04 RNF-05/07 §7.2. Register the middle and far city.
OpenMapTiles groups many unrelated houses into one feature. Keep each
ring set and its setbacks. Only join crossing fragments on a tile seam.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))

from atlasgeo import CACHE, Venue, np, load, save, shp, polygons, selection, math
from scipy.spatial import cKDTree
from water.hydrography import CREDIT
from collections import defaultdict

ROOT=CACHE/"atlas-skyline"


def extract(tiles,window,track):
    candidates=[]
    crossing=defaultdict(list)
    tree=cKDTree(track)
    for tile in tiles:
        ax,az,bx,bz=tile["rect"]
        rect=shp.box(ax,az,bx,bz)
        shapes=tile["shapes"]
        if not shapes or not window.intersects(rect):
            continue
        d,_=tree.query([r[3][0][0] for r in shapes])
        for (h,b,colour,rings),dist in zip(shapes,d):
            # Account for the longest dimension of the building when
            # eliminating small, distant houses before polygon operations.
            if dist>1800 and h<=10:
                xx,zz=zip(*rings[0])
                if (max(xx)-min(xx))*(max(zz)-min(zz))<1250:
                    continue
            if len(rings[0])<4:
                continue
            p=shp.Polygon(rings[0],[r for r in rings[1:] if len(r)>=4])
            if not p.is_valid:
                p=shp.make_valid(p)
            a,c,x,z=p.bounds
            if a<=ax or c<=az or x>=bx or z>=bz:
                crossing[h,b,colour].append(shp.intersection(p,rect,grid_size=.01))
            elif window.covers(p):
                candidates.extend((q,h,b,colour) for q in polygons(p))
    for (h,b,colour),bits in crossing.items():
        for q in polygons(shp.union_all(bits,grid_size=.01)):
            if window.covers(q):
                candidates.append((q,h,b,colour))
    return candidates


def retain(site,rows,extended):
    if not rows:
        return []
    # The near survey resolves stands, landmarks and pit structures before
    # this step. It has independent Overture and municipal observations.
    near=[p for f,p in site.parts(("building","canopy","grandstand")) if p.area>=3]
    water=load(CACHE/f"atlas-hydro/{site.id}.json")["bodies"]
    hydro=[shp.Polygon(p["rings"][0],p["rings"][1:]) for p in water if p.get("level")]
    occupied=shp.STRtree(near)
    shores=shp.STRtree(hydro)
    def overlaps(p,idx,others,frac):
        return any(p.intersection(others[j]).area>frac*p.area for j in idx.query(p,predicate="intersects"))
    index=cKDTree(site.frames[:,:2])
    d,_=index.query(shp.get_coordinates(shp.centroid([p for p,*_ in rows])))
    possible=[]
    for i,((p,h,b,col),dist) in enumerate(zip(rows,d)):
        area=p.area
        if dist<330 or area<(3 if h>=60 else 28 if h>=14 else 52):
            continue
        if h<=10 and ((dist>1000 and area<150) or (dist>1650 and area<1900) or dist>2850):
            continue
        if dist>2500 and h<dist*.006 and area<4000:
            continue
        # Angular extent, with priority for roofs visible above the block.
        score=(max(4,h)**.86)*(max(20,area)**.20)/(dist**1.15)
        possible.append((-score,i))
    # Resolve ground heights where we actually have a cloud. The OMT
    # default of 5 m is an estimate, never counted as a surveyed facade.
    limit=1950 if extended else 820
    budget=38000 if extended else 16500
    result=[]
    for _,i in sorted(possible):
        p,h,b,col=rows[i]
        if (d[i]<620 or p.area>3000) and (site.track.distance(p)<340 or overlaps(p,occupied,near,.035)):
            continue
        if overlaps(p,shores,hydro,.16):
            continue
        source="map" if h!=5 else "estimate"
        if b==0 and h<=15 and site.window.covers(p) and site.lidar.present and not site.lidar.indoor:
            observed=site.lidar.structure(p,"district")
            if observed and (h==5 or .72*h<observed<1.38*h):
                h=observed
                source="surface"
        if source=="estimate":
            h=4.2 if p.area<150 else 5.2 if p.area<520 else 7.4
        if h-b<.7:
            continue
        simplified=p.simplify(min(2.2,max(.36,d[i]*.00074)),preserve_topology=True)
        outer=shp.Polygon(simplified.exterior,[r for r in simplified.interiors if shp.Polygon(r).area>24])
        q=shp.set_precision(outer,.01)
        if q.is_empty or q.geom_type!="Polygon" or q.area<p.area*.68 or q.area>p.area*1.35:
            q=p
        if (d[i]<640 or p.area>2900) and site.track.distance(q)<338:
            continue
        if q.area/q.length<.23 or q.length>2500:
            continue
        q=shp.orient_polygons(q)
        rings=[np.round(np.array(r.coords)[:-1],2).tolist() for r in (q.exterior,*q.interiors)]
        cost=3*sum(map(len,rings))-2+2*(len(rings)-1)
        if cost>budget:
            continue
        result.append(dict(rings=rings,height=h,base=b,source=source,colour=col))
        budget-=cost
        if len(result)>=limit or budget<10:
            break
    return result


def chart(site):
    source=load(ROOT/f"raw/{site.id}.json")
    if source["id"]!=site.id or not np.allclose(source["origin"],[site.lon,site.lat],atol=1.e-7,rtol=0):
        raise ValueError(f"{site.id} incorrect district origin")
    meta=load(CACHE/f"atlas-distance/{site.id}.json")
    a,b,w=meta["x"],meta["z"],meta["size"]
    radius=min(w,max(site.size,source["span"]))/2
    centre=np.array([a+w/2,b+w/2])
    window=shp.box(*(centre-radius+.10),*(centre+radius-.10))
    tiles=source["tiles"]
    if site.id==116:
        # Keep the old paddock, not the current residential estate.
        if tiles:
            raise ValueError("Modern footprints at historic Oran Park")
    elif not shp.union_all([shp.box(*t["rect"]) for t in tiles]).covers(window):
        raise ValueError(f"{site.id} incomplete district coverage")
    buildings=retain(site,extract(tiles,window,site.frames[:,:2]),bool(source["span"]))
    return dict(id=site.id,origin=source["origin"],extent=list(window.bounds),
        tiles=[{k:t[k] for k in ("z","x","y","sha256")} for t in tiles],
        source="https://tiles.openfreemap.org/planet",credit=CREDIT,
        license="https://opendatacommons.org/licenses/odbl/1-0/",buildings=buildings)


if __name__=="__main__":
    for i in selection(sys.argv[1:]):
        item=chart(Venue(i))
        save(ROOT/f"{i}.json",item)
        print("DISTRICT",i,len(item["buildings"]),max([p["height"] for p in item["buildings"]] or [0]),flush=True)
