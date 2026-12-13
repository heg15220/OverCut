"""RF-3D-02/03 RNF-05/07 §7.2. Water level estimated on the local DEM.

Use interior samples rather than the top of a quay. A clean flat surface
stays flat. On broad reaches with a measured gradient, retain the robust
LOWESS profile in both horizontal directions instead of imposing one
elevation on an entire river. No depth or tide is inferred.
"""
from atlasgeo import np, math, shp, CACHE, load
from scipy.spatial import cKDTree


def interior(shape,x,z,step,h,base):
    a,b,c,d=shape.bounds
    if not np.isfinite(a):
        return np.empty((0,3))
    # For big rivers a systematic 18 m grid is enough for the water
    # surface. Small basins retain the full available sampling density.
    stride=max(1,int(math.sqrt(shape.area/6500)/step))
    i0,j0=max(0,math.ceil((a-x)/step)),max(0,math.ceil((b-z)/step))
    i1,j1=min(len(h),int((c-x)/step)+1),min(len(h),int((d-z)/step)+1)
    if i0>=i1 or j0>=j1:
        return np.empty((0,3))
    xs,zs=np.arange(i0,i1,stride),np.arange(j0,j1,stride)
    u,v=x+xs*step,z+zs*step
    shp.prepare(shape)
    rows,cols=np.nonzero(shp.contains_xy(shape,u,v[:,None]))
    return np.column_stack((u[cols],v[rows],h[zs[rows],xs[cols]]+base))


def lowess(measured,target,scale):
    """Robust local estimates at the controls, with a second pass that
    rejects anomalous returns such as a dock, mast or isolated pier."""
    d,k=cKDTree(measured[:,:2]).query(target,k=min(75,len(measured)))
    values=measured[k,2]
    w=1/(1+(d/scale)**2)**1.5
    med=np.median(values,axis=1,keepdims=True)
    band=np.maximum(.22,2.2*np.median(np.abs(values-med),axis=1,keepdims=True))
    w/=np.maximum(1,np.abs(values-med)/band)**2
    return (w*values).sum(1)/w.sum(1)


