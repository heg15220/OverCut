"""Front impact structures and twin neutral-section stays, 2015–21.

Blender construction only. Distances in this module are metres from the
reference plane (Z) or front axle (Y) unless a variable ends with _mm.
The photo-based adjustments and their limits are in research/nose15/.
"""
import json
from bisect import bisect_right
from functools import lru_cache
from math import cos, sin, pi
from pathlib import Path

from forebody import angle_table, crown, fair, land_pylon, ring_at, signed
from frontdatum import edge, pylon_z


@lru_cache(maxsize=3)
def _table(name):
    with (Path(__file__).parent / 'research' / 'nose15' / (name+'.json')).open(encoding='utf-8') as src:
        return json.load(src)


def _blend(a,b,u):
    return a+(b-a)*u


def _ease(x):
    u=max(0.,min(1.,x))
    return u*u*(3-2*u)


def _loop(rows,window):
    """The cut boundary walks in the same sense as the original quads."""
    i,k,j,l=window
    return (rows[i][j:l]+[row[l] for row in rows[i:k]]+
            rows[k][j+1:l+1][::-1]+[row[j] for row in rows[k:i:-1]])


def _strips(rows,windows):
    """Leave actual holes. Preserve every edge along the cut and on the rim."""
    n=len(rows)
    ends=sorted({0,n-1,*[v for slot in windows for v in slot[:2]]})
    for a,b in zip(ends,ends[1:]):
        left=0
        for i,k,j,l in sorted(windows,key=lambda q:q[2]):
            if a>=i and b<=k:
                if j>left:
                    yield [r[left:j+1] for r in rows[a:b+1]]
                left=l
        if left<len(rows[0])-1:
            yield [r[left:] for r in rows[a:b+1]]


def _chin(d,x,y):
    # The outer shoulder sits higher than the keel on the new noses.
    # Work against its *actual* underside at each longitudinal station.
    if 'chin' not in d.guide:
        return land_pylon(d,x,y,.011)[2]
    rails=d.guide['chin']
    k=max(1,min(len(rails)-1,bisect_right(rails,(y,[(float('inf'),)]))))
    (a,ra),(b,rb)=rails[k-1:k+1]

    def height(rail):
        q=max(1,min(len(rail)-1,bisect_right(rail,(abs(x),float('inf')))))
        (u,p),(v,r)=rail[q-1:q+1]
        return _blend(p,r,max(0.,min(1.,(abs(x)-u)/max(1e-8,v-u))))

    return _blend(height(ra),height(rb),max(0.,min(1.,(y-a)/(b-a))))+.010


def supports(d,wing):
    """Draw two flared stays, each with a closed aerofoil through 125–135 mm.

    At the neutral section their complete footprints lie in the prescribed
    wing. A slot in a stay crosses *only* its upper web. The successive
    slits consequently share a continuous foot and a continuous bracket.
    """
    x_mm,lead_mm,tail_mm,chord_mm,bend_mm,gills=_table('mounting')[d.id]
    f=d.form
    skin=f['pylonTone']
    foot=.001*x_mm
    # Keep a margin below 2500 mm² per closed section. The lateral
    # thickness of the slightly cambered section peaks at ~1.0 times t.
    thickness=min(f['pylonW'],.023,2.95/(tail_mm-lead_mm))
    lead=d.wb+edge(d.year,foot)-.001*lead_mm
    tail=lead-.001*(tail_mm-lead_mm)
    # Forward part of the neck follows the swept leading edge. The upper
    # chord grows on the slotted and long flow-directing pylons.
    head=min(d.wingY-.045,d.tip[0]-f['pylonSetback'])
    heel=head-.001*chord_mm
    sweep=f.get('pylonBow',0.)
    cuts=gills if d.lod<2 else 0
    ramp=_table('sections')[d.id]['keel'][2]
    fillet=.010 if ramp>=45 else .004
    if cuts:
        # Rounded ends; tip sweep increases towards the trailing edge.
        n=d.level(4,3,2)
        cols=[0.,.062,.137]
        windows=[]
        for i in range(cuts):
            u=.18+.706*(i+.22)/cuts
            w=.123/cuts
            j=len(cols)
            cols.extend([u-w,u,u+w])
            windows.append((4,4+n,j,j+2))
        cols.extend([.914,.966,1.])
        levels=[0.,.075,.152]+[.152+.66*i/n for i in range(1,n+1)]+[.914,1.]
    else:
        n=d.level(13,8,5)
        cols=[.5-.5*cos(pi*i/n) for i in range(n+1)]
        windows=[]
        levels=([0.,.103,.24,.425,.62,.795,.931,1.],
                [0.,.19,.47,.77,1.],[0.,.45,1.])[d.lod]
    for side in (-1,1):
        faces=[]
        for face in (1,-1):
            rows=[]
            for row,t in enumerate([0.,0.]+levels):
                section=[]
                for col,u in enumerate(cols):
                    # Slight sweep in the walls. Turn the inlet edge on
                    # the opposite face, keeping the skin outside the slot.
                    if cuts and 0.<t<1.:
                        u+=u*(1-u)*((t-.5)*.24+face*.019)
                        if row in (4,4+n) and col>=3 and col<=3*cuts+2:
                            u+=.032/cuts*(1-col%3)
                    h=2.*(u*(1-u))**.5*(1.34-.68*u)*.951
                    dx=.5*thickness*h*face
                    y0=_blend(lead,tail,u)
                    y1=_blend(head,heel,u)
                    sy,half,_,top,_=ring_at(d,y1)
                    x1=min(f['pylonX']+u*.0025,half-.004-.5*thickness-fillet)
                    flare=face*h*fillet
                    x=side*(_blend(foot,x1,t)+.001*bend_mm*sin(pi*t)+dx+flare*t**5)
                    y=_blend(y0,y1,t)+sweep*.37*sin(pi*t)*(1-.55*u)
                    if row==0:
                        z=pylon_z(d,x,y)
                    elif row==1:
                        z=d.floorZ+.125
                    else:
                        z1=max(d.floorZ+.147,min(top-.005,_chin(d,x1+dx+flare,sy)))
                        z=_blend(d.floorZ+.135,z1,t)
                    section.append((x,y,z))
                rows.append(section)
            faces.append(rows)
        outside,inside=faces
        start=len(wing.pts)
        for surface,flip in ((outside,side>0),(inside,side<0)):
            for patch in _strips(surface,windows):
                wing.grid(skin,patch,flip=flip)
        wing.continuous(start)
        for window in windows:
            a,b=(_loop(surface,window) for surface in faces)
            wing.grid('weave',[a+[a[0]],b+[b[0]]],flip=side>0,wrap=True)
        for row,flip in ((0,side<0),(-1,side>0)):
            # Use two triangles per strip instead of capping a warped
            # polygon with an arbitrary tessellation across the pressure face.
            for j in range(len(cols)-1):
                points=[outside[row][j],outside[row][j+1]]
                if j+1<len(cols)-1:
                    points.append(inside[row][j+1])
                if j:
                    points.append(inside[row][j])
                wing.poly(skin,points,flip=flip)


