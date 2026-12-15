"""Engine cover sections and longitudinal datums for the Blender fleet.

Blender Y points forward from XR, Z is height above ground, in metres.
The FIA side-view constructions use height above the reference plane. Neither
the driver's head, the roll structure nor the TV pod defines the cover roof.
See research/aero/README.md for article numbers and limitations (RF-3D-05).
"""
from bisect import bisect_right
from math import ceil, hypot
import numpy as np
from forebody import gradients


def blend(a,b,t):
    return a+(b-a)*t


def fraction(t,lo,hi):
    return min(1.,max(0.,(t-lo)/(hi-lo)))


def smooth(t):
    return t*t*(3.-2.*t)


def lookup(knots,y):
    i=max(0,min(len(knots)-2,bisect_right(knots,(y,float('inf')))-1))
    (a,b),(c,e)=knots[i:i+2]
    return blend(b,e,fraction(y,a,c))


class Envelope:
    """Upper and lower construction lines in side view, inclusive of floor Z.

    The thin central blade and the much wider engine shoulders do not have
    the same height limit. In particular 2026 is not a scaled 2022 cover.
    """
    def __init__(self,d):
        year=self.year=d.year
        self.floor=d.floorZ
        self.xc=d.backY
        self.required=self.bulk=self.ceiling=()
        self.stations=()
        if year<1995:
            return

        def ground(*values):
            return tuple((y,z+self.floor) for y,z in values)

        if year<=2003:
            # Until 1997 the vertex follows the front face of the rear hoop.
            # Estimate this station from the inlet when there is no drawing.
            rear=d.radR if year<=1998 else .330
            apex=(self.xc+.024+d.form.get('intakeLead',0.)-.250 if year<=1996
                  else rear+1. if year<=1998 else 1.330)
            self.required=ground((rear,.550),(apex,.940))
            if year>=1997:
                self.ceiling=ground((rear,.600),(rear+.700,.950),(apex,.950))
            else:
                self.ceiling=ground((rear,.950),(apex,.950))
            self.bulk=self.ceiling
        elif year<=2021:
            rear=.050 if year>=2009 else 0.
            self.required=ground((rear,.550),(1.,.925),(1.330,.925))
            # The diagonal is also the boundary of the 125 mm strip.
            self.bulk=self.required
            if year>=2018:
                self.ceiling=ground((0.,.650),(.300*(1.-rear)/.375,.950),(1.33,.950))
            else:
                self.ceiling=ground((rear,.950),(1.33,.950))
        elif year<=2025:
            a,b=self.xc-.600,self.xc-.300
            # 2022 issue 12 uses the first mask with 1 mm clearance.
            rear,edge,crest=(.051,.730,.969) if year==2022 else (.053,.727,.967)
            self.required=ground((rear,.500),(.199,.550),(.200,edge),(.325,edge),(b,crest))
            self.bulk=ground((.050,.580),(a,.970),(b,.970))
            # Inboard of Y=25 the allowed volume is the union with §16.8.
            self.ceiling=ground((.050,.500),(.200,.735),(a,.970),(b,.970))
        else:
            a,b=self.xc-.500,self.xc-.320
            self.required=ground((.053,.570),(.075,.575),(.150,.815),(.475,.850),
                                 (1.,.955),(b,.967))
            self.bulk=ground((.050,.600),(a,.970),(b,.970))
            self.ceiling=ground((.050,.500),(.150,.825),(.900,.950),(a,.970),(b,.970))
        self.start,self.stop=self.required[0][0],self.required[-1][0]
        self.stations=sorted({y for line in (self.required,self.ceiling,self.bulk) for y,_ in line})
        if 2020<=year<=2021:
            self.stations=sorted(set(self.stations)|{.2,.203,.45})

    def maximum(self,y):
        return max(lookup(self.bulk,y),lookup(self.ceiling,y))

    def minimum(self,y):
        z=lookup(self.required,y)
        if 2020<=self.year<=2021:
            # Article 3.5.1(d) side projection. At 200 mm, the inclined
            # roof plane cuts less than 2 mm² off the upper corner.
            if .2<=y<=.45:
                z=max(z,self.floor+.730)
        return min(z,self.maximum(y))

    def half_beam(self,y):
        # Section 200 mm below the prescribed diagonal.
        if self.year<1995 or self.year>=2022 or not self.start<=y<=self.required[1][0]:
            return 0.
        if self.year==2003 and y>=1.:
            return 0.
        if self.year<=2003:
            return .100
        return blend(.025,.075,fraction(y,self.start,1.))


