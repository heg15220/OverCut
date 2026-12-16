"""Instrument faces, shift paddles and binnacles for the 1998–2009 catalogue.

The drawing frame looks forward from the driver's seat. Coordinates are in
millimetres in the game's wheel envelope, not historical measurements.
See research/instruments98 for photographs, evidence grades and regression tests.
"""
from functools import lru_cache
import json
from math import cos, sin, tau, pi, hypot
from pathlib import Path

from surface import SIDES, arc, spline


@lru_cache(maxsize=12)
def _year(year):
    path=Path(__file__).parent/'research'/'instruments98'/f'{year}.json'
    return json.loads(path.read_text(encoding='utf-8-sig'))


def _spec(d):
    return _year(d.year)[d.id]


def external(d):
    return _spec(d)['fixed']


# Driver's right half, from the keel to the crown. The re-entrant edges leave
# genuine sight lines through the spokes. In particular do not close the gap
# above the McLaren and RB5 controls with the back of a moving display.
_EDGES={
    'tee':[(12,-93),(12,-59),(21,-28),(47,-11),(109,-12),(110,19),(52,21),(32,18)],
    'ben':[(14,-88),(14,-61),(31,-42),(53,-29),(52,-8),(109,-10),(106,17),
           (79,24),(76,46),(57,49),(46,70)],
    'modena':[(19,-78),(54,-74),(83,-36),(89,-14),(110,-10),(110,21),
              (78,14),(77,49),(93,55),(93,70),(55,78)],
    'j98':[(29,-59),(49,-47),(69,-38),(69,5),(106,12),(107,25),(64,22),(49,24),(27,27)],
    'racket':[(29,-59),(48,-47),(67,-40),(69,12),(104,14),(103,29),(66,27),
              (62,49),(52,49),(42,71),(27,80)],
    'faenza':[(14,-87),(16,-57),(34,-47),(58,-25),(65,-12),(110,-14),(110,15),
              (66,16),(68,36),(96,41),(94,60),(50,69),(43,77)],
    'ligier':[(14,-85),(19,-73),(37,-71),(60,-41),(72,-32),(75,-11),(110,-14),
              (110,17),(72,12),(66,29),(37,25),(18,16)],
    'hinwil':[(15,-83),(25,-63),(41,-49),(49,-33),(67,-22),(69,-10),(109,-12),
              (109,13),(68,14),(66,39),(48,42),(44,65),(32,76)],
    'swan':[(15,-89),(19,-47),(38,-28),(56,-21),(64,-10),(108,-10),(109,15),
            (66,20),(35,18),(15,14)],
    'grove':[(14,-91),(15,-57),(39,-38),(79,-42),(80,-23),(68,-8),(109,-12),
             (109,13),(75,11),(66,30),(38,24),(26,16)],
    'brackley':[(22,-66),(48,-47),(66,-29),(67,-13),(108,-12),(108,17),
                 (68,14),(67,34),(74,41),(90,29),(104,45),(85,68),(52,76)],
    'woking':[(39,-84),(69,-76),(84,-59),(78,-42),(65,-34),(65,-6),(103,-10),
              (109,11),(85,20),(96,34),(98,61),(77,55),(39,29),(21,19)],
    'gauloises':[(15,-88),(16,-64),(44,-41),(65,-19),(69,-10),(108,-13),(108,13),
                 (68,15),(67,22),(82,31),(80,55),(51,73)],
    'edge':[(14,-84),(14,-49),(36,-39),(61,-19),(109,-12),(108,14),(68,18),
            (67,39),(47,53),(41,72)],
    'williams':[(16,-83),(20,-65),(40,-63),(74,-65),(81,-48),(66,-19),(107,-13),
                (108,16),(68,22),(69,52),(75,70),(44,78)],
    'leaf':[(10,-76),(34,-54),(62,-26),(66,-10),(108,-9),(109,14),(74,16),
            (71,37),(50,53),(43,74)],
    'dagger':[(16,-71),(54,-45),(62,-27),(68,-13),(109,-10),(109,15),(71,12),
              (74,30),(87,35),(96,51),(85,63),(57,58),(51,77)],
    'jordan':[(29,-58),(57,-38),(61,-9),(108,-11),(110,15),(68,14),(67,33),
              (102,34),(99,53),(76,63),(52,66),(32,79)],
    'mp16':[(41,-75),(83,-60),(82,-43),(64,-26),(67,-7),(110,-16),(110,11),
            (86,15),(80,24),(100,35),(100,60),(75,53),(52,36),(28,21),(15,20)],
    'prost04':[(15,-87),(22,-72),(52,-70),(72,-52),(68,-31),(61,-22),(71,-8),
               (108,-10),(109,15),(69,15),(68,44),(79,61),(49,72)],
    'f2002':[(23,-78),(58,-65),(76,-44),(87,-13),(110,-11),(110,12),(76,10),
             (77,37),(93,39),(97,57),(80,70),(53,76)],
    'jordan03':[(19,-64),(44,-54),(64,-59),(65,-39),(62,-26),(66,-11),(109,-11),
                (109,15),(68,12),(68,28),(98,30),(98,50),(88,59),(41,74)],
    'enstone':[(14,-77),(15,-56),(56,-53),(59,-29),(80,-32),(102,-20),(109,13),
                (66,10),(60,24),(70,32),(90,33),(96,57),(86,68),(40,75)],
    'cologne':[(29,-70),(60,-56),(69,-32),(65,-11),(109,-9),(109,13),(68,16),
               (68,35),(89,34),(87,58),(76,67),(43,76)],
    'munich':[(58,-66),(86,-54),(84,-19),(110,-30),(110,27),(80,20),(77,50),
              (95,53),(95,67),(60,74)],
    'sakura':[(40,-73),(88,-74),(99,-56),(67,-23),(66,-11),(108,-12),(109,12),
              (68,10),(74,32),(94,32),(99,51),(86,70),(67,78),(42,75)],
    'mp22':[(48,-75),(74,-62),(91,-55),(82,-31),(81,-9),(109,-12),(109,10),
            (81,11),(82,23),(95,27),(98,57),(82,59),(55,42),(38,35),(21,29)],
    'milton':[(17,-64),(48,-78),(88,-80),(85,-29),(65,-20),(69,-8),(109,-12),
              (109,15),(71,13),(72,31),(92,31),(97,51),(84,61),(60,58),(50,75)],
    'silverstone':[(33,-76),(57,-62),(67,-41),(64,-12),(109,-15),(109,16),
                   (68,14),(70,33),(94,35),(91,58),(72,67),(50,75)],
    'aguri':[(23,-67),(55,-51),(65,-26),(67,-9),(110,-12),(110,13),(66,15),
             (61,32),(74,40),(92,29),(103,45),(83,68),(47,75)],
    'cologne07':[(25,-68),(57,-66),(71,-36),(65,-10),(109,-11),(109,9),
                  (67,13),(69,32),(93,32),(98,51),(82,66),(50,74)],
    'williams07':[(45,-70),(69,-53),(72,-29),(84,-19),(110,-21),(109,15),
                  (76,17),(71,50),(89,55),(81,73),(54,74)],
    'mp24':[(17,-69),(60,-53),(80,-28),(91,-20),(84,-9),(109,-9),(109,16),
            (85,14),(78,28),(97,31),(98,57),(80,69),(44,75)],
    'rb5':[(22,-65),(59,-62),(76,-43),(66,-18),(70,-6),(112,-13),(111,15),
           (76,15),(78,25),(96,33),(98,57),(82,53),(47,29),(26,19),(11,19)],
}

