"""Sidepod shoulders, cooling boxes, venturi tunnels, transmission and plumbing."""
from math import cos, sin, tau, pi, sqrt
from surface import SIDES, arc, samples, spline, mix, smooth, ratio, sat, signed
from shell import interior_grille


def secondary_diffuser(d,p,s,end,lower):
    """A second passage above the principal sheet, blended into the rear
    impact structure. TF109 uses a tighter exit than the twin FW31 ducts."""
    shelf=d.form.get('extraRamp',.168)
    central=d.team=='toyota'
    mouth=d.tailY+.033
    rows=[]
    base=[]
    for t in samples(d.level(14,8,4)):
        y=mix(mouth,.133,t)
        width=mix(.074,shelf,smooth(t/.291)) if central else mix(.154,shelf,t)
        h=mix(.319 if central else .306,.15,smooth(t**.754))
        lo=mix(lower-.018,.116,smooth(t**.857))
        # A second skin forms the throat. Its front edge curls downwards
        # and passes below the gearbox and above the reference plane.
        height=[(0,h),(.057,h-.001),(.061,h-.005),(.887*width,h-.008),
                (.989*width,h-.019),(width,lo+.018),(width+.008,lo)]
        if not central:
            height=[(0,h-.039),(.051,h-.041),(.071,h-.023),(.117,h-.005),
                    (.81*width,h),(.96*width,h-.007),(width,h-.022),(width,lo)]
        rows.append([(s*x,y,z) for x,z in height])
        base.append([(s*x,y,lo+dz) for x,dz in ((0,-.007),(.072,-.007),(width,-.002))])
    p.grid('weave',rows,flip=s<0,tile=(2,4))
    inner=[[(x*.981,y,z-.006) for x,y,z in row] for row in rows]
    p.grid('carbon',inner,flip=s>0,shade=lambda p,u,v:.821-.694*v)
    p.grid('matte',[inner[0],rows[0]],flip=s>0)
    p.grid('matte',base,flip=s<0)
    p.grid('carbon',[[(x,y,z-.005) for x,y,z in row] for row in base],flip=s>0)
    p.hose('raw',rows[0],.0035,steps=6)
    if not central:
        p.grid('raw',[[row[2],foot[1]] for row,foot in zip(rows,base)],flip=s>0)
    rim=[]
    for u in samples(d.level(8,5,3)):
        y=mix(end+.041,.203,u)
        z=mix(lower+.008,.108,smooth(u))
        rim.append([(s*.164,y,z),(s*.232,y,z+.016),
                    (s*.276,y,z+.049),(s*.311,y,z+.057),(s*.381,y,z+.046)])
    p.grid('weave',rim,flip=s<0,tile=(2,3))
    p.grid('carbon',[[(x,y,z-.006) for x,y,z in row] for row in rim],flip=s>0)
    p.hose('raw',rim[0],.0035,steps=6)


def floor(d):
    p=d.part('Floor • plank and diffuser')
    if d.venturi:
        from undertray import modern_floor
        return modern_floor(d,p)
    H=d.floorZ
    narrow=.285 if d.year<1994 else .244
    start=d.wb-(.393 if d.year>1993 else .533)
    width=min(d.width/2-.133,d.podHalf+(.068 if d.year>=1999 else .023))
    if 2015<=d.year<=2021:
        width=.698 if d.year<2017 else .798
    x0=d.width/2-d.tyreR-.068
    heritage=1998<=d.year<=2009
    if heritage:
        import tail98
    bat=d.feature('five-arch-diffuser')
    end_y=d.tailY+.16
    # Flat or stepped floor with the diffuser beginning at the kick line.
    for s in SIDES:
        edge=[]
        for y,w,up in ((d.tailY+.16,x0-.05,.133),
                       (-.146,x0,.098),(0,x0,.056),(.168,x0,.024),
                       (.285,x0+.044,.012),(.38,width-.03,.001),
                       (.436,width,0),(.60,width-.009,0),
                       (d.podY-.56,width,0),(d.podY-.26,width,0),(d.podY-.068,width,0),
                       (min(d.podY+.088,start-.02),width-.072,0),
                       (start-.008,narrow+.029,0),(start+.074,narrow,0)):
            if edge and y<=edge[-1][0]:
                continue
            edge.append((y,w,up))
        if heritage:
            from side98 import floor_outline
            edge=floor_outline(d,edge)
        elif 2015<=d.year<=2021:
            from side15 import floor_outline
            edge=floor_outline(d,edge)
        else:
            edge=spline(edge,d.level(4,2,1))
        if heritage:
            edge=tail98.outline(d,edge)
        exterior,under=[],[]
        for y,w,kick in edge:
            vert=H+kick+d.rake*max(.0,d.wb*.74-y)
            shape=[(0,vert),(.241*w,vert),(.687*w,vert),(.99*w,vert+.003),(w,vert+.005)]
            if 1995<=d.year<=2021:
                # The lateral reference plane is flat. Only the inboard edge of
                # the step is bevelled; the outer shoulder must not form a tunnel.
                step=.05
                step*=sat((start+.074-y)/.124)
                skirt=min(.247,w-.033)
                shape=[(0,vert),(skirt-.012,vert),(skirt,vert+.002),(skirt+.004,vert+step-.003),
                       (skirt+.009,vert+step),(.6*w+.4*skirt,vert+step),(w-.008,vert+step),(w,vert+step+.002)]
            if bat:
                # MP4/5B early in the season, before Hungary. Five half-round
                # channels, including half the centre tunnel on each side.
                amount=smooth((.154-y)/(.154-end_y))
                shape=[]
                for u in samples(5*d.level(7,4,2)):
                    radius=w*.2
                    xx=u*w
                    axis=round(u*2.5)*radius*2
                    dz=radius*sqrt(max(0.,1.-((xx-axis)/radius)**2))
                    shape.append((xx,H+.007+amount*(.009+dz*1.14)))
            if heritage:
                shape=tail98.section(d,y,w,shape)
            elif d.feature('raised-diffuser'):
                shape=[(x,z+.105*smooth((.224-y)/(.224-end_y))*(1-smooth((x-.187)/.064)))
                       for x,z in shape]
            elif d.feature('double-diffuser'):
                shape=[(x,z-.046*smooth((.238-y)/(.238-end_y))) for x,z in shape]
            row=[(s*x,y,z) for x,z in shape]
            exterior.append(row)
            under.append([(x,y,z-.013) for x,y,z in row])
        p.grid('weave',exterior,flip=s<0,tile=(6,19))
        # Reference plane at the centreline. Use it for the chassis bond and
        # the early flat-bottom sidepod returns, including the diffuser kick.
        if s>0:
            d.guide['floor']=[row[0][1:] for row in exterior]
            d.guide['channels']=under
        p.grid('carbon',under,flip=s>0,shade=lambda p,u,v:.55+.36*u)
        p.grid('raw',[[b[-1],a[-1]] for a,b in zip(exterior,under)],flip=s>0)
        if heritage:
            p.grid('carbon',[under[-1],exterior[-1]],flip=s>0)
            tail98.diffuser(d,p,s,under)
            continue
        for k in (0,-1):
            p.grid('carbon',[under[k],exterior[k]],flip=(s>0)==(k<0))
        end=edge[0][0]
        if d.feature('double-diffuser'):
            secondary_diffuser(d,p,s,end,exterior[0][0][2])
        elif d.feature('rear-ramp'):
            rim=[]
            for u in samples(d.level(10,6,3)):
                y=mix(end-.014,.189,u)
                z=mix(exterior[0][0][2],.067,smooth(u))
                rim.append([(s*.038,y,z-.015),(s*.047,y,z+.055*(1.-u)),
                          (s*.079,y,z+.079*(1.-u)),(s*.144,y,z+.058*(1.-u)),
                          (s*.207,y,z-.007)])
            p.grid('weave',rim,flip=s<0,tile=(2,3))
            p.grid('carbon',[[(x,y,z-.008) for x,y,z in row] for row in rim],flip=s>0)
            p.hose('raw',rim[0],.0037,steps=6)
        if d.year>=1995:
            passages=d.form.get('diffuserWays',6 if d.feature('extra-diffuser-strakes') else 4)
            for j in range(1,passages):
                outward=x0*(j/passages)
                path=[]
                for l in range(7):
                    y=mix(end,.248,l/6)
                    z=H+.019+(.299 if d.feature('raised-diffuser') and j==1 else
                              .17 if d.feature('double-diffuser') else .212)*(1-l/6)**1.4
                    path.append([(s*(outward+.016*(1-l/6)),y,q) for q in (H-.012,z)])
                p.grid('carbon',path,flip=s>0)
                p.grid('carbon',[[(x+.004*s,y,z) for x,y,z in row] for row in path],flip=s<0)
                if d.lod==0:
                    p.hose('raw',[r[0] for r in path],.0025,5)
            if d.year==2021 and 'floor21' in d.form:
                from paint.modern.turning import edge_devices
                edge_devices(d,p,s,exterior)
            elif d.year>=2017 and d.lod<2:
                from side15 import edge_devices
                edge_devices(d,p,s,exterior)
        else:
            if not bat:
                for divider in (.44,.89):
                    rows=[]
                    for y,w,kick in edge:
                        if y>.28:break
                        x=s*w*divider
                        z=H+kick+d.rake*(d.wb*.74-y)
                        rows.append([(x,y,H-.012),(x,y,z-.007)])
                    p.grid('weave',rows,flip=s<0)
                    p.grid('raw',rows,flip=s>0)
                    if d.lod==0:p.hose('raw',[r[0] for r in rows],.003,6)
            elif d.lod<2:
                p.hose('raw',under[0],.004,6)
                for divider in (.2,.6,1.):
                    p.hose('raw',[(s*divider*w,y,H-.006) for y,w,kick in edge if y<.195],.003,5)
            end=d.podY-d.form.get('inletSweep',.035)-.022
            p.box('graphite',(s*(width-.006),(.427+end)*.5,H+.014),(.018,end-.427,.037),.005)
    if d.year>1994 or d.year==1994 and d.form.get('plank',d.feature('relief-window')):
        # Follow rake and the kick line of the actual floor. A horizontal plank
        # becomes visibly detached on cars with appreciable rake.
        strip=[row[0][1:] for row in under if row[0][1]>=0]
        def underside(y):
            for (lo,z),(hi,h) in zip(strip,strip[1:]):
                if y<=hi:return mix(z,h,ratio(y,lo,hi))
            return strip[-1][1]
        plank=[[(x,y,z-.01) for x in (-.15,.15)] for y,z in strip]
        p.grid('plank',plank,flip=True)
        for s in SIDES:
            p.grid('plank',[[(s*.15,y,z-.01),(s*.15,y,z+.001)] for y,z in strip],flip=s>0)
        for i in (0,-1):
            y,z=strip[i]
            p.grid('plank',[plank[i],[(x,y,z) for x in (-.15,.15)]],flip=i==-1)
        if not d.lod:
            for i in range(6):
                yy=.162+i*(start-.286)/5
                h=underside(yy)
                p.rod('brushed',(0,yy,h-.0115),(0,yy,h-.004),.044,steps=20)
                p.rod('shadow',(0,yy,h-.012),(0,yy,h-.0114),.024,steps=20)
                p.rod('steel',(0,yy,h-.0124),(0,yy,h-.012),.013,steps=6)


