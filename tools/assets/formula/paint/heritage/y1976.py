"""One representative specification per chassis, 1976. See research/heritage."""
from paint.classic.craft import stripe, field, text, hardware
from paint.classic.marks import (Patch, IVORY, INK, RED, BLUE, number, ford, flag,
                                 agip, gy, fiat, ferrari_shield, dancer, star)
from paint.classic.partners import elf, lotus_disc
from paint.heritage.marks import inscribe, panel, valvoline


def draw(b,part,d,c,labels,alternate):
    return panel(b,part,d,c,labels,alternate,graphics)


def stars_and_bars(b,x,y,w,h):
    p=Patch(b,x,y,w,h)
    p.rect(0,0,1,1,IVORY)
    for i in range(7):
        p.rect(0,2*i/13,1,(2*i+1)/13,'#B0212C')
    p.rect(0,0,.417,7/13,BLUE)
    for j in range(5):
        for i in range(6-j%2):
            p.oval(.036+.068*i+.033*(j%2),.061+.101*j,.011,.021,IVORY)


def chevron(b,x,y,w,h):
    p=Patch(b,x,y,w,h)
    p.rect(0,0,1,1,BLUE)
    for t,c in ((.172,IVORY),(.108,RED)):
        for y1 in (0,1):
            coords=[(0,y1),(1,1-y1)]
            p.path(coords,c,t)
    for t,c in ((.173,IVORY),(.098,RED)):
        p.rect(0,.5-t,1,.5+t,c)
        p.rect(.5-t*.605,0,.5+t*.605,1,c)


def martini(b,x,y,w,h):
    for i,col in enumerate((INK,'#70B9DF',INK,'#80CBF2','#1D2739',RED,
                            '#1D2739','#80CBF2',INK,'#70B9DF',INK)):
        b.rect(x-w/2,y-h/2+h*i/11,x+w/2,y-h/2+h*(i+1)/11,col)


def gold_pin(b,part,c):
    for t in (.05,.088):
        if part=='nose':
            v=.12 if t<.08 else .153
            for sign in (-1,1):
                b.path([(.5+sign*dx,dy) for dx,dy in
                        [(.48-t,.0),(.423-t,.32),(.264+v*.45-t,.67),(.442-t,.92)]],c,.004)
            b.path([(.058+t,.92),(.942-t,.92)],c,.005)
        else:
            b.rect(.008,t,.992,t+.011,c)
            b.rect(.008,1-t,.992,1-t+.011,c)


