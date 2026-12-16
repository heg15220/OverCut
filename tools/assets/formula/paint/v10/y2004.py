"""2004. Paint masks after contemporary race and launch photographs.

Specific versions include the Jaguar R5B at Shanghai, the original short
centre of the FW26 and the TF104B's revised undercut.
"""

from livery import pin, ribbon

from .marks import (
    BLACK, BLUE, RED, WHITE, allianz, bib, bmw, bridgestone, bull, bulls, castrol,
    container, credit, gradient, hexagon, leaper, letter, lucky, michelin, mild,
    mobil, paint, panel_text, path, renault, side, silver_flash, stack, star,
    telefonica, west,
)
from .cologne import toyota
from .projection import Sail
from .y2001 import att
from .y2003 import (
    bar as bar005, hanjin, hp_flag, mclaren as mp417, r23b, sauber as c22,
    suisse, williams as fw25,
)


def bar(b,p,d,c,l,alt):
    """BAR 006. Red, champagne and black bars stop short of the white nose tip."""
    white,red,gold,ink=c['base'],c['second'],c['accent'],c['dark']
    champagne='#B9AF7D'
    if p=='rearLogo' and d.id=='2004-bar-006':
        b.clear(white)
        letter(b,'LUCKY STRIKE',.422,.599,.512,.453,'black',ink)
    elif p=='pod':
        lucky(b,.733,.49,.332,1.338,white,tilt=14)
        b.rect(.028,.942,.908,1,ink)
        michelin(b,.451,.972,.17,.064,white)
        letter(b,'LUCKY STRIKE',.901,.058,.158,.046,'black',ink)
    elif p=='deck':
        b.clear(white)
        lucky(b,.733,1.128,.331,.737,white,line=False)
        letter(b,'LUCKY STRIKE',.674,.534,.474,.161,'black',ink)
        path(b,[(0,.0),(.345,.11),(.272,.348),(.0,.397)],ink)
    elif p=='cover':
        b.clear(white)
        path(b,[(.0,0),(1,.0),(1,.456),(.79,.487),(.0,.83)],ink)
        path(b,[(.421,0),(.714,0),(.795,.481),(.562,.584)],champagne)
        path(b,[(.743,.0),(1,.0),(1,.727),(.837,.56)],red)
        pin(b,[(.723,.0),(.794,.481),(.845,.596)],white,.019)
        letter(b,'HONDA',.679,.615,.387,.154,'serif',red,angle=7)
        lucky(b,.863,.167,.112,.171,white,tilt=0)
        b.oval(.877,.414,.048,.077,white)
        b.oval(.877,.414,.044,.067,red)
        letter(b,'E',.877,.414,.041,.067,'bold',white)
    elif p=='cockpit':
        b.clear(red)
        path(b,[(.0,.341),(.4,.627),(.791,.716),(1,.693),(1,1),(0,1)],white)
        container(b,.453,.464,.139,.109,ink)
        letter(b,'BAR',.453,.465,.114,.064,'fast',white)
        letter(b,'Ray-Ban',.848,.502,.207,.158,'italic',white)
    elif p=='tub':
        b.clear(white)
        for u,v,col in ((-.041,.226,red),(.234,.47,champagne),(.478,.737,ink)):
            path(b,[(u,.003),(v,.005),(v+.028,.277),(u+.031,.272)],col)
        letter(b,'Ray-Ban',.112,.139,.129,.135,'italic',white)
        letter(b,'INTERCOND',.336,.14,.181,.074,'bold',white)
        letter(b,'BARf1.com',.839,.491,.142,.118,'bold',ink)
        for k in (-1,0,1):
            b.path([(.158,.501),(.123+k*.018,.368+.038*abs(k)),(.158+k*.027,.354),
                    (.169,.478)],ink)
        letter(b,'BRITISH AMERICAN',.158,.546,.116,.052,'serif',ink)
        letter(b,'TOBACCO',.158,.611,.084,.047,'serif',ink)
    elif p=='nose':
        lucky(b,.5,.122,.643,.118,white,tilt=11)
        bib(b,d,.501,.375,.541,.091,'bold',ink)
        lucky(b,.5,.69,.59,.109,white,tilt=0)
        letter(b,'WORLD',.5,.789,.39,.022,'fast',BLUE)
        letter(b,'RACING',.5,.816,.428,.02,'bold',BLUE)
        container(b,.5,.895,.231,.049,red)
        letter(b,'H',.502,.895,.177,.034,'bold',white)
    elif p=='fin':
        b.clear(white)
        pin(b,[(.213,.86),(.999,.834)],ink,.016)
    elif p=='frontEnd':
        b.clear(ink)
        letter(b,'LUCKIES',.427,.664,.731,.281,'fast',white)
    elif p=='rearEnd':
        b.clear(ink)
        stack(b,[('MAC',.094,.413,.096,'fast',white),
                 ('TOOLS',.17,.411,.052,'black',white)],x=.665)
        letter(b,'INTERCOND',.478,.29,.794,.082,'bold',white)
        b.oval(.321,.619,.269,.148,white)
        b.oval(.321,.619,.248,.137,ink)
        letter(b,'LUCKY',.323,.579,.385,.066,'black',white)
        letter(b,'STRIKE',.324,.662,.414,.067,'black',white)
    else:
        return bar005(b,p,d,c,l,alt)


