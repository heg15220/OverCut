"""Blender construction for 1976–1987. RF-3D-01/02/04/05/06, SRS §7.2.

The dimensions in the appearance table are silhouette estimates in mm.
Axle spacing is independent. See research/heritage for variant selection.
"""
from math import cos, sin, pi

SIDES=(-1,1)


def mix(a,b,t):
    return a+(b-a)*t

# Centreline and aero stations, measured from the nearest axle. The front
# families distinguish the broad shovel, its raked form, the wedge ending in
# two separate planes and the small sports-car type nose with a centre inlet.
#             family   XF   XR  front  nose   tip  pod    pod   cowling roll rear   wing
#                              span  beam   half width   top   crown   bar  chord  top
PANEL = {
 'boro-001':       ('wedge',860,710,1400,198,115,638,448,556,934,356,790),
 'brabham-bt44b':  ('wedge',910,739,1430,200,125,636,429,561,1125,363,854),
 'brabham-bt45':   ('wedge',968,744,1460,205,158,658,430,567,928,387,796),
 'brm-p201b':      ('spoon',829,766,1410,224,182,675,464,601,1148,399,868),
 'ensign-n174':    ('spoon',865,732,1440,218,162,634,442,597,1110,388,875),
 'ensign-n176':    ('wedge',885,714,1440,198,114,657,446,567,929,368,793),
 'ferrari-312t2':  ('wedge',980,776,1410,207,136,685,413,650,924,406,794),
 'fittipaldi-fd03':('spoon',929,740,1420,225,164,659,445,605,1160,360,863),
 'fittipaldi-fd04':('rake',905,734,1420,213,181,674,461,606,1162,374,871),
 'hesketh-308d':   ('wedge',909,715,1425,204,117,642,438,542,946,390,794),
 'kojima-ke007':   ('wedge',937,702,1418,195,103,655,449,599,921,381,796),
 'ligier-js5':     ('spoon',967,762,1440,206,166,689,439,612,1265,398,872),
 'lotus-77':       ('wedge',890,727,1454,174,88,644,419,591,952,357,791),
 'maki-f102a':     ('spoon',926,713,1436,212,190,690,462,609,941,394,790),
 'march-761':      ('spoon',886,714,1445,197,135,641,430,522,940,371,795),
 'mclaren-m23d':   ('wedge',856,725,1472,207,129,651,452,782,921,373,798),
 'mclaren-m26':    ('wedge',865,709,1460,184,114,642,424,710,916,386,795),
 'parnelli-vpj4b': ('wedge',864,741,1408,206,107,661,442,575,1162,376,876),
 'penske-pc3':     ('spoon',899,715,1438,196,160,658,437,581,1140,362,869),
 'penske-pc4':     ('wedge',874,698,1457,188,112,657,438,692,952,375,795),
 'shadow-dn3b':    ('rake',846,731,1467,217,178,673,462,562,918,385,788),
 'shadow-dn5b':    ('rake',841,718,1466,209,182,666,442,579,1168,390,876),
 'shadow-dn8':     ('wedge',873,712,1440,181,106,661,431,602,910,390,797),
 'surtees-ts16':   ('spoon',904,718,1425,202,166,653,452,577,918,355,785),
 'surtees-ts19':   ('rake',947,738,1424,198,164,680,434,599,929,380,794),
 'tyrrell-007':    ('shelf',856,723,1478,213,208,655,450,575,1155,399,879),
 'tyrrell-p34':    ('shelf',693,744,1398,198,198,612,433,560,946,411,797),
 'wolf-williams-fw04':('rake',811,719,1432,204,156,653,448,556,924,382,790),
 'wolf-williams-fw05':('wedge',851,718,1402,202,132,644,442,549,933,391,796),
 'ags-jh21c':      ('chisel',911,584,1461,188,92,692,495,645,931,402,986),
 'arrows-a8':      ('pencil',879,590,1478,168,75,694,461,652,926,414,989),
 'arrows-a9':      ('chisel',938,592,1490,181,101,699,480,621,909,412,996),
 'brabham-bt54':   ('pencil',874,593,1472,162,66,696,440,612,913,397,990),
 'brabham-bt55':   ('skate',908,591,1496,177,106,694,346,441,888,412,992),
 'ferrari-f1-86':  ('chisel',965,594,1484,183,92,695,471,682,925,429,993),
 'ligier-js27':    ('chisel',936,585,1488,194,88,699,474,659,928,411,999),
 'lola-thl1':      ('pencil',898,588,1463,186,74,681,473,670,941,404,987),
 'lola-thl2':      ('chisel',925,593,1492,187,94,694,466,645,934,428,998),
 'mclaren-mp4-2c': ('chisel',949,595,1496,194,91,698,469,715,923,445,999),
 'minardi-m185b':  ('pencil',903,577,1458,173,68,682,474,621,944,401,978),
 'minardi-m186':   ('chisel',914,582,1467,191,85,687,466,654,926,418,994),
 'osella-fa1f':    ('pencil',873,568,1430,175,79,685,478,657,944,388,977),
 'osella-fa1g':    ('chisel',880,580,1451,189,90,694,488,668,940,399,988),
 'osella-fa1h':    ('chisel',918,586,1476,195,89,697,482,673,941,405,997),
 'tyrrell-014':    ('chisel',910,584,1472,192,103,696,480,630,941,420,991),
 'williams-fw11':  ('chisel',944,596,1494,177,92,699,478,634,930,423,998),
 'zakspeed-861':   ('pencil',929,586,1463,175,73,691,474,667,928,405,991),
}


