"""1989-1993: 3.5 litre atmospheric engines, stepless flat floor, no plank, no halo, narrow open cockpit.

Dimensions from docs/manager/own-car/e1976-e1994.md, section 4 (regulations and medians measured on photographs).
y=0 rear axle, y=2.885 front axle. The nose piece reaches back to y=2.46 so that the raised school can lift the
whole front bulkhead and not only the cone.
"""
from .kit import *          # noqa: F401,F403
from .chassis import *      # noqa: F401,F403
from .chassis import net, outline

WB=2.885
SPEC=dict(year=1991,supplier='goodyear',wheelbase=WB,width=2.14,front=.97,rear=.49,wingF=1.4,wingR=1.0,topR=.995,floorZ=.045,
          headAt=.5903,rimZ=.66,coaming=.632,hoop=.985,lowNose=True,form={'rearPickUp':.41},special=[])

CELL=[(y,[(0,zt+.004),(.55*wt,zt+.002),(wt*1.03,zt-.006,2.2),(wm*1.02,zt-.10,1.),(mix(wm,wl,.4)*1.02,mix(zt,zl,.5),1),(wl*1.03,zl+.08,1.),(wl*.90,zl-.004,2.2),(0,zl)])
      for y,zt,wt,wm,wl,zl in ((1.15,.500,.180,.225,.215,.050),(1.40,.610,.215,.262,.245,.048),(1.60,.644,.226,.272,.250,.048),(1.85,.650,.228,.272,.250,.048),
          (2.05,.645,.222,.264,.240,.048),(2.25,.626,.200,.246,.222,.048),(2.36,.612,.185,.232,.208,.050),(2.46,.598,.170,.217,.194,.056))]
OPENING=[(1.527,0),(1.542,.105),(1.582,.160),(1.672,.178),(1.871,.184),(2.033,.177),(2.132,.152),(2.195,.112),(2.231,.062),(2.249,0)]
YF,YT,BULK=1.47,0.,2.46
YK=.33
POD=.285                    # tail of the pods; behind it the engine is in the open
SEAM=Seam([(0,.120,.300,-62),(.25,.166,.338,-46),(.5,.206,.378,-38),(.75,.240,.415,-34),(1.0,.262,.450,-34),(1.25,.274,.486,-40),
           (1.47,.272,.520,-55),(1.75,.270,.520,-34),(2.0,.262,.500,-28)])
ZF=.050                     # top of the floor


VIEWS={'bargeboards':((.80,.85,.45),(.30,2.35,.24),1.7,0)}


def tray(d,x,y):
    return ZF if x<.68 and y<2.5 else 0.


def build(d):
    p=d.part('p_tub')
    d.cell=Tub(CELL,OPENING); d.cell.build(d,p)
    d.guide['nose']=d.cell.guide()
    d.joints['bulkhead']=[(s*q[0],q[1],q[2]) for s in SIDES for q in d.cell.S.at(np.linspace(.02,.98,14),[1.])[0].tolist()]
    SEAM.hug(d.cell,YF-.04,sink=.012)
    d.joints['seam']=[(s*q[0],q[1],q[2]) for s in SIDES for q in (SEAM.point(y).tolist() for y in np.linspace(POD+.02,1.40,14))]
    SEAM.tape(d,p,POD,YF-.12)
    windscreen(d,p)
    tail(d)
    mirrors(d)
    fw=wings_front(d)
    for v in 'abc':
        nose(d,v); sidepod(d,v); cover(d,v); boards(d,v); floor(d,v); diffuser(d,v); fw(v); rear(d,v)


def windscreen(d,p):
    """Smoked perspex deflector round the front of the opening, riveted to a painted cowl."""
    S=d.cell.S; o=S.outward()
    n=lod(p,30,16,8); t=np.linspace(-1,1,n+1)
    y=2.262-.215*np.abs(t)**2.1; x=np.sign(t)*Rule([(0,0),(.25,.075),(.55,.150),(.8,.190),(1,.208)])(np.abs(t))
    z=A([d.cell.deck(abs(a),b) for a,b in zip(x,y)])
    h=.068*(1-.82*np.abs(t)**2.4)
    foot=np.stack((x,y,z-.004),-1)
    N=np.stack((-x*.9,-(y-1.95)*1.0,0*x),-1); N/=np.maximum(.05,np.linalg.norm(N,axis=1))[:,None]
    rows=[foot+N*(.62*h*k)[:,None]+np.stack((0*h,0*h,h*k),-1) for k in (0,.35,.7,1.)]
    G=A(rows)
    emit(p,'glass',G,out=-N[None,:-1]); emit(p,'glass',G+N[None]*.003,out=N[None,:-1])
    e=G[-1]; emit(p,'black',np.stack((e-N*.001,e+A((0,0,.004)),e+N*.005)),out=(0,0,1))
    emit(p,'tub',np.stack((foot-N*.030-A((0,0,.004)),foot-N*.004+A((0,0,.012)))),out=(0,0,1))
    if d.lod<2:
        rivets(p,[tuple(q) for q in (foot-N*.012+A((0,0,.012)))[2:-2:3]],(0,0,1),both=False,r=.003)
        v=float(d.cell.v(BULK-.004)); shut(p,S,[(.02,v),(.98,v)],o,n=lod(p,40,20,2))
        studs(p,S,[(q,v-.03) for q in (.10,.28,.42)],o,r=.004)


