"""Cambered, swept multi-element aero surfaces. Pivots remain movable in all LODs."""
from math import pi, tau, sin, cos, sqrt
from surface import SIDES, arc, samples, ratio, mix, sat, smooth, spline


def section(part,columns,top,under='carbon',t=.09,camber=.034,fwd=False,reverse=False,detail=False,band=None):
    """Columns are [x, leading y, leading z, horizontal chord, rise].
    Inverted foil, cosine spacing on both sides at the leading edge and a closed thin trailing edge.
    """
    d=part.build
    count=d.level(10,6,3) if not detail else d.level(6,4,2)
    span=len(columns)
    u=[.5-.5*cos(a) for a in arc(count,0,pi)]
    def at(a,f,side):
        x,y,z,ch,h=a
        thick=5*t*(.2969*sqrt(f)-.1260*f-.3516*f*f+.2843*f**3-.1015*f**4)+.0036
        return (x,y-ch*f,z+h*f+ch*(side*thick-4*camber*f*(1-f)))
    up=[[at(a,f,1) for a in columns] for f in u]
    low=[[at(a,f,-1) for a in columns] for f in u]
    def upper(p,u,v):
        if band:
            i,n=band
            # Sample by chord instead of by vertex index (cosine spacing).
            # The leading edge of blade one maps to the bottom of the motif.
            v=(i-1+.5-.5*cos(v*pi))/n
        return (u if reverse else 1-u,v)
    def lower(p,u,v):
        return (1-u if reverse else u,v)
    part.grid(top,up,flip=not fwd,uv=upper)
    part.grid(under,low,flip=fwd,uv=lower)
    part.grid('carbon',[low[0],up[0]],flip=not fwd)
    part.grid('raw',[low[-1],up[-1]],flip=fwd)
    for k in (0,-1):
        cap=[row[k] for row in up]+[row[k] for row in reversed(low)]
        part.poly('graphite',cap,flip=(k<0)==fwd)
    return up


def endplate(part,mat,s,x,polygon,thickness=.011,vmax=None):
    """Sandwich panel with a wrapped outer edge, a second skin and a carbon lip."""
    side=part.build.finish.side
    outer=[(s*x,y,z) for y,z in polygon]
    inner=[(s*(x-thickness),y,z) for y,z in polygon]
    ymin=min(q[0] for q in polygon)
    ymax=max(q[0] for q in polygon)
    zmin=min(q[1] for q in polygon)
    zmax=max(q[1] for q in polygon)
    if vmax is not None:
        zmin=zmax-vmax
    area=sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(polygon,polygon[1:]+polygon[:1]))
    flip=(area<0)!=(s<0)
    uv=[(ratio(y,ymin,ymax) if s>0 else ratio(y,ymax,ymin),ratio(z,zmin,zmax)) for y,z in polygon]
    part.poly(side('@'+mat,s),outer,flip,uv)
    part.poly(side(mat,s),inner,not flip,uv,ao=.7)
    part.grid('raw',[inner+[inner[0]],outer+[outer[0]]],flip=flip,wrap=True,smooth=False)
    if not part.build.lod:
        part.hose(side(mat,s),outer,.0029,5,closed=True)


def front_section(d,u):
    y=d.year
    # y and z of the nose of the mainplane. X from centre line to endplate.
    if d.feature('anhedral-wing'):
        start=d.tip[1]-.041
        t=sat((u-.122)/.188)
        return (d.noseY-.038*u-.11*(1-t),mix(start,.086,t)+.008*u*u)
    if d.feature('arched-front-wing'):
        start=d.tip[1]-.045
        t=smooth((u-.124)/.442)
        return (d.noseY-.028*u-.045*(1-t),mix(start,.078,t)+.012*u*u)
    if y<=1994:
        return (d.noseY-d.form.get('frontSweep',.009)*u,d.form.get('aeroDepth',.072)+.006*u*u)
    if y<=2000:
        return (d.noseY-.022*u,.083+.014*u*u)
    if y<=2008:
        centre=d.form.get('frontCentre',.098 if y>=2005 else .087)
        edge=d.form.get('frontEdge',.175 if y>=2005 else .144)
        # 2001 central exemption followed by the two valleys of the W wing.
        height=mix(centre,edge,smooth((u-.137)/.331))
        if d.feature('w-wing'):
            h=d.form.get('saddle',.046)
            height=centre+h*(1-smooth(u/.221))+(edge-centre)*smooth((u-.213)/.319)
        return (d.noseY-d.form.get('frontSweep',.046)*u,height)
    if y<=2016:
        return (d.noseY-.053*u**1.4,.09-.028*smooth((u-.21)/.39)+.052*smooth((u-.641)/.19))
    if y<=2021:
        return (d.noseY-.18*smooth(u),.111-.045*smooth((u-.11)/.34)+.031*smooth((u-.65)/.28))
    low,crest,apex,outer,sweep,_=d.form.get('wingPlan',[.117,.174,.652,.123,.178,.126])
    elev=mix(low,crest,smooth((u-.055)/(apex-.055)))
    elev=mix(elev,outer,smooth((u-apex)/(1.-apex)))
    return (d.noseY-sweep*u**1.37,elev)


def tusk(d,wing,s,half):
    """FW26. Each cheek of the short crash structure turns down into a
    continuous curved blade above the centre of the mainplane."""
    end=d.noseY
    tip,centre,hx,fh=d.tip
    x=hx+.014
    seat=front_section(d,x/half)[1]
    stations=[(tip-.337,hx-.018,centre+.057,centre+.109,.008),
              (tip-.192,hx-.006,centre-.029,centre+.097,.019),
              (tip-.084,hx+.009,centre-.042,centre+.047,.024),
              (tip-.016,x,centre-.061,centre+.026,.022),
              (tip+.069,x+.002,centre-.092,centre-.012,.019),
              (end-.233,x+.016,seat+.082,centre-.09,.019),
              (end-.173,x+.018,seat+.012,centre-.141,.017),
              (end-.124,x+.022,seat+.001,centre-.203,.016),
              (end-.061,x+.018,seat+.003,centre-.252,.013),
              (end-.042,x+.016,seat+.003,seat+.031,.011),
              (end-.039,x+.016,seat+.008,seat+.021,.009)]
    shape=[]
    for y,w,lo,hi,r in spline(stations,d.level(4,2,1)):
        shape.append([(s*(w+r*cos(a)-.009*sin(a)),y,mix(lo,hi,.5+.5*sin(a)))
                      for a in arc(d.level(14,8,6))])
    wing.grid('white',shape,flip=s>0,wrap=True)
    wing.poly('white',shape[-1][:-1],flip=s>0)
    wing.poly('white',shape[0][:-1],flip=s<0)
    wing.bulb('white',(s*(x+.02),end-.138,seat+.017),(.03,.111,.025),steps=d.level(24,12,8))


