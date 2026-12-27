"""Wings of the own-team car. RF-3D-05, RF-SIM-08, RF-DEV-08.

The three front wings share the centre section where every nose lands, and the three rear wings share the flap's hinge,
its chord and its stay on the gearbox: one bearing and one opening angle serve them all. The moving nodes keep the names
three/assets/assetCar.js looks for (front_wing, front_wing_ep_l/r, front_flap_l/r, rear_flap); each variant hangs its own
panels from them.
"""
from math import cos, hypot, pi, sin

import numpy as np

from surface import SIDES, arc, mix, ratio, samples, sat, smooth, spline
from wings import foil_thickness, section
from ownteam_body import cap, fence, hull

MAIN=(.10,.034)
FLAP=(.066,.031)


def front_centre(d):
    """x, leading y, leading z, chord, rise of the common middle of the wing."""
    half,back,z,chord,rise=d.spec['frontWing']['centre']
    return half,d.wingY-back,z,chord,rise


def centre_top(d,y):
    """Height of the skin the pylons stand on."""
    half,y0,z,c,h=front_centre(d)
    f=sat((y0-y)/c)
    return z+h*f+c*(foil_thickness(f,MAIN[0])-4*MAIN[1]*f*(1-f))


def curve(rows,u):
    """[[u, value]...] read with an eased interpolation."""
    for a,b in zip(rows,rows[1:]):
        if u<=b[0]:
            return mix(a[1],b[1],smooth(ratio(u,a[0],b[0])))
    return rows[-1][1]


def plate_x(path,y,x0):
    """Lateral offset of the endplate at station y."""
    rows=sorted(path)
    if y<=rows[0][0]: return x0+rows[0][1]
    for a,b in zip(rows,rows[1:]):
        if y<=b[0]:
            return x0+mix(a[1],b[1],ratio(y,a[0],b[0]))
    return x0+rows[-1][1]


def front(d):
    w=d.spec['frontWing']
    wing=d.part('front_wing',(0,d.wingY-w['centre'][1]-.08,w['centre'][2]+.02))
    plates={s:d.part('front_wing_ep_'+('l' if s<0 else 'r'),(s*d.wingF*.5,d.wingY-w['centre'][1]-.2,w['centre'][2]+.06),wing) for s in SIDES}
    leaves={}
    if d.active:
        for s in SIDES:
            leaves[s]=None
    for v in 'abc':
        front_variant(d,v,wing,plates,leaves)


