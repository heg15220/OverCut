"""1983-1988: flat floor and turbo engines, tall box of a rear wing, bare roll hoop, no airbox on the turbos.

Dimensions from docs/manager/own-car/e1976-e1994.md, section 3. y=0 rear axle, y=2.790 front axle.
"""
from .kit import *          # noqa: F401,F403
from .chassis import *      # noqa: F401,F403
from .chassis import net, outline

WB=2.790
SPEC=dict(year=1985,supplier='goodyear',wheelbase=WB,width=2.11,front=.96,rear=.60,wingF=1.5,wingR=1.0,topR=1.0,floorZ=.045,
          headAt=.606,rimZ=.66,coaming=.632,hoop=.985,lowNose=True,form={'rearPickUp':.41},special=[])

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
 # Broad low wedge with a square edge.
 'a':dict(rows=[(2.72,.487,.200,.222,.052,.205,2.4),(2.94,.395,.190,.208,.042,.195,2.6),(3.09,.340,.176,.192,.040,.182,2.6),(3.29,.275,.156,.172,.040,.162,2.6),(3.51,.205,.126,.140,.045,.130,2.4)],
          tip=(3.690,.130,.080,.088,.078,.080),round=.018),
 # Slim dart, its point ahead of the wing.
 'b':dict(rows=[(2.72,.478,.165,.205,.048,.180,1.6),(2.99,.385,.135,.175,.045,.150,1.4),(3.24,.300,.105,.135,.050,.115,1.2),(3.49,.220,.072,.095,.060,.080,1.),(3.66,.162,.048,.062,.074,.052,1.)],
          tip=(3.750,.128,.022,.028,.092,.022),round=.014),
 # Low line: the deck falls at once and runs flat.
 'c':dict(rows=[(2.72,.442,.175,.202,.046,.180,1.8),(3.04,.325,.150,.172,.040,.155,1.8),(3.27,.250,.126,.145,.040,.130,1.7),(3.47,.192,.102,.118,.042,.105,1.6),(3.60,.156,.084,.096,.052,.084,1.5)],
          tip=(3.672,.128,.052,.060,.084,.052),round=.018)}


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
        t=float(S.v_of(2.925,.1)); shut(p,S,[(.0001,t),(.985,t)],o)
        studs(p,S,[(.10,t-.010),(.30,t-.010),(.45,t-.010),(.10,t+.010),(.30,t+.010)],o,r=.0038)
        # Access hatch over the pedals and the pitot.
        a,b=float(S.v_of(2.78,.1)),float(S.v_of(2.56,.1))
        shut(p,S,[(.0001,a),(.15,a),(.19,mix(a,b,.2)),(.20,mix(a,b,.8)),(.16,b),(.0001,b)],o)
        z=float(deck(0,3.00))
        p.rod('steel',(0,3.00,z-.003),(0,3.015,z+.050),.0035,.0026,steps=6); p.rod('steel',(0,3.005,z+.050),(0,3.065,z+.050),.0024,.0014,steps=6)
    # Covers of the front dampers.
    if v=='a':  blister(p,'nose',deck,(.066,2.70),.27,.070,.020)
    if v=='b':  blister(p,'nose',deck,(0,2.73),.26,.085,.030,both=False)
    if v=='c':
        blister(p,'nose',deck,(.078,2.66),.30,.075,.026)


