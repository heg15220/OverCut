"""RF-3D-02/03 RNF-02/03/07 SRS §7.2. Miami International Autodrome, 2025.

Stadium, pit building, suites, stands, bridges, marina and beach of the race
weekend. Plans, heights and colours come from fieldwork/7/sheet.json. Its
sources: Miami-Dade County aerial photography (mdc26), the F1 aerial of 2024
(air24), the campus plan of the 2025 media kit (kit25), the photographs of
the 2024 and 2025 start on Wikimedia Commons (grid24, start25, CC BY-SA 4.0),
the 2025 start at Turn 1 (t1_25), the 2022 track walk (walk22) and the 2016
fact sheet of the stadium (dolphins16). Photographs were only looked at. No
sponsor, team or artwork is reproduced: lettering is plain place names.
Furniture, tents and boats inside each measured plan are interpretations.
"""
from atlasgeo import np, shp, math, polygons
from blender_mesh import Batch
from venues.city import City

OWN = {"footbridge", "pit_building", "hospitality", "landmark", "screen", "canopy",
       "Training complex hall (W3)", "Cable car station west", "Cable car station centre", "Cable car tower",
       "Start platform and control cabin"}
WHITE, SHELL, STEEL, DARK, NAVY = "#eeeeea", "#dcdcd6", "#a7abad", "#23282d", "#1d2f5f"
GLASS, TEAL, PINK, WOOD = "#26323a", "#2b9aa6", "#e3a3b6", "#a9763f"
GOLD = "#dca42b"


def scene(points):
    """Sheet metres (east, north) to scene metres (east, south)."""
    p = np.asarray(points, float)
    return p*(1, -1)


