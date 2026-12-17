"""Fitted nose-to-wing drop plates for the original 1998–2009 fronts."""
from math import cos, pi, sin

from mathutils.bvhtree import BVHTree

from forebody import land_pylon
from frontdatum import pylon_z
from hinges import sample
from surface import SIDES, arc, mix, ratio, samples


def underside(d):
    """Use the actually tessellated nose when it publishes rings. Older
    nose assemblies only have the longitudinal superellipse descriptor.
    """
    rings=d.guide.get('noseSkin')
    if rings is None:
        return None
    n=len(rings[0])
    rows=[p for ring in rings for p in ring]
    faces=[]
    for i in range(len(rings)-1):
        for j in range(n):
            a,b=i*n+j,i*n+(j+1)%n
            faces.append((a,b,b+n,a+n))
    return BVHTree.FromPolygons(rows,faces)


def upper(d,bvh,x,y,radius):
    # Work inboard if the edge of a forward station has begun to close
    # towards the crash cone. Each end has its own pitch and span.
    if bvh is not None:
        for i in range(10):
            offset=x*(1.-.065*i)
            pair=[bvh.ray_cast((sign*offset,y,-.04),(0.,0.,1.))[0] for sign in SIDES]
            if all(p is not None for p in pair) and abs(pair[0].z-pair[1].z)<.008:
                # Centre a six-millimetre insertion in the two triangulated
                # shoulders. The nearest side keeps at least 2 mm of cover.
                return offset,y,.5*(pair[0].z+pair[1].z)+.006
        raise ValueError(f'{d.id} mounting rail missed nose at {x},{y}')
    return land_pylon(d,x,y,.01,radius)


def landing(d,cols,x,back):
    if d.year==2009:
        y=d.wingY-back
        return x,y,pylon_z(d,x,y)
    _,lead,z,c,h=sample(cols,[abs(x)])[0]
    t=back/c
    if not .003<t<.987:
        raise ValueError(f'{d.id} mounting rail off chord at {x} t={t}')
    return x,lead-back,z+h*t-.136*c*t*(1.-t)


def stem09(d,r,s,feet,crown,width,face):
    """March 2009, Art. 3.7.2. The foot projects vertically from Z125.

    Every ring through the 125–200 band is horizontal. The shoulder
    transitions to the local underside after this box. The two sides of
    each rail use the same chord stations, allowing exact cut areas and
    transverse gauges to be checked between the construction stations.
    """
    a,b=d.floorZ+.125,d.floorZ+.2
    n=len(feet)-1
    apex=min(p[2] for p in crown)-.006
    if apex<=b or max(p[2] for p in feet)>=a:
        raise ValueError(f'{d.id} upright cannot cross the full mounting zone')
    # The low-slung Toyota and McLaren carry the sweep right up to the
    # shoulder. A long Red Bull rail can be almost plumb through Z200.
    bow=r['mount'][-1]*.001
    flare=r.get('splay',0)*.001
    def offset(j):
        a=j*pi/n
        scale=1.36 if face else 1.39-.47*(1-cos(a))
        return .5*s*width*max(-1.,min(1.,sin(a)*scale))
    dx=[offset(j) for j in range(2*n)]
    def foot(t):
        x,y,z=feet[min(t,2*n-t)]
        return (x+dx[t],y,z)
    def line(z,j):
        k=min(j,2*n-j)
        u=ratio(z,a,apex)
        f=u*u*(3-2*u)
        x=mix(feet[k][0],crown[k][0],f)+s*flare*sin(pi*u)
        y=mix(feet[k][1],crown[k][1],f)+bow*sin(pi*u)
        return (x+dx[j],y,z)
    spine=[foot(j) for j in range(2*n)]
    head=[(crown[k][0]+dx[j]*1.17,crown[k][1],crown[k][2])
          for j in range(2*n) for k in (min(j,2*n-j),)]
    levels=[mix(a,b,u) for u in samples(d.level(6,4,3))]
    levels.extend(mix(b,apex,u) for u in samples(d.level(5,3,2))[1:]
                  if (apex-b)*u>.001)
    rings=[spine]+[[line(z,j) for j in range(2*n)] for z in levels]+[head]
    return [ring+ring[:1] for ring in rings]


def neck_limit(d,x,y,width):
    """Fit the *whole* shoulder, including the flare, into the nose.

    The circular return near the tip can be narrower than the centre of
    the nominal wall. Reserve its width before finding the underside. A
    smooth minimum keeps the two sloping sides tangent as the nose widens.
    """
    cap=sample(d.guide['nose'],[y])[0][1]-.605*width-.003
    near=max(0.,1.-abs(cap-x)/.008)
    return min(x,cap)-.002*near*near


