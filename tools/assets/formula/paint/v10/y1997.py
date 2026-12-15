"""1997. Individual race liveries, metal finishes supplied by the mesh builder."""
from math import cos, sin, pi

from livery import blend, pin, ribbon

from .marks import (
    BLACK, BLUE, RED, WHITE, YELLOW, bib, bic, bridgestone, bull, bulls, container, curve,
    elf, gallic, goodyear, hexagon, letter, mastercard, mild, paint,
    panel_text, path, petronas, power_horse, sauber_sun, side, stack, tartan, texaco, zepter,
)


def arrows(b, p, d, c, l, alt):
    """Hill's white A18. The wet-race flanks have paired Parmalat rectangles."""
    ivory,blue,red,navy = c['base'],c['second'],c['accent'],c['dark']
    deep,silver = '#19245A','#A9B2C7'
    if p == 'pod':
        path(b,[(0,0),(1,0),(1,.084),(.718,.092),
                ((.438,.104),(.479,.967),(.292,.99)),(0,1)],silver)
        path(b,[(0,0),(1,0),(1,.055),(.576,.084),
                ((.387,.13),(.392,.796),(.215,.892)),(0,.92)],deep)
        ribbon(b,lambda x: .031+.083*(1-x)**2,0,.017,blue)
        zepter(b,.727,.492,.425,.68,navy)
        letter(b,'Racing',.362,.896,.116,.061,'italic',navy)
    elif p == 'deck':
        path(b,[(0,.068),((.291,.07),(.648,.881),(1,.891)),(1,1),(0,1)],deep)
        path(b,[(0,.158),((.362,.045),(.654,.911),(1,.911))],silver,.027)
    elif p == 'cover':
        path(b,[(.58,0),(1,0),(1,.622),(.932,.585),
                ((.845,.537),(.808,.201),(.599,.194))],deep)
        path(b,[(.542,.163),((.786,.216),(.796,.592),(.96,.625))],silver,.036)
        letter(b,'DANKA',.586,.627,.526,.25,'fast',deep,deep,outline=4)
        letter(b,'POWER BY',.838,.143,.126,.055,'bold',ivory)
        letter(b,'YAMAHA',.841,.241,.177,.107,'narrow',ivory)
        b.oval(.907,.441,.047,.086,ivory)
        letter(b,'E',.907,.441,.049,.112,'black',red)
    elif p == 'coverTop':
        b.rect(.631,0,1,1,deep)
    elif p == 'cockpit':
        ribbon(b,lambda x:.064+.207*(x-.536)**2,0,.114,deep)
        ribbon(b,lambda x:.965-.063*x,0,.079,deep)
        letter(b,'DANKA',.823,.616,.283,.119,'fast',deep)
    elif p == 'sill':
        for y in (.238,.716):
            container(b,.465,y,.91,.425,ivory)
            letter(b,'parmalat',.424,y,.759,.272,'bold',navy)
    elif p == 'tub':
        ribbon(b,lambda x:.001+.072*x,0,.209,deep)
        ribbon(b,lambda x:.212+.077*x,0,.027,silver)
        letter(b,'DANKA',.821,.509,.191,.239,'fast',deep,deep,outline=5)
        letter(b,'Quest',.67,.546,.069,.102,'serif',deep)
        b.path([(.904,.245),(1,.42),(1,.648)],red)
    elif p == 'nose':
        b.clear(blue)
        path(b,[(0,0),(1,0),(1,.131),(.515,.181),(0,.131)],ivory)
        power_horse(b,.5,.228,.538,.093,small=True)
        bridgestone(b,.5,.354,.273,.043,WHITE)
        bib(b,d,.507,.505,.591,.161,'black',ivory)
        letter(b,'Quest',.502,.668,.551,.042,'elegant',ivory)
        b.oval(.493,.783,.224,.036,ivory)
        b.oval(.493,.783,.19,.031,blue)
        b.path([(.5,.762),(.536,.795),(.49,.89),(.447,.806)],ivory)
        container(b,.5,.928,.512,.027,ivory)
        letter(b,'TWR',.5,.928,.423,.016,'fast',deep)
    elif p == 'fin':
        b.clear(ivory)
        b.path([(.548,.198),(.908,.198),(.908,.43)],red)
        b.path([(.451,.81),(.086,.807),(.089,.574)],deep)
        letter(b,'CADCENTRE',.497,.493,.811,.137,'bold',deep)
    elif p == 'frontWing':
        b.rect(0,.337,1,1,red)
        b.rect(0,.317,1,.337,deep)
        power_horse(b,.498,.679,.675,.526,small=True)
    elif p == 'frontFlap':
        letter(b,'YAMAHA',.533,.201,.362,.153,'black',deep)
        zepter(b,.529,.596,.514,.473,navy)
        return True
    elif p == 'frontEnd':
        letter(b,'BRIDGESTONE',.432,.634,.726,.231,'fast',BLACK)
        b.path([(.072,.503),(.1,.503),(.069,.613)],RED)
    elif p == 'rearEnd':
        b.clear(deep)
        container(b,.48,.112,.804,.111,red)
        letter(b,'ixion',.478,.114,.614,.079,'regular',ivory)
        letter(b,'MAGNETI',.461,.266,.75,.062,'fast',ivory)
        letter(b,'Quest',.464,.394,.508,.095,'serif',ivory)
        bib(b,d,.426,.633,.449,.27,'black',ivory)
    elif p == 'flap':
        b.clear(ivory)
        zepter(b,.5,.487,.727,.774,deep)
    elif p in ('rearWing','flapRear'):
        b.clear(red)
        power_horse(b,.498,.477,.659,.91,small=True)
    elif p == 'rearLogo':
        panel_text(b,'DANKA',deep,WHITE,'fast',.629,.582)


