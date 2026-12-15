"""Motivos de los años 80 y 90 trazados con las herramientas del atlas.

El lector no tiene acceso a los ficheros de referencia. Los cromatismos y
motivos son interpretaciones de escala reducida, con tipografías locales.
"""
from math import cos, sin, tau

IVORY = '#FBFBF5'
INK = '#101119'
RED = '#E72625'
BLUE = '#17326D'
GOLD = '#EDB22E'

PANELS = frozenset(('pod', 'deck', 'cover', 'fin', 'cockpit', 'tub', 'nose',
                    'frontEnd', 'frontWing', 'rearEnd', 'rearWing', 'flap',
                    'flapRear', 'rearLogo', 'coverTop', 'sill'))


class Patch:
    """Encuadre local de una inscripción compuesta, con lectura en ambos lados.

    Las superficies laterales se reflejan. El orden de los componentes de la
    inscripción se conserva, incluidas las banderas y las iniciales en color.
    Espesores de línea en fracción de la altura de la insignia.
    """
    def __init__(self, brush, x, y, width, height, reflect=False):
        self.b = brush
        self.x, self.y = x, y
        self.w = -width if brush.left and not reflect else width
        self.h = height

    def point(self, x, y):
        return self.x + (x - .5) * self.w, self.y + (y - .5) * self.h

    def path(self, pairs, color, weight=None):
        self.b.path([self.point(*p) for p in pairs], color, weight * self.h if weight else None)

    def rect(self, x0, y0, x1, y1, color):
        self.b.rect(*self.point(x0, y0), *self.point(x1, y1), color)

    def oval(self, x, y, rx, ry, color):
        self.b.oval(*self.point(x, y), rx * abs(self.w), ry * self.h, color)

    def type(self, label, x, y, w, h, face, color, edge=None, outline=3):
        self.b.word(label, *self.point(x, y), w * abs(self.w), h * self.h,
                    face, color, edge, outline=outline, stretch=True)


def flag(b, x, y, w, h, colors, vertical=True):
    p = Patch(b,x,y,w,h)
    n = len(colors)
    for i, color in enumerate(colors):
        if vertical:
            p.rect(i/n, 0, (i+1)/n, 1, color)
        else:
            p.rect(0, i/n, 1, (i+1)/n, color)


def box(b, label, x, y, w, h, bg, ink, face='bold', inset=.078):
    b.rect(x-w/2, y-h/2, x+w/2, y+h/2, bg)
    b.word(label, x, y, w*(1-inset*2), h*.72, face, ink, stretch=True)


def oval(b, label, x, y, w, h, bg, ink, face='fast', outline=None):
    if outline:
        b.oval(x,y,w*.508,h*.533,outline)
    b.oval(x,y,w*.5,h*.5,bg)
    b.word(label,x,y,w*.776,h*.611,face,ink,stretch=True)


def number(b, n, x, y, w, h, ink, face='black', edge=None, width=5, angle=0):
    b.word(n,x,y,w if len(n)>1 else w*.58,h,face,ink,edge,angle,width,stretch=True)


def ford(b,x,y,w,h):
    p = Patch(b,x,y,w,h)
    p.oval(.5,.5,.5,.5,IVORY)
    p.oval(.5,.5,.473,.446,'#173677')
    p.oval(.5,.5,.452,.4,IVORY)
    p.oval(.5,.5,.441,.375,'#163478')
    p.type('Ford',.511,.505,.654,.627,'elegant',IVORY)


def mobil(b,x,y,w,h,one=False,ink=BLUE):
    p = Patch(b,x,y,w,h)
    f = .731 if one else 1
    p.type('M',.144*f,.5,.289*f,1,'black',ink)
    p.type('o',.407*f,.623,.251*f,.75,'black',RED)
    p.type('bil',.756*f,.5,.488*f,1,'black',ink)
    if one:
        p.rect(.779,-.04,1.05,1.047,INK)
        p.type('1',.912,.5,.173,.89,'black',IVORY)


def gy(b,x,y,w,h,color):
    """Par de palabras separado por una alusión al pie alado."""
    p=Patch(b,x,y,w,h)
    p.type('GOOD',.219,.5,.438,.89,'fast',color)
    p.type('YEAR',.793,.5,.414,.89,'fast',color)
    p.path([(.453,.136),(.55,.414),(.562,.798),(.599,.921),
            (.503,.92),(.509,.74),(.471,.69),(.528,.657),(.472,.52),
            (.525,.543),(.465,.369),(.504,.382)],color)


