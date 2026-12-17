"""Neutral-centre wing outboard structures for 2009–21.

The early plate and its outboard foot have separate projection tests.
The wide 2019 wing has a virtual surface and a large, low second volume.
Dimensions are in m unless noted. These are geometric reconstructions of
one observed package per car. No inference of a team's private aero data.
"""
from math import hypot, sin, cos, tan, atan2, pi
from surface import ratio, mix, smooth, arc, samples
from frontdatum import diagonal, box, slew
from hinges import sample


# Visual construction offsets in millimetres. See research/modern/year.json,
# front, three-quarter and side frames, and forms/year.json for the lower
# edge of each blade and the side silhouette. In order:
#   position of the fence, foot roll, underside guide pair, then the upper
#   envelope of the flap stack from Y250 to the fence relative to Z75.
# The guide pair is an interpretation where the underside is in shadow.
# Unlike a uniform incidence multiplier these curves allow the C38's sharp
# taper, the broad W10 and the double changes of curvature of RP20 and RB16.
CROWNS={
    '2019-alfa-romeo-c38':    (923,13,544,684,( 70,141,158,138,103, 76, 62)),
    '2019-ferrari-sf90':      (931,19,547,717,( 88,156,179,156,119, 89, 69)),
    '2019-haas-vf-19':        (939,15,561,739,( 90,158,171,157,150,161,158)),
    '2019-mclaren-mcl34':     (932,21,518,717,( 83,154,182,179,164,151,143)),
    '2019-mercedes-f1-w10':   (936,22,534,753,(101,162,183,196,211,217,208)),
    '2019-racing-point-rp19': (928,16,581,751,( 88,156,185,158,132,147,158)),
    '2019-renault-rs19':      (934,18,552,719,( 72,157,167,155,134,141,150)),
    '2019-toro-rosso-str14':  (925,17,532,674,( 85,149,154,134,114, 94, 82)),
    '2019-williams-fw42':     (940,13,575,752,(105,168,173,149,135,138,149)),
    '2020-alfa-romeo-c39':    (928,15,521,704,( 77,136,157,142,113, 90, 67)),
    '2020-alphatauri-at01':   (927,18,543,681,( 86,159,165,148,121, 93, 79)),
    '2020-ferrari-sf1000':    (932,21,572,705,(103,172,184,161,122, 95, 78)),
    '2020-haas-vf-20':        (936,16,561,704,( 86,162,174,157,124,111,103)),
    '2020-mclaren-mcl35':     (929,20,526,728,( 84,149,161,142,114, 87, 67)),
    '2020-racing-point-rp20': (938,21,543,757,(101,165,175,161,155,173,179)),
    '2020-red-bull-rb16':     (937,19,586,765,( 89,155,163,148,137,156,164)),
    '2020-renault-rs20':      (933,14,537,738,( 95,158,179,156,127,129,148)),
    '2020-williams-fw43':     (930,15,566,733,( 75,142,160,140,109, 84, 69)),
    '2021-alfa-romeo-c41':    (917,14,527,682,( 72,119,135,118, 94, 76, 61)),
    '2021-alphatauri-at02':   (924,20,554,687,( 84,150,156,142,113, 88, 75)),
    '2021-aston-martin-amr21':(939,17,548,741,( 79,138,152,137,126,133,145)),
    '2021-ferrari-sf21':      (935,20,551,711,( 95,165,174,143,114, 89, 73)),
    '2021-haas-vf-21':        (932,14,561,703,( 87,157,169,149,117,105, 94)),
    '2021-mercedes-f1-w12':   (934,21,543,714,(132,172,175,175,164,152,144)),
    '2021-williams-fw43b':    (928,13,562,725,( 81,147,158,139,112, 90, 76)),
}

STATIONS=(.25,.331,.413,.531,.696,.837)


