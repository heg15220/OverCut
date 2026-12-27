"""2026: short narrow car, active wings, floor board, flat floor. Pods: a ramp, b shelf, c upright mouth with a belly.

Volumes of FIA 2026 section C, appendix C2, as read in docs/manager/own-car/e2015-e2026.md §5; the shapes are ours.
y=0 rear axle, y=3.37 front axle. z = Z of the rules + .045 (front) or + .055 (rear).
"""
from .kit import *          # noqa: F401,F403
from .chassis import *      # noqa: F401,F403
from .chassis import net, outline, stack
from ._e2026 import cols, front_hinge, heights, loft_plate, louvred_board

WB=3.37
SPEC=dict(year=2026,supplier='pirelli',wheelbase=WB,width=1.897,front=1.24,rear=.76,wingF=1.80,wingR=1.15,topR=.935,
          floorZ=.045,headAt=.533,rimZ=.775,coaming=.688,hoop=1.005,form={'haloHeight':.104,'rearPickUp':.43},special=['high-cameras','pushrod-rear'],
          halo={'plan':[274,170,472,2.14,226],'section':[52,49,66,54,938,2],'post':[640,18,84,31],
                'trim':['lip',226,15,8,'carbon'],'finish':{},'seat':[22,16]})

# --- shared junctions ----------------------------------------------------------------------------------------------
CELL=[(y,[(0,zt),(.55*wt,zt),(wt*1.03,zt-.004,3.2),(wm*1.02,zt-.13,1.),(mix(wm,wl,.5)*1.02,mix(zt,zl,.55),1),(wl*1.03,zl+.06,1.),(wl*.80,zl-.004,1.8),(0,zl)])
      for y,zt,wt,wm,wl,zl in ((1.14,.56,.19,.215,.19,.115),(1.39,.708,.240,.262,.22,.115),(1.61,.788,.295,.312,.24,.115),(1.84,.786,.302,.32,.24,.115),
          (2.14,.752,.292,.312,.23,.120),(2.44,.694,.270,.286,.205,.140),(2.76,.660,.238,.250,.172,.186),(3.08,.636,.206,.212,.144,.232),
          (3.34,.606,.182,.184,.128,.250),(3.54,.572,.163,.164,.116,.252))]
OPENING=[(y-.111,w) for y,w in ((1.735,0),(1.75,.115),(1.79,.178),(1.88,.198),(2.1,.203),(2.28,.196),(2.39,.168),(2.46,.122),(2.5,.068),(2.52,0))]
YF,YT,BULK=1.59,-.16,3.54
YK=.40                      # where the floor hands over to the diffuser
SEAM=Seam([(-.16,.092,.385,-58),(.12,.122,.428,-52),(.45,.180,.490,-42),(.82,.240,.565,-34),(1.2,.284,.632,-32),(1.59,.311,.688,-46),
           (1.84,.318,.692,-38),(2.38,.298,.652,-26)])
BASE=Rule([(-.5,.300),(-.32,.244),(-.16,.208),(0,.176),(.2,.142),(.40,.116),(.6,.109),(1.6,.107),(2.2,.107),(2.40,.110),(2.6,.13)])


def deck(x,y):
    """Top of the floor: a flat tray, the same under every variant."""
    x=np.abs(A(x)); y=A(y)
    return BASE(y)+.018*(1-ease(x,.26,.46))*ease(y,.3,.8)*(1-ease(y,2.0,2.3))


VIEWS={'bargeboards':((.95,.62,.30),(.62,2.40,.27),1.35,0),'floor':((.75,-.55,.62),(.38,1.05,.12),2.3,0),'diffuser':((.22,-1,.02),(0,-.25,.20),1.1,0),'wing':((.95,-.75,.05),(.35,-.42,.62),1.1,0),'wall':((1,-.32,.0),(.3,-.0,.2),1.1,0),'inwing':((-.5,1,.6),(.35,4.25,.22),1.0,0),
       'corner':((.9,.55,.55),(.55,.55,.15),1.0,0),'foot':((.55,1,.35),(.72,4.1,.2),.9,0)}


def tray(d,x,y):
    if y<YK: return float(deck(x,y))+.01 if x<.40 else 0.
    return float(deck(x,y)) if x<.70 and y<2.25 else 0.


# --- build ---------------------------------------------------------------------------------------------------------

def build(d):
    p=d.part('p_tub')
    d.cell=Tub(CELL,OPENING)
    d.cell.build(d,p)
    d.guide['nose']=d.cell.guide()
    d.joints['bulkhead']=[(s*q[0],q[1],q[2]) for s in SIDES for q in d.cell.S.at(np.linspace(.02,.98,14),[1.])[0].tolist()]
    d.joints['seam']=[(s*q[0],q[1],q[2]) for s in SIDES for q in (SEAM.point(y).tolist() for y in np.linspace(-.05,1.5,14))]
    SEAM.hug(d.cell,YF-.04,sink=.010)
    SEAM.tape(d,p,YT+.02,YF-.03)
    details(d,p)
    tail(d)
    mirrors(d)
    fw=wings_front(d)
    rw=wings_rear(d)
    for v in 'abc':
        nose(d,v); sidepod(d,v); cover(d,v); boards(d,v); floor(d,v); diffuser(d,v)
        fw(v); rw(v)


def details(d,p):
    S=d.cell.S; o=S.outward()
    v=float(d.cell.v(BULK-.004))
    shut(p,S,[(.02,v),(.98,v)],o,n=lod(p,50,24,2))
    a,b=float(d.cell.v(2.70)),float(d.cell.v(3.02))
    shut(p,S,[(0.0001,a),(.16,a),(.20,a+(b-a)*.2),(.20,a+(b-a)*.8),(.16,b),(.0001,b)],o)
    studs(p,S,[(.12,a+.004),(.185,(a+b)/2),(.12,b-.004)],o)
    studs(p,S,[(q,v-.012) for q in (.08,.18,.30,.42)],o,r=.004)
    if d.lod<2:
        z=float(d.cell.deck(0,2.86)); z1=float(d.cell.deck(0,3.09))
        p.rod('steel',(0,3.09,z1-.006),(0,3.075,z1+.062),.0042,.0028,steps=7)
        p.rod('steel',(0,3.052,z1+.062),(0,3.15,z1+.062),.0026,.0014,steps=7)
        for x in (-.05,.05): p.rod('black',(x,2.76,z-.002),(x*1.05,2.745,z+.090),.0032,.0012,steps=6)
    q=d.part('Tub • cameras')
    if d.lod<2:
        for s in SIDES:
            q.box('black',(s*.238,3.42,.49),(.058,.105,.036),.012)
            q.rod('glass',(s*.238,3.472,.49),(s*.238,3.476,.49),.011,steps=12)
            q.rod('carbon',(s*.155,3.40,.495),(s*.225,3.405,.491),.030,.024,hint=(0,0,1),oval=.28,steps=lod(q,12,8,5))


def tail(d):
    p=d.part('Gearbox • crash structure')
    S=Surf(net([(y,[(0,z+h),(w*.8,z+h),(w*1.05,z+h*.9,1.6),(w*1.05,z-h*.9,1.6),(w*.8,z-h),(0,z-h)]) for y,w,z,h in
        ((.90,.13,.35,.12),(.5,.12,.34,.11),(.12,.105,.332,.092),(-.15,.080,.334,.064),(-.42,.064,.326,.048),(-.70,.052,.318,.041),(-.74,.048,.317,.038))]))
    skin(p,'carbon',S,lod(p,16,10,6),lod(p,26,14,7))
    e=S.at(np.linspace(0,1,9),[1.])[0]
    face(p,'carbon',np.concatenate((e,(e*A((-1,1,1)))[::-1][1:-1])),(0,-1,0))
    lamp(p,(0,-.752,.317),.060,.068)
    tailpipe(p,'burnt',None,None,A((.058,.058,.057,.056)),bend_=[(0,.10,.445),(0,-.12,.456),(0,-.27,.466),(0,-.395,.474)],wall=.004)
    if d.lod<2:
        for s in SIDES: tailpipe(p,'blueSteel',None,None,.012,bend_=[(s*.066,.02,.420),(s*.068,-.18,.426),(s*.060,-.34,.434)],wall=.002,steps=lod(p,12,8,5))
        p.torus('steel',(0,-.20,.4615),.0585,.0035,lod(p,28,16,8),6,'y')
        strut(p,'carbon',(0,-.34,.424),(0,-.38,.362),.05,.10)


