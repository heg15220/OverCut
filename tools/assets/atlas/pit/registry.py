"""RF-SIM-12 RF-3D-02/03 RNF-05/07 §7.2. Register a service path in track metres.

An XZ lane in the selected variant has to cross the race clock once.
Station zero is the first point in the race lap, not a feature centroid.
Site registrations use the same local datum as the Blender road.
"""
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from atlasgeo import HERE, STAGE, LineString, load, math, np, shp, Venue, selection, save
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
from pit import photo

WAYS = load(HERE/"pit/ways.json")


def length(xz):
    return np.r_[0., np.linalg.norm(np.diff(xz, axis=0), axis=1).cumsum()]


def interpolate(x, xp, a):
    return np.stack([np.interp(x, xp, col) for col in a.T], axis=-1)


def unit(x):
    return x / np.maximum(1e-8, np.linalg.norm(x, axis=-1, keepdims=True))


def normal(xz):
    d = unit(np.diff(xz, axis=0))
    u = unit(np.vstack((d[0], d[:-1]+d[1:], d[-1])))
    return np.column_stack((-u[:, 1], u[:, 0]))


def sample(xz, step=1.):
    s = length(xz)
    return interpolate(np.linspace(0, s[-1], 1+math.ceil(s[-1]/step)), s, xz)


def ease(t):
    k = np.clip(t, 0, 1)
    return k*k*(3-2*k)


class Road:
    def __init__(self, site):
        self.site = site
        self.f = site.frames
        self.xy = site.frames[:, :2]
        self.s = length(self.xy)
        self.total = self.s[-1]
        self.kd = cKDTree(self.xy[:-1])
        self.half = site.width/2
        self.inside = 1 if self.xy[:-1,0]@self.xy[1:,1] > self.xy[:-1,1]@self.xy[1:,0] else -1

    def project(self, xy):
        """Project onto both incident segments, including the lap seam."""
        _, idx = self.kd.query(xy)
        def closest(i):
            v = self.xy[i+1]-self.xy[i]
            p = xy-self.xy[i]
            t = np.clip((p*v).sum(axis=1)/np.maximum(1e-8,(v*v).sum(axis=1)),0,1)
            dist = self.s[i]+t*(self.s[i+1]-self.s[i])
            w = p-t[:,None]*v
            signed = (w*(self.f[i,3:5]+t[:,None]*(self.f[i+1,3:5]-self.f[i,3:5]))).sum(axis=1)
            return np.column_stack((dist,signed,(w*w).sum(axis=1)))
        a, b = closest(idx), closest((idx-1)%(len(self.f)-1))
        best = np.where(a[:,2:] < b[:,2:],a,b)
        return best[:,0], best[:,1]

    def position(self, s, lateral):
        f = interpolate(np.asarray(s)%self.total, self.s, self.f[:, :5])
        return f[..., :2]+unit(f[..., 3:5])*np.asarray(lateral)[...,None]

    def signed(self, s):
        return (s+self.total/2)%self.total-self.total/2


def surveyed_lane(road, record):
    """Measured service road, with both ends led onto the racing surface."""
    side = record["side"]
    way = sample(np.asarray(record["points"], dtype=float))
    for r in (1, -1):
        pts = way[::r].copy()
        s, lat = road.project(pts)
        depth = lat*side-road.site.half_at(pts)+1.3     # beyond 1.3 m inside the paint
        first = int(np.argmax(depth > .05))
        pts, s, gap = pts[first:], s[first:], max(.05, float(depth[first]))
        run = max(9., min(130., gap*6))
        at = road.signed(s[0])-r*run
        t = np.linspace(0, 1, 2+math.ceil(run))[:-1]
        base = road.position(at+r*run*t, 0.)
        n = road.position(at+r*run*t, 1.)-base
        off = road.site.half_at(base)-1.3+gap*ease(t)
        way = np.vstack((base+n*(side*off)[:, None], pts))[::r].copy()
    q = sample(way)
    h = gaussian_filter1d(q, 2.4, axis=0, mode="nearest")
    d = length(q)
    return q+(h-q)*ease(np.minimum(d, d[-1]-d)/8)[:, None], side


