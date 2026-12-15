"""Ground-effect radiator inlets and shoulders, 2022–26 (RF-3D-05).

All profile design is local to the car. Blender X is lateral, Y runs forward
from the rear axle, Z starts on the ground. CAD and photographic dimensions
must not be conflated. See research/side22 for variant selection, units and
limits. The deck chart is also evaluated by paint.modern.projection.
"""
from functools import lru_cache
import json
from math import cos, sin, pi, sqrt
from pathlib import Path

from cowling import interpolate, lookup
from shell import interior_grille
from surface import SIDES, mix, ratio, samples, sat, smooth

_ROOT = Path(__file__).parent / 'research' / 'side22'


@lru_cache(maxsize=5)
def _season(year):
    return json.loads((_ROOT / f'{year}.json').read_text(encoding='utf-8'))


def _spec(d):
    return _season(d.year)[d.id]


def _metres(row):
    return tuple(value * .001 for value in row)


def _between(a, b, t):
    return tuple(mix(u, v, t) for u, v in zip(a, b))


def _mirror(s, row):
    return [(s*x, y, z) for x, y, z in row]


def _wrap(rows):
    return [r + r[:1] for r in rows]


def boundaries(d):
    """Plan-view half beam and roof, m. X_C = the back of the cockpit.

    FIA appendix 1 §12 through 2025, appendix C2 §§16–17 thereafter.
    We're modelling the outer skin here. The higher inboard fairing and
    its extra width under the air inlet belong to cowling.Envelope.
    """
    if d.year == 2026:
        return ((.05, .300), (.49999, .350), (.500, .575), (1.5, .715),
                (d.wb-1.2, .715), (d.wb-.9, .275))
    return ((.05, .350), (d.backY-.45, .775), (d.wb-1.3, .775), (d.wb-.9, .450))


def roof(d, y):
    return d.floorZ + .350 + .25*ratio(y, .05, d.backY)


def _rib(d, spec, st):
    """One cross-section from inner return to channel, shoulder and keel.

    The return and cheek have different rates of convergence. This keeps
    the leading undercut independent of both the lower edge of the logo
    and the distance between the outside shoulder and the channel bottom.
    """
    y, width, bottom, top, under, channel = st
    centre, roll, drop, fold, neck = _metres(spec['profile'])
    width = min(width, lookup(boundaries(d), y) - .003)
    top = min(top, roof(d, y) - .003)
    # The inboard edge is inside the cowl, then inside the safety cell.
    inner = min(.105+.065*smooth((y-.09)/.55)+.083*smooth((y-d.backY+.18)/.39),
                width-.082)
    size = width-inner
    r = min(roll, size*.325)
    height = top-bottom
    shoulder = min(drop, height*.27)
    channel = min(channel, height*.47)
    crest = width-r
    trough = mix(inner, crest, centre)
    # The W13 surface opens out below a narrowly pinched shoulder. Its
    # exposed floor and mirror spar are separate surfaces, not two ducts.
    flare = min(size*.47, neck*smooth((y-.45)/1.32))
    crest -= flare
    trough -= flare*centre
    left = trough-inner
    right = crest-trough
    belt = top-shoulder
    depth = belt-bottom
    under = min(under, size*.716)
    sill = width-under
    dent = min(depth*.13, .011)
    form = [
        (inner-.006, bottom+height*.104),
        (inner-.013, bottom+height*.445),
        (inner-.011, top-2.1*dent),
        (inner, top-dent),
        (inner+left*.31, top-dent*.43-.16*channel),
        (trough-left*.34, top-dent*.16-.69*channel),
        (trough, top-channel),
        (trough+right*.43, top-.612*channel),
        (crest-right*.146, top-.079*channel),
        (crest+r*.219, top-.036*shoulder),
        (crest+r*.716, top-.318*shoulder),
        (crest+r*.944, top-.649*shoulder),
        (width-flare, belt),
        (width-.027*under-.854*flare, belt-depth*.187),
        (width-.147*under-.605*flare, belt-depth*.418),
        (width-.348*under-.349*flare, belt-depth*.641),
        (width-.603*under-.170*flare, belt-depth*.824),
        (width-.851*under-.063*flare, belt-depth*.948),
        (sill, bottom+.012*depth),
        (mix(inner,sill,.912), bottom),
        (mix(inner,sill,.737), bottom+fold*depth*.032),
        (mix(inner,sill,.526), bottom+fold*depth*.088),
        (mix(inner,sill,.317), bottom+fold*depth*.129),
        (mix(inner,sill,.136), bottom+fold*depth*.101),
        (mix(inner,sill,.047), bottom+fold*depth*.063),
        (mix(inner,sill,.018), bottom+.042*height)]
    return [(x,y,z) for x,z in form]


