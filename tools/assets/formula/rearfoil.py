"""Rear assembly, 1988-2021. Axle ordinates are positive forwards in Blender.

Panel, box of the foils, lower beam, gearbox pylons and rear light have
separate datums. See envelopes.json and research/aero for the sources and
the distinction between the rule boxes and the photographed setup.
"""
from math import cos, sin, pi, hypot
from surface import SIDES, arc, samples, ratio, mix, smooth, spline
from wings import section, endplate, plate_fittings, plate_window


def clip(poly,k,level):
    """Clip an outline in elevation to a straight crease of the panel."""
    result=[]
    prev=poly[-1]
    for p in poly:
        inside=k*(p[1]-level)>=0
        if inside!=(k*(prev[1]-level)>=0):
            t=(level-prev[1])/(p[1]-prev[1])
            q=(mix(prev[0],p[0],t),level)
            if (not result or result[-1]!=q) and q!=p:
                result.append(q)
        if inside:
            result.append(p)
        prev=p
    if len(result)>1 and result[-1]==result[0]:
        result.pop()
    return result


def outline(d,outer,cap,chord,more=0.,fullness=0.):
    y=d.year
    bottom=d.form.get('plateHeel',.338 if y<=2008 else .267 if y<=2016 else .27)
    # From 2005 the upper box moves forwards. In elevation the plate can
    # now reach significantly past the trailing edge of the flap.
    add=d.form.get('rearPlateExtension',0.)
    reach=chord+(.060 if y<=2008 or 'plateHeel' in d.form else .076 if y<=2016 else .121)+add
    if 2005<=y<=2016:
        reach=max(reach,outer-(.002 if y<=2008 else .008))
    if y==2004:reach=max(reach,outer-.121)
    if y>=2017:
        reach=max(reach,outer-.066)
    reach+=more
    if d.feature('low-plates'):
        bottom=.071
    if 'rbContour' in d.form:
        profile=d.form['rbContour']
    elif y<=1994 or 'plateHeel' in d.form:
        profile=[(.063,0),(.975,0),(1,.043),(.971,.397),
                 (.965*d.form.get('flange',.982),.951),(.904,1),
                 (.077,1),(0,.973),(0,.478),(.017,.041)]
    elif d.feature('low-plates'):
        profile=[(.17,0),(.916,0),(1,.076),(.995,.261),(.916,.401),(.944,.624),
                 (.995,.971),(.951,1),(.073,1),(.003,.945),(0,.605),(.168,.46)]
    elif y<=2016:
        profile=[(.17,.064),(.89,0),(.946,.126),(.904,.498),(.97,.801),
                 (1,.911),(.941,1),(.037,1),(0,.955),(0,.687),(.052,.51)]
    else:
        profile=[(.275,.056),(.99,0),(1,.097),(.961,.455),(.829,.958),
                 (.788,1),(.049,1),(0,.947),(.076,.742),(.238,.322)]
    if not all(0<=a<=1 and 0<=b<=1 for a,b in profile) or len(profile)<3:
        raise ValueError(f'{d.id} bad rear plate outline')
    def adjust(u):
        return u-fullness*u*(1-u)*(1-2*u)
    poly=[(-outer+adjust(u)*reach,mix(bottom,cap,adjust(v))) for u,v in profile]
    if y>=2017:
        # The 2017/2019 endplates lean aft. Respect both diagonal lines
        # of art. 3.6.7 and the step in width below Z500.
        back=.450 if y<2019 else .550
        height=.800 if y<2019 else .870
        points=[]
        for fy,z in poly:
            aft=back+.26*ratio(z-d.floorZ,.2,height)
            fore=.19*ratio(z-d.floorZ,.37,height)
            points.append((max(-aft,min(fy,-fore)),z))
        poly=points
    return poly


