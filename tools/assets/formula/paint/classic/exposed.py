"""Open engine bays on the 1988 privateers and the first V12 Larrousse.

In metres relative to the rear axle, as in flanks.py. The packaging is
reconstructed from photos. See research/classic for evidence and limits.
"""
from math import cos, sin, radians

from surface import SIDES, arc, signed


# Filter crown, top of trumpets, bank pitch, first port. The LC88B's
# twelve short runners are almost hidden under a notably lower air filter.
_INDUCTION = {
    '1988-dallara-3087': (.808, .725, .125, .587),
    '1988-lola-lc88':    (.756, .678, .120, .600),
    '1988-rial-arc1':    (.747, .674, .122, .595),
    '1989-lola-lc88b':   (.687, .623, .091, .540),
}


def _bend(controls, count):
    """Sample successive cubic arcs, using shared tangents at each join."""
    pts = [controls[0]]
    for i in range(0, len(controls)-1, 3):
        segment = controls[i:i+4]
        for j in range(1, count+1):
            t = j/count
            a = 1-t
            pts.append(tuple(a**3*u + 3*a*a*t*v + 3*a*t*t*w + t**3*x
                             for u,v,w,x in zip(*segment)))
    return pts


def _filter(d, p, y, length, z0, z1):
    """One continuous, radiused foam element over both rows of trumpets."""
    n = d.level(40, 24, 16)
    v12 = d.id == '1989-lola-lc88b'
    width = .165 if v12 else .177
    def ring(z, trim):
        half = length/2-trim*(.37 if v12 else 1)
        return [((width-trim)*signed(cos(a), .38), y+half*signed(sin(a), .34), z)
                for a in arc(n)]
    base = [ring(z0-.008, .010), ring(z0-.004, .004), ring(z0+.004, .004)]
    p.grid('graphite', base, wrap=True)
    p.poly('shadow', base[0][:-1], True)
    if d.lod < 2:
        p.grid('steel', [ring(z0-.004, .003), ring(z0-.001, .003)], wrap=True)
    rounded = [(z0+.003, .005), (z0+.010, 0), (z1-.040, 0),
               (z1-.019, .006), (z1-.007, .019), (z1-.002, .033), (z1, .051)]
    if v12:
        rounded = [(z0+.003,.005), (z0+.011,0), (z0+.027,.010), (z1-.020,.033),
                   (z1-.009,.061), (z1-.002,.104), (z1,.137)]
    if d.lod:
        rounded = [rounded[i] for i in (0, 2, 4, 6)]
    rows = [ring(*station) for station in rounded]
    # Keep the cap's grain at the same scale as the rolled edges.
    p.grid('duct', rows, wrap=True, tile=(21, 1.8), shade=lambda q,u,v: .66+.31*v)
    cap = rows[-1][:-1]
    p.poly('duct', cap, uvs=[(q[0]*15, (q[1]-y)*15) for q in cap], ao=.97)


def _trumpet(d, p, x, y, z, v12):
    """Spun intake with a returned lip, inside bore and throttle barrel."""
    t = .027 if v12 else .032
    h = z-(.515 if v12 else .529)
    base = (x, y, z)
    n = d.level(16, 10, 6)
    if d.lod == 0:
        rim = [(-h, t*.79), (-h*.57, t*.84), (-.030, t*.92),
               (-.015, t), (-.006, t*1.14), (-.003, t*1.24),
               (0, t*1.27), (.001, t*1.19), (-.002, t*1.10),
               (-.011, t*.97), (-.027, t*.84), (-h*.78, t*.72)]
        p.lathe('silver', base, rim, n, 'z', shade=lambda q,u,v: 1.0-.71*v**5)
        p.rod('shadow', (x,y,z-h*.81), (x,y,z-h*.77), t*.736, steps=n)
        p.lathe('steel', base, [(-h-.010,t), (-h+.005,t), (-h+.008,t*.815)], n, 'z')
    else:
        p.lathe('silver', base, [(-h,t*.79), (-.019,t), (0,t*1.26)], n, 'z')
    if d.lod < 2:
        p.rod('graphite', (x,y,.466), (x,y,z-h+.001), t*1.09, t*.98, steps=n, cap=False)


