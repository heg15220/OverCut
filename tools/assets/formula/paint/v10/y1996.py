"""1996, before and after the mid-season changes shown in the research sheets."""
from livery import pin, ribbon

from .marks import (
    bull, bulls, elf, petronas, rothmans,
    BLACK, BLUE, RED, WHITE, YELLOW, bib, circle, container, curve, diamond,
    fiat, gallic, goodyear, horse, letter, marelli, mild, mobil, packet, paint, panel_text, path,
    renault, roof, scuderia, shell, side, stack, total,
)


def ferrari(b, p, d, c, l, alt):
    """F310 with the low nose. The later high nose used different plate furniture."""
    gold = '#EEC331'
    ink = '#12131A'
    if p == 'pod':
        letter(b, 'Asprey', .519, .334, .28, .236, 'serif', WHITE, '#62091D')
        container(b, .491, .639, .358, .17, BLUE, WHITE, .008)
        letter(b, 'PIONEER', .491, .64, .326, .118, 'fast', WHITE)
        shell(b, .794, .445, .161, .641)
        for k, s in enumerate(('SKF', 'brembo', 'BBS')):
            b.word(s, .285+.121*k, .888, .1, .069, 'fast', WHITE)
    elif p == 'cover':
        letter(b, 'Marlboro', .628, .644, .516, .319, 'serif', WHITE, '#791523', outline=2)
        fiat(b, .844, .209, .123, .077)
    elif p == 'cockpit':
        letter(b, 'Marlboro', .644, .537, .234, .191, 'serif', WHITE)
        roof(b, side(b,.644,-.154), .529, .058, .2, c['base'])
    elif p == 'tub':
        scuderia(b, .133, .284, .067, .313)
        b.oval(.718, .376, .0053, .021, '#4C1617')
        b.oval(.706, .376, .0042, .016, '#E2B6AA')
    elif p == 'nose':
        packet(b, .5, .164, .69, .067)
        shell(b, .5, .418, .678, .103)
        bib(b, d, .5, .578, .613, .111, 'black', WHITE)
        stack(b, [('MAGNETI', .699, .578, .029, 'fast', WHITE),
                  ('MARELLI', .73, .555, .029, 'fast', WHITE)])
        fiat(b, .50, .803, .618, .037)
        b.rect(.27,.861,.409,.884,'#1B8549')
        b.rect(.409,.861,.576,.884,WHITE)
        b.rect(.576,.861,.719,.884,RED)
        b.rect(.428,.919,.572,.945,gold)
        horse(b,.5,.931,.114,.019,ink)
    elif p == 'frontWing':
        b.rect(0,.437,1,1,WHITE)
        shell(b,side(b,.5,-.233),.716,.125,.301,None)
        letter(b,'Shell',side(b,.5,.093),.716,.443,.276,'black',BLACK)
    elif p == 'frontFlap':
        b.clear(ink)
        goodyear(b,.494,.509,.641,.369)
        return True
    elif p == 'frontEnd':
        for k in range(3):
            b.rect(side(b,.292,-.083), .437+.056*k, side(b,.292,.061), .456+.056*k, RED)
        letter(b,'TELECOM',side(b,.5,.071),.505,.385,.173,'fast',WHITE)
        letter(b,'ITALIA',side(b,.5,.18),.683,.17,.086,'bold',WHITE)
        letter(b,'STET',.279,.8,.165,.099,'black',WHITE)
    elif p == 'rearEnd':
        container(b,.493,.215,.838,.136,WHITE)
        shell(b,side(b,.493,-.285),.218,.156,.085,None)
        letter(b,'Shell',side(b,.493,.108),.215,.512,.083,'black',BLACK)
        goodyear(b,.473,.353,.771,.055)
        bib(b,d,.507,.645,.471,.291,'black',WHITE)
    elif p in ('flap','flapRear'):
        b.rect(.078,.074,.922,.944,WHITE)
        letter(b,'Marlboro',.493,.481,.777,.714,'serif',BLACK)
    elif p == 'rearLogo':
        letter(b,'Ferrari',.509,.498,.37,.436,'serif',gold)


