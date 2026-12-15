"""Neutral Y250 profile and front wing construction guides for the stepped floor.

FIA Drawings 7. Coordinates (mm) are offsets forward and up from the
*lower* trailing corner, digitised knots around the section, not chord
fractions. Both surfaces share a rounded leading point. The bevel closing
the trailing edge is slightly swept back. The two sides of the neutral zone
have the same incidence. After 2016 only the plan projection changes.
"""
from functools import lru_cache
import math

# The references in envelopes.json are indexed by year. Drawing 7 is on
# pp. 67 (2009), 74 (2011), 81 (2015), 96 (2017), 105 (2019), 115 (2021).
# Starting at the upper and lower trailing edges, respectively.
UPPER=(
    (-.137,1.955),(1.135,2.353),(4.804,3.499),(9.710,5.013),
    (17.578,7.412),(26.557,10.093),(36.359,12.927),(46.779,15.817),
    (57.651,18.663),(68.844,21.386),(80.239,23.911),(91.745,26.187),
    (103.258,28.171),(114.705,29.846),(126.006,31.209),(137.088,32.257),
    (147.886,33.),(158.335,33.474),(168.375,33.711),(173.224,33.741),
    (177.949,33.719),(184.792,33.580),(191.322,33.319),(197.519,32.938),
    (203.361,32.432),(208.834,31.805),(213.911,31.053),(218.579,30.185),
    (222.823,29.190),(226.618,28.076),(229.955,26.846),(232.808,25.498),
    (235.173,24.031),(236.464,22.995),(237.522,21.906),(238.349,20.757),
    (238.936,19.631),(239.274,18.299),(239.347,17.719),(239.357,17.134))
LOWER=(
    (0.,0.),(2.398,-.398),(6.681,-1.097),(12.078,-1.963),(18.302,-2.939),
    (25.159,-3.987),(32.524,-5.064),(40.295,-6.144),(48.388,-7.198),
    (56.726,-8.191),(65.254,-9.099),(73.910,-9.893),(82.650,-10.557),
    (91.431,-11.073),(100.205,-11.426),(108.944,-11.617),(114.728,-11.650),
    (120.471,-11.609),(128.986,-11.414),(137.354,-11.058),(145.547,-10.557),
    (153.542,-9.918),(161.316,-9.158),(168.842,-8.303),(176.098,-7.350),
    (183.059,-6.318),(189.713,-5.199),(196.029,-4.008),(201.991,-2.741),
    (207.580,-1.404),(212.778,-.002),(217.563,1.472),(221.919,3.003),
    (225.833,4.596),(229.283,6.245),(232.251,7.948),(234.723,9.697),
    (236.092,10.887),(237.226,12.093),(238.123,13.319),(238.781,14.572),
    (239.192,15.768),(239.313,16.365),(239.357,17.134))

CHORD=.239357
LE=.103784
LOW_TE=.08665
RISE=LOW_TE+.0009775-LE
HALF=.25


def diagonal(year):
    if year<2017:
        return 1.,0.
    return (1.2,2/9) if year<2019 else (1.225,.2)


def outline(year,x):
    """Y in front of XF. A radius 500 tangent to the two diagonal half-lines."""
    end,m=diagonal(year)
    if not m:
        return end
    den=math.hypot(1.,m)
    u=abs(x)
    return end-(.5*den-math.sqrt(.25-u*u) if u<.5*m/den else m*u)


def edge(year,x):
    # Slightly inside the unilateral tolerance to allow glTF quantisation.
    return outline(year,x)-.00045


def box(year,datum):
    """Vertical bounds outside Y250, metres from the ground."""
    if year<1995:
        return None
    if year<=2000:
        return (datum+.05,datum+.25)
    if year<=2004:
        return (datum+.10,datum+.30)
    if year<=2008:
        return (datum+.15,datum+.35)
    return (datum+.075,datum+(.3 if year>=2019 else .275))


def distance(p,a,b):
    x,z=b[0]-a[0],b[1]-a[1]
    u,v=p[0]-a[0],p[1]-a[1]
    f=max(0.,min(1.,(x*u+z*v)/(x*x+z*z)))
    return math.hypot(u-x*f,v-z*f)


def reduce_line(points,tolerance):
    if len(points)<3:
        return list(points)
    err,split=max((distance(p,points[0],points[-1]),i)
                  for i,p in enumerate(points[1:-1],1))
    if err<=tolerance:
        return [points[0],points[-1]]
    return reduce_line(points[:split+1],tolerance)[:-1]+reduce_line(points[split:],tolerance)


@lru_cache(maxsize=6)
def surface(lod,upper):
    """Pairs of chord fraction and section height above the reference plane."""
    data=UPPER if upper else LOWER
    knots=reduce_line(data,(0.,.106,.266)[lod])
    return tuple((1-x/(CHORD*1000),LOW_TE+z*.001) for x,z in reversed(knots))


