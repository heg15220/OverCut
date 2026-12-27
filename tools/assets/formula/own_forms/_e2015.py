"""Shared builder of the 2015-16, 2017-18 and 2019-21 blocks (docs/manager/own-car/e2015-e2026.md, 1 to 3).

The three blocks keep one architecture (flat floor with a 50 mm step, 13-inch wheels, raised nose, one rear wing without
a beam) and share nothing of its shape: every number comes from the module of the block, `d.module`. Distances of the
sheet (XF, XR, Z over the reference plane) are turned into car space by g(y), the height of the reference plane, so the
rake of these cars shows on floor, pods, cover and wings alike.
"""
from .kit import *          # noqa: F401,F403
from .chassis import *      # noqa: F401,F403
from .chassis import net, outline, stack


def vane(p,mat,foot,top,thick=.005,rim='raw',other=None,both=True,step=.045,holes=(),bow=0.):
    """kit.vane with as many columns as the plate needs: these cars carry a hundred small ones."""
    f,t=A(foot),A(top)
    n=60
    curve=lambda q:path(q,n) if len(q)>2 else np.linspace(q[0],q[-1],n+1)
    F,T=curve(f),curve(t); s=np.linspace(0,1,n+1)
    L=max(np.linalg.norm(np.diff(F,axis=0),axis=1).sum(),1e-6); Hh=max(np.linalg.norm(T-F,axis=1).mean(),1e-6)
    def mid(q):
        a,b=np.clip(q[:,0]/L,0,1),np.clip(q[:,1]/Hh,0,1)
        lo=np.stack([np.interp(a,s,c) for c in F.T],-1); hi=np.stack([np.interp(a,s,c) for c in T.T],-1)
        out=lo+(hi-lo)*b[:,None]
        if bow: out[:,0]+=bow*np.sin(pi*b)
        out+=(F[-1]-F[0])/L*(q[:,0]-a*L)[:,None]+((hi-lo)/Hh)*(q[:,1]-b*Hh)[:,None]
        return out
    big=max(L,Hh)>.16
    m=1 if len(f)<3 and len(t)<3 else max(2,min(lod(p,20,9,4),int(np.ceil(L/lod(p,.022,.05,.12)))))
    e=np.linspace(0,L,m+1)
    shape=outline(np.stack((e,0*e),-1),np.stack((e[::-1],0*e+Hh),-1))
    a,b=sheet(mid,thick)
    panel(p,mat,shape,a,b,holes=[A(h)*A((L,Hh)) for h in holes],rim=rim,other=other,both=both,step=max(step,L/m) if big else 1.,round_=.4 if big and p.build.lod==0 else 0)


def bracket(p,front,rear,x,rise=.008,thick=.0032,mat='carbon'):
    """Slot-gap separator, six corners."""
    if p.build.lod: return
    a=front.at_x(x,.72,1); b=front.at_x(x,.995,1); c=rear.at_x(x,.10,1); d=rear.at_x(x,.32,1)
    f,g=sheet(upright(x),thick)
    panel(p,mat,A([(a[1],a[2]-.002),(b[1],b[2]-.003),(c[1],c[2]-.004),(d[1],d[2]-.002),(mix(b[1],c[1],.6),max(b[2],c[2])+rise),(mix(a[1],b[1],.5),mix(a[2],b[2],.5)+rise*.7)]),f,g,step=.5,rim=mat,round_=0)


def rake(wb,front,rear):
    return lambda y: rear+(front-rear)*A(y)/wb


# --- skins ---------------------------------------------------------------------------------------------------------

def cell(rows):
    """Tub rows (y, top, half top, half max, half belly, belly[, weight of the top edge])."""
    out=[]
    for r in rows:
        y,zt,wt,wm,wl,zl=r[:6]; k=r[6] if len(r)>6 else 3.
        h=zt-zl
        out.append((y,[(0,zt+.003),(.55*wt,zt+.002),(wt*1.03,zt-.004,k),(wm*1.02,zt-.27*h,1.),(mix(wm,wl,.5)*1.02,mix(zt,zl,.62),1),(wl*1.03,zl+.10*h,1.2),(wl*.80,zl-.003,1.8),(0,zl)]))
    return out


def pod_rows(M,q):
    """Net rows of a pod: a mouth, the way down from it to the floor, and the stations of the sheet."""
    m=q['mouth']; ym=m['y']; g=M.g
    zf=lambda y:float(M.deck(0*A(y)+.4,y))
    # Mouth: (y offset grows outboard: the inlets are swept)
    xi,xo=m['x']; zi,ze=m['low']; hi,he=m['top']; b=m['back']; G=float(g(ym))
    zi,ze,hi,he=(z+G for z in (zi,ze,hi,he))
    first=[(mix(.40,xo,.05),hi+.004,1,-b*.15),(mix(.40,xo,.55),mix(hi,he,.6)+.004,1,-b*.5),(xo-.004,he,m.get('k',2.6),-b*.92),(xo+.006,mix(he,ze,.5),1,-b),
           (xo-.012,ze,2.2,-b*.95),(mix(xi,xo,.45),mix(zi,ze,.45),1,-b*.5),(xi-.012,zi,1,0)]
    rows=[]
    def body(y,sh,zt,ft,x=None):
        s=SEAMP(M,y); a=s[0]+.05; zt=zt+float(g(y)); z0=zf(y); H=zt-z0
        c=q.get('cut',.55); k=q.get('k',1.9); rl=q.get('roll',.0)
        return [(mix(a,sh,.22),mix(s[1]-.02,zt,.62)),(mix(a,sh,.66),zt+.004),(sh+.002,zt-.008-rl,k),(sh+.012,zt-.24*H),
                (mix(sh,ft,c),mix(zt,z0,.56)),(ft-.004,mix(zt,z0,.82)),(ft,z0-.004,1.3)]
    st=[r for r in q['rows']]
    b0=body(*st[0])
    lo=[(p[0],p[1],p[2] if len(p)>2 else 1,p[3] if len(p)>3 else 0) for p in first]
    hi_=[(p[0],p[1],p[2] if len(p)>2 else 1,0) for p in b0]
    ya=st[0][0]
    rows.append((ym,m.get('reach',.03),first))
    for t,yy in ((.10,ym-.035),(.42,mix(ym,ya,.42)),(.78,mix(ym,ya,.75))):
        # The skin under the lip rolls inboard, then falls to the floor: that is where the undercut starts.
        mixp=[]
        for i,(p,h) in enumerate(zip(lo,hi_)):
            w=t if i<4 else (t*.55 if t<.2 else t**1.15)
            mixp.append((mix(p[0],h[0],w),mix(p[1],h[1],w),mix(p[2],h[2],w),p[3]*(1-w)))
        rows.append((yy,mix(m.get('reach',.03),.05,t),mixp))
    for r in st: rows.append((r[0],.05 if r[0]>.9 else .04 if r[0]>.4 else .03,body(*r)))
    G0=float(M.deck(.12,M.YT))
    rows.append((M.YT,.028,[(x,z+M.TAILZ) for x,z in M.TAIL]))
    return rows


def SEAMP(M,y):
    r=M.SEAM.R(y); return float(r[0]),float(r[1])


