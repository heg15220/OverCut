"""1998-2009 sidepod and cooling assemblies.

Dimensions are in metres, Blender Y runs forward from the rear axle. The
millimetre stations in research/side98 describe photographic reconstructions
of the visible fairing. They are separate from the mechanical hard points.
The X wing era, the raised V10 cooling stacks and the clean 2009 surfaces
share a contour convention, not a rescaled common shell.
"""
from functools import lru_cache
import json
from math import atan, cos, hypot, pi, sin, sqrt
from pathlib import Path

from cowling import interpolate
from surface import SIDES, arc, mix, ratio, samples, sat, signed, smooth, spline


_ROOT = Path(__file__).parent / 'research' / 'side98'


@lru_cache(maxsize=12)
def _season(year):
    return json.loads((_ROOT / f'{year}.json').read_text(encoding='utf-8'))


def _spec(d):
    return _season(d.year)[d.id]


def _mm(values):
    return tuple(.001 * value for value in values)


def _closed(rings):
    return [ring + [ring[0]] for ring in rings]


def _foot(d, y):
    return d.floorZ + .05 + max(.74 * d.wb - y, 0.) * d.rake


def floor_outline(d, edge):
    """Turn in behind the inlet and leave the front tyre swept area free.

    Keep the diffuser height schedule. The old spline could cross both the
    1,400 mm envelope and the rear-wheel opening, even with a legal fairing.
    """
    cap = .698
    rim = .493 if d.year < 2009 else .479
    rows = [(y, min(x, rim), z) for y,x,z in edge if y < .2851]
    elbow = min(cap, _spec(d)['breadth'][-2] * .001 + .046)
    rows += [(.366, rim, .003), (.401, rim, .001), (.405, .553, .0005),
             (.422, .646, 0.), (.457, cap-.016, 0.), (.526, cap, 0.),
             (.947, cap, 0.), (d.podY-.366, cap, 0.), (d.podY-.149, elbow, 0.)]
    if d.year == 2009:
        face = d.backY
        start = face + .625
        end = face + .875
        front = [(start-.074, .694), (start-.023, .651), (start-.008, .574),
                 (start-.004, .454), (start-.001, .409), (end, .235)]
        front.extend((y,.235-.079*(y-end)) for y,_,_ in edge[-2:] if y>end)
    else:
        start = d.wb-.8
        forward = d.podY+.052
        top = min(forward,start-.114)
        front = [(top-.074, elbow-.006), (top, elbow-.041),
                 (mix(top,start,.42), mix(elbow,.396,.47)),
                 (start-.051, .437), (start-.009, .396), (start+.026, .378),
                 (start+.075, .341), (start+.114, .313)]
        front.extend((y,x) for y,x,_ in edge[-2:])
    rear = interpolate(rows,d.level(4,2,1))
    for y,x in front:
        if y > rear[-1][0]+.001:
            rear.append((y,x,0.))
    return rear


def _mouth_y(d):
    # The stripped-back rules locate the lip aft of CC+625. In particular
    # the RB5's nominal shell station is in front of the taper. Preserve
    # its wheelbase, cockpit and mirror hard points.
    return d.backY+.001*_spec(d)['entry'] if d.year==2009 else d.podY


def stations(d):
    """Coke bottle half-width, outer shoulder, undercut, corner and roll.

    Measure the top at the beginning of the fillet, separately from the
    inboard rise into the engine cowl. Allow a full, nearly vertical inlet
    wall and a deep, concave tail on the same chassis. The neck of a 2008
    car may pinch below its shoulder before it reaches the floor.
    """
    spec = _spec(d)
    mouth = _mouth_y(d)
    ys = (.11,.38,.68,1.,1.26,1.5,mouth-.118)
    widths, heights, insets = (_mm(spec[k]) for k in ('breadth','crown','waist'))
    rf, rr, slope, rise, _, _ = _mm(spec['roll'])
    if not len(widths)==len(heights)==len(insets)==len(ys) or ys[-1]<=ys[-2]:
        raise ValueError(f'{d.id} bad radiator stations')
    anchors = []
    for y,w,h,cut in zip(ys,widths,heights,insets):
        u = smooth((y-.369)/1.247)
        anchors.append((y,w,h,cut,mix(rf,rr,u),mix(slope,rise,u)))
    # End the fairing a little behind its separate rolled return. Preserve
    # a real vertical cheek beside the radiator on the rectangular V10 cars.
    corner = min(.001*spec['intake'][1]+.034,widths[-1]-.007)
    leading = mix(widths[-1],corner,.18)
    end = mouth-.034
    anchors.append((end,leading,heights[-1]-.008,insets[-1],rr,rise))
    stations = []
    more = [end-.035,end-.204,end-.452,end-.062,end-.316,end-.503]
    more = more[:d.level(6,4,2)] + [q*d.podY for q in d.form.get('sidePort',())]
    if d.year==2009:
        more += [d.backY+.45,d.backY+.511,end-.017]
    if 'pocket' in spec:
        cy = spec['pipe'][1]*.001
        _,lead,trail,_ = _mm(spec['pocket'])
        more += [cy-trail-.073,cy-trail*.71,cy,cy+lead*.71,cy+lead+.071]
    for y,w,h,cut,radius,lift in interpolate(anchors,d.level(6,3,1),more):
        base = _foot(d,y)-.003 + .033*smooth((.331-y)/.256)
        stem = mix(.041,.177,smooth((y-.127)/1.082))+.054*smooth((y-1.21)/.512)
        stem = min(stem,w-cut-.069)
        stations.append((y,w,base,h,cut,stem,radius,lift))
    return stations


def _section(st, roll, clean):
    y,w,b,h,cut,stem,r,lift = st
    # Keep a generous radius on the 2009 free surfaces. At the extreme tail
    # of each duct the inner edge is concealed within the engine cover.
    # Close to the axle the crown can be less than 63 mm above the
    # floor. Reserve some height for the S-bend without ever turning
    # the outer radius inside out on these low V8 tails.
    allowance = max(h-b-.063,.331*(h-b-.014))
    if clean:
        allowance = h-b-.037
    r = min(r,w-stem-.033,allowance)
    if r<=0.:
        raise ValueError(f'No room for a shoulder at Y={y:.3f}')
    neck = h-r-b-.014
    turn = w-r
    q = min(.84,max(.16,roll[4]*.01))
    inner = min(.022,.17*(h-b))
    start = stem-.013
    if clean:
        # Use the maximum curvature of the smoothstep deck, attained at
        # its endpoints, to limit the roll into the 75 mm shoulder.
        lift = min(lift,(turn-start-inner)**2/(6.*.076))
    rails = [(start,mix(b+inner,h+lift-inner,u)) for u in samples(3)[:-1]]
    for a in arc(3,-.5*pi,0.)[:-1]:
        rails.append((start+inner*(1+sin(a)),h+lift-inner*(1-cos(a))))
    for u in samples(6)[:-1]:
        rails.append((mix(start+inner,turn,u),h+lift*(1.-smooth(u))))
    for a in arc(5,0.,.5*pi)[:-1]:
        rails.append((turn+r*sin(a),h-r*(1.-cos(a))))
    # The outer stem is a pair of opposed arcs with a common tangent.
    # Split the runs so there are always samples in the fastest changing
    # curvature, however straight the middle section of the duct.
    inset = max(.0001,min(abs(cut),neck*.974))
    if clean and neck<.152:
        inset = min(inset,.152-sqrt(.152**2-neck**2))
    total = (neck**2+inset**2)/(2*inset)
    theta = 2*atan(inset/neck)
    min_ratio = min(.5,(.076 if clean else .019)/total)
    q = min(1-min_ratio,max(min_ratio,q))
    sign = -1. if cut<0 else 1.
    for u in samples(13)[:-1]:
        a = theta*2*min(u,1-u)
        radius = total*(q if u<=.5 else 1.-q)
        dx,dz = radius*(1.-cos(a)),radius*sin(a)
        if u>.5:
            dx,dz = inset-dx,neck-dz
        rails.append((w-sign*dx,h-r-dz))
    base = w-sign*inset-.014
    for a in arc(3,0.,.5*pi)[:-1]:
        rails.append((base+.014*cos(a),b+.014*(1.-sin(a))))
    rails.extend((mix(base,start+inner,u),b) for u in samples(4)[:-1])
    for a in arc(4,0.,.5*pi)[:-1]:
        rails.append((start+inner*(1.-sin(a)),b+inner*(1.-cos(a))))
    return rails