def footwork(b, p, d, c, l, alt):
    """FA17 in red and blue in Europe, with the Power Horse label."""
    red, blue, ivory, ink = c['base'], c['second'], c['accent'], c['dark']
    if p == 'pod':
        stack(b,[('POWER', .302, .384,.266,'black',ivory),
                 ('HORSE', .615, .384,.266,'black',ivory)], x=.642)
        diamond(b,.297,.405,.148,.352,'#EA9C1D')
        horse(b,.299,.402,.163,.281,ink)
        letter(b,'NGK',.191,.401,.083,.073,'fast',WHITE)
        for i, label in enumerate(('KONI','MAGNETI','MOMO','brembo','BBS')):
            b.word(label,.196+i*.109,.832,.098,.058,'fast',WHITE)
    elif p == 'deck':
        goodyear(b,.449,.507,.203,.109,YELLOW)
        letter(b,'Grolier',.82,.629,.188,.113,'fast',WHITE)
    elif p == 'cover':
        path(b,[(.42,0),(1,0),(1,.584),(.808,.469),(.498,.334)],blue)
        pin(b,[(.42,.321),(.808,.469),(1,.584)],ivory,.019)
        b.path([(.628,.369),(.741,.428),(.871,.178),(.783,.174)],ivory)
        b.path([(.658,.372),(.732,.412),(.835,.199),(.793,.192)],red)
        letter(b,'Castrol',.858,.23,.176,.088,'fast',WHITE)
        letter(b,'Philips Car Systems',.611,.634,.567,.181,'round',WHITE)
    elif p == 'coverTop':
        b.clear(red)
        goodyear(b,.498,.516,.712,.171,YELLOW)
    elif p == 'cockpit':
        b.clear(blue)
        pin(b,[(0,.716),(.429,.921),(1,.94)],ivory,.047)
        letter(b,'BELLSOUTH',.715,.503,.375,.182,'bold',WHITE)
    elif p == 'tub':
        b.path([(0,0),(.72,0),(.374,.296),(0,.328)],blue)
        pin(b,[(0,.328),(.374,.296),(.72,0)],ivory,.015)
    elif p == 'sill':
        b.rect(0,.521,1,1,ink)
        letter(b,'parmalat',.371,.188,.683,.213,'bold',WHITE)
        letter(b,'LYCRA',.357,.728,.546,.269,'regular',WHITE)
        letter(b,'DUPONT',.356,.925,.241,.077,'thin',WHITE)
    elif p == 'nose':
        b.clear(blue)
        b.path([(0,.615),(.5,.662),(1,.615),(1,1),(0,1)],red)
        pin(b,[(0,.615),(.5,.662),(1,.615)],ivory,.007)
        letter(b,'BELLSOUTH',.5,.106,.76,.038,'bold',WHITE)
        b.path([(.311,.215),(.688,.215),(.776,.321),(.5,.346),(.222,.321)],YELLOW)
        horse(b,.5,.281,.432,.115,ink)
        stack(b,[('POWER',.383,.686,.043,'black',WHITE),('HORSE',.435,.66,.043,'black',WHITE),
                 ('LYCRA',.524,.609,.043,'regular',WHITE),('parmalat',.718,.681,.04,'bold',WHITE)])
        bib(b,d,.509,.851,.447,.088,'fast',WHITE)
        b.oval(.5,.923,.085,.014,blue)
    elif p == 'frontWing':
        letter(b,'TWR',.518,.752,.293,.251,'fast',WHITE)
    elif p == 'frontFlap':
        goodyear(b,.502,.494,.597,.353,YELLOW)
        return True
    elif p == 'frontEnd':
        letter(b,'TWR',.48,.624,.665,.37,'fast',ivory)
    elif p == 'rearEnd':
        letter(b,'brother',.494,.178,.779,.102,'round',ivory)
        letter(b,'TWR',.476,.352,.588,.088,'fast',WHITE)
        bib(b,d,.482,.655,.541,.334,'black',ivory)
    elif p == 'flap':
        letter(b,'parmalat',.499,.464,.743,.591,'fast',WHITE)
    elif p == 'flapRear':
        letter(b,'PHILIPS',.5,.463,.753,.604,'black',WHITE)
    elif p == 'rearLogo':
        letter(b,'parmalat',.5,.508,.684,.561,'fast',WHITE)


def forti(b, p, d, c, l, alt):
    early = d.id.endswith('fg01b')
    base, second, red = c['base'], c['second'], c['accent']
    green = '#37914B' if early else base
    if p == 'pod':
        if early:
            container(b,.587,.46,.673,.504,second,WHITE,.027)
            x=side(b,.587,-.276)
            container(b,x,.46,.092,.441,'#EE8123')
            letter(b,'H',side(b,.587,-.191),.461,.087,.367,'fast',WHITE)
            letter(b,'Hudson',side(b,.587,.082),.462,.449,.308,'fast',WHITE)
            letter(b,'Pagani',.415,.808,.142,.054,'serif',BLACK)
        else:
            container(b,.325,.378,.235,.328,WHITE)
            for x,ch in enumerate('TAT'):
                letter(b,ch,side(b,.329,(x-1)*.067),.38,.064,.24,'serif',red if x==1 else BLACK)
            letter(b,'SHANNON',.683,.371,.392,.236,'narrow',WHITE)
            for i, word in enumerate(('Pagnossin','CAMPARI','BBS')):
                b.word(word,.253+i*.141,.784,.124,.091,'serif',WHITE)
    elif p == 'cover':
        b.path([(.489,0),(1,0),(1,.369),(.472,.436)],red)
        if early:
            b.path([(.309,.468),(.96,.363),(.985,.598),(.332,.671)],green)
            letter(b,'COSTER',.669,.763,.272,.119,'thin','#774920')
        else:
            b.path([(.149,.423),(.567,.372),(.317,.839),(.117,.981)],green)
            pin(b,[(.601,.378),(.365,.852),(.215,.993)],green,.022)
            letter(b,'SHANNON',.642,.664,.291,.109,'black',red)
            letter(b,'SPORT EVENTS',.64,.772,.176,.058,'bold',BLACK)
        letter(b,'ROCES',.773,.279,.334,.157,'fast',WHITE)
        letter(b,'INLINE SKATES',.794,.145,.174,.046,'fast',WHITE)
    elif p == 'deck':
        if early:
            b.word('REPLAY',.905,.642,.19,.076,'serif','#252650',angle=-78)
        else:
            b.clear(WHITE)
            b.word('REPLAY',.895,.58,.21,.091,'serif',BLUE,angle=-73)
            b.path([(0,.057),(.062,.352),(.387,0)],green)
            pin(b,[(0,.754),(.216,.355),(.401,.104)],green,.025)
    elif p == 'cockpit':
        b.word('parmalat',.764,.517,.273,.151,'bold',BLUE)
        if early:
            letter(b,'KEGLEVICH',.541,.786,.394,.133,'serif',BLACK)
        else:
            pin(b,[(0,.018),(.637,.084),(1,0)],green,.158)
            letter(b,'FinFirst',.26,.461,.244,.203,'serif',green)
            letter(b,'group',.219,.654,.122,.115,'regular',BLACK)
    elif p == 'tub':
        if early:
            letter(b,'ITS',.254,.297,.087,.171,'black',BLACK)
        else:
            b.path([(0,.57),(.424,.5),(.667,.353),(.721,0),(1,0),(1,1),(0,1)],green)
            pin(b,[(.733,0),(.794,.631)],WHITE,.052)
            letter(b,'TAT',.246,.291,.103,.233,'serif',BLACK)
            b.word('By Diners',.817,.467,.112,.128,'elegant',WHITE)
    elif p == 'sill':
        b.clear(base)
        ink=BLACK if early else WHITE
        if early:
            letter(b,'aran',.372,.237,.271,.171,'fast',ink)
            letter(b,'ANTERA',.386,.74,.591,.206,'fast',ink)
        else:
            stack(b,[('ANTERA',.219,.648,.203,'fast',ink),('BETTINA',.522,.591,.222,'black',ink),
                     ('aran',.805,.257,.125,'fast',ink)],x=.394)
    elif p == 'nose':
        if early:
            b.oval(.5,.32,.172,.037,WHITE)
            letter(b,'ITS',.5,.32,.272,.034,'bold',BLACK)
            bib(b,d,.493,.766,.684,.107,'fast',second)
        else:
            b.clear(WHITE)
            b.path([(0,.42),(.5,.59),(1,.42),(1,1),(0,1)],green)
            pin(b,[(0,.385),(.5,.552),(1,.385)],green,.021)
            b.oval(.5,.269,.226,.041,BLUE)
            b.oval(.5,.248,.18,.024,'#4084B3')
            letter(b,'PUBLI GLOBE',.5,.342,.69,.032,'serif',BLUE)
            bib(b,d,.498,.743,.628,.096,'fast',WHITE)
    elif p == 'frontWing':
        if early:
            b.clear(second)
            b.rect(0,.498,1,.843,WHITE)
            letter(b,'TAT',.531,.673,.49,.249,'serif',BLUE)
            b.rect(0,.839,1,1,green)
        else:
            b.rect(0,0,1,.423,green)
            letter(b,'ITS',.501,.671,.362,.298,'serif',BLACK)
            b.rect(0,.951,1,1,red)
    elif p == 'frontFlap':
        b.clear(second if early else green)
        stack(b,[('HEWLETT',.338,.438,.189,'black',WHITE),('PACKARD',.609,.438,.193,'black',WHITE)])
        return True
    elif p == 'frontEnd':
        if early:
            b.word('FZA',.483,.622,.439,.249,'black',BLACK)
        else:
            letter(b,'Kaiser',.466,.609,.622,.374,'serif',WHITE)
    elif p == 'rearEnd':
        if early:
            b.oval(.501,.224,.375,.103,red)
            letter(b,'ICM',.499,.227,.54,.127,'black',WHITE)
            bib(b,d,.531,.606,.535,.264,'fast',BLACK)
        else:
            container(b,.493,.178,.879,.123,WHITE)
            letter(b,'STEGO',.49,.18,.761,.092,'fast',green)
            container(b,.5,.344,.764,.106,WHITE)
            letter(b,'TAT',.504,.348,.417,.078,'serif',BLACK)
            bib(b,d,.51,.625,.596,.309,'fast',WHITE)
    elif p in ('flap','flapRear'):
        if early:
            panel_text(b,'FORTI',second,base,'black',.641,.517)
        else:
            stack(b,[('SOKOL',.365,.638,.376,'serif',red),('HELICOPTERS',.689,.502,.161,'serif',red)])
    elif p == 'rearLogo' and early:
        letter(b,'FORTI',.5,.479,.617,.424,'serif',base)


