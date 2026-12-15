"""Hand-drawn paint details common to several 1996–2009 race cars.

All coordinates are panel local. Photo data is never read by the painters.
"""
from math import cos, sin, pi

from livery import blend, contrast, pin

WHITE = '#FAF9F6'
BLACK = '#101117'
RED = '#D82231'
BLUE = '#17377C'
YELLOW = '#FFCE18'

PANELS = frozenset(('pod', 'deck', 'tub', 'nose', 'cover', 'coverTop', 'fin',
                    'cockpit', 'sill', 'frontWing', 'frontEnd', 'rearEnd',
                    'rearWing', 'flap', 'flapRear', 'rearLogo'))


def paint(artists, b, part, d, colors, labels, alternate=False):
    """Claim the entire painted surface, including intentionally blank panels."""
    if d.id not in artists:
        return False
    if part == 'frontFlap':
        return bool(artists[d.id](b, part, d, colors, labels, alternate))
    if part not in PANELS:
        return False
    artists[d.id](b, part, d, colors, labels, alternate)
    return True


def letter(b, text, x, y, w, h, face='bold', color=None, edge=None, angle=0, outline=3):
    b.word(text, x, y, w, h, face, color, edge, angle, outline, stretch=True)


def circle(b, x, y, radius, color):
    b.oval(x, y, radius / b.aspect, radius, color)


def side(b, x, dx):
    """Local offset for symbols or word groups whose order must remain readable."""
    return x - dx if b.left else x + dx


def curve(a, u, v, b, steps=20):
    """Cubic Bezier through two end points and two control points."""
    def sample(t):
        k = 1 - t
        return tuple(k**3*a[j] + 3*k*k*t*u[j] + 3*k*t*t*v[j] + t**3*b[j] for j in (0, 1))
    return [sample(i / steps) for i in range(steps + 1)]


def path(b, points, color, line=None):
    """Each point after the first is either a line end or a cubic control triple."""
    coords = [points[0]]
    for target in points[1:]:
        if len(target) == 2:
            coords.append(target)
        else:
            coords.extend(curve(coords[-1], *target)[1:])
    b.path(coords, color, line)


def gradient(b, start, end, a=0, z=1, vertical=True):
    n = max(1, round((z-a)*(b.h if vertical else b.w)))
    for i in range(n):
        low, high = a+(z-a)*i/n, a+(z-a)*(i+1)/n
        b.rect(*((0, low, 1, high) if vertical else (low, 0, high, 1)),
               blend(start, end, i/max(1,n-1)))


def bib(b, d, x=.5, y=.69, w=.42, h=.25, face='fast', color=None, edge=None):
    letter(b, d.number, x, y, w if len(d.number)>1 else w*.65, h,
           face, color or contrast(b.sample(x, y)), edge, outline=5)


def panel_text(b, label, bg, ink, face='bold', w=.8, h=.54, y=.49, x=.5):
    b.clear(bg)
    letter(b, label, x, y, w, h, face, ink)


def stack(b, rows, x=.5):
    """Vertically arranged nose or wing inscriptions."""
    for text, y, w, h, face, color, *args in rows:
        letter(b, text, x, y, w, h, face, color, *args)


def goodyear(b, x, y, w, h, ink=WHITE):
    letter(b, 'GOOD', side(b,x,-.277*w), y, w*.445, h, 'fast', ink)
    letter(b, 'YEAR', side(b,x,.284*w), y, w*.432, h, 'fast', ink)
    # Winged separator
    for i in range(3):
        b.path([(side(b,x,.047*w), y+h*(-.69+i*.24)),
                (side(b,x,-.03*w), y+h*(-.48+i*.21)),
                (side(b,x,-.021*w), y+h*(-.27+i*.21))], ink)
    pin(b, [(side(b,x,-.011*w),y-h*.12),(side(b,x,.009*w),y+h*.42),
            (side(b,x,-.034*w),y+h*.5)], ink, .12*h)


def bridgestone(b, x, y, w, h, ink=BLACK, edge=None):
    # Full logotype on long strips. The square symbol stands alone on the nose.
    if w*b.aspect > 3.5*h:
        letter(b, 'RIDGESTONE', side(b,x,.057*w), y, .886*w, .916*h, 'fast', ink, edge, outline=3)
        x, w = side(b,x,-.445*w), .112*w
    letter(b, 'B', x, y, w, h, 'fast', ink, edge, outline=6)
    b.path([(side(b,x,-.453*w),y-h*.476), (side(b,x,+.064*w),y-h*.476),
            (side(b,x,-.512*w),y+h*.061)], '#E52B29')


def container(b, x, y, w, h, bg, edge=None, thickness=.022):
    b.rect(x-w/2, y-h/2, x+w/2, y+h/2, edge or bg)
    if edge:
        b.rect(x-w/2+thickness/b.aspect, y-h/2+thickness,
               x+w/2-thickness/b.aspect, y+h/2-thickness, bg)


