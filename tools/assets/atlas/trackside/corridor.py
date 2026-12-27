"""RF-3D-02/03/04 RNF-02/05/07 SRS §7.2. Room between the paint and the wall.

The lateral space on each side of every road section is measured against the
mapped obstacles: buildings, stands, water, trunks, the pit lane and other
legs of the course. The wall is then placed inside that space. The demand
for run-off comes from the turn itself and the venue sheet, never from the
simulator, and does not alter the driving line or its elevation.
"""
from atlasgeo import np, cv, math, shp, LineString
from scipy.ndimage import gaussian_filter1d, minimum_filter1d

REACH = 46.


def curvature(f, closed):
    """Signed turn rate in 1/m, positive to the right of travel."""
    s = f[:, 9]
    heading = np.unwrap(np.arctan2(-f[:, 3], f[:, 4]))
    even = np.arange(0, s[-1], 1.)
    h = np.interp(even, s, heading)
    if closed:
        loop = heading[-1] - heading[0]
        h = np.r_[h[-60:] - loop, h, h[:60] + loop]
        k = np.gradient(gaussian_filter1d(h, 3.2))[60:-60]
    else:
        k = np.gradient(gaussian_filter1d(h, 3.2))
    return even, k


def corners(even, k, closed, floor=.0045):
    """Continuous arcs of one sign: apex, extent and total angle (rad)."""
    n = len(even)
    hot = np.abs(k) > floor
    roll = int(np.argmin(np.abs(k))) if closed else 0
    ids = (np.arange(n) + roll) % n
    out, run = [], []
    for i in np.r_[ids, -1]:
        same = i >= 0 and hot[i] and (not run or np.sign(k[i]) == np.sign(k[run[-1]]))
        if same:
            run.append(int(i))
            continue
        if len(run) > 4:
            angle = float(np.sum(k[run]))
            if abs(angle) > .16:
                peak = run[int(np.argmax(np.abs(gaussian_filter1d(k[run], 3))))]
                out.append(dict(apex=float(even[peak]), start=float(even[run[0]]), end=float(even[run[-1]]),
                                angle=angle, side=int(np.sign(angle)), radius=float(1/max(1e-4, abs(k[peak])))))
        run = [int(i)] if i >= 0 and hot[i] else []
    return sorted(out, key=lambda c: c["apex"])


