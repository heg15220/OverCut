"""Helper of e1976, e1978 and e1983: lofts drawn by corners with radii, submerged ducts, windows, the V8 in the open,
tubular links and dampers. RF-CAR-06, RF-3D-05."""
import numpy as np

from .kit import *          # noqa: F401,F403
from .kit import A, Rule, Surf, bend, bracket, ease, emit, face, hoop, inward, lod, loop, mouth, pair, panel, path, rounded, sheet, skin, spread, strut, tailpipe, unit, upright, weld
from .chassis import net, spring


# --- sections by corners -------------------------------------------------------------------------------------------

def corner(a,c,b,r,w=1.15):
    a,b,c=A(a),A(b),A(c)
    u,v=a-c,b-c; la,lb=np.linalg.norm(u),np.linalg.norm(v)
    k=min(r,.44*la,.44*lb)
    return [c+u/max(la,1e-9)*k,c,c+v/max(lb,1e-9)*k],[1,w,1]


def section(y,pts,closed=False):
    """Control row from corners (x,z,r[,dy]): the ends of an open run lie on it. Every section of a body needs the same
    number of corners. Edges between corners stay straight."""
    P=A([(q[0],y+(q[3] if len(q)>3 else 0),q[1]) for q in pts]); R=[q[2] if len(q)>2 else 0. for q in pts]
    n=len(P); out=[]
    if closed:
        s=(P[-1]+P[0])/2; out.append((*s,1))
        for i in range(n):
            c,w=corner(P[i-1],P[i],P[(i+1)%n],max(R[i],.002))
            out+=[(*q,k) for q,k in zip(c,w)]
            if i<n-1: out.append((*((P[i]+P[i+1])/2),1))
        out.append((*s,1))
    else:
        out.append((*P[0],1)); out.append((*(P[0]*.6+P[1]*.4),1))
        for i in range(1,n-1):
            c,w=corner(P[i-1],P[i],P[i+1],max(R[i],.002))
            out+=[(*q,k) for q,k in zip(c,w)]
            out.append((*((P[i]+P[i+1])/2 if i<n-2 else P[i]*.4+P[i+1]*.6),1))
        out.append((*P[-1],1))
    return A(out)


def inset(row,d,dy=0.):
    """The same station drawn in towards its centre by d metres: ends of bodies."""
    q=row.copy(); lo,hi=q[:,:3].min(0),q[:,:3].max(0)
    if abs(q[0,0])<1e-9 and abs(q[-1,0])<1e-9: lo[0]=-hi[0]      # half section: it closes on the centre line
    c=(lo+hi)/2; h=np.maximum(1e-6,(hi-lo)/2)
    for i in (0,2): q[:,i]=c[i]+(q[:,i]-c[i])*max(0.,1-d/h[i])
    q[:,1]+=dy
    return q


def rows_net(rows,closed=False,bull=(0,0)):
    """Rows (y,[corners]) -> net; bull rounds the first and the last station by that radius."""
    N=[section(y,p,closed) for y,p in rows]
    s=np.sign(rows[0][0]-rows[-1][0])
    if bull[0]:
        r=bull[0]; a=N[0].copy(); N[0]=a; N[0]=inset(a,0,-s*r); N=[inset(a,r),inset(a,r*.25),inset(a,0,-s*r*.35)]+N
    if bull[1]:
        r=bull[1]; a=N[-1].copy(); N[-1]=inset(a,0,s*r); N=N+[inset(a,0,s*r*.35),inset(a,r*.25),inset(a,r)]
    return A(N)


