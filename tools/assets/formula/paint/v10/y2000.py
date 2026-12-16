"""2000 • eleven decorated chassis, including both Jordan specifications."""

from math import cos, sin, pi

from livery import pin, ribbon

from .y1999 import mclaren as mp414
from .jordan import hornet_late, mandible
from .marks import (
    BLACK, BLUE, RED, WHITE, YELLOW, agip, allianz, bib, bic, bmw, bridgestone, bull, bulls,
    castrol, circle, compaq, container, d2, de_post, diamond, gradient, hexagon,
    honda, korean, leaper, letter, lucky, marconi, marelli, mastercard, mild,
    mobil, nortel, orange_word, paint, panel_text, path, posthorn, repsol, sauber_sun,
    side, silver_flash, stack, star, teleglobe, telefonica, west, zepter,
)


def arrows(b,p,d,c,l,alt):
    """A21. Sharp demarcation on the top surface, full black flanks and orange floor."""
    orange,black,white=c['base'],c['second'],c['accent']
    if p=='pod':
        orange_word(b,.635,.502,.503,.529,orange)
        ribbon(b,lambda x:.857+.042*sin(pi*x),0,.043,orange)
        letter(b,'TOM WALKINSHAW RACING',.479,.931,.256,.059,'fast',white)
    elif p=='deck':
        b.clear(orange)
        path(b,[(.0,.647),(.334,.682),(.669,.777),(.963,.744),(.999,.749),
                (1,1),(0,1)],black)
        letter(b,'orange',.827,.572,.207,.134,'bold',white)
    elif p=='cover':
        path(b,[(0,.578),(.778,.581),(1,.598),(1,.881),(.0,.844)],black)
        letter(b,'REPSOL YPF',.551,.721,.609,.18,'fast',white)
        letter(b,'chello',.661,.408,.383,.216,'italic',black,white)
        b.oval(side(b,.661,.167),.416,.009,.022,white)
    elif p=='cockpit':
        b.clear(black)
        b.rect(.277,.668,1,1,orange)
        letter(b,'orange',.626,.836,.239,.167,'bold',white)
    elif p=='sill':
        b.clear(black)
        path(b,[(.054,.077),(.763,.089),((.952,.121),(.964,.49),(.796,.552)),
                (.058,.532),((.16,.396),(.129,.22),(.054,.077))],white,.017)
        letter(b,'EURO',side(b,.47,-.146),.309,.364,.194,'regular',white)
        letter(b,'BET',side(b,.47,.193),.309,.289,.195,'black',white)
        b.rect(0,.745,1,1,orange)
        letter(b,'BRIDGESTONE',.257,.861,.416,.072,'fast',black,white)
        marelli(b,.742,.851,.267,.137,black)
    elif p=='tub':
        path(b,[(0,0),(1,0),(1,.838),(.755,.781),(.576,.173),(.245,.069),(0,.066)],orange)
        letter(b,'LOST BOYS',.803,.508,.207,.205,'black',white,black)
        pin(b,[(.671,.794),(.889,.823),(.958,.698)],black,.023)
    elif p=='nose':
        letter(b,'chello',.262,.222,1.31,.064,'italic',black,angle=90)
        letter(b,'chello',.761,.222,1.31,.064,'italic',black,angle=-90)
        b.rect(0,.427,1,.65,black)
        repsol(b,.502,.507,.456,.118)
        bib(b,d,.507,.714,.563,.089,'fast',black)
        bridgestone(b,.501,.824,.378,.063,black,white)
        diamond(b,.5,.909,.382,.063,'#BF342B',WHITE)
    elif p=='frontWing':
        b.clear(orange)
        path(b,[(0,0),(.188,0),(.355,.39),(1,.42),(1,.91),(.752,.736),
                (.317,.67),(.058,.54)],black)
        path(b,[(.085,.464),(.817,.466),(.972,.889),(.204,.899),
                ((.08,.891),(.012,.566),(.085,.464))],white)
        b.oval(.254,.683,.064,.148,'#16306B')
        b.path([(.192,.68),(.267,.598),(.322,.695),(.266,.727)],'#F8A01E')
        letter(b,'EURO',side(b,.584,-.109),.681,.302,.232,'regular','#173E89')
        letter(b,'BET',side(b,.584,.152),.681,.221,.226,'black','#173E89')
    elif p=='frontFlap':
        b.clear(black)
        b.oval(.342,.273,.17,.192,orange)
        b.rect(.144,.248,.528,.289,white)
        path(b,[(.188,.301),((.207,.491),(.456,.521),(.508,.291))],'#D82314')
        letter(b,'REPSOL',.426,.572,.681,.18,'fast',white)
        letter(b,'YPF',.326,.795,.364,.184,'fast',white)
        return True
    elif p=='frontEnd':
        letter(b,'chello',.594,.663,.639,.289,'regular',black)
        b.rect(0,.893,1,1,black)
    elif p=='rearEnd':
        container(b,.46,.092,.749,.089,white)
        letter(b,'EUROBET',.464,.093,.691,.057,'bold',black)
        stack(b,[('LOST',.227,.467,.104,'bold',white),
                 ('BOYS',.364,.493,.107,'bold',white)],x=.379)
        diamond(b,.775,.291,.192,.117,'#C23226',white)
        letter(b,'BRIDGESTONE',.476,.494,.806,.055,'fast',black)
        bib(b,d,.475,.681,.42,.182,'bold',black)
    elif p in ('flap','flapRear','rearLogo'):
        b.clear(black)
        orange_word(b,.475,.499,.774,.758,orange)