def mirrors(d):
    p=d.part('p_mirrors'); q=d.part('Mirrors • glass')
    y,z=d.headY+.42,.815
    for s in SIDES:
        housing(p,q,(s*.530,y,z),.200,.060,.085,skew=-s*.03)
        strut(p,'carbon',(s*.235,y+.03,.725),(s*.448,y+.045,z-.012),.050,.12,taper=.7)
        strut(p,'carbon',(s*.545,y+.030,z-.018),(s*.560,y-.05,.575),.05,.12,taper=.9)
        if d.lod<2: p.box('amber',(s*.633,y+.035,z),(.004,.038,.011),.002)


# --- nose ----------------------------------------------------------------------------------------------------------
# y, top, half width of the deck, belly, half width of the belly, weight of the chine
NOSES={
 # Low fine blade over the leading edge of the wing.
 'a':dict(rows=[(3.80,.538,.140,.236,.098,2.2),(4.02,.470,.124,.208,.088,1.8),(4.24,.392,.106,.188,.076,1.4),(4.42,.324,.094,.187,.068,1.2)],
          tip=(4.588,.262,.078,.196,.058),round=.036),
 # High and short: hangs from the second element, the mainplane runs clear ahead of it.
 'b':dict(rows=[(3.80,.552,.142,.244,.102,2.6),(4.00,.500,.128,.226,.094,2.4),(4.18,.440,.116,.212,.090,2.2),(4.36,.372,.110,.208,.086,2.0)],
          tip=(4.505,.302,.100,.214,.080),round=.044),
 # Broad spade with a flat back and tight edges.
 'c':dict(rows=[(3.80,.528,.158,.236,.112,3.6),(4.02,.456,.148,.206,.110,4.),(4.24,.378,.142,.186,.112,4.4),(4.42,.312,.142,.184,.118,4.4)],
          tip=(4.572,.254,.142,.196,.118),round=.020)}


def nose(d,v):
    p=d.part('p_nose_'+v); q=NOSES[v]
    sec=lambda y,zt,wt,zl,wl,k:(y,[(0,zt+.004),(.55*wt,zt+.003),(wt*1.03,zt-.006,k),(mix(wt,wl,.25)*1.03,mix(zt,zl,.32),1),(mix(wt,wl,.6)*1.02,mix(zt,zl,.62),1),(wl*1.03,zl+.024,1.2),(wl*.8,zl-.004,1.5),(0,zl)])
    N=d.cell.N
    y,zt,wt,zl,wl=q['tip']; r=q['round']
    zc=mix(zl,zt,.44)
    body=net([sec(*row) for row in q['rows']])
    def shrink(y,f):
        t=net([sec(y,zt,wt,zl,wl,1.6)]); t[...,0]*=f; t[...,2]=zc+(t[...,2]-zc)*f
        return t
    S=Surf(np.concatenate((N[-1:],onward(N,.10)[None],body,shrink(y-r*2.2,1.02),shrink(y-r*.4,.93),shrink(y,.62),shrink(y,.0))))
    skin(p,'nose',S,lod(p,28,18,10),lod(p,40,24,12))
    o=S.outward()
    if d.lod<2:
        t=float(S.v_of(q['rows'][2][0],u=.1))
        shut(p,S,[(.0001,t),(.98,t)],o)
        studs(p,S,[(.1,t-.012),(.28,t-.012),(.42,t-.012)],o,r=.0035)
        t=float(S.v_of(y-.095,u=.05))
        c=S.point(.0001,t); n=S.normals([.0001],[t],o)[0,0]
        ring=A([(.026*signed(cos(a),.6),0,.0075*signed(sin(a),.6)) for a in arc(lod(p,18,10,4))[:-1]])
        up=unit(np.cross((1,0,0),n))*-1
        face(p,'shadow',c+n*.0009+ring[:,:1]*A((1,0,0))+ring[:,2:]*up,n)
    # The two pylons land on the centre section of the mainplane, common to every wing.
    P=[(4.475,.122),(4.385,.122),(4.355,.225),(4.445,.240)]
    f,g=sheet(upright(lambda yy,z:.058+.10*(z-.122)),.012)
    panel(p,'carbon',rounded([(a,b,.004) for a,b in P],p),f,g,step=.05)


# --- sidepods ------------------------------------------------------------------------------------------------------
TAIL=[(.128,.362),(.138,.336),(.143,.308),(.143,.280),(.139,.250),(.129,.226),(.118,.208)]
TAIL8=[(.128,.362),(.136,.342),(.142,.320),(.144,.298),(.143,.272),(.138,.248),(.129,.226),(.118,.208)]

PODS={
 # Ramp: flat wide mouth looking up, undercut below it, roof falling without a break to the floor.
 'a':[(2.345,.045,[(.385,.614),(.520,.612,1,-.05),(.655,.603,2.4,-.14),(.668,.545,1,-.15),(.648,.478,2.2,-.11),(.50,.466,1,-.01),(.285,.462,1,.04)]),
      (2.215,.05,[(.39,.628),(.550,.626,1,-.03),(.700,.613,2.,-.09),(.716,.535,1,-.10),(.672,.420,1.5,-.07),(.49,.385,1,-.01),(.295,.378,1,.02)]),
      (1.95,.05,[(.39,.638),(.560,.630),(.722,.597,1.6,-.02),(.745,.500,1,-.02),(.675,.345),(.490,.245),(.350,.215)]),
      (1.60,.05,[(.38,.620),(.560,.594),(.716,.536,1.4),(.746,.425),(.680,.275),(.530,.172),(.470,.107)]),
      (1.22,.05,[(.355,.566),(.505,.512),(.650,.430,1.2),(.690,.325),(.645,.215),(.545,.140),(.505,.107)]),
      (.86,.045,[(.295,.485),(.410,.410),(.522,.322),(.565,.240),(.545,.170),(.488,.125),(.465,.107)]),
      (.52,.04,[(.222,.420),(.280,.352),(.340,.278),(.368,.222),(.362,.172),(.336,.135),(.322,.110)]),
      (.20,.035,[(.158,.380),(.184,.338),(.203,.290),(.212,.250),(.210,.210),(.204,.178),(.198,.145)]),
      (YT,.03,TAIL)],
 # Shelf: hard shoulder that stays wide and high to the exhaust, lower lip ahead of the upper one.
 'b':[(2.40,.045,[(.385,.592),(.50,.590,1,-.09),(.646,.584,3.2,-.17),(.660,.522,1,-.16),(.648,.448,3.,-.125),(.49,.434,1,-.02),(.285,.430,1,.05)]),
      (2.25,.045,[(.39,.622),(.53,.622,1,-.06),(.704,.616,3.,-.10),(.722,.530,1,-.10),(.692,.390,1.8,-.075),(.50,.335),(.295,.325,1,.02)]),
      (1.95,.045,[(.39,.642),(.560,.640),(.730,.630,3.2,-.02),(.750,.510,1,-.02),(.705,.310,1.5),(.570,.205),(.430,.185)]),
      (1.58,.045,[(.385,.634),(.560,.630),(.730,.616,3.2),(.752,.490),(.716,.255,1.4),(.615,.155),(.570,.107)]),
      (1.20,.045,[(.365,.580),(.520,.572),(.690,.556,3.),(.724,.430),(.694,.225),(.620,.142),(.585,.107)]),
      (.85,.04,[(.305,.500),(.440,.478),(.578,.448,2.6),(.618,.330),(.594,.198),(.535,.132),(.510,.107)]),
      (.50,.035,[(.226,.425),(.305,.388),(.385,.340,2.),(.415,.260),(.404,.180),(.368,.134),(.348,.112)]),
      (.19,.03,[(.160,.380),(.188,.344),(.215,.300),(.227,.255),(.225,.212),(.216,.178),(.208,.146)]),
      (YT,.03,TAIL)],
 # Upright mouth against the cell; the body swells behind it and hangs a belly over the floor.
 'c':[(2.30,.03,[(.348,.640),(.396,.638),(.438,.622,2.8),(.448,.490),(.436,.345,2.6),(.396,.316,1.8),(.335,.310),(.255,.310)]),
      (2.17,.03,[(.352,.652),(.414,.648),(.476,.624,2.2),(.494,.475),(.476,.310),(.432,.232,1.6),(.360,.215),(.275,.212)]),
      (1.92,.035,[(.362,.650),(.476,.634),(.590,.584,1.5),(.632,.440),(.612,.275),(.545,.180,1.4),(.455,.145),(.400,.120)]),
      (1.56,.035,[(.358,.612),(.500,.580),(.645,.512,1.3),(.712,.370),(.704,.225),(.640,.142,1.3),(.580,.118),(.550,.107)]),
      (1.10,.035,[(.315,.530),(.430,.474),(.545,.392,1.2),(.612,.290),(.612,.200),(.565,.138),(.525,.118),(.505,.107)]),
      (.72,.035,[(.245,.448),(.320,.390),(.392,.318),(.434,.250),(.436,.185),(.410,.140),(.388,.120),(.374,.107)]),
      (.42,.03,[(.190,.402),(.228,.352),(.266,.298),(.290,.248),(.292,.198),(.280,.158),(.270,.135),(.262,.114)]),
      (.17,.03,[(.152,.378),(.174,.342),(.194,.302),(.206,.264),(.208,.228),(.203,.195),(.196,.170),(.190,.148)]),
      (YT,.03,TAIL8)]}
