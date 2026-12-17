"""Additional hard surfaces for the wing-car era, in metres about the rear axle."""
from math import pi, sin, cos


def tunnel(d,p,s):
    x=d.podHalf
    # Inlet lip, throat, upswept exit and outboard rubbing strip.
    stations=[(.31,.158),(.45,.124),(.77,.066),(1.04,.046),(1.29,.046),
              (d.podY-.28,.064),(d.podY-.105,.113),(d.podY-.029,.135)]
    for i in range(2):
        rows=[]
        for y,z in stations:
            z+=i*.01
            rows.append([(s*.298,y,z+.03),(s*.356,y,z),(s*(x-.059),y,z),(s*(x-.032),y,z+.034)])
        p.grid('graphite' if i else 'matte',rows,flip=(s<0)!=bool(i))
    h=.093
    for j in range(2):
        a,b=((.406,1.187),(1.190,d.podY-.058))[j]
        p.box('rubber',(s*(x-.006),(a+b)/2,.047+h/2),(.017,b-a,h),.004)
        p.box('brushed',(s*(x+.004),(a+b)/2,.107),(.007,b-a,.013),.002)
        p.box('raw',(s*x,(a+b)/2,.048),(.018,b-a,.012),.002)
        if not d.lod:
            for n in range(6):
                y=a+.046+(b-a-.092)*n/5
                p.rod('steel',(s*x,y,.104),(s*(x+.008),y,.104),.004,steps=6)


def fan(d,p):
    # BT46B: shrouded axial fan with pitched blades and radial stays.
    def ring(r,y,z=.391):
        return [(r*cos(2*pi*i/48),y,z+r*sin(2*pi*i/48)) for i in range(49)]
    p.grid('brushed',[ring(.204,-.196),ring(.226,-.393),ring(.224,-.425),ring(.207,-.426)])
    p.grid('graphite',[ring(.207,-.426),ring(.194,-.216)])
    p.rod('matte',(0,-.315,.391),(0,-.331,.391),.203,steps=48)
    p.rod('brushed',(0,-.349,.391),(0,-.431,.391),.069,.043,steps=24)
    for i in range(8):
        a=i*pi/4
        def blade(r,phi,y):
            return (r*cos(a+phi),y,.391+r*sin(a+phi))
        p.grid('steel',[[blade(r,.12*r,-.397),blade(r,.33+.63*r,-.356)] for r in (.05,.12,.199)])
        if not i%2:
            p.rod('raw',blade(.044,0,-.431),blade(.216,0,-.43),.006,steps=6)


def build(d):
    if not 1977<=d.year<=1985:
        return
    k=d.row['chassisId']
    p=d.part('Monocoque fittings')
    for s in (-1,1):
        if d.feature('skirt-tunnels'):
            tunnel(d,p,s)
        # Recessed transverse radiator stack ahead of the cockpit on N179.
        if k=='ensign-n179':
            for j in range(3):
                y=d.wb+.27-j*.244
                z=.351+j*.067
                p.box('mesh',(s*.11,y,z),(.218,.217,.092),.008)
                for n in range(7):
                    p.box('steel',(s*.11,y-.09+n*.03,z+.047),(.211,.006,.003))
                p.box('base',(s*.226,y,z),(.018,.229,.109),.005)
        if k.startswith(('brabham-bt52','brabham-bt53')):
            a=s*(d.podHalf+.005)
            p.grid('second',[[(a,.436,.148),(a,.443,d.podTop-.018)],
                             [(a,1.01,.103),(a,1.02,d.podTop-.024)],
                             [(s*.337,1.87,.092),(s*.337,1.872,.163)]],flip=s>0)
        if k.startswith(('lotus-88','lotus-91')):
            for j in range(3):
                p.box('gold',(s*d.podHalf,.572+.45*j,.173),(.012,.026,.097),.002)
        if k.startswith(('toleman-tg183','toleman-tg184')):
            p.box('rearEnd',(s*.474,-.083,.822),(.012,.207,.185),.005)
            p.rod('raw',(s*.47,-.108,.815),(s*.482,-.36,.855),.012,steps=10)
        # Cockpit sill screws, separate fuel filler and retaining bolts.
        h=d.rimZ
        if d.lod<2:
            for n in range(5):
                p.rod('brushed',(s*.235,d.headY+.056*n,h-.047),(s*.246,d.headY+.056*n,h-.047),.004,steps=6)
    if k=='brabham-bt46b':
        fan(d,p)
    if k.startswith(('toleman-tg183','toleman-tg184')):
        from wings import section
        section(p,[(x,.031,.825,.19,.075) for x in (-.469,0,.469)],'@rearWing','@rearLogo',t=.1,camber=.032)
    if k.startswith(('ferrari-126','renault-re','renault-rs','toleman-tg181')):
        for s in (-1,1):
            p.rod('burnt',(s*.213,.16,.297),(s*.218,-.138,.283),.044,.039,steps=d.level(24,12,6))
            p.rod('matte',(s*.218,-.138,.283),(s*.218,-.14,.283),.034,steps=14)
