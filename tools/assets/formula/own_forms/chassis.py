"""Assemblies that every block of the own-team cars shares: the tub with its cockpit, the seam between cover and pods,
airboxes, wing stacks, mirrors and the tail. Shapes come from each form module; nothing here fixes a silhouette."""
import numpy as np

from .kit import *   # noqa: F401,F403
from .kit import half_thick, mouth, A, Foil, Rule, Surf, bend, bracket, ease, emit, face, inward, lod, loop, pair, panel, path, sheet, skin, spread, unit, weld


def net(rows):
    """[(y, [(x, z[, weight[, dy]]), ...]), ...] -> control net."""
    out=[]
    for y,pts in rows:
        out.append([(q[0],y+(q[3] if len(q)>3 else 0),q[1],q[2] if len(q)>2 else 1.) for q in pts])
    return A(out)


def onward(N,step,scale=1.):
    """Control station that continues a net beyond its last station with the same tangent."""
    a,b=N[-2],N[-1]
    k=step/np.linalg.norm((b-a)[:,:3],axis=1).mean()
    s=b.copy(); s[:,:3]+=(b-a)[:,:3]*k*scale
    return s


class Tub:
    """The survival cell. Rows go from the tail to the bulkhead; points of the half section from the top centre to the
    belly centre. opening: rows (y, half width) of the cockpit, zero at both ends."""
    def __init__(self,rows,opening):
        self.N=net(rows)
        self.S=Surf(self.N)
        self.gap=Rule(opening)
        self.y0,self.y1=opening[0][0],opening[-1][0]
        self.ys=(rows[0][0],rows[-1][0])
        self.t=np.linspace(0,1,241)
        self.Y=self.S.at([.5],self.t)[:,0,1]

    def v(self,y):
        return np.interp(y,self.Y,self.t)

    def row(self,y,us):
        return self.S.at(us,[float(self.v(y))])[0]

    def flank(self,y,z):
        """Half width of the cell at a height; arrays of z."""
        r=self.row(y,np.linspace(.2,.97,90))
        r=r[np.argmax(r[:,0]*0+np.gradient(r[:,2])<0):]
        o=np.argsort(r[:,2])
        return np.interp(z,r[o,2],r[o,0])

    def deck(self,x,y):
        """Height of the upper skin at half width x."""
        r=self.row(y,np.linspace(0,.55,60))
        k=int(np.argmax(r[:,0]))+1
        return np.interp(x,r[:k,0],r[:k,2])

    def guide(self):
        """Rows (y, half, low, high, bend) that rolling.wishbones reads for its pick-ups."""
        out=[]
        for y in np.linspace(max(self.ys[0],self.y1-.1),self.ys[1],24):
            r=self.row(y,np.linspace(0,1,60))
            out.append((float(y),float(r[:,0].max()),float(r[:,2].min()),float(r[:,2].max()),.36))
        return out

    def build(self,d,p,lip=.017,wall=.17):
        nu=lod(p,30,19,11)
        us=self.S.us(nu)
        n=lod(p,38,22,12)
        inner=(self.y0+self.y1)/2-(self.y1-self.y0)/2*np.cos(np.linspace(0,np.pi,n+1))
        a=np.linspace(self.ys[0],self.y0,lod(p,8,4,2)+1)[:-1]
        b=np.linspace(self.y1,self.ys[1],lod(p,26,13,6)+1)[1:]
        U=[];Y=[]
        for y in np.concatenate((a,inner,b)):
            u0=0.
            if self.y0<y<self.y1:
                r=self.row(y,self.t[:150])
                u0=float(np.interp(float(self.gap(y)),r[:,0],self.t[:150]))
            U.append(u0+(1-u0)*us); Y.append(float(self.v(y)))
        G=self.S.rows(np.array(U),np.array(Y))
        G[-1]=self.S.at(us,[1.])[0]
        G[:,-1,0]=0
        for i in (*range(len(a)),*range(len(a)+len(inner),len(G))): G[i,0,0]=0
        self.G=G
        with weld(p):
            pair(p,'tub',G,centre=(G.mean(1)*A((0,1,1)))[:-1,None])
            # Padded edge of the opening, rolled inwards.
            E=G[len(a):len(a)+len(inner),0]
            ring=np.concatenate((E,(E*A((-1,1,1)))[::-1][1:-1]))
            N=inward(ring,(0,0,1)); up=A((0,0,1.))
            rows=[ring]+[ring+N*lip*(1-np.cos(t))*.8+up*lip*.55*np.sin(t) for t in np.linspace(0,np.pi,lod(p,6,4,2)+1)[1:]]
            emit(p,'tub',np.stack([loop(q) for q in rows]),centre=ring.mean(0)*A((0,1,1))+A((0,0,-.4)),flip=None)
        last=rows[-1]
        deep=[last,last-up*wall*.5+N*.004,last-up*wall]
        emit(p,'raw',np.stack([loop(q) for q in deep]),out=(ring.mean(0)-np.stack([loop(q) for q in deep]))[:-1,:-1],ao=np.array([[.75],[.45],[.2]]))
        # Inner skin: without it the flank opposite the camera shows its culled back, which is a hole.
        if p.build.lod<2:
            m=lod(p,9,5,3); rows=[]
            for y in np.linspace(self.y0-.06,self.y1+.10,lod(p,13,8,5)):
                r=self.row(y,np.linspace(0,1,120)); top=r[:,2].max()-wall*.55
                i=np.argmax(r[:,2]<top); q=r[i:]
                q=q[np.linspace(0,len(q)-1,m+1).round().astype(int)]
                q=np.stack((np.maximum(q[:,0]-.016,0),q[:,1],np.maximum(q[:,2],r[:,2].min()+.012)),-1); q[-1,0]=0; rows.append(q)
            rows=A(rows); mid=rows.mean(1)*A((0,1,1))
            with weld(p):
                for k in (1.,-1.): emit(p,'raw',rows*A((k,1,1)),out=((mid[:,None]-rows)*A((k,1,1)))[:-1,:-1],ao=.3)
        self.rim=ring
        back=np.concatenate((G[0],(G[0]*A((-1,1,1)))[::-1][1:]))
        face(p,'raw',back[:-1],(0,-1,0))
        return G


