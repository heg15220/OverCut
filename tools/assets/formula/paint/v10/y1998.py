"""1998. Grooved front tyres and the final weeks of the tower wings."""
from math import cos, sin, pi

from livery import blend, pin, ribbon

from .jordan import hornet98, mandible
from .marks import (
    BLACK, BLUE, RED, WHITE, YELLOW, agip, bib, bic, bridgestone, bull, bulls,
    castrol, container, elf, fedex, fiat, goodyear, hexagon, hp_early,
    horse, korean, letter, marelli, mastercard, mild, packet, paint, panel_text,
    path, petronas, power_horse, roof, sauber_sun, scuderia, shell, side,
    roo, stack, tartan, telecom, texaco, tic_tac, winfield, zepter,
)


def arrows(b, p, d, c, l, alt):
    """Satin black A19 with the narrow white Zepter framing lines."""
    black,steel,red = c['base'],c['second'],c['accent']
    if p == 'pod':
        path(b,[(0,.926),(.268,.128),(.562,0),(0,0)],steel)
        letter(b,'zepter',.622,.439,.511,.512,'thin',WHITE)
        for s in (-1,1):
            u=side(b,.621,.242*s)
            y=.421-.298*s
            pin(b,[(side(b,u,-.214*s),y),(u,y),(u,y+.089*s)],WHITE,.027)
    elif p == 'deck':
        ribbon(b,lambda x: .936-.046*sin(x*pi),0,.027,steel)
    elif p == 'cover':
        letter(b,'DANKA',.633,.609,.514,.264,'fast',WHITE,WHITE,outline=3)
        letter(b,'ixion',.809,.192,.172,.143,'thin',WHITE)
        b.oval(.904,.407,.039,.079,WHITE)
        letter(b,'E',.903,.403,.043,.09,'black',red)
    elif p == 'cockpit':
        ribbon(b,lambda x:.064+.179*sin(pi*x),0,.039,'#B3BAC3')
        letter(b,'DANKA',.782,.656,.237,.129,'fast',WHITE)
    elif p == 'sill':
        letter(b,'parmalat',.469,.385,.884,.347,'bold',WHITE)
        letter(b,'TWR',.362,.766,.256,.139,'fast',WHITE)
    elif p == 'tub':
        letter(b,'parmalat',.118,.189,.136,.122,'bold',WHITE)
        letter(b,'TWR',.778,.319,.082,.113,'fast',WHITE)
        pin(b,[(.24,.725),(.802,.765),(.96,.565)],steel,.016)
    elif p == 'nose':
        letter(b,'DANKA',.495,.102,.755,.048,'fast',WHITE)
        bridgestone(b,.499,.19,.272,.048,WHITE)
        zepter(b,.499,.264,.678,.047,WHITE)
        bib(b,d,.496,.363,.739,.095,'fast',black,WHITE)
        elf(b,.493,.517,.633,.067,WHITE,False)
        letter(b,'EAGLE STAR',.493,.71,.478,.026,'serif',WHITE)
        b.oval(.498,.816,.203,.037,red)
        b.oval(.498,.817,.154,.029,black)
        b.path([(.502,.821),(.569,.881),(.502,.942),(.437,.88)],WHITE)
    elif p == 'frontWing':
        power_horse(b,.5,.63,.663,.511,small=True)
        b.rect(0,.962,1,.983,steel)
    elif p == 'frontFlap':
        letter(b,'TWR',.509,.316,.311,.278,'fast',WHITE)
        letter(b,'BRIDGESTONE',.511,.802,.492,.146,'fast',WHITE)
        return True
    elif p == 'frontEnd':
        b.oval(.382,.448,.058,.119,WHITE)
        b.oval(.382,.448,.041,.092,black)
        letter(b,'Deringer',.431,.699,.546,.194,'elegant',WHITE)
    elif p == 'rearEnd':
        letter(b,'DANKA',.455,.129,.779,.095,'fast',WHITE)
        stack(b,[('EAGLE',.264,.624,.086,'serif',WHITE),('STAR',.37,.533,.086,'serif',WHITE)])
        bib(b,d,.423,.614,.548,.224,'fast',black,WHITE)
    elif p == 'flap':
        letter(b,'DANKA',.497,.493,.811,.686,'black',WHITE)
    elif p == 'flapRear':
        letter(b,'BRIDGESTONE',.502,.498,.864,.571,'fast',WHITE)
    elif p == 'rearLogo':
        letter(b,'TWR',.5,.524,.489,.607,'fast',WHITE)


