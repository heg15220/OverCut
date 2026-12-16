"""Period-specific undertrays, crash fairings and rear exhausts, 1998–2009.

Use car axes in metres. In each sheet the first three diffuser values are
the trailing station, centre rise and outboard rise (millimetres). Rise
is measured over the reference plane. Film, period photography and the
axle cuts give design estimates, not internal passage measurements.
"""
from math import cos, sin, radians, pi
from surface import arc, samples, spline, mix, smooth, ratio, signed
from rear98 import profile


# The 300 mm plank must be flat up to the rear axle. The two outboard
# collectors end there until the change to a full-width exit in 2009.
CENTRE=(0.,.042,.078,.106,.129,.143,.149)
SKIN=.013


def outline(d,edge):
    """Hold the sidepod cut-back. Add the exact axle and kick stations."""
    r,_,_,_,sweep=profile(d.id)['diffuser']
    later=d.year==2009
    bound=min(.496 if not later else .483,d.width*.5-d.tyreR-.021)
    wheel=bound-.00036*sweep
    aft=[(0.,wheel,0.),(.094,wheel+.002,0.),(.212,bound-.002,0.),(.33,bound,0.)]
    if later:
        # The corners open out between the rear edges of the wheels.
        aft=[(-r*.001,.496,0.),(-r*.00081,.494,0.),(-r*.00049,bound,0.),
             (-r*.00018,wheel+.001,0.)]+aft
    return spline(aft,d.level(4,2,1))+[(y,w,0.) for y,w,_ in edge if y>.3301]


def ramp(t):
    # Shallow throat, steeper expansion, a short rolled edge at the outlet.
    return t*t*(2.077-1.077*t)+.038*smooth((t-.815)/.185)*(1.-t)


def section(d,y,w,raw):
    """Cross-sections of the upper skin. flanks.floor offsets the underside."""
    reach,peak,side,_,sweep=profile(d.id)['diffuser']
    vert=raw[0][1]
    skirt=raw[2][0]
    flat=raw[4][1]
    # The nose of the floor tapers sharply, especially ahead of the
    # 2009 radiators. Keep all abscissae ordered at the most slender tip.
    if w<=CENTRE[-1]+.014:
        raise ValueError(f'{d.id} floor width at {y:.4f} cannot cover the plank')
    if w<.210:
        # CC+875 and the taper in front of it. A constant 33 mm outboard
        # shelf would cut into the plank on the MP4-24 and VJM02. Reduce
        # only the outboard shelf and the fillets. At the very tip the
        # raised portion rolls flush without leaving a negative step.
        blend=smooth((.210-w)/.014)
        bulge=min(.003,(flat-vert)*.14)
        narrow=[(.075,vert),(.142,vert),(.218,vert+bulge*.7),
                (.327,flat-bulge),(.428,flat),(.557,flat),
                (.723,flat),(.866,flat),(1.,flat+bulge*.7)]
        if blend==1.:
            return ([(t,vert) for t in CENTRE]+
                    [(mix(CENTRE[-1],w,t),z) for t,z in narrow])
    station=min(.163,skirt-.014)
    shoulder=skirt-.012
    coords=[(t,vert) for t in CENTRE]+[(station,vert),(shoulder,vert),
                raw[2],raw[3],raw[4],(skirt+(w-skirt)*.396,flat),
                (skirt+(w-skirt)*.717,flat),raw[-2],raw[-1]]
    if w<.210:
        coords[len(CENTRE):]=[(mix(x,mix(CENTRE[-1],w,t),blend),mix(h,z,blend))
                              for (x,h),(t,z) in zip(coords[len(CENTRE):],narrow)]
    late=d.year==2009
    u=ratio(-y,0.,reach*.001) if late else ratio(.330-y,0.,.330)
    if u<=0.:
        return coords
    a=ramp(u)
    out=[]
    for x,z in coords:
        if late:
            # One continuous 2009 primary scoop. The transition to the
            # lateral channels is smooth even where the step ends.
            high=mix(peak,side,smooth((x-.095)/.188))
            if d.team=='mclaren':
                # The narrow semicircular centre in the late-season photos.
                high-=.5*(1.+cos(pi*min(x/.118,1.)))*42
            q=a
        else:
            high=side
            q=a*smooth((x-.149)/.034)
        # Chamfer the outside shoulder without tipping a fence into the tyre.
        drop=(sweep*.53+3)*smooth((x/w-.78)/.22)
        target=d.floorZ+.001*(high-drop)+SKIN
        out.append((x,mix(z,target,q)))
    return out