def _opening(spec, pad=0., offset=0.):
    """Rolled section of the duct.

    Described in its own plane, not by scaling a sidepod. Left and right
    radii, floor and roof inclinations and the upper cut-back can differ.
    Y follows the aperture plane for 2026, including on an inclined floor.
    """
    left, right, low0, low1, high0, high1, r0, r1, lean = _metres(spec['inlet'])
    nose, sweep, rake, bow = _metres(spec['plane'])
    inner, outer, skirt, lid, _ = _metres(spec['lip'])
    w = right-left
    h = high0-low0
    x0 = left-pad*inner
    x1 = right+pad*outer
    z0 = low0-pad*skirt
    z1 = low1-pad*skirt
    t0 = high0+pad*lid
    t1 = high1+pad*lid
    a = min(.465, (r0+pad*min(inner,.021))/(t0-z0))
    b = min(.474, (r1+pad*min(outer,.029))/(t1-z1))
    u0 = min(.21, (r0+pad*inner*.7)/(x1-x0))
    u1 = min(.38, (r1+pad*outer*.75)/(x1-x0))
    high = lambda t: (mix(u0, 1-u1, t), 1)
    low = lambda t: (mix(u0, 1-u1, t), 0)
    # Clockwise in X/Z, like _rib. The wide outer cheek has more samples
    # than the edge alongside the chassis, even on the last LOD.
    nodes = [
        (0,a), (0,.5), (0,1-a), (.293*u0,1-.293*a), high(0),
        high(.186), high(.389), high(.618), high(.823), high(1),
        (1-u1*.429, 1-b*.179), (1-u1*.093,1-b*.577),
        (1,1-b), (1,mix(1-b,b,.34)), (1,mix(1-b,b,.72)), (1,b),
        (1-u1*.093,b*.577), (1-u1*.429,b*.179),
        low(1), low(.879), low(.691), low(.489), low(.283),
        low(.11), low(0), (u0*.293,.293*a)]
    result=[]
    for u,v in nodes:
        x = mix(x0,x1-lean*v,u)
        z = mix(mix(z0,z1,u),mix(t0,t1,u),v)
        f = (x-left)/w
        y = nose-sweep*f+rake*(z-high0)/h+offset+bow*4*f*(1-f)
        # Recede the end of the spoon. This creates a shelf in the
        # centre without intersecting the oblique plan-view boundary.
        y -= spec.get('cut',0)*.001*max(0,f)**3*(1-v)
        result.append((x,y,z))
    return result


def _edge(spec):
    return _opening(spec, 1., -spec['lip'][4]*.001)


