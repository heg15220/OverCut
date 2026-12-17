"""F1 wheels and uprights by tyre generation. Separate carriers for all four hubs."""
import math
from math import sin, cos, pi, tau
from surface import Part, SIDES, arc, mix, sat
from design import TYRES, MARKINGS


def tyre(d,wheel,key,at,w,r,s):
    t=d.part('tyre_'+key[6:],at,wheel)
    n=d.level(96,56,28)
    h=w*.5
    rim=d.lipRadius-.0045
    front=key.startswith(('wheel_f','wheel_m'))
    seat=d.rim_width['F' if front else 'R']/w
    nominal=d.nominalF if front else d.nominalR
    shoulder=min(.921,nominal/w) if nominal else (.812 if front else .86)
    curve=[(rim-.011,seat-.085), (rim-.005,seat-.018), (rim,min(.99,seat+.012)),
           (mix(rim,r,.055),min(.994,seat+.021)),(mix(rim,r,.14),.98),
           (mix(rim,r,.25),.992),(mix(rim,r,.45),1),
           (mix(rim,r,.68),.998),(mix(rim,r,.81),.989),
           (mix(rim,r,.886),mix(1,shoulder,.15)),(mix(rim,r,.943),mix(1,shoulder,.32)),
           (mix(rim,r,.975),mix(1,shoulder,.56)),(r-.0019,shoulder)]
    d.profiles[key]={'radiusM':round(r,5),'rimM':round(rim,5),'centreM':[0,0,0],
                     'profile':[[round(rad,5),round(k*h,5),round(k*h,5)] for rad,k in curve[2:]]}
    if d.lod==1:
        curve=[curve[j] for j in (0,2,4,6,8,10,12)]
    if d.lod==2:
        curve=[curve[j] for j in (0,6,9,12)]
    def lettering(p,side):
        y,z=p[1]-at[1],p[2]-at[2]
        rho=math.hypot(y,z)
        inner=MARKINGS['sidewall']['rimShare']
        canvas=inner+(1-inner)*sat((rho-rim)/(r-rim-.0019))
        return (.5+.5*side*y*canvas/rho,.5+.5*z*canvas/rho)
    for side in SIDES:
        sec=[(side*k*h,rad) for rad,k in curve]
        t.lathe('@tyre',at,sec,n,flip=(side>0),
                uv=lambda p,u,v:lettering(p,side),
                shade=lambda p,u,v:.72+.28*sat(v*3))
        if not d.lod:
            for i in (.13,.735,.81):
                rad=mix(rim,r,i)
                offset=min(h-.00106,min(curve,key=lambda q:abs(q[0]-rad))[1]*h)
                t.torus('sidewall',(at[0]+side*offset,at[1],at[2]),rad,.00105,n,4)
    pattern=TYRES['grooves']
    grooves=0 if not d.grooves else pattern['frontFirst'] if d.year==pattern['from'] and key.startswith('wheel_f') else pattern['count']
    section=[(-shoulder*h,r-.0019)]
    if grooves and d.lod<2:
        for i in range(grooves):
            x=(i-(grooves-1)/2)*pattern['pitchM']
            section.extend([(x-.009,r),(x-.007,r-.0005),(x-.005,r-.0045),
                            (x+.005,r-.0045),(x+.007,r-.0005),(x+.009,r)])
    else:
        section.extend([(-.51*h,r),(0,r),(.51*h,r)] if d.lod<2 else [(0,r)])
    section.append((shoulder*h,r-.0019))
    # Width-parametrized UVs keep the wear bands straight through the channels.
    t.lathe('slick',at,section,n,shade=lambda p,u,v:.33+.67*sat((math.hypot(p[1]-at[1],p[2]-r)-r+.0045)/.0045)
            if grooves else 1, tile=(4,1),uv=lambda p,u,v:(u,.5+.5*(p[0]-at[0])/(shoulder*h)))
    # Seal the tyre at the bead so the inside of a detached wheel reads correctly.
    t.lathe('shadow',at,[(.864*h,rim-.011),(-.864*h,rim-.011)],n)


def disc(part,mat,at,a,b,ro,ri,n):
    part.lathe(mat,at,[(a,ri),(a,ro),(b,ro),(b,ri),(a,ri)],n,smooth=False)