def _head(d, p, side, ys, v12):
    """Deck coordinates across and normal to the inclined head, in metres."""
    angle = radians(40 if v12 else 45)
    c, s = cos(angle), sin(angle)
    cy = (ys[0]+ys[-1])*.5
    half = (ys[-1]-ys[0])*.5 + (.043 if v12 else .059)
    def pt(a, y, b):
        return (side*(.205+a*c+b*s), y, .492-a*s+b*c)

    def extrusion(material, section, radius, bevel):
        stations = [(-radius, .91), (-radius+bevel, 1), (radius-bevel, 1), (radius, .91)]
        if d.lod:
            stations = [(-radius, 1), (radius, 1)]
        rows = [[pt(a*k, cy+u, b*k) for a,b in section] for u,k in stations]
        p.grid(material, [r+[r[0]] for r in rows], flip=side<0, wrap=True)
        for i in (0,-1):
            p.poly(material, rows[i], flip=(i==0) == (side>0))

    # From the inner shoulder around the cam boxes to the outer sill.
    cast = [(-.119,-.011), (-.110,0), (.106,0), (.119,-.016),
            (.111,-.080), (.096,-.091), (-.106,-.091), (-.118,-.077)]
    cover = [(-.112,-.006), (-.112,.021), (-.105,.037), (-.088,.044),
             (-.052,.044), (-.040,.041), (-.033,.032), (-.026,.018),
             (.026,.018), (.033,.032), (.040,.041), (.052,.044),
             (.088,.044), (.105,.037), (.112,.021), (.112,-.006)]
    if d.lod == 2:
        cast = cast[1:3]+cast[5:7]
        cover = [cover[i] for i in (0,2,4,7,8,11,13,15)]
    extrusion('graphite' if v12 else 'steel', cast, half, .006)
    extrusion('matte' if v12 else 'graphite', cover, half-.003, .011)
    if d.lod == 2:
        return
    for a in (-.11, .11):
        p.rod('steel', pt(a,cy-half,.002), pt(a,cy+half,.002), .003, steps=5)
    # Plugged camshaft ends and a scalloped lip along each cam carrier.
    for a in (-.069,.069):
        rear = cy-half+.003
        p.rod('graphite', pt(a,rear+.001,.009), pt(a,rear-.008,.009),
              .028, .026, steps=d.level(16,8,4))
        if not d.lod:
            p.rod('steel', pt(a,rear-.008,.009), pt(a,rear-.010,.009), .021, steps=14)
            p.rod('alloy', pt(a,rear-.010,.009), pt(a,rear-.015,.009), .007, steps=6, flat=True)
    for i,y in enumerate(ys):
        # Four individual leads per Cosworth bank, six boots on the V12.
        p.rod('rubber', pt(0,y,.017), pt(0,y,.039), .015, .012, steps=d.level(10,6,4))
        if not d.lod:
            p.rod('steel', pt(0,y,.035), pt(0,y,.039), .0128, steps=8)
        if v12:
            # Individual short leads run along the inner cam to the rear.
            path = _bend([pt(0,y,.038), pt(-.012,y,.061), pt(-.062,y,.060),
                          (side*.180,y-.024,.581)], d.level(6,3,2))
        else:
            entry = cy-.037 if i < len(ys)//2 else cy+.037
            k = i%3
            path = _bend([pt(0,y,.038), pt(-.005,y,.084), pt(-.042,entry,.061+.008*k),
                          pt(-.09,entry+.007*k,.058+.007*k), pt(-.131,entry+.014*k,.056+.006*k),
                          pt(-.15,entry+.008*k,.027), pt(-.157,entry+.008*k,-.020)], d.level(6,3,2))
        p.hose('black', path, .0037, steps=d.level(5,4,3))
        if d.lod:
            continue
        for a in (-.099, .099):
            p.rod('alloy', pt(a,y,.034), pt(a,y,.0445), .006, steps=6, flat=True)
            p.rod('steel', pt(a,y,.0445), pt(a,y,.046), .0035, steps=6, flat=True)
        for a in (-.024, .024):
            p.rod('alloy', pt(a,y+.029,.017), pt(a,y+.029,.024), .0045, steps=6)
    if not d.lod:
        _casting_marks(d, p, pt, side, cy, half, v12)


