"""Historic forebodies, blade planforms and attachments in the Blender frame.

RF-3D-01/02/04/05/06, RNF-02/03/04, SRS §§7.2–7.3, ADR-001.
The measured stations live in forms. The extra shape choices and their
photo indices are kept in research/front76. Lengths below are in metres.
"""
from functools import lru_cache
from math import sin, pi

from design import HERE, load
from forebody import land_pylon, ring_at, support
from frontdatum import box, slew
from hinges import stacked_blade
from surface import SIDES, mix, ratio, samples, smooth
from wings import endplate, foil_thickness, front_section, half_span, outline, plate_window, section


@lru_cache(maxsize=9)
def profiles(year):
    return load(HERE/'research'/'front76'/f'{year}.json')


# Cross-section exponents at the root and shoulder. The fore/aft offsets
# describe the roll of the crown and taper from the axle to the tip.
NOSES = {
    'box':      (.42, .50, -5,  .021),
    'wedge':    (.52, .63, -3, -.018),
    'spade':    (.55, .50, -7,  .057),
    'oval':     (.68, .84,  4,  .012),
    'point':    (.74, .82, -4, -.068),
    'ellipse':  (.82, .97,  7, -.029),
    'shoulder': (.66, .76,  4,  .029),
    'blunt':    (.49, .56,  1,  .042),
}


def shape(d,row,tip):
    """Blend shoulder curvature down the nose while retaining the datum rings.

    The root of the removable part, the two 150/50 mm reference sections
    and the centre of the painted pole keep their measured beam and height.
    The midspan of the long quarter panels gets its own radius and taper.
    """
    card=profiles(d.year)[d.id]
    k0,k1,crown,taper=NOSES[card['nose']]
    length=tip-d.wb-.15
    out=[]
    for y,width,bottom,top,power in row:
        if y<d.wb+.1499:
            out.append((y,width,bottom,top,power))
            continue
        x=tip-y
        u=ratio(x,.150,length)
        weight=sin(pi*u)**2
        k=mix(k1,k0,smooth(ratio(x,.085,length)))
        power=mix(power,k,.79*smooth(x/.052))
        width*=1+weight*taper
        top+=weight*crown*.001
        # The rolled return often retains most of its beam until the last
        # few centimetres. Keep its terminal section small and fully closed.
        width*=1+sin(pi*ratio(x,.0,.050))**2*taper*1.65
        out.append((y,width,bottom,top,power))
    return out


# Normalised stations in the free span. Each row gives chord, flap chord
# and flap trailing height factors at root, shoulder, centre and endplate.
# The sweep, gull angle, actual rise and span come from each chassis.
PLAN = {
    # Contour at Monaco. Short at the tub, opens into the high outboard section.
    'scallop':  ((1,1,1,1),(.24,.25,.96,1),(.16,.18,.98,1)),
    'parallel': ((1,1,1,1),(.95,1,1,1),(.87,.98,1,.96)),
    'clipped':  ((1,1,.99,.96),(.69,.94,1,.91),(.52,.92,1,.83)),
    'bow':      ((.98,.96,.93,1),(.82,1,1.02,.92),(.61,.93,1,.79)),
    'keel':     ((1,.96,.95,1),(.63,.91,1,.95),(.47,.87,1,.81)),
    'twin':     ((1,.94,.89,1),(.53,.87,1,.91),(.39,.89,1,.73)),
    'fan':      ((1,.94,.93,.99),(.58,.93,1,.86),(.54,.91,1,.71)),
    'arch':     ((.92,.98,.99,1),(.56,.82,1,.94),(.31,.77,1,.84)),
    'gull':     ((.86,.97,1,1),(.41,.84,1,.96),(.26,.86,1,.79)),
}


def span_shape(kind):
    return tuple(zip((0,.22,.59,1),*PLAN[kind]))