def _height(row,x):
    for (a,y,z),(b,_,h) in zip(row,row[1:]):
        if abs(b)>=x:
            return mix(z,h,ratio(x,abs(a),abs(b)))
    return row[-1][-1]


def _fence(d,p,s,crest,base,thickness=.003):
    """Closed sliver, broad at the exit with a tapering leading edge."""
    wall=[]
    for k,((x,y,z),low) in enumerate(zip(crest,base)):
        half=thickness*.5*(1.-.49*smooth(k/(len(base)-1)))
        high=z+.0017
        low=min(low,high-.001)
        wall.append([(s*(x-half),y,high),(s*(x-half),y,low),
                     (s*(x+half),y,low),(s*(x+half),y,high),(s*(x-half),y,high)])
    p.grid('weave',wall,flip=s>0,wrap=True,smooth=False,tile=(2,3))
    p.poly('raw',wall[0][:-1],flip=s<0)
    p.poly('carbon',wall[-1][:-1],flip=s>0)
    if not d.lod:
        p.hose('raw',[(s*x,y,z-.0005) for (x,y,_),z in zip(crest,base)],.0014,5)


def _collector(d,p,s,under):
    """Deep central tunnel. Only the centre 298 mm continues behind XR."""
    reach,peak,_,_,sweep=profile(d.id)['diffuser']
    origin=under[0][0][-1]
    lower=[]
    for u in samples(d.level(15,9,5)):
        t=1.-u
        y=-reach*.001*t
        row=[]
        for x in CENTRE:
            # Turn the exit down toward the vertical walls. The exhausts
            # flank a shallower, squared-off tunnel on the MP4/14–16.
            bend=smooth((x-.105)/.05)
            drop=bend*(.009+.0008*sweep)
            dome=.0035*sin(pi*x/.149)
            z=mix(origin,d.floorZ+peak*.001-drop-dome,ramp(t))
            row.append((s*x,y,z))
        lower.append(row)
    upper=[[(x,y,z+SKIN) for x,y,z in row] for row in lower]
    p.grid('carbon',lower,flip=s>0,shade=lambda p,u,v:.68-.42*v)
    p.grid('weave',upper,flip=s<0,tile=(2,5))
    p.grid('raw',[lower[0],upper[0]],flip=s<0)
    p.grid('carbon',[[lo[-1],hi[-1]] for lo,hi in zip(lower,upper)],flip=s>0)
    if not d.lod:
        p.hose('raw',lower[0],.00175,steps=6)
    outer=[(.1464,r[0][1],r[-1][-1]) for r in lower]
    _fence(d,p,s,outer,[origin+.009*(1-k/(len(lower)-1))**2 for k in range(len(lower))],.005)
    if s>0:
        # Keep the actual narrow rear loft in the clearance probe. The
        # side channels have a vertical edge at the axle, so put a second
        # (inboard) clearance station immediately behind it.
        edge=under[0]
        xs=CENTRE+tuple(mix(a,b,.5) for a,b in zip(CENTRE,CENTRE[1:]))+(.02,.062,.093)
        assert len(xs)==len(edge)
        aft=[[(x,r[0][1],_height(r,x)) for x in sorted(xs)] for r in lower[:-1]]
        aft.append([(x,-.00001,origin) for x in sorted(xs)])
        d.guide['channels']=aft+under
        d.guide['floor']=[(r[0][1],r[0][2]+SKIN) for r in aft]+d.guide['floor']
        d.guide['collector98']=lower
    return lower


