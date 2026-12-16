"""Sculpted V10 and first V8 monocoques, 1998–2009 (RF-3D-04/05).

Distances in the workshop files are millimetres. Y grows forward from the
front axle and heights start at the reference plane, except the dedicated
FW26 wing junction which is expressed in the same frame as the wing rails.
"""
from functools import lru_cache
import json
from math import cos, sin, pi
from pathlib import Path
from types import SimpleNamespace

from forebody import angle_table, crown, fair, signed
from surface import SIDES, mix, ratio, samples, smooth, spline


@lru_cache(maxsize=12)
def _read(year):
    path=Path(__file__).with_name('research')/'nose98'/f'{year}.json'
    return json.loads(path.read_text(encoding='utf8'))


def _curve(a,b,c,d,u):
    v=1.-u
    return tuple(v**3*x+3.*u*v*(v*y+u*z)+u**3*w for x,y,z,w in zip(a,b,c,d))


def _box(width,lo,hi,radii,n):
    """Right half, starting at the centre of the painted upper surface.

    Two different return radii, a convex roof, a lower arch and a drafted
    wall. The two cubic turns inherit the slope from both adjacent panels.
    """
    ru,rl,crown_z,sole,lean=radii
    h=hi-lo
    lean=min(.18*width,max(-.18*width,lean))
    upper=width+min(0.,lean)
    lower=width-max(0.,lean)
    ru=min(ru,.46*upper,.31*h)
    rl=min(rl,.56*lower,.34*h)
    dz=min(crown_z,.18*ru,.081*h)
    dk=min(sole,.31*rl,.112*h)
    a=upper-ru
    b=lower-rl
    roof=hi-dz
    keel=lo+dk
    z1=roof-ru
    z2=keel+rl
    rake=(lower-upper)/(z1-z2)
    # The upper and lower fillets can have different curvature. Align the
    # bisector of the turn with the longitudinal highlight below the seam.
    c=ru*.552285
    d=rl*.552285
    turn=((a,roof),(a+c,roof-2.*c*dz/a),(upper-c*rake,z1+c),(upper,z1))
    roll=((lower,z2),(lower+d*rake,z2-d),(b+d,keel-2.*d*dk/b),(b,keel))
    shoulder=n//3
    points=[(a*t,hi-dz*t*t) for t in samples(n)]
    points.extend(_curve(*turn,t) for t in samples(shoulder)[1:])
    points.extend((mix(upper,lower,t),mix(z1,z2,t)) for t in samples(n-2*shoulder)[1:])
    points.extend(_curve(*roll,t) for t in samples(shoulder)[1:])
    points.extend((b*t,lo+dk*t*t) for t in reversed(samples(n)[:-1]))
    return points


def _frame(d,spec,root,tip):
    """Blend the old cockpit joint into this chassis' own front bulkhead."""
    f=d.form
    width=f.get('scuttleWidth',568)*.0005
    sill=d.floorZ+.001*f['scuttleBottom'] if 'scuttleBottom' in f else .099
    origin=(root,width,sill,d.coaming,.51)
    rows=spec['rows']
    # Reconciliation can lengthen the removable part after evaluating
    # actual wing overhang. Keep the axle, cockpit and bulkhead fixed.
    change=tip-.050-(d.wb+.001*rows[-1][0])
    def location(delta):
        return d.wb+.001*delta+change*ratio(delta,rows[2][0],rows[-1][0])
    stations=[(location(delta),.0005*w,d.floorZ+.001*z0,d.floorZ+.001*z1,.42)
              for delta,w,z0,z1 in rows]
    # Snap the reference section to the true, unrounded 50 mm plane.
    stations[-1]=(tip-.050,*stations[-1][1:])
    first=stations[0]
    ramp=tuple(mix(a,b,t) for a,b,t in zip(origin,first,(.48,.44,.47,.29,.45)))
    # fair normally applies the earlier superellipse stations from forms.
    # This survey replaces them, leaving both d.form and the cockpit intact.
    view=SimpleNamespace(form={},guide=d.guide,id=d.id,level=d.level,lod=d.lod)
    return fair(view,[origin,ramp,*stations],root,d.wb,tip-.050)


