"""Visible flow devices from front axle to rear wheel, 2022–26.

Coordinates in the worksheets are millimetres. XF is positive rearwards,
X here is lateral and positive on the car's right. Section C and Appendix
1 of the older rules have different envelopes. A 2026 board is not a
painted version of a long Venturi fence.
"""
from functools import lru_cache
from math import cos, sin, sqrt, pi
from design import HERE, load
from surface import arc, samples, mix, smooth, ratio
from frontdatum import slew


@lru_cache(maxsize=5)
def _season(year):
    return load(HERE/'research'/'floor22'/f'{year}.json')


def profile(key):
    return _season(int(key[:4]))[key]


def cap(rows,inner,p,s,material='raw'):
    """Both narrow edges of a blade, plus its leading and trailing ends."""
    for k in (0,-1):
        p.grid(material,[inner[k],rows[k]],flip=(s<0)==(k==0))
        p.grid(material,[[r[k] for r in strip] for strip in (rows,inner)],flip=(s<0)==(k==0))


def bib(d,p):
    """Split the load from the forward keel to the curved bib at XF=430.
    Fit the upper edge to the monocoque instead of a fixed-height block.
    """
    from forebody import ring_at
    root,end=(.827,1.069) if d.active else (.616,.818)
    # A thin support, set back from the lip of the bib. Leave daylight
    # between it and the broad rearmost part of the central fairing.
    xf=.674 if d.active else .503
    y=d.wb-xf
    foot=(0.,y,d.floorZ+.008)
    bearing=(0.,y+.019,ring_at(d,y+.019)[2]+.006)
    p.rod('graphite',foot,bearing,.014,.010,d.level(12,8,6),oval=1.48,hint=(0,1,0))
    p.bulb('carbon',foot,(.037,.053,.012),steps=d.level(12,8,6))
    if d.lod<2:
        for u in (.11,.154,.193):
            pos=(0.,mix(foot[1],bearing[1],u),mix(foot[2],bearing[2],u))
            p.rod('raw',pos,(0.,pos[1],pos[2]+.005),.021,.021,steps=10)
    ribs=[]
    for a in arc(d.level(16,10,5),0,pi):
        f=.5-.5*cos(a)
        xf=mix(root,end,f)
        width=.006+.040*sin(pi*f)**.68
        y=d.wb-xf
        # The lower fillet runs onto the top of the bib. Both returns
        # narrow towards the underside of the raised nose.
        row=[]
        for t in samples(d.level(10,6,3)):
            yy=y+(.033-.014*f)*smooth(t)-.016*(1.-f)*sin(pi*t)
            z=mix(d.floorZ+.006,ring_at(d,yy)[2]+.012,t)
            r=width*(.72+.28*t)+.014*(1-t)**4
            row.append((r,yy,z))
        ribs.append(row)
    other=[[(-x,y,z) for x,y,z in line] for line in ribs]
    p.grid('weave',ribs,tile=(2,4))
    p.grid('weave',other,flip=True,tile=(2,4))
    cap(ribs,other,p,1,'carbon')