def front_variant(d,v,wing,plates,leaves):
    w=d.spec['frontWing']
    spec=w[v]
    xc,yc,zc,cc,hc=front_centre(d)
    part=d.part('p_frontWing_'+v,tuple(wing.centre),wing)
    foot=spec.get('foot',w.get('foot',[0,0]))
    X=d.wingF*.5-foot[0]-.007
    plate=[(yc+q[0],q[1],q[2],q[3]) for q in spec['plate']]
    tip=lambda y:plate_x([q[:2] for q in plate],y,X)-.002
    n=d.level(26,13,6)
    us=samples(n)
    sweep,power=spec.get('sweep',w['sweep'])
    def main_at(u):
        c=curve(spec['chord'],u)*cc
        return yc-sweep*u**power, zc+curve(spec['height'],u), c, hc*curve(spec.get('rise',[[0,1],[1,1]]),u)
    right=[]
    for u in us:
        y,z,c,h=main_at(u)
        right.append((mix(xc,tip(y),u),y,z,c,h))
    middle=[(-xc*.5,yc,zc,cc,hc),(0,yc,zc,cc,hc),(xc*.5,yc,zc,cc,hc)]
    cols=[(-x,y,z,c,h) for x,y,z,c,h in reversed(right)]+middle+right
    section(part,cols,'paint',t=MAIN[0],camber=MAIN[1])
    inner=spec.get('inner',w['inner'])
    stack=spec['flaps']
    for s in SIDES:
        prev=None
        for k,f in enumerate(stack):
            inn=f.get('inner',inner)
            blade=[]
            for u in samples(d.level(22,11,5)):
                # Same span fraction as the element ahead, so the slot stays even.
                if prev is None:
                    ux=max(0.,ratio(mix(inn,X,u),xc,X))
                    y0,z0,c0,h0=main_at(ux) if mix(inn,X,u)>=xc else (yc,zc,cc,hc)
                else:
                    y0,z0,c0,h0=read(prev,mix(inn,X,u))
                c=curve(f['chord'],u); h=curve(f['rise'],u)
                y=y0-c0+f.get('over',.016)
                z=z0+h0+f.get('gap',.011)+.006*u*0
                x=mix(inn,tip(y),u)
                blade.append((s*x,y,z,c,h))
            moving=d.active and k==len(stack)-1
            target=part
            if moving:
                target=flap_panel(d,v,s,wing,leaves,blade,prev)
            section(target,blade,'paint',t=FLAP[0],camber=FLAP[1],fwd=s<0)
            prev=[(abs(x),y,z,c,h) for x,y,z,c,h in blade]
        if d.lod<2:
            # Brackets that carry the flaps on the mainplane.
            for u in w.get('brackets',[.3,.68]):
                if not stack: break
                y,z,c,h=main_at(u)
                x=mix(xc,X,u)
                if x<stack[0].get('inner',inner): continue
                y2,z2,c2,h2=read(prev,x)
                poly=[(y-c*.80,z+h*.75),(y-c*.86,z+h+.016),(y2-c2*.30,z2+h2*.4+.007),(y2-c2*.42,z2+h2*.4),(y-c*.97,z+h*.9)]
                for g in SIDES: cap(part,'carbon',[(s*(x+g*.0018),a,b) for a,b in poly],(s*g,0,0))
        q=spec.get('cascade')
        if q and d.lod<2:
            x0,dz,dy,c,h=q
            row=[]
            for u in samples(d.level(8,5,2)):
                x=mix(x0,X-.002,u)
                row.append((s*x,yc+dy-.05*u,zc+dz,c,h))
            section(part,row,'paint',t=.07,camber=.04,fwd=s<0)
            fence(part,'paint',[(s*x0,yc+dy+.005,zc+dz-.05,zc+dz+.012),(s*x0,yc+dy-c*.5,zc+dz-.075,zc+dz+h*.6+.01),(s*x0,yc+dy-c-.004,zc+dz-.06,zc+dz+h+.012)],.005)
        # Endplate, with its own hinge node: a light touch takes it off.
        ep=d.part(f'p_frontWing_{v}_ep_{"l" if s<0 else "r"}',tuple(plates[s].centre),plates[s])
        path=[(s*(X+dx),y,a,b) for y,dx,a,b in (spline(sorted(plate),d.level(4,2,1)))]
        fence(ep,'paint',path,.0115)
        if foot[0]:
            y0,y1=max(q[0] for q in plate)-foot[1],min(q[0] for q in plate)+.01
            zf=min(q[2] for q in plate)
            m=foot[0]
            rows=[]
            for t in samples(d.level(8,5,2)):
                f=min(1.,(.15+t*3.4))*min(1.,.45+(1-t)*4)
                y=mix(y0,y1,t)
                rows.append([(s*(X-.004),y,zf+.001),(s*(X-.004),y,zf+.009),(s*(X+m*f),y,zf+.009+.006*t),(s*(X+m*f),y,zf+.004+.006*t),(s*(X-.004),y,zf+.001)])
            hull(ep,'carbon',rows,wrap=True)
            cap(ep,'carbon',rows[0][:-1],(0,1,0)); cap(ep,'carbon',rows[-1][:-1],(0,-1,0))
        for y,dx,a,b in spec.get('fins',[]):
            if d.lod<2:
                fence(ep,'carbon',[(s*(X+.004),yc+y,a,b),(s*(X+dx*.6),yc+y-.05,a+.004,b+.004),(s*(X+dx),yc+y-.12,a+.01,b+.01)],.004)


def read(rows,x):
    rows=sorted(rows)
    v=np.array(rows)
    return tuple(float(np.interp(x,v[:,0],v[:,k])) for k in range(1,5))


def flap_panel(d,v,s,wing,leaves,blade,lower):
    from hinges import forward_travel, inclined_axis
    side='l' if s<0 else 'r'
    if leaves[s] is None:
        # One bearing line for the three designs: the first one fixes it.
        centre,axis,bearings=inclined_axis(blade[0],blade[-1])
        pivot=d.part('front_flap_'+side,centre,wing)
        leaves[s]=(pivot,axis,bearings)
        d.mounts.setdefault('front',[]).append({'node':pivot.name,'axis':'x','hinge':axis,'sign':1,'angleRad':.2})
    pivot,axis,bearings=leaves[s]
    low=[(s*x,y,z,c,h) for x,y,z,c,h in lower]
    angle,travel=forward_travel(sorted(low),blade,FLAP,bearings,.17)
    row=next(m for m in d.mounts['front'] if m['node']==pivot.name)
    row['angleRad']=min(row['angleRad'],angle)
    d.slots[f'front_{v}_{side}']=travel
    return d.part(f'p_frontWing_{v}_flap_{side}',tuple(pivot.centre),pivot)