def _casting_marks(d, p, pt, side, cy, half, v12):
    """Raised lettering laid directly on the sloped casting, LOD0 only."""
    metal = 'steel' if v12 or d.id == '1988-rial-arc1' else 'alloy'

    def stroke(a, points, width, scale=1):
        strips = []
        for j,(u,v) in enumerate(points):
            u0,v0 = points[max(0,j-1)]
            u1,v1 = points[min(len(points)-1,j+1)]
            du,dv = u1-u0, v1-v0
            k = width*.5/(du*du+dv*dv)**.5
            strips.append([pt(a-(v*scale-f*du*k), cy+side*(u*scale+f*dv*k), .0447)
                           for f in SIDES])
        p.grid(metal, strips)

    if not v12:
        for i in SIDES:
            a = i*.070
            stroke(a, [(.063*cos(t), .020*sin(t)) for t in arc(32)], .0027)
            # Opposed ovals, as on the black Cosworth cam covers.
            paths = [[(-39,7),(-34,10),(-27,11),(-13,10),(-5,12)],
                     [(-18,10),(-23,6),(-30,-6),(-35,-9),(-40,-8),(-40,-4),(-35,0)],
                     [(-31,0),(-18,2),(-17,5)],
                     [(-10,3),(-15,2),(-19,-3),(-19,-7),(-16,-9),(-11,-7),(-8,-2),
                      (-8,2),(-11,3),(-12,1),(-9,-1),(-3,1),(0,3),(-6,-9),(0,-2),
                      (5,3),(8,3),(8,0),(11,-1),(17,2)],
                     [(27,1),(23,3),(18,1),(14,-3),(13,-7),(16,-9),(22,-7),(30,1),
                      (37,11),(26,-6),(26,-9),(30,-8),(36,-2)]]
            for path in paths:
                stroke(a, [(-i*u,-i*v) for u,v in path], .0024, .001)
        return
    for a in (-.091,-.049,.049,.091):
        stroke(a, [(-half+.026,0), (half-.026,0)], .0024)
    stems = {
        'L': [[(1,11),(1,0),(8,0)]],
        'a': [[(7,7),(7,0)],[(7,6),(4,7),(1,6),(0,3),(1,1),(4,0),(7,2)]],
        'm': [[(0,0),(0,7)],[(0,5),(2,7),(4,7),(5,5),(5,0)],[(5,5),(7,7),(9,7),(10,5),(10,0)]],
        'b': [[(0,11),(0,0)],[(0,5),(3,7),(6,6),(7,4),(7,2),(5,0),(2,0),(0,2)]],
        'o': [[(3,7),(1,6),(0,4),(0,2),(2,0),(5,0),(7,2),(7,5),(5,7),(3,7)]],
        'r': [[(0,0),(0,7)],[(0,4),(3,7),(6,7)]],
        'g': [[(7,7),(7,-2),(5,-4),(1,-4)],[(7,6),(4,7),(1,6),(0,3),(1,1),(4,0),(7,2)]],
        'h': [[(0,11),(0,0)],[(0,4),(2,7),(5,7),(7,5),(7,0)]],
        'i': [[(0,7),(0,0)],[(0,11),(0,9)]],
        'n': [[(0,7),(0,0)],[(0,4),(2,7),(5,7),(7,5),(7,0)]],
    }
    start = -47
    for letter in 'Lamborghini':
        for path in stems[letter]:
            stroke(.070, [(start+u+.25*v, v-3.5) for u,v in path], .0031, .002)
        start += 2.5+max(u for path in stems[letter] for u,v in path)


