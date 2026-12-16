"""2001 • first Michelin campaign, Jordan shark and both European Minardis."""

from math import cos, sin, pi

from livery import blend, pin, ribbon

from .jordan import shark01, shark_chin
from .y2000 import mclaren as mp415
from .marks import (
    BLACK, BLUE, RED, WHITE, YELLOW, allianz, bib, bmw, bridgestone, bull, bulls,
    castrol, circle, compaq, container, credit, d2, de_post, diamond, elf, gradient,
    hexagon, leaper, letter, lucky, marconi, marelli, mastercard,
    michelin, mild, nortel, orange_word, paint, panel_text, path,
    posthorn, sauber_sun, side, silver_flash, stack, star,
    tiscali, vodafone, west,
)


def arrows(b,p,d,c,l,alt):
    """A22, no extra Monaco blade. Red Bull intake band and orange wing pillars."""
    orange,black,white=c['base'],c['second'],c['accent']
    if p=='pod':
        orange_word(b,.643,.473,.497,.531,orange)
        ribbon(b,lambda x:.857+.042*sin(pi*x),0,.05,orange)
        letter(b,'MENNA',.747,.946,.117,.037,'bold',white)
    elif p=='deck':
        b.clear(orange)
        path(b,[(.216,.223),(.511,.283),(.752,.487),(.319,.389)],black)
        letter(b,'ASIATECH',.427,.333,.201,.082,'fast',white,black)
        letter(b,'orange',.838,.869,.207,.128,'bold',white)
    elif p=='cover':
        path(b,[(0,.514),(.784,.509),(1,.579),(1,.809),(.0,.853)],black)
        letter(b,'Red Bull',.521,.671,.352,.231,'bold',RED,white,outline=8)
        bull(b,.786,.667,.163,.161,fill=RED,outline=.052)
        letter(b,'chello',.698,.354,.373,.225,'italic',black)
        b.oval(side(b,.698,.161),.371,.009,.023,white)
    elif p=='cockpit':
        b.clear(black)
        b.rect(.354,.721,1,1,orange)
        letter(b,'www.arrows.com',.52,.411,.365,.122,'regular',white)
    elif p=='sill':
        b.clear(black)
        path(b,[(.049,.101),(.649,.122),((.852,.149),(.854,.486),(.686,.528)),
                (.052,.512),((.16,.396),(.129,.22),(.049,.101))],white,.017)
        letter(b,'EURO',side(b,.45,-.124),.313,.336,.193,'regular',white)
        letter(b,'BET',side(b,.447,.187),.313,.264,.184,'black',white)
        b.rect(0,.719,1,1,orange)
        letter(b,'BRIDGESTONE',.372,.833,.599,.107,'fast',black,white)
    elif p=='tub':
        b.clear(black)
        path(b,[(0,0),(1,0),(1,.478),(.964,.331),(.777,.159),(.211,.279),(0,.311)],orange)
        letter(b,'LOST BOYS',.141,.186,.157,.109,'bold',white)
        diamond(b,side(b,.143,-.094),.187,.021,.112,RED,white)
        letter(b,'ASIATECH',.779,.486,.181,.199,'black','#243672',white,outline=8)
        circle(b,.891,.465,.104,white)
        letter(b,'A',.892,.469,.027,.105,'italic',black)
    elif p=='nose':
        letter(b,'chello',.262,.222,1.31,.064,'italic',black,angle=90)
        letter(b,'chello',.761,.222,1.31,.064,'italic',black,angle=-90)
        b.rect(0,.391,1,.586,black)
        bulls(b,.5,.456,.56,.072)
        letter(b,'Red Bull',.5,.534,.68,.058,'bold',RED,white,outline=7)
        bib(b,d,.507,.668,.562,.096,'fast',black)
        diamond(b,.5,.768,.382,.063,'#BF342B',WHITE)
        letter(b,'LOST BOYS',.5,.819,.589,.025,'bold',white)
        bridgestone(b,.504,.904,.379,.066,black,white)
    elif p=='fin':
        b.clear(orange)
        bull(b,.481,.473,.791,.418,RED,WHITE,outline=.028)
    elif p=='frontWing':
        b.clear(black)
        b.rect(0,.633,1,1,orange)
        container(b,.488,.774,.629,.231,white)
        letter(b,'EUROBET',.49,.768,.541,.128,'bold',black)
    elif p=='frontFlap':
        b.clear(black)
        diamond(b,.323,.261,.069,.389,RED,white)
        letter(b,'LOST BOYS',.556,.257,.325,.207,'bold',white)
        letter(b,'BRIDGESTONE',.53,.734,.688,.368,'fast',white)
        return True
    elif p=='frontEnd':
        b.clear(black)
        letter(b,'LOST BOYS',.465,.602,.736,.274,'bold',white)
        b.rect(0,.86,1,.936,orange)
    elif p=='rearEnd':
        b.clear(black)
        bridgestone(b,.465,.133,.341,.146,white)
        letter(b,'ASIATECH',.465,.313,.789,.093,'black',BLUE,white,outline=6)
        bib(b,d,.491,.678,.523,.231,'bold',white)
    elif p in ('flap','flapRear'):
        b.clear(black)
        orange_word(b,.475,.499,.774,.758,orange)


