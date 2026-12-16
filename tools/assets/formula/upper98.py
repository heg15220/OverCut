"""Induction cowls, fairings and camera pods, 1998–2009.

Dimensions in the individual sheets are millimetres. Axial stations on
the car run forwards from the rear axle, not from the point of the nose.
The outline of the cover is constrained independently in cowling.py.
"""
from functools import lru_cache
from math import acos, cos, sin, pi
from design import HERE, load
from cowling import interpolate, lookup, fair_intake, blend, fraction, smooth


@lru_cache(maxsize=12)
def _year(year):
    return load(HERE/'research'/'upper98'/f'{year}.json')


def profile(key):
    return _year(int(key[:4]))[key]


def form_sections(d,rows):
    """Fit the plenum in plan and the small crown independently of the sill.

    The waist ordinates describe the half width a little below the diagonal
    inspection plane. Measured side heights, fin stations and the width of
    the gearbox aperture remain fixed. Let the new shoulders die away again
    into the rear wall of the cockpit.
    """
    g=profile(d.id)
    station=.24,.57,.91,1.21
    shoulder=interpolate(list(zip(station,g['waist'])),7)
    ridge=interpolate(list(zip((.24,.69,1.087),g['crest'])),8)
    width,height,_,_=g['mouth']
    bore=d.backbone-height*.001-.012
    shaped=[]
    for y,lo,hi,base,belly,r in rows:
        fore=smooth(fraction(d.backY-y,.085,.18))
        mid=fore*smooth(fraction(y,-.11,.24))
        belly=blend(belly,lookup(shoulder,y)*.001,mid)
        edge=blend(lookup(ridge,y)*.001,width*.000493,smooth(fraction(y,1.087,d.backY-.104)))
        r=blend(r,edge,smooth(fraction(y,-.085,.24)))
        # Drop the front face behind the opening. The last two sections
        # sit inside its lower return even with the tall MP4-16 mouth.
        if d.backY-y<.096:
            hi=bore+.011
            if d.year<=2003 and d.cover.half_beam(y):
                # Leave the full 200 mm section just below the floor
                # of the throat. Preserve its fillet on the coarsest LOD.
                hi=max(hi,d.cover.minimum(y)-.180)
        shaped.append((y,lo,hi,base,belly,r))
    return shaped


def transverse(d,row):
    """A rounded ridge, concave neck, plenum and outer engine shoulder.

    The head of the rib meets the lower edge of the bellmouth rather
    than pinching off at the very top of every transverse station.
    """
    y,lo,hi,b,w,n=row
    tr=profile(d.id)
    width,height,_,_=tr['mouth']
    mouth=smooth(fraction(y,d.backY-.53,d.backY-.136))
    deep=smooth(fraction(y,.03,.815))
    flat=(tr['span'][0]-24)/47
    saddle=(tr['span'][4]-53)/47
    crown=blend(.938,.958-.036*flat,mouth)
    wall=blend(.792,.79-.069*(height-145)/51,mouth)
    root=blend(.562,.584 if d.year<2004 else .554,deep)
    bulge=blend(.875,.98,deep)
    # The inlet opens out above a re-entrant waist on the engine side.
    # This makes the radiator shoulder visible in rear three-quarter view.
    chest=blend(n+(w-n)*(.10+.07*flat),width*.00048,mouth)
    arm=blend(blend(n,w,.39),chest*(.823+.09*saddle),mouth)
    rib=[(0.,1.),(n*(.486+.102*flat),.994),(n*.858,.975),(n,crown),
            (chest,blend(crown,wall,.604)),(arm,wall),
            (blend(arm,w,.662),blend(wall,root,.584)),(w,root),
            (blend(w,b,.23),root-.071),(b*bulge,.337),(b,.192),
            (.957*b,.067),(.823*b,.007),(.726*b,0.),(0.,0.)]
    if mouth>0.:
        # Converge to the back of a triangular or oval duct without
        # leaving a wide flat ledge visible either side of the crown.
        width_at=sorted((t,x) for x,t in meridian(tr,1))
        for i,(r,t) in enumerate(rib):
            height_ratio=(d.backbone-blend(lo,hi,t))/(height*.001)
            if 0.<height_ratio<1.10:
                lip=width*.00047*lookup(width_at,min(height_ratio,.765))
                rib[i]=(blend(r,min(r,lip),mouth*smooth(fraction(1.10-height_ratio,0.,.345))),t)
    from side98 import recess
    return recess(d,y,lo,hi,rib)


def trim_sail(d,pts):
    """Keep the thin side projection behind the curved intake grille."""
    from shapely import Polygon, box
    from shapely.geometry.polygon import orient
    loop=Polygon(pts).intersection(box(-1.,0.,d.backY-.099,2.))
    if loop.geom_type!='Polygon' or loop.is_empty:
        raise ValueError(f'{d.id} disconnected sail after trimming inlet')
    return list(orient(loop,1.).exterior.coords)[:-1]


