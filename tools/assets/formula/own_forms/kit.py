"""Surfacing toolkit of the own-team cars (docs: ../OWN-FORMS.md). RF-CAR-06, RF-3D-05.

Metres, X right, Y forward from the rear axle, Z up. Every function appends to a surface.Part and takes its density from
part.build.lod. Bodies are control nets of cubic B-splines (Surf), so they are smooth by construction and a row of numbers
that is a little off only bends the skin a little; plates and floors are free outlines with real holes (panel); wings are
cambered sections carried along any path (Foil).
"""
from contextlib import contextmanager
from math import cos, pi, sin, tau

import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

from surface import SIDES, Part, arc, mix, ratio, samples, sat, signed, smooth   # noqa: F401  (re-exported to the forms)

A=lambda v: np.asarray(v,dtype=float)
MIRROR=A((-1.,1.,1.))


def lod(p,full,medium,distant):
    return (full,medium,distant)[p.build.lod]


def unit(v):
    v=A(v)
    return v/np.maximum(1e-12,np.linalg.norm(v,axis=-1,keepdims=True))


def ease(x,a,b):
    """0 at a, 1 at b, smooth, for arrays."""
    t=np.clip((A(x)-a)/(b-a),0,1)
    return t*t*(3-2*t)


# --- curves --------------------------------------------------------------------------------------------------------

def basis(K,t,deg=3):
    """Clamped uniform B-spline basis, (len(t), K)."""
    deg=min(deg,K-1)
    t=np.clip(A(t).ravel(),0,1)
    knots=np.concatenate((np.zeros(deg),np.linspace(0,1,K-deg+1),np.ones(deg)))
    span=np.clip(np.searchsorted(knots,t,side='right')-1,deg,K-1)
    N=np.zeros((len(t),K+deg))
    N[np.arange(len(t)),span]=1
    for q in range(1,deg+1):
        M=np.zeros_like(N)
        for i in range(K+deg-q):
            a,b=knots[i+q]-knots[i],knots[i+q+1]-knots[i+1] if i+q+1<len(knots) else 0
            if a>0: M[:,i]+=(t-knots[i])/a*N[:,i]
            if b>0: M[:,i]+=(knots[i+q+1]-t)/b*N[:,i+1]
        N=M
    return N[:,:K]


def homogeneous(net):
    net=A(net)
    if net.shape[-1]<4:
        net=np.concatenate((net,np.ones(net.shape[:-1]+(1,))),-1)
    out=net.copy()
    out[...,:-1]*=net[...,-1:]
    return out


class Rule:
    """Shape-preserving function of one variable read from rows (x, value...); arrays in, arrays out."""
    def __init__(self,rows):
        r=A(sorted(tuple(q) for q in rows))
        self.x,self.y=r[:,0],r[:,1:]
        h=np.diff(self.x)[:,None]
        s=np.diff(self.y,axis=0)/h
        m=np.zeros_like(self.y)
        if len(r)>2:
            w1,w2=2*h[1:]+h[:-1],h[1:]+2*h[:-1]
            same=s[:-1]*s[1:]>0
            with np.errstate(divide='ignore',invalid='ignore'):
                m[1:-1]=np.where(same,(w1+w2)/(w1/s[:-1]+w2/s[1:]),0)
        m[0],m[-1]=s[0],s[-1]
        self.m=m

    def __call__(self,x):
        q=A(x); flat=np.clip(q.ravel(),self.x[0],self.x[-1])
        i=np.clip(np.searchsorted(self.x,flat,side='right')-1,0,len(self.x)-2)
        h=(self.x[i+1]-self.x[i])[:,None]
        t=(flat-self.x[i])[:,None]/h
        a,b=self.y[i],self.y[i+1]
        v=(2*t**3-3*t*t+1)*a+(t**3-2*t*t+t)*h*self.m[i]+(3*t*t-2*t**3)*b+(t**3-t*t)*h*self.m[i+1]
        v=v.reshape(q.shape+(self.y.shape[1],))
        return v[...,0] if self.y.shape[1]==1 else v


def cubic(x,Y,q):
    """Natural C2 spline through the rows of Y at x, read at q."""
    x,Y,q=A(x),A(Y),A(q)
    n=len(x)
    if n<3:
        t=((q-x[0])/(x[-1]-x[0]))[:,None]
        return Y[0]*(1-t)+Y[-1]*t
    h=np.diff(x)
    M=np.zeros((n,n)); R=np.zeros_like(Y)
    M[0,0]=M[-1,-1]=1
    for i in range(1,n-1):
        M[i,i-1:i+2]=h[i-1],2*(h[i-1]+h[i]),h[i]
        R[i]=6*((Y[i+1]-Y[i])/h[i]-(Y[i]-Y[i-1])/h[i-1])
    S=np.linalg.solve(M,R)
    i=np.clip(np.searchsorted(x,q,side='right')-1,0,n-2)
    a,b=((x[i+1]-q)/h[i])[:,None],((q-x[i])/h[i])[:,None]
    return a*Y[i]+b*Y[i+1]+((a**3-a)*S[i]+(b**3-b)*S[i+1])*(h[i]**2)[:,None]/6


def path(points,n):
    """C2 curve through the points, n+1 samples denser where it turns."""
    P=A(points)
    s=np.concatenate(([0],np.cumsum(np.linalg.norm(np.diff(P[:,:3],axis=0),axis=1)**.7)))
    fine=cubic(s,P,np.linspace(0,s[-1],max(60,8*len(P))))
    return fine[0]*0+resample(fine,n)