def snake_scales(b):
    """Overlapping black scales with a yellow belly on the 197 sidepod."""
    for row in range(6):
        for i in range(19):
            u=.054*i+.027*(row%2)
            v=.13+.124*row+.754*max(0,.122-u)
            if u < .407-.396*(v-.165) or u > .979-.062*sin(v*pi):
                continue
            pts=[(u-.025,v-.032),(u+.004,v-.088),(u+.033,v-.049),
                 (u+.032,v+.009),(u,v+.083),(u-.026,v+.017)]
            b.path(pts,'#1B1917')
            b.path([(u-.025,v-.022),(u+.004,v-.081),(u+.031,v-.041),
                    (u+.03,v+.015),(u,v+.08),(u-.025,v+.013)],'#060608')
            pin(b,pts[:3],'#6B665E',.006)
            pin(b,pts[:2],'#B1AC9D',.003)


def snake_eye(b, x=.821, y=.514):
    """Green iris, tapered vertical pupil, lower ring and twin catchlights."""
    for i,colour in enumerate((BLACK,'#988031','#C2DE57','#3B782A','#235226')):
        b.oval(x,y-.009*i,.034-.003*i,.201-.019*i,colour)
    for i in range(11):
        a = i*.294+.177
        pin(b,[(x+.016*cos(a),y+.116*sin(a)),(x+.027*cos(a),y+.163*sin(a))],
            '#9EAF37' if i%2 else '#4B702F',.006)
    path(b,[(x-.018,y-.17),((x-.013,y-.006),(x+.002,y+.105),(x+.006,y+.151)),
            ((x+.018,y+.034),(x+.004,y-.111),(x+.001,y-.162))],BLACK)
    b.oval(x-.014,y-.06,.006,.029,WHITE)
    b.oval(x+.007,y-.002,.002,.013,'#E0E2A3')


def snake_head(b):
    """Tiled yellow cheek scales, red jaw and black brow from the period livery."""
    path(b,[(.39,0),((.478,.124),(.427,.57),(.528,.714)),
            ((.662,.91),(.866,.84),(.968,.519)),(.96,.76),
            ((.786,1.08),(.543,.993),(.492,.806)),
            ((.403,.526),(.448,.225),(.359,.039))],'#AE2926')
    # The upper and lower rows of the eye socket are individually articulated.
    mouth=curve((.604,.365),(.666,.276),(.837,.509),(.967,.487))
    b.path(mouth+curve((.967,.487),(.842,.737),(.737,.637),(.604,.419)),'#080708')
    for row in (0,1,2):
        for i in range(24):
            u=.483+i*.02+(.01 if row==1 else 0)
            if row==2 and (u>.775 or u<.566):
                continue
            v=.16+.319*(u-.48)-.07*cos(u*21)+.231*row
            if row==1 and u>.604:
                v=.556+.121*sin((u-.61)*7.08)
            if row==0 and u>.619:
                v=.227+.32*(u-.645)
            if row==2:
                v=.731
            if u>.941:
                v=.437+.067*row
            if row==1 and .792<u<.855:
                continue
            h=(.099 if row!=2 else .081) * (1 if u<.93 else .688)
            w=.0128+.0015*sin(i)
            points=[(u-w,v-h*.812),(u-w*.235,v-h),(u+w*.797,v-h*.669),
                    (u+w,v+h*.475),(u+w*.47,v+h),(u-w*.504,v+h*.879),
                    (u-w,v+h*.208)]
            b.path(points,'#9F5722')
            b.path([(u+(a-u)*.917,v+(j-v)*.936) for a,j in points],
                   blend('#E9961B','#F7BC13',.371+.334*sin(u*13+i)))
            b.path([(u+(a-u)*.847,v+(j-v)*.736-.132*h) for a,j in points],
                   blend('#FFDC31','#F4A922',.224+.197*sin(u*17+i)))
            pin(b,points[:2],'#FFE255',.008)
    snake_eye(b)
    path(b,[(.771,.229),((.808,.205),(.845,.38),(.863,.446)),
            ((.84,.456),(.787,.35),(.771,.229))],BLACK)
    path(b,[(.792,.194),((.825,.234),(.87,.41),(.906,.387))],'#A63B1A',.026)
    b.oval(.595,.124,.006,.031,BLACK)
    b.oval(.938,.281,.005,.024,'#9B6025')


