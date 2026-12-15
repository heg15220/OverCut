"""Race-specific colour blocking and sponsors on the fitted 2022–26 nose."""

from math import cos, sin, pi
from paint.modern.marks import CARBON, PAPER, arc, icon, wash
from paint.modern.nose22 import wrap
from paint.modern.nosemarks22 import badge, drop, exchange, falcon, number, pirelli, warning


INK = '#0A0C11'


def brackley(p,d,c):
    """The W16's silver cap ends well short of its separate black tip."""
    from paint.modern.arrow_24 import sap
    latest=d.year==2025
    metal=c['base'] if latest else c['second']
    teal=c['accent']
    wash(p,[(0,metal),(.324,'#BBC3CB'),(.75,'#D6DCE0'),(1,'#BCBFC2')])
    # Thin dark seam separating the turquoise edge from the silver panel.
    dark=arc((13 if latest else 26,0),(13,.357),(12 if latest else 18,.633),(6,.822))
    p.sides(dark+[(5,.923),(7,.981)],INK)
    if latest:
        p.sides(arc((9,.0),(10,.313),(8,.417),(0,.826)),teal)
        cap=arc((-103,.781),(-101,.904),(101,.904),(103,.781))
    else:
        p.sides(arc((21,0),(12,.29),(15,.661),(1,.832)),teal)
        cap=arc((-89,.909),(-91,1.005),(91,1.005),(89,.909))
    p.cap(cap,INK)
    p.breaks('#72777C',False)
    p.put(warning,.087,170,42)
    p.text('PETRONAS',.121,281,41,INK,'black')
    p.text('Syntium',.16,283,88,INK,'italic')
    # Access hatch and paired green grounding indicators.
    p.fig([(-169,.302),(-138,.267),(-96,.207),(-72,.195),(72,.195),
           (96,.207),(138,.267),(169,.302)],'#51565D',1.25)
    for s in (-1,1):
        for xx,t in ((73,.208),(117,.243),(144,.283)):
            p.dot(s*xx,t,5,5,INK)
        x=s*(p.profile.half(p.joints[-1])-14)
        p.dot(x,p.joints[-1]+.007,29,29,'#80CD38')
        p.dot(x,p.joints[-1]+.007,19,19,'#181E24')
        p.dot(x,p.joints[-1]+.007,8,8,'#898F92')
    p.put(number,.329 if latest else .349,194 if latest else 232,141,
          d.number,'#CED3D8' if latest else INK,INK if latest else PAPER,
          '#BBC3CC',style='mercedes')
    if latest:
        p.put(drop,.528,152,172,'#02A99E')
        p.put(falcon,.647,180,111,INK)
        p.text('INEOS',.697,168,41,INK,'regular')
        p.put(pirelli,.731,147,30,INK)
        p.text('AKKODIS',.756,157,24,INK,'fast')
        p.put(sap,.787,139,61)
        p.put(badge,.835,125,125)
    else:
        p.put(drop,.552,170,182,'#00A69D')
        p.put(falcon,.655,194,119,INK)
        p.put(pirelli,.731,169,33,INK)
        p.text('AKKODIS',.795,162,28,INK,'fast')
        p.put(sap,.859,147,67)
        p.put(badge,.929,141,141)
        for x,t in ((-53,.963),(53,.963),(0,.975)):
            p.dot(x,t,5,5,'#242931')


def silver_edge(b,m,d,c):
    from paint.modern.brackley import amg
    late=d.year==2025
    # Meet the outer end of the turquoise band precisely at the shoulder.
    b.clear(INK)
    if late:
        b.path([(0,0),(.641,0),(.449,.257),(.274,.391),(0,.467)],c['base'])
    wrap(b,m,[(0,38),(.164,36),(.444,19),(.757,9),(.914,4),(.952,0)],INK)
    wrap(b,m,[(0,31),(.133,29),(.401,21),(.64,10),(.816,3),(.827,0)],c['accent'])
    amg(b,.158,.268,.136,.091,INK if late else PAPER,False)
    if not late:
        # The higher INEOS mark visible in the studio side photograph
        # belongs to the far endplate. Only the small burgundy flash
        # crosses the front suspension roots on the nose.
        b.path([(.247,.248),(.361,.222),(.613,.248),(.727,.297),
                (.716,.327),(.437,.301),(.272,.322)],'#8E1426')
    b.word('Einhell',.754,.336 if late else .407,.145,.131,
           'black',PAPER,angle=-6,stretch=True)


def peacock(p,t):
    # Six separate peacock feathers over the broadcast partner name.
    for sign in (-1,1):
        for j in range(3):
            cx=sign*(10+14*j)
            y=t+.0045*j
            p.dot(cx,y,16,19,INK)
            p.fig([(cx-7,y+.002),(cx+7,y+.002),
                   (sign*(1+3*j),t+.016-.0025*(2-j))],INK)
    p.text('CNBC',t+.024,106,28,INK,'black')


def mcl38(p,d,c):
    """Piastri, standard papaya. Two successive chevrons above the cooler."""
    from paint.modern.woking_22 import chrome, swoosh
    orange=c['base']
    dark='#191A21'
    p.clear(orange)
    # The papaya paint crosses the shoulder without a second dark separator.
    p.cap(arc((-112,.826),(-73,.815),(-49,.835),(0,.848))+
          arc((0,.848),(48,.836),(73,.815),(112,.826)),dark)
    p.cap([(-119,.904),(-73,.913),(0,.931),(73,.913),(119,.904)],INK)
    # Thin, almost vertical carbon strands in the final exposed tongue.
    for i in range(-23,24):
        x=i*4
        p.fig([(x,.933-.00025*abs(x)),(x+2,.999)],'#22232A',1.14)
    p.breaks('#92391D',False)
    p.fig([(-82,.228),(-84,.083),(-43,.057),(43,.057),(84,.083),(82,.228)],'#B95912',.9)
    p.fig([(-121,.45),(-119,.357),(-91,.333),(91,.333),(119,.357),(121,.45)],'#B95912',1.)
    p.put(number,.253,251,171,d.number,'#30313A',None,orange,style='squared')
    p.fig([(-80,.361),(80,.361),(80,.393),(-80,.393),(-80,.361)],INK,3)
    p.text('Hilton',.377,139,61,INK,'serif')
    p.text('FOR THE STAY',.407,143,23,INK,'bold')
    for s in (-1,1):
        p.dot(113*s,.52,21,35,'#9D4512')
        p.dot(113*s,.52,17,31,INK)
        p.dot(113*s,.518,6,6,'#ECF4FF')
    p.text('alteryx',.542,162,43,INK,'regular')
    p.text('webex',.594,154,40,INK,'round')
    p.text('by CISCO',.607,76,15,INK)
    p.dot(0,.662,141,108,INK)
    p.dot(0,.662,137,103,orange)
    p.text('Estrella',.655,109,31,INK,'serif')
    p.text('Galicia',.67,101,30,INK,'serif')
    p.dot(0,.638,23,23,INK)
    p.text('0,0',.68,25,11,orange)
    p.text('FxPro',.717,132,51,INK,'serif')
    peacock(p,.751)
    p.put(pirelli,.812,118,26,INK)
    p.put(chrome,.879,100,100)
    p.put(swoosh,.949,71,41,orange)


def woking_edge(b,m,d,c):
    ink=c['dark']
    b.clear(ink)
    b.path([(0,0),(.35,0),(.331,.213),(.181,.412),(0,.423)],'#191B20')
    wrap(b,m,[(0,28),(.224,22),(.489,21),(.817,12),(.938,7)],'#191A21')
    wrap(b,m,[(0,10),(.222,8),(.612,8),(.723,5),(.826,0)],c['base'])
    b.word('DP WORLD',.186,.238,.172,.093,'bold',PAPER,stretch=True)
    b.word("JACK DANIEL’S",.705,.341,.21,.182,'serif',PAPER,angle=-9,stretch=True)


