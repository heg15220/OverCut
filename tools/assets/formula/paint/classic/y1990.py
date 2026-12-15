"""1990. Colores y numeración de carrera según las vistas de research/classic.

En varios casos los coches de los dos primeros GG.PP. diferían del resto
del año en carrocería, patrocinadores, dorsales y material de los espejos.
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
                                    yamaha, toshiba, elf, autopolis,
                                    benetton_word, italiya, capa, marelli,
                                    carta_si, lucchini_white, fineco_inline,
                                    brooksfield, ferrari_suppliers, ferrari_peak,
                                    glass_band, burago, geo, lamborghini_chrysler,
                                    tdk, united_britain, kidland, scaini,
                                    monteverdi, montemuseum, spal, nippon_shinpan,
                                    essilor, maple, labatt)
from paint.classic.y1988 import (benetton_knot, sisley, himont, fineco, facom,
                                 haute_normandie, rosa, tardito)


def draw(b, part, d, c, labels, alternate):
    return paint_season(HANDLERS,b,part,d,c)


def ags90(b,p,d,c):
    # Tarquini. Interrogante dorado de Brasil en el JH24 y decoración Lapidus
    # de Hungría en el JH25. La foto blanca y azul de Phoenix es de 1991.
    early=d.id.endswith('24')
    black,second,accent,coal=d.art['colors']
    gold=second if early else accent
    silver='#CED2D7' if early else second
    if p=='pod':
        b.clear(black)
        if early:
            b.word('TED  LAPIDUS',.445,.511,.373,.199,'bold',gold,stretch=True)
            b.path([(.671,.358),(.797,.329),(.816,.662),(.681,.677)],coal)
            for k in range(10):
                x=.683+.0123*k
                pin(b,[(x,.373),(x+.012,.657)],'#30302E',.006)
        else:
            b.rect(.106,.722,.731,.779,silver)
            b.rect(.916,.717,.997,.771,silver)
            b.word('LAPIDUS',.472,.539,.479,.278,'black',gold,stretch=True)
        number(b,d.number,.867 if early else .816,.542,.095,.34,gold,'narrow')
    elif p=='cover':
        if early:
            # La curva empieza cerca de la entrada, con el punto al pie
            # de la toma. El pequeño trazo horizontal se corta a la izquierda.
            b.word('?',.777,.533,.269,.832,'serif',gold,stretch=True)
        else:
            b.path([(0,.942),(.317,.811),(.643,.75),(1,.739),(1,1),(0,1)],silver)
            pin(b,[(.24,.865),(.589,.779),(1,.759)],'#BEC5CC',.009)
        b.oval(.92,.762,.012,.023,coal)
    elif p=='cockpit':
        if not early:
            b.path([(0,.077),(1,.134),(1,.376),(.335,.348),(0,.372)],silver)
        b.word('G. TARQUINI',.283,.477,.244,.064,'bold',gold)
        flag(b,.111,.482,.063,.071,['#25764A',IVORY,'#C02032'])
    elif p=='tub':
        b.clear(black)
        if not early:
            b.path([(0,0),(1,0),(1,.075),(.738,.182),(.426,.303),
                    (.221,.319),(0,.282)],silver)
            pin(b,[(0,.287),(.256,.324),(.469,.297),(.748,.178),(.996,.071)],
                '#B5BBC3',.01)
        else:
            pin(b,[(0,.081),(.632,.085),(1,.064)],gold,.013)
    elif p=='nose':
        b.clear(black)
        for side in (-1,1):
            pin(b,[(.5+side*.492,.009),(.5+side*.488,.658),(.5+side*.412,.87),
                   (.5+side*.249,.965),(.501,.988)],gold if early else silver,
                .005 if early else .016)
        # El dorsal 17 conservado y la toma de pista muestran el nombre
        # compuesto de arriba abajo en la cubierta, letra por letra.
        for i,ch in enumerate('LAPIDUS'):
            b.word(ch,.498,.078+.081*i,.121 if ch=='I' else .506,.064,
                   'bold' if early else 'black',gold,stretch=True)
        number(b,d.number,.498,.722,.665,.1,gold,'black')
        b.word('AGS',.502,.89,.379,.029,'fast',gold)
    elif p in ('frontWing','rearWing','flap','flapRear'):
        b.clear(coal)
    elif p=='frontEnd':
        b.clear(coal)
        b.path([(0,.897),(.939,.894),(1,.976),(0,.972)],gold if early else silver)
    elif p=='rearEnd':
        b.clear(coal)
        gy(b,.544,.197,.734,.073,gold)
        b.word('FACOM',.55,.342,.721,.096,'black',gold,stretch=True)
        b.word('CONSEIL GENERAL',.545,.447,.714,.043,'bold',gold,stretch=True)
        b.word('DU VAR',.549,.502,.354,.041,'bold',gold)
        b.word('mta',.506,.626,.436,.089,'black',gold,stretch=True)


def arrows_ribbon(b,x,y,w,h,red,white):
    # Lazo del patrocinio Footwork en las dos costuras del monocasco del A11B.
    q=Patch(b,x,y,w,h,reflect=True)
    q.path([(.482,.374),(.401,.568),(.044,.412),(.223,.279),(.198,.112)],red)
    q.path([(.492,.439),(.697,.562),(.706,.994),(.532,.863),(.405,.95)],red)
    for sign in (-1,1):
        bow=[(.501+sign*dx,.48+sign*dy) for dx,dy in (
            (0.,0.),(.027,-.179),(.122,-.303),(.233,-.334),(.302,-.281),
            (.303,-.193),(.244,-.082),(.153,-.016),(0.,0.))]
        q.path(bow,red)
        q.path(bow,white,.031)
    q.oval(.501,.481,.059,.071,white)
    q.oval(.501,.484,.038,.049,red)


def arrows90(b,p,d,c):
    # Alboreto. Serie rígida y equidistante en el A11 de Phoenix. El A11B
    # incorpora un lazo, hileras de rombos y el remate rojo de la espalda.
    late=d.id.endswith('11b')
    white,red,navy,black=d.art['colors']
    if p=='pod':
        b.clear(white)
        usfg(b,.702 if late else .709,.536,.294,.571,navy)
        b.word('DAIKIN',.488,.787,.106,.064,'bold',black)
        b.word('Gem',.371,.778,.078,.073,'italic',navy)
        pin(b,[(.242,.924),(.655,.926),(.993,.922)],'#D7DADF',.011)
    elif p=='deck':
        b.clear(white)
        if late:
            b.path([(.164,.079),(.313,.04),(.411,.061),(.324,.132),(.22,.211)],red)
    elif p=='cover':
        b.clear(white)
        if late:
            b.path([(.09,.687),(.159,.523),(.362,.752),(.298,.813)],red)
            b.path([(.273,.912),(.375,.789),(.294,.761),(.166,.928)],red)
            b.word('GEARBOX',.817,.298,.188,.051,'bold',black,stretch=True)
            b.word('M. Alboreto',.821,.484,.148,.037,'italic',black)
            flag(b,.911,.481,.024,.037,['#24804D',white,red])
            footwork(b,.639,.695,.598,.337,red)
        else:
            footwork(b,.632,.731,.57,.292,red)
            b.word('M. ALBORETO',.813,.508,.149,.032,'bold',black)
            flag(b,.919,.504,.031,.034,['#24804D',white,red])
    elif p=='cockpit':
        b.clear(white)
        if late:
            for k in range(3):
                x=.028+.314*k
                b.path([(x,.061),(x+.243,.061),(x+.513,.625),(x+.271,.625)],red)
            b.path([(.672,.629),(.875,.425),(1,.552),(1,.746),(.78,.917)],red)
        else:
            for k in range(3):
                x=.011+.269*k
                b.path([(x,.214),(x+.139,.214),(x+.417,.757),(x+.266,.757)],red)
    elif p=='tub':
        b.clear(white)
        if late:
            for k in range(3):
                x=-.09+.147*k
                b.path([(x,0),(x+.069,0),(x+.319,1),(x+.237,1)],red)
            arrows_ribbon(b,.135,.522,.222,.729,red,white)
            b.path([(.642,.227),(.721,.351),(.799,.735),(.703,.682)],red)
        else:
            for k in range(3):
                x=.154+.151*k
                b.path([(x,.386),(x+.072,.386),(x+.194,.997),(x+.12,.997)],red)
            b.word('maxon',.128,.827,.083,.061,'fast',red)
    elif p=='nose':
        b.clear(white)
        usfg(b,.5,.122,.76,.099,navy)
        elf(b,.5,.286,.632,.064,navy)
        q=Patch(b,.5,.431,.583,.079)
        for x in (.238,.587):
            q.path([(x+.189,.04),(x+.026,.243),(x+.189,.45)],
                   navy if late else red,.212)
        q.type('CAMOZZI',.498,.794,.962,.281,'black',red)
        b.oval(.499,.529,.042,.008,black)
        q=Patch(b,.497,.634,.578,.133)
        q.oval(.5,.233,.267,.233,red)
        for i in range(4):
            q.path([(.357+.091*i,.106),(.254+.117*i,.269),(.291+.097*i,.403)],white,.024)
        footwork(b,.499,.651,.646,.043,red)
        b.word('ARROWS',.501,.698,.462,.034,'bold',red)
        number(b,d.number,.501,.807,.604,.104,red,'narrow')
        arrows_badge(b,.498,.936,.161,.029)
    elif p=='frontEnd':
        b.clear(white)
        pin(b,[(0,.882),(.82,.878),(.982,.959)],'#31343B',.026)
    elif p in ('frontWing','frontFlap'):
        b.clear(white)
        if p=='frontWing' and not late:
            footwork(b,.531,.755,.697,.303,red)
        if p=='frontFlap':
            if late:
                footwork(b,.501,.487,.719,.684,red)
            return True
    elif p=='rearEnd':
        b.clear(white)
        b.path([(0,0),(.216,0),(0,.452)],black)
        b.path([(.043,.39),(.092,.309),(.93,.928),(.062,.945)],red)
        b.word('CAMOZZI',.475,.439,.885,.132,'black',black,angle=-48,stretch=True)
        number(b,d.number,.799,.162,.437,.233,red,'narrow')
    elif p in ('flap','flapRear'):
        b.clear(white)
        footwork(b,.507,.488,.806,.754,red)
    elif p in ('rearWing','rearLogo'):
        b.clear(black)
        q=Patch(b,.501,.496,.58,.431)
        q.oval(.055,.496,.029,.422,'#1C54A1')
        q.type('BLAUPUNKT',.563,.491,.855,.94,'fast',white)


def b189b(b,p,d,c):
    # Nannini. Al estrenarse Autopolis todavía no llevaba los planos
    # amarillos ni el voluminoso airbox de Imola. Gran aro sobre el morro.
    green,red,blue,black=d.art['colors']
    pearl='#E3E4DE'
    if p=='pod':
        b.clear(blue)
        b.path([(.477,1),(.62,0),(1,0),(1,1)],red)
        riello(b,.798,.495,.357,.679,'Heating Systems')
        autopolis(b,.394,.508,.245,.201)
        pin(b,[(.622,.065),(.991,.078)],'#FA7576',.011)
    elif p=='deck':
        b.clear(blue)
        b.path([(.576,1),(.669,.507),(.802,.161),(1,.061),(1,1)],red)
        b.path([(.182,.011),(.472,.168),(.788,.303),(.942,.354),
                (1,.462),(1,0),(.017,0)],pearl)
        pin(b,[(.498,.191),(.691,.282),(.911,.349),(.992,.474)],IVORY,.02)
        mobil(b,.852,.172,.208,.122,True)
    elif p=='cover':
        b.clear(green)
        b.path([(0,0),(.207,0),(.319,.427),(.679,.803),(.94,.947),
                (1,.977),(1,1),(0,1)],pearl)
        b.path([(.089,.458),(.311,.757),(.441,1),(0,1),(0,.728)],blue)
        ford(b,.621,.391,.201,.247)
        b.word('HB',.485,.402,.067,.074,'fast',IVORY)
    elif p=='fin':
        b.clear(green)
        benetton_word(b,.596,.391,.56,.177)
        b.oval(.843,.739,.03,.023,black)
    elif p=='cockpit':
        b.clear(green)
        b.path([(0,.497),(.212,.582),(.278,.93),(.334,1),(0,1)],pearl)
        benetton_word(b,.583,.431,.703,.284)
    elif p=='tub':
        b.clear(green)
        sanyo(b,.092,.524,.158,.146)
        b.rect(.949,.787,.999,.843,'#59A976')
    elif p=='nose':
        b.clear(green)
        benetton_knot(b,.499,.167,.756,.226,IVORY)
        autopolis(b,.503,.412,.859,.088)
        b.rect(.117,.563,.881,.653,pearl)
        mobil(b,.498,.606,.701,.063,False)
        gy(b,.499,.684,.711,.024,IVORY)
        ford(b,.5,.749,.543,.062)
        number(b,d.number,.499,.853,.652,.108,IVORY,'narrow')
    elif p in ('frontWing','frontEnd','rearWing'):
        b.clear(black)
    elif p=='frontFlap':
        b.clear(black)
        pin(b,[(.021,.792),(.974,.802)],'#383B42',.017)
        return True
    elif p=='rearEnd':
        b.clear(black)
        gy(b,.509,.105,.782,.069,IVORY)
        box(b,'TC',.507,.224,.459,.129,IVORY,black,'black')
        b.word('TRUCKCAST',.509,.342,.721,.052,'bold',IVORY,stretch=True)
        number(b,d.number,.477,.539,.539,.252,IVORY,'narrow')
        oval(b,'R',.193,.774,.206,.139,IVORY,red,'serif')
    elif p in ('flap','flapRear'):
        b.clear(black)
        if p=='flap':
            benetton_word(b,.498,.489,.534,.839)
        else:
            benetton_word(b,.277,.408,.252,.602)
            b.word('POWERED BY',.531,.434,.183,.279,'italic',IVORY,stretch=True)
            ford(b,.759,.401,.208,.519)


def brabham90(b,p,d,c):
    # BT58 con el número 7 de Foitek y BT59 de Brabham. El primero conserva
    # el capó blanco del año anterior, el segundo sólo su diagonal inferior.
    late=d.id.endswith('59')
    first,second,accent,coal=d.art['colors']
    navy,white=(first,second) if late else (second,first)
    if p=='pod':
        b.clear(navy)
        if late:
            b.path([(0,.174),(.242,.159),(.34,.087),(.868,.079),
                    (1,.126),(1,0),(0,0)],white)
            b.path([(0,.876),(.57,.846),(.908,.871),(1,.851),(1,1),(0,1)],white)
        else:
            number(b,d.number,.74,.528,.204,.545,white,'fast')
            b.rect(.006,.051,.994,.076,coal)
    elif p=='deck':
        b.clear(white)
        if late:
            b.path([(.062,.83),(.323,.559),(.497,.393),(.799,.297),
                    (.918,.33),(1,.449),(1,.938),(.907,.964),(.103,.97)],navy)
        else:
            b.path([(.024,.417),(.472,.937),(.963,.972),(.999,.921),(1,1),(0,1)],navy)
    elif p=='cover':
        b.clear(navy if late else white)
        if late:
            b.path([(0,.921),(.514,.838),(.823,.89),(1,.98),(1,1),(0,1)],white)
            b.path([(.071,0),(.751,0),(.828,.139),(1,.184),(1,0)],white)
            italiya(b,.648,.571,.639,.202,accent,navy)
        else:
            b.path([(.046,.863),(.254,.89),(.324,1),(0,1)],navy)
            b.rect(.408,.817,.738,.883,coal)
            pin(b,[(.41,.804),(.742,.807)],'#D4D5D5',.009)
    elif p=='cockpit':
        b.clear(navy)
        if late:
            b.path([(0,.179),(.272,.322),(.543,.305),(.818,.269),(1,.297),
                    (1,.362),(.771,.323),(.59,.343),(.281,.391),(0,.234)],white)
            b.word('D.BRABHAM',.334,.428,.25,.043,'bold',white)
            b.path([(.043,.645),(.329,.893),(.614,.974),(0,1)],white)
        else:
            b.path([(0,.142),(.193,.419),(.517,.36),(.841,.297),
                    (1,.233),(1,1),(0,1)],white)
    elif p=='tub':
        if late:
            b.clear(navy)
            b.path([(0,.029),(.223,.092),(.437,.149),(.799,.163),
                    (.993,.233),(1,.297),(.748,.231),(.253,.171),(0,.084)],white)
            b.path([(0,.833),(.27,.871),(.71,.876),(.993,.916),(1,1),(0,1)],white)
        else:
            b.clear(white)
            pin(b,[(0,.936),(.592,.942),(.995,.981)],navy,.027)
    elif p=='nose':
        b.clear(white)
        b.path([(.053,0),(.946,0),(.898,.172),(.802,.331),(.502,.507),
                (.233,.356),(.122,.207)],navy)
        if late:
            b.path([(0,0),(.087,.268),(.174,.642),(.338,.93),(.467,1),
                    (0,1)],navy)
            b.path([(1,0),(.924,.282),(.819,.667),(.642,.93),(.53,1),(1,1)],navy)
            b.oval(.502,.124,.142,.027,white)
            b.oval(.5,.121,.121,.023,navy)
            b.word('B',.499,.121,.127,.022,'fast',white)
            b.rect(.216,.732,.783,.791,navy)
            pirelli(b,.501,.759,.484,.033,white)
            number(b,d.number,.5,.621,.767,.106,navy,'fast')
        else:
            number(b,d.number,.501,.641,.926,.127,navy,'fast')
            b.oval(.499,.857,.063,.012,navy)
    elif p=='frontEnd':
        b.clear(navy)
        if not late:
            b.path([(0,.781),(.492,.654),(.816,.811),(1,.904),(1,1),(0,1)],white)
    elif p=='frontWing':
        b.clear(navy if late else white)
        if late:
            pin(b,[(.015,.914),(.993,.933)],white,.018)
        else:
            b.rect(.038,.635,.174,.746,navy if b.left else accent)
    elif p=='frontFlap':
        b.clear(navy)
        if not late:
            b.rect(0,0,.222,1,white)
        pirelli(b,.607 if not late else .521,.547,.551,.419,white)
        return True
    elif p=='rearEnd':
        b.clear(navy if late else coal)
        pirelli(b,.5,.144,.826,.091,white)
        if late:
            number(b,d.number,.464,.496,.619,.354,white,'black')
            b.word('J U D D',.343,.767,.439,.052,'regular',white)
    elif p in ('flap','flapRear','rearWing'):
        b.clear(navy)
        pin(b,[(.019,.823),(.961,.821)],'#435074',.024)


def subaru_coloni(b,x,y,w,h,red,green):
    # Dos órbitas diagonales. El trazo de color rodea el nudo central
    # y se interrumpe donde se superponen los dos anillos.
    q=Patch(b,x,y,w,h)
    q.type('SUBARU',.499,.083,.981,.156,'bold',INK)
    q.path([(.318,.718),(.348,.611),(.452,.458),(.602,.306),(.696,.275),
            (.697,.317),(.643,.417),(.524,.559),(.389,.694),(.318,.718)],green,.019)
    q.path([(.341,.277),(.424,.303),(.561,.436),(.684,.619),(.693,.691),
            (.609,.691),(.511,.589),(.377,.394),(.341,.277)],red,.018)
    q.type('COLONI',.498,.922,.831,.15,'black',INK)


def coloni90(b,p,d,c):
    # Gachot. Las zonas verdes marcan los conductos del C3B. Se conservan
    # los dos listones finos de proa. El C3C de Hungría ya es amarillo.
    subaru=d.id.endswith('c3b')
    main,other,detail,coal=d.art['colors']
    red,green=(other,detail) if subaru else (detail,'#087B49')
    if p=='pod':
        b.clear(main)
        if subaru:
            b.path([(0,.076),(.632,.079),(.759,.111),(.769,.196),(.769,1),(0,1)],red)
            subaru_coloni(b,.874,.539,.186,.747,red,green)
            b.word('MAGNETI',.319,.297,.102,.056,'bold',main)
            b.word('MARELLI',.319,.368,.101,.054,'bold',main)
            b.word('WEBER',.317,.447,.1,.047,'bold',main)
            b.path([(.233,.657),(.276,.693),(.294,.633),(.335,.533),(.349,.631),
                    (.373,.648),(.301,.752)],'#8E1218')
    elif p=='sill' and subaru:
        b.clear(main)
        b.rect(.001,0,.056,1,red)
        b.rect(.937,0,1,1,green)
        subaru_coloni(b,.507,.488,.774,.712,red,green)
    elif p=='deck':
        b.clear(main)
        if subaru:
            b.path([(.04,.081),(.647,.262),(1,.218),(1,.437),(.731,.474),
                    (.553,.416),(.17,.218)],green)
            pin(b,[(.057,.699),(.423,.788),(.864,.918),(1,.961)],red,.033)
    elif p=='cover':
        b.clear(main)
        if subaru:
            b.word('SUBARU',.585,.541,.279,.147,'bold',coal,stretch=True)
            b.rect(.022,.74,.994,.792,red)
            b.rect(.034,.837,.985,.862,green)
        else:
            b.word('MAGNABOSCO',.411,.747,.222,.068,'bold',coal,stretch=True)
            b.word('RACING SYSTEMS',.406,.825,.19,.04,'bold',coal)
            b.word('B. Gachot',.842,.359,.116,.039,'regular',coal)
            flag(b,.931,.359,.034,.057,[coal,'#FFC426',red])
    elif p=='cockpit' and subaru:
        b.rect(0,.554,1,.65,red)
        b.rect(0,.681,1,1,green)
        b.word('B. GACHOT',.346,.447,.296,.057,'regular',coal)
    elif p=='tub':
        if subaru:
            b.path([(0,.217),(.304,.207),(.651,.397),(.981,.719),
                    (1,.74),(1,1),(0,1)],green)
            pin(b,[(0,.155),(.355,.162),(.641,.33),(.991,.643)],red,.034)
        else:
            marelli(b,.085,.777,.083,.146,BLUE)
            b.word('O.Z.',.162,.795,.041,.045,'black',coal)
    elif p=='nose':
        b.clear(main)
        if subaru:
            for side in (-1,1):
                pin(b,[(.5+side*.499,.042),(.5+side*.492,.568),(.5+side*.421,.862),
                       (.5+side*.157,.957),(.51,.976)],red,.005)
            q=Patch(b,.501,.153,.501,.16)
            q.path([(.065,.732),(.207,.433),(.424,.198),(.714,.059),(.952,.061),
                    (.739,.329),(.368,.558),(.065,.732)],green,.033)
            q.path([(.949,.719),(.268,.134),(.071,.064),(.26,.281),(.949,.719)],red,.034)
            q.type('SUBARU',.497,.899,.837,.186,'black',coal)
        else:
            b.word('COLONI',.498,.041,.456,.023,'black',coal)
        agip(b,.502,.452,.55,.124,coal)
        number(b,d.number,.499,.658,.724,.129,coal,'serif')
        marelli(b,.499,.809,.61,.094,BLUE,True)
        b.oval(.504,.923,.124,.018,IVORY)
        b.word('C',.496,.923,.139,.029,'fast',red)
    elif p=='frontWing':
        b.clear(main if subaru else coal)
        if subaru:
            gy(b,.509,.78,.535,.148,INK)
    elif p=='frontFlap':
        b.clear(main if subaru else coal)
        if not subaru:
            gy(b,.494,.51,.665,.383,IVORY)
        return True
    elif p=='frontEnd':
        b.clear(main)
        if not subaru:
            capa(b,.392,.634,.63,.411,red)
    elif p=='rearEnd':
        b.clear(main if subaru else coal)
        if subaru:
            b.path([(0,.546),(1,.521),(1,.978),(0,.965)],red)
            b.word('Agip',.526,.156,.492,.119,'bold',coal,stretch=True)
            capa(b,.502,.394,.722,.221,red)
            number(b,d.number,.358,.669,.447,.21,main,'narrow')
        else:
            b.path([(.245,.144),(.987,.146),(.977,.834),(.247,.797)],main)
            b.word('Agip',.619,.216,.507,.086,'bold',coal,stretch=True)
            q=Patch(b,.609,.394,.367,.192)
            q.path([(.156,0),(.841,0),(.842,.678),(.503,.962),(.163,.671)],IVORY)
            q.rect(.24,.098,.763,.272,red)
            q.rect(.441,.122,.543,.822,red)
            gy(b,.595,.536,.643,.048,coal)
            number(b,d.number,.445,.655,.363,.177,coal,'narrow')
    elif p in ('flap','flapRear','rearWing'):
        b.clear(main if subaru else coal)


def f190(b,p,d,c):
    # Pirro en Hungría. La publicidad de Marlboro consta de dos chevrones
    # enfrentados, con el rótulo entre ambos y la punta blanca que va detrás.
    red,white,black,_=d.art['colors']
    if p=='pod':
        b.clear(red)
        lucchini_white(b,.773,.477,.364,.42)
        number(b,d.number,.481,.481,.122,.344,white,'narrow')
        q=Patch(b,.479,.769,.183,.157)
        agip(b,*q.point(.162,.507),.055,.16,black)
        q.type('Agip',.676,.471,.631,.896,'bold',white)
        for k in range(3):
            x=.24+.049*k
            b.path([(x,.21),(x+.037,.208),(x+.042,.3),(x+.021,.246)],'#711511')
    elif p=='deck':
        b.clear(red)
        b.word('BMS',.926,.581,.112,.083,'bold',white)
        b.path([(.831,.579),(.857,.617),(.852,.53)],white)
    elif p=='cover':
        b.clear(red)
        b.path([(.051,.815),(.271,.782),(.326,.708),(.411,.655),
                (1,.668),(1,.426),(.263,.37),(.042,.486)],white)
        for x in (.384,.872):
            red_peak(b,x,.525,.122,.147,red)
        b.word('Marlboro',.632,.535,.337,.148,'serif',black,stretch=True)
        carta_si(b,.811,.264,.216,.126,white)
        brooksfield(b,.493,.788,.373,.197)
    elif p=='cockpit':
        b.clear(red)
        b.word('E. Pirro',.292,.476,.201,.057,'italic',white)
        flag(b,.148,.477,.061,.084,['#1A8153',white,red])
    elif p=='tub':
        b.clear(red)
        fineco_inline(b,.104,.716,.178,.174)
    elif p=='nose':
        b.clear(red)
        b.path([(.023,0),(.966,0),(.906,.118),(.499,.292),(.056,.118)],white)
        red_peak(b,.497,.053,.829,.064,red)
        b.word('Marlboro',.497,.113,.681,.048,'serif',black,stretch=True)
        fineco(b,.493,.385,.843,.097)
        number(b,d.number,.502,.558,.673,.118,white,'narrow')
        b.word('BERLUCCHI',.503,.671,.696,.033,'serif',white,stretch=True)
        agip(b,.501,.758,.467,.091)
        b.word('MARELLI',.499,.849,.472,.037,'bold',white)
        flag(b,.504,.933,.267,.018,['#168452',white,red])
    elif p=='frontEnd':
        b.clear(red)
        b.path([(.006,.571),(.762,.587),(.922,.743),(.961,.921),(0,.933)],white)
        # Rótulo caligráfico oscuro de Budapest únicamente. Los caracteres de
        # la segunda mitad se confunden en las dos fotografías laterales.
        q=Patch(b,.394,.757,.578,.169)
        q.path([(.02,.49),(.13,.21),(.31,.07),(.37,.13),(.36,.2),(.27,.192),(.123,.308)],black)
        q.path([(.231,.127),(.298,.093),(.114,.851),(.023,.893),(.041,.831),(.096,.79)],black)
        q.path([(.093,.687),(.357,.392),(.299,.532)],black)
        for k in range(6):
            x=.208+.116*k
            q.path([(x,.859),(x+.061,.458 if k!=2 else .119),(x+.105,.417),
                    (x+.058,.749),(x+.119,.579),(x+.079,.791)],black)
        q.path([(.83,.807),(.963,.089),(.999,.039),(.912,.831)],black)
    elif p=='frontWing':
        b.clear(black)
        pirelli(b,.496,.716,.767,.27,white)
    elif p=='frontFlap':
        b.clear(black)
        box(b,'JUSTINA',.497,.498,.791,.657,white,black,'regular',.048)
        return True
    elif p=='rearEnd':
        b.clear(red)
        b.rect(.043,.079,.971,.225,'#FDD11C')
        b.word('Agip',.543,.153,.584,.119,'bold',black,stretch=True)
        pirelli(b,.501,.322,.74,.093,white)
        b.word('iteco',.507,.491,.616,.151,'regular',white,stretch=True)
        b.word('interventi',.507,.619,.599,.046,'regular',white)
        b.oval(.263,.785,.145,.105,white)
        b.oval(.262,.785,.102,.087,red)
        b.word('B',.257,.788,.121,.087,'black',white)
        marelli(b,.553,.761,.246,.119,white,False)
    elif p in ('flap','flapRear','rearWing'):
        b.clear(white if p!='rearWing' else black)
        if p!='rearWing':
            b.word('Marlboro',.492,.502,.729,.653,'serif',black,stretch=True)
            for x in (.061,.93):
                red_peak(b,x,.442,.119,.531,red)


def er189b(b,p,d,c):
    # Moreno en Budapest. La ranura lateral, en relieve, separa ISK del
    # campo libre que en Imola llevó IS-ME-DIN. El tercio superior es satinado.
    silver,red,gold,coal=d.art['colors']
    forest='#185343'
    orange='#F2492D'
    if p=='pod':
        b.clear(silver)
        b.rect(0,.072,1,.117,'#D6DAE1')
        b.rect(0,.848,1,.927,'#959EA7')
        q=Patch(b,.854,.512,.227,.442)
        q.type('ISK',.324,.392,.615,.69,'black',coal)
        q.path([(.678,.391),(.82,.055),(.963,.391),(.827,.711),(.678,.391)],coal,.012)
        q.rect(.016,.812,.964,.994,forest)
    elif p=='deck':
        b.clear(silver)
        b.path([(.088,.383),(.334,.697),(.962,.853),(.87,.916),
                (.467,.827),(.161,.673)],'#D2D7DD')
        pin(b,[(.54,.122),(.911,.275),(.978,.372)],'#A6ADB3',.024)
    elif p=='cover':
        b.clear(silver)
        b.path([(.13,.637),(.348,.472),(.616,.388),(1,.322),(1,.386),
                (.65,.469),(.321,.521)],'#A02C39')
        b.word('mara',.843,.195,.183,.092,'bold',forest,stretch=True)
        b.word('OFFICE CHAIRS',.844,.272,.187,.041,'bold',coal,stretch=True)
        b.word('Lpr',.809,.581,.218,.173,'serif',forest,stretch=True)
        b.word('HYDRAULIC BRAKES',.813,.707,.205,.048,'regular',coal,stretch=True)
        b.word('UNOM',.603,.567,.156,.059,'bold',coal)
        b.word('carrico',.445,.792,.256,.108,'bold','#373E65',stretch=True)
        b.oval(.447,.659,.024,.044,red)
        b.oval(.447,.66,.013,.028,IVORY)
    elif p=='cockpit':
        b.clear(silver)
        b.word('I.F.I.P.',.546,.543,.467,.107,'regular',coal)
        b.word('R. Moreno',.288,.362,.166,.041,'italic',coal)
        flag(b,.158,.361,.056,.063,[forest,gold,forest],False)
    elif p=='tub':
        b.clear(silver)
        b.word('PENELOPE',.122,.393,.181,.078,'regular',coal,stretch=True)
        b.word('DEKA',.123,.677,.139,.089,'serif','#7A2B37')
        b.path([(.097,.478),(.119,.638),(.145,.461),(.118,.535)],forest)
    elif p=='nose':
        b.clear(silver)
        b.word('Lpr',.502,.134,.435,.078,'serif',forest,stretch=True)
        b.word('PENELOPE',.51,.261,.58,.035,'regular',coal)
        b.word('I.F.I.P.',.505,.369,.626,.061,'regular',coal)
        b.oval(.498,.469,.097,.022,IVORY)
        b.word('E',.499,.469,.114,.037,'black',red)
        number(b,d.number,.499,.629,.627,.098,orange,'bold')
        agip(b,.502,.783,.502,.096)
        marelli(b,.492,.891,.429,.043,coal,False)
    elif p=='frontEnd':
        b.clear(coal)
        b.word('Fondmetal',.378,.697,.572,.233,'italic',IVORY,stretch=True)
    elif p=='frontWing':
        b.clear(coal)
        b.rect(.072,.721,.151,.93,orange)
    elif p=='frontFlap':
        b.clear(coal)
        pirelli(b,.499,.504,.721,.5,IVORY)
        return True
    elif p=='rearEnd':
        b.clear(coal)
        box(b,'BREMA',.517,.153,.627,.131,IVORY,'#253666','narrow')
        burago(b,.501,.335,.778,.152)
        number(b,d.number,.469,.628,.507,.257,orange,'narrow')
    elif p in ('flap','flapRear'):
        b.clear(coal)
        b.rect(.039,.44,.111,.953,orange)
        b.rect(.889,.44,.963,.953,orange)


def f641(b,p,d,c):
    # Prost en Budapest. Sobre la banda central el 1 sustituye al 27 del
    # 640. La doble curvatura del labio frontal recibe el Cavallino aparte.
    red,white,yellow,black=d.art['colors']
    if p=='pod':
        b.clear(red)
        b.rect(.349,.241,.51,.826,white)
        agip(b,.43,.522,.146,.535,black)
        b.rect(.356,.526,.504,.788,white)
        b.word('Agip',.43,.666,.119,.201,'bold',black,stretch=True)
        ferrari_suppliers(b,.229,.626,.208,.303,white)
    elif p=='sill':
        b.clear(red)
        ferrari_shield(b,.472,.476,.659,.571)
    elif p=='cover':
        b.clear(red)
        ferrari_peak(b,.75,.388,.251,.216,'A. PROST',red)
        fiat(b,.704,.67,.308,.181)
        breaker(b,.935,.311,.054,.113)
        b.oval(.943,.436,.016,.029,white)
        b.word('E',.943,.437,.01,.024,'bold',red)
    elif p=='nose':
        b.clear(red)
        ferrari_peak(b,.503,.133,.617,.117,'A. PROST',red)
        agip(b,.5,.317,.656,.137,black)
        number(b,d.number,.492,.543,.538,.139,white,'black')
        b.rect(.441,.701,.562,.719,'#531713')
        b.word('MAGNETI',.498,.786,.648,.042,'bold',white,stretch=True)
        b.word('MARELLI',.498,.829,.596,.039,'bold',white,stretch=True)
        b.word('WEBER',.498,.876,.671,.041,'black',white,stretch=True)
        ferrari_shield(b,.501,.966,.145,.024)
    elif p=='frontWing':
        b.clear(black)
        b.rect(.092,.734,.208,.986,yellow)
    elif p=='frontFlap':
        b.clear(black)
        gy(b,.482,.48,.734,.439,white)
        return True
    elif p=='frontEnd':
        b.clear(black)
        digital(b,.375,.697,.432,.229)
    elif p=='rearEnd':
        b.clear(black)
        b.rect(.235,.083,.977,.229,yellow)
        b.word('Agip',.598,.154,.534,.132,'bold',black,stretch=True)
        gy(b,.573,.331,.767,.074,white)
        number(b,d.number,.545,.571,.4,.296,white,'narrow')
    elif p in ('flap','flapRear'):
        b.clear(black)
        gy(b,.499,.429,.579,.326,white)
        if p=='flap':
            for x in (.064,.934):
                b.rect(x-.05,.251,x+.053,.704,yellow)


def cg901(b,p,d,c):
    # Gugelmin en Budapest. El hueco real en el lateral delimita los dos
    # bloques verticales. Se intercambia el contenido al cambiar de costado.
    aqua,green,gold,coal=d.art['colors']
    if p=='pod':
        for near in (True,False):
            label='L E Y T O N' if near==b.left else 'H O U S E'
            b.word(label,.765 if near else .376,.527,.272 if near else .214,
                   .388,'narrow',coal,IVORY,outline=4,stretch=True)
        pin(b,[(.083,.948),(.41,.959),(.794,.928),(.985,.842)],'#4EA8BA',.013)
    elif p=='deck':
        b.clear(aqua)
        pin(b,[(.173,.766),(.284,.647),(.491,.523),(.621,.366)],'#6ABBC5',.017)
        b.path([(.661,.379),(.889,.36),(.959,.441),(.73,.417)],'#86D6DE')
    elif p=='cover':
        b.clear(aqua)
        b.path([(0,0),(1,0),(1,.406),(.757,.47),(.387,.483),(0,.588)],green)
        bp(b,.854,.243,.142,.214)
        glass_band(b,.611,.568,.697,.225)
        breaker(b,.673,.757,.043,.088)
        b.oval(.787,.777,.018,.036,IVORY)
        b.word('E',.788,.774,.016,.028,'bold',RED)
        b.oval(.611,.772,.014,.028,coal)
    elif p=='cockpit':
        b.word('M. GUGELMIN',.294,.386,.283,.053,'regular',coal)
        b.oval(.115,.388,.043,.057,green)
        b.oval(.115,.389,.021,.027,gold)
    elif p=='tub':
        b.clear(aqua)
        b.path([(.583,0),(1,0),(1,.647),(.803,.281)],green)
        osama(b,.125,.721,.201,.163,coal)
        b.rect(0,.919,.614,.991,coal)
    elif p=='nose':
        b.path([(0,.663),(.489,.64),(1,.657),(1,1),(0,1)],green)
        b.word('L E Y T O N   H O U S E',.5,.336,2.994,.119,'narrow',
               coal,IVORY,angle=-90,outline=5,stretch=True)
        bp(b,.501,.751,.644,.122)
        b.oval(.498,.91,.099,.009,IVORY)
        b.oval(.498,.91,.071,.006,coal)
    elif p=='frontWing':
        b.clear(coal)
        number(b,d.number,.302,.556,.296,.539,coal,'narrow',IVORY,13)
    elif p=='frontEnd':
        b.clear(aqua)
        diavia(b,.383,.714,.646,.299,coal)
    elif p=='rearEnd':
        b.clear(aqua)
        b.rect(0,.008,1,.308,green)
        b.path([(0,.026),(.285,0),(.222,.189),(.236,.547),(0,.527)],coal)
        bp(b,.837,.143,.286,.18)
        amk(b,.596,.435,.671,.219)
        number(b,d.number,.457,.648,.448,.231,coal,'narrow',IVORY,6)
    elif p in ('flap','flapRear'):
        b.clear(coal)
        b.word('LEYTON HOUSE',.502,.443,.631,.531,'narrow',IVORY,stretch=True)
        for x in (.098,.904):
            b.rect(x-.055,.172,x+.052,.77,green)
            bp(b,x,.472,.067,.355)


def albini(b,x,y,w,h,ink,one=False):
    q=Patch(b,x,y,w,h)
    if one:
        q.type('ALBINI & FONTANOT',.514,.498,.968,.882,'bold',ink)
    else:
        q.type('ALBINI &',.567,.215,.732,.386,'black',ink)
        q.type('FONTANOT',.484,.738,.961,.419,'black',ink)
        for k in range(3):
            q.path([(.091-.019*k,.12+.111*k),(.179-.019*k,.119+.111*k),
                    (.208-.015*k,.041+.11*k),(.132-.018*k,.041+.11*k)],ink)


def life(b,p,d,c):
    # L190 de Giacomelli con el W12. La toma en el pit lane muestra
    # sendos rótulos dorados de Albini sobre los dos planos negros.
    red,gold,white,coal=d.art['colors']
    if p=='pod':
        b.clear(red)
        b.rect(.87,.211,.993,.796,'#9F1E22')
        b.word('TCM',.929,.448,.109,.327,'serif',white,stretch=True)
        b.word('LUBRIFICANTI',.925,.698,.116,.061,'regular',white,stretch=True)
        agip(b,.795,.491,.094,.529,coal)
        albini(b,.616,.529,.233,.348,gold)
        b.word('raid',.403,.491,.163,.279,'fast',white,stretch=True)
        b.word('®',.318,.383,.018,.036,'regular',white)
        box(b,'Beta',.231,.491,.119,.181,white,coal,'bold')
    elif p=='cover':
        b.clear(red)
        q=Patch(b,.598,.614,.431,.237)
        q.type('LiFe',.205,.359,.399,.604,'serif',white)
        q.rect(.426,.359,.514,.439,white)
        q.type('PiC',.768,.407,.447,.661,'black',white)
        flag(b,*q.point(.081,.838),.039,.034,['#207440',white,red])
        q.type('ITALY',.229,.837,.157,.111,'bold',white)
        q.rect(.648,.744,.758,.916,white)
        q.rect(.652,.753,.754,.903,red)
        q.oval(.678,.811,.012,.021,gold)
        q.type('U.S.S.R.',.871,.831,.186,.121,'bold',white)
        b.word('B. Giacomelli',.849,.272,.187,.041,'italic',white)
    elif p in ('cockpit','tub'):
        if p=='cockpit':
            b.word('NECTOVET',.412,.508,.454,.104,'italic',white,stretch=True)
            b.word('PARMA',.411,.597,.163,.033,'bold',white)
        else:
            b.rect(0,.882,.233,.989,'#A42625')
            gy(b,.117,.928,.194,.051,white)
    elif p=='nose':
        b.word('LiFe - PiC',.498,.158,.715,.052,'serif',white)
        b.word('RACING ENGINES',.499,.232,.578,.021,'regular',white)
        b.oval(.502,.336,.143,.029,white)
        b.oval(.502,.337,.084,.016,red)
        number(b,d.number,.501,.514,.822,.14,white,'black')
        agip(b,.497,.697,.637,.141)
        b.word('LiFe',.503,.817,.562,.053,'serif',coal,stretch=True)
        b.oval(.5,.904,.161,.031,white)
        b.path([(.498,.879),(.621,.923),(.386,.922)],red)
    elif p=='frontEnd':
        b.clear(coal)
        b.rect(.131,.557,.56,.787,white)
        b.oval(.239,.678,.047,.067,coal)
        b.oval(.477,.678,.05,.067,coal)
    elif p=='frontWing':
        b.clear(coal)
        albini(b,.488,.583,.831,.656,gold)
    elif p=='frontFlap':
        b.clear(coal)
        gy(b,.483,.485,.692,.398,white)
        return True
    elif p=='rearEnd':
        b.clear(coal)
        box(b,'Agip',.538,.206,.645,.14,gold,coal,'bold')
        gy(b,.523,.387,.735,.078,white)
        number(b,d.number,.482,.582,.583,.249,white,'narrow')
    elif p in ('flap','flapRear','rearLogo'):
        b.clear(coal)
        albini(b,.492,.513,.978 if p=='rearLogo' else .914,
               .779 if p=='rearLogo' else .639,gold,True)


def js33b(b,p,d,c):
    # Larini. En 1990 la bailarina de la tapa del motor pasa a ser blanca,
    # elf sustituye a Antar y se recupera Loto en el ala de atrás.
    blue,white,red,coal=d.art['colors']
    if p=='cover':
        b.clear(blue)
        dancer(b,.733,.391,.185,.266)
        gitanes(b,.603,.728,.573,.211)
        pin(b,[(.309,.861),(.895,.84)],'#0B3074',.006)
    elif p=='cockpit':
        b.rect(.037,.336,.882,.629,white)
        loto(b,.461,.483,.813,.244,True)
        b.word('N. LARINI',.186,.298,.194,.049,'bold',white)
    elif p=='tub':
        b.path([(0,.898),(.337,.853),(.756,.893),(1,.946),(1,1),(0,1)],'#193B78')
    elif p=='nose':
        b.clear(blue)
        dancer(b,.5,.097,.529,.113)
        for i,k in enumerate('LOTO'):
            y=.212+i*.089
            if k=='O':
                b.rect(.223,y-.043,.777,y+.043,white)
                b.oval(.5,y,.245,.039,red)
                b.oval(.502,y,.132,.022,white)
            else:
                b.word(k,.497,y,.488,.076,'black',white,stretch=True)
        number(b,d.number,.499,.626,.777,.136,white,'black')
        elf(b,.493,.789,.619,.07,white)
        b.word('Ligier',.499,.946,.462,.043,'elegant',white)
    elif p=='frontWing':
        b.clear(coal)
        b.rect(.033,.657,.168,.971,red)
    elif p=='frontFlap':
        b.clear(blue)
        gitanes(b,.492,.544,.652,.638)
        return True
    elif p=='frontEnd':
        b.clear(blue)
        b.path([(0,.084),(.228,.19),(.335,.371),(.176,.907),(0,1)],coal)
    elif p=='rearEnd':
        b.clear(blue)
        b.path([(0,0),(.647,0),(.864,.046),(.229,.213),(.167,.766),(0,.937)],coal)
        for k in range(3):
            x=.728+.057*k
            pin(b,[(x,.121),(x+.152,.046)],white,.013)
        elf(b,.594,.227,.585,.151,white)
        number(b,d.number,.528,.437,.521,.207,white,'bold')
        gy(b,.544,.616,.684,.069,white)
        b.word('FACOM',.475,.714,.541,.052,'bold',white)
        b.word('brembo',.472,.791,.436,.052,'round',white)
    elif p in ('flap','flapRear','rearWing'):
        b.clear(coal)
        if p!='rearWing':
            loto(b,.499,.502,.521,.593)
            b.rect(.002,.176,.082,.862,red)
            b.rect(.914,.175,.99,.86,red)


def larrousse90(b,p,d,c):
    # Bernard. En el LC89B hay dos rombos de GEO en el flap amarillo. En
    # Hungría ya se aplica la versión Toshiba con números verdes en el LC90.
    early=d.id.endswith('89b')
    navy,yellow,green,coal=d.art['colors']
    red='#CC2430'
    digits=yellow if early else '#51DE52'
    if p=='pod':
        b.clear(navy)
        b.word('ESPO',.434,.463,.272,.291,'black',IVORY,stretch=True)
        b.word('Communications',.44,.68,.279,.102,'italic',IVORY,stretch=True)
        if early:
            b.rect(.071,.844,.999,.921,red)
            b.word('CHAMPION',.64,.885,.213,.053,'fast',IVORY,stretch=True)
        else:
            b.rect(.679,.349,.946,.683,IVORY)
            b.rect(.684,.37,.941,.662,navy)
            b.word('TOWA',.811,.518,.232,.203,'serif',IVORY,stretch=True)
    elif p=='deck':
        b.clear(navy)
        b.path([(.162,.741),(.324,.527),(.876,.661),(.992,.751),
                (.714,.708),(.289,.883)],red)
        b.word('ADIA',.921,.545,.123,.066,'bold',yellow)
        b.word('interim',.921,.646,.085,.044,'regular',yellow)
    elif p=='cover':
        b.clear(yellow)
        b.path([(0,.447),(.373,.382),(.714,.29),(1,.274),(1,.464),
                (.587,.491),(.32,.517),(.022,.543)],green)
        b.path([(0,0),(1,0),(1,.347),(.638,.294),(.403,.149)],red)
        b.path([(0,.916),(.412,.759),(.671,.796),(1,.762),(1,1),(0,1)],navy)
        b.word('UNISYS',.814,.207,.22,.11,'serif',IVORY,stretch=True)
        geo(b,.704,.621,.256,.215,navy)
        if not early:
            bp(b,.798,.368,.096,.104)
            tdk(b,.653,.891,.132,.068)
        lamborghini_chrysler(b,.397,.876,.239,.131)
    elif p=='cockpit':
        b.clear(navy)
        b.path([(.008,.015),(.976,.008),(1,.112),(.683,.178),(.174,.149)],yellow)
        toshiba(b,.41,.46,.437,.141,IVORY)
        b.word('E. BERNARD',.323,.286,.217,.048,'bold',IVORY)
        flag(b,.173,.284,.054,.062,[BLUE,IVORY,red])
    elif p=='tub':
        b.clear(navy)
        if early:
            b.word('ADIA',.117,.59,.19,.15,'fast',yellow,stretch=True)
            b.word('interim',.116,.765,.137,.071,'italic',yellow)
        else:
            for k,sub in enumerate(('O.Z.', 'brembo','CHAMPION','KONI','ADIA','BBS')):
                b.word(sub,.027+.036*k,.644,.089,.059,'bold',IVORY,
                       angle=-58,stretch=True)
        b.path([(.577,0),(1,0),(1,.89),(.809,.681),(.621,.286)],green)
        pin(b,[(.563,.009),(.599,.277),(.782,.706),(.985,.947)],yellow,.026)
    elif p=='nose':
        b.clear(navy)
        b.path([(0,.025),(1,.026),(.979,.146),(.844,.337),
                (.503,.614),(.174,.344),(.029,.151)],yellow)
        if early:
            b.path([(.062,.711),(.506,.682),(.938,.718),(.676,.98),(.311,.981)],green)
            number(b,d.number,.499,.685,.704,.097,digits,'fast',IVORY,6)
            bp(b,.501,.827,.42,.089)
        else:
            b.path([(.056,.496),(.946,.498),(.693,.852),(.511,.977),
                    (.314,.864)],yellow)
            b.path([(.124,.522),(.88,.52),(.719,.812),(.494,.93),(.34,.826)],green)
            bp(b,.493,.627,.496,.098)
            toshiba(b,.498,.079,.589,.041,navy)
        geo(b,.5,.283,.508,.334,navy,True)
    elif p=='frontEnd':
        b.clear(navy)
        gy(b,.359,.716,.514,.14,IVORY)
        b.path([(.721,.716),(.953,.854),(.695,.873)],red)
    elif p=='frontWing':
        b.clear(coal)
        if early:
            number(b,d.number,.222,.474,.246,.338,digits,'black')
        else:
            b.rect(.094,.658,.246,.931,red)
    elif p=='frontFlap':
        b.clear(red if early else yellow)
        b.rect(.018,.049,.204,.957,red)
        return True
    elif p=='rearEnd':
        b.clear(navy)
        b.rect(0,.044,.982,.132,red)
        b.word('UNISYS',.508,.089,.53,.056,'serif',IVORY)
        if early:
            b.word('VIEL',.495,.396,.668,.191,'regular',IVORY,stretch=True)
            b.word('& CIE',.508,.522,.486,.053,'bold',IVORY)
        else:
            b.word('STAFFI',.498,.391,.659,.102,'bold',IVORY,stretch=True)
        number(b,d.number,.437,.671,.422,.212,digits,'narrow')
    elif p in ('flap','flapRear'):
        b.clear(yellow if early else navy)
        if early:
            for x in (.287,.719):
                geo(b,x,.494,.315,.672,navy)
        else:
            toshiba(b,.479,.457,.744,.582,IVORY)
            b.path([(.777,.877),(.939,.13),(1,.13),(1,1),(.706,1)],red)
    elif p=='rearWing':
        b.clear(yellow if early else navy)


def lotus102(b,p,d,c):
    yellow,navy,white,coal=d.art['colors']
    if p=='pod':
        b.clear(yellow)
        pin(b,[(.121,.897),(.369,.844),(.699,.878),(.942,.829)],'#D09E2A',.014)
    elif p=='cover':
        b.clear(yellow)
        camel_type(b,.633,.461,.576,.223,navy)
        camel(b,.636,.713,.152,.173,navy)
        b.rect(.508,.817,.795,.829,navy)
        gy(b,.31,.681,.191,.057,navy)
        lamborghini_chrysler(b,.328,.849,.203,.127,navy)
        breaker(b,.897,.226,.069,.149)
    elif p=='cockpit':
        b.clear(yellow)
        b.word('D. WARWICK',.277,.396,.246,.048,'regular',coal)
        united_britain(b,.102,.396,.084,.093)
        b.oval(.29,.531,.04,.053,RED)
        b.word('E',.292,.531,.044,.062,'black',white)
    elif p=='tub':
        b.clear(yellow)
        for k,term in enumerate(('O.Z.', 'BREMBO','CHAMPION','KONI','KYB','LOCTITE')):
            b.word(term,.074+.036*k,.722,.096,.045,'black',navy,angle=-56,stretch=True)
        b.rect(.01,.552,.046,.83,navy)
        pin(b,[(.289,.412),(.223,.848)],navy,.018)
        pin(b,[(.329,.427),(.256,.862)],navy,.021)
    elif p=='nose':
        b.clear(yellow)
        camel_type(b,.502,.123,.949,.106,navy)
        camel(b,.501,.259,.494,.112,navy)
        b.rect(.263,.339,.735,.344,navy)
        number(b,d.number,.501,.608,.787,.131,navy,'bold')
        gy(b,.501,.739,.661,.026,navy)
        b.word('Lamborghini',.497,.833,.553,.036,'italic',navy)
        lotus_disc(b,.501,.913,.235,.048)
    elif p=='frontEnd':
        b.clear(yellow)
        camel_type(b,.392,.659,.713,.268,navy)
    elif p in ('frontWing','frontFlap'):
        b.clear(yellow)
        if p=='frontFlap':
            return True
    elif p=='rearEnd':
        b.clear(yellow)
        b.path([(0,.004),(.574,0),(.239,.124),(.262,.419),(0,.788)],coal)
        gy(b,.603,.333,.673,.068,navy)
        number(b,d.number,.521,.542,.489,.216,navy,'bold')
    elif p in ('flap','flapRear'):
        b.clear(yellow)
        camel_type(b,.494,.506,.841,.789,navy)
    elif p=='rearWing':
        b.clear(yellow)
        camel(b,.497,.455,.196,.544,navy)
        b.rect(.337,.815,.663,.848,navy)


def mp45b(b,p,d,c):
    # Senna en la primera mitad de temporada. Los rectángulos negros están
    # dentro de los recortes de los pontones. La punta conserva fondo blanco.
    white,red,gold,coal=d.art['colors']
    if p=='pod':
        b.clear(white)
        b.path([(0,0),(.494,0),(.454,.817),(.77,.876),(.873,.97),(0,1)],red)
        b.path([(0,.939),(.439,.923),(.815,.944),(1,.94),(1,1),(0,1)],coal)
        shell(b,.862,.358,.102,.291)
        b.word('Shell',.857,.697,.187,.246,'black',coal,stretch=True)
    elif p=='sill':
        b.clear(white)
        shell(b,.523,.317,.567,.288)
        b.word('Shell',.502,.698,.844,.224,'black',coal,stretch=True)
    elif p=='deck':
        b.clear(white)
        b.path([(0,0),(.344,0),(.311,.557),(.264,.982),(0,1)],red)
        b.word('Courtaulds',.916,.339,.151,.078,'bold',coal,angle=19)
    elif p=='cover':
        b.clear(white)
        b.path([(0,0),(.128,0),(.153,.68),(.266,.818),(.351,.94),(.01,.972)],red)
        b.word('Marlboro',.642,.46,.559,.247,'serif',coal,stretch=True)
        b.word('BOSS',.849,.192,.128,.071,'serif',coal,stretch=True)
        b.word('HUGO BOSS',.849,.256,.106,.023,'regular',coal,stretch=True)
        b.word('P O W E R E D   B Y',.684,.66,.251,.023,'bold',coal,stretch=True)
        b.word('HONDA',.68,.741,.339,.11,'serif',coal,stretch=True)
        honda(b,.443,.723,.093,.122,coal)
    elif p=='cockpit':
        b.clear(white)
        b.path([(.744,0),(1,0),(1,.592),(.798,.497)],red)
        marlboro(b,.412,.493,.692,.187,coal,red)
        b.word('Ayrton Senna',.21,.321,.176,.041,'italic',coal)
        flag(b,.071,.326,.047,.061,['#198244',gold,BLUE],False)
        b.path([(0,.69),(.751,.663),(1,.571),(1,1),(0,1)],coal)
    elif p=='tub':
        b.clear(white)
        b.path([(0,0),(.487,0),(.321,.362),(.117,.527),(0,.621)],red)
        b.path([(0,.579),(.359,.509),(.721,.807),(.867,1),(0,1)],coal)
        pin(b,[(.013,.775),(.344,.721),(.523,.803)],'#2B2C32',.009)
    elif p=='nose':
        b.clear(white)
        b.path([(0,0),(1,0),(1,.526),(.5,.253),(0,.526)],red)
        b.path([(.087,0),(.921,0),(.819,.127),(.492,.165),(.184,.121)],coal)
        b.word('TAG Heuer',.498,.067,.466,.044,'serif',white,stretch=True)
        b.word('Marlboro',.498,.421,.908,.067,'serif',coal,stretch=True)
        honda(b,.501,.539,.478,.094,coal)
        b.word('HONDA',.499,.611,.556,.036,'serif',coal,stretch=True)
        number(b,d.number,.496,.719,.745,.118,red,'fast',coal,4)
        shell(b,.497,.837,.453,.076)
        gy(b,.497,.899,.444,.016,coal)
        b.word('BOSS',.501,.934,.326,.016,'serif',coal,stretch=True)
        b.word('McLaren',.502,.957,.204,.009,'fast',coal,stretch=True)
    elif p=='frontWing':
        b.clear(white)
        pin(b,[(.023,.678),(.981,.678)],'#E4E5DF',.048)
    elif p=='frontFlap':
        b.clear(white)
        b.word('Shell',.508,.481,.711,.451,'black',coal,stretch=True)
        return True
    elif p=='frontEnd':
        b.clear(white)
        gy(b,.394,.687,.681,.18,coal)
    elif p=='rearEnd':
        b.clear(red)
        b.path([(0,0),(.319,0),(.274,.268),(0,.26)],coal)
        mclaren_crest(b,.623,.251,.337,.261)
        b.word('COURTAULDS',.519,.629,.627,.051,'bold',white,stretch=True)
    elif p in ('flap','flapRear'):
        b.clear(red)
        chevrons(b,.496,.439,.992,.729,coal,red)
    elif p in ('rearWing','rearLogo'):
        b.clear(red if p=='rearWing' else coal)


def minardi90(b,p,d,c):
    # Martini con Pirelli. Doble diagonal en la tapa del motor que enlaza
    # con SCM. La delantera llega unos centímetros más atrás en el M190.
    early=d.id.endswith('189')
    yellow,navy,white,coal=d.art['colors']
    green='#28944F'
    shift=.032 if early else 0
    if p=='pod':
        b.clear(yellow)
        b.path([(.414+shift,0),(.816+shift,0),(.68+shift,1),(.263+shift,1)],navy)
        b.path([(.814+shift,0),(1,0),(1,1),(.678+shift,1)],white)
        scm(b,.535+shift,.465,.312,.512,white)
        b.word('Woodworking Machinery',.53+shift,.782,.236,.057,'regular',white,stretch=True)
        b.word('PENTAX',.258,.487,.139,.104,'serif',coal,stretch=True)
        b.word('Resta',.256,.727,.153,.151,'italic',coal,stretch=True)
        b.word('BORMIG',.339,.267,.098,.067,'bold',navy)
        scaini(b,.853+shift,.471,.152,.218,navy)
    elif p=='deck':
        b.clear(navy)
        b.path([(.01,0),(.247,0),(.291,.441),(.414+shift,1),(0,1)],yellow)
        b.path([(.666,0),(.814+shift,1),(1,1),(1,0)],white)
        b.word('RYAL',.922,.671,.123,.052,'regular',navy)
    elif p=='cover':
        b.clear(navy)
        b.path([(0,0),(.203,0),(.297,.574),(.412+shift,1),(0,1)],yellow)
        b.path([(.685,0),(1,0),(1,1),(.607+shift,1),(.732,.517)],white)
        b.path([(.683,0),(.762,.357),(.733,.521),(.614+shift,1),
                (.569+shift,1),(.652,.509)],'#2B3547')
        kidland(b,.844,.507,.206,.136,navy)
        if not early:
            b.word('P. MARTINI',.867,.699,.118,.036,'italic',navy)
            flag(b,.941,.703,.023,.043,[green,white,RED])
        breaker(b,.935,.326,.047,.097)
    elif p=='cockpit':
        b.clear(white)
        b.path([(.794,0),(1,0),(1,.671),(.943,.517)],yellow)
        b.word('TAVOLA',.487,.526,.379,.079,'regular',coal)
        b.word('P. MARTINI',.231,.348,.168,.042,'bold',navy)
    elif p=='tub':
        b.clear(yellow)
        b.path([(0,0),(.047,.031),(.249,.986),(0,1)],white)
        b.word('NACCHI',.076,.603,.092,.057,'regular',navy)
        b.word('Malizia',.091,.769,.131,.079,'italic',RED)
        b.oval(.721,.766,.043,.088,white)
        b.word('Lpr',.724,.772,.071,.061,'serif',coal)
    elif p=='nose':
        b.clear(yellow)
        agip(b,.501,.124,.456,.101)
        scm(b,.5,.304,.749,.092,navy,True)
        b.word('S I M O D',.498,.391,.747,.057,'fast',navy,stretch=True)
        number(b,d.number,.499,.543,.72,.126,coal,'bold')
        marelli(b,.497,.714,.604,.095,navy,False)
        b.word('WEBER',.498,.799,.43,.037,'bold',navy,stretch=True)
        minardi_badge(b,.498,.893,.236,.042)
    elif p=='frontEnd':
        b.clear(navy if early else yellow)
        b.path([(0,.646),(.781,.869),(.968,.9),(1,1),(0,1)],navy)
    elif p=='frontWing':
        b.clear(yellow)
        pirelli(b,.473,.777,.61,.161,navy)
        b.rect(.001,.593,.079,.987,green)
    elif p=='frontFlap':
        b.clear(yellow)
        if early:
            b.rect(.001,.116,.079,.972,green)
        return True
    elif p=='rearEnd':
        b.clear(navy)
        b.rect(.071,.064,.238,.208,'#B42333')
        b.rect(.057,.248,.251,.446,'#3A749F')
        b.word('TEKO',.157,.298,.157,.046,'bold',white)
        b.word('TELECOM',.164,.387,.167,.043,'narrow',navy,stretch=True)
        simod(b,.617,.171,.666,.138,yellow)
        b.rect(.267,.266,.962,.286,yellow)
        b.rect(.267,.413,.964,.436,yellow)
        pirelli(b,.62,.354,.631,.079,white)
        b.word('MORSE',.601,.496,.341,.065,'narrow','#78A3C1',stretch=True)
        number(b,d.number,.482,.68,.432,.191,yellow,'narrow')
    elif p in ('flap','flapRear','rearWing'):
        b.clear(yellow)
        for x in (.035,.961):
            b.rect(x-.022,.04,x+.034,.92,green)
        if p!='rearWing':
            scm(b,.494,.501,.83,.651,navy,True)


def onyx90(b,p,d,c):
    # Versión de entrenamientos de Lehto (Jerez) y ORE-1B de Foitek
    # (Hungría). No transferir al segundo los logotipos del antiguo dueño.
    monte=d.id.endswith('1b')
    blue,white,trim,coal=d.art['colors']
    edge='#65AF51' if monte else '#464473'
    if p in ('pod','deck'):
        b.clear(blue)
        if p=='deck':
            b.path([(.27,.183),(.63,.243),(.882,.417),(.917,.481),
                    (.627,.349),(.25,.251)],'#2A448B')
    elif p=='cover':
        b.clear(blue)
        b.path([(0,.396),(.547,.212),(.679,.261),(.992,.274),(.996,.519),
                (.612,.486),(.319,.446)],white)
        marlboro(b,.733,.365,.382,.154,coal,RED)
        b.word('G. FOITEK' if monte else 'J.J. LEHTO',.815,.188,.181,.039,'bold',white)
        if monte:
            pin(b,[(.261,.501),(.819,.543),(.993,.551)],trim,.012)
        else:
            moneytron(b,.565,.682,.568,.169,white)
            pin(b,[(.281,.794),(.601,.808),(.874,.808)],trim,.013)
    elif p=='cockpit':
        b.clear(blue)
        if monte:
            montemuseum(b,.455,.493,.827,.358,white)
        else:
            b.path([(.572,0),(1,0),(1,.206),(.794,.112)],trim)
    elif p=='tub':
        b.clear(blue)
        if monte:
            pin(b,[(0,.012),(.253,.063),(.643,.144),(.821,.174)],trim,.017)
        b.path([(0,.823),(.367,.782),(.563,.938),(.653,1),(0,1)],'#192A62')
    elif p=='nose':
        b.clear(blue)
        b.path([(.011,.026),(.989,.026),(.954,.387),(.923,.731),
                (.078,.731),(.047,.416)],trim)
        b.path([(.067,.029),(.932,.029),(.859,.707),(.143,.707)],edge)
        b.path([(.091,.027),(.907,.027),(.82,.687),(.18,.687)],white)
        red_peak(b,.497,.082,.611,.048,RED)
        b.word('Marlboro',.497,.128,.666,.043,'serif',coal,stretch=True)
        if not monte:
            b.word('MONEYTRON',.497,.42,2.617,.089,'serif',blue,angle=90,stretch=True)
            b.rect(.771,.172,.784,.654,'#D65791')
        gy(b,.499,.752,.634,.026,white)
        number(b,d.number,.497,.845,.821,.119,white,'serif')
        b.word('ONYX',.499,.934,.388,.022,'fast',white,stretch=True)
    elif p=='frontEnd':
        b.clear(blue)
        if monte:
            b.path([(.891,.879),(.988,.866),(.981,.954),(.916,.967)],RED)
    elif p=='frontWing':
        b.clear(blue)
        b.rect(.002,.059,.986,.489,trim)
        b.rect(.002,.487,.981,.585,edge)
        if monte:
            b.rect(.001,.686,.114,.968,RED)
    elif p=='frontFlap':
        b.clear(trim)
        b.rect(.037,.753,.931,.916,edge)
        return True
    elif p=='rearEnd':
        b.clear(blue)
        gy(b,.492,.159,.759,.057,white)
        if monte:
            montemuseum(b,.503,.325,.801,.173,white)
        number(b,d.number,.422,.565,.571,.224,white,'serif')
    elif p in ('flap','flapRear'):
        b.clear(blue)
        if monte:
            monteverdi(b,.5,.376,.867,.496,white)
        else:
            moneytron(b,.496,.381,.903,.531,white)
        b.rect(.016,.732,.982,.981,trim)
    elif p=='rearWing':
        b.clear(blue)
        b.rect(0,.14,1,.29,trim)


def osella90(b,p,d,c):
    # Grouillard. El primer carenado lleva I.M.I., el de Budapest Arpo y
    # otra lista de proveedores en la franja oscura al pie del pontón.
    early=d.id.endswith('1m')
    first,navy,third,coal=d.art['colors']
    orange,red=(third,first) if early else (first,third)
    gold='#F5B628'
    if p=='pod':
        b.clear(orange)
        b.rect(0,.801,1,1,coal)
        if early:
            b.word('I.M.I.',.462,.458,.271,.266,'black',coal,stretch=True)
            scaini(b,.903,.211,.151,.093,navy)
        else:
            b.word('arpo',.341,.502,.251,.211,'round',IVORY,stretch=True)
            b.word('MACCHINE UTENSILI',.346,.692,.229,.054,'bold',IVORY)
        for k,sub in enumerate(('I.M.I.','O.Z.', 'TEKNO', 'IMES', 'brembo')):
            b.word(sub,.327+k*.134,.893,.108,.073,'bold',IVORY,stretch=True)
    elif p=='deck':
        b.clear(orange)
        b.path([(0,0),(.677,0),(.991,.17),(.983,.592),(.714,.42),
                (.276,.291),(.02,.163)],navy)
        scaini(b,.91,.688,.154,.173,navy)
    elif p=='cover':
        b.clear(red)
        b.path([(0,.463),(.336,.554),(.784,.534),(1,.496),
                (1,.955),(.337,.947),(.106,.862),(0,.816)],navy)
        pin(b,[(.192,.562),(.425,.565),(.699,.555),(.998,.52)],IVORY,.012)
        pin(b,[(.144,.876),(.561,.948),(.928,.958),(.996,.978)],IVORY,.009)
        q=Patch(b,.821,.217,.279,.129)
        q.rect(0,0,1,1,IVORY)
        sirena(b,.822,.217,.293,.123)
        spal(b,.785,.422,.346,.143,red)
        b.word('FONDMETAL',.618,.719,.626,.219,'black',IVORY,stretch=True)
        b.oval(.287,.708,.026,.037,red)
    elif p=='cockpit':
        b.clear(navy)
        b.path([(0,.226),(.223,.337),(.613,.363),(.792,.297),
                (1,.178),(1,0),(0,0)],red)
        b.word('FONDMETAL',.344,.486,.418,.078,'bold',IVORY,stretch=True)
        b.word('O. GROUILLARD',.266,.329,.218,.048,'bold',IVORY)
    elif p=='tub':
        b.clear(navy)
        b.path([(0,.471),(.298,.529),(.576,.666),(.949,.756),
                (1,.733),(1,1),(0,1)],orange)
        pin(b,[(0,.47),(.244,.501),(.588,.658),(.962,.731)],IVORY,.008)
        b.rect(.002,.896,.423,.986,coal)
        b.word('CA.L.CE.',.099,.943,.088,.061,'regular',IVORY)
        b.word('brembo',.196,.943,.082,.063,'regular',IVORY)
    elif p=='nose':
        b.clear(navy)
        b.path([(0,0),(1,0),(1,.206),(.748,.144),(.442,.127),(.196,.146),(0,.212)],red)
        b.path([(0,.636),(.271,.681),(.492,.806),(.794,.683),(1,.617),(1,1),(0,1)],orange)
        pin(b,[(.009,.633),(.252,.673),(.497,.775),(.792,.663),(.997,.62)],IVORY,.007)
        if early:
            b.path([(.086,.181),(.25,.135),(.5,.126),(.742,.147),
                    (.906,.181),(.867,.248),(.501,.377),(.124,.248)],IVORY)
            b.word('O S E L L A',.499,.217,.676,.059,'bold',navy,stretch=True)
        else:
            b.word('FONDMETAL',.499,.241,.791,.049,'bold',IVORY)
            q=Patch(b,.498,.355,.642,.069)
            q.rect(0,0,1,1,IVORY)
            sirena(b,.497,.353,.651,.058)
        agip(b,.5,.477,.548,.101)
        b.word('OSELLA',.499,.616,.522,.031,'bold',IVORY)
        number(b,d.number,.499,.824,.733,.119,IVORY,'narrow')
    elif p=='frontEnd':
        b.clear(coal)
        box(b,'IMES',.403,.679,.604,.293,IVORY,navy,'bold')
    elif p=='frontWing':
        b.clear(coal)
        b.word('IMES',.748,.626,.341,.118,'bold',IVORY)
    elif p=='frontFlap':
        b.clear(coal)
        pirelli(b,.456,.497,.611,.437)
        return True
    elif p=='rearEnd':
        b.clear(coal)
        tardito(b,.477,.155,.922,.133,IVORY)
        rosa(b,.46,.294,.614,.11,red)
        b.word('TECNICA',.349,.402,.484,.063,'regular',IVORY)
        b.word('Z',.336,.556,.335,.203,'bold',IVORY)
        b.rect(.527,.358,.891,.401,gold)
        number(b,d.number,.656,.625,.401,.233,IVORY,'narrow')
    elif p in ('flap','flapRear'):
        b.clear(coal)
        b.word('FONDMETAL',.497,.492,.933,.524,'black',IVORY,stretch=True)


def tyrrell90(b,p,d,c):
    # Nakajima en el 018 y el 019. El ala invertida del segundo necesita
    # la prolongación inferior blanca de la cuña para no teñir el vértice.
    high=d.id.endswith('19')
    white,navy,red,coal=d.art['colors']
    if p=='pod':
        b.clear(white)
        b.rect(.037,.013,.999,.077,navy)
        b.rect(.004,.917,.991,.993,coal)
        number(b,d.number,.831,.501,.211,.449,navy,'bold')
    elif p=='deck':
        b.clear(navy)
        b.path([(.008,.223),(.269,.618),(.467,.747),
                (.288,.455),(.121,.313)],'#1C3C6C')
    elif p=='cover':
        b.clear(white)
        b.path([(0,.52),(.257,.564),(.597,.592),(.798,.598),
                (1,.622),(1,1),(0,1)],navy)
        b.path([(0,0),(1,0),(1,.229),(.683,.201),(.513,.105)],navy)
        b.word('PIAA',.817,.123,.23,.112,'black',white,stretch=True)
        breaker(b,.925,.333,.04,.113)
        b.word('S. NAKAJIMA',.785,.268,.194,.036,'regular',navy)
    elif p=='cockpit':
        b.clear(navy)
        b.word('EPSON',.493,.522,.73,.265,'bold',white,stretch=True)
        b.rect(0,.734,1,.998,white)
    elif p=='tub':
        b.clear(white)
        b.path([(0,0),(1,0),(1,.656),(.842,.519),(.557,.47),(.274,.327),(0,.324)],navy)
        mclaren_like=Patch(b,.119,.639,.069,.244)
        mclaren_like.path([(.059,.234),(.412,.618),(.913,.076),(.696,.009),
                           (.353,.32),(.171,.086)],coal)
        mclaren_like.path([(.289,.832),(.937,.859),(.688,.67),(.359,.697)],navy)
        b.word('Tyrrell',.118,.797,.067,.037,'italic',coal)
    elif p=='nose':
        b.clear(navy)
        b.path([(.021,0),(.97,0),(.904,.194),(.499,.279),(.104,.19)],white)
        nippon_shinpan(b,.499,.101,.529,.116,red)
        b.word('EPSON',.497,.456,.929,.076,'bold',white,stretch=True)
        number(b,d.number,.499,.58,.823,.104,white,'bold')
        b.word('PIAA',.502,.726,.591,.049,'black',white,stretch=True)
        b.word('AUTO',.497,.856,.333,.019,'regular',white,stretch=True)
        b.word('PALACE',.497,.884,.433,.021,'regular',white,stretch=True)
        b.word('Tyrrell',.498,.944,.302,.026,'italic',white)
    elif p=='frontEnd':
        b.clear(white)
        essilor(b,.438,.712,.762,.268,navy)
        if high:
            pin(b,[(.023,.902),(.851,.904)],navy,.009)
    elif p in ('frontWing','frontFlap'):
        b.clear(white)
        if p=='frontFlap':
            return True
    elif p=='rearEnd':
        b.clear(navy)
        nippon_shinpan(b,.399,.348,.644,.484,red)
    elif p in ('flap','flapRear','rearWing'):
        b.clear(white if p!='rearWing' else navy)


def fw13b(b,p,d,c):
    # Boutsen en Hungría. El rojo de Canon ocupa la cara blanca. La hoja
    # canadiense queda aislada debajo de Barclay y por delante de Labatt's.
    white,yellow,blue,coal=d.art['colors']
    cream='#F2EBD4'
    if p=='pod':
        b.clear(white)
        b.path([(.682,.003),(.754,.078),(.751,.267),(.746,.8),
                (.689,.968),(1,1),(1,0)],blue)
        canon(b,.466,.507,.439,.357)
        labatt(b,.859,.5,.221,.516)
        b.rect(.337,.936,.975,1,coal)
    elif p=='deck':
        b.clear(white)
        canon(b,.893,.599,.167,.089)
        b.word('RENAULT',.891,.477,.164,.042,'serif',blue,stretch=True)
    elif p=='cover':
        b.clear(yellow)
        b.path([(0,.413),(.331,.451),(.594,.526),(1,.588),(1,1),(0,1)],blue)
        b.word('RENAULT',.494,.767,.398,.157,'serif',white,stretch=True)
        elf(b,.836,.769,.203,.216,white)
        ici(b,.788,.241,.166,.208)
        b.word('Tactel',.787,.443,.212,.08,'regular',blue,stretch=True)
        gy(b,.431,.394,.174,.039,blue)
        breaker(b,.939,.312,.034,.079)
    elif p=='cockpit':
        b.clear(blue)
        b.path([(0,.197),(.166,.231),(.504,.237),(.476,.573),
                (.614,.598),(1,.358),(1,0),(0,0)],yellow)
        b.word('T. BOUTSEN',.32,.366,.214,.051,'regular',white)
        flag(b,.173,.364,.041,.067,[coal,yellow,RED])
    elif p=='tub':
        b.clear(blue)
        b.path([(0,0),(.526,0),(.314,.289),(0,.144)],yellow)
        box(b,'BARCLAY',.127,.328,.221,.227,cream,'#482733','serif',.034)
        maple(b,.074,.713,.074,.183,'#BB212B',white)
    elif p=='nose':
        b.clear(blue)
        b.path([(0,0),(1,0),(1,.228),(.91,.303),(.662,.361),
                (.498,.383),(.303,.36),(.082,.295),(0,.225)],yellow)
        ici(b,.5,.127,.601,.116)
        b.word('World',.496,.254,.573,.043,'fast',blue,stretch=True)
        b.word('Class',.498,.307,.522,.041,'fast',blue,stretch=True)
        b.word('RENAULT',.498,.461,.816,.046,'serif',white,stretch=True)
        elf(b,.499,.558,.717,.088,white)
        b.word("Labatt's",.502,.682,.78,.062,'serif',white,stretch=True)
        number(b,d.number,.501,.795,.951,.136,white,'bold')
        marelli(b,.501,.926,.524,.048,white,False)
    elif p=='frontWing':
        b.clear(coal)
        b.rect(.022,.61,.983,.976,white)
        canon(b,.487,.787,.677,.284)
    elif p=='frontFlap':
        b.clear(coal)
        gy(b,.501,.471,.648,.347,white)
        return True
    elif p=='frontEnd':
        b.clear(yellow)
        b.word('Tactel',.391,.663,.594,.297,'regular',coal,stretch=True)
    elif p=='rearEnd':
        b.clear(blue)
        labatt(b,.476,.309,.809,.403,white)
        number(b,d.number,.461,.664,.654,.24,white,'bold')
    elif p in ('flap','flapRear','rearWing'):
        b.clear(coal)
        if p!='rearWing':
            b.rect(.004,.051,.994,.949,white)
            canon(b,.5,.489,.824,.661)


HANDLERS = {
    '1990-osella-fa1m': osella90,
    '1990-osella-fa1me': osella90,
    '1990-tyrrell-018': tyrrell90,
    '1990-tyrrell-019': tyrrell90,
    '1990-williams-fw13b': fw13b,
    '1990-minardi-m189': minardi90,
    '1990-minardi-m190': minardi90,
    '1990-onyx-ore-1': onyx90,
    '1990-onyx-ore-1b': onyx90,
    '1990-lola-lc89b': larrousse90,
    '1990-lola-lc90': larrousse90,
    '1990-lotus-102': lotus102,
    '1990-mclaren-mp4-5b': mp45b,
    '1990-ferrari-641': f641,
    '1990-leyton-house-cg901': cg901,
    '1990-life-l190': life,
    '1990-ligier-js33b': js33b,
    '1990-coloni-c3b': coloni90,
    '1990-coloni-c3c': coloni90,
    '1990-dallara-f190': f190,
    '1990-eurobrun-er189b': er189b,
    '1990-benetton-b189b': b189b,
    '1990-brabham-bt58': brabham90,
    '1990-brabham-bt59': brabham90,
    '1990-ags-jh24': ags90,
    '1990-ags-jh25': ags90,
    '1990-arrows-a11': arrows90,
    '1990-arrows-a11b': arrows90,
}