def inner_vanes(d,p,s,tunnel,lips):
    """One skin above, one below each web. The top dies just inside the
    underside of the actual tunnel even in a different level of detail.
    """
    spec=profile(d.id)
    curves=[]
    def underside(row,x):
        for (u,y,h),(v,b,g) in zip(row,row[1:]):
            if s*v>=x:
                f=ratio(x,s*u,s*v)
                return mix(y,b,f),mix(h,g,f)
        return row[-1][1:]
    # Continue through the mouth onto the underside of the existing floor.
    surface=tunnel+list(lips[1:])
    def ceiling(xf,x):
        y=d.wb-xf
        y0,h0=underside(surface[-1],x)
        if y>=y0:
            return h0+.0025
        for line in reversed(surface[:-1]):
            y1,h1=underside(line,x)
            if y>=y1:
                return mix(h1,h0,ratio(y,y1,y0))+.003
            y0,h0=y1,h1
        return h0
    for j,(x0,f0,x1,f1) in enumerate(spec['vanes']):
        x0,f0,x1,f1=(a*.001 for a in (x0,f0,x1,f1))
        rows=[]
        for u in samples(d.level(28,16,8)):
            f=mix(f0,f1,u)
            x=mix(x0,x1,.19*u+.81*smooth(u))+.0015*(j-1)*sin(u*pi)
            skew=(.033-j*.008)*(1-u)**3
            # The front of a paired outer pair may rise ahead of the
            # inlet, with the nose of the lower edge swept well back.
            paired=x0>.515
            dip=.027 if not paired else .041
            low=d.floorZ+.024+(.010+.021*x0)*smooth((1.30-f)/.55)
            start=ceiling(f,x)
            high=start
            if paired and f<.905:
                high+=.063*smooth((.905-f)/.191)
            # Round off both inlets and retain a short attachment at the tail.
            low=min(mix(low,high-.012,smooth((u-.785)/.215)),high-.010)
            high-=min(.026,abs(high-low)*.33)*(1-u)**14
            low+=min(dip,abs(high-low)*.40)*(1-u)**9
            curve=[]
            for v in (0.,.09,.34,.63,.88,1.):
                xx=x+(.007+.002*j)*(1-v)**1.66
                ff=f+skew*(1-v)**1.36
                curve.append((s*xx,d.wb-ff,mix(low,high,v)))
            rows.append(curve)
        inner=[[(x-s*.0046,y,h) for x,y,h in row] for row in rows]
        p.grid('weave',rows,flip=s<0,tile=(1,5))
        p.grid('carbon',inner,flip=s>0)
        cap(rows,inner,p,s)
        p.hose('raw',[q[0] for q in rows],.00248,steps=6)
        if d.lod<2:
            p.hose('graphite',rows[0],.0025,steps=6)
        if s>0:
            curves.append(rows)
    if s>0:
        d.guide['fences']=curves


def outer_fence(d,p,s):
    """Outside scroll of the entrance, referenced to XF, independent of
    the much later and narrower radiator inlet on the zero-pod W13.
    """
    from undertray import plan
    spec=profile(d.id)
    front,sweep,h0,h1,h2,h3,h4,end,tilt=(q*.001 for q in spec['outer'])
    points=[(front,h0),(.96,h1),(1.15,h2),(1.305,h3),(1.493,h4),(end,.035)]
    ticks={0.,.009,.026,.067,.117,.923,.986,1.}
    ticks.update(samples(d.level(36,20,10)))
    ticks.update(ratio(f,front,end) for f,h in points)
    ticks.update(ratio(f,front,end) for f in (.76,.825,.90,1.0,1.29))
    rows=[]
    def outside(f):
        if f>=.960:
            return plan(d,d.wb-f)-.001
        return .684-.052*smooth((.96-f)/.351)
    def base(f):
        return .024+.020*smooth((1.31-f)/.56)+.008*smooth((.887-f)/.24)
    def top(f):
        # The 8 m arc is tangent to the upper side of the XF envelope.
        upper=.110+(.425-.110)*(max(0.,2.10-f)/1.775)**1.64
        demand=min(.194-.103*(f-.76),.06+.39*(1.29-f)/.79)
        return min(upper-.006,max(slew(points,f,1),demand+.008))
    for u in sorted(ticks):
        xf=mix(front,end,u)
        row=[]
        for v in (0.,.061,.223,.43,.67,.859,.965,1.):
            f=xf+sweep*(1-u)**6*(v-.5)+.013*(1-u)**12*(2*v-1)**6
            f-=.025*u**6*v
            high=top(f)-.009*(1-u)**24
            low=base(f)+.006*(1-u)**14
            z=mix(low,max(low+.008,high),v)
            x=outside(f)+tilt*v*v*(1-u)**2-.0025*sin(v*pi)
            x-=.0028*smooth((f-1.10)/.17)
            row.append((s*x,d.wb-f,d.floorZ+z))
        rows.append(row)
    thickness=.0053
    inner=[[(x-s*thickness,y,z) for x,y,z in row] for row in rows]
    def uv(q,u,v):
        t=ratio(q[1],d.wb-end,d.wb-front)
        return (t if s>0 else 1-t),ratio(q[2]-d.floorZ,.027,max(h0,h1))
    p.grid(d.finish.side('@sill',s),rows,flip=s<0,uv=uv)
    p.grid('weave',inner,flip=s>0,tile=(1,6))
    cap(rows,inner,p,s)
    if s>0:
        d.guide['fences'].append(rows)
    if d.lod<2:
        p.hose('raw',[q[-1] for q in rows],.00266,steps=6)
        p.hose('graphite',rows[0],.00273,steps=6)
        p.hose('raw',[q[0] for q in rows],.0025,steps=6)
    # A rolled channel over the outer corner joins the roof at the
    # mouth. Both its ends diminish to a small exposed lip.
    gutter=[]
    for u in samples(d.level(26,14,7)):
        f=mix(.859,1.55,u)
        x=outside(f)-.005-.0028*smooth((f-1.10)/.17)
        z=top(f)
        curl=.017+.037*(sin(pi*u)**.67)
        origin=d.floorZ+z-.012
        height=(.039+.064*smooth((1.31-f)/.31))*(1.-.56*smooth((f-1.)/.37))
        gutter.append([(s*(x+.004-curl*sin(a)),d.wb-f-.033*(1-cos(a)),origin-height*(1.-cos(a)))
                       for a in arc(d.level(10,6,4),0,pi*.49)])
    p.grid('carbon',gutter,flip=s<0)
    p.grid('weave',[[(x,y,h-.0026) for x,y,h in row] for row in gutter],flip=s>0)
    if not d.lod:
        p.hose('graphite',[row[-1] for row in gutter],.0021,steps=5)