FOOT={'a':1.88,'b':1.92,'c':1.95}


def sidepod(d,v):
    p=d.part('p_sidepods_'+v)
    S=Surf(net([(y,SEAM.pod(y,pts,reach)) for y,reach,pts in PODS[v]])); o=S.outward()
    def snap(G,us,vs):
        G=SEAM.snap(G,us,vs)
        return seat(G,us,lambda x,y:deck(x,y),y1=FOOT[v],band=.20,sink=.008,blend=.40)
    vy=lambda y,u=.3:float(S.v_of(y,u))
    if v=='a': panels=[dict(u=(.20,.36),v=(vy(1.50),vy(1.06)),n=8,slot=.5,rise=.006,taper1=.03)]
    elif v=='b': panels=[dict(u=(.10,.30),v=(vy(1.10),vy(.66)),n=6,slot=.46,rise=.009)]
    else: panels=[dict(u=(.40,.52),v=(vy(1.42,.45),vy(1.02,.45)),n=7,slot=.5,rise=.006)]
    us,vs,G=gills(p,'paint',S,lod(p,30,18,10),lod(p,33,25,10),panels,snap=snap)
    front=G[0]
    a,b=front[-1],front[0]
    m=lod(p,9,5,3)
    z=np.linspace(a[2],b[2],m+1)[1:-1]; y=np.linspace(a[1],b[1],m+1)[1:-1]
    inner=np.stack((d.cell.flank(2.32,z)-.004,y,z),-1)
    ring=np.concatenate((front,inner))
    lips=np.concatenate((np.full(len(front),.012 if v!='c' else .010),np.full(len(inner),.003)))
    lips[:2]=.004; lips[len(front)-2:len(front)]=.004
    mouth(p,'paint',ring,(0,1,0),lip=lips,depth=.28,shrink=.80,fins=0 if v=='c' else 9,drop=(-.02,0,-.03))
    hem(p,'raw',G[-1],(0,.03,0))
    if d.lod<2:
        shut(p,S,[(.02,vy(1.86)),(.60,vy(1.86))],o)
        shut(p,S,[(.02,vy(.56)),(.80,vy(.56))],o)
        studs(p,S,[(k,vy(1.86)+.008) for k in (.12,.26,.42,.56)]+[(k,vy(.56)-.008) for k in (.15,.32,.5)],o)
    if v=='c':
        # Impact spar in the open beside the upright mouth, faired as a small wing.
        w=Foil([(.27,2.245,.560,.20,3,.02,.15),(.44,2.235,.566,.185,2,.02,.15),(.575,2.205,.566,.150,1,.02,.15),(.640,2.175,.562,.110,0,.02,.14)],n=lod(p,16,9,5))
        w.emit(p,'paint',under='carbon',both=True)
        vane(p,'carbon',[(.640,2.175,.540),(.642,2.12,.538),(.640,2.06,.540)],[(.652,2.165,.600),(.655,2.11,.606),(.653,2.055,.602)],thick=.005)


# --- engine cover --------------------------------------------------------------------------------------------------
COVERS={
 # Knife spine: small mouth, crest that dives early, a tight wrap and the whole blade in view.
 'a':dict(rows=[(YF,[(.300,.774,1.8),(.200,.794,1.4),(.136,.806),(.116,.878),(.118,.940),(.098,.994,1.6),(.048,1.012),(0,1.012)]),
                (1.42,[(.258,.748),(.180,.796),(.126,.832),(.106,.884),(.106,.938),(.088,.984,1.4),(.044,.999),(0,.999)]),
                (1.12,[(.206,.664),(.142,.724),(.102,.778),(.086,.832),(.080,.880),(.064,.920),(.032,.935),(0,.935)]),
                (.78,[(.158,.572),(.108,.626),(.078,.676),(.064,.718),(.054,.754),(.040,.780),(.020,.789),(0,.789)]),
                (.42,[(.120,.496),(.092,.530),(.074,.560),(.064,.586),(.054,.608),(.040,.624),(.020,.630),(0,.630)]),
                (.10,[(.098,.446),(.086,.472),(.079,.495),(.072,.515),(.060,.532),(.042,.543),(.021,.547),(0,.547)]),
                (YT,[(.082,.412),(.081,.440),(.078,.465),(.071,.488),(.059,.507),(.042,.519),(.021,.524),(0,.524)])],
           hole=(.098,.050,.950,.44,.28),split=0,lead=.030,
           fin=([(1.34,.955),(1.16,.998),(.98,1.002),(.72,.955),(.475,.904),(.20,.866),(.152,.860),(.150,.846),(.150,.72),(.150,.54)],[(1.34,.93),(1.0,.84),(.7,.72),(.4,.60),(.15,.525)])),
 # Barrel: broad flat mouth with two partitions, a thick spine carried far back and a blade undercut at the heel.
 'b':dict(rows=[(YF,[(.300,.774,1.8),(.225,.794,1.4),(.186,.806),(.184,.872),(.188,.930),(.164,.988,2.),(.078,1.010),(0,1.010)]),
                (1.42,[(.268,.754),(.214,.798),(.180,.832),(.170,.880),(.168,.930),(.144,.982,1.8),(.070,1.003),(0,1.003)]),
                (1.12,[(.236,.690),(.206,.744),(.186,.792),(.176,.842),(.166,.892),(.138,.942,1.8),(.066,.966),(0,.966)]),
                (.78,[(.204,.612),(.186,.664),(.170,.714),(.158,.762),(.144,.806),(.116,.846,1.6),(.056,.866),(0,.866)]),
                (.42,[(.162,.530),(.150,.574),(.140,.614),(.130,.650),(.116,.684),(.092,.712,1.4),(.045,.726),(0,.726)]),
                (.10,[(.110,.454),(.100,.488),(.094,.518),(.086,.544),(.074,.566),(.054,.580),(.027,.586),(0,.586)]),
                (YT,[(.090,.414),(.090,.446),(.087,.476),(.079,.502),(.066,.523),(.047,.537),(.023,.542),(0,.542)])],
           hole=(.158,.046,.944,.40,.0),split=2,lead=.026,
           fin=([(1.12,.945),(1.02,1.000),(.90,.996),(.70,.952),(.475,.906),(.20,.868),(.152,.862),(.150,.848),(.152,.770),(.225,.735),(.33,.700),(.36,.64)],[(1.12,.92),(.8,.82),(.55,.72),(.36,.62)])),
 # Broad shoulders: a louvred shelf over the pods, a tall round mouth and an open bell at the tail.
 'c':dict(rows=[(YF,[(.304,.772,1.6),(.226,.794,1.4),(.156,.806),(.136,.876),(.134,.938),(.112,1.000,1.4),(.055,1.020),(0,1.020)]),
                (1.42,[(.302,.752),(.262,.790,1.6),(.190,.812),(.140,.850),(.124,.918),(.106,.984,1.4),(.052,1.008),(0,1.008)]),
                (1.12,[(.296,.704),(.286,.748,2.4),(.206,.766),(.136,.792),(.106,.850),(.084,.918),(.042,.946),(0,.946)]),
                (.78,[(.264,.620),(.272,.672,2.8),(.206,.692),(.138,.708),(.100,.746),(.072,.796),(.036,.818),(0,.818)]),
                (.42,[(.198,.528),(.212,.578,2.6),(.176,.602),(.128,.618),(.096,.638),(.066,.662),(.033,.674),(0,.674)]),
                (.10,[(.134,.460),(.146,.506,1.8),(.136,.538),(.114,.560),(.090,.576),(.062,.588),(.031,.594),(0,.594)]),
                (YT,[(.106,.414),(.120,.458),(.119,.496),(.107,.526),(.087,.548),(.060,.560),(.030,.565),(0,.565)])],
           hole=(.104,.066,.940,.5,.12),split=0,lead=.030,panel=(.44,.55,1.28,.66,8),
           fin=([(1.26,.955),(1.10,1.006),(.94,1.006),(.62,.960),(.40,.930),(.18,.912),(.10,.906),(.092,.890),(.075,.76),(.03,.57)],[(1.26,.93),(.9,.82),(.6,.70),(.3,.62),(.03,.55)]))}