def shell(b, x, y, w, h, border=WHITE):
    """Scalloped fan drawn with radial grooves and a flat, pinched base."""
    red, yellow = '#D02020', '#FFD31C'
    def p(i, j, s=1):
        return x+i*w*s, y+j*h*s
    for s, color in ((1.052,border), (1,red), (.88,yellow)):
        if not color:
            continue
        shoulder = [p(-.494*cos(a*pi/38), .005-.505*sin(a*pi/38),s) for a in range(39)]
        b.path(shoulder+[p(.389,.254,s),p(.322,.29,s),p(.298,.447,s),p(.084,.447,s),
                         p(0,.485,s),p(-.084,.447,s),p(-.298,.447,s),p(-.322,.29,s),p(-.389,.254,s)],color)
    for i in range(-3,4):
        a = i*.377
        b.path([p(i*.061,.345-abs(i)*.041),p(.447*sin(a-.059),.017-.478*cos(a-.059)),
                p(.447*sin(a+.059),.017-.478*cos(a+.059))],red)


def roof(b, x, y, w, h, red=RED, white=WHITE):
    """Peaked rectangle, for the period red-and-white racing colours."""
    container(b,x,y,w,h,white)
    b.path([(x-w*.459,y-h*.428),(x+w*.459,y-h*.428),(x+w*.459,y+h*.41),
            (x,y+h*.058),(x-w*.459,y+h*.41)],red)


def packet(b, x, y, w, h, red=RED):
    b.rect(x-w/2,y-h/2,x+w/2,y+h/2,WHITE)
    roof(b,x,y-.285*h,w*.974,h*.425,red)
    letter(b,'Marlboro',x,y+.193*h,w*.936,h*.44,'serif',BLACK)


def horse(b, x, y, w, h, ink=BLACK, reverse=False):
    """Small rearing silhouette, with separated front legs and flowing tail."""
    def p(i,j):
        return (x + (-1 if reverse else 1)*w*i, y+h*j)
    def fill(rows):
        b.path([p(*r) for r in rows],ink)
    fill([(-.32,-.365),(-.21,-.37),(-.225,-.474),(-.134,-.398),(-.068,-.421),
          (.056,-.347),(.09,-.25),(.101,-.12),(.247,.013),(.327,.153),
          (.271,.272),(.166,.299),(.034,.256),(-.025,.146),(-.127,.074),
          (-.234,.053),(-.302,-.039),(-.257,-.169),(-.206,-.229),(-.307,-.217),
          (-.409,-.15),(-.451,-.175),(-.446,-.235)])
    for i in range(5):
        fill([(-.145+i*.062,-.408+i*.054),(.016+i*.043,-.446+i*.055),
              (-.015+i*.039,-.363+i*.052)])
    for k in (0,1):
        fill([(-.194,-.082),(-.39,-.051+k*.096),(-.434,.142+k*.066),
              (-.48,.183+k*.068),(-.392,.185+k*.068),(-.336,.04+k*.092),(-.145,.048)])
        fill([(.1,.158),(.107+k*.137,.317),(.005+k*.203,.445),(-.058+k*.203,.482),
              (.056+k*.192,.482),(.212+k*.132,.335),(.24,.215)])
    fill([(.246,.009),(.405,-.062),(.453,-.193),(.468,-.036),(.403,.059),
          (.469,.20),(.45,.27),(.361,.127),(.357,.053),(.255,.132)])


def scuderia(b, x, y, w, h, edge=BLACK):
    """Gold race shield with national tricolour and small initials."""
    def p(i,j,s):
        return x+i*w*s, y+j*h*s
    for s,color in ((1.04,edge),(.96,'#FFCF1A')):
        b.path([p(i,j,s) for i,j in [(-.451,-.454),(0,-.498),(.451,-.454),(.433,-.051),
                 (.37,.126),(.225,.318),(0,.50),(-.225,.318),(-.37,.126),(-.433,-.051)]],color)
    for j,color in enumerate(('#16723B',WHITE,RED)):
        b.rect(side(b,x,(-.41+.273*j)*w),y-h*.418,
               side(b,x,(-.14+.273*j)*w),y-h*.334,color)
    horse(b,x,y-h*.045,w*.72,h*.601,reverse=b.left)
    for sign, char in ((-1,'S'),(1,'F')):
        letter(b,char,side(b,x,w*sign*.115),y+.276*h,w*.14,h*.094,'serif',BLACK)


def fiat(b,x,y,w,h):
    for i,ch in enumerate('FIAT'):
        u=side(b,x,w*(i-1.5)*.242)
        container(b,u,y,w*.241,h,BLUE,WHITE,.046*h)
        letter(b,ch,u,y,w*.155,h*.674,'fast',WHITE)


def diamond(b, x, y, w, h, ink=WHITE, interior=None):
    b.path([(x-w*.5,y), (x,y-h*.5),(x+w*.5,y),(x,y+h*.5)],ink)
    if interior:
        b.path([(x-w*.239,y), (x,y-h*.327),(x+w*.239,y),(x,y+h*.327)],interior)


def renault(b, x, y, w, h, ink=WHITE, shade='#777B80'):
    diamond(b,x,y,w,h,ink,b.sample(x,y))
    b.path([(x-w*.5,y),(x,y-h*.5),(x-.235*w,y),(x,y+.326*h)],shade)
    b.path([(x+w*.5,y),(x,y+h*.5),(x+.235*w,y),(x,y-.326*h)],shade)


def mild(b, x, y, w, h, bg='#163059', fg=WHITE, split=False, slope=0):
    if not split:
        letter(b,'MILD SEVEN',x,y,w,h,'serif',fg,bg,slope,8)
    else:
        letter(b,'MILD',x,y-.255*h,w*.78,h*.446,'serif',fg,bg,slope,8)
        letter(b,'SEVEN',x,y+.253*h,w,h*.449,'serif',fg,bg,slope,8)