def jordan(b, p, d, c, l, alt):
    champagne, red, ivory, ink = c['base'], c['second'], c['accent'], c['dark']
    if p == 'pod':
        letter(b,'B&H',.634,.438,.459,.492,'elegant',ink,ivory,outline=8)
        b.rect(0,.841,1,1,ink)
        for i, label in enumerate(('SCANIA','SPORTS','FLAMM','GOODYEAR')):
            b.word(label,.313+i*.163,.919,.137,.063,'bold',champagne)
    elif p == 'cover':
        b.path([(.37,0),(1,0),(1,.278),(.485,.312)],red)
        total(b,.814,.181,.235,.141)
        letter(b,'BENSON & HEDGES',.67,.506,.546,.156,'serif',ink,ivory,outline=2)
        letter(b,'PEUGEOT',.561,.782,.512,.181,'fast',ink,ivory,outline=4)
    elif p == 'coverTop':
        b.clear(champagne)
        letter(b,'Startek',.446,.633,.606,.311,'serif',ink)
    elif p == 'deck':
        pin(b,[(.14,.026),(.683,.059),(.951,.214)],ivory,.024)
        letter(b,'Startek',.18,.696,.165,.144,'serif',ink)
    elif p == 'cockpit':
        stack(b,[('GdeZ',.432,.197,.256,'serif',ink),('CAPITAL',.672,.182,.128,'serif',ink)],x=.43)
        total(b,.827,.459,.139,.184)
    elif p == 'tub':
        letter(b,'BENSON &',.145,.132,.146,.069,'elegant',ink)
        letter(b,'HEDGES',.146,.212,.118,.069,'elegant',ink)
        stack(b,[('LAFERT',.375,.108,.086,'black',ink),
                 ('S.T.M.',.575,.091,.092,'bold',ink)],x=.68)
    elif p == 'sill':
        stack(b,[('OLIVETTI',.183,.587,.154,'bold',ink),('FOX',.419,.375,.145,'black',ink),
                 ('NABCO',.651,.424,.128,'bold',ink),('OSAKA',.827,.396,.104,'regular',ink)],x=.373)
    elif p == 'nose':
        letter(b,'BENSON & HEDGES',.5,.267,.795,.039,'elegant',BLACK)
        bib(b,d,.49,.445,.495,.103,'elegant',ink,ivory)
        # Tricolour TOTAL panel above the lion
        for k,tone in enumerate((BLUE,WHITE,red)):
            b.rect(.219+.188*k,.613,.407+.188*k,.672,tone)
        letter(b,'TOTAL',.503,.645,.647,.034,'fast',ivory,ink,outline=4)
        letter(b,'PEUGEOT',.5,.737,.583,.027,'fast',ink)
        horse(b,.501,.824,.423,.112,ink)
    elif p == 'frontEnd':
        letter(b,'Davene',.389,.581,.604,.296,'elegant',ink,ivory)
    elif p == 'frontWing':
        b.clear(champagne)
        letter(b,'HEDGES' if b.left else 'BENSON',.496,.714,.772,.308,'elegant',ink)
    elif p == 'frontFlap':
        b.clear('#D82128')
        letter(b,'TOTAL',.519,.582,.473,.353,'black',WHITE)
        return True
    elif p == 'rearEnd':
        letter(b,'Startek',.481,.207,.66,.131,'serif',ink)
        bib(b,d,.478,.53,.584,.276,'black',ink,ivory)
    elif p == 'flap':
        letter(b,'PEUGEOT',.51,.497,.805,.489,'fast',ivory)
    elif p == 'flapRear':
        b.clear(red)
        for k in range(3):
            b.rect(0,.172+k*.27,1,.202+k*.27,champagne)
        letter(b,'TOTAL',.502,.507,.639,.6,'fast',ivory,ink,outline=4)


