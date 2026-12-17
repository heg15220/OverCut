"""Configuration details for Hamilton's MP4-22 and W12.
RF-3D-01/02/04/05/06, RNF-02/03/04, SRS 7.2–7.3, ADR-001.
All geometry is attached to existing parts in the car coordinate system.
See research/pair/README.md for the two reference configurations.
"""
from math import cos, pi, sin

MP4 = '2007-mclaren-mp4-22'
W12 = '2021-mercedes-f1-w12'


def _mclaren(b, panel, d, c):
    from livery import pin
    from paint.v10.marks import BLACK, WHITE, container, letter, path, side, star, vodafone
    from paint.v10.woking import bank, pod
    from paint.v10.projection import Sail
    silver, red, ink = c['base'], c['second'], c['dark']
    if panel == 'pod':
        # The dark sweep and the Vodafone disk share a single vertical
        # chart. Keep the disk circular on the measured flank (1571 × 405).
        b.clear(silver)
        edge = [(.122,.535),(.392,.255),
                ((.701,.107),(.776,.019),(.873,.067)),
                ((.965,.083),(.993,.391),(.964,.647)),
                ((.934,.949),(.777,.964),(.474,.819)),(.265,.682)]
        field = [(.152,.533),(.385,.299),
                 ((.626,.195),(.771,.038),(.86,.098)),
                 ((.961,.133),(.983,.376),(.949,.637)),
                 ((.915,.907),(.772,.916),(.474,.781)),(.274,.631)]
        path(b, edge, ink)
        path(b, field, red)
        x,y = .752,.506
        b.oval(x,y,.108,.41,ink)
        b.oval(x,y,.103,.394,red)
        vodafone(b,x,y,.191,.746,WHITE,False,red)
        letter(b,'vodafone',.476,.589,.314,.208,'bold',WHITE,ink,outline=1)
        pin(b,[(.4,.781),(.594,.876),(.762,.903)],'#8E272B',.011)
    elif panel == 'coverTop':
        # UV runs around the rail section, then from the cooling stack
        # towards the intake. Keep the pointed slash on the outer face.
        b.clear(silver)
        path(b,[(.006,.995),(.14,.751),(.298,.558),
                ((.312,.708),(.356,.814),(.491,.859)),(.391,.995)],ink)
        path(b,[(.049,.996),(.124,.836),(.281,.607),
                ((.269,.696),(.319,.849),(.445,.873)),(.369,.996)],red)
        b.rect(.476,0,.512,1,'#51535B')
    elif panel in ('cover','fin'):
        # Keep the emergency symbol behind the seam, clear of the last
        # letter on both the near and far sides of the raised engine cover.
        b.clear(silver)
        if panel == 'fin':
            b = Sail(b,d)
        path(b,[(-.07,-.19),(1.2,-.12),(1.13,.089),(.655,.096),
                ((.378,.141),(.224,.509),(-.074,.607))],ink)
        path(b,[(-.044,-.29),(1.05,-.36),(1.141,.053),(.641,.064),
                ((.366,.102),(.221,.449),(-.065,.572))],red)
        letter(b,'Mobil',side(b,.56,-.052),.439,.286,.16,'bold',ink)
        container(b,side(b,.56,.15),.439,.091,.162,ink)
        letter(b,'1',side(b,.56,.15),.439,.048,.128,'black',WHITE)
        star(b,side(b,.539,-.211),.622,.075,.144,ink)
        letter(b,'Mercedes-Benz',side(b,.539,.052),.622,.397,.108,'serif',ink)
        bank(b,.815,.214,.255,.091,ink)
        b.oval(.857,.618,.035,.092,red)
        b.oval(.857,.618,.032,.084,silver)
        letter(b,'E',.857,.618,.026,.097,'regular',red)
        pin(b,[(.802,.126),(.795,.304),(.804,.789)],'#8A9098',.0035)
    elif panel == 'cockpit':
        pod(b,panel,d,c)
        letter(b,'HUGO BOSS',.166,.513,.145,.036,'bold',BLACK)
        letter(b,'L. HAMILTON',.166,.362,.151,.034,'bold',BLACK)
    elif panel == 'nose':
        from paint.v10.marks import bib
        b.clear(silver)
        # Riede 058. The silver field follows the actual shoulder instead
        # of narrowing to a point at the badge. The dark mask rolls around
        # the badge and the last part of the tip is a separate red material.
        for s in (-1,1):
            def at(x,y):
                return .5+s*x,y
            path(b,[at(.492,0),at(.474,.39),at(.481,.662),at(.479,.859),
                    at(.428,.948),at(.41,.977),at(.501,.999),at(.501,0)],ink)
        letter(b,'vodafone',.5,.191,1.451,.074,'bold',red,angle=-90)
        vodafone(b,.5,.376,.442,.073,WHITE,False,red)
        bib(b,d,.507,.488,.517,.077,'bold',red,WHITE)
        letter(b,'B',.502,.58,.321,.046,'fast',ink)
        path(b,[(.354,.557),(.485,.557),(.342,.591)],red)
        path(b,[(.18,.672),(.852,.672),(.581,.719),(.18,.719)],ink)
        letter(b,'SAP',.407,.695,.383,.03,'bold',WHITE)
        letter(b,'Mobil',.5,.833,.604,.021,'black',ink)
        container(b,.5,.854,.196,.021,ink)
        letter(b,'1',.5,.854,.072,.017,'black',WHITE)
        path(b,[(0,.849),((.127,.862),(.163,.87),(.5,.87)),
                ((.837,.87),(.873,.862),(1,.849)),(1,1),(0,1)],ink)
        b.oval(.5,.906,.337,.026,'#E7EAED')
        b.oval(.5,.906,.317,.024,ink)
        path(b,[(.5,.882),(.532,.903),(.782,.918),(.5,.909),
                (.218,.918),(.468,.903)],'#ECEFF1')
        letter(b,'McLaren',.5,.943,.333,.009,'fast',WHITE)
        path(b,[(0,.921),((.124,.965),(.876,.965),(1,.921)),(1,1),(0,1)],red)
    elif panel == 'tub':
        from paint.v10.woking import aigo
        b.clear(silver)
        path(b,[(0,0),(1,0),(1,.865),(.968,.705),(.894,.388),
                (.689,.176),(.471,.101),(.234,.063)],ink)
        path(b,[(0,.018),(.37,.017),(.696,.041),(.901,.071),(1,.081),
                (1,.462),(.956,.36),(.865,.229),(.663,.124),(.311,.07)],red)
        path(b,[(.914,0),((.953,.282),(.954,.671),(.979,1)),(1,1),(1,0)],red)
        aigo(b,.134,.348,.238,.243,ink)
        pin(b,[(.013,.766),(.39,.591),(.642,.683)],'#777C85',.017)
    elif panel == 'frontEnd':
        # Spa 043. Mutua Madrileña on the front plates, Henkel aft.
        b.clear(silver)
        navy='#142446'
        letter(b,'MM',.401,.41,.224,.299,'serif',navy)
        letter(b,'MUTUA MADRILEÑA',.401,.599,.238,.04,'bold',navy)
        for s in (-1,1):
            for dx in (.15,.179):
                x=.401+s*dx
                b.oval(x,.386,.011,.029,navy)
                path(b,[(x-.011,.386),(x+.008,.401),(x+s*.011,.449)],navy)
    elif panel == 'frontFlap':
        b.clear(red)
        vodafone(b,.353,.252,.189,.403,WHITE,False,red)
        letter(b,'vodafone',.552,.746,.742,.324,'bold',WHITE)
    elif panel == 'frontWing':
        from paint.v10.marks import bridgestone
        # The polished leading radius catches the light below a much
        # darker, recessed main plane on the open-wing specification.
        b.clear('#55565D')
        b.rect(0,0,1,.163,red)
        bridgestone(b,.484,.643,.691,.216,ink)
        b.rect(0,.881,1,.962,'#98979D')
        b.rect(0,.962,1,1,ink)
    else:
        return False
    return True