def marconi(b,x,y,w,h,ink=WHITE,edge=None):
    """The B200/B201 signature has an independent, three-stroke capital.

    The curved M is drawn in reading order. Its slanted underline terminates
    flush with the i. The darker edging is only present on the earlier car.
    """
    def at(i,j):
        return (side(b,x,w*(i-.5)),y+h*(j-.5))
    for shade,scale in ((edge,.154),(ink,.084)):
        if not shade:
            continue
        path(b,[at(.033,.326),(at(.081,.182),at(.206,-.049),at(.256,.066)),
                (at(.309,.206),at(.083,.549),at(.003,.901)),
                (at(.091,.564),at(.263,.176),at(.328,.146)),
                (at(.361,.128),at(.291,.354),at(.17,.759)),
                (at(.292,.491),at(.339,.36),at(.368,.343)),
                (at(.393,.329),at(.216,.954),at(.323,.752))],shade,h*scale)
        path(b,[at(.018,.902),at(.986,.921)],shade,h*scale)
    letter(b,'arconi',side(b,x,.176*w),y+.078*h,.625*w,.487*h,'narrow',
           ink,edge,outline=8)


def total(b,x,y,w,h,ink=WHITE,bg=RED):
    container(b,x,y,w,h,bg)
    letter(b,'TOTAL',x,y,w*.901,h*.638,'fast',ink)


def mobil(b,x,y,w,h,ink=BLUE,edge=None):
    letter(b,'M',side(b,x,-.362*w),y,w*.267,h,'black',ink,edge)
    letter(b,'o',side(b,x,-.163*w),y+.119*h,w*.166,h*.756,'black','#D61E2E',edge)
    letter(b,'bil',side(b,x,.076*w),y,w*.281,h,'black',ink,edge)
    container(b,side(b,x,.369*w),y,.245*w,h*1.028,BLACK,edge,h*.02)
    letter(b,'1',side(b,x,.362*w),y,.103*w,h*.81,'black',WHITE)


def bull(b, x, y, w, h, fill='#E31E38', edge=WHITE, facing=1, outline=.028):
    """Leaping animal in a long, low profile. Coordinates scale to each panel."""
    def at(a, k):
        return x + (a-.5)*w*facing, y+(k-.5)*h
    silhouette=[
        (.126,.05),(.131,.128),(.09,.16),(.128,.206),(.241,.147),
        (.36,.12),(.451,.16),(.564,.139),(.633,.063),(.72,.058),
        (.825,.106),(.859,.202),(.894,.293),(.949,.277),(.928,.352),
        (.86,.372),(.9,.509),(.973,.566),(.958,.649),(.916,.655),
        (.863,.573),(.815,.55),(.851,.623),(.799,.602),(.739,.512),
        (.696,.604),(.621,.572),(.603,.627),(.721,.716),(.797,.817),
        (.845,.846),(.846,.919),(.775,.897),(.644,.806),(.507,.644),
        (.471,.696),(.524,.735),(.545,.682),(.577,.746),(.538,.812),
        (.435,.774),(.39,.691),(.445,.567),(.317,.549),(.272,.625),
        (.184,.592),(.126,.781),(.042,.916),(.017,.865),(.045,.788),
        (.089,.738),(.145,.492),(.232,.45),(.206,.374),(.143,.402),
        (.082,.493),(.019,.507),(.038,.445),(.105,.406),(.207,.271),
        (.138,.277),(.056,.25),(.033,.163),(.09,.087)]
    pts=[at(i,j) for i,j in silhouette]
    b.path(pts,fill)
    if edge:
        pin(b,pts+[pts[0]],edge,outline*h)
        pin(b,[at(.339,.338),at(.299,.417),at(.273,.537)],edge,.013*h)
        pin(b,[at(.612,.38),at(.64,.484),at(.686,.539)],edge,.012*h)
        pin(b,[at(.827,.412),at(.873,.447)],edge,.016*h)


def bulls(b,x,y,w,h):
    b.oval(x,y,w*.201,h*.485,'#FFCE29')
    for s in (-1,1):
        bull(b,x+s*w*.244,y+h*.008,w*.496,h*.809,facing=-s,outline=.018)


def petronas(b,x,y,w,h,ink=BLACK,logo=True):
    if logo:
        u=side(b,x,-.413*w)
        b.path([(u-w*.058,y-h*.13),(u+w*.054,y-h*.666),
                (u+w*.07,y+h*.206),(u-w*.03,y+h*.218)],'#009A99')
        b.oval(u,y+h*.227,w*.075,h*.495,'#009A99')
        b.oval(u,y+h*.23,w*.046,h*.287,WHITE)
        b.oval(u,y+h*.23,w*.032,h*.206,'#009A99')
    letter(b,'PETRONAS',side(b,x,w*.08) if logo else x,y,
           w*(.813 if logo else 1),h,'black',ink,WHITE,outline=4)


def rothmans(b, x, y, w, h):
    gold='#AC8750'
    b.oval(x,y,w*.5,h*.411,gold)
    b.oval(x,y,w*.467,h*.367,WHITE)
    b.oval(x,y,w*.447,h*.347,'#14225C')
    letter(b,'Rothmans',x,y-h*.044,w*.713,h*.291,'elegant',WHITE)
    b.oval(x,y+h*.208,w*.186,h*.086,RED)
    letter(b,'RACING',x,y+h*.208,w*.233,h*.073,'serif',WHITE)
    b.oval(x,y-h*.351,w*.089,h*.15,gold)
    diamond(b,x,y-h*.355,w*.099,h*.174,'#AE1523')