def stations(d):
    """Loft in constant-Y frames up to the shoulder.

    Towards the inlet each meridian ends at a different Y. Interpolate
    all the way to its own edge so an overbite is a real overhang, not
    the leading edge of a second sheet hovering above the skin.
    """
    spec = _spec(d)
    source = [_metres(row) for row in spec['sections']]
    bounds = boundaries(d)
    stops = [y for y,_ in bounds if y != .49999]
    stops += [d.backY]
    for bank in spec.get('gills', ()):
        stops.extend((bank[0]*.001, bank[1]*.001))
    controls = interpolate(source,d.level(4,2,1),stops,d.level(.056,.097,.192))
    rows = [(st[0],_rib(d,spec,st)) for st in controls]
    # The roll starts at full beam. The last station is perpendicular
    # to the mouth, irrespective of how much either lip protrudes.
    stem, base = rows[-1]
    end = _edge(spec)
    if min(p[1] for p in end) <= stem:
        raise ValueError(f'{d.id} radiator edge folds behind the shoulder')
    reach = max(p[1] for p in end)
    a, b = rows[-2]
    for t in samples(d.level(10,6,3))[1:]:
        row = []
        for before, start, stop in zip(b,base,end):
            x0,y0,z0 = start
            x1,y1,z1 = stop
            # Preserve the rear tangent, soften the start of the lip.
            span = y1-y0
            gain = span/(stem-a)*t*(1-t)**2
            blend = t*t*(1.60-.60*t)
            x = mix(x0,x1,blend) + (x0-before[0])*gain
            z = mix(z0,z1,blend) + (z0-before[2])*gain
            y = mix(y0,y1,t)
            row.append((min(x,lookup(bounds,y)-.001), y, min(z,roof(d,y)-.001)))
        rows.append((mix(stem,reach,t),row))
    return rows


def section(d, s, st):
    # This function is called by the painter before the floor is built.
    return _mirror(s,st[1])


def _coolers(d, spec, rings):
    """Split the radiating surface at the sides of each individual opening.

    Return the skin and the intervals to omit. In a louvre patch the
    elliptical lip, shadow well and the rolled inner edge replace the
    surface, they are never pasted over a continuous deck. Retain all
    jambs at distance but use a dark mouth instead of the 3-D recess.
    """
    skin, holes = rings, {}
    for y0, y1, count, lo, hi, sweep, depth, tone in spec.get('gills', ()):
        y0, y1, sweep, depth = _metres((y0,y1,sweep,depth))
        if not (4 <= lo < hi <= 9 and y0 < y1 and count >= 1):
            raise ValueError(f'{d.id} bad louvre span')
        # In this portion of the loft the source rings have constant Y.
        start = min(range(len(skin)),key=lambda i: abs(skin[i][0][1]-y0))
        end = min(range(len(skin)),key=lambda i: abs(skin[i][0][1]-y1))
        if (start >= end or abs(skin[start][0][1]-y0) > .00051
                or abs(skin[end][0][1]-y1) > .00051
                or abs(skin[end][-1][1]-y1) > .00051
                or start <= max(holes,default=-1)):
            raise ValueError(f'{d.id} louvres outside the ruled skin')
        def slice_at(y,j):
            a, b = start, end
            while b-a > 1:
                k = (a+b)//2
                if skin[k][0][1] > y:
                    b = k
                else:
                    a = k
            p, q = skin[a][j], skin[b][j]
            return _between(p, q, ratio(y,p[1],q[1]))

        pitch = (y1-y0-abs(sweep)-.008)/count
        if pitch < .012:
            raise ValueError(f'{d.id} louvres overlap')
        insert=[]
        for i in range(count):
            holes[start+1+len(insert)] = (lo,hi,depth,tone)
            for fraction in (i, i+.485):
                row=[]
                for j in range(len(skin[0])):
                    shift = sweep*(ratio(j,lo,hi)-.5)
                    # Preserve a straight cross section at the seams.
                    shift *= min(ratio(j,2,lo), ratio(j,11,hi))
                    y = y0+.004+abs(sweep)*.5+pitch*fraction+shift
                    row.append(slice_at(y,j))
                insert.append(row)
        skin = skin[:start+1]+insert+skin[end:]
    return skin,holes