def tail(d):
    """Engine, gearbox and rear dampers, in the open behind the pods."""
    p=d.part('Gearbox • crash structure')
    S=Surf(net([(y,[(0,z+h),(w*.8,z+h),(w*1.05,z+h*.85,1.4),(w*1.05,z-h*.9,1.6),(w*.8,z-h),(0,z-h)]) for y,w,z,h in
        ((1.17,.185,.240,.170),(.80,.170,.225,.155),(.50,.160,.225,.155),(.28,.128,.222,.140),(.10,.108,.235,.120),(-.05,.098,.245,.105),(-.16,.088,.262,.085),(-.20,.082,.265,.078))]))
    skin(p,'carbon',S,lod(p,18,11,7),lod(p,20,12,7))
    e=S.at(np.linspace(0,1,9),[1.])[0]
    face(p,'carbon',np.concatenate((e,(e*A((-1,1,1)))[::-1][1:-1])),(0,-1,0))
    if d.lod<2:
        o=S.outward()
        for y in (.30,.06): shut(p,S,[(.0001,float(S.v_of(y))),(.999,float(S.v_of(y)))],o,mat='brushed',width=.006)
        for s in SIDES:
            spring(p,(s*.050,.20,.392),(s*.062,-.10,.372))
            p.rod('brushed',(s*.095,.205,.365),(s*.030,.215,.400),.016,steps=lod(p,10,6,4))
        p.box('steel',(0,-.13,.372),(.13,.05,.045),.008)
    # Jacking point and lamp on a slim crash box.
    B=Surf(net([(y,[(0,z+h),(w,z+h,1.5),(w,z-h,1.5),(0,z-h)]) for y,w,z,h in ((-.10,.060,.285,.050),(-.25,.050,.290,.044),(-.40,.040,.297,.036),(-.445,.038,.298,.034))]))
    skin(p,'carbon',B,lod(p,12,8,5),lod(p,8,5,3))
    e=B.at(np.linspace(0,1,7),[1.])[0]
    face(p,'carbon',np.concatenate((e,(e*A((-1,1,1)))[::-1][1:-1])),(0,-1,0))
    lamp(p,(0,-.462,.298),.066,.044,rows=3,cols=5)


def mirrors(d):
    p=d.part('p_mirrors'); q=d.part('Mirrors • glass')
    y=2.12; z=.700
    for s in SIDES:
        housing(p,q,(s*.372,y,z),.165,.068,.085,skew=-s*.02,square=.62)
        strut(p,'carbon',(s*.225,y+.045,.600),(s*.345,y+.045,z-.022),.055,.16,taper=.75)


# --- nose ----------------------------------------------------------------------------------------------------------
NOSES={
 # Low and slim: the point droops into the mainplane.
 'a':dict(rows=[(2.72,.530,.170,.190,.068,.176,1.6),(2.885,.474,.148,.172,.074,.158,1.5),(3.05,.416,.128,.150,.084,.138,1.3),(3.35,.300,.092,.110,.084,.100,1.1),(3.50,.240,.076,.090,.070,.082,1.),(3.65,.176,.060,.070,.052,.062,1.)],
          tip=(3.808,.118,.036,.043,.046,.036),round=.024),
 # Flat duckbill: broad deck, thin leading edge.
 'b':dict(rows=[(2.72,.532,.190,.206,.066,.186,2.6),(2.885,.472,.182,.192,.068,.176,2.8),(3.05,.410,.170,.178,.074,.164,3.),(3.35,.296,.144,.150,.074,.140,3.),(3.50,.236,.132,.137,.062,.128,3.),(3.65,.178,.120,.124,.050,.114,2.8)],
          tip=(3.812,.110,.098,.102,.050,.094),round=.014),
 # Raised: the belly climbs from the pedals and the wing hangs from two pylons.
 'c':dict(rows=[(2.72,.594,.168,.188,.118,.150,1.8),(2.885,.578,.152,.174,.176,.128,1.8),(3.05,.546,.136,.157,.186,.114,1.6),(3.35,.448,.112,.130,.176,.096,1.4),(3.53,.378,.098,.114,.174,.086,1.3),(3.68,.318,.084,.097,.180,.074,1.2)],
          tip=(3.835,.250,.054,.062,.194,.050),round=.034)}


def nose(d,v):
    p=d.part('p_nose_'+v); q=NOSES[v]
    def sec(y,zt,wt,wm,zl,wl,k):
        h=zt-zl
        return (y,[(0,zt+.004),(.55*wt,zt+.003),(wt*1.03,zt-.004,k),(wm*1.03,zt-h*.30,1),(mix(wm,wl,.4)*1.03,zt-h*.55,1),(wl*1.04,zl+h*.16,1.2),(wl*.86,zl-.003,1.6),(0,zl)])
    N=d.cell.N
    y,zt,wt,wm,zl,wl=q['tip']; r=q['round']; zc=mix(zl,zt,.45)
    def shrink(y,f):
        t=net([sec(y,zt,wt,wm,zl,wl,1.3)]); t[...,0]*=f; t[...,2]=zc+(t[...,2]-zc)*f
        return t
    body=net([sec(*row) for row in q['rows']])
    S=Surf(np.concatenate((N[-1:],onward(N,.09)[None],body,shrink(y-r*2.2,1.03),shrink(y-r*.4,.95),shrink(y,.62),shrink(y,.0))))
    skin(p,'nose',S,lod(p,30,18,10),lod(p,48,26,12))
    o=S.outward(); deck=surf_deck(S)
    if d.lod<2:
        t=float(S.v_of(3.02,.1)); shut(p,S,[(.0001,t),(.985,t)],o)
        studs(p,S,[(.10,t-.010),(.30,t-.010),(.45,t-.010),(.10,t+.010),(.30,t+.010)],o,r=.0038)
        # Access hatch over the pedals and the pitot.
        a,b=float(S.v_of(2.78,.1)),float(S.v_of(2.56,.1))
        shut(p,S,[(.0001,a),(.15,a),(.19,mix(a,b,.2)),(.20,mix(a,b,.8)),(.16,b),(.0001,b)],o)
        z=float(deck(0,3.10))
        p.rod('steel',(0,3.10,z-.003),(0,3.115,z+.050),.0035,.0026,steps=6); p.rod('steel',(0,3.105,z+.050),(0,3.165,z+.050),.0024,.0014,steps=6)
    # Covers of the front dampers.
    if v=='a':  blister(p,'nose',deck,(.066,2.70),.27,.070,.020)
    if v=='b':  blister(p,'nose',deck,(0,2.73),.26,.085,.030,both=False)
    if v=='c':
        blister(p,'nose',deck,(.078,2.66),.30,.075,.026)
        # Pylons: thick aerofoil plates that lean out to the mainplane.
        low=lambda y:float(S.at([.92],[float(S.v_of(y,.5))])[0,0,2])
        n=lod(p,12,8,5); f=.5-.5*np.cos(np.linspace(0,np.pi,n+1)); h=half_thick(f)
        sec_=np.concatenate((np.stack((f,h),-1),np.stack((f,-h),-1)[::-1][1:]))
        rows=[]
        for t in np.linspace(0,1,lod(p,7,4,2)+1):
            c=mix(.200,.215,t*t); yl=mix(3.765,3.735,t); z0=mix(.076,0,t)
            x=mix(.082,.066,ease(t,0,1))
            y_=yl-sec_[:,0]*c
            zz=mix(np.full(len(y_),.080),A([low(k)+.014 for k in y_]),t)
            rows.append(np.stack((x+sec_[:,1]*.070*c/.2,y_,zz),-1))
        for s in SIDES:
            with weld(p): emit(p,'nose',A(rows)*A((s,1,1)),centre=(A(rows).mean(1)*A((s,1,1)))[:-1,None])


