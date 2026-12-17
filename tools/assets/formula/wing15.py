"""Original 2015–21 front wings. One photographed specification per chassis.

Car-specific dimensions in research/wing15 are construction estimates in mm.
All equations work in metres, including the neutral strip and the probe API.
The centre strip, nose attachments, tyre envelope and two volumes of each
endplate are shared with the rest of the build.
"""
from functools import lru_cache
from math import cos, pi, sin
from pathlib import Path

import numpy as np

from design import load
import frontdatum as datum
import frontfence as fence
from hinges import sample, stacked_blade
from surface import SIDES, arc, mix, ratio, samples, smooth
from wings import _LOWER, front_section, section


@lru_cache(maxsize=7)
def workshop(year):
    return load(Path(__file__).with_name('research')/'wing15'/f'{year}.json')


def at(spec,key):
    return [v*.001 for v in spec[key]]


def notch(spec,x):
    if 'relief' not in spec:
        return 0.,0.
    centre,radius,run,drop=at(spec,'relief')
    w=smooth(1-abs(x-centre)/radius)
    return run*w,drop*w


def ribs(d,spec,half):
    """Keep hard stations through LOD changes. In particular retain the very
    thin end of each partial flap, the Y250 transition and both shoulders
    of the arch. Do not spend most of the budget on the straight outer run.
    """
    ends=at(spec,'starts')
    crown,_,width,_=at(spec,'arch')
    ledge=spec.get('plateau',0)*.001
    keys=[.25,.292,.334,.400,crown-width,crown,crown+width,half]
    if ledge:
        keys.extend((crown-ledge,crown+ledge))
    if 'stop' in spec:
        x=spec['stop']*.001
        ends.append(x)
        keys.extend((x-.017,x-.048,x-.073))
    if 'relief' in spec:
        x,w,_,_=at(spec,'relief')
        keys.extend((x-w,x,x+w))
    if 'trim' in spec:
        keys.extend(at(spec,'trim')[:2])
    if 'carbonFrom' in spec:
        keys.append(.001*spec['carbonFrom'])
    if d.lod<2:
        keys.extend(fence.stations(d))
    if d.year>=2019:
        keys.extend((.511,.627,.758,.852))
    keys.extend(x*.001 for x,_ in spec.get('lipTrace',()))
    if not d.lod:
        keys.extend((crown-.43*width,crown+.43*width))
        keys.extend(x+.012 for x in ends)
    # Exact cut positions take precedence over a neighbouring smooth knot.
    keep=set([.25,half,.400]+ends)
    for x in [*keys,*(mix(.25,half,t) for t in samples(d.level(21,11,6)))]:
        if .25<x<half and min(abs(x-a) for a in keep)>d.level(.005,.011,.021):
            keep.add(x)
    return sorted(keep)


def profile(d,spec,x,half):
    """Outer-channel height and breadth vary separately from the flap tip.
    The neutral lip remains exactly coincident with Drawing 7 at Y250.
    """
    y,z=front_section(d,x/half)
    on=datum.blend(x)
    if not on:
        return y,z,datum.CHORD,datum.RISE
    centre,arch,width,exit_h=at(spec,'arch')
    ledge=spec.get('plateau',0)*.001
    v=ratio(x,centre-width,centre-ledge)
    t=ratio(x,centre+ledge,half)
    z0=d.floorZ+.075
    arch_z=z0+mix(arch,exit_h,smooth(t))
    # Keep the original inboard trough. Form the venturi with an asymmetric
    # bell, including the short return into the foot and the endplate.
    # Keep the low blade flat up to the start of the actual channel.
    # Otherwise a broad first-order contour creates a second hump.
    flat=mix(z,min(z,z0+.014),smooth((x-.407)/.168))
    z=mix(flat,arch_z,smooth(v))
    if d.year>=2019:
        # A gentle trough spans X400–600. Beyond this band the broad,
        # low wheel channel replaces the vertical-sided 2015–18 gallery.
        t=smooth((x-.336)/.055)
        floor=z0+.0155
        z=mix(z,mix(floor,arch_z,smooth(v)),t)
        setback=mix(.005,.023,smooth((x-.590)/(half-.59)))
        y=mix(y,d.wb+datum.edge(d.year,x)-setback,t)
    if 'lipTrace' in spec:
        # W12. Separate the short roll just outside Y250 from the broad
        # upturn ahead of the tyre, retaining the prescribed neutral lip.
        height=datum.slew(spec['lipTrace'],x*1000,1)*.001
        z=mix(d.floorZ+datum.LE,z0+height,smooth((x-.25)/.052))
    a,b,c=at(spec,'primary')
    chord=datum.slew([(.350,a),(.550,b),(half,c)],x,1)
    target=fence.height(d,x,half)
    # The long forward blade has little incidence. The shorter upper
    # elements supply most of the turning, especially near the tyre.
    rise=min(chord*spec['incidence']*.01,(target-z-.011*len(spec['starts']))*.235)
    rise=max(.0012,rise)
    if d.year<2017:
        # Keep the inner projection inside the Article 3.7.4 area limit.
        # Rotate about a nearly fixed trailing point, then let the chord
        # and the underside channel diverge beyond the measured band.
        on=smooth((x-.345)/.148)
        chord=mix(y-d.wb-datum.edge(d.year,.25)+datum.CHORD,chord,on)
        rise=mix(d.floorZ+datum.LOW_TE+.0009775-z,rise,on)
    else:
        chord=mix(datum.CHORD,chord,on)
        rise=mix(datum.RISE,rise,on)
    # Check the blended skin as well as the fully developed section.
    main=min(rise*f-chord*q for f,q in _LOWER)
    central=min(rise*f+h-datum.LE-datum.RISE*f for f,h in datum.surface(0,False))
    need=z0+.00026-mix(central,main,datum.blend(x))
    return y,max(z,need),chord,rise