def cover(d,v):
    p=d.part('p_cover_'+v); q=COVERS[v]
    N=net([(y,SEAM.cover(y,pts)) for y,pts in q['rows']])
    N[0,:,1]+=.045*ease(N[0,:,2],.82,.95)
    S=Surf(N); o=S.outward()
    snap=lambda G,us,vs:land(SEAM.snap(G,us,vs),d.cell,YF-.16,YF-.01,.803,.840)
    vy=lambda y,u=.3:float(S.v_of(y,u))
    jobs=[]
    if 'panel' in q:
        u0,u1,ya,yb,n=q['panel']; jobs=[dict(u=(u0,u1),v=(vy(ya),vy(yb)),n=n,slot=.5,rise=.007)]
    us,vs,G=gills(p,'cover',S,lod(p,28,17,10),lod(p,33,19,10),jobs,snap=snap)
    foot=float(d.cell.deck(0,YF))+.002
    airbox(p,G[0],foot,q['hole'],lip=.012,lead=q['lead'],depth=.16,drop=.02,split=q['split'])
    k=int(np.argmax(G[0][:,2]>foot))
    hem(p,'raw',G[0][:k+1],(-.004,-.012,-.012))
    e=G[-1]; full=np.concatenate((e,(e*A((-1,1,1)))[::-1][1:]))
    c=A((0,YT,.458))
    lipr=c+(full-c)*A((.93,1,.93)); deep=c+(full-c)*A((.86,1,.86))+A((0,.12,0))
    emit(p,'cover',np.stack((full,lipr)),out=(0,-1,0)); emit(p,'shadow',np.stack((lipr,deep)),out=(c-np.stack((lipr,deep)))[:-1,:-1],ao=np.array([[.6],[.15]]))
    face(p,'shadow',deep,(0,-1,0),ao=.15)
    fin(p,'cover',q['fin'][0],q['fin'][1],thick=.007)
    if d.lod<2:
        t=vy(.34); shut(p,S,[(.03,t),(.99,t)],o)
        t=vy(1.38); shut(p,S,[(.05,t),(.99,t)],o)
        studs(p,S,[(.10,vy(y)) for y in (1.2,.9,.6,.38)],o)
        z=S.point(1.,vy(1.50,1.))[2]
        strut(p,'carbon',(0,1.51,z-.01),(0,1.50,z+.070),.085,.20)
        p.box('black',(0,1.51,z+.088),(.235,.060,.040),.012)
        for s in SIDES: p.rod('glass',(s*.095,1.54,z+.088),(s*.095,1.545,z+.088),.013,steps=12)


# --- floor, floor board and the diffuser ---------------------------------------------------------------------------

def under(x,y):
    """Flat outer tray at Z 50 over the stepped keel at Z 0."""
    x=np.abs(A(x))
    return np.minimum(.046+.049*ease(x,.20,.32),deck(x,y)-.010)


# Edge from the leading edge back to the corner, right-hand side: rows (y,x); then the square bay of the cascade.
EDGES={'a':[(2.245,.768),(1.90,.756),(1.30,.736),(.86,.716)],'b':[(2.245,.768),(1.90,.756),(1.30,.736),(.92,.720)],'c':[(2.245,.768),(1.90,.762),(1.30,.748),(.79,.728)]}
BAY={'a':.815,'b':.875,'c':.745}
LEAD=[(0,2.30),(.16,2.30),(.24,2.285),(.36,2.262),(.55,2.258),(.70,2.262),(.760,2.258),(.768,2.245)]


def floor(d,v):
    p=d.part('p_floor_'+v); edge=EDGES[v]
    curl={'a':.006,'b':.010,'c':.034}[v]
    yb=BAY[v]; lim=Rule([(y,x) for y,x in edge]+[(2.60,.77),(YK,.70)])
    def top(x,y):
        x=np.abs(x)
        e=ease(x,lim(y)-.09,lim(y))*ease(y,.80,1.1)*(1-ease(y,1.95,2.2))
        return deck(x,y)+curl*e-.010*ease(x,.50,.62)*0
    low=lambda x,y:np.minimum(under(x,y)+(top(x,y)-deck(x,y)),top(x,y)-.008)
    right=np.concatenate((bend(LEAD,lod(p,18,10,5)),path([(x,y) for y,x in edge],lod(p,36,14,5))[1:],
                         rounded([edge[-1][::-1],(edge[-1][1]-.004,yb,.02),(.505,yb,.045),(.478,.52,.10),(.410,YK)],p)[1:]))
    holes=[]
    if v=='b':
        # Side opening: a long slot fed by five small vanes.
        holes=[outline(path([(x-.075,y) for y,x in ((1.78,.752),(1.45,.741),(1.10,.728))],lod(p,14,7,3)),path([(x-.038,y) for y,x in ((1.06,.726),(1.45,.741),(1.82,.754))],lod(p,14,7,3)))]
    if v=='c':
        holes=[slot(.690-.004*i,1.72-.16*i,.105,.018,70) for i in range(5)]
    f,g=lying(top),lying(low)
    shape=np.concatenate((right,A([(0,YK)])))
    panel(p,'carbon',shape,f,g,holes=holes,rim='raw',step=.10,hole_tone='carbon')
    # Coloured lip of the edge, the only painted part of a floor.
    ys=np.linspace(2.18,.94,lod(p,40,20,8)+1); x=lim(ys)
    w=.018 if v!='c' else .030
    a=np.stack((x-w,ys,top(x-w,ys)+.0014),-1); b=np.stack((x-.002,ys,top(x-.002,ys)+.0014),-1)
    for s in SIDES: emit(p,'paint',np.stack((a,b))*A((s,1,1)),out=(0,0,1))
    plank(d,p)
    if v=='b':
        for y in np.linspace(1.70,1.16,lod(p,5,5,0)):
            xx=float(lim(y)); z=float(deck(xx,y))
            vane(p,'carbon',[(xx-.080,y+.055,z-.004),(xx-.050,y,z-.004),(xx-.030,y-.050,z-.004)],[(xx-.074,y+.040,z+.040),(xx-.044,y-.006,z+.052),(xx-.022,y-.055,z+.046)],thick=.004)
    # Cascade of the corner ahead of the tyre.
    n=lod(p,12,8,4)
    def slat(y,z,c,pitch,x0=.500,x1=.735,sweep=.05,camber=.05):
        w=Foil([(x0,y+sweep*.6,z,c,pitch,camber,.07),(mix(x0,x1,.5),y+sweep*.2,z+.002,c,pitch,camber,.07),(x1,y-sweep*.4,z+.004,c*.92,pitch,camber,.07)],n=n)
        w.emit(p,'carbon',both=True,chord=lod(p,8,4,2))
        return w
    if v=='a':
        slat(.800,.098,.200,4,sweep=.03,x0=.485); slat(.620,.122,.205,12,sweep=.02,x0=.478)
        fence_x=(.735,); hi=.185
        prof=[(.835,.082),(.415,.082),(.400,.172,.02),(.56,.182,.05),(.80,.128,.03)]
    elif v=='b':
        for i,(y,z,t) in enumerate(((.865,.096,4),(.755,.108,10),(.650,.126,17),(.550,.146,25))): slat(y,z,.128,t,x0=.480)
        prof=[(.880,.080),(.395,.080),(.390,.190,.015),(.46,.200,.03),(.88,.112,.03)]
    else:
        for y,z,t in ((.735,.100,4),(.615,.116,11),(.495,.138,18)): slat(y,z,.145,t,sweep=.03,x0=.480,x1=.742)
        prof=[(.780,.080),(.385,.080),(.380,.170,.02),(.76,.126,.03)]
    X=.738 if v!='c' else .745
    f,g=sheet(upright(lambda y,z:X-.06*ease(y,.60,.40)*0+0*y),.005)
    panel(p,'carbon',rounded(prof,p),f,g,step=.12)
    if v=='c':
        z=float(deck(.66,1.0))
        vane(p,'paint',[(.655,1.12,z-.004),(.672,.99,z-.004),(.640,.82,z-.004)],[(.662,1.07,z+.060),(.684,.97,z+.092),(.650,.805,z+.090)],thick=.005,bow=.006,other='carbon')
    if d.lod<2:
        rivets(p,[(x,y,float(top(A([x]),A([y]))[0])) for x,y in ((.62,1.0),(.66,1.5),(.68,2.05),(.45,2.15))],(0,0,1))


