"""Additional measured details for the modern cars (Blender only).

RF-3D-01/02/04/05/06 and RNF-02/03/04, SRS §7.2. These remain in the
mechanical assembly that owns the surface. The tyres, steering, helmets,
suspension arms and moving aero surfaces belong to the common builders.
"""
from math import cos, sin, pi
from surface import SIDES, arc, samples, mix, smooth, ratio, signed, sat


def project_trim(part, source, target, coords, wrap=False):
    """Reuse the actual shell vertices. Never stack a decal plane over the paint."""
    d=part.build
    ink=d.finish.mapping(source)(.5,.5)
    project=d.finish.mapping(target)
    cursor=0
    for face in part.faces:
        n=len(face)
        if part.uv[cursor]==ink and all(p==ink for p in part.uv[cursor:cursor+n]):
            local=[coords(*part.pts[k]) for k in face]
            if wrap and max(v for _,v in local)-min(v for _,v in local)>.5:
                # The seam beneath the round arm is unpainted on either
                # side. Never interpolate back through the printed face.
                local=[(u,0.) for u,_ in local]
            uv=[project(*p) for p in local]
            part.uv[cursor:cursor+n]=uv
        cursor+=n


def mirror_livery(d):
    # Logo faces the camera in front of the car. Both sides must read straight.
    width=.214 if d.year>=2023 else .161
    dx=d.form.get('mirrorX',.517 if d.year>=2019 else .426)
    if d.feature('outboard-mirrors','pod-mirrors') and 'mirrorX' not in d.form:
        dx=.581
    z0=d.coaming+d.form.get('mirrorZ',.059)
    def map_face(x,y,z):
        return sat(.5+((dx if x>=0 else -dx)-x)/width),sat(.5+(z-z0)/.057)
    project_trim(d.parts['Mirrors'],'mirror','@coverTop',map_face)


def inner_endplate(d):
    """A distinct inboard graphic is visible on the far wing in three-quarter views."""
    if d.form.get('mirrorText'):
        raise ValueError(f'{d.id} inboard plate and mirror need separate UV charts')
    yr,zr=zip(*d.aero_section['front']['plate'])
    front,back,top,bottom=max(yr),min(yr),max(zr),min(zr)
    def label(x,y,z):
        u=sat(ratio(y,back,front))
        # Two half-charts let the logo sit behind the curved nose on both
        # inner faces without clamping the leading vertices and skewing type.
        if 2022<=d.year<=2025:
            u*=.5
        return (1-u if x>0 else u),sat(ratio(z,bottom,top))
    for side in ('r','l'):
        panel=d.parts['front_wing_ep_'+side]
        project_trim(panel,'frontEnd','@coverTop',label)


def halo_livery(d):
    if d.form.get('rainbowCrest'):
        return rainbow_halo(d)
    # The upper tubes wrap from the shoulder to the front post. Follow their
    # centreline in Y, tapering to the base colour at each end of the label.
    from surface import spline
    shift=d.form.get('haloHeight',.137)-.15
    guide=spline([(-.182,-.029),(-.148,.042),(-.086,.112),(.025,.155),
                  (.17,.177),(.321,.176),(.441,.165),(.535,.154),(.555,.15),(.56,.15)],5)
    def map_face(x,y,z):
        t=y-d.headY
        if abs(x)<.122 or not -.115<t<.52:
            return 0.,.5
        a,b=next((a,b) for a,b in zip(guide,guide[1:]) if a[0]<=t<=b[0])
        axis=mix(a[1],b[1],ratio(t,a[0],b[0]))+d.headZ+shift*min(1,(t+.182)/.222)
        u=ratio(t,-.111,.518)
        return (u if x>0 else 1-u),sat(.5+(z-axis)/.045)
    project_trim(d.parts['Halo'],'halo','@floor',map_face)


