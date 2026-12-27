"""1976-1977: three-litre V8 in the open, wedge or shovel noses, separate radiators, tall rear tyres, no tunnels.

Dimensions from docs/manager/own-car/e1976-e1994.md, section 1. y=0 rear axle, y=2.60 front axle. Junctions: the nose
starts at y=2.72, pods and covers meet the cell on a short strap behind the driver, everything else hangs from the fixed car.
"""
from .kit import *          # noqa: F401,F403
from .chassis import *      # noqa: F401,F403
from .chassis import outline
from ._e1976 import *       # noqa: F401,F403

WB=2.60; F=lambda n: WB+n*.001
SPEC=dict(year=1976,supplier='goodyear',wheelbase=WB,width=2.03,front=.88,rear=.72,wingF=1.43,wingR=1.0,topR=.82,floorZ=.050,
          headAt=.4808,rimZ=.60,coaming=.60,hoop=.93,lowNose=True,form={'rearPickUp':.41,'armTone':'steel'},special=[])

#        y    top   crown half, shoulder z, half, foot half, belly
CELL=[(y,[(0,zt),(xc,zt-.004,.07),(xs,zs,.045),(xb+.012,zs-.10,.10),(xb,zb,.030),(0,zb)]) for y,zt,xc,zs,xs,xb,zb in (
    (.880,.560,.16,.520,.285,.330,.060),(1.00,.592,.17,.552,.285,.334,.060),(1.20,.598,.19,.575,.290,.336,.060),(1.45,.600,.19,.580,.288,.334,.060),
    (1.68,.622,.17,.576,.276,.326,.060),(1.84,.652,.14,.560,.262,.316,.060),(2.00,.618,.14,.532,.250,.308,.060),(2.22,.528,.15,.492,.244,.298,.061),
    (2.45,.472,.16,.452,.236,.288,.062),(2.60,.442,.17,.426,.230,.282,.063),(2.72,.414,.17,.400,.224,.276,.063))]
OPENING=[(1.074,0),(1.090,.105),(1.130,.165),(1.220,.186),(1.400,.192),(1.580,.186),(1.690,.160),(1.750,.118),(1.785,.064),(1.800,0)]
BULK=2.72
YE,YG=.860,.315             # engine, front and rear faces
VIEWS={'bargeboards':((1,.42,.10),(.3,1.25,.22),2.7,0),'floor':((.80,.75,-.16),(.1,1.35,.22),3.2,0),'diffuser':((.40,-1,-.10),(0,.15,.24),1.7,0)}


def strapline(d,n=14):
    """Where covers and pods grip the cell: the shoulder behind the driver."""
    return [(float(d.cell.flank(y,.512)),y,.512) for y in np.linspace(.90,1.02,n)]


def tray(d,x,y):
    return .058 if x<.56 and y<1.05 else 0.


def build(d):
    p=d.part('p_tub')
    d.cell=Tub(tubrows(CELL),OPENING); d.cell.build(d,p,lip=.014)
    d.guide['nose']=d.cell.guide()
    d.joints['bulkhead']=[(s*q[0],q[1],q[2]) for s in SIDES for q in d.cell.S.at(np.linspace(.02,.98,14),[1.])[0].tolist()]
    d.joints['seam']=[(s*x,y,z) for s in SIDES for x,y,z in strapline(d)]
    dressing(d,p); engine(d); mirrors(d)
    fw=wings_front(d)
    for v in 'abc':
        nose(d,v); sidepod(d,v); cover(d,v); boards(d,v); floor(d,v); diffuser(d,v); fw(v); rear(d,v)


def strap(d,p,mat):
    """Aluminium lip of the panel over the edge of the cell."""
    P=A(strapline(d,9)); ys=P[:,1]
    G=[]
    for z in (.478,.496,.512,.528,.540):
        G.append(np.stack(([float(d.cell.flank(y,z))+.0015 for y in ys],ys,np.full(len(ys),z)),-1))
    for s in SIDES: emit(p,mat,A(G)*A((s,1,1)),out=(s,0,.2))


def dressing(d,p):
    S=d.cell.S; o=S.outward()
    p.box('raw',(0,1.45,.068),(.10,.10,.018)); perspex(d,p,1.90,.215,.25,.085)
    if d.lod<2:
        # Riveted seams of the monocoque, the fuel filler and the front bulkhead line.
        for y in (1.06,1.92,2.30,BULK-.006):
            v=float(d.cell.v(y)); shut(p,S,[(.06 if y<1.8 else .001,v),(.97,v)],o,n=lod(p,34,16,2))
        if d.lod==0:
            for y in (1.045,1.905,2.315):
                v=float(d.cell.v(y)); studs(p,S,[(u,v) for u in np.linspace(.30,.72,9)],o,r=.0032)
        q=d.part('Tub • fittings')
        for s in SIDES:
            q.rod('brushed',(s*.215,2.02,.545),(s*.222,2.02,.584),.030,steps=lod(q,18,10,6))