def build_plan(d,spec,col,half):
    """Vary the positions of the slot boundaries, chord redistribution and
    loading independently. A slot can start well away from Y250, including
    a second cut in the outer half. Taper the ends before issuing any faces.
    """
    sx,y,z,c,h=col
    x=abs(sx)
    start=at(spec,'starts')
    n=len(start)
    # Reach is the local projected distance from the leading to the
    # trailing edge at full extension. Staggered tips reduce that distance.
    reach=datum.slew(list(zip((.300,.400,.520,.650,half),at(spec,'reach'))),x,1)
    cut,drop=notch(spec,x)
    if d.year>=2017:
        reach=min(reach,y-d.wb-.654+x*datum.diagonal(d.year)[1])
    else:
        reach=min(reach,y-d.wb-.400)
    width=reach-c
    crest=fence.height(d,x,half)
    if d.year>=2019 and x>.34:
        # Fair the photographed shoulder in the normal-limited zone. Blend
        # along X, not in chord space, keeping the open root unchanged.
        radius=spec.get('fair',54)*.001
        average=(fence.height(d,max(.400,x-radius),half)+
                 fence.height(d,min(half,x+radius),half))*.5
        crest=mix(crest,average,.5*smooth((x-.340)/.06))
    load=crest-z-h
    outer=smooth((x-.38)/(half-.38))
    a,b=spec['split']
    shares=[mix(q,p,outer)*.01 for q,p in zip(a,b)]
    # A short last flap can end on the inboard side of the tunnel. Blend
    # its run back into the previous blade before the free end. The
    # downstream tip and final cut are kept on distinct, explicit ribs.
    merge=smooth((x-spec['stop']*.001+.077)/.077) if 'stop' in spec else 0.
    if merge:
        transfer=merge*(shares[-1]-.027)
        shares[-2]+=transfer
        shares[-1]-=transfer
    # At a tip, the short trailing edge curves back up to the lip of
    # the previous element. Keep a tiny round-cut chord before the cap.
    lengths=[]
    for j,(u,weight) in enumerate(zip(start,shares)):
        ramp=spec['fan']*.001
        if u>.38:
            ramp*=1.6
        exposed=smooth((x-u)/ramp)
        portion=(1.-merge) if j==n-1 else merge if j==n-2 else 0.
        length=width*weight-min(width*weight*.54,cut*portion)
        lengths.append(mix(max(.004,min(.010,length*.42)),length,exposed))
    # Partition both total sweep and total rise. Reserve a working minimum
    # for the opening at each junction before bending the uppermost plies.
    if min(lengths)<.0025:
        raise ValueError(f'{d.id} negative chord in front flap at {x}')
    room=max(0.,load-.0095*n)
    stack=0.
    out=[]
    edge=y-c
    for j,(length,rise) in enumerate(zip(lengths,spec['loading'])):
        if j==n-2:
            rise+=spec['loading'][-1]*merge
        elif j==n-1:
            rise*=1.-merge
        fraction=length/(width*shares[j])
        lift=.0095+room*rise*.01*(.11+.89*fraction)
        stack+=lift
        overlap=min(.017,.33*length)
        datum_y=edge+overlap
        lip=z+h+stack-drop*((1.-merge) if j==n-1 else merge if j==n-2 else 0.)
        out.append((sx,datum_y,lip,length+overlap,0.))
        edge-=length
    return out