# --- sidepods ------------------------------------------------------------------------------------------------------
PODS={
 # Coke bottle: barrel flanks, oval mouth set at a slant, long waist.
 'a':[(1.91,.05,[(.330,.436),(.440,.440),(.560,.424,1.4,-.05),(.632,.325,1,-.12),(.612,.175,1.2,-.12),(.480,.106,1.2,-.06),(.300,.100)]),
      (1.76,.05,[(.345,.440),(.460,.436),(.590,.400,1.2,-.04),(.660,.275,1,-.10),(.644,.125,1,-.09),(.625,.066,1,-.05),(.610,.046)]),
      (1.40,.06,[(.355,.452),(.480,.436),(.620,.385),(.698,.255),(.700,.130),(.692,.068),(.688,.046)]),
      (1.05,.06,[(.330,.430),(.445,.405),(.570,.345),(.650,.230),(.660,.125),(.656,.068),(.652,.046)]),
      (.75,.055,[(.292,.400),(.375,.370),(.465,.310),(.535,.210),(.550,.120),(.548,.068),(.546,.046)]),
      (.48,.045,[(.238,.366),(.292,.340),(.350,.288),(.402,.205),(.418,.122),(.418,.070),(.416,.046)]),
      (POD,.03,[(.196,.338),(.228,.322),(.268,.280),(.304,.208),(.316,.128),(.316,.074),(.314,.046)])],
 # High shoulders and tall narrow mouths beside the cell; the flank barrels out behind them.
 'b':[(1.87,.03,[(.300,.520),(.380,.518),(.450,.500,2.),(.474,.400),(.476,.220),(.452,.102,2.),(.390,.090),(.300,.092)][:7]),
      (1.72,.035,[(.315,.522),(.410,.512),(.505,.478,1.4),(.556,.360),(.562,.200),(.550,.080),(.540,.046)]),
      (1.40,.04,[(.335,.505),(.455,.482),(.590,.422),(.672,.300),(.690,.170),(.684,.076),(.680,.046)]),
      (1.05,.05,[(.325,.450),(.435,.424),(.560,.365),(.648,.255),(.668,.145),(.664,.072),(.660,.046)]),
      (.75,.05,[(.290,.404),(.370,.376),(.460,.318),(.534,.222),(.552,.130),(.550,.070),(.548,.046)]),
      (.48,.045,[(.238,.366),(.290,.342),(.346,.292),(.398,.212),(.414,.126),(.414,.070),(.412,.046)]),
      (POD,.03,[(.196,.338),(.228,.322),(.268,.280),(.304,.208),(.316,.128),(.316,.074),(.314,.046)])],
 # Raised pod: vertical mouth, belly clear of the floor and a core that carries it.
 'c':[(1.86,.03,[(.320,.540),(.440,.545),(.565,.530,1.8),(.608,.440),(.604,.290),(.575,.196,1.8),(.440,.180),(.300,.180)][:7]),
      (1.70,.035,[(.325,.545),(.455,.540),(.590,.510,1.5),(.650,.405),(.640,.262),(.560,.172,1.4),(.400,.140)]),
      (1.40,.04,[(.335,.525),(.465,.505),(.600,.450,1.2),(.682,.340),(.672,.222),(.560,.152,1.2),(.395,.080)]),
      (1.05,.05,[(.320,.452),(.430,.425),(.545,.365),(.626,.275),(.622,.192),(.520,.140),(.400,.070)]),
      (.75,.05,[(.286,.402),(.362,.372),(.446,.318),(.508,.244),(.508,.180),(.440,.128),(.370,.066)]),
      (.48,.045,[(.236,.364),(.284,.340),(.334,.294),(.376,.228),(.380,.168),(.352,.115),(.328,.060)]),
      (POD,.03,[(.196,.338),(.228,.322),(.264,.284),(.294,.226),(.302,.160),(.298,.100),(.292,.050)])]}


def sidepod(d,v):
    p=d.part('p_sidepods_'+v)
    S=Surf(net([(y,SEAM.pod(y,pts,reach)) for y,reach,pts in PODS[v]])); o=S.outward()
    snap=lambda G,us,vs:seat(SEAM.snap(G,us,vs),us,lambda x,y:ZF,y1=1.72,band=.10,sink=.004,blend=.14)
    vy=lambda y,u=.4:float(S.v_of(y,u))
    # b breathes through a side window ahead of the tyre, c through louvres on the shoulder.
    panels=[]
    if v=='c': panels=[dict(u=(.30,.42),v=(vy(1.02),vy(.66)),n=6,slot=.5,rise=.006)]
    if v=='b': panels=[dict(u=(.52,.66),v=(vy(1.12),vy(.70)),n=7,slot=.55,rise=.007)]
    us,vs,G=gills(p,'paint',S,lod(p,40,23,12),lod(p,44,25,12),panels,snap=snap)
    f=G[0]; a,b=f[-1],f[0]
    m=lod(p,9,5,3); t=np.linspace(0,1,m+1)[1:-1]
    z=mix(a[2],b[2],t); y=mix(a[1],b[1],t)
    inner=np.stack((A([float(d.cell.flank(yy,zz)) for yy,zz in zip(y,z)])-.004,y,z),-1)
    ring=np.concatenate((f,inner))
    lips=np.concatenate((np.full(len(f),.012),np.full(len(inner),.003))); lips[:2]=.004; lips[len(f)-2:len(f)]=.004
    mouth(p,'paint',ring,(0,1,0),lip=lips,depth=.26,shrink=.80,fins=0,drop=(0,0,-.055))
    # Open tail: warm air leaves round the gearbox.
    e=G[-1]; q=np.linspace(0,1,lod(p,7,4,3)+1)[1:-1]
    side=np.stack((np.full(len(q),.150),np.full(len(q),e[0,1]),mix(e[-1,2],e[0,2],q)),-1)
    mouth(p,'paint',np.concatenate((e,side)),(0,-1,0),lip=.004,depth=.20,shrink=.9,core='mesh')
    if d.lod<2:
        for yy in (1.52,.62): shut(p,S,[(.13 if yy>1 else .02,vy(yy)),(.90,vy(yy))],o)
        studs(p,S,[(k,vy(1.52)+.008) for k in (.14,.32,.5,.68,.84)]+[(k,vy(.62)-.008) for k in (.16,.36,.56,.76)],o)
    if v=='c':
        # Struts that carry the raised belly.
        for yy,x in ((1.55,.56),(1.15,.55)):
            zz=float(S.at([.80],[vy(yy)])[0,0,2])
            strut(p,'carbon',(x,yy,ZF-.002),(x,yy,.185),.13,.075)
            strut(p,'carbon',(-x,yy,ZF-.002),(-x,yy,.185),.13,.075)