def interpolate(rows,subdiv,extra=(),spacing=None):
    """C1 loft with knots at changes of boundary, even on the last LOD."""
    ys=[q[0] for q in rows]
    if len(ys)<2 or any(b<=a for a,b in zip(ys,ys[1:])):
        raise ValueError('Non-monotone cover stations')
    rates=list(zip(*(gradients(ys,x) for x in list(zip(*rows))[1:])))
    result=[]
    for i,(a,b) in enumerate(zip(rows,rows[1:])):
        span=b[0]-a[0]
        n=subdiv
        if spacing:
            n=max(ceil(span/spacing),min(n,max(1,ceil(span/.015))))
        marks={a[0]+j*span/n for j in range(1,n)}
        for y in extra:
            if a[0]+1e-6<y<b[0]-1e-6:
                marks={s for s in marks if abs(s-y)>.0005}
                marks.add(y)
        result.append(a)
        for y in sorted(marks):
            u=(y-a[0])/span
            left,right=span*u*(1-u)**2,-span*u*u*(1-u)
            t=smooth(u)
            result.append((y,*(blend(v,w,t)+p*left+q*right
                                for v,w,p,q in zip(a[1:],b[1:],rates[i],rates[i+1]))))
    return result+[rows[-1]]


def sections(d,points):
    """Fair the broad cover, without using the narrow dorsal fin as a rib."""
    env=d.cover=Envelope(d)
    extras=list(env.stations)
    if env.required:
        extras.extend((env.start-.080,env.stop+.052))
    if d.form.get('plenumTrace'):
        extras.extend(p[0] for p in d.form['plenumTrace'])
    rows=interpolate(points,d.level(5,3,1),extras,d.level(.041,.074,.136))
    if not env.required:
        return rows
    result=[]
    for y,lo,hi,base,belly,r in rows:
        top=env.maximum(y)
        floor=lookup(env.required,y)
        section=lookup(env.bulk,y)
        if d.year<=2003:
            if y>=env.start and y<=env.stop:
                # The last inlet rings are deliberately open. The airbox lip
                # covers this region. Don't fill its mouth with a bulkhead.
                fade=smooth(fraction(d.backY-y,.094,.111))
                hi=max(hi,blend(hi,floor+.003,fade))
                if env.half_beam(y):
                    # The rounded seat continues underneath the duct. Leave
                    # 164 mm clear at the aperture, with a 36 mm crown above
                    # the 200 mm width inspection plane.
                    hi=max(hi,floor-.164)
                hi=min(hi,top-.001)
            elif y<env.start:
                u=smooth(fraction(y,env.start-.16,env.start))
                hi=blend(hi,max(hi,floor+.003),u)
            elif y<d.backY-.099:
                hi=min(hi,top-.001)
        elif d.year<=2021:
            # The cover behind the roll structure carries the broad lower
            # half of the taper. Preserve a thinner crest for the sail.
            if y<env.stop+.090:
                u=smooth(fraction(y,env.start-.128,env.start))
                v=1.-smooth(fraction(y,env.stop,env.stop+.09))
                hi=max(hi,blend(hi,floor-.143,u*v))
                hi=min(hi,top-.001)
        else:
            # The engine shoulders are outside the 50 mm central band. They
            # follow the sloping roof of RV-RBW-EC / RV-EC. Leave the last
            # aperture open above the exhaust, aft of the projection.
            hi=min(hi,section-.001)
        result.append((y,lo,hi,base,belly,r))
    return result


