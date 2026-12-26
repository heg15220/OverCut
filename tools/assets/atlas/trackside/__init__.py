"""RF-3D-02/03/04 RNF-02/03/05/07 SRS §7.2. Trackside dressing by venue.

venues.json holds what can be seen at each circuit (wall finish, barrier
family, run-off paint, lights, street fronts) with its source and confidence.
Nothing here is read by the simulator.
"""
from atlasgeo import HERE, load, np, math
from trackside.corridor import Corridor
from trackside.kit import Kit, Frame
from trackside.ground import Surfaces
from trackside.facades import Relief
from trackside.street import Street
from trackside.tunnel import Tunnel

SHEETS = load(HERE/"trackside/venues.json")
PERMANENT = load(HERE/"trackside/permanent.json")


def permanent(site):
    """Closed asphalt road courses. Ovals keep their continuous outer wall."""
    s = site.site
    return s["kind"] == "road" and s["surface"] == "asphalt" and s["closed"] and str(site.id) in PERMANENT


def sheet_for(site):
    own = SHEETS["venues"].get(str(site.id))
    if site.site["kind"] != "street" and not permanent(site):
        return None
    own = own or {}
    base = dict(SHEETS["default"])
    if site.site["kind"] != "street":
        base.update(SHEETS["circuit"])
        base.update(PERMANENT[str(site.id)])
    base.update({k: v for k, v in own.items()})
    base["lights"] = {**SHEETS["default"]["lights"], **own.get("lights", {})}
    if isinstance(base["fronts"], str):
        base["fronts"] = SHEETS["fronts"][base["fronts"]]
    return base


def prepare(site, trees):
    sheet = sheet_for(site)
    if not sheet:
        return None
    if site.surveyed is not None:
        import measured
        return measured.Dressing(site, sheet, trees)
    if site.site["kind"] != "street":
        from trackside.circuit import CircuitDressing
        return CircuitDressing(site, sheet, trees)
    return Dressing(site, sheet, trees)


