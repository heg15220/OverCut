"""RF-3D-03 RNF-07 SRS §7.2. Shared frame of the measured street circuits.

ref/<id>.json freezes one reference polyline per venue (local metres, x east,
y north, around lon/lat). Every measurement is stored as station s along it
and lateral distance d, POSITIVE TO THE RIGHT of travel, or as x, y. The
reference is only a ruler: it is not the modelled centreline.
"""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from atlasgeo import CACHE, STAGE, np, cv, math, shp

HERE = Path(__file__).resolve().parent
WORK = CACHE/"atlas-fieldwork"
IDS = [4, 5, 6, 7, 47, 82, 151, 153, 154, 155, 158, 159, 160, 161, 163]


class Ref:
    def __init__(self, number):
        self.id = number
        # A venue whose real course leaves the frozen ruler brings its own one.
        own = HERE/f"{number}/ref.json"
        d = json.loads((own if own.exists() else HERE/f"ref/{number}.json").read_text("utf-8"))
        self.lon, self.lat = d["origin"]
        self.p = np.array(d["xy"])
        self.length = float(d["length"])
        n = len(self.p)
        self.step = self.length/n
        self.s = np.arange(n)*self.step
        g = np.roll(self.p, -2, 0)-np.roll(self.p, 2, 0)
        g /= np.linalg.norm(g, axis=1)[:, None]
        self.right = np.column_stack((g[:, 1], -g[:, 0]))
        r, e2 = math.pi/180, .00669437999014
        k = 1-e2*math.sin(self.lat*r)**2
        self.east = 6378137*r*math.cos(self.lat*r)/math.sqrt(k)
        self.north = 6378137*r*(1-e2)/k**1.5
        from scipy.spatial import cKDTree
        self.tree = cKDTree(self.p)

    def _loop(self, s, a):
        s = np.asarray(s, float) % self.length
        return np.stack([np.interp(s, np.r_[self.s, self.length], np.r_[a[:, c], a[0, c]]) for c in (0, 1)], -1)

    def xy(self, s, d):
        n = self._loop(s, self.right)
        n /= np.linalg.norm(n, axis=-1)[..., None]
        return self._loop(s, self.p)+n*np.asarray(d, float)[..., None]

    def sd(self, xy):
        xy = np.asarray(xy, float)
        _, i = self.tree.query(xy)
        v = xy-self.p[i]
        t = np.stack((-self.right[i][..., 1], self.right[i][..., 0]), -1)
        return np.stack(((self.s[i]+(v*t).sum(-1)) % self.length, (v*self.right[i]).sum(-1)), -1)

    def lonlat(self, xy):
        return np.asarray(xy, float)/(self.east, self.north)+(self.lon, self.lat)

    def local(self, ll):
        return (np.asarray(ll, float)-(self.lon, self.lat))*(self.east, self.north)

    def merc(self, xy):
        w = np.radians(self.lonlat(xy))
        return np.stack((6378137*w[..., 0], 6378137*np.arcsinh(np.tan(w[..., 1]))), -1)

    def points(self, item):
        """x, y vertices of one sheet entry given as sd, xy or ll."""
        if "sd" in item:
            q = np.array(item["sd"], float)
            return self.xy(q[:, 0], q[:, 1])
        return np.array(item["xy"], float) if "xy" in item else self.local(item["ll"])


def freeze():
    for number in IDS:
        path = HERE/f"ref/{number}.json"
        path.parent.mkdir(exist_ok=True)
        if path.exists():
            continue
        site = json.loads((STAGE/f"data/atlas/{number}.json").read_bytes())
        row = next(r for r in json.loads((STAGE/"data/atlasCatalog.json").read_bytes()) if r["id"] == number)
        p = np.array(site["points"])[:, [0, 2]]*(1, -1)
        p = np.vstack((p, p[:1])) if np.linalg.norm(p[0]-p[-1]) > .01 else p
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        n = round(s[-1])
        q = np.column_stack([np.interp(np.linspace(0, s[-1], n, endpoint=False), s, p[:, c]) for c in (0, 1)])
        path.write_text(json.dumps(dict(id=number, name=row["name"], origin=[row["lon"], row["lat"]], length=round(float(s[-1]), 3),
                                        xy=np.round(q, 2).tolist()), ensure_ascii=False, separators=(",", ":")), "utf-8")


if __name__ == "__main__":
    freeze()