def _louvre(d,p,s,a,b,depth,tone):
    # Blade facing towards the rear, with an aft bevel, a dark trough
    # and a cut-back exit. All vertices stay below the untrimmed deck.
    if d.lod==2:
        p.grid('shadow',[a,b],flip=s<0)
        return
    layers = ((0,0),(.087,.38),(.291,.94),(.911,1.),
              (1.,.817),(.798,.219),(.726,.108),(1,0))
    if d.lod:
        layers = ((0,0),(.22,.80),(.91,1.),(.745,.213),(1,0))
    rows = []
    for t,drop in layers:
        row=[]
        for j,(u,v) in enumerate(zip(a,b)):
            x,y,z = _between(u,v,t)
            bulge = .76+.24*sin(pi*j/(len(a)-1))
            row.append((x,y,z-depth*drop*bulge))
        rows.append(row)
    p.grid('matte',rows[:2],flip=s<0)
    p.grid('shadow',rows[1:-2],flip=s<0)
    p.grid('carbon',rows[-3:-1],flip=s<0)
    p.grid(tone,rows[-2:],flip=s<0)
    for j in (0,-1):
        p.poly('graphite',[r[j] for r in rows],flip=(j==0)==(s<0))


def _flank_chart(d,s,spec,start):
    """Continue one mark around the MCL38's broad, forward-facing cheek.

    A vertical projection hides the outer half of the design from the
    front camera. Once past the exposed side-impact structure, the local
    axis turns inwards with the panel, retaining one continuous wordmark.
    """
    sill=d.form.get('uvSill',d.floorZ+.042)
    start=max(start,d.podY*.119)
    turn=spec.get('wrapFlank')
    if turn:
        begin,beam,along,across=_metres(turn)
    def flank(v,u,t):
        x,y,z=v
        if turn and y>begin:
            weight=smooth((y-begin)/.149)*smooth((z-.338)/.092)
            y=mix(y,begin+along*(y-begin)+across*(beam-abs(x)),weight)
        progress=ratio(y,start,d.podY-.083)
        height=ratio(z,sill,d.podTop-.006)
        return progress if s>0 else 1-progress, height
    return flank


def _skin(d,p,s,spec,source):
    from flanks import land
    body,vents = _coolers(d,spec,source)
    rings = [land(d,ring) for ring in body]
    index = len(p.pts)
    y0 = rings[0][3][1]
    deck = d.finish.side('@deck',s)
    paint = d.finish.side('@pod',s)

    def stripe(a,b,lo=3,hi=10):
        p.grid(deck,[r[lo:hi+1] for r in rings[a:b+1]],flip=s<0,
               uv=lambda v,u,t:(ratio(v[1],y0,d.podY) if s>0 else ratio(v[1],d.podY,y0),
                                (10-mix(lo,hi,u))/7))
    cursor=0
    previous=-1
    for i,(lo,hi,_,_) in vents.items():
        if spec.get('panel') and i==previous+2 and cursor:
            stripe(cursor,i,3,lo)
            p.grid(spec['panel'],[r[lo:hi+1] for r in rings[cursor:i+1]],flip=s<0)
            stripe(cursor,i,hi,10)
        else:
            stripe(cursor,i)
        previous=i
        stripe(i,i+1,3,lo)
        stripe(i,i+1,hi,10)
        cursor=i+1
    stripe(cursor,len(rings)-1)
    p.grid('matte',[r[:4] for r in rings],flip=s<0)
    flank = _flank_chart(d,s,spec,y0)
    p.grid(paint,[r[10:19] for r in rings],flip=s<0,uv=flank,
           shade=lambda q,u,v:1-.26*smooth((u-.56)/.44))
    p.grid('weave',[r[18:]+[r[0]] for r in rings],flip=s<0,tile=(4,13),
           shade=lambda q,u,v:.44+.34*(1-u))
    p.continuous(index)
    for i,(lo,hi,depth,tone) in vents.items():
        _louvre(d,p,s,rings[i][lo:hi+1],rings[i+1][lo:hi+1],depth,tone)
    return rings


