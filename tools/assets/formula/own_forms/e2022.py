"""2022-2025: ground effect, 18-inch wheels, halo. Pods: a downwash ramp, b inwash basin, c minimal pod.

Facts read from the FIA technical regulations 2022-25 (volumes of article 3) and from photographs of the cars of those
years; the shapes are ours. y=0 rear axle, y=3.58 front axle.
"""
from .kit import *          # noqa: F401,F403
from .chassis import *      # noqa: F401,F403
from .chassis import net, outline

WB=3.58
SPEC=dict(year=2023,supplier='pirelli',wheelbase=WB,width=1.997,front=1.33,rear=.74,wingF=1.994,wingR=1.21,topR=.945,
          floorZ=.045,headAt=.533,rimZ=.775,coaming=.688,hoop=1.005,form={'haloHeight':.104,'rearPickUp':.43},special=['high-cameras'],
          halo={'plan':[277,166,479,2.12,229],'section':[54,50,67,55,938,1],'post':[643,18,86,31],
                'trim':['lip',226,15,8,'carbon'],'finish':{},'seat':[22,16]})

# --- shared junctions ----------------------------------------------------------------------------------------------
CELL=[(y,[(0,zt),(.55*wt,zt),(wt*1.03,zt-.004,3.2),(wm*1.02,zt-.13,1.),(mix(wm,wl,.5)*1.02,mix(zt,zl,.55),1),(wl*1.03,zl+.06,1.),(wl*.80,zl-.004,1.8),(0,zl)])
      for y,zt,wt,wm,wl,zl in ((1.25,.60,.23,.245,.20,.10),(1.50,.735,.27,.285,.23,.10),(1.72,.788,.295,.312,.24,.10),(1.95,.786,.302,.32,.24,.10),
          (2.25,.752,.297,.315,.23,.105),(2.55,.694,.278,.292,.205,.122),(2.90,.656,.245,.255,.17,.162),(3.30,.630,.210,.213,.140,.204),
          (3.58,.600,.188,.189,.127,.224),(3.80,.566,.172,.172,.118,.236))]
OPENING=[(1.735,0),(1.75,.115),(1.79,.178),(1.88,.198),(2.1,.203),(2.28,.196),(2.39,.168),(2.46,.122),(2.5,.068),(2.52,0)]
YF,YT,BULK=1.70,-.14,3.80
YK=.42                      # where the floor hands over to the diffuser
SEAM=Seam([(-.14,.092,.395,-58),(.15,.128,.430,-52),(.5,.190,.490,-42),(.9,.245,.565,-34),(1.3,.286,.632,-32),(1.7,.311,.688,-46),
           (1.95,.318,.698,-38),(2.45,.300,.676,-26)])

BASE=Rule([(-.5,.40),(-.34,.360),(-.14,.285),(.05,.215),(.22,.155),(.42,.098),(.7,.084),(1.6,.082),(2.2,.084),(2.45,.098),(2.7,.150),(2.9,.200),(3.0,.212)])


def deck(x,y):
    """Top of the floor. Common to every variant for |x| < .62."""
    x=np.abs(A(x)); y=A(y)
    return BASE(y)+.030*(1-ease(x,.30,.60))*ease(y,.1,.7)*(1-ease(y,2.3,2.8))


VIEWS={'bargeboards':((.80,.80,.30),(.45,2.62,.20),1.7,0)}


def tray(d,x,y):
    if y<YK: return float(deck(x,y))+.01
    return float(deck(x,y)) if x<.72 and y<3.0 else 0.


# --- build ---------------------------------------------------------------------------------------------------------

def build(d):
    p=d.part('p_tub')
    d.cell=Tub(CELL,OPENING)
    d.cell.build(d,p)
    d.guide['nose']=d.cell.guide()
    d.joints['bulkhead']=[(s*q[0],q[1],q[2]) for s in SIDES for q in d.cell.S.at(np.linspace(.02,.98,14),[1.])[0].tolist()]
    d.joints['seam']=[(s*q[0],q[1],q[2]) for s in SIDES for q in (SEAM.point(y).tolist() for y in np.linspace(-.05,1.6,14))]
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
    # Joint of the nose cone, inspection hatch and fasteners on the deck.
    v=float(d.cell.v(BULK-.004))
    shut(p,S,[(.02,v),(.98,v)],o,n=lod(p,50,24,2))
    a,b=float(d.cell.v(2.86)),float(d.cell.v(3.22))
    shut(p,S,[(0.0001,a),(.16,a),(.20,a+(b-a)*.2),(.20,a+(b-a)*.8),(.16,b),(.0001,b)],o)
    studs(p,S,[(.12,a+.004),(.185,(a+b)/2),(.12,b-.004)],o)
    studs(p,S,[(q,v-.012) for q in (.08,.18,.30,.42)],o,r=.004)
    if d.lod<2:
        z=float(d.cell.deck(0,3.05))
        p.rod('steel',(0,3.30,float(d.cell.deck(0,3.30))-.004),(0,3.285,.705),.0042,.0028,steps=7)
        p.rod('steel',(0,3.262,.705),(0,3.36,.705),.0026,.0014,steps=7)
        for x in (-.05,.05): p.rod('black',(x,2.93,z-.004),(x*1.05,2.915,z+.085),.0032,.0012,steps=6)
    q=d.part('Tub • cameras')
    # Side cameras on their stalks beside the front bulkhead.
    if d.lod<2:
        for s in SIDES:
            q.box('black',(s*.248,3.62,.47),(.058,.105,.036),.012)
            q.rod('glass',(s*.248,3.672,.47),(s*.248,3.676,.47),.011,steps=12)
            q.rod('carbon',(s*.165,3.60,.475),(s*.235,3.605,.471),.030,.024,hint=(0,0,1),oval=.28,steps=lod(q,12,8,5))


def tail(d):
    p=d.part('Gearbox • crash structure')
    S=Surf(net([(y,[(0,z+h),(w*.8,z+h),(w*1.05,z+h*.9,1.6),(w*1.05,z-h*.9,1.6),(w*.8,z-h),(0,z-h)]) for y,w,z,h in
        ((.95,.13,.36,.12),(.5,.12,.35,.11),(.12,.105,.342,.092),(-.15,.082,.345,.066),(-.42,.066,.338,.050),(-.66,.054,.330,.043),(-.70,.050,.329,.040))]))
    skin(p,'carbon',S,lod(p,16,10,6),lod(p,26,14,7))
    e=S.at(np.linspace(0,1,9),[1.])[0]
    face(p,'carbon',np.concatenate((e,(e*A((-1,1,1)))[::-1][1:-1])),(0,-1,0))
    p.box('graphite',(0,.74,.26),(.40,.44,.28),.02)          # block of the engine, closes the view through the bodywork
    lamp(p,(0,-.712,.329),.062,.072)
    # Tailpipe and its two wastegate tubes.
    tailpipe(p,'burnt',None,None,A((.060,.060,.0585,.057)),bend_=[(0,.10,.448),(0,-.12,.462),(0,-.30,.476),(0,-.43,.486)],wall=.004)
    if d.lod<2:
        for s in SIDES: tailpipe(p,'blueSteel',None,None,.015,bend_=[(s*.072,.02,.425),(s*.074,-.18,.432),(s*.066,-.36,.443)],wall=.002,steps=lod(p,12,8,5))
        p.torus('steel',(0,-.18,.466),.0605,.0035,lod(p,28,16,8),6,'y')
        strut(p,'carbon',(0,-.36,.432),(0,-.40,.372),.05,.10)