def fairing(d,fixed,at,outer,s,treatment):
    """Non-rotating 13-inch front brake shroud with an open extractor sector."""
    x,y,z=at
    rr=d.rim
    plate=d.form.get('shroudTone','graphite')
    # The brake shroud wraps the lip, inside the sidewall's outermost
    # section. Include the pipe outlet and its fasteners in that envelope.
    outer=s*(abs(outer)-.003)/1.028
    width=.927 if treatment=='slit' else 1.49 if treatment=='scoop' else 1.191
    angle=-1.98 if treatment=='slit' else -2.37 if treatment=='scoop' else -1.675
    start=angle+width*.5
    end=angle+tau-width*.5
    def pos(k,r,a):
        return (x+outer*k,y+cos(a)*r,z+sin(a)*r)
    def course(profile):
        return [[pos(k,r,a) for a in arc(d.level(76,38,19),start,end)] for k,r in profile]
    prof=[(.974,rr-.004),(1.016,rr+.001),(1.028,rr-.006),(1.026,rr-.037),
          (1.001,rr-.060),(.981,.073),(.969,.068),(.957,.069),(.952,rr-.01)]
    skin=course(prof)
    if d.form.get('shroudPatch'):
        # A fixed sticker can be read at every wheel angle (e.g. FW31).
        # Project onto the existing carbon shell. Clamp the lower, unmarked
        # section to the background to avoid painting the opening or spokes.
        patch=d.form['shroudPatch']
        if patch=='@rearLogo' and (d.form.get('rearAux') or
                                   any(d.form.get(k)==patch for k in ('bridgeTone','cascadeTone'))):
            raise ValueError(f'{d.id}: shroud shares a wing graphic')
        fixed.grid(d.finish.side(patch,s),skin[:7],flip=s<0,
                   uv=lambda q,u,v:(.5+s*(q[1]-y)/(.006+2*rr),
                                  max(0.,min(1.,(q[2]-z-.061)/(rr-.058)))))
    else:
        fixed.grid(plate,skin[:7],flip=s<0)
    fixed.grid('carbon',skin[6:]+[skin[0]],flip=s<0)
    for k in (0,-1):
        fixed.poly('carbon',[r[k] for r in skin],flip=(k==0)==(s<0))
    # A lip and three small radial ties to the hub. The aperture and these
    # ducts do not rotate with the spokes, which remain visible beneath.
    fixed.lathe('matte',at,[(outer*k,r) for k,r in ((.89,.056),(.921,.071),(.983,.071),
                 (.981,.06),(.953,.053),(.863,.052))],d.level(52,26,13),flip=s<0)
    if treatment=='scoop':
        # A horizontal exit louvre across the opening.
        path=[]
        for i in range(10):
            u=i/9
            a=mix(angle-width*.52,angle+width*.52,u)
            r=mix(.141,.093,u)
            px,py,pz=pos(.910,r,a)
            path.append([(px,py,pz),(x+outer*1.004,py+.011,pz+.014),
                         (x+outer*1.021,py+.019,pz+.014),(px-s*.003,py+.016,pz-.004)])
        fixed.grid('carbon',[q+[q[0]] for q in path],wrap=True,flip=s<0)
    if d.lod==0:
        for a in (0,1.33,2.899):
            fixed.rod('graphite',pos(.956,.076,a),pos(.31,.059,a),.006,.009,steps=6)
            fixed.rod('alloy',pos(.971,.080,a),pos(1.001,.080,a),.003,steps=8)
        fixed.hose('raw',skin[2],.0024,6)
        fixed.hose('carbon',skin[5],.0018,6)