def bend(points,n,close=False):
    """Clamped B-spline drawn by its control points (weights optional): never overshoots them."""
    H=homogeneous(points)
    q=basis(len(H),np.linspace(0,1,240))@H
    return resample(q[:,:-1]/q[:,-1:],n)


def turning(P):
    d=unit(np.diff(P,axis=0))
    return np.arccos(np.clip((d[1:]*d[:-1]).sum(-1),-1,1))


def spread(P,n,k=.5,must=()):
    """n+1 parameters in [0,1] over the fine polyline(s) P (m or s,m,3), spaced by length and by curvature."""
    P=A(P)
    if P.ndim==2: P=P[None]
    m=P.shape[1]
    L=np.zeros(m-1); T=np.zeros(m-1)
    for q in P:
        l=np.linalg.norm(np.diff(q,axis=0),axis=1)
        L+=l
        a=turning(q)
        T[:-1]+=a/2; T[1:]+=a/2
    dens=(1-k)*L/max(L.sum(),1e-9)+k*T/max(T.sum(),1e-9)+.08/(m-1)
    c=np.concatenate(([0],np.cumsum(dens))); c/=c[-1]
    t=np.interp(np.linspace(0,1,n+1),c,np.linspace(0,1,m))
    for q in sorted(must):
        i=int(np.argmin(abs(t-q)))
        gap=(t[min(i+1,len(t)-1)]-t[max(i-1,0)])*.25
        if 0<i<len(t)-1 and abs(t[i]-q)<gap and not any(abs(t[i]-w)<1e-9 for w in must): t[i]=q
        elif abs(t[i]-q)>1e-9: t=np.insert(t,np.searchsorted(t,q),q)
    return t


def resample(P,n,k=.5):
    P=A(P)
    t=spread(P[:,:3],n,k)
    x=np.linspace(0,1,len(P))
    return np.stack([np.interp(t,x,c) for c in P.T],-1)


# --- meshes --------------------------------------------------------------------------------------------------------

class FormPart:
    """Mixed into the car's Part: skins weld within their own range, so a crease is just two ranges."""
    def join_skin(self):
        if not self.skin_ranges:
            return
        keys=np.rint(np.asarray(self.pts)*2e6).astype(np.int64)
        index=np.arange(len(keys))
        for start,end in self.skin_ranges:
            if end>start:
                _,first,inv=np.unique(keys[start:end],axis=0,return_index=True,return_inverse=True)
                index[start:end]=start+first[inv.ravel()]
        used=np.zeros(len(keys),bool); used[index]=True
        remap=(np.cumsum(used)-1)[index].tolist()
        faces,uv,ids,sm=[],[],[],[]
        at=0
        for f,i,s in zip(self.faces,self.ids,self.sm):
            g=[remap[k] for k in f]; w=self.uv[at:at+len(f)]; at+=len(f)
            keep=[j for j in range(len(g)) if g[j]!=g[j-1]]
            if len(set(g))<3 or len(keep)<3: continue
            faces.append(tuple(g[j] for j in keep)); uv.extend(w[j] for j in keep); ids.append(i); sm.append(s)
        self.faces,self.uv,self.ids,self.sm=faces,uv,ids,sm
        self.pts=[q for q,k in zip(self.pts,used) if k]
        self.tint=[q for q,k in zip(self.tint,used) if k]
        self.skin_ranges.clear()


@contextmanager
def weld(p):
    """Everything emitted inside shares normals wherever its vertices coincide."""
    start=len(p.pts)
    yield
    p.continuous(start)


def emit(p,mat,G,out=None,centre=None,mask=None,ao=1.,flat=False,flip=None):
    """Grid (rows, columns, 3). Faces look away from `centre` (default: the mean of each row) or along `out`."""
    G=A(G)
    m,n=G.shape[:2]
    a=np.cross(G[:-1,1:]-G[:-1,:-1],G[1:,:-1]-G[:-1,:-1])+np.cross(G[1:,:-1]-G[1:,1:],G[:-1,1:]-G[1:,1:])
    if flip is None:
        if out is not None: ref=A(out)
        else:
            mid=(G[:-1,:-1]+G[1:,1:])*.5
            ref=mid-(A(centre) if centre is not None else (G[:-1].mean(1)+G[1:].mean(1))[:,None]*.5)
        flip=float((a*ref).sum())<0
    base=len(p.pts)
    p.pts.extend(map(tuple,G.reshape(-1,3).tolist()))
    if np.ndim(ao): p.tint.extend(np.broadcast_to(ao,(m,n)).ravel().tolist())
    else: p.tint.extend([ao]*(m*n))
    i=np.arange(m*n).reshape(m,n)+base
    q=np.stack((i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]),-1)
    if flip: q=q[...,::-1]
    q=q.reshape(-1,4) if mask is None else q[A(mask).astype(bool)]
    slot,mapper=p.surface(mat)
    p.faces.extend(map(tuple,q.tolist()))
    p.uv.extend([mapper(.5,.5)]*(4*len(q)))
    p.ids.extend([slot]*len(q)); p.sm.extend([not flat]*len(q))


def pair(p,mat,G,**kw):
    """The grid and its mirror image, welded on the centre line."""
    G=A(G)
    c=kw.pop('centre',None); o=kw.pop('out',None)
    for k in (A((1,1,1)),MIRROR):
        emit(p,mat,G*k,centre=None if c is None else A(c)*k,out=None if o is None else A(o)*k,**kw)


def face(p,mat,ring,out,ao=1.,smooth_=False):
    """One polygon looking along out."""
    r=A(ring)
    n=np.cross(r[1:-1]-r[0],r[2:]-r[0]).sum(0)
    p.poly(mat,[tuple(q) for q in r.tolist()],flip=float(n@A(out))<0,ao=ao)
    if smooth_: p.sm[-1]=True


