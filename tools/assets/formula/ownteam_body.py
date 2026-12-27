"""Bodywork of the own-team car (ownteam.py). Everything a variant touches is a shared curve:

- bulkhead: the noses start on the tub's own section and share the next one, so the skin runs on without a step;
- seam: along S(y) every engine cover ends and every sidepod starts, both horizontal there, so any pair is smooth.
  Ahead of the roll hoop the pod roots in the tub's flank and the cover has already ended over its shoulders;
- tail: covers and pods close on the same section, over the fixed gearbox.
"""
from math import asin, atan2, cos, sin, pi, hypot

import numpy as np

from surface import SIDES, arc, mix, ratio, samples, sat, signed, smooth, spline

EMBED=.004


def bez(a,b,c,d,n):
    out=[]
    for t in samples(n):
        u=1-t
        out.append(tuple(u*u*u*p+3*u*u*t*q+3*u*t*t*r+t*t*t*s for p,q,r,s in zip(a,b,c,d)))
    return out


def hull(p,mat,rows,wrap=False,centre=None,inside=False,**kw):
    """Grid with its winding found from the shape: outwards from the axis of the rows (or inwards)."""
    r=np.asarray(rows,dtype=float)
    a=np.cross(r[:-1,1:]-r[:-1,:-1],r[1:,:-1]-r[:-1,:-1])
    mid=(r[:-1,1:]+r[1:,:-1])*.5
    axis=np.asarray(centre,dtype=float) if centre is not None else ((r[:-1].mean(1)+r[1:].mean(1))*.5)[:,None,:]
    out=float((a*(mid-axis)).sum())
    first=len(p.pts)
    p.grid(mat,rows,flip=(out<0)!=inside,wrap=wrap,**kw)
    p.continuous(first)


def cap(p,mat,ring,direction,**kw):
    r=np.asarray(ring,dtype=float)
    n=sum(np.cross(r[i]-r[0],r[i+1]-r[0]) for i in range(1,len(r)-1))
    p.poly(mat,[tuple(q) for q in ring],flip=float(np.dot(n,direction))<0,**kw)


def fence(p,mat,path,thick=.006,edge='raw'):
    """A curved vertical plate: [x, y, zlow, zhigh] stations, closed all round."""
    pts=np.asarray(path,dtype=float)
    d=np.gradient(pts[:,:2],axis=0)
    n=np.stack((-d[:,1],d[:,0]),1)/np.maximum(1e-9,np.hypot(*d.T))[:,None]
    def wall(k):
        o=pts[:,:2]+n*k*thick*.5
        return [[(x,y,lo),(x,y,mix(lo,hi,.5)),(x,y,hi)] for (x,y),(lo,hi) in zip(o,pts[:,2:])]
    a,b=wall(-1),wall(1)
    centre=[float(v) for v in pts[:,:2].mean(0)]+[float(pts[:,2:].mean())]
    flip=None
    for w,k in ((a,-1),(b,1)):
        q=np.cross(np.subtract(w[0][1],w[0][0]),np.subtract(w[1][0],w[0][0]))
        p.grid(mat,w,flip=float(np.dot(q[:2],n[0]))*k<0)
    rim=[(u,v) for u,v in zip(a,b)]
    loop=[(u[0],v[0]) for u,v in rim]+[(u[1],v[1]) for u,v in rim[-1:]]+[(u[2],v[2]) for u,v in reversed(rim)]+[(u[1],v[1]) for u,v in rim[:1]]
    loop.append(loop[0])
    hull(p,edge,[[u for u,_ in loop],[v for _,v in loop]],centre=centre)


def ellipse_ring(cx,y,cz,w,h,e,angles,squash=0.):
    """Rounded opening read clockwise from the top; squash narrows its foot (triangular airbox)."""
    out=[]
    for a in angles:
        u,v=signed(sin(a),e),signed(cos(a),e)
        out.append((cx+w*u*(1+squash*(v-1)*.5),y,cz+h*v))
    return out


# --- shared curves -------------------------------------------------------------------------------------------------

def curves(d):
    from ownteam import Track
    s=d.spec
    d.tub=Track(s['tub'])
    d.gapOf=Track([(y,g) for y,g in s['opening']])
    d.floor=Track(s['floor'])
    d.yF=s['coverFront']
    d.yT=s['tail'][0]
    tail=s['tail']
    seam=[r for r in s['seam'] if r[0]<d.yF-.02]
    z0=s['seamZ']
    d.seamZ=Track(z0+[(r[0],r[2]) for r in seam]+([(d.yF,Track(z0)(d.yF)[0])] if z0[0][0]>d.yF else []))
    flank=flank_x(d,d.yF,d.seamZ(d.yF)[0])+.003
    d.seamX=Track([(r[0],r[1]) for r in seam]+[(d.yF,flank)])
    d.guide['nose']=[tuple(r) for r in d.tub.rows if r[0]>d.dashY]
    d.joints={}


