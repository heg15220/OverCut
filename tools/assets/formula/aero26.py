"""2026 front and rear assemblies. FIA section C, appendix 1 §§21–32.

The reference volumes are geometric bounds. Section stations and endplate
silhouettes below are visual reconstructions against the particular car's
front, rear, plan and flank references in research/modern/2026.json.
Positive Y is forward, X is lateral, ground is Z=0, distances in metres.
"""
from math import atan2, cos, sin, pi
from hinges import calibrate, fit_slot, forward_travel, inclined_axis, sample
from surface import SIDES, arc, samples, mix, smooth, ratio, spline
from wings import section, outline

# Front: base of separator, four heights (centre, valley, crest, outboard),
# sweep, crest station, centre and end chords, combined rise of flaps,
# diveplane height, height and position of the footplate roll.
FRONT={
    'alpine':       (.641,(.118,.129,.203,.182),.174,.794,.202,.171,.099,.311,.054,.78),
    'aston-martin': (.651,(.117,.122,.178,.174),.154,.712,.224,.183,.092,.273,.039,.82),
    'haas':         (.656,(.118,.126,.159,.189),.169,.723,.229,.183,.079,.309,.047,.79),
    'mclaren':      (.663,(.116,.123,.193,.181),.192,.844,.218,.173,.108,.226,.041,.75),
    'racing-bulls': (.633,(.119,.129,.169,.192),.167,.932,.204,.175,.094,.253,.034,.766),
    'williams':     (.664,(.116,.133,.216,.179),.173,.721,.214,.173,.103,.288,.066,.788),
}
# Rear: spoon drop, fixed and movable chord, blend, support foot and
# half-spacing of the centre pylons. Crown height comes from metrology.
REAR={
    'alpine':       (.053,.212,.176,.47,.357,.085),
    'aston-martin': (.043,.221,.162,.26,.370,.062),
    'haas':         (.058,.219,.153,.79,.357,.071),
    'mclaren':      (.047,.212,.156,.35,.362,.084),
    'racing-bulls': (.052,.203,.179,.65,.357,.095),
    'williams':     (.048,.224,.165,.31,.351,.069),
}
# Outer face in elevation, starting at the leading foot. Preserve the
# straight lips, high square corners and recess in front of the tyre.
CHEEK={
    'alpine':       ((.0,.07),(.034,.32),(.161,.468),(.465,.808),(.712,.94),(.996,1),(.968,.684),(.946,.421),(.99,.026)),
    'aston-martin': ((.0,.047),(.024,.422),(.083,.577),(.334,.746),(.74,.972),(.887,1),(.865,.64),(.917,.319),(1,.006)),
    'haas':         ((.0,.07),(.042,.491),(.211,.637),(.61,.936),(.884,1),(.893,.789),(.916,.458),(1,.019),(.983,.006)),
    'mclaren':      ((.0,.05),(.068,.49),(.215,.704),(.493,.85),(.793,1),(.942,.942),(.919,.755),(.891,.467),(.98,.02)),
    'racing-bulls': ((.0,.09),(.022,.55),(.106,.737),(.225,.82),(.824,1),(.886,.842),(.931,.463),(.995,.13),(.96,.01)),
    'williams':     ((.0,.0),(.016,.365),(.082,.529),(.27,.742),(.49,.865),(.822,1),(.839,.642),(.875,.318),(.942,.105),(1,.029)),
}
# Actual chordwise extent of the cheek is independent of the blade and
# the curve of the outside channel. Last value is the lateral kick-in.
END={
    'alpine':       (.556,.381,.081,.017), 'aston-martin':(.549,.382,.060,.019),
    'haas':         (.536,.384,-.004,.032),'mclaren':(.517,.404,-.028,.051),
    'racing-bulls': (.486,.354,.047,.023), 'williams':(.561,.378,.077,.047),
}
# Side elevations of the aft corners. Each pair is front and rear XR
# (positive aft). Ordered from waist through shoulder to upper corner.
TAIL={
    'alpine':       ((.325,.605),(.232,.683),(.176,.694),(.173,.684)),
    'aston-martin': ((.336,.596),(.247,.69),(.158,.695),(.162,.684)),
    'haas':         ((.322,.603),(.232,.66),(.182,.70),(.185,.693)),
    'mclaren':      ((.344,.583),(.247,.701),(.172,.708),(.166,.693)),
    'racing-bulls': ((.321,.603),(.225,.69),(.157,.703),(.152,.699)),
    'williams':     ((.335,.592),(.251,.697),(.183,.711),(.175,.701)),
}