# Compact stroke drawings for Klien's Shanghai R5B. Vector lettering makes this
# reproducible on Blender hosts without CJK fonts. Grid 0..20, y descending.
SHANGHAI = {
    '滙': (
        ((1,1),(4,4)),((0,6),(3,8)),((1,13),(2,16),(5,6)),((2,15),(3,19)),
        ((7,19),(7,1),(19,1)),((7,19),(20,19)),((12,2),(8,9)),
        ((10,6),(10,17)),((14,3),(16,5)),((11,6),(19,6)),((14,6),(14,16)),
        ((10,9),(19,9)),((10,12),(19,12)),((10,16),(19,16)),
    ),
    '豐': (
        ((2,1),(2,8),(18,8),(18,1)),((10,0),(10,8)),
        ((4,2),(8,2)),((4,4),(8,4)),((4,6),(8,6)),((6,0),(6,7)),
        ((12,2),(16,2)),((12,4),(16,4)),((12,6),(16,6)),((14,0),(14,7)),
        ((1,10),(19,10)),((4,12),(16,12),(16,15),(4,15),(4,12)),
        ((6,15),(8,19)),((14,15),(12,19)),((0,19),(20,19)),
    ),
    '捷': (
        ((4,0),(4,19),(1,18)),((0,5),(7,5)),((0,13),(7,10)),
        ((8,2),(20,2)),((13,0),(13,17)),((8,5),(18,5),(18,11),(8,11)),
        ((7,8),(20,8)),((13,14),(18,14)),((10,12),(9,16),(6,19)),
        ((9,15),(13,18),(20,19)),
    ),
    '豹': (
        ((0,3),(9,0)),((0,4),(2,7)),((4,3),(5,5)),((9,3),(3,8),(0,9)),
        ((5,7),(8,11),(8,17),(6,20),(3,18)),((6,10),(3,12),(0,13)),
        ((7,13),(4,16),(0,18)),((14,0),(10,8)),((13,4),(19,4),(18,18),(16,19),(14,17)),
        ((12,9),(15,12)),
    ),
}


def logotype(b,name,x,y,w,h,ink):
    for i,c in enumerate(name):
        u=side(b,x,(i-.5)*.546*w)
        for stroke in SHANGHAI[c]:
            pts=[(side(b,u,(a-10)*w*.0217),y+(v-10)*h*.0495) for a,v in stroke]
            pin(b,pts,ink,h*(.051 if stroke[0][1]==stroke[1][1] else .073))


def dupont(b,x,y,w,h,ground):
    b.oval(x,y,w*.497,h*.489,WHITE)
    b.oval(x,y,w*.473,h*.442,ground)
    letter(b,'DU PONT',x,y,w*.832,h*.68,'narrow',WHITE)


def hangar(b,x,y,w,h):
    bulls(b,x,y-h*.152,w*.689,h*.558)
    letter(b,'HANGAR-7',x,y+h*.294,w,.304*h,'serif',WHITE)


def jaguar(b,p,d,c,l,alt):
    """R5 at Monza and R5B-06, the lightened car No. 15 in China."""
    china=d.id.endswith('r5b')
    green,white,red,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='rearLogo' and d.id in ('2004-jaguar-r5','2004-jaguar-r5b'):
        b.clear(green)
        b.oval(.504,-.39,.175,1.034,white)
        b.oval(.504,-.39,.154,.968,red)
        b.oval(.504,-.39,.121,.81,white)
        container(b,.504,.524,.436,.637,ink)
        letter(b,'BECK’S',.504,.516,.391,.472,'bold',white)
    elif p=='pod':
        b.clear(white)
        path(b,[(.0,.0),(.563,.0),(.456,.584),(.543,.968),(.0,.878)],green)
        path(b,[(.0,.0),(.997,.0),(.994,.093),(.571,.157),(.223,.247),(.0,.336)],green)
        hexagon(b,.725,.521,.529,.902,red)
        b.rect(.996,.0,1,.936,green)
        b.rect(.021,.936,1,1,ink)
    elif p=='deck':
        b.clear(green)
        gradient(b,green,'#33865C',.293,.707)
        gradient(b,'#33865C',green,.707,.953)
        b.oval(.889,.788,.056,.117,white)
        b.oval(.889,.788,.051,.11,red)
        b.oval(.889,.788,.04,.084,white)
        if d.id not in ('2004-jaguar-r5','2004-jaguar-r5b'):
            container(b,.889,.85,.138,.093,ink)
            letter(b,'BECK’S',.889,.85,.129,.061,'bold',white)
        castrol(b,.525,.264,.141,.099)
    elif p=='cover':
        gradient(b,ink,green,.031,.818)
        leaper(b,.062,.141,.796,.653)
        castrol(b,.797,.734,.157,.084)
        letter(b,'BECK’S',.84,.097,.171,.071,'bold',white)
    elif p=='cockpit':
        b.clear(green)
        u=side(b,.405,-.056)
        if china:
            logotype(b,'滙豐',u,.416,.236,.195,white)
        else:
            letter(b,'HSBC',u,.417,.248,.18,'serif',white)
        hexagon(b,side(b,.405,.156),.418,.121,.172,red)
    elif p=='sill':
        b.clear(white)
        if china:
            logotype(b,'捷豹',.454,.59,.409,.319,ink)
        else:
            container(b,.22,.635,.142,.258,green)
            letter(b,'R',.263,.635,.203,.241,'fast',red)
            letter(b,'PERFORMANCE',.523,.684,.32,.073,'fast',ink)
    elif p=='tub':
        b.clear(green)
        line=[(.0,.099),((.249,.108),(.263,.357),(.49,.841))]
        path(b,line+[(.62,1),(.0,1)],white)
        path(b,line,red,.046)
        att(b,.111,.363,.176,.162,'#2E79AD')
        dupont(b,.809,.419,.146,.257,green)
        container(b,.624,.247,.115,.129,BLUE)
        michelin(b,.624,.249,.109,.094)
    elif p=='nose':
        dupont(b,.499,.122,.623,.059,green)
        letter(b,'UGS',.504,.233,.424,.037,'bold',white)
        hangar(b,.503,.375,.544,.082)
        letter(b,'15' if china else d.number,.502,.561,.588,.086,'bold',white)
        for k in range(5):
            b.oval(.507,.726-.011*k,.126-.012*k,.011,white)
        b.oval(.508,.666,.05,.011,white)
        pin(b,[(.496,.68),(.343,.671),(.317,.628)],white,.006)
        dupont(b,.502,.809,.416,.043,green)
        b.oval(.504,.912,.107,.021,white)
        b.oval(.504,.912,.087,.017,red)
        letter(b,'J',.507,.912,.069,.021,'italic',white)
    elif p=='fin':
        b.clear(green)
        hangar(b,.494,.467,.873,.464)
    elif p=='frontWing':
        b.clear(red)
        # A single word crosses the centre of the scarlet primary.
        letter(b,'Pioneer',1.,.633,1.623,.421,'fast',white)
    elif p=='frontFlap':
        b.clear(white)
        letter(b,'UGS',.421,.675,.351,.353,'bold',BLUE)
        path(b,[(.174,.467),(.303,.121),(.274,.434),(.257,.231),(.083,.247)],BLUE)
        return True
    elif p=='frontEnd':
        b.clear(white)
        letter(b,'HSBC',side(b,.438,-.119),.697,.488,.313,'serif',BLACK)
        hexagon(b,side(b,.448,.267),.699,.221,.294,red)
    elif p=='rearEnd':
        b.clear(green)
        container(b,.463,.215,.836,.119,BLUE)
        michelin(b,.464,.216,.806,.089)
        hangar(b,.398,.574,.591,.248)
    elif p=='flap':
        b.clear(white)
        for u in (.257,.743):
            hexagon(b,u,.518,.51,1.059,red)
    elif p=='flapRear':
        b.clear(white)
        if china:
            logotype(b,'滙豐',.341,.477,.428,.661,ink)
        else:
            letter(b,'HSBC',.357,.48,.509,.704,'serif',ink)
        hexagon(b,.756,.491,.273,.814,red)