def saw(d,s,spec,slot,leaf):
    """Cut the trailing edge of this blade only. Re-use the original ribs
    on either side of the serrations and interpolate extra tooth stations.
    No decal, extra strips or changes to the first millimetres of the slot.
    """
    if 'comb' not in spec or spec['comb'][0]!=slot or d.lod==2:
        return leaf
    _,a,b,height,count=spec['comb']
    first,last=.001*a,.001*b
    if d.lod:
        count=(count+1)//2
    xs=[mix(first,last,t) for t in samples(count*2)]
    out=[q for q in leaf if abs(q[0])<first-.00025]
    for j,(x,y,z,c,h) in enumerate(sample(leaf,[s*u for u in xs])):
        tooth=.001*height*(j%2)
        out.append((float(x),float(y),float(z),float(c-tooth),float(h*(1.-tooth/c))))
    return out+[q for q in leaf if abs(q[0])>last+.00025]


def coating(d,spec,slot,s,half):
    """Each printed stripe occupies a chosen run of adjoining flaps.
    Some older wings have a second, separate logo lower down. Reuse the
    two real atlas panels and keep the undisturbed paint underneath.
    """
    window=(datum.HALF,half)
    if not d.paint_flap:
        return d.finish.side('frontWing' if slot else '@frontWing',s),window,None
    if 'paint' not in spec:
        count=len(spec['starts'])
        return (d.finish.side('@frontFlap' if slot else '@frontWing',s),window,
                (slot,count) if slot else None)
    tones=spec['paint']
    key=tones[slot]
    if key.startswith('@') and key in spec:
        window=at(spec,key)
    if not key.startswith('@') or not slot:
        return d.finish.side(key,s),window,None
    first=tones.index(key,1)
    count=tones[1:].count(key)
    return d.finish.side(key,s),window,(1+slot-first,count)


def film(d,part,spec,first,grid,key):
    """Seat a motif between the slot mouths. A reduced-height sign can
    otherwise disappear into a single joint on the axial camera.
    """
    area=spec.get('film',{}).get(key.split('+')[0].removesuffix('L'))
    limit=spec.get('carbonFrom',1000)*.001
    if area:
        project=d.finish.mapping(key)
        o=project(0.,0.)[1]
        h=project(0.,1.)[1]-o
        if h:
            for idx in range(first,first+4*(len(grid)-1)*(len(grid[0])-1)):
                u,v=part.uv[idx]
                part.uv[idx]=(u,o+h*mix(*area,(v-o)/h))
    if 'carbonFrom' in spec:
        ink=d.finish.mapping('carbon')(.5,.5)
        width=len(grid[0])-1
        start=next((k for k in range(width)
                    if abs(grid[0][k][0]+grid[0][k+1][0])*.5>=limit),width)
        for j in range(len(grid)-1):
            end=first+(j+1)*4*width
            n=4*(width-start)
            part.uv[end-n:end]=[ink]*n


def layers(d,part,s,spec,half):
    cols=[(s*x,*profile(d,spec,x,half)) for x in ribs(d,spec,half)]
    shade,window,_=coating(d,spec,0,s,half)
    begin=len(part.pts)
    cursor=len(part.uv)
    main=section(part,cols,shade,fwd=s<0,reverse=s<0,t=.096,
                 window=window,neutral=True)
    film(d,part,spec,cursor,main,shade)
    audit=[(begin,len(cols),len(main),len(datum.surface(d.lod,False)))]
    layout=[build_plan(d,spec,col,half) for col in cols]
    gaps=fence.slot_curve(d,cols,half)
    if d.year<2019:
        # A steep return can bring the actual inclined sections closer
        # together than the design stations. Leave extra room there while
        # retaining the narrow Y250 projection of the 2015–16 cars.
        gaps=np.maximum(gaps,[.0058+.00061*smooth((abs(x)-.415)/.129)
                              for x,*_ in cols])
    leaves,openings=[],[]
    previous=cols
    stop=spec.get('stop',1000)*.001
    for j,x0 in enumerate(at(spec,'starts')):
        # Solve on the full station grid, then trim the free inner point.
        # This lets the next element start slightly inboard of the previous
        # one without extrapolating its end angle into the neutral profile.
        fitted,gap=stacked_blade(previous,[r[j] for r in layout],not j,gaps,
                                 main_skin=main if not j else None)
        first=next(i for i,row in enumerate(fitted) if abs(row[0])==x0)
        cols_j=[row for row in fitted[first:] if j+1<len(spec['starts']) or abs(row[0])<=stop]
        cols_j=saw(d,s,spec,j+1,cols_j)
        leaves.append(cols_j)
        openings.append(gap)
        tone,window,band=coating(d,spec,j+1,s,half)
        begin=len(part.pts)
        cursor=len(part.uv)
        grid=section(part,cols_j,tone,fwd=s<0,reverse=s<0,t=.066,camber=.031,
                     detail=True,window=window,band=band)
        film(d,part,spec,cursor,grid,tone)
        audit.append((begin,len(cols_j),len(grid),len(grid)))
        previous=fitted
    return cols,leaves,openings,audit


