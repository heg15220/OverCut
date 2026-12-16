"""1999 • split BAR 01, high noses and the second Jordan hornet."""

from math import cos, sin

from livery import blend, pin, ribbon

from .y1998 import woodpecker
from .jordan import hornet_late, mandible
from .marks import (
    BLACK, BLUE, RED, WHITE, YELLOW, agip, bib, bic, bridgestone, bull, bulls,
    castrol, circle, container, d2, fedex, fiat, fondmetal,
    gradient, hexagon, hp_early, korean, letter, lucky, marelli, mastercard,
    mild, mobil, packet, paint, panel_text, path, playlife, roo, sauber_sun,
    scuderia, shell, side, silver_flash, stack, star, tartan, teleglobe, telefonica,
    tic_tac, tim, west, winfield, zepter,
)


def three_fives(b, x, y, w, h):
    """Broad flag serif, hooked bowl and a narrow blue offset shadow."""
    for off, col in ((.035, '#102254'), (0, '#F9CD3C')):
        for k in (-1, 0, 1):
            def at(u, v):
                return side(b, x, (k*.334+off/2+(u-.5)*.321)*w), y+(v-.5+off)*h
            path(b, [at(.21,0), at(1,0), at(.854,.213), at(.325,.213),
                     at(.285,.325), (at(.86,.194), at(1.13,.586), at(.737,.901)),
                     (at(.556,1.08), at(-.023,1.056), at(.008,.792)),
                     (at(.02,.579), at(.344,.554), at(.355,.735)),
                     (at(.371,.811), at(.286,.827), at(.273,.864)),
                     (at(.498,1.018), at(.746,.495), at(.48,.445)),
                     (at(.334,.402), at(.213,.442), at(.081,.524))], col)


def red_quills(b, x, y, w, h, flip=False):
    """Layered red, wine and black brush strokes trailing the target on the 01."""
    def at(u, v):
        return x+w*u, y+h*(1-v if flip else v)
    for i, span in reversed(list(enumerate((1,.884,.77,.695,.599,.455)))):
        a, t = .097*i, .061*i
        path(b,[at(.0,t), (at(.25,t+.052), at(.47,.344+a), at(span,.272+a)),
                (at(span+.047,.411+a), at(span-.025,.525+a), at(.104,t+.121)),
                at(.019,t+.056)],'#391929')
        path(b,[at(.0,t), (at(.271,t+.114), at(.466,.415+a), at(span-.013,.308+a)),
                (at(span+.015,.48+a), at(.338,t+.261), at(.086,t+.063))], '#BC1323')
        path(b,[at(.04,t+.019), (at(.29,t+.1), at(.43,.412+a), at(span-.028,.338+a)),
                (at(span,.464+a), at(.5,t+.315), at(.04,t+.019))], '#EE453E')


def zip_nose(b):
    """Both atlas halves see identical teeth and a single centred articulated slider."""
    b.clear(WHITE)
    path(b, [(0,0),(.49,0),(.5,.573),(.484,.612),(.29,.647),(.0,.679)], '#173685')
    path(b, [(0,.674),(.334,.635),(.51,.586),(.758,.646),(1,.667)], '#9B7F45', .006)
    for j in range(32):
        a = j*.0181
        for sign in (-1,1):
            y = a+(.008 if sign==1 else 0)
            x = .5+(.006+.019*(1-y/.58))*sign
            b.path([(x,y), (x+.058*sign,y), (x+.049*sign,y+.011),
                    (x+.001*sign,y+.009), (x-.012*sign,y+.006)],'#604D22')
            b.rect(x,y+.002,x+.044*sign,y+.007,'#E7B73A')
            b.rect(x,y+.002,x+.019*sign,y+.005,'#FFEF9F')
    for k in (-1,1):
        for j in range(11):
            a=.57+.0099*j
            x=.5+k*(.066+.038*j)
            b.rect(x-.014, a, x+.014, a+.014, '#695214')
            b.rect(x-.012, a+.003, x+.012, a+.012, '#FBD561')
    b.path([(.468,.522), (.532,.522),(.606,.587),(.5,.615),(.394,.587)],'#826D36')
    b.path([(.477,.528), (.523,.528),(.582,.586),(.5,.606),(.418,.586)],'#EABC36')
    container(b,.5,.534,.085,.098,'#936A33')
    container(b,.5,.53,.056,.088,'#FDD54D')
    b.rect(.487,.496,.513,.511,'#775737')
    b.rect(.487,.553,.513,.568,'#B58632')