# Earlier designs have separate off-axis cascades. These relative heights
# describe the trailing edge behind them, not the top of those vanes.
# Coordinates for Y250, 325, 400, 490, 620, 720 mm and each cheek.
LEAF_LINE={
    '2009-force-india-vjm02': ( 87,127,146,153,154,141,139),
    '2009-mclaren-mp4-24':    ( 93,115,126,133,141,149,139),
    '2009-red-bull-rb5':      ( 80,134,157,154,136,127,124),
    '2009-toyota-tf109':      ( 79,132,180,185,184,179,164),
    '2009-williams-fw31':     ( 71,102,128,134,122,118,127),
    '2011-virgin-mvr-02':     ( 82,109,136,164,179,161,158),
    '2011-williams-fw33':     ( 77,126,144,148,142,146,153),
    '2015-ferrari-sf15-t':    (106,145,176,183,159,153,139),
    '2015-force-india-vjm08': (102,133,146,173,164,155,148),
    '2015-force-india-vjm08b':( 95,136,148,151,154,169,157),
    '2015-lotus-f1-e23':      ( 88,129,160,164,151,159,143),
    '2015-marussia-mr03b':    ( 69,134,153,148,124,116,122),
    '2015-mclaren-mp4-30':    ( 84,145,162,165,161,169,167),
    '2015-mercedes-f1-w06':   ( 99,154,174,171,161,180,171),
    '2015-red-bull-rb11':     ( 83,128,146,158,177,170,155),
    '2015-sauber-c34':        ( 94,143,166,154,135,139,145),
    '2015-toro-rosso-str10':  ( 96,127,145,141,133,150,137),
    '2015-williams-fw37':     ( 83,133,154,152,144,159,152),
    '2016-ferrari-sf16-h':    ( 94,157,179,178,160,166,158),
    '2016-force-india-vjm09': (113,149,170,162,155,167,160),
    '2016-haas-vf-16':        ( 91,142,160,169,184,169,141),
    '2016-manor-mrt05':       ( 89,149,155,153,147,143,126),
    '2016-mercedes-f1-w07':   ( 98,149,172,174,168,178,173),
    '2016-renault-rs16':      ( 82,121,153,157,172,152,137),
    '2016-sauber-c35':        ( 92,149,169,162,156,169,156),
    '2016-toro-rosso-str11':  (105,139,165,154,163,158,156),
    '2016-williams-fw38':     ( 89,134,154,162,151,165,157),
    '2017-ferrari-sf70h':     ( 93,151,169,174,168,172,160),
    '2017-force-india-vjm10': ( 96,150,164,166,160,156,146),
    '2017-haas-vf-17':        (108,139,158,161,155,152,148),
    '2017-mclaren-mcl32':     ( 84,152,176,181,183,175,161),
    '2017-mercedes-f1-w08':   ( 89,138,169,175,174,186,172),
    '2017-red-bull-rb13':     ( 79,129,142,154,163,175,156),
    '2017-renault-rs17':      ( 96,138,158,171,166,152,137),
    '2017-sauber-c36':        ( 91,145,164,157,146,164,141),
    '2017-toro-rosso-str12':  ( 98,140,159,154,142,164,152),
    '2017-williams-fw40':     ( 94,138,151,149,147,153,135),
    '2018-force-india-vjm11': (101,151,173,165,153,159,143),
    '2018-haas-vf-18':        ( 90,154,161,157,141,159,164),
    '2018-mclaren-mcl33':     ( 98,152,165,183,165,157,142),
    '2018-mercedes-f1-w09':   (106,153,178,184,178,170,156),
    '2018-sauber-c37':        (108,146,162,158,144,151,132),
    '2018-toro-rosso-str13':  ( 93,143,153,145,159,155,147),
    '2018-williams-fw41':     ( 92,137,156,163,159,146,132),
}


def stations(d):
    return STATIONS if d.year>=2019 else (.25,.325,.400,.490,.620,.720)


def height(d,x,half):
    profile=CROWNS[d.id][-1] if d.year>=2019 else LEAF_LINE[d.id]
    trace=list(zip((*stations(d),half),profile))
    return d.floorZ+.075+slew(trace,abs(x),1)*.001


def slot_curve(d,columns,half):
    """Close the slits progressively on the outwash shoulders. Keep a
    little margin inside the five millimetre lower construction limit.
    """
    import numpy as np
    clear=[]
    for x,_,z,_,rise in columns:
        reserve=height(d,x,half)-z-rise
        if d.year<2019:
            n=d.form['flaps']
            clear.append(.0058+.0024*smooth((reserve/n-.015)/.014))
        else:
            clear.append(.0058+.0037*smooth((reserve-.042)/.048))
    return np.array(clear)


