"""1989. Últimas evoluciones de 1988, primeros V10 y nuevos V12.

Las referencias por evento y chasis figuran en research/classic/1989.json.
"""
from livery import pin, ribbon
from paint.classic.marks import (paint_season, IVORY, INK, BLUE, RED, Patch, flag,
                                 box, oval, number, ford, mobil, gy, camel,
                                 camel_type, agip, star, breaker, red_peak, marlboro,
                                 bp, ferrari_shield, fiat, digital, loto, dancer,
                                 gitanes, honda, leyton, amk, cimarron, ansa, lois,
                                 minardi_badge, fondmetal, rial, ici, canon, barclay,
                                 tricotex, castrol, west)
from paint.classic.partners import (faure, lm, camel_panel, pirelli, ags_badge,
                                    usfg, arrows_badge, footwork, sevenup,
                                    gillette, sanyo, bulova, riello, bioptron,
                                    five, malizia, lista, stag, jagermeister,
                                    nikols, lucchini, longines, sponsor_group,
                                    antar, rhone, viel, lotus_disc, diavia, glass,
                                    osama, shell, mclaren_crest, chevrons,
                                    scm, simod, moneytron, sirena, xp, parcels,
                                    yamaha, toshiba, elf)
from paint.classic.y1988 import (benetton_knot, sisley, himont, fineco, facom,
                                 haute_normandie, elkron)


def draw(b, part, d, c, labels, alternate):
    return paint_season(HANDLERS,b,part,d,c)


def ags89(b,p,d,c):
    # Tarquini. En Mónaco aún utilizaba el JH23B con el arco al aire y LM.
    # El JH24 de agosto ya montaba la admisión carenada. Cambian los pontones.
    open_roll=d.id.endswith('23b')
    navy,yellow,white,dark=d.art['colors']
    blue='#435A77' if open_roll else '#364C68'
    if p=='pod':
        x=.548 if open_roll else .51
        faure(b,x,.541,.205 if open_roll else .244,.444,navy)
        number(b,d.number,.894 if open_roll else .797,.536,.112,.345,white,'serif')
        pin(b,[(.034,.857),(.37,.893),(.839,.883),(1,.843)],'#243248',.017)
    elif p=='cover':
        if open_roll:
            camel_panel(b,.686,.621,.254,.258,navy,yellow)
            b.oval(.439,.275,.104,.074,dark)
            b.rect(.333,.275,.563,.326,dark)
        else:
            camel_panel(b,.769,.631,.296,.217,navy,yellow)
            b.word('RACING',.412,.79,.087,.033,'fast',white)
    elif p=='cockpit':
        if open_roll:
            b.rect(.144,.304,.425,.573,'#EDE2B1')
            b.rect(.263,.305,.436,.379,RED)
            b.word('mta',.293,.484,.194,.079,'bold',navy)
        else:
            b.word('mta',.292,.548,.212,.118,'bold','#D17038',stretch=True)
            b.word('G. TARQUINI',.326,.337,.215,.062,'bold',white)
            flag(b,.173,.337,.057,.079,['#219A63',white,RED])
    elif p=='tub':
        b.path([(0,0),(.572,0),(.421,.029),(0,.055)],blue)
        ags_badge(b,.095,.412,.046,.128)
        gy(b,.104,.671,.113,.055,white)
    elif p=='nose':
        # En las imágenes de frente se ve el 40 oscuro sobre un reflejo azul.
        b.clear(navy)
        b.path([(.046,.016),(.482,0),(.966,.016),(.91,.891),(.738,.96),
                (.493,.976),(.227,.961),(.091,.904)],blue)
        faure(b,.501,.093,.741,.084,navy)
        if open_roll:
            lm(b,.498,.257,.773,.132)
        else:
            b.word('mta',.497,.256,.522,.063,'bold',white,stretch=True)
        b.rect(.201,.485,.779,.492,dark)
        number(b,d.number,.501,.716,.726,.098,dark,'serif')
        ags_badge(b,.5,.92,.149,.029)
    elif p in ('frontEnd','rearEnd'):
        rear=p=='rearEnd'
        b.clear(dark)
        if open_roll:
            lm(b,.654 if rear else .312,.413 if rear else .541,
               .529 if rear else .341,.233 if rear else .322)
            if not rear:
                b.rect(.038,.886,.969,.924,yellow)
        if rear:
            gy(b,.654,.178,.644,.081,white)
    elif p=='frontWing':
        b.clear(dark)
    elif p=='frontFlap':
        b.clear(dark if open_roll else navy)
        return True
    elif p in ('flap','flapRear','rearWing'):
        b.clear(dark)
        if p=='flapRear' and not open_roll:
            gy(b,.493,.472,.634,.361,white)


def a11(b,p,d,c):
    # Warwick, Mónaco. El ala delantera cambia de color justo en el arranque
    # del puente central. El final granate sube hasta la arista del morro.
    white,wine,ink,carbon=d.art['colors']
    blue='#162441'
    if p=='pod':
        b.path([(0,.394),(.291,.47),(.871,.488),(1,.485),(1,1),(0,1)],wine)
        line=[(0,.381),(.285,.427),(.679,.43),(1,.438)]
        pin(b,line,blue,.057)
        b.rect(.243,.494,.991,.514,'#AD5A68')
        b.rect(.177,.931,.995,.979,'#371720')
    elif p=='cover':
        usfg(b,.649,.588,.459,.386,wine)
        mobil(b,.792,.313,.202,.081,True,blue)
        ford(b,.828,.191,.141,.066)
        b.path([(0,.707),(.056,.667),(.191,.65),(.201,.694),
                (.098,.732),(.034,.785),(0,.788)],ink)
        b.path([(0,.778),(.061,.745),(.152,.839),(.196,.986),(0,1)],wine)
        pin(b,[(.126,.925),(.169,.891),(.2,.794)],blue,.017)
    elif p=='cockpit':
        b.word('Derek Warwick',.432,.475,.311,.068,'regular',ink)
        flag(b,.639,.478,.064,.075,[blue,white,RED,white,blue],False)
        breaker(b,.87,.423,.059,.148)
    elif p=='tub':
        b.clear(white)
        line=[(0,.494),(.58,.483),(.621,.45),(.627,.017),(.676,.001),(1,0)]
        b.path(line+[(1,1),(0,1)],wine)
        pin(b,line,blue,.036)
        pin(b,[(0,.533),(.587,.515),(.634,.453),(.638,.083)],white,.013)
        b.word('maxon',.097,.681,.123,.093,'bold',white,stretch=True)
        b.word('MOTOR',.098,.787,.089,.056,'narrow',white,stretch=True)
    elif p=='nose':
        b.clear(white)
        usfg(b,.5,.083,.792,.104,wine,False)
        b.word('ASSET MANAGEMENT',.503,.17,.643,.014,'bold',blue,stretch=True)
        footwork(b,.502,.329,.746,.043)
        b.oval(.497,.503,.291,.045,wine)
        b.oval(.504,.501,.212,.031,white)
        b.rect(.516,.487,.803,.511,white)
        b.rect(.5,.501,.723,.515,wine)
        b.path([(0,.631),(.233,.598),(.489,.589),(.779,.603),(1,.632),
                (1,1),(0,1)],wine)
        pin(b,[(0,.608),(.246,.577),(.51,.57),(.787,.584),(1,.612)],blue,.013)
        b.word('C G',.499,.672,.418,.039,'black',white,stretch=True)
        number(b,d.number,.499,.799,.725,.123,white,'black')
        arrows_badge(b,.501,.931,.311,.046)
    elif p=='frontWing':
        b.clear(white if b.left else wine)
        if b.left:
            ford(b,.381,.573,.371,.217)
            b.word('COSWORTH',.372,.79,.391,.089,'bold',blue)
        else:
            b.rect(.941,.078,1,.947,'#BC6E77')
    elif p=='frontFlap':
        b.clear(white if b.left else wine)
        if not b.left:
            pin(b,[(.044,.761),(.988,.721)],'#B86776',.016)
        return True
    elif p=='frontEnd':
        b.clear(wine)
        b.word('Raychem',.362,.692,.582,.243,'fast',white,stretch=True)
    elif p=='rearEnd':
        # Placa de tres colores. La tipografía y la diagonal reflejan la
        # inclinación del lateral correspondiente, sin invertir las letras.
        b.clear(white)
        b.path([(0,0),(.768,0),(.371,.236),(.151,.234),(.144,.86),(0,1)],carbon)
        b.path([(.178,.418),(.665,.907),(.184,.907)],'#B92C34')
        pin(b,[(.17,.392),(.703,.95)],carbon,.023)
        b.word('CAMOZZI',.497,.386,.817,.124,'black',ink,angle=-50,stretch=True)
        number(b,d.number,.803,.196,.38,.245,'#B6282E','narrow')
    elif p in ('flap','flapRear'):
        b.clear(white)
        usfg(b,.503,.48,.633,.839,wine,False)
        b.rect(0,.919,1,.952,wine)
    elif p=='rearWing':
        b.clear(white)


