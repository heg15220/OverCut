"""Transición de la escudería de Faenza desde el V12 al Ford de 1995."""
from paint.classic.craft import text, field, stripe
from paint.classic.marks import Patch, IVORY, RED, INK, gy, agip, minardi_badge, ford, box, number, star
from paint.classic.partners import scm


def sabiem(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.path([(.061,.036),(.948,.034),(.996,.266),(.994,.716),(.953,.934),
            (.047,.928),(.01,.681),(.007,.288),(.061,.036)],ink,.051)
    q.type('S A B I E M',.501,.511,.932,.61,'bold',ink)


def beta(b,x,y,w,h,ink=INK):
    q=Patch(b,x,y,w,h)
    q.rect(.003,.051,.23,.962,ink)
    q.path([(.034,.12),(.059,.329),(.157,.306),(.168,.111),(.216,.318),
            (.157,.454),(.133,.873),(.079,.858),(.066,.491),(.024,.362)],IVORY)
    q.type('Beta',.628,.527,.739,.81,'bold',ink)


def cocif(b,x,y,w,h,ink):
    text(b,'C O C I F',x,y,w,h,ink,'black')


def mercatone(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    for dx,col in ((0,'#1A549A'),(.082,RED)):
        q.path([(dx,.749),(.064+dx,.191),(.118+dx,.162),(.176+dx,.793)],ink,.077)
        q.path([(dx,.749),(.064+dx,.191),(.118+dx,.162),(.176+dx,.793)],col,.048)
    q.type('ercatone',.489,.565,.438,.433,'italic',ink)
    q.type('Uno',.861,.527,.24,.715,'fast',RED,ink,1)
    q.type('SUPERMERCATO',.573,.897,.489,.162,'bold',ink)


def minardi12(b,p,d,c):
    navy,yellow,white,coal=d.art['colors']
    ferrari=d.year==1991
    latter=d.id.endswith('192')
    if p=='pod':
        b.clear(navy)
        b.path([(0,0),(.486 if latter else .557,0),(.436 if latter else .513,1),(0,1)],white)
        b.path([(0,0),(.371 if latter else .43,0),(.341 if latter else .42,1),(0,1)],yellow)
        if ferrari:
            sabiem(b,.838,.438,.239,.23,white)
            text(b,'Rosso',.316,.556,.149,.124,coal)
        else:
            text(b,'Magneti',.296,.511,.106,.049,navy,'italic')
            text(b,'Marelli',.303,.56,.091,.048,navy,'italic')
            text(b,'KÖNIG',.294,.631,.123,.051,coal)
        b.rect(.051,.871,.998,.891,yellow)
        b.rect(.051,.901,1,1,coal)
        if ferrari:
            for k,name in enumerate(('O.Z.','brembo','CEFA')):
                text(b,name,.549+.13*k,.802,.089,.057,white,'fast')
        else:
            b.rect(.084,.693,.994,.871,navy)
            for j,name in enumerate(('Resta','brembo','RETROVAL','CIFA')):
                text(b,name,.317+j*.166,.782,.121,.092,white,'fast')
            b.oval(.772,.791,.011,.036,'#E88625')
    elif p=='deck':
        b.clear(navy)
        b.path([(0,0),(.339,0),(.54,1),(0,1)],white)
        b.path([(0,0),(.238,0),(.398,1),(0,1)],yellow)
        if not ferrari:
            text(b,'Resta',.245,.529,.155,.091,coal,'fast')
    elif p=='cover':
        b.clear(navy)
        b.path([(0,0),(.454,0),(.691,.917),(.707,1),(0,1)],white)
        b.path([(0,0),(.38,0),(.547,.977),(.544,1),(0,1)],yellow)
        sabiem(b,.733,.268,.321,.13,white)
        if not ferrari:
            star(b,.195,.716,.058,.081,5,navy)
            text(b,'CHRYSLER',.333,.713,.215,.081,navy)
            text(b,'Lamborghini',.318,.811,.211,.064,navy,'elegant')
            text(b,'AST',.512,.552,.046,.039,coal)
    elif p=='cockpit':
        b.clear(navy)
        if ferrari:
            scm(b,.656,.363,.389,.166,white,True)
        else:
            mercatone(b,.566,.514,.457,.217,white)
        stripe(b,[(0,.622),(.683,.671),(1,.598)],.015,yellow)
    elif p=='tub':
        b.clear(navy)
        if ferrari:
            minardi_badge(b,.126,.397,.106,.23)
            text(b,'Ferrari',.116,.593,.128,.069,white,'serif')
        else:
            text(b,'IBF',.124,.467,.177,.212,white,'fast')
            b.rect(.029,.587,.214,.642,white)
            text(b,'INTERNATIONAL',.122,.616,.178,.044,navy)
        gy(b,.676,.397,.184,.073,yellow)
    elif p=='nose':
        b.clear(navy)
        if ferrari:
            scm(b,.499,.254,.595,.079,white)
        else:
            agip(b,.499,.299,.436,.091)
        number(b,d.number,.492,.538,.769,.148,yellow)
        text(b,'minardi',.499,.683,.603,.037,yellow,'fast')
        minardi_badge(b,.499,.843,.347,.072)
    elif p=='frontEnd':
        b.clear(navy if ferrari else coal)
        if not ferrari:
            q=Patch(b,.367,.682,.654,.278)
            q.type('scm',.292,.404,.58,.716,'bold',white)
            q.type('group',.79,.511,.39,.538,'regular',white)
    elif p in ('frontWing','frontFlap'):
        if p=='frontWing':
            b.clear(yellow if latter else coal)
            gy(b,.463,.713,.597,.135,navy if latter else white)
        else:
            b.clear(yellow)
            if latter:
                scm(b,.49,.539,.478,.29,navy,True)
        return True
    elif p=='rearEnd':
        b.clear(navy)
        if not ferrari:
            scm(b,.485,.19,.684,.098,white,True)
        box(b,'Agip',.5,.335,.847,.162,yellow,navy)
        if not ferrari:
            text(b,'RÖSA',.472,.476,.384,.054,white)
        number(b,d.number,.43,.634,.506,.247,yellow)
    elif p in ('flap','flapRear'):
        b.clear(yellow)
        text(b,'minardi Team' if ferrari else 'minardi',.503,.49,.79,.64,navy,'fast')
        for x in (0,.932):
            b.rect(x,0,x+.068,1,'#168053')


def m193(b,p,d,c):
    white,black,yellow,_=d.art['colors']
    if p=='pod':
        b.clear(white)
        b.rect(0,.769,1,1,black)
        b.rect(.286,.524,.464,.721,black)
        box(b,'LATI',.375,.622,.161,.173,white,black,'serif')
        text(b,'Resta',.357,.861,.149,.093,white,'bold')
        text(b,'Bassetti',.766,.832,.146,.069,white,'serif')
        text(b,'CALZATURE',.766,.896,.147,.05,white)
        text(b,'ROLTRA MORSE',.376,.428,.167,.064,black,'narrow')
        text(b,'KÖNIG',.23,.464,.076,.061,black)
        text(b,'MAGNETI',.86,.513,.103,.057,black)
        text(b,'MARELLI',.859,.576,.103,.062,black)
        b.rect(.057,.741,.999,.763,yellow)
    elif p=='cover':
        b.clear(white)
        cocif(b,.79,.263,.188,.107,black)
        beta(b,.671,.511,.435,.229,black)
        ford(b,.365,.556,.112,.091)
        stripe(b,[(.351,.337),(.994,.341)],.013,black)
        stripe(b,[(.371,.358),(.992,.359)],.016,yellow)
        b.rect(.183,.679,1,.697,yellow)
        b.rect(.183,.699,1,.713,black)
        mercatone(b,.692,.815,.394,.123,'#382D39')
    elif p=='tub':
        b.clear(white)
        text(b,'VALLEVERDE',.123,.591,.185,.081,black,'serif')
        text(b,'IREM',.284,.337,.092,.057,black)
    elif p=='nose':
        b.clear(white)
        agip(b,.501,.212,.431,.091)
        number(b,d.number,.498,.489,.767,.149,black,'bold')
        cocif(b,.495,.642,.632,.039,black)
        text(b,'Beta',.498,.738,.489,.046,black)
        minardi_badge(b,.498,.854,.301,.059)
    elif p in ('frontWing','frontFlap'):
        b.clear(black)
        if p=='frontFlap':
            text(b,'minardi',.52,.509,.536,.366,yellow,'fast')
            b.rect(.045,.151,.157,.858,'#228450')
        else:
            gy(b,.398,.772,.623,.151,yellow)
        return True
    elif p=='rearEnd':
        b.clear(black)
        text(b,'Roerig',.461,.131,.709,.147,white,'serif')
        box(b,'Agip',.459,.296,.744,.137,yellow,black)
        text(b,'Riva',.399,.404,.529,.068,'#55A35A','elegant')
        number(b,d.number,.396,.601,.487,.224,yellow)
    elif p in ('flap','flapRear'):
        b.clear(black)
        text(b,'minardi',.489,.495,.743,.558,yellow,'fast')
        b.rect(.03,.134,.101,.859,'#228450')
        b.rect(.882,.134,.963,.859,'#228450')


def ape(b,x,y,w,h,body,wing):
    q=Patch(b,x,y,w,h)
    blue='#2F6591'
    for u,v in ((.233,.274),(.757,.19)):
        q.oval(u,v,.207,.166,wing)
        q.oval(u-.012,v+.051,.157,.109,IVORY)
    q.oval(.387,.543,.299,.243,body)
    q.oval(.392,.534,.28,.213,'#F1C532')
    for k in (.206,.382):
        q.path([(k,.393),(k+.069,.602),(k+.202,.731)],blue,.053)
    q.oval(.689,.394,.156,.124,blue)
    q.path([(.556,.366),(.693,.472),(.874,.486),(.934,.462)],blue,.063)
    q.path([(.398,.737),(.5,.821),(.392,.92),(.279,.88)],blue,.051)
    q.path([(.58,.726),(.781,.869),(.641,.888)],blue,.051)


def m194(b,p,d,c):
    white,blue,orange,black=d.art['colors']
    early=d.id.endswith('193b')
    aqua='#48ADC9'
    if p=='pod':
        b.clear(blue)
        if early:
            b.rect(0,0,1,1,aqua)
        path=[(0,.194),(.417,.168),(.719,.126),(.891,.104),(1,.147)]
        field(b,path,white,True)
        field(b,[(0,.749),(.587,.732),(.983,.771),(1,.779)],white)
        b.rect(0,.943,1,1,black)
        text(b,'Lucchini',.571,.469,.404,.304,INK if early else white,'narrow')
        agip(b,.319,.446,.113,.351)
        if not early:
            b.path([(.766,.121),(.995,.126),(.997,.787),(.896,.776),
                    (.838,.689),(.809,.599)],white)
            ape(b,.878,.401,.117,.336,INK,'#46A9D0')
            text(b,'APE',.877,.608,.084,.093,INK,'narrow')
            b.rect(.054,.76,.999,.944,black)
        for i,k in enumerate(('CIFA','brembo','COCIF','SKF')):
            text(b,k,.331+.14*i,.843,.089,.067,blue if early else white,'fast')
    elif p=='deck':
        b.clear(aqua if early else white)
        text(b,'MERCATONE UNO',.614,.596,.448,.072,blue,'fast')
        if early:
            stripe(b,[(.074,.362),(.972,.317)],.14,orange)
    elif p=='cover':
        b.clear(aqua if early else white)
        field(b,[(.299,.054),(.487,.211),(.594,.303),(1,.332)],orange,True)
        beta(b,.792,.174,.307,.146)
        if early:
            text(b,'COCIF',.749,.572,.233,.068,white)
        else:
            text(b,'APE',.654,.498,.159,.178,blue,'narrow')
            text(b,'CASALINGHI',.652,.625,.166,.043,black,'narrow')
            ape(b,.804,.539,.137,.237,black,'#46A9D0')
            text(b,'framon mara eusider',.589,.783,.379,.069,blue)
        ford(b,.31,.769,.11,.08)
    elif p=='cockpit':
        b.clear(white)
        if early:
            b.rect(.081,.343,1,.933,aqua)
        text(b,'MERCATONE',.714,.411,.298,.078,blue,'fast')
    elif p=='sill':
        b.clear(white)
        text(b,'GRANDIDEA',.425,.761,.501,.089,blue,'serif')
        text(b,'SERVICE',.447,.421,.537,.147,blue,'serif')
        b.rect(.087,.356,.16,.492,RED)
    elif p=='tub':
        b.clear(white)
        b.path([(0,0),(1,0),(1,.327),(.546,.395),(.297,.518),(0,.31)],blue)
        b.path([(.497,.49),(.924,.236),(.992,.871),(.531,.832)],orange)
        cocif(b,.157,.211,.183,.095,white)
        beta(b,.721,.51,.137,.117)
    elif p=='nose':
        b.clear(blue)
        if early:
            b.path([(0,.55),(1,.554),(1,1),(0,1)],aqua)
        cocif(b,.496,.185,.616,.063,white)
        b.oval(.496,.444,.29,.054,white)
        text(b,'brembo',.497,.442,.464,.042,RED,'fast')
        number(b,d.number,.493,.609,.661,.119,white)
        minardi_badge(b,.497,.816,.332,.071)
        b.rect(0,.893,1,1,white if early else orange)
    elif p=='frontEnd':
        b.clear(white)
        text(b,'INTERNA' if early else 'BICOMÉT',.412,.694,.603,.127,black,'bold')
        if early:
            b.path([(.008,.139),(.715,.637),(.001,.578)],orange)
            beta(b,.232,.419,.27,.198)
    elif p in ('frontWing','frontFlap'):
        if p=='frontFlap':
            b.clear(black if early else orange)
            if not early:
                text(b,'RBM',.385,.546,.371,.36,black)
        else:
            b.clear(black)
            number(b,d.number,.143,.594,.227,.303,white)
            gy(b,.237,.864,.386,.092,'#EFCE37')
        return True
    elif p=='rearEnd':
        b.clear(black)
        box(b,'Agip',.494,.136,.817,.149,'#F9CA20',black)
        box(b,'BOSSINI',.496,.29,.797,.117,white,black)
        box(b,'ZANUSSI',.498,.398,.795,.098,white,blue)
        number(b,d.number,.433,.616,.53,.229,white)
    elif p in ('flap','flapRear'):
        b.clear(black if early else orange)
        text(b,'VALLEVERDE',.497,.503,.921,.613,white if early else black,'serif')


def m195(b,p,d,c):
    navy,white,green,black=d.art['colors']
    if p=='pod':
        b.clear(black)
        field(b,[(0,.365),(.325,.164),(.532,.109),(.74,.136),(1,.172)],white,True)
        agip(b,.849,.502,.123,.366)
        text(b,'DOIMO',.591,.431,.369,.247,white)
        text(b,'Beta',.643,.766,.134,.093,white)
    elif p=='deck':
        b.clear(white)
        field(b,[(0,.506),(.262,.694),(.513,1)],navy)
    elif p=='cover':
        b.clear(white)
        field(b,[(.418,.085),(.653,.141),(.89,.119),(1,.133)],navy,True)
        box(b,'PANINI',.723,.384,.327,.164,'#F1D442',RED,'narrow')
        text(b,'TecnoFerrari',.456,.729,.283,.071,navy)
        ford(b,.775,.737,.129,.114)
        b.rect(.026,.901,.993,.934,navy)
    elif p=='cockpit':
        b.clear(white)
        cocif(b,.709,.46,.294,.116,navy)
    elif p=='sill':
        b.clear(white)
        box(b,'sansicario',.461,.502,.714,.125,'#A42939',white,'italic')
        text(b,'Beta',.363,.793,.251,.117,black)
    elif p=='tub':
        b.clear(navy)
        b.path([(0,0),(.272,0),(.194,.339),(.422,.948),(.092,.562),(0,.977)],white)
        text(b,'LUSFINA',.733,.622,.178,.091,white,'serif')
    elif p=='nose':
        b.clear(navy)
        b.path([(0,0),(1,0),(1,.294),(.501,.168),(0,.294)],white)
        cocif(b,.498,.091,.636,.054,navy)
        number(b,d.number,.501,.483,.646,.137,white)
        b.oval(.5,.706,.24,.051,white)
        text(b,'ARISCO',.498,.701,.417,.047,RED,'fast')
        minardi_badge(b,.499,.926,.216,.043)
    elif p=='frontEnd':
        b.clear(navy)
        text(b,'LUSFINA',.391,.715,.627,.154,white,'serif')
    elif p in ('frontWing','frontFlap'):
        if p=='frontFlap':
            b.clear(green)
        else:
            b.clear(black)
            text(b,'ARISCO',.284,.681,.438,.224,white,'fast')
        return True
    elif p=='rearEnd':
        b.clear(navy)
        box(b,'Agip',.496,.188,.821,.157,'#F4CF14',navy)
        gy(b,.497,.347,.753,.076,white)
        number(b,d.number,.396,.595,.489,.233,white,'bold')
    elif p in ('flap','flapRear'):
        b.clear('#35BC57')
        text(b,'VALLEVERDE',.497,.524,.941,.675,black,'serif')