# --- engine cover --------------------------------------------------------------------------------------------------
COVERS={
 # Snorkel wrapped tight on the trumpets.
 'a':[(YF,[(.262,.572),(.222,.622,1.4),(.146,.655),(.101,.790),(.094,.895),(.082,.962,1.6),(.040,.986),(0,.986)]),
      (1.25,[(.252,.560),(.192,.630),(.130,.712),(.096,.800),(.087,.872),(.070,.930),(.036,.950),(0,.950)]),
      (1.0,[(.236,.520),(.176,.582),(.124,.660),(.094,.738),(.083,.803),(.064,.862),(.034,.884),(0,.884)]),
      (.75,[(.210,.476),(.158,.528),(.114,.594),(.092,.655),(.081,.707),(.062,.750),(.032,.767),(0,.767)]),
      (.5,[(.178,.430),(.138,.474),(.106,.525),(.090,.571),(.079,.610),(.060,.642),(.032,.657),(0,.657)]),
      (.25,[(.142,.384),(.116,.420),(.096,.456),(.083,.487),(.072,.514),(.055,.538),(.030,.549),(0,.549)]),
      (YT,[(.106,.334),(.095,.360),(.085,.386),(.075,.406),(.064,.423),(.050,.436),(.028,.442),(0,.442)])],
 # Low deck behind the headrest, two ear intakes and the hoop left bare.
 'b':[(YF,[(.262,.572),(.226,.620,1.4),(.170,.668,1.3),(.140,.705,1.4),(.105,.716),(.070,.718),(.035,.718),(0,.718)]),
      (1.25,[(.254,.556),(.216,.606),(.172,.646),(.136,.676),(.100,.692),(.066,.698),(.033,.700),(0,.700)]),
      (1.0,[(.242,.520),(.206,.570),(.166,.612),(.130,.645),(.096,.665),(.064,.675),(.032,.680),(0,.680)]),
      (.75,[(.220,.478),(.184,.526),(.146,.568),(.114,.603),(.088,.628),(.060,.645),(.030,.652),(0,.652)]),
      (.5,[(.184,.430),(.150,.473),(.120,.513),(.098,.547),(.080,.574),(.058,.594),(.030,.602),(0,.602)]),
      (.25,[(.144,.383),(.120,.417),(.100,.450),(.086,.478),(.074,.502),(.056,.522),(.030,.531),(0,.531)]),
      (YT,[(.106,.334),(.095,.360),(.085,.386),(.075,.406),(.064,.423),(.050,.436),(.028,.442),(0,.442)])],
 # Long engine: full shoulders, broad ridge that stays high to the gearbox.
 'c':[(YF,[(.262,.572),(.224,.622,1.4),(.156,.655),(.122,.780),(.116,.885),(.102,.955,1.8),(.050,.976),(0,.976)]),
      (1.25,[(.262,.572),(.226,.660),(.172,.745),(.132,.820),(.114,.884),(.090,.934),(.046,.952),(0,.952)]),
      (1.0,[(.252,.545),(.222,.628),(.176,.702),(.138,.770),(.114,.830),(.086,.882),(.044,.902),(0,.902)]),
      (.75,[(.226,.500),(.200,.572),(.162,.640),(.130,.698),(.108,.752),(.080,.800),(.040,.820),(0,.820)]),
      (.5,[(.190,.450),(.166,.508),(.136,.562),(.112,.610),(.094,.654),(.070,.692),(.036,.710),(0,.710)]),
      (.25,[(.148,.392),(.128,.436),(.108,.480),(.092,.518),(.079,.552),(.060,.582),(.031,.596),(0,.596)]),
      (YT,[(.108,.336),(.098,.364),(.088,.392),(.078,.416),(.067,.437),(.052,.453),(.028,.460),(0,.460)])]}