def flank_x(d,y,z):
    half,lo,hi,e=d.tub(y)
    v=min(.999,abs((2*z-lo-hi)/(hi-lo)))
    return half*(1-v**(2/e))**(e/2)


def seam(d,y):
    """S(y), right-hand side."""
    z=d.seamZ(y)[0]
    return (flank_x(d,y,z)-EMBED if y>d.yF+1e-6 else d.seamX(y)[0],z)


def floor_top(d,x,y):
    half,low,thick=d.floor(y)
    return low+thick if abs(x)<=half and d.floor.y[0]<=y<=d.floor.y[-1] else 0.


# --- fixed car -----------------------------------------------------------------------------------------------------

def ring_of(row,angles):
    y,half,lo,hi,e=row
    m,h=(lo+hi)*.5,(hi-lo)*.5
    return [(half*signed(sin(a),e),y,m+h*signed(cos(a),e)) for a in angles]


def tub_angles(d):
    return d.level(22,13,8)


def tub(d):
    p=d.part('p_tub')
    s=d.spec
    k=tub_angles(d)
    lo,hi=s['opening'][0][0],s['opening'][-1][0]
    end=s['bulkhead']
    # Closed tail bulkhead under the cover, the cockpit, then the closed forebody.
    back=[(y,*d.tub(y)) for y in np.linspace(d.tub.y[0],lo,3)]
    front=[(y,*d.tub(y)) for y in np.linspace(hi,end,d.level(26,14,7))]
    full=[mix(-pi,pi,t) for t in samples(2*k)]
    hull(p,'tub',[ring_of(r,full) for r in back],wrap=True)
    hull(p,'tub',[ring_of(r,full) for r in front],wrap=True)
    cap(p,'matte',ring_of(back[0],full)[:-1],(0,-1,0))
    cap(p,'matte',ring_of(front[-1],full)[:-1],(0,1,0))
    ts=samples(d.level(34,18,10))
    ys=[mix(lo,hi,.5-.5*cos(pi*t)) for t in ts]   # crowded where the opening closes
    rows,lips,wells=[],{-1:[],1:[]},{-1:[],1:[]}
    for y in ys:
        half,b,t,e=d.tub(y)
        gap=max(0.,d.gapOf(y)[0])
        a0=asin(min(1.,gap/half)**(1/e)) if gap>0 else 0.
        right=[mix(a0,pi,u) for u in samples(k)]
        left=ring_of((y,half,b,t,e),[-a for a in right])
        rgt=ring_of((y,half,b,t,e),right)
        rows.append(left[:-1]+rgt[::-1])
        for sg,edge in ((-1,left[0]),(1,rgt[0])):
            lips[sg].append(edge)
            x,_,z=edge
            wells[sg].append([edge,(x-sg*.006,y,z-.012),(x*.97,y,z-.075),(x*.93,y,mix(b,z,.35)),(x*.45,y,b+.03)])
    axis=[[0,y,0] for y in ys]
    mid=np.array([[0,(ys[i]+ys[i+1])*.5,d.tub(ys[i])[1]*.5+d.tub(ys[i])[2]*.5] for i in range(len(ys)-1)])[:,None,:]
    hull(p,'tub',rows,centre=mid)
    well=d.part('Cockpit • well')
    for sg in SIDES:
        hull(well,'weave',wells[sg],centre=mid,inside=True,shade=lambda q,u,v:1-.8*u)
        if d.lod<2:
            well.hose('velvet',[(x,y,z+.001) for x,y,z in lips[sg]],.0075,steps=d.level(8,6,4))
    w=d.tub(d.dashY)[0]
    well.box('shadow',(0,(lo+hi)/2,d.tub(d.headY)[1]+.03),(.34,hi-lo-.05,.03))
    if d.lod<2:
        # Seam, fasteners and aerials of the removable nose and the vanity panel.
        for yy in (end,mix(hi,end,.32)):
            if yy==end:
                well.hose('raw',[(x*1.001,y,z) for x,y,z in ring_of((yy,*d.tub(yy)),full)[:-1]],.0011,5,closed=True)
        if not d.lod:
            for sg in SIDES:
                for a in (.72,1.25,1.95):
                    x,y,z=ring_of((end-.02,*d.tub(end-.02)),[sg*a])[0]
                    well.rod('alloy',(x*.985,y,z),(x*1.006,y,z),.0042,steps=8)
        aerial=mix(hi,end,.45)
        z=d.tub(aerial)[2]
        well.rod('black',(0,aerial,z-.01),(0,aerial,z+.012),.011,.008,steps=9)
        well.rod('raw',(0,aerial,z+.01),(0,aerial-.02,z+.1),.0024,.0014,steps=6)
    if s.get('deflector'):
        h=s['deflector']
        low,top=[],[]
        for a in arc(d.level(30,16,8),-pi/2,pi/2):
            yy=hi-.115+.15*cos(a)
            x=.205*sin(a)
            z=z_top(d,x,yy)
            low.append((x,yy,z-.004)); top.append((x*.97,yy-.05*cos(a),z+.01+h*cos(a)**.6))
        well.grid('visor',[low,top],flip=True)
        well.grid('visor',[low,top])
        well.hose('raw',top,.003,6)
    d.joints['bulkhead']=[tuple(q) for q in ring_of((end,*d.tub(end)),full)[:-1]]


