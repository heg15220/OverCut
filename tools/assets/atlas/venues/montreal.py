"""SRS §7.2 RF-3D-02/03/04, RNF-02/03/05/07. Parc Jean-Drapeau.

Local coordinates are metres east/south and height minus the Atlas datum.
The control sections below are from the CanElevation COPC point returns,
including spans over open water. See MONTREAL.md for dates and limitations.
"""
from atlasgeo import np, math, shp

SOURCES = (
    "https://open.canada.ca/data/en/dataset/7069387e-9986-4297-9f55-0288e9676947",
    "https://open.canada.ca/en/open-government-licence-canada",
    "https://www.parcjeandrapeau.com/files/publications/plan_directeur_de_conservation_amenagement_developpement_2020_2030_parc_jean_drapeau_montreal_chapitre_7_plan_de_conservation_et_amenagement.pdf#page=141",
    "https://www.parcjeandrapeau.com/files/publications/plan_directeur_de_conservation_amenagement_developpement_2020_2030_parc_jean_drapeau_montreal_chapitre_7_plan_de_conservation_et_amenagement.pdf#page=151",
    "https://www.patrimoine-culturel.gouv.qc.ca/detail.do?id=190922&methode=consulter&type=bien",
    "https://ville.montreal.qc.ca/pls/portal/docs/page/cons_pat_mtl_fr/media/documents/etude_patrimoniale_sur_les_temoins_materiels_de_lexpo_67.PDF#page=45",
    "https://www.parcjeandrapeau.com/en/the-dome-biosphere-history/",
    "https://ocpm.qc.ca/sites/default/files/pdf/P94/3.4.5_recherche_documentaire_prealable_ile_notre-dame_20180914.pdf#page=87",
    "https://provencherroy.ca/projets/casino-de-montreal",
)
ORIGIN = (-73.5225, 45.50056)
DOME = np.array((-698.02, -1505.03, 24.51))
RADIUS = 38.10
TAU = math.tau
PEARL, SILVER, STEEL, UNDER = "#edede8", "#bdc6c7", "#75858b", "#434d55"
CAST, CEMENT, STONE, ROSE = "#aea89c", "#898782", "#938673", "#c5a995"
BLACK, ASPHALT, GLASS, AMBER = "#29343a", "#696971", "#456577", "#e7bb72"
GOLD, MINT, OXIDE, RUST = "#ac824a", "#74a99d", "#554e4b", "#755648"


def _axis(angle):
    return np.array((math.cos(angle), math.sin(angle)))


def _pos(p, h):
    return (*p, h)


def _basis(origin, angle):
    e, n = _axis(angle), _axis(angle+TAU/4)
    return lambda u,v: np.asarray(origin) + u*e + v*n


# Survey origins for three oblique bridge axes. v is positive to the right.
_con = _basis((-1644., -432.), -.479)
_ile = _basis((-759., -862.), .1965)
_vic = _basis((-248., 858.), -.450)
_cos = _basis((-635., -1379.), .004)


def _alignments():
    """Point, riding elevation, width and underside depth at each section."""
    concorde = [
        ((-1688.,-275.), 5.32, 24., 1.18), ((-1683.,-327.), 8.44, 24., 1.27),
        ((-1680.,-356.), 9.18, 24., 1.45), ((-1677.,-378.), 9.45, 24., 1.5),
        ((-1670.,-400.), 9.63, 24.5, 1.6), ((-1661.,-417.), 9.84, 25., 1.82),
    ]
    for u,h in ((0,10.06),(55,10.6),(110,11.1),(156,11.62),(220,12.20),(275,12.51),
                (316,12.67),(385,12.8),(440,12.75),(476,12.69),(550,12.28),(605,11.87),
                (636,11.52),(690,10.99),(731,10.64),(770,10.37),(825,10.28),(880,10.21),(900,10.15)):
        d = min(abs(u-j) for j in (156,316,476,636))
        depth = 1.78 + (2.27*max(0.,1-d/61)**1.5 if u<715 else 0)
        concorde.append((_con(u,-3.53-u*.00191),h,28.8 if u<760 else 30.25,depth))
    concorde.extend([((-835.,-857.),9.95,30.,1.76),((-822.,-862.),9.72,29.8,1.72),
                     ((-808.,-865.),9.48,29.6,1.68),((-794.,-866.),9.34,29.45,1.59),
                     ((-778.,-865.4),9.16,29.25,1.57),(_ile(0,-.52),9.06,29.,1.48)])
    iles = [(_ile(u,v),h,w,d) for u,v,h,w,d in (
        (0,-.52,9.06,29,1.48),(24,-.43,9.06,29,1.65),(46,-.38,9.14,29,1.97),
        (70,-.34,9.22,29,2.38),(92,-.27,9.31,29,2.77),(108.7,-.2,9.35,29,3.04),
        (137,-.08,9.26,29,2.61),(161,.04,9.17,29,2.02),(183,.22,9.09,29,1.52),
        (201,.35,9.04,29,1.16),(216,.4,9.03,29,1.10),(225,.53,9.02,29,1.10))]
    casino = [(_ile(u,v),h,w,d) for u,v,h,w,d in (
        (225,.53,9.02,29,1.10),(231,.69,9.,17.,1.10),(246,.87,8.94,11.32,1.24),
        (278,.97,8.92,11.18,1.34),(307,1.11,8.93,11.14,1.37),
        (339.5,1.2,9.05,11.44,1.42),(373,1.35,9.11,11.4,1.3),
        (407.3,1.5,9.08,11.4,1.42),(437,1.63,8.86,11.24,1.31),
        (457,1.77,8.6,11.25,1.23),(471,1.33,8.28,11.6,1.16))]
    casino.extend([((-282.,-769.7),7.99,12.,1.12),((-269.,-773.7),7.44,12.7,1.03)])
    cosmos = [(_cos(u,-.52-u*.0029),h,10.4,.91) for u,h in (
        (-7,3.05),(0,3.27),(32,3.95),(62,4.32),(93,4.51),(124,4.47),
        (155,4.19),(186,3.79),(205,3.24),(211,3.17))]
    victoria = [(_vic(u,-4.95+.00181*u),14.94-u*.00774,w,1.58) for u,w in (
        (-20.,22.),(20.,22.),(99.,22.),(178.,22.),(257.,22.),(335.8,22.),
        (414.6,22.),(493.45,22.),(572.3,22.),(651.3,23.7),(664,23.7),(705,23.7),
        (720,23.7),(777,23.7),(841,23.7))]
    return dict(concorde=concorde, iles=iles, casino=casino, cosmos=cosmos, victoria=victoria)