def elevation_area(d,poly):
    # Project onto the longitudinal plane and clip at the limits of the
    # side-view box. Formulae are in metres, return square millimetres.
    high=(.870 if d.year>=2019 else .8 if d.year>=2017 or d.year<=2008 else .95)
    cut=clip(clip(poly,1,d.floorZ+.3),-1,d.floorZ+high)
    cut=clip([(z,fy) for fy,z in cut],-1,-.15 if d.year==2004 else 0.)
    return abs(sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(cut,cut[1:]+cut[:1])))*500000


def minimum_area(y):
    return (0 if y<2004 else 200000 if y==2004 else 230000 if y<=2008
            else 330000 if y<=2016 else 230000 if y<=2018 else 280000)

def fit_outline(d,outer,cap,chord):
    # A telephoto side view can foreshorten a tall plate. Recover the
    # smallest physically credible reach if a traced cutout removes too
    # much area. The profile of the aerofoils is solved separately below.
    threshold=minimum_area(d.year)+500
    p=outline(d,outer,cap,chord)
    if d.year<2004 or elevation_area(d,p)>=threshold:
        return p
    # First use the available room behind the plate, then the window at
    # the leading edge. Do not extend the wing backwards to fill the area.
    def adjust(lo,hi,make):
        best=make(hi)
        if elevation_area(d,best)<threshold:
            return best
        for _ in range(10):
            candidate=(lo+hi)*.5
            m=make(candidate)
            if elevation_area(d,m)>=threshold:
                best=m
                hi=candidate
            else:
                lo=candidate
        return best
    limit=-d.tailY
    if d.plateAft is not None and 'plateAft' in d.tolerance:
        limit=min(limit,d.plateAft+d.tolerance['plateAft'])
    if outer<limit:
        p=adjust(outer,limit,lambda v:outline(d,v,cap,chord))
        if elevation_area(d,p)>=threshold:
            return p
    # Sweep forward around the aft edge. Clipping is done in the
    # projection, so extensions in front of the box contribute no area.
    margin=.074 if d.year>=2017 else .045
    p=adjust(0.,margin,lambda v:outline(d,limit,cap,chord,v))
    if elevation_area(d,p)>=threshold:
        return p
    return adjust(0.,.94,lambda v:outline(d,limit,cap,chord,margin,v))


def cheek(d,wing,s,x,poly):
    # The upper and lower portions of the 2017–21 plates have different
    # spans. A ruled transition keeps side graphics in the same UV frame.
    y=d.year
    cap=max(z for _,z in poly)
    bottom=min(z for _,z in poly)
    a0=d.floorZ+.505
    a1=min(cap-.089,d.floorZ+(.595 if y<2019 else .635))
    def width(z):
        if y<=2016:
            return x
        return mix(.416,x,ratio(z,a0,a1))
    if y<=2016:
        endplate(wing,'rearEnd',s,x,poly,.014)
    else:
        lo=min(v[0] for v in poly)
        hi=max(v[0] for v in poly)
        outer=d.finish.side('@rearEnd',s)
        shade=d.finish.side('rearEnd',s)
        limits=[bottom,a0,a1,cap]
        def vertex(row,inner=0.):
            fy,z=row
            return (s*(width(z)-inner),fy,z)
        for i,j in zip(limits,limits[1:]):
            band=clip(clip(poly,1,i),-1,j)
            if len(band)<3:
                continue
            uv=[(ratio(py,lo,hi) if s>0 else ratio(py,hi,lo),ratio(z,bottom,cap)) for py,z in band]
            area=sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(band,band[1:]+band[:1]))
            flip=(area<0)!=(s<0)
            wing.poly(outer,[vertex(p) for p in band],flip,uv)
            wing.poly(shade,[vertex(p,.014) for p in band],not flip,uv,ao=.7)
            for a,b in zip(band,band[1:]+band[:1]):
                if a[1]==b[1] and a[1] in (a0,a1):
                    continue
                wing.grid('raw',[[vertex(a,.014),vertex(b,.014)],[vertex(a),vertex(b)]],
                          smooth=False,flip=flip)
    if 'plateHardware' in d.form and d.form.get('rbContour'):
        plate_fittings(d,wing,s,x,poly,width)
        return
    if 2001<=y<=2018:
        count=d.form.get('louvres',4)
        for i in range(min(count,1) if d.lod==2 else count):
            z=cap-.058-i*.022
            top=plate_window(poly,z)
            low=plate_window(poly,z-.012)
            if top and low:
                p0=(s*(width(z)+.001),top[1]-.005,z)
                p1=(s*(width(z-.012)+.001),max(low[0],low[1]-.147),z-.012)
                wing.rod('matte',p0,p1,.0029,steps=6)
    if y>=2019:
        length=min(.169,cap-a1-.026)
        rail=[]
        for h in samples(5):
            z=cap-.021-length*h
            bounds=plate_window(poly,z)
            if bounds:rail.append((s*x,bounds[0],z))
        if len(rail)>1:
            wing.hose('brake',rail,.0066,d.level(8,6,5))
    if not d.lod or y>=2017:
        for z,amount in ([(cap-.024,1)] if d.lod else [(cap-.024,5),(bottom+.052,3)]):
            bounds=plate_window(poly,z)
            if not bounds:
                continue
            for j in range(amount):
                fy=mix(*bounds,.084+.832*j/(amount-1))
                wing.rod('brushed',(s*(width(z)-.003),fy,z),(s*(width(z)+.0027),fy,z),.0033,steps=7)


