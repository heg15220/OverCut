"""SRS §7.2 RF-3D-02/03/04, RNF-02/03/05/07. Grant Park, Chicago.

Surveyed placement and four hydraulic levels. Dimensions in metres, local
east/south/up. All stone, bronze and jets are original procedural geometry.
See CHICAGO.md for registration, event state and inference limits.
"""
from atlasgeo import np, math, shp, cv

SOURCES = (
    "https://www.chicagoparkdistrict.com/parks-facilities/clarence-f-buckingham-memorial-fountain",
    "https://webapps1.chicago.gov/landmarksweb/web/landmarkdetails.htm?lanId=1257",
    "https://www.choosechicago.com/articles/parks-outdoors/buckingham-fountain-in-grant-park/",
    "https://www.cbsnews.com/chicago/news/buckingham-fountain-shut-down-maintenance/",
    "https://usgs-lidar-public.s3.us-west-2.amazonaws.com/USGS_LPC_IL_4County_Cook_2017_LAS_2019/ept.json",
    "USDA NAIP 3 August 2025, il_m_4108712_nw_16_060_20250803",
)
ORIGIN = (-87.62056, 41.87583)
CENTER = np.array((133.75, 3.46))
ANGLE = -.0167
FOOT = .3048
RADII = np.array((280, 103, 60, 24)) * (FOOT / 2)
LEVELS = np.array((0., 2., 4.07, 25 * FOOT))
UP = np.array((0., 0., 1.))
TAU = math.tau
# Pink stone, dark wet marble, granite, patinated metal and spray.
CAP, ROSE, WET, PLINTH = "#dac2ab", "#b7997d", "#8c7661", "#705a50"
MINT, BRONZE, VERDIGRIS, SHADOW = "#7da69a", "#345d55", "#57897e", "#243e3c"
SPRAY, FROTH, FLOW = "#ebf6f5", "#bcdad9", "#89aeb2"


def mask(site):
    """Exclude the four nested generic water footprints before triangulation."""
    if site.id != 47:
        return shp.Polygon()
    if not np.allclose((site.lon, site.lat), ORIGIN, rtol=0, atol=1e-7):
        raise ValueError("Check Grant Park registration")
    return shp.Point(CENTER).buffer(46.5, quad_segs=24)


def _walls(site):
    """Only substitute the closed concentric rings, ahead of roadside.build."""
    retained = []
    removed = 0
    for f in site.context["features"]:
        if f["kind"] == "barrier" and f.get("sub") in ("retaining_wall", "fence") and len(f["points"]) >= 8:
            p = np.asarray(f["points"])
            line = shp.LineString(p)
            if line.is_ring and line.centroid.distance(shp.Point(CENTER)) < 3.5:
                if f["sub"] == "retaining_wall" and mask(site).covers(line):
                    removed += 1
                    continue
                # Preserve the measured iron perimeter and service opening.
                if f["sub"] == "fence" and 327 < line.length < 340 and not f.get("height"):
                    f = dict(f, height=.93)
        retained.append(f)
    site.context["features"] = retained
    return removed


def _axis(angle):
    return np.array((math.cos(angle), math.sin(angle), 0.))


def _rim(inset):
    """Four circular lobes joined to the square returns of the main pool."""
    corner = 30.48 - inset
    radius = RADII[0] - 14.4 - inset
    sweep = math.acos((corner - 14.4) / radius)
    corners = []
    for side in range(4):
        axis = ANGLE + side * TAU / 4
        c, s = math.cos(axis), math.sin(axis)
        for t in np.linspace(-sweep, sweep, 25):
            corners.append((14.4 * c + radius * math.cos(axis+t), 14.4 * s + radius * math.sin(axis+t)))
        corners.append((corner * (c-s), corner * (s+c)))
    return np.array(corners) + CENTER


