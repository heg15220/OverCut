"""Ricciardo's Imola MCL36 and the MCL38 in standard papaya/anthracite."""
from math import cos, sin, tau

from livery import pin
from paint.modern.grove_22 import gulf
from paint.modern.marks import CARBON, PAPER, arc, cisco, dropbox, icon, okx, row, supplier, wash, workday
from paint.modern.projection import flank
from paint.modern.trim import air_inlet, nose_hardware, two_line
from paint.modern.woking import dell_name

BLACK='#090B10'
DECK='#191B21'
CYAN='#8FD7F5'


def swoosh(b,x,y,w,h,ink):
    leading=arc((0,.728),(.287,.282),(.744,.014),(.942,.175))
    trailing=arc((.942,.175),(1,.244),(.969,.591),(.723,.981))
    inner=arc((.723,.981),(.561,.512),(.289,.652),(0,.728))
    icon(b,x,y,w,h,(leading+trailing+inner,),ink)


def chevron(b,x,y,w,h,ink):
    icon(b,x,y,w,h,(
        ((.073,.966),(.263,.482),(.391,.613)),
        ((.312,.336),(.425,.165),(.712,.563),(.247,.897),(.119,.975),(.556,.534)),
        ((.459,.056),(.597,.004),(.984,.533),(.459,.885),(.392,.789),(.816,.499))),ink)


def velo(b,x,y,w,h,ink,symbol=True):
    s=-1 if b.left else 1
    if symbol:
        chevron(b,x-s*.417*w,y,.151*w,h,ink)
    b.word('VELO',x+s*w*.091*symbol,y,w*(.794 if symbol else 1.),h*.931,'bold',ink,stretch=True)


def inside_fence(b,early):
    """The two sides of the launch endplate carry different sponsors."""
    b.clear(BLACK)
    if early:
        velo(b,.354,.444,.552,.207,PAPER,False)
        chevron(b,.354,.229,.127,.154,PAPER)
        return
    # Arrow Electronics uses one continuous white circuit, open at both ends.
    direction=-1 if b.left else 1
    mark=[(0,1),(.048,.014),(.092,.014),(.151,.996),(.197,.996),
          (.197,.015),(.257,.015),(.302,.99),(.361,.99),(.361,.014),
          (.474,.014),(.474,.99),(.587,.99),(.587,.344),(.655,.344),
          (.655,1),(.717,1),(.717,.014),(.775,.014),(.811,.974),
          (.851,.974),(.881,.304),(.916,.975),(.96,.975),(1,.024)]
    pin(b,[(.355+.546*direction*(x-.5),.343+.162*y) for x,y in mark],PAPER,.032)
    swoosh(b,.321,.171,.132,.066,PAPER)


def droid(b,x,y,w,h):
    s=-1 if b.left else 1
    b.word('android',x-s*.137*w,y,w*.708,h*.76,'regular',PAPER,stretch=True)
    u=x+w*.367*s
    green='#5DCC81'
    b.path([(u+w*.124*cos(tau*i/60),y+h*(.337-.571*sin(tau*i/60))) for i in range(31)],green)
    for k in (-1,1):
        pin(b,[(u+k*w*.074,y-h*.41),(u+k*w*.042,y)],green,.039*h)
        b.oval(u+k*w*.052,y+h*.09,w*.008,h*.054,BLACK)


def chrome(b,x,y,w,h):
    # Three rotated fan wedges around a blue hub.
    s=-1 if b.left else 1
    for j,colour in enumerate(('#F1C532','#3CAB69','#D64A38')):
        segment=[(x+s*w*.494*cos(tau*(i/120+j/3-1/12)),y+h*.493*sin(tau*(i/120+j/3-1/12)))
                 for i in range(41)]
        segment.append((x+s*w*.185*cos(tau*(j/3+.187)),y+h*.185*sin(tau*(j/3+.187))))
        b.path(segment+[(x,y)],colour)
    b.oval(x,y,w*.235,h*.232,PAPER)
    b.oval(x,y,w*.193,h*.19,'#3971CC')


