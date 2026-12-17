"""Parametric rolling chassis. Surfaces use each car's own frame stations, not an affine reskin."""
from math import cos, sin, pi, tau, sqrt
from bisect import bisect_right
from surface import SIDES, samples, arc, mix, smooth, ratio, signed, spline, sat


def longitudinal(part,mat,rows,s,start,end,**opts):
    """UV increasing towards the nose on the right, towards the rear on the left."""
    part.grid(mat,rows,flip=s<0,uv=lambda p,u,v:(ratio(p[1],start,end) if s>0 else ratio(p[1],end,start),1-u),**opts)


def front_height(d):
    if 'noseBase' in d.form:
        return d.form['noseBase']
    if d.year<1995:
        return (.476 if d.year<1991 else .497) if d.early_chassis else .572
    if d.year<2009:
        return .585 if d.nose not in ('low','flat') else .520
    if d.year<2014:
        return .642 if d.nose in ('high','stepped') else .584
    if d.year<2022:
        return .569
    return .556 if d.active else .571


def nose_ports(p,d,roof,base,root,tip,project):
    """Make actual passages from the top skin down through the nose. The
    front and bottom holes lie at different stations so the ducts turn aft."""
    count=(len(roof[0])-1)//2
    mixed=d.feature('central-inlet-nose')
    ahead,behind=d.form.get('ports',[.092,.241] if mixed else [.076,.254])
    closest=lambda y:min(range(len(roof)),key=lambda i:abs(roof[i][0][1]-y))
    upper_a,upper_b=closest(tip-behind),closest(tip-ahead)
    if upper_b<=upper_a:upper_b=upper_a+1
    shift=max(1,upper_a-closest(tip-behind-.089))
    lower_a=max(0,upper_a-shift)
    lower_b=lower_a+upper_b-upper_a
    a=max(1,round(count*.247))
    b=min(count-1,round(count*.948))
    xbands=[(count-b,count-a),(count+a,count+b)]
    def skin(grid,lo,hi,label):
        def patch(ys,xx):
            low,high=xx
            def decal(pt,u,v):
                return project(pt,1.-mix(low,high,u)/(count*2))
            if label=='@nose':
                p.grid(label,[row[low:high+1] for row in ys],uv=decal)
            else:
                p.grid(label,[row[low:high+1] for row in ys],tile=(3,9),shade=lambda *a:.63)
        patch(grid[:lo+1],(0,count*2))
        patch(grid[hi:],(0,count*2))
        for xx in [(0,count-b),(count-a,count+a),(count+b,count*2)]:
            patch(grid[lo:hi+1],xx)
    skin(roof,upper_a,upper_b,'@nose')
    skin(base,lower_a,lower_b,'weave')
    def perimeter(grid,start,end,left,right):
        return (grid[start][left:right]+[q[right] for q in grid[start:end]]
                +grid[end][right:left:-1]+[q[left] for q in grid[end:start:-1]])
    for left,right in xbands:
        outer=perimeter(roof,upper_a,upper_b,left,right)
        inner=perimeter([list(reversed(q)) for q in base],lower_a,lower_b,left,right)
        def lip(t,shrink):
            r=[tuple(mix(u,v,t) for u,v in zip(a,b)) for a,b in zip(outer,inner)]
            centre=tuple(sum(a)/len(r) for a in zip(*r))
            # Pull the four corners in to leave rounded openings in cast edges.
            corners={0,right-left,right-left+upper_b-upper_a,2*(right-left)+upper_b-upper_a}
            loop=[tuple(mix(u,v,shrink*(1.97 if i in corners else 1)) for u,v in zip(q,centre))
                  for i,q in enumerate(r)]
            return loop+[loop[0]]
        loop=[lip(*args) for args in [(0,0),(.002,.063),(.016,.11),(.044,.144),
                                        (.138,.185),(.731,.263),(.981,.101),(1,0)]]
        p.grid('nose',loop[:3],wrap=True)
        p.grid('weave',loop[2:],wrap=True,tile=(4,1),shade=lambda q,u,v:.91-.79*v)
        if not d.lod:
            p.hose('raw',loop[3][:-1],.0018,steps=6,closed=True)


