"""RF-SIM-12, RF-3D-02/03/04, RNF-05/07, SRS §7.2.

Independent vertical probes and 3D obstacle checks on the GLB triangles.
Coordinate order is east, south, height. All dimensions are metres.
"""
import numpy as np
import shapely as sh


ROAD = {"asphalt", "dirt", "kerb", "shoulder"}
PAVING = {"access", "sa-paddock", "lm-hardstand", "pit-lane"}
SUPPORT = ROAD | PAVING | {"terrain"}
PAINT = {"paint", "lane-markers", "lm-pit-stripe", "pit-paint"}
WALL = {"steel", "concrete", "wire", "rail", "hedge", "bank-retaining"}
SKIP = SUPPORT | PAINT | {"water"}


def spatial_index(faces):
    x, z = faces[:, :, 0], faces[:, :, 1]
    return sh.STRtree(sh.box(x.min(1), z.min(1), x.max(1), z.max(1)))


class Surface:
    def __init__(self, faces, spans):
        self.names, groups, labels = [], [], []
        for name, (a, b) in spans.items():
            if name in SUPPORT:
                groups.append(faces[a:b])
                labels.extend([len(self.names)] * (b-a))
                self.names.append(name)
        self.faces = np.concatenate(groups)
        self.labels = np.array(labels)
        self.tree = spatial_index(self.faces)

    def at(self, points, reference):
        """Barycentric height from actual horizontal triangles, without wall tops.

        Keep the visible upper surface unless several decks exist (3 m or
        more apart) and the simulator's reference is nearer the lower deck.
        """
        p, k = self.tree.query(sh.points(points))
        a, b, c = self.faces[k].transpose(1, 0, 2)
        u, v, r = b-a, c-a, points[p]-a[:, :2]
        det = u[:, 0]*v[:, 1] - u[:, 1]*v[:, 0]
        safe = np.where(abs(det) < 1e-10, 1, det)
        i = (r[:, 0]*v[:, 1]-r[:, 1]*v[:, 0])/safe
        j = (r[:, 1]*u[:, 0]-r[:, 0]*u[:, 1])/safe
        ok = (abs(det) >= 1e-10) & (i >= -1e-7) & (j >= -1e-7) & (i+j <= 1+1e-7)
        y = (a[:, 2]+i*u[:, 2]+j*v[:, 2])[ok]
        p, k = p[ok], k[ok]
        top = np.full(len(points), -np.inf)
        np.maximum.at(top, p, y)
        lower = np.full(len(points), -np.inf)
        low = top[p]-y >= 3
        np.maximum.at(lower, p[low], y[low])
        if "pit-lane" in self.names:
            lane = np.full(len(points), -np.inf)
            dedicated = self.labels[k] == self.names.index("pit-lane")
            np.maximum.at(lane, p[dedicated], y[dedicated])
            reference = np.where(np.isfinite(lane), lane, reference)
        other = abs(reference-lower) < abs(reference-top)
        top[other] = lower[other]
        valid = y == top[p]
        cover = np.full(len(points), "missing", dtype="<U20")
        cover[p[valid]] = np.asarray(self.names)[self.labels[k[valid]]]
        top[~np.isfinite(top)] = np.nan
        return top, cover, np.isfinite(lower)


def overlap(local, half):
    """Triangle vs. axis-aligned box in car coordinates.

    The separating axes are the three body axes, the face normal and
    the nine cross products of a triangle edge with a body axis.
    No projected polygon test can disambiguate a bridge from a barrier.
    """
    inside = ((local.min(1) <= half) & (local.max(1) >= -half)).all(1)
    if not inside.any():
        return inside
    q = local[inside]
    edge = q[:, (1, 2, 0)] - q
    normal = np.cross(edge[:, 0], edge[:, 1])
    ok = abs(np.einsum("ij,ij->i", q[:, 0], normal)) <= (abs(normal)*half).sum(1) + 1e-9
    for i, j in ((0, 1), (0, 2), (1, 2)):
        # The two endpoints of an edge have the same projection on
        # its perpendicular. Only the opposite vertex needs a second dot.
        ei, ej = edge[:, :, i], edge[:, :, j]
        d = q[:, :, i]*ej - q[:, :, j]*ei
        t = q[:, (2, 0, 1), i]*ej - q[:, (2, 0, 1), j]*ei
        radius = abs(ej)*half[i]+abs(ei)*half[j]+1e-9
        ok &= ((np.minimum(d, t) <= radius) & (np.maximum(d, t) >= -radius)).all(1)
    inside[inside] = ok
    return inside