def jordan(b, p, d, c, l, alt):
    yellow,ink,scarlet = c['base'],c['second'],c['accent']
    if p == 'pod':
        snake_scales(b)
        for text,dx,w,h in (('B',-.166,.134,.57),('&',0,.103,.293),('H',.156,.159,.574)):
            letter(b,text,side(b,.645,dx),.426,w,h,'fast',WHITE)
        b.rect(0,.769,1,1,ink)
        letter(b,'SCANIA',.311,.828,.164,.099,'black',yellow)
        letter(b,'ZANATTI',.488,.828,.114,.068,'italic',yellow)
        goodyear(b,.675,.828,.211,.085,yellow)
        letter(b,'Diavia',.874,.828,.139,.105,'bold',yellow)
    elif p == 'deck':
        b.clear(yellow)
        for i in range(11):
            x=.417+i*.048
            b.path([(x-.024,1),(x,.943-.025*sin(pi*i/11)),(x+.025,1)],BLACK)
        letter(b,'GateZ',.821,.71,.143,.103,'bold',ink)
    elif p == 'cover':
        path(b,[(.483,0),(1,0),(1,.389),(.729,.303),(.547,.178)],scarlet)
        letter(b,'TOTAL',.819,.155,.204,.128,'fast',WHITE)
        for i,ch in enumerate('EXCALIBUR'):
            pos=i/8
            letter(b,ch,side(b,.674,.363*(pos-.5)),.461-.056*sin(pos*pi),
                   .038,.186,'serif',ink,angle=10-20*pos)
        letter(b,'s.Oliver',.898,.36,.099,.062,'elegant',ink)
        letter(b,'PEUGEOT',.549,.732,.438,.181,'fast',ink)
        for i,ch in enumerate('ceZ'):
            letter(b,ch,.842,.588+i*.078,.045,.066,'black',ink)
    elif p == 'coverTop':
        b.clear(yellow)
        letter(b,'MENNA',.457,.267,.656,.175,'bold',ink)
        pin(b,[(.083,.484),(.454,.43),(.837,.414)],'#C09211',.042)
        letter(b,'N.S.T.M.',.404,.642,.521,.169,'black',ink)
    elif p == 'cockpit':
        letter(b,'BENSON & HEDGES',.585,.591,.492,.112,'fast',ink)
        path(b,[(.177,.816),(.347,.805),(.293,.733),(.423,.788),
                ((.667,.851),(.826,.572),(1,.465)),(1,.581),
                ((.847,.722),(.674,.951),(.412,.911)),(.284,.94)],scarlet)
        letter(b,'GateZ',.599,.959,.131,.068,'bold',ink)
    elif p == 'sill':
        stack(b,[('BENSON &',.322,.699,.242,'fast',ink),
                 ('HEDGES',.641,.64,.257,'fast',ink)],x=.43)
    elif p == 'tub':
        path(b,[(0,.194),((.209,.011),(.269,.015),(.415,.088)),
                (.437,.166),((.264,.099),(.179,.068),(0,.251))],scarlet)
        mastercard(b,.179,.31,.141,.214)
        b.oval(.171,.604,.019,.082,scarlet)
        b.oval(.171,.604,.017,.077,yellow)
        for s in (-1,1):
            for i in (-1,0,1):
                pin(b,[(.171+s*.018,.596+i*.043),(.171+s*.036,.591+i*.064),
                       (.171+s*.046,.628+i*.075)],'#8E2217',.024)
        letter(b,'jolly motor',.171,.767,.108,.093,'black',ink)
        snake_head(b)
    elif p == 'nose':
        for s in (-1,1):
            path(b,[(.5+s*.499,.176),(.5+s*.421,.193),
                    ((.5+s*.517,.268),(.5+s*.441,.347),(.5+s*.499,.364))],scarlet)
            for i in range(10):
                u=.5+s*(.459+.025*sin(i*.671))
                v=.638+i*.025
                pin(b,[(u+.042*s,v-.013),(u-.021*s,v),(u-.013*s,v+.012)],
                    '#D89620',.003)
        letter(b,'B&H',.502,.456,.471,.059,'fast',ink)
        b.path([(.273,.537),(.502,.507),(.739,.537),(.5,.572)],scarlet)
        letter(b,'TOTAL',.5,.544,.457,.03,'fast',WHITE)
        letter(b,'PEUGEOT',.501,.651,.68,.038,'italic',ink)
        bib(b,d,.494,.766,.627,.114,'fast',ink)
        letter(b,'Jordan',.502,.902,.497,.035,'elegant',ink)
    elif p == 'frontWing':
        b.clear(BLACK)
        b.rect(0,.025,1,.041,yellow)
        letter(b,'HEDGES' if b.left else 'BENSON',.5,.667,.795,.326,'fast',WHITE)
    elif p == 'frontFlap':
        b.clear(BLACK)
        letter(b,'TOTAL',.503,.476,.442,.316,'fast',WHITE)
        return True
    elif p == 'frontEnd':
        b.clear(yellow)
        letter(b,'s.Oliver',.425,.612,.708,.541,'elegant',BLACK)
    elif p == 'rearEnd':
        u=side(b,.457,-.295)
        container(b,u,.145,.154,.088,ink)
        letter(b,'hp',u,.143,.122,.061,'italic',yellow)
        stack(b,[('HEWLETT',.123,.505,.042,'bold',ink),
                 ('PACKARD',.174,.505,.042,'bold',ink)],x=side(b,.457,.089))
        bib(b,d,.47,.363,.461,.192,'fast',ink)
        letter(b,'s.Oliver',.452,.594,.772,.103,'elegant',ink)
        b.rect(.03,.703,.903,.713,ink)
        goodyear(b,.442,.764,.734,.085,ink)
    elif p in ('flap','flapRear'):
        panel_text(b,'BENSON & HEDGES',ink,WHITE,'fast',.923,.651)
    elif p == 'rearLogo':
        panel_text(b,'BENSON & HEDGES',yellow,ink,'fast',.773,.533)


