"""Paint for the fitted nose, 2022–26.

SRS RF-3D-01/02/04/05/06 and RNF-02/03/04. The visible roof is a chart of
varying width. Paint an unrolled sheet in mm, then register it with the
actual sections used by shell.nose_shell. The same UVs are used at all LODs.
"""
from math import cos, sin, pi

import numpy as np
from PIL import Image

from forebody import angle_table
from foreflow import station
from livery import Brush


class Profile:
    """Map (fraction from scuttle to tip, signed girth) to the UV islands."""

    def __init__(self, d):
        top, side, _ = angle_table(18, .238*pi, False)
        rings = d.guide['nose']
        root = rings[0][0]
        self.length = (d.tip[0]-root)*1000
        self.t = np.array([(st[0]-root)*1000/self.length for st in rings])
        self.axle = (d.wb-root)*1000/self.length
        self.joints = [self.t[np.argmin(abs(self.t-self.axle-mm/self.length))]
                       for mm in (-121, 39)]
        self.side = np.linspace(0, 1, len(side))

        def accumulate(points):
            dist = np.linalg.norm(np.diff(points, axis=1), axis=2)
            return np.c_[np.zeros(len(points)), np.cumsum(dist, axis=1)]

        xyz = np.array([[station(d, st, a) for a in top+side[1:]]
                        for st in rings])*1000
        self.meridian = accumulate(xyz[:, 0][None, ...])[0]
        self.height = self.meridian[-1]
        self.shoulder = accumulate(xyz[:, len(top)-1:])
        self.arc = accumulate(xyz[:, :len(top)])
        # shell.project uses projected X, rather than section angle, as U.
        # These abscissae are irregular near the two shoulder fillets.
        self.axis = xyz[:, :len(top), 0]/xyz[:, len(top)-1, 0, None]

    def distance(self, t):
        return np.interp(t, self.t, self.meridian)

    def half(self, t):
        return np.interp(t, self.t, self.arc[:, -1])

    def drop(self, t, mm):
        j = np.clip(np.searchsorted(self.t, t), 1, len(self.t)-1)
        v = np.clip((t-self.t[j-1])/(self.t[j]-self.t[j-1]), 0, 1)
        line = self.shoulder[j-1]*(1-v)+self.shoulder[j]*v
        return float(np.interp(mm, line, self.side))

    def transfer(self, src, dest):
        # Quantise only the *destination* cell boundaries, then interpolate
        # at the actual pixel boundary. Adjacent cells share identical edges.
        # Retain short rows around XF, shoulder transitions and the rolled tip.
        nx = 20
        cols = np.rint(np.linspace(0, dest.width, nx+1)).astype(int)
        norm = 2.*cols[nx//2:]/dest.width-1.
        offsets = np.array([np.interp(norm, x, r) for x, r in zip(self.axis, self.arc)])
        rows = np.unique(np.rint(np.r_[self.t*dest.height, dest.height])).astype(int)
        t = rows/dest.height
        # A cooler replaces the last 2–3 mm on some cars. The unused
        # tail UV of such a chart must pull colour from the last texel
        # rather than sample y=height and bleed black through the lip.
        z = np.minimum(self.distance(t)*src.height/self.height,src.height-.5)
        x = np.array([np.interp(t, self.t, col) for col in offsets.T]).T
        x = (.5+np.c_[-x[:, :0:-1], x]/Sheet.WIDTH)*src.width
        cells = []
        for j in range(len(rows)-1):
            for i in range(nx):
                quad = (x[j,i],z[j], x[j+1,i],z[j+1],
                        x[j+1,i+1],z[j+1], x[j,i+1],z[j])
                cells.append(((int(cols[i]),int(rows[j]),int(cols[i+1]),int(rows[j+1])),quad))
        dest.paste(src.transform(dest.size, Image.Transform.MESH, cells,
                                 resample=Image.Resampling.BICUBIC))


class Sheet(Brush):
    """Design dimensions in millimetres. t increases from cockpit to tip."""

    WIDTH = 520

    def __init__(self, profile):
        self.profile = profile
        self.length = profile.height
        # The artwork is a temporary raster. Only the standard nose region
        # of coachwork.png is written, with the original atlas resolution.
        super().__init__(Image.new('RGB',(3*self.WIDTH, round(3*self.length))))
        self.joints = profile.joints
        self.marks = []

    def at(self, x, t):
        return .5+x/self.WIDTH, self.profile.distance(t)/self.length

    def fig(self, path, ink, line=None):
        self.path([self.at(x,t) for x,t in path], ink, line/self.length if line else None)

    def dot(self, x, t, w, h, ink):
        self.oval(*self.at(x,t),w/(2*self.WIDTH),h/(2*self.length),ink)

    def text(self, name, t, w, h, ink, face='bold', edge=None, outline=3, x=0, angle=0):
        u,v=abs(cos(angle*pi/180)),abs(sin(angle*pi/180))
        self.marks.append((name,t,x,w*u+h*v,w*v+h*u))
        self.word(name,*self.at(x,t),w/self.WIDTH,h/self.length,face,ink,edge,
                  angle=angle,outline=outline,stretch=True)

    def put(self, fn, t, w, h, *args, x=0, **kwargs):
        self.marks.append((fn.__name__,t,x,w,h))
        fn(self,*self.at(x,t),w/self.WIDTH,h/self.length,*args,**kwargs)

    def sides(self, line, ink, width=None):
        """Specify the two shoulder accents by distance in from the edge."""
        for sign in (-1,1):
            points = [(sign*(self.profile.half(t)-mm),t) for mm,t in line]
            if width is None:
                points += [(sign*self.WIDTH*.5,line[-1][1]),
                           (sign*self.WIDTH*.5,line[0][1])]
            self.fig(points, ink, width)

    def cap(self, points, ink):
        """Paint from the specified curve forward, including the terminal pole."""
        self.fig([(-self.WIDTH*.5,points[0][1])]+points+
                 [(self.WIDTH*.5,points[-1][1]),(self.WIDTH*.5,1),(-self.WIDTH*.5,1)],ink)

    def breaks(self, tint, bolts=True):
        """Exact hardware locations also used when the tiny rods are culled."""
        for t in self.joints:
            self.fig([(-245,t),(245,t)], tint, .86)
            if bolts:
                for s in (-1,1):
                    x = s*(self.profile.half(t)-15)
                    self.dot(x,t-.0031,5,5,'#27282F')
                    self.dot(x,t-.0031,3,3,'#9FA2A7')


def wrap(b, profile, knots, ink):
    """Continue an edge onto @tub in mm down the flank, including the tip."""
    path = [(t,profile.drop(t,mm)) for t,mm in knots]
    b.path([(knots[0][0],0)]+path+[(knots[-1][0],0)], ink)


def draw(b, part, d, c, labels, alternate):
    # A wheel-only export has no geometric fit and never uses this panel.
    if not d.guide.get('nose'):
        return False
    from paint.modern.nosepaint22 import PAINTERS, CHEEKS
    if part == 'nose' and d.id in PAINTERS:
        profile = Profile(d)
        sheet = Sheet(profile)
        PAINTERS[d.id](sheet,d,c)
        profile.transfer(sheet.img,b.img)
        return True
    if part == 'tub' and d.id in CHEEKS:
        # Keep the specialist's side graphics and registrations away from
        # the crown. The per-car cheek only changes the relevant bands.
        from custom import studio
        if not studio(d.year).draw(b,part,d,c,labels,alternate):
            return False
        CHEEKS[d.id](b,Profile(d),d,c)
        return True
    return False


# The centre positions are fractions of the fitted crown. The remaining
# values below are visual estimates in mm, not measured instrumentation.
# Cover = t, width, length, rise, colour. Whips = t, X, rise, rake.
# Probe = t, rise, chord, rake, forward reach, number of pressure taps.
SENSORS = {
    '2024-ferrari-sf-24': ((.162,49,116,14,'base'),[(.164,0,124,11)],(.442,131,19,11,83,1)),
    '2022-alphatauri-at03': ((.208,49,131,17,'base'),[(.208,0,152,8)],(.435,126,21,11,105,1)),
    '2022-red-bull-rb18': ((.279,54,102,13,'base'),[(.285,0,137,9)],(.318,119,23,10,106,1)),
    '2025-racing-bulls-vcarb-02': (None,[(.226,0,159,7)],(.44,132,22,12,103,1)),
    '2026-racing-bulls-vcarb-03': (None,[(.295,0,147,8)],(.445,132,26,14,109,1)),
    '2022-aston-martin-amr22': ((.254,65,123,14,'base'),[(.296,0,156,11)],(.45,154,21,5,109,2)),
    '2024-aston-martin-amr24': ((.241,59,135,15,'base'),[(.281,0,154,13)],(.447,134,25,11,101,2)),
    '2026-aston-martin-amr26': ((.208,55,129,19,'base'),[(.208,0,159,9)],(.298,117,25,9,83,1)),
    '2022-alpine-a522': ((.193,60,116,14,'white'),[(.188,0,131,8),(.152,111,55,5)],(.468,146,24,16,101,1)),
    '2024-alpine-a524': (None,[(.116,63,151,7)],(.422,141,23,16,117,1)),
    '2026-alpine-a526': ((.251,44,115,14,'second'),[(.197,35,162,9)],(.454,128,26,17,118,1)),
    '2022-alfa-romeo-c42': ((.136,55,121,16,'base'),[(.141,0,145,11)],(.45,134,25,22,113,1)),
    '2023-alfa-romeo-c43': ((.138,59,132,17,'base'),[(.144,0,156,9)],(.435,135,25,19,114,1)),
    '2024-kick-sauber-c44': ((.159,63,131,18,'carbon'),[(.158,0,141,9)],(.439,135,23,19,119,1)),
    '2025-kick-sauber-c45': ((.131,62,117,16,'carbon'),[(.066,0,38,4),(.179,0,167,15)],(.435,114,32,31,137,1)),
    '2022-williams-fw44': ((.235,68,124,13,'carbon'),[(.12,0,131,9),(.232,0,59,3)],(.453,102,19,15,109,1)),
    '2023-williams-fw45': ((.229,46,129,16,'second'),[(.124,0,141,9)],(.417,111,21,16,104,1)),
    '2024-williams-fw46': ((.217,65,136,18,'second'),[(.142,0,127,11)],(.412,127,24,16,105,1)),
    '2026-williams-fw48': ((.233,64,114,16,'carbon'),[(.232,0,145,9)],(.514,113,20,13,121,1)),
    '2022-mclaren-mcl36': ((.139,51,124,13,'base'),[(.141,0,151,7)],(.459,132,22,10,109,1)),
    '2022-mercedes-f1-w13': ((.242,62,144,18,'nose'),[(.244,0,166,10)],(.437,111,32,14,92,1)),
    '2026-mclaren-mcl40': ((.162,49,133,14,'base'),[(.086,0,78,4),(.161,0,161,13)],(.419,103,23,11,121,2)),
    '2022-haas-vf-22': ((.151,50,123,14,'white'),[(.151,0,138,7)],(.463,114,26,10,89,1)),
    '2024-haas-vf-24': ((.124,52,113,18,'white'),[(.124,0,154,9)],(.441,111,27,9,97,1)),
    '2025-haas-vf-25': ((.131,57,122,16,'carbon'),[(.131,0,153,6)],(.416,103,27,9,105,1)),
    '2026-haas-vf-26': ((.183,52,139,17,'carbon'),[(.181,0,149,11)],(.423,106,23,11,101,1)),
    '2023-haas-vf-23': ((.147,52,97,16,'white'),[(.154,0,127,7)],(.459,109,29,9,92,1)),
    '2024-mclaren-mcl38': ((.14,43,122,16,'base'),[(.145,0,158,9)],(.463,137,19,18,119,1)),
    '2024-mercedes-f1-w15': ((.245,63,113,22,'carbon'),[(.252,0,178,9)],(.449,111,24,17,115,1)),
    '2025-mercedes-f1-w16': ((.243,75,139,27,'nose'),[(.249,0,131,12)],(.432,101,25,11,101,1)),
}


def aerials(d,p,row):
    """Fit the fairing, radio aerials and pitot directly to the fitted crown.

    A pressure tube and its collars are separate from the foil-shaped mast.
    The foot follows the surface even where the scuttle starts to descend.
    """
    from foreflow import surface_height
    from surface import arc

    root=row[0][0]
    scale=d.tip[0]-root
    def level(x,y):
        return surface_height(d,x,y,top=True)

    def skin(rings,paint):
        p.grid(paint,rings,wrap=True,tile=(1,2))
        p.poly(paint,rings[0][:-1],flip=True)
        p.poly(paint,rings[-1][:-1])

    if d.lod==2:
        return
    fairing,whips,probe=SENSORS[d.id]
    if fairing:
        t,width,chord,rise,tone=fairing
        y=root+scale*t
        profiles=[]
        layers=[(-.26,.993),(.07,1.),(.49,.935),(.848,.693),(.99,.401)]
        if d.lod:
            layers=layers[::2]
        for u,r in layers:
            band=[]
            for a in arc(d.level(16,10,6)):
                x=.0005*width*r*cos(a)*(.92+.08*sin(a))
                yy=y+.0005*chord*(r*sin(a)+.11*u)
                band.append((x,yy,level(x,yy)+.001*u*rise))
            profiles.append(band)
        skin(profiles,tone)

    for t,offset,rise,rake in whips:
        y=root+scale*t
        x=offset*.001
        z=level(x,y)
        length=.001*rise
        steps=d.level(10,6,4)
        foot=.017
        if fairing and abs(x)<.00033*fairing[1] and abs(t-fairing[0])*scale<.00028*fairing[2]:
            foot+=fairing[3]*.001
        p.rod('black',(x,y,z-.004),(x,y,z+foot),.011,.007,steps=steps)
        p.rod('raw',(x,y,z+foot-.003),(x,y-.001*rake,z+length),.0025,.0011,steps=steps)
        if not d.lod:
            p.rod('graphite',(x,y,z+foot-.005),(x,y,z+foot+.003),.008,.005,steps=10)
            p.rod('rubber',(x,y-.001*rake,z+length-.003),
                  (x,y-.001*rake,z+length+.002),.0014,steps=6)
    if not probe:
        return
    t,rise,chord,rake,reach,ports=probe
    y=root+scale*t
    z=level(0.,y)
    pitch=.001*rake
    height=.001*rise
    layers=[(-.061,15,1.08),(.024,13,.997),(.148,7.4,.777),(.692,4.6,.544),(.97,4,.382)]
    if d.lod:
        layers=layers[::2]
    rings=[]
    for u,girth,factor in layers:
        band=[]
        for a in arc(d.level(14,8,6)):
            x=girth*.001*cos(a)*(.79+.21*sin(a))
            yy=y-pitch*u+.0005*chord*factor*(sin(a)+.165)
            band.append((x,yy,level(x,yy)*(1-u)+z*u+height*u))
        rings.append(band)
    brushed=d.id in ('2022-alfa-romeo-c42','2025-kick-sauber-c45',
                      '2022-aston-martin-amr22','2024-aston-martin-amr24')
    skin(rings,'brushed' if brushed else 'weave')
    for j in range(ports):
        double=d.id=='2022-aston-martin-amr22'
        high=z+height-.005-j*(.041 if double else .029)
        centre=y-(high-z)*pitch/height
        front=centre+reach*.001-j*.014
        def point(w):
            slope=(.065+j*.114) if double else 0
            return (0.,w,high-slope*(w-centre))
        p.rod('brushed' if brushed else 'graphite',point(centre-.007),point(centre+.022),
              .005,.0032,steps=d.level(10,7,5))
        p.rod('steel',point(centre+.02),point(front),.0026,.00185,steps=7)
        if not d.lod:
            p.rod('brushed',point(front-.018),point(front+.001),.0023,.0021,steps=8)
            p.rod('shadow',point(front+.0004),point(front+.0012),.00135,steps=6)