class _Nose:
    def __init__(self,d):
        self.d=d
        self.p=d.part('Monocoque • nose')
        self.spec=spec=_read(d.year)[d.id]
        f=d.form
        self.root=d.dashY-.023
        self.tip=(d.wingY if spec.get('fork') else d.noseY)-f['tipSetback']
        self.n=n=d.level(16,10,6)
        top,outer,underside=angle_table(n,.238*pi,True)
        self.angles=d.guide['noseAngles']=top+outer[1:]+underside[1:]
        self.rows=d.guide['nose']=_frame(d,spec,self.root,self.tip)
        self.halves=[self.section(st) for st in self.rows]
        self.end_z=d.floorZ+.001*spec['end'][0]
        self.limit=self.rows[-1]
        d.tip=(self.tip,self.end_z,self.limit[1],.5*(self.limit[3]-self.limit[2]))
        self.round_end()
        # One uninterrupted set of true transverse rings for the stay
        # raycaster. Do not double the centre vertex at either seam.
        d.guide['noseSkin']=[half+[(-x,y,z) for x,y,z in half[-2:0:-1]]
                             for half in self.halves]

    def section(self,st):
        d=self.d
        y,w,b,t,k=st
        spec=self.spec
        factor=smooth(ratio(y,d.wb+.031,self.tip-.061))
        r=[mix(x,z,factor)*.001 for x,z in zip(spec['wall'],spec['blade'])]
        half=_box(w,b,t,r,self.n)
        strength=smooth((y-self.root-.031)/.292)
        if strength<1.:
            for j,angle in enumerate(self.angles):
                u,_,v=crown(st,angle)
                x,h=half[j]
                half[j]=(mix(u,x,strength),mix(v,h,strength))
        if 'spines' in spec:
            height,axis,base,peak,runout,end=spec['spines']
            station=(y-d.wb)*1000.
            length=smooth(ratio(station,base,peak))*smooth(ratio(station,end,runout))
            # RB5 and FW31: the crest is formed in the skin itself. The
            # valley between the two shoulders rejoins a flat nose cone.
            gain=height*.001*strength*length
            for j,(x,h) in enumerate(half[:2*self.n]):
                rx=x/w
                shoulder=smooth(ratio(rx,axis-.32,axis))
                cap=smooth(ratio(rx,axis+.14,axis+.014))
                drop=smooth(ratio(h,b+.59*(t-b),t))
                half[j]=(x,h+gain*drop*(shoulder*cap-.089*(1.-shoulder)))
        if spec.get('fork'):
            # A shallow hollow across the BMW badge, with thicker, higher
            # edges where the leading strips of the tusks peel away.
            strength=smooth(ratio(y,d.wb+.096,self.tip-.086))
            turn=smooth(ratio(y,self.tip-.19,self.tip-.063))
            half=[(x,h+(x/w)**2*(.009*strength*smooth(ratio(h,b+.27*(t-b),t))+.021*turn))
                  for x,h in half]
        return [(x,y,h) for x,h in half]

    def round_end(self):
        """Independent plan and elevation rolls into a point or an air inlet.

        The finite last shoulder is exactly 50 mm behind the foremost
        point. Continue each incoming meridian with its own tangent there.
        """
        _,plan,rake=self.spec['end']
        aperture=self.spec.get('feed')
        if aperture:
            width,height,power,_=aperture
        else:
            width=height=0.
            power=.94
        origin=self.halves[-1]
        prev=self.halves[-2]
        y0=self.limit[0]
        scale=(self.tip-y0)/(y0-prev[0][1])
        edge=[((width*.0005+.0018)*signed(sin(a),power),
               self.end_z+(height*.0005+.0018)*signed(cos(a),power))
              for a in self.angles] if aperture else [(0.,self.end_z)]*len(origin)
        m=self.d.level(13,8,5)
        _,w,lo,hi,_=self.limit
        centre=.5*(lo+hi)
        for i in range(1,m+int(bool(aperture))):
            u=1.-(1.-sin(.5*pi*i/m))**min(1.69,plan*.46)
            half=[]
            for (x0,_,h0),(x1,_,h1),(rx,rz) in zip(origin,prev,edge):
                # Lose the squared-off wall progressively as the section
                # rolls over. Preserve the plan width and centre heights.
                norm=(abs(x0/w)**2.4+abs((h0-centre)/(hi-centre))**2.4)**(1./2.4)
                radial=mix(1.,1./norm,smooth(u))
                x=rx+max(0.,1.-u**plan)**(1./plan)*(x0*radial-rx+scale*u*(1.-u)*(x0-x1))
                z=rz+max(0.,1.-u**rake)**(1./rake)*(
                    centre+(h0-centre)*radial-rz+scale*u*(1.-u)*(h0-h1))
                half.append((x,mix(y0,self.tip,u),z))
            self.halves.append(half)
            self.rows.append((half[0][1],max(v[0] for v in half),half[-1][2],half[0][2],.72))

    def paint(self):
        p,d,n=self.p,self.d,self.n
        begin=len(p.pts)
        stations={h[0][1]:(h[n][0],h[n][2],h[2*n][2]) for h in self.halves}
        min_x=stations[self.limit[0]][0]*.91

        def roof_uv(q,u,t):
            x,y,z=q
            w,high,low=stations[y]
            # Do not let a small intake swallow the number or badge. The
            # constant final width is the projection onto the last shoulder.
            return ratio(x,max(w,min_x),-max(w,min_x)),ratio(y,self.tip,self.root)

        def left(q):
            x,y,z=q
            return -x,y,z

        cut=self.tip-.001*self.spec.get('bandLength',22)
        last=len(self.halves)-1
        index=next((i for i,line in enumerate(self.halves) if line[0][1]>=cut),last)
        if 'noseBand' not in self.spec:
            index=last
        for s in SIDES:
            a=(lambda q:q) if s>0 else left
            deck=[[a(q) for q in line[:n+1]] for line in self.halves]
            stop=index if self.spec.get('fullBand') else last
            p.grid(d.finish.side('@nose',s),deck[:stop+1],flip=s<0,uv=roof_uv)
            if stop<last:
                p.grid(d.finish.side(self.spec['noseBand'],s),deck[stop:],flip=s<0)
            flank=[[a(q) for q in line[n:2*n+1]] for line in self.halves]
            def side_uv(q,u,t):
                x,y,z=q
                _,high,low=stations[y]
                across=ratio(y,self.root,self.tip)
                return (across if s>0 else 1.-across),ratio(z,low,high)
            p.grid(d.finish.side('@tub',s),flank[:index+1],flip=s<0,
                   uv=side_uv,shade=lambda p,u,t:1.-.145*u*u)
            if index<len(flank)-1:
                p.grid(d.finish.side(self.spec['noseBand'],s),flank[index:],flip=s<0)
            belly=[[a(q) for q in line[2*n:]] for line in self.halves]
            under=self.spec.get('under','weave')
            finish=len(belly)-1
            if 'chin' in self.spec:
                reach,tone=self.spec['chin']
                finish=next(i for i,row in enumerate(belly) if row[0][1]>=self.tip-reach*.001)
                p.grid(d.finish.side(tone,s),belly[finish:],flip=s<0)
            p.grid(under if under=='weave' else d.finish.side(under,s),belly[:finish+1],
                   flip=s<0,tile=(2,13),shade=lambda *a:.74)

        edge=d.guide['noseSkin'][-1]
        if 'pair' in self.spec:
            self.twin_intakes()
        elif 'feed' in self.spec:
            self.inlet(edge)
        else:
            apex=(0.,self.tip,self.end_z)
            for a,b in zip(edge,edge[1:]+edge[:1]):
                s=1 if a[0]+b[0]>0 else -1
                mat=self.spec.get('noseBand','@nose')
                uv=[roof_uv(a,0.,0.),roof_uv(b,0.,0.),(.5,0.)] if mat=='@nose' else None
                p.poly(d.finish.side(mat,s),[a,b,apex],uvs=uv)
                p.sm[-1]=True
        p.continuous(begin)

    def inlet(self,edge):
        """Rolled rim and tapered internal trunk, open in all three LODs."""
        w,h,k,depth=self.spec['feed']
        angles=self.angles+[-a for a in self.angles[-2:0:-1]]
        def loop(dist,width,height,lift=.0):
            return [(.0005*width*signed(sin(a),k),self.tip-.001*dist,
                     self.end_z+.0005*height*signed(cos(a),k)+.001*lift) for a in angles]
        lip=[edge,loop(.64,w+1.,h+1.),loop(2.6,w,h)]
        bore=[lip[-1],loop(.28*depth,w*.937,h*.94),loop(depth,w*.838,h*.875,-.002*h)]
        tone=self.spec.get('lip',self.spec.get('noseBand','nose'))
        self.p.grid(tone,[r+r[:1] for r in lip],wrap=True)
        self.p.grid('weave',[r+r[:1] for r in bore],wrap=True,tile=(2,1),
                    shade=lambda v,u,t:.51-.49*t)
        self.p.poly('shadow',bore[-1],ao=.05)
        if 'bars' in self.spec and self.d.lod<2:
            count=self.spec['bars']
            for i in range(count):
                x=(i-(count-1)*.5)*.00086*w/count
                self.p.box(self.spec.get('barTone','raw'),(x,self.tip-.007,self.end_z),
                           (.0021,.009,h*.001),.00046)

        elif 'meshPitch' in self.spec:
            self.guard(0.,w*.0005,h*.0005,k)

    def guard(self,centre,rx,rz,k):
        """Close-up woven wire, behind the rolled edge and over the duct."""
        if self.d.lod:
            return
        pitch=.001*self.spec['meshPitch']
        gauge=.091*pitch
        y=self.tip-.0036
        for across in (True,False):
            a,b=(rx,rz) if across else (rz,rx)
            n=int((a-gauge)/pitch)
            for i in range(-n,n+1):
                u=i*pitch
                half=b*(1.-abs(u/a)**(2./k))**(.5*k)
                if across:
                    column=[(centre+u,y,self.end_z+t*half) for t in (-1,1)]
                else:
                    column=[(centre+t*half,y-gauge,self.end_z+u) for t in (-1,1)]
                self.p.rod('steel',*column,gauge,steps=4,cap=False)

    def twin_intakes(self):
        """RB1 twin mesh-backed recesses from the frontal detail.

        Slice the terminal ring down its centre, close both halves on
        the same web and roll the two rims independently. The screens
        are inside the holes, behind the machined edge.
        """
        p,d=self.p,self.d
        spacing,diameter,depth=self.spec['pair']
        offset=spacing*.0005
        radius=diameter*.0005
        n=d.level(12,8,6)
        panel=self.halves[-1]
        top=panel[0][2]
        low=panel[-1][2]
        half=panel+[(0.,self.tip,mix(low,top,u)) for u in samples(n)[1:-1]]
        for s in SIDES:
            edge=[(x*s,y,z) for x,y,z in half]
            def loop(back,r):
                rings=[]
                for x,y,z in edge:
                    a=x-s*offset
                    b=z-self.end_z
                    v=r/(a*a+b*b)**.5
                    rings.append((s*offset+v*a,y-back,self.end_z+v*b))
                return rings
            rim=[edge,loop(.00064,radius+.0015),loop(.0024,radius)]
            bore=[rim[-1],loop(.001*depth,radius*.966)]
            p.grid('accent',[r+r[:1] for r in rim],wrap=True,flip=s<0)
            p.grid('graphite',[r+r[:1] for r in bore],wrap=True,flip=s<0)
            p.poly('duct',bore[-1],flip=s<0,ao=.79,
                   uvs=[(x*16.,z*16.) for x,y,z in bore[-1]])
            if 'meshPitch' in self.spec:
                self.guard(s*offset,radius,radius,1.)

    def tusks(self):
        """White shoulders advance beyond the central roll of the FW26.

        These horizontal sections are shared with the two lower blades
        of mount98. Latch their tangent at three equally spaced planes.
        """
        p,d=self.p,self.d
        sections=[(634,53,-151,140,146,6),(627,137,-119,148,151,9),
                  (611,235,-46,154,157,12),(583,338,40,161,159,16),
                  (544,425,126,167,160,20),(502,497,208,173,165,22),
                  (470,539,264,177,168,22),(445,572,302,181,170,21),
                  (430,591,329,184,171,20),(415,609,355,187,172,19)]
        # spline uses an ascending first coordinate, here the distance
        # below the leading shoulder. Do not subdivide the mounting datum.
        ahead=[(634-h,*v) for h,*v in sections[:-2]]
        head=spline(ahead,d.level(4,2,1))[:-1]
        levels=[(634-z,*r) for z,*r in head]+sections[-3:]
        d.guide['tusks']={}
        m=d.level(16,10,7)
        for s in SIDES:
            rings=[]
            for h,y1,y2,x1,x2,thickness in levels:
                loop=[]
                for j in range(2*m):
                    a=pi*j/m
                    t=.5-.5*cos(a)
                    yc=mix(y1,y2,t)
                    camber=mix(x1,x2,t)-3.4*sin(pi*t)
                    r=sin(a)*(.92-.53*t)
                    x=s*.001*(camber+thickness*r)
                    loop.append((x,d.wb+.001*yc,.001*h))
                rings.append(loop)
            d.guide['tusks'][s]=rings[-3:]
            p.grid('second',[v+v[:1] for v in rings],wrap=True,flip=s<0)
            p.poly('second',rings[0],flip=s>0)

    def at(self,y):
        """Interpolate a whole half-section, including the actual shoulders."""
        for i,row in enumerate(self.halves[1:]):
            if row[0][1]>=y:
                start=self.halves[i]
                u=ratio(y,start[0][1],row[0][1])
                return [tuple(mix(a,b,u) for a,b in zip(p,q)) for p,q in zip(start,row)]
        raise ValueError(f'{self.d.id} attachment beyond nose')

    def deck(self,x,y):
        line=self.at(y)
        for a,b in zip(line,line[1:]):
            if b[0]>=abs(x):
                return mix(a[2],b[2],ratio(abs(x),a[0],b[0]))
        raise ValueError(f'{self.d.id} aerial off the side of the nose')

    def joints(self):
        p,d=self.p,self.d
        if d.lod:
            return
        for location in [self.spec['joint'],*self.spec.get('hatches',[])]:
            row=self.at(d.wb+.001*location)
            line=[(x*1.002,y,z+.00041*cos(a)) for (x,y,z),a in zip(row,self.angles)]
            p.hose('graphite',line+[(-x,y,z) for x,y,z in line[-2:0:-1]],.00072,5,closed=True)
            for s in SIDES:
                for idx in (self.n+4,2*self.n-5):
                    x,y,z=row[idx]
                    x=x*s
                    p.rod('graphite',(x-s*.004,y,z),(x+s*.0016,y,z),.0059,.0055,steps=9)
                    p.rod('alloy',(x+s*.0014,y,z),(x+s*.002,y,z),.0035,.0031,steps=8)
                    p.rod('matte',(x+s*.0019,y,z),(x+s*.0021,y,z),.00169,steps=6)

    def blisters(self):
        """Inspection blisters over the front dampers, following the crown."""
        p,d=self.p,self.d
        if d.lod==2:
            return
        steps=d.level(20,12,8)
        for x,y,width,length,height in self.spec['blisters']:
            for side in SIDES:
                xc,yc=side*x*.001,d.wb+y*.001
                rings=[]
                for radius,rise in ((1.05,-.28),(1.,.04),(.92,.33),
                                    (.724,.679),(.456,.915),(.195,.989)):
                    row=[]
                    for j in range(steps):
                        a=2*pi*j/steps
                        dx=.0005*width*radius*cos(a)
                        dy=.0005*length*radius*sin(a)
                        xx,yy=xc+dx,yc+dy
                        row.append((xx,yy,self.deck(xx,yy)+.001*height*rise))
                    rings.append(row+row[:1])
                p.grid('base',rings,wrap=True)
                p.poly('base',rings[-1][:-1])
                if not d.lod:
                    z=self.deck(xc,yc)+height*.001
                    p.rod('graphite',(xc,yc,z-.004),(xc,yc,z+.0002),.0025,steps=8)
                    inner=xc-side*.00081*width
                    top=self.deck(inner,yc)
                    p.rod('gold',(inner,yc,top-.004),(inner,yc,top+.001),.0042,steps=9)
                    p.rod('raw',(inner,yc,top),(inner,yc,top+.0011),.0014,steps=6)

    def instruments(self):
        p,d=self.p,self.d
        if d.lod==2:
            return
        for x0,y0,height,sweep in self.spec['masts']:
            x,y=x0*.001,d.wb+.001*y0
            z=self.deck(x,y)
            p.rod('black',(x,y,z-.007),(x,y,z+.013),.0095,.0056,steps=d.level(10,7,5))
            p.rod('raw',(x,y,z+.012),(x,y,z+.019),.0052,.0038,steps=8)
            p.rod('graphite',(x,y,z+.018),(x,y+.001*sweep,z+.001*height),.0028,.00153,steps=6)
        if 'probe' in self.spec:
            where,up,reach=self.spec['probe']
            y=d.wb+where*.001
            z=self.deck(0.,y)
            h=z+.001*up
            p.rod('alloy',(0.,y,z-.009),(0.,y,z+.007),.0085,.0059,steps=9)
            p.rod('steel',(0.,y,z+.005),(0.,y-.007,h),.0046,.0029,steps=8,
                  hint=(1.,0.,0.),oval=.67)
            p.rod('alloy',(0.,y-.023,h),(0.,y+reach*.001,h),.00289,.00187,steps=8)
            if not d.lod:
                p.rod('matte',(0.,y+reach*.001-.0008,h),(0.,y+reach*.001+.00041,h),
                      .00124,steps=7)


    def sensors(self):
        """Thin blade aerials and double or single pressure probes."""
        p,d=self.p,self.d
        if d.lod==2:
            return
        for offset,run,height,chord,beam,tone,n in self.spec['blades']:
            x=offset*.001
            y=d.wb+run*.001
            z=self.deck(x,y)
            h=z+height*.001
            p.rod(tone,(x,y,z-.011),(x,y,z+.006),.012,.01,
                  hint=(1.,0.,0.),oval=1.86,steps=10)
            loops=[]
            for k,reach,gauge in [(-.079,1.,1.),(.181,.926,.928),(.89,.81,.76),
                                  (.977,.71,.67),(1.,.55,.61)]:
                ring=[]
                for a in range(d.level(14,8,6)):
                    t=2.*pi*a/d.level(14,8,6)
                    xx=x+beam*.0005*gauge*signed(sin(t),.68)
                    yy=y+chord*.0005*reach*signed(cos(t),.67)-.006*k
                    ring.append((xx,yy,mix(z,h,k)))
                loops.append(ring+ring[:1])
            p.grid(tone,loops,flip=True,wrap=True)
            p.poly(tone,loops[-1][:-1],flip=True)
            for i in range(n):
                tip=h-.004-.034*i
                p.rod('steel',(x,y+.003,tip),(x,y+.056-.012*i,tip),
                      .0027,.00164,steps=d.level(8,6,4))

    def skin(self,run,level):
        ring=self.at(run)
        for a,b in zip(ring,ring[1:]):
            if a[2]>=level>=b[2]:
                return mix(a[0],b[0],ratio(level,a[2],b[2]))
        raise ValueError(f'{self.d.id} attachment clear of the body at {run}, {level}')

    def fins(self):
        """Cambered nose fins, fitted directly along the actual flank.

        The TF106B at Interlagos has two sets, with a different colour
        on each side of the lower one. The later Spyker incorporates its
        rear-facing camera in a longitudinal fairing on this surface.
        """
        p,d=self.p,self.d
        mounts=d.guide['noseFins']=[]
        for lead,z0,x1,root,tip,sweep,rise,rake,arch,gauge,turn,tones in self.spec['fins']:
            length=d.level(16,10,6)
            span=d.level(9,5,3)
            stations=[]
            for v in samples(span):
                # Tuck the inboard edge under the paint. Curve the forward
                # corner in plan independently of trailing-edge incidence.
                corner=smooth(ratio(v,.73,1.))
                y=d.wb+.001*(lead-sweep*v-7.*corner)
                chord=.001*(mix(root,tip,v)-6.*corner)
                loop=[]
                for j in range(2*length):
                    a=pi*j/length
                    u=.5-.5*cos(a)
                    run=y-u*chord
                    camber=rake*u-arch*4.*u*(1.-u)
                    thick=.5*gauge*sin(a)*(1.26-.84*u)
                    level=d.floorZ+.001*(z0+rise*v+turn*v*v+camber+thick)
                    x=mix(self.skin(run,level)-.009,.001*x1,v)
                    loop.append((x,run,level))
                stations.append(loop)
            for s in SIDES:
                tone=tones[s>0] if isinstance(tones,list) else tones
                rings=[[(s*x,y,z) for x,y,z in line] for line in stations]
                p.grid(tone,[r+r[:1] for r in rings],wrap=True,flip=s<0)
                p.poly(tone,rings[-1],flip=s<0)
                mounts.append((rings[0],rings[-1]))

    def aft_lens(self):
        """A streamlined, rear-facing casing blended into a nose fin."""
        p,d=self.p,self.d
        x,y,z,length,diameter,tone=self.spec['aftLens']
        for s in SIDES:
            xc,yc,zc=s*.001*x,d.wb+.001*y,d.floorZ+.001*z
            count=d.level(16,10,6)
            radius=diameter*.0005
            levels=[(0.,.859),(.032,.974),(.119,1.),(.578,.961),(.81,.758),
                    (.939,.498),(.989,.296),(1.,.112)]
            loops=[]
            for t,scale in levels:
                r=radius*scale
                loops.append([(xc+r*sin(2*pi*j/count),yc+t*.001*length,
                               zc+r*cos(2*pi*j/count)-.006*t**3) for j in range(count)])
            p.grid(tone,[r+r[:1] for r in loops],wrap=True)
            p.poly(tone,loops[-1])
            p.poly('graphite',loops[0],flip=True)
            if d.lod<2:
                for mat,off,gain in [('black',1.8,.72),('raw',2.4,.555),('glass',2.65,.477)]:
                    p.rod(mat,(xc,yc+.001,zc),(xc,yc-.001*off,zc),
                          radius*gain,steps=count)

    def cameras(self):
        """Side-mounted TV or dummy housings, with a buried side attachment."""
        p,d=self.p,self.d
        station,height,span,chord,thickness,tone,style=self.spec['camera']
        y=d.wb+station*.001
        row=self.at(y)
        lo=row[-1][2]
        hi=row[0][2]
        z=mix(lo,hi,height*.01)
        wing=style=='foil'
        blade=style=='blade'
        reach=span*.001
        h=thickness*.0005
        width=chord*.001
        # Position follows each actual side face, including a swept,
        # trapezoidal or sharply tapering nose.
        guides=d.guide['noseCameras']=[]
        # Early photographs often show only one nose-mounted box.
        # The second compulsory camera is the one above the airbox.
        for s in self.spec.get('cameraSides',SIDES):
            start=len(p.pts)
            inside=self.skin(y,z)
            outer=inside+reach
            if wing:
                lead,scale=.35,.75
            elif blade:
                lead,scale=.39,.88
            else:
                lead,scale=.46,.96
            count=d.level(20,12,8)
            sections=[(-.54,.12,.87),(-.425,.39,.94),(-.195,.695,.985),
                      (.04,.918,1.),(.241,1.,1.),(.365,.967,.99),
                      (.44,.796,.958),(.46,.606,.915)]
            if style=='case':
                sections=[(-.54,.41,.78),(-.49,.792,.93),(-.377,.983,.993),
                          (-.07,1.,1.),(.278,1.,1.),(.401,.96,.991),
                          (.448,.842,.918),(.46,.741,.885)]
            if d.lod:
                sections=[sections[i] for i in ((0,1,3,4,6,7) if d.lod==1 else (0,2,4,7))]
            rings=[]
            for delta,gain,length in sections:
                loop=[]
                yc=y+delta*width
                for j in range(count):
                    theta=2*pi*j/count
                    f=.5+.5*signed(sin(theta),.377)
                    v=mix(.5-.5*length,.5+.5*length,f)
                    ze=z+h*gain*signed(cos(theta),.475)
                    anchor=self.skin(yc,ze)-.012
                    x=mix(anchor,outer,v)
                    sweep=width*((scale-1.)*delta+lead-.46*scale)
                    loop.append((s*x,yc+sweep*v,ze))
                rings.append(loop+loop[:1])
            p.grid(tone,rings,flip=s<0,wrap=True)
            p.poly(tone,rings[0][:-1],flip=s>0)
            p.poly('graphite',rings[-1][:-1],flip=s<0)
            if d.lod<2:
                lens_x=s*(outer-min(.022,.284*reach))
                yf=y+lead*width+.0033
                r=.604*h
                for mat,off,radius in [('black',0.,r),('raw',.00073,.821*r),('glass',.0012,.712*r)]:
                    p.rod(mat,(lens_x,yf-.01,z),(lens_x,yf+off,z),
                          radius,steps=d.level(16,9,6))
                if not d.lod:
                    p.rod('graphite',(s*outer-.003*s,y,z),(s*outer+.0014*s,y,z),
                          .58*h,steps=12,oval=1.6,hint=(0.,0.,1.))
                    for factor in (-.22,.16):
                        at=y+factor*width
                        depth=self.skin(at,z)
                        p.rod('raw',(s*(depth-.004),at,z),(s*(depth+.002),at,z),
                              .37*h,steps=8)
            guides.append((p.name,start,len(p.pts)))


def nose(d):
    body=_Nose(d)
    body.paint()
    if body.spec.get('fork'):
        body.tusks()
    if 'camera' in body.spec:
        body.cameras()
    if 'fins' in body.spec:
        body.fins()
    if 'aftLens' in body.spec:
        body.aft_lens()
    body.joints()
    if 'blisters' in body.spec:
        body.blisters()
    body.instruments()
    if 'blades' in body.spec:
        body.sensors()