def pennzoil(b,x,y,w,h):
    b.oval(x,y,w*.172,h*.479,WHITE)
    b.oval(x,y,w*.153,h*.449,'#D41D2D')
    b.path([(x-.117*w,y-.07*h),(x-.075*w,y-.308*h),
            (x+.084*w,y-.273*h),(x+.114*w,y-.163*h)],'#951B23')
    letter(b,'PENNZOIL',x,y,w,.49*h,'narrow',BLACK,WHITE,outline=8)


def lola(b, p, d, c, l, alt):
    """Melbourne 1997. Distinguish the shakedown car from the two race entries."""
    blue,white,orange,red = c['base'],c['second'],c['accent'],c['dark']
    if p == 'pod':
        path(b,[(0,0),(.137,0),(.342,.932),(.544,.926),
                (.661,.757),(.733,.791),(1,.768),(1,1),(0,1)],blue)
        pennzoil(b,.569,.426,.282,.431)
    elif p == 'deck':
        b.clear(white)
        path(b,[(0,.098),(.174,.068),((.401,.048),(.612,.336),(.913,.476)),
                (.968,.489),((.783,.246),(.69,.069),(.613,0)),(0,0)],red)
        ribbon(b,lambda x: .954-.033*sin(pi*x),0,.087,orange)
        pennzoil(b,.817,.689,.198,.136)
        mastercard(b,.82,.824,.156,.112)
    elif p == 'cover':
        path(b,[(0,.995),(.267,.789),((.478,.688),(.617,.622),(.762,.723)),
                (.98,.618),(1,1)],red)
        path(b,[(.06,.935),((.467,.548),(.783,.792),(.915,.764))],orange,.033)
        path(b,[(0,.962),((.309,.686),(.839,.779),(1,.973)),(1,1),(0,1)],white)
        mastercard(b,.819,.226,.183,.212)
        letter(b,'MasterCard',.621,.546,.424,.191,'italic',white)
    elif p == 'cockpit':
        path(b,[(0,.071),(.261,.215),((.348,.332),(.43,.64),(.571,1)),(0,1)],red)
        path(b,[(0,.156),((.25,.236),(.362,.584),(.504,1))],orange,.023)
        b.path([(.608,1),(.814,.551),(1,.496),(1,1)],white)
        letter(b,'Safra',.878,.671,.163,.185,'regular',BLACK)
    elif p == 'sill':
        b.clear(blue)
        path(b,[(0,0),(1,0),(1,.374),(.387,.33),
                ((.202,.387),(.145,.497),(0,.96))],BLACK)
        letter(b,'LYCRA',.486,.192,.611,.221,'thin',white)
    elif p == 'tub':
        b.clear(blue)
        path(b,[(.141,0),(.303,.526),(.214,.432),(.312,.814),(.222,.746),
                (.349,1),(1,1),(1,0)],orange)
        path(b,[(.435,0),(.611,.491),(.464,.342),(.598,1),(1,1),(1,0)],red)
        mastercard(b,.13,.286,.149,.271)
        container(b,.713,.318,.183,.181,'#FDDD66')
        letter(b,'Cartoons',.712,.32,.153,.106,'serif',BLACK)
        letter(b,'TRACK & FIELD',.725,.59,.19,.139,'narrow',white)
    elif p == 'nose':
        b.clear(white)
        letter(b,'Safra',.501,.097,.509,.047,'regular',BLACK)
        container(b,.506,.19,.631,.05,blue)
        letter(b,'BRIDGESTONE',.505,.189,.567,.033,'fast',white)
        mastercard(b,.5,.317,.583,.069)
        letter(b,'LYCRA',.5,.457,.478,.031,'regular',BLACK)
        pennzoil(b,.5,.553,.672,.076)
        bib(b,d,.49,.685,.744,.118,'serif',blue)
        letter(b,'FO',.499,.817,.326,.047,'serif',red)
        b.oval(.504,.943,.192,.019,YELLOW)
        letter(b,'LOLA',.503,.944,.293,.019,'italic',BLACK)
    elif p == 'frontWing':
        b.clear(blue)
        b.rect(0,.847,1,1,orange)
        letter(b,'BRIDGESTONE',.503,.633,.737,.212,'fast',BLACK,white,outline=6)
    elif p == 'frontFlap':
        b.clear(red)
        b.rect(0,.943,1,1,orange)
        letter(b,"Men's Health",.489,.329,.511,.354,'elegant',white)
        return True
    elif p == 'frontEnd':
        mastercard(b,.394,.596,.417,.542)
    elif p == 'rearEnd':
        container(b,.462,.137,.821,.149,white)
        letter(b,"Men's Health",.462,.138,.772,.095,'elegant',red)
        bib(b,d,.465,.372,.653,.258,'serif',white)
        letter(b,'BRIDGESTONE',.476,.564,.746,.055,'fast',WHITE)
        mastercard(b,.478,.733,.483,.149)
    elif p in ('flap','flapRear'):
        b.clear(blue)
        for u in (.106,.894):
            mastercard(b,u,.469,.176,.676)
        letter(b,'MasterCard',.506,.478,.586,.662,'italic',white)