def floor_at(d,y):
    line=d.guide['floor']
    for (lo,z),(hi,h) in zip(line,line[1:]):
        if y<=hi:
            return mix(z,h,ratio(y,lo,hi))
    return line[-1][1]


def tray_z(d,x,y):
    """Underside of the floor at a given lateral and longitudinal station.
    Interpolate the actual loft in both directions. The inboard and outboard
    lips of a diffuser have very different clearance to the suspension.
    """
    rows=d.guide['channels']
    if not rows[0][0][1]<=y<=rows[-1][0][1]:
        return 0.
    x=abs(x)
    i,j=0,len(rows)-1
    while j-i>1:
        k=(i+j)//2
        if y<rows[k][0][1]:
            j=k
        else:
            i=k
    a,b=rows[i],rows[j]
    f=ratio(y,a[0][1],b[0][1])
    i,j=0,len(a)-1
    def pos(k):
        return mix(a[k][0],b[k][0],f)
    if x>pos(j):
        return 0.
    while j-i>1:
        k=(i+j)//2
        if x<pos(k):
            j=k
        else:
            i=k
    return mix(mix(a[i][2],b[i][2],f),mix(a[j][2],b[j][2],f),ratio(x,pos(i),pos(j)))


def land(d,ring):
    """Set the local lower return down into the upper carbon laminate."""
    return [(x,y,max(z,tray_z(d,x,y)+.005)) if z<.295 else (x,y,z) for x,y,z in ring]


def lower_cell(d,p):
    """Lower monocoque and sump follow the actual, raked reference plane.

    The roll hoop and cockpit lofts terminate at independent bulkheads. Bridge
    the daylight to the undertray without closing the undercuts or tunnels.
    """
    start=min(d.dashY+.012,d.guide['floor'][-1][0]-.003)
    sections=[(.062,.087),(.236,.118),(.431,.151),(d.backY-.245,.159),
              (d.backY-.047,.193),(d.headY+.233,.201),(start-.115,.166),(start,.084)]
    spans=spline(sorted(sections),d.level(4,2,1))
    ys=sorted({y for y,w in spans}|{y for y,_ in d.guide['floor'] if .062<y<start})
    for s in SIDES:
        rows=[]
        for y in ys:
            w=next(mix(a[1],b[1],ratio(y,a[0],b[0])) for a,b in zip(spans,spans[1:]) if a[0]<=y<=b[0])
            z=floor_at(d,y)-.003
            roof=max(.154,z+.03)
            rows.append([(x*s,y,h) for x,h in ((0,z),(.91*w,z),(.978*w,z+.006),
                         (w,z+.018),(w,roof-.011),(.965*w,roof),(0,roof))])
        p.grid('weave',rows,flip=s>0,tile=(3.1,14.7),shade=lambda q,u,v:.47+.19*sin(pi*u))
        for i in [0,-1]:
            p.poly('carbon',rows[i],flip=(i==0)==(s<0))


