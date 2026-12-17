"""Cambered, swept multi-element aero surfaces. Pivots remain movable in all LODs."""
from math import pi, tau, sin, cos, sqrt
from surface import SIDES, arc, samples, ratio, mix, sat, smooth, spline
import frontdatum


def foil_thickness(f,t):
    """Half thickness at a chord fraction, including a finite trailing lip."""
    return 5*t*(.2969*sqrt(f)-.1260*f-.3516*f*f+.2843*f**3-.1015*f**4)+.0036


# Fitted underside at the same chord stations used for the actual triangles.
# Includes the in-between points needed after decimation of the leading edge.
_LOWER=tuple((f,foil_thickness(f,.096)+.136*f*(1-f))
             for f in samples(32))


def section(part,columns,top,under='carbon',t=.09,camber=.034,fwd=False,reverse=False,detail=False,
            band=None,window=None,projection=None,slot=False,neutral=False,span_uv=None):
    """Columns are [x, leading y, leading z, horizontal chord, rise].
    Inverted foil, cosine spacing on both sides at the leading edge and a closed thin trailing edge.
    """
    d=part.build
    count=d.level(10,6,3) if not detail else d.level(6,4,2)
    if slot:
        # Match the closed and moving sections used by hinges.skin, down to
        # the small leading radius. Simplify the span instead in distant LODs.
        count=10
    span=len(columns)
    u=[.5-.5*cos(a) for a in arc(count,0,pi)]
    def at(a,f,side):
        x,y,z,ch,h=a
        thick=foil_thickness(f,t(a) if callable(t) else t)
        return (x,y-ch*f,z+h*f+ch*(side*thick-4*camber*f*(1-f)))
    up=[[at(a,f,1) for a in columns] for f in u]
    low=[[at(a,f,-1) for a in columns] for f in u]
    if neutral:
        def cross(sign):
            return [[frontdatum.neutral_skin(a,f,z,at(a,sat(f),sign)) for a in columns]
                    for f,z in frontdatum.surface(d.lod,sign>0)]
        up,low=cross(1),cross(-1)
    def upper(p,u,v):
        if span_uv:
            return span_uv(p,v,True)
        if projection and 2004<=d.year<=2009:
            # A painted sign spanning both fixed blades reads from the front
            # as well as from behind. Reverse X only on the camera-facing side.
            extent,bottom,top=projection
            return (ratio(p[0],extent,-extent),ratio(p[2],bottom,top))
        if neutral:
            v=frontdatum.surface(d.lod,True)[round(v*(len(up)-1))][0]
        if window:
            u=ratio(abs(p[0]),*window)
        if band:
            i,n=band
            # Sample by chord instead of by vertex index (cosine spacing).
            # The leading edge of blade one maps to the bottom of the motif.
            v=(i-1+.5-.5*cos(v*pi))/n
        return (u if reverse else 1-u,v)
    def lower(p,u,v):
        if span_uv:
            return span_uv(p,v,False)
        if projection:
            extent,bottom,top=projection
            return (ratio(p[0],-extent,extent),ratio(p[2],bottom,top))
        if window:
            u=ratio(abs(p[0]),*window)
        if band:
            i,n=band
            v=(i-1+.5-.5*cos(v*pi))/n
        return (1-u if reverse else u,v)
    part.grid(top,up,flip=not fwd,uv=upper)
    part.grid(under,low,flip=fwd,uv=lower)
    if neutral:
        # The inboard edge is rounded. Do not triangulate the duplicate
        # vertex along the blade's common leading point.
        joined=next(i for i,a in enumerate(columns) if frontdatum.blend(a[0])>0)
        part.poly('carbon',[low[0][joined-1],low[0][joined],up[0][joined]],flip=not fwd)
        part.grid('carbon',[low[0][joined:],up[0][joined:]],flip=not fwd)
    else:
        part.grid('carbon',[low[0],up[0]],flip=not fwd)
    part.grid('raw',[low[-1],up[-1]],flip=fwd)
    for k in ((-1,) if neutral else (0,-1)):
        cap=[row[k] for row in up]+[row[k] for row in reversed(low)]
        part.poly('graphite',cap,flip=(k<0)==fwd)
    return up