def bar(b,p,d,c,l,alt):
    """Pilot's right is 555 blue. The rear aerofoils span both atlases in blue."""
    blue, dark, yellow = '#173685', '#122663', '#F6C72F'
    ink = WHITE if alt else BLACK
    if p=='pod':
        if alt:
            gradient(b, '#2761B0', blue,0,.33)
            gradient(b, blue, '#151B44',.46,1)
            three_fives(b,.611,.472,.491,.51)
        else:
            red_quills(b,.817,.032,-.71,.96)
            lucky(b,.751,.482,.243,.957,tilt=-14)
    elif p=='deck':
        if alt:
            gradient(b, '#182461', '#215EAC',.0,.62)
            gradient(b, '#215EAC', '#2761B0',.62,1)
        else:
            red_quills(b, .98,.037,-.75,.975)
            lucky(b,.784,1.045,.251,.669,tilt=-14)
    elif p=='cover':
        if alt:
            path(b,[(0,.86), ((.194,.855),(.582,.753),(1,1.035)),(1,1),(0,1)],'#70C5EF')
            path(b,[(0,.91), ((.191,.758),(.635,.694),(1,.931)),
                    ((.624,.772),(.28,.934),(.0,.942))], yellow)
        else:
            red_quills(b,.978,.752,-.858,.278)
            path(b,[(1,0),(.84,0),(.882,.191),(.831,.244),(.929,.321),(.917,.45),
                    (1,.62)],'#B11C25')
        teleglobe(b,.634,.563,.405,.216,ink)
        circle(b,.879,.566,.062,WHITE)
        letter(b,'E',.879,.566,.026,.072,'black',RED)
        # Teeth run from the roll hoop down to the trailing edge.
        for j in range(56):
            x=.036+j*.0152
            y=.913-.942*(x/.877)**1.11
            b.path([(x,y),(x+.012,y-.012),(x+.016,y+.014),(x+.004,y+.027)],'#EFBD4A')
    elif p=='cockpit':
        if alt:
            ribbon(b,lambda x: .132+.626*x,.0,.117,'#7CC4EA',yellow)
        else:
            red_quills(b,-.12,-.05,1.23,1.16)
    elif p=='sill':
        if alt:
            ribbon(b,lambda x:.17+.357*x,0,.115,'#84CEF0',yellow)
        else:
            path(b,[(.008,.013),(.721,.209),(.56,.84),(.0,.77)],'#251C25')
            path(b,[(.024,.048),(.6,.249),(.481,.784),(.04,.671)],WHITE)
            red_quills(b,.229,-.025,.818,.548)
    elif p=='tub':
        if alt:
            ribbon(b,lambda x:.388-.302*x,.0,.081,'#6DAFE1',yellow)
        else:
            red_quills(b,.0,-.116,1.024,.712)
            red_quills(b,.033,.488,.794,.504,True)
    elif p=='nose':
        zip_nose(b)
        letter(b, '555',.22,.291,1.93,.061,'fast',yellow,angle=90)
        letter(b, 'LUCKIES',.792,.324,2.4,.048,'fast',BLACK,angle=-90)
        bib(b,d,.5,.728,.624,.107,'fast',dark)
        b.oval(.696,.807,.145,.038,'#3676B7')
        letter(b,'E X C E L',.5,.811,.608,.028,'serif',BLACK,WHITE)
        marelli(b,.5,.884,.433,.039,BLACK)
        letter(b,'reynard',.5,.946,.482,.017,'fast',BLACK)
    elif p=='fin':
        if not alt:
            b.clear(WHITE)
            bridgestone(b,.566,.515,.531,.448,BLACK)
    elif p=='frontWing':
        b.clear(blue if alt else WHITE)
    elif p=='frontFlap':
        b.clear(blue if alt else WHITE)
        if alt:
            three_fives(b,.326,.537,.508,.435)
        else:
            lucky(b,.236,.391,.253,.528,tilt=5)
            letter(b,'AN AMERICAN ORIGINAL',.51,.828,.851,.091,'bold',BLACK)
        return True
    elif p in ('rearWing','flap','rearLogo'):
        b.clear(dark)
        three_fives(b,.5,.505,.556,.71)
    elif p=='flapRear':
        panel_text(b,'LUCKIES','#E8E8EC',BLACK,'fast',.797,.638)
    elif p=='rearEnd':
        if alt:
            b.clear(dark)
            three_fives(b,.5,.201,.771,.138)
        else:
            b.clear('#B51B27')
            b.rect(0,.177,1,.195,'#DDD4BB')
        bib(b,d,.525,.477,.544,.213,'fast',WHITE)


def mild_crest(b,x,y,w,h):
    for i,col in enumerate((RED,WHITE,WHITE)):
        u,v=w*(.5-i*.084),y-i*.312*h
        b.path([(x-u,v),(x,v+.38*h),(x+u,v),(x,v+.143*h)],col)


def benetton(b,p,d,c,l,alt):
    """B199. Emerald deflector foot, wing-shaped side panel and three deck flashes."""
    blue,white,green,navy=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        b.clear(navy)
        path(b,[(.166,.2), ((.411,.038),(.781,.037),(1,.038)),
                (.997,.839),((.864,.893),(.468,.838),(.386,.76)),
                ((.27,.593),(.226,.39),(.166,.2))],white)
        playlife(b,.648,.42,.55,.416)
        letter(b,'BENETTON FORMULA 1 RACING TEAM',.686,.898,.438,.057,'thin',white)
    elif p=='deck':
        b.clear('#173884')
        gradient(b,blue,'#173884',.0,.48)
        gradient(b,'#173884',navy,.86,1)
        for k,col in enumerate((green,YELLOW,RED)):
            a=.104+.112*k
            path(b,[(a,.88),((a-.08,.596),(a+.118,.261),(a+.125,-.054)),
                    (a+.24,-.05),((a+.16,.327),(a+.023,.61),(a+.088,.97))],white)
            path(b,[(a+.006,.914),((a-.065,.588),(a+.113,.34),(a+.134,-.026)),
                    (a+.23,-.025),((a+.172,.32),(a+.012,.59),(a+.082,.939))],col)
        mild_crest(b,.551,.5,.136,.11)
        mild(b,.642,.65,.201,.382,navy,white,split=True)
    elif p=='cover':
        gradient(b,blue,'#114B9A',.054,.94)
        letter(b,'MILD SEVEN',.613,.508,.613,.322,'bold',white,navy,14,7)
    elif p=='cockpit':
        agip(b,.257,.577,.199,.255)
        pin(b,[(.011,.741),(.324,.771),(.99,.706)],navy,.056)
    elif p=='sill':
        b.clear(navy)
        path(b,[(0,.047),(.708,.117),((1,.192),(.942,.426),(.748,.509)),(.0,.551)],white)
        korean(b,.265,.301,.468,.378)
        bib(b,d,.658,.325,.246,.246,'serif',navy)
        path(b,[(.0,.627),(.901,.61),(.58,1),(.0,1)],green)
        stack(b,[('UNITED COLORS',.716,.434,.062,'bold',white),
                 ('OF BENETTON.',.79,.402,.067,'bold',white)],x=.266)
    elif p=='tub':
        gradient(b,blue,navy,.524,1)
        mild(b,.14,.244,.248,.199,navy,white)
        d2(b,.761,.444,.12,.277,False)
        letter(b,'HEWLETT',.901,.641,.084,.073,'bold',white)
        letter(b,'PACKARD',.901,.72,.084,.071,'bold',white)
    elif p=='nose':
        mild_crest(b,.5,.117,.343,.035)
        mild(b,.499,.206,.731,.112,navy,white,True)
        agip(b,.499,.506,.521,.063)
        b.mark('hp',.499,.61,.389,.072)
        bib(b,d,.502,.748,.599,.107,'bold',white,navy)
        letter(b,'BENETTON',.5,.839,.608,.034,'bold',white)
        d2(b,.498,.93,.499,.074,False)
    elif p=='fin':
        b.clear(blue)
        stack(b,[('HEWLETT',.269,.76,.093,'bold',white),
                 ('PACKARD',.38,.744,.088,'bold',white)],.466)
        b.rect(0,.881,1,1,white)
    elif p=='frontWing':
        b.clear(navy)
        d2(b,.599,.52,.52,.732)
        b.rect(0,.869,1,1,white)
    elif p=='frontFlap':
        b.clear(blue)
        mild(b,.51,.508,.709,.612,navy,white)
        return True
    elif p=='frontEnd':
        b.rect(0,.334,1,1,navy)
        mild(b,.402,.544,.669,.631,navy,white,True)
    elif p=='rearEnd':
        b.clear(white)
        d2(b,.491,.143,.837,.195)
        pin(b,[(0,.392),(.252,.367),(.622,.492),(1,.868)],'#CCCCD0',.016)
    elif p in ('flap','flapRear'):
        b.clear(navy)
        b.rect(.0,.614,1,.941,'#1A5BA3')
        mild(b,.503,.479,.913,.637,navy,white)
    elif p=='rearLogo':
        panel_text(b,'PLAYLIFE',navy,white,'bold',.69,.55)