def _w12_flank(b,d):
    from livery import pin
    from paint.modern.marks import PAPER, Spray, arc
    from paint.modern.arrow_19 import main_body
    if b.layer != 'pod':
        main_body(b,d)
        return
    # Carry the silver fillet through the long tapered end of the stripe.
    # A shorter mark stays behind the separate forward vertical fence.
    spray = Spray(b,d.art['colors'][0])
    x,y,t = spray.x,spray.y,spray.transition
    spray.airbrush('#41464D',t(.66,.38,y)*t(.866,.564,x))
    spray.airbrush('#0A0C10',t(.508,.682,y))
    spray.airbrush('#040608',t(.418,.824,x)*t(.196,.52,y))
    spray.finish()
    upper = arc((.22,.846),(.515,.786),(.828,.825),(1.008,.702))
    lower = arc((1.008,.747),(.814,.874),(.529,.851),(.22,.848))
    b.path(upper+lower,'#00D8CE')
    pin(b,[(u,v-.019) for u,v in upper],'#ADB7B9',.011)
    b.word('PETRONAS',.723,.605,.316,.105,'bold',PAPER,angle=4.5,stretch=True)


def _mercedes(b,panel,d,c):
    from livery import pin
    from paint.modern.marks import PAPER, arc
    from paint.modern.projection import flank
    from paint.modern.brackley import amg
    if panel in ('pod','deck'):
        flank(b,panel,d,_w12_flank,split=True)
    elif panel == 'tub':
        b.clear(c['dark'])
        crest = arc((0,.544),(.123,.387),(.189,.366),(.39,.474))
        crest += arc((.39,.474),(.519,.537),(.721,.618),(.916,.661))
        under = arc((.916,.668),(.721,.674),(.524,.59),(.39,.53))
        under += arc((.39,.53),(.172,.439),(.132,.448),(0,.634))
        b.path(crest+under,c['accent'])
        pin(b,[(u,v-.043) for u,v in crest],'#B6BCBF',.028)
        amg(b,.16,.237,.221,.115,PAPER,False)
    elif panel == 'frontWing':
        # Separate chart for the neutral middle of the leading plane.
        b.clear(c['dark'])
        amg(b,.5,.807,.454,.19,PAPER,False)
    elif panel == 'frontEnd':
        b.clear('#101216')
        for i in range(-20,110):
            u = i/77
            pin(b,[(u,0),(u-.26,1)],'#1A1D22',.008)
        b.word('IWC',.478,.446,.483,.318,'serif',PAPER,stretch=True)
    elif panel == 'rearEnd':
        b.clear('#0B0D12')
        for i in range(-16,66):
            u = i/48
            pin(b,[(u,0),(u-.56,.325)],'#151820',.006)
        b.word('EPSON',.503,.201,.531,.114,'bold',PAPER,stretch=True)
    else:
        return False
    return True