def bar(b,p,d,c,l,alt):
    """BAR 002. Unbroken white, silver shoulder, white-on-red target and black lettering."""
    white,red,gold,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        lucky(b,.746,.51,.288,1.056,WHITE,tilt=-15)
        letter(b,'BRIDGESTONE',.474,.919,.149,.063,'fast',ink,white)
    elif p=='deck':
        gradient(b,'#DCDFDF',white,.0,.371)
        letter(b,'LUCKY STRIKE',.582,.494,.526,.126,'black',ink)
        lucky(b,.746,1.075,.284,.657,WHITE,tilt=-15)
    elif p=='cover':
        teleglobe(b,.641,.487,.437,.185,ink)
        honda(b,.519,.769,.392,.147,ink)
        path(b,[(.72,.071),(.956,.079),(.937,.165),(.763,.169)],'#D6D9E5')
        letter(b,'555',.861,.113,.139,.066,'fast',BLUE)
        stack(b,[('WORLD',.198,.114,.038,'bold',ink),
                 ('RACING',.238,.119,.037,'bold',ink)],x=.867)
        gradient(b,white,'#C5CCCF',.897,.985)
    elif p=='cockpit':
        gradient(b,'#EDEEEA','#CBD1D9',.33,.865)
        container(b,.218,.776,.191,.086,'#D22232')
        letter(b,'World Online',.212,.777,.158,.076,'fast',white)
    elif p=='sill':
        b.clear(white)
        container(b,.684,.383,.521,.183,'#B2252B')
        container(b,.815,.383,.259,.183,ink)
        b.oval(.684,.383,.072,.15,'#B2252B')
        b.oval(.684,.383,.062,.137,ink)
        b.oval(.684,.383,.053,.114,'#D33335')
        letter(b,'World Online',.684,.383,.48,.107,'bold',WHITE)
        b.rect(0,.926,1,1,'#C2C5CA')
    elif p=='tub':
        letter(b,'SEMA',side(b,.796,-.066),.401,.062,.105,'serif',ink)
        b.rect(.777,.337,.811,.461,'#4080AC')
        letter(b,'GROUP',side(b,.796,.064),.401,.076,.105,'serif',ink)
    elif p=='nose':
        lucky(b,.502,.272,.774,.161,WHITE,tilt=16)
        bib(b,d,.501,.552,.646,.126,'bold',ink)
        gradient(b,white,'#D0D2D1',.714,.89)
        letter(b,'E X C E L',.5,.752,.549,.024,'regular',ink)
        container(b,.5,.807,.454,.034,red)
        letter(b,'World Online',.5,.807,.418,.022,'fast',white)
        letter(b,'reynard',.499,.872,.478,.031,'fast',ink)
        b.oval(.507,.952,.114,.019,red)
        letter(b,'H',.502,.951,.103,.024,'bold',white)
    elif p=='fin':
        b.clear(white)
        bridgestone(b,.493,.504,.621,.557,ink)
    elif p=='frontWing':
        b.clear(white)
        letter(b,'bee-trade.com',.526,.786,.524,.211,'bold',ink)
    elif p=='frontFlap':
        b.clear(white)
        letter(b,'LUCKIES',.498,.539,.739,.527,'fast',ink)
        return True
    elif p=='frontEnd':
        letter(b,'SONAX',.445,.641,.722,.342,'black',red)
        b.rect(0,.866,1,.943,'#DDDFE2')
    elif p=='rearEnd':
        letter(b,'reynard',.462,.32,.76,.101,'fast',ink)
        bib(b,d,.475,.681,.498,.215,'bold',ink)
        container(b,.47,.121,.706,.126,red)
        letter(b,'World Online',.476,.118,.612,.074,'fast',white)
    elif p in ('flap','flapRear'):
        panel_text(b,'LUCKY STRIKE',white,ink,'black',.87,.638)
    elif p=='rearLogo':
        panel_text(b,'BRIDGESTONE',ink,white,'fast',.733,.422)


def benetton(b,p,d,c,l,alt):
    """B200, D2 period. Marconi on blue, overlaid with a thin cream underline."""
    cyan,blue,white,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        gradient(b,cyan,blue,.147,.611)
        path(b,[(.0,.0),(.42,.122),(.279,.513),(.34,.867),(.0,.846)],ink)
        marconi(b,.664,.438,.493,.528,white,ink)
        container(b,.351,.731,.131,.106,'#218554')
        letter(b,'BENETTON',.351,.731,.114,.044,'bold',white)
        letter(b,'BRIDGESTONE',.728,.876,.212,.077,'fast',white)
        letter(b,'CHARMILLES',.51,.877,.167,.064,'bold',white)
    elif p=='deck':
        gradient(b,'#50BEE3',cyan,.181,.882)
        b.mark('Marconi',.712,.671,.219,.119)
    elif p=='cover':
        gradient(b,'#2283BA','#48B9E4',.015,.679)
        letter(b,'MILD SEVEN',.617,.447,.584,.263,'bold',white,ink,14,7)
        container(b,.718,.726,.147,.079,white)
        letter(b,'WÜRTH',.716,.723,.133,.056,'bold',ink)
        d2(b,.56,.726,.112,.085,False)
    elif p=='cockpit':
        b.clear(cyan)
        b.rect(.04,.788,1,1,blue)
    elif p=='sill':
        b.clear(blue)
        agip(b,.151,.239,.226,.277)
        korean(b,.576,.537,.599,.409,white)
        b.oval(.165,.802,.089,.056,white)
        letter(b,'OMB',.167,.802,.131,.069,'bold',ink)
    elif p=='tub':
        gradient(b,cyan,blue,.0,.489)
        mild(b,.153,.197,.251,.157,ink,white)
        d2(b,.797,.455,.153,.304,False)
    elif p=='nose':
        mild(b,.5,.18,.692,.106,ink,white,True)
        bib(b,d,.502,.329,.579,.102,'bold',white,ink)
        letter(b,'Marconi',.497,.464,.68,.054,'italic',white,ink)
        agip(b,.499,.566,.526,.063)
        d2(b,.507,.656,.54,.049,False)
        bridgestone(b,.498,.769,.408,.064,white)
        marelli(b,.498,.864,.509,.052,white)
    elif p=='frontWing':
        b.clear(white)
        b.rect(0,.0,1,.469,blue)
        b.rect(0,.878,1,1,ink)
        bridgestone(b,.586,.683,.084,.162,ink)
    elif p=='frontFlap':
        b.clear(cyan)
        mild(b,.476,.501,.537,.795,ink,white,True)
        return True
    elif p=='frontEnd':
        b.clear(blue)
        mild(b,.404,.563,.664,.638,ink,white,True)
    elif p=='rearEnd':
        d2(b,.485,.151,.877,.191)
        bib(b,d,.477,.591,.539,.231,'bold',blue)
    elif p in ('flap','flapRear'):
        b.clear(blue)
        b.rect(0,.0,1,.672,cyan)
        mild(b,.496,.473,.908,.628,ink,white)
    elif p=='rearLogo':
        panel_text(b,'BRIDGESTONE',ink,white,'fast',.681,.339)


