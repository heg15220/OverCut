"""Offline fitting of the working slot, using sampled aerofoil skins in metres.

The reference pivot and every span station live in the Blender frame. Only
the fitted angle and the hinge vector (converted to glTF) travel to the game.
The DRS cap is a maximum opening, not an extra travel added to a closed gap.
"""
import math
from functools import lru_cache

import numpy as np
from design import DATA, load
from wings import foil_thickness

ERA=load(DATA/'balance/cameras.json')['aeroFlaps']


@lru_cache(maxsize=24)
def thickness(t,n):
    f=(1-np.cos(np.linspace(0,math.pi,n+1)))*.5
    return f,[foil_thickness(v,t) for v in f]


def skin(cols,shape,sign,n):
    _,y,z,c,r=cols.T[:,:,None]
    t,camber=shape
    if callable(t):
        f,base=thickness(1.,n)
        ratios=np.asarray([t(col) for col in cols])[:,None]
        h=.0036+(np.asarray(base)-.0036)*ratios
    else:
        f,h=thickness(t,n)
    return np.stack((y-c*f,z+r*f+c*(sign*np.asarray(h)-4*camber*f*(1.-f))),axis=-1)


def sample(cols,xs):
    source=np.asarray(cols)
    if source[0,0]>source[-1,0]:
        source=source[::-1]
    return np.array([np.interp(xs,source[:,0],values) for values in source.T]).T


def point_edge(a,b):
    # Point to line segment distance, including each end of the segment.
    rel=a[:,:,None,:]-b[:,None,:-1,:]
    delta=np.diff(b,axis=1)[:,None,:,:]
    dot=lambda a,b:np.einsum('...i,...i->...',a,b)
    u=np.clip(dot(rel,delta)/np.maximum(1e-14,dot(delta,delta)),0.,1.)
    gap=rel-u[:,:,:,None]*delta
    return dot(gap,gap).min(axis=(1,2))


def nearest(low,high):
    return np.sqrt(np.minimum(point_edge(low,high),point_edge(high,low)))


def fit_slot(lower,upper,shape1,shape2,opening,counts=(10,10)):
    """Match the closed slot by moving the leading edge, keeping the lip fixed."""
    u=np.array(upper,dtype=float)
    a=skin(sample(lower,u[:,0]),shape1,1,counts[0])[:,-5:]
    for _ in range(4):
        b=skin(u,shape2,-1,counts[1])[:,:5]
        offset=opening-nearest(a,b)
        if max(abs(offset))<.000025:
            break
        u[:,2]+=offset
        u[:,4]-=offset
    return [tuple(float(t) for t in v) for v in u]


def stacked_blade(lower,blade,first,desired,shapes=None,main_skin=None):
    """Inter-element clearance, including the thickness of the adjacent lips.
    Keep the traced trailing line where possible. Raise the lip gently when
    the estimated stack would otherwise fold a profile back through its slot.
    """
    a=(.096,.034) if first else (.066,.031)
    b=(.066,.031)
    if shapes:
        a,b=shapes
    # The leading edge of each flap overlaps the previous trailing edge.
    # In a very flat outwash tip leave at least a shallow positive incidence.
    u=np.array(blade,dtype=float)
    previous=np.array(lower,dtype=float)
    target=u[:,2]+u[:,4]
    lip=previous[:,1]-previous[:,3]
    u[:,1]=lip+np.clip(u[:,1]-lip,.001,np.minimum(.021,.44*u[:,3]))
    u[:,2]=previous[:,2]+previous[:,4]+desired
    base=skin(previous,a,1,10 if first else 6) if main_skin is None else (
        np.asarray(main_skin,dtype=float).transpose(1,0,2)[:,:,1:])
    for _ in range(9):
        u[:,4]=np.maximum(u[:,3]*.035,target-u[:,2])
        gap=nearest(base,skin(u,b,-1,6))
        offset=desired-gap
        if max(abs(offset))<.000015:
            break
        u[:,2]+=offset
    result=[tuple(float(t) for t in row) for row in u]
    return result,[round(1000*float(f(gap)),2) for f in (np.min,np.max)]