def elf(b,x,y,w,h,ink=WHITE,icon=True):
    if icon:
        u=side(b,x,.335*w)
        b.path([(u-.124*w,y-h*.353),(u,y-h*.521),(u+.123*w,y-h*.353),
                (u+.123*w,y+h*.326),(u,y+h*.464),(u-.124*w,y+h*.326)],WHITE)
        b.rect(side(b,u,-.101*w),y-.26*h,side(b,u,.001*w),y+.331*h,'#058BC2')
        b.rect(u,y-.287*h,side(b,u,.102*w),y+.327*h,RED)
    letter(b,'elf',side(b,x,-.155*w) if icon else x,y,w*(.619 if icon else 1),h,'black',ink)


def gallic(b, x, y, w, h, ink=WHITE, gold='#D3AD48'):
    """The winged Gallic helmet on Ligier and Prost cowls."""
    def shape(nodes):
        b.path([(x+(i-.5)*w,y+(j-.5)*h) for i,j in nodes],ink)
    shape([(.154,.611),(.264,.469),(.393,.416),(.609,.414),(.778,.491),
           (.899,.611),(.967,.719),(.767,.672),(.634,.594),(.464,.557),
           (.314,.588),(.22,.656)])
    shape([(.125,.683),(.344,.641),(.573,.626),(.784,.721),(.931,.784),
           (.894,.877),(.671,.778),(.461,.727),(.251,.748),(.121,.781)])
    shape([(.326,.784),(.435,.769),(.355,.956),(.235,.964)])
    shape([(.551,.792),(.666,.831),(.739,.979),(.644,.981)])
    # Two distinct feathers on each side, separated by the blue of the cowl.
    shape([(.097,.559),(.014,.444),(.005,.183),(.144,.317),(.216,.476)])
    shape([(.218,.426),(.127,.219),(.062,.074),(.272,.127),(.455,.355),(.287,.385)])
    shape([(.6,.349),(.606,.183),(.857,.015),(.791,.217),(.703,.391)])
    shape([(.776,.419),(.901,.206),(.984,.158),(.949,.431),(.898,.584)])
    diamond(b,x+.031*w,y-.147*h,.127*w,.155*h,ink)
    b.oval(x-.424*w,y+.303*h,w*.065,h*.071,gold)


def power_horse(b,x,y,w,h,ink=WHITE,small=False):
    for i,word in enumerate(('POWER','HORSE')):
        letter(b,word,x,y+h*(-.284+i*.431),w,.372*h,'black',ink)
    if small:
        letter(b,'ENERGY DRINK',x,y+h*.437,w,.127*h,'regular',ink)


def mastercard(b,x,y,w,h):
    for s,colour in ((-1,'#C02021'),(1,'#F1A325')):
        u = side(b,x,w*.207*s)
        b.oval(u,y,w*.292,h*.499,'#671917')
        b.oval(u,y,w*.277,h*.471,colour)
    for i in range(-3,4):
        width = .075-.006*i*i
        b.rect(x-w*width,y+h*(i*.087-.021),x+w*width,y+h*(i*.087+.019),'#C02021')
    letter(b,'MasterCard',x,y,w*.928,h*.301,'italic',WHITE,'#251A1B',outline=5)


def zepter(b,x,y,w,h,ink=BLUE):
    letter(b,'zepter',x,y-.069*h,w,.843*h,'thin',ink)
    letter(b,'INTERNATIONAL',side(b,x,.237*w),y+.305*h,w*.465,h*.15,'bold',ink)


def hexagon(b,x,y,w,h,colour='#BD192E'):
    """Paired triangles in the white diagonal field of the hexagon."""
    b.path([(x-.5*w,y),(x-.25*w,y-.5*h),(x+.25*w,y-.5*h),
            (x+.5*w,y),(x+.25*w,y+.5*h),(x-.25*w,y+.5*h)],WHITE)
    for sign in (-1,1):
        b.path([(x+.25*w*sign,y-.5*h),(x+.5*w*sign,y),
                (x+.25*w*sign,y+.5*h)],colour)
        b.path([(x-.25*w,y+.5*h*sign),(x+.25*w,y+.5*h*sign),(x,y)],colour)


def hsbc(b,x,y,w,h,ink=BLACK,icon=True):
    if icon:
        hexagon(b,side(b,x,-.389*w),y,.236*w,h*1.04)
    letter(b,'HSBC',side(b,x,.124*w) if icon else x,y,
           w*(.745 if icon else 1),h,'serif',ink)


def bic(b,x,y,w,h):
    """Ink drop mascot and lozenge."""
    u=side(b,x,.092*w)
    for k,color in ((1,WHITE),(.917,BLACK),(.838,'#FFB52A')):
        b.path([(u+k*w*i,y+k*h*j) for i,j in ((-.37,-.21),(-.28,-.483),(.371,-.483),
                (.411,-.346),(.35,.217),(.293,.475),(-.383,.475),(-.424,.347))],color)
    letter(b,'BIC',u,y,w*.608,h*.537,'fast',BLACK)
    t = side(b,x,-.418*w)
    b.oval(t,y-h*.28,w*.061,h*.185,WHITE)
    b.oval(t,y-h*.28,w*.048,h*.152,BLACK)
    b.oval(t,y+h*.102,w*.043,h*.198,'#FBB52B')
    for s in (-1,1):
        pin(b,[(t,y+h*.22),(t+s*w*.031,y+h*.421)],BLACK,h*.054)
    pin(b,[(t-w*.09,y-h*.331),(t+w*.042,y+h*.181)],BLACK,h*.066)