def plank(d,p):
    w=.150
    panel(p,'plank',rounded([(-w,.33),(w,.33),(w,2.66),(.11,2.80,.05),(-.11,2.80,.05),(-w,2.66)],p),lying(.0455),lying(.0345),both=False,rim='plank',step=.6,round_=0)
    panel(p,'carbon',rounded([(-.20,2.20),(.20,2.20),(.215,2.58,.05),(.125,2.865,.06),(-.125,2.865,.06),(-.215,2.58,.05)],p),lying(.064),lying(.0455),both=False,rim='raw',step=.12)
    strut(p,'carbon',(0,2.68,.055),(0,2.64,.22),.16,.12)


# Plan of the board: the front leads out, the last two thirds turn the wake in towards the pods.
PLAN=[(.772,2.712),(.838,2.560),(.846,2.440),(.800,2.250),(.742,2.040)]
TOP=Rule([(2.02,.245),(2.10,.300),(2.25,.392),(2.40,.436),(2.60,.445),(2.72,.440)])


def boards(d,v):
    p=d.part('p_bargeboards_'+v)
    xb=lambda y:np.interp(y,[q[1] for q in FINE[::-1]],[q[0] for q in FINE[::-1]])
    FINE=path(PLAN,40)
    # Foot: outer shoe that carries the board, tied to the front corner of the floor.
    if v!='c':
        pts=[(.640,2.262,.01),(.690,2.50,.10),(.752,2.700,.02),(.790,2.712,.02),(.872,2.540,.10),(.880,2.42,.08),(.800,2.140,.08),(.752,2.030,.02),(.735,2.035,.02),(.735,2.262,.01)]
        f,g=lying(.112),lying(.103)
        panel(p,'carbon',rounded(pts,p),f,g,step=.10)
    if v=='a':
        louvred_board(p,PLAN,[(.112,.112),(.214,.210),(.325,.285),(None,None)],TOP,gap=.012,step=.014)
        for y in (2.62,2.36,2.12):
            x=float(xb(y)); z=float(TOP(y))-.01
            f,g=sheet(lambda q,x=x:np.stack((np.interp(q[:,1],(.11,.44),(x-.003,x-.052))+0*q[:,0],q[:,0],q[:,1]),-1),.004)
            panel(p,'carbon',[(y-.018,.108),(y+.018,.108),(y+.018,z),(y-.018,z)],f,g,step=.5)
    elif v=='b':
        # Two compressed boards below, a high triangular sail above on its own mast.
        for z0,z1,dx in ((.112,.170,0),(.190,.248,-.016)):
            vane(p,'carbon',[(x+dx,y,z0) for x,y in PLAN],[(x+dx-.010,y,z1) for x,y in PLAN],thick=.006,other='paint' if z0>.15 else 'carbon',step=.05)
        F=[(.760,2.700,.262),(.818,2.560,.262),(.822,2.440,.264),(.800,2.330,.268)]
        T=[(.742,2.690,.438),(.792,2.580,.442),(.802,2.500,.436),(.796,2.420,.392)]
        vane(p,'carbon',F,T,thick=.006,other='paint',step=.045,bow=.008)
        w=Foil([(.655,2.640,.436,.12,4,.05,.08),(.720,2.660,.440,.17,4,.05,.08),(.800,2.590,.440,.16,4,.05,.08),(.842,2.550,.436,.10,3,.05,.08)],n=lod(p,12,7,4))
        w.emit(p,'carbon',both=True)
        for y,x in ((2.60,.800),(2.44,.822),(2.20,.780),(2.08,.748)):
            f,g=sheet(upright(x-.004),.005)
            panel(p,'carbon',[(y-.016,.108),(y+.016,.108),(y+.012,.262 if y>2.3 else .246),(y-.020,.262 if y>2.3 else .246)],f,g,step=.5)
    else:
        # Wall: almost solid, two upright slots at the front and a comb along its long shoe.
        vane(p,'carbon',[(x,y,.112) for x,y in PLAN],[(x-.030*ease(y,2.10,2.4),y,float(TOP(y))) for x,y in PLAN],thick=.007,other='paint',step=.075,bow=.010,
             holes=[slot(.15,.56,.45,.022,90),slot(.245,.56,.45,.022,90)] if d.lod<2 else ())
        pts=[(.640,2.262,.01),(.700,2.52,.10),(.752,2.705,.02),(.800,2.712,.02),(.868,2.560,.06),(.880,2.42,.08),(.838,2.250,.05),(.782,2.060,.02),(.740,2.035,.02),(.735,2.262,.01)]
        panel(p,'carbon',rounded(pts,p),lying(.112),lying(.103),step=.10)
        if d.lod<2:
            for i in range(9 if not d.lod else 0):
                y=2.60-.058*i; x=float(xb(y))+.006
                vane(p,'carbon',[(x,y,.112),(x+.032,y-.020,.112)],[(x-.002,y-.006,.158),(x+.024,y-.026,.150)],thick=.003)
    # Stay to the cell and the leading-edge slats of the floor.
    y=2.48; xo=float(xb(y))-(.056 if v!='c' else .046)
    a=(float(d.cell.flank(2.44,.405))-.004,2.440,.405)
    arm(p,a,(xo+.004,y,.405),.060,.42,flare=1.2)
    n=lod(p,12,7,4)
    for i in range(2 if v=='b' else 3):
        y=2.300+.040*i; z=.118+.020*i
        Foil([(.300,y,z,.060,10+6*i,.08,.09),(.45,y+.004,z,.060,10+6*i,.08,.09),(.600,y-.006,z-.004,.050,8+5*i,.08,.09)],n=n).emit(p,'carbon',both=True,chord=lod(p,7,3,2))
    if d.lod<2:
        for x in (.302,.452,.598):
            f,g=sheet(upright(x),.004)
            panel(p,'carbon',rounded([(2.225,.103),(2.262,.103),(2.392,.150,.01),(2.392,.182,.01),(2.33,.176,.02)],p),f,g,step=.5)


DIFF={'a':dict(roof=[(.46,.100),(.30,.122),(.10,.150),(-.10,.180),(-.30,.214)],end=-.300,hole=None,lip=0,arch=0.),
      'b':dict(roof=[(.46,.100),(.30,.112),(.10,.131),(-.10,.170),(-.30,.220)],end=-.300,hole=(.110,.158,.150,.070),lip=0,arch=.022),
      'c':dict(roof=[(.46,.100),(.30,.122),(.10,.150),(-.10,.180),(-.36,.222)],end=-.360,hole=(.115,.150,.085,.052),lip=.012,arch=0.)}


