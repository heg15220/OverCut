"""FIA 2021 §3.7.2 taper, optional Z cut and devices attached to that edge.

The intake, tray and outer turning vane keep distinct load paths. There is
no second floor plane under the cut. Derive the foot of every vane from the
finished tray rather than the unloaded, horizontal reference plane.
"""
from math import sin, pi
from surface import mix, ratio, samples, smooth, spline


def floor_outline(d, edge):
    # The rear bulkhead is the model's datum for C-C. The technical volume
    # shrinks from 800 mm at that plane to 650 mm over the rear axle.
    heel, step, throat, fillet, _, _, _, _ = d.form['floor21']
    cc = d.backY
    def limit(y):
        return .649 + .15 * min(y / cc, 1.)
    stations = [r for r in edge if r[0] < .35]
    stations.extend([(.346, min(.608, limit(.346)), .004),
                     (.375, limit(.375)-.027, .001), (.418, limit(.418)-.007, .0003)])
    if step:
        # Keep a nearly longitudinal section behind the sharp Z. The
        # asymmetric transition is tangent to the forward diagonal.
        height = limit(.456) - heel
        flat = min(limit(step) - throat, height + .014)
        stations.extend([(.456, height, 0), (.67, mix(height,flat,.47), 0),
                         (step-fillet, flat, 0), (step-fillet*.47, flat+.002, 0),
                         (step, limit(step)-.009, 0), (step+.015, limit(step+.015)-.004, 0)])
    else:
        stations.extend([(.456, limit(.456)-heel, 0), (1., limit(1.)-.003, 0)])
    # Keep the forward floor away from the open space underneath the
    # suspension. A sharp shoulder carries the turn into the splitter.
    stations.extend([(cc-.025, limit(cc-.025)-.003, 0), (cc+.045, .797, 0),
                     (d.podY-.04,.793,0), (d.podY+.088,.785,0),
                     (d.podY+.158,.681,0), (d.podY+.222,.435,0),
                     (d.podY+.294,.274,0), *edge[-2:]])
    if any(b[0]<=a[0] for a,b in zip(stations,stations[1:])):
        raise ValueError(f'{d.id} overlapping floor stations')
    return [(y,min(w,limit(y)) if y>=.334 else w,h)
            for y,w,h in spline(stations,d.level(4,2,1))]


def folded(p,rows,s,thickness=.003):
    """Join both skins and close their free edges without a coplanar return."""
    inner=[[(x-s*thickness,y,z) for x,y,z in row] for row in rows]
    p.grid('weave',rows,flip=s>0,tile=(1,3))
    p.grid('raw',inner,flip=s<0)
    for k in (0,-1):
        p.grid('carbon',[[a[k],b[k]] for a,b in zip(rows,inner)],flip=(s>0)==(k<0))
        p.grid('carbon',[rows[k],inner[k]],flip=(s>0)==(k<0))