def configuration(row,art):
    key=row['chassisId']
    early=row['year']<=1982
    tandem_car=key=='tyrrell-p34'
    family,front,rear,span,beam,tip,pod,shoulder,deck,hoop,chord,top=art.get('panel') or PANEL[key]
    variant=art['shape']
    wb=variant.get('wheelbaseM',variant.get('wheelbaseEstimateM'))
    flat=family=='skate'
    narrow=family=='pencil'
    blade=family in ('shelf','spoon','rake')
    open_bar=variant['intake']=='none'
    wide=key in ('brabham-bt45','ferrari-312t2')
    cowl=deck*.001
    shoulder*=.001
    head=wb*(.535 if tandem_car else .556 if early else .543 if flat else .579)
    coaming=.494 if flat else .575 if early else .588
    cabin=486 if flat or narrow else 512 if early else 518
    rise=.349 if flat else .407 if early else .456 if not narrow else .425
    intake=head+(.156 if tandem_car else .476 if early else .366)
    intake=min(wb-.561,intake)
    spec=dict(front=front*.001,rear=rear*.001,wingF=span*.001,wingR=.984 if early else .998,
              nose='low',noseBulk=.061 if early else .079,noseBase=rise,noseBeam=beam*.001,
              tipWidth=tip*.001,tip=.118 if early else .112,tipSetback=.095 if blade else .017,
              tipDepth=.038,scuttleWidth=cabin,coaming=coaming,headY=head,headHeight=.685 if flat else .73 if early else .745,
              hoop=hoop*.001,deck=cowl,belly=.237 if wide else .187 if early else .216,
              rearCowl=.296 if early else .321,waist=.375 if early else .433,pod='square',
              podHalf=pod*.001,podTail=.215 if early else .136,podOut=shoulder*.77,
              shoulder=shoulder,intakeY=intake,sideGap=.005,sillZ=.072 if early else .081,
              topSweep=.021 if early else .049,rise=.015,rollWidth=.081 if early else .107,
              wingMount='single' if early and not wide else 'twin' if early else 'plates',
              rearChord=chord*.001,rearAux=0 if early else 1,rearRise=.131 if early else .204,
              plateHeel=(top-219)*.001 if early else .33,rearBeamHeight=.398,
              topR=(top-18)*.001,plateTop=.14 if early else .19,plateBottom=.042,
              plateTip=.053,flaps=1,frontSweep=.019 if early else .006,
              aeroDepth=.077 if early else .069,chord=.245 if early else .314,
              flapChord=.138 if early else .18,mainRise=.023 if early else .037,
              flapRise=.049 if early else .071,flange=.886,shovel=blade,
              mirrorX=.351 if early else .323,mirrorZ=.030 if early else .046,
              mirrorY=.244 if early else .293,armTone='steel' if early else 'graphite',
              hubTone='gold' if key in ('ferrari-312t2','lotus-77','ferrari-f1-86') else 'rim',
              rimEdge='brushed' if early else 'rim')
    if early:
        spec.update(intakeW=.76,intakeH=.125 if key=='ligier-js5' else .089,
                    intakeX=.179 if key=='ligier-js5' else .126,lipRadius=.179,
                    rearPickUp=.384,inletH=.766,inletW=.797)
        if key in ('ferrari-312t2','brabham-bt45','mclaren-m23d','mclaren-m26'):
            spec.update(special=['shoulder-scoops'],earSize=[.088,.059],earZ=.668)
        if key in ('ferrari-312t2','brabham-bt45'):
            spec['special']+=['transverse-box'] if key=='ferrari-312t2' else []
        if tandem_car:
            spec.update(wb=2.453,diamF=.405,tyreF=.231,tyreR=.441,front=.693,
                        mirrorX=.324,mirrorY=.326,rollWidth=.096)
    if not early:
        flags=['rear-deck-vents'] if key in ('arrows-a8','ferrari-f1-86','ligier-js27','minardi-m186','tyrrell-014','williams-fw11') else []
        if key in ('mclaren-mp4-2c','williams-fw11','ferrari-f1-86'):
            flags+=['faired-hoop']
            spec.update(fillet=.42 if key=='mclaren-mp4-2c' else .28,mastWidth=.052,waist=.382)
        if flat:
            flags+=['low-gearbox','pullrod-front']
            spec.update(rearPickUp=.356,shoulder=.346,inletH=.722,topSweep=.006,waist=.404)
        spec.update(special=flags)
    # Continuous sill and a changing crown up to XF. The short wedge grows
    # to meet the sill of a full-span shovel rather than a pointed extension.
    beam*=2
    crown=round(1000*rise-40)
    sc=round(1000*coaming-40)
    spec['chassisLoft']=[[.14,cabin-16,40,sc+13,.43],[.55,round((cabin+beam)*.49),33,round(.58*sc+.42*crown),.45],[1,beam,25,crown,.47]]
    spec['noseRoot']=[beam-17,21,crown-40,.48]
    trace=[]
    for step in (373,251,150,84,50,24,9,0):
        ratio=step/400
        breadth=tip*2
        w=mix(breadth,beam-65,ratio)
        if step<50:
            w*=.17+.83*sin((step+1)*pi/102)
        lower=27+(.038*step if narrow else 0)
        high=73+(.48 if flat else .55 if early else .62)*step
        trace.append([step,round(w),round(lower),round(high),.48 if step>80 else .65])
    spec['noseTrace']=trace
    # Transverse cooler on the low Ferrari, aft side exits on Hunt's M23.
    if key=='ferrari-312t2':
        spec.update(sidePort=[.808,.953],portSpan=[11,16],portCore='brushed',
                    portShade=.75,portLip='steel',portDepth=.023,portRibs=22,
                    inletW=.62,inletH=.65,shoulderRadius=.038)
    elif key=='mclaren-m23d':
        spec.update(sidePort=[.207,.378],portSpan=[11,15],portCore='mesh',
                    portShade=.66,portLip='steel',portDepth=.019,portRibs=18,
                    shoulderRadius=.032,rollWidth=.119)
    elif key in ('lotus-77','brabham-bt45','shadow-dn8','ensign-n176'):
        spec.update(sidePort=[.669,.796],portSpan=[11,15],portDepth=.026,
                    portLip='steel',portRibs=13)
    # Cowl height along the individual induction system. Y starts at the
    # rear axle and approaches the rollover bar. The DFV stacks remain
    # open only on cars whose cover ends ahead of the carburation bank.
    if early and open_bar and key not in ('ferrari-312t2','brabham-bt45'):
        bare=key in ('march-761','tyrrell-p34','hesketh-308d','surtees-ts19','boro-001',
                     'wolf-williams-fw04','shadow-dn3b','surtees-ts16')
        spec['trumpets']=bare
        x=head-.188
        gain=.386 if bare else cowl
        spec['cowlTrace']=[
            [-.137,.128,.321,.094,.084,.049,0],
            [0,.121,.377,.155,.104,.056,0],
            [.191,.108,.381,.174,.139,.078,0],
            [.353,.098,mix(.361,gain,.57),.208,.165,.088,0],
            [.559,.097,gain-.026,.236,.171,.098,0],
            [.823,.093,gain,.242,.174,.115,0],
            [x-.207,.092,cowl-.024,.253,.183,.127,0],
            [x-.064,.096,cowl,.267,.202,.123,0],
            [x+.015,.097,cowl-.012,.299,.201,.102,0]]
        spec['cowlTrace'].sort()
    if key=='ligier-js5':
        spec.update(intakeX=.184,intakeH=.125,intakeRound=.61,rollWidth=.149,
                    ridge=.812,upperWidth=.179,peakPosition=.261)
    if key=='brabham-bt55':
        # Keep the low scuttle. The upper seat station (rim minus 41 mm)
        # must rise past the shoulder at 520 mm before turning into the pad.
        spec.update(deck=.437,headHeight=.672,coaming=.483,noseBase=.326,shoulderRadius=.028,
                    podTail=.163,podOut=.296,ridge=.38,armTone='raw',slope=.062)
    if key=='mclaren-mp4-2c':
        spec.update(topSweep=.067,shoulderRadius=.061,rollWidth=.124,ridge=.856,
                    inletSweep=.086,tailBeam=.162)
    if key=='williams-fw11':
        spec.update(deck=.66,shoulderRadius=.052,topSweep=.023,topPorts=1,topPortX=.406,
                    topMouth=.159,ridge=.74)
    if art.get('panel'):
        # Short arrow-format sidepods. The BT52 carries the radiators
        # and their fairing well behind the driver's shoulders.
        if key.startswith(('brabham-bt52','brabham-bt53')):
            spec.update(intakeY=1.285, shoulderRadius=.037, inletSweep=.04, podTail=.155)
        elif key.startswith(('mclaren-mp4-2','mclaren-mp4-3')):
            spec.update(rollWidth=.119,shoulderRadius=.055,waist=.382,topSweep=.074,ridge=.824)
        elif key in ('lotus-99t','williams-fw11b','benetton-b187'):
            spec.update(rollWidth=.121,shoulderRadius=.05,waist=.393,topSweep=.059,ridge=.79)
        if 'skirt-tunnels' in art.get('special',[]):
            spec.update(shoulderRadius=.025,inletH=.864,podTail=.155,topSweep=.012)
    return spec


