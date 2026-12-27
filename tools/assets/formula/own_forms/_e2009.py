"""Assemblies shared by e2009, e2012 and e2014: 1.8 m cars with a stepped floor, a neutral centre in the front wing and
a tall narrow rear wing. The three modules own every table; nothing here fixes a silhouette.

Sheets: docs/manager/own-car/e1998-e2014.md, sections 5 to 7. Heights of the sheets are over the reference plane, the
modules add REF. y=0 rear axle.
"""
from .kit import *          # noqa: F401,F403
from .chassis import *      # noqa: F401,F403
from .chassis import net, outline, stack

REF=.050                    # reference plane
STEP=REF+.050               # step plane
DECK=.112                   # top of the side floor


# --- cell ----------------------------------------------------------------------------------------------------------

def section(y,w,zl,zt,k=2.4,ridge=0.,foot=.72,waist=1.):
    """Half section of cell and nose, always eight points. ridge raises two crests over a sunken deck."""
    h=zt-zl
    if ridge>1e-6:
        a=min(1.,ridge/.012)
        top=[(0,zt-ridge),(mix(.55,.46,a)*w,zt-ridge*1.05),(mix(1.03,.84,a)*w,zt+.014*a,mix(k,6.,a))]
    else: top=[(0,zt+.003),(.55*w,zt+.002),(1.03*w,zt-.005,k)]
    return (y,[*top,(w*1.035,zt-h*.36,1),(w*1.015*waist,zt-h*.66,1),(w*.97,zl+min(.030,h*.22),1.3),(w*foot,zl-.003,1.6),(0,zl)])


def cell(rows,opening_from):
    c=opening_from+.173
    op=[(c+a,b) for a,b in ((-.173,0),(-.158,.115),(-.118,.172),(-.028,.190),(.192,.195),(.372,.188),(.482,.162),(.552,.118),(.592,.066),(.612,0))]
    return Tub([section(*r) for r in rows],op)


def fixed(d,p):
    """Cell, seam and the small hardware on its deck."""
    M=d.module; d.cell=cell(M.CELL,M.THR); d.cell.build(d,p)
    d.guide['nose']=d.cell.guide()
    d.joints['bulkhead']=[(s*q[0],q[1],q[2]) for s in SIDES for q in d.cell.S.at(np.linspace(.02,.98,14),[1.])[0].tolist()]
    d.joints['seam']=[(s*q[0],q[1],q[2]) for s in SIDES for q in (M.SEAM.point(y).tolist() for y in np.linspace(M.YT+.05,M.YF-.08,14))]
    M.SEAM.hug(d.cell,M.YF-.04,sink=.010)
    M.SEAM.tape(d,p,M.YT+.02,M.YF-.03)
    S=d.cell.S; o=S.outward(); b=M.BULK
    v=float(d.cell.v(b-.004)); shut(p,S,[(.02,v),(.98,v)],o,n=lod(p,50,24,2))
    y0,y1=M.THR+.93,min(b-.05,M.THR+1.22)
    a,c=float(d.cell.v(y0)),float(d.cell.v(y1))
    shut(p,S,[(.0001,a),(.13,a),(.17,mix(a,c,.2)),(.17,mix(a,c,.8)),(.13,c),(.0001,c)],o)
    studs(p,S,[(.12,a+.004),(.155,(a+c)/2),(.12,c-.004)],o)
    if d.lod<2:
        y=M.THR+.90; z=float(d.cell.deck(0,y))
        # Low deflector ahead of the driver and the two aerials.
        n=lod(p,24,12,6); t=np.linspace(-1,1,n+1)
        x=.150*t; yy=M.THR+.815-.09*t*t; zz=A([float(d.cell.deck(abs(q),r)) for q,r in zip(x,yy)])
        h=.030*(1-t**4*.95)
        rows=np.stack([np.stack((x,yy-.020*k,zz-.003+h*k),-1) for k in (0,.5,1.)])
        emit(p,'glass',rows,out=(0,1,.3)); emit(p,'glass',rows-A((0,.0025,0)),out=(0,-1,.3))
        for q in (-.045,.045): p.rod('black',(q,y+.05,z-.006),(q*1.05,y+.036,z+.075),.0030,.0012,steps=6)


# --- nose ----------------------------------------------------------------------------------------------------------

def nose_surface(d,q):
    """rows: (y, half width, low, high, crease, ridge). tip: (y, half width, low, high), r: rounding of the end."""
    N=d.cell.N
    y,w,zl,zt=q['tip']; r=q['round']; zc=mix(zl,zt,q.get('eye',.5))
    rows=[section(*row,**q.get('kw',{})) for row in q['rows']]
    def shrink(yy,f,g):
        t=net([section(yy,w,zl,zt,q.get('tipk',1.6),**q.get('kw',{}))]); t[...,0]*=f; t[...,2]=zc+(t[...,2]-zc)*g
        return t
    wide=q.get('blunt',0.)           # a flat nose keeps its width to the edge
    lead=q.get('lead',.06)
    return Surf(np.concatenate((N[-1:],onward(N,lead)[None],net(rows),shrink(y-r*2.2,1.02,1.01),shrink(y-r*.45,mix(.94,1.,wide),.88),shrink(y,mix(.62,.93,wide),.46),shrink(y,mix(0,.6,wide),0))))