def ferrari(b,p,d,c,l,alt):
    """F399, Italian GP. Three sponsor blocks on the sidepod in place of Asprey."""
    red,white,gold,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        shell(b,.768,.438,.191,.71,None)
        tic_tac(b,.525,.308,.162,.433)
        container(b,.531,.706,.194,.226,white)
        fedex(b,.531,.706,.178,.184,False)
        letter(b,'SKF',.364,.764,.07,.092,'black',white)
        bridgestone(b,.298,.354,.065,.132,ink,white)
    elif p=='deck':
        pin(b,[(.321,.866),(.515,.849),(.843,.78)],'#B91D17',.011)
    elif p=='cover':
        path(b,[(.414,.523),(.769,.312),(.902,.494),(.891,.774),(.421,.806)],white)
        letter(b,'Marlboro',.641,.647,.407,.224,'serif',ink)
        container(b,.323,.781,.101,.084,white)
        letter(b,'SKF',.323,.781,.083,.061,'black',BLUE)
    elif p=='cockpit':
        letter(b,'Marlboro',.612,.49,.312,.176,'serif',white)
        letter(b,'FIAT',.329,.34,.101,.098,'bold',white)
    elif p=='tub':
        scuderia(b,.082,.281,.079,.362)
        pin(b,[(.11,.661),(.397,.7),(.926,.731)],'#A8151E',.016)
    elif p=='nose':
        packet(b,.5,.174,.777,.136,red)
        bib(b,d,.501,.403,.643,.118,'fast',ink,white)
        shell(b,.498,.598,.712,.117,None)
        marelli(b,.499,.735,.615,.061)
        fiat(b,.501,.815,.508,.047)
        scuderia(b,.497,.908,.214,.042)
    elif p=='fin':
        b.clear(red)
        for k,colour in enumerate(('#1D7D39',WHITE,red)):
            u=side(b,.5,(k-1)*.172)
            container(b,u,.444,.172,.181,colour)
    elif p=='frontWing':
        b.clear(BLACK)
        container(b,.515,.539,.529,.178,white)
        letter(b,'BRIDGESTONE',.515,.539,.491,.118,'fast',ink)
        b.rect(.936,.0,1,1,red)
    elif p=='frontFlap':
        b.clear(BLACK)
        container(b,.571,.507,.645,.565,white)
        fedex(b,.567,.51,.574,.407,False)
        return True
    elif p=='frontEnd':
        tim(b,.435,.584,.718,.536)
    elif p=='rearEnd':
        container(b,.493,.115,.911,.158,white)
        shell(b,side(b,.471,-.308),.115,.198,.104,None)
        letter(b,'Shell',side(b,.481,.106),.115,.55,.102,'black',BLACK)
        b.rect(.013,.233,.955,.315,ink)
        letter(b,'BRIDGESTONE',.482,.278,.879,.052,'fast',white)
        bib(b,d,.434,.465,.472,.215,'fast',ink,white)
        marelli(b,.642,.663,.471,.117,white)
        letter(b,'SKF',.456,.824,.292,.056,'bold',white)
    elif p in ('flap','flapRear'):
        panel_text(b,'Marlboro',white,ink,'serif',.816,.686)
        b.rect(0,.909,1,1,red)
    elif p=='rearLogo':
        b.clear(ink)