def pod_stations(d):
    if 2022<=d.year<=2026:
        from side22 import stations
        return stations(d)
    if 2015<=d.year<=2021:
        from side15 import stations
        return stations(d)
    if 1998<=d.year<=2009:
        from side98 import stations
        return stations(d)
    full=d.podHalf
    height=d.podTop
    bottom=d.floorZ+.042
    classic=d.pod in ('square','tall')
    flat=d.pod=='square'
    under=d.pod=='undercut'
    ramp=(d.pod in ('ramp','bathtub') and d.year>2004) or d.venturi
    visible=d.podY
    # Coke-bottle waist in plan view. Tail outboard limit is inside the rear tyre.
    tail=d.form.get('podTail',.052 if d.year>=2004 else .122)
    top=d.form.get('podOut',.272 if d.venturi else .29 if d.year>=2000 else .318)
    waist=.379 if classic else .281
    if d.year<=1990:
        waist=.449
    waist=d.form.get('waist',waist)
    narrow=d.pod in ('slim','zero')
    if narrow:
        full*=.753 if d.pod=='zero' else .89
    if d.pod=='tall':
        height+=.038
    if d.feature('raised-pods','double-floor'):
        bottom+=.115
        if 'shoulder' not in d.form:height+=.069
    bottom=d.form.get('sillZ',bottom)
    # y, outer width, bottom, roof, magnitude of lower undercut, deck inner edge, longitudinal shoulder.
    low=d.form.get('sideGap',.004 if flat else .035 if not under and not ramp else .101)
    lift=d.form.get('rise',.028 if flat else .071 if not ramp else .179)
    dec=d.form.get('topSweep',.212 if d.pod=='ramp' else .141 if ramp else .114 if d.year>=2000 else .086 if not classic else .041)
    channel=d.form.get('topCove',.178 if d.pod=='bathtub' and ramp else .082 if ramp else .008)
    k=visible
    rear=d.form.get('rearFloor',.04 if ramp else .006)
    out=mix(waist,full,.284 if d.year>=2000 else .476)
    mid=mix(waist,full,.689 if d.year>=2000 else .818)
    if d.feature('sculpted-sidepods','sloped-sidepods'):
        out*=.862
        mid*=.963
        dec+=.033
    # Shorter cars can carry the radiator entirely aft of the helmet.
    taper=d.form.get('tailBeam',.211)
    widest=min(.411,k*.314)
    knee=min(.604,k*.406)
    form=[(tail,taper,bottom+.027,top-.071,.003,.12,0),
          (mix(tail,widest,.476),mix(taper,waist,.403),bottom+.021+rear*.314,top-.022,.003,.14,0),
          (widest,waist,bottom+.014+rear*.651,top,.009,.155,0),
          (knee,out,bottom+.016+rear*.729,mix(top,height-dec,.563),.018,.17,channel*.074),
          (k*.465,mid,bottom+.017+rear,height-dec,.028,.208,channel*d.form.get('channelTail',.631)),
          (k*.65,full*.947,bottom+.026+rear,height-dec*.453,low*.68,.219,channel),
          (k*.79,full*.997,bottom+low*.789+rear*.554,height-dec*.11,low,.229,channel*.81),
          (k-.138,full,bottom+low+lift*.173,height+.009,low*1.1,.235,channel*.284),
          (k-.035,full-.006,bottom+low+.72*lift,height-.007,low*.78,.256,.004),
          (k,full-.023,bottom+low+lift,height-.034,low*.61,.267,0)]
    if d.feature('delta-sidepods'):
        # The 291 has an overhanging high shoulder with a strongly swept leading
        # edge, and the exposed cooler is inclined across the undercut.
        widths=(.201,.316,.461,.576,full*.904,full*.965,full,full*.979,full*.886,full*.763)
        form=[(f[0],w,f[2] if i<4 else .084,f[3],(.034 if i<3 else .166),f[5],.0)
              for i,(f,w) in enumerate(zip(form,widths))]
    if d.feature('detached-intakes'):
        form=[(*f[:5],mix(f[5],.359,smooth((f[0]-k*.51)/(.392*k))),.001) for f in form]
    if d.feature('violin'):
        # Curving the plan view at both ends leaves a distinctly pinched waist
        # inboard of the radiator, as on the 1989–90 Ferrari family.
        widths=(.241,.367,.484,full*.856,full*.95,full,full*.977,full*.926,full*.881,full*.848)
        form=[(f[0],w,f[2],f[3],f[4],max(.158,f[5]-.051),f[6]) for f,w in zip(form,widths)]
    if d.feature('short-upper-floor'):
        form=[(f[0]+max(0.,(k*.55-f[0])/(k*.55))*.22,*f[1:]) for f in form]
    # Keep vents, opening lips and mirror supports on individually measured
    # shoulders by using their sections before interpolation.
    stations=spline(sorted(d.form.get('podTrace',form)),d.level(5,3,1))
    for frac in d.form.get('sidePort',[])[:2]:
        target=frac*k
        for i,(a,b) in enumerate(zip(stations,stations[1:])):
            if a[0]+.001<target<b[0]-.001:
                v=ratio(target,a[0],b[0])
                stations.insert(i+1,tuple(mix(p,q,v) for p,q in zip(a,b)))
                break
    return stations


def pod_section(d,s,st):
    if 2022<=d.year<=2026:
        from side22 import section
        return section(d,s,st)
    if 2015<=d.year<=2021:
        from side15 import section
        return section(d,s,st)
    if 1998<=d.year<=2009:
        from side98 import section
        return section(d,s,st)
    if d.form.get('deltaRoof'):
        from paint.classic.bodywork import modena_section
        return modena_section(d,s,st)
    y,w,b,t,n,inner,scoop=st
    height=t-b
    size=w-inner
    angular=d.pod in ('tall','square')
    radi=d.form.get('shoulderRadius',.046 if angular else .178 if d.venturi else .139)
    flags=d.venturi or d.pod=='undercut'
    cap=.966 if angular else .933 if not flags else .905
    # A continuous loop, starting at inboard lower corner and wrapping over
    # the top. The final stations fold into the mouth of the radiator.
    ordinates=[(.026,.06,.0),(-.024,.5,0),(-.022,.89,0),(.064,.978,0),
               (.176,.999,.069),(.358,.989,.527),(.56,.998,1),(.694,1,.607),
               (1.-radi*1.55,1,.031),(1.-radi*.50,.982,0),(1.-radi*.13,cap,0),(1,.81,0),
               (1.,.693,0),(.992 if not angular else 1.,.514,0),
               (.96 if not angular else 1.,.302,0),(.947 if not angular else .991,.144,0),
               (.833 if not angular else .945,.039,0),(.652,.003,0),(.16,0,0)]
    result=[]
    for j,(u,v,a) in enumerate(ordinates):
        dz=scoop*a
        under=n*smooth((.62-v)/.55)*smooth((u-.24)/.482)
        x=inner+u*size-under
        leading=smooth((y-d.podY+.246)/.231)
        if d.feature('delta-sidepods'):
            leading=smooth((y-d.podY*.384)/(d.podY*.604))
            x-=.117*smooth((.922-v)/.564)*smooth(u/.86)*smooth((y-.413)/.377)
        over=(.101 if d.feature('overbite-inlet') else -.147 if d.feature('wide-underlip') else
              -.074 if d.feature('underbite-inlet') else .026)
        over=d.form.get('mouthReach',over)
        if d.pod=='zero':
            # Narrowing towards the leading edge and its high-set mirror spar.
            x-=.049*smooth((y-d.podY+.451)/.432)*smooth((v-.218)/.733)*u
        yy=y-d.form.get('inletSweep',.142 if d.venturi else .099 if d.year>1999 else .035)*leading*u**2+leading*(v-.5)*over
        if d.feature('wide-underlip'):
            # The entire lower ledge is pressed from the lip, not a second
            # overlapping sheet. Pull the sides back into the coke-bottle waist.
            pull=d.form.get('shelfReach',.149)
            yy+=pull*leading*(.54+.46*sin(pi*u))*(1-smooth((v-.035)/.463))
        result.append((s*x,yy,b+v*height-dz))
    return result