def solid(p,mat,rows,nu,nv,closed=True,bull=(0,0),ends=(1,1),holes=(),both=True,end='',through=False,snap=None,must_u=()):
    """Body with its ends shut. closed: a ring on the right mirrored to the left; else a half section on the centre line."""
    S=Surf(rows if isinstance(rows,np.ndarray) else rows_net(rows,closed,bull),through)
    if p.build.lod==2: holes=()
    mu=[*must_u,*[q for h in holes for q in h[:2]]]; mv=[q for h in holes for q in h[2:]]
    us,vs=S.us(nu,mu),S.vs(nv,mv)
    G=S.at(us,vs)
    if snap: G=snap(G,us,vs)
    mask=None
    if holes:
        a,b=(us[1:]+us[:-1])*.5,(vs[1:]+vs[:-1])*.5
        mask=np.ones((len(b),len(a)),bool)
        for u0,u1,v0,v1 in holes: mask&=~((a>u0)&(a<u1)&(b>v0)[:,None]&(b<v1)[:,None])
    c=(G[:-1].mean(1)+G[1:].mean(1))[:,None]*.5
    if not closed: c=c*A((0,1,1))
    with weld(p): pair(p,mat,G,centre=c,mask=mask) if both else emit(p,mat,G,centre=c,mask=mask)
    for on,e,k in ((ends[0],G[0],G[0].mean(0)-G[1].mean(0)),(ends[1],G[-1],G[-1].mean(0)-G[-2].mean(0))):
        if not on: continue
        k=k*A((0,1,0))
        if closed:
            for s in ((1,-1) if both else (1,)): face(p,end or mat,(e[:-1])*A((s,1,1)),k)
        else: face(p,end or mat,np.concatenate((e,(e*A((-1,1,1)))[::-1][1:-1])),k)
    S.G,S.us_,S.vs_=G,us,vs
    return S


def on(S,uv):
    from .kit import basis
    uv=np.clip(A(uv),0,1)
    q=np.einsum('pm,mkc,pk->pc',basis(len(S.H),uv[:,1]),S.H,basis(S.H.shape[1],uv[:,0]))
    return q[:,:3]/q[:,3:]


def normal_on(S,uv,out,e=2e-3):
    uv=A(uv)
    f=lambda a,b:on(S,uv+A((a,b)))
    return unit(np.cross(f(e,0)-f(-e,0),f(0,e)-f(0,-e)))*out


def find(S,x=None,y=0.,z=None,u=(0,1)):
    """(u,v) of the skin nearest to a place given by y and either x or z, searched in a range of u."""
    v=float(S.v_of(y,.5*(u[0]+u[1])))
    for _ in range(3):
        t=np.linspace(*u,160); r=S.at(t,[v])[0]
        k=int(np.argmin(abs(r[:,0]-x) if x is not None else abs(r[:,2]-z)))
        v=float(np.clip(v,0,1)); v=float(S.v_of(y,float(t[k])))
    return float(t[k]),v


# --- openings in skins ---------------------------------------------------------------------------------------------

def naca(p,S,rect,out,depth=.055,mat='paint',thick=.004,both=True,front='v0'):
    """Submerged duct in a rectangular hole (u0,u1,v0,v1) of a skin. The throat is at the end away from `front`."""
    if p.build.lod==2: return
    u0,u1,v0,v1=rect
    if front=='v1': v0,v1=v1,v0
    c=on(S,[((u0+u1)/2,v0),((u0+u1)/2,v1),(u0,(v0+v1)/2),(u1,(v0+v1)/2)])
    L,W=np.linalg.norm(c[0]-c[1]),np.linalg.norm(c[2]-c[3])
    uv=lambda q:np.stack((u0+(u1-u0)*(q[:,1]/W),v0+(v1-v0)*(q[:,0]/L)),-1)
    f=lambda q:on(S,uv(q)); g=lambda q:f(q)-normal_on(S,uv(q),out)*thick
    n=lod(p,14,7,3)
    t=np.linspace(0,1,n+1); a=.07+.83*t; w=W*.5*(.10+.74*t**1.55)
    lo=np.stack((a*L,W/2-w),-1); hi=np.stack((a*L,W/2+w),-1)
    m=lod(p,12,6,3)
    rect_=np.concatenate([np.linspace(q,r,m+1)[:-1] for q,r in (((0,0),(L,0)),((L,0),(L,W)),((L,W),(0,W)),((0,W),(0,0)))])
    panel(p,mat,rect_,f,g,holes=[np.concatenate((lo,hi[::-1]))],rim=mat,both=both,step=.06,round_=0,hole_tone=mat)
    N=lambda q:normal_on(S,uv(q),out)
    dp=(depth*np.clip(t*1.06,0,1)**1.1)[:,None]
    Fa,Fb=f(lo)-N(lo)*dp,f(hi)-N(hi)*dp
    for s in ((1,-1) if both else (1,)):
        K=A((s,1,1)); nn=N(A([(L/2,W/2)]))[0]
        emit(p,mat,np.stack((Fa,Fb))*K,out=nn*K,ao=np.array([[1.]])*np.linspace(1,.55,n+1)[None])
        for e,F in ((lo,Fa),(hi,Fb)):
            emit(p,mat,np.stack((f(e)-N(e)*thick*.8,F))*K,out=((f(A([(L*.6,W/2)]))[0]-f(e).mean(0)))*K,ao=.7)
        # Mouth under the rear lip.
        e=np.stack((f(lo[-1:])[0]-nn*thick,f(hi[-1:])[0]-nn*thick,Fb[-1],Fa[-1]))
        face(p,'shadow',e*K,(f(A([(0,W/2)]))[0]-f(A([(L,W/2)]))[0])*K,ao=.2)


