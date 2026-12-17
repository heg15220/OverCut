"""Visible hardware for 1976, 1986 and 1988-96. SRS §7.2, RF-3D-01/02/04/05/06.

Locations follow the evaluated skin. Positions of hidden pivots are estimates.
"""
from math import hypot, sin, cos, pi
from surface import mix, SIDES


def mirror_fit(d):
    # width, height, corner exponent, length multiplier and glass setback
    if d.year<=1982:
        if d.team in ('brabham','ligier','brm','fittipaldi','surtees'):
            return .104,.076,.94,1.26,.012
        return .112,.067,.71,1.14,.014
    if d.year<=1988:
        if d.team in ('mclaren','lotus','arrows','brabham'):
            return .131,.061,.55,.95,.016
        return .118,.065,.69,1.08,.014
    if d.team in ('ferrari','jordan','sauber','ligier'):
        return .127,.061,.72,1.13,.016
    if d.team in ('williams','benetton','tyrrell'):
        return .134,.056,.46,.91,.014
    if d.year>=1994:
        return .138,.059,.61,1.06,.018
    return .124,.064,.53,1.01,.013


def mount(d,p,s,x,y,z,coat,w,h):
    # Pick a point below the roll-over, on the outside of the actual tub.
    # A universal lug at x=248 mm floated above the early, lower coamings.
    rows=d.guide['mirrorTub'][s]
    row=min(rows,key=lambda a:abs(a[5][1]-y+.036))
    a,b,c=row[5]
    root=(a-s*.006,b,c-.005)
    end=(x-s*.237*w,y+.011,z-.358*h)
    length=abs(x-a)
    steel=d.year<=1982
    elbow=(mix(a,end[0],.46),mix(b,y,.47),mix(c,end[2],.37)-.012)
    path=[root,elbow,(mix(a,end[0],.91),y+.008,end[2]-.019),end]
    shaft='steel' if steel else 'carbon' if d.year>=1993 else coat
    p.hose(shaft,path,[.010,.007,.0065,.011] if steel else [.016,.011,.009,.014],
           steps=d.level(12,7,5),oval=1 if steel else .67)
    p.bulb('raw',root,(.018,.027,.017),d.level(12,8,6))
    p.bulb('graphite',end,(.015,.014,.014),d.level(12,8,6))
    if d.lod==0:
        for i in SIDES:
            p.rod('brushed',(a,b+.013*i,c-.006),(a+s*.009,b+.013*i,c-.004),.0035,steps=6)
        if length>.115:
            p.rod('graphite',root,elbow,.010,.008,steps=8,oval=.6)


def radiator(d,p,s,throat):
    # Clip each fin against the polygon of its own duct. The downstream
    # ring can have oblique lips and different depths on its two edges.
    ring=throat[-1]
    lo=min(q[2] for q in ring)
    hi=max(q[2] for q in ring)
    steps=max(5,int((hi-lo)/(.010 if not d.lod else .026)))
    for i in range(1,steps):
        h=mix(lo,hi,i/steps)
        hits=[]
        for a,b in zip(ring,ring[1:]+ring[:1]):
            if min(a[2],b[2])<=h<max(a[2],b[2]):
                t=(h-a[2])/(b[2]-a[2])
                hits.append(tuple(mix(u,v,t) for u,v in zip(a,b)))
        hits.sort()
        for a,b in zip(hits[::2],hits[1::2]):
            if b[0]-a[0]<.006:
                continue
            x,y,z=a
            u,v,_=b
            p.grid('graphite' if i%4 else 'steel',
                   [[(x,y+.004,z-.003),(u,v+.004,z-.003)],
                    [(x,y+.008,z+.001),(u,v+.008,z+.001)]],flip=True,smooth=False)
    if d.lod==0:
        p.hose('raw',[(x,y+.006,z) for x,y,z in ring],.004,6,closed=True)


def joint(d,p,a,b,r):
    # Spherical bearing, tapered ferrule and castellated adjuster on the
    # line of the wishbone. Both lengths are limited by the actual span.
    length=hypot(*(v-u for u,v in zip(a,b)))
    if length<.129:
        return
    def at(t):
        return tuple(mix(x,y,t/length) for x,y in zip(a,b))
    bright=d.year<=1990
    p.rod('graphite',at(.004),at(.067),r*1.16,r*.91,steps=d.level(12,6,5),oval=.76)
    p.rod('brushed' if bright else 'steel',at(.019),at(.028),r*1.14,steps=6,flat=True)
    if not d.lod:
        p.rod('steel',at(length-.063),at(length-.008),r*.92,r*.76,steps=10,oval=.7)
        p.rod('raw',at(length-.045),at(length-.035),r*.98,steps=6,flat=True)