def shovel(d):
    """Continuous outboard shovel instead of modern suspended vanes."""
    from wings import endplate, section
    from surface import samples
    y=d.wingY
    p=d.part('front_wing',(0,y-.146,.109))
    half=d.wingF*.5
    family=(d.art.get('panel') or PANEL[d.row['chassisId']])[0]
    d.aero_section['front']={'family':family,'span':d.wingF,'planes':1}
    shelf=family=='shelf'
    sweep=.096 if family=='rake' else .027 if shelf else .054
    height=.279 if shelf else .206 if family=='rake' else .224
    length=min(.553,y-d.wb-(.238 if d.id in ('1976-tyrrell-p34','1977-tyrrell-p34') else .309))
    for side in SIDES:
        cols=[]
        for t in samples(d.level(19,11,7)):
            x=side*t*(half-.009)
            lead=y-sweep*t*t-.008
            drop=.04*t*t if shelf else .019*t*t
            cols.append((x,lead,.082-.008*t,length-.021*t,height-.102-drop))
        section(p,cols,d.finish.side('@frontWing',side),'raw',t=.135,
                camber=.012,fwd=side<0,reverse=side<0)
        out=y-sweep
        plate=[(out-.018,.042),(out-.004,.057),(out-.012,.096),
               (out-length+.054,height-.037),(out-length,height-.035),
               (out-length,.057),(out-length+.014,.043)]
        edge=d.part('front_wing_ep_'+('r' if side>0 else 'l'),(side*half,out-length*.5,.109),p)
        endplate(edge,'frontEnd',side,half-.003,plate,.012)
        for t in (.23,.66,.9):
            at=out-t*length
            edge.rod('steel',(side*(half-.024),at,.072+t*(height-.122)),
                  (side*(half-.001),at,.072+t*(height-.122)),.004,steps=6)
        # Bridge the inner leaf to the nose shoulder, closing the gap
        # under the windscreen at high steering angles.
        join=[]
        for t in samples(d.level(12,7,5)):
            u=.118+t*.878
            a=y-length-sweep*u*u
            b=height-.019-(.04 if shelf else .019)*u*u
            join.append([(side*half*u,a+.052,b-.039),(side*half*u,a,b-.015),
                         (side*half*u,a-.006,.072),(side*half*u,a+.087,.066)])
        p.grid('frontWing',join,flip=side>0)
        if shelf:
            p.grid('graphite',[[r[2],r[3]] for r in join],flip=side<0)


