"""Assemblies shared by e1994, e1998 and e2005: stepped floor with plank, narrow monocoques with a removable nose, wings of
1.4 m and 1.0 m, chimneys, flip-ups, periscope exhausts and serrated boards. The shapes live in each era module.

C is the namespace of the block: WB, F (front axle), ZR (reference plane), ZS (step plane), ZF (top of the floor),
BULK, YF, YT, YK, POD, SEAM, X (half span of the front wing), XR (half span of the rear wing).
"""
from types import SimpleNamespace

from .kit import *          # noqa: F401,F403
from .chassis import *      # noqa: F401,F403
from .chassis import net, outline, onward, surf_deck

Block=SimpleNamespace


def curve(points,n):
    """bend() for (a,b[,weight]) points."""
    return bend([(q[0],q[1],0.,q[2] if len(q)>2 else 1.) for q in points],n)[:,:2]


# --- cell ----------------------------------------------------------------------------------------------------------

def cell_rows(rows):
    return [(y,[(0,zt+.004),(.55*wt,zt+.002),(wt*1.03,zt-.006,2.2),(wm*1.02,zt-.10,1.),(mix(wm,wl,.4)*1.02,mix(zt,zl,.5),1),(wl*1.03,zl+.07,1.),(wl*.90,zl-.004,2.2),(0,zl)])
            for y,zt,wt,wm,wl,zl in rows]


def chassis(d,C,cell,opening):
    p=d.part('p_tub')
    d.cell=Tub(cell_rows(cell),opening); d.cell.build(d,p)
    d.guide['nose']=d.cell.guide()
    d.joints['bulkhead']=[(s*q[0],q[1],q[2]) for s in SIDES for q in d.cell.S.at(np.linspace(.02,.98,14),[1.])[0].tolist()]
    C.SEAM.hug(d.cell,C.YF-.04,sink=.012)
    d.joints['seam']=[(s*q[0],q[1],q[2]) for s in SIDES for q in (C.SEAM.point(y).tolist() for y in np.linspace(C.POD+.02,C.YF-.07,14))]
    C.SEAM.tape(d,p,C.POD,C.YF-.12)
    S=d.cell.S; o=S.outward()
    if d.lod<2:
        v=float(d.cell.v(C.BULK-.004)); shut(p,S,[(.02,v),(.98,v)],o,n=lod(p,40,20,2))
        studs(p,S,[(q,v-.02) for q in (.10,.28,.42)],o,r=.004)
        z=float(d.cell.deck(0,C.BULK-.12))
        for x in (-.045,.045): p.rod('black',(x,C.BULK-.12,z-.004),(x*1.05,C.BULK-.135,z+.085),.0032,.0012,steps=6)
    return p


def collar(d,p,y1,depth=.070,tone='foam'):
    """Padded horseshoe round the helmet, set into the raised sides of the opening."""
    R=d.cell.rim; N=inward(R,(0,0,1)); up=A((0,0,1.))
    k=1-ease(R[:,1],y1-.10,y1)
    on=np.where(R[:,1]<y1+.01)[0]
    # The run is contiguous once it is ordered round the back.
    a=np.arctan2(R[on,0],-(R[on,1]-y1)); on=on[np.argsort(a)]
    R,N,k=R[on],N[on],k[on][:,None]
    base=R+N*.022-up*.004
    rows=[base-up*.02,base+up*.006*k,base+N*(depth*.35)*k+up*.013*k,base+N*(depth*.8)*k+up*.007*k,base+N*depth*k-up*.018,base+N*(depth*.95)*k-up*.12]
    G=np.stack(rows)
    with weld(p): emit(p,tone,G,centre=(R.mean(0)*A((0,1,0))+A((0,.0,R[:,2].mean()-.5))),flip=None)


def windscreen(d,p,y0,span,sweep,h=.050):
    """Low clear deflector round the front of the opening."""
    n=lod(p,30,16,8); t=np.linspace(-1,1,n+1)
    y=y0-sweep*np.abs(t)**2.1; x=np.sign(t)*span*Rule([(0,0),(.25,.36),(.55,.72),(.8,.913),(1,1)])(np.abs(t))
    z=A([d.cell.deck(abs(a),b) for a,b in zip(x,y)]); h=h*(1-.85*np.abs(t)**2.4)
    foot=np.stack((x,y,z-.004),-1)
    N=np.stack((-x*.9,-(y-y0+.31),0*x),-1); N/=np.maximum(.05,np.linalg.norm(N,axis=1))[:,None]
    G=A([foot+N*(.62*h*k)[:,None]+np.stack((0*h,0*h,h*k),-1) for k in (0,.35,.7,1.)])
    emit(p,'glass',G,out=-N[None,:-1]); emit(p,'glass',G+N[None]*.003,out=N[None,:-1])
    e=G[-1]; emit(p,'black',np.stack((e-N*.001,e+A((0,0,.004)),e+N*.005)),out=(0,0,1))


# --- nose ----------------------------------------------------------------------------------------------------------