def fence_x(d):
    if d.year>=2019:
        return CROWNS[d.id][0]*.001
    # Keep both faces inside the lateral band for the side projection.
    # Preserve the traced outboard return even when partially occluded.
    if d.year<=2013:
        return .832
    if d.year<=2016:
        return .767
    return min(d.wingF/2-.039,.842)


def area(p):
    return sum(u*z-v*y for (u,y),(v,z) in zip(p,p[1:]+p[:1]))*.5


def traced_panel(d,x):
    """Fit the photographed profile into the side-view box.

    Small dark cutouts near the ground are easily exaggerated on a photo.
    Recover only the minimum area required in the relevant band. Maintain
    vertex order while finding the correspondence to the enclosing corners.
    """
    poly=d.form['fbContour']
    if area(poly)<0:
        poly=poly[::-1]
    corners=[(0,0),(1,0),(1,1),(0,1)]
    nearest=[min(range(len(poly)),key=lambda i:(poly[i][0]-u)**2+(poly[i][1]-v)**2)
             for u,v in corners]
    if len(set(nearest))<4:
        raise ValueError(f'{d.id} endplate corner registration failed')
    outline=list(poly)
    for k,i in enumerate(nearest):
        j=nearest[(k+1)%4]
        if j<i:
            j+=len(poly)
        for t in range(i,j):
            idx=t%len(poly)
            if t==i:
                outline[idx]=corners[k]
            else:
                u,v=poly[idx]
                a,b=corners[k]
                outline[idx]=(u,b) if k%2==0 else (a,v)
    high,slope=diagonal(d.year)
    fore=d.wb+high-slope*x-.0017
    aft=d.wb+(.650-slope*x+.0017 if slope else .386)
    lo,hi=box(d.year,d.floorZ)
    z0=lo+.00045
    z1=hi-.00055
    # Both skins reach the silhouette. Use a little margin for the corner
    # radii and for the inclination of the two longitudinal bounding lines.
    def fitted(t):
        return [(mix(aft,fore,mix(a,u,t)),mix(z0,z1,mix(b,v,t)))
                for (a,b),(u,v) in zip(poly,outline)]
    minimum=.95*.575*.225 if d.year>=2019 else .095
    a,b=0.,1.
    if area(fitted(0))>minimum+.00025:
        b=0.
    else:
        for _ in range(12):
            t=(a+b)*.5
            if area(fitted(t))<minimum+.00025:
                a=t
            else:
                b=t
    return fitted(b),minimum


def fillets(p,steps,r):
    """Boundary and outward normals of a rounded planar polygon.
    Return the actual boundary in the midplane, then roll five mm from
    there to the inner and outer skins. Concave corners turn the other way.
    """
    out=[]
    for i,b in enumerate(p):
        a,c=p[i-1],p[(i+1)%len(p)]
        u,v=b[0]-a[0],b[1]-a[1]
        w,z=c[0]-b[0],c[1]-b[1]
        l,m=hypot(u,v),hypot(w,z)
        ang=atan2(u*z-v*w,u*w+v*z)
        if abs(ang)<.002:
            out.append((b[0],b[1],v/l,-u/l))
            continue
        sense=1 if ang>0 else -1
        tangent=tan(abs(ang)*.5)
        cut=min(r*tangent,min(l,m)*.453)
        rad=cut/tangent
        cy=b[0]-u/l*cut-v/l*rad*sense
        cz=b[1]-v/l*cut+u/l*rad*sense
        start=atan2(-u,v)
        for t in arc(max(1,round(abs(ang)*steps)),start,start+ang):
            ny,nz=cos(t),sin(t)
            out.append((cy+rad*sense*ny,cz+rad*sense*nz,ny,nz))
    return out


