"""Visible dimensions, in metres in Blender, millimetres in the evidence files.

No scaling of the finished car. Axles are hard points, tyres sit at z=r and
the shell, suspension and wings are constructed between the corrected stations.
Keep the construction inputs distinct from measurements of the delivered mesh.
"""
from functools import lru_cache
import json
import math
from pathlib import Path

HERE=Path(__file__).resolve().parent
ENVELOPES=json.loads((HERE/'envelopes.json').read_text('utf-8-sig'))
LIMITS={
    'wheelbase':(2200,4000),'length':(3600,6000),'width':(1500,2250),'height':(780,1340),
    'trackFront':(1200,1990),'trackRear':(1190,1990),
    'tyreF':(210,385),'tyreR':(285,470),'diamF':(565,765),'diamR':(580,765),
    'nominalF':(195,355),'nominalR':(260,450),'rimF':(210,380),'rimR':(260,470),
    'front':(510,1450),'rear':(300,1060),'plateAft':(270,850),
    'wingF':(1000,2200),'wingR':(680,1400),'topR':(685,1150),'roof':(680,1300),
    'bodyHeight':(680,1220)
}


@lru_cache(maxsize=42)
def read_sheet(folder,year):
    path=HERE/'research'/folder/'dimensions'/f'{year}.json'
    if not path.is_file():
        return {}
    return json.loads(path.read_text('utf-8-sig'))


def evidence(key,folder,year):
    base=read_sheet(folder,year).get(key,{})
    wing=read_sheet('aero',year).get(key,{})
    if not wing:
        return base
    sources=list(base.get('sources',[]))
    for source in wing['sources']:
        if source not in sources:
            sources.append(source)
    record={**base,'sources':sources}
    for kind in ('spec','derived','photo'):
        values=dict(base.get(kind,{}))
        for field,row in wing.get(kind,{}).items():
            if field not in ('wingF','wingR','topR','trackFront','trackRear') or field in values:
                raise ValueError(f'{key} conflicting aero evidence for {field}')
            values[field]=[*row[:-1],sources.index(wing['sources'][row[-1]])]
        record[kind]=values
    record['aero']={k:v for k,v in wing.items() if k not in ('spec','derived','photo','sources')}
    if 'tipCheck' in wing:
        record['aero']['tipCheck']={**wing['tipCheck'],'source':sources.index(wing['sources'][0])}
    return record


def dimensions(d,record):
    """Read each station once. Keep evidence and incompatible numbers explicit."""
    values={}
    basis={}
    errors={}
    issues={}
    for kind in ('spec','derived','photo'):
        for field,row in record.get(kind,{}).items():
            if field not in LIMITS:
                raise ValueError(f'{d.id} unknown dimension {field}')
            if not isinstance(row,list) or len(row)!=(2 if kind=='spec' else 3):
                raise ValueError(f'{d.id} malformed {kind} {field} {row}')
            source=row[-1]
            if not isinstance(source,int) or not 0<=source<len(record.get('sources',[])):
                raise ValueError(f'{d.id} source index {field} {source}')
            lo,hi=LIMITS[field]
            if not lo<=row[0]<=hi or (kind!='spec' and row[1]<=0):
                raise ValueError(f'{d.id} implausible {field} {row}')
            if kind=='derived':
                terms=record['derivation'][field]
                if (abs(sum(mm for mm,_ in terms)-row[0])>.001 or
                        not all(0<=idx<len(record['sources']) for _,idx in terms)):
                    raise ValueError(f'{d.id} inconsistent derivation {field}')
            if field not in values:
                basis[field]=kind
                values[field]=row[0]/1000
                errors[field]=.0005 if kind=='spec' else row[1]/1000
    d.measurements=values
    # Technical sheets sometimes state a rounded overall width or class
    # limit. Preserve these figures, separately from fitted dimensions.
    d.nominal={}
    for field,(number,source) in record.get('nominal',{}).items():
        if (field not in LIMITS or basis.get(field)=='spec'
                or not LIMITS[field][0]<=number<=LIMITS[field][1]
                or not 0<=source<len(record.get('sources',[]))):
            raise ValueError(f'{d.id} nominal dimension {field}')
        d.nominal[field]=number
    d.evidence_type=basis
    d.tolerance=errors
    d.discrepancies=issues