def outline(d,field,polygon):
    """Replace a silhouette in the local plane of an existing attachment.
    Traces run from aft to fore and from bottom to top in [0,1]. Winding is
    evaluated after fitting. The same trace is used for either side and all LODs.
    """
    curve=d.form.get(field)
    if not curve:
        return polygon
    yr,zr=zip(*polygon)
    if (len(curve)<3 or not all(0<=u<=1 and 0<=v<=1 for u,v in curve)
            or any(a==b for a,b in zip(curve,curve[1:]+curve[:1]))):
        raise ValueError(f'{d.id}: bad {field} endplate profile')
    return [(mix(min(yr),max(yr),u),mix(min(zr),max(zr),v)) for u,v in curve]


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
    # This return is part of the outer silhouette. Omitting it shortens
    # the measured span by ~5.6 mm and drops the crest on a camera change.
    part.hose(side(mat,s),outer,.0029,5,closed=True)


def plate_window(poly,z):
    """Return the broadest horizontal strip inside a hand-traced cheek.

    The rear upper corner often has an open notch and the foreground
    bracket must not bridge it. Use line intersections instead of the
    rectangular bounds used by the uncut designs.
    """
    cuts=sorted(mix(a[0],b[0],(z-a[1])/(b[1]-a[1]))
                for a,b in zip(poly,poly[1:]+poly[:1])
                if min(a[1],b[1])<=z<max(a[1],b[1]))
    spans=[(a+.006,b-.006) for a,b in zip(cuts[::2],cuts[1::2]) if b-a>.016]
    return max(spans,key=lambda ab:ab[1]-ab[0]) if spans else None


def plate_fittings(d,wing,s,x,poly,width):
    """Position lights, louvres, combs and fasteners on a traced rear plate.

    All insets are in metres from the actual contour. The treatment is
    opt-in, leaving the early flat plates and the curved 2022+ wing alone.
    """
    spec=d.form['plateHardware']
    cap=max(z for y,z in poly)
    if d.lod<2 or d.form['louvres']:
        down,run,pitch,fall=spec['vents']
        for i in range(d.form['louvres'] if d.lod<2 else 1):
            z=cap-down-pitch*i
            lower=plate_window(poly,z-fall)
            upper=plate_window(poly,z)
            if not (lower and upper):
                raise ValueError(f'{d.id} louvre outside traced rear endplate')
            end=min(upper[1],lower[1]+.014)
            start=max(end-run,lower[0],upper[0])
            if end-start<.009:
                raise ValueError(f'{d.id} rear slot too short')
            wing.rod('matte',(s*(x+.0015),start,z-fall),(s*(x+.0015),end,z),.0032,steps=6)
    if d.year>=2017 and spec.get('comb'):
        bottom,top,lean,qty,spacing=spec['comb']
        top_range=plate_window(poly,top)
        toe_range=plate_window(poly,bottom)
        if not (top_range and toe_range):
            raise ValueError(f'{d.id} rear comb outside plate')
        # Cant to the rear as each narrow fin climbs into the shoulder.
        joint=min(top_range[1]-.02,toe_range[1]-.02-lean)
        gap=min(spacing,(joint-max(top_range[0],toe_range[0]-lean))/max(1,qty-1))
        if gap<.019:
            raise ValueError(f'{d.id} insufficient space for rear comb')
        for j in range(qty):
            y=joint-j*gap
            panel=[(y,top),(y+.018,top-.004),(y+.016+lean,bottom),(y+lean,bottom+.006)]
            wing.slab('raw',[(s*(width(v)-.001),u,v) for u,v in panel],(s*.009,0,0),flip=s>0)
    if d.year>=2019:
        offset,length=spec['light']
        bottom=cap-offset-length
        samples=[(bottom+t*length) for t in (0.,.25,.5,.75,1.)]
        aft=[plate_window(poly,z) for z in samples]
        if not all(aft):
            raise ValueError(f'{d.id} missing light rail support')
        points=[(s*(width(z)+.001),row[0],z) for row,z in zip(aft,samples)]
        wing.hose('brake',points,.0069,steps=d.level(9,7,5))
    if not d.lod:
        z=cap-spec.get('fastenerInset',.028)
        band=plate_window(poly,z)
        if not band:
            raise ValueError(f'{d.id} rear wing fastener outside traced panel')
        for j in range(5):
            y=mix(*band,.087+.204*j)
            wing.rod('brushed',(s*(x-.004),y,z),(s*(x+.003),y,z),.0036,steps=7)


def half_span(d):
    if 2009<=d.year<=2021:
        from frontfence import fence_x
        return fence_x(d)
    return d.wingF/2-.006-d.form.get('shoeSpan',0)


def front_section(d,u):
    return frontdatum.envelope(d,raw_front,u,half_span(d))