def bar(b,p,d,c,l,alt):
    """The white BAR 003 with a distinct black and gold midline."""
    white,red,gold,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        lucky(b,.718,.488,.313,1.231,WHITE,tilt=-12)
        ribbon(b,lambda x:.025-.016*x,0,.029,ink)
        letter(b,'BRIDGESTONE',.396,.926,.161,.053,'fast',ink)
    elif p=='deck':
        b.clear(white)
        letter(b,'LUCKY STRIKE',.517,.469,.486,.154,'black',ink)
        lucky(b,.718,1.11,.312,.676,WHITE,tilt=-12)
        b.rect(.0,.0,1,.05,ink)
    elif p=='cover':
        path(b,[(0,.653),(.736,.723),(1,.771),(1,1),(0,1)],gold)
        path(b,[(0,.755),(.665,.853),(1,.867),(1,1),(0,1)],ink)
        path(b,[(0,.477),(.253,.506),(.314,.621),(.0,.62)],red)
        letter(b,'HONDA',.533,.558,.389,.166,'serif',red)
        letter(b,'555',.861,.113,.139,.066,'fast',BLUE)
        stack(b,[('WORLD',.198,.114,.038,'bold',ink),
                 ('RACING',.238,.119,.037,'bold',ink)],x=.867)
        letter(b,'INTERCOND',.851,.479,.173,.069,'bold',BLUE)
    elif p=='cockpit':
        b.clear(white)
        ribbon(b,lambda x:.698-.176*x,0,.152,ink,gold)
        container(b,.392,.759,.191,.107,ink)
        letter(b,'BAR',.392,.756,.166,.064,'fast',white)
    elif p=='sill':
        b.clear(white)
        pin(b,[(0,.536),(.429,.478),(.762,.1),(1,.073)],ink,.019)
        letter(b,'SONAX',.476,.826,.698,.172,'black',red)
    elif p=='tub':
        b.clear(white)
        ribbon(b,lambda x:.112+.119*x,0,.071,ink,gold)
        tiscali(b,.117,.273,.214,.191,ink)
        letter(b,'www.bar.net',.788,.392,.177,.11,'regular',ink)
        b.rect(.642,.223,.702,.433,red)
    elif p=='nose':
        lucky(b,.502,.257,.76,.158,WHITE,tilt=90)
        for k,col in ((1.0,ink),(.946,white),(.796,ink)):
            b.oval(.504,.635,.337*k,.071*k,col)
        bib(b,d,.502,.635,.451,.081,'bold',white)
        # The overhead shot and Honda's race view show the vertical mark.
        for j in range(3):
            y=.754+j*.019
            pin(b,[(.266+.078*i,y-.014*(i%2)) for i in range(7)],ink,.0042)
        letter(b,'TISCALI.COM',.5,.808,.499,.015,'bold',ink)
        letter(b,'reynard',.5,.844,.622,.025,'italic',ink)
        container(b,.5,.902,.326,.04,red)
        letter(b,'H',.502,.902,.211,.033,'bold','#415276')
        path(b,[(.368,.945),(.623,.939),(.527,.956)],gold)
    elif p=='fin':
        b.clear(white)
        bridgestone(b,.489,.496,.568,.486,ink)
    elif p=='frontWing':
        b.clear(white)
        letter(b,'STRIKE' if b.left else 'LUCKY',.531,.761,.737,.334,'black',ink)
    elif p=='frontFlap':
        b.clear(white)
        lucky(b,.303,.448,.33,.684,WHITE,tilt=0)
        return True
    elif p=='frontEnd':
        b.clear(white)
        b.rect(0,.68,1,1,ink)
        bridgestone(b,.486,.431,.229,.358,ink)
    elif p=='rearEnd':
        b.clear(ink)
        tiscali(b,.469,.112,.771,.079,white)
        letter(b,'INTERCOND',.47,.245,.769,.079,'bold',white)
        letter(b,'reynard',.469,.446,.706,.082,'fast',white)
        b.oval(.489,.707,.222,.12,white)
        bib(b,d,.488,.708,.308,.162,'bold',ink)
    elif p in ('flap','flapRear'):
        panel_text(b,'LUCKY STRIKE',white,ink,'black',.87,.638)
    elif p=='rearLogo':
        panel_text(b,'BRIDGESTONE',ink,white,'fast',.733,.422)