def cheek(d,part,s,x):
    """Full laminate cheek with rounded outer edge and separate inner skin."""
    trace,minimum=traced_panel(d,x)
    path=fillets(trace,d.level(4,2,1),.008)
    span=.00565
    radius=.005
    def ring(a,side):
        # a=0 on the furthest edge, pi/2 at the original painted face.
        h=side*(span-radius+radius*sin(a))
        inset=radius*(1-cos(a))
        return [(s*(x+h),y-inset*ny,z-inset*nz) for y,z,ny,nz in path]
    turns=arc(d.level(4,2,1),0,pi/2)
    rows=[ring(a,-1) for a in turns[::-1]]+[ring(a,1) for a in turns]
    edge=[(y,z) for _,y,z in rows[len(turns)]]
    first,final=min(y for y,z in edge),max(y for y,z in edge)
    lo,hi=min(z for y,z in edge),max(z for y,z in edge)
    side=d.finish.side
    outer=side('@frontEnd',s)
    inner=side('frontEnd',s)
    def uv(p,u=0,v=0):
        y,z=p[1:]
        return (ratio(y,first,final) if s>0 else ratio(y,final,first),ratio(z,lo,hi))
    part.poly(inner,rows[0],s>0,[uv(p) for p in rows[0]],ao=.78)
    part.poly(outer,rows[-1],s<0,[uv(p) for p in rows[-1]])
    rolls=[r+[r[0]] for r in rows]
    part.grid(inner,rolls[:len(turns)+1],flip=s<0,wrap=True,uv=uv)
    part.grid(outer,rolls[len(turns):],flip=s<0,wrap=True,uv=uv)
    if area(edge)<minimum:
        raise ValueError(f'{d.id} front side area {area(edge)*1e6:.0f} mm²')
    if s>0:
        m=d.aero_section['front']
        m.update(plate=edge,plateX=x,sideMm2=round(area(edge)*1e6,1),minSideMm2=round(minimum*1e6,1))
    return edge

def shoe(d,part,s,x):
    """Continuous outboard foot. Roll the flange upward outside the cheek.

    Keep both rounded longitudinal extremities and the final crest at every
    level. The plan measurement is made on the finished midline perimeter.
    """
    outer=d.wingF/2
    inner=x-.023
    yf,m=diagonal(d.year)
    ya=.650 if m else .380
    ramp=CROWNS[d.id][1]*.001 if d.year>=2019 else (.016 if d.year>=2017 else .010)
    if outer-x<.022:
        raise ValueError(f'{d.id} cannot wrap a 5 mm edge on the outboard foot')
    limit=.840 if d.year<=2013 else .775 if d.year<=2016 else x
    fine=d.level(4,3,2)
    width=min(.017,(outer-inner)*.24)
    stations=[inner,inner+.00145,inner+.005,x,limit]
    stations.extend(mix(x,outer-.005,t) for t in samples(d.level(10,6,3)))
    stations.extend([outer-.00145,outer])
    seq=[]
    for q in sorted(stations):
        if not seq or q>seq[-1]+1.e-7:
            seq.append(q)
    cloud=[]
    boundary=[]
    bottom=[]
    jnodes=len(part.pts)
    for a in seq:
        closest=min(a-inner,outer-a)
        bow=width-max(0.,width**2-max(0.,width-closest)**2)**.5
        a0=d.wb+ya-m*a+.005+bow
        a1=d.wb+yf-m*a-.009-bow
        # The inboard part lies below Z85. The top of the full outer
        # curl must stay below Z110 on the 2019–21 wing.
        u=ratio(a,x+.001,outer-.005)
        v=smooth((a-x)/.015)
        cz=d.floorZ+.080+ramp*smooth(u)+.001*v
        h=.0048+.00092*v
        r=min(.005,h-.00023)
        trim=r-max(0.,r*r-max(0.,r-closest)**2)**.5
        rear,lead=a0+trim,a1-trim
        def rail(start,sgn):
            return [(s*a,start+sgn*((r-trim)*cos(b)-r),
                     cz+(h-trim)*sin(b)) for b in arc(2*fine,sgn*pi/2,-sgn*pi/2)]
        strip=rail(a1,1)+rail(a0,-1)
        cloud.append(strip+[strip[0]])
        if a>=limit:
            boundary.append((a,rear,lead))
            bottom.append(cz-h+trim)
    part.grid('carbon',cloud,wrap=True,flip=s>0)
    part.poly('carbon',cloud[0][:-1],s<0)
    part.poly('carbon',cloud[-1][:-1],s>0)
    if s>0:
        foot=d.aero_section['front']
        plan=[(a,b) for a,b,c in boundary]+[(a,c) for a,b,c in boundary[::-1]]
        foot.update(shoeMm2=round(area(plan)*1e6,1),shoeUnderside=max(bottom)-d.floorZ,
                    shoeRange=(part.name,jnodes,len(part.pts)))
        if d.year<=2016:
            foot['minShoeMm2']=28000 if d.year<=2013 else 23000