def engine(d):
    p=d.part('Gearbox • crash structure')
    vee(p,YE,YG,trumpets=.708,pipes=[(.232,.235,.300),(.240,.05,.312),(.245,-.12,.325),(.248,-.255,.332)],tail=.043)
    # Gearbox: bell housing, narrow case with its side plate, and the selector at the end.
    n=lod(p,20,12,7)
    S=solid(p,'graphite',[(y,[(0,zt),(w*.82,zt,.03),(w,mix(zt,zb,.45),.05),(w*.72,zb,.03),(0,zb)]) for y,w,zt,zb in
        ((YG+.01,.170,.440,.078),(YG-.03,.165,.434,.080),(.225,.150,.420,.083),(.15,.118,.372,.088),(.04,.112,.352,.090),(-.16,.108,.346,.092),(-.22,.104,.340,.094),(-.30,.090,.318,.108),(-.33,.082,.306,.116))],n,lod(p,24,13,7),closed=False)
    if d.lod<2:
        o=S.outward()
        for y in (.055,-.155,-.225): shut(p,S,[(.0001,float(S.v_of(y))),(.999,float(S.v_of(y)))],o,mat='brushed',width=.012)
        # Cross beam that carries dampers and wing, oil tank round the bell housing, starter and battery cable.
        for s in SIDES:
            p.rod('black',(0,-.075,.385),(s*.400,-.055,.455),.020,.014,steps=lod(p,12,8,5)); p.rod('black',(s*.06,-.075,.330),(s*.290,-.060,.430),.012,steps=lod(p,10,7,5))
            p.box('brushed',(s*.09,.10,.345),(.06,.10,.09),.012)
        p.box('black',(0,-.08,.365),(.13,.09,.07),.010)
        p.rod('red',(0,-.335,.255),(0,-.365,.255),.032,steps=lod(p,18,10,6)); p.rod('steel',(0,-.325,.180),(0,-.375,.180),.020,steps=lod(p,14,8,5))
        p.box('alloy',(0,.225,.468),(.25,.13,.11),.018); p.rod('black',(.06,.225,.515),(.06,.225,.545),.026,steps=lod(p,16,9,6))
    lamp(p,(0,-.385,.300),.060,.045,rows=3,cols=4)
    p.box('black',(0,-.345,.300),(.05,.07,.05))
    rollhoop(d,p,1.000,.218,.140,.930,foot=.53,stays=(.120,.60,.560))


def mirrors(d):
    p=d.part('p_mirrors'); q=d.part('Mirrors • glass')
    for s in SIDES:
        housing(p,q,(s*.352,1.705,.655),.135,.066,.055,skew=-s*.01,square=.42)
        p.rod('steel',(s*.225,1.74,.578),(s*.315,1.735,.645),.0065,steps=lod(p,8,6,4))
        p.rod('steel',(s*.245,1.68,.572),(s*.330,1.725,.638),.0050,steps=lod(p,8,6,4))


# --- nose ----------------------------------------------------------------------------------------------------------
def deckrow(y,zt,xc,zs,xs,xb,zb,rc=.06,rs=.025):
    return (y,[(0,zt),(xc,zt-.002,rc),(xs,zs,rs),(mix(xs,xb,.5)+.001,mix(zs,zb,.5),.05),(xb,zb,.020),(0,zb)])


NOSES={
 # Shovel: flat blade as wide as the pedals box is high, a hump over the steering rack.
 'a':dict(rows=[deckrow(2.80,.398,.165,.368,.240,.282,.063),deckrow(2.90,.374,.165,.322,.312,.324,.064),deckrow(3.02,.342,.16,.288,.341,.346,.066,.09),deckrow(3.22,.270,.155,.232,.343,.348,.068,.09),
                deckrow(3.36,.208,.15,.182,.343,.348,.072,.08)],tip=deckrow(3.482,.140,.15,.132,.340,.342,.088,.05,.012),flat=.05,round=.020),
 # Chisel: narrow, straight-sided, blunt across.
 'b':dict(rows=[deckrow(2.80,.392,.185,.380,.232,.268,.062,.04),deckrow(3.00,.332,.180,.322,.218,.242,.060,.04),deckrow(3.20,.264,.168,.255,.198,.216,.064,.04),deckrow(3.36,.205,.158,.197,.184,.196,.074,.04)],
          tip=deckrow(3.470,.146,.140,.140,.168,.176,.098,.03,.010),flat=.10,round=.016)}


def nose(d,v):
    p=d.part('p_nose_'+v)
    if v=='c': return nose_c(d,p)
    q=NOSES[v]
    S=snout(d.cell,q['rows'],q['tip'],q['flat'],q['round'])
    skin(p,'nose',S,lod(p,46,32,14),lod(p,44,24,12)); o=S.outward()
    if d.lod==2: return
    y0=3.02 if v=='a' else 2.98
    t=float(S.v_of(y0,.1)); shut(p,S,[(.0001,t),(.97,t)],o); studs(p,S,[(u,t-.014) for u in (.08,.24,.38,.52)],o,r=.006)
    if v=='a':
        # Outlet of the pedal box on the hump, and brake cooling ducts under it.
        a,b=find(S,x=.045,y=2.90,u=(0,.4)),find(S,x=.045,y=2.80,u=(0,.4))
        vs_=sorted((a[1],b[1]))
        for s in SIDES: strut(p,'raw',(s*.10,2.86,.383),(s*.10,2.80,.396),.06,.12)
    if v=='b':
        for s in SIDES: p.rod('brushed',(s*.186,3.05,.205),(s*.232,3.05,.205),.019,steps=lod(p,14,8,5))