def benetton(b,p,d,c,l,alt):
    """B201, Renault sport lettering and Vodafone speech bubbles on the endplates."""
    cyan,blue,white,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        gradient(b,cyan,blue,.0,.341)
        path(b,[(.0,.0),(.38,.086),(.526,.417),(.492,.831),(.0,.844)],ink)
        marconi(b,.685,.399,.475,.52,white)
        b.rect(0,.726,1,1,ink)
        michelin(b,.83,.814,.181,.079,white)
        letter(b,'CHARMILLES',.642,.82,.144,.069,'bold',white)
        letter(b,'ACTION',.481,.822,.111,.064,'italic',white)
        letter(b,'Novell',.371,.816,.091,.066,'regular',white)
    elif p=='deck':
        b.clear(cyan)
        gradient(b,'#4BA6D8',cyan,.111,.896)
        mild(b,.764,.725,.196,.289,ink,white,True)
    elif p=='cover':
        b.clear(cyan)
        gradient(b,'#175696',cyan,.0,.728)
        letter(b,'MILD SEVEN',.591,.465,.617,.319,'bold',white,ink,15,7)
        letter(b,'RENAULT sport',.614,.776,.381,.097,'bold',white)
    elif p=='cockpit':
        b.clear(cyan)
        mild(b,.269,.599,.127,.143,ink,white,True)
        path(b,[(.37,1),(.721,.687),(1,.473),(1,1)],blue)
        elf(b,.833,.715,.211,.224,white,False)
    elif p=='sill':
        b.clear(ink)
        path(b,[(0,.007),(.589,.057),(.934,.22),(.0,.548)],blue)
        letter(b,'KOREAN AIR',.512,.774,.749,.162,'serif',white)
        letter(b,'PlayStation 2',.691,.475,.286,.063,'regular',white)
    elif p=='tub':
        gradient(b,cyan,blue,.0,.397)
        path(b,[(0,.272),(.531,.338),(.716,.774),(.0,.922)],ink)
        container(b,.777,.421,.139,.242,white)
        vodafone(b,.777,.418,.092,.146,RED,False)
        container(b,.89,.533,.072,.089,'#248457')
        letter(b,'BENETTON',.89,.534,.058,.031,'bold',white)
    elif p=='nose':
        b.clear(cyan)
        mild(b,.5,.163,.703,.117,ink,white,True)
        bib(b,d,.505,.336,.596,.116,'black',white,ink)
        elf(b,.49,.468,.553,.063,white,True)
        letter(b,'RENAULT sport',.499,.59,.664,.036,'bold',white)
        michelin(b,.5,.738,.593,.047,white)
        vodafone(b,.501,.833,.281,.059,RED,False)
    elif p=='fin':
        b.clear(cyan)
        elf(b,.515,.491,.51,.23,white,False)
    elif p=='frontWing':
        b.clear(white)
        d2(b,.453,.325,.396,.435)
        vodafone(b,.46,.761,.671,.219)
    elif p=='frontFlap':
        b.clear(cyan)
        mild(b,.437,.502,.503,.806,ink,white,True)
        return True
    elif p=='frontEnd':
        b.clear(white)
        vodafone(b,.458,.605,.783,.302)
    elif p=='rearEnd':
        vodafone(b,.452,.226,.668,.353,RED,False)
        letter(b,'vodafone',.467,.477,.742,.059,'bold',RED)
        bib(b,d,.494,.695,.477,.221,'black',ink)
    elif p=='flap':
        b.clear(blue)
        b.rect(0,.0,1,.672,cyan)
        mild(b,.496,.473,.908,.628,ink,white)
    elif p=='flapRear':
        panel_text(b,'RENAULT sport',ink,white,'bold',.813,.51)


def att(b,x,y,w,h,ink=WHITE,company='AT&T'):
    radius=.487*h
    u=side(b,x,-.381*w)
    for k in range(-5,6):
        half=.109*w*(1-(k/5.44)**2)**.5
        v=y+k*.183*radius
        b.rect(u-half,v-.068*radius,u+half,v+.057*radius,ink)
    letter(b,company,side(b,x,.131*w),y,.725*w,.632*h,'regular',ink)


def jaguar(b,p,d,c,l,alt):
    """R2. Long bright green belt below the driver and round Beck's on both sides."""
    green,white,red,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        path(b,[(0,0),(.267,0),(.421,.179),(1,.159),(1,.187),(.215,.38),(.0,.371)],red)
        path(b,[(0,0),(1,0),(1,.152),(.607,.18),(.357,.23),(.22,.422),(.0,.429)],green)
        letter(b,'HSBC',.574,.548,.366,.404,'serif',BLACK)
        hexagon(b,.861,.551,.172,.403,red)
        b.mark('hp',.823,.089,.079,.12)
        letter(b,'BECK’S',.934,.073,.106,.066,'bold',white)
    elif p=='deck':
        b.clear(green)
        gradient(b,green,'#459065',.133,.618)
        gradient(b,'#459065',green,.618,.991)
        ribbon(b,lambda x: .842+.086*x,.0,.013,red)
        pin(b,[(.08,.031),(.381,.188),(.543,.119)],white,.018)
        b.mark('hp',.717,.638,.082,.113)
    elif p=='cover':
        gradient(b,'#166C40','#449862',.1,.792)
        leaper(b,.137,.168,.743,.64)
        letter(b,'JAGUAR',.705,.795,.323,.147,'serif',white)
        letter(b,'BECK’S',.837,.112,.187,.091,'bold',white)
    elif p=='cockpit':
        att(b,.798,.572,.356,.182,white,'AT&T Business')
        b.rect(0,.881,1,.922,red)
    elif p=='sill':
        b.clear(green)
        path(b,[(.0,.049),(.809,.117),(.972,.151),(.0,.853)],white)
        for k,col in ((1.0,BLACK),(.966,white),(.917,'#DC3E2C'),(.734,'#EFEAE2')):
            b.oval(.434,.478,.402*k,.538*k,col)
        b.path([(.002,.563),(.859,.113),(.851,.351),(.0,.812)],BLACK)
        letter(b,'BECK’S',.437,.482,.724,.179,'black',white,angle=21)
        letter(b,'+',.317,.257,.131,.122,'bold',red)
        pin(b,[(.0,.046),(.718,.106),(.985,.157)],red,.025)
    elif p=='tub':
        path(b,[(.36,.511),(.685,.351),(.755,.295),
                ((.845,.277),(.931,.447),(1,.668)),(1,1),(.378,1)],white)
        path(b,[(.36,.511),(.685,.351),(.755,.295),
                ((.845,.277),(.931,.447),(1,.668))],red,.014)
        letter(b,'LEAR',.806,.597,.105,.122,'bold',BLACK)
        circle(b,side(b,.806,-.069),.597,.073,red)
        letter(b,'L',side(b,.806,-.069),.597,.013,.105,'regular',white)
    elif p=='nose':
        letter(b,'JAGUAR',.494,.203,.618,.036,'serif',white)
        b.mark('hp',.5,.327,.464,.076)
        bib(b,d,.495,.497,.617,.089,'regular',white,'#903337')
        letter(b,'BECK’S',.5,.607,.537,.029,'bold',white)
        b.oval(.5,.721,.302,.044,white)
        b.path([(.5+.309*sin(i*1.25663),.721-.045*cos(i*1.25663))
                for i in (0,2,4,1,3)],green)
        letter(b,'T',.5,.721,.196,.035,'black',white)
        letter(b,'TEXACO',.5,.793,.601,.026,'black',white)
        b.oval(.5,.926,.206,.025,'#C1C4C9')
        b.oval(.5,.926,.139,.017,'#922736')
        letter(b,'J',.5,.925,.106,.024,'italic',white)
    elif p=='frontWing':
        b.clear(green)
        gradient(b,white,green,.0,.416,False)
        b.rect(.0,.949,1,1,ink)
    elif p=='frontFlap':
        b.clear(green)
        att(b,.459,.498,.562,.694,white)
        return True
    elif p=='frontEnd':
        letter(b,'HSBC',side(b,.427,-.127),.676,.497,.241,'serif',BLACK)
        hexagon(b,side(b,.427,.277),.677,.224,.264,red)
    elif p=='rearEnd':
        b.clear(ink)
        michelin(b,.479,.102,.794,.08,white)
        att(b,.451,.319,.778,.182,white)
        bib(b,d,.443,.618,.524,.227,'regular',white)
    elif p in ('flap','flapRear'):
        b.clear(white)
        letter(b,'HSBC',.355,.481,.503,.631,'serif',BLACK)
        hexagon(b,.747,.489,.257,.794)


