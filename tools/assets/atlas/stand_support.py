"""SRS §7.2 RF-3D-02/03/04 RNF-02/03/05. Seating on measured terrain.

Solve on the actual terrain triangles and both triangles of every tread.
Seat geometry and the crowd profile use the same fitted front heights and
riser. No writes to the ground, its spatial index, or the racing surface.
"""
from atlasgeo import np, shp, polygons

CLEARANCE = .085
EMBED = .12


def outlines(site):
    """Deduplicate overlapping Overture outlines around the Foro Sol (Mexico)."""
    source = site.parts(("grandstand",))
    if site.id != 9:
        yield from source
        return
    parts = list(source)
    for f,p in parts:
        # The two small flanks run into the larger curved tier. Preserve that
        # tier continuously, reserving a little space for its rail and posts.
        # Neither the vector order nor the number of generated sectors is fixed.
        if f.get("source") == "Overture" and not f.get("front"):
            larger = [q for g,q in parts if g.get("source") == "Overture" and
                      q.area > p.area*1.8 and .20*p.area < p.intersection(q).area < .75*p.area]
            if larger:
                for part in polygons(p.difference(shp.union_all(larger).buffer(.4))):
                    yield f,part
                continue
        yield f,p


def _surface(site, front, rear):
    """Select only exported terrain faces near this sector, including long diagonals."""
    ground = site.ground
    if not hasattr(site,"_stand_terrain"):
        # Cache on the venue, never on a shared or persisted terrain object.
        ix = ground.triangles
        xz = ground.xz
        low = np.minimum(np.minimum(xz[ix[:,0]],xz[ix[:,1]]),xz[ix[:,2]])
        high = np.maximum(np.maximum(xz[ix[:,0]],xz[ix[:,1]]),xz[ix[:,2]])
        site._stand_terrain = (low,high)
    low,high = site._stand_terrain
    a = np.minimum(front.min(axis=0),rear.min(axis=0))
    b = np.maximum(front.max(axis=0),rear.max(axis=0))
    keep = (high[:,0]>=a[0]) & (high[:,1]>=a[1]) & (low[:,0]<=b[0]) & (low[:,1]<=b[1])
    ids = ground.triangles[keep]
    faces = np.concatenate((ground.xz[ids],ground.h[ids,None]),axis=2)
    shapes = shp.polygons(faces[:,:,:2])
    return faces,shapes,shp.STRtree(shapes)


def _treads(front,direct,w,pitch):
    """Match the two triangles, winding and capped ends in stands.generate."""
    v = np.diff(front,axis=0)
    count = np.maximum(w[1:],w[:-1])
    count = np.where(np.linalg.norm(v,axis=1)<.035,0,count)
    i = np.repeat(np.arange(len(count)),count)
    r = np.arange(len(i))-np.repeat(np.cumsum(count)-count,count)
    k = np.stack((i,i+1,i+1,i),axis=1)
    depth = np.minimum(w[k],r[:,None]+[0,0,1,1])*pitch
    points = front[k]+direct[k]*depth[:,:,None]
    reverse = v[i,0]*direct[i,1]-v[i,1]*direct[i,0]>0
    points[reverse] = points[reverse,::-1]
    k[reverse] = k[reverse,::-1]
    tri = [[0,1,2],[0,2,3]]
    xz = points[:,tri].reshape(-1,3,2)
    cols = k[:,tri].reshape(-1,3)
    rows = np.minimum(np.repeat(r,2)[:,None],w[cols]-1)
    span = np.repeat(i,2)
    a = xz[:,1]-xz[:,0]
    b = xz[:,2]-xz[:,0]
    ok = abs(a[:,0]*b[:,1]-a[:,1]*b[:,0])>1.e-7
    return xz[ok],cols[ok],rows[ok],span[ok]


def _weights(points,tri):
    a = tri[:,0,:2]
    b = tri[:,1,:2]-a
    c = tri[:,2,:2]-a
    d = points-a
    det = b[:,0]*c[:,1]-b[:,1]*c[:,0]
    u = (d[:,0]*c[:,1]-d[:,1]*c[:,0])/det
    v = (b[:,0]*d[:,1]-b[:,1]*d[:,0])/det
    return np.column_stack((1-u-v,u,v))


def _height(points,tri):
    return (_weights(points,tri)*tri[:,:,2]).sum(axis=1)


def _deficits(surface,treads,base,riser):
    # The difference between the deck and terrain is affine on each
    # intersection. Its extrema occur at the vertices, even when a narrow
    # ridge crosses one step between two otherwise clear support columns.
    faces,shapes,tree = surface
    xz,cols,rows,span = treads
    heights = base[cols]+rows*riser
    high = faces[:,:,2].max(axis=1)
    for start in range(0,len(xz),1024):
        deck = shp.polygons(xz[start:start+1024])
        j,k = tree.query(deck)
        relevant = high[k]+CLEARANCE > heights[j+start].min(axis=1)
        if not relevant.any():
            continue
        j,k = j[relevant],k[relevant]
        overlaps = shp.intersection(deck[j],shapes[k])
        p,ix = shp.get_coordinates(overlaps,return_index=True)
        if len(p)==0:
            continue
        t = j[ix]+start
        weight = _weights(p,xz[t])
        deficit = _height(p,faces[k[ix]])+CLEARANCE-(weight*heights[t]).sum(axis=1)
        mask = deficit>0
        if mask.any():
            level = (weight[mask]*rows[t[mask]]).sum(axis=1)
            yield span[t[mask]],deficit[mask],np.maximum(0,level)