def junctions(d,part,s,spec,cols,leaves):
    """Match both ends of each spacer to the local camber, including where a
    partial blade cuts back. Slender longitudinal section, 4.4 mm thickness.
    """
    for j,(a,b) in enumerate(zip([cols]+leaves,leaves)):
        for k,rib in enumerate(at(spec,'bridges')):
            if d.lod==2 and k%2:
                continue
            x=s*(rib+(.007 if j%2 else 0.))
            if abs(x)<max(abs(a[0][0]),abs(b[0][0]))+.006:
                continue
            if abs(x)>min(abs(a[-1][0]),abs(b[-1][0]))-.005:
                continue
            _,y,z,c,h=sample(a,[x])[0]
            _,v,w,u,r=sample(b,[x])[0]
            # Both lips are curved, so set the feet just behind the leading
            # radius and just ahead of the vertical trailing face.
            p=(x,y-.945*c,z+.945*h-.0064*c)
            q=(x,v-.129*u,w+.129*r-.014*u)
            part.rod('graphite',p,q,.0053,.00565,steps=d.level(7,5,4),
                     hint=(1,0,0),oval=.394)
    x=s*spec['adjuster']*.001
    _,y,z,c,h=sample(leaves[-2],[x])[0]
    _,v,w,u,r=sample(leaves[-1],[x])[0]
    p=(x,y-.84*c,z+.84*h-.016*c)
    q=(x,v-.28*u,w+.28*r-.021*u)
    part.rod('matte',p,q,.0076,.0062,steps=d.level(11,7,5))
    if d.lod==2:
        return
    for level,offset,rise in spec.get('hinges',()):
        # W12 launch wing. Narrow tabs wrap the inter-element seam.
        # Anchor in both local chords so that they follow the arch.
        u=s*offset*.001
        _,a,b,c,h=sample(leaves[level-1],[u])[0]
        _,e,f,g,l=sample(leaves[level],[u])[0]
        root=(u,a-.79*c,b+.79*h-.015*c)
        pivot=(u,e-.41*g,f+.41*l-.016*g)
        tip=(u,e-.27*g,min(pivot[2]+rise*.001,datum.box(d.year,d.floorZ)[1]-.002))
        part.rod('matte',root,pivot,.012,.017,steps=8,hint=(1,0,0),oval=.146)
        part.rod('graphite',pivot,tip,.017,.007,steps=8,hint=(1,0,0),oval=.146)
    top=min(q[2]+.015,datum.box(d.year,d.floorZ)[1]-.001)
    head=x,q[1]-.002,top
    part.rod('brushed',q,head,.00345,steps=8)
    part.rod('raw',(x,head[1],top-.004),head,.0056,steps=6,flat=True)
    if not d.lod:
        part.rod(spec.get('screw','alloy'),(x,head[1],top-.00035),(x,head[1],top+.00042),
                 .0044,steps=6)


def gauge(d,part,s,spec,half):
    """Rear-facing sensor. Its stalk enters the inner face of the plate,
    independently of the continuous wing profiles. The housing has a
    rounded nose, a narrow body and a recessed black lens at the rear.
    """
    if 'sensor' not in spec:
        return
    extension,depth,height=at(spec,'sensor')
    x=s*(half-extension)
    y=d.wb+datum.edge(d.year,half)-depth
    z=d.floorZ+height
    tone=spec.get('housing','graphite')
    # Local X length < 50 mm, rod section < 15 x 30 mm.
    part.rod(tone,(s*(half-.0021),y,z),(x,y,z),.0141,.0109,steps=d.level(9,6,4),
             hint=(0,0,1),oval=.41)
    n=d.level(12,8,5)
    rings=[]
    for v,r in [(-.024,.0105),(-.019,.0137),(.006,.0137),(.017,.0108),(.023,.002)]:
        rings.append([(x+r*cos(a),y+v,z-r*sin(a)) for a in arc(n)])
    part.grid(tone,rings,wrap=True)
    part.poly('shadow',rings[0][:-1],True)
    part.poly(tone,rings[-1][:-1])
    if d.lod<2:
        part.rod('matte',(x,y-.024,z),(x,y-.0249,z),.00825,steps=n)
        part.rod('visor',(x,y-.02486,z),(x,y-.02523,z),.0056,steps=n)