def tartan(b, point, width, n=16):
    """Woven navy, charcoal, red and cream check. Width in panel height units."""
    pts = [point(i/72) for i in range(73)]
    for frac,colour in ((1,'#0B1535'),(.89,'#36508F'),(.82,'#1A2245'),
                        (.446,'#6F80A8'),(.382,'#303857'),(.244,'#BFA76C'),
                        (.172,'#EDCD99'),(.092,'#9F2731')):
        pin(b,pts,colour,width*frac)
    for i in range(n):
        t=(i+.5)/n
        x,y=point(t)
        x0,y0=point(t-.002)
        x1,y1=point(t+.002)
        du,dv=(x1-x0)*b.aspect, y1-y0
        length=max(.00001,(du*du+dv*dv)**.5)
        for k,colour in ((-.085,'#98A4B8'),(.085,'#97A9BF'),
                         (0,'#E5D5C9' if i%2 else '#A3546B')):
            def pos(h):
                return x+width*(k*du-h*dv)/(length*b.aspect), y+width*(k*dv+h*du)/length
            pin(b,[pos(-.468),pos(.468)],colour,width*(.062 if k==0 else .024))


def texaco(b,x,y,w,h,ink=WHITE):
    b.oval(x,y,w*.5,h*.5,'#BA1B2B')
    b.path([(x+sin(i*1.25663)*w*.453,y-cos(i*1.25663)*h*.453)
            for i in (0,2,4,1,3)],ink)
    letter(b,'T',x,y+h*.013,w*.313,h*.395,'black','#BC1429')


def sauber_sun(b,x=.805,y=.379,w=.279,h=.485):
    """Red Bull mark on the Sauber air intake."""
    b.oval(x,y,w*.35,h*.484,'#FFCC24')
    bull(b,x-.289*w,y+.133*h,w*.977,h*.647,fill='#C21D34',outline=.036)


def fedex(b,x,y,w,h,small=True):
    height=h*.756 if small else h
    y0=y-h*.09 if small else y
    letter(b,'Fed',side(b,x,-.189*w),y0,w*.624,height,'bold','#2B1D60')
    letter(b,'Ex',side(b,x,.305*w),y0,w*.417,height,'bold','#EE5929')
    if small:
        letter(b,'Federal Express',side(b,x,.196*w),y+h*.405,w*.552,h*.114,'regular','#363142')


def agip(b,x,y,w,h):
    container(b,x,y,w,h,'#FED128')
    u=side(b,x,-.327*w)
    b.oval(u,y+.012*h,.117*w,.159*h,BLACK)
    for i in range(6):
        pin(b,[(side(b,u,w*(i-2.5)*.032),y+.061*h),
               (side(b,u,w*(i-2.33)*.036),y+.209*h)],BLACK,.044*h)
    for s in (-1,1):
        pin(b,[(u+s*.06*w,y-.087*h),(u+s*.136*w,y-.237*h),
               (u+s*.14*w,y-.314*h)],BLACK,.095*h)
    letter(b,'Agip',side(b,x,.141*w),y,w*.606,h*.625,'bold',BLACK)


def korean(b,x,y,w,h,ink='#0E1845'):
    """Double crest occupying the O of the two-tier airline mark."""
    letter(b,'K',side(b,x,-.407*w),y-.244*h,w*.169,h*.416,'serif',ink)
    u=side(b,x,-.235*w)
    b.oval(u,y-.232*h,.086*w,.213*h,'#BC263C')
    path(b,[(u-.086*w,y-.249*h),
            ((u-.041*w,y-.079*h),(u+.037*w,y-.397*h),(u+.086*w,y-.228*h)),
            ((u+.092*w,y+.011*h),(u-.078*w,y+.073*h),(u-.086*w,y-.249*h))],'#1F4D83')
    letter(b,'REAN',side(b,x,.176*w),y-.252*h,w*.622,h*.429,'serif',ink)
    letter(b,'AIR',side(b,x,-.273*w),y+.253*h,w*.453,h*.436,'serif',ink)


def telecom(b,x,y,w,h,ink=WHITE):
    for k in range(3):
        v=y+h*(-.284+.251*k)
        b.path([(side(b,x,i*w),v+j*h) for i,j in
                ((-.497,-.069),(-.376,-.069),(-.334,-.172),(-.289,-.071),
                 (-.272,-.071),(-.272,.087),(-.498,.075))],ink)
    letter(b,'TELECOM',side(b,x,.124*w),y-h*.101,w*.701,h*.506,'bold',ink)
    letter(b,'ITALIA',side(b,x,.123*w),y+h*.286,w*.694,h*.171,'bold',ink)


def marelli(b,x,y,w,h,ink=WHITE):
    letter(b,'MAGNETI',x,y-h*.25,w,h*.411,'black',ink)
    letter(b,'MARELLI',x,y+h*.243,w*.957,h*.408,'black',ink)