# --- rear ----------------------------------------------------------------------------------------------------------

def rolled(part,mat,under,stations,t,camber,s,cap0=True):
    """Foil swept along a bent path: [x, z, tilt, leading y, chord, rise]. Tilt 0 lies flat, pi/2 hangs as an endplate."""
    d=part.build
    n=d.level(12,8,5)
    fs=[.5-.5*cos(a) for a in arc(n,0,pi)]
    def at(q,f,sign):
        x,z,tilt,y,c,h=q
        thick=foil_thickness(f,t)*min(1.,.3/c)
        off=h*f+c*(sign*thick-4*camber*f*(1-f)*cos(tilt)**2)
        return (s*(x+sin(tilt)*off),y-c*f,z+cos(tilt)*off)
    up=[[at(q,f,1) for q in stations] for f in fs]
    low=[[at(q,f,-1) for q in stations] for f in fs]
    part.grid(mat,up,flip=s>0)
    part.grid(under,low,flip=s<0)
    part.grid('raw',[low[0],up[0]],flip=s>0)
    part.grid('raw',[low[-1],up[-1]],flip=s<0)
    for k in ((0,-1) if cap0 else (-1,)):
        ring=[r[k] for r in up]+[r[k] for r in reversed(low)]
        cap(part,'raw',ring,(s*(-1 if k==0 else 0),0,0 if k==0 else -1))


def skins(col,t,camber):
    """Lower face, middle and upper face of a foil column [leading y, z, chord, rise] at station y."""
    y0,z0,c,h=col
    def at(y):
        f=sat((y0-y)/c)
        m=z0+h*f-4*c*camber*f*(1-f)
        k=c*foil_thickness(f,t)
        return m-k,m,m+k
    return at


def seated(path,col,skin):
    """A stay on its mainplane. Short paths end inside the foil. Longer ones are swan necks: they pass in front of the
    leading edge and come down on the upper face."""
    if len(path)<4:
        y,_,w=path[-1]
        return [*path[:-1],[y,skin(y)[1],w]]
    y0,z0,c,_=col
    first,second=path[:2]
    top=max(skin(y0-c*f)[2] for f in (.02,.06,.1,.15))
    y1,y2=y0-c*.22,y0-c*.40
    return [first,[second[0],min(second[1],z0-.15),second[2]],[y0+.046,z0-.012,.056],[y0+.004,top+.034,.050],
            [y1,max(top,skin(y1)[2])+.027,.040],[y2,skin(y2)[2]-.001,.026]]


def ribbon(part,mat,x,path,thick,skin=None):
    """Stay in a vertical plane: [y, z, width] stations. `skin`: the foil it holds, which hides its end."""
    rows=spline_yz(path,part.build.level(5,3,1))
    front,back=[],[]
    for i,(y,z,w) in enumerate(rows):
        a,b=rows[max(0,i-1)],rows[min(len(rows)-1,i+1)]
        dy,dz=b[0]-a[0],b[1]-a[1]
        m=hypot(dy,dz) or 1
        front.append((y+dz/m*w*.5,z-dy/m*w*.5)); back.append((y-dz/m*w*.5,z+dy/m*w*.5))
    if skin:
        # The end follows the foil's own middle, at the depth of each corner.
        for side in (front,back): side[-1]=(side[-1][0],skin(side[-1][0])[1])
        if len(path)<4:
            for side in (front,back): side[:]=[(y,min(z,skin(y)[1])) for y,z in side]
    for k in (-1,1):
        grid=[[(x+k*thick*.5,*a),(x+k*thick*.5,*b)] for a,b in zip(front,back)]
        q=np.cross(np.subtract(grid[0][1],grid[0][0]),np.subtract(grid[1][0],grid[0][0]))
        part.grid(mat,grid,flip=float(q[0])*k<0,smooth=False)
    loop=front+back[::-1]; loop.append(loop[0])
    c=np.mean(front+back,axis=0)
    rim=[[(x-thick*.5,*p) for p in loop],[(x+thick*.5,*p) for p in loop]]
    # A bent ribbon has no inside point: wind by the sense of its outline.
    area=sum(p[0]*q[1]-q[0]*p[1] for p,q in zip(loop,loop[1:]))
    part.grid(mat,rim,flip=area>0,smooth=False)