def corner(d,key,at,w,r):
    x,y,z=at
    s=-1 if x<0 else 1
    front=key.startswith(('wheel_f','wheel_m'))
    hub=d.part(key,at)
    tyre(d,hub,key,at,w,r,s)
    outer=w*.5*s
    rr=d.lipRadius-.014
    # The widest point of an inflated sidewall is outboard of the bead.
    # Position both rolled flanges at the specified full rim width.
    suffix='F' if front else 'R'
    width=d.rim_width[suffix]
    n=d.level(80,40,24)
    def option(key,default):
        value=d.form.get(key,default)
        return value if front else d.form.get('rear'+key[0].upper()+key[1:],value)
    green=d.feature('green-rims') or (d.feature('green-front-rims') and front)
    finish=option('hubTone','white' if d.feature('white-rims') else 'rim')
    rim=d.finish.side(finish,s)
    stripe='green' if green else option('rimEdge',finish)
    pin=option('rimPin',None)
    # Rolled rim with an outer lip, bead seat and concave barrel.
    def ring(mat,rows,smooth=True):
        hub.lathe(mat,at,[(s*l*w/2,radius) for l,radius in rows],n,flip=s<0,smooth=smooth)
    # C10.7.2. The 2026 disc faces an 8.5 mm outer lip. The inner lip
    # is 10.5 mm. Keep the centre of the tyre and its beads fixed and move
    # only the actual flanges. Widths here are normalised by the half section.
    bias=.002 if d.active else 0.
    inboard=(width+bias)/w
    outboard=(width-bias)/w
    bead=d.bead[suffix]/w
    start=len(hub.pts)
    # The enamel is part of the outward-facing flange. Its predecessor,
    # a torus set behind a solid land, was invisible from outside the rim.
    # Split the radial section, preserving both the measured width and OD.
    # Column tangent x decreasing radius gives the axial outward normal.
    for side in SIDES:
        seat=outboard if side>0 else inboard
        def roll(mat,profile):
            hub.lathe(mat,at,[(side*s*u*w*.5,v+rr) for u,v in profile],n,flip=side*s<0)
        lip=seat-.0028/w
        edge=d.finish.side(stripe,s) if side>0 else rim
        mark=d.finish.side(pin,s) if side>0 and pin else rim
        a=.0018 if green else .0035
        b=.0124 if green else .0114
        if d.active:
            # Nominal 462.5/463 mm seat diameters under the 496 mm lip.
            mount=[(bead-.093,-.009),(bead-.076,-.0032),
                   (bead-.054,-.00275),(bead,-.00250)]
        else:
            mount=[(bead-.093,-.009),(bead-.052,.002),(bead,.003)]
        if d.lod<2:
            roll(rim,mount+[(bead,.012),((bead+lip)*.5,.014),(lip,.014),
                      (seat-.0008/w,.01345),(seat,b)])
        else:
            roll(rim,[mount[0],mount[-1],(bead,.012),(lip,.014),(seat,b)])
        roll(edge,[(seat,b),(seat,a)])
        roll(rim,[(seat,a),(seat,0),(seat-.009,-.0028)])
        roll(mark,[(seat-.009,-.0028),(seat-.026,-.0079)])
        roll(rim,[(seat-.026,-.0079),(seat-.041,-.011)])
    d.guide.setdefault('rims',{})[key]=(start,len(hub.pts))
    ring(rim,[(-inboard+.041,rr-.011),(-.46,rr-.012),(-.38,rr-.018),(.25,rr-.018),
              (.49,rr-.017),(.75,rr-.013),(outboard-.041,rr-.011)][::-1])
    ring('matte',[(-.64,.029),(-.64,rr-.011),(-.57,rr-.011),(-.57,.029)],False)
    cap=d.covers or (2006<=d.year<=2009 and d.feature('disc-covers','wheel-covers','wheel-fairings','disc-cover'))
    if front and d.form.get('brakeShroud'):
        fairing(d,d.part('carrier_'+key[-2:],at),at,outer,s,d.form['brakeShroud'])
    if not front and 'rearShroud' in d.form:
        # Earlier partial ring fixes to the rear rim itself.
        inner=d.form['rearShroud']
        ring('carbon',[(.935,rr),(.978,rr+.002),(.998,rr-.005),(.997,rr-.025),
                       (.983,inner+.006),(.978,inner),(.959,inner),(.936,inner+.004)])
        if not d.lod:hub.torus('graphite',(x+outer*.976,y,z),inner+.003,.0024,n,6)
    if d.active:
        # 2026 C10.7.5 annular outboard disc. The centre remains open, unlike
        # the previous wheel covers. Keep the markings clear of the Pirelli UV.
        cr=.244
        aperture=d.form.get('discOpening',.069 if d.feature('white-rims') else .144 if front else .137)
        hub.lathe('@wheelCover',at,[(outer*k,rad) for k,rad in [(.952,cr-.004),(.984,cr),
                (.999,cr-.006),(1.,cr-.017),(.981,aperture+.021),(.97,aperture+.003),
                (.961,aperture),(.935,aperture+.001)]],n,flip=s<0,
                  uv=lambda p,u,v:(.5+(p[1]-y)*s/(2*cr),.5+(p[2]-z)/(2*cr)))
        if not d.lod:
            hub.torus('graphite',(x+outer*.965,y,z),aperture+.001,.0028,n,6)
            for j in range(8):
                a=j*pi*.25
                yy,zz=y+cos(a)*(aperture+.009),z+sin(a)*(aperture+.009)
                hub.rod('steel',(x+outer*.963,yy,zz),(x+outer*.985,yy,zz),.003,steps=6)
    boss=.064 if d.large_rims else .048
    lip=.79 if d.year>=1999 else .72
    if cap:
        from covers import cover_uv
        cover_r=rr+.004
        # A dished double shoulder and a recessed centre leave the hardware
        # exposed. The rear cover can carry its own artwork on the same atlas.
        relief=[(.963,cover_r),(.997,rr*.965),(1.,rr*.944),(.991,rr*.923),(.986,rr*.884),
                (.985,rr*.842),(.973,rr*.822),(.971,rr*.786),(.983,rr*.764),
                (.978,rr*.733),(.948,rr*.514),(.92,boss*1.438),(.89,boss*1.31),
                (.899,boss*1.168),(.91,boss*1.105),(.898,boss*.97)]
        if d.lod or not d.covers:
            relief=[relief[j] for j in (0,2,5,9,10,15)]
        hub.lathe('@wheelCover',at,[(outer*k,rad) for k,rad in relief],n,flip=s<0,
                  uv=lambda p,u,v:cover_uv(d,front,.5+(p[1]-y)*s/(2*cover_r),.5+(p[2]-z)/(2*cover_r)))
        if not d.lod:
            ring('graphite',[(.92,boss),(.79,boss),(.79,boss*.72)])
    elif d.lod<2:
        rays=6 if d.year<=1994 else 8 if d.year<=2000 else 10 if d.year<=2008 else 12
        if d.team in ('ferrari','mclaren','lotus','arrows') and d.year<=2002:
            rays=5
        if d.team in ('benetton','jordan','williams','minardi') and d.year<=1997:
            rays=8
        if d.active:
            rays=10
        rays=option('spokes',rays)
        spokes=2 if option('forkedSpokes',d.year>=1999) and not d.lod else 1
        rainbow=['red','amber','gold','green','teal','blue','blueSteel','red','amber','green']
        for k in range(rays):
            a=tau*k/rays
            c,sn=cos(a),sin(a)
            def xyz(f,rad,lateral):
                return (x+outer*f,y+c*rad-sn*lateral,z+sn*rad+c*lateral)
            for j in range(spokes):
                off=0 if spokes==1 else (-1 if j==0 else 1)
                wide=(.012 if rays>=8 else .022)*(.64 if spokes==2 else 1.)
                rings=[]
                sections=[(lip,boss*.76,wide*.93,0),(lip+.035,rr*.48,wide*.66,off*.006),
                          (.875,rr*.77,wide*.59,off*.012),(.85,rr-.006,wide*.91,off*.017)]
                for f,rad,width,o in sections:
                    rings.append([xyz(f+depth,rad,o+lr*width) for depth,lr in
                                  ((-.16,-.79),(-.02,-1),(0,-.7),(0,.7),(-.02,1),(-.16,.79),(-.16,-.79))])
                # At the outer facet, tangent crossed with radius points -X.
                hub.grid(rim,rings,flip=s>0,wrap=True)
            if d.feature('basket-rims') and not d.lod:
                for hand in SIDES:
                    hub.rod(rim,xyz(lip+.031,boss*.956,0),xyz(.84,rr-.019,hand*.057),.0062,.0042,steps=7)
                    hub.rod(rim,xyz(lip+.066,boss*1.551,0),xyz(.872,rr-.011,hand*.026),.0047,.0038,steps=6)
            if not d.lod:
                hub.rod('graphite',xyz(lip+.025,boss*.8,0),xyz(lip+.066,boss*.8,0),.0044,steps=6)
                if d.feature('rainbow-rims') and not d.active:
                    hub.rod(rainbow[k%10],xyz(.943,rr-.014,-.029),xyz(.943,rr-.014,.029),.005,steps=6)
        ring(rim,[(.42,.022),(.42,boss*.74),(.70,boss),(.807,boss),(.843,boss*.82),(.85,.025)])
    else:
        ring('graphite',[(.80,rr-.01),(.78,boss),(.82,.024)])
    # Female centre lock, spindle and anti-loss retaining clip.
    # Keep the lock ring and safety pin within the tyre's maximum section.
    face=s*min(abs(outer)*(.846 if not cap else .932),abs(outer)-.028)
    if d.lod<2:
        hub.rod('steel',(x-outer*.4,y,z),(x+face,y,z),boss*.59,boss*.85,steps=24)
    nut='gold' if d.year<2000 else ('red' if s<0 else 'blue') if d.year<2014 else 'alloy'
    hub.rod(nut,(x+face,y,z),(x+face+s*.024,y,z),.038,.033,steps=12 if d.year>=2010 else 6,flat=True)
    hub.rod('shadow',(x+face+s*.024,y,z),(x+face+s*.025,y,z),.022,steps=14)
    if not d.lod:
        for kk in range(12):
            ang=kk*pi/6
            yy,zz=y+cos(ang)*.035,z+sin(ang)*.035
            hub.rod('graphite',(x+face+s*.003,yy,zz),(x+face+s*.018,yy,zz),.0025,steps=5)
        hub.rod('amber',(x+face+s*.026,y-.018,z+.007),(x+face+s*.026,y+.014,z+.017),.0014,steps=6)
        hub.rod('steel',(x+outer*.9,y-rr*.905,z),(x+outer*.997,y-rr*.905,z),.0032,steps=8)
    if d.lod==2:
        if 1998<=d.year<=2009:
            # Keep a box and spindle at the end of the triangles even in
            # the distance mesh. Fold them into the suspension to avoid
            # four new draw calls. The hub itself is still free to turn.
            joint=d.part('suspension')
            i=len(joint.faces)
            joint.box('carbon',(x-outer-s*.021,y,z+.016),(.076,.109,.213))
            d.guide.setdefault('frontCarriers98' if front else 'rearCarriers98',{})[s]=(
                joint,i,len(joint.faces))
            joint.rod('graphite',(x-outer,y,z),(x,y,z),.061,.071,steps=6)
        return
    # Brake discs turn with the shaft. Caliper, duct and pickup points stay on the upright.
    disc_r=rr*(.76 if d.large_rims else .79)
    bearing=.25*outer
    disc(hub,'rotor',at,bearing-.014,bearing+.014,disc_r,.042,n)
    disc(hub,'graphite',at,bearing-.018,bearing+.018,disc_r*.61,.026,n)
    if not d.lod and not cap:
        for rad in (.64,.78,.96):
            hub.torus('steel' if rad==.64 else 'graphite',(x+bearing+s*.0145,y,z),disc_r*rad,.0008,48,4)
        for k in range(24):
            a=k*pi/12
            yp,zp=y+math.cos(a)*disc_r*.89,z+math.sin(a)*disc_r*.89
            hub.rod('matte',(x+bearing+s*.013,yp,zp),(x+bearing+s*.0149,yp,zp),.0025,steps=5)
    brake=d.part('carrier_'+key[-2:],at)
    caliper='brushed' if d.year>2004 else 'gold'
    sign=1 if front else -1
    brake.box(caliper,(x+bearing,y-sign*disc_r*.82,z),(.062,.066,.132),.012)
    brake.rod('graphite',(x-outer*1.08,y,z),(x,y,z),.067,.083,steps=18)
    edgeX=x-outer
    upright_start=len(brake.faces)
    brake.box('carbon',(edgeX-s*.021,y,z+.016),(.076,.109,.213),.022)
    if 1998<=d.year<=2009:
        d.guide.setdefault('frontCarriers98' if front else 'rearCarriers98',{})[s]=(
            brake,upright_start,len(brake.faces))
    if not d.lod:
        for j in (-1,1):
            brake.rod('brushed',(edgeX-s*.05,y+.008,z+.018+j*.087),(edgeX-s*.067,y+.008,z+.018+j*.087),.019,steps=10)
        cable=[(edgeX-s*.008,y-.038,z-.062),(edgeX-s*.036,y-.062,z-.1),
               (edgeX-s*.065,y-.081,z-.083),(edgeX-s*.1,y-.099,z-.044)]
        brake.hose('raw',cable,.006,steps=6)
    # Bell mouth with a recessed mesh, open towards the flow.
    cx=edgeX-s*.066
    radii=[(y+.01,.033,.059),(y+.05,.041,.086),(y+.133,.046,.09),(y+.137,.043,.087),
           (y+.136,.039,.083),(y+.090,.035,.071)]
    def opening(h,rx,rz):
        return [(cx+sin(t)*rx,h,z+cos(t)*rz+.016) for t in arc(d.level(20,10,6))]
    rows=[opening(*row) for row in radii]
    brake.grid('carbon',rows,wrap=True)
    brake.poly('shadow',rows[-1][:-1])
    if not d.lod:
        # Recessed mesh and a seal on the intake make the bell legible up close.
        for k in range(-4,5):
            dz=.068*math.sqrt(1-(k/5)**2)
            brake.rod('graphite',(cx+.006*k,y+.092,z+.016-dz),
                      (cx+.006*k,y+.092,z+.016+dz),.00094,steps=4)
        brake.hose('raw',rows[3][:-1],.0016,steps=5,closed=True)
    if d.venturi and not d.active and front:
        # Fixed inboard deflector and arched tyre wake fairing.
        root=x-outer-s*.012
        brake.box('carbon',(root,y-.051,z+.157),(.018,.138,.26),.008)
        rows=[[(root+s*k*.085,y+sin(a)*(r+.024),z+cos(a)*(r+.024)+.015*k) for a in arc(18,-.82,.38)]
              for k in (0,.25,.6,1)]
        brake.grid('carbon',rows,flip=s>0)
        brake.grid('matte',[[(xx,yy,zz-.003) for xx,yy,zz in row] for row in rows],flip=s<0)
        brake.hose('carbon',rows[-1],.004,steps=6)


