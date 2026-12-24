"""SRS §7.2, RF-3D-02/03, RNF-02/03. Geodetic frame shared with elevation.mjs."""
from pathlib import Path
import math
import sys
import json

HERE = Path(__file__).resolve().parent
CACHE = HERE.parent / ".cache"
STAGE = CACHE / "atlas-stage"
sys.path.insert(0, str(CACHE / "atlas-libs"))
import numpy as np
import cv2 as cv
import shapely as shp
from shapely.geometry import Polygon, LineString, box

cv.setNumThreads(1)


def load(path):
    return json.loads(path.read_bytes())


def save(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",",":")), encoding="utf-8")


def selection(args):
    chosen = set(map(int, args))
    catalog = load(STAGE / "data/atlasCatalog.json")
    return [s["id"] for s in catalog if s["available"] and (not chosen or s["id"] in chosen)]


def polygons(geometry):
    if geometry.is_empty:
        return
    if geometry.geom_type == "Polygon":
        yield shp.orient_polygons(geometry)
    elif hasattr(geometry, "geoms"):
        for sub in geometry.geoms:
            yield from polygons(sub)


def footprint(f):
    shape = Polygon(f["points"], f.get("holes"))
    return shape if shape.is_valid else shp.make_valid(shape)


class Venue:
    """Local coordinates are metres east/south. Height is relative to the grid datum."""
    def __init__(self, number, with_returns=True):
        self.id = number
        self.path = STAGE / "scene" / str(number)
        self.site = next(row for row in load(STAGE / "data/atlasCatalog.json") if row["id"] == number)
        self.site.update(load(STAGE / "data/atlas" / f"{number}.json"))
        self.ortho = load(CACHE / "atlas-ortho" / f"{number}.json")
        self.photo = CACHE / "atlas-ortho" / f"{number}.jpg"
        self.context = load(CACHE / "atlas-context" / f"{number}.json")
        d = load(self.path / "frames.json")
        self.frames = np.array(d["frames"])
        self.ribbons = np.array(d["ribbons"]) if "ribbons" in d else self.frames
        if self.frames.shape[1] < 11:
            wide = self.site["width"]/2
            self.frames = np.column_stack((self.frames, np.full(len(self.frames), wide)))
            self.ribbons = np.column_stack((self.ribbons, np.full(len(self.ribbons), wide)))
        self.measured = "halves" in self.site
        self.track = LineString(self.frames[:, :2])
        if number==116:
            # The post-2010 subdivision must never leak into an archived layout.
            from periods import oran
            self.context["features"]=oran.features(self)
            self.context["historicSources"]=oran.SOURCES
        # Widest station, for tools that only keep clear of the lane.
        self.width = 2*max(self.site["halves"]) if self.measured else self.site["width"]
        self.infield = shp.make_valid(Polygon(self.frames[:, :2])) if self.site["closed"] else Polygon()
        if number in (43,74):
            from periods import events
            self.context["features"]=events.features(self)
            self.context["eventSources"]=events.SOURCES[number]
        self.reserved = self.lane(.4 if self.measured else 1.1)
        self.surveyed = None
        shp.prepare(self.reserved)
        self.x, self.z, self.n, self.step = [d["grid"][k] for k in ("x", "z", "n", "step")]
        self.size = (self.n-1)*self.step
        self.origin = np.array([self.x, self.z])
        self.window = box(self.x, self.z, self.x+self.size, self.z+self.size)
        self.grid = np.fromfile(self.path / "grid.bin", "<f4").reshape((self.n, self.n))
        self.lat, self.lon = self.site["lat"], self.site["lon"]
        self.epoch = self.id in (4, 43, 61, 74, 82, 84, 100, 114, 116, 130, 136, 145, 146, 149, 150)
        e2 = 0.00669437999014
        r = math.pi / 180
        k = 1 - e2 * math.sin(self.lat * r)**2
        self.east = 6378137 * r * math.cos(self.lat*r) / math.sqrt(k)
        self.north = 6378137 * r * (1-e2) / (k**1.5)
        import measured
        if self.measured and measured.available(number):
            self.context["features"] = measured.features(self)
        from pointheight import Returns
        self.lidar = Returns(self) if with_returns else None

    def lane(self, extra=0., quad_segs=3):
        """The paved ribbon grown by extra metres, with the width of each station."""
        if not self.measured:
            return self.track.buffer(self.width/2+extra, quad_segs=quad_segs)
        f = self.ribbons
        w = (f[:, 10]+extra)[:, None]
        a, b = f[:, :2]-f[:, 3:5]*w, f[:, :2]+f[:, 3:5]*w
        cells = shp.polygons(np.stack((a[:-1], a[1:], b[1:], b[:-1]), 1))
        return shp.union_all(shp.make_valid(cells)).buffer(.02)

    def half_at(self, xz):
        """Half width of the station nearest to each point."""
        if not self.measured:
            return np.full(np.shape(xz)[:-1], self.width/2)
        if not hasattr(self, "_near"):
            from scipy.spatial import cKDTree
            self._near = cKDTree(self.ribbons[:, :2])
        return self.ribbons[self._near.query(np.asarray(xz)[..., :2])[1], 10]

    def verify(self):
        if not np.allclose(self.context["origin"], [self.lon, self.lat], atol=1e-7, rtol=0):
            raise ValueError(f"{self.id} vector data from wrong origin")
        expected = np.asarray(self.site["points"])[:, [0,2,1]]
        if not np.allclose(self.frames[:len(expected),:3], expected, atol=1e-5, rtol=0):
            raise ValueError(f"{self.id} frames need rebuilding")
        if not np.all(np.isfinite(self.grid)):
            raise ValueError(f"{self.id} raster void")
        mapped = self.project(self.frames[:,:2])
        if mapped.min() < 0 or mapped.max() > 1:
            raise ValueError(f"{self.id} route exceeds aerial coverage")

    def geographic(self, xz):
        return np.asarray(xz) / (self.east, -self.north) + (self.lon, self.lat)

    def local(self, wgs):
        return (np.asarray(wgs) - (self.lon, self.lat)) * (self.east, -self.north)

    def project(self, xz):
        """Normalized source texels from EPSG:3857 bounds, with the origin at NW."""
        wgs = np.radians(self.geographic(xz))
        a,b,c,d = self.ortho["bbox"]
        u = (6378137 * wgs[...,0] - a)/(c-a)
        v = (d - 6378137 * np.arcsinh(np.tan(wgs[...,1])))/(d-b)
        return np.stack((u,v), axis=-1)

    def raster(self, width, corner=None, span=None):
        """Reproject into the local metric grid with exact half-pixel offsets."""
        source = cv.imread(str(self.photo), cv.IMREAD_COLOR)
        if source is None or len(source) != source.shape[1] or len(source) != self.ortho["width"]:
            raise ValueError(f"{self.id} invalid ortho")
        p = self.origin if corner is None else corner
        offset = (np.arange(width) + 0.5) * (self.size if span is None else span) / width
        uv = self.project(p + offset[:,None]) * len(source) - 0.5
        a, b = np.meshgrid(uv[:,0].astype("f4"),uv[:,1].astype("f4"))
        return cv.remap(source, a, b, cv.INTER_CUBIC, borderMode=cv.BORDER_REPLICATE)

    def uv(self, xz):
        return (np.asarray(xz)-self.origin) / self.size

    def height(self, xz):
        """Sample the two real triangles in each cell, not a bilinear surface."""
        g = np.clip((np.asarray(xz)-self.origin) / self.step, 0, self.n-1)
        ij = np.minimum(g.astype(np.int32), self.n-2)
        i,j = ij[...,0], ij[...,1]
        a,b = g[...,0]-i, g[...,1]-j
        z = self.grid
        return np.where(a+b<=1, z[j,i]*(1-a-b) + z[j,i+1]*a + z[j+1,i]*b,
                        z[j+1,i+1]*(a+b-1)+z[j+1,i]*(1-a)+z[j,i+1]*(1-b))

    def parts(self, kinds):
        for f in self.context["features"]:
            if f["kind"] not in kinds or len(f["points"]) < 3:
                continue
            for polygon in polygons(footprint(f)):
                if not self.window.intersects(polygon):
                    continue
                for part in polygons(polygon.intersection(self.window)):
                    if part.area >= 1:
                        yield f, part
