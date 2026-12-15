"""Front wing, 2022–25. Each loading curve uses the individual chassis'
stations, plate outline, horizontal flap reach, nose, lift and cant.

All axes are in the car frame. Distances ahead of the front axle are
positive (-XF in Appendix 1 of the FIA Technical Regulations), heights
are from ground, converted to Z using the reference plane. §§21–26 give
the contour windows for the plan, side and outer diveplane.
"""
from math import sin, cos, pi
from surface import SIDES, arc, samples, mix, ratio, smooth, spline
from wings import raw_front, endplate, plate_window, section, foil_thickness
from frontdatum import slew
from foreflow import profile as fore_profile, surface_height
from forebody import ring_at
import frontpaint
from hinges import stacked_blade, sample


def thickness_main(col):
    return mix(max(.096,.0257/col[3]),.096,smooth((abs(col[0])-.302)/.157))


def thickness_second(col):
    return mix(max(.072,.0257/col[3]),.072,smooth((abs(col[0])-.302)/.157))


SHAPES=[(thickness_main,.034),(thickness_second,.031),(.066,.031),(.066,.031)]


# Control locations are body coordinates. The outermost half-span varies
# with the width of each cheek and diveplane.
SPAN=(0.,.095,.160,.230,.315,.410,.510,.615,.704,.785,.850,.900)


def section_values(d,x,half):
    spec=fore_profile(d.id)
    curves=[(q,a,b) for q,a,b in zip(SPAN,spec['lead'],spec['exit'])]
    c0,c1,c2,c3,r0,r1,r2=spec['main']
    chord=[(0,c0),(.410,c1),(.785,c2),(half,c3)]
    rise=[(0,r0),(.410,r1),(.900,r2)]
    return [slew(seq,x,i)*.001 for seq,i in ((curves,1),(curves,2),(chord,1),(rise,1))]


def leading(d,x,half):
    # Both sides of the plan-view envelope slope backwards. The plate
    # begins to roll up just outside the last regulated section at Y=900.
    lead,_=raw_front(d,x/half)
    nose=1.320-.330*x/.900
    ceiling=1.350-.375*x/.975
    ahead=max(nose+.0025,min(lead-d.wb,ceiling-.002))
    if x>.900:
        ahead=mix(ahead,.967,ratio(x,.900,half))
    h,exit,ch,rise=section_values(d,x,half)
    lower=.135-.035*ratio(x,.125,.900)
    lower=min(lower,.110+.05*ratio(x,.165,.445))
    # Centre relief and endplate roll. Keep room for the lower skin.
    h=max(h,d.floorZ+lower+.011)
    return d.wb+ahead,h,exit,ch,rise


def deck(d,x,half):
    """Four profiles in a lateral cutting plane, before fitting the slots.

    Control the sweep, camber of the mainplane, outboard loading of each
    leaf and the height of the last lip independently. Actual inter-element
    distances are fitted against the skin after all span cuts are known.
    """
    a=abs(x)
    spec=fore_profile(d.id)
    at,h,exit,chord,rise=leading(d,a,half)
    t=smooth((a-.16)/.59)
    outer=smooth((a-.640)/.240)
    tip=smooth((a-.887)/(half-.887))
    # Continue the curving profiles into the rolled roots at the endplate.
    h+=.011*tip
    exit+=.017*tip
    first=(x,at,h,chord,rise)
    target=at-d.wb-chord-d.form['flapChord']+.007
    last=1.320-.795*min(a/.8,1.)
    minimum=.800-.250*ratio(a,0,.35)-.075*ratio(a,.35,.9)
    last=min(last-.004,max(minimum+.006,target))
    last=mix(last,.514+(.005 if d.year<2024 else .001),outer)
    last+=.009*tip
    span=at-d.wb-chord-last
    mid,edge,prox,dist,upper,heel=(v*.01 for v in spec['loads'])
    second=mix(mid,edge,t)
    third=mix(prox,dist,t)
    fourth=1-second-third
    if d.feature('wire-flap'):
        # Pre-Monaco W15. The final leaf starts as a narrow strip at the
        # nose. Its raised inboard point sits just behind the adjuster.
        pivot=spec['studs'][0]*.001
        loss=(fourth-.020)*(1-smooth((a-pivot+.03)/.079))
        fourth-=loss
        third+=loss
        exit+=.015*max(0.,1-abs(a-pivot-.049)/.057)**2
    cap=d.floorZ+.280+.035*ratio(a,0,.25)-.115*ratio(a,.65,.90)
    exit=min(exit,cap-.006) if a<=.900 else exit
    ramp=max(.001,exit-h-rise)
    prev=at-chord
    leaves=[]
    load=mix(upper,heel,t)
    for i,portion in enumerate([second,third,fourth]):
        overlap=min(.018,span*portion*.48)
        length=span*portion+overlap
        fraction=(load,load+(1-load)*third/(third+fourth),1.)[i]
        target_z=h+rise+ramp*fraction
        leaves.append((x,prev+overlap,target_z-.025,length,.025))
        prev-=span*portion
    return [first]+leaves