def nose_shell(d,p,q,lines=(.55,),nv=(44,26,13)):
    S=nose_surface(d,q); WB=d.wb
    skin(p,'nose',S,lod(p,32,20,11),lod(p,*nv))
    o=S.outward()
    # The blunt end closes with a face.
    e=S.at(np.linspace(0,1,lod(p,24,14,8)+1),[1.])[0]
    if np.ptp(e[:,0])>.004:
        face(p,'nose',np.concatenate((e,(e*A((-1,1,1)))[::-1][1:-1])),(0,1,0),smooth_=True)
    if d.lod<2:
        for a in lines:
            t=float(S.v_of(WB+a,u=.1)); shut(p,S,[(.0001,t),(.985,t)],o)
            studs(p,S,[(.10,t-.010),(.28,t-.010),(.44,t-.010),(.60,t-.010)],o,r=.0036)
        if 'slit' in q:
            ya,w,h=q['slit']; t=float(S.v_of(WB+ya,u=.05)); c=S.point(.0001,t); n=S.normals([.0001],[t],o)[0,0]
            up=unit(np.cross((1,0,0),n))*-1
            ring=A([(w*.5*signed(cos(a),.5),h*.5*signed(sin(a),.6)) for a in arc(lod(p,20,12,4))[:-1]])
            face(p,'shadow',c+n*.0010+ring[:,:1]*A((1,0,0))+ring[:,1:]*up,n)
            back=ring[ring[:,1]>=-1e-9]; back=back[np.argsort(back[:,0])]
            R=c+n*.001+back[:,:1]*A((1,0,0))+back[:,1:]*up
            emit(p,'nose',np.stack((R,R+n*.005+up*-.004)),out=n)
        # Pitot.
        dk=surf_deck(S); y=WB+q.get('pitot',.18); z=float(dk(0,y))
        p.rod('steel',(0,y,z-.004),(0,y+.012,z+.062),.0040,.0028,steps=7); p.rod('steel',(0,y+.004,z+.062),(0,y+.085,z+.062),.0025,.0014,steps=7)
    return S


def belly(S,x,y):
    v=float(S.v_of(y,.5)); r=S.at(np.linspace(.55,1,60),[v])[0]
    o=np.argsort(r[:,0]); return float(np.interp(x,r[o,0],r[o,2]))


def pylons(d,p,S,foot,head,thick=.023,mat='nose',bow=0.,into=.014):
    """Two plates from the neutral centre of the wing to the belly. foot and head: (x, leading edge y, chord)."""
    x0,y0,c0=foot; x1,y1,c1=head
    n=lod(p,16,10,6); f=.5-.5*np.cos(np.linspace(0,pi,n+1)); h=half_thick(f)
    s=np.concatenate((np.stack((f,h*1.),-1),np.stack((f,-h),-1)[::-1][1:]))
    rows=[]
    m=lod(p,12,7,3)
    for t in np.linspace(0,1,m+1):
        k=smooth_a(t)
        c=mix(c0,c1,mix(t,k,.6)); yl=mix(y0,y1,mix(t,k,.5)); x=mix(x0,x1,k)+bow*sin(pi*t)
        y=yl-s[:,0]*c
        lo=np.full(len(y),neutral_top(y-d.wb)-.006); hi=A([belly(S,x1,q)+into for q in y])
        rows.append(np.stack((x+s[:,1]*thick*(1+.35*max(0,t-.8)/.2),y,mix(lo,hi,t)),-1))
    for k in SIDES:
        K=A((k,1,1)); G=A(rows)*K
        with weld(p): emit(p,mat,G,centre=G.mean(1)[:-1,None])


def cameras(d,p,S,y,z,x=None,drop=0.):
    """Pods of the television cameras on the flanks of the nose."""
    if d.lod==2: return
    v=float(S.v_of(y,.5)); r=S.at(np.linspace(.2,.98,60),[v])[0]
    o=np.argsort(r[:,2]); half=float(np.interp(z,r[o,2],r[o,0])); x=x or half+.075
    for s in SIDES:
        G=[oval((s*x,y+a,z),.030*k,.0185*k,lod(p,20,12,6),.62) for a,k in ((.060,.35),(.055,.72),(.040,.96),(.0,1.),(-.05,.92),(-.075,.60),(-.080,.15))]
        with weld(p): emit(p,'black',np.stack([loop(A(q)) for q in G]))
        p.rod('glass',(s*x,y+.056,z),(s*x,y+.063,z),.010,steps=lod(p,12,8,6))
        strut(p,'carbon',(s*(half-.012),y-.005,z),(s*(x-.012),y-.005,z),.055,.16)


# --- front wing ----------------------------------------------------------------------------------------------------

UP=A([(761,88.6),(797,99.6),(841,110.6),(881,117.2),(919,120.1),(934,120.4),(960,119.4),(982,116.2),(994,112.1),(1000,103.1)])*.001
LOW=A([(761,86.6),(777,84.0),(806,79.8),(840,76.3),(875,75.0),(897,75.6),(922,77.5),(955,82.2),(977,87.6),(990,92.9),(997,97.5),(1000,103.1)])*.001


def neutral_top(yf):
    return np.interp(yf,UP[:,0],UP[:,1])+REF


class Plane(Foil):
    """Mainplane whose centre is the profile fixed by drawing 7 of the rules: neutral to x=.25, free from .40."""
    def __init__(self,rows,wb,n=24,sym=False,free=.40,**kw):
        super().__init__(rows,n=n,sym=sym,**kw); self.wb=wb; self.free=free

    def surface(self,f,side,te=.0016):
        G=super().surface(f,side,te); f=A(f)
        yf=1.-.239*f
        up=np.interp(yf,UP[:,0],UP[:,1]); lo=np.interp(yf,LOW[:,0],LOW[:,1])
        z=REF+(up if side>0 else lo if side<0 else (up+lo)/2)
        N=G.copy(); N[...,1]=self.wb+yf[:,None]; N[...,2]=z[:,None]
        k=ease(np.abs(self.R[:,0]),.25,self.free)[None,:,None]
        out=N*(1-k)+G*k; out[...,0]=G[...,0]
        return out


def round_root(e,x0,r=.055,m=5):
    """Chord rows of a flap whose inner end is a quarter round."""
    return e


def flaps(p,M,els,X,mat='paint',under='carbon',gurney=.006,brackets=(),full=True):
    F=stack(M,[{**dict(camber=.10,thick=.085,gap=.0105,over=.013,n=lod(p,24,14,7)),**e} for e in els],None,X)
    for f in F[1:]: f.emit(p,mat,under=under,both=True)
    if gurney: F[-1].gurney(p,gurney,both=True,trim=1)
    for a,b in zip(F,F[1:]):
        for x in brackets: bracket(p,a,b,x,rise=.009)
    return F


def two(p,mat,F,s,**kw):
    """One copy of a right-hand Foil on side s."""
    F.R[:,0]=np.abs(F.R[:,0]); keep=F.R.copy()
    if s<0: F.R=F.R[::-1].copy(); F.R[:,0]*=-1
    F.emit(p,mat,**kw); F.R=keep