def tandem(d,p,at,w,s):
    """Inboard steering relay and two short wishbones per front corner."""
    from forebody import ring_at
    x,y,z=at
    inner=abs(x)-w*.5-.023
    for level,dz in ((.126,-.076),(.309,.092)):
        for dy in (-.166,.149):
            q,b,lo,hi,k=ring_at(d,y+dy)
            root=(s*(b-.026),q,min(hi-.042,max(lo+.018,level)))
            outer=(s*inner,y,z+dz)
            p.rod('steel',root,outer,.014,.011,oval=.76,steps=d.level(12,7,5))
            p.bulb('graphite',root,(.022,.028,.021),d.level(10,6,5))
            if not d.lod:
                p.bulb('brushed',outer,(.017,.026,.014),10)
    pivot=(s*.314,y-.065,z+.027)
    p.rod('graphite',(s*inner,y-.073,z+.026),pivot,.009,steps=9)
    p.rod('steel',(s*.151,y-.039,z+.021),pivot,.012,steps=8)
    p.rod('brushed',(s*.164,y+.044,.349),(s*inner,y+.042,z-.071),.014,steps=8)
    if y==d.wb:
        p.rod('brushed',pivot,(s*.314,1.993-.065,z+.027),.009,steps=9)


def early_rear(d):
    """Free-standing upper aerofoil, with no low beam connecting the tyres."""
    from wings import endplate,section
    from surface import samples
    key=next(k for k in d.parts if k.startswith('Rear wing'))
    del d.parts[key]
    p=d.part(key)
    end=d.tailY+.006
    width=d.wingR*.5
    top=d.topR-.003
    chord=d.form['rearChord']
    front=end+chord
    rail=top-.169
    xs=[(width-.009)*(2*u-1) for u in samples(d.level(18,12,6))]
    section(p,[(x,front,rail,chord*.63,.066) for x in xs],'@rearWing','@rearLogo',t=.118,camber=.032)
    section(p,[(x,front-chord*.565,rail+.072,chord*.418,.083) for x in xs],'@flap','@flapRear',t=.078,camber=.027)
    for s in SIDES:
        panel=[(end-.002,top-.037),(end+.012,top-.197),(front-.008,rail-.042),
               (front+.024,rail-.016),(front+.014,top-.024),(front-.009,top),
               (end+.021,top)]
        endplate(p,'rearEnd',s,width-.003,panel,.012)
        if d.lod<2:
            for t in (.11,.23,.55,.73,.9):
                z=top-.019 if t<.24 else rail+.028
                p.rod('steel',(s*(width-.018),end+t*chord,z),(s*(width-.001),end+t*chord,z),.004,steps=8)
        x=s*(.038 if d.form['wingMount']=='single' else .076)
        y=front-chord*.38
        path=[(x,-.121,.343),(x,-.163,.438),(x,y+.074,rail-.073),(x,y,rail+.034)]
        p.hose('brushed',path,[.022,.017,.014,.016],steps=d.level(12,8,5),oval=.65)
        p.rod('steel',(x,-.162,.395),path[-2],.013,.009,steps=9)
        p.box('raw',(x,y+.008,rail+.002),(.034,.103,.024),.006)
        if not d.lod:
            for t in (.26,.68):
                xx=s*width*t
                p.rod('raw',(xx,front-.54*chord,rail+.016),(xx,front-.607*chord,rail+.084),.005,steps=7)
    d.plate_area=round(chord*.2e6,1)


