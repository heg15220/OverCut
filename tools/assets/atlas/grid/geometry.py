"""RF-3D-02/03/04, RF-SIM-10, RNF-05/07, SRS §7.2.

The GLB extraction stores ground-plane coordinates first. Transform the
2014 fleet using the displayed pitch and roll, then project its convex hull.
A positive planar clearance excludes contact at any elevation.
"""
import json
from pathlib import Path

import numpy as np
from scipy.spatial import ConvexHull
import shapely as sh


def read(path):
    return json.loads(Path(path).read_bytes())


def vertices(path):
    points = np.fromfile(path, "<f4").astype(float).reshape(-1, 3)
    assert np.isfinite(points).all()
    return points


def hull(points):
    return points[ConvexHull(points).vertices]


class Fleet:
    def __init__(self, root, names):
        self.by_team = {name: hull(vertices(root / f"car-{name}.f32")) for name in names}
        self.body = hull(np.vstack(list(self.by_team.values())))
        self.contact = hull(np.vstack([
            hull(vertices(root / f"contact-{name}.f32")) for name in names
        ]))
        # Derive the broad-phase box from the full models, including any
        # asymmetric overhang, and allow for floating point conversion.
        self.mid = (self.body.min(0) + self.body.max(0)) / 2
        self.half = np.ptp(self.body, axis=0) / 2 + .005
        assert np.linalg.norm(np.abs(self.mid) + self.half) < 8, "increase extraction radius"


def project(poses, model):
    # Three.js YXZ with local axes ordered forward, right, up.
    q = np.asarray(poses, float)
    yaw, pitch, roll = q[:, 2:5].T
    ct, st = np.cos(pitch), np.sin(pitch)
    cb, sb = np.cos(roll), np.sin(roll)
    f = np.column_stack((np.cos(yaw), np.sin(yaw)))
    r = np.column_stack((-np.sin(yaw), np.cos(yaw)))
    forward = np.column_stack((ct, np.zeros_like(ct), -st))
    right = np.column_stack((-sb*st, cb, -sb*ct))
    rotation = f[:, :, None]*forward[:, None, :] + r[:, :, None]*right[:, None, :]
    points = np.einsum("ijk,nk->inj", rotation, model) + q[:, None, :2]
    return sh.convex_hull(sh.multipoints(points))


class Road:
    def __init__(self, root, data):
        mesh = vertices(root / f"road-{data['id']}.f32").reshape(-1, 3, 3)
        pavement, fences = [], []
        for name, (start, end) in data["ranges"].items():
            (pavement if name in ("asphalt", "dirt") else fences).append(mesh[start:end])
        self.tri = np.vstack(pavement)
        self.polygons = sh.polygons(self.tri[:, :, :2])
        self.deck = sh.union_all(self.polygons)
        sh.prepare(self.deck)
        self.walls = sh.STRtree(
            sh.convex_hull(sh.multipoints(np.vstack(fences)[:, :, :2])) if fences else []
        )

    def edge(self, body):
        assert sh.covers(self.deck, body).all(), "outside the surveyed road"
        return sh.distance(self.deck.boundary, body)

    def obstacles(self, body):
        if not len(self.walls):
            # No barrier in the extracted region. Use infinity internally,
            # and null when exporting a per-circuit CSV entry.
            return np.full(len(body), np.inf)
        pair, dist = self.walls.query_nearest(body, return_distance=True, all_matches=False)
        out = np.full(len(body), np.inf)
        out[pair[0]] = dist
        return out

    def marks(self, extras):
        if not extras:
            return []
        rows = np.array([m["points"] for m in extras]).reshape(-1, 4, 3)[:, :, [0, 2, 1]]
        # Test all corners and the two triangle centroids of every rectangle.
        points = np.vstack([rows.reshape(-1, 3), rows[:, [0, 1, 2]].mean(1), rows[:, [2, 1, 3]].mean(1)])
        q, k = sh.STRtree(self.polygons).query(sh.points(points[:, :2]), predicate="intersects")
        a, b, c = self.tri[k, 0], self.tri[k, 1], self.tri[k, 2]
        normal = np.cross(b-a, c-a)
        y = a[:, 2] - np.sum(normal[:, :2]*(points[q, :2]-a[:, :2]), axis=1)/normal[:, 2]
        height = np.full(len(points), np.inf)
        for i, v in zip(q, points[q, 2]-y):
            if abs(v) < abs(height[i]):
                height[i] = v
        assert 0 < height.min() and height.max() < .05, "paint buried, floating or outside"
        return height.tolist()

    def measure(self, cars, fleet, n):
        q = [[p["x"], p["y"], p["heading"], p["road"]["pitch"], p["road"]["roll"]] for p in cars]
        body = project(q, fleet.body)
        edge = self.edge(body)
        wall = self.obstacles(body)
        tread = self.edge(project(q, fleet.contact))
        samples = body.reshape(-1, n)
        gap = sh.distance(samples[:, :, None], samples[:, None, :])
        gap[:, np.arange(n), np.arange(n)] = np.inf
        gap = gap.min(2).ravel()
        assert min(edge.min(), wall.min(), tread.min(), gap.min()) > 0, "body or tyre contact"
        return dict(edge=edge, wall=wall, tread=tread, gap=gap)