def side_cooling(d,p,s,rings,stations,uv):
    """Split the body skin around a period lateral radiator outlet, then fold in the four edges."""
    paint=d.finish.side('@pod',s)
    def skin(chunks,m=10,n=16):
        p.grid(paint,[r[m:n+1] for r in chunks],flip=s<0,uv=uv,
               shade=lambda q,u,v:1-.49*smooth(((q[2]-d.podTop)*-1-.22)/.31))
    port=d.form.get('sidePort')
    if not port:
        skin(rings)
        return
    exposed=d.feature('exposed-radiators','delta-sidepods')
    a,b=[min(range(len(stations)),key=lambda i:abs(stations[i][0]-t*d.podY)) for t in port[:2]]
    if a>=b:
        raise ValueError('Check radiator opening '+d.id)
    i,j=(11,16) if d.feature('delta-sidepods') else (10,16) if exposed else (11,15)
    i,j=d.form.get('portSpan',(i,j))
    if not 10<=i<j<=16:
        raise ValueError('Check radiator height '+d.id)
    skin(rings[:a+1])
    skin(rings[b:])
    if i>10:
        skin(rings[a:b+1],10,i)
    if j<16:
        skin(rings[a:b+1],j,16)
    edge=[r[i:j+1] for r in rings[a:b+1]]
    length=(port[1]-port[0])*d.podY
    inset=d.form.get('portDepth',.019 if exposed else min(.087,length*.284))
    # Slightly canted core, front edge deeper than the rear edge.
    core=[[(x-s*inset*(.67+.421*k/(b-a)),y+.003,z) for x,y,z in row] for k,row in enumerate(edge)]
    material=d.form.get('portCore') or ('brushed' if exposed else 'duct')
    shade=d.form.get('portShade',.91 if exposed else .413)
    p.grid(material,core,flip=s<0,uv=lambda v,u,t:(v[1]*17,v[2]*18),
           shade=lambda q,u,v:shade)
    for k in (0,-1):
        p.grid('graphite' if exposed else 'weave',[edge[k],core[k]],flip=(s<0)==(k==0),tile=(2,1))
        p.grid('matte',[[e[k],c[k]] for e,c in zip(edge,core)],flip=(s>0)==(k==0))
        if d.lod==0:
            p.hose(d.form.get('portLip','steel' if exposed else 'pod'),
                   [e[k] for e in edge],.006 if exposed else .0035,6)
            p.hose(d.form.get('portLip','brushed' if exposed else 'pod'),
                   edge[k],.006 if exposed else .0035,6)
    if d.lod==2:
        return
    ribs=d.form.get('portRibs',int(length/(.014 if exposed and not d.lod else .035 if exposed else .065)))
    for k in range(1,1+ribs):
        ix=(k/(1+ribs))*(len(core)-1)
        at=int(ix)
        def q(row):
            x,y,z=(mix(v,w,ix-at) for v,w in zip(core[at][row],core[at+1][row]))
            return (x+s*.004,y,z)
        p.rod('graphite',q(0),q(-1),.003 if exposed else .0025,steps=6)
    if exposed and not d.feature('delta-sidepods'):
        front=edge[-1][0]
        x,y,z=front
        for dz,color in ((0,'brushed'),(-.044,'raw')):
            path=[(x-s*.01,y,z+dz),(x-s*.026,y+.117,z+.012+dz),(s*.302,y+.251,z+.053+dz),
                  (s*.242,y+.245,z+.078+dz)]
            p.hose(color,path,.014,steps=10)
            p.rod('alloy',path[0],(x-s*.003,y+.046,z+dz),.019,steps=10)
        for q in (core[0],core[-1]):
            p.rod('steel',q[0],q[-1],.012,steps=10)


