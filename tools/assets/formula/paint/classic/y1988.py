"""Campeonato de 1988, turbo y atmosférico. Una decoración por chasis.

Las notas y las vistas de cada variante se conservan en research/classic/1988.json.
El JH23 conserva el arco descubierto de 1988, anterior al carenado del JH23B.
"""
from livery import pin, ribbon
from paint.classic.marks import (paint_season, IVORY, INK, BLUE, RED, Patch, flag,
                                 box, oval, number, ford, mobil, gy, camel,
                                 camel_type, agip, star, breaker, red_peak, marlboro,
                                 bp, ferrari_shield, fiat, digital, loto, dancer,
                                 gitanes, honda, diesel, leyton, amk, cimarron,
                                 ansa, lois, minardi_badge, fondmetal, stievani,
                                 north_pole, tamoil, rial, ici, canon, barclay,
                                 tricotex, data_general, castrol, west)


def draw(b, part, d, c, labels, alternate):
    return paint_season(HANDLERS,b,part,d,c)


def megatron(b,x,y,w,h,ink):
    p=Patch(b,x,y,w,h)
    for i in range(5):
        a=.018*i
        p.path([(a,.94),(a+.069,.122)],ink,.044)
    p.type('Megatron',.567,.532,.856,.945,'italic',ink)


def camozzi(b,x,y,w,h,ink):
    p=Patch(b,x,y,w,h)
    p.oval(.351,.223,.181,.212,ink)
    p.oval(.351,.223,.089,.111,IVORY)
    p.path([(.379,.129),(.673,.129),(.836,.382),(.605,.382)],ink)
    p.oval(.694,.52,.094,.116,ink)
    p.type('CAMOZZI',.5,.833,1,.307,'black',ink)


def a10b(b,p,d,c):
    # Warwick, Hungaroring. El filete se separa de la banda de morro al
    # pasar bajo la suspensión y sigue por detrás del rótulo financiero.
    ivory,claret,red,black=d.art['colors']
    if p=='pod':
        b.clear(ivory)
        b.path([(0,.17),(.291,.19),(.479,.186),(.76,.148),(1,.156),(1,.956),
                (.284,.955),(.212,.859),(0,.741)],claret)
        ribbon(b,lambda x: .797-.191*max(0,1-x/.349)**2,0,.026,ivory)
        b.rect(.561,.139,.907,.943,ivory)
        b.word('USF&G',.732,.484,.319,.605,'narrow',claret,stretch=True)
        b.word('FINANCIAL SERVICES',.733,.86,.302,.111,'bold',black,stretch=True)
        b.rect(.922,.799,1,.823,ivory)
    elif p=='deck':
        b.clear(ivory)
        b.word('KEPNER',.915,.585,.114,.081,'fast',INK,stretch=True)
        b.word('TREGOE',.915,.685,.114,.081,'fast',INK,stretch=True)
    elif p=='cover':
        megatron(b,.37,.548,.181,.164,claret)
    elif p=='cockpit':
        b.rect(0,.965,1,1,claret)
        b.word('Derek Warwick',.325,.566,.329,.092,'bold',black)
        b.oval(.898,.484,.03,.096,red)
        b.oval(.898,.484,.02,.067,ivory)
    elif p=='tub':
        b.clear(ivory)
        b.path([(0,.312),(.402,.312),(.58,.334),(.952,.682),(1,.794),(1,1),(0,1)],claret)
        pin(b,[(0,.846),(.421,.871),(.604,.899),(.918,.959)],ivory,.015)
        b.word('3M',.097,.489,.071,.149,'black',ivory,stretch=True)
        b.word('BOSCH',.096,.738,.118,.098,'bold',ivory,stretch=True)
        oval(b,'LPR',.209,.562,.057,.146,ivory,claret)
        b.word('Wintershall',.752,.626,.148,.118,'bold',ivory)
        b.word('DAS ORIGINAL',.752,.753,.108,.075,'thin',ivory)
    elif p=='nose':
        b.word('USF&G',.498,.081,.847,.088,'narrow',claret,stretch=True)
        b.word('FINANCIAL SERVICES',.5,.143,.682,.019,'bold',black,stretch=True)
        megatron(b,.496,.561,.643,.045,claret)
        number(b,d.number,.499,.679,.338,.098,claret,'narrow')
        b.word('BOSCH',.501,.764,.478,.026,'bold',BLUE,stretch=True)
        camozzi(b,.502,.872,.458,.079,BLUE)
        b.path([(.34,.944),(.66,.944),(.5,.972)],BLUE)
        b.path([(.489,.944),(.511,.944),(.466,.964)],red)
    elif p=='frontEnd':
        b.clear(ivory)
        b.path([(.076,.224),(.126,.185),(.815,.74),(.916,.86),
                (.115,.803)],claret)
        pin(b,[(.114,.74),(.676,.794)],ivory,.013)
        b.word('17',.292,.642,.073,.105,'narrow',ivory)
    elif p=='rearEnd':
        b.clear(ivory)
        b.path([(.248,1),(1,.349),(1,1)],red)
        pin(b,[(.204,1),(.948,.338)],black,.012)
        b.word('CAMOZZI',.51,.522,1.311,.168,'black',black,angle=52,stretch=True)
        number(b,d.number,.199,.228,.298,.25,claret,'narrow')
    elif p=='rearWing':
        b.clear(ivory)
    elif p in ('flap','flapRear'):
        b.clear(ivory)
        b.word('USF&G',.5,.486,.618,.816,'narrow',claret,stretch=True)


def benetton_knot(b,x,y,w,h,ink):
    # Lazada central y dos bucles, dibujados en coordenadas de la pieza.
    p=Patch(b,x,y,w,h)
    background=b.sample(x,y)
    p.path([(.094,.968),(.411,.526),(.491,.473),(.889,.984),(.721,.97),
            (.481,.607),(.277,.961)],ink)
    p.oval(.5,.313,.318,.305,ink)
    p.oval(.5,.313,.163,.194,background)
    p.path([(.019,.762),(.094,.518),(.364,.4),(.517,.47),(.801,.516),
            (.966,.793),(.819,.706),(.517,.548),(.203,.648)],ink)


def sisley(b,x,y,w,h):
    p=Patch(b,x,y,w,h)
    shape=[(.114,.025),(.896,.025),(.872,.183),(.962,.509),(.903,.96),
           (.763,.92),(.5,.992),(.254,.92),(.111,.96),(.032,.509),(.131,.183)]
    p.path(shape,'#15233A')
    p.path(shape+shape[:1],IVORY,.053)
    p.type('S I S L E Y',.5,.485,.755,.466,'narrow',IVORY)


