"""Shared drawing primitives for the 2011–26 panels. All coordinates are local to the UV."""
from math import cos, sin, tau

from livery import blend, pin


PAPER = '#F9FAF9'
CARBON = '#101217'


def wash(b, stops, horizontal=False):
    """Piecewise colour ramp. Flip the ramp along with the panel on the other flank."""
    last = (b.w if horizontal else b.h) - 1
    k = 1
    for i in range(last + 1):
        t = i / last
        while k < len(stops) - 1 and t > stops[k][0]:
            k += 1
        a, c = stops[k-1]
        z, e = stops[k]
        tint = blend(c, e, min(1., max(0., (t-a)/(z-a))))
        if horizontal:
            x = last-i if b.left else i
            b.d.line((x, 0, x, b.h-1), fill=tint)
        else:
            b.d.line((0, i, b.w-1, i), fill=tint)


def arc(start, ctrl1, ctrl2, end, steps=32):
    """Cubic segment through two end points, with the supplied tangent handles."""
    result = []
    for i in range(steps + 1):
        t = i / steps
        u = 1.-t
        result.append(tuple(a*u**3 + 3*c*u*u*t + 3*d*t*t*u + z*t**3
                            for a,c,d,z in zip(start,ctrl1,ctrl2,end)))
    return result


def icon(b, x, y, w, h, shapes, color, upright=True):
    """Scale independent, hand-drawn silhouettes. Keep lettering upright on either side."""
    if upright and b.left:
        w = -w
    for polygon in shapes:
        b.path([(x + w*(u-.5), y + h*(v-.5)) for u,v in polygon], color)


def row(b, labels, x0, x1, y, height, ink=PAPER, face='bold', gutter=.12):
    """Compact series of secondary names, sized to individual word length."""
    names = labels.split('|')
    weights = [max(3.5, len(name)) for name in names]
    k = (x1-x0) / sum(weights)
    for name, weight in zip(names, weights):
        w = weight*k
        b.word(name, x0+w/2, y, w*(1-gutter), height, face, ink)
        x0 += w


def panel_seams(b, rows=(.254, .71)):
    """Painted parting lines and paired quarter-turn fasteners about the centreline."""
    for v in rows:
        tone = blend(b.sample(.5,v), '#090C12', .42)
        b.rect(.008,v,.992,v+.0011,tone)
        for x in (.094,.906):
            b.oval(x,v-.009,.009,.0018,'#393A3D')
            b.oval(x,v-.009,.005,.001,'#BCBDC3')


def compass(b, x, y, h, ink=PAPER, interior=CARBON, arms=8):
    r = h*.5
    rx = r/b.aspect
    for i in range(arms):
        a = i*tau/arms
        t = 1. if i%2 == 0 else .78
        b.path([(x+rx*f*cos(a+off),y+r*f*sin(a+off)) for f,off in
                ((.27,-.55),(t,0),(.27,.55))],ink)
    b.oval(x,y,rx*.62,r*.62,ink)
    b.oval(x,y,rx*.53,r*.53,interior)
    b.word('M',x,y,rx*.73,h*.29,'serif',ink)


def msc(b, x, y, w, h, color=PAPER, field=CARBON):
    direction = -1 if b.left else 1
    r = min(.24*w, h/b.aspect*1.14)
    compass(b,x-direction*(w-r)/2,y,r*b.aspect,color,field)
    b.word('MSC',x+direction*(r+.02*w)/2,y,w-r-.035*w,h,'serif',color,stretch=True)


def alpine(b, x, y, w, h, color=PAPER, upright=True):
    icon(b,x,y,w,h,(
        ((.03,.96),(.48,.02),(.66,.02),(.25,.96)),
        ((.47,.12),(.63,.02),(.83,.96),(.65,.96)),
        ((0,.62),(.77,.55),(1,.24),(.89,.7),(.17,.79)),
    ),color,upright)


def bwt(b, x, y, w, h, face='#112C65', border=PAPER, angle=0):
    b.word('BWT',x,y,w,h,'black',face,border,angle=angle,outline=8,stretch=True)