def royal(b,x,y,w,h):
    """Twin line script before the front of the inlet on EJ14 and EJ15."""
    for k,color in ((1.04,WHITE),(1,'#BC2430')):
        b.path([(x-.5*k*w,y),(x,y-.5*k*h),(x+.5*k*w,y),(x,y+.5*k*h)],color)
    letter(b,'Royal',x,y-.135*h,.652*w,.29*h,'black',BLACK,WHITE,outline=8)
    letter(b,'Plastic',x,y+.15*h,.722*w,.256*h,'black',BLACK,WHITE,outline=8)


def focus(b,x,y,w,h):
    """Belgian GP. Green disc in an upward blue crescent."""
    b.oval(x,y-.162*h,.164*w,.174*h,'#4CAF66')
    path(b,[(x-.497*w,y-.397*h),
            ((x-.111*w,y+.246*h),(x+.149*w,y+.297*h),(x+.486*w,y-.48*h)),
            ((x+.436*w,y+.233*h),(x-.017*w,y+.454*h),(x-.497*w,y-.397*h))],
         '#159ED4')
    letter(b,'child focus',x,y+.422*h,w*1.479,h*.229,'thin','#48525E')


def jordan(b,p,d,c,l,alt):
    """EJ14 in the Ardennes. The main black border joins all the way to the tub."""
    yellow,black,red,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        b.clear(black)
        path(b,[(0,0),(.36,0),(.297,.154),(.164,.623),(.0,.781)],yellow)
        path(b,[(0,0),(1,0),(1,.084),(.582,.061),(.324,.083)],yellow)
        letter(b,'Trust',.716,.392,.489,.483,'bold',WHITE)
        for k in range(2):
            b.oval(.396+.076*k,.843,.031,.079,'#A88532')
            b.oval(.396+.076*k,.843,.028,.068,black)
        letter(b,'Jordan',.437,.844,.163,.059,'italic','#D6B046')
    elif p=='deck':
        b.clear(yellow)
        path(b,[(0,.0),(.17,.151),(.27,.54),(.0,.43)],black)
        pin(b,[(.342,.912),(.62,.976),(.998,.945)],'#D6B722',.01)
    elif p=='cover':
        b.clear(yellow)
        focus(b,.637,.452,.196,.423)
        letter(b,'from BAHRAIN',side(b,.638,-.267),.632,.211,.063,'bold','#524029')
        b.mark('Ford',.864,.224,.141,.15)
        b.oval(.883,.638,.04,.064,WHITE)
        b.oval(.883,.638,.037,.055,red)
        letter(b,'E',.883,.639,.029,.083,'bold',WHITE)
        b.oval(.905,.452,.036,.049,'#D6B33D')
        b.oval(.905,.452,.031,.042,'#8E99A1')
    elif p=='fin':
        b.clear(yellow)
    elif p=='coverTop':
        b.clear(yellow)
        rand(b,.441,.402,.633,.336,ink)
    elif p=='cockpit':
        b.clear(yellow)
        b.rect(.0,.897,1,1,ink)
        container(b,.239,.533,.16,.045,ink)
        letter(b,'JORDAN',.236,.528,.128,.03,'regular',WHITE)
    elif p=='tub':
        b.clear(yellow)
        path(b,[(0,.283),(.414,.273),(.626,.249),(.641,1),(0,1)],ink)
        royal(b,.089,.51,.159,.372)
        letter(b,'B+H',.808,.439,.192,.288,'fast',ink)
        pin(b,[(.646,.923),(.826,.858),(.982,.756)],ink,.029)
    elif p=='sill':
        b.clear(black)
        path(b,[(.57,.607),(.673,.227),(.964,.173),(.963,.974),(.617,.984)],yellow)
        letter(b,'MENARDS',.759,.586,.314,.177,'black',ink)
        letter(b,'F1london.com',.139,.9,.179,.046,'regular',yellow)
    elif p=='nose':
        b.clear(yellow)
        letter(b,'BENSON + HEDGES',.502,.127,.791,.028,'black',ink)
        container(b,.501,.269,.712,.071,ink)
        letter(b,'Trust',.503,.269,.62,.053,'bold',WHITE)
        letter(b,'JORDAN',.498,.441,.611,.039,'black',ink)
        letter(b,'V10',.499,.509,.688,.073,'fast',red,WHITE)
        bridgestone(b,.502,.719,.414,.068,ink,WHITE)
        bib(b,d,.501,.857,.354,.047,'fast',ink)
    elif p=='frontWing':
        b.clear(ink)
        b.rect(.0,.907,1,1,'#433C35')
    elif p=='frontFlap':
        b.clear(ink)
        letter(b,'Trust',.49,.491,.674,.465,'bold',WHITE)
        return True
    elif p=='frontEnd':
        b.clear(yellow)
        path(b,[(0,.334),(.984,.499),(.927,.51),(0,.377)],'#E4B321')
        b.rect(0,.866,1,1,black)
    elif p=='rearEnd':
        b.clear(yellow)
        letter(b,'speed master',.462,.151,.805,.071,'italic',BLUE)
        letter(b,'LUBEX',.457,.267,.623,.081,'black',BLUE)
        b.path([(.121,.548),(.269,.366),(.426,.539),(.593,.396),(.607,.499),
                (.447,.615),(.287,.487),(.199,.626)],red)
        letter(b,'SHARP',.402,.708,.674,.085,'bold',red)
    elif p in ('flap','flapRear'):
        panel_text(b,'BENSON + HEDGES',ink,WHITE,'black',.947,.602)