def rotate(points,pivot,ang):
    mat=np.array(((math.cos(ang),math.sin(ang)),(-math.sin(ang),math.cos(ang))))
    return (points-pivot)@mat+pivot


def calibrate(d,lower,upper,shape1,shape2,pivot,max_span,active_pair=None):
    """Use the worst opening of the whole regulated span, with margin for
    glTF quantisation. Open mode on the 2026 cars targets reduced incidence.
    There is no 85 mm DRS travel target on that design.
    """
    half=min(lower[-1][0],upper[-1][0],max_span)
    xs=np.unique([0.,half]+[abs(q[0]) for q in lower+upper if 0.<q[0]<half])
    a=skin(sample(lower,xs),shape1,1,10)
    b=skin(sample(upper,xs),shape2,-1,10)
    origin=np.asarray(pivot[1:])
    def gap(angle):
        return nearest(a,rotate(b,origin,angle))
    mount=d.mounts['rear']
    era=next(q for q in ERA['byEra'] if q['from']<=d.year<=q['to'])
    high=ERA['maxRearAngleRad']
    if active_pair is None:
        target=era['rear']['gapMm']*.001-.00125
        lo=0.
        for _ in range(11):
            angle=(lo+high)*.5
            if gap(angle).max()>target:
                high=angle
            else:
                lo=angle
        angle=lo
    else:
        chord,rise=active_pair
        angle=max(.065,min(high,math.atan2(rise,chord)-.017))
    mount['angleRad']=round(angle,6)
    def interval(v):
        return [round(float(f(v))*1000,2) for f in (np.min,np.max)]
    d.slot={'closedMm':interval(gap(0.)),'openMm':interval(gap(angle)),
            'samples':len(xs),'halfSpanMm':round(half*1000,2),
            'mechanism':era['kind'],'pivot':list(pivot)}
    if active_pair is None:
        d.slot['maxGapMm']=era['rear']['gapMm']


def inclined_axis(a,b):
    """Place both front hinge bearings on the surface camber line."""
    def bearing(col):
        x,y,z,ch,h=col
        at=.018/ch
        return (x,y-.018,z+at*h-.032*ch*4*at*(1-at))
    a,b=bearing(a),bearing(b)
    if a[0]>b[0]:
        a,b=b,a
    x,y,z=(v-u for u,v in zip(a,b))
    n=math.sqrt(x*x+y*y+z*z)
    centre=tuple((u+v)*.5 for u,v in zip(a,b))
    return centre,[round(u/n,7) for u in (x,z,-y)],[a,b]


def forward_travel(lower,upper,lower_shape,bearings,desired):
    """Measure the slot of a moving, swept half-wing about the actual pin line.
    Intersect the rotated chord strips with fixed span stations. Comparing just
    the two end ribs can miss contact halfway through a scalloped blade.
    """
    a,b=np.asarray(bearings)
    axis=(b-a)/np.linalg.norm(b-a)
    right=sorted(upper)
    cols=np.asarray(right)
    fixed_shape=skin(sample(lower,cols[:,0]),lower_shape,1,10)
    skin2=skin(cols,(.064,.032),-1,10)
    xyz=np.concatenate((np.broadcast_to(cols[:,None,:1],skin2.shape[:2]+(1,)),skin2),axis=-1)
    radii=xyz-a
    radial=np.cross(axis,radii)
    inward=np.cross(axis,radial)
    def at(theta):
        deformed=xyz+math.sin(theta)*radial+(1.-math.cos(theta))*inward
        same=np.array([[np.interp(cols[:,0],rib[:,0],rib[:,i]) for i in (1,2)]
                       for rib in deformed.transpose(1,0,2)]).transpose(2,0,1)
        clear=nearest(fixed_shape,same)
        return [round(1000*float(f(clear)),2) for f in (np.min,np.max)]
    closed=at(0.)
    # Keep a visible slot and an allowance for quantisation on all LODs.
    theta=desired
    while theta>.05 and min(at(theta)[0],at(theta*.5)[0])<3.:
        theta*=.86
    return round(theta,6),{'closedMm':closed,'openMm':at(theta)}