def well(p,S,rect,out,depth=.045,slats=4,tilt=40.,lip=.012,mat='paint',core='mesh',both=True,reverse=False,width=.045,rim=True):
    """Hot-air window: a pocket with the core at the bottom, slats across the flow and a lip on its upstream edge."""
    if p.build.lod==2: return
    u0,u1,v0,v1=rect
    n=lod(p,9,5,2)
    edge=np.concatenate([np.linspace(a,b,n+1)[:-1] for a,b in (((u0,v0),(u1,v0)),((u1,v0),(u1,v1)),((u1,v1),(u0,v1)),((u0,v1),(u0,v0)))])
    E=on(S,edge); c=E.mean(0); nn=unit(normal_on(S,[((u0+u1)/2,(v0+v1)/2)],out)[0])
    N=normal_on(S,edge,out)
    D=E-N*depth
    for s in ((1,-1) if both else (1,)):
        K=A((s,1,1))
        emit(p,'shadow',np.stack((loop(E),loop(D)))*K,out=(c-loop(E))[None,:-1]*K,ao=np.array([[.75],[.35]]))
        U=np.linspace(u0,u1,n+1); V=np.linspace(v0,v1,3)
        G=S.at(U,V)-S.normals(U,V,out)*depth
        emit(p,core,G*K,out=nn*K,ao=.5)
        if rim:
            r=np.stack((loop(E),loop(E+N*.004),loop(E+N*.004+(c-E)*.05)))
            emit(p,mat,r*K,out=nn*K)
        if lip:
            q=on(S,np.stack((np.linspace(u0,u1,n+1),np.full(n+1,v1 if reverse else v0)),-1)); d=unit(on(S,[((u0+u1)/2,v1)])[0]-on(S,[((u0+u1)/2,v0)])[0])*(-1 if reverse else 1)
            r=np.stack((q-d*.030,q-d*.008+nn*lip*.8,q+d*.012+nn*lip,q+d*.012+nn*(lip-.003)))
            emit(p,mat,r[:3]*K,out=nn*K); emit(p,'raw',r[2:]*K,out=d*K); emit(p,'raw',np.stack((r[2]-nn*.003,q))*K,out=-nn*K)
        d=unit(on(S,[((u0+u1)/2,v1)])[0]-on(S,[((u0+u1)/2,v0)])[0])*(-1 if reverse else 1); a=np.radians(tilt)
        for i in range(slats):
            t=(i+.6)/slats
            q=on(S,np.stack((np.linspace(u0,u1,n+1),np.full(n+1,v0+(v1-v0)*t)),-1))-nn*.004
            ch=d*np.cos(a)*width-nn*(-np.sin(a))*width*.0
            top=q+nn*.002; low=q-d*np.cos(a)*width-nn*np.sin(a)*width
            w=(nn*np.cos(a)-d*np.sin(a)); B=np.stack((top,low)); emit(p,mat,B*K,out=w*K); emit(p,mat,(B-w*.0025)*K,out=-w*K,ao=.6); emit(p,'raw',np.stack((top,top-w*.0025))*K,out=d*K)


