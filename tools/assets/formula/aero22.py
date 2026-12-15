"""Ground-effect rear wings, 2022–25. Dimensions in metres, Blender frame.

Regulated envelopes in 2024 technical regulations, appendix 1 §§27–31.
Each model reproduces a single visual package. Flaps, pylon arrangements,
spoon, DRS slot, beam and tip treatment may vary with race and downforce.
"""
from math import pi, sin, cos, hypot
from surface import SIDES, arc, samples, ratio, mix, smooth, spline
from wings import section, foil_thickness
from hinges import fit_slot, calibrate

# Assembly at the rear view in research/modern/*.json. A single pylon has
# a slot for the exhaust. Twin values are their distance either side of Y0.
# Per-car plan: pylon half-spacing, beam configuration, centre cut, curved
# edge setback, cheek waist and detached outboard slot length. Metres.
PACKAGES={
    '2022-alfa-romeo-c42':     (.077,'pair',.009,.030,.458,.000),
    '2022-alphatauri-at03':    (0.,'pair',.006,.034,.462,.000),
    '2022-alpine-a522':        (.071,'stack',.004,.041,.453,.000),
    '2022-aston-martin-amr22': (.081,'pair',.006,.019,.459,.000),
    '2022-haas-vf-22':         (.090,'pair',.013,.028,.469,.000),
    '2022-mclaren-mcl36':      (0.,'pair',.002,.049,.448,.000),
    '2022-mercedes-f1-w13':    (.072,'pair',.005,.046,.452,.000),
    '2022-red-bull-rb18':      (0.,'stack',.012,.052,.455,.000),
    '2022-williams-fw44':      (0.,'pair',.003,.022,.463,.000),
    '2023-alfa-romeo-c43':     (.077,'stack',.004,.028,.456,.009),
    '2023-haas-vf-23':         (.087,'pair',.012,.045,.465,.025),
    '2023-williams-fw45':      (0.,'pair',.007,.036,.457,.012),
    '2024-alpine-a524':        (0.,'stack',.009,.041,.456,.025),
    '2024-aston-martin-amr24': (0.,'pair',.002,.033,.464,.033),
    '2024-ferrari-sf-24':      (0.,'stack',.006,.029,.462,.021),
    '2024-haas-vf-24':         (.079,'pair',.009,.028,.466,.016),
    '2024-kick-sauber-c44':    (.074,'stack',.013,.057,.469,.023),
    '2024-mclaren-mcl38':      (0.,'pair',.006,.038,.449,.037),
    '2024-mercedes-f1-w15':    (0.,'pair',.018,.044,.458,.025),
    '2024-williams-fw46':      (0.,'pair',.005,.036,.455,.021),
    '2025-haas-vf-25':         (0.,'stack',.006,.047,.453,.026),
    '2025-kick-sauber-c45':    (.077,'stack',.009,.041,.457,.021),
    '2025-mercedes-f1-w16':    (0.,'stack',.011,.052,.469,.029),
    '2025-racing-bulls-vcarb-02':(.078,'pair',.003,.028,.458,.011),
}


# Upper eyelid as seen in the registered side profiles. The first number
# is the drop to the step, then the aft extent at that step and at the lip,
# followed by the corner radius in side elevation (mm). The shoulder returns
# are separate from the movable flap. Their width follows §§27, 29 and 31.
SHOULDER={
    '2022-alfa-romeo-c42':  (33,656,606,21),
    '2022-alphatauri-at03': (57,664,566,19),
    '2022-alpine-a522':     (43,661,543,12),
    '2022-aston-martin-amr22':(43,664,548,11),
    '2022-haas-vf-22':      (53,638,514,7),
    '2022-mclaren-mcl36':   (57,645,516,8),
    '2022-mercedes-f1-w13': (54,651,518,9),
    '2022-red-bull-rb18':   (39,661,612,24),
    '2022-williams-fw44':   (46,668,569,16),
    '2023-alfa-romeo-c43':  (58,646,512,7),
    '2023-haas-vf-23':      (54,653,529,11),
    '2023-williams-fw45':   (42,659,560,31),
    '2024-alpine-a524':     (47,661,520,11),
    '2024-aston-martin-amr24':(33,669,608,23),
    '2024-ferrari-sf-24':   (55,650,511,14),
    '2024-haas-vf-24':      (44,663,534,16),
    '2024-kick-sauber-c44': (37,673,638,8),
    '2024-mclaren-mcl38':   (48,656,530,12),
    '2024-mercedes-f1-w15': (43,665,610,23),
    '2024-williams-fw46':   (31,667,610,28),
    '2025-haas-vf-25':      (49,655,518,9),
    '2025-kick-sauber-c45': (36,666,605,21),
    '2025-mercedes-f1-w16': (50,656,510,8),
    '2025-racing-bulls-vcarb-02':(46,662,549,14),
}


