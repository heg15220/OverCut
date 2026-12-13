"""SRS §7.2 RF-3D-02/03/04 RNF-05/07. Connected lakes, rivers and coasts.

A single sheet spans both terrain resolutions. The true polygon boundary,
not the square DEM boundary, drives the shallow-water and open surf bands.
Appearance is procedural. Water elevation and planimetry have independent
sources, precision and missing-data checks.
"""
from atlasgeo import CACHE, cv, load, math, np, polygons, shp
from scipy.spatial import cKDTree
from water.levels import Level


class Basin:
    def __init__(self,site,item,exclude):
        rings=item["rings"]
        shape=shp.Polygon(rings[0],rings[1:])
        self.kind=item["kind"]
        self.shore=shape.boundary
        self.level=Level(item["level"],site.site["heightBase"])
        self.shape=shape.difference(exclude) if shape.intersects(exclude) else shape
        self.inside=self.shape.intersection(site.window)
        self.tidal=self.kind=="ocean"
        self.surf=self.tidal and site.id in (4,28,105)
        shp.prepare(self.shape)
        shp.prepare(self.inside)

    def cut(self,xz,h):
        a,b,c,d=self.shape.bounds
        ix=np.flatnonzero((xz[:,0]>=a-.001)&(xz[:,0]<=c+.001)&
                          (xz[:,1]>=b-.001)&(xz[:,1]<=d+.001))
        if not len(ix):
            return
        k=ix[shp.intersects_xy(self.shape,xz[ix,0],xz[ix,1])]
        if len(k):
            h[k]=np.minimum(h[k],self.level(xz[k])-.18)


def basins(site):
    meta=load(CACHE/f"atlas-hydro/{site.id}.json")
    if meta["id"]!=site.id or not np.allclose(meta["origin"],[site.lon,site.lat],atol=1.e-7,rtol=0) or (
            not np.allclose(meta["near"],site.window.bounds,atol=.01,rtol=0)):
        raise ValueError(f"{site.id} incorrect hydrographic registration")
    protected=[site.reserved]
    if getattr(site,"pit",None):
        protected.append(site.pit.drive)
    if site.id==47:
        from venues import chicago
        protected.append(chicago.mask(site))
    exclude=shp.union_all(protected)
    values=[]
    for row in meta["bodies"]:
        if row.get("level") is None:
            continue
        basin=Basin(site,row,exclude)
        if basin.shape.area>=12:
            values.append(basin)
    return values


def local_rims(site,basins,step):
    return [p.segmentize(max(2*step,5)) for basin in basins for p in polygons(basin.inside)
            if p.area>3]


def distant_rims(site,outside,padding):
    rows=[]
    for b in site.ground.basins:
        if site.window.covers(b.shape):
            continue
        p=shp.get_coordinates(b.shape.simplify(1.7).segmentize(52.))
        rows.append(p[outside(p)>padding])
    if not rows:
        return np.empty((0,2))
    return np.unique(np.vstack(rows),axis=0)


def sheet(basin):
    # Shared constraints along isobands keep texture gradients off the
    # interior cuts made by a plain fan triangulation of a concave cove.
    shape=basin.shape
    limits=(3.5,12.,38.,88.) if basin.surf else (6.,34.) if basin.tidal else (2.,8.)
    parts=[]
    previous=shape
    for limit in limits:
        inner=shape.buffer(-limit,quad_segs=2)
        if inner.is_empty or inner.area<10:
            break
        parts.append(shp.difference(previous,inner,grid_size=.01))
        previous=inner
    parts.append(previous)
    # Subdivide wide reaches with varying elevations. Avoid spanning e.g.
    # both ends of an island with a single lifted water triangle.
    step=180. if basin.level.tree is not None else 0
    if step and shape.area>160000:
        a,b,c,d=shape.bounds
        x,z=np.meshgrid(np.arange(a,c,step),np.arange(b,d,step))
        boxes=shp.box(x,z,x+step,z+step).ravel()
        parts=[*parts[:-1],*shp.intersection(previous,boxes[shp.intersects(previous,boxes)])]
    triangles=[]
    for part in parts:
        if part.is_empty:
            continue
        # Earcut handles holes but makes long fans, so use a constrained
        # Delaunay triangulation here to interpolate along the local bank.
        cells=shp.constrained_delaunay_triangles(shp.set_precision(part,.01))
        coords=shp.get_coordinates(cells)
        if len(coords):
            triangles.append(coords.reshape(-1,4,2)[:,:3])
    if not triangles:
        return
    tri=np.concatenate(triangles)
    ab=tri[:,1]-tri[:,0]
    ac=tri[:,2]-tri[:,0]
    area=ab[:,0]*ac[:,1]-ab[:,1]*ac[:,0]
    if abs(np.abs(area).sum()/2-shape.area)>max(.3,.0005*shape.area,.012*shape.length):
        raise ValueError("Check island boundaries and water bands")
    tri[area>0]=tri[area>0,::-1]
    xy,index=np.unique(tri[np.abs(area)>1.e-5].reshape(-1,2),axis=0,return_inverse=True)
    return xy,index.ravel()