def minardi(b, p, d, c, l, alt):
    """M197. The upper black arc encloses the white Roces flanks."""
    white,ink,yellow,red = c['base'],c['second'],c['accent'],c['dark']
    sky,navy = '#3A7CB7','#202F68'
    if p == 'pod':
        b.path([(0,0),(1,0),(1,.063),(.689,.086),(.335,.122),(0,.25)],ink)
        b.rect(0,.612,1,1,ink)
        b.rect(0,.653,1,.873,yellow)
        letter(b,'ROCES',.666,.34,.414,.362,'fast',red)
        letter(b,'POLIMOR',.269,.283,.168,.075,'fast',ink)
        for word,u in (('donati',.79),('brembo',.67),('PIAA',.541),('BETA',.391)):
            letter(b,word,u,.921,.102,.056,'bold',white)
    elif p == 'deck':
        b.clear(ink)
        path(b,[(0,.806),((.388,.916),(.789,.876),(1,.638)),(1,1),(0,1)],white)
        b.oval(.383,.53,.069,.083,white)
        letter(b,'RAI',.39,.528,.088,.063,'bold',ink)
    elif p == 'cover':
        b.clear(sky)
        b.rect(0,0,1,.095,white)
        b.rect(0,.426,1,1,navy)
        path(b,[(.059,.742),(.811,.78),(1,.748),(1,1),(0,1)],white)
        path(b,[(0,.782),(.827,.813),(1,.776),(1,1),(0,1)],ink)
        letter(b,'MILD',.778,.319,.208,.146,'bold',white,navy)
        letter(b,'SEVEN',.703,.585,.359,.181,'bold',white,navy)
        letter(b,'MAGNETI MARELLI',.386,.916,.226,.064,'bold',white)
    elif p == 'coverTop':
        b.rect(.622,0,1,1,white)
    elif p == 'cockpit':
        b.clear(ink)
        ribbon(b,lambda x:.052+.17*sin(pi*x),0,.194,white)
        letter(b,'DOIMO',.441,.531,.455,.252,'black',white)
        letter(b,'GRUPPO',.749,.631,.147,.117,'regular',white)
        letter(b,'www.minardi.it',.896,.661,.119,.076,'regular',white)
    elif p == 'tub':
        path(b,[(0,0),(1,0),(1,.253),(.906,.241),
                ((.591,.38),(.329,.339),(0,.442))],ink)
        b.rect(0,.917,1,1,ink)
        b.rect(.068,.949,.751,1,yellow)
        letter(b,'http://www.minardi.it',.113,.221,.199,.098,'regular',white)
        letter(b,'Beta',.697,.227,.072,.135,'black',white)
    elif p == 'sill':
        b.clear(white)
        b.rect(0,.477,1,1,ink)
        b.rect(0,.553,1,.962,yellow)
        letter(b,'MTA',.314,.197,.366,.16,'bold',ink)
        letter(b,'auto electric materials',.323,.342,.424,.071,'thin',ink)
        letter(b,'VALLEVERDE FORMULA',.461,.768,.827,.174,'italic',ink)
    elif p == 'nose':
        b.clear(ink)
        container(b,.503,.133,.924,.157,sky,white,.009)
        mild(b,.501,.13,.754,.115,navy,white,split=True)
        letter(b,'MINARDI',.5,.39,.62,.034,'bold',white)
        letter(b,'DOIMO',.496,.518,.56,.056,'black',white)
        bib(b,d,.5,.641,.689,.122,'black',white)
        b.oval(.499,.764,.235,.029,white)
        letter(b,'MAGNETI',.499,.762,.373,.027,'regular',ink)
        b.rect(0,.803,1,1,white)
        letter(b,'FONDMETAL',.504,.852,.557,.026,'italic',ink)
        bridgestone(b,.504,.926,.27,.049)
    elif p == 'fin':
        b.clear(yellow)
        b.path([(.269,.263),(.473,.149),(.341,.337),(.717,.231),(.556,.528),
                (.589,.371),(.258,.472)],'#BC2330')
        letter(b,'FONDMETAL',.498,.566,.738,.084,'bold',BLACK)
        letter(b,'Beta',.5,.802,.52,.157,'bold',BLACK)
    elif p == 'frontWing':
        b.rect(0,.377,1,.411,ink)
        b.rect(0,.772,1,.796,ink)
        b.path([(0,.812),(1,.956),(1,1),(0,.967)],red)
        letter(b,'BRIDGESTONE',.508,.623,.718,.111,'fast',ink,white)
    elif p == 'frontFlap':
        letter(b,'Beta',.56,.465,.356,.318,'black',ink)
        return True
    elif p == 'frontEnd':
        container(b,.397,.287,.478,.207,white)
        letter(b,'PROFESSIONAL',.397,.286,.418,.135,'narrow',ink)
        letter(b,'BRIDGESTONE',.441,.753,.785,.209,'fast',ink,white,outline=7)
    elif p == 'rearEnd':
        letter(b,'Cimatron',.467,.081,.695,.064,'italic',white)
        letter(b,'BOSSINI',.46,.256,.791,.115,'narrow',white)
        container(b,.45,.381,.657,.081,red)
        letter(b,'Blitzsystem',.45,.38,.592,.054,'italic',white)
        letter(b,'PETRON',.464,.479,.586,.057,'black',yellow)
        bib(b,d,.485,.641,.598,.224,'black',white)
    elif p in ('flap','flapRear'):
        panel_text(b,'FONDMETAL',ink,white,'black',.819,.574)
        b.rect(0,.81,1,.909,yellow)
    elif p == 'rearWing':
        b.rect(0,.22,1,.433,yellow)
        b.rect(0,.653,1,.783,yellow)