def grid_core(p,quad,mat='mesh',fins=14,axis=None,both=True,frame=.012):
    """Radiator: core on four corners (a,b along the tubes, then c,d), vertical fins and its aluminium tanks."""
    a,b,c,d=map(A,quad); n=unit(np.cross(b-a,d-a))
    if axis is not None and n@A(axis)<0: n=-n
    for s in ((1,-1) if both else (1,)):
        K=A((s,1,1))
        face(p,mat,A((a,b,c,d))*K,n*K,ao=.75); face(p,mat,A((a,b,c,d))*K,-n*K,ao=.5)
        if p.build.lod<2:
            for i in range(fins):
                t=(i+.5)/fins; q,r=mix(a,b,t),mix(d,c,t)
                w=unit(b-a)*.0014
                emit(p,'graphite',np.stack((np.stack((q-w,q+w)),np.stack((r-w,r+w))))*K+n*K*.0012,out=n*K,ao=.8)
        for q,r in ((a,d),(b,c)): p.rod('alloy',tuple(q*K),tuple(r*K),.017,steps=lod(p,10,7,4))


def revolve(p,mat,base,axis,prof,n,both=False,cap=None):
    """Turned piece: prof rows (distance along the axis, radius)."""
    ax=unit(axis); u=unit(np.cross(ax,(0,1.,0) if abs(ax[1])<.9 else (1.,0,0))); w=np.cross(ax,u)
    a=np.linspace(0,2*np.pi,n+1)
    G=np.stack([A(base)+ax*t+(u*np.cos(a)[:,None]+w*np.sin(a)[:,None])*r for t,r in prof])
    d=np.diff(A(prof),axis=0)
    for s in ((1,-1) if both else (1,)):
        K=A((s,1,1))
        # Outward is to the left of the run (t,r).
        nr=[]
        for (t0,r0),(t1,r1) in zip(prof,prof[1:]):
            nr.append(-(r1-r0)*ax+(t1-t0)*(u*np.cos(a[:-1])[:,None]+w*np.sin(a[:-1])[:,None]))
        emit(p,mat,G*K,out=A(nr)*K)
        if cap: face(p,cap,G[-1,:-1]*K,ax*K,ao=.3)
    return G


def link(p,a,b,r,mat='steel',both=True,oval=1.,hint=(0,0,1),joints=True):
    """Tubular suspension link with its rod ends."""
    a,b=A(a),A(b); n=lod(p,12,8,4)
    for s in ((1,-1) if both else (1,)):
        K=A((s,1,1)); p.rod(mat,tuple(a*K),tuple(b*K),r,r,steps=n,oval=oval,hint=hint)
        if joints and p.build.lod==0:
            for q,e in ((a,b),(b,a)):
                k=unit(e-q); p.rod('brushed',tuple(q*K),tuple((q+k*.045)*K),r*1.32,r*1.12,steps=8)
                p.bulb('graphite',tuple(q*K),(r*1.7,)*3,8)


def damper(p,a,b,r=.038,wire=.0065,coils=6,both=True,mat='red'):
    a,b=A(a),A(b)
    for s in ((1,-1) if both else (1,)): coil(p,a*A((s,1,1)),b*A((s,1,1)),r,wire,coils,mat)


def coil(p,a,b,r,wire,coils,mat):
    k=unit(b-a); u=unit(np.cross(k,(0,1.,0) if abs(k[1])<.9 else (1.,0,0))); w=np.cross(k,u)
    p.rod('steel',tuple(a),tuple(b),r*.28,steps=lod(p,10,7,4)); p.rod('brushed',tuple(mix(a,b,.05)),tuple(mix(a,b,.52)),r*.55,steps=lod(p,14,8,4))
    if p.build.lod: p.rod(mat,tuple(mix(a,b,.18)),tuple(mix(a,b,.88)),r,steps=lod(p,10,8,5)); return
    for t in (.17,.89): p.rod('brushed',tuple(mix(a,b,t)),tuple(mix(a,b,t+.018)),r*1.12,steps=16)
    t=np.linspace(0,1,coils*12+1)
    P=[mix(a,b,.19+.69*q)+r*(u*np.cos(2*np.pi*coils*q)+w*np.sin(2*np.pi*coils*q)) for q in t]
    p.hose(mat,[tuple(q) for q in P],wire,steps=6)


# --- the engine in the open ----------------------------------------------------------------------------------------

