"""F1 wheels and uprights by tyre generation. Separate carriers for all four hubs."""
import math
from math import sin, cos, pi, tau
from surface import Part, SIDES, arc, mix, sat


def tyre(d,wheel,key,at,w,r,s):
    t=d.part('tyre_'+key[6:],at,wheel)
    n=d.level(96,56,28)
    h=w*.5
    rim=d.rim+.008
    shoulder=.8 if d.year<1998 else .833
    curve=[(rim-.011,.864), (rim-.005,.948), (rim,.982),
           (mix(rim,r,.055),.988),(mix(rim,r,.14),.98),
           (mix(rim,r,.25),.992),(mix(rim,r,.45),1),
           (mix(rim,r,.68),.998),(mix(rim,r,.81),.989),
           (mix(rim,r,.886),.972),(mix(rim,r,.943),.941),
           (mix(rim,r,.975),.898),(r-.0019,shoulder)]
    d.profiles[key]={'radiusM':round(r,5),'rimM':round(rim,5),'centreM':[0,0,0],
                     'profile':[[round(rad,5),round(k*h,5),round(k*h,5)] for rad,k in curve[2:]]}
    if d.lod==1:
        curve=[curve[j] for j in (0,2,4,6,8,10,12)]
    if d.lod==2:
        curve=[curve[j] for j in (0,6,9,12)]
    for side in SIDES:
        sec=[(side*k*h,rad) for rad,k in curve]
        t.lathe('@tyre',at,sec,n,flip=(side>0),
                uv=lambda p,u,v:(.5+(p[1]-at[1])*side/(2*r),.5+(p[2]-at[2])/(2*r)),
                shade=lambda p,u,v:.72+.28*sat(v*3))
        if not d.lod:
            for i in (.13,.735,.81):
                rad=mix(rim,r,i)
                offset=min(curve,key=lambda q:abs(q[0]-rad))[1]*h
                t.torus('sidewall',(at[0]+side*offset,at[1],at[2]),rad,.00105,n,4)
    grooves=0 if not d.grooves else 3 if d.year==1998 and key.startswith('wheel_f') else 4
    section=[(-shoulder*h,r-.0019)]
    if grooves and d.lod<2:
        for i in range(grooves):
            x=(i-(grooves-1)/2)*.05
            section.extend([(x-.009,r),(x-.007,r-.0005),(x-.005,r-.0045),
                            (x+.005,r-.0045),(x+.007,r-.0005),(x+.009,r)])
    else:
        section.extend([(-.51*h,r),(0,r),(.51*h,r)] if d.lod<2 else [(0,r)])
    section.append((shoulder*h,r-.0019))
    t.lathe('slick',at,section,n,shade=lambda p,u,v:.38+.62*sat(((p[1]-at[1])**2+(p[2]-r)**2-r*r+.0025)/.0025)
            if grooves else 1, tile=(5,1))
    # Seal the tyre at the bead so the inside of a detached wheel reads correctly.
    t.lathe('shadow',at,[(.864*h,rim-.011),(-.864*h,rim-.011)],n)


def disc(part,mat,at,a,b,ro,ri,n):
    part.lathe(mat,at,[(a,ri),(a,ro),(b,ro),(b,ri),(a,ri)],n,smooth=False)