def rainbow_halo(d):
    """Unroll the MCL35's continuous seven-stripe top, from arm to arm.

    The crest spans a U in plan. Use distance along the curved tube as
    the texture axis. Polar angle distinguishes the narrow top stripe
    from the lettering on the outboard face, even through the front bend.
    """
    from functools import lru_cache
    from math import atan2, dist, hypot, tau
    from surface import spline
    if d.feature('rainbow-halo'):
        raise ValueError(f'{d.id} would double-paint the halo')
    shift=d.form.get('haloHeight',.137)-.15
    guide=spline([(-.182,.215,-.029),(-.148,.225,.042),(-.086,.242,.112),
                  (.025,.25,.155),(.17,.234,.177),(.321,.212,.176),
                  (.441,.177,.165),(.535,.097,.154),(.555,.052,.150),(.56,0,.15)],d.level(4,2,1))
    path=[(x,d.headY+y,d.headZ+z+shift*min(1,(y+.182)/.222)) for y,x,z in guide]
    segments=[]
    total=0.
    for (x,y,z),other in zip(path,path[1:]):
        length=dist((x,y,z),other)
        dx,dy,dz=(q-p for p,q in zip((x,y,z),other))
        segments.append((x,y,z,dx,dy,dz,total,length))
        total+=length

    @lru_cache(maxsize=None)
    def pose(x,y,z):
        best=float('inf')
        for a,b,c,i,j,k,s,length in segments:
            dx,dy,dz=abs(x)-a,y-b,z-c
            u=sat((dx*i+dy*j+dz*k)/(length*length))
            rx,ry,rz=dx-u*i,dy-u*j,dz-u*k
            offset=rx*rx+ry*ry+rz*rz
            if offset<best:
                best=offset
                normal=(rx*j-ry*i)/max(.0001,hypot(i,j))
                v=.5+atan2(normal,rz)/tau
                station=.5*(s+u*length)/total
        if best>.048**2 or station<.047:
            return 0.,.891
        return (station if x>0 else 1.-station),v

    project_trim(d.parts['Halo'],'halo','@floor',pose,wrap=True)


def inlet_side(d, flank, s):
    """Swept lip of the duct and the vertical slit between tub and radiator."""
    from flanks import pod_section, pod_stations
    leading = pod_section(d,s,pod_stations(d)[-1])
    shade=d.form.get('outerLip')
    if shade:
        # Extend the outer edge into the shoulder of the upper lip.
        section=[]
        for i in range(5,12):
            x,y,z = leading[i]
            w=sin((i-5)*pi/6)
            section.append([(x,y-.012,z-.006),(x,y+.01,z+.002),
                            (x+s*.003*w,y+.024+.008*w,z-.003),
                            (x,y+.016,z-.011-.016*w),(x,y-.018,z-.008)])
        flank.grid(shade,[r+[r[0]] for r in section],flip=s>0,wrap=True)
    spec=d.form.get('innerDuct')
    if spec:
        cx,lo,hi,r=spec
        front=d.podY+.039
        # The top of the vertical mouth blends into the upper chin. Its outer
        # wall leans away from the chassis and pinches back towards the floor.
        def loop(offset,scale):
            ring=[]
            for a in arc(d.level(32,18,8)):
                u,v=signed(sin(a),.62),signed(cos(a),.47)
                t=.5+.5*scale*v
                x=cx+.008*t+.023*t*t+r*scale*u*(.68+.56*t)
                y=front+offset-.071*(1-t)-.014*scale*u
                ring.append((s*x,y,mix(lo,hi,t)))
            return ring
        rings=[loop(y,k) for y,k in ((-.267,1.1),(-.078,1.16),(.001,1.073),
                                     (.006,.982),(.001,.902),(-.014,.86),(-.089,.806))]
        flank.grid(d.form.get('innerBrow','carbon'),rings[:5],flip=s<0,wrap=True)
        flank.grid('weave',rings[4:],flip=s<0,wrap=True,tile=(4,1),
                   shade=lambda p,u,v:.73-.59*v)
        flank.poly('shadow',rings[-1][:-1],flip=s<0)
        if not d.lod:
            flank.hose('raw',rings[4][:-1],.0018,6,closed=True)