def browser(b,x,y,w,h):
    s=-1 if b.left else 1
    b.word('Chr',x-s*w*.282,y,w*.446,h*.968,'regular',PAPER,stretch=True)
    b.word('me',x+s*w*.294,y+h*.084,w*.405,h*.74,'regular',PAPER,stretch=True)
    chrome(b,x+s*w*.012,y+h*.085,w*.159,h*.742)


def mcl36(b,d):
    orange,grey,blue,dark=d.art['colors']
    b.clear(grey)
    if b.layer=='pod':
        upper=arc((.402,.642),(.571,.447),(.78,.357),(.97,.439))
        lower=arc((.976,.618),(.861,.791),(.763,.841),(.596,.821))
        q=upper+lower+[(.402,.642)]
        b.path(q,orange)
        pin(b,lower+[(.396,.647)],blue,.034)
        pin(b,upper,'#35393A',.016)
        velo(b,.711,.657,.314,.144,BLACK)
        b.word('cadence',.321,.711,.093,.042,'regular',PAPER,stretch=True)
        return
    b.path([(.406,.002),(.546,.115),(.751,.095),(.74,0)],orange)
    b.path([(.046,.362),(.246,.219),(.081,.283)],orange)
    pin(b,[(.079,.342),(.367,.306),(.517,.302),(.774,.359)],orange,.01)
    droid(b,.481,.21,.313,.126)
    b.word('ARTURA',.598,.054,.084,.026,'bold',BLACK,stretch=True)
    b.word(d.number,.161,.286,.064,.124,'fast',orange,BLACK,outline=3,stretch=True)
    gulf(b,.232,.428,.059,.127)
    row(b,'smartsheet|ARROW|webex',.316,.667,.368,.039,PAPER,'regular')
    b.oval(.662,.223,.026,.057,'#BC3B2E')
    b.oval(.662,.223,.021,.051,BLACK)
    b.word('E',.662,.225,.022,.054,'regular','#E05C42',stretch=True)


def mcl38(b,d):
    orange,grey,white,dark=d.art['colors']
    b.clear(grey)
    if b.layer=='pod':
        b.path([(0,0),(.173,.109),(.545,.797),(.176,.671)],orange)
        b.path([(.716,.47),(.936,.411),(1,.386),(1,.636),(.798,.672)],orange)
        b.path([(.147,.74),(.571,.81),(.984,.653),(1,1),(0,1)],dark)
        okx(b,.616,.667,.201,.137,white)
        b.word('VELO',.873,.538,.133,.097,'black',dark,stretch=True)
        return
    b.path([(0,0),(.203,.136),(.587,.812),(.227,.617),(0,.584)],orange)
    b.path([(.463,.004),(.579,.112),(.741,.109),(.741,.001)],orange)
    velo(b,.584,.061,.113,.052,dark,False)
    browser(b,.476,.207,.282,.112)
    b.word(d.number,.203,.302,.113,.111,'fast',dark,stretch=True)
    dell_name(b,.218,.411,.169,.041,dark)
    b.word('cadence',.354,.526,.104,.033,'thin',dark,stretch=True)