def camel(b,x,y,w,h,color=BLUE):
    """Silueta propia de camello con cuatro patas, estribos y lomo único."""
    p=Patch(b,x,y,w,h)
    p.path([(.019,.311),(.071,.23),(.094,.108),(.124,.132),(.15,.024),
            (.155,.151),(.204,.222),(.227,.403),(.253,.425),(.324,.351),
            (.394,.304),(.476,.133),(.545,.067),(.606,.116),(.691,.32),
            (.766,.36),(.856,.332),(.914,.391),(.927,.541),(.957,.646),
            (.961,.792),(.915,.764),(.899,.659),(.878,.597),(.871,.48),
            (.849,.494),(.822,.729),(.912,.92),(.919,.965),(.793,.965),
            (.835,.923),(.739,.756),(.742,.629),(.66,.765),(.593,.925),
            (.583,.97),(.466,.97),(.52,.908),(.569,.775),(.618,.594),
            (.538,.652),(.453,.648),(.42,.771),(.462,.916),(.436,.97),
            (.353,.97),(.389,.917),(.342,.749),(.335,.624),(.265,.731),
            (.216,.914),(.189,.966),(.092,.966),(.161,.898),(.19,.729),
            (.244,.584),(.175,.547),(.134,.451),(.116,.277),(.079,.316)],color)


def camel_type(b,x,y,w,h,color=BLUE):
    """Rotulación de época. Remates en bloque, línea superior en arco."""
    p=Patch(b,x,y,w,h)
    # La C desciende bajo la barra de la A. El hueco se deja transparente
    # para que las franjas y cambios de color del fondo sigan siendo visibles.
    p.path([(.162,.207),(.166,.102),(.195,.086),(.197,.454),(.159,.456),
            (.148,.318),(.119,.276),(.086,.311),(.064,.41),(.058,.582),
            (.071,.746),(.104,.805),(.14,.764),(.156,.648),(.197,.66),
            (.18,.826),(.143,.952),(.084,1.),(.038,.939),(.011,.827),
            (0,.67),(.002,.497),(.023,.321),(.057,.198),(.111,.148)],color)
    p.path([(.184,.912),(.184,.782),(.204,.765),(.256,.239),(.24,.23),
            (.241,.107),(.34,.056),(.393,.657),(.406,.668),(.407,.793),
            (.312,.829),(.312,.698),(.332,.689),(.291,.208),(.249,.72),
            (.276,.715),(.277,.855)],color)
    p.path([(.236,.511),(.344,.463),(.351,.607),(.228,.65)],color)
    p.path([(.403,.041),(.494,.012),(.527,.421),(.558,.012),(.651,.041),
            (.649,.167),(.63,.167),(.631,.658),(.65,.665),(.65,.796),
            (.553,.778),(.555,.638),(.578,.64),(.58,.266),(.539,.777),
            (.5,.779),(.459,.268),(.46,.648),(.483,.643),(.484,.777),
            (.404,.794),(.404,.661),(.422,.651),(.422,.162),(.404,.174)],color)
    p.path([(.664,.047),(.821,.118),(.823,.397),(.786,.389),(.78,.249),
            (.736,.232),(.736,.395),(.758,.399),(.758,.554),(.736,.551),
            (.736,.699),(.786,.727),(.796,.571),(.832,.596),(.829,.888),
            (.663,.813),(.664,.676),(.683,.682),(.683,.188),(.664,.177)],color)
    p.path([(.839,.135),(.949,.191),(.947,.332),(.921,.317),(.921,.808),
            (.963,.835),(.969,.665),(.997,.69),(1,1.),(.841,.905),
            (.841,.776),(.862,.781),(.859,.285),(.839,.273)],color)


def agip(b,x,y,w,h,dark=INK):
    p=Patch(b,x,y,w,h)
    p.rect(0,0,1,1,'#FDD025')
    p.path([(.087,.114),(.278,.288),(.562,.235),(.618,.113),(.744,.21),
            (.874,.061),(.827,.322),(.766,.353),(.792,.436),(.716,.416),
            (.647,.32),(.579,.361),(.482,.365),(.347,.384),(.198,.347)],dark)
    for i in range(6):
        u=.261+.091*i
        dx=.055 if i%2 else -.054
        p.path([(u,.326),(u+dx,.473),(u+dx*1.35,.521)],dark,.028)
    p.path([(.726,.213),(.912,.152),(.839,.101),(.969,.06),(.943,.23),(.853,.28)],RED)
    p.type('Agip',.5,.75,.807,.432,'bold',dark)


