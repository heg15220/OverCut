"""Milton Keynes. Separate treatments for the RB1, RB3 and RB5.

Original contour drawings, not sampled liveries. The large charging steer
continues across the fin in the same projected side elevation as the cowl.
"""

from math import cos, radians, sin

from livery import blend, pin

from .marks import (
    BLACK, WHITE, bib, bridgestone, bull, bulls, container, letter, michelin,
    path, side,
)
from .projection import Sail


SCARLET='#D71A37'
SILVER='#CCD3DD'
OCHRE='#FBC738'
STEEL='#728DAC'
SKY='#599DD2'


def charge(b,x,y,w,h,coat=SCARLET,edge=WHITE,fall=0):
    """Rear leg, arched loin, lowered head and hoofs in a single outline."""
    def at(a,z):
        # The RB3 has a sloping spine. Its hindquarters descend into
        # the haunch while the foreleg keeps the height of the shoulder.
        return x+(a-.5)*w,y+(z-.5+fall*max(0,.622-a)*(1-z)**2)*h
    silhouette=[
        (.278,.157),(.213,.184),(.178,.166),(.157,.129),(.157,.087),(.174,.056),
        (.172,.006),(.132,.043),(.073,.051),(.057,.093),(.063,.144),(.106,.174),
        (.135,.188),(.169,.232),(.174,.289),(.156,.371),(.176,.478),(.131,.557),
        (.09,.718),(.063,.775),(.032,.796),(.024,.831),(.001,.841),(.002,.899),
        (.043,.906),(.069,.875),(.086,.869),(.138,.763),(.206,.672),(.229,.665),
        (.284,.602),(.345,.623),(.412,.657),(.459,.68),(.504,.655),(.519,.68),
        (.497,.722),(.468,.738),(.464,.761),(.505,.774),(.568,.758),(.61,.691),
        (.64,.713),(.677,.693),(.693,.65),(.711,.642),(.745,.647),(.778,.606),
        (.816,.622),(.847,.602),(.874,.554),(.889,.57),(.951,.557),(.983,.533),
        (.995,.491),(.975,.446),(.944,.428),(.885,.362),(.862,.356),(.861,.328),
        (.899,.323),(.911,.284),(.894,.261),(.88,.288),(.843,.277),(.821,.231),
        (.827,.187),(.813,.191),(.797,.215),(.753,.167),(.706,.137),(.667,.066),
        (.611,.028),(.558,.023),(.49,.042),(.45,.085),(.387,.09),(.343,.118)]
    outline=[at(*q) for q in silhouette]
    b.path(outline,coat)
    pin(b,outline+[outline[0]],edge,.029*h)
    # Far foreleg doubles beneath the chest. The near foreleg reaches further.
    pin(b,[at(.659,.466),at(.647,.566),at(.677,.655)],edge,.014*h)
    points=[(.479,.473),(.493,.556),(.557,.652),(.611,.687),(.674,.766),
            (.685,.813),(.728,.843),(.743,.896),(.761,.893),(.769,.956),
            (.719,.98),(.689,.952),(.686,.918),(.637,.896),(.579,.806),
            (.512,.776),(.46,.717),(.433,.679),(.39,.661),(.372,.625)]
    b.path([at(*q) for q in points],coat)
    pin(b,[at(*q) for q in points],edge,.023*h)
    # Rounded horn, throat, ear, eye and haunch incisions.
    for coords,thick in (
        ([(.766,.317),(.823,.36),(.856,.356),(.872,.322)],.022),
        ([(.833,.419),(.866,.403),(.882,.418)],.022),
        ([(.73,.226),(.728,.271),(.747,.305)],.019),
        ([(.576,.04),(.595,.097),(.596,.157)],.017),
        ([(.184,.521),(.218,.503),(.294,.413),(.323,.313)],.013),
        ([(.328,.457),(.292,.591),(.217,.627)],.016),
        ([(.868,.55),(.854,.501),(.804,.478)],.015),
        ([(.772,.617),(.753,.528),(.712,.463)],.014),
        ([(.692,.916),(.721,.885),(.738,.88)],.013),
        ([(.033,.797),(.061,.843),(.079,.858)],.012)):
        pin(b,[at(*q) for q in coords],edge,thick*h)