def pods(d):
    p=d.part('Flanks • radiators')
    if 2022<=d.year<=2026:
        from side22 import sidepods
        return sidepods(d,p)
    if 2015<=d.year<=2021:
        from side15 import pods as build_pods
        return build_pods(d,p)
    if 1998<=d.year<=2009:
        from side98 import pods as build_pods
        return build_pods(d,p)
    stations=pod_stations(d)
    if d.feature('detached-intakes'):
        stations=[st for st in stations if st[0]<d.podY-.239]
    for s in SIDES:
        rings=[land(d,pod_section(d,s,st)) for st in stations]
        if d.year<1996 and 'portShape' in d.form:
            from paint.classic.bodywork import shape_cooling
            shape_cooling(d,s,rings,stations)
        # Pick an anchor on the true deck for the secondary mirror stay.
        upper=rings[-4 if d.lod==0 else -3 if d.lod==1 else -2]
        pos=min(range(4,10),key=lambda j:abs(abs(upper[j][0])-d.form.get('mirrorX',.517)-.025))
        d.guide.setdefault('mirror',{})[s]=upper[pos]
        if d.year<=1996:
            d.guide.setdefault('periodDeck',{})[s]=rings
        p.grid('matte',[r[:4] for r in rings],flip=s<0)
        p.grid(d.finish.side('@deck',s),[r[3:11] for r in rings],flip=s<0,
               uv=lambda v,u,t:(ratio(v[1],stations[0][0],d.podY) if s>0 else ratio(v[1],d.podY,stations[0][0]),1-u))
        # Keep the sponsor on the upper sidewall. On a flowing shoulder it follows
        # the longitudinal waist without dipping below the undercut.
        def poduv(q,u,v):
            prog=ratio(q[1],max(stations[0][0],d.podY*.119),d.podY-.083)
            high=ratio(q[2],d.form.get('uvSill',d.floorZ+.042),d.podTop-.006)
            return (prog if s>0 else 1-prog,high)
        side_cooling(d,p,s,rings,stations,poduv)
        p.grid('weave',[r[16:]+[r[0]] for r in rings],flip=s<0,tile=(4,9),shade=lambda q,u,v:.56+.19*(1-u))
        if d.year<1995 and not d.feature('raised-pods','double-floor','short-upper-floor','delta-sidepods','exposed-radiators'):
            # The carbon close-out is recessed below the painted flank. Taper
            # into the undercut as it approaches the radiator mouth.
            close=[]
            for ring in rings:
                x,y,z=ring[16]
                base=floor_at(d,y)-.002
                fade=smooth((y-.266)/.285)*(1-smooth((y-d.podY+.362)/.29))
                w=min(abs(x)-.018,.16+(abs(x)-.173)*fade)
                close.append([(s*xx,y,h) for xx,h in ((w-.027,base),(w-.014,base+.005),
                              (w,base+.012),(w+.004,max(z+.014,base+.033)))])
            p.grid('weave',close,flip=s>0,tile=(.7,13),shade=lambda q,u,v:.64-.18*u)
            if not d.lod:
                p.hose('raw',[r[1] for r in close],.0023,5)
        p.poly('carbon',rings[0],flip=s>0)
        last=rings[-1]
        xavg=(min(pnt[0] for pnt in last)+max(pnt[0] for pnt in last))*.5
        zavg=(min(pnt[2] for pnt in last)+max(pnt[2] for pnt in last))*.5
        shields=d.feature('intake-shields')
        aperture=d.form.get('mouthWidth',.414)
        aim=aperture*.5+.024
        inner=min(abs(pnt[0]) for pnt in last)
        breadth=max(abs(pnt[0]) for pnt in last)-inner
        def mouth(u,v,dy,up=0):
            if shields:
                # The Ferrari 640 through 642/2 have slim, inboard vertical
                # intakes. The rest of the leading face is a turned cheek.
                pct=sat((1.-u)/(1.-aperture))
                return [(s*(inner+breadth*mix(.5,aim,pct))+(x-xavg)*u,
                         mix(y,d.podY-.016,.87*pct)+dy,zavg+(z-zavg)*v+up) for x,y,z in last]
            if d.feature('detached-intakes'):
                # F92A. The intake forms a separate, rounded, vertical mouth, with
                # daylight between the duct, the lower tray and the tub.
                a=[k*pi/180 for k in (233,266,297,310,325,342,361,376,391,407,
                    422,435,447,462,479,492,511,530,569)]
                return [(xavg+s*.096*u*signed(sin(t),.846),d.podY+dy-.071+.023*cos(t),
                         zavg+.157*v*signed(cos(t),.811)+up) for t in a]
            return [(xavg+(x-xavg)*u,y+dy,zavg+(z-zavg)*v+up) for x,y,z in last]
        large=d.year<2005
        modern=d.venturi
        w=d.form.get('inletW',.853 if large else .825 if not modern else .84)
        h=d.form.get('inletH',.808 if large else .666 if not modern else .533)
        up=d.form.get('inletLift',.012 if not modern else .023)
        if shields:
            w,h,up=aperture,.881,.003
        lip=[last,mouth(.978,.972,.012),mouth(.953,.917,.016),mouth(w+.026,h+.038,.012,up),
             mouth(w,h,.004,up)]
        if d.feature('detached-intakes'):
            lip=[mouth(1.271,1.039,-.161),mouth(1.139,1.021,-.131),mouth(1.019,.992,-.042),
                 mouth(1.,.985,.0),mouth(.969,.951,.012),mouth(w,h,.009,up)]
            p.grid('pod',[ring+[ring[0]] for ring in [last]+lip[:2]],flip=s<0,wrap=True)
            lip=lip[1:]
        if shields:
            rear=max(abs(x) for x,y,z in last)-.003
            start=inner+breadth*(aperture+.051)
            zmin=min(z for x,y,z in last)+.006
            zmax=max(z for x,y,z in last)-.007
            def at(x,u,v):
                q=ratio(abs(x[0]),start,rear)
                return (1-q if s>0 else q,ratio(x[2],zmin,zmax))
            lip[3:4]=[mouth(mix(.953,w+.017,t),mix(.917,h+.011,t),.016+.015*sin(pi*t),up*t)
                      for t in samples(d.level(14,7,3))[1:]]
            p.grid(d.finish.side('@sill',s),[ring+[ring[0]] for ring in lip],flip=s<0,wrap=True,uv=at)
            xavg=s*(inner+breadth*aim)
        else:
            coat=d.finish.side(d.form.get('inletTone','pod'),s)
            if d.form.get('inletLettering'):
                # F2004M. The small white logotype is on the *front* of the
                # upper lip, between the deck and the dark radiator duct.
                # Follow the outer/inner corners of the open moulding. A
                # free-standing decal would visibly separate at low angles.
                if d.form.get('rearAux') or d.form.get('rearPlaneText'):
                    raise ValueError(f'{d.id}: inlet print overlaps rear wing lettering')
                p.grid(coat,[r[9:]+r[:4] for r in lip],flip=s<0)
                def lip_uv(point,u,v):
                    ring=lip[round(v*(len(lip)-1))]
                    x=ratio(point[0],ring[3][0],ring[9][0])
                    return (1-x if s>0 else x,(1,.851,.724,.129,0)[round(v*4)])
                p.grid('@rearLogo',[r[3:10] for r in lip],flip=s<0,uv=lip_uv)
            else:
                p.grid(coat,[ring+[ring[0]] for ring in lip],flip=s<0,wrap=True)
        if d.feature('upper-rad-lip'):
            rim=[]
            for u in samples(d.level(16,9,5)):
                x=s*mix(.244,d.podHalf-.016,u)
                z=d.podTop-.002-.022*u**4
                y=d.podY-d.form.get('inletSweep',.087)*u*u
                rim.append([(x,y-.068,z),(x,y+.05,z+.004),(x,y+.118-.106*u**3,z-.01),
                            (x,y+.12-.106*u**3,z-.018),(x,y-.093,z-.023)])
            p.grid('pod',[r+[r[0]] for r in rim],flip=s<0,wrap=True)
            for k in (0,-1):
                p.poly('pod',rim[k],flip=(k==0)==(s>0))
        throat=[lip[-1],mouth(w-.021,h-.05,-.015,up),mouth(w*.89,h*.94,-.106,up),mouth(w*.81,h*.873,-.202,up)]
        p.grid('weave',[ring+[ring[0]] for ring in throat],flip=s<0,wrap=True,tile=(8,2),
               shade=lambda q,u,v:.94-v*.822)
        if d.year<=1996 and d.lod<2:
            from period_detail import radiator
            radiator(d,p,s,throat)
        interior_grille(p,throat[-1],flip=s<0)
        if d.feature('split-side-inlets') or d.form.get('topPorts'):
            from shell import cooling_mouth
            # Sauber stacked the ducts. Ferrari divided the upper shoulder
            # opening around a rib. Both have a recessed bellmouth and grille.
            count=d.form.get('topPorts',1)
            full=d.form.get('topMouth',.28 if count==2 else .156)
            for j in range(count):
                x=d.form.get('topPortX',.343 if count==2 else .371)+(j+.5)*full/count
                h=.028 if count==2 else .044
                y=d.podY+.003-.079*(j+.5)/count
                z=d.podTop-.009 if count==2 else d.podTop+.002
                cooling_mouth(p,d,(s*x,y,z),full*.474/count,h,'square','duct','pod')
        if d.lod<2:
            p.hose('raw',lip[-1],.004,6,closed=True)
            if large and not shields and not d.feature('exposed-radiators','detached-intakes','delta-sidepods'):
                a=(xavg,d.podY-.048,zavg+up+h*(zavg-min(x[2] for x in last)))
                b=(xavg,d.podY-.048,zavg+up-h*(zavg-min(x[2] for x in last)))
                p.rod('graphite',a,b,.005,steps=7)
            if not d.lod and d.year>1996 and not d.feature('detached-intakes'):
                # Slanted core behind the lip.
                for j in range(-5,6):
                    xx=xavg+.018*j
                    xoff=s*(xx-xavg)
                    p.rod('mesh',(xx,d.podY-.165-xoff*.31,zavg-.046+up),
                          (xx,d.podY-.185-xoff*.31,zavg+.043+up),.002,steps=5)
        if d.lod==0:
            seam=[r[9] for r in rings[1:-2]]
            p.hose('raw',seam,.0011,5)
            for pt in seam[::4]:
                x,y,z=pt
                p.rod('alloy',(x-s*.002,y,z-.002),(x+s*.0014,y,z+.0017),.0037,steps=7)
        if d.feature('sidepod-fins') and d.lod<2:
            # Use the evaluated deck as the root of each of the small fences.
            n=d.form.get('finCount',4)
            for j in range(n):
                length=.102+.023*(j%2)
                blade=[]
                col=5.86+2.641*j/max(1,n-1)
                for t in samples(d.level(11,6,3)):
                    x,y,z=deck_at(rings,d.podY-.142-length*t-.006*j,col+.243*t*t)
                    h=.013+(.04-.009*j/n)*sin(pi*t)**.72
                    blade.append([(x-s*.0027,y,z-.014),(x+s*.006,y,z+h-.003),
                                  (x+s*.0099,y,z+h),(x+s*.0016,y,z-.014)])
                tone=d.form.get('finTone','carbon')
                p.grid(tone,[r+[r[0]] for r in blade],flip=s>0,wrap=True)
                for k in (0,-1):p.poly(tone,blade[k],flip=(k==0)==(s<0))
        if d.form.get('ventBank') or d.feature('cooling-louvres','rear-deck-vents','shark-gills','gills','louvres'):
            vents(d,p,s,rings)
        if d.form.get('ventBank2'):
            vents(d,p,s,rings,'ventBank2')
        if 'cowlGills' in d.form:
            cowl_shoulder(d,p,s,rings)
        if d.feature('chimney','chimneys'):
            chimney(d,p,s,rings)
        if d.feature('double-floor','raised-pods'):
            end=d.podY-(.413 if d.feature('short-upper-floor') else .253)
            tail=.574 if d.feature('short-upper-floor') else .414
            width=d.podHalf
            lip=[]
            for yy,w,z in spline([(tail,.261,.2),(tail+.166,width*.63,.172),
                  (tail+.307,width*.791,.169),((tail+end)*.5,width*.928,.167),
                  (end-.257,width,.166),(end-.114,width,.167),
                  (end-.031,width-.032,.175),(end,width-.114,.181)],d.level(4,2,1)):
                lip.append([(s*.195,yy,z+.018),(s*w,yy,z+.016),
                            (s*(w+.006),yy,z+.009),(s*w,yy,z),(s*.195,yy,z-.001)])
            p.grid('pod',lip,flip=s<0)
            for k in (0,-1):
                p.poly('pod',lip[k],flip=(s<0)==(k<0))
            for f in (.21,.72):
                a=mix(tail,end,f)
                foot=max(.0455,tray_z(d,.398,a-.0945)+.004)
                p.box('graphite',(s*.398,a,(foot+.1845)*.5),(.007,.189,.1845-foot),.003)
        if d.feature('delta-sidepods'):
            p.box('scarlet',(s*.68,1.056,.059),(.074,1.261,.023),.007)
        if 1999<=d.year<=2008 and d.lod<2 and d.form.get('radVane'):
            # A short deflector on the radiator lip, only where photographed.
            # Do not lay a second blade over a full-height shoulder fence.
            setback,out,root,peak,chord,fold=d.form['radVane']
            y=d.podY-setback
            w,h=d.podHalf+out,d.podTop
            shade=d.finish.side(d.form.get('radVaneTone','pod'),s)
            stations_vane=spline([(0,w-.052,y-.024,h-root,chord*.738),
                (.39,w-.006,y,h-.051,chord),(.619,w,y-.002,h-.006,chord*.968),
                (.768,w-.012,y-.008,h+peak*.722,chord*.837),
                (.843,w-.034,y-.016,h+peak*.928,chord*.681),
                (1,w-fold,y-.037,h+peak,chord*.488)],d.level(4,2,1))
            foil=[]
            for u,beam,yy,zz,depth in stations_vane:
                # The cap returns over the shoulder and leans aft. Build the
                # thin wall around the local normal instead of a flat ribbon.
                a=smooth((u-.608)/.28)*pi*.5
                foil.append([(s*(beam+.0038*cos(v)*cos(a)),yy-depth*(1-sin(v))*.5,
                              zz+.0038*cos(v)*sin(a)+.008*(1-sin(v)))
                             for v in arc(d.level(14,8,4))])
            p.grid(shade,foil,flip=s<0,wrap=True)
            p.poly('carbon',foil[0][:-1],flip=s>0)
            p.poly(shade,foil[-1][:-1],flip=s<0)
    d.podStations=stations