def transaxle(d,p):
    from surface import samples
    # Springs on the outboard side of the Hewland-type casting, fixed to
    # the upright at the bottom. The upper mount is a braced cross shaft.
    z=d.radR
    p.box('graphite',(0,-.074,z+.055),(.24,.325,.186),.036)
    for s in SIDES:
        p.rod('steel',(s*.072,-.07,z+.103),(s*.173,-.07,z+.168),.024,.018,steps=10)
        a=(s*.168,-.072,z+.166)
        b=(s*(d.axles[1]*.5-d.tyreR*.5-.033),-.047,z-.084)
        p.rod('brushed',a,b,.012,steps=10)
        p.rod('graphite',a,tuple(mix(x,y,.59) for x,y in zip(a,b)),.023,steps=10)
        if d.lod<2:
            coils=[]
            for t in samples(d.level(92,45,16)):
                k=.122+t*.726
                ang=2*pi*8*t
                coils.append((mix(a[0],b[0],k)+s*.018*sin(ang),mix(a[1],b[1],k)+.033*cos(ang),
                              mix(a[2],b[2],k)+.026*sin(ang)))
            p.hose('steel',coils,.0044,steps=d.level(6,4,3))
        for t in (.096,.856):
            p.rod('raw',tuple(mix(x,y,t) for x,y in zip(a,b)),
                  tuple(mix(x,y,t+.037) for x,y in zip(a,b)),.038,steps=12)