def _headers(d, p, side, ys, v12):
    """Fold back the aft runners to make room for the front branches."""
    def q(x,y,z):
        return side*x,y,z

    # Lanes at each throat, ordered from the back of the car. Two groups
    # of three per flank on the V12, four into one on the Ford.
    # Each row defines a bend tangent, followed by its long straight.
    # Preserve the space between neighbouring pipes all the way to the weld.
    if v12:
        lanes = [(.258,.026,.427,.353,.651,.554,.343), (.264,-.001,.361,.394,.704,.611,.321),
                 (.289,.011,.411,.393,.794,.704,.365), (.290,0,.410,.311,.758,.678,.302),
                 (.290,0,.410,.310,.770,.690,.256), (.290,0,.410,.352,.813,.733,.281)]
        centres = [(.380,.343), (.324,.280)]
        joint = q(.252,.418,.274)
    elif d.id == '1988-dallara-3087':
        # The F3000 tub ends abruptly. All four long sweeps are visible.
        lanes = [(.296,.008,.361,.394,.719,.564,.237), (.300,.012,.357,.394,.836,.698,.185),
                 (.302,.008,.346,.306,.952,.814,.235), (.300,.000,.334,.306,1.053,.894,.183)]
        centres = [(.349,.211)]
        joint = q(.267,.436,.211)
    else:
        lanes = [(.261,.010,.344,.342,.652,.562,.339), (.290,0,.410,.341,.716,.645,.385),
                 (.290,0,.410,.387,.830,.750,.385), (.290,0,.410,.389,.910,.830,.339)]
        centres = [(.366,.362)]
        joint = q(.267,.436,.303)
    r = .018 if v12 else .020
    n = d.level(11,7,5)
    for i,(y,(u,dy,w,x,apex,turn,z)) in enumerate(zip(ys,lanes)):
        cx,cz = centres[i//3 if v12 else 0]
        controls = [q(.210,y,.395), q(u,y+dy,w), q(x,apex,z), q(x,turn,z)]
        path = _bend(controls, d.level(11,6,3))
        path.extend(_bend([q(x,.523,z), q(x,.491,z), q(cx,.484,cz), q(cx,.451,cz)],
                          d.level(4,2,1)))
        p.hose(('steel','brushed','steel','alloy','brushed','steel')[i], path, r, steps=n)
        if not d.lod:
            # Port flange and heat-affected ring on the neck.
            p.rod('graphite', path[0], path[1], r+.009, steps=10)
            p.rod('burnt', path[1], path[2], r+.0017, steps=10, cap=False)
            for sign in SIDES:
                p.rod('alloy', (path[0][0],y+.023*sign,path[0][2]),
                      (path[1][0],path[1][1]+.023*sign,path[1][2]), .004, steps=6, flat=True)

    # Work back from the two fixed tailpipes emitted by flanks.plumbing.
    # A sleeved merger disappears inside each forward end.
    out = d.tailY+.165
    tip = out+.714
    handle = q(joint[0]*side+.044, joint[1]+.015, joint[2]+.016)
    for cx,cz in centres:
        throat = q(cx,.508,cz)
        path = _bend([throat, q(cx,.455,cz), handle, joint],
                     d.level(9,5,3))
        p.hose('brushed', path, [.044-.014*j/(len(path)-1) for j in range(len(path))], steps=n)
        if not d.lod:
            p.rod('blueSteel', path[2], path[3], .042, .041, steps=12, cap=False)
            p.rod('brushed', q(cx,.506,cz), q(cx,.513,cz), .045, .043, steps=12, cap=False)
    path = _bend([joint, q(.192,joint[1]-.020,joint[2]-.021), q(.142,tip+.055,.217), q(.142,tip-.038,.217)],
                 d.level(10,6,3))
    p.hose('steel', path, [.040-.015*j/(len(path)-1) for j in range(len(path))], steps=n)
    if not d.lod:
        p.rod('burnt', path[1], path[2], .0395, .0385, steps=12, cap=False)


def _v12_lines(d, p, q):
    """LC88B. Inlet at the rear, alloy return sweeping into the radiator."""
    n = d.level(12,7,5)
    sweep = [q(.196,1.008,.566), q(.269,1.012,.577), q(.282,1.018,.427), q(.348,1.035,.425),
             q(.388,1.045,.424), q(.429,1.075,.427), q(.438,1.106,.379)]
    forward = _bend(sweep,d.level(8,4,2))
    p.hose('silver', forward, .015, steps=n)
    p.rod('blue', forward[-3], forward[-2], .020, steps=6, flat=True)
    back = [q(.116,.527,.576), q(.123,.457,.603), q(.218,.455,.561), q(.248,.449,.499),
            q(.271,.444,.451), q(.277,.444,.404), q(.217,.435,.381),
            q(.184,.430,.368), q(.143,.402,.316), q(.133,.375,.299)]
    p.hose('brushed', _bend(back,d.level(6,3,2)), .013, steps=n)
    if d.lod == 2:
        return
    mid = _bend(back[:4], 10)
    p.rod('brake', mid[3], mid[4], .016, steps=n)
    p.rod('blue', mid[4], mid[5], .017, steps=6, flat=True)
    p.rod('blue', q(.175,1.006,.567), forward[1], .019, steps=6, flat=True)
    p.rod('alloy', q(.193,.514,.583), q(.193,1.011,.583), .0055, steps=7)
    p.rod('rubber', q(.180,.510,.581), q(.180,1.010,.581), .005, steps=7)
    for y in (.525,.772,.987):
        p.rod('steel', q(.179,y,.565), q(.195,y,.587), .0075, steps=6)
    if not d.lod:
        # Tie clips on the top fuel rail and blue unions on the braided return.
        for y in (.546,.741,.964):
            p.rod('gold', q(.193,y,.583), q(.193,y+.009,.583), .0074, steps=8)
        line = [q(.206,.488,.509), q(.264,.458,.516), q(.274,.434,.375), q(.187,.414,.366)]
        feed = _bend(line,9)
        p.hose('black', feed, .006, steps=7)
        p.rod('blue', feed[3], feed[4], .012, steps=6, flat=True)


def _water(d, p, side, v12):
    """Coolant return, hose unions and turned header tank."""
    def q(x,y,z):
        return side*x,y,z

    if v12:
        _v12_lines(d, p, q)
        return
    n = d.level(14,8,5)
    if d.id == '1988-dallara-3087':
        # The 3087's short sidepods leave the lower headers in full view.
        low = [q(.176,.456,.338), q(.249,.476,.294), q(.262,.499,.146), q(.262,.641,.146),
               q(.262,.747,.146), q(.272,.899,.15), q(.272,1.083,.165)]
        p.hose('brushed', _bend(low,d.level(7,4,2)), .015, steps=n)
        return
    rial = d.id == '1988-rial-arc1'
    x,y,z = .408,.466,.390
    p.lathe('graphite' if rial else 'brushed', q(x,y,z), [(0,.016),(.007,.031),(.013,.034),
            (.124,.034),(.133,.030),(.139,.010)], n, 'z')
    p.rod('steel', q(x,y,z+.133), q(x,y,z+.153), .011, steps=n)
    for dz in (.020,.115):
        p.rod('steel', q(x,y,z+dz), q(x,y,z+dz+.006), .035, steps=n, cap=False)
    inlet = q(.225,.561,.537)
    path = [q(x,y,z+.149), q(x,y,.590), q(.225,.561,.592), inlet]
    low = [q(x,y,z+.018), q(x,y+.031,.410), q(.429,.524,.412), q(.429,.545,.412),
           q(.429,.632,.412), q(.429,.851,.412), q(.429,.934,.412),
           q(.429,.998,.412), q(.429,1.033,.405), q(.429,1.033,.372)]
    p.rod('rubber', q(.429,1.033,.368), q(.429,1.033,.388), .023, steps=n)
    p.rod('graphite', q(x,y,.483), q(.223,.565,.486), .014, steps=6)
    if d.lod < 2:
        p.rod('blueSteel' if rial else 'brake', q(.429,.558,.412), q(.429,.649,.412),
              .022, steps=n)
        for station in (.568,.594,.638):
            p.rod('silver', q(.429,station,.412), q(.429,station+.006,.412), .023,
                  steps=n, cap=False)
    pipe = _bend(low,d.level(6,3,2)) + [q(.429,1.033,.333)]
    p.hose('alloy' if rial else 'silver', pipe, .017, steps=n)
    if d.lod < 2:
        p.hose('rubber', _bend(path,d.level(10,5,2)), .006, steps=6)
        p.rod('blueSteel', q(x,y,z+.146), q(x,y,z+.160), .012, steps=6, flat=True)
        a,b,c = inlet
        p.rod('steel', (a,b,c-.036), (a,b,c+.003), .011, steps=8)
        p.rod('alloy', (a,b,c-.010), (a,b,c-.003), .014, steps=6, flat=True)
        p.rod('brake', (a,b,c+.003), (a,b,c+.011), .008, steps=8)


def _rial(d, p):
    """Blue bridge around the open trumpets, visible in 1988_01_089–090."""
    # The leading end folds into the spine behind the roll hoop. At the
    # rear a narrow crosspiece ties the two cheeks to the transmission.
    rails = [(.374,.105,.387,.054), (.403,.126,.495,.074), (.453,.149,.584,.105),
             (.494,.167,.646,.093), (.541,.173,.677,.050), (.650,.175,.679,.044),
             (.938,.175,.679,.048), (1.020,.171,.666,.047),
             (1.069,.138,.604,.044), (1.132,.088,.571,.043)]
    if d.lod == 2:
        rails = [rails[i] for i in (0,2,4,6,7,9)]
    for side in SIDES:
        rings = []
        for y,x,z,h in rails:
            edge = [(-.013,0), (.002,0), (.007,-.005), (.007,-h+.006), (.003,-h), (-.013,-h)]
            rings.append([(side*(x+dx),y,z+dz) for dx,dz in edge])
        p.grid('base', [ring+[ring[0]] for ring in rings], wrap=True, flip=side<0)
        p.poly('base', rings[0], flip=side>0)
        p.poly('base', rings[-1], flip=side<0)
    # Return across the back in the same blue as the side rails.
    deck = []
    for y,x,z,h in rails:
        if y > .541:
            break
        deck.append([(u*(x-.008), y, z-.005*abs(u)**3) for u in (-1,-.72,0,.72,1)])
    p.grid('base', deck)
    p.grid('matte', [[(x,y,z-.006) for x,y,z in row] for row in deck], flip=True)


def build(d, p):
    crown, mouth, pitch, first = _INDUCTION[d.id]
    v12 = d.id == '1989-lola-lc88b'
    count = 6 if v12 else 4
    span = (count-1)*pitch
    cy = first+span*.5
    p.box('graphite', (0,cy,.338), (.336,span+.115,.230), .033)
    _filter(d, p, cy, span+(.099 if v12 else .118), mouth, crown)
    if d.id == '1988-rial-arc1':
        _rial(d, p)
    for side in SIDES:
        ys = [first+.005*side+j*pitch for j in range(count)]
        _head(d, p, side, ys, v12)
        _headers(d, p, side, ys, v12)
        _water(d, p, side, v12)
        for y in ys:
            _trumpet(d, p, side*.112, y, mouth, v12)
        if d.lod < 2:
            p.rod('alloy', (side*.159,ys[0]-.042,.563), (side*.159,ys[-1]+.042,.563),
                  .006, steps=d.level(8,5,4))