# --- sidepods ------------------------------------------------------------------------------------------------------
PODS={
 # Short dart: opens from the cell just ahead of the engine.
 'a':[(1.42,.05,[(.300,.405),(.350,.410),(.410,.400,2.),(.435,.330),(.435,.200),(.425,.100,2.),(.300,.095)]),
      (1.15,.05,[(.300,.415),(.400,.418),(.490,.405,2.),(.505,.300),(.505,.150),(.500,.070),(.495,.046)]),
      (.65,.05,[(.290,.410),(.400,.415),(.545,.405,2.),(.560,.300),(.560,.150),(.558,.070),(.555,.046)]),
      (.45,.04,[(.240,.380),(.330,.375),(.470,.350,2.),(.490,.260),(.490,.140),(.488,.070),(.486,.046)]),
      (POD,.03,[(.196,.338),(.260,.330),(.360,.300,2.),(.380,.220),(.380,.130),(.380,.074),(.378,.046)])],
 # Long pod with upright flanks and the first coke bottle.
 'b':[(1.81,.05,[(.330,.432),(.440,.436),(.585,.428,2.),(.635,.370,1.3),(.640,.200),(.630,.110,2.),(.300,.105)]),
      (1.66,.05,[(.340,.438),(.470,.440),(.630,.430,1.8),(.680,.350),(.684,.180),(.680,.070),(.676,.046)]),
      (1.35,.05,[(.345,.445),(.480,.440),(.640,.425,1.6),(.695,.340),(.695,.180),(.694,.070),(.692,.046)]),
      (1.05,.05,[(.325,.425),(.440,.420),(.590,.398,1.5),(.650,.310),(.655,.170),(.652,.070),(.650,.046)]),
      (.75,.05,[(.288,.395),(.375,.378),(.480,.345,1.4),(.545,.265),(.550,.150),(.548,.070),(.546,.046)]),
      (.48,.045,[(.236,.362),(.285,.340),(.345,.300,1.3),(.395,.220),(.402,.130),(.402,.070),(.400,.046)]),
      (POD,.03,[(.194,.335),(.225,.318),(.262,.280),(.305,.208),(.330,.128),(.330,.074),(.328,.046)])],
 # Twin-turbo slab: full width to the rear tyre, sharp shoulder.
 'c':[(1.89,.03,[(.330,.470),(.460,.482),(.655,.482,3.),(.676,.440),(.676,.250),(.672,.130,3.),(.300,.120)]),
      (1.72,.04,[(.340,.478),(.480,.488),(.672,.488,3.),(.698,.440),(.698,.200),(.697,.070),(.696,.046)]),
      (1.35,.04,[(.340,.480),(.480,.492),(.672,.492,3.),(.698,.445),(.698,.200),(.697,.070),(.696,.046)]),
      (1.05,.04,[(.325,.468),(.460,.490),(.672,.495,3.),(.698,.448),(.698,.200),(.697,.070),(.696,.046)]),
      (.80,.04,[(.300,.440),(.440,.480),(.668,.492,3.),(.696,.445),(.696,.200),(.695,.070),(.694,.046)]),
      (.55,.04,[(.250,.390),(.380,.440),(.600,.468,2.6),(.640,.420),(.642,.200),(.640,.070),(.638,.046)]),
      (POD,.03,[(.196,.338),(.300,.385),(.520,.415,2.6),(.596,.365),(.600,.200),(.599,.070),(.597,.046)])]}


def sidepod(d,v):
    p=d.part('p_sidepods_'+v)
    S=Surf(net([(y,SEAM.pod(y,pts,reach)) for y,reach,pts in PODS[v]])); o=S.outward()
    snap=lambda G,us,vs:seat(SEAM.snap(G,us,vs),us,lambda x,y:ZF,y1=PODS[v][0][0]-.15,band=.10,sink=.004,blend=.14)
    vy=lambda y,u=.4:float(S.v_of(y,u))
    # The long pods breathe through windows in the flank.
    panels=[]
    if v=='b': panels=[dict(u=(.52,.66),v=(vy(1.12),vy(.80)),n=5,slot=.55,rise=.007)]
    if v=='c': panels=[dict(u=(.50,.66),v=(vy(1.00),vy(.70)),n=5,slot=.60,rise=.008)]
    us,vs,G=gills(p,'paint',S,lod(p,40,23,12),lod(p,44,34,13),panels,snap=snap)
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
        cut_=PODS[v][0][0]-.38
        for yy in (cut_,.62): shut(p,S,[(.13 if yy>1 else .02,vy(yy)),(.90,vy(yy))],o)
        studs(p,S,[(k,vy(cut_)+.008) for k in (.14,.32,.5,.68,.84)]+[(k,vy(.62)-.008) for k in (.16,.36,.56,.76)],o)
    if v=='c':
        # Trumpets of the two turbos.
        for s in SIDES: tailpipe(p,'carbon',None,None,.050,bend_=[(s*.430,1.24,.430),(s*.430,1.34,.492),(s*.430,1.46,.530),(s*.430,1.58,.538)],wall=.004,steps=lod(p,24,14,8))


# --- engine cover --------------------------------------------------------------------------------------------------
SHAPE={
 # Full back over the tank, faired into the headrest; no mouth.
 'a':[(.97,.12),(.93,.35,1.3),(.84,.60),(.70,.80),(.50,.94,1.4),(.25,1.),(.12,1.),(0,1.)],
 # Flat deck of the low line cars, under the bare hoop.
 'b':[(.99,.18),(.95,.50),(.85,.82,1.6),(.68,.97,1.3),(.50,1.),(.34,1.),(.17,1.),(0,1.)],
 # Atmospheric engine: narrow spine behind an intake.
 'c':[(.90,.10),(.66,.28),(.47,.50),(.38,.70),(.33,.86),(.23,.98,1.6),(.11,1.),(0,1.)]}