def z_top(d,x,y):
    half,lo,hi,e=d.tub(y)
    u=min(.999,abs(x)/half)
    return (lo+hi)*.5+(hi-lo)*.5*(1-u**(2/e))**(e/2)


def floor(d):
    p=d.part('p_floor')
    u=d.part('Floor • underside')
    s=d.spec
    y0,y1=d.floor.y[0],d.floor.y[-1]
    ys=[mix(y0,y1,t) for t in samples(d.level(44,24,12))]
    xs=[mix(-1,1,t) for t in samples(d.level(14,8,6))]
    top,under=[],[]
    for y in ys:
        half,low,thick=d.floor(y)
        r=min(thick*.45,.008)
        lip=.012
        top.append([(-half,y,low+thick-lip)]+[(x*(half-r),y,low+thick) for x in xs]+[(half,y,low+thick-lip)])
        under.append([(half,y,low+thick-lip)]+[(half-r,y,low)]+[(-x*(half-.02),y,low) for x in xs]+[(-half+r,y,low),(-half,y,low+thick-lip)])
    c=[0,(y0+y1)/2,.2]
    p.grid('paint',top)
    p.grid('carbon',under)
    for k,dy in ((0,-1),(-1,1)):
        cap(p,'raw',top[k]+under[k][1:-1],(0,dy,0))
    y1=d.floor.y[-1]-.02
    u.box('plank',(0,(y1+.32)/2,d.floorZ-.004),(.30,y1-.32,.024),.004)
    for f in s.get('fences',[]):
        path=spline([tuple(q) for q in f['path']],d.level(6,3,1))
        for sg in SIDES:
            if d.lod==2 and f.get('fine'):
                continue
            fence(u if f.get('tone')!='paint' else p,f.get('tone','carbon'),[(sg*x,y,lo,hi) for y,x,lo,hi in path],f.get('thick',.006))
            if 'stay' in f:
                # Boards ahead of the floor hang from the tub.
                y,z=f['stay']
                x=float(np.interp(y,*zip(*sorted((q[0],q[1]) for q in path))))
                z=max(z,d.tub(y)[1]+.05)
                u.rod('carbon',(sg*x,y,z),(sg*(flank_x(d,y,z)-.01),y+.01,z),.012,steps=d.level(10,7,5),oval=.5,hint=(0,0,1))
    if 'splitter' in s:
        y0,y1,w,z=s['splitter']
        ring=lambda y,hw,h:[(hw*signed(sin(a),.5),y,z+h*signed(cos(a),.5)) for a in arc(d.level(20,12,8),0,-2*pi)]
        rows=[ring(y0,w,.016),ring(mix(y0,y1,.8),w,.015),ring(y1-.02,w*.86,.012),ring(y1,w*.7,.004)]
        hull(u,'carbon',rows,wrap=True)
        cap(u,'carbon',rows[-1][:-1],(0,1,0))
        # keel that carries it up to the belly of the tub
        if d.lod<2:
            fence(u,'carbon',[(0,mix(y0,y1,t),z,d.tub(mix(y0,y1,t))[1]+.02) for t in (0,.3,.6,.85)],.03)