def spline_yz(path,n):
    from ownteam_body import spline_path
    return spline_path([tuple(q) for q in path],n)


def rear(d):
    w=d.spec['rearWing']
    movable=d.year>=2009
    y0,z0,c,h=w['main']
    fc,fh,gap,over=w['flap']
    yf,zf=y0-c+over,z0+h+gap
    frac=w.get('pivot',.95)
    # Bearing near the lip, on the camber line of the flap.
    pivot=(0,yf-fc*frac,zf+fh*frac-4*FLAP[1]*fc*frac*(1-frac))
    if movable:
        hinge=d.part('rear_flap',pivot)
        d.mounts['rear']={'node':'rear_flap','axis':'x','sign':1,'chordM':round(hypot(fc,fh),5),'pivotFraction':frac}
    angles=[]
    for v in 'abc':
        spec=w[v]
        part=d.part('p_rearWing_'+v)
        flap=d.part(f'p_rearWing_{v}_flap',pivot,hinge) if movable else part
        X=d.wingR*.5
        roll=spec.get('roll')
        inside=X-(roll if roll else 0)-.004
        n=d.level(24,12,6)
        spoon,lift=spec.get('spoon',0.),spec.get('lift',0.)
        def main_col(x):
            u=abs(x)/X
            # The trailing edge stays put for the slot; only the leading edge dips in the middle.
            dz=-spoon*(1-smooth(ratio(u,.25,.95)))+lift*smooth(ratio(u,.55,1.))
            return (y0-spec.get('sweepY',0.)*u*u,z0+dz,c-spec.get('sweepY',0.)*u*u,h-dz)
        xs=[mix(-inside,inside,t) for t in samples(2*n)]
        half=X-.012 if not roll else X-roll-.006
        def flap_col(x):
            u=abs(x)/X
            cut=spec.get('trim',0.)*smooth(ratio(u,.55,1.))+spec.get('notch',0.)*max(0.,1-(abs(x)/.055)**2)
            k=1-cut
            return (x,yf,zf,fc*k,fh*k)
        fx=sorted({round(q,5) for q in [mix(-half,half,t) for t in samples(2*n)]+([-.055,-.04,-.02,0,.02,.04,.055] if spec.get('notch') else [])})
        flaps=[flap_col(x) for x in fx]
        section(flap,flaps,'paint',under='paint',t=FLAP[0],camber=FLAP[1])
        # Gurney along the lip.
        if d.lod<2:
            for a,b in ((flaps[0],flaps[len(flaps)//2-(1 if spec.get('notch') else 0)]),(flaps[len(flaps)//2+(1 if spec.get('notch') else 0)],flaps[-1])):
                if not spec.get('trim') and not spec.get('notch'):
                    flap.slab('raw',[(a[0],a[1]-a[3]+.001,a[2]+a[4]-.002),(b[0],b[1]-b[3]+.001,b[2]+b[4]-.002),(b[0],b[1]-b[3]+.001,b[2]+b[4]+.012),(a[0],a[1]-a[3]+.001,a[2]+a[4]+.012)],(0,-.002,0),flip=True)
        section(part,[(x,*main_col(x)) for x in xs],'paint',under='paint',t=w.get('thick',.12),camber=.055)
        if movable and d.year>=2011:
            from hinges import calibrate
            lower=[(x,*main_col(x)) for x in xs if x>=-1e-9]
            upper=[q for q in flaps if q[0]>=-1e-9]
            active=(fc,fh) if d.active else None
            calibrate(d,lower,upper,(w.get('thick',.12),.055),FLAP,pivot,half-.01,active)
            angles.append(d.mounts['rear']['angleRad'])
            d.slots['rear_'+v]=d.slot
        if movable and d.lod<2:
            # Actuator pod on the centre of the box.
            ym,zm,cm,hm=main_col(0.)
            part.rod('carbon',(0,ym-cm*.45,zm+hm*.45+.010),(0,yf-fc*.25,zf+fh*.25+.004),.017,.009,steps=d.level(12,8,5))
        for s in SIDES:
            if roll:
                shoulders(d,part,spec,s,X,roll,(y0,z0,c,h),(yf,zf,fc,fh),main_col,flap_col)
            else:
                path=[(s*(X-.006+q[1]),q[0],q[2],q[3]) for q in spline(sorted(tuple(r) for r in spec['plate']),d.level(3,2,1))]
                fence(part,'paint',path,.011)
                if d.lod<2:
                    for y,za,zb in spec.get('slots',[]):
                        for g in SIDES:
                            part.slab('shadow',[(s*(X-.006+g*.0058),y+.03,za),(s*(X-.006+g*.0058),y+.036,za+.006),(s*(X-.006+g*.0058),y+.006,zb),(s*(X-.006+g*.0058),y,zb-.006)],(s*g*.0006,0,0),flip=s*g>0)
        for q in spec.get('lower',[]):
            y,z,cc,hh,hw=q
            section(part,[(mix(-hw,hw,t),y-.02*(2*t-1)**2,z+.03*(2*t-1)**2*w.get('beamCurve',0),cc,hh) for t in samples(d.level(16,9,4))],'paint',t=.09,camber=.05)
        for x,path,thick in spec['stays']:
            col=main_col(x)
            skin=skins(col,w.get('thick',.12),.055)
            for s in (SIDES if x else (1,)):
                ribbon(part,'carbon',s*x,seated(path,col,skin),thick,skin)
        if d.lod<2 and spec.get('lamp',d.year>=2019):
            for s in SIDES:
                if roll:
                    part.hose('brake',[(s*q[0],q[3]-q[4]-.002,q[1]) for q in d.wall[1:5]],.0055,steps=6)
                    continue
                rows=sorted(tuple(r) for r in spec['plate'])
                y=rows[0][0]-.002; z1,z2=mix(rows[0][2],rows[0][3],.92),mix(rows[0][2],rows[0][3],.55); x=X-.006
                part.hose('brake',[(s*x,y,z1),(s*x,y,(z1+z2)/2),(s*x,y,z2)],.006,steps=6)
    if angles:
        d.mounts['rear']['angleRad']=min(angles)


def shoulders(d,part,spec,s,X,r,main,flap,main_col,flap_col):
    """2022 box: both elements roll over into the endplate, which hangs to the beam wing."""
    y0,z0,c,h=main
    yf,zf,fc,fh=flap
    foot,lean,fwd=spec['hang']
    x1=X-r-.004
    st=[]
    y,z,cc,hh=main_col(x1)
    st.append((x1,z,0.,y,cc,hh))
    m=d.level(9,6,3)
    # Lateral edge follows a quarter turn, then a gently leaning wall.
    for i in range(1,m+1):
        a=i/m*pi/2
        st.append((x1+(r-.012)*sin(a),z-(r)*(1-cos(a)),a,y+.018*i/m,mix(cc,c*1.02,smooth(i/m)),hh*(1-smooth(i/m))))
    top=st[-1]
    for t in samples(d.level(8,5,2))[1:]:
        st.append((top[0]-lean*smooth(t),mix(top[1],foot,t),pi/2,top[3]+fwd*t,top[4]*(1-.16*smooth(t)),0.))
    rolled(part,'paint','paint',st,.075,.02,s,cap0=False)
    x2=X-r-.002
    fl=flap_col(x2)
    sh=[(x2,fl[2],0.,fl[1],fl[3],fl[4])]
    for i in range(1,m+1):
        a=i/m*pi/2
        q=smooth(i/m)
        sh.append((x2+(r-.012)*sin(a),mix(fl[2],fl[2]-r*.6,1-cos(a)),a,mix(fl[1],y0-c*.55,q),mix(fl[3],yf*0+(y0-c*.55)-(fl[1]-fl[3]),q),fl[4]*(1-q)))
    last=sh[-1]
    # The rear half of the same endplate, on the inner face of the front one: a single plate from outside.
    for t in samples(d.level(8,5,2))[1:]:
        sh.append((last[0]-.0035-lean*smooth(t),mix(last[1],foot,t),pi/2,last[3]+fwd*t,last[4]*(1-.10*smooth(t)),0.))
    d.wall=sh[m+1:]
    rolled(part,'paint','paint',sh,.075,.02,s)


def build(d):
    front(d)
    rear(d)
