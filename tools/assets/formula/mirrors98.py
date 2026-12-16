"""Period rear-view mirrors in the same frame as the FIA cockpit template.

The visible opening and the shroud are two separate shapes. Entries are in
millimetres in research/links98/mirrors.json. The optical axis bisects rays
to the eye and to the lane beside the car. Only the material is reflective
in the game. There is no second renderer or camera in this module.
"""
from functools import lru_cache
from math import cos, sin, pi
from design import HERE, FIGURE, load


@lru_cache(maxsize=1)
def _sheets():
    return load(HERE/'research'/'links98'/'mirrors.json')


def settings(key):
    return _sheets()[key]


def artwork(b,d,c):
    from paint.v10.marks import BLACK, WHITE, elf, letter, vodafone
    spec=settings(d.id)
    ink=spec['print']
    colour=spec.get('color','mirror')
    b.aspect=(spec['glass'][0]+14)/(spec['glass'][1]+12)
    if isinstance(colour,list):
        if ink!='emc':
            raise ValueError(f'{d.id} unexpected split emblem')
        # The TF104 carried red and white shrouds on opposite sides.
        b.clear(c[colour[0]])
        b.rect(.5,0,1,1,c[colour[1]])
        for x,t in ((.25,WHITE),(.75,BLACK)):
            letter(b,'EMC²',x,.51,.352,.53,'serif',t)
        return True
    b.clear(c[colour])
    if ink=='elf':
        elf(b,.5,.5,.598,.64,WHITE,False)
    elif ink=='lubrax':
        letter(b,'LUBRAX',.5,.51,.739,.431,'fast',BLACK)
    elif ink=='vodafone':
        vodafone(b,.506,.502,.338,.855,WHITE,False,c[colour])
    elif ink=='emc':
        letter(b,'EMC²',.5,.51,.697,.53,'serif',BLACK if colour=='white' else WHITE)
    elif ink=='petrobras':
        letter(b,'PETROBRAS',.5,.5,.835,.318,'fast',WHITE)
    elif ink=='rauch':
        from paint.v10.milton import rauch
        rauch(b,.501,.494,.747,.708)
    elif ink=='spyker':
        letter(b,'Spyker',.5,.51,.624,.49,'fast',WHITE)
    elif ink=='aigo':
        letter(b,'aigo',.5,.49,.695,.659,'bold',BLACK)
    else:
        raise ValueError(f'{d.id} unknown shroud artwork {ink}')
    return True


def eye(d):
    from mathutils import Vector
    # As in the halo fit, the line of sight crosses the clear visor.
    # The resting helmet height is measured from the cockpit rim. The
    # provisional wheel-to-head Z offset no longer applies after seating.
    return Vector((0.,d.headY-FIGURE['headFromEye'][0],d.headZ+.014))


def point_on_tub(d,s,y,z):
    from surface import mix, ratio
    rows=d.guide['mirrorTub'][s]
    for a,b in zip(rows,rows[1:]):
        if not a[0][1]<=y<=b[0][1]:
            continue
        t=ratio(y,a[0][1],b[0][1])
        edge=[(s*mix(u[0],v[0],t),mix(u[2],v[2],t)) for u,v in zip(a,b)]
        z=min(z,max(h for x,h in edge)-.024)
        x=max(mix(i,j,ratio(z,l,r)) for (i,l),(j,r) in zip(edge,edge[1:]) if r<=z<=l)
        return (s*(x-.008),y,z)
    raise ValueError(f'{d.id} mirror anchor outside tub')