def nose_c(d,p):
    """Water radiator in the nose: two mouths and two outlets on the deck."""
    R=[deckrow(2.80,.402,.18,.386,.246,.290,.062),deckrow(2.94,.368,.21,.350,.290,.316,.062),deckrow(3.10,.334,.235,.318,.328,.342,.064),deckrow(3.28,.296,.245,.282,.340,.350,.070),
       deckrow(3.40,.270,.242,.258,.336,.344,.084),deckrow(3.445,.260,.240,.249,.332,.338,.092)]
    S=Surf(np.concatenate([d.cell.N[-1:]]+[section(*r)[None] for r in R]))
    o=S.outward()
    u0,u1=find(S,x=.045,y=3.0,u=(0,.4))[0],find(S,x=.232,y=2.98,u=(0,.4))[0]
    hole=(u0,u1,*sorted((float(S.v_of(3.115,.15)),float(S.v_of(2.915,.15)))))
    us,vs,G=skin(p,'nose',S,lod(p,38,22,11),lod(p,36,20,10),holes=[hole])
    well(p,S,hole,o,depth=.085,slats=3,tilt=30,lip=.016,mat='nose',reverse=True,width=.050)
    # The mouths take the upper part of the face; the chin below them carries the roots of the wing.
    e=G[-1]; i=int(np.argmax(e[:,2]<.166)); t=(e[i-1,2]-.166)/(e[i-1,2]-e[i,2]); c=e[i-1]+(e[i]-e[i-1])*t
    chin=np.concatenate((c[None],e[i:])); face(p,'nose',np.concatenate((chin,(chin*A((-1,1,1)))[::-1][1:])),(0,1,0))
    foot=np.linspace(c,A((.026,c[1],.166)),lod(p,7,4,3)); e=np.concatenate((e[:i],foot[:-1])); k=e[:,0]>.030
    a,b=e[k][0],e[k][-1]
    f=np.concatenate((A([(.026,a[1],a[2]+.001)]),e[k],A([(.026,b[1],b[2])])))
    m=lod(p,6,3,2); post=np.stack((np.full(m-1,.026),np.linspace(f[-1,1],f[0,1],m+1)[1:-1],np.linspace(f[-1,2],f[0,2],m+1)[1:-1]),-1)
    mouth(p,'nose',np.concatenate((f,post)),(0,1,0),lip=.0095,depth=.16,shrink=.96,fins=16,drop=(0,0,.01))
    # Splitter between the mouths.
    z=np.linspace(f[-1,2],f[0,2],lod(p,7,4,3)); y=np.linspace(f[-1,1],f[0,1],len(z))
    q=[np.stack((np.full(len(z),x),y+dy,z),-1) for x,dy in ((-.0262,0.),(-.020,.0075),(0,.010),(.020,.0075),(.0262,0.))]
    emit(p,'nose',A(q),out=(0,1,0))
    if d.lod<2:
        t=float(S.v_of(3.20,.1)); shut(p,S,[(.0001,t),(.97,t)],o); studs(p,S,[(a_,t+.012) for a_ in (.08,.24,.4,.55)],o,r=.006)


# --- pods ----------------------------------------------------------------------------------------------------------
def ringrow(y,xi,xo,zt,zb,r=.04,lean=0.,ri=.02,slant=0.,crown=0.,drop=0.,rb=.022):
    """Right-hand box: inner top, outer top, outer foot, inner foot. slant sweeps its outer side rearwards."""
    k=slant/max(1e-6,.30)
    return (y,[(xi,zt+crown,ri),(xo-lean,zt-drop,r,-k*(xo-lean-xi)),(xo,zb,rb,-k*(xo-xi)),(xi,zb,.004)])


def sidepod(d,v):
    p=d.part('p_sidepods_'+v); strap(d,p,'paint')
    if v=='a': hip(d,p)
    if v=='b': slab(d,p)
    if v=='c': tank(d,p)


def hip(d,p):
    """Radiators on the hips: two short ducts that open beside the shoulders of the driver and end before the tyre."""
    R=[ringrow(1.075,.300,.560,.470,.075,.045,slant=.115),ringrow(1.02,.305,.585,.482,.070,.05,slant=.105),ringrow(.92,.312,.632,.505,.064,.05,slant=.06),ringrow(.80,.330,.662,.522,.062,.05,slant=.02),
       ringrow(.64,.352,.662,.518,.062,.055),ringrow(.50,.365,.646,.492,.062,.055),ringrow(.425,.368,.636,.470,.064,.05)]
    S=solid(p,'paint',R,lod(p,40,24,12),lod(p,26,14,8),ends=(0,0)); o=S.outward()
    G=S.G
    mouth(p,'paint',G[0,:-1],(0,1,0),lip=.013,depth=.12,shrink=.97,core='carbon')
    mouth(p,'paint',G[-1,:-1],(0,-1,0),lip=.007,depth=.05,shrink=.97)
    # The core stands across the duct, turned 25 degrees from the direction of travel.
    grid_core(p,((.318,.985,.090),(.585,.800,.090),(.585,.800,.455),(.318,.985,.455)),fins=22,axis=(0,1,0))
    if d.lod<2:
        for y in (.90,.52):
            u=[find(S,x=.40,y=y,u=(0,.4))[0],.62]; t=float(S.v_of(y,.3)); shut(p,S,[(u[0],t),(u[1],t)],o)
        studs(p,S,[(q,float(S.v_of(.885,.3))) for q in (.22,.30,.38,.5)],o,r=.006)
        # Stay to the engine and header tank with its cap.
        for s in SIDES:
            p.rod('steel',(s*.300,.60,.535),(s*.385,.60,.500),.009,steps=8)
            p.rod('alloy',(s*.420,.60,.512),(s*.560,.60,.512),.030,steps=lod(p,16,9,6)); p.rod('red',(s*.49,.60,.538),(s*.49,.60,.553),.018,steps=lod(p,14,8,5))


