"""Floor and diffuser lofts for 2022–26, in the local rear-axle frame.

The reference sections are from FIA Appendix 1 §§2–8,39 (2022–25) and
§§4–11 (2026). They are envelopes, not a scan of the inside of a tunnel.
The sections within them are visual estimates. The entrances, keel and
shoulders follow the visible version of the car in research/modern/.
"""
from math import cos, sin, sqrt, pi
from surface import SIDES, arc, samples, mix, smooth, ratio, spline

# Visible package: keel treatment, mouth flare, diffuser roof height and
# outer shoulder radius (mm), skew of the internal fences (mm).
FLOORS={
    '2022-alfa-romeo-c42':    ('taper',164,269,64,78),
    '2022-alphatauri-at03':   ('taper',153,280,60,74),
    '2022-alpine-a522':       ('taper',156,276,66,79),
    '2022-aston-martin-amr22':('taper',147,269,58,66),
    '2022-haas-vf-22':        ('taper',149,265,54,76),
    '2022-mclaren-mcl36':     ('taper',146,273,57,84),
    '2022-mercedes-f1-w13':   ('taper',149,283,66,58),
    '2022-red-bull-rb18':     ('step',154,285,53,92),
    '2022-williams-fw44':     ('taper',169,277,59,80),
    '2023-alfa-romeo-c43':    ('step',164,279,63,82),
    '2023-haas-vf-23':        ('taper',156,270,61,73),
    '2023-williams-fw45':     ('step',161,283,60,81),
    '2024-alpine-a524':       ('step',155,276,57,89),
    '2024-aston-martin-amr24':('step',151,274,62,81),
    '2024-ferrari-sf-24':     ('step',149,281,55,78),
    '2024-haas-vf-24':        ('step',155,277,56,83),
    '2024-kick-sauber-c44':   ('step',153,274,65,84),
    '2024-mclaren-mcl38':     ('step',157,285,48,90),
    '2024-mercedes-f1-w15':   ('step',159,281,55,69),
    '2024-williams-fw46':     ('step',157,279,64,81),
    '2025-haas-vf-25':        ('step',154,277,59,84),
    '2025-kick-sauber-c45':   ('step',155,283,62,91),
    '2025-mercedes-f1-w16':   ('step',150,277,53,78),
    '2025-racing-bulls-vcarb-02':('step',157,286,54,93),
    '2026-alpine-a526':       ('flat',123,221,41,20),
    '2026-aston-martin-amr26':('flat',116,226,39,25),
    '2026-haas-vf-26':        ('flat',120,231,46,16),
    '2026-mclaren-mcl40':     ('flat',128,235,42,19),
    '2026-racing-bulls-vcarb-03':('flat',121,224,43,22),
    '2026-williams-fw48':     ('flat',127,219,43,24),
}


def sag(travel,total,depth):
    """Circular arc tangent to the longitudinal direction at travel=0."""
    r=(total*total+depth*depth)/(2*depth)
    return r-sqrt(max(0.,r*r-min(total,max(0.,travel))**2))


def plan(d,y):
    # The central bib and the corner cut in front of the rear tyre use
    # their own stations. Do not infer width from the radiator box.
    xf=d.wb-y
    if d.active:
        if y<=.335:
            return .364+.035*ratio(y,.150,.335)
        if y<=.349:
            return mix(.399,.699,ratio(y,.335,.349))
        return .699+.068*ratio(y,.335,d.wb-1.10)
    if y<=.350:
        return .374+sag(y+.45,.8,.119)
    if y<=.363:
        return mix(.493,.649,ratio(y,.350,.363))
    if xf>1.29:
        return .799-sag(xf-2.,d.wb-2.363,.15)
    return .799-sag(1.29-xf,.33,.114)


def keel(d,y,treatment):
    # There is a flat middle surface under the cell. The keel has its
    # own planform and expands smoothly into the shoulder of each tunnel.
    xf=d.wb-y
    if d.active:
        return mix(.069,.248,smooth((y+.30)/1.44))-.062*smooth((1.53-xf)/.435)
    spread=.151+.122*smooth((y-.55)/.84)
    if treatment=='step':
        spread+=.047*smooth((y-.765)/.178)-.027*smooth((y-1.007)/.112)
        spread+=.033*smooth((y-1.294)/.115)-.026*smooth((y-1.56)/.17)
    else:
        spread+=.026*smooth((y-.55)/1.27)
    return spread-(.174 if treatment=='step' else .162)*smooth((1.95-xf)/1.05)