def wing_support(d,wing,spacing,lead,height):
    # Tapered airfoil structure, split below the upper end of the pipe.
    # The single swan neck goes up and over the leading edge and returns
    # to the lower blade. The twin pylons meet the underside independently.
    def strip(stations,halfspan,flip):
        rows=[]
        for _,x,y,z,th,depth in spline([(i,*row) for i,row in enumerate(stations)],d.level(4,3,1)):
            rows.append([(x+halfspan*th*sin(a),y+depth*cos(a),z) for a in arc(d.level(16,10,6))])
        wing.grid('weave',rows,flip=flip,wrap=True,tile=(4,9))
        wing.poly('carbon',rows[0][:-1],flip=not flip)
        wing.poly('carbon',rows[-1][:-1],flip=flip)
    if spacing:
        for s in SIDES:
            x=spacing*s
            strip([(x*.92,-.184,.331,1.35,.122),(x,-.185,.492,1.14,.097),
                   (x,-.209,.583,1.,.073),(x,lead-.073,height-.048,.956,.068),
                   (x,lead-.092,height+.032,1.22,.082)],.011,False)
        return
    for s in SIDES:
        strip([(s*.067,-.158,.334,1.49,.114),(s*.074,-.163,.464,1.,.092),
               (s*.052,-.15,.539,.886,.078),(s*.018,-.133,.575,1.,.066),
               (s*.009,-.139,.593,.95,.056)],.012,False)
    strip([(0,-.139,.573,.995,.061),(0,-.126,.641,.946,.059),
           (0,lead+.013,height-.021,.945,.054),(0,lead-.041,height+.018,1.17,.102),
           (0,lead-.118,height+.044,1.23,.093),(0,lead-.141,height+.06,.872,.069)],
          .019,False)


def beam(d,wing,configuration,waist):
    # Reintroduced 2022. On the bi-plane, the upper element sits above
    # the leading edge. On the other solution it is further aft.
    stacked=configuration=='stack'
    count=d.form.get('wingBeam',1 if configuration=='single' else 2)
    for k in range(count):
        lead=-.278 if not k else -.309 if stacked else -.424
        chord=.189 if not k else .161 if stacked else .116
        start=.395 if not k else .486 if stacked else .455
        upper=.054 if not k else .034 if stacked else .06
        for s in SIDES:
            # Leave the central cutout around the titanium exhaust. The
            # 118 mm pipe and 10 mm clearance require at least 69 mm on
            # each side. The roots close over the sides of the rear spine.
            cols=[]
            for u in samples(d.level(19,11,6)):
                f=.158+u*.842
                z=start+.019*f**2+.009*f**4-.007*sin(pi*f)
                if k:
                    z-=.009*smooth((.31-f)/.152)
                w=min(.459,waist-.004+.017*ratio(z,.416,.546))
                x=s*mix(.073 if k else .0695,w,u)
                cols.append((x,lead-.008*f**2,z,chord-.024*f**3,upper-.011*f**2))
            if s>0:
                d.aero_section['rear'].setdefault('beams',[]).append(cols)
            section(wing,cols,'carbon','weave',t=.093,camber=.032,detail=True,fwd=s<0)
            x=s*(waist-.039)
            wing.rod('graphite',(x,lead-.091,start+.047),(x+s*.031,lead-.115,start+.063),
                     .007,steps=6,oval=.41)
            # Inner tie and outboard slot separator, fixed to both profiles.
            x0,y0,z0,c0,h0=cols[0]
            if not k:
                wing.rod('carbon',(s*.047,y0-.063,z0-.016),(x0+s*.012,y0-.053,z0+.014),
                         .012,steps=7,oval=.55)
            else:
                wing.rod('weave',(x0+s*.006,y0-.014,z0-.002),(x0+s*.007,-.419,.429),
                         .013,steps=7,oval=.23)
                if not d.lod:
                    x2=s*(waist-.126)
                    wing.rod('raw',(x2,y0-.025,z0+.006),(x2,-.437,.441),
                             .012,steps=8,oval=.225)