def benetton(b, p, d, c, l, alt):
    """Mild Seven B198. White sidepod and Korean Air board ahead of the duct."""
    blue,white,red,navy = c['base'],c['second'],c['accent'],c['dark']
    if p == 'pod':
        path(b,[(0,0),(.235,0),(.19,.241),(.274,.644),(.457,1),(0,1)],navy)
        b.rect(0,.858,1,1,navy)
        fedex(b,.639,.448,.425,.606)
        letter(b,'BRIDGESTONE',.649,.926,.309,.073,'fast',white)
    elif p == 'deck':
        b.clear(blue)
        path(b,[(0,.112),((.288,.702),(.63,.442),(1,.756)),(1,1),(0,1)],navy)
        b.rect(.525,.693,.773,.72,blue)
    elif p == 'cover':
        path(b,[(.479,0),(1,0),(1,.423),(.765,.384),(.515,.434)],blue)
        b.path([(.531,.066),(.903,.066),(.764,.217)],white)
        letter(b,'MILD',.741,.326,.286,.196,'bold',white,navy,outline=7)
        letter(b,'SEVEN',.655,.589,.395,.216,'bold',white,navy,outline=7)
        path(b,[(.103,.83),((.511,.79),(.702,.633),(1,.823)),(1,1),(0,1)],blue)
    elif p == 'coverTop':
        b.clear(blue)
        path(b,[(.577,.512),(.909,.062),(.932,.939)],white)
    elif p == 'cockpit':
        agip(b,.259,.567,.211,.192)
    elif p == 'sill':
        b.clear(white)
        korean(b,.475,.341,.793,.436)
        path(b,[(0,.744),(.625,.615),(1,.673),(1,1),(0,1)],red)
        letter(b,'AKAI',.391,.791,.569,.183,'serif',white)
    elif p == 'tub':
        path(b,[(0,.842),((.377,.744),(.668,.878),(1,.743)),(1,1),(0,1)],navy)
        letter(b,'MILD SEVEN',.144,.254,.246,.151,'bold',white,navy)
        stack(b,[('HEWLETT',.507,.083,.086,'bold',white),
                 ('PACKARD',.593,.083,.079,'bold',white)],x=.789)
    elif p == 'nose':
        mild(b,.499,.161,.733,.119,navy,white,split=True)
        agip(b,.503,.302,.52,.056)
        bib(b,d,.508,.494,.637,.115,'bold',white,navy)
        letter(b,'BENETTON',.5,.641,.679,.035,'thin',white)
        letter(b,'PLAYLIFE',.497,.757,.566,.035,'bold',white)
        bridgestone(b,.502,.872,.371,.076,WHITE)
    elif p == 'fin':
        b.clear(blue)
        stack(b,[('HEWLETT',.223,.762,.093,'bold',white),
                 ('PACKARD',.335,.772,.095,'bold',white),
                 ('HEWLETT',.664,.507,.064,'bold',white),
                 ('PACKARD',.745,.512,.066,'bold',white)])
        b.rect(0,.887,1,1,white)
    elif p == 'frontWing':
        b.clear(navy)
        b.rect(0,.69,1,1,red)
        letter(b,'AKAI',.506,.822,.519,.176,'serif',white)
    elif p == 'frontFlap':
        b.clear(blue)
        b.rect(0,.457,1,1,navy)
        mild(b,.466,.507,.505,.797,navy,white,split=True)
        return True
    elif p == 'frontEnd':
        b.rect(0,0,1,.504,blue)
        mild(b,.411,.527,.62,.637,navy,white,split=True)
    elif p == 'rearEnd':
        container(b,.493,.132,.823,.157,red)
        letter(b,'AKAI',.492,.133,.755,.094,'serif',white)
        letter(b,'PLAYLIFE',.453,.273,.637,.06,'italic',navy)
        bib(b,d,.499,.486,.536,.243,'serif',blue)
    elif p == 'flapRear':
        # Solid BENETTON on the reverse of the reference car. The front
        # retains the navy tobacco panel.
        b.clear(blue)
        letter(b,'BENETTON',.5,.502,.935,.604,'black',WHITE,navy,outline=8)
    elif p == 'flap':
        b.clear(navy)
        path(b,[(0,0),(1,0),(1,.14),(.641,.808),(.431,.911),(0,.32)],blue)
        mild(b,.502,.488,.869,.621,navy,white)
    elif p == 'rearLogo':
        letter(b,'PLAYLIFE',.5,.481,.589,.618,'italic',white)


def ferrari(b, p, d, c, l, alt):
    """F300 with the white cigarette packet on the red cowl and red endplates."""
    red,white,gold,ink = c['base'],c['second'],c['accent'],c['dark']
    if p == 'pod':
        shell(b,.767,.464,.185,.704,None)
        letter(b,'Asprey',.484,.411,.253,.276,'serif',white)
        letter(b,'SKF',.373,.799,.087,.089,'black',white)
    elif p == 'deck':
        letter(b,'Asprey',.815,.716,.187,.117,'serif',white)
    elif p == 'cover':
        path(b,[(.324,.481),(.473,.381),(.804,.371),(.929,.402),
                (.927,.849),(.326,.849)],white)
        b.path([(.322,.465),(.727,.33),(.93,.386),(.931,.594),(.641,.42),(.322,.588)],red)
        letter(b,'Marlboro',.602,.661,.472,.232,'serif',ink)
        tic_tac(b,.865,.235,.101,.153)
    elif p == 'cockpit':
        packet(b,.593,.501,.335,.317,red)
        container(b,.765,.347,.138,.125,red,white,.016)
        letter(b,'SKF',.765,.345,.098,.077,'bold',white)
    elif p == 'sill':
        scuderia(b,.468,.378,.307,.461)
        b.rect(0,.933,1,.991,'#AF1718')
    elif p == 'tub':
        letter(b,'Asprey',.201,.223,.142,.133,'serif',white)
        pin(b,[(.192,.681),(.561,.712),(.674,.78)],'#A8151E',.023)
    elif p == 'nose':
        packet(b,.504,.181,.799,.123,red)
        bib(b,d,.499,.403,.645,.128,'fast',ink,white)
        shell(b,.498,.616,.696,.126,None)
        marelli(b,.499,.742,.613,.061)
        fiat(b,.501,.829,.521,.048)
        scuderia(b,.497,.914,.237,.037)
    elif p == 'fin':
        b.clear(red)
        for k,colour in enumerate(('#1D7D39',WHITE,red)):
            u=side(b,.5,(k-1)*.172)
            container(b,u,.444,.172,.181,colour)
    elif p == 'frontWing':
        b.clear(BLACK)
        b.rect(0,.726,1,.94,white)
        shell(b,side(b,.493,-.184),.834,.077,.176,None)
        letter(b,'Shell',side(b,.49,.068),.824,.333,.152,'black',BLACK)
    elif p == 'frontFlap':
        b.clear(BLACK)
        goodyear(b,.498,.533,.593,.276,gold)
        return True
    elif p == 'frontEnd':
        telecom(b,.448,.58,.75,.429)
    elif p == 'rearEnd':
        container(b,.485,.116,.881,.172,white)
        shell(b,side(b,.466,-.304),.117,.181,.108,None)
        letter(b,'Shell',side(b,.478,.09),.113,.548,.112,'black',BLACK)
        goodyear(b,.465,.275,.766,.069,gold)
        bib(b,d,.459,.501,.563,.242,'fast',ink,white)
        container(b,.449,.711,.568,.076,white)
        letter(b,'SKF',.444,.713,.505,.06,'black',BLUE)
    elif p in ('flap','flapRear'):
        panel_text(b,'Marlboro',white,BLACK,'serif',.687,.703)
        for x in (.064,.936):
            container(b,x,.494,.129,.998,red)
            roof(b,x,.455,.079,.589,red)
    elif p == 'rearWing':
        b.clear(red)