def mirrors(d):
    p=d.part('p_mirrors')
    q=d.part('Mirrors • glass')
    x0,dy,dz,w,h=d.spec['mirror']
    y=d.headY+dy
    z=d.rimZ+dz
    n=d.level(24,14,8)
    for s in SIDES:
        x=s*x0
        def ring(depth,k):
            return [(x+.5*w*k*signed(sin(a),.55),y+depth-s*.02*k*signed(sin(a),.55),z+.5*h*k*signed(cos(a),.55)) for a in arc(n)]
        case=[ring(a,b) for a,b in ((.064,.30),(.062,.46),(.054,.70),(.038,.89),(.014,1.),(-.022,1.),(-.028,.97),(-.028,.9))]
        hull(p,'mirror',case,wrap=True)
        cap(p,'mirror',case[0][:-1],(0,1,0))
        cap(q,'glass',ring(-.024,.9)[:-1],(0,-1,0))
        foot_z=z-d.spec.get('mirrorDrop',.05)
        fx=flank_x(d,y+.02,min(foot_z,d.tub(y+.02)[2]-.03))
        q.rod('carbon',(s*(fx-.05),y+.03,min(foot_z,d.tub(y+.02)[2]-.03)),(x-s*w*.2,y+.012,z-h*.3),.0055,.0045,steps=d.level(10,7,5),oval=2.6,hint=(0,0,1))


def tail(d):
    """Gearbox case, crash structure, lamp and exhausts. Every cover and pod ends over its root."""
    p=d.part('Gearbox • crash structure')
    rows=[tuple(r) for r in d.spec['gearbox']]
    n=d.level(24,14,8)
    ang=arc(n,0,-2*pi)
    dense=spline(rows,d.level(4,2,1))
    skin=[[(w*signed(sin(a),.62),y,zc+h*signed(cos(a),.62)) for a in ang] for y,w,zc,h in dense]
    hull(p,'carbon',skin,wrap=True)
    cap(p,'raw',skin[0][:-1],(0,-1,0) if dense[0][0]<dense[-1][0] else (0,1,0))
    # Block between the tub and the gearbox, under every cover: the car holds together whatever is fitted.
    y1=max(rows)[0]
    half,lo,hi,e=d.tub(d.tub.y[0])
    p.rod('graphite',(0,y1-.04,max(rows)[2]),(0,d.tub.y[0]+.02,(lo+hi)*.5),max(rows)[3]*.8,steps=d.level(8,6,5))
    y,w,zc,h=min(rows)
    if d.spec.get('lamp',True):
        p.box('graphite',(0,y-.006,zc),(w*1.5,.02,h*1.55),.005)
        p.box('brake',(0,y-.017,zc),(w*1.1,.012,h*1.2),.004)
    for x,ya,za,yb,zb,r,tone in d.spec.get('exhausts',[]):
        for s in (SIDES if x else (1,)):
            pts=[(s*x,ya,za),(s*x*1.02,mix(ya,yb,.55),mix(za,zb,.4)),(s*x*1.04,yb,zb)]
            p.hose(tone,pts,r,steps=d.level(20,12,8))
            y1=yb-.001
            ring=[(s*x*1.04+r*.86*sin(a),y1,zb+r*.86*cos(a)) for a in arc(d.level(20,12,8))[:-1]]
            cap(p,'shadow',ring,(0,-1,0))


# --- interchangeable pieces ----------------------------------------------------------------------------------------