def gurney(d,part,s,spec,leaf):
    """Thin return on only the chosen portion of the final element."""
    if 'trim' not in spec:
        return
    start,end,h=at(spec,'trim')
    nodes=[start,*[abs(a[0]) for a in leaf if start<abs(a[0])<end],end]
    # Build the L-shaped flange on the lip itself. The web runs downward
    # from the pressure face of the inverted aerofoil towards the underside.
    rows=[]
    for x,y,z,c,r in sample(leaf,[s*u for u in nodes]):
        v,t=y-c,z+r
        rows.append([(x,v+.0035,t-.0035*r/c-.002*c),
                     (x,v-.00052,t+.00032),
                     (x,v-.00052,t-h),(x,v+.00072,t-h),
                     (x,v+.00072,t-.00143),(x,v+.0035,t-.0035*r/c-.002*c-.001),
                     (x,v+.0035,t-.0035*r/c-.002*c)])
    part.grid('matte',rows,flip=s<0,wrap=True,smooth=False)
    part.poly('matte',rows[0][:-1],s>0)
    part.poly('matte',rows[-1][:-1],s<0)


def strakes(d,part,s,spec,cols):
    """Swept under-wing turning strakes stop inside the mainplane laminate.
    On a 2019+ wing only the two narrow guides in the measured band remain.
    """
    from wings import foil_thickness
    positions=(at(spec,'strakes') if d.year<2019 else
               [x*.001 for x in fence.CROWNS[d.id][2:4]])
    for i,x in enumerate(positions):
        sweep=(.015 if d.year>=2019 else .029)*(1. if i%2 else .65)
        ts=samples(d.level(11,7,4))
        top=[]
        bottom=[]
        for t,(a,y,z,c,r) in zip(ts,sample(cols,[s*(x+sweep*u) for u in ts])):
            f=.14+.805*t
            h=z+r*f-c*(foil_thickness(f,.096)+.136*f*(1.-f))
            limit=.149 if d.year>=2019 else .231
            cap=min(d.floorZ+limit,h+.0021)
            lo=d.floorZ+.0757+.001*t
            if cap<lo+.001:
                continue
            rake=smooth((t+.03)/.32)
            foot=mix(max(lo,cap-.003),lo,rake)
            top.append((a,y-c*f,cap))
            bottom.append((a,y-c*f,min(foot,cap-.00085)))
        if len(top)>1:
            part.slab('carbon',[(x-s*.0023,y,z) for x,y,z in top+bottom[::-1]],
                      (s*.0046,0.,0.),flip=s<0)


def curtain(part,s,rows,tone='carbon',gauge=.0038):
    """Seal both skins and all four edges of a swept turning vane.
    Columns go aft, rows up. The last row may lean or curl inboard.
    """
    outer=[[(x+s*gauge*.5,y,z) for x,y,z in row] for row in rows]
    inner=[[(x-s*gauge*.5,y,z) for x,y,z in row] for row in rows]
    part.grid(tone,outer,flip=s>0)
    part.grid('carbon',inner,flip=s<0)
    for k in (0,-1):
        part.grid('raw',[inner[k],outer[k]],flip=(s>0)==(k==0))
        part.grid('raw',[[row[k] for row in a] for a in (inner,outer)],
                  flip=(s<0)==(k==0))