def diffuser(d,p,s,under):
    """Strakes follow the built underside, including both stepped levels."""
    spec=profile(d.id)['diffuser']
    reach,peak,side,count,sweep=spec
    late=d.year==2009
    centre=0 if late else len(CENTRE)-1
    # Close only the exposed portion of the trailing rim.
    tip=under[0][centre:]
    p.grid('raw',[tip,[(x,y,z+SKIN) for x,y,z in tip]],flip=s<0)
    if not d.lod:
        p.hose('raw',tip,.00165,steps=5)
    if not late:
        _collector(d,p,s,under)
    start=.0 if late else .330
    stations=[r for r in under if r[0][1]<=start+1.e-6]
    dividers=[]
    interior=.0 if late else .149
    for j in range(1,count+1):
        trace=[]
        heel=[]
        for row in stations:
            y=row[0][1]
            t=ratio(y,start,stations[0][0][1])
            width=abs(row[-1][0])
            outward=(j/count)**(.925 if late else 1.064)
            x=mix(interior,width-.003,outward)
            x-=sweep*.001*(1.-t)**1.5*(1.-outward*.9)
            # Avoid following the vertical face of the stepped floor.
            if not late and j==1:
                x=max(x,.259)
            z=_height(row,x)
            lo=_height(stations[-1],x)
            z0=lo+.002+(.009+.003*(j%2))*smooth((t-.72)/.28)
            trace.append((x,y,z))
            heel.append(min(z-.001,mix(z-.001,z0,smooth(t/.37))))
        _fence(d,p,s,trace,heel,.0042 if j==count else .0031)
        dividers.append((trace,heel))
    if s>0:
        d.guide['diffuser98']=(stations,dividers)
    if 'deck' in profile(d.id):
        _second(d,p,s,stations)


def _second(d,p,s,stations):
    """The exposed edge, second passage and curled outer returns.

    Start under the rear extension of the gearbox. Shorten toward the
    centre of the McLaren and give the Toyota a much longer central duct.
    The secondary roof is hidden from the bottom by the primary skin.
    """
    half,inner,outer,depth,setback=profile(d.id)['deck']
    out=[]
    inn=[]
    width=half*.001
    mouth=-depth*.001
    for u in samples(d.level(14,8,4)):
        row=[]
        lip=[]
        taper=smooth(1.-u)
        beam=mix(width,.087,smooth(u))
        for t in (0.,.144,.312,.519,.724,.884,.951,.987,1.):
            x=beam*t
            corner=smooth((t-.805)/.195)
            end=mouth+setback*.001*smooth(t/.792)
            y=mix(end,-.052,u)
            xq=min(1.,x/.108)
            # Locate the actual top of the primary layer by interpolation,
            # including the sharply scalloped centre of the MP4-24.
            z=_base(stations,x,y)+SKIN
            target=d.floorZ+.001*mix(inner,outer,smooth(xq))-.002*t*t
            if d.team=='mclaren':
                target+=.014*sin(t*pi)
            if d.team=='toyota':
                target-=.028*smooth((x-.065)/.024)
            span=(target-z)*taper
            top=mix(z+max(.009,span),z+.003,corner)
            row.append((s*x,y,top))
            lip.append((s*x*.983,y,top-.006))
        out.append(row)
        inn.append(lip)
    p.grid('weave',out,flip=s<0,tile=(2,3))
    p.grid('carbon',inn,flip=s>0,shade=lambda p,u,v:.7-.59*v)
    p.grid('raw',[inn[0],out[0]],flip=s<0)
    p.grid('matte',[inn[-1],out[-1]],flip=s>0)
    if s>0:
        d.guide['upperDuct98']=(out,inn)
    if d.team in ('williams','force-india','toyota'):
        j=2 if d.team!='toyota' else 3
        trace=[(abs(r[j][0]),*r[j][1:]) for r in inn]
        _fence(d,p,s,trace,[_base(stations,x,y)+SKIN-.001 for x,y,z in trace])
    if not d.lod:
        p.hose('raw',out[0],.0018,steps=6)
        if d.team=='mclaren':
            # Small secondary lip at the central arch.
            seg=out[0][:5]
            p.grid('carbon',[[(x,y-.006,z+.008) for x,y,z in seg],
                             [(x,y+.026,z-.006) for x,y,z in seg]],flip=s<0)
            for x,y,z in seg[1::2]:
                p.rod('raw',(x,y+.003,z-.001),(x,y,z+.006),.0025,steps=5)