CREST={'a':[(0,.480),(.25,.590),(.5,.700),(.75,.808),(1.0,.890),(1.25,.936),(YF,.946)],
       'b':[(0,.412),(.25,.512),(.5,.600),(.75,.655),(1.0,.676),(1.25,.684),(YF,.690)],
       'c':[(0,.455),(.25,.560),(.5,.665),(.75,.752),(1.0,.830),(1.25,.900),(YF,.947)]}


def shape(v):
    rows=[]
    for y,top in CREST[v][::-1]:
        x,_,z=SEAM.point(y)
        rows.append((y,[(x*q[0],mix(z,top,q[1]),*q[2:]) for q in SHAPE[v]]))
    return rows


def cover(d,v):
    p=d.part('p_cover_'+v)
    N=net([(y,SEAM.cover(y,pts)) for y,pts in shape(v)])
    if v=='c': N[0,:,1]+=.050*ease(N[0,:,2],.70,.95)
    S=Surf(N); o=S.outward()
    zd=float(d.cell.deck(0,YF))+.002
    snap=lambda G,us,vs:land(SEAM.snap(G,us,vs),d.cell,YF-.10,YF-.01,.655,.700)
    vy=lambda y,u=.3:float(S.v_of(y,u))
    jobs=[dict(u=(.16,.36),v=(vy(.95),vy(.55)),n=7,slot=.5,rise=.006)] if v!='c' else []
    us,vs,G=gills(p,'cover',S,lod(p,32,19,11),lod(p,42,38,15),jobs,snap=snap)
    if v!='c':
        e=G[0]; k=int(np.argmax(e[:,2]>zd))
        e=e[max(k-1,0):]
        face(p,'cover',np.concatenate((e,(e*A((-1,1,1)))[::-1][1:])),(0,1,0))
        if v=='b': ears(d,p)
    else:
        airbox(p,G[0],zd,(.080,.050,.895,.45,.40),lip=.011,lead=.030,depth=.12,drop=.045)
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
    """Bare roll hoop with its stays and the headrest board."""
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
        # Upright plate behind the front tyre on two rods.
        vane(p,'carbon',[(.405,2.405,.062),(.425,2.27,.060),(.445,2.130,.060)],[(.405,2.375,.290),(.425,2.27,.290),(.445,2.150,.270)],thick=.006,other='paint')
        for s in SIDES:
            for y,x in ((2.34,.413),(2.19,.436)): p.rod('steel',(s*.215,y,.210),(s*x,y,.200),.005,steps=lod(p,8,6,4))
    if v=='c':
        # Low guide standing on the floor ahead of the pod.
        vane(p,'carbon',[(.500,2.23,ZF-.002),(.545,2.09,ZF-.002),(.610,1.93,ZF-.002)],[(.500,2.20,.120),(.545,2.09,.140),(.610,1.94,.140)],thick=.006)
        for s in SIDES:
            for y,x in ((2.15,.522),(2.00,.580)): p.rod('steel',(s*.215,y,.150),(s*x,y,.095),.005,steps=lod(p,8,6,4))


# --- floor and diffuser --------------------------------------------------------------------------------------------
WIDE=[(0,2.480),(.300,2.470),(.430,2.400),(.560,2.310),(.630,2.210),(.685,2.050),(.700,1.890)]
LEAD={'a':[(0,2.480),(.270,2.470),(.330,2.300),(.390,1.900),(.510,1.500),(.610,1.200),(.640,1.100)],'b':WIDE,'c':WIDE}
EDGES={'a':[(1.100,.640),(.80,.640),(.60,.622),(.45,.604),(YK,.600)],
       'b':[(1.890,.700),(1.40,.702),(.80,.702),(.60,.660),(.45,.612),(YK,.600)],
       'c':[(1.890,.700),(1.30,.702),(.90,.702),(.70,.700),(.50,.625),(YK,.600)]}