def prost(b, p, d, c, l, alt):
    """Gauloises Blondes. White band under BIC as seen on the French JS45."""
    french,navy,gold = c['base'],c['second'],c['accent']
    if p == 'pod':
        gallic(b,.282,.289,.118,.377)
        letter(b,'GAULOISES',.669,.326,.524,.346,'serif',WHITE,navy)
        letter(b,'Blondes',.662,.648,.335,.242,'elegant',gold)
        b.rect(0,.851,1,1,navy)
        letter(b,'MUGEN HONDA',.404,.919,.175,.064,'fast',WHITE)
        b.mark('STP',.577,.913,.084,.144)
    elif p == 'cover':
        gallic(b,.669,.376,.189,.344)
        elf(b,.858,.154,.103,.077,WHITE,False)
        letter(b,'FRANCE',.863,.275,.109,.046,'bold',WHITE)
        letter(b,'CANAL+',.729,.706,.227,.147,'fast',WHITE,navy)
        container(b,.449,.717,.288,.177,WHITE)
        letter(b,'MUGEN HONDA',.449,.717,.26,.09,'fast',navy)
    elif p == 'cockpit':
        ribbon(b,lambda x: .031+.189*sin(x*pi),0,.193,gold)
        container(b,.237,.648,.149,.297,WHITE)
        letter(b,'MUGEN',.238,.613,.126,.094,'fast',navy)
        letter(b,'HONDA',.238,.716,.129,.072,'fast',navy)
    elif p == 'sill':
        bic(b,.404,.22,.584,.263)
        b.path([(0,.638),(1,.454),(1,1),(0,1)],WHITE)
        container(b,.478,.83,.837,.228,'#252E47')
        letter(b,'A L C A T E L',.476,.838,.739,.143,'bold',WHITE)
        b.path([(.378,.607),(.482,.607),(.43,.69)],'#ED702B')
    elif p == 'tub':
        letter(b,'PlayStation',.134,.254,.178,.114,'regular',WHITE)
        letter(b,'CANAL+',.781,.329,.097,.097,'black',WHITE)
        letter(b,'Giordana',.778,.581,.138,.112,'italic',WHITE)
        container(b,.858,.749,.041,.217,WHITE)
        letter(b,'PS',.859,.753,.035,.163,'fast',RED)
        letter(b,'CANAL+',.934,.718,.068,.072,'bold',WHITE)
    elif p == 'nose':
        bic(b,.507,.126,.575,.047)
        letter(b,'PlayStation',.504,.239,.707,.041,'thin',WHITE)
        letter(b,'CANAL+',.5,.436,.587,.036,'black',RED)
        elf(b,.502,.59,.488,.046)
        bib(b,d,.507,.729,.67,.092,'bold',WHITE)
        gallic(b,.501,.861,.37,.056)
        letter(b,'PROST',.498,.922,.314,.026,'italic',WHITE)
    elif p == 'frontEnd':
        letter(b,'BRIDGESTONE',.431,.606,.751,.272,'fast',BLACK)
        b.path([(.053,.472),(.096,.472),(.053,.584)],RED)
    elif p == 'frontWing':
        letter(b,'GAULOISES',.491,.371,.697,.217,'serif',WHITE)
        letter(b,'CANAL+',.476,.811,.434,.156,'black',WHITE)
    elif p == 'rearEnd':
        letter(b,'LVS',.49,.231,.661,.121,'serif',WHITE)
        letter(b,'INTERNATIONAL',.483,.329,.648,.034,'bold',WHITE)
        b.rect(.125,.411,.825,.427,gold)
        bib(b,d,.452,.602,.56,.248,'bold',WHITE)
    elif p in ('flap','flapRear'):
        panel_text(b,'GAULOISES',french,WHITE,'serif',.819,.651)
    elif p == 'rearLogo':
        panel_text(b,'ALCATEL',navy,WHITE,'bold',.661,.574)