def front_contour(d,ystart,depth,bottom,top):
    """Trace the two edges by heights. Keep the team's lead-in, taper
    and heel clear of the front wheel, including when a reference was
    shot with the wheels turned or a visible camber on the front axle.
    Appendix 1 RV-FWEP-BODY and RS-FWEP-SIDE. Limits in the FIA frame.
    """
    shape=CHEEK[d.team]
    lo=d.floorZ+.076
    hi=min(d.floorZ+.372,max(d.floorZ+.352,top+.036))
    lead=ystart-d.wb
    breaks=[lo,hi]+[d.floorZ+z for z in (.080,.115,.175,.225,.298,.350)]
    breaks+=[mix(lo,hi,t) for u,t in shape]
    # A horizontal cut has one leading and one trailing intercept.
    fore=[]
    aft=[]
    for h in sorted(set(breaks)):
        t=ratio(h,lo,hi)
        profile=shape+(shape[0],)
        crossings=[mix(a,b,ratio(t,v,w)) for (a,v),(b,w) in zip(profile,profile[1:])
                   if min(v,w)<=t<=max(v,w)]
        if not crossings:  # lowest points use the common inboard shoe
            crossings=[0.,1.]
        z=h-d.floorZ
        req_front=.950+.025*ratio(z,.080,.175)-.350*ratio(z,.175,.350)
        req_back=.400+.060*ratio(z,.080,.225)+.015*ratio(z,.225,.350)
        roof=.750+(.375-z)*2.4
        contact=(.4625**2-(.360-z)**2)**.5
        a=min(lead,roof-.004,max(req_front+.006,lead-depth*min(crossings)))
        b=max(contact+.003,min(req_back-.004,lead-depth*max(crossings)))
        fore.append((h,a))
        aft.append((h,b))
    def curve(points):
        return [(d.wb+y,z) for z,y in spline(points,d.level(4,3,2))]
    return curve(fore)+list(reversed(curve(aft)))


def winglet(d,p,side,shape,ys,base,span,lip,dive,crest):
    """Continuous C-section with a rolled lip. Depth follows the tyre keep-out."""
    s=side
    half=shape
    a=d.team
    # In frontal projection the shoe stays nearly level through its inner
    # half. The rounded crown on a Williams is quite different from the
    # short, square step under the Haas blade.
    ink='carbon'
    width=.186 if a=='haas' else .232 if a in ('alpine','racing-bulls') else .301
    rows=[]
    arcstep=samples(d.level(28,16,9))
    for u in sorted(set(arcstep+[crest-width,crest,crest+.095])):
        if u<crest:
            angle=ratio(u,crest-width,crest)
            toe=smooth(angle) if a!='haas' else smooth(angle/.71)*(.92+.08*angle)
        else:
            angle=ratio(u,crest,1.)
            toe=(1-angle**2)**.62
            if a=='haas':
                toe=(1-.432*smooth(angle/.38))*(1-smooth((angle-.48)/.518))
        zp=base+.005+lip*toe
        offset=.08 if a=='haas' else .119 if a=='williams' else .092
        x=s*mix(half-.018,span-.0018,u)
        lead=min(ys-.014-offset*u**1.42,d.wb+1.285-.375*abs(x))
        lead=max(lead,d.wb+1.004-.125*ratio(abs(x),.670,.895))
        length=lead-d.wb-(.423+.0005*sin(pi*u))
        row=[]
        for t in samples(d.level(17,9,5)):
            z=zp+(.013+.006*u)*t**2+.006*(1-t)**4-.005*u*sin(t*pi)
            z+=(-.025*t*toe if a in ('haas','alpine') else .009*t*toe)
            xx=x-s*t**3*(.029*u*(1-u))
            limit=.119+.049*smooth((abs(xx)-.750)/.058)
            z=d.floorZ+max(.086,min(limit,z-d.floorZ))
            row.append((xx,lead-length*t,z))
        rows.append(row)
    p.grid(ink,rows,flip=s<0)
    under=[[(x,y,z-.0105) for x,y,z in row] for row in rows]
    if s>0:
        d.foot_skins=(rows,under)
        d.dive_skins=[]
    p.grid('weave',under,flip=s>0,tile=(4,6))
    for j in (0,-1):
        p.grid('raw',[[row[j] for row in rows],[row[j] for row in under]],flip=(j==0)==(s<0))
        p.grid('raw',[rows[j],under[j]],flip=(j==0)==(s>0))
    p.hose('graphite',[row[0] for row in rows],.0032,steps=6)
    if a in ('haas','racing-bulls','williams','aston-martin','alpine'):
        # Short single outside blade visible against the front tyre.
        reach={'haas':.205,'racing-bulls':.166,'williams':.190,'aston-martin':.162,'alpine':.234}[a]
        cols=[]
        for u in samples(d.level(13,8,4)):
            x=s*(half-.013+u*reach)
            z=dive+.004+.013*u**2-(.017 if a=='williams' else .008)*u
            ys0=min(ys-.145-.061*u,d.wb+.930)
            z=min(z,d.floorZ+.375-(ys0-d.wb-.750)*5/12-.009)
            cols.append((x,ys0,z,.124-.048*u,.02-.009*u))
        if s>0:
            d.dive_skins.append((cols,.048))
        section(p,cols,'carbon',fwd=s<0,t=.048,detail=True)
        if not d.lod:
            p.hose('raw',[(x,y,z) for x,y,z,_,_ in cols],.0018,steps=5)
            if a in ('haas','williams'):
                p.rod('graphite',(s*half,ys-.152,dive+.006),(s*(half+.024),ys-.166,dive+.032),.0025,steps=6)
    elif a=='mclaren':
        for j in range(2):
            cols=[(s*(half-.004+.097*u),ys-.097-.106*u-.012*j,dive+.011*u+.025*j,
                   .117-.097*u,.014) for u in samples(d.level(10,6,3))]
            section(p,cols,'carbon',fwd=s<0,t=.055,detail=True)
            if s>0:
                d.dive_skins.append((cols,.055))