# Same physical anchors and section as the hand rig in pit.wheel. Do not
# move a grip or compensate for a photograph in model or camera space.
_GRIP=((75,-63,17),(105,-61,19),(119,-48,22),(121,-23,21),(121,6,19),
       (119,27,17),(122,48,21),(116,68,18),(93,73,17),(75,67,16))
_GRIP_COLOR={'velvet':(34,35,39),'slate':(74,83,98),
             'pine':(52,82,69),'navy':(40,54,102)}
_MARKS={'momo':('momo',33,4.7,'black','#f5c725'),
        'grove':('WILLIAMS F1',41,5,'fast','#ecebdc'),
        'sparco':('sparco',25,4.6,'fast','#d9be4e'),
        'honda':('HONDA',45,6.6,'serif','#ecebdc')}
_FACE=16
# One placard island with a border outside the largest arch.
def _uv(x,z):
    return .5+x/226,.5+z/196


def _mirror(edge):
    return list(edge)+[(-x,z) for x,z in reversed(edge)]


def _corners(path,width,count):
    if not width or not count:
        return path
    points=[]
    for i,(x,z) in enumerate(path):
        ax,az=path[i-1]
        bx,bz=path[(i+1)%len(path)]
        la,lb=hypot(ax-x,az-z),hypot(bx-x,bz-z)
        a,b=min(width/la,.40),min(width/lb,.40)
        for j in range(count+1):
            t=j/count
            u,v=a*(1-t)**2,b*t*t
            points.append((x+(ax-x)*u+(bx-x)*v,z+(az-z)*u+(bz-z)*v))
    return points


def _rect(x,z,w,h):
    return [(x+u*w*.5,z+v*h*.5) for u,v in ((-1,-1),(1,-1),(1,1),(-1,1))]