def sauber(b, p, d, c, l, alt):
    """The C16 has graded teal on the flanks, with a comb on the turning vanes."""
    blue,teal,yellow = c['base'],c['second'],c['accent']
    crimson='#C11B28'
    if p == 'pod':
        for i in range(80):
            x=i/80
            shade=blend(blue,teal,min(1,max(0,(x-.122)*2.354)))
            b.rect(x,.026,x+.013,.91,shade)
        b.path([(0,.284),(.54,.861),(1,.913),(1,1),(0,1)],blue)
        letter(b,'PETRONAS',.64,.422,.557,.343,'black',BLACK,WHITE,outline=5)
        b.rect(.941,.121,.958,.799,blue)
    elif p == 'deck':
        b.clear(blue)
        ribbon(b,lambda x:.902-.083*x,0,.033,'#BFDAF0')
        b.rect(.948,.72,.971,.878,teal)
    elif p == 'cover':
        sauber_sun(b,.781,.321,.352,.501)
        letter(b,'Red Bull',.684,.736,.454,.243,'bold',crimson,WHITE,outline=8)
    elif p == 'cockpit':
        ribbon(b,lambda x:.035+.13*sin(pi*x),0,.05,WHITE)
        letter(b,'SAUBER',.807,.617,.195,.119,'italic',WHITE)
    elif p == 'sill':
        b.clear(blue)
        for i in range(9):
            x=i*.108
            w=.086-.0051*i
            b.path([(x,.101),(x+w,.104),(x+w,.682-.034*i),(x,.713-.034*i)],teal)
            b.path([(x+.014,.749-.034*i),(x+w+.01,.713-.034*i),
                    (x+w+.011,.853),(x+.012,.861)],teal)
        goodyear(b,.222,.918,.372,.059,WHITE)
    elif p == 'tub':
        for i in range(5):
            u=.093+i*.01
            b.rect(u,.172,u+.009,.283,WHITE)
            for k in range(i%2,5,2):
                b.rect(u,.172+k*.022,u+.009,.194+k*.022,crimson)
        letter(b,'Swiss Bank Corporation',.116,.332,.147,.053,'regular',WHITE)
        b.oval(1,.491,.127,.61,yellow)
        bull(b,.851,.572,.141,.495,fill=crimson,outline=.032)
    elif p == 'nose':
        container(b,.496,.113,.793,.078,WHITE)
        letter(b,'Red Bull',.497,.11,.676,.059,'bold',crimson)
        bulls(b,.498,.236,.752,.091)
        bib(b,d,.51,.394,.596,.116,'fast',crimson,WHITE)
        goodyear(b,.498,.514,.672,.029)
        stack(b,[('CREDIT SUISSE',.631,.72,.031,'bold',WHITE),
                 ('MAGNETI',.726,.599,.027,'bold',WHITE),
                 ('MARELLI',.763,.521,.026,'bold',WHITE)])
        b.oval(.504,1,.883,.178,yellow)
        letter(b,'SAUBER',.498,.923,.403,.024,'fast',blue)
    elif p == 'fin':
        b.clear(blue)
        b.path([(.771,.014),(1,0),(1,1),(.67,1)],yellow)
    elif p == 'frontWing':
        b.clear(WHITE)
        letter(b,'Bull' if b.left else 'Red',.495,.656,.741,.439,'bold',crimson)
    elif p == 'frontFlap':
        b.clear(WHITE)
        letter(b,'Red Bull',.499,.271,.461,.316,'bold',crimson)
        bulls(b,.499,.679,.34,.423)
        return True
    elif p == 'frontEnd':
        container(b,.457,.614,.694,.551,WHITE)
        petronas(b,.456,.507,.603,.186,BLACK,logo=False)
        letter(b,'MALAYSIA',.452,.726,.613,.138,'bold',crimson)
    elif p == 'rearEnd':
        b.clear(blue)
        container(b,.487,.219,.943,.418,WHITE)
        petronas(b,.479,.234,.878,.081,BLACK,logo=False)
        letter(b,'MALAYSIA',.487,.348,.788,.061,'bold',crimson)
        b.oval(.461,.098,.091,.058,'#069F94')
        b.oval(.461,.106,.049,.028,WHITE)
        bib(b,d,.378,.596,.513,.204,'fast',crimson,WHITE)
    elif p in ('flap','flapRear','rearLogo'):
        b.clear(WHITE)
        petronas(b,.51,.462,.866,.553,BLACK)


def stewart(b, p, d, c, l, alt):
    """SF01 with angled tartan, HSBC and Malaysia tourism rear wing."""
    white,blue,red = c['base'],c['second'],c['accent']
    if p == 'pod':
        hexagon(b,.682,.26,.269,.342)
        letter(b,'HSBC',.684,.657,.42,.338,'serif',BLACK)
        b.rect(0,.944,1,1,BLACK)
    elif p == 'deck':
        b.mark('Ford',.508,.407,.193,.18)
    elif p == 'cover':
        tartan(b,lambda t:(t*.594+.23, .418+.34*(1-cos((t-.186)*pi))),.212,12)
        b.oval(.405,.79,.112,.12,'#103C81')
        b.oval(.405,.79,.105,.112,white)
        b.oval(.405,.79,.101,.099,'#103C81')
        letter(b,'Ford',.405,.787,.154,.122,'elegant',white)
    elif p == 'coverTop':
        for s in (-1,1):
            tartan(b,lambda t:(.333-.14*t,.5+.49*s*t),.186,6)
    elif p == 'cockpit':
        b.mark('Ford',.413,.48,.171,.172)
        tartan(b,lambda t:(t,.714-.104*sin(pi*t)),.212,12)
    elif p == 'tub':
        tartan(b,lambda t:(.705+.024*t,t),.281,6)
        tartan(b,lambda t:(.383*t,.405+.631*t),.212,10)
        texaco(b,.183,.254,.047,.213)
        letter(b,'TEXACO',.089,.184,.116,.099,'black',BLACK)
        letter(b,'Havoline',.089,.295,.116,.098,'bold',BLACK)
    elif p == 'sill':
        tartan(b,lambda t:(t,.133+.854*t),.198,12)
        letter(b,'SANYO',.58,.247,.536,.174,'fast',red)
    elif p == 'nose':
        letter(b,'STEWART',.507,.164,.516,.026,'fast',blue)
        tartan(b,lambda t:(t,.706-.016*sin(t*pi)),.068,7)
        bib(b,d,.503,.529,.651,.104,'black',BLACK)
        b.mark('Ford',.506,.636,.494,.036)
        hexagon(b,.5,.801,.401,.049)
        letter(b,'Havoline',.503,.881,.486,.032,'bold',BLACK)
        letter(b,'STEWART',.502,.95,.32,.018,'fast',blue)
    elif p == 'frontWing':
        b.rect(0,.32,1,.353,BLACK)
        letter(b,'BRIDGESTONE',.497,.851,.635,.099,'fast',BLACK)
    elif p == 'frontFlap':
        hexagon(b,.536,.279,.232,.478)
        letter(b,'HSBC',.538,.742,.353,.294,'serif',BLACK)
        return True
    elif p == 'frontEnd':
        container(b,.453,.693,.764,.366,blue)
        letter(b,'MALAYSIA',.455,.683,.703,.244,'bold',WHITE)
        texaco(b,.231,.266,.088,.166)
    elif p == 'rearEnd':
        tartan(b,lambda t:(t,.316+.19*t),.172,5)
        letter(b,'BRIDGESTONE',.439,.163,.744,.065,'fast',BLACK)
        bib(b,d,.417,.602,.596,.239,'black',BLACK)
        texaco(b,.412,.837,.201,.128)
    elif p in ('flap','flapRear'):
        b.clear(blue)
        for x in (.064,.936):
            b.rect(x-.064,0,x+.064,1,WHITE)
            hexagon(b,x,.407,.103,.456)
            letter(b,'HSBC',x,.757,.107,.177,'serif',BLACK)
        letter(b,'MALAYSIA',.496,.471,.708,.604,'bold',white)
    elif p == 'rearLogo':
        panel_text(b,'MALAYSIA',WHITE,blue,'bold',.623,.63)


