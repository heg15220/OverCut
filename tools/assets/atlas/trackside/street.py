"""RF-3D-02/04 RNF-02/03 SRS §7.2. Lighting, marshals and course furniture."""
from atlasgeo import np, math, shp
from blender_mesh import Batch
from trackside.kit import Frame, panel, brick, _type, rgb
from atlasgeo import cv


def boards(site, sheet):
    """One sheet: 300, 200, 150, 100, 50 plates and two bridge fascias."""
    out = np.full((512, 1024, 3), 245, "u1")
    for i, t in enumerate(("200", "150", "100", "50")):
        im = _type(t, 230, (18, 24, 40), (250, 250, 246))
        w = im.shape[1]
        im = cv.resize(im, (236, 230))
        cell = out[:256, i*256:(i+1)*256]
        cell[:] = (18, 24, 40)
        cell[8:-8, 8:-8] = (250, 250, 246)
        cell[13:243, 10:246] = im
    c = [rgb(v) for v in sheet["wraps"]]
    for k, text in enumerate(("OVERCUT", sheet.get("word") or site.site["name"].upper())):
        strip = out[256+k*128:384+k*128]
        strip[:] = c[k % len(c)]
        ink = (250, 248, 240) if sum(c[k % len(c)]) < 400 else (14, 24, 46)
        im = _type(text, 108, ink, c[k % len(c)])
        s = min(1., 980/im.shape[1])
        im = cv.resize(im, (int(im.shape[1]*s), 108))
        x = (1024-im.shape[1])//2
        strip[10:118, x:x+im.shape[1]] = im
    assert cv.imwrite(str(site.path/"boards.png"), out[:, :, ::-1])