def fair_intake(d,lips):
    """Land a forward airbox on the real cover, including the back surface.

    A forward-facing mouth is not a cylinder standing on the shoulder.
    Blend the outside into two buried rings behind the inlet and keep the
    passage into the dark duct open. Raising the lip is distinct from
    moving the camera. It protects the period rollover silhouette.
    """
    cap=d.backbone
    ribs=d.guide['cowl']
    spine=[(y,z) for y,_,z,*_ in ribs]
    neck=[(r[0],r[5]) for r in ribs]
    low=min(p[2] for p in lips[0])
    top=max(p[2] for p in lips[0])
    # Round off the ridge of the upper lip. Preserve the observed rake,
    # section and throat of the three front-most loops.
    for i,land in enumerate((.0005,.0015,.0045)):
        edge=lips[i]
        crest=max(p[2] for p in edge)
        offset=cap-land-crest
        lips[i]=[(x,y,z+offset*smooth(fraction(z,low+(top-low)*.47,crest)))
                 for x,y,z in edge]
    # The seat used to be open to the rear on broad split intakes. Bury
    # the complete last section, even where the cowl narrows abruptly.
    collar=[]
    for t in (0.,.20,.43,.70,.89):
        strip=[]
        for x,y,z in lips[0]:
            r=y-(1.-t)*.119
            ground=lookup(spine,r)
            beam=lookup(neck,r)
            g=smooth(t)
            strip.append((blend(x*min(.59,.51*beam/max(.001,abs(x))),x,g),
                          r,blend(ground-.022-.76*(cap-z),z,g)))
        collar.append(strip)
    return collar+lips


def fillet(d,strip,outline):
    """Tangent return from the shoulder to the central sail.

    An elliptical fillet lives in the same skin, so its paint cannot
    detach or flicker. Keep the centreline extension within 25 mm for the
    modern narrow volume and allow it to disappear at both ends.
    """
    if not outline:
        return strip
    ys=[q[0] for q in outline]
    result=[]
    for row in strip:
        x0,y,z0=row[0]
        # At a given ordinate a scalloped sail can be crossed several
        # times. Only the segment which actually enters the spine matters.
        cut=sorted(blend(p,q,(y-a)/(b-a))
                   for (a,p),(b,q) in zip(outline,outline[1:]+outline[:1])
                   if min(a,b)<=y<max(a,b))
        over=max((h-z0 for l,h in zip(cut[::2],cut[1::2]) if l<z0+.001),default=0.)
        gain=smooth(fraction(y,min(ys),min(ys)+.061))*smooth(fraction(max(ys)-y,0,.065))
        rise=min(.026,max(0.,over-.001)*.78)*gain
        radius=.018 if d.year>=2022 else .033
        # Add the same number of ordinates to every row, including those
        # where the fin is buried. The previous section indices stay ordered.
        extra=[]
        x1,_,z1=row[1]
        for j in range(1,d.level(4,3,2)):
            u=j/d.level(4,3,2)
            extra.append((x1*u,y,blend(z0,z1,u)))
        edge=[]
        for x,y,z in row[:1]+extra+row[1:]:
            u=fraction(abs(x),.0058,.0058+radius)
            dz=rise*(1.-(u*(2.-u))**.5) if z>z0-.060 else 0.
            edge.append((x,y,z+dz))
        result.append(edge)
    return result


def rib(d,y,lo,hi,profile):
    """Round the transverse sections at the spine and at the waist.

    Tangents use actual distance around the rib. This avoids flattened
    highlights between the individually measured shoulder and neck rings.
    Preserve the gap of a real cut-out and every original material line.
    """
    env=d.cover
    if not d.feature('relief-window'):
        u=0.
        samples=[(u,*profile[0])]
        for (x,z),(q,w) in zip(profile,profile[1:]):
            u+=hypot(x-q,(z-w)*(hi-lo))
            samples.append((u,q,w))
        n=d.level(3,2,1) if not d.form.get('plenumTrace') else d.level(2,1,1)
        profile=[(max(0.,x),t) for _,x,t in interpolate(samples,n)] if n>1 else profile
    if not env.required or not env.start-.08<=y<=env.stop+.1 or d.year>=2022:
        return profile
    line=lookup(env.required,y)
    half=env.half_beam(y)
    broad=env.year<=2003
    if y>env.stop and broad:
        return profile
    ht=hi-lo
    out=[]
    fade=smooth(fraction(y,env.start-.080,env.start))*smooth(fraction(env.stop+.1-y,0.,.1))
    for w,t in profile:
        z=lo+ht*t
        if half and z<line and t<1.:
            below=line-z
            crest=smooth(fraction(hi-z,0.,.017 if broad else .042))
            if broad:
                # The transverse triangle tapers right up to the crest.
                w=max(w,(half+.018)*min(1.,below/.184)*smooth(fraction(t,0.,.23))*crest)
            else:
                w=max(w,(half+.007)*smooth(fraction(t,0.,.28))*smooth(fraction(below,.019,.170))*crest)
        if not broad:
            # From 2004 the wide plenum has to blend into the central
            # 125 mm strip. Ease out to the full wall over 140 mm.
            cap=.061+.200*smooth(fraction(line-z,.037,.150))
            w=blend(w,min(w,cap),fade)
        out.append((w,t))
    return out