def diffuser(d,v):
    p=d.part('p_diffuser_'+v); q=DIFF[v]; R=Rule(q['roof']); ye=q['end']
    ys=(YK+.012,.33,.24,.12,0,-.12,-.22,ye+.02,ye)
    W=Rule([(YK+.02,.372),(.1,.366),(ye,.356)])
    rows=[]
    for y in ys:
        zr=float(R(y)); w=float(W(y)); zk=mix(zr,.058,float(ease(y,.05,.42))*.8)-.004
        rows.append((y,[(0,zk),(.10,zk),(.15,zk,1.6),(.19,mix(zk,zr,.6)),(.235,zr+q['arch']*float(ease(y,.1,-.25)),1.6),(.30,zr-q['arch']*1.2*float(ease(y,.1,-.25))),(w,zr-q['arch']*2*float(ease(y,.1,-.25)),1.)]))
    S=Surf(net(rows))
    shell(p,S,.006,lod(p,24,13,7),lod(p,16,8,4),out=1. if S.normals([.5],[.5])[0,0][2]>0 else -1.)
    # Deck above the ramp: closes the tail of the pods and carries on to the top of the walls.
    n=lod(p,12,6,4)
    yy=np.linspace(YK+.012,ye+.012,lod(p,12,6,3)+1); xx=np.linspace(0,1,n+1)
    def roof(x,y):
        k=float(ease(y,.1,-.25)) if q['arch'] else 0.; z=max(float(deck(x,y)),float(R(y))+.008)+.003
        return mix(z,float(R(y))+.011+q['arch']*(float(ease(x,.12,.22))-3*float(ease(x,.24,.36))),k)
    T=np.stack([[(x*float(W(y)),y,roof(x*float(W(y)),y)) for x in xx] for y in yy])
    pair(p,'carbon',T,out=(0,0,1))
    for k in SIDES: emit(p,'raw',np.stack((T[-1],T[-1]-A((0,.004,.012))))*A((k,1,1)),out=(0,-1,0))
    # Walls: taller than the roof, with the opening that feeds the edge from the tyre side.
    wall=[(.480,.100),(.36,.088,.05),(ye+.02,.096),(ye,.106,.01),(ye-.004,.290,.03),(ye+.05,.326,.03),(-.10,.318,.10),(.06,.236,.10),(.24,.150,.10),(.480,.112)]
    if v=='b': wall=[(.480,.100),(.36,.088,.05),(ye+.02,.096),(ye,.106,.01),(ye-.004,.205,.02),(ye+.045,.232,.03),(-.08,.322,.05),(.02,.318,.06),(.12,.232,.10),(.28,.150,.10),(.480,.112)]
    f,g=sheet(upright(lambda y,z:W(y)+.006+.022*ease(z,.17,.30)*ease(y,.25,-.10)),.009)
    holes=[]
    if q['hole']:
        yy0,zz0,l,h=q['hole']; holes=[slot(yy0,zz0,l,h,-9,n=6)]
    panel(p,'carbon',rounded(wall,p),f,g,holes=holes,step=.06,rim='raw',hole_tone='raw')
    if holes and d.lod<2:
        # Raised collar of the opening.
        P=holes[0]; o1=P+unit(P-P.mean(0))*.009
        for s in SIDES:
            K=A((s,1,1)); a=loop(f(P)); b=loop(f(o1)+A((.004,0,0)))
            emit(p,'raw',np.stack((a,b))*K,out=(s,0,0))
    # One fence per side.
    foot=[(.215,.300),(.225,.10),(.262,-.130)]
    vane(p,'carbon',[(x,y,.086+.02*float(ease(y,.1,-.13))) for x,y in foot],[(x-.004,y,float(R(y))+.004) for x,y in foot],thick=.005)
    if q['lip']:
        vane(p,'carbon',[(.292,.14,.090),(.300,-.02,.092),(.318,-.20,.108)],[(.290,.14,float(R(.14))+.004),(.298,-.02,float(R(-.02))+.004),(.316,-.20,float(R(-.20))+.004)],thick=.005)
        # Gurney of the exit and a shelf that reaches for the exhaust.
        x=np.linspace(0,float(W(ye)),lod(p,10,6,3)+1); a=np.stack((x,0*x+ye-.001,0*x+float(R(ye))+.004),-1); b=a+A((0,-.004,.022))
        for s in SIDES:
            for o in ((0,-1,0),(0,1,0)): emit(p,'raw',np.stack((a,b))*A((s,1,1)),out=o)
        w=Foil([(.07,-.300,.262,.075,16,.08,.09),(.20,-.300,.268,.080,18,.08,.09),(.345,-.295,.282,.075,16,.08,.09)],n=lod(p,14,8,4)); w.emit(p,'carbon',both=True)
        for x in (.12,.25): strut(p,'carbon',(x,-.33,.226),(x,-.335,.272),.030,.14); strut(p,'carbon',(-x,-.33,.226),(-x,-.335,.272),.030,.14)
    if v=='b':
        # Pair of short slats in the wash between wall and tyre.
        if d.lod<2:
            for i in range(2):
                y0=.02-.09*i
                vane(p,'carbon',[(.370,y0,.128+.04*i),(.396,y0-.06,.130+.04*i),(.408,y0-.12,.140+.04*i)],[(.370,y0,.150+.04*i),(.406,y0-.06,.153+.04*i),(.430,y0-.12,.165+.04*i)],thick=.003)


# --- front wing ----------------------------------------------------------------------------------------------------
X=.670
HUB=[(0,4.598,.132,.222,1),(.105,4.592,.132,.222,1.5)]
FRONT={
 # Hump on each side of the nose, falling to the plate.
 'a':dict(main=HUB+[(.28,4.522,.138,.235,3),(.42,4.468,.146,.235,4),(.58,4.408,.160,.200,4),(X,4.376,.170,.180,3)],
          c1=[(0,.150),(.55,.165),(1,.118)],p1=[(0,14),(.55,25),(1,12)],c2=[(0,.122),(.55,.148),(1,.098)],top=[(.10,.232),(.20,.272),(.31,.325),(.40,.342),(.52,.306),(.67,.246)],
          plate=[(4.455,.128,.04),(4.448,.245,.12),(4.170,.392,.22),(3.965,.406,.05),(3.862,.396,.02),(3.842,.330,.06),(3.846,.200,.06),(3.862,.128,.02)],
          brackets=(.20,.42,.60),pod=((0.,.050,.20),),fins=((4.130,.262,.105,0.),(4.030,.306,.105,.0)),foot='round'),
 # Swept and rising outwards, squared foot and a diagonal plate.
 'b':dict(main=HUB+[(.28,4.520,.150,.205,3),(.42,4.462,.166,.205,4),(.58,4.402,.182,.190,5),(X,4.368,.190,.185,5)],
          c1=[(0,.138),(.55,.178),(1,.160)],p1=[(0,11),(.55,19),(1,15)],c2=[(0,.118),(.55,.165),(1,.142)],top=[(.10,.222),(.20,.250),(.30,.298),(.42,.338),(.55,.332),(.67,.308)],
          plate=[(4.466,.128,.03),(4.458,.196,.04),(4.105,.414,.06),(3.880,.416,.02),(3.842,.330,.06),(3.846,.200,.06),(3.862,.128,.01)],
          brackets=(.17,.36,.54),pod=((.23,.026,.13),),fins=((4.110,.258,.165,.012),),foot='square'),
 # Even load from root to tip, long flaps, two outboard actuators, slotted plate.
 'c':dict(main=HUB+[(.28,4.528,.134,.225,2),(.42,4.478,.134,.222,2),(.58,4.420,.146,.215,3),(X,4.386,.156,.210,3)],
          c1=[(0,.152),(.55,.158),(1,.148)],p1=[(0,16),(.55,24),(1,20)],c2=[(0,.140),(.55,.150),(1,.142)],top=[(.10,.230),(.18,.280),(.30,.314),(.40,.324),(.55,.320),(.67,.314)],
          plate=[(4.475,.128,.03),(4.440,.236,.10),(4.230,.338,.10),(4.020,.410,.06),(3.856,.410,.02),(3.842,.330,.06),(3.846,.200,.06),(3.862,.128,.02)],
          brackets=(.25,.50),pod=((.32,.030,.15),),fins=((4.140,.345,.150,-.050),),foot='round',slot=1)}


