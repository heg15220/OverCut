"""Race and presentation configurations of the turbo cars, 1986.

The Ford and Hart Lolas, two Arrows, Minardis and Tyrrell only share
branding where it actually continued across the chassis change.
"""
from paint.classic.craft import text, stripe, field, hardware
from paint.classic.marks import (Patch, IVORY, INK, RED, BLUE, number, ford, flag,
                                 agip, gy, fiat, ferrari_shield, dancer, barclay,
                                 honda, canon, mobil, west, minardi_badge)
from paint.classic.partners import (elf, pirelli, arrows_badge, usfg, shell, tag,
                                    bioptron, longines)
from paint.heritage.marks import inscribe, panel, bmw


def draw(b,part,d,c,labels,alternate):
    return panel(b,part,d,c,labels,alternate,graphics)


def rose(b,x,y,w,h):
    p=Patch(b,x,y,w,h)
    p.path([(.17,1),(.26,.742),(.467,.542),(.53,.438)],'#104526',.032)
    p.path([(.281,.724),(.115,.705),(.024,.545),(.163,.528),(.31,.622)],'#126432')
    p.path([(.383,.643),(.454,.793),(.626,.734),(.664,.614),(.519,.573)],'#125F32')
    p.path([(.279,.68),(.114,.591)],IVORY,.008)
    p.path([(.382,.657),(.602,.656)],IVORY,.008)
    for x1,y1,r in ((.42,.27,.15),(.627,.153,.144),(.805,.217,.132),(.509,.377,.142),
                    (.745,.415,.165),(.621,.292,.144),(.629,.28,.078)):
        p.oval(x1,y1,r,r*.801,'#781629')
        p.oval(x1+.006,y1+.004,r*.818,r*.627,'#D21C28')
        p.oval(x1-.027,y1-.025,r*.219,r*.177,'#F77469')