def eni(b, x, y, w, h, ink):
    """Small word and six angular legs under a long, pennant-like silhouette."""
    direction = -1 if b.left else 1
    b.word('eni',x-direction*.265*w,y+.039*h,.46*w,.798*h,'regular',ink,stretch=True)
    shapes = [
        ((.06,.22),(.19,.12),(.15,.03),(.31,.1),(.4,.055),(.359,.319),(.77,.311),
         (.9,.373),(.884,.56),(.724,.612),(.29,.592),(.204,.53),(.213,.308),(.067,.305)),
        ((.647,.36),(.815,.24),(.976,.185),(.999,.106),(.919,.322),(.797,.407)),
        ((.22,.224),(.103,.118),(.022,.082),(.012,.012),(.136,.04)),
    ]
    for j in range(6):
        u = .251+.115*j
        dx = -.08 if j<3 else .059
        shapes.append(((u,.46),(u+.076,.467),(u+dx+.072,.812),
                       (u+dx+.044,.959),(u+dx-.034,.959),(u+dx,.83)))
    icon(b,x+direction*.251*w,y,.49*w,h,shapes,ink)


def supplier(b, x, y, w, h, ink=PAPER):
    b.word('PIRELLI',x,y+h*.102,w,h*.757,'narrow',ink,stretch=True)
    b.rect(x-.47*w,y-.47*h,x+.472*w,y-.334*h,ink)


def arrow(b, x, y, w, h, ink):
    """Thin curved stroke used beside McLaren and sponsor lettering."""
    upper=arc((0,.73),(.32,.33),(.775,.027),(.943,.16),15)
    lower=arc((.943,.16),(1,.282),(.789,.612),(.587,.881),12)
    inner=arc((.587,.881),(.705,.453),(.58,.467),(0,.73),13)
    icon(b,x,y,w,h,(upper+lower+inner,),ink)


def tricolour(b, cx, top, width, height, colours=('#008E53',PAPER,'#E3232E')):
    for k,color in enumerate(colours):
        b.rect(cx+width*(k/3-.5),top,cx+width*((k+1)/3-.5),top+height,color)


def wings(b, x, y, w, h, field='#082C27', stroke=PAPER):
    """Radiating vanes, dark name strip and lower scallops on a wing-shaped badge."""
    for side in (-1,1):
        a = side*w/2
        outline = [(x+a*u,y+h*v) for u,v in
                   ((0,-.418),(.156,-.423),(.257,-.35),(.957,-.35),(.828,-.041),
                    (.382,.209),(.205,.492),(0,.39))]
        b.path(outline,stroke)
        for i in range(1,10):
            pin(b,[(x+a*(.045+.018*i),y+.343*h),
                   (x+a*(.165+.08*i),y-.329*h)],field,.017*h)
        for t in (-.18,-.045,.082):
            pin(b,[(x,y+h*(t+.061)),(x+a*(.694-t*.68),y+h*t)],field,.019*h)
    b.rect(x-.233*w,y-.379*h,x+.233*w,y-.027*h,field)
    b.word('ASTON MARTIN',x,y-.207*h,w*.422,h*.227,'bold',stroke,stretch=True)


def stag(b, x, y, h, ink=PAPER):
    """A small stag silhouette above the whisky label."""
    q = h*.44/b.aspect
    for s in (-1,1):
        pin(b,[(x,y+.133*h),(x+s*q*.83,y-.159*h),(x+s*q*.907,y-.392*h)],ink,.033*h)
        for k in range(3):
            u=.264+.22*k
            v=.17-u*.39
            pin(b,[(x+s*q*u,y+v*h),(x+s*q*(u-.081),y+(v-.186)*h)],ink,.025*h)
        b.path([(x,y+.069*h),(x+s*q*.546,y+.086*h),(x+s*q*.16,y+.214*h)],ink)
    b.path([(x-.21*q,y+.114*h),(x+.222*q,y+.109*h),(x+.07*q,y+.472*h),(x-.067*q,y+.482*h)],ink)