def b188(b,p,d,c):
    # Nannini en Hungría. El rojo atraviesa el pontón y la cubierta por
    # separado. El capó amarillo del DFR y los hombros dejan libre el arco.
    green,yellow,red,black=d.art['colors']
    blue=c['pod']
    if p=='pod':
        b.path([(.454,1),(.65,0),(1,0),(1,1)],red)
        b.word('RIELLO',.781,.387,.229,.291,'narrow',IVORY,stretch=True)
        b.word('b u r n e r s',.784,.65,.224,.139,'bold',IVORY,stretch=True)
        sisley(b,.386,.524,.227,.403)
    elif p=='deck':
        b.path([(.497,1),(.688,.054),(.69,0),(1,0),(1,1)],red)
        b.path([(.196,.001),(.573,.263),(.917,.111),(1,.236),(1,0)],yellow)
        b.word('SISLEY',.364,.764,.182,.123,'narrow',IVORY,stretch=True)
    elif p=='cover':
        b.clear(yellow)
        b.path([(0,0),(.128,0),(.265,.754),(.311,1),(0,1)],blue)
        ford(b,.786,.564,.224,.278)
        mobil(b,.49,.539,.27,.25,True)
        b.path([(.672,.908),(1,.869),(1,1),(.543,1)],red)
        pin(b,[(.212,.693),(.456,.733),(.893,.716)],'#E8A420',.011)
    elif p=='fin':
        b.clear(yellow)
        b.path([(.129,.002),(.51,.469),(.677,.853),(.749,1),(1,1),(1,0)],green)
        camel_type(b,.399,.724,.168,.104,BLUE)
        camel(b,.401,.85,.085,.138,BLUE)
        b.path([(.712,.433),(.829,.103),(.948,.433)],IVORY,.018)
        b.word('A',.831,.331,.077,.131,'serif',IVORY)
    elif p=='cockpit':
        b.path([(0,.78),(.568,1),(0,1)],red)
        b.word('benetton',.564,.58,.699,.273,'regular',IVORY,stretch=True)
    elif p=='tub':
        b.path([(0,.95),(.182,1),(0,1)],red)
        b.word('BASIC',.117,.618,.162,.109,'fast',IVORY)
        b.word('BENETTON SYSTEM',.118,.731,.167,.051,'condensed',IVORY)
        b.rect(.579,0,.671,1,red)
        b.oval(.619,.423,.033,.146,IVORY)
        b.oval(.619,.423,.027,.115,red)
        b.word('R',.619,.42,.033,.155,'black',IVORY)
        ford(b,.743,.272,.072,.15)
    elif p=='nose':
        benetton_knot(b,.502,.18,.766,.215,IVORY)
        b.rect(0,.579,1,.671,red)
        b.word('RIELLO',.506,.626,.772,.049,'narrow',IVORY,stretch=True)
        ford(b,.501,.746,.564,.064)
        number(b,d.number,.502,.866,.547,.126,IVORY,'narrow')
        b.oval(.5,.953,.064,.009,'#85C15D')
    elif p=='frontWing':
        b.clear(black)
        mobil(b,.497,.5,.807,.259,True,IVORY)
    elif p=='frontEnd':
        b.clear(yellow)
        b.word('GANCIA',.44,.649,.718,.308,'serif',black,angle=-6,stretch=True)
        pin(b,[(.062,.853),(.859,.882)],red,.027)
    elif p=='rearEnd':
        b.clear(black)
        gy(b,.486,.186,.827,.083,IVORY)
        number(b,d.number,.507,.439,.537,.266,IVORY,'narrow')
        b.oval(.476,.829,.119,.078,IVORY)
        b.oval(.476,.829,.091,.057,black)
    elif p in ('flap','flapRear'):
        b.clear(black)
        b.word('benetton',.5,.511,.887,.826,'regular',IVORY,stretch=True)


def himont(b,x,y,w,h,ink):
    p=Patch(b,x,y,w,h)
    p.oval(.5,.528,.49,.474,ink)
    # Agujas del emblema en abanico.
    for i in range(7):
        a=.5+.103*(i-3)
        p.path([(.5+.037*(i-3),.219),(a-.047,1.02),(a+.047,1.02)],'#F5D927')
    p.rect(.008,.921,.988,1.025,'#F5D927')


def moro(b,x,y,w,h):
    p=Patch(b,x,y,w,h)
    p.type('NUOVA',.236,.115,.459,.164,'bold',INK)
    p.type('M O R O',.5,.584,.964,.472,'black',BLUE)
    p.oval(.552,.329,.127,.267,INK)
    p.oval(.552,.328,.085,.179,IVORY)
    p.type('ATELIER',.508,.927,.581,.112,'regular',INK)


def fc188(b,p,d,c):
    # Dos dorsales 31. Los deflectores de los radiadores obligan a abrir
    # la composición en dos campos. Montecarlo al inicio, Monza al final.
    monza=d.id.endswith('188b')
    yellow,blue,black,_=d.art['colors']
    ink=black if monza else blue
    cyan='#347DA9'
    if p=='pod':
        b.word('HIMONT',.389,.569,.359,.308,'bold',ink,stretch=True)
        if monza:
            himont(b,.187,.565,.051,.157,cyan)
        b.rect(.938,.243,.997,.816,'#F3BC26')
        camel_type(b,.965,.443,.056,.139)
        camel(b,.965,.626,.039,.155)
    elif p=='cover':
        b.word('MAGNABOSCO',.495,.568,.369,.16,'condensed',ink,stretch=True)
        b.word('COSTRUZIONI MECCANICHE',.501,.709,.337,.057,'regular',black,stretch=True)
        b.oval(.284,.554,.014,.047,ink)
        b.oval(.284,.554,.006,.02,yellow)
        b.oval(.488,.305,.123,.082,black)
        b.rect(.376,.26,.609,.354,black)
    elif p=='deck':
        b.word('BEST',.957,.449,.076,.139,'black',INK)
        b.path([(.909,.549),(.99,.549),(.96,.612)],INK)
    elif p=='cockpit':
        b.word('Lpr',.217,.492,.129,.19,'serif',black,stretch=True)
        b.word('G. TARQUINI',.417,.528,.212,.077,'bold',black)
        flag(b,.578,.533,.072,.089,['#198441',IVORY,RED])
    elif p=='tub':
        b.word('COMP',.13,.436,.091,.069,'bold',black)
        b.word('SAICO',.117,.538,.121,.089,'fast','#BD3030',stretch=True)
        gy(b,.111,.705,.128,.081,ink)
        if monza:
            b.word('Lpr',.802,.61,.103,.188,'serif',black)
            b.word('FRENI E FRIZIONI',.806,.77,.15,.068,'narrow',black)
    elif p=='nose':
        himont(b,.499,.341,.762,.113,cyan)
        b.word('HIMONT',.5,.434,.73,.041,'bold',ink,stretch=True)
        b.word('Lpr',.5,.558,.471,.075,'serif',black,stretch=True)
        b.word('FRENI E FRIZIONI',.499,.61,.458,.018,'narrow',ink,stretch=True)
        number(b,d.number,.499,.739,.653,.103,ink,'black')
        if monza:
            b.word('COLONI',.5,.837,.466,.024,'fast',ink)
            b.oval(.5,.906,.144,.021,cyan)
            b.oval(.5,.906,.067,.009,yellow)
    elif p=='frontWing':
        if monza:
            b.clear(black)
            b.rect(.04,.18,.981,.936,yellow)
            b.path([(.58,.051),(1,.054),(1,.416)],black)
        else:
            moro(b,.508,.581,.569,.623)
    elif p=='frontFlap':
        if not monza:
            b.word('Lpr',.487,.493,.318,.476,'serif',ink)
        return True
    elif p=='frontEnd':
        if monza:
            b.clear(yellow)
        else:
            b.rect(.073,.264,.169,.557,'#AB2828')
            b.word('LPR',.121,.413,.085,.117,'bold',IVORY)
    elif p=='rearEnd':
        if monza:
            b.word('Lpr',.493,.158,.733,.219,'serif',black,stretch=True)
            agip(b,.464,.411,.379,.223)
        else:
            moro(b,.51,.214,.852,.226)
            b.rect(.109,.362,.297,.75,'#A42625')
            for i,ch in enumerate('F1'):
                b.word(ch,.202,.481+i*.146,.139,.118,'black',IVORY,stretch=True)
        number(b,d.number,.535 if not monza else .484,.655,.446,.264,ink,'narrow')
    elif p in ('flap','flapRear') and monza:
        b.word('HIMONT',.5,.484,.676,.682,'bold',ink,stretch=True)


def d3087(b,p,d,c):
    # Provisional de Brasil. Nada de marcas del F188 ni de cubremotor.
    white=c['second']
    if p=='nose':
        number(b,d.number,.503,.631,.679,.124,white,'fast')
        b.rect(.363,.738,.641,.746,white)
        b.rect(.409,.776,.593,.783,white)
    elif p=='cover':
        # El DFZ queda a la vista. Acabado negro del bloque y del cambio.
        b.rect(0,0,.756,1,'#202229')
    elif p=='frontEnd':
        # Placa de duraluminio sin pintar en Jacarepaguá.
        b.clear('#989593')
        for k in range(7):
            b.rect(.02,.847+.018*k,.988,.852+.018*k,'#817E7D')
    elif p=='rearEnd':
        number(b,d.number,.426,.448,.687,.268,white,'fast')
        b.oval(.414,.242,.067,.028,white)
        b.path([(.253,.203),(.382,.199),(.438,.221),(.362,.219)],white)
    elif p=='fin':
        b.word('A.Caffi',.722,.641,.388,.096,'bold',white,stretch=True)
        breaker(b,.726,.856,.227,.157)
    elif p=='cockpit':
        breaker(b,.121,.629,.037,.119)


def fineco(b,x,y,w,h):
    p=Patch(b,x,y,w,h)
    p.rect(.277,.06,.722,.587,IVORY)
    p.path([(.294,.536),(.294,.123),(.684,.123)],BLUE)
    p.path([(.385,.561),(.57,.276),(.703,.559)],RED)
    p.type('FIN-ECO',.499,.802,.996,.351,'bold',IVORY)


