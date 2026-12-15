"""Hinwil in metallic red (2023), solid green (2024) and sprayed green (2025)."""
from livery import pin
from paint.modern.hinwil import quadrifoglio
from paint.modern.lettering import Nib, alfa, stake
from paint.modern.marks import CARBON, PAPER, Spray, arc, icon, row, supplier, wash
from paint.modern.projection import flank
from paint.modern.trim import air_inlet, nose_hardware, two_line


def lion(b,x,y,w,h,ink):
    """Singha's crowned walking lion, reduced to a readable silhouette."""
    sy=y-h*.211
    hh=h*.621
    icon(b,x,sy,w*.774,hh,(
        ((.072,.318),(.166,.229),(.152,.028),(.255,.075),(.318,0),(.324,.103),(.397,.066),
         (.363,.184),(.456,.297),(.459,.401),(.676,.364),(.829,.456),(.797,.683),
         (.933,.835),(.887,.91),(.724,.91),(.745,.806),(.642,.782),(.606,.646),
         (.487,.702),(.411,.669),(.498,.875),(.402,.935),(.291,.927),(.331,.838),
         (.246,.696),(.301,.569),(.184,.49),(.097,.527),(.114,.461),(.258,.378),
         (.142,.366),(.084,.421)),
        ((.235,.513),(.081,.576),(.064,.718),(.149,.707),(.167,.647),(.264,.681)),
        ((.562,.655),(.553,.825),(.498,.879),(.635,.906),(.684,.798),(.669,.698)),
        ((.744,.446),(.833,.343),(.938,.345),(.916,.151),(.822,.183),(.797,.08),
         (.963,.042),(.994,.296),(.951,.418),(.821,.457),(.776,.546)),
    ),ink)
    b.word('SINGHA',x,y+h*.234,w*.936,h*.203,'serif',ink,stretch=True)
    b.word('C O R P O R A T I O N',x,y+h*.431,w*.862,h*.069,'regular',ink,stretch=True)


def milan(b,x,y,w,h,ink):
    icon(b,x,y,w,h,(
        ((.141,.03),(.257,.03),(.257,.353),(.399,.353),(.399,.501),(.257,.501),
         (.257,.964),(.141,.964),(.141,.501),(.003,.501),(.003,.353),(.141,.353)),
        ((.529,.039),(.613,.076),(.642,.008),(.731,.085),(.818,.027),(.797,.128),(.551,.128)),
        ((.502,.212),(.657,.155),(.871,.171),(.96,.248),(.944,.343),(.829,.314),
         (.768,.278),(.644,.349),(.537,.327),(.55,.264)),
    ),ink)
    p=Nib(b,x,y,w,h,100,ink)
    p.trace((87,27,9),(104,45,50,37,55,50,12),(57,58,98,49,88,65,11),
            (81,77,53,64,61,79,9),(67,87,83,75,70,97,2))


def kick(b,x,y,w,h,ink):
    icon(b,x,y,w,h,(((0,.03),(.398,.03),(.398,.283),(.515,.283),(.515,.162),
        (.636,.162),(.636,.03),(.992,.03),(.992,.35),(.876,.35),(.876,.462),
        (.762,.462),(.762,.571),(.876,.571),(.876,.677),(.992,.677),(.992,.979),
        (.636,.979),(.636,.849),(.516,.849),(.516,.726),(.398,.726),(.398,.979),(0,.979)),),ink)


def zero(b,x,y,w,h,ink):
    s=-1 if b.left else 1
    b.word('zero',x-s*.108*w,y+.094*h,w*.757,h*.51,'bold',ink,stretch=True)
    b.oval(x+s*.369*w,y-.172*h,w*.114,h*.301,ink)
    b.oval(x+s*.369*w,y-.172*h,w*.061,h*.15,CARBON)


def scudetto(b,d):
    red,black,green,dark=d.art['colors']
    b.clear(black)
    if b.layer=='pod':
        # The red ends in a vertical cut behind the side mark.
        b.path([(0,0),(.455,0),(.567,.74),(.114,.778),(0,.737)],red)
        stake(b,.768,.594,.188,.18,PAPER,.058)
        return
    p=Spray(b,black)
    x,y,f=p.x,p.y,p.transition
    border=.512+.101*y
    p.airbrush('#6A0712',f(border+.003,border-.001,x))
    p.airbrush(red,f(border+.003,border-.001,x)*f(.69,.276,y))
    p.airbrush('#DF1630',f(.297,.068,y)*f(.173,.458,x)*f(border+.003,border-.001,x))
    p.finish()
    alfa(b,.306,.351,.276,.117,PAPER)
    milan(b,.447,.176,.093,.149,PAPER)
    quadrifoglio(b,.629,.124,.056,.136)
    b.word(d.number,.202,.253,.088,.083,'fast',PAPER,stretch=True)