def ligier(b, p, d, c, l, alt):
    blue, ivory, yellow, navy = c['base'], c['second'], c['accent'], c['dark']
    if p == 'pod':
        letter(b,'GAULOISES',.593,.353,.579,.339,'serif',ivory,navy,outline=5)
        b.rect(.373,.644,.838,.658,yellow)
        b.rect(0,.778,1,1,navy)
        letter(b,'BBS',.309,.869,.079,.087,'fast',ivory)
        letter(b,'Gs Gommauto',.499,.868,.238,.078,'bold',ivory)
        b.mark('STP',.679,.868,.118,.138)
    elif p == 'cover':
        gallic(b,.632,.581,.261,.515,ivory)
        b.rect(.598,.848,.801,.872,RED)
        b.rect(.821,.327,.974,.388,ivory)
        letter(b,'MUGEN',.897,.361,.129,.041,'fast',navy)
    elif p == 'deck':
        pin(b,[(.161,.179),(.582,.076),(.967,.049)],'#3569BB',.011)
    elif p == 'cockpit':
        ribbon(b,lambda x: .127+.425*(x-.637)**2,0,.194,yellow)
        container(b,.175,.587,.167,.276,ivory)
        horse(b,.176,.585,.103,.232,navy)
    elif p == 'sill':
        container(b,.5,.5,.986,.928,ivory,navy,.018)
        for y in (.264,.708):
            letter(b,'parmalat',.426,y,.769,.271,'bold',BLUE)
    elif p == 'tub':
        letter(b,'Giordana',.731,.352,.126,.112,'fast',ivory)
        letter(b,'MUGEN HONDA',.178,.243,.249,.121,'black',ivory)
    elif p == 'nose':
        pin(b,[(0,.062),(.499,.09),(1,.062)],yellow,.016)
        container(b,.5,.279,.672,.058,ivory)
        letter(b,'MUGEN HONDA',.5,.28,.616,.025,'fast',BLUE)
        letter(b,'Giordana',.499,.464,.62,.045,'fast',WHITE)
        bib(b,d,.504,.664,.643,.141,'black',WHITE)
        diamond(b,.5,.837,.415,.059,ivory,navy)
        b.oval(.498,.91,.096,.008,RED)
    elif p == 'frontEnd':
        container(b,.458,.61,.695,.456,ivory)
        letter(b,'ARISCO',.459,.608,.601,.292,'fast',RED)
        b.rect(.143,.811,.765,.832,RED)
    elif p == 'rearEnd':
        pin(b,[(.057,.069),(.919,.081),(.938,.574)],yellow,.035)
        letter(b,'Kibon',.47,.226,.734,.109,'black',ivory)
        stack(b,[('CIRCUIT',.363,.56,.052,'serif',WHITE),
                 ('de DIJON',.432,.518,.058,'serif',WHITE)])
        goodyear(b,.486,.528,.746,.052)
        bib(b,d,.51,.739,.493,.264,'black',ivory)
    elif p == 'flap':
        letter(b,'GAULOISES',.5,.437,.852,.624,'serif',ivory)
    elif p == 'flapRear':
        panel_text(b,'parmalat',ivory,BLUE,'bold',.803,.627)


def mclaren(b, p, d, c, l, alt):
    white, vermilion, _, dark = c['base'], c['second'], c['accent'], c['dark']
    bspec = d.id.endswith('11b')
    if p == 'pod':
        b.path([(0,0),(.294,0),(.223,.144),(.089,.379),(0,.481)],vermilion)
        letter(b,'Marlboro',.619,.457,.561,.591,'serif',dark)
    elif p == 'deck':
        b.path([(0,0),(.242,0),(.431,.911),(.298,1),(0,1)],vermilion)
        pin(b,[(.246,.011),(.445,.896)],'#E4E6E7',.011)
        if bspec:
            container(b,.288,.356,.145,.164,white)
            letter(b,'LOCTITE',.29,.358,.122,.081,'fast',BLACK)
    elif p == 'cover':
        b.path([(0,0),(.433,0),(.323,.673),(.184,.961),(.375,1),(0,1)],vermilion)
        mobil(b,.711,.458,.304,.194,BLACK)
        letter(b,'Mercedes-Benz',.55,.786,.473,.155,'regular',BLACK)
        b.oval(side(b,.55,-.302),.79,.047,.107,'#9D9C98')
        b.oval(side(b,.55,-.302),.79,.042,.092,white)
        star=side(b,.55,-.302)
        for u,v in ((0,-.093),(.039,.052),(-.039,.052)):
            pin(b,[(star,.791),(star+u,.791+v)],'#757270',.011)
        letter(b,'BOSS',.892,.178,.134,.093,'serif',BLACK)
        if bspec:
            pin(b,[(.074,.332),(.295,.516)],vermilion,.103)
    elif p == 'coverTop':
        # Camozzi graphic carried directly on the red winglet fence.
        b.clear(vermilion)
        b.rect(.211,.183,.748,.815,white)
        b.path([(.234,.206),(.623,.206),(.234,.667)],dark)
        b.path([(.726,.799),(.726,.352),(.309,.799)],vermilion)
        letter(b,'CAMOZZI',.48,.501,.559,.115,'black',dark,angle=41)
    elif p == 'cockpit':
        letter(b,'Marlboro',.587,.461,.347,.267,'serif',BLACK)
        roof(b,side(b,.587,-.218),.45,.079,.218,vermilion)
    elif p == 'tub':
        b.path([(0,0),(.642,0),(.431,1),(.266,1),(0,.183)],vermilion)
    elif p == 'sill':
        b.path([(.714,0),(1,0),(1,.872)],vermilion)
    elif p == 'nose':
        b.path([(0,0),(1,0),(1,.523),(.5,.439),(0,.523)],vermilion)
        b.rect(.464,.027,.529,.042,WHITE)
        letter(b,'McLaren',.502,.256,.562,.037,'fast',WHITE)
        bib(b,d,.49,.626,.572,.117,'black',vermilion)
        letter(b,'Marlboro',.498,.761,.778,.058,'serif',BLACK)
        letter(b,'Mercedes-Benz',.504,.86,.599,.031,'regular',BLACK)
        b.oval(.503,.934,.126,.021,'#D6D6D6')
        pin(b,[(.408,.949),(.501,.934),(.593,.949)],dark,.002)
        pin(b,[(.501,.934),(.501,.915)],dark,.002)
    elif p == 'frontEnd':
        b.rect(.044,.845,.951,.855,'#ADACB1')
        for x in (.184,.364,.784):
            b.oval(x,.762,.007,.015,dark)
    elif p == 'frontWing':
        letter(b,'GOODYEAR',.502,.701,.565,.215,'fast',dark)
        b.rect(.02,.966,.991,.996,'#D7DADF')
    elif p == 'rearEnd':
        letter(b,'LOCTITE',.489,.186,.745,.112,'fast',WHITE)
        bib(b,d,.545,.509,.446,.238,'black',WHITE)
    elif p == 'flap':
        b.rect(0,.005,1,.863,white)
        b.rect(0,.862,1,1,vermilion)
        letter(b,'Marlboro',.5,.409,.767,.621,'serif',BLACK)
    elif p == 'flapRear':
        b.clear(vermilion)
        b.path([(.182,1),(.501,.162),(.827,1)],white)
    elif p == 'rearWing':
        b.clear(vermilion)
        b.path([(.21,0),(.789,0),(.498,.851)],white)
    elif p == 'rearLogo':
        panel_text(b,'Marlboro',WHITE,BLACK,'serif',.697,.534)