def sidepod(d,v):
    M=d.module; q=M.PODS[v]
    p=d.part('p_sidepods_'+v)
    S=Surf(net([(y,M.SEAM.pod(y,pts,reach)) for y,reach,pts in pod_rows(M,q)])); o=S.outward()
    foot=q['rows'][0][0]
    def snap(G,us,vs):
        G=M.SEAM.snap(G,us,vs)
        return seat(G,us,lambda x,y:M.deck(x,y),y1=foot+.05,band=.16,sink=.006,blend=.10)
    vy=lambda y,u=.3:float(S.v_of(y,u))
    jobs=[{**k,'v':tuple(vy(t) for t in k['v'])} for k in q.get('gills',[])]
    us,vs,G=gills(p,'paint',S,lod(p,36,18,8),lod(p,46,22,9),jobs,snap=snap)
    front=G[0]; a,b=front[-1],front[0]
    m=lod(p,9,5,3); z=np.linspace(a[2],b[2],m+1)[1:-1]; y=np.linspace(a[1],b[1],m+1)[1:-1]
    inner=np.stack((d.cell.flank(q['mouth']['y'],z)-.004,y,z),-1)
    ring=np.concatenate((front,inner))
    lips=np.concatenate((np.full(len(front),q.get('lip',.012)),np.full(len(inner),.003)))
    lips[:2]=.004; lips[len(front)-2:len(front)]=.004
    mouth(p,'paint',ring,(0,1,0),lip=lips,depth=.30,shrink=.80,fins=9,drop=(-.02,0,-.03))
    hem(p,'raw',G[-1],(0,.03,0))
    if d.lod<2:
        for y in (foot-.02,.62):
            shut(p,S,[(.02,vy(y)),(.80,vy(y))],o)
            studs(p,S,[(k,vy(y)+.008) for k in (.14,.28,.42)],o)
        for t in q.get('splits',()): 
            pass
    if 'spar' in q:
        # Upper impact tube out in the wind, dressed as a small wing: the high short inlet lies behind it.
        w=Foil([(x,y,z,c,t,.03,.15) for x,y,z,c,t in q['spar']],n=lod(p,16,9,5)); w.emit(p,'paint',under='carbon',both=True)
    d.pods=d.__dict__.setdefault('pods_',{}); d.pods[v]=S
    return S


def cover_rows(M,q):
    rows=[(y,pts) for y,pts in q['head']]
    for y,zc,ws,wu in q['rows']:
        xs,zs=SEAMP(M,y); zc=zc+float(M.g(y)); a=xs-.02
        k=q.get('waist',.5)
        rows.append((y,[(mix(a,ws,.75),mix(zs,zc,.14)),(ws,mix(zs,zc,.32)),(mix(ws,wu,k),mix(zs,zc,.52)),(mix(ws,wu,.80),mix(zs,zc,.72)),(wu*1.06,mix(zs,zc,.88)),(wu*.92,zc-.004,1.4),(wu*.45,zc+.001),(0,zc+.001)]))
    return rows


def cover(d,v):
    M=d.module; q=M.COVERS[v]
    p=d.part('p_cover_'+v)
    N=net([(y,M.SEAM.cover(y,pts)) for y,pts in cover_rows(M,q)])
    N[0,:,1]+=q.get('lean',.045)*ease(N[0,:,2],.82,.97)
    S=Surf(N); o=S.outward()
    top=float(d.cell.deck(.18,M.YF))
    snap=lambda G,us,vs:land(M.SEAM.snap(G,us,vs),d.cell,M.YF-.16,M.YF-.01,top+.016,top+.053)
    vy=lambda y,u=.3:float(S.v_of(y,u))
    jobs=[{**k,'v':tuple(vy(t) for t in k['v'])} for k in q.get('gills',[])]
    us,vs,G=gills(p,'cover',S,lod(p,32,17,8),lod(p,44,22,9),jobs,snap=snap)
    foot=float(d.cell.deck(0,M.YF))+.002
    airbox(p,G[0],foot,q['hole'],lip=.013,lead=.028,depth=.16,drop=.02,split=q.get('split',0))
    k=int(np.argmax(G[0][:,2]>foot)); hem(p,'raw',G[0][:k+1],(-.004,-.012,-.012))
    e=G[-1]; full=np.concatenate((e,(e*A((-1,1,1)))[::-1][1:])); c=A((0,M.YT,M.PIPE[1]))
    r=q.get('rim',.93)
    lipr=c+(full-c)*A((r,1,r)); deep=c+(full-c)*A((r*.93,1,r*.93))+A((0,.14,0))
    emit(p,'cover',np.stack((full,lipr)),out=(0,-1,0)); emit(p,'shadow',np.stack((lipr,deep)),out=(c-np.stack((lipr,deep)))[:-1,:-1],ao=np.array([[.6],[.15]]))
    face(p,'shadow',deep,(0,-1,0),ao=.12)
    if q.get('blade'): blade(p,q['blade'],q.get('finw',.012))
    if q.get('fin'): fin(p,'cover',q['fin'][0],q['fin'][1],thick=q.get('finw',.010))
    if q.get('tee'): tee(p,**q['tee'])
    if d.lod<2:
        t=vy(.36); shut(p,S,[(.03,t),(.99,t)],o)
        t=vy(M.YF-.26); shut(p,S,[(.05,t),(.99,t)],o)
        studs(p,S,[(a,vy(y)) for a in (.10,) for y in (1.3,1.0,.7,.42)],o)
    if d.lod<2 and q.get('camera',True):
        # Overhead camera on the crown of the hoop: regulation T shape.
        y=M.YF-.09; z=float(S.point(1.,vy(y,1.))[2])
        strut(p,'carbon',(0,y+.01,z-.012),(0,y,z+.052),.080,.20)
        p.box('black',(0,y+.01,z+.068),(.185,.060,.036),.012)
        for s in SIDES: p.rod('glass',(s*.070,y+.040,z+.068),(s*.070,y+.045,z+.068),.012,steps=12)
    if q.get('extra'): q['extra'](d,p,S,o,vy)
    return S


def tee(p,y,z,half,rows=1,chord=.055,drop=.030,pitch=12,post=None):
    """T-wing: one or two narrow planes whose tips turn down, on the fin or on its own post."""
    for i in range(rows):
        w=Foil([(0,y-.012*i,z+.048*i,chord,pitch,.06,.10),(half*.6,y-.012*i,z+.048*i,chord,pitch,.06,.10),(half-.022,y-.012*i,z+.048*i,chord,pitch,.06,.10),
                (half-.003,y-.014*i,z+.048*i-.010,chord,pitch*.6,.05,.10),(half,y-.016*i,z+.048*i-drop,chord*.92,0,.02,.09)],sym=True,n=lod(p,26,14,8))
        w.emit(p,'paint',under='carbon')
    if post:
        for s in (SIDES if post[2] else (1,)): strut(p,'carbon',(s*post[2],post[0],post[1]),(s*post[2],y-chord*.4,z+.002),.050,.14)


# --- nose ----------------------------------------------------------------------------------------------------------