def _outlet(d,p,s,ring):
    """Fold back into the coke bottle at the actual height of the diffuser."""
    cx = .5*(min(q[0] for q in ring)+max(q[0] for q in ring))
    cz = .5*(min(q[2] for q in ring)+max(q[2] for q in ring))
    def return_at(y,k):
        return [(mix(cx,x,k),u+y,mix(cz,z,k)) for x,u,z in ring]
    lip = [ring,return_at(-.004,.962),return_at(.001,.839)]
    p.grid('raw',_wrap(lip),flip=s>0,wrap=True)
    wall = [lip[-1],return_at(.024,.831),return_at(.081,.724)]
    p.grid('weave',_wrap(wall),flip=s>0,tile=(3,2),wrap=True,
           shade=lambda q,u,v:.75-.61*v)
    interior_grille(p,wall[-1],flip=s>0)


def _mouth(d,p,s,spec,edge):
    """Roll the exterior into the mouth, then back to the recessed core."""
    top,outer,lower,lining = spec['tones']
    depth = spec['lip'][4]*.001
    pads = ((.71,-depth*.30),(.394,-depth*.066),(.175,.002),(.068,.0018),(0.,0.))
    if d.lod==1:
        pads = (pads[0],pads[2],pads[-1])
    elif d.lod==2:
        pads = (pads[2],pads[-1])
    lip=[edge]+[_mirror(s,_opening(spec,a,b)) for a,b in pads]
    index = len(p.pts)
    if spec.get('rim'):
        p.grid(spec['rim'],_wrap(lip[-2:]),flip=s<0,wrap=True)
    visible = _wrap(lip[:-1] if spec.get('rim') else lip)
    for i,j,material in ((0,3,lining),(3,10,top),(10,17,outer),(17,26,lower)):
        uv=None
        if i==10 and 'wrapFlank' in spec:
            material='@pod'
            uv=_flank_chart(d,s,spec,.001*spec['sections'][0][0])
        elif i==3 and spec.get('wrapDeck'):
            # Keep the shoulder stripe across the W16's upper lip.
            material='@deck'
            y0=.001*spec['sections'][0][0]
            uv=lambda v,u,t:(ratio(v[1],y0,d.podY) if s>0 else ratio(v[1],d.podY,y0),1-u)
        p.grid(d.finish.side(material,s),[r[i:j+1] for r in visible],flip=s<0,uv=uv)
    p.continuous(index)
    throat=lip[-1]
    # The visible duct contracts gradually. The cooler is slanted behind
    # the leading edge and its outer corner is recessed inside the cheek.
    cx = sum(v[0] for v in throat)/len(throat)
    cz = sum(v[2] for v in throat)/len(throat)
    def inset(distance,k):
        return [(mix(cx,x,k),y-distance*(.964+s*(x-cx)*.41),
                 mix(cz,z,k)-distance*.076) for x,y,z in throat]
    core=inset(.171,.786)
    wall=[throat,inset(.008,.956),inset(.024,.904),inset(.086,.861),core]
    if d.lod:
        wall=wall[::2]
    else:
        # Fold the support frame into the duct instead of passing rods
        # through it. The screen remains fully behind the opening.
        wall[-1]=inset(.148,.814)
        frame=[wall[-1],inset(.151,.772),inset(.159,.773),core]
        p.grid('graphite',_wrap(frame),flip=s<0,wrap=True,
               shade=lambda q,u,v:.43-.19*v)
    p.grid('weave',_wrap(wall),flip=s<0,tile=(5,2),wrap=True,
           shade=lambda q,u,v:.86-.73*v)
    interior_grille(p,core,flip=s<0)
    return throat