def wrap_shoulder(d,bvh,rings):
    """Seat the outer edge too. Keep the 2009 vertical band unaltered."""
    # A coarse nose can split opposite quads on different diagonals.
    # Measure both halves at the ends and in between before applying a
    # symmetric correction. Fade the correction over the final two spans.
    edge=rings[-1][:-1]
    add=[0.]*len(edge)
    for i,b in enumerate(edge):
        a=edge[i-1]
        for t in (0.,.25,.5,.75,1.):
            x,y,z=(mix(u,v,t) for u,v in zip(a,b))
            for s in SIDES:
                hit=bvh.ray_cast((s*x,y,-.04),(0.,0.,1.))[0]
                if hit is None:
                    raise ValueError(f'{d.id} outer shoulder outside nose at {x},{y}')
                dz=hit.z+.0025-z
                if t<1.:
                    add[i-1]=max(add[i-1],dz)
                if t>0.:
                    add[i]=max(add[i],dz)
    for i in (-1,-2,-3):
        scale=(1.+(i+1)*.34)**2
        for j,rise in enumerate(add):
            x,y,z=rings[i][j]
            rings[i][j]=(x,y,z+scale*rise)
        rings[i][-1]=rings[i][0]


def arch_sections(d,s,feet,crown,width):
    """MP4-22. Roll the silver support from a plumb foot into the nose.

    The centreline describes a quarter ellipse on each chord station.
    Roll the foil thickness with it, so the shoulder still has section
    where the centreline becomes horizontal under the painted cheek.
    """
    count=len(feet)-1
    rings=[]
    for angle in arc(d.level(15,9,6),0.,.5*pi):
        rise=sin(angle)
        turn=cos(angle)
        row=[]
        for j in range(2*count):
            t=pi*j/count
            k=min(j,2*count-j)
            a,b,c=feet[k]
            x,y,z=crown[k]
            # A rolled leading lip, broad fillet at the root and a fine
            # trailing edge. The cap must remain in the measured skin.
            gauge=width*.5*sin(t)*(1.+.47*cos(t))
            gauge*=1.+.21*turn**8+.39*sin(2*angle)**2
            row.append((mix(x,a,turn)+s*gauge*turn,
                        mix(b,y,1.-turn)-.003*sin(2*angle),
                        mix(c,z,rise)+gauge*rise))
        rings.append(row+row[:1])
    return rings


def support(d,part,r,s,bvh):
    """Loft two different rails. Their rounded edges run to a short
    aerodynamic tail. The lower rail follows the curvature of the main
    blade, including the outer feet of wide, splayed drop plates.
    """
    mount,lf,sole,shift,head,neck,bow=(v*.001 for v in r['mount'])
    width=r.get('mountWidth',1000*d.form['pylonW'])*.001
    mount_ink=r.get('mountColour',d.form['pylonTone'])
    tone=d.finish.side(mount_ink[int(s>0)] if isinstance(mount_ink,list) else mount_ink,s)
    face=d.form.get('pylonPatch','@fin' if d.art['paint'].get('pylon') else None)
    if 'patch' in r:
        face=r['patch']
    if isinstance(face,list):
        face=face[int(s>0)]
    if face=='@fin' and 'finTrace' in d.form:
        raise ValueError(f'{d.id} support cannot share the engine cover')
    if face=='@coverTop' and (d.form.get('rearBeamPrint') or d.art['paint'].get('rearBeamPrint')):
        raise ValueError(f'{d.id} conflicting beam and pylon panels')
    cols=d.aero_section['front']['profile']
    tip=min(d.tip[0],d.wingY)-shift
    total=d.level(13,7,5)
    feet=[]
    crown=[]
    for a in arc(total,0.,pi):
        f=.5-.5*cos(a)
        feet.append(landing(d,cols,s*mount,lf+sole*f))
        # A non-planar quad may be split along opposite diagonals by
        # the BVH. Mirror the same rail instead of letting submillimetre
        # triangulation offsets propagate into the paired sections.
        seat=neck_limit(d,neck,tip-head*f,width) if bvh is not None and d.year<2009 else neck
        x,y,z=upper(d,bvh,seat,tip-head*f,.5*width+.003)
        crown.append((s*x,y,z))
    rings=[]
    if d.year==2009:
        rings=stem09(d,r,s,feet,crown,width,face)
    elif r.get('arch'):
        rings=arch_sections(d,s,feet,crown,width)
    for v in (() if rings else samples(d.level(9,5,3))):
        stations=[]
        for j in range(2*total):
            angle=pi*j/total
            k=min(j,2*total-j)
            u=.5-.5*cos(angle)
            x,y,z=(mix(p,q,v) for p,q in zip(feet[k],crown[k]))
            # Extra wall at the foot and shoulder, rounded nose and
            # tapered rear. A logo needs a wider flat along its flank.
            broad=(1.74-.68*u) if face else (1.51-.93*u)
            offset=min(1.,abs(sin(angle))*broad)
            swell=1.+.21*(2.*v-1.)**8
            x+=s*.5*width*swell*offset*(1 if j<=total else -1)
            x+=s*.001*r.get('splay',0)*sin(pi*v)
            y+=bow*sin(pi*v)
            stations.append((x,y,z))
        rings.append(stations+stations[:1])
    if bvh is not None and d.year<2009:
        wrap_shoulder(d,bvh,rings)
    if face:
        height=.5 if face=='@number' and d.form.get('shoeMark') else 1.
        bottom=min(p[2] for p in feet)
        top=max(p[2] for p in crown)
        def sign(p,u,v):
            f=.5-.5*cos(u*pi)
            return (1.-f if s>0 else f,height*ratio(p[2],bottom,top))
        start=len(part.pts)
        part.grid(d.finish.side(face,s),[t[:total+1] for t in rings],flip=s>0,uv=sign)
        part.grid(tone,[t[total:] for t in rings],flip=s>0)
        part.continuous(start)
    else:
        part.grid(tone,rings,flip=s>0,wrap=True)
    part.poly(tone,rings[0][:-1],flip=s<0)
    part.poly(tone,rings[-1][:-1],flip=s>0)
    if d.year==2009 and s<0:
        d.aero_section['front']['leftSections']=rings
    if s>0:
        d.aero_section['front']['mounting']={'feet':feet,'crown':crown}
        if d.year==2009:
            d.aero_section['front']['mounting']['sections']=rings
        else:
            d.aero_section['front']['mounting']['topEdge']=rings[-1][:-1]


