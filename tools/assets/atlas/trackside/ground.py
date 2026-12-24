"""RF-3D-02/03/04 RNF-02/03 SRS §7.2. Run-off, painted lanes and pavements.

Every surface is a clipped strip between two measured lateral distances. The
texture repeats in world metres, so a border between asphalt, gravel, paint
and paving is a real edge and does not depend on the pixels of the photo.
"""
from atlasgeo import np, cv, math
from blender_mesh import Batch


def _noise(rng, n, *scales):
    out = np.zeros((n, n), "f4")
    for cells, gain in scales:
        g = rng.standard_normal((cells, cells), dtype="f4")
        g = np.pad(g, 3, mode="wrap")
        m = n/cells
        big = cv.resize(g, None, fx=m, fy=m, interpolation=cv.INTER_CUBIC)
        o = int(3*m)
        out += big[o:o+n, o:o+n]*gain
    return out


def tiles(site):
    """Seamless albedo in sRGB, mid grey balanced: the tint carries the hue."""
    rng = np.random.default_rng(4111)
    n = 512
    def write(name, v):
        img = np.repeat(np.clip(v, 0, 255).astype("u1")[..., None], 3, 2) if v.ndim == 2 else np.clip(v, 0, 255).astype("u1")
        assert cv.imwrite(str(site.path/name), img)
    grit = rng.standard_normal((n, n), dtype="f4")
    write("runoff.png", 206+_noise(rng, n, (4, 5), (16, 4), (64, 4))+grit*9+np.clip(grit-1.7, 0, 2)*26-np.clip(-grit-1.9, 0, 2)*34)
    # Rounded stones by nearest seed, with a shaded lower left contact.
    pts = rng.uniform(0, n, (5200, 2)).astype("f4")
    from scipy.spatial import cKDTree
    y, x = np.mgrid[:n, :n]
    d, i = cKDTree(pts % n, boxsize=n).query(np.column_stack((x.ravel(), y.ravel())), k=2)
    edge = (d[:, 1]-d[:, 0]).reshape(n, n)
    tone = rng.normal(0, 24, len(pts))[i[:, 0]].reshape(n, n)
    write("gravel.png", 176+tone+np.clip(edge, 0, 3)*17-26+_noise(rng, n, (3, 6)))
    slab = 214+_noise(rng, n, (5, 4), (40, 4))+grit*5
    k = n//8
    slab += rng.normal(0, 7, (8, 8)).repeat(k, 0).repeat(k, 1)
    slab[(y % k < 2) | (x % k < 2)] -= 62
    slab[(y % k == 2) | (x % k == 2)] += 12
    write("paving.png", slab)
    # Mown turf: short blades over broad patches, still a neutral multiplier.
    blade = cv.GaussianBlur(cv.copyMakeBorder(rng.standard_normal((n, n), dtype="f4"), 8, 8, 8, 8, cv.BORDER_WRAP), (0, 0), sigmaX=.7, sigmaY=2.1)[8:-8, 8:-8]
    write("turf.png", 188+_noise(rng, n, (3, 9), (9, 8), (40, 7))+blade/blade.std()*25+grit*6)


SIZE = dict(runoff=4., gravel=3., paving=3.2, turf=5.)


class Surfaces:
    def __init__(self, site, turf=False):
        tiles(site)
        self.site = site
        self.batches = {
            "runoff": Batch("runoff", image="runoff.png", repeat=True, roughness=.93, shadow=False, group="road"),
            "gravel": Batch("gravel", image="gravel.png", repeat=True, roughness=.98, shadow=False, group="road"),
            "paving": Batch("sidewalk", image="paving.png", repeat=True, roughness=.88, shadow=False, group="road"),
        }
        if turf:
            self.batches["turf"] = Batch("turf", image="turf.png", repeat=True, roughness=.97, shadow=False, group="road")
        self.area = {}

    def strip(self, kind, cor, side, ids, near, far, tint, lift, pitch=2.6, hole=None):
        """Drape between two lateral offsets from the paint, in metres."""
        near = np.broadcast_to(np.asarray(near, float), len(ids)).copy()
        far = np.broadcast_to(np.asarray(far, float), len(ids)).copy()
        wide = far-near
        live = wide > .06
        if live.sum() < 2:
            return
        rows = max(1, math.ceil(np.nanpercentile(wide[live], 97)/pitch))
        frac = np.linspace(0, 1, rows+1)
        off = cor.half+near[:, None]+wide[:, None]*frac[None]
        xy = cor.xy[ids][:, None]+side*cor.n[ids][:, None]*off[..., None]
        bed = getattr(cor, "bed", None)
        if bed is None:
            h = self.site.ground.upper(xy.reshape(-1, 2)).reshape(off.shape)
        else:
            h = bed(side, ids, off-cor.half)
        # The first metre is owned by the graded shoulder. Follow its plane.
        h += lift
        size = SIZE[kind]
        v = np.concatenate([xy, h[..., None]], 2).reshape(-1, 3)
        uv = xy.reshape(-1, 2)/size
        r = rows+1
        cells = np.flatnonzero(live[:-1] & live[1:] & (np.diff(ids) != 0))
        a = (cells[:, None]*r+np.arange(rows)[None]).ravel()
        tri = np.stack([a, a+1, a+r, a+1, a+r+1, a+r], 1).reshape(-1, 3)
        if side < 0:
            tri = tri[:, ::-1]
        e = v[tri][:, :, :2]
        area = (e[:, 1, 0]-e[:, 0, 0])*(e[:, 2, 1]-e[:, 0, 1])-(e[:, 1, 1]-e[:, 0, 1])*(e[:, 2, 0]-e[:, 0, 0])
        tri = np.where((area > 0)[:, None], tri[:, ::-1], tri)
        tri = tri[np.abs(area) > 1e-5]
        if hole is not None:
            # Drop what another finish already hides, a border apart.
            under = hole(ids, off-cor.half).ravel()
            tri = tri[~under[tri].all(1)]
        used, inv = np.unique(tri, return_inverse=True)
        if not len(used):
            return
        batch = self.batches[kind]
        start = len(batch.colors)
        batch.add([tuple(p) for p in v[used]], inv.ravel().tolist(), tint, [tuple(p) for p in uv[used]])
        if kind=="turf" and side in getattr(self,"toneFields",{}):
            field, weight = self.toneFields[side]
            row = ids[used//r]
            col = np.clip((off.ravel()[used]-cor.half)*2,0,field.shape[1]-1).astype(int)
            shade = np.clip(field[row,col]/215,0,1)
            shade = np.where(shade<.04045,shade/12.92,((shade+.055)/1.055)**2.4)
            mix = .64*weight[row,col,None]
            batch.colors[start:] = (shade*mix+np.asarray(batch.colors[start])*(1-mix)).tolist()
        e = v[tri][:,:,:2]
        d,e2 = e[:,1]-e[:,0],e[:,2]-e[:,0]
        self.area[kind] = self.area.get(kind, 0)+float(np.abs(d[:,0]*e2[:,1]-d[:,1]*e2[:,0]).sum()/2)

    def finish(self, layer):
        return [b.finish(self.site, layer) for b in self.batches.values()]