def vf23(p,d,c):
    """Hülkenberg's white spine, red reveal and arrow-shaped lower tip."""
    from paint.modern.kannapolis import crest, square
    from paint.modern.marks import haas
    white,red=c['second'],c['accent']
    p.clear(white)
    p.sides(arc((5,0),(11,.433),(5,.552),(18,.878)),red)
    p.cap([(-134,.857),(-81,.872),(0,.899),(81,.872),(134,.857)],red)
    p.cap(arc((-109,.941),(-42,.948),(-35,.963),(0,.97))+
          arc((0,.97),(35,.963),(42,.948),(109,.941)),INK)
    p.fig([(-142,0),(142,0),(105,.088),(0,.103),(-105,.088)],red)
    p.fig([(-124,0),(124,0),(94,.079),(0,.093),(-94,.079)],INK)
    p.breaks('#8B8986')
    # Printed monochrome arrow and small caution roundel below the fairing.
    p.put(warning,.088,139,34,x=-64)
    p.put(exchange,.218,162,162)
    p.text('MoneyGram',.274,249,45,INK,'italic')
    p.put(square,.356,183,158,red)
    p.put(number,.54,242,164,d.number,'#16171B',white,white,.171)
    p.put(haas,.667,186,45,INK)
    p.put(pirelli,.738,163,36,INK)
    p.fig([(-123,.754),(-77,.757),(-36,.759),(36,.759),(77,.757),(123,.754)],'#9A9C9F',1.)
    p.text('HANTEC',.79,143,31,INK)
    p.text('MARKETS',.803,143,26,INK,'regular')
    p.fig([(-64,.836),(63,.836),(63,.849),(-64,.849)],'#A82E27')
    p.text('CHIPOTLE',.842,111,22,PAPER)
    p.put(crest,.927,88,88,red,white)


def vf23_edge(b,m,d,c):
    b.clear(c['dark'])
    wrap(b,m,[(0,68),(.149,65),(.411,37),(.753,23),(.892,41),(.926,94),
              (.948,116)],c['accent'])
    wrap(b,m,[(0,59),(.211,43),(.391,29),(.708,16),(.835,3),(.855,0)],c['second'])
    b.oval(.699,.395,.039,.127,PAPER)
    b.word('FIA',.699,.39,.057,.091,'black',INK,stretch=True)


def vf22(p,d,c):
    """Early Magnussen white 20. The rounded inset predates the MoneyGram panel."""
    from paint.modern.kannapolis import crest, square
    from paint.modern.marks import haas
    white,red,blue,dark=d.art['colors']
    p.clear(white)
    p.sides(arc((0,.241),(34,.268),(19,.411),(13,.646))+
            arc((13,.646),(11,.722),(7,.795),(16,.826)),red)
    p.cap(arc((-112,.791),(-112,.864),(112,.864),(112,.791)),red)
    p.cap(arc((-109,.897),(-81,.924),(81,.924),(109,.897)),INK)
    p.breaks('#999B9D')
    p.put(warning,.081,133,35,x=-84)
    p.put(square,.284,177,168,red)
    p.fig([(-87,.341),(87,.341),(87,.414),(-87,.414)],'#184CAC')
    p.text('1&1',.378,137,89,PAPER,'black')
    p.put(number,.55,228,162,d.number,red,white,white,.153)
    p.put(haas,.663,197,47,INK)
    p.put(pirelli,.736,126,31,INK,x=-36)
    p.text('150',.736,65,33,INK,'italic',x=67)
    p.put(crest,.953,79,79,INK,PAPER)


def vf22_edge(b,m,d,c):
    white,red,_,dark=d.art['colors']
    b.clear(dark)
    wrap(b,m,[(0,125),(.217,109),(.342,82),(.627,53),(.809,42),
              (.884,67),(.895,90),(.897,0)],red)
    wrap(b,m,[(0,114),(.103,87),(.21,37),(.241,0)],white)


def vf_grid(p,d,c):
    """2024–25. The V at the scuttle and the lower red return are separate."""
    from paint.modern.kannapolis import crest,square
    from paint.modern.marks import usa,playngo
    from paint.modern.haas_23 import orion
    from paint.modern.nosemarks22 import gazoo,mphasis
    late=d.year==2025
    red,white=c['accent'],c['base'] if late else c['second']
    black='#151619'
    p.clear(white)
    # Inner charcoal panel follows the change in nose section. Leave the
    # white outline intact on each side as the panel turns under the tip.
    for n,ink in enumerate((red,black)):
        y=(.668 if late else .872)-n*.019
        line=[(p.profile.half(t)-gap,t) for t,gap in
              ((0,6),(.231,6),(.389,7),(.511,9+4*n),
               (y-.059,14+9*n),(y-.018,15+10*n))]
        p.fig([(-x,t) for x,t in line]+[(0,y)]+line[::-1],ink)
    for n,ink in enumerate((red,INK,white)):
        w=124-8*n
        y=(.224 if late else .208)-.009*n
        p.fig([(-169,0),(169,0),(w,y-.021),(0,y),(-w,y-.021)],ink)
    p.breaks('#616268',False)
    p.put(warning,.091,118,32,x=-121)
    if late:
        p.put(exchange,.266,143,143)
        p.text('MoneyGram',.308,198,28,PAPER,'italic')
        p.put(number,.346,201,133,d.number,white,None,black,style='haas')
        p.put(usa,.511,174,90)
        p.put(square,.589,160,149,red)
        p.put(gazoo,.699,171,45)
        p.put(orion,.737,160,37)
        p.put(mphasis,.778,149,42)
        p.put(pirelli,.816,147,32,INK)
        p.text('COMMSCOPE',.848,143,19,INK,'regular')
        p.put(playngo,.884,136,35)
        p.put(exchange,.925,84,84)
        p.put(crest,.967,52,52,white,red)
    else:
        p.put(exchange,.252,143,143)
        p.text('MoneyGram',.298,206,33,PAPER,'italic')
        p.put(number,.361,253,156,d.number,white,None,black,style='haas')
        p.put(square,.553,177,164,red)
        p.put(usa,.657,175,89)
        p.put(pirelli,.739,152,34,PAPER)
        p.fig([(-84,.785),(84,.785),(84,.807),(-84,.807)],PAPER)
        p.fig([(-81,.786),(81,.786),(81,.806),(-81,.806)],'#A91F24')
        p.text('CHIPOTLE',.796,142,24,PAPER)
        p.put(crest,.921,101,101,white,red)


def vf26(p,d,c):
    from paint.modern.kannapolis import crest,square
    from paint.modern.haas_23 import orion
    from paint.modern.nosemarks22 import gazoo,mphasis
    from paint.modern.marks import ic,playngo,usa
    white,red,grey,black=d.art['colors']
    p.clear(white)
    p.fig([(-211,0),(211,0),(145,.271),(0,.302),(-145,.271)],INK)
    p.fig([(-167,0),(167,0),(91,.271),(0,.289),(-91,.271)],grey)
    p.fig([(-135,.16),(-95,.274),(0,.298),(95,.274),(135,.16),
           (109,.305),(0,.334),(-109,.305)],red)
    p.sides(arc((4,.003),(4,.331),(4,.758),(2,.94)),red)
    p.breaks('#858589',False)
    p.put(warning,.091,97,32,x=-135)
    p.put(gazoo,.368,231,56)
    p.put(number,.511,224,164,d.number,black,None,white,.014,style='haas')
    p.put(usa,.579,156,76)
    p.put(square,.644,149,131,red)
    p.put(ic,.707,151,72,INK,legend=True)
    p.text('ZOOMEX',.749,153,29,INK,'fast')
    p.fig([(-73,.778),(-45,.778),(-45,.794),(-60,.799),(-73,.794)],INK)
    p.text('U',.787,17,26,PAPER,'serif',x=-59)
    p.text('UChicago',.781,103,19,INK,x=18)
    p.text('Medicine',.791,101,19,INK,x=17)
    p.put(orion,.825,142,31)
    p.put(mphasis,.852,139,39)
    p.put(pirelli,.88,131,31,INK)
    p.text('COMMSCOPE',.902,128,16,INK,'regular')
    p.text('An Amphenol Company',.91,111,12,INK,'regular')
    p.put(playngo,.944,125,37)
    p.put(crest,.978,48,48,white,red)


def vf_edge(b,m,d,c):
    white=c['second'] if d.year==2024 else c['base']
    b.clear(c['dark'])
    wrap(b,m,[(0,36),(.213,27),(.518,26),(.799,22),(.937,46),(.982,57),(1,3)],white)
    if d.year==2026:
        wrap(b,m,[(0,24),(.321,24),(.461,39),(.787,25),(.902,29),(.979,28),
                  (.994,12),(1,1)],c['second'])
        wrap(b,m,[(0,20),(.29,21),(.489,5),(.776,5),(.896,6),(.994,9),(1,0)],white)
    else:
        b.oval(.696,.395,.039,.127,PAPER)
        b.word('FIA',.696,.39,.057,.091,'black',INK,stretch=True)