def nose(d,v):
    from ownteam import Track
    s=d.spec
    part=d.part('p_nose_'+v)
    spec=s['nose'][v]
    base=s['bulkhead']
    k=tub_angles(d)
    full=[mix(-pi,pi,t) for t in samples(2*k)]
    # The bulkhead and the next station belong to the tub. The variant takes over from there.
    rows=[(y,*d.tub(y)) for y in (base-.3,base-.15,base-.05,base)]+[r for r in s['tub'] if base+.02<r[0]<=base+.2]+[(d.wb+r[0],*r[1:]) for r in spec['rows']]
    track=Track(rows)
    end=rows[-1][0]
    reach=spec.get('round',.07)
    n=d.level(30,16,8)
    ys=[mix(base,end-reach,t) for t in samples(n)]
    skin=[ring_of((y,*track(y)),full) for y in ys]
    half,lo,hi,e=track(end-reach)
    drop=spec.get('drop',.35)
    zc=mix(hi,lo,.5+drop*.4)
    h1=track(end)
    m=d.level(9,6,3)
    for i in range(1,m+1):
        a=i/m*1.42
        y=end-reach+reach*sin(a)
        f=cos(a)**.7
        hw,l,t,ee=[mix(p,q,ratio(y,end-reach,end)) for p,q in zip((half,lo,hi,e),h1)]
        skin.append(ring_of((y,hw*mix(f,1,.12),mix(zc,l,f),mix(zc,t,f),mix(.9,ee,f)),full))
    hull(part,'nose',skin,wrap=True)
    first=len(part.pts)
    cap(part,'nose',skin[-1][:-1],(0,1,0))
    part.sm[-1]=True
    part.continuous(first)
    d.noseTrack=d.__dict__.setdefault('noseTracks',{})
    d.noseTracks[v]=(track,end)
    from ownteam_wings import centre_top
    for x,yb,ya,lean,ch in spec.get('pylons',[]):
        # Blade from the belly of the nose down into the fixed centre section of the wing.
        for sg in (SIDES if x else (1,)):
            rows2=[]
            for t in samples(d.level(8,5,2)):
                f=smooth(t)
                y_=d.wb+mix(ya,yb,f)
                c=mix(ch,ch*.92,t)
                top=min(y_,end-reach*.4)
                th,tl,tt,te=track(min(top,end-reach))
                zt=tl+.022
                zb=centre_top(d,d.wb+yb-ch*.5)-.006
                z=mix(zt,zb,t)
                w=mix(.0125,.009,t)
                xx=sg*(x+lean*t)
                rows2.append([(xx+w*signed(sin(a),1.)*(.35+.65*sat((1-cos(a))*.9+.1)),y_-c*(.5-.5*cos(a)),z) for a in arc(d.level(18,12,8))])
            hull(part,'nose',rows2,wrap=True)
            cap(part,'nose',rows2[-1][:-1],(0,0,-1))
    if d.lod<2 and spec.get('cameras'):
        y=d.wb+spec['cameras']
        half,lo,hi,e=track(y)
        for sg in SIDES:
            part.box('raw',(sg*(half+.012),y,mix(lo,hi,.62)),(.05,.095,.034),.012)
            part.rod('glass',(sg*(half+.018),y+.046,mix(lo,hi,.62)),(sg*(half+.018),y+.051,mix(lo,hi,.62)),.009,steps=10)
    if d.lod==0 and spec.get('pitot',True):
        y=d.wb+spec['rows'][0][0]*.4+.05
        z=track(y)[2]
        part.rod('steel',(0,y,z-.004),(0,y-.006,z+.055),.0044,.0028,steps=7)
        part.rod('steel',(0,y-.02,z+.055),(0,y+.085,z+.055),.0026,.0015,steps=7)


def cover_rows(d):
    """Common stations of seam: pods and covers put vertices on the very same points."""
    n=d.level(38,20,11)
    return [mix(d.yF,d.yT,t) for t in samples(n)]