def kick_design(b,d):
    latest=d.year==2025
    base,green,white,dark=d.art['colors']
    b.clear(base)
    if b.layer=='pod':
        if not latest:
            top=arc((.157,.799),(.526,.914),(.756,.794),(1,.666))
            bottom=arc((1,.721),(.798,.819),(.521,.976),(.147,.863))
            b.path(top+bottom,green)
            b.path([(.147,.61),(.216,.212),(.372,.215),(.291,.804),(.16,.821)],green)
        stake(b,.763,.617,.232,.216,white,.085)
        return
    if latest:
        ink=Spray(b,base)
        x,y,f=ink.x,ink.y,ink.transition
        edge=.558-.157*y
        ink.airbrush('#0D6021',f(edge-.073,edge+.042,x)*f(.56,.423,y))
        ink.airbrush(green,f(edge-.031,edge+.094,x)*f(.505,.411,y))
        ink.finish()
        pin(b,arc((.097,.237),(.205,.157),(.297,.125),(.481,.055)),'#345D35',.004)
        stake(b,.371,.21,.154,.139,white,.394)
    else:
        # The lower arm of the first step surrounds the five slanted blades.
        b.path([(.545,-.01),(.65,-.01),(.631,.386),(.394,.391),(.363,.674),
                (.253,.665),(.292,.285),(.531,.284)],green)
        stake(b,.432,.187,.161,.145,white,.426)
    b.word(d.number,.187,.258,.084,.085,'fast',green,
           angle=14,stretch=True)
    zero(b,.208,.387,.093,.077,white)


def c43_nose(b,d):
    red,black,green,dark=d.art['colors']
    wash(b,[(0,'#870C1B'),(.246,red),(.57,'#CE1628'),(.941,red),(1,'#8C0D17')])
    b.word('c i e l o',.5,.123,.446,.016,'bold',PAPER,stretch=True)
    b.word('Sauber',.5,.194,.345,.017,'italic',PAPER,stretch=True)
    b.word(d.number,.5,.329,.735,.103,'fast',PAPER,stretch=True)
    nose_hardware(b,.407)
    b.word('sensetime',.5,.459,.55,.019,'regular',PAPER,stretch=True)
    supplier(b,.5,.515,.426,.022)
    b.word('Acceleron',.5,.566,.562,.02,'bold',PAPER,stretch=True)
    lion(b,.5,.665,.382,.074,PAPER)
    stake(b,.5,.763,.623,.061,PAPER)
    milan(b,.5,.898,.589,.112,PAPER)
    air_inlet(b,.5,.973,.182)


def kick_nose(b,d):
    latest=d.year==2025
    base,green,white,dark=d.art['colors']
    b.clear(green)
    inside=dark if latest else white
    if not latest:
        edge=arc((.094,.011),(.086,.257),(.128,.648),(.119,.824))
        b.path(edge+[(1-x,y) for x,y in reversed(edge)],base)
        for side in (-1,1):
            pin(b,[(.5+side*(.5-x),y) for x,y in edge],green,.009)
    b.word('c i e l o',.5,.184,.441,.019,'bold',inside,stretch=True)
    b.word(d.number,.5,.322,.722,.111,'fast',dark if latest else green,stretch=True)
    nose_hardware(b,.407)
    supplier(b,.5,.451,.463,.024,inside)
    two_line(b,('FIX','NETWORK'),.5,.513,.398,.052,inside,'black')
    b.word('Acceleron',.5,.577,.536,.017,'fast',inside,stretch=True)
    lion(b,.5,.677,.441,.082,inside)
    stake(b,.5,.776,.617,.061,inside)
    kick(b,.5,.874,.535,.072,dark)
    b.word('SAUBER',.5,.941,.383,.017,'black',dark,stretch=True)
    air_inlet(b,.5,.976,.198)


def endplate(b,d):
    base,accent,_,dark=d.art['colors']
    vivid=d.year==2024
    b.clear(accent if vivid else dark)
    if vivid:
        b.path([(0,.554),(1,.687),(1,1),(0,1)],dark)
    ink=dark if vivid else PAPER
    if d.year==2025:
        b.word('Libertex',.439,.198,.547,.077,'italic',ink,stretch=True)
    lion(b,.38,.38 if d.year==2025 else .309,.375,.233,ink)
    b.word('CODE',.181,.599,.127,.036,'bold',PAPER,stretch=True)
    b.word('0',.18,.676,.141,.096,'technical',PAPER,stretch=True)