def mcl36(p,d,c):
    """Ricciardo at Imola. Blue runs fully around the orange upper island."""
    from paint.modern.woking_22 import swoosh
    from paint.modern.nosemarks22 import dell
    orange,grey,cyan,carbon=d.art['colors']
    p.clear(orange)
    for shade,extra,dy in [(grey,4,0),(cyan,0,.002)]:
        p.sides(arc((34+extra,0),(27+extra,.276),(16+extra,.419),(12+extra,.792)),shade)
        p.cap(arc((-102,.776+dy),(-98,.815+dy),(98,.815+dy),(102,.776+dy)),shade)
    p.cap(arc((-106,.877),(-85,.914),(85,.914),(106,.877)),grey)
    p.cap(arc((-105,.909),(-75,.944),(75,.944),(105,.909)),INK)
    p.breaks('#873D11')
    p.fig([(-82,.166),(-82,.116),(-55,.084),(55,.084),(82,.116),(82,.166)],'#B85618',1.)
    p.text('gopuff',.235,223,63,INK)
    p.put(number,.344,183,187,d.number,cyan,None,orange,style='mercedes')
    p.put(dell,.558,169,72,INK)
    p.fig([(-26,.607),(26,.607),(26,.62),(0,.62),(-8,.623),(-7,.62),(-26,.62),
           (-26,.607)],INK,2.)
    for x in (-9,9):
        p.dot(x,.613,5,8,INK)
    p.text('DataRobot',.64,163,27,INK)
    peacock(p,.686)
    p.put(pirelli,.752,130,27,INK)
    p.text('150',.77,78,25,orange,'bold',INK,2)
    for j in range(3):
        x1=59-31*j
        y=.85
        p.fig([(-56,y-.017+.005*j),(x1,y),(-56,y+.017-.005*j)],INK,7)
    p.put(swoosh,.943,71,35,orange)


def mcl36_edge(b,m,d,c):
    b.clear(c['dark'])
    wrap(b,m,[(0,91),(.227,64),(.425,32),(.729,26),(.807,24),(.872,28),(.895,0)],c['accent'])
    b.word('RICHARD MILLE',.147,.104,.239,.064,'bold',INK,stretch=True)
    b.word('Tezos',.142,.374,.158,.138,'regular',PAPER,stretch=True)
    wrap(b,m,[(.881,0),(.901,23),(.951,57),(1,8)],c['dark'])


def mcl40(p,d,c):
    from paint.modern.marks import spark
    from paint.modern.nosemarks22 import dell
    from paint.modern.woking_22 import swoosh
    orange,grey,cyan,carbon=d.art['colors']
    p.clear(orange)
    p.cap([(-123,.797),(-73,.797),(0,.827),(73,.797),(123,.797)],grey)
    p.cap(arc((-102,.881),(-71,.92),(71,.92),(102,.881)),carbon)
    p.fig([(-108,0),(-73,.056),(-31,.079),(31,.079),(73,.056),(108,0)],grey)
    p.breaks('#A8561C')
    p.put(warning,.091,96,39,x=91)
    p.fig([(-89,.235),(-89,.187),(-52,.124),(-33,.115),(33,.115),
           (52,.124),(89,.187),(89,.235)],'#AF5314',1.1)
    p.fig([(-83,.202),(83,.202),(83,.239),(-83,.239),(-83,.202)],INK,2.)
    p.text('Hilton',.221,139,62,INK,'serif')
    p.text('FOR THE STAY',.253,139,23,INK)
    p.fig(arc((-111,.319),(-111,.288),(111,.288),(111,.319))+
          arc((111,.319),(111,.349),(-111,.349),(-111,.319)),'#AB460D',1.1)
    p.fig([(-57,.314),(-57,.294),(3,.275),(26,.275),(26,.367),(-2,.367),(-2,.296)],grey)
    p.put(dell,.524,184,81,INK)
    p.text('Deloitte.',.582,178,42,INK,'black')
    p.text('webex',.632,179,42,INK,'regular')
    p.text('by CISCO',.648,89,13,INK)
    for n in range(8):
        a=n*pi/4
        x=-66+16*cos(a)
        y=.693+.0067*sin(a)
        p.dot(x,y,11,11,INK)
    p.text('rubrik',.693,111,41,INK,'regular',x=22)
    p.fig([(-77,.725),(77,.725)],INK,3.)
    p.text('DEWALT',.735,153,31,INK,'black')
    p.fig([(-77,.744),(77,.744)],INK,6.)
    p.put(pirelli,.781,134,29,INK)
    p.put(spark,.869,142,146)
    p.put(swoosh,.945,68,31,orange)


def mcl40_edge(b,m,d,c):
    b.clear(c['dark'])
    wrap(b,m,[(0,182),(.206,147),(.355,104),(.597,38),(.704,17),(.797,0)],c['base'])
    b.path([(0,.237),(.218,.264),(.309,.381),(.293,.468),(0,.437)],'#10234C')
    b.word('RICHARD MILLE',.147,.148,.247,.081,'bold',INK,stretch=True)
    b.word('DP WORLD',.163,.347,.191,.076,'bold',PAPER,stretch=True)
    b.word("Jack Daniel’s",.741,.337,.184,.174,'elegant',PAPER,angle=-11,stretch=True)


def w13(p,d,c):
    """Post-Bahrain car. The launch's black 44 and special AMG seal are absent."""
    from paint.modern.nosemarks22 import ftx
    metal=c['base']
    wash(p,[(0,metal),(.37,'#C6CED7'),(.762,'#D6DEE2'),(1,'#C2C5C6')])
    p.breaks('#707880',False)
    p.put(warning,.091,144,42)
    p.text('PETRONAS',.124,263,38,INK,'black')
    p.text('Syntium',.16,268,88,INK,'italic')
    p.fig([(-106,.273),(-76,.211),(-58,.194),(58,.194),
           (76,.211),(106,.273)],'#717882',1.3)
    for x in (-57,57):
        p.fig([(x,.21),(x,.275)],INK,5.)
    p.put(number,.342,272,168,d.number,'#EBFD27',INK,metal,.243,style='mercedes')
    p.put(drop,.536,174,197,'#00ABAB')
    p.put(ftx,.675,179,51,INK)
    p.text('AKKODIS',.724,169,28,INK,'fast')
    p.put(falcon,.781,163,93,INK)
    p.put(pirelli,.829,112,26,INK,x=-25)
    p.text('150',.829,49,26,INK,'italic',x=61)
    p.put(badge,.91,152,152)
    for x,t in ((-62,.957),(62,.957),(0,.975)):
        p.dot(x,t,5,5,'#222327')

def fw44(p,d,c):
    """Latifi. Back of the V is bare graphite, followed by two bright strokes."""
    blue,navy,cyan,carbon=d.art['colors']
    wash(p,[(0,navy),(.451,blue),(.897,'#183C9C'),(1,navy)])
    for ink,t in (('#ED2739',.563),(cyan,.536),('#24272D',.501)):
        p.fig([(-244,0),(244,0),(171,.372),(0,t),(-171,.372)],ink)
    p.sides(arc((9,.367),(14,.603),(18,.832),(11,.929)),carbon)
    p.cap(arc((-95,.882),(-99,.958),(99,.958),(95,.882)),carbon)
    p.put(warning,.072,149,43)
    p.fig([(-124,.223),(-116,.194),(-89,.183),(89,.183),(116,.194),
           (124,.223),(124,.263),(112,.283),(80,.29),(-80,.29),(-112,.283),
           (-124,.263),(-124,.223)],'#686B74',2.)
    p.breaks('#606773',False)
    p.put(number,.35,125,179,d.number,PAPER,None,carbon,style='mercedes')
    # Pax8 cloud with a fine white return.
    for ink,offset in ((PAPER,0),(navy,13)):
        for x,t,w,h in [(-38,.614,102,70),(21,.608,110,84),(66,.615,47,51)]:
            p.dot(x,t,w-offset,h-offset,ink)
    p.text('pax8',.613,105,24,PAPER)
    p.text('causaLens',.663,184,30,PAPER)
    p.text('*honibe',.712,181,37,PAPER)
    p.text('LAVAZZA',.757,164,32,PAPER,'black')
    p.put(pirelli,.801,146,34,PAPER)
    p.text('150',.825,97,32,navy,'bold',PAPER,3)
    p.dot(0,.874,142,58,PAPER)
    p.dot(0,.874,138,53,navy)
    p.text('SOFINA',.874,117,25,PAPER)
    p.fig([(-50,.964),(-33,.964),(-17,.976),(0,.963),(17,.976),
           (33,.964),(50,.964),(17,.985),(0,.973),(-17,.985)],cyan)


