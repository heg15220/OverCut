"""1978-1982: wing cars. A pencil of a cell with the driver far forward between two long square pods; the underside of
each pod is a real tunnel that rises to the gearbox, closed to the road by a skirt.

Dimensions from docs/manager/own-car/e1976-e1994.md, section 2. y=0 rear axle, y=2.70 front axle. Junctions: nose at
y=2.80; covers and pods on the flank of the cell (y .97-1.09) and on a common deck at z=.468 beside the engine; every
tunnel starts on the lip of the pod (y=2.10) and hands over to the exit at y=.36 with one section.
"""
from .kit import *          # noqa: F401,F403
from .chassis import *      # noqa: F401,F403
from .chassis import outline
from ._e1976 import *       # noqa: F401,F403

WB=2.70
SPEC=dict(year=1979,supplier='michelin',wheelbase=WB,width=2.09,front=.895,rear=.72,wingF=1.48,wingR=1.0,topR=.90,floorZ=.050,
          headAt=.5741,rimZ=.60,coaming=.60,hoop=.932,lowNose=True,form={'rearPickUp':.45,'armTone':'steel'},special=[])
CELL=[(y,[(0,zt),(xc,zt-.004,.06),(xs,zs,.045),(xb+.006,zs-.12,.10),(xb,zb,.028),(0,zb)]) for y,zt,xc,zs,xs,xb,zb in (
    (.950,.600,.13,.565,.205,.234,.058),(1.10,.612,.16,.578,.222,.242,.058),(1.30,.606,.17,.585,.232,.248,.058),(1.55,.602,.18,.584,.236,.252,.058),
    (1.80,.606,.18,.578,.236,.252,.058),(1.98,.630,.16,.565,.228,.250,.058),(2.14,.646,.13,.545,.220,.247,.059),(2.30,.608,.13,.510,.210,.244,.061),
    (2.50,.528,.135,.470,.204,.240,.065),(2.70,.452,.145,.426,.200,.236,.070),(2.80,.420,.145,.398,.196,.230,.072))]
OPENING=[(1.374,0),(1.390,.105),(1.430,.162),(1.520,.182),(1.700,.188),(1.880,.182),(1.990,.156),(2.050,.114),(2.085,.062),(2.100,0)]
BULK=2.80
YE,YG=.948,.390
XW=.692                     # outer wall of every pod
ZW=.125                     # its lower edge: the skirts of the floor go on from there
YK=.36
LIP=Rule([(2.42,.302),(2.30,.300),(2.18,.284),(2.10,.254),(2.02,.215)])        # lower skin of the pod's splitter
JOINT=dict(ys=np.linspace(.97,1.09,14),z=.505)
VIEWS={'bargeboards':((.85,1,.20),(.30,2.25,.22),2.1,0),'floor':((.72,.95,-.22),(.10,1.35,.22),3.4,0),'diffuser':((.30,-1,-.06),(0,.1,.26),1.6,0),
       'tunnel':((.42,-1,-.38),(.1,.7,.2),2.6,0),'mouths':((.55,1,.10),(.42,2.2,.28),1.2,0)}


def tray(d,x,y):
    return 0.


def build(d):
    p=d.part('p_tub')
    d.cell=Tub(tubrows(CELL),OPENING); d.cell.build(d,p,lip=.014)
    d.guide['nose']=d.cell.guide()
    d.joints['bulkhead']=[(s*q[0],q[1],q[2]) for s in SIDES for q in d.cell.S.at(np.linspace(.02,.98,14),[1.])[0].tolist()]
    d.joints['seam']=[(s*float(d.cell.flank(y,JOINT['z'])),float(y),JOINT['z']) for s in SIDES for y in JOINT['ys']]
    dressing(d,p); engine(d); mirrors(d)
    fw=wings_front(d)
    for v in 'abc':
        nose(d,v); sidepod(d,v); cover(d,v); boards(d,v); floor(d,v); diffuser(d,v); fw(v); rear(d,v)


def dressing(d,p):
    S=d.cell.S; o=S.outward()
    p.box('raw',(0,1.70,.066),(.10,.10,.018)); perspex(d,p,2.200,.205,.26,.075)
    if d.lod<2:
        for y in (1.36,2.24,2.56,BULK-.006):
            v=float(d.cell.v(y)); shut(p,S,[(.06 if y<2 else .001,v),(.97,v)],o,n=lod(p,34,16,2))
        if d.lod==0:
            for y in (2.225,2.575): v=float(d.cell.v(y)); studs(p,S,[(u,v) for u in np.linspace(.12,.75,12)],o,r=.0032)
        q=d.part('Tub • fittings')
        q.rod('brushed',(0,2.62,.470),(0,2.625,.486),.026,steps=lod(q,16,9,6))
        for s in SIDES: q.rod('raw',(s*.120,2.44,.535),(s*.120,2.445,.553),.013,steps=8)