def _fraction(x,a,b):
    return min(1.,max(0.,(x-a)/(b-a)))


def _interp(values,x):
    i=max(0,min(len(values)-2,bisect_right(values,(x,float('inf')))-1))
    (a,p),(b,q)=values[i:i+2]
    return _blend(p,q,_fraction(x,a,b))


def _stations(d,root,tip,mouth):
    f=d.form
    trace=f['noseTrace']
    if (trace[-1][0]!=0 or not {50,150}.issubset({s[0] for s in trace}) or
            any(a[0]<=b[0] for a,b in zip(trace,trace[1:])) or
            tip-.001*trace[0][0]<=d.wb+.150):
        raise ValueError(f'{d.id} invalid nose stations')

    def at(y,w,b,t,k):
        return y,.0005*w,d.floorZ+.001*b,d.floorZ+.001*t,k

    underside=d.floorZ+.001*f['scuttleBottom'] if 'scuttleBottom' in f else .099
    knots=[(root,.0005*f['scuttleWidth'],underside,d.coaming,.51)]
    knots.extend(at(d.wb+.001*mm,*shape) for mm,*shape in f.get('stepTrace',[]))
    knots.append(at(d.wb+.150,*f['noseRoot']))
    knots.extend(at(tip-.001*mm,*shape) for mm,*shape in trace)
    stations=fair(d,knots,root,d.wb,tip)
    return stations if mouth else _cap(d,stations)


def _cap(d,rows):
    """Continue the measured shoulder to a smooth pole.

    These noses already have stations *inside* the end radius. Taper
    from the penultimate station rather than adding a second small
    fillet to a complete radius. Match the incoming breadth and depth
    slopes, then close with a finite ring for the triangle fan.
    """
    tip,_,lo,hi,power=rows[-1]
    near=d.guide['noseKnots'][-2][0]
    out=[st for st in rows if st[0]<=near]
    y,w,b,t,k=out[-1]
    back,bw,bb,bt,_=out[-2]
    reach=tip-y
    slope=reach/(y-back)
    sw=min(.5,max(-.65,.5+slope*(w-bw)/w))
    sh=min(.5,max(-.65,.5+slope*(t-b-bt+bb)/(t-b)))
    rings=d.level(6,4,2)
    for j in range(1,rings+1):
        a=.5*pi*j/(rings+1)
        u=sin(a)
        mid=_blend(.5*(b+t),.5*(lo+hi),u)
        root=cos(a)/(1.+u)**.5
        width=w*root*(1.+sw*u)
        half=.5*(t-b)*root*(1.+sh*u)
        out.append((y+reach*u,width,mid-half,mid+half,_blend(k,power,u)))
    return out