def jordan(b,p,d,c,l,alt):
    """EJ11, Spa. Shark-mouth nose, bright tail winglets and red Honda block."""
    yellow,black,red=c['base'],c['second'],c['accent']
    if p=='pod':
        path(b,[(.0,.0),(.426,.0),((.36,.147),(.519,.529),(.363,.562)),
                ((.235,.588),(.212,.363),(.0,.282))],yellow)
        stack(b,[('BENSON',.247,.435,.229,'fast',WHITE),
                 ('& HEDGES',.521,.471,.222,'fast',WHITE)],x=.674)
        letter(b,'F1jordan.com',.616,.858,.301,.097,'bold',yellow)
        letter(b,'brother',.862,.859,.16,.098,'bold',yellow)
        letter(b,'imation',.311,.189,.119,.078,'bold',black)
    elif p=='coverTop':
        b.clear(yellow)
        letter(b,'imation',.453,.279,.647,.23,'bold',black)
    elif p=='deck':
        b.clear(yellow)
        path(b,[(.218,.732),(.884,.766),(.846,1),(.387,1)],black)
        b.oval(.866,.532,.102,.104,red)
        b.oval(.89,.51,.099,.094,yellow)
        letter(b,'Infineon',.873,.527,.157,.056,'italic',black)
        letter(b,'HONDA',.551,.26,.322,.111,'serif',red)
    elif p=='cover':
        posthorn(b,.767,.314,.297,.531,black)
        b.oval(.441,.555,.102,.094,'#BC3027')
        b.oval(.461,.533,.097,.083,yellow)
        letter(b,'Infineon',.469,.541,.178,.081,'italic',black)
        letter(b,'HONDA',.521,.765,.347,.129,'serif',red)
        mastercard(b,.778,.757,.136,.112)
        path(b,[(.889,.453),(.986,.649),(1,.858),(.927,.807)],black)
    elif p=='cockpit':
        letter(b,'Lucent',.446,.182,.195,.054,'italic',black)
        mastercard(b,.812,.568,.297,.31)
        path(b,[(.48,.78),(.656,.817),(.836,.851),(1,.844),(1,1),(.48,1)],black)
    elif p=='tub':
        shark01(b,yellow,black)
        path(b,[(.554,0),(1,.0),(1,.154),(.733,.095)],black)
        de_post(b,.116,.398,.157,.541,black)
        b.path([(.202,.392),(.213,.327),(.238,.349),(.241,.523),(.205,.546)],black)
    elif p=='nose':
        path(b,[(.0,.381),(.086,.637),(.134,.917),(.349,1),(0,1)],black)
        path(b,[(1,.381),(.914,.637),(.866,.917),(.651,1),(1,1)],black)
        letter(b,'BENSON &',.503,.321,2.053,.081,'black',black,angle=90)
        letter(b,'BRIDGESTONE',.5,.54,.667,.027,'fast',black)
        bib(b,d,.499,.634,.466,.084,'fast',black)
        posthorn(b,.504,.731,.379,.073,black)
        bridgestone(b,.493,.812,.364,.051,black,WHITE)
        container(b,.5,.908,.297,.042,red)
        letter(b,'H',.502,.906,.17,.029,'bold',WHITE)
        b.rect(0,.951,1,1,black)
    elif p=='fin':
        shark_chin(b,black)
    elif p=='frontWing':
        b.clear(black)
        letter(b,'HEDGES' if b.left else 'BENSON',.487,.634,.854,.362,'fast',WHITE)
    elif p=='frontFlap':
        b.clear(black)
        posthorn(b,.461,.46,.188,.728,WHITE)
        return True
    elif p=='frontEnd':
        b.clear(yellow)
        letter(b,'DANZAS',.461,.672,.754,.263,'fast',black)
    elif p=='rearEnd':
        letter(b,'BRIDGESTONE',.44,.102,.728,.065,'fast',WHITE)
        path(b,[(.0,.139),(.729,.204),(.774,.434),(.293,.749),(.0,.521)],yellow)
        letter(b,'DHL',.344,.337,.606,.158,'fast',red)
        pin(b,[(.038,.466),(.643,.467)],red,.016)
        bib(b,d,.482,.785,.422,.179,'fast',yellow)
    elif p in ('flap','flapRear'):
        panel_text(b,'BENSON & HEDGES',black,WHITE,'fast',.931,.689)