@lru_cache(maxsize=768)
def _opening(key, rim, grow, throat):
    """Non-concentric rounded throat in skewed inlet coordinates.

    Plan sweep, vertical rake, lower corner radius and toe curl are separate.
    Hold the four arc centres while offsetting the lip. The lower outside
    return grows into a hook on the last Renault and Red Bull V8 intakes.
    """
    x0,x1,l0,l1,h0,h1,r,sweep,rake,curl,skew = _mm(key)
    brow,sill,bow,depth = _mm(rim)
    inner = min(r*.748,(h0-l0)*.335)
    upper = min(r,(h1-l1)*.434)
    lower = min(r*1.345,(h1-l1)*.502,(x1-x0)*.387)
    base = min(r*.961,(h0-l0)*.423)
    pts = []

    def fillet(x,f,rx,rf,lo,n):
        for a in arc(n,lo,lo+.5*pi)[:-1]:
            pts.append((x+(rx+grow)*sin(a),f+(rf+grow)*cos(a)))

    def line(x,z,xx,zz,n):
        pts.extend((mix(x,xx,u),mix(z,zz,u)) for u in samples(n)[:-1])

    # The map to true Z is made after the four corners and straight runs
    # are joined. Use the same forty-one meridians as the casing.
    x = x1-x0
    z = (h0-l0+h1-l1)/2.
    line(-grow,base,-grow,z-inner,3)
    fillet(inner,z-inner,inner,inner,-.5*pi,3)
    line(inner,z+grow,x-upper,z+grow,6)
    fillet(x-upper,z-upper,upper,upper,0.,5)
    line(x+grow,z-upper,x+grow,lower,8)
    fillet(x-lower,lower,lower,lower,.5*pi,5)
    line(x-lower,-grow,base,-grow,7)
    fillet(base,base,base,base,pi,4)
    result = []
    for xx,zz in pts:
        u,f = sat(xx/x),zz/z
        arch = 4.*u*(1.-u)
        top = mix(h0,h1,u)+brow*arch
        foot = mix(l0,l1,smooth(u))+sill*arch
        x1 = x0+xx+(1.-sat(f))*mix(skew,-curl,u)
        dy = bow*arch-sweep*u-rake*(1.-sat(f))
        if throat:
            # The r-shaped throats on the Milton Keynes and Faenza cars
            # narrow suddenly halfway down. Roll that edge into the
            # undercut without collapsing the bottom of the duct.
            depth,lip,angle = _mm(throat)
            indent = smooth((u-.237)/.745)*smooth((.877-f)/.541)
            x1 -= depth*indent
            foot += lip*smooth((u-.318)/.567)
            dy -= angle*indent
        result.append((x1,dy,mix(foot,top,f)))
    return result


def section(d,s,st):
    spec = _spec(d)
    roll = spec['roll']
    rails = _section(st,roll,d.year==2009)
    outer = _opening(tuple(spec['intake']),tuple(spec['rim']),spec['rim'][3]*.001,
                     tuple(spec.get('throat',())))
    y = st[0]
    end = _mouth_y(d)-.034
    distance = max(.0,end-y)
    # A short rolled lip on the flat-sided V10s, a longer flowing sill on
    # high inlets. The endpoint stays full until the inner roll commences.
    tuck = .001*roll[-1]
    lean = smooth(1.-distance/max(.492,tuck+.053))
    if d.year==2009:
        # Each generator keeps its own length up to the rolled lip. Keep
        # the 75 mm outer moulding intact up to the forward limit in 3.8.4.
        lean = ratio(y,d.backY+.450,end)
        blend = smooth(lean)
        return [(s*mix(xx,x,blend),y+lean*dy,mix(zz,z,blend))
                for (xx,zz),(x,dy,z) in zip(rails,outer)]
    result = []
    for j,((xx,zz),(x,dy,z)) in enumerate(zip(rails,outer)):
        foot = smooth((j-17)/10.)*smooth((41-j)/4.)
        top = smooth(1.-distance/.176)**2.1
        low = smooth(1.-distance/tuck)
        u = mix(top,low,foot)
        result.append((s*mix(xx,x,u),y+lean*dy,mix(zz,z,u)))
    return result


def _cap(p,ring,tone,flip,ao=1.):
    """The screen weave has a constant pitch irrespective of core shape."""
    centre = tuple(sum(axis)/len(ring) for axis in zip(*ring))
    origin = min(q[0] for q in ring),min(q[2] for q in ring)
    def uv(q):
        return (q[0]-origin[0])*29,(q[2]-origin[1])*29
    first = len(p.pts)
    for a,b in zip(ring,ring[1:]+ring[:1]):
        p.poly(tone,[centre,a,b],flip,[uv(centre),uv(a),uv(b)],ao=ao)
    p.continuous(first)


def _bellmouth(d,p,s,spec,last):
    key = tuple(spec['intake'])
    rim = tuple(spec['rim'])
    a,b,l0,l1,h0,h1 = _mm(key[:6])
    x0,z0 = .5*(a+b),.25*(l0+l1+h0+h1)
    duct = spec.get('duct')
    if duct:
        # Keep the radiator core inboard of the concave return. The
        # centre of its bounding box lies below the usable cross-section
        # of several R-shaped inlet ducts.
        setback,shrink,inboard,raise_z,bank = _mm(duct)
        x0 -= inboard
        z0 += raise_z
    t = .001*rim[3]
    mouth = _mouth_y(d)
    def row(dr, setback, reduce=0., bank=0.):
        result = []
        for x,dy,z in _opening(key,rim,dr,tuple(spec.get('throat',()))):
            eta = ratio(x,a,b)
            result.append((s*mix(x,x0,reduce),mouth+dy-setback-bank*(eta-.5),
                           mix(z,z0,reduce*1.13)-.018*reduce))
        return result

    # Collar, leading edge, return and inner step. Do not lose the printed
    # upper face of the F2004M when dropping the near-camera detail band.
    lip = [last,row(.92*t,.014),row(.76*t,.003),row(.55*t,0.),
           row(.17*t,.001),row(.036*t,.004),row(0.,.011)]
    region = spec.get('lipPanel')
    marked = region or spec.get('marked',d.form.get('inletLettering'))
    if d.lod and not marked:
        lip = [lip[0],lip[2],lip[3],lip[-1]]
    coat = d.finish.side(spec.get('lip',d.form.get('inletTone','pod')),s)
    if marked:
        if not region and (d.form.get('rearAux') or d.form.get('rearPlaneText')):
            raise ValueError(f'{d.id} rear lettering already in use')
        def uv(q,u,v):
            k = round(v*(len(lip)-1))
            ring = lip[k]
            height = (1.,.959,.913,.693,.128,.045,0.)[k]
            progress = ratio(q[0],ring[5][0],ring[14][0])
            if region:
                cx,cy,w,h = _mm(region[1:])
                offset = 1.-cx if s<0 else cx
                if spec.get('cross'):
                    # The RB5's three stripes run fore/aft on the deck
                    # and continue together right over the rolled lip.
                    return offset+w*(.5-height)*s,1.-cy+h*(.5-progress)
                return offset+w*(.5-progress)*s,1.-cy+h*(height-.5)
            return (1.-progress if s>0 else progress),height
        panel = d.finish.side('@'+region[0],s) if region else '@rearLogo'
        p.grid(panel,[r[5:15] for r in lip],flip=s<0,uv=uv)
        p.grid(coat,[r[14:]+r[:6] for r in lip],flip=s<0)
    else:
        p.grid(coat,_closed(lip),flip=s<0,wrap=True,shade=lambda q,u,v:1.-.19*v*v)
    if duct:
        inside = [lip[-1],row(.0,.021,.022),
                  row(.0,setback*.521,shrink*.573,bank*.52),
                  row(.0,setback,shrink,bank)]
    else:
        inside = [lip[-1],row(.0,.026,.008),row(.0,.091,.112,.026),
                  row(.0,.168,.248,.055)]
    if d.lod==2:
        inside = [inside[0],inside[-1]]
    p.grid('weave',_closed(inside),flip=s<0,wrap=True,tile=(8,2),
           shade=lambda q,u,v:.59-.47*v)
    _cap(p,inside[-1],'duct',s<0,.53)
    if not d.lod:
        p.hose('raw',inside[1],.0018,5,closed=True)
    return inside