def paint(b,part,d,c,labels,alternate):
    if d.id == MP4:
        return _mclaren(b,part,d,c)
    if d.id == W12:
        return _mercedes(b,part,d,c)
    return False


def _mp4_shoulder(d,p,s):
    from side98 import _laminate, _roof
    from surface import arc, samples
    rings = d.guide['side98'][s]
    # The curled trailing lip at the front of the rear tyre runs up
    # independently of the shorter lateral blade on the extraction stack.
    lip = [(.419,.386),(.436,.423),(.486,.467),(.535,.471),(.578,.44),
           (.621,.404),(.709,.37),(.792,.344),(.677,.328),(.509,.335),(.418,.36)]
    p.slab('base',[(s*.667,y,z) for y,z in lip],(s*.006,0,0),'raw',flip=s<0)
    # The outboard foot flares into the floor ledge and bends back under
    # the lip. The lower surface is bare carbon on both sides.
    stay = [(.654,.439,.363),(.652,.48,.187),(.628,.59,.117),(.619,.677,.082)]
    web = []
    for i,(x,y,z) in enumerate(stay):
        if i==3:
            z = d.floorZ+.043+max(0.,d.wb*.74-y)*d.rake
        web.append([(s*x,y,z),(s*(x-.006),y+.081,z-.005)])
    _laminate(p,s,web,'weave',gauge=.003)
    p.hose('carbon',[r[0] for r in web],.004,steps=d.level(8,5,4))
    if d.lod==2:
        return
    # Circular service recess visible in the chrome deck just behind the
    # driver's shoulders. Each ring follows the local sloping deck surface.
    cx,cy = .337,1.496
    def rim(radius,h):
        row=[]
        for t in arc(d.level(32,16,8)):
            x,y = cx+radius*.825*cos(t),cy+radius*sin(t)
            row.append((s*x,y,_roof(rings,x,y)+h))
        return row
    lips=[rim(r,h) for r,h in ((.086,-.005),(.078,.008),(.071,.011),(.067,.009),
                              (.062,.004),(.048,.004),(.046,.008),(.041,.009),(.036,.008))]
    for a,b,coat in ((0,2,'base'),(2,3,'alloy'),(3,5,'shadow'),(5,7,'steel'),(7,8,'alloy')):
        p.grid(coat,lips[a:b+1],wrap=True,flip=s<0)
    p.poly('graphite',lips[-1][:-1],flip=s<0)
    if d.lod==0:
        for i in range(0,32,8):
            x,y,z = lips[2][i]
            p.rod('graphite',(x,y,z-.002),(x,y,z+.001),.003,steps=6)
        # Fine panel joint follows the direction of the outlet louvres.
        seam=[]
        for u in samples(16):
            x,y=.241+u*.247,1.396-.077*u
            seam.append((s*x,y,_roof(rings,x,y)+.001))
        p.hose('raw',seam,.0011,steps=5)