def engine(d):
    p=d.part('Gearbox • crash structure')
    vee(p,YE,YG,trumpets=.700,pipes=[(.262,.300,.452),(.258,.12,.488),(.250,-.08,.508),(.246,-.255,.516)],tail=.042)
    n=lod(p,20,12,7)
    S=solid(p,'graphite',[(y,[(0,zt),(w*.82,zt,.03),(w,mix(zt,zb,.45),.05),(w*.72,zb,.03),(0,zb)]) for y,w,zt,zb in
        ((YG+.01,.170,.440,.075),(YG-.03,.165,.434,.078),(.29,.140,.420,.084),(.20,.118,.390,.090),(.04,.112,.372,.092),(-.16,.108,.360,.094),(-.22,.100,.350,.096),(-.30,.088,.325,.110),(-.33,.080,.312,.118))],n,lod(p,24,13,7),closed=False)
    if d.lod<2:
        o=S.outward()
        for y in (.085,-.155,-.225): shut(p,S,[(.0001,float(S.v_of(y))),(.999,float(S.v_of(y)))],o,mat='brushed',width=.012)
        # Dampers tight to the case, under the rockers, to leave the tunnels free.
        damper(p,(.128,-.045,.225),(.150,-.035,.455),.036,coils=5)
        for s in SIDES: p.box('alloy',(s*.105,-.04,.395),(.09,.12,.12),.014); p.box('alloy',(s*.115,-.045,.215),(.07,.06,.04),.008)
        p.rod('red',(0,-.335,.255),(0,-.365,.255),.032,steps=lod(p,18,10,6)); p.rod('steel',(0,-.325,.180),(0,-.375,.180),.020,steps=lod(p,14,8,5))
        p.box('alloy',(0,.285,.460),(.20,.12,.11),.018); p.rod('black',(.05,.285,.505),(.05,.285,.535),.024,steps=lod(p,16,9,6))
    lamp(p,(0,-.385,.300),.060,.045,rows=3,cols=4)
    p.box('black',(0,-.345,.300),(.05,.07,.05))
    rollhoop(d,p,1.300,.190,.130,.932,foot=.56,stays=(.115,1.02,.60))


def mirrors(d):
    p=d.part('p_mirrors'); q=d.part('Mirrors • glass')
    for s in SIDES:
        housing(p,q,(s*.330,2.000,.672),.142,.066,.062,skew=-s*.012,square=.5)
        p.rod('steel',(s*.205,2.03,.582),(s*.300,2.03,.660),.0065,steps=lod(p,8,6,4)); p.rod('steel',(s*.218,1.96,.578),(s*.315,2.02,.652),.005,steps=lod(p,8,6,4))


# --- nose ----------------------------------------------------------------------------------------------------------
def snoutrow(y,x,zb,zt,k=.35,rc=.07,rs=.05,rb=.03):
    """Half width, belly, deck and roundness of the table of the sheet."""
    h=zt-zb
    return (y,[(0,zt),(x*(.86-.5*k),zt-.02*h,rc),(x*(1.-.10*k),zt-h*(.10+.30*k),rs),(x,zt-h*.55,.05),(x*(1-.35*k),zb,rb+.04*k),(0,zb)])


NOSES={
 'a':dict(rows=[snoutrow(2.92,.205,.076,.386,.30),snoutrow(3.10,.183,.080,.334,.40),snoutrow(3.30,.153,.085,.274,.45),snoutrow(3.48,.118,.098,.212,.55)],tip=snoutrow(3.592,.066,.122,.170,.8,.03,.03,.02),flat=.80,round=.040),
 'b':dict(rows=[snoutrow(2.92,.226,.074,.386,.22),snoutrow(3.08,.226,.080,.318,.25),snoutrow(3.22,.220,.086,.252,.28)],tip=snoutrow(3.402,.196,.116,.160,.35,.05,.02,.02),flat=.16,round=.030),
 'c':dict(rows=[snoutrow(2.95,.224,.077,.404,.45,.09,.08,.05),snoutrow(3.20,.206,.086,.352,.55,.09,.08,.05),snoutrow(3.40,.182,.098,.292,.65,.08,.07,.05)],tip=snoutrow(3.565,.136,.140,.226,.8,.05,.04,.04),flat=.55,round=.050)}


def nose(d,v):
    p=d.part('p_nose_'+v); q=NOSES[v]
    S=snout(d.cell,q['rows'],q['tip'],q['flat'],q['round'])
    skin(p,'nose',S,lod(p,40,30,14),lod(p,42,24,12)); o=S.outward(); deck=surf_deck(S)
    if d.lod==2: return
    t=float(S.v_of(3.00,.1)); shut(p,S,[(.0001,t),(.97,t)],o); studs(p,S,[(u,t-.012) for u in (.10,.26,.42,.56)],o,r=.006)
    if v=='a': blister(p,'nose',deck,(.085,2.93),.20,.060,.018)
    if v=='c':
        # Bulge over the inboard springs.
        blister(p,'nose',deck,(0,2.96),.26,.110,.022,both=False)


# --- pods ----------------------------------------------------------------------------------------------------------
def podrow(d,y,zt,xt=XW,zk=None,ledge=None,sweep=0.,zfall=0.):
    """Inner edge on the cell or beside the engine, common strip of deck, shoulder, waist, wall. xt narrower than the
    wall leaves a shelf at the height `ledge`."""
    near=float(ease(y,.86,.97)); zi=mix(.468,min(zt+.006,.474),float(ease(y,1.05,1.3)))
    xi=mix(.350,float(d.cell.flank(max(y,.951),zi))-.012,near)
    if y<.55: xi=mix(.300,xi,float(ease(y,.30,.55)))
    xk=xi+mix(.055,.09,near); zk=mix(.4665,zt+.003,float(ease(y,1.05,1.3)))
    zl=ledge or mix(zt,ZW,.45); k=-sweep/.42
    return (y,[(xi,zi),(xk,zk,.03),(xt,zt-zfall,.030,k*(xt-xi)),(xt+(XW-xt)*.02,zl+.012,.03,k*(xt-xi)),(XW,zl-(0 if ledge else .06),.022,k*(XW-xi)),(XW,ZW,0,k*(XW-xi))])


