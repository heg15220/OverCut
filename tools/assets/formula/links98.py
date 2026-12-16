"""Front pickups and link sections for the 93 historical single-seaters.

Values in pickups.json are visual fits, in mm. Positive Y points forward,
front stations are relative to the front axle. Vertical dimensions here
are from the ground in the game's static pose. No link moves an axle,
wheel, cockpit, damper simulation or tyre.
"""
from functools import lru_cache
from math import cos, sin, pi
from design import HERE, load


@lru_cache(maxsize=1)
def _specs():
    return load(HERE/'research'/'links98'/'pickups.json')


def settings(key):
    return _specs()[key]


def structure(d):
    if d.id=='2000-sauber-c19':
        return 'tabs'
    if d.id=='2005-toyota-tf105b':
        return 'hybrid'
    for mode in ('triple','v','twin','zero','single'):
        if d.feature(mode+'-keel'):
            return mode
    return 'single'


def section_at(d,y):
    # The body flattens near XF and is squarer on the underside. A single
    # ellipse approximation put several top links outside the actual skin.
    from surface import mix,ratio
    rings=d.guide['noseSkin']
    for l,r in zip(rings,rings[1:]):
        if l[0][1]<=y<=r[0][1]:
            t=ratio(y,l[0][1],r[0][1])
            return [(mix(a,x,t),mix(c,z,t)) for (a,_,c),(x,_,z) in zip(l,r)]
    raise ValueError(f'{d.id} front axle outside nose at {y-d.wb:.4f}')


def intersections(path,v):
    """Ordinates at a transverse plane. Horizontal edges count only once."""
    for (a,x),(b,y) in zip(path,path[1:]+path[:1]):
        if min(a,b)<=v<max(a,b):
            yield x+(v-a)*(y-x)/(b-a)


def outside(d,y,h):
    ring=section_at(d,y)
    z=[z for _,z in ring]
    height=min(max(z)-.034,max(min(z)+.032,h))
    width=max(intersections([(v,x) for x,v in ring],height))
    return width,height


def keel(d,p,s,aft,fore,level,style,tone):
    """Return the lower wishbone eyes. The root is buried into the true
    belly even on the short twin fins under the 2004 McLaren.
    """
    from surface import mix,smooth,ratio
    if style=='zero':
        return None
    pair=style in ('twin','triple','tabs')
    vee=style=='v'
    middle=not (pair or vee)
    span=d.form.get('keelX',.135) if pair else .012 if vee else .0
    front=.015 if style=='triple' else span
    if not middle or s>0:
        lengths=[(aft-.039,aft+.056),(fore-.066,fore+.032)] if style=='tabs' else [(aft-.036,fore+.037)]
        for lo,hi in lengths:
            rows=[]
            cuts=sorted({lo,lo+.014,hi-.019,hi}|{u for u in (aft,fore) if lo<u<hi}
                        |{mix(lo,hi,t) for t in ((.14,.36,.484,.638,.813) if d.lod==0 else (.24,.65))})
            for y in cuts:
                t=ratio(y,aft,fore)
                v=smooth((t-.404)/.562)
                u=mix(span,front,v)
                side=section_at(d,y)
                root=0.
                if not middle:
                    root=min(.121 if vee else u,max(x for x,z in side)-.027)
                    if vee:
                        root*=1.-.231*smooth(t)
                reach=.022 if middle else .012
                if style=='hybrid':
                    reach=.046
                # A forged web tapers fore and aft. The V legs remain
                # apart at the tub and join at a common lower swivel.
                k=.67+.33*min(smooth((y-lo)/.047),smooth((hi-y)/.046))
                w=reach*k
                base=level-.016+(1.-k)*.036
                def top(x):
                    return min(intersections(side,x))+.014
                high=max(top(root+w),top(root-w),base+.036)
                path=[(root-w,high),(u-w,base+(.032 if vee else .022)),(u-w*.83,base+.008),
                      (u-w*.51,base+.001),(u+.35*w,base),(u+w*.91,base+.006),
                      (u+w,base+(.03 if vee else .018)),(root+w,high)]
                rows.append([(s*x,y,z) for x,z in path+[path[0]]])
            p.grid(tone,rows,wrap=True,flip=s>0,tile=(4,4))
            p.poly(tone,rows[0][:-1],flip=s<0)
            p.poly(tone,rows[-1][:-1],flip=s>0)
            d.guide.setdefault('keels98',[]).append(rows)
            if not d.lod and style=='twin':
                p.hose('raw',[r[3] for r in rows],.0018,steps=5)
        if style=='triple':
            p.rod('weave',(s*span,aft+.16,level+.021),(s*front,fore-.01,level+.007),
                  .019,.022,oval=.41,steps=d.level(12,9,6))
    if style=='hybrid':
        # The TF105B still carried a hollow keel below the pedal box, but
        # the wishbones had moved to separate mounts on the tub.
        return None
    # Keep the whole end of the pin seated, including the outermost LOD
    # where there is no separate barrel. The forward edge is radiused.
    pin=.014 if middle else .003 if vee else .005
    return ((s*(span+pin),aft,level+.009),(s*(front+pin),fore,level-.002))


