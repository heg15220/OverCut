"""RF-3D-02/03 RNF-02/03 SRS §7.2. Modelled parts for the edge of the track.

Dimensions follow published families of products (4 m concrete units, FIA
debris fence with an inward cranked head, foam blocks of 1.5 x 1.2 m, W-beam
rails at 0.32 m pitch). Joints, straps, bolts and wear are real geometry or
metric texture. Artwork is OverCut's own: no sponsor, no third-party mark.
"""
from atlasgeo import np, cv, math, CACHE
from blender_mesh import Batch, linear

UP = np.array([0., 0., 1.])


class Frame:
    """A moving frame on a wall line. u along, d towards the track, y up."""
    def __init__(self, q, h, side, closed=False):
        self.q = q = np.asarray(q, dtype=float)
        self.h = np.asarray(h, dtype=float)
        seg = np.linalg.norm(np.diff(q, axis=0), axis=1)
        self.s = np.r_[0, np.cumsum(seg)]
        self.length = float(self.s[-1])
        self.side = side

    def at(self, s):
        x, z = np.interp(s, self.s, self.q[:, 0]), np.interp(s, self.s, self.q[:, 1])
        return x, z, np.interp(s, self.s, self.h)

    def module(self, a, b):
        """Straight unit between two stations. Returns a point function."""
        xa, za, ha = self.at(a)
        xb, zb, hb = self.at(b)
        dx, dz = xb-xa, zb-za
        size = math.hypot(dx, dz) or 1.
        # Travel direction t, right-hand normal (-tz, tx). Inwards is -side.
        nx, nz = dz/size*self.side, -dx/size*self.side
        def p(t, d, y):
            return (xa+dx*t+nx*d, za+dz*t+nz*d, ha+(hb-ha)*t+y)
        p.size, p.flip = size, self.side < 0
        return p


def panel(batch, p, t0, t1, prof0, prof1, tint, uv=None):
    """Quad between two (d, y) edges, facing the track when prof0 is lower."""
    a, b, c, d = p(t0, *prof0), p(t0, *prof1), p(t1, *prof1), p(t1, *prof0)
    if p.flip:
        a, b, c, d = d, c, b, a
        uv = uv and [uv[3], uv[2], uv[1], uv[0]]
    batch.quad(a, b, c, d, tint, uv)


def brick(batch, p, t0, t1, d0, d1, y0, y1, tint, ends=True, bevel=0.):
    """Closed block. d1 is the face towards the track."""
    k = bevel
    panel(batch, p, t0, t1, (d1, y0), (d1, y1-k), tint)
    if k:
        panel(batch, p, t0, t1, (d1, y1-k), (d1-k, y1), tint)
    panel(batch, p, t0, t1, (d1-k, y1), (d0+k, y1), tint)
    if k:
        panel(batch, p, t0, t1, (d0+k, y1), (d0, y1-k), tint)
    panel(batch, p, t0, t1, (d0, y1-k), (d0, y0), tint)
    if ends:
        for t, order in ((t0, 1), (t1, -1)):
            ring = [p(t, d0, y0), p(t, d0, y1-k), p(t, d0+k, y1), p(t, d1-k, y1), p(t, d1, y1-k), p(t, d1, y0)]
            if (order < 0) != p.flip:
                ring = ring[::-1]
            batch.add(ring, (0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5), tint)


# -- artwork ----------------------------------------------------------------
def _type(text, height, colour, ground, weight=800):
    from PIL import Image, ImageDraw, ImageFont
    font = ImageFont.truetype(str(CACHE/"fonts/Archivo.ttf"), int(height*.74))
    try:
        font.set_variation_by_axes([weight, 118])
    except Exception:
        pass
    box = font.getbbox(text)
    im = Image.new("RGB", (box[2]-box[0]+int(height*.9), height), ground)
    ImageDraw.Draw(im).text((height*.45-box[0], height/2-(box[1]+box[3])/2), text, font=font, fill=colour)
    return np.asarray(im)