def strut(d,wing,stations,size):
    # Sections in horizontal planes, with a thin trailing edge and a much
    # broader leading radius. Both posts of a pair are independent blades.
    rows=[]
    for _,pos,fy,z,ch in spline([(i,*p) for i,p in enumerate(stations)],d.level(4,2,1)):
        rows.append([(pos+size*sin(a)*(.81+.25*cos(a)),fy+ch*.5*cos(a),z)
                     for a in arc(d.level(16,10,6))])
    wing.grid('weave',rows,wrap=True,tile=(5,8),flip=True)
    wing.poly('carbon',rows[0][:-1])
    wing.poly('carbon',rows[-1][:-1],True)


def supports(d,wing,mount,lead,level,beam_at,beam_z):
    # On a plates-only layout the pillars stop at the beam. The uprights
    # at either end carry the mainplane. From 2014 the beam disappears.
    twin=d.form.get('wingPylon',.084 if d.year>=2014 else .052)
    if d.id=='2011-williams-fw33':
        # The lower spar carries the aft leg of the upper Z wishbone
        # above the differential. A single blade continues into the wing.
        strut(d,wing,[(0,-.071,.243,.224),(0,-.130,.311,.221),
                      (0,-.179,beam_z,.215),(0,-.176,.428,.186),
                      (0,-.159,.495,.118),(0,lead-.092,level-.073,.084),
                      (0,lead-.105,level+.031,.071)],.017)
        wing.rod('graphite',(-.045,-.115,.426),(.045,-.115,.426),.018,steps=12)
        return
    if mount=='plates' and d.year<=2013:
        for s in SIDES:
            x=twin*s
            strut(d,wing,[(x*.8,beam_at+.065,.281,.125),(x,beam_at+.04,.337,.098),
                            (x,beam_at,beam_z+.021,.072)],.011)
        return
    if d.year<=2013:
        for s in ([1] if mount=='single' else SIDES):
            x=.0 if mount=='single' else s*twin
            strut(d,wing,[(x*.9,beam_at+.037,.309,.077),(x,beam_at,beam_z+.014,.102),
                            (x,lead-.107,level-.096,.083),(x,lead-.107,level+.029,.075)],
                  .012 if mount=='single' else .008)
        return
    # Around the split centre line exhaust. The two halves of a single
    # post reunite above it; the stems stop at the upper face of the foil.
    for s in SIDES:
        x=twin*s
        at=-.118 if d.year<=2016 else -.144
        if mount=='single':
            path=[(s*.062,at,.312,.115),(s*.077,at,.451,.086),
                  (s*.069,at,.535,.085),(s*.034,at,.576,.084),(s*.006,at,.594,.086)]
            strut(d,wing,path,.011)
        else:
            strut(d,wing,[(x*.837,at,.31,.13),(x,at,.468,.096),(x,at,.606,.088),
                   (x,lead+.008,level-.069,.085),(x,lead-.019,level+.006,.106),
                   (x,lead-.071,level+.029,.072)],.011)
    if mount=='single':
        strut(d,wing,[(0,at,.58,.087),(0,at+.013,.654,.08),(0,lead+.031,level-.046,.08),
              (0,lead+.018,level+.017,.073),(0,lead-.046,level+.043,.12),
              (0,lead-.075,level+.02,.061)],.012)