def fw44_edge(b,m,d,c):
    b.clear(c['dark'])
    b.word('DURACELL',.164,.286,.185,.157,'bold',PAPER,stretch=True)
    wrap(b,m,[(0,14),(.241,13),(.377,12),(.417,3),(.457,0)],'#24272D')


def fw45(p,d,c):
    from paint.modern.grove_22 import gulf
    from paint.modern.nosemarks22 import wf
    blue,navy,cyan,carbon=d.art['colors']
    wash(p,[(0,blue),(.384,'#1A53C2'),(.695,'#214CB7'),(.877,'#1B44A9'),(1,navy)])
    p.fig([(-222,0),(222,0),(172,.163),(0,.349),(-172,.163)],cyan)
    p.fig([(-221,0),(221,0),(172,.163),(0,.305),(-172,.163)],navy)
    p.put(warning,.084,138,42)
    p.fig([(-145,.375),(-140,.322),(-61,.299),(61,.299),(140,.322),
           (145,.375)],'#102971',1.3)
    p.breaks('#16265F',False)
    p.put(number,.525,221,167,d.number,PAPER,'#DB213A',blue,.095,'grove')
    p.put(gulf,.669,129,129)
    p.text('I N G E N U I T Y',.724,153,23,PAPER)
    p.text('COMMERCE',.738,109,19,PAPER)
    p.text('Jumeirah',.774,153,36,PAPER,'serif')
    p.text('HOTELS & RESORTS',.789,141,16,PAPER)
    p.text('Acronis',.825,157,33,PAPER,'regular')
    p.put(pirelli,.873,146,29,PAPER)
    p.cap(arc((-118,.916),(-73,.896),(73,.896),(118,.916)),navy)
    p.put(wf,.954,87,56,cyan)


def fw46(p,d,c):
    from paint.modern.grove_22 import gulf,komatsu
    from paint.modern.nosemarks22 import vast,wf
    navy,blue,white,carbon=d.art['colors']
    wash(p,[(0,navy),(.093,blue),(.573,'#174ABC'),(.88,'#174CAE'),(1,navy)])
    p.put(warning,.092,135,39)
    p.breaks('#112566',False)
    p.put(number,.315,237,157,d.number,PAPER,None,blue,.174,'grove')
    p.put(gulf,.536,157,157)
    p.put(komatsu,.674,182,32)
    p.text('I N G E N U I T Y',.727,151,23,PAPER)
    p.text('COMMERCE',.742,113,18,PAPER)
    p.put(vast,.793,162,43)
    p.put(pirelli,.867,143,32,PAPER)
    p.put(wf,.942,83,63,PAPER)
    williams_trim(p,'#E43237',white)


def williams_trim(p,outer,inner):
    """Fillets on the shoulders run into two separate rounded tip returns."""
    p.cap(arc((-93,.942),(-88,1.008),(88,1.008),(93,.942)),INK)
    for i,ink in enumerate((outer,inner)):
        t=.941-i*.003
        edge=[(9+i*5,0),(12+i*5,.317),(9+i*5,.571),(9+i*5,.788),
              (8+i*5,.902),(8+i*5,t)]
        p.sides(edge,ink,6)
        g=p.profile.half(t)-edge[-1][0]
        p.fig(arc((-g,t),(-g,.997-.003*i),(g,.997-.003*i),(g,t)),ink,6)


def fw48(p,d,c):
    from paint.modern.grove_22 import gulf,komatsu
    from paint.modern.nosemarks22 import keeper,vast,wf
    from paint.modern.y2026 import atlassian
    blue,white,cyan,carbon=d.art['colors']
    wash(p,[(0,'#1A3D8D'),(.391,'#2078C6'),(.812,blue),(1,'#193F83')])
    p.put(warning,.071,91,36,x=89)
    p.put(atlassian,.143,153,141,PAPER)
    p.text('ATLASSIAN',.184,156,22,PAPER)
    p.fig([(-123,.277),(-112,.288),(-90,.287),(-87,.275),
           (-102,.268),(-104,.273),(-116,.269)],PAPER)
    p.text('BARCLAYS',.28,179,35,PAPER,'serif',x=15)
    p.put(number,.357,221,174,d.number,PAPER,None,blue,.034,'grove')
    p.fig([(-114,.433),(-69,.44),(-114,.448),(-99,.44)],PAPER)
    p.text('BNY',.44,145,39,PAPER,'black',x=19)
    p.breaks('#123671',False)
    p.put(gulf,.601,148,148)
    p.put(komatsu,.681,174,31)
    p.text('betway',.734,143,33,PAPER)
    p.text('brillo',.784,131,41,PAPER)
    p.put(vast,.833,152,34)
    p.put(keeper,.877,159,27)
    p.put(pirelli,.918,134,25,PAPER)
    p.put(wf,.963,79,44,PAPER)
    williams_trim(p,'#BC6939',white)


def fw45_edge(b,m,d,c):
    wrap(b,m,[(.88,0),(.905,19),(.939,49),(.986,69),(1,9)],c['second'])


def fw46_edge(b,m,d,c):
    b.clear(c['dark'])
    wrap(b,m,[(0,17),(.193,13),(.388,8),(.784,5),(.92,2),(.941,0)],c['second'])
    b.word('Stephens',.164,.286,.185,.157,'serif',PAPER,stretch=True)


def fw48_edge(b,m,d,c):
    b.clear(c['dark'])
    wrap(b,m,[(0,149),(.243,122),(.392,53),(.582,17),(.776,11),(.904,7),(.94,0)],c['base'])
    b.word('brillo',.146,.146,.119,.101,'bold',PAPER,stretch=True)
    b.word('Stephens',.146,.347,.151,.117,'serif',PAPER,stretch=True)
    b.oval(.563,.321,.034,.099,PAPER)
    b.word('FIA',.563,.321,.051,.07,'black',INK,stretch=True)
    b.word('WILKINSON',.798,.441,.104,.073,'bold',PAPER,angle=-9,stretch=True)
    b.word('SWORD',.798,.513,.079,.053,'serif',PAPER,angle=-9,stretch=True)

def alfa_nose(p,d,c):
    from paint.modern.lettering import alfa,stake
    from paint.modern.nosemarks22 import amx,marelli
    from paint.modern.sauber_23 import lion,milan
    late=d.year==2023
    red=c['base']
    wash(p,[(0,'#991422'),(.283,red),(.574,'#CB1330'),(.903,'#A4112A'),(1,red)])
    p.sides(arc((21,0),(13,.281),(10,.621),(4,.931)),'#970F21')
    if not late:
        p.cap(arc((-111,.926),(-65,.909),(65,.909),(111,.926)),INK)
        p.cap(arc((-111,.93),(-65,.913),(65,.913),(111,.93)),PAPER)
    p.breaks('#76141E')
    p.put(warning,.069,107,33,x=-109)
    p.fig([(-42,.177),(-42,.103),(-36,.095),(36,.095),(42,.103),(42,.177),
           (32,.184),(-32,.184),(-42,.177)],'#841222',1.4)
    p.text('CURAM DOMI',.203,222,31,PAPER)
    p.text('cielo',.246,164,54,PAPER)
    if late:
        p.put(amx,.292,172,46,PAPER)
        p.put(number,.355,241,163,d.number,PAPER,None,red,.135,'hinwil')
        p.put(pirelli,.5,177,38,PAPER)
        p.text('Acce/eron',.534,167,29,PAPER,'italic')
        p.text('EVERDOME',.568,162,28,PAPER)
        p.text('Grupo',.599,93,24,PAPER,x=-32)
        p.text('Nossa',.612,89,24,PAPER,x=-32)
        for k in range(8):
            p.dot(43+17*cos(k*pi/4),.605+.007*sin(k*pi/4),11,11,PAPER)
        p.put(marelli,.666,109,91,PAPER)
        p.text('WHISTLEPIG',.707,161,29,PAPER,'serif')
        p.put(lion,.798,154,132,PAPER)
        p.put(stake,.879,169,61,PAPER)
        p.put(milan,.946,137,123,PAPER)
    else:
        p.text('MŌDERE',.286,162,29,PAPER,'regular')
        p.text('AMX',.317,166,43,PAPER)
        p.put(amx,.337,91,21,PAPER)
        p.put(number,.382,245,129,d.number,PAPER,None,red,.192,'hinwil')
        p.put(pirelli,.513,104,28,PAPER,x=-33)
        p.text('150',.513,51,28,PAPER,'regular',x=62)
        p.put(marelli,.576,185,132,PAPER)
        p.text('Acce/eron',.646,181,31,PAPER,'italic')
        p.text('EVERDOME',.68,157,24,PAPER)
        p.dot(-62,.717,38,38,PAPER)
        p.dot(-62,.717,29,29,'#C9152C')
        p.text('P',.717,14,18,PAPER,x=-62)
        p.text('P A T H',.717,113,30,PAPER,x=23)
        p.put(lion,.852,173,149,PAPER)
        p.put(alfa,.957,151,66,red)