def centre_height(active,y):
    # Rearward rise begins behind the actual end of the wooden strip.
    if active:
        return .190*ratio(y,.350,-.300)**1.28
    return .235*ratio(y,.600,-.450)**1.49


def section(d,y,w,package):
    treatment,flare,exit_z,radius,_=package
    flat=d.active
    xf=d.wb-y
    root=keel(d,y,treatment)
    zero=centre_height(flat,y)
    # After the straight central run, the throat opens out into a pair
    # of very broad ducts. The new floor in 2026 has no long Venturi inlet.
    if flat:
        inlet=smooth((1.77-xf)/.67)
        roof=.055+(.001*flare-.055)*inlet
        rear=ratio(y,.576,-.300)
        ceiling=mix(roof,.001*exit_z,rear)
        end=.053+.012*inlet
        radius*=.001
        wall=.358+.036*ratio(y,.15,.335)
        clearance=.048
        skirt=smooth((.74-y)/.35)
    else:
        inlet=ratio(2.-xf,0,1.04)**2
        roof=.063+(.001*flare-.063)*inlet
        rear=ratio(y,.722,-.45)
        ceiling=mix(roof,.001*exit_z,rear**1.16)
        end=(.009 if d.year==2022 else .019)+.039*inlet
        radius*=.001
        wall=.368+sag(y+.45,.8,.062)
        clearance=.066
        skirt=smooth((.91-y)/.565)
    # Blend the rolled lip into the vertical end wall. A separate narrow
    # rim stays outside the last radius behind the wheel.
    outside=mix(w-.023,wall-.005,skirt)
    edge=mix(end,clearance,skirt)
    elbow=outside-radius
    shoulder=root+.46*(elbow-root)
    curve=[]
    for f in (0.,.71,.936,1.):
        curve.append((root*f,zero))
    for f in (.055,.132,.264,.436,.63,.792,.911,1.):
        height=mix(zero,ceiling,smooth(f))
        if flat and y>.616:
            height=mix(height,max(0.,.08*(mix(root,shoulder,f)-.250)),.211*(1.-f))
        curve.append((mix(root,shoulder,f),height))
    for f in (.24,.5,.75,1.):
        curve.append((mix(shoulder,elbow,f),ceiling-.004*f*f))
    for a in arc(d.level(11,7,4),0,pi*.5)[1:]:
        curve.append((elbow+radius*sin(a),ceiling-.004-min(radius,ceiling-edge-.007)*(1.-cos(a))))
    curve.extend([(outside+.001,edge+.006),(outside+.004,edge+.001),(outside+.008,edge)])
    # Extend the undercut into an elevated deck ahead of the rear wheel.
    # This return is distinct from the arch and from the attached edge wing.
    target=max(outside+.009,w)
    for f in (.136,.416,.754,.933,1.):
        curve.append((mix(outside+.008,target,f),edge+.005*sin(pi*f)+.001*f))
    return curve


def skin(d,p,s,package):
    end=-.300 if d.active else -.450
    reach=d.wb-(1.10 if d.active else .960)
    # Use exact reference changes plus extra stations around the two
    # shoulders. Keep the corner and throat in the distant models too.
    ys={mix(end,reach,t) for t in samples(d.level(48,26,13))}
    ys.update([end,-.252,-.136,0.,.150,.314,.335,.349,.350,.363,.414,.52,.599,.600,
               .72,.767,.895,1.008,1.12,1.29,1.403,1.56,1.751,d.wb-2,d.wb-1.29,reach])
    under,top=[],[]
    for y in sorted(y for y in ys if end<=y<=reach):
        if top and y-top[-1][0][1]<.0001:
            continue
        w=plan(d,y)
        row=section(d,y,w,package)
        under.append([(s*x,y,d.floorZ+z) for x,z in row])
        # Return around the outside of the wall to avoid intersecting
        # skins at the vertical tangent of the rolled lip.
        outer=[]
        for i,(x,_,z) in enumerate(under[-1]):
            l=max(0,i-1)
            h=min(i+1,len(row)-1)
            dx=row[h][0]-row[l][0]
            dz=row[h][1]-row[l][1]
            scale=.008/max(.0001,sqrt(dx*dx+dz*dz))
            outer.append((x-s*dz*scale,y,z+dx*scale))
        top.append(outer)
    if s>0:
        d.guide['floor']=[row[0][1:] for row in top]
        d.guide['channels']=under
        d.undertray.update(exitMm=round(-end*1000),mouthMm=round((d.wb-reach)*1000),
                           section=[(round(x*1000,1),round(z*1000,1)) for x,_,z in under[0]])
    p.grid('weave',top,flip=s<0,tile=(4,14))
    p.grid('weave',under,flip=s>0,tile=(5,18),shade=lambda q,u,v:.75+.2*sin(pi*u))
    p.grid('raw',[[row[-1],other[-1]] for row,other in zip(top,under)],flip=s<0)
    for i in (0,-1):
        p.grid('carbon',[under[i],top[i]],flip=(i==0)==(s<0))
        p.hose('raw',under[i],.0028,steps=6)
    return under[-1],top[-1]

