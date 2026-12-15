"""Front endplate laminates, curved skids and secondary planes."""
from math import cos, sin, pi

import frontdatum as fd
from surface import arc, mix, ratio, samples, smooth, spline
from wings import plate_window, section


def ink(d,s,material):
    """Some endplates are white to port and red to starboard."""
    return d.finish.side(material[int(s>0)] if isinstance(material,list) else material,s)


def span(d,r):
    if d.year==2009:
        from frontfence import fence_x
        return fence_x(d)
    return d.wingF*.5-r['cheek'][0]*.001-.005


def boundary(d,r,cols,leaves):
    """Fit the photographed outline around the ends of the actual blades.
    Fore and aft offsets, rake and crown are independent of the primary.
    """
    _,heel,height,beak,_,_=r['cheek']
    low,high=fd.box(d.year,d.floorZ)
    _,lead,z,c,rise=cols[-1]
    _,y,z1,tail,dh=leaves[-1][-1]
    front=min(lead+beak*.001,d.wb+.89965,d.noseY)
    rear=max(y-tail-.001*heel,d.wb+d.radF+.036)
    base=low+.0018
    crown=min(high-.0025,max(z1+dh+.009,low+.001*height))
    if 'rim' in r:
        return [(mix(rear,front,u*.001),mix(base,crown,v*.001)) for u,v in r['rim']]
    outline=d.form['fbContour']
    # Preserve the measured rear notch and the radius round the leading
    # edge, modifying only the overhang and upper corner as required.
    sweep,cut,tip=(q*.001 for q in r.get('corners',[0,0,0]))
    def position(u,v):
        zz=mix(base,crown,v)+tip*smooth((u-.35)/.56)*smooth((v-.13)/.37)
        yy=mix(rear,front,u)-sweep*smooth((u-.45)/.53)*v**1.4
        yy+=cut*(1.-smooth(u/.37))*sin(pi*v)**2
        return max(rear,min(front,yy)),min(high-.0023,zz)
    return [position(u,v) for u,v in outline]


def wall(d,cap,s,r,half,poly):
    # A thin bevel on each edge picks up light where the blade is seen
    # end-on. Keep the wide outside completely flat for the sponsor tile.
    rear,front=min(y for y,z in poly),max(y for y,z in poly)
    base,top=min(z for y,z in poly),max(z for y,z in poly)
    ccw=sum(a*b1-b*a1 for (a,b),(a1,b1) in zip(poly,poly[1:]+poly[:1]))>0
    flip=ccw!=(s>0)
    def ring(x,w):
        return [(s*(half+x),mix(y,(rear+front)/2,w),mix(z,(base+top)/2,w)) for y,z in poly]
    outer,inner=ring(.005,.007),ring(-.004,0.)
    uv=[(ratio(y,rear,front) if s>0 else ratio(y,front,rear),ratio(z,base,top)) for x,y,z in outer]
    mark=r.get('curlTone','frontEnd') if 'curl' in r else '@frontEnd'
    cap.poly(d.finish.side(mark,s),outer,flip,uv)
    cap.poly(ink(d,s,r.get('inside','frontEnd')),inner,not flip,ao=.79)
    strips=[inner,ring(.003,0.),outer] if not d.lod else [inner,outer]
    cap.grid('raw',[q+q[:1] for q in strips],flip=flip,smooth=False,wrap=True)
    if d.lod:
        return
    for u,v in ((.845,.225),(.179,.744),(.123,.159)):
        z=mix(base,top,v)
        clip=plate_window(poly,z)
        if not clip:
            continue
        y=mix(*clip,u)
        cap.rod('raw',(s*(half+.003),y,z),(s*(half+.006),y,z),.00485,steps=9)
        cap.rod('brushed',(s*(half+.0059),y,z),(s*(half+.0063),y,z),.0025,steps=6)


def foot(d,cap,s,r,half,poly):
    """Thin curved return on the lower rim, rolled upwards at the heel.
    The outboard side may continue into a separately surveyed shelf.
    """
    reach,_,_,_,height,width=(q*.001 for q in r['cheek'])
    rear=min(y for y,z in poly)
    front=max(y for y,z in poly)
    low=min(z for y,z in poly)
    runs=d.level(9,5,3)
    ribs=[]
    limit=.005+reach if 'shoeTrace' not in d.form else .005
    tip,trough,sweep,trim=[q*.001 for q in r.get('toeRoll',[0,0,0,0])]
    floor=r.get('soleLift',0)*.001
    for i in arc(runs,0.,1.):
        x=half+mix(-width,limit,i)
        edge=(2*i-1)**4
        out=ratio(x,half+.005,half+.005+reach)
        lead=front-.003-.037*edge-sweep*out**1.5
        heel=rear+.029*edge+trim*out**1.32
        row=[]
        for t in (0.,.062,.57,.79,.92,1.):
            offset=height*smooth((t-.734)/.344)*(.73+.27*edge)
            z=low+.0041+offset+.0019*edge+tip*out+trough*sin(out*pi)+floor
            z=max(z,low+.0031)
            row.append((s*x,mix(lead,heel,t),z))
        ribs.append(row)
    cap.grid(ink(d,s,r.get('skid','carbon')),ribs,flip=s<0)
    sole=[[(x,y,z-.0038) for x,y,z in row] for row in ribs]
    cap.grid('matte',sole,flip=s>0)
    cap.grid('raw',[ribs[0],sole[0]],flip=s>0)
    cap.grid('raw',[ribs[-1],sole[-1]],flip=s<0)
    for k in (0,-1):
        cap.grid('raw',[[row[k] for row in a] for a in (sole,ribs)],flip=(s<0)==(k==0))


