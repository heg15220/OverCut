"""Hand-painted charging face used on the Ferrari-powered STR2 and STR2B.

The overhead air box, flanks, ears, eyes and highlights use tapered strokes
rather than the flat profile of the sister team's charging steer. The pair
of foreshortened blue horns crosses the shield, cockpit and forward tub.
"""

from random import Random

from livery import blend, pin

from .marks import (
    BLACK, WHITE, bib, bridgestone, bulls, curve, letter, marelli, path,
)
from .milton import red_word
from .projection import Sail
from .toyota import bristles


PEARL='#FFF4EB'
CYAN='#61BEF1'
LIGHT='#BEE9FC'
BLOOD='#720D24'
WINE='#360F23'
COAL='#1C1120'
CARMINE='#C8162A'
FIRE='#F7343D'
HOT='#FF7471'


def sweep(b,a,u,v,z,col,thick=.03,end=.001):
    """Tapered brush with independent pressure at either end."""
    rail=curve(a,u,v,z,26)
    start,stop=[],[]
    for k,(x,y) in enumerate(rail):
        q=rail[min(k+1,len(rail)-1)]
        p=rail[max(k-1,0)]
        dx=(q[0]-p[0])*b.aspect
        dy=q[1]-p[1]
        radius=.5*(thick+(end-thick)*k/(len(rail)-1))
        f=radius/max(.00001,(dx*dx+dy*dy)**.5)
        start.append((x-dy*f/b.aspect,y+dx*f))
        stop.append((x+dy*f/b.aspect,y-dx*f))
    b.path(start+stop[::-1],col)


def dry(b,start,end,radius,n,seed):
    """Dry white and pink bristles opening into the airbox."""
    rng=Random(seed)
    colors=(WHITE,HOT,PEARL,'#FAAAA8',BLOOD,WINE)
    for k in range(n):
        f=rng.uniform(-1,1)*radius
        u=rng.random()
        a=(start[0]+u*.123,start[1]+f)
        z=(end[0]-rng.random()*.097,end[1]+.5*f)
        v=.44*a[0]+.56*z[0]
        sweep(b,a,(v,a[1]+.008*u),(v,z[1]+.047*u),z,rng.choice(colors),
              .0015+.011*rng.random()**2,.0007)


def mane(b,p,d,c):
    navy,scarlet=c['base'],c['second']
    b.clear(navy)
    if p=='fin':
        b=Sail(b,d)
    early=d.year==2007
    path(b,[(-.021,.651),(.191,.438),(.329,.452),
            ((.675,.369),(.566,-.029),(.872,-.021)),(1.113,-.043),
            (1.101,1.036),(.003,1.03)],scarlet)
    path(b,[(-.05,.608),(.345,.418),((.47,.263),(.598,.376),(.726,.121)),
            ((.651,.348),(.424,.691),(.117,.651)),(-.066,.797)],BLOOD)
    path(b,[(.05,.669),(.498,.387),(.609,.287),(.881,-.073),
            (.622,.36),(.146,.751)],FIRE)
    path(b,[(-.022,.903),(.343,.608),(.645,.527),(.934,.317),(.896,.817),
            (.265,1.071),(.062,.989)],CARMINE)
    path(b,[(.066,.966),(.263,.797),(.633,.701),(.863,.668),
            ((.69,.756),(.517,.935),(.066,.966))],FIRE)
    path(b,[(-.09,.698),(.255,.623),(.49,.514),(.224,.719),(.332,.856),(-.045,.972)],WINE)
    bristles(b,(.072,.657),(.195,.956),(-.193,.059),navy,.013,845 if early else 864,42)
    bristles(b,(.182,.681),(.166,.985),(-.167,.107),HOT,.03,89,29)
    # Continuous hand-drawn veins and the short broken white blaze over the neck.
    sweep(b,(.174,.899),(.293,.843),(.378,.609),(.312,.514),PEARL,.012,.042)
    sweep(b,(.309,.53),(.248,.44),(.433,.402),(.667,.244),PEARL,.036,.004)
    sweep(b,(.479,.579),(.852,.381),(.752,.049),(1.054,.161),COAL,.043,.019)
    sweep(b,(.554,.523),(.802,.363),(.787,.153),(1.068,.222),PEARL,.006,.034)
    sweep(b,(.591,.601),(.745,.511),(.786,.189),(1.044,.283),PEARL,.006,.019)
    sweep(b,(.218,.91),(.52,.839),(.756,.331),(1.094,.364),PEARL,.003,.031)
    sweep(b,(.298,.976),(.485,.827),(.676,.748),(.831,.594),HOT,.036,.003)
    sweep(b,(.268,.963),(.508,.913),(.763,.744),(1.061,.78),WINE,.028,.025)
    sweep(b,(.511,1.09),(.628,.794),(.819,.949),(1.131,.841),PEARL,.014,.035)
    dry(b,(.082,.77),(.919,.446),.143,41,88)
    dry(b,(.044,.916),(.733,.743),.093,38,32)
    if not early:
        sweep(b,(.143,.427),(.401,.356),(.536,.612),(.786,.101),navy,.084,.013)
        dry(b,(.123,.526),(.874,.292),.072,32,93)
        b.oval(.694,.57,.031,.083,WHITE)
        b.oval(.694,.57,.028,.075,scarlet)
        b.oval(.694,.57,.026,.067,WHITE)
        letter(b,'E',.694,.57,.029,.081,'bold',BLOOD)
    else:
        b.oval(.697,.566,.026,.064,WHITE)
        letter(b,'E',.697,.566,.024,.072,'bold',BLOOD)