def cover(d,v):
    p=d.part('p_cover_'+v)
    N=net([(y,SEAM.cover(y,pts)) for y,pts in COVERS[v]])
    if v!='b': N[0,:,1]+=.050*ease(N[0,:,2],.70,.95)
    S=Surf(N); o=S.outward()
    zd=float(d.cell.deck(0,YF))+.002
    snap=lambda G,us,vs:land(SEAM.snap(G,us,vs),d.cell,YF-.10,YF-.01,.655,.700)
    vy=lambda y,u=.3:float(S.v_of(y,u))
    jobs=[dict(u=(.16,.36),v=(vy(1.05),vy(.62)),n=7,slot=.5,rise=.006)] if v=='c' else []
    us,vs,G=gills(p,'cover',S,lod(p,32,19,11),lod(p,42,30,14),jobs,snap=snap)
    if v=='b':
        e=G[0]; k=int(np.argmax(e[:,2]>zd))
        e=e[max(k-1,0):]
        face(p,'cover',np.concatenate((e,(e*A((-1,1,1)))[::-1][1:])),(0,1,0))
        ears(d,p)
    else:
        airbox(p,G[0],zd,(.080,.047,.938,.55,.25) if v=='a' else (.098,.050,.928,.36,.15),lip=.011,lead=.030,depth=.12,drop=.045)
    # Tail of the cover round the top of the gearbox, and the free edge behind the pods.
    e=G[-1]; full=np.concatenate((e,(e*A((-1,1,1)))[::-1][1:])); c=A((0,YT,.36))
    lip_=c+(full-c)*A((.92,1,.92)); deep=lip_+A((0,.16,0))
    emit(p,'cover',np.stack((full,lip_)),out=(0,-1,0)); emit(p,'shadow',np.stack((lip_,deep)),out=(c-lip_)[None,:-1],ao=np.array([[.6],[.15]]))
    face(p,'shadow',deep,(0,-1,0),ao=.12)
    free=np.stack([SEAM.point(y) for y in np.linspace(YT,POD+.03,lod(p,10,6,3))])
    hem(p,'raw',free,(-.020,0,.004))
    if d.lod<2:
        for y in (1.34,.38):
            t=vy(y); shut(p,S,[(.04,t),(.99,t)],o)
        studs(p,S,[(a,vy(y)) for a in (.09,) for y in (1.25,1.0,.75,.52)],o)


def ears(d,p):
    """Twin intakes beside the headrest and the exposed roll hoop."""
    n=lod(p,24,14,8)
    st=[((.196,1.500,.668),.054,.070),((.198,1.42,.668),.058,.074),((.186,1.22,.645),.056,.066),((.150,.98,.606),.044,.046),((.112,.74,.555),.026,.026)]
    R=[oval(c,w,h,n,.62) for c,w,h in st]
    # The mouth leans back at the top.
    R=A(R); R[0,:,1]-=.10*(R[0,:,2]-.60)
    G=tube(p,'cover',R,lod(p,16,9,5))
    mouth(p,'cover',G[0,:-1],(0,1,0),lip=.007,depth=.05,shrink=.86,core='mesh')
    hoop(p,'steel',[(-.150,1.455,.64),(-.142,1.452,.78),(-.105,1.450,.905),(0,1.450,.945),(.105,1.450,.905),(.142,1.452,.78),(.150,1.455,.64)],.0165,n=lod(p,30,16,8),steps=lod(p,12,8,5))
    for s in SIDES: hoop(p,'steel',[(s*.085,1.445,.915),(s*.080,1.25,.80),(s*.072,1.04,.665)],.0115,steps=lod(p,10,7,4))
    q=d.part('p_cover_b')
    q.box('black',(0,1.462,.800),(.170,.030,.120),.012)
    f,g=sheet(lambda s:np.stack((s[:,0],1.450+.02*(s[:,1]-.72),s[:,1]),-1),.006)
    panel(p,'cover',rounded([(-.138,.700),(.138,.700),(.128,.780,.02),(.085,.868,.03),(-.085,.868,.03),(-.128,.780,.02)],p),f,g,both=False,rim='raw')


# --- flow conditioners ---------------------------------------------------------------------------------------------

def boards(d,v):
    p=d.part('p_bargeboards_'+v)
    if v=='a':
        # Until 1992 there was nothing here: only the stays that hold the tongue of the floor.
        for s in SIDES:
            p.rod('carbon',(s*.150,2.500,.050),(s*.140,2.470,.090),.007,.007,steps=lod(p,10,7,4),oval=.5,hint=(0,1,0))
            p.rod('steel',(s*.150,2.500,.050),(s*.150,2.500,.056),.010,steps=lod(p,10,6,4))
        vane(p,'carbon',[(.243,2.46,ZF-.002),(.252,2.36,ZF-.002),(.262,2.25,ZF-.002)],[(.247,2.45,.072),(.257,2.36,.084),(.268,2.25,.084)],thick=.004)
    if v=='b':
        # Short turning vane under the arms of the suspension.
        vane(p,'carbon',[(.300,2.780,.110),(.322,2.66,.092),(.362,2.55,.090),(.420,2.45,.095)],[(.300,2.765,.262),(.322,2.65,.272),(.362,2.54,.270),(.416,2.45,.245)],thick=.007,other='paint',bow=-.012)
        for y,x,z in ((2.70,.312,.205),(2.52,.374,.175)):
            strut(p,'carbon',(.135,y-.01,z+.04),(x,y,z),.045,.20); strut(p,'carbon',(-.135,y-.01,z+.04),(-x,y,z),.045,.20)
    if v=='c':
        # The first true bargeboard: one tall curved plate from the pedals to the mouth of the pod.
        vane(p,'carbon',[(.318,2.462,ZF-.002),(.330,2.30,ZF-.002),(.385,2.12,ZF-.002),(.480,1.99,ZF-.002),(.575,1.92,ZF-.002)],
             [(.322,2.430,.360),(.336,2.30,.432),(.392,2.12,.440),(.484,1.995,.392),(.570,1.93,.300)],thick=.008,other='paint',bow=-.018,step=.035)
        if d.lod<2:
            for s in SIDES:
                for a,b in (((s*.225,2.40,.40),(s*.324,2.385,.385)),((s*.245,2.13,.36),(s*.372,2.15,.36))): p.rod('carbon',a,b,.006,steps=8)
                p.box('brushed',(s*.340,2.27,ZF+.004),(.030,.06,.010),.002)


# --- floor and diffuser --------------------------------------------------------------------------------------------
LEAD=[(0,2.585),(.150,2.575),(.232,2.505),(.252,2.38),(.262,2.26),(.300,2.165),(.400,2.065),(.540,1.975),(.655,1.905),(.700,1.830)]
EDGES={'a':[(1.830,.700),(1.40,.702),(.90,.702),(.66,.690),(.50,.640),(YK,.600)],
       'b':[(1.830,.700),(1.40,.702),(.80,.702),(.735,.690),(.690,.630),(.60,.602),(YK,.600)],
       'c':[(1.830,.700),(1.55,.690),(1.20,.672),(.90,.690),(.72,.698),(.58,.668),(.46,.618),(YK,.600)]}