def graphics(b,p,d,c,l):
    base,second,accent,coal=d.art['colors']
    team,k,n=d.team,d.id,d.number
    if team=='boro':
        if p=='nose':
            inscribe(b,'HB',.5,.315,.628,.146)
            number(b,n,.5,.707,.568,.185,INK,'black')
        elif p=='pod':
            inscribe(b,'HB',.731,.54,.231,.425)
        elif p=='tub':
            inscribe(b,'HB',.351,.395,.05,.22)
            text(b,'ALARMSYSTEMEN',.17,.392,.261,.177,INK,'narrow')
        elif p=='cockpit':
            inscribe(b,'HB',.812,.355,.079,.186)
            text(b,'ALARMSYSTEMEN',.412,.363,.637,.179,INK,'narrow')
        elif p in ('cover','frontWing','rearEnd'):
            inscribe(b,'HB',.5,.51,.223,.43)
        else:
            return False
    elif team=='brabham' and k.endswith('bt44b'):
        if p in ('pod','tub','deck'):
            stripe(b,[(0,.785),(.493,.844),(.896,.821),(1,.726)],.046,second)
            stripe(b,[(0,.845),(.489,.901),(.899,.882),(1,.781)],.012,second)
            if p=='pod':
                number(b,n,.227,.526,.242,.4,INK)
                text(b,'RAM RACING',.612,.509,.311,.117,second,'fast')
                star(b,.775,.284,.085,.134,7,accent)
            if p=='tub':
                inscribe(b,'TISSOT',.57,.373,.37,.198,second)
        elif p=='nose':
            for t in (.049,.091):
                b.path([(t,.0),(t+.041,.728),(.5,.925),(.959-t,.728),(1-t,.0)],second,.006)
            text(b,'RAM',.5,.334,.36,.069,second,'fast')
            number(b,n,.5,.661,.445,.143,INK)
        elif p=='cover':
            text(b,'TISSOT',.713,.438,.23,.112,second)
        else:
            return False
    elif team=='brabham':
        if p in ('pod','tub','deck','cover','frontEnd','rearEnd'):
            martini(b,.5,.731,1,.18 if p=='pod' else .145)
            if p=='pod':
                # Leave room between the exhaust bank and the right/left vents.
                text(b,'Alfa Romeo',.356,.417,.352,.223,IVORY,'elegant')
                inscribe(b,'MARTINI',.844,.419,.142,.206)
            elif p=='tub':
                inscribe(b,'MARTINI',.198,.402,.262,.315)
            elif p=='rearEnd':
                number(b,n,.449,.324,.497,.373,IVORY)
        elif p=='nose':
            for sign in (-1,1):
                for i,col in enumerate((coal,accent,coal,accent,coal,RED,coal)):
                    offset=.035*i
                    b.path([(.5+sign*x,y) for x,y in
                            [(.466-offset,.0),(.487-offset,.524),(.482-offset,.827),
                             (.356-offset,.922-offset*.8),(.499-.322-offset*.6,.927-offset*.85)]],col,.015)
            number(b,n,.5,.54,.403,.108,IVORY,'fast')
            inscribe(b,'MARTINI',.5,.70,.463,.09)
            text(b,'RACING',.5,.766,.41,.031,IVORY,'black')
        elif p in ('flap','flapRear','rearWing'):
            for j,col in enumerate((INK,accent,INK,accent,INK,RED,INK,accent,INK,accent,INK)):
                b.rect(.374+j*.023,0,.397+j*.023,1,col)
            if p!='rearWing':
                for x in (.2,.8):
                    inscribe(b,'MARTINI',x,.51,.242,.674)
        else:
            return False
    elif team=='brm':
        if p in ('pod','tub'):
            field(b,[(0,.094),(.351,.206),(.794,.539),(1,.757)],second)
            if p=='pod':
                b.rect(.163,.138,.42,.811,base)
                number(b,n,.293,.48,.21,.509,INK,'narrow')
            else:
                text(b,'BRM',.35,.124,.293,.105,INK,'fast')
        elif p=='nose':
            field(b,[(0,.249),(.5,.632),(1,.249)],second)
            b.rect(.212,.513,.788,.746,base)
            number(b,n,.5,.624,.471,.152,INK,'narrow')
        elif p in ('frontWing','rearEnd'):
            gy(b,.634 if p=='frontWing' else .49,.5,.481 if p=='frontWing' else .704,.146,IVORY)
        elif p=='cover':
            b.clear(accent)
        else:
            return False
    elif team=='ensign':
        earlier=k.endswith('174')
        if p=='nose':
            if earlier:
                text(b,'NORRIS',.5,.305,.613,.061)
            else:
                valvoline(b,.5,.348,.309,.096)
                inscribe(b,'Valvoline',.5,.441,.535,.044,IVORY)
            number(b,n,.5,.682,.49,.145,IVORY)
            gy(b,.5,.846,.665,.038,IVORY)
        elif p=='pod':
            if earlier:
                inscribe(b,l['side'],.536,.548,.702,.174)
            else:
                number(b,n,.211,.502,.221,.481,IVORY)
                text(b,'Valvoline',.441,.527,.212,.142,IVORY,'fast')
                valvoline(b,.85,.427,.088,.148)
        elif p=='tub':
            inscribe(b,l['cover'] if earlier else l['side'],.19,.413,.303,.163,IVORY)
        elif p=='cover' and earlier:
            number(b,n,.67,.567,.235,.256,IVORY)
            gy(b,.687,.367,.212,.059,IVORY)
        else:
            return False
    elif team=='ferrari':
        if p=='nose':
            b.path([(.153,.0),(.847,.0),(.5,.51)],second)
            for x,col in ((.42,'#0E783E'),(.5,second),(.58,RED)):
                b.path([(x,.061),(.5,.453)],col,.009)
            ferrari_shield(b,.5,.367,.179,.059)
            b.path([(.076,.624),(.924,.624),(.731,.909),(.269,.909)],second)
            number(b,n,.5,.736,.334,.168,INK,'narrow')
        elif p=='tub':
            field(b,[(0,.376),(.368,.364),(.781,.18),(1,.025)],second,True)
            ferrari_shield(b,.139,.569,.134,.34)
            b.rect(.567,.441,.732,.588,'#21528A')
            text(b,'Goodyear',.65,.513,.15,.082,second,'fast')
        elif p=='cockpit':
            text(b,'Niki Lauda',.435,.511,.428,.154,second,'elegant')
            flag(b,.135,.511,.095,.095,(RED,IVORY,RED),False)
        elif p=='cover':
            b.clear(second)
            number(b,n,.752,.522,.172,.389,INK,'narrow')
            flag(b,.505,.866,1,.103,('#11844B',second,RED),False)
        elif p=='frontWing':
            agip(b,.603,.497,.365,.552)
        elif p=='pod':
            # The forward 19% of this panel is occupied by the intake.
            field(b,[(0,.203),(.339,.349),(.772,.625),(.831,.69)],second)
            b.rect(.164,.201,.435,.346,second)
            gy(b,.301,.277,.244,.082,INK)
            agip(b,.29,.527,.212,.23)
            fiat(b,.513,.698,.152,.145)
            text(b,'CHAMPION',.214,.739,.166,.074,INK,'black')
            b.rect(.143,.792,.46,.839,RED)
            b.rect(.583,.821,.755,.882,BLUE)
            text(b,'FERODO',.668,.852,.147,.05,IVORY,'bold')
            b.rect(0,.941,1,1,RED)
        elif p=='deck':
            b.path([(.006,.68),(.324,.881),(.783,.965),(.637,1),(.198,.99),(.006,.931)],second)
            agip(b,.384,.677,.171,.245)
            flag(b,.431,.877,.37,.051,('#11844B',second,RED),False)
        elif p=='rearEnd':
            b.clear(base)
            gy(b,.51,.404,.758,.179,IVORY)
        elif p in ('flap','flapRear'):
            b.clear(base)
            flag(b,.5,.784,1,.16,('#11844B',second,RED),False)
            gy(b,.5,.369,.639,.394,IVORY)
        else:
            return False
    elif team=='fittipaldi':
        high=k.endswith('03')
        if p in ('pod','tub','cover','deck'):
            if p=='cover':
                if high:
                    b.oval(.664,.614,.123,.198,IVORY)
                    number(b,n,.664,.61,.189,.246,INK,'narrow')
                x=.719 if high else .665
                y=.333 if high else .489
                b.rect(x-.107,y-.064,x+.107,y+.064,'#176241')
                b.path([(x-.091,y),(x,y-.054),(x+.091,y),(x,y+.054)],'#FFD125')
                b.oval(x,y,.031,.038,BLUE)
                if not high:
                    # Silver cowl, vertical mark above the driver's shoulders.
                    text(b,'Copersucar',.668,.675,.314,.087,'#124D32','round')
                    stripe(b,[(0,.413),(.234,.505),(.501,.818)],.056,'#126738')
            elif p=='pod' and not high:
                number(b,n,.527,.545,.196,.39,'#203778')
                stripe(b,[(0,.065),(.456,.123),(.784,.211),(1,.42)],.051,'#126248')
                stripe(b,[(0,.129),(.456,.187),(.784,.275),(1,.484)],.035,'#EDB729')
                stripe(b,[(0,.18),(.456,.238),(.784,.326),(1,.535)],.032,'#D86B2E')
            else:
                pts=[(0,.049),(.257,.182),(.703,.32),(1,.611)]
                for i,col in enumerate(('#183375','#177E43','#F1C432','#E57529')):
                    stripe(b,pts,.095,col,.093*i)
                if p in ('tub','pod'):
                    if p=='pod':
                        b.rect(.21,.226,.752,.456,second)
                        text(b,'Copersucar',.479,.341,.477,.152,IVORY,'round')
                    else:
                        b.rect(.025,.176,.327,.375,second)
                        text(b,'Copersucar',.177,.272,.281,.137,IVORY,'round')
        elif p=='nose':
            for i,col in enumerate((BLUE,'#168A4B','#F0C52F','#F47930')):
                b.path([(.012+.075*i,.022),(.097+.075*i,.241),(.117+.096*i,.435),(.476+.075*i,.487)],col,.021)
            number(b,n,.5,.673,.449,.139,BLUE)
            text(b,'Copersucar',.5,.772,.626,.033,second,'round')
        else:
            return False
    elif team=='hesketh':
        if p=='nose':
            b.clear(second)
            text(b,'PENTHOUSE',.5,.565,.824,.073,accent,'serif',edge=IVORY)
            number(b,n,.5,.377,.495,.133,accent,'black',IVORY)
            for x in (.269,.731):
                b.rect(x-.146,.793,x+.146,.868,'#F9D52C')
                text(b,'RIZLA+',x,.832,.25,.053,INK,'fast')
        elif p=='tub':
            b.clear(second)
            text(b,'Penthouse',.161,.443,.261,.146,IVORY,'serif')
        elif p=='pod':
            number(b,n,.536,.507,.315,.438,accent,'fast')
            b.rect(0,.908,1,.944,'#F7D02A')
        elif p in ('cover','rearEnd'):
            b.clear(base)
        else:
            return False
    elif team in ('maki','kojima'):
        fuji=team=='maki'
        if p=='nose':
            if fuji:
                b.rect(.135,.429,.865,.747,IVORY)
            number(b,n,.499,.581 if fuji else .704,.578,.198,INK if fuji else IVORY,'narrow')
            text(b,l['nose'],.5,.781 if fuji else .852,.397,.036,IVORY,'fast')
        elif p=='pod':
            if fuji:
                b.path([(.167,0),(.46,0),(.42,1),(.26,1)],second)
                b.rect(.429,.091,.683,.83,IVORY)
            number(b,n,.555,.471,.208,.529,INK if fuji else IVORY,'narrow')
            text(b,l['side'],.835,.426,.21,.13,IVORY,'fast')
            if not fuji:
                b.rect(.113,.276,.259,.652,accent)
                b.path([(.119,.312),(.233,.616),(.247,.615)],IVORY,.041)
        elif p=='frontWing':
            if fuji:
                text(b,'FUJITA',.624,.577,.521,.209,IVORY,'fast')
        elif p=='rearEnd' and not fuji:
            text(b,'DUNLOP',.41,.295,.595,.151,'#F4BC27','fast')
        else:
            return False
    else:
        return teams(b,p,d,c,l)
    return True


