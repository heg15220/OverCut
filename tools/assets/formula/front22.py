"""Front wing, 2022–25. Each loading curve uses the individual chassis'
stations, plate outline, horizontal flap reach, nose, lift and cant.

All axes are in the car frame. Distances ahead of the front axle are
positive (-XF in Appendix 1 of the FIA Technical Regulations), heights
are from ground, converted to Z using the reference plane. §§21–26 give
the contour windows for the plan, side and outer diveplane.
"""
from math import sin, cos, pi
from surface import SIDES, arc, samples, mix, ratio, smooth, spline
from wings import raw_front, endplate, plate_window, section
from hinges import stacked_blade, sample


def thickness_main(col):
    return mix(max(.096,.0257/col[3]),.096,smooth((abs(col[0])-.302)/.157))


def thickness_second(col):
    return mix(max(.072,.0257/col[3]),.072,smooth((abs(col[0])-.302)/.157))


SHAPES=[(thickness_main,.034),(thickness_second,.031),(.066,.031),(.066,.031)]


def leading(d,x,half):
    # Both sides of the plan-view envelope slope backwards. The plate
    # begins to roll up just outside the last regulated section at Y=900.
    lead,h=raw_front(d,x/half)
    nose=1.320-.330*x/.900
    ceiling=1.350-.375*x/.975
    ahead=max(nose+.0025,min(lead-d.wb,ceiling-.002))
    if x>.900:
        ahead=mix(ahead,.967,ratio(x,.900,half))
    ref=d.floorZ
    lower=.135-.035*ratio(x,.125,.900)
    # The nose relief in §21.5 lowers the centre. Leave room for the
    # thickness of the lower mainplane skin ahead of its maximum section.
    lower=min(lower,.110+.05*ratio(x,.165,.445))
    h=max(h,ref+lower+.011)
    h=min(h,mix(.204,.158,smooth((x-.71)/.19)))
    return d.wb+ahead,h


def deck(d,x,half):
    """Four profiles in a lateral cutting plane, before fitting the slots."""
    a=abs(x)
    at,h=leading(d,a,half)
    t=ratio(a,.109,half)
    outer=smooth((a-.665)/.235)
    tip=smooth((a-.887)/(half-.887))
    chord=d.form['chord']*(1-.136*sin(t*pi)+.041*t)
    rise=d.form['mainRise']*(1.-.40*outer)
    first=(x,at,h,chord,rise)
    # The aft edge must conceal the triangular plan view surface from
    # below. Inboard the nose has a deeper projection than the wing.
    target=at-d.wb-chord-d.form['flapChord']+.007
    last=1.320-.795*min(a/.8,1.)
    minimum=.800-.250*ratio(a,0,.35)-.075*ratio(a,.35,.9)
    last=min(last-.004,max(minimum+.006,target))
    last=mix(last,.514+(.008 if d.year<2024 else .001),outer)
    last+=.009*tip
    span=at-d.wb-chord-last
    # Three overlapping leaves, with the second profile carrying a larger
    # share of the chord nearer the centre, where it has a much thicker nose.
    gentle=1.-smooth((a-.302)/.15)
    wire=1.-smooth((t-.135)/.181) if d.feature('wire-flap') else 0.
    fractions=[.34+.076*gentle,.33-.029*gentle,.33-.047*gentle]
    tiny=fractions[2]*wire*.952
    fractions[1]+=tiny
    fractions[2]-=tiny
    flow=d.form['flapRise']*(.76+.215*sin(t*pi))*(.699+.301*smooth(t/.46))
    if d.feature('outwash-wing'):
        flow*=1.143-.842*smooth((t-.486)/.416)
    flow*=1.-.774*outer
    cap=d.floorZ+.280+.035*ratio(a,0,.25)-.115*ratio(a,.65,.90)
    flow=min(flow,cap-h-rise-.017)
    prev=at-chord
    leaves=[]
    cumulative=0.
    for i,portion in enumerate(fractions):
        cumulative+=portion
        overlap=min(.018,span*portion*.48)
        length=span*portion+overlap
        target_z=h+rise+.011+max(.015,flow)*cumulative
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
    part.grid('carbon',profile,wrap=True,flip=s<0)
    part.poly('graphite',profile[0][:-1],s>0)
    part.poly('raw',profile[-1][:-1],s<0)
    if s>0:
        edge=[line[1+d.level(5,3,2)] for line in profile]
        d.aero_section['front']['diveplane']=edge