def jaguar(b,p,d,c,l,alt):
    """Jaguar R1. The checkline borders the white side, running up to the green nose."""
    green,white,red,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        path(b,[(0,0),(.267,0),(.421,.179),(1,.159),(1,.187),(.215,.38),(.0,.371)],red)
        path(b,[(0,0),(1,0),(1,.157),(.607,.18),(.357,.23),(.22,.422),(.0,.429)],green)
        letter(b,'HSBC',.576,.553,.349,.426,'serif',BLACK)
        hexagon(b,.854,.556,.181,.415,red)
        bib(b,d,.341,.384,.078,.267,'regular',BLACK)
        pin(b,[(.11,.817),(.35,.839),(.73,.867)],ink,.016)
        letter(b,'DHL',.665,.089,.147,.079,'fast',white)
        b.mark('hp',.823,.089,.079,.12)
        letter(b,'BECK’S',.934,.073,.106,.066,'bold',white)
    elif p=='deck':
        b.clear(green)
        gradient(b,green,'#3A7452',.133,.618)
        gradient(b,'#3A7452',green,.618,.991)
        ribbon(b,lambda x: .842+.086*x,.0,.013,red)
        pin(b,[(.08,.031),(.381,.188),(.543,.119)],white,.018)
    elif p=='cover':
        gradient(b,'#134C34','#337A50',.1,.792)
        leaper(b,.155,.129,.756,.669)
        letter(b,'JAGUAR',.689,.788,.329,.152,'serif',white)
    elif p=='cockpit':
        letter(b,'WORLDCOM',.78,.642,.375,.148,'italic',white)
        b.path([(.589,.526),(.606,.476),(.624,.516),(.717,.532),(.622,.546)],white)
    elif p=='sill':
        b.clear(green)
        letter(b,'BECK’S',.694,.467,.502,.185,'black',white,ink)
        letter(b,'BECK’S',.224,.828,.216,.063,'bold',white)
    elif p=='tub':
        path(b,[(0,.279),(.363,.397),(.685,.351),(.755,.295),
                ((.845,.277),(.931,.447),(1,.668)),(1,1),(0,1)],white)
        path(b,[(0,.279),(.363,.397),(.685,.351),(.755,.295),
                ((.845,.277),(.931,.447),(1,.668))],red,.014)
        letter(b,'LEAR',.806,.597,.105,.122,'bold',BLACK)
        circle(b,side(b,.806,-.069),.597,.073,red)
        letter(b,'L',side(b,.806,-.069),.597,.013,.105,'regular',white)
    elif p=='nose':
        letter(b,'LEAR',.561,.114,.496,.047,'bold',white)
        b.oval(.229,.119,.078,.018,white)
        letter(b,'L',.231,.117,.086,.023,'bold',red)
        letter(b,'JAGUAR',.494,.203,.618,.036,'serif',white)
        b.mark('hp',.5,.327,.464,.076)
        bib(b,d,.495,.521,.449,.097,'regular',white)
        letter(b,'BECK’S',.5,.716,.514,.043,'bold',white)
        b.oval(.5,.82,.127,.024,white)
        letter(b,'J',.5,.819,.107,.026,'italic',green)
        letter(b,'JAGUAR',.5,.896,.418,.025,'serif',white)
    elif p=='frontWing':
        b.clear(white)
        gradient(b,white,green,.653,.955)
        b.rect(0,.955,1,1,green)
        letter(b,'BRIDGESTONE',.469,.838,.521,.138,'fast',white,ink)
    elif p=='frontFlap':
        b.clear(white)
        letter(b,'DHL',.515,.531,.409,.516,'fast',red)
        return True
    elif p=='frontEnd':
        letter(b,'HSBC',side(b,.439,-.135),.579,.516,.306,'serif',BLACK)
        hexagon(b,side(b,.439,.271),.579,.223,.348,red)
    elif p=='rearEnd':
        letter(b,'BRIDGESTONE',.471,.118,.838,.062,'fast',ink,white)
        for k in range(3):
            for j in range(18):
                a=(j+1)*pi/17
                b.oval(.465+(.298+.047*k)*cos(a),.391+(.073+.024*k)*sin(a),
                       .009,.005,white)
        letter(b,'Visteon',.461,.344,.685,.112,'regular',white)
        bib(b,d,.479,.695,.476,.241,'regular',white)
    elif p in ('flap','flapRear'):
        b.clear(white)
        letter(b,'HSBC',.355,.481,.503,.631,'serif',BLACK)
        hexagon(b,.747,.489,.257,.794)
    elif p=='rearLogo':
        panel_text(b,'JAGUAR',green,white,'serif',.583,.516)


