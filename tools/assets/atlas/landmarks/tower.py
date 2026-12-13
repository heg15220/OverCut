"""RF-3D-03 §7.2. Austin observation tower and the amphitheatre's red fan."""
from .geometry import math, TAU, PEARL, WHITE, IRON, SHADOW, INK, ellipse, edges


def helix(g,deck,radius):
    # Two distinct climbs half a turn apart, with opposing landings. The
    # riser count is calculated from a nominal 17.5 cm and the deck height.
    n = 36
    turns = 11
    step = deck/(n*turns)
    inner = 1.97
    def at(i,r,lift=0):
        a = TAU*i/n
        return math.cos(a)*r,math.sin(a)*r,lift
    for offset in (0,n//2):
        for k in range(n*turns):
            i = k+offset
            j = i+1
            base = step*k
            top = base+step
            # The camera can see through the diagrid. Give each step a
            # horizontal tread and a vertical riser, plus a sloping soffit.
            g.quad(at(i,inner,top),at(j,inner,top),at(j,radius,top),at(i,radius,top),PEARL,"metal")
            g.quad(at(i,inner,base),at(i,inner,top),at(i,radius,top),at(i,radius,base),SHADOW,"metal")
            g.quad(at(i,inner,base-.12),at(i,radius,base-.12),at(j,radius,top-.12),at(j,inner,top-.12),IRON,"metal")
            g.quad(at(i,radius,base-.12),at(i,radius,top),at(j,radius,top),at(j,radius,top-.12),WHITE,"metal")
            if k%2==0:
                g.beam(at(i,radius,top),at(i,radius,top+1.05),.058,PEARL)
                g.beam(at(i,radius,top+1.05),at(i+2,radius,top+1.05+step*2),.061,WHITE)
    # Continuous exterior diagonals, in two courses offset by half a bay.
    outer = radius+.35
    for i in range(0,n,3):
        g.beam(at(i,outer,-.22),at(i,outer,deck),.16,WHITE,"painted")
        for k in range(turns):
            a,b=deck*k/turns,deck*(k+1)/turns
            for sign in (-1,1):
                g.beam(at(i,outer,a),at(i+3*sign,outer,b),.154,WHITE,"painted")
            g.beam(at(i,outer,a),at(i+3,outer,a),.133,WHITE,"painted")


def veil(g,deck):
    # The long lower trumpet flares out ±17 m over the stage. Each pipe
    # has its own offset, preserving the gaps and silhouette of the veil.
    count = g.record["tubeCount"]
    diameter = g.record["tubeDiameterM"]
    red = "#db2a24"
    crown = g.h-diameter*.5
    def pipe(i):
        t = 2*i/(count-1)-1
        line = []
        for j in range(10):
            s = (9-j)/9
            # Reach the roof line before crossing the back wall. The apron
            # opens towards the audience to the northwest of the tower.
            rise=12.76*(1-math.exp(-2.78*s))
            line.append((t*(3.46+14.02*s),-7.5-s*61.5,11.8+rise-.94*t*t*s))
        for j in range(1,9):
            a = math.pi*.5*j/8
            line.append((t*3.46,-7.5+2.65*math.sin(a),11.8+2.65*(1-math.cos(a))))
        line.extend([(t*3.46,-4.85,24),(t*3.46,-4.85,42),
                     (t*3.46,-4.85,55),(t*3.46,-4.85,crown-4.25)])
        for j in range(1,11):
            a = math.pi*.5*j/10
            line.append((t*(3.46+1.82*(1-math.cos(a))),-.6-4.25*math.cos(a),crown-4.25+4.25*math.sin(a)))
        for j in range(1,7):
            s = j/6
            line.append((t*(5.28+.86*s),-.6+6.05*s-.9*t*t*s,crown-.64*s-.35*t*t*s))
        return line
    lines=[pipe(i) for i in range(count)]
    for line in lines:
        for i in range(1,len(line)):
            g.beam(line[i-1],line[i],diameter,red,"painted",caps=i in (1,len(line)-1))
    for k in (0,2,4,6,8,11,16,19,23,26,30,34):
        a,b = lines[0][k],lines[-1][k]
        g.beam((a[0],a[1],a[2]-.16),(b[0],b[1],b[2]-.16),.14,"#76272b")
    for s in (-1,1):
        for j in range(1,11):
            h = j*deck/11
            g.beam((s*2.35,-3,h-2.7),(s*3.33,-4.77,h),.147,WHITE)
            g.beam((s*2.35,-3,h+2.7),(s*3.33,-4.77,h),.147,WHITE)
        # Diagonal hangers from the stage back to the tower structure.
        for k,h in ((0,49),(4,36),(7,28)):
            g.beam((s*3,-4.75,h),lines[-1 if s==1 else 0][k],.116,IRON)
        g.beam((s*4.75,3.8,deck),(s*4.75,3.8,crown-.48),.17,WHITE)


def amphitheatre(g):
    # The front of the stage opens to the seats at negative local depth.
    # This six-sided apron follows the OSM stage rather than the tower axis.
    points = [(253.9,-203.2),(259.1,-209.5),(264.1,-214.2),(270.2,-218.7),
              (276.4,-222.3),(281.7,-224.4),(287.5,-225.9),(290.7,-210.7),
              (287.5,-207),(283.4,-203.6),(279.1,-200.4),(273.4,-197.4),
              (270.3,-195.6),(267.5,-194.5)]
    # The corners of the apron are convex except for sub-metre survey
    # deviations. The centroid fan keeps the original arc and all edges.
    vertices=[g.offset(g.site.geographic(p)) for p in points]
    cx,cz = g.record["stageCenter"]
    x,z = g.offset(g.site.geographic((cx,cz)))
    height=max(g.grade(*p) for p in vertices)+1.08
    for i,(a,b) in enumerate(edges(vertices)):
        low=min(g.grade(*a),g.grade(*b))-.46
        g.face(a,b,low,height,INK,"mineral")
        g.m["mineral"].add([g.point(x,z,height),g.point(*a,height),g.point(*b,height)],(0,2,1),IRON)
        roof=19.32
        g.m["metal"].add([g.point(x,z,roof),g.point(*a,roof),g.point(*b,roof)],(0,2,1),PEARL)
        g.m["metal"].add([g.point(x,z,roof-.55),g.point(*a,roof-.55),g.point(*b,roof-.55)],(0,1,2),INK)
        g.face(a,b,roof-.55,roof,WHITE)
        if i in (0,6,7,13):
            g.beam((*b,height),(*b,roof),.47,IRON)
        if i>=8:
            g.face(a,b,height,roof-.55,INK,"metal")
            g.face(b,a,height,roof-.55,INK,"metal")
            g.beam((*a,height),(*a,roof-.55),.19,SHADOW)
        else:
            g.beam((*a,roof-2.37),(*b,roof-2.37),.24,PEARL)
            g.beam((*a,roof-.59),(*b,roof-2.37),.143,SHADOW)
            g.beam((*a,roof-2.37),(*b,roof-.59),.143,SHADOW)
        if i in (0,6):
            # Two flown speaker arrays hang behind the proscenium.
            for j in range(7):
                g.box(b[0],b[1]+.64*j/7,1.58,1.24,roof-3.1-.65*j,
                      roof-2.51-.65*j,INK,"metal")


def tower(g):
    deck=g.record["deckM"]
    g.post(0,0,9.78,g.floor(0,0,10,10),.28,"#b7b7b0","mineral",24)
    g.box(0,0,2.52,2.51,.22,deck+3.44,"#53656a","glass")
    for s in (-1,1):
        for t in (-1,1):
            g.beam((s*1.25,t*1.25,0),(s*1.25,t*1.25,deck+3.49),.176,WHITE)
    helix(g,deck,g.record["stairRadiusM"])
    platform = ellipse(g.w,g.d,32,0,.68)
    g.taper(ellipse(8.35,8.35,32),platform,deck-1.41,deck-.46,WHITE)
    g.block(platform,deck-.46,deck,WHITE)
    g.block(ellipse(10.85,8.41,32,0,.68),deck+.014,deck+.082,"#8cb8c0","glass")
    for i,(a,b) in enumerate(edges(platform)):
        g.face(a,b,deck,deck+1.22,"#7598a5","glass")
        g.beam((*a,deck),(*a,deck+1.26),.086,WHITE)
        g.beam((*a,deck+1.26),(*b,deck+1.26),.068,PEARL)
        if i%2==0:
            s=i*TAU/32
            g.beam((3.75*math.cos(s),3.75*math.sin(s),deck-5),(*b,deck-.37),.19,WHITE)
    amphitheatre(g)
    veil(g,deck)
    g.lamp(0,0,g.h-.17)