PODS={
 'a':dict(y=2.270,rows=[(2.27,.440),(2.15,.452),(1.90,.466),(1.50,.470),(1.10,.468),(.80,.462),(.55,.446),(.345,.424)],top=.440),
 'b':dict(y=2.370,rows=[(2.37,.418),(2.25,.428),(1.95,.438),(1.50,.444),(1.15,.452),(.86,.458,.690,.300),(.70,.460,.668,.300),(.52,.458,.615,.300),(.345,.450,.570,.300)],top=.418),
 'c':dict(y=2.190,rows=[(2.19,.392),(2.08,.410),(1.80,.432),(1.40,.430),(1.05,.412),(.80,.392),(.55,.368),(.345,.350)],top=.392)}


def sidepod(d,v):
    p=d.part('p_sidepods_'+v); q=PODS[v]; yf=q['y']; sweep=.060 if v=='c' else .0
    saddle(d.cell,JOINT['ys'],(.462,.482,JOINT['z'],.522,.534),'paint',p)
    N=A([section(*podrow(d,r[0],r[1],r[2] if len(r)>2 else XW,ledge=r[3] if len(r)>3 else None,sweep=sweep*(1-(yf-r[0])/.11 if yf-r[0]<.11 else 0.),zfall={'a':.004,'b':.012,'c':.030}[v])) for r in q['rows']])
    S=Surf(N); vy=lambda y,u=.3:float(S.v_of(y,u))
    ux=lambda x,y:find(S,x=x,y=y,u=(.02,.50))[0]
    if v=='a': holes=[(ux(.335,1.8),ux(.615,1.8),*sorted((vy(1.985),vy(1.705))))]
    if v=='b': holes=[(ux(.335,1.8),ux(.625,1.8),*sorted((vy(2.06),vy(1.86)))),(ux(.335,1.8),ux(.625,1.8),*sorted((vy(1.77),vy(1.57))))]
    if v=='c': holes=[(ux(.320,1.7),ux(.640,1.7),*sorted((vy(1.98),vy(1.62))))]
    crust(p,'paint',S,lod(p,44,26,13),lod(p,46,24,11),.013,holes=holes); o=S.out_
    for h in holes:
        well(p,S,h,o,depth=.075,slats={'a':3,'b':2,'c':6}[v],tilt=32,lip={'a':.022,'b':.018,'c':.010}[v],width={'a':.085,'b':.08,'c':.065}[v],mat='paint')
    # Splitter: floor of the radiator duct above, leading edge of the tunnel below.
    x0=lambda y:float(d.cell.flank(y,.30))-.012
    lip=lambda y:float(LIP(y))
    ys=[yf-.030,yf-.075,yf-.16,2.03]
    ring=lambda y,h,dz=0.:(y,[(x0(y),lip(y)+h+dz,.004),(XW-.008,lip(y)+h+dz,.004,-sweep),(XW-.008,lip(y)+dz,.004,-sweep),(x0(y),lip(y)+dz,.004)])
    solid(p,'paint',[ring(yf-.022,.006,.012),ring(yf-.024,.020,.005),ring(yf-.045,.030),ring(yf-.11,.036),ring(2.02,.045)],lod(p,22,14,8),lod(p,10,6,4))
    # Radiator laid back behind the lip.
    t=.20 if v=='c' else .0
    y0,y1=yf-.085,yf-(.42 if v=='c' else .30)
    z0,z1=lip(y0)+.036,q['top']-.006
    grid_core(p,((x0(y0)+.02,y0,z0),(XW-.030,y0-sweep,z0),(XW-.030,y1-sweep,z1),(x0(y1)+.02,y1,z1)),fins=30,axis=(0,1,0))
    # Panel beside the engine and rear bulkhead with its outlet.
    y=np.linspace(.955,.345,lod(p,16,8,3)); e=A([S.at([0.],[vy(a,0.)])[0,0] for a in y]); G=np.stack((e+A((.002,0,-.002)),e*A((1,1,0))+A((0,0,.33))))
    for s in SIDES: emit(p,'carbon',G*A((s,1,1)),out=(-s,0,0)); emit(p,'carbon',(G+A((.003,0,0)))*A((s,1,1)),out=(s,0,0),ao=.6)
    f=S.at(np.linspace(0,.985,lod(p,34,20,10)),[1.])[0]; f=f+A((0,.004,0)); w=f[f[:,2]>.334]
    w=np.concatenate((w,A([(w[-1,0],w[-1,1],.332),(w[0,0],w[0,1],.332)]))); c=w.mean(0)
    for s in SIDES:
        K=A((s,1,1)); inn=c+(w-c)*A((.84,1,.62)); emit(p,'paint',np.stack((loop(w),loop(inn)))*K,out=(0,-1,0)); emit(p,'shadow',np.stack((loop(inn),loop(inn+A((0,.05,0)))))*K,out=((c-loop(inn))[None,:-1])*K,ao=.5)
        face(p,'mesh',(inn+A((0,.05,0)))*K,(0,-1,0),ao=.6)
    if d.lod<2:
        for a in {'a':(1.62,1.02,.60),'b':(1.50,1.00,.62),'c':(1.50,.95,.60)}[v]:
            t=vy(a); shut(p,S,[(.03,t),(.98,t)],o); studs(p,S,[(k,t+.007) for k in (.10,.22,.34,.46,.70,.90)],o,r=.005)
        if v=='b':
            # NACA for the brakes on the shelf side, and the fin that ends the waist.
            for s in SIDES: strut(p,'paint',(s*.600,.470,.300),(s*.612,.470,.318),.12,.10)