def visual_checks(road, fleet, run, frames):
    """Oriented broad phase, then the actual team's LOD0 on all candidates."""
    n = run["n"]
    q = frames.reshape(-1, 8).astype(float)
    yaw, pitch, roll = q[:, 2], q[:, 4], q[:, 5]
    f = np.column_stack((np.cos(yaw), np.sin(yaw)))
    r = np.column_stack((-np.sin(yaw), np.cos(yaw)))
    ct, st = np.cos(pitch), np.sin(pitch)
    cb, sb = np.cos(roll), np.sin(roll)
    x, y, z = fleet.mid
    a, b, c = fleet.half
    middle = q[:, :2] + (x*ct-z*st)[:, None]*f + (y*cb-sb*(x*st+z*ct))[:, None]*r
    ex = a*abs(ct)+c*abs(st)
    ez = b*abs(cb)+abs(sb)*(a*abs(st)+c*abs(ct))
    dx, dz = ex[:, None]*f, ez[:, None]*r
    box = sh.polygons(np.stack([middle+dx+dz, middle-dx+dz, middle-dx-dz, middle+dx-dz], axis=1))
    outside = np.flatnonzero(~sh.covers(road.deck, box))
    near_wall = np.unique(road.walls.query(box, predicate="intersects")[0])

    def actual(k):
        team = run["field"][k % n][2]
        return project(q[[k], :][:, [0, 1, 2, 4, 5]], fleet.by_team[team])[0]

    for k in outside:
        assert road.deck.covers(actual(k)), ("road", k//n, run["field"][k % n])
    for k in near_wall:
        assert not len(road.walls.query(actual(k), predicate="intersects")), (
            "wall", k//n, run["field"][k % n]
        )

    # Reject pairs with a separating axis on either oriented rectangle.
    first, second = np.triu_indices(n, 1)
    first = (first[None, :] + np.arange(len(frames))[:, None]*n).ravel()
    second = (second[None, :] + np.arange(len(frames))[:, None]*n).ravel()
    delta = middle[first]-middle[second]
    nearby = np.sum(delta**2, axis=1) <= (2*np.hypot(ex, ez).max())**2
    first, second, delta = first[nearby], second[nearby], delta[nearby]

    def dot(u, v):
        return abs(np.einsum("ij,ij->i", u, v))

    cross = np.ones(len(first), bool)
    for i, j in ((first, second), (second, first)):
        for ax, size in ((f, ex), (r, ez)):
            extent = size[i]+ex[j]*dot(ax[i], f[j])+ez[j]*dot(ax[i], r[j])
            cross &= dot(delta, ax[i]) <= extent
    for i, j in zip(first[cross], second[cross]):
        assert actual(i).disjoint(actual(j)), ("pair", i//n, run["field"][i % n], run["field"][j % n])
    return int(cross.sum())