def nose_section(y,zt,wt,wm,zl,wl,k):
    h=zt-zl
    return (y,[(0,zt+.004),(.55*wt,zt+.003),(wt*1.03,zt-.004,k),(wm*1.03,zt-h*.30,1),(mix(wm,wl,.4)*1.03,zt-h*.55,1),(wl*1.04,zl+h*.16,1.2),(wl*.86,zl-.003,1.6),(0,zl)])


def nose_surf(d,q):
    N=d.cell.N
    y,zt,wt,wm,zl,wl=q['tip']; r=q['round']; zc=mix(zl,zt,q.get('point',.45))
    def shrink(y,f):
        t=net([nose_section(y,zt,wt,wm,zl,wl,1.3)]); t[...,0]*=f; t[...,2]=zc+(t[...,2]-zc)*f
        return t
    body=net([nose_section(*row) for row in q['rows']])
    return Surf(np.concatenate((N[-1:],onward(N,.09)[None],body,shrink(y-r*2.2,1.03),shrink(y-r*.4,.95),shrink(y,.62),shrink(y,.0))))


def belly(S):
    def f(x,y):
        r=S.at(np.linspace(.42,1,80),[float(S.v_of(y,.5))])[0]
        k=int(np.argmax(r[:,0])); r=r[k:][::-1]
        return float(np.interp(x,r[:,0],r[:,2]))
    return f


def pylons(p,S,xb,xt,yb,yt,cb,ct,foot,thick=.016,bow=0.,mat='nose',sink=.014):
    """Plates that hang the wing: aerofoil section, chord cb at the foot and ct at the belly, leading edges yb and yt."""
    low=belly(S)
    n=lod(p,12,8,5); f=.5-.5*np.cos(np.linspace(0,np.pi,n+1)); h=half_thick(f)
    q=np.concatenate((np.stack((f,h),-1),np.stack((f,-h),-1)[::-1][1:]))
    top=A([low(xt,yt-k*ct)+sink for k in q[:,0]])
    rows=[]
    for t in np.linspace(0,1,lod(p,8,4,2)+1):
        c=mix(cb,ct,ease(t,0,1)); y=mix(yb,yt,ease(t,0,1))
        x=mix(xb,xt,t)+bow*np.sin(np.pi*t)
        rows.append(np.stack((x+q[:,1]*thick,y-q[:,0]*c,mix(np.full(len(q),foot),top,t)),-1))
    G=A(rows)
    for s in SIDES:
        with weld(p): emit(p,mat,G*A((s,1,1)),centre=(G.mean(1)*A((s,1,1)))[:-1,None])


def keels(p,S,x,y0,y1,z,thick=.022,both=True,mat='carbon'):
    """Fins under the nose that carry the lower arms: y0 > y1, foot at z."""
    if p.build.lod==2: return
    low=belly(S); m=(y0+y1)/2
    f,g=sheet(upright(x),thick)
    ys=np.linspace(y0,y1,7)
    top=[(y,low(x,y)+.012) for y in ys]
    panel(p,mat,outline(top,[(y1+.03,z+.02),(y1+.07,z),(y0-.09,z),(y0-.04,z+.02)]),f,g,both=both,step=.08,rim=mat)


def nose(d,v,q,extra=None):
    p=d.part('p_nose_'+v)
    S=nose_surf(d,q)
    skin(p,'nose',S,lod(p,32,18,10),lod(p,52,27,12))
    o=S.outward(); deck=surf_deck(S)
    if d.lod<2:
        ya=q['joint']; t=float(S.v_of(ya,.1)); shut(p,S,[(.0001,t),(.985,t)],o)
        studs(p,S,[(.10,t-.010),(.30,t-.010),(.45,t-.010),(.10,t+.010),(.30,t+.010)],o,r=.0038)
        if q.get('hatch'):
            a,b=[float(S.v_of(k,.1)) for k in q['hatch']]
            shut(p,S,[(.0001,a),(.15,a),(.19,mix(a,b,.2)),(.20,mix(a,b,.8)),(.16,b),(.0001,b)],o)
        if q.get('pitot'):
            y=q['pitot']; z=float(deck(0,y))
            p.rod('steel',(0,y,z-.003),(0,y+.012,z+.055),.0035,.0026,steps=6); p.rod('steel',(0,y+.006,z+.055),(0,y+.07,z+.055),.0024,.0014,steps=6)
    for k in q.get('pylons',[]): pylons(p,S,**k)
    for k in q.get('keels',[]): keels(p,S,**k)
    if extra: extra(d,v,p,S,deck)
    return S


# --- front wing ----------------------------------------------------------------------------------------------------