def tic_tac(b,x,y,w,h):
    b.oval(x,y-.162*h,w*.441,h*.31,WHITE)
    b.oval(x,y+.149*h,w*.43,h*.325,WHITE)
    b.oval(x,y-.141*h,w*.385,h*.268,'#167445')
    b.oval(x,y+.132*h,w*.383,h*.269,'#167445')
    for word,dv in (('tic',-.149),('tac',.117)):
        letter(b,word,x,y+h*dv,w*.416,h*.236,'bold',WHITE)


def castrol(b,x,y,w,h):
    green='#147B4C'
    b.oval(x,y,w*.497,h*.489,WHITE)
    b.oval(x,y,w*.449,h*.435,green)
    b.oval(x,y,w*.392,h*.382,WHITE)
    b.oval(x,y,w*.376,h*.366,green)
    b.path([(side(b,x,-.53*w),y+.011*h),(side(b,x,.51*w),y-.224*h),
            (side(b,x,.401*w),y+.076*h),(side(b,x,-.502*w),y+.227*h)],WHITE)
    letter(b,'Castrol',x,y,w*.757,h*.167,'fast','#C11932',WHITE,angle=10,outline=8)


def winfield(b,x,y,w,h):
    letter(b,'Winfield',x+.014*w,y+.062*h,w,h,'serif','#35161F')
    letter(b,'Winfield',x,y,w,h,'serif',WHITE,BLACK,outline=3)


def roo(b,x,y,w,h):
    diamond(b,x,y,w,h,'#EFB745')
    b.path([(x-.425*w,y+.073*h),(x-.209*w,y-.045*h),(x-.121*w,y-.232*h),
            (x-.012*w,y-.301*h),(x+.161*w,y-.164*h),(x+.213*w,y-.404*h),
            (x+.27*w,y-.268*h),(x+.389*w,y-.111*h),(x+.341*w,y-.064*h),
            (x+.266*w,y-.127*h),(x+.209*w,y+.029*h),(x+.257*w,y+.157*h),
            (x+.199*w,y+.141*h),(x+.133*w,y+.037*h),(x+.017*w,y+.084*h),
            (x-.011*w,y+.233*h),(x+.059*w,y+.316*h),(x-.022*w,y+.268*h),
            (x-.125*w,y+.114*h),(x-.182*w,y+.036*h)],BLACK)


def hp_early(b,x,y,w,h,ink=WHITE):
    """Two lines and lowercase letters in the small square used in the 1990s."""
    u=side(b,x,-.376*w)
    container(b,u,y,w*.214,h*.774,ink)
    b.oval(u,y,w*.102,h*.337,b.sample(x,y))
    letter(b,'hp',u,y,w*.137,h*.357,'italic',ink)
    for i,word in enumerate(('HEWLETT','PACKARD')):
        letter(b,word,side(b,x,.121*w),y+h*(i-.5)*.436,w*.707,h*.407,'bold',ink)


def credit(b,x,y,w,h,ink=WHITE):
    letter(b,'CREDIT SUISSE',x,y,w,h,'bold',ink)


def lucky(b, x, y, w, h, ink=BLACK, line=True, tilt=12):
    """Double-keylined target, with the condensed two-line name on an incline."""
    for r, col in ((1, '#1A1A1B'), (.936, '#B89A67'), (.899, WHITE), (.756, RED)):
        b.oval(x, y, .5*w*r, .5*h*r, col)
    if line:
        letter(b, 'LUCKY', x-.016*w, y-.11*h, .559*w, .189*h,
               'black', ink, angle=tilt)
        letter(b, 'STRIKE', x+.016*w, y+.108*h, .616*w, .184*h,
               'black', ink, angle=tilt)


def teleglobe(b, x, y, w, h, ink=BLACK):
    for k in range(10, 0, -1):
        col = blend('#326397', '#EAF3F8', (10-k)/9)
        b.oval(side(b, x, .063*w), y, w*.011*k, h*.084*k, col)
    letter(b, 'TELEGLOBE', x, y, w, h, 'condensed', ink)


def d2(b,x,y,w,h,sub=True):
    """D2 Mannesmann • black slanted letters and split red diagonal."""
    dy=y-.123*h if sub else y
    rh=h*.738 if sub else h
    container(b,x,y,w,h,WHITE)
    letter(b,'D2',x,dy,.853*w,rh*.842,'fast',BLACK)
    path(b,[(side(b,x,-.246*w),dy+.38*rh),
            (side(b,x,.105*w),dy-.21*rh),
            (side(b,x,.479*w),dy-.464*rh),
            (side(b,x,.302*w),dy-.214*rh)], RED)
    if sub:
        letter(b,'MANNESMANN',x,y+.38*h,.899*w,.171*h,'bold',BLACK)


def playlife(b,x,y,w,h,ink=BLACK):
    """The PLAYLIFE wordmark reads in order but its glyphs are inverted vertically."""
    from PIL import Image
    letter(b,'PLAYLIFE',x,y,w,h,'black',ink)
    (u,v),(s,t)=b.bounds(x-w*.501,y-h*.504,x+w*.501,y+h*.504)
    box = (u,v,s,t)
    b.img.paste(b.img.crop(box).transpose(Image.Transpose.FLIP_TOP_BOTTOM),box)