def hard_points(d,record,length):
    """Resolve axle coordinates and the split of the measured overall length.

    front/rear in a photo run to the *outermost* part including wing shoes,
    lamp and nose. They need not equal the model's wing design stations.
    """
    dimensions(d,record)
    if 2022<=d.year<=2025:
        d.rearProfile=record['aero']['rearProfile']
    v=d.measurements
    f=d.form
    if 1995<=d.year<=1997 and d.evidence_type.get('height')=='spec' and not f.get('cameraStem'):
        # These cars have no television pod. Set the static ground clearance
        # from a known overall height and the 950 mm bodywork datum. Do not
        # use the quote if it would imply an implausible setup.
        clearance=v['height']-.950
        if .030-1e-8<=clearance<=.055+1e-8:
            d.floorZ=clearance
    gate=next(q for q in ENVELOPES['rows'] if q[0]<=d.year<=q[1])
    d.bounds=dict(zip(ENVELOPES['columns'],gate))
    def limit(name,value):
        bound=d.bounds[name]/1000
        if name=='topR' and d.bounds['datum']=='ref':
            # The reference plane and the ground are different planes. The
            # setup is a static artistic estimate, not the dynamic ride height.
            bound+=d.floorZ
        if value>bound and d.evidence_type.get(name)=='spec':
            d.discrepancies[name+'LimitMm']=round(1000*(value-bound),1)
            return value
        return min(bound,value)
    d.wb=v.get('wheelbase',d.wb)
    if d.year>=2022:
        maximum=.001*ENVELOPES['maxWheelbase'][str(d.year)]
        if d.wb>maximum:
            if d.evidence_type.get('wheelbase')=='spec' or d.wb-maximum>d.tolerance.get('wheelbase',0.):
                raise ValueError(f'{d.id} wheelbase conflicts with reference axles')
            d.wb=maximum
    wheels=next(r for r in ENVELOPES['wheels'] if r[0]<=d.year<=r[1])
    d.wheel_rules=wr=dict(zip(ENVELOPES['wheelColumns'],wheels))
    for suffix in ('F','R'):
        setattr(d,'tyre'+suffix,wr['guide'+suffix]*.001)
        setattr(d,'nominal'+suffix,v.get('nominal'+suffix,(wr['tread'+suffix] or 0)*.001 or None))
    for k in ('width','tyreF','tyreR','diamF','diamR','wingF','wingR'):
        setattr(d,k,v.get(k,f.get(k,getattr(d,k))))
    for suffix in ('F','R'):
        k='diam'+suffix
        if wr['dryMax'] and getattr(d,k)>wr['dryMax']*.001 and d.evidence_type.get(k)!='spec':
            setattr(d,k,wr['dryMax']*.001)
    d.wingF=limit('wingF',d.wingF)
    if 2009<=d.year<=2016 and d.evidence_type.get('wingF')!='spec':
        # 3.7.6. A thin shoe beyond the visible endplate must project
        # over 28,000 mm² (23,000 on the 1650 mm cars). Allow for the
        # rounded ends and the upward return at the outermost edge.
        d.wingF=max(d.wingF,1.781 if d.year<2014 else 1.634)
    # Appendix 1 §25. The virtual diveplane covers RS-FW-DP up to
    # Y=999 (2022), Y=997 (2023-25). It extends beyond the endplate.
    # A distant photo need not resolve this thin edge.
    if 2022<=d.year<=2025 and d.evidence_type.get('wingF')!='spec':
        d.wingF=max(d.wingF,1.9986 if d.year==2022 else 1.9946)
    if d.year==2026 and d.evidence_type.get('wingF')!='spec':
        # The top projection of the shoe covers Y=895. Leave room for
        # rounding the exposed leading edge back into the outer surface.
        d.wingF=max(d.wingF,1.796)
    d.wingR=limit('wingR',d.wingR)
    if 2001<=d.year<=2009 and d.evidence_type.get('wingR')!='spec':
        # §3.10. The inner face of the rear cheek is outboard of the
        # regulated blade window (480 mm through 2008, 355 mm in 2009).
        # Include the 8 mm sandwich, bolt head and a little clearance.
        d.wingR=max(d.wingR,.734 if d.year==2009 else .984)
    d.width=limit('width',d.width)
    # Track widths measure centre to centre. Avoid hiding a source conflict
    # (e.g. maximum regulated width vs an actual narrower wheel track).
    axle=[]
    for field,w,offset in (('trackFront',d.tyreF,0.),('trackRear',d.tyreR,.020)):
        axle.append(v.get(field,d.width-w-offset))
    if 'width' in v:
        # A quoted track is axle centre to centre. A shoulder and a nominal
        # tread are not interchangeable. Fit the free section, in plausible
        # limits, without moving a measured axle or changing the rim diameter.
        if 'trackFront' in v or 'trackRear' in v:
            candidates=[]
            for idx,track,width in ((0,'trackFront','tyreF'),(1,'trackRear','tyreR')):
                if track not in v or width in v:
                    continue
                known=getattr(d,width)
                want=d.width-axle[idx]
                suffix=width[-1]
                lower=max(LIMITS[width][0],wr['min'+suffix] or 0,wr['rim'+suffix] or 0)
                upper=min(LIMITS[width][1],wr['max'+suffix] or 999)
                if abs(want-known)<=.047 and lower-.01<=want*1000<=upper+.01:
                    candidates.append((abs(known-want),width,want))
                    if want<known:
                        setattr(d,width,want)
            if max(axle[0]+d.tyreF,axle[1]+d.tyreR)<d.width-.0005 and candidates:
                _,width,want=min(candidates)
                setattr(d,width,want)
        if 'trackFront' not in v and 'trackRear' in v and axle[1]+d.tyreR>=d.width-.002:
            axle[0]-=.004
        if 'trackRear' not in v and 'trackFront' in v and axle[0]+d.tyreF<d.width-.002:
            axle[1]=d.width-d.tyreR
    # A track from a factory sheet can imply a different mounted section
    # than the era guide. Keep that axle and use the free section first,
    # without exceeding the maximum or inventing a narrower tyre.
    maximum=d.width if 'width' in v else d.bounds['width']*.001
    for i,field,suffix in ((0,'trackFront','F'),(1,'trackRear','R')):
        tyre='tyre'+suffix
        section=getattr(d,tyre)
        if axle[i]+section<=maximum+1e-6:
            continue
        if tyre not in v:
            minimum=max(wr['min'+suffix] or 0,wr['rim'+suffix] or 0,LIMITS[tyre][0])*.001
            minimum=max(minimum,v.get('rim'+suffix,0.)+.005,section-.047)
            section=max(minimum,maximum-axle[i])
            setattr(d,tyre,section)
        if axle[i]+section>maximum+1e-6:
            if d.evidence_type.get(field)!='spec':
                axle[i]=maximum-section
            else:
                d.discrepancies[field+'SectionMm']=round(1000*(axle[i]+section-maximum),1)
    if ('width' in v and d.evidence_type['width']=='spec'
            and max(axle[0]+d.tyreF,axle[1]+d.tyreR,d.wingF)<d.width-.0005):
        # Both photographed tracks can read short in a three-quarter view.
        # After trying the mounted sections, choose the smallest correction
        # in units of photographic error. Never move a quoted wheel centre
        # or invent a section wider than the rim/tyre envelope.
        options=[]
        for i,field,w in ((0,'trackFront',d.tyreF),(1,'trackRear',d.tyreR)):
            if d.evidence_type.get(field)!='photo':
                continue
            want=d.width-w
            distance=abs(want-v[field])/d.tolerance[field]
            if distance<=1.:
                options.append((distance,i,want))
        if options:
            _,idx,want=min(options)
            axle[idx]=want
    d.axles=tuple(axle)
    if 'tipCheck' in record.get('aero',{}) and d.evidence_type.get('wingF')=='photo':
        # A low contrast return reads short in plan. Cross-check a second
        # view taken with a long lens, using the locally fitted shoulders.
        # Weight by the two stated allowances; keep the respective raw
        # readings available and stay in the common interval.
        frame=record['aero']['tipCheck']
        a,b=frame['feetPx']
        c,e=frame['outsidePx']
        span=(b-a)*(d.axles[0]+d.tyreF)/(e-c)
        err=frame['allowance']*.001
        ref=v['wingF']
        delta=d.tolerance['wingF']
        target=ref+(span-ref)*delta**2/(delta**2+err**2)
        low=max(ref-delta,span-err)
        high=min(ref+delta,span+err,d.bounds['wingF']*.001)
        if low>high:
            raise ValueError(f'{d.id} outboard shoe extent needs review')
        d.wingF=min(high,max(target,low))
        d.tip_check=round(span*1000,2)
    # Measured bead-to-bead width and maximum outside width of the rolled
    # flange are different datums. Read the actual prescribed seat widths.
    d.bead={}
    d.rim_width={}
    for suffix in ('F','R'):
        field='rim'+suffix
        tyre=getattr(d,'tyre'+suffix)
        prescribed=ENVELOPES['rimMounts'].get(str(d.year))
        default_bead=prescribed[int(suffix=='R')]*.001 if prescribed else None
        bead=v.get(field,default_bead)
        width=(wr[field] or tyre*959)*.001
        if bead is not None:
            if bead>=tyre:
                raise ValueError(f'{d.id}: {field} mounting width exceeds shoulder')
            flange=.019 if d.year>=2022 else .018 if d.year>=2010 else .016
            width=min(tyre-.001,bead+flange)
        d.rim_width[suffix]=width
        d.bead[suffix]=bead if bead is not None else width-.016
    d.front=f.get('front',d.front-(.053 if d.year>=2022 else 0.))
    d.rear=f.get('rear',d.rear)
    # First approximation only. The measuring pass below takes the actual
    # nose tip, tyre fairings and crash structure into account for every car.
    ahead=.007 if d.year<=1994 else 0.
    if d.feature('anhedral-wing','arched-front-wing'):
        ahead=-.012
    ahead=max(ahead,-f.get('tipSetback',1.))
    behind=0.
    fore,back=d.front+ahead,d.rear+behind
    length=v.get('length',length if not ('front' in v and 'rear' in v) else None)
    if 'length' not in v and ('front' in v or 'rear' in v) and 'wheelbase' in v:
        length=None
    fore=v.get('front',fore)
    back=v.get('rear',back)
    if length is not None:
        delta=length-d.wb-fore-back
        if 'front' in v and 'rear' in v:
            # Allocate the residual by variance to preserve the better datum.
            a,b=d.tolerance['front'],d.tolerance['rear']
            weight=a*a/(a*a+b*b)
            if abs(delta)>max(.002,math.hypot(a,b)):
                d.discrepancies['overhangSumMm']=round(delta*1000,1)
        elif 'front' in v:
            weight=0.
        elif 'rear' in v:
            weight=1.
        else:
            weight=fore/(fore+back)
        fore+=weight*delta
        back+=(1-weight)*delta
    # Keep a published length and wheelbase by moving the axle split rather
    # than shortening the tub. Never present these envelope stops as evidence.
    overhang=fore+back
    # The longest item is often a rear impact structure or lamp. The rear
    # wing edge, its endplate and the light have independent legal stations.
    d.plateAft=v.get('plateAft',f.get('rearPlateAft'))
    min_rear=min(d.bounds['rear'],max(d.bounds['minRear'],(d.plateAft or 0.)*1000))*.001
    if d.evidence_type.get('rear')!='spec':
        back=max(min_rear,back)
    back=limit('rear',back)
    if length is not None and d.evidence_type.get('front')!='spec':
        fore=overhang-back
    fore=limit('front',fore)
    if d.year==2026 and d.evidence_type.get('front')!='spec':
        # RS-FW-PROFILES in Section C Appendix 1, reference surfaces §10.
        fore=max(fore,1.227)
    if d.year<1995 and d.bounds['outerFront'] and d.evidence_type.get('front')=='photo':
        # A small positive overhang beyond the front wing box on a high
        # recessed nose is usually perspective. Preserve its measured setback
        # if the difference fits both photographic intervals. The central nose
        # can still extend beyond the endplates where the evidence requires it.
        stop=d.bounds['outerFront']*.001
        extra=fore-stop
        if (0<extra<=min(.026,d.tolerance['front']) and f.get('tipSetback',.042)>extra
                and abs(stop-v['front'])<=d.tolerance['front']
                and (length is None or overhang-stop<=d.bounds['rear']*.001
                     and ('rear' not in v or abs(overhang-stop-v['rear'])<=d.tolerance['rear']))):
            fore=stop
    if length is not None and d.evidence_type.get('rear')!='spec':
        back=limit('rear',overhang-fore)
        if back<min_rear:
            back=min_rear
            if d.evidence_type.get('front')!='spec':
                fore=overhang-back
    if 2009<=d.year<=2021:
        # A cropped photograph often puts the tip of the nose at the
        # foremost point, losing the fixed neutral leading edge below it.
        from frontdatum import edge
        required=edge(d.year,0.)
        # A long lens can put the axle a few pixels behind its real centre.
        # Do not let a small positive photographic error drive a short nose
        # through the neutral section. Keep the setback and solve the length
        # using only the free variables and their stated uncertainties.
        recessed=(f.get('tipSetback',0)>0 and d.evidence_type.get('front')=='photo'
                  and abs(v['front']-required)<=d.tolerance['front'])
        if recessed and fore>required:
            aft=back
            shift=0.
            if length is not None:
                hi=d.bounds['rear']*.001
                lo=min_rear
                if 'rear' in v:
                    hi=min(hi,v['rear']+d.tolerance['rear'])
                    lo=max(lo,v['rear']-d.tolerance['rear'])
                aft=min(hi,max(lo,overhang-required))
                shift=overhang-required-aft
            if abs(shift)<=.0005 or (d.evidence_type.get('wheelbase')=='photo'
                                       and abs(shift)<=d.tolerance['wheelbase']):
                fore,back=required,aft
                if abs(shift)>.0005:
                    d.wb+=shift
        if fore<required:
            fore=required
            if length is not None and d.evidence_type.get('rear')!='spec':
                back=max(min_rear,overhang-fore)
                if 'rear' in v:
                    back=max(back,v['rear']-d.tolerance['rear'])
            if length is not None and d.evidence_type.get('length')=='spec':
                # TF109. Prefer the maker's overall length over the
                # photographic wheelbase only within its stated margin.
                adjust=length-(d.wb+fore+back)
                if (adjust<-.0005 and d.evidence_type.get('wheelbase')=='photo'
                        and d.evidence_type.get('plateAft')=='photo' and 'rear' not in v):
                    # The aft edge is only a lower bound for the tail. When
                    # both have reached the same station (e.g. R.S.19), fit
                    # the two photographs jointly at the fixed overall length.
                    a,b=d.tolerance['wheelbase'],d.tolerance['plateAft']
                    lower=max(d.bounds['minRear']*.001,v['plateAft']-b,
                              length-fore-v['wheelbase']-a)
                    upper=min(back,length-fore-v['wheelbase']+a)
                    if lower<=upper:
                        back=min(upper,max(lower,back+adjust*b*b/(a*a+b*b)))
                        adjust=length-(d.wb+fore+back)
                if d.evidence_type.get('wheelbase')=='photo' and abs(adjust)<=d.tolerance['wheelbase']:
                    d.wb+=adjust
                elif abs(adjust)>.0005:
                    d.discrepancies['centreSectionMm']=round(1000*adjust,2)
    if min(fore,back)<=.295:
        raise ValueError(f'{d.id} inconsistent axle split {fore}, {back}')
    d.front=fore-ahead
    d.rear=back-behind
    d.noseY=d.wb+d.front
    d.tailY=-d.rear
    cap=f.get('topR',d.topR)
    if d.year<2026:
        cap+=.036 if d.year>=2022 else .018
    d.targets={'wingF':d.wingF,'wingR':d.wingR,'rear':back,
               'topR':limit('topR',v.get('topR',cap))}
    if d.year==2026 and d.evidence_type.get('topR')!='spec':
        # RS-RWEP reaches Z=870 above the datum on both endplates.
        d.targets['topR']=max(d.targets['topR'],d.floorZ+.875)
    # A designer's nominal station is not a measurement of the farthest
    # point. Do not force a recessed nose forward to recover the setback.
    if 'front' in v or length is not None:
        d.targets['front']=fore
    if 'height' in v:
        d.targets['height']=v['height']
        if d.evidence_type.get('topR')!='spec':
            d.targets['topR']=min(d.targets['topR'],v['height'])
    if 'roof' in v:
        # Older cars can have the wing higher than the roll hoop and its
        # camera. Keep the two measurements independent where possible.
        roof=v['roof']
        if 'height' in v:
            overall=v['height']
            if (roof<d.targets['topR'] and overall<=limit('topR',overall)
                    and abs(overall-v.get('topR',overall))<=d.tolerance.get('topR',.0)):
                d.targets['topR']=overall
            roof=overall if d.targets['topR']<overall-.00025 else min(overall,roof)
        d.targets['roof']=roof
    if 'bodyHeight' in v:
        # The camera excluded from this datum has its own vertical mast.
        # A quoted overall height is kept separate if its meaning is unclear.
        if not (d.year<1998 and d.form.get('cameraStem') and 'roof' in d.targets):
            raise ValueError(f'{d.id} bodyHeight requires a mast and separate roof evidence')
        d.targets['bodyHeight']=v['bodyHeight']
        d.mast=d.form['cameraStem']