def fork(d,part,s,r,half):
    """FW26. Continue the rounded shoulder built by nose98 to the feet.

    The upper and lower pieces have distinct damage pivots. Their seam
    uses exactly the same vertices and edge count, even in the final LOD.
    A tangent through the three shoulder sections sets the entry angle.
    """
    a,b,c=d.guide['tusks'][s]
    n=len(c)//2
    if len(c)!=2*d.level(16,10,7) or len(a)!=len(b) or len(a)!=len(c):
        raise ValueError(f'{d.id} unexpected tusk interface')
    cols=d.aero_section['front']['profile']
    at,depth,sole,heel,thickness=[v*.001 for v in r['tusk']]
    feet=[]
    for j in range(2*n):
        theta=pi*j/n
        f=.5-.5*cos(theta)
        delta=thickness*sin(theta)*(1.08-.66*f)
        x=s*(mix(at,heel,f)-.0025*sin(pi*f)+delta)
        feet.append(landing(d,cols,x,depth+sole*f))
    levels=[c]
    for t in samples(d.level(14,8,5))[1:]:
        level=[]
        for pa,pb,pc,end in zip(a,b,c,feet):
            drop=pc[2]-end[2]
            row=[]
            for axis,settle in ((0,.009*s),(1,.042)):
                a0,b0,c0=pa[axis],pb[axis],pc[axis]
                rate=(3*c0-4*b0+a0)/(pa[2]-pc[2])
                derivative=(rate*(1.-t)+settle*t)*drop
                p=mix(c0,end[axis],t*t*(3-2*t))
                row.append(p+t*(1.-t)*(derivative-2.*settle*t*drop))
            level.append((*row,mix(pc[2],end[2],t)))
        levels.append(level)
    start=len(part.pts)
    # Local projection keeps the tyre insignia vertical on the swept leg.
    # The small badge on the inboard surface has its own UV island.
    for outside in (True,False):
        panel=[v[:n+1] if outside else v[n:]+v[:1] for v in levels]
        def stamp(p,u,v):
            x,y,z=p
            u=ratio(y-d.wb,.495,.887) if outside else ratio(y-d.wb,.616,.884)
            if (s>0)!=outside:
                u=1.-u
            return (mix(.003,.684,u) if outside else mix(.698,.999,u),ratio(z,.137,.415))
        part.grid('@number',panel,flip=s<0,uv=stamp)
    part.continuous(start)
    part.poly('second',feet,flip=s<0)
    if d.lod<2:
        # Two recessed fasteners, across the last section of each blade.
        for j in (max(1,round(n*.23)),round(n*.72)):
            x,y,z=levels[-2][j]
            part.rod('graphite',(x-s*.0025,y,z),(x+s*.002,y,z),.008,steps=9)
            part.rod('alloy',(x+s*.0014,y,z),(x+s*.0023,y,z),.0042,steps=6)
    if s>0:
        d.aero_section['front']['mounting']={'feet':feet,'crown':c,'next':levels[1]}