def tim(b,x,y,w,h):
    b.oval(x,y,w*.508,h*.508,WHITE)
    b.oval(x,y,w*.482,h*.478,'#112855')
    for i in (-1,0,1):
        cy=y+h*(.187*i)
        path(b,[(side(b,x,-.394*w),cy+.074*h),(side(b,x,-.347*w),cy-.079*h),
                (side(b,x,-.111*w),cy-.079*h),(side(b,x,-.151*w),cy+.074*h)],RED)
    letter(b,'TIM',side(b,x,.139*w),y,w*.501,h*.49,'fast',WHITE)


def west(b,x,y,w,h,ink='#101016'):
    """The diagonal flash cuts across the lower part of the serif wordmark."""
    letter(b,'West',x,y,w,h,'serif',ink)
    path(b,[(side(b,x,-.147*w),y+.741*h),
            (side(b,x,.476*w),y-.213*h),
            (side(b,x,.526*w),y-.133*h),
            (side(b,x,.498*w),y-.039*h)],'#DE1523')
    pin(b,[(side(b,x,-.078*w),y+.607*h),
           (side(b,x,.341*w),y+.042*h)],ink,.058*h)


def star(b,x,y,w,h,ink=BLACK):
    """Three-point star with a fine circular surround."""
    b.oval(x,y,w*.508,h*.508,ink)
    b.oval(x,y,w*.444,h*.444,'#ECEDF0')
    ring=[]
    for j in range(6):
        a=j*pi/3
        r=.465 if j%2==0 else .088
        ring.append((x+r*w*sin(a),y-r*h*cos(a)))
    b.path(ring,ink)


def silver_flash(b,x,y,w,h,dark='#12141A',light='#F3F4F7',taper=.0):
    """Fading metallic lozenge. The centre of the highlight shifts towards the inlet."""
    for j in range(53):
        r=1-j/52
        u=x+(1-r)*taper*w
        col=blend(dark,light, 1-r**3.8)
        b.oval(u,y,w*r/2,h*r/2,col)


def telefonica(b,x,y,w,h,ink='#F6D638',slope=0):
    letter(b,'Telefónica',x,y,w,h,'italic',ink,angle=slope)


def fondmetal(b,x,y,w,h,ink=BLACK):
    container(b,x,y-h*.39,w,h*.231,'#CD2437')
    container(b,x,y+h*.39,w,h*.231,'#F9B617')
    letter(b,'FONDMETAL',x,y,w*.977,h*.357,'black',ink)


def orange_word(b,x,y,w,h,ink='#FC7C28'):
    letter(b,'orange',x,y,w,h,'bold',ink)
    u=side(b,x,.576*w)
    container(b,u,y-.051*h,h*.481/b.aspect,h*.481,ink)


def repsol(b,x,y,w,h,ink=WHITE):
    """Sun divided at the horizon, used on the Arrows nose and both front flaps."""
    path(b,[(x-.37*w,y-.082*h),((x-.32*w,y-.56*h),(x+.417*w,y-.624*h),
          (x+.478*w,y-.082*h))],'#F18B1F')
    b.path([(x-.46*w,y-.038*h),(x+.471*w,y-.052*h),
            (x+.472*w,y+.051*h),(x-.496*w,y+.079*h)],WHITE)
    path(b,[(x-.33*w,y+.105*h),((x-.21*w,y+.58*h),(x+.182*w,y+.624*h),
          (x+.428*w,y+.091*h))],'#E7392B')
    letter(b,'REPSOL YPF',x,y+h*.758,w*1.453,h*.351,'fast',ink)


def honda(b,x,y,w,h,ink=BLACK):
    """Formula One powered-by block with outline H, keyed to panel direction."""
    u=side(b,x,-.353*w)
    container(b,u,y,.289*w,h,ink)
    container(b,u,y,.249*w,.846*h,WHITE)
    letter(b,'H',u,y,.193*w,h*.729,'black',ink)
    v=side(b,x,.159*w)
    letter(b,'POWERED BY',v,y-.282*h,.636*w,h*.285,'bold',ink)
    letter(b,'HONDA',v,y+.158*h,.684*w,.569*h,'serif',ink)


def leaper(b,x,y,w,h,coat=WHITE):
    """Leaping cat on the Jaguar cowl. Back, folded paws and two-tone jaw are separate."""
    def at(u,v):
        return x+w*u,y+h*v
    def segment(p,thickness):
        path(b,[at(*p[0])]+[at(*q) if len(q)==2 else tuple(at(*n) for n in q)
                              for q in p[1:]],coat,h*thickness)
    # Back and brow taper towards the tail.
    segment([(0,.991),(.097,.822),((.154,.756),(.24,.753),(.3,.646)),
             ((.468,.499),(.61,.008),(.813,.057)),
             ((.904,.037),(.919,.133),(.932,.198))],.051)
    segment([(.0,.992),(.039,.812),((.081,.706),(.123,.835),(.229,.704))],.02)
    # Rear foot and sprung haunch.
    segment([(.077,.946),(.139,.821),(.189,.865),(.261,.831),(.358,.81),
             (.404,.603),(.383,.549)],.038)
    segment([(.329,.82),(.491,.782),((.568,.728),(.61,.712),(.558,.479)),
             (.634,.651),(.783,.423),(.839,.55)],.044)
    segment([(.543,.758),(.548,.847),(.572,.895),(.649,.873),(.69,.736),(.653,.692)],.047)
    segment([(.573,.774),(.786,.531),(.858,.655),(.91,.679),(.882,.605)],.059)
    # Cheek with cut-out mouth.
    segment([(.802,.254),(.853,.161),(.896,.169),(.939,.231),
             (.983,.267),(.993,.365),(.968,.443),(.948,.471)],.056)
    segment([(.956,.304),(.89,.316),(.869,.399),(.91,.59),(.928,.609),(.951,.499)],
            .052)
    segment([(.799,.168),(.837,.263),(.882,.218)],.053)
    b.path([at(.911,.244),at(.962,.269),at(.956,.337),at(.929,.308)],coat)