def _slit(d,p,s,spec):
    """The W16 and VCARB 02 also breathe alongside the safety cell.

    The stem runs up the tub into the lip of the flat duct. Its inboard
    edge clears the monocoque. Follow the floor, then widen towards the T.
    """
    base, head, half0, half1, lower, upper, rise, lead = _metres(spec['stem'])
    tone=spec['stemTone']
    n=d.level(32,20,12)
    def ring(inset,extra,root=0.):
        r=[]
        for i in range(n):
            angle=2*pi*i/n
            u,v=sin(angle),cos(angle)
            t=.5+.5*(1 if v>0 else -1)*abs(v)**.471
            side=(1 if u>0 else -1)*abs(u)**.61
            x=mix(base,head,t)+(mix(half0,half1,t)+extra)*side
            y=lead-rise*(1.-t)+inset-.02*u
            z=mix(lower-extra,upper+extra,t)
            # Round the lower stem into the monocoque wall. The opening
            # stays almost straight, whereas the concealed section leans
            # inwards. It disappears into the wall before the knee.
            if root:
                ease=smooth(root)
                x=mix(x,.231+.026*t+side*.025,ease)
                x+=.031*sin(pi*root)*t*t
                z=mix(z,.226+.26*t,ease)
                z-=.049*sin(pi*root)*(1-t)**2
            r.append((s*x,y,z))
        return r
    rows=[ring(*q) for q in (
        (-.495,.038,1.),(-.347,.029,.74),(-.236,.025,.5),
        (-.151,.019,.32),(-.089,.011,.18),(-.033,.009,.08),(-.011,.010),
        (.002,.008),(.003,.004),(0,0),(-.013,-.003),(-.098,-.005))]
    p.grid(tone,_wrap(rows[:-2]),flip=s<0,wrap=True)
    p.grid('weave',_wrap(rows[-3:]),flip=s<0,wrap=True,tile=(4,1),
           shade=lambda q,u,v:.834-.729*v)
    interior_grille(p,rows[-1],flip=s<0)


def _deck_at(rings, x, y):
    """Evaluate the actual rolled shoulder supporting both mirror feet."""
    row=[]
    for j in range(3,12):
        i,k=0,len(rings)-1
        while k-i>1:
            mid=(i+k)//2
            if rings[mid][j][1] > y:
                k=mid
            else:
                i=mid
        a,b=rings[i][j],rings[k][j]
        row.append(_between(a,b,ratio(y,a[1],b[1])))
    for a,b in zip(row,row[1:]):
        if abs(b[0])>=x:
            return _between(a,b,ratio(x,abs(a[0]),abs(b[0])))
    return row[-1]


def _fairing(d,p,s,spec,rings):
    """MCL38's exposed top crash spar, separate from the lip.

    The W13 version is built by pit.mirrors together with its fences.
    A swept fairing wraps the cantilever but leaves the duct unobstructed.
    """
    end,lead,sweep,height,depth = _metres(spec['spar'])
    sections=[]
    for t in samples(d.level(15,9,5)):
        x=mix(.265,end,t)
        y=lead-sweep*(.49*t+.51*t*t)
        r=(1-.21*t)*(1-.77*smooth((t-.938)/.062))
        z=height+.008*t-.012*t**4
        profile=((-1,.01),(-.77,.31),(-.25,.84),(.29,.963),
                 (.81,.729),(.995,.21),(.958,-.35),(.78,-.652),
                 (.371,-.733),(-.247,-.628),(-.71,-.309))
        sections.append([(s*x,y+a*depth*.5*r,z+b*.017*r) for a,b in profile])
    p.grid('carbon',_wrap(sections),flip=s>0,wrap=True)
    p.poly('carbon',sections[-1],flip=s>0)
    if d.lod<2:
        for t in (.062,.784):
            x=mix(.265,end,t)
            y=lead-sweep*(.49*t+.51*t*t)
            a=_deck_at(rings,x,y-.044)
            p.rod('graphite',a,(s*x,y-.011,height),.007,.005,
                  hint=(1,0,0),oval=2.46,steps=d.level(9,6,5))


