"""RF-3D-02/03 RNF-02/03/05 §7.2. Batched district silhouettes.
Metric daylight facade finishes are original art direction. No inference
of tenant, use, occupancy, current lighting or individual window positions.
"""
from atlasgeo import CACHE, np, shp, cv, load, math
from distance import elevations


def read(site):
    obj=load(CACHE/f"atlas-skyline/{site.id}.json")
    if obj["id"]!=site.id or not np.allclose(obj["origin"],[site.lon,site.lat],atol=1.e-7,rtol=0):
        raise ValueError(f"{site.id} incorrect district")
    return obj["buildings"]


def footprint(row):
    return shp.Polygon(row["rings"][0],row["rings"][1:])


def clear_roofs(site,trees):
    if not trees:
        return trees
    rows=[footprint(r) for r in read(site)]
    if not rows:
        return trees
    xy=np.array([t[:2] for t in trees])
    blocked=shp.STRtree(rows).query(shp.points(xy),predicate="within")[0]
    keep=np.ones(len(xy),dtype=bool)
    keep[blocked]=False
    return [t for t,k in zip(trees,keep) if k]


def modules(high):
    # Repeating 8 x 8 storeys / bays with gasket reveal, a darker lintel,
    # reflections and vertical fluting. Align the UV at every roof edge.
    y,x=np.mgrid[:256,:256]
    u,v=x%32,y%32
    rng=np.random.default_rng(411 if high else 613)
    shade=rng.uniform(.78,1.08,(8,8))[y//32,x//32]
    reflected=np.sin(x*math.pi/64)*.053+.066*np.cos((y+x*.08)*math.pi/32)
    if high:
        base=np.full((256,256,3),(185.,196.,202.))
        glass=(u>1)&(u<31)&(v>3)&(v<29)
        base[(u<1)|(v==0)]=[72,76,80]
        base[(v==2)|(u==1)]=[230,232,231]
        tint=[128,158,181]
        shade*=(1-.20*(v<8)+.035*(v>19)-.17*(u%16==0))
    else:
        base=np.full((256,256,3),(232.,228.,220.))
        base[(v<2)|(u==0)]*=.88
        base[(v>=4)&(v<=24)&(u>=6)&(u<=25)]*=.64
        base[(v==24)&(u>3)&(u<28)]=[252,244,238]
        base[(v==25)&(u>3)&(u<28)]*=.67
        glass=(u>=7)&(u<=24)&(v>=5)&(v<23)
        tint=[96,120,133]
        shade*=(1-.24*(v<9)+.21*((u==15)|(v==12)))
    base[glass]=(np.array(tint)*(shade+reflected)[:,:,None])[glass]
    return np.clip(base[:,:,::-1]+rng.normal(0,2,(256,256,1)),0,255).astype("u1")


def fit(site,rows):
    """Anchor shells to the actual mesh. Reject suspended map fragments."""
    if not rows:
        return
    shapes=[footprint(r) for r in rows]
    if not all(p.is_valid and not p.is_empty for p in shapes):
        raise ValueError(f"{site.id} invalid building")
    index=shp.STRtree(shapes)
    # Include long wall midpoints, not just the two corners of a slab.
    boundaries=[shp.get_coordinates(p.boundary.segmentize(14)) for p in shapes]
    hs=elevations(site,np.vstack(boundaries))
    heights=np.split(hs,np.cumsum(list(map(len,boundaries)))[:-1])
    supports={}
    for i in sorted(range(len(rows)),key=lambda i:rows[i]["base"]):
        row=rows[i]
        h,b=row["height"],row["base"]
        q=shapes[i]
        y=heights[i]
        floor=float(np.min(y))-.40
        datum=float(np.median(y))
        if np.ptp(y)>max(6.,min(17.,h)) or np.max(y)>datum+h-.25:
            continue
        if b:
            # Segmented towers have multiple parts. The upper course must
            # share a real, sufficiently high roof with a retained part.
            lower=[j for j in index.query(q,predicate="intersects") if j in supports and
                   rows[j]["height"]>=b-.05 and q.intersection(shapes[j]).area>.035*q.area]
            if not lower:
                continue
            j=max(lower,key=lambda k:q.intersection(shapes[k]).area)
            datum=supports[j]
            floor=datum+b-.04
        if floor>=datum+h:
            raise ValueError(f"{site.id} inverted facade")
        supports[i]=datum
        yield row,q,floor,datum+h


def build(site,layer,stats):
    from blender_mesh import Batch
    from architecture import pigment
    rows=read(site)
    low=Batch("district",image="district.png",repeat=True,roughness=.83,shadow=False)
    high=Batch("towers",image="towers.png",repeat=True,roughness=.43,metalness=.17,shadow=False)
    roofs=Batch("roofline",roughness=.84,shadow=False)
    data=dict(candidates=len(rows),volumes=0,map=0,surface=0,estimate=0,peakM=0)
    wall_colours=("#c39e84","#bfab92","#e4e0d9","#b9aba6","#c0c5c7","#e8e4d7","#c7b499")
    tower_colours=("#899399","#eaf5fa","#d4d7d4","#b5c5d3","#cbbbaa","#eee9e1")
    roof_colours=("#827d72","#888986","#a6a6a0","#706f6b","#b2b1ad","#ccccca")
    for row,q,base,top in fit(site,rows):
        height=row["height"]
        data["volumes"]+=1
        data[row["source"]]+=1
        data["peakM"]=max(data["peakM"],height)
        seed=abs(round(q.bounds[0]*193+q.bounds[1]*977+height*97))
        tower=height>=25 and q.area>24 and (height>=70 or seed%4!=0)
        palette=tower_colours if tower else wall_colours
        wall=pigment(row["colour"],palette[seed%len(palette)])
        shed=(q.area>1050 and height<11) or q.area<24
        floors=max(1,round((height-row["base"])/(3.65 if tower else 3.25)))
        v=(top-base)*floors/(height-row["base"])/8
        roof=roof_colours[(seed//23)%len(roof_colours)]
        roofs.roof(q,top,roof)
        for ring in [q.exterior,*q.interiors]:
            outer=np.asarray(ring.coords)
            for a,b in zip(outer,outer[1:]):
                if shed:
                    roofs.face(a,b,base,top,wall)
                else:
                    u=max(1,round(math.dist(a,b)/(2.55 if tower else 3.55)))/8
                    (high if tower else low).face(a,b,base,top,wall,uv=[(0,v),(0,0),(u,0),(u,v)])
    for batch,file,glass in ((low,"district.png",False),(high,"towers.png",True)):
        if batch.verts and not cv.imwrite(str(site.path/file),modules(glass)):
            raise OSError(file)
    batches=(low,high,roofs)
    data["triangles"]=sum(len(batch.tris)//3 for batch in batches)
    stats["district"]=data
    return [b.finish(site,layer) for b in batches if b.verts]
