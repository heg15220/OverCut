"""Cambered forebody from the cockpit closure to the impact structure.

The builder works in metres. The two sets of photographed sections use
full widths and heights above the reference plane in mm. Section zero in
chassisLoft is implicit at the scuttle, section one sits over the front axle.
The forward group has an absolute root at XF+150 and offsets from the tip.
"""
from bisect import bisect_right
from math import ceil, isfinite, pi, sin, cos, copysign


def gradients(axis,values):
    """Solve the natural cubic, then limit tangents at each measured shoulder.

    Natural cubics keep reflections continuous through a long compound curve.
    A pure spline can inflate a flat shoulder either side of a short step or
    make a return near the very short last section. Enforce monotonicity on
    each span, retaining the shared tangent at its two junctions.
    """
    h=[b-a for a,b in zip(axis,axis[1:])]
    sec=[(b-a)/dx for a,b,dx in zip(values,values[1:],h)]
    upper=[.5]
    rhs=[1.5*sec[0]]
    for i in range(1,len(sec)):
        a,b=h[i],h[i-1]
        inv=1/(2*(a+b)-a*upper[-1])
        upper.append(b*inv)
        rhs.append((3*(a*sec[i-1]+b*sec[i])-a*rhs[-1])*inv)
    result=[0.]*len(axis)
    result[-1]=(3*sec[-1]-rhs[-1])/(2-upper[-1])
    for i in range(len(axis)-2,-1,-1):
        result[i]=rhs[i]-upper[i]*result[i+1]
    for i,rate in enumerate(result):
        p,q=sec[max(i-1,0)],sec[min(i,len(sec)-1)]
        if p*rate<=0 or q*rate<=0:
            result[i]=0.
        else:
            result[i]=copysign(min(abs(rate),2.65*min(abs(p),abs(q))),rate)
    return result


def signed(x,k):
    return copysign(abs(x)**k,x) if abs(x)>1e-12 else 0.


def crown(section,angle):
    y,w,b,t,k=section
    return (w*signed(sin(angle),k),y,(b+t+(t-b)*signed(cos(angle),k))*.5)


def ring_at(d,where):
    stations=d.guide['nose']
    i=max(0,min(len(stations)-2,bisect_right(stations,(where,float('inf')))-1))
    a,b=stations[i:i+2]
    u=min(1.,max(0.,(where-a[0])/(b[0]-a[0])))
    return tuple(s+u*(t-s) for s,t in zip(a,b))


def land_pylon(d,x,y,depth=.014,margin=.0):
    """Place a rail *in* the measured underside, never on a tangent plane."""
    fy,w,b,t,k=ring_at(d,y)
    side=copysign(1.,x)
    u=min(abs(x),max(.0,min(.94*w,w-margin)))
    lower=(b+t-(t-b)*(1-(u/w)**(2/k))**(.5*k))*.5
    return side*u,fy,min(t-.003,lower+depth)


def fair(d,original,root,wb,tip):
    knots=sorted(original)
    if 'chassisLoft' in d.form:
        aft=d.form['chassisLoft']
        if (len(aft)<2 or aft[-1][0]!=1 or aft[0][0]<=0 or
                any(a[0]>=b[0] for a,b in zip(aft,aft[1:]))):
            raise ValueError(f'{d.id} cockpit stations must increase to XF')
        rings=[(root+(wb-root)*f,w*.0005,d.floorZ+b*.001,d.floorZ+t*.001,k)
               for f,w,b,t,k in aft]
        knots=knots[:1]+rings+[r for r in knots if r[0]>wb+1e-7]
    ys=[q[0] for q in knots]
    if min(b-a for a,b in zip(ys,ys[1:]))<1e-6 or abs(ys[-1]-tip)>.00001:
        raise ValueError(f'{d.id} reversed, duplicate or unbounded nose sections {ys}')
    deriv=list(zip(*(gradients(ys,x) for x in list(zip(*knots))[1:])))
    # Short extension behind the joining plane for the mating panel of the tub.
    # A rise at a vintage windscreen is allowed. No fixed hump over the axle.
    limit=(.46,.86,.27,.87)
    deriv[0]=tuple(max(-a,min(a,v)) for a,v in zip(limit,deriv[0]))
    d.guide['scuttleSlope']=deriv[0]
    d.guide['noseKnots']=knots
    out=[]
    for i,(a,b) in enumerate(zip(knots,knots[1:])):
        span=b[0]-a[0]
        count=d.level(4,2,1)
        if span>.08:
            count=max(count,ceil(span/d.level(.042,.077,.156)))
        elif span<.019:
            count=d.level(3,2,1)
        if d.lod==2 and max(abs(m-n) for m,n in zip(deriv[i][:3],deriv[i+1][:3]))*span>.018:
            count=max(count,2)
        out.append(a)
        for j in range(1,count):
            u=j/count
            blend=u*u*(3-2*u)
            left,right=span*u*(1-u)**2,-span*u*u*(1-u)
            out.append((a[0]+u*span,*(s+(t-s)*blend+left*m+right*n
                                     for s,t,m,n in zip(a[1:],b[1:],deriv[i],deriv[i+1]))))
    out.append(knots[-1])
    for st in out:
        y,w,b,t,k=st
        if not (all(map(isfinite,st)) and .001<=w<=.40 and b>=0 and t>b+.001 and .14<k<1.6):
            raise ValueError(f'{d.id} collapsed nose section {st}')
    return out