def hang(d,part,r,half):
    bvh=underside(d)
    for s in SIDES:
        if d.feature('walrus'):
            fork(d,part,s,r,half)
        else:
            support(d,part,r,s,bvh)
    if r.get('arch'):
        # A fine central splitter rises from the leading edge of the
        # scoop. Its bottom edge follows the actual cambered centre cut.
        _,lead,z,c,h=d.aero_section['front']['profile'][0]
        rib=[]
        for u,lift in ((.035,.004),(.11,.014),(.34,.023),(.68,.026),(.9,.021)):
            base=z+h*u-.136*c*u*(1-u)
            rib.append([(x,lead-c*u,base+v) for x,v in
                        ((-.0017,0.),(.0017,0.),(.001,lift),(-.001,lift),(-.0017,0.))])
        part.grid('base',rib,wrap=True,smooth=False)
        part.poly('base',rib[0][:-1],flip=True)
        part.poly('base',rib[-1][:-1])
    if 'shelf' in r:
        # A low transverse ledge between the sloping plates of the EJ11.
        from wings import section
        x,depth,z,c,h=(u*.001 for u in r['shelf'])
        shelf=[(u,d.wingY-depth-.01*(u/x)**4,d.floorZ+z,c,h)
               for u in arc(d.level(10,6,4),-x,x)]
        section(part,shelf,'black',t=.059,camber=.02,detail=True)
    if 'step' in r:
        for s in SIDES:
            step(d,part,r,s)


def tether(d,side,root):
    """Seat the tapered free end in the curved flank of the nose.

    Setback starts at the finished tip. The height is a fraction of
    the local section. Probe both edges of the root to avoid a loose
    wire on a shoulder that tapers away faster than the end fitting.
    """
    back,height,chord,lift=root
    y=d.tip[0]-back*.001
    c,h=chord*.001,lift*.001
    _,_,base,roof,_=sample(d.guide['nose'],[y])[0]
    z=mix(base,roof,.01*height)
    shell=underside(d)
    widths=[]
    for t in (0.,.31,.74,1.):
        a=y-t*c
        b=z+t*h-.064*c*t*(1.-t)
        if shell is not None:
            hit=shell.ray_cast((side*.391,a,b),(-side,0.,0.))[0]
            if hit is None:
                raise ValueError(f'{d.id} tether anchor misses nose')
            widths.append(abs(hit.x))
        else:
            _,w,lo,hi,k=sample(d.guide['nose'],[a])[0]
            p=abs(2.*ratio(b,lo,hi)-1.)
            widths.append(w*max(0.,1.-p**(2./k))**(.5*k))
    radius=min(widths)-.004
    if radius<.023:
        raise ValueError(f'{d.id} tether too close to nose centre')
    return radius,y,z,c,h