def wing_nodes(d,X):
    wing=d.part('front_wing',(0,d.wb+.86,.16))
    return wing,{s:d.part('front_wing_ep_'+('l' if s<0 else 'r'),(s*X,d.wb+.72,.20),wing) for s in SIDES}


def ep_part(d,v,s,wing,plates):
    return d.part(f'p_frontWing_{v}_ep_{"l" if s<0 else "r"}',tuple(plates[s].centre),plates[s])


def footplate(e,s,x0,x1,y0,y1,z,rise=0.,mat='carbon'):
    """Shelf outside the plate, x0 to x1, rounded in front."""
    n=lod(e,22,12,6); y=np.linspace(y0,y1,n+1); t=(y0-y)/(y0-y1)
    w=(x1-x0)*np.sqrt(np.clip(1-(1-np.clip(t/.22,0,1))**2,0,1))
    zz=z+rise*np.clip((t-.55)/.45,0,1)**2
    a=np.stack((s*np.full(len(y),x0),y,zz),-1); b=np.stack((s*(x0+w),y,zz),-1); c=np.stack((s*(x0+w),y,zz+.016*np.clip(t*3,0,1)),-1)
    with weld(e):
        emit(e,mat,np.stack((a,b))+A((0,0,.005)),out=(0,0,1)); emit(e,mat,np.stack((b+A((0,0,.005)),c+A((0,0,.005)))),out=(-s,0,.2))
    with weld(e): emit(e,mat,np.stack((a,b)),out=(0,0,-1)); emit(e,'raw',np.stack((b,c+A((s*.003,0,.005)))),out=(s,0,0))
    emit(e,'raw',np.stack((c+A((0,0,.005)),c+A((s*.003,0,.005)))),out=(0,0,1))
    emit(e,'raw',np.stack((a[-1:],b[-1:]),0).repeat(2,1)+A([[(0,0,0),(0,0,.005)]]*2),out=(0,-1,0))


def cascade(e,s,x0,x1,y,z,chord,pitch,plate=True,elements=2,mat='paint',flare=.012):
    """Stacked winglet over the outer flaps with its inner plate."""
    F=Foil([(x0,y,z,chord,pitch,.10,.08),(mix(x0,x1,.5),y-.006,z+.004,chord,pitch+2,.10,.08),(x1,y-.014,z+.006,chord,pitch+1,.10,.08)],n=lod(e,10,6,3))
    two(e,mat,F,s,under='carbon',caps=True)
    last=F
    if elements>1:
        c2=chord*.72
        a=np.radians(pitch)
        G=Foil([(x,yy-chord*np.cos(a)+.012,zz+chord*np.sin(a)+.010,c2,pitch+20,.10,.08) for x,yy,zz in ((x0,y,z),(mix(x0,x1,.5),y-.006,z+.004),(x1,y-.014,z+.006))],n=lod(e,10,6,3))
        two(e,mat,G,s,under='carbon'); last=G
    if plate:
        yb=y-chord*1.75; f,g=sheet(upright(lambda yy,zz:s*(x0-.002-flare*np.clip((zz-z)/.06,0,1)**2)),.0045)
        panel(e,mat,rounded([(y+.012,z-.014,.012),(y-.02,z+.030,.03),(yb,z+.082,.015),(yb-.012,z+.030,.02),(y-chord*.9,z-.020,.02)],e),f,g,both=False,rim='raw',step=.05)
    return F,last


def cascade_stay(e,s,x,y,z0,z1,chord=.05):
    f,g=sheet(upright(s*x),.005)
    panel(e,'carbon',rounded([(y,z0,.006),(y-chord,z0,.006),(y-chord-.012,z1,.004),(y-.012,z1,.004)],e),f,g,both=False,step=.2,rim='carbon')


def hook(e,s,x,y,z,w,h,chord=.075,mat='paint'):
    """The little r-shaped fin: a stalk that turns outwards."""
    F=Foil([(x,y,z,chord,2,.05,.08),(x+.002,y-.002,z+h*.6,chord*.98,3,.05,.08),(x+.016,y-.006,z+h*.93,chord*.94,6,.07,.08),(x+.045,y-.012,z+h,chord*.88,9,.08,.08),(x+w,y-.022,z+h*.94,chord*.78,9,.08,.08)],n=lod(e,14,8,4))
    two(e,mat,F,s,under='carbon')


# --- sidepods ------------------------------------------------------------------------------------------------------

def bay(y,W,zs,r,reach=.05,crown=.022,bulge=.010,deck=DECK,foot=.95,drop=0.,k=1.2):
    """Section of a pod: half width, shoulder height (true z) and depth of the undercut."""
    return (y,reach,dict(W=W,zs=zs,r=r,crown=crown,bulge=bulge,deck=deck,foot=foot,drop=drop,k=k))


def bay_points(S,q):
    W,zs,r,zd=q['W'],q['zs'],q['r'],q['deck']; h=zs-zd
    return [(mix(S[0],W,.52),mix(zs,S[2],.30)+q['crown']-q['drop']),(W-min(.045,.22*(W-S[0])),zs+.012,q['k']),(W+q['bulge'],zs-.30*h),(W-.30*r,zs-.60*h),(W-r*1.06,zd+.16*h+.012),(W-r*1.0*q['foot'],zd+.010),(W-r*.92*q['foot']+.012,zd-.010)]


def pod_net(seam,rows):
    out=[]
    for y,reach,pts in rows:
        if isinstance(pts,dict): pts=bay_points(seam.point(y),pts)
        out.append((y,seam.pod(y,pts,reach)))
    return net(out)