def wings_front(d):
    wing=d.part('front_wing',(0,4.50,.15))
    plates={s:d.part('front_wing_ep_'+('l' if s<0 else 'r'),(s*X,4.15,.20),wing) for s in SIDES}
    leaves={}
    def one(v):
        q=FRONT[v]
        p=d.part('p_frontWing_'+v,tuple(wing.centre),wing)
        rows=[(x,y,z,c,a,.050,.095) for x,y,z,c,a in q['main']]
        Foil(rows,sym=True,n=lod(p,30,18,10)).emit(p,'paint',under='carbon',chord=lod(p,10,5,2))
        half=Foil(rows,n=30)
        kw=dict(camber=.080,thick=.085,gap=.0125,over=.016,start=.142,end=X-.008,n=lod(p,20,11,5))
        F=stack(half,[dict(chord=q['c1'],pitch=q['p1'],**kw)],None,X)
        F=[half,F[1],heights(F[1],q['c2'],q['top'],X,**kw)]
        # Fixed inboard stub: the flaps meet a root plate beside the nose.
        for s in SIDES:
            fl=front_hinge(d,v,s,wing,leaves,half,F[1])
            for f in F[1:]:
                g=Foil(f.R.tolist(),n=lod(p,20,11,5)); g.R=f.R.copy(); to_side(g,s)
                g.emit(fl,'paint',under='carbon',chord=lod(p,9,4,2))
                if f is F[2]: g.gurney(fl,.006,trim=1)
            for x in q['brackets']:
                h=Foil(F[1].R.tolist(),n=8); h.R=F[1].R*A((1,1,1,1,1,1,1))
                bracket_one(fl,F[1],F[2],x,s)
        for x in q['brackets'] if not d.lod else (): bracket(p,half,F[1],x)
        r=[F[1].at_x(.143,t,k) for t,k in ((.0,1),(.5,1),(1.,1))]; r2=[F[2].at_x(.143,t,k) for t,k in ((.3,1),(1.,1))]
        lo=[half.at_x(.138,t,0) for t in (.80,.995)]+[F[1].at_x(.143,t,-1) for t in (.5,1.)]+[F[2].at_x(.143,1.,-1)]
        shape=[(lo[0][1]+.02,lo[0][2]+.004)]+[(a[1],a[2]-.012) for a in lo[1:]]+[(r2[1][1]-.006,r2[1][2]+.006),(r2[0][1],r2[0][2]+.012),(r[1][1],r[1][2]+.012),(r[0][1]+.01,r[0][2]+.014)]
        f,g=sheet(upright(.136),.007); panel(p,'carbon',rounded([(a,b,.006) for a,b in shape],p),f,g,step=.1)
        # Actuator pods.
        for x,w,l in q['pod']:
            for s in ((1,) if not x else SIDES):
                if not x:
                    P=[(0,4.40,.150),(0,4.30,.176),(0,4.19,.186)]
                    if d.lod<2:
                        for t in SIDES: p.rod('steel',(0,4.24,.176),(t*.140,4.235,F[1].at_x(.15,.6,1)[2]),.005,steps=8)
                    p.bulb('carbon',(0,4.31,.166),(w*.5,l*.5,.020),steps=lod(p,16,10,6))
                    continue
                a=half.at_x(x,.70,1); b=F[1].at_x(x,.55,1)
                c=(a+b)/2+A((0,0,.016))
                p.bulb('carbon',(s*x,c[1],c[2]),(w*.62,l*.5,.017),steps=lod(p,16,10,6))
                if d.lod<2: p.rod('steel',(s*x,c[1]-.04,c[2]),(s*x,F[2].at_x(x,.4,1)[1],F[2].at_x(x,.4,1)[2]+.004),.0045,steps=8)
        if d.lod<2:
            vane(p,'carbon',[tuple(half.at_x(x,t,-1)+A((0,0,.004))) for x,t in ((.500,.22),(.504,.60),(.512,.97))],[(.500,half.at_x(.5,.26)[1],.112),(.504,half.at_x(.5,.60)[1],.108),(.516,half.at_x(.5,.95)[1],.112)],thick=.004)
        for s in SIDES: endplate(d,v,s,q,plates[s])
    return one


def bracket_one(p,a,b,x,s):
    """Slot separator on one side only: the flaps of each side turn on their own."""
    if p.build.lod: return
    q0,q1=a.at_x(x,.72,1),a.at_x(x,.995,1); r0,r1=b.at_x(x,.10,1),b.at_x(x,.36,1)
    base=[(q0[1],q0[2]-.002),(q1[1],q1[2]-.003),(r0[1],r0[2]-.004),(r1[1],r1[2]-.002)]
    top=[(r1[1]+.004,r1[2]+.002),(mix(q1[1],r0[1],.6),max(q1[2],r0[2])+.012),(mix(q0[1],q1[1],.5),mix(q0[2],q1[2],.5)+.009)]
    over=bend(np.concatenate((A(base[-1:]),A(top),A(base[:1]))),lod(p,10,5,3))
    f,g=sheet(upright(s*x),.0032); panel(p,'carbon',outline(A(base),over),f,g,both=False,step=.5,rim='carbon',round_=0)


def endplate(d,v,s,q,pivot):
    e=d.part(f'p_frontWing_{v}_ep_{"l" if s<0 else "r"}',tuple(pivot.centre),pivot)
    lean=lambda y,z:X+.004-.030*ease(z,.22,.42)+.012*ease(y,4.10,3.85)*ease(z,.13,.3)
    holes=[]
    if q.get('slot'): holes=[slot(3.905,.300,.150,.012,84)]
    f,g=sheet(upright(lambda y,z:s*lean(y,z)),.010)
    panel(e,'paint',rounded(q['plate'],e),f,g,holes=holes,both=False,rim='raw',step=.04)
    K=A((s,1,1))
    # Separate foot ahead of the tyre: a shoe that arches into a tunnel towards its outer edge.
    sq=q['foot']=='square'
    crown=.070 if not sq else .040
    zf=lambda x,y:.1255+crown*ease(np.abs(x),.735,.805)*ease(y,4.28,3.98)*(1-(.85 if not sq else .35)*ease(np.abs(x),.835,.898))+.004*ease(y,4.0,3.8)
    lead=[(.660,4.360),(.745,4.312,.05),(.862,4.262,.05),(.896,4.180,.05)] if not sq else [(.660,4.345),(.760,4.318,.02),(.898,4.300,.012)]
    shape=rounded(lead+[(.898,3.845,.02),(.870,3.800,.03),(.700,3.806,.03),(.660,3.850)],e)
    f,g=lying(lambda x,y:zf(x,y)),lying(lambda x,y:zf(x,y)-.008)
    if s>0: panel(e,'carbon',shape,f,g,both=False,step=.045)
    else: panel(e,'carbon',shape*A((-1,1)),f,g,both=False,step=.045)
    # Skid along the outer edge.
    y=np.linspace(4.17 if not sq else 4.28,3.86,lod(e,16,9,4)+1); xx=0*y+.892
    a=np.stack((xx,y,zf(xx,y)),-1); hgt=(.030 if not sq else .058)*ease(y,4.30,4.10)
    b=a+np.stack((0*y+.004,0*y,hgt),-1)
    for t,o in ((.003,(1,0,0)),(-.003,(-1,0,0))): emit(e,'paint' if sq else 'carbon',(np.stack((a,b))+A((t,0,0)))*K,out=A(o)*K)
    emit(e,'raw',np.stack((b-A((.003,0,0)),b+A((.003,0,0))))*K,out=(0,0,1))
    # Winglets that leave the plate level and curl down into the outer edge of the foot.
    for y0,z0,c,drop in q['fins']:
        x0=float(lean(np.linspace(y0-c,y0,5),0*np.zeros(5)+z0).max())+.002; zt=z0+drop
        zb=float(zf(A(.890),A(y0-.030-c*.3)))+.004; r=min(.050,(zt-zb)*.6)
        w=Foil([(x0,y0,z0,c,14,.07,.08),(mix(x0,.89-r,.55),y0-.012,z0+drop*.45,c*.95,14,.07,.08),(.890-r,y0-.022,zt,c*.88,12,.07,.08),(.890-r*.28,y0-.026,zt-r*.30,c*.82,8,.05,.08),
                (.890,y0-.028,zt-r,c*.78,3,.02,.08),(.890,y0-.030,zb-.006,c*.72,1,.0,.08)],n=lod(e,16,8,4))
        to_side(w,s); w.emit(e,'paint' if v!='a' else 'carbon',under='carbon',chord=lod(e,8,4,2))


# --- rear wing -----------------------------------------------------------------------------------------------------
XR=.573
REAR={'a':dict(spoon=[(0,-.044),(.30,-.036),(.70,-.004),(1,0)],c=.196,pitch=7),
      'b':dict(spoon=[(0,0),(1,0)],c=.186,pitch=11,fixed=1),
      'c':dict(spoon=[(0,-.004),(.22,-.026),(.45,-.024),(.75,-.004),(1,.003)],c=.176,pitch=6)}
FC,FP=(.146,.128),(16.,29.)