def frontwing(d):
    y=d.year
    wing=d.part('front_wing',(0,d.noseY-.097,.122))
    half=d.wingF/2-.006
    # Flaps share the outer endplate's count, except the 250 mm neutral zone.
    flap_count=d.form.get('flaps',1 if y<=1996 else 2 if y<=2005 else 3 if y<2013 else 5 if y<2019 else 4 if y<2022 else 2 if y>=2026 else 3)
    if y<1993 and d.nose in ('low','flat'):
        flap_count=1
    main_chord=.27 if y<=2000 else .229 if y<=2013 else .184 if y<2022 else .207
    gap=.118 if y<2009 else .244 if y<2022 else .109
    if d.feature('bridge-wing'):
        gap=.184
    if d.feature('anhedral-wing'):
        gap=.077
    elif 2009<=y<2022:
        # Match the leading and trailing edges on *both* neutral-zone seams.
        # In 2017 the swept planform moves the joint down and aft of centre.
        centreline=arc(d.level(16,8,4),-gap,gap)
        section(wing,[(x,*front_section(d,abs(x)/half),main_chord,
                       .038+.021*smooth(abs(x)/gap)) for x in centreline],d.form.get('centreTone','carbon'),t=.119)
    else:
        centreline=arc(d.level(16,8,4),-gap,gap) if d.feature('w-wing') or d.venturi else (-gap,0,gap)
        rise=.029 if y<1993 else .043 if y<2000 else .046 if d.venturi else .059
        if y<=1992:
            main_chord=d.form.get('chord',.252)*.975
        section(wing,[(x,*front_section(d,abs(x)/half),main_chord,rise) for x in centreline],'frontWing',t=.103)
        if d.feature('first-slot'):
            section(wing,[(x,d.noseY-main_chord+.021,front_section(d,abs(x)/half)[1]+.058,
                           .095,.026) for x in centreline],'frontWing',t=.066)
    mounts=[]
    for s in SIDES:
        f=1 if s>0 else 0
        points=samples(d.level(19,11,6))
        if d.feature('anhedral-wing'):
            points=sorted(set(points+[ratio(half*q,gap-.002,half) for q in (.122,.31)]))
        def wing_col(t,index):
            a=s*mix(gap-.002,half,t)
            pos=abs(a)/half
            at,h=front_section(d,pos)
            rise=.029 if y<1993 else .043 if y<2000 else .059 if not d.venturi else .046
            transition=smooth(t/.46)
            chord=main_chord*(1-.136*sin(t*pi)+.041*t)
            if y<=1992:
                chord=d.form.get('chord',.252)*(.975+.025*t)
            if index==0:
                return a,at,h,chord,rise
            width=.151 if flap_count==1 else .199 if flap_count==2 else .254
            flow=.097 if y<2006 else .158 if y<2019 else .123
            if d.venturi:
                flow=d.form.get('wingPlan',[.117,.174,.652,.123,.178,.126])[-1]
            flow*=.76+.215*sin(t*pi)
            if d.feature('anhedral-wing'):
                flow*=.35+.65*smooth((t-.276)/.471)
            if d.venturi:
                flow*=1.-.713*smooth((t-.674)/.32)
            if d.feature('outwash-wing'):
                flow*=(1.143-.892*smooth((t-.486)/.416))
            if d.feature('full-wing'):
                flow*=1.067+.293*t
            if y>=2009:
                flow*=.699+.301*transition
            flap_chord=width/flap_count
            cut=1 if y<2009 else .675+.325*smooth(t/.28)
            if d.venturi:
                cut=mix(1,.75,smooth((t-.695)/.304))
                if d.feature('wire-flap') and index==flap_count:
                    cut*=.037+.963*smooth((t-.135)/.181)
            if d.feature('outwash-wing'):
                cut*=1.-.26*smooth((t-.5)/.43)
            return (a,at-chord+.021-(index-1)*flap_chord*cut,h+rise+.012+(index-1)*flow/flap_count,
                    (flap_chord+.014)*cut,flow/flap_count*.893)
        columns=[wing_col(t,0) for t in points]
        shade=d.form.get('leftWing') if s<0 else d.form.get('rightWing')
        section(wing,columns,shade or d.finish.side('@frontWing',s),fwd=s<0,reverse=s<0,t=.096)
        pivot=d.part('front_flap_'+('l' if s<0 else 'r'),(s*.42,d.noseY-.412,.304),wing) if d.active else wing
        if d.active:
            mounts.append({'node':pivot.name,'axis':'x','sign':1})
        for i in range(1,flap_count+1):
            cols=[wing_col(t,i) for t in points]
            shade=d.form.get('flapTone',shade or d.finish.side('frontWing',s))
            spanning=d.paint_flap and d.art.get('paint',{}).get('spanFlaps')
            if d.paint_flap and (spanning or i==flap_count):
                shade=d.finish.side('@frontFlap',s)
            section(pivot,cols,shade,fwd=s<0,reverse=s<0,t=.066,camber=.031,detail=True,
                    band=(i,flap_count) if spanning else None)
            if d.lod==0 and i==flap_count:
                pivot.hose('raw',[(x,fy-c,h+rise) for x,fy,h,c,rise in cols],.00185,5)
        # Junction stays: endpoints lie in the two blades, never in mid-air.
        if d.lod<2:
            for t in (.02,.39,.68,.982):
                a,fy,h,ch,dh=wing_col(t,0)
                _,by,bh,chb,dhb=wing_col(t,flap_count)
                wing.rod('graphite',(a,fy-ch*.72,h+dh*.61),(a,by-chb*.41,bh+dhb*.39),
                         .006,.005,steps=6,oval=.442)
        plate=d.part('front_wing_ep_'+('r' if s>0 else 'l'),(s*half,d.noseY-.214,.145),wing)
        start,z=front_section(d,1)
        end=wing_col(1,flap_count)
        rear=end[1]-end[3]-.021
        bottom=max(.043,z-.106)
        top=end[2]+end[4]+.026
        if d.venturi:
            top=max(d.form.get('plateTop',.303),top)
        if d.active:
            top=.267
        poly=[(start+.009,bottom+.025),(start-.008,bottom),(rear-.034,bottom-.002),
              (rear-.061,bottom+.031),(rear-.054,top-.084),(rear+.008,top-.009),
              (rear+.047,top),(start-.094,top-.022),(start-.046,top-.056),(start+.011,z+.011)]
        if d.venturi:
            # The rolling corner exposes a broad, curved cheek in profile.
            poly=[(start+.005,bottom+.019),(start-.011,bottom),
                  (rear-.027,bottom),(rear-.054,bottom+.023),
                  (rear-.061,top-.094),(rear-.045,top-.049),
                  (rear-.021,top-.022),(rear+.028,top-.004),(rear+.063,top)]
            for t in samples(d.level(11,7,3))[1:]:
                poly.append((mix(rear+.063,start+.005,sin(.5*pi*t)),
                             mix(top,z-.013,1.-cos(.5*pi*t))))
        if y<=1993 or 'plateTip' in d.form:
            front_dz=d.form.get('plateTip',.076 if y<1991 else .126)
            poly=[(start+.009,bottom+.009),(start,bottom),(rear-.034,bottom-.002),
                  (rear-.046,bottom+.025),(rear-.026,top-.026),(rear-.006,top-.009),
                  (rear+.047,top),(start-.126,front_dz+.059),(start-.038,front_dz+.02),(start+.011,front_dz)]
        endplate(plate,'frontEnd',s,half+.006,poly)
        if d.venturi and not d.active:
            # Return the foremost section around the endplate as a curved
            # channel. The outboard lip is tied to both the skirt and shoe.
            lip=[]
            for a in arc(d.level(13,7,4),0,pi/2):
                x1=half-.108+.105*sin(a)
                lead,h=front_section(d,x1/half)
                dy=.027*(1.-cos(a))
                dz=.083*(1.-cos(a))
                lip.append([(s*x1,lead-dy-r,h+dz+.049*r/main_chord)
                            for r in (.005,.05,.106,.161,.2)])
            plate.grid('frontWing',lip,flip=s>0)
            plate.grid('raw',[[(x1-s*.0025,y1,z1-.003) for x1,y1,z1 in l] for l in lip],flip=s<0)
            plate.hose('frontWing',[l[0] for l in lip],.0023,6)
            if not d.lod:
                pts=[(s*(half+.003),start-.028,z+.017),(s*(half+.008),start-.124,z+.041),
                     (s*(half+.008),rear-.009,z+.061)]
                plate.hose('carbon',pts,.0056,steps=6)
        shoe=[(start+.016,bottom+.001),(rear-.049,bottom+.001),(rear-.087,bottom+.028),(rear-.071,bottom+.032),
              (rear-.041,bottom+.008),(start+.016,bottom+.008)]
        plate.slab('carbon',[(s*(half-.042),v,q) for v,q in shoe],(s*.05,0,0),flip=s>0)
        if 2001<=y<=2018 and d.lod<2:
            # Cascades and the outwash vanes of the pre-2019 wings.
            cascades=1 if y<=2005 else 2 if y<2012 else 3
            for k in range(cascades):
                xx=half-(.125 if y<2008 else .196)+.014*k
                wings=[(s*mix(xx,half,t),start-.035-.033*k-.029*t,z+.068+.035*k+.018*t,
                        .134-.013*k,.035+.012*t) for t in samples(d.level(7,4,2))]
                section(plate,wings,'frontEnd' if k==0 else 'carbon',t=.058,fwd=s<0,detail=True)
                # Elbow at each end. Land the inboard one on the real mainplane
                # and the outboard one on the top return of the endplate.
                for j,q in ((0,.432),(-1,.659)):
                    x1,lead,height,ch,dh=wings[j]
                    edge=lead-q*ch
                    z1=height+dh*q-.034*ch
                    if j==0:
                        foot=wing_col(ratio(xx,gap-.002,half),0)
                        z0=foot[2]+foot[4]*.341-foot[3]*.023
                        a=(x1,foot[1]-.341*foot[3],z0)
                        b=(x1,edge,z1)
                        plate.rod('carbon',a,b,.0075,.0058,hint=(1,0,0),steps=7,oval=2.46)
                    else:
                        shoe=min(z+.014,z1-.017)
                        span=[(x1-s*.006,edge+.013,shoe),(x1-s*.006,edge-.029,shoe),
                              (x1-s*.006,edge-.016,z1+.004),(x1-s*.006,edge+.014,z1-.005)]
                        plate.slab('carbon',span,(s*.006,0,0),flip=s>0)
            if y>=2010:
                for k in range(3):
                    a=half-.046-k*.037
                    panel=[(s*(a+(.028 if j>1 else 0)),fy,h) for j,(fy,h) in
                           enumerate(((start-.18,z-.011),(start-.14,z+.053),(rear,top-.031),(rear-.016,bottom+.041)))]
                    plate.slab('carbon',panel,(s*.005,0,0),flip=s<0)
        if d.active:
            # New endplate devices and top lip.
            section(plate,[(s*(half-.026),start-.014,.213,.194,.036),
                           (s*(half-.125),start-.006,.245,.176,.015)],'frontEnd',fwd=s>0,detail=True)
        if not d.lod:
            for fy,h in ((start-.073,z+.012),(rear+.026,top-.04),(rear+.016,bottom+.021)):
                plate.rod('alloy',(s*(half+.003),fy,h),(s*(half+.008),fy,h),.0042,steps=8)
    if mounts:
        d.mounts['front']=mounts
    # Pylons from the nose's underside to the load-bearing centre section.
    tip,centre,hx,fh=d.tip
    split=d.form.get('split',.322 if d.feature('walrus') else .09 if d.nose!='narrow' else .056)
    for s in SIDES:
        base=front_section(d,split/half)[1]+.014
        foot=d.noseY-.154
        crown=tip-.073
        if d.feature('anhedral-wing','arched-front-wing'):
            continue
        if d.venturi and not d.active:
            # Nose on plane one or on the second blade over a continuous
            # first slot. A rounded foot fillets the nose into the wing.
            opening=d.feature('first-slot')
            foot=d.noseY-(.232 if opening else .111)
            w=hx*.651
            root=front_section(d,w/half)[1]+(.068 if opening else .015)
            x1=s*(w-.004)
            web=[(x1,foot+.028,root-.006),(x1,foot-.047,root+.016),
                 (x1,tip-.179,centre+.046),(x1,tip-.054,centre-.014)]
            wing.slab(d.form.get('pylonTone','carbon'),web,(s*.014,0,0),flip=s>0)
            if opening:
                wing.rod('graphite',(x1,d.noseY-.162,root-.041),(x1,foot,root+.014),
                         .0046,steps=6)
            continue
        if d.feature('walrus'):
            tusk(d,wing,s,half)
        elif d.feature('single-front-pylon','single-pylon'):
            if s>0:
                profile=[(-.013,foot+.058,base),(-.013,foot-.127,base+.029),
                         (-.014,crown-.177,centre+.008),(-.013,crown+.04,centre-.031)]
                wing.slab(d.form.get('pylonTone','nose'),profile,(.026,0,0),flip=True)
        elif centre-fh>base+.012 or d.feature('twin-front-pylons') or 'pylonX' in d.form:
            xi=d.form.get('pylonX',min(hx*.679,split))
            sole=s*(d.form.get('pylonFoot',.213) if d.feature('splayed-front-pylons') else xi)
            base=front_section(d,abs(sole)/half)[1]+.014
            profile=[(sole,foot+.061,base-.016),(sole,foot-.129,base+.012),
                     (s*xi,crown-.109,centre-.024),(s*xi,crown+.04,centre-.036)]
            if 'pylonX' in d.form:
                # The narrow, projecting tip is between the pylons. Pick up
                # the wide section behind it using the actual underside.
                st=d.guide['nose']
                span=.169 if d.nose in ('thumb','finger') else .073
                head=min(tip-d.form.get('pylonSetback',span),d.noseY-.045)
                def mount(y1):
                    i=next((i for i in range(len(st)-1) if st[i+1][0]>y1),len(st)-2)
                    t=ratio(y1,st[i][0],st[i+1][0])
                    width,lo,hi,k=(mix(a,b,t) for a,b in zip(st[i][1:],st[i+1][1:]))
                    px=min(xi,width*.912)
                    lower=1.-(1.-(px/width)**(2/k))**(.5*k)
                    return (s*px,y1,lo+.5*(hi-lo)*lower+.021)
                profile=[(sole,foot+.075,base-.018),(sole,foot-.048,base+.019),
                         mount(head-.172),mount(head)]
            if d.form.get('pylonBow'):
                curved=[]
                for a,b in ((1,2),(3,0)):
                    for t in samples(d.level(9,6,3)):
                        x,y1,z1=(mix(q,r,t) for q,r in zip(profile[a],profile[b]))
                        curved.append((x,y1+d.form['pylonBow']*sin(t*pi),z1))
                profile=curved
            shade=d.form.get('pylonTone','carbon' if y>=2014 else 'nose')
            thickness=(s*d.form.get('pylonW',.016),0,0)
            if d.feature('slotted-pylons'):
                # The McLaren pylons channel air through two slim slots.
                a,b,c,e=profile if len(profile)==4 else (
                    profile[0],profile[len(profile)//2-1],profile[len(profile)//2],profile[-1])
                for t0,t1 in ((0,.259),(.369,.594),(.724,1.)):
                    blade=[]
                    for t,idx in ((t0,0),(t0,1),(t1,1),(t1,0)):
                        m,n=(a,e) if idx==0 else (b,c)
                        blade.append(tuple(mix(i,j,t) for i,j in zip(m,n)))
                    wing.slab(shade,blade,thickness,flip=s>0)
            elif d.art.get('paint',{}).get('pylon'):
                # The overhanging horns predate the shark fin. Reuse its two UV islands.
                clear=[(x+thickness[0],y1,z1) for x,y1,z1 in profile]
                ymin,ymax=min(a[1] for a in profile),max(a[1] for a in profile)
                zmin,zmax=min(a[2] for a in profile),max(a[2] for a in profile)
                uv=[(ratio(a,ymin,ymax) if s>0 else ratio(a,ymax,ymin),
                     ratio(b,zmin,zmax)) for _,a,b in profile]
                wing.poly(d.finish.side('@fin',s),clear,s>0,uv)
                wing.poly(shade,profile,s<0)
                wing.grid(shade,[profile+[profile[0]],clear+[clear[0]]],
                          flip=s>0,wrap=True,smooth=False)
            else:
                wing.slab(shade,profile,thickness,flip=s>0)
        if d.feature('cape'):
            # The cape starts at the narrow tip and sweeps aft under the
            # suspension. Its two tunnels remain open to the rear.
            span=[]
            for u in samples(d.level(20,11,6)):
                x=mix(.022,d.form.get('capeWidth',.239),u)
                y1=tip-.105-.394*u**1.76
                z1=centre-fh-.008+.028*u+.037*u**5
                span.append((s*x,y1,z1,.632-.27*u*u,.049-.012*u))
            section(wing,span,'weave',t=.034,camber=.019,fwd=s<0)
            for j in (0,-1):
                x,y1,z1,ch,r=span[j]
                if j==0:
                    wing.slab('carbon',[(x,y1+.004,z1),(x,y1-.236,z1+.006),
                              (x,y1-.271,z1+.123),(x,y1-.036,z1+.067)],(s*.009,0,0),flip=s>0)
                else:
                    wing.slab('carbon',[(x,y1,z1-.004),(x,y1-.052,z1+.019),
                              (x,y1-ch,z1+r+.045),(x,y1-ch,z1+r-.003)],(s*.006,0,0),flip=s<0)
        if d.feature('bridge-wing'):
            # The freestanding bridge clears the rounded nose and meets the
            # shoulder at the outboard cascade, well above the mainplane.
            z=centre+fh+d.form.get('bridgeRise',.072)
            wingtop=front_section(d,1)[1]+.117
            pts=[(s*half*t,tip-.008+.111*t**1.4,mix(z,wingtop,smooth((t-.186)/.785)),
                  .098+.031*t,.027+.031*t) for t in samples(d.level(18,9,5))]
            section(wing,pts,d.form.get('bridgeTone','frontWing'),fwd=s<0)
            wing.rod('carbon',(s*half,pts[-1][1]-.063,wingtop-.119),
                     (s*half,pts[-1][1]-.063,wingtop+.017),.014,oval=.442,hint=(1,0,0))
        if d.feature('tip-canards'):
            at=tip-.257
            section(wing,[(s*(hx-.007),at,centre+.054,.128,.021),
                          (s*(hx+.107),at-.047,centre+.076,.089,.028),
                          (s*(hx+.142),at-.07,centre+.088,.062,.047)],
                    d.form.get('canardTone','nose'),fwd=s<0,detail=True)
        if d.feature('central-apron'):
            section(wing,[(s*.032,tip-.162,base+.058,.129,.024),
                          (s*.137,tip-.143,base+.087,.124,.031),
                          (s*.217,tip-.161,base+.128,.092,.043)],
                    'base',fwd=s<0,detail=True)
    if d.nose=='twin' and not d.feature('walrus'):
        for s in SIDES:
            wing.rod('nose',(s*.097,tip-.323,.292),(s*.143,tip-.004,.183),.089,.045,steps=22)
    if d.feature('chin-wing'):
        section(wing,[(x,d.noseY+.071,.059+.045*(abs(x)/.306)**3,.105,.032)
                 for x in arc(d.level(16,10,6),-.306,.306)],'carbon',t=.086)
        for s in SIDES:
            y0,h0=front_section(d,.294/half)
            x=s*.291
            wing.slab('carbon',[(x,d.noseY+.058,.104),(x,d.noseY-.026,.121),
                                (x,y0-.082,h0+.01),(x,y0-.016,h0+.012)],
                      (s*.011,0,0),flip=s>0)
            if not d.lod:
                wing.rod('red',(x-.003,d.noseY+.007,.136),(x+.013,d.noseY+.007,.136),
                         .005,steps=10)
    if y>=2010:
        wing.box('raw',(0,d.noseY-.249,.107),(.111,.129,.054),.012)


def rearwing(d):
    y=d.year
    wing=d.part('Rear wing • mainplane')
    span=d.wingR*.5
    rear=d.tailY+.021
    chord=d.form.get('rearChord',.405 if y<=1992 else .366 if y<=1997 else .344 if y<2017 else .382)
    leading=rear+chord
    top=d.topR-.019
    sweep=.029 if y<2017 else .046
    rise=.178 if y<=1997 else .189 if y<2017 else .169
    main_height=top-rise
    curve=d.venturi
    n=d.level(32,16,8)
    # Centre dip on the modern spoon wings; blade intersections use the same deformation.
    def col(x,leaf):
        u=abs(x)/span
        spoon=d.form.get('spoon',.036 if d.active else .053)
        dz=spoon*u**2 if curve else .024*u**2 if y>=2017 else 0.
        if curve:
            dz+=.029*smooth((u-.823)/.147)-spoon*.33
        fy=leading-sweep*(1-u*u)
        if leaf==0:
            return (x,fy,main_height+dz,.204 if y>=2017 else .186 if y>1992 else .553*chord,.058)
        offset=.191 if y>=2017 else .17 if y>1992 else .514*chord
        return (x,fy-offset,main_height+dz+.078,chord-offset+.013,rise-.078)
    half=span-(.026 if curve else .009)
    cols=[half*(2*x-1) for x in samples(n)]
    section(wing,[col(x,0) for x in cols],'@rearWing','rearWing',t=.126)
    hinge=col(0,1)
    flap=d.part('rear_flap',(0,hinge[1]-hinge[3]*.71,top-.028)) if d.drs else wing
    if d.drs:
        d.mounts['rear']={'node':flap.name,'axis':'x','sign':1,'chordM':round((hinge[3]**2+hinge[4]**2)**.5,4)}
    section(flap,[col(x,1) for x in cols],'@flap','@flapRear',t=.089)
    if not d.lod:
        flap.hose('carbon',[(x,col(x,1)[1]-col(x,1)[3],col(x,1)[2]+col(x,1)[4]) for x in cols],.0025,5)
    if y<=2000:
        for i in range(2 if y<=1994 else 1):
            secondary=[(x,leading-.019,.625+i*.062,.217,.066) for x in (-half,0,half)]
            section(wing,secondary,'rearWing','@rearLogo',t=.075)
    if y<=2013:
        section(wing,[(x,leading-.034,.462+.055*(abs(x)/half)**2,.177,.047)
                     for x in cols],'carbon',t=.12,detail=True)
    if 2022<=y<=2025:
        for k in range(d.form.get('wingBeam',2)):
            # Meet the swept-in bottom half of the rear cheek. The span of
            # each beam follows its height, not the width of the main wing.
            z=.391+.069*k
            path=[]
            for u in samples(n):
                pct=abs(2*u-1.)
                height=z+.038*pct**2+.031*pct**6
                width=span-.183*(1.-smooth((height-.381)/.362))-.016
                path.append((width*(2*u-1),leading+.022-.071*k+.015*pct,
                             height,.165-.043*k,.06-.012*k))
            section(wing,path,'carbon',t=.12,detail=True)
    for s in SIDES:
        tipX=span-.002
        # Curled upper corners and waisted pylons of the 2022 rules.
        bottom=.267 if y<2017 else .291
        cap=top+(d.form.get('spoon',.036 if d.active else .053)*.67+.059 if curve else .045)
        heel=rear+(.06 if curve else .097)
        pts=[(heel,bottom+.024),(leading+.057,bottom),(leading+.057,bottom+.073),
             (leading-.022,.536),(leading+.021,cap-.098),(leading+.018,cap-.044),
             (leading-.032,cap),(rear+.018,cap),(rear-.019,cap-.029),(rear-.019,cap-.169),
             (rear+.035,.556)]
        if y<=1994 or 'plateHeel' in d.form:
            bottom=d.form.get('plateHeel',.338)
            dy=d.form.get('flange',.982)
            pts=[(rear+.014,bottom),(leading+.033,bottom),(leading+.044,bottom+.021),
                 (leading+.033,.531),(leading+.033*dy,cap-.021),(leading+.002,cap),
                 (rear+.007,cap),(rear-.016,cap-.015),(rear-.016,.632),(rear-.009,bottom+.023)]
        if d.feature('low-plates'):
            # The RB5 extends its plates to the diffuser floor inboard of the tyre.
            pts=[(rear+.067,.071),(leading+.112,.071),(leading+.167,.156),
                 (leading+.163,.319),(leading+.042,.433),(leading+.011,.628),
                 (leading+.022,cap-.016),(leading+.012,cap),(rear-.001,cap),
                 (rear-.021,cap-.034),(rear-.016,.613),(rear+.048,.521)]
        if y>=2017:
            pts[0]=(heel+.052,bottom+.049)
            pts[1]=(leading+.095,bottom)
            pts[2]=(leading+.102,bottom+.087)
        if curve:
            # Taper the width and move the lower half inboard ahead of the tyre.
            e=d.part('Rear wing • cheek '+('L' if s<0 else 'R'))
            rows=[]
            for k in samples(d.level(17,11,5)):
                z=mix(.349,cap,k)
                u=smooth((z-.401)/.362)
                x=s*(tipX-.176*(1-u)-.016*max(0,(k-.856)/.144)**2)
                fore=leading+(.061 if not d.active else .023)*(1-u)-.063*k**7
                aft=rear+.138*(1-u)+.024*k**4
                rows.append([(x-s*.021*(2*t-1)**2,mix(aft,fore,t),z+.003*t) for t in samples(d.level(8,5,3))])
            e.grid(d.finish.side('@rearEnd',s),rows,flip=s<0,uv=lambda v,u,t:(u if s>0 else 1-u,t))
            inside=[[(x-s*.013,fy,h) for x,fy,h in row] for row in rows]
            e.grid('rearEnd',inside,flip=s>0)
            for i in (0,-1):
                e.grid('carbon',[rows[i],inside[i]],flip=(i==0)==(s<0))
                e.grid('carbon',[[a[i],b[i]] for a,b in zip(rows,inside)],flip=(i==0)==(s>0))
            # Rounded upturn from the mainplane into the cheek.
            transition=[]
            rad=d.form.get('wingTipCurve',.097)
            for a in arc(d.level(16,9,5),0,pi/2):
                x=s*(span-rad-.016+rad*sin(a))
                _,fy,h,c,rise=col(x,0)
                z=h+rad*(1-cos(a))*.853
                transition.append([(x,fy-.02*sin(a)-t*.186,z+rise*t-.023*sin(pi*t)) for t in samples(8)])
            e.grid('rearWing',transition,flip=s>0)
            e.grid('carbon',[[(x-.0021*s,yy,zz-.0045) for x,yy,zz in row] for row in transition],flip=s<0)
            e.hose('rearWing',[row[0] for row in transition],.0033,steps=6)
            e.hose('raw',[row[-1] for row in transition],.0024,steps=6)
            e.hose('raw',[r[0] for r in rows],.005,6)
            e.box('brake',(s*(span-.018),rear+.02,top-.002),(.016,.017,.117),.004)
        else:
            endplate(wing,'rearEnd',s,tipX,pts,.014)
            if y>=2001 and d.lod<2:
                for j in range(4 if y<=2018 else 1):
                    z=cap-.058-.022*j
                    wing.rod('matte',(s*(tipX+.0015),leading-.133,z-.013),
                             (s*(tipX+.0015),leading+.009,z),.0032,steps=6)
            if y>=2017:
                for j in range(4):
                    begin=leading-.161+j*.036
                    yz=[(begin,.529),(begin+.023,.522),(begin+.117,.31),(begin+.101,.318)]
                    wing.slab('raw',[(s*tipX,a,b) for a,b in yz],(s*.010,0,0),flip=s>0)
                if y>=2019:
                    wing.box('brake',(s*tipX,rear-.024,cap-.116),(.014,.02,.121),.005)
        # Goose-neck supports are fastened to the gearbox, with space for the exhaust.
        single=d.form.get('wingMount')=='single'
        x=0 if single else s*(.096 if d.year>=2014 else .066)
        path=[(x,leading+.169,.331),(x,leading+.029,.475),
              (x,leading-.034,main_height-.041),(x,leading-.093,main_height+.036)]
        if y<=1994:
            path=[(x,leading-.111,.349),(x,leading-.126,.465),
                  (x,leading-.139,main_height-.042),(x,leading-.136,main_height+.046)]
        if s>0 or not single:
            if single:
                # The single swan-neck curves over the exhaust to reach the
                # suction side of the mainplane.
                path=[(0,leading+.262,.417),(0,leading+.116,.55),
                      (0,leading+.04,main_height-.035),(0,leading+.012,main_height+.048),
                      (0,leading-.077,main_height+.054),(0,leading-.116,main_height+.019)]
                path=spline([(t,*q) for t,q in enumerate(path)],d.level(5,3,1))
                path=[q[1:] for q in path]
            wing.hose('carbon',path,.034 if single else .024,steps=d.level(14,8,5),oval=.51)
        if not d.lod and not curve:
            for j in range(5):
                wing.rod('brushed',(s*(tipX-.004),leading-.024-j*.059,cap-.026),
                         (s*(tipX+.003),leading-.024-j*.059,cap-.026),.0036,steps=7)
    if d.drs:
        wing.box('carbon',(0,leading-.059,main_height+.077),(.057,.147,.072),.019)
        wing.rod('chrome',(0,leading-.094,main_height+.081),(0,rear+.049,top+.011),.008,steps=10)
        flap.box('graphite',(0,rear+.051,top+.005),(.027,.037,.036),.007)


def tower(d,p,s):
    """Monaco '97 and Imola '98. Single curved blades or the two-leg
    Sauber mount carry short inverted foils high above the side intakes."""
    at=d.podY-d.form.get('towerBack',.291)
    span=d.form.get('towerSpan',.24)
    centre=d.form.get('towerX',d.podHalf-.116)
    height=d.form.get('towerH',.99)
    profile=d.form.get('towerTone','pod')
    post=d.form.get('towerPost',profile)
    end=d.form.get('towerTip',profile)
    chord=d.form.get('towerChord',.19)
    base=d.podTop-.092
    double=d.form.get('towerLegs',1)==2
    for k in ((-1,1) if double else (1,)):
        tower=[]
        for u in samples(d.level(14,9,4)):
            edge=(span*.443*k if double else span*.408)*(.85+.15*u)
            x=centre+edge-.038*(1-u)**1.37
            y=at+.08*(1-u)-.015*sin(pi*u)
            z=mix(base,height+.031,u)
            width=(.035 if double else .08)+(.025 if double else .071)*u**6+.017*(1-u)**2
            thick=.013 if double else .018
            tower.append([(s*(x+thick*.5*sin(a)),y+width*.5*cos(a),z) for a in arc(d.level(12,8,4))])
        p.grid(post,tower,flip=s>0,wrap=True)
        p.poly(post,tower[-1][:-1],flip=s>0)
    edges=[centre+span*(t-.5) for t in samples(d.level(9,6,3))]
    section(p,[(s*x,at+.5*chord,height-.023+.009*((x-centre)/span)**2,
                chord,.061-.006*abs((x-centre)/span)) for x in edges],profile,fwd=s<0)
    for x in (edges[0],edges[-1]):
        p.box(end,(s*x,at,height+.007),(.009,chord+.016,.093),.004)
        if not d.lod:
            p.rod('alloy',(s*(x-.006),at-.02,height),(s*(x+.006),at-.02,height),.003,steps=6)


def flipup(d,p,s):
    """Swept shelf rising from the outer corner of each sidepod ahead of
    the rear tyre. The root follows the shrinking waist of the pod."""
    stations=d.podStations
    def boundary(y):
        i=next((k for k,st in enumerate(stations[1:]) if st[0]>=y),len(stations)-2)
        a,b=stations[i:i+2]
        t=ratio(y,a[0],b[0])
        return mix(a[1],b[1],t),mix(a[3],b[3],t)
    start=d.form.get('flickStart',1.012 if d.year<2005 else 1.142)
    end=d.form.get('flickEnd',.384)
    high=d.form.get('flickHeight',.47 if d.year<=2004 else .542)
    coat=d.form.get('flickTone','deck')
    outer=d.form.get('flickOuter',.698)
    sheets=[]
    for u in samples(d.level(16,8,4)):
        y=mix(start,end,u)
        beam,z=boundary(y)
        x=beam-.069
        h=mix(z-.026,high,u**2.057)
        tip=mix(beam-.014,outer,smooth(u*1.6))
        sheets.append([(s*x1,y,z1) for x1,z1 in (
            (x,h-.045),(mix(x,tip,.21),h-.022),(mix(x,tip,.68),h-.011),(tip,h),
            (tip-.001,h-.009),(mix(x,tip,.746),h-.023),(mix(x,tip,.231),h-.035),(x,h-.054))])
    p.grid(coat,[r[:4] for r in sheets],flip=s>0)
    p.grid('weave',[r[3:]+[r[0]] for r in sheets],flip=s>0,tile=(4,4))
    for j in (0,-1):
        p.poly(coat,sheets[j],flip=(j==0)==(s<0))
    p.hose(coat,[r[3] for r in sheets],.0035,6)
    # Stays to the tray and to the outer winglet.
    u=int(len(sheets)*.61)
    t=sheets[u][2]
    p.rod('carbon',(t[0],t[1],d.floorZ+.043),t,.024,steps=8,oval=.209,hint=(1,0,0))
    if d.year>=2004 and d.lod<2:
        outer=[r[3] for r in sheets[u:]]
        pts=[(x,y,z+.09*v*v) for (x,y,z),v in zip(outer,samples(len(outer)-1))]
        p.grid(coat,[[a,b] for a,b in zip(outer[1:],pts[1:])],flip=s<0)
        p.hose(coat,pts,.0037,6)


def turning_vanes(d,p,s):
    """Compound sidepod shields and forward turning vanes in the V8 period."""
    paint=d.finish.side(d.form.get('fenceTone','deck'),s)
    if d.feature('shoulder-fence'):
        start,offset,lift,fold=d.form.get('shoulderFence',[.05,.05,.083,.115])
        outer=d.podHalf+offset
        top=d.podTop+lift
        fy=d.podY+start
        # Roll in at the top to aim the air over the shoulder. The inner
        # return terminates in the leading edge of each radiator.
        guide=spline([(0.,outer-.116,-.206,.062,.157),(.14,outer-.055,-.101,.125,.186),
                  (.35,outer-.027,-.033,top*.574,.191),(.693,outer,.01,top-.088,.147),
                  (.84,outer-.014,.019,top-.009,.077),(.915,outer-.052,.021,top,.068),
                  (1.,outer-fold-.084,.019,top-.027,.074)],d.level(5,3,1))
        rows=[]
        for u,w,y,h,c in guide:
            row=[(s*(w+.006*cos(a)),fy+y-c*(1-sin(a))*.5,h+.006*sin(a)*u*u) for a in arc(d.level(14,8,4))]
            rows.append(row)
        p.grid(paint,rows,flip=s<0,wrap=True)
        p.poly('carbon',rows[0][:-1],flip=s>0)
        p.poly(paint,rows[-1][:-1],flip=s<0)
        p.rod('carbon',rows[-1][0],(s*(outer-fold-.093),d.podY-.119,d.podTop-.018),
              .013,.017,steps=d.level(9,6,4),oval=.366)
        if not d.lod:
            p.rod('carbon',rows[len(rows)//2][0],(s*(outer-.206),d.podY-.272,d.podTop-.146),
                  .009,.013,steps=6,oval=.41)
    if d.feature('airbox-fins'):
        x=d.form.get('rollWidth',.079)
        fy=d.backY-.096
        z=d.backbone-.046
        section(p,[(s*x*.716,fy,z,.138,.019),(s*(x+.066),fy-.024,z-.003,.121,.025),
            (s*(x+.164),fy-.067,z+.004,.061,.031)],d.form.get('finTone','cover'),fwd=s<0,detail=True)
    if d.feature('leading-strakes','axle-vanes') and d.lod<2:
        pad=d.wb-.107
        for j in range(2 if d.feature('leading-strakes') else 1):
            skin=[]
            for u in samples(d.level(9,5,3)):
                y=pad-.423*u
                x=.174+.049*j+.142*u**1.521
                bottom=.081+.014*j+.009*sin(u*pi)
                h=.239+.076*(1-u)**3-.084*u
                skin.append([(s*x,y,bottom),(s*(x+.004),y,bottom+h*.413),(s*(x-.036),y,bottom+h)])
            p.grid('weave',skin,flip=s<0)
            p.grid('raw',[[(x+s*.004,y,z) for x,y,z in row] for row in skin],flip=s>0)
            p.hose('carbon',[row[0] for row in skin],.0034,steps=6)
            a=skin[1][-1]
            p.rod('carbon',a,(s*.133,a[1]+.065,.375),.008,.012,steps=7)


def impact_fairings(d,p,s):
    """2017–21 side impact foils. The two support heights determine the
    available radiator opening. The turning vanes descend to the floor edge."""
    raised=d.feature('high-side-inlets')
    split=d.feature('split-side-inlets')
    start,out,rise,fold=d.form.get('shoulderFence',[.09,.025,.059,.173])
    outer=d.podHalf+out
    top=d.podTop+rise
    fy=d.podY+start
    coat=d.finish.side(d.form.get('fenceTone','deck'),s)
    rail=d.finish.side(d.form.get('railTone',coat),s)
    # SF70H pioneered this exposed, low impact spar in front of the inlet.
    # On a conventional car the shoulder foil itself carries the spar.
    if raised or split:
        z=d.form.get('sparZ',d.podTop-(.19 if raised else .112))
        ends=[]
        for u in samples(d.level(16,8,4)):
            ends.append((s*mix(.199,outer-.023,u),fy-.124*u*u,
                         z+.034*u-.017*u*u,.204-.048*u,.023+.031*u))
        section(p,ends,rail,under='raw',t=.21,camber=.032,fwd=s<0)
        if d.feature('rad-bridge'):
            # The free-standing front loop leaves an air gap above the inlet.
            span=[(s*mix(.215,outer-.008,u),fy-.111*u*u,
                  top-.019-.049*u**3,.141-.052*u,.006+.016*u)
                  for u in samples(d.level(16,9,4))]
            section(p,span,rail,under=rail,t=.154,fwd=s<0)
        elif split:
            section(p,[(s*.22,fy-.015,top-.006,.138,.016),(s*.395,fy-.033,top,.123,.009),
                       (s*outer,fy-.092,top-.033,.102,.008)],coat,fwd=s<0)
    # Each turning vane is a swept, closed airfoil, including a bent knee and
    # a tapered return over the shoulder. The inner rail reaches the monocoque.
    count=d.form.get('vanes',2 if d.year<2019 else 4)
    for k in range(min(count,d.level(6,4,1))):
        x=outer-.0215*k
        h=top-.039*k
        y=fy-.11-.048*k
        vane=coat if k==0 else d.form.get('vaneTone','carbon')
        w=.024 if d.feature('rad-bridge') and k==0 else .009 if not k else .005
        rake=.036 if d.year<2019 else .111
        def move(u):
            root=.119*(1.-u)**4
            bend=smooth((u-.846)/.154)
            chord=(.156 if k==0 else .095)-.049*u
            if not k:chord+=start*.263
            return (x-root-(fold if not k else .077)*bend**1.67,
                    y-rake*(1-u)-.149*(1-u)**3+.033*bend,
                    mix(d.floorZ+.013,h,u)-.059*bend**1.46,chord)
        span=[]
        for u in samples(d.level(24,14,7)):
            cx,cy,cz,c=move(u)
            pre=move(max(0,u-.022))
            post=move(min(1,u+.022))
            ex=post[2]-pre[2]
            ez=pre[0]-post[0]
            norm=max(.00001,sqrt(ex**2+ez**2))
            row=[]
            for a in arc(d.level(14,8,5)):
                v=.5+.5*sin(a)
                distance=(w*cos(a)*(.674+.326*v)+.013*sin(pi*v))/norm
                row.append((s*(cx+ex*distance),cy-c*(1.-v),cz+ez*distance))
            span.append(row)
        p.grid(vane,span,flip=s<0,wrap=True)
        p.poly('raw',span[0][:-1],flip=s>0)
        p.poly(vane,span[-1][:-1],flip=s<0)
        a,b,c,ch=move(.984)
        p.rod(vane,(s*a,b-.024,c),(s*(a-.087),d.podY-.146-.013*k,d.podTop-.018),
              .012,.01,steps=6,hint=(0,1,0),oval=.41)
        if k==0:
            a,b,c,ch=move(1.)
            if not d.feature('rad-bridge'):
                section(p,[(s*.226,fy+.01,top-.016,.115,.008),
                            (s*mix(.22,a,.53),fy-.036,top-.009,.099,.009),
                            (s*a,b,c,.081,.013)],coat,under=coat,t=.168,camber=.018,fwd=s<0)
            x1,y1,z1,ch=move(.336)
            p.rod('carbon',(s*x1,y1-.076,z1),(s*(d.podHalf-.21),d.podY-.29,z1+.125),
                  .014,.019,steps=7,hint=(0,1,0),oval=.32)
    if not d.lod:
        # Anchor the toe to the stepped floor, with outboard channels.
        n=5 if d.year>=2019 else 3
        for j in range(n):
            x=outer-.202+.042*j
            y=fy-.157-.043*j
            section(p,[(s*(x-.018),y,.065,.331,.029),(s*(x+.021),y-.029,.068,.317,.044)],
                    'carbon',t=.057,detail=True,fwd=s<0)


def flow_devices(d):
    p=d.part('Aero • flow conditioners')
    y=d.year
    for s in SIDES:
        if d.barge:
            start=d.podY+d.form.get('bargeStart',.052)
            end=d.wb-d.form.get('bargeEnd',.436)
            width=d.podHalf
            length=end-start
            if length>.17:
                vanes=1 if y<2002 else 2 if y<2017 else d.level(6,4,2)
                for k in range(vanes):
                    rows=[]
                    for u in samples(d.level(10,6,3)):
                        pos=start+u*length*(1.-k*.064)-k*.036
                        x=s*(mix(width-d.form.get('bargeOut',.029),.239+.028*k,u**.836)-k*.028)
                        h=d.form.get('bargeHeight',.473 if y<1998 else .569 if y<2009 else .343 if y<2017 else .477)
                        h=(h-.029*k)*(1.-d.form.get('bargeDrop',.213 if y<=2001 else .529)*u*u)+.008*cos(u*3*pi)
                        rows.append([(x,pos,d.floorZ+.043),(x+s*.009,pos,mix(d.floorZ+.043,h,.67)),
                                     (x+s*.023,pos,h)])
                    # The inner skin has to sit behind the sponsors. Two coincident
                    # grids flicker in WebGL and leave dark lines in path tracing.
                    inside=[[(x-s*.0051,y,z) for x,y,z in row] for row in rows]
                    if y<=2001 or (k==0 and ('sill' in d.art.get('paint',{}) or d.form.get('paintBarge'))):
                        p.grid(d.finish.side('@sill',s),rows,flip=s>0,
                               uv=lambda p,u,v:(v if s>0 else 1-v,.67 if abs(u-.5)<.01 else u))
                    else:
                        p.grid('weave',rows,flip=s>0,tile=(3,2))
                    p.grid('raw',inside,flip=s<0)
                    for j in (0,-1):
                        p.grid('raw',[inside[j],rows[j]],flip=(j==0)==(s<0))
                    p.hose('carbon',[r[-1] for r in rows],.0055,steps=6)
                    if k==0 and d.lod<2:
                        p.hose('raw',[r[0] for r in rows],.006,steps=6)
                        for j in (0,-1):
                            a=rows[j][1]
                            p.rod('carbon',a,(s*.207,a[1]-.031,a[2]),.009,.013,steps=6)
            if 2017<=y<=2021:
                impact_fairings(d,p,s)
        if d.feature('pod-winglets') or 2002<=y<=2008:
            h=d.form.get('winglet',.581 if y>=2000 else .527)
            colour=d.finish.side(d.form.get('wingletTone','pod'),s)
            panel=d.form.get('wingletPlate',colour)
            span=d.form.get('wingletSpan',.227 if y<1999 else .22 if y<2004 else .246)
            root=d.form.get('wingletY',.361 if y<1999 else .386)
            xx=d.width*.5-d.tyreR-(.095 if y<=2000 else .058)
            yy=root+.196
            upright=[]
            for u in samples(6):
                x=s*(xx+.063*u+.012*sin(pi*u))
                z=mix(d.floorZ+.026,h+.022,u)
                edge=yy-.023+.041*(1-u)**1.8
                upright.append([(x,edge-.149+.057*u,z),(x,edge,z)])
            p.grid('weave',upright,flip=s<0)
            p.grid(colour,[[(x-s*.006,y,z) for x,y,z in row] for row in upright],flip=s>0)
            p.hose('raw',[r[1] for r in upright],.0042,6)
            cols=[(s*(xx+span*u),yy-.034*u**1.5,h-.026+.026*u-.015*sin(pi*u),
                   .186-.044*u,.048+.007*u) for u in samples(d.level(10,6,3))]
            section(p,cols,colour,fwd=s<0)
            if y>=2004 and d.lod<2:
                section(p,[(x,y-c+.015,z+r+.011,.08,.033) for x,y,z,c,r in cols],
                        colour,fwd=s<0,detail=True)
            x,y1,z,ch,r=cols[-1]
            depth=ch+(.092 if y>=2004 else .018)
            side=[(x,y1+.007,z+.029),(x,y1+.007,z-.009),(x,y1-.023,z-.026),
                  (x,y1-depth,z-.006),(x,y1-depth,z+(.117 if y>=2004 else .069)),
                  (x,y1-.071,z+.076)]
            p.slab(panel,side,(s*.008,0,0),flip=s>0)
            if not d.lod:
                p.hose('raw',side,.0023,5,closed=True)
        if d.feature('tower-wings','x-wings'):
            tower(d,p,s)
        if d.feature('leading-strakes','axle-vanes','shoulder-fence','airbox-fins'):
            turning_vanes(d,p,s)
        if d.feature('flicks') or 2004<=d.year<=2008:
            flipup(d,p,s)
        if d.feature('horn-wings','bull-horns','horns'):
            path=[(s*.106,d.backY-.142,.842),(s*.169,d.backY-.198,.984),
                  (s*.263,d.backY-.239,1.043),(s*.35,d.backY-.341,1.031)]
            p.hose('cover',path,[.036,.041,.045,.009],steps=12,oval=.387)
    if d.feature('monkey-seat'):
        # Two short foils over the exhaust, supported by lipped endplates.
        y=d.tailY+.19
        for i in range(2):
            section(p,[(x,y-.074*i,.563+.063*i+.014*(x/.114)**2,.099,.034)
                  for x in arc(d.level(10,6,3),-.114,.114)],'carbon',detail=True)
        for s in SIDES:
            pts=[(s*.111,y-.172,.594),(s*.111,y-.16,.679),(s*.111,y-.101,.67),
                 (s*.111,y+.027,.581),(s*.111,y+.045,.474),(s*.111,y-.052,.515)]
            p.slab('carbon',pts,(s*.007,0,0),flip=s>0)
            p.rod('raw',(s*.069,y+.103,.333),pts[4],.014,.011,steps=8,oval=.25)
    if d.feature('t-wing','mid-wing'):
        mid=d.feature('mid-wing')
        Y=d.form.get('crossY',.713 if mid else -.057)
        Z=d.form.get('crossZ',d.backbone-.045 if mid else d.topR+.107)
        half=d.form.get('crossHalf',.418 if mid else .317)
        depth=d.form.get('crossChord',.124)
        if mid:
            p.slab('cover',[(-.012,Y-depth+.054,.61),(-.012,Y+.078,.645),
                (-.012,Y+.046,Z+.012),(-.012,Y-depth+.061,Z+.04)],(.024,0,0))
        else:
            p.rod('raw',(0,Y,.52),(0,Y,Z+.021),.038,hint=(1,0,0),oval=.231)
        count=d.form.get('wingSlots',1)
        for k in range(count):
            crown=Z-k*.046
            xhalf=half-.009*k
            section(p,[(-xhalf,Y+.047,crown,depth,.04),(0,Y+.057,crown+.015,depth-.002,.037),
                       (xhalf,Y+.047,crown,depth,.04)],d.form.get('crossTone','cover'))
            if k:
                for s in SIDES:
                    p.rod('carbon',(s*xhalf,Y+.017,crown+.013),(s*(xhalf+.009),Y+.017,crown+.061),
                          .006,steps=6,oval=2.2)
        if mid:
            for s in SIDES:
                p.box(d.form.get('crossTip','cover'),(s*half,Y+.041-depth*.5,Z+.019),(.007,depth+.019,.072),.003)
    if d.feature('low-t-wing'):
        Y=d.form.get('lowTY',.047)
        Z=d.form.get('lowTZ',.618 if y==2017 else .634)
        span=d.form.get('lowTSpan',.309)
        tone=d.form.get('lowTTone','carbon')
        # Connect the contoured trailing foils to a single keel on the gearbox.
        p.rod('carbon',(0,Y-.021,.356),(0,Y-.021,Z+.007),
              .018,.011,hint=(1,0,0),oval=3.47)
        for k in range(d.form.get('lowTCount',1 if y==2017 else 2)):
            path=[]
            for t in samples(d.level(28,14,6)):
                a=abs(2*t-1)
                path.append((span*(2*t-1),Y+.031-.061*a**2,
                           Z+.034*k+.077*a**3-.018*sin(pi*a),.078-.025*a,.028))
            section(p,path,tone,detail=True)
            for s in SIDES:
                p.rod(tone,(s*span,Y-.054,Z+.088+k*.034),(s*(span-.028),Y-.054,Z+.035+k*.034),
                      .005,steps=7,hint=(1,0,0),oval=4.2)


def wings(d):
    frontwing(d)
    rearwing(d)
    flow_devices(d)