def minardi(b, p, d, c, l, alt):
    dark, white, green = c['base'], c['second'], c['accent']
    if p == 'pod':
        top=curve((.02,.244),(.342,.055),(.801,.068),(1,.137))
        b.path([(0,0),(1,0)]+top[::-1],white)
        pin(b,top,green,.019)
        letter(b,'DOIMO',.619,.369,.475,.234,'black',white)
        letter(b,'INDUSTRIE MOBILI',.615,.585,.418,.057,'condensed',white)
        pin(b,[(.184,.658),(.98,.664)],green,.022)
        letter(b,'MoKador',.731,.774,.17,.111,'elegant',white)
        for i,s in enumerate(('GOODYEAR','Beta')):
            b.word(s,.474+i*.122,.897,.111,.048,'fast',white)
    elif p == 'deck':
        b.clear(white)
        b.path([(0,0),(.39,0),(.296,.376),(.08,.842),(0,1)],dark)
        pin(b,[(.392,0),(.304,.37),(.193,.664),(.084,.851)],green,.011)
    elif p == 'cover':
        top=[(.403,.348),(.937,.393),(1,.338)]
        b.path([(0,0),(1,0)]+top[::-1],white)
        pin(b,top,green,.023)
        letter(b,'BRUMS',.79,.215,.265,.182,'serif','#A42536')
        stack(b,[('MINETTI',.64,.261,.089,'fast',white),('TECNORUOTE',.736,.25,.056,'fast',white)],x=.558)
        letter(b,'BOSSINI',.838,.713,.181,.118,'narrow',white)
        b.mark('Ford',.323,.811,.136,.172)
    elif p == 'cockpit':
        letter(b,'BOSSINI',.266,.583,.177,.167,'narrow',white)
        letter(b,'VEGLIA',.862,.584,.206,.158,'serif',white)
    elif p == 'tub':
        ribbon(b,lambda x:.475-.831*x,0,.314,white,green)
        letter(b,'VEGLIA',.112,.21,.115,.084,'serif',white)
    elif p == 'sill':
        b.clear(white)
        container(b,.16,.4,.109,.195,'#C02032')
        letter(b,'IMPÉRIO',.43,.384,.393,.165,'serif','#982136')
        b.rect(.221,.506,.629,.528,dark)
        b.rect(0,.694,1,.754,dark)
        b.rect(0,.754,1,1,green)
        letter(b,'VERDE FORMULA',.412,.872,.711,.138,'fast',BLACK)
    elif p == 'nose':
        b.clear(dark)
        b.path([(0,.23),(.5,.18),(1,.23),(1,.468),(.5,.428),(0,.468)],white)
        pin(b,[(0,.468),(.5,.428),(1,.468)],green,.006)
        bib(b,d,.501,.298,.623,.107,'fast',dark)
        letter(b,'DOIMO',.502,.588,.626,.066,'black',white)
        letter(b,'VEGLIA',.504,.753,.604,.038,'serif',white)
        letter(b,'MINARDI',.507,.859,.469,.03,'fast',white)
    elif p == 'frontWing':
        b.path([(0,.104),(.86,.119),(.975,.591),(.802,.756),(.146,.72)],green)
        pin(b,[(.205,.527),(.5,.174),(.784,.527)],white,.034)
        letter(b,'FONDMETAL',.498,.598,.503,.163,'fast',white)
        b.rect(0,.753,1,1,dark)
        goodyear(b,.503,.874,.486,.142,YELLOW)
    elif p == 'frontEnd':
        container(b,.431,.578,.624,.339,WHITE,dark,.023)
        container(b,.453,.578,.552,.279,dark)
        letter(b,'BICOMET',.45,.585,.502,.207,'narrow',white)
    elif p == 'rearEnd':
        container(b,.496,.193,.827,.129,YELLOW)
        letter(b,'Moneta Uno',.497,.191,.729,.074,'elegant',BLACK)
        container(b,.491,.35,.811,.139,WHITE)
        letter(b,'AGIP',.488,.35,.489,.085,'serif',BLACK)
        bib(b,d,.478,.704,.546,.262,'black',white)
    elif p in ('flap','flapRear'):
        panel_text(b,'DOIMO',green,dark,'black',.699,.596)
    elif p == 'rearLogo':
        panel_text(b,'DOIMO',dark,white,'black',.67,.486)