def wings_front(d,C,FRONT,extra=None):
    X=C.X; pivot=(0,C.F+.80,.11)
    wing=d.part('front_wing',pivot)
    plates={s:d.part('front_wing_ep_'+('l' if s<0 else 'r'),(s*X,C.F+.75,.14),wing) for s in SIDES}
    def one(v):
        q=FRONT[v]; p=d.part('p_frontWing_'+v,tuple(wing.centre),wing)
        rows=[(*r,q.get('camber',.050),q.get('thick',.095)) for r in q['main']]
        Foil(rows,sym=True,n=lod(p,46,26,12)).emit(p,'paint',under='paint')
        F=stack(Foil(rows,n=34),[dict(camber=.075,thick=.085,gap=.011,over=.012,n=lod(p,22,13,7))|e for e in q['el']],None,X-.002)
        for f in F[1:]: f.emit(p,'paint',under='paint',both=True)
        F[-1].gurney(p,q.get('gurney',.007),both=True)
        for a,b in zip(F,F[1:]):
            for x in q.get('brackets',(.30,.46,.60)): bracket(p,a,b,x)
        for s in SIDES:
            e=d.part(f'p_frontWing_{v}_ep_{"l" if s<0 else "r"}',tuple(plates[s].centre),plates[s])
            f,g=sheet(upright(lambda y,z:s*(X+.004+q.get('flare',0.)*ease(-y,-q.get('flareY',C.F+.62),-(C.F+.42)))),.010)
            pts=q['plate']
            panel(e,'paint',rounded(pts,e),f,g,both=False,rim='raw',step=.09)
            feet(e,C,s,q)
            if q.get('fin') and d.lod<2:
                # Horizontal strake outside the plate.
                y0,y1,z0,z1,w=q['fin']; y=np.linspace(y0,y1,9); k=np.minimum(1,(y0-y)/(y0-y1)*2.2)**.7
                a=np.stack((np.full(9,s*(X+.008)),y,np.linspace(z0,z1,9)),-1); b=a+np.stack((s*w*k,0*k,0*k),-1)
                for t,o in ((.002,(0,0,1)),(-.002,(0,0,-1))): emit(e,'paint',np.stack((a,b))+A((0,0,t)),out=o)
                emit(e,'raw',np.stack((b-A((0,0,.002)),b+A((0,0,.002)))),out=(s,0,0))
        if extra: extra(d,v,p,F,{s:d.parts[f'p_frontWing_{v}_ep_{"l" if s<0 else "r"}'] for s in SIDES})
    return one


def feet(e,C,s,q):
    """Runner along the foot of the end plate: outside, turned in or a half-round tunnel."""
    kind=q.get('foot'); X=C.X
    if not kind: return
    pts=q['plate']; z0=min(k[1] for k in pts)+.0045; y0=max(k[0] for k in pts if k[1]<z0+.03)-.03; y1=min(k[0] for k in pts)+.006
    y=np.linspace(y0,y1,lod(e,18,10,5)+1); taper=np.minimum(1,(y0-y)/.07+.12)
    if kind=='tunnel':
        r=.028; G=[]
        for t in np.linspace(0,pi,lod(e,9,6,4)+1):
            G.append(np.stack((np.full(len(y),s*(X+.008+r-r*np.cos(t))),y,z0+r*np.sin(t)*taper),-1))
        G=A(G); c=A((s*(X+.008+r),0,z0))*A((1,0,1)); ax=c+G*A((0,1,0))
        emit(e,'carbon',G,centre=c+y.mean()*A((0,1,0))); emit(e,'raw',G-unit(G-ax)*.003,out=(ax-G)[:-1,:-1])
        return
    w=q.get('footW',.040)*(1 if kind=='out' else -1)*taper
    a=np.stack((np.full(len(y),s*(X+(.008 if kind=='out' else 0))),y,np.full(len(y),z0)),-1); b=a+np.stack((s*w,0*w,0*w),-1)
    for t,o in ((.004,(0,0,1)),(-.004,(0,0,-1))): emit(e,'raw',np.stack((a,b))+A((0,0,t)),out=o)
    emit(e,'raw',np.stack((b-A((0,0,.004)),b+A((0,0,.004)))),out=(s if kind=='out' else -s,0,0))
    if q.get('footLip'):
        c=b+A((0,0,q['footLip']))
        for t in (.0015,-.0015): emit(e,'raw',np.stack((b,c))+A((s*t,0,0)),out=(s*t,0,0))


# --- sidepods ------------------------------------------------------------------------------------------------------