def meridian(data,level):
    """The hand-fitted widths lie on height bands, not at equal angles.

    Interpolating width against angle gives horizontal tangents at the
    crown and heel, including at the most angular Jordan airboxes.
    """
    ordinates=(0.,.08,.25,.50,.75,.91,.98,1.)
    radii=(0,*data['span'],0)
    knots=[(acos(1-2*u),w*.01) for u,w in zip(ordinates,radii)]
    coords=interpolate(knots,(4,2,1)[level])
    return [(x,(1.-cos(a))*.5) for a,x in coords]


def inlet(d,g):
    """Build the edge, inner return and throat in the same inclined planes."""
    w,h,slope,r=[v*.001 for v in g['mouth']]
    cut=meridian(g,d.lod)
    cut+= [(-x,t) for x,t in reversed(cut[:-1])]
    top=d.backbone-.006
    # Keep the lip clear of the back of the helmet when the driver looks
    # into the apex. All dimensions below apply to the unscaled helmet.
    front=d.backY+.024+d.form.get('intakeLead',0.)
    def ring(inset,dy,taper=1.):
        result=[]
        a=(w*.5-inset)*taper
        b=(h-2*inset)*taper
        for u,t in cut:
            z=top-h*.5+b*(.5-t)
            y=front+(.5-t)*slope-.003*u*u
            limit=d.headY-.168+.021*smooth(fraction(z-d.headZ,.042,.110))
            result.append((a*u,min(y,limit)+dy,z))
        return result
    lips=fair_intake(d,[
        ring(-.004,d.backY-front-.112,1.015),
        ring(-.002,-.065,1.01),ring(0,-.021),ring(0,-.009),
        ring(.094*r,-.003),ring(.334*r,.0004),ring(.54*r,.001),
        ring(.827*r,-.00015),ring(r,-.0038)])
    neck=[lips[-1],ring(r+.001,-.014,.997),ring(r+.002,-.038,.961),
          ring(r+.003,-.069,.921),ring(r+.004,-.096,.854)]
    return lips,neck


def scoop(d,p,g):
    from shell import interior_grille
    lips,neck=inlet(d,g)
    d.guide.setdefault('intakeRings',[]).append(lips)
    coat=g.get('rim',d.form.get('airboxTone','cover'))
    if d.finish.asymmetric:
        # BAR 01 splits the top, both shoulders and the lower lip.
        middle=len(lips[0])//2
        p.grid('cover+',[ring[:middle+1] for ring in lips])
        p.grid('second',[ring[middle:] for ring in lips])
    elif g.get('project'):
        # Lettering often continues over the side of the fairing.
        # Use the same physical projection as the cowl, ending before the
        # lip curls back through the bellmouth. Keep the inner rim solid.
        from surface import ratio
        y=d.backY
        sill=d.form.get('uvCowlSill',min(d.podTop-.031,d.backbone-.162))
        sill=d.art.get('paint',{}).get('uvCowlSill',sill)
        # fair_intake prepends a variable fairing. Index backwards from
        # the throat so the enamel ends at the last full-width section.
        edge=len(lips[0])//2
        first=len(p.pts)
        for s,a,b in ((1,0,edge+1),(-1,edge,None)):
            def projected(v,u,t):
                q=ratio(v[1],y*.125,y)
                return (q if s>0 else 1.-q,ratio(v[2],sill,d.backbone+.004))
            p.grid(d.finish.side('@cover',s),[row[a:b] for row in lips[:-5]],uv=projected)
        p.grid(coat,lips[-6:],wrap=True)
        p.continuous(first)
    else:
        p.grid(coat,lips,wrap=True)
    p.grid('weave',neck,wrap=True,tile=(4,1),shade=lambda q,u,v:1.-.84*v)
    interior_grille(p,neck[-1][:-1],'duct')
    if not d.lod:
        p.hose('raw',neck[1][:-1],.00135,steps=6,closed=True)
    d.guide['throat98']=neck