class Seam:
    """Shared edge of cover and pods: rows (y, x, z, angle). The angle is the common tangent, in degrees from outboard
    (0 flat, -90 straight down), so any cover runs into any pod without a crease."""
    def __init__(self,rows):
        self.R=Rule(rows)
        self.ys=(min(r[0] for r in rows),max(r[0] for r in rows))

    def hug(self,cell,y0,sink=.004):
        """Ahead of y0 the pods root in the flank of the cell: the curve follows it, just under the skin."""
        rows=[]
        for y in np.linspace(*self.ys,60):
            x,z,a=self.R(y)
            k=float(ease(y,y0-.05,y0+.08))
            rows.append((y,mix(x,float(cell.flank(y,z))-sink,k),z,a))
        self.R=Rule(rows)

    def point(self,y):
        r=self.R(y); return A((r[0],y,r[1]))

    def tangent(self,y):
        a=np.radians(self.R(y)[2]); return A((np.cos(a),0,np.sin(a)))

    def pod(self,y,pts,reach=.05):
        """Half section of a pod from the seam outwards."""
        S,T=self.point(y),self.tangent(y)
        a=S+T*reach
        return [(S[0],S[2]),(a[0],a[2])]+list(pts)

    def cover(self,y,pts,reach=.045):
        """Half section of a cover from the seam up to the crown."""
        S,T=self.point(y),self.tangent(y)
        a=S-T*reach
        return [(S[0],S[2]),(a[0],a[2])]+list(pts)

    def snap(self,G,us,vs):
        """Edge column onto the exact curve, the correction fading into the skin."""
        G=G.copy()
        P=np.stack([self.point(y) for y in G[:,0,1]])
        G+=((P-G[:,0])[:,None]*((1-np.clip(us/.35,0,1))**2)[None,:,None])
        G[:,0]=P
        return G

    def tape(self,d,p,y0,y1,N=None):
        """Fixed carbon strip under the joint, seen as the dark shut line."""
        ys=np.linspace(y0,y1,lod(p,50,26,12)+1)
        P=np.stack([self.point(y) for y in ys]); T=np.stack([self.tangent(y) for y in ys])
        n=np.stack((-T[:,2],T[:,1],T[:,0]),-1)
        w=.016
        G=np.stack((P-T*w-n*.006,P-n*.0035,P+T*w-n*.006),1)
        for k in (A((1,1,1)),A((-1,1,1))): emit(p,'shadow',G*k,out=n[:-1,None]*k)