# --- bodies --------------------------------------------------------------------------------------------------------

class Surf:
    """Lofted body. net[station][point]=(x,y,z[,weight]). Points run round the section, stations along the car.

    A weight above 1 pulls the skin to its control point: 1 is a soft shoulder, 3 a tight radius, 8 a crease.
    The four edges are met exactly; `through` makes the skin pass by every station instead of being drawn by them.
    """
    def __init__(self,net,through=False):
        self.H=homogeneous(net)
        if through:
            M=len(self.H); deg=min(3,M-1)
            k=np.concatenate((np.zeros(deg),np.linspace(0,1,M-deg+1),np.ones(deg)))
            g=[k[i+1:i+deg+1].mean() for i in range(M)]
            self.H=np.linalg.solve(basis(M,g),self.H.reshape(M,-1)).reshape(self.H.shape)

    def at(self,u,v):
        """Points at every v (rows) and u (columns)."""
        q=np.einsum('vm,mkc,uk->vuc',basis(len(self.H),v),self.H,basis(self.H.shape[1],u))
        return q[...,:3]/q[...,3:]

    def rows(self,U,v):
        """Each row with its own parameters U[row]."""
        U=A(U)
        row=np.einsum('vm,mkc->vkc',basis(len(self.H),v),self.H)
        q=np.einsum('vkc,vuk->vuc',row,basis(self.H.shape[1],U).reshape(U.shape+(-1,)))
        return q[...,:3]/q[...,3:]

    def point(self,u,v):
        return self.at([u],[v])[0,0]

    def normals(self,u,v,out=1.,e=2e-3):
        u,v=A(u),A(v)
        du=self.at(np.clip(u+e,0,1),v)-self.at(np.clip(u-e,0,1),v)
        dv=self.at(u,np.clip(v+e,0,1))-self.at(u,np.clip(v-e,0,1))
        return unit(np.cross(du,dv))*out

    def outward(self,sign=None):
        """+1 or -1 so that normals() leave the body."""
        q=np.linspace(.05,.95,9)
        P=self.at(q,q); N=self.normals(q,q)
        return 1. if ((P-P.mean(1,keepdims=True))*N).sum()>0 else -1.

    def us(self,n,must=(),k=.55):
        return spread(self.at(np.linspace(0,1,201),np.linspace(0,1,9)),n,k,must)

    def vs(self,n,must=(),k=.4):
        return spread(self.at(np.linspace(0,1,7),np.linspace(0,1,201)).transpose(1,0,2),n,k,must)

    def v_of(self,y,u=.5,axis=1):
        t=np.linspace(0,1,401)
        q=self.at([u],t)[:,0,axis]
        o=np.argsort(q)
        return np.interp(y,q[o],t[o])

    def u_of(self,x,v,axis=0):
        t=np.linspace(0,1,401)
        q=self.at(t,[v])[0,:,axis]
        o=np.argsort(q)
        return float(np.interp(x,q[o],t[o]))


def skin(p,mat,S,nu,nv,holes=(),both=True,centre=None,must_u=(),must_v=(),u=(0.,1.),v=(0.,1.),snap=None,cut=None):
    """Mesh of a Surf, mirrored. holes are (u0,u1,v0,v1) and leave real openings. snap(G,us,vs) may move the edge rows
    onto a shared curve. Returns us, vs and the right-hand grid."""
    if p.build.lod==2: holes=()
    mu=[*must_u,*[q for h in holes for q in h[:2]]]; mv=[*must_v,*[q for h in holes for q in h[2:]]]
    f=lambda lo,hi,t:[(q-lo)/(hi-lo) for q in t if lo<q<hi]
    us=u[0]+(u[1]-u[0])*spread(S.at(np.linspace(*u,161),np.linspace(*v,9)),nu,.55,f(*u,mu))
    vs=v[0]+(v[1]-v[0])*spread(S.at(np.linspace(*u,7),np.linspace(*v,161)).transpose(1,0,2),nv,.4,f(*v,mv))
    G=S.at(us,vs)
    if snap: G=snap(G,us,vs)
    mask=None
    if holes or cut:
        a,b=(us[1:]+us[:-1])*.5,(vs[1:]+vs[:-1])*.5
        mask=np.ones((len(b),len(a)),bool)
        for u0,u1,v0,v1 in holes:
            mask&=~((a>u0)&(a<u1)&(b>v0)[:,None]&(b<v1)[:,None])
    kw=dict(centre=centre,mask=mask)
    if centre is None: kw['centre']=(G[:-1].mean(1)+G[1:].mean(1))[:,None]*.5*A((.35,1,1))
    (pair if both else emit)(p,mat,G,**kw)
    return us,vs,G