def deck_at(rings,y,col):
    a=min(len(rings[0])-2,int(col))
    k=next((k for k,r in enumerate(rings[1:]) if r[5][1]>=y),len(rings)-2)
    m=ratio(y,rings[k][5][1],rings[k+1][5][1])
    return tuple(mix(mix(u,v,col-a),mix(w,t,col-a),m) for u,v,w,t in
                 zip(rings[k][a],rings[k][a+1],rings[k+1][a],rings[k+1][a+1]))


def cowl_shoulder(d,p,s,rings):
    """Horizontal engine-shoulder outlet above the sidepod channel on the AMR26."""
    y0,y1,n,inside,outside,angle,lift=d.form['cowlGills']
    left,right=.155,d.backY
    def at(y,u,offset=0):
        radius=smooth((y-left)/.654)*smooth((right+.205-y)/.58)
        x=mix(.046,mix(.161,outside+.014,radius),u)
        plane=.524+.155*smooth((y-.13)/1.26)
        # The outboard return drops into the sculpted upper panel of the sidepod.
        height=mix(plane,deck_at(rings,y,5.08)[2]-.048,u**3.8)+.041*(1-u*u)
        return (s*x,y,height+offset)
    span=[mix(left,right,t) for t in samples(d.level(36,21,9))]
    skin=[[at(y,u) for u in samples(d.level(17,9,6))] for y in span]
    for band in skin:
        x,y,z=band[-1]
        band.extend([(x*.955,y,z-.039),(x*.872,y,z-.052),(s*.058,y,z-.02)])
        band[:]=land(d,band)
    p.grid('base',skin,flip=s<0)
    p.poly('shadow',skin[0],flip=s>0)
    p.poly('base',skin[-1],flip=s<0)
    if d.lod==2:return
    # The aft edge is open, with the overhanging pressed skin facing forward.
    for j in range(n):
        y=y0+(y1-y0)*j/n
        depth=(y1-y0)*.886/n
        fall=smooth((j/n-.47)/.48)
        low=inside/outside-.03
        high=.915-.32*fall
        panel=[]
        for u in samples(d.level(16,7,4)):
            t=mix(low,high,u)
            yy=y+angle*(u-.5)
            r=lift*smooth(u/.15)*smooth((1.-u)/.14)
            panel.append([at(yy,t,.002),at(yy+.006,t,r+.004),
                          at(yy+depth*.46,t,r*.681+.003),at(yy+depth,t,.001)])
        p.grid('shadow',[r[:2] for r in panel],flip=s>0)
        p.grid('base',[r[1:] for r in panel],flip=s>0)
        if not d.lod:p.hose('base',[r[1] for r in panel],.0018,6)


def vents(d,p,s,rings,bank='ventBank'):
    if d.lod==2:
        return
    dy=d.podY
    default=[dy*.336,dy*.648,13 if d.year>=2022 else 6,4.35,7.19,.041,.013]
    start,end,n,inner,outer,sweep,lift=d.form.get(bank,default)
    if not n:return
    spacing=(end-start)/n
    lip=d.finish.side(d.form.get('louvreTone','deck'),s)
    for i in range(n):
        # A lip pressed out of the top surface. Interpolate the actual deck,
        # including the channel and the downward lip of the outboard shoulder.
        chord=min(.065,spacing*.89)
        air,blade=[],[]
        for u in samples(d.level(14,7,3)):
            q=mix(inner,outer,u)
            yy=start+(i+.06)*spacing+sweep*(u-.5)+.011*sin(pi*u)
            rise=lift*smooth(u/.15)*smooth((1.-u)/.14)
            def at(dy,z):
                x,y,h=deck_at(rings,yy+dy,q)
                return (x+s*.003*smooth((q-7.5)/2),y,h+z)
            air.append([at(0,.002),at(chord*.4,.003),at(chord*.4,rise+.003)])
            blade.append([air[-1][-1],at(chord*.66,rise*.55+.002),at(chord,.001)])
        p.grid('shadow',air,flip=s>0)
        p.grid(lip,blade,flip=s>0)
        if not d.lod:p.hose(lip,[r[0] for r in blade],.0018,5)


def chimney(d,p,s,rings):
    # Distinct fin, oval and broad flared cooling exits. End the inner wall
    # below the lip so the opening remains dark even when viewed directly above.
    year=d.year
    where,col,lift,breadth,depth,lean,flare=d.form.get('stack',
        [1.01,6.43,.197,.047,.093,.081,.013] if year<=2004 else
        [.957,6.52,.244,.045,.099,.106,.019])
    root=deck_at(rings,where,col)
    skin=d.form.get('stackTone','deck')
    sec=[]
    for t,r in ((-.377,1.66),(.0,1.56),(.11,1.31),(.31,1.08),(.712,1.),(.945,1.03),
                (1,1.025),(1.003,.94),(.979,.87),(.845,.84),(.486,.862)):
        shape=[]
        for a in arc(d.level(32,16,8)):
            x=breadth*r*signed(sin(a),.842)*(.872+.129*cos(a))
            y=depth*r*signed(cos(a),.759)
            z=t*lift+y*d.form.get('stackCut',.294)*max(0,t)**2
            shape.append((root[0]+s*(x+flare*t),root[1]+y-lean*t,root[2]+z))
        sec.append(shape)
    p.grid(skin,sec[:8],flip=s>0,wrap=True)
    p.grid('weave',sec[7:],flip=s>0,wrap=True,tile=(3,1),shade=lambda q,u,v:.7-.66*v)
    p.poly('shadow',sec[-1][:-1],flip=s>0)
    if not d.lod:
        p.hose('raw',sec[8][:-1],.0016,5,closed=True)
        p.hose(skin,sec[2][:-1],.0023,6,closed=True)
    if d.form.get('stackVane'):
        from wings import section
        x,y,z=sec[5][0]
        outer=d.form.get('stackVane')
        section(p,[(x,y,z-.061,.159,.059),(x+outer*s,y+.019,z-.052,.134,.042)],
                skin,fwd=s<0)
        p.box(skin,(x+outer*s,y-.05,z-.031),(.009,.141,.094),.004)
        if d.form.get('stackStay'):
            a=deck_at(rings,where+.092,7.752)
            p.rod('steel',a,(x+outer*s,y-.105,z-.03),.0053,steps=7)