def jordan(b,p,d,c,l,alt):
    """EJ10 and EJ10B. Three black cuts at the tail and two Deutsche Post marks."""
    yellow,black=c['base'],c['second']
    late=d.id.endswith('ej10b')
    if p=='pod':
        path(b,[(0,.0),(.551,.0),(.501,.41),(.404,.79),(.129,.852),(.0,.628)],yellow)
        for i in range(3):
            u=.248+i*.078
            path(b,[(u,.0),(u+.038,.0),(u+.066,.25),
                    ((u+.108,.464),(u+.043,.627),(u-.004,.739)),
                    ((u+.044,.489),(u+.069,.288),(u,.0))],black)
        b.rect(0,.828,1,1,black)
        stack(b,[('BENSON &',.31,.473,.248,'fast',WHITE),
                 ('HEDGES',.598,.454,.236,'fast',WHITE)],x=.69)
        letter(b,'F1jordan.com',.639 if late else .579,.907,.244,.065,'fast',yellow)
        letter(b,'PURAC' if late else 'Anglian Water',.804,.909,.144,.057,'bold',yellow)
        letter(b,'Pilsner Urquell',.409,.904,.156,.068,'italic',yellow)
    elif p=='deck':
        b.clear(yellow)
        path(b,[(.522,.45),(.937,.633),(.983,.959),(.397,1),(.457,.893)],black)
        letter(b,'Lucent',.874,.467,.186,.106,'bold',black)
        zepter(b,.331,.76,.201,.107,black)
    elif p=='cover':
        path(b,[(.222,.69),(.769,.686),(.812,.857),(.277,.851)],black)
        letter(b,'MUGEN',.682,.777,.141,.075,'fast',WHITE)
        letter(b,'HONDA',.449,.777,.157,.075,'bold',WHITE)
        letter(b,'H',.563,.774,.049,.093,'black',WHITE)
        posthorn(b,.754,.352,.289,.497,black)
        mastercard(b,.478,.548,.161,.141)
    elif p=='coverTop':
        b.clear(yellow)
        zepter(b,.422,.298,.631,.234,black)
    elif p=='cockpit':
        # Painted on the tub itself. The inlet has no protruding board here.
        de_post(b,.793 if late else .821,.531,.369 if late else .331,.644,black)
        letter(b,'PEARL',.445,.282,.112,.057,'serif',black)
    elif p=='tub':
        hornet_late(b,d.year,yellow,black)
        mastercard(b,.126,.316,.187,.435)
        b.rect(.0,.849,.385,1,black)
        b.path([(.277,.288),(.354,.332),(.301,.378),(.396,.409),(.275,.528)],black)
    elif p=='nose':
        letter(b,'BENSON &',.5,.301,2.218,.08,'black',black,angle=90)
        letter(b,'BRIDGESTONE',.5,.538,.741,.027,'fast',black)
        bib(b,d,.5,.634,.637,.104,'fast',black)
        posthorn(b,.504,.729,.398,.074,black)
        bridgestone(b,.493,.819,.364,.051,black,WHITE)
        letter(b,'brother',.5,.878,.432,.023,'bold',black)
        letter(b,'H',.5,.924,.173,.038,'regular',black)
    elif p=='fin':
        mandible(b,d.year,yellow,black)
    elif p=='frontWing':
        b.clear(black)
        letter(b,'HEDGES' if b.left else 'BENSON',.503,.671,.783,.283,'fast',WHITE)
    elif p=='frontFlap':
        b.clear(black)
        letter(b,'PlayStation',.522,.724,.677,.342,'regular',WHITE)
        posthorn(b,.503,.258,.108,.464,yellow)
        for s in (-1,1):
            b.path([(.505+s*.038,.106),(.51+s*.138,.051),(.503+s*.073,.31)],WHITE)
        return True
    elif p=='frontEnd':
        posthorn(b,.128,.425,.146,.26,black)
        letter(b,'Deutsche Post',.449,.743,.784,.219,'bold',black)
    elif p=='rearEnd':
        container(b,.486,.153,.783,.147,'#243C80')
        letter(b,'brother',.489,.154,.735,.103,'bold',WHITE)
        letter(b,'BRIDGESTONE',.481,.28,.761,.063,'fast',black,WHITE)
        letter(b,'INTERCOND',.469,.384,.732,.062,'bold',black)
        posthorn(b,.465,.529,.347,.15,black)
        b.rect(.0,.648,1,1,black)
        bib(b,d,.568,.784,.438,.212,'fast',yellow)
    elif p in ('flap','flapRear'):
        panel_text(b,'BENSON & HEDGES',black,WHITE,'fast',.931,.689)
    elif p=='rearLogo':
        b.clear(yellow)