def blade(d,p,start,end,chord,tone='carbon',inscription=False):
    """Swept airfoil with a rounded leading edge and a narrow trailing edge."""
    from mathutils import Vector
    from surface import arc
    u=Vector(start)
    v=Vector(end)
    axis=(v-u).normalized()
    s=1 if axis.x>0 else -1
    breadth=Vector((-s*axis.y,s*axis.x,0.)).normalized()
    normal=s*axis.cross(breadth)
    cuts=(((0.,.733),(.065,.961),(.27,1.),(.747,.888),(.929,.799),(1.,.62)),
           ((0.,.868),(.225,1.),(.87,.86),(1.,.63)),
           ((0.,1.),(1.,.782)))[d.lod]
    steps=d.level(16,10,6)
    def ring(u0,k,angles):
        centre=u.lerp(v,u0)
        c=.5*chord*k
        shape=[]
        for a in angles:
            t=cos(a)
            h=c*(.35+.098*t)*sin(a)
            shape.append(centre+breadth*(c*t)+normal*h)
        return shape
    first=len(p.pts)
    if inscription:
        n=steps//2
        head=[ring(t,k,arc(n,-.5*pi,.5*pi)) for t,k in cuts]
        tail=[ring(t,k,arc(n,.5*pi,1.5*pi)) for t,k in cuts]
        def uv(q,a,t):
            f=cuts[round(t*(len(cuts)-1))][0]
            return (1.-f if s>0 else f,.5-.5*cos(pi*a))
        p.grid('@floor',head,uv=uv,flip=s<0)
        p.grid(tone,tail,flip=s<0)
        p.continuous(first)
        rows=[a+b[1:] for a,b in zip(head,tail)]
    else:
        rows=[ring(t,k,arc(steps)) for t,k in cuts]
        p.grid(tone,rows,flip=s<0,wrap=True,tile=(2,6))
    p.poly('raw',rows[0][:-1],flip=s>0)
    p.poly('raw',rows[-1][:-1],flip=s<0)
    return rows


def front(d,p,s,inner,z):
    from mathutils import Vector
    spec=settings(d.id)
    back,fwd,top,face,bottom,act,rack,chord=[v*.001 for v in spec['points']]
    y=d.wb
    style=structure(d)
    eye=keel(d,p,s,y-back,y+fwd,bottom,style,spec['keel'])
    links={}
    def mount(y,h):
        x,z=outside(d,y,h)
        return (s*(x-.0065),y,z)
    def link(name,start,end,w,coat='carbon',patch=False):
        section=blade(d,p,start,end,w,coat,patch)
        links[name]=(start,end,section)
        if d.lod<2:
            p.bulb('graphite',start,(.018,.024,.014),d.level(10,6,6))
            p.bulb('raw',end,(.019,.015,.013),d.level(10,6,6))
        if not d.lod:
            # At the skin, the insert and the small barrel bolt share
            # the root of the aerofoil. No floating washers in front view.
            x,y0,h=start
            p.rod('raw',(x-.009*s,y0,h),(x+.012*s,y0,h),.0145,.013,
                  hint=(0,0,1),oval=.91,steps=10)
            p.rod('steel',(x+.007*s,y0,h+.009),(x+.007*s,y0,h+.015),
                  .0047,.0042,steps=6)
    low=z-.082
    high=z+.103
    steering=z+min(.071,max(-.006,.48*(rack-z)))
    for upper in (False,True):
        width=chord if upper else chord*1.04
        code='upper' if upper else 'lower'
        target=(s*inner,y+(.006 if upper else -.006),high if upper else low)
        for j,station in enumerate((-back,fwd)):
            pick=y+station
            if upper:
                # The upper and lower triangles do not share a hinge axis.
                off=(.028 if d.year<2005 else .017) if j==0 else -.019
                root=mount(pick+off,top if j==0 else face)
            elif eye:
                root=eye[j]
            else:
                root=mount(pick,bottom+(.008 if j==0 else -.004))
            leading=upper and j==1
            color=spec.get('leading','carbon') if leading else 'carbon'
            link(code+str(j),root,target,width*(1. if j else .894),color,
                 leading and 'mark' in spec)
    pull=d.feature('pullrod-front')
    start=mount(y+act,bottom+.042 if pull else max(face,top)+.041)
    link('pull' if pull else 'push',start,(s*inner,y-.031,z+(.084 if pull else -.067)),
         .035 if pull else .039,d.form.get('linkTone','carbon'))
    # The steering tie terminates at the upright, just inboard of the
    # recessed duct. The short steering arm goes to the fixed carrier.
    arm=(s*inner,y+.072,steering)
    link('rack',mount(y+.095,rack),arm,.024,'graphite')
    joint=(s*inner,y+.027,steering-.012)
    d.guide.setdefault('steeringJoint98',{})[s]=joint
    p.rod('graphite',arm,joint,.012,.016,steps=d.level(10,7,5))
    if d.lod==0:
        # Sensor line clipped to the aft lower leg up to the upright.
        a,b,section=links['lower0']
        line=[tuple(pos) for pos in (row[len(row)//2] for row in section)]
        p.hose('rubber',line,.0024,6)
        for j in (1,4):
            q=Vector(line[j])
            delta=(Vector(b)-Vector(a)).normalized()*.0045
            p.rod('tape',q-delta,q+delta,.0035,steps=6)
    d.guide.setdefault('links98',{})[s]=links