def tint(site,basin,xy):
    # Distances to actual island boundaries and the bank, independent of
    # the terrain cut. The outermost edge must not become a second beach.
    x,z=xy.T
    edge=shp.get_coordinates(basin.shore.segmentize(1.5))
    d=cKDTree(edge).query(xy)[0]
    outer=load(CACHE/f"atlas-distance/{site.id}.json")
    a,b,w=outer["x"],outer["z"],outer["size"]
    end=np.minimum.reduce([x-a,z-b,a+w-x,b+w-z])
    mix=np.clip(end/140,0,1)
    scale=np.sin(.0903*x+.12*z)+np.sin(.094*z-.1341*x)+np.cos(.025*x-.019*z)
    if basin.tidal:
        deep,shoal=[29,64,76],[58,110,110]
        clarity=np.exp(-d/28.)
    elif basin.kind=="river":
        deep,shoal=[43,75,79],[83,104,96]
        clarity=np.exp(-d/6.5)
    else:
        deep,shoal=[40,78,87],[89,113,102]
        clarity=np.exp(-d/4.5)
    color=np.array(deep)+np.multiply.outer(mix*clarity,np.subtract(shoal,deep))
    band=np.sin(.0101*x+.00917*z+.92*np.cos(.008*z))
    color*=1+(scale*.026+band*.072)[:,None]
    if basin.surf:
        # White water is a visual approximation of exposed breaker bands.
        # The bay side of Coronado and sheltered inlets are kept calm.
        strength=np.clip(.54+.17*scale,.06,.93)*np.exp(-d/7.8)*mix
        if site.id==4:
            strength*=np.clip((z-x*.3-200)/880,0,1)
        if site.id==105:
            strength*=np.clip(z/450,0,1)
        color+=strength[:,None]*(np.array([184,204,201])-color)
    return ((color/255+.055)/1.055)**2.4


def ripples(site):
    # White-centred, repeatable albedo modulation. Specular normals in
    # Blender and WebGL remain independent of this texture.
    n=512
    rng=np.random.default_rng(site.id+1171)
    v,u=np.mgrid[:n,:n].astype("f4")/n
    def noise(h,w,x,z):
        values=rng.standard_normal((h,w),dtype="f4")
        return cv.remap(values,x*w,z*h,cv.INTER_CUBIC,borderMode=cv.BORDER_WRAP)
    bend=noise(17,14,u,v)*.004+noise(4,4,u,v)*.017
    wave=noise(140,12,u,v+bend)+.56*noise(31,83,u+bend,v)
    gust=noise(13,15,u,v)
    white=np.clip(wave-1.6,0,2)*np.clip(.6+.25*gust,0,1)
    intensity=np.clip(228+wave*6.9+gust*4.5+white*19,150,255).astype("u1")
    if not cv.imwrite(str(site.path/"water.png"),cv.cvtColor(intensity,cv.COLOR_GRAY2BGR)):
        raise OSError("Water albedo")


def build(site,layer,stats):
    from blender_mesh import create_object
    coords,faces,colors,tex=[],[],[],[]
    offset=0
    for basin in site.ground.basins:
        mesh=sheet(basin)
        if mesh is None:
            continue
        xy,indices=mesh
        coords.append(np.column_stack([xy,basin.level(xy)]))
        faces.append(indices+offset)
        offset+=len(xy)
        colors.append(tint(site,basin,xy))
        tex.append(xy@np.array([[.8,-.6],[.6,.8]])/(86 if basin.tidal else 39))
    bs=site.ground.basins
    stats["hydrography"]=dict(bodies=len(bs),local=sum(not b.inside.is_empty for b in bs),
        marine=sum(b.tidal for b in bs),graded=sum(b.level.tree is not None for b in bs),
        areaM2=round(sum(b.shape.area for b in bs)),triangles=sum(len(f)//3 for f in faces))
    if not coords:
        return None
    ripples(site)
    return create_object(site,layer,"atlas-water",np.vstack(coords),np.concatenate(faces),
                         color=np.vstack(colors),uv=np.vstack(tex),image="water.png",
                         roughness=.21,shadow=False,repeat=True,group="road",smooth=True)