def f188(b,p,d,c):
    # Mónaco, distintivo en la mitad izquierda del ala en vez del morro.
    red,white,black,_=d.art['colors']
    if p=='pod':
        for k in range(5):
            pin(b,[(.334,.319+k*.061),(.395,.319+k*.061)],white,.019)
        b.word('DKC',.366,.712,.092,.125,'fast',white)
    elif p=='deck':
        b.path([(.267,.27),(.642,.345),(.805,.313),(.506,.316)],'#9F1920')
    elif p=='cover':
        b.path([(.319,.699),(1,.529),(1,.925)],white)
    elif p=='fin':
        b.word('NIKOLS',.664,.665,.382,.161,'thin',white,stretch=True)
        for k in range(6):
            pin(b,[(.349+k*.014,.563),(.413+k*.014,.759)],white,.012)
        b.word('SCUDERIA',.811,.384,.134,.057,'fast',white)
        b.word('ITALIA',.812,.451,.088,.054,'fast',white)
    elif p=='cockpit':
        b.path([(0,.461),(.674,.437),(.801,.382),(.904,.231),(.957,0),(1,0),
                (1,.68),(.916,.771),(.832,.783),(.589,.758),(0,.731)],white)
        marlboro(b,.552,.59,.614,.222)
        b.word('A.Caffi',.104,.282,.164,.115,'serif',white)
    elif p=='tub':
        b.path([(0,0),(.116,0),(.101,.078),(.053,.169),(0,.19)],white)
        fineco(b,.322,.538,.143,.205)
    elif p=='nose':
        b.rect(0,0,1,.118,white)
        red_peak(b,.499,.024,.588,.048)
        b.word('Marlboro',.497,.078,.764,.053,'serif',INK,stretch=True)
        fineco(b,.496,.378,.736,.126)
        b.word('LUCCHINI',.5,.648,.834,.053,'bold',white,stretch=True)
        b.rect(.154,.719,.846,.854,white)
        b.path([(.255,.766),(.44,.731),(.696,.765),(.441,.785)],RED)
        box(b,'DKC',.499,.829,.687,.051,BLUE,white,'fast')
        b.oval(.5,.906,.214,.027,white)
        b.oval(.5,.906,.191,.021,RED)
        b.rect(.329,.947,.67,.958,white)
    elif p=='frontWing':
        number(b,d.number,.539,.436,.38,.504,white,'fast')
        gy(b,.477,.924,.283,.075,white)
    elif p=='frontEnd':
        fineco(b,.272,.397,.144,.231)
        b.word('DKC',.26,.669,.211,.174,'fast',white,stretch=True)
    elif p=='rearEnd':
        number(b,d.number,.592,.497,.518,.207,white,'fast')
        fineco(b,.211,.377,.222,.134)
        b.word('DKC',.208,.506,.213,.066,'fast',white,stretch=True)
        gy(b,.185,.627,.26,.049,white)