def rand(b,x,y,w,h,ink):
    """RAND Worldwide monogram on the small yellow trailing fence."""
    def at(u,v):
        return (side(b,x,(u-.5)*w),y+(v-.5)*h)
    path(b,[at(.333,.15),(at(.21,.02),at(.006,.009),at(.018,.39)),
            (at(.021,.733),at(.133,1.176),at(.303,.832)),at(.112,.37),
            at(.269,.363),(at(.324,.38),at(.369,.215),at(.333,.15))],ink,.049*h)
    letter(b,'AND',side(b,x,.158*w),y-.094*h,.667*w,.409*h,'serif',ink)
    letter(b,'WORLDWIDE',side(b,x,.228*w),y+.229*h,.489*w,.091*h,'regular',ink)


def mclaren(b,p,d,c,l,alt):
    """Monza trim of the MP4-19B. Paper-thin Dayglo edging and a smaller star."""
    silver,black,red,ink=c['base'],c['second'],c['accent'],c['dark']
    orange='#FA3726'
    if p=='pod':
        b.clear(ink)
        silver_flash(b,.693,.507,.649,1.089,ink,'#F4F4F4',.041)
        west(b,.69,.438,.413,.427)
        path(b,[(.161,.0),(.499,.064),(.682,.022),(.428,.0)],orange)
    elif p=='deck':
        b.clear('#303541')
        gradient(b,'#9FA1B0','#161922',0,.235)
        path(b,[(.301,.32),(.467,.349),((.55,.492),(.666,.525),(.847,.536)),
                ((.65,.607),(.434,.566),(.301,.32))],orange)
        pin(b,[(.146,.047),(.633,.091),(.927,.136)],'#EBEDF1',.018)
        path(b,[(.212,.972),(.527,.779),(.907,.839),(.983,.985)],'#666C7D')
        pin(b,[(.554,.824),(.853,.861),(.992,.977)],orange,.024)
    elif p=='cover':
        gradient(b,'#6B737C','#E1E3E9',0,.384)
        gradient(b,'#E1E3E9','#ABB0BA',.384,.857)
        mobil(b,.698,.436,.347,.164,ink)
        star(b,side(b,.595,-.234),.673,.076,.157,ink)
        letter(b,'Mercedes-Benz',side(b,.596,.059),.674,.474,.157,'serif',ink)
        container(b,.881,.165,.102,.091,ink)
        letter(b,'BOSS',.881,.151,.083,.051,'serif',WHITE)
        letter(b,'HUGO BOSS',.881,.192,.085,.023,'bold',WHITE)
        b.rect(0,.866,1,1,ink)
    elif p=='tub':
        b.clear(ink)
        path(b,[(0,0),(1,0),(1,.086),(.778,.035),(.488,.037),(.196,.105),(0,.14)],silver)
        path(b,[(.392,.103),(.724,.045),(.91,.093),(.985,.157),
                (1,.213),(1,.983),(.966,.602),(.837,.219),(.626,.092)],orange)
        letter(b,'SIEMENS',.153,.391,.254,.189,'black',WHITE)
    elif p=='sill':
        b.clear(black)
        pin(b,[(.003,.94),(.485,.91),(.942,.97)],silver,.029)
    elif p=='nose':
        gradient(b,'#DBDBDE','#F3F4F7',0,.413)
        gradient(b,'#F3F4F7','#C6C9D3',.413,.928)
        letter(b,'SIEMENS',.502,.164,.711,.034,'black',ink)
        west(b,.501,.317,.704,.058)
        bib(b,d,.5,.468,.553,.052,'regular',ink)
        letter(b,'SIEMENS',.5,.645,.766,.023,'black',ink)
        path(b,[(.071,.68),(.919,.68),(.607,.744),(.071,.744)],'#172446')
        letter(b,'SAP',.416,.712,.527,.032,'black',WHITE)
        letter(b,'Mobil',.501,.801,.762,.025,'black',ink)
        container(b,.5,.834,.196,.03,ink)
        letter(b,'1',.501,.834,.101,.023,'black',WHITE)
        b.oval(.504,.943,.469,.071,'#282B35')
        b.oval(.504,.933,.396,.031,'#DDDFE3')
        b.oval(.504,.933,.357,.028,'#282B35')
        path(b,[(.504,.903),(.558,.932),(.817,.95),(.504,.937),
                (.191,.95),(.449,.932)],'#E6E7ED')
        for s in (-1,1):
            u=.5+s*.5
            path(b,[(u,.748),(.5+s*.388,.912),(.5+s*.466,.984),(u,1)],ink)
        path(b,[(0,.921),((.038,.975),(.869,.991),(1,.921)),(1,1),(0,1)],orange)
    elif p=='frontWing':
        b.clear('#14151A')
        gradient(b,'#282A30','#54565A',.02,.58,False)
        gradient(b,'#54565A',ink,.58,.91,False)
        pin(b,[(0,.928),(.993,.936)],'#737883',.019)
    elif p=='frontFlap':
        b.clear('#191A1E')
        gradient(b,'#26292F','#91959B',0,.23,False)
        gradient(b,'#91959B','#191A1E',.23,.846,False)
        pin(b,[(0,.958),(.993,.948)],'#686B74',.028)
        return True
    elif p=='rearEnd':
        b.clear(black)
        letter(b,'SCHÜCO',.457,.152,.757,.086,'bold',WHITE)
        b.oval(.454,.323,.334,.115,WHITE)
        b.oval(.454,.323,.319,.105,ink)
        b.oval(.454,.323,.306,.096,WHITE)
        letter(b,'Henkel',.451,.324,.519,.095,'bold',ink)
        b.oval(.534,.619,.073,.04,WHITE)
        b.oval(.534,.619,.047,.025,red)
    else:
        return mp417(b,p,d,c,l,alt)