def profile(d,span):
    """Side outline of the cheek. Retain the traced shoulder while
    enclosing the small mandatory quadrilateral behind the upper corner.
    """
    poly=d.form['fbContour']
    aft=.483+min(.018,max(0.,d.form['chord']-.194))
    fore=.966+min(.004,d.form['plateBottom']-.142)
    low=d.form['plateBottom']
    high=d.form['plateTop']
    def floor(y):
        return d.floorZ+.102+.025*ratio(y,.825,.475)+.056*(.975-span)
    def crown(u):
        z=[]
        for (x1,v1),(x2,v2) in zip(poly,poly[1:]+poly[:1]):
            if min(x1,x2)<=u<=max(x1,x2):
                z.append(max(v1,v2) if x1==x2 else mix(v1,v2,ratio(u,x1,x2)))
        return mix(low,high,max(z))
    # Front relief, lower wing tip, upper shoulder return and heel. A
    # sample at each change of slope keeps the shape at distance as well.
    values={mix(aft,fore,u) for u,v in poly}
    values.update((aft,fore,.525,.775,.825,.950))
    values.update(mix(aft,fore,u) for u in samples(d.level(19,10,6)))
    def height(y):
        required=.470-.045*ratio(y,.525,.775)-.225*ratio(y,.775,.950)
        clearance=.475-.275*ratio(y,.825,.975)
        raw=crown(ratio(y,aft,fore))+.022
        z=min(max(raw,d.floorZ+required+.003),d.floorZ+clearance-.001)
        if y>.950:
            z=mix(min(d.floorZ+.240,max(.251,crown(ratio(.950,aft,fore))+.016)),
                  low+.048,smooth((y-.950)/(fore-.950)))
        return z
    heights=[(y,height(y)) for y in sorted(values)]
    coords=[(d.wb+aft,floor(aft)+.012)]
    coords.extend((d.wb+y,z) for y,z in heights)
    coords.extend([(d.wb+fore-.007,floor(fore)+.009),(d.wb+fore-.017,floor(fore)),
                   (d.wb+.825,floor(.825)),(d.wb+aft+.012,floor(aft))])
    return coords