def sidepod(d,C,v,q,extra=None):
    """q: rows, y1 (stations ahead keep their own foot), panels(vy), inner (the mouth's own inner wall), vent (mesh tail)."""
    p=d.part('p_sidepods_'+v); SEAM=C.SEAM
    S=Surf(net([(y,SEAM.pod(y,pts,reach)) for y,reach,pts in q['rows']])); o=S.outward()
    snap=lambda G,us,vs:seat(SEAM.snap(G,us,vs),us,lambda x,y:C.ZF,y1=q['y1'],band=q.get('band',.10),sink=.006,blend=q.get('blend',.16))
    vy=lambda y,u=.4:float(S.v_of(y,u))
    us,vs,G=gills(p,'paint',S,lod(p,44,24,12),lod(p,50,27,12),q['panels'](vy) if 'panels' in q else [],snap=snap)
    f=G[0]; a,b=f[-1],f[0]
    m=lod(p,10,6,3); t=np.linspace(0,1,m+1)[1:-1]
    z=mix(a[2],b[2],t); y=mix(a[1],b[1],t)
    if 'inner' in q:
        x=np.full(len(z),float(q['inner'])); x[z>b[2]-.03]=mix(float(q['inner']),b[0],.6)
    else: x=A([float(d.cell.flank(yy,zz)) for yy,zz in zip(y,z)])-.004
    inner=np.stack((x,y,z),-1)
    ring=np.concatenate((f,inner))
    k=q.get('lip',.012)
    lips=np.concatenate((np.full(len(f),k),np.full(len(inner),k if 'inner' in q else .003))); lips[:2]=.004
    if 'inner' not in q: lips[len(f)-2:len(f)]=.004
    mouth(p,'paint',ring,(0,1,0),lip=lips,depth=.27,shrink=.80,fins=q.get('fins',7),drop=q.get('drop',(-.01,0,-.03)))
    if 'inner' in q:
        # Outer face of the inner wall, seen through the slot beside the cell.
        i=q['inner']; y0=float(b[1]); zz=(float(a[2])+.004,float(b[2])-.004)
        vane(p,'paint',[(i-.004,y0-.004,zz[0]),(i-.012,y0-.20,zz[0]-.03),(.262,y0-.42,zz[0]-.06)],[(i-.004,y0-.004,zz[1]),(i-.010,y0-.20,zz[1]),(.262,y0-.42,zz[1])],thick=.006,rim='paint')
    # Open tail: warm air leaves round the gearbox.
    e=G[-1]; t=np.linspace(0,1,lod(p,7,4,3)+1)[1:-1]
    side=np.stack((np.full(len(t),C.TAILX),np.full(len(t),e[0,1]),mix(e[-1,2],e[0,2],t)),-1)
    mouth(p,'paint',np.concatenate((e,side)),(0,-1,0),lip=.004,depth=.18,shrink=.9,core='mesh')
    if d.lod<2:
        lines=q.get('lines',(C.YF+.06,.60))
        for i,yy in enumerate(lines): shut(p,S,[(.13 if i==0 else .02,vy(yy)),(.90,vy(yy))],o)
        studs(p,S,[(u,vy(yy)+(.008 if i==0 else -.008)) for i,yy in enumerate(lines) for u in (.16,.34,.52,.70,.85)],o)
    if extra: extra(d,v,p,S,o,vy)
    return S


def skin_at(S,x,y,u=(0.,.75)):
    """Height of a pod's upper skin at (x,y)."""
    r=S.at(np.linspace(*u,120),[float(S.v_of(y,.4))])[0]
    k=int(np.argmax(r[:,0]))+1
    return float(np.interp(x,r[:k,0],r[:k,2]))


def flank_at(S,z,y):
    """Half width of a pod at a height, outside of its shoulder."""
    r=S.at(np.linspace(.2,1.,160),[float(S.v_of(y,.4))])[0]
    k=int(np.argmax(r[:,2]-(r[:,0]<.3)*1)); r=r[k:]
    o=np.argsort(r[:,2])
    return float(np.interp(z,r[o,2],r[o,0]))


def chimney(p,base,top,ax,ay,mat='paint',flare=1.35,wall=.006,cut=-12):
    """Hot-air stack: an ellipse that grows out of the shoulder. ax, ay: half axes across and along the car."""
    b,t=A(base),A(top); n=lod(p,34,20,10); a=np.linspace(0,2*np.pi,n+1)[:-1]
    rings=[]
    for q,k in ((-.22,flare*1.12),(0.,flare),(.22,1.06),(.6,.98),(1.,1.)):
        c=b+(t-b)*q; tilt=np.tan(np.radians(cut))*max(q,0)
        rings.append(np.stack((c[0]+ax*k*np.cos(a),c[1]+ay*k*np.sin(a),c[2]+ay*k*np.sin(a)*tilt),-1))
    G=tube(p,mat,rings,lod(p,16,9,4))
    mouth(p,mat,G[-1,:-1],unit(t-b),lip=wall,depth=.10,shrink=.86,core='shadow')
    return G


def flipup(p,rows,plate=None,x=.682,thick=.006,camber=.09,mat='paint',n=None):
    """Ramp ahead of the rear tyre: a cambered blade from the pod out to a small end plate."""
    F=Foil([(*r,camber,.055) for r in rows],n=n or lod(p,16,9,5)); F.emit(p,mat,both=True); F.gurney(p,.006,both=True)
    if plate:
        f,g=sheet(upright(x),thick); panel(p,mat,rounded(plate,p),f,g,rim='raw',step=.08)
    return F


# --- engine cover --------------------------------------------------------------------------------------------------