def nose(d,v):
    """Rows of the sheet (mm behind the tip, width, low, high over the reference plane), from the bulkhead to the tip."""
    M=d.module; q=M.NOSES[v]; p=d.part('p_nose_'+v)
    yt=M.WB+q['tip']; T=Rule([(s,w*.5,lo,hi) for s,w,lo,hi in q['rows']])
    N=d.cell.N; kt,kb=q.get('edge',(2.,1.6))
    def sec(s,f=1.):
        w,lo,hi=T(s); w,lo,hi=w/1000,lo/1000+float(M.g(yt)),hi/1000+float(M.g(yt)); y=yt-s/1000
        c=(lo+hi)/2; h=hi-lo
        pts=[(0,hi+.001),(.55*w,hi+.001),(w*1.03,hi-.003,kt),(w*1.04,mix(hi,lo,.34)),(w*1.04,mix(hi,lo,.68)),(w*1.0,lo+.002,kb),(.6*w,lo-.001),(0,lo-.001)]
        return (y,[(x*f,c+(z-c)*f,*k) for x,z,*k in pts])
    last=q['rows'][-1][0]
    st=[s for s in (600,500,410,330,275,235,205,182,164,148,132,116,100,84,68,52,38,24,12) if s<=last]
    body=net([sec(s) for s in st]+[sec(3,.93),sec(0,.62),sec(0,.0)])
    S=Surf(np.concatenate((N[-1:],onward(N,.10)[None],body)))
    d.nose=d.__dict__.setdefault('nose_',{}); d.nose[v]=S
    us,vs,G=skin(p,'nose',S,lod(p,28,16,7),lod(p,58,26,12))
    o=S.outward()
    if d.lod<2:
        t=float(S.v_of(yt-.47,u=.1)); shut(p,S,[(.0001,t),(.98,t)],o)
        studs(p,S,[(.1,t-.01),(.28,t-.01),(.42,t-.01)],o,r=.0035)
    # Pylons to the neutral centre section of the wing, the same for every wing.
    y0,y1,zw=M.NEUTRAL
    for x0,x1,a,b,holes in q['pylons']:
        ya,yb=yt-a,yt-b
        ztop=float(M.g(yt))+float(T((a+b)*500)[1])/1000+.030
        def mid(s,x0=x0,x1=x1,ztop=ztop): 
            k=np.clip((s[:,1]-zw)/(ztop-zw),0,1); return np.stack((mix(x0,x1,k**1.6),s[:,0],s[:,1]),-1)
        f,gg=sheet(mid,lambda s:.006+.010*np.sin(pi*np.clip((s[:,0]-min(y1,yb))/(max(y0,ya)-min(y1,yb)),.05,.95)))
        shape=outline(bend([(y0,zw),(mix(y0,ya,.35),mix(zw,ztop,.35)),(ya,ztop)],8),bend([(yb,ztop),(mix(yb,y1,.65),mix(zw,ztop,.45)),(y1,zw)],8))
        hs=[]
        for i in range(holes):
            k=(i+1)/(holes+1); yy=mix(mix(y0,ya,.5),mix(y1,yb,.5),k)
            hs.append(slot(yy,mix(zw,ztop,.46),(ztop-zw)*.72,.010,90+np.degrees(np.arctan2(mix(y0,y1,.5)-mix(ya,yb,.5),ztop-zw))))
        panel(p,'nose',shape,f,gg,holes=hs,rim='nose',step=.035,hole_tone='carbon')
    if d.lod<2:
        for h in q.get('marks',[]): mark(p,S,o,yt,**h)
        for h in q.get('ducts',[]): duct(p,S,o,yt,**h)
    for c in q.get('cape',[]): cape(p,M,yt,c)
    if q.get('extra'): q['extra'](d,p,S,yt)


def lobes(p,mat,st,x=0.,lip=.007,depth=.07,core='shadow',sq=.62,back=.0,both=True):
    """Side intake that melts into the skin behind it: st = [((x,y,z), half width, half height)], mouth first."""
    n=lod(p,24,14,8)
    R=A([oval(c,w,h,n,sq) for c,w,h in st]); R[0,:,1]-=back*(R[0,:,2]-R[0,:,2].mean())
    G=tube(p,mat,R,lod(p,16,9,5),both=both)
    mouth(p,mat,G[0,:-1],(0,1,0),lip=lip,depth=depth,shrink=.86,core=core,both=both)


def mark(p,S,o,yt,at,size,u=.0001,both=False,mat='shadow',lip=.004):
    """Flush slot on the nose with a small raised lip behind it: S-duct exit, driver's cooling inlet."""
    t=float(S.v_of(yt-at,u=.05)); c=S.point(u,t); n=S.normals([max(u,.0005)],[t],o)[0,0]
    if u<.01: n=unit(A((0,n[1],n[2])))
    side=unit(np.cross((0,1.,0),n)); up=np.cross(n,side)
    ring=[(size[0]/2*signed(cos(a),.35),size[1]/2*signed(sin(a),.6)) for a in arc(lod(p,24,12,6))[:-1]]
    R=A([c+n*.0012+side*a+up*b for a,b in ring])
    for k in ((1.,-1.) if both else (1.,)):
        K=A((k,1,1)); face(p,mat,R*K,n*K)
        x=np.linspace(-.46,.46,lod(p,12,7,3)+1)
        for w in (1,):
            a=A([c+n*.001+side*size[0]*q+up*size[1]*.5*np.sign(up[1]) for q in x]); b=a+n*lip-up*np.sign(up[1])*.012
            emit(p,'nose',np.stack((a,b))*K,out=n*K); emit(p,'raw',np.stack((a-up*np.sign(up[1])*.0,b-n*.001))*K,out=-n*K)


def duct(p,S,o,yt,at,u,size,depth=.05,both=True):
    """Real opening look on a curved skin: rolled lip standing proud of it and a dark throat."""
    t=float(S.v_of(yt-at,u=u)); c=S.point(u,t); n=S.normals([u],[t],o)[0,0]
    ax=unit(A((0,1.,0))*.9+n*.45); side=unit(np.cross(ax,(0,0,1.) if abs(n[2])<.7 else (1.,0,0))); up=np.cross(side,ax)
    n_=lod(p,22,12,6)
    ring=A([c+ax*.010+side*size[0]/2*signed(cos(a),.6)+up*size[1]/2*signed(sin(a),.6) for a in arc(n_)[:-1]])
    back=A([c-ax*.05+(q-c)*.95-n*.012 for q in ring])
    for s in ((1.,-1.) if both else (1.,)):
        K=A((s,1,1))
        with weld(p): emit(p,'nose',np.stack((loop(back),loop(ring)))*K)
    mouth(p,'nose',ring,ax,lip=.0045,depth=depth,shrink=.8,core='shadow',both=both)


def cape(p,M,yt,rows):
    """Concave blade hung under the nose: rows (mm behind the tip, x0, z0, x1, z1, sag)."""
    N=[]
    for s,x0,z0,x1,z1,h in rows:
        y=yt-s/1000; G=float(M.g(y))
        N.append([(x0,y,z0+G),(mix(x0,x1,.35),y,mix(z0,z1,.30)-h+G),(mix(x0,x1,.72),y,mix(z0,z1,.70)-h+G),(x1,y,z1+G)])
    S=Surf(N); shell(p,S,.005,lod(p,12,7,4),lod(p,18,10,5),mat='paint',under='carbon',out=1. if S.normals([.5],[.5])[0,0,2]>0 else -1.)
    # Two hangers a side from the belly of the nose.
    for s,x0,z0,*_ in rows[1:3]:
        y=yt-s/1000; z=z0+float(M.g(y))
        for k in SIDES: strut(p,'carbon',(k*(x0+.004),y,z-.003),(k*x0*.62,y,z+.115),.045,.12)


# --- front wing ----------------------------------------------------------------------------------------------------