def seat(G,us,height,y1=None,band=.22,sink=.007,blend=.25):
    """Drops the last column of a pod onto the floor: height(x,y). Stations ahead of y1 keep their own foot."""
    G=G.copy()
    f=G[:,-1]
    target=np.array([height(x,y) for x,y in f[:,:2]])-sink
    w=np.ones(len(G)) if y1 is None else 1-ease(f[:,1],y1-blend,y1)
    dz=(target-f[:,2])*w
    k=np.clip((us-(1-band))/band,0,1)**2
    G[:,:,2]+=dz[:,None]*k[None]
    return G


def hem(p,mat,edge,to,both=True):
    """Return flange from an open edge towards an offset (vector or points)."""
    E=A(edge); T=E+A(to) if np.ndim(to)==1 else A(to)
    G=np.stack((E,T))
    c=E.mean(0)
    for k in ((A((1,1,1)),A((-1,1,1))) if both else (A((1,1,1)),)):
        for side in (False,True): emit(p,mat,G*k,flip=side)        # one sheet with two faces


def shell(p,S,thick,nu,nv,mat='carbon',under=None,both=True,rim='raw',out=None,rims=(1,1,1,1),us=None,vs=None):
    """A Surf with gauge: outer skin offset by `thick` along its normals, and closed edges (u0,u1,v0,v1)."""
    us=S.us(nu) if us is None else us; vs=S.vs(nv) if vs is None else vs
    G=S.at(us,vs); N=S.normals(us,vs,1. if out is None else out)
    B=G+N*thick
    for k in ((A((1,1,1)),A((-1,1,1))) if both else (A((1,1,1)),)):
        with weld(p): emit(p,mat,B*k,out=N[:-1,:-1]*k)
        with weld(p): emit(p,under or mat,G*k,out=-N[:-1,:-1]*k)
        for on,a,b,q in ((rims[0],G[:,0],B[:,0],G[:,1]),(rims[1],G[:,-1],B[:,-1],G[:,-2]),(rims[2],G[0],B[0],G[1]),(rims[3],G[-1],B[-1],G[-2])):
            if on: emit(p,rim,np.stack((a,b))*k,out=(a-q)[None,:-1]*k)
    return G,B