def crest(C,y,zc,w1,w2,wt,k=1.2,h1=.26,h2=.60,h3=.84):
    """Seven points of a cover station from its foot to the crown: w1 body, w2 neck, wt ridge."""
    zs=float(C.SEAM.R(y)[1]); H=zc-zs
    return (y,[(w1,zs+h1*H),(mix(w1,w2,.62),zs+mix(h1,h2,.55)*H),(w2,zs+h2*H),(mix(w2,wt,.55),zs+h3*H),(wt,zc-min(.030,.10*H),k),(wt*.5,zc),(0,zc)])


def cover(d,C,v,q,extra=None):
    p=d.part('p_cover_'+v); SEAM=C.SEAM
    N=net([(y,SEAM.cover(y,pts,q.get('reach',.045))) for y,pts in q['rows']])
    N[0,:,1]+=q.get('lean',.05)*ease(N[0,:,2],C.DECK+.02,.95)
    S=Surf(N); o=S.outward()
    foot=float(d.cell.deck(0,C.YF))+.002
    snap=lambda G,us,vs:land(SEAM.snap(G,us,vs),d.cell,C.YF-.10,C.YF-.01,C.DECK+.012,C.DECK+.055)
    vy=lambda y,u=.3:float(S.v_of(y,u))
    us,vs,G=gills(p,'cover',S,lod(p,36,21,11),lod(p,46,25,12),q['panels'](vy) if 'panels' in q else [],snap=snap)
    airbox(p,G[0],foot,q['hole'],lip=q.get('lip',.012),lead=q.get('lead',.030),depth=.13,drop=.04,split=q.get('split',0))
    e=G[-1]; full=np.concatenate((e,(e*A((-1,1,1)))[::-1][1:])); zc=mix(e[0,2],e[-1,2],.45); c=A((0,C.YT,zc))
    lip_=c+(full-c)*A((.90,1,.95)); deep=lip_+A((0,.16,0))
    emit(p,'cover',np.stack((full,lip_)),out=(0,-1,0)); emit(p,'shadow',np.stack((lip_,deep)),out=(c-lip_)[None,:-1],ao=np.array([[.6],[.15]]))
    face(p,'shadow',deep,(0,-1,0),ao=.12)
    if C.POD-C.YT>.06:
        free=np.stack([SEAM.point(y) for y in np.linspace(C.YT,C.POD+.03,lod(p,10,6,3))])
        hem(p,'raw',free,(-.020,0,.004))
    if d.lod<2:
        for y in q.get('lines',(C.YF-.12,.36)):
            t=vy(y); shut(p,S,[(.04,t),(.99,t)],o)
        studs(p,S,[(.09,vy(y)) for y in (C.YF-.25,.95,.70,.48)],o)
    if extra: extra(d,v,p,S,o,vy)
    return S


def undercut(SEAM,y,reach,W,zs,U,k=1.6,floor_=.10,belly_=.165):
    """Station of a pod from its half width, shoulder height and undercut: a full C from the shoulder to the floor."""
    x0,z0=[float(q) for q in SEAM.R(y)[:2]]; g=W-x0
    return (y,reach,[(x0+.30*g,mix(z0,zs,.40)+.003),(x0+.66*g,mix(z0,zs,.85)),(W*.985,zs-.014,k),(W+.010,mix(zs,floor_,.20)),(W-U*.70,mix(floor_,zs,.42)),(W-U*1.12,belly_),(W-U*.92,floor_)])


def exit_pipe(p,x,y,z,r,up=39,out=4,tone='burnt',run=.20,mat='cover',shroud=None):
    """Periscope exhaust: c is the centre of its mouth. shroud=(length ahead, half width, half height) dresses it."""
    a,b=np.radians(up),np.radians(out)
    t=A((np.sin(b)*np.cos(a),-np.cos(a),np.sin(a))); c=A((x,y,z))
    P=[c-t*run*.55+A((-.01,run*.75,-run*.10)),c-t*run*.55,c-t*run*.22,c]
    for s in SIDES: tailpipe(p,tone,None,None,r,bend_=[tuple(k*A((s,1,1))) for k in path(P,lod(p,12,7,4))],wall=.0035,steps=lod(p,24,14,9))
    if shroud:
        L,w,h=shroud; n=lod(p,28,16,9)
        rings=[oval((x-.015,y+L,z-h*1.35),w*.30,h*.25,n,.8),oval((x-.008,y+L*.66,z-h*.95),w*.72,h*.72,n,.8),oval((x-.002,y+L*.30,z-h*.55),w,h,n,.8),oval((x,y+.030,z-h*.22),w*.94,h*1.0,n,.85)]
        rings=A(rings); rings[-1][:,1]-=(rings[-1][:,2]-z)*.55
        G=tube(p,mat,rings,lod(p,14,8,4))
        mouth(p,mat,G[-1,:-1],unit((0,-1,.55)),lip=.005,depth=.06,shrink=.9,core='shadow')


# --- boards --------------------------------------------------------------------------------------------------------