def nose(b,d):
    early=d.year==2022
    orange=d.art['colors'][0]
    b.clear(orange)
    for s in (-1,1):
        a=.5+.5*s
        rail=arc((.5+.396*s,0),(.5+.393*s,.179),(.5+.459*s,.618),(.5+.479*s,.788))
        b.path(rail+[(a,.861),(a,0)],CYAN if early else BLACK)
    if early:
        b.path([(0,.736),(.5,.767),(1,.736),(1,.877),(0,.877)],CYAN)
        b.rect(0,.841,1,1,BLACK)
        b.word(d.number,.5,.282,.317,.113,'fast',CYAN,PAPER,outline=4,stretch=True)
        dell_name(b,.5,.476,.626,.024,BLACK)
        b.word('Gulf',.5,.549,.381,.033,'black',PAPER,BLACK,outline=4,stretch=True)
        b.word('FxPro',.5,.609,.55,.033,'serif',BLACK,stretch=True)
        b.word('CNBC',.5,.663,.382,.018,'bold',BLACK,stretch=True)
        supplier(b,.5,.715,.466,.021,BLACK)
        b.word('DARKTRACE',.5,.812,.482,.017,'regular',BLACK,stretch=True)
    else:
        edge=arc((0,.719),(.151,.709),(.388,.76),(.526,.769))
        edge+=arc((.526,.769),(.63,.716),(.916,.713),(1,.712))
        b.path(edge+[(1,1),(0,1)],DECK)
        b.word(d.number,.5,.241,.586,.117,'fast',BLACK,None,outline=2,stretch=True)
        b.word('alteryx',.5,.38,.486,.023,'bold',BLACK,stretch=True)
        two_line(b,('webex','by CISCO'),.5,.455,.493,.033,BLACK,'bold')
        b.oval(.5,.528,.187,.021,BLACK)
        b.oval(.5,.528,.179,.019,orange)
        two_line(b,('Estrella','Galicia 0,0'),.5,.528,.251,.029,BLACK,'serif')
        b.word('FxPro',.5,.591,.44,.024,'serif',BLACK,stretch=True)
        b.word('CNBC',.5,.655,.349,.017,'black',BLACK,stretch=True)
        supplier(b,.5,.711,.479,.022,BLACK)
        chrome(b,.5,.81,.383,.059)
    nose_hardware(b,.407)
    swoosh(b,.5,.903,.284,.037,orange)
    air_inlet(b,.5,.968,.242)


def team_name(b,x,y,w,h,ink):
    """Cut-in M, low c, square L and open e from the Imola rear view."""
    def stroke(points):
        b.path([(x+w*(u/995-.5),y+h*(v/100-.5)) for u,v in points],ink)
    stroke([(0,87),(108,5),(132,5),(132,56),(211,4),(239,4),(239,91),
            (206,91),(206,42),(134,91),(98,91),(98,49),(39,91),(0,91)])
    stroke([(378,26),(282,26),(263,30),(254,39),(251,69),(256,83),(271,90),
            (378,90),(378,71),(296,71),(286,67),(286,50),(292,46),(378,46)])
    stroke([(392,6),(428,6),(428,70),(500,70),(500,91),(392,91)])
    stroke([(514,26),(612,26),(628,31),(634,44),(634,74),(628,85),(615,91),
            (529,91),(515,86),(511,78),(511,63),(519,53),(536,51),(592,51),
            (592,65),(550,65),(546,68),(548,73),(600,73),(600,48),(597,45),(514,45)])
    stroke([(649,90),(649,26),(738,26),(738,46),(683,46),(683,90)])
    stroke([(864,26),(772,26),(756,32),(750,41),(750,77),(757,87),(771,91),
            (866,91),(866,73),(788,73),(784,69),(784,49),(790,44),(839,44),
            (839,52),(792,52),(792,65),(864,65),(870,59),(870,36)])
    stroke([(883,91),(883,26),(967,26),(984,30),(992,40),(992,91),
            (961,91),(961,52),(955,46),(915,46),(915,91)])


def trace_name(b,ink):
    """Squared corners with open counters. Letter widths follow the 2024 rear photo."""
    letters={
        'D':[(0,.02),(.596,.02),(.919,.204),(.998,.37),(.98,.679),(.751,.929),(.612,.98),
             (.043,.98),(.043,.458),(.245,.458),(.245,.764),(.536,.764),(.748,.644),
             (.781,.364),(.583,.23),(0,.23)],
        'A':[(.01,.964),(.453,.012),(.583,.012),(.997,.964),(.766,.964),(.518,.393),
             (.371,.723),(.596,.723),(.663,.964)],
        'R':[(.009,.022),(.718,.022),(.937,.142),(.992,.264),(.992,.388),(.898,.524),
             (.71,.576),(.992,.972),(.744,.972),(.422,.509),(.451,.411),(.721,.411),
             (.777,.331),(.758,.259),(.703,.224),(.008,.224)],
        'K':[(.022,.013),(.234,.013),(.234,.959),(.022,.959)],
        'T':[(.019,.02),(.991,.02),(.991,.234),(.614,.234),(.614,.973),
             (.392,.973),(.392,.234),(.019,.234)],
        'C':[(.985,.022),(.391,.022),(.104,.173),(.039,.278),(.016,.625),
             (.108,.807),(.361,.97),(.983,.97),(.983,.758),(.427,.758),
             (.26,.635),(.241,.391),(.354,.252),(.466,.226),(.985,.226)],
        'E':[(.991,.022),(.991,.237),(.284,.237),(.284,.409),(.996,.409),(.996,.617),
             (.284,.617),(.284,.757),(.996,.757),(.996,.978),(.071,.978),(.071,.022)],
    }
    for i,letter in enumerate('DARKTRACE'):
        x=.141+.09*i
        parts=[letters[letter]]
        if letter=='K':
            parts.append([(.293,.464),(.713,.016),(.993,.016),(.562,.49),(.99,.961),
                          (.694,.961),(.293,.569)])
        if letter=='R':
            parts.append([(.043,.411),(.245,.411),(.245,.975),(.043,.975)])
        icon(b,x,.494,.081,.686,parts,ink)