def mirrors(d):
    p=d.part('p_mirrors'); q=d.part('Mirrors • glass')
    y,z=d.headY+.44,.825
    for s in SIDES:
        housing(p,q,(s*.545,y,z),.205,.062,.085,skew=-s*.03)
        strut(p,'carbon',(s*.262,y+.03,.690),(s*.462,y+.045,z-.014),.050,.12,taper=.7)
        strut(p,'carbon',(s*.560,y+.030,z-.018),(s*.592,y-.03,.574),.05,.12,taper=.9)
        if d.lod<2:
            f,g=sheet(lying(lambda x,yy:z+.043+.10*(np.abs(x)-.545)**2),.004)
            panel(p,'mirror',rounded([(s*.44,y+.105,.02),(s*.66,y+.080,.03),(s*.665,y+.004,.01),(s*.44,y+.018,.01)],p),f,g,both=False,rim='mirror')
            for x in (.478,.622): p.box('carbon',(s*x,y+.05,z+.035),(.004,.055,.018),.001)


# --- nose ----------------------------------------------------------------------------------------------------------
# y, top, half width of the deck, belly, half width of the belly, weight of the chine
NOSES={
 'a':dict(rows=[(4.05,.512,.158,.222,.112,2.6),(4.32,.440,.146,.198,.112,2.2),(4.58,.352,.136,.170,.110,2.),(4.76,.280,.127,.146,.104,1.8)],
          tip=(4.862,.232,.112,.128,.086),round=.020),
 'b':dict(rows=[(4.05,.524,.166,.218,.122,3.2),(4.32,.470,.166,.190,.130,3.4),(4.58,.390,.168,.160,.140,3.4),(4.78,.300,.160,.134,.138,3.)],
          tip=(4.905,.215,.130,.112,.112),round=.016),
 'c':dict(rows=[(4.02,.500,.146,.236,.098,1.4),(4.24,.424,.126,.214,.088,1.2),(4.46,.338,.112,.186,.080,1.2),(4.62,.272,.102,.164,.074,1.2)],
          tip=(4.735,.228,.086,.150,.062),round=.030)}


def nose(d,v):
    p=d.part('p_nose_'+v); q=NOSES[v]
    sec=lambda y,zt,wt,zl,wl,k:(y,[(0,zt+.004),(.55*wt,zt+.003),(wt*1.03,zt-.006,k),(mix(wt,wl,.25)*1.03,mix(zt,zl,.32),1),(mix(wt,wl,.6)*1.02,mix(zt,zl,.62),1),(wl*1.03,zl+.032,1.2),(wl*.8,zl-.004,1.5),(0,zl)])
    N=d.cell.N
    y,zt,wt,zl,wl=q['tip']; r=q['round']
    zc=mix(zl,zt,.46)
    body=net([sec(*row) for row in q['rows']])
    def shrink(y,f):
        t=net([sec(y,zt,wt,zl,wl,1.6)]); t[...,0]*=f; t[...,2]=zc+(t[...,2]-zc)*f
        return t
    S=Surf(np.concatenate((N[-1:],onward(N,.11)[None],body,shrink(y-r*2.2,1.02),shrink(y-r*.4,.93),shrink(y,.62),shrink(y,.0))))
    d.nose=d.__dict__.setdefault('nose_',{}); d.nose[v]=S
    us,vs,G=skin(p,'nose',S,lod(p,26,18,10),lod(p,36,23,12))
    o=S.outward()
    if d.lod<2:
        t=float(S.v_of(q['rows'][2][0],u=.1))
        shut(p,S,[(.0001,t),(.98,t)],o)
        studs(p,S,[(.1,t-.012),(.28,t-.012),(.42,t-.012)],o,r=.0035)
        # Cooling slot of the tip.
        t=float(S.v_of(y-.075,u=.05))
        c=S.point(.0001,t); n=S.normals([.0001],[t],o)[0,0]
        ring=A([(.030*signed(cos(a),.6),0,.0085*signed(sin(a),.6)) for a in arc(lod(p,18,10,4))[:-1]])
        up=unit(np.cross((1,0,0),n))*-1
        face(p,'shadow',c+n*.0009+ring[:,:1]*A((1,0,0))+ring[:,2:]*up,n)
    if v=='c' and d.lod<2:
        # Slim cone: small blister for the camera housing on each flank.
        pass


# --- sidepods ------------------------------------------------------------------------------------------------------
TAIL=[(.128,.372),(.142,.345),(.150,.315),(.150,.285),(.144,.258),(.130,.240),(.118,.232)]


def pod_net(rows,tail_=None):
    return net([(y,SEAM.pod(y,pts,reach)) for y,reach,pts in rows])


PODS={
 # Downwash: undercut below a long shelf, roof that runs down to the floor in front of the rear tyre.
 'a':[(2.42,.045,[(.385,.640),(.555,.640),(.735,.632,2.6),(.752,.555),(.722,.468,2.2,.05),(.52,.452,1,.05),(.285,.450,1,.05)]),
      (2.30,.05,[(.39,.652),(.565,.652),(.748,.642,2.2),(.770,.55),(.730,.440,1.6,.02),(.52,.395,1,.02),(.300,.375,1,.02)]),
      (2.05,.055,[(.39,.655),(.57,.650),(.752,.622,1.7),(.778,.52),(.715,.375),(.50,.270),(.340,.235)]),
      (1.70,.055,[(.38,.636),(.56,.612),(.738,.558,1.4),(.775,.440),(.705,.290),(.515,.175),(.440,.09)]),
      (1.30,.055,[(.365,.590),(.525,.535),(.692,.448,1.2),(.742,.330),(.695,.205),(.575,.125),(.555,.09)]),
      (.92,.05,[(.315,.515),(.455,.425),(.612,.322),(.672,.225),(.650,.145),(.600,.100),(.592,.08)]),
      (.58,.045,[(.245,.440),(.340,.340),(.465,.235),(.535,.165),(.535,.120),(.518,.098),(.512,.08)]),
      (.25,.04,[(.185,.385),(.235,.320),(.290,.250),(.318,.205),(.318,.175),(.308,.160),(.300,.15)]),
      (YT,.03,TAIL)],
 # Inwash basin: tall square flank, a channel scooped along the roof, short tail.
 'b':[(2.36,.04,[(.365,.640),(.480,.622),(.620,.632),(.742,.640,3.2),(.752,.560),(.742,.440,2.6),(.54,.420),(.285,.415)]),
      (2.22,.045,[(.360,.636),(.475,.604),(.620,.622),(.755,.648,2.8),(.772,.55),(.752,.385,1.8),(.54,.330),(.300,.300)]),
      (1.95,.05,[(.355,.618),(.468,.560),(.612,.592),(.752,.650,2.6),(.784,.54),(.768,.300,1.4),(.60,.185),(.420,.14)]),
      (1.55,.05,[(.340,.580),(.452,.500),(.596,.545),(.736,.632,2.4),(.782,.51),(.775,.260,1.2),(.672,.130),(.610,.09)]),
      (1.15,.045,[(.305,.515),(.415,.430),(.552,.480),(.690,.575,2.2),(.748,.45),(.745,.230),(.672,.115),(.640,.08)]),
      (.78,.04,[(.250,.448),(.345,.365),(.458,.395),(.572,.468,1.8),(.640,.355),(.640,.190),(.600,.110),(.582,.08)]),
      (.46,.035,[(.190,.402),(.255,.325),(.335,.318),(.410,.345,1.4),(.460,.262),(.462,.165),(.445,.115),(.436,.09)]),
      (.18,.03,[(.150,.372),(.185,.325),(.225,.300),(.260,.285),(.280,.235),(.280,.200),(.272,.18),(.264,.165)]),
      (YT,.03,[(.128,.372),(.138,.352),(.146,.330),(.150,.310),(.150,.285),(.144,.258),(.130,.240),(.118,.232)])],
 # Minimal: upright letterbox beside the cell, everything pulled in, the floor left bare.
 'c':[(2.20,.03,[(.352,.668),(.412,.662),(.466,.640,2.6),(.476,.500),(.462,.330),(.430,.262,2.2),(.350,.250),(.262,.248)]),
      (2.08,.03,[(.355,.676),(.424,.668),(.484,.640,2.2),(.500,.490),(.486,.310),(.450,.220,1.8),(.370,.200),(.280,.196)]),
      (1.84,.035,[(.362,.672),(.440,.650),(.510,.606,1.6),(.538,.460),(.522,.290),(.480,.180,1.4),(.410,.130),(.350,.11)]),
      (1.52,.035,[(.352,.624),(.436,.585),(.516,.522,1.3),(.556,.400),(.545,.255),(.505,.155,1.2),(.468,.105),(.448,.08)]),
      (1.12,.035,[(.302,.545),(.388,.488),(.474,.415),(.522,.310),(.518,.205),(.492,.132),(.468,.100),(.456,.08)]),
      (.76,.035,[(.240,.470),(.308,.408),(.386,.330),(.436,.250),(.440,.175),(.424,.122),(.408,.098),(.400,.08)]),
      (.44,.03,[(.188,.412),(.232,.355),(.288,.290),(.328,.235),(.338,.185),(.330,.145),(.318,.120),(.312,.09)]),
      (.18,.03,[(.150,.378),(.180,.336),(.212,.292),(.236,.255),(.244,.222),(.240,.196),(.232,.18),(.226,.165)]),
      (YT,.03,[(.128,.372),(.138,.352),(.146,.330),(.150,.310),(.150,.285),(.144,.258),(.130,.240),(.118,.232)])]}