def rolled_tip(d,plate,s,span,slot,rows):
    """Fixed part of the second profile, outside the two DRS bearings.

    The 2022 shoulders ease into the mainplane. Later packages have a
    separate cut running in from the nose of the tab. Do not model this
    as a plate normal to the wing. Retain the hollow between both skins.
    """
    half,fy,h,c,rise=d.aero_section['rear']['flap'][-1]
    def wall(y,z):
        # Intersection with the cambered side skin at this station.
        def x_at(row):
            a=ratio(y,row[0][1],row[-1][1])*(len(row)-1)
            i=min(int(a),len(row)-2)
            return mix(abs(row[i][0]),abs(row[i+1][0]),a-i)
        for before,after in zip(rows,rows[1:]):
            if z<=after[0][2]:
                return mix(x_at(before),x_at(after),ratio(z,before[0][2],after[0][2]))
        return x_at(rows[-1])
    top=[]
    bottom=[]
    for a in arc(d.level(14,8,5),0,pi/2):
        u=sin(a)
        fold=1.-cos(a)
        up=[]
        below=[]
        for r in arc(10,0,pi):
            t=.5-.5*cos(r)
            # Round the crown down and tuck the forward lip back. The
            # setting of the fixed tip must not depend on the DRS angle.
            turn=fold*(.032-.28*slot)
            z=h+rise*t-c*4*.023*t*(1.-t)+turn*(.13-1.11*t)
            y=fy-c*t-u*(.003+(.006+slot)*(1.-t)**2)
            x=mix(half+.003,wall(y,z)-.004,u)
            dz=foil_thickness(t,.075)*c*mix(1.,.52,fold)
            up.append((s*x,y,z+dz))
            below.append((s*x,y,z-dz))
        top.append(up)
        bottom.append(below)
    if s>0:
        d.corner_skins=(top,bottom)
    def back(p,u,v):
        # Continue just the painted border. The main lettering ends inboard
        # of the bearing and must stay attached to the movable flap.
        if d.form.get('rearProjection')=='both':
            base=d.topR-.001*d.rearProfile['centreMm']
            u=ratio(p[2],base,d.topR-.005)
        return (.002 if s<0 else .998,u)
    plate.grid('rearWing',top,flip=s<0)
    plate.grid('@flapRear',bottom,flip=s>0,uv=back)
    for k in (0,-1):
        plate.grid('raw',[[u[k],l[k]] for u,l in zip(top,bottom)],flip=(s<0)==(k==0))
        plate.grid('carbon',[top[k],bottom[k]],flip=(s<0)==(k!=0))
    if not d.lod:
        plate.hose('raw',[b[-1] for b in bottom],.0018,6)