def widths(poses, pit, car):
    """Minimum half-width on the track and garage sides of the route.

    Project all four extremities of the conservative envelope to the
    nearest local path segment, preserving yaw in the lane changes. Use
    tangent extensions at the ends (the road supports the overhang).
    """
    poly = np.array([[p["x"], p["y"]] for p in pit["path"]], float)
    keep = np.r_[True, np.linalg.norm(np.diff(poly, axis=0), axis=1) > 1e-8]
    poly = poly[keep]
    edge = np.diff(poly, axis=0)
    lengths = np.linalg.norm(edge, axis=1)
    assert lengths.min() > 0
    tangent = edge/lengths[:, None]
    along = np.r_[0, lengths.cumsum()]
    side = pit["side"]
    f = np.array([car["front"], car["front"], -car["rear"], -car["rear"]])
    r = np.array([1., -1., 1., -1.])*car["width"]*.5
    x, z, yaw = poses[:, 1:4].T
    c, s = np.cos(yaw), np.sin(yaw)
    X = x[:, None]+c[:, None]*f-s[:, None]*r
    Z = z[:, None]+s[:, None]*f+c[:, None]*r
    # Local station window excludes unrelated arms of a hairpin.
    lo = np.maximum(0, np.searchsorted(along, poses[:, 0]-8.)-1)
    hi = np.minimum(len(edge), np.searchsorted(along, poses[:, 0]+8.))
    best = np.full(X.shape, np.inf)
    across = np.zeros_like(X)
    for k in range(int((hi-lo).max())):
        j = np.minimum(lo+k, hi-1)
        u = X-poly[j, 0, None]
        v = Z-poly[j, 1, None]
        dx, dz = tangent[j, 0, None], tangent[j, 1, None]
        proj = u*dx+v*dz
        rem = np.where(j[:, None] == 0, 0., np.minimum(proj, 0.))
        rem += np.where(j[:, None] == len(edge)-1, 0., np.maximum(proj-lengths[j, None], 0.))
        norm = v*dx-u*dz
        d2 = norm*norm+rem*rem
        near = d2 < best
        best[near] = d2[near]
        across[near] = norm[near]
    offset = np.sign(across)*np.sqrt(best)*side
    assert np.isfinite(offset).all()
    return np.maximum(0., -offset.min(1)), np.maximum(0., offset.max(1))


def patch_check(poses, levels, axles, surface):
    """Check all four rendered hub elevations after the suspension limits."""
    ax = np.array([axles["front"]]*2+[axles["rear"]]*2)
    cross = np.array([-axles["frontHalf"], axles["frontHalf"], -axles["rearHalf"], axles["rearHalf"]])
    c, s = np.cos(poses[:, 3:4]), np.sin(poses[:, 3:4])
    x = poses[:, 1:2]+c*ax-s*cross
    z = poses[:, 2:3]+s*ax+c*cross
    y = levels[:, :1]
    deck, cover, split = surface.at(np.column_stack([x.ravel(), z.ravel()]), np.repeat(y, 4))
    predicted = y+np.sin(levels[:, 4:5])*ax+np.sin(levels[:, 5:6])*cross+levels[:, 6:10]
    deck = deck.reshape(-1, 4)
    return dict(x=x, z=z, deck=deck, rendered=predicted, error=predicted-deck,
                cover=cover.reshape(-1, 4), stacked=split.reshape(-1, 4))


def envelope(models):
    # Manager assets place the model origin on the rear axle, but the
    # centre of its axle pair on the simulated pose. Include all 11 LOD0s.
    front = max(-c["noseZ"] - c["wheelbaseM"]*.5 for c in models)
    rear = max(c["tailZ"] + c["wheelbaseM"]*.5 for c in models)
    width = max(c["widthM"] for c in models)
    high = max(c["heightM"] for c in models)
    return dict(front=front, rear=rear, width=width, high=high)