def wings_rear(d):
    te=(-.352,.8060)                       # trailing edge of every mainplane
    f1=(te[0]+.016,te[1]+.0125)
    a1=np.radians(FP[0]); f2=(f1[0]-FC[0]*cos(a1)+.015,f1[1]+FC[0]*sin(a1)+.0125)
    a2=np.radians(FP[1]); lip=(f2[0]-FC[1]*cos(a2),f2[1]+FC[1]*sin(a2))
    pivot=(0,f2[0]-FC[1]*.86*cos(a2),f2[1]+FC[1]*.86*sin(a2))
    chord=(f1[0]-lip[0],lip[1]-f1[1])
    hinge=d.part('rear_flap',pivot)
    d.mounts['rear']={'node':'rear_flap','axis':'x','sign':1,'chordM':round(float(np.hypot(*chord)),5),'pivotFraction':.92,'elements':[2,3]}
    XJ=.527
    angles=[]
    def one(v):
        q=REAR[v]; p=d.part('p_rearWing_'+v); fl=d.part(f'p_rearWing_{v}_flap',pivot,hinge)
        spoon=Rule(q['spoon']); rows=[]
        for x in np.linspace(0,XJ+.004,9):
            u=x/XJ; c=q['c']; t=np.radians(q['pitch'])-float(spoon(u))/c
            rows.append((x,te[0]+c*cos(t),te[1]-c*sin(t),c,np.degrees(t),.080,.105))
        main=Foil(rows,sym=True,n=lod(p,34,16,8)); main.emit(p,'paint',under='paint',chord=lod(p,10,5,2))
        half=.523
        G=[]
        for (y,z),c,t in ((f1,FC[0],FP[0]),(f2,FC[1],FP[1])):
            G.append(Foil([(x,y,z,c,t,.070,.080) for x in np.linspace(0,half,5)],sym=True,n=lod(p,20,9,4)))
        G[0].emit(p if q.get('fixed') else fl,'paint',under='paint',chord=lod(p,9,4,2)); G[1].emit(fl,'paint',under='paint',chord=lod(p,9,4,2)); G[1].gurney(fl,.008)
        for s in SIDES: fl.rod('steel',(s*.512,pivot[1],pivot[2]),(s*.534,pivot[1],pivot[2]),.0045,steps=lod(p,10,7,4))
        calibrate_active(d,main,G[1] if q.get('fixed') else G[0],G[0] if q.get('fixed') else main,pivot,half-.01,chord if not q.get('fixed') else (FC[1]*cos(a2),FC[1]*sin(a2)),angles,v)
        if d.lod<2:
            for x in (0.,.20,.40) if v!='b' else (.12,.34):
                for s in ((1,) if not x else SIDES):
                    bracket_one(p if q.get('fixed') else fl,G[0],G[1],x,s) if not q.get('fixed') else bracket_one(p,main,G[0],x,s)
        # Corner: main and flaps fade into one sheet that turns down into the plate.
        top=[main.at_x(XJ,f,1) for f in (0,.12,.35,.6,.9)]+[G[0].at_x(half-.001,f,1) for f in (.30,.75)]+[G[1].at_x(half-.001,f,1) for f in (.30,.65,1.)]
        prof=A([(t[1],t[2]-.004) for t in top]); prof[0,1]=top[0][2]
        loft_plate(d,p,prof,XJ,XR,v)
        # The only lower link the rules leave: a flat stay between the feet of the plates.
        for s in SIDES:
            w=Foil([(.045,-.470,.375,.100,2,.0,.30),(.20,-.470,.378,.100,2,.0,.26),(.366,-.470,.382,.100,2,.0,.26)],n=lod(p,8,5,3)); to_side(w,s); w.emit(p,'carbon')
        pylons(d,p,main,q,v,pivot,G)
    return one


def pylons(d,p,main,q,v,pivot,G):
    zt=main.at_x(0. if v!='b' else .08,.34,1)
    neck=[(-.175,.565),(-.172,.680),(-.170,.780),(-.205,.848),(-.262,.862),(zt[1]-.006,zt[2]+.010)]
    wide=[.090,.070,.058,.050,.046,.040]
    if v=='b': neck[0]=(-.165,.395); wide[0]=.105
    P=path([(0,y,z) for y,z in neck],26)[:,1:]
    T=unit(np.gradient(P,axis=0)); N=np.stack((-T[:,1],T[:,0]),-1)
    w=np.interp(np.linspace(0,1,len(P)),np.linspace(0,1,6),wide)[:,None]*.5
    shape=outline(P+N*w,A([[zt[1]-.05,zt[2]-.006]]),(P-N*w)[::-1])
    for x in ((0.,) if v!='b' else (-.080,.080)):
        f,g=sheet(upright(x),.011 if v!='b' else .009); panel(p,'carbon',shape,f,g,both=False,step=.05)
    if v!='b':
        # The single neck straddles the tailpipe on an arch.
        for s in SIDES:
            w=Foil([(0,-.126,.612,.092,0,0,.16),(.030,-.126,.588,.090,0,0,.14),(.060,-.126,.538,.088,0,0,.13),(.071,-.126,.470,.088,0,0,.13),(.071,-.126,.375,.090,0,0,.13)],n=lod(p,16,9,5))
            to_side(w,s); w.emit(p,'carbon')
    m=main.at_x(0.,.60,1)
    if v=='a':
        p.bulb('carbon',(0,-.335,.872),(.0225,.095,.026),steps=lod(p,18,11,6))
        if d.lod<2: p.rod('steel',(0,-.40,.872),tuple(G[1].at_x(0.,.35,1)),.006,steps=8)
    elif v=='c':
        p.bulb('carbon',(0,-.300,m[2]+.030),(.030,.075,.022),steps=lod(p,18,11,6))
        if d.lod<2:
            for s in SIDES: p.rod('steel',(s*.012,-.35,m[2]+.034),(s*.05,G[1].at_x(.05,.4,1)[1],G[1].at_x(.05,.4,1)[2]+.003),.005,steps=8)
    elif d.lod<2:
        for s in SIDES:
            p.bulb('carbon',(s*.08,-.345,.846),(.014,.060,.016),steps=lod(p,14,9,6)); p.rod('steel',(s*.08,-.39,.848),(s*.08,G[1].at_x(.08,.35,1)[1],G[1].at_x(.08,.35,1)[2]+.003),.005,steps=8)


def calibrate_active(d,main,flap,lower,pivot,half,pair_,angles,v):
    from hinges import calibrate
    k=lambda F:(cols(F))
    calibrate(d,k(lower),k(flap),(.105,.080) if lower is main else (.080,.070),(.080,.070),pivot,half,pair_)
    angles.append(d.mounts['rear']['angleRad']); d.mounts['rear']['angleRad']=min(angles)
    d.slots['rear_'+v]=d.slot


def finish(d):
    """Faired links and open drums; the shared generator draws the rim and its ring cover."""
    p=wipe(d.part('suspension')); c=d.cell
    fl=lambda y,z,k=.012:(float(c.flank(min(y,3.535),z))-k,y,z)
    dy=WB-3.58
    o=(.628,3.590+dy,.540); u=(.630,3.578+dy,.205)
    top=[(3.52,.525),(2.97,.552)]; low=[(3.52,.318),(3.03,.300)]
    for y,z in top: arm(p,fl(y,z),o,.085,.19,flare=1.5)
    for y,z in low: arm(p,fl(y,z),u,.090,.17,flare=1.5)
    arm(p,fl(3.29,.530),(.608,3.585+dy,.255),.060,.30,flare=1.3)
    arm(p,fl(3.515,.425),(.632,3.72+dy,.430),.064,.22,flare=1.3)
    o=(.537,.020,.500); u=(.537,-.010,.270)
    arm(p,(.100,.330,.460),o,.085,.19,flare=1.4); arm(p,(.076,-.175,.405),o,.085,.19,flare=1.4)
    arm(p,(.110,.350,.285),u,.090,.17,flare=1.4); arm(p,(.080,-.200,.322),u,.090,.17,flare=1.4)
    arm(p,(.100,.0,.345),(.537,0,.355),.120,.34,flare=1.1)
    arm(p,(.095,.105,.462),(.525,.050,.300),.055,.30); arm(p,(.080,-.225,.345),(.537,-.150,.372),.058,.24)
    if d.lod<2:
        for y,z,w in ((3.52,.525,.050),(2.97,.552,.062),(3.51,.318,.050),(3.03,.300,.058),(3.29,.530,.042)): cuff(p,fl(y,z,.002),(1,0,0),(w,.024),depth=.012)
    for key in d.wheels:
        front=key[-2]=='f'
        p,c,K=drum(d,key,scoop=(.060,.115) if front else (.050,.090))
        if d.lod==2: continue
        e=d.wheels[key][1]/2; x=c[0]-e-.036
        # Deflector under the axle: the regulated tail of the drum.
        y=c[1]; z=c[2]
        f,g=sheet(upright(lambda yy,zz:K[0]*(x+.10*(yy-y)*(1 if front else -1)*.4)),.005)
        panel(p,'carbon',rounded([(y+.10,z-.085),(y+.13,z-.200,.03),(y-.12,z-.215,.03),(y-.16,z-.120,.03),(y-.06,z-.085)],p),f,g,both=False,step=.08)