def floor(d,v):
    p=d.part('p_floor_'+v); E=EDGES[v]
    n=lod(p,40,20,10)
    lead=LEAD[v]
    right=np.concatenate((path(lead,lod(p,30,16,8)),path([(x,y) for y,x in E],n)[1:]))
    lim=Rule([(y,x) for y,x in E]+[(2.1,.40),(2.6,.2)])
    curl=lambda x,y:(.022 if v=='c' else 0)*ease(np.abs(x),lim(y)-.05,lim(y)+.002)*(1-ease(y,1.0,1.5))
    f,g=lying(lambda x,y:ZF+curl(x,y)+0*x),lying(lambda x,y:.040+curl(x,y)+0*x)
    panel(p,'carbon',np.concatenate((right,A([(0,YK)]))),f,g,rim='raw',step=.16)
    if d.lod<2:
        rivets(p,[(x,y,ZF) for x,y in ((.20,2.42),(.28,2.30),(.57,.60),(.57,.42))],(0,0,1))
    if v=='a':
        vane(p,'carbon',[(.655,.70,ZF-.002),(.640,.56,ZF-.002),(.602,.40,ZF-.002)],[(.655,.69,.062),(.642,.56,.100),(.604,.40,.110)],thick=.005)
    if v=='b':
        # Upright plate that keeps the wash of the tyre off the ramp.
        vane(p,'carbon',[(.690,.760,ZF-.002),(.640,.620,ZF-.002),(.604,.46,ZF-.002)],[(.690,.755,.120),(.640,.620,.165),(.604,.46,.150)],thick=.006)
    if v=='c':
        # Seam of the skirt box, kept as a low lip along the edge.
        vane(p,'carbon',[(.699,1.80,ZF-.002),(.7005,1.30,ZF-.002),(.7005,.78,ZF-.002)],[(.700,1.79,.074),(.702,1.30,.074),(.702,.79,.074)],thick=.004)


#            centre roof, side roof (y,z), half width of the centre, strakes, height of the outer wall
DIFF={'a':dict(c=[(YK,.054),(.18,.080),(0.,.130)],s=[(YK,.054),(.18,.078),(0.,.126)],w=.150,strakes=(),end=0.,arch=0,lip=0),
      'b':dict(c=[(YK,.054),(.14,.095),(-.08,.155),(-.35,.230)],s=[(YK,.054),(.14,.090),(-.08,.148),(-.35,.222)],w=.150,strakes=(.310,),end=-.35,arch=0,lip=.010),
      'c':dict(c=[(YK,.054),(.14,.098),(-.08,.165),(-.55,.290)],s=[(YK,.054),(.12,.090),(-.10,.155),(-.55,.272)],w=.130,strakes=(.300,),end=-.55,arch=0,lip=.015)}


def diffuser(d,v):
    p=d.part('p_diffuser_'+v); q=DIFF[v]
    C,R=Rule(q['c']),Rule(q['s']); w0=q['w']; end=q['end']
    W=Rule([(YK+.01,.600),(.22,.560),(.10,.505),(-.02,.494),(min(end,-.05),.490)])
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
    if v=='a': burnt([(.115,.33,.250),(.165,.20,.300),(.200,.05,.325),(.210,-.10,.330),(.210,-.25,.335)],.050)
    if v=='b': burnt([(.112,.33,.245),(.160,.27,.225),(.180,.21,.200),(.190,.12,.160),(.196,.06,.118)],.040)
    if v=='c': burnt([(.115,.33,.260),(.170,.20,.330),(.215,.05,.375),(.235,-.10,.395),(.240,-.22,.405)],.046)


# --- front wing ----------------------------------------------------------------------------------------------------
X=X0=.700
LE=3.660
FRONT={
 # Big swept delta with a raked plate.
 'a':dict(main=[(0,LE,.074,.420,4),(.13,LE,.074,.420,4),(.40,LE-.075,.075,.340,5),(X,LE-.160,.077,.250,5)],
          el=[dict(start=.160,chord=[(0,.105),(1,.105)],pitch=[(0,20),(1,20)])],
          plate=[(3.700,.042,.02),(3.480,.300,.05),(3.120,.300,.03),(3.120,.042,.02)],brackets=(.34,.56)),
 # Straight plane with a full deep flap and a stepped plate.
 'b':dict(main=[(0,LE,.074,.300,3),(.13,LE,.074,.300,3),(.40,LE,.074,.300,4),(X,LE,.074,.300,4)],
          el=[dict(start=.130,chord=[(0,.170),(1,.170)],pitch=[(0,24),(1,24)])],
          plate=[(3.672,.042,.02),(3.672,.170,.04),(3.440,.178,.04),(3.400,.300,.04),(3.150,.300,.04),(3.150,.042,.02)],brackets=(.34,.56)),
 # Low drag: short chord and a thin flap.
 'c':dict(main=[(0,LE-.010,.072,.235,2),(.13,LE-.010,.072,.235,2),(.40,LE-.010,.072,.235,2),(X,LE-.010,.072,.235,2)],
          el=[dict(start=.160,chord=[(0,.110),(1,.110)],pitch=[(0,12),(1,12)])],
          plate=[(3.662,.042,.02),(3.655,.200,.03),(3.262,.220,.03),(3.262,.042,.02)],brackets=(.34,.56))}