def sauber(b, p, d, c, l, alt):
    blue, jade, yellow, dark = c['base'], c['second'], c['accent'], c['dark']
    if p == 'pod':
        b.path([(0,0),(.241,0),(.142,.26),(0,.383)],blue)
        letter(b,'PETRONAS',.621,.438,.591,.318,'black',BLACK,WHITE,outline=6)
        b.rect(0,.841,1,1,dark)
        letter(b,'brembo',.263,.917,.116,.063,'regular',WHITE)
        b.mark('Ford',.406,.916,.103,.119)
        letter(b,'ELECTRONICS',.577,.913,.162,.065,'fast',WHITE)
        goodyear(b,.816,.909,.204,.059)
    elif p == 'deck':
        b.clear(blue)
        b.path([(0,0),(.385,0),(.522,.265),(.718,.434),(.811,.626),(.935,.937),(1,1),(0,1)],'#28468D')
    elif p == 'sill':
        b.clear(blue)
        for i in range(9):
            x=i/9
            w=(.878-.754*x)/9
            z=.791-.476*x
            b.path([(x,0),(x+w,0),(x+w,z),(x,z)],jade)
            b.path([(x+.031,z),(x+w+.031,z),(x+w+.031,1),(x+.031,1)],jade)
        goodyear(b,.156,.919,.241,.077)
    elif p == 'tub':
        b.oval(.074,.27,.078,.115,blue)
        for i in range(7):
            b.rect(i*.024,.41,i*.024+.015-i*.0017,1,jade)
        b.path([(.847,0),(1,0),(1,1),(.89,1)],yellow)
        bull(b,.797,.431,.198,.408)
    elif p == 'cover':
        b.oval(.801,.288,.101,.238,yellow)
        bull(b,.672,.366,.361,.407)
        letter(b,'Red Bull',.65,.763,.483,.247,'black',RED,WHITE,outline=7)
        b.oval(.928,.642,.042,.101,WHITE)
        letter(b,'E',.928,.642,.052,.113,'black',RED)
    elif p == 'coverTop':
        b.clear(blue)
        b.mark('Ford',.533,.516,.637,.348)
    elif p == 'cockpit':
        b.oval(.46,.529,.172,.291,WHITE)
        b.oval(.46,.529,.164,.257,blue)
        letter(b,'Ford',.454,.524,.227,.287,'elegant',WHITE)
        letter(b,'powered',side(b,.458,.27),.598,.171,.096,'italic',WHITE)
        b.oval(.142,.376,.038,.129,WHITE)
        letter(b,'E',.141,.377,.039,.159,'black',RED)
    elif p == 'nose':
        b.rect(0,.791,1,1,yellow)
        b.rect(0,.201,1,.273,WHITE)
        for x in (.12,.892):
            b.rect(x-.014,.194,x+.014,.278,blue)
        letter(b,'Red Bull',.501,.237,.437,.039,'black',RED,WHITE)
        bib(b,d,.507,.439,.593,.1,'fast',RED,WHITE)
        b.mark('Ford',.5,.585,.446,.065)
        goodyear(b,.499,.702,.644,.043)
        bull(b,.5,.861,.359,.04,edge=None)
    elif p == 'frontWing':
        b.rect(0,.477,1,.491,blue)
        letter(b,'Bull' if b.left else 'Red',.501,.706,.748,.416,'bold',RED)
    elif p == 'frontFlap':
        b.clear(WHITE)
        bulls(b,.498,.504,.369,.791)
        return True
    elif p == 'frontEnd':
        container(b,.421,.577,.701,.488,WHITE)
        letter(b,'PETRONAS',.421,.493,.587,.157,'black',BLACK)
        letter(b,'MALAYSIA',.421,.68,.513,.11,'black',RED)
    elif p == 'rearEnd':
        petronas(b,.504,.18,.854,.089,logo=False)
        b.rect(0,.349,1,1,blue)
        bib(b,d,.512,.637,.568,.336,'fast',WHITE)
    elif p in ('flap','flapRear'):
        b.clear(WHITE)
        petronas(b,.5,.481,.864,.571)


def tyrrell(b, p, d, c, l, alt):
    white, navy, sky, dark = c['base'], c['second'], c['accent'], c['dark']
    if p == 'cover':
        b.path([(0,0),(.501,.146),(.29,.663),(.427,.968),(0,.953)],navy)
        letter(b,'YAMAHA',.27,.815,.26,.124,'serif',white)
        b.path([(.691,0),(.734,.156),(.794,.342),(.886,.337),(.717,.224)],navy)
    elif p == 'deck':
        b.path([(0,0),(.254,0),(.104,.774),(0,1)],navy)
    elif p == 'cockpit':
        path(b,[(0,0),(1,0),(.924,.512),((.868,.904),(.274,.929),(.079,.703)),(0,.435)],navy)
        path(b,[(0,0),(1,0),(.883,.186),((.768,.394),(.243,.337),(0,.13))],sky)
        mild(b,.513,.552,.721,.241,navy)
    elif p == 'sill':
        letter(b,'KOREAN',.391,.272,.62,.207,'serif',navy)
        circle(b,side(b,.391,-.157),.27,.095,'#3B8ABC')
        circle(b,side(b,.391,-.157),.226,.044,RED)
        letter(b,'AIR',side(b,.388,-.162),.568,.296,.228,'serif',navy)
    elif p == 'tub':
        b.path([(0,0),(.113,0),(.063,.249),(0,.298)],sky)
        letter(b,'MOTOROLA',.752,.329,.128,.139,'bold',dark)
    elif p == 'nose':
        b.path([(0,0),(1,0),(1,.061),(.509,.123),(0,.063)],sky)
        mild(b,.501,.153,.655,.041,navy)
        bib(b,d,.503,.596,.587,.109,'black',navy)
        letter(b,'MOTOROLA',.504,.729,.653,.039,'bold',dark)
        b.oval(.502,.831,.117,.022,navy)
        letter(b,'M',.502,.83,.143,.025,'fast',white)
    elif p == 'frontWing':
        path(b,[(0,.056),(.335,.079),((.579,.084),(.831,.606),(1,.49)),(1,.674),(.267,.404),(0,.39)],navy)
        pin(b,[(0,.404),(.29,.419),(.991,.698)],sky,.04)
    elif p == 'frontEnd':
        stack(b,[('CATAMARAN',.526,.663,.162,'fast',white),('WATCHES',.77,.501,.107,'bold',white)])
        b.rect(.126,.738,.225,.82,RED)
    elif p == 'rearEnd':
        b.path([(.29,.271),(.617,.084),(.838,.063),(.474,.279)],RED)
        letter(b,'FONDMETAL',.506,.221,.839,.09,'black',white)
        goodyear(b,.5,.423,.712,.047)
        bib(b,d,.552,.694,.651,.318,'black',white)