def jordan(b,p,d,c,l,alt):
    """The second hornet. Red eye, white wing, raked black tail and white Pearl tips."""
    yellow,black=c['base'],c['second']
    if p=='pod':
        path(b,[(0,0),(.52,0),(.449,.136),(.49,.118),(.387,.419),(.403,.243),
                (.288,.721),(.0,.554)],yellow)
        path(b,[(.847,0),(1,0),(1,.598),(.91,.18),(.947,.22)],yellow)
        stack(b,[('BENSON &',.289,.468,.244,'fast',WHITE),
                 ('HEDGES',.583,.446,.238,'fast',WHITE)],x=.684)
        for i in range(3):
            x=.174+.061*i
            b.path([(x,.272),(x+.017,.262),(x+.099,.572),(x+.083,.577)],black)
        hp_early(b,.804,.84,.218,.088,yellow)
        letter(b,'HONEYWELL',.49,.829,.184,.073,'bold',yellow)
        circle(b,.623,.84,.067,yellow)
        b.oval(.623,.844,.009,.038,black)
    elif p=='deck':
        b.clear(yellow)
        path(b,[(.013,.09),(.341,.146),(.215,.278),(.327,.207),
                (.417,.513),(.348,.49),(.657,.957),(.992,.991),(1,1),(0,1)],black)
        path(b,[(.055,.261),(.373,.532),(.257,.534),(.471,.917),(.0,.654)],yellow)
        letter(b,'PEARL',.853,.486,.123,.068,'serif',black)
    elif p=='cover':
        path(b,[(.207,.676),(.823,.544),(.862,.788),(.444,.917),(.159,.77)],black)
        letter(b,'MUGEN',side(b,.531,-.106),.716,.168,.099,'fast',WHITE)
        letter(b,'HONDA',side(b,.531,.106),.728,.176,.094,'bold',WHITE)
        b.path([(.519,.674),(.519,.707),(.524,.751),(.542,.755),(.548,.723)],WHITE)
        path(b,[(.607,.0),(.976,.0),(.98,.313),(.754,.287)],black)
        zepter(b,.806,.207,.167,.107,WHITE)
        mastercard(b,.846,.399,.144,.123)
    elif p=='cockpit':
        letter(b,'PEARL',.368,.393,.144,.129,'serif',black)
        letter(b,'PlayStation',.175,.587,.13,.076,'regular',black)
    elif p=='sill':
        b.clear(yellow)
        b.path([(0,.139),(.229,.409),(.087,.394),(.186,.755),(0,.468)],black)
        b.rect(0,.881,1,1,black)
    elif p=='tub':
        hornet_late(b,d.year,yellow,black)
        mastercard(b,.169,.261,.183,.36)
        letter(b,'Pilsner Urquell',.141,.51,.147,.097,'italic',black)
        pin(b,[(.074,.566),(.205,.552),(.222,.54)],black,.012)
        b.rect(0,.876,.321,1,black)
        letter(b,'B&H',.609,.365,.105,.142,'serif',black)
    elif p=='nose':
        letter(b,'BENSON & HEDGES',.5,.319,2.733,.077,'fast',black,angle=90)
        letter(b,'BRIDGESTONE',.5,.64,.76,.032,'fast',black)
        bib(b,d,.507,.735,.659,.12,'fast',black)
        hp_early(b,.504,.887,.352,.062,black)
        b.rect(0,.964,1,1,black)
    elif p=='fin':
        mandible(b,d.year,yellow,black)
    elif p=='frontWing':
        b.clear(black)
        letter(b,'BRIDGESTONE',.456,.687,.667,.128,'fast',WHITE)
    elif p=='frontFlap':
        b.clear(black)
        letter(b,'PlayStation',.475,.504,.731,.259,'regular',WHITE)
        return True
    elif p=='frontEnd':
        letter(b,'PEARL',.433,.643,.74,.428,'elegant',black)
        b.rect(0,.943,1,1,black)
    elif p=='rearEnd':
        b.rect(0,0,1,.226,black)
        letter(b,'BRIDGESTONE',.483,.104,.857,.059,'fast',WHITE)
        letter(b,'INTERCOND',.469,.294,.793,.078,'bold',black)
        bib(b,d,.496,.497,.551,.245,'fast',black)
        b.rect(0,.683,1,1,black)
        hp_early(b,.642,.743,.509,.073,WHITE)
    elif p in ('flap','flapRear'):
        panel_text(b,'BENSON & HEDGES',black,WHITE,'fast',.931,.689)
    elif p=='rearLogo':
        panel_text(b,'BENSON & HEDGES',yellow,black,'fast',.818,.471)


def mclaren(b,p,d,c,l,alt):
    """MP4/14, silver upper half, carbon shoulders and elliptical silver sidepods."""
    silver,black,red,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        b.clear(ink)
        silver_flash(b,.616,.478,.782,1.057,ink,WHITE,.17)
        west(b,.656,.467,.407,.481)
        stack(b,[('DOUGHTY',.236,.14,.071,'bold',WHITE),
                 ('HANSON & CO',.327,.158,.068,'bold',WHITE)],.263)
        pin(b,[(.292,.908),(.684,.902),(.959,.829)],red,.024)
    elif p=='deck':
        b.clear(ink)
        gradient(b,ink,'#454857',.0,.41)
        gradient(b,'#454857',ink,.41,.956)
        path(b,[(.649,.49),(.774,.293),(.933,.408),(.769,.433),(.94,.573),(.748,.472)],red)
    elif p=='cover':
        gradient(b,'#6B7183','#DBDFE5',.0,.55)
        gradient(b,'#DBDFE5',silver,.55,1)
        path(b,[(0,.711),(.528,.0),(.744,.0),(.265,.684),(.693,.943),(0,.977)],ink)
        mobil(b,.692,.456,.393,.235,ink)
        star(b,side(b,.623,-.212),.679,.053,.128,ink)
        letter(b,'Mercedes-Benz',side(b,.623,.033),.683,.387,.119,'serif',BLACK,BLACK,outline=2)
        container(b,.843,.167,.172,.12,ink)
        letter(b,'BOSS',.843,.167,.148,.085,'serif',WHITE)
    elif p=='cockpit':
        b.clear(ink)
        path(b,[(.0,.0),(1,.0),(1,.145),(.253,.339),(.0,.292)],silver)
        west(b,.366,.552,.185,.236,WHITE)
    elif p=='sill':
        b.clear(ink)
        stack(b,[('COMPUTER',.341,.597,.153,'fast',WHITE),
                 ('ASSOCIATES',.521,.615,.141,'fast',WHITE)],x=.347)
        bib(b,d,.811,.44,.302,.271,'bold',WHITE)
    elif p=='tub':
        gradient(b,silver,ink,.374,.606)
        path(b,[(0,0),(.853,0),(.991,.051),(.826,.117),(.4,.229),(0,.414)],silver)
        path(b,[(.884,.176),(.97,.049),(1,.0),(1,.669),(.872,.667)],ink)
    elif p=='nose':
        for j in range(25):
            w=.505-.016*j
            b.rect(.5-w,0,.5+w,.965,blend(silver,'#F1F1F3',1-(1-j/24)**4))
        west(b,.5,.136,.635,.066)
        bib(b,d,.502,.338,.577,.109,'bold',red)
        mobil(b,.5,.49,.644,.058,ink)
        star(b,.5,.676,.578,.063,ink)
        bridgestone(b,.5,.812,.532,.065,ink)
        letter(b,'McLaren',.498,.908,.397,.012,'black',ink)
        for j in range(28):
            cap=blend(silver,ink,j/27)
            end=.908+.043*j/27
            path(b,[(0,end-.054),((.284,end+.028),(.721,end+.028),(1,end-.054)),
                    (1,1),(0,1)],cap)
        # The red lower lip runs round the full end section in nose98.
    elif p=='fin':
        b.clear(silver)
    elif p=='frontWing':
        b.clear(ink)
        gradient(b,'#9EA2AD','#F1F2F4',.421,.878)
        b.rect(0,.879,1,1,ink)
    elif p=='frontFlap':
        b.clear(ink)
        silver_flash(b,.552,.486,.892,1.22,ink,WHITE)
        for k,col in ((.1,ink),(-.012,red)):
            pts=[(.5+k+.083*sin(j*3.7699),
                  .483-.438*cos(j*3.7699)) for j in range(5)]
            b.path(pts,col)
        return True
    elif p=='frontEnd':
        letter(b,'Mobil',.442,.613,.692,.438,'black',WHITE)
    elif p=='rearEnd':
        stack(b,[('LOCTITE',.093,.854,.106,'fast',WHITE),
                 ('SCHÜCO',.263,.746,.083,'bold',WHITE),
                 ('WARSTEINER',.427,.778,.057,'serif',WHITE)],x=.456)
        b.oval(.692,.66,.098,.049,WHITE)
        b.oval(.692,.66,.055,.026,red)
    elif p in ('flap','flapRear'):
        b.clear(ink)
        silver_flash(b,.5,.51,.981,1.88,ink,WHITE)
        west(b,.5,.428,.442,.546)
    elif p=='rearLogo':
        panel_text(b,'BRIDGESTONE',ink,WHITE,'fast',.62,.451)