def flank(b,d,c):
    navy=c['base']
    b.clear(navy)
    # Ear, cheek and blaze have independent contours. The tip of the ear
    # crosses the flick-up with a pair of white lines either side of it.
    path(b,[(.111,-.02),(1.039,-.021),(1.039,.532),(.868,.784),
            (.749,.866),(.57,.633),(.431,.759),(.322,.585),(.253,.384)],COAL)
    path(b,[(.231,-.03),(1.039,-.021),(1.022,.471),(.84,.726),
            (.783,.811),(.587,.566),(.413,.71),(.315,.429)],BLOOD)
    path(b,[(.227,-.035),(.907,-.034),(.747,.339),(.638,.229),
            ((.514,.615),(.309,.451),(.301,.329))],CARMINE)
    path(b,[(.158,.032),(.42,.113),(.603,.267),(.433,.254),(.386,.327),
            (.326,.169),(.23,.175)],FIRE)
    path(b,[(.348,.147),((.449,.179),(.596,.088),(.579,.407)),
            ((.439,.563),(.42,.287),(.348,.147))],WINE)
    path(b,[(.373,.154),(.458,.116),((.504,.114),(.557,.221),(.554,.367)),
            ((.502,.221),(.459,.293),(.373,.154))],FIRE)
    sweep(b,(.193,.006),(.333,.22),(.385,.467),(.537,.446),PEARL,.01,.062)
    sweep(b,(.38,.56),(.476,.665),(.519,.782),(.575,.388),PEARL,.005,.028)
    sweep(b,(.379,.173),(.448,.048),(.565,.098),(.576,.392),WHITE,.01,.069)
    for k in range(5):
        sweep(b,(.515,.483),(.397,.309+k*.045),(.454,.358+k*.046),
              (.326,.378+k*.031),PEARL,.005+.004*k,.002)
    path(b,[(.622,.266),(.683,-.023),(1.042,-.018),(1.017,.43),
            (.881,.645),(.794,.771),(.755,.715),(.697,.663),(.644,.526)],CARMINE)
    path(b,[(.73,.064),(.92,-.041),(.949,.184),(.885,.421),
            (.756,.59),(.682,.481)],FIRE)
    path(b,[(.69,.309),(.778,.382),(.926,.384),(.998,.304),
            (.998,.533),(.921,.693),(.827,.764),(.741,.733)],BLOOD)
    sweep(b,(.558,.309),(.642,.551),(.577,.746),(.791,.858),COAL,.061,.018)
    sweep(b,(.413,.419),(.545,.573),(.523,.719),(.677,.453),PEARL,.033,.005)
    sweep(b,(.603,.29),(.708,.163),(.609,.073),(.728,-.042),PEARL,.034,.013)
    # Lowered eyebrow with a sharp white sclera and dark pupil.
    path(b,[(.774,.366),(.839,.426),(.893,.329),(.893,.448),
            (.949,.443),(.93,.551),(.821,.675),(.75,.53)],COAL)
    path(b,[(.774,.443),(.84,.486),(.88,.396),(.872,.542),(.826,.613)],WHITE)
    path(b,[(.767,.412),(.837,.449),(.868,.41),(.842,.519),
            (.812,.546),(.791,.512)],BLACK)
    b.oval(.81,.476,.006,.021,WHITE)
    sweep(b,(.835,.787),(.918,.675),(.952,.678),(1.0,.481),PEARL,.018,.048)
    sweep(b,(.584,.667),(.701,.717),(.744,.881),(.848,.791),PEARL,.009,.025)
    sweep(b,(.676,.743),(.728,.556),(.676,.423),(.741,.198),COAL,.018,.004)
    sweep(b,(.925,.064),(.941,.246),(.884,.317),(.728,.211),HOT,.063,.003)
    dry(b,(.254,.096),(.781,.037),.087,19,40)
    bridgestone(b,.309,.651,.233,.069,WHITE)
    # The base of the painted outer horn sits right on the inlet rim.
    b.oval(.99,.16,.069,.291,'#123055')
    b.oval(.998,.153,.064,.238,'#3F82BE')
    b.oval(1,.157,.051,.172,LIGHT)