def mclaren(b,p,d,c,l,alt):
    """MP4/15. Carried-over star decals, with the longer silver engine cover."""
    silver,black,red,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        b.clear(ink)
        silver_flash(b,.622,.489,.786,1.068,ink,WHITE,.173)
        west(b,.666,.469,.403,.499)
        letter(b,'McLaren.com',.311,.191,.164,.073,'bold',WHITE)
        path(b,[(.021,.336),(.329,.621),(.72,.958),(.92,.887)],'#545A6A',.02)
    elif p=='deck':
        b.clear(ink)
        gradient(b,'#3D4656','#666D76',.0,.489)
        gradient(b,'#666D76',ink,.489,.999)
        for z in (.62,.782):
            path(b,[(z+.086,.386),((z+.087,.471),(z+.091,.542),(z-.012,.598)),
                    (z+.084,.751),(z-.056,.683),((z-.174,.566),(z-.06,.511),
                     (z+.086,.386))],ink)
            path(b,[(z+.082,.392),((z+.057,.5),(z+.052,.556),(z-.028,.579)),
                    (z+.064,.69),(z-.033,.643),((z-.129,.55),(z-.051,.495),
                     (z+.082,.392))],red)
    elif p=='cover':
        gradient(b,'#808799','#DEE0E4',.0,.534)
        gradient(b,'#DEE0E4',silver,.534,1)
        mobil(b,.724,.407,.344,.176,ink)
        star(b,side(b,.554,-.258),.696,.062,.157,ink)
        letter(b,'Mercedes-Benz',side(b,.55,.033),.699,.472,.143,'serif',ink)
        container(b,.849,.176,.162,.134,ink)
        letter(b,'BOSS',.849,.174,.144,.088,'serif',WHITE)
        pin(b,[(.0,.986),(.476,.831),(.728,.843),(1,.866)],ink,.069)
    elif p=='sill':
        b.clear(ink)
        stack(b,[('COMPUTER',.386,.511,.121,'fast',WHITE),
                 ('ASSOCIATES',.529,.524,.116,'fast',WHITE)],x=.368)
        bib(b,d,.773,.463,.259,.296,'bold',WHITE)
        pin(b,[(.491,.053),(.722,.22),(.852,.431)],silver,.014)
    elif p=='rearEnd':
        stack(b,[('SCHÜCO',.089,.769,.084,'bold',WHITE),
                 ('LOCTITE',.24,.806,.112,'fast',WHITE),
                 ('WARSTEINER',.374,.77,.062,'serif',WHITE)],x=.456)
        letter(b,'BRIDGESTONE',.478,.494,.707,.047,'fast',WHITE)
        b.oval(.657,.704,.097,.046,WHITE)
        b.oval(.654,.705,.054,.023,red)
    elif p=='nose':
        # MP4/15 and MP4/16 have a silver brow above the red lip.
        gradient(b,silver,'#F2F3F4',0.,.26,False)
        b.rect(.259,0.,.741,1.,'#F2F3F4')
        gradient(b,'#F2F3F4',silver,.74,1.,False)
        gradient(b,'#F0F1F4','#818B9F',.894,.967)
        b.rect(0.,.967,1.,1.,'#818B9F')
        west(b,.5,.136,.635,.066)
        bib(b,d,.502,.338,.577,.109,'bold',red)
        mobil(b,.5,.49,.644,.058,ink)
        if d.year==2000:
            star(b,.5,.67,.557,.068,ink)
        bridgestone(b,.5,.848,.503,.066,ink)
    else:
        return mp414(b,p,d,c,l,alt)


def minardi(b,p,d,c,l,alt):
    """M02 with the GP250 panel, silver lightning flashes and lime endplates."""
    lime,blue,silver,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        path(b,[(0,.111),(.369,.222),(.674,.427),(.559,.439),(.821,.515),(1,.466),
                (1,.558),(.612,.657),(.495,.454),(.177,.327),(.023,.361)],blue)
        path(b,[(.29,.194),(.656,.376),(.554,.403),(.839,.479),(.698,.435),(.761,.398)],silver)
        path(b,[(0,.621),(.293,.468),(.186,.526),(.461,.629),(.559,.565),(.738,.651),
                (1,.538),(.901,.638),(.467,.681),(.1,.71)],silver)
        b.rect(0,.841,1,1,ink)
        letter(b,'WWW.MINARDI.IT',.739,.129,.407,.115,'black',ink)
        letter(b,'GP 250',.771,.309,.276,.157,'fast',ink)
        bib(b,d,.433,.53,.127,.175,'bold',ink)
        letter(b,'DOIMO',.689,.764,.176,.117,'black',ink)
        letter(b,'FOX',.529,.761,.103,.119,'black',RED)
        letter(b,'Cimatron',.751,.911,.139,.069,'italic',WHITE)
    elif p=='deck':
        gradient(b,lime,'#EDF450',.0,.481)
        path(b,[(.128,.14),(.359,.419),(.664,.507),(.512,.536),(.801,.69),
                (.949,.557),(.753,.815),(.183,.369)],silver)
        path(b,[(.132,.184),(.42,.514),(.639,.647),(.534,.649),
                (.891,.903),(.483,.743)],blue)
    elif p=='cover':
        telefonica(b,.639,.432,.586,.297,blue,slope=16)
        letter(b,'FONDMETAL',.809,.757,.235,.093,'black',ink)
        circle(b,.791,.578,.052,WHITE)
        letter(b,'E',.791,.58,.033,.072,'black',RED)
        b.oval(.328,.766,.055,.059,ink)
        letter(b,'M.M.',.329,.767,.081,.033,'bold',lime)
    elif p=='cockpit':
        b.clear(lime)
        b.path([(.518,.259),(.701,.417),(.638,.771),(.541,.747),(.467,.452)],blue)
        b.path([(.466,.387),(.509,.366),(.499,.671)],RED)
        letter(b,'PSN',.578,.506,.169,.154,'fast',WHITE)
        letter(b,'Lois',.849,.419,.107,.086,'bold',ink)
    elif p=='sill':
        b.clear(lime)
        path(b,[(0,.042),(.363,.276),(.793,.27),(1,.179),(.923,.303),
                (.62,.406),(.756,.416),(.361,.466),(.0,.326)],blue)
        path(b,[(0,.344),(.23,.461),(.674,.506),(.819,.613),(.458,.583)],silver)
        letter(b,'FREZZA',.258,.828,.414,.135,'black',ink)
        container(b,.733,.778,.381,.155,WHITE)
        b.oval(.737,.774,.049,.071,'#BF2923')
        letter(b,'MUSASHI',.732,.784,.349,.067,'bold',ink)
    elif p=='tub':
        path(b,[(0,.348),(.2,.436),(.332,.371),(.228,.432),(.677,.516),
                (.821,.424),(.677,.688),(.596,.558),(.19,.654),(.037,.529)],blue)
        path(b,[(.0,.369),(.243,.437),(.316,.388),(.284,.454),
                (.619,.478),(.407,.535),(.331,.5),(.197,.569)],silver)
        telefonica(b,.153,.245,.196,.111,blue)
    elif p=='nose':
        letter(b,'FONDMETAL',.497,.193,.631,.028,'black',ink)
        telefonica(b,.5,.386,.764,.06,blue)
        letter(b,'DOIMO',.497,.501,.516,.046,'black',ink)
        bib(b,d,.495,.663,.568,.099,'bold',ink)
        marelli(b,.504,.773,.509,.047,ink)
        bridgestone(b,.493,.877,.376,.064,ink,WHITE)
        for k in (-1,1):
            b.path([(.5+.5*k,.54),(.5+.186*k,.678),(.5+.344*k,.673),
                    (.5+.407*k,.957),(.5+.501*k,.761)],blue)
    elif p=='frontWing':
        b.clear(lime)
        letter(b,'BRIDGESTONE',.416,.729,.672,.171,'fast',ink)
        b.rect(0,.917,1,1,ink)
    elif p=='frontFlap':
        b.clear(lime)
        container(b,.32,.346,.357,.294,WHITE)
        letter(b,'FONDMETAL',.319,.349,.314,.161,'fast',RED)
        return True
    elif p=='frontEnd':
        telefonica(b,.584,.703,.656,.283,blue)
    elif p=='rearEnd':
        b.clear(lime)
        b.path([(0,0),(1,0),(1,.139),(.447,.046),(.0,.198)],blue)
        letter(b,'PSN',.457,.267,.607,.123,'fast',blue)
        letter(b,'CIC',.497,.414,.412,.092,'bold',ink)
    elif p in ('flap','flapRear'):
        b.clear(blue)
        telefonica(b,.501,.491,.831,.692,lime)