def eros(b,x,y,w,h):
    """Single amber R between two condensed white upright letters."""
    for i,chr_ in enumerate('EROS'):
        letter(b,chr_,side(b,x,(i-1.5)*.251*w),y,.245*w,h,'narrow',
               '#EE891F' if chr_=='R' else WHITE)


def muermans(b,x,y,w,h):
    letter(b,'muermans',x,y-.168*h,w,h*.622,'bold','#1B2538')
    for s in (-1,1):
        container(b,x+s*w*.343,y+h*.286,w*.294,h*.069,'#3A5174')
    letter(b,'GROUP',x,y+h*.27,w*.307,h*.256,'serif','#192B4A')


def minardi(b,p,d,c,l,alt):
    """PS04B. White, arched late-season shoulders with Connect and Golden Palace."""
    black,white,green,ink=c['base'],c['second'],c['accent'],c['dark']
    red='#BD202E'
    if p=='rearLogo' and d.id=='2004-minardi-ps04':
        b.clear(white)
        letter(b,'GOLDEN PALACE',.504,.343,.693,.378,'bold',black)
        letter(b,'.COM',.5,.718,.309,.342,'bold',black)
    elif p=='pod':
        b.clear(white)
        line=[(.02,.331),(.266,.553),((.38,.764),(.732,.814),(.987,.814))]
        path(b,line+[(1,1),(0,1)],black)
        path(b,line,red,.024)
        letter(b,'CONNECT',.753,.349,.423,.244,'italic',black)
        letter(b,'Communications',.756,.56,.395,.072,'regular',black)
        pin(b,[(.543,.496),(.879,.469),(.97,.439)],red,.018)
        letter(b,'Jupiler   Cofibra   Beta   minardi.it',.697,.923,.503,.072,'fast',white)
    elif p=='deck':
        b.clear(white)
        if d.id!='2004-minardi-ps04':
            letter(b,'GOLDEN PALACE',.887,.685,.201,.102,'bold',black)
            letter(b,'.COM',.884,.801,.091,.087,'bold',black)
        letter(b,'CONNECT',.598,.462,.316,.098,'italic',black)
        b.oval(.681,.582,.042,.063,'#E2B85C')
        pin(b,[(.0,.375),(.343,.212),(.872,.038)],'#B2B4B5',.022)
    elif p=='cover':
        b.clear(green)
        gradient(b,'#285E39','#187551',.223,.873)
        letter(b,'SUPERFUND',.605,.477,.523,.188,'bold',white,angle=14)
        letter(b,'THE FUTURE OF INVESTING',.608,.649,.412,.053,'regular',white,angle=14)
        letter(b,'COSWORTH',.681,.877,.309,.122,'bold',white)
        b.oval(.910,.197,.052,.082,white)
        b.oval(.910,.197,.042,.071,green)
        letter(b,'S',.910,.197,.057,.091,'serif',white)
        b.rect(.0,.916,1,1,black)
    elif p=='cockpit':
        b.clear(black)
        pin(b,[(.001,.225),(.507,.584),(.738,.38),(.998,.043)],red,.046)
        letter(b,'UNIQA',.439,.621,.317,.184,'regular',white)
    elif p=='tub':
        b.clear(black)
        line=[(.0,.206),(.441,.227),(.964,.87),(1,.866)]
        path(b,line+[(1,0),(0,0)],white)
        pin(b,line,red,.036)
        letter(b,'UNIQA',.091,.363,.164,.149,'regular',white)
        letter(b,'CBS Lloret',.138,.856,.196,.059,'thin',white)
    elif p=='sill':
        b.clear(black)
        eros(b,.521,.477,.418,.371)
        letter(b,'CBS Lloret',.518,.811,.542,.136,'italic',white)
    elif p=='nose':
        b.clear(white)
        path(b,[(.066,.0),(.941,.0),(.712,.249),(.778,.549),(1,1),(0,1),(.222,.549),(.272,.249)],ink)
        for s in (-1,1):
            pin(b,[(.5+s*.436,.0),(.5+s*.211,.248),(.5+s*.274,.549),(.5+s*.494,.973)],red,.007)
        letter(b,'UNIQA',.5,.099,.621,.048,'regular',white)
        bib(b,d,.5,.259,.524,.071,'fast',white,black)
        letter(b,'COSWORTH',.503,.437,.461,.031,'bold',white)
        letter(b,'SUPERFUND',.5,.544,.377,.022,'bold',white)
        letter(b,'Beta',.5,.658,.337,.044,'bold','#EDC248')
        letter(b,'MINARDI',.498,.74,.428,.03,'italic',white)
        bridgestone(b,.501,.869,.344,.064,white)
    elif p=='frontWing':
        b.clear(black)
    elif p=='frontFlap':
        b.clear(white)
        # Indianapolis and the detailed Belgian GP photographs show the
        # pale blue field with a nested square rather than a full wordmark.
        container(b,.242,.566,.294,.636,'#8AD8F4')
        container(b,.242,.585,.228,.555,WHITE)
        container(b,.242,.608,.198,.496,'#24376A')
        letter(b,'T',.243,.605,.155,.39,'serif',white)
        return True
    elif p=='frontEnd':
        b.clear(black)
        container(b,.432,.714,.787,.248,white)
        bridgestone(b,.433,.713,.729,.19,BLACK)
    elif p=='rearEnd':
        b.clear(ink)
        eros(b,.445,.311,.749,.429)
    elif p in ('flap','flapRear'):
        b.clear(white)
        muermans(b,.5,.498,.926,.811)