def upper(b,d,c):
    red=c['second']
    b.clear(red)
    path(b,[(.0,.0),(.324,.0),(.625,.247),(.519,.304),(.268,.642),(.17,.976),
            (.0,1.0)],BLOOD)
    path(b,[(.0,.623),(.267,.542),(.388,.683),(.336,.821),(.123,.909),(.0,.864)],WINE)
    path(b,[(.633,.317),(.792,.12),((.982,.079),(1.191,.517),(.986,.824)),
            (.741,.582),(.563,.853)],FIRE)
    dry(b,(.144,.492),(.879,.208),.23,47,37)
    dry(b,(.339,.53),(.824,.631),.138,27,73)
    sweep(b,(.292,.983),(.384,.613),(.377,.774),(.657,.943),COAL,.047,.061)
    sweep(b,(.408,.946),(.567,.541),(.733,.69),(.681,1.04),WHITE,.01,.034)
    for k in range(5):
        m=k*.023
        sweep(b,(.456,.2+m),(.714,-.1+m),(.94,.232+m),(.791,1.043),
              WHITE if k%2==0 else PEARL,.019,.005)
    sweep(b,(.582,.221),(.781,.136),(.917,.597),(.946,.866),BLOOD,.017,.024)
    sweep(b,(.596,.216),(.802,.232),(.897,.598),(.966,.823),WHITE,.009,.014)
    sweep(b,(.701,.05),(.904,.083),(.999,.363),(.951,.692),PEARL,.036,.012)


def horn(b,a,u,v,z,h):
    """Reflective ridges along a curved horn, diminishing towards its tip."""
    for k,color in enumerate(('#0B1838','#122854','#1D5489','#3978B6',
                              '#5399D0','#70BEEE','#93D7FC','#C9EDFB',
                              '#D8F7FD',WHITE)):
        t=k/10
        a1=(a[0],a[1]+h*(.031-.062*t))
        u1=(u[0],u[1]+h*(.049-.116*t))
        v1=(v[0],v[1]+h*(.022-.091*t))
        width=h*(1-t*.913)
        sweep(b,a1,u1,v1,z,color,width,.08*width)
    for k in range(5):
        a1=(a[0],a[1]+h*(.037-.114*k))
        u1=(u[0],u[1]+h*(.297-.11*k))
        sweep(b,a1,u1,v,z,blend(CYAN,WHITE,k*.13),h*.017,.001)


def side(b,p,d,c):
    navy=c['base']
    b.clear(navy)
    if p=='cockpit':
        path(b,[(-.01,-.02),(.321,-.017),(.62,.313),(.597,.602),(.404,.876),
                (-.06,.821)],BLOOD)
        path(b,[(-.023,-.01),(.294,-.017),(.494,.256),(.424,.551),(.29,.793),
                (-.027,.722)],CARMINE)
        dry(b,(.007,.268),(.581,.153),.134,21,49)
        sweep(b,(.032,.408),(.328,.121),(.569,.202),(.665,.442),PEARL,.025,.003)
        sweep(b,(.384,.279),(.514,.473),(.606,.601),(.468,.688),WHITE,.018,.026)
        horn(b,(.443,.408),(.565,.28),(.724,.327),(1.31,.45),.242)
        horn(b,(.376,.627),(.562,.64),(.788,.667),(1.369,.616),.171)
    elif p=='coverTop':
        # The lower horn passes behind the vane. The upper one is present
        # on the vane itself, in continuity with the artwork on the tub.
        for j in range(65):
            t=j/64
            b.rect(0,.045+.36*t,1,.057+.36*t,blend('#111E3B',LIGHT,1-abs(.5-t)*2))
        path(b,[(.0,.207),(.413,.236),(.719,.223),(1,.205)],WHITE,.018)
    elif p=='sill':
        bulls(b,.527,.319,.272,.211)
        letter(b,'SCUDERIA',.332,.399,.293,.074,'regular',WHITE)
        letter(b,'Toro',.385 if not b.left else .621,.631,.25,.183,'bold',WHITE)
        letter(b,'Rosso',.69 if not b.left else .322,.631,.332,.183,'bold',CARMINE)
        sweep(b,(.138,.55),(.244,.43),(.302,.499),(.456,.473),PEARL,.036,.003)
    elif p=='tub':
        length=.263 if d.year==2007 else .259
        horn(b,(-.089,.382),(.032,.273),(.162,.505),(length,.139),.312)
        horn(b,(-.118,.589),(.019,.672),(.073,.638),(.195,.411),.249)
        path(b,[(.83,.08),(.926,.017),(.937,.531),(.882,.674)],CARMINE)
        path(b,[(.835,.0),(1,.0),(1,1),(.886,1),(.896,.568)],c['nose'])