def jordan(b, p, d, c, l, alt):
    """The first compound-eye hornet, with the tall flanks raced at Imola."""
    yellow,black,red = c['base'],c['second'],c['accent']
    if p == 'pod':
        path(b,[(0,0),(.456,0),(.386,.099),(.441,.113),(.366,.426),
                (.366,.335),(.346,.731),(.108,.519),(0,.506)],yellow)
        path(b,[(.88,0),(1,0),(1,.81),(.943,.539),(.973,.567)],yellow)
        letter(b,'BENSON',side(b,.645,-.037),.281,.414,.255,'fast',WHITE)
        letter(b,'&',side(b,.645,.219),.326,.054,.143,'fast',WHITE)
        letter(b,'HEDGES',side(b,.62,-.016),.581,.438,.262,'fast',WHITE)
        goodyear(b,.555,.823,.214,.067,yellow)
        letter(b,'DELPHI',.765,.822,.135,.071,'bold',yellow)
        for i in range(3):
            x=.174+.052*i
            b.path([(x,.412),(x+.062,.269),(x+.069,.245),(x+.022,.575),
                    (x+.012,.594)],black)
    elif p == 'deck':
        b.clear(yellow)
        path(b,[(.317,.696),(.413,.71),(.422,.588),(.563,.756),
                (.539,.654),(.676,.765),(.637,.674),(.911,.789),
                (.851,.757),(.988,1),(.41,1)],black)
        letter(b,'GdeZ',.862,.497,.151,.078,'bold',black)
    elif p == 'cover':
        path(b,[(.629,0),(1,0),(1,.296),(.758,.269)],'#EA4F19')
        mastercard(b,.814,.171,.224,.193)
        path(b,[(.236,.672),(.566,.584),(.713,.697),(.814,.758),
                (.756,.561),(.863,.616),(.89,.874),(.266,.872)],black)
        letter(b,'MUGEN',.634,.76,.128,.071,'fast',WHITE)
        letter(b,'HONDA',.782,.801,.117,.063,'fast',WHITE)
        letter(b,'REPSOL',.464,.771,.184,.096,'bold',WHITE)
    elif p == 'coverTop':
        # The outboard winglet cheek is triangular, with a much deeper heel.
        b.clear(yellow)
        letter(b,'GdeZ',.361,.297,.605,.302,'black',black)
    elif p == 'cockpit':
        letter(b,'GdeZ',.862,.699,.125,.129,'bold',black)
        letter(b,'BENSON & HEDGES',.447,.548,.469,.118,'fast',black)
    elif p == 'sill':
        b.clear(yellow)
        b.path([(0,.192),(.192,.424),(.066,.402),(.184,.788),(0,.723)],black)
        letter(b,'JORDAN',.391,.919,.471,.075,'italic',black)
    elif p == 'tub':
        hornet98(b,yellow,black)
        mastercard(b,.199,.259,.154,.286)
        container(b,.196,.554,.157,.153,black)
        letter(b,'REPSOL',.197,.558,.132,.085,'fast',WHITE)
        b.rect(.119,.439,.271,.473,'#E99D22')
        b.rect(.119,.631,.271,.664,red)
        b.rect(0,.881,.357,1,black)
        letter(b,'B&H',.561,.387,.091,.164,'elegant',WHITE,black)
    elif p == 'nose':
        letter(b,'BENSON &',.5,.209,1.76,.116,'fast',BLACK,angle=90)
        b.rect(0,.421,1,1,black)
        mastercard(b,.503,.447,.732,.088)
        goodyear(b,.504,.529,.672,.033,WHITE)
        bib(b,d,.507,.645,.596,.116,'fast',yellow)
        letter(b,'REPSOL',.506,.781,.517,.028,'bold',yellow)
        letter(b,'CLUB',.504,.872,.409,.026,'bold',yellow)
        b.oval(.504,.943,.13,.021,'#D9DBDA')
        horse(b,.505,.942,.184,.033,black)
    elif p == 'fin':
        mandible(b,d.year,yellow,black)
    elif p == 'frontWing':
        b.clear(black)
        goodyear(b,.498,.343,.509,.139,yellow)
        letter(b,'HEDGES' if b.left else 'BENSON',.504,.736,.798,.286,'fast',WHITE)
    elif p == 'frontFlap':
        b.clear(black)
        letter(b,'REPSOL',.503,.507,.591,.36,'bold',WHITE)
        return True
    elif p == 'frontEnd':
        letter(b,'s.Oliver',.443,.624,.739,.47,'elegant',black)
    elif p == 'rearEnd':
        letter(b,'GdeZ',.478,.073,.626,.08,'bold',black)
        letter(b,'REPSOL',.457,.197,.741,.082,'black',black)
        bib(b,d,.496,.398,.487,.202,'fast',black)
        letter(b,'s.Oliver',.445,.616,.732,.103,'elegant',black)
        goodyear(b,.438,.77,.641,.081,black)
    elif p in ('flap','flapRear'):
        panel_text(b,'BENSON & HEDGES',black,WHITE,'fast',.923,.658)
    elif p == 'rearLogo':
        panel_text(b,'BENSON & HEDGES',yellow,black,'fast',.812,.463)