def bridge(d,part,r,half):
    """A continuous over-nose element for the last two pre-Y250 seasons.

    The independent shoulder stations are important. The MP4-22 has a
    broad silver arch, the FW29 a very narrow central crown. The height
    correction fades out before the start of the outer height envelope.
    """
    from frontdatum import box, slew
    from tips98 import attached
    from wing98 import blade
    conf=r['bridge']
    front=d.aero_section['front']
    poly=front['plate']
    trace=d.form['bridgeStations']
    lo,hi=box(d.year,d.floorZ)
    heights=[(x*.001 if x<700 else half,lo+v*.001) for x,v in conf['height']]
    xs={0.,.25,half}
    for at in ([p[0] for p in heights]+[row[0]*half for row in trace]+
               list(arc(d.level(24,12,6),0.,half))):
        if 0.<at<half and min(abs(at-q) for q in xs)>d.level(.003,.006,.012):
            xs.add(at)
    shape=[]
    for x,lead,*_ in sample(front['profile'],sorted(xs)):
        back,c,h=(slew(trace,x/half,j) for j in (1,3,4))
        shape.append((x,lead-back,slew(heights,x,1),c,h))
    # Compute the minimum crown height from the actual dorsal line over
    # the whole narrow span. Include the sag of the underside at midchord.
    _,lead,z,c,h=shape[0]
    tops=sample(d.guide['nose'],[lead-c*u for u in samples(10)])
    margin=conf['clear']*.001
    extra=max(0.,max(t[3]+margin-z-h*u+.054*c for t,u in zip(tops,samples(10))))
    if extra:
        shape=[(x,y,z+extra*max(0.,1.-(x/.238)**2)**2,c,h) for x,y,z,c,h in shape]
    if not attached(poly,shape[-1],.019):
        raise ValueError(f'{d.id} bridge misses leading horn')
    face=d.form['bridgeTone']
    extent=(half*d.form.get('bridgeBand',0.),half-.001*conf.get('margin',0))
    begin=len(part.pts)
    for s in SIDES:
        cols=[(s*x,*rest) for x,*rest in shape]
        if s>0:
            front['bridgeGrid']=(len(part.pts),len(shape),d.level(9,6,4),d.level(9,6,4))
        blade(d,part,cols,s,d.finish.side(face,s),extent,(1,1),bridge=True)
    part.continuous(begin)
    front['bridge']=shape
    if not d.lod:
        path=[(-x,y-c,z+h) for x,y,z,c,h in shape[:0:-1]]
        path.extend((x,y-c,z+h) for x,y,z,c,h in shape)
        part.hose('raw',path,.00113,5)
        for s in SIDES:
            x,y,z,c,h=shape[-1]
            for u in (.34,.64):
                a=y-u*c
                b=z+u*h-.076*c*u*(1-u)
                part.rod('alloy',(s*(x-.0065),a,b),(s*(x+.0065),a,b),.0037,steps=9)


def chin(d,part,r):
    """F2004M short carbon plane, ahead of and below the central spoon.

    The red cheeks slope backwards into the curved underside. The little
    front plane remains clear of the main blade even on the last LOD.
    """
    from surface import spline
    from wings import section
    width=.5*d.form['chinSpan']
    main=d.aero_section['front']['profile']
    rows=[(.001*x,d.wingY+.001*lead,d.floorZ+.001*height,.001*c,.001*h)
          for x,lead,height,c,h in spline(r['chin'],d.level(5,3,2))]
    if abs(rows[-1][0]-width)>.00001:
        raise ValueError(f'{d.id} wrong chin span')
    full=[(-x,y,z,c,h) for x,y,z,c,h in rows[:0:-1]]+rows
    count=d.level(7,5,3)
    d.aero_section['front']['chinGrid']=(len(part.pts),len(full),count,count)
    section(part,full,'carbon',under='matte',t=.073,camber=.017,detail=True)
    _,y,z,c,h=full[-1]
    _,a,b,k,g=sample(main,[width-.003])[0]
    def top(u):
        return (a-u*k,b+u*g-.136*k*u*(1.-u))
    for s in SIDES:
        x=s*(width-.006)
        p=[(y,z),(y-c,z+h),(a-.065,b-.03),top(.429),top(.159),
           (y-.029,z+.044),(y-.011,z+.029),(y-.002,z+.013)]
        part.slab('base',[(x,u,v) for u,v in p],(s*.0062,0.,0.),flip=s>0)
        if not d.lod:
            for dx,dz in ((.018,.012),(.048,.019)):
                part.rod('raw',(x+s*.004,y-dx,z+dz),(x+s*.007,y-dx,z+dz),
                         .0037,steps=9)
    d.aero_section['front']['chin']=full


def step(d,part,r,s):
    """Sidewall of a centre channel, following the lower blade and
    anchored behind its leading edge. Width varies from lip to ankle.
    """
    x,depth,length,top,lift=(v*.001 for v in r['step'])
    cols=d.aero_section['front']['profile']
    rails=[]
    for t in samples(d.level(7,4,3)):
        ux=s*mix(x,top,t)
        rear=length-depth
        _,a,b=landing(d,cols,s*x,depth)
        _,c,e=landing(d,cols,s*x,length)
        mids=[]
        for f in (0.,.26,.57,.97,1.):
            _,y,z=landing(d,cols,s*x,depth+f*rear)
            mids.append((ux,y-.027*t**2*(1.-f),mix(z,mix(b,e,f)+lift,t)))
        rails.append(mids)
    shade=r.get('stepTone','carbon')
    inner=[[(u-s*.004,y,z) for u,y,z in a] for a in rails]
    part.grid(shade,rails,flip=s>0)
    part.grid(shade,inner,flip=s<0)
    part.grid(shade,[rails[-1],inner[-1]],flip=s>0)
    for j in (0,-1):
        part.grid(shade,[[row[j] for row in grid] for grid in (inner,rails)],flip=(s>0)==(j==0))