def station_bounds(d):
    """Bounds of the constructed body, ahead of the tyre and rim build.

    Slabs, end-plate shoes, brake lights, camera and the active leaves all
    contribute. Axles, wheel profiles, driver and steering remain independent.
    """
    import numpy as np
    lows=[]
    highs=[]
    fs,rs=[],[]
    roof=[]
    for key,p in d.parts.items():
        if not p.pts or key=='steering_wheel':
            continue
        xyz=np.asarray(p.pts,dtype='f')
        a=xyz.min(axis=0)
        b=xyz.max(axis=0)
        lows.append(a)
        highs.append(b)
        if key.startswith(('front_wing','front_flap')):
            fs.append((a,b))
        if key.startswith(('Rear wing','rear_flap')):
            rs.append((a,b))
        if key.startswith('Power unit'):
            roof.append(b[2])
    def span(pairs):
        return float(max(b[0] for _,b in pairs)-min(a[0] for a,_ in pairs))
    result={'front':float(max(b[1] for b in highs))-d.wb,
            'rear':-float(min(a[1] for a in lows)),
            'height':float(max(b[2] for b in highs)),
            'roof':float(max(roof)),
            'wingF':span(fs),'wingR':span(rs),
            'topR':float(max(b[2] for _,b in rs))}
    if 'bodyHeight' in d.targets:
        part,start,end=d.camera_range
        pts=d.parts[part].pts
        result['bodyHeight']=float(max(v[2] for v in pts[:start]+pts[end:]))
    return result