# --- engine cover --------------------------------------------------------------------------------------------------
COVERS={
 # Closed deck from the helmet to the axle with a slim spine.
 'a':[(1.262,[(0,.800),(.095,.796,.05),(.165,.690,.06),(.212,.606,.03),(.232,.560)]),(1.10,[(0,.806),(.100,.802,.05),(.172,.690,.06),(.226,.590,.05),(.246,.520)]),
      (.96,[(0,.800),(.108,.796,.05),(.188,.690,.06),(.262,.590,.06),(.290,.468)]),(.84,[(0,.788),(.112,.783,.05),(.198,.676,.06),(.350,.520,.05),(.382,.462)]),
      (.58,[(0,.768),(.116,.763,.05),(.205,.665,.06),(.352,.525,.05),(.372,.462)]),(.36,[(0,.745),(.108,.740,.05),(.195,.640,.06),(.320,.520,.05),(.318,.458)]),
      (.18,[(0,.640),(.072,.635,.04),(.125,.572,.05),(.172,.500,.04),(.182,.440)]),(-.02,[(0,.548),(.050,.543,.03),(.090,.505,.04),(.118,.455,.03),(.124,.405)])],
 # Turbo: broad, flat lid without an inlet, straight to the tail.
 'c':[(1.262,[(0,.722),(.135,.718,.05),(.180,.680,.05),(.216,.610,.03),(.232,.560)]),(1.10,[(0,.738),(.150,.734,.06),(.205,.690,.06),(.236,.590,.05),(.246,.520)]),
      (.96,[(0,.744),(.180,.740,.06),(.240,.690,.07),(.284,.580,.05),(.296,.468)]),(.84,[(0,.746),(.205,.742,.06),(.288,.686,.07),(.366,.560,.05),(.384,.462)]),
      (.58,[(0,.738),(.205,.733,.06),(.290,.672,.07),(.358,.550,.05),(.372,.462)]),(.36,[(0,.734),(.190,.728,.06),(.268,.662,.07),(.330,.550,.05),(.320,.458)]),
      (.12,[(0,.656),(.110,.650,.05),(.160,.600,.05),(.186,.520,.04),(.190,.440)]),(-.12,[(0,.590),(.075,.585,.04),(.110,.545,.04),(.124,.470,.03),(.126,.420)])]}


def cover(d,v):
    p=d.part('p_cover_'+v); saddle(d.cell,JOINT['ys'],(.478,.490,JOINT['z'],.522,.545),'cover',p,.0022)
    if v=='b': return bare(d,p)
    S=solid(p,'cover',A([section(*r) for r in COVERS[v]]),lod(p,34,20,11),lod(p,40,22,11),closed=False,ends=(0,0)); o=S.outward()
    # Rounded front against the headrest, and the open tail.
    e=S.G[0]; full=np.concatenate((e,(e*A((-1,1,1)))[::-1][1:])); c=full.mean(0)
    r1=c+(full-c)*A((.90,1,.90))+A((0,.022,0)); r2=c+(full-c)*A((.75,1,.75))+A((0,.030,0))
    with weld(p): emit(p,'cover',np.stack((full,c+(full-c)*A((.97,1,.97))+A((0,.013,0)),r1,r2)),out=(0,1,0)); face(p,'cover',r2,(0,1,0))
    e=S.G[-1]; full=np.concatenate((e,(e*A((-1,1,1)))[::-1][1:])); c=full.mean(0); i=c+(full-c)*A((.90,1,.90)); j=i+A((0,.10,0))
    emit(p,'cover',np.stack((full,i)),out=(0,-1,0)); emit(p,'shadow',np.stack((i,j)),out=(c-i)[None,:-1],ao=np.array([[.6],[.2]])); face(p,'shadow',j,(0,-1,0),ao=.15)
    if v=='a':
        # Small intakes tucked beside the hoop.
        n=lod(p,22,13,8); st=[((.178,1.365,.690),.040,.066),((.180,1.31,.690),.043,.070),((.168,1.18,.692),.044,.066),((.140,1.02,.690),.030,.040)]
        G=A([oval(c,w,h,n,.6) for c,w,h in st]); G[0,:,1]-=.30*(G[0,:,2]-.690)
        G=tube(p,'cover',G,lod(p,12,7,4)); mouth(p,'cover',G[0,:-1],(0,1,0),lip=.007,depth=.08,shrink=.86,core='mesh')
        b=np.linspace(.30,.60,3)
        if d.lod<2:
            for i_ in range(5): gill(p,S,(.40,.56,*sorted((float(S.v_of(.74-.055*i_,.5)),float(S.v_of(.705-.055*i_,.5))))),o,.008,mat='cover')
    else:
        # Two horns that feed the compressors, standing on the common deck.
        n=lod(p,24,14,8); st=[((.382,1.050,.532),.056,.052),((.381,.98,.530),.059,.056),((.366,.84,.525),.056,.052),((.330,.66,.525),.035,.040)]
        G=A([oval(c,w,h,n,.6) for c,w,h in st]); G=tube(p,'cover',G,lod(p,12,7,4)); mouth(p,'cover',G[0,:-1],(0,1,0),lip=.009,depth=.10,shrink=.85,core='mesh')
        if d.lod<2:
            for s in SIDES: strut(p,'cover',(s*.381,.965,.464),(s*.381,.965,.490),.10,.22)
            for i_ in range(6): gill(p,S,(.10,.34,*sorted((float(S.v_of(.80-.075*i_,.3)),float(S.v_of(.755-.075*i_,.3))))),o,.008,mat='cover')
    if d.lod<2:
        for y in (1.02,.42): t=float(S.v_of(y,.4)); shut(p,S,[(.001,t),(.97,t)],o)
        studs(p,S,[(.90,float(S.v_of(y,.6))) for y in (1.14,.98,.80,.64,.48,.32)],o,r=.006)