def profile(poly,kind,site,local,hills):
    # A setback removes most banks and the width of one raster cell.
    inset=min(33.,max(.45,poly.area/max(poly.length,1.)*.44))
    core=poly.buffer(-inset,quad_segs=2)
    if core.is_empty:
        core=poly
    m,grid=hills
    nearby=interior(core,site.x,site.z,site.size/(len(local)-1),local,site.site["heightBase"])
    far=interior(core,m["x"],m["z"],m["step"],grid,0) if not site.window.covers(poly) else np.empty((0,3))
    if len(far):
        x,z=far[:,:2].T
        far=far[~shp.contains_xy(site.window,x,z)]
    if not len(nearby) and site.window.covers(poly.representative_point()):
        # Last resort on a narrow pond. Never use a height measured at a
        # different body of water or silently substitute sea level.
        nearby=interior(poly,site.x,site.z,site.size/(len(local)-1),local,site.site["heightBase"])
    main=nearby if len(nearby)>=4 else far
    if len(main)<4:
        return None
    low,median,high=np.quantile(main[:,2],[.10,.42,.90])
    h=float(median)
    if kind=="ocean" and site.id==154:
        # OpenMapTiles labels the enclosed Caspian Sea as ocean. Confirm
        # the distinct vertical range in both DEMs before fitting a plane.
        if (len(nearby)<10 or len(far)<10 or not -31<h<-25
                or abs(float(np.median(far[:,2]))-h)>1):
            return None
    elif kind=="ocean":
        if abs(median)>2 and len(far)>=10:
            h=float(np.median(far[:,2]))
        if abs(h)>2:
            return None
    elif high-low>3.4 and poly.area/poly.length<9 and len(main)<40:
        return None
    # Relief in a broad mapped basin can indicate an empty quarry or
    # seasonal lake bed. A static sheet over that relief would be false.
    # A thin river may still change height over a measurable reach.
    if kind not in ("river","ocean") and poly.area/poly.length>28 and high-low>4.5:
        return None
    out=dict(datumM=round(h,3),support=[len(nearby),len(far)],
             spreadM=round(float(high-low),3))
    if kind=="ocean" or poly.area<5500:
        return out
    # Marine water is planar in this model. On inland water assess the
    # spread over the length of the reach, including its continuation
    # outside the detailed grid.
    points=np.vstack([nearby,far])
    if len(points)<32 or np.ptp(np.quantile(points[:,2],[.1,.9]))<.75:
        return out
    edge=95 if len(far)>2 else 42
    cells=np.floor(points[:,:2]/edge).astype("i4")
    _,inv,counts=np.unique(cells,axis=0,return_inverse=True,return_counts=True)
    inv=inv.ravel()
    control=np.array([np.bincount(inv,weights=col)/counts for col in points[:,:2].T]).T
    if len(control)<4:
        return out
    estimate=lowess(points,control,edge*.67)
    # Isolated rows of deck or canopy returns are not a water surface.
    # A sustained inclination is supported by adjacent cells on the reach.
    distance,indices=cKDTree(control).query(control,k=min(len(control),6))
    neighbours=indices[:,1:]
    trend=np.median(estimate[neighbours],axis=1)
    trusted=np.abs(estimate-trend)<.55+.004*distance[:,-1]
    if trusted.sum()<4:
        return out
    estimate=estimate[trusted]
    if np.ptp(np.quantile(estimate,[.1,.9]))<.45:
        return out
    a,b,c,d=poly.bounds
    if np.ptp(estimate)>max(3.,.008*max(c-a,d-b)):
        return None
    xyh=np.column_stack([control[trusted],estimate])
    out.update(controls=np.round(xyh,3).tolist(),spanM=edge)
    if not len(nearby):
        # A remote DEM at tens of metres per pixel cannot distinguish a
        # dam or a bridge from a steep jump in water level. In that case
        # retain the optical image instead of inventing a waterfall.
        xy=shp.get_coordinates(poly.exterior.segmentize(22.))
        dy=np.abs(np.diff(Level(out,0.)(xy)))
        run=np.maximum(np.linalg.norm(np.diff(xy,axis=0),axis=1),.2)
        if np.any(dy>.035*run):
            return None
    return out


class Level:
    def __init__(self,row,datum):
        self.base=row["datumM"]-datum
        self.tree=None
        if row.get("controls"):
            controls=np.asarray(row["controls"])
            self.tree=cKDTree(controls[:,:2])
            self.h=controls[:,2]-datum
            self.span=row["spanM"]

    def __call__(self,xz):
        if self.tree is None:
            return np.full(len(xz),self.base)
        d,k=self.tree.query(xz,k=min(len(self.h),22))
        # Smooth compact support at the edge of the neighbourhood avoids
        # snapping to another elevation as a control enters or leaves it.
        cut=d[:,-1:] if len(self.h)>22 else d[:,-1:]+3*self.span
        weight=(1-(d/np.maximum(cut,.01))**3)**3/(1+(d/self.span)**2)**1.4
        empty=weight.sum(axis=1)<1.e-10
        weight[empty]=1
        return (weight*self.h[k]).sum(1)/weight.sum(1)


def register(site,bodies):
    meta=load(CACHE/f"atlas-distance/{site.id}.json")
    grid=np.fromfile(CACHE/f"atlas-distance/{site.id}.f32","<f4").reshape((meta["n"],)*2)
    local=np.fromfile(site.path/"detail.f32","<f4")
    local.shape=(math.isqrt(len(local)),)*2
    for body in bodies:
        rings=body["rings"]
        p=shp.Polygon(rings[0],rings[1:])
        if not p.is_valid:
            raise ValueError(f"{site.id} invalid water polygon")
        body["level"]=profile(p,body["kind"],site,local,(meta,grid))
    return bodies