def slab(d,p):
    """Long flat-sided pod from the pedals to the tyre: submerged duct in the flank and a louvred outlet on the roof."""
    R=[ringrow(1.985,.290,.640,.335,.082,.03,crown=.02),ringrow(1.90,.292,.655,.362,.066,.022,crown=.02),ringrow(1.60,.310,.657,.396,.060,.020,crown=.012),ringrow(1.20,.318,.657,.404,.060,.020,crown=.010),ringrow(.95,.318,.657,.404,.060,.020,crown=.01),
       ringrow(.80,.345,.656,.404,.060,.020,crown=.01),ringrow(.60,.360,.650,.402,.060,.020,crown=.01),ringrow(.440,.362,.642,.398,.062,.020,crown=.01)]
    N=rows_net(R,True,(.030,0)); S0=Surf(N); o=S0.outward()
    a0,a1=find(S0,z=.312,x=None,y=1.3,u=(.30,.62))[0],find(S0,z=.150,y=1.3,u=(.30,.62))[0]
    side=(a0,a1,*sorted((float(S0.v_of(1.66,.45)),float(S0.v_of(1.22,.45)))))
    b0,b1=find(S0,x=.380,y=.9,u=(.02,.33))[0],find(S0,x=.610,y=.9,u=(.02,.33))[0]
    roof=(b0,b1,*sorted((float(S0.v_of(1.02,.2)),float(S0.v_of(.68,.2)))))
    S=solid(p,'paint',N,lod(p,42,24,12),lod(p,40,20,9),holes=[side,roof],ends=(1,0))
    naca(p,S,side,o,depth=.070,mat='paint')
    well(p,S,roof,o,depth=.055,slats=4,tilt=34,lip=.018,mat='paint',width=.075)
    mouth(p,'paint',S.G[-1,:-1],(0,-1,0),lip=.006,depth=.05,shrink=.98)
    if d.lod<2:
        for y in (1.76,1.10): t=float(S.v_of(y,.3)); shut(p,S,[(.10,t),(.62,t)],o)
        studs(p,S,[(a0-.02,float(S.v_of(y,.4))) for y in (1.88,1.70,1.45,1.15,.95,.75,.55)],o,r=.005)


def tank(d,p):
    """Deformable flank round the fuel cell: a rounded, leaning wall without any opening."""
    r=lambda y,xi,xo,zt,zb,k=.06:ringrow(y,xi,xo,zt,zb,k,lean=.055,crown=.035,rb=.03)
    R=[r(1.93,.285,.470,.340,.085),r(1.80,.290,.520,.372,.068),r(1.50,.310,.556,.392,.060),r(1.15,.316,.570,.396,.060),r(.95,.318,.572,.394,.060),r(.80,.335,.572,.388,.060),r(.60,.350,.566,.372,.060),r(.46,.350,.552,.345,.066)]
    S=solid(p,'paint',R,lod(p,36,22,12),lod(p,34,18,9),bull=(.055,.045)); o=S.outward()
    if d.lod<2:
        for y in (1.62,1.08,.72): t=float(S.v_of(y,.3)); shut(p,S,[(.05,t),(.66,t)],o)
        if d.lod==0:
            for y in (1.635,1.095,.705): studs(p,S,[(u,float(S.v_of(y,.3))) for u in np.linspace(.12,.60,10)],o,r=.0035)
        # Fire bottle pull and the oil cooler that sits behind the flank.
        grid_core(p,((.375,.440,.10),(.545,.440,.10),(.545,.440,.29),(.375,.440,.29)),fins=12,axis=(0,-1,0))


# --- engine cover --------------------------------------------------------------------------------------------------
def humprow(y,zt,xc,zs,xs,zb,r=.05,rs=.05):
    return (y,[(0,zt),(xc,zt-.003,r),(xs,zs,rs),(xs*.97,zb,.018),(0,zb)])


def cover(d,v):
    p=d.part('p_cover_'+v); strap(d,p,'cover')
    if v=='a': ears(d,p)
    if v=='b': tee(d,p)
    if v=='c': tower(d,p)
    # Fairing behind the head that ties the box to the cell.
    if v!='c':
        S=solid(p,'cover',[humprow(1.035,.690,.10,.62,.165,.55,.06,.05),humprow(1.00,.735,.11,.63,.175,.55,.06,.05),humprow(.90,.745,.11,.63,.180,.53,.06,.05),humprow(.80,.730,.11,.63,.180,.56,.06,.05)],lod(p,22,13,7),lod(p,10,6,4),closed=False,bull=(.02,0))