def centre(d,part,material):
    """Keep chord, incidence and radius independent of axle length or nose tip."""
    _,m=diagonal(d.year)
    join=.5*m/math.hypot(1.,m)
    steps=d.level(10,6,4)
    if m:
        pos=[join*i/steps for i in range(-steps,steps+1)]
        pos=[-HALF]+pos+[HALF]
    else:
        pos=[-HALF,0.,HALF]
    d.neutral_grid=[]
    for top in (True,False):
        rows=[[(x,d.wb+edge(d.year,x)-f*CHORD,d.floorZ+z) for x in pos]
              for f,z in surface(d.lod,top)]
        d.neutral_grid.append((part.name,len(part.pts),len(rows),len(pos)))
        part.grid(material if top else 'carbon',rows,flip=top)
    te=[(x,d.wb+edge(d.year,x)-CHORD,d.floorZ+LOW_TE) for x in pos]
    part.grid('raw',[te,[(x,y-.000137,z+.001955) for x,y,z in te]])
    d.aero_section['neutral']={'leadingMm':round(1000*edge(d.year,0),3),
                                'spanMm':500,'radiusMm':500 if m else None,
                                'chordMm':239.357,'lowerTE':86.650,
                                'rows':[len(surface(d.lod,kind)) for kind in (True,False)]}


def blend(x):
    """Transition to the team's mainplane just outside the spec section."""
    t=max(0.,min(1.,(abs(x)-HALF)/.084))
    return t*t*(3-2*t)


def slew(data,u,i):
    """Shape-preserving cubic through sampled leading-edge stations.

    No kinks between adjacent profiles and no excursion beyond a measured
    crest. A zero-weighted derivative is used at the centre of symmetry.
    """
    if u<=data[0][0]:
        return data[0][i]
    if u>=data[-1][0]:
        return data[-1][i]
    def gradient(j):
        a,b=data[j],data[j+1]
        return (b[i]-a[i])/(b[0]-a[0])
    def tangent(j):
        if j==0:
            return 0.
        if j==len(data)-1:
            return gradient(j-1)
        p,q=gradient(j-1),gradient(j)
        if p*q<=0:
            return 0.
        a,b=data[j][0]-data[j-1][0],data[j+1][0]-data[j][0]
        return 3*(a+b)/((a+2*b)/p+(2*a+b)/q)
    k=next(j for j in range(len(data)-1) if u<=data[j+1][0])
    a,b=data[k],data[k+1]
    h=b[0]-a[0]
    t=(u-a[0])/h
    return (a[i]+(b[i]-a[i])*t*t*(3-2*t)
            +h*t*(1-t)*((1-t)*tangent(k)-t*tangent(k+1)))

def envelope(d,raw,frac,half):
    """Fit the leading edge, preserving the measured arch of the mainplane.

    Flap stations are free outside the neutral zone. The rise between centre
    and shoulder before 2009 sits inside the 250 mm exception.
    """
    y=d.year
    lead,h=raw(d,frac)
    if y<1995:
        return lead,h
    low,high=box(y,d.floorZ)
    x=abs(frac)*half
    if y>=2009 and x<=HALF:
        return d.wb+edge(y,x),d.floorZ+LE
    # Anchor the trough to the lowest permissible underside plus the
    # measured foil thickness. Don't clip entire runs of the leading edge
    # flat at the lower limit.
    data=d.form.get('frontStations')
    trough=min((v[2] for v in data if v[0]*half>=.244),default=h) if data else h
    if y>=2009:
        w=blend(x)
        h=max(low+.010,h+low+.010-trough)
        h=min(high-.142,h)
        # 2017+ diagonal bound. Leave room for the tip return on the endplate.
        # The leading edge continues the central sweep before it turns aft.
        high_y=d.wb+edge(y,x)
        outer=max(0.,min(1.,(frac-.82)/.18))
        forward=high_y-.023*outer*outer
        lead=min(lead,forward)
        lead=max(lead,high_y-(.093 if y<2017 else .055))
        lead=high_y+(lead-high_y)*w
        z=d.floorZ+LE
        return lead,z+(h-z)*w
    # The 1995-2000 wide, low blade is usually continuous across the nose.
    # From 2001 onwards turn the inboard part down into the lower valley.
    w=max(0.,min(1.,(x-.078)/.165)) if y>=2001 else 1.
    w=w*w*(3.-2*w)
    floor=low+.016
    shift=max(0.,floor-trough)
    lift=max(floor,h+shift)
    if y>=2005:
        h=max(h,d.floorZ+.066)
    return lead,min(high-.129,h+(lift-h)*w)


def rise_limit(h,rise,upper,leaves):
    # Room for the radiused trailing point on every flap and the mounting
    # slot. Defer the exact spacing to hinges.stacked_blade.
    return min(rise,upper-h-.014-.015*leaves)


def neutral_skin(a,f,z0,nominal):
    x,y,z,ch,h=a
    weight=blend(x)
    # Preserve the tiny trailing bevel on the last upper point as well.
    _,y1,z1=nominal
    y0=y-f*ch
    z0=z+f*h+(z0-(LE+RISE*f))
    return (x,y0+weight*(y1-y0),z0+weight*(z1-z0))


def pylon_z(d,x,y):
    # Land the flange inside the cambered section at its own y coordinate.
    points=surface(d.lod,True)
    frac=(edge(d.year,x)+d.wb-y)/CHORD
    if not -.002<frac<1.002:
        raise ValueError(f'{d.id} pylon beyond Drawing 7 ({frac:.3f})')
    for (a,z),(b,h) in zip(points,points[1:]):
        if frac<=b:
            return d.floorZ+z+(h-z)*(frac-a)/(b-a)-.004
    return d.floorZ+LOW_TE