def beam(d,wing,span,poly):
    # Post-2004 lower beam has an independent 150–350 mm window. Before
    # 2005 put it far enough back to join even short, swept side plates.
    y=d.year
    end=-.345 if y>=2005 else max(-.495,-d.plate_station+.021)
    z=d.form.get('rearBeamHeight',.364 if y>=1998 else .392 if y>=1995 else .441)
    if y>=2001:
        z=max(d.floorZ+.316,min(z,d.floorZ+(.316 if y<=2008 else .34)))
    rise=.041 if 2001<=y<=2008 else .05
    bow=d.form.get('rearBeamBow',.007 if 2001<=y<=2008 else .021 if y>2008 else .033)
    bridge=d.form.get('rearBeamShape')
    ch=d.form.get('rearBeamChord',.185 if y>=2005 else .214)
    if y>=2005:ch=min(ch,.19)
    def col(x):
        t=abs(x)/span
        lo=z+bow*(smooth(ratio(abs(x),*bridge)) if bridge else t*t)
        forward=end+ch-.009*(1-t*t)
        aft=end
        band=plate_window(poly,lo+.018)
        if band:
            w=smooth((t-.725)/.272)
            forward=mix(forward,min(forward,band[1]),w)
            aft=mix(aft,max(aft,band[0]),w)
        return (x,forward,lo,max(.061,forward-aft),rise-.009*t*t)
    xx=[col(span*(2*t-1)) for t in samples(d.level(26,14,8))]
    top='carbon'
    if d.form.get('rearBeamPrint'):
        # A few early cars carry markings on the upper surface of the
        # lower beam. Later cockpits, pylons and vanes reuse this UV island.
        if y>1995 or d.form.get('pylonPatch')=='@coverTop':
            raise ValueError(f'{d.id}: rear beam needs an unused coverTop panel')
        top='@coverTop'
    section(wing,xx,top,'weave',t=.087,detail=True)
    return end+.51*ch,z


def separators(d,wing,flap,cols):
    # Two-part slot-gap separators. Attach the upper half to the moving
    # surface. A single solid bar would pass through it as the DRS opens.
    if d.lod==2 or d.year<2005:
        return
    offset=(.168 if d.year<2017 and d.year>2008 else .245)
    for s in SIDES:
        x=s*offset
        _,fy,z,c,h=cols(x,0)
        _,py,r,ch,dh=cols(x,1)
        for obj,y0,z0,chord,rise,a,b in ((wing,fy,z,c,h,.54,1.),(flap,py,r,ch,dh,0.,.51)):
            def point(u,lift):
                return (x-.002,y0-u*chord,z0+rise*u-.032*chord*4*u*(1-u)+lift)
            shape=[point(a,-.009),point(mix(a,b,.334),-.014),point(b,-.006),
                   point(b,.007),point(mix(a,b,.372),.014),point(a,.011)]
            obj.slab('carbon',shape,(.004,0,0))