def ears(d,p):
    """Two oval ears beside the helmet that run into a low plenum over the trumpets."""
    R=[humprow(.930,.792,.14,.735,.232,.640,.06,.06),humprow(.80,.806,.14,.742,.240,.632,.07,.06),humprow(.62,.796,.125,.735,.225,.632,.07,.06),humprow(.46,.770,.115,.722,.198,.634,.06,.05),humprow(.36,.738,.10,.702,.165,.636,.05,.04),humprow(.300,.700,.08,.678,.130,.640,.04,.03)]
    S=solid(p,'cover',R,lod(p,26,16,9),lod(p,26,14,7),closed=False,bull=(.03,.025)); o=S.outward()
    st=[((.178,1.150,.668),.050,.100),((.180,1.09,.670),.054,.104),((.172,.97,.690),.056,.094),((.140,.83,.715),.060,.070),((.115,.72,.725),.050,.050)]
    n=lod(p,28,16,9); G=[]
    for c,w,h in st: G.append(oval(c,w,h,n,.62))
    G=A(G); G[0,:,1]-=.22*(G[0,:,2]-.668)                       # the mouths lean back
    G=tube(p,'cover',G,lod(p,18,10,5)); mouth(p,'cover',G[0,:-1],(0,1,0),lip=.009,depth=.10,shrink=.86,core='mesh')
    if d.lod<2:
        for y in (.86,.52): t=float(S.v_of(y,.3)); shut(p,S,[(.001,t),(.62,t)],o)
        studs(p,S,[(.42,float(S.v_of(y,.4))) for y in (.88,.74,.60,.46)],o,r=.006)
        for s in SIDES: strut(p,'carbon',(s*.225,1.03,.585),(s*.20,1.03,.60),.05,.2)


def tee(d,p):
    """Low box with a flat, wide mouth on each side of the hoop."""
    row=lambda y,zt,xc,zs,xs,zb,r=.05,rs=.04:humprow(y,zt,xc,zs,xs,zb,r,rs)
    R=[row(.975,.826,.300,.808,.395,.680),row(.93,.832,.290,.812,.392,.668),row(.80,.838,.250,.808,.352,.640),row(.66,.830,.200,.788,.292,.632),row(.50,.788,.140,.742,.216,.634),row(.37,.745,.11,.708,.170,.638),row(.300,.705,.08,.685,.130,.642)]
    N=rows_net(R,False,(0,.02)); S=solid(p,'cover',N,lod(p,30,18,10),lod(p,26,14,7),closed=False,ends=(0,1)); o=S.outward()
    e=S.G[0]; k=e[:,0]>.115
    f=e[k]; f=np.concatenate((A([(.112,f[0,1],f[0,2]+.0004)]),f,A([(.112,f[-1,1],f[-1,2])])))
    m=lod(p,5,3,2); post=np.stack((np.full(m-1,.112),np.full(m-1,f[0,1]),np.linspace(f[-1,2],f[0,2],m+1)[1:-1]),-1)
    mouth(p,'cover',np.concatenate((f,post)),(0,1,0),lip=.010,depth=.16,shrink=.88,core='mesh',drop=(-.03,0,0))
    # Closed centre behind the hoop.
    z=np.linspace(f[-1,2],f[0,2],5); q=[np.stack((np.full(5,x),np.full(5,.975)+dy,z),-1) for x,dy in ((-.113,-.002),(-.10,.012),(0,.018),(.10,.012),(.113,-.002))]
    emit(p,'cover',A(q),out=(0,1,0))
    if d.lod<2:
        t=float(S.v_of(.72,.3)); shut(p,S,[(.001,t),(.62,t)],o); studs(p,S,[(.40,float(S.v_of(y,.4))) for y in (.90,.76,.62,.48)],o,r=.006)


def tower(d,p):
    """Tall airbox, legal until April 1976: oval mouth above the helmet, waist round the hoop and a wedge tail."""
    row=lambda y,ztop,wt,zw,ww,zs,ws,zb=.560:(y,[(0,ztop),(wt*.80,ztop-.004,.055),(wt,mix(ztop,zw,.45),.06),(ww,zw,.06),(ws*.92,zs,.05),(ws,zb,.02),(0,zb)])
    R=[row(1.050,1.150,.136,.860,.165,.640,.232),row(.99,1.158,.140,.860,.168,.645,.236),row(.86,1.140,.128,.850,.162,.660,.240),row(.68,1.050,.100,.825,.148,.665,.236),row(.50,.900,.074,.775,.122,.660,.205),row(.36,.775,.052,.715,.092,.650,.160),row(.30,.715,.040,.685,.070,.645,.130)]
    N=rows_net(R,False,(0,.02))
    N[0,:,1]+=.050*ease(N[0,:,2],.86,1.14)-.02*(1-ease(N[0,:,2],.60,.70))
    S=solid(p,'cover',N,lod(p,40,24,12),lod(p,34,18,9),closed=False,ends=(0,1)); o=S.outward()
    airbox(p,S.G[0][::-1],.585,(.104,.086,1.050,.46,.10),lip=.013,lead=.018,depth=.18,drop=.05)
    if d.lod<2:
        for y in (.90,.55): t=float(S.v_of(y,.3)); shut(p,S,[(.001,t),(.80,t)],o)
        studs(p,S,[(.80,float(S.v_of(y,.7))) for y in (.94,.80,.66,.52,.38)],o,r=.006)