def raw_front(d,u):
    y=d.year
    # y and z of the nose of the mainplane. X from centre line to endplate.
    if 'frontStations' in d.form:
        # Cross-sections [fraction of half span, setback from tip, height],
        # both values in metres. Preserve the crests and tangency at pylons.
        stations=d.form['frontStations']
        return d.wingY-frontdatum.slew(stations,u,1),frontdatum.slew(stations,u,2)
    if d.feature('anhedral-wing'):
        start=d.tip[1]-.041
        t=sat((u-.122)/.188)
        return (d.wingY-.038*u-.11*(1-t),mix(start,.086,t)+.008*u*u)
    if d.feature('arched-front-wing'):
        start=d.tip[1]-.045
        t=smooth((u-.124)/.442)
        return (d.wingY-.028*u-.045*(1-t),mix(start,.078,t)+.012*u*u)
    if y<=1994:
        return (d.wingY-d.form.get('frontSweep',.009)*u,d.form.get('aeroDepth',.072)+.006*u*u)
    if y<=2000:
        return (d.wingY-d.form.get('frontSweep',.022)*u,d.form.get('aeroDepth',.083)+.014*u*u)
    if y<=2008:
        centre=d.form.get('frontCentre',.098 if y>=2005 else .087)
        edge=d.form.get('frontEdge',.175 if y>=2005 else .144)
        # 2001 central exemption followed by the two valleys of the W wing.
        height=mix(centre,edge,smooth((u-.137)/.331))
        if d.feature('w-wing'):
            h=d.form.get('saddle',.046)
            height=centre+h*(1-smooth(u/.221))+(edge-centre)*smooth((u-.213)/.319)
        return (d.wingY-d.form.get('frontSweep',.046)*u,height)
    if y<=2016:
        return (d.wingY-d.form.get('frontSweep',.053)*u**1.4,.09-.028*smooth((u-.21)/.39)+.052*smooth((u-.641)/.19))
    if y<=2021:
        return (d.wingY-d.form.get('frontSweep',.18)*smooth(u),.111-.045*smooth((u-.11)/.34)+.031*smooth((u-.65)/.28))
    raise ValueError(f'{d.id} requires measured front stations')