def pod(d,v,rows,foot,panels=None,lip=.014,depth=.30,fins=9,blend=.35,shrink=.82,nv=(54,30,14),lines=(),tail=True,tail_x=.085,drop=(-.015,0,-.03),skinner=None):
    p=d.part('p_sidepods_'+v); M=d.module
    S=Surf(pod_net(M.SEAM,rows)); o=S.outward()
    def snap(G,us,vs):
        return seat(M.SEAM.snap(G,us,vs),us,lambda x,y:DECK,y1=foot,band=.16,sink=.006,blend=blend)
    us,vs,G=gills(p,'paint',S,lod(p,42,25,13),lod(p,*nv),panels or [],snap=snap)
    d.__dict__.setdefault('pods_',{})[v]=S
    f=G[0]; a,b=f[-1],f[0]
    m=lod(p,9,5,3); t=np.linspace(0,1,m+1)[1:-1]
    z=mix(a[2],b[2],t); y=mix(a[1],b[1],t)
    inner=np.stack((A([float(d.cell.flank(yy,zz)) for yy,zz in zip(y,z)])-.004,y,z),-1)
    ring=np.concatenate((f,inner))
    lips=np.concatenate((np.full(len(f),lip),np.full(len(inner),.003))); lips[:2]=.004; lips[len(f)-2:len(f)]=.004
    mouth(p,'paint',ring,(0,1,0),lip=lips,depth=depth,shrink=shrink,fins=fins,drop=drop)
    if tail:
        # Warm air leaves round the gearbox.
        e=G[-1]; q=np.linspace(0,1,lod(p,7,4,3)+1)[1:-1]
        side=np.stack((mix(e[-1,0],e[0,0],q)-tail_x*np.sin(pi*q)**.5*0-np.minimum(.03,e[0,0]*.3),np.full(len(q),e[0,1]),mix(e[-1,2],e[0,2],q)),-1)
        mouth(p,'carbon',np.concatenate((e,side)),(0,-1,0),lip=.003,depth=.12,shrink=.92,core='shadow')
    if d.lod<2:
        vy=lambda y,u=.35:float(S.v_of(y,u))
        for yy,u0,u1 in lines:
            shut(p,S,[(u0,vy(yy)),(u1,vy(yy))],o)
            studs(p,S,[(mix(u0,u1,k),vy(yy)+.008) for k in (.12,.36,.60,.84)],o,r=.004)
    return p,S,G


def shroud(p,mat,R,r,m,**kw):
    """Fairing round a pipe of radius r: its last ring closes on the pipe."""
    R=[A(q) for q in R]; e=R[-1]; c=e.mean(0); a=np.linalg.norm(e-c,axis=1,keepdims=True); q=c+(e-c)*np.minimum(1,r/a)
    G=tube(p,mat,R,m,both=False,**kw); emit(p,'shadow',np.stack((loop(e),loop(q))),out=(0,-1,0))
    return G


def scorch(p,S,u,v,mat='carbon',lift=.0007):
    """Bare carbon behind an exhaust: a patch that lies on the skin. u=(u0,u1) at both ends of v."""
    if p.build.lod==2: return
    n,m=lod(p,14,8,3),lod(p,30,14,4); o=S.outward()
    vs=v[0]+(v[1]-v[0])*(.5-.5*np.cos(np.linspace(0,pi,m+1))); t=(vs-v[0])/(v[1]-v[0]); (a0,b0),(a1,b1)=u
    w=(np.clip(t/.30,0,1)*(2-np.clip(t/.30,0,1)))**.5*np.sqrt(np.clip(1-np.clip((t-.45)/.55,0,1)**2,0,1))
    G=[]
    for q,tt,ww in zip(vs,t,w):
        a,b=mix(a0,a1,tt),mix(b0,b1,tt); c=(a+b)/2; uu=np.linspace(c+(a-c)*ww,c+(b-c)*ww,n+1)
        G.append(S.at(uu,[q])[0]+S.normals(uu,[q],o)[0]*lift)
    G=A(G); N=S.normals(np.linspace(.3,.7,3),[.5],o)[0,1]
    for s in SIDES: emit(p,mat,G*A((s,1,1)),out=N*A((s,1,1)))


# --- cover ---------------------------------------------------------------------------------------------------------

def cover(d,v,rows,hole,panels=(),fin_=None,split=0,lean=.045,lead=.028,air=True,lines=(.36,1.32),mast=True,open_=.88,depth=.16,lip=.012):
    p=d.part('p_cover_'+v); M=d.module; YF=M.YF
    N=net([(y,M.SEAM.cover(y,pts)) for y,pts in rows])
    zd=float(d.cell.deck(0,YF))
    N[0,:,1]+=lean*ease(N[0,:,2],zd+.03,zd+.16)
    S=Surf(N); o=S.outward()
    snap=lambda G,us,vs:land(M.SEAM.snap(G,us,vs),d.cell,YF-.15,YF-.01,zd+.016,zd+.055)
    vy=lambda y,u=.3:float(S.v_of(y,u))
    jobs=[dict(u=(a,b),v=(vy(y0),vy(y1)),n=n,slot=.5,rise=.006) for a,b,y0,y1,n in panels]
    us,vs,G=gills(p,'cover',S,lod(p,36,21,11),lod(p,46,26,13),jobs,snap=snap)
    foot=zd+.002
    if air: airbox(p,G[0],foot,hole,lip=lip,lead=lead,depth=depth,drop=.02,split=split)
    k=int(np.argmax(G[0][:,2]>foot)); hem(p,'raw',G[0][:k+1],(-.004,-.012,-.012))
    e=G[-1]; full=np.concatenate((e,(e*A((-1,1,1)))[::-1][1:])); c=A((0,e[0,1],mix(e[0,2],e[-1,2],.35)))
    l=c+(full-c)*A((.94,1,.94)); deep=c+(full-c)*A((open_,1,open_))+A((0,.14,0))
    emit(p,'cover',np.stack((full,l)),out=(0,-1,0)); emit(p,'shadow',np.stack((l,deep)),out=(c-np.stack((l,deep)))[:-1,:-1],ao=np.array([[.6],[.15]]))
    face(p,'shadow',deep,(0,-1,0),ao=.15)
    if fin_: fin(p,'cover',fin_[0],fin_[1],thick=fin_[2])
    if d.lod<2:
        for y in lines: shut(p,S,[(.04,vy(y)),(.99,vy(y))],o)
        studs(p,S,[(.10,vy(y)) for y in (1.22,.95,.70,.46)],o,r=.004)
        if mast:
            y=YF-.09; z=S.point(1.,float(S.v_of(y,1.)))[2] if mast is True else mast
            strut(p,'carbon',(0,y+.01,z-.012),(0,y,z+.052),.080,.20)
            G_=[oval((0,y+a,z+.068),.092*k,.018*k,lod(p,24,14,8),.45) for a,k in ((.034,.80),(.028,.97),(0,1.),(-.030,.95),(-.040,.7))]
            with weld(p): emit(p,'black',np.stack([loop(A(q)) for q in G_])); face(p,'black',G_[0],(0,1,0)); face(p,'black',G_[-1],(0,-1,0))
            for s in SIDES: p.rod('glass',(s*.066,y+.030,z+.068),(s*.066,y+.037,z+.068),.012,steps=12)
    return p,S,G