def valvoline(b, x, y, w, h, ink=PAPER, stacked=False):
    """Red/blue split V and either one or two lines of type."""
    red, blue = '#EC2637', '#0099D3'
    direction = -1 if b.left else 1
    a = w*.66 if stacked else w*.207
    cx = x if stacked else x-direction*(w-a)/2
    cy = y-.145*h if stacked else y
    H = h*.676 if stacked else h
    icon(b,cx,cy,a,H,(((0,.023),(.324,.023),(.5,.4),(.676,.023),(1,.023),(.652,.981),(.348,.981)),),ink)
    icon(b,cx,cy,a,H,(((.042,.059),(.301,.059),(.638,.934),(.371,.934)),),red)
    icon(b,cx,cy,a,H,(((.512,.47),(.694,.059),(.958,.059),(.66,.917)),),blue)
    if stacked:
        b.word('Valvoline',x,y+h*.347,w,h*.221,'black',ink,stretch=True)
    else:
        b.word('Valvoline',x+direction*.108*w,y+.011*h,.763*w,.799*h,'black',ink,stretch=True)


def haas(b, x, y, w, h, ink, slope=0):
    """Four swept stencil letters with a long lead-in to the first crossbar."""
    h_color = [
        ((.061,1),(.12,1),(.12,0),(.061,0)),
        ((.162,1),(.221,1),(.221,0),(.162,0)),
        ((-.067,.475),(.193,.475),(.193,.644),(-.067,.644)),
        ((.661,0),(.882,0),(.871,.2),(.714,.2),(.708,.417),(.847,.417),
         (.866,.502),(.854,.906),(.819,1),(.632,1),(.642,.816),
         (.803,.816),(.807,.599),(.664,.599),(.643,.502)),
    ]
    for left in (.218,.426):
        h_color.extend([
            ((left,1),(left+.1,.008),(left+.142,.008),(left+.055,1)),
            ((left+.136,.008),(left+.2,1),(left+.139,1),(left+.116,.249)),
            ((left+.081,.555),(left+.167,.555),(left+.18,.695),(left+.064,.695)),
        ])
    shapes = [[(.08+.917*u+.113*(1-v),.5+(v-.5)*(1-abs(slope))+slope*(.44-u))
               for u,v in letter] for letter in h_color]
    # The logo always reads left to right, the pitch follows each flank.
    if b.left and slope:
        shapes = [[(u,v-2*slope*(.45-u)) for u,v in letter] for letter in shapes]
    icon(b,x,y,w,h,shapes,ink)


def usa(b, x, y, w, h):
    b.rect(x-w/2,y-h/2,x+w/2,y+h/2,PAPER)
    for k in range(7):
        a=y-h*.5+h*k*2/13
        b.rect(x-w/2,a,x+w/2,a+h/13,'#B42135')
    left=x-w/2
    b.rect(left,y-h/2,left+w*.402,y+h*.0385,'#132D5D')
    for j in range(9):
        for i in range(6-j%2):
            b.oval(left+w*(.034+.066*i+.033*(j%2)),y-h*(.466-.0576*j),w*.012,h*.018,PAPER)


def playngo(b, x, y, w, h):
    direction=-1 if b.left else 1
    icon(b,x,y,w,h,(((.033,.168),(.969,.168),(.945,.814),(.008,.814)),),'#087BBA')
    b.word("PLAY'N",x-direction*w*.162,y,w*.508,h*.502,'fast',PAPER,stretch=True)
    b.word('GO',x+direction*w*.231,y,w*.442,h*.96,'fast','#ED2620','#500B14',outline=7,stretch=True)


def ic(b, x, y, w, h, ink, legend=False):
    """IC Markets monogram with its staircase of rising bars."""
    direction=-1 if b.left else 1
    mid=y-(h*.13 if legend else 0)
    ht=h*(.573 if legend else .906)
    icon(b,x-direction*w*.213,mid,w*.383,ht,(
        ((.00,.829),(.093,.717),(.125,.988),(.001,.988)),
        ((.165,.171),(.383,.171),(.39,.568),(.19,.729)),
        ((.422,.573),(.67,.386),(.679,.977),(.433,.977)),
        ((.699,.008),(.96,.008),(.972,.203),(.705,.388)),
    ),ink)
    b.word('IC',x+direction*w*.181,mid,.465*w,ht,'black',ink,stretch=True)
    if legend:
        b.word('Your Trading Edge',x,y+h*.343,w*.936,h*.203,'regular',ink,stretch=True)