def edge_region(d):
    start,forward,*_=profile(d.id)['edge']
    start*=.001
    stop=d.wb-.001*forward
    return start,stop


def blade_plan(d,u):
    _,_,narrow,wide,*_=profile(d.id)['edge']
    width=mix(narrow,wide,smooth((u-.39)/.59))
    if d.id=='2022-mclaren-mcl36':
        width=wide-50*smooth((.82-u)/.055)
    if d.id=='2024-williams-fw46':
        width-=.36*wide*smooth((.87-u)/.025)*smooth((u-.69)/.033)
    return width*.001,.003+.003*sin(u*pi)**2


EDGE_TICKS=(0.,.015,.62,.686,.708,.723,.745,.767,.806,.817,.845,.87,.939,.972,.993,1.)


def edge_stations(d):
    start,stop=edge_region(d)
    return [start-.048,start-.024,*(mix(start,stop,u) for u in EDGE_TICKS),
            stop+.019,stop+.034,stop+.087]


def body_edge(d,y,w):
    """Leave a real slot beside the edge wing, including on the two
    locally stepped decks. Plates and mounting feet use the same rabbet."""
    start,stop=edge_region(d)
    width,pull=blade_plan(d,ratio(y,start,stop))
    cut=smooth((y-start+.048)/.034)*smooth((stop+.087-y)/.059)
    return w-cut*(width+pull+.011)