FOOT={'a':1.95,'b':1.98,'c':1.80}


def sidepod(d,v):
    p=d.part('p_sidepods_'+v)
    S=Surf(pod_net(PODS[v])); o=S.outward()
    def snap(G,us,vs):
        G=SEAM.snap(G,us,vs)
        return seat(G,us,lambda x,y:deck(x,y),y1=FOOT[v],band=.20,sink=.004,blend=.45)
    vy=lambda y,u=.3:float(S.v_of(y,u))
    if v=='a':
        panels=[dict(u=(.22,.40),v=(vy(1.52),vy(.98)),n=9,slot=.52,rise=.007,taper1=.03)]
    elif v=='b':
        panels=[dict(u=(.09,.235),v=(vy(1.72),vy(.92)),n=12,slot=.5,rise=.006),dict(u=(.30,.375),v=(vy(1.62),vy(1.10)),n=7,slot=.5,rise=.005)]
    else:
        panels=[]
    us,vs,G=gills(p,'paint',S,lod(p,35,21,12),lod(p,41,23,12),panels,snap=snap)
    front=G[0]
    # Mouth: the front edge closed along the flank of the cell.
    a,b=front[-1],front[0]
    m=lod(p,9,5,3)
    z=np.linspace(a[2],b[2],m+1)[1:-1]
    y=np.linspace(a[1],b[1],m+1)[1:-1]
    inner=np.stack((d.cell.flank(2.38,z)-.004,y,z),-1)
    ring=np.concatenate((front,inner))
    lips=np.concatenate((np.full(len(front),.013 if v!='c' else .010),np.full(len(inner),.003)))
    lips[:2]=.004; lips[len(front)-2:len(front)]=.004
    mouth(p,'paint',ring,(0,1,0),lip=lips,depth=.30,shrink=.80,fins=0 if v=='c' else 9,drop=(-.02,0,-.04))
    hem(p,'raw',G[-1],(0,.03,0))
    if d.lod<2:
        shut(p,S,[(.02,vy(2.02)),(.60,vy(2.02))],o)
        shut(p,S,[(.02,vy(.62)),(.80,vy(.62))],o)
        studs(p,S,[(k,vy(2.02)+.008) for k in (.12,.26,.42,.56)]+[(k,vy(.62)-.008) for k in (.15,.32,.5)],o)
    if v=='c':
        # The upper impact spar stands in the open, dressed as a wing that carries the mirror.
        w=Foil([(.27,2.335,.505,.27,6,.02,.15),(.45,2.325,.535,.235,4,.02,.15),(.62,2.300,.565,.200,2,.02,.15),(.735,2.270,.578,.165,0,.02,.14)],n=lod(p,16,9,5))
        w.emit(p,'paint',under='carbon',both=True)
        vane(p,'carbon',[(.735,2.285,.548),(.738,2.20,.548),(.735,2.11,.556)],[(.752,2.27,.628),(.755,2.19,.640),(.752,2.115,.634)],thick=.005)
        if d.lod<2:
            for x in (.52,.57,.62,.67): vane(p,'carbon',[(x,2.20,.572),(x+.004,2.13,.572)],[(x+.006,2.19,.61),(x+.012,2.125,.615)],thick=.0025)


# --- engine cover --------------------------------------------------------------------------------------------------
COVERS={
 # Slim spine with a blade fin and a round tailpipe shroud.
 'a':dict(rows=[(1.70,[(.300,.774,1.8),(.205,.794,1.4),(.146,.806),(.130,.880),(.134,.945),(.112,1.000,1.6),(.055,1.018),(0,1.018)]),
                (1.52,[(.268,.752),(.196,.798),(.140,.832),(.120,.885),(.124,.945),(.104,1.000,1.4),(.052,1.017),(0,1.017)]),
                (1.22,[(.222,.678),(.160,.735),(.114,.790),(.098,.850),(.096,.905),(.080,.955),(.042,.974),(0,.974)]),
                (.86,[(.176,.592),(.120,.650),(.084,.705),(.070,.755),(.064,.800),(.050,.836),(.026,.848),(0,.848)]),
                (.48,[(.132,.520),(.098,.562),(.076,.602),(.066,.638),(.058,.668),(.044,.690),(.022,.698),(0,.698)]),
                (.14,[(.106,.462),(.092,.492),(.082,.520),(.074,.545),(.062,.566),(.044,.580),(.022,.586),(0,.586)]),
                (YT,[(.084,.425),(.082,.455),(.079,.482),(.072,.508),(.060,.528),(.042,.541),(.021,.546),(0,.546)])],
           hole=(.112,.074,.934,.58,.10),fin=([(1.12,.930),(.98,.955),(.55,.905),(.16,.850),(.06,.800),(.02,.700),(0,.60)],[(1.12,.93),(.8,.80),(.4,.62),(.0,.52)]),split=0),
 # Broad shoulders: shelf at the height of the pods and an open rear exit.
 'b':dict(rows=[(1.70,[(.302,.772,1.6),(.215,.794,1.4),(.152,.806),(.140,.876),(.140,.935),(.122,.992,1.6),(.060,1.016),(0,1.016)]),
                (1.52,[(.285,.745),(.232,.790),(.176,.816),(.148,.862),(.140,.922),(.118,.984,1.4),(.058,1.012),(0,1.012)]),
                (1.22,[(.262,.692),(.224,.742),(.178,.772),(.142,.812),(.122,.868),(.098,.926),(.050,.952),(0,.952)]),
                (.86,[(.222,.612),(.200,.668),(.168,.700),(.132,.728),(.104,.768),(.078,.808),(.040,.826),(0,.826)]),
                (.48,[(.172,.528),(.166,.580),(.150,.612),(.124,.634),(.096,.656),(.068,.676),(.034,.686),(0,.686)]),
                (.14,[(.126,.464),(.130,.508),(.126,.540),(.110,.560),(.088,.574),(.060,.584),(.030,.588),(0,.588)]),
                (YT,[(.098,.425),(.108,.462),(.108,.495),(.098,.520),(.080,.537),(.054,.547),(.027,.550),(0,.550)])],
           hole=(.108,.070,.934,.36,.50),fin=([(1.0,.875),(.86,.885),(.50,.800),(.22,.735),(.12,.690),(.08,.60)],[(1.0,.86),(.7,.76),(.4,.66),(.08,.55)]),split=1,panel=(.20,.44,1.36,.82,8)),
 # Tight wrap, wide flat inlet and a stepped spine without fin.
 'c':dict(rows=[(1.70,[(.300,.774,1.8),(.215,.794,1.4),(.176,.806),(.166,.872),(.170,.930),(.150,.984,2.),(.070,1.006),(0,1.006)]),
                (1.52,[(.262,.752),(.196,.795),(.158,.828),(.148,.874),(.150,.926),(.130,.978,1.6),(.064,.998),(0,.998)]),
                (1.22,[(.206,.668),(.150,.718),(.122,.768),(.112,.822),(.110,.872),(.094,.916),(.048,.934),(0,.934)]),
                (.86,[(.158,.572),(.112,.620),(.090,.668),(.080,.716),(.074,.756),(.060,.788),(.030,.800),(0,.800)]),
                (.48,[(.118,.498),(.090,.532),(.078,.568),(.071,.602),(.064,.628),(.050,.648),(.025,.655),(0,.655)]),
                (.14,[(.098,.448),(.086,.476),(.079,.504),(.073,.530),(.062,.550),(.044,.563),(.022,.568),(0,.568)]),
                (YT,[(.082,.425),(.081,.452),(.078,.480),(.071,.505),(.059,.524),(.042,.537),(.021,.542),(0,.542)])],
           hole=(.138,.060,.932,.36,0.),fin=None,split=2,panel=(.16,.36,1.42,.70,11))}