def red_word(b,x,y,w,h,ink=SCARLET,angle=0):
    """Tight pair of capitals with a narrow break and an ivory keyline."""
    for text,offset,width in (('Red',-.265,.477),('Bull',.239,.508)):
        u=side(b,x,w*offset)
        letter(b,text,u,y-sin(radians(angle))*(u-x)*b.aspect,w*width,h,
               'bold',ink,WHITE,angle,outline=8)


def metro(b,x,y,w,h):
    letter(b,'metr',side(b,x,-.101*w),y,.75*w,h,'round',WHITE)
    u=side(b,x,.396*w)
    b.oval(u,y+.064*h,w*.101,h*.453,WHITE)
    b.oval(u,y+.064*h,w*.083,h*.367,'#17213B')
    pin(b,[(u-w*.078,y+.052*h),(u+w*.078,y+.052*h)],WHITE,.062*h)
    for k in (-1,1):
        path(b,[(u,y-.3*h),((u+k*w*.055,y-h*.224),(u+k*w*.062,y+h*.286),
                (u,y+.414*h))],WHITE,.054*h)
        pin(b,[(u-.062*w,y+h*(.05+k*.187)),(u+.062*w,y+h*(.05+k*.187))],WHITE,.046*h)


def rauch(b,x,y,w,h):
    b.oval(x,y,.5*w,.5*h,'#DC1E2D')
    b.oval(x,y,.48*w,.462*h,'#F9D52C')
    letter(b,'RAUCH',x,y,.704*w,.358*h,'black','#D82225')
    b.oval(side(b,x,.155*w),y-.264*h,.088*w,.072*h,'#4A8635')


def mobile(b,x,y,w,h):
    letter(b,'M',side(b,x,-.398*w),y,.224*w,h,'thin',WHITE)
    letter(b,'BILE',side(b,x,.191*w),y,.617*w,h,'thin',WHITE)
    bulls(b,side(b,x,-.181*w),y,.231*w,.981*h)
    pin(b,[(side(b,x,-.267*w),y-.435*h),(side(b,x,-.181*w),y-.549*h),
           (side(b,x,-.09*w),y-.418*h)],WHITE,.045*h)


def can(b):
    """Red Bull Cola band, RB5 at Catalunya, May 2009."""
    x,y=.506,.307
    a=radians(18)
    def at(u,v):
        # The can leans with the wing, its type remains readable on either side.
        return (x+u*cos(a)-v*sin(a)/.81,y+u*sin(a)*.81+v*cos(a))
    def region(u0,v0,u1,v1,col):
        b.path([at(u0,v0),at(u1,v0),at(u1,v1),at(u0,v1)],col)
    b.clear('#12244E')
    for j in range(109):
        start=-.653+j*.012
        shade=.18+.74*(.5+.5*cos((start-.197)*7.77))
        region(start,-.22,start+.016,.653,blend('#092055','#3053A9',shade))
        region(start,-.215,start+.016,.058,blend('#7991B3','#FAFCFF',shade))
        region(start,.045,start+.016,.195,blend('#8F1426','#EE2739',shade))
    path(b,[at(-.66,.183),at(.68,.178),at(.68,.764)],'#162D6B')
    path(b,[at(-.29,.191),at(.656,.181),at(.65,.535)],'#294991')
    u,v=at(-.029,-.083)
    letter(b,'Red Bull',u,v,.828,.137,'bold','#C50719',None,-18)
    u,v=at(-.031,.109)
    letter(b,'C O L A',u,v,.447,.071,'bold',WHITE,None,-18)


