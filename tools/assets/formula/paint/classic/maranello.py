"""Monoplazas V12 con caja semiautomática de Maranello.

Los paneles se cortan alrededor de la ventilación lateral y del labio
del radiador. Las variantes 642/2 y F92AT conservan el orden de las
inscripciones, adaptadas a sus bocas de refrigeración.
"""
from paint.classic.craft import (text, stripe, field, lockup, killswitch,
                                 circle_e, hardware, ovalbox)
from paint.classic.marks import (Patch, IVORY, INK, RED, BLUE, number, agip, gy,
                                 fiat, ferrari_shield, box, red_peak, ital_flag)
from paint.classic.partners import (marelli, ferrari_peak, ferrari_suppliers)


def pioneer(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.rect(0,0,1,1,IVORY)
    q.rect(.005,.069,.994,.935,'#192F6A')
    q.oval(.063,.49,.042,.355,IVORY)
    q.oval(.063,.49,.034,.283,'#192F6A')
    q.path([(.032,.581),(.056,.311),(.076,.618),(.092,.407)],IVORY,.043)
    q.type('PIONEER',.553,.484,.847,.699,'black',IVORY)


def plate(b,x,y,w,h):
    # La pastilla empieza en amarillo y acaba en un rectángulo blanco.
    ovalbox(b,x,y,w+.003,h+.009,'#352D1D',.054)
    agip(b,x,y,w,h)
    b.rect(x-w*.5,y+.04*h,x+w*.5,y+.5*h,IVORY)
    text(b,'Agip',x,y+.271*h,.777*w,.375*h,INK,'round')
    b.oval(x-.014*w,y+.177*h,.028*w,.043*h,RED)


def dog(b,x,y,w,h,yellow):
    # Versión apaisada del patrocinador que va en las derivas.
    q=Patch(b,x,y,w,h)
    q.rect(.0,.0,1,1,yellow)
    q.type('Agip',.658,.49,.536,.707,'bold',INK)
    q.path([(.076,.188),(.172,.344),(.243,.337),(.28,.136),(.289,.317),
            (.261,.412),(.189,.607),(.128,.508)],INK)
    q.path([(.245,.342),(.317,.138),(.301,.391)],RED)
    for j in range(6):
        u=.131+.021*j
        q.path([(u,.455),(u+(-.038 if j%2 else .036),.723)],INK,.043)


def arexons(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.oval(.5,.501,.483,.477,IVORY)
    q.oval(.5,.485,.451,.423,'#9D1520')
    q.type('AREXONS',.489,.487,.887,.502,'narrow',IVORY)


def tail_labels(b,p,d,c):
    year=d.year
    red,white,yellow,black=d.art['colors']
    if p=='rearEnd':
        b.clear(black)
        dog(b,.624,.154,.659,.137,yellow)
        gy(b,.57,.324,.708,.079,white)
        number(b,d.number,.569,.531,.48,.246,white,'narrow')
        if year>=1994:
            text(b,'BBS',.601,.711,.191,.051,white,'fast')
    elif p=='rearWing':
        b.clear(black)
        if year>=1993:
            for x in (.064,.936):
                b.rect(x-.052,.233,x+.052,.613,yellow)
    elif p in ('flap','flapRear'):
        b.clear(black)
        if year>=1993:
            b.rect(.002,.024,.998,.944,white)
            text(b,'Marlboro',.497,.504,.696,.783,INK,'serif')
            if year==1993:
                for x in (.083,.917):
                    red_peak(b,x,.494,.137,.691,RED)
        elif p=='flap':
            if year==1992:
                for x in (.036,.964):
                    b.rect(x-.026,.173,x+.027,.808,yellow)
            gy(b,.503,.479,.637,.455,white)
        else:
            b.clear(yellow)
            for x in (.267,.735):
                dog(b,x,.473,.353,.771,yellow)
    elif p=='rearLogo':
        b.clear(black)
        if year==1995:
            gy(b,.501,.479,.621,.391,white)
    elif p=='frontEnd':
        b.clear(black)
        if year==1992:
            dog(b,.418,.69,.447,.198,yellow)
        elif year==1993:
            text(b,'Agip',.444,.632,.299,.181,yellow)
        elif year==1994:
            fiat(b,.438,.694,.565,.248)
        elif year==1995:
            text(b,'KONI',.45,.541,.338,.131,white,'fast')
            text(b,'SKF',.373,.73,.208,.108,white)
        else:
            b.rect(.063,.925,.99,.966,yellow)
    elif p=='frontWing':
        b.clear(black)
        if year>=1993:
            b.rect(.03,.551,1,.919,yellow)
            dog(b,.483,.744,.423,.256,yellow)
        if year==1995:
            gy(b,.492,.294,.746,.255,white)
    elif p=='frontFlap':
        b.clear(black)
        if year>=1992:
            b.rect(.04,.04,.204,.512,yellow)
        if year<1995:
            gy(b,.534,.633 if year>=1992 else .513,.716,.342,white)
        return True
    return False


def transverse(b,p,d,c):
    red,white,yellow,black=d.art['colors']
    first=d.year==1991
    phoenix=d.id.endswith('-642')
    early=phoenix or d.id.endswith('-642-2')
    raised=d.year==1992
    stripe_white=d.year==1993
    drop=d.year==1995
    later=d.year>=1994
    name='A. PROST' if first else 'J. ALESI'
    if p=='pod':
        b.clear(red)
        if early:
            # La rejilla no desciende hasta el panel de Pioneer.
            pioneer(b,.666,.743,.269,.139)
            plate(b,.408,.609,.147,.396)
            ferrari_suppliers(b,.227,.673,.169,.188)
        elif first:
            plate(b,.434,.622,.154,.489)
            pioneer(b,.7,.785,.279,.142)
            ferrari_suppliers(b,.258,.697,.166,.233)
        elif raised:
            plate(b,.782,.488,.141,.409)
            pioneer(b,.55,.721,.249,.14)
            arexons(b,.348,.551,.113,.176)
            marelli(b,.244,.646,.103,.119,white,False)
        elif stripe_white:
            plate(b,.557,.621,.144,.437)
            pioneer(b,.789,.772,.274,.151)
            marelli(b,.365,.711,.138,.143,white,False)
            arexons(b,.241,.667,.089,.147)
        else:
            plate(b,.804,.573,.147,.413)
            pioneer(b,.587,.442,.259,.126)
            marelli(b,.618,.668,.118,.128,white,False)
            text(b,'SKF',.493,.659,.061,.041,white)
            arexons(b,.419,.74,.075,.08)
            if drop:
                text(b,'BBS',.579,.838,.103,.057,white,'fast')
    elif p=='deck':
        b.clear(red)
    elif p=='cover':
        b.clear(red)
        if not later:
            if stripe_white:
                path=[(0,.779),(.173,.477),(.341,.337),(.669,.309),(1,.31)]
                field(b,path,white)
                field(b,[(0,.816),(.176,.832),(.439,.881),(.846,.934),(1,.941)],red)
            fiat(b,.461 if stripe_white else .483,.661 if first else .607,
                 .315 if stripe_white else .28,.151 if stripe_white else .126)
            ferrari_peak(b,.774,.555 if first else .612,.179,.19,name,red)
            circle_e(b,.759,.359,.038,.071)
            killswitch(b,.685,.388,.043,.077)
        else:
            text(b,'Marlboro',.583 if drop else .614,.433 if drop else .414,.338 if drop else .289,.156,white,'serif')
            b.rect(.766,.368,.858,.498,white)
            red_peak(b,.809,.432,.083,.117,red)
            fiat(b,.82,.285,.092,.057)
            circle_e(b,.811,.58,.045,.086)
            if drop:
                killswitch(b,.719,.656,.049,.119)
    elif p=='sill':
        b.clear(red)
        if early:
            ferrari_shield(b,.493,.489,.496,.446)
            b.rect(.223,.789,.742,.888,yellow)
            text(b,'Ferrari',.487,.84,.417,.071,INK,'serif')
        elif d.year==1994:
            ferrari_shield(b,.561,.36,.19,.546)
    elif p=='cockpit':
        b.clear(red)
        if stripe_white:
            line=[(0,.383),(.283,.46),(.551,.538),(.821,.515),(1,.352)]
            field(b,line,white,True)
            stripe(b,line,.047,INK)
        if drop:
            text(b,name,.396,.172,.158,.057,white)
    elif p=='tub':
        b.clear(red)
        if not early and d.year!=1994:
            ferrari_shield(b,.129,.372 if not drop else .345,.083,.326)
        if stripe_white:
            b.path([(0,0),(.171,0),(.1,.067),(0,.121)],white)
        if raised:
            hardware(b,.249,.488,.008,.038)
    elif p=='nose':
        b.clear(red)
        if stripe_white:
            b.path([(0,.0),(1,.0),(1,.063),(.633,.091),(.451,.102),
                    (.208,.087),(0,.084)],white)
        if not drop:
            ferrari_peak(b,.498,.14,.548,.119,name,red)
            plate(b,.504,.299,.552,.143)
        else:
            plate(b,.5,.195,.452,.113)
            text(b,'F E R R A R I',.5,.329,.495,.026,white,'serif')
        if raised:
            # Abertura de ventilación por encima del dorsal.
            b.path([(.469,.416),(.53,.416),(.553,.455),(.431,.455)],'#741014')
        number(b,d.number,.502,.536 if not drop else .465,.719 if not drop else .642,
               .143 if not drop else .136,white,'black')
        if first:
            fiat(b,.5,.648,.574,.048)
            b.rect(.427,.695,.572,.71,'#781017')
        if drop:
            marelli(b,.498,.615,.69,.081,white,False)
            fiat(b,.501,.746,.667,.064)
            ital_flag(b,.501,.852,.344,.037)
        else:
            marelli(b,.499,.771,.677,.073,white,False)
            text(b,'WEBER',.499,.846,.559,.034,white,'black')
        ferrari_shield(b,.5,.951,.129,.025)
    else:
        return tail_labels(b,p,d,c)