def front_foils(M,q):
    """Mainplane and flaps from the sheet: projected chord and height of the upper edge along the span, share of each
    flap and how the incidence grows from one to the next. The incidence itself is solved."""
    main=[tuple(r) for r in q['main']]; X=main[-1][0]
    half=Foil([(x,y,z,c,a,.050,.090) for x,y,z,c,a in main],n=34)
    total,top=Rule(q['total']),Rule(q['top'])
    fr,wt=q['share'],q['steep']; n=len(fr); gap,over=.0105,.015
    R=Rule([(r[0],*r[1:]) for r in main])
    xs=np.linspace(q['start'],X-.004,13)
    C=np.zeros((n,len(xs))); P=np.zeros((n,len(xs)))
    for j,x in enumerate(xs):
        y,z,c,a=R(x); a=np.radians(a)
        f=A([float(Rule(k)(x)) if np.ndim(k) else k for k in fr]); f=f/f.sum()
        run=max(.05,float(total(x))-c*cos(a))
        proj=f*run+over
        rise=max(.02,float(top(x))+float(M.g(M.WB+.8))-(z+c*sin(a))-gap*n)
        lo,hi=0.,1.35/max(wt)
        for _ in range(40):
            k=(lo+hi)/2
            if (proj*np.tan(k*A(wt))).sum()<rise: lo=k
            else: hi=k
        P[:,j]=np.degrees(lo*A(wt)); C[:,j]=proj/np.cos(lo*A(wt))
    els=[]
    for i in range(n):
        s=q['start']+q.get('step',.012)*i; e=q.get('ends',{}).get(i,X-.004)
        els.append(dict(start=s,end=e,chord=[(x/X,c) for x,c in zip(xs,C[i])],pitch=[(x/X,c) for x,c in zip(xs,P[i])],camber=.075,thick=.085,gap=gap,over=over,rows=12))
    return half,els,X


def wings_front(d):
    M=d.module; Y0,Y1,ZW=M.NEUTRAL
    wing=d.part('front_wing',(0,Y0-.08,.13)); X=M.XW
    plates={s:d.part('front_wing_ep_'+('l' if s<0 else 'r'),(s*X,Y0-.30,.16),wing) for s in SIDES}
    def one(v):
        q=M.FRONT[v]
        p=d.part('p_frontWing_'+v,tuple(wing.centre),wing)
        half,els,X=front_foils(M,q)
        full=Foil([(x,y,z,c,a,.050,.090) for x,y,z,c,a in q['main']],sym=True,n=lod(p,46,24,10)); full.emit(p,'paint',under='carbon',chord=lod(p,10,4,2))
        for e in els: e['n']=lod(p,22,10,4)
        F=stack(half,els,None,X)
        for f in F[1:]: f.emit(p,'paint',under='carbon',both=True,chord=lod(p,8,4,2))
        F[-1].gurney(p,.006,both=True,trim=1)
        if q.get('split'):
            # Slot along the mainplane: read as a dark line with the lip of the next plane behind it.
            f=q['split']; x=np.linspace(.275,X-.03,lod(p,26,13,5)); a=A([half.at_x(t,f,1) for t in x]); b=A([half.at_x(t,f+.055,1) for t in x])
            if d.lod<2:
                for s in SIDES: emit(p,'shadow',np.stack((a+A((0,0,.0012)),b+A((0,0,.0012))))*A((s,1,1)),out=(0,0,1)); emit(p,'paint',np.stack((b+A((0,.004,.0068)),b-A((0,.030,-.0035))))*A((s,1,1)),out=(0,0,1)); emit(p,'raw',np.stack((b+A((0,.004,.0068)),b+A((0,.004,.0))))*A((s,1,1)),out=(0,1,0))
        # Inner ends: the tips of the flaps curl up to one small fence, where the big vortex is born.
        if d.lod<2:
            for i,f in enumerate(F[1:]):
                a,b=f.at_x(f.R[0,0],.0),f.at_x(f.R[0,0],1.); x=f.R[0,0]-.001
                vane(p,'paint',[(x,a[1]+.004,a[2]-.006),(x,b[1]-.002,b[2]-.004)],[(x-.006,a[1]-.004,a[2]+.012),(x-.010,b[1]-.004,b[2]+.013)],thick=.0035,step=.08)
        for a,b in zip(F,F[1:]):
            for x in q['brackets']:
                if x<b.R[-1,0]-.01: bracket(p,a,b,x,rise=.008)
        # Strakes under the outer half, seen from the front.
        if d.lod<2:
            for i,x in enumerate(q['strakes']):
                y=[half.at_x(x,f,-1) for f in (.35,.75,1.)]; e=F[2].at_x(x,.7,-1)
                foot=[(x,y[0][1],y[0][2]-.004),(x+.012,y[1][1],max(M.FOOT,y[1][2]-.032)),(x+.045,e[1],max(M.FOOT,e[2]-.075))]
                topv=[(x,y[0][1]-.001,y[0][2]+.002),(x+.012,y[1][1],y[1][2]+.003),(x+.045,e[1],e[2]+.002)]
                vane(p,'carbon',foot,topv,thick=.0032,step=.07)
        for c in q.get('cascades',[]): cascade(d,p,F,X,c)
        for s in SIDES:
            e=d.part(f'p_frontWing_{v}_ep_{"l" if s<0 else "r"}',tuple(plates[s].centre),plates[s])
            q['plate'](d,e,s,X,F)
    return one


def cascade(d,p,F,X,c):
    """Small stacked planes over the outer half, held by the endplate and by their own inner plate."""
    x0=c['x0']; x1=c.get('x1',X); sw=c.get('sweep',.018)
    for y,z,ch,t in c['rows']:
        Foil([(x0,y,z,ch*.92,t,.08,.08),(mix(x0,x1,.5),y-sw*.45,z+.002,ch,t,.08,.08),(x1,y-sw,z+.004,ch,t-1,.08,.08)],n=lod(p,6,3,2)).emit(p,'paint',under='carbon',both=True,chord=lod(p,8,4,2))
    y,z,ch,t=c['rows'][0]; yl,zl,cl,tl=c['rows'][-1]
    ends=[(y+.012,z-.012,.01),(yl+.004,zl+.016,.02),(yl-cl*cos(np.radians(tl))-.006,zl+cl*sin(np.radians(tl))+.012,.01)]
    # Down to whichever flap lies below.
    pts=[]
    for f in F[1:]:
        for k in (.2,.8):
            r=f.at_x(x0,k,1); pts.append((r[1],r[2]))
    pts=[r for r in pts if ends[2][0]-.01<r[0]<ends[0][0]+.03]
    foot=[(a,b-.002) for a,b in sorted(pts)] if pts else [(ends[2][0],z-.05),(ends[0][0],z-.05)]
    f,g=sheet(upright(x0),.0045)
    panel(p,'paint',rounded(ends+foot,p),f,g,rim='raw',step=.08)
    if c.get('tip'):
        yy=[r[0] for r in c['rows']]
        f,g=sheet(upright(x1),.0045); panel(p,'paint',rounded(ends+foot,p),f,g,rim='raw',step=.08)


def plate(d,e,s,X,pts,lean=lambda y,z:0*y,thick=.009,holes=(),mat='paint'):
    f,g=sheet(upright(lambda y,z:s*(X+lean(y,z))),thick)
    panel(e,mat,rounded(pts,e),f,g,holes=holes,both=False,rim='raw',step=.035)


def runner(d,e,s,X,ya,yb,z,wide,lean=lambda y,z:0*y,arch=0.,mat='carbon'):
    """Footplate: a flat runner or a small tunnel outside the endplate."""
    y=np.linspace(ya,yb,lod(e,18,10,5)+1); k=np.minimum(1,(ya-y)/.09+.10)
    m=lod(e,8,5,3) if arch else 1
    rows=[]
    for i in range(m+1):
        t=i/m; x=X+lean(y,0*y+z)+wide*k*t
        rows.append(np.stack((s*x,y,z+arch*k*np.sin(pi*t)),-1))
    G=A(rows)
    with weld(e): emit(e,mat,G,out=(0,0,1))
    with weld(e): emit(e,mat,G-A((0,0,.0035)),out=(0,0,-1))
    emit(e,'raw',np.stack((G[-1],G[-1]-A((0,0,.0035)))),out=(s,0,0)); emit(e,'raw',np.stack((G[:,-1],G[:,-1]-A((0,0,.0035)))),out=(0,-1,0))