# --- floor ---------------------------------------------------------------------------------------------------------

def keel(d,p,front,rear=.0,neck=.150,wide=.245,at=None):
    """Body between step and reference planes, its splitter ahead of the pods and the plank under it."""
    M=d.module; at=at or M.LIP
    ring=[(-neck,rear),(neck,rear),(neck,at-1.15),(wide,at-.55),(wide,front-.10,.05),(wide-.05,front,.05),(-wide+.05,front,.05),(-wide,front-.10,.05),(-wide,at-.55),(-neck,at-1.15)]
    top=lambda x,y:STEP+.002-(.034)*ease(y,front-.42,front-.02)
    panel(p,'carbon',rounded(ring,p),lying(top),lying(REF),both=False,rim='carbon',step=.16,round_=.35)
    w=.150
    panel(p,'plank',rounded([(-w,rear+.02),(w,rear+.02),(w,front-.10,.05),(w-.05,front-.03,.05),(-w+.05,front-.03,.05),(-w,front-.10,.05)],p),lying(REF+.001),lying(REF-.010),both=False,rim='plank',step=.6,round_=0)
    if d.lod<2:
        for y in (rear+.5,1.4,2.2): 
            for x in (-.06,.06): p.rod('steel',(x,y,REF-.0115),(x,y,REF-.008),.016,steps=lod(p,14,8,4))


def divider(d,p,y0,y1,w=.022,stay=True):
    """Blade between splitter and belly of the cell, with its stay."""
    lo=lambda y:float(d.cell.row(y,[1.])[0,2])+.010
    n=lod(p,12,7,4); ys=np.linspace(y0,y1,n+1)
    rows=[]
    f=.5-.5*np.cos(np.linspace(0,pi,n+1)); h=half_thick(f)
    y=y0-(y0-y1)*f
    for t in (0,.5,1.):
        z=mix(np.full(len(y),STEP-.030),A([lo(q) for q in y]),t); yy=y-(.05*t)*(1-f)
        r=np.stack((h*w*2,yy,z),-1); l=np.stack((-h*w*2,yy,z),-1)
        rows.append(np.concatenate((r,l[::-1][1:])))
    with weld(p): emit(p,'carbon',rows)
    if stay and d.lod<2: p.rod('steel',(0,y0+.10,STEP-.03),(0,y0+.02,lo(y0+.02)+.0),.0055,steps=8)


def floorplate(d,v,edge,lead,holes=(),curl=0.,curl_y=(1.0,1.5),step=.10,fall=None,end=.0):
    """Side floor in one piece over the step plane. edge: (y, x) from the front corner to the diffuser."""
    p=d.part('p_floor_'+v)
    right=np.concatenate((bend(lead,lod(p,26,14,7)),path([(x,y) for y,x in edge],lod(p,56,28,12))[1:]))
    lim=Rule([(y,x) for y,x in edge]+[(lead[1][1],lead[1][0])]) if lead[1][1]>edge[0][0] else Rule([(y,x) for y,x in edge])
    up=lambda x,y:curl*ease(np.abs(x),lim(y)-.045,lim(y)+.001)*ease(y,curl_y[0],curl_y[0]+.25)*(1-ease(y,curl_y[1]-.25,curl_y[1]))
    f,g=lying(lambda x,y:DECK+up(x,y)+0*x),lying(lambda x,y:STEP+up(x,y)+0*x)
    panel(p,'carbon',np.concatenate((right,A([(0,edge[-1][0])]))),f,g,holes=holes,rim='raw',step=step,hole_tone='carbon')
    if d.lod<2:
        rivets(p,[(x,y,DECK) for x,y in ((.22,lead[0][1]-.05),(.62,1.5),(.62,1.1),(.44,.30),(.44,.12))],(0,0,1))
    return p


def tyre_fin(p,x,y0,y1,h,lean=.010,thick=.005,mat='carbon'):
    m=(y0+y1)/2
    vane(p,mat,[(x,y0,DECK-.002),(x-.004,m,DECK-.002),(x-.022,y1,DECK-.002)],[(x+lean*.4,y0-.05*min(1,h/.06),DECK+h*.75),(x+lean,m-.01,DECK+h),(x-.016,y1,DECK+h*.95)],thick=thick)


# --- diffuser ------------------------------------------------------------------------------------------------------

