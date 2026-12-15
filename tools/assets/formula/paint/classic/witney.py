"""Benetton. El B191B conserva la nariz verde y los pontones azules.
El B192 comparte amarillo y F1 Ford pero cambia los dos grandes paños y
rotula la trasera en negro. Los B193 se distinguen también por los flaps.
"""
from paint.classic.craft import (text, stripe, field, lockup, flag_name, killswitch,
                                 ovalbox)
from paint.classic.marks import (Patch, IVORY, INK, RED, BLUE, number, ford, mobil,
                                 gy, camel_type, camel, box)
from paint.classic.partners import (pirelli, autopolis, benetton_word, elf)


def united(b,x,y,w,h,green,sport=False):
    ovalbox(b,x,y,w,h,IVORY,.043)
    ovalbox(b,x,y,w*.967,h*.921,green,.029)
    text(b,'BENETTON' if sport else 'UNITED COLORS',x,y-h*.196,w*(.746 if sport else .893),
         .291*h,IVORY,'bold')
    text(b,'SPORTSYSTEM' if sport else 'OF BENETTON.',x,y+h*.192,w*.885,h*.288,
         IVORY,'black' if sport else 'bold')


def carnival(b,x,y,w,h,blue,background):
    # La C de los Benetton desciende por debajo del arco.
    q=Patch(b,x,y,w,h)
    q.oval(.108,.608,.108,.379,blue)
    q.oval(.128,.611,.07,.208,background)
    q.path([(.093,.102),(.195,.183),(.23,.463),(.108,.39)],background)
    for k,i,j,ww,hh in [('A',.279,.497,.221,.688),('M',.514,.396,.279,.744),
                        ('E',.749,.477,.183,.706),('L',.914,.618,.161,.733)]:
        q.type(k,i,j,ww,hh,'black',blue)


def sport_badge(b,x,y,w,h,blue):
    q=Patch(b,x,y,w,h)
    q.rect(0,0,1,1,'#F9FAF4')
    q.type('Sport',.505,.411,.921,.714,'elegant',blue)
    q.type('SYSTEM',.532,.884,.611,.174,'bold',blue)


def sanyo_red(b,x,y,w,h):
    ovalbox(b,x,y,w,h,IVORY,.097)
    text(b,'SANYO',x,y,w*.872,h*.682,'#BB1231','bold')


def oval_ford(b,x,y,w,h):
    ford(b,x,y,w,h)
    text(b,'F O R D   M O T O R   C O M P A N Y',x,y+.648*h,w*.818,h*.109,IVORY,'regular')