# --- what stood around the floor -----------------------------------------------------------------------------------
def boards(d,v):
    p=d.part('p_bargeboards_'+v)
    if v=='a':
        # Nothing but the jacking lugs and the towing eye under the cell.
        for s in SIDES:
            p.box('steel',(s*.235,2.30,.056),(.05,.07,.012),.003); p.rod('brushed',(s*.20,2.30,.052),(s*.27,2.30,.052),.008,steps=lod(p,10,7,4))
    if v=='b':
        # V-shaped rubber skirt hung under the cell, point forwards.
        P=[(0,2.36),(.12,2.26),(.27,2.06),(.38,1.80),(.50,1.50)]
        vane(p,'rubber',[(x,y,.026) for x,y in P],[(x*.98,y+.012,.066) for x,y in P],thick=.006,step=.06)
        lay(p,'raw',.0595,[(-.04,2.39,.02),(.04,2.39,.02),(.28,2.08,.05),(.39,1.81,.05),(.512,1.50,.01),(.47,1.49,.01),(.35,1.77,.05),(.23,2.03,.05),(0,2.31,.03),(-.23,2.03,.05),(-.35,1.77,.05),(-.47,1.49,.01),(-.512,1.50,.01),(-.39,1.81,.05),(-.28,2.08,.05)],.006,both=False)
    if v=='c':
        # Kick-up in front of the rear tyre with its side cheek.
        n=lod(p,8,5,2); t=np.linspace(0,1,n+1); y=.440-.090*t; z=.056+.200*t**1.25
        G=np.stack([np.stack((np.full(n+1,x),y,z),-1) for x in (.475,.585,.693)])
        for s in SIDES:
            K=A((s,1,1)); emit(p,'carbon',G*K,out=(0,-.3,-1)); emit(p,'paint',(G+A((0,.003,.006)))*K,out=(0,.3,1))
            emit(p,'raw',np.stack((G[:,-1],G[:,-1]+A((0,.003,.006))))*K,out=(0,-1,.5))
        plate(p,'paint',.6955,[(.520,.050,.01),(.500,.110,.03),(.40,.282,.02),(.342,.282,.01),(.342,.240,.01),(.44,.050,.01)],.006)
        if d.lod<2:
            for s in SIDES: p.rod('steel',(s*.560,.362,.225),(s*.560,.425,.060),.006,steps=8)


def floor(d,v):
    p=d.part('p_floor_'+v)
    top=.0600; th=.010
    cone=[(0,2.60,0),(.150,2.60,.05),(.262,2.40,.05),(.300,2.10,.05),(.312,1.12,.05),(.360,1.055,.04),(.575,.985,.05),(.592,.80,.05),(.590,.422,.015),(0,.422,0)]
    if v=='c':
        # Wedge: lower at the front than at the tail, with a lip that sticks out under the nose.
        z=lambda x,y:mix(.056,.066,ease(y,.4,2.2)*0)-.012*ease(y,1.2,2.5)
        lay(p,'carbon',z,[(0,2.70,0),(.10,2.70,.05),(.235,2.62,.07),(.300,2.42,.05),(.345,2.10,.05),(.352,1.12,.05),(.380,1.055,.04),(.575,.985,.05),(.592,.80,.05),(.590,.422,.015),(0,.422,0)],th,step=.16)
        for s in SIDES: strut(p,'carbon',(s*.10,2.60,.046),(s*.10,2.585,.075),.06,.12)
        plate(p,'carbon',.350,[(2.08,.040,.01),(2.02,.092,.03),(1.18,.092,.02),(1.14,.046,.01)],.005)
        return
    lay(p,'carbon',.0545,cone,th,step=.16)
    if v=='b':
        # Brush skirts round the plan, held by an aluminium angle.
        P=[(.302,2.02),(.314,1.60),(.316,1.14),(.372,1.075),(.560,1.000),(.592,.90),(.598,.70),(.594,.435)]
        vane(p,'rubber',[(x,y,.028) for x,y in P],[(x,y,.062) for x,y in P],thick=.012,step=.08)
        vane(p,'brushed',[(x+.007,y,.050) for x,y in P],[(x+.007,y,.072) for x,y in P],thick=.003,step=.08)
        for s in SIDES: p.box('brushed',(s*.302,2.03,.052),(.03,.03,.03),.004)
    if d.lod<2 and v=='a':
        rivets(p,[(x,y,.0598) for x,y in ((.24,2.45),(.28,2.2),(.29,1.9),(.29,1.6),(.29,1.3),(.54,.95),(.56,.7),(.56,.46))],(0,0,1),r=.005)


def diffuser(d,v):
    """No diffuser in these years: how the floor ends round the gearbox."""
    p=d.part('p_diffuser_'+v)
    if v=='a':
        # Clean cut: only the folded edge of the sheet.
        for s in SIDES: p.box('brushed',(s*.29,.419,.062),(.56,.008,.026),.002)
        p.box('brushed',(0,.419,.062),(.06,.008,.024),.002)
    if v=='b':
        n=lod(p,8,4,2); t=np.linspace(0,1,n+1); y=.432-.115*t; z=.0545+.046*t**1.4
        x=np.linspace(-.29,.29,3)
        G=np.stack([np.stack((np.full(n+1,q),y,z),-1) for q in x])
        emit(p,'carbon',G,out=(0,0,-1)); emit(p,'carbon',G+A((0,.002,.007)),out=(0,0,1)); emit(p,'raw',np.stack((G[:,-1],G[:,-1]+A((0,.002,.007)))),out=(0,-1,0))
        plate(p,'carbon',.292,[(.44,.046,.01),(.44,.075,.01),(.312,.125,.02),(.312,.090,.01)],.005)
        for s in SIDES: p.box('brushed',(s*.44,.419,.062),(.29,.008,.024),.002)
    if v=='c':
        z=lambda x,y:.0545+.60*np.maximum(0,.42-y)*np.tan(np.radians(8))
        lay(p,'carbon',z,[(0,.440,0),(.300,.440,.01),(.300,.10,.04),(.215,-.150,.04),(0,-.150,0)],.008)
        z1=lambda y:float(z(0,y))
        plate(p,'carbon',.215,[(.43,z1(.43),.005),(.43,z1(.43)+.045,.02),(-.10,z1(-.10)+.040,.02),(-.13,z1(-.13),.005)],.005)
        for s in SIDES:
            p.rod('steel',(s*.09,-.10,z1(-.1)),(s*.075,-.12,.118),.006,steps=8); p.box('brushed',(s*.445,.419,.062),(.28,.008,.024),.002)