def _prepare_bridges(site):
    """Retain the crossing roads under the decks, remove submerged duplicates."""
    reaches = []
    for name,sections in _alignments().items():
        axis = shp.LineString([v[0] for v in sections])
        limit = {"cosmos":7, "casino":8, "victoria":14}.get(name,17)
        if name == "casino":
            axis = shp.LineString([v[0] for v in sections[:2]]).buffer(17).union(axis.buffer(limit))
        else:
            axis = axis.buffer(limit)
        reaches.append(axis)
    mask = shp.union_all(reaches)
    retained = []
    removed = 0
    for f in site.context["features"]:
        if f["kind"] not in ("rail","road","service","path") or len(f["points"])<2:
            retained.append(f)
            continue
        line = shp.LineString(f["points"])
        # Some OSM segments are split where tiles meet. Keep any meaningful
        # run beyond the projection. Side paths and roads under the crossing
        # do not follow the long axis and should keep their original grade.
        if not mask.intersects(line) or line.intersection(mask).length < .86*line.length:
            retained.append(f)
            continue
        a,b = np.array(f["points"])[[0,-1]]
        if abs(b[1]-a[1]) > max(2,abs(b[0]-a[0])*.94):
            retained.append(f)
            continue
        removed += 1
    site.context["features"] = retained
    return removed


def prepare(site):
    """Identify the three Overture placeholders spatially before architecture."""
    if site.id != 98 or hasattr(site,"montreal"):
        return
    if not np.allclose((site.lon,site.lat),ORIGIN,rtol=0,atol=1.e-7) or site.site["heightBase"] != 11:
        raise ValueError("Check Montréal georeferencing")
    kept, found = [], []
    for f in site.context["features"]:
        if f["kind"] == "building" and len(f["points"])>18:
            p = shp.Polygon(f["points"])
            if p.covers(shp.Point(DOME[:2])) and p.area>3500:
                found.append("Biosphere")
                continue
            if f.get("sub")=="retail" and p.intersects(shp.Point(-256,-555).buffer(35)) and p.area>1300:
                found.append("Casino")
                continue
        kept.append(f)
    if found.count("Biosphere")!=1 or found.count("Casino")!=2:
        raise ValueError("Check the Montréal pavilion footprints")
    site.context["features"] = kept
    site.montreal = dict(footprints=len(found),replacedAccess=_prepare_bridges(site))


def _quad(batch, a, b, low, high, tint):
    batch.quad(_pos(a,low),_pos(a,high),_pos(b,high),_pos(b,low),tint)


def _block(batch, points, base, top, tint, roof=None):
    """Extruded footprint, in consistent clockwise plan order."""
    poly = shp.orient_polygons(shp.Polygon(points))
    if not poly.is_valid or poly.area<.01 or base >= top:
        raise ValueError("Invalid Montréal volume")
    p = list(poly.exterior.coords)
    for a,b in zip(p,p[1:]):
        _quad(batch,a,b,base,top,tint)
    batch.roof(poly,top,roof or tint)


def _rect(batch, center, width, depth, angle, base, top, tint, roof=None):
    f = _basis(center,angle)
    _block(batch,[f(a*width,b*depth) for a,b in ((-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5))],base,top,tint,roof)