def board(p,plan,shape,thick=.008,twist=0.,zmid=.25,holes=(),mat='paint',other='carbon',step=.05,bow=0.):
    """Upright plate of any outline (y,z) that follows a plan curve (y,x). twist leans it by height."""
    R=Rule(plan)
    def mid(q):
        y,z=q[:,0],q[:,1]
        return np.stack((R(y)+twist*(z-zmid)+bow*(1-((z-zmid)/.2)**2),y,z),-1)
    f,g=sheet(mid,thick)
    panel(p,mat,shape,f,g,holes=holes,rim='raw',other=other,step=step)


def teeth(a,b,n,h,lean=.35,fill=.70):
    """Run of a serrated edge from a to b (y,z), the teeth pointing down and back."""
    a,b=A(a),A(b); w=(b-a)/n; out=[]
    for i in range(n):
        q=a+w*i; r=q+w*fill; k=np.sign(w[0]) or 1.
        out+=[q,q+A((-h*lean,-h)),r+A((-h*lean*.8,-h*.92)),r]
    return [tuple(q) for q in out]+[tuple(b)]


def stays(p,pairs,r=.006):
    if p.build.lod==2: return
    for a,b in pairs:
        for s in SIDES: p.rod('carbon',(s*a[0],a[1],a[2]),(s*b[0],b[1],b[2]),r,steps=8)


# --- floor and diffuser --------------------------------------------------------------------------------------------

def floor(d,C,v,q,extra=None):
    """q: edge rows (y,x) front to rear, lead points (x,y) of the step plane, tray points (x,y[,r]) of the reference plane."""
    p=d.part('p_floor_'+v); ZF,ZS,ZR=C.ZF,C.ZS,C.ZR
    E=q['edge']; n=lod(p,40,20,10)
    right=np.concatenate((path(q['lead'],lod(p,26,14,7)),path([(x,y) for y,x in E],n)[1:]))
    lim=Rule([(y,x) for y,x in E]+[(E[0][0]+.3,E[0][1]-.05)])
    c,ya,yb=q.get('curl',(0.,1.0,1.5))
    curl=lambda x,y:c*ease(np.abs(x),lim(y)-.05,lim(y)+.002)*(1-ease(y,ya,yb))
    f,g=lying(lambda x,y:ZF+curl(x,y)),lying(lambda x,y:ZS+curl(x,y)-.012*ease(np.abs(x),lim(y)-.03,lim(y))*0)
    panel(p,'carbon',np.concatenate((right,A([(0,C.YK)]))),f,g,rim='raw',step=.16,holes=q.get('holes',()))
    # Reference plate and the wall up to the step.
    ring=rounded(q['tray'],p)
    y1=max(k[1] for k in q['lead'])
    rise=q.get('trayCurl',0.)
    w=max(k[0] for k in q['tray'])
    up=lambda x,y:rise*ease(np.abs(x),w-.045,w)*ease(y,y1-.1,y1+.12)
    panel(p,'carbon',ring,lying(lambda x,y:ZR+.012+up(x,y)),lying(lambda x,y:ZR+up(x,y)),rim='raw',step=.12)
    side=[(w,y1+.02),(w,1.1),(mix(w,.16,.55),.70),(.165,C.YK)]
    P=path(side,lod(p,20,11,6))
    emit_wall(p,P,ZR+.004,ZS+.004)
    # Plank of 300 mm in wood, bevelled ahead.
    y0=C.F-.322
    f,g=lying(lambda x,y:ZR+.0005+0*x),lying(lambda x,y:ZR-.010+.008*ease(y,y0-.03,y0))
    panel(p,'plank',[(0,0.),(.150,0.),(.150,y0-.02),(.130,y0),(0,y0)],f,g,rim='plank',step=.6,round_=0)
    if d.lod<2:
        rivets(p,[(x,y,ZF) for x,y in ((.30,y1-.10),(.52,y1-.22),(.62,.70))],(0,0,1))
        for x,a,b in q.get('stay',((.0,(C.F-.42),(C.F-.52)),)):
            z=float(d.cell.row(min(b,C.BULK-.02),[.98])[0,2])
            strut(p,'carbon',(x,a,ZR+.010),(x,b,z+.012),.075,.18)
            if x: strut(p,'carbon',(-x,a,ZR+.010),(-x,b,z+.012),.075,.18)
    if extra: extra(d,v,p)


def emit_wall(p,P,z0,z1):
    a=np.stack((P[:,0],P[:,1],np.full(len(P),z0)),-1); b=np.stack((P[:,0],P[:,1],np.full(len(P),z1)),-1)
    pair(p,'carbon',np.stack((a,b)),out=(1,0,0))