# --- rear wing -----------------------------------------------------------------------------------------------------

def notches(a,b,n,depth,width):
    """Run from a to b with n open cuts of the given depth vector, for the outline of a plate."""
    a,b,D=A(a),A(b),A(depth); out=[]; L=np.linalg.norm(b-a); t=(b-a)/L
    for i in range(n):
        c=a+(b-a)*(i+.5)/n if n>1 else (a+b)/2
        p0,p1=c-t*width/2,c+t*width/2
        out+=[p0,p0+D,p1+D,p1]
    return [tuple(q) for q in out]


def wings_rear(d):
    M=d.module; W=M.RBOX
    te=W['te']; fy,fz=te[0]+W.get('lap',.016),te[1]+W.get('slot',.0145); fc,fa,hinge=W['flap']
    a=np.radians(fa); pivot=(0,fy-fc*hinge*cos(a),fz+fc*hinge*sin(a))
    node=d.part('rear_flap',pivot)
    d.mounts['rear']={'node':'rear_flap','axis':'x','sign':1,'chordM':fc,'pivotFraction':hinge}
    XR=W['x']; angles=[]
    def one(v):
        q=M.REAR[v]; p=d.part('p_rearWing_'+v); fl=d.part(f'p_rearWing_{v}_flap',pivot,node)
        rows=[]
        for x in (0,XR*.3,XR*.55,XR*.78,XR*.92,XR-.004):
            u=x/XR; c=q['chord']; t=np.radians(q['pitch']+q.get('spoon',0)*(1-ease(u,.25,.80)))
            rows.append((x,te[0]+c*cos(t),te[1]-c*sin(t),c,float(np.degrees(t)),.088,.112))
        main=Foil(rows,sym=True,n=lod(p,34,16,8)); main.emit(p,'paint',under='paint')
        dc,da=q.get('fc',1.),q.get('fa',fa); b=np.radians(da)
        # Whatever its chord and incidence, every flap starts on the same slot; the hinge is the common one.
        fr=[(x,fy,fz,fc*dc,da,.075,.090) for x in (0,.02,.05,.15,XR*.7,XR-.006)]
        flap=Foil(fr,sym=True,n=lod(p,30,12,4)); flap.emit(fl,'paint',under='paint')
        if q.get('gurney',1): flap.gurney(fl,.012 if q['chord']>.2 else .006)
        if q.get('vee') and d.lod<2:
            # V notch in the middle of the upper edge.
            m=flap.at_x(0,1.,1); k=flap.at_x(0,.90,1)
            face(fl,'shadow',A([(-.030,m[1]-.002,m[2]+.014),(.030,m[1]-.002,m[2]+.014),(0,k[1]+.004,k[2]+.006)]),(0,.6,.8)); 
        calibrate_flap(d,main,flap,pivot,XR-.02,angles,v)
        X=M.RPLATE['x']
        f,g=sheet(upright(X),M.RPLATE.get('thick',.010))
        panel(p,'paint',M.RPLATE[v](p),f,g,holes=[h for h in M.RSLOTS[v](p)] if d.lod<2 else (),rim='raw',step=.055,hole_tone='paint')
        if d.lod<2 and q.get('bolts',1):
            r=[main.at_x(XR,.3),main.at_x(XR,.75),flap.at_x(XR,.5)]
            x=float(A(X(A([r[0][1]]),A([r[0][2]])))[0]) if callable(X) else X
            rivets(p,[(x+.006,t[1],t[2]) for t in r],(1,0,0),r=.006)
        # Stays and the flap's actuator.
        zt=main.at_x(0.,.34,1); zb=main.at_x(0.,.45,-1)
        for x in q['stays']:
            f,g=sheet(upright(x),.011)
            if q.get('swan',0):
                le=main.at_x(0.,0.); r0,r1=W['root']
                neck=[(r0+.05,r1),(r0+.07,mix(r1,zt[2],.45)),(le[1]+.040,mix(r1,zt[2],.84)),(le[1]+.052,zt[2]+.004),(le[1]+.010,zt[2]+.046),(zt[1]-.010,zt[2]+.014)]
                wide=[.115,.090,.066,.050,.042,.040]
            else:
                neck=[(W['root'][0],W['root'][1]),(mix(W['root'][0],zb[1],.35),mix(W['root'][1],zb[2],.35)),(mix(W['root'][0],zb[1],.8),mix(W['root'][1],zb[2],.75)),(zb[1],zb[2]+.010)]
                wide=[.135,.110,.105,.130]
            P=path([(0,y,z) for y,z in neck],24)[:,1:]; T=unit(np.gradient(P,axis=0)); Nn=np.stack((-T[:,1],T[:,0]),-1)
            ww=np.interp(np.linspace(0,1,len(P)),np.linspace(0,1,len(wide)),wide)[:,None]*.5
            for k in ((1,-1) if x else (1,)):
                f,g=sheet(upright(k*x),.011); panel(p,'carbon',outline(P+Nn*ww,(P-Nn*ww)[::-1]),f,g,both=False,step=.05)
        m=main.at_x(0.,.35,1); t=flap.at_x(0,.55,1)
        n=lod(p,16,10,5)
        rows=[]
        for y,z,rx,rz in ((m[1]+.055,m[2]+.030,.004,.004),(m[1]+.030,m[2]+.034,.013,.016),(m[1]-.03,m[2]+.040,.018,.022),(fy+.01,fz+.050,.017,.022),(fy-.05,fz+.070,.010,.014),(fy-.075,fz+.080,.003,.004)):
            rows.append([(rx*signed(cos(a_),.7),y,z+rz*signed(sin(a_),.7)) for a_ in arc(n)])
        with weld(p): emit(p,'carbon',rows)
        if d.lod<2:
            strut(p,'carbon',(0,m[1],m[2]-.004),(0,m[1]-.01,m[2]+.030),.06,.16)
            p.rod('steel',(0,fy-.03,fz+.062),(0,t[1],t[2]+.004),.0045,steps=7)
    return one


def calibrate_flap(d,main,flap,pivot,half,angles,v):
    from hinges import calibrate
    def cols(F):
        return [(x,y,z,c*cos(t*pi/180),c*sin(t*pi/180)) for x,y,z,c,t,k,h in F.R.tolist() if x>=-1e-9]
    try:
        calibrate(d,cols(main),cols(flap),(.112,.088),(.090,.075),pivot,half,None)
    except Exception as e:
        print('  flap',v,type(e).__name__,e); d.mounts['rear'].setdefault('angleRad',float(np.radians(22)))
    angles.append(d.mounts['rear']['angleRad']); d.mounts['rear']['angleRad']=min(angles)
    if hasattr(d,'slot'): d.slots['rear_'+v]=d.slot


# --- floor ---------------------------------------------------------------------------------------------------------