def reconcile(d,generate):
    """Feed residuals back to the design stations and rebuild with those values.
    Only the design parameters change. No vertex or UV is stretched afterwards.
    """
    measured=station_bounds(d)
    d.before_fit=measured
    for _ in range(3):
        changed=False
        for key,want in d.targets.items():
            error=want-measured[key]
            if abs(error)<.00025:
                continue
            if key=='front':
                # When the wing has reached its separate stop, only the nose
                # can provide the remaining length. Do not iterate over a dead
                # band of several centimetres one millimetre at a time.
                if error>0 and d.wingY<d.noseY-.0001 and not d.feature('walrus'):
                    d.noseY+=want+d.wb-d.tip[0]
                else:
                    d.noseY+=error
                d.front=d.noseY-d.wb
            elif key=='rear':
                d.tailY-=error
                d.rear=-d.tailY
            elif key in ('height','roof','bodyHeight') and d.year>=1995:
                # The engine shoulders and the camera are independent. First
                # fit the visible structure, then adjust only the camera stem.
                if key=='height' and 'roof' in d.targets:
                    continue
                lo,hi=d.hoop_range
                if d.year>=1998:
                    shift=want-measured['roof']
                    stem=d.camera_height
                    target=min(.132,max(.037,stem+shift))
                    d.camera_trim=target-d.form.get('camHeight',.064)
                    used=target-stem
                elif key=='roof' and 'bodyHeight' in d.targets:
                    step=min(hi,max(lo,d.backbone+d.targets['bodyHeight']-measured['bodyHeight']))-d.backbone
                    d.mast+=error-step
                    if not .027<=d.mast<=.453:
                        raise ValueError(f'{d.id} camera mast {d.mast:.4f} m')
                    used=error
                else:
                    step=min(hi,max(lo,d.backbone+error))-d.backbone
                    d.backbone+=step
                    used=step
                actual=measured[key]+used
                if abs(error-used)>.00025 and d.evidence_type.get(key)=='photo':
                    if abs(actual-d.measurements[key])<=d.tolerance[key]:
                        d.targets[key]=actual
                if abs(used)<.00001:
                    continue
            elif key=='roof' and 'bodyHeight' in d.targets:
                # Account for the cowl displacement in the same pass.
                body=d.targets['bodyHeight']-measured['bodyHeight']
                d.mast+=error-body
                if not .027<=d.mast<=.453:
                    raise ValueError(f'{d.id} camera mast {d.mast:.4f} m')
            elif key in ('roof','bodyHeight'):
                if d.backbone+error<max(d.headHeight+.068,d.coaming+.093):
                    d.discrepancies['roofClearanceMm']=round(error*1000,2)
                    continue
                d.backbone+=error
            elif key=='height':
                if 'roof' in d.targets:
                    continue  # The cowl and wing targets already drive both heights.
                if error<0 and measured['height']-measured['roof']>.0005:
                    continue
                # The highest point can initially be the wing. Raise the
                # engine cover from its own crest, rather than from the wing.
                error=want-measured['roof']
                if d.backbone+error<max(d.headHeight+.068,d.coaming+.093):
                    d.discrepancies['roofClearanceMm']=round(error*1000,2)
                    continue
                d.backbone+=error
            else:
                setattr(d,key,getattr(d,key)+error)
            changed=True
        if not changed:
            break
        generate()
        measured=station_bounds(d)
    d.as_built=measured


def report(d,metrics):
    measured={**d.as_built,'length':metrics['lengthM'],'width':metrics['widthM'],
              'height':metrics['heightM'],'trackFront':metrics['trackFrontM'],
              'trackRear':metrics['trackRearM'],'wheelbase':metrics['wheelbaseM']}
    if d.plateAft is not None:
        measured['plateAft']=getattr(d,'plate_station',d.plateAft)
    for field in ('tyreF','tyreR','diamF','diamR','nominalF','nominalR'):
        if getattr(d,field) is not None:
            measured[field]=getattr(d,field)
    for suffix in ('F','R'):
        measured['rim'+suffix]=d.bead[suffix]
        measured['flanges'+suffix]=d.rim_width[suffix]
    values={k:round(v*1000,2) for k,v in measured.items()}
    residual={k:round(values[k]-v*1000,2) for k,v in d.measurements.items()}
    return {'units':'mm','built':values,'residual':residual,'source':d.evidence_type,
            'conflicts':d.discrepancies,'nominal':d.nominal,
            'secondary':{'wingF':d.tip_check} if hasattr(d,'tip_check') else {},
            'targets':{k:round(v*1000,2) for k,v in d.targets.items()}}