def _surface(batch, rows, shades, variation=0., caps=False):
    """Connect counterposed profiles. Every ring shares its seam and normals."""
    from blender_mesh import linear
    m, n, _ = rows.shape
    j = np.arange((m-1)*n)
    k = (j//n)*n + (j+1)%n
    faces = np.column_stack((j, j+n, k+n, j, k+n, k)).ravel()
    points = rows.reshape(-1, 3)
    colors = np.asarray([linear(tint) for tint in shades])[:, None, :]
    # Subtle variation around one course, independent of global RNG order.
    phases = np.arange(n) * 2.4
    grain = 1 + variation * (.71*np.sin(phases) + .29*np.cos(phases*2.7))
    colors = (colors * grain[None, :, None]).reshape(-1, 3)
    if caps:
        a = np.arange(1, n-1)
        caps = np.column_stack((np.zeros_like(a), a, a+1))
        faces = np.concatenate((faces, caps.ravel(), (caps[:, ::-1] + (m-1)*n).ravel()))
    start = len(batch.verts)
    batch.verts.extend(points)
    batch.colors.extend(np.minimum(colors, 1))
    batch.tris.extend((faces + start).tolist())


def _turn(batch, center, profile, samples=48, variation=.035, flute=0.):
    """A cross-section revolved around a survey point, bottom towards lip."""
    angle = np.arange(samples) * TAU / samples + ANGLE
    scale = 1 + flute*np.cos(angle*12)
    radial = np.column_stack((scale*np.cos(angle), scale*np.sin(angle), np.zeros_like(angle)))
    rows = np.array([center + r*radial + h*UP for r, h, _ in profile])
    _surface(batch, rows, [t for _, _, t in profile], variation)


def _pipe(batch, path, widths, shades, sides=6, across=None, capped=False, variation=.08):
    """Parallel transport avoids a twist at the crest of a curved jet or tail."""
    path = np.asarray(path)
    tangent = np.gradient(path, axis=0)
    tangent /= np.linalg.norm(tangent, axis=1)[:, None]
    guide = np.asarray(across) if across is not None else _axis(.14)
    dirs = []
    for d in tangent:
        v = guide - np.dot(guide, d) * d
        if np.linalg.norm(v) < 1e-6:
            v = np.cross(d, UP if abs(d[2]) < .9 else _axis(0.))
        guide = v / np.linalg.norm(v)
        dirs.append(guide)
    directions = np.asarray(dirs)
    normals = np.cross(tangent, directions)
    radii = np.broadcast_to(np.asarray(widths).reshape(len(path), -1), (len(path), 2))
    t = np.arange(sides) * TAU / sides
    rows = (path[:, None, :] + (directions*radii[:, :1])[:, None, :]*np.cos(t)[None, :, None]
            + (normals*radii[:, 1:])[:, None, :]*np.sin(t)[None, :, None])
    _surface(batch, rows, shades, variation, caps=capped)


def _finish_material(site, batches):
    """One seamless physical grain map runs across the stone and bronze."""
    rng = np.random.default_rng(471927)
    n = 512
    y,x = np.indices((n,n),dtype="f4")
    def field(scale_x, scale_y):
        knots = rng.normal(0,1,(scale_y,scale_x)).astype("f4")
        return cv.remap(knots,x*(scale_x/n),y*(scale_y/n),cv.INTER_CUBIC,borderMode=cv.BORDER_WRAP)
    crystal = field(215,225)
    runs = field(48,4)
    damp = field(8,9)
    seams = ((x+2*y)*TAU/n + .33*damp + .083*field(41,43) + .038*crystal)
    vein = np.maximum(0,(np.cos(seams)-.976)/.024)**1.4
    mottle = np.maximum(damp + .38*runs + .47*field(37,34),0)
    light = 236 + 6*field(4,4) + 10*crystal - 16*mottle - 21*vein + 9*field(n,n)
    rgb = np.stack((light-8*mottle, light-2*runs, light-4*runs-6*vein),axis=2)
    name = "chicago-grain.png"
    if not cv.imwrite(str(site.path/name), np.clip(rgb[:,:,::-1],108,255).astype("u1")):
        raise IOError(name)
    for batch,pitch in zip(batches,(3.18,1.21)):
        p = np.asarray(batch.verts)
        x,z,h = (p-np.array((*CENTER,0))).T
        batch.uv = (np.column_stack((x-.51*z+.16*h, h+.27*z+.18*x))/pitch).tolist()
        batch.props.update(image=name,repeat=True)


class _Fountain:
    def __init__(self, base):
        from blender_mesh import Batch
        self.origin = np.array((*CENTER, base))
        self.stone = Batch("chicago-stone", roughness=.71, smooth=True)
        self.bronze = Batch("chicago-bronze", metalness=.44, roughness=.51, smooth=True)
        self.water = Batch("chicago-water", roughness=.18, shadow=False, smooth=True)
        self.foam = Batch("chicago-foam", roughness=.44, shadow=False, smooth=True)
        self.rng = np.random.default_rng(4701927)
        self.jets = dict(geyser=0, crown=0, consoles=0, arcs=0, horses=0, isolated=0)

    def at(self, angle, radius, height):
        return self.origin + radius*_axis(angle) + height*UP

    def pool(self):
        # The outer roll overhangs its masonry by a few centimetres.
        rim = ((.06,-1.25,PLINTH), (.06,.19,WET), (.02,.24,ROSE),
               (0.,.36,ROSE), (.06,.45,CAP), (.46,.46,CAP),
               (.53,.41,"#e7d2be"), (.57,.30,ROSE), (.57,-.15,WET))
        floor = self.origin[2]
        shell = np.array([np.column_stack((_rim(i), np.full(104, floor+h))) for i,h,t in rim])
        _surface(self.stone, shell, [t for _,_,t in rim], .055)
        # Horizontal annulus and contact shade. The interior starts under
        # the first granite skirt. No triangulation through the higher tiers.
        boundary = _rim(.53)
        radial = boundary - CENTER
        inside = CENTER + radial * 14.6 / np.linalg.norm(radial, axis=1)[:, None]
        rows = []
        profile = [(0., "#294c4b"), (.045, "#3d6460"), (.10, "#638b7e"), (.34, "#507e72"),
                   (.53, "#668e80"), (.6, "#638574"), (.82, "#729385"), (.97, "#638775"), (1., "#3c665f")]
        for mix, _ in profile:
            p = boundary*(1-mix) + inside*mix
            rows.append(np.column_stack((p, np.full(len(p), floor))))
        _surface(self.water, np.array(rows), [t for _,t in profile], .046)

    def basins(self):
        self.pool()
        for tier, (radius, top) in enumerate(zip(RADII[1:], LEVELS[1:])):
            low = LEVELS[tier]
            if tier == 2:
                # The cup is borne on a narrower rose-coloured drum.
                profile = [(2.86,low-.16,SHADOW), (2.86,low+.25,"#7d5140"), (2.62,low+.38,"#9f6151"),
                           (2.62,top-1.42,"#744636"), (2.7,top-1.34,PLINTH),
                           (3.15,top-1.12,WET), (3.54,top-.53,ROSE)]
            else:
                profile = [(radius-.14,low-.15,PLINTH), (radius-.14,low+.21,"#926d52"),
                           (radius-.24,low+.25,WET), (radius-.27,low+.43,ROSE),
                           (radius-.45,low+.51,WET), (radius-.23,top-.49,"#baac90")]
            profile.extend(((radius-.14,top-.26,ROSE), (radius,top-.13,CAP), (radius,top+.035,CAP),
                            (radius-.09,top+.11,"#efdfc3"), (radius-.34,top+.11,CAP),
                            (radius-.41,top-.05,WET), (radius-.41,top-.24,WET)))
            segments = (96,72,48)[tier]
            _turn(self.stone, self.origin, profile, segments, .06)
            inner = (8.72, 2.72, .19)[tier]
            _turn(self.water, self.origin, ((radius-.36, top, "#4e7370"), (radius-.51, top, "#91b6af"),
                       (inner+.25, top, "#658986"), (inner, top, "#41656b")), segments)
            self.carvings(tier, radius, low, top)
            self.cascades(tier, radius, low, top)

    def carvings(self, tier, radius, low, top):
        # Paired projecting consoles below, a closer corolla on the drum.
        count = (6, 6, 10)[tier]
        for j in range(count):
            angle = ANGLE + (j + .5)*TAU/count
            for offset in ((-.079,.079) if tier < 2 else (0.,)):
                a = angle + offset
                e, tangent = _axis(a), _axis(a+math.pi/2)
                if tier == 2:
                    path = [(2.6, low+.1), (2.76, low+.34), (2.72,top-1.6), (2.96, top-1.24),
                            (3.24,top-.94), (3.39,top-.82)]
                    sizes = [.22,.18,.13,.24,.31,.16]
                    shades = [PLINTH, ROSE, WET, ROSE, CAP, ROSE]
                else:
                    path = [(radius+.1,low-.14), (radius+.1,low+.48), (radius+.08,low+.65),
                            (radius-.02,low+.76), (radius-.12,top-.82), (radius+.1,top-.38),
                            (radius+.23,top-.24), (radius+.23,top+.11), (radius+.2,top+.22)]
                    sizes = [.55,.54,.49,.35,.34,.45,.54,.53,.42]
                    shades = [PLINTH, ROSE, CAP, WET, WET, ROSE, WET, CAP, CAP]
                _pipe(self.stone, [self.at(a,r,h) for r,h in path], sizes, shades, 8, tangent, True)
                start = self.at(a, radius+.11 if tier < 2 else 3.34, top-.64 if tier < 2 else top-.83)
                start += .09*e
                end = self.at(a+.018, radius+(1.45 if tier < 2 else 1.12), low-.05)
                self.jet("consoles", start, end, .13, .046, 7)
            # Relief fan and shell boss. Low-detail enough for the telephoto.
            if tier == 2:
                continue
            for k in range(3):
                a = angle + (k+.7)*TAU/(3*count)
                radial, tangent = _axis(a), _axis(a+math.pi/2)
                center = self.at(a,radius-.16,low+.81)
                _pipe(self.stone, [center + t*radial for t in (-.26,-.04,.13,.22)],
                      [(.37,.22),(.47,.35),(.29,.29),(.13,.12)], [WET,ROSE,CAP,WET], 8, tangent, True)
                for side in (-1,1):
                    self.stone.beam(center+.22*side*tangent, center+.69*side*tangent+.23*UP, .13, ROSE)

    def jet(self, kind, start, end, rise, width, intervals=8, spray=0):
        """Ballistic in vertical section, thinner at emission. Ends enter the pool."""
        self.jets[kind] += 1
        t = np.linspace(0,1,intervals+1)
        arc = (math.sqrt(rise)+math.sqrt(max(.001,start[2]+rise-end[2])))**2
        path = (1-t[:,None])*start + t[:,None]*end + (arc*t*(1-t))[:,None]*UP
        if spray:
            path[1:-1,:2] += self.rng.normal(0,spray,(intervals-1,2))
        widths = width*(.68 + t*.68)*self.rng.uniform(.85,1.12,len(t))
        shades = [FLOW if u<.1 else FROTH if u<.26 or u>.75 else SPRAY for u in t]
        _pipe(self.foam, path, widths, shades, 5 if width>.07 else 4, variation=.17)
        if width >= .065 or kind == "horses":
            center = end + .066*UP
            # Three broken rims instead of a solid bead at the impact point.
            for j in range(3):
                arc = np.linspace(j*TAU/3+.21,(j+1)*TAU/3-.16,6)
                radius = width*self.rng.uniform(4.5,8)
                points = [center + _axis(a)*radius for a in arc]
                _pipe(self.foam,points,self.rng.uniform(.012,.034,len(points)),
                      [FLOW,FROTH,SPRAY,FROTH,FROTH,FLOW],3,UP)
            for _ in range(5):
                a = self.rng.uniform(0,TAU)
                foot = center + _axis(a)*self.rng.uniform(.06,.17)
                tip = foot + UP*self.rng.uniform(.06,.23) + _axis(a)*self.rng.uniform(.02,.18)
                _pipe(self.foam,[foot,tip],[.047,.012],[FROTH,SPRAY],3)

    def cascades(self, tier, radius, low, top):
        # Irregular interrupted curtains. Separate strands at the bottom of
        # each spill keep the bronze relief visible between the streams.
        for j in range(12):
            angle = ANGLE + j*TAU/12
            a = (radius + RADII[tier]) / 2 if tier else radius+5.25
            b = radius-.55
            self.jet("arcs", self.at(angle,a,low-.05), self.at(angle,b,top-.05),
                     top-low+(1.13 if tier else 1.68), .078 if tier==0 else .058, 11, .012)
            n = 9 if tier < 2 else 6
            row = []
            steps = 8
            phase = self.rng.uniform(.55,1.36,n)
            for t in np.linspace(0,1,steps):
                h = top+.12-(top-low+.17)*t*t
                arc = np.linspace(-.082,.082,n)
                row.append([self.at(angle+.14+v,radius-.04+t*(k+self.rng.uniform(-.045,.045)),h)
                            for v,k in zip(arc,phase)])
            _surface_open(self.foam,np.array(row),[FROTH,SPRAY,FROTH,"#bad5cf",FLOW,"#abc5bc",FLOW,FROTH])
            for side in (-1,1):
                a = angle+.14+side*.096
                path = [self.at(a,radius+.02+t, top+.08-(top-low+.11)*t*t) for t in np.linspace(0,1,6)]
                _pipe(self.foam,path,[.029,.023,.021,.028,.03,.046],
                      [FLOW,FROTH,SPRAY,FLOW,FROTH,FROTH],3)

    def geyser(self):
        # One major display. A turbulent breakup cone above a continuous core
        # and a ring of smaller nozzles, without alpha-blended intersecting quads.
        h = 150*FOOT
        top = LEVELS[-1]
        self.jets["geyser"] = 1
        for strand in range(13):
            a = strand*2.39996
            height = h-top if strand==0 else (h-top)*self.rng.uniform(.58,.98)
            spread = 0 if strand==0 else self.rng.uniform(.76,2.4)
            t = np.linspace(0,1,22)
            path = np.array([self.at(a,spread*(.12+u**2),top-.11+(height+.11)*u) for u in t])
            path[:, :2] += self.rng.normal(0,.15,(len(t),2))*t[:,None]
            widths = (.29 if strand==0 else .103)*(1.12-abs(t-.47))*self.rng.uniform(.7,1.37,len(t))
            widths[-1] = .024
            _pipe(self.foam,path,widths,[FLOW if u<.08 else FROTH if u<.27 else SPRAY for u in t],
                  7 if strand==0 else 4,variation=.2)
            for _ in range(11):
                u = self.rng.uniform(.33,1)
                point = self.at(a,spread*u+self.rng.uniform(.31,2.5),top+u*height-.75)
                drop = self.rng.uniform(.1,.49)
                _pipe(self.foam,[point,point+UP*drop],[.043,.014],[FROTH,SPRAY],3)
        for j in range(34):
            a = ANGLE + TAU*j/34
            self.jet("crown",self.at(a,1.71,top-.06),self.at(a+.12,2.99,top-.05),
                     self.rng.uniform(1.7,3.8), .056, 9, .034)

    def isolated(self, a):
        # Each isolated rosette feeds one core and four shorter plumes.
        center = self.at(a,29.52,0)
        _turn(self.bronze,center,[(1.18,-.21,SHADOW),(1.19,.47,BRONZE),
              (1.41,.84,VERDIGRIS),(1.46,1.18,MINT),(.84,.9,BRONZE),(.1,.89,SHADOW)],36,.13,.073)
        for j in range(12):
            b = a + TAU*j/12
            tip = center+1.55*_axis(b)+1.43*UP
            _pipe(self.bronze,[center+1.2*_axis(b),center+1.42*_axis(b)+.79*UP,tip],
                  [(.19,.12),(.23,.12),(.04,.04)], [BRONZE,VERDIGRIS,MINT], 5,_axis(b+TAU/4))
        for j in range(5):
            apart = _axis(a+j*TAU/4)
            start = center+.86*UP+apart*(.51 if j else 0)
            end = center+apart*(3.25 if j else 1.67)-.05*UP
            self.jet("isolated",start,end,2.59 if j else 4.12,.071 if j else .097,11,.036)

    def horses(self, angle):
        # Original paired hippocamps. Their placement and envelope follow
        # the measured diagonal groups, not a tracing of an individual cast.
        radial, tangent = _axis(angle), _axis(angle+TAU/4)
        origin = self.at(angle,27.5,0)
        _turn(self.bronze,origin,[(2.15,-.13,SHADOW),(2.03,.39,BRONZE),
                                  (1.71,.7,VERDIGRIS),(.25,.79,BRONZE)],24,.12,.08)
        for side in (-1,1):
            def pos(x,z,h):
                return origin + x*radial + side*z*tangent + h*UP
            def casting(data, n=8, guide=tangent):
                pts = [pos(*p[:3]) for p in data]
                _pipe(self.bronze, pts, [p[3:5] for p in data], [p[5] for p in data],
                      n, guide, True, .15)

            # Tapered fish tail, shoulder and an arched, compressed neck.
            casting([(3.95,.36,.25,.06,.05,MINT), (3.47,.37,.45,.16,.13,VERDIGRIS),
                     (3.04,.46,.39,.29,.26,BRONZE), (2.49,.62,.22,.39,.45,BRONZE),
                     (1.39,.73,.11,.58,.64,VERDIGRIS), (.68,.76,.22,.65,.76,VERDIGRIS),
                     (.13,.78,.49,.59,.78,VERDIGRIS), (-.18,.79,1.04,.45,.63,VERDIGRIS),
                     (-.46,.82,1.45,.37,.54,MINT), (-.91,.95,1.78,.31,.4,VERDIGRIS),
                     (-1.13,1.01,1.79,.19,.23,BRONZE)],10)
            # Forehead, bridge of the nose, shaded nostril and mouth.
            casting([(-.69,.99,1.72,.24,.28,BRONZE), (-1.06,1.02,1.78,.34,.36,MINT),
                     (-1.36,1.04,1.65,.3,.28,VERDIGRIS), (-1.68,1.04,1.49,.225,.21,MINT),
                     (-1.94,1.01,1.39,.25,.20,VERDIGRIS), (-2.09,1.,1.4,.155,.095,BRONZE)],9)
            casting([(-1.29,1,1.51,.205,.21,BRONZE), (-1.65,1,1.28,.19,.11,VERDIGRIS),
                     (-2.01,1,1.25,.16,.059,SHADOW)],7)
            for cheek in (-1,1):
                def spot(x,y,z,r):
                    casting([(x,y,z,r,r,BRONZE),(x,y+cheek*.055,z,r*.72,r*.78,SHADOW),
                             (x,y+cheek*.064,z+.006,r*.38,r*.41,"#172524")],6,UP)
                spot(-1.29,1.04+cheek*.285,1.78,.074)
                spot(-1.98,1.01+cheek*.19,1.46,.057)
                casting([(-.93,1.01+cheek*.18,1.97,.127,.148,VERDIGRIS),
                         (-.91,1.01+cheek*.21,2.14,.085,.109,MINT),
                         (-.84,1.01+cheek*.245,2.28,.015,.025,BRONZE)],6)
                # Raised pair of forelegs with flexed joints.
                y = .78+cheek*.39
                casting([(-.4,y,.81,.21,.23,VERDIGRIS),(-.83,y+.04,.6,.176,.177,BRONZE),
                         (-1.25,y+.11,.78,.142,.144,VERDIGRIS),(-1.48,y+.11,.62,.11,.11,MINT),
                         (-1.58,y+.12,.29,.093,.13,VERDIGRIS),(-1.72,y+.1,.17,.13,.159,BRONZE)],7)
                casting([(2.63,.65,.31,.182,.13,BRONZE),(3.25,.64+cheek*.29,.49,.295,.118,VERDIGRIS),
                         (3.83,.56+cheek*.51,.69,.041,.045,MINT)],6)
            # Swept crest with an alternating patina.
            for j in range(7):
                t = j/6
                x, y, h = -.7 + t*1.54, .83 - t*.11, 1.98 - 1.16*t
                casting([(x-.14,y,h-.44,.16,.14,BRONZE),(x+.07,y,h-.03,.097,.2,VERDIGRIS),
                         (x+.45,y,h-.08,.028,.03,MINT)],5)
            self.jet("horses",pos(-2.01,1.,1.34),pos(-7.12,1.4,-.05),.78,.066,10,.014)
        for j in range(12):
            a = angle + TAU*j/12
            leaf = _axis(a)
            _pipe(self.bronze,[origin+leaf*1.69,origin+leaf*1.88+UP*.51,origin+leaf*2.35+UP*.97],
                  [(.36,.15),(.39,.12),(.025,.025)], [SHADOW,VERDIGRIS,MINT], 5,_axis(a+TAU/4))


def _surface_open(batch, rows, shades):
    """Single-sided outward spill sheet. Avoid a seam across the free ends."""
    from blender_mesh import linear
    n = len(rows[0])
    i = np.arange((len(rows)-1)*n)
    i = i[(i%n != n-1) & ((i < n*2) | ((i%n)%3 != 1))]
    faces = np.column_stack((i,i+1,i+n+1,i,i+n+1,i+n)).ravel()
    start = len(batch.verts)
    batch.verts.extend(rows.reshape(-1,3))
    batch.colors.extend(np.repeat([linear(t) for t in shades],n,axis=0))
    batch.tris.extend((faces + start).tolist())


def build(site, layer, stats):
    """Called after the ground and before road furniture for Chicago only."""
    if site.id != 47:
        return []
    boundary = mask(site)
    if boundary.distance(site.track) < 70 or any(boundary.intersection(p).area > .01 for p in site.ground.ponds):
        raise ValueError("Check Chicago pool and street or generic water overlap")
    # Estimate around the *inner* perimeter to keep the TIN below the pool.
    ring = shp.Polygon(_rim(.53))
    samples = np.asarray(ring.segmentize(.4).exterior.coords)
    highest = float(site.ground.height(samples).max())
    inside = shp.intersects_xy(ring, *site.ground.xz.T)
    if inside.any():
        highest = max(highest, float(site.ground.h[inside].max()))
    base = max(-.14, highest+.052)
    if base > .14:
        raise ValueError("Check Chicago basin height against DTM")
    fountain = _Fountain(base)
    fountain.basins()
    for i in range(4):
        angle = ANGLE + i*TAU/4
        fountain.isolated(angle)
        fountain.horses(angle+TAU/8)
    fountain.geyser()
    _finish_material(site,(fountain.stone, fountain.bronze))
    jets = sum(fountain.jets.values())
    if jets != 133:
        raise ValueError("Check Grant Park jet families")
    batches = [fountain.stone, fountain.bronze, fountain.water, fountain.foam]
    stats["buckingham"] = dict(
        center=CENTER.tolist(), azimuthRad=ANGLE, poolDiametersM=(2*RADII).round(4).tolist(),
        levelsM=(base+LEVELS).round(4).tolist(), poolTerrainClearanceM=round(base-highest,3),
        horsePairs=4, jets=fountain.jets, display="major", peakM=150*FOOT,
        replacedWalls=_walls(site), triangles=sum(len(b.tris)//3 for b in batches),
        sources=list(SOURCES),
    )
    return [b.finish(site,layer) for b in batches]