def cover(d,v):
    p=d.part('p_cover_'+v); q=COVERS[v]
    N=net([(y,SEAM.cover(y,pts)) for y,pts in q['rows']])
    # The intake leans back over the helmet.
    N[0,:,1]+=.045*ease(N[0,:,2],.82,.95)
    S=Surf(N); o=S.outward()
    snap=lambda G,us,vs:land(SEAM.snap(G,us,vs),d.cell,YF-.16,YF-.01,.803,.840)
    vy=lambda y,u=.3:float(S.v_of(y,u))
    jobs=[]
    if 'panel' in q:
        u0,u1,ya,yb,n=q['panel']; jobs=[dict(u=(u0,u1),v=(vy(ya),vy(yb)),n=n,slot=.5,rise=.006)]
    us,vs,G=gills(p,'cover',S,lod(p,32,18,11),lod(p,38,22,12),jobs,snap=snap)
    foot=float(d.cell.deck(0,YF))+.002
    airbox(p,G[0],foot,q['hole'],lip=.013,lead=.028,depth=.16,drop=.02,split=q['split'])
    k=int(np.argmax(G[0][:,2]>foot))
    hem(p,'raw',G[0][:k+1],(-.004,-.012,-.012))
    # Annular exit round the tailpipe.
    e=G[-1]; full=np.concatenate((e,(e*A((-1,1,1)))[::-1][1:]))
    c=A((0,YT,.468))
    lipr=c+(full-c)*A((.93,1,.93)); deep=c+(full-c)*A((.86,1,.86))+A((0,.12,0))
    emit(p,'cover',np.stack((full,lipr)),out=(0,-1,0)); emit(p,'shadow',np.stack((lipr,deep)),out=(c-np.stack((lipr,deep)))[:-1,:-1],ao=np.array([[.6],[.15]]))
    face(p,'shadow',deep,(0,-1,0),ao=.15)
    if q['fin']:
        fin(p,'cover',q['fin'][0],q['fin'][1],thick=.007)
    if d.lod<2:
        t=vy(.36)
        shut(p,S,[(.03,t),(.99,t)],o)
        t=vy(1.44); shut(p,S,[(.05,t),(.99,t)],o)
        studs(p,S,[(a,vy(y)) for a in (.10,) for y in (1.3,1.0,.7,.42)],o)
        # T camera on the crown.
        z=S.point(1.,vy(1.60,1.))[2]
        strut(p,'carbon',(0,1.61,z-.01),(0,1.60,z+.070),.085,.20)
        p.box('black',(0,1.61,z+.088),(.235,.060,.040),.012)
        for s in SIDES: p.rod('glass',(s*.095,1.64,z+.088),(s*.095,1.645,z+.088),.013,steps=12)


# --- floor, its inlet vanes and the diffuser -----------------------------------------------------------------------

def under(x,y):
    """Roof of the tunnels between the keel and the outer rail."""
    x=np.abs(A(x)); roof=deck(x,y)-.013
    keel=.045+0*x
    k=ease(x,Rule([(.4,.10),(1.6,.16),(2.6,.17),(3,.20)])(y),Rule([(.4,.24),(1.6,.30),(2.6,.27),(3,.27)])(y))
    return keel*(1-k)+roof*k


# Outline of the edge from y=2.40 to YK, right-hand side: rows (y,x)
EDGES={'a':[(2.40,.752),(2.20,.778),(1.90,.790),(1.40,.797),(.98,.797),(.86,.790),(.74,.745),(.60,.690),(.50,.600),(YK,.520)],
       'b':[(2.40,.752),(2.20,.775),(1.80,.794),(1.30,.797),(.80,.797),(.66,.780),(.56,.700),(.48,.585),(YK,.520)],
       'c':[(2.40,.752),(2.22,.780),(2.00,.786),(1.60,.760),(1.30,.752),(1.05,.770),(.84,.785),(.70,.740),(.54,.630),(YK,.520)]}
LEAD=[(0,2.60),(.17,2.62),(.215,2.90),(.26,2.975),(.36,2.985),(.47,2.955),(.58,2.86),(.67,2.70),(.725,2.55),(.752,2.40)]