def floor(d,v):
    p=d.part('p_floor_'+v); E=EDGES[v]
    n=lod(p,40,20,10)
    lead=LEAD if v!='b' else LEAD[:6]+[(.420,2.090),(.560,2.020),(.668,1.950),(.700,1.830)]
    right=np.concatenate((path(lead,lod(p,30,16,8)),path([(x,y) for y,x in E],n)[1:]))
    lim=Rule([(y,x) for y,x in E]+[(2.1,.40),(2.6,.2)])
    curl=lambda x,y:(.022 if v=='c' else 0)*ease(np.abs(x),lim(y)-.05,lim(y)+.002)*(1-ease(y,1.0,1.5))
    f,g=lying(lambda x,y:ZF+curl(x,y)+0*x),lying(lambda x,y:.040+curl(x,y)+0*x)
    panel(p,'carbon',np.concatenate((right,A([(0,YK)]))),f,g,rim='raw',step=.16)
    if d.lod<2:
        rivets(p,[(x,y,ZF) for x,y in ((.23,2.44),(.26,2.22),(.42,2.02),(.57,.60),(.57,.42))],(0,0,1))
    if v=='a':
        vane(p,'carbon',[(.655,.70,ZF-.002),(.640,.56,ZF-.002),(.602,.40,ZF-.002)],[(.655,.69,.062),(.642,.56,.100),(.604,.40,.110)],thick=.005)
    if v=='b':
        # Upright lip that seals the last 400 mm, and the plate ahead of the tyre.
        vane(p,'carbon',[(.698,1.16,ZF-.002),(.700,.95,ZF-.002),(.698,.76,ZF-.002)],[(.700,1.15,.055),(.703,.95,.078),(.701,.76,.080)],thick=.005)
        vane(p,'carbon',[(.690,.745,ZF-.002),(.630,.690,ZF-.002),(.592,.600,ZF-.002),(.588,.42,ZF-.002)],[(.690,.742,.150),(.628,.686,.180),(.590,.600,.185),(.588,.42,.120)],thick=.006)
    if v=='c':
        # Turning flick: rises from the floor and throws the wake over the tyre.
        w=Foil([(.560,.720,.058,.22,10,.06,.05),(.630,.705,.070,.20,16,.08,.05),(.700,.690,.082,.17,20,.08,.05)],n=lod(p,10,6,4)); w.emit(p,'carbon',both=True)
        vane(p,'carbon',[(.702,.735,ZF-.002),(.704,.60,ZF+.004),(.700,.50,.060)],[(.702,.715,.100),(.706,.60,.150),(.702,.50,.165)],thick=.006)


#            centre roof, side roof (y,z), half width of the centre, strakes, height of the outer wall
DIFF={'a':dict(c=[(YK,.054),(.18,.090),(-.05,.190),(-.30,.285),(-.45,.322)],s=[(YK,.054),(.12,.082),(-.10,.150),(-.45,.252)],w=.130,strakes=(.31,),end=-.45,arch=0,lip=.012),
      'b':dict(c=[(YK,.054),(.14,.100),(-.08,.200),(-.30,.270),(-.47,.298)],s=[(YK,.054),(.10,.090),(-.10,.165),(-.47,.276)],w=.150,strakes=(.33,),end=-.47,arch=.150,lip=0),
      'c':dict(c=[(YK,.054),(.20,.092),(-.02,.200),(-.28,.300),(-.44,.336)],s=[(YK,.054),(.12,.090),(-.12,.180),(-.44,.286)],w=.120,strakes=(.245,.37),end=-.44,arch=.03,lip=.015)}


def diffuser(d,v):
    p=d.part('p_diffuser_'+v); q=DIFF[v]
    C,R=Rule(q['c']),Rule(q['s']); w0=q['w']; end=q['end']
    W=Rule([(YK+.01,.600),(.22,.560),(.10,.505),(-.05,.492),(end,.490)])
    ys=np.concatenate(([YK+.012],np.linspace(.27,end+.05,6),[end]))
    side=lambda x,y:R(y)-q['arch']*ease(-y,-.25,-end)*ease(x,.30,W(y))**1.5
    # Side tunnels.
    rows=[]
    for y in ys:
        w=float(W(y)); zr=float(R(y)); z=lambda x:float(side(A([x]),y)[0])
        rows.append((y,[(w0,.045),(w0,mix(.045,zr,.6)),(w0+.004,zr,2.4),(mix(w0,w,.30),z(mix(w0,w,.3))),(mix(w0,w,.68),z(mix(w0,w,.68))),(w-.006,z(w-.01),2.2),(w,mix(.050,z(w),.5)),(w+.002,.047)]))
    S=Surf(net(rows)); shell(p,S,.006,lod(p,26,17,9),lod(p,18,11,6),out=1. if S.outward()>0 else -1.)
    # Centre tunnel.
    rows=[(y,[(0,float(C(y))),(w0*.6,float(C(y))),(w0-.006,float(C(y)),2.4),(w0-.004,mix(.045,float(C(y)),.5)),(w0-.004,.045)]) for y in ys]
    T=Surf(net(rows)); shell(p,T,.006,lod(p,14,9,5),lod(p,18,11,6),out=1. if T.outward()>0 else -1.)
    if q['lip'] and d.lod<2:
        h=q['lip']
        for a,b,z in ((0,w0,C),(w0+.01,.482,None)):
            x=np.linspace(a,b,7); zz=np.full(7,float(C(end))) if z is not None else side(x,end)
            g=np.stack((x,np.full(7,end),zz+.004),-1); k=g+A((0,-.004,h))
            for s in SIDES:
                emit(p,'raw',np.stack((g,k))*A((s,1,1)),out=(0,-1,0)); emit(p,'raw',np.stack((g,k))*A((s,1,1)),out=(0,1,0))
    # Strakes, straight in a and bent outwards in the others.
    for x in q['strakes']:
        y=np.linspace(.20,end+.012,5); xx=x+(0 if v=='a' else .030)*ease(-y,-.2,-end)
        top=side(xx,y)-.001
        vane(p,'carbon',np.stack((xx,y,hem_up(.046,top,(.20-y)/(.20-end))),-1),np.stack((xx,y,top),-1),thick=.005)
    # Exhausts: over the ramp in a, out through the ends of it in b, blown into the roof in c.
    burnt=lambda P,r=.0425:[tailpipe(p,'burnt',None,None,r,bend_=[(s*x,y,z) for x,y,z in P],wall=.003,steps=lod(p,20,13,8)) for s in SIDES]
    if v=='a': burnt([(.115,.33,.215),(.165,.22,.217),(.200,.12,.227),(.226,-.04,.246),(.232,-.17,.262)])
    if v=='b': burnt([(.115,.33,.210),(.165,.24,.206),(.215,.16,.200),(.250,.00,.195),(.262,-.12,.216),(.268,-.30,.262)],.040)
    if v=='c': burnt([(.112,.33,.245),(.160,.26,.240),(.180,.20,.232),(.190,.10,.180),(.196,.045,.140)])


