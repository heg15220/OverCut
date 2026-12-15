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
            hit=bvh.ray_cast((offset,y,-.04),(0.,0.,1.))[0]
            if hit is not None:
                return offset,y,float(hit.z)+.007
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
        crown.append(upper(d,bvh,s*neck,tip-head*f,.5*width+.003))
    rings=[]
    for v in samples(d.level(9,5,3)):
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
    if s>0:
        d.aero_section['front']['mounting']={'feet':feet,'crown':crown}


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
