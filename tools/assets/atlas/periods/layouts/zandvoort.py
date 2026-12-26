"""RF-3D-03 RF-CAR-02 §7.2. Zandvoort before 1989, off the national map series.

The circuit drawing squeezes the southern half, built over in 1989. The
Kadaster sheets of 1980 and 1988 (Topotijdreis, Esri Nederland, CC BY 4.0)
show the road in RD metres. Rough picks are pulled to the middle of the
printed road and stored as guides in variants.json.
"""
import json
import sys
import urllib.request
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]))
import numpy as np
from atlasgeo import Venue, cv, load
from scipy.optimize import fsolve

URL = "https://tiles.arcgis.com/tiles/nSZVuSZjHpEZZbRo/arcgis/rest/services/Historische_tijdreis_{}/MapServer/tile/11/{}/{}"
ORIGIN, RES, N = (-30515500., 31112399.999999993), 1.5875031750063502, 256
CORNER = None
# Picks in pixels of the assembled sheet, clockwise round the lap.
SOUTH = [(905, 760), (916, 795), (912, 830), (890, 872), (860, 915), (820, 962), (775, 1000), (730, 1019), (680, 1036), (630, 1048),
         (608, 1048), (598, 1035), (592, 1010), (575, 997), (540, 993), (480, 992), (420, 991), (375, 985), (340, 965), (323, 935), (321, 880), (333, 820), (350, 745)]
PLAIN = [(888, 740), (895, 790), (895, 840), (884, 880), (857, 918)]


def rd(lon, lat):
    p, l = .36*(lat-52.15517440), .36*(lon-5.38720621)
    return (155000+190094.945*l-11832.228*p*l-114.221*p*p*l-32.391*l**3-.705*p-2.340*p**3*l-.608*p*l**3-.008*l*l+.148*p*p*l**3,
            463000+309056.544*p+3638.893*l*l+73.077*p*p-157.984*p*l*l+59.788*p**3+.433*l-6.439*p*p*l*l-.032*p*l+.092*l**4-.054*p*l**4)


def sheet(year, a, b, w=5, h=5):
    out = np.zeros((h*N, w*N, 3), "u1")
    for y in range(h):
        for x in range(w):
            raw = urllib.request.urlopen(URL.format(year, b+y, a+x), timeout=20).read()
            out[y*N:(y+1)*N, x*N:(x+1)*N] = cv.imdecode(np.frombuffer(raw, "u1"), 1)
    return out


def settle(img, picks, half=9):
    """Middle of the printed road across the line of the picks."""
    hsv = cv.cvtColor(img, cv.COLOR_BGR2HSV)
    road = ((hsv[..., 0] > 5) & (hsv[..., 0] < 19) & (hsv[..., 1] > 115) & (hsv[..., 2] > 170)).astype("f4")
    p = np.array(picks, float)
    for _ in range(3):
        d = np.gradient(p, axis=0)
        n = np.column_stack((-d[:, 1], d[:, 0]))/np.linalg.norm(d, axis=1)[:, None]
        t = np.arange(-half, half+.1, .5)
        at = p[:, None]+n[:, None]*t[None, :, None]
        w = cv.remap(road, at[..., 0].astype("f4"), at[..., 1].astype("f4"), cv.INTER_LINEAR)*np.exp(-t*t/60)
        m = w.sum(1)
        p = p+n*np.where(m > 3, (w*t).sum(1)/np.maximum(m, 1e-6), 0)[:, None]
    return p


def main():
    spec = HERE/"variants.json"
    rows = json.loads(spec.read_text(encoding="utf-8"))
    row = next(r for r in rows["layouts"] if r["layout"] == "zandvoort-3")
    fit = load(HERE.parents[2]/".cache/atlas-periods/zandvoort-3.fit.json")
    v = Venue(row["base"], False)
    X = np.array([rd(*g) for g in v.geographic(np.array(fit["points"]))])
    T = N*RES
    a, b = int((X[:, 0].min()-150-ORIGIN[0])/T), int((ORIGIN[1]-X[:, 1].max()-150)/T)

    def local(px):
        out = []
        for x, y in px:
            e, n = ORIGIN[0]+(a*N+x)*RES, ORIGIN[1]-(b*N+y)*RES
            lonlat = fsolve(lambda q: np.subtract(rd(*q), (e, n)), (4.54, 52.385), xtol=1e-12)
            out.append(v.local(lonlat).round(2).tolist())
        return out

    new, old = sheet(1988, a, b), sheet(1980, a, b)
    south = settle(new, SOUTH)
    plain = np.vstack((settle(old, PLAIN), south[5:]))
    for name, line in (("zandvoort-2", plain), ("zandvoort-3", plain), ("zandvoort-4", south)):
        print(name, json.dumps(local(line), separators=(",", ":")))
    for p in (south, plain):
        cv.polylines(new, [np.round(p*8).astype("i4")], False, (0, 0, 255) if p is south else (255, 0, 0), 1, cv.LINE_AA, 3)
    if len(sys.argv) > 1:
        cv.imwrite(sys.argv[1], new[640:1120, 280:980])


main()
