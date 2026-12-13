"""RF-3D-02/03/04, RNF-02/03/05, SRS §7.2. Outer landscape in the local metre frame.

The optical layer and the elevation grid have independent sample spacings.
Only the boundary of the near survey is shared. No outer triangle may cross
the inner terrain or participate in tyre heights.
"""
from atlasgeo import CACHE, cv, np, load
import hashlib
from scipy.spatial import Delaunay

ROOT = CACHE/"atlas-distance"


def read(site):
    meta = load(ROOT/f"{site.id}.json")
    if meta["id"] != site.id or (meta["lat"],meta["lon"]) != (site.lat,site.lon):
        raise ValueError(f"{site.id} incorrect outer terrain origin")
    for ext, key in (("jpg","imageSha"),("f32","heightSha")):
        file = ROOT/f"{site.id}.{ext}"
        if hashlib.sha256(file.read_bytes()).hexdigest() != meta[key]:
            raise ValueError(f"{site.id} damaged {ext} landscape")
    return meta


def prepare(site, local):
    """Keep local photography up to the last 60–130 m of its outer extent."""
    m = read(site)
    origin = np.array([m["x"],m["z"]])
    n, size = m["width"],m["size"]
    rgb = cv.imread(str(ROOT/f"{site.id}.jpg"))
    if rgb is None or rgb.shape != (n,n,3):
        raise ValueError(f"{site.id} landscape dimensions")
    # Convert the north-up Mercator raster to the same local coordinates
    # as the track. The source and target sample at pixel centres.
    wgs = np.radians(site.geographic(origin+(np.arange(n)[:,None]+.5)*size/n))
    a,b,c,d = m["bbox"]
    u = (6378137*wgs[:,0]-a)/(c-a)
    v = (d-6378137*np.arcsinh(np.tan(wgs[:,1])))/(d-b)
    xx,zz = np.meshgrid((u*n-.5).astype("f4"),(v*n-.5).astype("f4"))
    rgb = cv.remap(rgb,xx,zz,cv.INTER_CUBIC,borderMode=cv.BORDER_REPLICATE)
    # Balance the outer mosaic against the flight with robust per-channel
    # statistics. Retain the actual land use and variability of the mosaic.
    uv = (site.origin-origin)/size
    span = site.size/size
    x,z = np.rint(uv*n).astype(int)
    width = round(span*n)
    if min(x,z) <= 0 or max(x,z)+width >= n:
        raise ValueError(f"{site.id} incomplete horizon coverage")
    crop = rgb[z:z+width,x:x+width]
    reference = cv.resize(local,(width,width),interpolation=cv.INTER_AREA)
    shift = np.median((reference.astype("f4")-crop).reshape(-1,3),axis=0)
    rgb = np.clip(rgb.astype("f4")+np.clip(shift,-18,36),0,255).astype("u1")
    if not cv.imwrite(str(site.path/"distance.png"),rgb,[cv.IMWRITE_PNG_COMPRESSION,1]):
        raise IOError(str(site.path))
    k = len(local)
    # Only resample narrow strips on the outside of the flight. Preserve
    # historical venue footprints even where the surrounding imagery is newer.
    edge = min(130.,site.size*.065)
    band = int(np.ceil(edge*k/site.size))
    for top,bottom,left,right in ((0,band,0,k),(k-band,k,0,k),(band,k-band,0,band),(band,k-band,k-band,k)):
        j,i = np.ogrid[top:bottom,left:right]
        px = ((i+.5)*(span*n/k)+uv[0]*n-.5).astype("f4")
        pz = ((j+.5)*(span*n/k)+uv[1]*n-.5).astype("f4")
        under = cv.remap(rgb,*np.broadcast_arrays(px,pz),cv.INTER_LINEAR)
        t = np.minimum(np.minimum(i,k-1-i),np.minimum(j,k-1-j)).astype("f4")/band
        weight = (t*t*(3-2*t))[:,:,None]
        part = local[top:bottom,left:right]
        part[:] = np.rint(part*weight + under*(1-weight)).astype("u1")
    return local