def floor_inlet(d,p,s):
    """Curved outer scroll of the Venturi entrance. No extension into the tyre envelope."""
    pos,span,top,curve,back=d.form['fence']
    w=min(d.width/2-.133,d.podHalf+.145)
    start=d.podY-back
    rows=[]
    for f in samples(d.level(28,14,7)):
        h0=d.floorZ+.013+.101*smooth(f*.88+.12)
        h1=d.floorZ+.066+(top-.066)*smooth((f-.02)/.626)-.061*smooth((f-.689)/.311)
        # flanks.floor() already supplies four stationary guide vanes inside
        # each tunnel, the outermost at .677 m. Keep the whole scroll outside.
        x=mix(w-.023,max(pos,.707),smooth((f-.077)/.931))
        y=start+span*f
        rows.append([(s*(x+.021*t-.012*t*t),y-curve*t*(.541+.459*f),mix(h0,h1,t))
                     for t in (0.,.24,.61,.914,1.)])
    thickness=.005
    inside=[[(x-s*thickness,y,z) for x,y,z in row] for row in rows]
    upper=max(row[-1][2] for row in rows)
    def uv(q,u,v):
        t=ratio(q[1],start,start+span)
        return (t if s>0 else 1-t),ratio(q[2],d.floorZ+.015,upper)
    p.grid(d.finish.side('@sill',s),rows,flip=s>0,uv=uv)
    p.grid('weave',inside,flip=s<0,tile=(1,3))
    for k in (0,-1):
        p.grid('raw',[inside[k],rows[k]],flip=(k==0)==(s<0))
        p.grid('raw',[[row[k] for row in side] for side in (inside,rows)],flip=(k==0)==(s>0))
    if not d.lod:
        p.hose('carbon',[r[-1] for r in rows],.0038,6)
        # Exposed, swept leading tip and two short separator ribs.
        for k in (14,19):
            x,y,z=inside[k][1]
            p.rod('graphite',(x,y,z),(x-s*.109,y+.053,z-.059),.004,.003,6,oval=1.6)


def body_slots(d, cowl, s, tree):
    """Fit the louvres to this precise engine cover, including the shoulder bulge."""
    y0,y1,z0,z1,shear,n,lift = d.form['bodySlots']
    step=(y1-y0)/n
    x0=d.backY*.125
    stop=d.backY
    bottom=d.art.get('paint',{}).get('uvCowlSill',d.form.get('uvCowlSill',d.podTop-.031))
    def uv(q,u,v):
        t=ratio(q[1],x0,stop)
        return (t if s>0 else 1-t),ratio(q[2],bottom,d.backbone+.004)
    def sample(y,z,weight):
        hit,_,_,_=tree.ray_cast((s*.44,y,z),(-s,0,0),.435)
        if hit is None:
            raise ValueError(f'Cowl outlet {d.id} outside cover at {y},{z}')
        return (hit.x+s*weight,y,z)
    for k in range(n):
        blade=[]
        for t in samples(d.level(12,6,3)):
            y=y0+step*(k+.037)+t*shear
            z=mix(z0,z1,t)
            h=lift*smooth(t/.183)*smooth((1-t)/.185)
            blade.append([sample(y,z,.001),sample(y+step*.266,z,h+.003),
                          sample(y+step*.37,z,h*.949+.002),sample(y+step*.94,z,.001)])
        cowl.grid('shadow',[r[:2] for r in blade],flip=s<0)
        cowl.grid(d.finish.side('@cover',s),[r[1:] for r in blade],flip=s<0,uv=uv)
        if not d.lod:
            cowl.hose('raw',[r[1] for r in blade],.00165,5)