# --- front wing ----------------------------------------------------------------------------------------------------
X=.662
LE=3.785
FRONT={
 # Straight plane under the nose and one full flap.
 'a':dict(main=[(0,LE,.074,.284,3),(.13,LE,.074,.284,3),(.40,LE-.004,.075,.280,4),(X,LE-.010,.077,.272,4)],
          el=[dict(start=.150,chord=[(0,.186),(1,.176)],pitch=[(0,20),(.6,22),(1,20)])],
          plate=[(3.785,.050,.02),(3.785,.196,.05),(3.60,.236,.10),(3.300,.300,.03),(3.290,.050,.02)],brackets=(.34,.54)),
 # Two flaps, the last one curling up into a fence beside the tyre.
 'b':dict(main=[(0,LE,.074,.284,3),(.13,LE,.074,.284,4),(.40,LE-.006,.074,.270,6),(X,LE-.012,.075,.255,6)],
          el=[dict(start=.160,chord=[(0,.150),(.45,.170),(1,.165)],pitch=[(0,16),(.5,22),(1,22)]),
              dict(start=.215,chord=[(0,.050),(.40,.080),(.60,.140),(1,.150)],pitch=[(0,24),(.5,36),(1,38)])],
          plate=[(3.785,.050,.02),(3.780,.170,.04),(3.575,.180,.05),(3.525,.300,.05),(3.290,.312,.03),(3.285,.050,.02)],brackets=(.42,.58),fence=True,x=.640),
 # Gull: rises beside the nose and falls away to the plates.
 'c':dict(main=[(0,LE-.010,.082,.284,2),(.10,LE-.010,.086,.284,2),(.20,LE-.022,.140,.280,3),(.30,LE-.040,.160,.272,4),(.45,LE-.062,.128,.262,5),(X,LE-.090,.074,.246,5)],
          el=[dict(start=.170,chord=[(0,.120),(.45,.185),(1,.165)],pitch=[(0,14),(.5,20),(1,18)])],
          plate=[(3.720,.050,.03),(3.690,.200,.12),(3.560,.285,.10),(3.420,.282,.06),(3.290,.200,.03),(3.290,.050,.02)],brackets=(.34,.54))}


def wings_front(d):
    wing=d.part('front_wing',(0,3.70,.10))
    plates={s:d.part('front_wing_ep_'+('l' if s<0 else 'r'),(s*X,3.70,.12),wing) for s in SIDES}
    def one(v):
        q=FRONT[v]; X=q.get('x',.662); p=d.part('p_frontWing_'+v,tuple(wing.centre),wing)
        rows=[(min(r[0],X),*r[1:],.045,.10) for r in q['main']]
        Foil(rows,sym=True,n=lod(p,36,22,11)).emit(p,'paint',under='paint')
        F=stack(Foil(rows,n=26),[dict(camber=.07,thick=.09,gap=.014,over=.018,n=lod(p,20,13,7),**e) for e in q['el']],None,X-.002)
        for f in F[1:]: f.emit(p,'paint',under='paint',both=True)
        F[-1].gurney(p,.008,both=True)
        for a,b in zip(F,F[1:]):
            for x in q['brackets']: bracket(p,a,b,x)
        if q.get('fence'):
            # Continuous with the inner end of the upper flap.
            i=F[-1]; a,b=i.at_x(.36,.05),i.at_x(.36,1.)
            y0,y1=a[1],b[1]
            vane(p,'paint',[(.318,3.600,.100),(.330,3.50,.120),(.352,3.40,.165),(.392,3.300,.215)],[(.318,3.585,.150),(.326,3.49,.262),(.350,3.385,.330),(.398,3.275,.345)],thick=.006,bow=-.010,step=.035)
        for s in SIDES:
            e=d.part(f'p_frontWing_{v}_ep_{"l" if s<0 else "r"}',tuple(plates[s].centre),plates[s])
            f,g=sheet(upright(s*(X+.004)),.010)
            panel(e,'paint',rounded(q['plate'],e),f,g,both=False,rim='raw',step=.09)
            # Foot: a flat runner outside, in b with a half-round tunnel.
            y0=q['plate'][0][0]-.03; y=np.linspace(y0,3.292,lod(e,18,10,5)+1)
            if v!='b':
                w=.026*np.minimum(1,(y0-y)/.06+.15)
                a=np.stack((np.full(len(y),s*(X+.008)),y,np.full(len(y),.0505)),-1); b=a+np.stack((s*w,0*w,0*w),-1)
                for t,o in ((.0035,(0,0,1)),(-.0035,(0,0,-1))): emit(e,'raw',np.stack((a,b))+A((0,0,t)),out=o)
                emit(e,'raw',np.stack((b-A((0,0,.0035)),b+A((0,0,.0035)))),out=(s,0,0))
            else:
                r=.024; G=[]
                for t in np.linspace(0,pi,lod(e,9,6,4)+1):
                    G.append(np.stack((np.full(len(y),s*(X+.008+r-r*np.cos(t))),y,.050+r*np.sin(t)*np.minimum(1,(y0-y)/.1+.02)),-1))
                G=A(G); c=A((s*(X+.008+r),0,.05))*A((1,0,1))
                emit(e,'carbon',G,centre=c+y.mean()*A((0,1,0)))
                emit(e,'raw',G-(unit(G-(c+G*A((0,1,0)))))*.003,out=(c+G*A((0,1,0))-G)[:-1,:-1])
    return one