def swirl(b,x,y,w,h,ink=WHITE,edge='#1E4779',angle=0):
    """The twisted pair of strokes across the R24 fairing and shutters."""
    from math import sin, cos, radians
    a=radians(angle)
    def pt(u,v):
        du=(u-.5)*w
        dv=(v-.5)*h
        return (side(b,x,du*cos(a)+dv*sin(a)/b.aspect),y-du*sin(a)*b.aspect+dv*cos(a))
    for i in range(2):
        def at(u,v):
            return pt(1-u,1-v) if i else pt(u,v)
        arch=[at(.14,.844),(at(-.12,.467),at(.103,.065),at(.457,.055)),
              (at(.842,.04),at(1.026,.436),at(.852,.672)),
              (at(.86,.442),at(.681,.228),at(.458,.243)),
              (at(.289,.244),at(.233,.362),at(.314,.421)),
              (at(.353,.457),at(.449,.491),at(.531,.514)),
              (at(.239,.522),at(.127,.456),at(.093,.382)),
              (at(.058,.54),at(.065,.717),at(.14,.844))]
        path(b,arch,edge,.027*h)
        path(b,arch,ink)


def imode(b,x,y,w,h,ink):
    """i-mode's separate dot and short serif."""
    b.oval(x,y-.399*h,w*.219,h*.115,ink)
    path(b,[(x-.159*w,y-.204*h),(x+.166*w,y-.204*h),
            (x+.133*w,y+.155*h),(x+.204*w,y+.232*h),
            (x-.218*w,y+.227*h),(x-.121*w,y+.118*h)],ink)
    letter(b,'M O D E',x,y+.417*h,w,.169*h,'bold',ink)


def renault04(b,p,d,c,l,alt):
    """R24B with blue sidepods in the Belgian round, i-mode lower boards."""
    blue,yellow,white,navy=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        b.clear(blue)
        gradient(b,'#76BEEB',blue,0,.261)
        gradient(b,blue,'#276CA1',.261,.893)
        path(b,[(0,.711),(.353,.89),(.914,.849),(1,.696),(1,1),(0,1)],navy)
        mild(b,.707,.486,.508,.334,navy,white,False,11)
        letter(b,'VERITAS',side(b,.744,-.085),.924,.159,.059,'serif',white)
        michelin(b,side(b,.744,.097),.917,.183,.105,white)
    elif p=='deck':
        b.clear(blue)
        gradient(b,'#2989C9','#7DC1E8',.122,.782)
        swirl(b,.803,.704,.227,.403,white,navy,15)
        pin(b,[(.023,.073),(.527,.107),(.871,.143)],navy,.015)
    elif p=='cover':
        b.clear(blue)
        path(b,[(0,1),(.41,.861),(.788,.658),(.998,.633),(1,1)],yellow)
        line=[(.013,.799),((.18,.795),(.536,.638),(.997,.568))]
        path(b,line+[(1,1),(.0,1)],yellow)
        path(b,line,navy,.035)
        mild(b,.625,.483,.449,.179,navy,white,False,7)
        swirl(b,.659,.211,.242,.307,white,navy)
        letter(b,'RENAULT',.434,.808,.321,.136,'serif',BLACK,angle=8)
        letter(b,'elf',.663,.74,.089,.147,'black',white,navy,angle=7,outline=8)
    elif p=='tub':
        b.clear(yellow)
        path(b,[(0,.0),(.781,.0),(.59,.134),(.312,.064),(.0,.104)],navy)
        letter(b,'elf',.078,.323,.127,.218,'black',white,navy,outline=9)
        hanjin(b,.279,.296,.206,.219)
        letter(b,'elf',.786,.436,.089,.176,'bold',white,navy,outline=8)
        path(b,[(.908,.836),(.919,.0),(1,.0),(1,1),(.808,1)],navy)
    elif p=='sill':
        b.clear(navy)
        path(b,[(0,.0),(1,.0),(1,.092),(.457,.131),(.0,.312)],yellow)
        imode(b,.574,.546,.295,.578,yellow)
        pin(b,[(.0,.889),(.83,.959)],'#39699F',.029)
    elif p=='nose':
        b.clear(yellow)
        path(b,[(0,0),(1,0),(.933,.408),(.515,.445),(.033,.415)],navy)
        path(b,[(.047,0),(.948,0),(.874,.399),(.489,.433),(.089,.397)],blue)
        swirl(b,.497,.103,.686,.114,white,navy)
        mild(b,.5,.283,1.336,.068,navy,white,slope=-90)
        bib(b,d,.495,.489,.253,.039,'bold',navy,white)
        letter(b,'elf',.5,.566,.467,.059,'black',white,navy,outline=9)
        renault(b,.5,.69,.478,.076,navy,'#555969')
        b.oval(.498,.821,.226,.025,white)
        b.oval(.498,.821,.201,.02,'#585E6A')
        letter(b,'elf',.502,.924,.276,.042,'bold',white,navy,outline=8)
    elif p=='fin':
        b.clear(blue)
    elif p=='frontWing':
        b.clear(navy)
        b.rect(0,.223,1,.778,blue)
        b.rect(.218,.689,.385,.779,yellow)
        imode(b,.682,.691,.1,.326,yellow)
    elif p=='frontFlap':
        b.clear(blue)
        swirl(b,.314,.377,.294,.694,white,navy)
        mild(b,.337,.811,.542,.13,navy,white)
        return True
    elif p in ('rearEnd','frontEnd'):
        b.clear(navy)
        if p=='frontEnd':
            telefonica(b,.422,.68,.682,.31,yellow)
        else:
            michelin(b,.451,.114,.77,.1,white)
            pin(b,[(0,.198),(.88,.198)],yellow,.014)
            imode(b,.423,.433,.649,.468,yellow)
    elif p=='flap':
        b.clear(navy)
        telefonica(b,.484,.485,.9,.77,yellow)
    else:
        return r23b(b,p,d,c,l,alt)