def floor(d,v):
    p=d.part('p_floor_'+v)
    edge=EDGES[v]
    curl={'a':.020,'b':.045,'c':.012}[v]
    lim=Rule([(y,x) for y,x in edge]+[(2.60,.70),(3.0,.5)])
    def top(x,y):
        x=np.abs(x)
        e=ease(x,lim(y)-.11,lim(y))*ease(y,.45,.8)*(1-ease(y,2.2,2.5))
        wave=1. if v!='c' else .5+.5*np.cos((y-.9)*8)
        return deck(x,y)+curl*wave*e-(.018 if v=='a' else 0)*ease(x,lim(y)-.16,lim(y)-.03)*(1-ease(x,lim(y)-.03,lim(y)))*e
    def low(x,y):
        k=ease(np.abs(x),.66,.74)*(1-ease(y,2.2,2.6))
        return np.minimum(under(x,y)*(1-k)+(top(x,y)-.010)*k,top(x,y)-.006)
    n=lod(p,54,26,12)
    right=np.concatenate((bend(LEAD,lod(p,26,14,7)),path([(x,y) for y,x in edge],n)[1:]))
    holes=[]
    if v=='a':
        # Slot that frees the edge wing.
        holes=[outline(path([(x-.045,y) for y,x in ((1.96,.788),(1.5,.796),(1.02,.797))],lod(p,14,7,3)),path([(x-.030,y) for y,x in ((1.02,.797),(1.5,.796),(1.96,.788))],lod(p,14,7,3)))]
    if v=='c':
        holes=[slot(.655+.004*i,1.62-.13*i,.085,.020,62) for i in range(5)]
    f,g=lying(top),lying(low)
    # Front half is fixed for every variant; the plate is one piece per side, joined on the centre line under the plank.
    shape=np.concatenate((right,A([(0,YK)])))
    panel(p,'carbon',shape,f,g,holes=holes,rim='raw',step=.075,hole_tone='carbon')
    # Raised strip along the edge, the only painted part of a floor.
    ys=np.linspace(2.12,.98,lod(p,40,20,8)+1); x=lim(ys)
    if v!='c':
        w=.024 if v=='a' else .016
        a=np.stack((x-w,ys,top(x-w,ys)+.0014),-1); b=np.stack((x-.002,ys,top(x-.002,ys)+.0014),-1)
        for s in SIDES: emit(p,'paint',np.stack((a,b,b-A((0,0,.004))))*A((s,1,1)),out=(.3*s,0,1))
    else:
        for y0,y1 in ((2.16,1.84),(1.12,.80)):
            yy=np.linspace(y0,y1,lod(p,14,8,4)+1); xx=lim(yy)
            a=np.stack((xx-.030,yy,top(xx-.030,yy)+.0014),-1); b=np.stack((xx-.002,yy,top(xx-.002,yy)+.0014),-1)
            for s in SIDES: emit(p,'paint',np.stack((a,b,b-A((0,0,.004))))*A((s,1,1)),out=(.3*s,0,1))
    plank(d,p)
    if v=='a':
        # Edge wing: thin blade under the slot on six brackets.
        w=Foil([(.800,1.99,.060,.030,-3,.03,.12),(.803,1.6,.056,.030,-3,.03,.12),(.803,1.0,.060,.030,-3,.03,.12)],n=4) if 0 else None
        blade=np.stack([np.interp(np.linspace(0,1,lod(p,24,12,5)+1),(0,.1,.9,1),c) for c in ((.772,.782,.782,.770),(2.04,1.98,.98,.92),(.070,.062,.062,.074))],-1)
        for s in SIDES:
            K=A((s,1,1)); a,b=blade*K,(blade+A((.018,0,-.012)))*K
            for t,o in ((0,(0,0,1)),(-.003,(0,0,-1))): emit(p,'carbon',np.stack((a,b))+A((0,0,t)),out=o)
            for q,o in ((a,(-s,0,0)),(b,(s,0,0))): emit(p,'raw',np.stack((q,q-A((0,0,.003)))),out=o)
        if d.lod<2:
            for y in np.linspace(1.86,1.08,6): vane(p,'carbon',[(.7835,y,.058),(.7855,y-.045,.058)],[(.782,y,.104),(.784,y-.045,.104)],thick=.003)
    if v=='b':
        # Scroll with vertical tabs ahead of the rear tyre.
        for i,(y,xx) in enumerate(((1.02,.765),(.90,.758),(.78,.742))):
            z=float(deck(xx,y))
            vane(p,'carbon',[(xx-.05,y+.06,z-.004),(xx-.01,y,z-.004),(xx+.018,y-.075,z)],[(xx-.045,y+.045,z+.050),(xx-.004,y-.006,z+.075),(xx+.026,y-.085,z+.070)],thick=.004)
    if v=='c':
        z=float(deck(.72,.74))
        vane(p,'carbon',[(.700,.98,z-.003),(.722,.84,z-.003),(.690,.68,z-.003)],[(.706,.95,z+.055),(.735,.83,z+.105),(.700,.665,z+.115)],thick=.005,bow=.006)
        vane(p,'carbon',[(.560,.86,z),(.590,.74,z),(.560,.60,z)],[(.565,.84,z+.05),(.597,.73,z+.085),(.566,.59,z+.09)],thick=.004)
    if d.lod<2:
        q=[(.55,1.0),(.60,1.7),(.57,2.35),(.35,2.72)]
        rivets(p,[(x,y,float(top(A([x]),A([y]))[0])) for x,y in q],(0,0,1))


def plank(d,p):
    w=.150
    ring=rounded([(-w,.30),(w,.30),(w,2.86),(.11,3.02,.05),(-.11,3.02,.05),(-w,2.86)],p)
    panel(p,'plank',ring,lying(.0455),lying(.0345),both=False,rim='plank',step=.6,round_=0)
    # Bib: leading edge of the reference plate and the stay to the cell.
    f,g=lying(lambda x,y:.064+.10*ease(y,2.75,2.55)*0+0*x),lying(.0455)
    panel(p,'carbon',rounded([(-.20,2.50),(.20,2.50),(.225,2.82,.05),(.13,3.085,.06),(-.13,3.085,.06),(-.225,2.82,.05)],p),f,g,both=False,rim='raw',step=.12)
    strut(p,'carbon',(0,2.90,.055),(0,2.86,.20),.16,.12)


def boards(d,v):
    """Vanes of the tunnel inlets: four per side, the outer one a fence that shows."""
    p=d.part('p_bargeboards_'+v)
    z=lambda x,y:float(under(x,y))+.006
    def fence(row,h0,thick=.005,mat='carbon'):
        foot=[(x,y,h0+.004*i) for i,(x,y) in enumerate(row)]
        vane(p,mat,foot,[(x,y,z(x,y)) for x,y in row],thick)
    fence([(.300,2.955),(.315,2.76),(.345,2.52),(.375,2.32)],.050)
    fence([(.405,2.955),(.435,2.76),(.480,2.52),(.515,2.32)],.048)
    if v!='c': fence([(.510,2.905),(.545,2.73),(.595,2.50),(.625,2.32)],.048)
    if v=='a':
        # Canoe: outer board rolled over the edge of the floor.
        vane(p,'carbon',[(.560,3.010,.070),(.640,2.88,.052),(.712,2.66,.050),(.748,2.42,.052),(.768,2.20,.056)],
             [(.585,2.985,.225),(.672,2.86,.250),(.744,2.66,.222),(.772,2.42,.150),(.786,2.20,.098)],thick=.006,bow=.014,other='paint',step=.035)
        vane(p,'carbon',[(.60,2.90,.165),(.675,2.72,.150),(.728,2.50,.118)],[(.640,2.90,.170),(.716,2.72,.155),(.752,2.50,.122)],thick=.004)
    elif v=='b':
        # Tall swept shield with a slot and a flick on top.
        vane(p,'carbon',[(.545,3.000,.075),(.636,2.86,.052),(.715,2.62,.050),(.752,2.36,.052),(.770,2.12,.058)],
             [(.600,2.905,.300),(.690,2.76,.292),(.752,2.58,.226),(.775,2.36,.134),(.786,2.12,.090)],thick=.006,bow=.006,other='paint',step=.035,
             holes=[slot(.30,.62,.20,.05,0),slot(.52,.56,.18,.05,0)])
        vane(p,'carbon',[(.530,2.985,.215),(.61,2.86,.245),(.68,2.70,.240)],[(.585,2.965,.225),(.668,2.84,.262),(.735,2.69,.256)],thick=.004)
    else:
        # Two short blades in cascade, the outer one with a serrated heel.
        vane(p,'carbon',[(.500,2.985,.060),(.572,2.86,.050),(.632,2.68,.050),(.668,2.48,.050)],[(.520,2.965,.215),(.598,2.84,.236),(.660,2.66,.206),(.692,2.48,.140)],thick=.006,other='paint',bow=.008)
        vane(p,'carbon',[(.612,2.885,.058),(.688,2.70,.050),(.738,2.46,.050),(.764,2.20,.054)],[(.640,2.865,.246),(.722,2.68,.222),(.764,2.46,.160),(.782,2.20,.100)],thick=.006,other='paint',bow=.010)
        if d.lod<2:
            for i in range(5):
                y=2.45-.05*i; x=.734+.0045*i
                vane(p,'carbon',[(x,y,.058),(x+.004,y-.035,.058)],[(x+.042,y-.012,.072+.002*i),(x+.046,y-.047,.072)],thick=.003)


