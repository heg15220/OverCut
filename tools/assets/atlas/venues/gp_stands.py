"""RF-3D-03/04 §7.2. Event paddocks aligned to the Atlas starting grid."""
from atlasgeo import HERE, load, np, shp
from venues import east_pits as kit

# Frontage in the local grid (metres), setback, depth, sections, stalls/section,
# storeys above the garages, trim. Keep the existing central IFEMA hall.
PLANS = {
    153: (((-165,-75),(25,115)),18.5,14,2,6,1,"#b32540"),
    154: (((-116,156),),-20.5,23,4,9,2,"#26648c"),
    155: (((-200,128),),-23,22,4,10,2,"#c03e51"),
    156: (((-290,106),),26,20,4,10,2,"#c85b31"),
    157: (((-191,213),),25,25,4,10,2,"#813351"),
    160: (((-190,106),),-23,30,4,10,3,"#b3202c"),
}
# Area + (u,v) centroid identify the audited Overture features. The smaller
# returns in Baku and Singapore overlap the racing pit corridor during events.
REPLACE = {
    153: (),
    154: ((7115.20,20.4,-33.1),(57.70,155.1,-12.4)),
    155: ((7999.74,-30.2,-35.4),(260.64,153.4,-19.7)),
    156: ((14396.99,-91.5,53.5),),
    157: ((12165.10,9.,42.1),),
    160: ((447.82,-140.84,-43.14),(325.84,-131.44,-33.14),(196.04,-78.7,-39.36),(11085.55,-49.02,-41.66)),
}


def prepare(site):
    if site.id not in PLANS or hasattr(site,"gp_pits"):
        return
    f = site.frames[0]
    rot = np.array([[f[4],-f[3]],f[3:5]])
    drop = set()
    for feature,p in site.parts(("building",)):
        for area,u,v in REPLACE[site.id]:
            if abs(p.area-area)<.05 and p.centroid.distance(shp.Point(f[:2]+(u,v)@rot))<.2:
                drop.add(id(feature))
    if len(drop)!=len(REPLACE[site.id]):
        raise ValueError(f"{site.id}: review pit footprints after context update")
    site.context = dict(site.context,features=[f for f in site.context["features"] if id(f) not in drop])
    site.gp_pits = rot


def build(site,layer,stats,stands):
    if not hasattr(site,"gp_pits"):
        return []
    from blender_mesh import Batch
    from landmarks.geometry import Detail, WHITE, PEARL, IRON
    spans,v,depth,sections,count,floors,color = PLANS[site.id]
    kit._signs(site,color)
    materials = dict(
        mineral=Batch("pit-masonry",roughness=.84),
        painted=Batch("pit-panels",roughness=.58,metalness=.16),
        metal=Batch("pit-steel",roughness=.45,metalness=.45),
        glass=Batch("pit-glazing",roughness=.24,metalness=.31),
        doors=Batch("pit-shutters",image="garage.png",roughness=.62,metalness=.23),
        numbers=Batch("pit-signs",image="pit-numbers.png",roughness=.55))

    class Elevation(Detail):
        def __init__(self):
            self.site,self.m,self.base,self.accent = site,materials,0.,color
            self.center = site.frames[0,:2]+v*site.gp_pits[1]
            self.axis,self.side = site.gp_pits*np.sign(v)
            self.record = {"name":"GP pits"}

    g = Elevation()
    first = 1
    roof = 4.65+floors*4.05
    for start,end in spans:
        left = start if v>0 else -end
        step = (end-start)/sections
        for j in range(sections):
            a,b = left+step*j,left+step*(j+1)
            mid = (a+b)/2
            g.base = float(max(site.height([g.xy(x,.6) for x in (a,mid,b)])))
            kit._garage(g,a,b,count,step/count-.54,depth,4.65,first=first,doors=2 if step/count>9 else 1)
            first += count
            kit._suite(g,a+.24,b-.24,depth-1,4.65,roof,floors,1.04)
            g.rail((a+.18,.02),(b-.18,.02),4.65)
            g.box(mid,depth/2,step-.04,depth+1.5,roof,roof+.31,WHITE)
            if site.id in (155,157):
                # Roof terrace with a second, lightweight canopy.
                g.rail((a+.18,-.46),(b-.18,-.46),roof+.31)
                for x in np.linspace(a+.33,b-.33,count+1):
                    for z in (.8,7.8):
                        g.beam((x,z,roof+.31),(x,z,roof+3.46),.14,IRON)
                g.box(mid,4.1,step-.08,10,roof+3.46,roof+3.7,WHITE)
    if site.id==156:
        g.box(-62,39.8,16,24,g.floor(-62,39.8,16,24),roof,PEARL,"mineral")
        kit._suite(g,-108,-54,59,g.floor(-81,81.5,54,59),roof,3,52)
    if site.id==157:
        g.box(10,57.5,12,63,g.floor(10,57.5,12,63),6.3,PEARL,"mineral")
        g.box(10,57.5,12.5,63.4,6.3,6.57,WHITE)
    points = np.vstack([np.asarray(batch.verts)[:,:2] for batch in materials.values() if batch.verts])
    extent = shp.MultiPoint(points).convex_hull
    track,pit = extent.distance(site.track),extent.distance(site.pit.route)
    if extent.intersects(site.reserved) or pit<site.pit.half+.75:
        raise ValueError(f"{site.id} pit structure clearance {pit}, track {track}")
    stats["buildings"] += len(spans)
    stats["garages"] += len(spans)
    stats["gpPits"] = dict(
        sources=["https://en.wikipedia.org/wiki/Las_Vegas_Grand_Prix"] if site.id==160 else
            load(HERE/f"context/stands/{site.id}.json")["metadata"]["references"],
        frontM=sum(b-a for a,b in spans),modules=first-1,
        registration=site.site["revision"],trackAxisM=round(track,3),pitAxisM=round(pit,3),
        triangles=sum(len(batch.tris)//3 for batch in materials.values()),
        limitations="Overture envelopes simplified to stepped galleries. Madrid event wings, "
                    "stall layout, roofs, floor levels, numbering and finishes estimated.")
    return [batch.finish(site,layer) for batch in materials.values() if batch.verts]