def sauber(b,p,d,c,l,alt):
    """C23. The turquoise wave continues into the cockpit surround."""
    blue,teal,yellow,ink=c['base'],c['second'],c['accent'],c['dark']
    scarlet='#C92922'
    if p=='rearLogo' and d.id=='2004-sauber-c23':
        b.clear(blue)
        letter(b,'Red Bull',.384,.507,.505,.609,'bold',scarlet,WHITE,outline=8)
    elif p=='pod':
        b.clear(blue)
        path(b,[(.009,.556),((.196,.036),(.446,.092),(.693,.421)),
                ((.778,.527),(.958,.422),(.998,.44)),(1,.943),
                ((.581,.941),(.304,.946),(.009,.556))],teal)
        path(b,[(.175,.113),(.372,.261),(.634,.358),(.441,.131)],'#42C1B8')
        letter(b,'SYNTIUM',.449,.191,.128,.101,'narrow',yellow)
        letter(b,'MALAYSIA',.763,.259,.297,.126,'black',scarlet,WHITE,outline=6)
        letter(b,'PETRONAS',.643,.573,.517,.28,'black',WHITE,ink,outline=5)
        b.rect(0,.963,1,1,ink)
    elif p=='deck':
        b.clear(blue)
        ribbon(b,lambda x: .083+.32*(1-x)**1.95,0,.358,teal,'#50C9C2')
        credit(b,.689,.367,.26,.067,WHITE)
        if d.id!='2004-sauber-c23':
            letter(b,'Red Bull',.892,.648,.167,.112,'bold',scarlet,WHITE,outline=7)
    elif p=='cover':
        gradient(b,'#294E9B',blue,.287,.857)
        b.oval(.945,.297,.178,.276,yellow)
        bull(b,.745,.312,.31,.327,scarlet,WHITE,outline=.016)
        letter(b,'Red Bull',.696,.642,.412,.197,'bold',scarlet,WHITE,outline=6)
        path(b,[(.402,1),(.633,.897),(.815,.872),(.997,.91),(1,1)],teal)
    elif p=='cockpit':
        b.clear(blue)
        path(b,[(0,.366),(.333,.283),((.742,.158),(.823,.592),(.994,.474)),
                (1,.688),(.761,.788),(.284,.684),(.0,.769)],teal)
        credit(b,.369,.539,.381,.13)
    elif p=='tub':
        b.clear(blue)
        letter(b,'Red Bull',.072,.206,.101,.084,'bold',scarlet,WHITE,outline=7)
        path(b,[(.644,.001),(.999,.01),(.998,.974),(.72,.942)],WHITE)
        suisse(b,.853,.586,.132,.247)
        letter(b,'DASSAULT',.603,.617,.106,.067,'fast',WHITE)
    elif p=='nose':
        c22(b,p,d,c,l,alt)
        b.rect(.0,.701,1,1,WHITE)
        bridgestone(b,.501,.749,.386,.034,ink)
        suisse(b,.499,.826,.489,.059)
        u=.498
        path(b,[(u,.875),(.632,.92),((.705,.979),(.318,.979),(.366,.92)),(u,.875)],teal)
        b.oval(u,.932,.067,.011,WHITE)
    elif p=='frontWing':
        b.clear('#172C54')
        b.rect(0,.04,1,.121,WHITE)
        b.rect(0,.906,1,.976,'#4163A4')
    elif p=='frontFlap':
        b.clear(WHITE)
        suisse(b,.322,.603,.413,.57)
        return True
    elif p=='frontEnd':
        b.clear(teal)
        letter(b,'PETRONAS',.446,.728,.709,.241,'black',WHITE,ink,outline=4)
    elif p=='rearEnd':
        b.clear(WHITE)
        suisse(b,.455,.185,.764,.217)
        letter(b,'BRIDGESTONE',.456,.393,.724,.07,'fast',ink)
    else:
        return c22(b,p,d,c,l,alt)