def blade(d,kind,half,root,x):
    """Local chord plane. Compute the same surface for the wing and carrier feet."""
    lead,h=front_section(d,abs(x)/half)
    t=ratio(abs(x),root,half)
    factor=slew(span_shape(kind),t,1)
    if kind=='gull':
        factor*=.79+.21*smooth(ratio(abs(x)/half,.115,.305))
    elif kind=='arch':
        factor*=.83+.17*smooth(ratio(abs(x)/half,.145,.55))
    chord=d.form['chord']*factor
    rise=d.form.get('mainRise',.043)
    rise*=.93+.07*sin(pi*t)
    bounds=box(d.year,d.floorZ)
    if bounds:
        h=max(h,bounds[0]+max(0.,max(chord*(foil_thickness(f,.096)+.136*f*(1-f))-rise*f
                                     for f in samples(20)))+.001)
        rise=min(rise,bounds[1]-h-.047)
    return (x,lead,h,chord,rise)


def surface_point(col,f,side=0,flap=False):
    x,y,z,ch,h=col
    depth,camber=(.066,.031) if flap else (.096,.034)
    return (x,y-ch*f,z+h*f+ch*(side*foil_thickness(f,depth)-4*camber*f*(1-f)))


def root_span(d,kind,half):
    # The moving flap starts outside the pylons. On a low nose there is
    # room for the section of the monocoque at the rear lip, too.
    if kind=='gull':
        return half*.306
    if kind=='fan':
        return d.form['pylonFoot']+d.form['pylonW']+.013
    if kind in ('twin','keel'):
        width=d.form.get('pylonX',d.form.get('split',.078))+d.form.get('pylonW',.017)
        return min(.225,max(.112,width+.019))
    y,h=front_section(d,0.)
    widths=[ring_at(d,y-d.form['chord']-f*d.form['flapChord'])[1] for f in (0,.5,1)]
    return max(.106,max(widths)+.006)


def flap(d,kind,half,root,main):
    x,lead,h,ch,rise=main
    t=ratio(abs(x),root,half)
    shape=span_shape(kind)
    length=d.form['flapChord']*slew(shape,t,2)
    height=d.form['flapRise']*slew(shape,t,3)
    if kind=='scallop':
        shoulder=smooth(ratio(t,.07,.622)**1.68)
        length=d.form['flapChord']*(.28+.72*shoulder)
        height=d.form['flapRise']*(.119+.881*shoulder)
    # Reserve room for the inner bulge of the front tyre and the heel of
    # the endplate. Relieve the last shoulder before the wheel face.
    room=lead-ch-d.wb-d.radF-.076
    relief=smooth((abs(x)-.5*(d.axles[0]-d.tyreF)+.137)/.125)
    length=mix(length,min(length,max(.053,room)),relief)
    upper=box(d.year,d.floorZ)
    if upper:
        height=min(height,upper[1]-h-rise-.028)
    overlap=min(.021,.097*length+.002)
    return (x,lead-ch+overlap,h+rise+.012,length+overlap*.62,height)


def carriers(d,wing,kind,half,root):
    """Fix the wing to the actual section, including the widely splayed Minardi feet."""
    cfg=d.form
    tip=d.tip[0]
    single=kind=='keel'
    width=cfg.get('pylonW',.034 if single else .016)
    axis=cfg.get('pylonX',cfg.get('split',.071))
    foot=cfg.get('pylonFoot',axis)
    for s in ((1,) if single else SIDES):
        x=-.5*width if single else s*foot
        col=blade(d,kind,half,root,x)
        first=surface_point(col,.162)
        last=surface_point(col,.847)
        head=min(tip-cfg.get('pylonSetback',.057),col[1]-.016)
        span=min(.213,col[3]*.71)
        cap=[]
        for y in (head-span,head):
            # Centre the blade about the keel. With twin blades leave
            # enough beam above each top end for the rounded outer skin.
            xi=-width*.5 if single else s*axis
            cap.append(land_pylon(d,xi,y,.018,width+.002))
        shade=cfg.get('pylonTone','nose')
        support(d,wing,[first,last,*cap],s,shade,width,bow=cfg.get('pylonBow',0))
        if d.lod==0:
            # Narrow radiused base flange. Its centreline follows the
            # upper surface, instead of a straight chord through the foil.
            for flank in (0.,1.):
                line=[]
                for f in samples(12):
                    stem=x+s*width*flank
                    seat=blade(d,kind,half,root,stem)
                    line.append(surface_point(seat,mix(.225,.689,f),1))
                wing.hose(shade,line,min(.004,width*.24),6)