def casing(d,p,s,spec):
    from mathutils import Vector
    from surface import arc
    w,h,r=(v*.001 for v in spec['glass'])
    depth,shift,rise=(v*.001 for v in spec['casing'])
    y0,z0=(v*.001 for v in spec['move'])
    f=d.form
    origin=Vector((s*f['mirrorX'],d.headY+f['mirrorY']+y0-.019,d.coaming+f['mirrorZ']+z0))
    lane,level=spec.get('aim',(2550,790))
    target=Vector((s*lane*.001,d.headY-9.,level*.001))
    sight=(eye(d)-origin).normalized()
    normal=(sight+(target-origin).normalized()).normalized()
    across=Vector((-normal.y,normal.x,0.)).normalized()
    up=normal.cross(across)
    def frame(x,z,fore):
        return origin+across*x+up*z-normal*fore
    colour=spec.get('color','mirror')
    split=isinstance(colour,list)
    coat=d.finish.side(colour[int(s<0)] if split else colour,s)
    W,H=w+.014,h+.012
    steps=d.level(6,3,2)
    def ring(dep,width,height,radius,u=0.,v=0.):
        # Constant-radius bends on a flat mirror with a separate radiused
        # shell. A scaled superellipse eats the corners of the glass.
        q=min(radius,.486*min(width,height))
        out=[]
        for j,(sx,sz) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
            for a in arc(steps,j*pi/2,(j+1)*pi/2):
                out.append(frame(u+sx*(.5*width-q)+q*cos(a),
                                 v+sz*(.5*height-q)+q*sin(a),dep))
        return out+out[:1]
    frame_depth=depth-.0038
    sections=(
        (1.,.207,.139,.014),(.969,.461,.353,.016),(.887,.684,.607,.021),
        (.743,.854,.804,.024),(.581,.954,.951,.021),(.382,1.,1.,.016),
        (.165,1.,1.,.014),(.039,.993,.985,.013))
    if d.lod==1:
        sections=[sections[i] for i in (0,2,3,5,7)]
    if d.lod==2:
        sections=[sections[i] for i in (0,3,5,7)]
    rows=[]
    for z,a,b,radius in sections:
        t=max(0.,(z-.382)/.618)**1.43
        rows.append(ring(z*frame_depth,W*a,H*b,radius,s*shift*t,rise*t))
    lip=ring(-.0029,w+.006,h+.006,r+.003)
    rows.append(lip)
    first=len(p.pts)
    if 'print' in spec or 'mirrorStamp' in f or d.id=='2009-red-bull-rb5':
        patch='@number' if d.id=='2009-red-bull-rb5' else '@mirror'
        tag,cx,cy,du,dv=f.get('mirrorStamp',(patch,.5,.5,1.,1.))
        label=d.finish.side(tag,s)
        if label.endswith('L'):
            cx=1-cx
        if split:
            cx=.75 if s<0 else .25
            du=.482
        if not (du>0 and dv>0 and du/2<=cx<=1-du/2 and dv/2<=cy<=1-dv/2):
            raise ValueError(f'{d.id} mirror artwork outside {label}')
        def uv(pt,u,v):
            at=pt-origin
            return cx-du*at.dot(across)/W,1-cy+dv*at.dot(up)/H
        # Keep the print continuous across the rounded face and stop
        # before the return, so it cannot reappear inverted at the seal.
        ridge=len(rows)-3
        p.grid(label,rows[:ridge+1],wrap=True,uv=uv)
        p.poly(label,rows[0][:-1],True,[uv(q,0,0) for q in rows[0][:-1]])
        p.sm[-1]=True
        p.grid(coat,rows[ridge:],wrap=True)
        p.continuous(first)
    else:
        p.grid(coat,rows,wrap=True)
        p.poly(coat,rows[0][:-1],True)
    p.grid('rubber',[lip,ring(-.0038,w+.0018,h+.0018,r+.0009),
                     ring(-.0008,w,h,r),ring(.002,w-.003,h-.003,r-.0015)],wrap=True)
    glass=ring(0,w,h,r)
    p.poly('glass',glass[:-1])
    if not d.lod:
        for j in (-1,1):
            q=frame(j*(.5*w+.0037),0,-.002)
            p.rod('graphite',q,q+.0014*normal,.0014,.0012,steps=6)
    return dict(pose=frame,glass=glass[:-1],eye=origin,normal=normal,across=across,
                up=up,target=target,coat=coat,seal=lip[:-1])


def stay(d,p,s,m,spec):
    from mathutils import Vector
    from surface import samples
    kind,dy,drop,inset,chord,finish=spec['stay']
    coat=m['coat'] if finish=='mirror' else d.finish.side(finish,s)
    end=m['pose'](-s*inset*.001,-.017 if kind!='i' else -.008,.018)
    if kind=='v':
        start=Vector(d.guide['mirrorVane'][s])
    else:
        y=m['eye'].y+.019+dy*.001
        start=Vector(point_on_tub(d,s,y,d.coaming-.001*drop))
    bend={'k':(.68,.21,-.014),'r':(.52,.12,.021),'u':(.91,.03,-.004),
          'v':(.28,.65,.012),'i':(.32,.68,.009)}[kind]
    a,b,c=bend
    control=Vector((start.x+a*(end.x-start.x),.5*(start.y+end.y)+c,
                    start.z+b*(end.z-start.z)))
    cuts=samples(d.level(10,6,3))
    spine=[start*(1.-t)**2+control*(2.*t*(1.-t))+end*t*t for t in cuts]
    radii=[.0005*chord*(.864+.34*abs(2*t-1.)**3) for t in cuts]
    p.hose(coat,spine,radii,steps=d.level(12,8,6),hint=(0.,1.,0.),oval=.43 if kind!='v' else .38)
    if d.lod<2:
        p.bulb(coat,end.lerp(start,.06),(.010,.012,.014),steps=d.level(10,6,6))
    if not d.lod and kind!='v':
        # The shell-side gasket is coaxial with the foot of the stalk.
        p.rod('rubber',start,start.lerp(spine[2],.54),chord*.00072,chord*.000571,
              hint=(0.,1.,0.),oval=.52,steps=14)
    return start,end


def mirrors(d):
    from surface import SIDES
    p=d.part('Mirrors')
    spec=settings(d.id)
    for s in SIDES:
        begin=len(p.faces)
        m=casing(d,p,s,spec)
        m['body']=begin,len(p.faces)
        m['root'],m['head']=stay(d,p,s,m,spec)
        m['end']=len(p.faces)
        d.guide.setdefault('mirrors98',{})[s]=m