def graphics(b,p,d,c,l):
    base,second,accent,coal=d.art['colors']
    team,k,n=d.team,d.id,d.number
    if team=='ags':
        if p=='nose':
            rose(b,.5,.317,.751,.209)
            number(b,n,.497,.642,.596,.219,accent,'narrow')
            inscribe(b,'EL CHARRO',.502,.848,.728,.049)
            hardware(b,.5,.925,.058,.013)
        elif p=='pod':
            number(b,n,.807,.454,.198,.433,accent,'narrow')
            rose(b,.369,.482,.343,.654)
            flag(b,.412,.791,.507,.103,('#167950',IVORY,RED),False)
        elif p=='cover':
            text(b,'CHARRO',.678,.311,.394,.174,RED,'serif')
        elif p=='tub':
            rose(b,.351,.37,.229,.442)
            inscribe(b,'EL CHARRO',.639,.483,.277,.135)
        elif p in ('flap','flapRear'):
            b.clear(coal)
            text(b,'CHARRO',.5,.485,.703,.807,IVORY,'serif')
            b.rect(0,.92,1,1,second)
        elif p=='rearEnd':
            b.clear(base)
            inscribe(b,'EL CHARRO',.51,.381,.697,.197)
            pirelli(b,.51,.735,.617,.157,RED)
        else:
            return False
    elif team=='arrows':
        later=k.endswith('a9')
        if p in ('pod','deck'):
            if later:
                stripe(b,[(0,.162),(.566,.247),(.811,.232),(1,.122)],.077,second)
                if p=='pod':
                    usfg(b,.531,.606,.578,.398,second)
            else:
                border=[(0,.207),(.697,.184),(.882,.304),(.949,.599),(.824,.847),(0,.842)]
                b.path(border,second)
                b.path([(.0,.249),(.686,.225),(.838,.308),(.893,.551),(.788,.802),(0,.802)],base)
                if p=='pod':
                    b.rect(.118,.327,.789,.739,'#24324A')
                    text(b,'DeLonghi',.462,.537,.627,.323,IVORY,'black')
        elif p=='nose':
            b.path([(0,.057),(1,.057),(1,.319),(.748,.231),(.5,.205),(.234,.217),(0,.303)],second)
            barclay(b,.499,.342,.678,.116)
            bmw(b,.5,.517,.243,.052)
            if later:
                usfg(b,.5,.65,.567,.079,second,False)
            else:
                number(b,n,.5,.66,.381,.113,second,'narrow')
            for j,col in enumerate((RED,IVORY,accent)):
                b.rect(0,.751+j*.009,1,.756+j*.009,col)
            arrows_badge(b,.501,.82,.262,.064)
            text(b,'CAMOZZI',.499,.913,.58,.041,INK,'black')
        elif p=='tub':
            stripe(b,[(0,.336),(.449,.291),(.81,.324),(1,.691)],.079 if later else .036,second)
            number(b,n,.234,.629,.173,.428,INK,'narrow')
            text(b,'BARCLAY',.572,.575,.306,.122,INK,'serif')
        elif p=='cover':
            stripe(b,[(0,.501),(.548,.451),(1,.218)],.085,second)
            text(b,'BARCLAY',.705,.188,.289,.106,INK,'serif')
        elif p=='frontWing':
            text(b,'CAMOZZI',.515,.428,.787,.366,INK,'black')
            b.rect(0,.853,1,.891,second)
        elif p in ('flap','flapRear'):
            if later:
                usfg(b,.5,.504,.667,.711,second)
            else:
                text(b,'BARCLAY',.5,.512,.733,.69,INK,'serif')
        elif p=='rearEnd':
            b.path([(0,.271),(.329,.017),(.696,.017),(0,.583)],second)
            number(b,n,.639,.396,.576,.478,INK,'narrow')
            gy(b,.482,.832,.629,.128,INK)
        else:
            return False
    elif team=='brabham':
        low=k.endswith('55')
        if p=='nose':
            # BT55 has a broad white spear, ending at the single lower tip.
            u=.027 if low else .205
            b.path([(u,0),(1-u,0),(.647,.805),(.5,1),(.353,.805)],second)
            number(b,n,.497,.454,.447,.156,base,'narrow')
            bmw(b,.5,.74,.22,.059)
            if not low:
                text(b,'olivetti',.501,.251,.468,.055,base,'black')
        elif p in ('pod','deck'):
            if low:
                b.clear(base)
                b.rect(0,.142,1,.828,second)
                if p=='pod':
                    text(b,'olivetti',.537,.467,.622,.416,base,'black')
            else:
                b.path([(0,0),(.754,0),(.91,.728),(1,1),(0,1)],second)
                if p=='pod':
                    text(b,'olivetti',.486,.46,.644,.409,base,'black')
        elif p in ('tub','cover'):
            b.rect(0,.63,1,.728,second)
            if p=='tub':
                text(b,'EMPORIO ARMANI',.424,.42,.313,.117,second,'regular')
            else:
                text(b,'BMW',.683,.31,.203,.098,second,'bold')
        elif p=='rearEnd':
            number(b,n,.496,.406,.529,.495,second,'narrow')
            pirelli(b,.51,.82,.723,.166,second)
        elif p=='frontWing':
            b.rect(.14,.211,.867,.727,second)
            pirelli(b,.5,.465,.642,.402,base)
        elif p in ('flap','flapRear'):
            text(b,'olivetti',.5,.499,.619,.718,IVORY,'black')
        else:
            return False
    elif team=='ferrari':
        if p in ('frontWing','frontEnd'):
            if p=='frontWing':
                agip(b,.501,.57,.423,.534)
        elif p=='nose':
            ferrari_shield(b,.498,.297,.213,.066)
            number(b,n,.499,.55,.568,.149,IVORY,'fast')
            fiat(b,.501,.715,.539,.058)
            gy(b,.505,.844,.652,.047,IVORY)
        elif p=='pod':
            agip(b,.7,.603,.311,.427)
            gy(b,.34,.599,.25,.13,IVORY)
            text(b,'CHAMPION',.321,.787,.172,.074,IVORY,'narrow')
        elif p=='cover':
            fiat(b,.619,.354,.232,.122)
        elif p=='tub':
            ferrari_shield(b,.156,.53,.134,.357)
            longines(b,.735,.417,.218,.106)
        elif p=='rearEnd':
            number(b,n,.677,.229,.249,.263,IVORY,'narrow')
            agip(b,.291,.212,.349,.23)
            longines(b,.293,.421,.343,.112)
            gy(b,.499,.809,.687,.12,IVORY)
        else:
            return False
    elif team=='ligier':
        if p=='nose':
            b.path([(.133,0),(.877,0),(.661,.696),(.522,.936),(.334,.682)],second)
            number(b,n,.502,.536,.374,.101,base,'black')
            inscribe(b,'LOTO',.5,.342,.598,.068)
            elf(b,.505,.703,.376,.049,base)
        elif p in ('pod','deck'):
            b.path([(0,0),(.674,0),(.371,.632),(0,.981)],accent)
            for i in range(8):
                x=.74-.053*i
                b.path([(x-.24,1),(x-.234,1),(x+.006,0),(x,0)],second)
            if p=='pod':
                dancer(b,.767,.488,.144,.51)
                text(b,'GITANES',.413,.569,.457,.323,second,'black',edge=base,line=6)
        elif p=='tub':
            inscribe(b,'LOTO',.683,.287,.335,.245)
            for i in range(5):
                x=.23+i*.052
                b.path([(x,.111),(x+.031,.111),(x+.067,.561),(x+.031,.561)],second)
            text(b,'RENAULT',.164,.732,.233,.094,second)
        elif p=='cover':
            b.path([(.0,0),(.638,0),(.342,.51),(0,.676)],accent)
            text(b,'RENAULT',.702,.294,.237,.1,IVORY,'bold')
        elif p=='frontWing':
            text(b,'RICARD',.505,.617,.711,.337,'#FFD446','black')
        elif p in ('flap','flapRear'):
            inscribe(b,'LOTO',.5,.494,.704,.741)
        else:
            return False
    elif team=='lola':
        later=k.endswith('thl2')
        if p=='nose':
            y=.545 if later else .358
            b.path([(0,0),(1,0),(.873,y-.082),(.5,y),(.127,y-.082)],second)
            b.path([(0,0),(1,0),(.851,y-.121),(.5,y-.029),(.149,y-.121)],accent)
            if later:
                ford(b,.5,.341,.447,.06)
            else:
                text(b,'HART',.5,.214,.359,.059,second,'fast')
            number(b,n,.5,.692,.598,.165,second,'bold')
            text(b,'Beatrice',.5,.854,.578,.048,second,'round')
        elif p in ('pod','deck'):
            if later:
                b.rect(0,.711,1,.971,second)
                b.rect(0,.748,1,.903,accent)
            if p=='pod':
                text(b,l['side'],.524,.438,.741,.298,IVORY,'black')
        elif p in ('cover','tub'):
            field(b,[(0,.478),(.61,.297),(1,.325)],accent,True)
            stripe(b,[(0,.478),(.61,.297),(1,.325)],.042,second)
            if p=='tub':
                text(b,'Beatrice',.419,.646,.516,.189,second,'round')
            elif later:
                ford(b,.717,.216,.188,.131)
        elif p=='rearEnd':
            gy(b,.449,.231,.687,.094,second)
            number(b,n,.482,.614,.551,.388,second)
        elif p in ('flap','flapRear'):
            if later:
                for x in (.249,.751):
                    ford(b,x,.513,.27,.651)
            else:
                text(b,'Beatrice',.5,.475,.735,.578,second,'round')
        else:
            return False
    else:
        return teams(b,p,d,c,l)
    return True