def airbox(p,edge,foot,hole,lip=.012,lead=.02,depth=.16,mat='cover',back=(0,-1,0),core='shadow',split=0,face_=None,drop=0.):
    """Intake over the driver. edge: front edge of the cover, seam to crown (half). Points above `foot` make the outline
    of the face; hole=(half width, half height, centre z, exponent, squash) is the mouth: exponent .5 round, .25 square;
    squash narrows its foot. lead pushes the mouth ahead of the outline."""
    E=A(edge)
    i=int(np.argmax(E[:,2]>foot)); i=max(i,1)
    t=(foot-E[i-1,2])/max(1e-9,E[i,2]-E[i-1,2]); f0=E[i-1]+(E[i]-E[i-1])*np.clip(t,0,1)
    half=np.concatenate((f0[None],E[i:]))
    half=half[np.concatenate(([True],np.linalg.norm(np.diff(half,axis=0),axis=1)>2e-4))]
    n=lod(p,9,5,3)
    low=np.linspace(0,1,n+1)[1:-1]
    a,b=half[0],half[0]*A((-1,1,1))
    under=[b+(a-b)*q for q in low]
    ring=np.concatenate((half,(half*A((-1,1,1)))[::-1][1:],under))
    w,h,zc,ex,sq=hole
    ang=np.arctan2(ring[:,0],ring[:,2]-zc)
    s,c=np.abs(np.sin(ang)),np.abs(np.cos(ang))
    r=((s/w)**(1/ex)+(c/h)**(1/ex))**(-ex)
    x=r*np.sin(ang); z=r*np.cos(ang)
    x=x*(1+sq*(z/h-1)*.5)
    yb=ring[:,1].max() if face_ is None else face_
    # The mouth keeps the rake of the outline behind it.
    k=np.polyfit(ring[:,2],ring[:,1],1) if len(ring)>4 else (0,yb)
    y=np.polyval(k,zc+z)
    H=lambda f,dy:np.stack((x*f,y+dy,zc+z*f),-1)
    R0=ring
    steps=[R0,R0+(H(1.22,lead*.6)-R0)*.45,H(1.17,lead*.85),H(1.07,lead+lip*.35),H(1.,lead+lip*.2),H(.965,lead-lip*.7)]
    with weld(p):
        emit(p,mat,np.stack([loop(q) for q in steps]),out=(0,1,0))
    T=[steps[-1],H(.93,-depth*.3)-A((0,0,drop*.35)),H(.84,-depth)-A((0,0,drop))]
    G=np.stack([loop(q) for q in T])
    ctr=np.stack([np.broadcast_to(q.mean(0),q.shape) for q in T])
    emit(p,'carbon',G,out=(ctr[:-1]-G[:-1,:-1]),ao=np.array([[.8],[.45],[.12]]))
    face(p,core,T[-1],(0,1,0),ao=.12)
    if split and p.build.lod<2:
        for q in range(split):
            xx=w*(2*(q+1)/(split+1)-1)
            f,g=sheet(lambda s:np.stack((np.full(len(s),xx),s[:,0],s[:,1]),-1),.004)
            y0=float(np.polyval(k,zc))+lead-.01
            panel(p,'carbon',[(y0,zc-h*.96),(y0-.07,zc-h*.96),(y0-.07,zc+h*.96),(y0,zc+h*.96)],f,g,both=False,step=.5)
    return f0


# --- wings ---------------------------------------------------------------------------------------------------------

def stack(base,elements,xs,X):
    """Elements behind a mainplane. base: Foil of the right half. Each element: dict(start, end, chord, pitch, camber,
    thick, gap, over) where chord, pitch, gap and over are numbers or rows over x/X. Returns the Foils in order."""
    out=[base]
    val=lambda q,u:(Rule(q)(u) if np.ndim(q) else np.full(np.shape(u),float(q)))
    for e in elements:
        prev=out[-1]
        x0,x1=e.get('start',.06),e.get('end',X)
        n=e.get('rows',11)
        x=np.linspace(x0,x1,n); u=x/X
        ch,pt=val(e['chord'],u),val(e['pitch'],u)
        gap,over=val(e.get('gap',.011),u),val(e.get('over',.014),u)
        rows=[]
        for i,xx in enumerate(x):
            te=prev.at_x(xx,1.)
            a=np.radians(pt[i])
            rows.append((xx,te[1]+over[i],te[2]+gap[i],ch[i],pt[i],e.get('camber',.075),e.get('thick',.085)))
        out.append(Foil(rows,n=e.get('n',22)))
    return out


def housing(p,q,c,w,h,depth,skew=0.,square=.55,mat='mirror',nose=.45,glass='glass'):
    """Mirror shell in p and its glass in q; c is the centre of the glass, which looks backwards."""
    n=lod(p,28,16,9)
    a=arc(n)
    prof=[(1,0.),(1.035,.10),(1.,.42),(.86,.70),(.60,.90),(.28,.985),(.02,1.)]
    if p.build.lod: prof=prof[::2]
    def ring(f,t):
        return [(c[0]+w*.5*f*signed(cos(u),square)+skew*t*depth,c[1]+depth*t,c[2]+h*.5*f*signed(sin(u),square)*(1-.10*t)) for u in a]
    with weld(p): emit(p,mat,[ring(f,t) for f,t in prof])
    emit(p,mat,np.stack((ring(1,0),ring(.93,0))),out=(0,-1,0))
    emit(p,'raw',np.stack((ring(.93,0),ring(.91,.12))),out=(c-A(ring(.93,0))[None,:-1]))
    face(q,glass,ring(.92,.06)[:-1],(0,-1,0))