def geometry(site, meta, heights):
    origin = np.array([meta["x"],meta["z"]])
    n, size = meta["n"],meta["size"]
    step = size/(n-1)
    if heights.shape != (n,n) or not np.isfinite(heights).all():
        raise ValueError(f"{site.id} missing heights in outer DEM")
    def sample(xz):
        q = np.clip((xz-origin)/step,0,n-1)
        x,z = np.minimum(q.astype(int),n-2).T
        u,v = q[:,0]-x,q[:,1]-z
        return ((1-u)*heights[z,x] + u*heights[z,x+1])*(1-v) + ((1-u)*heights[z+1,x]+u*heights[z+1,x+1])*v
    # The outer edge of the inner triangulation can contain extra samples
    # from ponds or steep slopes. Use their actual vertex order and heights.
    centre = site.origin+site.size/2
    def outside(p):
        return np.max(np.abs(p-centre),axis=-1)-site.size/2
    rim = np.flatnonzero(np.abs(outside(site.ground.xz)) < 1.e-5)
    delta = site.ground.xz[rim]-centre
    rim = rim[np.argsort(np.arctan2(delta[:,1],delta[:,0]))]
    boundary = site.ground.xz[rim]
    border = site.ground.h[rim]
    gap = np.linalg.norm(np.roll(boundary,1,axis=0)-boundary,axis=1).max()
    # Full spacing close to the circuit. Farther away, preserve peaks and
    # valleys in addition to the coarser regular floor.
    j,i = np.mgrid[:n,:n]
    p = origin + np.stack((i,j),axis=2)*step
    relief = np.abs(heights-cv.GaussianBlur(heights,(5,5),.91))
    dist = outside(p)
    keep = (dist > max(1.,gap*.6)) & (((i%2==0)&(j%2==0)) | (dist < 420) | (relief > 3.2))
    from water.surface import distant_rims
    banks=distant_rims(site,outside,max(1.,gap*.6)) if getattr(site.ground,"basins",None) else []
    exterior=np.vstack([p[keep],banks]) if len(banks) else p[keep]
    xz = np.vstack([boundary,np.unique(exterior,axis=0)])
    tin = Delaunay(xz)
    triangles = tin.simplices[:,::-1]
    # Remove the inner cap. Verify the resulting hole shares every edge
    # with the detailed terrain, including the closing edge.
    triangles = triangles[outside(xz[triangles].mean(axis=1)) > 1.e-6]
    limit = len(boundary)
    pairs = triangles[:,[0,1,1,2,2,0]].reshape(-1,2)
    pairs = pairs[(pairs < limit).all(axis=1)]
    if len(pairs)!=limit or not np.all((pairs[:,1]-pairs[:,0])%limit==1):
        raise ValueError(f"{site.id} disconnected landscape edge")
    # Reconcile the two vertical datums along their common boundary. Blend
    # residual local mismatch over a few low-resolution DEM pixels.
    y = sample(xz)-site.site["heightBase"]
    dz = border-y[:limit]
    datum = float(np.median(dz))
    y += datum
    close = np.flatnonzero(outside(xz) < 4*step)
    from scipy.spatial import cKDTree
    distances, neighbours = cKDTree(boundary).query(xz[close],k=4)
    w = 1/(1+distances**2)
    corr = np.sum(w*(dz[neighbours]-datum),axis=1)/np.sum(w,axis=1)
    y[close] += corr*np.maximum(0,1-distances[:,0]/(4*step))**2
    for basin in getattr(site.ground,"basins",()):
        if not site.window.covers(basin.shape):
            basin.cut(xz[limit:],y[limit:])
    y[:limit] = border
    site.outer_terrain = (tin,y)
    uv = (xz-origin)/size
    if np.min(uv)<-1.e-7 or np.max(uv)>1.0000001:
        raise ValueError(f"{site.id} horizon does not cover the site")
    return np.column_stack((xz,y)),triangles,uv,dict(rimVertices=limit,extentM=size,
        textureStepM=round(size/meta["width"],3),heightStepM=step,
        datumOffsetM=round(datum,3),triangles=len(triangles),source=meta["source"])


def elevations(site,xz):
    """Sample exactly the two rendered TINs, including shared rim heights."""
    xz=np.asarray(xz,dtype="f8")
    interior=np.all((xz>=site.origin)&(xz<=site.origin+site.size),axis=1)
    out=np.empty(len(xz))
    if interior.any():
        out[interior]=site.height(xz[interior])
    if not interior.all():
        tin,y=site.outer_terrain
        points=xz[~interior]
        cell=tin.find_simplex(points)
        if (cell<0).any():
            raise ValueError(f"{site.id} outside landscape")
        k=tin.transform[cell]
        ab=np.einsum("ijk,ik->ij",k[:,:2],points-k[:,2])
        weights=np.column_stack([ab,1-ab.sum(axis=1)])
        out[~interior]=np.sum(y[tin.simplices[cell]]*weights,axis=1)
    return out


def build(site,layer,stats):
    from blender_mesh import create_object
    meta = read(site)
    heights = np.fromfile(ROOT/f"{site.id}.f32","<f4").reshape(meta["n"],meta["n"])
    coords,indices,uv,stats["landscape"] = geometry(site,meta,heights)
    return create_object(site,layer,"atlas-hills",coords,indices,uv=uv,image="distance.png",
                         shadow=False,smooth=True,group="road")
