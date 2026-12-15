"""Cuatro generaciones de Larrousse y un estudio monocromo del LH95."""
from paint.classic.craft import text, field, stripe, hardware
from paint.classic.marks import Patch, IVORY, INK, box, gy, bp, ford, number
from paint.classic.partners import elf, toshiba


def central(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.oval(.079,.517,.059,.338,IVORY)
    q.oval(.079,.522,.04,.231,'#046744')
    q.type('CP',.123,.497,.13,.495,'italic',IVORY)
    q.type('Central Park',.611,.538,.762,.744,'elegant',IVORY)


def stack(b,x,y,w,h,ink):
    for k,s in enumerate(('UNISYS','TOSHIBA','SKF','BBS','O·Z','brembo')):
        text(b,s,x+w*(k-2.5)*.167,y,.36*w,.122*h,ink,'fast',58)


def lc91(b,p,d,c):
    navy,red,yellow,black=d.art['colors']
    green='#14703A'
    if p=='pod':
        b.clear(navy)
        b.rect(.846,.211,.927,.958,green)
        bp(b,.886,.416,.058,.157)
        b.rect(.057,.915,.995,1,black)
    elif p=='deck':
        b.clear(navy)
        gy(b,.548,.664,.342,.102,IVORY)
    elif p=='cover':
        b.clear(navy)
        path=[(0,.691),(.479,.543),(.697,.508),(1,.571)]
        field(b,path,red)
        stripe(b,path,.028,IVORY,-.031)
        toshiba(b,.69,.369,.436,.158,IVORY)
        text(b,'elf',.386,.781,.077,.067,IVORY)
    elif p=='cockpit':
        b.clear(navy)
        toshiba(b,.681,.348,.291,.116,IVORY)
        b.path([(.672,0),(1,0),(1,.123),(.831,.119)],red)
    elif p=='tub':
        b.clear(navy)
        stripe(b,[(0,.079),(.379,.123),(.712,.257),(1,.479)],.051,yellow)
        stack(b,.137,.577,.254,.461,IVORY)
    elif p=='nose':
        b.clear(navy)
        b.path([(0,0),(1,0),(.502,.903)],yellow)
        b.path([(.02,0),(.978,0),(.494,.861)],red)
        b.path([(.352,.494),(.647,.49),(.498,.766)],green)
        toshiba(b,.502,.221,.512,.041,IVORY)
        ford(b,.5,.386,.333,.045)
        bp(b,.502,.53,.213,.042)
    elif p=='frontEnd':
        b.clear(red)
        text(b,'UNISYS',.41,.671,.572,.183,IVORY,'serif')
        text(b,'COMPUTERS',.448,.826,.426,.053,IVORY)
    elif p in ('frontWing','frontFlap'):
        b.clear(yellow)
        if p=='frontWing':
            b.rect(.06,.537,.424,.839,green)
            b.rect(.414,.561,.946,.839,navy)
        else:
            number(b,d.number,.362,.524,.27,.546,green,'narrow')
        return True
    elif p=='rearEnd':
        b.clear(navy)
        box(b,'GAULOISES',.512,.264,.739,.159,'#DC8A32',navy)
        text(b,'BLONDES',.506,.431,.739,.092,IVORY)
        number(b,d.number,.419,.638,.481,.229,'#EB513A')
    elif p in ('flap','flapRear','rearWing'):
        b.clear(navy)
        b.rect(0,.761,1,.815,'#34466C')


def venturi(b,p,d,c):
    v12=d.year==1992
    navy,red,yellow,green=d.art['colors'] if v12 else [d.art['colors'][k] for k in (0,2,1,3)]
    if p=='pod':
        b.clear(navy)
        if v12:
            text(b,'V E N T U R I',.735,.391,.388,.163,IVORY)
            b.path([(.967,0),(1,0),(1,1),(.976,1)],red)
        else:
            b.path([(.721,1),(.799,0),(.994,0),(.974,1)],red)
            box(b,'F7',.872,.527,.116,.242,IVORY,INK,'fast')
            b.path([(.136,.04),(.297,.091),(.207,.659)],red)
        b.rect(.057,.946,.999,1,INK)
    elif p=='deck':
        b.clear(navy)
        path=[(0,.547),(.239,.673),(.484,.71),(.711,.719),(.784,.646),
              (.899,.402),(1,.297)]
        stripe(b,path,.124 if v12 else .068,red)
        stripe(b,path,.014,IVORY,-.02)
        text(b,'CHRYSLER',.292,.398,.307,.077,IVORY)
    elif p=='cover':
        b.clear(navy)
        field(b,[(0,.586),(.297,.598),(.693,.575),(1,.563)],green,True)
        field(b,[(.323,.108),(.522,.258),(.714,.338),(1,.359)],red if v12 else yellow,True)
        if v12:
            text(b,'CABIN',.775,.203,.302,.117,IVORY,'serif')
        central(b,.708,.465,.511,.172)
        text(b,'CHRYSLER',.389,.743,.324,.099,IVORY)
        text(b,'Lamborghini',.384,.827,.236,.053,IVORY,'italic')
    elif p=='cockpit':
        b.clear(navy)
        b.path([(.061,.471),(.634,.516),(.824,.339),(1,.298),(1,.416),
                (.638,.608),(.238,.671)],red)
        text(b,'TOSHIBA' if v12 else 'ZANUSSI',.624,.401,.186,.063,IVORY)
    elif p=='tub':
        b.clear(navy)
        stack(b,.151,.554,.277,.458,IVORY)
        b.path([(.013,0),(.443,0),(.843,.138),(1,.369),(1,0)],yellow)
    elif p=='nose':
        b.clear(navy)
        b.path([(0,0),(1,0),(.793,.603),(.508,.922),(.151,.603)],yellow)
        if v12:
            b.path([(.275,.462),(.708,.462),(.5,.84)],green)
            bp(b,.494,.51,.276,.061)
            box(b,'CABIN',.489,.186,.536,.06,red,IVORY,'serif')
        else:
            b.path([(.258,.634),(.729,.633),(.491,.863)],navy)
            elf(b,.495,.392,.509,.073,navy)
            text(b,'CHRYSLER',.497,.486,.466,.024,navy)
    elif p=='frontEnd':
        b.clear(red)
        b.path([(.01,.283),(.92,.508),(.974,.629),(.013,.391)],yellow)
        if v12:
            text(b,'ZENT',.499,.733,.52,.148,IVORY)
    elif p=='frontWing':
        b.clear(INK)
        number(b,d.number,.17,.696,.22,.302,IVORY)
    elif p=='frontFlap':
        b.clear(red)
        if v12:
            text(b,'ZENT',.398,.505,.468,.435,IVORY)
        else:
            text(b,'ELEKTROODBYT',.499,.425,.657,.255,IVORY,'bold')
            text(b,'P R A H A',.5,.741,.439,.163,IVORY)
        return True
    elif p=='rearEnd':
        b.clear(navy)
        b.rect(0,.021,1,.131,red)
        if v12:
            gy(b,.518,.292,.683,.109,IVORY)
            text(b,'CHRYSLER',.499,.419,.611,.086,IVORY)
        else:
            text(b,'IGOL',.48,.327,.556,.132,IVORY,'fast')
        number(b,d.number,.433,.633,.449,.258,IVORY,'narrow')
    elif p in ('flap','flapRear'):
        b.clear(yellow)
        text(b,'V E N T U R I' if v12 else 'LARROUSSE',.495,.497,.913,.684,navy,'black')
    elif p=='rearLogo':
        b.clear(green)
        central(b,.498,.487,.849,.628)


def tourtel(b,p,d,c):
    green,navy,yellow,coal=d.art['colors']
    if p=='pod':
        b.clear(green)
        b.path([(0,0),(.322,0),(.246,.943),(0,1)],navy)
        b.path([(.334,.017),(.363,.017),(.27,.991),(.24,.991)],yellow)
        text(b,'TOURTEL',.658,.567,.557,.401,IVORY,'serif')
        b.rect(0,.922,1,1,coal)
    elif p=='deck':
        b.clear(green)
        b.path([(0,.124),(.248,0),(.341,1),(0,1)],navy)
        b.path([(.248,0),(.267,0),(.372,1),(.341,1)],yellow)
    elif p=='cover':
        b.clear(green)
        b.path([(.245,.061),(.765,0),(.946,.361),(1,.557),(.474,.519)],navy)
        b.path([(.829,0),(.877,0),(1,.277),(1,.397)],yellow)
        text(b,'GAULOISES',.682,.302,.444,.128,IVORY,'serif')
        text(b,'BLONDES',.704,.437,.384,.098,yellow,'serif')
        box(b,'ZANUSSI',.627,.645,.371,.156,yellow,coal,'narrow')
        elf(b,.354,.758,.133,.091,IVORY)
        ford(b,.839,.703,.087,.07)
    elif p in ('sill','tub'):
        b.clear(green)
        if p=='sill':
            b.path([(0,0),(.072,.037),(.335,1),(0,1)],coal)
            stack(b,.502,.614,.652,.414,IVORY)
            text(b,'RIZLA+',.4,.267,.301,.083,IVORY,'fast')
        else:
            b.path([(.093,0),(.974,.226),(1,1),(.341,1)],navy)
            b.path([(.088,0),(.136,0),(.379,1),(.34,1)],yellow)
            elf(b,.711,.458,.107,.116,IVORY)
    elif p=='cockpit':
        b.clear(green)
        text(b,'P A C A',.621,.389,.262,.074,IVORY)
    elif p=='nose':
        b.clear(navy)
        b.path([(0,0),(1,0),(.978,.469),(.706,.731),(.493,.842),(.203,.754),(0,.478)],green)
        b.rect(0,.153,1,.197,yellow)
        elf(b,.499,.373,.497,.072,IVORY)
        text(b,'RIZLA+',.488,.549,.521,.048,IVORY,'fast')
        ford(b,.506,.742,.353,.054)
    elif p=='frontEnd':
        b.clear(green)
        elf(b,.416,.641,.342,.137,IVORY)
    elif p in ('frontWing','frontFlap'):
        b.clear(navy)
        if p=='frontWing':
            b.rect(.015,.634,.998,.942,IVORY)
        else:
            text(b,'GAULOISES',.476,.511,.713,.321,IVORY,'serif')
        return True
    elif p=='rearEnd':
        b.clear(IVORY)
        box(b,'P A C A',.489,.073,.93,.133,navy,IVORY)
        number(b,d.number,.46,.566,.686,.387,navy,'narrow')
    elif p in ('flap','flapRear'):
        b.clear(IVORY)
        text(b,'TOURTEL',.496,.521,.837,.681,green,'serif')


def study95(b,p,d,c):
    # No se atribuye al LH95 ninguna parte de la decoración del DAMS GD-01.
    primer,alloy,grey,shade=d.art['colors']
    if p in ('nose','tub','cockpit','deck','cover','pod','sill'):
        b.clear(primer)
    elif p in ('flap','flapRear','frontFlap','rearEnd','frontEnd'):
        b.clear(grey)
        return True
    elif p in ('frontWing','rearWing','rearLogo'):
        b.clear(shade)
    if p=='pod':
        b.rect(0,.925,1,1,shade)
        for x in (.241,.363,.586,.729,.88):
            hardware(b,x,.859,.009,.023,alloy,shade)
    elif p=='nose':
        for y in (.16,.473,.738):
            for x in (.199,.801):
                hardware(b,x,y,.037,.008,alloy,shade)