def _deck_skin(d,p,s,spec,rings,uv):
    """Cut the longitudinal recess of flush periscopes out of the deck.

    Preserve each original seam vertex, including all extra longitudinal
    stations. A metallic patch meets a rolled edge, then turns down into the
    open well. The pipe enters through the front face of the recess.
    """
    deck = d.finish.side('@deck',s)
    def strip(part,a,b):
        p.grid(deck,[r[a:b+1] for r in part],flip=s<0,
               uv=lambda q,u,v:uv(q,(mix(a,b,u)-3.)/11.,v))
    if 'pocket' not in spec:
        strip(rings,3,14)
        return
    x,y = _mm(spec['pipe'][:2])
    half,front,rear,depth = _mm(spec['pocket'])
    start,stop = y-rear-.073,y+front+.071
    a,b = [min(range(len(rings)),key=lambda i:abs(rings[i][6][1]-pos))
           for pos in (start,stop)]
    lo,hi = 6,14
    strip(rings[:a+1],3,14)
    strip(rings[a:b+1],3,lo)
    strip(rings[b:],3,14)
    # Use the parametric deck chart as the radial guide. Physical X changes
    # rapidly here and would make the tight rear turn fold back on itself.
    outline = [r for r in rings[a][lo:hi]]
    outline += [row[hi] for row in rings[a:b]]
    outline += list(reversed(rings[b][lo+1:hi+1]))
    outline += [row[lo] for row in reversed(rings[a+1:b+1])]
    profile = [outline] + [[] for _ in range(6)]
    for j,point in enumerate(outline):
        yy = point[1]
        col = ((j+lo) if j<hi-lo else hi if j<hi-lo+b-a else
               hi-(j-hi+lo-b+a) if j<2*(hi-lo)+b-a else lo)
        u = 2.*ratio(col,lo,hi)-1.
        v = (yy-y)/(rear+.073 if yy<y else front+.071)
        m = hypot(u,v)
        u,v = u/m,v/m
        # Slightly narrower at the rear exit. Keep the annulus within the
        # trimmed patch, where the deck dives into the gearbox fairing.
        eye = half*u*(1.+.11*v)
        dy = (rear if v<0 else front)*v
        for line,(k,h) in zip(profile[1:],((1.226,.002),(1.068,.003),
                                         (1.,.002),(.957,-.003),(.946,-.009),(.908,-depth))):
            xx = x+eye*k
            pos = y+dy*k
            z = _roof(rings,xx,pos)+h*(1. if h>=-.012 else .717+.267*v)
            line.append((s*xx,pos,z))
    liner = spec.get('lining','burnt')
    patch = spec.get('heatShield',deck)
    for j,tone in enumerate((patch,spec['pipe'][-1],'brushed','alloy','blueSteel',liner)):
        def colour(q,u,v):
            # Match the adjacent deck chart exactly at every edge of the
            # patch. Linear X is not equivalent to rail coordinate over
            # the rolled outside edge and would split lettering here.
            rail = 0.
            for k in range(3,14):
                low,high = _at(rings,q[1],k),_at(rings,q[1],k+1)
                rail = (k-3+ratio(q[0],low[0],high[0]))/11.
                if abs(q[0])<=abs(high[0]):
                    break
            return uv(q,rail,v)
        p.grid(tone,_closed(profile[j:j+2]),flip=s<0,wrap=True,
               uv=colour if j==0 and patch==deck else None)
    centre = tuple(sum(axis)/len(outline) for axis in zip(*profile[-1]))
    for q,r in zip(profile[-1],profile[-1][1:]+profile[-1][:1]):
        mat,ao = (liner,.64) if 'lining' in spec else ('shadow',.21)
        p.poly(mat,[centre,q,r],flip=s<0,ao=ao)
    if not d.lod:
        for xx,yy,zz in profile[1][::max(3,len(outline)//6)]:
            p.rod('raw',(xx,yy,zz-.002),(xx,yy,zz+.0023),.0025,steps=6)


def _side_chart(d,s,spec):
    """Side paint shared by the casing and any folded outer edge."""
    if 'nameplate' in spec:
        a,b,lo,hi = _mm(spec['nameplate'])
    else:
        a,b = max(.110,d.podY*.119),d.podY-.083
        lo,hi = d.form.get('uvSill',d.floorZ+.042),d.podTop-.006
    def uv(q,u,v):
        progress = ratio(q[1],a,b)
        height = ratio(q[2],lo,hi)
        return (progress if s>0 else 1.-progress,height)
    return uv


def _housing(d,p,s,spec,table,rings):
    """Match the original side and deck charts, including the SF02 port."""
    p.grid('matte',[r[:4] for r in rings],flip=s<0)
    first = len(p.pts)
    side = _side_chart(d,s,spec)
    mouth = _mouth_y(d)
    def deck(q,u,v):
        # On the white BARs the roundel climbs to the edge of the side
        # chart. Reuse just the flat deck field to avoid a second arc
        # separated by white paint on top of the rolled shoulder.
        visible = ratio(u,spec.get('deckInset',0)*.001,1.)
        across = visible*spec.get('deckLimit',1000)*.001
        origin = spec.get('deckStart',110)*.001
        progress = ratio(q[1],origin,mouth)*spec.get('deckLength',1000)*.001
        return (progress if s>0 else 1.-progress),1-across
    _deck_skin(d,p,s,spec,rings,deck)
    def skin(chunks,m=14,n=30):
        p.grid(d.finish.side('@pod',s),[r[m:n+1] for r in chunks],flip=s<0,uv=side,
               shade=lambda q,u,v:1.-.41*smooth((.29-q[2])/.216))
    if d.form.get('sidePort'):
        a,b = [min(range(len(table)),key=lambda i:abs(table[i][0]-t*d.podY))
               for t in d.form['sidePort'][:2]]
        i,j = 18,27
        skin(rings[:a+1])
        skin(rings[b:])
        skin(rings[a:b+1],14,i)
        skin(rings[a:b+1],j,30)
        port = [row[i:j+1] for row in rings[a:b+1]]
        exit = [[(x-.039*s,y,z) for x,y,z in row] for row in port]
        p.grid('duct',exit,flip=s<0,uv=lambda q,u,v:(q[1]*18,q[2]*18),shade=lambda q,u,v:.37)
        for k in (0,-1):
            p.grid('graphite',[port[k],exit[k]],flip=(k==0)==(s<0))
            p.grid('carbon',[[a[k],b[k]] for a,b in zip(port,exit)],flip=(s>0)==(k==0))
    else:
        skin(rings)
    inside = _bellmouth(d,p,s,spec,rings[-1])
    p.continuous(first)
    p.grid('weave',[r[30:]+[r[0]] for r in rings],flip=s<0,tile=(4,9),
           shade=lambda q,u,v:.47+.23*(1.-u))
    _cap(p,rings[0],'carbon',s>0)
    return inside


def _at(rings,y,col):
    """Position on a given casing rail, including sweep in the Y direction."""
    j = int(col)
    f = col-j
    def point(row):
        return tuple(mix(a,b,f) for a,b in zip(row[j],row[j+1]))
    a,b = 0,len(rings)-1
    while b-a>1:
        k = (a+b)//2
        if point(rings[k])[1] < y:
            a = k
        else:
            b = k
    first,last = point(rings[a]),point(rings[b])
    return tuple(mix(x,z,ratio(y,first[1],last[1])) for x,z in zip(first,last))


def _roof(rings,x,y):
    """Sample the upper surface at a lateral station, not the centreline."""
    a,b = 5,17
    while b-a>1:
        k = (a+b)//2
        if abs(_at(rings,y,k)[0]) < x:
            a = k
        else:
            b = k
    left,right = _at(rings,y,a),_at(rings,y,b)
    return mix(left[2],right[2],ratio(x,abs(left[0]),abs(right[0])))


def _vents(d,p,s,rings,spec):
    if d.lod==2:
        return
    for band in spec.get('gills',[]):
        low,high,count,i0,i1,sweep,lift = band
        a,b,rise,angle = _mm((low,high,lift,sweep))
        pitch = (b-a)/count
        paint = d.finish.side(spec.get('louvre',d.form.get('louvreTone','pod')),s)
        for j in range(count):
            flank = []
            for t in samples(d.level(11,6,3)):
                # Align to longitudinal rails. A gill on the shoulder can
                # protrude sideways almost as much as it does vertically.
                col = .1*mix(i0,i1,t)
                centre = a+(j+.21)*pitch+angle*(t-.5)+.013*sin(pi*t)
                h = .0006+rise*smooth(t/.178)*smooth((1.-t)/.178)
                theta = .5*pi*sat((col-12.)/5.)
                row = []
                for u,v in ((-.134,-.002),(-.047,.001),(0,h+.001),(.147,h+.001),
                            (.38,h*.46+.001),(.71,-.003)):
                    x,y,z = _at(rings,centre+u*pitch,col)
                    row.append((x+s*sin(theta)*v,y,z+cos(theta)*v))
                flank.append(row)
            p.grid('shadow',[r[:3] for r in flank],flip=s<0)
            p.grid(paint,[r[2:] for r in flank],flip=s<0)
            if not d.lod:
                p.hose('raw',[r[2] for r in flank],.0011,5)


def _scoop(d,p,s,spec,rings):
    """Rear-facing radiator outlet under a faired flip-up.

    The lip starts in the shoulder, wraps across a low open mouth and
    blends forward into the same deck. A recessed black ramp is visible
    behind the thin carbon return.
    """
    x,y,width,height,run,rake = _mm(spec['scoop'])
    coat = d.finish.side(spec.get('scoopTone',d.form.get('wingletTone','pod')),s)
    def strip(t,k):
        line = []
        for v in samples(d.level(15,9,6)):
            u = 2.*v-1.
            xx = x+u*width*(1.-t*.32)
            bow = (1.-abs(u)**3.62)**.426
            yy = y+run*t+rake*(1.-bow)
            seat = _roof(rings,xx,yy)
            rise = (height*bow-.006)*(1.-smooth(t))-.008*smooth(t)
            line.append((s*xx,yy,seat+rise+k*bow))
        return line
    hood = [strip(t,0.) for t in samples(d.level(8,5,3))]
    p.grid(coat,hood,flip=s<0)
    under = [hood[0],strip(.007,-.004),strip(.021,-.007),strip(.221,-.018)]
    p.grid('weave',under,flip=s>0,tile=(4,1),shade=lambda q,u,v:.91-.61*v)
    inside = [(xx,yy+.019,_roof(rings,abs(xx),yy+.019)-.017)
              for xx,yy,z in under[-1]]
    p.grid('shadow',[under[-1],inside],flip=s>0)
    if not d.lod:
        p.hose(coat,hood[0],.0024,5)


def _outlet(d,p,s,spec,rings):
    """A rolled and swept, inclined cooling chimney attached to the deck.

    A broad airfoil toe blends into a narrower, raked outlet. Keep the
    section open: the carbon return and shadow cap sit inside the outlet.
    """
    from wings import section as foil
    cx,cy,x,y,z,w,l,skew,span = _mm(spec['stack'])
    coat = d.finish.side(spec.get('stackTone',d.form.get('stackTone','pod')),s)
    xs = _roof(rings,cx,cy)
    sections = []
    steps = d.level(28,16,9)
    for t,breadth,sway in ((-.26,1.54,0.),(.016,1.46,0.),(.089,1.23,.035),(.224,1.08,.107),
                          (.554,.971,.39),(.816,.981,.752),(.955,1.014,.94),
                          (1.,1.,1.),(1.,.915,1.),(.973,.861,.964),(.817,.833,.751),(.536,.837,.38)):
        hoop = []
        for a in arc(steps):
            side = signed(sin(a),.83)*(.883+.117*cos(a))
            fore = signed(cos(a),.79)
            xx = mix(cx,x,sway)+w*breadth*side
            yy = mix(cy,y,sway)+l*breadth*fore
            # Keep the whole flange seated on the shoulder. An outboard
            # duct on a tight bottle curve otherwise cuts the printed wall.
            rail = abs(_at(rings,yy,14)[0])-.006
            taper = 1.-smooth((t-.05)/.436)
            # Shift the section centre, not each flank separately. A
            # hard clip on the outer edge would weld both sides of the
            # chimney on the narrow tails with a nine-point far LOD.
            xx -= max(.0,mix(cx,x,sway)+w*breadth-rail)*taper
            foot = _roof(rings,xx,yy)
            blend = smooth(t/.55)
            hh = mix(mix(foot,xs,blend),z,t)+skew*fore*blend
            hoop.append((s*xx,yy,hh))
        sections.append(hoop)
    p.grid(coat,sections[:9],flip=s>0,wrap=True)
    p.grid('weave',sections[8:],flip=s>0,wrap=True,tile=(4,1),
           shade=lambda q,u,v:.65-.58*v)
    p.poly('shadow',sections[-1][:-1],flip=s>0,ao=.26)
    if not d.lod:
        p.hose('raw',sections[9][:-1],.0016,5,closed=True)
    if span<=0.:
        return
    # Hot races often used the chimney as the inboard post of the
    # winglet. Place the root in the outer wall, below the slash cut.
    reach = min(.688,x+span)
    anchor = sections[5][round(steps*.25)]
    near = abs(anchor[0])-.009
    chord = min(.17,l*1.72)
    lift,rise,h,drop = -.017,.042,.035,.024
    if 'stackWing' in spec:
        chord,lift,rise,h,drop = _mm(spec['stackWing'])
    cols = []
    for u in samples(d.level(8,5,3)):
        xx = mix(near,reach,u)
        yy = anchor[1]+chord*(.443+.11*u)-.029*u*u
        zz = min(anchor[2]+lift+u*.012-.015*sin(pi*u),d.floorZ+.532)
        cols.append((s*xx,yy,zz,chord*(1.-.17*u),rise*(.548+.452*u)))
    shade = d.finish.side(spec.get('stackPlane','pod'),s) if 'stackPlane' in spec else coat
    foil(p,cols,shade,under='raw',fwd=s<0,detail=True)
    _,yy,zz,c,_ = cols[-1]
    outline = [(.06,-.008),(-.14,-drop),(-.92,-drop+.007),(-1.07,rise+.007),
               (-.969,rise+h),(-.27,.776*(rise+h)),(.04,.429*(rise+h))]
    if 'stackWing' in spec and 'wingletFace' in d.form:
        contour = d.form['wingletFace']
        fore,vertical = zip(*contour)
        outline = [(mix(-1.085,.087,ratio(dy,min(fore),max(fore))),
                    mix(-drop,rise+h,ratio(dz,min(vertical),max(vertical))))
                   for dy,dz in contour]
    outline = [(yy+dy*c,zz+dz) for dy,dz in outline]
    if 'stackPrint' in spec:
        from wings import endplate
        endplate(p,spec['stackPrint'],s,reach,outline,.006)
    else:
        wall = [(s*(reach-.004),u,v) for u,v in outline]
        plate = d.finish.side(spec['stackPlate'],s) if 'stackPlate' in spec else shade
        p.slab(plate,wall,(s*.006,0.,0.),flip=s>0)
    if d.form.get('stackStay'):
        u = _at(rings,cy+.074,12)
        p.rod('steel',u,(s*reach,yy-.63*c,zz+.009),.0044,steps=d.level(8,6,4))


def _shroud(d,p,s,spec,rings,x,y,h,sn,cs,coat,steps):
    """Raised exhaust fairing with a genuine secondary cooling passage.

    The Ferrari and contemporary derivatives exhaust the radiator space
    around the outside of the tailpipe. Loft a teardrop footprint onto
    the slashed outlet, roll the lip and close only the recessed plenum.
    The metal tube is a different surface, coaxial with the upper throat.
    """
    base,fore,tail,width,up,down = _mm(spec['shroud'])
    contour = []
    for a in arc(steps):
        u,v = sin(a),cos(a)
        spread = base*u*(1.-.234*v)
        toe = x+spread
        toe_y = y+(fore if v>=0 else tail)*v
        bed = _roof(rings,toe,toe_y)
        high = v*(up if v>=0 else down)
        contour.append((toe,toe_y,bed,width*u,high))
    shell = []
    for t,offset,scale,raise_z in ((0.,.031,1.,-.029),(.011,.026,1.,-.002),
                                  (.083,.024,1.13,.004),(.367,.022,1.087,.003),
                                  (.695,.016,1.046,.0),(.928,.009,1.017,.0),
                                  (1.,.008,1.,.0),(1.,.011,.924,.0),
                                  (1.,.018,.886,.0),(1.,.046,.864,.0),
                                  (1.,.104,.837,.0)):
        row = []
        for tx,ty,bed,dx,dz in contour:
            xx = mix(tx,x+dx*scale,t)
            pos = mix(ty,y+cs*offset+sn*dz*scale,t)
            top = h-sn*offset+cs*dz*scale
            # Keep the front slope long, the aft return relatively steep.
            height = mix(bed,top,t*(1.-.268*(1.-t)))+raise_z
            row.append((s*xx,pos,height))
        shell.append(row)
    p.grid(coat,shell[:8],flip=s>0,wrap=True)
    p.grid('blueSteel',shell[7:9],flip=s>0,wrap=True)
    p.grid('burnt',shell[8:],flip=s>0,wrap=True,shade=lambda q,u,v:.82-.48*v)
    p.poly('shadow',shell[-1][:-1],flip=s>0,ao=.26)
    if not d.lod:
        p.hose('raw',shell[8][:-1],.00145,5,closed=True)


def recess(d,y,lo,hi,profile):
    """Round the lower engine shoulder inboard of a recessed periscope.

    The cowl is built before the radiators. Locate the blend from the
    shared stations, without a mesh dependency or a Boolean operation.
    Leave the plenum, keel and height trace unchanged. The inspection
    templates in cowling.rib still apply to the resulting profile.
    """
    spec = _spec(d)
    if 'pocket' not in spec:
        return profile
    x,at = _mm(spec['pipe'][:2])
    half,lead,trail,_ = _mm(spec['pocket'])
    dy = y-at
    run = (dy-lead)/.302 if dy>0 else (-dy-trail)/.235
    if run>=1.:
        return profile
    # Broaden the retreat over the entire well, including its forward
    # flange. Smooth both ends to avoid a dimple along the engine cover.
    a,b,c = _mm(spec['crown'][1:4])
    crown = mix(a,b,ratio(y,.38,.68)) if y<.68 else mix(b,c,ratio(y,.68,1.))
    limit = x-half-.004
    sweep = 1.-smooth(run)
    out = []
    for w,t in profile:
        dz = mix(lo,hi,t)-crown
        blend = sweep*smooth((dz+.215)/.114)*smooth((.237-dz)/.138)
        gap = w-limit
        bevel = .5*(gap+hypot(gap,.022))
        out.append((w-min(w*.455,bevel)*blend,t))
    return out


def periscope(d,p,s):
    """V10/V8 exhaust exit and its teardrop, following the local shoulder.

    Heights are clearances over the crown. The metallic band is normal to
    the pipe, rather than a horizontal disk in an inclined stack.
    """
    spec = _spec(d)
    sx,sy,angle,bore,clear,finish = spec['pipe']
    x,y,r,lift = _mm((sx,sy,bore*.5,clear))
    rings = d.guide['side98'][s]
    h = _roof(rings,x,y)+lift
    a = angle*pi/180
    sn,cs = sin(a),cos(a)
    n = d.level(23,14,9)
    guard = d.finish.side(finish,s)
    # A formed aluminium shield follows the shoulder first, then turns
    # to meet the tilted rolled pipe. Leave a dark ceramic annulus.
    def outlet(t,scale,stretch=1.):
        return [(s*(x+scale*r*sin(v)),y+cs*t+scale*r*sn*cos(v)*stretch,
                 h-sn*t+scale*r*cs*cos(v)*stretch) for v in arc(n)]

    if 'pocket' in spec:
        y += .022
        stop = .044
    elif 'shroud' in spec:
        _shroud(d,p,s,spec,rings,x,y,h,sn,cs,guard,n)
        stop = .078
    else:
        # Keep the inside wall dark right to its shadow stop. A shallow,
        # rearward pipe can clear the skin at its lip and still reveal
        # body colour through the bore a few centimetres further forward.
        h = max(h,_roof(rings,x,y)+r*cs+.013)
        clearance = h-_roof(rings,x,y)-r*.947*cs-.003
        stop = min(.086,max(.011,clearance/(sn+.39*cs)))
        layers = []
        for u,k,stretch,up in ((.0,2.1,4.52,-.041),(.0,2.15,4.52,.001),
                               (.15,1.97,4.14,.012),(.558,1.51,2.69,.019)):
            layer = []
            for v,q in zip(arc(n),outlet(.066,k)):
                toe = x+r*k*sin(v)*(1.-.19*cos(v))
                pos = y+.089+stretch*r*cos(v)
                deck = _roof(rings,toe,pos)+up
                layer.append(tuple(mix(b,z,u) for b,z in zip((s*toe,pos,deck),q)))
            layers.append(layer)
        layers.extend((outlet(.049,1.371,1.35),outlet(.044,1.197,1.2),
                       outlet(.049,1.063),outlet(.082,.972)))
        p.grid(guard,layers[:6],flip=s>0,wrap=True)
        p.grid('blueSteel',layers[5:7],flip=s>0,wrap=True)
        p.grid('shadow',layers[6:],flip=s>0,wrap=True)
        if not d.lod:
            p.hose('steel',layers[5][:-1],.0015,5,closed=True)
            for xx,yy,zz in layers[2][::6]:
                p.rod('brushed',(xx,yy,zz-.002),(xx,yy,zz+.0027),.00265,steps=6)
    tube = [outlet(t,v) for t,v in ((.244,.877),(.089,.972),(.053,1.),(.014,1.),
                                     (.004,1.036),(.0,1.016),(.0,.927),(stop,.902))]
    for j,tone in enumerate(('burnt','blueSteel','burnt','brushed','steel','alloy','matte')):
        p.grid(tone,tube[j:j+2],flip=s>0,wrap=True)
    p.poly('shadow',tube[-1][:-1],flip=s>0,ao=.28)


def pods(d,p):
    from flanks import land
    spec = _spec(d)
    table = d.podStations = stations(d)
    for s in SIDES:
        rings = [land(d,section(d,s,st)) for st in table]
        d.guide.setdefault('side98',{})[s] = rings
        target = d.form.get('mirrorX',.517)+.025
        shoulder = min(rings,key=lambda row:abs(row[8][1]-d.podY+.168))
        d.guide.setdefault('mirror',{})[s] = min(shoulder[6:15],key=lambda q: abs(abs(q[0])-target))
        if 'mirrorVane' in spec:
            # pit.mirrors is assembled before flow on some callers. Use
            # the same interpolation knot as the future turning blade.
            station,run = spec['mirrorVane']
            x,y,z,chord = _mm(spec['turn'][station])
            root = s*x,d.podY+y-.001*run*chord,z-.004
            d.guide.setdefault('mirrorVane',{})[s] = root
        _housing(d,p,s,spec,table,rings)
        if 'stack' in spec:
            _outlet(d,p,s,spec,rings)
        if 'scoop' in spec:
            _scoop(d,p,s,spec,rings)
        _vents(d,p,s,rings,spec)

def _laminate(p,s,rows,tone,uv=None,dz=.0,gauge=.004,paint_back=False):
    """Two-sided curved carbon sheet with a closed perimeter."""
    back = [[(x-s*gauge,y,z-dz) for x,y,z in row] for row in rows]
    flip = (s<0) if dz and not gauge else (s>0)
    p.grid(tone,rows,flip=flip,uv=uv)
    if paint_back:
        p.grid(tone,back,flip=not flip,uv=uv,shade=lambda q,u,v:.76)
    else:
        p.grid('weave',back,flip=not flip,tile=(2,3))
    for k in (0,-1):
        p.grid('raw',[rows[k],back[k]],flip=flip==(k==0))
        p.grid('carbon',[[line[k] for line in skin] for skin in (rows,back)],
               flip=flip==(k<0))
    return back


def _board_trace(d,spec):
    """Keep the original hand-traced side contours wherever documented."""
    from paint.v10.bodywork import BOARDS
    if 'board' not in spec:
        return BOARDS.get(d.id)
    back,gap,x0,x1,h0,h1,h2,h3,h4,b0,b1 = _mm(spec['board'])
    curve = [(0.,h0,b0,.0),(.076,mix(h0,h1,.72),b0-.004,.012),
             (.212,h1,b0,.023),(.51,h2,mix(b0,b1,.32),.036),
             (.819,h3,b1,.027),(.949,mix(h3,h4,.38),b1+.004,.014),
             (1.,h4,b1+.021,0.)]
    return back,gap,d.podHalf-x0,x1,curve


def _board(d,p,s,spec):
    trace = _board_trace(d,spec)
    if not trace:
        return
    offset,gap,edge,tip,shape = trace
    rear = d.podY+offset
    front = d.wb-gap
    heel = min(d.podHalf-edge,.652)
    # The outboard side has to turn in before the front wheel exclusion.
    # This boundary moved from the wheel centre to the cockpit in 2009.
    if d.year<2009:
        kink,inner = d.wb-.817,.369
    else:
        kink,inner = d.backY+.599,.369
        front = min(front,d.backY+.862)
        tip = min(tip,.182)
    if rear>kink-.041:
        rear = kink-.041
    top = max(x[1] for x in shape)
    bottom = min(x[2] for x in shape)
    if front<=rear+.052:
        raise ValueError(f'{d.id} invalid turning board stations')
    crease = ratio(kink,rear,front)
    # Match the leading and trailing shoulder tangents independently of
    # height. Large boards behind the front tyres lean harder at the heel.
    pivot = mix(heel,tip,crease)
    pivot = min(inner-.032,pivot)
    if d.year==2009:
        pivot = min(pivot,.327)
    plan = [(0.,heel),(.45*crease,mix(heel,pivot,.393)),(crease,pivot),
            (mix(crease,1.,.616),mix(pivot,tip,.658)),(1.,tip)]
    if crease>=.996:
        plan = [(0.,heel),(.503,mix(heel,tip,.391)),(1.,tip)]
    extra = (.0,max(.005,crease-.023),crease,min(.999,crease+.04),1.)
    loft = interpolate(shape,d.level(5,3,1),extra)
    path = interpolate(plan,1,[u for u,*_ in loft])
    rows = []
    for u,h,b,bow in loft:
        y = mix(rear,front,u)
        w = min(path,key=lambda r:abs(r[0]-u))[1]+bow
        if d.year==2009 and y>d.backY+.574:
            w = min(w,.415-.7*(y-d.backY-.625)-.039)
        if d.year<2009 and y>=kink-.003:
            w = min(w,.365)
        rows.append([(s*(w+.019*t-.013*sin(pi*t)),y,mix(b,h,t))
                     for t in samples(d.level(5,3,2))])
    def uv(q,u,v):
        progress = ratio(q[1],rear,front)
        level = u if 'board' in spec or spec.get('local') else ratio(q[2],bottom,top)
        if 'boardUV' in spec:
            start,end,low,high = _mm(spec['boardUV'])
            progress,level = ratio(progress,start,end),ratio(q[2],low,high)
        return progress if s>0 else 1.-progress,level
    inside = _laminate(p,s,rows,d.finish.side('@sill',s),uv)
    toe = spec.get('shoe',78)*.001
    sole = []
    for i,r in enumerate(rows):
        x,y,z = r[0]
        u = ratio(y,rear,front)
        w = toe*(1.-.49*u+.12*sin(pi*u))
        sole.append([(x-s*w,y-.017,z+.004),(x-s*.018,y,z+.001),
                     (x+s*.015,y,z+.005)])
    shoe = d.finish.side(spec.get('shoeTone','weave'),s)
    _laminate(p,s,sole,shoe,dz=.004,gauge=0.)
    # Low aerofoil stays enter the monocoque at both levels and penetrate
    # only the inside of the board. The forward stay survives the far LOD.
    for u in ((.33,.86) if d.lod<2 else (.813,)):
        idx = round(u*(len(rows)-1))
        x,y,z = inside[idx][1]
        p.rod('graphite',(x+s*.002,y,z),(s*.129,y+.018,max(z+.014,.211)),
              .0078,.012,steps=d.level(9,6,4),oval=.41,hint=(0,0,1))
    if not d.lod:
        for index in (0,-1):
            p.hose('raw',[row[index] for row in rows],.0032,6)
    if 'splitter' in spec:
        # A second, much lower vane behind the foot. The rearward
        # element follows the board's curvature and shares the visible shoe.
        heel,chord,span,height = _mm(spec['splitter'])
        extra = []
        subset = [row for row in sole if heel <= row[0][1]-rear <= heel+chord]
        if len(subset)<2:
            subset = sole[:2]
        for j,r in enumerate(subset):
            t = j/(len(subset)-1)
            x,y,z = r[0]
            x += s*.014
            extra.append([(x,y,z-.003),(x-s*.008,y,z+.39*height),
                          (x-s*span*t,y,z+height*(.45+.53*sin(pi*t)**.54))])
        _laminate(p,s,extra,'carbon')


def _axle(d,p,s,spec):
    """Short blades on the keel, independent of the side inlet shield."""
    count,offset,length,x0,x1,h0,h1 = spec['axle']
    for j in range(count):
        blade = []
        for u in samples(d.level(12,7,3)):
            # Start at the rear end to keep the same winding as the board.
            y = d.wb-.001*(offset+length*(1.-u))-.018*j
            x = .001*mix(x0,x1,1.-u**.78)+j*.035-.018*sin(pi*u)
            if d.year==2009:
                # Reserve a separate channel for each fin when the taper
                # tightens. Clipping every vane to one plane fuses them.
                x = min(x,.24-.079*(y-d.backY-.875)-.012-.024*(count-1-j))
            elif y>=d.wb-.8:
                x = min(x,.385-.034*(count-1-j))
            z = .001*mix(h1,h0,u*u)
            foot = d.floorZ+.057+.013*j+.016*sin(pi*u)
            blade.append([(s*x,y,foot),(s*(x+.004),y,mix(foot,z,.433)),
                          (s*(x-.027),y,z)])
        _laminate(p,s,blade,'weave')
        a = blade[-2][-1]
        p.rod('carbon',a,(s*.123,a[1]+.019,max(.389,a[2]+.057)),
              .007,.011,steps=d.level(8,6,4),oval=.44)
        if not d.lod:
            p.hose('raw',[r[0] for r in blade],.0026,5)


def _tower(d,p,s,spec,rings):
    """Early 1998 only. Freestanding, single or twin supports with a fair
    foot seated on the actual shoulder and an independently swept roof.
    """
    from wings import section as foil
    f = d.form
    mid = f['towerX']
    inner,outer = (mid+sign*.5*f['towerSpan'] for sign in (-1,1))
    y,h,c = d.podY-f['towerBack'],f['towerH'],f['towerChord']
    posts = (inner,outer) if f.get('towerLegs',1)==2 else (inner,)
    coat = d.finish.side(f.get('towerPost','white'),s)
    roof = d.finish.side(f['towerTone'],s)
    edge = d.finish.side(f['towerTip'],s)
    base,rise,droop,shear = _mm(spec['tower'])
    for column in posts:
        toe = column+(-base if column==outer else f.get('towerBend',base*.27))
        seat = y+f.get('towerSweep',.045)
        foot = _roof(rings,toe,seat-.038)
        sections = []
        for t in samples(d.level(18,9,5)):
            pad = smooth(1.-t/.226)
            shoulder = smooth((t-.771)/.229)
            chord = f.get('towerFoot',.032)+.066*pad+.071*shoulder
            girth = .0049+.0081*pad+.002*shoulder
            w = mix(toe,column,1.-(1.-t)**1.39)
            lead = mix(seat,y,t)+shear*sin(pi*t)
            z = mix(foot-.027,h+.026,t)
            loop = [(s*(w+girth*sin(a)),lead-chord*(1.-cos(a))*.5,z)
                    for a in arc(d.level(15,9,5))]
            sections.append(loop)
        p.grid(coat,sections,flip=s>0,wrap=True)
        for k in (0,-1):
            p.poly(coat,sections[k][:-1],flip=(k==0)==(s<0))
        if not d.lod:
            p.hose(coat,sections[1][:-1],.00175,5,closed=True)
    span = samples(d.level(12,7,3))
    plan = [(s*mix(inner,outer,u),y-.012*u,h+rise*u-droop*sin(pi*u),
             c*(.752-.056*u),.023+.008*u) for u in span]
    foil(p,plan,roof,under=coat,t=.105,camber=.037,fwd=s<0,detail=True)
    blade = [(x,yy-c0+.013,z+dz+.012,c*.32,.017)
             for x,yy,z,c0,dz in plan]
    foil(p,blade,f.get('towerFlap',roof),under=roof,t=.084,fwd=s<0,detail=True)
    for k in (0,-1):
        x,yy,z,_,_ = plan[k]
        lead = [(x,yy+a*c,min(z+b,d.floorZ+.949)) for a,b in
                ((.065,-.016),(-.176,-.04),(-.836,-.026),(-1.073,.022),
                 (-1.053,.079),(-.328,.061),(.035,.044))]
        p.slab(edge,lead,(s*(.006 if k<0 else -.006),0.,0.),flip=(s>0)==(k<0))

def _winglet(d,p,s,spec,rings):
    """Rear-tyre winglet, including an independently leaned stanchion.

    The coloured cheek carries different lettering on several cars. Retain
    its traced outline, reducing its height locally where necessary to fit
    the box ahead of the tyre, instead of scaling the complete assembly.
    """
    from wings import section as foil, endplate
    xi,xo,y,z,c,r,slots,lean = _mm(spec['fin'])
    slotted = slots>.0015
    cap = d.floorZ+.496
    f = d.form
    colour = d.finish.side(f.get('wingletTone','pod'),s)
    panel = d.finish.side(f.get('wingletPlate',f.get('wingletTone','pod')),s)
    post = d.finish.side(f['wingletPost'],s) if f.get('wingletPost') else 'weave'
    chord = c*.732 if slotted else c
    profile = f.get('wingletFace') or [
        (.012,.024),(.011,-.013),(-.039,-.034),(-c,-.016),
        (-c-.017,r+.039),(-c*.423,r+.016)]
    y = max(y,.412-min(q[0] for q in profile),.415+c)
    z = min(z,cap-max(max(q[1] for q in profile),r+.049 if slotted else r+.009))
    # The post leans out as it rises from the tray. On a low V10 fairing
    # the toe sits in the radiator shoulder instead.
    reach = min(.696,xo)
    cols = []
    for u in samples(d.level(11,6,3)):
        w = mix(xi,reach-.003,u)
        yy = y+.017*(1.-u)+.013*sin(pi*u)
        level = z-.018*(1.-u)-.019*sin(pi*u)
        cols.append((s*w,yy,level,chord*(1.15-.15*u),r*(.73+.27*u)))
    foil(p,cols,colour,'raw',t=.103,camber=.034,fwd=s<0,detail=True)
    if slotted:
        top = [(x,yy-c0+.012,zz+rise+.011,min(.079,c*.321),.025+.007*j/(len(cols)-1))
               for j,(x,yy,zz,c0,rise) in enumerate(cols)]
        foil(p,top,colour,'carbon',t=.086,camber=.031,fwd=s<0,detail=True)
    # A swept post with a tangent foot replaces the flat rectangle. Place
    # the top inside the main foil, inboard of the printed endplate.
    # Keep the inboard post in one place at all three LOD, independent
    # of the tessellation of the upper foil.
    near_u = min(.186,.021/(reach-xi-.003))
    col = near_u*(len(cols)-1)
    j = int(col)
    w,yy,zz,c0,r0 = (mix(a,b,col-j) for a,b in zip(cols[j],cols[j+1]))
    near = abs(w)
    start = yy-.342*c0
    base = _foot(d,start)-.007
    heel = start+.053
    if near-lean<abs(_at(rings,heel,17)[0])-.011:
        # Attach the post to the shoulder when it is broad enough. Letting
        # a support pass through to the floor leaves a triangular fragment
        # visible through the lower undercut on otherwise clean bodywork.
        base = min(zz-.044,_roof(rings,near-lean,heel)-.041)
    post_rows = []
    for t in samples(d.level(11,6,3)):
        xx = near-lean*(1.-t)**1.39-.009*sin(pi*t)
        pos = start+.053*(1.-t)**1.77
        height = mix(base,zz+.454*r0,t)
        length = c0*(.513+.186*smooth(1.-t/.271)+.246*smooth((t-.72)/.28))
        row = [(s*(xx+.0042*sin(a)),pos+length*(.5*cos(a)-.107),height)
               for a in arc(d.level(12,7,5))]
        post_rows.append(row)
    p.grid(post,post_rows,flip=s>0,wrap=True)
    for k in (0,-1):
        p.poly(post,post_rows[k][:-1],flip=(k==0)==(s<0))
    polygon = [(y+dy,z+dz) for dy,dz in profile]
    if 'wingletPatch' in f:
        endplate(p,f['wingletPatch'],s,reach,polygon,.007)
    else:
        sheet = [(s*(reach-.006),yy,h) for yy,h in polygon]
        p.slab(panel,sheet,(s*.006,0.,0.),flip=s>0)
        if not d.lod:
            p.hose(panel,sheet,.00215,5,closed=True)


def _bridge(d,p,s,spec,rings,cols,shelf,colour):
    """Twin fins connecting the raised foil to the top of a flip-up.

    The BAR 006 has an open passage here. Interpolate the actual upper and
    lower surfaces so that the fronts meet even on a six-station shelf.
    The outboard fin curls outwards while the inside one lands on the roll.
    """
    inside,outside,bow = _mm(spec['bridge'])
    ribs = list(reversed(shelf))
    # Access to all shelf rails, including the last one.
    ribs = [r+[r[-1]] for r in ribs]
    last = len(shelf[0])-1
    for j,fraction in ((0,inside),(-1,outside)):
        x,y,z,c,r = cols[j]
        flare = bow if j<0 else -.63*bow
        depth = []
        for u in samples(d.level(10,6,3)):
            # Forward and rear tips of the support sweep back independently.
            chord = mix(.953,.027,u)
            y1 = y-c*chord
            z1 = z+r*chord-.012*c
            y0 = y1+.017+.042*(1.-u)
            a,_,h = _at(ribs,y0,last*fraction)
            h = max(h,_roof(rings,abs(a),y0)) if j==0 else h
            row = []
            for t in samples(d.level(8,5,3)):
                arc = sin(pi*t)
                xx = mix(a,x-s*.0025,t)+s*flare*arc
                yy = mix(y0,y1,t)-.008*arc
                row.append((xx,yy,mix(h-.004,z1,t)))
            depth.append(row)
        shade = colour
        if j==0 and 'bridgeInner' in spec:
            shade = d.finish.side(spec['bridgeInner'],s)
        _laminate(p,s,depth,shade,gauge=.005)
        if not d.lod:
            p.hose(shade,depth[-1],.0023,6)


def _tray(d,p,s,spec,rings,shelf):
    """High T blade above the roll, separate from the wheel-mounted foil.

    Reconstruct the flared, twisted centre stay seen on the BAR 003,
    Jaguar R2 and FW23. The two swept tips are tapered separately from the
    base chord to keep the outer lip thin, even at the distant LOD.
    """
    from wings import section as foil
    inner,outer,lead,z,chord,rise,dish,post,lean = _mm(spec['tray'])
    colour = d.finish.side(spec.get('trayTone',d.form.get('wingletTone','pod')),s)
    def span(u):
        xx = mix(inner,outer,u)
        roundoff = smooth(1.-u/.159)+smooth(1.-(1.-u)/.143)
        yy = lead-.016*roundoff-.014*u*u
        zz = z+.008*u-dish*sin(pi*u)
        depth = chord*(1.-.071*u)-.029*roundoff
        return s*xx,yy,zz,depth,rise*(.677+.323*u)
    # Force a sample on the stay, even on LOD2.
    station = ratio(post,inner,outer)
    us = sorted(set([station,*samples(d.level(14,8,4))]))
    cols = list(map(span,us))
    foil(p,cols,colour,'raw',t=.093,camber=.028,fwd=s<0,detail=True)
    if 'traySlot' in spec:
        shift,gap,secondary,angle = _mm(spec['traySlot'])
        lower = [(x,y-shift,h-gap,secondary*(1.-.13*j/(len(cols)-1)),angle)
                 for j,(x,y,h,c,r) in enumerate(cols)]
        foil(p,lower,colour,'raw',t=.077,camber=.024,fwd=s<0,detail=True)
    if 'bridge' in spec:
        _bridge(d,p,s,spec,rings,cols,shelf,colour)
        return
    if 'trayEnd' in spec:
        h,drop = _mm(spec['trayEnd'])
        _,y0,z0,c0,r0 = cols[-1]
        rim = [(s*(outer-.004),y0+k*c0,z0+t*r0+z)
               for k,t,z in ((.092,0.,-.006),(-.21,0.,-drop),(-1.06,1.,-drop),
                             (-1.069,1.,h),(-.261,.4,h),(.091,0.,h*.39))]
        # Refit the photographed silhouette carried by the original form
        # to the local foil chord and regulated tip heights. Keep the extra
        # vertices of the scalloped lower corners on the V8 cars.
        shape = d.form.get('wingletFace')
        if shape and d.year>=2004 and not spec.get('trayPlain'):
            long,vertical = zip(*shape)
            rim = [(s*(outer-.004),
                    y0+c0*mix(-1.093,.079,ratio(u,min(long),max(long))),
                    z0+mix(-drop,r0+h,ratio(v,min(vertical),max(vertical))))
                   for u,v in shape]
        if 'trayPrint' in spec:
            from wings import endplate
            side = [(y,z) for _,y,z in rim]
            endplate(p,spec['trayPrint'],s,outer,side,.006)
        else:
            coat = d.finish.side(spec.get('trayPlate',d.form.get('wingletPlate','pod')),s)
            p.slab(coat if shape and d.year>=2004 else colour,rim,(s*.0055,0.,0.),flip=s>0)
    if spec.get('trayStay'):
        _,tip_y,tip_z,len0,lift = cols[-2]
        x = abs(cols[-2][0])
        base = _at(rings,tip_y-.342*len0,12)
        top = (s*x,tip_y-.342*len0,tip_z+.342*lift-.024*len0)
        p.rod('graphite',(base[0],base[1],base[2]-.009),top,
              .0044,.0032,steps=d.level(8,5,4),oval=.66)
    _,yy,zz,c,r = span(station)
    tip = yy-c*.428
    x0 = post-lean
    y0 = tip+.042
    bed = _roof(rings,x0,y0)-.034
    rows = []
    for t in samples(d.level(10,6,3)):
        u = smooth(t)
        x = mix(x0,post,u)
        y = mix(y0,tip,u)
        top = zz+.428*r-.0275*c
        flare = smooth(1.-t/.436)+.871*smooth((t-.674)/.326)
        length = c*(.218+.153*flare)
        width = .0041+.0042*flare
        row = []
        for a in arc(d.level(14,8,5)):
            k = cos(a)
            q = width*sin(a)*(.913+.193*k)
            row.append((s*(x+q),y+length*k,mix(bed,top,t)+.26*r*k*t))
        rows.append(row)
    tone = d.form.get('wingletPost') if d.year>=2004 else None
    post_colour = d.finish.side(spec.get('trayPost',tone),s) if tone else colour
    p.grid(post_colour,rows,flip=s>0,wrap=True)
    for k in (0,-1):
        p.poly('raw',rows[k][:-1],flip=(k==0)==(s<0))


def _shelf(d,p,s,spec,rings):
    """The flip-up grows out of the side wall and curls over the rear tyre.

    The run, exit ramp, outboard rail, leading shoulder and terminal turn
    are independent of the detached mini wing. A narrow slot is preserved
    at the latter's trailing edge on the double-element V8 cars.
    """
    start,exit,span,crest,drop,curl = _mm(spec['flick'])
    high_line = spec.get('topFlick',False)
    colour = d.finish.side(spec.get('flickTone',d.form.get('flickTone','pod')),s)
    ribs = []
    for t in samples(d.level(22,12,6)):
        y = mix(start,exit,t)
        x,_,z = _at(rings,y,17)
        if high_line:
            z = _at(rings,y,12)[2]
        foot = abs(x)-.038-.059*smooth(t)
        t1 = smooth(t*1.74)
        tip = mix(abs(x)+.005,span,t1)
        if 'pipe' in spec:
            # Leave air above the hot outlet as well as over the bore.
            # The fairing can otherwise bridge the recessed cut-out where
            # the sidepod narrows sharply just ahead of the tyre.
            px,py = _mm(spec['pipe'][:2])
            width = spec.get('pocket',spec.get('shroud',(75,)))[0]*.001
            margin = 1.-smooth((abs(y-py)-.191)/.159)
            opening = (px+1.236*width+.014)*margin
            foot = min(tip-.036,max(foot,opening))
        high = mix(z+.013-drop,crest,t**2.178)
        root = mix(z-.034-drop,crest-.043,t**1.87)
        side = []
        for u in samples(d.level(7,4,3)):
            xx = mix(foot,tip,u)
            dz = .013*sin(pi*u)*t1
            side.append((s*xx,y,mix(root,high,u)-dz))
        ribs.append(side)
    # On a few cars the large side motif continues uninterrupted over
    # the radiator flip-up. Project its painted face in the same space.
    if spec.get('fold'):
        _laminate(p,s,list(reversed(ribs)),d.finish.side('@pod',s),
                  _side_chart(d,s,spec),dz=.004,gauge=0.,paint_back=True)
    else:
        _laminate(p,s,list(reversed(ribs)),colour,dz=.006,gauge=0.,
                  paint_back=spec.get('backPaint',False))
    if curl>.001:
        # Thicken the fin at the tip. Use non-zero height at the leading
        # edge so that it remains valid at the lowest tessellation level.
        lip = ribs[len(ribs)//2:]
        out = []
        for row,t in zip(lip,samples(len(lip)-1)):
            x,y,z = row[-1]
            out.append([(x,y,z-.003),(x-s*.007,y,z+.004+curl*t*t)])
        _laminate(p,s,list(reversed(out)),colour)
    if not d.lod:
        p.hose(colour,[row[-1] for row in ribs],.0028,5)
    if 'skirt' in spec:
        # Broad outer cheek on the later integral flip-ups. The lower edge
        # starts tangent to the roll, then hangs over the black outlet.
        depth,slant,end = _mm(spec['skirt'])
        skirt = []
        for j,r in enumerate(ribs):
            x,y,z = r[-1]
            u = j/(len(ribs)-1)
            h = .009+depth*smooth(u*.963)+end*u
            skirt.append([(x-s*.001,y,z-.001),
                          (x-s*.004,y+.243*slant*u,z-.43*h),
                          (x-s*.018,y+slant*u,z-h)])
        skin = [list(reversed(r)) for r in reversed(skirt)]
        if 'skirtPrint' in spec:
            # The Bridgestone, FIAT or tyre number belongs to the outer
            # cheek, not the top surface of the main sidepod.
            patch,start,stop,a,b,lo,hi = spec['skirtPrint']
            def label(q,u,v):
                t = ratio(q[1],.001*start,.001*stop)
                progress = .001*mix(a,b,t)
                return progress if s>0 else 1.-progress,.001*mix(lo,hi,u)
            _laminate(p,s,skin,d.finish.side('@'+patch,s),label)
        else:
            _laminate(p,s,skin,colour)
    if spec.get('stay'):
        stay = ribs[round(.653*(len(ribs)-1))][-2]
        base = _foot(d,stay[1])-.006
        foot = (stay[0],stay[1],base)
        if spec.get('fork'):
            # Thin three-way support under the lower edge of the RB1.
            foot = (stay[0]-s*.013,stay[1],mix(base,stay[2],.281))
            for spread in (-1,0,1):
                y = stay[1]+.045*spread
                toe = (stay[0]-s*(.026+.008*spread),y,_foot(d,y)-.006)
                p.rod('graphite',toe,foot,.008,.006,steps=d.level(7,5,4),
                      oval=.271,hint=(1,0,0))
        p.rod('graphite',foot,stay,.017,.01,steps=d.level(8,6,4),oval=.225,hint=(1,0,0))
    return ribs


def _screen(d,p,s,spec,rings):
    """Open or suspended vertical guide beside the duct, with a folded cap.

    A blade carrying a mirror is a separate load path from the inboard
    mirror stanchion. Its attachment point is published by pods().
    """
    data = spec['turn']
    # Coordinates are independent ordinates. Parameterise them by length,
    # not X (which doubles back around the upper crook).
    rows = []
    t = .0
    for point in data:
        x,dy,z,c = _mm(point)
        if rows:
            _,xp,yp,zp,_ = rows[-1]
            t += hypot(x-xp,dy-yp,z-zp)
        rows.append((t,x,dy,z,c))
    ribs = spline(rows,d.level(4,3,1))
    top = max(r[3] for r in rows)
    low = min(r[3] for r in rows)
    coat = d.finish.side(spec.get('screenTone',d.form.get('fenceTone','base')),s)
    printed = spec.get('stamp')
    skin = d.finish.side('@coverTop',s) if printed else coat
    wall,inside = [],[]
    count = d.level(11,6,3)
    for j,(_,x,dy,z,c) in enumerate(ribs):
        u = ribs[max(j-1,0)]
        v = ribs[min(j+1,len(ribs)-1)]
        dx,dz = v[1]-u[1],v[3]-u[3]
        scale = max(.0001,hypot(dx,dz))
        nx,nz = dz/scale,-dx/scale
        outside,inside_row = [],[]
        for f in samples(count):
            angle = pi*f
            fraction = .5-.5*cos(angle)
            y = d.podY+dy+c*(fraction-1.)
            camber = .0065*sin(pi*fraction)
            thickness = .00135+.005*sin(angle)
            for row,sign in ((outside,1.),(inside_row,-1.)):
                dist = camber+sign*thickness
                row.append((s*(x+nx*dist),y,z+nz*dist))
        wall.append(outside)
        inside.append(inside_row)
    def uv(q,u,v):
        prog = .5-.5*cos(pi*u)
        return (prog if s>0 or printed=='same' else 1.-prog,ratio(q[2],low,top))
    p.grid(skin,wall,flip=s<0,uv=uv)
    p.grid(coat,inside,flip=s>0)
    for k in (0,-1):
        p.grid(coat,[wall[k],inside[k]],flip=(s>0)==(k==0))
        p.grid(coat,[[r[k] for r in shell] for shell in (wall,inside)],
               flip=(s>0)==(k<0))
    if 'tab' in spec:
        # The small transverse tab on the foot of the VJM02 turns both
        # inboard and outboard. Its chord stays inside the same window
        # as the blade. No part of it spans the radiator opening.
        from wings import section
        station,reach,tip = spec['tab']
        x,dy,z,c = _mm(data[station])
        ribs = []
        for f in samples(d.level(9,5,3)):
            pos = x+.001*mix(-reach,tip,f)
            y = d.podY+dy-.006-.031*(1-f)**2
            chord = min(y-d.backY-.454,c*(.66+.359*sin(pi*f)))
            ribs.append((s*pos,y,z-.007+.013*f,chord,.008))
        section(p,ribs[::s],coat,coat,t=.068,camber=.037,detail=True)
    # The hanger runs back and down onto the shoulder. Pick the installed
    # deck station, not the height of the air inlet.
    a = inside[-1][count//3]
    y = d.backY+.459 if d.year==2009 else d.podY-.258
    b = _at(rings,y,16 if abs(a[0])>.642 else 11)
    p.rod(coat,a,(b[0],b[1],b[2]-.008),.013,.018,steps=d.level(9,6,4),
          oval=.461,hint=(1,0,0))
    if low>.152:
        a = inside[0][max(count//4,1)]
        b = _at(rings,d.podY-.323,21)
        p.rod('graphite',a,(b[0]-s*.014,b[1],b[2]),.009,.013,
              steps=d.level(8,5,4),oval=.41,hint=(0,0,1))
    if not d.lod:
        p.hose(coat,[r[-1] for r in wall],.0017,5)


def _spine(d,p,s,stations,colour):
    """High swept longitudinal wing on the late V8s.

    In a three-quarter view the wing joining the outer turning vane to
    the cooling tower can resemble the top of the sidepod itself. The
    underside is open. Loft its twisted foil independently of the deck,
    with a small leading radius and a narrow carbon edge on the inside.
    """
    rings = []
    data = [_mm(row) for row in stations]
    for y,x,z,depth,thick,cant in spline(data,d.level(4,3,1)):
        rib = []
        for angle in arc(d.level(16,10,7)):
            q = cos(angle)
            # Rounded leading section, then a thinner inboard lip.
            width = thick*sin(angle)*(.861+.171*q)
            xx = x+cant*q+width
            rib.append((s*xx,y,z+depth*q))
        rings.append(rib)
    p.grid(d.finish.side(colour,s),rings,flip=s<0,wrap=True,
           shade=lambda q,u,v:1.-.143*(.5-.5*cos(2*pi*u)))
    for k in (0,-1):
        p.poly('weave',rings[k][:-1],flip=(k==0)==(s>0))
    if not d.lod:
        p.hose('raw',[r[8] for r in rings],.00103,5)


def flow(d,p,s):
    spec = _spec(d)
    rings = d.guide['side98'][s]
    _board(d,p,s,spec)
    if 'tower' in spec:
        _tower(d,p,s,spec,rings)
    if 'fin' in spec:
        _winglet(d,p,s,spec,rings)
    shelf = _shelf(d,p,s,spec,rings) if 'flick' in spec else None
    if 'tray' in spec:
        _tray(d,p,s,spec,rings,shelf)
    if 'flick2' in spec:
        # A second aerodynamic surface below or above the primary one,
        # with its own leading edge, curl, exit height and paint.
        extra = {k:spec[k] for k in ('pipe','pocket','shroud','nameplate') if k in spec}
        extra.update(flick=spec['flick2'],flickTone=spec.get('secondTone','pod'),
                     fold=spec.get('fold2'),topFlick=spec.get('topFlick2'))
        _shelf(d,p,s,extra,rings)
    if 'turn' in spec:
        _screen(d,p,s,spec,rings)
    if 'axle' in spec:
        _axle(d,p,s,spec)
    if 'rail' in spec:
        _spine(d,p,s,spec['rail'],spec.get('railTone','base'))
    if 'rail2' in spec:
        _spine(d,p,s,spec['rail2'],spec.get('railTone2','base'))