DIFF={'a':dict(roof=[(YK,.098),(.28,.128),(.12,.180),(-.04,.240),(-.20,.296),(-.36,.338)],keel=[(YK,.046),(.2,.060),(-.05,.120),(-.36,.236)],k0=[(YK,.13),(-.36,.02)],k1=[(YK,.27),(-.36,.20)],corner=1.6,wall=.088),
      'b':dict(roof=[(YK,.090),(.26,.126),(.10,.180),(-.05,.232),(-.20,.288),(-.36,.335)],keel=[(YK,.046),(.2,.066),(-.05,.150),(-.36,.300)],k0=[(YK,.12),(-.36,.01)],k1=[(YK,.24),(-.36,.12)],corner=4.,wall=.070),
      'c':dict(roof=[(YK,.098),(.28,.116),(.12,.150),(-.02,.215),(-.18,.292),(-.36,.345)],keel=[(YK,.046),(.2,.050),(-.05,.096),(-.36,.185)],k0=[(YK,.15),(-.36,.05)],k1=[(YK,.30),(-.36,.28)],corner=1.1,wall=.110)}


def diffuser(d,v):
    p=d.part('p_diffuser_'+v); q=DIFF[v]
    R,K,k0,k1=(Rule(q[k]) for k in ('roof','keel','k0','k1'))
    ys=(YK+.012,.36,.26,.14,.02,-.12,-.24,-.33,-.36)
    W=Rule([(YK+.02,.505),(.2,.498),(0,.468),(-.36,.415)]); B=Rule([(YK+.02,.056),(.2,.050),(-.1,q['wall']*.75),(-.36,q['wall'])])
    rows=[]
    for y in ys:
        zr,zk,a,b,w=(float(f(y)) for f in (R,K,k0,k1,W))
        zr-=.010
        rows.append((y,[(0,zk),(a*.7,zk),(a,zk,1.4),(mix(a,b,.5),mix(zk,zr,.55)),(b,zr,1.4),(mix(b,w,.55),zr),(w*.97,zr,q['corner']),(w,mix(zr,B(y),.30),1.2),(w+.004,mix(zr,B(y),.7)),(w+.006,float(B(y)))]))
    S=Surf(net(rows))
    G,O=shell(p,S,.007,lod(p,34,22,11),lod(p,20,12,6),out=-1. if S.outward()<0 else 1.)
    # Top deck between the ramp and the bodywork, so that the pods always land on a skin.
    n=lod(p,20,12,6)
    yy=np.linspace(YK+.012,-.30,lod(p,14,8,4)+1); xx=np.linspace(0,1,n+1)
    T=np.stack([[ (x*(float(W(y))+.009),y,float(deck(x*float(W(y)),y))+.004) for x in xx] for y in yy])
    pair(p,'carbon',T,out=(0,0,1))
    # Its rear edge comes down to the ramp.
    e=S.at(np.linspace(0,1,160),[float(S.v_of(-.30))])[0]; k=int(e[:,0].argmax())
    low=T[-1].copy(); low[:,1]-=.004; low[:,2]=np.minimum(np.interp(low[:,0]+.012,e[:k,0],e[:k,2])-.012,low[:,2]-.004)
    pair(p,'carbon',np.stack((T[-1],low)),out=(0,-1,0))
    pair(p,'carbon',np.stack((T[:,-1],T[:,-1]-A((0,0,1))*np.interp(np.linspace(0,1,len(T)),(0,.35,1),(.02,.075,.13))[:,None])),out=(1,0,0))
    # Footplate between the wall and the tyre.
    f,g=lying(lambda x,y:B(y)+.012+0*x),lying(lambda x,y:B(y)+.005+0*x)
    foot=rounded([(.496,YK),(.524,YK),(.530,.30),(.522,.10,.03),(.478,.04,.02),(.470,.03),(.494,.20)],p)
    panel(p,'carbon',foot,f,g,rim='raw',step=.2)
    e=O[-1]
    if v=='a' and d.lod<2:
        # Lip along the roof of the exit.
        k=[i for i in range(len(e)) if e[i,2]>e[:,2].max()-.02]
        E=e[k]; 
        for s in SIDES: emit(p,'raw',np.stack((E-A((0,0,.004)),E+A((0,-.004,.014))))*A((s,1,1)),out=(0,-1,0)); emit(p,'raw',np.stack((E-A((0,0,.004)),E+A((0,-.004,.014))))*A((s,1,1)),out=(0,1,0))
    if v=='b':
        # Winglet across the top of the exit on the crash structure.
        w=Foil([(0,-.335,.352,.050,14,.08,.10),(.25,-.335,.352,.050,14,.08,.10),(.41,-.330,.348,.046,10,.08,.10)],sym=True,n=lod(p,18,10,5))
        w.emit(p,'carbon')
        for s in SIDES:
            for x in (.16,.36): strut(p,'carbon',(s*x,-.345,.318),(s*x,-.352,.350),.03,.14)
    if v=='c' and d.lod<2:
        # Vertical flicks on the outer wall in the wash of the tyre.
        for i in range(3):
            z=.16+.055*i
            ww=lambda y,o:float(W(y))+o; ya=.02-.04*i
            vane(p,'carbon',[(ww(ya,.002),ya,z),(ww(ya-.12,.012),ya-.12,z+.006),(ww(ya-.22,.018),ya-.22,z+.02)],[(ww(ya,.002),ya,z+.020),(ww(ya-.12,.022),ya-.12,z+.024),(ww(ya-.22,.034),ya-.22,z+.036)],thick=.003)


# --- front wing ----------------------------------------------------------------------------------------------------
X=.955
FRONT={
 # Loaded inboard, four full elements, neutral tips.
 'a':dict(main=[(0,4.915,.118,.21,1),(.12,4.905,.116,.21,2),(.32,4.835,.100,.205,4),(.58,4.725,.096,.20,5),(.80,4.625,.112,.19,5),(.92,4.568,.134,.18,4),(X,4.545,.158,.175,3)],
          el=[dict(chord=[(0,.165),(.45,.160),(1,.125)],pitch=[(0,11),(.4,14),(1,9)]),
              dict(chord=[(0,.165),(.35,.165),(1,.110)],pitch=[(0,17),(.35,25),(1,14)]),
              dict(chord=[(0,.120),(.30,.170),(.55,.150),(1,.085)],pitch=[(0,20),(.32,37),(1,19)],start=.10)],
          plate=[(4.600,.088,.03),(4.52,.235,.06),(4.36,.395,.05),(4.135,.420,.05),(4.075,.330,.10),(4.095,.180,.08),(4.115,.072,.03)],lean=.030,brackets=(.22,.48,.74)),
 # Flat outboard and washed out: the last two flaps stop short of the plate.
 'b':dict(main=[(0,4.930,.108,.23,0),(.12,4.918,.106,.23,1),(.32,4.845,.108,.225,3),(.58,4.730,.112,.215,4),(.80,4.628,.112,.20,4),(.92,4.570,.112,.185,2),(X,4.545,.114,.18,0)],
          el=[dict(chord=[(0,.170),(.5,.170),(1,.140)],pitch=[(0,9),(.5,13),(1,6)]),
              dict(chord=[(0,.150),(.35,.165),(1,.120)],pitch=[(0,14),(.45,24),(1,8)],end=.945),
              dict(chord=[(0,.110),(.40,.155),(.75,.130),(1,.080)],pitch=[(0,16),(.45,34),(1,10)],start=.11,end=.905)],
          plate=[(4.610,.080,.03),(4.55,.200,.05),(4.42,.350,.06),(4.20,.385,.05),(4.110,.330,.04),(4.130,.230,.03),(4.060,.200,.03),(4.075,.070,.03)],lean=.034,brackets=(.26,.52,.80),dive=True),
 # Arched mainplane, three elements, shallow flaps for low drag.
 'c':dict(main=[(0,4.900,.150,.25,-1),(.12,4.890,.146,.25,0),(.32,4.815,.112,.25,3),(.55,4.715,.090,.245,5),(.80,4.610,.098,.23,5),(.92,4.555,.116,.21,4),(X,4.535,.136,.20,3)],
          el=[dict(chord=[(0,.185),(.5,.185),(1,.150)],pitch=[(0,10),(.5,13),(1,10)]),
              dict(chord=[(0,.130),(.30,.170),(.60,.150),(1,.110)],pitch=[(0,13),(.35,25),(1,15)],start=.10)],
          plate=[(4.590,.092,.03),(4.50,.250,.10),(4.28,.375,.10),(4.110,.365,.04),(4.085,.270,.05),(4.110,.074,.03)],lean=.018,brackets=(.30,.62))}