def vee(p,y0,y1,z=.165,trumpets=.705,heads=True,pipes=None,tail=None,stack_=True):
    """3 litre 90 degree V8 seen from outside. y0 face against the tub, y1 flywheel end, z crank. pipes: collector path
    from the last port, tail its radius."""
    L=y0-y1; ys=[y0-L*(k+.5)/4 for k in range(4)]
    n,m=lod(p,22,13,7),lod(p,6,4,3)
    dz=z-.165
    # Block and sump with the ribs of the crankcase.
    solid(p,'graphite',[(y,[(0,.43+dz),(.085,.43+dz,.01),(.205,.335+dz,.03),(.165,.22+dz,.05),(.135,.075+dz,.025),(0,.075+dz)]) for y in (y0,y0-.02,(y0+y1)/2,y1+.02,y1)],n,m,closed=False)
    if p.build.lod==0:
        for y in np.linspace(y0-.03,y1+.03,6): p.box('graphite',(.0,y,.150+dz),(.348,.012,.10),.003)
        for s in SIDES: p.rod('raw',(s*.205,y0-.13,.245+dz),(s*.205,y0-.24,.245+dz),.038,steps=16); p.rod('brushed',(s*.205,y0-.03,.245+dz),(s*.205,y0-.13,.245+dz),.030,steps=16)
    # Heads and cam covers, square to the 45 degree banks.
    r2=np.sqrt(.5); C=A((.215,.475+dz))
    R=lambda a,b:tuple(C+A((r2,-r2))*a+A((r2,r2))*b)     # a across the bank (outwards down), b along the bank (up)
    def bar(mat,a0,a1,b0,b1,ya,yb,r,nu=None,bull=0.):
        c=[(*R(a0,b0),r*.3),(*R(a0,b1),r),(*R(a1,b1),r),(*R(a1,b0),r*.3)]
        return solid(p,mat,[(y,c) for y in (ya,mix(ya,yb,.3),mix(ya,yb,.7),yb)],nu or lod(p,20,12,6),lod(p,6,4,2),bull=(bull,bull))
    bar('alloy',-.095,.100,-.075,.025,y0-.005,y1+.005,.010)
    for a in (-.052,.056): bar('black',a-.043,a+.043,.020,.068,y0-.002,y1+.002,.024,bull=.008)
    if p.build.lod==0:
        for y in np.linspace(y0-.03,y1+.03,8):
            for a in (-.098,.002,.102):
                q=A((R(a,.030)[0],y,R(a,.030)[1])); k=A((r2,0,r2))
                for s in SIDES: p.rod('brushed',tuple(q*A((s,1,1))),tuple((q+k*.008)*A((s,1,1))),.0055,steps=6)
        for y in ys:
            q=A((R(.0,.03)[0],y,R(.0,.03)[1]))
            for s in SIDES: p.hose('rubber',[tuple((q+A(v))*A((s,1,1))) for v in ((0,0,0),(.012,0,.05),(-.05,.02,.075),(-.13,.05,.03))],.0045,steps=5)
    # Inlets: eight trumpets on their slides.
    if stack_:
        for s in SIDES: p.box('alloy',(s*.080,(y0+y1)/2,.545+dz),(.085,L*.94,.05),.008); p.box('alloy',(s*.098,(y0+y1)/2,.500+dz),(.07,L*.9,.075),.008)
        for y in ys:
            b=A((.079,y,.56+dz)); h=trumpets-.56-dz
            revolve(p,'brushed',b,(-.03,0,1),[(0,.024),(h*.55,.0245),(h*.84,.029),(h*.96,.037),(h,.0415),(h+.002,.040),(h-.008,.034),(h*.80,.026),(h*.35,.022)],lod(p,20,12,7),both=True,cap='shadow')
            if p.build.lod==0:
                for s in SIDES: p.hose('brushed',[(s*.079,y,.615+dz),(s*.04,y,.625+dz),(s*.012,y+.01,.59+dz)],.0035,steps=5)
        if p.build.lod<2:
            p.box('alloy',(0,(y0+y1)/2,.520+dz),(.13,L*.9,.03),.004); p.rod('brushed',(0,y0-.03,.545+dz),(0,y1+.03,.545+dz),.014,steps=10)
            p.box('black',(0,y0-.085,.625+dz),(.10,.12,.055),.008); p.box('red',(0,y0-.085,.654+dz),(.06,.07,.004),.001)
    if pipes is not None:
        # Four into one a side.
        E=A(pipes); r=.0205
        for y in ys:
            a=A((R(.10,-.03)[0],y,R(.10,-.03)[1]))
            q=[a-A((.02,0,-.02)),a+A((.035,-.01,-.030)),mix(a+A((.055,-.04,-.05)),E[0],.35)+A((.02,0,0)),mix(a,E[0],.80)+A((.012,.05*(ys.index(y)<3),0)),E[0]]
            hoop(p,'burnt',q,r,n=lod(p,14,8,4),steps=lod(p,10,7,4),both=True)
        R_=tail or .045
        for s in SIDES:
            revolve(p,'burnt',E[0]*A((s,1,1))+A((0,.05,0)),(E[1]-E[0])*A((s,1,1)),[(0,.036),(.05,.050),(.10,R_)],lod(p,18,11,6))
            tailpipe(p,'burnt',None,None,R_,bend_=(path(E,lod(p,16,9,5))*A((s,1,1))),wall=.003,steps=lod(p,20,12,7))