def williams(b,p,d,c,l,alt):
    """Early FW26 with the paired navy hooks under the roundel on the short nose."""
    navy,white,steel,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='rearLogo' and d.id=='2004-williams-fw26':
        b.clear(navy)
        letter(b,'ORIS',.52,.514,.454,.66,'bold',white)
    elif p=='pod':
        b.clear(navy)
        path(b,[(0,0),(.441,0),(.373,.362),(.45,1),(.0,1)],steel)
        path(b,[(0,0),(.411,0),(.347,.361),(.416,1),(.0,1)],white)
        hp_flag(b,.72,.47,.268,.692,white,navy,.27)
    elif p=='deck':
        b.clear(navy)
        path(b,[(0,0),(.939,.0),((.868,.619),(.663,.989),(.44,.881)),(0,1)],steel)
        path(b,[(0,0),(.881,.0),((.77,.572),(.604,.937),(.394,.839)),(0,.991)],white)
        if d.id!='2004-williams-fw26':
            letter(b,'ORIS',.863,.541,.134,.097,'bold',white)
    elif p=='cover':
        b.clear(navy)
        path(b,[(0,.014),(.12,.214),(.265,.736),(.424,.986),(.0,1)],steel)
        path(b,[(.0,.103),(.091,.254),(.212,.731),(.369,.998),(0,1)],white)
        path(b,[(.483,.0),(1,.0),(.998,.36),(.742,.281)],white)
        letter(b,'Bud',.824,.147,.179,.116,'elegant',navy)
        allianz(b,.618,.421,.462,.232,white)
        letter(b,'BMW Power',.604,.636,.407,.115,'fast',white)
    elif p=='cockpit':
        b.clear(navy)
        letter(b,'NiQuitin CQ',.32,.391,.385,.146,'italic',white)
        pin(b,[(.0,.876),(.552,.928),(.926,.943)],steel,.016)
    elif p=='tub':
        b.clear(navy)
        path(b,[(.0,.0),(1,.0),(1,1),(.619,.926),(.34,.369),(.122,.084)],steel)
        path(b,[(.0,.0),(1,.0),(1,1),(.706,1),(.664,.911),(.394,.331),(.161,.074)],white)
        container(b,.166,.418,.312,.258,navy,white,.009)
        u=side(b,.166,-.118)
        b.oval(u,.418,.027,.093,white)
        b.rect(u-.029,.403,u+.029,.433,navy)
        letter(b,'Castrol',side(b,.166,.031),.418,.232,.172,'fast',white)
    elif p=='sill':
        b.clear(navy)
        pin(b,[(0,.939),(.481,.899),(.991,.786)],steel,.046)
    elif p=='nose':
        b.clear(white)
        hp_flag(b,.5,.108,.698,.112,navy,white)
        letter(b,'i n v e n t',.5,.187,.74,.028,'thin',navy)
        letter(b,'Castrol',.499,.313,.472,.041,'fast',navy)
        letter(b,'PETROBRAS',.496,.425,.508,.024,'bold',ink)
        # The twin blue cheeks wrap the downturn between the tusks. The
        # central white strip and roundel remain visible in a head-on view.
        for s in (-1,1):
            for a,k in ((.021,steel),(0,navy)):
                x=.5+s*(.409+a)
                u=.5+s*(.042-a*.61)
                path(b,[(x,.765-a),(.5+s*.339,.834),(.5+s*.275,.879),
                        ((.5+s*.215,.904),(.5+s*.144,.911),(u,.911)),
                        (u,.954+a*.38),(.5+s*.244,.954+a*.38),
                        ((.5+s*.343,.953),(.5+s*.396,.932),(x,.765-a))],k)
        bmw(b,.5,.873,.351,.061)
        letter(b,'WILLIAMS F1',.5,.965,.424,.009,'bold',navy)
    elif p=='fin':
        b.clear(navy)
        path(b,[(.512,0),(1,.0),(1,.213),(.719,.123)],white)
    elif p=='frontWing':
        b.clear(white)
        hp_flag(b,.486,.639,.737,.655,navy,white)
    elif p=='frontFlap':
        from .y2003 import fedex_flap
        fedex_flap(b,navy,white)
        return True
    elif p=='frontEnd':
        b.clear(navy)
        allianz(b,.418,.674,.789,.442,white)
    else:
        return fw25(b,p,d,c,l,alt)

ARTISTS = {
    '2004-toyota-tf104': toyota,
    '2004-toyota-tf104b': toyota,
    '2004-renault-r24b': renault04,
    '2004-sauber-c23': sauber,
    '2004-williams-fw26': williams,
    '2004-jordan-ej14': jordan,
    '2004-mclaren-mp4-19b': mclaren,
    '2004-minardi-ps04': minardi,
    '2004-bar-006': bar,
    '2004-jaguar-r5': jaguar,
    '2004-jaguar-r5b': jaguar,
}


def draw(b, part, d, c, l, alternate):
    if part=='number' and d.id in ('2004-jaguar-r5','2004-jaguar-r5b'):
        # The fin has the wrap of the green engine cover, leaving this
        # otherwise unused plate for the little marks on the two uprights.
        b.clear(c['base'])
        hangar(b,.488,.463,.729,.507)
        return True
    if part=='number' and d.id in ('2004-williams-fw26','2004-toyota-tf104','2004-toyota-tf104b'):
        _tyre_mark(b,d)
        return True
    # 2004 engine covers gained a prescribed side area. On the R5, BAR and
    # MP4-19B the painted belt crosses the seam of the dorsal extension.
    if part=='fin' and 'finTrace' in d.form:
        b.clear(c['cover'])
        b,part=Sail(b,d),'cover'
    return paint(ARTISTS, b, part, d, c, l, alternate)


def _tyre_mark(b,d):
    """Small monochrome tyre emblem on the forward support or tusk."""
    split=d.id=='2004-williams-fw26'
    b.clear(WHITE)
    ink='#252831'
    x,y=(.375,.633) if split else (.489,.462)
    sx,sy=(.128,.391) if split else (.285,.662)
    def ring(u,v,w,h):
        x0,y0=x+u*sx,y+v*sy
        b.oval(x0,y0,w*sx,h*sy,ink)
        b.oval(x0,y0,w*sx-.0034,h*sy-.0043,WHITE)
    for sign in (-1,1):
        for i in range(5):
            ring(sign*(.209-.014*i),.207+i*.062,.105,.05)
        ring(.18*sign,.493,.122,.068)
    for i in range(5):
        ring(0,.173-.082*i,.343-.016*i,.079)
    for sign in (-1,1):
        for i in range(4):
            ring(sign*(.42-.037*i),.013-.07*i,.101,.078)
        ring(sign*.411,.073,.082,.048)
    ring(0,-.303,.198,.158)
    for sign in (-1,1):
        b.oval(x+sign*sx*.059,y-.328*sy,sx*.025,sy*.047,ink)
    pin(b,[(x-.09*sx,y-.269*sy),(x,y-.231*sy),(x+.09*sx,y-.266*sy)],ink,.004)
    if split:
        container(b,.854,.711,.135,.134,WHITE,ink,.0045)
        pin(b,[(.817,.692),(.89,.692)],ink,.009)
        pin(b,[(.822,.711),(.884,.711)],ink,.004)
        pin(b,[(.806,.744),(.9,.744)],ink,.004)