def cover(b,p,d,c):
    year=d.year
    navy=c['base']
    yellow=c['accent']
    b.clear(navy)
    if p=='fin':
        b=Sail(b,d)
    if year==2005:
        path(b,[(-.07,.15),(.488,.247),(.627,.481),(.78,.993),
                (.22,1),(-.07,.812)],'#384867')
        path(b,[(.99,-.04),(1.24,-.04),(1.2,.835),(.91,.813),
                ((.686,.687),(.715,.205),(.839,.019))],yellow)
        for z,k,swatch in ((.736,.021,SILVER),(.771,.011,SCARLET)):
            path(b,[(-.05,z-.09),((.22,z+.008),(.645,z+.011),(.927,z))],swatch,k)
        charge(b,.601,.45,.651,.646)
    elif year==2007:
        b.oval(1.007,.362,.294,.437,yellow)
        path(b,[(.956,-.01),(1.19,-.01),(1.24,.741),(.88,.769)],yellow)
        charge(b,.621,.513,.615,.621,fall=.724)
        letter(b,'RENAULT',.363,.813,.141,.054,'serif',WHITE)
        pin(b,[(.005,.84),(.298,.838),(.545,.864)],'#3C536D',.008)
    else:
        path(b,[(.957,-.013),(1.144,-.015),(1.184,.925),(.907,.798),
                ((.761,.677),(.718,.331),(.879,.018))],yellow)
        path(b,[(-.276,.043),(.638,.114),(.513,.211),(.215,.154),(-.25,.25)],'#14284D')
        for i,col in enumerate((SCARLET,'#194D92',SILVER)):
            path(b,[(-.19,.084+i*.045),(.228,.101+i*.039),(.227,.13+i*.04),
                    (-.022,.114+i*.044)],col)
        charge(b,.494,.359,.713,.662,'#D20A1F')
        letter(b,'RENAULT',.14,.809,.173,.066,'serif',WHITE)


def sidepanels(b,p,d,c):
    year=d.year
    navy=c['base']
    if p=='pod':
        b.clear(navy)
        if year==2005:
            path(b,[(0,.023),(.466,.016),(.667,.241),(.0,.229)],'#344764')
            path(b,[(.0,.078),((.445,.154),(.519,.299),(.929,.222))],SILVER,.019)
            path(b,[(.0,.119),((.442,.184),(.592,.351),(.971,.265))],SCARLET,.011)
            path(b,[(.0,.706),((.492,.694),(.739,.699),(.975,.845))],SILVER,.012)
            red_word(b,.697,.452,.554,.501)
            letter(b,'W W W . R E D B U L L R A C I N G . C O M',.666,.826,.535,.061,'regular',WHITE)
        elif year==2007:
            path(b,[(.079,.69),((.444,.718),(.694,.952),(.981,.699)),
                    ((.677,.954),(.431,.859),(.079,.69))],'#334663')
            red_word(b,.681,.483,.495,.413,'#EC2540')
            letter(b,'BRIDGESTONE',.279,.624,.153,.045,'fast',WHITE)
        else:
            path(b,[(.012,.817),(.224,.721),(.867,.8),(.486,.889),(.204,.918)],'#243454')
            path(b,[(.268,.767),((.503,.753),(.692,.877),(.903,.817))],SILVER,.008)
            red_word(b,.64,.476,.515,.525,'#CE1422')
            letter(b,'TOTAL',.329,.573,.107,.079,'bold',WHITE)
            bridgestone(b,.309,.708,.147,.05,WHITE)
            letter(b,'SIEMENS',.194,.663,.074,.034,'bold',WHITE)
    elif p=='coverTop' and year==2009:
        b.clear(navy)
        b.oval(.466,.251,.426,.116,WHITE)
        b.oval(.466,.251,.401,.109,navy)
        bib(b,d,.468,.252,.603,.142,'fast',SCARLET,WHITE)
    elif p=='deck':
        b.clear(navy)
        if year==2005:
            path(b,[(-.02,.351),(.209,.452),(.537,.676),(.558,.974),
                    (.171,.667),(-.021,.535)],SILVER)
            path(b,[(-.01,.332),(.209,.445),(.531,.657)],SCARLET,.014)
            b.oval(.223,.263,.116,.127,SILVER)
        elif year==2007:
            path(b,[(.036,.281),(.211,.452),(.427,.864),(.576,.964)],STEEL,.009)
            letter(b,'metro',.285,.719,.114,.091,'round',WHITE)
        else:
            for n,color in enumerate((SILVER,'#0056AF',SCARLET)):
                a=.824-n*.243
                path(b,[(1.01,a-.131),((.742,a-.062),(.618,.213),(.441,.333)),
                        ((.637,.191),(.711,a+.033),(1.01,a+.059))],color)
            pin(b,[(.468,.291),(.611,.173),(.811,.224),(.978,.283)],SILVER,.011)
    elif p=='sill':
        b.clear(navy)
        if year==2005:
            b.clear(SILVER)
            path(b,[(.0,.1),(.438,.085),(.968,.091),(.124,.261)],'#77869A')
            bulls(b,.602,.466,.403,.423)
            letter(b,'HANGAR-7',.587,.759,.456,.136,'bold',BLACK)
        elif year==2007:
            metro(b,.489,.436,.843,.468)
        else:
            bulls(b,.576,.322,.544,.471)
            letter(b,'HANGAR-7',.567,.638,.669,.173,'serif',WHITE)
            pin(b,[(.017,.935),(.462,.936),(.964,.882)],STEEL,.013)
    elif p=='cockpit':
        b.clear(navy)
        if year==2005:
            path(b,[(.0,.0),(.061,.14),(.103,.343),(.0,.527)],c['accent'])
            michelin(b,.451,.414,.193,.085)
        elif year==2007:
            letter(b,'RENAULT',.318,.407,.224,.066,'serif',WHITE)
            rauch(b,.572,.459,.171,.172)
        else:
            path(b,[(0,0),(.102,0),(.133,.102),(.021,.141),(-.01,.119)],c['accent'])
            pin(b,[(.027,.61),(.276,.537),(.57,.512)],STEEL,.024)
        for n,color in enumerate((SCARLET,STEEL)):
            path(b,[(.009,.769),(.256,.745),(.648,.618+n*.081),(.994,.301+n*.112),
                    (1,.408+n*.114),(.738,.679+n*.067),(.297,.823)],color)