def rollhoop(d,p,y,base,top,height,r=.0175,foot=.45,stays=None,mat='black'):
    """Bare steel hoop behind the head with its two stays."""
    P=[(base,y,foot),(base*.99,y,height*.72),(mix(base,top,.75),y,height*.93),(top*.55,y,height),(0,y,height)]
    Q=P[:-1]+[P[-1]]+[(-a,b,c) for a,b,c in P[:-1][::-1]]
    hoop(p,mat,Q,r,n=lod(p,36,18,9),steps=lod(p,14,8,5))
    if stays:
        for s in SIDES: p.rod(mat,(s*top*.72,y-.004,height*.955),(s*stays[0],stays[1],stays[2]),r*.78,steps=lod(p,12,8,4))


def perspex(d,p,yf,span,back,height,mat='glass',rim='black',lean=.62,flat=2.1):
    """Curved screen standing on the cell round the front of the cockpit."""
    n=lod(p,30,16,8); t=np.linspace(-1,1,n+1)
    y=yf-back*np.abs(t)**flat; x=np.sign(t)*span*np.sin(np.abs(t)*np.pi/2)**.92
    z=A([d.cell.deck(abs(a),b) for a,b in zip(x,y)])
    h=height*(1-.85*np.abs(t)**2.4)
    foot=np.stack((x,y,z-.004),-1)
    N=np.stack((-x*.9,-(y-yf+back*1.6),0*x),-1); N/=np.maximum(.05,np.linalg.norm(N,axis=1))[:,None]
    G=A([foot+N*(lean*h*k)[:,None]+np.stack((0*h,0*h,h*k),-1) for k in (0,.35,.7,1.)])
    emit(p,mat,G,out=-N[None,:-1]); emit(p,mat,G+N[None]*.003,out=N[None,:-1])
    e=G[-1]; emit(p,rim,np.stack((e-N*.001,e+A((0,0,.004)),e+N*.005)),out=(0,0,1))
    emit(p,'raw',np.stack((foot-N*.012-A((0,0,.002)),foot-N*.012+A((0,0,.010)),foot-N*.002+A((0,0,.012)))),out=(0,0,1))


def tubrows(rows):
    """Corner rows of the cell in the notation of chassis.Tub."""
    return [(y,[(q[0],q[2],q[3],q[1]-y) for q in section(y,p)]) for y,p in rows]


def plate(p,mat,x,pts,thick=.008,rim='raw',step=.12,both=True,holes=()):
    """Vertical plate in the plane x (number or function) with corners (y,z,radius)."""
    f,g=sheet(upright(x),thick)
    panel(p,mat,rounded(pts,p),f,g,rim=rim,step=step,both=both,holes=holes)


def lay(p,mat,z,pts,thick=.008,rim='raw',step=.14,both=True,holes=()):
    """Horizontal plate with corners (x,y,radius)."""
    from .kit import lying
    f,g=sheet(lying(z),thick)
    panel(p,mat,rounded(pts,p),f,g,rim=rim,step=step,both=both,holes=holes)