def endplate(d,s,span,waist,tip,slot,columns):
    plate=d.part('Rear wing • cheek '+('L' if s<0 else 'R'))
    # Horizontal slices of the panel, progressively flaring out behind
    # the wheel. The lower leg is inside the tyre and the shoulder curls
    # out only after clearing the upper rear quadrant of its swept volume.
    cap=d.topR
    inner=(d.axles[1]-d.tyreR)*.5
    x0=span-.006
    # In longitudinal elevation the light reaches right back to the
    # regulated trailing corner, even on a yawed photo where it appears
    # shorter. Below the tip the endplate must hide RS-RW-RWEP.
    head=min(x0-.045,.550,inner-.012)
    drop,elbow,peak,fillet=[v*.001 for v in SHOULDER[d.id]]
    shelf=max(.837,min(cap-drop,.865))
    rim=.673
    stations=[
        (.375,.445,-.478,-.279),(.410,.448,-.603,-.264),
        (.443,waist-.013,-.630,-.249),(.553,waist+.004,-.643,-.216),
        (.625,waist+.023,-.653,-.188),(.681,head-.016,-.661,-.165),
        (.706,head,-.664,-.156),(.757,mix(head,x0,.444),-.670,-.150),
        (.816,x0-.007,-rim,-.146)]
    # For a concave cut the side plate first rolls almost flat and
    # then returns to the rear blade. A square-ended tip loses only the
    # small radius of the outer laminate before the bridge goes inboard.
    bridge=min(peak-.019,.512)
    lip=max(shelf+.008,cap-.004)
    mid=mix(shelf,lip,.49)
    def forward(h):
        return min(bridge,.355+max(h-d.floorZ-.825,0.)*.175/.085+.008)
    stations.extend([
        (shelf,x0,-elbow,-.186),
        (shelf+.003,x0,-(elbow-fillet*.53),-forward(shelf+.003)),
        (mid,x0-.002,-mix(elbow,peak,.82 if fillet<.017 else .41),
         -max(forward(mid),bridge-fillet*1.41)),
        (lip-.006,x0-.008,-mix(peak,elbow,.045 if fillet<.017 else .207),-bridge),
        (lip,x0-.016,-peak,-(bridge+.006))])
    rows=[]
    for z,breadth,rear,fore in spline(stations,d.level(4,2,1)):
        # Clear the rising roof of the reference envelope near the lip.
        # Roll aft behind the shoulder, in front of the light's inner edge.
        if z>d.floorZ+.806:
            fore=min(fore,-.355-(z-d.floorZ-.825)*.175/.085-.011)
            rear=min(rear,fore-.021)
        row=[]
        for t in samples(d.level(12,8,4)):
            # Cambered endplate with the prescribed lamp rail at its lip.
            h=ratio(z,.706,cap)
            bend=(.009+.004*(1-h))*(2*t-1)**2
            x=breadth-bend+.006*sin(pi*t)
            y=mix(rear,fore,t)
            h=z+.004*sin(pi*t)
            # The innermost face follows the tyre side of the upright.
            # From XR 555 the return has a second bevel facing the flap.
            lower=.4115+.020*ratio(h,.371,.561)+.050*ratio(h,.561,.706)
            outboard=smooth((-y-.509)/.046)*smooth((h-.741)/.071)
            x=max(x,.011+lower,mix(x,.592,outboard))
            row.append((s*x,y,h))
        rows.append(row)
    if s>0:
        d.aero_section['rear']['plate']=[row[0] for row in rows]+[row[-1] for row in reversed(rows)]
    inside=[[(x-s*.011,y,z) for x,y,z in row] for row in rows]
    if s>0:
        d.cheek_skins=(rows,inside)
    plate.grid(d.finish.side('@rearEnd',s),rows,flip=s<0,uv=lambda v,u,t:(u if s>0 else 1-u,ratio(v[2],.375,cap)))
    plate.grid('rearEnd',inside,flip=s>0)
    for i in (0,-1):
        plate.grid('carbon',[rows[i],inside[i]],flip=(i==0)==(s<0))
        plate.grid('carbon',[[a[i],b[i]] for a,b in zip(rows,inside)],flip=(i==0)==(s>0))
    edge=[(x-s*.0055,y,z) for x,y,z in (r[0] for r in rows)]
    plate.hose('raw',edge,.004,6)
    if not d.lod:
        plate.hose('raw',[r[-1] for r in rows],.0026,6)
    rail=[p for p in edge if d.floorZ+.510<=p[2]<=d.floorZ+.853]
    if len(rail)>=2:
        plate.hose('graphite',rail,.0075,7)
        plate.hose('brake',[(x,y-.006,z) for x,y,z in rail],.0058,6)
        if not d.lod:
            for x,y,z in rail[1::2]:
                plate.rod('red',(x,y-.012,z),(x,y-.016,z),.004,steps=7)
    # Reuse the full cambered cross section at the join and turn it upwards
    # as a continuous curved tip. Both skins share the same cosine samples
    # and end profile as the mainplane. Close the nose and the trailing edge.
    outer=span-.010
    start=span-.019-tip
    upper=[]
    lower=[]
    for a in arc(d.level(20,11,5),0,pi/2):
        x=s*mix(start,outer,sin(a))
        _,y,h,c,rise=columns(x,0)
        up=[]
        low=[]
        for r in arc(10,0,pi):
            t=.5-.5*cos(r)
            h0=h+rise*t-c*4*.042*t*(1.-t)
            thickness=c*foil_thickness(t,.101)
            # Swing the surface normal inward through the fillet.
            dx=thickness*s*sin(a)
            dh=thickness*cos(a)
            y0=y-c*t
            up.append((x-dx,y0,h0+dh))
            low.append((x+dx,y0,h0-dh))
        upper.append(up)
        lower.append(low)
    if s>0:
        d.return_skins=(upper,lower)
    plate.grid('rearWing',upper,flip=s<0)
    if d.form.get('rearProjection')=='both':
        base=cap-.001*d.rearProfile['centreMm']
        half=span-.057
        plate.grid('@flapRear',lower,flip=s>0,
                   uv=lambda p,u,v:(ratio(p[0],-half,half),ratio(p[2],base,cap-.005)))
    else:
        plate.grid('@rearLogo' if 'rearLogo' in d.drawn_panels else 'carbon',lower,
                   flip=s>0,uv=lambda p,u,v:(.001 if s<0 else .999,u))
    for k in (0,-1):
        plate.grid('raw',[[u[k],l[k]] for u,l in zip(upper,lower)],flip=(s<0)==(k==0))
    plate.hose('raw',[r[0] for r in upper],.0025,6)
    rolled_tip(d,plate,s,span,slot,rows)
    # Tip connecting strap and DRS bearing at the chord end.
    x=s*(span-.057)
    # Use the same hinge line at both ends, including on wings with
    # a deep centre notch or a swept outer third.
    _,y0,z0=d.aero_section['rear']['pivot']
    bracket=[(x-s*.004,y0+.058,z0-.061),(x-s*.004,y0+.022+slot,z0-.007),
             (x-s*.004,y0-.012,z0+.001),(x-s*.004,y0-.033,z0-.054)]
    plate.slab('carbon',bracket,(s*.014,0,0),flip=s<0)
    plate.rod('alloy',(x-s*.014,y0,z0),(s*(span-.016),y0,z0),.0057,steps=9)
    if not d.lod:
        plate.rod('raw',(x-s*.013,y0,z0),(x+s*.008,y0,z0),.008,steps=13)
        plate.rod('steel',(x-s*.015,y0,z0),(x-s*.014,y0,z0),.005,steps=8)


