"""Front wings for the 1998–2009 chassis built by OverCut.

Dimensions in the workshop files are original visual fits, in millimetres.
The 2009 drawings use the prescribed centre profile. Earlier wings have a
continuous primary blade right to the centreline. The dark slit under a
flap, its overlap in plan and the curved line of its lip are independent.
"""
from functools import lru_cache
from math import cos, pi

import numpy as np

from design import HERE, load
import frontdatum as fd
from hinges import sample, stacked_blade
from surface import SIDES, arc, mix, ratio, samples, smooth
from wings import _LOWER, foil_thickness, section


@lru_cache(maxsize=12)
def drawings(year):
    return load(HERE/'research'/'wing98'/f'{year}.json')


def stations(rows,half):
    # The last section is always at the inner face of the actual endplate.
    return [[x*.001 if i<len(rows)-1 else half,*(n*.001 for n in values)]
            for i,(x,*values) in enumerate(rows)]


def primary(d,bed,half):
    """x, plan setback, clearance to lower plane, local chord, incidence.

    Height is set at the underside of the profile. A negative clearance
    allows the exceptions in the central area of the spoon, the twin
    hollows of the W and the stepped wings of the 2001 season.
    """
    low,high=fd.box(d.year,d.floorZ)

    def cut(x):
        sweep,clearance,chord,rise=(fd.slew(bed,x,j) for j in range(1,5))
        lead=d.wingY-sweep
        base=min(f*rise-q*chord for f,q in _LOWER)
        room=low+clearance
        if d.year>=2005:
            room=max(room,d.floorZ+.0507)
        if abs(x)>=.249999:
            room=max(room,low+.0006)
        height=room-base
        return lead,height,chord,rise

    return cut


def positions(d,r,half,bed,loading):
    """Retain the spanwise transitions and exact cut-lines at every LOD."""
    core=[0.,half,loading[0][0],.25]+[x*.001 for x in r.get('cuts',[])]
    if 'apron' in r:
        core.append(r['apron'][1]*.001)
    extra=[row[0] for row in bed+loading]
    for foil in r.get('foils',[]):
        extra.extend(v[0]*.001 for v in foil['trace'][:-1])
    keep=set(core)
    for x in extra+list(arc(d.level(19,8,4),0.,half)):
        if 0.<x<half and min(abs(x-t) for t in keep)>d.level(.004,.008,.014):
            keep.add(x)
    return sorted(keep)


def paint(d,r,s,i,half,n):
    """Shared team paint interleaved with signed panel coordinates.

    The central stripe is a continuation of the edge of the printed panel.
    Every side is read independently to keep its inscriptions upright.
    """
    a,b,c,e=r.get('label',[r['loading'][0][0],0,r['loading'][0][0],0])
    if not i:
        return d.finish.side('@frontWing',s),(.001*a,half-.001*b),(1,1)
    wrap=r.get('wrap',d.art['paint'].get('spanFlaps')) and n>1
    if d.paint_flap and not r.get('foilPrint') and (wrap or i==(1 if r.get('printFirst') else n)):
        mat=d.finish.side('@frontFlap',s)
    else:
        mat=d.finish.side(r.get('unprinted',d.form.get('flapTone','frontWing')),s)
    return mat,(.001*c,half-.001*e),(i,n) if wrap else (1,1)


def blade(d,part,cols,s,mat,window,band=None,bridge=False):
    """One blade half with a shared tangent at the centreline.

    Leave its centre open, bind the two skins at X=0 afterwards. A very
    thin end cap remains inside the removable cheek. UV by physical span
    and chord, independent of vertex count and cosine distribution.
    """
    if bridge:
        count,t,k=d.level(8,5,3),.062,.076
    elif band:
        count,t,k=d.level(6,4,2),.066,.124
    else:
        count,t,k=d.level(10,6,3),.096,.136
    i,n=band or (1,1)
    fractions=[.5-.5*cos(u) for u in arc(count,0.,pi)]
    def shape(sign):
        return [[(x,y-f*c,z+f*h+c*(sign*foil_thickness(f,t)-k*f*(1.-f)))
                 for x,y,z,c,h in cols] for f in fractions]
    def paint_uv(p,u,v):
        u=ratio(abs(p[0]),*window)
        return (1.-u if s>0 else u,(fractions[round(count*v)]+i-1)/n)
    top,bottom=shape(1),shape(-1)
    part.grid(mat,top,flip=s>0,uv=paint_uv)
    part.grid('carbon',bottom,flip=s<0)
    part.grid('carbon',[bottom[0],top[0]],flip=s>0)
    part.grid('raw',[bottom[-1],top[-1]],flip=s<0)
    part.poly('graphite',[t[-1] for t in top]+[t[-1] for t in reversed(bottom)],flip=s<0)
    if cols[0][0]:
        part.poly('graphite',[t[0] for t in top]+[t[0] for t in reversed(bottom)],flip=s>0)
    return top