def minardi(b,p,d,c,l,alt):
    """M01. Silver tub, hard blue lower edge and light yellow lettering on the cowl."""
    silver,blue,gold,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        gradient(b,'#878E97','#CED1D6',.026,.627)
        b.rect(0,.733,1,1,blue)
        fondmetal(b,.736,.377,.386,.557,ink)
        bib(b,d,.433,.369,.156,.284,'bold',ink)
        container(b,.421,.591,.207,.135,WHITE)
        letter(b,'BRIDGESTONE',.421,.591,.204,.082,'fast',ink)
        marelli(b,.26,.267,.119,.122,blue)
        letter(b,'Cimatron',.668,.91,.155,.066,'bold',WHITE)
        letter(b,'Beta',.815,.91,.084,.071,'bold',WHITE)
        letter(b,'brembo',.418,.896,.116,.066,'bold',WHITE)
    elif p=='deck':
        gradient(b,'#8C939F','#D1D1D5',.188,.66)
        pin(b,[(.139,.488),(.44,.888),(.621,.883),(.938,.741)],WHITE,.019)
    elif p=='cover':
        gradient(b,blue,'#173273',.258,.904)
        telefonica(b,.633,.448,.626,.311,gold,slope=17)
        letter(b,'COCIF',.458,.79,.146,.094,'black',WHITE)
        b.mark('Ford',.643,.779,.151,.117)
        letter(b,'FONDMETAL',.811,.785,.161,.093,'black',WHITE)
        circle(b,.879,.499,.064,WHITE)
        letter(b,'E',.879,.499,.029,.067,'black',RED)
    elif p=='cockpit':
        b.clear(blue)
        b.rect(0,.674,1,1,silver)
        letter(b,'ROCES',.514,.527,.207,.142,'fast',WHITE)
        telefonica(b,.801,.517,.243,.144,gold)
    elif p=='sill':
        path(b,[(0,0),(.754,0),((.535,.416),(.33,.567),(.072,.711)),(0,.721)],'#D8DADF')
        path(b,[(.069,.717),((.336,.561),(.554,.415),(.755,.004))],'#87888F',.009)
        b.rect(0,.714,1,1,blue)
        letter(b,'FREZZA',.293,.219,.414,.198,'black',ink)
        letter(b,'OFFICE FURNITURE',.286,.374,.409,.057,'thin',ink)
        letter(b,'DOIMO',.237,.823,.341,.144,'black',WHITE)
        letter(b,'T.E.B.O.',.723,.825,.292,.133,'serif',WHITE)
    elif p=='tub':
        gradient(b,'#DFE1E3',silver,.146,.74)
        path(b,[(0,.754),(.466,.889),(.622,.933),(.0,1)],blue)
        container(b,.781,.416,.171,.226,'#C62B31',WHITE,.013)
        letter(b,'ROCES',.781,.377,.137,.118,'fast',WHITE)
        letter(b,'ROLLER BLADES',.781,.48,.139,.043,'bold',WHITE)
        pin(b,[(.447,.127),(.613,.258),(.729,.499)],'#EF6C27',.025)
    elif p=='nose':
        b.rect(0,0,1,.194,blue)
        telefonica(b,.501,.106,.601,.06,gold)
        b.mark('Ford',.497,.158,.369,.073)
        letter(b,'Cimatron',.503,.354,.492,.031,'italic',blue)
        letter(b,'TOLERANCE',.5,.543,.476,.017,'thin',ink)
        bib(b,d,.5,.677,.487,.069,'bold',ink)
        marelli(b,.498,.841,.511,.054,blue)
        letter(b,'ROCES',.5,.906,.364,.028,'fast',ink)
    elif p=='frontWing':
        b.clear(ink)
        bib(b,d,.579,.513,.376,.443,'fast',WHITE)
        letter(b,'BRIDGESTONE',.581,.837,.479,.137,'fast',WHITE)
    elif p=='frontFlap':
        b.clear(ink)
        pin(b,[(side(b,.324,.282),.863),(side(b,.324,-.29),.863),
               (side(b,.324,-.01),.283),(side(b,.324,.11),.521)],WHITE,.026)
        letter(b,'RBM',.326,.714,.408,.232,'bold',WHITE)
        telefonica(b,.294,.137,.329,.127,gold)
        return True
    elif p=='frontEnd':
        telefonica(b,.463,.615,.721,.411,gold)
        b.rect(0,.871,1,1,blue)
    elif p=='rearEnd':
        b.clear(silver)
        b.rect(0,.0,1,.254,blue)
        telefonica(b,.468,.132,.759,.093,gold)
        marelli(b,.434,.384,.719,.134,blue)
        letter(b,'Cimatron',.478,.593,.638,.076,'italic',blue)
    elif p=='flap':
        panel_text(b,'FONDMETAL',ink,WHITE,'black',.92,.516)
    elif p=='flapRear':
        b.clear(ink)
        telefonica(b,.503,.51,.813,.603,gold)
    elif p=='rearLogo':
        panel_text(b,'FONDMETAL',ink,WHITE,'black',.776,.489)


