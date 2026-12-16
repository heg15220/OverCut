"""Rear wishbones and gearbox shell for the 1998–2009 builds.

All mounts use the actual gearbox and upright geometry at rest. The invisible
inboard linkages are approximations. See research/links98/README.md.
"""
from math import cos, sin
from links98 import blade, intersections
from surface import arc, mix, ratio, signed, spline
from rear98 import profile


# Local hub planes, metres. Each row contains the front pickup distance,
# upper and lower inboard heights, trailing pivot, actuator and toe stations.
# Heights below are measured from ground. Offsets in plan start at XR.
def layout(d):
    if d.feature('pullrod-rear'):
        return (.305,.396,.231,-.045,.159,-.148)
    if d.feature('low-gearbox'):
        return (.272,.393,.181,-.048,.128,-.115)
    if d.year==2009:
        return (.328,.427,.227,-.035,.152,-.128)
    if 'outlet' in profile(d.id):
        return (.287,.413,.18,-.034,.115,-.112)
    if d.year<2002:
        return (.303,.424,.191,-.052,.128,-.113)
    if d.year<2004:
        return (.334,.44,.199,-.026,.146,-.111)
    if d.year<2006:
        return (.351,.451,.202,-.022,.135,-.108)
    if d.team in ('red-bull','toro-rosso'):
        return (.292,.421,.209,.013,.144,-.138)
    return (.323,.431,.198,-.013,.152,-.113)


def case(d,p):
    from flanks import tray_z
    ahead,high,_,behind,rocker,toe=layout(d)
    pull=d.feature('pullrod-rear')
    # Carry the front legs into a tapered bell housing. The waist near
    # the half shaft leaves space for the CV gaiter and the early pipes.
    crown=high+(.033 if pull else .054)
    waist=.113 if d.year>=2006 else .119
    stations=[(-.247,.079,.335),(-.222,.096,.361),(-.188,.106,.392),
              (toe,.115,.409),(behind,waist,high+.033),
              (.064,waist,high+.039),(rocker,.115,crown),
              (ahead-.058,.106,high+.026),(ahead+.036,.115,high+.021),
              (ahead+.079,.109,high-.018)]
    rows=[]
    for y,half,roof in spline(stations,d.level(4,2,1)):
        lo=max(.141,max(tray_z(d,x,y) for x in (0.,.041,.083,half))+.008)
        rows.append([(half*signed(sin(a),.58),y,mix(lo,roof,.5+.5*signed(cos(a),.534)))
                     for a in arc(d.level(24,16,12))])
    p.grid('raw',rows,wrap=True)
    p.poly('graphite',rows[0][:-1],True)
    p.poly('raw',rows[-1][:-1])
    d.guide['rearBox98']=rows
    if not d.lod:
        for index in (3,6,9,15,18,21):
            p.hose('raw',[r[index] for r in rows],.0025,steps=6)
        for i in (3,5,8):
            p.hose('graphite',rows[4*i][:-1],.003,steps=6,closed=True)


def seat(d,s,y,z):
    rows=d.guide['rearBox98']
    for a,b in zip(rows,rows[1:]):
        if not a[0][1]<=y<=b[0][1]:
            continue
        t=ratio(y,a[0][1],b[0][1])
        ring=[(mix(u[2],v[2],t),mix(u[0],v[0],t)) for u,v in zip(a,b)]
        z=max(min(ring)[0]+.024,min(max(ring)[0]-.028,z))
        return (s*(max(intersections(ring,z))-.008),y,z)
    raise ValueError(f'{d.id} transmission pickup outside casing at {y}')


def rear(d,p,s,inner,z):
    from mathutils import Vector
    ahead,high,low,behind,rocker,toe=layout(d)
    pull=d.feature('pullrod-rear')
    links={}
    top=(s*inner,.006,z+.103)
    # The rear branch passes behind the diffuser's vertical exit. Its
    # terminal sits further back than the leading leg at the upright.
    bottom=(s*inner,-.021,z-.082)
    shelf=d.floorZ+.001*profile(d.id)['diffuser'][2]
    lead=(s*inner,.005,max(z-.082,shelf+.017) if d.year<2009 else z-.082)
    def link(name,y,h,target,chord):
        origin=seat(d,s,y,h)
        rows=blade(d,p,origin,target,chord)
        links[name]=(origin,target,rows)
        if not d.lod:
            # Compact joint and external pin. Avoid separate draws or
            # touching the tread and turntable of the moving wheels.
            p.bulb('graphite',origin,(.022,.025,.014),10)
            pt=origin[0]+s*.02
            h=origin[2]
            p.rod('steel',(pt-.006*s,y,h),(pt+s*.006,y,h),.006,.0053,steps=7)
            if not name.endswith('1'):
                p.bulb('steel',target,(.015,.014,.014),8)
    link('lower0',min(-.046,behind-.014),low,bottom,.047)
    link('lower1',ahead-.026,low-.006,lead,.052)
    link('upper0',behind,high,top,.048)
    link('upper1',ahead,high-.015,top,.046)
    link('pull' if pull else 'push',rocker,low-.018 if pull else high+.016,
         (s*inner,.034,z+(.079 if pull else -.056)),.031)
    # The toe link is behind the axle, clear of the early side pipes.
    # A short toe arm on the upright carries the outboard joint.
    end=(s*inner,-.072,z+.018)
    link('toe',toe,z+.006,end,.029)
    pin=(s*inner,-.029,z+.014)
    p.rod('graphite',end,pin,.013,.019,steps=d.level(11,7,5))
    d.guide.setdefault('rearToe98',{})[s]=pin
    d.guide.setdefault('rearLinks98',{})[s]=links
    if not d.lod:
        line=[tuple(r[len(r)//2]) for r in links['lower0'][2]]
        p.hose('rubber',line,.0024,6)
        for i in (1,4):
            q=Vector(line[i])
            axis=(Vector(bottom)-Vector(links['lower0'][0])).normalized()*.0045
            p.rod('tape',q-axis,q+axis,.0034,steps=6)