def fin(d,outline):
    """Join the side reference surface to the traced sail, then trim its roof.

    Retain the photographed scallops, endplate clearances and any sections
    aft of the rear axle. The pressure ridge is only 12 mm thick. The floor
    of the reinforcement is buried in the existing cover, never in midair.
    """
    from shapely import Polygon
    from shapely.geometry.polygon import orient

    env=d.cover
    if d.year<2004:
        return outline
    ymin,ymax=env.start,env.stop
    ribs=d.guide['cowl']
    spine=[(y,z) for y,_,z,*_ in ribs]
    margin=.00004 if 2020<=d.year<=2021 else .0004 if d.year==2022 else .0012
    xs=set(env.stations)|{y for y,_ in outline if ymin<y<ymax}
    xs.update(y for y,_ in spine if ymin<=y<=ymax)
    if 2020<=d.year<=2021:
        xs.update([.196,.198,.199,.20267,.24,.46,.480])
    # Small tangent returns outside the projection. No free edge above
    # the rear axle when the height of the cover itself is insufficient.
    start=ymin-(.0007 if d.year>=2022 else .003)
    end=min(ymax+.014,d.backY-.099)
    end=max(ymax,end)
    xs=sorted({start,end}|{x for x in xs if ymin<=x<=ymax})
    def top(y):
        m=env.minimum(y)
        if 2020<=d.year<=2021 and .18<=y<=.51:
            m=max(m,d.floorZ+.7302*min(1.,max(0.,min((y-.18)/.016,(.51-y)/.046))))
        return min(m+.002,env.maximum(y)-margin)
    # The upper and lower boundaries are kept separate so that a crest
    # entirely hidden inside the inlet does not pierce the air duct.
    strip=Polygon([(y,top(y)) for y in xs]+[
        (y,min(top(y)-.028,lookup(spine,y)-.041)) for y in reversed(xs)])
    traced=Polygon(outline)
    if not traced.is_valid:
        traced=traced.buffer(0)
    joined=traced.union(strip)
    # Add the exact intersection wherever the wide and narrow limits cross.
    knots=sorted(set(env.stations)|{min(joined.bounds[0],0.),max(joined.bounds[2],ymax)})
    xlist=knots[:]
    for a,b in zip(knots,knots[1:]):
        p,q=[lookup(env.bulk,x)-lookup(env.ceiling,x) for x in (a,b)]
        if p*q<0:
            xlist.append(blend(a,b,p/(p-q)))
    xlist.sort()
    cap=Polygon([(x,env.maximum(x)-margin*.45) for x in xlist]+[(xlist[-1],0.),(xlist[0],0.)])
    shape=joined.intersection(cap)
    if shape.geom_type!='Polygon':
        faces=[g for g in shape.geoms if g.area>.000001]
        if len(faces)!=1:
            raise ValueError(f'{d.id} disconnected engine cover')
        shape=faces[0]
    # Remove sub-pixel edges where the clipped polygon coincides with
    # a measurement. Sub-tenth millimetre tolerance for all three LODs.
    shape=orient(shape.simplify(.000045),1.)
    return list(shape.exterior.coords)[:-1]