def lamp(p,c,w,h,rows=4,cols=3):
    """Rain light: hooded block with a grid of diodes."""
    x,y,z=c
    p.box('graphite',(x,y+.012,z),(w*1.16,.03,h*1.12),.006)
    p.box('black',(x,y-.004,z),(w,.006,h),.002)
    if p.build.lod: p.box('brake',(x,y-.007,z),(w*.86,.004,h*.9),0); return
    for i in range(cols):
        for j in range(rows):
            p.box('red',(x+w*((i+.5)/cols-.5)*.9,y-.008,z+h*((j+.5)/rows-.5)*.92),(w/cols*.68,.004,h/rows*.66),.0015)


def fin(p,mat,top,base,thick=.006,both=False,step=.08):
    """Spine blade: top and base are runs of (y,z), front to rear."""
    f,g=sheet(lambda q:np.stack((np.zeros(len(q)),q[:,0],q[:,1]),-1),thick)
    n=lod(p,30,16,7)
    P=outline(bend(A(top),n),A(base)[::-1])
    panel(p,mat,P,f,g,both=both,step=step,rim=mat,round_=.5)


def outline(*q):
    from .kit import outline as f
    return f(*q)


# --- running gear --------------------------------------------------------------------------------------------------

def wipe(p):
    """Empties a part that the shared generator filled, to draw the block's own version in the same node."""
    p.pts,p.faces,p.uv,p.ids,p.sm,p.tint,p.skin_ranges=[],[],[],[],[],[],[]
    p.slots={}
    return p


def arm(p,a,b,chord=.075,thick=.20,mat='carbon',flare=1.35,both=True,twist=0.,hint=None):
    """Suspension link with an aerofoil fairing that widens into both of its ends. a inboard, b outboard."""
    a,b=A(a),A(b)
    n=lod(p,7,4,1)
    t=np.linspace(0,1,n+1)
    m=lod(p,9,6,4)
    f=.5-.5*np.cos(np.linspace(0,np.pi,m+1))
    h=half_thick(f)*thick
    ring=np.concatenate((np.stack((.38-f,h),-1),np.stack((.38-f,-h),-1)[::-1][1:]))
    ax=unit(b-a); fwd=A(hint or (0,1,twist)); fwd=unit(fwd-ax*(fwd@ax)); up=np.cross(ax,fwd)
    k=1+(flare-1)*np.abs(2*t-1)**5
    G=np.stack([a+(b-a)*q+(ring[:,:1]*fwd+ring[:,1:]*up*(1+.5*(w-1)))*chord*w for q,w in zip(t,k)])
    for s in ((1.,-1.) if both else (1.,)):
        emit(p,mat,G*A((s,1,1))); face(p,mat,G[-1,:-1]*A((s,1,1)),ax*A((s,1,1)))


def cuff(p,c,n,size,mat='carbon',both=True,depth=.02):
    """Small fairing where a link leaves the bodywork: an oval blister on the skin."""
    if p.build.lod==2: return
    c,n=A(c),unit(n); fwd=unit(A((0,1,0))-n*n[1]); up=np.cross(n,fwd)
    k=lod(p,18,10,6); rows=[]
    for q,h in ((1.25,-.006),(1.,.25),(.82,.7),(.55,1.)):
        rows.append([c+(fwd*np.cos(a)*size[0]+up*np.sin(a)*size[1])*q+n*depth*h for a in arc(k)])
    for s in ((1.,-1.) if both else (1.,)):
        K=A((s,1,1)); G=A(rows)*K
        with weld(p):
            emit(p,mat,G,out=n*K); face(p,mat,G[-1,:-1],n*K,smooth_=True)