def mclaren(b,p,d,c,l,alt):
    """MP4/16. Higher dark field front, Siemens phone script and two separate red chevrons."""
    silver,black,red,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        b.clear(ink)
        silver_flash(b,.638,.468,.766,1.07,ink,WHITE,.151)
        west(b,.661,.445,.414,.501)
        letter(b,'McLaren.com',.324,.162,.178,.076,'bold',WHITE)
    elif p=='sill':
        b.clear(ink)
        b.oval(.716,.236,.123,.119,WHITE)
        b.oval(.716,.236,.107,.108,ink)
        letter(b,'ca',.718,.216,.224,.108,'bold',WHITE)
        letter(b,'Computer Associates',.61,.388,.384,.054,'regular',WHITE)
        letter(b,'SIEMENS',.521,.617,.637,.15,'black',WHITE)
        letter(b,'m',side(b,.38,-.184),.762,.092,.081,'bold',red)
        letter(b,'obile',side(b,.383,.052),.762,.302,.081,'regular',WHITE)
    elif p=='rearEnd':
        stack(b,[('SCHÜCO',.122,.742,.079,'bold',WHITE),
                 ('LOCTITE',.239,.817,.113,'fast',WHITE),
                 ('WARSTEINER',.359,.741,.064,'serif',WHITE)],x=.456)
        bib(b,d,.418,.616,.492,.238,'bold',WHITE)
        b.oval(.707,.632,.075,.039,WHITE)
        b.oval(.709,.63,.038,.02,red)
    elif p=='frontWing':
        b.clear(ink)
        b.path([(.011,.231),(.376,.483),(.727,.763),(.0,.704)],silver)
        b.rect(.0,.934,1,1,'#737A84')
    elif p=='frontFlap':
        b.clear(silver)
        west(b,.411,.527,.484,.653)
        return True
    elif p=='fin':
        b.clear(ink)
    elif p=='nose':
        mp415(b,p,d,c,l,alt)
        star(b,.501,.659,.506,.063,ink)
        b.path([(.289,.724),(.729,.724),(.511,.789),(.289,.789)],ink)
        letter(b,'SAP',.429,.754,.241,.041,'bold',WHITE)
    else:
        return mp415(b,p,d,c,l,alt)


def european(b,x,y,w,h,ink=WHITE):
    letter(b,'EUROPEAN',x,y-.196*h,w,.598*h,'fast',ink)
    letter(b,'AVIATION',side(b,x,.197*w),y+.331*h,.599*w,.321*h,'fast',ink)


def magnum(b,x,y,w,h,slope=0):
    """Late Minardi's compact yellow M on an outlined, inclined rectangle."""
    def at(i,j):
        return x+i*w,y+(j-slope*i)*h
    pts=[at(a,v) for a,v in ((-.496,-.449),(.479,-.463),(.478,.478),(-.49,.482))]
    b.path(pts,'#1B1A1E')
    b.path(pts+[pts[0]],'#F4BB47',.051*h)
    b.path([at(i,j) for i,j in ((-.41,.19),(-.252,-.346),(-.077,-.346),(-.021,-.11),
            (.039,-.342),(.184,-.342),(.39,.19),(.188,.19),(.091,.027),(.053,.169),
            (-.079,.17),(-.149,.049),(-.218,.19))],'#F4A829')
    b.path([at(-.44,.221),at(.459,.221),at(.459,.474),at(-.44,.474)],'#F2AD25')
    letter(b,'MAGNUM',x,y+.347*h,w*.739,.146*h,'black',BLACK,angle=12 if slope else 0)


def estate(b,x,y,w,h):
    container(b,x,y,w,h,WHITE,'#BA762E',h*.066)
    for k,t in enumerate(('The','Fourth','Estate')):
        letter(b,t,x,y+(k-1)*.243*h,w*(.441 if k==0 else .697),.208*h,'italic',BLACK)