def diffuser(d,C,v,q,extra=None):
    """Centre tunnel of 300 mm that runs on behind the axle, side channels that end near it. q: c and s rows (y, z of the
    roof), w half width of the tunnel, W rows (y, x) of the outer wall, strakes x list, bend, lip, arch, box weight."""
    p=d.part('p_diffuser_'+v); YK=C.YK
    Cz,R,W=Rule(q['c']),Rule(q['s']),Rule(q['W']); w0=q['w']; ec=q['c'][-1][0]; es=q['s'][-1][0]
    foot=C.ZS; k=q.get('square',2.4)
    ys=np.concatenate(([YK+.012],np.linspace(YK*.8,es+.04,6),[es]))
    side=lambda x,y:R(y)-q.get('arch',0)*ease(-y,-YK*.8,-es)*ease(x,.30,W(y))**1.5
    rows=[]
    for y in ys:
        w=float(W(y)); zr=float(R(y)); z=lambda x:float(side(A([x]),y)[0]); f=foot-.004
        rows.append((y,[(w0,f),(w0,mix(f,zr,.6)),(w0+.004,zr,2.4),(mix(w0,w,.30),z(mix(w0,w,.3))),(mix(w0,w,.68),z(mix(w0,w,.68))),(w-.006,z(w-.01),q.get('corner',2.2)),(w,mix(f+.005,z(w),.5)),(w+.002,f)]))
    S=Surf(net(rows)); shell(p,S,.006,lod(p,30,18,9),lod(p,18,11,6),out=1. if S.outward()>0 else -1.)
    yc=np.concatenate(([YK+.012],np.linspace(YK*.8,ec+.05,7),[ec]))
    rows=[(y,[(0,float(Cz(y))),(w0*.6,float(Cz(y))),(w0-.006,float(Cz(y)),k),(w0-.004,mix(C.ZR,float(Cz(y)),.5)),(w0-.004,mix(C.ZR,foot,.3) if y>0 else mix(C.ZR,q.get('hem',C.ZR+.03),float(ease(-y,0,-ec))))]) for y in yc]
    T=Surf(net(rows)); shell(p,T,.006,lod(p,18,11,5),lod(p,22,13,6),out=1. if T.outward()>0 else -1.)
    h=q.get('lip',0)
    if h and d.lod<2:
        for a,b,z,y in ((0,w0,Cz,ec),(w0+.01,float(W(es))-.008,None,es)):
            x=np.linspace(a,b,7); zz=np.full(7,float(Cz(ec))) if z is not None else side(x,es)
            g=np.stack((x,np.full(7,y),zz+.004),-1); t=g+A((0,-.004,h))
            for s in SIDES:
                for o in (-1,1): emit(p,'raw',np.stack((g,t))*A((s,1,1)),out=(0,o,0))
    for x in q['strakes']:
        y=np.linspace(YK*.62,es+.012,5); xx=x+q.get('bend',0.)*ease(-y,-YK*.6,-es)
        vane(p,'carbon',np.stack((xx,y,hem_up(foot-.002,side(xx,y)-.001,(YK*.62-y)/(YK*.62-es))),-1),np.stack((xx,y,side(xx,y)-.001),-1),thick=.005)
    for x in q.get('inner',()):
        y=np.linspace(0,ec+.02,5)
        vane(p,'carbon',np.stack((np.full(5,x),y,np.full(5,C.ZR+.004)+.04*ease(-y,0,-ec)),-1),np.stack((np.full(5,x),y,Cz(y)-.001),-1),thick=.005)
    if extra: extra(d,v,p)


# --- rear wing -----------------------------------------------------------------------------------------------------

def rear(d,C,v,q,extra=None):
    """q: main (y,z,chord,pitch), dz rows (x/XR, rise of the section), el, beams (z,y,chord,pitch[,bow]), plate, holes, stay."""
    p=d.part('p_rearWing_'+v); XR=C.XR
    y,z,c,t=q['main']; D=Rule(q.get('dz',[(0,0),(1,0)])); flat='dz' not in q
    us=(0,.5,1.) if flat else (0,.15,.3,.45,.6,.75,.88,1.)
    P=Rule(q.get('twist',[(0,0),(1,0)]))
    row=lambda u:(u*XR,y,z+float(D(u)),c,t+float(P(u)),q.get('camber',.085),q.get('thick',.105))
    half=[row(u) for u in us]
    Foil(half,sym=True,n=lod(p,22 if flat else 34,13 if flat else 20,7)).emit(p,'paint',under='paint')
    F=stack(Foil(half,n=20),[dict(start=0.,camber=.085,thick=.095,gap=.012,over=.012,n=lod(p,11 if flat else 17,7 if flat else 10,4),rows=5 if flat else 11)|e for e in q['el']],None,XR)
    last=F[0]
    for f in F[1:]:
        R=np.concatenate((f.R[::-1]*A((-1,1,1,1,1,1,1)),f.R[1:]))
        g=Foil([tuple(r) for r in R],n=lod(p,22 if flat else 34,13 if flat else 20,7)); g.emit(p,'paint',under='paint'); last=g
    last.gurney(p,q.get('gurney',.012))
    if d.lod<2:
        for a,b in zip(F,F[1:]): bracket(p,a,b,.004)
        for a,b in zip(F,F[1:]):
            for x in q.get('sep',(.24,)): bracket(p,a,b,x)
    for bm in q['beams']:
        bz,by,bc,bt=bm[:4]; bow=bm[4] if len(bm)>4 else 0
        Foil([(k*XR,by,bz-bow*(1-k*k),bc,bt,.08,.12) for k in ((0,1.) if not bow else (0,.25,.5,.75,1.))],sym=True,n=lod(p,20,12,6)).emit(p,q.get('beamTone','carbon'))
    f,g=sheet(upright(lambda a,b:XR+.004+q.get('roll',0.)*ease(b,.0,1.)*0),.010)
    panel(p,'paint',rounded(q['plate'],p,lod(p,8,4,2)),f,g,rim='raw',step=.12,holes=[slot(*k) for k in q.get('louvres',())],hole_tone='raw')
    if d.lod<2:
        rivets(p,[(XR+.010,a,b) for a,b in ((y-.05,z+.022),(y-.13,z+.045),(q['beams'][0][1]-.05,q['beams'][0][0]+.012),(q['beams'][0][1]-.12,q['beams'][0][0]+.022))],(1,0,0),r=.007)
    if 'stay' in q:
        bz,by,bc,bt=q['beams'][-1][:4]; x,g0,g1,gz=q['stay']
        f,g=sheet(upright(x),.008)
        panel(p,'carbon',rounded([(g0,gz,.01),(by-.02,bz+.004,.02),(by-bc*.72,bz+.022,.02),(by-bc*.60,bz-.03,.03),(g1,gz-.01,.02)],p),f,g,step=.2)
    if extra: extra(d,v,p,F)