def minardi(b, p, d, c, l, alt):
    """Silver upper body and dark violet pods of the M198."""
    silver,blue,red = c['base'],c['second'],c['accent']
    if p == 'pod':
        b.oval(.629,.392,.236,.289,WHITE)
        b.oval(.629,.391,.226,.261,'#A62127')
        letter(b,'ROCES',.628,.365,.391,.222,'fast',WHITE)
        letter(b,'INLINE SKATES',.625,.531,.259,.05,'bold',WHITE)
        letter(b,'FONDMETAL',.622,.769,.313,.094,'black',WHITE)
        letter(b,'Cimatron   Beta    BIAS',.648,.875,.504,.071,'italic',WHITE)
        b.path([(0,.228),(.224,.106),(.169,.491),(.215,.566),(.052,.956),(0,.925)],BLUE)
    elif p == 'deck':
        b.clear(blue)
        path(b,[(0,.089),(.606,.076),(.917,.101),(.974,.129),
                ((.701,.529),(.424,.711),(.187,.27))],silver)
        letter(b,'FONDMETAL',.716,.721,.18,.061,'fast',WHITE)
    elif p == 'cover':
        path(b,[(0,0),(.447,0),(.51,.539),(.41,.498),(.563,.865),(.08,1),(0,1)],blue)
        b.oval(.747,.331,.089,.129,blue)
        letter(b,'a',.749,.338,.087,.134,'black',WHITE)
        letter(b,'avex group',.751,.534,.263,.077,'regular',blue)
        b.mark('Ford',.364,.663,.183,.131)
        marelli(b,.404,.809,.115,.084,WHITE)
        letter(b,'pdp',.684,.787,.17,.158,'fast',BLUE)
        pin(b,[(.615,.773),(.755,.751)],red,.025)
    elif p == 'cockpit':
        letter(b,'DOIMO',.499,.534,.376,.267,'black',BLACK)
        b.path([(.792,.113),(1,.076),(1,.466),(.84,.392)],red)
        letter(b,'KitKat',.904,.271,.139,.103,'italic',WHITE)
    elif p == 'tub':
        b.path([(0,.786),(.554,.819),(.711,.782),(.964,.791),(1,1),(0,1)],BLACK)
        container(b,.304,.302,.093,.092,blue)
        letter(b,'personal',.306,.302,.081,.071,'italic',WHITE)
        letter(b,'TELECOM',.798,.334,.171,.143,'bold',BLACK)
        path(b,[(.724,.615),(.78,.537),(.848,.649),(.776,.598)],BLUE)
        for i,col in enumerate((BLUE,'#257D43',red)):
            u=.898+.023*i
            b.oval(u,.799,.012,.054,col)
            letter(b,('TE','LE','FE')[i],u,.8,.019,.054,'bold',WHITE)
    elif p == 'sill':
        b.clear(blue)
        letter(b,'MTA',.414,.233,.474,.152,'bold',WHITE)
        letter(b,'auto electric material',.415,.367,.598,.068,'regular',WHITE)
        for i in range(3):
            u=.218+i*.188
            container(b,u,.518,.181,.137,WHITE)
            letter(b,'VISA',u,.505,.124,.076,'fast',blue)
            b.rect(u-.091,.552,u+.091,.587,YELLOW)
        letter(b,'COCIF   BIAS',.42,.823,.68,.122,'black',WHITE)
    elif p == 'nose':
        stack(b,[('DOIMO',.224,.773,.049,'black',BLACK),
                 ('TELECOM',.374,.687,.047,'bold',BLACK)])
        agip(b,.5,.477,.436,.057)
        bib(b,d,.497,.614,.727,.129,'black',BLACK)
        container(b,.5,.729,.593,.064,WHITE)
        letter(b,'VISA',.502,.721,.461,.037,'fast',BLUE)
        b.rect(.194,.744,.799,.763,YELLOW)
        letter(b,'MINARDI',.499,.856,.464,.033,'italic',BLUE)
        bridgestone(b,.499,.938,.261,.049)
    elif p == 'frontWing':
        b.clear(BLACK)
        b.oval(.396,.279,.162,.094,'#DF9B21')
        b.oval(.396,.276,.148,.073,'#F9D850')
        letter(b,'BRIDGESTONE',.383,.811,.642,.147,'fast',WHITE)
    elif p == 'frontFlap':
        b.clear(silver)
        # RBM's arched peak is open where the M crosses the right edge.
        pin(b,[(side(b,.34,.264),.884),(side(b,.34,-.279),.884),
               (side(b,.34,-.008),.217),(side(b,.34,.117),.513)],BLACK,.027)
        letter(b,'RBM',.35,.692,.395,.224,'bold',BLACK)
        return True
    elif p == 'frontEnd':
        letter(b,'BRIDGESTONE',.428,.348,.711,.189,'fast',BLACK,WHITE,outline=8)
        container(b,.583,.701,.279,.325,WHITE)
        letter(b,'FIRST',.58,.642,.177,.095,'black',BLACK)
        letter(b,'STOP',.578,.755,.201,.111,'black',red)
    elif p == 'rearEnd':
        letter(b,'Beta',.478,.109,.603,.106,'bold',WHITE)
        letter(b,'FONDMETAL',.455,.264,.786,.077,'bold',YELLOW)
        b.mark('Ford',.428,.404,.627,.114)
        bib(b,d,.478,.646,.607,.222,'black',WHITE)
    elif p in ('flap','flapRear'):
        panel_text(b,'FONDMETAL',BLACK,WHITE,'black',.839,.611)