def nosepanels(b,p,d,c):
    year=d.year
    navy,yellow=c['base'],c['accent']
    b.clear(navy)
    if p=='tub':
        if year==2005:
            top=[(.0,.044),(.124,.043),(.575,.071),(.956,.079)]
            ribbon=[(.0,.269),((.368,.001),(.525,.072),(.961,.114))]
            path(b,top,SILVER,.041)
            path(b,ribbon,SCARLET,.024)
            path(b,[(.0,.494),((.319,.099),(.627,.043),(.963,.137))],SILVER,.059)
            path(b,[(.0,.414),((.276,.096),(.559,.016),(.92,.112))],SCARLET,.013)
            path(b,[(.811,.006),(.997,.0),(1,.949),(.841,.859),(.794,.469)],yellow)
            # RB1. The animal crosses the colour break onto the yellow tip.
            bull(b,.799,.508,.139,.805,SCARLET,WHITE,outline=.026)
        elif year==2007:
            for k,stroke in enumerate((SCARLET,'#5C739B',SKY)):
                a=(.047,.204,.381)[k]
                path(b,[(.0,a),((.414,a*.398),(.754,.113),(.997,.173)),
                        ((.649,.1),(.371,a*.361+.083),(.0,a+(.112 if not k else .059)))],stroke)
            path(b,[(.881,.0),(1,.0),(1,1),(.855,1),(.837,.411)],yellow)
            bull(b,.82,.376,.174,.644,SCARLET,WHITE,outline=.03)
        else:
            for a,w,col in ((.071,.058,'#363957'),(.183,.099,'#CA0B23'),(.408,.142,'#164991')):
                path(b,[(.001,a),((.218,a*.763),(.41,a*.303),(.846,.039)),
                        ((.431,a*.462),(.222,a*.861+w*.854),(.0,a+w))],col)
            path(b,[(.869,-.02),(1.01,-.02),(1.01,1.02),(.874,1.02),
                    ((.816,.851),(.849,.267),(.869,-.02))],yellow)
            bull(b,.852,.456,.144,.706,SCARLET,WHITE,outline=.022)
    else:
        for s in (-1,1):
            mul=1 if year==2005 else .77
            path(b,[(.5+s*.491,-.03),(.5+s*.433,.018),
                    ((.5+s*.354,.387),(.5+s*.325,.627),(.5+s*.407,.817)),
                    (.5+s*.482,.797),(.5+s*.472,.015)],SILVER if year==2005 else SKY)
            path(b,[(.5+s*.45,.0),(.5+s*(.491-.039*mul),.002),
                    (.5+s*.442,.571),(.5+s*.41,.821),(.5+s*.389,.531)],SCARLET)
        cut={2005:.719,2007:.806,2009:.864}[year]
        fall=.014 if year==2009 else .048
        path(b,[(.0,cut+fall),((.269,cut-.012),(.766,cut-.012),(1,cut+fall)),
                (1,1),(0,1)],yellow)
        if year==2009:
            for s in (-1,1):
                a=.5+s*.085
                pin(b,[(.5+s*.112,.237),(a,.437),(.5+s*.103,.78)],SILVER,.0039)
                pin(b,[(.5+s*.197,.239),(.5+s*.177,.551),(.5+s*.161,.781)],SCARLET,.0036)
            bulls(b,.5,.213,.925,.066)
            b.oval(.5,.426,.246,.043,WHITE)
            b.oval(.5,.426,.221,.039,navy)
            bib(b,d,.503,.426,.337,.049,'fast',SCARLET,WHITE)
            bridgestone(b,.505,.598,.438,.046,WHITE,BLACK)
            letter(b,'RENAULT',.497,.678,.681,.019,'serif',WHITE)
            letter(b,'TOTAL',.495,.737,.547,.022,'bold',WHITE)
            b.oval(.5,.79,.263,.025,WHITE)
            letter(b,'MAGNETI',.498,.786,.423,.013,'black',navy)
            letter(b,'MARELLI',.498,.8,.412,.012,'black',navy)
            b.oval(.502,.951,.186,.012,'#C9B482')
            return
        bulls(b,.5,.136,.701,.083)
        letter(b,'Red Bull',.5,.207,.643,.045,'bold',SCARLET,WHITE,outline=6)
        if year==2005:
            michelin(b,.5,.323,.445,.024)
            bib(b,d,.502,.49,.39,.069,'bold',SCARLET,WHITE)
            letter(b,'COSWORTH',.5,.627,.438,.026,'fast',WHITE)
            # Round nose crest above the two air feeds.
            b.oval(.5,.95,.318,.017,'#747E92')
            b.oval(.5,.95,.297,.015,'#CED3DC')
            bulls(b,.5,.943,.137,.0048)
            letter(b,'Red Bull',.5,.95,.291,.0046,'bold',SCARLET)
            letter(b,'RACING',.5,.956,.349,.0045,'fast',navy)
        else:
            from .marks import marelli
            for k in (-1,1):
                for i in range(3):
                    a=.5+k*(.071+.098*i)
                    pin(b,[(a,.215),(a+k*.054,.49),(a+k*.023,.779)],'#343F59',.0036)
                path(b,[(.5+k*.518,.737),(.5+k*.279,.793),(.5+k*.507,.906)],WHITE)
                path(b,[(.5+k*.518,.75),(.5+k*.326,.796),(.5+k*.509,.892)],SCARLET)
            letter(b,'RENAULT',.5,.268,.55,.027,'serif',WHITE)
            bib(b,d,.5,.455,.493,.06,'fast',SCARLET,WHITE)
            marelli(b,.504,.706,.669,.041,WHITE)
            b.oval(.5,.932,.316,.025,'#565D70')
            b.oval(.5,.932,.302,.024,'#D6DAE1')
            bulls(b,.5,.918,.177,.0061)
            letter(b,'Red Bull',.5,.929,.348,.0072,'bold',SCARLET)
            letter(b,'RACING',.5,.941,.39,.0063,'fast',navy)


