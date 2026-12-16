"""F1.06 and F1.07. White power unit, midnight blue shoulders, red U on nose."""

from math import cos, radians, sin

from livery import pin

from .marks import BLACK, WHITE, bib, bmw, container, letter, path, side
from .projection import Sail


def intel(b,x,y,w,h,ink='#143574',bg=WHITE):
    """Asymmetric open ellipse and lowercase stroke, used after the 2006 rebrand."""
    pts=[]
    for j in range(72):
        t=radians(-62+j*345/71)
        u=.498*cos(t)+.058*sin(t)
        v=.476*sin(t)-.137*cos(t)
        pts.append((side(b,x,u*w),y+v*h))
    for j in reversed(range(72)):
        t=radians(-62+j*345/71)
        k=.965-.057*sin(.04*j)-.047*(j/71)**2
        u=.494*cos(t)+.058*sin(t)
        v=.431*sin(t)-.137*cos(t)
        pts.append((side(b,x,k*u*w),y+k*v*h))
    b.path(pts,ink)
    letter(b,'intel',x,y,.734*w,.489*h,'bold',ink,bg,outline=2)


def swiss(b,x,y,w,h,ink):
    for k,text in enumerate(('CREDIT','SUISSE')):
        letter(b,text,x,y+(-.244 if not k else .237)*h,w,.421*h,'serif',ink)
    for k in range(2):
        u=side(b,x,(.183+.06*k)*w)
        path(b,[(u,y-.522*h),(side(b,u,.194*w),y-h*(.679-.031*k)),
                (side(b,u,.108*w),y-.502*h)],ink)


def dell(b,x,y,w,h,ink):
    letter(b,'D',side(b,x,-.381*w),y,.245*w,h,'black',ink)
    letter(b,'E',side(b,x,-.111*w),y,.205*w,.873*h,'black',ink,angle=39 if not b.left else -39)
    letter(b,'LL',side(b,x,.271*w),y,.468*w,h,'black',ink)


def o2(b,x,y,w,h,ink):
    letter(b,'O',side(b,x,-.068*w),y,.793*w,h,'regular',ink)
    letter(b,'2',side(b,x,.423*w),y+.326*h,.194*w,.372*h,'regular',ink)


def panels(b,p,d,c):
    early=d.year==2006
    white,blue,red=c['base'],c['second'],c['accent']
    if p=='pod':
        b.clear(blue)
        offset=.044 if early else .019
        line=[(.207,.036),(.338,.119),(.399+offset,.326),(.354+offset,.991)]
        path(b,line+[(0,1),(0,0)],red)
        path(b,[(.174,.053),(.309,.124),(.361+offset,.329),
                (.327+offset,.99),(0,1),(0,.047)],white)
        if early:
            path(b,[(.997,.263),(.983,.773),(.771,.998),(.887,.998),
                    (1,.94)],'#284272')
            letter(b,'PETRONAS',.664,.469,.476,.225,'black',white)
            letter(b,'MALAYSIA',.767,.668,.219,.087,'bold',white)
        else:
            path(b,[(.293,.021),(.853,.033),(.964,.197),
                    ((.873,.164),(.69,.091),(.293,.021))],white)
            path(b,[(.27,.03),(.438,.137),(.633,.104),(.836,.141)],red,.02)
            letter(b,'MALAYSIA',.742,.329,.218,.088,'bold',white)
            letter(b,'PETRONAS',.663,.563,.492,.229,'black',white)
    elif p=='deck':
        b.clear(white)
        rim=[(.279,.0),(.483,.143),(.807,.225),(.985,.411),
             (.997,.933),(.743,.971),(.38,.893),(.419,.431)]
        path(b,rim,red)
        path(b,[(.307,.0),(.473,.108),(.815,.18),(.987,.364),
                (.997,.933),(.758,1),(.41,.938),(.452,.418)],blue)
        dell(b,.848,.593,.207,.162,white)
        if early:
            letter(b,'PETRONAS',.632,.824,.205,.083,'black',white)
        else:
            intel(b,.741,.849,.182,.193,white,blue)
    elif p in ('cover','fin'):
        b.clear(white)
        if p=='fin':
            b=Sail(b,d)
        if early:
            path(b,[(.0,.307),(.724,.213),(.412,.344),(.128,.621),(-.081,.577)],blue)
            path(b,[(-.031,.422),(.653,.239),(.281,.339),(-.082,.511)],red)
            path(b,[(.189,.793),(.488,.842),(.631,1),(.0,1),(.0,.68)],BLACK)
            intel(b,.637,.529,.381,.431,blue,white)
        else:
            path(b,[(.0,.637),(.225,.732),(.31,.949),(.13,.971),(.0,.913)],'#DEDFE7')
            intel(b,.578,.464,.387,.482,blue,white)
        bmw(b,.874,.167,.081,.179)
        b.oval(.857,.403,.016,.034,'#302E34')
        b.oval(.833,.522,.023,.052,red)
        b.oval(.833,.522,.02,.046,white)
        letter(b,'E',.833,.522,.024,.054,'bold',red)
    elif p=='cockpit':
        b.clear(white)
        path(b,[(.0,.512),(.214,.543),(.596,.712),(.921,.745),(1,1),(0,1)],red)
        path(b,[(.0,.547),(.213,.579),(.592,.743),(.937,.789),(1,1),(0,1)],blue)
        letter(b,'BMW Sauber',.372,.369,.251,.079,'regular',blue)
    elif p=='tub':
        b.clear(white)
        pin(b,[(.0,.086),(.617,.021),(.857,.054)],red,.009)
        if not early:
            letter(b,'SYNTIUM',.161,.409,.223,.171,'black',blue)
            path(b,[(.285,.446),(.368,.469),(.347,.519),(.313,.468)],blue)
            path(b,[(.288,.491),(.34,.545),(.317,.571)],blue)
    elif p=='sill':
        b.clear(white)
        if early:
            letter(b,'SYNTIUM',.644,.443,.555,.192,'black',blue)
        path(b,[(.005,.93),(.996,.802),(.994,.856),(.181,.974)],'#DADEE3')
    elif p=='coverTop':
        b.clear(blue)
        intel(b,.498,.447,.753,.401,white,blue)