def camera_fairing(d, p):
    """Teardrop fairing for the stalk under the transverse TV camera."""
    cy=d.backY-d.form['cameraY']
    top=d.backbone+d.camera_height
    nose,aft,beam,tilt=d.form['cameraPlinth']
    path=[]
    for t in samples(d.level(10,6,3)):
        y=cy+tilt*(1-t)
        z=mix(d.backbone-.029,top-.009,t)
        ellipse=[]
        for a in arc(d.level(24,16,8)):
            u,v=cos(a),sin(a)
            chord=mix(nose if v>0 else aft,.046,smooth(t*.957))
            ellipse.append((mix(beam,.028,t)*u*(1.+.204*v),y+v*chord,z))
        path.append(ellipse)
    p.grid('carbon',path,wrap=True,tile=(4,2))
    p.poly('graphite',path[-1][:-1])
    # Keep both aerials at every distance. They set the overall height of
    # the assembly, including its 2 mm extension above the optical barrels.
    for s in SIDES:
        p.rod('black',(s*.059,cy,top+.018),(s*.058,cy-.005,top+.025),.004,.003,6)


def forward_board(d, p, s):
    """2026 floor foot, turning panels and a single chassis brace.

    Section C, Appendix 1, §§6–7 and C3.5.5. XF increases rearwards here.
    Traces are in the same frame as the reference volumes. The trim height
    and the plan boundary apply before adding the floor-to-track offset.
    """
    front,back,lead,fall,bulge,seams=d.form['board26']
    z=d.floorZ
    def edge(xf):
        return .883-.272*max(0.,xf-.815)
    def cap(xf):
        return min(.448,.199+(1.35-xf)*4/7)
    def plate(xf,v):
        t=ratio(xf,front,back)
        crest=min(cap(xf),lead-fall*t**1.46)
        h=mix(.081,crest,v)
        x=edge(xf)-.005-.011*v-bulge*(1-smooth(t/.221))*(.1+.75*v)
        return (s*x,d.wb-xf,z+h)
    shoe=[]
    for t in samples(d.level(21,12,5)):
        xf=mix(front-.005,back+.006,t)
        inner=.653-.021*t
        x=edge(xf)
        h=z+.079-.012*smooth(t)
        shoe.append([(s*inner,d.wb-xf,h+.01),(s*(inner+.02),d.wb-xf,h),
                     (s*(x-.014),d.wb-xf,h),(s*x,d.wb-xf,h+.006)])
    under=[[(x,y,h-.007) for x,y,h in row] for row in shoe]
    p.grid('weave',shoe,flip=s>0,tile=(2,6))
    p.grid('carbon',under,flip=s<0)
    for i in (0,-1):
        p.grid('raw',[[row[i] for row in shoe],[row[i] for row in under]],flip=(s>0)==(i==0))
        p.grid('carbon',[shoe[i],under[i]],flip=(s<0)==(i==0))
    # Full-depth root follows the supporting foot. Only the upper strips
    # split. A small aftward return exposes the leading edge of each blade.
    breaks=[front]+seams+[back]
    for i,(a,b) in enumerate(zip(breaks,breaks[1:])):
        strips=[]
        for u in samples(d.level(16,10,5)):
            xf=mix(a,b,u)
            strip=[]
            for v in samples(d.level(8,5,3)):
                gap=(.002*(1-u)**3 if i else .018*(1-u)**5)*v**1.61
                gap-=(.003 if b!=back else .012)*u**5*v**2
                x,y,h=plate(xf+gap,v)
                h-=.011*(1-u)**6*v**5+.004*u**5*v**4
                if v==0:
                    h=z+.077-.012*smooth(ratio(xf,front,back))
                strip.append((x,y,h))
            strips.append(strip)
        inner=[[(x-s*.0063,y,h) for x,y,h in row] for row in strips]
        def board_uv(q,u,v):
            ahead=ratio(q[1],d.wb-back,d.wb-front)
            return (ahead if s>0 else 1-ahead),ratio(q[2]-z,.077,lead)
        p.grid(d.finish.side('@sill',s),strips,flip=s<0,uv=board_uv)
        p.grid('weave',inner,flip=s>0,tile=(4,2))
        for j in (0,-1):
            p.grid('raw',[[q[j] for q in strips],[q[j] for q in inner]],flip=(s>0)==(j==0))
            p.grid('raw',[strips[j],inner[j]],flip=(s<0)==(j==0))
        if not d.lod:
            p.hose('raw',[q[-1] for q in strips],.00193,6)
            p.hose('graphite',strips[0],.0023,6)
    anchor=plate(.902,.747)
    p.rod('carbon',(s*.158,d.wb-.943,.364),anchor,.0108,.0077,
          steps=d.level(10,7,5),oval=.619,hint=(0,1,0))
    if d.lod<2:
        p.bulb('graphite',anchor,(.009,.014,.011),steps=d.level(10,7,5))
        # The lower ramp folds into the exposed leading edge of the floor.
        for j in range(3):
            xf=1.097+.056*j
            x=edge(xf)
            p.rod('carbon',(s*.562,d.wb-xf,z+.086),(s*(x-.014),d.wb-xf,z+.074),
                  .007,.005,steps=6)