def minardi(b,p,d,c,l,alt):
    """Early PS01 at Melbourne and PS01B at Spa, independent sponsorship panels."""
    black,white,gold,ink=c['base'],c['second'],c['accent'],c['dark']
    late=d.id.endswith('ps01b')
    if p=='pod':
        path(b,[(0,.59),(.366,.588),((.629,.608),(.76,.584),(1,.581)),
                (1,.787),(.521,.792),(.0,.74)],'#E0E2DE')
        european(b,.669,.35,.463,.382,white)
        bib(b,d,.376,.584,.14,.212,'bold','#233765','#8B96AE')
        letter(b,'BIOFOX' if late else 'sorbini',.54,.693,.136,.083,'bold',ink)
        letter(b,'DIEMME' if late else 'COCIF',.79,.693,.181,.094,'black',ink)
        letter(b,'WWW.MINARDI.IT',.4,.861,.207,.064,'bold',white)
        letter(b,'Cimatron',.728,.862,.123,.066,'regular',white)
        if late:
            letter(b,'Sebring',.331,.156,.154,.104,'italic',white)
        else:
            letter(b,'Racing',.336,.149,.153,.094,'italic',white)
    elif p=='deck':
        b.clear(black)
        path(b,[(0,.331),(.323,.381),(.674,.643),(.501,.536)],'#303141')
        for k in range(4):
            u=.589+k*.029
            b.path([(u,.716),(u+.027,.716),(u+.043,.805),(u+.016,.805)],white)
    elif p=='cover':
        gradient(b,black,'#222126',.213,.78)
        if late:
            magnum(b,.705,.46,.378,.66,.425)
            letter(b,'Sebring',.377,.811,.173,.082,'italic',white)
        else:
            path(b,[(.376,.552),(.637,.384),(.917,.329),(.709,.44),(.751,.529),
                    (.594,.502),(.511,.601)],'#293864')
            b.rect(.812,.122,.933,.262,'#29407C')
            for k,v in ((.832,.16),(.878,.201),(.904,.152),(.911,.232)):
                circle(b,k,v,.011,white)
            marelli(b,.35,.756,.144,.111)
        circle(b,.879,.632,.047,white)
        letter(b,'E',.878,.631,.027,.059,'bold',RED)
    elif p=='cockpit':
        letter(b,'GoVideo',.716,.504,.183,.128,'italic',white)
        if late:
            container(b,.878,.717,.161,.102,white)
            letter(b,'FAIPA',.879,.716,.129,.072,'black',ink)
    elif p=='sill':
        b.clear(ink)
        if late:
            path(b,[(.211,.634),(.493,.292),(.915,.317),(.921,.558)],white)
            letter(b,'GERICOM',.656,.443,.435,.114,'fast',ink)
            magnum(b,.182,.238,.254,.178)
            letter(b,'F1-Sales.com',.283,.839,.521,.092,'bold',white)
            letter(b,'BOSSINI',.753,.839,.282,.076,'regular',white)
        else:
            estate(b,.597,.41,.432,.56)
    elif p=='tub':
        b.clear(ink)
        container(b,.794,.429,.073,.147,'#263870')
        pin(b,[(.773,.398),(.814,.452),(.812,.401),(.787,.489)],white,.013)
        if late:
            letter(b,'F1-Sales.com',.141,.267,.174,.086,'bold',white)
    elif p=='nose':
        if late:
            magnum(b,.5,.208,.49,.079)
        else:
            for k in range(4):
                b.rect(.137,.101+k*.042,.868,.127+k*.042,white)
        path(b,[(.083,.324),(.918,.324),(.912,.71),(.746,.911),
                ((.677,.939),(.348,.939),(.258,.911)),(.092,.704)],'#E5E8EC')
        european(b,.5,.417,.609,.056,ink)
        letter(b,'LG',.504,.492,.459,.041,'bold',ink)
        b.oval(.269,.489,.076,.015,RED)
        marelli(b,.499,.623,.493,.048,ink)
        letter(b,'COCIF',.499,.704,.412,.028,'bold',ink)
        bib(b,d,.501,.823,.531,.088,'fast','#203680')
    elif p=='frontWing':
        b.clear(ink)
        letter(b,'EUROPEAN',.556,.682,.492,.146,'fast',white)
    elif p=='frontFlap':
        b.clear(black)
        if late:
            magnum(b,.391,.49,.316,.728)
        else:
            estate(b,.402,.503,.392,.844)
        return True
    elif p=='frontEnd':
        b.clear(ink)
        b.oval(.439,.574,.17,.294,white)
        b.oval(.439,.573,.151,.253,ink)
        pin(b,[(.074,.243),(.239,.277),(.389,.433),(.547,.352)],'#C22D23',.023)
        letter(b,'Leaseman',.443,.613,.756,.178,'italic',white,ink)
    elif p=='rearEnd':
        european(b,.486,.141,.771,.113,white)
        letter(b,'P&P',.469,.37,.668,.172,'fast','#385181',white,outline=8)
        pin(b,[(.126,.347),(.799,.347)],RED,.014)
        letter(b,'Racing Center',.439,.568,.661,.084,'regular',white)
    elif p in ('flap','flapRear'):
        panel_text(b,'EUROPEAN',ink,white,'fast',.842,.614)


def psn(b,x,y,w,h):
    """Rounded Panamerican Sports Network badge in a three-colour edge treatment."""
    shape=[(x-.464*w,y-.359*h),(x-.212*w,y-.513*h),(x+.378*w,y-.337*h),
           (x+.496*w,y-.046*h),(x+.177*w,y+.49*h),(x-.263*w,y+.222*h)]
    b.path(shape,WHITE)
    b.path([(x+(u-x)*.931,y+(v-y)*.928) for u,v in shape],'#233778')
    path(b,[(x-.412*w,y-.317*h),
            ((x+.157*w,y-.52*h),(x+.424*w,y-.241*h),(x+.422*w,y-.09*h)),
            (x+.133*w,y-.208*h),(x-.322*w,y-.156*h)],'#30BC4E')
    b.path([(x-.414*w,y-.317*h),(x-.217*w,y-.334*h),(x-.119*w,y+.217*h)],'#E3602A')
    letter(b,'PSN',x,y,w*.736,.314*h,'fast',WHITE)


