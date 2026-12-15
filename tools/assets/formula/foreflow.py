"""Visible forebody detail from XF forward, 2022–26.

Dimensions of the controlling rings are in forms/<year>.json. Terminal
sections, lateral cameras and interfaces to the aerodynamic profiles use
the same datums. No Blender dependency in the section evaluator.
"""
from functools import lru_cache
from math import asin, copysign, cos, pi, sin
from design import HERE, load
from forebody import crown, ring_at, signed


@lru_cache(maxsize=5)
def _season(year):
    return load(HERE/'research'/'foreflow'/f'{year}.json')


def profile(key):
    return _season(int(key[:4]))[key]


def easing(t):
    t=min(1.,max(0.,t))
    return t*t*(3.-2.*t)


def station(d,row,a):
    """The upper and lower fillets can have different curvature.

    Preserve both extremities and the two lateral tangencies. At the
    scuttle and over the minimum cell profile the original rings are
    unchanged, including their tangent. The ridge moves vertically
    towards the chin when the side of the nose rolls under the car.
    """
    y,w,b,t,k=row
    f=easing((y-d.wb-.15)/.494)
    if f<=0:
        return crown(row,a)
    upper,lower,cap,keel,shift=profile(d.id)['cheek']
    u=easing((.27-(d.tip[0]-y))/.265)
    v=cos(a)
    k+=f*((upper if v>=0 else lower)+(.068+cap-(upper if v>=0 else lower))*u-k)
    # Keep an orthogonal tangent at each shoulder. The max breadth is
    # at a different height to the middle of the section on most cars.
    x=w*signed(sin(a),k)
    centre=.5*(b+t)+shift*.001*f*(1-.83*u)*min(1.,(t-b)/.041)
    z=centre+signed(v,k)*((t-centre) if v>=0 else (centre-b))
    if v<0:
        q=(x/w)**2
        z+=.001*keel*(q*(1-q)*4.)*f*(1-u)*.74
    return x,y,z


def surface_height(d,x,y,top=False):
    """Underside of the *same* transverse section used by the nose mesh."""
    row=ring_at(d,y)
    y,w,b,t,k=row
    f=easing((y-d.wb-.15)/.494)
    upper,lower,cap,_,_=profile(d.id)['cheek']
    u=easing((.27-(d.tip[0]-y))/.265)
    k+=f*((upper if top else lower)+(.068+cap-(upper if top else lower))*u-k)
    a=asin(min(1.,abs(x)/w)**(1/k))
    return station(d,row,a if top else pi-a)[2]


def close(d,rows):
    """Continuous tangent between the impact structure and the rolled lip.

    The small final arc is parameterised by angle. A polynomial in axial
    distance alone has a finite slope at the end and leaves a flat button.
    At the start we inherit the real taper of the last shoulder. At the end
    we either run into the duct surround or converge to a tiny cap.
    """
    width,height,_=profile(d.id)['cooler']
    y,w,b,t,last=rows[-1]
    a=d.guide['noseKnots'][-1][0]
    depth=.011
    start=next(i for i,st in enumerate(rows) if abs(st[0]-a+depth)<1e-6)
    y0,w0,b0,t0,k0=rows[start]
    y1,w1,b1,t1,_=rows[start-1]
    collar=.0023 if width else 0.
    reach=depth-collar
    axis=(t+b)*.5
    rim=.0045 if width else 0.
    target=(width*.0005+rim,axis-height*.0005-rim,axis+height*.0005+rim)
    out=rows[:start+1]
    steps=d.level(10,6,4)
    for i in range(1,steps+1):
        angle=pi*.5*i/(steps+(0 if width else .5))
        s,c=sin(angle),cos(angle)
        ring=[]
        for p,q,r in zip((w1,b1,t1),(w0,b0,t0),target):
            tangent=(q-p)/(y0-y1)*reach
            tangent=copysign(min(abs(tangent),abs(q-r)*.797),tangent)
            ring.append(r+(q-r+tangent*s)*c)
        out.append((y0+reach*s,*ring,k0+(last-k0)*s))
    return out