def floor(d,v):
    M=d.module; q=M.FLOORS[v]; p=d.part('p_floor_'+v)
    edge=q['edge']; n=lod(p,60,28,12)
    lim=Rule([(y,x) for y,x in edge])
    curl=q.get('curl')
    def top(x,y):
        x=np.abs(x); z=M.deck(x,y)
        if curl:
            h,w,a,b=curl; z=z+h*ease(x,lim(y)-w,lim(y))**1.4*ease(y,a,a+.12)*(1-ease(y,b-.12,b))*(1. if len(curl)<5 else 1)
        if q.get('wave'): z=z+q['wave']*(.5+.5*np.cos(A(y)*2*pi/.105))*ease(x,lim(y)-.05,lim(y))*ease(y,.55,.65)*(1-ease(y,1.6,1.7))
        return z
    low=lambda x,y:top(x,y)-.013-0*x
    lead=[(x,y) for x,y in M.LEAD]
    E=[(x,y) for y,x in edge]
    right=np.concatenate((bend(lead,lod(p,18,10,5)) if q.get('softlead',True) else A(lead),A([]).reshape(0,2),polyline(E,.09*lod(p,1,2,5))[1:]))
    panel(p,'carbon',np.concatenate((right,A([(0,M.YK)]))),lying(top),lying(low),holes=q['holes'](p) if d.lod<2 else (),rim='raw',step=.080,hole_tone='shadow')
    plank(d,p)
    if q.get('extra'): q['extra'](d,p,top)
    if d.lod<2: rivets(p,[(x,y,float(top(A([x]),A([y]))[0])) for x,y in q.get('bolts',[(.56,2.18),(.62,1.5),(.60,1.0)])],(0,0,1))


def polyline(P,step):
    """Straight runs kept straight, split so that the plate follows the rake and the curls."""
    P=A(P); out=[P[0]]
    for a,b in zip(P,P[1:]):
        n=max(1,int(np.ceil(np.linalg.norm(b-a)/step)))
        out+=[a+(b-a)*(i+1)/n for i in range(n)]
    return A(out)


def plank(d,p):
    """Reference plane, wooden board and the tongue under the cell with its bib and stay."""
    M=d.module; g=M.g; y1=M.WB-M.TONGUE
    f,k=lying(lambda x,y:g(y)+.003+0*x),lying(lambda x,y:g(y)-.007+0*x)
    panel(p,'plank',rounded([(-.15,M.YK+.03),(.15,M.YK+.03),(.15,y1-.12),(.10,y1-.02,.04),(-.10,y1-.02,.04),(-.15,y1-.12)],p),f,k,both=False,rim='plank',step=.4,round_=0)
    # Step between the reference and the step planes, closed at the sides.
    ys=np.linspace(M.YK,y1-.40,lod(p,10,6,3)+1); w=.20
    for s in SIDES: emit(p,'carbon',np.stack((np.stack((s*w+0*ys,ys,g(ys)+.002),-1),np.stack((s*w+0*ys,ys,M.deck(w+0*ys,ys)-.012),-1))),out=(s,0,0))
    f,k=lying(lambda x,y:g(y)+.002+0*x),lying(lambda x,y:g(y)-.001+0*x)
    panel(p,'carbon',rounded([(-w,M.YK),(w,M.YK),(w,y1-.30),(.235,y1-.10,.05),(.215,y1,.05),(-.215,y1,.05),(-.235,y1-.10,.05),(-w,y1-.30)],p),f,k,both=False,rim='raw',step=.4,round_=0)
    # Tongue: a wedge that thickens back into the belly of the cell.
    f,k=lying(lambda x,y:g(y)+.012+.075*(1-ease(np.abs(x),.05,.19))*(1-ease(y,y1-.62,y1-.12))),lying(lambda x,y:g(y)+.002+0*x)
    panel(p,'carbon',rounded([(-.21,y1-.80),(.21,y1-.80),(.232,y1-.10,.05),(.205,y1-.01,.05),(-.205,y1-.01,.05),(-.232,y1-.10,.05)],p),f,k,both=False,rim='raw',step=.07)
    strut(p,'carbon',(0,y1-.16,float(g(y1))+.012),(0,y1-.13,float(d.cell.S.point(1.,float(d.cell.v(y1-.13)))[2])+.02),.10,.12)


# --- diffuser ------------------------------------------------------------------------------------------------------

def diffuser(d,v):
    """Ramp from the step plane, side walls, strakes and the raised centre round the gearbox."""
    M=d.module; q=M.DIFF[v]; p=d.part('p_diffuser_'+v); g=M.g; Y0,Y1=M.YK,M.YD; W=M.DIFFW
    base=lambda y:float(g(y))
    roof=lambda y:float(M.ramp(y))
    ys=np.linspace(Y0+.012,Y1,7)
    rows=[]
    for y in ys:
        zr=roof(y); w=W; b=base(y)+.016; c=q.get('corner',2.6); t=(Y0-y)/(Y0-Y1)
        zc=zr+q.get('hump',.0)*ease(t,.1,.9); k=q.get('drop',0.)*t
        rows.append((y,[(0,zc),(.10,zc),(.165,zr+.0,1.6),(.26,zr),(.38,zr-k*.25),(w-.045,zr-k),(w-.004,zr-.004-k,c),(w,mix(zr-k,b,.5)),(w+.002,b)]))
    S=Surf(net(rows)); sg=1. if S.outward()>0 else -1.
    G,O=shell(p,S,.007,lod(p,30,16,8),lod(p,12,6,3),out=sg)
    under=lambda x,y:float(np.interp(x,*edge_at(S,y,Y0,Y1)))
    n=lod(p,8,4,2)
    for x0,x1,ya,yb,cut in q['strakes']:
        y=np.linspace(ya,yb,n+1); t=(ya-y)/(ya-yb); x=x0+(x1-x0)*t**1.4
        top=np.stack((x,y,[under(a,b)-.001 for a,b in zip(x,y)]),-1); foot=np.stack((x,y,hem_up(g(y)+.012+cut,top[:,2],t)),-1)
        vane(p,'carbon',foot,top,thick=.0055,step=.09)
        if q.get('teeth') and d.lod<2:
            for i in range(4):
                yy=yb+.035*i+.008; a=A([np.interp(yy,y[::-1],foot[::-1,k]) for k in range(3)]); vane(p,'carbon',[(a[0],a[1]+.020,a[2]+.001),(a[0],a[1],a[2]+.001)],[(a[0]+.030,a[1]+.010,a[2]+.004),(a[0]+.030,a[1]-.010,a[2]+.004)],thick=.0025)
    e=O[-1]
    if q.get('gurney') and d.lod<2:
        # Lip round the whole exit, following its corner.
        h=q['gurney']; c=e.mean(0)*A((.3,1,1)); o_=np.stack((np.gradient(e[:,2]),0*e[:,0],-np.gradient(e[:,0])),-1); o_=unit(o_); o_*=np.sign((o_*(e-c)).sum(-1,keepdims=True)+1e-9)
        a,b=e,e+o_*h
        for s in SIDES:
            K=A((s,1,1)); emit(p,'raw',np.stack((a,b))*K,out=(0,-1,0)); emit(p,'raw',np.stack((a,b))*K+A((0,.003,0)),out=(0,1,0)); emit(p,'raw',np.stack((b,b+A((0,.003,0))))*K,out=(o_[:-1]*K)[None])
    if q.get('arch') and d.lod<2:
        # Perforated arch: a second hoop over the lip on small posts.
        off=q['arch']; c=A((0,Y1,base(Y1)-.05)); k=[i for i in range(len(e)) if e[i,2]>e[:,2].max()-.075]
        E=e[k]; H=E+unit((E-c)*A((.45,0,1)))*off
        for s in SIDES:
            K=A((s,1,1)); G_=np.stack((H+A((0,.010,0)),H+A((0,-.018,.006))))
            emit(p,'carbon',G_*K,out=(0,0,1)); emit(p,'carbon',(G_-A((0,0,.004)))*K,out=(0,0,-1)); emit(p,'raw',np.stack((G_[1],G_[1]-A((0,0,.004))))*K,out=(0,-1,0)); emit(p,'raw',np.stack((G_[0],G_[0]-A((0,0,.004))))*K,out=(0,1,0))
        for i in range(0,len(E),lod(p,3,2,2)): vane(p,'carbon',[E[i]+A((0,.006,0)),E[i]+A((0,-.010,0))],[H[i]+A((0,.006,0)),H[i]+A((0,-.010,0))],thick=.003)
    if q.get('foot'):
        w,ya=q['foot']; y=np.linspace(ya,Y1,lod(p,8,5,3)+1)
        a=np.stack((W+0*y,y,g(y)+.018),-1); b=a+np.stack((w*np.minimum(1,(ya-y)/.1+.05),0*y,0*y),-1)
        for s in SIDES:
            K=A((s,1,1)); emit(p,'carbon',np.stack((a,b))*K,out=(0,0,1)); emit(p,'carbon',(np.stack((a,b))-A((0,0,.004)))*K,out=(0,0,-1)); emit(p,'raw',np.stack((b,b-A((0,0,.004))))*K,out=(s,0,0))
    if q.get('extra'): q['extra'](d,p,S)