def tusk(d,wing,s,half):
    """FW26. Each cheek of the short crash structure turns down into a
    continuous curved blade above the centre of the mainplane."""
    end=d.wingY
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
    if d.year<=1982 and d.form.get('shovel'):
        from heritage import shovel
        return shovel(d)
    if 1988<=d.year<=1996:
        from classic_front import front
        return front(d)
    if 1998<=d.year<=2009:
        from wing98 import front
        return front(d)
    if 2015<=d.year<=2021:
        from wing15 import front
        return front(d)
    from hinges import stacked_blade, sample
    y=d.year
    wing=d.part('front_wing',(0,d.wingY-.097,.122))
    half=half_span(d)
    # Flaps share the outer endplate's count, except the 250 mm neutral zone.
    flap_count=d.form.get('flaps',1 if y<=1996 else 2 if y<=2005 else 3 if y<2013 else 5 if y<2019 else 4)
    if y<1993 and d.nose in ('low','flat') and 'flaps' not in d.form:
        flap_count=1
    main_chord=d.form.get('chord',.27 if y<=2000 else .229 if y<=2013 else .184)
    regulated=2009<=y<=2021
    bounds=frontdatum.box(y,d.floorZ)
    gap=.118 if y<2009 else frontdatum.HALF
    if d.feature('bridge-wing'):
        gap=.184
    if d.feature('anhedral-wing'):
        gap=.077
    elif regulated:
        import frontfence
        frontdatum.centre(d,wing,d.form.get('centreTone','carbon'))
    else:
        centreline=arc(d.level(16,8,4),-gap,gap) if d.feature('w-wing') else (-gap,0,gap)
        rise=d.form.get('mainRise',.029 if y<1993 else .043 if y<2000 else .059)
        if y<=1992:
            main_chord=d.form.get('chord',.252)*.975
        section(wing,[(x,*front_section(d,abs(x)/half),main_chord,rise) for x in centreline],'frontWing',t=.103)
        if d.feature('first-slot'):
            section(wing,[(x,d.wingY-main_chord+.021,front_section(d,abs(x)/half)[1]+.058,
                           .095,.026) for x in centreline],'frontWing',t=.066)
    inner=gap if regulated else gap-.002
    for s in SIDES:
        points=samples(d.level(30,14,7))
        if 'frontStations' in d.form:
            points=sorted(set(points+[ratio(half*q[0],inner,half) for q in d.form['frontStations']]))
        if regulated:
            points=sorted(set(points+[ratio(gap+q,inner,half) for q in (.021,.042,.063,.084)]))
            points=sorted(set(points+[ratio(x,inner,half) for x in frontfence.stations(d)]))
        elif y>=2001:
            points=sorted(set(points+[ratio(x,inner,half) for x in (.184,.228,.25)]))
        if d.feature('anhedral-wing'):
            points=sorted(set(points+[ratio(half*q,gap-.002,half) for q in (.122,.31)]))
        def wing_col(t,index):
            a=s*mix(inner,half,t)
            pos=abs(a)/half
            at,h=front_section(d,pos)
            rise=d.form.get('mainRise',.029 if y<1993 else .043 if y<2000 else .059)
            chord=main_chord*(1-.136*sin(t*pi)+.041*t)
            if y<=1992:
                chord=d.form.get('chord',.252)*(.975+.025*t)
            if bounds:
                rise=frontdatum.rise_limit(h,rise,bounds[1],flap_count)
            if regulated:
                weight=frontdatum.blend(a)
                chord=mix(frontdatum.CHORD,chord,weight)
                upper=frontfence.height(d,a,half)
                rise=min(rise,max(.003,.71*(upper-h-.015*flap_count)))
                rise=mix(frontdatum.RISE,rise,weight)
                if y<=2016:
                    # The 150 mm inboard band limits the longitudinal
                    # projection. Keep the roots aligned on the same swept
                    # path and let the planform diverge near the tyre.
                    fan=smooth((abs(a)-.324)/.188)
                    chord=mix(at-d.wingY+frontdatum.CHORD,chord,fan)
                    rise=mix(d.floorZ+frontdatum.LOW_TE+.0009775-h,rise,fan)
                    # Preserve the section thickness in the trough. Check
                    # both the morph from Drawing 7 and the inverted foil.
                    nominal=min(rise*f-chord*q for f,q in _LOWER)
                    neutral=min(rise*f+z-frontdatum.LE-frontdatum.RISE*f
                                for f,z in frontdatum.surface(0,False))
                    need=bounds[0]+.00025-mix(neutral,nominal,weight)
                    h=max(h,need if weight>.002 else h)
            if index==0:
                return a,at,h,chord,rise
            width=d.form.get('flapChord',.151 if flap_count==1 else .199 if flap_count==2 else .254)
            flow=.097 if y<2006 else .158 if y<2019 else .123
            flow=d.form.get('flapRise',flow)
            flow*=.76+.215*sin(t*pi)
            if d.feature('anhedral-wing'):
                flow*=.35+.65*smooth((t-.276)/.471)
            if regulated:
                # The last trailing point follows the photographed loading
                # line, including the tapered tips of the outwash designs.
                flow=max(.014,(upper-.012-h-rise)/(1.-.107/flap_count))
            if bounds:
                # Lip clearance with respect to the upper bodywork plane.
                flow=min(flow,(bounds[1]-.023-h-rise)/(1.-.107/flap_count))
            # Keep a rolling clearance envelope at the outer shoulder.
            # Shorten the actual blade chord where necessary, including
            # the small overlap at each slot, never just crop the endplate.
            tyre_inner=(d.axles[0]-d.tyreF)*.5
            approach=smooth((abs(a)-tyre_inner+.125)/.115)
            room=at-d.wb-d.radF-.061-chord+.007
            width=mix(width,min(width,max(.065,room)),approach)
            if y>=2017:
                depth=.650-abs(a)*frontdatum.diagonal(y)[1]
                width=min(width,at-d.wb-chord-depth-.009)
            flap_chord=width/flap_count
            cut=1 if y<2009 else .675+.325*smooth(t/.28)
            if 2009<=y<=2016:
                # Shorter inside tips, converging gradually with the
                # constant-chord flaps beyond the Y400 section.
                peak=frontfence.height(d,.4,half)
                ref=d.floorZ+frontdatum.LOW_TE
                cut=mix(max(.405,min(1.,(upper-ref)/(peak-ref))),1.,fan)
            if d.feature('outwash-wing'):
                cut*=1.-.26*smooth((t-.5)/.43)
            length=(flap_chord+.014)*cut
            return (a,at-chord+.021-(index-1)*flap_chord*cut,h+rise+.012+(index-1)*flow/flap_count,
                    length,flow/flap_count*.893)
        columns=[wing_col(t,0) for t in points]
        shade=d.form.get('leftWing') if s<0 else d.form.get('rightWing')
        main=section(wing,columns,shade or d.finish.side('@frontWing',s),fwd=s<0,reverse=s<0,t=.096,
                     window=(inner,half),neutral=regulated)
        leaves,openings=[],[]
        # C3.9 (2022–25) and 3.3.6 (2019–21) specify a 5–15 mm slot
        # in the regulated span. Earlier designs are tuned visually.
        clearance=frontfence.slot_curve(d,columns,half) if regulated else .0108
        for i in range(1,flap_count+1):
            cols,opening=stacked_blade(columns if i==1 else leaves[-1],
                                       [wing_col(t,i) for t in points],i==1,clearance,
                                       main_skin=main if regulated and i==1 else None)
            openings.append(opening)
            leaves.append(cols)
            shade=d.form.get('flapTone',shade or d.finish.side('frontWing',s))
            spanning=d.paint_flap and d.art.get('paint',{}).get('spanFlaps')
            if d.paint_flap and (spanning or i==flap_count):
                shade=d.finish.side('@frontFlap',s)
            section(wing,cols,shade,fwd=s<0,reverse=s<0,t=.066,camber=.031,detail=True,
                    window=(inner,half),band=(i,flap_count) if spanning else None)
            if d.lod==0 and i==flap_count:
                wing.hose('raw',[(x,fy-c,h+rise) for x,fy,h,c,rise in cols],.00185,5)
        # Junction stays: endpoints lie in the two blades, never in mid-air.
        if regulated:
            frontfence.brackets(d,wing,s,columns,leaves)
        elif d.lod<2:
            for t in (.02,.39,.68,.982):
                a,fy,h,ch,dh=wing_col(t,0)
                _,by,bh,chb,dhb=sample(leaves[-1],[a])[0]
                wing.rod('graphite',(a,fy-ch*.72,h+dh*.61),(a,by-chb*.41,bh+dhb*.39),
                         .006,.005,steps=6,oval=.442)
        plate=d.part('front_wing_ep_'+('r' if s>0 else 'l'),(s*half,d.wingY-.214,.145),wing)
        start,z=front_section(d,1)
        if s>0:
            d.aero_section['front']={'profile':columns,'leaves':leaves,
                                      'elements':flap_count+1,'gapsMm':openings}
        if regulated:
            poly=frontfence.make(d,plate,s,columns,leaves)
            bottom=min(z for v,z in poly)
            top=max(z for v,z in poly)
            rear=min(v for v,z in poly)+.098
        else:
            end=leaves[-1][-1]
            rear=max(end[1]-end[3]-.021,d.wb+d.radF+.101)
            bottom=d.form.get('plateBottom',max(.043,z-.106))
            top=end[2]+end[4]+.026
            if 'plateTop' in d.form:
                top=max(d.form.get('plateTop',.303),top)
            if bounds:
                top=min(bounds[1]-.004,max(top,bottom+.155))
                bottom=max(bottom,bounds[0]+.005)
                top=min(bounds[1]-.004,max(top,bottom+.117))
            poly=[(start+.009,bottom+.025),(start-.008,bottom),(rear-.034,bottom-.002),
                  (rear-.061,bottom+.031),(rear-.054,top-.084),(rear+.008,top-.009),
                  (rear+.047,top),(start-.094,top-.022),(start-.046,top-.056),(start+.011,z+.011)]
            if y<=1993 or 'plateTip' in d.form:
                front_dz=d.form.get('plateTip',.076 if y<1991 else .126)
                if bounds:
                    front_dz=max(front_dz,bottom+.012)
                poly=[(start+.009,bottom+.009),(start,bottom),(rear-.034,bottom-.002),
                      (rear-.046,bottom+.025),(rear-.026,top-.026),(rear-.006,top-.009),
                      (rear+.047,top),(start-.126,front_dz+.059),(start-.038,front_dz+.02),(start+.011,front_dz)]
            poly=outline(d,'fbContour',poly)
            if s>0:
                d.aero_section['front']['plate']=poly
            endplate(plate,'frontEnd',s,half+.006,poly)
            shoe=[(start+.016,bottom+.001),(rear-.049,bottom+.001),(rear-.087,bottom+.028),(rear-.071,bottom+.032),
                  (rear-.041,bottom+.008),(start+.016,bottom+.008)]
            plate.slab('carbon',[(s*(half-.042),v,q) for v,q in shoe],(s*.05,0,0),flip=s>0)
            if d.form.get('shoeSpan'):
                # The measured span includes the outer curl. Work in the local
                # frame of the cheek so the return follows its lower edge as
                # the mainplane and the tyre clearance envelope change.
                tone=d.form.get('shoeTone','frontEnd')
                for name in ('shoeTrace','shoeShelf'):
                    if name not in d.form and name=='shoeShelf':
                        continue
                    trace=d.form[name]
                    if (trace[0][0]!=0 or trace[-1][0]>1 or (name=='shoeTrace' and trace[-1][0]!=1)
                            or any(b[0]<=a[0] for a,b in zip(trace,trace[1:]))):
                        raise ValueError(f'{d.id}: bad stations for {name}')
                    foot=[]
                    for u,lead,lift,chord,rise in spline(trace,d.level(4,2,1)):
                        a=half+.003+(d.form['shoeSpan']+.003)*u
                        room=start-lead-d.wb-d.radF-.046
                        if room<=.02 or chord<=.01:
                            raise ValueError(f'{d.id}: front footplate has no tyre clearance')
                        foot.append((s*a,start-lead,bottom+lift,min(room,chord),rise))
                    # The F2004M carries a tyre-maker insignia on the upper
                    # return. The second half of this otherwise unused tile
                    # fits the tricolour on the two small front pylons.
                    label=name=='shoeShelf' and d.form.get('shoeMark')
                    section(plate,foot,'@number' if label else tone,t=.021,camber=.007,
                            fwd=s<0,reverse=s<0,band=(2,2) if label else None,detail=True)
                    # Preserve the measured span at every level. The short
                    # lip can be the outermost edge of the curled shoe.
                    lip=[(x,fy-c,h+dh) for x,fy,h,c,dh in foot]
                    plate.hose('raw',lip,.0016,5)
        if 2001<=y<=2018 and d.lod<2:
            # Cascades and the outwash vanes of the pre-2019 wings.
            cascades=d.form.get('cascades',1 if y<=2005 else 2 if y<2012 else 3)
            for k in range(cascades):
                xx=half-(.125 if y<2008 else .196)+.014*k
                crest=min(z+.068+.035*k,bounds[1]-.069-.028*(cascades-1-k))
                wings=[(s*mix(xx,half,t),start-.035-.033*k-.029*t,crest+.018*t,
                        .134-.013*k,.035+.012*t) for t in samples(d.level(7,4,2))]
                tone='frontEnd' if k==0 else 'carbon'
                if k==0 and 'cascadeTone' in d.form:
                    tone=d.finish.side(d.form['cascadeTone'],s)
                section(plate,wings,tone,t=.058,fwd=s<0,reverse=s<0,detail=True)
                # Elbow at each end. Land the inboard one on the real mainplane
                # and the outboard one on the top return of the endplate.
                for j,q in ((0,.432),(-1,.659)):
                    x1,lead,height,ch,dh=wings[j]
                    edge=lead-q*ch
                    z1=height+dh*q-.034*ch
                    if j==0:
                        foot=wing_col(ratio(xx,inner,half),0)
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
                           enumerate(((start-.18,max(bottom,z-.011)),(start-.14,z+.053),(rear,top-.031),(rear-.016,bottom+.041)))]
                    plate.slab('carbon',panel,(s*.005,0,0),flip=s<0)
        if not regulated and not d.lod:
            pins=((start-.073,z+.012),(rear+.026,top-.04),(rear+.016,bottom+.021))
            if d.form.get('fbContour'):
                pins=[]
                for u,v in ((.845,.237),(.168,.779),(.141,.138)):
                    h=mix(bottom,top,v)
                    span=plate_window(poly,h)
                    if not span:
                        raise ValueError(f'{d.id} front wing fastener outside traced panel')
                    pins.append((mix(*span,u),h))
            for fy,h in pins:
                plate.rod('alloy',(s*(half+.003),fy,h),(s*(half+.008),fy,h),.0042,steps=8)
    # Land both ends on the contours. With a recessed central nose the top
    # and bottom lengths of the pylon can be very different.
    from forebody import land_pylon, support
    tip,centre,hx,fh=d.tip
    split=d.form.get('split',.322 if d.feature('walrus') else .09 if d.nose!='narrow' else .056)
    def feet(x):
        if regulated:
            lead=d.wb+frontdatum.edge(y,x)
            return [(x,v,frontdatum.pylon_z(d,x,v)) for v in (lead-.06,lead-.19)]
        # Camber line of the main section including its swept leading lip.
        if abs(x)>=gap or d.feature('w-wing'):
            yf,z=front_section(d,abs(x)/half)
        else:
            yf0,h0=front_section(d,0.)
            yf1,h1=front_section(d,gap/half)
            f=abs(x)/gap
            yf,z=mix(yf0,yf1,f),mix(h0,h1,f)
        rise=d.form.get('mainRise',.029 if y<1993 else .043 if y<2000 else .059)
        return [(x,yf-main_chord*f,z+rise*f-.136*main_chord*f*(1-f)) for f in (.268,.803)]
    for s in SIDES:
        base=front_section(d,split/half)[1]+.014
        if d.feature('anhedral-wing','arched-front-wing'):
            continue
        if d.feature('walrus'):
            tusk(d,wing,s,half)
        elif d.feature('single-front-pylon','single-pylon'):
            if s>0:
                profile=feet(-.013)+[land_pylon(d,-.013,v,.02) for v in (tip-.25,tip-.041)]
                support(d,wing,profile,1,d.form.get('pylonTone','nose'),.026)
        elif centre-fh>base+.012 or d.feature('twin-front-pylons') or 'pylonX' in d.form:
            xi=d.form.get('pylonX',min(hx*.679,split))
            sole=s*(d.form.get('pylonFoot',.213) if d.feature('splayed-front-pylons') else xi)
            width=d.form.get('pylonW',.016)
            span=.169 if d.nose in ('thumb','finger') else .073 if 'pylonX' in d.form else .041
            head=min(tip-d.form.get('pylonSetback',span),d.wingY-.045)
            profile=feet(sole)+[land_pylon(d,s*xi,v,.021,width+.002) for v in (head-.172,head)]
            bow=d.form.get('pylonBow',0.)
            shade=d.form.get('pylonTone','carbon' if y>=2014 else 'nose')
            if d.feature('slotted-pylons'):
                # The McLaren pylons channel air through two slim slots.
                a,b,c,e=profile
                for t0,t1 in ((0,.259),(.369,.594),(.724,1.)):
                    blade=[]
                    for t,idx in ((t0,0),(t0,1),(t1,1),(t1,0)):
                        m,n=(a,e) if idx==0 else (b,c)
                        x,y1,z1=(mix(i,j,t) for i,j in zip(m,n))
                        blade.append((x,y1+bow*sin(pi*t),z1))
                    support(d,wing,blade,s,shade,width)
            elif d.art.get('paint',{}).get('pylon') or d.form.get('pylonPatch'):
                # The overhanging horns predate the shark fin. Reuse its two UV islands.
                # The FW31 does have a fin. Its short vertical supports can
                # use the unused flat top panel without overwriting the cowl.
                patch=d.form.get('pylonPatch','@fin')
                if patch=='@coverTop' and (d.form.get('rearBeamPrint') or
                                           d.art.get('paint',{}).get('rearBeamPrint')):
                    raise ValueError(f'{d.id}: front pylon and beam wing share coverTop')
                support(d,wing,profile,s,shade,width,bow=bow,logo=d.finish.side(patch,s),
                        half_uv=patch=='@number' and d.form.get('shoeMark'))
            else:
                support(d,wing,profile,s,shade,width,bow=bow)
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
            trace=d.form.get('bridgeStations')
            if trace:
                # Span / local setback / fall from the crown / chord /
                # trailing rise. The very narrow centre is suspended above
                # the nose, not a continuation of its upper surface.
                if trace[0][0]!=0 or trace[-1][0]!=1 or any(b[0]<=a[0] for a,b in zip(trace,trace[1:])):
                    raise ValueError(f'{d.id}: bridge requires increasing stations from 0 to 1')
                pts=[(s*half*u,front_section(d,u)[0]-lead,mix(z,wingtop,fall),c,r)
                     for u,lead,fall,c,r in spline(trace,d.level(4,2,1))]
                if bounds:
                    # The centre clears the nose. Outboard of the central
                    # box both the free bridge and its rolled edge stay
                    # within the same height limit as the endplates.
                    pts=[(x,v,min(h,bounds[1]-r-.004) if abs(x)>=.222 else h,c,r)
                         for x,v,h,c,r in pts]
                shade=d.form.get('bridgeTone','frontWing')
                # A non-sided panel maps independently across each outer
                # blade. Reverse the UV walk on the opposite half only.
                band=(half*d.form.get('bridgeBand',0),half)
                section(wing,pts,shade,t=.063,camber=.021,fwd=s<0,reverse=s<0,window=band)
                x,fy,h,c,r=pts[-1]
                bolt=(x,fy-c*.46,h+r*.46-c*.021)
                socket=front_section(d,1)[1]+.027
                seat=plate_window(d.aero_section['front']['plate'],socket)
                if not seat:
                    raise ValueError(f'{d.id}: bridge end fitting outside cheek')
                heel=(x,max(seat[0],min(seat[1],bolt[1])),socket)
                wing.rod('carbon',heel,bolt,.0095,.0085,oval=.543,hint=(1,0,0))
                if d.lod==0:
                    wing.hose('raw',[(x,v-c,h+r) for x,v,h,c,r in pts],.00145,5)
            else:
                pts=[(s*half*t,front_section(d,t)[0]-.143+.113*t**1.4,mix(z,wingtop,smooth((t-.186)/.785)),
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
        # F2004M, Melbourne. The short flow conditioner is *ahead* of the
        # leading edge. Its narrow cheeks turn upwards under the mainplane.
        # A continuous gap is important here, especially on the lowest LOD.
        radius=d.form.get('chinSpan',.4)*.5
        chin=d.floorZ+.057
        start=d.wingY+.071
        section(wing,[(x,start-.006*(x/radius)**2,chin+.008*(x/radius)**4,.066,.007)
                 for x in arc(d.level(16,10,6),-radius,radius)],'carbon',t=.074,camber=.021)
        for s in SIDES:
            y0,h0=front_section(d,(radius-.004)/half)
            x=s*(radius-.008)
            wing.slab('base',[(x,start-.008,chin+.008),(x,start-.07,chin+.013),
                              (x,y0-.078,h0+.012),(x,y0-.022,h0+.002),
                              (x,start-.014,chin+.041)],
                      (s*.008,0,0),flip=s>0)
            if not d.lod:
                wing.rod('raw',(x,start-.03,chin+.027),(x+s*.009,start-.03,chin+.027),
                         .003,steps=10)
    if y>=2010:
        wing.box('raw',(0,d.wingY-.249,.107),(.111,.129,.054),.012)


def rearwing(d):
    from rearfoil import rear
    rear(d)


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
    if not 2015<=d.year<=2021 and d.feature('shoulder-fence'):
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
        marked=k==0 and d.form.get('vaneGraphic')
        use_spare=d.form.get('rearPlaneText')
        if marked and (not 2017<=d.year<=2021
                       or use_spare and (d.form.get('mirrorText') or d.form.get('innerPlateText'))):
            raise ValueError(f'{d.id} turning vane needs a free fixed-plane UV chart')
        azimuth=arc(d.level(16,12,8),-s*.5*pi,tau-s*.5*pi) if marked else arc(d.level(14,8,5))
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
            for a in azimuth:
                v=.5+.5*sin(a)
                distance=(w*cos(a)*(.674+.326*v)+.013*sin(pi*v))/norm
                row.append((s*(cx+ex*distance),cy-c*(1.-v),cz+ez*distance))
            span.append(row)
        if marked:
            # Start the section on the thin edge. Rotate the tall, narrow
            # lettering onto the long side of the chart. The outer half of
            # the airfoil uses 3/4 of its short side, the return is blank.
            def vane_uv(q,u,v):
                t=.5-.5*cos(u*tau)
                return 1.-v,.75*t if (u-.5)*s<=0 else 1.-.25*t
            p.grid('@coverTop' if use_spare else '@rearLogo',span,flip=s<0,wrap=True,uv=vane_uv)
        else:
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
        if 1998<=y<=2009:
            from side98 import flow
            flow(d,p,s)
            continue
        if 2015<=y<=2021:
            from side15 import flow
            flow(d,p,s)
        elif d.barge:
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
            # The right-hand cheek on the BAR 01 follows its blue atlas.
            panel=d.finish.side(d.form['wingletPlate'],s) if 'wingletPlate' in d.form else colour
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
            skin=d.finish.side(d.form['wingletPost'],s) if 'wingletPost' in d.form else 'weave'
            p.grid(skin,upright,flip=s<0)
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
            # Some period cars carried numbers or a sponsor on the outboard
            # cheek. A fitted profile is local to the last foil station, so
            # the artwork follows changes to the sidepod and wheel section.
            if 'wingletFace' in d.form:
                side=[(x,y1+dy,z+dz) for dy,dz in d.form['wingletFace']]
            if 'wingletPatch' in d.form:
                endplate(p,d.form['wingletPatch'],s,abs(x)+.008,
                         [(yy,zz) for _,yy,zz in side],.008)
            else:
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
    if d.active:
        import aero26
        aero26.front(d)
        aero26.rear(d)
    elif d.venturi:
        import aero22
        import front22
        front22.front(d)
        aero22.rear(d)
    else:
        frontwing(d)
        rearwing(d)
    flow_devices(d)