# --- front wing ----------------------------------------------------------------------------------------------------
X=.700
def wings_front(d):
    wing=d.part('front_wing',(0,3.35,.10))
    plates={s:d.part('front_wing_ep_'+('l' if s<0 else 'r'),(s*X,3.20,.16),wing) for s in SIDES}
    def one(v):
        p=d.part('p_frontWing_'+v,tuple(wing.centre),wing)
        if v=='a':
            # Full-width wedge each side of the nose with a flap on its trailing edge.
            r=lambda y,zt,zb,xo=X:(y,[(.150,zt,.004),(xo,zt,.022),(xo,zb,.012),(.150,zb,.004)])
            R=[r(3.474,.112,.092),r(3.42,.142,.074),r(3.30,.188,.066),r(3.16,.236,.064),r(3.03,.276,.064),r(2.955,.296,.064)]
            solid(p,'paint',R,lod(p,26,16,9),lod(p,22,12,6),bull=(.016,0),end='shadow')
            f=Foil([(.305,2.965,.318,.115,18,.06,.10),(.690,2.965,.318,.115,18,.06,.10)],n=4); f.emit(p,'paint',both=True); f.gurney(p,.010,both=True)
            for x in (.34,.50,.665):
                for s in SIDES: strut(p,'carbon',(s*x,2.985,.285),(s*x,2.945,.322),.055,.09)
            E=[(3.478,.080,.04),(3.44,.170,.05),(2.96,.372,.03),(2.862,.372,.02),(2.862,.300,.02),(2.945,.072,.02)]
        elif v=='b':
            rows=[(.160,3.40,.132,.300,8,.055,.105),(.40,3.40,.132,.300,8,.055,.105),(X-.004,3.392,.132,.292,8,.055,.105)]
            F=stack(Foil(rows,n=lod(p,8,5,3)),[dict(start=.215,chord=.092,pitch=25,camber=.05,thick=.10,gap=.012,over=.012,rows=4,n=lod(p,6,4,3))],None,X-.004)
            for f in F: f.emit(p,'paint',both=True)
            F[-1].gurney(p,.006,both=True)
            for x in (.30,.50,.66): bracket(p,F[0],F[1],x)
            p.rod('steel',(-.26,3.235,.146),(.26,3.235,.146),.015,steps=lod(p,14,8,5))
            E=[(3.415,.070,.025),(3.415,.245,.025),(3.010,.255,.025),(3.010,.075,.025)]
        else:
            rows=[(0,3.565,.320,.265,7,.055,.10),(X,3.565,.320,.265,7,.055,.10)]
            F=stack(Foil(rows,sym=True,n=lod(p,12,8,5)),[dict(start=-X,chord=.085,pitch=21,camber=.05,thick=.10,gap=.012,over=.012,rows=5,n=lod(p,10,7,4))],None,X)
            for f in F: f.emit(p,'paint')
            for x in (.24,.48): bracket(p,F[0],F[1],x); bracket(p,F[0],F[1],-x)
            F[-1].gurney(p,.006)
            for s in SIDES: strut(p,'paint',(s*.110,3.375,.125),(s*.110,3.435,.319),.125,.10,taper=1.15)
            E=[(3.585,.263,.03),(3.585,.400,.04),(3.235,.430,.03),(3.235,.290,.03)]
        for s in SIDES:
            e=d.part(f'p_frontWing_{v}_ep_{"l" if s<0 else "r"}',tuple(plates[s].centre),plates[s])
            plate(e,'paint',s*(X+.0035),E,.007,both=False,step=.10)
            if v=='b' and d.lod<2: e.box('rubber',(s*(X+.0035),3.21,.062),(.007,.37,.020),.002)
            if d.lod==0:
                for y,z in {'a':((3.35,.13),(3.05,.20),(2.99,.27)),'b':((3.30,.150),(3.18,.165),(3.10,.200)),'c':((3.48,.328),(3.36,.343),(3.28,.373))}[v]: e.rod('brushed',(s*(X+.006),y,z),(s*(X+.010),y,z),.008,steps=8)
    return one