def edge_at(S,y,Y0,Y1):
    t=np.linspace(0,1,120); v=float(S.v_of(y,.3)); r=S.at(t,[v])[0]; k=int(np.argmax(r[:,0]>r[:,0].max()-.006))+1
    return r[:k,0],r[:k,2]


# --- fixed parts ---------------------------------------------------------------------------------------------------

def details(d,p):
    M=d.module; S=d.cell.S; o=S.outward(); wb=M.WB
    v=float(d.cell.v(M.BULK-.004)); shut(p,S,[(.02,v),(.98,v)],o,n=lod(p,50,24,2))
    a,b=float(d.cell.v(wb-.62)),float(d.cell.v(wb-.26))
    shut(p,S,[(.0001,a),(.15,a),(.19,a+(b-a)*.2),(.19,a+(b-a)*.8),(.15,b),(.0001,b)],o)
    studs(p,S,[(.12,a+.004),(.175,(a+b)/2),(.12,b-.004)],o)
    studs(p,S,[(q,v-.012) for q in (.08,.18,.30,.42)],o,r=.004)
    if d.lod<2:
        z=lambda y:float(d.cell.deck(0,y))
        y=wb-.24; p.rod('steel',(0,y,z(y)-.004),(0,y-.015,z(y)+.068),.0042,.0028,steps=7); p.rod('steel',(0,y-.038,z(y)+.068),(0,y+.06,z(y)+.068),.0026,.0014,steps=7)
        for x in (-.05,.05): p.rod('black',(x,wb-.62,z(wb-.62)-.004),(x*1.05,wb-.635,z(wb-.62)+.082),.0032,.0012,steps=6)
    # S-duct outlet seam and the flank cameras.
    q=d.part('Tub • cameras')
    if d.lod<2:
        y,zc=M.BULK-.10,float(d.cell.deck(0,M.BULK-.1))-.055; w=float(d.cell.flank(y,zc))
        for s in SIDES:
            q.box('black',(s*(w+.062),y,zc),(.050,.100,.034),.012); q.rod('glass',(s*(w+.062),y+.050,zc),(s*(w+.062),y+.054,zc),.011,steps=12)
            q.rod('carbon',(s*(w-.01),y-.015,zc),(s*(w+.045),y-.01,zc),.028,.024,hint=(0,0,1),oval=.28,steps=lod(q,12,8,5))


def tail(d):
    M=d.module; p=d.part('Gearbox • crash structure'); zb=M.CRASH
    S=Surf(net([(y,[(0,z+h),(w*.8,z+h),(w*1.05,z+h*.9,1.6),(w*1.05,z-h*.9,1.6),(w*.8,z-h),(0,z-h)]) for y,w,z,h in
        ((.95,.13,.36,.12),(.5,.12,.35,.11),(.12,.105,mix(.345,zb,.4),.092),(-.15,.080,mix(.345,zb,.8),.066),(-.38,.064,zb,.050),(M.TAILEND+.05,.052,zb-.004,.042),(M.TAILEND,.048,zb-.004,.039))]))
    skin(p,'carbon',S,lod(p,16,10,6),lod(p,26,14,7))
    e=S.at(np.linspace(0,1,9),[1.])[0]; face(p,'carbon',np.concatenate((e,(e*A((-1,1,1)))[::-1][1:-1])),(0,-1,0))
    lamp(p,(0,M.TAILEND-.012,zb-.004),.062,.066)
    y,z,r=M.PIPE
    tailpipe(p,'burnt',None,None,A((r+.002,r+.002,r,r-.001)),bend_=[(0,.12,z-.040),(0,-.08,z-.016),(0,y+.10,z-.004),(0,y,z+.004)],wall=.0035)
    if d.lod<2:
        for dx,dz,rr in M.WASTE: tailpipe(p,'blueSteel',None,None,rr,bend_=[(dx,.02,z+dz-.045),(dx,-.08,z+dz-.012),(dx,y+.02,z+dz+.004)],wall=.002,steps=lod(p,14,9,5))
        p.torus('steel',(0,y+.12,z-.006),r+.002,.0035,lod(p,28,16,8),6,'y')
        strut(p,'carbon',(0,y+.06,z-r-.004),(0,y+.02,zb+.035),.05,.10)


def running(d,F,R,drums=None):
    """Faired links in place of the shared generator's tubes. F and R: dict of links (inboard, outboard, chord, thick)."""
    p=wipe(d.part('suspension')); c=d.cell
    for (y,z),o,ch,t in F:
        a=(float(c.flank(y,z))-.012,y,z); arm(p,a,o,ch,t,flare=1.18)
        if d.lod<2: cuff(p,(a[0]+.011,y,z),(1,0,0),(ch*.52,.013),depth=.007)
    for a,o,ch,t in R: arm(p,a,o,ch,t,flare=1.3)


def cooling_fins(d,key,rows):
    """Stack of curved winglets inboard of a rear upright: rows (dy, z over the hub, length, reach, pitch)."""
    if d.lod==2: return
    at,w,r=d.wheels[key]; s=-1. if at[0]<0 else 1.; p=d.part('carrier_'+key[-2:]); e=abs(at[0])-w/2; y0=at[1]
    for y,z,L,reach,t in rows:
        f=Foil([(e+.012,y0+y,at[2]+z,L,t,.10,.05),(e-reach*.55,y0+y-.004,at[2]+z+.006,L*.96,t,.10,.05),(e-reach*.92,y0+y-.010,at[2]+z+.014,L*.86,t,.08,.05),(e-reach,y0+y-.014,at[2]+z+.030,L*.78,t*.5,.03,.05)],n=lod(p,7,3,3))
        to_side(f,s); f.emit(p,'carbon',chord=lod(p,6,3,2))
    ys=[q[0] for q in rows]; zs=[q[1] for q in rows]
    f,g=sheet(upright(s*(e+.006)),.005)
    panel(p,'carbon',rounded([(y0+max(ys)+.012,at[2]+min(zs)-.02,.02),(y0+max(ys)+.012,at[2]+max(zs)+.02,.03),(y0+min(ys)-.11,at[2]+max(zs)+.05,.03),(y0+min(ys)-.11,at[2]+min(zs)-.02,.02)],p),f,g,both=False,rim='raw',step=.1)