def diveplane(d,s):
    """Trim the full width shelf to the outside of its own endplate.

    Keep both longitudinal limits of the reference rectangle inside
    the long outside edge. The forward and rear fillets are beyond it.
    """
    part=d.parts['front_wing_ep_'+('r' if s>0 else 'l')]
    xa=abs(part.pts[0][0])
    aft,fore,high,low,camber,width=d.form['diveplane']
    start=.484+.257*aft
    finish=.858+.278*(fore-.807)
    z0=d.floorZ+.205+low*.082
    z1=min(d.floorZ+.341,z0+.080+max(0.,high-low)*.071)
    profile=[]
    stations=set(samples(d.level(22,12,6)))
    stations.update([ratio(y,start,finish) for y in (.525,.535,.850,.853)])
    for t in sorted(stations):
        y=mix(start,finish,t)
        # Trimming fillets at the two ends of the deflector must not pull
        # the long central part back inside the reference plane.
        shape=1.-.45*smooth(ratio(y,.531,start))-.42*smooth(ratio(y,.852,finish))
        z=mix(z1,z0,.48*t+.52*smooth(t))+camber*.217*sin(2*pi*t)
        edge=xa+width*shape
        r=.005
        row=[(s*(xa-.001),d.wb+y,z+r)]
        # Outboard round-over from the top skin down to its return.
        for u in arc(d.level(10,6,4),0,pi):
            x=edge-r+r*sin(u)
            row.append((s*x,d.wb+y,z+r*cos(u)+.0023*sin(pi*t)))
        row.append((s*(xa-.001),d.wb+y,z-r))
        profile.append(row+[row[0]])
    begin=len(part.uv)
    part.grid('carbon',profile,wrap=True,flip=s<0)
    frontpaint.lip(d,part,begin,profile)
    part.poly('graphite',profile[0][:-1],s>0)
    part.poly('raw',profile[-1][:-1],s<0)
    if s>0:
        edge=[line[1+d.level(5,3,2)] for line in profile]
        d.aero_section['front']['diveplane']=edge

def blade_point(col,f,layer,side=1.):
    """Intersection with one of the skins used in wings.section."""
    x,y,z,c,r=col
    t,camber=SHAPES[layer]
    return (x,y-c*f,z+r*f+c*(side*foil_thickness(f,t(col) if callable(t) else t)
                             -4*camber*f*(1-f)))


def junction(d,wing,contact,layers,s):
    """Half the radiused sole where the actual tip meets its carrier.

    The long noses blend through the centre of blade one. The short
    ones have a completely open passage below blade two, except for the
    two narrow slot stays. The three remaining leaves run under the side
    of the impact fairing. None is suspended from a common vertical rod.
    """
    slot=int(d.feature('first-slot'))
    tip=d.tip[0]
    spec=fore_profile(d.id)
    gap=abs(layers[0][0][0])
    rows=[]
    # Interpolate the actual upper surface for each transverse station
    # (including the forward sweep). First inside the laminate, then
    # growing out and in to the tangent on the belly of the nose.
    cuts=samples(d.level(16,10,6))
    fractions=samples(d.level(10,6,4))
    xo=gap+.023
    for f in cuts:
        spread=xo*(.58+.42*smooth(f/.334)-.122*smooth((f-.758)/.242))
        row=[]
        for q in fractions:
            x=s*spread*q
            col=sample(contact if abs(x)<=gap else layers[slot],[x])[0]
            start=max(.041,(col[1]-tip+.006)/col[3])
            t=mix(start,.938,f)
            x,y,z=blade_point(col,t,slot)
            row.append((x,y,z-.00135))
        x,y,z=row[-1]
        station_y=min(y,tip-.008)
        section=ring_at(d,station_y)
        shoulder=section[1]*mix(.77,.94,smooth(f/.45))
        depth=max(z+.008,surface_height(d,shoulder,station_y)+.012)
        # A concave fillet remains visible just outside the cheek. The
        # section meets the side skin at a different width at every cut.
        for u in samples(d.level(10,6,3))[1:]:
            w=mix(spread,shoulder,u)+.011*sin(pi*u)*sin(f*pi)
            row.append((s*w,mix(y,station_y,u),mix(z,depth,u*u)))
        for u in fractions[1:]:
            row.append((s*shoulder*(1-u),station_y,depth))
        rows.append(row)
    shade='carbon'
    if d.team in ('ferrari','mercedes') and d.year in (2022,2024):
        shade='nose'
    wing.grid(shade,rows,flip=s<0)
    wing.poly(shade,rows[0],flip=s>0)
    wing.poly('carbon',rows[-1],flip=s<0)
    if slot:
        # Distinct incidence of the small stabilisers either side of the
        # open centre. Their feet belong to the mainplane, away from the boot.
        x=s*(gap+.029)
        if d.team=='ferrari':
            x=s*.089
        foot=sample(layers[0] if abs(x)>=gap else d.guide['wingRoot'],[x])[0]
        top=sample(layers[1] if abs(x)>=gap else contact,[x])[0]
        low=blade_point(foot,.887,0,1)
        high=blade_point(top,.128,1,-1)
        wing.rod('graphite',low,high,.0066,.0051,steps=d.level(10,7,5),oval=.35,hint=(1,0,0))
        if not d.lod:
            for a in (low,high):
                wing.bulb('alloy',a,(.0038,.007,.002),steps=8)