def prows(b,d,c):
    early=d.year==2006
    white,blue,red=c['base'],c['second'],c['accent']
    b.clear(white)
    for coat,e in ((red,.047),(blue,.026),(white,-.007)):
        drop=.96 if coat==red else .945 if coat==blue else .848
        length=.008 if coat==white else e
        # The return of the U spans most of the flat roof. Its sides
        # follow the taper of the underlying shell, leaving a white rim.
        path(b,[(.117-length,.0),(.116-length,.23),(.126-length,.669),
                ((.149-length,drop),(.161-length,drop),(.5,drop)),
                ((.839+length,drop),(.851+length,drop),(.874+length,.669)),
                (.884+length,.23),(.883+length,.0)],coat)
    pin(b,[(.5,.821),(.501,.945)],white,.0025)
    swiss(b,.5,.136,.623,.087,blue)
    if early:
        intel(b,.5,.297,.543,.089,blue,white)
    bib(b,d,.507,.45 if early else .281,.517,.069,'bold',blue)
    x,y=.495,.643 if early else .53
    path(b,[(x-.13,y+.015),(x-.027,y-.026),(x+.084,y-.031),
            (x+.139,y+.014),(x+.053,y+.026),(x-.057,y+.025)],'#009F9C')
    b.oval(x,y+.008,.075,.014,white)
    b.oval(x,y+.008,.051,.011,'#009F9C')
    letter(b,'PETRONAS',x,y+.044,.422,.019,'black',blue)
    bmw(b,.499,.796,.431,.046)


def bmw_sauber(b,p,d,c,l,alt):
    early=d.year==2006
    white,blue,red=c['base'],c['second'],c['accent']
    if p=='nose':
        prows(b,d,c)
    elif p=='frontEnd':
        b.clear(white)
        intel(b,.428,.597,.564,.488,blue,white)
    elif p=='rearEnd':
        b.clear(white)
        swiss(b,.436,.272,.766,.255,blue)
        if early:
            path(b,[(.012,.013),(.739,.022),(.51,.051),(.097,.071)],blue)
        else:
            pin(b,[(.108,.637),(.439,.636),(.477,.579)],'#D8DCE5',.012)
    elif p in ('frontWing','frontFlap'):
        b.clear(white)
        if p=='frontWing':
            intel(b,.462,.763 if early else .739,.402,.211 if early else .269,blue,white)
            pin(b,[(.0,.889),(.349,.87),(.891,.904)],blue,.017)
        else:
            if early:
                o2(b,.582,.493,.445,.712,blue)
            else:
                swiss(b,.479,.568,.645,.582,blue)
            return True
    elif p=='rearWing':
        b.clear(white if not early else blue)
        b.rect(.0,.0,1,.226,blue)
    elif p=='flap':
        b.clear(blue)
        letter(b,'PETRONAS',.499,.509,.885,.675,'black',white)
        for u in (.013,.964):
            pin(b,[(u,.81),(u+.037,.162)],red,.037)
    elif p=='flapRear':
        b.clear(white)
        letter(b,'BMW Power' if early else 'dynamic-drive.com',.5,.497,.861,.539,'fast',blue)
        if early:
            b.rect(.0,.84,1,1,red)
    else:
        panels(b,p,d,c)