def prop(d,part,s,x,m,first,last,sweep,up,paint,perch=False):
    """Vertical wall on the pressure side of the mainplane. The lower
    leading return curves towards the nose. The upper return meets every
    tier in the cantilever. Closed rather than a two-sided sheet.
    """
    foot=s*(x+sweep)
    _,y,z,c,h=sample(m,[foot])[0]
    _,start,low,c0,h0=sample(first,[s*x])[0]
    _,end,high,depth,rise=sample(last,[s*x])[0]
    if perch:
        # A slotted support between two stages is a different object from
        # the long wall underneath the auxiliary wing. It stops on the
        # first blade and does not obstruct the throat of the tunnel.
        rows=[]
        for t in samples(d.level(5,3,2)):
            u=smooth(t)
            row=[]
            for v in samples(d.level(4,3,2)):
                a=.14+.74*v
                b=.10+.78*v
                yp=mix(start-a*c0,end-b*depth,u)+.0045*(1-v)*sin(pi*t)
                base=low+h0*a-.124*c0*a*(1.-a)
                cap=high+rise*b-.124*depth*b*(1.-b)
                row.append((s*(x+.004*sin(pi*t)*(v-.5)),yp,mix(base,cap,t)))
            rows.append(row)
        curtain(part,s,rows,paint,.00314)
        return
    rows=[]
    for t in samples(d.level(9,5,3)):
        u=smooth(t)
        off=sweep*(1-u)
        points=[]
        for v in samples(d.level(8,5,3)):
            f=.074+.677*v
            yp=mix(y-c*f,mix(start-.004,end-depth+.005,v),u)
            # A swept outer rib closes towards the diagonal in plan. Ease
            # the forward hook before touching the envelope at mid-height.
            slack=d.wb+datum.edge(d.year,x+off)-yp-.001
            yp+=min(.023,max(0.,slack))*(1-v)*sin(pi*t)
            bottom=z+h*f-.136*c*f*(1-f)
            tip=mix(low,high+rise,v)
            # A fin often projects above the forward part of the cascade.
            top=mix(tip,max(low,high+rise),.78)+up*(1-v)
            zp=mix(bottom,min(top,d.floorZ+.2735),t)
            points.append((s*(x+off-.014*sin(pi*v)*sin(pi*t)),yp,zp))
        rows.append(points)
    curtain(part,s,rows,paint)


def face_print(d,part,s,mark,first,up):
    """A small sign can sit on a sloping auxiliary plane, cropped out of
    the existing side-specific chart. This only reprojects the top grid.
    """
    key,left,bottom,right,top=mark
    if s<0:
        left,right=1.-right,1.-left
    project=d.finish.mapping(d.finish.side(key,s))
    n,m=len(up),len(up[0])
    lo,hi=abs(up[0][0][0]),abs(up[0][-1][0])
    for k in range(first,first+4*(n-1)*(m-1)):
        j=(k-first)//4
        row=j//(m-1)
        col=j%(m-1)
        side=(k-first)%4
        ix=col+(side in ((1,2) if s<0 else (2,3)))
        iy=row+(side in ((2,3) if s<0 else (1,2)))
        u=ratio(abs(up[iy][ix][0]),lo,hi)
        v=.5-.5*cos(pi*iy/(n-1))
        part.uv[k]=project(mix(left,right,u if s<0 else 1.-u),mix(bottom,top,v))