def hardware(d,wing,layers,s):
    spec=fore_profile(d.id)
    lo,hi,height,tilt=(v*.001 for v in spec['flap'])
    # Gurney, with taper at both ends of the adjustable portion only.
    if d.lod<2:
        xx={lo,lo+.006,lo+.021,hi-.019,hi-.006,hi}
        xx.update(abs(v[0]) for v in layers[-1] if lo<abs(v[0])<hi)
        profile=sample(layers[-1],[s*x for x in sorted(xx)])
        flange=[]
        for col in profile:
            x,y,z=blade_point(col,.989,3)
            rise=height*(.18+.82*min(1.,(abs(x)-lo)/.021,(hi-abs(x))/.019))
            flange.append([(x,y+.003,z-.001),(x,y,z-.0005),(x,y+.0006,z+rise),
                           (x,y+.002,z+rise+.0004),(x,y+.003,z-.001)])
        wing.grid('raw',flange,flip=s>0,wrap=True)
        if not d.lod:
            wing.hose('raw',[q[2] for q in flange],.00086,5)
    # Pairs of pads, knife-like slot-gap blades and the curved metal
    # adjuster between the fixed and adjustable portion of the rear leaf.
    if d.lod==2:
        return
    for j,cross in enumerate(spec['studs']):
        x=cross*.001
        for i in range(3):
            active=i>=1 and j in (0,len(spec['studs'])-1)
            shift=tilt*(.22+.24*i)*(1 if j not in (0,3) else -.6)
            a=s*(x+shift)
            next_x=a+s*(.005 if active else .002)
            before=sample(layers[i],[a])[0]
            after=sample(layers[i+1],[next_x])[0]
            base=blade_point(before,.809,i)
            crown=blade_point(after,.247,i+1,-1)
            shade='brushed' if active else 'graphite'
            # Avoid a vertical stack: each separator is an individual,
            # tapered aerofoil in its own local slot.
            web=[]
            depth=.024 if active else .014
            for u in samples(d.level(5,3,2)):
                x0,y,z=[mix(q,t,u) for q,t in zip(base,crown)]
                x0+=s*.002*sin(pi*u)
                y+=.005*sin(pi*u)
                chord=depth*(.72+.28*cos(pi*u)**2)
                z+=.002*(2*u-1)
                web.append([(x0+.0017*cos(a),y+chord*sin(a),z-.003*sin(a))
                            for a in arc(d.level(10,6,4),0,2*pi)])
            wing.grid(shade,web,wrap=True)
            if not d.lod or active:
                for q in (base,crown):
                    wing.bulb(shade,q,(.0056,depth+.003,.0026),steps=d.level(10,6,4))
                if active:
                    top=blade_point(after,.238,i+1)
                    wing.rod('brushed',crown,top,.0037,steps=8)
                    wing.rod('brushed',top,(top[0],top[1]+.0007,top[2]+.0036),.007,.005,steps=8)
                    if i==2 and not d.lod:
                        a,b,c=top
                        wing.rod('steel',(a,b,c+.003),(a,b,c+.010),.0042,steps=6)
                        cap='gold' if spec['turn'][-1] and j==len(spec['studs'])-1 else 'raw'
                        wing.rod(cap,(a,b,c+.009),(a,b,c+.0105),.0037,steps=8)
                        if j==len(spec['studs'])-1:
                            # Small fork over the last two flaps.
                            pad=blade_point(before,.67,i)
                            wing.rod('brushed',pad,(a,b,c+.006),.0014,steps=6)