def drum(d,key,scoop=(.055,.10),radius=.236,mat='carbon'):
    """Closed brake drum of the big-wheel years with its forward scoop and the disc-side lip. Returns the part."""
    at,w,r=d.wheels[key]; at=A(at); s=-1. if at[0]<0 else 1.
    p=wipe(d.part('carrier_'+key[-2:],tuple(at)))
    e=w/2; K=A((s,1,1)); c=at*K
    n=lod(p,56,30,16)
    prof=[(-e+.060,radius-.004),(-e+.004,radius),(-e-.012,radius-.006),(-e-.022,radius-.030),(-e-.026,radius-.075),(-e-.040,.105),(-e-.052,.072),(-e-.054,.02)]
    G=np.stack([[c+A((t,np.sin(a)*q,np.cos(a)*q)) for a in arc(n)] for t,q in prof])
    with weld(p): emit(p,mat,G*K,centre=(c+A((.1,0,0)))*K)
    if d.lod==2: return p,c,K
    p.rod('steel',tuple((c+A((-e-.05,0,0)))*K),tuple((c+A((e-.045,0,0)))*K),.034,steps=lod(p,14,9,6))
    sx,sz=scoop; front=key[-2]=='f'
    # Scoop: a rounded box that grows out of the drum and opens forwards.
    x0=c[0]-e-.030; z0=c[2]+(.02 if front else .05)
    rows=[]
    for y,k,dx in ((-.13,.25,.03),(-.07,.70,.012),(.02,.96,0),(.10,1.,-.004),(.150,1.03,-.006)):
        rows.append([(x0+dx+sx*k*signed(np.cos(a),.55)*.5-.012,c[1]+y,z0+sz*k*signed(np.sin(a),.55)) for a in arc(lod(p,24,14,8))])
    ring=A(rows[-1])[:-1]
    with weld(p): emit(p,mat,A(rows)*K)
    mouth(p,mat,ring*K,(0,1,0),lip=.004,depth=.09,shrink=.8,core='mesh',both=False)
    return p,c,K


