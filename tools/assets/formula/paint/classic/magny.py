"""Monoplazas de Magny-Cours. Se recrea la rotulación habitual del JS39."""
from paint.classic.craft import text, field, stripe, circle_e, killswitch
from paint.classic.marks import Patch, IVORY, RED, INK, number, gy, dancer, box
from paint.classic.partners import elf


def losange(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.path([(.002,.499),(.501,.008),(.981,.493),(.509,.991)],IVORY)
    q.path([(.065,.5),(.495,.072),(.929,.494),(.497,.927)],'#124CA3')
    q.path([(.452,.086),(.927,.493),(.466,.919),(.658,.484)],'#E8212E')


def blondes(b,x,y,w,h,ink,scarlet):
    text(b,'GITANES',x,y-.186*h,w,h*.563,ink,'fast',edge=ink,line=5)
    text(b,'B L O N D E S',x,y+.299*h,w*.946,h*.273,scarlet,'fast',edge=scarlet,line=2)


def dancer_cartouche(b,x,y,w,h,body,veil=None):
    """Perfil de las campañas Blondes, con cintas de humo y falda a contraluz."""
    q=Patch(b,x,y,w,h,reflect=True)
    if veil:
        for dy in (0.,.259,.531):
            q.path([(.056,.274+dy),(.015,.194+dy),(.066,.108+dy),
                    (.181,.092+dy),(.598,.166+dy),(.818,.114+dy),
                    (.919,.043+dy),(.99,.106+dy),(.918,.221+dy),
                    (.604,.278+dy),(.301,.218+dy),(.139,.21+dy)],veil)
    q.oval(.521,.208,.056,.076,body)
    q.oval(.477,.163,.029,.03,body)
    q.path([(.486,.271),(.382,.258),(.297,.072),(.391,.191),
            (.506,.242),(.61,.241),(.568,.401),(.586,.482),
            (.715,.558),(.826,.709),(.869,.844),(.797,.897),
            (.632,.88),(.542,.938),(.393,.916),(.302,.848),
            (.317,.66),(.429,.567),(.501,.456),(.439,.327)],body)
    q.path([(.561,.274),(.697,.152),(.636,.057),(.557,.035)],body,.046)
    q.path([(.481,.388),(.357,.501),(.252,.471),(.205,.398)],body,.037)
    q.path([(.403,.756),(.346,.895),(.316,.969)],body,.051)


def slashes(b,x,y,count,slope,width,height,step):
    for k in range(count):
        u=x+k*step
        b.path([(u,y),(u+width,y),(u+width+slope,y+height),(u+slope,y+height)],IVORY)


def side_stencil(b,d,c):
    early=d.year==1991
    v12=d.id.endswith('35')
    re=d.year==1992
    blue=c['base']
    white=IVORY
    navy=c['second'] if early else '#141930'
    b.clear(navy if early else white)
    if early:
        path=[(0,.176),(.315,.141),(.701,.064),(.935,.107),(1,.19)]
        field(b,path,blue,True)
        stripe(b,path,.064 if v12 else .066,white)
        # Los extremos se mantienen en el plano exterior, detrás de la boca.
        dancer_cartouche(b,.788 if v12 else .781,.552,.141 if v12 else .164,
                          .527,white,None if v12 else '#7492BC')
        blondes(b,.478 if v12 else .481,.56,.431 if v12 else .412,.607,white,'#DF4141')
    else:
        path=[(0,.213),(.435,.152),(.759,.126),(.947,.163),(1,.221)]
        field(b,path,blue,True)
        field(b,[(0,.906),(.461,.917),(.759,.925),(1,.904)],navy)
        if not re:
            stripe(b,path,.015,c['accent'])
            b.rect(.155,.892,.994,.908,c['accent'])
            b.path([(0,.076),(.374,.057),(.326,.886),(.164,.988),(0,1)],blue)
            slashes(b,.227,.303,4,.063,.017,.444,.045)
            if d.year==1994:
                b.path([(.191,.708),(.391,.462),(.391,.769),(.202,.923)],white)
        else:
            b.path([(0,0),(.354,0),(.147,1),(0,1)],blue)
        dancer_cartouche(b,.81 if re else .842,.525,.151 if re else .163,
                          .548,navy,'#B2B4B3')
        blondes(b,.534 if re else .556,.539,.378 if re else .368,.573,navy,c['accent'])
    b.rect(0,.962,1,1,c['dark'])


def ligier(b,p,d,c):
    blue,_,_,coal=d.art['colors']
    white=IVORY
    v12=d.year==1991
    js37=d.year==1992
    js39=d.year>=1993
    if p=='pod':
        side_stencil(b,d,c)
    elif p=='deck':
        b.clear(blue)
        if v12:
            b.path([(0,.741),(.402,.795),(.837,.786),(1,.841),(1,1),(0,1)],white)
        elif js37:
            b.path([(.124,0),(.912,0),(.903,.16),(.817,.214),(.357,.39),
                    (.194,.467),(.092,.604)],white)
        elif js39:
            slashes(b,.252,.077,6,.086,.022,.757,.052)
    elif p=='cover':
        b.clear(blue)
        elf(b,.698,.329 if js39 else .362,.313 if js39 else .27,.197,white)
        losange(b,.89 if js39 else .518,.35 if js39 else .377,.074,.137)
        if js39:
            if d.year==1993:
                slashes(b,.259,.369,5,-.033,.013,.149,.046)
            text(b,'RENAULT',.432,.754,.396,.129,white,'serif')
        elif js37:
            b.path([(0,.651),(.532,.658),(.986,.68),(1,1),(0,1)],white)
            text(b,'RENAULT',.509,.788,.344,.119,coal,'serif')
        else:
            text(b,'Lamborghini',.414,.753,.281,.084,white,'italic')
            b.rect(.36,.823,.563,.837,white)
        killswitch(b,.836,.61,.039,.083)
    elif p=='tub':
        b.clear(blue)
        if js39:
            stripe(b,[(0,.881),(.479,.896),(.835,.741),(1,.592)],.043,white)
            box(b,'PILOT',.216,.347,.123,.082,'#F1CD26',INK)
        elif js37:
            b.path([(.006,0),(.366,.079),(.832,.138),(.653,.169),(.198,.149),(0,.149)],white)
        else:
            stripe(b,[(0,.161),(.386,.13),(.845,.246),(1,.414)],.027,white)
    elif p=='cockpit':
        b.clear(blue)
        b.path([(0,0),(.478,.093),(.671,.037),(.761,.132),(.739,.247),
                (.493,.209),(.363,.242),(.01,.371)],white)
        text(b,'Ligier',.697,.384,.191,.079,white,'elegant')
        circle_e(b,.826,.406,.049,.093)
    elif p=='nose':
        b.clear(blue)
        if not v12:
            b.path([(0,0),(1,0),(.934,.112),(.788,.159),(.231,.159),(.071,.117)],white)
        elf(b,.502,.521,.788,.112,white)
        losange(b,.497,.661,.405,.079)
        text(b,'Ligier',.494,.868,.514,.046,white,'elegant')
        if not js39:
            for a in (0,1):
                b.path([(a,.302),(.044+.91*a,.683),(a,.946)],white)
    elif p=='frontEnd':
        b.clear(coal if not js37 else blue)
        if js39:
            gy(b,.41,.724,.572,.087,white)
    elif p in ('frontWing','frontFlap'):
        if p=='frontWing':
            b.clear(coal)
            number(b,d.number,.154,.675,.23,.365,white)
        else:
            b.clear(coal if v12 else white)
            if v12:
                text(b,'GITANES',.446,.497,.646,.424,white,'fast')
                dancer(b,.886,.517,.135,.548)
            else:
                blondes(b,.501,.517,.679,.716,coal,RED)
        return True
    elif p=='sill':
        b.clear(blue)
    elif p=='rearEnd':
        b.clear(coal if not js37 else blue)
        elf(b,.506,.177,.66,.242,white)
        number(b,d.number,.486,.495,.533,.254,white)
        gy(b,.393,.71,.501,.081,white)
    elif p in ('flap','flapRear'):
        b.clear(coal)
        if v12:
            text(b,'GITANES',.505,.467,.663,.529,white,'fast')
            for x in (.094,.908):
                dancer(b,x,.499,.102,.609)
        else:
            text(b,'GITANES',.246,.454,.398,.504,white,'fast')
            text(b,'BLONDES',.742,.463,.412,.527,RED,'fast')
    elif p in ('rearWing','rearLogo'):
        b.clear(coal)


def flamenco(b,x,y,w,h,gold):
    q=Patch(b,x,y,w,h)
    q.oval(.517,.196,.067,.088,gold)
    q.path([(.448,.291),(.178,.302),(.064,.174),(.171,.353),(.408,.371),
            (.346,.528),(.097,.748),(.086,.869),(.446,.837),(.322,.923),
            (.626,.997),(.915,.86),(.829,.676),(.685,.487),(.551,.389),
            (.872,.302),(.949,.116),(.831,.047),(.634,.077),(.846,.137),
            (.819,.223),(.528,.315)],gold)
    q.path([(.232,.28),(.311,.116),(.256,.062),(.537,.026)],gold,.033)


def speedy(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.type('Speedy',.497,.499,.933,.768,'fast','#E03339',IVORY,5)
    q.path([(.073,.964),(.722,.905),(.916,.793)],IVORY,.041)


def js41(b,p,d,c):
    blue,white,gold,indigo=d.art['colors']
    if p=='pod':
        b.clear(blue)
        field(b,[(0,.849),(.437,.768),(.904,.771),(1,.799)],indigo)
        text(b,'GITANES',.594,.486,.449,.337,white,'fast')
        flamenco(b,.875,.414,.126,.583,gold)
        text(b,'K I C K E R S',.68,.855,.146,.063,white,'fast')
    elif p=='deck':
        b.clear(blue)
        b.path([(.068,.226),(.662,.05),(.367,.576),(.165,.703)],white)
        text(b,'MUGEN HONDA',.341,.322,.24,.062,blue,'fast')
    elif p=='cover':
        b.clear(blue)
        elf(b,.641,.364,.26,.166,white)
        losange(b,.849,.377,.074,.143)
        b.path([(.018,.645),(.456,.601),(.536,.776),(.393,.842),(.114,.879)],white)
        text(b,'MUGEN',.365,.682,.166,.074,blue,'fast')
        text(b,'HONDA',.362,.766,.144,.059,RED,'bold')
        speedy(b,.674,.682,.271,.145)
        circle_e(b,.898,.507,.036,.064)
    elif p=='cockpit':
        b.clear(blue)
        text(b,'FRANCE TELECOM',.683,.381,.36,.069,white)
        b.path([(.013,.108),(.796,.036),(.682,.109),(.531,.154),(.217,.151)],white)
    elif p=='sill':
        b.clear(blue)
        speedy(b,.471,.398,.881,.338)
        text(b,'PILOT',.398,.788,.321,.091,white,'fast')
    elif p=='tub':
        b.clear(blue)
        text(b,'GITANES',.819,.309,.237,.129,white,'fast')
        flamenco(b,.661,.272,.061,.17,gold)
        gy(b,.809,.509,.195,.078,white)
    elif p=='nose':
        b.clear(blue)
        elf(b,.502,.282,.627,.076,white)
        losange(b,.5,.386,.267,.059)
        text(b,'GITANES',.497,.579,1.412,.11,white,'fast',-90)
        flamenco(b,.496,.813,.561,.131,gold)
    elif p=='frontEnd':
        b.clear(blue)
        b.path([(.064,.304),(.742,.694),(.991,.895),(.923,1),(.025,1)],'#B7222E')
        text(b,'Kickers',.409,.787,.543,.164,white,'bold')
    elif p in ('frontWing','frontFlap'):
        b.clear(blue)
        if p=='frontWing':
            number(b,d.number,.144,.667,.201,.329,white)
        else:
            text(b,'GITANES',.433,.524,.574,.425,white,'fast')
            flamenco(b,.819,.504,.152,.606,gold)
        return True
    elif p=='rearEnd':
        b.clear(indigo)
        elf(b,.341,.216,.426,.161,white)
        number(b,d.number,.709,.223,.326,.153,white)
        gy(b,.442,.442,.511,.073,white)
        text(b,'Kickers',.388,.563,.497,.093,white)
    elif p in ('flap','flapRear','rearLogo'):
        b.clear(indigo)
        text(b,'GITANES',.424,.492,.663,.661,white,'fast')
        flamenco(b,.863,.469,.165,.879,gold)