def halfshaft(d,p,s,inner,z,lowline):
    """Keep the boots, clips and both CV cups on the axle line."""
    root=.091 if lowline else .072
    z0=.224 if lowline else z
    slope=(z-z0)/(inner-root)
    def at(x):
        return (s*x,0,z0+(x-root)*slope)
    p.rod('steel',at(root),at(inner),.022,.019,steps=d.level(16,8,5))
    for end in (.155,inner-.034):
        p.rod('raw',at(end-.044),at(end+.036),.042,.029,steps=d.level(16,8,6))
        if not d.lod:
            for j in range(5):
                u=end-.031+j*.012
                radius=.039-j*.002
                if lowline:
                    p.rod('matte',at(u-.0024),at(u+.0024),radius+.003,steps=16)
                else:
                    p.torus('matte',at(u),radius,.0028,16,5)


def wishbones(d):
    from flanks import tray_z
    p=d.part('suspension')
    for key,(at,w,r) in d.wheels.items():
        x,y,z=at
        s=-1 if x<0 else 1
        f=key.startswith(('wheel_f','wheel_m'))
        if f and d.id in ('1976-tyrrell-p34','1977-tyrrell-p34'):
            from heritage import tandem
            tandem(d,p,at,w,s)
            continue
        lowline=not f and d.id=='2011-williams-fw33'
        fork=.242 if f else .131
        if d.old and d.early_chassis:
            fork=.215 if f else .155
        if f:
            low=.157 if d.early_chassis else .274 if d.nose in ('high','raised','stepped') else .217
            top=.41 if d.early_chassis else .513 if d.nose in ('high','raised','stepped') else .475
            if d.feature('high-wishbone'):
                top+=.053
        else:
            # Keep the lower links above the exit of the floor. The
            # steering front assembly is dimensioned separately above.
            low=.316 if d.active else .290 if d.venturi else .242 if d.year>=2009 else .19
            top=d.form.get('rearPickUp',.403 if d.feature('low-gearbox') else .45)
        inner=abs(x)-w/2-.022
        if f and 1998<=d.year<=2009 and 'noseSkin' in d.guide:
            from links98 import front
            front(d,p,s,inner,z)
            continue
        if not f and 1998<=d.year<=2009 and 'rearBox98' in d.guide:
            from transaxle98 import rear
            rear(d,p,s,inner,z)
            first=len(p.faces)
            halfshaft(d,p,s,inner,z,lowline)
            d.guide.setdefault('rearShafts98',{})[s]=(p,first,len(p.faces))
            continue
        def pickup(fy,hx,ht):
            if not f or 'nose' not in d.guide:
                # Uprights on the transmission or on the rear cowl.
                if not f and ht<.32:
                    # The pivot pin extends through the inboard part of the
                    # gearbox. On a raised diffuser the centre of that pin,
                    # not its outboard clevis, is the limiting section.
                    ht=max(ht,max(tray_z(d,t*hx,fy-.016) for t in (0.,.5,1.))+.029)
                if not f and ht>.366 and fy<.01:
                    hx=min(hx,.112)
                    ht=min(ht,d.form.get('rearPickUp',.386))
                if not f and ht>.535 and 'rearPickUp' in d.form:
                    hx=.082
                    p.rod('carbon',(s*.052,fy,.336),(s*.076,fy,ht),.053,.023,
                          steps=d.level(12,7,5),oval=.504)
                return (s*hx,fy,ht)
            for a,b in zip(d.guide['nose'],d.guide['nose'][1:]):
                if a[0]<=fy<=b[0]:
                    t=(fy-a[0])/(b[0]-a[0])
                    width,low,hi,bend=(mix(v,w,t) for v,w in zip(a[1:],b[1:]))
                    ht=min(hi-.045,max(low+.047,ht))
                    v=abs((2*ht-low-hi)/(hi-low))
                    out=width*max(.001,1-v**(2/bend))**(.5*bend)
                    return (s*max(.024,out-.006),fy,ht)
            return (s*hx,fy,ht)
        def arm(a,b,r,coat=None):
            tone=coat or d.form.get('armTone','steel' if d.year<=1990 else 'carbon')
            if 1998<=d.year<=2009:
                from links98 import blade
                blade(d,p,a,b,2*r,tone)
            else:
                p.rod(tone,a,b,r,r*.86,hint=(0,0,1),oval=.36 if d.year>1993 else .66,
                      steps=d.level(12,7,5))
            if not d.lod:
                p.bulb('graphite',a,(.021,.028,.017),10)
                p.bulb('steel',b,(.014,.016,.014),8)
                if f:
                    p.rod('graphite',(a[0]-.028*s,a[1],a[2]),(a[0]+s*.011,a[1],a[2]),
                          r*1.28,r*1.12,hint=(0,0,1),oval=.76,steps=12)
                    for j in SIDES:
                        p.rod('steel',(a[0],a[1]+j*.021,a[2]),(a[0]+s*.013,a[1]+j*.021,a[2]),.0037,steps=6)
        keel=f and not d.feature('zero-keel') and ((1995<=d.year<=2008 and d.nose not in ('flat','low'))
            or d.feature('single-keel','twin-keel','triple-keel','v-keel'))
        if keel:
            pair=d.feature('twin-keel','triple-keel')
            v=d.feature('v-keel')
            foot=d.form.get('keelX',.152 if pair else .018 if v else .024)
            level=d.form.get('keelZ',.183 if d.year<=2000 else .19 if pair else .198)
            # The root spans both suspension mounting points fore and aft.
            # Twin keels have no centre spine. The two sides of the Renault V
            # start on separate shoulders and meet at the central pivot.
            path=[]
            for i,dy in enumerate((-.359,-.34,-.235,-.05,.113,.184,.198)):
                y1=y+dy
                fx=.018 if d.feature('triple-keel') and dy>.10 else foot
                bottom=level-.016+(i==0 or i==6)*.014
                height=pickup(y1,fx,.04)[2]+.021
                topx=min(abs(pickup(y1,fx,.04)[0])-.006,.137) if pair or v else .021
                if d.feature('triple-keel') and dy>.10:topx=.022
                path.append([(s*x1,y1,h1) for x1,h1 in (
                    (max(.0,fx-.021),bottom+.016),(fx-.009,bottom),(fx+.009,bottom+.005),
                    (topx+.015,height),(max(.0,topx-.018),height),(max(.0,fx-.021),bottom+.016))])
            p.grid('weave',path,flip=s<0,tile=(4,4),wrap=True)
            for k in (0,-1):
                p.poly('raw',path[k][:-1],flip=(k<0)==(s>0))
            if d.feature('triple-keel'):
                p.rod('weave',(s*.151,y-.152,.21),(s*.015,y+.149,.195),.022,.025,oval=.461,steps=12)
        for upper in (False,True):
            hh=top if upper else low
            offset=-.071 if not f and d.venturi else -.096
            outer=(s*inner,y+(.006 if upper else -.006),z+(.12 if upper else offset))
            if lowline and upper:
                # Integrated Z link. The outer return replaces the separate
                # toe rod while the rear leg bolts to the central pillar.
                forward=(s*inner,.068,z+.109)
                aft=(s*inner,-.066,z+.106)
                arm((s*.040,-.115,.426),aft,.029)
                arm((s*.108,.282,.431),forward,.027)
                p.rod('carbon',aft,forward,.025,.02,hint=(0,0,1),oval=.41)
                p.rod('carbon',(s*.040,-.115,.426),forward,.018,.014,hint=(0,0,1),oval=.37)
                continue
            a=y+(.184 if f else .28)
            b=y-(.34 if f else .188)
            if d.feature('transverse-box') and not f:
                a,b=y+.214,y-.142
                hh+=.021 if upper else -.017
            root=fork-(.035 if upper else 0)
            for fy,h,rad in ((b,hh,.026 if upper else .029),(a,hh-.021,.024 if upper else .026)):
                anchor=pickup(fy,root,h)
                if keel and not upper:
                    toe=.018 if d.feature('triple-keel') and fy>y else foot
                    anchor=(s*toe,fy,level+.006)
                arm(anchor,outer,rad)
                if d.year<=1996 and d.lod<2:
                    from period_detail import joint
                    joint(d,p,anchor,outer,rad)
                if not f:
                    p.rod('carbon',(0,fy,anchor[2]),anchor,.024,.016,steps=7)
        pull=d.feature('pullrod-front') if f else d.feature('pullrod-rear') or (
            d.year>=2011 and not d.feature('pushrod-rear','central-exhaust'))
        arm(pickup(y-.066,fork-.036,low-.04 if pull else top+.021),
            (s*inner,y-.044,z+(.099 if pull else -.08)),.019,d.form.get('linkTone') if f else None)
        if not lowline:
            arm(pickup(y+.097,.139,low+.093),(s*inner,y+.085,z+.03),.013)
        if not f:
            halfshaft(d,p,s,inner,z,lowline)
        if d.lod==0:
            p.hose('rubber',[pickup(y-.056,fork,low),(s*.35,y-.077,low+.01),(s*inner,y-.089,z-.044)],.0046,6)
            p.rod('raw',pickup(y-.145,fork,low),(s*inner,y-.037,z-.033),.004,steps=5)
            if not 1998<=d.year<=2009:
                p.rod('tape',(s*(inner-.085),y+.086,z+.027),(s*(inner-.061),y+.086,z+.028),.012,steps=8)


def rolling(d):
    d.profiles={}
    for key,(at,w,r) in d.wheels.items():
        # Both sets of P34 front rims are 10 inches, unlike the rear pair.
        original=d.lipRadius
        if d.id in ('1976-tyrrell-p34','1977-tyrrell-p34') and not key.startswith('wheel_r'):
            d.lipRadius=.1409
        try:
            corner(d,key,at,w,r)
        finally:
            d.lipRadius=original
    wishbones(d)