def front_carrier(d,wing,s,blade,single):
    """Sweep a pair of different stays between the sprung nose and fixed
    front blade. Orient the feet at the actual local blade incidence and
    terminate the upper roots inside the new underside cross-sections.
    """
    from forebody import ring_at
    from foreflow import profile, surface_height
    from wings import foil_thickness
    x0,x1,lead,aft,camber,fillet=[v*.001 for v in profile(d.id)['bearings']]
    # AMR26 is alone here in sitting on the second element. Its attachment
    # must stay behind the open central portion of the mainplane.
    rear=d.tip[0]-aft
    fore=d.tip[0]-lead
    gauge,curvature=(.064,.032) if single else (.091,.041)
    sides=d.level(24,16,10)
    path=[]
    for u in samples(d.level(16,9,5)):
        wall=[]
        for a in arc(sides,0.,pi*2):
            chord=(1.-cos(a))*.5
            v=sin(a)*(.97+.21*cos(a))
            eta=mix(.205,.874,chord)
            run=mix(fore,rear,chord)
            shoulder=ring_at(d,run)[1]
            # Straight twin supports, swept-out shoulders or integral arch,
            # as seen in the front and top reference photographs.
            out=x0+(x1-x0)*smooth((u-.22)/.78)
            out+=camber*sin(pi*u)*(.48 if d.team=='racing-bulls' else .94)
            lateral=.004-.0015*chord+fillet*((1-u)**5+2.55*u**5)
            x=out+v*lateral
            x=mix(x,min(shoulder*.936,x1)+v*(.005+fillet),u**6)
            _,y,z,c,h=sample(blade,[s*x])[0]
            y0=y-c*eta
            z0=z+h*eta+c*(foil_thickness(eta,gauge)-4*curvature*eta*(1-eta))-.002
            z1=surface_height(d,min(x,shoulder*.977),run)+.018
            y=mix(y0,run,.55*u+.45*smooth(u))+.007*sin(pi*u)*(-1 if single else 1)
            wall.append((s*x,y,mix(z0,z1,u)))
        path.append(wall)
    wing.grid('carbon',path,wrap=True,flip=s<0)
    wing.poly('carbon',path[0][:-1],flip=s>0)
    wing.poly('graphite',path[-1][:-1],flip=s<0)
    if d.lod<2:
        # Distinct heel and two locating washers in the fixed element.
        wing.hose('raw',path[1][:-1],.00145,steps=6,closed=True)
        for t in (sides//8,sides//3):
            x,y,z=path[1][t]
            wing.rod('graphite',(x,y,z-.003),(x+s*.003,y,z),.0044,steps=8)


def front(d):
    """C3.10 wings, section shape defined at the blade; pivots are in metres."""
    tip,centre,hx,fh=d.tip
    sidewall,heights,sweep,apex,chord0,chord1,lift,dive,lip,crest=FRONT[d.team]
    n=d.level(38,19,10)
    wing=d.part('front_wing',(0,d.noseY-.144,.152))
    mounts=[]
    low,near,high,end=heights
    y0=d.noseY
    # C §§21/22 (coordinates to the reference plane). The working area
    # narrows considerably at the nose. A short centre section cannot take
    # the full outboard chord without running outside the trailing boundary.
    sweep=min(sweep,(y0-d.wb-.696)*.605)
    single=d.team=='aston-martin'
    divided=d.team in ('williams','racing-bulls')
    def column(x,i):
        w=abs(x)
        u=w/sidewall
        lead=min(y0-sweep*u**1.46,d.wb+1.285-.375*w)
        h=mix(low,near,smooth(u/.354))
        h=mix(h,high,smooth((u-.29)/(apex-.29)))
        h=mix(h,end,smooth((u-apex)/(1-apex)))
        ch=mix(chord0,chord1,u**2)-.009*sin(pi*u)
        dh=.036+(.007 if d.team=='haas' else .011)*sin(pi*u)
        c=.109+.023*(1-u)+.014*sin(u*pi)
        room=lead-d.wb-max(.475,.750-.625*w)-.004
        length=ch+c*1.914-.030
        # The flaps only start outboard of the nose element, so the inner
        # section can run all the way through under the support web.
        if length>room:
            ch=min(ch,room*.68+.021)
            c=(room-ch+.030)/1.914
        zmin=d.floorZ+.060+.055*ratio(w,.100,.675)
        zmax=d.floorZ+(.200+.100*w/.4 if w<.4 else .300-.025*(w-.4)/.275)
        h=max(h,zmin+.012)
        if i==0:
            return (x,lead,h,ch,dh)
        camber=lift*(.538+.553*smooth(u/.753)-.342*smooth((u-.722)/.278))
        dz=.011
        camber=min(camber,zmax-(h+dh+2*dz)-.004)
        if i==1:
            return (x,lead-ch+.016,h+dh+dz,c,.486*camber)
        return (x,lead-ch-c+.03,h+dh+2*dz+.486*camber,c*.914,.514*camber)
    for s in SIDES:
        edge='l' if s<0 else 'r'
        uvals=samples(n)
        root=max(.073,hx*.948)
        seam=.139 if d.team=='racing-bulls' else .146 if d.team=='williams' else min(.147,root)
        # Bridge the two halves along the centre plane below the nose.
        main=[column(s*sidewall*u,0) for u in uvals]
        section(wing,main,d.finish.side('@frontWing',s),fwd=s<0,reverse=s<0,t=.091,camber=.041,slot=True)
        fixed_skin=(.091,.041)
        flap_skin=(.064,.032)
        leaves=[]
        for j in (1,2):
            start=0. if single and j==1 else seam
            blade=[column(s*mix(start,sidewall-.006,u),j) for u in uvals]
            blade=fit_slot(main if j==1 else leaves[0],blade,
                           fixed_skin if j==1 else flap_skin,flap_skin,.0105)
            leaves.append(blade)
        moving=leaves[int(single)]
        hinge,axis,bearings=inclined_axis(moving[0],moving[-1])
        inner=min(bearings,key=lambda pt:abs(pt[0]))
        pivot=d.part('front_flap_'+edge,hinge,wing)
        # Match the reduction in incidence to the working section rather
        # than applying a common rotation around the transverse car axis.
        _,ym,zm,_,_=moving[len(moving)//2]
        _,yo,zo,co,ro=leaves[-1][len(leaves[-1])//2]
        incidence=atan2(zo+ro-zm,ym-yo+co)
        angle,travel=forward_travel(leaves[0] if single else main,moving,
                                    flap_skin if single else fixed_skin,bearings,
                                    min(.209,max(.095,.417*incidence)))
        mounts.append({'node':pivot.name,'axis':'x','hinge':axis,'sign':1,'angleRad':angle,
                       'elements':[3] if single else [2,3]})
        stationary=[]
        for j,blade in enumerate(leaves,1):
            fixed=single and j==1
            start=0. if fixed else seam
            spanning=d.paint_flap and d.art.get('paint',{}).get('spanFlaps')
            mat='@frontFlap' if d.paint_flap and (spanning or j==2) else 'frontWing'
            opts=dict(t=.064,camber=.032,fwd=s<0,reverse=s<0,band=(j,2) if spanning else None,
                      window=(start if fixed else root,sidewall-.006),slot=True)
            section(wing if fixed else pivot,blade,d.finish.side(mat,s),**opts)
            if not fixed:
                centre_leaf=[column(s*mix(0.,seam-.002,u),j) for u in samples(d.level(10,6,3))]
                before=main if j==1 else leaves[0] if single else stationary[0]
                centre_leaf=fit_slot(before,centre_leaf,
                                     fixed_skin if j==1 else flap_skin,flap_skin,.0105)
                stationary.append(centre_leaf)
                section(wing,centre_leaf,'carbon',**opts)
                if divided:
                    _,yc,zc,cc,rc=centre_leaf[-1]
                    wing.rod('graphite',(s*seam,yc-.005,zc),(s*seam,yc-cc,zc+rc),
                             .0037,.0023,steps=6)
        pivot.hose('raw',[(x,y-ch,z+dh) for x,y,z,ch,dh in leaves[-1]],.00155,steps=5)
        for t in (.016,.371,.782,.981):
            x=s*mix(seam,sidewall-.007,t)
            _,y,z,ch,r=sample(leaves[0],[x])[0]
            _,y2,z2,ch2,r2=sample(leaves[1],[x])[0]
            pivot.rod('graphite',(x,y-ch*.49,z+r*.462),(x,y2-ch2*.158,z2+r2*.155),
                      .0041,.0032,steps=6,oval=.436)
            if t<.1 or t>.9:
                _,yb,zb,cb,rb=column(x,0)
                wing.rod('carbon',(x,yb-cb*.725,zb+rb*.632),(x,y-ch*.266,z+r*.235),
                         .0068,.0048,steps=8,oval=.61)
        # Australian GP declarations and front-on photos show which surfaces
        # are paired, the fixed centre, and the actuator under or beside it.
        side_actuator=d.team=='racing-bulls'
        if side_actuator or s>0 or d.team=='mclaren':
            xi=s*(.366 if side_actuator else .037 if d.team=='mclaren' else 0.)
            _,yc,zc,cc,rc=column(xi,1 if single else 0)
            _,yf,zf,cf,rf=column(xi,2 if single else 1)
            case=(xi,yc-cc*.71,zc+rc*.78+.01)
            wing.bulb('carbon',case,(.014 if side_actuator else .018,.075,.023),steps=d.level(16,10,6))
            rod_end=(xi,yf-cf*.483,zf+rf*.43)
            wing.rod('steel',(xi,case[1]-.041,case[2]),rod_end,.004,steps=7)
            if d.lod==0:
                wing.rod('alloy',(xi-.008,rod_end[1],rod_end[2]),(xi+.008,rod_end[1],rod_end[2]),.006,steps=9)
                wing.rod('graphite',(xi,case[1],case[2]),(xi,case[1]-.062,case[2]),.007,steps=9)
            # Torque link from the actuator to the pair of inboard pivots.
            if not side_actuator:
                for arm in ([s] if xi else SIDES):
                    wing.rod('graphite',rod_end,(arm*seam,*inner[1:]),.0054,.0042,steps=7)
        direction=(axis[0],-axis[2],axis[1])
        for bearing in bearings:
            def along(t):
                return tuple(v+k*t for v,k in zip(bearing,direction))
            pivot.rod('steel',along(-.008),along(.008),.0062,steps=10)
        if s>0:
            d.aero_section['front']={'profile':main,'leaves':leaves,'centre':stationary,
                                     'elements':3,'supports':bearings,'pivot':hinge,
                                     'slot':travel,'incidenceRad':round(incidence,6)}
        # The AMR26 is supported at the second element (its first slot runs
        # through the centre), while the other cars land on the mainplane.
        front_carrier(d,wing,s,leaves[0] if single else main,single)
        plate=d.part('front_wing_ep_'+edge,(s*sidewall,y0-.382,.188),wing)
        reach,top,extension,kick=END[d.team]
        ystart=min(main[-1][1]+extension,d.wb+1.285-.375*(sidewall+.023))
        bottom=.122 if d.team in ('haas','williams') else .125
        depth=min(reach,ystart-d.wb-.394)
        poly=front_contour(d,ystart,depth,bottom,top)
        top=max(z for _,z in poly)
        depth=ystart-min(y for y,_ in poly)
        poly=outline(d,'fbContour',poly)
        outer=[]
        tex=[]
        for y,z in poly:
            u=ratio(ystart-y,0,depth)
            v=ratio(z,bottom,top)
            # A bowed upper edge and a kick-in at the lifting tip.
            a=sidewall+.008-kick*v**1.83+.006*sin(u*pi)-.009*smooth((v-.66)/.34)
            outer.append((s*a,y,z))
            tex.append((1-u if s>0 else u,v))
        if s>0:
            d.aero_section['front']['plate']=outer
        inside=[(x-s*.017,y,z) for x,y,z in outer]
        if s>0:
            d.front_skins=(outer,inside)
        plate.poly(d.finish.side('@frontEnd',s),outer,s<0,tex)
        plate.poly('red' if d.team=='haas' else 'frontEnd',inside,s>0,tex,ao=.77)
        plate.grid('raw',[inside+[inside[0]],outer+[outer[0]]],flip=s<0,wrap=True)
        plate.hose('graphite',outer,.0021,steps=6,closed=True)
        # The return is a solid rolled edge. Attach the flap to the inside.
        for j in (0,1):
            x,y,z,ch,dh=leaves[j][-1]
            plate.rod('graphite',(x-s*.003,y-ch*.62,z+dh*.53),
                      (s*(sidewall+.005),y-ch*.62,z+dh*.53),.005,steps=7)
        winglet(d,plate,s,sidewall,ystart,bottom,d.wingF/2,lip,dive,crest)
        if not d.lod:
            for i in (.126,.49,.729):
                plate.rod('steel',(s*sidewall,ystart-depth*i,bottom+.025),
                          (s*(sidewall+.019),ystart-depth*i,bottom+.025),.0028,steps=7)
            # A slender underwing strake behind the crest.
            x=s*.502
            _,fy,fz,_,_=column(x,0)
            plate.slab('carbon',[(x,fy-.034,fz-.008),(x,fy-.225,fz+.04),
                       (x,fy-.221,.106),(x,fy-.067,.107)],(s*.004,0,0),flip=s<0)
    d.mounts['front']=mounts


def rear(d):
    """High flat upper leaf, scooped mainplane and waisted, swept supports.

    The rear leaf follows the actual hinge, not the tail/crash light plane.
    The two thin outer endplate lights are part of the fixed assembly.
    """
    drop,basechord,flapchord,curve,heel,leg=REAR[d.team]
    cap=d.topR
    wing=d.part('Rear wing • mainplane')
    span=d.wingR/2-.002
    xend=span-.014
    count=d.level(44,26,14)
    tail=max(-.625,d.tailY+.033)
    # C3.11.6 fixes the transverse axis inside the aft half of the flap.
    # The Alpine runs the pivot farther forward for more downward travel.
    moving=.532
    core=d.team in ('alpine','aston-martin','haas','racing-bulls')
    def col(x,i):
        t=abs(x)/xend
        rise=mix(t*t,smooth(t),curve)
        lower=d.floorZ+.725+.060*ratio(abs(x),.15,.575)
        crest=cap-.005-.007*(1-t*t)
        floor=max(min(cap-.143+drop*rise,crest-.061),lower+.0165)
        dz=min(.031-.008*t,max(.008,(crest-floor)*.36-.012))
        aft=tail+.015*t**2
        if not i:
            return (x,aft+basechord+flapchord-.016,floor,basechord,dz)
        return (x,aft+flapchord,floor+dz+.013,flapchord,crest-floor-dz-.013)
    xx=[xend*(2*t-1) for t in samples(count)]
    base=[col(x,0) for x in xx]
    base_skin=(.094,.029 if d.team=='haas' else .047)
    flap_skin=(.071,.034) if core else (.077,.024)
    section(wing,base,'@rearWing','rearWing',t=base_skin[0],camber=base_skin[1],slot=True)
    def fit(xs):
        upper=[col(x,1) for x in xs]
        if not core:
            return [fit_slot(base,upper,base_skin,flap_skin,.010)]
        lower=[(x,y,z,ch*.58,r*.476) for x,y,z,ch,r in upper]
        higher=[(x,y-ch*.54,z+r*.56,ch*.46,r*.44) for x,y,z,ch,r in upper]
        second=fit_slot(base,lower,base_skin,flap_skin,.010)
        return [second,fit_slot(second,higher,flap_skin,(.074,.034),.010)]
    blades=fit([moving*(2*t-1) for t in samples(count)])
    _,yf,zf,_,_=sample(blades[0],[0])[0]
    _,ye,ze,ce,re=sample(blades[-1],[0])[0]
    c,h=yf-ye+ce,ze+re-zf
    fulcrum=.51 if d.team=='alpine' else .921
    pivot=(0,float(yf-c*fulcrum),float(zf+h*fulcrum))
    flap=d.part('rear_flap',pivot)
    d.mounts['rear']={'node':flap.name,'axis':'x','sign':1,'chordM':round(float((c*c+h*h)**.5),5),
                      'elements':[2,3] if core else [2],'pivotFraction':fulcrum}
    calibrate(d,base,blades[0],base_skin,flap_skin,pivot,moving,active_pair=(c,h))
    for j,blade in enumerate(blades):
        section(flap,blade,'@flap','@flapRear',t=.074 if j else flap_skin[0],
                camber=flap_skin[1],band=(j+1,2) if core else None,slot=True)
    d.rear_skins=[base_skin,flap_skin]+([(.074,.034)] if core else [])
    if not d.lod:
        flap.hose('raw',[(x,y-c0,z+h0) for x,y,z,c0,h0 in blades[-1]],.0018,steps=6)
    d.aero_section['rear']={'mount':'twin','beam':0,'elements':len(blades)+1,'profile':base,
                            'flap':blades[0],'additional':blades[1:],'pivot':pivot}
    for s in SIDES:
        side='L' if s<0 else 'R'
        plate=d.part('Rear wing • cheek '+side)
        # Fit the sloping lower leg to the volume of C §31.1 and to the
        # individual side trace. The upper panel extends past the wing flap,
        # its chord and the lamp position are independent of that hinge.
        waist,shoulder,neck,lip=TAIL[d.team]
        # Fixed returns on both shoulders beyond the rotating flap.
        returns=fit([s*mix(moving+.002,xend,u) for u in samples(3)])
        if s>0:
            d.rear_tabs=returns
        for j,blade in enumerate(returns):
            section(plate,blade,'rearWing',t=.074 if j else flap_skin[0],camber=flap_skin[1],fwd=s<0,slot=True)
        heel=max(heel,.367)
        seat=min(.618,-d.tailY-.008)
        stations=[(.299,heel,.456,.392),(.344,heel,seat,.364),
                  (.356,heel+.002,.636,.362),(.428,heel+.004,waist[1],waist[0]),
                  (.509,heel+.043,.633,.292),(.634,span-.076,shoulder[1],shoulder[0]),
                  (.718,span-.018,neck[1],neck[0]),(.746,span-.009,neck[1],neck[0]),
                  (.771,span-.007,neck[1],neck[0]),(.846,span-.005,lip[1],lip[0]),
                  (cap-.026,span-.003,lip[1],lip[0]),(.916,span-.004,.744,lip[0]+.018),
                  (cap,span-.004,.743,lip[0]+.026)]
        rows=[]
        for z,side_x,a,b in spline(stations,d.level(4,2,1)):
            h=z-d.floorZ
            # RS-RWEP covers both lamp corners. Keep the stepped waist
            # within the intersection of the skewed XZ and YZ volumes.
            a=max(a,.635+.109*ratio(h,.310,.870)) if h>=.310-1e-8 else a
            b=min(b,.372-.210*ratio(h,.310,.700)+.085*ratio(h,.800,.870))
            a=min(a,.745,.621+(h-.250)/3,.445+4*(h-.250))
            b=max(b,.152,.3765-(h-.250)*.215/.450)
            def cross(u):
                edge=.003 if z>.752 else .006
                hh=h+.003*sin(u*pi)
                lower=.345+.190*ratio(hh,.425,.700)
                upper=.375+.200*ratio(hh,.375,.675)
                x=max(lower+.016,min(upper-.001,side_x-edge*(2*u-1)**2))
                return (s*x,-mix(a,b,u),d.floorZ+hh)
            rows.append([cross(u) for u in samples(d.level(14,7,3))])
        if s>0:
            d.aero_section['rear']['plate']=[row[0] for row in rows]+[row[-1] for row in reversed(rows)]
        face=d.finish.side('@rearEnd',s)
        plate.grid(face,rows,flip=s<0,uv=lambda v,u,t:(u if s>0 else 1-u,ratio(v[2],.287,cap)))
        inside=[[(x-s*.015,y,z) for x,y,z in row] for row in rows]
        if s>0:
            d.cheek_skins=(rows,inside)
        plate.grid('rearEnd',inside,flip=s>0)
        for j in (0,-1):
            plate.grid('carbon',[rows[j],inside[j]],flip=(j==0)==(s<0))
            plate.grid('carbon',[[a[j],b[j]] for a,b in zip(rows,inside)],flip=(j==0)==(s>0))
        plate.hose('raw',[r[0] for r in rows],.0032,steps=6)
        # Light strip follows the trailing edge. The main and moving elements
        # are seated 14 mm inside the shell and meet this shoulder.
        rail=[r[0] for r in rows if r[0][2]>.745]
        plate.hose('brake',rail,.0073,steps=7)
        if not d.lod:
            for j in range(len(rail)-1):
                x,y,z=rail[j]
                plate.rod('red',(x,y-.004,z),(x,y-.009,z),.0042,steps=7)
        foot=s*(heel-.023)
        plate.rod('weave',(foot,-.414,.310),(s*.242,-.319,.193),
                  .034,.043,steps=d.level(12,8,4),oval=.504)
        plate.rod('carbon',(s*.252,-.311,.207),(s*.075,-.305,.294),.019,.026,steps=9,oval=.41)
        # Slender paired pylons on either side of the exhaust. They pass
        # under the leading edge and wrap round the upper face of the foil.
        x=s*leg
        _,y,z,ch,_=col(x,0)
        pts=[(x,-.453,.397),(x,-.421,.513),(x,y-.115,z-.044),
             (x,y-.081,z+.022),(x,y-.031,z+.013)]
        wing.hose('carbon',pts,[.026,.018,.019,.016,.009],steps=d.level(14,8,5),
                  oval=.46,hint=(1,0,0))
        yp,zp=pivot[1:]
        wing.rod('steel',(s*(moving-.01),yp,zp),(s*(span-.001),yp,zp),.006,steps=9)
        plate.rod('graphite',(s*(span-.004),yp,zp),(s*(span+.002),yp,zp),.009,steps=d.level(11,8,6))
    wing.box('raw',(0,yf-.01,zf-.018),(.064,.112,.053),.012)
    wing.rod('steel',(0,yf-.018,zf-.007),(0,pivot[1],pivot[2]+.003),.0058,steps=9)
    flap.box('carbon',pivot,(.032,.053,.035),.007)


def rain_light(d,p,y):
    # Twin rows of lenses around a recessed, dark centre.
    z=d.floorZ+.300
    frame='orange' if d.team=='mclaren' else 'graphite'
    p.box('carbon',(0,y,z),(.118,.065,.158),.016)
    p.box(frame,(0,y-.034,z),(.106,.011,.143),.01)
    p.rod('matte',(0,y-.039,z),(0,y-.042,z),.043,steps=d.level(40,20,10),hint=(1,0,0),oval=1.36)
    for k in range(2 if not d.lod else 1):
        radius=.041-k*.011
        rings=[(radius*sin(a),y-.043,z+radius*1.306*cos(a)) for a in arc(d.level(32,18,12))[:-1]]
        p.hose('brake',rings,.006 if d.lod<2 else .007,steps=5,closed=True)
        if not d.lod:
            for x,_,h in rings[::2]:
                p.rod('red',(x,y-.047,h),(x,y-.05,h),.0047,steps=7)
    if not d.lod:
        for i in SIDES:
            for j in SIDES:
                p.rod('alloy',(i*.043,y-.039,z+j*.06),(i*.043,y-.042,z+j*.06),.0029,steps=6)