def posthorn(b,x,y,w,h,ink=BLACK):
    """Postal horn with curved bell and detached lower strokes."""
    def at(i,j):
        return x+w*i,y+h*j
    b.oval(x-.052*w,y-.114*h,.241*w,.329*h,ink)
    b.oval(x-.052*w,y-.114*h,.139*w,.188*h,b.sample(x,y+h*.47))
    path(b,[at(-.481,-.35),at(-.424,-.327), (at(-.334,.221),at(.213,.254),
            at(.255,-.492)),at(.509,-.426),
            (at(.382,.515),at(-.428,.519),at(-.481,-.35))],ink)
    for k in (-1,1):
        for j in (0,1):
            u=k*(.076+j*.153)
            b.path([at(u-.067,.318),at(u+.045,.318),
                    at(u+.045+.062*k,.481),at(u-.067+.062*k,.481)],ink)


def bmw(b,x,y,w,h):
    b.oval(x,y,w*.508,h*.508,'#929BAD')
    b.oval(x,y,w*.474,h*.474,'#121216')
    b.oval(x,y,w*.342,h*.342,WHITE)
    for s in (-1,1):
        b.path([(x,y)]+[(x+s*w*.338*cos(k*pi/24),y+s*h*.338*sin(k*pi/24))
                         for k in range(13)],'#3385BD')
    letter(b,'B M W',x,y-h*.4,w*.444,h*.097,'bold',WHITE)


def de_post(b,x,y,w,h,ink=BLACK):
    posthorn(b,x,y-h*.16,w*.869,h*.698,ink)
    letter(b,'Deutsche Post',x,y+h*.282,w,h*.183,'bold',ink)
    letter(b,'World Net',x,y+h*.444,w*.729,h*.123,'bold',ink)


def allianz(b,x,y,w,h,ink=WHITE):
    letter(b,'Allianz',side(b,x,-.116*w),y,.765*w,.772*h,'bold',ink)
    u=side(b,x,.401*w)
    bg=b.sample(u,y)
    b.oval(u,y,w*.105,h*.51,ink)
    b.oval(u,y,w*.091,h*.432,bg)
    for k in (-1,0,1):
        a=u+k*.046*w
        container(b,a,y+abs(k)*.037*h,w*.029,h*(.612-.14*abs(k)),ink)


def compaq(b,x,y,w,h,ink=WHITE):
    letter(b,'COMPAQ',x,y,w*.993,h,'fast',ink)
    b.path([(side(b,x,.389*w),y+h*.199),(side(b,x,.521*w),y+h*.418),
            (side(b,x,.427*w),y+h*.292),(side(b,x,.394*w),y+h*.332)],ink)


def nortel(b,x,y,w,h,ink=WHITE):
    letter(b,'NORTEL',x,y-.171*h,w,.669*h,'bold',ink)
    letter(b,'NETWORKS',side(b,x,.154*w),y+.343*h,w*.675,.278*h,'regular',ink)


def vodafone(b,x,y,w,h,ink='#D7232F',text=True,centre=WHITE):
    """Speechmark in red, with a circular return at the tip of the inverted comma."""
    cx=side(b,x,-.412*w) if text else x
    ww=.176*w if text else w
    b.oval(cx,y,ww*.501,h*.49,ink)
    b.oval(cx,y+h*.035,ww*.322,h*.313,centre)
    path(b,[(side(b,cx,-.278*ww),y-.086*h),
            ((side(b,cx,-.226*ww),y-.337*h),(side(b,cx,.124*ww),y-.487*h),
             (side(b,cx,.219*ww),y-.536*h)),
            ((side(b,cx,.047*ww),y-.288*h),(side(b,cx,.036*ww),y-.244*h),
             (side(b,cx,.169*ww),y-.216*h))],centre)
    if text:
        letter(b,'vodafone',side(b,x,.109*w),y+.025*h,.775*w,h*.668,'bold',ink)


def tiscali(b,x,y,w,h,ink=BLACK):
    for k in range(4):
        for j in range(3):
            u,v=side(b,x,w*(-.467+j*.055)),y+h*(k-1.6)*.259
            pin(b,[(u-w*.026,v+h*.109),(u,v-h*.079),(u+w*.026,v+h*.109)],ink,h*.072)
    letter(b,'TISCALI',side(b,x,.099*w),y,.783*w,h*.822,'regular',ink)


def michelin(b,x,y,w,h,ink=WHITE):
    letter(b,'MICHELIN',side(b,x,.061*w),y,.839*w,.686*h,'fast',ink)
    u=side(b,x,-.392*w)
    bg=b.sample(u,y)
    for k in range(4):
        b.oval(u,y+h*(.32-.213*k),w*(.077-.009*k),h*.166,bg)
        b.oval(u,y+h*(.32-.213*k),w*(.072-.009*k),h*.121,ink)
    b.oval(u,y-.403*h,w*.037,h*.112,ink)
    for s in (-1,1):
        b.oval(u+s*w*.015,y-.403*h,w*.006,h*.037,bg)