def apply_leaf(d,wing,s,i,columns,gap,half):
    colour,band,interval=frontpaint.finish(d,s,i,(gap,half))
    start=len(wing.uv)
    thickness,camber=SHAPES[i]
    grid=section(wing,columns,colour,fwd=s<0,reverse=s<0,t=thickness,camber=camber,
                 detail=i>0,band=band,window=interval)
    frontpaint.project(d,wing,s,i,start,grid)


def wrap_tip(d,plate,wall,s,layers):
    """Continue both skins into the inner wall of the endplate.

    Keep the mainplane solid from the last chord station. Each of the
    remaining elements turns up separately. A short contact patch leaves
    the leading and trailing corners exposed with a visible part of the
    plate between them. The 2022 cars have much more continuous joins.
    """
    _,lift,*data=fore_profile(d.id)['turn']
    centre=data[3]*.01
    axis=wall-.007
    diagnostics=[]
    for i,layer in enumerate(layers):
        begin=len(plate.faces)
        col=layer[-1]
        x,y,h,c,r=col
        start=abs(x)
        contact=1. if not i else .01*data[i-1]
        # The 18 mm overlap in side elevation is intentional inside the
        # wing. At the wall the sections are nearly vertical. Relieve both
        # corners so their two skins stay apart throughout the roll.
        relief=.014/c
        first=relief if i else 0.
        last=1.-relief if i<3 else 1.
        # Match section() exactly at the exposed end, including LOD2.
        cuts=d.level(6,4,2) if i else d.level(10,6,3)
        chord=[.5-.5*cos(a) for a in arc(cuts,0,pi)]
        span=arc(d.level(10,6,4),0,pi*.5)
        t,camber=SHAPES[i]
        t=t(col) if callable(t) else t
        upper,lower=[],[]
        for angle in span:
            u=sin(angle)
            v=1-cos(angle)
            contraction=smooth((u-.17)/.83)*(1-contact)
            a,b=[],[]
            for f in chord:
                trim=mix(f,centre+.04*(i-2),1.-contact)
                q=mix(f,mix(first,last,trim),smooth((u-.17)/.83))
                y1=y-c*q
                if not i:
                    # Roll the front corner away from the narrow relief at
                    # the leading edge. The trailing edge stays in its slot.
                    y1-=data[4]*.001*v*(1-f)**2
                z=h+r*q-4*camber*c*q*(1-q)
                z+=v*lift*.001*(1.+i*.12+.14*q)
                w=c*foil_thickness(f,t)
                w=mix(w,min(w,.00265),smooth(u))
                w*=1.-.40*contraction
                x1=mix(start,axis,u)
                for side,row in ((1.,a),(-1.,b)):
                    row.append((s*(x1-side*w*u),y1,z+side*w*cos(angle)))
            upper.append(a)
            lower.append(b)
        plate.grid('raw',upper,flip=s<0)
        plate.grid('carbon',lower,flip=s>0)
        for k in (0,-1):
            # Short edge close-outs prevent light leaks between the two
            # skins at oblique angles. The inboard cap belongs to the wing.
            plate.grid('graphite',[[row[k] for row in surface] for surface in (upper,lower)],
                       flip=(k==0)==(s<0))
        if not d.lod:
            plate.hose('raw',[row[-1] for row in upper],.00078,5)
        if s>0:
            seam=upper[-1]+lower[-1]
            diagnostics.append((begin,len(plate.faces),seam))
    return diagnostics