def star(b,x,y,w,h,points,color,phase=-.25):
    b.path([(x+w*(.5 if k%2==0 else .229)*cos(tau*(phase+k/(2*points))),
             y+h*(.5 if k%2==0 else .229)*sin(tau*(phase+k/(2*points))))
            for k in range(points*2)],color)


def breaker(b,x,y,w,h):
    """Triángulo azul y rayo rojo junto al cortacorriente."""
    p=Patch(b,x,y,w,h)
    p.path([(.5,0),(1,1),(0,1)],IVORY)
    p.path([(.5,.112),(.893,.929),(.115,.929)],BLUE)
    p.path([(.511,.238),(.669,.238),(.48,.558),(.619,.558),
            (.326,.936),(.453,.676),(.353,.676)],'#FB4030')


def red_peak(b,x,y,w,h,red=RED):
    b.path([(x-w/2,y-h/2),(x+w/2,y-h/2),(x+w/2,y+h/2),
            (x,y-h*.017),(x-w/2,y+h/2)],red)


def marlboro(b,x,y,w,h,ink=INK,red=RED):
    p=Patch(b,x,y,w,h)
    p.type('Marlboro',.377,.516,.738,.916,'serif',ink)
    p.path([(.77,.034),(.983,.034),(.983,.971),(.884,.492),(.77,.971)],red)


def bp(b,x,y,w,h):
    p=Patch(b,x,y,w,h)
    contour=[(.019,.087),(.256,.032),(.5,.099),(.758,.032),(.981,.087),
             (.936,.611),(.795,.831),(.612,.956),(.5,1.008),(.388,.956),
             (.205,.831),(.064,.611)]
    p.path(contour,'#00703F')
    p.path(contour+contour[:1],IVORY,.041)
    p.type('BP',.5,.455,.767,.526,'black','#FAE337')


def ferrari_shield(b,x,y,w,h):
    """Distintivo de equipo dibujado por bloques, con escudo y filete tricolor."""
    p=Patch(b,x,y,w,h)
    q=[(.048,.016),(.952,.016),(.93,.371),(.871,.595),(.725,.799),
       (.5,.983),(.275,.799),(.129,.595),(.07,.371)]
    p.path(q,'#FDD025')
    p.path(q+q[:1],INK,.035)
    for i,ink in enumerate(('#248841',IVORY,'#DE191B')):
        p.rect(.065,.024+i*.036,.935,.06+i*.036,ink)
    # Crin, cuello, patas flexionadas y cola.
    p.path([(.418,.156),(.356,.232),(.219,.273),(.243,.324),(.352,.31),
            (.414,.267),(.369,.39),(.41,.428),(.278,.39),(.142,.456),
            (.157,.501),(.275,.439),(.43,.494),(.31,.488),(.219,.567),
            (.253,.591),(.347,.529),(.498,.546),(.53,.623),(.435,.699),
            (.464,.735),(.561,.681),(.621,.534),(.664,.622),(.639,.734),
            (.703,.731),(.738,.582),(.665,.484),(.574,.433),(.532,.319),
            (.591,.343),(.547,.287),(.596,.289),(.522,.241),(.445,.22)],INK)
    p.path([(.63,.504),(.709,.483),(.75,.374),(.746,.305),(.796,.238),
            (.817,.335),(.837,.292),(.856,.398),(.79,.487),(.699,.528)],INK)
    p.type('S',.338,.694,.091,.069,'serif',INK)
    p.type('F',.727,.756,.072,.054,'serif',INK)


def fiat(b,x,y,w,h):
    p=Patch(b,x,y,w,h)
    p.rect(0,0,1,1,IVORY)
    for i,ch in enumerate('FIAT'):
        u=.023+i*.224
        p.path([(u,.074),(u+.209,.074),(u+.277,.926),(u+.068,.926)],'#1A3976')
        p.type(ch,u+.145,.505,.127,.657,'bold',IVORY)


def digital(b,x,y,w,h):
    p=Patch(b,x,y,w,h)
    for i,letter in enumerate('digital'):
        u=i/7
        p.rect(u,.03,u+.139,.97,IVORY)
        p.rect(u+.006,.059,u+.133,.94,'#244E95')
        p.type(letter,u+.07,.482,.099,.694,'regular',IVORY)


def ital_flag(b,x,y,w,h):
    flag(b,x,y,w,h,('#008352',IVORY,'#CE2E33'))


def loto(b,x,y,w,h,light=False):
    """Cuatro fichas para la versión longitudinal o la transversal."""
    p=Patch(b,x,y,w,h)
    for i,letter in enumerate('LOTO'):
        v=(i+.5)/4
        if letter=='O':
            p.rect(v-.121,.003,v+.121,.997,IVORY)
            p.oval(v,.499,.114,.449,'#D73731')
            p.oval(v,.499,.069,.282,IVORY)
        else:
            p.type(letter,v,.501,.212,.964,'black',BLUE if light else IVORY)