# --- rear wing -----------------------------------------------------------------------------------------------------
XR=.488
REAR={
 'a':dict(main=(-.145,.800,.225,16),el=[dict(chord=.165,pitch=42)],beam=[(.449,-.250,.160,10)],
          plate=[(-.030,.640,.05),(-.040,.985,.03),(-.490,.985,.03),(-.490,.350,.02),(-.300,.350,.05),(-.130,.440,.12)],stay=(.060,)),
 'b':dict(main=(-.130,.728,.205,16),el=[dict(chord=.150,pitch=36),dict(chord=.115,pitch=50)],beam=[(.470,-.230,.150,12),(.400,-.215,.120,10)],
          plate=[(.085,.800,.03),(.085,.972,.02),(-.490,.988,.02),(-.490,.310,.02),(-.330,.310,.03),(-.150,.500,.10),(-.020,.640,.10)],stay=(.060,),fore=True),
 'c':dict(main=(-.165,.835,.190,9),el=[dict(chord=.120,pitch=27)],beam=[(.430,-.270,.130,8)],
          plate=[(-.070,.780,.10),(-.110,.905,.08),(-.215,.955,.06),(-.480,.955,.03),(-.480,.440,.06),(-.400,.390,.05),(-.250,.400,.10),(-.110,.590,.14)],stay=(.050,))}


def rear(d,v):
    p=d.part('p_rearWing_'+v); q=REAR[v]
    y,z,c,t=q['main']
    row=lambda x,k=1.:(x,y,z,c,t*k,.085,.115)
    Foil([row(0),row(.25),row(XR)],sym=True,n=lod(p,22,13,7)).emit(p,'paint',under='paint')
    F=stack(Foil([row(0),row(.25),row(XR)],n=12),[dict(start=0.,camber=.085,thick=.10,gap=.016,over=.020,n=lod(p,11,7,4),rows=5,**e) for e in q['el']],None,XR)
    for f in F[1:]:
        R=np.concatenate((f.R[::-1]*A((-1,1,1,1,1,1,1)),f.R[1:]))
        g=Foil([tuple(r) for r in R],n=lod(p,22,13,7)); g.emit(p,'paint',under='paint'); last=g
    last.gurney(p,.012)
    for bz,by,bc,bt in q['beam']:
        B=Foil([(0,by,bz,bc,bt,.08,.12),(XR,by,bz,bc,bt,.08,.12)],sym=True,n=lod(p,20,12,6)); B.emit(p,'carbon')
    if q.get('fore'):
        W=Foil([(0,.070,.905,.150,8,.07,.10),(XR,.070,.905,.150,8,.07,.10)],sym=True,n=lod(p,22,13,7)); W.emit(p,'paint',under='paint'); W.gurney(p,.008)
        if d.lod<2:
            for x in (.16,): strut(p,'carbon',(x,-.02,.905),(x,-.170,.750),.045,.10); strut(p,'carbon',(-x,-.02,.905),(-x,-.170,.750),.045,.10)
    f,g=sheet(upright(XR+.004),.010)
    panel(p,'paint',rounded(q['plate'],p,lod(p,8,4,2)),f,g,rim='raw',step=.12)
    if d.lod<2:
        # Fixings of the planes through the plates, and the stiffening strip of the trailing edge.
        rivets(p,[(XR+.010,a,b) for a,b in ((y-.05,z+.022),(y-.15,z+.050),(F[1].at_x(.3,.4)[1],F[1].at_x(.3,.4)[2]),(q['beam'][0][1]-.05,q['beam'][0][0]+.012))],(1,0,0),r=.007)
    # The two plates that carry the whole on the gearbox.
    bz,by,bc,bt=q['beam'][0]
    for x in q['stay']:
        f,g=sheet(upright(x),.008)
        panel(p,'carbon',rounded([(-.06,.300,.01),(-.10,.375,.04),(by-.02,bz+.004,.02),(by-bc*.72,bz+.022,.02),(by-bc*.60,bz-.05,.04),(-.19,.290,.02)],p),f,g,step=.2)


# --- running gear --------------------------------------------------------------------------------------------------

def finish(d):
    p=wipe(d.part('suspension'))
    # Pick-ups that lie inside the three noses: the deck of the low ones and the belly of the raised one.
    o=(.800,2.890,.460); u=(.802,2.880,.170)
    fl=lambda y:float(Rule([(2.4,.215),(2.55,.200),(2.885,.160),(3.05,.140),(3.2,.120)])(y))-.012
    arm(p,(fl(3.10),3.10,.338),o,.070,.22); arm(p,(fl(2.56),2.56,.470),o,.074,.22)
    arm(p,(fl(3.12),3.12,.212),u,.070,.22); arm(p,(fl(2.56),2.56,.205),u,.074,.22)
    arm(p,(fl(2.80),2.80,.470),(.775,2.885,.200),.050,.40,flare=1.2)
    arm(p,(fl(3.02),3.02,.285),(.790,3.02,.330),.045,.34,flare=1.2)
    o=(.700,.015,.455); u=(.700,-.015,.170)
    arm(p,(.120,.300,.350),o,.066,.24); arm(p,(.085,-.140,.330),o,.066,.24)
    arm(p,(.140,.320,.150),u,.070,.24); arm(p,(.090,-.150,.200),u,.070,.24)
    arm(p,(.100,.170,.360),(.680,.050,.200),.040,.5,flare=1.1); arm(p,(.085,-.170,.250),(.695,-.130,.250),.040,.40,flare=1.1)
    n=lod(p,16,10,6)
    for s in SIDES:
        p.rod('steel',(s*.110,.005,.300),(s*.700,0,.328),.0225,steps=n)
        if d.lod<2:
            p.lathe('black',(s*.110,.005,.300),(s,0,.05),[(0,.052),(.018,.050),(.028,.036),(.038,.044),(.050,.030),(.064,.024)],steps=n) if 0 else p.rod('black',(s*.106,.005,.300),(s*.165,.004,.303),.046,.028,steps=n)