def front(d):
    wing=d.part('front_wing',(0,d.wingY-.097,.122))
    width=d.form['diveplane'][-1]
    wall=d.wingF/2-width
    half=wall-.006
    # Carry every change of curvature and every projection corner into
    # LOD2. Spacing in UV is physical span, not the sample ordinal.
    gap=.108
    coords={gap,half,.300,.350,.480,.650,.775,.800,.883,.900,.910}
    coords.update(half*row[0] for row in d.form['frontStations'] if row[0]*half>=gap)
    coords.update(mix(gap,half,t) for t in samples(d.level(36,18,8)))
    coords.update(mix(.901,half,sin(t*pi*.5)) for t in samples(d.level(7,4,2)))
    xx=[]
    for x in sorted(coords):
        if not xx or x>xx[-1]+1e-6:
            xx.append(x)
    centre=arc(d.level(16,8,4),-gap,gap)
    centreline=[deck(d,x,half)[0] for x in centre]
    section(wing,centreline,'frontWing',t=thickness_main)
    if d.feature('first-slot'):
        second=[deck(d,x,half)[1] for x in centre]
        second,_=stacked_blade(centreline,second,True,.0095,SHAPES[:2])
        section(wing,second,'frontWing',t=thickness_second,camber=.031,detail=True)
    for s in SIDES:
        layers=[list(c) for c in zip(*(deck(d,s*x,half) for x in xx))]
        shade=d.form.get('leftWing') if s<0 else d.form.get('rightWing')
        interval=(gap,half)
        main=layers[0]
        section(wing,main,shade or d.finish.side('@frontWing',s),fwd=s<0,reverse=s<0,
                t=thickness_main,window=interval)
        openings=[]
        for i in range(1,4):
            leaf,slot=stacked_blade(layers[i-1],layers[i],i==1,.0095,SHAPES[i-1:i+1])
            layers[i]=leaf
            openings.append(slot)
            mat=d.form.get('flapTone',shade or d.finish.side('frontWing',s))
            spanning=d.paint_flap and d.art.get('paint',{}).get('spanFlaps')
            if d.paint_flap and (spanning or i==3):
                mat=d.finish.side('@frontFlap',s)
            section(wing,leaf,mat,fwd=s<0,reverse=s<0,t=SHAPES[i][0],camber=.031,
                    detail=True,band=(i,3) if spanning else None,window=interval)
        if not d.lod:
            wing.hose('raw',[(x,y-c,z+h) for x,y,z,c,h in layers[-1]],.0019,6)
        if d.lod<2:
            # Individual slim slot-gap separators. The adjustable flap
            # has distinct upper and lower picks, not a solid bar running
            # diagonally through all four planes.
            for x in (.141,.39,.631,.847):
                parts=[sample(layer,[x*s])[0] for layer in layers]
                for i,(before,after) in enumerate(zip(parts,parts[1:])):
                    a,y,z,c,r=before
                    _,u,h,b,w=after
                    toe=(a,y-.834*c,z+.834*r-.016*c)
                    top=(a,u-.274*b,h+.274*w-.024*b)
                    wing.rod('graphite',toe,top,.009,.006,steps=7,hint=(1,0,0),oval=.269)
                    if not d.lod:
                        wing.rod('brushed',(a-s*.003,top[1],top[2]),(a+s*.003,top[1],top[2]),
                                 .0023,steps=8)
        plate=d.part('front_wing_ep_'+('r' if s>0 else 'l'),(s*wall,d.wingY-.587,.287),wing)
        shape=profile(d,wall)
        endplate(plate,'frontEnd',s,wall,shape,.011)
        # Recessed foot and quarter round rolled fillet. The other end
        # of each slot remains visible between these individual joins.
        for layer in layers:
            x,y,z,c,r=layer[-1]
            turns=[]
            for a in arc(d.level(10,6,3),0,pi/2):
                out=wall-.044+.035*sin(a)
                up=.028*(1.-cos(a))
                row=[]
                for b in samples(d.level(9,5,3)):
                    row.append((s*out,y-b*c+.009*(1.-sin(a)),
                               z+r*b-.031*c*4*b*(1-b)+up*(1.-.4*b)))
                turns.append(row)
            plate.grid('raw',turns,flip=s<0)
            plate.grid('carbon',[[(x-.0019*s,y,z-.002) for x,y,z in row] for row in turns],flip=s>0)
            plate.hose('raw',[q[0] for q in turns],.0018,6)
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
                                      'gapsMm':openings,'wallMm':round(wall*1000,3)}
        diveplane(d,s)
    # Attach the nose either to the mainplane or to the second element.
    # Trace the actual blade surface at the foot of the nose.
    from forebody import land_pylon, support
    tip,_,hx,_=d.tip
    slot=d.feature('first-slot')
    for s in SIDES:
        x=s*(hx*.651-.004)
        root=sample(second if slot else centreline,[x])[0]
        _,y,z,c,h=root
        anchor=y-.461*c
        foot=z+.461*h-.031*c
        rear=min(tip-.179,anchor-.064)
        camber=.031 if slot else .034
        wall=[(x,y-c*t,z+h*t-4*camber*c*t*(1-t)) for t in (.246,.781)]
        wall.extend(land_pylon(d,x,f,.016,.016) for f in (rear,tip-.054))
        support(d,wing,wall,s,d.form.get('pylonTone','carbon'),.014)
        if slot:
            wing.rod('graphite',(x,d.wingY-.162,foot-.034),(x,anchor,foot+.014),.0046,steps=6)