def benetton89(b,p,d,c):
    # Nannini y Pirro en el relevo de modelos. La transición al HB agranda
    # Riello, la V amarilla se abre y 7up sustituye los patrocinios del DFR.
    hb=d.id.endswith('189')
    green,red,yellow,black=d.art['colors']
    blue='#1064AE' if hb else '#1567B1'
    if p=='pod':
        b.clear(blue)
        lower=.431 if hb else .493
        b.path([(lower,.983),(.624,.001),(1,.001),(1,1)],red)
        riello(b,.793 if hb else .812,.46,.353 if hb else .302,
               .657 if hb else .582,'Heating Systems' if hb else 'CALDAIE')
        gillette(b,.367,.49,.263 if hb else .236,.419)
    elif p=='deck':
        b.clear(blue)
        b.path([(.57 if hb else .588,1),(.746,.04),(.737,0),(1,0),(1,1)],red)
        if hb:
            b.path([(.179,0),(.715,.301),(.955,.26),(1,.427),(1,0)],yellow)
        else:
            b.path([(.161,0),(.495,.298),(.897,.511),(1,.596),(1,0)],yellow)
        sisley(b,.422,.722,.217,.217)
    elif p=='cover':
        b.clear(yellow)
        b.path([(0,0),(.102,0),(.406,.788),(.493,.988),(0,1)],blue)
        b.path([(.577,1),(.871,.857),(1,.851),(1,1)],red)
        if hb:
            ford(b,.468,.47,.142,.173)
            mobil(b,.672,.603,.254,.189,True)
            camel_type(b,.758,.35,.122,.073)
        else:
            mobil(b,.71,.546,.269,.216,True)
            ford(b,.498,.456,.164,.174)
    elif p=='fin':
        b.clear(yellow)
        b.path([(.221,.013),(.426,.345),(.703,.778),(.741,.978),
                (1,1),(1,0)],green)
        camel_type(b,.472,.701,.233,.091)
        camel(b,.47,.821,.11,.105)
    elif p=='cockpit':
        b.clear(green)
        b.path([(0,.819),(.491,.98),(.548,1),(0,1)],red)
        b.word('benetton',.573,.462,.744,.246,'regular',IVORY,stretch=True)
    elif p=='tub':
        sanyo(b,.093,.611,.162,.178)
        b.rect(.537,0,.643,1,red)
        b.oval(.594,.378,.037,.138,IVORY)
        b.oval(.591,.377,.027,.103,red)
        b.word('R',.591,.377,.039,.159,'black',IVORY)
    elif p=='nose':
        benetton_knot(b,.499,.149,.727,.198,IVORY)
        ford(b,.5,.326,.428,.059)
        sisley(b,.499,.431,.554,.058)
        b.rect(0,.535,1,.644,red)
        b.word('RIELLO',.497,.59,.78,.062,'narrow',IVORY,stretch=True)
        number(b,d.number,.499,.817,.581,.112,IVORY,'narrow')
        b.oval(.499,.921,.105,.009,'#6DA572')
    elif p=='frontWing':
        b.clear(black)
        sanyo(b,.49,.668,.771,.326)
    elif p=='frontFlap':
        b.clear(black)
        bulova(b,.484,.485,.744,.608)
        return True
    elif p=='frontEnd':
        if hb:
            b.clear(yellow)
            ink=black
        else:
            b.clear('#A41B24')
            ink=IVORY
        b.word('GANCIA',.408,.703,.674,.293,'serif',ink,stretch=True)
        b.oval(.846,.777,.062,.141,BLUE)
        b.oval(.853,.76,.045,.112,IVORY)
        b.word('G',.849,.758,.076,.174,'serif',red)
    elif p=='rearEnd':
        b.clear(black)
        gy(b,.483,.121,.817,.081,IVORY)
        if hb:
            sevenup(b,.492,.275,.793,.211,True)
            number(b,d.number,.481,.567,.496,.251,IVORY,'narrow')
            b.oval(.186,.811,.103,.071,IVORY)
            b.word('R',.186,.811,.092,.084,'serif',red)
        else:
            number(b,d.number,.223,.326,.312,.227,IVORY,'narrow')
            sevenup(b,.696,.329,.51,.207,True)
            b.oval(.726,.533,.121,.077,IVORY)
            b.oval(.726,.531,.088,.051,red)
    elif p in ('flap','flapRear'):
        b.clear('#0D6948')
        if hb:
            for x in (.094,.903):
                sevenup(b,x,.207,.158,.337)
            sevenup(b,.501,.544,.524,.972)
        else:
            for x in (.238,.755):
                sevenup(b,x,.498,.263,.733)
    elif p=='rearWing':
        b.clear(black)


def bt58(b,p,d,c):
    # Brundle, combinando la línea de cintura y los flancos de Budapest con
    # la vista elevada de Mónaco. El panel del motor va sobre la ranura.
    white,blue,red,black=d.art['colors']
    if p=='pod':
        b.clear(blue)
        b.path([(0,.01),(.274,.006),(.161,.25),(.074,.343),(0,.393)],white)
        bioptron(b,.637,.492,.581,.421)
    elif p=='deck':
        b.clear(white)
        b.path([(.017,.562),(.221,.629),(.521,.947),(.935,.945),
                (.999,.821),(1,1),(0,1)],blue)
    elif p=='cover':
        b.clear(white)
        b.path([(0,.008),(.132,.008),(.19,.427),(.181,.599),(.057,.817),
                (0,.991)],blue)
        b.word('Nippon Shinpan',.593,.574,.547,.128,'serif',blue,stretch=True)
        b.rect(.426,.858,.749,.905,black)
        pin(b,[(.409,.85),(.773,.842)],'#B4B7BD',.013)
    elif p=='cockpit':
        b.clear(white)
        b.path([(.754,0),(1,0),(1,.155)],blue)
        b.word('Martin Brundle',.408,.389,.24,.062,'italic',blue)
        flag(b,.558,.386,.043,.073,[blue,white,red,white,blue],False)
    elif p=='tub':
        b.path([(0,.97),(.256,.904),(.679,.801),(1,.979),(1,1),(0,1)],blue)
    elif p=='nose':
        b.path([(.081,0),(.911,0),(.878,.169),(.712,.389),(.501,.518),
                (.295,.398),(.127,.16)],blue)
        pin(b,[(.098,0),(.161,.144),(.319,.386),(.501,.484),
               (.685,.39),(.839,.144),(.893,0)],'#223454',.009)
        number(b,d.number,.496,.657,.901,.142,blue,'fast')
        b.path([(.367,.782),(.661,.782),(.492,.853)],blue)
        b.path([(.43,.796),(.585,.796),(.494,.823)],white)
        b.oval(.498,.881,.091,.012,blue)
    elif p=='frontWing':
        b.clear(white)
        pin(b,[(.006,.9),(.919,.9)],blue,.021)
        flag(b,.084,.813,.057,.224,['#168553',white,red])
    elif p=='frontFlap':
        b.clear(blue)
        b.rect(.012,0,.305,1,white)
        pirelli(b,.623,.533,.541,.422)
        return True
    elif p=='frontEnd':
        b.clear(blue)
        b.path([(.091,.718),(.425,.301),(.64,.573),(.441,.76)],'#B91D33')
        b.path([(.084,.71),(.315,.237),(.534,.459),(.427,.431)],white)
    elif p=='rearEnd':
        b.clear(blue)
        pirelli(b,.488,.123,.847,.085)
        b.word('BRABHAM',.474,.234,.616,.049,'bold',white)
        number(b,d.number,.467,.49,.679,.332,white,'black')
    elif p in ('flap','flapRear'):
        b.clear(blue)
        for x in (.269,.728):
            bioptron(b,x,.528,.393,.504)
    elif p=='rearWing':
        b.clear(blue)


def c3(b,p,d,c):
    # Moreno en Silverstone. La cuña amarilla acaba en una línea finísima
    # a la altura de Himont. La azul asciende hasta la espina de la toma.
    white,blue,yellow,black=d.art['colors']
    light='#5D85C4'
    if p=='pod':
        b.clear(blue)
        b.path([(0,0),(.715,0),(.311,.056),(0,.12)],yellow)
        b.word('MAGNABOSCO',.34,.539,.234,.119,'bold',white,stretch=True)
    elif p=='deck':
        b.clear(blue)
        b.path([(0,0),(.728,0),(.462,.58),(.251,.747),(.141,1),(0,1)],yellow)
    elif p=='cover':
        b.clear(white)
        b.path([(0,0),(.392,0),(.531,.468),(.687,.781),(.908,.945),
                (.999,.973),(1,1),(0,1)],light)
        b.path([(0,0),(.316,0),(.406,.511),(.607,.779),(.782,.917),
                (1,.99),(1,1),(0,1)],yellow)
        malizia(b,.397,.724,.218,.088)
        five(b,.819,.31,.248,.367,black)
        b.word('Cappello',.857,.568,.167,.063,'bold',black)
        b.path([(.726,.546),(.769,.546),(.75,.609)],black)
        b.oval(.749,.559,.01,.014,yellow)
        pin(b,[(.12,.881),(.471,.912),(.891,.979)],blue,.012)
    elif p=='cockpit':
        b.path([(0,.8),(.96,.982),(1,1),(0,1)],light)
        b.path([(0,.849),(.779,.977),(1,1),(0,1)],yellow)
        himont(b,.192,.476,.089,.147,'#3458A9')
        b.word('HIMONT',.582,.465,.642,.158,'bold',blue,stretch=True)
    elif p=='tub':
        b.path([(0,.346),(.446,.529),(.814,.764),(1,.807),(1,1),(0,1)],blue)
        pin(b,[(0,.364),(.461,.546),(.913,.778)],yellow,.028)
        pin(b,[(0,.414),(.467,.596),(.917,.821)],light,.011)
        b.word('IDEA',.117,.606,.119,.101,'serif',white,stretch=True)
        b.word('ORIENT',.116,.797,.152,.113,'bold',white,stretch=True)
    elif p=='nose':
        b.path([(0,.211),(.104,.409),(.157,.841),(.434,.981),
                (.556,.981),(.832,.838),(.899,.409),(1,.209),(1,1),(0,1)],light)
        b.path([(0,.42),(.093,.66),(.134,.867),(.423,.988),
                (.542,.989),(.867,.861),(.903,.638),(1,.417),(1,1),(0,1)],yellow)
        himont(b,.499,.206,.541,.067,'#456BAC')
        b.word('HIMONT',.5,.28,.607,.042,'bold',black)
        b.word('Lpr',.498,.519,.589,.079,'serif',blue,stretch=True)
        number(b,d.number,.499,.71,.709,.126,black)
        agip(b,.5,.844,.472,.083)
        b.oval(.504,.932,.116,.016,yellow)
    elif p=='frontEnd':
        b.clear(black)
        b.word('BIMO',.411,.734,.528,.242,'serif',white,stretch=True)
    elif p in ('frontWing','frontFlap'):
        b.clear('#D8D9D4')
        b.rect(0,.841,1,.897,'#F1F2EF')
        return True
    elif p=='rearEnd':
        b.clear(black)
        b.word('Lpr',.484,.141,.624,.153,'serif','#16846B',stretch=True)
        b.word('LA CINQ',.489,.309,.822,.097,'bold',white,stretch=True)
        agip(b,.502,.45,.449,.135)
        number(b,d.number,.335,.674,.518,.229,white,'narrow')
    elif p in ('flap','flapRear','rearWing'):
        b.clear('#CCCED2')


def fc188b(b,p,d,c):
    # Rojo del cockpit de Moreno, rectángulos negros del capó y base verde
    # del pontón. Para Mónaco se retiró el 5 de La Cinq del morro morado,
    # por lo que se toma la configuración completa de Jacarepaguá.
    yellow,green,blue,black=d.art['colors']
    violet='#302447'
    if p=='pod':
        b.path([(0,.135),(.344,.443),(.47,.52),(.955,.599),(1,.677),
                (1,1),(0,1)],green)
        ribbon(b,lambda x: .318+.362*x,0,.033,'#A7BE61')
        b.word('MAGNABOSCO',.432,.291,.229,.087,'bold',black,stretch=True)
        b.word('Lpr',.306,.611,.084,.144,'serif',yellow)
        b.word('LOCO',.558,.639,.144,.171,'black',yellow)
    elif p=='deck':
        b.path([(0,.39),(.234,.542),(.499,.914),(.861,1),(0,1)],'#CDD13E')
    elif p=='cover':
        malizia(b,.439,.531,.234,.148)
        b.word('MAGNABOSCO',.43,.767,.259,.095,'bold',black,stretch=True)
        b.oval(.261,.754,.016,.047,black)
        five(b,.712,.646,.14,.204,violet)
    elif p=='cockpit':
        b.rect(0,.001,1,.143,'#BF2832')
        b.word('HIMONT',.497,.493,.812,.181,'bold',black,stretch=True)
    elif p=='tub':
        b.path([(0,.611),(.452,.623),(.54,1),(0,1)],green)
        b.word('IDEA',.071,.756,.103,.071,'serif',yellow)
        b.word('AST',.198,.757,.069,.061,'bold',yellow)
        b.path([(.289,0),(.63,0),(.699,1),(.411,1)],violet)
    elif p=='nose':
        himont(b,.496,.147,.483,.077,'#2860AD')
        b.word('HIMONT',.498,.241,.791,.048,'bold',black,stretch=True)
        b.rect(0,.29,1,.624,violet)
        five(b,.5,.463,.643,.242,'#3873AB')
        b.word('Lpr',.496,.68,.683,.064,'serif',green,stretch=True)
        number(b,d.number,.501,.797,.709,.114,black,'black')
        b.oval(.499,.918,.143,.019,blue)
        b.oval(.499,.917,.066,.009,yellow)
    elif p=='frontWing':
        b.clear(yellow)
        malizia(b,.497,.547,.881,.648)
    elif p=='frontFlap':
        b.clear(violet)
        b.word('MAGNABOSCO',.479,.5,.643,.278,'italic',IVORY)
        return True
    elif p=='frontEnd':
        b.clear(yellow)
        b.word('BIMO',.382,.682,.614,.261,'serif',black,stretch=True)
    elif p=='rearEnd':
        b.clear(yellow)
        b.word('Lpr',.492,.143,.748,.17,'serif',green,stretch=True)
        b.word('FRENI E FRIZIONI',.498,.269,.588,.043,'bold',green)
        box(b,'LA CINQ',.485,.386,1,.144,violet,IVORY,'bold')
        number(b,d.number,.471,.605,.621,.296,black,'black')
    elif p in ('flap','flapRear'):
        b.clear(yellow)
        b.word('HIMONT',.494,.506,.865,.651,'regular',black,stretch=True)