def cascades(d,part,s,spec,half,cols,leaves):
    """Off-axis structures through 2018. Each rack has its own footprint,
    number of aerofoils, incidence, wash, inlet and independent inboard
    cantilever. Preserve the open space above the tunnel in the mainplane.
    """
    from wings import foil_thickness
    racks=[]
    for rack in spec['racks']:
        near,far=at(rack,'span')
        if not far:
            far=half
        offset,chord,low,high,sweep,lift=at(rack,'shelf')
        bow,belly,crown,turn,shorten=at(rack,'arc')
        n=rack['foils']
        # The leading edge is more heavily radiused than the outlet. A
        # shorter inner chord leaves the small central vane exposed.
        count=d.level(11,7,5) if far==half else d.level(8,5,3)
        if turn:
            # Place knots by angle in the initial return. This retains
            # its almost upright section in the intermediate/track LOD.
            m=d.level(5,3,2)
            run=[near+turn*(1.-cos(a)) for a in arc(m,0.,pi/2)]
            run.extend(mix(near+turn,far,t) for t in samples(count-m+1)[1:])
        else:
            run=[mix(near,far,t) for t in samples(count)]
        xs=[s*x for x in run]
        base=np.stack([sample(rows,xs) for rows in [cols]+leaves])
        ribs=[]
        for j,x in enumerate(run):
            t=ratio(x,near,far)
            rolled=turn-max(0.,turn**2-max(0.,near+turn-x)**2)**.5
            shoulder=sin(pi*t)
            arc_y=bow*shoulder-.71*shorten*(1.-t)**4
            start=d.wb+datum.edge(d.year,x)-offset-sweep*t+arc_y
            length=chord-shorten*(1.-t)**4-.005*t**8+bow*.53*shoulder
            dz=lift*smooth(t)
            floor=low+d.floorZ+dz+belly*shoulder+rolled
            roof=min(high+d.floorZ+dz+crown*shoulder+rolled*.42,d.floorZ+.2725)
            # Check the adjacent upper skins in the rack footprint. The
            # first cascade's nose must clear the main tunnel on either side.
            height=d.floorZ+.112
            for i,(axis,a,b,c,h) in enumerate(base[:,j,:]):
                if abs(axis-s*x)>.0001:
                    continue
                if a<start-length or a-c>start:
                    continue
                q=.096 if not i else .066
                for f in (.0,.14,.44,.74,1.):
                    v=a-f*c
                    if start-length<=v<=start:
                        z=b+h*f+c*(foil_thickness(f,q)-.124*f*(1.-f))
                        height=max(height,z-(start-v)/length*(roof-floor)*.61)
            floor=max(min(floor,roof-.0157*n),height+.018)
            if roof-floor<.014*n:
                raise ValueError(f'{d.id} cascade clearance at {x:.3f}: {floor:.4f} to {roof:.4f}')
            ribs.append((s*x,start,floor,length,roof-floor))
        prev=None
        banks=[]
        for i in range(n):
            col=[]
            for x,y,z,c,h in ribs:
                # Broad low front element, short upturned upper lip.
                t=(i+1)/n
                a,b=(i/n)**.816,t**.816
                q,r=(i/n)**1.39,t**1.39
                overlap=.007 if i else 0.
                col.append((x,y-c*a+overlap,z+h*q,c*(b-a)+overlap,h*(r-q)))
            if prev:
                col,_=stacked_blade(prev,col,False,.00645)
            colour=rack['tone'] if i==n-1 else rack.get('under','carbon')
            if colour.startswith('@') and not d.paint_flap:
                colour='frontWing'
            cursor=len(part.uv)
            grid=section(part,col,d.finish.side(colour,s),t=.066,camber=.031,
                         fwd=s<0,reverse=s<0,detail=True)
            if d.paint_flap and 'mark' in rack and rack.get('printOn',n)==i+1:
                face_print(d,part,s,rack['mark'],cursor,grid)
            prev=col
            banks.append(col)
        racks.append(banks)
        shift,crest=at(rack,'wall')
        mount=near+.0015+turn*.87
        prop(d,part,s,mount,cols,banks[0],banks[-1],shift,crest,rack.get('edge','carbon'))
        # A detached second canard returns to the first blade as well. A
        # transverse cascade ending in the full cheek already has a seat.
        if far<half-.004:
            prop(d,part,s,far-.0015,cols,banks[0],banks[-1],-.006,.002,'carbon')
        for rib in at(rack,'fins') if 'fins' in rack else ():
            prop(d,part,s,rib,cols,banks[0],banks[-1],.008,.013,'matte',
                 perch=n>1 and not rack.get('spine'))
    return racks


def cheek_vanes(d,part,s,spec,half):
    """Low, rearward swept flicks seen on the outside of some 2015–18
    cheeks. Thick rounded rims, a rolled outboard return and no cut in the
    uninterrupted side projection of the underlying endplate.
    """
    for item in spec.get('canards',()):
        inset,depth,start,end,width,sweep=(q*.001 for q in item)
        radius=.0052
        n=d.level(4,3,2)
        l=d.level(9,5,3)
        rows=[]
        for angle in [None]+arc(n,0.,1.45):
            # The root overlaps the painted cheek. The upper and lower
            # sides converge around a rounded end with a finite blunt edge.
            off=-.001 if angle is None else width-radius+radius*sin(angle)
            q=max(0.,off/width)
            x=half+off
            y=d.wb+datum.edge(d.year,x)-inset-sweep*q
            size=depth*(1.-.39*q*q)
            h=.0058 if angle is None else .0058-radius*(1.-cos(angle))
            def point(u,dz):
                z=d.floorZ+mix(start,end,u)+.007*q*q-.006*sin(pi*u)
                return (s*x,y-size*u,z+dz)
            top=[point(t,h) for t in samples(l)]
            rear=[point(1.+h*cos(a)/size,h*sin(a)) for a in arc(2*n,pi/2,-pi/2)[1:-1]]
            low=[point(t,-h) for t in samples(l)[::-1]]
            nose=[point(-h*cos(a)/size,h*sin(a)) for a in arc(2*n,-pi/2,pi/2)[1:-1]]
            rows.append(top+rear+low+nose+[top[0]])
        part.grid(spec.get('cheekTone','matte'),rows,wrap=True,flip=s<0)
        part.poly('carbon',rows[0][:-1],s>0)
        part.poly('raw',rows[-1][:-1],s<0)