def entry(d,p,s,package,last):
    # The leading edge curls back from the central bib towards the exposed
    # floor fences. In 2026 the board, mounting foot and leading-edge devices
    # replace the long ducts in front of the sidepods.
    def throat(u,point):
        x,y,z=point
        f=abs(x/last[-1][0])
        b=ratio(abs(x),.094,.208)
        xf=(1.086+.011*f if d.active else .656+.294*f**2)
        xf=mix(.424,xf,smooth(b))
        return x,mix(y,d.wb-xf,u),z+.009*u**2*b
    lips=[[throat(u,v) for v in last] for u in samples(d.level(9,5,3))]
    upper=[[(x,y,z+.008) for x,y,z in row] for row in lips]
    p.grid('weave',lips,flip=s>0,tile=(4,4))
    p.grid('carbon',upper,flip=s<0)
    p.grid('raw',[lips[-1],upper[-1]],flip=s<0)
    p.grid('raw',[[row[-1],b[-1]] for row,b in zip(lips,upper)],flip=s<0)
    if s>0:
        d.guide['floor'].extend([r[0][1:] for r in upper[1:]])
    p.hose('raw',lips[-1][1:],.0034,steps=6)
    if d.active:
        # Fixed, thin curved leading edge devices. The external boards with
        # their own livery are attached at this same datum by modern.bodywork.
        for j in range(2):
            rows=[]
            for u in samples(d.level(14,7,3)):
                x=.316+.278*u
                h=d.floorZ+.062+(.032+.007*j)*sin(pi*u)
                y=d.wb-1.09-.028*j-.006*u
                rows.append([(s*x,y-.087*v,h+.014*j-.026*v+.009*sin(pi*v)) for v in samples(5)])
            p.grid('weave',rows,flip=s>0,tile=(1,3))
            p.grid('carbon',[[(x,y,z-.003) for x,y,z in row] for row in rows],flip=s<0)
            p.hose('raw',[row[0] for row in rows],.0023,6)
        return
    count=3 if d.form.get('fence') else 4
    for j in range(count):
        # Four in total including the outer painted scroll if fitted.
        length=(.671,.722,.608,.734)[j]
        x0=(.199,.356,.462,.621)[j]
        y0=d.wb-(.665,.701,.724,.745)[j]
        rows=[]
        for u in samples(d.level(19,10,5)):
            curve=(1.-cos(.87*pi*u))
            x=x0+(package[4]*.001*(.92+.19*j))*curve*.782
            y=y0-length*u
            low=d.floorZ+.028+.023*(1-u)**1.39+.015*sin(pi*u)
            height=(.118,.161,.182,.239)[j]
            high=d.floorZ+mix(height,.075,smooth((u-.35)/.65))+.016*sin(pi*u)
            rows.append([(s*(x+.013*f**2),y-(.074-.013*j)*f**1.41*(1-u),
                          mix(low,high,f)) for f in (0.,.16,.411,.774,1.)])
        panel(p,s,rows)
        p.hose('raw',[row[0] for row in rows],.0034,steps=6)


def panel(p,s,rows):
    back=[[(x-.004*s,y,z) for x,y,z in row] for row in rows]
    p.grid('weave',rows,flip=s<0,tile=(1,4))
    p.grid('carbon',back,flip=s>0)
    for i in (0,-1):
        p.grid('raw',[back[i],rows[i]],flip=(s<0)==(i==0))
        p.grid('raw',[[r[i] for r in rows],[r[i] for r in back]],flip=(s<0)==(i==0))