def _rotate(x,z,u,v,a):
    return x+u*cos(a)+v*sin(a),z+v*cos(a)-u*sin(a)


class _Deck:
    """One surface, either on the steering node or fixed to the bulkhead."""
    def __init__(self,d,part,frame):
        self.d=d
        self.part=part
        self.frame=frame
        self.edge=d.level(2,1,0)

    def point(self,x,z,depth=0):
        return self.frame(x*.001,z*.001,depth*.001)

    def body(self,poly,back,front,mat='@placard',r=5,side='carbon',bevel=.024):
        # Recessed carbon back, broad chamfer, and a single flat textured
        # surface. A radial inset leaves the centres of switches unchanged.
        path=_corners(poly,r,self.edge)
        mx=(min(x for x,z in path)+max(x for x,z in path))*.5
        mz=(min(z for x,z in path)+max(z for x,z in path))*.5
        def ring(depth,scale):
            return [self.point(mx+(x-mx)*scale,mz+(z-mz)*scale,depth) for x,z in path]
        def close(row):
            return row+row[:1]
        chamfer=min(.18*(front-back),2.5)
        backface=ring(back,1)
        frontface=ring(front,1)
        rows=[close(backface)]
        if not self.d.lod and bevel:
            rows.extend([close(ring(back+chamfer,1+bevel)),close(ring(front-chamfer,1+bevel))])
        rows.append(close(frontface))
        p=self.part
        p.grid(side,rows,smooth=False,wrap=True)
        p.poly(side,backface,flip=True)
        p.poly(mat,frontface,uvs=[_uv(*q) for q in path] if mat=='@placard' else None)

    def disk(self,x,z,r,z0,z1,mat,n=10,r2=None):
        self.part.rod(mat,self.point(x,z,z0),self.point(x,z,z1),r*.001,
                      steps=n,r2=r2*.001 if r2 is not None else None)

    def tube(self,mat,path,r,oval=1.,steps=None):
        p=self.part
        k=len(p.uv)
        radius=[v*.001 for v in r] if isinstance(r,list) else r*.001
        p.hose(mat,[self.point(*v) for v in path],radius,
               steps=steps or self.d.level(10,6,4),hint=(0,1,0),oval=oval)
        if mat=='@placard':
            # Reuse the transported hose UVs. The longitudinal direction
            # runs along the fabric strip at the very top of the placard.
            mapper=p.build.finish.mapping(mat)
            u0,v0=mapper(0,0)
            u1,v1=mapper(1,1)
            p.uv[k:]=[mapper(.02+.96*(v-v0)/(v1-v0),.96+.03*(u-u0)/(u1-u0))
                      for u,v in p.uv[k:]]


    def grip(self,horseshoe):
        stations=list(_GRIP)
        if horseshoe:
            stations[0]=(55,-75,16)
            stations[-1]=(63,89,15)
        # Interpolate through each grip anchor without changing its centre
        # or radius. Rounded ends soften the meeting with a narrow bridge.
        rows=spline([(i,*row) for i,row in enumerate(stations)],self.d.level(4,2,1))
        profile=[(x,z,r) for i,x,z,r in rows]
        if self.d.lod<2:
            for _ in range(2):
                profile.reverse()
                x,z,r=profile[-1]
                x0,z0,_=profile[-2]
                length=hypot(x-x0,z-z0)
                for distance,scale in ((3,.95),(6,.76),(7.7,.45),(8,.16)):
                    profile.append((x+(x-x0)*distance/length,z+(z-z0)*distance/length,r*scale))
        for s in SIDES:
            self.tube('@placard',[(s*x,z,2) for x,z,_ in profile],[r for _,_,r in profile],
                      1.069,self.d.level(16,9,5))
        return stations[0][:2],stations[-1][:2]

    def bridges(self,q,lower,upper):
        """Close the rim where present and keep open thumbs, rather than a solid slab."""
        x,z=lower
        base=q['lower']
        if base!='open':
            # Suede across the bottom on older cars. Later wheels have
            # narrow carbon links, often slightly raised between the hands.
            depth,bow,r,oval={
                'round':(-98,5,12,1.14),
                'rubber':(-88,1,11,1.08),
                'curve':(-85,8,7.1,1.12),
                'straight':(-77,0,7,.81),
                'short':(-71,1,6.6,.89),
                'scoop':(-74,-1,6.1,.86),
            }[base]
            if base=='round' and lower[0]==75:
                depth+=7
            path=[(x+6,z,2),(x*.86,(z+depth)*.5,2),(x*.62,depth+bow,2),
                  (x*.35,depth+.19*bow,2)]
            path=path+[(0,depth,2)]+[(-u,v,w) for u,v,w in reversed(path)]
            mat='@placard' if base in ('round','rubber') else 'weave'
            self.tube(mat,path,[r*1.14]+[r]*7+[r*1.14],oval)
        x,z=upper
        style=q['rail']
        if style=='open':
            return
        if style=='trim':
            self.body(_mirror([(55,68),(77,62),(82,78),(57,82)]),-4,17,'brushed',r=5,side='carbon')
            return
        if style=='horn':
            if self.d.lod<2:
                for s in SIDES:
                    for i in range(4):
                        self.lamp(s*(64+i*6),88-i*2.7,17,1.85,'ceramic')
            return
        if style=='bridge' or style=='diagonal':
            for s in SIDES:
                self.tube('weave',[(s*(x+3),z,2),(s*(x-13),z-5,2),(s*41,50,3)],6.8,1.36)
            return
        if style=='visor':
            # Raised bar on the FW20. Leave the fixed LCD visible through it.
            self.tube('@placard',[(70,86,1),(55,97,1),(32,100,1),(0,101,1),
                                (-32,100,1),(-55,97,1),(-70,86,1)],7.1,1.04)
            return
        cap=88 if upper[0]==63 else 74
        extrusion='silver' if style=='silver' else 'weave'
        shape=_mirror([(x+5,z-8),(x+11,z+3),(x,cap+6),(16,cap+8)])
        self.body(shape,-7,14,extrusion,r=5,side='carbon')
        if self.d.lod<2 and style=='twin':
            for s in SIDES:
                for i in range(5):
                    self.lamp(s*(18+i*8),cap+1,14,2,'glass')
        if style in ('honda','silver'):
            self.body(_rect(0,cap,79,10),14,17,'lcd',r=3,side='brushed')

    def paddles(self):
        if self.d.lod==2:
            return
        early=self.d.year<2000
        # The fingers hook around the gear lever outboard of the clutch.
        # The levers turn with the assembly and stay behind the grip.
        for s in SIDES:
            def side(edge):
                return [(x*s,z) for x,z in (edge if s==1 else edge[::-1])]
            hinge=[(20,23),(74,45),(97,53),(97,38),(73,28),(20,13)]
            self.body(side(hinge[::-1]),-40,-33,'graphite',r=3)
            plate=[(94,-27),(106,-34),(117,-25),(121,12),(115,56),(100,63),(91,48),(94,14)]
            self.body(side(plate),-41,-34,'weave',r=7,side='brushed')
            if not self.d.lod:
                self.disk(102*s,46,3.8,-34.2,-31.2,'alloy',8)
                self.disk(102*s,46,1.8,-31.3,-31,'shadow',6)
                for z in range(-13,21,6):
                    self.part.rod('graphite',self.point(99*s,z,-34),self.point(114*s,z+1,-34),
                                  .0013,steps=5)
            if not early:
                plate=[(23,-22),(47,-51),(81,-61),(98,-52),(91,-40),(59,-36),(26,-12)]
                self.body(side(plate),-45,-38,'weave',r=5,side='graphite')

    def lamp(self,x,z,depth,r,lens):
        self.disk(x,z,r,depth-.2,depth+1,lens,7 if not self.d.lod else 5,.85*r)

    def binnacle(self,q):
        # The only polygon carrying @dash is the visible LCD itself. It is
        # aligned to exactly the same normal used by the live wheel display.
        kind,w,h,z,glass,lamps=q['display']
        fixed=q['fixed']
        front=-50 if fixed else 26
        base=-79 if fixed else _FACE-.4
        top=z+h*.5
        row=top+7.4
        if kind=='peak':
            crown=_mirror([(w*.5+5,z-h*.5-5),(w*.5+7,z+5),(19,top+14)])
        else:
            crown=_rect(0,z+4,w+14,h+17)
        if fixed:
            # Boss below the stationary dash. The wheel's rear paddles
            # can pass it, as their sweep remains closer to the driver.
            self.body(_mirror([(24,-13),(27,z),(21,z+6)]),base-10,base+6,'carbon',r=5)
        self.body(crown,base,front-3,'graphite' if fixed else 'raw',r=6,side='carbon')
        self.body(_rect(0,z,w+5,h+5),front-3.5,front-.65,'shadow',r=4,side='graphite')
        self.part.poly('@dash',[self.point(x,y,front) for x,y in _rect(0,z,w,h)],
                       uvs=[(0,0),(1,0),(1,1),(0,1)])
        mark=q.get('mark')
        if mark:
            # Print the manufacturer's name on the bezel, not on the
            # switch plate behind it or on the display's active area.
            _,width,ht,_,_=_MARKS[mark]
            sign=1 if mark=='honda' else -1
            inset=z+sign*(h*.5+ht*.5+.5)
            self.part.poly('@placard',[self.point(u,v,front+.1)
                                       for u,v in _rect(0,inset,width+1,ht+.5)],
                           uvs=[_uv(u,v) for u,v in _rect(-79,-86,width+1,ht+.5)])
        if self.d.lod<2:
            if lamps=='paired' and not fixed:
                positions=[(s*(w*.5+12+i*7),top-1.6*i) for s in SIDES for i in range(3)]
            elif lamps=='split' or fixed and lamps=='paired':
                positions=[(s*(w*.21+i*6),row) for s in SIDES for i in range(4)]
            elif lamps=='arch':
                positions=[(8*i,row-.38*i*i) for i in range(-3,4)]
            else:
                n=6 if w>=84 else 5
                positions=[(6.6*i,row) for i in range(-n,n+1)]
            for i,(x,zz) in enumerate(positions):
                depth=front-3
                if lamps=='paired' and not fixed:
                    depth=_FACE+.3
                    # Wings of the lens housing stand clear of the main glass.
                    if i%3==0:
                        s=-1 if x<0 else 1
                        self.body(_rect(x+s*7,zz-1.5,22,10),_FACE-6,depth,'lcd',r=3)
                # Recessed unilluminated lenses. The runtime alone supplies
                # the active rev state, independently of these instrument bezels.
                self.lamp(x,zz,depth,2.1,'glass' if i%4==0 else 'steel')
            if not self.d.lod:
                for s in SIDES:
                    self.disk(s*(w*.5+4),z-h*.5+4,1.55,front-3.1,front-2,'brushed',6)
        return w*.001,h*.001,z*.001,front*.001

    def button(self,x,z,colour,label):
        d=self.d
        if d.lod==2:
            return
        n=d.level(12,6,4)
        if not d.lod:
            self.disk(x,z,7.15,_FACE-.2,19.5,'rubber',n,6.6)
            self.disk(x,z,6.35,19.4,20.5,'graphite',n,5.9)
        self.disk(x,z,5.4,20.3 if not d.lod else _FACE,24.7,colour,n,4.72)
        if not d.lod and len(label)==1:
            # Put the single-character legend on the cap itself. Registration
            # uses the same face coordinates as the far-LOD painted switch.
            self.part.poly('@placard',[self.point(u,v,24.82) for u,v in _rect(x,z,6.3,6.3)],
                           uvs=[_uv(u,v) for u,v in _rect(x,z,6.3,6.3)])

    def selector(self,x,z,r,pattern,degrees):
        if self.d.lod==2:
            return
        a=degrees*pi/180
        n=self.d.level(16,8,5)
        metallic=pattern=='alloy'
        height=30 if r>15 else 28
        # Raised machined knob. Grip serrations are geometry at hero LOD.
        if not self.d.lod:
            self.disk(x,z,.70*r,_FACE-.15,18.1,'graphite',n,.64*r)
            rings=[]
            for depth,rr in ((18,.60),(height-1,.60),(height,.54)):
                row=[]
                for i,angle in enumerate(arc(24)):
                    radius=r*(rr if not i%2 else rr-.064)
                    row.append(self.point(x+radius*cos(angle),z+radius*sin(angle),depth))
                rings.append(row)
            self.part.grid('brushed' if metallic else 'rubber',rings,wrap=True,smooth=False)
            self.part.poly('alloy' if metallic else 'raw',rings[-1][:-1])
        else:
            self.disk(x,z,.67*r,_FACE,height,'brushed' if metallic else 'rubber',n,.57*r)
        if metallic:
            return
        def blade(l,b,t):
            return [_rotate(x,z,u*r,v*r,a) for u,v in ((-b,l),(b,l),(b,t),(-b,t))]
        self.body(blade(-.56,.16,.68),height-.9,height+2.3,'graphite',r=1,bevel=0)
        if not self.d.lod:
            self.part.poly('white',[self.point(u,v,height+2.48) for u,v in blade(.045,.062,.64)])


    def cushion(self,kind):
        if not kind or self.d.lod==2:
            return

        def ring(x,z,rx,rz):
            return [(x+rx*cos(t),z+rz*sin(t)) for t in arc(self.d.level(28,14,8))[:-1]]

        pads={
            'jordan-card':(0,-14,44,43),
            'williams':(0,-4,30,30),
            'williams-plain':(0,-18,30,30),
            'petronas':(0,-7,31,23),
            'lake':(0,-7,31,20),
            'pad':(0,-9,30,25),
            'bmw':(0,-11,28,28),
            'bmw-intel':(0,-9,16,16),
            'maranello':(0,-6,16,16),
            'grove-w':(0,-10,28,28),
            'knuckle':(0,-52,14,14),
            'oval':(0,0,37,8),
        }
        if kind in pads:
            self.body(ring(*pads[kind]),_FACE-.3,25,r=0,side='rubber',bevel=.045)
        elif kind=='benz':
            self.body(_rect(0,-4,80,54),_FACE-.4,26,r=9,side='rubber',bevel=.045)
        elif kind=='milton':
            self.body(_rect(0,-9,76,29),_FACE-.3,22,r=8,side='rubber')
        elif kind=='triangle':
            self.body(_mirror([(6,-27),(30,14),(28,21)]),_FACE-.3,23,r=5,side='rubber')
        elif kind in ('track','track-silver'):
            self.body(_mirror([(17,-14),(20,-7),(8,11),(4,15)]),_FACE-.3,19,r=6,side='steel')