def prost(b,p,d,c,l,alt):
    """AP02 in the Canadian GP configuration. Darker lower half and outlined numerals."""
    blue,navy,red,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        gradient(b,'#1B3484',navy,.031,.782)
        path(b,[(0,.512),(.329,.791),(.733,.924),(1,.913),(1,1),(0,1)],ink)
        letter(b,'PlayStation',.647,.349,.553,.267,'regular',WHITE)
    elif p=='deck':
        gradient(b,blue,'#112256',.266,.923)
        ribbon(b,lambda x: .644-.276*x*x,0,.013,'#4255A5')
        pin(b,[(.681,.457),(.871,.239),(.898,.28)],'#273976',.013)
    elif p=='cover':
        gradient(b,'#152B79','#193175',.31,.91)
        letter(b,'GAULOISES',.631,.472,.579,.195,'serif',WHITE,angle=14)
        letter(b,'PEUGEOT',.695,.78,.286,.117,'bold',WHITE)
        container(b,.846,.635,.157,.096,red)
        letter(b,'TOTAL',.844,.63,.142,.066,'bold',WHITE)
    elif p=='cockpit':
        letter(b,'CANAL+',.321,.624,.235,.133,'bold',WHITE)
        letter(b,'AGFA',.809,.699,.177,.155,'fast',WHITE)
        b.path([(.923,.703),(.951,.61),(.979,.703),(.951,.787)],red)
    elif p=='sill':
        bic(b,.273,.263,.457,.221)
        bib(b,d,.744,.406,.337,.184,'fast',ink,WHITE)
        b.path([(.306,.564),(.409,.564),(.36,.676)],'#F6AB27')
        container(b,.469,.824,.883,.196,ink,WHITE,.012)
        letter(b,'A L C A T E L',.47,.828,.78,.122,'bold',WHITE)
    elif p=='tub':
        gradient(b,blue,ink,.33,.859)
        letter(b,'CANAL+',.785,.416,.159,.155,'black',WHITE)
        letter(b,'LVS',.872,.736,.059,.074,'bold',WHITE)
        letter(b,'FRANCE',.876,.828,.063,.056,'bold',WHITE)
    elif p=='nose':
        letter(b,'GAULOISES',.5,.171,.737,.043,'serif',WHITE)
        letter(b,'PEUGEOT',.5,.311,.642,.042,'bold',WHITE)
        container(b,.5,.425,.653,.062,navy,WHITE,.002)
        letter(b,'ALCATEL',.5,.424,.549,.034,'bold',WHITE)
        bib(b,d,.499,.558,.606,.112,'fast',WHITE)
        letter(b,'AGFA',.49,.707,.497,.033,'bold',WHITE)
        b.path([(.794,.708),(.838,.698),(.877,.708),(.838,.722)],red)
        b.rect(.198,.772,.794,.842,red)
        letter(b,'TOTAL',.489,.81,.506,.052,'bold',WHITE)
        bridgestone(b,.511,.913,.287,.041,WHITE)
        # The AP02's red tip is a continuous band in the 3D paint.
    elif p=='fin':
        b.clear(blue)
        letter(b,'LVS',.505,.666,.643,.15,'serif',YELLOW)
        letter(b,'FRANCE',.506,.812,.638,.082,'bold',YELLOW)
    elif p=='frontWing':
        b.clear(ink)
        b.rect(0,.911,1,1,blue)
    elif p=='frontFlap':
        b.clear(ink)
        letter(b,'GAULOISES',.496,.522,.781,.598,'serif',WHITE)
        return True
    elif p=='frontEnd':
        letter(b,'BRIDGESTONE',.41,.655,.711,.207,'fast',BLACK,WHITE,outline=8)
        pin(b,[(.059,.234),(.247,.34),(.752,.408)],WHITE,.029)
    elif p=='rearEnd':
        letter(b,'Sodexho',.473,.185,.784,.139,'elegant',WHITE)
        pin(b,[(.118,.179),(.873,.219)],red,.017)
        container(b,.485,.337,.771,.09,WHITE)
        letter(b,'BRIDGESTONE',.486,.339,.726,.061,'fast',BLACK)
    elif p=='flap':
        panel_text(b,'GAULOISES',ink,WHITE,'serif',.847,.639)
    elif p=='flapRear':
        panel_text(b,'BRIDGESTONE',ink,WHITE,'fast',.846,.497)


def sauber(b,p,d,c,l,alt):
    """C18, broad teal lower sides and blue-edged PETRONAS lettering on blue."""
    blue,teal,yellow,ink=c['base'],c['second'],c['accent'],c['dark']
    red='#BD2632'
    if p=='pod':
        gradient(b,'#13285A',blue,.0,.271)
        path(b,[(0,.149),((.36,.157),(.67,.411),(1,.291)),
                (1,1),(0,1)],teal)
        ribbon(b,lambda x:.17+.181*x,0,.009,'#11477B')
        letter(b,'MALAYSIA',.775,.222,.319,.163,'bold',red,WHITE,outline=4)
        letter(b,'PETRONAS',.632,.636,.611,.336,'black',WHITE,ink,outline=4)
    elif p=='deck':
        b.clear(blue)
        gradient(b,'#31549B','#4970B3',.14,.694)
        gradient(b,'#4970B3','#13285A',.694,1)
        path(b,[(.0,.07),(.218,.091),(.622,.304),(.21,.236),(.0,.194)],teal)
    elif p=='cover':
        path(b,[(0,.759),(.627,.063),(.671,.04),(.0,.825)],teal)
        sauber_sun(b,.773,.352,.327,.541)
        letter(b,'Red Bull',.657,.738,.407,.241,'bold',red,WHITE,outline=8)
    elif p=='cockpit':
        path(b,[(0,0),(1,0),(.885,.351),(.317,.395),(.124,.605),(0,.566)],red)
        container(b,.853,.608,.106,.205,red,WHITE,.011)
        for k in (0,1,2):
            b.rect(.833+k*.022,.512,.838+k*.022,.701,WHITE)
    elif p=='sill':
        b.clear(blue)
        path(b,[(0,.817),((.471,.707),(.54,.587),(1,.762)),(1,1),(0,1)],teal)
        letter(b,'BRIDGESTONE',.463,.843,.414,.072,'fast',BLACK,WHITE,outline=4)
    elif p=='tub':
        gradient(b,'#254890',ink,.02,.832)
        b.oval(1,.469,.118,.582,yellow)
        bull(b,.858,.574,.134,.521,fill=red,outline=.035)
    elif p=='nose':
        letter(b,'Red Bull',.494,.127,.483,.047,'bold',red,WHITE)
        bulls(b,.498,.191,.612,.06)
        bib(b,d,.49,.465,.585,.114,'fast',red,WHITE)
        letter(b,'CATIA',.501,.608,.541,.041,'bold',WHITE)
        marelli(b,.499,.694,.499,.055,WHITE)
        bridgestone(b,.502,.782,.344,.064,WHITE)
        b.oval(.504,1,.781,.165,yellow)
    elif p=='fin':
        b.clear(blue)
        b.rect(0,.935,1,1,teal)
    elif p=='frontWing':
        letter(b,'Bull' if b.left else 'Red',.492,.637,.733,.451,'bold',red,WHITE,outline=6)
    elif p=='frontFlap':
        b.clear(blue)
        letter(b,'Red Bull',.504,.241,.413,.303,'bold',red,WHITE,outline=5)
        bulls(b,.497,.649,.308,.389)
        return True
    elif p=='frontEnd':
        letter(b,'PETRONAS',.454,.764,.708,.196,'black',WHITE)
    elif p=='rearEnd':
        b.clear(teal)
        b.rect(.0,.0,1,.326,blue)
        letter(b,'BRASTEMP',.46,.159,.779,.077,'bold',WHITE)
        letter(b,'BRIDGESTONE',.476,.412,.814,.073,'fast',ink,WHITE)
        bib(b,d,.439,.652,.57,.23,'bold',red,WHITE)
    elif p in ('flap','flapRear'):
        panel_text(b,'parmalat',blue,WHITE,'italic',.839,.473,.431)
        letter(b,'FORMULA 1 RACING',.499,.766,.516,.138,'bold',WHITE)
    elif p=='rearLogo':
        panel_text(b,'SAUBER PETRONAS',blue,WHITE,'bold',.762,.431)