def rear(d):
    y=d.year
    if 1998<=y<=2009:
        from rear98 import rear as period_rear
        return period_rear(d)
    wing=d.part('Rear wing • mainplane')
    span=d.wingR*.5
    cap=d.topR
    chord=d.form.get('rearChord',.405 if y<=1992 else .366 if y<=1997 else .344 if y<2017 else .382)
    outer=min(-d.tailY,d.plateAft or -d.tailY)
    plates=fit_outline(d,outer,cap,chord)
    d.plate_area=round(elevation_area(d,plates),1)
    d.min_plate_area=minimum_area(y)
    d.plate_station=-min(fy for fy,_ in plates)
    for s in SIDES:
        cheek(d,wing,s,span-.002,plates)
    # From 2004–05 onwards the upper stack has its own 350 mm deep box.
    # This is not the length of the plate, which runs back towards the light.
    from_axle=.15 if y==2004 or y>=2017 else 0.
    until=.50 if y==2004 or y>=2017 else .35 if y>2004 else d.plate_station
    min_z=d.floorZ+(.75 if 2014<=y<=2016 else .73 if 2009<=y<=2013 else .65 if y>=2019 else .60)
    if y<=2000:min_z=.48 if y>=1995 else .578
    first=min(d.plate_station-.012,until-.004)
    reach=min(chord,first-from_axle-.003) if y>=2004 else chord
    rise=d.form.get('rearRise',.178 if y<=1997 else .189 if y<2017 else .169)
    sweep=d.form.get('rearSweep',.029 if y<2017 else .046)
    scoop=d.form.get('spoon',.024 if y>=2017 else 0.)
    extra=d.form.get('rearAux',2 if y<=1994 else 1 if y<=2001 else 0)
    if y>=2004:extra=0
    peak=cap-d.form.get('rearPeakDrop',.015 if d.drs else .022)
    root=max(peak-rise,min_z+.013)
    # Three upper sections between 2001 and 2003 fit in the 200 mm box,
    # with a third, slender foil upstream of the two larger sections.
    integrated=extra and y>=2001
    split=d.form.get('rearSplit',.592 if d.drs else .561 if y>=1995 else .553)
    def col(x,leaf):
        u=abs(x)/span
        tip=smooth((u-.674)/.29)
        fy=-first+reach-sweep*(1-u*u)
        last=-first+.002*u**4
        low=root+scoop*u*u
        crown=peak-.009*u**4
        # Narrow the local chord where a notch cuts the endplate. The
        # working surface inboard is unaffected by this attachment detail.
        lead_fit=plate_window(plates,low+.014)
        tail_fit=plate_window(plates,crown-.005)
        if lead_fit:
            fy=mix(fy,min(fy,lead_fit[1]),tip)
        if tail_fit:
            last=mix(last,max(last,tail_fit[0]),tip)
        if last>=fy-.095:
            raise ValueError(f'{d.id} rear wing chord outside the plate')
        ch=fy-last
        height=crown-low
        if integrated:
            l=ch*.351
            g=height*.253
            if leaf<0:
                return x,fy,low,l,g
            fy-=l-.013
            low+=g+.012
            ch=fy-last
            height=crown-low
        leading_length=ch*split
        dh=min(.071,height*(.427 if y>=2011 else .371))
        if leaf==0:
            return (x,fy,low,leading_length,dh)
        start=fy-leading_length+.012
        h=low+dh+.0135
        return (x,start,h,start-last,crown-h)
    half=span-.010
    moving=half
    if d.drs:
        moving=min(half,.3548 if y<2017 else .4548 if y<=2018 else .5048)
    n=d.level(38,20,10)
    xs=[half*(2*x-1) for x in samples(n)]
    xs1=[moving*(2*x-1) for x in samples(n)]
    forward=[col(x,0) for x in xs]
    upper=[col(x,1) for x in xs1]
    # The unpainted underside of the fixed element is often carbon
    # even where its upper face is team-coloured. The default is unchanged.
    under='@rearLogo' if 2019<=y<=2021 and d.form.get('rearPlaneText') else d.form.get('rearSkin','rearWing')
    projection=None
    if 2004<=y<=2021 and d.form.get('rearProjection')=='both':
        # A single sign on two separate skins. Project in closed position,
        # before converting the movable flap to its local pivot coordinates.
        # The logo opens at the slot without duplication or a floating decal.
        if d.form.get('rearPlaneText'):
            raise ValueError(f'{d.id} cannot have split and independent rear marks')
        projection=(moving,root,peak)
        under='@flapRear'
    section(wing,forward,'@rearWing',under,t=.099,slot=d.drs,projection=projection)
    if d.drs:
        from hinges import fit_slot, calibrate
        upper=fit_slot(forward,upper,(.099,.034),(.073,.023),.0123)
    _,at,z,blade,rise=upper[len(upper)//2]
    pivot=.924
    flap=d.part('rear_flap',(0,at-blade*pivot,z+rise*pivot)) if d.drs else wing
    if d.drs:
        d.mounts['rear']={'node':flap.name,'axis':'x','sign':1,'chordM':round(hypot(blade,rise),5),
                          'pivotFraction':pivot}
        calibrate(d,forward,upper,(.099,.034),(.073,.023),tuple(flap.centre),moving)
    section(flap,upper,'@flap','@flapRear',t=.073,camber=.023,slot=d.drs,projection=projection)
    if not d.lod:
        flap.hose('carbon',[(x,fy-c,h+dh) for x,fy,h,c,dh in upper],.0023,5)
    separators(d,wing,flap,col)
    if integrated:
        section(wing,[col(x,-1) for x in xs],'rearWing','@rearLogo',t=.075)
    elif extra:
        for i in range(extra):
            # Early low and high downforce packages. Step alternate lower
            # elements forwards and connect both tips to the traced uprights.
            leaves=[]
            for x in xs:
                u=abs(x)/span
                elevation=root-(extra-i)*.077+.017*u*u
                aft=-first+.119-.039*i
                start=min(aft+.208,-first+reach-.006)
                bounds=plate_window(plates,elevation+.028)
                if bounds:
                    aft=mix(aft,max(aft,bounds[0]),u**4)
                    start=mix(start,min(start,bounds[1]),u**4)
                leaves.append((x,start,elevation,max(.057,start-aft),.058-.007*u*u))
            section(wing,leaves,'rearWing','@rearLogo' if i==extra-1 else 'rearWing',t=.075)
    beam_at,beam_z=beam(d,wing,half,plates) if y<=2013 else (0.,0.)
    kind=d.form.get('wingMount','plates' if 1996<=y<=2013 else 'twin')
    _,lead,h0,c0,_=col(0,0)
    supports(d,wing,kind,lead,h0,beam_at,beam_z)
    if d.drs:
        # Rounded hydraulic actuator, clevis, pin and an outboard trunnion
        # attached to the actual hinge rather than to the rear light.
        base=(0,lead-.105,h0+.082)
        top=(0,at-blade*.764,z+rise*.782)
        wing.bulb('carbon',base,(.021,.096,.028),steps=d.level(20,12,8))
        wing.rod('graphite',(0,lead-.071,h0+.011),base,.017,.013,steps=9,oval=.401)
        wing.rod('chrome',(0,base[1]-.065,base[2]+.004),top,.0052,steps=9)
        flap.box('graphite',top,(.021,.041,.018),.005)
        for s in SIDES:
            py,pz=at-blade*pivot,z+rise*pivot
            wing.rod('alloy',(s*(moving-.006),py,pz),(s*(span-.005),py,pz),.0059,steps=9)
            if not d.lod:
                wing.rod('steel',(s*(moving-.006),py,pz),(s*moving,py,pz),.0093,steps=12)
    d.aero_section['rear']={'mount':kind,'beam':int(y<=2013),'elements':2+extra,
                            'profile':forward,'flap':upper,'plate':plates,
                            'pivot':tuple(flap.centre) if d.drs else None}