def prost(b,p,d,c,l,alt):
    """AP04. Oval of points around PROST, PSN badge and rising red Adecco sail."""
    blue,navy,red,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        gradient(b,'#24449B',ink,.02,.928)
        letter(b,'PROST',.682,.436,.368,.221,'italic',WHITE)
        for i in range(33):
            a=pi*(i/26-.692)
            x=.681+.253*cos(a)
            y=.433+.37*sin(a)
            circle(b,x,y,.01+.004*cos(a),blend(red,WHITE,i/36))
        path(b,[(.699,.316),(.745,.263),(.729,.303),(.708,.341)],red)
        letter(b,'prostgp.com',.624,.862,.277,.079,'italic',WHITE)
        bib(b,d,.334,.617,.118,.181,'fast',ink,'#576079')
    elif p=='deck':
        gradient(b,'#385FB6',blue,.23,.917)
        letter(b,'acer',.479,.528,.201,.126,'italic',WHITE)
    elif p=='cover':
        gradient(b,'#203585','#4A6DB7',.274,.832)
        letter(b,'acer',.447,.641,.267,.144,'italic',WHITE,angle=14)
    elif p=='cockpit':
        letter(b,'ACER',.337,.604,.159,.112,'italic',WHITE)
        psn(b,.816,.548,.291,.441)
    elif p=='sill':
        b.clear(navy)
        gradient(b,navy,'#AE3023',.093,.762)
        letter(b,'Adecco',.38,.796,.473,.167,'regular',WHITE)
    elif p=='tub':
        gradient(b,blue,navy,.034,.738)
        letter(b,'parmalat',.795,.341,.174,.139,'bold',WHITE)
        b.rect(.571,.747,.91,.778,navy)
    elif p=='nose':
        psn(b,.508,.133,.617,.101)
        bib(b,d,.501,.324,.598,.092,'fast',ink,WHITE)
        letter(b,'CATIA',.501,.442,.641,.046,'fast',WHITE)
        letter(b,'acer',.5,.58,.532,.045,'italic',WHITE)
        marelli(b,.496,.71,.533,.057,WHITE)
        letter(b,'PROST',.5,.922,.266,.017,'bold',WHITE)
        b.rect(.237,.988,.763,1,'#F9EF48')
    elif p=='frontWing':
        b.clear(ink)
        b.rect(0,.859,1,.943,blue)
    elif p=='frontFlap':
        b.clear(blue)
        psn(b,.453,.483,.471,.831)
        return True
    elif p=='frontEnd':
        letter(b,'acer',.421,.687,.674,.261,'italic',WHITE)
    elif p=='rearEnd':
        container(b,.472,.19,.898,.216,YELLOW)
        letter(b,'DARK DOG',.47,.188,.814,.142,'black',BLACK)
        pin(b,[(.064,.322),(.91,.325)],WHITE,.011)
        psn(b,.387,.555,.516,.314)
    elif p in ('flap','flapRear'):
        panel_text(b,'PSN',ink,WHITE,'fast',.514,.658)
        for x in (.094,.906):
            psn(b,x,.501,.14,.538)


def cs_block(b,x,y,w,h,ink=WHITE):
    letter(b,'CREDIT',x,y-h*.246,w,.423*h,'bold',ink)
    letter(b,'SUISSE',x,y+h*.244,w,.422*h,'bold',ink)


def sauber(b,p,d,c,l,alt):
    """C20. Credit Suisse white tip and repeated Sauber Petronas script on the deck."""
    blue,teal,yellow,ink=c['base'],c['second'],c['accent'],c['dark']
    red='#BD2632'
    if p=='pod':
        b.clear(blue)
        path(b,[(0,.129),(.42,.28),(.713,.39),(.986,.399),(1,1),(.341,.825),(.0,.468)],teal)
        letter(b,'MALAYSIA',.784,.23,.26,.136,'bold',red,WHITE,outline=6)
        letter(b,'PETRONAS',.672,.662,.511,.346,'black',WHITE,ink,outline=4)
        letter(b,'SYNTIUM',.365,.424,.189,.119,'bold',yellow)
        letter(b,'BRIDGESTONE',.59,.107,.194,.071,'fast',WHITE)
    elif p=='deck':
        b.clear('#3255A7')
        for j in range(6):
            letter(b,'PETRONAS   •   SAUBER   PETRONAS',.633,.28+j*.116,.604,.063,
                   'bold','#274692',angle=2)
        path(b,[(.126,.188),(.447,.24),(.629,.328),(.838,.32),(.965,.63),
                ((.744,.544),(.421,.356),(.126,.188))],teal)
        letter(b,'cspb.com',.747,.391,.198,.071,'italic',WHITE)
    elif p=='cover':
        gradient(b,blue,'#3050A5',.132,.887)
        sauber_sun(b,.799,.352,.296,.546)
        letter(b,'Red Bull',.677,.733,.391,.219,'bold',red,WHITE,outline=8)
    elif p=='cockpit':
        letter(b,'21',side(b,.83,-.081),.445,.061,.092,'serif',WHITE)
        b.oval(side(b,.83,-.017),.445,.026,.071,'#AB2526')
        letter(b,'i',side(b,.83,-.017),.445,.023,.091,'italic',WHITE)
        letter(b,'net',side(b,.83,.063),.445,.088,.098,'serif',WHITE)
    elif p=='sill':
        b.clear(blue)
        b.oval(.569,.59,.133,.188,'#681926')
        container(b,.569,.59,.161,.071,WHITE)
        container(b,.569,.59,.049,.223,WHITE)
        for j in range(13):
            a=2*pi*j/13
            b.oval(.569+.166*cos(a),.59+.229*sin(a),.011,.016,'#DAAC52')
    elif p=='tub':
        b.clear(blue)
        path(b,[(.701,0),(1,0),(1,.914),(.756,.788),(.722,.599)],WHITE)
        cs_block(b,.814,.367,.109,.233,ink)
    elif p=='nose':
        b.clear(blue)
        cs_block(b,.499,.147,.687,.109,WHITE)
        letter(b,'Red Bull',.494,.251,.483,.047,'bold',red,WHITE)
        bulls(b,.498,.308,.611,.066)
        letter(b,'CATIA',.493,.481,.481,.043,'bold',WHITE)
        marelli(b,.504,.565,.529,.053,WHITE)
        bridgestone(b,.501,.648,.339,.062,WHITE)
        b.rect(0,.707,1,1,WHITE)
        cs_block(b,.499,.809,.416,.064,ink)
        b.oval(.5,.949,.073,.014,ink)
    elif p=='fin':
        b.clear(blue)
        b.oval(.501,.641,.283,.257,ink)
        letter(b,'CS',.499,.642,.433,.192,'bold',WHITE)
    elif p=='frontWing':
        b.clear(blue)
        if not b.left:
            bib(b,d,.381,.417,.326,.331,'fast',red,WHITE)
        else:
            bull(b,.409,.429,.246,.317,red,WHITE)
        letter(b,'TEMENOS',.511,.864,.77,.131,'regular',WHITE)
    elif p=='frontFlap':
        b.clear(WHITE)
        cs_block(b,.483,.506,.521,.796,ink)
        return True
    elif p=='frontEnd':
        letter(b,'PETRONAS',.421,.674,.698,.233,'black',WHITE)
    elif p=='rearEnd':
        b.clear(blue)
        b.rect(0,.0,1,.397,WHITE)
        cs_block(b,.464,.201,.781,.29,ink)
        bib(b,d,.46,.66,.479,.203,'bold',red,WHITE)
    elif p in ('flap','flapRear'):
        b.clear(ink)
        credit(b,.5,.461,.85,.554,WHITE)
    elif p=='rearLogo':
        panel_text(b,'SAUBER PETRONAS',blue,WHITE,'bold',.762,.431)