def gill(p,S,hole,out,rise=.006,over=.82,reverse=False,depth=.016,mat='paint',both=True):
    """One cooling louvre: a dark pocket under the hole of the skin and the raised lip that covers most of it.
    The lip grows from the edge at v0 (v1 with reverse), which should be the upstream one."""
    if p.build.lod==2: return
    u0,u1,v0,v1=hole
    if reverse: v0,v1=v1,v0
    n=lod(p,8,4,2)
    U=np.linspace(u0,u1,n+1)
    V=np.linspace(v0,v1,3)
    P,N=S.at(U,V),S.normals(U,V,out)
    floor_=P-N*depth
    walls=[np.stack((P[0],floor_[0])),np.stack((P[-1],floor_[-1])),np.stack((P[:,0],floor_[:,0])),np.stack((P[:,-1],floor_[:,-1]))]
    c=P.mean((0,1))
    m=lod(p,3,2,1)
    t=np.linspace(0,1,m+1)
    vv=v0+(v1-v0)*over*t
    Q,M=S.at(U,vv),S.normals(U,vv,out)
    side=np.sin(np.pi*np.clip(np.linspace(0,1,n+1),.0,1))**.35
    H=Q+M*(rise*smooth_a(t)[:,None]*side[None])[...,None]
    for k in ((1.,-1.) if both else (1.,)):
        K=A((k,1,1))
        emit(p,'shadow',floor_*K,out=N.mean((0,1))*K)
        for w in walls: emit(p,'shadow',w*K,out=(c-w.mean((0,1)))*K,ao=.5)
        emit(p,mat,H*K,out=N.mean((0,1))*K)
        emit(p,'raw',(H-M*.0016)*K,out=-N.mean((0,1))*K,ao=.45)
        emit(p,mat,np.stack((H[-1],H[-1]-M[-1]*.0016))*K,out=(P[-1]-P[0]).mean(0)*K)


def smooth_a(t):
    t=np.clip(A(t),0,1)
    return t*t*(3-2*t)


def gills(p,mat,S,nu,nv,panels,centre=None,**kw):
    """skin() with rows of louvres. A panel is dict(u=(u0,u1), v=(v0,v1), n=8, slot=.55, rise=, reverse=)."""
    holes=[]; jobs=[]
    for q in panels:
        v0,v1=q['v']; n=q['n']; w=(v1-v0)/n
        for i in range(n):
            a=v0+w*(i+.5-.5*q.get('slot',.55)); b=a+w*q.get('slot',.55)
            taper=q.get('taper',0.)*(i/(max(1,n-1)))
            h=(q['u'][0]+taper,q['u'][1]-q.get('taper1',0.)*(i/(max(1,n-1))),a,b)
            holes.append(h); jobs.append((h,q))
    if p.build.lod==1:
        # Far away a louvre is a dark slot with its lip, laid on the whole skin.
        r=skin(p,mat,S,nu,nv,centre=centre,**kw)
        o=S.outward()
        for (u0,u1,v0,v1),q in jobs:
            if q.get('reverse'): v0,v1=v1,v0
            U=np.linspace(u0,u1,3); V=A([v0,v1]); s=o*q.get('sign',1)
            P,N=S.at(U,V),S.normals(U,V,s)
            L=P.copy(); L[1]=mix(P[0],P[1],q.get('over',.82)); L[0]+=N[0]*.0008; L[1]+=N[1]*q.get('rise',.006)
            for k in (1.,-1.):
                K=A((k,1,1)); emit(p,'shadow',(P+N*.0008)*K,out=N[:1,:-1]*K); emit(p,mat,L*K,out=N[:1,:-1]*K)
        return r
    r=skin(p,mat,S,nu,nv,holes=holes,centre=centre,**kw)
    if p.build.lod<2:
        o=S.outward()
        for h,q in jobs: gill(p,S,h,o*q.get('sign',1),q.get('rise',.006),q.get('over',.82),q.get('reverse',False),q.get('depth',.016),mat)
    return r


def strip(p,mat,P,N,width=.0024,lift=.0005,both=True,close=False):
    """Shut line or tape lying on a skin: points and their outward normals. Not drawn at a distance."""
    if p.build.lod==2: return
    P,N=A(P),unit(N)
    if close: P=np.vstack((P,P[:1])); N=np.vstack((N,N[:1]))
    side=unit(np.cross(unit(np.gradient(P,axis=0)),N))*width*.5
    G=np.stack((P-side,P+side),1)+(N*lift)[:,None]
    for k in ((1.,-1.) if both else (1.,)):
        emit(p,mat,G*A((k,1,1)),out=N[:,None][:-1]*A((k,1,1)))


def shut(p,S,line,out,mat='shadow',width=.0024,n=None,both=True):
    """Shut line along a polyline of (u,v) on a Surf."""
    if p.build.lod==2: return
    q=A(line)
    t=np.linspace(0,1,(n or lod(p,28,12,2))+1)
    x=np.linspace(0,1,len(q))
    uv=np.stack([np.interp(t,x,c) for c in q.T],-1)
    P=np.array([S.point(*a) for a in uv]); N=np.array([S.normals([a[0]],[a[1]],out)[0,0] for a in uv])
    strip(p,mat,P,N,width,both=both)


def studs(p,S,uvs,out,r=.0045,mat='brushed',both=True):
    """Quarter-turn fasteners on a skin."""
    if p.build.lod: return
    for u,v in uvs:
        c=S.point(u,v); n=S.normals([u],[v],out)[0,0]
        a=unit(np.cross(n,(0,0,1) if abs(n[2])<.9 else (0,1,0))); b=np.cross(n,a)
        ring=[c+n*.0008+(a*cos(t)+b*sin(t))*r for t in arc(8)[:-1]]
        for k in ((1.,-1.) if both else (1.,)):
            face(p,mat,A(ring)*A((k,1,1)),n*A((k,1,1)))


# --- openings ------------------------------------------------------------------------------------------------------

def inward(ring,axis):
    """In-plane normals of a closed smooth loop (first point not repeated) towards its inside."""
    R=A(ring)
    T=unit(np.roll(R,-1,0)-np.roll(R,1,0))
    N=unit(np.cross(A(axis),T))
    if ((R.mean(0)-R)*N).sum()<0: N=-N
    return N


def loop(P):
    return np.concatenate((P,P[:1]))