def periscope(d,p,s,tailpipe):
    """Upturned pipe, transition cowl and heat shield set into the waist."""
    at=d.form.get('exhaustY',.485 if d.year<2005 else .574 if d.year<=2008 else .661)
    span=d.form.get('exhaustX',.227 if d.year<2003 else .252 if d.year<=2008 else .282)
    tilt=d.form.get('exhaustTilt',.741 if d.year<=2003 else .593)
    width=d.form.get('pipeWidth',.034 if d.year<2006 else .032)
    guard=d.feature('heat-shield') or d.year<2003
    states=d.podStations
    def roof(y):
        i=next((k for k,st in enumerate(states[1:]) if st[0]>=y),len(states)-2)
        a,b=states[i:i+2]
        t=ratio(y,a[0],b[0])
        return mix(a[3],b[3],t)-.015
    # The ceramic panel surrounds the visible pipe mouth, not the airbox.
    h=roof(at+.045)+d.form.get('pipeRise',.109 if guard else .129)
    base=at+.069
    n=d.level(24,14,9)
    support=[]
    for level,xw,spread,shift,local in ((-.045,.069,.154,.024,0),(.016,.068,.146,.018,0),
           (.048,.062,.105,.021,.28),(-.012,.052,.076,.008,1),(-.007,.048,.069,0,1),
           (-.01,.04,.055,0,1),(-.068,.038,.051,.003,1)):
        ring=[]
        for angle in arc(n):
            x=span+sin(angle)*xw*(1.-.235*cos(angle))
            y=base+shift+cos(angle)*spread
            z=mix(roof(y)+level,h+level-.069*tilt+.031*cos(angle),local)
            ring.append((x*s,y,z))
        support.append(ring)
    tone='brushed' if guard else 'pod'
    for k,m in enumerate((tone,tone,tone,'raw','alloy','shadow')):
        p.grid(m,support[k:k+2],flip=s>0,wrap=True)
    if not d.lod:
        p.hose('steel',support[4][:-1],.0029,5,closed=True)
        for x,y,z in support[2][::6]:
            p.rod('alloy',(x,y,z-.003),(x,y,z+.0032),.003,steps=6)
    tailpipe((s*span,at,h),width,.273,tilt)


def transmission_case(d,p):
    """Concave sill of the transmission between the two rear floor returns."""
    if 1998<=d.year<=2009:
        from transaxle98 import case
        return case(d,p)
    stations=[(-.247,.079,.335),(-.222,.096,.362),(-.188,.111,.391),
              (-.066,.122,.42),(.082,.122,.412),(.152,.121,.38),(.165,.102,.345)]
    if d.id=='2011-williams-fw33':
        stations=[(-.247,.066,.288),(-.222,.078,.284),(-.188,.089,.283),
                  (-.068,.114,.297),(.053,.108,.287),(.121,.112,.299),(.165,.105,.32)]
    rows=[]
    for y,half,roof in spline(stations,d.level(4,2,1)):
        base=max(.147,max(tray_z(d,x,y) for x in (0.,.041,.083,half))+.006)
        row=[]
        for a in arc(d.level(24,16,8)):
            row.append((half*signed(sin(a),.567),y,mix(base,roof,.5+.5*signed(cos(a),.537))))
        rows.append(row)
    p.grid('raw',rows,wrap=True)
    p.poly('graphite',rows[0][:-1],True)
    p.poly('raw',rows[-1][:-1])
    if not d.lod:
        for k in (3,6,9,15,18,21):
            p.hose('raw',[r[k] for r in rows],.0025,steps=6)


def ground_effect_tail(d,p):
    """Rear structure 2022–26, local frame fixed to the rear hub.

    Use the reference plane for lamp height and the rear axle for the exhaust
    station. The 2026 outlet moves forwards and has a lower maximum angle.
    """
    z=d.floorZ+.300
    tip=d.tailY
    # Taper the crash structure into the radio / lamp surround, rather than
    # extending a gearbox-width beam to the rearmost surface.
    stations=[(tip+.035,.053,z-.069,z+.069),(tip+.133,.056,z-.073,z+.074),
              (tip+.338,.057,z-.085,z+.074),(-.235,.081,z-.112,z+.071),
              (-.040,.122,z-.16,z+.069),(.103,.13,z-.156,z+.068)]
    rows=[]
    for y,h,lo,hi in spline(stations,d.level(4,2,1)):
        lo=max(lo,tray_z(d,0.,y)+.004)
        rows.append([(h*signed(sin(a),.466),y,(hi+lo)/2+(hi-lo)*.5*signed(cos(a),.415))
                     for a in arc(d.level(24,12,8))])
    p.grid('weave',rows,wrap=True,tile=(4,9))
    p.poly('carbon',rows[0][:-1],True)
    p.poly('carbon',rows[-1][:-1])
    if not d.lod:
        for s in SIDES:
            p.hose('raw',[(s*width,y,mix(lo,hi,.57)) for y,width,lo,hi in stations],.0028,5)
    if d.active:
        from aero26 import rain_light
        rain_light(d,p,tip+.05)
    else:
        # Fifteen recessed lenses, in a three by five array. The lamps on the
        # two wing tips are separate and follow the endplate, see aero22.py.
        p.box('carbon',(0,tip+.038,z),(.111,.055,.149),.011)
        p.box('graphite',(0,tip+.012,z),(.093,.012,.132),.007)
        p.box('matte',(0,tip+.008,z),(.081,.007,.123),.005)
        if d.lod<2:
            for i in (-1,0,1):
                for j in range(-2,3):
                    x,h=i*.023,z+j*.023
                    if not d.lod:
                        p.rod('steel',(x,tip+.0052,h),(x,tip+.0036,h),.0108,steps=12)
                    p.rod('brake',(x,tip+.004,h),(x,tip+.0019,h),.0093,steps=d.level(12,7,5))
                    p.rod('red',(x,tip+.002,h),(x,tip,h),.0062,steps=d.level(10,6,5))
            for s in SIDES:
                for t in SIDES:
                    p.rod('alloy',(s*.047,tip+.013,z+t*.06),(s*.047,tip+.008,z+t*.06),.0025,steps=6)
        else:
            p.box('brake',(0,tip+.003,z),(.073,.006,.117))
    # Cylindrical bore, thin rolled edge. Outer surface is heated titanium,
    # shading into the unpolished collector towards the gearbox.
    y=-.395 if d.active else -.5575
    tilt=.029 if d.active else .038
    h=d.floorZ+(.440 if d.active else .456)
    ri=.052 if d.active else .057
    outer=ri+.0019
    n=d.level(40,20,12)
    c=cos(tilt)
    t=sin(tilt)
    def ring(forward,r):
        return [(sin(a)*r,y+forward*c+cos(a)*r*t,h-forward*t+cos(a)*r*c) for a in arc(n)]
    length=.430 if d.active else .503
    rims=[ring(u,r) for u,r in [(length,outer),(.225,outer),(.084,outer),(.03,outer),
              (.007,outer),(0,outer),(0,ri),(.014,ri),(.098,ri),(length,ri)]]
    for i,mat in enumerate(('burnt','blueSteel','brushed','blueSteel','brushed','alloy','burnt','matte','shadow')):
        p.grid(mat,rims[i:i+2],flip=True,wrap=True,tile=(4,1))
    p.poly('shadow',rims[-1][:-1],True)
    # The rear cutout and small brackets surround, but do not plug, the pipe.
    for s in SIDES:
        x=s*.059
        p.rod('graphite',(s*.051,y+.086,z+.056),(x,y+.068,h-.021),.008,.004,steps=7,oval=.41)
    if not d.lod:
        for off in (.068,.172):
            p.hose('alloy',ring(off,outer+.0004)[:-1],.0012,5,closed=True)
    transmission_case(d,p)