def alfa_edge(b,m,d,c):
    b.clear(c['dark'])
    wrap(b,m,[(0,78),(.193,73),(.361,35),(.519,21),(.781,18),(.899,17),
              (.978,37),(1,5)],'#970F21')
    if d.year==2022:
        wrap(b,m,[(.923,0),(.93,26),(.983,59),(1,9)],PAPER)
    b.word('WEB',.081,.093,.079,.081,'regular',PAPER,stretch=True)
    b.word('REBELLION',.223,.089,.147,.079,'regular',PAPER,stretch=True)
    b.word('Acce/eron',.168,.371,.211,.113,'italic',PAPER,stretch=True)


def kick_front(p,d,c):
    from paint.modern.lettering import stake
    from paint.modern.nosemarks22 import amx,marelli
    from paint.modern.sauber_23 import lion,kick
    dark,green,white,carbon=d.art['colors']
    late=d.year==2025
    p.clear(green)
    if late:
        wash(p,[(0,'#14D81C'),(.298,green),(.72,'#3AEB0F'),(1,'#29DD0D')])
        p.fig([(-162,.39),(-144,.257),(-108,.231),(108,.231),
               (144,.257),(162,.39)],'#0B9C1F',1.)
    else:
        widths=[(p.profile.half(t)-gap,t) for t,gap in [(0,57),(.096,54),(.103,29),
                (.357,17),(.528,14),(.718,14),(.817,12)]]
        curve=arc((-widths[-1][0],.817),(-55,.836),(55,.836),(widths[-1][0],.817))
        p.fig([(-x,t) for x,t in widths]+curve+widths[::-1],dark)
    p.breaks('#12381F',False)
    p.put(warning,.083,96,39,x=-137)
    if late:
        p.text('cielo',.219,161,49,INK)
        p.put(number,.341,189,159,d.number,INK,None,green,.167,'hinwil')
        p.put(pirelli,.503,173,39,INK)
        p.text('Libertex',.539,144,31,INK,x=17)
        p.fig([(-92,.534),(-55,.534),(-55,.537),(-89,.541),(-89,.542),
               (-54,.541),(-54,.544),(-92,.544)],INK)
        p.text('FIX',.584,143,53,INK,'black')
        p.text('NETWORK',.602,137,21,INK)
    else:
        p.text('cielo',.226,159,47,PAPER)
        p.put(amx,.286,184,47,PAPER)
        p.put(number,.354,238,167,d.number,green,None,dark,.182,'hinwil')
        p.put(pirelli,.502,164,38,PAPER)
        p.text('Acce/eron',.539,158,29,PAPER,'italic')
        p.text('EVERDOME',.571,145,28,PAPER)
        p.put(marelli,.615,117,86,PAPER)
    p.put(lion,.733,151,141,INK if late else PAPER)
    if late:
        # Keep the white signature readable over acid green.
        for x,t in ((-4,.798),(4,.798),(0,.796),(0,.8)):
            stake(p,*p.at(x,t),137/p.WIDTH,61/p.length,INK)
    p.put(stake,.798,137,61,PAPER)
    p.put(kick,.885,121,112,INK)
    p.text('SAUBER',.949,116,29,INK,'fast')
    for s in (-1,1):
        p.dot(62*s,.965,4,4,INK)


def kick_edge(b,m,d,c):
    late=d.year==2025
    if late:
        wash(b,[(0,c['second']),(.242,'#0CB923'),(.434,'#07561C'),(.479,c['base']),(1,c['dark'])])
        b.word('MASCOT',.148,.278,.168,.088,'bold',INK,stretch=True)
        b.word('WORKWEAR',.148,.365,.168,.068,'bold',INK,stretch=True)
    else:
        b.clear(c['base'])
        edge=arc((0,.572),(.338,.468),(.609,.451),(1,.691))
        b.path(edge,c['second'],.039)
        b.word('Acce/eron',.174,.33,.204,.123,'italic',PAPER,stretch=True)
    wrap(b,m,[(0,55),(.229,46),(.496,39),(.716,27),(.844,37),(.935,57),
              (.987,43),(1,6)],c['second'])
    if late:
        b.word('WEB',.128,.074,.063,.029,'regular',INK,stretch=True)
        b.word('E Y E W E A R',.128,.109,.104,.022,'regular',INK,stretch=True)
    else:
        b.word('WEB',.094,.075,.069,.056,'bold',INK,stretch=True)
        b.word('REBELLION',.234,.076,.146,.052,'regular',INK,stretch=True)

def a522(p,d,c):
    from paint.modern.marks import alpine
    from paint.modern.enstone import windows
    from paint.modern.nosemarks22 import b_icon
    blue,pink,navy,black=d.art['colors']
    wash(p,[(0,'#2AA2E4'),(.312,'#379DE2'),(.862,'#247FD1'),(1,navy)])
    for lo,hi,w in ((.086,.278,91),(.923,.988,64)):
        for j,ink in enumerate(('#62B8FA',PAPER,'#E32F38')):
            a=w*(j/3-.5)
            p.fig([(a,lo),(a+w/3,lo),(a+w/3,hi),(a,hi)],ink)
    p.fig([(-171,.326),(-148,.294),(-99,.275),(99,.275),
           (148,.294),(171,.326)],'#1566A8',1.)
    p.breaks('#15558F',False)
    p.put(number,.352,229,169,d.number,pink,PAPER,blue,style='enstone')
    p.put(b_icon,.53,52,48,PAPER,x=-74)
    p.text('BWT',.53,137,37,PAPER,'black',x=33)
    p.dot(-48,.609,93,76,PAPER)
    p.text('R C I',.609,67,22,blue,'bold',x=-48)
    for k,line in enumerate(('BANK','AND','SERVICES')):
        p.text(line,.6+.009*k,len(line)*11,17,PAPER,x=13+len(line)*5.5)
    p.put(pirelli,.668,171,31,PAPER)
    p.text('150',.687,103,34,PAPER,'italic')
    p.text('M A N D I A N T',.731,169,24,PAPER)
    p.put(windows,.763,162,28,PAPER)
    p.text('MAPFRE',.797,155,27,PAPER,'black')
    p.fig([(-78,.819),(80,.819),(75,.839),(-78,.839)],PAPER)
    p.text('Castrol',.829,121,31,blue,'fast',x=10)
    p.put(alpine,.875,121,61,PAPER)
    p.text('A522',.908,62,18,PAPER)


def a524(p,d,c):
    from paint.modern.enstone import windows
    from paint.modern.marks import alpine,bwt
    from paint.modern.nosemarks22 import b_icon
    graphite,blue,pink,carbon=d.art['colors']
    p.clear('#202631')
    # The upper triangles interlock. Their outer edges follow the cockpit
    # shoulder. A narrow second strip starts below them at the axle.
    for a,col in enumerate(('#1745A7','#3188CF','#66C9F2','#A5E6FC','#EDF8FF')):
        v=.596-a*.094
        gap=106-19*a
        p.sides([(gap,0),(gap,.089),(gap-4,.193),(gap-28,.238),
                 (max(gap-23,5),v-.038),(-2,v)],col)
    p.sides([(18,.529),(23,.684),(16,.827),(8,.876)],'#18479B')
    p.fig([(-144,.866),(-42,.881),(0,.888),(42,.881),(144,.866),
           (119,.961),(0,.984),(-119,.961)],'#0878CC')
    p.breaks('#444A55',False)
    p.put(bwt,.063,292,76,'#12318B',PAPER,angle=180)
    p.text('A L P I N E',.201,363,49,PAPER,'bold',angle=90)
    p.put(number,.338,251,161,d.number,pink,PAPER,graphite,style='enstone')
    p.put(b_icon,.618,47,45,'#0E3489',PAPER,x=-73)
    p.put(bwt,.618,136,35,'#0E3489',PAPER,x=25)
    p.text('BRB',.659,114,33,PAPER,'fast',x=18)
    for j in range(3):
        p.fig([(-74,.652+j*.005),(-42,.652+j*.005),(-38,.656+j*.005),
               (-70,.656+j*.005)],PAPER)
    p.text('M O B I L I Z E',.691,161,22,PAPER)
    p.text('FINANCIAL SERVICES',.705,163,14,PAPER)
    p.put(pirelli,.74,173,33,PAPER)
    p.put(windows,.782,171,34,PAPER)
    p.dot(-65,.824,38,38,PAPER)
    p.text('Castrol',.824,118,32,PAPER,'italic',x=18)
    p.put(alpine,.918,134,61,PAPER)
    p.text('A524',.958,68,17,PAPER)