def mouth(p,mat,ring,axis,lip=.012,depth=.25,shrink=.75,core='mesh',tone='carbon',fins=0,drop=(0,0,0),both=True,turn=None):
    """Duct opening from the closed edge of a body: lip rolled forward and back, throat with depth and radiator core.

    ring: closed loop without repeating its first point, `axis` the way out of the duct. fins draws the core's tubes.
    """
    R=A(ring); ax=unit(axis)
    N=inward(R,ax)
    k=lod(p,7,4,2)
    lip_=A(lip) if np.ndim(lip) else np.full(len(R),float(lip))
    rolls=[R+N*(lip_*(1-cos(a)))[:,None]*.8+ax*(lip_*sin(a))[:,None] for a in np.linspace(0,pi,k+1)]
    inner=rolls[-1]; c=inner.mean(0)
    throat=[inner,inner+N*.006-ax*.010]
    for t in np.linspace(0,1,lod(p,5,3,2)+1)[1:]:
        f=1+(shrink-1)*smooth_a(t)
        throat.append(c+(inner-c)*f-ax*depth*t+A(drop)*smooth_a(t)+N*.012*min(1.,t*4))     # clear of the outer skin at once
    end=throat[-1]; ce=end.mean(0)
    for s in ((1.,-1.) if both else (1.,)):
        K=A((s,1,1))
        emit(p,mat,np.stack([loop(q) for q in rolls])*K,centre=(R.mean(0)-ax*.3)*K,flip=None)
        shade=np.linspace(1,.22,len(throat))[:,None]
        emit(p,tone,np.stack([loop(q) for q in throat])*K,out=((c+ce)*.5-np.stack([loop(q) for q in throat])[:-1,:-1])*K,ao=shade)
        face(p,core,end*K,ax*K,ao=.34)
        if fins and p.build.lod<2:
            up=A((0,0,1.)); sd=unit(np.cross(up,ax))
            w=((end-ce)@sd); h=((end-ce)@up)
            rake=np.linalg.lstsq(np.stack((w,h),-1),(end-ce)@ax,rcond=None)[0]     # the core leans with the mouth
            on=lambda q,z:q+up*z+ax*(((q-ce)@sd)*rake[0]+z*rake[1])
            for i in range(fins):
                x=mix(w.min(),w.max(),(i+1)/(fins+1))
                near=h[np.argsort(abs(w-x))[:4]]
                a,b=min(near.min(),0),max(near.max(),0)
                if b-a<.03: continue
                q=ce+sd*x+ax*.004
                emit(p,'graphite',A([[on(q,a)-sd*.0012,on(q,a)+sd*.0012],[on(q,b)-sd*.0012,on(q,b)+sd*.0012]])*K,out=ax*K,ao=.4)
    return end


def tailpipe(p,mat,a,b,r,wall=.0025,bend_=None,steps=None,inner='shadow'):
    """Open pipe from a to b (or along bend_): outer skin, rolled rim and a dark bore."""
    n=steps or lod(p,28,16,9)
    P=A(bend_) if bend_ is not None else A([a,b])
    T=unit(np.gradient(P,axis=0))
    u=unit(np.cross(T[0],(0,0,1) if abs(T[0][2])<.9 else (1,0,0)))
    rows=[]
    rr=np.broadcast_to(r,(len(P),))
    for q,t,rad in zip(P,T,rr):
        u=unit(u-t*(u@t)); w=np.cross(t,u)
        rows.append([q+(u*cos(k)+w*sin(k))*rad for k in arc(n)])
    G=A(rows); e=T[-1]; c=P[-1]
    ring=lambda k,back:c+(G[-1]-c)*k-e*back
    emit(p,mat,G)
    f=1-wall/rr[-1]
    emit(p,mat,np.stack((G[-1],ring((1+f)/2,-wall*.4),ring(f,0))),out=e)
    emit(p,inner,np.stack((ring(f,0),ring(f*.99,.10))),out=(c-e*.05)-np.stack((ring(f,0),ring(f*.99,.10)))[:-1,:-1],ao=np.array([[.8],[.15]]))
    face(p,'shadow',ring(f*.99,.10)[:-1],e,ao=.1)


# --- plates and floors ---------------------------------------------------------------------------------------------

def rounded(points,p=None,seg=None):
    """Closed outline from corners (a,b[,radius]) with true fillets."""
    seg=seg or (lod(p,6,3,1) if p else 6)
    Q=[tuple(q)+(0.,)*(3-len(q)) for q in points]
    out=[]
    for i,(x,y,r) in enumerate(Q):
        c=A((x,y)); a=A(Q[i-1][:2])-c; b=A(Q[(i+1)%len(Q)][:2])-c
        la,lb=np.linalg.norm(a),np.linalg.norm(b)
        if r<=0 or la<1e-9 or lb<1e-9:
            out.append(c); continue
        a,b=a/la,b/lb
        half=np.arccos(np.clip(a@b,-1,1))/2
        if half>pi/2-.02:
            out.append(c); continue
        t=min(r/np.tan(half),.48*la,.48*lb)
        P0,P2=c+a*t,c+b*t
        w=sin(half)
        for s in np.linspace(0,1,seg+1):
            k0,k1,k2=(1-s)**2,2*s*(1-s)*w,s*s
            out.append((k0*P0+k1*c+k2*P2)/(k0+k1+k2))
    keep=[out[0]]
    for q in out[1:]:
        if np.linalg.norm(q-keep[-1])>1e-5: keep.append(q)
    if np.linalg.norm(keep[0]-keep[-1])<1e-5: keep.pop()
    return A(keep)