class Dressing:
    def __init__(self, site, sheet, trees):
        self.site, self.sheet = site, sheet
        self.cor = Corridor(site, sheet, trees)
        self.zone = self.cor.polygon()

    def fronts(self):
        self.relief = Relief(self.site, self.sheet)

    def _segments(self, side, ids, pick):
        """Split a run where the barrier family changes. Shares end points."""
        kind = np.array([pick(i) for i in ids])
        cuts = np.r_[0, np.flatnonzero(kind[1:] != kind[:-1])+1, len(ids)]
        for a, b in zip(cuts, cuts[1:]):
            part = ids[a:min(len(ids), b+1)]
            if len(part) > 2:
                yield kind[a], part

    def build(self, layer, stats):
        site, sheet, cor = self.site, self.sheet, self.cor
        kit, ground, street = Kit(site, sheet), Surfaces(site), Street(site, sheet, cor)
        half = cor.half
        for side in (-1, 1):
            outer = cor.outer(side)
            wall = cor.wall[side]
            deep = np.nan_to_num(wall, nan=0.)
            for ids in cor.runs(side):
                self._paint(ground, side, ids, outer, wall)
                order = ids if side > 0 else ids
                def height(q):
                    return site.ground.upper(q)
                def frame(sel, extra):
                    q = cor.edge(side, sel, extra)
                    keep = np.r_[True, np.linalg.norm(np.diff(q, axis=0), axis=1) > .12]
                    q = q[keep]
                    return Frame(q, height(q), side) if len(q) > 1 else None
                family = lambda i: ("foam" if outer[i] > .42 and deep[i] > sheet["foamFromM"] else "plain")
                back = sheet["barrier"]
                if back == "bales":
                    for name, sel in self._segments(side, order, lambda i: "bales" if outer[i] > .3 else "open"):
                        f2 = frame(sel, -.12) if name == "bales" else None
                        if f2 is not None and f2.length > 5:
                            kit.bales(f2)
                    continue
                fr = frame(order, .28)
                if fr is None:
                    continue
                wraps = sheet["wrapShare"]
                marks = np.interp(np.arange(0, fr.length+4, 4), np.linspace(0, fr.length, len(order)), outer[order])
                def row_of(s, side=side, marks=marks, start=int(order[0])):
                    j = int(s//4)
                    g = (start//4+j)//sheet["wrapRun"]
                    h = (math.sin(g*127.1+side*311.7)*43758.5453) % 1
                    if h < wraps:
                        return 3+int(h/wraps*5) % 5
                    if marks[min(j, len(marks)-1)] > .3:
                        return 2
                    return 1 if sheet["bandAll"] or h > .8 else 0
                if back == "armco":
                    top = kit.armco(fr, sheet["rails"])
                else:
                    top = sheet["heightM"]
                    kit.concrete(fr, top, row_of)
                kit.fence(fr, top, sheet["fenceM"])
                for name, sel in self._segments(side, order, family):
                    if name != "foam":
                        continue
                    f2 = frame(sel, -.12)
                    if f2 is None or f2.length < 5:
                        continue
                    if sheet["cushion"] == "tyres":
                        kit.tyres(f2, 2, sheet["foam"])
                    else:
                        kit.tecpro(f2, sheet["foam"])
        self._gantries(street)
        self._exits(kit)
        tunnel = Tunnel(site, sheet, cor, street.lamp)
        street.count["tunnelM"] = tunnel.build()
        street.lamps()
        street.marshals()
        street.plates()
        out = kit.finish(layer)+ground.finish(layer)+street.finish(layer)+tunnel.finish(layer)+self.relief.finish(layer)
        stats["trackside"] = dict(barrierM={k: round(v) for k, v in kit.metres.items()},
            surfaceM2={k: round(v) for k, v in ground.area.items()}, corners=len(cor.corners), reliefWalls=self.relief.count,
            reliefTriangles=330000-self.relief.left, **street.count, sheet=self.sheet.get("source"))
        return out

    def _paint(self, ground, side, ids, outer, wall):
        cor, sheet = self.cor, self.sheet
        near = .02
        far = wall[ids]
        ground.strip("runoff", cor, side, ids, near, far+.25, sheet["asphalt"], .022)
        # Bands follow the wall, the way they are sprayed at a street venue.
        wide = np.where(outer[ids] > .12, far-1.35, 0)
        off = np.zeros(len(ids))
        bands = sheet["bands"]
        total = sum(b["share"] for b in bands) or 1
        for b in bands:
            size = np.maximum(0, wide)*b["share"]/total
            if b["colour"]:
                ground.strip("runoff", cor, side, ids, 1.3+off, np.where(size > .5, 1.3+off+size, 1.3+off), b["colour"], .031)
            off = off+size
        room = np.minimum(cor.free[side][ids]-.25, far+.55+sheet["pavementM"])
        ground.strip("paving", cor, side, ids, far+.5, room, sheet["pavement"], .03)

    def _gantries(self, street):
        """Named stations, or the middle of the longest straights."""
        cor = self.cor
        spots = self.sheet.get("gantries")
        if spots is None:
            ends = [c["apex"] for c in cor.corners if abs(c["angle"]) > .5]
            gaps = sorted(((b-a) % cor.length, a) for a, b in zip(ends, ends[1:]+ends[:1]))[::-1]
            spots = [a+g*.55 for g, a in gaps[:self.sheet["gantryCount"]] if g > 220]
        for s in spots:
            for shift in (0, 14, -14, 30, -30, 55, -55):
                if street.gantry((s+shift) % cor.length):
                    break

    def _exits(self, kit):
        """Low exit kerbs on the outside, beyond the painted line."""
        from trackside.kit import panel
        cor, tones = self.cor, self.sheet["kerb"]
        step = 1.6
        for c in cor.corners:
            if abs(c["angle"]) < .5:
                continue
            side = -c["side"]
            span = min(46, 16+c["radius"]*.35)
            a = c["apex"]+min(16, (c["end"]-c["apex"])*.55)
            n = int(span/step)
            for i in range(n):
                s0, s1 = a+i*step, a+(i+1)*step
                w = lambda s: 1.15*min(1, (s-a)/6, (a+span-s)/6)
                rows = []
                for s in (s0, s1):
                    k = int(round(s)) % len(cor.s)
                    room = cor.wall[side][k]
                    wide = max(0, min(w(s), (room if np.isfinite(room) else 0)-.35))
                    row = []
                    for t, h in ((-.02, .012), (.22, .045), (.8, .06), (1., .018)):
                        p = cor.xy[k]+side*cor.n[k]*(cor.half+wide*t)
                        row.append((p[0], p[1], h, wide))
                    rows.append(row)
                if min(rows[0][0][3], rows[1][0][3]) < .15:
                    continue
                pts = np.array([[p[:2] for p in r] for r in rows])
                y = self.site.ground.upper(pts.reshape(-1, 2)).reshape(2, 4)
                tone = tones[(i//self.sheet["kerbRun"]) % len(tones)]
                for j in range(3):
                    q = [(*pts[r][m], y[r][m]+rows[r][m][2]) for r, m in ((0, j), (0, j+1), (1, j+1), (1, j))]
                    kit.kerb.quad(*(q if side < 0 else q[::-1]), tone)