def rear(d):
    spacing,configuration,notch,setback,waist,slot=PACKAGES[d.id]
    wing=d.part('Rear wing • mainplane')
    span=d.wingR*.5
    cap=d.topR
    edge=d.form.get('rearWingEdge',.536)
    chord=d.form.get('rearChord',.378)
    rad=d.form.get('wingTipCurve',.103)
    sweep=d.form.get('rearSweep',.008)
    # Centre and outer-depth targets are estimates from each corresponding
    # rear view, measured near the symmetry plane and at ~85% semispan.
    # The garage shots require a pitch allowance. Keep the two shoulders
    # independently rounded as the blade cuts across a rolled profile.
    shape=d.rearProfile
    depth=shape['centreMm']*.001
    spoon=shape['bowlMm']*.001
    moving=shape['flapMm']*.001
    inner,outer=shape['ramp']
    base=max(d.floorZ+.686,cap-depth+.004)
    xs=[span-.019-rad,span-.057]
    height=cap-.005-moving-base-.018
    # Cambered shoulders unroll into the pressure side. Use the same
    # function at the hinge, in the slot solver and in the finished mesh.
    def col(x,leaf):
        w=abs(x)
        u=w/span
        bowl=spoon*(.156*smooth((u-.17)/.54)+.844*smooth((u-inner)/(outer-inner)))
        h=base+bowl
        lip=cap-.005-notch*(1.-smooth(w/.039))-.004*u**2
        y=-edge+chord-sweep*(1-u*u)-setback*smooth((u-.72)/.28)
        last=-edge-.013*smooth((u-.82)/.12)+.007*smooth((u-.96)/.04)
        length=y-last
        main=length*(.56+.055*u**3)
        rise=min(height-.037*ratio(bowl,0.,spoon),.843-h)
        # Roll the pressure face while keeping the rear slot clear.
        t=ratio(w,xs[0],span-.010)
        turn=1.-(1.-t*t)**.5
        lift=turn*min(.092,max(.005,d.floorZ+.818-h))
        end=rise+.12*lift
        y-=.016*t
        # The second section must have the shorter chord, including the
        # rise. A fixed depth percentage fails this check on high-drag wings.
        span_chord=y-last+.014
        extra=((lip-h-end-.010)**2-(end-lift)**2)/(2*span_chord)
        main=max(main,.5*span_chord+extra+.004)
        if not leaf:
            return (x,y,h+lift,main,end-lift)
        start=y-main+.014
        level=h+end+.015
        return (x,start,level,start-last,lip-level)
    n=d.level(54,32,20)
    projection=None
    if d.form.get('rearProjection')=='both':
        projection=(xs[1],cap-depth,cap-.005)
    stations=[xs[1]*(2*v-1) for v in samples(n)]
    for i,half in enumerate(xs):
        x_values=stations if i else [-half]+[v for v in stations if abs(v)<half-.00015]+[half]
        blade=[col(x,i) for x in x_values]
        if not i:
            rear_face='@flapRear' if projection else '@rearLogo' if 'rearLogo' in d.drawn_panels else 'rearWing'
            section(wing,blade,'@rearWing',rear_face,t=.101,camber=.042,projection=projection,slot=True)
            forward=blade
            continue
        continued=[col(q[0],0) for q in blade if q[0]<-xs[0]]+forward+[
            col(q[0],0) for q in blade if q[0]>xs[0]]
        blade=fit_slot(continued,blade,(.101,.042),(.075,.023),.0113 if d.year==2025 else .0123)
        _,y,h,c,rise0=blade[len(blade)//2]
        fulcrum=(0,y-.954*c,h+.953*rise0)
        flap=d.part('rear_flap',fulcrum)
        d.mounts['rear']={'node':flap.name,'axis':'x','sign':1,'chordM':round(hypot(c,rise0),5),
                          'pivotFraction':.954}
        calibrate(d,continued,blade,(.101,.042),(.075,.023),fulcrum,.48)
        section(flap,blade,'@flap','@flapRear',t=.075,camber=.023,projection=projection,slot=True)
        if not d.lod:
            flap.hose('raw',[(x,y-c,z+dh) for x,y,z,c,dh in blade],.0021,5)
            if slot:
                for s in SIDES:
                    _,yy,zz,cc,hh=col(half*s,1)
                    flange=[(s*half,yy,zz),(s*half,yy-cc*.46,zz+hh*.44),
                            (s*half,yy-cc*.767,zz+hh*.783),(s*half,yy-cc,zz+hh)]
                    flap.hose('graphite',flange,.0037,6)
    d.aero_section['rear']={'mount':'twin' if spacing else 'single','beam':d.form.get('wingBeam',2),
                            'elements':2,'profile':forward,'flap':blade,'wingtip':slot,'pivot':fulcrum}
    for s in SIDES:
        endplate(d,s,span,waist,rad,slot,col)
    # A teardrop actuator fairing and telescopic rod above the spoon. The
    # mechanical pivot and the moving blade are kept through mesh compression.
    _,lead,h0,c0,_=col(0,0)
    wing_support(d,wing,spacing,lead,h0)
    beam(d,wing,configuration,waist)
    axis=lead-.106
    wing.bulb('carbon',(0,axis,h0+.09),(.026,.109,.032),steps=d.level(24,12,8))
    wing.rod('graphite',(0,axis+.041,h0+.006),(0,axis,h0+.089),.017,steps=9,oval=.41)
    _,yf,zf,cf,rf=col(0,1)
    lug=(0,yf-.764*cf,zf+.79*rf)
    wing.rod('alloy',(0,axis-.069,h0+.098),lug,.005,steps=9)
    flap.box('carbon',lug,(.023,.045,.02),.007)
    if not d.lod:
        for s in SIDES:
            wing.rod('alloy',(s*.025,axis,h0+.092),(s*.028,axis,h0+.092),.004,steps=8)
        flap.rod('brushed',(-.014,lug[1],lug[2]),(.014,lug[1],lug[2]),.005,steps=9)