def measurements(d):
    """Measure the loft and its actual fin as a side projection.

    Return millimetres, relative to XR and ground level. Coverage is sampled
    on a 5 mm grid as well as at changes in all contributing profiles. Do not
    count the TV camera or add the areas of overlapping panels twice.
    """
    skin=np.asarray(d.guide['coverSkin'],dtype=float)
    ys=skin[:,0,1]
    widths=skin[:,:,0].max(axis=1)
    heights=skin[:,:,2].max(axis=1)
    if np.any(np.diff(ys)<=0) or np.any(widths<=0) or np.any(np.diff(skin[:,:,2],axis=1)>.00001):
        raise ValueError(f'{d.id} folded engine cover')
    sail=d.guide.get('sail',[])
    inlet=d.guide.get('intakeRings',[])
    env=d.cover
    def mm(q):
        return round(float(q)*1000,2)
    result={'stations':len(ys),'length':mm(ys[-1]-ys[0]),'maxWidth':mm(2*widths.max()),
            'peak':mm(max(heights.max(),max((z for _,z in sail),default=0.))),
            'datum':mm(d.floorZ),'sections':[],'margins':{}}
    # Width at 65% of the height of each rib distinguishes broad plenum
    # shoulders from the much lower full-width attachment at the floor.
    for y in (0.,.25,.5,.75,1.,1.25,1.50):
        if not ys[0]<=y<=ys[-1]:
            continue
        i=min(len(ys)-2,max(0,int(np.searchsorted(ys,y))-1))
        ring=blend(skin[i],skin[i+1],fraction(y,ys[i],ys[i+1]))
        x,_,z=ring[::-1].T
        shoulder=np.interp(blend(z[0],z[-1],.65),z,x)
        result['sections'].append([mm(y),mm(z[-1]),mm(2*shoulder)])
    if not env.required:
        return result

    # Height of the visible edge of a potentially concave fin. Both
    # endpoints of each vertical edge are represented in the samples.
    def upper(line):
        tops=np.full(y.shape,-1.)
        for (u,p),(v,q) in zip(line,line[1:]+line[:1]):
            if abs(u-v)<1e-8:
                continue
            inside=(y>=min(u,v)-1e-8)&(y<=max(u,v)+1e-8)
            tops[inside]=np.maximum(tops[inside],p+(q-p)*(y[inside]-u)/(v-u))
        return tops
    y=np.unique([*np.arange(env.start,env.stop,.005),*env.stations,*ys,
                 *(v for v,_ in sail),env.start,env.stop])
    y=y[(y>=env.start-1e-8)&(y<=env.stop+1e-8)]
    silhouette=np.interp(y,ys,heights)
    actual=np.maximum(silhouette,upper(sail))
    for lip in inlet:
        # A ruled bellmouth, including the slight rake of the round lip.
        for a,b in zip(lip,lip[1:]):
            p=np.asarray(a)[:,1:]
            q=np.asarray(b)[:,1:]
            left=p[:,0,None]
            right=q[:,0,None]
            mask=(left<=y)&(y<=right)
            span=np.where(right-left>1e-10,right-left,1.)
            z=p[:,1,None]+(q[:,1,None]-p[:,1,None])*(y-left)/span
            actual=np.maximum(actual,np.where(mask,z,-1.).max(axis=0))
    limits=np.asarray([env.maximum(x) for x in y])
    need=np.asarray([env.minimum(x) for x in y])
    margins=result['margins']
    def check(field,slack,samples):
        i=int(np.argmin(slack))
        margins[field]=mm(slack[i])
        if margins[field]<0:
            result.setdefault('criticalY',{})[field]=mm(samples[i])
    check('side',actual-need,y)
    check('roof',limits-np.maximum(silhouette,upper(sail)),y)
    if d.year>=2022:
        bulk=np.where(skin[:,:,0]>.025,skin[:,:,2],0.).max(axis=1)
        check('shoulder',np.asarray([lookup(env.bulk,x) for x in y])-np.interp(y,ys,bulk),y)
    else:
        # The rib at every station contains real vertices, including
        # the low detail cage. Interpolate the section vertically.
        widths=[]
        peaks=[]
        for i,s in enumerate(ys):
            if s<env.start-1e-6 or s>env.stop+1e-6:
                continue
            line=lookup(env.required,s)
            h=env.half_beam(s)
            x,_,z=skin[i,::-1].T
            if h:
                widths.append((s,2*(np.interp(line-.200,z,x,right=0.)-h)))
            if d.year>=2004 and z[-1]>line:
                w=max(np.interp(line,z,x),np.max(x[z>=line]))
                peaks.append((s,.125-2*w))
        if widths:
            check('beam',np.asarray(widths)[:,1],np.asarray(widths)[:,0])
        if peaks:
            check('ridge',np.asarray(peaks)[:,1],np.asarray(peaks)[:,0])
    return result