def rear_lamp(d,p):
    y=d.year
    # In 2017–21 it is possible for the top of the endplate to project
    # further aft than the light. The latter is on the gearbox extension.
    fy=max(d.tailY,-.710) if y>=2017 else d.tailY
    z=.414 if y<=1994 else d.floorZ+(.355 if y<=2006 else .300)
    # Bring the box up to the lens instead of running the very wide early
    # carrier through the modern tailpipes.
    if y<=1994:
        p.box('raw',(0,fy+.133,.337),(.147,.201,.141),.022)
    mount=.302
    if 1998<=y<=2009:
        # Keep the light at its homologated datum. Lift the inboard end
        # of its bracket over the central collector, notably on F2003-GA.
        height=max(tray_z(d,0.,fy+.04+.004*j) for j in range(25))
        # A steeply raked 48 mm sleeve can project through the lens.
        # Limit the rise to 54 mm over the 72 mm horizontal bearing.
        mount=max(mount,z-.054,height+.062)
    p.rod('graphite',(0,fy+.106,mount),(0,fy+.034,z),.047,.048,steps=9)
    if d.form.get('rainLens','disc' if y<1995 else 'cell')=='disc':
        # Fluted lens in its own metal surround, with a central reflector.
        p.rod('carbon',(0,fy+.061,z),(0,fy+.015,z),.066,.062,steps=d.level(24,16,10))
        if not d.lod:
            p.torus('steel',(0,fy+.013,z),.054,.0036,28,5,axis='y')
        lens=[(fy+.023,.055),(fy+.009,.05),(fy+.006,.044),(fy+.004,.031),(fy,.02),(fy,.001)]
        p.lathe('brake',(0,0,z),lens,d.level(32,18,10),axis='y',flip=True)
        if not d.lod:
            for j in range(5):
                p.torus('red',(0,fy+.0039+.00165*j,z),.017+.007*j,.0019,22,4,axis='y')
        return
    tall=y>=2007
    wide,height=(.09,.118) if tall else (.109,.105)
    p.box('graphite',(0,fy+.029,z),(wide+.012,.05,height+.011),.008)
    p.box('matte',(0,fy+.008,z),(wide,.009,height),.005)
    if d.lod==2:
        p.box('brake',(0,fy+.002,z),(wide*.81,.004,height*.88))
        return
    # Separate optical cells. The centres of the individual lenses coincide
    # with the declared rear face along the longitudinal axis.
    nx,ny=(3,5) if tall else (5,5)
    for i in range(nx):
        for j in range(ny):
            x=(i-(nx-1)*.5)*wide*.698/(nx-1)
            h=z+(j-(ny-1)*.5)*height*.773/(ny-1)
            radius=min(.78*wide/nx,.90*height/ny)*.45
            if not d.lod:p.rod('alloy',(x,fy+.004,h),(x,fy+.002,h),radius+.001,steps=9)
            p.rod('brake',(x,fy+.003,h),(x,fy,h),radius,steps=8)
    if not d.lod:
        for i in SIDES:
            for j in SIDES:
                x,h=i*wide*.458,z+j*height*.427
                p.rod('steel',(x,fy+.006,h),(x,fy+.001,h),.0029,steps=7)


def plumbing(d):
    p=d.part('Transmission • exhaust')
    if d.venturi:
        ground_effect_tail(d,p)
        return
    y0=(max(d.tailY,-.71) if d.year>=2017 else d.tailY)+.035
    if 1998<=d.year<=2009:
        from tail98 import spine
        spine(d,p)
    elif d.id=='2011-williams-fw33':
        p.box('carbon',(0,y0*.513,.293),(.102,abs(y0),.099),.023)
    else:
        p.box('carbon',(0,y0*.513,.336),(.123 if d.year>=2007 else .147,abs(y0),.141),.026)
    transmission_case(d,p)
    if d.feature('transverse-box'):
        # Clear the crown of the central channel behind the differential.
        bottom=max(.154,tray_z(d,0.,-.198)+.005)
        p.box('graphite',(0,-.064,(bottom+.362)*.5),(.389,.268,.362-bottom),.051)
        for s in SIDES:
            hub=max(.277,tray_z(d,.162,-.11)+.09)
            p.rod('brushed',(s*.162,-.069,hub),(s*.204,-.069,hub),.084,.072,steps=18)
            if not d.lod:
                for a in arc(8)[:-1]:
                    y,z=-.069+.059*sin(a),hub+.059*cos(a)
                    p.rod('alloy',(s*.204,y,z),(s*.207,y,z),.004,steps=6)
    rear_lamp(d,p)
    def tailpipe(at,rad,dy,tilt):
        x,y,z=at
        # Tangent to the upper face, including the bevel of blown exits.
        lip=tray_z(d,x,y+tilt*rad)
        if lip:z=max(z,lip+rad+.007)
        sections=[]
        for up,r in ((-1,rad*.872),(-.37,rad),(-.09,rad),(0,rad*1.011),(0,rad*.893),(-.6,rad*.87)):
            sections.append([(x+sin(a)*r,y-dy*up+cos(a)*r*tilt,z+up*dy*tilt+cos(a)*r)
                             for a in arc(d.level(24,12,8))])
        for k,mat in enumerate(('burnt','blueSteel','brushed','alloy','matte')):
            p.grid(mat,sections[k:k+2],flip=True,wrap=True)
        p.poly('shadow',sections[-1][:-1],True)
    if d.exhaust=='single' or d.year>=2014:
        # Select the actual outlet station instead of deriving it from the
        # light or wing trailing edge. Hybrid-era exits have a slight upturn.
        station=-.2275 if d.year>=2017 else -.1775 if d.year>=2014 else y0+.074
        height=d.floorZ+.45 if d.year>=2014 else .475
        tailpipe((0,station,height),.059,.55,.051)
        if d.id=='2019-ferrari-sf90':
            # Barcelona test configuration. Single wastegate above the turbine exit.
            tailpipe((0,station,height+.084),.024,.538,.052)
        elif 2016<=d.year<=2021:
            for s in SIDES:
                tailpipe((s*.062,station,height-.063),.018,.538,.052)
    else:
        for s in SIDES:
            if 1998<=d.year<=2009 and d.exhaust=='low':
                from tail98 import outlet
                outlet(d,p,s)
            elif 1998<=d.year<=2009 and d.exhaust in ('periscope','high'):
                from side98 import periscope as period_outlet
                period_outlet(d,p,s)
            elif d.exhaust in ('periscope','high'):
                periscope(d,p,s,tailpipe)
            elif d.exhaust=='coanda':
                tailpipe((s*.437,.559,.314),.032,.421,-.273)
            elif d.feature('central-exhaust'):
                # Virgin MVR-02. Two long pipes turn inwards and the two
                # tips finish side by side over the starter aperture.
                x=s*.035
                height=max(.203,tray_z(d,x,-.323)+.045)
                tailpipe((x,-.323,height),.029,.064,-.096)
                p.hose('burnt',[(x,-.263,height+.006),(s*.058,-.217,.228),
                       (s*.116,-.148,.237),(s*.15,-.044,.236),(s*.188,.182,.241),
                       (s*.211,.474,.306)],.028,steps=d.level(16,10,6))
            elif d.exhaust=='blown':
                tailpipe((s*.497,.426,.146),.037,.43,-.252)
            else:
                tailpipe((s*.142,y0+.13,.225),.031,.714,.012)
                if d.feature('quad-pipes'):
                    tailpipe((s*.208,y0+.144,.235),.029,.669,.016)
    if d.feature('exposed-engine') and d.year>=1988:
        from paint.classic.exposed import build as exposed_engine
        exposed_engine(d,p)
    if d.feature('deck-trumpets'):
        for s in SIDES:
            p.box('matte',(s*.103,1.055,d.form['deck']-.018),(.123,.402,.134),.021)
            for k in range(4):
                y=.912+.094*k
                p.rod('graphite',(s*.098,y,d.form['deck']+.035),(s*.098,y,d.form['deck']+.065),.045,.039,steps=14)
                p.rod('shadow',(s*.098,y,d.form['deck']+.065),(s*.098,y,d.form['deck']+.066),.035,steps=14)


def flanks(d):
    lower_cell(d,d.part('Lower safety cell'))
    pods(d)
    plumbing(d)