def wings(b,p,d,c):
    year=d.year
    navy=c['base']
    if p=='frontEnd':
        if year==2005:
            red_word(b,.481,.674,.614,.277)
        elif year==2007:
            metro(b,.446,.602,.729,.398)
        else:
            red_word(b,.456,.499,.708,.535,'#DB152A')
    elif p=='frontWing':
        if year==2005:
            b.clear(navy)
            pin(b,[(0,.948),(.827,.91),(.988,.941)],STEEL,.024)
            michelin(b,.54,.674,.465,.148)
        elif year==2009:
            b.clear(navy)
            # At Barcelona each word spans the slot, behind the free
            # auxiliary plane. The dark blue remains between the glyphs.
            letter(b,'Bull' if b.left else 'Red',.488,.534,.924,.898,'bold',SCARLET,WHITE,outline=9)
        else:
            b.clear(navy)
            pin(b,[(.0,.981),(.879,.981)],'#3B5D87',.012)
    elif p=='rearLogo' and year==2009:
        b.clear(navy)
        red_word(b,.422,.501,.749,.678,'#DA1727')
    elif p=='frontFlap':
        b.clear(navy)
        if year==2005:
            b.clear(SILVER)
            path(b,[(0,0),(.081,0),(.184,.78),(0,.965)],navy)
            letter(b,'Bull' if b.left else 'Red',.518,.57,.642,.536,
                   'bold',SCARLET,WHITE,outline=5)
        elif year==2009:
            for k in range(50):
                b.rect(0,k/50,1,(k+1)/50,blend('#0A1643','#1C4396',k/49))
            pin(b,[(.012,.937),(.562,.929),(.836,.771),(1,.236)],SILVER,.023)
        else:
            letter(b,'Bull' if b.left else 'Red',.481,.474,.861,.788,
                   'bold',SCARLET,WHITE,outline=8)
        return True
    elif p=='rearEnd':
        if year==2005:
            b.clear(navy)
            michelin(b,.471,.215,.748,.064)
            bulls(b,.427,.36,.509,.143)
            letter(b,'HANGAR-7',.425,.481,.59,.071,'bold',WHITE)
            b.oval(.473,.593,.185,.054,'#A7AFC4')
            b.oval(.473,.593,.169,.046,navy)
            letter(b,'COSWORTH',.475,.596,.297,.046,'fast',WHITE)
        elif year==2007:
            b.clear(navy)
            path(b,[(.0,.284),(.921,.025),(.43,.076),(.01,.166)],SCARLET)
            path(b,[(.0,.329),(.89,.076),(.472,.257),(.0,.536)],STEEL)
            letter(b,'B',.319,.664,.275,.145,'fast',WHITE)
            path(b,[(.197,.595),(.306,.595),(.17,.655)],SCARLET)
        else:
            can(b)
    elif p=='rearWing':
        if year>2005:
            panel='GIVES YOU WINGS' if year==2009 else 'BRIDGESTONE'
            b.clear(SILVER)
            letter(b,panel,.499,.468,.771,.422,'fast',BLACK)
        else:
            b.clear(navy)
    elif p in ('flap','flapRear'):
        b.clear(navy)
        if year==2005:
            red_word(b,.5,.468,.657,.67)
            if p=='flap':
                bulls(b,.093,.436,.154,.358)
                bulls(b,.903,.436,.154,.358)
        else:
            if year==2009 and p=='flapRear':
                mobile(b,.5,.481,.901,.699)
            else:
                bulls(b,.5,.503,.893 if year==2009 else .529,.826)


def red_bull(b,p,d,c,l,alt):
    if p in ('cover','fin'):
        cover(b,p,d,c)
    elif p in ('pod','sill','deck','cockpit','coverTop'):
        sidepanels(b,p,d,c)
    elif p in ('tub','nose'):
        nosepanels(b,p,d,c)
    else:
        return wings(b,p,d,c)