def pitot_array(d):
    """Carbon post nested in the crown with individual forward pressure taps."""
    from forebody import ring_at
    p=d.parts['Monocoque • nose']
    at,height,chord,sockets,reach,lean=d.form['pitotArray']
    y=d.wb+at
    points=[]
    base=ring_at(d,y)[3]
    for t in samples(d.level(14,8,4)):
        w=.006+.013*(1-t)**4
        h=chord*(.44+.66*(1.-t)**4)
        station=y-lean*t
        level=mix(base-.016,base+height,t)
        points.append([(w*cos(a)*(.85+.15*sin(a)),station+h*sin(a),level)
                       for a in arc(d.level(16,12,8))])
    p.grid('weave',points,wrap=True,tile=(1,2))
    p.poly('graphite',points[-1][:-1])
    # Follow the change in slope at the axle. A tangent box would float
    # above the shoulder at one end or sink into it at the other.
    foot=[]
    for t in samples(d.level(14,8,4)):
        yy=y+(2*t-1)*chord*1.48
        high=ring_at(d,yy)[3]
        r=.005+.017*sin(pi*t)**.7
        foot.append([(r*cos(a),yy,high-.003+.015*sin(pi*t)*sin(a))
                     for a in arc(d.level(14,9,6))])
    p.grid('carbon',foot,flip=True,wrap=True)
    if d.lod==2:
        return
    for i in range(sockets):
        z=base+height-.019-i*.038
        yy=y-lean*(z-base)/height+.004
        p.rod('graphite',(0,yy,z),(0,yy+.029,z),.0042,.0033,steps=8)
        p.rod('steel',(0,yy+.027,z),(0,yy+reach,z),.0025,.0019,steps=7)


def build(d):
    if 'pitotArray' in d.form:
        pitot_array(d)
    if d.form.get('mirrorText'):
        mirror_livery(d)
    if d.form.get('innerPlateText'):
        inner_endplate(d)
    if d.halo and d.form.get('haloText'):
        halo_livery(d)
    if 'turning21' in d.form:
        from paint.modern.turning import cascade
        for s in SIDES:
            cascade(d,d.parts['Aero • flow conditioners'],s)
    if not d.venturi:
        return
    cowl=d.parts['Power unit • cowl']
    if d.form.get('cameraPlinth'):
        camera_fairing(d,cowl)
    slots=d.form.get('bodySlots') and d.lod<2
    if slots:
        from mathutils.bvhtree import BVHTree
        tree=BVHTree.FromPolygons(cowl.pts,cowl.faces)
    for s in SIDES:
        if d.form.get('board26'):
            forward_board(d,d.parts['Floor • plank and diffuser'],s)
        if d.form.get('outerLip') or d.form.get('innerDuct'):
            inlet_side(d,d.parts['Flanks • radiators'],s)
        if d.form.get('fence'):
            floor_inlet(d,d.parts['Floor • plank and diffuser'],s)
        if slots:
            body_slots(d,cowl,s,tree)