def wake_shield(d,key,angles=(-28,62),over=.105,mat='carbon',tone='paint'):
    """2022-25 fairing over the front tyre: one sheet from the drum, up the inner wall and round over the tread."""
    p=d.part('carrier_'+key[-2:]); at,w,r=d.wheels[key]; at=A(at); s=-1. if at[0]<0 else 1.
    c=at*A((s,1,1)); e=w/2
    rows=[]
    for i,t in enumerate(np.linspace(0,1,7)):
        a=np.radians(mix(angles[0],angles[1],t))
        k=np.sin(np.pi*np.clip(.06+.88*t,0,1))**.55          # fades at both ends
        R=r+.026+.010*t
        pts=[(-e-.016,.215),(-e-.026,mix(.215,R,.45)),(-e-.030,mix(.215,R,.80)),(-e-.024,R+.002),(-e+.02*k,R+.010),(-e+over*k*.8,R+.012),(-e+over*k,R+.010)]
        rows.append([(c[0]+x,c[1]+np.sin(a)*q,c[2]+np.cos(a)*q) for x,q in pts])
    S=Surf(rows)
    K=A((s,1,1))
    us,vs=S.us(lod(p,22,12,6)),S.vs(lod(p,20,11,6))
    G=S.at(us,vs); N=S.normals(us,vs); 
    if (N[len(N)//2,len(us)//4]*A((-1,0,0))).sum()<0: N=-N
    B=G+N*.0045
    with weld(p): emit(p,mat,B*K,out=N[:-1,:-1]*K)
    with weld(p): emit(p,mat,G*K,out=-N[:-1,:-1]*K)
    for a,b,q in ((G[:,-1],B[:,-1],G[:,-2]),(G[0],B[0],G[1]),(G[-1],B[-1],G[-2])): emit(p,'raw',np.stack((a,b))*K,out=(a-q)[None,:-1]*K)


# --- small assemblies shared by the blocks -------------------------------------------------------------------------

def land(G,cell,y0,y1,lo,hi,gap=.004):
    """Front edge of a cover onto the deck of the cell: stations from y0 (free) to y1 (landed), points under `hi`."""
    G=G.copy()
    for i in range(len(G)):
        k=float(ease(G[i,0,1],y0,y1))
        if k<=0: continue
        low=np.where(G[i,:,2]<hi)[0]
        w=k*(1-ease(G[i,low,2],lo,hi)); w[0]=0
        r=cell.row(G[i,0,1],np.linspace(0,.75,260))
        n=np.gradient(r,axis=0); n=unit(np.stack((-n[:,2],0*n[:,0],n[:,0]),-1)); n*=np.sign(n[:1,2:])
        # Nearest place on the skin of the cell, a hair proud of it so that the cover laps over.
        q=G[i,low]; j=np.linalg.norm(q[:,None,::2]-r[None,:,::2],axis=-1).argmin(1)
        T=r[j]+n[j]*gap; T[:,1]=q[:,1]
        G[i,low]=mix(q,T,w[:,None])
    return G


def tube(p,mat,rings,n,cap=False,both=True,out=None):
    """Skin through closed rings given at a few stations: (station, point, xyz). Returns the last and first ring."""
    R=A(rings)
    G=np.stack([path(R[:,j],n) for j in range(R.shape[1])],1)
    G=np.concatenate((G,G[:,:1]),1)
    for s in ((1.,-1.) if both else (1.,)):
        K=A((s,1,1))
        with weld(p):
            emit(p,mat,G*K,centre=(G.mean(1)[:-1,None])*K)
            if cap: face(p,mat,G[-1,:-1]*K,(G[-1].mean(0)-G[-2].mean(0))*K)
    return G


def oval(c,w,h,n,sq=.7,axis='y'):
    """Superellipse ring round c in the plane across y."""
    return [(c[0]+w*signed(np.cos(a),sq),c[1],c[2]+h*signed(np.sin(a),sq)) for a in arc(n)[:-1]]


def blister(p,mat,cell_deck,c,length,width,height,both=True):
    """Bulge on a deck: c=(x,y) centre; cell_deck(x,y) gives the skin below."""
    if p.build.lod==2: return
    n,m=lod(p,14,8,4),lod(p,16,9,5)
    a=np.linspace(-1,1,m+1); b=np.linspace(-1,1,n+1)
    G=np.empty((m+1,n+1,3))
    for i,q in enumerate(a):
        for j,r in enumerate(b):
            w=width*np.sqrt(max(0,1-q*q*.96))**.8
            x=c[0]+r*w*.5; y=c[1]+q*length*.5
            G[i,j]=(x,y,float(cell_deck(abs(x),y))-.003+height*(max(0,1-abs(r)**2.6))*(max(0,1-abs(q)**2.4)))
    for s in ((1.,-1.) if both else (1.,)):
        with weld(p): emit(p,mat,G*A((s,1,1)),out=(0,0,1))


def surf_deck(S,u=(.0,.45)):
    """deck(x,y) of any nose or cover Surf, for blisters and masts."""
    def deck(x,y):
        v=float(S.v_of(y,.1)); r=S.at(np.linspace(*u,50),[v])[0]
        k=int(np.argmax(r[:,0]))+1
        return np.interp(x,r[:k,0],r[:k,2])
    return deck


def spring(p,a,b,r=.022,coils=7,wire=.0045):
    """Damper with its coil spring."""
    a,b=A(a),A(b)
    p.rod('steel',tuple(a),tuple(b),r*.45,steps=lod(p,10,7,4))
    if p.build.lod: p.rod('red',tuple(mix(a,b,.2)),tuple(mix(a,b,.85)),r,steps=lod(p,10,8,5)); return
    k=unit(b-a); u=unit(np.cross(k,(0,0,1.) if abs(k[2])<.9 else (0,1.,0))); w=np.cross(k,u)
    t=np.linspace(0,1,coils*9+1)
    P=[mix(a,b,.2+.65*q)+r*(u*np.cos(2*np.pi*coils*q)+w*np.sin(2*np.pi*coils*q)) for q in t]
    p.hose('red',[tuple(q) for q in P],wire,steps=5)