def lion(b,x,y,w,h):
    """Raised paw and bent rear leg of the Peugeot emblem."""
    b.path([(x+u*w,y+v*h) for u,v in
            ((.0,-.415),(.212,-.504),(.343,-.37),(.281,-.249),(.351,-.084),
             (.221,.141),(.301,.311),(.461,.358),(.421,.514),(.249,.502),
             (.171,.321),(.089,.342),(-.21,.423),(-.181,.528),(-.491,.481),
             (-.371,.328),(-.222,.315),(-.118,.046),(-.235,.073),
             (-.346,.137),(-.419,.066),(-.325,-.069),(-.183,-.143),(-.292,-.246),
             (-.479,-.231),(-.415,-.394),(-.209,-.391),(.026,-.197),
             (.087,-.31),(-.059,-.322))],WHITE)
    path(b,[(x+.23*w,y+.139*h),((x+.681*w,y-.082*h),(x+.219*w,y-.426*h),
            (x+.428*w,y-.553*h))],WHITE,.053*h)


def yahoo(b,x,y,w,h,ink=YELLOW):
    letter(b,'Y',side(b,x,-.402*w),y-h*.036,.236*w,h*.964,'serif',ink)
    letter(b,'A',side(b,x,-.214*w),y+h*.134,.157*w,h*.656,'serif',ink)
    letter(b,'H',side(b,x,-.043*w),y,.178*w,h*.91,'serif',ink)
    letter(b,'OO',side(b,x,.221*w),y+h*.089,.354*w,h*.667,'serif',ink)
    letter(b,'!',side(b,x,.454*w),y,.086*w,h*.943,'fast',ink)