def board(d,p,fixed,at,world,design,horseshoe,dashboard):
    """Build on the two existing nodes and return pit.wheel's metadata inputs."""
    q=_spec(d)
    if dashboard!=q['fixed'] or design=='round':
        raise ValueError(f'{d.id} has an inconsistent instrument mount')
    deck=_Deck(d,p,at)
    grip=deck.grip(horseshoe)
    deck.bridges(q,*grip)
    deck.body(_mirror(_EDGES[q['plate']]),-12,_FACE,r=6,bevel=.018)
    deck.paddles()
    deck.cushion(q['badge'])
    monitor=_Deck(d,fixed,world) if dashboard else deck
    measurement=monitor.binnacle(q)
    if d.lod<2:
        for button in q['buttons']:
            deck.button(*button)
        for dial in q['dials']:
            deck.selector(*dial)
    return ([.286,.215 if horseshoe else .188],*measurement)


# Driver-facing artwork in the two existing trim islands. The same values feed
# the button moulds, pad borders and printed fallbacks at lower detail.
_WHITE='#ecebdc'
_INK='#101216'
_RING={
    'sector':('#f5da22','#eae9d9','#3971c3','#ea392a'),
    'signal':('#228658','#b8372b','#4786c9','#f0ece1'),
    'sun':('#e9c327','#141313')*5,
    'red':('#be3a31',),'ruby':('#8b181f',),'amber':('#e3ab24',),
    'ivory':('#d8d8c6',),'blue':('#255cac',),'green':('#188457',),
    'orange':('#e4742f',),'alloy':('#8e98a3',),'lime':('#b7c629',),
    'violet':('#843da6',),'cyan':('#3ca9bd',),'pink':('#d23a7d',),
}


