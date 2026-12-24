"""RF-3D-03 RNF-07 SRS §7.2. Dated, georeferenced imagery to measure on.

imagery.py add ID NAME --type wms|arcgis|xyz --url URL [--layer L] [--res 0.1] [--date D] [--licence T] [--pad 120] [--time T]
imagery.py pin ID NAME --file IMG --gcp 'px,py,lon,lat' ... (4 or more; or px,py,s,d with --sd) [--date D] [--licence T]
imagery.py list ID
imagery.py strip ID NAME --from S --to S [--reach 45] [--px 0.1] --out F.jpg [--sheet] [--cars] [--plain]
imagery.py map ID NAME --at S | --xy X Y  [--span 160] --out F.jpg [--sheet] [--cars] [--plain]

strip unrolls the ground along the reference: station s to the right (labels in
metres), lateral d downwards, positive to the right of travel. Read s and d on
the ruler. map is north-up with local x, y labels.
Magenta is the official F1 position line (OpenF1): one line shared by every lap.
It grazes the apexes, so no wall can cross it.
"""
import argparse, io, json, sys, time, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor
from base import *

AGENT = {"User-Agent": "geographic-catalogue/2.0"}


def pull(url):
    for k in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=60) as r:
                b = r.read()
            im = cv.imdecode(np.frombuffer(b, "u1"), cv.IMREAD_COLOR)
            if im is not None:
                return im
            err = b[:200]
        except Exception as e:
            err = e
        time.sleep(1.5*(k+1))
    print("missing tile", url[:140], err, file=sys.stderr)


