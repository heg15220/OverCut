"""Three eras of Silverstone green. AMR21 late race trim, revised AMR22, AMR24."""
from livery import pin
from paint.modern.grove import jcb
from paint.modern.marks import PAPER, CARBON, Spray, arc, icon, supplier, valvoline, wash, wings
from paint.modern.projection import flank
from paint.modern.trim import air_inlet, nose_hardware, two_line

DEEP='#092127'
SHADOW='#054B45'


def aramco(b,x,y,w,h,ink=PAPER):
    b.word('aramco',x,y,w,h,'round',ink,stretch=True)


def spray(b):
    wash(b,[(0,'#274E36'),(.091,'#73AB32'),(.403,'#2AA86F'),(.674,'#0987C5'),
            (.882,'#067BB8'),(1,'#064D7D')],True)


def peroni(b,x,y,w,h):
    b.word('PERONI',x,y-h*.26,w,h*.449,'serif',PAPER,stretch=True)
    b.word('NASTRO AZZURRO',x,y+h*.097,w*.88,h*.126,'regular',PAPER,stretch=True)
    b.word('0.0',x,y+h*.336,w*.291,h*.228,'bold',PAPER,stretch=True)


def british(b,x,y,w,h):
    b.rect(x-w*.5,y-h*.5,x+w*.5,y+h*.5,'#183366')
    for ink,q in ((PAPER,.18),('#CF1529',.086)):
        for s in (-1,1):
            pin(b,[(x-.491*w,y-h*.473*s),(x+.491*w,y+h*.473*s)],ink,h*q)
    for ink,q in ((PAPER,.17),('#CF1529',.106)):
        b.rect(x-q*w*.59,y-h*.5,x+q*w*.59,y+h*.5,ink)
        b.rect(x-w*.5,y-q*h,x+w*.5,y+q*h,ink)


def token(b,x,y,w,h):
    s=-1 if b.left else 1
    u=x-s*.403*w
    symbol=[(.499,.016),(.88,.279),(.88,.744),(.479,.967),(.091,.746),(.091,.242),(.499,.016)]
    pin(b,[(u+(a-.5)*w*.211,y+(z-.5)*h) for a,z in symbol],PAPER,h*.053)
    icon(b,u,y,.163*w,h*.724,(((.237,.226),(.316,.084),(.718,.102),(.819,.421),
         (.582,.35),(.519,.573),(.657,.729),(.491,.928),(.313,.728),(.421,.551),
         (.343,.322),(.167,.452)),),PAPER)
    b.word('crypto.com',x+s*.094*w,y,w*.786,h*.577,'regular',PAPER,stretch=True)


def field(b,d):
    green,shade,line,dark=d.art['colors']
    first=d.year==2021
    last=d.year==2024
    p=Spray(b,green)
    x,y,f=p.x,p.y,p.transition
    p.airbrush('#0B4442',f(.344,.03,x)*.57)
    p.airbrush('#00897E' if not first else '#137B79',f(.588,.201,y)*f(.131,.627,x)*.76)
    p.airbrush('#04423A',f(.51,.776,y)*f(.675,.098,x))
    p.airbrush(DEEP,f(.615,.793,y)*.97)
    p.finish()
    if b.layer=='pod':
        if first:
            guide=arc((.183,.774),(.592,.817),(.812,.893),(1,.741))
            b.path(guide+[(1,1),(0,1)],dark)
            pin(b,guide,line,.023)
            b.word('BWT',.448,.714,.123,.064,'fast',PAPER,stretch=True)
            b.word('Cognizant',.745,.656,.317,.114,'italic',PAPER,stretch=True)
        elif last:
            guide=arc((.154,.809),(.494,.873),(.713,.892),(1,.61))
            upper=arc((.046,.637),(.334,.951),(.731,.761),(1,.513))
            b.path(upper+[(1,1),(0,1)],shade)
            pin(b,guide,line,.009)
            aramco(b,.721,.662,.289,.111)
            b.word('BOSS',.852,.515,.104,.052,'black',PAPER,stretch=True)
            b.word('EPOS',.449,.717,.061,.026,'bold',PAPER)
        else:
            guide=arc((.161,.741),(.463,.816),(.654,.958),(1,.644))
            b.path(guide+[(1,1),(0,1)],dark)
            pin(b,guide,line,.013)
            b.word('cognizant',.662,.679,.332,.122,'thin',PAPER,stretch=True)
            peroni(b,.831,.538,.113,.091)
        return
    if first:
        b.path([(0,0),(.466,0),(.054,.531),(0,.634)],'#142320')
        peroni(b,.497,.18,.132,.109)
        b.word(d.number,.18,.313,.102,.127,'fast',PAPER,stretch=True)
        token(b,.516,.374,.134,.061)
    elif not last:
        b.path([(0,0),(.193,0),(.301,.149),(.232,.309),(.291,.622),
                 (.183,.834),(.024,.856)],dark)
        pin(b,[(.067,.202),(.487,.016),(.648,.01)],line,.015)
        b.word(d.number,.191,.317,.071,.133,'technical',PAPER,stretch=True)
        aramco(b,.453,.207,.238,.082)
        token(b,.445,.408,.171,.089)
    else:
        pin(b,[(.027,.239),(.482,.015),(.654,.01)],line,.009)
        b.word('ASTON MARTIN',.481,.167,.247,.057,'regular',PAPER,stretch=True)
        valvoline(b,.355,.442,.152,.058)
        b.word(d.number,.165,.306,.093,.092,'fast',PAPER,stretch=True)
        b.word('BOMBARDIER',.612,.062,.105,.032,'condensed',PAPER,stretch=True)