def teams(b,p,d,c,l):
    base,second,accent,coal=d.art['colors']
    team,k,n=d.team,d.id,d.number
    if team=='mclaren':
        if p=='nose':
            b.path([(0,0),(1,0),(1,.57),(.5,.283),(0,.57)],second)
            text(b,'McLaren',.5,.446,.519,.052,INK,'bold')
            number(b,n,.5,.631,.394,.156,INK,'narrow')
            shell(b,.5,.794,.28,.078)
            text(b,'Shell',.5,.877,.37,.042,INK,'black')
        elif p in ('tub','cockpit'):
            b.clear(second)
            cut=.793 if p=='tub' else .172
            b.path([(cut,0),(1,0),(1,1),(cut-.239,1)],base)
            if p=='cockpit':
                text(b,'Marlboro',.612,.404,.49,.263,INK,'serif')
            else:
                tag(b,.161,.445,.11,.136)
                text(b,'TAG',.161,.57,.084,.061,IVORY)
        elif p in ('pod','deck'):
            b.path([(0,0),(.244,0),(.092,1),(0,1)],second)
            if p=='pod':
                text(b,'Marlboro',.593,.355,.603,.274,INK,'serif')
                for i in range(7):
                    x=.259+.048*i
                    b.path([(x,.632),(x+.019,.632),(x+.068,.943),(x+.047,.943)],accent)
                shell(b,.783,.704,.117,.18)
        elif p=='cover':
            b.clear(second)
            b.path([(.253,0),(1,0),(1,1),(.78,1)],base)
            text(b,'Marlboro',.727,.293,.303,.145,INK,'serif')
            tag(b,.283,.292,.137,.107)
        elif p=='frontWing':
            gy(b,.456,.581,.664,.252,INK)
        elif p=='rearEnd':
            b.clear(second)
            number(b,n,.484,.443,.59,.483,IVORY,'narrow')
            gy(b,.517,.792,.636,.112,IVORY)
        elif p in ('flap','flapRear'):
            b.rect(0,.808,1,1,second)
            text(b,'Marlboro',.5,.456,.762,.579,INK,'serif')
        else:
            return False
    elif team=='minardi':
        early=k.endswith('185b')
        if p=='nose':
            minardi_badge(b,.498,.267,.233,.061)
            number(b,n,.5,.535,.565,.16,second,'narrow')
            inscribe(b,'SIMOD',.497,.723,.679,.092,second)
            pirelli(b,.504,.838,.489,.048,second)
        elif p=='pod':
            if not early:
                b.path([(.219,0),(1,0),(1,.912),(.749,.766)],second)
            inscribe(b,'SIMOD',.64,.369,.436,.33,base)
            if early:
                number(b,n,.234,.511,.24,.446,base,'narrow')
                bioptron(b,.647,.753,.357,.167)
            else:
                text(b,'Resta',.296,.687,.264,.141,second,'serif')
        elif p in ('cover','tub'):
            field(b,[(0,.735),(.724,.546),(1,.749)],second)
            if p=='cover':
                text(b,'M I N A R D I',.661,.246,.339,.097,IVORY)
            else:
                text(b,'MINARDI',.167,.316,.211,.125,IVORY)
                text(b,'Motori Moderni',.184,.809,.224,.102,base,'fast')
        elif p=='frontWing':
            b.rect(0,.117 if early else .345,1,.915,second)
            inscribe(b,'SIMOD',.497,.507 if early else .641,.768,.428 if early else .331,base)
        elif p=='rearEnd':
            b.clear(base)
            number(b,n,.546,.54,.567,.414,second,'narrow')
            pirelli(b,.535,.198,.539,.091,second)
        elif p in ('flap','flapRear'):
            b.clear(second)
            text(b,l['rear'],.5,.49,.753,.689,base,'elegant')
        else:
            return False
    elif team=='osella':
        late=k.endswith('1h')
        middle=k.endswith('1g')
        if p=='nose':
            if late:
                b.rect(.425,0,.575,.503,second)
            number(b,n,.504,.597,.512,.167,second,'fast')
            b.rect(.259,.731,.741,.834,second)
            inscribe(b,'mase',.5,.783,.459,.093)
            pirelli(b,.51,.872,.515,.035,second)
        elif p=='tub':
            if late:
                stripe(b,[(0,.142),(.515,.222),(1,.401)],.041,second)
                b.rect(.15,.209,.458,.68,second)
                b.rect(.158,.24,.45,.644,base)
                text(b,'LANDIS & GYR',.306,.448,.271,.134,second,'narrow')
            else:
                field(b,[(0,.363),(.443,.248),(.851,.159),(1,.071)],second,True)
                number(b,n,.185,.536,.157,.266,second,'fast')
                text(b,'BOCCHINO',.791,.672,.237,.108,second,'condensed')
        elif p=='cockpit':
            b.clear(second)
            text(b,'JOFA' if middle else l['cockpit'],.401,.397,.38,.182,base,'bold')
        elif p=='pod':
            if late:
                b.rect(.148,.144,.86,.682,second)
                b.rect(.156,.17,.852,.65,base)
                text(b,l['side'],.506,.408,.604,.269,second,'narrow')
                pirelli(b,.694,.812,.35,.095,second)
            else:
                inscribe(b,'mase',.56,.547,.74 if middle else .629,.593 if middle else .465)
                if middle:
                    b.rect(.559,.054,.821,.192,IVORY)
                    text(b,'SCAVINI',.69,.122,.221,.106,INK,'narrow')
        elif p=='frontWing':
            b.clear(coal)
            pirelli(b,.583,.433,.562,.212,IVORY)
        elif p=='rearEnd':
            b.clear(base if late else second)
            ink=second if late else INK
            pirelli(b,.479,.178,.645,.137,ink)
            number(b,n,.462,.621,.512,.38,ink,'narrow')
        else:
            return False
    elif team=='tyrrell':
        if p=='nose':
            number(b,n,.502,.521,.414,.167,INK,'narrow')
            text(b,'Data General',.497,.307,.694,.071,INK,'serif')
            text(b,'RENAULT',.5,.78,.599,.043,INK)
            b.rect(0,.87,1,.89,accent)
            b.rect(0,.896,1,1,second)
        elif p=='pod':
            b.rect(0,.816,1,1,second)
            b.rect(0,.783,1,.802,accent)
            b.rect(.245,.211,.413,.832,second)
            text(b,'UNIPART',.669,.442,.424,.218,INK,'black')
        elif p=='tub':
            text(b,'Data General',.193,.365,.317,.169,INK,'serif')
            b.rect(0,.847,1,.873,accent)
        elif p=='cover':
            text(b,'RENAULT',.705,.297,.269,.121,INK)
        elif p=='rearEnd':
            text(b,'UNIPART',.519,.174,.746,.149,IVORY,'black')
            number(b,n,.311,.614,.565,.508,IVORY,'narrow')
        elif p=='frontWing':
            gy(b,.588,.546,.667,.278,IVORY)
        else:
            return False
    elif team=='williams':
        if p=='nose':
            b.clear(second)
            b.path([(0,0),(1,0),(.877,.312),(.5,.463),(.123,.312)],accent)
            honda(b,.502,.157,.266,.055,INK)
            text(b,'HONDA',.498,.231,.481,.031,INK)
            b.rect(.216,.31,.784,.391,IVORY)
            mobil(b,.5,.352,.516,.069)
            b.rect(0,.433,1,.447,IVORY)
            gy(b,.502,.542,.619,.045,IVORY)
            number(b,n,.5,.757,.582,.201,'#E12924','narrow',base,6)
        elif p in ('pod','deck'):
            b.rect(0,.691,1,1,second)
            b.rect(0,.714,1,.738,accent)
            if p=='pod':
                canon(b,.547,.374,.646,.367)
                text(b,'HONDA',.481,.849,.398,.141,IVORY)
        elif p=='tub':
            b.clear(second)
            field(b,[(0,.311),(.461,.295),(1,.349)],accent,True)
            text(b,'HONDA',.18,.493,.264,.141,IVORY)
            gy(b,.162,.74,.217,.06,IVORY)
        elif p=='cover':
            b.clear(accent)
            honda(b,.696,.169,.103,.119,INK)
            text(b,'HONDA',.695,.32,.261,.079,INK)
        elif p=='frontWing':
            b.rect(.152,.136,.888,.725,base)
            canon(b,.52,.426,.633,.411)
        elif p in ('flap','flapRear'):
            canon(b,.5,.49,.752,.71)
        elif p=='rearEnd':
            b.rect(0,0,1,.281,accent)
            text(b,'HONDA',.49,.14,.622,.12,INK)
            number(b,n,.484,.578,.529,.485,RED,'narrow')
            gy(b,.489,.891,.61,.103,second)
        else:
            return False
    elif team=='zakspeed':
        if p=='nose':
            b.path([(.079,0),(.921,0),(.612,.474),(.385,.474)],second)
            west(b,.5,.289,.54,.087)
            number(b,n,.5,.635,.539,.178,second,'narrow')
            gy(b,.5,.826,.717,.038,second)
        elif p in ('pod','deck','tub','cover'):
            split=[(0,.696),(.799,.812),(1,.329)]
            field(b,split,second,True)
            stripe(b,split,.047,accent)
            stripe(b,split,.017,second,.049)
            if p=='pod':
                west(b,.512,.444,.552,.32)
            elif p=='cover':
                west(b,.682,.292,.305,.149)
            elif p=='tub':
                west(b,.147,.372,.216,.155)
        elif p in ('flap','flapRear'):
            west(b,.5,.479,.632,.73)
        elif p=='frontWing':
            text(b,'ZAKSPEED',.51,.525,.721,.277,second,'fast')
        elif p=='rearEnd':
            b.rect(0,.361,1,1,base)
            number(b,n,.46,.668,.53,.398,second,'narrow')
            west(b,.52,.162,.713,.238)
        else:
            return False
    else:
        return False
    return True