def teams(b,p,d,c,l):
    base,second,accent,coal=d.art['colors']
    team,k,n=d.team,d.id,d.number
    if team=='ligier':
        if p=='cover':
            b.clear(second)
            for u in (.033,.069):
                b.path([(.074,.86),(.053+u,.394),(.319,.144+u),(.647,.012+u),(.982,.033+u)],base,.013)
            dancer(b,.584,.502,.297,.574)
            text(b,'MATRA',.382,.847,.178,.068,accent)
        elif p=='pod':
            b.oval(.263,.546,.126,.408,second)
            text(b,'GITANES',.667,.538,.444,.32,second,'black')
            number(b,n,.262,.546,.224,.437,accent,'serif')
        elif p=='tub':
            b.rect(0,.162,1,.28,second)
            b.rect(0,.306,1,.324,second)
            gy(b,.377,.533,.363,.187,IVORY)
        elif p=='nose':
            b.oval(.5,.611,.357,.182,second)
            number(b,n,.5,.602,.634,.183,accent,'serif')
            inscribe(b,'GITANES',.5,.335,.674,.081,second)
        else:
            return False
    elif team in ('lotus','wolf-williams'):
        if k.endswith('fw04'):
            if p=='nose':
                text(b,'MAPFRE',.5,.353,.676,.063,IVORY,'black')
                b.rect(.161,.539,.839,.765,IVORY)
                number(b,n,.499,.65,.551,.154,INK)
            elif p=='pod':
                text(b,'MAPFRE',.572,.492,.567,.341)
                b.rect(0,.831,1,.881,accent)
            else:
                return False
        elif p in ('pod','tub','deck','nose','frontWing','frontEnd','rearEnd','cover','sill'):
            gold_pin(b,p,second)
            if p=='nose':
                if team=='lotus':
                    lotus_disc(b,.5,.167,.234,.065)
                    inscribe(b,'JPS',.5,.306,.335,.128,second)
                    chevron(b,.5,.466,.429,.073)
                else:
                    text(b,'Walter Wolf',.502,.379,.704,.058,second,'serif')
                    text(b,'R A C I N G',.5,.438,.428,.03,second,'bold')
                number(b,n,.5,.675,.462,.171,second if team=='lotus' else IVORY,'narrow',INK)
                gy(b,.5,.848,.475,.031,second)
            elif p=='pod':
                if team=='lotus':
                    chevron(b,.147,.497,.108,.174)
                    text(b,l['side'],.38,.486,.306,.189,second,'serif')
                    number(b,n,.845,.494,.221,.481,second,'narrow')
                else:
                    text(b,l['side'],.48,.46,.463,.204,second,'serif')
                    number(b,n,.848,.494,.121,.32,IVORY)
            elif p=='tub':
                text(b,l['side'],.174,.389,.297,.175,second,'serif')
            elif p=='rearEnd':
                if team=='lotus':
                    inscribe(b,'JPS',.49,.492,.512,.59,second)
                else:
                    b.rect(0,.43,1,1,IVORY)
                    text(b,'Marlboro',.493,.71,.874,.26,coal,'serif')
            elif p=='frontWing':
                gy(b,.495,.503,.529,.299,second)
        elif p in ('flap','flapRear'):
            text(b,l['rear'],.5,.524,.793,.57,second,'serif')
        else:
            return False
    elif team=='march':
        if p=='pod':
            b.rect(.692,.071,.906,.892,accent)
            number(b,n,.799,.481,.173,.602,INK,'narrow')
            for j,label in enumerate(('NATIONAL · HARRIS','GALLERY','FINE PAINTINGS')):
                text(b,label,.411,.262+j*.21,.462 if j!=1 else .27,.159,accent,'condensed')
            b.rect(0,.902,1,.961,second)
        elif p=='tub':
            b.clear(second)
            text(b,'Ronnie Peterson',.186,.335,.325,.159,INK,'elegant')
            b.rect(0,.72,1,1,base)
        elif p=='nose':
            b.clear(second)
            b.path([(0,.623),(.501,.756),(1,.623),(1,.918),(0,.918)],base)
            number(b,n,.5,.326,.421,.153,INK,'narrow')
            inscribe(b,'DUCKHAMS',.5,.77,.546,.038,accent)
        elif p in ('frontWing','rearEnd'):
            inscribe(b,'DUCKHAMS',.631 if p=='frontWing' else .5,.469,.476,.219 if p=='frontWing' else .126,base)
        else:
            return False
    elif team=='mclaren':
        hunt=k.endswith('m23d')
        if p=='nose':
            # Leave clear paint across the two removable nose joints.
            b.path([(0,0),(1,0),(1,.505 if hunt else .559),(.5,.223 if hunt else .279),
                    (0,.505 if hunt else .559)],second)
            text(b,'Marlboro',.5,.524 if hunt else .553,.567,.051,INK,'serif')
            number(b,n,.5,.715,.422,.133,second,'narrow',INK,5)
            gy(b,.5,.842,.535,.035,INK)
            b.oval(.5,.163,.137,.036,base)
            star(b,.5,.163,.233,.064,5,RED)
            text(b,'T',.5,.163,.055,.022,INK,'black')
        elif p=='pod':
            # Behind the numeral is the left/right pair of radiator panels.
            b.rect(0,.886,1,.938,second)
            b.rect(0,0,1,.108,second)
            number(b,n,.411,.489,.151,.613,second,'narrow',INK,4)
            x=.765 if hunt else .749
            b.rect(x-.146,.31,x+.146,.661,RED)
            b.rect(x-.137,.351,x+.137,.621,base)
            text(b,'TEXACO',x,.481,.243,.175,INK,'black')
            text(b,'CHAMPION',.543,.434,.084,.093,INK,'narrow')
            b.rect(.498,.49,.59,.56,RED)
            text(b,'LOCKHEED',.542,.629,.086,.061,BLUE,'fast')
        elif p=='deck':
            b.path([(0,0),(.38 if hunt else .55,0),(.203,1),(0,1)],second)
        elif p=='cover':
            b.clear(base if hunt else second)
            b.path([(0,0),(.287,0),(.466,1),(0,1)],second)
            if hunt:
                text(b,'Marlboro',.669,.563,.285,.184,INK,'serif')
        elif p=='cockpit':
            b.clear(second)
            text(b,'James Hunt' if hunt else 'Jochen Mass',.371,.387,.348,.142,INK,'serif')
            chevron(b,.133,.387,.103,.15)
        elif p=='tub':
            b.clear(second)
            text(b,'Marlboro',.167,.402,.285,.235,INK,'serif')
        elif p=='frontWing':
            b.clear(base)
            b.rect(0,.827,1,1,second)
            for x in (.47,.674):
                hardware(b,x,.474,.031,.047)
        elif p in ('flap','flapRear','rearEnd'):
            b.rect(0,.794,1,1,second)
            text(b,'Marlboro',.5,.397,.808,.253 if p=='rearEnd' else .617,INK,'serif')
        else:
            return False
    elif team=='parnelli':
        if p=='pod':
            stars_and_bars(b,.562,.48,.434,.56)
        elif p=='nose':
            number(b,n,.5,.622,.575,.158,INK,'narrow')
            gy(b,.5,.835,.631,.051,INK)
            stars_and_bars(b,.5,.282,.346,.072)
        elif p=='cover':
            number(b,n,.581,.586,.225,.258,INK,'narrow')
        elif p=='tub':
            text(b,"VEL’S PARNELLI JONES",.191,.359,.31,.095,INK,'narrow')
            b.rect(0,.819,1,.857,second)
            b.rect(0,.893,1,.927,accent)
        else:
            return False
    elif team=='penske':
        early=k.endswith('pc3')
        if p=='pod':
            b.clear(accent)
            b.rect(0,0,1,.15,base)
            x=.836 if early else .179
            b.rect(x-.098,.144,x+.098,.991,base)
            number(b,n,x,.554,.165,.582,INK,'narrow')
            text(b,'TRAVELERS CHECKS',.421 if early else .612,.537,.523,.296,base,'condensed')
        elif p=='nose':
            b.path([(.054,0),(.946,0),(.775,.301),(.501,.531),(.227,.301)],second)
            text(b,'FIRST NATIONAL CITY',.5,.189,.671,.045,base,'condensed')
            number(b,n,.5,.653 if early else .703,.463,.17,INK,'narrow')
        elif p=='tub':
            b.clear(second)
            text(b,'FIRST NATIONAL CITY',.186,.451,.306,.138,base,'condensed')
            b.rect(0,.776,1,1,base)
        elif p=='cover':
            b.clear(second)
            x=.568 if early else .632
            y=.539 if early else .32
            b.rect(x-.146,y-.161,x+.146,y+.161,base)
            number(b,n,x,y,.223,.275,INK,'narrow')
            stars_and_bars(b,.687 if early else .376,.285,.178,.134)
        elif p=='frontWing':
            text(b,'FIRST NATIONAL CITY',.648 if early else .512,.454,.49 if early else .683,.151 if early else .264,base,'condensed')
        elif p in ('flap','flapRear'):
            b.rect(0,.735,1,.805,second)
            b.rect(0,.836,1,.932,accent)
            text(b,'FIRST NATIONAL CITY',.501,.371,.768,.402,INK,'condensed')
        else:
            return False
    elif team=='shadow':
        if k.endswith('dn3b'):
            if p=='nose':
                b.oval(.5,.62,.357,.157,IVORY)
                number(b,n,.5,.623,.555,.192,INK,'narrow')
            elif p=='pod':
                b.oval(.72,.493,.124,.324,IVORY)
                number(b,n,.72,.493,.203,.552,INK,'narrow')
                text(b,'P.R. REILLY',.334,.513,.38,.189,IVORY,'bold')
            else:
                return False
        elif k.endswith('dn5b'):
            if p in ('pod','tub'):
                b.rect(0,.761,1,.871,IVORY)
                for j,col in enumerate((RED,second,'#E89E39',accent)):
                    b.rect(0,.584+j*.041,1,.622+j*.041,col)
                text(b,'Shadow',.561 if p=='pod' else .19,.344,.447 if p=='pod' else .271,.18,IVORY,'elegant')
            elif p in ('nose','rearEnd'):
                number(b,n,.5,.614,.562,.143 if p=='nose' else .407,second,'fast',IVORY)
                text(b,'Shadow',.5,.286 if p=='nose' else .133,.664,.065 if p=='nose' else .108,IVORY,'elegant')
            else:
                return False
        elif p in ('pod','tub'):
            pts=[(0,.075),(.764,.09),(.921,.419),(1,.435)]
            stripe(b,pts,.201,second)
            stripe(b,pts,.028,IVORY,.213)
            if p=='pod':
                number(b,n,.215,.659,.198,.441,IVORY,'narrow')
                text(b,'Tabatip',.826,.586,.189,.171,IVORY,'serif')
            else:
                b.rect(.025,.354,.341,.647,IVORY)
                text(b,'F&S PROPERTIES',.183,.502,.301,.151,accent,'condensed')
        elif p=='nose':
            b.rect(.174,0,.826,.597,second)
            b.rect(.323,0,.677,.597,accent)
            number(b,n,.5,.75,.556,.181,IVORY,'narrow')
        elif p in ('flap','flapRear'):
            b.rect(.154,.071,.846,.802,accent)
            text(b,'F&S PROPERTIES',.5,.446,.66,.46,IVORY,'condensed')
        else:
            return False
    elif team=='surtees':
        if k.endswith('ts16'):
            if p in ('pod','cover','tub'):
                if p=='tub':
                    text(b,'DIVINA',.178,.354,.267,.191,INK,'bold')
                elif p=='pod':
                    text(b,'DIVINA',.55,.427,.483,.258,INK,'bold')
                if p=='pod':
                    number(b,n,.164,.438,.223,.521,INK,'narrow')
            elif p=='nose':
                text(b,'DIVINA',.5,.321,.658,.067,INK)
                number(b,n,.5,.631,.461,.186,INK,'narrow')
                for x in (.191,.809):
                    text(b,'Shell',x,.801,.216,.033,INK,'black')
            else:
                return False
        elif p=='nose':
            text(b,'LONDON',.499,.313,.418,.044,INK)
            number(b,n,.49,.553,.413,.132,INK,'narrow')
            text(b,'durex',.5,.739,.637,.071,INK,'round')
        elif p in ('frontWing','pod','frontEnd','deck'):
            b.rect(.822,0,.852,1,accent)
            b.rect(.864,0,.993,1,second)
            if p=='pod':
                text(b,'durex',.442,.466,.514,.347,INK,'round')
        else:
            return False
    elif team=='tyrrell':
        six=k.endswith('p34')
        if p=='nose':
            if six:
                elf(b,.5,.59,.778,.218,IVORY)
            else:
                b.rect(.232,.442,.768,.803,IVORY)
                number(b,n,.5,.612,.602,.26,INK,'narrow')
                elf(b,.5,.271,.617,.131,IVORY)
        elif p=='pod':
            elf(b,.708,.489,.315,.32,IVORY)
            if six:
                b.rect(.457,0,.512,1,accent)
                number(b,n,.332,.472,.307,.6,accent,'black',IVORY)
            else:
                b.rect(.174,0,.429,1,IVORY)
                number(b,n,.301,.503,.258,.671,INK,'narrow')
        elif p=='frontWing' and six:
            gy(b,.632,.528,.502,.216,IVORY)
        elif p=='cover':
            if not six:
                elf(b,.665,.514,.294,.259,IVORY)
        elif p=='tub':
            text(b,'SCHECKTER',.21,.305,.236,.107,IVORY,'fast')
            if not six:
                gy(b,.743,.416,.197,.085,IVORY)
        else:
            return False
    else:
        return False
    return True