def scoop(d,key,w_,h_,dz=.02,fins=3):
    """Front brake inlet: a tall slim mouth against the inner face of the rim, with turning fins."""
    if d.lod==2: return
    at,w,r=d.wheels[key]; s=-1. if at[0]<0 else 1.; p=d.part('carrier_'+key[-2:]); e=abs(at[0])-w/2
    x=e-w_*.5+.004; R=[]
    for y,k,o in ((-.10,.45,.022),(-.02,.85,.008),(.07,1.,.0),(.145,1.05,-.004)):
        R.append([(x+o+w_*.5*k*signed(cos(a),.45),at[1]+y,at[2]+dz+h_*.5*k*signed(sin(a),.45)) for a in arc(lod(p,24,14,8))])
    R=A(R); K=A((s,1,1))
    with weld(p): emit(p,'carbon',R*K)
    mouth(p,'carbon',R[-1,:-1]*K,(0,1,0),lip=.004,depth=.08,shrink=.85,core='mesh',both=False)
    for i in range(fins):
        z=at[2]+dz+h_*(-.36+.36*i)
        f,g=lying(z+.0015),lying(z-.0015)
        q=rounded([(x-w_*.5,at[1]+.12),(x-w_*.5-.045,at[1]+.05,.02),(x-w_*.5-.030,at[1]-.06,.02),(x-w_*.3,at[1]-.07)],p)*A((s,1))
        panel(p,'carbon',q,f,g,both=False,rim='raw',step=.1,round_=0)


def mirrors(d,x,y,z,w=.170,h=.052,dep=.055,stalk='tub',halo=False,wing=False):
    p=d.part('p_mirrors'); q=d.part('Mirrors • glass')
    for s in SIDES:
        housing(p,q,(s*x,y,z),w,h,dep,skew=-s*.02,square=.5)
        a=float(d.cell.flank(y+.02,z-.045)) if z-.045<float(d.cell.deck(.2,y))-.03 else .27
        strut(p,'carbon',(s*(a-.01),y+.035,min(z-.055,float(d.cell.deck(.2,y))-.03)),(s*(x-w*.32),y+.030,z-h*.30),.042,.14,taper=.75)
        if stalk=='pod' and d.lod<2: strut(p,'carbon',(s*(x+.012),y+.020,z-h*.42),(s*(x+.024),y-.05,z-.085),.040,.14,taper=.9)
        if wing and d.lod<2:
            f,g=sheet(lying(lambda xx,yy:z+h*.5+.014+.10*(np.abs(xx)-x)**2),.004)
            panel(p,'mirror',rounded([(s*(x-w*.52),y+.080,.02),(s*(x+w*.54),y+.060,.03),(s*(x+w*.55),y+.0,.01),(s*(x-w*.52),y+.012,.01)],p),f,g,both=False,rim='mirror')
            for k in (-.3,.3): p.box('carbon',(s*(x+w*k),y+.035,z+h*.5+.006),(.004,.040,.018),.001)


def cuts(L,n,a=.08,b=.92,width=.006,z0=.30,z1=.90,tilt=0.):
    """Vertical cuts of a vane, in its unit coordinates (along, up). L is its length in metres."""
    out=[]
    for i in range(n):
        c=a+(b-a)*(i+.5)/n; w=width/L/2
        out.append(A([(c-w,z0),(c+w,z0),(c+w+tilt,z1),(c-w+tilt,z1)]))
    return out


def build(d):
    M=d.module
    p=d.part('p_tub')
    d.cell=Tub(cell(M.CELL),M.OPENING); d.cell.build(d,p)
    d.guide['nose']=d.cell.guide()
    d.joints['bulkhead']=[(s*q[0],q[1],q[2]) for s in SIDES for q in d.cell.S.at(np.linspace(.02,.98,14),[1.])[0].tolist()]
    if not getattr(M,'HUGGED',False):
        M.SEAM.hug(d.cell,M.YF-.04,sink=.010); M.HUGGED=True
    d.joints['seam']=[(s*q[0],q[1],q[2]) for s in SIDES for q in (M.SEAM.point(y).tolist() for y in np.linspace(M.YT+.05,M.YF-.10,14))]
    M.SEAM.tape(d,p,M.YT+.02,M.YF-.03)
    details(d,p); tail(d)
    mirrors(d,**M.MIRROR)
    fw=wings_front(d); rw=wings_rear(d)
    for v in 'abc':
        nose(d,v); sidepod(d,v); cover(d,v); M.boards(d,v); floor(d,v); diffuser(d,v); fw(v); rw(v)


# --- pieces the forests of 2017-21 are made of -----------------------------------------------------------------------

def blade(p,pts,thick=.012,mat='cover'):
    """Flat fin on the centre line drawn by its corners (y,z[,radius])."""
    f,k=sheet(lambda q:np.stack((np.zeros(len(q)),q[:,0],q[:,1]),-1),thick)
    panel(p,mat,rounded(pts,p),f,k,both=False,step=.08,rim=mat,round_=.5)


def guides(d,p,rows,mat='carbon'):
    """Turning vanes hung from the belly of the cell: (x, front y, rear y, depth, flare)."""
    zt=lambda y:float(d.cell.S.point(.93,float(d.cell.v(y)))[2])+.012
    for x,a,b,h,k in rows:
        m=mix(a,b,.5)
        vane(p,mat,[(x,a,zt(a)-h*.70),(x+.25*k,m,zt(m)-h),(x+k,b,zt(b)-h)],[(x-.004,a-.02,zt(a)),(x,m,zt(m)),(x+.004,b-.01,zt(b))],thick=.005)


def bridge(p,rows,mat='paint',n=None,under='carbon'):
    """Vertical shield that rolls over the mouth of the pod and lands on the cell: one blade along a bent path."""
    f=Foil([(*r,.03,.075) for r in rows],n=n or lod(p,30,16,8)); f.emit(p,mat,under=under,both=True,chord=lod(p,8,4,2)); return f


def footplate(p,G,pts,lift=.010,mat='carbon'):
    """Thin shelf ahead of the floor on which the boards stand."""
    f,k=lying(lambda x,y:G(y)+lift+.005+0*x),lying(lambda x,y:G(y)+lift+0*x)
    panel(p,mat,rounded(pts,p),f,k,rim='raw',step=.12)


def fingers(p,G,rows,lift=.014,mat='carbon'):
    """Toes: small curved plates that grow outwards from the foot of a board. rows (x, y, length, reach, rise)."""
    if p.build.lod==2: return
    for x,y,L,w,h in rows:
        z=G(y)+lift
        vane(p,mat,[(x,y,z),(x+.10*w,y-L*.5,z),(x+.35*w,y-L,z)],[(x+w*.75,y-.10*L,z+h*.4),(x+w*.92,y-L*.55,z+h*.75),(x+w*1.2,y-L,z+h)],thick=.0032,step=.08)


def slats(p,x0,x1,y,zs,chord,pitch=6,skew=.0,mat='carbon'):
    """Blind of small horizontal planes between the shield and the pod."""
    if p.build.lod==2: zs=zs[::2]
    for i,z in enumerate(zs):
        Foil([(x0,y+.02,z,chord,pitch,.06,.08),(mix(x0,x1,.5),y+.01,z,chord,pitch,.06,.08),(x1,y-skew,z,chord,pitch,.06,.08)],n=lod(p,4,2,2)).emit(p,mat,both=True,chord=lod(p,7,3,2))


def bump(p,mat,c,length,w,h,tail=1.6):
    """Smooth hump on a flank (fades to nothing at both ends)."""
    x,y,z=c; st=[]
    for t in (-1,-.96,-.80,-.45,0,.4,.75,.94,1):
        k=max(.02,1-abs(t)**(2.2 if t>0 else tail))**.6
        st.append(oval((x-w*.55*(1-k),y+t*length/2,z),w*k,h*k,lod(p,22,13,8),.9))
    tube(p,mat,st,lod(p,22,12,6),cap=False)