def tyrrell(b, p, d, c, l, alt):
    """Tyrrell's first X-wing configuration, Monaco. White flanks and PIAA."""
    white,black,silver = c['base'],c['second'],c['accent']
    green='#5B9B2E'
    if p == 'pod':
        b.path([(0,.481),(.308,.584),(.237,.86),(.844,.944),(1,.935),
                (1,1),(0,1)],black)
        b.path([(0,.162),(.154,.307),(.267,.426),(.367,.465),(.197,.211)],silver)
        letter(b,'PIAA',.649,.437,.46,.327,'black',black)
    elif p == 'cover':
        # The Barbara emblem is a top hat above a red tapered shield.
        x=.689
        b.path([(x-.116,.484),(x-.062,.435),(x+.081,.444),
                (x+.092,.493),(x+.042,.73),(x-.012,.846),(x-.071,.746)],'#BC2628')
        b.path([(x-.076,.625),(x+.057,.614),(x+.011,.688),(x-.036,.722)],YELLOW)
        b.path([(x-.041,.46),(x-.078,.306),(x+.013,.257),(x+.036,.449)],black)
        b.oval(x-.014,.454,.077,.034,black)
        letter(b,'BARBARA',x,.544,.289,.112,'black',YELLOW,black,angle=12,outline=7)
        letter(b,'SPORTS AND ARTISTS MANAGEMENT',x,.874,.331,.033,'narrow',black)
    elif p == 'cockpit':
        b.path([(0,0),(1,0),(1,.072),(.784,.114),(.314,.153),(0,.3)],black)
        letter(b,'POWER',.227,.476,.164,.114,'black',black)
        letter(b,'HORSE',.233,.608,.166,.11,'black',black)
        letter(b,'PIAA',.818,.642,.186,.13,'bold',black)
    elif p == 'sill':
        b.clear(white)
        letter(b,'Carvico',.445,.479,.73,.339,'serif','#414044')
    elif p == 'tub':
        letter(b,'ICL',.839,.327,.082,.14,'black',black)
        b.path([(0,.913),(.721,.87),(1,.956),(1,1),(0,1)],black)
    elif p == 'nose':
        letter(b,'PIAA',.505,.139,.352,.038,'black',black,angle=90)
        letter(b,'EUROPEAN',.505,.372,.804,.048,'fast',black)
        b.mark('Ford',.5,.488,.606,.054)
        container(b,.502,.61,.739,.097,black)
        letter(b,'ICL',.504,.609,.657,.078,'bold',white)
        bib(b,d,.494,.73,.573,.094,'black',black)
        b.path([(.26,.819),(.74,.819),(.5,.925)],silver)
        b.path([(.32,.829),(.684,.829),(.501,.91)],white)
        letter(b,'Tyrrell',.499,.846,.301,.027,'elegant',black)
        pin(b,[(.352,.912),(.637,.788)],RED,.004)
    elif p == 'frontWing':
        b.rect(0,.496,1,.534,black)
        goodyear(b,.496,.801,.672,.158,black)
    elif p == 'frontFlap':
        letter(b,'EUROPEAN',.54,.463,.644,.307,'fast',black)
        return True
    elif p == 'frontEnd':
        letter(b,'EPSON',.429,.586,.608,.284,'bold','#302D4A')
    elif p == 'rearEnd':
        b.clear(white)
        b.rect(0,0,1,.244,black)
        letter(b,'NRG',.456,.121,.722,.143,'italic',green)
        letter(b,'MORSE',.431,.321,.816,.134,'bold',RED)
        b.rect(0,.429,1,.462,RED)
        b.rect(0,.502,1,.516,RED)
        bib(b,d,.459,.711,.516,.223,'black',black)
    elif p == 'flap':
        panel_text(b,'PIAA',black,white,'black',.6,.651)
    elif p in ('flapRear','rearLogo'):
        b.clear(black)


ARTISTS = {
    '1997-arrows-a18': arrows,
    '1997-jordan-197': jordan,
    '1997-lola-t97-30': lola,
    '1997-minardi-m197': minardi,
    '1997-prost-js45': prost,
    '1997-sauber-c16': sauber,
    '1997-stewart-sf01': stewart,
    '1997-tyrrell-025': tyrrell,
}


def draw(b, part, d, c, l, alternate):
    return paint(ARTISTS, b, part, d, c, l, alternate)