class Town(City):
    def panel(self, a, b, c, d, out, tint, mat="painted"):
        """Quad turned so that it is seen from the direction `out`."""
        a, b, c, d = (np.asarray(p, float) for p in (a, b, c, d))
        f = np.array([1., -1., 1.])
        n = np.cross((b-a)*f, (c-a)*f)
        if n@n < 1e-10:
            n = np.cross((c-a)*f, (d-a)*f)
        if n@(np.asarray(out, float)*f) < 0:
            a, b, c, d = d, c, b, a
        self.m[mat].quad(tuple(a), tuple(b), tuple(c), tuple(d), tint)

    def cloth(self, a, b, c, d, tint, under="#c9ccca", gap=.06, mat="painted"):
        """Thin sheet with a top and an underside."""
        low = [np.asarray(p, float)-(0, 0, gap) for p in (a, b, c, d)]
        self.panel(a, b, c, d, (0, 0, 1), tint, mat)
        self.panel(*low, (0, 0, -1), under, mat)

    def board(self, text, centre, out, wide, low, high, ground, ink):
        """Lettering on an upright panel facing `out`."""
        n = np.asarray(out, float)/np.hypot(*out)
        t = np.array([-n[1], n[0]])*wide/2
        a, b = np.asarray(centre, float)-t, np.asarray(centre, float)+t
        self.art.append((text, ((*a, low), (*a, high), (*b, high), (*b, low)), ground, ink))

    def lying(self, text, low, high, ground, ink):
        """Lettering on a roof, between its lower and upper edges."""
        a, b = (np.asarray(p, float) for p in low)
        c, d = (np.asarray(p, float) for p in high)
        f = np.array([1., -1., 1.])
        if np.cross((c-a)*f, (d-a)*f)[2] < 0:       # reader's right comes first
            a, b, c, d = b, a, d, c
        self.art.append((text, tuple(tuple(p) for p in (a, c, d, b)), ground, ink))

    def signs(self):
        """City.signs for panels of any slope, one row of the sheet each text."""
        if not self.art:
            return []
        from atlasgeo import cv
        from trackside.kit import _type, rgb
        tall, wide = 96, 2048
        looks = []
        for text, q, ground, ink in self.art:
            shape = round(math.dist(q[0], q[3])/math.dist(q[0], q[1]), 1)
            if (text, shape, ground, ink) not in looks:
                looks.append((text, shape, ground, ink))
        n = len(looks)
        sheet = np.zeros((tall*n, wide, 3), "u1")
        for i, (text, shape, ground, ink) in enumerate(looks):
            line = np.empty((tall, wide, 3), "u1")
            line[:] = rgb(ground)
            w = _type(text, tall-12, rgb(ink), rgb(ground))
            fit = min(wide-20, max(8, round(w.shape[1]*wide/(tall*shape))))
            w = cv.resize(w, (fit, tall-12), interpolation=cv.INTER_AREA)
            line[6:6+len(w), (wide-fit)//2:(wide-fit)//2+fit] = w
            sheet[i*tall:(i+1)*tall] = line
        board = Batch("city-signs", image="city-signs.png", roughness=.6)
        for text, q, ground, ink in self.art:
            i = looks.index((text, round(math.dist(q[0], q[3])/math.dist(q[0], q[1]), 1), ground, ink))
            v0, v1 = self.sign_row(i, n)
            board.quad(*q, "#ffffff", [(1, v0), (1, v1), (0, v1), (0, v0)])
        assert cv.imwrite(str(self.site.path/"city-signs.png"), sheet[:, :, ::-1])
        return [board.finish(self.site, self.layer)]

    def parasol(self, p, r, h, tint, y=None):
        y = self.ground(p) if y is None else y
        self.beam((*p, y), (*p, y+h+.3), .07, "#d8d5cc", "painted")
        k = 8
        a = np.arange(k)*math.tau/k
        q = np.asarray(p)+np.column_stack((np.cos(a), np.sin(a)))*r
        for i in range(k):
            j = (i+1) % k
            tip, u, v = (*p, y+h+.55), (*q[i], y+h), (*q[j], y+h)
            self.m["painted"].add((tip, v, u), (0, 2, 1), tint)
            self.m["painted"].add((tip, v, u), (0, 1, 2), "#8f8f8a")

    def palm(self, p, high, rng):
        """Royal palm: pale trunk, green crownshaft, arched fronds."""
        y = self.ground(p)-.2
        lean = rng.normal(0, .25, 2)
        q = np.asarray(p)+lean
        self.beam((*p, y), (*q, y+high*.8), .42, "#b0aa9c", "stone")
        self.beam((*q, y+high*.8), (*q, y+high), .3, "#6f9150", "stone")
        k = 10
        for i in range(k):
            a = math.tau*(i+rng.uniform(-.25, .25))/k
            u = np.array([math.cos(a), math.sin(a)])
            s = np.array([-u[1], u[0]])
            rise, run = rng.uniform(.5, 1.5), rng.uniform(1.4, 1.8)
            line = [(0, 0, .16), (run, rise, .85), (run*2, rise*.25-.5, .16)]
            tint = ("#4f7a37", "#5c8740", "#446b33")[i % 3]
            for (r0, h0, w0), (r1, h1, w1) in zip(line[:-1], line[1:]):
                b = [(*(q+u*r0-s*w0), y+high+h0), (*(q+u*r1-s*w1), y+high+h1), (*(q+u*r1+s*w1), y+high+h1), (*(q+u*r0+s*w0), y+high+h0)]
                self.panel(*b, (0, 0, 1), tint, "stone")
                self.panel(*b, (0, 0, -1), "#3a5a2b", "stone")


class Frame:
    """Local metres: x along u, y towards the course, h above the datum."""
    def __init__(self, g, centre, u, towards=None, y=None):
        self.g, self.c, self.u = g, np.asarray(centre, float), np.asarray(u, float)/np.hypot(*u)
        self.v = np.array([-self.u[1], self.u[0]])
        if towards is not None and (np.asarray(towards)-self.c)@self.v < 0:
            self.v = -self.v
        self.y = g.ground(self.c) if y is None else y

    def xy(self, x, y):
        return self.c+self.u*x+self.v*y

    def __call__(self, x, y, h):
        return (*self.xy(x, y), self.y+h)

    def way(self, x, y, h=0.):
        return (*(self.u*x+self.v*y), h)

    def quad(self, a, b, c, d, out, tint, mat="painted"):
        self.g.panel(self(*a), self(*b), self(*c), self(*d), self.way(*out), tint, mat)

    def cloth(self, a, b, c, d, tint, under="#c9ccca", mat="painted"):
        self.g.cloth(self(*a), self(*b), self(*c), self(*d), tint, under, mat=mat)

    def box(self, x0, x1, y0, y1, h0, h1, tint, mat="painted", roof=None, skip=""):
        q = self.quad
        if "f" not in skip:
            q((x0, y1, h0), (x0, y1, h1), (x1, y1, h1), (x1, y1, h0), (0, 1), tint, mat)
        if "b" not in skip:
            q((x0, y0, h0), (x0, y0, h1), (x1, y0, h1), (x1, y0, h0), (0, -1), tint, mat)
        if "l" not in skip:
            q((x0, y0, h0), (x0, y0, h1), (x0, y1, h1), (x0, y1, h0), (-1, 0), tint, mat)
        if "r" not in skip:
            q((x1, y0, h0), (x1, y0, h1), (x1, y1, h1), (x1, y1, h0), (1, 0), tint, mat)
        if "t" not in skip:
            q((x0, y0, h1), (x1, y0, h1), (x1, y1, h1), (x0, y1, h1), (0, 0, 1), roof or tint, mat)
        if "u" not in skip:
            q((x0, y0, h0), (x1, y0, h0), (x1, y1, h0), (x0, y1, h0), (0, 0, -1), tint, mat)

    def beam(self, a, b, wide, tint, mat="metal", deep=None):
        self.g.beam(self(*a), self(*b), wide, tint, mat, deep)

    def rail(self, a, b, h, bay=2.4, tint=SHELL, pane=None):
        """Handrail on posts; `pane` fills it."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        n = max(1, round(math.dist(a, b)/bay))
        for i in range(n+1):
            p = a+(b-a)*i/n
            self.beam((*p, h), (*p, h+1.1), .05, tint)
        self.beam((*a, h+1.1), (*b, h+1.1), .07, tint)
        if pane:
            d = np.array([-(b-a)[1], (b-a)[0]])/math.dist(a, b)
            q = ((*a, h+.12), (*a, h+.95), (*b, h+.95), (*b, h+.12))
            self.quad(*q, (*d, 0), pane, "glass")
            self.quad(*q, (*-d, 0), pane, "glass")
        else:
            self.beam((*a, h+.55), (*b, h+.55), .04, tint)


def of(g, item, towards=None):
    """Frame, length and depth of a rectangular entry."""
    poly = g.plan(item)
    c, u, v, long, deep = g.axes(poly)
    if towards is None:
        look = g.survey.facing(item)
        towards = c+look if look is not None else np.asarray(g.site.track.interpolate(g.site.track.project(shp.Point(c))).coords[0])
    return Frame(g, c, u, towards), long, deep


# ------------------------------------------------------------------ stadium
def ring(hx, hy, n=48, power=3.2):
    a = (np.arange(n)+.5)*math.tau/n
    c, s = np.cos(a), np.sin(a)
    r = (np.abs(c)**power+np.abs(s)**power)**(-1/power)
    return np.column_stack((c*r*hx, s*r*hy))


def stadium(g):
    import landmarks
    from landmarks.geometry import frame
    r = landmarks.CATALOG["7"][0]
    c, u, _ = frame(g.site, r)
    f = Frame(g, c, u, towards=g.site.frames[0, :2])
    W, D, H = r["widthM"]/2, r["depthM"]/2, r["roofM"]
    legs = [np.array(((g.site.local(p)-c)@f.u, (g.site.local(p)-c)@f.v)) for p in r["legs"]]
    ox, oy = (-71.5, 65.), (-39., 44.5)         # opening, read on mdc26
    out = [(-W, -D), (W, -D), (W, D), (-W, D)]
    hole = [(ox[0], oy[0]), (ox[1], oy[0]), (ox[1], oy[1]), (ox[0], oy[1])]
    S, LOW = 27., 40.4
    soft = [(x-math.copysign(S, x), y-math.copysign(S, y)) for x, y in out]
    faces = [(0, -1), (1, 0), (0, 1), (-1, 0)]
    for i, n in enumerate(faces):
        j = (i+1) % 4
        a, b, p, q = out[i], out[j], hole[i], hole[j]
        f.quad((*a, H), (*b, H), (*q, H), (*p, H), (0, 0, 1), "#f3f3f0")
        f.quad((*a, H-.5), (*a, H), (*b, H), (*b, H-.5), n, "#e4e5e2")
        # Closed pale soffit rising to a sharp edge, in long panels.
        s, t = soft[i], soft[j]
        k = 12
        for m in range(k):
            w = lambda A, B, z: np.array(A)+(np.array(B)-A)*z
            f.quad((*w(a, b, m/k), H-.5), (*w(a, b, (m+1)/k), H-.5), (*w(s, t, (m+1)/k), LOW), (*w(s, t, m/k), LOW),
                   (*n, -3), ("#cfd2d1", "#cacdcd")[m % 2])
        f.quad((*s, LOW), (*s, H-2), (*t, H-2), (*t, LOW), (-n[0], -n[1]), "#8d9294")
        f.quad((*s, H-2), (*t, H-2), (*q, H-2), (*p, H-2), (0, 0, -1), "#6f7578", "metal")
        f.quad((*p, H-2), (*p, H), (*q, H), (*q, H-2), (-n[0], -n[1]), SHELL)
        # Glazed strips beside the opening, laid as panels.
        d = np.array(n, float)
        size = math.dist(p, q)
        t0 = (np.array(q)-p)/size
        k = round(size/4.6)
        for m in range(k):
            e0 = np.array(p)+t0*size*(m+.04)/k+d*1.6
            e1 = np.array(p)+t0*size*(m+.96)/k+d*1.6
            f.quad((*e0, H+.09), (*e1, H+.09), (*(e1+d*11.5), H+.09), (*(e0+d*11.5), H+.09), (0, 0, 1), ("#8fa9bb", "#9db4c4")[m % 2], "glass")
        # Steel frames under the open part of the roof.
        size = math.dist(s, t)
        t1 = (np.array(t)-s)/size
        depth = abs((np.array(s)-p)@d)
        for z in np.arange(12, size-8, 15.5):
            a0 = np.array(s)+t1*z
            pts = [a0-d*depth*w for w in np.linspace(0, .97, 6)]
            f.beam((*pts[0], LOW+.4), (*pts[-1], LOW+2.4), .5, "#c3c7c7")
            for m in range(5):
                f.beam((*pts[m], LOW+.4+.4*m), (*pts[m+1], H-2.3), .26, "#b3b8b8")
        # Curved truss hanging below each edge.
        half = 48 if i % 2 == 0 else 44
        mid, back = (np.array(s)+t)/2, d*.6
        line = [(z, LOW-10.4*(1-(z/half)**2)) for z in np.linspace(-half, half, 17)]
        for (z0, h0), (z1, h1) in zip(line[:-1], line[1:]):
            f.beam((*(mid+t1*z0+back), h0), (*(mid+t1*z1+back), h1), .62, "#eceeec")
        for m, (z, h) in enumerate(line[1:-1], 1):
            if abs(z) < 28:
                f.beam((*(mid+t1*z+back), h), (*(mid+t1*z), LOW), .3, "#eceeec")
            else:
                for o in (-2, 2):
                    f.beam((*(mid+t1*z+back), h), (*(mid+t1*(z+o)), LOW), .26, "#eceeec")
        # Two concrete columns per side with raking struts to the roof.
        for o in (-1, 1):
            z = o*(57 if i % 2 == 0 else 50)
            p0 = mid+t1*z
            low = float(g.site.ground.height(f.xy(*p0)[None])[0])-f.y-.6
            f.box(p0[0]-2.5, p0[0]+2.5, p0[1]-2.5, p0[1]+2.5, low, LOW+1.5, "#bdbbb4", "stone", skip="ut")
            for e in (-1, 1):
                f.beam((*p0, LOW-9), (*(p0+t1*e*11-d*7), LOW), .55, "#d5d8d7")
    for p in legs:
        away = np.sign(p)
        spire = [(-24., .5), (-16, 1.5), (0, 2.55), (43.4, 1.2), (43.6, 1.75), (46.4, 1.6), (46.6, .75), (r["heightM"]-H, .1)]
        k = 12
        a = np.arange(k)*math.tau/k
        unit = np.column_stack((np.cos(a), np.sin(a)))
        for (h0, r0), (h1, r1) in zip(spire[:-1], spire[1:]):
            for m in range(k):
                n0, n1 = unit[m], unit[(m+1) % k]
                f.quad((*(p+n0*r0), H+h0), (*(p+n1*r0), H+h0), (*(p+n1*r1), H+h1), (*(p+n0*r1), H+h1), (*(n0+n1), 0), "#f1f1ee")
        k = 20
        a = np.arange(k)*math.tau/k
        unit = np.column_stack((np.cos(a), np.sin(a)))
        for m in range(k):
            n0, n1 = unit[m], unit[(m+1) % k]
            f.quad((*(p+n0*12.6), H+.12), (*(p+n1*12.6), H+.12), (*(p+n1*2.5), H+1.7), (*(p+n0*2.5), H+1.7), (0, 0, 1), ("#93abb9", "#a9bcc6")[m % 2], "glass")
            if m % 2 == 0:
                f.beam((*(p+n0*12.7), H+.2), (*(p+n0*2.4), H+1.8), .22, "#e8eae8")
        edge = [(away[0]*(W-8), p[1]+away[1]*3), (away[0]*(W-8), p[1]+away[1]*7), (p[0]+away[0]*3, away[1]*(D-8)), (p[0]+away[0]*7, away[1]*(D-8)),
                (p[0]-away[0]*26, p[1]-away[1]*27), (p[0]-away[0]*30, p[1]-away[1]*23), (p[0]-away[0]*46, p[1]+away[1]*6), (p[0]+away[0]*4, p[1]-away[1]*44)]
        for q in edge:
            f.beam((*p, H+45), (*q, H+.1), .2, "#e3e6e5")
        # Raking legs below the roof, from the foot of the mast.
        for q in ((away[0]*(W-S), p[1]-away[1]*20), (p[0]-away[0]*20, away[1]*(D-S)), (p[0]-away[0]*22, p[1]-away[1]*6), (p[0]-away[0]*6, p[1]-away[1]*22), away*(W-S-2, D-S-2)):
            f.beam((*p, H-20), (*q, LOW+1.5), .8, "#dfe1df")
    # Arched lattice girders on the long sides of the opening.
    for y, s in ((oy[0], -1), (oy[1], 1)):
        z = np.linspace(-50, 50, 21)
        top = 8.2*(1-(z/50)**2)
        for i in range(20):
            for lo, w in ((0, .5), (2.4, .4)):
                f.beam((z[i]-3, y+s*(13+lo*.5), H+.3+top[i]*(1-.3*(lo > 0))), (z[i+1]-3, y+s*(13+lo*.5), H+.3+top[i+1]*(1-.3*(lo > 0))), w, "#f0f1ee")
            f.beam((z[i]-3, y+s*13, H+.3+top[i]), (z[i+1]-3, y+s*13.6, H+.2), .22, "#eceeec")
            f.beam((z[i]-3, y+s*13, H+.3+top[i]), (z[i]-3, y+s*13, H+.1), .24, "#eceeec")
    bowl(g, f, W, D)
    # Plain place name on the roof and on the two hanging trusses.
    for s in (-1, 1):
        low, high = ([f(x, s*w, H+.12) for x in (-46, 46)] for w in (90, 78))
        g.lying("HARD ROCK STADIUM", low, high, "#f3f3f0", NAVY)
        g.board("HARD ROCK STADIUM", f.xy(s*16, s*(D-S+1.8)), f.v*s, 30, f.y+31.6, f.y+36., NAVY, "#e6b657")


def bowl(g, f, W, D):
    base = min(float(g.site.ground.height(f.xy(x, y)[None])[0]) for x in (-95, 0, 95) for y in (-84, 0, 84))-f.y-.5
    n = 48
    def wall(A, B, h0, h1, tint, mat="stone", inward=False):
        for i in range(n):
            j = (i+1) % n
            m = A[i]+A[j]
            t = tint[i % len(tint)] if isinstance(tint, tuple) else tint
            f.quad((*A[i], h0), (*A[j], h0), (*B[j], h1), (*B[i], h1), (*(-m if inward else m), 0), t, mat)
    def deck(A, B, h0, h1, tint, up=1, mat="stone"):
        for i in range(n):
            j = (i+1) % n
            t = tint[i % len(tint)] if isinstance(tint, tuple) else tint
            f.quad((*A[i], h0), (*A[j], h0), (*B[j], h1), (*B[i], h1), (0, 0, up), t, mat)
    A = ring(103, 91, n)
    core, club, top = ring(94, 82, n), ring(99, 87, n), ring(104, 92, n)
    wall(core, core, base, 7, ("#4b5257", "#565c5f", "#42494e", "#3b7e86"))
    deck(core, A, 6.4, 6.4, "#a5a39b", -1)
    wall(A, A, 6.4, 8., "#cfcabd")
    deck(club, A, 8., 8., "#b9b4a8")
    wall(club, club, 8., 12.6, ("#33434c", "#3b4d57"), "glass")
    wall(A, A, 12.6, 14.6, "#c9cfd2", "metal")
    deck(club, A, 12.6, 12.6, "#a5a39b", -1)
    deck(club, A, 14.6, 14.6, "#b9b4a8")
    wall(club, club, 14.6, 18.6, ("#33434c", "#2d3b43"), "glass")
    wall(top, top, 18.6, 20., "#d2cec2")
    deck(club, top, 18.6, 18.6, "#a5a39b", -1)
    inner = ring(84, 72, n)
    deck(inner, top, 20., 20., "#aaa79d")
    rim = ring(107, 95, n)
    # Raked underside of the upper deck on its beams.
    foot = ring(86, 74, n)
    for i in range(n):
        j = (i+1) % n
        m = foot[i]+foot[j]
        f.quad((*foot[i], 20), (*foot[j], 20), (*rim[j], 35), (*rim[i], 35), (*m/100, -1.), "#8f918e", "stone")
        f.beam((*foot[i], 19.8), (*rim[i], 34.6), .8, "#a9aaa6", "stone", 1.3)
        f.beam((*A[i], base), (*A[i], 18.8), .8, "#c9c4b7", "stone")
    wall(rim, rim, 35, 37.2, "#c6c5bd")
    wall(rim, rim, 35.3, 37.2, "#a9aaa6", inward=True)
    seats = ("#1f7f86", "#23878e", "#1b757c", "#23878e")
    rows = [ring(107-w*29, 95-w*31, n) for w in np.linspace(0, 1, 5)]
    for k in range(4):
        deck(rows[k], rows[k+1], 37-k*3.6, 37-(k+1)*3.6, seats if k % 2 else seats[1:]+seats[:1])
    wall(rows[-1], rows[-1], 14, 22.6, ("#2a363d", "#39474f"), "glass", True)
    rows = [ring(78-w*19, 64-w*25, n) for w in np.linspace(0, 1, 4)]
    for k in range(3):
        deck(rows[k], rows[k+1], 14-k*3.8, 14-(k+1)*3.8, seats if k % 2 else seats[1:]+seats[:1])
    wall(rows[-1], rows[-1], base, 2.6, "#2b8f9e", inward=True)
    f.quad((-66, -44, .1), (66, -44, .1), (66, 44, .1), (-66, 44, .1), (0, 0, 1), "#4a7f40", "stone")
    # Hospitality houses of the teams on the pitch.
    for i in range(10):
        x, y = -44+(i % 5)*20, 17 if i < 5 else -17
        s = -np.sign(y)
        f.box(x-7.5, x+7.5, y-5.5, y+5.5, .1, 5.2, "#e9e9e4", roof="#f6f6f3", skip="u")
        q = y+s*5.56
        f.quad((x-6.8, q, .4), (x-6.8, q, 4.3), (x+6.8, q, 4.3), (x+6.8, q, .4), (0, s), "#30414b", "glass")
        for z in (-6, 0, 6):
            f.beam((x+z, y+s*8.6, .1), (x+z, y+s*8.6, 3.6), .12, WHITE)
        f.cloth((x-7.5, y+s*5.6, 4.6), (x+7.5, y+s*5.6, 4.6), (x+7.5, y+s*8.9, 3.7), (x-7.5, y+s*8.9, 3.7), WHITE)
    for sx in (-1, 1):
        for sy in (-1, 1):
            f.box(sx*77-9, sx*77+9, sy*62-2.4, sy*62+2.4, 24, 38, "#1f2a31")
    # Eight planted ramps, a pair on each corner.
    for sx in (-1, 1):
        for sy in (-1, 1):
            for x, y in ((sx*(W-15), sy*78), (sx*84, sy*(D-15))):
                drum(g, f, x, y, sx+2*sy+x)
    # South-west entrance and its two terraces, seen from the straight to Turn 4.
    y = -(D-12)
    f.box(-46, 46, y-3, -90, base, 6.4, "#c9c6bb", "stone", "#b9b4a8", "u")
    f.box(-45, 45, y+6, -90, 6.4, 10.6, "#c4cace", "metal", "#b7b2a6", "u")
    f.quad((-45, y+5.9, 7.4), (-45, y+5.9, 9.6), (45, y+5.9, 9.6), (45, y+5.9, 7.4), (0, -1), "#3c5058", "glass")
    f.box(-11, 11, y-4.4, y+5, base, 13.6, "#1f8d94", "glass", "#d8dad6", "u")
    for x in np.linspace(-11, 11, 8):
        f.beam((x, y-4.5, 0), (x, y-4.5, 13.6), .22, "#dfe3e2")
    for h in (4.5, 9., 13.4):
        f.beam((-11, y-4.5, h), (11, y-4.5, h), .3, "#dfe3e2")
    f.rail((-46, y-2.9), (-11, y-2.9), 6.4)
    f.rail((11, y-2.9), (46, y-2.9), 6.4)


def drum(g, f, x, y, k):
    n = 18
    a = np.arange(n)*math.tau/n
    unit = np.column_stack((np.cos(a), np.sin(a)))
    p = np.array((x, y))
    low = float(g.site.ground.height(f.xy(x, y)[None])[0])-f.y-.4
    for i in range(n):
        n0, n1 = unit[i], unit[(i+1) % n]
        m = (*(n0+n1), 0)
        for t in range(5):
            h = 3.6+t*4.1
            green = (i*7+t*3+int(abs(k))) % 5 < 2
            f.quad((*(p+n0*14), h), (*(p+n1*14), h), (*(p+n1*14), h+1.35), (*(p+n0*14), h+1.35), m, "#5b7840" if green else "#cdc9bd", "stone")
            f.quad((*(p+n0*7.5), h), (*(p+n1*7.5), h), (*(p+n1*7.5), h+1.2), (*(p+n0*7.5), h+1.2), (-m[0], -m[1], 0), "#a9a79e", "stone")
            for up, hh in ((1, h+.35), (-1, h)):
                f.quad((*(p+n0*14), hh), (*(p+n1*14), hh), (*(p+n1*7.5), hh), (*(p+n0*7.5), hh), (0, 0, up), "#9c9b94", "stone")
        if i % 3 == 0:
            f.beam((*(p+n0*13), low), (*(p+n0*13), 20), .7, "#b9b6ac", "stone")
    f.box(x-2.4, x+2.4, y-2.4, y+2.4, low, 24, "#c9c6bb", "stone", skip="u")


# ------------------------------------------------------------- pit building
def pits(g):
    item = next(v for v in g.items if v["kind"] == "pit_building")
    f, long, deep = of(g, item)
    lane = np.asarray(g.site.pit.route.coords)[:, :2] if g.site.pit and hasattr(g.site.pit, "route") else None
    X, back = long/2, -deep/2
    F = deep/2                                       # front face
    y0 = float(np.median(g.site.ground.height(np.array([f.xy(x, F+1) for x in np.linspace(-X, X, 30)]))))
    f.y = y0
    # Cars run from -x to +x if u follows the lap.
    d = g.site.frames
    i = int(((d[:, :2]-f.c)**2).sum(1).argmin())
    if (d[(i+8) % len(d), :2]-d[i, :2])@f.u < 0:
        f.u = -f.u
    wall, slab = "#f1f1ee", "#f6f6f3"
    E = 8.                                           # closed stair block at each end
    n = 44
    bay = (long-2*E)/n
    B = F-7.5                                        # back of the garages
    G, H1, H2, H3, TOP = 4.2, 6.2, 10., 16., 20.2
    # Solid mass behind and the plinth.
    f.box(-X, X, back, B, -.6, H3, wall, "stone", "#d9d6cd", "fu")
    f.quad((-X+E, B, .03), (X-E, B, .03), (X-E, F, .03), (-X+E, F, .03), (0, 0, 1), "#8d8f8f", "stone")
    f.quad((-X+E, B, G), (X-E, B, G), (X-E, F, G), (-X+E, F, G), (0, 0, -1), "#c8cac8", "stone")
    team = ["#c8641e", "#b22a2a", "#1f6f68", "#253a72", "#2f7fb4", "#20694f", "#2e5fae", "#d8d8d4", "#3a8f4a", "#6a2f45", "#6d7276"]
    for i in range(n):
        x0, x1 = -X+E+i*bay, -X+E+(i+1)*bay
        k, block = i % 4, i//4
        col = team[block % len(team)]
        f.box(x0-.25, x0+.25, B, F, 0, G, wall, "stone", skip="ubt")
        f.quad((x0, F, G-1.05), (x0, F, G), (x1, F, G), (x1, F, G-1.05), (0, 1), wall)
        f.quad((x0, F-.12, G-1.05), (x0, F-.12, G-.02), (x1, F-.12, G-.02), (x1, F-.12, G-1.05), (0, -1), "#7b7f80")
        if k == 3:                                   # services wall with a plain fascia
            f.quad((x0, F-.02, 0), (x0, F-.02, G-1.05), (x1, F-.02, G-1.05), (x1, F-.02, 0), (0, 1), "#e6e6e1")
            f.box(x0+.35, x1-.35, F, F+.08, G-1.35, G-.15, NAVY, skip="bu")
            f.box(x0+1.1, x0+2.1, F-.02, F+.04, 0, 2.15, "#a3a8a9", skip="bu")
            continue
        f.quad((x0, B+.03, 0), (x0, B+.03, G), (x1, B+.03, G), (x1, B+.03, 0), (0, 1), DARK if k != 1 else col)
        f.box(x0+.3, x0+1.15, F-.05, F+.12, 0, G-1.05, col, skip="bu")          # driver panel
        f.quad((x0+1.2, F-.09, G-1.5), (x0+1.2, F-.09, G-1.05), (x1-.3, F-.09, G-1.05), (x1-.3, F-.09, G-1.5), (0, 1), "#d6d8d6", "metal")
        f.quad((x0+1.2, F-.1, 0.03), (x0+1.2, F-3.4, .06), (x1-.3, F-3.4, .06), (x1-.3, F-.1, .03), (0, 0, 1), "#5e6163", "stone")
        f.box(x0+.35, x0+1.25, B+.3, F-2.2, 0, 1.25, col, "painted", "#2b2f33", "u")
        f.box(x0+2., x1-.6, B+.06, B+.7, 0, 1.9, "#4b5054", "metal", skip="ub")
        f.box(x0+2.1, x1-.7, B+.72, B+.8, 1.95, 2.9, "#0f151a", "glass", skip="ub")
        f.box(x0+1.5, x1-.5, F-3.2, F-2.9, G-.35, G-.15, "#f4f3ec", "lamp", skip="t")
        f.box(x0+2.6, x0+3.6, B+1.6, B+3., 0, 1.05, "#1a1d20", "stone", skip="u")
    f.box(X-E-.25, X-E+.25, B, F, 0, G, wall, "stone", skip="ubt")
    # Two glazed floors behind deep balconies.
    for low, high, ceil, m in ((G, H1, H2-1.15, 3), (H2-1.15, H2, H3-1.8, 3)):
        out = F+1.2
        f.quad((-X, out, low), (-X, out, high), (X, out, high), (X, out, low), (0, 1), slab)
        for x, s in ((-X, -1), (X, 1)):
            f.quad((x, F-3, low), (x, F-3, high), (x, out, high), (x, out, low), (s, 0), slab)
        f.quad((-X, F-3.2, high), (X, F-3.2, high), (X, out, high), (-X, out, high), (0, 0, 1), "#bdbcb5", "stone")
        f.quad((-X, F, low), (X, F, low), (X, out, low), (-X, out, low), (0, 0, -1), "#dfe0dc")
        f.quad((-X+E, F-3, high), (-X+E, F-3, ceil), (X-E, F-3, ceil), (X-E, F-3, high), (0, 1), GLASS, "glass")
        f.quad((-X, B, ceil), (X, B, ceil), (X, F+1.2, ceil), (-X, F+1.2, ceil), (0, 0, -1), "#e3e4e0") if low == G else None
        for i in range(n+1):
            x = -X+E+i*bay
            f.box(x-.32, x+.32, F-3.4, F-2.4, high, ceil, wall, "stone", skip="ubt")
            if i < n:
                for z in (.33, .66):
                    f.beam((x+bay*z, F-2.95, high), (x+bay*z, F-2.95, ceil), .09, "#cfd3d3")
                if i % 3 == 1:                       # white framed doors
                    f.box(x+bay*.36, x+bay*.63, F-2.94, F-2.88, high, high+2.4, "#dfe2e1", skip="ub")
        f.beam((-X+E, F-2.95, high+2.6), (X-E, F-2.95, high+2.6), .1, "#cfd3d3")
        f.rail((-X, out-.12), (X, out-.12), high, 2.9, "#dfe2e1", "#8ea6ab")
        for i in range(0, n, 1):                     # bar tables and stools
            x = -X+E+(i+.5)*bay
            f.box(x-1.3, x+1.3, F-.7, F-.2, high+.95, high+1.02, "#c9c3b6", skip="")
            f.beam((x, F-.45, high), (x, F-.45, high+.95), .12, "#55595b")
    f.box(-X+.02, X-.02, F+1.2, F+1.26, H1-1.15, H1-.1, GOLD, skip="bu")
    # Roof terrace: deep slab edge, stepped seats and a light pergola.
    out = F+1.2
    f.quad((-X, out, H3-1.8), (-X, out, H3), (X, out, H3), (X, out, H3-1.8), (0, 1), slab)
    f.quad((-X, out, H3-1.8), (X, out, H3-1.8), (X, F-3, H3-1.8), (-X, F-3, H3-1.8), (0, 0, -1), "#e3e4e0")
    for x, s in ((-X, -1), (X, 1)):
        f.quad((x, B, H3-1.8), (x, B, H3), (x, out, H3), (x, out, H3-1.8), (s, 0), slab)
    f.quad((-X, B, H3), (X, B, H3), (X, out, H3), (-X, out, H3), (0, 0, 1), "#a98f74", "stone")
    f.rail((-X, out-.15), (X, out-.15), H3, 2.9, "#f0f1ee")
    for i in range(n//2):
        x0 = -X+E+i*2*bay
        if i % 4 == 3:
            continue
        for r in range(4):                           # white benches on steps
            f.box(x0+.5, x0+2*bay-.5, F-4.6-r*1., F-3.6-r*1., H3, H3+.35+r*.38, "#e9e9e5", skip="ub"+("lr" if r == 0 else ""))
            f.box(x0+.7, x0+2*bay-.7, F-4.45-r, F-4.05-r, H3+.35+r*.38, H3+.75+r*.38, "#d4d6d3", skip="ub")
    k = n//2+3
    step = long/k
    for i in range(k+1):
        x = -X+i*step
        x = min(max(x, -X+.2), X-.2)
        f.beam((x, F-2.6, H3), (x, F-2.6, TOP+.1), .2, "#f0f1ee")
        f.beam((x, back+1, H3), (x, back+1, TOP-1.3), .2, "#f0f1ee")
        f.beam((x, F-.6, TOP+.28), (x, back+.4, TOP-1.2), .22, "#f0f1ee", deep=.42)
        if i < k:
            f.cloth((x, F-.6, TOP+.45), (x+step, F-.6, TOP+.45), (x+step, back+.4, TOP-1.), (x, back+.4, TOP-1.), ("#efeee8", "#e6e5de")[i % 2], "#d5d6d1")
    f.beam((-X, F-.6, TOP+.35), (X, F-.6, TOP+.35), .3, "#f6f6f3", "painted", .5)
    # Closed stair blocks, a glazed corner at the Turn 1 end.
    for s in (-1, 1):
        a, b = sorted((s*X, s*(X-E)))
        f.box(a, b, B, F+.02, 0, H1-2.05, wall, "stone", skip="ut")
        for low, high in ((H1, H2-1.15), (H2, H3-1.8)):
            f.box(a, b, B, F-2.9, low, high, wall if s < 0 else "#3a5561", "stone" if s < 0 else "glass", skip="ut")
            if s > 0:
                for z in np.linspace(a, b, 5):
                    f.beam((z, F-2.88, low), (z, F-2.88, high), .14, WHITE)
        for h in (.4, 7.):
            f.box((a+b)/2-1, (a+b)/2+1, F-2.8 if h > 1 else F+.02, F-2.7 if h > 1 else F+.08, h, h+2.2, "#6f777b", skip="b")
    # Rear service face.
    for i in range(0, n, 2):
        x = -X+E+(i+1)*bay
        for h in (6.8, 10.8):
            f.quad((x-2, back-.03, h), (x-2, back-.03, h+2.), (x+2, back-.03, h+2.), (x+2, back-.03, h), (0, -1), GLASS, "glass")
        f.quad((x-1.4, back-.03, 0), (x-1.4, back-.03, 3.), (x+1.4, back-.03, 3.), (x+1.4, back-.03, 0), (0, -1), "#9aa0a2")
    # Video walls in white portals on the terrace.
    for v in g.items:
        if v["kind"] == "screen" and "Pit building" in v["name"]:
            p = np.asarray(g.plan(v).centroid.coords[0])-f.c
            x = float(p@f.u)
            for s in (-6.5, 6.5):
                f.box(x+s-.55, x+s+.55, F-2.2, F-.6, H3, H3+8.4, slab, skip="u")
            f.box(x-7.05, x+7.05, F-2.2, F-.6, H3+7.4, H3+8.9, slab)
            f.box(x-5.95, x+5.95, F-1.9, F-1.1, H3+.6, H3+7.4, "#101418", "glass")
            g.board("OVERCUT", f.xy(x, F-1.06), f.v, 11.6, f.y+H3+2.6, f.y+H3+5.6, "#1a4d66", "#f3f2eb")
            g.board("MIAMI", f.xy(x, F-.55), f.v, 5, f.y+H3+7.7, f.y+H3+8.6, slab, "#6a7074")
    g.board("PADDOCK CLUB", f.xy(-X+E+14, F+1.29), f.v, 11, f.y+H1-1.1, f.y+H1-.15, GOLD, NAVY)
    g.board("MIAMI INTERNATIONAL AUTODROME", f.xy(0, F+1.24), f.v, 44, f.y+H3-1.45, f.y+H3-.35, slab, "#1d2f5f")
    pitwall(g, f)


def pitwall(g, f):
    """Ten team stands on the pit wall, desk towards the course."""
    team = ["#c8641e", "#b22a2a", "#1f6f68", "#253a72", "#2f7fb4", "#20694f", "#2e5fae", "#d8d8d4", "#3a8f4a", "#6a2f45"]
    k = 0
    for item in g.items:
        if item["kind"] != "canopy" or "Pit wall" not in item["name"]:
            continue
        poly = g.plan(item)
        c, u, v, long, deep = g.axes(poly)
        w = Frame(g, c, u, towards=f.c)
        for x in np.linspace(-long/2+9, long/2-9, 5):
            p = w.xy(x, 0)
            col, k = team[k % 10], k+1
            q = Frame(g, p, u, towards=f.c)
            q.y = g.ground(p)
            d = min(deep, 1.6)/2-.05
            if g.keep.intersects(shp.Polygon([q.xy(a, b) for a, b in ((-3.4, -d), (3.4, -d), (3.4, d), (-3.4, d))])):
                continue
            q.box(-3.4, 3.4, -d, -d+.5, 0, 1.15, "#2a2e33", roof="#3b4147", skip="u")
            for z in np.linspace(-2.7, 2.7, 6):
                q.box(z-.36, z+.36, -d+.12, -d+.18, 1.5, 2.05, "#0e1418", "glass")
                q.box(z-.17, z+.17, d-.5, d-.16, .45, .62, col, skip="u")
                q.beam((z, d-.33, 0), (z, d-.33, .45), .07, STEEL)
            q.box(-3.5, 3.5, -d, d, 2.72, 2.95, col)
            for a in (-3.3, 3.3):
                q.beam((a, -d+.1, 0), (a, -d+.1, 2.72), .11, "#d6d8d6")
                q.beam((a, d-.1, 0), (a, d-.1, 2.72), .09, "#d6d8d6")


def cabin(g):
    item = g.find("Start platform")[0]
    f, long, deep = of(g, item)
    a, b = long/2-.4, deep/2-.2
    for x in (-a, a):
        for y in (-b, b):
            # Cantilever the pit-facing corner above the working lane.
            inset = next((y*t for t in (1., .75, .5, .25, 0., -.25, -.5)
                          if not g.site.pit or g.site.pit.route.distance(shp.Point(f.xy(x, y*t))) > 3.35), None)
            if inset is not None:
                f.beam((x, inset, -.3), (x, inset, 2.5), .16, STEEL)
                if inset != y:
                    f.beam((x, inset, 1.95), (x, y, 2.5), .12, STEEL)
    f.box(-a, a, -b, b, 2.4, 2.6, "#8f9496", "metal")
    f.box(-a+.1, a-.1, -b+.1, b-.1, 2.6, 3.7, NAVY, skip="ut")
    f.box(-a+.15, a-.15, -b+.15, b-.15, 3.7, 5.3, "#3d5662", "glass", skip="ut")
    for x in np.linspace(-a+.1, a-.1, 4):
        for y in (-b+.1, b-.1):
            f.beam((x, y, 3.7), (x, y, 5.3), .1, SHELL)
    f.box(-a-.15, a+.15, -b-.1, b+.1, 5.3, 5.5, "#e9e9e6")


# ------------------------------------------------------------------- suites
def suite(g, front, rear, floors, top, y=None, wall=WHITE, roof=WHITE, scallop=.5, setback=3.2, step=0., awning=False,
          ends=None, both=False, seats="#c9c4b8", skirt=DARK, pane="#7f999f", over=1.2):
    """Row of open decks between two outlines, one bay per pair of points."""
    F, R = np.asarray(front, float), np.asarray(rear, float)
    y = float(np.median(g.site.ground.height(np.vstack((F, R))))) if y is None else y
    n = len(F)-1
    D = np.linalg.norm(R-F, axis=1)
    U = (F-R)/D[:, None]
    L = len(floors)
    P = lambda i, d, h: (*(F[i]-U[i]*d), y+h)
    low0 = min(0., float(g.site.ground.height(np.vstack((F, R))).min())-y)-.3
    for i in range(n):
        j = i+1
        m = (*(U[i]+U[j]), 0)
        inw = (-m[0], -m[1], 0)
        # Black skirt under the first deck, white back wall.
        g.panel(P(i, 0, low0), P(j, 0, low0), P(j, 0, floors[0]), P(i, 0, floors[0]), m, skirt)
        if not both:
            g.panel(P(i, D[i], low0), P(j, D[j], low0), P(j, D[j], top), P(i, D[i], top), inw, (wall, SHELL)[i % 2])
        for k, h in enumerate(floors):
            d = step*k
            hi = floors[k+1] if k+1 < L else top
            e, q = D[i], D[j]
            g.panel(P(i, d, h), P(j, d, h), P(j, q, h), P(i, e, h), (0, 0, 1), "#8c8578", "stone")
            g.panel(P(i, d, h-.32), P(j, d, h-.32), P(j, q, h-.32), P(i, e, h-.32), (0, 0, -1), "#6d7274")
            g.panel(P(i, d, h-.45), P(j, d, h-.45), P(j, d, h+.02), P(i, d, h+.02), m, WHITE if k else skirt)
            sides = [(d, 1.)]
            if both:
                g.panel(P(i, D[i], h-.45), P(j, D[j], h-.45), P(j, D[j], h+.02), P(i, D[i], h+.02), inw, WHITE)
                sides.append((None, -1.))
            for dd, s in sides:
                a, b = (dd, dd) if dd is not None else (D[i], D[j])
                a, b = a+.08*s, b+.08*s
                g.beam(P(i, a, h+1.1), P(j, b, h+1.1), .07, "#d5d8d7")
                quad = P(i, a, h+.1), P(j, b, h+.1), P(j, b, h+.98), P(i, a, h+.98)
                g.panel(*quad, m, pane, "glass")
                g.panel(*quad, inw, pane, "glass")
                mid = (np.array(P(i, a, h))+P(j, b, h))/2
                g.beam(mid, mid+(0, 0, 1.1), .05, "#d5d8d7")
                sb = a+setback*s
                sc = b+setback*s
                # Glazing with white frames behind the terrace.
                g.panel(P(i, sb, h), P(j, sc, h), P(j, sc, hi-.4), P(i, sb, hi-.4), m if s > 0 else inw, GLASS, "glass")
                if not both or s > 0:
                    mid = (np.array(P(i, sb-.06, h))+P(j, sc-.06, h))/2
                    g.beam(mid, mid+(0, 0, hi-.4-h), .1, "#d5d8d7")
                # Stepped bench and bar table.
                t0, t1 = a+1.5*s, b+1.5*s
                w = lambda z, dist0, dist1, hh: tuple((np.array(P(i, dist0, hh))*(1-z)+np.array(P(j, dist1, hh))*z))
                g.panel(w(.15, a+1.05*s, b+1.05*s, h+.45), w(.85, a+1.05*s, b+1.05*s, h+.45), w(.85, t0, t1, h+.45), w(.15, t0, t1, h+.45), (0, 0, 1), seats)
                g.panel(w(.15, a+1.05*s, b+1.05*s, h), w(.85, a+1.05*s, b+1.05*s, h), w(.85, a+1.05*s, b+1.05*s, h+.45), w(.15, a+1.05*s, b+1.05*s, h+.45), m if s > 0 else inw, seats)
            if awning and k+1 < L:
                a, b = P(i, step*(k+1), hi-.1), P(j, step*(k+1), hi-.1)
                c, z = P(j, d-1.1, hi-.75), P(i, d-1.1, hi-.75)
                g.cloth(a, b, c, z, "#f6f6f3", "#d7dad8")
        # Membrane roof, one shallow vault per bay.
        cuts = (0, .5, 1) if scallop else (0, 1)
        t = [lambda d, z: tuple(np.array(P(i, d if d < 5 else D[i]+.4, top))*(1-z)+np.array(P(j, d if d < 5 else D[j]+.4, top))*z)][0]
        for z0, z1 in zip(cuts[:-1], cuts[1:]):
            r0, r1 = scallop*4*z0*(1-z0), scallop*4*z1*(1-z1)
            o = step*(L-1)-over
            q = [np.array(t(o, z0))+(0, 0, r0+.5), np.array(t(o, z1))+(0, 0, r1+.5), np.array(t(99, z1))+(0, 0, r1), np.array(t(99, z0))+(0, 0, r0)]
            g.cloth(*q, roof, "#d7dad8")
            g.panel(q[0]-(0, 0, .4), q[1]-(0, 0, .4), q[1], q[0], m, roof)
        for q0 in ((i,) if i < n-1 else (i, j)):
            a = np.array(P(q0, step*(L-1)+.15, 0))
            g.beam(a+(0, 0, floors[0]-.3), a+(0, 0, top+.4), .16, "#dfe2e1")
            if step:
                for k in range(L-1):
                    a = np.array(P(q0, step*k+.15, 0))
                    g.beam(a+(0, 0, floors[k]), a+(0, 0, floors[k+1]-.3), .12, "#dfe2e1")
    if both:
        for i in range(n+1):
            a = np.array(P(i, D[i]-.15, 0))
            g.beam(a+(0, 0, floors[0]-.3), a+(0, 0, top), .16, "#dfe2e1")
    # Closed gable walls over the rear half.
    for i, o in ((0, -1), (n, 1)):
        t = (F[1]-F[0]) if i == 0 else (F[-1]-F[-2])
        d0 = setback+step*(L-1)
        q = P(i, d0, low0), P(i, D[i], low0), P(i, D[i], top), P(i, d0, top)
        g.panel(*q, (*(t*o), 0), ends or wall)
        g.panel(P(i, 0, low0), P(i, d0, low0), P(i, d0, floors[0]), P(i, 0, floors[0]), (*(t*o), 0), skirt)
    return y


def row(f, long, deep, bay=5.2):
    """Front and rear outline of a rectangular suite in a frame."""
    n = max(2, round(long/bay))
    x = np.linspace(-long/2, long/2, n+1)
    return [f.xy(a, deep/2) for a in x], [f.xy(a, -deep/2) for a in x]


def stair(g, f, x, y, low, high, s, wide=1.5):
    """Steel flight along x with rails, from (x, low) to the deck."""
    run = (high-low)*1.5
    n = max(3, round((high-low)/.55))
    for i in range(n):
        a, b = i/n, (i+1)/n
        f.box(*sorted((x+s*run*(1-a), x+s*run*(1-b))), y-wide/2, y+wide/2, low+(high-low)*b-.12, low+(high-low)*b, "#90979a", "metal", skip="")
    for o in (-wide/2, wide/2):
        f.beam((x+s*run, y+o, low), (x, y+o, high), .12, STEEL, deep=.25)
        f.beam((x+s*run, y+o, low+1.05), (x, y+o, high+1.05), .06, SHELL)
        f.beam((x+s*run, y+o, low), (x+s*run, y+o, low+1.05), .06, SHELL)


def suites(g):
    # Turn 1: three curved storeys stepping back, following the sheet.
    q = scene([(246, -4), (255, 22), (268, 13), (290, -3), (304, -22), (304, -53), (290, -65), (280, -58)])
    outer = shp.LineString(q[1:7])
    outer = shp.LineString(np.asarray(outer.segmentize(5.).coords)[:]).simplify(0)
    pts = np.asarray(outer.segmentize(6.).coords)
    # Round the outline a little so the facets turn evenly.
    n = 25
    s = np.linspace(0, outer.length, n+1)
    fine = np.array([np.asarray(outer.interpolate(v).coords[0]) for v in np.linspace(0, outer.length, 200)])
    k = np.ones(31)/31
    pad = np.vstack((np.repeat(fine[:1], 15, 0), fine, np.repeat(fine[-1:], 15, 0)))
    smooth = np.column_stack([np.convolve(pad[:, c], k, "valid") for c in (0, 1)])
    line = shp.LineString(smooth)
    F = np.array([np.asarray(line.interpolate(v, normalized=True).coords[0]) for v in np.linspace(0, 1, n+1)])
    t = np.gradient(F, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    m = np.column_stack((-t[:, 1], t[:, 0]))
    if (scene([(330, -30)])[0]-F[n//2])@m[n//2] < 0:
        m = -m
    R = F-m*17.5
    suite(g, F, R, (1.6, 5.7, 9.8), 13.4, step=1.3, awning=True, ends=WOOD, scallop=.55, setback=3.6)
    # Its garden terrace on the pit exit, with parasols.
    for i in range(3, n-2, 2):
        g.parasol(F[i]+m[i]*3.2, 1.5, 2.3, WHITE)
    for name, long, deep, floors, top, extra in (
            ("Turn 2 suites A", 40, 13, (1.3, 5.), 8.6, {}), ("Turn 2 suites B", 50, 11, (1.3, 5.), 8.6, {}),
            ("Turn 1 outer suites", 54, 15.5, (1.3, 5.), 8.4, {}), ("Turn 2 outer suites", 36, 10, (1.3, 5.), 8.4, {}),
            ("Turn 5 suites", 68, 24, (1.6, 6.6), 12.6, dict(wall="#eceae4", roof="#ecebe6", scallop=0, over=2.4)),
            ("Turn 5 inner suites", 24, 18, (.9, 4.9, 8.7), 12.2, dict(scallop=.7, wall=TEAL)),
            ("East campus suites", 84, 21, (1.5, 5.6), 10., dict(both=True, scallop=0)),
            ("Marina suites", 65, 22, (1.5, 6.), 10.8, dict(scallop=0, step=3.))):
        item = g.find(name)[0]
        f, l, d = of(g, item)
        if name == "Marina suites":
            f = Frame(g, f.c, f.u, towards=scene([(-600, -140)])[0])
        if name == "East campus suites":
            f = Frame(g, f.c, f.u, towards=scene([(200, -330)])[0])
        if name == "Turn 5 suites":
            f = Frame(g, scene([(-343.5, -88)])[0], f.u, towards=scene([(-330, -140)])[0])
        l, d = min(l, long), min(d, deep)
        F, R = row(f, l, d)
        y = suite(g, F, R, floors, top, **extra)
        f.y = y
        if name in ("Marina suites", "East campus suites"):
            vault(g, f, l, d, top+.4, 4.2 if "Marina" in name else 2.6, bays=len(F)-1, high=name == "Marina suites")
        if name in ("Turn 5 suites", "East campus suites", "Marina suites", "Turn 5 inner suites"):
            for s in (-1, 1):
                p = shp.Point(f.xy(s*(l/2+8), -d/2+3)).buffer(4)
                if not g.keep.intersects(p):
                    stair(g, f, s*(l/2), -d/2+3, 0, floors[1], s)
        if name == "Turn 5 suites":
            for x in (-l/4, l/4):                   # roof plant
                f.box(x-3, x+3, -4, 0, top+.3, top+2.2, "#b9bdbd", "metal", skip="u")
        if name == "Turn 5 inner suites":
            g.board("MIAMI", f.xy(0, d/2+.04), f.v, 14, y+floors[1]-1.6, y+floors[1]-.5, TEAL, WHITE)


def vault(g, f, long, deep, eave, rise, bays, high=False, tint=WHITE):
    """Barrel membrane across the depth with closed lunettes."""
    k = 8
    z = np.linspace(-1, 1, k+1)
    Y = z*(deep/2+.8)
    H = eave+rise*(1-z**2)+(z+1)*(1.2 if high else 0)
    X = np.linspace(-long/2-.6, long/2+.6, bays//2+1)
    for a, b in zip(X[:-1], X[1:]):
        for i in range(k):
            f.cloth((a, Y[i], H[i]), (b, Y[i], H[i]), (b, Y[i+1], H[i+1]), (a, Y[i+1], H[i+1]), tint, "#cfd3d2")
    for x in X:
        for i in range(0, k, 2):
            f.beam((x, Y[i], H[i]+.02), (x, Y[i+2], H[i+2]+.02), .12, "#d2d5d4")
    for x, s in ((X[0]+.3, -1), (X[-1]-.3, 1)):
        for i in range(k):
            f.quad((x, Y[i], eave-.2), (x, Y[i+1], eave-.2), (x, Y[i+1], H[i+1]-.05), (x, Y[i], H[i]-.05), (s, 0), "#e2e3df")


def hall(g, f, long, deep, eave, ridge, bay=5., wall=WHITE, roof=WHITE, glass=(), open_front=False, trim=None):
    """Marquee with pitched roof, posts and optional glazed sides."""
    n = max(1, round(long/bay))
    X = np.linspace(-long/2, long/2, n+1)
    b = deep/2
    low = min(float(g.site.ground.height(f.xy(x, y)[None])[0]) for x in (-long/2, long/2) for y in (-b, b))-f.y-.25
    for i in range(n):
        x0, x1 = X[i], X[i+1]
        for s in (-1, 1):
            f.cloth((x0, s*(b+.35), eave), (x1, s*(b+.35), eave), (x1, 0, ridge), (x0, 0, ridge), (roof, "#e6e6e1" if roof == WHITE else roof)[i % 2], "#cfd2d0")
            if s in glass:
                f.quad((x0, s*b, low), (x0, s*b, eave-.1), (x1, s*b, eave-.1), (x1, s*b, low), (0, s), "#3b4e58", "glass")
                f.beam(((x0+x1)/2, s*(b+.03), 0), ((x0+x1)/2, s*(b+.03), eave), .08, WHITE)
            elif not (open_front and s > 0):
                f.quad((x0, s*b, low), (x0, s*b, eave-.1), (x1, s*b, eave-.1), (x1, s*b, low), (0, s), wall)
    for x in X:
        for s in (-1, 1):
            f.beam((x, s*(b+.05), low), (x, s*(b+.05), eave), .16, "#cfd3d2")
    for s in (-1, 1):
        x = s*long/2
        f.quad((x, -b, low), (x, -b, eave), (x, b, eave), (x, b, low), (s, 0), wall)
        f.quad((x, -b, eave), (x, 0, ridge-.08), (x, 0, ridge-.08), (x, b, eave), (s, 0), "#dcdcd6")
        g.m["painted"].add([f(x, -b, eave), f(x, 0, ridge-.08), f(x, b, eave)], (0, 1, 2), "#dcdcd6")
    if trim:
        for s in (-1, 1):
            f.beam((-long/2, s*(b+.4), eave), (long/2, s*(b+.4), eave), .1, trim, "painted", .45)


def halls(g):
    item = g.find("Training complex")[0]
    f, long, deep = of(g, item, scene([(-512, 0)])[0])
    a, b, y = long/2, deep/2, -.5
    f.box(-a, a, -b, b, y, 22, "#e3e4e2", "metal", skip="ut")
    for s in (-1, 1):
        f.quad((-a-.5, s*(b+.5), 21.8), (a+.5, s*(b+.5), 21.8), (a+.5, 0, 24), (-a-.5, 0, 24), (0, 0, 1), "#f1f1ee")
        f.quad((-a-.5, s*(b+.5), 21), (-a-.5, s*(b+.5), 21.8), (a+.5, s*(b+.5), 21.8), (a+.5, s*(b+.5), 21), (0, s), "#cfd2d1")
        g.m["painted"].add([f(s*a, -b, 21.8), f(s*a, 0, 24), f(s*a, b, 21.8)], (0, 1, 2) if s > 0 else (0, 2, 1), "#dcdedc")
        g.m["painted"].add([f(s*a, -b, 21.8), f(s*a, 0, 24), f(s*a, b, 21.8)], (0, 2, 1) if s > 0 else (0, 1, 2), "#dcdedc")
        for x in np.arange(-a+4, a, 8):
            f.beam((x, s*(b+.08), 0), (x, s*(b+.08), 21), .3, "#d3d6d5")
        f.quad((-a+5, s*(b+.06), 13), (-a+5, s*(b+.06), 15.6), (a-5, s*(b+.06), 15.6), (a-5, s*(b+.06), 13), (0, s), "#4d565b", "glass")
        f.quad((-a+3, s*(b+.06), .2), (-a+3, s*(b+.06), 5), (a-3, s*(b+.06), 5), (a-3, s*(b+.06), .2), (0, s), "#7d878b", "metal")
    for name, eave, ridge, glass, tint in (("Turn 3 pavilion", 5.6, 8.4, (1, -1), WHITE), ("Fountain garden hall", 6.2, 8.6, (1,), WHITE),
                                           ("Turn 4 inner suites", 8.4, 10.8, (1, -1), WHITE)):
        f, long, deep = of(g, g.find(name)[0])
        hall(g, f, min(long, 39), min(deep, 25), eave, ridge, glass=glass)
        if "Turn 4" in name:                         # white floor edge and red terrace
            b = deep/2
            f.beam((-long/2, b+.2, 4.3), (long/2, b+.2, 4.3), .25, WHITE, "painted", .6)
            for x in np.linspace(-long/2+3, long/2-3, 5):
                g.parasol(f.xy(x, -b-4), 1.5, 2.4, "#c33d33")
    for (x0, x1), (y0, y1) in (((-391, -302), (50, 71)), ((-300, -213), (31, 56))):
        c = scene([((x0+x1)/2, (y0+y1)/2)])[0]
        f = Frame(g, c, (1, 0), towards=c-(0, 9))
        hall(g, f, x1-x0, y1-y0, 5., 8.6)
        for x in np.linspace(-34, 34, 6):            # lower tents along the lot
            hall(g, Frame(g, f.xy(x, -(y1-y0)/2-5.5), f.u, f.c), 9, 7, 2.9, 4.6, 4.5)
    f, long, deep = of(g, g.find("Fountain bar")[0])
    suite(g, *row(f, 33, 17), (1., 4.8), 7.6, both=True, scallop=0, roof="#1f5f70", wall="#eceae4")
    vault(g, f, 33, 17, 8., 2., 6, tint="#1f5f70")
    # Row of merchandise bays on the outside of the straight after Turn 8.
    q = g.survey.points(g.find("Garage row")[0])
    F, R = q[:9], q[9:][::-1]
    for i in range(8):
        c = (F[i]+F[i+1]+R[i]+R[i+1])/4
        f = Frame(g, c, F[i+1]-F[i], towards=(F[i]+F[i+1])/2)
        w = np.hypot(*(F[i+1]-F[i]))/2-.15
        f.box(-w, w, -3.6, 3., -.3, 4.2, "#3a3d41", roof="#9a9c9d", skip="uf")
        f.quad((-w, 2.9, .05), (w, 2.9, .05), (w, -3.4, .05), (-w, -3.4, .05), (0, 0, 1), "#7b7d7d", "stone")
        f.quad((-w, -3.3, 0), (-w, -3.3, 4), (w, -3.3, 4), (w, -3.3, 0), (0, 1), "#24282c")
        for k in range(3):
            x0, x1 = -w+k*w*2/3, -w+(k+1)*w*2/3
            col = ("#b23a30", "#24508c", "#2b9aa6", "#d8d8d4", "#c8782a", "#2f3338")[(i*3+k) % 6]
            f.box(x0+.1, x1-.1, 2.9, 3.15, 3., 4.4, col)
            f.beam((x0+.1, 3, 0), (x0+.1, 3, 3), .2, "#dfe1df", "painted")
            f.box(x0+.8, x1-.8, 1.4, 2.1, 0, 1.05, col, roof="#d9d6cc", skip="u")
            f.box(x0+.5, x1-.5, -3.1, -2.6, 0, 2.2, "#8b7a63", skip="ub")


# ------------------------------------------------------------------- stands
def blocks(site):
    """Seat blocks of the roofed stands: front edge, rear edge, seat height."""
    out = []
    n3 = scene([(2.48, 223.56), (213.78, 96.64), (229.94, 123.68), (18.67, 250.58)])
    out.append(("Start and finish grandstand (N3)", n3, 3., 3.6, 12.6))
    out.append(("Turn 1 north grandstand (N1)", scene([(324, 31), (420, -31), (432, -6), (328, 59)]), 2., 3., 11.4))
    out.append(("South Beach grandstand (SB)", scene([(792, -137), (882, -77), (899, -98), (807, -159)]), 2., 3., 11.))
    out.append(("Turn 18 grandstand (W1) west", scene([(-403, 217), (-308.5, 157.5), (-319, 121.5), (-420, 184)]), 5., 6., 12.))
    out.append(("Turn 18 grandstand (W1) east", scene([(-307.5, 157), (-206, 159), (-206, 123), (-317.5, 121)]), 5., 6., 12.))
    a = [(747, -70), (745.8, -20), (745, 10), (754, 33), (772, 51), (792, 59), (850, 59)]
    b = [(722, -73), (724.5, -20), (724, 14), (736, 42), (760, 67), (790, 79), (850, 81)]
    for i in range(6):
        out.append((f"North Beach grandstand (NB) {i+1}", scene([a[i], a[i+1], b[i+1], b[i]]), 1., 2., 11.4))
    return out


def prepare(site):
    import landmarks
    # The record keeps its sources and its plan; the model below replaces it.
    old = landmarks.BUILDERS["stadium"]
    if not getattr(old, "city", False):
        def skip(d):
            if d.site.id != 7:
                old(d)
        skip.city = True
        landmarks.BUILDERS["stadium"] = skip
    kept = []
    stations = [shp.Point(*p).buffer(26) for p in scene([(-488.4, -234.5), (.5, -224)])]
    for f in site.context["features"]:
        if f.get("source") == "fieldwork" and f["surveyed"] == "grandstand" and any(f["name"] == n for n, *_ in blocks(site)):
            continue
        if f["kind"] == "building" and f.get("source") == "Overture" and len(f["points"]) > 2:
            c = shp.Polygon(f["points"]).centroid
            if any(s.contains(c) for s in stations):
                continue
        kept.append(f)
    for name, q, walk, back, high in blocks(site):
        a, b, c, d = q
        u, v = (d-a)/np.hypot(*(d-a)), (c-b)/np.hypot(*(c-b))
        kept.append(dict(kind="grandstand", points=[(a+u*walk).tolist(), (b+v*walk).tolist(), (c-v*back).tolist(), (d-u*back).tolist()],
                         front=2, height=high, levels=None, name=name, sub="grandstand", source="fieldwork", surveyed="grandstand",
                         seat="#2b8f9e", colour=WHITE, roof_colour="#f2f2ee", roof=None, rows=None, min_height=0))
    site.context["features"] = kept


def stand_roofs(g, stands):
    """White cantilever membranes, banner skirts and fabric backs."""
    rows = []
    for s in stands:
        f = np.array([(v["f"]["x"], v["f"]["z"], v["f"]["y"]) for v in s["slices"]])
        b = np.array([(v["b"]["x"], v["b"]["z"], v["b"]["y"]) for v in s["slices"]])
        rows.append((f, b))
    for name, q, walk, back, high in blocks(g.site):
        zone = shp.Polygon(q).buffer(.5)
        for f, b in rows:
            mid = (f+b)[len(f)//2]/2
            if not zone.contains(shp.Point(mid[:2])):
                continue
            roof(g, name, f, b, back)
    # Open stands of the marina: navy skirt and white cheeks.
    for item in g.items:
        if item["kind"] == "grandstand" and "Marina" in item["name"]:
            zone = g.plan(item).buffer(.5)
            for f, b in rows:
                if zone.contains(shp.Point(((f+b)[len(f)//2]/2)[:2])):
                    skirt(g, f, b, NAVY, WHITE)


def skirt(g, f, b, tint, cheek):
    y = g.site.ground.height(f[:, :2])
    out = f-b
    for i in range(len(f)-1):
        m = (*(out[i, :2]+out[i+1, :2]), 0)
        o = out[i, :2]/np.hypot(*out[i, :2])*.12
        p, q = f[i].copy(), f[i+1].copy()
        p[:2] += o
        q[:2] += o
        g.panel((*p[:2], y[i]-.2), (*q[:2], y[i+1]-.2), (*q[:2], q[2]+1.02), (*p[:2], p[2]+1.02), m, tint)
        g.panel((*p[:2], p[2]), (*q[:2], q[2]), (*q[:2], q[2]+1.02), (*p[:2], p[2]+1.02), (-m[0], -m[1], 0), "#d9dad6")
    for i, s in ((0, -1), (-1, 1)):
        t = (f[1]-f[0])[:2] if i == 0 else (f[-1]-f[-2])[:2]
        t = t/np.hypot(*t)*s
        z = np.array([*t*.14, 0])
        yb = float(g.site.ground.height(b[i, :2][None])[0])
        p = [np.array([*f[i, :2], y[i]-.2])+z, np.array([*b[i, :2], yb-.2])+z, b[i]+z+(0, 0, 1.1), f[i]+z+(0, 0, 1.1)]
        g.panel(*p, (*t, 0), cheek)
        g.panel(*p, (*-t, 0), "#b9bcbb")


def roof(g, name, f, b, back):
    turn = "Turn 18" in name
    beach = "Beach" in name
    skirt(g, f, b, TEAL if not turn else "#e8e7e1", PINK if turn or beach else WHITE)
    d = b-f
    size = np.hypot(d[:, 0], d[:, 1])
    u = d[:, :2]/size[:, None]
    top = b[:, 2].max()
    n = len(f)
    P = lambda i, z, h: (*(f[i, :2]+u[i]*(size[i]*z if z <= 1 else size[i]+z-1)), h)
    lead, rear, hi, lo = .36, 1+back*.72, top+6., top+3.5
    ground = g.site.ground.height(b[:, :2])
    for i in range(n):
        g.beam(P(i, lead, hi-.16), P(i, rear, lo-.16), .2, "#e6e8e6", deep=.42)
        # Column behind the last row and a mid prop with its brace.
        c = np.array(P(i, rear, 0))
        y = ground[i]
        g.beam((*c[:2], y-.3), (*c[:2], lo), .2, STEEL)
        z = .86
        h = f[i, 2]+(b[i, 2]-f[i, 2])*z
        g.beam(P(i, z, h), P(i, z, hi+(lo-hi)*(z-lead)/(1-lead+.1)-.3), .16, "#dfe2e1")
        g.beam(P(i, z, h+1.2), P(i, .62, hi+(lo-hi)*(.62-lead)/(1-lead+.1)-.35), .12, "#dfe2e1")
        if i == n-1:
            break
        j = i+1
        m = (*-(u[i]+u[j]), 0)
        # Two leaves per bay with a soft crease along the middle.
        mid = lambda z, h: tuple((np.array(P(i, z, h))+P(j, z, h))/2+(0, 0, .32))
        for a0, a1, b0, b1 in ((P(i, lead, hi), mid(lead, hi), P(i, rear, lo), mid(rear, lo)), (mid(lead, hi), P(j, lead, hi), mid(rear, lo), P(j, rear, lo))):
            g.cloth(a0, a1, b1, b0, "#f4f4f1", "#d3d6d5")
        for z, h, w in ((lead, hi, m), (rear, lo, (-m[0], -m[1], 0))):
            g.panel(np.array(P(i, z, h))-(0, 0, .55), np.array(P(j, z, h))-(0, 0, .55), P(j, z, h), P(i, z, h), w, "#f1f1ee")
        w = (-m[0], -m[1], 0)
        y0, y1 = ground[i]-.3, ground[j]-.3
        r = rear+.25
        if turn:
            # Pleated pink buttresses, one per bay, with dark stair slots.
            q = lambda z, o, h: tuple((np.array(P(i, r+o, h))*(1-z)+np.array(P(j, r+o, h))*z))
            tall = (y0+y1)/2+11.
            low = (y0+y1)/2
            a, e, c0, c1 = q(.0, 0, tall), q(.0, 0, low), q(.5, 3.4, low), q(.5, .5, tall)
            g.panel(a, e, c0, c1, w, "#e7aabd")
            a, e = q(.86, 0, tall), q(.86, 0, low)
            g.panel(c1, c0, e, a, w, "#d993aa")
            g.panel(q(.86, 0, low), q(1, 0, low), q(1, 0, tall-2.5), q(.86, 0, tall-2.5), w, "#3a2d33")
            g.panel(q(.86, 0, tall-2.5), q(1, 0, tall-2.5), q(1, 0, tall), q(.86, 0, tall), w, "#e3a3b6")
            if i % 4 == 2:
                p = np.array(q(.5, 4.4, low))[:2]
                t = np.array(q(1, 0, 0))[:2]-np.array(q(0, 0, 0))[:2]
                k = Frame(g, p, t, towards=p+np.array(w[:2]))
                k.box(-1.8, 1.8, -2, 1.6, 0, 4.4, WHITE, skip="u")
                k.quad((-1, 1.63, .1), (-1, 1.63, 3.), (1, 1.63, 3.), (1, 1.63, .1), (0, 1), "#3a2d33")
        elif beach:
            tall = top-1.2
            g.panel(P(i, r, y0), P(j, r, y1), P(j, r, tall), P(i, r, tall), w, ("#e6b3bf", "#dda6b5")[i % 2])
            g.panel(P(i, r-.05, y0), P(j, r-.05, y1), P(j, r-.05, tall), P(i, r-.05, tall), m, "#a88890")
        else:
            # Teal scrim on the lower part and open bracing above.
            tall = (y0+y1)/2+6
            g.panel(P(i, r, y0), P(j, r, y1), P(j, r, tall), P(i, r, tall), w, ("#2f98a3", "#2a8c97")[i % 2])
            g.panel(P(i, r-.05, y0), P(j, r-.05, y1), P(j, r-.05, tall), P(i, r-.05, tall), m, "#1f6a72")
            g.beam(P(i, r-.2, tall), P(j, r-.2, lo-.6), .1, STEEL)
            g.beam(P(j, r-.2, tall), P(i, r-.2, lo-.6), .1, STEEL)
    for i, s in ((0, -1), (n-1, 1)):                 # closed gable triangles under the roof
        t = (f[1]-f[0])[:2] if i == 0 else (f[-1]-f[-2])[:2]
        q = P(i, .86, b[i, 2]+1), P(i, rear, b[i, 2]+1), P(i, rear, lo-.2), P(i, .86, lo)
        g.panel(*q, (*t*s, 0), WHITE)
        g.panel(*q, (*-t*s, 0), SHELL)


# ------------------------------------------------------------------ bridges
SPANS = {
    "Turn 1 bridge": ([(263.2, 66.1), (241.9, 31.)], 8., NAVY, "1"),
    "Turn 3 bridge": ([(260.6, -182.6), (304.6, -195.2)], 11., "#2fa9bb", "3"),
    "Turn 4 bridge": ([(-205.9, -122.), (-204.8, -66.)], 7.4, "#1e9c94", "4"),
    "Turn 6 bridge": ([(-457.8, -41.4), (-461.6, -65.), (-468., -102.7)], 6.8, "#e9bd28", "6"),
    "Turn 8 bridge": ([(-506.1, -195.4), (-504.6, -231.4)], 7., "#e9bd28", "8"),
    "Turn 8A bridge": ([(-215.3, -225.1), (-214.4, -257.1)], 8., NAVY, "8A"),
    "Turn 9 bridge": ([(25.5, -277.7), (49.2, -211.2)], 7.8, "#2fa9bb", "9"),
    "Turn 10 bridge": ([(318., -292.8), (322.7, -322.4)], 13.6, "#2fa9bb", "10"),
    "Turn 11 bridge": ([(708., -140.2), (729.5, -177.4)], 7.8, "#2fa9bb", "11"),
    "Turn 13 bridge": ([(855.3, 29.), (855.2, 73.5)], 4.4, "#2fa9bb", "13"),
    "Turn 19 bridge": ([(-80.4, 288.), (-81., 259.), (-87.4, 187.)], 7.6, "#1e9c94", "19"),
    "Turn 19 bridge, east branch": ([(-78., 253.), (-42.2, 249.7)], 5.6, "#1e9c94", ""),
}


def bridges(g):
    """Truss decks behind a fascia, white cover, hoods sloping over the stairs."""
    lane = shp.union_all([g.keep, g.site.pit.drive.buffer(.5)]) if g.site.pit else g.keep
    for name, (line, wide, tint, number) in SPANS.items():
        q = scene(line)
        y = g.base(g.plan(next(v for v in g.items if v.get("name") == name)))
        low, high = 6., 9.5
        for k in range(len(q)-1):
            a, b = q[k], q[k+1]
            f = Frame(g, (a+b)/2, b-a, y=y)
            L, w = math.dist(a, b)/2, wide/2
            cut = []
            for s, end in ((-1, k == 0 and "branch" not in name), (1, k == len(q)-2)):
                room = 0.
                if end:                              # longest hood that stays off the course
                    for e in np.arange(12, 3, -1.):
                        z = shp.Polygon([f.xy(s*t, o) for t, o in ((L, -w-.3), (L, w+.3), (L-e, w+.3), (L-e, -w-.3))])
                        if not lane.intersects(z.buffer(.5)):
                            room = e
                            break
                cut.append(room)
            x0, x1 = -L+cut[0], L-cut[1]
            span(f, x0, x1, w, low, high, tint)
            for s, x, e in ((-1, x0, cut[0]), (1, x1, cut[1])):
                if e:
                    hood(g, f, x, s, e, w, low, high, tint, number)
                    g.lattice(f.xy(x-s*1.1, 0), f.u, 1.9, g.ground(f.xy(x-s, 0))-.3, y+low, STEEL, 2.) if not lane.intersects(shp.Point(f.xy(x-s*1.1, 0)).buffer(1.6)) else None
            # Towers wherever the ground between two roads is free.
            for x in np.arange(x0+7, x1-6, 6.):
                p = f.xy(x, 0)
                near = lane.distance(shp.Point(p))
                if near > 1.8 and all(abs(x-z) > 12 for z in (x0 if cut[0] else -99, x1 if cut[1] else 99)):
                    if int((x-x0)/6) % 2 == 0:
                        g.lattice(p, f.u, 1.9, g.ground(p)-.3, y+low, STEEL, 2.)
            if number and x1-x0 > 16:
                mid = (x0+x1)/2
                for s in (-1, 1):
                    g.board("MIAMI", f.xy(mid, s*(w+.1)), f.v*s, min(13, (x1-x0)*.45), y+low+.75, y+high-.75, tint, WHITE if tint != "#e9bd28" else NAVY)


def span(f, x0, x1, w, low, high, tint):
    f.box(x0, x1, -w, w, low, low+.4, "#7f8587", "metal", skip="tlr")
    n = max(1, round((x1-x0)/5))
    X = np.linspace(x0, x1, n+1)
    for i in range(n):
        for s in (-1, 1):
            f.cloth((X[i], s*(w+.12), high), (X[i+1], s*(w+.12), high), (X[i+1], 0, high+.45), (X[i], 0, high+.45), ("#eceae4", "#e2e1db")[i % 2], "#bfc3c3")
        f.beam((X[i], -w, low-.12), (X[i+1], w, low-.12), .14, "#9aa1a4")
        f.beam((X[i], -w, low-.1), (X[i], w, low-.1), .2, "#9aa1a4", deep=.3)
    for s in (-1, 1):
        f.quad((x0, s*(w+.06), low-.25), (x0, s*(w+.06), high), (x1, s*(w+.06), high), (x1, s*(w+.06), low-.25), (0, s), tint)
        f.quad((x0, s*(w-.04), low), (x0, s*(w-.04), high), (x1, s*(w-.04), high), (x1, s*(w-.04), low), (0, -s), "#8d9496")
        f.beam((x0, s*(w+.08), low-.2), (x1, s*(w+.08), low-.2), .14, "#c3c8c9")


def hood(g, f, x, s, e, w, low, high, tint, number):
    """Covered flight: fascia and roof fall together, posts carry the foot."""
    end = x+s*e
    gy = g.ground(f.xy(end, 0))-f.y
    drop = min(low-.6-gy, e*.62)
    p = lambda t: (x+s*e*t, drop*t)
    n = 3
    for i in range(n):
        (a, da), (b, db) = p(i/n), p((i+1)/n)
        for o in (-1, 1):
            f.cloth((a, o*(w+.12), high-da), (b, o*(w+.12), high-db), (b, 0, high+.45-db), (a, 0, high+.45-da), "#e8e7e1", "#bfc3c3")
            f.quad((a, o*(w+.06), low-.25-da), (a, o*(w+.06), high-da), (b, o*(w+.06), high-db), (b, o*(w+.06), low-.25-db), (0, o), tint)
            f.quad((a, o*(w-.04), low-da), (a, o*(w-.04), high-da), (b, o*(w-.04), high-db), (b, o*(w-.04), low-db), (0, -o), "#8d9496")
        f.quad((a, -w, low-da), (a, w, low-da), (b, w, low-db), (b, -w, low-db), (0, 0, 1), "#8b9092", "metal")
        f.quad((a, -w, low-.2-da), (a, w, low-.2-da), (b, w, low-.2-db), (b, -w, low-.2-db), (0, 0, -1), "#6f7577", "metal")
    for t in (.45, .97):
        a, d = p(t)
        for o in (-w+.1, w-.1):
            f.beam((a, o, gy-.3), (a, o, low-d), .16, STEEL)
    f.beam((end, -w, high-drop), (end, w, high-drop), .3, WHITE, "painted", .5)
    # Last steps to the ground when the hood stops short.
    rest = low-drop-gy
    if rest > .8:
        for i in range(4):
            h = gy+rest*(1-(i+1)/5)
            f.box(*sorted((end-s*.1, end+s*(.35*i+.5))), -w*.7, w*.7, h-.15, h, "#8b9092", "metal")
    if number:
        a, d = p(.55)
        for o in (-1, 1):
            g.board("TURN "+number, f.xy(a, o*(w+.1)), f.v*o, min(4.6, e*.45), f.y+low+.5-d+.4, f.y+low+1.6-d+.4, tint, WHITE if tint != "#e9bd28" else NAVY)


# ------------------------------------------------------------------- marina
def yacht(g, p, u, long, hull, y):
    """Sport cruiser lofted from seven sections, bow along +u."""
    f = Frame(g, p, u, y=y)
    t = np.array([0, .25, .5, .7, .85, .95, 1.])
    half = np.array([.9, 1., 1., .86, .56, .24, .02])*long*.145
    sheer = np.array([1.5, 1.45, 1.55, 1.8, 2.1, 2.3, 2.4])*long/15
    x = (t-.5)*long
    for i in range(6):
        for s in (-1, 1):
            f.quad((x[i], s*half[i]*.55, -.25), (x[i], s*half[i], sheer[i]), (x[i+1], s*half[i+1], sheer[i+1]), (x[i+1], s*half[i+1]*.4, -.15), (0, s), hull)
            f.beam((x[i], s*half[i], sheer[i]), (x[i+1], s*half[i+1], sheer[i+1]), .1, "#e9e9e5", "painted")
        f.quad((x[i], -half[i], sheer[i]-.02), (x[i], half[i], sheer[i]-.02), (x[i+1], half[i+1], sheer[i+1]-.02), (x[i+1], -half[i+1], sheer[i+1]-.02), (0, 0, 1),
               "#c9a878" if i < 1 else "#ecebe6")
    f.quad((x[0], -half[0]*.55, -.25), (x[0], -half[0], sheer[0]), (x[0], half[0], sheer[0]), (x[0], half[0]*.55, -.25), (-1, 0), hull)
    k, h, w = long/15, sheer[1], half[1]*.72
    f.box(-long*.16, long*.16, -w, w, h, h+1.*k, "#f2f1ec", skip="u")
    # Raked screen and side glass under a hard top.
    f.quad((long*.16, -w, h+.4*k), (long*.27, -w*.6, sheer[3]), (long*.27, w*.6, sheer[3]), (long*.16, w, h+1.*k), (1, 0, 1), "#1d2a31", "glass")
    f.box(-long*.1, long*.13, -w*.92, w*.92, h+1.*k, h+1.65*k, "#1d2a31", "glass", skip="ut")
    f.box(-long*.2, long*.12, -w, w, h+1.65*k, h+1.85*k, "#f2f1ec")
    for z in (-w*.8, w*.8):
        f.beam((-long*.19, z, h+.2), (-long*.19, z, h+1.7*k), .09, SHELL)
    f.beam((-long*.05, 0, h+1.85*k), (-long*.1, 0, h+3.*k), .1, WHITE)
    for z in (-1, 0, 1):
        f.box(-long*.5-.5, -long*.5+.05, z*half[0]*.5-.2, z*half[0]*.5+.2, .2, sheer[0]+.35, "#2b3035" if hull != WHITE else "#e6e6e1")


def marina(g):
    rng = np.random.default_rng(7)
    q = scene([(-566, -140), (-540, -148), (-538, -182), (-548, -186), (-562, -178), (-569, -160)])
    basin = shp.orient_polygons(shp.Polygon(q))
    y = float(np.max(g.site.ground.height(np.asarray(basin.segmentize(4).exterior.coords)[:, :2])))
    for p in polygons(basin):
        g.m["glass"].roof(p, y+.12, "#2ba9bf")
        # Paler painted ripples.
        for i in range(26):
            c = np.array([rng.uniform(-566, -540), -rng.uniform(-184, -142)])
            r = shp.LineString([c-(2.2, .5), c, c+(2., -.6)]).buffer(.16, cap_style="flat").intersection(p.buffer(-.5))
            for part in polygons(r):
                g.m["painted"].roof(part, y+.17, "#7fd4df")
    # Curved timber deck west and south of the water.
    west = shp.LineString(scene([(-560, -134), (-568, -142), (-572, -158), (-566, -178), (-552, -190), (-538, -188)]))
    deck = west.buffer(4.2, single_sided=False, cap_style="flat").difference(basin.buffer(.1)).difference(g.keep.buffer(1.4))
    wall = [shp.LineString(g.survey.points(w)) for w in g.survey.data["walls"] if w["kind"] != "none"]
    deck = deck.difference(shp.union_all(wall).buffer(1.5))
    for p in polygons(deck):
        if p.area < 20:
            continue
        g.extrude(p, y-.3, y+1.1, "#25282b", "painted", None)
        g.m["stone"].roof(p, y+1.1, WOOD)
        ring = np.asarray(p.simplify(.4).exterior.coords)[:, :2]
        for a, b in zip(ring[:-1], ring[1:]):
            if np.hypot(*(b-a)) > 1.5:
                g.rail(a, b, y+1.1, "#c9ccca", 1.05, 2.6)
        line = west.segmentize(6)
        for c in np.asarray(line.coords):
            if p.buffer(-1.4).contains(shp.Point(c)):
                g.parasol(c, 1.35, 2.3, WHITE, y+1.1)
    u = scene([(-1, .12)])[0]
    for i, (long, hull, x) in enumerate(((17, "#1b2027", -553.5), (16, "#20262e", -552.5), (15, "#f0f0ec", -551.5), (14, "#f0f0ec", -550.5))):
        yacht(g, scene([(x, -150.5-i*8.6)])[0], u+(0, .06*i), long, hull, y+.45)
    # Finger pontoon on the open side.
    f = Frame(g, scene([(-536.5, -166)])[0], (0, 1), y=y)
    f.box(-16, 14, -1.2, 1.2, 0, .75, "#8a6a45", "stone", "#b48a58", "u")
    for x in np.arange(-15, 14, 4.8):
        f.beam((x, 1., .75), (x, 1., 1.5), .18, WHITE, "painted")
    # Beach club: raised deck, two pools and a row of cabanas.
    f = Frame(g, scene([(-551.5, -121)])[0], scene([(.5, .86)])[0], towards=scene([(-590, -110)])[0], y=y)
    f.box(-16, 16, -8.5, 5.4, -.2, .8, "#8a6a45", "stone", "#c79f6b", "u")
    for x in (-8, 8):
        f.quad((x-7, -1.8, .86), (x+7, -1.8, .86), (x+7, 4.2, .86), (x-7, 4.2, .86), (0, 0, 1), "#38bccf", "glass")
        for a, b in (((x-7.2, -2), (x+7.2, -2)), ((x-7.2, 4.4), (x+7.2, 4.4)), ((x-7.2, -2), (x-7.2, 4.4)), ((x+7.2, -2), (x+7.2, 4.4))):
            f.beam((*a, .84), (*b, .84), .4, "#efece4", "painted", .12)
    for x in np.linspace(-14, 14, 8):
        for z in (-1.5, 1.5):
            for w in (-7.6, -4.6):
                f.beam((x+z, w, .8), (x+z, w, 3.2), .1, WHITE, "painted")
        f.box(x-1.65, x+1.65, -7.8, -4.4, 3.2, 3.36, WHITE)
        f.box(x-1.2, x+1.2, -7.2, -5.6, .8, 1.25, "#f4f2ea", skip="u")
        f.quad((x-1.5, -7.65, .8), (x-1.5, -7.65, 3.2), (x+1.5, -7.65, 3.2), (x+1.5, -7.65, .8), (0, 1), "#e4e2da")
    for x in np.linspace(-14, 14, 6):
        g.parasol(f.xy(x, 4.9), 1.2, 2.2, "#bf9a62", y+.8)
    # Two-storey bar under blue hipped roofs.
    f, long, deep = of(g, g.find("beach club pavilion")[0], scene([(-590, -150)])[0])
    f.y = y
    a, b = 12., 8.6
    for h in (.7, 4.2):
        f.box(-a, a, -b, b, h-.35, h, "#8a6a45", "stone", "#b98e5c")
        f.rail((-a, b-.1), (a, b-.1), h)
        f.rail((-a, -b+.1), (a, -b+.1), h)
        f.rail((-a+.1, -b), (-a+.1, b), h)
        f.rail((a-.1, -b), (a-.1, b), h)
        f.box(-a+4, a-4, -1.2, 1.2, h, h+1.1, "#6e4a2a", roof="#d9d2c4", skip="u")
        f.box(-a+4.5, a-4.5, -.3, .3, h+1.1, h+2.6, "#2f3a40", "glass", skip="u")
    for x in np.linspace(-a+.2, a-.2, 6):
        for z in (-b+.2, b-.2):
            f.beam((x, z, -.2), (x, z, 7.3), .22, WHITE, "painted")
    for x0, x1, h in ((-a-1, 1.2, 7.3), (.2, a+1, 6.9)):
        m0, m1, w = x0+4.5, x1-4.5, b+1
        for s in (-1, 1):
            f.cloth((x0, s*w, h), (x1, s*w, h), (m1, 0, h+2.7), (m0, 0, h+2.7), "#2450b0", "#1b3a80")
            e, m = (x0, m0) if s < 0 else (x1, m1)
            f.cloth((e, -w, h), (e, w, h), (m, .01, h+2.7), (m, -.01, h+2.7), "#1f47a0", "#1b3a80")
    # White service tents north, parasols in rows, a striped bar near Turn 8.
    for x, z, l in ((-507, -94, 14), (-490, -92, 14), (-479, -186, 9), (-468, -186, 9)):
        c = scene([(x, z)])[0]
        hall(g, Frame(g, c, (1, .06), towards=c+(0, 9)), l, 7, 3., 4.6, 4.7, open_front=l > 10)
    for i in range(6):
        for j in range(8):
            c = scene([(-512+i*5.4+(j % 2)*1.2, -124-j*6.)])[0]+rng.normal(0, .5, 2)
            g.parasol(c, 1.6, 2.4, NAVY if (i+j) % 3 else WHITE)
            y1 = g.ground(c)
            g.box(c+(0, .9), (1, 0), 1.5, .7, y1+.4, y1+.75, "#e8e6df")
    c = scene([(-526, -190)])[0]
    f = Frame(g, c, (1, .1), towards=c+(0, -9))
    f.box(-7, 7, -4, 4, -.1, .5, "#2b3a63", skip="u")
    for x in np.linspace(-7, 7, 5):
        for z in (-4, 4):
            f.beam((x, z, 0), (x, z, 4.4), .16, NAVY, "painted")
    for i in range(10):
        f.box(-7.3+i*1.46, -5.84+i*1.46, -4.4, 4.4, 4.4, 4.7, (NAVY, "#c9d3ec")[i % 2], skip="" if i in (0, 9) else "lr")
    f.box(-5, 5, -1.4, .2, .5, 1.6, "#22305a", roof="#dfe2ea", skip="u")


# ------------------------------------------------------------------- beach
def beach(g):
    rng = np.random.default_rng(12)
    q = scene([(792, -17), (812, -23), (845, -8), (848, 22), (800, 24), (788, 8)])
    deck = shp.orient_polygons(shp.Polygon(q))
    c = np.asarray(deck.centroid.coords[0])
    y = float(np.median(g.site.ground.height(q)))
    g.extrude(deck, y-.5, y+1.2, "#8a6a45", "stone", "#cba06a")
    ring = np.asarray(deck.exterior.coords)[:, :2]
    for a, b in zip(ring[:-1], ring[1:]):
        g.rail(a, b, y+1.2, "#f0f0ec", 1.05, 2.8)
    f = Frame(g, c, (1, 0), towards=c-(0, 9), y=y+1.2)
    for z in (-10.5, 3.5):
        x0, x1 = -5, 5
        f.quad((x0, z, .06), (x1, z, .06), (x1, z+11, .06), (x0, z+11, .06), (0, 0, 1), "#35b9cc", "glass")
        for a, b in (((x0, z), (x1, z)), ((x0, z+11), (x1, z+11)), ((x0, z), (x0, z+11)), ((x1, z), (x1, z+11))):
            f.beam((*a, .05), (*b, .05), .45, "#efece4", "painted", .14)
    for i in range(3):                               # parasols and loungers on the Turn 12 side
        for j in range(6):
            p = f.xy(-20.5+i*5., -9+j*5.2)
            if not deck.buffer(-1.6).contains(shp.Point(p)):
                continue
            g.parasol(p, 1.55, 2.3, "#dd5a37" if (i+j) % 4 else "#f0ece0", y+1.2)
            for s in (-1, 1):
                k = Frame(g, p+(0, s*.95), (1, 0), y=y+1.2)
                k.box(-1, .5, -.32, .32, .25, .38, "#f3f1ea")
                k.cloth((.5, -.32, .38), (.5, .32, .38), (1., .32, .85), (1., -.32, .85), "#f3f1ea")
    # Bar terrace on the south and east sides.
    for a, b, d in ((scene([(816, -14)])[0], scene([(838, -4)])[0], 6.), (scene([(842, -2)])[0], scene([(844, 19)])[0], 5.5)):
        k = Frame(g, (a+b)/2, b-a, towards=c)
        k.y = y+1.2
        F, R = row(k, math.dist(a, b), d, 4.6)
        suite(g, F, R, (.35, 3.6), 6.6, y=y+1.2, setback=2.4, wall="#e9dcc6", seats="#e07a4f", scallop=.3, skirt="#8a6a45", over=.9)
    for p in ((791, 20), (806, 21), (822, 21), (794, -8), (836, 19), (811, -20)):
        g.palm(scene([p])[0], 7.5, rng)
    # Steel club inside Turn 11, position from the plan only.
    f, long, deep = of(g, g.find("Turn 11 inner club")[0])
    n = 5
    F, R = row(f, 26, 15, 5.2)
    y = suite(g, F, R, (.6, 4., 7.4), 10.4, wall=NAVY, roof="#e8e8e4", scallop=0, seats="#b3342b", skirt=NAVY, pane="#c33d33")
    f.y = y
    f.box(-6, 6, -6.6, -5.6, 11.2, 16.6, "#11151a", "glass", skip="")
    for x in (-5.5, 5.5):
        f.beam((x, -6.1, 10.6), (x, -6.1, 11.4), .3, NAVY)
    g.board("THE BEACH", f.xy(0, -5.55), f.v, 11, y+12.6, y+15.2, NAVY, WHITE)
    # Tents and food stalls behind North Beach.
    for x in np.arange(604, 712, 17.):
        c = scene([(x, 58)])[0]
        hall(g, Frame(g, c, (1, .02), towards=c+(0, 9)), 11, 7, 3., 4.8, 5.5, open_front=True)


# --------------------------------------------------------- cable car, screens
def gondola(g):
    ends = scene([(-488.4, -234.5), (3., -225.5)])
    towers = [np.asarray(g.plan(v).centroid.coords[0]) for v in g.find("Cable car tower")]
    towers = sorted((t for t in towers if t[0] < 0), key=lambda t: t[0])
    axis = [ends[0], *towers, ends[1]]
    for e, look in ((ends[0], axis[1]), (ends[1], axis[-2])):
        f = Frame(g, e, look-e, y=g.ground(e))
        # Horseshoe canopy, open towards the cable.
        n = 14
        a = np.linspace(math.radians(70), math.radians(290), n+1)
        for i in range(n):
            p0, p1 = (np.array((math.cos(t), math.sin(t))) for t in a[i:i+2])
            f.cloth((*p0*11, 5.6), (*p1*11, 5.6), (*p1*6, 6.6), (*p0*6, 6.6), "#f2f2ee", "#cfd3d2")
            f.quad((*p0*11, 5.1), (*p1*11, 5.1), (*p1*11, 5.62), (*p0*11, 5.62), (*(p0+p1), 0), WHITE)
            f.quad((*p0*6, 5.9), (*p1*6, 5.9), (*p1*6, 6.6), (*p0*6, 6.6), (*-(p0+p1), 0), SHELL)
            if i % 2 == 0:
                f.beam((*p0*9.6, -.3), (*p0*9.6, 5.7), .28, WHITE, "painted")
        w = 16
        for i in range(w):
            p0, p1 = (np.array((math.cos(t), math.sin(t)))*2.6 for t in (i*math.tau/w, (i+1)*math.tau/w))
            f.beam((*p0, 4.6), (*p1, 4.6), .2, "#6c7377", deep=.4)
            if i % 2 == 0:
                f.beam((0, 0, 4.7), (*p0, 4.7), .12, "#8b9296")
        f.box(-1, 1, -1, 1, -.3, 4.4, "#8d9497", "metal", skip="u")
        f.box(2.5, 14, -2.1, 2.1, 3.6, 4.4, "#848b8f", "metal")
        for x in (6, 12):
            f.beam((x, 0, -.3), (x, 0, 3.6), .7, "#9aa1a4")
        f.box(2, 15, -6, 6, -.3, .12, "#c5c1b6", "stone", skip="u")
    # Tubular towers with a cross-arm and two sheave trains.
    line = []
    for i, p in enumerate(axis):
        if 0 < i < len(axis)-1:
            f = Frame(g, p, axis[i+1]-axis[i-1], y=g.ground(p))
            if g.free(p, .8):
                g.post(p, .75, f.y-.4, f.y+20, STEEL, "metal", 10, .5)
                f.beam((0, -3.4, 20), (0, 3.4, 20), .5, STEEL, deep=.6)
                for s in (-1, 1):
                    f.box(-2.4, 2.4, s*3-.16, s*3+.16, 19.2, 19.6, "#7b8286", "metal")
                    f.beam((-2.4, s*3, 20.4), (2.4, s*3, 20.4), .1, SHELL)
                f.rail((-1.6, -3.4), (-1.6, 3.4), 20.3)
            line.append((p, f.v, f.y+19.1, 3.))
        else:
            q = axis[1] if i == 0 else axis[-2]
            f = Frame(g, p, q-p if i == 0 else p-q, y=g.ground(p))
            line.append((p, f.v, f.y+4.7, 2.6))
    for (p, v, h, w), (q, z, k, r) in zip(line[:-1], line[1:]):
        size = math.dist(p, q)
        n = max(3, round(size/14))
        for s in (-1, 1):
            pt = lambda t: np.array([*((p+v*w*s)*(1-t)+(q+z*r*s)*t), h*(1-t)+k*t-size*.014*4*t*(1-t)])
            for i in range(n):
                g.beam(pt(i/n), pt((i+1)/n), .08, "#43494d")
            for t in np.arange(26+(s > 0)*18, size-14, 42.)/size:
                c = pt(t)
                if c[2]-g.ground(c[:2]) < 8:
                    continue
                f = Frame(g, c[:2], q-p, y=c[2])
                f.beam((0, 0, 0), (0, 0, -1.7), .1, "#5b6266")
                f.box(-1.05, 1.05, -.85, .85, -3.9, -3.2, "#1f4a50")
                f.box(-1., 1., -.8, .8, -3.2, -2., "#2b3c44", "glass", skip="ut")
                f.box(-1.05, 1.05, -.85, .85, -2., -1.7, "#1f4a50")


def screens(g):
    for item in g.items:
        if item["kind"] != "screen" or "Pit building" in item["name"]:
            continue
        f, long, deep = of(g, item)
        f.box(-5.6, 5.6, -2.6, .4, -.2, 1.1, NAVY, skip="u")
        for x in (-4.8, -1.6, 1.6, 4.8):
            f.beam((x, -.6, 1), (x, -.6, 10.8), .16, "#59616b")
            f.beam((x, -2.4, 1), (x, -.7, 9), .12, "#59616b")
        for h in (2.6, 4.2):
            f.beam((-4.8, -.6, h), (4.8, -.6, h), .1, "#59616b")
        f.box(-5.7, 5.7, -.4, .3, 4.4, 11., NAVY)
        f.quad((-5.4, .33, 4.7), (-5.4, .33, 10.7), (5.4, .33, 10.7), (5.4, .33, 4.7), (0, 1), "#101820", "glass")
        g.board("MIAMI", f.xy(0, .37), f.v, 9.6, f.y+6.3, f.y+9.1, "#16495a", WHITE)


def palms(g):
    """Royal palms in the rows seen on mdc26, 3 to 6 m behind the walls."""
    rng = np.random.default_rng(71)
    lines = [shp.LineString(g.survey.points(w)) for w in g.survey.data["walls"] if w["kind"] not in ("none",)]
    tree = shp.STRtree(lines)
    solid = [g.plan(v).buffer(2.2) for v in g.items if v["kind"] not in ("gantry",) and len(v.get("xy") or v.get("sd") or []) > 2]
    solid += [shp.Polygon(q).buffer(2.) for _, q, *_ in blocks(g.site)]
    block = shp.union_all([shp.make_valid(s) for s in solid])
    shp.prepare(block)
    f = g.site.frames
    ref = g.survey.ref
    count = 0
    def at(s, side, off):
        nonlocal count
        a, b = g.survey.local(ref.xy(np.array([s, s]) % ref.length, np.array([0., side*46.])))
        ray = shp.LineString([a, b])
        d = [ray.intersection(lines[i]).distance(shp.Point(a)) for i in tree.query(ray, predicate="intersects")]
        if not d:
            return
        p = a+(b-a)/46*(min(d)+off)
        if block.contains(shp.Point(p)) or not g.free(p, 1.6) or tree.query(shp.Point(p).buffer(1.3), predicate="intersects").size:
            return
        g.palm(p, rng.uniform(8.5, 12.5), rng)
        count += 1
    for s0, s1, side, step in ((585, 960, 1, 13), (640, 990, -1, 15), (1640, 2160, 1, 13), (1660, 2030, -1, 15), (3930, 4700, 1, 19),
                               (1190, 1290, -1, 14), (2180, 2330, 1, 15), (2700, 2900, 1, 17)):
        for s in np.arange(s0, s1, step):
            at(s+rng.uniform(-2, 2), side, rng.uniform(3.4, 5.4))
    for y in np.arange(-58, 34, 8.):                 # row on the east edge of the beach lot
        g.palm(scene([(919+rng.uniform(-1, 1), y)])[0], 9.5, rng)
    return count


def build(site, layer, stats, stands):
    g = Town(site, layer)
    g.art = []
    part, seen = {}, 0
    def tally(name):
        nonlocal seen
        total = sum(len(b.tris) for b in g.m.values())//3
        part[name], seen = total-seen, total
    for name, draw in (("stadium", stadium), ("pits", pits), ("cabin", cabin), ("suites", suites), ("halls", halls),
                       ("stands", lambda b: stand_roofs(b, stands)), ("bridges", bridges), ("marina", marina), ("beach", beach),
                       ("gondola", gondola), ("screens", screens), ("palms", palms)):
        draw(g)
        tally(name)
    stats["venueCity"] = dict(triangles=seen, parts=part)
    print("CITY", seen, part, flush=True)
    return g.finish()+g.signs()