def williams(b, p, d, c, l, alt):
    blue, white, gold = c['base'], c['second'], c['accent']
    ink = c['dark']
    red = '#D22232'
    if p == 'pod':
        b.path([(0,0),(.447,0),(.277,1),(0,1)],white)
        for i, tone in enumerate((red,gold)):
            x=.237+.11*i
            b.path([(x-.209,1),(x-.156,1),(x+.09,0),(x+.054,0)],tone)
        letter(b,'Rothmans',.671,.393,.538,.354,'bold',white)
    elif p == 'coverTop':
        b.clear(blue)
        bib(b,d,.543,.492,.352,.744,'black',white)
    elif p == 'deck':
        b.clear(white)
        # Separate curved gold and red arcs flaring towards the tail
        for offset,tone in ((-.056,red),(-.012,white),(0,gold),(.068,white),(.079,blue)):
            rim=curve((.062,.971+offset),(.23,.412+offset),(.499,.204+offset),(.996,.096+offset),32)
            b.path(rim+[(1,1),(0,1)],tone)
        letter(b,'RENAULT',.797,.638,.203,.091,'serif',white,angle=11)
    elif p == 'cover':
        b.path([(0,0),(.293,.056),(.229,.301),(.045,1),(0,1)],blue)
        b.rect(0,.698,1,.941,blue)
        b.rect(0,.947,1,.969,gold)
        pin(b,[(.307,.406),(.783,.368),(.96,.329)],gold,.073)
        pin(b,[(.307,.392),(.783,.32),(.964,.269)],red,.025)
        letter(b,'Rothmans',.631,.551,.52,.219,'bold',blue)
        rothmans(b,.781,.234,.223,.201)
        letter(b,'RENAULT',.536,.807,.341,.142,'serif',white)
        elf(b,.837,.813,.206,.164,white)
    elif p == 'cockpit':
        b.clear(white)
        b.path([(0,0),(1,0),(1,.201),(.306,.488),(0,.44)],blue)
        elf(b,.351,.505,.261,.286,white)
        letter(b,'RENAULT',.646,.814,.308,.112,'serif',red)
    elif p == 'tub':
        b.clear(blue)
        b.path([(0,0),(.342,0),(.286,.241),(.101,.59),(0,.637)],white)
        pin(b,[(0,.655),(.12,.589),(.351,0)],gold,.082)
        pin(b,[(0,.599),(.106,.531),(.324,0)],red,.018)
        b.word('Rothmans',.798,.489,.137,.085,'serif',white)
    elif p == 'sill':
        b.clear(blue)
        pin(b,[(0,.048),(.914,.068)],gold,.047)
        container(b,.419,.519,.627,.327,white)
        letter(b,'SANYO',.42,.522,.511,.184,'fast',red)
    elif p == 'nose':
        b.rect(0,0,1,.328,white)
        b.rect(0,.231,1,.246,red)
        b.rect(0,.259,1,.314,gold)
        b.oval(.5,.18,.157,.015,blue)
        letter(b,'Williams',.5,.18,.255,.014,'fast',white)
        bib(b,d,.504,.407,.654,.089,'black',white)
        letter(b,'RENAULT',.499,.529,.721,.042,'serif',white)
        elf(b,.503,.633,.642,.083,white,False)
        b.oval(.499,.776,.254,.067,white)
        b.oval(.499,.774,.228,.057,'#138A61')
        b.oval(.499,.772,.21,.044,red)
        letter(b,'Faber',.501,.769,.351,.042,'serif',white)
        stack(b,[('MAGNETI',.892,.439,.021,'fast',white),('MARELLI',.919,.442,.021,'fast',white)])
        renault(b,.498,.973,.128,.035,gold,'#715539')
    elif p == 'frontWing':
        b.rect(0,0,1,.337,ink)
        goodyear(b,.517,.253,.441,.122)
        letter(b,'SANYO',.484,.547,.582,.206,'fast',red)
        letter(b,'Rothmans',.5,.801,.687,.206,'round',blue)
    elif p == 'frontFlap':
        b.clear(ink)
        rothmans(b,.528,.493,.438,.887)
        return True
    elif p == 'frontEnd':
        letter(b,'SONAX',.429,.587,.642,.354,'black','#AA1230')
    elif p == 'rearEnd':
        goodyear(b,.483,.113,.758,.051)
        elf(b,.506,.313,.747,.208,white,False)
        bib(b,d,.547,.691,.702,.321,'black',white)
    elif p in ('flap','flapRear'):
        panel_text(b,'Rothmans',white,blue,'round',.886,.707)
    elif p == 'rearLogo':
        panel_text(b,'Rothmans',blue,white,'serif',.471,.407)