def dancer(b,x,y,w,h):
    """Pequeña figura de la bailarina de la década. Silueta y cintas de humo."""
    p=Patch(b,x,y,w,h,reflect=True)
    p.path([(.926,.062),(.535,.004),(.427,.066),(.574,.108),(.786,.129),
            (.799,.227),(.525,.241),(.394,.352),(.217,.336),(.071,.167),
            (.224,.438),(.357,.438),(.281,.558),(.097,.594),(.049,.769),
            (.186,.979),(.291,.775),(.558,.797),(.845,.921),(.974,.814),
            (.771,.642),(.869,.589),(.652,.494),(.917,.317)],IVORY)
    p.oval(.504,.242,.077,.085,INK)
    p.path([(.433,.325),(.382,.258),(.363,.082),(.437,.238),(.61,.353),
            (.477,.517),(.774,.599),(.594,.726),(.224,.701),(.162,.838),
            (.111,.632),(.298,.547),(.381,.437)],INK)
    p.path([(.498,.362),(.866,.249),(.695,.107)],INK,.042)
    p.path([(.433,.58),(.289,.775),(.267,.946)],INK,.064)


def gitanes(b,x,y,w,h):
    b.word('G I T A N E S',x,y,w,h,'fast',IVORY,'#121831',outline=6,stretch=True)


def honda(b,x,y,w,h,ink):
    """H con dos patas inclinadas, respaldada por un cuadrado de esquinas curvas."""
    q=Patch(b,x,y,w,h)
    q.path([(.062,.074),(.35,.059),(.65,.059),(.938,.074),(.983,.189),
            (.931,.827),(.855,.926),(.511,.957),(.139,.912),(.061,.781),
            (.021,.189),(.062,.074)],ink,.041)
    q.path([(.179,.156),(.349,.157),(.408,.451),(.592,.451),(.658,.161),
            (.825,.155),(.735,.864),(.584,.868),(.553,.591),(.449,.591),
            (.412,.864),(.259,.858)],ink)


def diesel(b,x,y,w,h,medal=True):
    q=Patch(b,x,y,w,h)
    q.type('DIESEL',.596 if medal else .5,.51,.797 if medal else .978,
           .896,'narrow','#BE273D',IVORY,6)
    if medal:
        q.oval(.091,.501,.089,.42,IVORY)
        q.path([(.036,.743),(.087,.555),(.062,.56),(.069,.369),(.044,.358),
                (.064,.26),(.141,.223),(.111,.299),(.166,.35),(.129,.373),
                (.144,.524),(.119,.607),(.128,.757)],INK)


def leyton(b,x,y,w,h,split=False):
    for i,word in enumerate(('L E Y T O N','H O U S E') if split else ('L E Y T O N   H O U S E',)):
        b.word(word,x,y+h*(i-.5)*.51 if split else y,w,h*.48 if split else h,
               'narrow',INK,IVORY,outline=4,stretch=True)