class Corridor:
    def __init__(self, site, sheet, trees=()):
        self.site, self.sheet = site, sheet
        self.f = f = site.ribbons
        self.closed = site.site["closed"]
        self.half = site.width/2
        self.s, self.k = curvature(f, self.closed)
        self.length = float(f[-1, 9])
        self.xy = np.column_stack([np.interp(self.s, f[:, 9], f[:, c]) for c in (0, 1)])
        n = np.column_stack([np.interp(self.s, f[:, 9], f[:, c]) for c in (3, 4)])
        self.n = n/np.linalg.norm(n, axis=1)[:, None]
        self.bridge = np.interp(self.s, f[:, 9], f[:, 8]) > .1
        self.corners = corners(self.s, self.k, self.closed)
        self._occupancy(trees)
        self.free = {side: self._measure(side) for side in (-1, 1)}
        self.wall = {side: self._place(side) for side in (-1, 1)}

    # -- obstacles ---------------------------------------------------------
    def _occupancy(self, trees):
        site = self.site
        self.cell = .5
        x0, z0 = self.xy.min(0)-REACH-4
        x1, z1 = self.xy.max(0)+REACH+4
        self.o = np.array([x0, z0])
        w, h = int((x1-x0)/self.cell)+1, int((z1-z0)/self.cell)+1
        self.solid = np.zeros((h, w), "u1")
        def ring(pts):
            return np.rint((np.asarray(pts, dtype=float)[:, :2]-self.o)/self.cell).astype("i4")
        def fill(shape):
            parts = shape.geoms if hasattr(shape, "geoms") else [shape]
            for p in parts:
                if p.geom_type == "Polygon" and not p.is_empty:
                    cv.fillPoly(self.solid, [ring(r.coords) for r in (p.exterior, *p.interiors)], 1)
        for feature, p in site.parts(("building", "grandstand", "canopy", "water")):
            if feature["kind"] == "canopy" and (feature.get("height") or 0) > 4.4:
                continue
            fill(p)
        if site.pit:
            fill(site.pit.route.buffer(site.pit.guard+.25, quad_segs=3))
            fill(site.pit.service)
        for t in trees:
            c = tuple(int(v) for v in ring([t[:2]])[0])
            cv.circle(self.solid, c, 1, 1, -1)

    def _measure(self, side):
        """First solid cell, or half way to another leg of the lap."""
        steps = np.arange(self.half+.5, self.half+REACH, .5)
        p = self.xy[:, None]+side*self.n[:, None]*steps[None, :, None]
        ij = np.rint((p-self.o)/self.cell).astype("i4")
        ij[..., 0] = ij[..., 0].clip(0, self.solid.shape[1]-1)
        ij[..., 1] = ij[..., 1].clip(0, self.solid.shape[0]-1)
        hit = self.solid[ij[..., 1], ij[..., 0]] > 0
        free = np.where(hit.any(1), steps[hit.argmax(1)]-self.half, REACH)
        from scipy.spatial import cKDTree
        tree = cKDTree(self.xy)
        self.shared = getattr(self, "shared", {})
        share = self.shared[side] = np.zeros(len(self.xy), bool)
        reach = 2*self.half+2*REACH
        for i, near in enumerate(tree.query_ball_point(self.xy, reach)):
            j = np.asarray(near)
            gap = np.abs(j-i)
            if self.closed:
                gap = np.minimum(gap, len(self.xy)-gap)
            d = self.xy[j]-self.xy[i]
            across = side*(d@self.n[i])
            dist = np.linalg.norm(d, axis=1)
            other = (gap > dist*1.35+12) & (across > .82*dist) & (dist > 2)
            if other.any():
                m = dist[other].argmin()
                half_way = dist[other].min()/2-self.half
                if half_way < free[i] and half_way < 1.6:
                    # One divider serves both legs; the earlier one carries it.
                    share[i] = i < j[other][m]
                free[i] = min(free[i], max(.3 if half_way < 1.6 else .6, half_way-.25))
        return free

    # -- wall --------------------------------------------------------------
    def _near(self, at):
        d = np.abs(self.s-at)
        return np.minimum(d, self.length-d) if self.closed else d

    def _ahead(self, at):
        d = self.s-at
        return (d+self.length/2) % self.length-self.length/2 if self.closed else d

    def _place(self, side):
        sheet = self.sheet
        base = sheet["wallM"]
        want = np.full(len(self.s), base)
        for c in self.corners:
            if c["side"] == side:
                continue    # the outside of the turn is on the other hand
            turn = min(2.4, abs(c["angle"]))
            room = sheet["runoffM"]*min(1, turn/1.35)
            for fix in sheet.get("turns", []):
                if abs(fix["at"]-c["apex"]) < fix.get("within", 45):
                    room = fix["runoffM"]
            d = self._ahead(c["apex"])
            lead, tail = 20+room*1.5, 26+room*2.1
            bell = np.where(d < 0, 1-(-d/lead), 1-d/tail).clip(0, 1)
            want = np.maximum(want, base+(room-base)*bell*bell*(3-2*bell))
        limit = self.free[side]-sheet["clearM"]
        inside = side*self.k > .004
        limit = np.where(inside, np.minimum(limit, .80/np.maximum(1e-4, np.abs(self.k))-self.half), limit)
        limit = np.where(self.bridge, np.minimum(limit, .9), limit)
        mode = "wrap" if self.closed else "nearest"
        # The wall eases round isolated columns instead of dodging each one.
        limit = minimum_filter1d(limit, 9, mode=mode)
        out = np.minimum(want, limit)
        for _ in range(2):
            for seq in (out, out[::-1]):
                for i in range(1, 2*len(seq) if self.closed else len(seq)):
                    a, b = (i-1) % len(seq), i % len(seq)
                    if seq[b] > seq[a]+.34:
                        seq[b] = seq[a]+.34
        out = np.minimum(gaussian_filter1d(out, 4, mode=mode), limit)
        thin = self.shared[side] & (self.free[side] >= .3)
        out = np.where(thin, np.maximum(.3, self.free[side]), out)
        out[(out < sheet["minM"]) & ~thin] = np.nan
        out[self.covered()] = np.nan    # tunnel.py lines these itself
        return out

    def covered(self):
        inside = np.zeros(len(self.s), bool)
        for t in self.sheet.get("tunnels", []):
            inside |= (self.s >= t["from"]-1) & (self.s <= t["to"]+1)
        return inside

    def platform(self, frames):
        """Section table whose verge distances reach just behind the wall."""
        f = frames.copy()
        for side, col in ((-1, 6), (1, 7)):
            w = np.where(self.covered(), 2.4, np.nan_to_num(self.wall[side], nan=0.))
            f[:, col] = np.maximum(f[:, col], self.half+np.interp(f[:, 9], self.s, w)+.75)
        return f

    def runs(self, side):
        """Unbroken index ranges where a wall fits, in driving order."""
        ok = np.isfinite(self.wall[side])
        n = len(ok)
        if ok.all():
            yield np.r_[np.arange(n), 0] if self.closed else np.arange(n)
            return
        edge = int(np.argmin(ok)) if self.closed else 0
        ids = (np.arange(n)+edge) % n
        run = []
        for i in ids:
            if ok[i]:
                run.append(int(i))
            else:
                if len(run) > 5:
                    yield np.array(run)
                run = []
        if len(run) > 5:
            yield np.array(run)

    def edge(self, side, ids, extra=0.):
        off = self.half+self.wall[side][ids]+extra
        return self.xy[ids]+side*self.n[ids]*np.asarray(off).reshape(-1, 1)

    def outer(self, side):
        """0..1 weight of being on the outside of a genuine turn."""
        w = np.zeros(len(self.s))
        for c in self.corners:
            if c["side"] != side and abs(c["angle"]) > .38:
                d = self._ahead(c["apex"])
                w = np.maximum(w, np.where(d < 0, 1+d/46, 1-d/52).clip(0, 1))
        return w

    def polygon(self):
        """Everything between the two walls, for clipping mapped barriers."""
        strips = []
        for side in (-1, 1):
            for ids in self.runs(side):
                a = self.xy[ids]
                b = self.edge(side, ids, .55)
                for k in range(0, len(ids)-1, 24):
                    j = slice(k, min(len(ids), k+25))
                    if len(a[j]) > 1:
                        strips.append(shp.make_valid(shp.Polygon(np.vstack((a[j], b[j][::-1])))))
        return shp.union_all(strips).buffer(.05)