def fairing(d,fixed,at,outer,s,treatment):
    """Non-rotating 13-inch front brake shroud with an open extractor sector."""
    x,y,z=at
    rr=d.rim
    plate=d.form.get('shroudTone','graphite')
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
            px,py,pz=pos(1.015,r,a)
            path.append([(px,py,pz),(px+s*.023,py+.011,pz+.014),
                         (px+s*.025,py+.019,pz+.014),(px-s*.004,py+.016,pz-.004)])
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
    front=key.startswith('wheel_f')
    hub=d.part(key,at)
    tyre(d,hub,key,at,w,r,s)
    outer=w*.5*s
    rr=d.rim
    n=d.level(80,40,24)
    flanged=d.art.get('paint',{}).get('rim','black')
    edge=d.form.get('rimEdge','silver' if d.year<2000 or flanged in ('gold','silver','white') else 'graphite')
    green=d.feature('green-rims') or (d.feature('green-front-rims') and front)
    if green: edge='green'
    rim=d.finish.side(d.form.get('hubTone','white' if d.feature('white-rims') else 'rim'),s)
    # Rolled rim with an outer lip, bead seat and concave barrel.
    def ring(mat,rows,smooth=True):
        hub.lathe(mat,at,[(s*l*w/2,radius) for l,radius in rows],n,flip=s<0,smooth=smooth)
    ring(rim,[(-.95,rr+.011),(-.97,rr),(-.92,rr-.011),(-.46,rr-.012),(-.38,rr-.018),(.25,rr-.018),
              (.49,rr-.017),(.75,rr-.013),(.934,rr-.009),(.962,rr),(.956,rr+.014)][::-1])
    if d.lod<2:
        for side in SIDES:
            hub.torus(edge,(x+outer*side*.958,y,z),rr+.006,.0053 if green else .0044,n,6)
            hub.torus('graphite',(x+outer*side*.947,y,z),rr-.003,.0022,n,4)
        if 'rimPin' in d.form:
            hub.torus(d.form['rimPin'],(x+outer*.949,y,z),rr-.008,.0029,n,6)
    ring('matte',[(-.64,.029),(-.64,rr-.011),(-.57,rr-.011),(-.57,.029)],False)
    cap=d.covers or (2006<=d.year<=2009 and d.feature('disc-covers','wheel-covers','wheel-fairings','disc-cover'))
    if front and d.form.get('brakeShroud'):
        fairing(d,d.part('carrier_'+key[-2:],at),at,outer,s,d.form['brakeShroud'])
    if not front and 'rearShroud' in d.form:
        # Earlier partial ring fixes to the rear rim itself.
        inner=d.form['rearShroud']
        ring('carbon',[(.947,rr),(.998,rr+.002),(1.019,rr-.005),(1.018,rr-.025),
                       (.996,inner+.006),(.987,inner),(.969,inner),(.946,inner+.004)])
        if not d.lod:hub.torus('graphite',(x+outer*.988,y,z),inner+.003,.0024,n,6)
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
        cover_r=rr+.004
        hub.lathe('@wheelCover',at,[(outer*k,rad) for k,rad in [(.98,cover_r), (1.,rr*.95),(1.003,rr*.83),
                    (.982,rr*.73),(.937,rr*.49),(.91,boss*.97)]],n,flip=s<0,
                  uv=lambda p,u,v:(.5+(p[1]-y)*s/(2*cover_r),.5+(p[2]-z)/(2*cover_r)))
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
        rays=d.form.get('spokes',rays)
        spokes=2 if d.form.get('forkedSpokes',d.year>=1999) and not d.lod else 1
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
        hub.rod('steel',(x+outer*.9,y-rr*.905,z),(x+outer*1.022,y-rr*.905,z),.0032,steps=8)
    if d.lod==2:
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
    brake.box('carbon',(edgeX-s*.021,y,z+.016),(.076,.109,.213),.022)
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


def wishbones(d):
    p=d.part('suspension')
    for key,(at,w,r) in d.wheels.items():
        x,y,z=at
        s=-1 if x<0 else 1
        f=key.startswith('wheel_f')
        fork=.242 if f else .131
        if d.old and d.early_chassis:
            fork=.215 if f else .155
        if f:
            low=.157 if d.early_chassis else .274 if d.nose in ('high','raised','stepped') else .217
            top=.41 if d.early_chassis else .513 if d.nose in ('high','raised','stepped') else .475
            if d.feature('high-wishbone'):
                top+=.053
        else:
            low=.18
            top=d.form.get('rearPickUp',.403 if d.feature('low-gearbox') else .45)
        inner=abs(x)-w/2-.022
        def pickup(fy,hx,ht):
            if not f or 'nose' not in d.guide:
                # Uprights on the transmission or on the rear cowl.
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
            p.rod(coat or d.form.get('armTone','steel' if d.year<=1990 else 'carbon'),a,b,r,r*.86,
                  hint=(0,0,1),oval=.36 if d.year>1993 else .66,steps=d.level(12,7,5))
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
            outer=(s*inner,y+(.006 if upper else -.006),z+(.12 if upper else -.096))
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
                if not f:
                    p.rod('carbon',(0,fy,anchor[2]),anchor,.024,.016,steps=7)
        pull=d.feature('pullrod-front') if f else d.feature('pullrod-rear') or (d.year>=2011 and not d.feature('pushrod-rear'))
        arm(pickup(y-.066,fork-.036,low-.04 if pull else top+.021),
            (s*inner,y-.044,z+(.099 if pull else -.08)),.019,d.form.get('linkTone') if f else None)
        arm(pickup(y+.097,.139,low+.093),(s*inner,y+.085,z+.03),.013)
        if not f:
            p.rod('steel',(s*.072,y,z),(s*inner,y,z),.022,.019,steps=d.level(16,8,5))
            for end in (.155,inner-.034):
                p.rod('raw',(s*(end-.044),y,z),(s*(end+.036),y,z),.042,.029,steps=d.level(16,8,6))
                if not d.lod:
                    for j in range(5):
                        p.torus('matte',(s*(end-.031+j*.012),y,z),.039-j*.002,.0028,16,5)
        if d.lod==0:
            p.hose('rubber',[pickup(y-.056,fork,low),(s*.35,y-.077,low+.01),(s*inner,y-.089,z-.044)],.0046,6)
            p.rod('raw',pickup(y-.145,fork,low),(s*inner,y-.037,z-.033),.004,steps=5)
            p.rod('tape',(s*(inner-.085),y+.086,z+.027),(s*(inner-.061),y+.086,z+.028),.012,steps=8)


def rolling(d):
    d.profiles={}
    for key,(at,w,r) in d.wheels.items():
        corner(d,key,at,w,r)
    wishbones(d)