def snout(cell,rows,tip,flat=.0,round_=.03):
    """Nose from the last station of the cell: corner rows, then a leading edge whose height closes and whose width
    shrinks only by `flat`..1 of the tip radius."""
    N=[cell.N[-1:]]+[section(y,p)[None] for y,p in rows]
    e=section(*tip); c=(e[:,2].min()+e[:,2].max())/2
    def sq(dy,fx,fz):
        q=e.copy(); q[:,1]+=dy; q[:,0]*=fx; q[:,2]=c+(q[:,2]-c)*fz; return q[None]
    N+=[sq(-round_*2,1,1),sq(-round_*.3,1,.94),sq(0,1-.4*flat,.60),sq(0,1-flat,0)]
    return Surf(np.concatenate(N))


def saddle(cell,ys,zs,mat,p,lift=.0015):
    """Lip of a panel lying on the flank of the cell; its middle row is the common joint of covers and pods."""
    G=A([[(float(cell.flank(y,z))+lift,y,z) for y in ys] for z in zs])
    for s in SIDES: emit(p,mat,G*A((s,1,1)),out=(s,0,.2))


def crust(p,mat,S,nu,nv,thick,under='carbon',holes=(),rims=(1,1,1,1),snap=None):
    """Open skin with gauge drawn inwards, real holes and closed edges (u0,u1,v0,v1)."""
    if p.build.lod==2: holes=()
    mu=[q for h in holes for q in h[:2]]; mv=[q for h in holes for q in h[2:]]
    us,vs=S.us(nu,mu),S.vs(nv,mv); o=S.outward(); G=S.at(us,vs)
    if snap: G=snap(G,us,vs)
    N=S.normals(us,vs,o)
    if (N[len(vs)//2,len(us)//2]*(G[len(vs)//2,len(us)//2]-A((0,G[len(vs)//2,0,1],.2)))).sum()<0: N=-N; o=-o
    B=G-N*thick; mask=np.ones((len(vs)-1,len(us)-1),bool); a,b=(us[1:]+us[:-1])*.5,(vs[1:]+vs[:-1])*.5
    for u0,u1,v0,v1 in holes: mask&=~((a>u0)&(a<u1)&(b>v0)[:,None]&(b<v1)[:,None])
    for s in SIDES:
        K=A((s,1,1))
        with weld(p): emit(p,mat,G*K,out=N[:-1,:-1]*K,mask=mask)
        with weld(p): emit(p,under,B*K,out=-N[:-1,:-1]*K,mask=mask,ao=.7)
        for on_,q,r,t in ((rims[0],G[:,0],B[:,0],G[:,1]),(rims[1],G[:,-1],B[:,-1],G[:,-2]),(rims[2],G[0],B[0],G[1]),(rims[3],G[-1],B[-1],G[-2])):
            if on_:
                k=unit(q-t); m=(q+r)/2+k*thick*.42
                with weld(p): emit(p,mat,np.stack((q,q*.35+m*.65+(q-r)*.2,m,r*.35+m*.65+(r-q)*.2,r) if p.build.lod<2 else (q,r))*K,out=(q-t)[None,:-1]*K)
    S.out_,S.G=o,G
    return S


def vault(p,rows,mat='carbon',thick=.007,nu=(26,16,8),nv=(34,18,8),rims=(1,1,1,1)):
    """Tunnel: inverted channel seen from below. rows (y,x inner,x outer,z foot in,z roof,z foot out,r)."""
    N=[section(y,[(xi,z0),(xi+.004,zr,r),(xo-.004,zr,r),(xo,z1)]) for y,xi,xo,z0,zr,z1,r in rows]
    S=Surf(A(N)); us,vs=S.us(lod(p,*nu)),S.vs(lod(p,*nv)); G=S.at(us,vs); N_=S.normals(us,vs,1.)
    if N_[len(vs)//2,len(us)//2,2]>0: N_=-N_                   # into the channel, downwards
    B=G-N_*thick
    for s in SIDES:
        K=A((s,1,1))
        with weld(p): emit(p,mat,G*K,out=N_[:-1,:-1]*K)
        with weld(p): emit(p,mat,B*K,out=-N_[:-1,:-1]*K,ao=.8)
        for on_,q,r,t in ((rims[0],G[:,0],B[:,0],G[:,1]),(rims[1],G[:,-1],B[:,-1],G[:,-2]),(rims[2],G[0],B[0],G[1]),(rims[3],G[-1],B[-1],G[-2])):
            if on_: emit(p,'raw',np.stack((q,r))*K,out=(q-t)[None,:-1]*K)
    S.G=G
    return S