def mastercard(b, x, y, w, h):
    """Two overlapping red and amber discs, with an orange central lens."""
    rx = w*.312
    ry = h*.499
    dx = w*.175
    red = '#EB1420'
    amber = '#FFB21A'
    if b.left:
        red,amber = amber,red
    b.oval(x-dx,y,rx,ry,red)
    b.oval(x+dx,y,rx,ry,amber)
    pts=[]
    for s in (-1,1):
        for j in range(25):
            v=(j-12)/12*s*(1-(dx/rx)**2)**.5
            pts.append((x+s*(rx*(1-v*v)**.5-dx),y+v*ry))
    b.path(pts,'#F56415')


def okx(b, x, y, w, h, color):
    """Three rows of square cells. Characters have a one-cell margin between them."""
    for j,line in enumerate(('111 101 101','101 110 010','111 101 101')):
        for i,k in enumerate(line):
            if k=='0' or k==' ':
                continue
            u=(10-i if b.left else i)
            a=x+w*(u/11-.5)
            v=y+h*(j/3-.5)
            b.rect(a,v,a+w*.088,v+h*.325,color)


def spark(b, x, y, w, h):
    """Four connected caustic curves. Blend the spectrum around their tips."""
    colors=('#3081F6','#E3545C','#FFCA3A','#31B478','#3081F6')
    for j in range(4):
        prev=None
        for k in range(33):
            t=k/32
            a=(j+t)*tau/4
            point=(x+w*.5*cos(a)**3,y+h*.5*sin(a)**3)
            if prev:
                b.path([(x,y),prev,point],blend(colors[j],colors[j+1],t))
            prev=point


def dropbox(b, x, y, w, h, ink):
    s=-1 if b.left else 1
    cx=x-s*.366*w
    for i,j in ((-1,-1),(1,-1),(-1,1),(1,1),(0,3)):
        u,v=cx+i*.054*w,y+j*.184*h-.128*h
        b.path([(u-.053*w,v),(u,v-h*.159),(u+.053*w,v),(u,v+h*.159)],ink)
    b.word('Dropbox',x+s*.141*w,y,w*.691,h*.621,'bold',ink,stretch=True)


def cisco(b, x, y, w, h, ink):
    b.word('C I S C O',x,y+.243*h,w*.978,h*.334,'bold',ink,stretch=True)
    for i,height in enumerate((.17,.235,.45,.264,.17,.248,.466,.238,.15)):
        u=x+(i-4)*w*.112
        b.rect(u-w*.021,y-h*(.23+height*.5),u+w*.021,y+h*(height*.5-.23),ink)


def dell(b, x, y, w, h, ink):
    b.word('DELL',x,y-.128*h,w,h*.639,'bold',ink,stretch=True)
    b.word('Technologies',x,y+.329*h,w*.928,h*.197,'regular',ink,stretch=True)


def workday(b, x, y, w, h, ink, band):
    b.word('workday',x,y+h*.172,w,h*.552,'regular',ink,stretch=True)
    pin(b,arc((x-.306*w,y-h*.122),(x-.225*w,y-.578*h),(x+.219*w,y-h*.578*h),
              (x+.302*w,y-.122*h)),band,.043*h)


class Spray:
    """Soft-mask paint layers evaluated on the target UV grid. Coordinates are normalized."""
    def __init__(self, brush, base):
        import numpy as np
        from livery import rgb
        self.brush=brush
        self.x=np.linspace(0,1,brush.w,dtype=np.float32)[None,:]
        self.y=np.linspace(0,1,brush.h,dtype=np.float32)[:,None]
        self.field=np.empty((brush.h,brush.w,3),dtype=np.float32)
        self.field[:]=rgb(base)

    @staticmethod
    def transition(a,b,t):
        """Hermite transition, also supports a descending or curved interval."""
        u=((t-a)/(b-a)).clip(0,1)
        return u*u*(3-2*u)

    def airbrush(self, tint, mask):
        import numpy as np
        from livery import rgb
        layer=np.asarray(rgb(tint),dtype=np.float32)
        self.field+=(layer-self.field)*mask[...,None]

    def finish(self):
        from PIL import Image
        result=self.field.clip(0,255).astype('uint8')
        if self.brush.left:
            result=result[:,::-1]
        self.brush.img.paste(Image.fromarray(result))