def diffuser(d,v,h,ribs,start=.0,end=-.35,w=.498,corner=2.2,side_h=None,bend_=0.,lip=0.,shape=1.25,lengths=None,centre=None,tuck=.055,rake=0.):
    """Ramp behind the rear axle. h: height of its roof over the reference plane. ribs: lateral positions."""
    p=d.part('p_diffuser_'+v)
    zc=lambda y:REF+.004+(h-.006)*np.clip((start-A(y))/(start-end),0,1)**shape
    zs=lambda y:np.maximum(zc(y),STEP+.002+(h-.056)*np.clip((start-A(y))/(start-end),0,1)**1.15)
    ys=np.linspace(start+.015,end,9)
    rows=[]
    for y in ys:
        a,b=float(zc(y)),float(zs(y)); t=(start-y)/(start-end); low=REF+.006
        yy=lambda x:0.
        rows.append((y,[(0,a),(.10,a),(.150,a,2.),(.175,mix(a,b,.6)),(.215,b,1.4),(.34,b),(w-tuck,b,1.),(w,b,corner),(w+.001,mix(b,low,.45)),(w+.001,low)]))
    S=Surf(net(rows)); sg=-1. if S.outward()<0 else 1.
    G,O=shell(p,S,.006,lod(p,38,24,12),lod(p,16,10,5),out=sg)
    roof=lambda x,y:np.where(A(x)<.16,zc(y),np.where(A(x)>.21,zs(y),mix(zc(y),zs(y),np.clip((A(x)-.16)/.05,0,1))))
    for i,x in enumerate(ribs):
        L=(lengths[i] if lengths else 1.)*(start-.02-end-.01)
        y=np.linspace(end+L,end+.004,5); xx=x+bend_*np.linspace(0,1,5)**1.5*(x/.3)
        vane(p,'carbon',np.stack((xx,y,hem_up(REF+.005,roof(xx,y)-.001,np.linspace(0,1,5))),-1),np.stack((xx,y,roof(xx,y)-.001),-1),thick=.005,step=.09)
    e=O[-1]; d.__dict__.setdefault('diff_',{})[v]=(S,O)
    if lip and d.lod<2:
        run=e[e[:,2]>REF+.03]; c=A((0,end,REF+.05)); n=unit((run-c)*A((.35,0,1)))
        for s in SIDES:
            K=A((s,1,1)); a,b=run*K,(run+n*lip+A((0,-.004,0)))*K
            emit(p,'raw',np.stack((a,b)),out=(0,-1,0)); emit(p,'raw',np.stack((a,b))+A((0,.003,0)),out=(0,1,0)); emit(p,'raw',np.stack((b,b+A((0,.003,0)))),out=(n*K)[None,:-1])
    return p,O


def perimeter(p,O,gap=.014,chord=.038,aim=12,end=-.35,rise=.0):
    """Second small aerofoil that follows the whole edge of the exit."""
    e=O[-1]; run=e[(e[:,2]>REF+.035)]
    c=A((0,end,REF+.03)); n=unit((run-c)*A((.6,0,1.)))
    P=run+n*gap; k=lod(p,3,2,1)
    Q=P+n*chord*sin(aim*pi/180)*1.6+A((0,-chord,0))
    M=(P+Q)/2-n*.004
    for s in SIDES:
        K=A((s,1,1)); G=np.stack((P,M,Q))*K
        with weld(p): emit(p,'carbon',G+n*K*.0018,out=(n*K)[None,:-1])
        with weld(p): emit(p,'carbon',G-n*K*.0018,out=-(n*K)[None,:-1])
        for r,o in ((P,(0,1,0)),(Q,(0,-1,0))): emit(p,'raw',np.stack((r-n*.0018,r+n*.0018))*K,out=o)
        if p.build.lod<2:
            for i in np.linspace(1,len(run)-2,6).astype(int):
                a=run[i]-n[i]*.004; b=P[i]+n[i]*.002; w_=unit(np.cross(n[i],(0,1.,0)))*.0014
                emit(p,'raw',np.stack((np.stack((a-w_,a+w_)),np.stack((b-w_,b+w_))))*K+A((0,-.028,0)),out=(0,-1,0))
                for q in (w_,-w_): emit(p,'carbon',np.stack((np.stack((a+q,a+q+A((0,-.028,0)))),np.stack((b+q,b+q+A((0,-.028,0))))))*K,out=q*K)


# --- rear wing -----------------------------------------------------------------------------------------------------

XE=.366                     # middle of the endplates
FLAPA,HINGE=43.,.93


class Rear:
    """Main plane, moving flap on the hinge that the game turns, and the plates with real slots."""
    def __init__(self,d,te,flapc,top):
        self.d=d; self.te=te; self.c=flapc
        self.fy,self.fz=te[0]+.012,te[1]+.0135
        a=np.radians(FLAPA)
        self.pivot=(0,self.fy-flapc*HINGE*np.cos(a),self.fz+flapc*HINGE*np.sin(a)-.006)
        self.hinge=d.part('rear_flap',self.pivot); self.angles=[]
        d.mounts['rear']={'node':'rear_flap','axis':'x','sign':1,'chordM':flapc,'pivotFraction':HINGE}

    def planes(self,v,chord,pitch,camber=.125,dip=0.,notch=0.,tip=0.,gurney=.0):
        """dip lowers the middle, tip unloads the ends, notch cuts the trailing edge of the flap at the centre."""
        d=self.d; p=d.part('p_rearWing_'+v); fl=d.part(f'p_rearWing_{v}_flap',self.pivot,self.hinge); X=XE-.003; rows=[]
        for x in (0,.09,.18,.27,.33,X):
            u=x/X; t=np.radians(pitch+dip*(1-ease(u,.15,.8))-tip*ease(u,.5,1)); c=chord*(1-.06*ease(u,.6,1)*bool(tip))
            rows.append((x,self.te[0]+c*np.cos(t),self.te[1]-c*np.sin(t),c,np.degrees(t),camber*(1-.35*ease(u,.5,1)*bool(tip)),.105))
        main=Foil(rows,sym=True,n=lod(p,30,18,9)); main.emit(p,'paint',under='paint')
        cut=lambda x:self.c*(1-notch*(1-ease(x,.05,.085)))
        xs=(0,.03,.05,.065,.080,.10,.14,.22,X-.004) if notch else (0,.09,.18,.27,X-.004)
        flap=Foil([(x,self.fy,self.fz,cut(x),FLAPA,.055,.075) for x in xs],sym=True,n=lod(p,34 if notch else 26,18,9),through=not notch); flap.emit(fl,'paint',under='paint')
        if gurney: flap.gurney(fl,gurney)
        self.slot(main,flap,v); self.main,self.flap=main,flap
        return p,fl

    def slot(self,main,flap,v):
        from hinges import calibrate
        cols=lambda F:[(x,y,z,c*cos(t*pi/180),c*sin(t*pi/180)) for x,y,z,c,t,k,h in F.R.tolist() if x>=-1e-9]
        d=self.d
        try: calibrate(d,cols(main),cols(flap),(.105,.125),(.075,.055),self.pivot,XE-.03,None)
        except Exception as e: print('  flap',v,type(e).__name__,e); d.mounts['rear'].setdefault('angleRad',.25)
        self.angles.append(d.mounts['rear']['angleRad']); d.mounts['rear']['angleRad']=min(self.angles)
        if hasattr(d,'slot'): d.slots['rear_'+v]=d.slot

    def plate(self,v,shape,holes=(),flare=0.,thick=.010,seg=6):
        p=self.d.part('p_rearWing_'+v)
        f,g=sheet(upright(lambda y,z:XE+.002+flare*ease(z,.62,.36)*1.),thick)
        panel(p,'paint',rounded(shape,p,lod(p,seg,3,2)),f,g,holes=holes if self.d.lod<2 else (),rim='raw',step=.07,hole_tone='carbon')
        if self.d.lod==0:
            m=self.main.at_x(.3,.35); k=self.flap.at_x(.3,.45)
            rivets(p,[(XE+.0075,m[1],m[2]),(XE+.0075,m[1]-.08,m[2]+.006),(XE+.0075,k[1],k[2])],(1,0,0),r=.0065)

    def actuator(self,v,h=.055):
        """Pod of the flap's jack over the mainplane and its rod."""
        d=self.d
        p=d.part('p_rearWing_'+v)
        if d.lod==2: return
        m=self.main.at_x(0.,.30,1); y1=self.fy-.030; z=m[2]+h
        G=[oval((0,y,zz),.021*k,.026*k,lod(p,18,10,6),.75) for y,zz,k in ((m[1]+.030,z-.004,.12),(m[1]+.018,z-.002,.62),(m[1]-.02,z,.98),(m[1]-.08,z+.004,1.),(y1+.02,z+.012,.72),(y1-.01,z+.018,.35))]
        with weld(p): emit(p,'paint',np.stack([loop(A(q)) for q in G])); face(p,'paint',G[-1],(0,-1,0))
        strut(p,'paint',(0,m[1]-.02,z),(0,m[1]-.03,m[2]-.006),.085,.13)
        f=self.flap.at_x(0.,.55,1)
        p.rod('steel',(0,y1,z+.016),(0,f[1]+.004,f[2]+.004),.0048,steps=8)

    def beam(self,v,rows,mat='carbon',under=None,**kw):
        p=self.d.part('p_rearWing_'+v)
        F=Foil(rows,sym=True,n=lod(p,30,18,9),**kw); F.emit(p,mat,under=under); return F