def wings_front(d):
    wing=d.part('front_wing',(0,4.80,.14))
    plates={s:d.part('front_wing_ep_'+('l' if s<0 else 'r'),(s*X,4.60,.16),wing) for s in SIDES}
    def one(v):
        q=FRONT[v]
        p=d.part('p_frontWing_'+v,tuple(wing.centre),wing)
        main=Foil([(x,y,z,c,a,.050,.095) for x,y,z,c,a in q['main']],sym=True,n=lod(p,40,20,12))
        main.emit(p,'paint',under='carbon')
        half=Foil([(x,y,z,c,a,.050,.095) for x,y,z,c,a in q['main']],n=30)
        F=stack(half,[dict(camber=.075,thick=.085,gap=.0125,over=.016,start=.07,n=lod(p,22,11,7),**e) if 'start' not in e else dict(camber=.085,thick=.080,gap=.0125,over=.016,n=lod(p,22,11,7),**e) for e in q['el']],None,X-.004)
        for f in F[1:]: f.emit(p,'paint',under='carbon',both=True)
        F[-1].gurney(p,.007,both=True,trim=2)
        for a,b in zip(F,F[1:]):
            hi=min(b.R[-1,0],a.R[-1,0])
            for x in q['brackets']: bracket(p,a,b,min(x,hi-.03))
        # Endplate: its foot curves in to meet the mainplane.
        R=.050; zb=q['main'][-1][2]-.012; L=q['lean']
        def x(y,z):
            t=np.clip((zb+R-z)/R,0,1)
            return X+.006-R*(1-np.sqrt(np.maximum(0,1-t*t)))*.8+L*ease(y,4.55,4.08)*ease(z,.08,.36)
        for s in SIDES:
            e=d.part(f'p_frontWing_{v}_ep_{"l" if s<0 else "r"}',tuple(plates[s].centre),plates[s])
            f,g=sheet(upright(lambda y,z:s*x(y,z)),.009)
            panel(e,'paint',rounded(q['plate'],e),f,g,both=False,rim='raw',step=.035)
            if d.lod<2:
                y=np.linspace(4.56,4.12,lod(e,14,8,4)+1); z=np.full(len(y),.078)
                a=np.stack((s*x(y,z),y,z),-1); w=.030*ease(y,4.57,4.40)
                b=a+np.stack((s*w,0*w,.012*ease(y,4.40,4.12)),-1)
                for t,o in ((.002,(0,0,1)),(-.002,(0,0,-1))): emit(e,'carbon',np.stack((a,b))+A((0,0,t)),out=o)
                emit(e,'raw',np.stack((b-A((0,0,.002)),b+A((0,0,.002)))),out=(s,0,0))
            if q.get('dive'):
                w=Foil([(x(A([4.40]),A([.215]))[0]-.002,4.40,.205,.205,14,.07,.07),(X+.040,4.375,.212,.18,15,.07,.07),(X+.011+.022,4.35,.235,.14,16,.06,.07)][:2],n=5)
                k=len(e.pts); j=len(e.faces); w.emit(e,'paint',under='carbon')
                if s<0:
                    e.pts[k:]=[(-a,b,c) for a,b,c in e.pts[k:]]; e.faces[j:]=[t[::-1] for t in e.faces[j:]]
    return one


def stack(half,els,_,X_):
    from .chassis import stack as f
    return f(half,els,None,X_)


# --- rear wing -----------------------------------------------------------------------------------------------------
XR=.605
REAR={'a':dict(spoon=.055,pitch=(9,7),chord=.262,bow=.0,beam=2,cut=0.),
      'b':dict(spoon=.0,pitch=(13,12),chord=.285,bow=.0,beam=2,cut=0.,deep=1),
      'c':dict(spoon=.044,pitch=(4,1),chord=.225,bow=.012,beam=1,cut=.35)}
FLAPC,FLAPA,HINGE=.150,38.,.93