def edge_wing(d,p,s):
    """Rolled side blade, upper returns, diagonal strakes and brackets.
    Use the deck at the individual lateral station to place each foot.
    """
    from undertray import section,plan,FLOORS
    *_,rise,braces,teeth=profile(d.id)['edge']
    start,stop=edge_region(d)
    def column(u,f):
        y=mix(start,stop,u)
        w=plan(d,y)
        crown=smooth((u-.39)/.59)
        width,pull=blade_plan(d,u)
        x=w-pull-width*(1-f)
        raised=rise*.001*crown
        z=(.009 if d.year==2022 else .019)+.039*ratio(2.-d.wb+y,0.,1.04)**2
        z+=.018+.005*f+raised*(.13+.87*f)*(.81+.19*sin(pi*u))
        z+=.006*sin(pi*f)*(.3-.93*u)
        z-=.005*smooth((u-.948)/.052)
        return (s*x,y,d.floorZ+z)
    ticks=set(samples(d.level(48,26,12)))
    ticks.update(EDGE_TICKS)
    rows=[[column(u,v) for v in samples(d.level(9,6,4))] for u in sorted(ticks)]
    inner=[[(x,y,z-.004) for x,y,z in row] for row in rows]
    p.grid('weave',rows,flip=s<0,tile=(1,7))
    p.grid('carbon',inner,flip=s>0)
    cap(rows,inner,p,s)
    p.hose('raw',[r[-1] for r in rows],.0021,steps=6)
    if s>0:
        d.guide['edgeWing']=rows
    for j in range(teeth):
        lines=[]
        mid=.936-(.215-.02*(teeth<3))*j/max(1,teeth-1)
        for t in samples(d.level(8,5,3)):
            u=mid-(.038+.013*(j%2))*(1-t)
            x,y,z=column(u,.14+.813*t)
            h=.003+.011*sin(pi*t)**.68
            lines.append([(x,y,z-.002),(x-s*.002,y+.005,z+.68*h),
                          (x-s*.005,y+.008,z+h)])
        back=[[(x,y-.0028,z) for x,y,z in q] for q in lines]
        p.grid('raw',lines,flip=s>0)
        p.grid('carbon',back,flip=s<0)
        if not d.lod:
            p.hose('brushed',[q[-1] for q in lines],.0015,steps=5)
    if d.lod==2:
        return
    for j in range(braces):
        u=(j+.45)/braces
        x,y,z=column(u,.36)
        w=body_edge(d,y,plan(d,y))
        skin=section(d,y,w,FLOORS[d.id])
        xb=w-.006
        a,b=next((a,b) for a,b in zip(skin,skin[1:]) if b[0]>=xb)
        deck=d.floorZ+mix(a[1],b[1],ratio(xb,a[0],b[0]))
        root=(s*xb,y-.009,deck+.004)
        pad=(x,y,z-.001)
        p.rod('graphite',root,pad,.0042,.0038,steps=6,oval=1.44)
        if not d.lod:
            p.bulb('brushed',pad,(.006,.012,.0023),8)
            p.rod('raw',pad,(x,y,z+.0032),.003,steps=7)


def leading_devices(d,p,s):
    """Fixed louvres within the short 2026 leading edge envelope. Round
    the leading and trailing edges round the actual local chord."""
    first,last,count,high,drop,sweep=profile(d.id)['channels']
    pitch=.001*(last-first)/count
    for j in range(count):
        rows=[]
        for t in samples(d.level(16,10,5)):
            x=mix(.313,.596,t)
            xf=.001*first+pitch*j+.004
            h=.001*(high-drop*(2*t-1)**2)
            limit=min(.149,.175-(x-.35)/6.)
            h=min(h-.0085*j,limit-.009)
            row=[]
            for a in arc(d.level(16,10,6),0,2*pi):
                q=.5-.5*cos(a)
                f=xf+(pitch-.013)*q+.005*t*t
                z=h-.001*sweep*(.35+.44*t)*q+.0045*sin(a)+.0023*sin(q*pi)
                z=max(z,.052+.0045*sin(a))
                row.append((s*x,d.wb-f,d.floorZ+z))
            rows.append(row)
        p.grid('weave',rows,wrap=True,flip=s<0,tile=(1,3))
        for i in (0,-1):
            p.poly('carbon',rows[i][:-1],flip=(i==0)==(s<0))
        if not d.lod:
            p.hose('raw',[q[0] for q in rows],.0018,6)