def slats(y0,y1,z0,dz,n,h=.010,skew=0.):
    """Horizontal slits of the plate, front to rear."""
    return [slot((y0+y1)/2-skew*i,z0+dz*i,abs(y1-y0),h,0) for i in range(n)]


def slits(y0,dy,z0,z1,n,w=.009,tilt=0.):
    return [slot(y0+dy*i,(z0+z1)/2,abs(z1-z0),w,90+tilt) for i in range(n)]


def pillar(p,x,base,top,w0,w1,thick=.022,x1=None,mat='carbon'):
    """Upright from the gearbox to the mainplane: base and top are (y,z)."""
    P=path([(0,*base),(0,mix(base[0],top[0],.35)+.01,mix(base[1],top[1],.5)),(0,*top)],lod(p,14,8,4))[:,1:]
    T=unit(np.gradient(P,axis=0)); n=np.stack((T[:,1],-T[:,0]),-1); t=np.linspace(0,1,len(P))[:,None]; w=mix(w0,w1,t)*.5
    f_=.5-.5*np.cos(np.linspace(0,pi,lod(p,12,8,5)+1)); h=half_thick(f_)*thick
    rows=[]
    xs=x+((x if x1 is None else x1)-x)*smooth_a(t[:,0])
    for x,c,nn,ww in zip(xs,P,n,w):
        L=[(x+hh,*(c+nn*ww*(1-2*q))) for q,hh in zip(f_,h)]; R=[(x-hh,*(c+nn*ww*(1-2*q))) for q,hh in zip(f_,h)]
        rows.append(L+R[::-1][1:])
    G=A(rows)
    with weld(p): emit(p,mat,G,centre=G.mean(1)[:-1,None])


def gearbox(d,rows,lampz,lamp_=(.060,.072)):
    p=d.part('Gearbox • crash structure')
    S=Surf(net([(y,[(0,z+h),(w*.75,z+h),(w*1.04,z+h*.9,1.6),(w*1.04,z-h*.9,1.6),(w*.75,z-h),(0,z-h)]) for y,w,z,h in rows]))
    skin(p,'carbon',S,lod(p,18,11,7),lod(p,28,15,8))
    e=S.at(np.linspace(0,1,9),[1.])[0]
    face(p,'carbon',np.concatenate((e,(e*A((-1,1,1)))[::-1][1:-1])),(0,-1,0))
    lamp(p,(0,rows[-1][0]-.012,lampz),*lamp_)
    # Back of the engine bay, dark, behind the bodywork's outlets.
    for y,Q in ((.31,((.180,.106),(.180,.165),(.140,.285))),(d.module.YT+.02,((.150,.106),(.150,.200),(.120,.300)))):
        face(p,'carbon',A([(x,y,z) for x,z in Q]+[(-x,y,z) for x,z in Q[::-1]]),(0,-1,0),ao=.25)
    if d.lod<2:
        o=S.outward()
        for y in (.02,-.12): shut(p,S,[(.0001,float(S.v_of(y))),(.999,float(S.v_of(y)))],o,mat='brushed',width=.004)
    return p


# --- running gear --------------------------------------------------------------------------------------------------