class _Print:
    def __init__(self,b):
        self.b=b

    def cloth(self,style):
        import numpy as np
        from PIL import Image
        j,i=np.mgrid[0:self.b.h,0:self.b.w]
        x,z=226*i/self.b.w,196*j/self.b.h
        a=(x+.53*z)/2.25
        b=(z-.53*x)/2.25
        cross=(np.floor(a)+np.floor(b))%4<2
        f=np.where(cross,a,b)
        lum=20+cross*7+6*np.sin(pi*(f%1))**2+1.6*np.sin(2*tau*f)
        rgb=np.stack([lum,lum+2,lum+5],axis=2)
        # One short pile strip with slightly polished inner edges. Its
        # footprint is independent of the stitching used by each chassis.
        ht=round(self.b.h*12/196)
        wear=np.sin(i[:ht]*tau*3.4/self.b.w)*1.5+np.cos(j[:ht]*tau/ht)*3
        pile=np.random.default_rng(413).normal(size=(ht,self.b.w))*5+wear
        rgb[:ht]=np.array(_GRIP_COLOR[style])+pile[:,:,None]
        self.b.img.paste(Image.fromarray(rgb.clip(0,255).astype('uint8')),(0,0))

    def point(self,x,z):
        u,v=_uv(x,z)
        return u,1-v

    def oval(self,x,z,rx,rz,c):
        self.b.oval(*self.point(x,z),rx/226,rz/196,c)

    def word(self,text,x,z,w,h,face='technical',color=_WHITE):
        self.b.word(text,*self.point(x,z),w/226,h/196,face,color,stretch=True)

    def path(self,points,color,width=None):
        self.b.path([self.point(x,z) for x,z in points],color,width/196 if width else None)

    def circle(self,x,z,r,c):
        self.oval(x,z,r,r,c)

    def arc(self,x,z,r,a,b,c,width):
        self.path([(x+r*cos(t),z+r*sin(t)) for t in arc(24,a,b)],c,width)

    def selector(self,x,z,r,pattern,degrees):
        palette=_RING[pattern]
        self.circle(x,z,r+.8,_INK)
        n=len(palette)
        for i,col in enumerate(palette):
            a=pi*.5-tau*(i+.3)/n
            self.arc(x,z,r*.84,a-tau/n,a,col,r*.32)
        count=10 if pattern=='sun' else 12
        if pattern!='alloy':
            for i in range(count):
                t=pi*.5-i*tau/count
                px,pz=x+.842*r*cos(t),z+.842*r*sin(t)
                c=_INK if palette[int((i/count+.7/n)*n)%n] in (_RING['ivory'][0],
                    _RING['amber'][0],_RING['lime'][0],'#f5da22','#eae9d9','#e9c327') else _WHITE
                if r>=16:
                    self.word(str(i+1),px,pz,2.1 if i<9 else 3.8,2.9,'bold',c)
                else:
                    self.circle(px,pz,.70,c)
        self.circle(x,z,r*.655,'#2b2e33')
        self.circle(x,z,r*.52,'#131416' if pattern!='alloy' else '#7c8391')
        a=degrees*pi/180
        self.path([_rotate(x,z,0,.61*r,a),(x,z)],_WHITE,1.3)

    def button(self,x,z,colour,label):
        from livery import SWATCH
        self.circle(x,z,8.1,'#595954')
        self.circle(x,z,7.6,'#0e1114')
        self.circle(x,z,6.1,'#484b51')
        self.circle(x,z,5.4,SWATCH[colour][0])
        if len(label)==1:
            color=_INK if colour in ('white','amber','lime','teal','green') else _WHITE
            self.word(label,x,z,4.7,5.2,'bold',color)
        elif label:
            self.word(label,x,z-9.85,min(20,3.8*len(label)),3.45)

    def star(self,x,z,r):
        self.circle(x,z,r+1.1,'#bfc4c1')
        self.circle(x,z,r-.6,_INK)
        for a in arc(3)[:-1]:
            right,root,left,tip=[_rotate(x,z,u*r,v*r,a) for u,v in
                                  ((.18,.075),(0,-.17),(-.18,.075),(0,1.05))]
            self.path([right,root,left,tip],_WHITE)
            self.path([right,(x,z),tip],'#90999d')

    def bmw(self,x,z,r):
        self.circle(x,z,r,'#b6bac1')
        self.circle(x,z,r-.9,'#0f1115')
        self.circle(x,z,.648*r,'#cdd1ce')
        for i in range(4):
            path=[(x,z)]+[(x+.62*r*cos(t),z+.62*r*sin(t)) for t in arc(8,i*pi*.5,(i+1)*pi*.5)]
            self.path(path,'#2f75bf' if i%2 else '#e4e6d9')
        for i,ch in enumerate('BMW'):
            self.word(ch,x+r*(i-1)*.39,z+r*(.79-.098*abs(i-1)),r*.158,r*.176,'bold')

    def crest(self,z):
        self.path([(-7,z+9),(7,z+9),(6,z-3),(0,z-10),(-6,z-3)],'#f1c51d')
        self.path([(-6,z+8),(-2,z+8)],'#0b9744',1.45)
        self.path([(-2,z+8),(2,z+8)],_WHITE,1.45)
        self.path([(2,z+8),(6,z+8)],'#c53022',1.45)
        self.word('SF',0,z,9,7,'elegant',_INK)

    def emblem(self,key):
        if not key:
            return
        if key in ('personal','tyrrell'):
            self.path([(-9,12),(-3,9),(0,14),(3,9),(9,12),(7,6),(-7,6)],'#e5bb28')
            self.word('personal',0,2,20,4,'bold','#e6ce6b')
            if key=='tyrrell':
                self.word('Tyrrell',0,-9,48,9,'fast')
            for x in (-17,17):
                self.circle(x,4,2,'#acb0af')
        elif key=='momo':
            self.word('momo',0,7,43,9,'black','#f2ca26')
        elif key in ('petronas','lake'):
            self.oval(0,-7,31,23 if key=='petronas' else 20,'#17babc')
            if key=='petronas':
                self.path([(-9,-6),(-7,-1),(4,9),(3,4),(7,4),(8,-6),(5,-13),
                           (0,-15),(-6,-13),(-9,-6)],_WHITE,1.65)
                self.circle(-.4,-7,5,_WHITE)
            else:
                self.path(_rect(0,-8,32,14),'#c9bb93')
                self.path([(-12,-7),(-8,-11),(0,-5),(8,-10),(10,-4),(2,-5),(0,-8)],'#4c493f',1)
        elif key in ('williams','williams-plain','grove-w','pad'):
            z={'williams':-4,'williams-plain':-18,'grove-w':-10,'pad':-9}[key]
            self.circle(0,z,31,'#45484f')
            self.circle(0,z,29,'#171a1e')
            if key=='williams':
                self.word('WILLIAMS',0,z,46,8,'bold')
            elif key=='grove-w':
                self.circle(0,z,26,'#b1bac8')
                self.circle(0,z,24,'#1a273d')
                self.word('W',0,z,34,19,'fast','#dce0e6')
        elif key in ('bmw','bmw-intel'):
            if key=='bmw':
                self.bmw(0,-11,27)
            else:
                self.oval(0,14,13,6,_WHITE)
                self.oval(0,14,12,5,'#16191d')
                self.word('intel',0,14,15,5,'bold')
                self.bmw(0,-9,15)
        elif key in ('benz','star'):
            if key=='benz':
                self.path(_rect(0,-4,82,57),'#181a1d')
                self.star(0,-4,18)
            else:
                self.star(0,-42,15)
        elif key in ('jordan-card','jordan','jordan-ford'):
            if key=='jordan-card':
                self.oval(0,-14,44,43,'#1a1b1f')
                self.word('Jordan',0,5,62,15,'elegant','#ecc575')
                self.word('GRAND PRIX',0,-8,39,4,'bold','#ecd08e')
                self.circle(-10,-31,15,'#bf3529')
                self.circle(10,-31,15,'#d39b27')
                self.word('MasterCard',0,-31,42,6,'fast')
            elif key=='jordan-ford':
                self.path(_mirror([(7,-26),(44,-9),(38,8),(20,9)]),'#f2cd21')
                self.word('Jordan',-8,-4,46,10,'fast',_INK)
                self.oval(22,-6,9,4,'#123878')
                self.word('Ford',22,-6,13,5,'elegant')
            else:
                self.word('Jordan',0,-6,60,13,'elegant','#edc36a')
        elif key in ('track','track-silver'):
            self.path(_mirror([(17,-14),(20,-7),(8,11),(4,15)]),
                      '#abb0b3' if key=='track-silver' else '#e5d095')
            self.path([(-9,-5),(-3,-8),(3,-1),(1,8),(5,5),(5,-7),(1,-5),(-4,-10),(-9,-5)],_INK,.85)
        elif key=='triangle':
            self.path(_mirror([(6,-27),(30,14),(28,21)]),'#38383d')
        elif key=='minardi':
            self.oval(0,-37,12,5,_WHITE)
            self.word('m',0,-37,14,6,'elegant','#233e87')
        elif key in ('shield','ferrari','maranello'):
            if key=='maranello':
                self.circle(0,-6,17,'#171719')
                self.word('Ferrari',0,-6,23,5,'serif')
                self.circle(0,-46,15,_WHITE)
                self.crest(-46)
            elif key=='ferrari':
                self.word('Ferrari',0,5,37,8,'serif','#e1b54c')
            else:
                self.path(_rect(0,-7,23,26),'#c0181a')
                self.crest(-7)
        elif key=='diamond':
            self.path([(0,-44),(6,-51),(0,-59),(-6,-51),(0,-44)],'#dce0e4',2.4)
        elif key=='knuckle':
            self.circle(0,-52,14,'#2e3135')
        elif key=='milton':
            self.path(_rect(0,-9,78,30),'#333333')
        elif key=='oval':
            self.oval(0,0,37,8,'#414145')
            self.oval(0,0,35,6,'#0d0e11')