def toro_rosso(b,p,d,c,l,alt):
    navy=c['base']
    late=d.year==2008
    if p in ('cover','fin'):
        mane(b,p,d,c)
    elif p=='pod':
        flank(b,d,c)
    elif p=='deck':
        upper(b,d,c)
    elif p in ('tub','cockpit','coverTop','sill'):
        side(b,p,d,c)
    elif p=='nose':
        gold=c['nose']
        b.clear(navy)
        bulls(b,.504,.124,.678,.076)
        letter(b,'Toro Rosso',.502,.182,.643,.027,'bold',CARMINE,WHITE,outline=5)
        if late:
            bridgestone(b,.505,.529,.438,.063,WHITE,CARMINE)
        else:
            bib(b,d,.507,.439,.511,.071,'fast',WHITE,CARMINE)
        marelli(b,.502,.652,.445,.051,WHITE)
        path(b,[(.008,.671),(.159,.745),(.292,.911),(.01,.94)],CARMINE)
        path(b,[(.994,.68),(.832,.743),(.696,.923),(.994,.948)],CARMINE)
        path(b,[(-.013,.823),(.196,.761),(.852,.755),(1.043,.832),
                (1,1),(.0,1)],gold)
        b.oval(.5,.935,.261,.017,navy)
        bulls(b,.502,.931,.246,.009)
        letter(b,'Toro Rosso',.5,.941,.248,.007,'bold',WHITE)
    elif p=='frontEnd':
        red_word(b,.459,.601,.789,.377)
    elif p=='rearLogo':
        b.clear(navy)
        letter(b,'Red Bull',.479,.786 if late else .671,.838,
               .211 if late else .353,'bold',CARMINE,WHITE,outline=8)
    elif p=='frontWing':
        b.clear(navy)
        pin(b,[(.0,.967),(.807,.974)],'#4A5265',.016)
    elif p=='frontFlap':
        b.clear(navy)
        letter(b,'Bull' if b.left else 'Red',.488,.475,.864,.845,'bold',CARMINE,WHITE,outline=8)
        return True
    elif p=='rearEnd':
        b.clear(navy)
        # Comet-like red eye and narrow silver streaks on the endplates.
        path(b,[(-.1,.518),(.239,.419),(.464,.388),(.785,.334),
                (.594,.466),(.379,.47),(.23,.46)],BLOOD)
        sweep(b,(-.027,.373),(.127,.44),(.421,.467),(.689,.378),FIRE,.019,.052)
        sweep(b,(.148,.518),(.443,.344),(.599,.431),(.778,.348),HOT,.003,.009)
        sweep(b,(.197,.587),(.438,.401),(.575,.516),(.757,.429),PEARL,.002,.005)
        bristles(b,(.19,.47),(.207,.365),(-.258,-.036),CARMINE,.018,63,29)
        if late:
            sweep(b,(.165,.789),(.296,.628),(.481,.843),(.669,.707),PEARL,.007,.004)
            sweep(b,(.244,.832),(.331,.733),(.284,.567),(.169,.716),WHITE,.011,.006)
    elif p=='flap':
        b.clear(navy)
        letter(b,'GIVES YOU WINGS',.497,.479,.891,.646,'fast',WHITE)
    elif p=='flapRear':
        b.clear(navy)
        bulls(b,.498,.462,.439,.738)
    elif p=='rearWing':
        b.clear(navy)
        sweep(b,(.035,.406),(.337,.682),(.605,.468),(.967,.507),BLOOD,.039,.037)