def f189(b,p,d,c):
    # Caffi, Hungaroring. El 04 de exhibición usa franjas en lugar del
    # rótulo visto en la carrera y se toma sólo como guía de escala.
    red,white,ink,black=d.art['colors']
    if p=='pod':
        lucchini(b,.737,.532,.368,.447,red)
        sponsor_group(b,.444,.383,.146,.204)
        b.rect(.376,.523,.506,.715,white)
        b.rect(.376,.523,.429,.715,'#F1CE2D')
        agip(b,.402,.617,.047,.149)
        b.word('Agip',.468,.623,.059,.11,'bold',ink,stretch=True)
        b.word('BMS',.277,.534,.057,.091,'fast',white)
    elif p=='cover':
        b.clear(red)
        b.path([(.162,.843),(.458,.527),(.95,.488),(.981,.555),
                (.968,.798),(.228,.865)],white)
        red_peak(b,.527,.664,.101,.163)
        red_peak(b,.866,.637,.09,.171)
        b.word('Marlboro',.705,.669,.248,.137,'serif',ink,stretch=True)
        nikols(b,.8,.354,.189,.135)
        b.word('A. CAFFI',.854,.904,.156,.033,'fast',white)
        flag(b,.738,.904,.042,.044,['#1C7F39',white,red])
    elif p=='tub':
        b.word('FIN-ECO',.097,.701,.174,.159,'bold',white,stretch=True)
        b.path([(.006,.81),(.029,.701),(.029,.79)],'#B9CDDE')
        b.oval(.207,.675,.01,.036,white)
    elif p=='cockpit':
        b.word('A. CAFFI',.236,.491,.181,.074,'fast',white)
        b.word('SCUDERIA ITALIA',.756,.539,.269,.051,'bold',white)
    elif p=='nose':
        b.rect(0,.01,1,.173,white)
        red_peak(b,.497,.034,.523,.065)
        b.word('Marlboro',.497,.118,.837,.049,'serif',ink,stretch=True)
        b.path([(.367,.207),(.631,.207),(.477,.289)],BLUE)
        b.path([(.391,.227),(.496,.196),(.511,.265)],white)
        b.word('FIN-ECO',.501,.342,.775,.046,'bold',white,stretch=True)
        lucchini(b,.5,.456,.675,.051,red)
        agip(b,.496,.565,.438,.109)
        b.word('MAGNETI MARELLI',.498,.649,.693,.022,'bold',white)
        number(b,d.number,.499,.76,.764,.137,white,'narrow')
        b.word('BMS',.498,.883,.387,.037,'fast',white)
    elif p=='frontEnd':
        b.clear('#4776BA')
        b.word('SCUDERIA',.362,.546,.579,.181,'fast',white,stretch=True)
        b.word('ITALIA',.387,.749,.407,.162,'fast',white,stretch=True)
    elif p=='frontWing':
        b.clear(black)
        pirelli(b,.492,.682,.636,.249)
    elif p=='frontFlap':
        b.clear(black)
        return True
    elif p=='rearEnd':
        b.clear(black)
        b.rect(.108,.065,.823,.246,'#F8D639')
        agip(b,.213,.16,.208,.148)
        b.word('Agip',.527,.155,.402,.128,'bold',black,stretch=True)
        pirelli(b,.475,.361,.697,.103)
        number(b,d.number,.554,.674,.544,.28,white,'narrow')
    elif p in ('flap','flapRear'):
        b.clear(white)
        marlboro(b,.495,.503,.601,.653)
    elif p in ('rearWing','rearLogo'):
        b.clear(white)
        b.rect(0,.889,1,1,black)


def er188b(b,p,d,c):
    # Foitek en Mónaco, chasis blanco con pintura mínima. El filete recorre
    # el hombro bajo del lomo y cae sobre la junta de las entradas.
    white,red,ink,carbon=d.art['colors']
    if p=='pod':
        b.clear(white)
        b.path([(0,.836),(.768,.902),(1,.872),(1,1),(0,1)],'#D7D5C9')
        pin(b,[(0,.922),(.773,.94),(1,.928)],red,.016)
    elif p=='deck':
        b.clear(white)
        b.path([(0,0),(.93,0),(.628,.174),(.329,.197),(.133,.192)],red)
    elif p=='cover':
        b.clear(white)
        b.path([(0,.756),(.21,.785),(.616,.879),(.907,.94),
                (1,.99),(0,1)],red)
        pin(b,[(.087,.687),(.294,.749),(.608,.837),(.844,.91)],ink,.017)
        lista(b,.569,.658,.196,.091)
        breaker(b,.874,.548,.045,.089)
    elif p=='cockpit':
        b.word('G FOITEK',.157,.484,.188,.071,'narrow',ink,stretch=True)
        b.path([(0,.867),(.075,.895),(.113,1),(0,1)],red)
    elif p=='tub':
        b.word('EUROBRUN',.113,.717,.109,.061,'fast',ink)
        b.rect(.054,.77,.183,.831,red)
    elif p=='nose':
        lista(b,.501,.212,.532,.054)
        for k in range(3):
            y=.421+.031*k
            for sign in (-1,1):
                def lane(x):
                    return .5+sign*x
                b.path([(lane(.016),y), (lane(.259),y+.025),
                        (lane(.308),y+.05),(lane(.067),y+.031)],'#A82E39')
        number(b,d.number,.502,.698,.748,.115,ink,'black')
        agip(b,.501,.819,.436,.091)
        b.word('LISTA',.498,.895,.383,.022,'fast',BLUE)
        b.rect(.021,.944,.979,1,'#667282')
    elif p in ('rearWing','rearEnd','frontEnd','frontWing','flap','flapRear'):
        b.clear(carbon)
        if p=='rearEnd':
            pirelli(b,.387,.137,.527,.069)
    elif p=='frontFlap':
        b.clear('#747981')
        b.rect(.052,.845,.902,.956,carbon)
        return True


def er189(b,p,d,c):
    # Foitek en Hungría, antes del chasis negro con Alpha de Suzuka.
    orange,ink,white,black=d.art['colors']
    if p=='pod':
        b.clear(orange)
        jagermeister(b,.365,.507,.388,.497)
        stag(b,.858,.486,.131,.542)
        b.rect(.01,.868,.973,.923,'#D9431C')
    elif p=='deck':
        b.clear(orange)
        b.path([(.91,.853),(.942,.501),(.997,.31),(.987,.827)],'#DB471E')
    elif p=='cover':
        lista(b,.574,.578,.169,.087,ink)
        number(b,d.number,.263,.775,.111,.157,ink,'fast')
        breaker(b,.862,.58,.051,.089)
        b.oval(.765,.583,.016,.027,'#BB212B')
        b.word('E',.765,.581,.023,.039,'bold',white)
        b.path([(0,.812),(.149,.771),(.291,.91),(.313,1),(0,1)],black)
    elif p=='cockpit':
        b.word('G. FOITEK',.202,.511,.237,.066,'condensed',ink,stretch=True)
    elif p=='tub':
        b.word('EUROBRUN',.091,.616,.111,.058,'fast',ink)
        b.oval(.079,.734,.044,.084,white)
        b.word('OZ',.078,.733,.063,.096,'black',ink)
    elif p=='nose':
        stag(b,.5,.199,.679,.125)
        b.rect(.192,.287,.808,.349,'#DDDFE2')
        lista(b,.499,.319,.521,.048,ink)
        b.oval(.501,.473,.284,.043,'#292B2D')
        b.oval(.506,.465,.186,.031,orange)
        number(b,d.number,.498,.743,.751,.12,ink,'black')
        agip(b,.499,.846,.419,.09)
        b.rect(.059,.909,.94,.958,white)
        b.word('BREMA',.502,.937,.573,.034,'narrow',BLUE,stretch=True)
    elif p=='rearEnd':
        b.clear(black)
        pirelli(b,.378,.15,.518,.085)
        box(b,'BREMA',.473,.322,.52,.159,white,'#254579','narrow')
    elif p=='frontFlap':
        b.clear(black)
        pirelli(b,.483,.557,.703,.503)
        return True
    elif p in ('frontWing','frontEnd','rearWing','flap','flapRear'):
        b.clear(black)


def f640(b,p,d,c):
    # Mansell en Hungría. El escudo y el relojero se repiten en la cara
    # frontal de cada toma, antes de la hendidura negra del lateral.
    red,white,yellow,black=d.art['colors']
    if p=='pod':
        b.rect(.342,.29,.517,.826,white)
        agip(b,.428,.557,.135,.496)
        sponsor_group(b,.246,.576,.103,.293,white)
        b.word('SKF',.162,.749,.052,.084,'bold',white)
    elif p=='sill':
        b.clear(red)
        ferrari_shield(b,.5,.456,.706,.555)
        longines(b,.5,.809,.853,.147,white)
    elif p=='cover':
        fiat(b,.485,.663,.281,.151)
        b.rect(.715,.615,.891,.771,white)
        red_peak(b,.8,.646,.118,.053)
        b.word('Marlboro',.799,.723,.158,.067,'serif',black,stretch=True)
        b.word('N. MANSELL',.799,.841,.137,.04,'bold',white)
        breaker(b,.922,.693,.037,.089)
    elif p=='cockpit':
        flag(b,.111,.428,.069,.081,[BLUE,white,RED,white,BLUE],False)
        b.word('N. MANSELL',.279,.427,.212,.077,'fast',white)
    elif p=='nose':
        b.rect(.327,.053,.667,.119,yellow)
        b.word('Ferrari',.501,.084,.307,.041,'serif',black,stretch=True)
        agip(b,.497,.247,.519,.102)
        b.word('EniChem',.499,.42,.827,.048,'black',white,stretch=True)
        number(b,d.number,.499,.667,.844,.163,white,'black')
        b.word('MAGNETI',.499,.825,.736,.045,'bold',white,stretch=True)
        b.word('MARELLI',.5,.87,.688,.039,'bold',white,stretch=True)
        b.word('WEBER',.501,.916,.572,.028,'fast',white,stretch=True)
        ferrari_shield(b,.499,.958,.138,.029)
    elif p=='frontWing':
        b.clear(black)
    elif p=='frontFlap':
        b.clear(black)
        gy(b,.472,.517,.729,.398,white)
        return True
    elif p=='frontEnd':
        b.clear(black)
        digital(b,.321,.638,.476,.289)
    elif p=='rearEnd':
        b.clear(black)
        b.rect(.124,.077,.904,.253,white)
        b.word('Agip',.512,.166,.496,.151,'bold',black,stretch=True)
        gy(b,.501,.328,.791,.067,white)
        number(b,d.number,.471,.591,.647,.305,white,'narrow')
    elif p=='flap':
        b.clear(black)
        gy(b,.498,.486,.548,.316,white)
    elif p=='flapRear':
        b.clear('#E0E2DD')
        agip(b,.359,.51,.123,.516)
        b.word('Agip',.586,.528,.256,.604,'bold',black,stretch=True)