def edge_devices(d,p,s,tray):
    _,step,_,_,waves,mid,tabs,radius=d.form['floor21']
    def seat(y):
        a,b=next((a[-1],b[-1]) for a,b in zip(tray,tray[1:]) if b[-1][1]>=y)
        t=ratio(y,a[1],b[1])
        return abs(mix(a[0],b[0],t)),mix(a[2],b[2],t)-.003
    def fin(start,end,gap,height,tip,flare):
        rows=[]
        for t in samples(d.level(10,6,3)):
            y=mix(start,end,t)
            x,z=seat(y)
            x-=gap+flare*t**1.61
            h=height*(.13+.87*sin(pi*(t**.83))**.644)
            rows.append([(s*x,y,z-.003),(s*(x+.002),y,z+h*.38),
                         (s*(x+tip*.41),y,z+h*.79),(s*(x+tip),y,z+h)])
        folded(p,rows,s)
    # The short strakes adjacent to the rear tyre sit on the tray upstream
    # of the tyre, well clear of the steep rise in the diffuser roof.
    for i in range(min(tabs,d.level(8,4,2))):
        fin(.413+.009*i,.571+.031*i,.017+i*.029,.045-.002*i,.009,.017)
    if mid:
        fin(mid-.112,mid+.103,.019,.048,.013,.018)
        if not d.lod:
            fin(mid-.173,mid-.094,.046,.026,.004,.023)
    if step:
        fin(step-.099,step+.009,.024,.028,.012,.037)
        fin(step+.024,step+.24,.021,radius,.015,.022)
    start=(step+.27 if step else d.podY-.57)
    end=d.podY+.012
    if waves and end>start:
        lip=[]
        for u in samples(max(6,waves*d.level(9,5,3))):
            y=mix(start,end,u)
            x,z=seat(y)
            height=(.017+radius*(.54+.33*sin(pi*(2*waves*u-.5))))*sin(pi*u)**.352+.006
            lip.append([(s*(x-.042),y,z-.003),(s*(x-.022),y,z+.005),
                        (s*(x-.009),y,z+height*.46),(s*(x-.006),y,z+height)])
        folded(p,lip,s,.0024)
        if not d.lod:
            p.hose('raw',[r[-1] for r in lip],.0021,5)


def cascade(d,p,s):
    """Multi-element bargeboard ahead of the vertical sponsor panel."""
    from wings import section
    start,out,rise,_=d.form['shoulderFence']
    top=d.podTop+rise
    x=d.podHalf+out
    y=d.podY+start-.112
    bars,grid,depth,shift=d.form['turning21']
    # Forward blade curls inboard beneath the horizontal strakes. Its toe
    # intersects the wide portion of the leading floor rather than hovering.
    leading=[]
    for t in samples(d.level(16,9,5)):
        width=x-.072-.046*(1.-t)**4-.025*smooth((t-.86)/.14)
        station=y+shift-.128*(1.-t)**3
        level=mix(d.floorZ+.042,top-.109,t)
        chord=.108-.039*t
        leading.append([(s*(width+.009*sin(pi*u)),station-chord*(1.-u),level)
                        for u in samples(d.level(7,4,3))])
    # Here columns run forward, rows upwards, opposite winding to a sill lip.
    outer=[row[::-1] for row in leading]
    folded(p,outer,s,.004)
    # Horizontal vanes freestanding across the gap, backed by vertical fins.
    # These connect the low impact spar and the foot of the turning panel.
    for i in range(min(bars,d.level(7,5,2))):
        f=i/max(1,bars-1)
        level=d.floorZ+.084+f*.196
        ramp=d.floorZ+.014
        u=ratio(level,ramp,top)
        nose=y+shift-.126*(1.-u)**3
        tail=y-.113*(1.-u)-.148*(1.-u)**3
        section(p,[(s*(x-.196),nose-.009,level+.015,depth+.059,.008),
                   (s*(x-.099),nose-.026,level+.002,depth+.036,.016),
                   (s*(x-.056),mix(nose,tail,.41),level,depth,.021),
                   (s*(x-.004-.119*(1.-u)**4),tail+.054,level+.007,depth*.585,.015)],
                'carbon',under='weave',t=.069,camber=.037,fwd=s<0)
    for i in range(min(grid,d.level(10,6,2))):
        k=i/max(1,grid-1)
        x0=x-.173-.23*k
        y0=y+.007+.285*k
        z0=d.floorZ+.041
        height=.21+.089*k
        shape=[]
        for t in samples(d.level(9,6,3)):
            here=x0-.074*t*t
            station=y0+t*.107
            line=z0+height*t
            shape.append([(s*(here-.025*u-.003*sin(u*pi)),station-.141+u*(.149-.041*t),line)
                          for u in samples(d.level(5,3,2))])
        folded(p,[r[::-1] for r in shape],s,.0025)
        if i and d.lod<2:
            p.rod('carbon',(s*x0,y0-.048,z0+.031),
                  (s*(x0+.067),y0-.124,z0+.013),.004,steps=6)
