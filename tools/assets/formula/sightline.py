"""Audit of historic transverse measurements. No image processing or downloads.

Points are pixel coordinates in the indicated letterboxed frame. Wheel pairs
refer to the centres at the axle, except for the explicit inner-shoulder
baseline on the close crop of the ORE-1 (no visible front axle). Endplate
points are a homologous pair, preferably high and aft. mm are used throughout.

A transverse segment scales as f / depth. Its reciprocal scale is affine
along the chassis and vertical axes in a pinhole camera. Estimate the first
term from two known tracks, the second from their vertical separation. This
approximation is only for nearly axial frames. For long lenses or oblique
views where the plates and axle are roughly parallel in the image, the local
projected track is a more robust scale. Allow extra error in that case.
"""
import math
from statistics import median


def centre(points):
    return [(x+y)*.5 for x,y in zip(points[:2],points[2:])]


def distance(points):
    return math.dist(points[:2],points[2:])


def aft_span(frame):
    f,r,edges=frame['front'],frame['rear'],frame['edges']
    m=frame['basisMm']
    if frame['view']=='diameter':
        return m['guideDiameter']*distance(edges)/median(frame['rearTyresPx'])
    if frame['view']=='inner':
        return (m['trackRear']-m['guideSection'])*distance(edges)/distance(r)
    a=m['trackFront']/distance(f)
    b=m['trackRear']/distance(r)
    if frame['view']=='distant':
        return b*distance(edges)
    if frame['view'] not in ('front','rear'):
        raise ValueError('unsupported span projection')
    wb=m['wheelbase']
    gradient=(a-b)/wb
    if (frame['view']=='rear') != (gradient>0):
        raise ValueError('wheel scale inconsistent with camera position')
    midpoint=frame['frame'][1]/2
    delta=(centre(f)[1]-midpoint)*a-(centre(r)[1]-midpoint)*b
    pitch=math.asin(abs(delta)/wb)
    scale=b-gradient*m['rear']-abs(gradient)*math.tan(pitch)*(m['topR']-m['hubR'])
    if not b*.55<scale<b*1.35:
        raise ValueError('extreme foreshortening, need a different frame')
    return scale*distance(edges)


def observation(frames):
    """Report the reading before construction bounds, rounded to 5 mm.
    The error allowance covers manual picks, perspective and substitutions
    of wheels on museum cars. Retain the larger of that and inter-view scatter.
    """
    estimates=[aft_span(f) for f in frames]
    mm=round(median(estimates)/5)*5
    error=max(f['allowance'] for f in frames)
    for value in estimates:
        error=max(error, math.ceil(abs(mm-value)/5)*5)
    return [mm,error,frames[0]['source']]