def woking(b,part,d,c):
    early=d.year==2022
    orange,grey,_,dark=d.art['colors']
    if part in ('fin','cover','deck','pod'):
        flank(b,part,d,mcl36 if early else mcl38)
    elif part=='nose':
        nose(b,d)
    elif part=='cockpit':
        b.clear(grey)
        pin(b,arc((0,.161),(.187,.317),(.683,.244),(1,.092)),orange,.043)
        if early:
            b.word('webex',.211,.371,.21,.096,'regular',PAPER,stretch=True)
        else:
            cisco(b,.157,.43,.156,.198,PAPER)
    elif part=='tub':
        b.clear(dark)
        edge=arc((0,.213),(.435,.24),(.586,.369),(1,.496))
        b.path([(0,0),(1,0)]+edge[::-1],CYAN if early else grey)
        pin(b,arc((0,.012),(.415,.044),(.643,.188),(1,.375)),orange,.047)
        b.word('RICHARD MILLE',.174,.115,.248,.076,'bold',dark if early else PAPER,stretch=True)
        if early:
            b.word('Tezos',.162,.369,.174,.127,'regular',PAPER,stretch=True)
        else:
            b.word('DP WORLD',.199,.285,.169,.083,'bold',PAPER,stretch=True)
            b.word("Jack Daniel's",.814,.457,.152,.113,'elegant',PAPER,stretch=True)
    elif part=='frontEnd':
        b.clear(dark)
        b.path([(.026,.037),(.561,.054),(.92,.762),(.031,.647)],orange)
        velo(b,.339,.298 if early else .262,.526,.18,dark,False)
        if early:
            chevron(b,.338,.136,.097,.119,dark)
    elif part=='rearEnd':
        b.clear(dark)
        if early:
            b.word('alteryx',.364,.217,.567,.118,'thin',PAPER,stretch=True)
        else:
            b.path([(0,.018),(.794,.017),(.688,.505),(.051,.316)],orange)
            dropbox(b,.386,.216,.531,.118,dark)
            workday(b,.224,.474,.223,.073,PAPER,'#E09041')
    elif part=='frontWing':
        inside_fence(b,early)
    elif part=='frontFlap':
        b.clear(dark)
        if early:
            b.path([(.068,.022),(.829,.022),(.859,.982),(.136,.982)],orange)
            velo(b,.494,.637,.702,.453,BLACK,False)
        else:
            b.path([(.047,.017),(.772,.017),(.783,.259),(.088,.259)],orange)
            b.path([(.079,.302),(.781,.302),(.773,.557),(.068,.557)],orange)
            b.path([(.063,.612),(.763,.612),(.751,.94),(.112,.94)],orange)
    elif part=='rearWing':
        b.clear(CYAN if early else dark)
    elif part=='flap':
        if early:
            b.clear(CYAN)
            trace_name(b,dark)
        else:
            b.clear(orange)
            for x in (.29,.71):
                okx(b,x,.494,.316,.728,dark)
    elif part=='flapRear':
        b.clear(dark)
        if early:
            team_name(b,.499,.481,.789,.743,'#C9EDFB')
        else:
            trace_name(b,PAPER)
    else:
        return False
    return True