def _shoe(d,p,s,spec,rings):
    """Bond a tapered mount to the actual deck and the pit.mirrors rod."""
    if d.feature('mirror-spar'):
        return
    x,y,a,b,h = _metres(spec['foot'])
    origin=_deck_at(rings,x,y)
    d.guide.setdefault('mirror',{})[s]=origin
    if d.lod==2:
        return
    tip=(s*(d.form.get('mirrorX',.517)+.027),
         d.headY+d.form.get('mirrorY',.436)+.015,
         d.coaming+d.form.get('mirrorZ',.059)-.023)
    shape=[]
    for scale,up in ((1.,-.004),(.969,.002),(.787,.009),(.633,h)):
        row=[]
        ratio_h=(up+.011)/(tip[2]-origin[2]+.011)
        offset=_between(origin,tip,ratio_h)
        for t in samples(d.level(18,10,6))[:-1]:
            dx=a*cos(2*pi*t)*scale
            dy=b*sin(2*pi*t)*scale
            q=_deck_at(rings,x+dx,y+dy)
            shift=ratio(up,-.004,h)
            z=mix(q[2],origin[2],shift)+up
            row.append((mix(q[0],offset[0]+s*dx,shift),
                        mix(q[1],offset[1]+dy,shift),z))
        shape.append(row)
    p.grid('carbon',_wrap(shape),flip=s<0,wrap=True)
    p.poly('graphite',shape[-1],flip=s<0)


def _guides(d,p,s,spec,rings):
    """Local foot vanes behind the mirror, where present."""
    if d.lod==2:
        return
    for vane in spec.get('vanes',()):
        x,y,dx,length,h,rake=_metres(vane)
        rows=[]
        for t in samples(d.level(10,6,4)):
            cx,cy,cz=_deck_at(rings,x+dx*t,y-length*t)
            rise=h*(.277+.723*sin(pi*t)**.676)
            bend=s*rake*(rise/h)
            profile=((-3.1,-.005,0.),(-2.2,rise*.926,.87),
                     (-.4,rise,1.),(1.7,rise*.91,.915),(2.6,-.005,0.))
            rows.append([(cx+s*w*.001+bend*k,cy,cz+z) for w,z,k in profile])
        p.grid('carbon',_wrap(rows),flip=s>0,wrap=True)
        for j in (0,-1):
            p.poly('carbon',rows[j],flip=(j==0)==(s<0))


def _cover_width(skin,y,z):
    """Sample the outside of this car's formed power-unit cover."""
    lo,hi=0,len(skin)-1
    while hi-lo>1:
        mid=(lo+hi)//2
        if skin[mid][0][1] > y:
            hi=mid
        else:
            lo=mid
    def at(row):
        # The curved shoulder can pass through one X several times.
        # Its Z coordinates are monotone, including the plenum blister.
        a,b=0,len(row)-1
        while b-a>1:
            i=(a+b)//2
            if row[i][2] > z:
                a=i
            else:
                b=i
        return mix(row[a][0],row[b][0],ratio(z,row[a][2],row[b][2]))
    return mix(at(skin[lo]),at(skin[hi]),ratio(y,skin[lo][0][1],skin[hi][0][1]))