def _w12_plate(d,s):
    from rearfoil import plate_window
    from surface import mix, samples
    wing=d.parts['Rear wing • mainplane']
    poly=d.aero_section['rear']['plate']
    # The pressure-side slats climb the transition from the narrow lower
    # skirt to the shoulder. Use the actual rear-plate polygon for their run.
    def width(z):
        return mix(.416,.5*d.wingR-.002,(z-d.floorZ-.505)/.13)
    for i in range(3):
        z=d.floorZ+.524+i*.032
        tail,front=plate_window(poly,z)
        rows=[]
        for t in samples(d.level(13,7,4)):
            y=mix(tail+.008+i*.011,front-.061-i*.009,t)
            h=z+.009*sin(t*pi)
            tip=.006+(.019-i*.003)*sin(pi*t)**.54
            rows.append([(s*(width(h)-.006),y,h),
                        (s*(width(h)+tip*.57),y,h+.002),
                        (s*(width(h)+tip),y,h+.009-.008*t)])
        wing.grid('weave',rows,flip=s<0,tile=(1,5))
        wing.hose('raw',[r[-1] for r in rows],.002,steps=d.level(6,5,4))
    if d.lod==0:
        # Distinct cells sit in the existing red lens on each endplate.
        top=max(z for _,z in poly)-.023
        for j in range(14):
            z=top-.0115*j
            x=.5*d.wingR-.002
            y=plate_window(poly,z)[0]
            wing.rod('red',(s*x,y-.004,z),(s*x,y-.007,z),.0042,steps=8)


def _w12_details(d):
    from paint.modern.bodywork import project_trim
    p=d.parts['Mirrors']
    x=d.form['mirrorX']
    y=d.headY+d.form['mirrorY']
    z=d.coaming+d.form['mirrorZ']
    # Top blade in Petronas turquoise with a downturned outer cheek.
    project_trim(p,'raw','accent',lambda x,y,z:(.5,.5))
    for s in (-1,1):
        if d.lod<2:
            plate=[(s*(x+.088),y+u,z+h) for u,h in
                   ((-.021,.042),(-.019,.025),(.013,-.009),(.041,-.015),(.054,.028),(.054,.042))]
            p.slab('accent',plate,(s*.005,0,0),'accent',flip=s<0)
        # Short flow-conditioning wing behind the intake. The inner end
        # seats into the red fairing. The tip is pinched on three axes.
        from wings import section
        cols=[(s*xx,d.backY+dy,d.backbone-dz,ch,rise)
              for xx,dy,dz,ch,rise in ((.107,-.048,.079,.153,.008),(.13,-.055,.078,.147,.009),
                     (.153,-.066,.077,.124,.011),(.172,-.083,.076,.085,.009),(.181,-.1,.079,.044,.005))]
        section(d.parts['Aero • flow conditioners'],cols,'weave','carbon',
                t=.168,camber=.024,fwd=s<0,detail=True)
        _w12_plate(d,s)


def detail(d):
    if d.id == MP4:
        for s in (-1,1):
            _mp4_shoulder(d,d.parts['Flanks • radiators'],s)
    elif d.id == W12:
        _w12_details(d)