def returns(d,cap,s,r,half,cols,poly):
    """Keep the plan and anhedral of the measured outside shelves. A
    separate narrow shoe supports even the steep 2007 vane-root designs.
    """
    if 'shoeTrace' not in d.form:
        return
    if abs(d.form['shoeSpan']-.001*r['cheek'][0])>1.e-6:
        raise ValueError(f'{d.id} endplate width and skid projection disagree')
    low,high=fd.box(d.year,d.floorZ)
    bottom=min(z for y,z in poly)
    stop=cols[-1][1]
    tone=d.form.get('shoeTone','frontEnd')
    for name in ('shoeTrace','shoeShelf'):
        if name not in d.form:
            continue
        out=[]
        for u,setback,lift,chord,rise in spline(d.form[name],d.level(4,2,1)):
            x=mix(half+.002,d.wingF*.5,u)
            y=stop-setback
            c=min(chord,y-d.wb-d.radF-.049)
            z=min(high-.003-rise,max(low+.001+c*.024,bottom+lift))
            out.append((s*x,y,z,c,rise))
        mark=name=='shoeShelf' and d.form.get('shoeMark')
        ink='@number' if mark else d.finish.side(tone,s)
        section(cap,out,ink,t=.021,camber=.007,fwd=s<0,reverse=s<0,
                detail=True,band=(2,2) if mark else (1,1))
        if not d.lod:
            strip=[(x-s*.0015,y-c,z+h) for x,y,z,c,h in out]
            cap.hose('raw',strip,.00125,5)


def ears(d,cap,s,r,half,poly):
    """The outboard mini-flaps are different from car to car. A simple
    cantilever disappears to a point on the Jordan, a two-step folded
    foil follows the scallop of the Renault. The first section is buried
    in the plate. The last one can turn upward or downward beside the tyre.
    """
    lo,hi=fd.box(d.year,d.floorZ)
    stop=max(y for y,z in poly)
    for outline in r.get('ears',[]):
        x0=half+.001
        x1=x0+.001*outline['span'] if 'span' in outline else .5*d.wingF
        if x1>.5*d.wingF+.000001:
            raise ValueError(f'{d.id} shelf extends past the tip')
        cols=[]
        for u,back,lift,c,rise in spline(outline['trace'],d.level(4,2,1)):
            x=mix(x0,x1,u*.001)
            y=stop-.001*back
            z=lo+.001*lift
            cols.append((s*x,y,z,c*.001,rise*.001))
        _,a,b,c,h=cols[0]
        seat=plate_window(poly,b+.45*h)
        if not seat or seat[0]>a-.35*c or seat[1]<a-.65*c:
            raise ValueError(f'{d.id} unsupported mini-flap root')
        mat=ink(d,s,outline.get('ink',r.get('inside','frontEnd')))
        section(cap,cols,mat,under=mat,t=.029,camber=.012,fwd=s<0,reverse=s<0,detail=True)


def stay(d,cap,s,a,b,material,width):
    """Airfoil-section pillar under the free corner of a cascade.

    Both end rings lie on camber lines, not at preset global heights.
    """
    _,y,z,c,h=a
    _,y1,z1,c1,h1=b
    front=max(.08,min(.72,(y-y1+.14*c1)/c))
    aft=min(.94,front+.23)
    def rail(row,f,camber):
        x,y,z,c,h=row
        return x,y-c*f,z+h*f-4.*camber*c*f*(1.-f)
    rings=[]
    n=d.level(6,4,3)
    for v in samples(d.level(4,3,2)):
        edge=[]
        for j in range(2*n):
            phi=pi*j/n
            u=.5-.5*cos(phi)
            foot=rail(a,mix(front,aft,u),.034)
            head=rail(b,mix(.14,.66,u),.016)
            x,y,z=(mix(p,q,v) for p,q in zip(foot,head))
            edge.append((x+s*.5*width*(.63+.37*(2*v-1)**2)*sin(phi),y,z))
        rings.append(edge+edge[:1])
    cap.grid(ink(d,s,material),rings,flip=s>0,wrap=True)
    cap.poly('raw',rings[0][:-1],flip=s<0)
    cap.poly('raw',rings[-1][:-1],flip=s>0)