def outline(*pieces):
    """Joins open runs of 2-D points into one closed outline without repeated points."""
    P=np.concatenate([A(q)[:,:2] for q in pieces])
    keep=[P[0]]
    for q in P[1:]:
        if np.linalg.norm(q-keep[-1])>1e-5: keep.append(q)
    if np.linalg.norm(keep[0]-keep[-1])<1e-5: keep.pop()
    return A(keep)


def slot(a,b,length,width,angle=0.,n=3):
    """Rounded slot of a plate centred at (a,b); angle in degrees from the first axis."""
    r=width/2; h=max(0,length/2-r)
    q=[(h+r*cos(t),r*sin(t)) for t in np.linspace(-pi/2,pi/2,n+1)]+[(-h-r*cos(t),-r*sin(t)) for t in np.linspace(-pi/2,pi/2,n+1)]
    c,s=cos(angle*pi/180),sin(angle*pi/180)
    return A([(a+x*c-y*s,b+x*s+y*c) for x,y in q])


def inside(P,poly):
    x,y=P.T; r=np.zeros(len(P),bool)
    for a,b in zip(poly,np.roll(poly,-1,0)):
        k=(a[1]>y)!=(b[1]>y)
        with np.errstate(divide='ignore',invalid='ignore'):
            r^=k&(x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])
    return r


def signed_area(P):
    return .5*float((P[:,0]*np.roll(P[:,1],-1)-np.roll(P[:,0],-1)*P[:,1]).sum())


def panel(p,mat,shape,front,back,holes=(),rim='raw',other=None,step=.05,both=True,round_=.4,hole_tone=None,ao=1.):
    """Plate of any outline: `front` and `back` map (n,2) plate coordinates to the two skins in space.

    mat and other paint the front and the back skin, rim the rounded edge. holes are outlines cut right through.
    """
    P=A(shape)
    if signed_area(P)<0: P=P[::-1]
    holes=[A(h) for h in holes] if p.build.lod<2 else []
    lo,hi=P.min(0),P.max(0)
    step=step*lod(p,1,1.9,3.6)
    edges=[P]+holes
    pts=np.concatenate(edges); E=[]; at=0
    for q in edges:
        E+=[(at+i,at+(i+1)%len(q)) for i in range(len(q))]; at+=len(q)
    n=np.maximum(1,np.ceil((hi-lo)/step).astype(int))
    if (n>1).any():
        g=np.stack(np.meshgrid(*[np.linspace(a,b,k+1)[1:-1] if k>1 else [(a+b)/2] for a,b,k in zip(lo,hi,n)],indexing='ij'),-1).reshape(-1,2)
        if len(g):
            keep=inside(g,P)
            for h in holes: keep&=~inside(g,h)
            seg=np.concatenate([np.stack((q,np.roll(q,-1,0)),1) for q in edges])
            d=seg[:,1]-seg[:,0]
            t=np.clip(((g[:,None]-seg[None,:,0])*d).sum(-1)/np.maximum(1e-12,(d*d).sum(-1)),0,1)
            near=np.linalg.norm(g[:,None]-seg[None,:,0]-t[...,None]*d,axis=-1).min(1)
            pts=np.concatenate((pts,g[keep&(near>step*.3)]))
    V,_,F,*_=delaunay_2d_cdt([Vector(q) for q in pts.tolist()],E,[],0,1e-7)
    V=A([tuple(q) for q in V])
    F=np.array([f for f in F if len(f)==3])
    c=V[F].mean(1)
    keep=inside(c,P)
    for h in holes: keep&=~inside(c,h)
    F=F[keep]
    a=V[F]
    ccw=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0])>0
    F[~ccw]=F[~ccw][:,::-1]
    Q=[A(front(V)),A(back(V))]
    # Which side of the plate the counter-clockwise triangles show.
    n0=np.cross(Q[0][F[:,1]]-Q[0][F[:,0]],Q[0][F[:,2]]-Q[0][F[:,0]])
    sign=float((n0*(Q[0][F].mean(1)-Q[1][F].mean(1))).sum())
    for s in ((1.,-1.) if both else (1.,)):
        K=A((s,1,1))
        for k,(q,tone) in enumerate(zip(Q,(mat,other or mat))):
            slot_,mapper=p.surface(tone)
            base=len(p.pts)
            p.pts.extend(map(tuple,(q*K).tolist())); p.tint.extend([ao]*len(q))
            f=F+base
            if (sign<0)^(k==1)^(s<0): f=f[:,::-1]
            p.faces.extend(map(tuple,f.tolist()))
            p.uv.extend([mapper(.5,.5)]*(3*len(f))); p.ids.extend([slot_]*len(f)); p.sm.extend([True]*len(f))
        for i,q in enumerate(edges):
            a,b=A(front(q)),A(back(q))
            T=np.roll(q,-1,0)-np.roll(q,1,0)
            nn=np.stack((T[:,1],-T[:,0]),-1); nn/=np.maximum(1e-12,np.linalg.norm(nn,axis=1))[:,None]
            if i and signed_area(q)>0: nn=-nn
            e=1e-4
            push=(A(front(q+nn*e))+A(back(q+nn*e))-a-b)/(2*e)       # of the middle surface: a bow would tilt one skin
            th=np.linalg.norm(a-b,axis=1)[:,None]
            mid=(a+b)*.5+unit(push)*th*(round_ if not i else 0)
            rows=[a,mid,b] if p.build.lod<2 and not i and round_ else [a,b]
            G=np.stack([loop(r) for r in rows])*K
            ref=loop(push)[None,:-1]*K
            emit(p,(hole_tone or rim) if i else rim,G,out=ref,ao=ao if not i else ao*.7)