def polti(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.path([(.016,.413),(.16,.095),(.44,.07),(.488,.202),
            (.619,.077),(.996,.1),(.968,.9),(.026,.948)],RED)
    q.type('POLTI',.488,.616,.889,.633,'narrow',IVORY)
    q.oval(.494,.194,.072,.191,IVORY)
    q.oval(.494,.191,.047,.137,RED)


def sweet(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    edge=[(.017,.119),(.239,.282),(.4,.212),(.607,.205),(.769,.288),(.967,.079),
          (.989,.941),(.731,.779),(.513,.866),(.239,.803),(.011,.941)]
    q.path(edge,'#B11234')
    q.path(edge+[edge[0]],IVORY,.029)
    q.type('Sula',.515,.516,.52,.444,'elegant',IVORY)
    q.path([(.206,.272),(.267,.457),(.222,.812)],IVORY,.021)
    q.path([(.816,.269),(.733,.464),(.781,.839)],IVORY,.021)


def knit(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    for path,col in (
        ([(.07,.811),(.162,.697),(.51,.912),(.88,.464),(.96,.565)],'#216BB4'),
        ([(.046,.463),(.115,.396),(.841,.811),(.813,.91)],'#00AC7F'),
        ([(.82,.848),(.68,.655),(.296,.35),(.257,.203),(.317,.101),(.444,.046),
          (.62,.102),(.719,.231),(.678,.349),(.347,.551),(.171,.838)],'#E45944'),
        ([(.162,.818),(.351,.621),(.637,.424),(.721,.281),(.665,.121),(.502,.079),
          (.344,.137),(.256,.235),(.277,.349),(.371,.473),(.635,.58),(.89,.789)],'#F4C924')
    ):
        q.path(path,IVORY,.141)
        q.path(path,col,.094)


def reporter(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.path([(.013,.456),(.045,.147),(.171,.061),(.219,.769),(.063,.939)],ink)
    q.path([(.053,.468),(.177,.399),(.19,.674),(.08,.721)],'#EEC236')
    q.type('Reporter',.629,.45,.704,.611,'serif',ink)
    q.path([(.431,.879),(.877,.879)],ink,.041)


def ben91(b,p,d,c):
    early=d.id.endswith('190b')
    carry=d.id.endswith('191b')
    yellow,blue,green,black=d.art['colors']
    if p=='pod':
        b.clear(blue)
        if carry:
            united(b,.531,.57,.327,.423,green)
            knit(b,.808,.48,.171,.621)
        elif early:
            autopolis(b,.608,.533,.543,.541)
        else:
            autopolis(b,.813,.525,.324,.376)
        b.rect(.071,.951,.998,.991,black)
    elif p=='deck':
        b.clear(blue)
        if carry:
            united(b,.553,.649,.343,.337,green)
        else:
            autopolis(b,.552,.594,.416,.313)
        ford(b,.857,.564,.153,.231)
    elif p=='cover':
        b.clear(yellow)
        carnival(b,.631 if carry else .649,.412,.419,.226,blue,yellow)
        if carry:
            camel(b,.837,.214,.086,.128,blue)
        else:
            camel(b,.656,.583,.104,.125,blue)
        b.rect(.494,.661,.843,.849,IVORY)
        mobil(b,.651,.751,.307,.136,True,blue)
        if carry:
            ford(b,.395,.746,.161,.124)
        gyard=blue if carry else black
        text(b,'FORD',.391,.876,.082,.039,gyard)
    elif p=='cockpit':
        b.clear(yellow)
        if early:
            flag_name(b,'N. PIQUET',['#189051',yellow,blue],.246,.31,.173,.066,blue)
        elif not carry:
            text(b,'PIRELLI',.839,.437,.202,.084,blue,'fast')
        if carry:
            carnival(b,.749,.412,.389,.132,blue,yellow)
            camel(b,.752,.582,.091,.143,blue)
        killswitch(b,.391,.389,.036,.129)
    elif p=='tub':
        b.clear(yellow)
        if not carry:
            united(b,.107,.342,.203,.259,green)
            text(b,'M E T A L',.074,.678,.157,.089,blue,'bold',-43)
            text(b,'LEGGERE',.113,.744,.149,.081,blue,'bold',-43)
        else:
            united(b,.132,.344,.223,.201,green)
            q=Patch(b,.105,.641,.118,.313)
            q.type('U',.237,.307,.456,.609,'bold',blue)
            q.type('SEN',.727,.415,.518,.352,'bold',blue)
            q.type('440',.516,.813,.917,.459,'black',blue)
            text(b,'ONDA',.327,.161,.102,.056,blue,'bold',-27)
        b.path([(.398,.108),(.519,.0),(.687,.0),(.47,.329)],blue)
        b.path([(.638,0),(.978,.0),(.922,.686),(.664,.713),(.44,.304)],green)
        text(b,'AUTOPOLIS' if not carry else 'BENETTON',.705,.351,.241,.077,IVORY,'bold')
    elif p=='nose':
        b.clear(yellow)
        carline=[(0,.438),(.274,.391),(.514,.376),(.774,.391),(1,.438)]
        field(b,carline,blue)
        field(b,[(x,y+.101) for x,y in carline],green)
        if early:
            text(b,'CAMEL',.498,.159,.528,.049,blue,'black')
        else:
            lockup(b,carnival,.501,.171,1.102,.067,-90,blue,yellow)
        if carry:
            text(b,'UNITED COLORS',.498,.441,.931,.028,IVORY)
            text(b,'OF BENETTON.',.501,.471,.793,.026,IVORY)
        else:
            autopolis(b,.5,.443,.952,.053)
        ford(b,.5,.559,.583,.074)
        b.rect(.186,.622,.81,.689,IVORY)
        mobil(b,.496,.659,.55,.051,True)
        number(b,d.number,.499,.793,.772,.141,IVORY)
        b.path([(0,.956),(.498,.902),(1,.953),(1,1),(0,1)],yellow)
    elif p=='coverTop' and carry:
        b.clear(yellow)
        for x in (.238,.762):
            carnival(b,x,.49,.332,.666,blue,yellow)
    elif p=='fin' and carry:
        b.clear(yellow)
        text(b,'L p r',.532,.454,.696,.299,blue,'black')
    elif p=='frontEnd':
        b.clear(yellow)
        carnival(b,.395,.658 if carry else .587,.663,.319 if carry else .411,blue,yellow)
    elif p=='frontWing':
        b.clear(yellow)
        carnival(b,.491,.582,.644,.413,blue,yellow)
        camel(b,.502,.872,.158,.176,blue)
    elif p=='frontFlap':
        b.clear(IVORY)
        sanyo_red(b,.503,.479,.744,.634)
        return True
    elif p=='rearEnd':
        b.clear(yellow if carry else blue)
        if carry:
            sanyo_red(b,.501,.143,.869,.172)
            reporter(b,.462,.305,.721,.161,black)
            gy(b,.46,.429,.634,.046,blue)
        else:
            pirelli(b,.488,.121,.762,.083)
            b.rect(.059,.19,.936,.312,yellow)
            carnival(b,.491,.246,.694,.099,blue,yellow)
            ford(b,.493,.438,.643,.18)
        number(b,d.number,.52,.662,.551,.199,blue if carry else IVORY,'narrow')
    elif p in ('flap','flapRear'):
        b.clear(yellow if carry else blue)
        if carry:
            if p=='flap':
                carnival(b,.502,.488,.806,.817,blue,yellow)
            else:
                text(b,'BENETTON',.5,.511,.761,.655,black,'regular')
        else:
            autopolis(b,.502,.497,.852,.598)
    elif p=='rearLogo':
        b.clear(black)
        benetton_word(b,.322,.484,.343,.512)
        text(b,'powered by',.597,.604,.168,.184,IVORY,'italic')
        ford(b,.784,.521,.183,.519)


def ben92_93(b,p,d,c):
    kyalami=d.id.endswith('193')
    bspec=d.id.endswith('193b')
    later=kyalami or bspec
    yellow,green,blue,black=d.art['colors']
    if p=='pod':
        b.clear(green)
        if bspec:
            ovalbox(b,.567,.492,.505,.558,IVORY,.053)
            ovalbox(b,.567,.492,.491,.517,green,.047)
            text(b,'NORDICA',.565,.486,.451,.269,IVORY,'fast')
            b.rect(.372,.791,.569,.882,IVORY)
            text(b,'ellesse',.466,.83,.143,.052,blue,'serif')
        else:
            united(b,.648 if kyalami else .617,.476,.538 if kyalami else .541,
                   .634 if kyalami else .609,green,kyalami)
        b.rect(.119,.929,.993,1,black)
        if later:
            b.rect(.137,.866,.999,.921,yellow)
            gy(b,.653,.955,.185,.054,IVORY)
    elif p=='deck':
        b.clear(green)
        b.path([(0,0),(.851,0),(.469,.145),(.161,.224),(0,.328)],yellow)
        if later:
            ford(b,.874,.713,.166,.183)
        else:
            b.rect(.34,.009,.843,.043,IVORY)
    elif p=='cover':
        b.clear(yellow)
        field(b,[(0,.879),(.257,.903),(.54,.861),(.731,.889),(1,.944)],green)
        if later:
            carnival(b,.649,.427,.414,.21,blue,yellow)
            camel(b,.633,.565,.095,.113,blue)
            ford(b,.311 if kyalami else .393,.68,.149,.124)
            if bspec:
                box(b,'elf',.846,.196,.137,.113,blue,IVORY,'black')
                text(b,'CHAMPION',.832,.657,.121,.058,blue,'bold')
            else:
                box(b,'DENIM',.536,.693,.217,.132,blue,IVORY,'serif')
                box(b,'elf',.748,.691,.151,.133,blue,IVORY,'black')
                text(b,'SPORTSYSTEM',.494,.798,.183,.042,blue,'bold')
        else:
            carnival(b,.672,.355,.389,.177,blue,yellow)
            camel(b,.686,.527,.087,.134,blue)
            b.rect(.488,.611,.791,.772,IVORY)
            mobil(b,.643,.686,.281,.124,True)
            ford(b,.374,.647,.144,.137)
    elif p=='cockpit':
        b.clear(yellow)
        field(b,[(0,.519),(.435,.586),(.662,.454),(1,.171)],green)
        killswitch(b,.411,.338,.036,.111)
        if later:
            text(b,'DENIM',.837,.554,.136,.074,IVORY,'serif')
    elif p=='tub':
        b.clear(green)
        field(b,[(0,.843),(.109,.863),(.292,.702),(.494,.538),(.82,.11),(1,.032)],yellow)
        b.path([(.397,.03),(.537,.0),(.394,.895),(.293,.831)],blue)
        text(b,'BENETTON',.681,.288,.205,.083,blue)
        if not later:
            text(b,'U',.059,.457,.067,.187,IVORY)
            text(b,'440',.088,.632,.104,.129,IVORY,'black')
        elif kyalami:
            sweet(b,.11,.256,.213,.25)
    elif p=='sill' and bspec:
        b.clear(green)
        sweet(b,.467,.326,.697,.363)
        box(b,'DENIM',.434,.676,.365,.122,IVORY,blue,'serif')
    elif p=='nose':
        b.clear(yellow)
        b.path([(.142,0),(.858,0),(.864,.347),(.671,.396),(.29,.393),(.108,.329)],green)
        b.rect(.416,.075,.584,.271,yellow)
        lockup(b,carnival,.501,.177,.849,.023,-90,blue,yellow)
        ford(b,.5,.345,.479,.068)
        dashes=[(0,.475),(.229,.453),(.5,.444),(.756,.453),(1,.475)]
        stripe(b,dashes,.099,blue)
        text(b,'FORD' if later else 'Benetton',.498,.503,.844,.062,IVORY,'fast')
        if later:
            text(b,'CAMEL',.5,.616,.566,.045,blue,'black')
            number(b,d.number,.5,.838,.833,.155,blue,'black')
            box(b,'DENIM',.503,.69,.631,.052,blue,IVORY,'serif')
        else:
            mobil(b,.498,.634,.623,.059,True)
            number(b,d.number,.492,.787,.714,.137,blue,'bold')
        b.rect(.258,.954,.74,.971,blue)
    elif p=='frontEnd':
        b.clear(yellow)
        if later:
            camel(b,.411,.623,.432,.579,blue)
        else:
            carnival(b,.446,.646,.598,.352,blue,yellow)
    elif p=='frontWing':
        b.clear(yellow)
        carnival(b,.497,.612,.478,.318,blue,yellow)
        camel(b,.499,.827,.103,.131,blue)
    elif p=='frontFlap':
        if later:
            b.clear(yellow if bspec else green)
            gy(b,.531,.537,.722,.333,blue if bspec else IVORY)
            if bspec:
                polti(b,.494,.193,.231,.2)
        else:
            b.clear(IVORY)
            sanyo_red(b,.503,.509,.796,.698)
        return True
    elif p=='rearEnd':
        b.clear(yellow)
        if later:
            polti(b,.487,.23,.678,.161)
            text(b,'BBS',.476,.388,.448,.081,blue,'fast')
            gy(b,.488,.488,.682,.053,blue)
        else:
            sanyo_red(b,.505,.153,.9,.188)
            sport_badge(b,.495,.332,.737,.136,blue)
            gy(b,.469,.476,.79,.07,blue)
        number(b,d.number,.499,.627,.571,.213,blue,'narrow')
    elif p in ('flap','flapRear'):
        b.clear(yellow)
        if p=='flap' or later:
            carnival(b,.501,.473,.813,.749,blue,yellow)
        else:
            text(b,'BENETTON',.5,.531,.783,.609,black,'regular')
    elif p=='rearLogo':
        b.clear(yellow)
        text(b,'BENETTON',.286,.48,.327,.456,black)
        text(b,'POWERED BY',.596,.535,.224,.354,black)
        ford(b,.803,.499,.153,.544)


def mild(b,x,y,w,h,sky,navy,stacked=True):
    q=Patch(b,x,y,w,h)
    if stacked:
        q.type('MILD',.495,.242,.852,.391,'serif',IVORY,navy,5)
        q.type('SEVEN',.5,.759,.97,.416,'serif',IVORY,navy,5)
    else:
        q.type('MILD SEVEN',.5,.53,.974,.849,'serif',IVORY,navy,6)


def bitburger(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    green='#034A39'
    q.type('Bitburger',.509,.507,.986,.876,'serif',green)
    for u in (.032,.23,.334,.487,.597,.704,.884,.934):
        q.path([(u,.232),(u+.037,.162),(u+.052,.301),(u+.016,.437)],green)
    q.path([(.062,.936),(.84,.923),(.872,.878),(.879,.918),(.071,.973)],green)


def b195(b,p,d,c):
    sky,navy,yellow,dark=d.art['colors']
    deep='#242C68'
    if p=='pod':
        b.clear(yellow)
        bitburger(b,.622,.393,.614,.514)
        text(b,'PREMIUM BEER',.557,.725,.216,.063,'#034A39')
        b.rect(0,.824,1,1,dark)
        gy(b,.458,.896,.136,.054,IVORY)
        text(b,'Kickers',.611,.912,.125,.061,IVORY,'serif')
        text(b,'BBS',.794,.91,.085,.066,IVORY,'fast')
    elif p=='deck':
        b.clear(navy)
        b.path([(0,.678),(.419,.489),(.65,.374),(.857,.397),(1,.701),(1,0),(0,0)],sky)
        b.path([(.15,.16),(.644,.303),(.99,.471),(.89,.627),(.479,.543)],IVORY)
        text(b,'RENAULT',.712,.418,.289,.106,navy,'serif',-8)
        text(b,'Kickers',.815,.744,.151,.093,IVORY,'serif')
    elif p=='cover':
        b.clear(sky)
        field(b,[(0,.226),(.373,.459),(.57,.393),(.89,.477),(1,.561)],deep)
        field(b,[(0,.691),(.53,.683),(.814,.747),(1,.721)],navy)
        mild(b,.642,.414,.366,.422,sky,deep)
        b.rect(.211,.697,.886,.862,IVORY)
        text(b,'RENAULT',.423,.773,.351,.117,navy,'serif')
        elf(b,.743,.777,.219,.136,navy,True)
        b.oval(.863,.357,.037,.068,IVORY)
        b.oval(.863,.357,.028,.054,RED)
        b.oval(.863,.357,.023,.047,IVORY)
    elif p=='cockpit':
        b.clear(navy)
        killswitch(b,.595,.27,.046,.169)
    elif p=='sill':
        b.clear(navy)
        b.path([(.498,0),(1,.03),(1,1),(.593,.979),(.506,.726),(.453,.434)],IVORY)
        mild(b,.233,.409,.402,.435,sky,deep)
        text(b,'RENAULT',.736,.338,.443,.142,deep,'serif')
        text(b,'RENAULT',.748,.698,.439,.158,deep,'serif')
        gy(b,.227,.792,.398,.086,IVORY)
    elif p=='tub':
        b.clear(navy)
        b.path([(0,0),(1,0),(1,.645),(.689,.474),(.534,.428),(.285,0)],sky)
        text(b,'Kickers',.135,.268,.175,.094,IVORY,'serif')
        elf(b,.783,.335,.106,.141)
        mild(b,.901,.126,.176,.088,sky,navy,False)
        b.rect(.974,0,1,.504,RED)
    elif p=='nose':
        b.clear(IVORY)
        b.path([(0,.365),(.321,.32),(.719,.309),(1,.285),(1,1),(0,1)],deep)
        b.path([(0,.615),(.423,.636),(.696,.613),(1,.544),(1,1),(0,1)],sky)
        united(b,.5,.143,.616,.064,'#139749')
        box(b,'Kickers',.505,.251,.554,.061,IVORY,RED,'serif')
        elf(b,.502,.395,.571,.074)
        number(b,d.number,.49,.539,.779,.141,IVORY,'bold')
        mild(b,.507,.747,.734,.098,sky,deep)
        b.rect(.0,.936,1,.966,RED)
    elif p=='frontEnd':
        b.clear(navy)
        mild(b,.426,.622,.677,.231,sky,deep,False)
    elif p=='frontWing':
        b.clear(IVORY)
        gy(b,.502,.447,.64,.206,navy)
        b.rect(0,.885,.998,.952,RED)
    elif p=='frontFlap':
        b.clear(navy)
        mild(b,.51,.481,.922,.449,sky,deep,False)
        return True
    elif p=='rearEnd':
        b.clear(deep)
        united(b,.505,.201,.876,.232,'#0E9743')
        number(b,d.number,.519,.597,.831,.328,IVORY,'bold')
    elif p in ('flap','flapRear'):
        b.clear(navy)
        mild(b,.5,.511,.898,.77,sky,deep,False)
    elif p=='rearWing':
        b.clear(navy)
    elif p=='rearLogo':
        b.clear(navy)
        text(b,'RENAULT',.5,.512,.611,.598,IVORY,'serif')