def a524_edge(b,m,d,c):
    from paint.modern.marks import tricolour
    b.clear(c['dark'])
    wrap(b,m,[(0,45),(.15,36),(.24,17),(.412,8),(.55,0)],'#2580C2')
    b.word('A L P I N E',.174,.274,.229,.104,'regular',PAPER,stretch=True)
    tricolour(b,.168,.364,.169,.021,('#173C9A',PAPER,'#E62634'))
    wrap(b,m,[(.864,0),(.89,11),(.946,8),(.96,0)],'#0878CC')


def a526(p,d,c):
    from paint.modern.marks import alpine,bwt,eni,msc
    from paint.modern.nosemarks22 import b_icon,colapinto
    blue,pink,white,black=d.art['colors']
    dark='#081636'
    wash(p,[(0,'#FF83BF'),(.352,'#FF92C7'),(.796,pink),(1,'#FC62A6')])
    p.sides(arc((17,0),(13,.357),(12,.574),(11,.783)),dark)
    p.cap(arc((-104,.767),(-85,.865),(85,.865),(104,.767)),dark)
    p.cap(arc((-111,.776),(-94,.876),(94,.876),(111,.776)),'#0360B6')
    p.cap(arc((-97,.934),(-75,.984),(75,.984),(97,.934)),INK)
    for s in (-1,1):
        p.put(bwt,.058,124,39,dark,None,x=s*109,angle=180+s*19)
    p.put(warning,.095,94,34,x=89)
    p.text('A L P I N E',.154,273,31,dark,'bold',angle=-90)
    p.fig([(-122,.398),(-125,.26),(-64,.162),(-28,.155),(28,.155),(64,.162),
           (125,.26),(122,.398),(-122,.398)],'#BD4678',1.2)
    if str(d.number)=='43':
        p.put(colapinto,.331,191,169,INK)
    else:
        p.put(number,.331,191,169,d.number,INK,None,pink)
    p.breaks('#AB3668',False)
    for s in (-1,1):
        x=s*(p.profile.half(.467)-11)
        p.dot(x,.466,25,25,'#AEC717')
        p.dot(x,.466,14,14,INK)
    p.put(b_icon,.548,60,74,dark,PAPER)
    p.put(bwt,.59,161,54,dark,PAPER)
    p.fig([(-76,.655),(-53,.629),(-26,.655),(-40,.655),(-53,.643),(-65,.655)],INK)
    p.text('ARCTIC',.637,82,17,INK,x=23)
    p.text('WOLF',.647,68,17,INK,x=25)
    p.put(pirelli,.684,161,34,INK)
    p.put(msc,.726,152,34,INK,pink)
    p.put(eni,.768,145,58,INK)
    p.put(alpine,.892,129,66,PAPER)


def a526_edge(b,m,d,c):
    b.clear(c['dark'])
    wrap(b,m,[(0,94),(.17,78),(.291,42),(.677,28),(.843,13),
              (.899,26),(.922,39),(.954,0)],c['base'])
    wrap(b,m,[(0,23),(.315,17),(.702,14),(.772,3),(.782,0)],'#081636')
    b.word('MOSER WATCH',.089,.188,.132,.096,'regular',PAPER)
    b.word('eToro',.772,.321,.137,.148,'round',PAPER)

def silverstone_front(p,d,c):
    """AMR22 and AMR24. The 2024 launch renders omit the racing number."""
    from paint.modern.green import british,peroni
    from paint.modern.marks import wings,valvoline
    from paint.modern.nosemarks22 import aramco_star
    green,shade,line,dark=d.art['colors']
    late=d.year==2024
    wash(p,[(0,'#005957'),(.282,green),(.663,'#037572'),(.926,'#01524D'),(1,dark)])
    p.breaks('#024240',False)
    p.put(warning,.068,93,43,x=114)
    p.text('cognizant',.117,288,54,PAPER,'regular')
    p.text('BOMBARDIER',.164,224,31,PAPER,'black')
    p.fig([(-142,.343),(-138,.241),(-58,.184),(58,.184),
           (138,.241),(142,.343)],'#034545',1.2)
    if late:
        p.put(number,.344,202,163,d.number,PAPER,None,green,style='silverstone')
        p.cap(arc((-111,.887),(-94,.984),(94,.984),(111,.887)),INK)
        nexgen(p,.549)
        p.text('V E L O C I T Y',.602,164,22,PAPER)
        p.text('BLACK',.616,102,22,PAPER)
        p.dot(0,.643,26,26,PAPER)
        p.dot(0,.646,15,15,green)
        p.text('servicenow',.66,163,29,PAPER,'regular')
        p.text('NetApp',.7,161,39,PAPER)
        p.text('Regent',.74,141,33,PAPER,'elegant')
        p.text('S E V E N   S E A S   C R U I S E S',.757,157,12,PAPER,'regular')
        p.put(pirelli,.79,159,33,PAPER)
        p.put(valvoline,.842,154,91,stacked=True)
        p.put(wings,.898,127,33,'#005653',PAPER)
        p.put(british,.931,45,21)
    else:
        p.put(number,.547,142,163,d.number,PAPER,None,green,style='silverstone')
        p.put(peroni,.647,186,87)
        p.text('SentinelOne',.707,174,31,PAPER)
        p.text('NetApp',.75,171,34,PAPER)
        p.put(pirelli,.79,113,28,PAPER,x=-32)
        p.text('150',.79,54,24,PAPER,'regular',x=61)
        p.dot(-31,.824,26,26,PAPER)
        p.dot(-31,.824,14,14,green)
        p.text('IFS',.824,57,31,PAPER,x=21)
        p.put(aramco_star,.875,76,76)
        p.text('aramco',.902,87,16,PAPER,'round')
        p.put(wings,.938,122,34,'#005653',PAPER)
        p.put(british,.969,49,22)


def nexgen(p,t):
    for k in (-1,1):
        p.dot(k*5,t-.031,37,35,PAPER)
        p.dot(k*5,t-.031,26,25,'#006961')
    p.text('NexGen',t,173,37,PAPER)


def amr26(p,d,c):
    from paint.modern.marks import wings,valvoline
    from paint.modern.nosemarks22 import honda
    green,graphite,lime,dark=d.art['colors']
    wash(p,[(0,'#065951'),(.17,'#057979'),(.483,green),(.776,'#026964'),(1,'#064946')])
    p.cap(arc((-114,.897),(-101,.96),(101,.96),(114,.897)),dark)
    p.breaks('#00534F',False)
    p.put(warning,.077,84,38,x=119)
    p.text('cognizant',.123,286,56,PAPER,'regular')
    p.fig([(-139,.399),(-139,.25),(-52,.148),(52,.148),
           (139,.25),(139,.399)],'#00534F',1.6)
    p.fig([(-24,.266),(-6,.247),(0,.254),(6,.247),(24,.266),(14,.266),
           (5,.257),(0,.264),(-5,.257),(-14,.266)],PAPER)
    p.text('MAADEN',.28,175,25,PAPER)
    p.put(number,.345,212,159,d.number,'#EBF737',None,green,style='silverstone')
    p.put(honda,.509,119,82)
    p.text('Honda',.541,118,22,PAPER)
    nexgen(p,.679)
    p.text('xerox',.725,175,38,PAPER,'regular')
    p.text('NetApp',.765,168,39,PAPER)
    p.put(pirelli,.808,157,33,PAPER)
    p.put(valvoline,.855,156,98,stacked=True)
    p.put(wings,.91,146,39,'#005653',PAPER)
    p.text('CW',.957,66,34,PAPER,'fast')


def amr24_edge(b,m,d,c):
    from paint.modern.marks import wings
    early=d.year==2022
    b.clear(c['dark'])
    ridge=[(0,194),(.123,167),(.236,154),(.431,141),(.632,133),
           (.715,122),(.852,91),(.894,72),(.946,65),(1,0)]
    wrap(b,m,ridge,c['accent'])
    wrap(b,m,[(t,max(0,h-(15 if early else 8))) for t,h in ridge],c['base'])
    wings(b,.154,.247,.233,.208,c['base'],c['accent'] if early else PAPER)
    b.oval(.57,.306,.031,.087,PAPER)
    b.word('FIA',.57,.304,.045,.051,'black',INK,stretch=True)
    if not early:
        wrap(b,m,[(.893,0),(.925,23),(.969,65),(1,9)],INK)