def sheet(mid,thick):
    """Front and back maps of a thin plate from its middle surface (n,2)->(n,3)."""
    def normal(q):
        e=5e-4
        return unit(np.cross(A(mid(q+A((e,0))))-A(mid(q-A((e,0)))),A(mid(q+A((0,e))))-A(mid(q-A((0,e))))))
    th=thick if callable(thick) else (lambda q:np.full(len(q),float(thick)))
    return (lambda q:A(mid(q))+normal(q)*(th(q)*.5)[:,None]),(lambda q:A(mid(q))-normal(q)*(th(q)*.5)[:,None])


def upright(x):
    """(y,z) -> space for vertical plates; x is a number or x(y,z)."""
    f=x if callable(x) else (lambda y,z:np.full(np.shape(y),float(x)))
    return lambda q:np.stack((f(q[:,0],q[:,1]),q[:,0],q[:,1]),-1)


def lying(z):
    """(x,y) -> space for floors and shelves."""
    f=z if callable(z) else (lambda x,y:np.full(np.shape(x),float(z)))
    return lambda q:np.stack((q[:,0],q[:,1],f(q[:,0],q[:,1])),-1)


def vane(p,mat,foot,top,thick=.005,lean=None,rim='raw',other=None,both=True,step=.045,holes=(),bow=0.):
    """Curved turning vane between two rails of (x,y,z): the plate coordinate is (along, up) in [0,1]."""
    f,t=A(foot),A(top)
    n=60
    F,T=path(f,n) if len(f)>2 else np.linspace(f[0],f[-1],n+1),path(t,n) if len(t)>2 else np.linspace(t[0],t[-1],n+1)
    s=np.linspace(0,1,n+1)
    L=max(np.linalg.norm(np.diff(F,axis=0),axis=1).sum(),1e-6); Hh=max(np.linalg.norm(T-F,axis=1).mean(),1e-6)
    def mid(q):
        a,b=np.clip(q[:,0]/L,0,1),np.clip(q[:,1]/Hh,0,1)
        lo=np.stack([np.interp(a,s,c) for c in F.T],-1); hi=np.stack([np.interp(a,s,c) for c in T.T],-1)
        out=lo+(hi-lo)*b[:,None]
        if bow: out[:,0]+=bow*np.sin(pi*b)
        # Linear continuation keeps the finite differences alive on the border.
        out+=(F[-1]-F[0])/L*(q[:,0]-a*L)[:,None]+((hi-lo)/Hh)*(q[:,1]-b*Hh)[:,None]
        return out
    m=lod(p,22,12,6)
    e=np.linspace(0,L,m+1)
    shape=outline(np.stack((e,0*e),-1),np.stack((e[::-1],0*e+Hh),-1))
    a,b=sheet(mid,thick)
    panel(p,mat,shape,a,b,holes=[A(h)*A((L,Hh)) for h in holes],rim=rim,other=other,both=both,step=step)


# --- wings ---------------------------------------------------------------------------------------------------------

def camber_line(f,m=.42):
    return np.where(f<m,f/m**2*(2*m-f),(1-2*m+2*m*f-f*f)/(1-m)**2)


def half_thick(f):
    return 5*(.2969*np.sqrt(f)-.1260*f-.3516*f*f+.2843*f**3-.1036*f**4)


class Foil:
    """Inverted aerofoil carried along a path. Rows: x, y, z of the leading edge, chord, pitch in degrees (trailing edge
    up), camber and thickness as fractions of the chord. The section turns with the path, so a tip can roll up into a
    vertical plate; there the pitch opens it towards the car."""
    def __init__(self,rows,through=True,n=24,k=.5,sym=False,m=.42):
        R=A([tuple(r)+(.06,.10)[len(r)-5:] if len(r)<7 else tuple(r) for r in rows])
        if sym:
            half=R[R[:,0]>1e-9]
            mid=R[abs(R[:,0])<=1e-9]
            L=half[::-1].copy(); L[:,0]*=-1
            R=np.concatenate((L,mid,half))
        s=np.concatenate(([0],np.cumsum(np.linalg.norm(np.diff(R[:,:3],axis=0),axis=1))))
        s/=s[-1]
        if through:
            read=lambda t:cubic(s,R,t)
        else:
            read=lambda t:basis(len(R),t)@R
        fine=np.linspace(0,1,321)
        t=spread(read(fine)[:,:3]*A((1,.6,1)),n,k)
        if sym: t=(t+1-t[::-1])/2
        self.t,self.R=t,read(t)
        self.read=read; self.m=m

    def frame(self,R):
        T=np.gradient(R[:,:3],axis=0); T[:,1]=0; T=unit(T)
        n0=np.cross(T,(0,1.,0))
        a=np.radians(R[:,4])[:,None]
        return np.cos(a)*A((0,-1.,0))+np.sin(a)*n0,np.cos(a)*n0+np.sin(a)*A((0,1.,0)),T

    def surface(self,f,side,te=.0016):
        """(chord stations, span, 3); side +1 upper, -1 lower, 0 camber line."""
        f=A(f); R=self.R
        c,n,_=self.frame(R)
        ch,cam,th=R[:,3],R[:,5],R[:,6]
        h=side*(half_thick(f)[:,None]*th*ch+f[:,None]*te/2)-camber_line(f,self.m)[:,None]*cam*ch
        return R[None,:,:3]+f[:,None,None]*(ch[:,None]*c)[None]+h[...,None]*n[None]

    def edge(self,f=1.):
        return self.surface([f],0)[0]

    def at_x(self,x,f,side=0):
        """Point of the section that passes by lateral position x."""
        q=self.surface([f],side)[0]
        o=np.argsort(q[:,0])
        return A([np.interp(x,q[o,0],q[o,i]) for i in range(3)])

    def emit(self,p,mat,under=None,chord=None,both=False,caps=True,te=.0016,tail='raw',f1=1.):
        n=chord or lod(p,11,6,3)
        f=(.5-.5*np.cos(np.linspace(0,pi,n+1)))**1.05*f1
        up,low=self.surface(f,1,te),self.surface(f,-1,te)
        axis=self.surface([.4*f1],0)[0]
        _,nn,T=self.frame(self.R)
        for s in ((1.,-1.) if both else (1.,)):
            K=A((s,1,1))
            with weld(p):
                emit(p,mat,up*K,out=nn[None,:-1]*K)
                emit(p,under or mat,low*K,out=-nn[None,:-1]*K)
            emit(p,tail,np.stack((up[-1],low[-1]))*K,out=((up[-1]+low[-1])/2-axis)[None,:-1]*K,flat=True)
            if caps:
                for i,k in ((0,-1),(-1,1)):
                    face(p,tail,np.concatenate((up[:,i],low[::-1,i][:-1]))*K,T[i]*k*K)
        return self

    def gurney(self,p,h=.012,mat='raw',both=False,trim=0):
        """Lip standing on the trailing edge."""
        if p.build.lod==2: return
        e=self.surface([1.],1)[0]
        c,n,_=self.frame(self.R)
        if trim: e,c,n=e[trim:-trim],c[trim:-trim],n[trim:-trim]
        for s in ((1.,-1.) if both else (1.,)):
            K=A((s,1,1))
            a,b=(e-n*.002)*K,(e+n*h)*K
            emit(p,mat,np.stack((a,b)),out=-c[None,:-1]*K)
            emit(p,mat,np.stack((a+c*.0016*K,b+c*.0016*K)),out=c[None,:-1]*K)
            emit(p,mat,np.stack((b,b+c*.0016*K)),out=n[None,:-1]*K)