def williams(b,p,d,c,l,alt):
    """White nose, dark flanks and a scalloped white patch behind the Compaq panel."""
    white,navy,silver,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        b.clear(navy)
        path(b,[(0,0),(.322,0),(.477,.237),(.401,.438),(.431,.803),(.258,.71),(0,.642)],white)
        bib(b,d,.306,.489,.128,.202,'bold',ink)
        compaq(b,.686,.439,.522,.384,white)
        gradient(b,navy,ink,.86,1)
    elif p=='deck':
        b.clear(white)
        path(b,[(.283,.753),(.821,.716),(.921,.493),(1,.442),(1,1),(.366,1)],navy)
        pin(b,[(.094,.411),(.412,.529),(.703,.598),(.961,.611)],silver,.018)
    elif p=='cover':
        b.clear(navy)
        path(b,[(.64,0),(1,0),(1,.28),(.822,.257),(.657,.155)],white)
        path(b,[(.0,.172),(.332,.561),(.453,.909),(.0,.967)],white)
        allianz(b,.649,.453,.436,.251,white)
        letter(b,'BMW Power',.638,.724,.378,.128,'fast',white)
    elif p=='cockpit':
        b.clear(navy)
        b.rect(0,.831,1,1,white)
        letter(b,'VELTINS',.423,.363,.321,.143,'narrow',white)
    elif p=='sill':
        b.clear(navy)
        container(b,.438,.381,.762,.26,navy,white,.011)
        letter(b,'Castrol',side(b,.438,.084),.38,.533,.187,'fast',white)
        castrol(b,side(b,.438,-.26),.38,.156,.207)
    elif p=='tub':
        b.clear(navy)
        path(b,[(.0,0),(1,0),(1,.943),(.696,.722),(.482,.38),(.219,.135)],white)
        pin(b,[(.34,.101),(.516,.38),(.824,.81),(.992,.974)],silver,.016)
    elif p=='nose':
        b.clear(white)
        letter(b,'BMW Power',.5,.145,.689,.033,'fast',ink)
        container(b,.5,.303,.395,.07,ink)
        letter(b,'F1',.5,.304,.278,.047,'fast',white)
        bib(b,d,.502,.452,.61,.094,'black',ink)
        path(b,[(.04,.399),(.141,.592),((.214,.703),(.784,.703),(.859,.592)),
                (.96,.399),(.951,.928),(.854,.942),(.14,.942),(.048,.928)],navy)
        b.rect(.465,.673,.535,.958,white)
        bmw(b,.501,.672,.366,.069)
    elif p=='fin':
        b.clear(white)
        bmw(b,.526,.434,.513,.433)
    elif p=='frontWing':
        b.clear(navy)
        letter(b,'PAQ' if b.left else 'COM',.581,.655,.661,.408,'fast',white)
    elif p=='frontFlap':
        b.clear(navy)
        nortel(b,.486,.495,.667,.692,white)
        return True
    elif p=='frontEnd':
        diamond(b,.471,.672,.49,.517,white)
        letter(b,'AGF',.474,.677,.342,.156,'regular',ink)
    elif p=='rearEnd':
        letter(b,'REUTERS',.455,.132,.687,.076,'bold',white)
        container(b,.441,.31,.802,.139,navy,white,.006)
        letter(b,'Castrol',.518,.309,.537,.091,'fast',white)
        castrol(b,.154,.316,.145,.087)
    elif p=='flap':
        b.clear(navy)
        compaq(b,.499,.471,.767,.654,white)
    elif p=='flapRear':
        panel_text(b,'BMW Power',white,ink,'fast',.733,.493)
    elif p=='rearLogo':
        panel_text(b,'MICHELIN',white,ink,'italic',.541,.438)


ARTISTS = {
    '2001-arrows-a22': arrows,
    '2001-bar-003': bar,
    '2001-benetton-b201': benetton,
    '2001-jaguar-r2': jaguar,
    '2001-jordan-ej11': jordan,
    '2001-mclaren-mp4-16': mclaren,
    '2001-minardi-ps01': minardi,
    '2001-minardi-ps01b': minardi,
    '2001-prost-ap04': prost,
    '2001-sauber-c20': sauber,
    '2001-williams-fw23': williams,
}


def draw(b, part, d, c, l, alternate):
    return paint(ARTISTS, b, part, d, c, l, alternate)