def _rod(batch,a,b,radius,tint):
    """Open triangular strut with shared edges, six triangles."""
    a,b = np.asarray(a),np.asarray(b)
    axis = b-a
    length = np.linalg.norm(axis)
    if length < .005:
        return
    axis /= length
    v = np.cross(axis,(0.,0.,1.) if abs(axis[2])<.94 else (1.,0.,0.))
    v = radius*v/np.linalg.norm(v)
    u = np.cross(axis,v)
    ends = (v, -.5*v+.866025*u, -.5*v-.866025*u)
    batch.add([x+d for x in (a,b) for d in ends],
              (0,3,4,0,4,1,1,4,5,1,5,2,2,5,3,2,3,0),tint)


def _unit(a):
    return a / np.linalg.norm(a)



def _biosphere(mesh):
    """Icosahedral shell and its dual. No acrylic cladding after 1976."""
    from scipy.spatial import ConvexHull
    solid, steel, glass, shell = mesh["stone"],mesh["steel"],mesh["glass"],mesh["biosphere"]
    ico = [(0.,0.,1.), (0.,0.,-1.)]
    for sign in (-1,1):
        for i in range(5):
            angle = .152 + TAU*(i+(.5 if sign<0 else 0))/5
            ico.append((*(_axis(angle)*math.sqrt(.8)),sign/math.sqrt(5)))
    ico = np.asarray(ico)
    outer, index, cells = [], {}, []
    frequency = 10
    for a,b,c in ico[ConvexHull(ico).simplices]:
        face = {}
        for u in range(frequency+1):
            for v in range(frequency+1-u):
                d = _unit((frequency-u-v)*a + u*b + v*c)
                key = tuple(np.rint(d*1.e6).astype("i4"))
                if key not in index:
                    index[key] = len(outer)
                    outer.append(DOME+RADIUS*d)
                face[u,v] = index[key]
        for u in range(frequency):
            for v in range(frequency-u):
                cells.append((face[u,v],face[u+1,v],face[u,v+1]))
                if u+v+1 < frequency:
                    cells.append((face[u+1,v],face[u+1,v+1],face[u,v+1]))
    outer = np.array(outer)
    inner = []
    edges = {}
    cutoff = 2.98
    for j,(a,b,c) in enumerate(cells):
        inward = DOME+(RADIUS-1.48)*_unit(outer[[a,b,c]].mean(axis=0)-DOME)
        inner.append(inward)
        for x,y in ((a,b),(b,c),(c,a)):
            edges.setdefault((min(x,y),max(x,y)),[]).append(j)
        if j%2==0 and inward[2]>cutoff and outer[a,2]>cutoff:
            _rod(shell,inward,outer[a],.075,STEEL)
    count = 0
    for (a,b),twins in sorted(edges.items()):
        p,q = outer[a],outer[b]
        if max(p[2],q[2])<cutoff:
            continue
        if min(p[2],q[2])<cutoff:
            ref = p+(q-p)*((cutoff-p[2])/(q[2]-p[2]))
            if p[2]<cutoff:
                p=ref
            else:
                q=ref
            foot = DOME[:2] + _unit(ref[:2]-DOME[:2])*math.sqrt(RADIUS**2-(cutoff-DOME[2])**2)
            _rod(shell,ref,_pos(foot,cutoff),.10,SILVER)
        _rod(shell,p,q,.125,PEARL)
        count += 1
        # The inner hexagonal lattice uses a thin radial strip at this
        # distance. The visible triangular layer has full sections.
        r,s = [inner[i] for i in twins]
        if min(r[2],s[2])>cutoff:
            w = _unit(np.cross(s-r,r-DOME))*.084
            shell.quad(r+w,r-w,s-w,s+w,SILVER)
    rim = math.sqrt(RADIUS**2-(cutoff-DOME[2])**2)
    for j in range(96):
        p,q=[DOME[:2]+rim*_axis(TAU*k/96) for k in (j,j+1)]
        _rod(shell,_pos(p,cutoff),_pos(q,cutoff),.19,SILVER)
        if j%3==0:
            solid.beam(_pos(p,1.33),_pos(p,cutoff),.68,CAST,caps=True)
    # Interior museum decks. LiDAR levels are used directly on the same datum.
    for x,z,w,d,top in ((-694.2,-1526.4,17.4,16.3,32.36),(-690.3,-1496.6,13.8,37.1,24.09),
                         (-714.,-1513.2,18.3,29.,10.88),(-676.9,-1510.,12.4,25.,9.85),
                         (-692.,-1492.3,23.2,26.8,8.85),(-702.,-1514.,12.1,15.2,14.18)):
        axis=_basis((x,z),.066)
        _rect(glass,(x,z),w,d,.066,2.,top-.4,GLASS)
        _rect(solid,(x,z),w+.8,d+.8,.066,top-.43,top,PEARL,"#acaba0")
        for h in np.arange(6.7,top-.48,4.4):
            _rect(steel,(x,z),w+.14,d+.14,.066,h,h+.24,STEEL)
        for side in (-1,1):
            for i in range(8):
                p=axis((i/7-.5)*w,side*d/2)
                steel.beam(_pos(p,2.),_pos(p,top),.136,SILVER)
    for i in range(10):
        p = (-726.+i*1.86,-1503.+i*.12)
        steel.beam(_pos(p,10.96),_pos((p[0]-1.12,p[1]+15.6),10.96),.29,SILVER)
    return count