def guides(d,part,s,cols):
    """Swept strakes beneath the fixed part of the assembly.

    A pair in 2019–21. Locate the upper edge in the actual curved skin of
    the first blade rather than setting a fixed height from the floor.
    """
    from wings import foil_thickness
    if d.year>=2019:
        positions=[x*.001 for x in CROWNS[d.id][2:4]]
    else:
        n=5 if d.year>=2015 else 3
        positions=[abs(cols[-1][0])-.042-.05*i for i in range(n)]
    for i,x in enumerate(positions):
        if d.lod==2 and i%2 and d.year<2019:
            continue
        p=[]
        q=[]
        for t in samples(d.level(12,7,5)):
            a=s*(x+(.014 if i%2 else .009)*t)
            _,y,z,c,r=sample(cols,[a])[0]
            f=.232+.746*t
            h=z+r*f-c*(foil_thickness(f,.096)+.136*f*(1-f))
            top=min(d.floorZ+.149,h+.0021)
            tail=d.floorZ+.076+.003*t
            weight=smooth((t+.048)/.305)
            low=mix(max(tail,top-.003),tail,weight)
            low=min(low,top-.0012)
            p.append((a,y-f*c,top))
            q.append((a,y-f*c,low))
        if min(z for a,y,z in q)<d.floorZ+.0749:
            # Thin local trough. Start where there is room for the blade.
            pairs=[(a,b) for a,b in zip(p,q) if b[2]>=d.floorZ+.075]
            if len(pairs)<2:
                continue
            p,q=map(list,zip(*pairs))
        ring=p+q[::-1]
        part.slab('carbon',[(x-s*.0023,y,z) for x,y,z in ring],(s*.0046,0,0),flip=s<0)


def brackets(d,part,s,cols,leaves):
    """One thin bridge per adjacent pair in place of arbitrary diagonal rods."""
    if d.lod==2:
        return
    half=abs(cols[-1][0])
    for j,(a,b) in enumerate(zip([cols]+leaves,leaves)):
        for t in (.091,.39,.681,.956):
            x=s*mix(.25,half,t+.009*(j%2))
            _,fy,h,c,r=sample(a,[x])[0]
            _,by,z,ch,rise=sample(b,[x])[0]
            y0=fy-.947*c
            z0=h+.947*r-.00655*c
            y1=by-.132*ch
            z1=z+.132*rise-.015*ch
            # 4.4 mm attachment with the ends buried into each laminate.
            # Its swept section still follows the local blade incidence.
            a0=(x,y0,z0)
            b0=(x,y1,z1)
            part.rod('graphite',a0,b0,.0022,.00215,steps=d.level(8,5,4),
                     hint=(1,0,0),oval=2.21)
    if d.year>=2019 and not d.lod:
        # Fixed, tool-operated adjuster for the upper pair. Not an active wing.
        axis=s*mix(.25,half,.69)
        for k in (-2,-1):
            _,y,z,c,r=sample(leaves[k],[axis])[0]
            if k==-2:
                p=(axis,y-.826*c,z+.826*r-.016*c)
            else:
                q=(axis,y-.246*c,z+.246*r-.020*c)
        part.rod('matte',p,q,.007,.0054,steps=9)
        part.rod('alloy',q,(q[0],q[1]-.002,q[2]+.011),.003,steps=6)
        part.rod('raw',(q[0],q[1]-.002,q[2]+.011),(q[0],q[1]-.002,q[2]+.014),.005,steps=6)


def make(d,part,s,columns,leaves):
    from wings import plate_window
    x=fence_x(d)
    outline=cheek(d,part,s,x)
    shoe(d,part,s,x)
    guides(d,part,s,columns)
    if not d.lod:
        # Rivets on the actual blade centre lines, at least 30 mm aft of
        # the leading edge. Bolts sit slightly proud of the satin laminate.
        for item in [columns]+leaves:
            _,y,z,c,r=item[-1]
            for t in ((.33,.79) if item is columns else (.542,)):
                h=z+t*r-.131*t*(1-t)*c
                v=y-t*c
                window=plate_window(outline,h)
                if window and window[0]<v<window[1]-.026:
                    part.rod('raw',(s*(x+.004),v,h),(s*(x+.00635),v,h),.0042,steps=9)
                    part.rod('brushed',(s*(x+.0062),v,h),(s*(x+.0069),v,h),.0025,steps=6)
    return outline