def surveyed_frontage(q, line, record):
    """First and last garage as metres along the lane from the timing line."""
    g = np.asarray(record["garages"])
    a, b = sorted(float(length(q)[cKDTree(q).query(p)[1]]) for p in g)
    return a-line, b-line


def join_end(road, lane, side, incoming):
    """Connect a mapped route ending in the apron to the racing edge.

    Drive the original coordinates wherever they extend to the edge. For
    observations ending short, use a tangent continuous link entirely in
    the merge zone. Work in reverse order for the exit.
    """
    r = 1 if incoming else -1
    pts = lane[::r].copy()
    s, lat = road.project(pts)
    along = road.signed(s)
    offset = lat*side
    edge = road.half-1.3
    span = length(pts)
    # First actual separation from the surface, allowing for a mapping
    # offset of the centreline. Avoid folding over a different turn.
    useful = (offset > edge+.4) & (span < span[-1]*.75)
    if not useful.any():
        raise ValueError(f"{road.site.id} lane does not reach the road edge")
    at = int(np.argmax(useful))
    first = max(0, at-1)
    origin = along[first]
    gap = offset[first]-edge
    if gap > .65:
        origin -= r*min(130.,max(17.,abs(gap)*2.65))
    # The outside tyres of a long-wheelbase car clear the transition
    # to steep oval banking before the inside pair. Cross that break of
    # slope at a shallow angle, then recover the mapped service road.
    tilt = abs(np.interp(s[first],road.s,road.f[:,5]))
    if tilt>.37 and road.site.site["kind"] in ("oval","trioval"):
        limit = (span<span[-1]*.32)&(offset>road.half+3.6)
        if limit.any():
            apex = int(np.argmax(limit))
            anchor = along[apex]
            separation = offset[apex]-edge
            run = min(road.total*.466+r*anchor,max(64.,separation*11.2))
            if run>34 and span[-1]-span[apex]>4:
                origin = anchor-r*run
                t = np.linspace(0,1,1+math.ceil(run))
                # Match a modest transverse velocity at the join but
                # never reverse the approach even at a tight oval bend.
                rate = np.clip((offset[apex+4]-offset[apex])/4,0,1.9*separation/run)
                move = separation*ease(t)-rate*run*t*t*(1-t)
                piece = road.position(origin+r*run*t,side*(edge+move))
                return np.vstack((piece[:-1],pts[apex:]))[::r].copy()
    # Keep both the pit entry and exit on the correct lap for the engine.
    # Summit Point rejoins the broad straight before the timing station.
    # Include the final approach along the same side of the main surface.
    origin = -r*min(.466*road.total, max(23., -origin*r))
    target = road.position(origin,side*edge)
    direct = np.linalg.norm(target-pts[first])
    if direct < 2:
        pts = pts[first:]
        pts[0] = target
    else:
        pos = max(first, min(len(pts)-4, first+2))
        end = pts[pos]
        distance = np.linalg.norm(end-target)
        n = max(3,math.ceil(distance))
        t = np.arange(n)[:,None]/n
        a = unit(road.position(origin+r,side*edge)-target)*distance
        b = unit(pts[min(len(pts)-1,pos+6)]-end)*distance
        link = target + ease(t)*(end-target) + t*(1-t)*((1-t)*a-t*b)
        pts = np.vstack((link,pts[pos:]))
    # Match the tangent on the last metres. Without this, snapping one
    # centreline sample to the edge gives an artificial yaw impulse.
    d = length(pts)
    m = d < 13
    at, _ = road.project(pts[m])
    on_road = road.position(at, side*edge)
    pts[m] = on_road + ease(d[m]/13)[:,None]*(pts[m]-on_road)
    return pts[::r].copy()