def _ring(batch,p,profile,sides=64):
    """Lathe for the recessed glass drum and thin floor plates."""
    angle = np.arange(sides)*TAU/sides
    unit = np.column_stack((np.cos(angle),np.sin(angle)))
    last = None
    for r,h,tint in profile:
        ring = np.column_stack((p+r*unit,np.full(sides,h)))
        if last is not None:
            for i in range(sides):
                batch.quad(last[i-1],ring[i-1],ring[i],last[i],tint)
        last=ring


def _quebec(mesh):
    # The 1967 curtain wall was subsequently changed to bronze-gold glass.
    stone, steel, glass = mesh["stone"],mesh["steel"],mesh["glass"]
    center=(-274.91,-447.29)
    bearing=.03573
    local=_basis(center,bearing)
    _rect(stone,center,57.6,57.2,bearing,-4.,-.76,STONE,"#c0ab8f")
    _rect(glass,center,37.5,37.5,bearing,-.81,5.1,BLACK)
    for j in range(4):
        e,n = _axis(bearing+j*TAU/4),_axis(bearing+j*TAU/4+TAU/4)
        def panel(t,h):
            return _pos(np.asarray(center) + (e+t*n)*(21.03+(h-4.9)*.117), h)
        for k in range(23):
            a,b = k/11.5-1,(k+1)/11.5-1
            color=("#997858","#ad8763","#80674f","#a78764")[j]
            glass.quad(panel(a,4.9),panel(a,27.56),panel(b,27.56),panel(b,4.9),color)
            steel.beam(panel(a,4.88),panel(a,27.65),.115,"#635548")
        for h in (4.9,10.5,16.1,21.7,27.51):
            steel.beam(panel(-1,h),panel(1,h),.167,GOLD)
        for side in (-.79,.79):
            p = local(side*21.2,21.8 if j%2 else -21.8)
            if j<2:
                stone.beam(_pos(p,-.8),_pos(p,5.24),1.1,CEMENT)
    _rect(stone,center,42.15,42.15,bearing,4.62,5.03,CEMENT)
    _rect(steel,center,47.51,47.51,bearing,27.47,27.82,SILVER,"#58585c")
    for x,z in ((-288,-455),(-271,-458),(-260,-439)):
        _rect(steel,(x,z),5.6,4.4,bearing,27.81,28.67,SILVER)
    # Enclosed gallery along the former pavilion's north face, over the inlet.
    _rect(glass,(-277.62,-486.21),10.8,34.2,.041,6.16,11.56,GLASS)
    for sign in (-1,1):
        for z in np.arange(-501,-470,2.4):
            p=(-277.62+sign*5.36-(z+486.21)*.041,z)
            steel.beam(_pos(p,6.16),_pos(p,11.71),.172,PEARL)
    for low,high in ((5.76,6.44),(11.51,12.32)):
        _rect(stone,(-277.62,-486.21),11.31,34.7,.041,low,high,PEARL)