def _bottom(surface,front,fg):
    faces,shapes,tree = surface
    segments = shp.linestrings(np.stack((front[:-1],front[1:]),axis=1))
    i,k = tree.query(segments)
    # A straight front panel can bridge a dip even with its two ends buried.
    cross = shp.intersection(segments[i],shapes[k])
    p,ix = shp.get_coordinates(cross,return_index=True)
    j = i[ix]
    v = front[j+1]-front[j]
    t = ((p-front[j])*v).sum(axis=1)/np.maximum(1.e-10,(v*v).sum(axis=1))
    gap = fg[j]*(1-t)+fg[j+1]*t-1.4+EMBED-_height(p,faces[k[ix]])
    drop = np.zeros(len(fg))
    np.maximum.at(drop,j,gap)
    np.maximum.at(drop,j+1,gap)
    return fg-drop


def _lift(front,span,need):
    lift = np.zeros(len(front))
    np.maximum.at(lift,span,need)
    np.maximum.at(lift,span+1,need)
    # A local crest must not make an abrupt kink along the front row.
    # Limit the *additional* grade, without levelling the surveyed grade.
    limit = .105*np.linalg.norm(np.diff(front,axis=0),axis=1)
    for i,d in enumerate(limit):
        lift[i+1] = max(lift[i+1],lift[i]-d)
    for i in range(len(limit)-1,-1,-1):
        lift[i] = max(lift[i],lift[i+1]-limit[i])
    return lift


def _ceiling(site,rear):
    """Keep spectators below the mapped balcony using landmarks.seating's clearances."""
    if not hasattr(site,"local"):
        return None
    import landmarks
    ceiling = np.full(len(rear),np.inf)
    for r in landmarks.records(site):
        if not r.get("aboveStand"):
            continue
        nearby = shp.distance(shp.points(rear),landmarks.plan(site,r)) <= 3.
        if nearby.any():
            height = landmarks.Detail(site,r,None).base+r["baseM"]
            clear = 3.45 if r["kind"]=="club" else 1.86
            ceiling[nearby] = np.minimum(ceiling[nearby],height-clear)
    return ceiling if np.any(np.isfinite(ceiling)) else None


def _balance(front,w,base,riser,ceiling,surface,treads,lift):
    """Resolve the lower terrain and upper balcony bounds together.

    Compute all potential contacts once at the lowest trial pitch. Increasing
    the pitch changes their deficits linearly, so the search is scalar.
    """
    low = max(.23,riser-.08)
    if low>=riser:
        return lift,riser
    constraints = list(_deficits(surface,treads,base,low))
    if constraints:
        span,need,level = (np.concatenate(values) for values in zip(*constraints))
    def trial(delta):
        add = _lift(front,span,need-level*delta) if constraints else np.zeros(len(base))
        excess = np.max(base+add+(w-1)*(low+delta)-ceiling)
        return add,excess
    a,b = 0.,riser-low
    best,minimum = trial(a)
    if minimum>0:
        # If both limits cannot be satisfied, never bury a seat to force it.
        original = np.max(base+lift+(w-1)*riser-ceiling)
        return (best,low) if minimum<original else (lift,riser)
    for _ in range(13):
        mid = (a+b)*.5
        change,excess = trial(mid)
        if excess<=0:
            a,best = mid,change
        else:
            b = mid
    return best,low+a


def fit(site,front,direct,w,pitch,base,fg,riser):
    """Return adjusted front level, foundation reference and uniform rise."""
    rear = front+direct*(pitch*w[:,None])
    surface = _surface(site,front,rear)
    foundation = _bottom(surface,front,fg)
    treads = _treads(front,direct,w,pitch)
    conflicts = list(_deficits(surface,treads,base,riser))
    if not conflicts:
        return base,foundation,riser
    span,need,level = (np.concatenate(values) for values in zip(*conflicts))
    lift = _lift(front,span,need)
    # On a long continuous bank share some of the lift with the risers.
    # Preserve the fixed sections of the two historic event stadiums.
    # The seat pitch, mapped edges and row counts always stay unchanged.
    if site.id not in (43,74) and np.median(lift)>.45 and w.max()>10:
        extra = min(.54-riser,.026,1.15/(w.max()-1),float(np.median(lift))/(w.max()-1))
        if extra>0:
            candidate = _lift(front,span,need-level*extra)
            if np.mean(candidate)<np.mean(lift)-.06:
                lift,riser = candidate,riser+extra
    ceiling = _ceiling(site,rear)
    if ceiling is not None and np.any(base+lift+(w-1)*riser>ceiling):
        lift,riser = _balance(front,w,base,riser,ceiling,surface,treads,lift)
    return base+lift,foundation,riser