def nose_shell(d):
    if 1998<=d.year<=2009:
        from nose98 import nose
        return nose(d)
    if 2015<=d.year<=2021:
        from nose15 import nose
        return nose(d)
    p=d.part('Monocoque • nose')
    ty=d.nose
    big=d.year>=2022
    historic=d.year<1995
    flat=ty=='flat'
    early=d.early_chassis or (ty in ('low','flat') and d.year<=1996)
    high=ty in ('high','raised','stepped')
    root=d.dashY-.023
    z0=d.coaming
    anch=front_height(d)
    wb=d.wb
    # Nose lengths stop behind the leading edge, which is on the swept mainplane.
    off=.175 if ty=='short' else .027 if ty in ('long','finger','thumb','twin') else .081
    if historic:
        off=.042
    if d.feature('walrus'):
        off=.427
    tip=(d.wingY if d.feature('walrus') else d.noseY)-d.form.get('tipSetback',off)
    bend=root+(wb-root)*.61
    hx=.11
    if historic:
        hx=(.115 if ty not in ('narrow','wide') else .093 if ty=='narrow' else .155) if early else .125
    if big:
        hx=.095 if ty=='narrow' else .146 if ty=='wide' else .117
    if ty in ('finger','thumb'):
        hx=.053 if ty=='finger' else .067
    high_tip=.355 if ty=='high' else .317
    if 2009<=d.year<=2013:
        high_tip+=.183
    tz=(high_tip if high else .151 if early else .20 if big else .268)
    if 2009<=d.year<=2013 and not high:
        tz=.387
    if d.year in (2014,2015) and ty=='low':
        tz=.221
    if d.feature('walrus'):
        tz=.462
        hx=.148
    if flat:
        tz=.142
    if ty in ('finger','thumb'):
        tz=.209
    hx=d.form.get('tipWidth',hx*(.86 if early or d.venturi else .935))
    tz=d.form.get('tip',tz-(.017 if early else .018 if high else 0))
    c=d.form.get('scuttleWidth',526 if d.old else 568)*.0005
    # y, half beam, bottom, crown and superellipse exponent
    beam=d.form.get('noseBeam',.185 if early else .20 if d.year<1994 else .198 if not d.venturi else .164)
    sill=d.floorZ+.001*d.form['scuttleBottom'] if 'scuttleBottom' in d.form else .099
    row=[(root,c,sill,z0,.51),(mix(root,bend,.32),c-.021,.154 if not early else .087,
                                z0-.014,.52),(bend,mix(c,beam,.708),.259 if high else .175 if not early else .085,
                                               mix(z0,anch,.54),.58)]
    low=.301 if high else .208 if not early else .074
    if d.year>=2009 and d.year<2014:
        low+=.053
    low=d.form.get('noseBulk',low)
    if early:
        # Until the high-nose era these flanks form a continuous wedge, rising at
        # the cockpit lip to shroud the instruments before sloping down to the wing.
        crest=d.form.get('crown',z0+.026)
        row[1:]=[(root+.081,c-.013,.082,crest,.488),
            (mix(root,wb,.521),mix(c,beam,.561),low*.97,mix(crest,anch,.387),.495)]
    row.append((wb-.16,beam+.012,low*.951,anch+(.052 if early else .016),.534))
    row.append((wb,beam,low,anch,.564))
    if 'stepTrace' in d.form:
        # A local step before the prescribed section at XF+150. Store
        # offsets from XF and full widths in mm, like chassisLoft.
        steps=d.form['stepTrace']
        if (not steps or steps[0][0]<1 or steps[-1][0]>140 or
                any(b[0]-a[0]<1 for a,b in zip(steps,steps[1:]))):
            raise ValueError(f'{d.id} invalid XF step stations')
        row.extend((wb+y*.001,w*.0005,d.floorZ+b*.001,d.floorZ+t*.001,k)
                   for y,w,b,t,k in steps)
    elif ty=='stepped':
        step=wb+.048
        row.extend([(step,.203,low+.02,anch-.002,.58),
                    (step+.026,.198,low+.025,anch-.062,.61),(step+.087,.192,low+.032,anch-.07,.624)])
    mid=mix(wb,tip,.45)
    fh=d.form.get('tipDepth',.043 if flat else .052 if early else .065 if high else .068)
    if ty in ('thumb','finger'):
        wide=d.feature('wide-nose')
        w=.179 if wide else mix(beam,.171,.41)
        gain=d.form.get('arcLift',0.)-.022
        row.extend([(mid,w,.243,.437+gain,.599),(tip-.261,w*(.978 if wide else .876),.198,.367+.67*gain,.651),
                    (tip-.185,w*(.921 if wide else .741),.184,.333+.317*gain,.725),
                    (tip-.126 if wide else tip-.136,hx*1.10,.167,.295,.82)])
    else:
        hh=mix(anch,tz+fh,.45 if high else .527)+d.form.get('arcLift',0.)
        if high and d.year<=1998:
            hh+=.044
        if d.feature('walrus'):
            hh=.567
        if early:
            hh+=d.form.get('droop',-.012)
        bottom=mix(low,tz-fh,.45)
        if big:
            bottom+=.023
        row.extend([(mid,mix(beam,hx,.55),bottom,hh,.63),(mix(mid,tip,.67),hx*1.075,
                  mix(bottom,tz-fh,.78),mix(hh,tz+fh,.77),.74)])
    tail=.064 if historic else .085
    row.extend([(tip-tail,hx,tz-fh,tz+fh,.72),(tip-.038,hx*.90,tz-fh*.94,tz+fh*.817,.72),
                (tip-.014,hx*.76,tz-fh*.805,tz+fh*.534,.79),
                (tip-.005,hx*.43,tz-fh*.674,tz+fh*.284,.846),
                (tip,hx*.185,tz-fh*.422,tz+fh*.027,.89)])
    if d.feature('walrus'):
        # Broad, almost flat end on the FW26. The cheek pieces take over
        # flush with this section and stay separate underneath.
        row[-5:]=[(tip-.084,hx+.013,tz-fh-.017,tz+fh+.012,.657),
                  (tip-.037,hx+.011,tz-fh-.009,tz+fh-.006,.614),
                  (tip-.017,hx+.005,tz-fh-.005,tz+fh-.021,.603),
                  (tip-.008,hx-.004,tz-fh+.003,tz+fh-.034,.593),
                  (tip,hx-.011,tz-fh+.011,tz+fh-.047,.602)]
    if d.feature('nostril-nose'):
        # Keep a broad cheek above the two outlets and a pinched central tip.
        pocket=d.form.get('nosePortBeam',.15)
        row=[r for r in row if r[0]<=tip-.289]
        row.extend([(tip-.278,pocket+.013,.209,.378,.543),
                    (tip-.231,pocket+.005,.195,.346,.512),
                    (tip-.172,pocket,.177,.318,.556),
                    (tip-.103,pocket-.006,.158,.281,.511),
                    (tip-.068,pocket-.016,.152,.246,.498),
                    (tip-.041,hx*.963,tz-fh,tz+fh,.537),
                    (tip-.019,hx*.871,tz-fh*.857,tz+fh*.793,.58),
                    (tip-.004,hx*.591,tz-fh*.64,tz+fh*.427,.629),
                    (tip,hx*.403,tz-fh*.48,tz+fh*.192,.711)])
    if d.feature('central-inlet-nose','nose-bleed'):
        row[-3:]=[(tip-.019,hx*.88,tz-fh*.884,tz+fh*.746,.592),
                  (tip-.004,hx*.79,tz-fh*.751,tz+fh*.551,.648),
                  (tip,hx*.68,tz-fh*.601,tz+fh*.414,.61)]
    d.tip=(tip,tz,hx,fh)
    if 'roundNose' in d.form:
        # Rounder transverse section, fading out on the way back to the tub.
        row=[(y,w,b,t,mix(a,d.form['roundNose'],smooth((y-root)/(wb-root))))
             for y,w,b,t,a in row]
    if 'noseTrace' in d.form:
        # 2015–21, measured Z from the reference plane. Keep the 50 and
        # 150 mm shoulders exact even at distance. The first section is
        # relative to XF, the D-D and E-E sections relative to the tip.
        # Their width is the complete cross-section, not a half-beam.
        forward=d.form['noseTrace']
        if (forward[-1][0]!=0 or not {50,150}.issubset({a[0] for a in forward}) or
                any(a[0]<=b[0] for a,b in zip(forward,forward[1:])) or
                tip-.001*forward[0][0]<=wb+.150):
            raise ValueError(f'{d.id} invalid nose stations')
        row=[st for st in row if st[0]<=wb+.140]
        width,lower,upper,exponent=d.form['noseRoot']
        row.append((wb+.150,width*.0005,d.floorZ+.001*lower,
                    d.floorZ+.001*upper,exponent))
        for offset,width,lower,upper,exponent in forward:
            row.append((tip-.001*offset,width*.0005,d.floorZ+.001*lower,
                        d.floorZ+.001*upper,exponent))
    from forebody import fair, crown, angle_table, close_tip
    if d.venturi:
        from foreflow import close as close_tip, station, profile
    if 1988<=d.year<=1996:
        from classic_front import shape
        row=shape(d,row,tip)
    row=close_tip(d,fair(d,row,root,wb,tip))
    d.guide['nose']=row
    # Top, sides and lower surface have separate UV islands. Join them on the
    # shoulders of the tub. This keeps the writing perpendicular at a low camera angle.
    wcount=d.level(18,10,6)
    topangle=pi*.238 if not early else pi*.28
    top,flank,belly=angle_table(wcount,topangle,d.feature('nostril-nose'))
    half_angles=top+flank[1:]+belly[1:]
    d.guide['noseAngles']=half_angles
    def vertex(st,a):
        if d.venturi:
            return station(d,st,a)
        y,half,b,t,exp=st
        x,_,h=crown(st,a)
        if 'thumbShoulder' in d.form:
            # The central tab extends below the shoulders that join the
            # pylons. Return to the unmodified stock sections at D-D,
            # before E-E and at the actual pylon landing. This raises the
            # cheek only, keeping a flow channel on each side of the tab.
            inner,lift,edge=d.form['thumbShoulder']
            dist=tip-y
            span=smooth((dist-.050)/.034)*smooth((edge-dist)/.032)
            side=smooth((abs(x)-inner)/.022)
            h+=span*side*lift*(1.-.887*(h-b)/(t-b))
        if d.feature('nose-ridges') and cos(a)>.34:
            # A broad V section viewed from the front. Blend into the existing
            # shoulder at the removable nose joint and the raised cockpit rim.
            span=smooth((y-root-.026)/.22)*smooth((wb+.414-y)/.47)
            lane=smooth((.955-abs(abs(x)/half-.701))/.47)
            ridge=max(0.,1.-abs(abs(x)/half-.685)*3.211)**1.409
            h+=d.form.get('ridgeHeight',.039)*span*(ridge-.197*lane)
        return (x,y,h)
    roof=[[vertex(st,a) for a in [-a for a in top[:0:-1]]+top] for st in row]
    # Project in plan on each measured shoulder, including where the
    # texture continues over a duct. Angular UVs over a superellipse
    # stretch the centre of numerals and wordmarks and pinch the edges.
    stations=[r[-1][1] for r in roof]
    breadth=[r[-1][0] for r in roof]
    def project(point,angular):
        x,y,_=point
        if d.form.get('roofProjection',True):
            i=min(len(stations)-2,max(0,bisect_right(stations,y)-1))
            half=mix(breadth[i],breadth[i+1],ratio(y,stations[i],stations[i+1]))
            angular=sat(.5-.5*x/max(1e-6,half))
        return angular,ratio(y,tip,root)
    underside=[[vertex(st,a) for a in belly+[-a for a in belly[-2::-1]]] for st in row]
    skin_start=len(p.pts)
    if d.feature('nostril-nose'):
        nose_ports(p,d,roof,underside,root,tip,project)
    elif d.finish.asymmetric:
        for s in SIDES:
            patch=[r[:wcount+1] if s<0 else r[wcount:] for r in roof]
            p.grid(d.finish.side('@nose',s),patch,uv=lambda v,u,t:project(v,1-u*.5 if s<0 else .5-u*.5))
    else:
        p.grid('@nose',roof,uv=lambda v,u,t:project(v,1-u))
    p.continuous(skin_start)
    for s in SIDES:
        angles=[s*a for a in flank]
        skin_start=len(p.pts)
        side=[[vertex(st,a) for a in angles] for st in row]
        p.grid(d.finish.side('@tub',s),side,flip=s<0,
               uv=lambda v,u,t:(ratio(v[1],root,tip) if s>0 else ratio(v[1],tip,root),1-u),
               shade=lambda p,u,v:1-.23*u*u)
        p.continuous(skin_start)
        if d.lod==0:
            # Removable nose seam, fasteners, radio aerial and timing loop.
            for yi in (wb-.121,wb+.039):
                st=min(row,key=lambda r:abs(r[0]-yi))
                seam=[vertex(st,a) for a in arc(16,0,s*pi*.76)]
                seam=[(x*1.002,y,z+.0006) for x,y,z in seam]
                p.hose('raw',seam,.00105,5)
                for angle in (.92,1.64):
                    x,y,z=vertex(st,s*angle)
                    p.rod('alloy',(x-.003*s,y,z-.003),(x+.002*s,y,z+.002),.0042,steps=8)
    if not d.feature('nostril-nose'):
        skin_start=len(p.pts)
        p.grid('weave',underside,tile=(4,13),shade=lambda *a:.65)
        p.continuous(skin_start)
    # The right-hand cross section runs clockwise in XZ. Its normal is +Y.
    full=half_angles+[-a for a in half_angles[-2:0:-1]]
    section=lambda st:[vertex(st,a) for a in full]
    if d.venturi and profile(d.id)['cooler'][0]:
        from foreflow import cooler
        cooler(d,p,section(row[-1]),full)
    elif d.feature('central-inlet-nose','nose-bleed'):
        faces=section(row[-1])
        axis=tz-fh*.093
        scale=.75 if d.feature('central-inlet-nose') else .249
        def inlet(w,step):
            ring=[(x*w,y+step,axis+(z-axis)*w*.77) for x,y,z in faces]
            return ring+[ring[0]]
        lip=[faces+[faces[0]],inlet(scale+.157,.002),inlet(scale,.001),
             inlet(scale*.88,-.008),inlet(scale*.647,-.068)]
        p.grid('nose',lip[:3],wrap=True)
        p.grid('weave',lip[2:],wrap=True,shade=lambda p,u,v:.8-.753*v)
        p.poly('shadow',lip[-1][:-1])
        if d.feature('central-inlet-nose') and not d.lod:
            p.box('carbon',(0,tip-.029,axis),(.003,.051,fh*.488),.001)
    elif d.feature('walrus'):
        p.poly('nose',section(row[-1]))
    else:
        # A painted, smooth pole shares the last ring of the three UV charts.
        # A flat, separately shaded polygon here looked like a button on the tip.
        start=len(p.pts)
        edge=section(row[-1])
        pole=(0.,tip,(row[-1][2]+row[-1][3])*.5)
        for a,b in zip(edge,edge[1:]+edge[:1]):
            side=1 if a[0]+b[0]>0 else -1
            p.poly(d.finish.side('@nose',side),[a,b,pole],uvs=[(.5,0.)]*3)
            p.sm[-1]=True
        p.continuous(start)
    if d.feature('s-duct','naca-pair'):
        def plane(y,a):
            i=next((i for i in range(len(row)-1) if row[i+1][0]>y),len(row)-2)
            t=ratio(y,row[i][0],row[i+1][0])
            return tuple(mix(x,v,t) for x,v in zip(vertex(row[i],a),vertex(row[i+1],a)))
    if d.feature('naca-pair') and d.lod<2:
        # STR11. Paired, flared submerged-duct brows following the actual
        # section rather than sitting on a tangent plane near the wing.
        for s in SIDES:
            for lead,angle in ((.316,1.623),(.117,1.993)):
                duct=[]
                for t in samples(d.level(14,8,4)):
                    flare=.027+.143*t**2.5
                    xx=wb+lead-.166*t
                    path=[]
                    for lane in (-1.12,-1.,-.76,0,.76,1.,1.12):
                        x,y,z=plane(xx-.01*lane*lane,s*(angle+lane*flare-.18*t))
                        h=.0029+.0058*t*t*(1-lane*lane)
                        path.append((x+s*h,y,z-.32*h))
                    duct.append(path)
                p.grid('shadow',duct,flip=s>0)
                p.hose('raw',[r[0] for r in duct]+duct[-1][1:-1]+[r[-1] for r in reversed(duct)],
                       .00186,steps=6)
                p.hose('tub',[(x+s*.003,y,z) for x,y,z in duct[-1]],.0033,steps=6)
    if d.feature('s-duct'):
        # Raised trailing lip over a shadowed return at the joint with the tub.
        y0=wb+d.form.get('ductPosition',-.036)
        panels=[]
        for u in samples(d.level(24,12,6)):
            path=[]
            span=sin(pi*u)
            for offset,dy in ((-.019,-.002),(-.012,.003),(.0,.017),(.036,.012),(.087,-.001)):
                x,y,z=plane(y0+offset+.024*span,d.form.get('ductAngle',.489)*(2*u-1))
                path.append((x,y,z+dy*span**.476))
            panels.append(path)
        p.grid('shadow',[r[:3] for r in panels],flip=True)
        p.grid('@nose',[r[2:] for r in panels],flip=True,
               uv=lambda v,u,t:project(v,.5-(t-.5)*d.form.get('ductAngle',.489)/topangle))
        p.hose('raw',[r[2] for r in panels],.00124,steps=6)
    if d.feature('nose-spacer'):
        for target in (wb-.153,wb-.091):
            st=min(row,key=lambda r:abs(r[0]-target))
            p.hose('raw',section(st),.00247,steps=7,closed=True)
    if d.feature('slotted-nose'):
        for s in SIDES:
            slot=[]
            for st in row:
                if wb+.105<=st[0]<=tip-.147:
                    slot.append([(x+s*.003,y,z) for x,y,z in
                                 (vertex(st,s*1.311),vertex(st,s*1.463))])
            if len(slot)>1:
                p.grid('matte',slot,flip=s<0)
                p.hose('nose',[r[0] for r in slot],.004,6)
    if d.lod<2 and d.venturi:
        from paint.modern.nose22 import aerials
        aerials(d,p,row)
    elif d.lod<2:
        for i,off in enumerate((.0,) if d.year<1994 else (.043,-.063)):
            yy=mix(root,wb,.35+.32*i)
            st=min(row,key=lambda r:abs(r[0]-yy))
            z=st[3]-.009
            tipZ=z+(.089 if d.year<1994 else .18 if i==0 else .106)
            p.rod('black',(off,yy,z),(off,yy,z+.022),.013,.009,steps=9)
            p.rod('raw',(off,yy,z+.02),(off,yy-.017,tipZ),.0025,.0016,steps=6)
        if d.year>1993 and d.form.get('pitot',True):
            at=min(row,key=lambda r:abs(r[0]-(wb+.298)))
            z=at[3]-.002
            p.rod('steel',(0,at[0],z),(0,at[0]-.008,z+.064),.0048,.0028,steps=7)
            p.rod('steel',(0,at[0]-.024,z+.064),(0,at[0]+.098,z+.064),.0027,.00155,steps=7)
    if d.venturi:
        from foreflow import cameras
        cameras(d,p)
    elif d.year>=2000 and d.form.get('noseCameras',True):
        for s in SIDES:
            st=min(row,key=lambda r:abs(r[0]-(tip-.25)))
            z=mix(st[2],st[3],.55)
            x=s*(st[1]+.01)
            if d.feature('high-cameras'):
                st=min(row,key=lambda r:abs(r[0]-(wb+.183)))
                z=st[3]-.034
                x=s*(st[1]+.069)
                p.rod('carbon',(s*(st[1]-.023),st[0]-.008,z-.054),(x,st[0],z),.027,.021,
                      steps=d.level(12,7,5),oval=.301,hint=(0,1,0))
            p.box('carbon',(x,st[0],z),(.045,.104,.037),.013)
            if not d.lod:
                p.rod('graphite',(x,st[0]+.049,z),(x,st[0]+.054,z),.012,steps=16)
                p.rod('glass',(x,st[0]+.053,z),(x,st[0]+.056,z),.008,steps=10)