def duct(d,key,scoop,fins=0,rear=False,plate=.150,height=.02):
    """Inner face of the wheel: back plate inside the rim, tall scoop open forwards and its little shelves."""
    at,w,r=d.wheels[key]; at=A(at); s=-1. if at[0]<0 else 1.
    p=wipe(d.part('carrier_'+key[-2:],tuple(at))); K=A((s,1,1)); c=at*K; e=w/2; n=lod(p,44,26,14)
    prof=[(-e+.050,plate),(-e+.002,plate+.002),(-e-.012,plate-.006),(-e-.020,plate-.030),(-e-.030,.085),(-e-.040,.055),(-e-.042,.012)]
    G=np.stack([[c+A((t,np.sin(a)*q,np.cos(a)*q)) for a in arc(n)] for t,q in prof])
    with weld(p): emit(p,'carbon',G*K,centre=(c+A((.1,0,0)))*K)
    if d.lod==2: return p
    sx,sz=scoop; x0=c[0]-e-.018-sx*.5; z0=c[2]+height; m=lod(p,28,16,8)
    rows=[]
    for y,k,kx,dx in ((-.115,.35,.25,.030),(-.06,.80,.70,.012),(.01,1.,.95,0),(.085,1.,1.,-.002),(.130,1.,1.02,-.004)):
        rows.append([(x0+dx+sx*kx*signed(np.cos(a),.45)*.5,c[1]+y+.028*np.cos(a)*(y>.1),z0+sz*k*.5*signed(np.sin(a),.50)) for a in arc(m)])
    ring=A(rows[-1])[:-1]
    with weld(p): emit(p,'carbon',A(rows)*K)
    mouth(p,'carbon',ring*K,(0,1,0),lip=.0035,depth=.10,shrink=.80,core='mesh',both=False)
    xe=x0-sx*.5
    for i in range(fins):
        z=z0+sz*(.46-.92*i/max(1,fins-1)) if not rear else c[2]-.02+.17*(i/(fins-1)-.35)
        L,W=(.105,.034) if not rear else (.120,.032)
        y0=c[1]+(.075 if not rear else .06)
        P=[(xe+.012,y0),(xe-W*.6,y0-.012),(xe-W,y0-.045),(xe-W,y0-L+.01),(xe+.012,y0-L)]
        rng=A([(a,b) for a,b in P])
        f,g=lying(lambda x,y:z+.10*(y0-y)*.25+0*x),lying(lambda x,y:z-.0035+.10*(y0-y)*.25+0*x)
        panel(p,'carbon',rounded([(a*s,b,.010) for a,b in rng],p),f,g,both=False,rim='raw',step=.3)
    if d.lod==0:
        q=[(c[0]-e-.03,c[1]-.02,c[2]+.075),(c[0]-e-.055,c[1]-.05,c[2]+.10),(c[0]-e-.10,c[1]-.06,c[2]+.13)]
        p.hose('raw',[tuple(A(a)*K) for a in q],.0055,steps=6)
    return p


def links(d,front,rear,cuffs=()):
    """Faired arms. Each: (inner, outer, chord, thickness, flare)."""
    p=wipe(d.part('suspension'))
    rear=[((a[0]*.62,a[1],mix(a[2],.318,.5) if a[1]<0 else a[2]),*q) for a,*q in rear]
    for a,b,c,t,f in front+rear: arm(p,a,b,c,t,flare=f)
    if d.lod<2:
        for c,w in cuffs: cuff(p,c,(1,0,0),(w,.020),depth=.010)
        s=lod(p,14,9,6)
        for k in SIDES: p.rod('steel',(k*.10,.0,.318),(k*.52,0,.326),.019,steps=s)
    return p


# --- shared details ----------------------------------------------------------------------

def main_rows(WB,tip,vault=0.,z=.130,c=.255,a=6.,out_=.915,bump=((.33,.45),(.42,1.),(.52,.9),(.64,.3),(.74,0.))):
    """Right half of the mainplane, leading edge at YF 990 inboard and 915 outboard."""
    y=lambda x:WB+Rule([(0,1.),(.25,1.),(.40,.978),(.60,.948),(.85,out_)])(x)
    out=[(x,float(y(x)),.156,.239,0,.02,.18) for x in (0,.12,.25)]
    for x,k in bump:
        out.append((x,float(y(x)),z+vault*k,c,a,.065,.10))
    return out+tip


def adjusters(d,p,F):
    """Pivot fairing between the flaps, inboard."""
    if d.lod==2: return
    for s in SIDES:
        a=F[1].at_x(.455,.35,1); b=F[-1].at_x(.455,.75,1)
        p.rod('brushed',(s*.440,a[1]-.01,a[2]-.004),(s*.440,b[1]+.012,b[2]+.006),.006,.004,steps=8)


ARCH=[(.640,.108,.080,2),(.654,.150,.088,4),(.668,.260,.100,7),(.679,.380,.108,8),(.684,.480,.108,8),(.668,.572,.104,8),(.622,.616,.096,6),(.560,.618,.090,4),(.490,.606,.084,3)]


def shield(d,p,st,y,sweep=.02,mat='paint',thick=.075,tie=None):
    """Arched panel ahead of the pod: stations (x, z, chord) from the floor round to the shoulder."""
    rows=[(x,y-sweep*(i/(len(st)-1))**2.5-.115*max(0,1-i/3)**2,z,c,a,.045,thick) for i,(x,z,c,a) in enumerate(st)]
    F=Foil(rows,n=lod(p,30,18,9)); F.emit(p,mat,under='carbon',both=True)
    if tie and d.lod<2:
        for s in SIDES: strut(p,'carbon',tuple(A(tie[0])*A((s,1,1))),tuple(A(tie[1])*A((s,1,1))),.045,.12)


def airbox_slot(p,y0=1.575):
    ring=[(x,y0,z) for x,_,z in oval((0,0,.9945),.036,.0095,lod(p,16,10,6),.5)]
    R=np.stack([[(x*k,y+dy,mix(.9945,z,k2)) for x,y,z in ring] for k,k2,dy in ((1.35,1.5,-.02),(1.25,1.35,.004),(1.02,1.05,.008),(.92,.85,0),(.8,.7,-.06))])
    R=np.concatenate(((A(ring)*A((.4,1,.4))+A((0,-.20,.565)))[None],R))
    with weld(p): emit(p,'cover',np.stack([loop(q) for q in R[:5]]),centre=A((0,y0-.075,.9945)))
    face(p,'shadow',R[4],(0,1,0),ao=.12)


def tyre_fin_rear(p,s):
    if p.build.lod==2: return
    F=Foil([(.470,-.20,.150,.13,6,.02,.06),(.482,-.21,.200,.12,8,.02,.06),(.500,-.225,.235,.10,10,.02,.06)],n=lod(p,8,5,3)); two(p,'carbon',F,s)