def amk(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.path([(.505,.041),(.685,.041),(.483,.949),(.296,.949)],'#AC1B25')
    q.type('AMK',.501,.435,.918,.446,'fast',IVORY,INK,9)
    q.type('AUTOMOTIVE',.648,.817,.448,.081,'regular',IVORY)


def cimarron(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    q.type('Cimarr',.316,.506,.622,.915,'bold',ink)
    q.oval(.725,.576,.089,.335,ink)
    q.oval(.725,.576,.055,.189,'#009B4F')
    q.type('n',.902,.6,.181,.69,'bold',ink)
    q.rect(.636,.069,.821,.166,ink)


def ansa(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.rect(0,0,1,1,IVORY)
    q.type('ANSA',.499,.313,.803,.401,'black','#951928',INK,6)
    q.type('MARMITTE',.501,.779,.736,.245,'bold',INK)


def lois(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.path([(.015,.912),(.485,.021),(.506,.021),(.985,.912)],IVORY)
    q.path([(.141,.845),(.497,.161),(.87,.845)],INK)
    q.type('Lois',.51,.64,.512,.316,'elegant',IVORY)


def minardi_badge(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.path([(.053,.081),(.947,.081),(.864,.684),(.503,.97),(.136,.684)],'#DEB72C')
    q.path([(.136,.136),(.864,.136),(.787,.626),(.501,.883),(.221,.626)],INK)
    q.type('M',.499,.42,.531,.409,'serif',IVORY)
    q.type('MINARDI',.499,.704,.345,.098,'condensed','#FDE267')


def fondmetal(b,x,y,w,h,band='#AB2230'):
    q=Patch(b,x,y,w,h)
    q.rect(0,0,1,1,IVORY)
    q.rect(0,0,1,.106,band)
    q.rect(0,.899,1,1,band)
    q.type('FONDMETAL',.5,.511,.941,.542,'black',INK)


def stievani(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.type('STIEVANI',.5,.5,.995,.936,'black',ink)
    for k,color in enumerate(('#238047',IVORY,'#D72626')):
        q.rect(.969,.107+k*.206,.991,.308+k*.206,color)


def north_pole(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.path([(.05,.817),(.116,.616),(.121,.313),(.038,.11),(.171,.257),
            (.232,.188),(.295,.416),(.469,.573),(.411,.724),(.291,.667),
            (.205,.757),(.108,.779)],IVORY)
    q.oval(.274,.444,.023,.043,INK)
    q.oval(.431,.585,.031,.047,INK)
    q.type('NORTH',.751,.271,.473,.389,'narrow',IVORY)
    q.type('POLE',.732,.688,.391,.391,'narrow',IVORY)


def tamoil(b,x,y,w,h,ink=RED):
    q=Patch(b,x,y,w,h)
    q.type('TAMOIL',.497,.431,.932,.728,'fast',ink)
    q.path([(.013,.931),(.561,.821),(.908,.924)],'#2355A4')


def rial(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    # Cada carácter se inclina con el mismo ángulo que el remate de la «L».
    def plate(points):
        q.path([(.963*u+.037*(1-v),v) for u,v in points],ink)
    plate([(0,0),(.216,0),(.216,.299),(.143,.299),(.143,1),(0,1)])
    for lo,hi in ((0,.282),(.381,1)):
        plate([(.249,lo),(.395,lo),(.395,hi),(.249,hi)])
    for lo,hi in ((0,.268),(.383,.611),(.786,1)):
        plate([(.434,lo),(.735,lo),(.735,hi),(.434,hi)])
    plate([(.625,0),(.735,0),(.735,1),(.625,1)])
    plate([(.434,.383),(.558,.383),(.558,1),(.434,1)])
    plate([(.781,0),(.913,0),(.913,.685),(1,.685),(1,1),(.781,1)])


def ici(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.oval(.5,.498,.5,.5,IVORY)
    q.oval(.5,.498,.482,.48,BLUE)
    q.oval(.5,.498,.431,.421,IVORY)
    q.oval(.5,.496,.398,.397,BLUE)
    q.type('ICI',.505,.448,.687,.415,'black',IVORY)
    q.path([(.162,.747),(.331,.686),(.499,.667),(.701,.678),(.864,.757)],
           IVORY,.049)


def canon(b,x,y,w,h):
    b.word('Canon',x,y,w,h,'serif','#BE1B23',stretch=True)


def barclay(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.type('BARCLAY',.501,.211,.996,.442,'serif','#252028')
    q.rect(0,.499,1,.96,'#34222A')
    q.path([(.439,.577),(.498,.638),(.572,.572),(.542,.78),(.498,.895),(.461,.802)],'#BF9860')
    q.path([(.463,.675),(.511,.578),(.54,.739)],IVORY,.041)


def tricotex(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.type('tricotex',.498,.566,.985,.797,'regular',ink)
    q.rect(.062,.202,.926,.265,ink)


def data_general(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.oval(.505,.502,.49,.5,IVORY)
    q.rect(.498,-.02,1.005,1.01,INK)
    q.path([(.562,.532),(.986,.532),(.936,.78),(.725,.959),(.562,.981)],'#C73920')


def castrol(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.rect(0,0,1,1,IVORY)
    q.type('Castrol',.503,.523,.902,.831,'fast','#14372C')
    q.path([(.073,.123),(.072,.897),(.14,.886),(.114,.611),
            (.168,.263),(.227,.122)],'#D12A2A')


def west(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.type('West',.506,.494,.988,.917,'serif',INK)
    q.path([(.014,.081),(.414,.079),(.321,.163),(.1,.169)],INK)
    q.path([(.243,.056),(.46,.057),(.449,.291),(.357,.091)],INK)


def paint_season(handlers, brush, panel, car, colors):
    """El flap superior sólo reserva una textura cuando el autor lo pinta."""
    paint = handlers.get(car.id)
    if paint is None or (panel != 'frontFlap' and panel not in PANELS):
        return False
    mapped = paint(brush,panel,car,colors)
    return bool(mapped) if panel == 'frontFlap' else True