def saddle(d,wing,kind,half,root):
    """Blend a low wing into the underside of the detachable nose.

    In a frontal view of the Tyrrell 019 the swept roots and the bottom
    of the nose meet above the road. They are one continuous load path.
    Use a flush saddle where the measured photo sections leave a gap.
    """
    peak=blade(d,kind,half,root,0.)
    start=max(.084,(peak[1]-d.tip[0]+.021)/peak[3])
    if start>=.77:
        return
    rows=[]
    for u in samples(d.level(14,8,5)):
        f=mix(start,.815,u)
        y=peak[1]-peak[3]*f
        _,width,lo,_,_=ring_at(d,y)
        z=surface_point(peak,f)[2]
        rail=min(root*.82,width*.685)*(.75+.25*sin(pi*u))
        upper=land_pylon(d,rail,y,.011)[2]
        # Keep the foot in the mainplane at all longitudinal stations.
        shoulder=max(z+.002,upper)
        rows.append((y,z,rail,shoulder,lo))
    if max(lo-z for _,z,_,_,lo in rows)<-.004:
        return
    cross=[]
    for y,z,w,h,lo in rows:
        corners=[(w*.98,z),(w*1.03,mix(z,h,.17)),(w*.93,mix(z,h,.58)),
                 (w,h),(-w,h),(-w*.93,mix(z,h,.58)),(-w*1.03,mix(z,h,.17)),(-w*.98,z)]
        cross.append([(x,y,v) for x,v in corners+corners[:1]])
    wing.grid('nose',cross,wrap=True)
    wing.poly('nose',cross[0][:-1],flip=True)
    wing.poly('nose',cross[-1][:-1])