def rgb(token):
    c = token.lstrip("#")
    return tuple(int(c[i:i+2], 16) for i in (0, 2, 4))


ROWS = 8
SPAN = 16.          # metres of wall in one repeat of the sheet


def liveries(site, sheet):
    """Eight 16 m courses of wall finish, 128 px/m: 0-2 concrete, 3-7 wraps."""
    rng = np.random.default_rng(site.id*977+5)
    h, w = 128, 2048
    def field(n, m):
        return cv.resize(rng.standard_normal((n, m), dtype="f4"), (w, h), interpolation=cv.INTER_CUBIC)
    y, x = np.mgrid[:h, :w].astype("f4")
    rows = []
    colours = [rgb(c) for c in sheet["wraps"]]
    words = [site.site["name"].upper().replace(" STREET CIRCUIT", "").replace(" CITY CIRCUIT", "")
             if not sheet.get("word") else sheet["word"], "OVERCUT", "OVERCUT MANAGER"]
    for r in range(ROWS):
        grain, blotch, stain = field(h, w)*3.2+field(h//2, w//2)*2.6, field(7, 60)*5, field(2, 420)*6
        if r < 3:
            tone = np.array(rgb(sheet["concrete"]), "f4")
            base = np.ones((h, w, 3), "f4")*tone+(grain+blotch+np.minimum(0, stain)*np.exp(-y/44))[..., None]
            for px in (8, 504):      # lifting pockets and form ties per 4 m unit
                dx = np.abs((x-px+256) % 512-256)
                base -= (46*np.exp(-((dx/9)**4+((y-108)/7)**4)))[..., None]
            base -= (30*np.exp((y-h)/11))[..., None]
            if r == 1:
                base[8:25] = np.array(rgb(sheet["band"]), "f4")+(grain[8:25]+blotch[8:25])[..., None]
            if r == 2:               # tyre and bodywork transfer
                for _ in range(26):
                    cx, cy, lx = rng.uniform(0, w), rng.uniform(48, 104), rng.uniform(40, 330)
                    u = (x-cx+w/2) % w-w/2
                    base -= (rng.uniform(16, 62)*np.exp(-(u/lx)**2-((y-cy-u*.01)/rng.uniform(1.5, 6))**2))[..., None]
        else:
            i = r-3
            ground, ink = colours[i % len(colours)], colours[(i+1) % len(colours)]
            if sum(abs(a-b) for a, b in zip(ground, ink)) < 190:
                ink = (250, 248, 240) if sum(ground) < 400 else (14, 24, 46)
            base = np.ones((h, w, 3), "f4")*np.array(ground, "f4")
            if i == 4:
                base[((x+y*.8) % 256) < 128] = ink
            else:
                word = _type(words[i % 3], 104, ink, ground)
                gap = w//max(1, w//(word.shape[1]+150))
                for px in range(0, w-word.shape[1]+1, gap):
                    base[12:116, px+(gap-word.shape[1])//2:][:104, :word.shape[1]] = word[:, :base[12:116, px+(gap-word.shape[1])//2:].shape[1]]
            base[:4] = base[-6:] = np.array(ground, "f4")*.6
            base += (grain*.55+blotch*.5)[..., None]
            base -= (22*np.exp((y-h)/13))[..., None]
        joint = np.abs((x+256) % 512-256)
        base -= (105*np.exp(-(joint/2.2)**2)+16*np.exp(-(joint/8)**2))[..., None]
        rows.append(np.clip(base, 6, 250))
    sheet_rgb = np.vstack(rows).astype("u1")
    assert cv.imwrite(str(site.path/"wall.png"), sheet_rgb[:, :, ::-1])


def course(row, s0, s1, y0, y1, top):
    v = lambda y: (row+.02+.96*(1-min(1, max(0, y/top))))/ROWS
    return [(s0/SPAN, v(y0)), (s0/SPAN, v(y1)), (s1/SPAN, v(y1)), (s1/SPAN, v(y0))]


def mesh_tile(site):
    """Welded 50 x 100 mm sports mesh with an alpha footprint that survives mips."""
    y, x = np.mgrid[:256, :256]
    d = np.minimum(np.minimum(x % 32, 32-x % 32)*1., np.minimum(y % 64, 64-y % 64)*1.)
    out = np.empty((256, 256, 4), "u1")
    out[..., :3] = np.where(d < 1, 176, 108)[..., None]
    out[..., 3] = np.where(d <= 1, 255, np.where(d <= 2, 96, 0))
    assert cv.imwrite(str(site.path/"fence.png"), out)


# -- barriers ---------------------------------------------------------------
class Kit:
    def __init__(self, site, sheet):
        self.site, self.sheet = site, sheet
        liveries(site, sheet)
        mesh_tile(site)
        self.wall = Batch("wall-units", image="wall.png", repeat=True, roughness=.8, group="road")
        self.metal = Batch("fence-steel", roughness=.46, metalness=.62, group="road")
        self.wire = Batch("fence-mesh", image="fence.png", repeat=True, roughness=.6, metalness=.3, shadow=False, group="road")
        self.foam = Batch("foam-barrier", roughness=.7, group="road")
        self.rubber = Batch("tyre-barrier", roughness=.95, group="road")
        self.kerb = Batch("kerb-exit", roughness=.82, shadow=False, group="road")
        self.metres = {}

    def tally(self, name, m):
        self.metres[name] = self.metres.get(name, 0)+m

    def concrete(self, fr, height, row_of, tint="#ffffff"):
        """Four metre units with a 12 mm chamfer and a real expansion gap."""
        n = max(1, round(fr.length/4))
        cut = np.linspace(0, fr.length, n+1)
        t = .15
        for i, (a, b) in enumerate(zip(cut, cut[1:])):
            p = fr.module(a, b)
            row = row_of((a+b)/2)
            u0, u1 = i*4., i*4.+4
            g = .010/p.size
            # Lettering reads left to right from the car on either hand.
            f0, f1 = (u0, u1) if fr.side < 0 else (-u0, -u1)
            face = lambda y0, y1: course(row, f0, f1, y0, y1, height)
            back = lambda y0, y1: course(0, u0, u1, y0, y1, height)
            w = tint
            panel(self.wall, p, g, 1-g, (.25, -.35), (.25, .10), w, back(0, .06))
            panel(self.wall, p, g, 1-g, (.25, .10), (t, .20), w, back(.06, .1))
            panel(self.wall, p, g, 1-g, (t, .20), (t, height-.03), w, face(.12, height))
            panel(self.wall, p, g, 1-g, (t, height-.03), (t-.03, height), w, back(height-.05, height-.02))
            panel(self.wall, p, g, 1-g, (t-.03, height), (-t+.03, height), w, back(.55, .85))
            panel(self.wall, p, g, 1-g, (-t+.03, height), (-t, height-.03), w, back(height-.05, height-.02))
            panel(self.wall, p, g, 1-g, (-t, height-.03), (-t, .20), w, back(height, .12))
            panel(self.wall, p, g, 1-g, (-t, .20), (-.25, .10), w, back(.1, .06))
            panel(self.wall, p, g, 1-g, (-.25, .10), (-.25, -.35), w, back(.06, 0))
        # Close both open ends of the run, seen head-on by the cars.
        outline = [(.25, -.35), (.25, .10), (t, .20), (t, height), (-t, height), (-t, .20), (-.25, .10), (-.25, -.35)]
        for k, (a, b) in ((0, cut[:2]), (1, cut[-2:])):
            p = fr.module(a, b)
            g = .010/p.size
            for m in range(3):
                q = [p(g if k == 0 else 1-g, *outline[j]) for j in (m, m+1, 6-m, 7-m)]
                uv = course(0, 0, .5, .06, height, height)
                self.wall.quad(*q, tint, uv)
        self.tally("concrete", fr.length)

    def fence(self, fr, foot, rise=2.55, crank=.62):
        n = max(1, round(fr.length/4))
        cut = np.linspace(0, fr.length, n+1)
        steel, dark = self.sheet["steel"], "#6d7679"
        for i, (a, b) in enumerate(zip(cut, cut[1:])):
            p = fr.module(a, b)
            lo, hi, d = foot-.55, foot+rise, -.215
            tip = (d+crank, hi+crank*.72)
            self.metal.beam(p(0, d, lo), p(0, d, hi), .10, steel, .10)
            self.metal.beam(p(0, d, hi), p(0, *tip), .09, steel, .09)
            brick(self.metal, p, -.05/p.size*2, .05/p.size*2, d-.03, d+.07, lo, lo+.42, dark, ends=False)
            def rail(at, h, r):
                # Track face and top. The other two never cover a pixel.
                panel(self.metal, p, 0, 1, (at+r, h-r), (at+r, h+r), "#aab3b6")
                panel(self.metal, p, 0, 1, (at+r, h+r), (at-r, h+r), "#98a1a4")
            for h in (foot+.12, foot+rise*.36, foot+rise*.68, hi):
                rail(d+.055, h, .013)
            rail(*tip, .017)
            u0, u1 = a/.8, b/.8
            v = lambda m: m/.8
            quad = lambda q0, q1, m0, m1: panel(self.wire, p, 0, 1, q0, q1, "#ffffff",
                                               [(u0, v(m0)), (u0, v(m1)), (u1, v(m1)), (u1, v(m0))])
            quad((d+.05, foot), (d+.05, hi), 0, rise)
            quad((d+.05, hi), (tip[0], tip[1]), rise, rise+crank*1.23)
        self.tally("fence", fr.length)

    def armco(self, fr, rails=3, paint=None):
        """Stacked W-beams with overlapped joints on boxed posts at 2 m."""
        if self.site.id in (3,70):
            # Long tracks: fold each corrugation into a lit crest and a
            # shaded valley. Retain the surveyed guardrail alignment.
            count = max(1,round(fr.length/5))
            for a,b in zip(range(count),range(1,count+1)):
                p = fr.module(a*fr.length/count,b*fr.length/count)
                for j in range(rails):
                    h = .10+j*.325
                    panel(self.metal,p,0,1,(0,h),(.075,h+.17),"#879295")
                    panel(self.metal,p,0,1,(.075,h+.17),(0,h+.315),"#bdc4c5")
                self.metal.beam(p(0,-.045,-.38),p(0,-.045,h+.35),.12,"#777f81")
            self.tally("armco",fr.length)
            return .10+rails*.325
        prof = [(0, 0), (.02, .035), (.082, .075), (.082, .125), (.02, .155), (.082, .185), (.082, .235), (.02, .275), (0, .31)]
        tone = ("#9aa3a6", "#b9c1c3", "#c9d0d1", "#a3acaf", "#8d979a", "#b4bdbf", "#c9d0d1", "#9aa3a6")
        if paint:
            base = np.array(linear(paint))
            tone = [tuple(base*k) for k in (.72, .9, 1., .8, .68, .88, 1., .72)]
        n = max(1, round(fr.length/4))
        cut = np.linspace(0, fr.length, n+1)
        for i, (a, b) in enumerate(zip(cut, cut[1:])):
            p = fr.module(a, b)
            for r in range(rails):
                y = .10+r*.325
                lap = .008*(i % 2)
                for (q0, q1, c) in zip(prof, prof[1:], tone):
                    panel(self.metal, p, -.02, 1.02, (q0[0]+lap, y+q0[1]), (q1[0]+lap, y+q1[1]), c)
            top = .10+rails*.325+.06
            for t in (0, .5):
                self.metal.beam(p(t, -.07, -.4), p(t, -.07, top), .11, "#7f888b", .13)
        self.tally("armco", fr.length)
        return .10+rails*.325

    def tecpro(self, fr, colours):
        """Foam units with two webbing straps, moulded reveal and a rear row."""
        n = max(1, int(fr.length/1.5))
        for i in range(n):
            a = i*fr.length/n
            p = fr.module(a, a+fr.length/n)
            c = colours[(i//4) % len(colours)]
            g = .018
            brick(self.foam, p, g, 1-g, -.5, .0, .02, 1.2, c, bevel=.055)
            for y in (.34, .84):
                brick(self.foam, p, g, 1-g, -.02, .014, y, y+.07, "#24282b", ends=False)
            brick(self.foam, p, -.03, .03, -.32, -.18, .1, 1.1, "#3a3f42", ends=False)
        self.tally("foam", fr.length)

    def bales(self, fr):
        """Straw bales of 1.05 x .46 x .42 m, two courses, before guardrails."""
        n = max(1, int(fr.length/1.09))
        for i in range(n):
            s = (i+.5)*fr.length/n
            p = fr.module(max(0, s-.52), min(fr.length, s+.52))
            for row in (0, 1):
                h = (math.sin((i*2+row)*91.7+fr.side*37.1)*43758.5453) % 1
                tone = ("#c9ab62", "#bd9d54", "#d3b770", "#b3934c")[int(h*4)]
                shift = (h-.5)*.09
                brick(self.foam, p, .01+row*.03, .985, .02+shift, .48+shift, row*.42-.04*(1-row), .41+row*.42, tone, bevel=.03)
        self.tally("bales", fr.length)

    def tyres(self, fr, rows=2, belt=None):
        """Bolted stacks. Six sided bulge per tyre, conveyor belt in front."""
        r, tall, count = .31, .205, 5
        n = max(1, int(fr.length/(2*r+.01)))
        def stack(sides, first):
            """Ring profile and faces. Behind the belt only the crown shows."""
            ang = np.arange(sides)*2*math.pi/sides+.2
            ca, sa = np.cos(ang), np.sin(ang)
            prof = [(q, y) for k in range(first, count) for q, y in ((r-.05, k*tall+.004), (r, k*tall+tall*.5))]
            prof.append((r-.05, count*tall))
            idx = []
            for j in range(len(prof)-1):
                for m in range(sides):
                    a, b, c, d = j*sides+m, j*sides+(m+1) % sides, (j+1)*sides+(m+1) % sides, (j+1)*sides+m
                    idx += [a, d, c, a, c, b]
            inner = len(prof)*sides
            for m in range(sides):
                idx += [inner-sides+m, inner+m, inner+(m+1) % sides, inner-sides+m, inner+(m+1) % sides, inner-sides+(m+1) % sides]
            ring = [(q*c, q*e, y) for q, y in prof for c, e in zip(ca, sa)]
            return ring+[(.17*c, .17*e, count*tall-.05) for c, e in zip(ca, sa)], idx
        shapes = [stack(8, 0)]+([stack(6, 3)] if belt else [stack(8, 0)])*(rows-1)
        for i in range(n):
            s = (i+.5)*fr.length/n
            p = fr.module(max(0, s-.3), min(fr.length, s+.3))
            for row, (ring, idx) in enumerate(shapes):
                x, z, y0 = p(.5, -r-.07-(rows-1-row)*(2*r+.01), 0)
                tone = ("#1d1e20", "#242527", "#191a1c")[(i*3+row) % 3]
                self.rubber.add([(x+dx, z+dz, y0+dy) for dx, dz, dy in ring], idx, tone)
        if belt:
            m = max(1, round(fr.length/3))
            cut = np.linspace(0, fr.length, m+1)
            for i, (a, b) in enumerate(zip(cut, cut[1:])):
                brick(self.foam, fr.module(a, b), .003, .997, .015, .035, .06, count*tall-.02, belt[(i//2) % len(belt)], ends=False)
        self.tally("tyres", fr.length)

    def finish(self, layer):
        return [b.finish(self.site, layer) for b in (self.wall, self.metal, self.wire, self.foam, self.rubber, self.kerb)]