def prost(b, p, d, c, l, alt):
    """AP01. Imola configuration, red mirrors and blue towers."""
    blue,navy,red,ink=c['base'],c['second'],c['accent'],c['dark']
    if p == 'pod':
        b.path([(0,.098),(.318,.63),(.848,.857),(1,.794),(1,1),(0,1)],navy)
        letter(b,'PlayStation',.632,.354,.546,.295,'regular',WHITE)
        letter(b,'BRIDGESTONE',.405,.842,.266,.068,'fast',WHITE)
    elif p == 'deck':
        ribbon(b,lambda x: .79-.111*sin(pi*x),0,.017,'#45588D')
        letter(b,'PEUGEOT',.695,.397,.151,.062,'italic',WHITE)
    elif p == 'cover':
        letter(b,'GAULOISES',.601,.571,.559,.172,'serif',WHITE,angle=13)
        pin(b,[(.369,.856),(.884,.577)],WHITE,.011)
        letter(b,'PEUGEOT',.735,.815,.228,.105,'italic',WHITE)
        letter(b,'STELVIA',.852,.159,.131,.062,'italic',WHITE)
    elif p == 'cockpit':
        letter(b,'CANAL+',.291,.681,.191,.157,'bold',WHITE)
        letter(b,'AGFA',.809,.699,.177,.155,'fast',WHITE)
    elif p == 'sill':
        bic(b,.447,.236,.571,.237)
        b.path([(.464,.521),(.628,.521),(.535,.663)],'#F6AB27')
        container(b,.437,.828,.78,.197,navy,WHITE,.012)
        letter(b,'A L C A T E L',.439,.831,.679,.136,'bold',WHITE)
    elif p == 'tub':
        letter(b,'CANAL+',.785,.416,.173,.181,'black',WHITE)
        letter(b,'LVS',.872,.736,.067,.077,'bold',WHITE)
        letter(b,'FRANCE',.876,.828,.071,.056,'bold',WHITE)
    elif p == 'nose':
        bic(b,.509,.153,.54,.052)
        letter(b,'AGFA',.499,.285,.527,.034,'fast',WHITE)
        container(b,.5,.418,.619,.053,navy,WHITE,.002)
        letter(b,'ALCATEL',.5,.419,.53,.034,'bold',WHITE)
        bib(b,d,.511,.552,.634,.092,'bold',WHITE)
        letter(b,'CANAL+',.506,.697,.616,.037,'black',WHITE)
        letter(b,'PEUGEOT',.501,.803,.487,.027,'italic',WHITE)
        horse(b,.501,.884,.318,.053,WHITE)
    elif p == 'fin':
        b.clear(blue)
        letter(b,'LVS',.505,.666,.643,.15,'serif',WHITE)
        letter(b,'FRANCE',.506,.812,.638,.082,'bold',WHITE)
    elif p == 'frontWing':
        b.clear(ink)
        b.rect(0,.941,1,1,blue)
    elif p == 'frontFlap':
        b.clear(ink)
        letter(b,'GAULOISES',.498,.519,.724,.434,'serif',WHITE)
        return True
    elif p == 'frontEnd':
        letter(b,'BRIDGESTONE',.44,.644,.743,.213,'fast',BLACK,WHITE,outline=8)
        pin(b,[(.049,.267),(.16,.396),(.81,.476)],WHITE,.033)
    elif p == 'rearEnd':
        letter(b,'Sodexho',.473,.185,.784,.139,'elegant',WHITE)
        pin(b,[(.118,.179),(.873,.219)],red,.017)
        container(b,.485,.337,.771,.09,WHITE)
        letter(b,'BRIDGESTONE',.486,.339,.726,.061,'fast',BLACK)
        bib(b,d,.434,.594,.596,.233,'bold',WHITE)
    elif p == 'flap':
        panel_text(b,'GAULOISES',ink,WHITE,'serif',.847,.639)
    elif p == 'flapRear':
        b.clear(WHITE)
        bridgestone(b,.501,.491,.912,.601,BLACK)