def tub(d):
    from flanks import land
    from forebody import scuttle
    p=d.part('Monocoque • safety cell')
    skin=d.part('Monocoque • nose')
    rear=d.backY
    front=d.dashY
    w=d.form.get('scuttleWidth',526 if d.old else 568)*.0005
    # Rear section transitions into both head pads. The rising cockpit sides are
    # continuous with the upper lip; leave a real opening all the way to the seat.
    z=d.coaming
    h=d.rimZ
    guide=[(rear-.238,.269,.07,min(z-.071,d.podTop-.006),.036),(rear-.077,.307,.073,h-.063,.092),
           (rear-.026,.311,.074,h-.008,.121),(rear+.041,.309,.077,h,.166),
           (d.headY+.107,.304,.083,h,.178),(d.headY+.273,.304,.086,mix(h,z,.72),.193),
           (front-.126,w+.016,.092,z+.009,.193),(front-.071,w+.009,.092,z+.007,.167),
           (front-.042,w+.003,.096,z+.004,.127),(front-.027,w,.099,z+.002,.061),
           (front-.023,w,.099,z,.002)]
    if 'cabinHalf' in d.form:
        width=d.form['cabinHalf']
        guide=[(y,w+(width-.193)*gap/.193,b,t,gap*width/.193) for y,w,b,t,gap in guide]
    guide=spline(guide,d.level(4,2,1))
    for s in SIDES:
        rows,lip,inside=[],[],[]
        for y,half,b,t,gap in guide:
            section=[(s*x,y,zz) for x,zz in ((gap,t-.018),(gap+.012,t-.006),(gap+.023,t),
                         (mix(gap,half,.61),t-.0006),(half-.031,t-.009),(half-.009,t-.027),(half,t-.064),
                         (half-.003,mix(t,b,.61)),(.94*half,b+.059),(.866*half,b+.017),(.75*half,b),(0,b))]
            section=scuttle(d,section,s,y)
            rows.append(land(d,section))
            if gap>.024:
                x,_,end=section[0]
                lip.append((x+s*.002,y,end+.005))
            inside.append([(s*x,y,zz) for x,zz in ((.05,b+.023),(gap*.965,b+.066),(gap*.964,t-.045))]+section[:1])
        if d.year<=1996 or 1998<=d.year<=2009:
            d.guide.setdefault('mirrorTub',{})[s]=rows
        skin_start=len(skin.pts)
        skin.grid(d.finish.side('@cockpit',s),rows,flip=s<0,
               uv=lambda q,u,v:(ratio(q[1],rear,front) if s>0 else ratio(q[1],front,rear),
                   ratio(q[2],d.form.get('uvCockpitSill',min(h-.151,d.podTop-.012)),h+.009)),
               shade=lambda p,u,v:1-.35*u*u)
        skin.continuous(skin_start)
        p.grid('weave',inside,flip=s<0,tile=(3.6,7),shade=lambda p,u,v:.12+.88*u*u)
        if d.lod<2:
            p.hose('velvet',lip,.008,steps=8)
    cushion=.122 if d.venturi else .102
    # Keep the seat pan between the steps of the narrowed 2015–21 tray.
    pan=.38 if 2015<=d.year<=2021 else .42
    p.box('shadow',(0,(front+rear)/2,cushion),(pan,front-rear+.012,.044))
    lift=.027 if d.venturi else 0
    p.box('matte',(0,front-.019,(z+.1+lift)*.5-.011),(min(.443,w*1.65),.033,z-.102-lift),.014)
    p.box('matte',(0,rear+.006,(h+.1)*.5-.027),(.46,.058,h-.108),.014)
    if not d.old:
        # Splitter below the driver's legs. The keel itself uses the actual
        # suspension pickups, created after the nose loft (see rolling.py).
        if d.year<2010:
            p.box('carbon',(0,front+.021,.095),(.118,.351,.089),.021)
        if 2010<=d.year<=2021:
            p.box('carbon',(0,d.wb-.291,.184),(.071,.496,.129),.021)
        if d.venturi:
            from floor22 import bib
            bib(d,d.parts['Floor • plank and diffuser'])
    if d.lod<2 and 2000<=d.year<2022:
        for s in SIDES:
            for i in range(2 if d.year<=2016 else 3):
                y=front+.186+i*.138
                path=[(s*.134,y+.077,.239),(s*.14,y+.031,.173),(s*.18,y-.065,.094),(s*.205,y-.116,.076)]
                if d.year==2009 or 2015<=d.year<=2021:
                    # The step narrows in front of the sidepod. Seat the
                    # rolled return within the laminate over its full radius.
                    from flanks import tray_z
                    path=[(x,q,max(z,.008+max(tray_z(d,x+s*dx,q+dy)
                            for dx in (0.,.004) for dy in (-.004,.004)))) for x,q,z in path]
                p.grid('carbon',[[pnt,(pnt[0]+s*.035,pnt[1]+.053,pnt[2]+.042)] for pnt in path],flip=s>0)
                p.hose('carbon',path,.0034,steps=6)