def front(d):
    wing=d.part('front_wing',(0,d.wingY-.097,.122))
    width=d.form['diveplane'][-1]
    wall=d.wingF/2-width
    half=wall-.007-fore_profile(d.id)['turn'][0]*.001
    # Carry every change of curvature and every projection corner into
    # LOD2. Spacing in UV is physical span, not the sample ordinal.
    spec=fore_profile(d.id)
    gap=min(.096,ring_at(d,d.tip[0]-.106)[1]*.726)
    coords={gap,half,.300,.350,.480,.650,.775,.800,.883,.900,.910}
    coords.update(x for x in SPAN if x>gap)
    coords.update(.001*v for v in spec['studs'])
    if d.feature('wire-flap'):
        coords.update((.217,.228,.255,.273,.292,.315,.337,.364))
    coords.update(half*row[0] for row in d.form['frontStations'] if row[0]*half>=gap)
    coords.update(mix(gap,half,t) for t in samples(d.level(36,18,8)))
    coords.update(mix(.901,half,sin(t*pi*.5)) for t in samples(d.level(7,4,2)))
    xx=[]
    for x in sorted(coords):
        if not xx or x>xx[-1]+.00003:
            xx.append(x)
    centre=arc(d.level(16,8,4),-gap,gap)
    centreline=[deck(d,x,half)[0] for x in centre]
    d.guide['wingRoot']=centreline
    frontpaint.strip(d,wing,0,centreline,thickness_main,.034)
    contact=centreline
    if d.feature('first-slot'):
        second=[deck(d,x,half)[1] for x in centre]
        contact,_=stacked_blade(centreline,second,True,spec['gaps'][0]*.001,SHAPES[:2])
        frontpaint.strip(d,wing,1,contact,thickness_second,.031)
    for s in SIDES:
        layers=[list(c) for c in zip(*(deck(d,s*x,half) for x in xx))]
        main=layers[0]
        apply_leaf(d,wing,s,0,main,gap,half)
        openings=[]
        for i in range(1,4):
            leaf,slot=stacked_blade(layers[i-1],layers[i],i==1,
                                    spec['gaps'][i-1]*.001,SHAPES[i-1:i+1])
            layers[i]=leaf
            openings.append(slot)
            apply_leaf(d,wing,s,i,leaf,gap,half)
        junction(d,wing,contact,layers,s)
        hardware(d,wing,layers,s)
        if not d.lod:
            wing.hose('raw',[(x,y-c,z+h) for x,y,z,c,h in layers[-1]],.0019,6)
        plate=d.part('front_wing_ep_'+('r' if s>0 else 'l'),(s*wall,d.wingY-.587,.287),wing)
        shape=profile(d,wall)
        endplate(plate,'frontEnd',s,wall,shape,.011)
        frontpaint.inboard(d,plate,s,len(shape))
        links=wrap_tip(d,plate,wall,s,layers)
        if not d.lod:
            low=min(v[1] for v in shape)
            high=max(v[1] for v in shape)
            for u,v in ((.845,.237),(.168,.779),(.141,.138)):
                h=mix(low,high,v)
                line=plate_window(shape,h)
                y=mix(*line,u)
                plate.rod('alloy',(s*(wall-.003),y,h),(s*(wall+.001),y,h),.0032,steps=8)
        if s>0:
            d.aero_section['front']={'profile':main,'leaves':layers[1:],'plate':shape,'elements':4,
                                      'gapsMm':openings,'wallMm':round(wall*1000,3),'links':links}
        diveplane(d,s)
        if s>0:
            d.aero_section['front'].update(carrier=1+int(d.feature('first-slot')),
                                           neutral=centreline,inboard=contact,rootMm=round(1000*gap,3))