def sauber(b, p, d, c, l, alt):
    """Imola C17. Red cockpit bolsters between the two turquoise blades."""
    blue,teal,yellow = c['base'],c['second'],c['accent']
    red='#BD2632'
    if p == 'pod':
        b.clear(blue)
        path(b,[(0,.161),(.623,.094),(1,.061),(1,.537),
                ((.701,.602),(.404,.906),(.263,.814)),(0,.27)],teal)
        path(b,[(0,.616),(.43,.895),(.815,.665),(.678,.94),(.421,.939)],'#1A7588')
        letter(b,'PETRONAS',.621,.392,.547,.284,'black',BLACK,WHITE,outline=5)
        goodyear(b,.823,.859,.233,.084)
    elif p == 'deck':
        b.clear(blue)
        path(b,[(.226,.703),((.471,.816),(.808,.061),(.965,.205)),
                (.991,.444),((.83,.367),(.699,.499),(.579,.548)),(.232,.729)],teal)
        ribbon(b,lambda x: .93-.038*sin(x*pi),0,.017,'#B6F0EE')
    elif p == 'cover':
        sauber_sun(b,.799,.352,.296,.546)
        letter(b,'Red Bull',.677,.733,.391,.219,'bold',red,WHITE,outline=8)
    elif p == 'cockpit':
        path(b,[(0,0),(.823,0),(.731,.503),(.212,.496),(.083,.723),(0,.643)],red)
        ribbon(b,lambda x:.684+.074*sin(x*pi),0,.054,teal)
        letter(b,'PETRONAS',.776,.463,.151,.078,'bold',WHITE)
    elif p == 'sill':
        b.clear(blue)
        path(b,[(0,.173),(.217,.266),(.056,.427),(.69,.791),(0,.635)],teal)
        goodyear(b,.456,.861,.558,.089,WHITE)
    elif p == 'tub':
        path(b,[(.846,0),(1,0),(1,1),(.919,1),(.889,.571)],yellow)
        bull(b,.849,.502,.152,.774,fill=red,outline=.035)
        letter(b,'CATIA',.202,.254,.114,.11,'bold',WHITE)
        container(b,.061,.284,.037,.149,red,WHITE,.011)
    elif p == 'nose':
        letter(b,'Red Bull',.494,.127,.483,.047,'bold',red,WHITE)
        bulls(b,.498,.191,.612,.06)
        bib(b,d,.49,.332,.6,.116,'fast',red,WHITE)
        stack(b,[('SiliconGraphics',.475,.647,.031,'bold',WHITE),
                 ('COMPUTER SYSTEMS',.514,.574,.019,'regular',WHITE),
                 ('CATIA',.605,.558,.036,'black',WHITE)])
        goodyear(b,.499,.694,.634,.027,WHITE)
        marelli(b,.495,.778,.471,.044,WHITE)
        path(b,[(0,.846),((.162,.818),(.838,.818),(1,.846)),(1,1),(0,1)],yellow)
        bulls(b,.498,.914,.451,.022)
    elif p == 'fin':
        b.clear(blue)
        b.rect(0,.024,1,.044,teal)
        letter(b,'PETRONAS',.504,.852,.673,.069,'bold',WHITE)
    elif p == 'frontWing':
        letter(b,'Bull' if b.left else 'Red',.492,.637,.733,.451,'bold',red,WHITE,outline=6)
    elif p == 'frontFlap':
        b.clear(blue)
        letter(b,'Red Bull',.504,.241,.413,.303,'bold',red,WHITE,outline=5)
        bulls(b,.497,.649,.308,.389)
        return True
    elif p == 'frontEnd':
        petronas(b,.426,.622,.712,.258,BLACK,logo=False)
    elif p == 'rearEnd':
        b.oval(.438,.139,.091,.062,WHITE)
        b.oval(.438,.145,.05,.032,teal)
        petronas(b,.446,.317,.804,.108,BLACK,logo=False)
        letter(b,'MALAYSIA',.457,.434,.734,.073,'bold',red)
        bib(b,d,.42,.649,.563,.222,'fast',red,WHITE)
    elif p == 'flapRear':
        b.clear(teal)
        b.path([(.05,.423),(.155,.136),(.143,.54)],WHITE)
        b.path([(.068,.43),(.145,.213),(.13,.515)],teal)
        b.oval(.091,.621,.041,.206,WHITE)
        b.oval(.091,.621,.025,.135,teal)
        letter(b,'PETRONAS',.544,.488,.766,.605,'black',WHITE,blue,outline=7)
    elif p == 'flap':
        b.clear(teal)
        petronas(b,.502,.503,.832,.577,BLACK)
    elif p == 'rearLogo':
        panel_text(b,'SAUBER PETRONAS',blue,WHITE,'bold',.762,.431)


def stewart(b, p, d, c, l, alt):
    """SF02. The tartan now drops vertically, behind the smaller front board."""
    white,blue,red = c['base'],c['second'],c['accent']
    if p == 'pod':
        path(b,[(0,.564),(.289,.697),(.636,.812),(.989,.878),(1,1),(0,1)],'#EBEDF0')
        letter(b,'HSBC',.658,.473,.294,.321,'serif',BLACK)
        hexagon(b,.393,.448,.193,.368)
    elif p == 'deck':
        b.clear(white)
        tartan(b,lambda t:(.351+.47*t,.112+.568*t),.103,12)
        b.mark('Ford',.584,.26,.159,.119)
    elif p == 'cover':
        b.oval(.699,.445,.209,.191,'#12367A')
        b.oval(.699,.445,.195,.181,white)
        b.oval(.699,.445,.186,.166,'#12367A')
        letter(b,'Ford',.698,.439,.267,.211,'elegant',white)
        tartan(b,lambda t:(.414+.143*t,.406+.593*t),.159,8)
        hp_early(b,.298,.839,.193,.089,blue)
    elif p == 'cockpit':
        b.mark('Ford',.379,.713,.171,.129)
        tartan(b,lambda t:(t*.203,.733+.267*t),.134,5)
    elif p == 'tub':
        tartan(b,lambda t:(.697+.041*t,t),.233,7)
        tartan(b,lambda t:(.054+.123*t,.269+.744*t),.257,8)
        texaco(b,.261,.227,.043,.202)
        letter(b,'TEXACO',.175,.161,.117,.088,'bold',BLACK)
        letter(b,'Havoline',.175,.273,.117,.094,'bold',BLACK)
        letter(b,'LEAR',.853,.451,.092,.146,'bold',BLACK)
        b.oval(side(b,.853,-.064),.459,.014,.081,red)
        letter(b,'L',side(b,.853,-.064),.455,.016,.112,'regular',white)
    elif p == 'sill':
        b.clear(white)
        tartan(b,lambda t:(.094+.262*t,t),.176,8)
        letter(b,'MCI',.606,.669,.451,.238,'black',BLACK)
        b.path([(.453,.527),(.508,.348),(.591,.491),(.784,.478),
                (.601,.539),(.593,.621),(.526,.523)],BLACK)
    elif p == 'nose':
        letter(b,'STEWART',.5,.161,.564,.033,'italic',blue)
        tartan(b,lambda t:(t,.557-.019*sin(pi*t)),.066,7)
        bib(b,d,.498,.68,.641,.109,'black',BLACK)
        b.mark('Ford',.504,.786,.541,.041)
        hexagon(b,.506,.858,.379,.046)
        letter(b,'Havoline',.5,.919,.448,.029,'bold',BLACK)
    elif p == 'fin':
        b.clear(white)
        tartan(b,lambda t:(.304+.177*t,t),.321,5)
        path(b,[(0,.363),((.283,.586),(.781,.349),(1,0)),(1,.091),
                ((.835,.513),(.227,.714),(0,.437))],'#008CCE')
    elif p == 'frontWing':
        letter(b,'BRIDGESTONE',.496,.793,.672,.112,'fast',BLACK)
        b.rect(0,.951,1,.976,blue)
    elif p == 'frontFlap':
        b.clear(white)
        bridgestone(b,.701,.458,.106,.521)
        return True
    elif p == 'frontEnd':
        letter(b,'HSBC',side(b,.427,-.132),.635,.417,.213,'serif',BLACK)
        hexagon(b,side(b,.427,.213),.637,.239,.271)
    elif p == 'rearEnd':
        letter(b,'BRIDGESTONE',.432,.139,.758,.068,'fast',BLACK)
        tartan(b,lambda t:(t,.279+.074*t),.159,6)
        bib(b,d,.426,.529,.517,.211,'black',BLACK)
        texaco(b,.396,.745,.224,.128)
    elif p in ('flap','flapRear'):
        b.clear(white)
        letter(b,'HSBC',.369,.489,.496,.631,'serif',BLACK)
        hexagon(b,.758,.488,.244,.809)
    elif p == 'rearLogo':
        panel_text(b,'HSBC',white,BLACK,'serif',.44,.626)