def centreline(road, record):
    i = road.site.id
    way = sample(np.asarray(record["points"],dtype=float))
    s, lat = road.project(way)
    near = np.linalg.norm(way-road.xy[0], axis=1).argmin()
    side = 1 if lat[near] > 0 else -1
    if road.site.site["kind"] in ("oval","trioval") and side != road.inside:
        raise ValueError(f"{i} oval pit is outside the perimeter")
    if i in (83,102):
        # Continuous infield roads. Select the portion around the front
        # straight. Approach and departure are estimated from the apron.
        ring = way[:-1]
        way = np.roll(ring,len(ring)//2-near,axis=0)
        s, lat = road.project(way)
        way = way[np.abs(road.signed(s))<road.total*.255]
    if i==120:
        # Phoenix's access starts before the opposite half of the lap.
        # The game transitions from the speedway on the apron leading in.
        way = way[road.signed(s)>-road.total*.4]
        s, lat = road.project(way)
        first = np.flatnonzero((road.signed(s)<-road.total*.32))[0]
        way = way[first:]
    if i==146:
        # Pre-2018 Phoenix. The old timing line is on a different straight.
        along = road.signed(s)
        way = way[:np.flatnonzero(along > road.total*.34)[0]]
    if i == 140:
        # The lane ends 99 m before the start. Continue along the painted
        # edge until lap zero, without cutting the inside of the banking.
        idx = np.flatnonzero(s > road.total-120)[0]
        along = road.signed(s[idx])
        tail = np.arange(along, 33.)
        edge = road.position(tail, side*(road.half-1.3))
        edge += (way[idx]-edge[0])*(1-ease((tail-along)/16))[:,None]
        way = np.vstack((way[:idx], edge))
    if i == 130:
        # At the demolished oval the rear apron is narrower than the
        # simulation width. Set the working centre inside the infield.
        displacement = np.maximum(0, road.half+2.2-side*lat)
        displacement *= ease((length(way)[-1]-length(way))/24)
        way += normal(way)*(side*displacement[:,None])
    way = join_end(road, way, side, True)
    if i != 140:
        way = join_end(road, way, side, False)
    q = sample(way)
    # Suppress digitisation corners and retain the original branch centre.
    # Keep the contact with the racing line fixed at both ends.
    h = gaussian_filter1d(q,2.4,axis=0,mode="nearest")
    d = length(q)
    q += (h-q)*ease(np.minimum(d,d[-1]-d)/8)[:,None]
    # The mapped line can follow either lane or the foot of the pit wall.
    # Station limits, taper length and signed displacement towards garages.
    # Preserve the measured tie-ins. These corrections fit the service strip
    # to the inner edges of the structures surveyed in the same scene.
    frontage = {
        1: [(196,279,26,.95)],
        9: [(6,91,23,-.83)],
        20: [(365,594,50,-.94)],
        26: [(100,580,55,-.75)],
        28: [(84,166,35,-.52)],
        37: [(463,567,42,.95)],
        60: [(660,800,50,.72)],
        66: [(360,460,40,.90)],
        70: [(95,270,42,1.08)],
        71: [(561,690,49,1.41)],   # scoring pylon
        73: [(258,504,30,-1.7)],   # TC2000 garage threshold and tower
        78: [(211,458,68,1.13)],
        87: [(166,475,48,1.48)],
        94: [(446,828,72,-1.56)],
        106: [(38,670,73,2.13)],
        114: [(408,820,94,3.10)],  # service road, infield side of concrete
        151: [(24,132,40,-3.92)],
    }
    for a,b,width,delta in frontage.get(i,[]):
        shift = delta*ease((d-a)/width)*ease((b-d)/width)
        q += normal(q)*side*shift[:,None]
    return q, side


def apron(road):
    """No defensible permanent lane. Use the existing inside shoulder.

    Keep the station range adequate for a row of separate stalls even on
    short dirt ovals. This is a game service area, not mapped pit geometry.
    """
    side = road.inside
    span = min(175, max(112,road.total*.085),road.total*.427)
    s = np.linspace(-span, span, 1+math.ceil(2*span))
    blend = ease((span-np.abs(s))/min(span*.27,32))
    if road.site.id == 49:
        # Keep the apron on the McCoy crest and out of the return leg at
        # Calamity Corner. The Land Rush start is in a separate field.
        s = np.arange(-50., 111.)
        blend = ease(np.minimum(s+50, 110-s)/21.6)
    # The Coliseum uses the strip behind its inner precast blocks. In the
    # exhibition hall the temporary lane passes inside the ring of tyres.
    outside = {43:12.35, 74:13.8}.get(road.site.id,road.half+2.25)
    offset = road.half-1.3 + blend*(outside-road.half+1.3)
    return road.position(s,side*offset), side


def stalls(road, q, side, mapped):
    """A continuous usable section parallel to the pit buildings, in metres."""
    dist = length(q)
    total = dist[-1]
    lap, offset = road.project(q)
    zero = np.where(np.diff(lap)<-road.total*.5)[0]
    if len(zero)!=1:
        raise ValueError(f"{road.site.id} {len(zero)} timing crossings")
    k = int(zero[0])
    line = dist[k]+(dist[k+1]-dist[k])*(road.total-lap[k])/(road.total-lap[k]+lap[k+1])
    # Select a low-curvature run centred by default on the timing line.
    # Distance along the box row can span lap zero.
    normals = normal(q)
    t = np.stack((road.f[:,4],-road.f[:,3]), axis=1)
    crossed = np.abs((normals*interpolate(lap,road.s,t)).sum(axis=1))
    bend = np.linalg.norm(np.gradient(normals,dist,axis=0),axis=1)
    valid = (dist>18)&(dist<total-18)&(offset*side>road.half+1.)&(crossed<.43)&(bend<.014)
    best = None
    if mapped:
        runs = np.flatnonzero(np.diff(np.r_[False,valid,False])).reshape(-1,2)
        for start,end in runs:
            a,b = dist[start],dist[end-1]
            score = min(380,b-a) - max(0,a-line,line-b)*.7
            if best is None or score>best[0]:
                best = (score,a,b)
    if best and best[0]>25:
        capacity = np.clip(best[2]-best[1]-10, 78., 365.)
        mid = (best[2]+best[1])/2
    else:
        capacity = np.clip(total*.48, 78., 265.)
        mid = line
    pad = min(28.,max(14.,.5*(total-78.)))
    capacity = min(capacity,total-2*pad)
    mid = np.clip(mid,pad+.5*capacity,total-pad-.5*capacity)
    a, b = mid-.5*capacity, mid+.5*capacity
    if road.site.id == 130:
        a, b = dist[-1]*.32, dist[-1]*.75
    if min(line,total-line)<3 or b-a<60:
        raise ValueError(f"{road.site.id} too little space for boxes ({line:.1f}/{total:.1f}, {b-a:.1f})")
    return line,a,b


def active_source(site):
    if site.surveyed is not None:
        import measured
        return measured.pit_record(site)
    if site.id == 67:
        # The short 6A connection has no documented hot pit. Run the
        # provisional lane over the 2025 hardstand on the inside. The
        # garage area on the opposite side serves the full 1.1 mi route.
        if site.site["revision"]!="6fd8d1ff932ca787":
            raise ValueError("Check connector and apron at Firebird West")
        uv=np.array([[-145,-17],[-133,-16],[-116,-16.2],[-107,-16.9],
                     [-74,-16.8],[-29,-16.8],[5,-17.5],[21,-16.9],
                     [35,-14],[50,-8.6],[64,-1.7],[77,8.5],[95,28],[116,57]])
        basis=np.array([[-.549820016,-.835283156],[.835283156,-.549820016]])
        points=uv@basis+[25.09,73.12]
        return dict(revision=site.site["revision"],sources=["USDA NAIP az_m_3311141_SW_12_060_20250607"],
                    points=points.tolist(),frontageM=(-95,17),provisional=True)
    if site.id != 47:
        return photo.record(site) or WAYS.get(str(site.id))
    # Chicago: temporary pits on the west side of Columbus Drive. The
    # centre is between the working strip and the fast lane. The published
    # event diagram locates the ends, the 2025 NAIP image locates the street.
    uv = np.array([[-265,7.8],[-259,12.3],[-231,13.45],[-202,13.25],[-110,11.9],
                   [-43,10.98],[0,10.45],[93,10.45],[145,10.53],[187,10.98],
                   [212,11.24],[238,9.65],[256,6.2]])
    f = site.frames[0]
    points = uv @ np.array([[f[4],-f[3]], f[3:5]]) + f[:2]
    return dict(revision=site.site["revision"],sources=["NASCAR Chicago 2025",site.ortho["source"]],
                points=points.tolist())


def register(site):
    if not site.site["closed"]:
        return
    road = Road(site)
    record = active_source(site)
    if record and site.site["revision"]!=record["revision"]:
        raise ValueError(f"{site.id} registration is from an older lap")
    mapped = record is not None
    q, side = (surveyed_lane(road,record) if mapped and record.get("measured") else
               centreline(road,record) if mapped else apron(road))
    q = np.round(sample(q,2.),2)
    d = length(q)
    if not LineString(q).is_simple or np.diff(d).min()<.15:
        raise ValueError(f"{site.id} folded service lane")
    line,start,end = stalls(road,q,side,mapped)
    # Approximate frontages read against the ortho, permanent doors or
    # event map. Stations in metres relative to the registration line.
    frontages = {
        1: (-243, 93), 3: (-85, 220), 5: (-274, 72), 6: (-194, -10),
        7: (-197, 61), 8: (-170, 82), 9: (-56, 222), 13: (-347, -179),
        16: (-101, 2), 18: (-358, -28), 20: (-199, 1), 21: (-266, 73),
        23: (-49, 142), 24: (-192, 40), 26: (-218, 102), 28: (78, 244),
        29: (-176, 88), 30: (-237, 36), 33: (-166, 9), 37: (-75, 79),
        38: (-313, -9), 40: (-146, 54), 41: (-198, -35), 47: (-202, 162),
        # At Hungaroring the main frontage ends at the timing stripe.
        # Leave space for the release before the projecting booth at +6.2 m.
        48: (-107, 171), 52: (31, 218), 53: (-268, -12), 60: (-149, 131),
        66: (-304, 42), 72: (-182, 136), 75: (-123, 173), 78: (-155, -19),
        73: (-55,111), 81: (-311, 29), 87: (-167, 130), 93: (-290, 20), 94: (21, 303),
        # At Interlagos the Overture footprint wraps around the bend.
        # The bays on the aerial stop before the downhill exit.
        95: (-12, 242), 98: (-112, 213), 99: (-225, -19), 105: (-309, -62),
        106: (-244, 94), 109: (-195, 141), 110: (-191, 61), 116: (145, 322),
        118: (-79, 87), 122: (-4, 125), 124: (-258, 46), 138: (-99, 32),
        140: (-385, -165), 143: (29, 218),
    }
    limits = (record or {}).get("frontageM",frontages.get(site.id))
    if (record or {}).get("garages"):
        limits = surveyed_frontage(q,line,record)
    if limits:
        start, end = line+limits[0], line+limits[1]
    if start<12 or end>d[-1]-12 or end-start<78:
        raise ValueError(f"{site.id} invalid frontage {start:.1f}..{end:.1f} m")
    return dict(id=site.id,revision=site.site["revision"],sources=record["sources"] if mapped else [],
                kind="survey" if mapped and not record.get("provisional") else "apron",
                side=int(side),points=q.tolist(),
                lengthM=round(d[-1],3),lineM=round(line,3),boxStartM=round(start,3),boxEndM=round(end,3))


def clear_service(site,trees):
    """High returns can be the top of a barrier, an awning or equipment.
    Do not turn these into trunks through a service road, even when the
    height was sampled from a laser raster. Conserve tagged point trees.
    """
    row = register(site)
    if not trees or not row:
        return trees
    corridor=LineString(row["points"]).buffer(3.76 if row["kind"]=="survey" else 3.1)
    shp.prepare(corridor)
    x,z=np.array([t[:2] for t in trees]).T
    remove=shp.intersects_xy(corridor,x,z)
    from pit import service
    return service.trees(row,[t for t,hit in zip(trees,remove) if not hit or t[7] not in ("grove","crown")])


def batch(ids):
    result = {}
    for i in ids:
        if i==55:
            continue
        try:
            site=Venue(i,False)
            answer=register(site)
            result[i]=answer
        except (ValueError,IndexError) as err:
            print("REVIEW",i,str(err))
    save(STAGE/"qa"/"pit-lanes.json",result)
    print("ready",len(result),"mapped",sum(s["kind"]=="survey" for s in result.values()))
    if len(result)!=len(set(ids)-{55}):
        raise SystemExit(1)


if __name__ == "__main__":
    batch(selection(sys.argv[1:]))