def stewart(b,p,d,c,l,alt):
    """The white SF3, tartan lines down to a single break near the air inlet."""
    white,blue,red=c['base'],c['second'],c['accent']
    num_ink='#7AB134' if d.number=='17' else '#B9351F'
    if p=='pod':
        path(b,[(0,.611),(.388,.84),(.69,.914),(.993,.884),(1,1),(0,1)],'#DDE1E5')
        letter(b,'HSBC',.684,.489,.342,.413,'serif',BLACK)
        hexagon(b,.395,.473,.187,.404)
    elif p=='deck':
        b.clear(white)
        tartan(b,lambda t:(.31+.587*t,.814-.547*t),.048,15)
        pin(b,[(.613,.587),(.717,.458),(.969,.209)],blue,.011)
    elif p=='cover':
        b.oval(.658,.484,.217,.184,'#142A72')
        b.oval(.658,.484,.209,.174,white)
        b.oval(.658,.484,.201,.163,'#142A72')
        letter(b,'Ford',.659,.476,.306,.208,'elegant',white)
        tartan(b,lambda t:(.191+.626*t,.963-.278*t),.071,10)
        hp_early(b,.367,.704,.195,.118,blue)
    elif p=='cockpit':
        b.mark('Ford',.362,.701,.164,.136)
        tartan(b,lambda t:(.027+.384*t,.748+.211*t),.057,6)
    elif p=='tub':
        tartan(b,lambda t:(.627+.322*t,.229-.117*t),.058,7)
        pin(b,[(.631,.315),(.912,.219)],blue,.011)
        letter(b,'MCIWORLDCOM',.135,.19,.261,.137,'fast',BLACK,BLACK,outline=2)
        x=side(b,.128,-.081)
        b.path([(x-.009,.026),(x-.002,.056),(x+.019,.048),
                (x+.002,.073),(x,.105),(x-.003,.072)],BLACK)
        pin(b,[(x,.075),(side(b,.128,.097),.086)],BLACK,.007)
        letter(b,'LEAR',.824,.466,.099,.149,'bold',BLACK)
        b.oval(side(b,.824,-.068),.46,.014,.081,red)
        letter(b,'L',side(b,.824,-.068),.459,.016,.119,'regular',white)
    elif p=='sill':
        b.clear(white)
        bib(b,d,.57,.667,.278,.268,'black',num_ink)
        tartan(b,lambda t:(.798+.248*t,.982-.427*t),.086,5)
    elif p=='nose':
        letter(b,'STEWART',.5,.114,.548,.036,'italic',blue)
        tartan(b,lambda t:(t,.337-.014*sin(3.14159*t)),.039,6)
        bib(b,d,.5,.49,.589,.121,'black',num_ink)
        b.mark('Ford',.504,.652,.544,.041)
        hexagon(b,.511,.782,.507,.064)
        letter(b,'HSBC',.501,.838,.413,.041,'serif',BLACK)
        letter(b,'Visteon',.504,.923,.412,.027,'regular',BLACK)
    elif p=='fin':
        b.clear(white)
        bridgestone(b,.45,.406,.573,.433)
    elif p=='frontWing':
        letter(b,'BRIDGESTONE',.496,.793,.672,.112,'fast',BLACK)
        b.rect(0,.951,1,.976,blue)
    elif p=='frontEnd':
        letter(b,'HSBC',side(b,.421,-.135),.606,.424,.244,'serif',BLACK)
        hexagon(b,side(b,.421,.22),.606,.242,.292)
        b.rect(0,.89,1,.967,BLACK)
    elif p=='rearEnd':
        letter(b,'BRIDGESTONE',.467,.117,.786,.07,'fast',BLACK)
        letter(b,'Visteon',.47,.31,.772,.103,'regular',BLACK)
        pin(b,[(.08,.258),(.169,.315),(.224,.304)],'#E6934D',.018)
    elif p in ('flap','flapRear'):
        b.clear(white)
        letter(b,'HSBC',.346,.489,.506,.631,'serif',BLACK)
        hexagon(b,.747,.488,.237,.793)
    elif p=='rearLogo':
        panel_text(b,'HSBC',white,BLACK,'serif',.44,.626)


