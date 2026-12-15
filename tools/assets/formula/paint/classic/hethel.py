"""Team Lotus. Cada tipo conserva las divisiones de color de su configuración."""
from paint.classic.craft import text, field, stripe, circle_e
from paint.classic.marks import Patch, IVORY, RED, BLUE, gy, bp, ford, mobil, number, box, star
from paint.classic.partners import lotus_disc


def tommy(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.rect(0,0,1,1,'#101D44')
    q.type('T O M M Y',.5,.128,.912,.193,'bold',IVORY)
    q.rect(0,.271,.501,.746,IVORY)
    q.rect(.503,.271,1,.746,'#DA2133')
    q.type('H I L F I G E R',.5,.863,.906,.153,'bold',IVORY)


def hitachi(b,x,y,w,h):
    text(b,'HITACHI',x,y,w,h,'#CB2034','black')


def shionogi(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.oval(.496,.497,.496,.486,'#CA2937')
    q.oval(.497,.49,.438,.416,IVORY)
    q.path([(.548,.099),(.248,.371),(.391,.52),(.317,.831),
            (.768,.591),(.564,.429),(.719,.131)],'#D5272F')


def miller(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.type('Miller',.491,.481,.927,.719,'elegant',ink)
    q.path([(.067,.979),(.505,.788),(.751,.865),(.937,.737)],ink,.051)


def pepe(b,x,y,w,h):
    text(b,'P E P E',x,y-h*.224,w,.481*h,IVORY)
    text(b,'J E A N S',x,y+h*.306,w,.333*h,IVORY)


def lotus102b(b,p,d,c):
    cream,green,gold,coal=d.art['colors']
    if p=='pod':
        b.clear(cream)
        b.rect(.757,0,1,1,green)
        bp(b,.839,.438,.116,.311)
        b.rect(.757,0,.776,1,gold)
        b.rect(.083,.938,1,1,coal)
    elif p=='deck':
        b.clear(green)
        text(b,'KOMATSU',.824,.648,.221,.103,cream,'fast')
        b.rect(0,.938,.998,.966,gold)
    elif p=='cover':
        b.clear(cream)
        text(b,'LOTUS',.669,.443,.337,.183,green,'serif')
        text(b,'TEAM  LOTUS',.664,.592,.228,.038,green,'bold')
        circle_e(b,.905,.368,.042,.083)
        field(b,[(0,.872),(.491,.928),(1,.909)],green)
    elif p=='cockpit':
        b.clear(cream)
        box(b,'TEAM LOTUS',.602,.37,.268,.084,green,cream,'serif')
        tommy(b,.809,.579,.223,.275)
    elif p=='tub':
        b.clear(cream)
        path=[(0,.189),(.334,.136),(.629,.188),(.785,.329),(1,.287)]
        field(b,path,green)
        stripe(b,path,.036,gold)
        gy(b,.11,.662,.149,.063,gold)
        text(b,'O.Z.',.189,.457,.081,.067,gold,'black')
        text(b,'CHAMPION',.092,.548,.132,.047,gold)
    elif p=='nose':
        b.clear(cream)
        b.path([(0,.563),(.491,.616),(1,.563),(1,1),(0,1)],green)
        lotus_disc(b,.5,.246,.486,.109)
        tommy(b,.495,.512,.457,.067)
        bp(b,.502,.676,.373,.087)
        number(b,d.number,.492,.829,.644,.122,gold,'narrow')
        b.oval(.499,.953,.111,.023,cream)
    elif p=='frontEnd':
        b.clear(green)
        text(b,'TAMIYA',.419,.745,.557,.149,cream)
    elif p in ('frontWing','frontFlap'):
        b.clear(coal)
        if p=='frontWing':
            b.rect(0,.859,1,.911,gold)
        else:
            box(b,'TAMIYA',.482,.483,.836,.609,cream,coal,'serif')
        return True
    elif p=='rearEnd':
        b.clear(coal)
        text(b,'POLICE',.486,.163,.738,.193,cream,'serif')
        gy(b,.476,.32,.721,.067,gold)
        box(b,'HAWAIIAN',.496,.426,.805,.091,cream,green)
        number(b,d.number,.411,.661,.538,.219,gold)
    elif p in ('flap','flapRear'):
        b.clear(cream)
        text(b,'LOTUS CARS U.S.A.',.5,.532,.927,.607,green,'serif')


def lotus92(b,p,d,c):
    green,yellow,lime,coal=d.art['colors']
    early=d.id.endswith('102d')
    if p=='pod':
        b.clear(green)
        field(b,[(0,.187),(.304,.5),(.589,.795),(.796,.936),(1,.982)],lime,True)
        field(b,[(0,.066),(.363,.329),(.741,.637),(1,.831)],yellow,True)
        b.rect(.046,.942,1,1,coal)
        if early:
            bp(b,.861,.606,.112,.358)
        else:
            tommy(b,.807,.541,.191,.384)
    elif p=='deck':
        b.clear(yellow)
        b.path([(0,0),(.677,0),(.124,.482),(0,.959)],lime)
        b.path([(0,0),(.499,0),(.086,.311),(0,.747)],green)
        if early:
            text(b,'KOMATSU',.837,.532,.218,.099,BLUE,'bold',32)
            text(b,'TAMIYA',.735,.638,.113,.053,coal,'serif',32)
        else:
            text(b,'KOMATSU',.746,.731,.272,.088,coal)
    elif p=='cover':
        b.clear(green)
        field(b,[(0,.755),(.298,.715),(.696,.84),(.999,.911)],lime)
        if early:
            text(b,'KOMATSU',.411,.706,.227,.072,IVORY)
            ford(b,.641,.689,.112,.087)
            lotus_disc(b,.803,.271,.069,.123)
            circle_e(b,.782,.411,.036,.068)
            box(b,'FN',.81,.673,.093,.173,IVORY,BLUE,'black')
            text(b,'FRAZER-NASH',.812,.743,.09,.028,BLUE,'bold')
        else:
            text(b,'Castrol',.683,.41,.42,.242,IVORY,'fast')
            ford(b,.749,.717,.126,.091)
            text(b,'KOMATSU',.37,.688,.226,.069,IVORY)
        b.rect(.083,.9,.988,.931,IVORY)
    elif p in ('tub','cockpit'):
        b.clear(coal)
        field(b,[(0,.411),(.496,.362),(.789,.214),(1,.221)],yellow,True)
        if p=='cockpit':
            if early:
                tommy(b,.687,.451,.359,.29)
            else:
                bp(b,.761,.456,.133,.186)
        else:
            if early:
                text(b,'S.E.C.',.211,.457,.083,.061,IVORY)
                text(b,'O.Z.',.181,.588,.074,.054,yellow)
                text(b,'CHAMPION',.065,.6,.095,.043,yellow)
                text(b,'TAMIYA',.07,.695,.093,.052,yellow)
                gy(b,.183,.683,.126,.055,yellow)
            else:
                text(b,'LOTUS',.143,.603,.183,.092,yellow,'serif')
                gy(b,.149,.735,.155,.069,yellow)
            b.path([(.336,0),(1,0),(1,.951),(.771,.663),(.494,.21)],green)
    elif p=='nose':
        b.clear(green)
        if early:
            b.rect(.167,.077,.839,.232,yellow)
            shionogi(b,.508,.129,.505,.101)
            text(b,'SHIONOGI',.507,.205,.544,.037,RED,'bold')
            gy(b,.496,.375,.718,.034,yellow)
            text(b,'TEAM',.496,.421,.349,.026,yellow,'serif')
            text(b,'LOTUS',.493,.462,.488,.041,yellow,'serif')
        else:
            box(b,'Castrol',.501,.336,.715,.073,IVORY,RED,'fast')
            box(b,'HITACHI',.501,.443,.688,.071,IVORY,RED)
        number(b,d.number,.501,.64,.642,.137,yellow,'narrow')
        bp(b,.499,.813,.376,.078)
        lotus_disc(b,.497,.927,.262,.051)
    elif p=='frontEnd':
        b.clear(coal)
        text(b,'Nichibutsu',.427,.742,.613,.141,yellow,'bold')
    elif p in ('frontWing','frontFlap'):
        b.clear(coal)
        if p=='frontWing':
            if early:
                box(b,'Nichibutsu',.531,.444,.586,.182,BLUE,IVORY,'bold')
            gy(b,.506,.722,.544,.162,yellow)
        else:
            if early:
                box(b,'TAMIYA',.499,.532,.583,.399,IVORY,BLUE,'serif')
            else:
                text(b,'TAMIYA',.484,.495,.65,.353,IVORY,'serif')
        return True
    elif p=='rearEnd':
        b.clear(coal)
        if early:
            box(b,'SHIONOGI',.488,.291,.841,.107,yellow,RED,'black')
            b.path([(.52,0),(.66,0),(.923,.177),(.81,.228)],IVORY)
            text(b,'HITACHI',.723,.096,.419,.072,RED,'black',41)
        else:
            box(b,'Nichibutsu',.467,.194,.728,.159,IVORY,BLUE)
        gy(b,.464,.351,.752,.078,yellow)
        number(b,d.number,.431,.594,.483,.262,yellow)
    elif p=='rearLogo':
        b.clear(coal)
    elif p=='rearWing' and early:
        b.clear(coal)
    elif p=='coverTop' and early:
        b.clear(coal)
        b.rect(.068,.102,.946,.899,IVORY)
        hitachi(b,.507,.488,.776,.569)
    elif p in ('flap','flapRear'):
        b.clear(IVORY)
        hitachi(b,.501,.481,.868,.687)


def lotus107(b,p,d,c):
    wide=d.id.endswith('109')
    v8=d.year==1993
    green='#143B2C'
    gold='#F9C429'
    red='#BD2631'
    white=IVORY
    black='#131419'
    if p=='pod':
        b.clear(green if v8 else black)
        if v8:
            hem=[(0,.017),(.142,.217),(.274,.481),(.363,.528),(.681,.555),(1,.523)]
            field(b,hem,white,True)
            stripe(b,hem,.024,gold)
            tommy(b,.706,.283,.213,.369)
            pepe(b,.704,.742,.193,.318)
        else:
            field(b,[(0,.151),(.31,.163),(.609,.181),(1,.169)],white,True)
            stripe(b,[(0,.151),(.31,.163),(.609,.181),(1,.169)],.026,gold)
            tommy(b,.763,.514,.194,.436)
            if wide:
                box(b,'LATI',.529,.535,.206,.353,white,'#28206C','narrow')
            else:
                for k in range(3):
                    b.oval(.457,.083,.177-.024*k,.28-.047*k,white)
                    b.oval(.457,.074,.167-.024*k,.267-.047*k,black)
        b.rect(.119,.961,1,1,black)
    elif p=='deck':
        b.clear(white)
        if v8:
            # La banda de Loctite sigue la raíz de la tapa del motor.
            b.path([(0,0),(.782,0),(.677,.113),(.262,.253),(0,.473)],red)
            text(b,'KOMATSU',.841,.453,.245,.097,BLUE,'bold',14)
        else:
            field(b,[(0,.594),(.45,.616),(.721,.799),(1,.896)],gold)
            text(b,'KOMATSU',.447,.421,.361,.094,BLUE)
            gy(b,.739,.673,.233,.072,black)
    elif p=='cover':
        b.clear(green if v8 else white)
        if v8:
            text(b,'Castrol',.685,.392,.393,.235,white,'fast',edge=white,line=3)
            field(b,[(0,.616),(.762,.594),(1,.666)],red)
            stripe(b,[(0,.606),(.762,.584),(1,.656)],.022,white)
            text(b,'LOCTITE',.728,.77,.312,.164,white,'fast',edge=white,line=4)
            text(b,'KOMATSU',.437,.781,.173,.07,white,'fast')
            ford(b,.267,.779,.102,.072)
        else:
            b.path([(.509,0),(.626,.112),(.876,.159),(1,.19),(1,0)],green)
            text(b,'LOCTITE',.645,.564 if wide else .392,.412,.182,red,'fast')
            if wide:
                text(b,'SHIONOGI',.716,.294,.375,.148,red,'narrow')
            else:
                b.oval(.801,.584,.054,.084,black)
                text(b,'MILLER',.624,.598,.14,.061,black,'fast')
            text(b,'KOMATSU',.39,.786,.209,.079,BLUE)
            text(b,'MUGEN HONDA',.722,.817,.274,.068,black,'bold')
        circle_e(b,.869,.184,.036,.067)
    elif p=='cockpit':
        b.clear(white)
        if not v8:
            mobil(b,.642,.371,.342,.166,True)
        else:
            b.path([(0,0),(1,0),(.893,.38),(.013,.169)],red)
            text(b,'Team Lotus',.692,.305,.276,.059,green,'italic')
    elif p in ('tub','sill'):
        b.clear(green if v8 else black)
        if p=='tub':
            path=[(0,.314),(.576,.357),(.894,.511),(1,.463)]
            field(b,path,white,True)
            stripe(b,path,.041,gold)
            if not v8:
                mobil(b,.148,.209,.193,.111,True)
            gy(b,.204,.816,.128,.072,white)
        else:
            box(b,'BBS',.506,.429,.229,.129,gold,black,'fast')
            text(b,'Pepe Jeans',.396,.623,.493,.093,white,'elegant')
    elif p=='nose':
        b.clear(white)
        if v8:
            b.path([(0,.149),(.189,.153),(.344,.21),(.612,.211),(.8,.156),
                    (1,.142),(.864,.344),(.655,.381),(.36,.381),(.131,.341)],red)
            text(b,'Castrol',.497,.327,.687,.064,white,'fast')
            text(b,'LOCTITE',.497,.447,.753,.055,red,'fast')
            b.rect(.051,.404,.946,.421,white)
        else:
            box(b,'LOCTITE',.497,.383,.653,.062,white,red,'fast')
        box(b,'HITACHI',.496,.55,.749,.068,white,red)
        b.rect(0,.686,1,1,gold)
        shionogi(b,.498,.761,.487,.094)
        lotus_disc(b,.498,.917,.331,.056)
    elif p=='frontEnd':
        b.clear(black)
        if v8:
            text(b,'TAMIYA',.369,.634,.457,.139,white,'serif')
            b.rect(.621,.566,.706,.691,RED)
            b.rect(.707,.566,.787,.691,BLUE)
            star(b,.664,.626,.071,.089,5,white)
            star(b,.748,.626,.071,.089,5,white)
            text(b,'Nichibutsu',.427,.796,.571,.091,gold)
        elif wide:
            box(b,'NGK',.397,.556,.281,.163,white,red,'black')
            text(b,'Pepe',.398,.761,.332,.116,white,'elegant')
        else:
            pepe(b,.409,.697,.46,.219)
    elif p in ('frontWing','frontFlap'):
        b.clear(green if v8 and p=='frontFlap' else black)
        if p=='frontWing':
            if v8:
                b.rect(0,.784,1,1,gold)
                gy(b,.429,.508,.564,.174,white)
            else:
                miller(b,.444,.611,.568,.219,gold)
        elif not v8:
            gy(b,.436,.637,.532,.215,white)
        return True
    elif p=='rearEnd':
        b.clear(gold)
        scale=.49 if v8 else 1.
        text(b,'SHIONOGI',.493*scale,.147,.802*scale,.069,red,'black')
        shionogi(b,.491*scale,.292,.342*scale,.239)
        number(b,d.number,.158 if v8 else .442,.546,.343*scale,.221,black,'fast')
    elif p in ('flap','flapRear','rearLogo'):
        b.clear(white)
        if p=='rearLogo':
            for x in (.235,.765):
                hitachi(b,x,.494,.416,.651)
        else:
            hitachi(b,.496,.502,.912,.704)