def rhen(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.rect(0,0,1,1,IVORY)
    for i,letter in enumerate('rhen'):
        q.type(letter,.173+i*.208,.423,.204,.486,'regular',RED if i==2 else BLUE)
    q.type('ITALIANA',.687,.764,.446,.173,'bold',RED)
    for i in range(3):
        q.path([(.073+i*.139,.838),(.146+i*.139,.654),(.217+i*.139,.838)],
               RED if i==1 else BLUE,.064)


def er188(b,p,d,c):
    # Modena. El coche de Larrauri llevaba otro patrocinio, dorsales y
    # aletas. Las fotos del segundo sirven para perfilar el tren delantero.
    white,black,red,_=d.art['colors']
    if p=='pod':
        number(b,d.number,.592,.432,.151,.621,black,'narrow')
        rhen(b,.59,.854,.132,.141)
        for k in range(3):
            b.rect(.923,.314+.118*k,.997,.398+.118*k,red)
        pin(b,[(.174,.937),(.522,.937)],'#29282A',.012)
    elif p=='cover':
        for i in range(4):
            x=.223+i*.123
            b.rect(x,.026,x+.114,.239,black)
            b.rect(x+.006,.253,x+.113,.291,black)
        b.word('TOMMASINI',.471,.504,.523,.23,'condensed',black,stretch=True)
        b.word('BELLE CONFEZIONI',.461,.713,.221,.067,'bold',black,stretch=True)
        for i in range(2):
            b.oval(.324+.271*i,.715,.007,.018,red)
            b.oval(.337+.271*i,.715,.007,.018,red)
    elif p=='deck':
        b.clear(white)
    elif p=='cockpit':
        marlboro(b,.554,.488,.62,.282)
        b.word('Stefano',.127,.254,.166,.101,'elegant',black)
        b.word('MODENA',.127,.379,.166,.093,'bold',black)
    elif p=='tub':
        b.word('EURO BRUN',.078,.831,.127,.067,'narrow',black)
        b.word('RACING',.078,.905,.093,.069,'bold',red)
    elif p=='nose':
        number(b,d.number,.499,.741,.532,.114,black,'narrow')
        rhen(b,.5,.602,.512,.061)
        b.oval(.5,.906,.131,.011,black)
    elif p=='frontWing':
        b.clear(black)
        b.rect(.055,.421,.949,.857,white)
    elif p=='frontFlap':
        b.clear(black)
        gy(b,.515,.505,.707,.348,IVORY)
        return True
    elif p=='frontEnd':
        b.clear(black)
        b.word('GRAMM',.429,.681,.641,.352,'narrow',white,stretch=True)
        b.rect(.107,.883,.807,.918,white)
    elif p=='rearEnd':
        b.clear(black)
        gy(b,.519,.139,.782,.068,white)
        rhen(b,.484,.37,.904,.303)
        number(b,d.number,.332,.74,.473,.321,white,'narrow')


def f187(b,p,d,c):
    # Alboreto, Hungría. Referencia de archivo de Ferrari para los tonos.
    red,white,yellow,black=d.art['colors']
    if p=='pod':
        b.word('LONGINES',.879,.294,.184,.128,'serif',white,stretch=True)
        b.path([(.845,.38),(.917,.38),(.882,.418)],white)
        agip(b,.409,.51,.168,.505)
        b.word('WEBER',.254,.488,.109,.081,'black',white,stretch=True)
        b.word('SKF',.254,.597,.061,.084,'black',white)
        b.word('brembo',.258,.713,.085,.067,'round',white)
        oval(b,'MAGNETI',.257,.343,.084,.144,'#AA1A16',white,'narrow',white)
    elif p=='cover':
        fiat(b,.383,.471,.208,.127)
        b.rect(.775,.425,.968,.556,white)
        red_peak(b,.872,.449,.126,.047)
        b.word('Marlboro',.869,.524,.179,.063,'serif',black,stretch=True)
    elif p=='cockpit':
        b.word('M. ALBORETO',.304,.489,.262,.074,'fast',white)
        flag(b,.111,.49,.078,.099,['#197F41',white,red])
    elif p=='tub':
        ferrari_shield(b,.111,.277,.072,.237)
        b.word('Ferrari',.114,.424,.059,.037,'serif',white)
    elif p=='nose':
        b.word('Marlboro',.5,.062,.61,.039,'serif',white,stretch=True)
        agip(b,.499,.199,.409,.092)
        b.word('EniChem',.499,.462,.773,.046,'black',white,stretch=True)
        number(b,d.number,.501,.727,.742,.143,white,'black')
        b.word('MAGNETI',.5,.844,.672,.035,'bold',white,stretch=True)
        b.word('MARELLI',.5,.877,.606,.027,'bold',white,stretch=True)
        b.word('WEBER',.502,.914,.569,.024,'fast',white,stretch=True)
        ferrari_shield(b,.501,.957,.127,.029)
    elif p=='frontWing':
        b.clear(black)
        b.rect(.096,.817,.226,.989,yellow)
    elif p=='frontFlap':
        b.clear(black)
        gy(b,.523,.506,.742,.338,white)
        return True
    elif p=='frontEnd':
        b.clear(black)
        digital(b,.346,.632,.463,.348)
    elif p=='rearEnd':
        b.clear(black)
        b.rect(.101,.104,.916,.274,white)
        b.word('Agip',.504,.185,.468,.144,'bold',black,stretch=True)
        gy(b,.513,.366,.741,.067,white)
        number(b,d.number,.527,.631,.641,.296,white,'narrow')
    elif p=='flap':
        b.clear(black)
        gy(b,.5,.477,.527,.309,white)
        for x in (.103,.888):
            b.rect(x-.039,.334,x+.039,.743,yellow)
    elif p=='flapRear':
        b.clear(white)
        agip(b,.362,.48,.123,.501)
        b.word('Agip',.592,.5,.257,.563,'bold',black,stretch=True)


def facom(b,x,y,w,h):
    patch=Patch(b,x,y,w,h)
    patch.rect(0,0,1,1,IVORY)
    patch.rect(.017,.108,.188,.891,RED)
    patch.rect(.211,.108,.98,.892,INK)
    patch.type('FACOM',.595,.501,.72,.599,'black',IVORY)
    patch.path([(.073,.22),(.17,.48),(.075,.811)],IVORY,.106)


def js31(b,p,d,c):
    # Dos radiadores al descubierto. El distintivo y la línea roja se
    # pintan sólo en el borde alto, dejando libre la cara completa.
    blue,white,red,navy=d.art['colors']
    if p=='cover':
        for n in range(4):
            dancer(b,.262+.158*n,.525,.124,.311)
        for t,ink in ((0,white),(.031,red)):
            pin(b,[(.983,.766+t),(.313,.767+t),(.11,.751+t),(.012,.719+t)],ink,.016)
    elif p=='fin':
        dancer(b,.636,.656,.283,.479)
    elif p=='cockpit':
        loto(b,.519,.477,.924,.355)
        pin(b,[(0,.803),(1,.803)],white,.016)
        pin(b,[(0,.837),(1,.837)],red,.016)
    elif p=='tub':
        for y,ink in ((0,white),(.021,red)):
            pin(b,[(0,.12+y),(.596,.176+y),(.936,.27+y)],ink,.016)
            pin(b,[(0,.533+y),(.51,.667+y),(.85,.879+y)],ink,.013)
    elif p=='nose':
        # Dos dianas rojas en cuadrados blancos, legibles de frente.
        for i,k in enumerate('LOTO'):
            y=.127+.117*i
            if k=='O':
                b.rect(.256,y-.056,.744,y+.056,white)
                b.oval(.5,y,.215,.049,red)
                b.oval(.5,y,.129,.033,white)
            else:
                b.word(k,.497,y,.409,.101,'black',white,stretch=True)
        number(b,d.number,.499,.679,.716,.129,white,'fast',red,5)
        b.word('Ligier',.499,.93,.381,.036,'elegant',white)
    elif p=='frontWing':
        b.clear(INK)
    elif p=='frontFlap':
        b.clear(blue)
        gitanes(b,.494,.469,.638,.604)
        return True
    elif p=='rearEnd':
        number(b,d.number,.503,.202,.463,.198,white,'black')
        facom(b,.628,.477,.68,.107)
        box(b,'brembo',.735,.601,.449,.074,white,RED,'italic')
        b.word('CHAMPION',.712,.671,.453,.056,'condensed',white)
    elif p=='flap':
        b.clear(blue)
        b.rect(.106,.06,.894,.911,white)
        loto(b,.502,.49,.482,.68,True)
    elif p=='flapRear':
        b.clear(blue)
        dancer(b,.146,.489,.141,.763)
        gitanes(b,.595,.484,.704,.647)


def elkron(b,x,y,w,h,footnote=False):
    p=Patch(b,x,y,w,h)
    p.rect(0,0,1,1,IVORY)
    p.type('ELKRON',.5,.367 if footnote else .5,.819,.539 if footnote else .756,
           'black','#AF242B')
    for n in range(3):
        v=.03+n*.018
        p.path([(v+.008,.131),(v,.478),(v+.008,.811)],INK,.021)
        p.path([(1-v-.008,.131),(1-v,.478),(1-v-.008,.811)],INK,.021)
    if footnote:
        p.type('SECURITY SYSTEMS',.503,.817,.721,.195,'bold',INK)


def haute_normandie(b,x,y,w,h,white=IVORY):
    q=Patch(b,x,y,w,h)
    q.path([(.899,.14),(.667,.021),(.323,.04),(.197,.2),(.139,.437),
            (.162,.607),(.28,.744),(.498,.789),(.742,.684)],white,.062)
    q.type('nP',.54,.397,.426,.439,'italic',white)
    q.type('HAUTE NORMANDIE',.5,.946,.953,.096,'bold',white)


def hp(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.rect(0,.071,.29,.914,'#6B8CBB')
    q.type('hp',.143,.492,.206,.761,'elegant',IVORY)
    q.type('HEWLETT',.667,.266,.569,.357,'black',IVORY)
    q.type('PACKARD',.666,.727,.604,.358,'black',IVORY)


def lc88(b,p,d,c):
    # Dalmas. Borde dorado de la cabina, sello regional de Normandía y
    # franja escarlata prolongada bajo el BP, hasta el motor expuesto.
    navy,red,yellow,black=d.art['colors']
    if p=='pod':
        b.clear(navy)
        b.path([(0,0),(.781,0),(.565,.115),(0,.393)],red)
        pin(b,[(0,.393),(.565,.115),(.781,.002)],IVORY,.012)
        b.word('ADIA',.422,.521,.31,.272,'fast',yellow,stretch=True)
        b.word('HECHTER',.689,.236,.191,.103,'bold',IVORY,stretch=True)
        haute_normandie(b,.874,.548,.158,.325)
    elif p=='deck':
        b.clear(navy)
        b.path([(0,0),(.611,.179),(.73,.692),(.541,.93),(0,1)],red)
        b.word('SEINE',.422,.464,.185,.092,'bold',IVORY)
        b.word('MARITIME',.427,.58,.245,.097,'bold',IVORY)
        b.word('MAGNETI',.885,.529,.127,.067,'fast',IVORY)
        b.word('MARELLI',.885,.617,.118,.074,'fast',IVORY)
    elif p=='cover':
        b.clear(red)
        b.word('SEINE',.535,.408,.174,.102,'bold',IVORY)
        b.word('MARITIME',.536,.548,.227,.098,'bold',IVORY)
    elif p=='fin':
        camel(b,.598,.353,.176,.26)
        camel_type(b,.57,.642,.402,.202)
        b.word('RACING SERVICE',.565,.813,.331,.089,'bold',INK,stretch=True)
    elif p=='cockpit':
        b.clear(red)
        b.path([(0,0),(1,0),(1,.486),(.428,.337),(0,.231)],navy)
        pin(b,[(0,.111),(.8,.135),(1,.196)],yellow,.121)
        pin(b,[(0,.22),(1,.478)],IVORY,.023)
        bp(b,.141,.491,.206,.366)
        elkron(b,.612,.602,.672,.236)
        pin(b,[(0,.877),(1,.932)],IVORY,.02)
    elif p=='tub':
        b.clear(red)
        b.path([(0,0),(1,0),(1,.202),(.594,.303),(0,.278)],navy)
        pin(b,[(0,.279),(.591,.303),(1,.198)],IVORY,.024)
        pin(b,[(0,.536),(.602,.543),(1,.578)],IVORY,.017)
        b.path([(0,.844),(.55,.841),(1,.971),(1,1),(0,1)],navy)
        b.word('ANDROS',.153,.138,.136,.101,'bold',IVORY)
        oval(b,'CHAUVET',.127,.701,.165,.147,navy,IVORY,'bold',IVORY)
    elif p=='nose':
        b.path([(0,0),(1,0),(1,.045),(.77,.097),(.5,.112),(.203,.089),(0,.05)],yellow)
        for s in (-1,1):
            pin(b,[(.5+s*.476,0),(.5+s*.489,.471),(.5+s*.451,.897),(.5+s*.283,.964),(.5,.974)],IVORY,.003)
        haute_normandie(b,.5,.195,.446,.113)
        bp(b,.501,.391,.537,.172)
        number(b,d.number,.501,.594,.714,.106,red,'fast',IVORY,6)
        b.word('SEINE',.5,.704,.537,.034,'bold',IVORY,stretch=True)
        b.word('MARITIME',.5,.754,.737,.036,'bold',IVORY,stretch=True)
        b.word('HECHTER',.5,.862,.502,.027,'bold',IVORY,stretch=True)
        b.oval(.5,.942,.134,.009,yellow)
    elif p=='frontWing':
        b.clear(INK)
    elif p=='frontFlap':
        b.clear(red)
        hp(b,.505,.497,.758,.723)
        return True
    elif p=='frontEnd':
        b.clear(black)
        b.word('VIEL',.379,.349,.254,.178,'serif',IVORY,stretch=True)
        b.word('& CIE',.354,.555,.266,.177,'serif',IVORY,stretch=True)
        b.word('MONEY BROKER',.371,.752,.466,.079,'serif',IVORY,stretch=True)
    elif p=='rearEnd':
        b.clear(black)
        b.word('TP',.19,.117,.227,.087,'black',IVORY,stretch=True)
        b.word('HAUTE NORMANDIE',.648,.177,.604,.054,'narrow',IVORY,stretch=True)
        b.word('VIEL',.572,.301,.364,.103,'serif',IVORY)
        b.word('& CIE',.529,.412,.397,.117,'serif',IVORY)
        b.word('PARIS',.538,.513,.331,.056,'serif',IVORY)
        number(b,d.number,.724,.678,.387,.207,navy,'black',IVORY,8)
    elif p in ('flap','flapRear'):
        b.clear(IVORY)
        elkron(b,.5,.443,.652,.718,True)
        bp(b,.094,.395,.149,.64)
        bp(b,.906,.395,.149,.64)


def lotus100(b,p,d,c):
    # Piquet, versión sin las orejas auxiliares. Rotulación azul tinta
    # y bloques en azul uniforme, según el 1 captado por Riede.
    yellow,navy,white,_=d.art['colors']
    if p=='pod':
        b.rect(.264,.164,.501,.768,navy)
        b.rect(.268,.179,.497,.752,yellow)
        b.word('elf',.386,.471,.222,.512,'black',navy,stretch=True)
        for i,k in enumerate(('O.Z.','BILSTEIN','NGK','brembo')):
            b.word(k,.204,.259+i*.13,.097,.083,'bold',navy)
    elif p=='cover':
        honda(b,.685,.565,.104,.227,navy)
        b.word('HONDA',.414,.586,.391,.163,'serif',navy,stretch=True)
        gy(b,.548,.349,.22,.059,navy)
    elif p=='deck':
        gy(b,.939,.483,.088,.061,navy)
    elif p=='cockpit':
        camel_type(b,.452,.457,.802,.301,navy)
        b.word('COURTAULDS',.227,.281,.322,.036,'serif',navy)
    elif p=='tub':
        camel(b,.106,.251,.126,.283,navy)
        b.oval(.801,.341,.021,.106,navy)
        b.oval(.801,.341,.016,.076,yellow)
        b.word('LOTUS',.796,.359,.027,.039,'bold',navy)
    elif p=='nose':
        camel_type(b,.5,.136,.983,.14,navy)
        camel(b,.498,.298,.631,.157,navy)
        b.word('RACING SERVICE',.5,.394,.57,.021,'serif',navy,stretch=True)
        number(b,d.number,.499,.521,.599,.127,navy,'serif')
        b.word('elf',.499,.704,.631,.086,'black',navy,stretch=True)
        honda(b,.493,.828,.28,.053,navy)
        b.word('HONDA',.499,.881,.395,.023,'serif',navy)
        b.oval(.501,.942,.084,.013,'#006439')
        b.word('LOTUS',.501,.942,.112,.009,'bold',white)
    elif p=='frontWing':
        gy(b,.468,.878,.382,.108,navy)
    elif p=='frontFlap':
        b.word('EPSON',.502,.492,.736,.47,'bold',navy,stretch=True)
        return True
    elif p=='frontEnd':
        camel_type(b,.439,.657,.503,.261,navy)
    elif p=='rearEnd':
        b.word('EPSON',.499,.173,.876,.158,'bold',navy,stretch=True)
        number(b,d.number,.51,.461,.504,.296,navy,'bold')
    elif p=='flap':
        camel_type(b,.499,.417,.828,.747,navy)
    elif p=='rearWing':
        camel(b,.519,.297,.222,.523,navy)
    elif p=='flapRear':
        b.word('elf',.119,.486,.131,.389,'black',navy,stretch=True)
        b.word('elf',.88,.486,.131,.389,'black',navy,stretch=True)


def m881(b,p,d,c):
    # Gugelmin. Leyton House se lee de arriba abajo visto desde el lado
    # derecho del coche, y en dos registros bajo la cintura del pontón.
    aqua,ink,scarlet,_=d.art['colors']
    if p=='pod':
        leyton(b,.481,.597,.233,.552,True)
        number(b,d.number,.203,.634,.093,.299,ink,'narrow',IVORY,5)
    elif p=='deck':
        b.path([(.287,.826),(.542,.79),(.856,.66),(.544,.829)],'#31ADC2')
    elif p=='cover':
        b.word('Diavia',.775,.195,.121,.091,'black',ink,stretch=True)
        b.oval(.685,.193,.018,.039,RED)
        b.path([(.68,.155),(.701,.191),(.68,.231)],ink)
        b.word('ENRICO COVERI',.357,.791,.342,.074,'elegant',ink)
        b.word('JEANS',.379,.889,.078,.049,'bold',ink)
        b.word('cda',.811,.743,.264,.217,'elegant',scarlet,IVORY,outline=8,stretch=True)
        b.oval(.776,.575,.012,.034,ink)
        b.path([(.771,.663),(.76,.585),(.792,.603),(.799,.672)],ink)
        pin(b,[(.664,.857),(.946,.864)],IVORY,.018)
    elif p=='cockpit':
        leyton(b,.52,.464,.626,.176)
        b.word('M. GUGELMIN',.276,.292,.193,.047,'bold',IVORY)
    elif p=='tub':
        q=Patch(b,.121,.738,.21,.168)
        q.path([(0,.5),(.122,.011),(.254,.5),(.122,.976)],ink)
        q.oval(.122,.491,.054,.21,scarlet)
        q.type('osama',.636,.514,.694,.611,'black',ink)
    elif p=='nose':
        b.word('L E Y T O N   H O U S E',.497,.486,3.911,.098,'narrow',
               ink,IVORY,angle=-90,outline=4,stretch=True)
        number(b,d.number,.5,.906,.677,.082,ink,'narrow',IVORY,5)
    elif p=='frontEnd':
        b.rect(.045,.278,.612,.914,IVORY)
        b.word('FABBRI',.329,.591,.522,.223,'bold',scarlet,stretch=True)
        b.rect(.077,.371,.574,.426,scarlet)
        b.rect(.077,.749,.574,.798,scarlet)
    elif p=='frontWing':
        b.clear(c['carbon'])
        diesel(b,.491,.523,.92,.697,False)
    elif p=='frontFlap':
        b.clear(c['carbon'])
        b.oval(.285,.514,.081,.337,IVORY)
        b.path([(.247,.757),(.255,.419),(.232,.309),(.342,.312),(.327,.505),
                (.29,.555),(.32,.748)],ink)
        return True
    elif p=='rearEnd':
        diesel(b,.499,.171,.921,.211)
        amk(b,.502,.442,.818,.192)
        number(b,d.number,.351,.752,.504,.273,ink,'narrow',IVORY,5)
    elif p in ('flap','flapRear'):
        b.clear(c['carbon'])
        leyton(b,.499,.406,.662,.52)
        if p=='flap':
            b.rect(.446,.234,.554,.611,IVORY)
            b.word('march',.498,.435,.099,.206,'fast',ink)


def m188(b,p,d,c):
    # Campos, Montecarlo. El borde amarillo salva la ventana del radiador.
    navy,yellow,white,_=d.art['colors']
    green='#13874A'
    if p=='pod':
        b.rect(0,.728,1,.96,yellow)
        b.word('SIMAR',.433,.839,.079,.084,'fast',navy)
        b.word('Resta',.331,.833,.109,.123,'serif',navy)
        ansa(b,.372,.534,.211,.287)
        b.word('Mokador',.872,.466,.172,.158,'serif',white)
        b.word('CAFFÈ',.841,.329,.073,.065,'regular',white)
        for i,k in enumerate(('Comav','brembo','BOSCH')):
            b.word(k,.202,.377+i*.118,.085,.084,'bold',white)
    elif p=='cover':
        b.rect(.754,.538,.951,.677,white)
        q=Patch(b,.853,.609,.195,.139)
        q.path([(0,0),(.23,0),(.229,1),(.114,.466),(0,1)],RED)
        q.type('Marlboro',.612,.524,.726,.748,'serif',INK)
        b.word('ROLTRA',.863,.377,.18,.097,'black',yellow,stretch=True)
        b.word('A. CAMPOS',.865,.516,.149,.061,'regular',white)
    elif p=='cockpit':
        cimarron(b,.502,.503,.849,.287)
        flag(b,.169,.217,.087,.089,(RED,yellow,yellow,RED),False)
        b.word('Adrián Campos',.394,.223,.306,.086,'bold',white)
    elif p=='deck':
        box(b,'ANS',.93,.493,.101,.181,white,navy,'black')
        pin(b,[(.212,.211),(.442,.818),(.554,.901)],'#47495C',.021)
    elif p=='tub':
        number(b,d.number,.127,.208,.166,.296,yellow,'fast')
        b.word('GUCCI',.123,.737,.119,.086,'serif',white)
    elif p=='nose':
        pin(b,[(0,.038),(.5,.093),(1,.038)],yellow,.009)
        lois(b,.496,.157,.673,.156)
        b.path([(.351,.289),(.656,.278),(.689,.341),(.54,.329),(.429,.372),(.32,.329)],green)
        b.word('WEBER',.498,.403,.493,.039,'bold',white)
        ansa(b,.502,.497,.683,.089)
        b.word('MOKADOR',.502,.588,.689,.042,'bold',white,stretch=True)
        number(b,d.number,.5,.727,.705,.128,yellow,'fast')
        b.word('SIMAR',.5,.823,.622,.031,'bold',white)
        minardi_badge(b,.498,.909,.398,.077)
    elif p=='frontWing':
        b.path([(0,.816),(.081,1),(0,1)],green)
        gy(b,.479,.891,.441,.112,navy)
    elif p=='frontFlap':
        b.clear(yellow)
        return True
    elif p=='frontEnd':
        b.clear(navy)
        b.word('O.K.CORRAL',.496,.694,.769,.306,'narrow',yellow,stretch=True)
    elif p=='rearEnd':
        b.clear(navy)
        b.rect(0,.073,1,.319,yellow)
        b.path([(.318,.073),(.661,.296),(.854,.073)],navy)
        b.word('Lois',.632,.143,.26,.083,'elegant',white)
        b.word('Sira',.363,.481,.467,.129,'fast',white,stretch=True)
        b.rect(.119,.578,.674,.613,white)
        b.word('GOLD',.335,.693,.366,.069,'bold',yellow)
        b.word('MINARDI',.351,.792,.426,.076,'serif',yellow)
    elif p in ('flap','flapRear'):
        cimarron(b,.5,.518,.812,.633,navy)
    elif p=='rearWing':
        b.rect(0,.878,1,1,green)


def rosa(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.type('R',.116,.507,.212,.839,'black',ink,IVORY,5)
    q.oval(.344,.51,.133,.414,IVORY)
    q.oval(.344,.51,.116,.354,ink)
    q.type('S',.579,.498,.23,.862,'black',ink,IVORY,5)
    q.path([(.702,.911),(.849,.099),(.994,.911)],IVORY)
    q.path([(.749,.844),(.849,.251),(.954,.844)],ink)


def tardito(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.path([(0,.978),(.069,.516),(.012,.516),(.099,.036),
            (.178,.036),(.107,.413),(.16,.413)],ink)
    q.type('TARDITO',.593,.469,.766,.772,'fast',ink)


def osella(b,p,d,c):
    # FA1I de Brasil y FA1L en Gran Bretaña. En el primer chasis
    # la cuña amarilla empieza detrás del doble panel del radiador.
    rio=d.id.endswith('1i')
    base,yellow,accent,carbon=d.art['colors']
    logo='#B8261D' if rio else accent
    if p=='pod':
        b.clear(carbon)
        if rio:
            b.rect(.137,.01,.284,.964,yellow)
            b.rect(.556,.11,.709,.89,'#626974')
            for k in range(13):
                b.rect(.557,.129+k*.061,.709,.146+k*.061,'#34393C')
            x=.86
        else:
            x=.356
            b.word('arpo',.868,.382,.193,.165,'round',IVORY,stretch=True)
            b.word('MACCHINE UTENSILI',.849,.572,.164,.043,'bold',IVORY)
        b.rect(x-.05,.26,x+.05,.761,IVORY)
        b.rect(x-.041,.266,x+.043,.593,INK)
        b.word('Z',x,.422,.073,.3,'fast',IVORY,stretch=True)
        b.word('ZANNI',x,.689,.077,.081,'bold',INK,stretch=True)
    elif p=='deck':
        b.clear(yellow)
        if rio:
            b.path([(0,0),(.542,0),(.342,1),(0,1)],carbon)
        else:
            b.path([(0,.646),(.871,.748),(1,.854),(1,1),(0,.826)],base)
    elif p=='cover':
        b.clear(base)
        b.path([(0,0),(1,0),(1,.376),(.586,.369),(.221,.458),(0,.492)],yellow)
        if rio:
            b.path([(.427,0),(.686,0),(.657,.376),(.415,.399)],INK)
        stievani(b,.669,.575,.346,.262,logo)
        tardito(b,.324,.601,.181,.164,logo)
        if not rio:
            b.oval(.466,.676,.044,.089,yellow)
            b.word('WEBER',.466,.702,.077,.055,'bold',INK)
    elif p=='cockpit':
        b.clear(base)
        b.path([(0,0),(1,0),(1,.389),(.3,.37),(0,.292)],yellow)
        rosa(b,.673,.579,.531,.346,'#C02032' if not rio else '#D7733B')
        b.word('N. LARINI',.217,.477,.237,.077,'fast',logo)
        flag(b,.353,.474,.048,.077,['#177538',IVORY,RED])
    elif p=='tub':
        if not rio:
            b.word('Comav',.133,.51,.096,.083,'bold',IVORY)
            b.word('brembo',.13,.636,.112,.104,'round',IVORY)
            b.word('MECCANICA',.13,.792,.109,.069,'regular',IVORY)
        else:
            b.path([(0,.647),(.582,.784),(.82,1),(0,1)],carbon)
    elif p=='nose':
        if rio:
            b.clear(base)
            b.path([(0,0),(1,0),(1,.249),(.5,.376),(0,.249)],yellow)
            b.path([(.333,.363),(.502,.322),(.669,.363)],carbon)
            stievani(b,.499,.196,.726,.061,carbon)
            rosa(b,.498,.473,.611,.085,'#D6733A')
            b.rect(.141,.906,.859,1,'#91A1AF')
        else:
            stievani(b,.5,.122,.726,.062,IVORY)
            b.word('arpo',.5,.253,.509,.046,'round',IVORY,stretch=True)
            b.word('FONDMETAL',.5,.388,.716,.036,'fast',IVORY)
            rosa(b,.497,.466,.591,.069,'#B42229')
        number(b,d.number,.499,.673,.581,.114,carbon if rio else IVORY,'black')
        agip(b,.501,.82,.345,.09)
        b.oval(.5,.936,.078,.013,yellow)
    elif p=='frontEnd':
        b.clear(carbon)
        north_pole(b,.435,.656,.612,.374)
    elif p=='frontWing':
        b.clear(carbon)
    elif p=='frontFlap':
        b.clear(carbon)
        if rio:
            b.rect(.114,.205,.28,.872,BLUE)
            b.rect(.28,.205,.932,.872,'#B72027')
            tardito(b,.591,.528,.615,.512,IVORY)
        else:
            gy(b,.544,.518,.674,.343,IVORY)
        return True
    elif p=='rearEnd':
        b.clear(carbon)
        x=.261 if rio else .503
        w=.447 if rio else .943
        b.rect(x-w/2,.287,x+w/2,.864,IVORY)
        for k in (.352,.605):
            fondmetal(b,x,k,w,.104)
        b.word('Racing Wheels',x,.481,w*.91,.06,'elegant',INK)
        number(b,d.number,x if rio else .312,.756,w*.47,.177,INK,'narrow')
        if not rio:
            b.word('STIEVANI',.267,.182,.439,.061,'fast',IVORY,angle=41)
    elif p in ('flap','flapRear'):
        b.clear(IVORY if rio else carbon)
        stievani(b,.503,.479,.891,.741,logo)


def arc1(b,p,d,c):
    # De Cesaris en Hungría. Cintura de la cabina en blanco y dos
    # tonos de azul determinados por la sección del bastidor.
    blue,white,yellow,black=d.art['colors']
    dark='#14254B'
    if p=='pod':
        b.path([(0,.926),(.753,.618),(1,.454),(1,1),(0,1)],dark)
        box(b,'BOSS',.905,.553,.122,.147,white,dark,'serif')
        b.word('ADIDAS',.897,.373,.108,.07,'bold',white)
    elif p=='deck':
        b.clear(blue)
    elif p=='cover':
        b.path([(0,.926),(.542,.673),(1,.302),(1,.436)],dark)
    elif p=='cockpit':
        b.path([(0,0),(1,0),(1,.466),(0,.597)],white)
        marlboro(b,.255,.324,.451,.264)
        rial(b,.389,.79,.69,.397,yellow)
        b.word('WHEELS',.862,.819,.225,.129,'bold',white)
    elif p=='tub':
        b.path([(0,0),(.106,0),(.073,.085),(0,.193)],white)
        b.path([(0,.456),(.139,.4),(.717,.449),(1,.714),(1,1),(0,1)],dark)
        b.word('BEHR',.103,.597,.086,.084,'bold',white)
        b.word('ALPINE',.71,.685,.082,.084,'fast',white)
    elif p=='nose':
        b.rect(.007,0,.993,.067,white)
        rial(b,.488,.18,.598,.096,yellow)
        box(b,'TAMOIL',.497,.306,.514,.052,IVORY,'#B82928','fast')
        b.word('ALPINE',.498,.398,.487,.034,'fast',IVORY)
        number(b,d.number,.5,.796,.688,.113,yellow,'fast')
        b.oval(.5,.897,.117,.012,white)
    elif p=='frontEnd':
        b.clear(black)
        b.word('ALPINE',.419,.737,.514,.188,'fast',white,stretch=True)
    elif p=='frontWing':
        b.clear(black)
    elif p=='frontFlap':
        b.clear(black)
        b.rect(.207,.146,.789,.853,IVORY)
        tamoil(b,.495,.489,.533,.485)
        return True
    elif p=='rearEnd':
        b.clear(black)
        tamoil(b,.496,.143,.813,.078,white)
        b.word('ALPINE',.576,.247,.607,.071,'fast',white,stretch=True)
        b.word('CAR AUDIO',.679,.3,.377,.025,'regular',white,stretch=True)
        b.rect(.336,.363,.752,.525,white)
        b.oval(.542,.508,.131,.071,'#ABC6CE')
        b.oval(.54,.487,.109,.053,RED)
        number(b,d.number,.491,.746,.628,.248,yellow,'narrow')
        gy(b,.477,.931,.694,.068,white)
    elif p in ('flap','flapRear'):
        b.clear(black)
        for x in (.249,.751):
            rial(b,x,.472,.302,.546,yellow)


def tyrrell017(b,p,d,c):
    # Palmer en Hungría, incluyendo la cara posterior del plano de carga.
    black,yellow,white,_=d.art['colors']
    if p=='pod':
        b.word('COURTAULDS',.475,.546,.542,.319,'regular',white,stretch=True)
        b.word('International',.819,.801,.148,.055,'regular',white,stretch=True)
        b.oval(.91,.802,.011,.04,RED)
        q=Patch(b,.9,.49,.108,.468)
        q.path([(0,.37),(.193,.231),(.443,.257),(.42,.102),(.906,.041),
                (.764,.22),(.873,.483),(.643,.417),(.956,.837),
                (.804,.926),(.469,.572),(.271,.529),(.336,.441)],white)
    elif p=='cover':
        b.path([(.453,0),(1,0),(1,.315),(.527,.315),(.614,.179)],yellow)
        camel_type(b,.851,.167,.119,.071,black)
        camel(b,.854,.26,.062,.088,black)
    elif p=='cockpit':
        b.word('CAVENDISH FINANCE',.491,.638,.611,.136,'bold',white,stretch=True)
        pin(b,[(.243,.554),(.967,.554)],white,.011)
        pin(b,[(.119,.783),(.817,.783)],white,.014)
    elif p=='tub':
        b.rect(.473,0,.63,1,yellow)
        b.word('UNIPART',.137,.612,.187,.134,'bold',white,stretch=True)
        b.rect(.047,.72,.232,.738,white)
        b.rect(.047,.766,.232,.778,white)
    elif p=='nose':
        b.word('UNIPART',.493,.253,.776,.062,'bold',white,stretch=True)
        b.rect(.422,.295,.88,.304,white)
        b.rect(.423,.311,.879,.318,white)
        b.rect(0,.473,1,.63,yellow)
        camel_type(b,.505,.515,.788,.056,black)
        camel(b,.498,.577,.373,.067,black)
        b.word('Tyrrell',.501,.679,.737,.049,'fast',white,stretch=True)
        number(b,d.number,.495,.822,.783,.132,white,'black')
        data_general(b,.5,.936,.279,.047)
    elif p=='frontEnd':
        data_general(b,.42,.334,.167,.336)
        b.word('Data General',.466,.743,.734,.213,'serif',white,stretch=True)
    elif p=='rearEnd':
        b.word('Data',.477,.178,.57,.126,'serif',white,stretch=True)
        b.word('General',.496,.329,.896,.142,'serif',white,stretch=True)
        data_general(b,.501,.505,.314,.183)
        number(b,d.number,.499,.783,.639,.241,white)
    elif p in ('flap','flapRear'):
        b.word('CAVENDISH',.495,.498,.813,.667,'fast',white,stretch=True)
    elif p=='deck':
        b.word('COURTAULDS',.94,.533,.114,.048,'regular',white)


def fw12(b,p,d,c):
    # Mansell, nº 5 rojo. El color de flanco prosigue en el ancho
    # filete que separa capó y hombros. La punta conserva el azul.
    white,yellow,navy,black=d.art['colors']
    if p=='pod':
        canon(b,.621,.566,.522,.361)
        pin(b,[(.181,.952),(.977,.951)],black,.014)
    elif p=='deck':
        b.word('ICI',.887,.212,.077,.061,'bold',navy)
        b.word('C A R B O N',.898,.323,.107,.041,'bold',navy)
    elif p=='cover':
        b.path([(0,.514),(.413,.647),(.811,.642),(1,.654),(1,.995),
                (.349,.943),(0,.793)],navy)
        ici(b,.867,.496,.103,.234)
        b.word('Tactel',.644,.529,.241,.124,'regular',navy,stretch=True)
        b.word('by ICI',.62,.602,.107,.033,'thin',navy)
        gy(b,.326,.844,.22,.047,IVORY)
    elif p=='cockpit':
        b.clear(white)
        b.rect(0,0,1,.323,yellow)
        b.rect(0,.31,1,.713,navy)
        b.rect(.223,.278,.934,.751,white)
        mobil(b,.485,.461,.511,.263,True,navy)
    elif p=='tub':
        b.clear(white)
        b.path([(0,0),(1,0),(1,.863),(.735,.513),(.263,.172),(0,.152)],navy)
        barclay(b,.134,.628,.222,.327)
        b.path([(0,.798),(.228,.798),(.539,.978),(0,.94)],'#382530')
        b.oval(.125,.855,.017,.041,'#BB915B')
        b.word('Tactel',.764,.63,.094,.084,'regular',navy)
    elif p=='nose':
        b.clear(navy)
        b.path([(0,0),(1,0),(1,.108),(.872,.261),(.692,.368),(.583,.387),
                (.5,.391),(.379,.382),(.221,.325),(.118,.249),(0,.112)],yellow)
        ici(b,.496,.127,.627,.171)
        b.word('Tactel',.504,.254,.611,.041,'regular',navy,stretch=True)
        b.rect(.01,.488,.983,.591,white)
        mobil(b,.493,.54,.886,.076,True,navy)
        b.rect(.067,.69,.932,.744,white)
        b.word('BARCLAY',.494,.715,.795,.041,'serif','#271520',stretch=True)
        number(b,d.number,.499,.832,.936,.136,'#EA2323','black')
        b.rect(.353,.926,.66,.959,white)
        b.word('FW',.511,.94,.197,.017,'fast',navy)
    elif p=='frontWing':
        b.clear(black)
        b.rect(0,.514,1,.969,white)
        canon(b,.489,.718,.613,.276)
    elif p=='frontFlap':
        b.clear(black)
        gy(b,.493,.537,.704,.325,white)
        return True
    elif p=='frontEnd':
        b.clear(yellow)
        tricotex(b,.421,.699,.646,.248,black)
    elif p=='rearEnd':
        b.clear(white)
        b.rect(0,0,1,.097,black)
        barclay(b,.478,.27,.87,.265)
        number(b,d.number,.645,.626,.552,.247,'#6F1820','black')
    elif p in ('flap','flapRear'):
        b.clear(black)
        b.rect(.012,.036,.989,.96,white)
        canon(b,.493,.516,.819,.719)


def zk881(b,p,d,c):
    # Ghinzani. La franja del morro tiene dos aristas exteriores y abarca
    # el rótulo negro. El hueco del colector queda entre West y Zakspeed.
    red,white,black,_=d.art['colors']
    if p=='pod':
        b.clear(red)
        b.path([(.013,.889),(.631,.89),(.873,.823),(1,.78),(1,.87),(.58,.959),(0,.94)],'#A71F25')
    elif p=='cover':
        b.clear(white)
        b.word('ZAKSPEED',.296,.537,.247,.111,'fast',black,stretch=True)
        b.word('RACING',.296,.649,.097,.056,'fast',black)
        breaker(b,.535,.247,.048,.128)
        b.oval(.601,.262,.023,.064,RED)
        b.word('E',.601,.258,.025,.064,'bold',white)
        b.path([(0,.794),(.985,.902),(1,1),(0,1)],red)
    elif p=='cockpit':
        b.clear(white)
        b.path([(0,0),(1,0),(1,.258),(.689,.332),(.379,.281),(0,.257)],red)
        b.rect(0,.855,1,1,red)
        west(b,.259,.537,.468,.302)
        b.word('SONAX',.715,.591,.352,.173,'black',red,stretch=True)
        b.word('P. GHINZANI',.267,.336,.177,.063,'bold',black)
    elif p=='tub':
        b.path([(0,0),(.458,0),(.251,.143),(0,.177)],white)
        castrol(b,.104,.364,.152,.147)
        b.word('SACHS',.106,.554,.136,.092,'bold',white)
        b.word('BEHR',.103,.686,.108,.094,'bold',white)
        b.word('ZIM',.104,.816,.091,.069,'bold',white)
    elif p=='nose':
        b.clear(red)
        b.path([(0,.105),(.167,.209),(.5,.223),(.812,.209),(1,.107),
                (1,.442),(.818,.504),(.5,.539),(.164,.498),(0,.445)],white)
        west(b,.495,.419,.715,.110)
        castrol(b,.503,.631,.729,.079)
        b.path([(.4,.723),(.5,.755),(.61,.723)],black)
        number(b,d.number,.496,.842,.743,.113,white,'black')
    elif p=='frontEnd':
        b.clear(white)
        b.path([(.352,.244),(.618,.558),(.344,.863),(.145,.568)],'#D5A328')
        b.word('EMB',.365,.565,.284,.194,'narrow',black,stretch=True)
        b.word('O+S',.14,.824,.158,.089,'bold',black)
        b.word('GmbH',.276,.862,.11,.053,'regular',black)
    elif p=='frontFlap':
        fondmetal(b,.478,.541,.829,.764)
        return True
    elif p=='frontWing':
        gy(b,.519,.769,.481,.106,white)
    elif p=='rearEnd':
        b.clear(red)
        for k in range(3):
            fondmetal(b,.494,.288+k*.133,.86,.117)
        b.word('Racing wheels',.473,.665,.757,.067,'elegant',white)
        number(b,d.number,.282,.851,.531,.206,white,'black')
    elif p in ('flap','flapRear'):
        b.clear(white)
        west(b,.504,.458,.59,.809)
        b.rect(0,.921,1,1,red)
    elif p=='rearWing':
        b.clear(red)


def jh23(b,p,d,c):
    navy,gold,cream,ink=d.art['colors']
    if p=='pod':
        b.clear(navy)
        b.rect(.059,.122,.991,.139,gold)
        b.word('FINANCIÈRE',.508,.389,.297,.122,'serif',gold,stretch=True)
        b.rect(.356,.474,.66,.486,gold)
        b.word('ROBUR',.508,.63,.301,.265,'serif',gold,stretch=True)
        number(b,'14',.899,.519,.102,.382,gold,'narrow')
        b.rect(.048,.952,1,.977,ink)
    elif p=='deck':
        b.clear(navy)
        pin(b,[(.223,.756),(.475,.896),(.77,.915),(.975,.896)],gold,.017)
        b.rect(.885,.309,.99,.662,gold)
        b.word('elf',.939,.49,.088,.166,'black',navy,stretch=True)
        b.rect(.489,.296,.627,.372,cream)
        b.word('AGS',.557,.331,.091,.052,'fast',ink,stretch=True)
    elif p=='cover':
        b.clear(navy)
        # Extremo del resalte lateral de la tapa baja.
        b.rect(.814,.199,.939,.786,gold)
        b.oval(.817,.492,.043,.294,gold)
        b.oval(.939,.492,.034,.294,gold)
        b.rect(.805,.39,.949,.594,cream)
        b.word('BOUYGUES',.877,.491,.137,.134,'black',ink,stretch=True)
    elif p=='cockpit':
        flag(b,.111,.454,.047,.061,['#164786',cream,RED])
        b.word('P. STREIFF',.241,.447,.177,.066,'fast',cream,stretch=True)
    elif p=='tub':
        pin(b,[(0,.104),(.368,.152),(.839,.289),(1,.399)],gold,.01)
        oval(b,'T.A.T.',.092,.437,.134,.247,cream,ink,'black',gold)
        b.word('Turbo EXPRESS',.092,.638,.132,.081,'fast',cream,stretch=True)
        b.word('ROB U R',.097,.803,.095,.073,'serif',gold,stretch=True)
    elif p=='nose':
        b.clear(navy)
        b.oval(.5,.103,.288,.046,gold)
        b.word('DUNLOP',.5,.099,.457,.037,'fast',cream,stretch=True)
        b.path([(.092,.251),(.129,.203),(.236,.176),(.764,.176),(.871,.203),(.908,.251),
                (.848,.845),(.768,.933),(.5,.977),(.232,.933),(.152,.845)],gold)
        b.word('elf',.502,.626,.618,.099,'black',navy,stretch=True)
        number(b,'14',.498,.823,.618,.099,navy)
        b.oval(.495,.972,.091,.009,RED)
    elif p=='frontEnd':
        b.word('TENNEH',.434,.547,.458,.171,'narrow',gold,stretch=True)
        b.word('FORD COSWORTH',.502,.764,.623,.082,'fast',gold,stretch=True)
        b.rect(.029,.901,.994,.928,gold)
    elif p=='frontWing':
        b.rect(0,.098,1,.122,gold)
    elif p=='frontFlap':
        b.clear(navy)
        b.word('Turbo EXPRESS',.506,.546,.673,.326,'fast',gold,stretch=True)
        return True
    elif p in ('flap','flapRear'):
        b.clear(navy)
        box(b,'BOUYGUES',.5,.496,.916,.738,cream,ink,'black',.039)
    elif p=='rearEnd':
        b.clear(ink)
        box(b,'elf',.568,.433,.607,.233,gold,navy,'black')
        number(b,'14',.631,.72,.298,.153,gold)


HANDLERS = {
    '1988-ags-jh23': jh23,
    '1988-tyrrell-017': tyrrell017,
    '1988-williams-fw12': fw12,
    '1988-zakspeed-881': zk881,
    '1988-osella-fa1i': osella,
    '1988-osella-fa1l': osella,
    '1988-rial-arc1': arc1,
    '1988-lotus-100t': lotus100,
    '1988-march-881': m881,
    '1988-minardi-m188': m188,
    '1988-ligier-js31': js31,
    '1988-lola-lc88': lc88,
    '1988-eurobrun-er188': er188,
    '1988-ferrari-f1-87-88c': f187,
    '1988-coloni-fc188': fc188,
    '1988-coloni-fc188b': fc188,
    '1988-dallara-3087': d3087,
    '1988-dallara-f188': f188,
    '1988-arrows-a10b': a10b,
    '1988-benetton-b188': b188,
}