def cover(d,v):
    from ownteam import Track
    s=d.spec
    part=d.part('p_cover_'+v)
    spec=s['cover'][v]
    yF,yT=d.yF,d.yT
    tail=s['tail']
    track=Track([(yT,*tail[1:4])]+[tuple(r) for r in spec['rows']])
    n1,n2=d.level(16,9,6),d.level(16,9,6)
    half,lo,hi,e=d.tub(yF)
    zs0=seam(d,yF)[1]
    nx0,nz0,zc0=track(yF)
    m,h=(lo+hi)*.5,(hi-lo)*.5
    flat=nx0+spec.get('fillet',.035)      # foot of the airbox pillar on the shoulder
    a1=pi/2 if zs0<=m else None
    def tub_at(x):
        return z_top(d,x,yF)+.003
    # Path hugging the tub: up the flank, over the shoulder, then the fillet into the pillar.
    def angle_z(z):
        c=(z-m)/h
        return pi/2-asin(signed(abs(c),1/e)) if abs(c)<1 else 0
    aS=angle_z(zs0)
    aN=asin(min(1,flat/half)**(1/e))
    flank=[(half*signed(sin(a),e)+.003,m+h*signed(cos(a),e)+.002) for a in [mix(aS,aN,t) for t in samples(max(4,n1-4))]]
    low=zc0-nz0
    foot=tub_at(flat)
    corner=bez(flank[-1],(nx0+.008,foot),(nx0,foot+.004),(nx0,min(foot+.045,zc0-.01)),n1-max(4,n1-4))
    hug_low=flank+corner[1:]
    def arch(x,z,top,n,k=.62):
        """Pillar and crown."""
        return bez((x,z),(x,mix(z,top,k)),(x*k,top),(0.,top),n)
    hug_up=arch(nx0,hug_low[-1][1],zc0,n2,spec.get('square',.62))
    rake=spec.get('rake',0.)
    rows=[]
    ys=cover_rows(d)
    span=s.get('blend',.40)
    for y in ys:
        xs,zs=seam(d,y)
        nx,nz,zc=track(y)
        k=spec.get('waist',.55)
        lowc=bez((xs,zs),(mix(xs,nx,k),zs),(nx,mix(nz,zs,k*.9)),(nx,nz),n1)
        up=arch(nx,nz,zc,n2,spec.get('square',.62) if y>yF-.5 else .58)
        w=smooth((yF-y)/span)
        lh=[(mix(a[0],b[0],w),mix(a[1],b[1],w)) for a,b in zip(hug_low,lowc)]
        uh=[(mix(a[0],b[0],w),mix(a[1],b[1],w)) for a,b in zip(hug_up,up)]
        dx,dz=xs-lh[0][0],zs-lh[0][1]
        lh=[(x+dx*(1-i/n1),z+dz*(1-i/n1)) for i,(x,z) in enumerate(lh)]
        half_=lh+uh[1:]
        r=(1-smooth((yF-y)/.32))*rake
        def at(x,z):
            return (x,y+r*smooth(ratio(z,foot,zc0)),z)
        rows.append([at(-x,z) for x,z in half_]+[at(x,z) for x,z in reversed(half_[:-1])])
    hull(part,'cover',rows,centre=np.array([[0,(a[0][1]+b[0][1])*.5,.3] for a,b in zip(rows,rows[1:])])[:,None,:])
    d.joints.setdefault('seam',[(sg*seam(d,y)[0],y,seam(d,y)[1]) for y in ys[1:-1] for sg in SIDES])
    # Face of the roll hoop: from the outline of the first section in to the mouth.
    i0=max(4,n1-4)-1
    first=rows[0]
    count=len(first)
    outline=first[i0:count-i0]
    x0,_,z0=outline[0]
    outline=outline+[(mix(-x0,x0,t),yF-.01,z0-.02) for t in samples(d.level(10,6,4))]
    hole=spec.get('intake')
    if hole:
        w,hh,zi,ee,sq=hole
        def hole_ring(f,dy):
            out=[]
            for x,y,z in outline:
                a=atan2(x,z-zi)
                # superellipse radius along the ray from the centre of the mouth
                sx,cx=abs(sin(a)),abs(cos(a))
                rr=((sx/w)**(2/ee)+(cx/hh)**(2/ee))**(-ee/2)
                # Never wider than the hoop around it: the lip keeps its thickness on a slim cowl.
                rr=min(rr,.80*hypot(x,z-zi)/(1+sq*.5*max(0.,cos(a)*.5)))
                px,pz=rr*sin(a)*f,zi+rr*cos(a)*f
                px*=1+sq*((pz-zi)/hh-1)*.5
                out.append((px,yF+rake*smooth(ratio(pz,foot,zc0))+dy,pz))
            return out+out[:1]
        ring=outline+outline[:1]
        c=(0,yF-.3,zi)
        mid=hole_ring(1.13,.018+spec.get('lead',.0))
        lipO=[tuple(mix(a,b,.16)+(.010 if i==1 else 0) for i,(a,b) in enumerate(zip(p,q))) for p,q in zip(ring,mid)]
        face=[ring,lipO,mid,hole_ring(1.05,.024+spec.get('lead',.0)),hole_ring(1.,.018+spec.get('lead',.0)),hole_ring(.96,.0)]
        hull(part,'cover',face,wrap=True,centre=(0,yF-.6,zi))
        throat=[face[-1],hole_ring(.9,-.05),hole_ring(.8,-.16)]
        hull(part,'weave',throat,wrap=True,centre=(0,yF-.05,zi),inside=True,shade=lambda q,u,v:1-.88*v)
        cap(part,'shadow',throat[-1][:-1],(0,1,0))
        if spec.get('blade'):
            part.box('carbon',(0,yF-.03,zi),(.012,.075,hh*1.95),.003)
    else:
        centre=[sum(q)/len(outline) for q in zip(*outline)]
        inner=[tuple(mix(a,b,.25)+(.012 if i==1 else 0) for i,(a,b) in enumerate(zip(q,centre))) for q in outline]
        hull(part,'cover',[outline+outline[:1],inner+inner[:1]],wrap=True,centre=(0,yF-.5,centre[2]))
        cap(part,'cover',inner,(0,1,0))
        part.sm[-1]=True
    cap(part,'matte',rows[-1],(0,-1,0))
    crown=lambda y:track(y)[2]
    if 'fin' in spec:
        f=spec['fin']
        poly=[tuple(q) for q in f]
        thick=.0055
        for sg in SIDES:
            cap(part,'cover',[(sg*thick,y,z) for y,z in poly],(sg,0,0))
        loop=poly+poly[:1]
        hull(part,'cover',[[(-thick,y,z) for y,z in loop],[(thick,y,z) for y,z in loop]],centre=(0,sum(q[0] for q in poly)/len(poly),sum(q[1] for q in poly)/len(poly)),smooth=False)
    if 'bar' in spec:
        # Exposed roll hoop, with its two backstays bedded in the deck.
        w,top,y,stay=spec['bar']
        foot_=foot-.05
        pts=[(-w,y,foot_),(-w*.95,y,mix(foot_,top,.6)),(-w*.72,y,mix(foot_,top,.9)),(-w*.3,y,top),(w*.3,y,top),(w*.72,y,mix(foot_,top,.9)),(w*.95,y,mix(foot_,top,.6)),(w,y,foot_)]
        part.hose('steel',spline_path(pts,d.level(4,2,1)),.0135,steps=d.level(12,8,5))
        for sg in SIDES:
            part.rod('steel',(sg*w*.55,y,mix(foot_,top,.94)),(sg*w*.7,y-stay,crown(y-stay)-.06),.011,steps=d.level(10,7,5))
    if spec.get('camera') and d.lod<2:
        y=yF-.09
        z=crown(y)
        up=spec['camera']
        part.box('carbon',(0,y,z+up*.5-.02),(.036,.066,up+.03),.008)
        part.box('black',(0,y,z+up),(.24,.062,.044),.012)
        for sg in SIDES:
            part.rod('glass',(sg*.1,y+.03,z+up),(sg*.1,y+.034,z+up),.013,steps=12)
    if d.lod==0:
        for q in spec.get('louvres',[]):
            louvre(d,part,rows,ys,*q)