def tyrrell(b, p, d, c, l, alt):
    """Morse branding on both faces. Takagi blue on the lower nose, not amber."""
    white,black,red = c['base'],c['second'],c['accent']
    if p == 'pod':
        b.clear(black)
        path(b,[(.167,.178),(.915,.097),(.978,.741),(.386,.794)],white)
        letter(b,'PIAA',.661,.452,.423,.271,'black',BLACK)
        letter(b,'Tactel',.277,.112,.156,.086,'elegant',white)
        letter(b,'LYCRA',.501,.899,.15,.057,'thin',white)
    elif p == 'deck':
        path(b,[(0,0),(.582,0),(.901,.674),(.187,.838),(0,1)],black)
        path(b,[(.157,.12),((.366,.197),(.473,.264),(.72,.299)),
                ((.604,.181),(.492,.064),(.227,.022))],white)
    elif p == 'cover':
        path(b,[(0,.311),(.383,.319),(.9,.868),(.945,1),(0,1)],black)
        b.mark('Ford',.524,.752,.153,.104)
        goodyear(b,.275,.855,.219,.069,YELLOW)
        b.path([(.735,0),(1,0),(1,.311),(.851,.309)],black)
        bib(b,d,.886,.166,.13,.127,'black',WHITE)
    elif p == 'cockpit':
        b.clear(black)
        ribbon(b,lambda x:.101+.126*sin(x*pi),0,.119,white)
        letter(b,'PIAA',.372,.59,.189,.159,'black',white)
        letter(b,'LYCRA',.777,.593,.171,.152,'thin',white)
    elif p == 'sill':
        b.rect(0,.548,1,1,black)
        b.rect(0,.514,1,.556,'#4A9D49')
        letter(b,'Safra',.379,.273,.507,.212,'bold',BLACK)
        letter(b,'YKK',.756,.214,.143,.078,'black',BLUE)
        letter(b,'MTech',.753,.318,.156,.071,'bold',BLACK)
        letter(b,'della',.381,.685,.273,.093,'black',white)
        letter(b,'rovere',.389,.803,.307,.093,'black',white)
    elif p == 'tub':
        path(b,[(0,0),(.661,.354),(.308,.438),(0,.402)],black)
        letter(b,'PIAA',.129,.207,.142,.118,'black',WHITE)
        letter(b,'brother',.796,.501,.193,.214,'round',BLUE)
        # The Rosset car has two yellow fins. The green mark on the
        # Takagi photograph is a separate vane, not a painted stripe.
    elif p == 'nose':
        stack(b,[('PIAA',.186,.602,.062,'black',black),
                 ('LYCRA',.394,.467,.039,'thin',black),('YKK',.545,.541,.066,'black',BLUE)])
        bib(b,d,.503,.673,.533,.094,'black',black)
        letter(b,'Tyrrell',.49,.808,.349,.029,'elegant',black)
        b.path([(.5,.922),(.389,.843),(.615,.852)],'#3E548A')
    elif p == 'frontWing':
        b.clear(black)
        goodyear(b,.494,.526,.724,.191,YELLOW)
    elif p == 'frontFlap':
        b.clear(black)
        letter(b,'EUROPEAN',.513,.418,.797,.289,'fast',white)
        letter(b,'AVIATION',side(b,.513,.176),.694,.428,.151,'fast',white)
        return True
    elif p == 'frontEnd':
        letter(b,'PIAA',.422,.58,.574,.264,'black',YELLOW)
    elif p == 'rearEnd':
        letter(b,'Sun',.41,.138,.543,.097,'serif',BLUE)
        letter(b,'YKK',.401,.333,.643,.15,'black',BLUE)
        letter(b,'EUROPEAN',.419,.501,.761,.084,'bold',black)
        b.rect(0,.592,1,1,black)
        letter(b,'LYCRA',.419,.714,.628,.112,'thin',white)
    elif p in ('flap','flapRear','rearLogo'):
        panel_text(b,'MORSE',white,red,'bold',.602,.696)