def williams(b,p,d,c,l,alt):
    """FW21. Gradient brush breaks in blue aft, yellow at the intake, and warm scarlet."""
    red,white,gold,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        gradient(b,ink,red,0,.446,False)
        b.path([(0,.204),(.312,.126),(.379,.162),(.363,.188),(.532,.238),
                (.237,.291),(.266,.304),(.049,.505)],ink)
        winfield(b,.652,.466,.587,.485)
        bib(b,d,.286,.576,.103,.228,'bold',white)
        ribbon(b,lambda x:.857-.072*x,.0,.108,white)
        pin(b,[(.001,.955),(.718,.939),(.991,.846)],ink,.025)
    elif p=='deck':
        b.clear(red)
        gradient(b,'#213E89','#3474B4',.056,.267,False)
        b.rect(0,0,.056,1,ink)
        gradient(b,'#3474B4',red,.267,.391,False)
        gradient(b,red,'#ED9234',.815,.932,False)
        gradient(b,'#ED9234',white,.932,1,False)
        for i in range(9):
            b.path([(.25,.113*i),(.391+.064*sin(i*7),.113*i+.02),
                    (.22,.113*i+.014)],'#2868A4')
            b.path([(.951,.113*i),(.853+.026*sin(i*3),.113*i+.017),
                    (.964,.113*i+.025)],'#ECAB4C')
        letter(b,'BRIDGESTONE',.489,.278,.188,.064,'fast',white)
        letter(b,'Fujitsu',.657,.281,.111,.066,'serif',white)
    elif p=='cover':
        b.clear(white)
        path(b,[(.647,.189),(.795,.0),(1,.0),(1,.326),(.711,.299)],red)
        path(b,[(.757,.0),(1,.0),(1,.322),(.846,.251),(.899,.239),(.801,.192)],'#E47C2D')
        roo(b,.831,.185,.193,.178)
        letter(b,'VELTINS',.611,.547,.494,.249,'narrow',BLACK)
        path(b,[(0,.685),(.282,.711),(.533,.776),(1,.757),(1,1),(0,1)],red)
        path(b,[(0,.672),(.371,.734),(.638,.843),(.454,.841),(.517,.875),
                (.473,.917),(.0,1)],'#2251A0')
        letter(b,'BRIDGESTONE',.46,.844,.193,.071,'fast',white,BLACK)
    elif p=='cockpit':
        b.clear(red)
        b.rect(0,0,1,.218,white)
        letter(b,'Castrol',.483,.487,.311,.176,'fast',white)
        castrol(b,side(b,.483,-.204),.486,.079,.203)
    elif p=='sill':
        b.clear(red)
        roo(b,.558,.369,.626,.311)
        path(b,[(.0,.786),(.737,.914),(.998,.722),(1,1),(0,1)],ink)
        pin(b,[(.037,.907),(.784,.947),(.911,.892)],white,.019)
    elif p=='tub':
        b.rect(0,0,1,.12,white)
        path(b,[(.612,.137),(.929,.095),(1,.042),(1,.913),(.754,.652),(.819,.667)],'#E4482E')
        path(b,[(.737,.121),(.936,.108),(1,.092),(1,.793),(.853,.547),(.814,.471)],'#F5A431')
        woodpecker(b,.796,.427,.126,.42)
    elif p=='nose':
        b.clear(white)
        path(b,[(.13,0),(.87,0),(.887,.362),(.5,.45),(.122,.358)],red)
        letter(b,'Winfield',.499,.234,1.671,.095,'serif',white,BLACK,angle=-90)
        bib(b,d,.5,.517,.467,.089,'bold',red)
        container(b,.5,.611,.447,.072,'#347F45')
        container(b,.5,.574,.447,.017,'#EFB22B')
        letter(b,'BR',.5,.607,.392,.035,'fast',white)
        letter(b,'PETROBRAS',.5,.659,.427,.019,'fast',ink)
        container(b,.501,.716,.636,.074,red)
        stack(b,[('auto',.691,.437,.027,'black',white),
                 ('motor',.715,.422,.024,'black',white),
                 ('sport',.739,.347,.019,'black',white)])
        stack(b,[('SONAX',.797,.582,.029,'bold',red),
                 ('Car Care',.823,.543,.022,'regular',ink),
                 ('SONAX',.849,.531,.028,'bold',red)])
        castrol(b,.5,.918,.427,.069)
        letter(b,'WILLIAMS F1',.5,.976,.39,.015,'bold',ink)
    elif p=='fin':
        b.clear(red)
        container(b,.5,.43,.799,.199,'#F9B423')
        roo(b,.5,.432,.53,.21)
    elif p=='frontWing':
        b.clear(red)
        gradient(b,gold,red,0,.232,False)
        letter(b,'field' if b.left else 'Win',.583,.549,.651,.533,'serif',white,BLACK)
    elif p=='frontFlap':
        b.clear(white)
        letter(b,'NORTEL',.5,.259,.489,.33,'bold',ink)
        letter(b,'SONAX',.5,.738,.528,.368,'black',red)
        return True
    elif p=='frontEnd':
        b.clear(white)
        letter(b,'brother',.428,.601,.739,.367,'bold','#1B3F77')
    elif p=='rearEnd':
        b.clear('#111935')
        container(b,.453,.125,.831,.169,white)
        letter(b,'NORTEL',.451,.104,.72,.093,'bold',ink)
        letter(b,'NETWORKS',.453,.174,.61,.038,'regular',ink)
        container(b,.488,.407,.74,.385,'#143C2E',white,.015)
        castrol(b,.479,.406,.658,.337)
    elif p in ('flap','flapRear'):
        b.clear(red)
        gradient(b,'#EB7830',red,0,.142,False)
        gradient(b,red,'#EB7830',.858,1,False)
        winfield(b,.5,.469,.824,.608)
    elif p=='rearLogo':
        panel_text(b,'Winfield',ink,WHITE,'serif',.61,.62)


ARTISTS = {
    '1999-bar-01': bar,
    '1999-benetton-b199': benetton,
    '1999-ferrari-f399': ferrari,
    '1999-jordan-199': jordan,
    '1999-mclaren-mp4-14': mclaren,
    '1999-minardi-m01': minardi,
    '1999-prost-ap02': prost,
    '1999-sauber-c18': sauber,
    '1999-stewart-sf3': stewart,
    '1999-williams-fw21': williams,
}


def draw(b, part, d, c, l, alternate):
    return paint(ARTISTS, b, part, d, c, l, alternate)