class _Forebody:
    """One surface, with compatible cross-sections on all three UV islands."""
    def __init__(self,d):
        self.d=d
        self.p=d.part('Monocoque • nose')
        self.spec=_table('sections')[d.id]
        f=d.form
        self.root=d.dashY-.023
        self.tip=d.noseY-f['tipSetback']
        d.tip=(self.tip,f['tip'],f['tipWidth'],f['tipDepth'])
        self.mouth=self.spec.get('mouth')
        self.ports=self.spec.get('ports')
        self.duct=self.spec.get('duct')
        self.chin=self.spec.get('chin')
        self.sole=self.spec.get('sole')
        self.wrap=self.spec.get('wrap')
        self.outlet=d.wb+f.get('ductPosition',-.036)
        self.rows=d.guide['nose']=_stations(d,self.root,self.tip,self.mouth)
        # Keep the pre-existing scuttle exactly on the first ring. Ring count
        # on the bottom matches the roof across the paired flow passages.
        self.n=d.level(16,12,10) if self.spec.get('bill') else d.level(16,10,6)
        self.top,self.side,self.bottom=angle_table(self.n,pi*.238,True)
        self.half=d.guide['noseAngles']=self.top+self.side[1:]+self.bottom[1:]
        self.theta=self.half+[-a for a in self.half[-2:0:-1]]
        neck,radius,h100,h150,h287,end=(q*.001 for q in self.spec['keel'])
        self.neck,self.radius=neck,radius
        self.heights=(h100,h150,h287,end)
        self.dish=self.spec['deck']*.001
        self._breaks()
        self.plan=[(st[0],crown(st,self.top[-1])[0]) for st in self.rows]
        self.axis=[st[0] for st in self.rows]

    def _breaks(self):
        # Insert boundaries on the interpolated shell, not its inputs. This
        # does not change the spline tangents at adjacent hard points.
        cuts=[]
        if self.chin:
            cuts.extend(self.tip-.001*v for v in self.chin)
        if self.sole:
            cuts.append(self.tip-.001*self.sole)
        if self.wrap:
            cuts.append(self.tip-.001*self.wrap[0])
        if self.duct:
            cuts.extend(self.outlet+y for y in (0.,.027,.058,.103))
        if self.ports:
            a,b,*_,dy,_=self.ports
            for shift in (0,dy):
                cuts.extend(self.tip-.001*(s+shift) for s in (a-7,b+8))
        for y in sorted(cuts):
            i=bisect_right(self.rows,(y,float('inf')))
            if 0<i<len(self.rows) and min(y-self.rows[i-1][0],self.rows[i][0]-y)>.0006:
                self.rows.insert(i,ring_at(self.d,y))

    def station(self,y):
        return min(range(len(self.rows)),key=lambda i:abs(self.rows[i][0]-y))

    def _shape(self,st):
        y,w,b,t,k=st
        dist=self.tip-y
        h100,h150,h287,end=self.heights
        # Keep the full D-D section. Farther back the keel may continue
        # for hundreds of mm under the ledges, fading before the cell.
        if dist<.1:
            lift=h100*_ease((dist-.050)/.046)
        elif dist<.15:
            # At the outer leading radius the plate is visibly thinner
            # than the subsequent structural shoulder at E-E.
            start=.117 if h100>.050 else .100
            lift=_blend(h100,h150,_ease((dist-start)/(.150-start)))
        elif dist<.287:
            lift=_blend(h150,h287,_ease((dist-.150)/.137))
        else:
            lift=h287*_ease((end-dist)/(end-.287))
        stem=self.neck+.024*_ease((dist-.120)/.340)
        span=self.radius+.04*_ease((dist-.174)/.371)
        cut=self.dish*_ease((y-self.root-.034)/.298)*_ease((dist-.221)/.493)
        dip=self.spec.get('recess',0)*.001*_ease((dist-.050)/.034)*_ease((.150-dist)/.048)
        return min(lift,.821*(t-b)),stem,span,cut,dip

    @staticmethod
    def _adjust(st,point,shape):
        x,y,h=point
        _,w,b,t,k=st
        lift,stem,span,cut,dip=shape
        panel=abs(x)/w
        z=(h-b)/(t-b)
        if lift:
            # From the projected tongue to the pylon, compress the
            # underside into an arch with a round, near-vertical inner
            # return. The upper contour remains within the original ramp.
            rise=_ease((abs(x)-stem+.44*span)/span)
            h+=lift*rise*max(0.,1.-z)**1.11
        if dip:
            h-=dip*z*_ease((abs(x)-.019)/.052)
        if cut and z>.66:
            h-=cut*_ease((z-.66)/.26)*_ease((.80-panel)/.63)
        return x,y,h

    def vertex(self,st,angle):
        return self._adjust(st,crown(st,angle),self._shape(st))

    def point(self,x,y,upper=True):
        st=ring_at(self.d,y)
        _,w,b,t,k=st
        f=min(1.,abs(x)/w)
        offset=.5*(t-b)*max(0.,1.-f**(2./k))**(.5*k)
        h=.5*(t+b)+(offset if upper else -offset)
        return self._adjust(st,(x,y,h),self._shape(st))

    def project(self,point,u=0.,v=0.):
        x,y,_=point
        breadth=_interp(self.plan,y)
        if self.d.id=='2021-mercedes-f1-w12':
            # Use a constant chart width across the circular Mercedes boss.
            # An outline-relative UV would squeeze the emblem at both poles.
            breadth=_blend(.109,breadth,_ease((self.tip-y-.222)/.044))
        return _fraction(x,breadth,-breadth),_fraction(y,self.tip,self.root)

    def geometry(self):
        n=self.n
        wheel=len(self.half)-1
        roof,base=[],[]
        sides={-1:[],1:[]}
        rail=[]
        for st in self.rows:
            shape=self._shape(st)
            verts=[self._adjust(st,crown(st,a),shape) for a in self.half]
            mirror=[(-x,y,z) for x,y,z in verts]
            roof.append(mirror[n:0:-1]+verts[:n+1])
            base.append(mirror[wheel-n:wheel]+verts[wheel:wheel-n-1:-1])
            sides[1].append(verts[n:wheel-n+1])
            sides[-1].append(mirror[n:wheel-n+1])
            rail.append((st[0],[(x,z) for x,y,z in verts[wheel:n+n//2-1:-1]]))
        self.roof,self.base,self.flank=roof,base,sides
        self.d.guide['chin']=rail

    def cross(self,i):
        """Half of a physical ring, ordered down from the crown."""
        return (self.roof[i][self.n:]+self.flank[1][i][1:]+
                self.base[i][-2:self.n-1:-1])

    def paint(self,patch,flip=False):
        if not self.d.finish.asymmetric:
            self.p.grid('@nose',patch,flip=flip,uv=self.project)
            return
        split=sum(x<0. for x,_,_ in patch[0])
        for sign,block in ((-1,[r[:split+1] for r in patch]),(1,[r[split:] for r in patch])):
            self.p.grid(self.d.finish.side('@nose',sign),block,flip=flip,uv=self.project)

    def _divide(self,patch,offset):
        """Keep carbon at the snout of the stepped intake variants."""
        if not offset:
            return patch,[]
        cut=self.tip-offset*.001
        i=min(range(len(patch)),key=lambda i:abs(patch[i][0][1]-cut))
        return patch[:i+1],patch[i:]

    def skin(self):
        p=self.p
        top_slots,base_slots=[],[]
        start=len(p.pts)
        if self.ports:
            for side in (-1,1):
                top,bottom=self.channel(side)
                top_slots.append(top)
                base_slots.append(bottom)
        if self.spec.get('bill'):
            top_slots.append(self.bill(top_slots))
        if self.duct:
            top_slots.append(self.return_slot())
        for patch in _strips(self.roof,top_slots):
            regular,dark=self._divide(patch,self.chin[0] if self.chin else 0)
            self.paint(regular)
            if dark:
                p.grid('carbon',dark)
        for patch in _strips(self.base,base_slots):
            bare,coat=self._divide(patch,self.sole)
            p.grid('weave',bare,flip=True,tile=(4,13),shade=lambda *a:.65)
            if coat:
                main,lip=self._divide(coat,self.wrap[0] if self.wrap else 0)
                p.grid('nose',main,flip=True,shade=lambda *a:.83)
                if lip:
                    p.grid('@nose',lip,flip=True,uv=lambda *v:self.wrap[1:])
        for side,rows in self.flank.items():
            windows=[]
            if self.duct and self.d.lod<2:
                for j in range(self.duct[2]):
                    windows.append(self.submerged(side,j))
            for patch in _strips(rows,windows):
                start_index=rows[self.station(patch[0][0][1])].index(patch[0][0])
                span=len(patch[0])-1

                def across(u):
                    return (start_index+u*span)/self.n

                def side_uv(point,u,v):
                    s=_fraction(point[1],self.root,self.tip)
                    vertical=across(u)
                    if self.spec.get('returnPaint'):
                        # The underside lacquer wraps around the leading
                        # radius. Fade out the dark stripe on the flank.
                        taper=_ease((point[1]-self.tip+.172)/.121)
                        vertical*=1.-.68*taper
                    return (s if side>0 else 1.-s),1.-vertical

                flank,dark=self._divide(patch,self.chin[1] if self.chin else 0)
                # The two-tone noses with a white, blue or silver lip
                # carry the top lacquer around the last radius as well.
                if self.wrap:
                    flank,lip=self._divide(flank,self.wrap[0])
                    if lip:
                        p.grid(self.d.finish.side('@nose',side),lip,flip=side<0,
                               uv=lambda *v:self.wrap[1:])
                p.grid(self.d.finish.side('@tub',side),flank,flip=side<0,
                       uv=side_uv,shade=lambda p,u,v:1-.23*across(u)**2)
                if dark:
                    p.grid('carbon',dark,flip=side<0)
        self.end()
        p.continuous(start)

    def end(self):
        p,d=self.p,self.d
        st=self.rows[-1]
        rim=[self.vertex(st,a) for a in self.theta]
        pole=(0.,self.tip,(st[2]+st[3])*.5)
        if not self.mouth:
            for a,b in zip(rim,rim[1:]+rim[:1]):
                label='nose' if self.sole else d.finish.side('@nose',1 if a[0]+b[0]>0 else -1)
                if self.chin:
                    label='carbon'
                if self.wrap:
                    label=d.finish.side('@nose',1 if a[0]+b[0]>0 else -1)
                uv=self.wrap[1:] if self.wrap else (.5,0.)
                p.poly(label,[a,b,pole],uvs=[uv]*3)
                p.sm[-1]=True
            return
        width,height,depth,triangular,split,colour=self.mouth
        # The lower port of the C39 narrows towards the road. The intake
        # on the Red Bull sits in a much squarer, vertically faced chin.
        gap=.0005*width
        rise=.0005*height
        drop=.00023*height if height<=16 else 0.
        origin=pole[2]-drop
        sharp=.47 if width/height>2 else .65
        if triangular:
            sharp=.876

        def inlet(scale,back,up):
            loop=[]
            for a in self.theta:
                z=signed(cos(a),sharp if cos(a)<0 or not triangular else .53)
                x=signed(sin(a),sharp)*gap*scale*(1+triangular*.019*z)
                loop.append((x,self.tip-back,origin+up+z*rise*scale))
            return loop+[loop[0]]

        radius=min(.0027,.27*rise)
        faces=[rim+[rim[0]],inlet(1+.26*radius/rise,.00026,0.),
               inlet(1.,radius*.49,0.),inlet(.952,radius*1.72,0.)]
        edge=colour
        if colour=='nose':
            # Keep the tip colour of the label chart rather than the
            # generic nose swatch on a bi-colour car.
            edge='@nose'
        p.grid(edge,faces[:3],wrap=True,uv=lambda *v:(.5,0.))
        chamber=[faces[2],faces[3],inlet(.90,depth*.00031,.135*rise),
                 inlet(.768,depth*.00075,.265*rise),inlet(.642,.001*depth,.26*rise)]
        p.grid('weave',chamber,wrap=True,shade=lambda p,u,v:.51-.473*v,tile=(3,2))
        p.poly('shadow',chamber[-1][:-1],ao=.12)
        if split and d.lod<2:
            p.box('graphite',(0.,self.tip-.00034*depth,origin+.07*rise),
                  (.0019 if height<17 else .003,.00054*depth,2.01*rise),.00046)

    def _port_edge(self,side,upper):
        """Cut a rounded opening and a rolled return from the same boundary."""
        a,b,lo,hi,li,ho,shift,corner=self.ports
        if not upper:
            a+=shift
            b+=shift
            # The exit converges between the outer mount and the keel.
            lo,hi,li,ho=lo+3,hi-12,li+1,ho-14
        near=self.tip-a*.001
        far=self.tip-b*.001
        rows=self.roof if upper else self.base
        i=self.station(far-.008)
        k=self.station(near+.007)
        # Match every sample on the surrounding skin. The air passage
        # itself uses a different, non-uniform cross section at each end.
        j=self.n
        while (j<self.n*2-3 and
               max(row[j+1][0] for row in rows[i:k+1])<.001*(min(lo,li)-6)):
            j+=1
        if self.spec.get('bill'):
            j=max(j,self.n+2)
        stop=2*self.n
        if side<0:
            j,stop=0,stop-j
        window=(i,k,j,stop)
        raw=_loop(rows,window)
        raw_param=_loop([[(r,c) for c in range(len(row))] if i<=r<=k else []
                         for r,row in enumerate(rows)],window)
        lip,throat,throat_t=[],[],[]
        for r,c in raw_param:
            row=rows[r]
            u=_fraction(row[c][0],row[j][0],row[stop][0])
            v=_fraction(row[c][1],rows[i][c][1],rows[k][c][1])
            t=u if r==i else 1+v if c==stop else 3-u if r==k else 4-v
            # At the two corners the tangencies roll into the fore and
            # aft arcs. No black plane is placed over the opening.
            q=.5+(u-.5)*(1.-corner*abs(2*v-1)**5)
            f=.5+(v-.5)*(1.-corner*.49*abs(2*u-1)**6)
            y=_blend(far,near,f)
            sx=.001*_blend(li,lo,f)
            ex=.001*_blend(ho,hi,f)
            left=abs(row[j if side>0 else stop][0])
            right=abs(row[stop if side>0 else j][0])
            sx=max(sx,left+.005)
            ex=min(ex,right-.004)
            if sx>=ex-.011:
                raise ValueError(f'{self.d.id} collapsed opening {sx}, {ex}')
            x=side*_blend(sx,ex,q if side>0 else 1-q)
            height=self.point(x,y,upper)[2]
            # Sink the front return to make the opening read from the
            # frontal rather than only the plan projection.
            drop=(.002+.010*f*f) if upper else -.002
            lip.append((x,y,height-drop))
            throat.append((x+(1.-2.*q)*.0023,
                           y+(.0017-.0034*f)+(-.006 if upper else .004),
                           height-drop+(-.006 if upper else .006)))
            throat_t.append(t)
        rim=[raw+[raw[0]],lip+[lip[0]]]
        colour=self.d.finish.side('@nose',side) if upper else 'weave'
        if upper and self.chin:
            colour='carbon'
        self.p.grid(colour,rim,flip=not upper,wrap=True,uv=self.project if upper else None)
        self.p.grid('weave',[rim[-1],throat+[throat[0]]],flip=not upper,wrap=True,
                    shade=lambda p,u,v:.76-.52*v)
        return window,throat+[throat[0]],throat_t+[4.]

    def channel(self,side):
        upper,roof,a=self._port_edge(side,True)
        lower,floor,b=self._port_edge(side,False)
        # The wide mouth and its swept exit need different station counts.
        # Walk both perimeters, attaching each edge once, without resampling
        # away a boundary or adding vertices in the middle of uncut quads.
        i=j=0
        while i<len(a)-1 or j<len(b)-1:
            edge=[roof[i]]
            t=min(a[i+1] if i+1<len(a) else 5.,b[j+1] if j+1<len(b) else 5.)
            if i+1<len(a) and a[i+1]<=t+.0001:
                i+=1
                edge.append(roof[i])
            if j+1<len(b) and b[j+1]<=t+.0001:
                edge.append(floor[j+1])
                j+=1
                edge.append(floor[j-1])
            else:
                edge.append(floor[j])
            self.p.poly('weave',edge,ao=.19)
            self.p.sm[-1]=True
        return upper,lower

    def return_slot(self):
        """S-duct outlet. Roll a lip over a recessed, aft-facing channel."""
        p=self.p
        half,height,_=self.duct
        length=.001*half
        h=.001*height
        y=self.outlet
        i=self.station(y)
        k=self.station(y+.027)
        rows=self.roof
        right=min(range(self.n+2,2*self.n),key=lambda j:abs(rows[k][j][0]-length))
        left=2*self.n-right
        for r in range(k,self.station(y+.103)):
            row=rows[r]
            for j in range(left+1,right):
                x,v,z=row[j]
                u=(j-left)/(right-left)
                span=sin(pi*u)**.52
                rise=h*span*_ease((y+.103-v)/.076)
                row[j]=(x,v,z+rise)
        # One continuous rectangular cut. The rear bank drops into the
        # channel and returns below the raised leading fairing.
        window=(i,k,left,right)
        boundary=_loop(rows,window)
        inset=[]
        for x,v,z in boundary:
            t=_fraction(v,rows[i][self.n][1],rows[k][self.n][1])
            span=max(0.,1.-(x/length)**2)**.5
            inset.append((x*.958,v+.0035-.006*t,z-(.005+h*(.12+t))*span-.0017))
        depth=[(x*.977,v+.017,z-.008) for x,v,z in inset]
        p.grid('weave',[loop+[loop[0]] for loop in (boundary,inset,depth)],
               wrap=True,shade=lambda p,u,v:.53-.49*v)
        p.poly('shadow',depth,ao=.08)
        if self.d.lod==0:
            p.hose('raw',rows[k][left:right+1],.00113,5)
        return window

    def submerged(self,side,index):
        """Flared submerged side inlet. STR11 carries a second pick-up."""
        d=self.d
        rows=self.flank[side]
        if self.duct[2]==2:
            reach,run,at,opening=((.319,.148,1.497,.245),
                                  (.116,.139,1.925,.182))[index]
        else:
            reach,run,at,opening=.395,.168,1.88,.234
        lead=d.wb+reach
        trail=lead-run
        i=self.station(trail)
        k=max(i+1,self.station(lead))
        j=max(1,bisect_right(self.side,at-opening)-1)
        l=min(self.n-1,bisect_right(self.side,at+opening))
        window=(i,k,j,l)
        material=d.finish.side('@tub',side)
        # Preserve UV alignment from the skin to the edge of the opening.
        outer=_loop(rows,window)
        tags=_loop([[(r,c) for c in range(len(row))] if i<=r<=k else []
                    for r,row in enumerate(rows)],window)
        lip,inside,uv=[],[],[]
        for (x,y,z),(r,c) in zip(outer,tags):
            f=_fraction(y,self.rows[i][0],self.rows[k][0])
            axis=(self.side[j]+self.side[l])*.5
            spread=(self.side[l]-self.side[j])*.417
            flare=.09+.91*(1.-f)**1.92
            angle=axis+spread*((2.*(c-j)/(l-j)-1.)*flare+.19*f)
            st=ring_at(d,_blend(self.rows[i][0]+.007,self.rows[k][0]-.008,f))
            dx,v,h=self.vertex(st,side*angle)
            lip.append((dx,v,h))
            inside.append((dx-side*(.0012+.019*(1.-f)**1.6),v-.008*(1.-f),h+.002))
            uv.extend(((x,y,z,c/self.n),(dx,v,h,_interp(
                [(a,q/self.n) for q,a in enumerate(self.side)],angle))))
        lookup={(x,y,z):frac for x,y,z,frac in uv}

        def paint(q,u,v):
            across=_fraction(q[1],self.root,self.tip)
            return across if side>0 else 1.-across,1.-lookup[q]

        self.p.grid(material,[r+[r[0]] for r in (outer,lip)],flip=side<0,
                    uv=paint,wrap=True)
        self.p.grid('weave',[r+[r[0]] for r in (lip,inside)],flip=side<0,
                    shade=lambda p,u,v:.62-.54*v,wrap=True)
        self.p.poly('shadow',inside,flip=side<0,ao=.27)
        if not d.lod:
            self.p.hose('raw',lip,.00113,5,closed=True)
        return window

    def bill(self,openings):
        """Two extra ports in the narrow bridge above the RB16 inlet."""
        i,k,_,a=openings[0]
        _,_,b,_=openings[1]
        window=(i,k,a+1,b-1)
        raw=_loop(self.roof,window)
        lip,inside=[],[]
        lo,hi=self.rows[i][0],self.rows[k][0]
        at=self.roof[i][b-1][0]
        for x,y,z in raw:
            u=_fraction(y,lo,hi)
            v=min(1.,abs(x)/at)
            w=x*(.92-.14*(2*u-1.)**6)
            f=_blend(lo+.009,hi-.009,.5+(u-.5)*(1.-.109*v**5))
            h=self.point(w,f)[2]-.002-.006*u
            lip.append((w,f,h))
            inside.append((w*.884,f-.023,h-.021))
        p=self.p
        p.grid('carbon',[r+[r[0]] for r in (raw,lip)],wrap=True)
        p.grid('weave',[r+[r[0]] for r in (lip,inside)],wrap=True,
               shade=lambda p,u,v:.32-.26*v)
        p.poly('shadow',inside,ao=.09)
        aft=self.point(-.00175,lo+.005)
        front=self.point(-.00175,hi-.009)
        p.slab('raw',[aft,(front[0],front[1],front[2]-.006),
                      (front[0],front[1]-.021,front[2]-.033),
                      (aft[0],aft[1]-.023,aft[2]-.022)],(.0035,0.,0.))
        return window

    def cape(self):
        """Cambered cape, spine and rolled outer lips below the narrow nose.

        Width is evaluated at *each* station. The 250 mm neutral zone of
        the wing is not available across the whole length of the cape.
        """
        p,d=self.p,self.d
        entry,sweep,rear,tail,climb,curl,strakes=self.spec['cape']
        start=self.tip-.001*entry
        back=d.wb+.001*tail
        span=start-back
        ribs=d.level(24,13,7)
        sides=d.level(11,7,5)
        guides=[]
        for i in range(ribs+1):
            t=.5-.5*cos(pi*i/ribs)
            y=back+span*t
            limit=max(.165,.24-.07871*(y-d.wb+.43))-.0036
            # Elliptical projection at the leading inlet with a larger
            # radius across the later, much broader outer floor.
            f=min(1.,(start-y)*1000/sweep)
            width=.047+(.001*rear-.047)*(max(0.,f*(2.-f))**.61)
            width=min(limit,width)
            z=d.floorZ+.138+.001*climb*((1.-t)**1.79)*.71
            height=.001*curl*(.26+.54*(1.-t)+.19*sin(t*pi))
            guides.append((t,y,width,z,height))
        roof,base=[],[]
        def height_at(g,u):
            t,y,width,z,h=g
            # The shallow trough rolls over at its edge instead of
            # ending in a square fence. Rush of air can pass above it.
            return z+h*(1.405*u*u-.625*u**5)+.0031*sin(pi*u)*sin(t*pi)
        for g in guides:
            t,y,w,z,h=g
            line,under=[],[]
            for j in range(-sides,sides+1):
                u=sin(.5*pi*j/sides)
                x=w*u
                top=height_at(g,abs(u))
                thickness=(.0023+.0026*sin(pi*t))*(1.-.37*u**4)
                line.append((x,y,top))
                under.append((x,y,top-thickness))
            roof.append(line)
            base.append(under)
        start_index=len(p.pts)
        p.grid('weave',roof,tile=(4,9))
        p.grid('carbon',base,flip=True)
        for side in (-1,1):
            j=0 if side<0 else -1
            arc=[]
            for up,low in zip(roof,base):
                x,y,z=up[j]
                q=low[j][2]
                arc.append([(x,y,z),(x+side*.0012,y,(z+q)*.5),(x,y,q)])
            p.grid('weave',arc,flip=side<0,tile=(1,9))
        for end in (0,-1):
            p.grid('carbon',[roof[end],base[end]],flip=end==0)
        p.continuous(start_index)
        # Central web and optional secondary flow guides. Close both
        # ends into the fairing. Keep the two side passages open.
        for side in (0,-1,1):
            if side and not strakes:
                continue
            sections=[]
            subset=guides if not side else guides[1:-max(1,ribs//3)]
            for g in subset:
                t,y,w,z,h=g
                u=.418+.174*t if side else 0.
                x=side*w*u
                low=height_at(g,u)-.0007
                high=self.point(x,y,False)[2]+.006 if not side else low+.011+.013*(1.-t)
                half=.00163 if side else .0033+.004*_ease(t)
                sections.append([(x-half,y,low),(x-half,y,high),
                                 (x+half,y,high),(x+half,y,low),(x-half,y,low)])
            p.grid('weave',sections,wrap=True,tile=(1,8),smooth=False)
            p.poly('carbon',sections[0][:-1],flip=True)
            p.poly('carbon',sections[-1][:-1])
        d.guide['cape']=(p.name,start_index,len(p.pts))

    def cameras(self):
        """The two position-2 housings are broad, low, faired pods.

        The box in FIA drawing 6 locates the equipment. The side and
        overhead photographs set our approximation to the casing itself.
        """
        from metrology import read_sheet
        d,p=self.d,self.p
        forward,up,inner=self.spec['camera']
        a=read_sheet('modern',d.year)[d.id]['loftGuide']['xaAheadMm']
        run=(self.tip-d.wb)*1000-50-a
        head=forward+85
        ceiling=525 if d.year==2015 else 550.-330.*(head-a)/run
        y=d.wb+forward*.001
        z=d.floorZ+.001*min(up,ceiling-22.)
        # The same bracket must meet the side panel on a broad and a
        # narrow monocoque without moving the lens into the centre zone.
        ring=ring_at(d,y)
        ratio=abs(2*_fraction(z,ring[2],ring[3])-1.)
        width=ring[1]*(1.-ratio**(2./ring[4]))**(.5*ring[4])
        inset=max(.1518,min(.001*inner,width+.012))
        centre=inset+.053
        guides=d.guide['noseCameras']=[]
        for side in (-1,1):
            x=centre*side
            reach=(width-.011)*side
            stalk=(inset+.012)*side
            for v,r in ((-.047,.012),(.021,.017)):
                p.rod('carbon',(reach,y+v-.012,z-.011),(stalk,y+v,z-.002),
                      r,.75*r,steps=d.level(10,6,4),hint=(0.,1.,0.),oval=.43)
            start=len(p.pts)
            # Round leading case, full width optical bay, shallow tail.
            path=[(-81,49,1.8,1.2),(-71,51,3.8,1.5),(-47,52,8.5,2.1),
                  (-17,53,14.4,1.9),(12,53,17.1,1.1),(43,53,18.3,.5),
                  (67,52.8,17.8,.1),(77,51,16.,0.),(81,48.5,12.9,0.)]
            if d.lod==1:
                path=[path[i] for i in (0,2,4,5,6,8)]
            if d.lod==2:
                path=[path[i] for i in (0,3,5,8)]
            rings=[]
            count=d.level(20,12,8)
            for station,w,h,lift in path:
                loop=[]
                for j in range(count):
                    theta=2*pi*j/count
                    loop.append((x+w*.001*signed(sin(theta),.395),y+.001*station,
                                 z+.001*(h*signed(cos(theta),.395)+lift)))
                rings.append(loop+[loop[0]])
            p.grid('weave',rings,wrap=True,tile=(4,3))
            p.poly('carbon',rings[0][:-1],flip=True)
            p.poly('graphite',rings[-1][:-1])
            if d.lod<2:
                focus=x+side*.007
                steps=d.level(16,10,6)
                p.rod('black',(focus,y+.080,z),(focus,y+.083,z),.0123,.0117,steps=steps)
                p.rod('glass',(focus,y+.0828,z),(focus,y+.084,z),.0085,.0081,steps=steps)
                if d.lod==0:
                    for m in (-1,1):
                        bolt=x+m*.032
                        p.rod('raw',(bolt,y+.039,z+.017),(bolt,y+.039,z+.019),
                              .0031,.0024,steps=7)
            guides.append((p.name,start,len(p.pts)))

    def instruments(self):
        d,p=self.d,self.p
        if d.lod==2:
            return
        if d.year>=2018:
            at=d.dashY+.421
            top=self.point(0.,at)[2]
            # Circular viewing window above the flush fairing on the spine.
            p.rod('carbon',(0.,at,top-.009),(0.,at,top+.0018),.025,.022,
                  steps=d.level(18,11,6),hint=(0,1,0),oval=.76)
            p.rod('raw',(0.,at,top+.001),(0.,at,top+.0058),.016,.014,
                  steps=d.level(18,11,6))
            p.bulb('glass',(0.,at,top+.005),(.012,.012,.0078),steps=d.level(15,9,6))
        for j,offset in enumerate((.039,-.055)):
            at=_blend(self.root,d.wb,.214+.404*j)
            z=self.point(offset,at)[2]
            h=.158 if not j else .091
            p.rod('black',(offset,at,z-.004),(offset,at,z+.013),.009,.0063,steps=9)
            p.rod('raw',(offset,at,z+.011),(offset,at-.012,z+h),.0023,.0013,steps=6)
        if d.form.get('pitot',True):
            at=d.wb+self.spec.get('pitotY',305)*.001
            z=self.point(0.,at)[2]
            p.rod('raw',(0.,at,z-.003),(0.,at-.003,z+.013),.0076,.0051,steps=9)
            p.rod('alloy',(0.,at-.003,z+.011),(0.,at-.009,z+.061),.0042,.0027,steps=8)
            p.rod('steel',(0.,at-.028,z+.061),(0.,at+.078,z+.061),.0029,.00173,steps=8)
            if not d.lod:
                p.rod('graphite',(0.,at+.077,z+.061),(0.,at+.079,z+.061),.00121,steps=8)

    def seams(self):
        if self.d.lod:
            return
        d,p=self.d,self.p
        targets=[d.wb+.134]
        if d.feature('nose-spacer'):
            targets.extend((d.wb-.154,d.wb-.087))
        elif not self.duct:
            targets.append(d.wb-.116)
        for target in targets:
            st=self.rows[self.station(target)]
            # Keep the seam on the actual shape, including a V-panel.
            line=[]
            for a in self.theta:
                x,y,z=self.vertex(st,a)
                line.append((x*1.0019,y,z+.00034*cos(a)))
            p.hose('raw',line,.00065 if not d.feature('nose-spacer') else .00125,5,closed=True)
            for sign in (-1,1):
                for a in (.919,1.53):
                    x,y,z=self.vertex(st,sign*a)
                    p.rod('graphite',(x-sign*.0026,y,z-.002),(x+sign*.002,y,z+.0017),
                          .0044,.0038,steps=9)
                    p.rod('alloy',(x,y,z),(x+sign*.0024,y,z+.0022),.0028,.0022,steps=8)

    def horns(self):
        """One L-shaped return or four staggered fins beside the outlet."""
        from metrology import read_sheet
        d,p=self.d,self.p
        count,rise,chord,finish=self.spec['fins']
        a=read_sheet('modern',d.year)[d.id]['loftGuide']['xaAheadMm']*.001
        limits=d.guide['noseFins']=[]
        for sign in (-1,1):
            for j in range(count):
                start=len(p.pts)
                lead=(d.wb+.118-.059*j if count>1 else self.outlet+.067)
                outer,inner=[],[]
                m=d.level(9,6,4)
                for i in range(m+1):
                    t=i/m
                    y=lead-chord*.001*(1.-t)
                    yf=y-d.wb
                    maximum=.625 if yf<a else .550-.330*(yf-a)/(self.tip-d.wb-.05-a)
                    broad=max(.165,.24-.07871*(yf+.43))
                    st=ring_at(d,y)
                    x0=st[1]*(.766+.09*(1.-t)**2)-.009*j/max(count,1)
                    x1=min(broad-.008,x0+.015+(.041 if count==1 else .032)*(1.-t*t))
                    z=self.point(x0,y)[2]
                    h=min(maximum-.0035,z+.001*rise*(.42+.59*(1.-t*t)))
                    z0=min(z-.006,h-.002)
                    path=[(0.,0.),(.094,.54),(.170,.836),(.25,.964),(.543,1.),(1.,.945)]
                    line,under=[],[]
                    for u,v in path:
                        x=sign*_blend(x0,x1,u)
                        top=_blend(z0,h,v)
                        line.append((x,y,top))
                        under.append((x+sign*.002*(1.-u),y,top-.0019*v))
                    outer.append(line)
                    inner.append(under)
                p.grid(finish,outer,flip=sign<0)
                p.grid(finish,inner,flip=sign>0)
                for k,flip in ((0,sign>0),(-1,sign<0)):
                    p.grid(finish,[[r[k],q[k]] for r,q in zip(outer,inner)],flip=flip)
                    p.grid(finish,[outer[k],inner[k]],flip=flip)
                limits.append((p.name,start,len(p.pts)))


def nose(d):
    body=_Forebody(d)
    body.geometry()
    body.skin()
    if 'cape' in body.spec:
        body.cape()
    if 'fins' in body.spec:
        body.horns()
    if d.form.get('noseCameras',True):
        body.cameras()
    body.seams()
    body.instruments()
