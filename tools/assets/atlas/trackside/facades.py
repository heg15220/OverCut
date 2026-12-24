"""RF-3D-02/04 RNF-02/03/07 SRS §7.2. Street fronts with real depth.

Applied to the elevations that a car or a TV camera can see from the course.
Footprint, height and floors are the mapped values. The order, spacing and
colour of the openings follow the district sheet and are art direction.
"""
from atlasgeo import np, cv, math, shp
from blender_mesh import Batch


def tiles(site):
    rng = np.random.default_rng(90210)
    n = 512
    y, x = np.mgrid[:n, :n]
    grit = rng.standard_normal((n, n), dtype="f4")
    low = cv.resize(rng.standard_normal((9, 9), dtype="f4"), (n, n), interpolation=cv.INTER_CUBIC)
    low[-60:] = low[-60:]*np.linspace(1, 0, 60)[:, None]+low[0]*np.linspace(0, 1, 60)[:, None]
    ch, cw = 64, 128
    row = y//ch
    xx = (x+row % 2*cw//2) % n
    block = rng.normal(0, 9, (8, 4))[row, xx//cw]
    ashlar = 222+block+grit*4+low*4
    joint = (y % ch < 3) | (xx % cw < 3)
    ashlar[joint] = 160+grit[joint]*4
    ashlar[(y % ch == 3) | (xx % cw == 3)] += 14
    plaster = 226+grit*4.5+low*6
    out = np.hstack((ashlar, plaster))
    assert cv.imwrite(str(site.path/"stone.png"), np.repeat(np.clip(out, 0, 255).astype("u1")[..., None], 3, 2))
    # Four panes: sky gradient, blinds, curtains, dark interior.
    g = np.zeros((256, 512, 3), "f4")
    yy, xx = np.mgrid[:256, :128]
    for k in range(4):
        v = np.stack([66+66*yy/255., 92+60*yy/255., 104+54*yy/255.], -1)*(.62+.1*k)
        v += (np.sin((xx+yy*.45)/23.)*5)[..., None]
        if k == 1:
            slat = yy < 150
            v[slat] = (np.array([176, 172, 160])*(.86+.14*(yy % 9 > 1))[..., None])[slat]
        if k == 2:
            c = (xx < 34) | (xx > 94)
            v[c] = (np.array([150, 141, 128])*(.8+.2*np.abs(np.sin(xx/3.4)))[..., None])[c]
        v[yy < 12] *= .5
        g[:, k*128:(k+1)*128] = v
    assert cv.imwrite(str(site.path/"panes.png"), np.clip(g[:, :, ::-1], 0, 255).astype("u1"))


class Relief:
    """Budgeted detail for the walls that face the course."""
    def __init__(self, site, sheet, reach=88., budget=330000):
        tiles(site)
        self.site, self.sheet, self.reach = site, sheet, reach
        self.left = budget
        self.stone = Batch("relief-walls", image="stone.png", repeat=True, roughness=.86)
        self.glass = Batch("relief-glass", image="panes.png", roughness=.16, metalness=.1)
        self.trim = Batch("relief-trim", roughness=.7)
        self.fine = Batch("relief-metal", roughness=.5, metalness=.4)
        self.count = 0
        self.styles = sheet["fronts"]

    def style(self, seed, floors, sub):
        tall = floors >= 9 or "office" in sub
        pool = [s for s in self.styles if bool(s.get("tower")) == tall] or self.styles
        weight = np.cumsum([s.get("share", 1) for s in pool])
        return pool[int(np.searchsorted(weight, (seed*.618034 % 1)*weight[-1], side="right"))]

    def wants(self, a, b, height):
        if self.left <= 0 or height < 3.2:
            return False
        dx, dz = b-a
        size = math.hypot(dx, dz)
        if size < 2.4:
            return False
        mid = (a+b)/2
        d, i = self.site.ground.tree.query(mid)
        if d > self.reach+size/2:
            return False
        near = self.site.track.distance(shp.LineString([a, b]))
        if near > self.reach:
            return False
        to = self.site.ribbons[i, :2]-mid
        return (to[0]*dz-to[1]*dx)/size > -.12*np.linalg.norm(to)

    def build(self, a, b, base, top, floors, seed, sub="", tint=None, foot=None):
        st = self.style(seed, floors, sub)
        t = (b-a)/max(1e-6, math.hypot(*(b-a)))
        n = np.array([t[1], -t[0]])
        size = math.hypot(*(b-a))
        before = sum(len(q.tris) for q in (self.stone, self.glass, self.trim, self.fine))
        def P(u, y, d=0.):
            return (a[0]+t[0]*u+n[0]*d, a[1]+t[1]*u+n[1]*d, y)
        half = .5 if st.get("finish", "stone") == "plaster" else 0.
        walls = st["walls"]
        wall = tint or walls[seed % len(walls)]
        trim = st.get("trim", "#ded6c6")
        frame = st.get("frame", "#3a3f42")
        # Each course of the sheet is 4 m wide. Repeat by whole panels so the
        # half sheet that holds the other finish never bleeds into this one.
        def face(u0, u1, y0, y1, d=0., tone=wall):
            if u1-u0 < .004 or y1-y0 < .004:
                return
            x = u0
            while x < u1-1e-6:
                k = math.floor(x/4+1e-6)
                e = min(u1, (k+1)*4)
                s0, s1 = half+.002+.496*(x/4-k), half+.002+.496*(e/4-k)
                self.stone.quad(P(x, y0, d), P(x, y1, d), P(e, y1, d), P(e, y0, d), tone,
                                [(s0, -y0/4), (s0, -y1/4), (s1, -y1/4), (s1, -y0/4)])
                x = e
        def box(q, u0, u1, y0, y1, d0, d1, tone, back=False):
            q.quad(P(u0, y0, d1), P(u0, y1, d1), P(u1, y1, d1), P(u1, y0, d1), tone)
            q.quad(P(u0, y1, d1), P(u0, y1, d0), P(u1, y1, d0), P(u1, y1, d1), tone)
            q.quad(P(u0, y0, d0), P(u0, y0, d1), P(u1, y0, d1), P(u1, y0, d0), tone)
            q.quad(P(u0, y0, d0), P(u0, y1, d0), P(u0, y1, d1), P(u0, y0, d1), tone)
            q.quad(P(u1, y0, d1), P(u1, y1, d1), P(u1, y1, d0), P(u1, y0, d0), tone)
        def pane(u0, u1, y0, y1, d, k):
            e, m = .004, .012
            self.glass.quad(P(u0, y0, d), P(u0, y1, d), P(u1, y1, d), P(u1, y0, d), "#ffffff",
                            [(k*.25+e, 1-m), (k*.25+e, m), (k*.25+.25-e, m), (k*.25+.25-e, 1-m)])
        def reveal(u0, u1, y0, y1, r, tone):
            q = self.trim
            q.quad(P(u0, y0, -r), P(u0, y0, 0), P(u0, y1, 0), P(u0, y1, -r), tone)
            q.quad(P(u1, y0, -r), P(u1, y1, -r), P(u1, y1, 0), P(u1, y0, 0), tone)
            q.quad(P(u0, y0, -r), P(u1, y0, -r), P(u1, y0, 0), P(u0, y0, 0), tone)
            q.quad(P(u0, y1, -r), P(u0, y1, 0), P(u1, y1, 0), P(u1, y1, -r), tone)
        rnd = lambda *k: (math.sin(seed*12.9898+sum((i+1)*78.233*v for i, v in enumerate(k)))*43758.5453) % 1.
        floors = max(1, int(floors))
        fh = (top-base)/floors
        close = self.site.track.distance(shp.LineString([a, b])) < 34

        if foot is not None and base-foot > .02:
            # Retained base on a slope: coursed stone with a plinth cap.
            face(0, size, foot, base, .04, st.get("plinth", trim))
            box(self.trim, 0, size, base-.12, base+.02, 0, .1, trim)

        if st.get("tower"):
            # Unitised curtain wall. Mullions are solid, spandrels are set back.
            bays = max(1, round(size/st.get("bay", 3.)))
            w = size/bays
            detail = close or floors < 26
            for f in range(floors):
                y0, y1 = base+f*fh, base+(f+1)*fh
                sill = y0+fh*st.get("spandrel", .24)
                face(0, size, y0, sill, .0, wall)
                if detail:
                    for i in range(bays):
                        pane(i*w, (i+1)*w, sill, y1, -.05, int(rnd(f, i)*3.99))
                else:
                    pane(0, size, sill, y1, -.05, int(rnd(f)*1.5)*3)
            if detail:
                for i in range(bays+1):
                    u = min(size-.05, max(.05, i*w))
                    box(self.fine, u-.045, u+.045, base, top, -.05, .16, frame)
        else:
            bay = st.get("bay", 3.2)
            bays = max(1, round(size/bay))
            w = size/bays
            ground = st.get("ground", "shops") if floors > 1 and fh > 2.5 else None
            r = st.get("reveal", .28)
            for f in range(floors):
                y0, y1 = base+f*fh, base+(f+1)*fh
                if f == 0 and ground == "arcade" and close:
                    pier = min(.42*w, .8)
                    crown = y1-.35
                    spring = crown-(w-pier)/2*.92
                    if spring > y0+1.2:
                        for i in range(bays):
                            u0, u1 = i*w+pier/2, (i+1)*w-pier/2
                            face(i*w, u0, y0, y1)
                            face(u1, (i+1)*w, y0, y1)
                            arc = [(u0+(u1-u0)*(1-math.cos(k*math.pi/8))/2, spring+(crown-spring)*math.sin(k*math.pi/8)) for k in range(9)]
                            for (p0, h0), (p1, h1) in zip(arc, arc[1:]):
                                self.trim.quad(P(p0, h0), P(p0, y1), P(p1, y1), P(p1, h1), wall)
                                self.trim.quad(P(p0, h0, -1.1), P(p0, h0), P(p1, h1), P(p1, h1, -1.1), trim)
                            self.trim.quad(P(u0, y0, -1.1), P(u0, y0), P(u0, spring), P(u0, spring, -1.1), trim)
                            self.trim.quad(P(u1, y0, -1.1), P(u1, spring, -1.1), P(u1, spring), P(u1, y0), trim)
                            pane(u0, u1, y0, crown, -1.1, 3)
                        box(self.trim, 0, size, y1-.12, y1+.12, 0, .22, trim)
                        continue
                if f == 0 and ground:
                    head = y1-min(.7, fh*.2)
                    face(0, size, head, y1)
                    for i in range(bays):
                        u0, u1 = i*w+.24, (i+1)*w-.24
                        face(i*w, u0, y0, head)
                        face(u1, (i+1)*w, y0, head)
                        reveal(u0, u1, y0, head, .35, trim)
                        pane(u0, u1, y0+.45, head, -.35, int(rnd(i, 7)*3.99))
                        box(self.trim, u0, u1, y0, y0+.45, -.35, -.22, frame)
                        if close:
                            box(self.fine, (u0+u1)/2-.03, (u0+u1)/2+.03, y0+.45, head, -.35, -.27, frame)
                            if rnd(i, 3) < st.get("awning", 0):
                                c = st.get("awnings", ["#8c2f2b"])
                                c = c[int(rnd(i//3, 5)*len(c)) % len(c)]
                                self.trim.quad(P(u0, head-.75, 1.15), P(u0, head-.02, .02), P(u1, head-.02, .02), P(u1, head-.75, 1.15), c)
                                self.trim.quad(P(u0, head-.98, 1.15), P(u0, head-.75, 1.15), P(u1, head-.75, 1.15), P(u1, head-.98, 1.15), c)
                    box(self.trim, 0, size, y1-.1, y1+.1, 0, .16, trim)
                    continue
                ww = min(w-.5, st.get("window", [1.25, 1.75])[0])
                wh = min(fh-.75, st.get("window", [1.25, 1.75])[1])
                if ww < .4 or wh < .5:
                    face(0, size, y0, y1)
                    continue
                balcony = rnd(f, 1) < st.get("balcony", 0)
                sill = y0+(.12 if balcony else max(.45, (fh-wh)*.52))
                head = min(y1-.3, sill+wh+(.55 if balcony else 0))
                face(0, size, y0, sill)
                face(0, size, head, y1)
                for i in range(bays):
                    c = (i+.5)*w
                    u0, u1 = c-ww/2, c+ww/2
                    face(i*w, u0, sill, head)
                    face(u1, (i+1)*w, sill, head)
                    reveal(u0, u1, sill, head, r, trim)
                    pane(u0, u1, sill, head, -r, int(rnd(f, i, 2)*3.99))
                    if close:
                        box(self.fine, c-.03, c+.03, sill, head, -r, -r+.06, frame)
                        box(self.trim, u0-.1, u1+.1, sill-.09, sill, 0, .11, trim)
                        if st.get("lintel", True):
                            box(self.trim, u0-.14, u1+.14, head, head+.2, 0, .09, trim)
                        if st.get("shutters"):
                            c2 = st["shutters"][seed % len(st["shutters"])]
                            for q0, q1 in ((u0-ww*.48, u0-.03), (u1+.03, u1+ww*.48)):
                                if q0 > i*w and q1 < (i+1)*w:
                                    box(self.trim, q0, q1, sill, head, 0, .05, c2)
                    if balcony and (st.get("run", False) is False):
                        self._balcony(P, box, u0-.35, u1+.35, sill-.12, st, trim, close)
                if balcony and st.get("run"):
                    self._balcony(P, box, .15, size-.15, sill-.12, st, trim, close)
                if st.get("course") and f % st["course"] == 0:
                    box(self.trim, 0, size, y1-.09, y1+.09, 0, .12, trim)
        # Cornice in two steps and a parapet, closed on both ends.
        k = st.get("cornice", .3)
        if k:
            box(self.trim, 0, size, top-.42, top-.2, 0, k*.55, trim)
            box(self.trim, 0, size, top-.2, top+.02, -.1, k, trim)
            box(self.trim, 0, size, top+.02, top+.55, -.22, .02, wall)
        self.left -= (sum(len(q.tris) for q in (self.stone, self.glass, self.trim, self.fine))-before)//3
        self.count += 1
        return True

    def _balcony(self, P, box, u0, u1, y, st, trim, close):
        d = st.get("balconyM", .95)
        box(self.trim, u0, u1, y-.14, y, 0, d, trim)
        if st.get("balustrade") == "glass":
            box(self.fine, u0, u1, y+.02, y+1.02, d-.05, d-.02, "#a9c3c9")
            return
        rail = st.get("rail", "#2f3335")
        box(self.fine, u0, u1, y+.98, y+1.03, d-.07, d-.02, rail)
        if close:
            n = max(2, int((u1-u0)/.34))
            for i in range(n+1):
                u = u0+.02+(u1-u0-.04)*i/n
                self.fine.beam(P(u, y, d-.045), P(u, y+1., d-.045), .022, rail)
        else:
            box(self.fine, u0, u1, y+.45, y+.5, d-.07, d-.02, rail)

    def finish(self, layer):
        return [b.finish(self.site, layer) for b in (self.stone, self.glass, self.trim, self.fine)]