def power(d,p):
    # With a low rear body, the heads, primaries and ignition leads are
    # visible between the tank and the transaxle. Flat twelves carry their
    # exhaust low and wide. The DFV uses four primaries per bank.
    uid=d.row['chassisId']
    flat=uid.startswith(('ferrari-312','brabham-bt45','brabham-bt46','alfa-romeo-177'))
    twelve=flat or d.team in ('brm','ligier')
    n=3 if d.turbo else 6 if twelve or 'V12' in d.engine else 4
    top=.347 if flat else .453
    block=.31 if flat else .216
    y1=d.backY*.68
    for s in SIDES:
        p.box('graphite',(s*block,(y1+.19)*.5,top),(.125,y1-.19,.102),.018)
        for step in (0,1,2):
            x=s*(block+.054)
            p.rod('brushed',(x,.214,top+.021*step),(x,y1-.012,top+.021*step),.003,steps=5)
        for i in range(n):
            t=(i+.5)/n
            y=mix(.21,y1-.019,t)
            outlet=(s*.147,.19,.228)
            p.hose('burnt',[(s*block,y,top-.02),(s*(block+.072),y-.023,top-.05),
                            (s*(block+.088),y-.09,top-.136),(s*(.226+t*.068),y-.137,.219),
                            (s*(.178+t*.046),.218,.203+t*.061),outlet],.019,steps=d.level(12,7,5))
            if not d.lod:
                p.hose('raw',[(s*.103,.283,.461),(s*.137,.316,.514),
                             (s*(block-.021),y-.059,top+.081),(s*block,y,top+.031)],.004,6)
                p.rod('alloy',(s*(block+.043),y,top+.043),(s*(block+.043),y,top+.057),.006,steps=6)
        # Coolant lines, clips, and paired collector cuffs.
        p.hose('brushed',[(s*(block+.036),y1,.382),(s*.334,y1+.087,.396),
                            (s*.354,d.backY,.279)],.013,steps=d.level(12,7,5))
        p.rod('blueSteel',(s*.147,.168,.228),(s*.147,.242,.228),.042,.05,steps=14)


def detail(d):
    from surface import arc
    from period_detail import detail as fittings
    fittings(d)
    p=d.part('Period hardware')
    if d.year<=1982:
        early_rear(d)
        rear_structure(d,p)
        transaxle(d,p)
        power(d,p)
        # Aluminium pan between the bulkheads in place of a contemporary
        # stepped floor with diffuser vanes.
        key=next(k for k in d.parts if k.startswith('Floor '))
        del d.parts[key]
        tray=d.part(key)
        for s in SIDES:
            edge=[(-.189,.127),(.202,.208),(.381,d.podHalf-.062),(.659,d.podHalf),
                  (d.podY-.069,d.podHalf),(d.podY+.039,d.podHalf-.072),
                  (d.podY+.07,.279),(d.wb-.38,.224)]
            plate=[[(0,y,.057),(s*w,y,.057)] for y,w in edge]
            tray.grid('alloy',plate,flip=s<0)
            tray.grid('matte',[[(x,y,z-.012) for x,y,z in pair] for pair in plate],flip=s>0)
            tray.hose('steel',[row[1] for row in plate],.006,6)
            if d.team=='ferrari':
                rings=d.guide['periodDeck'][s]
                points=[r[16] for r in rings if r[16][1]>.431]
                tray.grid('ceramic',[[(x+s*.003,y,z+.003),(x+s*.004,y,.056)] for x,y,z in points],flip=s>0)
    if d.lod==2:
        return
    for s in SIDES:
        if 1983<=d.year<=1987 and d.turbo:
            # Turbo feed at deck height, a twin stage hose close to the
            # sill, and a heat shield where the cowl pinches into the case.
            h=d.form['deck']
            p.hose('brushed',[(s*.146,.121,.296),(s*.211,.248,.322),
                              (s*.244,.394,min(h-.053,.408)),(s*.189,.57,min(h-.034,.49))],
                              [.033,.043,.039,.037],steps=d.level(16,8,5))
            p.rod('burnt',(s*.167,.223,.319),(s*.245,.223,.319),.073,.056,steps=14)
            if not d.lod:
                p.torus('steel',(s*.204,.223,.319),.065,.007,24,7)
        if d.id in ('1976-tyrrell-p34','1977-tyrrell-p34'):
            # Oval sight ports on either side of the cockpit.
            y=d.headY+.278
            rim=[(s*.306,y+.085*cos(a),d.rimZ-.107+.045*sin(a)) for a in arc(24)]
            p.poly('glass',rim[:-1],flip=s<0)
            p.hose('rubber',rim[:-1],.005,6,closed=True)