def detail(d):
    if d.id=='1993-mclaren-mp4-8':
        from mp48 import race_trim
        race_trim(d)
    if d.lod==2:
        return
    p=d.part('Cockpit fittings')
    # A rolled wind deflector follows the actual cockpit opening from the
    # side rails to the scuttle. Leave the eye line clear for the driver.
    vintage=d.year<=1982
    height=(.071 if vintage else .042 if d.year<1991 else .023 if d.year<1995 else .016)
    height=min(height,max(.009,d.headZ-d.coaming-.047))
    for side in SIDES:
        if d.feature('rear-deck-vents') and 'ventBank' not in d.form:
            deck_slots(d,p,side)
        path=[]
        for row in d.guide['mirrorTub'][side]:
            x,y,z=row[2]
            if y<d.dashY-.244 or abs(x)<.018:
                continue
            t=min(1.,(y-d.dashY+.244)/.19)
            u=t*t*(3-2*t)
            path.append([(x,y,z-.003),(x*.991,y-.006*u,z+.003+height*u*.18),
                         (x*.951,y-.029*u,z+.003+height*u)])
        if len(path)>2:
            p.grid('graphite' if not vintage else 'glass',path,flip=side>0)
            p.hose('raw',[r[2] for r in path],.0025,5)
            if not d.lod:
                for r in path[1::3]:
                    x,y,z=r[0]
                    p.rod('brushed',(x,y,z),(x,y,z+.006),.0032,steps=8)
        if d.lod==0:
            # Removable upper cowl joint. Follow the actual shoulder radius,
            # including the recessed flat tops of turbo cars.
            skin=d.guide.get('coverSkin',[])
            if skin and not d.feature('exposed-engine','relief-window'):
                row=min(skin,key=lambda r:abs(r[0][1]-(d.backY-.235)))
                n=max(4,len(row)//2)
                line=[(side*abs(x),y,z) for x,y,z in row[:n]]
                p.hose('graphite',line,.0012,5)
                for x,y,z in line[2::max(3,n//2)]:
                    p.bulb('steel',(x,y,z),(.0045,.0045,.0035),8)
            # Milled axle flange with safety bolts outside the gearbox.
            z=d.radR
            for i in range(6):
                a=i*pi/3
                y=.043*sin(a)
                h=z+.043*cos(a)
                p.rod('steel',(.125*side,y,h),(.139*side,y,h),.005,steps=6)
            p.rod('graphite',(.102*side,0,z),(.132*side,0,z),.055,.052,steps=18)
    if not d.paddles:
        # Gated lever on the right, with a folded rubber gaiter. The knob
        # sits below the hand's sweep, completely inside the cockpit rim.
        y=d.headY+.288
        z=min(d.steerZ-.074,d.rimZ-.107)
        x=.164
        p.box('raw',(x,y,z-.034),(.064,.132,.093),.009)
        p.box('brushed',(x,y,z+.014),(.058,.118,.004),.001)
        for i in (-1,0,1):
            p.box('shadow',(x+i*.014,y,z+.017),(.007,.077,.003))
        p.rod('steel',(x,y,z+.012),(x-.012,y+.019,z+.077),.004,steps=10)
        p.bulb('matte' if not vintage else 'raw',(x-.012,y+.019,z+.078),(.019,.019,.022),12)
        for k in range(4):
            p.rod('rubber',(x-.001*k,y+.002*k,z+.017+.005*k),
                  (x-.001*k,y+.002*k,z+.021+.005*k),.016-.002*k,steps=10)


def deck_slots(d,p,s):
    """Recessed-look slats on the moving shoulder line of a radiator cover."""
    from flanks import deck_at
    rings=d.guide['periodDeck'][s]
    count=9 if d.year<=1988 else 7 if d.year<=1992 else 5
    for i in range(count):
        y=d.podY*(.40+.023*i)
        edge=[]
        for j in range(6):
            x,dy,z=deck_at(rings,y-.006*j,5.25+.49*j)
            edge.append((x,dy,z+.002))
        p.grid('shadow',[edge,[(x,dy+.022,z+.001) for x,dy,z in edge]],flip=s<0)
        p.grid('pod',[[(x,dy+.011,z+.007) for x,dy,z in edge],
                      [(x,dy+.025,z-.003) for x,dy,z in edge]],flip=s<0)
        if not d.lod:
            p.hose('steel',[(x,dy+.011,z+.007) for x,dy,z in edge],.0013,5)