def to_side(f,s):
    """Moves a right-hand Foil to side s. The span runs from left to right on both, or pitch and camber would turn over."""
    if s<0:
        f.R=f.R[::-1].copy(); f.R[:,0]*=-1
    return f


def hem_up(foot,top,t,share=.58):
    """Lower edge of a diffuser strake: on the floor under the ramp, climbing towards the roof at the exit (t from 0 to 1),
    so that from behind the strakes hang inside the channel and not as a row of teeth down to the ground."""
    return foot+(top-foot)*share*ease(t,.30,1.)


def bracket(p,front,rear,x,s=1,f0=.86,f1=.22,thick=.0032,rise=.012,mat='carbon'):
    """Slot-gap separator: the little hooked plate that ties an element to the next one."""
    if p.build.lod==2: return
    a=front.at_x(x,f0-.16,1); b=front.at_x(x,.995,1); c=rear.at_x(x,f1*.35,1); d=rear.at_x(x,f1+.12,1)
    base=[(a[1],a[2]-.002),(b[1],b[2]-.003),(c[1],c[2]-.004),(d[1],d[2]-.002)]
    top=[(d[1]+.004,d[2]+.002),(mix(b[1],c[1],.6),max(b[2],c[2])+rise),(mix(a[1],b[1],.5),mix(a[2],b[2],.5)+rise*.7)]
    f,g=sheet(upright(x),thick)
    panel(p,mat,bend_closed(base,top,lod(p,10,5,3)),f,g,both=True,step=.5,rim=mat,round_=0)


def bend_closed(base,top,n):
    b=A(top)
    over=bend(np.concatenate((A(base[-1:]),b,A(base[:1]))),n)
    return outline(A(base),over)


def strut(p,mat,a,b,chord,thick,hint=(0,1,0),taper=1.,n=None,sharp=.25):
    """Streamlined stay with a round nose and a thin tail; chord runs along hint, nose first. thick is a fraction of it."""
    n=n or lod(p,14,9,5)
    a,b=A(a),A(b)
    ax=unit(b-a); h=unit(A(hint)-ax*(A(hint)@ax)); w=np.cross(ax,h)
    f=.5-.5*np.cos(np.linspace(0,pi,n//2+1))
    prof=[(.35-q,t) for q,t in zip(f,half_thick(f))]
    ring=[(c,t) for c,t in prof]+[(c,-t) for c,t in prof[::-1][1:]]
    rows=[]
    for q,k in ((a,1.),(b,taper)):
        rows.append([q+h*c*chord*k+w*t*thick*chord*k for c,t in ring])
    emit(p,mat,rows)


def rivets(p,points,normal,r=.004,mat='brushed',both=True):
    if p.build.lod: return
    n=unit(normal); a=unit(np.cross(n,(0,0,1) if abs(n[2])<.9 else (0,1,0))); b=np.cross(n,a)
    for c in points:
        ring=A([A(c)+n*.0007+(a*cos(t)+b*sin(t))*r for t in arc(8)[:-1]])
        for k in ((1.,-1.) if both else (1.,)): face(p,mat,ring*A((k,1,1)),n*A((k,1,1)))


def hoop(p,mat,points,r,n=None,steps=None,both=False,**kw):
    """Bent tube through the points."""
    P=path(points,n or lod(p,20,10,5))
    for k in ((1.,-1.) if both else (1.,)):
        p.hose(mat,[tuple(q) for q in (P*A((k,1,1)))],r,steps=steps or lod(p,12,8,5),**kw)