def _base(stations,x,y):
    for a,b in zip(stations,stations[1:]):
        if b[0][1]>=y:
            return mix(_height(a,x),_height(b,x),ratio(y,a[0][1],b[0][1]))
    return _height(stations[-1],x)


def spine(d,p):
    """Flatten the underside of the impact fairing over the actual return."""
    from flanks import tray_z
    tail=d.tailY+.033
    stations=[]
    roof=d.floorZ+(.335 if d.year<2007 else .311)
    rear=.061 if d.year<=2006 else .051
    for y,wide,h in spline([(tail,rear,roof), (tail+.061,rear+.004,roof-.005),
                            (-.338,.064,roof-.018),(-.242,.077,.357),(-.143,.094,.373)],
                           d.level(5,3,2)):
        gap=tray_z(d,0.,y)
        deck=d.guide.get('upperDuct98')
        clear=_base(deck[0],0.,y) if deck and y>=deck[0][0][0][1] else 0.
        base=max(.221+.038*smooth((-y-.219)/.29),gap+.012,clear-.003)
        row=[]
        for a in arc(d.level(20,14,8)):
            u=.5+.5*signed(cos(a),.406)
            x=wide*signed(sin(a),.547)*(.793+.207*u)
            row.append((x,y,mix(base,h,u)))
        stations.append(row)
    p.grid('weave',stations,wrap=True,tile=(3,4))
    p.poly('graphite',stations[0][:-1],True)
    p.poly('carbon',stations[-1][:-1])
    d.guide['tailBody98']=stations
    if d.year<2009 and d.lod<2:
        _ties(d,p,stations)
    if not d.lod:
        # Titanium bosses on the lower shoulder.
        for sign in (-1,1):
            for r in stations[2:10:4]:
                x,y,z=max(r,key=lambda q:q[0]*sign)
                p.rod('steel',(x-sign*.002,y,z),(x+sign*.003,y,z),.0042,steps=8)


def _ties(d,p,stations):
    """Capture the narrow stem or the twin cheeks below the lamp unit."""
    stay=profile(d.id)['stay']
    face=stations[0][0][1]
    bottom=min(q[2] for q in stations[0])
    nose=d.guide['collector98'][0]
    end=nose[0][1]
    top=nose[0][2]+SKIN
    # A shallow black boss with a rolled metal rim under the lens.
    # Keep it on the forward face of the bevel, clear of the view of
    # the red cells and of the twin exit pipes.
    room=d.floorZ+(.355-.061 if d.year<=2006 else .300-.067)-bottom
    if room>.026 and not d.lod:
        z=bottom+room*.473
        r=min(.018,room*.34)
        p.rod('graphite',(0,face+.002,z),(0,face-.004,z),r+.004,steps=16)
        p.rod('shadow',(0,face-.0035,z),(0,face-.0045,z),r,steps=16)
        p.torus('steel',(0,face-.004,z),r,.0016,16,5,axis='y')
    if stay=='pin':
        return
    if stay not in ('fork','twin'):
        raise ValueError(f'{d.id} unknown collector support {stay}')
    # Attach the stays inboard of the exhausts. Behind the gearbox they
    # meet the upper corners of the outlet lip, not the airstream below.
    level=max(bottom+.019,top+.018)
    if stay=='fork':
        joint=(0.,face-.001,level-.036)
        p.rod('steel',(0.,face-.001,level+.029),joint,.0037,steps=7)
    for sign in (-1,1):
        x=sign*(.118 if stay=='fork' else .051)
        anchor=(x,end+.004,_height(nose,abs(x))+SKIN-.003)
        start=joint if stay=='fork' else (x*.897,face+.016,level)
        p.rod('raw',anchor,start,.0038,.0031,steps=7)
        if not d.lod:
            p.rod('brushed',anchor,tuple(mix(a,b,.137) for a,b in zip(anchor,start)),
                  .0046,steps=7)