def nose(b,d):
    green,shade,line,dark=d.art['colors']
    first=d.year==2021
    last=d.year==2024
    wash(b,[(0,SHADOW),(.267,'#06615F'),(.552,green),(.809,green),(1,'#063C3C')])
    for s in (-1,1):
        a=.5+.5*s
        shine=arc((.5+.421*s,.023),(.5+.413*s,.357),(.5+.472*s,.641),(.5+.488*s,.885))
        pin(b,shine,'#17978B',.0036)
        b.path([(a,.823),(.5+.481*s,.89),(.5+.374*s,.973),(a,.974)],'#043937')
    b.word(d.number,.5,.367 if first else .296,.414 if d.number=='5' else .603,.109,'fast',PAPER,stretch=True)
    nose_hardware(b,.407)
    if first:
        b.word('BWT',.5,.539,.766,.038,'fast',PAPER,stretch=True)
        b.word('SentinelOne',.5,.589,.659,.019,'regular',PAPER,stretch=True)
        b.word('NetApp',.5,.625,.623,.025,'bold',PAPER,stretch=True)
        supplier(b,.5,.664,.603,.019)
        jcb(b,.5,.708,.418,.041,False)
        b.word('IFS',.5,.764,.291,.021,'bold',PAPER)
        peroni(b,.5,.823,.609,.056)
    elif last:
        b.word('NexGen',.5,.466,.633,.032,'bold',PAPER,stretch=True)
        two_line(b,('V E L O C I T Y','BLACK'),.5,.523,.602,.037)
        b.word('servicenow',.5,.578,.639,.024,'regular',PAPER,stretch=True)
        b.word('NetApp',.5,.63,.663,.028,'bold',PAPER,stretch=True)
        two_line(b,('Regent','SEVEN SEAS CRUISES'),.5,.68,.531,.031,PAPER,'elegant')
        supplier(b,.5,.743,.649,.025)
        valvoline(b,.5,.82,.643,.088,stacked=True)
    else:
        peroni(b,.5,.496,.67,.067)
        b.word('SentinelOne',.5,.566,.62,.021,'regular',PAPER,stretch=True)
        b.word('NetApp',.5,.621,.656,.032,'bold',PAPER,stretch=True)
        supplier(b,.5,.68,.637,.024)
        b.word('IFS',.5,.727,.331,.023,'bold',PAPER)
        for k in range(10):
            b.rect(.352+.03*k,.765,.383+.03*k,.816,'#0E8ABD' if k>4 else '#6DB73A')
        icon(b,.5,.792,.262,.042,(((.025,.612),(.467,.478),(.249,.037),(.591,.407),
             (.955,.118),(.66,.533),(.977,.858),(.523,.674),(.383,.98),(.402,.647)),),PAPER)
        aramco(b,.5,.83,.41,.018)
    wings(b,.5,.896,.682,.05,green,PAPER)
    british(b,.5,.948,.227,.023)
    air_inlet(b,.5,.98,.194)