def _casino(mesh):
    stone,metal,glass=mesh["stone"],mesh["steel"],mesh["glass"]
    center=np.array((-256.,-555.))
    def point(a,r,h):
        return _pos(center+_axis(a)*r,h)
    # Asymmetric low annexes, lift shafts and the two triangular canopies.
    for p,w,d,h in (((-272.,-528.),59.,50.,11.1),((-248.,-524.),35.,44.,12.53),
                    ((-272.,-557.),66.,34.,11.05),((-273.,-501.),25.,8.,20.71)):
        _rect(stone,p,w,d,.039,-2.8,h,"#98999b",SILVER)
        _rect(glass,p,w+.18,d+.18,.039,h-3.57,h-.63,GLASS)
    _block(glass,[(-214.,-553.),(-176.,-516.),(-218.,-519.)],-2.4,12.88,GLASS)
    _block(stone,[(-215.,-558.),(-172.,-511.),(-218.,-514.)],12.87,13.39,PEARL)
    _block(stone,[(-304.,-573.),(-298.,-538.),(-270.,-539.),(-268.,-577.)],10.7,13.69,SILVER)
    _ring(glass,center,[(23.,.4,BLACK),(25.1,13.7,"#3d515b"),(24.8,23.8,GLASS),
                        (24.3,31.2,"#40515e"),(21.3,31.35,BLACK),(21.3,36.78,"#775f4f")])
    for h,r in ((5.6,25.),(9.12,26.),(13.71,26.25),(17.36,26.1),(21.45,25.9),
                (25.01,25.6),(28.26,25.2),(31.12,27.9),(34.5,22.4),(37.49,22.9)):
        _ring(metal,center,[(r-.35,h-.27,UNDER),(r,h-.19,PEARL),(r,h,PEARL),(r-2.,h,SILVER)])
    stone.roof(shp.Point(center).buffer(22.8,quad_segs=16),37.49,"#a4a19a")
    _block(metal,[(-270,-569),(-249,-566),(-252,-538),(-272,-542)],37.44,40.46,SILVER)
    for i in range(15):
        p=(-248.+(i%3)*3.76,-561.+(i//3)*3.2)
        _rect(metal,p,2.86,2.6,.02,37.49,38.71,PEARL,STEEL)
    for x,z,w,d,h in ((-269,-522,10.,11.,42.1),(-292,-565,9.,7.,37.56)):
        _rect(metal,(x,z),w,d,.117,10.7,h,"#838994",PEARL)
        for dh in np.arange(14,h-1,4.1):
            _rect(glass,(x,z),w+.14,d+.14,.117,dh,dh+1.63,BLACK)
    # Individual brise-soleil, with the offset and direction changing by
    # azimuth. The broad flared face is the side seen from the racing line.
    for k in range(150):
        t = 2.4*k
        a = math.radians(t)
        if 96<t<120 or 187<t<198:
            continue
        if t>=199 and t<327:
            h0 = 14.25+2.6*math.cos(2*a)
            r0,r1 = 34.8-1.8*math.cos(a),26.22
            h1=25.7+4.4*(t-199)/128
            high=38.2+5.9*max(0,(t-282)/45)
        else:
            h0,h1=24.32,31.31
            r0,r1=36.55+1.9*math.cos(a*2),28.15
            high=37.91+5.9*max(0,(t-327)/33) if t>=327 else 38.1+2.55*math.sin(a)
        # Recessed windows remain visible between the paired return flanges.
        for r,h,s,j in ((r0,h0,r1,h1),(r1-.3,h1+.18,r1-.75,high)):
            p,q=point(a,r,h),point(a,s,j)
            outer1,outer2=point(a,r+.88,h+.24),point(a,s+.61,j+.15)
            metal.quad(p,q,outer2,outer1,PEARL)
            _rod(metal,outer1,outer2,.123,"#f1f0eb")
        angle=a+TAU/150
        metal.quad(point(a,r0,h0),point(angle,r0,h0),point(angle,r0-.95,h0-.26),point(a,r0-.95,h0-.26),SILVER)
        if k%3==0:
            metal.beam(point(a,24.4,h1),point(a,r1,h1),.18,STEEL)
            metal.beam(point(a,21.1,min(high,36.3)),point(a,r1-.5,min(high,36.3)),.14,STEEL)
    # Triangular entrance facing the roundabout and folded arrival roof.
    _block(glass,[(-278.,-587.),(-234.,-618.),(-237.,-579.)],-.45,8.82,GLASS)
    _block(metal,[(-284.,-588.),(-232.,-625.),(-237.,-577.)],8.74,9.25,PEARL)
    for j in range(13):
        f=j/13
        p=(-278.+44*f,-587.-31*f)
        metal.beam(_pos(p,.14),_pos(p,8.94),.185,SILVER)
    # Open steelwork and a thin elevated plate over the arrival lane.
    for j in range(26):
        a,b=[TAU*i/26 for i in (j,j+1)]
        def spoke(t,r,h):
            return _pos(np.array((-211.2,-604.1))+r*_axis(t),h)
        metal.quad(spoke(a,8.,8.18),spoke(a,14.1,8.74),spoke(b,14.1,8.74),spoke(b,8.,8.18),PEARL)
        metal.beam(spoke(a,8.,8.12),spoke(a,14.4,8.87),.21,STEEL)
        if j%4==0:
            metal.beam(spoke(a,10.,.15),spoke(a,10.,8.49),.42,PEARL)
    _quebec(mesh)


def _deck(mesh, sections, name):
    """Single watertight slab per reach, variable section, parapets and kerbs."""
    steel,road = mesh["steel"],mesh["deck"]
    p=np.asarray([s[0] for s in sections])
    direction=np.diff(p,axis=0)
    direction/=np.linalg.norm(direction,axis=1)[:,None]
    tangent=np.vstack((direction[0],direction[1:]+direction[:-1],direction[-1]))
    normal=tangent[:,[1,0]] * (-1,1) / np.linalg.norm(tangent,axis=1)[:,None]
    rail=name in ("victoria","diversion")
    roadcolor=("#6e6960" if rail else "#777675" if name=="cosmos" else ASPHALT)
    def pt(i,x=0.,dy=0.):
        return _pos(p[i]+normal[i]*x,sections[i][1]+dy)
    def across(i,side,dy=0.,inset=0.):
        return pt(i,side*(sections[i][2]/2-inset),dy)
    cumulative=0.
    for i in range(len(p)-1):
        j=i+1
        length=math.dist(p[i],p[j])
        bottom,base=-sections[i][3],-sections[j][3]
        a,b,c,d=across(i,-1),across(i,1),across(j,1),across(j,-1)
        road.quad(a,b,c,d,roadcolor)
        road.quad(across(i,-1,bottom),across(j,-1,base),across(j,1,base),across(i,1,bottom),UNDER)
        for side in (-1,1):
            edge=across(i,side)
            end=across(j,side)
            road.quad(edge,end,across(j,side,base),across(i,side,bottom),
                      OXIDE if rail else CEMENT)
            curb=1.35 if name in ("concorde","iles") else .82 if name=="casino" else .42
            # At the D ramps the broad deck divides into three carriageways.
            exit_edge=(name=="casino" and i<2) or (name=="iles" and j==len(p)-1)
            if not exit_edge:
                railcoat=OXIDE if rail else MINT if name=="concorde" else STEEL
                road.beam(across(i,side,.12,curb/2),across(j,side,.12,curb/2),curb,CEMENT,.25)
                for y in (.49,1.08):
                    steel.beam(across(i,side,y,.17),across(j,side,y,.17),.10,railcoat,.114)
                # Repeated supports are prisms rather than an alpha fence.
                n=max(1,math.ceil(length/(7.2 if rail else 5.2)))
                low,high=np.asarray(across(i,side,.23,.17)),np.asarray(across(j,side,.23,.17))
                for t in range(n):
                    q=low+(high-low)*(t/n)
                    _rod(steel,q,q+(0,0,.89),.079,railcoat)
            if rail:
                for v in (1.45,2.89):
                    steel.beam(pt(i,side*v,.096),pt(j,side*v,.096),.135,SILVER,.164)
            if not rail:
                road.beam(pt(i,side*2.88,.028),pt(j,side*2.88,.028),.14,PEARL,.026)
        if rail:
            steps=max(1,round(length/3))
            for k in range(steps):
                f=(k+.5)/steps
                l,r=((1-f)*np.array(pt(i,v,.018))+f*np.array(pt(j,v,.018)) for v in (-3.61,3.61))
                road.beam(l,r,.25,"#50443b",.064)
        else:
            t=math.ceil(cumulative/8.5)*8.5-cumulative
            while t<length-.21:
                a,b=(np.asarray(pt(n,0,.032)) for n in (i,j))
                road.beam(a+(b-a)*t/length,a+(b-a)*min(t+3.45,length)/length,.135,"#e8c766",.024)
                t+=8.5
        cumulative+=length
    for i in (0,-1):
        depth=-sections[i][3]
        road.quad(across(i,-1),across(i,1),across(i,1,depth),across(i,-1,depth),CEMENT)
    return round(cumulative,2)


def _pier(batch, q, t, offset, base, top, length, width, tint=CEMENT):
    pts = [q(t+x*length,offset+v*width) for x,v in ((-.5,0),(-.39,-.5),(.39,-.5),
                                                 (.5,0),(.39,.5),(-.39,.5))]
    _block(batch,pts,base,top,tint)


def _lamp(mesh,p,d,h,cast):
    metal=mesh["steel"]
    q=np.asarray(_pos(p,h))
    top=q+(0,0,9.25)
    tip=top+np.array((*d,.53))
    _rod(metal,q,top,.122,cast)
    _rod(metal,top,tip,.086,cast)
    metal.beam(tip,tip+np.array((*_unit(d),-.07)),.4,PEARL,.23,True)


def _abutment(site,batch,reach,end):
    p,h,w,d = reach[end]
    v=np.asarray(p)-reach[-2 if end==-1 else 1][0]
    axis=_unit(v)
    normal=axis[[1,0]]*(-1,1)
    # Clip to the actual ground at the approach, including both shoulders.
    width=w/2
    toe=p+axis*4.
    for s in (-1,1):
        a,b=p+normal*s*width,toe+normal*s*width
        c=toe+normal*s*.01
        y,z=site.ground.height([b,c])
        batch.quad(_pos(a,h),_pos(b,y+.043),_pos(c,z+.043),_pos(p,h),ASPHALT)
        _quad(batch,a,b,min(y,z,h)-1.9,h-.04,CEMENT)
    batch.beam(_pos(p-normal*width,h-d-1.11),_pos(p+normal*width,h-d-1.11),1.25,CEMENT,2.27,True)


def _pylons(mesh):
    stone,steel=mesh["stone"],mesh["steel"]
    # Piers of the Concorde are visible on both sides in the point cloud.
    for u,h in ((156,11.62),(316,12.67),(476,12.69),(636,11.52)):
        v=-3.53-u*.00191
        _pier(stone,_con,u,v,-8.,h-3.85,5.05,25.8)
        _pier(stone,_con,u,v,-6.76,-.81,6.17,27.,STONE)
        stone.beam(_pos(_con(u,v-13.59),h-4.1),_pos(_con(u,v+13.59),h-4.1),6.2,CAST,.99)
    for u,h in ((-15,9.86),(47,10.48),(729,10.58),(769,10.4),(817,10.28),(865,10.21),(904,10.14)):
        _pier(stone,_con,u,-3.53-u*.00191,-2.8,h-1.58,2.55,19.5)
    for side in (-1,1):
        for u in range(50,906,48):
            h=np.interp(u,[0,160,385,650,840,905],[10.,11.65,12.8,11.38,10.26,10.13])
            _lamp(mesh,_con(u,-3.53-u*.00191+side*13.85),_axis(1.09)*(-2.87*side),h,STEEL)

    # The Expo-Express stays have been removed. The pair of tall cast
    # concrete spires is still measured on either side of the des Îles deck.
    for side in (-1,1):
        last=None
        for y,span,w in ((-7.8,18.1,11.75),(0.,17.9,10.61),(9.2,17.92,7.62),
                         (19.,17.13,5.96),(30.,15.74,4.14),(39.1,14.7,2.41),(41.04,14.6,1.67)):
            corners=[_pos(_ile(108.7+a*w,side*span-.2+b*w),y)
                     for a,b in ((-.5,0),(-.34,-.42),(0,-.52),(.34,-.42),(.5,0),(.34,.42),(0,.52),(-.34,.42))]
            if last:
                for i in range(len(corners)):
                    stone.quad(last[i-1],corners[i-1],corners[i],last[i],CAST if i%2 else "#b8b2a7")
            last=corners
        stone.add(last,(0,7,6,0,6,5,0,5,4,0,4,3,0,3,2,0,2,1),SILVER)
        _rod(steel,_pos(_ile(108.7,side*14.6-.2),41.),_pos(_ile(108.7,side*14.6-.2),42.48),.075,STEEL)
    _pier(stone,_ile,108.7,-.2,-7.42,6.82,5.45,31.,CAST)
    for u,y,width in ((-32,7.88,18.),(4,7.64,18.),(198,7.98,21.),(248,7.78,8.),
                      (290,7.68,8.),(339.5,7.78,8.),(407.3,7.81,8.),(450,7.43,8.),(475,7.01,8.)):
        _pier(stone,_ile,u,0 if u<199 else 1.24,-6.4,y,2.03,width)
    # The more recent Casino extension *does* have two pairs of stayed masts.
    for u,v in ((339.5,1.2),(407.3,1.5)):
        for side in (-1,1):
            a=_pos(_ile(u,v+side*5.73),8.43)
            b=_pos(_ile(u,v+side*5.73),21.28)
            steel.beam(a,b,.72,PEARL,.76,True)
            for sense in (-1,1):
                for i in range(4):
                    low=_pos(_ile(u+sense*(20.+3.05*i),v+side*5.55),9.14)
                    high=_pos(_ile(u,v+side*5.73),19.43+i*.54)
                    _rod(steel,low,high,.073,PEARL)
    for u in range(30,192,42):
        for side in (-1,1):
            _lamp(mesh,_ile(u,side*13.8),_axis(1.767)*(-side*2.44),9.19,STEEL)
    for u in range(12,204,21):
        for side in (-1,1):
            p=_cos(u,-.52-u*.0029+side*4.86)
            h=3.19+1.35*math.sin(math.pi*u/205)
            _lamp(mesh,p,_axis(1.57)*(-side*1.67),h,UNDER)
        for du in range(0,21,3):
            p=_cos(u+du,-3.14)
            h=3.19+1.35*math.sin(math.pi*(u+du)/205)
            _rod(steel,_pos(p,h),_pos(p,h+1.),.083,PEARL)
    for u in (3,202):
        _pier(stone,_cos,u,-.8,-7.,2.85,3.05,10.5)


def _ramps(site,mesh):
    """Separate descents to street level on Île Notre-Dame."""
    paths=(
        [(-536.,-828.4,8.97),(-524.,-826.,8.12),(-511.,-823.2,7.37),(-503.,-824.,6.87),
         (-496.,-829.,6.23),(-490.,-837.,5.53),(-486.,-850.,4.8),(-485.,-866.,4.04),
         (-490.,-876.,3.51),(-499.,-883.,3.11)],
        [(-537.,-806.5,8.97),(-527.,-803.5,7.95),(-519.,-799.,7.29),(-510.,-795.,6.86),
         (-506.,-791.,6.49),(-505.,-779.,5.79),(-510.,-769.,5.26),(-519.,-766.,4.54),
         (-528.,-767.,3.91)])
    lengths=[]
    for path in paths:
        reach=[((x,z),h,7.1,1.03) for x,z,h in path]
        lengths.append(_deck(mesh,reach,"ramp"))
        for j in (3,5,7):
            x,z,h=path[j]
            _rect(mesh["stone"],(x,z),2.1,2.1,0.,-.19,h-.96,CEMENT)
        _abutment(site,mesh["deck"],reach,-1)
    return lengths


def _victoria(mesh):
    steel,stone=mesh["steel"],mesh["stone"]
    for u in (20.,99.,178.,257.,335.8,414.6,493.45,572.3,651.3,665.,705.):
        x=-4.95+.00181*u
        _pier(stone,_vic,u,x,-7.,13.41-u*.00774,5.91,25.9,STONE)
    for a,b in ((-20.,20.),(20.,99.),(99.,178.),(178.,257.),(257.,335.8),(335.8,414.6),
                (414.6,493.45),(493.45,572.3),(572.3,651.3),(665.,705.)):
        def pt(t,side,h):
            return _pos(_vic(t,-4.95+.00181*t+side*5.7),15.01-t*.00774+h)
        for side in (-1,1):
            top=12.35 if a>=178 else 9.41
            steel.beam(pt(a,side,top),pt(b,side,top),.44,OXIDE,.62)
            steps=np.linspace(a,b,11)
            for i,(u,v) in enumerate(zip(steps,steps[1:])):
                steel.beam(pt(u,side,0),pt(u,side,top),.29,OXIDE)
                steel.beam(pt(u,side,0),pt(v,side,top),.26,RUST)
                steel.beam(pt(u,side,top),pt(v,side,0),.21,OXIDE)
                if i%2==0:
                    steel.beam(pt(u,side,top),pt(v,-side,top),.24,OXIDE)
            steel.beam(pt(b,side,0),pt(b,side,top),.35,OXIDE)
        for t in (a,b):
            steel.beam(pt(t,-1,top),pt(t,1,top),.38,OXIDE)
    for t in (665.,705.):
        for side in (-1,1):
            p=_vic(t,-3.74+side*5.72)
            steel.beam(_pos(p,9.3),_pos(p,59.7),1.02,OXIDE,.89,True)
            q=_vic(t+3.1,-3.74+side*5.72)
            steel.beam(_pos(q,9.3),_pos(q,59.7),1.02,OXIDE,.89,True)
            for j in range(9):
                steel.beam(_pos(p,10.+5.5*j),_pos(q,15.5+5.5*j),.34,RUST)
        _rect(steel,_vic(t+1.,-3.74),6.2,13.3,-.45,55.,59.82,STEEL,SILVER)
    for v in (-9.4,1.9):
        steel.beam(_pos(_vic(665,v),55.8),_pos(_vic(705,v),55.8),.64,OXIDE)
    branch=[((x,z),h,12.4,1.29) for x,z,h in ((-144,810,13.8),(-115,805,13.6),(-75,803.2,13.5),
             (-42,806.7,13.43),(-15,811.1,13.41),(6,817.1,13.45),(46,833.2,13.52),
             (85,849.3,13.59),(129,868.,13.7))]
    _deck(mesh,branch,"diversion")
    for x,z in ((-115,805),(-75,803.2),(6,817.1),(85,849.3)):
        _rect(stone,(x,z),4.3,16.,.24,-7.,12.6,STONE)
    for side in (-1,1):
        for (a,y,_,_),(b,h,_,_) in zip(branch[2:],branch[3:]):
            p,q=np.asarray(a),np.asarray(b)
            offset=_unit((q-p)[[1,0]])*(-side*5.59,side*5.59)
            left,right=p+offset,q+offset
            steel.beam(_pos(left,y+7.13),_pos(right,h+7.13),.41,OXIDE)
            for t in np.arange(0,1,.2):
                steel.beam(_pos(left+(right-left)*t,y),_pos(left+(right-left)*(t+.2),h+7.13),.31,RUST)
                steel.beam(_pos(left+(right-left)*t,y+7.13),_pos(left+(right-left)*(t+.2),h),.28,OXIDE)


def build(site,layer,stats):
    if site.id != 98:
        return []
    from blender_mesh import Batch
    prepare(site)
    mesh={name:Batch("montreal-"+name,roughness=roughness,metalness=metal,shadow=name!="biosphere")
          for name,roughness,metal in (("stone",.81,0),("glass",.25,.33),("steel",.49,.29),
                                       ("biosphere",.54,.21),("deck",.9,0))}
    count=_biosphere(mesh)
    _casino(mesh)
    routes=_alignments()
    lengths={k:_deck(mesh,v,k) for k,v in routes.items()}
    for key,end in (("concorde",0),("casino",-1),("cosmos",0),("cosmos",-1),("victoria",-1)):
        _abutment(site,mesh["deck"],routes[key],end)
    _pylons(mesh)
    ramps=_ramps(site,mesh)
    _victoria(mesh)
    stats["montreal"]=dict(**site.montreal,center=DOME.tolist(),radius=RADIUS,shellEdges=count,
        bridgesM=lengths,rampsM=ramps,source=list(SOURCES),
        triangles=sum(len(b.tris)//3 for b in mesh.values()))
    return [batch.finish(site,layer) for batch in mesh.values()]