def trim(d,r,load,base,half):
    """Set each slot's overlap, height fraction and local plan reach.

    The trailing line is independent of the primary chord. A narrow central
    scallop can move the lower and upper tips by quite different amounts.
    """
    low,high=fd.box(d.year,d.floorZ)
    sx,y,z,ch,h=base
    x=abs(sx)
    width=fd.slew(load,x,1)-ch
    crest=low+fd.slew(load,x,2)
    if x>.25:
        crest=min(crest,high-.009)
    # The heel and the foot curl also need room before the tyre.
    onset=(d.axles[0]-d.tyreF)*.5
    room=y-d.wb-d.radF-.077-ch
    width=mix(width,min(width,room),smooth((x-onset+.149)/.126))
    weights=r.get('split',[])
    ratio_out=r.get('outer',weights)
    mix_amount=smooth((x-.27)/(half-.34))
    share=[.01*mix(a,b,mix_amount) for a,b in zip(weights,ratio_out)]
    share.append(1.-sum(share))
    # A shorter, steeper last flap supplies a greater fraction of rise.
    gains=[q*(1.+j*.35) for j,q in enumerate(share)]
    if width<.024 or min(share)<.115:
        raise ValueError(f'{d.id} flap span collapsed at {sx}')
    lips=[]
    prev=y-ch
    zlip=z+h
    swing=crest-zlip
    for j,q in enumerate(share):
        length=width*q
        overlap=min((.017 if not j else .013),.43*length)
        lift=gains[j]/sum(gains)
        zlip+=lift*swing
        lips.append((sx,prev+overlap,zlip,length+overlap,0.))
        prev-=length
    return lips


def register(d,part,r,mat,s,band,grid,cursor,begin):
    """Keep the text level on shoulders of different length. Project each
    printed lip against the chosen section, independently of vertex count.
    """
    if 'register' not in r or not mat.startswith('@'):
        return
    x,strength=r['register']
    _,y,z=sample(grid[0],[s*.001*x])[0]
    _,ye,ze=sample(grid[-1],[s*.001*x])[0]
    total=y-ye+1.18*(ze-z)
    if total<=.017:
        raise ValueError(f'{d.id} short reference for label')
    mapper=d.finish.mapping(mat)
    origin=mapper(.5,0.)[1]
    span=mapper(.5,1.)[1]-origin
    n=(len(grid)-1)*(len(grid[0])-1)
    i,count=band
    for face in part.faces[begin:begin+n]:
        for index in face:
            _,a,h=part.pts[index]
            old_u,old_v=part.uv[cursor]
            f=ratio(y-a+1.18*(h-z),0.,total)
            desired=origin+span*(f+i-1)/count
            part.uv[cursor]=(old_u,mix(old_v,desired,strength*.01))
            cursor+=1