def sauber(b,part,d,c):
    alfa_red=d.year==2023
    latest=d.year==2025
    base,accent,_,dark=d.art['colors']
    if part in ('fin','cover','deck','pod'):
        flank(b,part,d,scudetto if alfa_red else kick_design)
    elif part=='cockpit':
        b.clear(accent if latest else dark)
        if alfa_red:
            b.path([(.054,.164),(.519,.265),(.724,.221),(1,.032),(1,.635),
                    (.67,.473),(.358,.376),(.201,.765)],base)
            b.word('sensetime',.198,.319,.313,.163,'bold',PAPER,stretch=True)
        elif not latest:
            b.path([(.656,.313),(.903,.228),(1,.026),(1,.699),(.836,.558)],accent)
            b.word('sensetime',.214,.387,.313,.146,'bold',PAPER,stretch=True)
        else:
            b.word('sensetime',.231,.386,.324,.159,'bold',dark,stretch=True)
    elif part=='tub':
        if latest:
            wash(b,[(0,accent),(.27,'#0CB923'),(.434,'#07561C'),(.479,base),(1,dark)])
            two_line(b,('MASCOT','WORKWEAR'),.151,.227,.157,.148,dark)
        elif not alfa_red:
            b.clear(base)
            edge=arc((0,.229),(.336,.221),(.657,.145),(1,.336))
            b.path([(0,0),(1,0)]+edge[::-1],accent)
            pin(b,arc((0,.572),(.338,.468),(.609,.451),(1,.691)),accent,.039)
            row(b,'WEICHAI|REBELLION',.068,.43,.115,.063,dark)
            b.word('Acce//eron',.174,.33,.204,.123,'italic',PAPER,stretch=True)
        else:
            b.clear(dark)
            b.path([(0,0),(1,0),(1,.436),(.557,.168),(0,.092)],base)
            b.word('Acce//eron',.189,.376,.189,.128,'italic',PAPER,stretch=True)
    elif part=='nose':
        c43_nose(b,d) if alfa_red else kick_nose(b,d)
    elif part=='frontEnd':
        b.clear(dark)
        stake(b,.343,.285,.455,.303,PAPER,.13)
    elif part=='rearEnd':
        endplate(b,d)
    elif part=='frontWing':
        b.clear(dark if latest or alfa_red else accent)
        if latest:
            b.word('MASCOT',.552,.266,.523,.297,'bold',PAPER,stretch=True)
            b.word('WORKWEAR',.55,.768,.497,.151,'bold',PAPER,stretch=True)
        elif not alfa_red:
            # The slots and underside already give the shadow below each leaf.
            b.rect(0,.951,1,1,dark)
    elif part=='frontFlap':
        b.clear(dark if alfa_red else accent)
        if alfa_red:
            side=-1 if b.left else 1
            b.word('CryptoDATA',.453-.014*side,.236,.457,.191,'regular',PAPER,stretch=True)
            icon(b,.453+.234*side,.229,.042,.183,
                 (((0,.411),(.21,.12),(.763,.12),(1,.411),(.505,.962)),),PAPER)
            b.word('Wispr',.556,.582,.239,.172,'bold',PAPER,stretch=True)
        elif latest:
            wash(b,[(0,dark),(.089,dark),(.105,accent),(.409,accent),
                    (.838,'#4BDF04'),(.928,'#14671A'),(1,dark)],horizontal=True)
    elif part=='rearWing':
        b.clear(accent if d.year==2024 else dark)
    elif part=='flap':
        b.clear(dark)
        for x in (.249,.751):
            stake(b,x,.502,.249,.772,PAPER)
        if d.year==2024:
            b.rect(.001,0,.097,1,accent)
            b.rect(.903,0,.999,1,accent)
    elif part=='flapRear':
        if alfa_red:
            b.clear(PAPER)
            b.path([(0,0),(.21,0),(.228,1),(0,1)],'#148452')
            b.path([(.81,0),(1,0),(1,1),(.793,1)],'#C70F21')
            alfa(b,.502,.505,.552,.821,dark)
        elif latest:
            b.clear(dark)
            b.word('CoinPayments',.528,.471,.438,.388,'regular',PAPER,stretch=True)
            icon(b,.262,.439,.052,.517,(((.492,0),(.935,.344),(.724,.483),
                (.486,.307),(.251,.503),(.503,.731),(.792,.505),(.921,.688),
                (.418,1),(.038,.689),(.043,.312)),),PAPER)
        else:
            b.clear(accent)
            b.rect(.073,0,.927,1,dark)
            b.word('#UNLEASHED',.5,.493,.837,.824,'fast',accent,stretch=True)
    else:
        return False
    return True