def spline_path(pts,n):
    if n<=1:
        return pts
    out=[]
    P=[np.array(q,float) for q in pts]
    for i in range(len(P)-1):
        a,b=P[max(0,i-1)],P[min(len(P)-1,i+2)]
        for k in range(n):
            t=k/n
            m0,m1=(P[i+1]-a)*.5,(b-P[i])*.5
            out.append(tuple((2*t**3-3*t*t+1)*P[i]+(t**3-2*t*t+t)*m0+(-2*t**3+3*t*t)*P[i+1]+(t**3-t*t)*m1))
    return out+[pts[-1]]


def louvre(d,part,rows,ys,y0,y1,count,u0,u1):
    """Raised gills on the skin itself, so they follow every shape."""
    m=len(rows[0])-1
    for i in range(count):
        y=mix(y0,y1,(i+.5)/count)
        j=min(range(len(ys)),key=lambda k:abs(ys[k]-y))
        j=min(max(j,1),len(ys)-2)
        a,b=(j,j+1) if ys[j]>=y else (j-1,j)
        t=ratio(y,ys[a],ys[b])
        for sg in SIDES:
            path=[]
            for u in samples(6):
                f=mix(u0,u1,u)*m
                if sg>0: f=m-f
                k=min(m-1,int(f)); w=f-k
                q=[mix(mix(rows[a][k][c],rows[a][k+1][c],w),mix(rows[b][k][c],rows[b][k+1][c],w),t) for c in range(3)]
                path.append((q[0],q[1]-.012*u,q[2]))
            part.hose('raw',path,.0042,steps=6,oval=.6)