def camera(d,p,g):
    """Aerodynamic section on the pedestal and bulb-ended T-pod."""
    from surface import arc, signed, SIDES
    offset,slope=g['camera']
    x=d.backY-offset*.001
    z=d.backbone
    axis=z+d.camera_height
    paint=g.get('bar',d.form.get('cameraTone','black'))
    brace=g.get('foot',d.form.get('cameraFoot','carbon'))
    half=d.form['cameraWidth']*.5
    rr=d.form['cameraThickness']*.5
    # The mast is widest at the saddle. The trailing edge runs back as
    # the section flares into the electronics housing.
    mast=[]
    for t,b,c in ((-.108,.019,.042),(-.04,.018,.040),(.07,.015,.035),(.19,.012,.030),
                  (.58,.011,.029),(.78,.012,.032),(.91,.018,.036),(1.,.026,.038)):
        y=x+slope*.001*(min(1.,t)-.83)
        mast.append([(b*sin(a)*(1+.30*cos(a)), y+c*cos(a),z+max(-.008,t*d.camera_height))
                     for a in arc(d.level(18,12,8))])
    p.grid(brace,mast,wrap=True,flip=True)
    # Symmetric, rounded optics housings. The tips are tangent to the
    # body of the pod, not two rectangular blocks through the centre.
    arc_pts=arc(d.level(24,16,8))
    def ring(u,ry,rz):
        return [(half*u,x+.042*ry*signed(sin(a),.75),
                 axis+rr*rz*signed(cos(a),.78)*(1.-.071*sin(a)**2)) for a in arc_pts]
    strips=[(0.,1.04,.97),(.355,1.02,.97),(.484,.998,.929),(.559,.976,.897),
            (.67,.985,.94),(.746,1.,1.),(.879,.99,1.),(.926,.949,.959),(.965,.84,.838),
            (.989,.59,.56),(1.,.264,.28)]
    center=paint if d.year<2004 or paint not in ('red','lime','scarlet','orange') else 'graphite'
    for s in SIDES:
        rings=[ring(u*s,ry,rz) for u,ry,rz in strips]
        for j,k,tone in ((0,3,paint),(3,10,center)):
            p.grid(tone,rings[j:k+1],wrap=True,flip=s>0)
        p.poly(center,rings[-1][:-1],flip=s>0)
        if d.lod==2:
            continue
        # One optical port and one blank plug on the opposite end. The
        # rear port reverses sides, sharing the same wiring fairing.
        loc=s*half*.781
        for direction in SIDES:
            lens=s==direction
            def stop(t):
                return loc,x+direction*t,axis
            p.rod('graphite',stop(.034),stop(.043),rr*.811,rr*.729,
                  steps=d.level(16,10,6),hint=(1,0,0))
            p.rod('steel' if lens else 'black',stop(.041),stop(.044),rr*.59,rr*.545,
                  steps=d.level(16,10,6),hint=(1,0,0))
            if lens:
                p.rod('visor',stop(.043),stop(.045),rr*.47,rr*.418,steps=16)
                if not d.lod:
                    p.bulb('alloy',(loc-.002,x+direction*.045,axis+.002),(.0013,.0009,.001),steps=8)
        if not d.lod:
            for j in (0.,.019):
                p.rod('steel',(s*.009,x-.011+j,z+.43*d.camera_height),
                      (s*.0133,x-.011+j,z+.43*d.camera_height),.0025,steps=8)
    if g.get('finCamera'):
        # The ground screw and aft telemetry fairing sit on the spine.
        # The TV height remains the upper datum for this variant.
        plate=[(-.004,x-.018,axis+.47*rr),(-.004,x-.053,axis+.92*rr),
               (-.004,x-.144,z+.006),(-.004,x-.202,z-.032),(-.004,x-.013,z-.039)]
        p.slab('carbon',plate,(.008,0,0))
    d.guide['tPod98']=(x,axis,half,rr)


def sailplanes(d,p,g):
    """Paired roll fairing vanes with their roots embedded in the cowl."""
    from wings import section
    from surface import SIDES, samples
    for field in ('vane','cheek'):
        if field not in g:
            continue
        setback,drop,reach,depth,sweep,turn,ear,tone=g[field]
        y=d.backY-setback*.001
        z=d.backbone-drop*.001
        half=reach*.001
        start=.014 if field=='cheek' else .008
        for s in SIDES:
            columns=[]
            for t in samples(d.level(12,7,4)):
                width=blend(start,half,t)
                lead=y+.00054*depth-.001*sweep*t*t
                h=z+.001*turn*smooth(t)
                chord=depth*.001*(1.-.084*t-.061*t**6)
                columns.append((s*width,lead,h,chord,.016-.003*t))
            section(p,columns[::s],tone,tone,t=.061,camber=.032,detail=True)
            if ear:
                a,b,c,l,r=columns[-1]
                upper=c+ear*.001
                edge=[(a-.002,b,c-.006),(a-.002,b-.004,upper-.009),
                      (a-.002,b-.025,upper),(a-.002,b-l+.012,upper-.017),
                      (a-.002,b-l,c+r-.009),(a-.002,b-.025,c-.008)]
                p.slab(tone,edge,(.004,0,0))
            if not d.lod:
                p.hose('raw',[(a,b-l,c+r) for a,b,c,l,r in columns],.0011,steps=5)


def hoop(d,p):
    g=profile(d.id)
    scoop(d,p,g)
    camera(d,p,g)
    sailplanes(d,p,g)