def bare(d,p):
    """Body ends behind the headrest; the V8 stands in the open under two mesh trumpet guards."""
    R=[(1.262,[(0,.764),(.110,.760,.06),(.170,.690,.07),(.214,.600,.03),(.230,.55)]),(1.14,[(0,.775),(.115,.770,.06),(.180,.690,.07),(.226,.600,.04),(.242,.53)]),(1.02,[(0,.762),(.112,.757,.06),(.180,.680,.07),(.232,.595,.04),(.246,.515)]),(.945,[(0,.735),(.105,.730,.06),(.170,.660,.06),(.224,.590,.04),(.240,.515)])]
    S=solid(p,'cover',A([section(*r) for r in R]),lod(p,30,18,10),lod(p,16,9,5),closed=False,ends=(0,0)); o=S.outward()
    for e,k in ((S.G[0],1),(S.G[-1],-1)):
        full=np.concatenate((e,(e*A((-1,1,1)))[::-1][1:])); c=full.mean(0); r1=c+(full-c)*A((.86,1,.86))+A((0,.035*k,0)); r2=c+(full-c)*A((.60,1,.60))+A((0,.050*k,0))
        with weld(p): emit(p,'cover',np.stack((full,c+(full-c)*A((.96,1,.96))+A((0,.018*k,0)),r1,r2)),out=(0,k,0)); face(p,'cover',r2,(0,k,0))
    # Guards: rounded gauze boxes on the trumpets.
    for s in SIDES:
        G=[]
        for y,k in ((.925,.86),(.905,1.),(.40,1.),(.380,.86)):
            G.append([(s*(.082+.046*signed(np.cos(a),.6)*k),y,.712+.030*signed(np.sin(a),.6)*k) for a in arc(lod(p,18,10,6))])
        with weld(p): emit(p,'mesh',A(G))
        for e,k in ((A(G)[0,:-1],1),(A(G)[-1,:-1],-1)): face(p,'mesh',e,(0,k,0))
        if d.lod<2:
            for y in (.86,.66,.45): p.hose('brushed',[(s*(.082+.048*signed(np.cos(a),.6)),y,.712+.032*signed(np.sin(a),.6)) for a in arc(12)[:-1]],.003,steps=5,closed=True)
    # Cold-air scoop for the alternator, low on one side of the headrest.
    if d.lod<2: studs(p,S,[(.86,float(S.v_of(y,.6))) for y in (1.20,1.08,.98)],o,r=.006)


# --- flow conditioners ---------------------------------------------------------------------------------------------
def boards(d,v):
    p=d.part('p_bargeboards_'+v); fl=lambda y,z:float(d.cell.flank(y,z))
    if v=='a':
        # Clean flanks: jacking lugs under the cell only.
        for s in SIDES: p.box('steel',(s*.215,2.46,.056),(.05,.07,.014),.003); p.rod('brushed',(s*.18,2.46,.050),(s*.25,2.46,.050),.008,steps=lod(p,10,7,4))
    if v=='b':
        # Guide plate ahead of the mouth on two stays.
        vane(p,'paint',[(.360,2.545,.045),(.385,2.45,.043),(.410,2.36,.043),(.425,2.285,.045)],[(.372,2.515,.215),(.392,2.44,.232),(.415,2.36,.230),(.428,2.300,.205)],thick=.008,bow=-.008,step=.04)
        for y,z in ((2.47,.18),(2.34,.18)): p.rod('steel',(-fl(y,z)+.01,y,z),(-(.384 if y>2.4 else .414),y,z),.007,steps=lod(p,9,6,4)); p.rod('steel',(fl(y,z)-.01,y,z),((.384 if y>2.4 else .414),y,z),.007,steps=lod(p,9,6,4))
        lay(p,'carbon',.050,[(.225,2.50,.01),(.405,2.45,.03),(.430,2.29,.02),(.235,2.27,.01)],.007)
    if v=='c':
        # The skirt goes on ahead of the pod, tied by a low strake.
        vane(p,'carbon',[(.660,2.44,.034),(.672,2.34,.032),(.676,2.22,.032),(.676,2.08,.032)],[(.664,2.425,.080),(.674,2.34,.110),(.677,2.22,.124),(.677,2.08,.126)],thick=.014,step=.05)
        for s in SIDES: p.rod('steel',(s*(fl(2.32,.12)-.01),2.32,.12),(s*.672,2.32,.090),.008,steps=lod(p,9,6,4),oval=.5,hint=(0,1,0))