class Street:
    def __init__(self, site, sheet, cor):
        boards(site, sheet)
        self.site, self.sheet, self.cor = site, sheet, cor
        self.metal = Batch("street-metal", roughness=.5, metalness=.45)
        self.solid = Batch("street-solid", roughness=.8)
        self.sign = Batch("street-signs", image="boards.png", roughness=.6)
        self.lamp = Batch("street-lamps", roughness=.4)
        self.count = dict(lamps=0, marshals=0, boards=0, gantries=0)

    def spot(self, s, side, extra):
        """Point behind the wall, or None where the space is taken."""
        c = self.cor
        i = int(round(s)) % len(c.s)
        off = c.wall[side][i]
        if not np.isfinite(off) or c.free[side][i] < off+extra+.5 or c.bridge[i]:
            return None
        p = c.xy[i]+side*c.n[i]*(c.half+off+extra)
        t = np.array([c.n[i][1], -c.n[i][0]])
        return i, p, t, -side*c.n[i], float(self.site.ground.height(p[None])[0])

    def lamps(self):
        spec = self.sheet["lights"]
        gap, high = spec["pitchM"], spec["heightM"]
        race = spec["kind"] == "race"
        for k, s in enumerate(np.arange(gap*.4, self.cor.length-2, gap)):
            side = 1 if k % 2 else -1
            got = self.spot(s, side, 1.15) or self.spot(s, -side, 1.15)
            if not got:
                continue
            _, p, t, n, y = got
            pt = lambda d, h, u=0.: (*(p+n*d+t*u), y+h)
            tone = spec.get("colour", "#8d9496")
            if race:
                # Lattice mast and a head of six fittings aimed at the road.
                for u, d in ((-.35, 0), (.35, 0), (0, -.6)):
                    self.metal.beam(pt(d, -.4, u), pt(d, high, u*.8), .075, tone)
                for j in range(int(high/1.6)):
                    a, b = j*1.6, j*1.6+1.6
                    for (u0, d0), (u1, d1) in (((-.35, 0), (.35, 0)), ((.35, 0), (0, -.6)), ((0, -.6), (-.35, 0))):
                        self.metal.beam(pt(d0, a, u0), pt(d1, b, u1), .035, tone)
                self.metal.beam(pt(.3, high, -2.1), pt(.3, high, 2.1), .12, tone)
                for u in np.linspace(-1.9, 1.9, 6):
                    self.metal.beam(pt(.42, high-.08, u), pt(.75, high-.42, u), .46, "#3b4043", .5, True)
                    self.lamp.beam(pt(.75, high-.42, u), pt(.78, high-.45, u), .4, "#fff6dc", .44, True)
            else:
                for j, (w, h0, h1) in enumerate(((.24, -.2, .9), (.13, .9, high))):
                    self.metal.beam(pt(0, h0), pt(0, h1), w, tone)
                self.metal.beam(pt(0, high), pt(1.7, high+.35), .08, tone)
                self.metal.beam(pt(1.5, high+.3), pt(2.25, high+.36), .3, "#3c4143", .12, True)
                self.lamp.beam(pt(1.6, high+.235), pt(2.15, high+.28), .22, "#fff2cf", .02, True)
            self.count["lamps"] += 1

    def marshals(self):
        """Raised opening in the fence with a light panel and an extinguisher."""
        for s in np.arange(95, self.cor.length-60, self.sheet["marshalM"]):
            got = self.spot(s, -1, .95) or self.spot(s, 1, .95)
            if not got:
                continue
            i, p, t, n, y = got
            q = [p-t*1.2, p+t*1.2]
            side = 1 if np.dot(n, self.cor.n[i]) < 0 else -1
            fr = Frame(q, [y, y], side)
            m = fr.module(0, fr.length)
            brick(self.solid, m, 0, 1, -.75, .55, 0, .28, "#b9bab5")
            for u in (0.02, .98):
                for d in (-.7, .5):
                    self.metal.beam(m(u, d, .28), m(u, d, 2.75), .06, "#e9ebe8")
            brick(self.solid, m, -.04, 1.04, -.85, .75, 2.75, 2.86, self.sheet["accent"])
            brick(self.solid, m, .0, .03, -.7, .5, .3, 1.35, "#e6e7e2")
            brick(self.solid, m, .97, 1., -.7, .5, .3, 1.35, "#e6e7e2")
            brick(self.solid, m, .62, .72, -.55, -.4, .28, .85, "#b3231e")
            # Trackside signalling panel, dark until the race uses it.
            brick(self.solid, m, 1.1, 1.52, .52, .64, 1.5, 2.45, "#15181b")
            brick(self.solid, m, 1.12, 1.5, .64, .645, 1.54, 2.41, "#1f252a", ends=False)
            self.metal.beam(m(1.31, .55, -.2), m(1.31, .55, 1.5), .09, "#7e8689")
            self.count["marshals"] += 1

    def plates(self):
        """Braking boards on the outside before the turns that need them."""
        c = self.cor
        last = -1e3
        for turn in c.corners:
            if abs(turn["angle"]) < .75:
                continue
            clear = (turn["start"]-last) % c.length if last > -1e3 else 400
            last = turn["end"]
            for k, d in enumerate((200, 150, 100, 50)):
                if clear < d+45:
                    continue
                side = -turn["side"]
                got = self.spot(turn["start"]-d, side, -.12)
                if not got:
                    continue
                i, p, t, n, y = got
                top = self.sheet["heightM"]
                # The plate faces oncoming cars, across the wall.
                out = np.array([p-n*.52, p+n*.42])
                back = t*.04
                lo, hi = y+top+.12, y+top+1.06
                u0, u1 = k*.25+.004, k*.25+.246
                left, right = (out[0], out[1]) if side < 0 else (out[1], out[0])
                q = [(*left, lo), (*left, hi), (*right, hi), (*right, lo)]
                # Opaque aluminium backing hides the mirrored digits from a
                # reverse TV camera. The textured face sits 4 cm upstream.
                self.metal.quad(*q, "#9fa5a7")
                self.sign.quad(*[tuple(np.array(v)-np.r_[back, 0]) for v in q][::-1], "#ffffff", [(u0, .496), (u0, .004), (u1, .004), (u1, .496)][::-1])
                self.metal.beam((*((out[0]+out[1])/2), y+top-.3), (*((out[0]+out[1])/2), hi), .06, "#555c60")
                self.count["boards"] += 1

    def gantry(self, s):
        """Box truss over the course on two towers, with a printed fascia."""
        a, b = self.spot(s, -1, 1.3), self.spot(s, 1, 1.3)
        if not a or not b:
            return False
        y = max(a[4], b[4])
        t = a[2]
        lo, hi = y+6.7, y+8.3
        A, B = a[1], b[1]
        tone = "#c3c9ca"
        for p, g in ((A, a[4]), (B, b[4])):
            for u in (-.6, .6):
                for q in (-.45, .45):
                    d = (B-A)/np.linalg.norm(B-A)
                    e = p+t*u+d*q
                    self.metal.beam((*e, g-.4), (*e, hi), .12, tone)
            for h in np.arange(g+.8, hi, 1.5):
                self.metal.beam((*(p-t*.6), h), (*(p+t*.6), h+1.2), .06, tone)
            brick(self.solid, Frame([p-t*1.1, p+t*1.1], [g, g], 1).module(0, 2.2), 0, 1, -.8, .8, 0, .7, "#a9aaa6")
        span = np.linalg.norm(B-A)
        n = max(3, int(span/1.8))
        for u in (-.6, .6):
            for h in (lo, hi):
                self.metal.beam((*(A+t*u), h), (*(B+t*u), h), .11, tone)
            for j in range(n):
                p, q = A+(B-A)*j/n+t*u, A+(B-A)*(j+1)/n+t*u
                self.metal.beam((*p, lo if j % 2 else hi), (*q, hi if j % 2 else lo), .06, tone)
        m0, m1 = A+(B-A)*.12, A+(B-A)*.88
        for u, v0, L, R in ((-.68, .5, m0, m1), (.68, .75, m1, m0)):
            q = [(*(L+t*u), lo), (*(L+t*u), hi), (*(R+t*u), hi), (*(R+t*u), lo)]
            self.sign.quad(*q, "#ffffff", [(0, v0+.248), (0, v0+.002), (1, v0+.002), (1, v0+.248)])
        self.count["gantries"] += 1
        return True

    def finish(self, layer):
        return [b.finish(self.site, layer) for b in (self.metal, self.solid, self.sign, self.lamp)]