def board(d,p,s):
    """Outboard wake control panel and shoe between the tyre and inlet.

    The upper shoulder obscures the side template from XF 675 to 1300
    even on the cars with narrow louvres. Carve the details into the
    outside skin instead of leaving rectangular holes through this area.
    """
    spec=profile(d.id)
    front,back,lead,high,mid,tail,bulge=(q*.001 for q in spec['board'])
    seams=d.form['board26'][-1]
    datum=d.floorZ
    trace=[(front,lead),(.896,high),(1.05,mid),(back,tail)]
    def edge(xf):
        return .887-(.14/.525)*max(0.,xf-.825)
    def height(f):
        cap=min(.447,.197+(1.35-f)*4./7.)
        required=.331-.165*ratio(f,1.05,1.30)
        return min(cap,max(slew(trace,f,1),required))
    def point(f,v):
        t=ratio(f,front,back)
        xf=f+.013*(1-t)**10*v**4-.007*t**8*v**4
        low=.078+.005*sin(pi*t)
        h=mix(low,height(xf),v)
        h-=.011*(1-t)**16*v**6+.009*t**12*v**5
        # The leading scallop belongs to the board. The body of the
        # panel retreats from Y=890 to Y=750 with the rear of the shoe.
        x=edge(xf)-.005-.008*v-bulge*(1-smooth(t/.25))*(.21+.76*v)
        for seam in seams:
            dx=(xf-seam+.006*sin(pi*v))/.015
            x-=.0058*(1.-smooth(abs(dx)))*smooth(v*3)
        return (s*x,d.wb-xf,datum+h)
    ends=front-.003,back+.005
    ticks=set(mix(front,back,t) for t in samples(d.level(42,22,10)))
    ticks.update((front,back,.675,.825,.896,1.05,1.3,1.116,1.253))
    for f in seams:
        ticks.update(f+off for off in (-.023,-.010,-.003,.003,.010,.018))
    xfs=sorted(x for x in ticks if front<=x<=back)
    shoe=[]
    for f in [ends[0],*xfs,ends[1]]:
        t=ratio(f,*ends)
        out=edge(f)
        span=.626+.022*(1.-t)+.016*sin(pi*t)
        h=datum+.079+.005*sin(pi*t)
        shoe.append([(s*span,d.wb-f,h+.007),(s*(span+.016),d.wb-f,h),
                     (s*(out-.033),d.wb-f,h),(s*(out-.006),d.wb-f,h+.004),
                     (s*out,d.wb-f,h+.009)])
    under=[[(x,y,h-.007) for x,y,h in row] for row in shoe]
    p.grid('weave',shoe,flip=s>0,tile=(2,6))
    p.grid('carbon',under,flip=s<0)
    cap(shoe,under,p,-s)
    # Downturned leading radius, recessed seams with a narrow polished
    # edge, close-outs and a spanwise brace all follow the same panel.
    vv=samples(d.level(13,8,5))
    rows=[[point(f,v) for v in vv] for f in xfs]
    inner=[[(x-s*.0063,y,h) for x,y,h in row] for row in rows]
    def board_uv(q,u,v):
        t=ratio(q[1],d.wb-back,d.wb-front)
        return (t if s>0 else 1.-t),ratio(q[2]-datum,.077,max(lead,high))
    p.grid(d.finish.side('@sill',s),rows,flip=s<0,uv=board_uv)
    p.grid('weave',inner,flip=s>0,tile=(4,2))
    cap(rows,inner,p,s)
    if s>0:
        d.guide['floorBoard']=rows
    if d.lod<2:
        for i,f in enumerate(seams):
            line=[point(f-.006*sin(pi*v),v) for v in vv]
            p.hose('raw',[(x+s*.0016,y,z) for x,y,z in line],.0021,6)
            if not d.lod:
                p.hose('graphite',[point(f+.010-.006*sin(pi*v),v) for v in vv],.0016,5)
        p.hose('raw',[r[-1] for r in rows],.0023,6)
        p.hose('graphite',rows[0],.0032,6)
        p.hose('graphite',[q[-1] for q in shoe],.002,6)
    xf,root,depth=spec['brace']
    x,y,z=point(xf*.001,.756)
    end=(x-.003*s,y,z)
    begin=(s*.151,d.wb-.943,.001*root)
    p.rod('carbon',begin,end,.00054*depth,.0068,
          steps=d.level(13,8,5),oval=.539,hint=(0,1,0))
    if d.lod<2:
        p.bulb('graphite',(x-.008*s,y,z),(.008,.015,.011),steps=10)
        p.rod('steel',(x-.005*s,y,z),(x+.0008*s,y,z),.0042,steps=8)
        # Radial battens tie the shoe to the ramp at the leading edge.
        for j in range(3):
            f=1.097+.056*j
            p.rod('carbon',(s*.562,d.wb-f,datum+.087),
                  (s*(edge(f)-.018),d.wb-f,datum+.079),.006,.0044,steps=6)