def woodpecker(b,x,y,w,h):
    """Small beaked race emblem painted on the white tip."""
    def shape(nodes,color):
        b.path([(x+(i-.5)*w,y+(j-.5)*h) for i,j in nodes],color)
    shape([(.02,.337),(.241,.199),(.127,.064),(.422,.138),(.51,.058),
           (.574,.231),(.722,.449),(.607,.666),(.372,.786),(.239,.598),
           (.061,.669),(.186,.478)],'#821522')
    b.oval(x-.014*w,y-.1*h,.147*w,.198*h,WHITE)
    b.oval(x+.045*w,y-.081*h,.058*w,.121*h,BLACK)
    shape([(.373,.396),(.537,.348),(.721,.477),(.993,.341),(.876,.602),
           (.632,.607),(.482,.947),(.291,.581)],'#8E4B26')
    shape([(.373,.421),(.54,.401),(.708,.506),(.915,.412),(.852,.542),
           (.628,.552),(.488,.842),(.355,.581)],'#E5AB39')
    shape([(.362,.589),(.571,.552),(.49,.717)],'#A82E27')


def williams(b, p, d, c, l, alt):
    """The red Williams-Mecachrome with cream and gold spears."""
    red,white,gold,ink = c['base'],c['second'],c['accent'],c['dark']
    if p == 'pod':
        path(b,[(0,.086),(.178,.152),(.397,.65),(.508,.928),(.262,.841),(0,.653)],'#841620')
        winfield(b,.624,.437,.647,.516)
        b.rect(.343,.84,.859,.861,'#6C1517')
    elif p == 'deck':
        path(b,[(0,.435),((.29,.155),(.355,.422),(.546,.531)),
                ((.684,.612),(.819,.546),(1,.459))],gold,.117)
        path(b,[(0,.435),((.29,.155),(.355,.422),(.546,.531)),
                ((.684,.612),(.819,.546),(1,.459))],white,.069)
        letter(b,'Castrol',.757,.817,.159,.102,'fast',white)
    elif p == 'cover':
        b.clear(red)
        path(b,[(.177,.826),(.686,.272),(.936,.292),(.873,.862)],gold)
        path(b,[(.19,.816),(.692,.298),(.925,.317),(.86,.836)],WHITE)
        letter(b,'VELTINS',.643,.616,.409,.281,'narrow',BLACK)
        winfield(b,.817,.149,.206,.099)
        goodyear(b,.349,.904,.161,.055,gold)
    elif p == 'coverTop':
        b.clear(red)
    elif p == 'cockpit':
        b.path([(.22,.241),(1,.394),(1,.913),(.292,.838)],white)
        letter(b,'Castrol',.583,.593,.406,.277,'italic',red)
        castrol(b,.884,.598,.132,.344)
        winfield(b,.19,.427,.134,.079)
    elif p == 'sill':
        roo(b,.248,.596,.361,.196)
        b.path([(.53,.959),(.774,.512),(.537,0),(.779,0),(1,.29),(1,.513),
                (.682,.969)],gold)
        b.path([(.583,.933),(.861,.497),(.658,0),(.742,0),(.949,.402),
                (.953,.507),(.654,.927)],white)
    elif p == 'tub':
        b.path([(0,.093),(.329,.172),(.161,.393),(.05,.46),(.186,.284)],gold)
        path(b,[(.678,.243),((.811,.341),(.973,.093),(1,.124)),(1,1),(.771,.945)],gold)
        path(b,[(.699,.269),((.839,.376),(.973,.117),(1,.172)),(1,1),(.788,.926)],white)
        woodpecker(b,.851,.603,.136,.447)
    elif p == 'nose':
        winfield(b,.505,.108,.697,.065)
        container(b,.5,.231,.752,.064,white)
        letter(b,'VELTINS',.501,.231,.632,.039,'narrow',ink)
        bib(b,d,.5,.388,.647,.121,'fast',YELLOW)
        container(b,.5,.561,.792,.092,white)
        letter(b,'Castrol',.503,.559,.678,.061,'fast',red)
        container(b,.502,.709,.774,.089,white)
        letter(b,'SANYO',.499,.704,.638,.049,'bold',red)
        b.rect(0,.777,1,1,white)
        castrol(b,.493,.848,.411,.077)
        letter(b,'WILLIAMS',.5,.944,.452,.025,'bold',BLUE)
    elif p == 'fin':
        b.clear(red)
        letter(b,'MAGNETI',.451,.431,.712,.144,'bold',WHITE,angle=31)
        letter(b,'MARELLI',.55,.56,.699,.141,'bold',WHITE,angle=31)
    elif p == 'frontWing':
        b.clear(gold)
        b.rect(0,.473,1,.789,white)
        letter(b,'VELTINS',.498,.616,.627,.214,'narrow',BLACK)
    elif p == 'frontFlap':
        b.clear(red)
        winfield(b,.496,.489,.689,.488)
        b.rect(0,.926,1,1,gold)
        return True
    elif p == 'frontEnd':
        container(b,.437,.652,.669,.461,white)
        letter(b,'SONAX',.434,.644,.599,.302,'black','#AA1530')
    elif p == 'rearEnd':
        container(b,.485,.139,.809,.137,white,red,.018)
        letter(b,'Williams',.486,.138,.729,.087,'bold',red)
        castrol(b,.435,.387,.619,.319)
        goodyear(b,.401,.578,.679,.069,ink)
        bib(b,d,.471,.755,.459,.164,'bold',BLACK)
    elif p == 'flap':
        winfield(b,.5,.474,.741,.663)
    elif p == 'flapRear':
        roo(b,.51,.493,.404,.85)
    elif p == 'rearLogo':
        winfield(b,.496,.469,.592,.554)


ARTISTS = {
    '1998-arrows-a19': arrows,
    '1998-benetton-b198': benetton,
    '1998-ferrari-f300': ferrari,
    '1998-jordan-198': jordan,
    '1998-minardi-m198': minardi,
    '1998-prost-ap01': prost,
    '1998-sauber-c17': sauber,
    '1998-stewart-sf02': stewart,
    '1998-tyrrell-026': tyrrell,
    '1998-williams-fw20': williams,
}


def draw(b, part, d, c, l, alternate):
    return paint(ARTISTS, b, part, d, c, l, alternate)