def prost(b,p,d,c,l,alt):
    """AP03, small yellow Yahoo on the sill and large calligraphic mark behind it."""
    blue,navy,gold,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        gradient(b,blue,navy,.126,.799)
        b.rect(0,.769,1,1,ink)
        pin(b,[(.213,.199),(.596,.326),(.906,.223)],'#3A5094',.025)
        yahoo(b,.671,.431,.509,.373,gold)
        letter(b,'www.prostgp.com',.649,.876,.411,.077,'italic',WHITE)
    elif p=='deck':
        gradient(b,'#2355A1',blue,.0,.811)
        ribbon(b,lambda x: .394+.289*x,0,.026,'#452E89')
    elif p=='cover':
        gradient(b,'#1A3171','#1260A3',.103,.821)
        letter(b,'GAULOISES',.61,.451,.586,.228,'serif',WHITE,angle=14)
        letter(b,'PEUGEOT',.695,.78,.286,.117,'bold',WHITE)
        container(b,.717,.626,.174,.094,RED)
        letter(b,'TOTAL',.717,.629,.14,.059,'bold',WHITE)
    elif p=='cockpit':
        yahoo(b,.397,.482,.207,.114,gold)
        bic(b,.824,.664,.269,.221)
    elif p=='sill':
        b.clear(navy)
        b.path([(.702,.239),(.792,.32),(.792,.467),(.766,.424),
                (.767,.37),(.741,.369),(.751,.547),(.701,.515)],'#DA302D')
        b.oval(.673,.551,.128,.037,'#F9CA20')
        b.oval(.686,.591,.107,.029,'#158D87')
        container(b,.551,.749,.571,.162,WHITE)
        letter(b,'PlayStation',.551,.749,.524,.123,'regular',ink)
    elif p=='tub':
        gradient(b,blue,navy,.085,.836)
        letter(b,'AGFA',.165,.226,.139,.147,'bold',WHITE)
        b.path([(.248,.224),(.271,.163),(.287,.22),(.271,.291)],'#E22F31')
        pin(b,[(.59,.738),(.829,.778),(.956,.624)],'#354883',.017)
    elif p=='nose':
        letter(b,'PEUGEOT',.5,.137,.647,.04,'bold',WHITE)
        letter(b,'AGFA',.492,.264,.478,.044,'bold',WHITE)
        bib(b,d,.497,.412,.64,.078,'fast',ink,WHITE)
        yahoo(b,.502,.536,.578,.037,gold)
        b.rect(.153,.611,.846,.669,RED)
        letter(b,'TOTAL',.502,.641,.604,.044,'bold',WHITE)
        lion(b,.497,.755,.466,.113)
        bridgestone(b,.5,.916,.303,.047,WHITE)
    elif p=='frontWing':
        b.clear(navy)
        b.rect(0,.879,1,1,ink)
        letter(b,'BRIDGESTONE',.536,.807,.539,.095,'fast',WHITE)
    elif p=='frontFlap':
        b.clear(blue)
        letter(b,'GAULOISES',.5,.509,.842,.592,'serif',WHITE)
        return True
    elif p=='frontEnd':
        letter(b,'BRIDGESTONE',.424,.597,.704,.198,'fast',BLACK,WHITE,outline=8)
    elif p=='rearEnd':
        letter(b,'Sodexho',.47,.208,.789,.119,'elegant',WHITE)
        pin(b,[(.079,.226),(.82,.249)],RED,.014)
        letter(b,'PlayStation',.464,.647,.683,.088,'regular',WHITE)
    elif p=='flap':
        panel_text(b,'GAULOISES',blue,WHITE,'serif',.877,.686)
    elif p=='flapRear':
        panel_text(b,'BRIDGESTONE',ink,WHITE,'fast',.839,.49)


def sauber(b,p,d,c,l,alt):
    """C19. Tall turquoise intake shoulder and red number on yellow."""
    blue,teal,yellow,ink=c['base'],c['second'],c['accent'],c['dark']
    red='#BD2632'
    if p=='pod':
        b.clear(blue)
        path(b,[(0,.17),((.36,.133),(.659,.446),(1,.277)),
                (1,1),(.291,.864),(.0,.603)],teal)
        pin(b,[(.286,.201),(.80,.324),(.992,.279)],'#1A597B',.014)
        letter(b,'MALAYSIA',.79,.187,.273,.132,'bold',red,WHITE,outline=5)
        letter(b,'PETRONAS',.632,.621,.597,.353,'black',WHITE,ink,outline=4)
    elif p=='deck':
        b.clear(blue)
        path(b,[(.0,.224),(.506,.29),(.789,.415),(.391,.399),(.0,.747)],teal)
        path(b,[(.0,.856),(.188,.778),(.682,.438),(.225,.732)],'#1E6AA6')
    elif p=='cover':
        gradient(b,blue,'#2E499B',.125,.906)
        sauber_sun(b,.799,.352,.296,.546)
        letter(b,'Red Bull',.677,.733,.391,.219,'bold',red,WHITE,outline=8)
    elif p=='cockpit':
        letter(b,'fkg.com',.838,.434,.236,.093,'regular',WHITE)
    elif p=='sill':
        b.clear(blue)
        letter(b,'BRIDGESTONE',.738,.574,.38,.064,'fast',WHITE)
        path(b,[(.0,.937),(.306,.621),(.995,.717),(1,1),(0,1)],teal)
        letter(b,'BRIDGESTONE',.46,.825,.388,.055,'fast',ink,WHITE)
    elif p=='tub':
        gradient(b,'#254890',ink,.02,.832)
        letter(b,'parmalat',.11,.289,.211,.207,'bold',WHITE)
        b.oval(1,.469,.118,.582,yellow)
        bull(b,.858,.574,.134,.521,fill=red,outline=.035)
    elif p=='nose':
        letter(b,'Red Bull',.494,.127,.483,.047,'bold',red,WHITE)
        bulls(b,.498,.191,.612,.06)
        letter(b,'CATIA',.501,.441,.541,.039,'bold',WHITE)
        marelli(b,.499,.534,.517,.059,WHITE)
        bridgestone(b,.502,.631,.344,.064,WHITE)
        b.oval(.501,1,.841,.307,yellow)
        bib(b,d,.503,.803,.597,.11,'bold',red,ink)
        bull(b,.5,.94,.229,.027,fill=red,edge=None)
    elif p=='fin':
        b.clear(blue)
        b.oval(.499,.453,.21,.169,WHITE)
        letter(b,'hp',.504,.453,.339,.232,'italic',blue)
    elif p=='frontWing':
        letter(b,'Bull' if b.left else 'Red',.492,.637,.733,.451,'bold',red,WHITE,outline=6)
    elif p=='frontFlap':
        b.clear(blue)
        letter(b,'Red Bull',.496,.241,.413,.303,'bold',red,WHITE,outline=5)
        bulls(b,.497,.649,.308,.389)
        return True
    elif p=='frontEnd':
        letter(b,'PETRONAS',.431,.61,.702,.267,'black',WHITE)
    elif p=='rearEnd':
        b.clear(teal)
        b.rect(.0,.0,1,.357,blue)
        letter(b,'BRIDGESTONE',.474,.453,.808,.073,'fast',ink,WHITE)
        bib(b,d,.45,.673,.547,.229,'bold',red,WHITE)
    elif p=='flap':
        b.clear(blue)
        letter(b,'Red Bull',.492,.513,.769,.631,'bold',red,WHITE,outline=6)
    elif p=='flapRear':
        panel_text(b,'parmalat',ink,WHITE,'bold',.817,.542)
    elif p=='rearLogo':
        panel_text(b,'SAUBER PETRONAS',blue,WHITE,'bold',.762,.431)