def diffuser26(d,p,s,package):
    # A single vertical fence inside each half of the diffuser. This is
    # separate from the mandatory outboard winglet at the rear corner.
    # See C3.5.8–9 and the Australian GP car presentation submissions.
    shift=package[-1]*.001
    base=.184 if d.team in ('haas','alpine') else .207
    rows=[]
    for u in samples(d.level(22,12,6)):
        y=-.293+.439*u
        x=base+shift*smooth(1.-u)
        top=d.floorZ+mix(.055,package[2]*.001,ratio(y,.576,-.300))+.003
        bottom=d.floorZ+.048+.019*(1-u)**2
        rows.append([(s*(x+.002*f),y+.016*f*(1.-u),mix(bottom,top,f))
                     for f in (0.,.058,.901,1.)])
    panel(p,s,rows)
    p.hose('graphite',[row[0] for row in rows],.0023,steps=6)
    for j in range(2):
        deck=[]
        for u in samples(d.level(22,10,5)):
            y=-.316+.438*u
            x=.349+.012*(1.-u)
            height=d.floorZ+.091+.044*j+.065*(1.-u)**1.58
            reach=(.068+.029*(1.-u))*(1.-.24*j)
            deck.append([(s*(x+f*reach),y+.019*f*f,height+.026*f*f-.015*sin(pi*f))
                         for f in samples(d.level(9,5,3))])
        top=[[(x,y,z+.004) for x,y,z in row] for row in deck]
        p.grid('weave',top,flip=s<0,tile=(1,3))
        p.grid('carbon',deck,flip=s>0)
        for k in (0,-1):
            p.grid('raw',[top[k],deck[k]],flip=(s>0)==(k==0))
        p.hose('raw',[r[-1] for r in deck],.0027,6)
        if not d.lod:
            for i in (1,9,16):
                x,y,z=deck[i][-2]
                p.rod('graphite',(x,y,z+.001),(s*.356,y,z-.032),.003,steps=6)


def floor_edge(d,p,s):
    if d.active:
        # Three lips in the wheel cut-out. No long 2022 edge rail.
        for i in range(3):
            rows=[]
            for u in samples(d.level(17,9,4)):
                y=.358+.434*u
                w=plan(d,y)
                x0=.435+.052*i+.133*smooth(u/.86)
                x1=mix(x0,w-.017,.40)
                h=d.floorZ+.054+.0045*i+.006*sin(u*pi)
                rows.append([(s*mix(x0,x1,f),y-.006*f,h+.012*f*f) for f in (0.,.25,.78,1.)])
            p.grid('weave',rows,flip=s<0)
            p.grid('carbon',[[(x,y,z-.003) for x,y,z in row] for row in rows],flip=s>0)
            p.hose('raw',[r[-1] for r in rows],.0024,6)
        return
    # The edge wing starts clear of the wheel and tapers at the diffuser
    # throat. It follows the real varying floor width, including on the W13.
    start=.703
    stop=d.wb-1.709
    rows=[]
    for u in samples(d.level(38,18,8)):
        y=mix(start,stop,u)
        w=plan(d,y)
        height=d.floorZ+(.020 if d.year==2022 else .033)+.038*u*u
        size=.021+.046*(1.-cos(pi*u))*.5
        row=[(s*(w-size+size*f),y-.033*f*u,height+.01*f+.015*sin(pi*f)*(u-.4))
             for f in samples(7)]
        rows.append(row)
    p.grid('weave',rows,flip=s<0,tile=(1,7))
    p.grid('carbon',[[(x,y,z-.004) for x,y,z in row] for row in rows],flip=s>0)
    p.hose('raw',[r[-1] for r in rows],.0025,6)
    if d.lod!=2:
        for i in range(6):
            row=rows[round((len(rows)-1)*(i+.64)/6)]
            x,y,z=row[2]
            p.rod('graphite',(x,y,z),(x-s*.017,y-.021,d.floorZ+.014),.0038,steps=6)
            if not d.lod:
                p.rod('alloy',(x,y,z-.001),(x,y,z+.002),.0029,steps=7)
    if d.year>=2023 or d.team in ('red-bull','mclaren'):
        # Short metal skate below the outer entry of the rear tyre cut.
        path=[]
        for t in samples(d.level(14,8,4)):
            y=.467+t*.36
            x=plan(d,y)-.061-.011*sin(pi*t)
            path.append([(s*x,y,d.floorZ+h) for h in (.007+.014*abs(2*t-1)**3,.051)])
        panel(p,s,path)
        p.hose('brushed',[r[0] for r in path],.0025,steps=6)