def apron(part,grid,cursor,face,x):
    """One sign between drop plates across the seam of both flap halves.

    The centre has its own UV island. It is the same curved element as
    the two outboard flaps, with neither a false slot nor a sticker mesh.
    """
    slot,stamp=part.surface('@number')
    n,m=len(grid)-1,len(grid[0])-1
    if grid[0][0][0]!=0 or not any(abs(p[0])==x for p in grid[0]):
        raise ValueError(f'{part.build.id} missing central apron')
    first=part.faces[face][0]
    for j in range(face,face+m*n):
        indices=part.faces[j]
        if all(abs(part.pts[i][0])<=x for i in indices):
            part.ids[j]=slot
            for k,i in enumerate(indices):
                u=.5-.5*part.pts[i][0]/x
                v=((i-first)//(m+1))/n
                part.uv[cursor+k]=stamp(u,.5-.5*cos(v*pi))
        cursor+=4


def layers(d,part,r,s,half):
    bed=stations(r['bed'],half)
    load=stations(r['loading'],half)
    evaluate=primary(d,bed,half)
    cols=[(s*x,*evaluate(x)) for x in positions(d,r,half,bed,load)]
    n=1+len(r.get('split',[]))
    begin=len(part.pts)
    tone,bounds,_=paint(d,r,s,0,half,n)
    main=blade(d,part,cols,s,tone,bounds)
    audit=[(begin,len(cols),len(main),len(main))]
    # A separate column before the first active flap would make the
    # alternate skin calculation extrapolate under a deep centre scoop.
    first=next(j for j,k in enumerate(cols) if abs(k[0])==load[0][0])
    previous=cols[first:]
    plan=[trim(d,r,load,c,half) for c in previous]
    openings,leaves=[],[]
    # These are construction targets. The 5–15 mm probe is a modelling
    # check, not an assertion that the later slot rule applied in 1998.
    gaps=np.array([.0094+.0016*smooth((abs(x)-.137)/.215) for x,*_ in previous])
    if 'slots' in r:
        inside,outside=r['slots']
        gaps=np.array([.001*mix(inside,outside,smooth((abs(x)-.14)/.19)) for x,*_ in previous])
    for j in range(n):
        fitted,clear=stacked_blade(previous,[p[j] for p in plan],not j,gaps,
                                  main_skin=[row[first:] for row in main] if not j else None)
        start=.001*r.get('cuts',[])[j-1] if j and 'cuts' in r else load[0][0]
        leaf=[row for row in fitted if abs(row[0])>=start]
        mat,bounds,band=paint(d,r,s,j+1,half,n)
        begin=len(part.pts)
        cursor=len(part.uv)
        face=len(part.faces)
        up=blade(d,part,leaf,s,mat,bounds,band)
        register(d,part,r,mat,s,band,up,cursor,face)
        if 'apron' in r and r['apron'][0]==j+1:
            apron(part,up,cursor,face,r['apron'][1]*.001)
        audit.append((begin,len(leaf),len(up),len(up)))
        leaves.append(leaf)
        openings.append(clear)
        previous=fitted
    return cols,leaves,openings,audit

def camber(column,t,curve=.034):
    x,y,z,c,h=column
    return (x,y-t*c,z+h*t-4*curve*c*t*(1.-t))


def flap_fence(d,part,s,leaves,rail):
    """Swept fence on the outboard ends of the MP4-22 red flaps.

    Both halves seat in the foil mid-surface. Leave the slot open under
    the fence, joining only the strip over the rear edge of the first flap.
    """
    a,b,c=(s*.001*v for v in rail)
    lines=[]
    for (x0,x1),leaf,trace in zip(((a,b),(b,c)),leaves,(
        ((.19,.001),(.42,.007),(.75,.018),(.98,.024)),
        ((.116,.016),(.285,.024),(.65,.033),(.932,.03),(.996,.016)))):
        for u,h in trace:
            x=mix(x0,x1,u)
            p=sample(leaf,[x])[0]
            _,y,z=camber(p,u,.031)
            lines.append([(x+s*dx,y,z+dz) for dx,dz in
                          ((-.0017,0.),(.0017,0.),(.0014,h),(-.0014,h),(-.0017,0.))])
    part.grid('second',lines,flip=s<0,smooth=False,wrap=True)
    part.poly('second',lines[0][:-1],flip=s>0)
    part.poly('second',lines[-1][:-1],flip=s<0)
    if not d.lod:
        part.hose('raw',[row[2] for row in lines],.00145,5)
        # Thin adjuster over the slot, at the break in the Vodafone script.
        first=sample(leaves[0],[s*.274])[0]
        second=sample(leaves[1],[s*.274])[0]
        pin=[camber(first,t,.031) for t in (.72,.932)]
        pin.extend(camber(second,t,.031) for t in (.14,.32))
        pin[1]=(*pin[1][:2],pin[1][2]+.0045)
        pin[2]=(*pin[2][:2],pin[2][2]+.0035)
        part.hose('alloy',pin,.00185,6)


def braces(d,part,r,s,cols,leaves):
    """Thin metal bridges between each pair of curved surfaces, with an
    optional inboard pitch adjuster. Keep the fittings off the printed face.
    """
    for j,(lower,upper) in enumerate(zip([cols]+leaves,leaves)):
        for k,rib in enumerate(r['stays']):
            if d.lod==2 and k%2:
                continue
            x=s*(rib*.001-.005*j)
            if abs(x)<=abs(upper[0][0])+.003 or abs(x)>=abs(upper[-1][0])-.004:
                continue
            a=sample(lower,[x])[0]
            b=sample(upper,[x])[0]
            curve=.031 if j else .034
            band=[camber(c,u,q) for c,u,q in (
                (a,.856,curve),(a,.978,curve),(b,.214,.031),(b,.032,.031))]
            part.slab('carbon',[(x-.00145,y,z) for _,y,z in band],(.0029,0.,0.),flip=True)
    if 'flapFence' in r:
        flap_fence(d,part,s,leaves,r['flapFence'])
    if 'adjust' in r:
        x=s*r['adjust']*.001
        lower=leaves[-2] if len(leaves)>1 else cols
        a=camber(sample(lower,[x])[0],.778,.031 if len(leaves)>1 else .034)
        b=camber(sample(leaves[-1],[x])[0],.236,.031)
        part.rod('graphite',a,b,.0067,.00535,steps=d.level(8,6,4),oval=.76)
        if d.lod<2:
            cap=min(b[2]+.016,fd.box(d.year,d.floorZ)[1]-.006)
            part.rod('brushed',b,(x,b[1],cap),.0032,steps=6)
            part.rod('matte',(x,b[1],cap-.003),(x,b[1],cap+.001),.006,steps=6,flat=True)
            if not d.lod:
                part.rod('alloy',(x,b[1],cap),(x,b[1],cap+.00125),.0038,steps=6)
    if not d.lod or 'wick' in r:
        # Gurney strip. Its chordwise leg is buried in the trailing edge.
        a,b,dz=r.get('wick',[0,900,3])
        lip=[p for p in leaves[-1] if a*.001<=abs(p[0])<=b*.001]
        if len(lip)>=2:
            fold=((-.0002,-.00055),(.0017,-.00055),(.0011,.00085),
                  (.0009,dz*.001),(-.0002,dz*.001))
            ribs=[[(x,y-c+v,z+h+w) for v,w in fold] for x,y,z,c,h in lip]
            shade=r.get('wickTone','raw')
            part.grid(shade,[u+u[:1] for u in ribs],flip=s<0,smooth=False,wrap=True)
            if lip[0][0]:
                part.poly(shade,ribs[0],flip=s>0)
            part.poly(shade,ribs[-1],flip=s<0)


def front(d):
    from mount98 import hang
    from tips98 import detail, span
    spec=drawings(d.year)[d.id]
    part=d.part('front_wing',(0,d.wingY-.097,.122))
    half=span(d,spec)
    if d.year==2009:
        fd.centre(d,part,spec.get('centre',d.form.get('centreTone','carbon')))
    start=len(part.pts)
    for s in SIDES:
        if d.year==2009:
            from wing15 import layers as adjustable
            cols,leaves,gaps,grids=adjustable(d,part,s,spec,half)
        else:
            cols,leaves,gaps,grids=layers(d,part,spec,s,half)
        if s>0:
            d.aero_section['front']={'profile':cols,'leaves':leaves,'gapsMm':gaps,
                'elements':len(leaves)+1,'plateX':half,'grids':grids}
        braces(d,part,spec,s,cols,leaves)
        cap=d.part('front_wing_ep_'+('r' if s>0 else 'l'),(s*half,d.wingY-.214,.145),part)
        detail(d,part,cap,s,spec,half,cols,leaves)
    if d.year!=2009:
        part.continuous(start)
    hang(d,part,spec,half)
    if d.feature('bridge-wing'):
        from mount98 import bridge
        bridge(d,part,spec,half)
    if d.feature('chin-wing'):
        from mount98 import chin
        chin(d,part,spec)
    if d.feature('walrus'):
        from paint.v10.bodywork import centre_fw26
        centre_fw26(d)
    if d.id=='2009-red-bull-rb5':
        from paint.v10.bodywork import barcelona_09
        for s in SIDES:
            barcelona_09(d,s)