# --- tunnels -------------------------------------------------------------------------------------------------------
#        y: roof
ROOF={'a':[(2.10,.262),(2.00,.186),(1.85,.122),(1.70,.092),(1.45,.088),(1.20,.108),(.90,.176),(.60,.258),(YK,.330)],
      'b':[(2.10,.262),(2.02,.180),(1.90,.112),(1.75,.082),(1.50,.078),(1.25,.080),(1.00,.112),(.70,.206),(YK,.330)],
      'c':[(2.10,.262),(2.00,.196),(1.85,.140),(1.70,.112),(1.50,.110),(1.25,.136),(.95,.196),(.62,.268),(YK,.330)]}


def floor(d,v):
    p=d.part('p_floor_'+v); R=Rule(ROOF[v])
    XI=Rule([(2.10,.246),(1.2,.240),(.95,.225),(.70,.196),(YK,.182)]); XO=Rule([(2.10,.668),(.62,.668),(.48,.632),(.40,.588),(YK,.582)])
    foot={'a':.055,'b':.055,'c':.066}[v]
    rows=[(y,float(XI(y)),float(XO(y)),.048,float(R(y)),foot,.045) for y in np.concatenate((np.linspace(2.10,.62,11),(.54,.46,.40,YK)))]
    vault(p,rows)
    # Sheet under the cell and the engine that joins both tunnels.
    lay(p,'carbon',.0500,[(0,2.66,0),(.13,2.66,.06),(.225,2.50,.06),(.250,2.12,.04),(.246,1.20,.04),(.232,.95,.04),(.196,.70,.04),(.186,YK-.001,.005),(0,YK-.001,0)],.008,step=.18)
    # Skirts.
    y0,y1=2.165,.410
    n=lod(p,26,13,5)
    if v=='a':
        plate(p,'raw',.676,[(y0,.032,.03),(y0,.190,.01),(y1,.190,.01),(y1,.032,.03)],.016,rim='raw',step=.5)
        for s in SIDES:
            p.box('ceramic',(s*.676,(y0+y1)/2,.0320),(.025,y0-y1-.05,.011),.002)
            p.box('shadow',(s*.6865,(y0+y1)/2,ZW-.001),(.006,y0-y1,.006))
            if d.lod==0:
                for y in np.linspace(y0-.10,y1+.10,9): p.rod('brushed',(s*.680,y,.085),(s*.6885,y,.085),.010,steps=8)
    if v=='b':
        plate(p,'ceramic',.677,[(y0,.036,.06),(y0,.150,.01),(y1,.150,.01),(y1,.036,.04)],.028,rim='ceramic',step=.5)
        if d.lod<2:
            for s in SIDES:
                for y in np.linspace(y0-.12,y1+.12,6 if d.lod else 12): p.box('graphite',(s*.6925,y,.105),(.006,.035,.045),.002)
    if v=='c':
        # Edge at 60 mm by the rules of 1981: daylight under the car.
        plate(p,'carbon',.684,[(y0,.064,.05),(y0,.150,.01),(y1,.150,.01),(y1,.064,.04)],.014,step=.5)
        for s in SIDES: p.box('rubber',(s*.684,(y0+y1)/2,.0645),(.022,y0-y1-.08,.009),.002)
    # Cheek that leads the wall in towards the inner face of the rear tyre.
    vane(p,'carbon',[(.686,.500,.050),(.655,.445,.050),(.600,.395,.050),(.590,YK,.050)],[(.686,.500,.250),(.655,.445,.310),(.600,.395,.325),(.590,YK,.330)],thick=.007,step=.06)


DIFF={'a':dict(end=.045,roof=[(YK,.330),(.20,.382),(.045,.432)],r=.045),
      'b':dict(end=-.350,roof=[(YK,.330),(.20,.360),(0,.402),(-.20,.442),(-.35,.462)],r=.060),
      'c':dict(end=-.095,roof=[(YK,.330),(.22,.372),(.05,.420),(-.095,.446)],r=.025)}