def cooler(d,p,outer,angles):
    """Roll the painted skin into the throat, with a proper recessed grille."""
    width,height,bars=profile(d.id)['cooler']
    tip=d.tip[0]
    cx=(d.guide['nose'][-1][2]+d.guide['nose'][-1][3])*.5
    rx=width*.0005
    rz=height*.0005
    exponent=.58 if bars else .81
    def rim(add,y):
        return [((rx+add)*signed(sin(a),exponent),tip+y,cx+(rz+add)*signed(cos(a),exponent)) for a in angles]
    lip=rim(.0022,-.00015)
    port=rim(0.,-.0012)
    depth=rim(-.0009,-.024)
    bevel=[(a*.55+b*.45,tip,c*.55+e*.45) for (a,_,c),(b,_,e) in zip(outer,lip)]
    # Skin loops here run clockwise in the XZ plane (viewed along +Y).
    skin=len(p.pts)
    p.grid('nose' if d.team=='mercedes' and d.year==2022 else 'carbon',
           [row+[row[0]] for row in (outer,bevel,lip)],wrap=True)
    p.continuous(skin)
    p.grid('alloy' if d.team=='alpine' and d.year==2022 else 'graphite',
           [row+[row[0]] for row in (lip,port)],wrap=True)
    p.grid('weave',[row+[row[0]] for row in (port,depth)],wrap=True,
           shade=lambda p,u,v:.42-.38*v)
    p.poly('shadow',depth,ao=.08)
    if d.lod==2:
        return
    for j in range(bars):
        r=-1.+(j+1)*2/(bars+1)
        h=rz*(1-abs(r)**(2/exponent))**(.5*exponent)
        at=(rx*r,tip-.003,cx)
        p.box('alloy' if d.year==2022 else 'graphite',at,(.0014,.003,2*h+.001),.00042)


def cameras(d,p):
    """A pair of wing-shaped mounts at the nose root, two bracket returns
    and a lens recessed into the forward face. Front axle +150..450 mm,
    driven by the camera envelope, not by an offset from the distal cap.
    """
    from surface import arc, samples
    dist,reach,z,tilt=profile(d.id)['cameras']
    y=d.wb+dist*.001
    w=ring_at(d,y)[1]
    height=d.floorZ+.001*z
    for s in (-1,1):
        cx=w+.001*reach
        rows=[]
        for u in samples(d.level(10,6,3)):
            # Flattened, swept blade that carries the camera pod.
            x=w-.021+u*(cx-w+.014)
            axis=y-.013*(1-u)**2
            chord=.063+.038*(1-u)**2
            middle=height-.001*tilt*(1-u)-.006
            depth=.004+.008*(1-u)**3
            row=[]
            for a in arc(d.level(14,10,6),0.,2*pi):
                row.append((s*x,axis+.5*chord*cos(a),middle+depth*sin(a)*(1.+.42*cos(a))))
            rows.append(row)
        p.grid('carbon',rows,wrap=True,flip=s<0)
        # Chamfered pod. The curved aft face tapers around the socket.
        rows=[]
        for a,wid,h in ((-.058,.006,.007),(-.052,.015,.013),(-.033,.021,.017),
                        (.033,.022,.017),(.046,.021,.016),(.049,.018,.014)):
            row=[(s*cx+wid*signed(sin(t),.51),y+a,height+h*signed(cos(t),.53))
                 for t in arc(d.level(16,10,8),0.,2*pi)]
            rows.append(row)
        p.grid('carbon',rows,wrap=True)
        p.poly('graphite',rows[0][:-1],flip=True)
        p.poly('black',rows[-1][:-1])
        if d.lod<2:
            for a,b,r,shade in ((.048,.050,.0118,'graphite'),(.049,.051,.009,'raw'),(.050,.0516,.0065,'glass')):
                p.rod(shade,(s*cx,y+a,height),(s*cx,y+b,height),r,steps=d.level(16,8,6))
            for a in (-.023,.024):
                p.rod('alloy',(s*(cx+.020),y+a,height),(s*(cx+.023),y+a,height),.0023,steps=6)