def interior_grille(part,points,material='duct',flip=False):
    xx=[p[0] for p in points]
    zz=[p[2] for p in points]
    uv=[((x-min(xx))*30,(z-min(zz))*30) for x,z in zip(xx,zz)]
    part.poly(material,points,flip,uv,ao=.56)


def cooling_mouth(p,d,centre,wr,hr,style,face,shell='cover'):
    """Tapered bellmouth. Five lip sections, a dark throat and a recessed perforated screen."""
    x,y,z=centre
    n=d.level(36,20,10)
    exponent=.58 if style in ('square','split') else .87 if style=='oval' else 1.
    if face=='duct' and abs(x)<.001:
        exponent=d.form.get('intakeRound',exponent)
    def ring(frac,dist):
        points=[]
        for a in arc(n):
            u,v=signed(sin(a),exponent),signed(cos(a),exponent)
            if d.year<=1996 and abs(x)<.001 and face=='duct':
                if d.feature('high-arched-airbox'):
                    # A radiused crown above straighter sides and a flatter sill.
                    u*=1.-.095*max(0.,v)+.088*max(0.,-v)
                    if v<0:
                        v=-abs(v)**.62
                elif d.feature('wide-airbox'):
                    v=signed(cos(a),.58)
                    u=signed(sin(a),.81)
            if style=='triangle':
                u*=.914-.413*v
                v=.95*v-.15*u*u
            points.append((x+u*wr*frac,y+dist+v*.011,z+v*hr*frac))
        return points
    # Keep the trailing ring seated on the cowl even when the airbox
    # projects above the driver. This includes the paired and stacked ducts.
    seat=-.134
    if face=='duct' and shell!='pod':
        seat-=max(0.,d.form.get('intakeLead',0.))
    lips=[ring(f,h) for f,h in [(1.13,seat),(1.035,-.038),(1.,-.009),(.968,.001),(.89,.0045),(.846,0)]]
    if face=='duct' and shell!='pod':
        if abs(x)<.001 and not d.feature('stacked-airbox'):
            from cowling import fair_intake
            lips=fair_intake(d,lips)
        d.guide.setdefault('intakeRings',[]).append(lips)
    if d.finish.asymmetric and abs(x)<.001:
        p.grid('cover+',[ring[:n//2+1] for ring in lips])
        p.grid('second',[ring[n//2:] for ring in lips])
    else:
        p.grid(shell,lips,wrap=True)
    throat=[lips[-1],ring(.802,-.013),ring(.723,-.08),ring(.706,-.117)]
    p.grid('weave',throat,wrap=True,shade=lambda p,u,v:1.-v*.86,tile=(4,1))
    interior_grille(p,throat[-1][:-1],face)
    if d.feature('tri-divider') and abs(x)<.001:
        for s in SIDES:
            p.rod('graphite',(x+s*.021,y+.006,z+hr*.859),
                  (x+s*wr*.513,y-.012,z-hr*.743),.0056,.0072,
                  steps=8,hint=(1,0,0),oval=4.34)
    elif d.feature('split-hoop') and abs(x)<.001:
        p.box('graphite',(x,y-.025,z-.011),(wr*1.63,.045,.009),.003)
    elif style in ('split','blade'):
        p.box('carbon',(x,y-.031,z),(.018 if style=='blade' else .007,.064,hr*1.76),.002)
        if style=='split':
            p.box('graphite',(x,y-.032,z+.01),(wr*1.71,.062,.007),.002)
    if not d.lod:
        p.hose(d.form.get('airboxLip','raw'),lips[3][:-1],
               .004 if 'airboxLip' in d.form else .0018,steps=5,closed=True)


def cowl_inlets(d,p):
    """Side-facing scoops on the upper cowling (separate from the two water radiators)."""
    if 'deckPorts' not in d.form:
        return
    y,z,x,span,rise=d.form['deckPorts']
    for s in SIDES:
        def ring(u,r):
            return [(s*(x+u+.029*cos(a)-.024*sin(a)),y+span*r*signed(sin(a),.639),
                    z+rise*r*signed(cos(a),.689)) for a in arc(d.level(36,18,8))]
        lip=[ring(k,t) for k,t in ((-.139,1.20),(-.052,1.13),(-.011,1.04),(0,1.01),
                                    (.003,.951),(-.003,.924))]
        p.grid('cover',lip,flip=s>0,wrap=True)
        p.grid('matte',[lip[-1],ring(-.021,.891),ring(-.058,.859)],flip=s>0,wrap=True)
        core=ring(-.057,.861)
        p.poly('duct',core[:-1],flip=s>0,uvs=[(q[1]*18,q[2]*18) for q in core[:-1]],ao=.53)
        if not d.lod:
            p.hose('raw',lip[-1][:-1],.0023,6,closed=True)


def roll_hoop(d,p):
    if 1998<=d.year<=2009:
        from upper98 import hoop
        return hoop(d,p)
    y=d.backY
    z=d.backbone
    # No generic chimney on the low turbo-era engine decks.
    if d.open_hoop:
        if d.feature('faired-hoop'):
            # A fully wrapped mast has a knife-edge fillet flowing into the engine
            # spine. Keep its silhouette separate from the open tubular roll bar.
            drop=d.form.get('deck',d.coaming-.047)
            span=d.form.get('fillet',.356)
            width=d.form.get('mastWidth',.062)
            rows=spline([(y-span,.021,drop-.089),(y-span*.88,width*.51,drop+.011),
                (y-span*.427,width*.87,mix(drop,z,.495)),(y-.057,width,z-.01),
                (y-.022,width*.894,z+.001),(y+.004,width*.725,z-.018),
                (y+.019,width*.662,z-.067)],d.level(4,2,1))
            for s in SIDES:
                body=[]
                for yy,w,h in rows:
                    section=[(0,1),(.566,.989),(.96,.945),(1,.881),(1.095,.421),
                             (1.45,.29),(2.256,.208),(2.57,.14),(2.943,.0),(0,0)]
                    body.append([(s*x*w,yy,mix(drop-.147,h,t)) for x,t in section])
                p.grid(d.finish.side('@fin',s),body,flip=s<0,uv=lambda v,u,t:(
                       t if s>0 else 1-t,ratio(v[2],drop-.03,z)))
                p.poly('matte',body[-1],flip=s<0)
                p.poly('cover',body[0],flip=s>0)
        else:
            # Triangulated roll cage anchored in the raised bulkhead, small crossbar.
            y-=d.form.get('slope',.032)
            shift=d.form.get('slope',.032)
            width=d.form.get('mastWidth',.11)
            foot=d.form.get('deck',d.coaming-.043)
            gap=width*.316
            points=[(-width,y+shift+.011,foot-.056),(-width*.641,y+shift*.41,z-.097),
                    (-gap,y,z-.007),(-.018,y,z+.004),(.018,y,z+.004),(gap,y,z-.007),
                    (width*.641,y+shift*.41,z-.097),(width,y+shift+.011,foot-.056)]
            mat=d.form.get('cageTone','steel')
            p.hose(mat,points,.014,steps=d.level(14,9,6))
            if d.lod<2:
                p.rod(mat,(-gap*1.41,y+.004,z-.046),(gap*1.41,y+.004,z-.046),.008,steps=9)
            for s in SIDES:
                base=d.form.get('brace',.279)
                a=(s*gap,y,z-.016)
                b=(s*.087,y-base,foot-.085)
                p.rod(mat,a,b,.012,.014)
                if d.feature('hoop-gusset'):
                    # The 3087's side closures stop short of the very top of
                    # the exposed roll bar. They are separate from the V8 cover.
                    rear=y-.302
                    front=y+.008
                    bottom=foot-.037
                    top=z-.035
                    edge=[(s*.129,rear,bottom),(s*.124,rear+.022,foot+.028),
                          (s*.066,y-.061,top-.041),(s*.05,y-.012,top),
                          (s*.061,front,top-.018),(s*.125,front,bottom)]
                    uv=[(ratio(yy,rear,front) if s>0 else ratio(yy,front,rear),
                         ratio(zz,bottom,top)) for xx,yy,zz in edge]
                    p.poly(d.finish.side('@fin',s),edge,flip=s>0,uvs=uv)
                    wall=[(x-s*.007,y1,z1) for x,y1,z1 in edge]
                    p.poly('raw',wall,flip=s<0)
                    p.grid('cover',[edge+[edge[0]],wall+[wall[0]]],flip=s>0,smooth=False)
                if not d.lod:
                    p.rod('alloy',a,tuple(mix(u,v,.109) for u,v in zip(a,b)),.015,steps=10)
                    p.rod('brushed',(s*.009,y-.003,z-.006),(s*.009,y-.029,z-.051),.006,steps=9)
        if d.feature('vertical-side-inlets'):
            for s in SIDES:
                # Coloni C3B. The flat twelve leaves the middle clear for a thin
                # roll hoop; two upright snorkels feed back towards the engine.
                x=s*.421
                front=d.backY+.179
                h=d.podTop+.169
                cooling_mouth(p,d,(x,front,h),.063,.139,'square','shadow','cover')
                case=[]
                for t in samples(d.level(14,8,4)):
                    yy=front-.105-.507*t
                    z0=mix(h,d.podTop-.048,t)
                    case.append([(x*(1-.18*t)+s*.071*signed(sin(a),.58),yy,
                         z0+(.149-.073*t)*signed(cos(a),.61)) for a in arc(d.level(24,16,8))])
                p.grid('cover',case,flip=s>0,wrap=True)
                p.poly('cover',case[-1][:-1],flip=s>0)
                p.box('cover',(x,front-.092,d.podTop-.002),(.113,.143,.093),.012)
        elif d.feature('shoulder-scoops'):
            for s in SIDES:
                w,h=d.form.get('earSize',[.078,.056])
                cooling_mouth(p,d,(s*.194,d.backY+.036,d.form.get('earZ',d.coaming+.041)),w,h,'oval','shadow','tub')
        return
    style=d.intake
    rx=.108 if d.year<=1998 else .087 if d.year<=2015 else .129
    rz=.093 if d.year<=1995 else .078 if d.year<=2016 else .086
    if style=='round':
        rx=rz
    if style=='blade':
        rx=.148
        rz=.056
    shell=d.form.get('airboxTone','copper' if d.feature('copper-airbox') else 'cover')
    rx=d.form.get('intakeX',rx)
    rz=d.form.get('intakeH',rz)
    y+=d.form.get('intakeLead',0)
    if d.feature('stacked-airbox'):
        cooling_mouth(p,d,(0,y+.024,z-rz*.693-.012),rx,rz*.677,style,'duct',shell)
        cooling_mouth(p,d,(0,y+.016,z-rz*1.748-.012),rx*.47,rz*.278,style,'duct',shell)
    elif d.feature('twin-airbox-ports'):
        for s in SIDES:
            cooling_mouth(p,d,(s*(rx*.52+.0065),y+.024,z-rz-.012),rx*.483,rz,style,'duct',shell)
    else:
        cooling_mouth(p,d,(0,y+.024,z-rz-.012),rx,rz,style,'duct',shell)
    if d.feature('twin-posts'):
        for s in SIDES:
            p.rod(shell,(s*.089,y+.039,d.coaming-.024),(s*rx*.693,y+.026,z-1.602*rz),
                  .019,.013,hint=(1,0,0),oval=1.89)
    if d.feature('arch-ports'):
        for s in SIDES:
            cooling_mouth(p,d,(s*.046,y+.035,z-rz*2.282),.036,.025,'oval','shadow',shell)
    if d.feature('inlet-blade'):
        # C42. The blade carries the roll load between two distinct ducts.
        p.rod(shell,(0,y+.024,d.coaming+.012),(0,y+.078,z+.006),
              .023,.016,hint=(1,0,0),oval=2.85)
        for s in SIDES:
            p.rod('graphite',(s*rx*.49,y+.021,z-rz*1.86),
                  (s*rx*.45,y+.031,z-rz*.25),.004,.003,hint=(1,0,0),oval=3.68)
    if d.feature('shoulder-scoops','ears','side-ears','split-airbox','double-airbox'):
        for s in SIDES:
            cooling_mouth(p,d,(s*(rx+.037),y-.062,z-.121),.046,.043,'oval','shadow','cover')
    y-=d.form.get('intakeLead',0)
    if d.form.get('cameraStem') and d.year<1998 and not d.form.get('cameraMast'):
        # Upright single camera on the early cars, before the horizontal T-pod.
        height=getattr(d,'mast',d.form['cameraStem'])
        offset=len(p.pts)
        p.box('cover',(0,y-.089,z+height*.5-.036),(.039,.118,height+.044),.012)
        p.box('graphite',(0,y-.074,z+height-.009),(.045,.127,.047),.012)
        p.rod('visor',(0,y-.018,z+height-.009),(0,y-.002,z+height-.009),.014,steps=14)
        d.camera_range=(p.name,offset,len(p.pts))
    if d.year>=1998:
        # Camera mount, fairing, optical barrel, retaining screws.
        cy=y-d.form.get('cameraY',.092)
        cz=z+d.camera_height
        p.box(d.form.get('cameraFoot','carbon'),(0,cy,(z-.025+cz)*.5),(.041,.072,cz-z+.039),.009)
        tone=d.form.get('cameraTone')
        height=d.form.get('cameraThickness',.051)
        width=d.form.get('cameraWidth',.25 if d.year>=2000 else .144)
        scale=min(1.,height/.051)
        p.box(tone or 'black',(0,cy,cz),(width,.068,height-.006),min(.014,height*.326))
        for s in SIDES:
            xx=s*(width*.5-(.022 if d.year>=2000 else .014))
            p.box(tone or 'matte',(xx,cy-.001,cz-.001),(.048,.074,height),.009*scale)
            p.rod('steel',(xx,cy+.026,cz),(xx,cy+.044,cz),.014*scale,.011*scale,steps=12)
            p.rod('visor',(xx,cy+.04,cz),(xx,cy+.048,cz),.008*scale,steps=10)
        if not d.lod:
            for j in range(5):
                p.box('graphite',(-.015+j*.0068,cy,cz+height*.5-.0025),(.004,.045,.003))


def backbone(d):
    from flanks import tray_z
    import cowling
    p=d.part('Power unit • cowl')
    x=d.backY
    peak=d.backbone if not d.open_hoop else d.form.get('deck',d.coaming-.043)
    low=d.coaming-.078
    compact=d.feature('low-gearbox')
    end=d.form.get('rearCowl',.285 if compact else .345 if d.old else .44 if d.venturi else .374)
    ridge=.494 if d.open_hoop else .684 if d.year<2009 else .797
    fat=d.form.get('belly',.228 if d.old else .188 if d.year<=2009 else .176)
    if d.feature('exposed-engine'):
        if d.open_hoop:
            peak=d.form.get('deck',low+.046)
        ridge=.394
        fat=.109
    # (distance from axle, sill, cover top, lower, middle and crown half-width).
    neck=d.form.get('rollWidth',.117 if d.open_hoop else .116 if d.year>=2016 else .09)
    ridge=d.form.get('ridge',ridge)
    belt=.781 if d.year>=2011 else .691 if not d.old else .601
    if d.open_hoop:
        belt=.618
    shoulder=mix(end,peak,ridge)
    flow=x-d.peakPosition
    if d.open_hoop:
        flow=x-.139
    points=[(-.236,.118,end-.021,.088,.084,.063),(.015,.121,end+.04,.128,.113,.065),
            (.235,.096,mix(end,peak,d.form.get('tailRise',.259)),.149,.128,.072),
            (.46,.089,mix(end,peak,min(.966,ridge*.829)),.191,.155,.073),
            (x*.57,.089,shoulder,.255,fat,.081 if d.open_hoop else .062),
            (mix(x*.57,flow,.451),.093,mix(shoulder,peak,belt),.286,fat+.016,neck*.898),
            (flow,.093,peak-.007,.304,d.form.get('upperWidth',.211),neck),
            (x-.106,.092,peak-.008,.308,d.form.get('upperWidth',.187),neck*.97)]
    if d.open_hoop:
        points.extend([(x-.012,.091,peak-.012,.314,.184,neck*.95), (x+.014,.102,peak-.023,.307,.183,neck*.86)])
    else:
        # Leave a recessed cavity behind the bellmouth; the broad forward bulkhead
        # used to close the airbox and left a flat patch of paint over its screen.
        height=d.form.get('intakeH',.093 if d.year<=1995 else .078 if d.year<=2016 else .086)
        sill=peak-1.94*height-.012
        points.extend([(x-.100,.092,peak-.018,.309,.185,neck*.925),
                      (x-.094,.092,sill+.011,.31,.166,.081),
                      (x+.012,.093,sill-.003,.308,.166,.078)])
    if d.feature('stepped-engine-cover'):
        joint=x*.618
        points.extend([(joint-.03,.09,shoulder,.264,fat,.076),
                       (joint+.009,.091,peak-.082,.263,fat,.083)])
    if d.feature('w12-bulge'):
        points=[(y,lo,hi+.057*smooth((y-.29)/.19)*smooth((x-y-.19)/.23),base,
                 w+.061*smooth((y-.21)/.25),r+.052*smooth((y-.24)/.28)) for y,lo,hi,base,w,r in points]
    if d.feature('short-airbox','stub-tail'):
        k=x*d.form.get('truncation',.45)
        # A Kamm tail shortens the existing ramp. Starting that cut at a fixed
        # distance from the *intake* peak used to add a pointed second peak.
        a,b=next((a,b) for a,b in zip(sorted(points),sorted(points)[1:]) if a[0]<=k<b[0])
        crown=min(peak-.101,mix(a[2],b[2],ratio(k,a[0],b[0])),b[2])
        h=min(peak-(.416 if d.feature('exposed-engine') else .27),crown-.041)
        points=[row for row in points if row[0]<k-.024 or row[0]>k+.001]
        points=[(y,lo,min(hi,h) if y<k else hi,base,belly,r) for y,lo,hi,base,belly,r in points]
        points.extend([(k-.023,.084,h,.255,.145,.076),(k,.084,crown,.259,.175,.094)])
    # Optional measured stations share the same height correction as the
    # roll-hoop. The tail and exhaust datum remain fixed when a camera height
    # is fitted, while the last stations around the inlet move with the hoop.
    if 'cowlTrace' in d.form:
        dz=peak-d.form['hoop']
        points=[(y,lo,hi+weight*dz,base,w,r)
                for y,lo,hi,base,w,r,weight in d.form['cowlTrace']]
    # Only strictly increasing sections may enter the spline.
    rows=cowling.sections(d,sorted({round(a[0],5):a for a in points}.values()))
    if 1998<=d.year<=2009:
        from upper98 import form_sections
        rows=form_sections(d,rows)
    # Rise into the tail as the underfloor ramps up. The shoulder and
    # crown are defined by the side trace and keep their original height.
    rows=[(y,max(lo,max(tray_z(d,base*f,y) for f in (0.,.48,.78,.955))+.005),
           hi,base,belly,neck) for y,lo,hi,base,belly,neck in rows]
    d.guide['cowl']=rows
    pts=[]
    if d.fin!='none' and not d.open_hoop:
        full=d.fin=='full'
        end_y=d.form.get('sailY',d.tailY+.272 if full and d.year in (2008,2009,2010,2017) else .075 if full else x*.23)
        upper=d.form.get('sailZ',peak-.054 if full else peak-.126 if d.fin=='cut' else peak-.267)
        aft=d.form.get('sailHeel',upper-(.219 if full else .124))
        pts=[(x-.143,peak-.026),(x-.286,peak-.015),(mix(x-.286,end_y,.65),mix(peak,upper,.72)),
             (end_y,upper),(end_y-.02,aft),(.269,end+.037),(x*.58,low-.054),(x-.184,peak-.261)]
        if d.feature('scalloped-sail'):
            # Scallop in front of the rear wing. This is a true cut in both
            # faces and in the narrow return around the fin, not alpha masking.
            depth=d.form.get('scallop',.223)
            curve=[(end_y+.028+.073*sin(t*pi)+depth*(t**.744),
                    upper-.042-(upper-aft-.042)*(.5-.5*cos(t*pi)))
                    for t in samples(d.level(15,9,5))]
            pts[4:5]=curve
        if d.form.get('coverPlate'):
            pts=[(x-.102,peak-.026),(x-.201,peak-.014),(end_y,upper),(end_y-.106,upper-.073),
                  (.631,.686),(1.239,.612),(x-.144,.733)]
        if 'finTrace' in d.form:
            dz=peak-d.form['hoop']
            pts=[(y,z+weight*dz) for y,z,weight in d.form['finTrace']]
        pts=cowling.fin(d,pts)
        if 1998<=d.year<=2009:
            from upper98 import trim_sail
            pts=trim_sail(d,pts)
        d.guide['sail']=pts
    # Project onto the real silhouette, avoiding the extreme compression of
    # lettering across the crown and into the sidepod in the orthographic view.
    def cover_uv(v,u,t):
        f=ratio(v[1],x*.125,x)
        default=d.form.get('uvCowlSill',min(d.podTop-.031,peak-.162))
        z=ratio(v[2],d.art.get('paint',{}).get('uvCowlSill',default),peak+.004)
        if d.open_hoop:
            # Low decks have very little area in side projection. Use the actual
            # arc of the cowling to avoid projecting half a word over its crown.
            z=1-sat(u*1.693)
        return (f if s>0 else 1-f,z)
    # Local, measured relief below the intake. Subdivide only the shoulder
    # band, preserving the original sill, crown and UV coordinates.
    blister=d.form.get('plenumTrace')
    if blister:
        trace=spline(blister,d.level(4,3,2))
        stations=[row[0] for row in trace]
        density=d.level(5,3,2)
    for s in SIDES:
        strip=[]
        for y,lo,hi,base,belly,neck in rows:
            profile=[(0,1),(neck*.53,.993),(neck*.84,.97),(neck,.93),
                     (mix(neck,belly,.23),.794),(belly*.86,.671),(belly,.549),
                     (mix(belly,base,.31),.476),(base*.984,.342),(base,.205),(.922*base,.043),
                     (.744*base,0),(0,0)]
            if blister:
                # The upper and lower fillets have different radii. Keeping
                # them in the cover skin avoids a duplicate surface over AMG.
                sub=[(mix(a,b,u/density),mix(t,v,u/density))
                     for (a,t),(b,v) in zip(profile[3:8],profile[4:9]) for u in range(density)]
                profile=profile[:3]+sub+profile[8:]
                if trace[0][0]<y<trace[-1][0]:
                    j=bisect_right(stations,y)
                    a,b=trace[j-1],trace[j]
                    f=ratio(y,a[0],b[0])
                    crest,reach,above,below=[mix(m,n,f) for m,n in zip(a[1:],b[1:])]
                    def relief(t):
                        z=mix(lo,hi,t)-crest
                        u=z/(above if z>=0 else below)
                        return reach*max(0.,1-u*u)**1.744*smooth((.944-t)/.107)
                    profile=[(w+relief(t),t) for w,t in profile]
            if 1998<=d.year<=2009:
                from upper98 import transverse
                profile=transverse(d,(y,lo,hi,base,belly,neck))
            profile=cowling.rib(d,y,lo,hi,profile)
            strip.append([(s*a,y,mix(lo,hi,t)) for a,t in profile])
        if not blister and d.feature('intake-blister'):
            # Packaging behind the 2021 Mercedes intake creates a shoulder,
            # visible on both flanks directly below the plenum. Deform the
            # surface itself so the artwork wraps the bulge without a seam.
            for path in strip:
                for i,(xx,yy,zz) in enumerate(path):
                    gain=smooth((yy-.427)/.361)*smooth((x-.155-yy)/.379)
                    offset=max(0,1-abs((zz-.613-.107*(yy-.751))/.124)**2)**1.813
                    path[i]=(xx+s*.057*offset*gain*smooth(abs(xx)/.095),yy,zz)
        if pts:
            strip=cowling.fillet(d,strip,pts)
        def skin(section):
            first=len(p.pts)
            p.grid(d.finish.side('@cover',s),section,flip=s<0,uv=cover_uv,
                   shade=lambda p,u,v:1-.56*smooth((u-.35)/.56))
            p.continuous(first)
        if d.feature('relief-window'):
            a,b=d.form.get('window',[.248,.361])
            i,j=[min(range(len(rows)),key=lambda k:abs(rows[k][0]-v*x)) for v in (a,b)]
            j=min(len(rows)-1,max(i+1,j))
            skin(strip[:i+1])
            skin(strip[j:])
            skin([r[:4] for r in strip[i:j+1]])
            skin([r[5:] for r in strip[i:j+1]])
            for h in (3,4):
                p.grid('weave',[[r[h],(0,r[h][1],r[h][2])] for r in strip[i:j+1]],flip=(s>0)==(h==4))
                if not d.lod:
                    p.hose('raw',[r[h] for r in strip[i:j+1]],.0024,6)
            for k in (i,j):
                p.grid('matte',[strip[k][3:5],[(0,yy,z) for xx,yy,z in strip[k][3:5]]],flip=(s>0)==(k==j))
        else:
            skin(strip)
        p.poly('cover',strip[-1],flip=s<0)
        p.poly('graphite',strip[0],flip=s>0)
        if s>0:
            d.guide['coverSkin']=strip
        if not d.lod:
            seam=(3+3*density)*2 if blister else 6 if d.feature('relief-window') else 18
            if pts:
                seam+=3
            p.hose('raw',[station[seam] for station in strip[2:]],.00136,5)
    if pts:
        tail=d.form.get('uvFinTail',end_y)
        sill=d.form.get('uvFinSill',upper-.341)
        for s in SIDES:
            pts3=[(.006*s,y,z) for y,z in pts]
            tu=[(ratio(y,tail,x-.139) if s>0 else ratio(y,x-.139,tail),
                ratio(z,sill,max(upper+.019,peak))) for y,z in pts]
            p.poly(d.finish.side('@fin',s),pts3,flip=s<0,uvs=tu)
        p.grid('fin', [[(s*.006,y,z) for y,z in pts+[pts[0]]] for s in SIDES],wrap=True,smooth=False)
    roll_hoop(d,p)
    cowl_inlets(d,p)
    if d.feature('tail-strakes'):
        for i in range(-3,4):
            x=.051*i
            path=[(x,.025,end+.002),(x,.145,end+.148),(x,.313,end+.169),(x,.342,end+.034)]
            p.slab('cover',path,(.005,0,0),flip=True)
    if d.feature('blister-links'):
        for s in SIDES:
            p.bulb('tub',(s*.202,d.wb-.244,front_height(d)-.093),(.063,.237,.088),shape=.897)
    if d.feature('tail-bulges'):
        for s in SIDES:
            blister=[]
            for t in samples(d.level(20,11,6)):
                span=.007+.062*sin(pi*t)**.671
                blister.append([(s*(.109+.04*t+span*cos(a)),.026+.568*t,
                                 .367+.101*t+span*sin(a)*1.21) for a in arc(d.level(18,10,7))])
            p.grid('cover',blister,flip=s>0,wrap=True)


def shell(d):
    from flanks import flanks, floor
    floor(d)
    nose_shell(d)
    tub(d)
    backbone(d)
    flanks(d)