def outlet(d,p,s):
    """Paired low outlets before the wholesale move to top-exit pipes.

    Bend inwards behind the gearbox and roll the last few millimetres
    around the aperture. Keep the final straight tangent to the cut face
    so the recess is visible in the rear view at all three LODs.
    """
    from flanks import tray_z
    first=len(p.faces)
    lateral,reach,lift,diameter,angle=profile(d.id)['outlet']
    x0=lateral*.001
    y0=-reach*.001
    r=diameter*.0005
    a=radians(angle)
    c,h=cos(a),sin(a)
    circle=arc(d.level(24,14,9))
    def path(t):
        # t from the outlet forward. Clear each half-shaft in plan.
        k=smooth((t-.054)/(.255-.054))
        x=mix(x0,max(.168,x0+.003),k)
        x+=.063*smooth((t+y0+.045)/.365)
        return x,y0+t*c
    def clearance(t):
        x,y=path(t)
        return max(tray_z(d,x+r*dx,y+abs(h)*r*dy)
                   for dx in (-1.,-.66,0.,.66,1.) for dy in (-1.,1.))+.017+r
    z0=d.floorZ+.001*lift
    for t in (0.,.013,.028,.05,.074,.098,.126):
        z0=max(z0,clearance(t)+h*t)
    def ring(t,radius,clear=False):
        x,y=path(t)
        z=z0-h*t
        if clear:
            z=mix(z,.255+.02*smooth((y-.06)/.242),smooth((t-.114)/.236))
            z=max(z,clearance(t))
        return [(s*(x+radius*sin(b)),y+radius*h*cos(b),z+radius*c*cos(b)) for b in circle]
    exterior=[ring(.348-y0,.86*r,True),ring(.134-y0,.94*r,True),
              ring(.041-y0,.96*r,True),ring(-y0,.976*r,True),
              ring(-.037-y0,r,True),ring(.240,r,True),ring(.192,r,True),
              ring(.147,r,True),ring(.108,r),ring(.067,r)]
    p.grid('burnt',exterior,wrap=True,flip=s>0)
    returns=[exterior[-1],ring(.029,r),ring(.007,r),ring(.002,1.016*r),
             ring(0.,r),ring(.0003,r-.0024),ring(.006,r-.0035),ring(.093,r-.0038)]
    for j,mat in enumerate(('blueSteel','brushed','steel','alloy','brushed','burnt','matte')):
        p.grid(mat,returns[j:j+2],wrap=True,flip=s>0)
    p.poly('shadow',returns[-1][:-1],flip=s>0)
    if not d.lod:
        for t in (.018,.081,.21):
            p.hose('steel' if t<.02 else 'blueSteel',ring(t,r,t>.11)[:-1],.0011,steps=5,closed=True)
    d.guide.setdefault('outlets98',[]).append(((s*x0,y0,z0),a,r,returns))
    d.guide.setdefault('rearOutlets98',{})[s]=(p,first,len(p.faces))