def sare(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    # Cuatro mayúsculas de trazos inclinados. La barra de la E queda aislada.
    q.path([(.218,.204),(.115,.153),(.053,.21),(.059,.294),(.19,.409),
            (.213,.534),(.191,.717),(.105,.803),(.018,.743)],ink,.158)
    q.path([(.197,.869),(.377,.14),(.437,.857)],ink,.141)
    q.path([(.241,.575),(.402,.595)],ink,.138)
    q.path([(.441,.859),(.542,.153),(.675,.157),(.693,.274),
            (.645,.463),(.488,.508),(.658,.834)],ink,.146)
    q.path([(.988,.158),(.807,.157),(.73,.777),(.967,.843)],ink,.141)
    q.path([(.709,.529),(.972,.443)],ink,.151)


def first(b,p,d,c):
    # Prototipo de Bolonia. No es el Life L190, que reutilizó el proyecto.
    blue,yellow,white,dark=d.art['colors']
    if p=='pod':
        b.clear(blue)
        b.path([(0,0),(1,0),(1,.406),(.699,.332),(.287,.439),(0,.5)],white)
        b.path([(.339,.407),(.389,.195),(.851,.141),(.914,.237),(.903,.715),
                (.779,.91),(.421,.939)],'#08182E')
        sare(b,.639,.611,.499,.571,white)
        b.word('FIRST',.286,.249,.121,.073,'bold',blue)
    elif p=='deck':
        b.clear(yellow)
        b.path([(0,.816),(.626,.744),(1,.787),(1,1),(0,1)],white)
    elif p=='cover':
        b.clear(yellow)
        b.path([(0,0),(.302,.281),(.623,.433),(.968,.388),(1,.478),
                (1,.649),(.626,.608),(.208,.403),(0,.392)],blue)
        b.oval(.594,.742,.025,.052,blue)
    elif p=='fin':
        b.clear(yellow)
        b.rect(.052,.821,.992,1,blue)
        b.oval(.812,.612,.092,.134,white)
        b.word('9',.811,.606,.112,.162,'bold',dark)
    elif p=='cockpit':
        b.clear(blue)
        b.path([(0,.609),(.589,.655),(1,.593),(1,1),(0,1)],yellow)
        b.word('Tarquini',.327,.445,.393,.171,'italic',white,stretch=True)
        flag(b,.566,.494,.083,.086,['#258B48',white,RED])
    elif p=='tub':
        b.clear(yellow)
        b.path([(0,0),(.382,0),(.533,.312),(.843,.575),(1,.604),
                (1,0),(0,0)],blue)
        b.path([(0,.629),(.533,.786),(.898,.718),(1,.721),(1,1),(0,1)],white)
    elif p=='nose':
        b.clear(blue)
        b.path([(.221,.003),(.759,.003),(.844,.083),(.738,.164),(.267,.164),(.156,.083)],yellow)
        b.word('FIRST',.504,.086,.519,.047,'narrow',blue)
        number(b,d.number,.508,.768,.892,.126,white,'narrow')
        b.rect(.271,.875,.738,.91,white)
        b.word('JUDD',.501,.889,.348,.02,'bold',blue)
    elif p in ('frontWing','rearWing'):
        b.clear(white)
    elif p=='frontFlap':
        b.clear(white)
        return True
    elif p=='frontEnd':
        b.clear(blue)
    elif p=='rearEnd':
        b.clear(blue)
        number(b,d.number,.364,.396,.675,.467,white,'narrow')
    elif p in ('flap','flapRear'):
        b.clear(white)
        sare(b,.515,.532,.579,.728,blue)


def js33(b,p,d,c):
    # Arnoux, Mónaco. En el JS33 los signos se alinean en la parte alta,
    # a diferencia del material oscuro de entrada y los flancos lisos.
    blue,white,red,navy=d.art['colors']
    if p=='pod':
        b.clear(blue)
        pin(b,[(.025,.132),(.58,.064),(.898,.069),(1,.107)],'#366AB1',.014)
    elif p=='cover':
        dancer(b,.664,.412,.153,.236)
        gitanes(b,.633,.712,.552,.221)
        b.word('R. Arnoux',.875,.515,.103,.038,'italic',white)
        flag(b,.941,.513,.024,.044,[BLUE,white,RED])
    elif p=='cockpit':
        loto(b,.386,.524,.759,.269)
    elif p=='nose':
        dancer(b,.5,.122,.532,.117)
        for i,k in enumerate('LOTO'):
            y=.238+i*.092
            if k=='O':
                b.rect(.228,y-.046,.772,y+.046,white)
                b.oval(.5,y,.252,.04,red)
                b.oval(.5,y,.149,.024,white)
            else:
                b.word(k,.497,y,.499,.08,'black',white,stretch=True)
        antar(b,.5,.625,.628,.056)
        number(b,d.number,.497,.766,.779,.125,white,'black')
        b.word('Ligier',.5,.937,.43,.032,'elegant',white)
    elif p=='frontWing':
        b.clear(INK)
    elif p=='frontFlap':
        b.clear(blue)
        gitanes(b,.496,.516,.654,.593)
        return True
    elif p=='frontEnd':
        b.clear(blue)
    elif p=='rearEnd':
        b.clear(blue)
        antar(b,.498,.144,.86,.127)
        number(b,d.number,.461,.376,.591,.258,white,'black')
        gy(b,.489,.595,.738,.058,white)
        b.word('brembo',.418,.714,.376,.049,'round',white)
        b.word('FACOM',.421,.783,.406,.053,'bold',white)
    elif p in ('rearWing','flap','flapRear'):
        b.clear(navy)
        if p!='rearWing':
            loto(b,.498,.483,.473,.669)


def larrousse_plate(b,n,base,number_color):
    b.clear(base)
    b.rect(0,.035,.974,.14,'#B32431')
    b.word('HAUTE NORMANDIE',.5,.085,.823,.055,'narrow',IVORY,stretch=True)
    b.oval(.416,.217,.052,.025,'#D6A333')
    b.oval(.61,.217,.054,.025,'#D6A333')
    viel(b,.461,.396,.692,.213)
    number(b,n,.374,.663,.526,.234,number_color,'bold',IVORY,3)


def lc88b(b,p,d,c):
    # El V12 de Alliot queda al aire detrás de la corta toma amarilla.
    # LAT 89 BRA 31 y 1491227949. La decoración de carrera de Río
    # sustituye las bandas de Rhône-Poulenc de las pruebas por Elkron.
    navy,red,yellow,black=d.art['colors']
    white=IVORY
    if p=='pod':
        b.clear(navy)
        b.word('HECHTER',.878,.294,.191,.098,'bold',white,stretch=True)
        pin(b,[(.76,.188),(.778,.29)],RED,.016)
        b.word('UNISYS',.221,.362,.205,.091,'fast',white)
        b.word('brembo',.215,.528,.166,.082,'round',white)
        b.word('O.Z.',.192,.692,.091,.089,'bold',white)
    elif p=='cover':
        b.clear(red)
        b.path([(0,0),(1,0),(1,.516),(.66,.381),(.263,.165)],yellow)
        camel_type(b,.825,.331,.214,.105,navy)
        camel(b,.836,.206,.084,.085,navy)
        pin(b,[(.655,.792),(.842,.678),(1,.637)],white,.022)
        bp(b,.872,.679,.152,.298)
        b.word('SEINE',.716,.827,.083,.045,'bold',white,stretch=True)
        b.word('MARITIME',.715,.89,.108,.042,'bold',white,stretch=True)
        b.rect(0,0,.656,1,'#262930')
    elif p=='cockpit':
        b.clear(red)
        b.path([(0,0),(1,0),(1,.381),(.431,.306),(0,.217)],navy)
        pin(b,[(0,.144),(.763,.227),(1,.287)],yellow,.119)
        pin(b,[(0,.224),(.776,.306),(1,.382)],white,.014)
        elkron(b,.566,.536,.773,.208)
        pin(b,[(0,.822),(1,.812)],white,.022)
    elif p=='tub':
        b.clear(navy)
        b.path([(0,.169),(.712,.299),(1,.231),(1,.486),(.689,.534),(0,.489)],red)
        pin(b,[(0,.157),(.557,.246),(.786,.258),(1,.223)],white,.014)
        pin(b,[(0,.513),(.653,.558),(1,.51)],white,.015)
        b.word('ADIA',.105,.667,.181,.132,'fast',yellow,stretch=True)
        b.word('interim',.101,.803,.135,.071,'italic',yellow)
        b.word('SEINE',.769,.672,.142,.089,'bold',white)
        b.word('MARITIME',.769,.767,.149,.087,'bold',white)
    elif p=='nose':
        b.path([(0,.047),(0,0),(1,0),(1,.051),(.688,.128),(.341,.121)],yellow)
        for sign in (-1,1):
            pin(b,[(.5+sign*.477,0),(.5+sign*.48,.583),(.5+sign*.421,.894),
                   (.5+sign*.213,.971),(.5,.982)],white,.004)
        bp(b,.497,.244,.648,.151)
        b.word('SEINE',.5,.367,.422,.033,'bold',white)
        b.word('MARITIME',.501,.413,.63,.039,'bold',white)
        b.word('ADIA',.501,.509,.747,.068,'fast',yellow,stretch=True)
        number(b,d.number,.5,.676,.649,.105,red,'fast',white,6)
        rhone(b,.5,.805,.711,.058)
        b.oval(.5,.906,.079,.011,yellow)
        b.path([(0,.931),(.5,.974),(1,.931),(1,1),(0,1)],red)
    elif p=='frontEnd':
        b.clear(navy)
        b.word('SEINE',.366,.499,.441,.176,'regular',white,stretch=True)
        b.word('MARITIME',.367,.711,.501,.171,'regular',white,stretch=True)
    elif p=='frontWing':
        b.clear(black)
    elif p=='frontFlap':
        b.clear(red)
        return True
    elif p=='rearEnd':
        larrousse_plate(b,d.number,red,navy)
    elif p=='flap':
        b.clear(white)
        b.rect(.175,.025,.825,.967,navy)
        rhone(b,.5,.483,.612,.598)
        for x in (.089,.911):
            bp(b,x,.482,.122,.704)
    elif p in ('rearWing','flapRear'):
        b.clear(black)


def lc89(b,p,d,c):
    # Alliot con el ala roja de Budapest. Triángulo de la región francesa
    # sobre ambas mallas para que el remate alcance la cintura del habitáculo.
    navy,green,yellow,black=d.art['colors']
    red='#CC2833'
    if p=='pod':
        b.clear(navy)
        b.word('O.Z.',.654,.789,.093,.076,'bold',IVORY)
        b.word('brembo',.49,.769,.157,.067,'round',IVORY)
        b.word('KONI',.329,.758,.117,.072,'bold',IVORY)
        gy(b,.829,.767,.176,.071,IVORY)
    elif p=='deck':
        b.clear(navy)
        b.path([(0,0),(1,0),(.683,.155),(.437,.424),(.255,.597)],red)
        b.word('UNISYS',.884,.433,.192,.117,'fast',IVORY)
    elif p=='cover':
        b.clear(green)
        b.path([(0,.87),(.383,.463),(.697,.284),(.879,.315),
                (1,.382),(1,.537),(.761,.434),(.424,.568),(0,.937)],'#135C47')
        b.path([(0,0),(1,0),(1,.306),(.701,.32),(.499,.413),(.234,.518),(0,.618)],yellow)
        b.path([(.15,.927),(.392,.647),(.739,.904),(1,.926),(1,1),(.101,1)],red)
        b.word('SEINE',.405,.783,.16,.067,'bold',IVORY,stretch=True)
        b.word('MARITIME',.402,.864,.213,.071,'bold',IVORY,stretch=True)
        camel_type(b,.784,.219,.248,.099,navy)
        camel(b,.772,.089,.111,.087,navy)
        bp(b,.794,.568,.189,.246)
        b.word('CHRYSLER',.499,.552,.241,.077,'bold',IVORY,stretch=True)
        b.word('Lamborghini',.321,.626,.189,.066,'italic',IVORY)
    elif p=='cockpit':
        b.clear(navy)
        b.path([(0,.789),(.726,.885),(.833,1),(0,1)],red)
        rhone(b,.383,.498,.739,.159)
        b.word('Ph. Alliot',.27,.351,.193,.054,'italic',IVORY)
    elif p=='tub':
        b.clear(navy)
        b.word('ADIA',.124,.551,.179,.147,'fast',yellow,stretch=True)
        b.word('interim',.133,.73,.106,.066,'italic',yellow)
        b.path([(.545,0),(1,0),(1,.357),(.727,.218)],green)
        b.path([(.83,.891),(1,.786),(1,1),(.957,1)],red)
    elif p=='nose':
        b.clear(navy)
        b.path([(0,0),(1,0),(1,.219),(.674,.306),(.291,.307),(0,.217)],yellow)
        camel_type(b,.502,.123,.497,.063,navy)
        camel(b,.504,.198,.187,.055,navy)
        number(b,d.number,.498,.261,.401,.071,IVORY,'fast',navy,5)
        b.word('ADIA',.502,.373,.811,.068,'fast',yellow,stretch=True)
        b.word('LAMBORGHINI',.5,.461,.752,.038,'bold',IVORY,stretch=True)
        b.word('CHRYSLER',.497,.517,.681,.026,'bold',IVORY,stretch=True)
        b.path([(0,.671),(.223,.606),(.479,.59),(.768,.614),(1,.671),(1,1),(0,1)],green)
        bp(b,.5,.717,.734,.15)
        b.word('Lola',.5,.888,.396,.036,'italic',yellow)
        b.oval(.498,.93,.079,.014,red)
    elif p=='frontWing':
        b.clear(black)
        b.rect(.036,.054,.916,.519,red)
        gy(b,.477,.833,.544,.154,IVORY)
    elif p=='frontFlap':
        b.clear(red)
        return True
    elif p=='frontEnd':
        b.clear(navy)
    elif p=='rearEnd':
        larrousse_plate(b,d.number,navy,red)
    elif p in ('flap','flapRear'):
        b.clear(navy)
        bp(b,.081,.448,.097,.526)
        rhone(b,.504,.499,.69,.527)
        bp(b,.927,.447,.092,.524)
    elif p=='rearWing':
        b.clear(navy)


def lotus101(b,p,d,c):
    # Piquet en Mónaco. Escalera inclinada de proveedores bajo el PIAA,
    # camello independiente en capó y morro y difusor trasero sin trama.
    yellow,navy,white,black=d.art['colors']
    if p=='pod':
        b.word('EPSON',.623,.502,.503,.361,'bold',navy,stretch=True)
    elif p=='cover':
        camel_type(b,.593,.491,.556,.223,navy)
        camel(b,.646,.693,.193,.195,navy)
        pin(b,[(.522,.814),(.625,.806),(.783,.812)],navy,.009)
        gy(b,.295,.813,.174,.057,navy)
        breaker(b,.912,.305,.043,.115)
        b.oval(.904,.421,.016,.027,RED)
        b.word('E',.903,.423,.02,.031,'bold',white)
    elif p=='cockpit':
        b.word('PIAA',.267,.484,.359,.176,'black',navy,stretch=True)
        b.word('N. PIQUET',.127,.356,.173,.051,'bold',navy)
        b.oval(.267,.355,.029,.039,'#1B7640')
        b.oval(.267,.355,.014,.021,yellow)
    elif p=='tub':
        for k,name in enumerate(('KYB','KONI','O.Z.','JUDD','LOCTITE')):
            x=.036+.042*k
            b.word(name,x,.73,.079,.049,'bold',navy,angle=-54,stretch=True)
        pin(b,[(.282,.371),(.203,.917)],navy,.024)
        pin(b,[(.315,.438),(.241,.911)],black,.018)
    elif p=='nose':
        camel_type(b,.493,.144,.92,.123,navy)
        camel(b,.498,.292,.475,.132,navy)
        pin(b,[(.241,.369),(.741,.369)],navy,.004)
        b.word('EPSON',.499,.454,.823,.076,'bold',navy,stretch=True)
        number(b,d.number,.492,.638,.668,.136,navy,'bold')
        b.word('PIAA',.499,.771,.551,.042,'black',navy,stretch=True)
        b.word('elf',.499,.86,.431,.057,'black',navy,stretch=True)
        lotus_disc(b,.501,.94,.181,.031)
    elif p=='frontEnd':
        camel_type(b,.427,.64,.677,.267,navy)
    elif p=='frontWing':
        gy(b,.496,.837,.492,.139,navy)
    elif p=='frontFlap':
        b.clear(yellow)
        return True
    elif p=='rearEnd':
        number(b,d.number,.527,.564,.539,.283,navy,'bold')
        b.word('EPSON',.511,.241,.791,.112,'regular',navy,stretch=True)
    elif p in ('flap','flapRear'):
        b.clear(yellow)
        camel_type(b,.498,.489,.849,.763,navy)
    elif p=='rearWing':
        b.clear(yellow)
        camel(b,.5,.456,.218,.647,navy)
        b.rect(.353,.826,.655,.85,navy)


def march89(b,p,d,c):
    # Gugelmin en Imola y Capelli en Mónaco. El CG891 gana un soporte alto
    # de Autoglass. Pasa de dos filas en el pontón a una, mucho más ancha.
    cg=d.id.endswith('891')
    aqua,green,gold,black=d.art['colors']
    if p=='pod':
        if cg:
            leyton(b,.594,.521,.627,.298)
        else:
            leyton(b,.44,.536,.209,.591,True)
            b.path([(0,0),(.171,.109),(.188,.902),(0,.979)],black)
    elif p=='deck':
        b.path([(.253,.924),(.36,.547),(.96,.119),(.595,.542)],'#3BB7C7')
        if cg:
            box(b,'PIONEER',.938,.296,.107,.079,'#28556D',IVORY,'bold')
    elif p=='cover':
        b.clear(aqua)
        b.path([(0,0),(1,0),(1,.429),(.863,.457 if cg else .476),
                (.573,.306 if cg else .362),(.261,.141)],green)
        bp(b,.823,.225,.161,.192)
        if cg:
            glass(b,.758,.639,.271,.212)
            breaker(b,.909,.453,.053,.085)
        else:
            pin(b,[(.357,.175),(.811,.425),(.929,.417)],'#195C43',.017)
    elif p=='cockpit':
        if not cg:
            leyton(b,.53,.463,.847,.182)
        b.word('I. CAPELLI' if cg else 'M. GUGELMIN',.173,.312,.182,.053,'bold',black)
        flag(b,.299,.313,.056,.067,['#228A44',IVORY,RED] if cg else ['#168D39',gold,BLUE])
    elif p=='tub':
        osama(b,.119,.737,.193,.176)
        b.path([(.702,0),(1,0),(1,.558),(.892,.238)],green)
        b.rect(.005,.91,.387,.946,black)
    elif p=='nose':
        b.clear(aqua)
        b.path([(0,.678),(.216,.672),(.5,.678),(.775,.672),(1,.678),
                (1,1),(0,1)],green)
        pin(b,[(0,.662),(.182,.653),(.5,.658),(.804,.653),(1,.662)],'#205B4D',.006)
        b.word('L E Y T O N   H O U S E',.5,.356,2.964,.095,'narrow',
               black,IVORY,angle=-90,outline=5,stretch=True)
        bp(b,.496,.763,.652,.129)
        b.oval(.502,.916,.113,.013,IVORY)
        b.oval(.497,.911,.073,.009,black)
    elif p=='frontWing':
        b.clear(black)
        number(b,d.number,.296,.526,.305,.5,IVORY,'narrow')
        b.rect(.017,.877,.937,.941,'#24262D')
    elif p=='frontFlap':
        b.clear(black)
        return True
    elif p=='frontEnd':
        b.clear(aqua)
        diavia(b,.418,.669,.712,.341,black)
    elif p=='rearEnd':
        b.clear(aqua)
        b.rect(0,.001,1,.308,green)
        bp(b,.734,.136,.324,.213)
        amk(b,.496,.454,.761,.238)
        number(b,d.number,.367,.725,.488,.241,black,'narrow',IVORY,6)
    elif p in ('flap','flapRear'):
        b.clear(black)
        for x in (.086,.914):
            b.rect(x-.08,0,x+.08,1,green)
            bp(b,x,.472,.071,.382)
        b.word('LEYTON HOUSE',.5,.479,.637,.646,'narrow',IVORY,stretch=True)
    elif p=='rearWing':
        b.clear(black)


def mp45(b,p,d,c):
    # Senna en Budapest y Mónaco. El cheurón del morro acaba junto al
    # visor del cockpit. En la trasera la punta se prolonga sobre el pontón.
    white,red,ink,black=d.art['colors']
    if p=='pod':
        b.clear(white)
        b.path([(0,0),(.317,0),(.202,.923),(.118,1),(0,1)],red)
        b.word('Shell',.409,.52,.197,.311,'black',black,stretch=True)
    elif p=='sill':
        b.clear(white)
        shell(b,.51,.524,.724,.321)
    elif p=='deck':
        b.clear(white)
        b.path([(0,0),(.346,0),(.312,.523),(.246,.979),(0,1)],red)
        b.word('COURTAULDS',.961,.543,.074,.292,'regular',ink,angle=90)
    elif p=='cover':
        b.clear(white)
        b.path([(0,0),(.172,0),(.28,.467),(.312,.91),(.288,1),(0,1)],red)
        b.word('Marlboro',.69,.448,.502,.216,'serif',ink,stretch=True)
        b.word('BOSS',.852,.221,.102,.049,'serif',ink,stretch=True)
        b.word('HONDA',.758,.747,.329,.096,'serif',black,stretch=True)
        b.word('P O W E R E D   B Y',.76,.655,.228,.027,'bold',black,stretch=True)
        honda(b,.533,.719,.081,.152,black)
    elif p=='cockpit':
        b.clear(white)
        b.path([(.812,0),(1,0),(1,.71),(.867,.518)],red)
        marlboro(b,.421,.505,.726,.218,ink,red)
        b.word('Ayrton Senna',.217,.331,.197,.059,'italic',black)
        flag(b,.081,.327,.055,.076,['#207646','#FFD83D',BLUE],False)
        b.rect(0,.774,1,1,black)
    elif p=='tub':
        b.clear(white)
        b.path([(0,0),(.495,0),(.286,.447),(.087,.656),(0,.732)],red)
        b.path([(0,.638),(.447,.551),(.728,.802),(.883,1),(0,1)],black)
        b.word('Courtaulds',.146,.773,.177,.058,'regular',IVORY)
    elif p=='nose':
        b.clear(white)
        b.path([(0,0),(1,0),(1,.563),(.501,.321),(0,.563)],red)
        b.path([(.109,0),(.891,0),(.783,.137),(.496,.196),(.214,.141)],ink)
        b.word('TAG Heuer',.498,.097,.526,.048,'serif',white,stretch=True)
        b.word('Marlboro',.498,.494,.944,.061,'serif',ink,stretch=True)
        honda(b,.499,.596,.417,.093,ink)
        b.word('HONDA',.498,.674,.538,.028,'serif',ink,stretch=True)
        number(b,d.number,.493,.79,.643,.139,red,'black')
        shell(b,.5,.92,.44,.066)
    elif p=='frontEnd':
        b.clear(white)
        gy(b,.377,.65,.667,.197,ink)
    elif p=='frontWing':
        b.clear(white)
        pin(b,[(.033,.792),(.974,.792)],'#DFDFD6',.018)
    elif p=='frontFlap':
        b.clear(white)
        b.word('Shell',.499,.532,.579,.41,'black',ink,stretch=True)
        return True
    elif p=='rearEnd':
        b.clear(red)
        b.path([(0,0),(.342,0),(.341,.304),(0,.281)],ink)
        mclaren_crest(b,.532,.303,.429,.273)
        number(b,d.number,.326,.673,.449,.231,white,'narrow')
        b.word('COURTAULDS',.343,.854,.476,.048,'narrow',white,stretch=True)
    elif p in ('flap','flapRear'):
        b.clear(red)
        chevrons(b,.496,.446,.991,.76,black,red)
    elif p in ('rearWing','rearLogo'):
        b.clear(red)


def m188b(b,p,d,c):
    # Pérez Sala en La Rascasse. Base azul tinta, placas independientes,
    # dorsal amarillo y una pequeña franja de anunciantes bajo SCM.
    navy,yellow,white,black=d.art['colors']
    if p=='pod':
        b.clear(navy)
        scm(b,.57,.422,.314,.385,white)
        b.rect(.119,.705,.99,.97,yellow)
        b.word('Resta',.348,.846,.221,.129,'serif',black,stretch=True)
        b.word('ATLANTIC',.647,.838,.251,.089,'bold',black,stretch=True)
        malizia(b,.886,.836,.166,.14)
        b.word('GIESSE',.889,.516,.131,.091,'italic',white)
    elif p=='cover':
        b.clear(navy)
        b.oval(.434,.438,.181,.122,black)
        b.rect(.277,.381,.597,.522,black)
        b.word('MAGNETI',.279,.644,.078,.051,'regular',white)
        b.word('MARELLI',.278,.709,.084,.057,'regular',white)
        b.word('BOSCH',.281,.783,.076,.067,'bold',white)
        camel_panel(b,.723,.591,.161,.209,navy,yellow)
    elif p=='fin':
        b.clear(navy)
        lois(b,.611,.568,.512,.453)
    elif p=='cockpit':
        b.clear(navy)
        b.word('CAVALLO',.494,.536,.542,.174,'serif',white,stretch=True)
        b.word('L. PÉREZ SALA',.366,.344,.244,.056,'bold',white)
        flag(b,.197,.345,.056,.084,[RED,yellow,RED],False)
    elif p=='tub':
        b.clear(navy)
        b.word('Sime',.077,.492,.118,.098,'round',white,stretch=True)
        oval(b,'ABC',.08,.706,.109,.105,white,black)
        b.rect(.013,.941,.791,.973,yellow)
    elif p=='nose':
        b.clear(navy)
        minardi_badge(b,.493,.085,.326,.068)
        scm(b,.501,.248,.783,.112,white)
        b.word('Sime',.497,.413,.556,.047,'round',white)
        b.word('Resta',.501,.509,.641,.04,'serif',white,stretch=True)
        number(b,d.number,.499,.629,.782,.122,yellow,'fast')
        b.word('Resta',.501,.742,.529,.03,'serif',white)
        agip(b,.5,.824,.477,.094)
        b.oval(.497,.905,.178,.018,white)
        b.oval(.497,.905,.143,.012,navy)
        b.rect(.408,.939,.586,.956,yellow)
    elif p=='frontWing':
        b.clear(yellow)
        pirelli(b,.471,.757,.553,.217,black)
    elif p=='frontFlap':
        b.clear(yellow)
        malizia(b,.472,.468,.786,.652,black)
        return True
    elif p=='frontEnd':
        b.clear(navy)
        b.word('ROLTRA',.381,.679,.554,.207,'bold',yellow,stretch=True)
        b.word('MOTORS',.363,.464,.463,.072,'regular',yellow)
    elif p=='rearEnd':
        b.clear(navy)
        malizia(b,.512,.147,.791,.169,white)
        for k in (.239,.422):
            b.rect(.016,k,.93,k+.025,yellow)
        pirelli(b,.484,.337,.744,.093,white)
        b.word('MINARDI',.514,.526,.603,.094,'narrow',white,stretch=True)
        number(b,d.number,.328,.724,.509,.204,yellow,'black')
    elif p in ('flap','flapRear'):
        b.clear(yellow)
        scm(b,.494,.466,.754,.67,'#A42923',True)
    elif p=='rearWing':
        b.clear(yellow)


def m189(b,p,d,c):
    # Martini, media temporada. La franja diagonal se prolonga desde el
    # hombro del morro a la toma. El límite se funde con la cubierta oscura.
    yellow,navy,white,ink=d.art['colors']
    if p=='pod':
        b.clear(navy)
        b.path([(0,0),(.391,0),(.263,1),(0,1)],yellow)
        b.path([(.805,0),(1,0),(1,1),(.706,1)],white)
        scm(b,.562,.506,.319,.393,white)
        b.word('Sime',.884,.479,.155,.139,'bold',navy,stretch=True)
        b.word('MoAdes',.873,.643,.147,.081,'bold',navy)
        b.word('Resta',.239,.658,.137,.106,'serif',ink)
        b.word('ATLANTIC',.23,.794,.138,.059,'bold',ink)
    elif p=='deck':
        b.clear(navy)
        b.path([(0,0),(.397,0),(.338,1),(0,1)],yellow)
        b.path([(.817,0),(1,0),(1,1),(.775,1)],white)
        b.rect(.872,.299,.979,.84,yellow)
        b.word('Sime',.927,.534,.129,.19,'bold',ink,angle=-90,stretch=True)
    elif p=='cover':
        b.clear(navy)
        b.path([(0,0),(.299,0),(.472,.416),(.403,.808),(.334,1),(0,1)],yellow)
        b.path([(.573,0),(1,0),(1,1),(.822,1),(.707,.453)],white)
        lois(b,.824,.379,.226,.206)
        b.word('P. MARTINI',.851,.684,.123,.039,'bold',ink)
        b.word('Resta',.329,.703,.117,.077,'serif',ink)
    elif p=='cockpit':
        b.clear(white)
        b.path([(.751,0),(1,0),(1,1),(.962,1)],yellow)
        b.word('MoAdes',.304,.435,.346,.113,'bold',ink)
        b.word('Sime',.727,.494,.201,.133,'bold',ink)
    elif p=='tub':
        b.clear(yellow)
        b.path([(0,0),(.095,0),(.207,1),(0,1)],white)
        b.word('SIMOD',.105,.507,.141,.129,'fast',ink)
    elif p=='nose':
        b.clear(yellow)
        minardi_badge(b,.499,.092,.394,.071)
        b.rect(.219,.176,.781,.29,white)
        lois(b,.492,.227,.469,.089)
        simod(b,.497,.428,.725,.058,navy)
        b.word('Resta',.501,.527,.561,.039,'serif',navy,stretch=True)
        number(b,d.number,.499,.662,.795,.126,navy,'black')
        b.word('MoAdes',.501,.773,.642,.041,'bold',ink)
        b.oval(.501,.85,.22,.031,white)
        b.word('Sime',.498,.851,.357,.026,'bold',navy)
    elif p=='frontEnd':
        b.clear(navy)
        b.word('ROLTRA',.361,.709,.582,.207,'bold',yellow)
    elif p=='frontWing':
        b.clear(yellow)
        pirelli(b,.501,.794,.644,.204,ink)
    elif p=='frontFlap':
        b.clear(yellow)
        malizia(b,.499,.502,.783,.582,navy)
        return True
    elif p=='rearEnd':
        b.clear(navy)
        simod(b,.487,.119,.774,.071,yellow)
        for k in (.202,.352,.506):
            b.rect(.032,k,.936,k+.017,yellow)
        pirelli(b,.49,.282,.711,.074,white)
        b.word('RACING WHEELS',.498,.439,.778,.059,'narrow',white)
        number(b,d.number,.389,.685,.502,.225,yellow,'bold')
    elif p in ('flap','flapRear'):
        b.clear(yellow)
        scm(b,.491,.494,.721,.627,'#A62424',True)
    elif p=='rearWing':
        b.clear(navy)
        b.rect(0,.526,1,1,yellow)


def ptit_lou(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.path([(.269,.884),(.351,.749),(.563,.293),(.701,.085),
            (.818,.024),(.867,.101),(.854,.279),(.747,.376),(.542,.42),
            (.235,.381),(.126,.344)],ink,.042)
    q.path([(.364,.784),(.221,.854),(.163,.969),(.307,.949),(.402,.854),
            (.477,.808),(.763,.852),(.853,.796)],ink,.031)
    q.type("p'tit",.295,.322,.283,.139,'elegant',ink)
    q.type('ou',.692,.573,.218,.193,'elegant',ink)


def ore1(b,p,d,c):
    # Johansson, Imola. Un solo recuadro ceñido de marfil y dos líneas rosa
    # azulado que siguen la curva del morro hacia el casco.
    blue,white,pink,navy=d.art['colors']
    violet='#322F68'
    if p=='pod':
        ptit_lou(b,.374,.486,.153,.456,'#D4D4EE')
    elif p=='cover':
        b.clear(blue)
        b.path([(0,0),(.594,0),(.805,.16),(.913,.212),(.955,.514),
                (.459,.498),(.299,.376),(0,.31)],white)
        b.path([(.469,0),(1,0),(1,.269),(.769,.239),(.528,.31)],blue)
        marlboro(b,.739,.385,.382,.143)
        b.word('STEFAN JOHANSSON',.801,.181,.196,.029,'regular',white,stretch=True)
        moneytron(b,.612,.673,.711,.191,white)
        pin(b,[(.231,.821),(.641,.845),(.966,.869)],pink,.015)
    elif p=='cockpit':
        b.path([(.392,0),(1,0),(1,.297),(.731,.206)],pink)
        b.path([(.632,0),(1,0),(1,.215)],white)
    elif p=='nose':
        b.clear(blue)
        b.path([(.045,.037),(.272,.023),(.745,.024),(.959,.038),(.941,.289),
                (.901,.546),(.893,.742),(.111,.742),(.098,.573),(.062,.353)],pink)
        b.path([(.083,.054),(.92,.054),(.864,.722),(.144,.722)],violet)
        b.path([(.11,.061),(.902,.061),(.825,.706),(.177,.706)],white)
        red_peak(b,.498,.087,.632,.051)
        b.word('Marlboro',.497,.127,.722,.043,'serif',navy,stretch=True)
        b.word('MONEYTRON',.501,.421,2.788,.087,'serif',blue,angle=90,stretch=True)
        b.rect(.764,.191,.779,.686,pink)
        gy(b,.499,.768,.644,.023,white)
        number(b,d.number,.499,.846,.829,.111,white,'serif')
        b.word('ONYX',.499,.945,.366,.022,'fast',white)
    elif p=='frontWing':
        b.clear(blue)
        b.rect(0,.098,1,.517,pink)
        b.rect(0,.53,1,.574,violet)
        b.rect(0,.904,1,.994,navy)
    elif p=='frontFlap':
        b.clear(pink)
        b.rect(0,.841,1,.977,'#D55794')
        return True
    elif p=='rearEnd':
        b.clear(blue)
        gy(b,.355,.101,.594,.064,white)
        b.word('CAPA',.353,.253,.533,.121,'fast',white,stretch=True)
        number(b,d.number,.338,.445,.459,.212,white,'serif')
    elif p in ('flap','flapRear'):
        b.clear(blue)
        moneytron(b,.5,.443,.943,.674,white)
        b.rect(0,.836,1,.952,pink)
    elif p=='rearWing':
        b.clear(blue)
        b.rect(0,.051,1,.586,pink)


def fa1m(b,p,d,c):
    # Larini. Dos líneas de grosor decreciente se separan a la izquierda y
    # la derecha de Fondmetal y vuelven a encontrarse delante del cockpit.
    white,red,orange,black=d.art['colors']
    if p=='pod':
        b.clear(white)
        b.path([(0,.791),(.791,.843),(.935,.807),(1,.768),(1,1),(0,1)],red)
        b.word('arpo',.313,.463,.219,.182,'round','#8D2428',stretch=True)
        b.word('MACCHINE UTENSILI',.307,.594,.161,.051,'bold',black)
        b.rect(.913,.296,.984,.785,black)
        for k in range(6):
            b.rect(.917,.319+.071*k,.979,.331+.071*k,'#455461')
        b.word('SCAINI',.927,.186,.121,.072,'fast',black)
        b.word('O.Z.',.575,.9,.073,.068,'bold',white)
        b.word('brembo',.694,.9,.097,.06,'round',white)
    elif p=='deck':
        b.word('SCAINI',.916,.51,.134,.069,'bold',BLUE,stretch=True)
        b.path([(.872,.445),(.891,.413),(.943,.419),(.927,.448)],red)
    elif p=='cover':
        b.clear(white)
        b.path([(0,.461),(.251,.479),(.608,.491),(.878,.492),
                (.973,.586),(1,.659),(1,.712),(.911,.54),(.184,.559),(0,.583)],red)
        pin(b,[(.046,.826),(.27,.801),(.621,.821),(.974,.831),(1,.836)],orange,.039)
        b.word('FONDMETAL',.593,.663,.549,.145,'fast',black,stretch=True)
        b.word('SPAL',.817,.428,.21,.084,'bold',red,stretch=True)
        b.path([(.66,.421),(.712,.372),(.706,.479),(.672,.481)],red)
        sirena(b,.809,.201,.266,.116)
        pin(b,[(.611,.142),(.69,.304),(.969,.309)],BLUE,.008)
    elif p=='cockpit':
        b.clear(white)
        pin(b,[(0,.381),(.118,.486),(.319,.538),(.633,.547),(.814,.446),(1,.261)],red,.069)
        pin(b,[(0,.667),(.419,.71),(.68,.704),(.891,.535),(1,.406)],orange,.052)
        b.word('FONDMETAL',.399,.624,.35,.059,'fast',black,stretch=True)
        b.word('N. LARINI',.189,.346,.129,.067,'bold',black)
    elif p=='tub':
        b.clear(white)
        b.path([(0,.849),(.452,.852),(.914,.738),(1,.666),(1,1),(0,1)],red)
        b.word('brembo',.136,.915,.104,.067,'bold',white)
        b.word('O.Z.',.217,.917,.051,.056,'bold',white)
    elif p=='nose':
        b.clear(white)
        b.rect(0,.018,1,.061,red)
        b.rect(0,.148,1,.189,orange)
        b.word('FONDMETAL',.503,.111,.803,.062,'fast',black,stretch=True)
        b.oval(.504,.273,.246,.046,orange)
        b.word('Z',.502,.276,.293,.059,'fast',black)
        b.word('O S E L L A',.5,.465,.776,.042,'bold',BLUE)
        b.path([(.307,.512),(.504,.499),(.699,.517),(.626,.537),(.39,.536)],BLUE)
        agip(b,.5,.625,.535,.115)
        number(b,d.number,.5,.793,.731,.131,red,'narrow')
        b.path([(.005,.873),(.281,.976),(.722,.976),(.991,.885),(1,1),(0,1)],red)
    elif p=='frontWing':
        b.clear(black)
    elif p=='frontFlap':
        b.clear(black)
        pirelli(b,.489,.483,.701,.402)
        return True
    elif p=='frontEnd':
        b.clear(black)
        box(b,'Alco',.341,.712,.511,.305,white,BLUE,'italic')
    elif p=='rearEnd':
        b.clear(black)
        b.word('TARDITO',.397,.107,.722,.118,'fast',white,stretch=True)
        b.word('ROSA',.36,.231,.611,.094,'black',red,white,outline=8,stretch=True)
        box(b,'Z',.589,.397,.302,.198,white,black,'fast')
        b.word('ZANNI',.576,.529,.341,.041,'bold',white)
        number(b,d.number,.242,.646,.347,.217,white,'narrow')
    elif p in ('flap','flapRear'):
        b.clear(black)
        b.word('FONDMETAL',.499,.467,.849,.618,'black',white,stretch=True)


def arc2(b,p,d,c):
    # Hungría, dorsal 39 con superficies exteriores blancas. El azul de
    # la caja sigue hasta la nariz. El blanco estrecha su borde en la cola.
    blue,white,yellow,black=d.art['colors']
    pale='#3970AF'
    if p=='pod':
        b.clear(white)
        b.path([(0,.871),(.273,.931),(.916,.889),(1,.827),(1,1),(0,1)],blue)
        # El pequeño rombo se aprecia en el flanco del 39 en Hungría.
        q=Patch(b,.346,.469,.139,.584)
        q.path([(.5,.015),(.975,.479),(.504,.974),(.021,.477),(.5,.015)],blue,.021)
        q.path([(.218,.527),(.255,.352),(.387,.419),(.438,.366),(.572,.358),
                (.638,.447),(.747,.339),(.788,.516),(.655,.486),(.551,.54),
                (.397,.524),(.299,.467)],black)
        q.path([(.354,.645),(.451,.589),(.653,.623),(.604,.696),(.436,.69)],blue)
    elif p=='deck':
        b.clear(white)
        b.path([(0,0),(.583,0),(.462,.071),(.066,.32)],blue)
    elif p=='cover':
        b.clear(blue)
        b.path([(0,0),(1,0),(1,.348),(.182,.486),(.243,.601),(1,.643),
                (1,.477),(.507,.393),(.012,.231)],pale)
        b.path([(.161,.38),(.253,.346),(1,.352),(1,.554),
                (.286,.519),(.162,.485)],white)
        marlboro(b,.767,.455,.289,.118)
        rial(b,.664,.688,.422,.262,yellow)
        five(b,.851,.256,.072,.118,BLUE)
    elif p=='cockpit':
        b.clear(blue)
        b.path([(0,0),(1,0),(1,.299),(.846,.476),(0,.476)],white)
    elif p=='tub':
        b.clear(blue)
        b.word('STEINBOCK',.116,.526,.13,.048,'narrow',white,stretch=True)
        b.word('BOSS',.116,.596,.118,.074,'black',white,stretch=True)
        b.word('BEHR',.115,.692,.126,.069,'bold',white,stretch=True)
        pin(b,[(.055,.758),(.19,.758)],yellow,.009)
    elif p=='nose':
        b.clear(blue)
        b.path([(0,0),(1,0),(1,.106),(.719,.149),(.297,.149),(0,.106)],white)
        red_peak(b,.5,.056,.473,.071)
        rial(b,.5,.277,.789,.105,yellow)
        five(b,.499,.519,.481,.106,BLUE)
        number(b,d.number,.498,.72,.687,.112,yellow,'narrow')
        oval(b,'STP',.498,.873,.413,.059,'#B31B32',white,'narrow',white)
    elif p=='frontEnd':
        b.clear(black)
        b.word('Mr.JUNKO',.448,.756,.768,.157,'fast',white,stretch=True)
        b.word('JUNKO KOSHINO',.445,.865,.474,.048,'black',white,stretch=True)
    elif p=='frontWing':
        b.clear(black)
    elif p=='rearEnd':
        b.clear(black)
        oval(b,'STP',.519,.163,.505,.222,'#B31B32',white,'narrow',white)
        gy(b,.48,.357,.661,.066,white)
        number(b,d.number,.451,.579,.531,.247,yellow,'narrow')
    elif p in ('flap','flapRear'):
        b.clear(black)
        rial(b,.51,.491,.492,.714,yellow)


def tyrrell017b(b,p,d,c):
    # La frontal de Alboreto permite leer las dos firmas que apenas
    # se distinguen en la vista aérea. El nombre lateral es estimativo.
    navy,white,grey,black=d.art['colors']
    if p=='pod':
        b.clear(navy)
        b.word('Tyrrell',.579,.501,.493,.221,'fast',white,stretch=True)
    elif p=='deck':
        b.clear(navy)
        b.rect(.949,.167,.986,.877,white)
    elif p=='cover':
        b.clear(navy)
    elif p=='nose':
        b.clear(navy)
        gy(b,.5,.5,.766,.032,grey)
        b.word('Tyrrell',.5,.659,.857,.052,'fast',white,stretch=True)
        number(b,d.number,.503,.806,.866,.126,white,'fast')
    elif p=='frontWing':
        b.clear(black)
        b.rect(.053,.081,.966,.159,'#6B7176')
    elif p=='frontFlap':
        b.clear('#BDC1C3')
        return True
    elif p=='rearEnd':
        b.clear(navy)
        number(b,d.number,.447,.524,.614,.249,white,'narrow')
    elif p in ('rearWing','flap','flapRear'):
        b.clear(black)


def tyrrell018(b,p,d,c):
    # Alesi, Paul Ricard. El XP grande del monocasco no cabe bajo el
    # retrovisor, sino delante del pontón. Otro menor acompaña a Parcels.
    navy,yellow,white,black=d.art['colors']
    sky='#DAEFF4'
    if p=='pod':
        b.clear(navy)
        xp(b,.853,.501,.236,.638,sky)
        parcels(b,.504,.518,.329,.461,sky)
    elif p=='cover':
        b.clear(yellow)
        b.path([(0,0),(.07,0),(.132,.364),(.149,.65),(.172,.975),(0,1)],navy)
        camel_type(b,.59,.497,.626,.213,navy)
        b.word('RACING SERVICE',.613,.761,.371,.097,'serif',navy,stretch=True)
        b.word('Alesi',.875,.768,.093,.041,'serif',navy)
        pin(b,[(.039,.952),(.568,.939),(.957,.948)],navy,.013)
    elif p=='cockpit':
        b.clear(navy)
        b.word('J. Alesi',.19,.347,.168,.049,'italic',white)
        gy(b,.881,.607,.23,.087,white)
    elif p=='tub':
        b.clear(navy)
        xp(b,.123,.511,.217,.472,sky)
        gy(b,.232,.267,.099,.063,white)
        for x in (.524,.609,.706):
            pin(b,[(x,0),(x+.017,.342)],white,.013)
    elif p=='nose':
        b.clear(navy)
        b.word('Tyrrell',.497,.093,.612,.048,'fast',white)
        b.word('GOODYEAR',.504,.437,.619,.027,'fast',white)
        for k,w in enumerate((.821,.768,.613)):
            y=.514+.081*k
            b.rect(.499-w/2,y-.016,.499+w/2,y+.016,white)
        number(b,d.number,.505,.797,.905,.163,white,'black')
    elif p=='frontWing':
        b.clear(black)
        b.rect(.162,.221,.314,.589,yellow)
    elif p=='frontEnd':
        b.clear(black)
    elif p=='rearEnd':
        b.clear(navy)
        b.word('KIDLAND',.561,.254,.754,.14,'regular',yellow,stretch=True)
        b.word('PREMIUM',.629,.36,.41,.059,'narrow',white)
        number(b,d.number,.493,.602,.705,.286,sky,'black')
    elif p in ('rearWing','flap','flapRear'):
        b.clear(yellow)
        if p!='rearWing':
            camel_type(b,.501,.487,.725,.741,navy)


def williams89(b,p,d,c):
    # FW12C de Hungría y FW13 de Adelaida. La nueva toma achatada
    # corresponde al segundo, que cambia la punta y el rótulo del morro.
    later=d.id.endswith('13')
    white,yellow,navy,black=d.art['colors']
    if p=='pod':
        b.clear(white)
        canon(b,.466,.544,.437,.391)
        b.rect(.073,.907,.986,.931,'#AD2724')
        b.rect(0,.965,1,.993,navy)
    elif p=='deck':
        b.clear(white)
        b.word('RENAULT',.873,.419,.148,.061,'serif',navy,stretch=True)
        canon(b,.874,.548,.139,.103)
    elif p=='cover':
        b.clear(yellow)
        b.path([(0,.368),(.289,.426),(.638,.492),(1,.532),(1,1),(0,1)],navy)
        b.word('RENAULT',.502,.688,.391,.181,'serif',white,stretch=True)
        elf(b,.838,.707,.205,.243,white)
        gy(b,.461,.383,.207,.061,navy)
        if later:
            ici(b,.795,.211,.157,.21)
            b.word('Tactel',.78,.393,.256,.077,'regular',navy,stretch=True)
        else:
            b.word('Tactel',.789,.337,.27,.112,'regular',navy,stretch=True)
            ici(b,.829,.171,.112,.166)
    elif p=='cockpit':
        b.clear(white)
        b.rect(0,0,1,.324,yellow)
        b.rect(0,.324,1,.701,navy)
        b.word('Thierry Boutsen',.759,.203,.248,.057,'regular',navy)
        flag(b,.578,.202,.047,.061,[black,yellow,RED])
    elif p=='tub':
        b.clear(white)
        b.path([(0,0),(1,0),(1,.811),(.878,.5),(.481,.217),(0,.111)],navy)
        barclay(b,.134,.548,.226,.312)
        b.path([(0,.834),(.294,.873),(.512,.931),(.463,1),(0,.982)],'#532832')
        b.oval(.12,.907,.01,.036,'#E7B34B')
    elif p=='nose':
        b.clear(navy)
        b.path([(0,0),(1,0),(1,.14),(.891,.241),(.716,.328),(.531,.356),
                (.284,.331),(.117,.244),(0,.147)],yellow)
        if later:
            ici(b,.499,.118,.637,.159)
            b.word('Tactel',.501,.251,.616,.057,'regular',navy,stretch=True)
            elf(b,.5,.456,.761,.093,white)
            b.rect(.042,.568,.958,.647,white)
            b.word('BARCLAY',.496,.609,.814,.063,'serif','#45232F',stretch=True)
        else:
            camel_type(b,.499,.207,.693,.076,navy)
            camel(b,.499,.289,.219,.054,navy)
            b.word('RENAULT',.502,.449,.814,.059,'serif',white,stretch=True)
            elf(b,.503,.579,.841,.107,white)
        number(b,d.number,.496,.782,.959,.149,white,'black')
        b.rect(.437,.926,.563,.952,white)
        b.word('FW',.499,.941,.086,.013,'narrow',navy)
    elif p=='frontWing':
        b.clear(black)
        b.rect(.01,.535,.983,.937,white)
        canon(b,.497,.723,.624,.289)
    elif p=='frontFlap':
        b.clear(black)
        gy(b,.513,.507,.649,.341,white)
        return True
    elif p=='frontEnd':
        b.clear(yellow)
        tricotex(b,.401,.665,.665,.292,black)
    elif p=='rearEnd':
        b.clear(white)
        b.rect(0,0,1,.059,black)
        barclay(b,.492,.243,.887,.234)
        number(b,d.number,.467,.619,.672,.29,'#701D2A','black')
    elif p in ('flap','flapRear'):
        b.clear(black)
        b.rect(.003,.051,.994,.949,white)
        canon(b,.498,.482,.832,.735)
    elif p=='rearWing':
        b.clear(black)


def zk891(b,p,d,c):
    # Aguri Suzuki, Hungría. Tramo rojo bajo la cinta blanca, sobre
    # el pontón rojo. La antena comparte parche de la inscripción West.
    red,white,black,carbon=d.art['colors']
    if p=='pod':
        b.clear(red)
        b.path([(0,.866),(.611,.933),(1,.841),(1,1),(0,1)],'#9A1D20')
    elif p=='deck':
        b.clear(red)
    elif p=='cover':
        b.clear(white)
        b.path([(0,.839),(.415,.887),(.912,.846),(1,.812),(1,1),(0,1)],red)
        west(b,.712,.614,.359,.269)
        pin(b,[(.598,.753),(.867,.518)],red,.009)
        yamaha(b,.369,.688,.203,.098,black)
        toshiba(b,.776,.306,.156,.061,black)
        b.word('A. Suzuki',.781,.216,.122,.047,'italic',black)
        b.oval(.693,.216,.009,.017,RED)
    elif p=='cockpit':
        b.clear(white)
        b.path([(0,.799),(.679,.702),(1,.541),(1,1),(0,1)],red)
        b.path([(.313,0),(1,0),(1,.361),(.629,.379)],red)
        b.rect(.12,.481,.402,.762,'#F0C742')
        for k in range(3):
            x0=.147+k*.087
            b.path([(x0,.616),(x0+.055,.549),(x0+.112,.616),
                    (x0+.055,.692),(x0,.616)],black,.014)
        b.oval(.654,.359,.039,.061,white)
        b.word('E',.653,.362,.044,.072,'bold',red)
    elif p=='tub':
        b.clear(red)
        b.path([(0,.098),(.537,.242),(.298,.25),(0,.317)],white)
        castrol(b,.079,.487,.141,.15)
        box(b,'NGK',.034,.641,.056,.12,white,black,'bold')
        fondmetal(b,.137,.642,.143,.119)
    elif p=='nose':
        b.clear(red)
        b.rect(.216,.081,.779,.137,'#F4BC35')
        b.word('TOSHIBA',.503,.111,.504,.024,'narrow',black)
        b.path([(0,.23),(.231,.231),(.5,.253),(.882,.222),(1,.187),
                (1,.452),(.788,.504),(.499,.562),(.225,.494),(0,.447)],white)
        west(b,.504,.381,.779,.124)
        pin(b,[(.141,.459),(.879,.322)],red,.006)
        castrol(b,.496,.609,.758,.051)
        number(b,d.number,.499,.734,.763,.116,white,'black')
        b.path([(.361,.829),(.506,.86),(.65,.829)],black)
    elif p=='frontWing':
        b.clear(carbon)
        b.rect(.066,.569,.172,.884,'#E7C531')
    elif p=='frontFlap':
        b.clear(black)
        pirelli(b,.481,.492,.708,.431)
        return True
    elif p=='frontEnd':
        b.clear(black)
        b.word('INTERGRAPH',.427,.728,.649,.174,'regular',white,stretch=True)
        b.rect(.098,.842,.733,.853,white)
    elif p=='rearEnd':
        b.clear(black)
        number(b,d.number,.332,.181,.45,.207,white,'narrow')
        pirelli(b,.417,.409,.697,.128)
    elif p in ('flap','flapRear'):
        b.clear(black)
        b.word('West',.498,.454,.491,.773,'serif',white,stretch=True)
        pin(b,[(.298,.768),(.712,.407)],red,.018)
        b.word('YAMAHA',.503,.907,.203,.083,'bold',white)
    elif p=='rearWing':
        b.clear(black)


HANDLERS = {
    '1989-tyrrell-017b': tyrrell017b,
    '1989-tyrrell-018': tyrrell018,
    '1989-williams-fw12c': williams89,
    '1989-williams-fw13': williams89,
    '1989-zakspeed-891': zk891,
    '1989-onyx-ore-1': ore1,
    '1989-osella-fa1m': fa1m,
    '1989-rial-arc2': arc2,
    '1989-mclaren-mp4-5': mp45,
    '1989-minardi-m188b': m188b,
    '1989-minardi-m189': m189,
    '1989-lotus-101': lotus101,
    '1989-march-881': march89,
    '1989-march-cg891': march89,
    '1989-ligier-js33': js33,
    '1989-lola-lc88b': lc88b,
    '1989-lola-lc89': lc89,
    '1989-ferrari-640': f640,
    '1989-first-f189': first,
    '1989-dallara-f189': f189,
    '1989-eurobrun-er188b': er188b,
    '1989-eurobrun-er189': er189,
    '1989-coloni-c3': c3,
    '1989-coloni-fc188b': fc188b,
    '1989-benetton-b188': benetton89,
    '1989-benetton-b189': benetton89,
    '1989-brabham-bt58': bt58,
    '1989-ags-jh23b': ags89,
    '1989-ags-jh24': ags89,
    '1989-arrows-a11': a11,
}