def rear_structure(d,p):
    """Short cast gearbox and rear light instead of a modern crash tube."""
    from flanks import transmission_case
    from surface import arc
    old=next(name for name in d.parts if name.startswith('Transmission'))
    del d.parts[old]
    transmission_case(d,p)
    horizontal=d.team=='ferrari'
    y=-.257 if horizontal else -.362
    half=.185 if horizontal else .104
    p.box('steel',(0,(y-.085)/2,.301),(2*half,-y-.085,.173),.043)
    p.rod('graphite',(0,y+.016,.302),(0,y-.024,.302),.076,.058,steps=d.level(24,16,8))
    # Tail light on the rear cover, dished lens and earth strap.
    p.box('matte',(0,y+.013,.392),(.101,.056,.075),.012)
    p.rod('steel',(0,y+.009,.398),(0,y-.026,.398),.045,.04,steps=18)
    p.rod('red',(0,y-.026,.398),(0,y-.035,.398),.036,.031,steps=20)
    if not d.lod:
        for a in arc(10)[:-1]:
            x,z=.068*sin(a),.3+.065*cos(a)
            p.rod('alloy',(x,y+.018,z),(x,y-.006,z),.004,steps=6)
        for t in range(5):
            cy=mix(y+.046,-.112,t/4)
            p.box('raw',(0,cy,.314),(2*half+.008,.008,.155),.003)
    # The pipes are open at the back. A raised lip frames a smaller,
    # recessed black bore. Two banks remain distinct under the wing.
    for s in SIDES:
        tail=y-.102
        x=s*(.186 if horizontal else .153)
        center=.218 if horizontal else .229
        p.hose('burnt',[(s*.147,.19,.228),(s*.147,.069,center),
                        (x,-.116,center+.008),(x,tail+.046,center)],.035,steps=d.level(18,10,7))
        p.lathe('brushed',(x,tail,center),[(.082,.036),(.012,.036),(0,.037),(0,.033),(.061,.032)],
                d.level(24,14,9),axis='y')
        p.rod('shadow',(x,tail+.051,center),(x,tail+.044,center),.033,steps=d.level(18,12,8))
        p.rod('steel',(s*.058,y+.03,.335),(s*.044,y-.128,.478),.012,steps=8)
        p.rod('graphite',(s*.044,y-.128,.478),(s*.04,-.156,.375),.011,steps=8)
    # Ribbed induction trumpets are visible on the low, uncovered DFV
    # variants. Leave covered engines free of the unrelated filter.
    if d.form.get('trumpets'):
        for s in SIDES:
            for j in range(4):
                x=s*.127
                cy=.426+j*.134
                z=.585+.026*sin(j*pi/3)
                p.rod('brushed',(x,cy,.406),(x,cy,z-.029),.043,.038,steps=d.level(16,10,6))
                p.lathe('alloy',(x,cy,z),[(-.052,.038),(-.019,.042),(-.005,.051),
                        (.001,.053),(.004,.048),(-.004,.045),(-.039,.034)],d.level(20,12,7),axis='z')
                p.rod('shadow',(x,cy,z-.033),(x,cy,z-.028),.039,steps=d.level(16,10,6))
            for x in (.064,.19):
                p.rod('brushed',(s*x,.367,.49),(s*x,.914,.496),.006,steps=8)
