"""RF-3D-03 RNF-07 SRS §7.2. Driven positions as an independent check of a street axis.

telemetry.py fetch ID ...   cache OpenF1 car positions (0,1 m units, about 3,7 Hz)
telemetry.py fit ID ...     rigid fit on the staged axis and lateral residuals

Positions are facts used to check geometry. They are not redistributed. The
feed snaps every lap to one reference line of the circuit, which grazes the
apexes. A wall or an axis that crosses it is wrong. It says nothing about the
width of the road.
"""
import json, sys, time, urllib.request, urllib.parse
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from atlasgeo import CACHE, STAGE, np, math
from scipy.spatial import cKDTree

OUT = CACHE/"atlas-telemetry"
OUT.mkdir(exist_ok=True)
API = "https://api.openf1.org/v1/"
# Qualifying and race of the editions run on the modelled layout.
SESSIONS = {158: [9519, 9523, 9975, 11295], 159: [9476, 10018, 11265], 160: [9640, 9854, 11416], 161: [9484, 9689, 11230],
            154: [9594, 9900, 11373], 155: [9602, 9892, 11384], 7: [9498, 10029, 11276], 153: [11365]}


def get(path, **q):
    url = API+path+"?"+urllib.parse.urlencode(q, safe=":<>=-T")
    for k in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "geographic-catalogue/2.0"}), timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return []
            time.sleep(4+6*k)
        except Exception:
            time.sleep(3)
    raise IOError(url)


def moment(text):
    return np.datetime64(text.split("+")[0].rstrip("Z"))


def fetch(number, drivers=9):
    for key in SESSIONS[number]:
        path = OUT/f"{number}-{key}.npz"
        if path.exists():
            continue
        laps = [l for l in get("laps", session_key=key) if l.get("lap_duration") and l.get("date_start") and not l.get("is_pit_out_lap")]
        if not laps:
            print(number, key, "no laps", flush=True)
            continue
        best = min(l["lap_duration"] for l in laps)
        laps = [l for l in laps if l["lap_duration"] < best*1.12]
        laps.sort(key=lambda l: l["lap_duration"])
        order = list(dict.fromkeys(l["driver_number"] for l in laps))[:drivers]
        rows, starts = [], []
        for d in order:
            pts = get("location", session_key=key, driver_number=d)
            time.sleep(2.1)
            t = np.array([moment(p["date"]) for p in pts])
            xy = np.array([[p["x"], p["y"], p["z"]] for p in pts], float)/10
            for l in (l for l in laps if l["driver_number"] == d):
                a = moment(l["date_start"])
                m = (t >= a) & (t <= a+np.timedelta64(int(l["lap_duration"]*1000), "ms"))
                q = xy[m]
                if len(q) > 150 and np.abs(q).sum(1).min() > 0:
                    starts.append(len(rows) and sum(map(len, rows)))
                    rows.append(q)
        if rows:
            np.savez_compressed(path, xyz=np.vstack(rows), start=np.array(starts))
        print(number, key, len(rows), "laps", flush=True)


def resample(p, n):
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    return np.column_stack([np.interp(np.linspace(0, s[-1], n, endpoint=False), s, p[:, c]) for c in range(2)])


def rigid(a, b, scale=False):
    ca, cb = a.mean(0), b.mean(0)
    u, d, vt = np.linalg.svd((a-ca).T@(b-cb))
    s = np.sign(np.linalg.det(u@vt))
    r = (u*[1, s])@vt
    k = (d*[1, s]).sum()/((a-ca)**2).sum() if scale else 1.
    return r, cb-k*ca@r, k


def axis(number):
    p = np.array(json.loads((STAGE/f"data/atlas/{number}.json").read_bytes())["points"])[:, [0, 2]]*(1, -1)
    if np.linalg.norm(p[0]-p[-1]) > .01:
        p = np.vstack((p, p[:1]))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    n = round(s[-1])
    return resample(p, n), s[-1]


def laps_of(number):
    out = []
    for path in sorted(OUT.glob(f"{number}-[0-9]*.npz")):
        d = np.load(path)
        cut = list(d["start"])+[len(d["xyz"])]
        out.append((path.stem, [d["xyz"][a:b] for a, b in zip(cut, cut[1:])]))
    return out


def fit(number, line=None):
    """Lateral offsets (positive to the right of travel) and stations by session."""
    base, length = line if line else axis(number)
    n = len(base)
    tree = cKDTree(base)
    g = np.roll(base, -1, 0)-np.roll(base, 1, 0)
    g /= np.linalg.norm(g, axis=1)[:, None]
    right = np.column_stack((g[:, 1], -g[:, 0]))
    out = []
    for name, laps in laps_of(number):
        m = 400
        one = resample(np.vstack((laps[0], laps[0][:1]))[:, :2], m)
        ref = resample(np.vstack((base, base[:1])), m)
        best = min((np.linalg.norm(one@(q := rigid(one, np.roll(ref, -k, 0)))[0]+q[1]-np.roll(ref, -k, 0)), k) for k in range(0, m, 2))
        r, t, _ = rigid(one, np.roll(ref, -best[1], 0))
        every = np.vstack(laps)[:, :2]
        for _ in range(30):
            p = every@r+t
            _, i = tree.query(p)
            off = ((p-base[i])*right[i]).sum(1)
            # Point to line: slide along the axis is free.
            keep = np.abs(off-np.median(off)) < 25
            dr, dt, _ = rigid(p[keep], p[keep]-off[keep, None]*right[i[keep]])
            r, t = r@dr, t@dr+dt
        p = every@r+t
        _, i = tree.query(p)
        out.append(dict(name=name, laps=len(laps), s=i, off=((p-base[i])*right[i]).sum(1), xy=p, n=n))
    return out


def cached(number):
    """Fitted x, y positions by session on the frozen reference, or []."""
    path = OUT/f"{number}-fit.npz"
    if not path.exists():
        if not laps_of(number):
            return []
        from base import Ref
        ref = Ref(number)
        got = fit(number, (ref.p, ref.length))
        np.savez_compressed(path, **{f["name"]: f["xy"].astype("f4") for f in got})
    d = np.load(path)
    return [d[k] for k in d.files]


def report(number):
    for f in fit(number):
        s, off, n = f["s"], f["off"], f["n"]
        bins = s*200//n
        med = np.array([np.median(off[bins == b]) if (bins == b).sum() > 4 else np.nan for b in range(200)])
        half = json.loads((STAGE/"data/atlasCatalog.json").read_bytes())
        half = next(r["width"] for r in half if r["id"] == number)/2
        out = np.abs(off) > half-.95
        worst = np.argsort(-np.nan_to_num(np.abs(med)))[:6]
        print(number, f["name"], f["laps"], "laps  car outside the painted track", f"{out.mean():.1%}", " |median offset| p50/p90/max",
              *np.round(np.nanpercentile(np.abs(med), [50, 90, 100]), 1), " worst at", [(int(b*n/200), round(float(med[b]), 1)) for b in worst], flush=True)


if __name__ == "__main__":
    for i in map(int, sys.argv[2:]):
        fetch(i) if sys.argv[1] == "fetch" else report(i)