def angle_table(count,split,outlets):
    """Match the two material borders while resolving the spine and flanks."""
    def cluster(i,n):
        t=i/n
        return t*t*(1.71-.71*t)
    roof=[split*cluster(i,count) for i in range(count+1)]
    outer=pi*.76
    side=[split+(pi*.5-split)*(1-cluster(i,count//2))
          for i in reversed(range(count//2+1))]
    side.extend(pi*.5+(outer-pi*.5)*cluster(i,count//2) for i in range(1,count//2+1))
    n=count if outlets else count//2
    bottom=[pi-(pi-outer)*cluster(i,n) for i in reversed(range(n+1))]
    return roof,side,bottom


def scuttle(d,section,side,y):
    """Reparameterise the padded rim and the tub onto the exact nose loop.

    Over the last 7 cm the section follows the tangent extrapolated from the
    first measured ring. The end of the cockpit and start of the nose have
    the same positions, connectivity and surface normals, but their own UVs.
    """
    st=d.guide['nose'][0]
    table=d.guide['noseAngles']
    line=(0.,.032,.085,.401,.687,.855,1.019,1.67,2.139,2.502,2.744,pi)
    dy=y-st[0]
    factor=min(1.,max(0.,(dy+.078)/.074))
    weight=factor*factor*(3.-2.*factor)
    tgt=(y,*(q+dy*rate for q,rate in zip(st[1:],d.guide['scuttleSlope'])))
    out=[]
    for a in table:
        j=max(0,min(len(line)-2,bisect_right(line,a)-1))
        u=(a-line[j])/(line[j+1]-line[j])
        x0,_,z0=section[j]
        x1,_,z1=section[j+1]
        x=x0+(x1-x0)*u
        z=z0+(z1-z0)*u
        if weight:
            X,_,Z=crown(tgt,a)
            x+=weight*(side*X-x)
            z+=weight*(Z-z)
        out.append((x,y,z))
    return out


def close_tip(d,rows):
    """Roll the painted tip inwards, within the measured foremost point."""
    if d.feature('central-inlet-nose','nose-bleed','walrus'):
        return rows
    y,w,b,t,k=rows[-1]
    depth=min(.013,w*.42,(t-b)*.41,(y-d.guide['noseKnots'][-2][0])*.65)
    bones=[st for st in rows if st[0]<y-depth-.00005]
    # Keep a finite last ring. The final patch fans into one point at y
    # instead of collapsing a whole ring of quads into degenerate triangles.
    rings=d.level(6,4,2)
    for i in range(rings+1):
        a=.5*pi*i/(rings+1)
        gain=cos(a)
        reach=y-depth*(1-sin(a))
        bones.append((reach,w*gain,(b+t-(t-b)*gain)*.5,(b+t+(t-b)*gain)*.5,k))
    return bones


def support(d,part,shape,side,mat,thickness,*,bow=0.,logo=None,half_uv=False):
    """Streamlined pylon swept between the measured wing and the cowling.

    shape follows the inner face, feet first (forward, aft), then the two
    upper landings (aft, forward). A scarf at each root bites into the shell.
    A flexible element or a slotted stay may use several independent pieces.
    """
    a,b,c,e=shape
    rings=[]
    div=d.level(12,7,4)
    for i in range(d.level(9,5,3)+1):
        v=i/d.level(9,5,3)
        f=[j+(k-j)*v for j,k in zip(a,e)]
        r=[j+(k-j)*v for j,k in zip(b,c)]
        xoff=.5*side*thickness
        section=[]
        for j in range(2*div):
            angle=pi*j/div
            u=.5-.5*cos(angle)
            x,y,z=(m+(n-m)*u for m,n in zip(f,r))
            # The face stays broad through the sponsor, with a round entry
            # and a taper to the trailing edge. The feet flare at the joint.
            shape_factor=(1-u*.71)*1.46 if logo is None else 1.68-.71*u
            flank=copysign(min(.995,abs(sin(angle))*shape_factor),sin(angle))
            x+=xoff*(1+flank*(1+.132*(2*v-1)**8))
            y+=bow*sin(pi*v)
            section.append((x,y,z))
        rings.append(section+[section[0]])
    if logo:
        # Keep the letters in a vertical viewing plane, even on a bowed leg.
        zmin=min(a[2],b[2]);zmax=max(zmin+.001,c[2],e[2])
        def decal(p,u,v):
            f=.5-.5*cos(pi*u)
            height=max(0.,min(1.,(p[2]-zmin)/(zmax-zmin)))
            return (1-f if side>0 else f,height*(.5 if half_uv else 1.))
        start=len(part.pts)
        part.grid(logo,[q[:div+1] for q in rings],flip=side>0,uv=decal)
        part.grid(mat,[q[div:] for q in rings],flip=side>0)
        part.continuous(start)
    else:
        part.grid(mat,rings,flip=side>0,wrap=True)
    part.poly(mat,rings[0][:-1],flip=side<0)
    part.poly(mat,rings[-1][:-1],flip=side>0)