def wings_rear(d):
    y0,z0=-.290,.823                       # leading edge of the box
    te=(-.565,.853)                        # fixed trailing edge of every mainplane at the centre
    fy,fz=te[0]+.018,te[1]+.016            # leading edge of the flap
    a=np.radians(FLAPA)
    pivot=(0,fy-FLAPC*HINGE*np.cos(a),fz+FLAPC*HINGE*np.sin(a))
    hinge=d.part('rear_flap',pivot)
    d.mounts['rear']={'node':'rear_flap','axis':'x','sign':1,'chordM':FLAPC,'pivotFraction':HINGE}
    R=.092
    angles=[]
    def one(v):
        q=REAR[v]
        p=d.part('p_rearWing_'+v); fl=d.part(f'p_rearWing_{v}_flap',pivot,hinge)
        rows=[]
        for x in (0,.14,.28,.40,.50,XR-R+.012):
            u=x/XR
            pitch=mix(q['pitch'][0],q['pitch'][1],ease(u,.2,.9))
            c=q['chord']*(1-.10*ease(u,.3,.95)*(1 if v!='b' else 0))
            dz=-q['spoon']*(1-ease(u,.15,.85))+q['bow']*ease(u,.5,1)
            ang=np.radians(pitch)
            # Every mainplane ends on the same line, so the slot of the flap never changes.
            rows.append((x,te[0]+c*np.cos(ang),te[1]-c*np.sin(ang)+dz*0,c,pitch-(np.degrees(dz/c) if 1 else 0),.085,.115))
        rows=[(x,te[0]+c*np.cos(np.radians(t)),te[1]-c*np.sin(np.radians(t)),c,t,k,h) for x,_,_,c,t,k,h in rows]
        rows[-1]=(*rows[-1][:6],.045); rows[-2]=(*rows[-2][:6],.095)
        main=Foil(rows,sym=True,n=lod(p,40,22,11)); main.emit(p,'paint',under='paint')
        cut=q['cut']
        fr=[(x,fy,fz,FLAPC*(1-cut*ease(x,.38,.52)),FLAPA,.070,.085) for x in (0,.15,.30,.40,.46,XR-R+.004)]
        fr=[(x,pivot[1]+(y-pivot[1])*(c/FLAPC),pivot[2]+(z-pivot[2])*(c/FLAPC),c,t,k,h) for x,y,z,c,t,k,h in fr] if 0 else fr
        flap=Foil(fr,sym=True,n=lod(p,40,22,11)); flap.emit(fl,'paint',under='paint')
        if not cut: flap.gurney(fl,.010)
        calibrate_flap(d,main,flap,pivot,XR-R-.02,angles,v)
        # Shoulder and endplate: one lofted sheet that leaves the wing and turns down into the plate.
        sec=main.at_x; xj=XR-R+.004
        top=[sec(xj,f,1) for f in (0,.12,.35,.6,.85)]+[flap.at_x(xj,f,1) for f in (.30,.62,1.)]
        prof=A([(q_[1],q_[2]-.0045) for q_ in top]); prof[0,1]=top[0][2]
        def row(x,dz,lead,trail,flat):
            """Chord line at lateral x: the wing's own section fading into a straight plate edge."""
            t=(prof[:,0]-prof[0,0])/(prof[-1,0]-prof[0,0])
            y=lead+(trail-lead)*t
            z=mix(prof[:,1],np.full(len(t),prof[:,1].mean()),flat)+dz
            return [(x,yy,zz) for yy,zz in zip(y,z)]
        ya,yb=prof[0,0],prof[-1,0]; low_=q.get('low',.315); zm=prof[:,1].mean()
        N=[row(xj,0,ya,yb,0),row(XR-.050,.001,ya,yb,0),row(XR-.012,-.004,ya-.002,yb,.03),row(XR,-.040,ya-.008,yb-.001,.22),row(XR+.0005,-.115,ya-.024,yb+.002,.6),
           row(XR-.004,.700-zm,ya-.046,yb+.018,1),row(.560,.610-zm,ya-.074,yb+.058,1),row(.520,.520-zm,ya-.096,yb+.066,1),row(.486,.420-zm,ya-.108,yb+.034,1),row(.462,low_-zm,ya-.112,yb+.012,1)]
        P=Surf(N); us=P.us(lod(p,18,11,6)); vs=P.vs(lod(p,34,20,10))
        N0=P.normals(us,vs); sg=1. if N0[len(vs)//2,5,0]>0 else -1.
        G,O=shell(p,P,.0055,0,0,mat='paint',under='paint',us=us,vs=vs,out=sg,rims=(1,1,0,1))
        if d.lod<2:
            e=G[:,-1]; k=[i for i in range(len(vs)) if .50<e[i,2]<.86]
            for s in SIDES: p.hose('brake',[tuple((A(e[i])+A((.002,-.003,0)))*A((s,1,1))) for i in k],.0050,steps=6)
            if v=='b':
                for i in range(3):
                    pts=[P.at([.62+.10*j],[.30+.028*i])[0,0]+A((.0062,0,0)) for j in np.linspace(0,1,6)]
                    strip(p,'shadow',pts,np.tile((1.,0,.1),(6,1)),width=.007,lift=.0004)
        # Beam wing over the exhaust: one or two bent elements.
        w=[(0,-.365,.452,.150,10,.09,.10),(.16,-.360,.446,.150,12,.09,.10),(.34,-.352,.424,.145,14,.09,.10),(.53,-.345,.412,.140,14,.09,.10)]
        low=Foil([(x,y,z-(.052 if x<.1 else .035),c,t,k,h) for x,y,z,c,t,k,h in w],sym=True,n=lod(p,30,16,8))
        beam=[]
        for sgn in SIDES:
            r=[(x,y,z,c,t,k,h) for x,y,z,c,t,k,h in [(.066,-.362,.408,.150,9,.08,.10),(.20,-.358,.412,.150,12,.09,.10),(.38,-.352,.404,.145,14,.09,.10),(.483,-.345,.396,.140,13,.09,.10)]]
            f=Foil(r,n=lod(p,18,10,5)); to_side(f,sgn)
            f.emit(p,'carbon')
            if q['beam']==2:
                r2=[(x,y-c*np.cos(np.radians(t))+.014,z+c*np.sin(np.radians(t))+.012,c*.86,t+16,k,h) for x,y,z,c,t,k,h in r[:-1]+[(.499,*r[-1][1:])]]
                g=Foil(r2,n=lod(p,18,10,5)); to_side(g,sgn); g.emit(p,'carbon')
        # Swan-neck stay from the gearbox over the leading edge.
        zt=main.at_x(0.,.30,1)
        neck=[(-.10,.40),(-.150,.560),(-.185,.720),(-.235,.835),(-.300,.872),(zt[1]-.010,zt[2]+.020)]
        wide=[.105,.075,.060,.052,.050,.040]
        P=path([(y,z) for y,z in neck] and [(0,y,z) for y,z in neck],24)[:,1:]
        T=unit(np.gradient(P,axis=0)); Nn=np.stack((-T[:,1],T[:,0]),-1)
        ww=np.interp(np.linspace(0,1,len(P)),np.linspace(0,1,len(wide)),wide)[:,None]*.5
        shape=outline(P+Nn*ww,A([[zt[1]-.045,zt[2]-.012]]),(P-Nn*ww)[::-1])
        f,g=sheet(upright(0.),.011)
        for x in ((0.,) if v!='b' else (-.030,.030)):
            f,g=sheet(upright(x),.009)
            panel(p,'carbon',shape,f,g,both=False,step=.05)
        if d.lod<2:
            m=main.at_x(0.,.52,1); k=pivot
            p.rod('carbon',(0,m[1]+.05,m[2]+.004),(0,fy-.035,fz+.052),.019,.011,steps=lod(p,14,9,5))
            p.rod('steel',(0,fy-.02,fz+.040),(0,k[1]+.02,k[2]-.012),.005,steps=8)
    d._rear_done=lambda:None
    return one


def calibrate_flap(d,main,flap,pivot,half,angles,v):
    from hinges import calibrate
    def cols(F):
        out=[]
        for x,y,z,c,t,k,h in F.R.tolist():
            if x>=-1e-9: out.append((x,y,z,c*cos(t*pi/180),c*sin(t*pi/180)))
        return out
    try:
        calibrate(d,cols(main),cols(flap),(.115,.085),(.085,.070),pivot,half,None)
    except Exception as e:                    # the opening angle falls back to the rules' 85 mm
        print('  flap',v,type(e).__name__,e)
        d.mounts['rear'].setdefault('angleRad',float(np.radians(26)))
    angles.append(d.mounts['rear']['angleRad']); d.mounts['rear']['angleRad']=min(angles)
    if hasattr(d,'slot'): d.slots['rear_'+v]=d.slot


def finish(d):
    """The shared generator's round trumpets and tubes give way to the drums and faired links of these years."""
    p=wipe(d.part('suspension'))
    c=d.cell
    fl=lambda y,z,k=.012:(float(c.flank(y,z))-k,y,z)
    # Front: long upper V, low V, push rod and track rod.
    o=(.660,3.590,.545); u=(.662,3.578,.205)
    arm(p,fl(3.74,.520),o,.085,.19,flare=1.5); arm(p,fl(3.17,.548),o,.095,.17,flare=1.5)
    arm(p,fl(3.77,.300),u,.090,.17,flare=1.5); arm(p,fl(3.24,.285),u,.095,.17,flare=1.5)
    arm(p,fl(3.50,.530),(.640,3.585,.255),.062,.30,flare=1.3)
    arm(p,fl(3.735,.420),(.664,3.72,.430),.066,.22,flare=1.3)
    # Rear: faired drive shaft, two V and a pull rod.
    o=(.560,.020,.505); u=(.560,-.010,.285)
    arm(p,(.100,.330,.460),o,.085,.19,flare=1.4); arm(p,(.080,-.170,.415),o,.085,.19,flare=1.4)
    arm(p,(.110,.360,.285),u,.095,.17,flare=1.4); arm(p,(.085,-.190,.345),u,.095,.17,flare=1.4)
    arm(p,(.100,.0,.345),(.560,0,.362),.125,.34,flare=1.1)
    arm(p,(.110,.115,.290),(.545,.060,.470),.055,.30); arm(p,(.085,-.215,.360),(.560,-.150,.385),.058,.24)
    if d.lod<2:
        for y,z,w in ((3.74,.520,.062),(3.17,.548,.066),(3.77,.300,.060),(3.24,.285,.064),(3.50,.530,.044)):
            cuff(p,fl(y,z,.002),(1,0,0),(w,.026),depth=.012)
    for key in d.wheels:
        if d.lod==2:
            from .chassis import drum as closed
            q=closed(d,key)
            continue
        drum(d,key,scoop=(.060,.105) if key[-2]=='f' else (.050,.085))
        if key[-2]=='f': wake_shield(d,key,angles=(-46,30),over=.088)