def wings_front(d):
    wing=d.part('front_wing',(0,3.58,.10))
    plates={s:d.part('front_wing_ep_'+('l' if s<0 else 'r'),(s*X,3.50,.12),wing) for s in SIDES}
    def one(v):
        q=FRONT[v]; X=q.get('x',X0); p=d.part('p_frontWing_'+v,tuple(wing.centre),wing)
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
            y0=q['plate'][0][0]-.03; y=np.linspace(y0,q['plate'][-1][0]+.006,lod(e,18,10,5)+1)
            if True:
                w=.022*np.minimum(1,(y0-y)/.06+.15)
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
 # Storeys: deep plane, two flaps and an element ahead of them.
 'a':dict(main=(-.095,.745,.300,10),el=[dict(chord=.150,pitch=30),dict(chord=.095,pitch=48)],beam=[(.480,-.300,.160,12)],
          plate=[(.165,.730,.03),(.165,.985,.03),(-.590,.988,.03),(-.590,.440,.03),(-.110,.440,.04),(-.080,.730,.05)],stay=(.060,),fore=True,mast=True),
 'b':dict(main=(-.165,.806,.235,12),el=[dict(chord=.185,pitch=34)],beam=[(.470,-.280,.170,12)],
          plate=[(-.060,.640,.05),(-.060,.990,.03),(-.590,.990,.03),(-.590,.360,.03),(-.330,.360,.06)],stay=(.060,)),
 'c':dict(main=(-.200,.850,.260,5),el=[dict(chord=.105,pitch=15)],beam=[(.450,-.300,.140,8)],
          plate=[(-.150,.440,.05),(-.150,.950,.05),(-.575,.950,.05),(-.575,.440,.05)],stay=(.050,),mast=True)}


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
        W=Foil([(0,.150,.850,.180,8,.07,.10),(XR,.150,.850,.180,8,.07,.10)],sym=True,n=lod(p,22,13,7)); W.emit(p,'paint',under='paint'); W.gurney(p,.008)
    if q.get('mast'):
        k=q['beam'][0]
        strut(p,'carbon',(0,k[1]+.02,k[0]+.004),(0,y-c*.30,z+.006),.230,.13)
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
    o=(.800,2.795,.460); u=(.802,2.785,.170)
    fl=lambda y:float(Rule([(2.3,.215),(2.455,.200),(2.79,.160),(2.955,.135),(3.1,.115)])(y))-.012
    arm(p,(fl(3.005),3.005,.300),o,.070,.22); arm(p,(fl(2.465),2.465,.470),o,.074,.22)
    arm(p,(fl(3.025),3.025,.160),u,.070,.22); arm(p,(fl(2.465),2.465,.170),u,.074,.22)
    arm(p,(fl(2.705),2.705,.400),(.775,2.79,.200),.050,.40,flare=1.2)
    arm(p,(fl(2.925),2.925,.255),(.790,2.925,.330),.045,.34,flare=1.2)
    o=(.700,.015,.455); u=(.700,-.015,.170)
    arm(p,(.120,.300,.350),o,.066,.24); arm(p,(.085,-.140,.330),o,.066,.24)
    arm(p,(.140,.320,.150),u,.070,.24); arm(p,(.090,-.150,.200),u,.070,.24)
    arm(p,(.100,.170,.360),(.680,.050,.200),.040,.5,flare=1.1); arm(p,(.085,-.170,.250),(.695,-.130,.250),.040,.40,flare=1.1)
    n=lod(p,16,10,6)
    for s in SIDES:
        p.rod('steel',(s*.110,.005,.300),(s*.700,0,.328),.0225,steps=n)
        if d.lod<2:
            p.lathe('black',(s*.110,.005,.300),(s,0,.05),[(0,.052),(.018,.050),(.028,.036),(.038,.044),(.050,.030),(.064,.024)],steps=n) if 0 else p.rod('black',(s*.106,.005,.300),(s*.165,.004,.303),.046,.028,steps=n)