def cascade(d,cap,s,r,half,poly,cols):
    """Separate cantilever above the wing, shaped in its own plan.

    Offset is from the local mainplane nose. An explicit short outer
    section can end in a strut instead of carrying through to the wall.
    """
    from hinges import sample
    lo,hi=fd.box(d.year,d.floorZ)
    for conf in r.get('foils',[]):
        rows=[]
        wall=conf['trace'][-1][0]==700
        data=[(a*.001 if a!=700 else half,b,c,e,f) for a,b,c,e,f in conf['trace']]
        trace=spline(data,d.level(4,2,1))
        bed=sample(cols,[s*v[0] for v in trace])
        for (x,back,clearance,chord,rise),(_,lead,*_) in zip(trace,bed):
            rows.append((s*x,lead-.001*back,lo+.001*clearance,.001*chord,.001*rise))
        tone=ink(d,s,conf['face'])
        lower=ink(d,s,conf.get('underside','carbon'))
        if wall:
            x,y,z,c,h=rows[-1]
            contact=plate_window(poly,z+.57*h)
            if not contact or contact[1]<y-.76*c or contact[0]>y-.24*c:
                raise ValueError(f'{d.id} floating cascade on endplate')
        extent=(trace[0][0],trace[-1][0])
        if 'window' in conf:
            extent=tuple(q*.001 for q in conf['window'])
        section(cap,rows,tone,under=lower,t=.049,camber=.016,fwd=s<0,reverse=s<0,
                detail=True,window=extent,band=(1,1))
        links=[]
        if conf.get('stay'):
            links.append(0)
        if not wall:
            links.append(-1)
        for j in links:
            stay(d,cap,s,bed[j],rows[j],conf.get('stay','graphite'),conf.get('gauge',6)*.001)
        if not d.lod:
            cap.hose('raw',[(x,y-c,z+h) for x,y,z,c,h in rows],.00115,5)
        if s>0:
            d.aero_section['front'].setdefault('cascades',[]).append(rows)


def perch(d,cap,s,r,half,poly):
    """A narrow inboard tab at the upper edge of selected early cars."""
    if 'ledge' not in r:
        return
    reach,depth,height,chord,lift=(v*.001 for v in r['ledge'])
    z=fd.box(d.year,d.floorZ)[0]+height
    seat=plate_window(poly,z)
    if not seat:
        raise ValueError(f'{d.id} perch exceeds plate height')
    y=min(max(seat[0]+chord,d.wingY-depth),seat[1])
    rows=[]
    for t in samples(d.level(7,4,2)):
        rows.append((s*(half-reach*(1.-t)),y-.045*(1.-t)**2,
                     z-.009*(1.-t)**3,chord*(.16+.84*t**.68),lift*(.5+.5*t)))
    section(cap,rows,ink(d,s,r.get('ledgeTone','frontEnd')),t=.048,camber=.017,
            fwd=s<0,reverse=s<0,detail=True)


def curl(d,cap,s,r,half,poly):
    """Raised outside return with a toe, a heel and a real inner channel.
    Its foot follows the lower skid and the upper shelf lands on the wall.
    """
    if 'curl' not in r:
        return
    front,back,height,lip=(n*.001 for n in r['curl'])
    toe=max(y for y,z in poly)-front
    heel=min(y for y,z in poly)+back
    low=min(z for y,z in poly)+.004
    material=r.get('curlTone','frontEnd')
    outer=d.wingF*.5
    trace=[(0.,0.),(.032,.72),(.128,.97),(.218,1.),(.476,.87),(.761,.55),(.993,.18),(1.,0.)]
    rail=[(s*(outer-.004),mix(toe,heel,t),low+height*v) for t,v in trace]
    # On a two-wall construction the raised outer skin carries the name.
    # The inner cheek must stay plain where the taller part is visible.
    outside=[(s*outer,y,z) for x,y,z in rail]
    uv=[(1.-t if s>0 else t,v) for t,v in trace]
    cap.poly(d.finish.side('@frontEnd',s),outside,flip=s<0,uvs=uv)
    cap.poly(material,rail,flip=s>0)
    cap.grid('raw',[rail+rail[:1],outside+outside[:1]],flip=s<0,wrap=True,smooth=False)
    if lip:
        points=[]
        for u in samples(d.level(5,3,2)):
            y=mix(toe-.014,toe-.055,u)
            z=low+lip-.015*u*u
            points.append((s*mix(half,outer-.002,u),y,z,(toe-heel)*(.68-.134*u),.013))
        section(cap,points,material,t=.024,camber=.012,fwd=s<0,reverse=s<0,detail=True)


def detail(d,part,cap,s,r,half,cols,leaves):
    if d.year==2009:
        from frontfence import make
        make(d,cap,s,cols,leaves)
        return
    poly=boundary(d,r,cols,leaves)
    if s>0:
        d.aero_section['front']['plate']=poly
    wall(d,cap,s,r,half,poly)
    foot(d,cap,s,r,half,poly)
    returns(d,cap,s,r,half,cols,poly)
    ears(d,cap,s,r,half,poly)
    cascade(d,cap,s,r,half,poly,cols)
    perch(d,cap,s,r,half,poly)
    curl(d,cap,s,r,half,poly)