# --- rear wing -----------------------------------------------------------------------------------------------------
XR=.494
def rear(d,v):
    p=d.part('p_rearWing_'+v); n=lod(p,14,9,5)
    if v=='a':
        f=Foil([(0,-.285,.700,.425,9,.055,.115),(XR,-.285,.700,.425,9,.055,.115)],sym=True,n=n); f.emit(p,'paint'); f.gurney(p,.020)
        E=[(-.255,.600,.05),(-.255,.775,.06),(-.40,.818,.05),(-.715,.818,.02),(-.715,.600,.03)]
        plate(p,'alloy',0,[(-.120,.300,.01),(-.170,.420,.05),(-.350,.700,.02),(-.575,.712,.02),(-.440,.560,.08),(-.325,.300,.03)],.014,both=False,
              holes=[slot(-.265,.470,.062,.062),slot(-.395,.620,.075,.060,40)])
    elif v=='b':
        F=[Foil([(0,-.285,.695,.340,8,.06,.11),(XR,-.285,.695,.340,8,.06,.11)],sym=True,n=n)]
        F=stack(F[0],[dict(start=-XR,chord=.128,pitch=28,camber=.06,thick=.10,gap=.014,over=.014,rows=5,n=n)],None,XR)
        for f in F: f.emit(p,'paint')
        F[-1].gurney(p,.008)
        for x in (.0,.28): bracket(p,F[0],F[1],x); x and bracket(p,F[0],F[1],-x)
        E=[(-.235,.660,.03),(-.235,.818,.03),(-.750,.818,.02),(-.750,.520,.03),(-.360,.520,.03)]
        # Fabricated box of aluminium.
        solid(p,'alloy',[(y+0,[(0,z1),(.030,z1,.008),(.030,z0,.008),(0,z0)]) for y,z0,z1 in ((-.15,.300,.400),(-.20,.300,.470),(-.32,.420,.655),(-.40,.560,.705),(-.52,.660,.716),(-.56,.690,.720))],lod(p,14,9,5),lod(p,14,8,4),closed=False)
        if d.lod==0:
            for s in SIDES: p.rod('steel',(s*.03,-.25,.45),(s*.09,-.10,.36),.008,steps=8)
    else:
        F=stack(Foil([(0,-.270,.690,.325,10,.06,.11),(XR,-.270,.690,.325,10,.06,.11)],sym=True,n=n),[dict(start=-XR,chord=.138,pitch=25,camber=.06,thick=.10,gap=.014,over=.014,rows=5,n=n)],None,XR)
        for f in F: f.emit(p,'paint')
        F[-1].gurney(p,.012)
        for x in (.0,.30): bracket(p,F[0],F[1],x); x and bracket(p,F[0],F[1],-x)
        E=[(-.200,.590,.06),(-.215,.818,.06),(-.748,.818,.03),(-.748,.490,.05),(-.330,.490,.08)]
        plate(p,'alloy',.140,[(-.060,.425,.02),(-.290,.700,.02),(-.475,.722,.02),(-.330,.560,.08),(-.170,.390,.03),(-.060,.385,.01)],.008)
        for s in SIDES: p.rod('steel',(s*.144,-.10,.405),(s*.02,-.08,.375),.014,steps=lod(p,10,7,4))
        p.rod('steel',(-.14,-.30,.60),(.14,-.30,.60),.010,steps=lod(p,10,7,4))
    plate(p,'paint',XR+.003,E,.006)
    if d.lod==0: rivets(p,[(XR+.0065,y,z) for y,z in ((-.38,.722),(-.50,.735),(-.62,.752))],(1,0,0),r=.008)


# --- running gear --------------------------------------------------------------------------------------------------
def finish(d):
    p=wipe(d.part('suspension'))
    fl=lambda y,z:float(d.cell.flank(y,z))-.010
    zr=.2600
    # Front: solid top rocker working an inboard damper, wide lower wishbone, steering arm and anti-roll bar.
    arm(p,(fl(2.60,.395),2.60,.395),(.730,2.605,.392),.058,.52,mat='steel',flare=1.25)
    link(p,(fl(2.42,.36),2.42,.365),(.690,2.590,.388),.011)
    link(p,(fl(2.70,.12),2.70,.115),(.735,2.605,.145),.0145); link(p,(fl(2.30,.13),2.30,.125),(.730,2.590,.145),.0145)
    link(p,(fl(2.70,.33),2.70,.300),(.735,2.720,.300),.010)
    # Rear: single top link, parallel lower links, long radius rods, coil and damper outside, driveshafts.
    r=.3275; xo=.560
    link(p,(.235,-.065,.425),(xo,-.010,.470),.0145); link(p,(.100,.085,.150),(xo,.090,.180),.0135); link(p,(.085,-.140,.150),(xo,-.100,.180),.0135)
    link(p,(.300,.905,.415),(xo-.02,.035,.450),.0125); link(p,(.300,.905,.130),(xo-.02,.120,.190),.0125)
    damper(p,(.470,-.050,.200),(.392,-.055,.505),.042)
    link(p,(.400,-.055,.455),(.392,-.055,.505),.014,joints=False); link(p,(.470,-.05,.200),(.540,-.05,.200),.014,joints=False)
    hoop(p,'steel',[(.455,-.02,.215),(.430,-.20,.215),(.30,-.245,.225),(0,-.250,.235),(-.30,-.245,.225),(-.430,-.20,.215),(-.455,-.02,.215)],.0085)
    n=lod(p,18,10,6)
    for s in SIDES:
        p.rod('steel',(s*.100,.0,.300),(s*.600,0,r),.021,steps=n); p.rod('raw',(s*.100,0,.300),(s*.165,0,.303),.050,.036,steps=n); p.rod('raw',(s*.500,0,r-.002),(s*.570,0,r),.036,.050,steps=n)
        # Upright.
        p.box('alloy',(s*.572,.0,r),(.05,.13,.32),.015)
        if d.lod<2:
            # Inboard ventilated discs beside the final drive.
            for a,b,q in ((.170,.176,.133),(.184,.190,.133)): p.rod('rotor',(s*a,0,.303),(s*b,0,.303),q,steps=lod(p,40,22,10))
            p.rod('graphite',(s*.165,0,.303),(s*.195,0,.303),.060,steps=n); p.box('gold',(s*.180,.118,.330),(.070,.05,.11),.012)