def add(a):
    ref = Ref(a.id)
    q = ref.merc(ref.p)
    pad = a.pad/math.cos(math.radians(ref.lat))
    x0, y0 = q.min(0)-pad
    x1, y1 = q.max(0)+pad
    res = a.res/math.cos(math.radians(ref.lat))
    if a.type == "xyz":
        z = min(22, math.ceil(math.log2(156543.03392804097/res)))
        z = min(z, a.zoom or z)
        res = 156543.03392804097/2**z
        o = 20037508.342789244
        c0, c1 = int((x0+o)/res//256), int((x1+o)/res//256)
        r0, r1 = int((o-y1)/res//256), int((o-y0)/res//256)
        x0, y1 = c0*256*res-o, o-r0*256*res
        jobs = [((c-c0)*256, (r-r0)*256, 256, 256, a.url.replace("{z}", str(z)).replace("{x}", str(c)).replace("{y}", str(r)))
                for c in range(c0, c1+1) for r in range(r0, r1+1)]
        w, h = (c1-c0+1)*256, (r1-r0+1)*256
    else:
        w, h = int((x1-x0)/res), int((y1-y0)/res)
        jobs, T = [], 1536
        for i in range(0, w, T):
            for j in range(0, h, T):
                tw, th = min(T, w-i), min(T, h-j)
                b = (x0+i*res, y1-(j+th)*res, x0+(i+tw)*res, y1-j*res)
                if a.type == "wms":
                    p = dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetMap", LAYERS=a.layer, STYLES="", CRS="EPSG:3857",
                             BBOX=",".join(map(str, b)), WIDTH=tw, HEIGHT=th, FORMAT="image/jpeg")
                    if a.time:
                        p["TIME"] = a.time
                else:
                    p = dict(bbox=",".join(map(str, b)), bboxSR=3857, imageSR=3857, size=f"{tw},{th}", format="jpg", f="image")
                    if a.layer:
                        p["layers"] = "show:"+a.layer
                jobs.append((i, j, tw, th, a.url+("&" if "?" in a.url else "?")+urllib.parse.urlencode(p)))
    if w*h > 6e8:
        raise SystemExit(f"{w}x{h} px is too large: raise --res")
    # Skip tiles away from the circuit.
    k = np.column_stack(((q[:, 0]-x0)/res, (y1-q[:, 1])/res))
    m = pad/res
    jobs = [t for t in jobs if ((k[:, 0] > t[0]-m) & (k[:, 0] < t[0]+t[2]+m) & (k[:, 1] > t[1]-m) & (k[:, 1] < t[1]+t[3]+m)).any()]
    out = np.zeros((h, w, 3), "u1")
    with ThreadPoolExecutor(5) as pool:
        for t, im in zip(jobs, pool.map(lambda t: pull(t[4]), jobs)):
            if im is not None:
                out[t[1]:t[1]+t[3], t[0]:t[0]+t[2]] = im[:t[3], :t[2]]
    store(a, out, dict(kind="mosaic", x0=x0, y1=y1, res=res, url=a.url, layer=a.layer))
    print("OK", a.name, w, h, f"{res*math.cos(math.radians(ref.lat)):.3f} m/px", len(jobs), "tiles")


def store(a, im, meta):
    d = WORK/str(a.id)
    d.mkdir(parents=True, exist_ok=True)
    cv.imwrite(str(d/f"{a.name}.jpg"), im, [cv.IMWRITE_JPEG_QUALITY, 92])
    (d/f"{a.name}.json").write_text(json.dumps({**meta, "date": a.date, "licence": a.licence}), "utf-8")


def pin(a):
    ref = Ref(a.id)
    g = np.array([[float(v) for v in t.split(",")] for t in a.gcp])
    xy = ref.xy(g[:, 2], g[:, 3]) if a.sd else ref.local(g[:, 2:])
    if len(g) == 4 or a.affine:
        m, _ = cv.estimateAffine2D(xy.astype("f4"), g[:, :2].astype("f4"), method=cv.RANSAC, ransacReprojThreshold=1e9)
        m = np.vstack((m, [0, 0, 1]))
    else:
        m, _ = cv.findHomography(xy, g[:, :2])
    e = np.column_stack((xy, np.ones(len(xy))))@m.T
    e = np.linalg.norm(e[:, :2]/e[:, 2:]-g[:, :2], axis=1)
    im = cv.imread(a.file)
    scale = math.sqrt(abs(np.linalg.det(m[:2, :2])))
    store(a, im, dict(kind="pinned", m=m.tolist(), gcp=a.gcp))
    print("residual px", np.round(e, 1).tolist(), f"= {e.mean()/scale:.2f} m mean; about {1/scale:.2f} m/px")


def sample(ref, name, xy):
    d = WORK/str(ref.id)
    meta = json.loads((d/f"{name}.json").read_text("utf-8"))
    im = cv.imread(str(d/f"{name}.jpg"))
    if meta["kind"] == "mosaic":
        q = ref.merc(xy)
        u, v = (q[..., 0]-meta["x0"])/meta["res"]-.5, (meta["y1"]-q[..., 1])/meta["res"]-.5
    else:
        e = np.concatenate((xy, np.ones(xy.shape[:-1]+(1,))), -1)@np.array(meta["m"]).T
        u, v = e[..., 0]/e[..., 2], e[..., 1]/e[..., 2]
    # Crop first: remap is limited to 32767 px.
    a, b = max(0, int(u.min())-4), max(0, int(v.min())-4)
    c, e = min(im.shape[1], int(u.max())+5), min(im.shape[0], int(v.max())+5)
    if c-a < 2 or e-b < 2:
        raise SystemExit("outside the image")
    return cv.remap(im[b:e, a:c], (u-a).astype("f4"), (v-b).astype("f4"), cv.INTER_CUBIC)


TINT = dict(concrete=(255, 255, 0), armco=(255, 160, 0), tecpro=(80, 80, 255), tyres=(0, 0, 160), fence=(200, 200, 200), building=(180, 105, 255))


def overlay(a, ref, im, put):
    """put: x, y -> pixel."""
    path = HERE/f"{a.id}/sheet.json"
    line = lambda xy, c, w=2, close=False: cv.polylines(im, [np.rint(put(xy)).astype("i4")], close, c, w, cv.LINE_AA)
    if a.cars:
        import telemetry
        for f in telemetry.cached(a.id):
            for p in np.rint(put(f)).astype("i4")[::2]:
                if 0 <= p[0] < im.shape[1] and 0 <= p[1] < im.shape[0]:
                    im[p[1], p[0]] = (255, 0, 255)
    if not a.sheet or not path.exists():
        return
    d = json.loads(path.read_text("utf-8"))
    from sheet import dense
    e = d.get("edges") or []
    if len(e) > 3:
        s, l, r = dense(ref, e)
        for k in (l, r):
            line(ref.xy(s, k), (0, 255, 0), 1, True)
    for f in d.get("surfaces", []):
        line(ref.points(f), (0, 200, 255), 1, True)
    for f in d.get("structures", []):
        line(ref.points(f), (255, 120, 200), 1, len(f.get("sd") or f.get("xy") or f.get("ll")) > 2)
    for w in d.get("walls", []):
        q = ref.points(w)
        line(q, TINT.get(w["kind"], (255, 255, 255)), 2)
    if len(e) > 3:
        for k in d.get("kerbs", []):
            a0, b0 = k["from"], k["to"]+(ref.length if k["to"] < k["from"] else 0)
            t = np.arange(a0, b0+.5, 1.)
            edge = np.interp(t % ref.length, s, l if k["side"] == "L" else r)
            sg = -1 if k["side"] == "L" else 1
            q = np.vstack((ref.xy(t, edge), ref.xy(t, edge+sg*k["width"])[::-1]))
            line(q, (0, 0, 255), 2, True)
    for t in d.get("turns", []):
        p = put(ref.xy(np.array([t["s"]]), np.array([0.])))[0]
        cv.putText(im, "T"+str(t["n"]), tuple(int(v) for v in p), 0, .9, (0, 255, 255), 2, cv.LINE_AA)


def ink(im, text, at):
    cv.putText(im, text, at, 0, .5, (0, 0, 0), 3, cv.LINE_AA)
    cv.putText(im, text, at, 0, .5, (0, 255, 255), 1, cv.LINE_AA)


def strip(a):
    ref = Ref(a.id)
    to = a.to if a.to > a.frm else a.to+ref.length
    s, d = np.arange(a.frm, to, a.px), np.arange(-a.reach, a.reach, a.px)
    S, D = np.meshgrid(s, d)
    im = sample(ref, a.name, ref.xy(S, D))
    # Overlays go through s, d so they stay consistent on the folded side of a bend.
    def put(xy):
        q = ref.sd(xy)
        q[:, 0] = np.where(q[:, 0] < a.frm-ref.length/2, q[:, 0]+ref.length, q[:, 0])
        q[:, 0] = np.where(q[:, 0] > to+ref.length/2, q[:, 0]-ref.length, q[:, 0])
        return np.column_stack(((q[:, 0]-a.frm)/a.px, (q[:, 1]+a.reach)/a.px))
    overlay(a, ref, im, put)
    if not a.plain:
        gap = 10 if (to-a.frm) < 420 else 50
        for v in np.arange(math.ceil(a.frm/gap)*gap, to, gap):
            x = int((v-a.frm)/a.px)
            cv.line(im, (x, 0), (x, im.shape[0]), (0, 255, 255), 1) if v % (gap*5) == 0 else cv.line(im, (x, 0), (x, 12), (0, 255, 255), 1)
            ink(im, f"{v % ref.length:.0f}", (x+3, 24))
        for v in range(-int(a.reach//5)*5, int(a.reach), 5):
            y = int((v+a.reach)/a.px)
            for x in range(0, im.shape[1], 40):
                cv.line(im, (x, y), (x+(12 if v else 24), y), (0, 255, 255), 1)
            for x in range(4, im.shape[1], 700):
                ink(im, f"d{v:+d}", (x, y-3))
    write(a, im)


def plan(a):
    ref = Ref(a.id)
    c = np.array(a.xy) if a.xy else ref.xy(np.array([a.at]), np.array([0.]))[0]
    h = a.span/2
    n = int(a.span/a.px)
    x, y = np.meshgrid(c[0]-h+(np.arange(n)+.5)*a.px, c[1]+h-(np.arange(n)+.5)*a.px)
    im = sample(ref, a.name, np.stack((x, y), -1))
    put = lambda q: np.column_stack(((q[:, 0]-c[0]+h)/a.px, (c[1]+h-q[:, 1])/a.px))
    overlay(a, ref, im, put)
    if not a.plain:
        gap = 10 if a.span < 420 else 50
        for v in np.arange(math.ceil((c[0]-h)/gap)*gap, c[0]+h, gap):
            k = int((v-c[0]+h)/a.px); cv.line(im, (k, 0), (k, 10), (0, 255, 255), 1); ink(im, f"{v:.0f}", (k+2, 22))
        for v in np.arange(math.ceil((c[1]-h)/gap)*gap, c[1]+h, gap):
            k = int((c[1]+h-v)/a.px); cv.line(im, (0, k), (10, k), (0, 255, 255), 1); ink(im, f"{v:.0f}", (12, k+4))
        m = put(ref.xy(ref.s[::10], np.zeros(len(ref.s[::10]))))
        for (px, py), s in zip(m, ref.s[::10]):
            if 0 <= px < n and 0 <= py < n:
                cv.circle(im, (int(px), int(py)), 2, (0, 255, 255), -1)
                if round(s) % 50 < 10:
                    ink(im, f"s{s:.0f}", (int(px)+4, int(py)))
    write(a, im)


def write(a, im):
    k = 2400/max(im.shape)
    if k < 1:
        im = cv.resize(im, None, fx=k, fy=k, interpolation=cv.INTER_AREA)
    cv.imwrite(a.out, im, [cv.IMWRITE_JPEG_QUALITY, 88])
    print("WROTE", a.out, im.shape[1], im.shape[0])


def main():
    p = argparse.ArgumentParser()
    p.add_argument("cmd", choices=["add", "pin", "list", "strip", "map"])
    p.add_argument("id", type=int)
    p.add_argument("name", nargs="?")
    for f, t in dict(type=str, url=str, layer=str, time=str, date=str, licence=str, file=str, out=str).items():
        p.add_argument("--"+f, type=t)
    p.add_argument("--res", type=float, default=.1)
    p.add_argument("--zoom", type=int)
    p.add_argument("--pad", type=float, default=120)
    p.add_argument("--gcp", nargs="+")
    for f in ("sd", "affine", "sheet", "cars", "plain"):
        p.add_argument("--"+f, action="store_true")
    p.add_argument("--from", dest="frm", type=float, default=0)
    p.add_argument("--to", type=float, default=200)
    p.add_argument("--reach", type=float, default=45)
    p.add_argument("--px", type=float, default=.1)
    p.add_argument("--at", type=float, default=0)
    p.add_argument("--xy", type=float, nargs=2)
    p.add_argument("--span", type=float, default=160)
    a = p.parse_args()
    if a.cmd == "list":
        for f in sorted((WORK/str(a.id)).glob("*.json")):
            m = json.loads(f.read_text("utf-8"))
            print(f.stem, m["kind"], m.get("res"), m.get("date"), m.get("licence"))
        return
    dict(add=add, pin=pin, strip=strip, map=plan)[a.cmd](a)


if __name__ == "__main__":
    main()