def amr26_edge(b,m,d,c):
    wrap(b,m,[(.921,0),(.945,35),(.977,73),(1,8)],c['dark'])

def at03(p,d,c):
    """The race nose has white hairlines all the way to its rounded front."""
    from paint.modern.faenza_20 import orbit,alpha
    navy,white,red,carbon=d.art['colors']
    wash(p,[(0,'#2C3548'),(.297,navy),(.874,'#212C42'),(1,'#192639')])
    for offset,pen in ((12,7),(23,3)):
        t=.917
        line=[(offset,0),(offset,.192),(offset,.357),(offset,.531),
              (offset,.663),(offset,.821),(offset,t)]
        p.sides(line,white,pen)
        w=p.profile.half(t)-offset
        p.fig(arc((-w,t),(-w,.992-offset*.00041),
                  (w,.992-offset*.00041),(w,t)),white,pen)
    p.put(warning,.087,109,38,x=93)
    p.breaks('#556174',False)
    p.fig([(-84,.303),(-64,.162),(-31,.151),(31,.151),
           (64,.162),(84,.303)],'#556174',2.)
    p.put(number,.344,191,166,d.number,PAPER,None,navy,style='silverstone')
    p.text('HRC',.509,161,39,PAPER,'fast')
    p.fig([(-82,.508),(82,.508)],navy,3.)
    p.text('Honda RACING',.525,163,14,PAPER,'italic')
    p.text('ICM',.564,187,47,PAPER,'black')
    p.text('TRADER',.579,71,13,PAPER,x=52)
    p.text('Q  Rapid',.622,167,34,PAPER,'bold')
    p.text('ZIBA',.678,159,38,PAPER,'black')
    p.text('MECHANICAL',.694,154,17,PAPER)
    p.put(pirelli,.749,101,26,PAPER,x=-27)
    p.text('150',.749,43,22,PAPER,x=54)
    p.fig([(-71,.791),(71,.791),(65,.798),(71,.804),(-71,.804),(-66,.798)],PAPER)
    p.text('RAVENOL',.798,117,19,navy,'black')
    p.text('fantom',.85,116,29,PAPER)
    p.dot(0,.889,62,34,PAPER)
    p.text('FIA',.889,45,19,navy,'black')
    p.put(orbit,.932,55,33,PAPER,navy)
    p.put(alpha,.944,68,11,PAPER)


def at03_edge(b,m,d,c):
    b.clear(c['second'])
    for i,name in enumerate(('FASHION','MEETS','FUNCTION')):
        b.word(name,.129,.222+i*.083,.137,.073,'bold',INK,stretch=True)
    wrap(b,m,[(0,28),(.286,32),(.467,17),(.727,16),(.92,39),(.977,84),(1,8)],c['base'])


class Shoulder:
    """Continue the same vector over the UV cut between the nose and the tub.

    Input x is the fitted fore-aft fraction. Input y is the distance around
    the section from its top shoulder in mm, negative on the upper surface.
    """
    def __init__(self,brush,profile,sign):
        self.b=brush
        self.m=profile
        self.sign=sign

    def path(self,points,ink,width=None):
        def place(t,v):
            # The tail runs lower on the outside wall. Only a short arc
            # reaches the crown, clear of the Pirelli and Octave lettering.
            v+=57*max(0,min(1,(.723-t)/.077))**1.23
            if v>0:
                v*=.844 if t<.69 else .92
            if self.sign:
                return self.b.at(self.sign*(self.m.half(t)+v),t)
            pos=self.m.drop(t,max(0.,v))
            # Extend the polygon beyond the top edge of the side island.
            return t, (pos if v>=0 else v/192.)
        curve=[]
        prev=points[-1] if width is None else points[0]
        for x,y in points:
            u,v=prev
            steps=int(max(abs(x-u)/.006,abs(y-v)/12))+1
            for k in range(1,steps+1):
                curve.append(place(u+(x-u)*k/steps,v+(y-v)*k/steps))
            prev=(x,y)
        self.b.path(curve,ink,.562*width/(self.m.height if self.sign else 197) if width else None)


# Tip entry and exit, flank illustration centre, vertical drop and size in mm.
FIELDS = {
    '2022-red-bull-rb18': (.732,.967,.695,25,206),
    '2025-racing-bulls-vcarb-02': (.736,.979,.704,31,218),
    '2026-racing-bulls-vcarb-03': (.733,.962,.704,29,235),
}


def charging_tip(b,m,d,top):
    from paint.modern.charging import bull
    s,e,t,drop_mm,h=FIELDS[d.id]
    yellow=d.art['colors'][2]
    red='#ED192D' if d.year!=2022 else '#EB302E'
    if top:
        b.cap([(-129,s),(129,s)],yellow)
        w=m.half(e-.017)
        b.cap(arc((-w,e-.017),(-w,e+.009),(w,e+.009),(w,e-.017)),INK)
    else:
        b.rect(e-.102,0,1,1,INK)
        wrap(b,m,[(s-.025,0),(s+.023,89),(s+.083,124),(e-.108,104),
                  (e-.07,89),(e-.043,69),(e-.028,46),(e-.022,31),
                  (e-.018,18),(e-.017,0)],yellow)
    for sign in ((-1,1) if top else (0,)):
        bull(Shoulder(b,m,sign),t,drop_mm,.223,h,red,yellow,.034)


def rb18(p,d,c):
    from paint.modern.charging import mobil,oracle,pair,red_type,tag,verstappen
    from paint.modern.nosemarks22 import athlete
    blue,red,yellow,black=d.art['colors']
    wash(p,[(0,'#232E47'),(.333,blue),(.663,'#19233A'),(1,blue)])
    p.put(red_type,.045,218,49,'#F43D24',angle=180)
    p.put(pair,.096,247,89,'#ED2C2F',yellow)
    for s in (-1,1):
        p.put(athlete,.049,51,43,PAPER,x=s*166)
    p.put(warning,.13,87,32,x=112)
    p.put(oracle,.155,236,33)
    p.put(tag,.216,169,137)
    p.fig([(-142,.415),(-132,.33),(-55,.297),(55,.297),(132,.33),(142,.415)],
          '#444B60',4.)
    p.breaks('#414B60',False)
    p.put(verstappen,.364,138,179,d.number,'#FA4021')
    p.text('Cash App',.501,155,28,PAPER)
    p.text('citrix',.539,149,48,PAPER,'regular')
    p.text('tz Tezos',.576,154,33,PAPER)
    p.fig([(-71,.624),(-43,.596),(-14,.624),(-29,.624),(-43,.611),(-57,.624)],PAPER)
    p.text('ARCTIC',.604,88,17,PAPER,x=36)
    p.text('WOLF',.616,76,19,PAPER,x=34)
    p.put(pirelli,.654,97,24,PAPER,x=-27)
    p.text('150',.654,44,21,PAPER,x=49)
    p.text('infinitum',.679,141,25,PAPER)
    p.put(mobil,.707,123,31,PAPER,one=True,reversed_out=True)
    charging_tip(p,p.profile,d,True)
    p.text('HRC',.889,82,28,blue,'fast')
    p.text('Honda RACING',.903,84,11,blue,'bold')
    p.dot(0,.935,67,26,blue)
    p.text('RBR',.935,42,16,red,'fast')


def rb_edge(b,m,d,c):
    b.rect(.561,0,1,1,c['base'])
    b.path([(.517,.294),(.592,.283)],'#E62736',.026)
    b.oval(.532,.493,.031,.083,PAPER)
    b.word('FIA',.532,.493,.046,.054,'black',INK,stretch=True)
    charging_tip(b,m,d,False)