def cant(d,part,start,end,spec,half):
    """Incline the cheek with its receiving profiles, holding the shoe and
    its projected plan fixed. A shear along the 2017+ diagonal preserves
    the boundary of the swept volume. Keep the UV on the actual laminate.
    """
    lean=.001*spec['lean']
    m=datum.diagonal(d.year)[1]
    h=.220 if d.year>=2019 else .195
    for i in range(start,end):
        x,y,z=part.pts[i]
        t=smooth((abs(x)-half+.121)/.106)
        if t:
            dx=lean*t*(z-d.floorZ-.08)/h
            part.pts[i]=(x+(dx if x>0 else -dx),y-m*dx,z)


def curled_foot(d,part,s,spec,half):
    """C41. The aft overhang is the upper return of the footplate
    alongside the wall. It leaves a low channel between the rolled sole
    and the lip, without cutting a hole through the red endplate.
    """
    offset,length,width=at(spec,'curl')
    steps=d.level(5,3,2)
    rows=[]
    # A rolled edge radius of about 5 mm. Keep the flange inside Z110.
    for a in [None]+arc(steps,0.,pi/2-.06):
        x=half+.002 if a is None else half+width-.0052+.0052*sin(a)
        t=ratio(x,half+.002,half+width)
        yc=d.wb+offset+.031*t*t
        run=length-.036*t*t
        mid=d.floorZ+.1024+.0016*t
        h=.0053 if a is None else .0053-.0052*(1.-cos(a))
        def corner(y,u):
            return [(s*x,y+u*h*cos(r),mid+h*sin(r))
                    for r in arc(2*steps,u*pi/2,-u*pi/2)]
        strip=corner(yc+run,1)+corner(yc,-1)
        rows.append(strip+[strip[0]])
    part.grid('carbon',rows,wrap=True,flip=s>0)
    part.poly('carbon',rows[0][:-1],s<0)
    part.poly('carbon',rows[-1][:-1],s>0)
    if s>0:
        m=d.aero_section['front']
        m['shoeRange']=(*m['shoeRange'][:2],len(part.pts))


def front(d):
    from nose15 import supports
    spec=workshop(d.year)[d.id]
    part=d.part('front_wing',(0,d.wingY-.097,.122))
    half=fence.fence_x(d)
    datum.centre(d,part,spec.get('centre',d.form.get('centreTone','carbon')))
    if 'centreMap' in spec or 'badge' in spec:
        # Continue a spanwise stripe over the fixed middle strip. Sample
        # the inboard edge of the team's existing paint by chord length.
        _,begin,n,m=d.neutral_grid[0]
        chord=datum.surface(d.lod,True)
        lookup=d.finish.mapping(spec.get('badge','@frontWing'))
        offset=0
        for face in part.faces[:(n-1)*(m-1)]:
            for idx in face:
                f=chord[(idx-begin)//m][0]
                u=spec.get('centreMap',ratio(part.pts[idx][0],datum.HALF,-datum.HALF))
                part.uv[offset]=lookup(u,ratio(f,0.,1.))
                offset+=1
    for s in SIDES:
        j=len(part.pts)
        cols,leaves,openings,audit=layers(d,part,s,spec,half)
        junctions(d,part,s,spec,cols,leaves)
        gurney(d,part,s,spec,leaves[-1])
        cap=d.part('front_wing_ep_'+('r' if s>0 else 'l'),(s*half,d.wingY-.214,.145),part)
        racks=cascades(d,cap,s,spec,half,cols,leaves) if d.year<2019 else []
        if s>0:
            d.aero_section['front']={'profile':cols,'leaves':leaves,'gapsMm':openings,
                'elements':len(leaves)+1,'cascades':racks,'leanMm':spec['lean'],
                'grids':audit}
        fence.cheek(d,cap,s,half)
        cheek_vanes(d,cap,s,spec,half)
        gauge(d,cap,s,spec,half)
        strakes(d,cap,s,spec,cols)
        cant(d,part,j,len(part.pts),spec,half)
        cant(d,cap,0,len(cap.pts),spec,half)
        foot_start=len(cap.uv)
        fence.shoe(d,cap,s,half)
        if 'curl' in spec:
            curled_foot(d,cap,s,spec,half)
        if 'soleTone' in spec:
            ink=d.finish.mapping(spec['soleTone'])(.5,.5)
            cap.uv[foot_start:]=[ink]*(len(cap.uv)-foot_start)
    supports(d,part)