def sidepods(d,v):
    from ownteam import Track
    s=d.spec
    part=d.part('p_sidepods_'+v)
    spec=s['sidepods'][v]
    yP=spec['front']
    rows=[(mix(yP,d.yT,r[0]),*r[1:]) for r in spec['rows']]+[(d.yT,*s['tail'][4:])]
    track=Track(rows)
    n1,n2=d.level(18,10,6),d.level(16,9,5)
    lead=[y for y in [mix(yP,d.yF,t) for t in samples(d.level(20,11,6))]][:-1]
    ys=lead+cover_rows(d)
    dips=spec.get('channel')
    def section(y):
        w,zm,lift,xb,zb=track(y)
        xs,zs=seam(d,y)
        w=max(w,xs+.02)
        base=floor_top(d,xb,y)-.007
        zb=max(zb,base)
        top=bez((xs,zs),(mix(xs,w,.48),zs+lift),(w,mix(zm,zs+lift*.75,spec.get('shoulder',.62))),(w,zm),n1)
        if dips:
            depth=dips[0]*smooth(ratio(y,dips[2],dips[2]-.35))*smooth(ratio(y,dips[1],dips[1]+.35))
            top=[(x,z-depth*sin(pi*i/n1)**2) for i,(x,z) in enumerate(top)]
        k=spec.get('belly',.6)
        low=bez((w,zm),(w,mix(zm,zb,k)),(mix(xb,w,spec.get('tuck',.45)),mix(zb,zm,.06)),(xb,zb),n2)
        inner=.06 if y<d.yF else flank_x(d,y,max(zb,d.tub(y)[1]+.03))-.012
        return top+low[1:]+[(max(.02,min(inner,xb-.01)),zb)]
    sections=[section(y) for y in ys]
    sweep_=spec.get('sweep',0.)   # the mouth leans back towards its outer edge
    def shift(x,y):
        return y-sweep_*smooth(ratio(x,.3,.78))*(1-smooth(ratio(yP-y,0,.45)))
    for sg in SIDES:
        skin=[[(sg*x,shift(x,y),z) for x,z in sec] for y,sec in zip(ys,sections)]
        axis=np.array([[sg*.3,(a+b)*.5,.33] for a,b in zip(ys,ys[1:])])[:,None,:]
        # The outer skin is painted. Its flat return under the mouth is not seen from outside: carbon.
        hull(part,'paint',[r[:-1] for r in skin],centre=axis)
        hull(part,'carbon',[r[-2:] for r in skin],centre=np.array([[sg*.3,(a+b)*.5,2.] for a,b in zip(ys,ys[1:])])[:,None,:])
        face=skin[0]
        cx,cz=np.mean([q[0] for q in face]),np.mean([q[2] for q in face])
        # The inner side of the mouth follows the flank of the tub, which bulges past the straight line.
        inner=[]
        for t in samples(d.level(8,5,3))[1:]:
            z=mix(face[-1][2],face[0][2],t)
            x=mix(face[-1][0],face[0][0],t)
            inner.append((sg*max(abs(x),flank_x(d,yP,z)-EMBED*.5),face[0][1],z))
        ring=face+inner
        corner=spec.get('corner',.16)
        half_w=max(abs(q[0]-cx) for q in ring)
        half_h=max(abs(q[2]-cz) for q in ring)
        def scaled(f,dy):
            # The outline keeps the root on the tub; inside it, every corner of the mouth is radiused.
            out=[]
            for x,y,z in ring:
                r=corner*smooth(ratio(1-f,0,.05))*sat(hypot((x-cx)/half_w,(z-cz)/half_h)-.92)
                k=f*(1-r)
                out.append((mix(cx,x,k),y+dy,mix(cz,z,k)))
            return out
        lips=[scaled(1,0),scaled(.985,.010),scaled(.955,.013),scaled(.925,.006),scaled(.905,-.008)]
        hull(part,'paint',lips,wrap=True,centre=(float(cx),yP-.5,float(cz)))
        duct=[lips[-1],scaled(.86,-.06),scaled(.80,-.17)]
        hull(part,'weave',duct,wrap=True,centre=(float(cx),yP-.05,float(cz)),inside=True,shade=lambda q,u,v:1-.85*v)
        cap(part,'mesh',duct[-1][:-1],(0,1,0),ao=.3)
        if d.lod<2 and spec.get('vane'):
            x=mix(float(cx),face[len(face)//3][0],.1)
            near=sorted(face,key=lambda q:abs(q[0]-x))[:2]+[q for q in face if q[2]<cz and abs(q[0]-x)<.12]
            zz=[max(q[2] for q in near),min(q[2] for q in face)]
            part.box('carbon',(x,yP-.075-sweep_*.5,(zz[0]+zz[1])*.5),(.007,.08,(zz[0]-zz[1])*.9),.002)
        cap(part,'matte',skin[-1],(0,-1,0))
        if d.lod==0:
            for y0,y1,count,u0,u1 in spec.get('louvres',[]):
                gills(part,skin,ys,y0,y1,count,u0,u1,n1)


def gills(part,skin,ys,y0,y1,count,u0,u1,n1):
    for i in range(count):
        y=mix(y0,y1,(i+.5)/count)
        b=next(k for k in range(1,len(ys)) if ys[k]<=y)
        a=b-1
        t=ratio(y,ys[a],ys[b])
        path=[]
        for u in samples(6):
            f=mix(u0,u1,u)*n1
            k=min(n1-1,int(f)); w=f-k
            q=[mix(mix(skin[a][k][c],skin[a][k+1][c],w),mix(skin[b][k][c],skin[b][k+1][c],w),t) for c in range(3)]
            path.append((q[0],q[1]-.03*u,q[2]+.001))
        part.hose('raw',path,.0048,steps=6,oval=.55)


def build(d):
    curves(d)
    tub(d)
    floor(d)
    mirrors(d)
    tail(d)
    for v in 'abc':
        nose(d,v)
        cover(d,v)
        sidepods(d,v)