def master(b,x,y,w,h):
    s=-1 if b.left else 1
    u=x-.383*w*s
    b.rect(u-w*.109,y-h*.381,u+w*.109,y+h*.38,PAPER)
    pin(b,[(u-.086*w,y+.189*h),(u-.034*w,y-.183*h),(u+.014*w,y+.159*h),
           (u+.075*w,y-.135*h)],CARBON,.117*h)
    two_line(b,('B A N C O','MASTER'),x+.119*w*s,y,w*.686,h*.922,PAPER,'thin','bold',.334)


def racing_green(b,part,d,c):
    green,shade,line,dark=d.art['colors']
    first=d.year==2021
    last=d.year==2024
    if part in ('fin','cover','deck','pod'):
        flank(b,part,d,field,split=True)
    elif part=='sill' and first:
        b.clear(CARBON)
    elif part=='tub':
        b.clear(green)
        edge=arc((0,.563),(.332,.361),(.612,.424),(1,.642))
        b.path(edge+[(1,1),(0,1)],CARBON)
        pin(b,edge,line,.037 if not last else .022)
        wings(b,.162,.26,.234,.227,green,line if d.year==2022 else PAPER)
        b.word('RAVENOL' if first else 'FIA',.739,.294,.105,.072,'fast',PAPER,stretch=True)
    elif part=='cockpit':
        wash(b,[(0,SHADOW),(.206,green),(.772,green),(1,dark)])
        if first:
            jcb(b,.599,.237,.129,.117)
            b.word('BWT',.227,.315,.177,.118,'fast',PAPER,stretch=True)
        else:
            b.word('SentinelOne',.194,.318,.289,.115,'regular',PAPER,stretch=True)
            b.word('OAKLEY',.724,.284,.162,.053,'bold',PAPER,stretch=True)
    elif part=='nose':
        nose(b,d)
    elif part=='frontEnd':
        if first:
            b.clear(SHADOW)
            b.word('ASTON MARTIN',.419,.361,.749,.193,'regular',PAPER,stretch=True)
            pin(b,[(0,.85),(.83,.78)],line,.026)
        elif not last:
            b.clear(CARBON)
            pin(b,arc((0,.032),(.621,.034),(.683,.351),(.944,.881)),line,.053)
            b.word('BOSS',.317,.25,.441,.164,'black',PAPER,stretch=True)
        else:
            b.clear(CARBON)
    elif part=='rearEnd':
        b.clear(SHADOW if first else dark)
        if last:
            master(b,.418,.212,.686,.114)
            b.word('Juniper',.419,.421,.391,.078,'regular',PAPER,stretch=True)
        else:
            jcb(b,.405,.229,.598,.132)
    elif part=='frontFlap':
        b.clear(green if first else CARBON)
        if first:
            b.word('ASTON MARTIN',.496,.471,.703,.316,'regular',PAPER,stretch=True)
        else:
            if last:
                aramco(b,.47,.334,.606,.398)
            else:
                aramco(b,.448,.419,.611,.293)
    elif part=='frontWing':
        b.clear(CARBON)
        if first:
            pin(b,[(0,.918),(1,.918)],line,.053)
        else:
            # The mainplane occupies the lower part of the tile. The opposite
            # face of the endplate gets its own sponsor above that window.
            b.word('cognizant',.399 if last else .407,.702 if last else .677,
                   .629 if last else .672,.249,'regular',PAPER,stretch=True)
            if last:
                b.word('AVA',.256,.065,.398,.066,'regular',PAPER,stretch=True)
                b.word('TRADE',.256,.122,.401,.038,'bold',PAPER,stretch=True)
                pin(b,[(.059,.028),(.449,.028)],PAPER,.006)
            else:
                b.path([(.028,.826),(.812,.976),(.028,.982)],line)
                peroni(b,.347,.139,.528,.163)
    elif part=='rearWing':
        b.clear(SHADOW if first else dark)
    elif part=='flap':
        b.clear(green if first else dark)
        if last:
            spray(b)
            aramco(b,.5,.488,.778,.654)
        elif first:
            b.word('Cognizant',.501,.524,.814,.769,'bold',PAPER,stretch=True)
            for x in (.02,.96):
                b.rect(x,0,x+.021,1,line)
        else:
            b.word('cognizant',.501,.535,.804,.738,'thin',PAPER,stretch=True)
    elif part=='flapRear':
        if first:
            b.clear(dark)
            b.word('ASTON MARTIN',.5,.504,.788,.597,'regular',PAPER,stretch=True)
        elif not last:
            spray(b)
            aramco(b,.5,.458,.785,.693)
        else:
            b.clear(dark)
            valvoline(b,.5,.486,.763,.758)
    else:
        return False
    return True