def plank(d,p):
    """10 mm plank with real inspection bores, bevels and recessed skids.

    The first 50 mm bores off-centre occur in mirrored pairs. The central
    2026 bores use the permitted location ranges with estimated bulkheads.
    """
    aft=.350 if d.active else .600
    bevel=.100 if d.active else .150
    front=d.wb-.430
    z=d.floorZ
    radius=.017 if d.active else .025
    # The positions defined using C-C or PU mounting faces remain an
    # estimate with explicit datums rather than a claimed factory location.
    if d.active:
        bores=[(d.wb-.50,0.),(d.headY+.635,0.),(.645,0.)]
    else:
        bores=[(d.wb-.50,0.),(d.wb-1.08,.075),(.906,0.)]
        if d.year==2022:
            bores.append((d.wb-1.83,.075))
    d.undertray.update(plankStartMm=430,plankAftMm=round(aft*1000),
                       boresMm=[[round(y*1000,1),round(x*1000,1),round(2000*radius)]
                                for y,a in bores for x in ((-a,a) if a else (0.,))])
    def breadth(y):
        dx=front-y
        w=.125
        # A 2 m tangent fillet at the rearward end of the nose taper.
        if dx<.450:
            if dx<.070:
                w=.075+.05*dx/.26
            else:
                w-=2.-sqrt(4.-(.450-dx)**2)
            if dx<.020:
                w+=sqrt(.025**2-(.025-dx)**2)-.0245
        if d.active and y<1.38:
            if y>1.221:
                w-=2.-sqrt(4.-(1.38-y)**2)
            else:
                w=.05+.075*(y-aft)/.95
        return w
    def low(y):
        return z-.010+.006*(ratio(y,aft+bevel,aft)+ratio(y,front-.012,front))
    rows=sorted({aft,aft+bevel,1.221,1.30,1.38,front-.450,front-.35,front-.26,front-.155,
                 front-.070,front-.020,front-.012,front-.008,front-.003,front}|
                {y+radius*cos(a) for y,_ in bores for a in arc(d.level(16,10,6),0,pi)})
    # Each bore has true topology around the full circumference. Partition
    # sheets into strips between its analytic half circles.
    def cuts(y,at):
        if not at:
            return []
        r=sqrt(max(0.,radius**2-(y-at[0])**2))
        return [(x-r,x+r) for x in ((-at[1],at[1]) if at[1] else (0.,))]
    for a,b in zip(rows,rows[1:]):
        at=next((hole for hole in bores if abs(.5*(a+b)-hole[0])<radius),None)
        for upper in (False,True):
            def bands(y):
                w=breadth(y)-(0. if upper else .012)
                xs=[-w]+[v for pair in cuts(y,at) for v in pair]+[w]
                return [[(x,y,z if upper else low(y)) for x in xs[i:i+2]] for i in range(0,len(xs),2)]
            for left,right in zip(bands(a),bands(b)):
                p.grid('plank',[left,right],flip=not upper,
                       uv=lambda q,u,v:((q[0]+.125)*4,(q[1]-aft)/(front-aft)))
    for s in SIDES:
        path=[[(s*(breadth(y)-.012),y,low(y)),(s*breadth(y),y,z-.004),(s*breadth(y),y,z)]
              for y in rows]
        p.grid('plank',path,flip=s>0)
    for y in (aft,front):
        p.grid('plank',[[(s*breadth(y),y,h) for s in SIDES] for h in (z-.004,z)],flip=y==front)
    for y,dx in bores:
        for x in ((-dx,dx) if dx else (0.,)):
            n=d.level(38,23,12)
            lip=radius+(.016 if d.active else .011)
            p.lathe('brushed',(x,y,z),[(-.010,lip),(-.01045,lip-.002),(-.01045,radius+.001),
                                       (-.0096,radius),(-.0001,radius)],n,axis='z',flip=True)
            if not d.lod:
                for a in arc(6)[:-1]:
                    at=(x+(lip-.004)*cos(a),y+(lip-.004)*sin(a))
                    p.rod('graphite',(*at,z-.0109),(*at,z-.0098),.002,steps=6)
    if not d.lod:
        for s in SIDES:
            for y in (.806,1.12,1.461,d.wb-1.642,d.wb-.91,d.wb-.737):
                x=s*.059
                p.rod('steel',(x,y,z-.01024),(x,y,z-.009),.008,steps=10)
                p.rod('raw',(x,y,z-.01058),(x,y,z-.01012),.0035,steps=6)


def modern_floor(d,p):
    package=FLOORS[d.id]
    d.undertray={'keel':package[0],'diffuserFencesPerSide':int(d.active),
                 'entryFencesPerSide':0 if d.active else 4}
    for s in SIDES:
        lower,_=skin(d,p,s,package)
        entry(d,p,s,package,lower)
        if d.active:
            diffuser26(d,p,s,package)
        floor_edge(d,p,s)
    plank(d,p)
