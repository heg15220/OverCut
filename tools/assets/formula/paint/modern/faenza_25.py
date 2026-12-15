"""Launch VCARB 02, number 6. The small blue forms are individual inverted bulls.

The car shown in profile in Piola's analysis is 22. The front studio view
identifies the alternate number, and the rear race photograph the black
Cash App face of the movable blade.
"""
from math import cos, radians, sin
from livery import pin
from paint.modern.charging import bull, cash, pair, red_type, tudor
from paint.modern.marks import CARBON, PAPER, arc, icon, supplier, wash
from paint.modern.projection import flank
from paint.modern.trim import nose_hardware


RED='#DA1223'
INDIGO='#172889'
PURPLE='#1D1982'


def visa(b,x,y,w,h,ink,slope=0.):
    """The slanted V, cut-in S and upright right leg of the last letter."""
    direction=-1. if b.left else 1.
    a=radians(slope)
    def pt(u,v):
        q=w*(u-.5)*direction
        r=h*(v-.5)
        return x+q*cos(a)+r*sin(a)/b.aspect,y+r*cos(a)-q*b.aspect*sin(a)
    for contour in ([(.001,.022),(.155,.022),(.173,.061),(.219,.689),(.327,.022),
                     (.412,.022),(.243,.98),(.144,.98),(.093,.191),(.055,.105),(.005,.052)],
                    [(.453,.022),(.54,.022),(.478,.98),(.391,.98)],
                    [(.744,.983),(.877,.079),(.903,.022),(.957,.022),(.998,.983),
                     (.916,.983),(.907,.839),(.843,.839),(.821,.983)]):
        b.path([pt(*q) for q in contour],ink)
    b.path([pt(.859,.627),pt(.902,.627),pt(.897,.329)],PAPER)
    upper=arc((.77,.062),(.71,-.06),(.558,.004),(.566,.329),14)
    hook=arc((.566,.329),(.571,.542),(.683,.591),(.663,.711),15)
    low=arc((.663,.711),(.65,.801),(.586,.801),(.533,.697),9)
    lower=arc((.522,.898),(.583,1.065),(.761,.999),(.748,.643),16)
    inner=arc((.748,.643),(.742,.431),(.625,.38),(.654,.274),13)
    end=arc((.654,.274),(.671,.198),(.734,.227),(.756,.297),8)
    b.path([pt(*q) for q in upper+hook+low+lower+inner+end],ink)


def scatter(b,x,y,w,h):
    """Staggered descending ranks coalescing into an indigo tail."""
    for row in range(7):
        for col in range(6):
            scale=max(.17,1.56-.228*col)
            cx=x+(col*.141+(.051 if row%2 else 0)+row*.047)*w
            cy=y+(row*.157-col*.007)*h
            if (row<2 and col>4) or (row==6 and col>=5):
                continue
            bull(b,cx,cy,-.139*w*scale,.109*h*scale,PURPLE,None,-.07)


def hrc(b,x,y,w,h):
    b.word('HRC',x,y,w,h,'fast',INDIGO,stretch=True)
    b.rect(x-w*.459,y-h*.017,x+w*.495,y+h*.047,PAPER)
    b.word('H R C',x,y-.222*h,w,.357*h,'fast',RED,stretch=True)


def white_sides(b,d):
    white,blue,yellow,dark=d.art['colors']
    b.clear(white)
    if b.layer=='pod':
        lower=arc((.058,.923),(.266,.894),(.764,.86),(.956,.431))
        b.path(lower+[(1,.421),(1,1),(0,1)],CARBON)
        fin=arc((.215,.897),(.283,.723),(.375,.611),(.456,.557))
        b.path([(0,.113),(.371,.105),(.456,.557)]+fin[::-1]+[(0,.978)],dark)
        outer=arc((.456,.557),(.358,.61),(.27,.806),(.217,.904))
        inner=arc((.217,.904),(.261,.851),(.363,.697),(.456,.557))
        b.path(outer+inner,PURPLE)
        pin(b,arc((.968,.435),(.902,.517),(.818,.614),(.77,.659)),INDIGO,.014)
        visa(b,.663,.639,.322,.172,INDIGO,10.8)
    else:
        wash(b,[(0,blue),(.154,PURPLE),(.211,white),(.583,white),(1,white)],True)
        b.path(arc((.017,.11),(.084,.199),(.161,.222),(.448,.874))
               +[(.444,1),(0,1)],PURPLE)
        scatter(b,.138,.244,.253,.5)
        b.oval(.694,.126,.159,.217,yellow)
        b.rect(.699,0,.855,.229,yellow)
        bull(b,.523,.18,.404,.284,RED,yellow,.321)
        b.word(d.number,.22,.257,.081,.133,'black',RED,white,outline=8,stretch=True)
        b.word('HONDA',.414,.462,.197,.06,'serif','#BE101B',stretch=True)
        hrc(b,.553,.46,.075,.049)
        pin(b,[(.52,.434),(.517,.489)],RED,.005)
        cash(b,.64,.347,.121,.046,dark)