def benetton(b, p, d, c, l, alt):
    """Alesi at Barcelona. The solid green inset precedes the Prince panel."""
    from .marks import gradient
    blue, mid, light = '#12173D', '#285290', '#8ED3F5'
    white, green = c['base'], '#126046'
    if p == 'pod':
        gradient(b, '#4178AD', blue, 0, .66)
        b.rect(0,.66,1,1,blue)
        path(b,[(.227,.622),(.32,.259),(.475,.097),(.685,.06),
                ((.704,.061),(.724,.086),(.724,.179)),(.724,.746),
                (.246,.723),((.195,.701),(.19,.674),(.227,.622))],white)
        path(b,[(.235,.626),(.331,.286),(.485,.121),(.669,.092),
                ((.691,.089),(.705,.108),(.705,.184)),(.706,.71),
                (.245,.696),((.21,.689),(.21,.663),(.235,.626))],green)
        letter(b,'BENETTON',.536,.313,.294,.158,'narrow',white)
        letter(b,'SPORTSYSTEM',.479,.545,.415,.179,'narrow',white)
        letter(b,'MILD',.832,.233,.15,.174,'bold',white,blue)
        letter(b,'SEVEN',.828,.473,.175,.183,'bold',white,blue)
        for i,(name,face,w) in enumerate((('brembo','bold',.082),('Typhoon','italic',.119),('COMPAQ','fast',.121))):
            letter(b,name,side(b,.5,.133*(i-1)),.795,w,.081,face,white)
    elif p == 'deck':
        b.clear(mid)
        for y,ink in ((.035,'#259861'),(.21,'#FDD54A'),(.385,'#DA362D')):
            path(b,[(.035,y+.24),((.2,y+.136),(.403,y-.066),(.553,y+.018)),
                    ((.62,y+.052),(.526,y+.153),(.454,y+.155)),(.06,y+.42)],white)
            path(b,[(.064,y+.249),((.2,y+.159),(.418,y-.044),(.54,y+.033)),
                    ((.59,y+.055),(.505,y+.126),(.451,y+.132)),(.07,y+.382)],ink)
        path(b,[(.568,0),(1,0),(1,.666),(.735,.826),(.71,.232)],white)
        mild(b,.854,.413,.225,.21,blue)
    elif p == 'cover':
        gradient(b,light,mid,.007,.625)
        b.rect(0,.625,1,1,blue)
        pin(b,[(0,.603),(.918,.622),(.986,.545)],white,.019)
        path(b,[(.784,0),(1,0),(1,1),(.874,1),((.806,.891),(.854,.244),(.784,0))],white)
        letter(b,'MILD',.692,.286,.19,.169,'italic',white,blue)
        letter(b,'SEVEN',.652,.482,.263,.165,'italic',white,blue)
        letter(b,'RENAULT',.474,.749,.269,.145,'serif',white)
        elf(b,.706,.748,.175,.174,white)
        letter(b,'Cesare Paciotti',.915,.749,.152,.073,'serif',BLUE)
    elif p == 'coverTop':
        b.clear(blue)
        marelli(b,.471,.505,.581,.455,white)
    elif p == 'cockpit':
        b.clear(white)
        letter(b,'Cesare Paciotti',.36,.511,.394,.153,'serif',blue)
        letter(b,'A L E S I',.726,.509,.162,.085,'bold',blue)
        for i,ink in enumerate((mid,white,RED)):
            b.rect(.573+.017*i,.459,.591+.017*i,.572,ink)
    elif p == 'sill':
        b.clear(white)
        path(b,[(0,.563),(.251,.572),(.462,.443),(1,.419),(1,1),(0,1)],blue)
        letter(b,'KINGFISHER',.452,.202,.759,.216,'serif','#612238')
        container(b,.449,.368,.476,.096,'#F3CC69')
        letter(b,'PREMIUM LAGER',.452,.366,.438,.087,'black',blue)
        letter(b,'HYPE',.384,.737,.643,.331,'fast',white,'#8E2434',outline=5)
    elif p == 'tub':
        gradient(b,light,mid,0,.79)
        b.rect(0,.79,1,1,mid)
        path(b,[(0,0),(.399,0),((.436,.285),(.347,.78),(.259,1)),(0,1)],white)
        path(b,[(.39,0),(.475,0),((.467,.334),(.41,.761),(.305,1)),(.222,1),
                ((.313,.683),(.38,.281),(.39,0))],blue)
        path(b,[(.959,0),(1,0),(1,1),(.974,1)],RED)
        mild(b,.723,.356,.232,.134,mid)
        letter(b,'APE',.728,.543,.098,.142,'black',white,blue)
        container(b,.724,.745,.139,.149,mid,white,.008)
        letter(b,'SCHÜSSMETALL',.724,.742,.128,.09,'narrow',white)
    elif p == 'nose':
        b.clear(white)
        b.rect(0,.413,1,1,light)
        path(b,[(0,.363),(.5,.404),(1,.363),(1,.443),(.5,.475),(0,.443)],blue)
        b.rect(0,.971,1,1,RED)
        container(b,.5,.177,.634,.047,'#C62B36')
        letter(b,'Kick-Off',.5,.178,.55,.033,'serif',white)
        letter(b,'P.I.S.A.',.5,.249,.653,.049,'black',blue)
        bib(b,d,.5,.526,.81,.128,'fast',white,blue)
        elf(b,.496,.726,.514,.064,white)
        mild(b,.497,.861,.891,.049,mid)
    elif p == 'frontWing':
        b.clear(white)
        for x in (.064,.774):
            container(b,x,.726,.1,.152,'#E83D42')
    elif p == 'frontFlap':
        b.clear(light)
        mild(b,.489,.503,.806,.49,mid)
        return True
    elif p == 'frontEnd':
        gradient(b,'#57ACDB',blue)
        mild(b,.477,.591,.71,.216,mid)
    elif p == 'rearEnd':
        b.clear(blue)
        for i in range(3):
            x=.224+.166*i
            b.path([(x,.291),(x+.199,.154),(x+.295,.154),(x+.106,.291)],('#A73331','#DC4845','#F3B643')[i])
        letter(b,'FONDMETAL',.494,.312,.768,.079,'black',white,blue)
        letter(b,'RACING',.507,.396,.346,.044,'fast',white)
        bib(b,d,.486,.678,.568,.237,'black',white)
    elif p in ('flap','flapRear','rearLogo'):
        b.clear(blue)
        mild(b,.498,.484,.881,.583,mid)


ARTISTS = {
    '1996-benetton-b196': benetton,
    '1996-ferrari-f310': ferrari,
    '1996-footwork-fa17': footwork,
    '1996-forti-fg01b': forti,
    '1996-forti-fg03': forti,
    '1996-jordan-196': jordan,
    '1996-ligier-js43': ligier,
    '1996-mclaren-mp4-11': mclaren,
    '1996-mclaren-mp4-11b': mclaren,
    '1996-minardi-m195b': minardi,
    '1996-sauber-c15': sauber,
    '1996-tyrrell-024': tyrrell,
    '1996-williams-fw18': williams,
}


def draw(b, part, d, c, l, alternate):
    return paint(ARTISTS, b, part, d, c, l, alternate)