def diffuser(d,v):
    """Exits of the tunnels between wheels and gearbox."""
    p=d.part('p_diffuser_'+v); q=DIFF[v]; R=Rule(q['roof']); end=q['end']
    XI=Rule([(YK,.182),(.20,.172),(-.35,.150)]); XO=Rule([(YK,.582),(0,.578),(-.35,.560)])
    lift=Rule([(YK,.050),(.05,.052 if v!='b' else .056),(-.35,.150)]) if v!='a' else Rule([(YK,.050),(.0,.060),(-.35,.08)])
    ys=np.linspace(YK+.004,end,lod(p,9,6,4))
    rows=[(float(y),float(XI(y)),float(XO(y)),float(lift(y)),float(R(y)),float(lift(y)),q['r']) for y in ys]
    S=vault(p,rows,nv=(18,10,5),thick=.008)
    if v=='c':
        # Folded lip and one long strake a side.
        x=np.linspace(float(XI(end))+.03,float(XO(end))-.03,6); z=float(R(end))
        for s in SIDES:
            g=A([(a,end-.001,z-.002) for a in x]); 
            for k in (-1,1): emit(p,'raw',np.stack((g,g+A((0,-.006,.020))))*A((s,1,1)),out=(0,k,0))
        y=np.linspace(.30,end+.02,5); vane(p,'carbon',np.stack((np.full(5,.385),y,A([float(R(a))-.17 for a in y])),-1),np.stack((np.full(5,.385),y,A([float(R(a))-.001 for a in y])),-1),thick=.006)
    if v=='b':
        # Outer cheeks carried back under the wing, with a round corner, and the bridge over the gearbox.
        plate(p,'carbon',.566,[(.02,.400,.01),(-.10,.500,.05),(-.355,.500,.03),(-.355,.150,.05),(-.10,.075,.05),(.02,.070,.01)],.006)
        lay(p,'carbon',.4655,[(0,-.200,0),(.160,-.200,.01),(.160,-.350,.02),(0,-.350,0)],.007)
        for s in SIDES: p.rod('steel',(s*.07,-.24,.335),(s*.10,-.26,.463),.008,steps=lod(p,8,6,4))
    if v=='a':
        for s in SIDES: p.box('raw',(s*.376,.049,.434),(.34,.010,.016),.003)
    if d.lod<2 and v!='b':
        for s in SIDES: p.rod('steel',(s*.10,.12,.365),(s*.200,.12,float(R(.12))-.03),.008,steps=8)


# --- front wing ----------------------------------------------------------------------------------------------------
X=.735
def wings_front(d):
    wing=d.part('front_wing',(0,3.42,.12))
    plates={s:d.part('front_wing_ep_'+('l' if s<0 else 'r'),(s*X,3.35,.15),wing) for s in SIDES}
    def one(v):
        p=d.part('p_frontWing_'+v,tuple(wing.centre),wing)
        if v=='a':
            rows=[(0,3.500,.142,.218,5,.055,.11),(.12,3.500,.142,.218,5,.055,.11),(X-.004,3.448,.148,.188,5,.055,.11)]
            F=stack(Foil(rows,n=lod(p,10,6,3)),[dict(start=.125,chord=[(0,.086),(1,.074)],pitch=17,camber=.05,thick=.10,gap=.009,over=.010,rows=4,n=lod(p,6,4,3))],None,X-.004)
            for f in F: f.emit(p,'paint',both=True)
            F[-1].gurney(p,.005,both=True)
            for x in (.28,.50,.69): bracket(p,F[0],F[1],x)
            p.rod('steel',(-.20,3.330,.156),(.20,3.330,.156),.013,steps=lod(p,14,8,5))
            E=[(3.525,.090,.04),(3.500,.222,.05),(3.195,.222,.04),(3.195,.090,.03)]
            xe=X
        elif v=='b':
            f=Foil([(.130,3.265,.205,.180,9,.05,.11),(.330,3.255,.205,.170,9,.05,.11)],n=lod(p,5,4,3)); f.emit(p,'paint',both=True); f.gurney(p,.008,both=True)
            p.rod('steel',(-.20,3.20,.208),(.20,3.20,.208),.011,steps=lod(p,12,8,5))
            E=[(3.275,.175,.02),(3.262,.250,.03),(3.070,.268,.03),(3.070,.190,.02)]; xe=.330
        else:
            rows=[(0,3.585,.098,.290,4,.05,.10),(.30,3.585,.098,.290,5,.055,.105),(X-.004,3.585,.100,.290,5,.055,.105)]
            F=stack(Foil(rows,sym=True,n=lod(p,14,9,5)),[],None,X)
            F[0].emit(p,'paint')
            g=stack(Foil([(.18,*rows[1][1:]),(X-.004,*rows[2][1:])],n=6),[dict(start=.200,chord=.095,pitch=22,camber=.055,thick=.10,gap=.010,over=.010,rows=4,n=lod(p,6,4,3))],None,X-.004)
            g[1].emit(p,'paint',both=True); g[1].gurney(p,.007,both=True)
            for x in (.32,.52,.69): bracket(p,g[0],g[1],x)
            for s in SIDES: strut(p,'carbon',(s*.050,3.46,.090),(s*.050,3.46,.150),.12,.12)
            E=[(3.600,.060,.03),(3.585,.235,.06),(3.180,.245,.03),(3.180,.060,.02)]; xe=X
        for s in SIDES:
            e=d.part(f'p_frontWing_{v}_ep_{"l" if s<0 else "r"}',tuple(plates[s].centre),plates[s])
            plate(e,'paint',s*(xe+.0035),E,.007,both=False,step=.10)
            if v=='c' and d.lod<2: e.box('rubber',(s*(xe+.0035),3.39,.052),(.007,.38,.018),.002)
            if d.lod==0:
                for y,z in {'a':((3.40,.155),(3.31,.170),(3.24,.190)),'b':((3.20,.215),(3.12,.228)),'c':((3.48,.115),(3.36,.128),(3.24,.150))}[v]: e.rod('brushed',(s*(xe+.006),y,z),(s*(xe+.010),y,z),.008,steps=8)
    return one