def nose(b,d):
    white,_,yellow,dark=d.art['colors']
    b.clear(white)
    pair(b,.5,.067,.71,.069,RED,yellow)
    red_type(b,.5,.114,.571,.027,RED)
    visa(b,.5,.173,.677,.046,INDIGO)
    cash(b,.5,.218,.648,.034,dark)
    tudor(b,.5,.282,.112,.028)
    b.word('TUDOR',.5,.314,.495,.024,'serif',dark,stretch=True)
    nose_hardware(b,.348)
    b.word(d.number,.5,.423,.389,.106,'black',INDIGO,stretch=True)
    b.oval(.5,.501,.036,.009,INDIGO)
    visa(b,.5,.565,.617,.041,dark)
    cash(b,.5,.609,.709,.032,dark,dark)
    b.word('Dynatrace',.5,.652,.653,.027,'regular',dark,stretch=True)
    supplier(b,.5,.698,.704,.024,dark)
    pair(b,.5,.737,.363,.026)
    red_type(b,.5,.764,.304,.012)
    b.path([(0,.738),(.184,.778),(.816,.778),(1,.738),(1,1),(0,1)],yellow)
    for s in (-1,1):
        b.path([(.5+s*.5,.734),(.5+s*.311,.773),(.5+s*.5,.847)],RED)
        b.path([(.5+s*.5,.774),(.5+s*.392,.795),(.5+s*.5,.81)],yellow)
    b.path([(0,.955),(.208,.973),(.688,.977),(1,.949),(1,1),(0,1)],dark)
    b.word('HRC',.5,.941,.331,.014,'fast',dark,stretch=True)
    b.word('RB',.5,.99,.137,.011,'black',PAPER,stretch=True)


def junior(b,x,y,w,h,ink):
    visa(b,x,y-h*.397,w*.724,h*.198,ink)
    b.word('RB',x,y-h*.038,w*.952,h*.465,'black',ink,stretch=True)
    bull(b,x,y+h*.201,w*.936,h*.482,ink,None)
    b.word('RACING BULLS',x,y+h*.481,w,.108*h,'bold',ink,stretch=True)


def bulls(b,part,d,c):
    white,blue,yellow,dark=d.art['colors']
    if part in ('pod','cover','fin','deck'):
        flank(b,part,d,white_sides,split=True)
    elif part=='cockpit':
        b.clear(white)
        b.path([(0,.007),(.318,0),(.164,.127),(0,.155)],yellow)
        b.word('HADJAR',.53,.237,.169,.052,'bold',dark)
        b.word('NEFT',.692,.342,.102,.049,'black',dark)
    elif part=='tub':
        b.clear(white)
        black=arc((0,.921),(.372,.362),(.584,.567),(.902,.419))
        b.path(black+[(1,.39),(1,1),(0,1)],CARBON)
        b.path([(0,.076),(.124,.065),(.015,.392),(0,.392)],blue)
        b.path([(.677,.279),(.826,.103),(.991,.274),(.971,.544),(.787,.532)],yellow)
        bull(b,.819,.283,.211,.429,RED,yellow,-.353)
        b.word('HUGO',.188,.286,.176,.173,'black','#BC1420',stretch=True)
    elif part=='nose':
        nose(b,d)
    elif part=='frontEnd':
        b.clear(white)
        # Blue piping is heavier over the arch than at the two bottom corners.
        b.path([(0,0),(1,0),(1,.83),(.725,.241),(.486,.066),(0,.041)],PURPLE)
        cash(b,.338,.254,.595,.182,dark)
        b.rect(0,.865,1,1,dark)
    elif part=='frontWing':
        b.clear(CARBON)
        # Both green squares face the tyre. Only the lettering stays upright.
        cash(b,.506,.709,.872,.387,white,outboard=True)
        icon(b,.322,.103,.219,.098,(
            ((.044,.253),(.471,.016),(.931,.238),(.532,.487)),
            ((.023,.302),(.376,.498),(.377,.691),(.134,.909),(.029,.828)),
            ((.622,.497),(.963,.301),(.971,.791),(.539,.997),(.183,.947),(.619,.721)),
        ),PAPER)
        b.word('dynatrace',.322,.187,.573,.052,'regular',PAPER,stretch=True)
    elif part=='frontFlap':
        b.clear(CARBON)
        b.path([(.119,0),(1,0),(1,1),(.083,1),(.107,.695)],white)
        b.word('HUGO',.518,.484,.719,.799,'bold','#CA0A19',stretch=True)
    elif part=='rearEnd':
        b.clear(dark)
        junior(b,.464,.346,.321,.32,white)
        cash(b,.462,.584,.319,.051,white,'#8C9193')
    elif part=='rearWing':
        b.clear(CARBON)
        b.rect(0,.479,1,1,white)
    elif part=='flap':
        b.clear(white)
        red_type(b,.5,.511,.814,.791,RED)
    elif part=='flapRear':
        b.clear(CARBON)
        b.aspect=7.65
        cash(b,.5,.433,.731,.786,white)
    else:
        return False
    return True