# --- tail, mirrors, suspension -------------------------------------------------------------------------------------

def tail(d,C,box,crash,lamp_,joints=(.30,.06),dampers=True):
    """Gearbox and crash structure. box and crash: rows (y, half width, centre z, half height)."""
    p=d.part('Gearbox • crash structure')
    S=Surf(net([(y,[(0,z+h),(w*.8,z+h),(w*1.05,z+h*.85,1.4),(w*1.05,z-h*.9,1.6),(w*.8,z-h),(0,z-h)]) for y,w,z,h in box]))
    skin(p,'carbon',S,lod(p,18,11,7),lod(p,20,12,7))
    cap=lambda e:face(p,'carbon',np.concatenate((e,(e*A((-1,1,1)))[::-1][1:-1])),(0,-1,0))
    cap(S.at(np.linspace(0,1,9),[1.])[0])
    if d.lod<2:
        o=S.outward()
        for y in joints: shut(p,S,[(.0001,float(S.v_of(y))),(.999,float(S.v_of(y)))],o,mat='brushed',width=.006)
        if dampers:
            z=float(S.at([0.],[float(S.v_of(.05))])[0,0,2])
            for s in SIDES:
                spring(p,(s*.046,.16,z+.022),(s*.056,-.09,z+.014),r=.019)
                p.rod('brushed',(s*.085,.165,z-.005),(s*.030,.175,z+.026),.014,steps=lod(p,10,6,4))
    B=Surf(net([(y,[(0,z+h),(w,z+h,1.5),(w,z-h,1.5),(0,z-h)]) for y,w,z,h in crash]))
    skin(p,'carbon',B,lod(p,12,8,5),lod(p,10,6,3)); cap(B.at(np.linspace(0,1,7),[1.])[0])
    y,_,z,h=crash[-1]; w,hh,r,c=lamp_
    lamp(p,(0,y-.017,z),w,hh,rows=r,cols=c)


def mirrors(d,C,x,y,z,foot,size=(.165,.064,.080),chord=.055,feet_=None):
    p=d.part('p_mirrors'); q=d.part('Mirrors • glass')
    for s in SIDES:
        housing(p,q,(s*x,y,z),*size,skew=-s*.02,square=.55)
        for a in (feet_ or [foot]):
            strut(p,'carbon',(s*a[0],a[1],a[2]),(s*(x+a[3]),y+.040,z-.018),chord,.16,taper=.75)


def links(d,front,back,chord=.075):
    """Suspension of both axles in the shared node. front/back: o, u outer joints; up, low pairs of inner ones; rods."""
    p=wipe(d.part('suspension'))
    for q in (front,back):
        for a in q['up']: arm(p,a,q['o'],chord,q.get('thick',.22))
        for a in q['low']: arm(p,a,q['u'],chord*1.03,q.get('thick',.22))
        for a,b,c,t in q['rods']: arm(p,a,b,c,t,flare=1.2)
        if 'cuffs' in q and d.lod<2:
            for a in (*q['up'],*q['low']): cuff(p,a,(1,0,0),(.055,.020),depth=.010)
        if 'shaft' in q:
            a,b=q['shaft']; n=lod(p,16,10,6)
            for s in SIDES:
                p.rod('steel',(s*a[0],a[1],a[2]),(s*b[0],b[1],b[2]),.0225,steps=n)
                if d.lod<2: p.rod('black',(s*(a[0]-.004),a[1],a[2]),(s*(a[0]+.055),a[1]*.8+b[1]*.2,a[2]+.003),.046,.028,steps=n)
    return p