def racing_front(p,d,c):
    from paint.modern.charging import cash,ford,pair,red_type,tudor
    from paint.modern.faenza_25 import visa
    from paint.modern.nosemarks22 import lawson
    white,blue,yellow,black=d.art['colors']
    later=d.year==2026
    violet='#121F98' if not later else '#142767'
    p.clear(white)
    if later:
        p.sides(arc((0,.237),(46,.3),(23,.539),(0,.68)),blue)
    p.put(red_type,.044,226,48,'#E52425',angle=180)
    p.put(pair,.091,226,83,'#E62425',yellow)
    p.put(warning,.121,83,33,x=117)
    p.put(visa,.159,184,54,violet)
    p.put(cash,.201,183,43,black)
    p.put(tudor,.249,49,48)
    p.text('TUDOR',.277,143,32,INK,'serif')
    p.breaks('#8B8C92',False)
    if later and str(d.number)=='30':
        p.put(lawson,.346,211,148,violet)
    else:
        p.put(number,.347,128,169,d.number,violet,None,white)
    p.put(visa,.506,193,56,INK)
    p.put(cash,.551,196,45,INK,INK)
    p.fig([(-89,.579),(-65,.577),(-61,.592),(-83,.592),(-89,.579)],INK,5.)
    p.text('dynatrace',.586,148,34,INK,'regular',x=15)
    if later:
        p.text('OCTAVE',.623,164,29,INK)
        p.put(pirelli,.66,148,32,INK)
        p.fig([(-58,.678),(58,.678),(58,.705),(-58,.705),(-58,.678)],INK,3.)
        p.text('NEFT',.692,83,29,INK,'black')
        p.text('V O D K A',.716,94,14,INK)
    else:
        p.put(pirelli,.633,157,31,INK)
        p.put(pair,.677,92,44,'#D81526',yellow)
        p.put(red_type,.702,104,26,'#D81526')
    charging_tip(p,p.profile,d,True)
    if later:
        p.put(ford,.922,83,37)
        p.text('RED BULL POWERTRAINS',.939,93,12,INK)
    else:
        p.text('HRC',.926,84,27,INK,'fast')
        p.text('Honda RACING',.94,88,10,INK)


def racing_edge(b,m,d,c):
    white,blue,yellow,dark=d.art['colors']
    b.rect(.51,0,1,1,CARBON)
    if d.year==2026:
        wrap(b,m,[(.514,43),(.62,39),(.683,0)],blue)
        wrap(b,m,[(.614,0),(.666,18),(.718,58),(.76,77),(.791,2)],white)
        b.oval(.552,.316,.028,.084,PAPER)
        b.word('FIA',.552,.316,.047,.067,'black',INK,stretch=True)
    else:
        wrap(b,m,[(.51,133),(.621,109),(.769,86),(.856,17),(.927,0)],white)
    charging_tip(b,m,d,False)

def sf24(p,d,c):
    """Leclerc at launch. No HP. Keep the Italian plaque above the extraction mark."""
    from paint.modern.scuderia import scallop,flame
    from paint.modern.maranello_20 import aws
    from paint.modern.nosemarks22 import leclerc,ferrari_emblem
    red,white,yellow,black=d.art['colors']
    wash(p,[(0,'#A31020'),(.271,red),(.681,'#D1172A'),(.93,red),(1,'#A90825')])
    p.put(warning,.087,87,28,x=-133)
    p.text('PERONI',.043,244,46,white,'serif',angle=180)
    p.text('N A S T R O  A Z Z U R R O',.027,213,17,white,angle=180)
    p.text('GENESYS',.123,231,51,white,'regular',x=22)
    for x,t,w in ((-123,.13,26),(-123,.121,26),(-119,.112,15)):
        p.dot(x,t,w,16,white)
        p.dot(x,t,w-8,8,red)
    for v,ink in ((.188,white),(.21,yellow)):
        p.fig([(-227,v),(227,v),(227,v+.015),(-227,v+.015)],ink)
    for s in (-1,1):
        p.dot(s*166,.231,11,11,INK)
        p.dot(s*166,.231,5,5,'#4F4F4F')
    p.fig([(-208,.247),(208,.247)],'#911A20',1.)
    p.breaks('#890B1D')
    p.text('VGW',.272,257,72,white,'bold')
    p.text('PLAY',.302,156,46,yellow,'black')
    p.put(leclerc,.367,243,156,red)
    p.put(scallop,.551,203,177)
    p.put(aws,.641,127,73)
    p.dot(-82,.706,26,26,white)
    p.dot(-82,.706,19,19,'#D1172A')
    p.fig([(-96,.716),(-81,.711),(-69,.716)],white,3.)
    p.text('Palantir',.707,146,38,white,'regular',x=15)
    p.fig([(-158,.73),(158,.73)],'#981626',1.2)
    p.put(pirelli,.759,174,34,white)
    p.dot(-83,.792,13,13,white)
    p.dot(-83,.792,8,8,red)
    p.text('C',.798,54,49,PAPER,'fast',x=-58)
    p.text('CELSIUS',.798,111,25,white,x=29)
    p.text('LIVE FIT',.807,48,11,white,x=55)
    p.put(flame,.843,61,68,white,red)
    p.text('Santander',.869,163,32,white,'serif')
    p.put(ferrari_emblem,.939,34,55)
    p.fig([(-18,.964),(18,.964),(0,.978)],'#771220')


def sf24_edge(b,m,d,c):
    from paint.modern.scuderia import badge
    from paint.modern.maranello_20 import mark
    red,white,yellow,black=d.art['colors']
    b.clear(red)
    belt=arc((0,.388),(.317,.34),(.55,.48),(.735,.706))
    b.path(belt+[(.752,.778),(.561,1),(0,1)],black)
    badge(b,.065,.222,.056,.273)
    for v,ink in ((.188,white),(.21,yellow)):
        b.path([(v,0),(v+.015,0),(v+.024,.037),(v+.041,.132),
                (v+.029,.132),(v+.012,.044)],ink)
    b.word('RICHARD MILLE',.201,.223,.181,.074,'bold',PAPER,stretch=True)
    mark(b,.217,.481,.081,.072)

PAINTERS = {
    '2024-ferrari-sf-24': sf24,
    '2022-alphatauri-at03': at03,
    '2022-red-bull-rb18': rb18,
    '2025-racing-bulls-vcarb-02': racing_front,
    '2026-racing-bulls-vcarb-03': racing_front,
    '2022-aston-martin-amr22': silverstone_front,
    '2024-aston-martin-amr24': silverstone_front,
    '2026-aston-martin-amr26': amr26,
    '2022-alpine-a522': a522,
    '2024-alpine-a524': a524,
    '2026-alpine-a526': a526,
    '2022-alfa-romeo-c42': alfa_nose,
    '2023-alfa-romeo-c43': alfa_nose,
    '2024-kick-sauber-c44': kick_front,
    '2025-kick-sauber-c45': kick_front,
    '2022-williams-fw44': fw44,
    '2023-williams-fw45': fw45,
    '2024-williams-fw46': fw46,
    '2026-williams-fw48': fw48,
    '2022-mclaren-mcl36': mcl36,
    '2022-mercedes-f1-w13': w13,
    '2026-mclaren-mcl40': mcl40,
    '2022-haas-vf-22': vf22,
    '2024-haas-vf-24': vf_grid,
    '2025-haas-vf-25': vf_grid,
    '2026-haas-vf-26': vf26,
    '2023-haas-vf-23': vf23,
    '2024-mclaren-mcl38': mcl38,
    '2024-mercedes-f1-w15': brackley,
    '2025-mercedes-f1-w16': brackley,
}

CHEEKS = {
    '2024-ferrari-sf-24': sf24_edge,
    '2022-alphatauri-at03': at03_edge,
    '2022-red-bull-rb18': rb_edge,
    '2025-racing-bulls-vcarb-02': racing_edge,
    '2026-racing-bulls-vcarb-03': racing_edge,
    '2022-aston-martin-amr22': amr24_edge,
    '2024-aston-martin-amr24': amr24_edge,
    '2026-aston-martin-amr26': amr26_edge,
    '2024-alpine-a524': a524_edge,
    '2026-alpine-a526': a526_edge,
    '2022-alfa-romeo-c42': alfa_edge,
    '2023-alfa-romeo-c43': alfa_edge,
    '2024-kick-sauber-c44': kick_edge,
    '2025-kick-sauber-c45': kick_edge,
    '2022-williams-fw44': fw44_edge,
    '2023-williams-fw45': fw45_edge,
    '2024-williams-fw46': fw46_edge,
    '2026-williams-fw48': fw48_edge,
    '2022-mclaren-mcl36': mcl36_edge,
    '2026-mclaren-mcl40': mcl40_edge,
    '2022-haas-vf-22': vf22_edge,
    '2024-haas-vf-24': vf_edge,
    '2025-haas-vf-25': vf_edge,
    '2026-haas-vf-26': vf_edge,
    '2023-haas-vf-23': vf23_edge,
    '2024-mclaren-mcl38': woking_edge,
    '2024-mercedes-f1-w15': silver_edge,
    '2025-mercedes-f1-w16': silver_edge,
}