def _chimney(d,p,s,spec):
    """Press a slotted heat shield outwards from the plenum shoulder.

    Some photos show two independent banks (Alpine, Alfa Romeo), others
    only a row of short outlets in the engine shoulder (both Astons).
    The blades follow this particular cover rather than a raised plate.
    Each bank has return flanges. The lips taper into the stamped panel
    so the background never shows through the outer edges of a blade.
    """
    skin=d.guide['coverSkin']
    y0,y1,count,low,high,shear,lift,rise,drop,tone=spec['chimney']
    y0,y1,low,high,shear,lift,rise,drop=_metres((y0,y1,low,high,shear,lift,rise,drop))
    pitch=(y1-y0)/count
    sill=d.art.get('paint',{}).get('uvCowlSill',d.form.get('uvCowlSill',d.podTop-.031))
    def uv(q,u,v):
        t=ratio(q[1],d.backY*.125,d.backY)
        return (t if s>0 else 1.-t),ratio(q[2],sill,d.backbone+.004)
    def edge(y,t,bump):
        f=smooth((ratio(y,y0,y1)-.37)/.62)
        # Later blades get shorter from each end on the AMR26.
        z=mix(low+rise*f,high+drop*f,t)
        y+=shear*(t-.5)
        x=_cover_width(skin,y,z)
        if d.year<2026:
            inside=.100+.30*ratio(y,.850,d.backY+.40)
        else:
            inside=.080+.30*ratio(y,.800,d.wb-1.40)
        # Fold the outer edge into the recess under the heat shield.
        return (s*(max(x+.0025,inside+.003)+bump),y,z)
    material=d.finish.side(tone,s)
    def paint(rows):
        p.grid(material,rows,flip=s<0,uv=uv if tone=='@cover' else None)
    if d.lod==2:
        steps=((0,.05),(.26,.33),(1,.05))
    elif d.lod==1:
        steps=((0,.05),(.21,.89),(.36,.99),(1,.05))
    else:
        steps=((0,.05),(.125,.52),(.157,.881),(.209,1),(.351,.933),
               (.593,.59),(.869,.19),(1,.05))
    upper=[]
    lower=[]
    exits=[]
    for k in range(count):
        blade=[]
        for t in samples(d.level(14,8,4)):
            bulge=(.056+.944*smooth(t/.156)*smooth((1.-t)/.137))*lift
            blade.append([edge(y0+(k+h)*pitch,t,r*bulge) for h,r in steps])
        cut=2 if not d.lod else 1
        exits.append([r[:1+cut] for r in blade])
        p.grid('shadow',exits[-1],flip=s<0)
        paint([r[cut:] for r in blade])
        upper.extend(blade[-1][:-1])
        lower.extend(blade[0][:-1])
        if k==0:
            end0=[r[0] for r in blade]
        if k==count-1:
            end1=[r[-1] for r in blade]
    upper.append(blade[-1][-1])
    lower.append(blade[0][-1])
    for rim in (upper,lower[::-1],end0,end1[::-1]):
        inner=[(s*(_cover_width(skin,y,z)-.003),y,z) for _,y,z in rim]
        p.grid('matte',[rim,inner],flip=s<0)
    return exits


def _blanks(d,p,s,spec,rings):
    """Carbon blanking panels alternate with genuine openings on the C42."""
    for back,front,lo,hi,tone in spec.get('inserts',()):
        def at(y,j):
            a,b=0,len(rings)-1
            while b-a>1:
                k=(a+b)//2
                if rings[k][j][1]>y:
                    b=k
                else:
                    a=k
            u,v=rings[a][j],rings[b][j]
            x,y,z=_between(u,v,ratio(y,u[1],v[1]))
            return x,y,z+.0017
        rows=[[at(mix(back,front,t)*.001,j) for j in range(lo,hi+1)]
              for t in samples(d.level(6,3,2))]
        p.grid(tone,rows,flip=s<0)


def sidepods(d,p):
    """Called by flanks.pods. The engine-cover gills remain independent."""
    spec=_spec(d)
    source=stations(d)
    d.guide['side22']={}
    for s in SIDES:
        rings=_skin(d,p,s,spec,[section(d,s,st) for st in source])
        _outlet(d,p,s,rings[0])
        aperture=_mouth(d,p,s,spec,rings[-1])
        d.guide['side22'][s]=aperture
        if spec.get('stem'):
            _slit(d,p,s,spec)
        if spec.get('spar'):
            _fairing(d,p,s,spec,rings)
        _shoe(d,p,s,spec,rings)
        _guides(d,p,s,spec,rings)
        if 'inserts' in spec:
            _blanks(d,p,s,spec,rings)
        if 'chimney' in spec:
            _chimney(d,p,s,spec)