def legends(b,d):
    q=_spec(d)
    f=_Print(b)
    f.cloth(q['grip'])
    f.emblem(q['badge'])
    mark=q.get('mark')
    if mark:
        text,w,h,face,color=_MARKS[mark]
        f.path(_rect(-79,-86,w+4,h+2),'#141719')
        f.word(text,-79,-86,w,h,face,color)
    for dial in q['dials']:
        f.selector(*dial)
    for button in q['buttons']:
        f.button(*button)


_GLASS={
    'ruby':('#130f11','#321719','#fd4b37'),
    'sage':('#141917','#293d33','#abca8e'),
    'smoke':('#11161b','#252c36','#d6d4b8'),
    'azure':('#0c1517','#153138','#8ab6bd'),
    'cyan':('#163f4b','#277187','#b8e3dc'),
    'violet':('#15161c','#31253b','#d3c4db'),
}


def digital(b,d):
    """Idle trim behind the live two-to-one panel. No fake running values."""
    mode,w,h,z,glass,_=_spec(d)['display']
    ink,base,lit=_GLASS[glass]
    b.clear(ink)
    b.rect(.013,.036,.987,.967,base)
    if mode=='split':
        b.rect(.388,.031,.612,.961,ink)
        for x in (.035,.648):
            b.rect(x,.481,x+.314,.528,ink)
    else:
        b.rect(.394,.107,.606,.893,ink)
    b.rect(.015,.058,.985,.083,'#414548')
    # The neutral glyph stays within the area covered in live sessions.
    b.word('N',.5,.51,.133,.557,'technical',lit,stretch=True)