class Obstacles:
    def __init__(self, faces, spans, car):
        self.names, groups, labels = [], [], []
        for name, (a, b) in spans.items():
            if name in SKIP:
                continue
            groups.append(faces[a:b])
            labels.extend([len(self.names)] * (b-a))
            self.names.append(name)
        self.faces = np.concatenate(groups) if groups else np.empty((0, 3, 3))
        self.low = self.faces[:, :, 2].min(1)
        self.high = self.faces[:, :, 2].max(1)
        self.labels = np.array(labels, int)
        self.tree = spatial_index(self.faces)
        self.car = car

    def hits(self, poses, y, ground):
        """Return material bit masks per sample and type of interference.

        body: screening envelope. core: small box about the cockpit centre.
        seated: body on the exact deck, to catch barriers missed while
        suspended above or clipped below the visible ground.
        """
        front, rear = self.car["front"], self.car["rear"]
        shift = (front-rear)/2
        a, b, top = (front+rear)/2, self.car["width"]/2, self.car["high"]
        cos, sin = np.cos(poses[:, 3]), np.sin(poses[:, 3])
        x, z = poses[:, 1]+shift*cos, poses[:, 2]+shift*sin
        dx, dz = abs(cos)*a+abs(sin)*b, abs(sin)*a+abs(cos)*b
        p, k = self.tree.query(sh.box(x-dx, z-dz, x+dx, z+dz))
        masks = np.zeros((3, len(x)), np.uint64)
        assert len(self.names) < 64
        height = np.where(np.isfinite(ground), ground, y)
        valid = ((self.low[k] <= np.maximum(y[p], height[p])+top) &
                 (self.high[k] >= np.minimum(y[p], height[p])+.04))
        p, k = p[valid], k[valid]
        # Limit the temporary working set around dense pit buildings.
        for start in range(0, len(p), 65536):
            i, j = p[start:start+65536], k[start:start+65536]
            q = self.faces[j].copy()
            u, v = q[:, :, 0]-x[i, None], q[:, :, 1]-z[i, None]
            q[:, :, 0] = u*cos[i, None]+v*sin[i, None]
            q[:, :, 1] = v*cos[i, None]-u*sin[i, None]
            bits = np.uint64(1) << self.labels[j].astype(np.uint64)
            for band, level in ((0, y), (2, height)):
                q[:, :, 2] = self.faces[j, :, 2]-level[i, None]-(top+.04)/2
                hit = overlap(q, np.array([a, b, (top-.04)/2]))
                np.bitwise_or.at(masks[band], i[hit], bits[hit])
            candidate = masks[0, i] != 0
            if candidate.any():
                mid = q[candidate]
                mid[:, :, 0] += shift
                mid[:, :, 2] = self.faces[j[candidate], :, 2]-y[i[candidate], None]-.35
                cut = overlap(mid, np.array([.75, .22, .20]))
                np.bitwise_or.at(masks[1], i[candidate][cut], bits[candidate][cut])
        return dict(body=masks[0], core=masks[1], seated=masks[2])

    def materials(self, mask):
        return [s for k, s in enumerate(self.names) if int(mask) & (1 << k)]

    def select(self, names):
        return np.uint64(sum(1 << k for k, name in enumerate(self.names) if name in names))


def swept(poses, y, ground):
    """Check the interpolated sweep every 30 cm or 4° between frames."""
    delta = np.diff(poses, axis=0)
    delta[:, 3] = np.arctan2(np.sin(delta[:, 3]), np.cos(delta[:, 3]))
    step = np.maximum(np.linalg.norm(delta[:, 1:3], axis=1)/.30, abs(delta[:, 3])/np.radians(4))
    n = np.maximum(1, np.ceil(step).astype(int))
    if n.max(initial=0) == 1:
        return poses, y, ground
    first = np.r_[0, n.cumsum()]
    k = np.repeat(np.arange(len(n)), n)
    t = (np.arange(len(k))-first[k])/n[k]
    q = np.vstack([poses[k]+delta[k]*t[:, None], poses[-1]])
    q[:-1, 5] = poses[k, 5]

    def levels(values):
        return np.r_[values[k]+np.diff(values)[k]*t, values[-1]]

    return q, levels(y), levels(ground)