def williams(b,p,d,c,l,alt):
    """FW22. White BMW launch season with a charcoal stripe under the cockpit."""
    white,navy,silver,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        b.clear(white)
        path(b,[(.0,.226),(.316,.262),(.816,.172),(1,.206),(1,.848),
                (.772,.871),(.348,.81),(.0,.602)],navy)
        path(b,[(.0,.228),(.39,.227),((.531,.33),(.462,.613),(.323,.65)),(.0,.666)],white)
        bib(b,d,.347,.449,.141,.201,'bold',ink)
        compaq(b,.685,.522,.506,.382,white)
        pin(b,[(.153,.713),(.323,.78),(.776,.914),(.993,.889)],navy,.02)
    elif p=='deck':
        b.clear(white)
        path(b,[(.0,0),(.68,.239),(.871,.497),(.758,.682),(.275,.375)],navy)
        pin(b,[(.057,.396),(.451,.536),(.718,.739),(.99,.78)],silver,.023)
    elif p=='cover':
        b.clear(navy)
        path(b,[(.577,0),(1,0),(1,.231),(.88,.201),(.652,.162)],white)
        path(b,[(0,.792),((.316,.602),(.661,.506),(1,.533)),
                (1,1),(0,1)],white)
        allianz(b,.657,.361,.39,.206,white)
        letter(b,'BMW Power',.628,.735,.356,.128,'fast',ink)
        letter(b,'11880',.862,.117,.148,.085,'bold',ink)
    elif p=='cockpit':
        letter(b,'VELTINS',.432,.405,.306,.16,'narrow',ink)
    elif p=='sill':
        b.clear(white)
        path(b,[(.0,.173),(.427,.174),(1,.31),(1,.658),(.617,.511),(.0,.59)],navy)
        letter(b,'Castrol',side(b,.442,.105),.373,.524,.188,'fast',white)
        castrol(b,side(b,.442,-.266),.373,.169,.217)
        pin(b,[(.0,.63),(.499,.553),(.92,.678)],silver,.017)
    elif p=='tub':
        path(b,[(.0,.388),(.819,.441),((.91,.413),(.812,.198),(.654,.011)),
                (.846,.0),(1,.439),(1,.661),(.0,.639)],navy)
        pin(b,[(.632,.016),(.821,.201),(.9,.327),(.907,.45),(.799,.504),
               (.673,.511),(.647,.505)],navy,.013)
    elif p=='nose':
        letter(b,'BMW Power',.5,.11,.706,.036,'fast',navy)
        letter(b,'VELTINS',.499,.266,.537,.038,'narrow',ink)
        container(b,.499,.343,.433,.077,ink)
        letter(b,'F1',.499,.342,.314,.048,'fast',white)
        bib(b,d,.501,.497,.601,.091,'black',ink)
        container(b,.5,.639,.394,.071,navy)
        letter(b,'REUTERS',.5,.639,.327,.033,'bold',white)
        path(b,[(.0,.518),(.126,.627),((.184,.749),(.837,.755),(.877,.627)),
                (1,.517),(1,1),(0,1)],navy)
        b.rect(.488,.746,.512,1,white)
        bmw(b,.5,.761,.324,.061)
    elif p=='fin':
        b.clear(white)
        bridgestone(b,.501,.364,.562,.41,ink)
    elif p=='frontWing':
        b.clear(navy)
        letter(b,'PAQ' if b.left else 'COM',.581,.652,.685,.421,'fast',white)
        b.rect(0,.921,1,.955,white)
    elif p=='frontFlap':
        b.clear(navy)
        nortel(b,.486,.495,.667,.692,white)
        return True
    elif p=='frontEnd':
        letter(b,'BRIDGESTONE',.43,.471,.722,.168,'fast',white)
        b.oval(.793,.714,.071,.122,white)
        letter(b,'F1',.791,.715,.108,.103,'fast',navy)
    elif p=='rearEnd':
        container(b,.489,.171,.873,.118,white)
        letter(b,'REUTERS',.494,.171,.779,.071,'bold',ink)
        container(b,.472,.446,.644,.33,navy,white,.014)
        castrol(b,.474,.447,.565,.284)
    elif p=='flap':
        b.clear(navy)
        compaq(b,.497,.493,.781,.614,white)
    elif p=='flapRear':
        panel_text(b,'BRIDGESTONE',navy,white,'fast',.846,.396)


ARTISTS = {
    '2000-arrows-a21': arrows,
    '2000-bar-002': bar,
    '2000-benetton-b200': benetton,
    '2000-jaguar-r1': jaguar,
    '2000-jordan-ej10': jordan,
    '2000-jordan-ej10b': jordan,
    '2000-mclaren-mp4-15': mclaren,
    '2000-minardi-m02': minardi,
    '2000-prost-ap03': prost,
    '2000-sauber-c19': sauber,
    '2000-williams-fw22': williams,
}


def draw(b, part, d, c, l, alternate):
    return paint(ARTISTS, b, part, d, c, l, alternate)