# --- rear wing -----------------------------------------------------------------------------------------------------
XR=.494
def rear(d,v):
    p=d.part('p_rearWing_'+v); n=lod(p,14,9,5)
    def pair_(y,z,c,t,ch,pt,over=.014,gap=.014,cam=.065):
        F=stack(Foil([(0,y,z,c,t,cam,.115),(XR,y,z,c,t,cam,.115)],sym=True,n=n),[dict(start=-XR,chord=ch,pitch=pt,camber=.06,thick=.10,gap=gap,over=over,rows=5,n=n)],None,XR)
        for f in F: f.emit(p,'paint')
        for x in (0,.29): bracket(p,F[0],F[1],x); x and bracket(p,F[0],F[1],-x)
        return F
    if v=='a':
        F=pair_(-.310,.800,.325,6,.092,20); F[-1].gurney(p,.006)
        E=[(-.292,.650,.05),(-.300,.898,.05),(-.720,.898,.03),(-.720,.735,.03),(-.500,.640,.08)]
        plate(p,'alloy',0,[(-.130,.330,.01),(-.170,.470,.06),(-.385,.796,.02),(-.565,.812,.02),(-.450,.640,.10),(-.325,.300,.03)],.013,both=False,holes=[slot(-.275,.520,.09,.055,58),slot(-.385,.690,.08,.05,58)])
    elif v=='b':
        F=pair_(-.300,.772,.295,8,.120,26); F[-1].gurney(p,.008)
        E=[(-.215,.452,.05),(-.295,.898,.05),(-.720,.898,.03),(-.720,.440,.05)]
        for z,y in ((.470,-.30),): p.rod('steel',(-XR,y,z),(XR,y,z),.013,steps=lod(p,12,8,5))
        for s in SIDES:
            p.rod('steel',(s*.05,-.20,.345),(s*.17,-.30,.470),.010,steps=lod(p,9,6,4)); p.rod('steel',(s*.05,-.28,.325),(s*.17,-.30,.470),.010,steps=lod(p,9,6,4))
            p.rod('steel',(s*.070,-.300,.468),(s*.070,-.420,.775),.010,steps=lod(p,9,6,4))
    else:
        F=pair_(-.225,.728,.370,12,.155,34); F[-1].gurney(p,.020)
        E=[(-.150,.540,.06),(-.165,.895,.05),(-.722,.898,.03),(-.722,.505,.05),(-.250,.500,.06)]
        solid(p,'alloy',[(y,[(0,z1),(.021,z1,.008),(.021,z0,.008),(0,z0)]) for y,z0,z1 in ((-.12,.330,.420),(-.18,.330,.560),(-.27,.430,.722),(-.36,.560,.742),(-.44,.660,.752),(-.48,.715,.760))],lod(p,14,9,5),lod(p,14,8,4),closed=False)
        if d.lod<2:
            for s in SIDES: p.rod('steel',(s*.02,-.30,.60),(s*.30,-.42,.752),.007,steps=lod(p,8,6,4))
    plate(p,'paint',XR+.003,E,.006)
    if d.lod==0: rivets(p,[(XR+.0065,y,z) for y,z in ((-.40,.82),(-.52,.832),(-.62,.85))],(1,0,0),r=.008)


# --- running gear --------------------------------------------------------------------------------------------------
def finish(d):
    p=wipe(d.part('suspension')); fl=lambda y,z:float(d.cell.flank(y,z))-.010
    f=lambda y:min(fl(min(y,2.80),.35),.225)-.02*max(0,(y-2.8)/.1)
    arm(p,(f(2.70),2.70,.400),(.745,2.705,.415),.062,.50,mat='steel',flare=1.3)
    link(p,(f(2.50),2.50,.385),(.710,2.690,.410),.011)
    link(p,(f(2.80),2.80,.130),(.752,2.705,.160),.0145); link(p,(f(2.42),2.42,.130),(.748,2.690,.160),.0145)
    link(p,(f(2.79),2.79,.300),(.750,2.820,.310),.010)
    r=.329; xo=.606
    arm(p,(.120,-.035,.470),(xo,-.005,.470),.066,.52,mat='steel',flare=1.25)
    link(p,(.150,.28,.455),(xo-.01,.03,.470),.012)
    arm(p,(.095,.115,.175),(xo,.085,.195),.080,.24,mat='steel',flare=1.15); arm(p,(.085,-.160,.180),(xo,-.100,.195),.070,.24,mat='steel',flare=1.15)
    n=lod(p,18,10,6)
    for s in SIDES:
        p.rod('steel',(s*.100,0,.300),(s*.640,0,r),.021,steps=n); p.rod('raw',(s*.100,0,.300),(s*.165,0,.303),.050,.036,steps=n); p.rod('raw',(s*.540,0,r-.002),(s*.610,0,r),.036,.050,steps=n)
        p.box('alloy',(s*(xo+.012),0,r),(.05,.13,.33),.015)