def end(d,wing,s,half,main,leaf):
    """Traced side plate. Match its foot to the blade, including the 1995 step."""
    mount=(s*half,d.wingY-.214,.145)
    plate=d.part('front_wing_ep_'+('r' if s>0 else 'l'),mount,wing)
    x,y,z,ch,h=main
    bottom=min(d.form.get('plateBottom',.043),z-.019)
    high=max(d.form['plateTop'],leaf[2]+leaf[4]+.026)
    if d.year<1995:
        high=min(high,d.radF+d.lipRadius-.004)
    else:
        bound=box(d.year,d.floorZ)
        bottom=max(bottom,bound[0]+.005)
        high=min(bound[1]-.004,max(high,bottom+.127))
    heel=max(leaf[1]-leaf[3]-.062,d.wb+d.radF+.023)
    lead=y+.011
    poly=outline(d,'fbContour',[(heel,bottom),(lead,high)])
    endplate(plate,'frontEnd',s,half+.006,poly)
    if d.lod==2:
        return poly
    # Return flange on the inboard face. Follow the traced foot instead
    # of extending a horizontal shelf across a deflected leading corner.
    low=bottom+.0055
    space=plate_window(poly,low)
    if space:
        back,front=space
        foot=[]
        for t in samples(d.level(14,7,3)):
            pos=mix(front,back,t)
            reach=.011+min(.039,ch*.098)*sin(pi*t)**.66
            foot.append([(s*(half-.002),pos,low),
                         (s*(half-.009),pos,low-.002),
                         (s*(half-reach),pos,low-.002)])
        plate.grid('raw',foot,flip=s<0)
        plate.hose('carbon',[r[-1] for r in foot],.00145,5)
    # Adjuster arc and captive retainers centred inside the photographed
    # cheek. A slot in the mounting arc follows the pitch axis of the flap.
    if not d.lod:
        for col,flap_foil,t in ((main,False,.211),(main,False,.813),(leaf,True,.38)):
            _,py,pz=surface_point(col,t,flap=flap_foil)
            rail=plate_window(poly,pz)
            if not rail:
                continue
            py=max(rail[0],min(rail[1],py))
            plate.rod('graphite',(s*(half+.005),py,pz),(s*(half+.007),py,pz),.0076,steps=10)
            plate.rod('alloy',(s*(half+.006),py,pz),(s*(half+.008),py,pz),.0042,steps=6)
        _,py,pz=surface_point(leaf,.71,flap=True)
        arc=[]
        for u in samples(10):
            h=pz+(u-.5)*.043
            strip=plate_window(poly,h)
            if strip:
                p=py+(h-pz)*leaf[4]/leaf[3]+.002*(2*u-1)**2
                arc.append((s*(half+.006),max(strip[0],min(strip[1],p)),h))
        if len(arc)>2:
            plate.hose('graphite',arc,.0026,6)
            a,b,c=arc[len(arc)//2]
            plate.rod('alloy',(a,b,c),(a+s*.002,b,c),.00465,steps=6)
    return poly


def join_slot(d,wing,main,leaf):
    """Bridge the slot with slim vertical brackets at real blade stations."""
    for u in (.025,.49,.966):
        j=round(u*(len(main)-1))
        a=surface_point(main[j],.848)
        b=surface_point(leaf[j],.263,flap=True)
        wing.rod('graphite',a,b,.0056,.0048,steps=6,oval=.41,hint=(1,0,0))
    if d.lod==0:
        wing.hose('raw',[surface_point(c,1,1,True) for c in leaf],.00146,5)


def front(d):
    kind=profiles(d.year)[d.id]['wing']
    wing=d.part('front_wing',(0,d.wingY-.097,.122))
    half=half_span(d)
    root=root_span(d,kind,half)
    marks=[half*st[0] for st in d.form['frontStations']]
    centre={root*q for q in samples(d.level(11,7,4))}
    centre.update(x for x in marks if 0<x<root)
    centre.update(-x for x in list(centre))
    mid=[blade(d,kind,half,root,x) for x in sorted(centre)]
    section(wing,mid,'frontWing',t=.096)
    span={mix(root,half,t) for t in samples(d.level(24,12,6))}
    span.update(x for x in marks if root<x<half)
    for s in SIDES:
        main=[blade(d,kind,half,root,s*x) for x in sorted(span)]
        shade=d.form.get('leftWing' if s<0 else 'rightWing')
        section(wing,main,shade or d.finish.side('@frontWing',s),fwd=s<0,reverse=s<0,
                t=.096,window=(root,half))
        untuned=[flap(d,kind,half,root,c) for c in main]
        clearance=min(.012,max(.0085,d.form['flapChord']*.051))
        leaf,gap=stacked_blade(main,untuned,True,clearance)
        colour=d.form.get('flapTone',shade or d.finish.side('frontWing',s))
        if d.paint_flap:
            colour=d.finish.side('@frontFlap',s)
        section(wing,leaf,colour,fwd=s<0,reverse=s<0,detail=True,window=(root,half),
                t=.066,camber=.031)
        if d.lod<2:
            join_slot(d,wing,main,leaf)
        poly=end(d,wing,s,half,main[-1],leaf[-1])
        if s>0:
            d.aero_section['front']={'profile':main,'leaves':[leaf],'elements':2,
                                     'gapsMm':[gap],'plate':poly}
    if kind in ('fan','keel','twin'):
        carriers(d,wing,kind,half,root)
    else:
        saddle(d,wing,kind,half,root)
