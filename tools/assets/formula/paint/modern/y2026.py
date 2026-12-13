"""2026 active front wings, exposed rims and shorter wheelbase.
Reference photographs, chassis descriptions and event variants live in research/modern/2026.json.
"""
from livery import pin
from paint.modern.dorsal import Fin
from paint.modern.charging import bull, cash, ford, mobil, pair, red_type, tudor
from paint.modern.marks import (CARBON, PAPER, alpine, arc, arrow, bwt, eni, icon,
                                haas, ic, msc, panel_seams, playngo, row, stag, supplier,
                                cisco, dell, dropbox, mastercard, okx, spark, usa,
                                valvoline, wash, wings, workday)


def draw(b, part, d, c, l, alternate):
    painter = {
        'alpine': a526,
        'aston-martin': amr26,
        'haas': vf26,
        'mclaren': mcl40,
        'racing-bulls': vcarb03,
    }.get(d.team)
    return painter(b, part, d, c) if painter else False


def a526(b, part, d, c):
    blue, pink, light, dark = d.art['colors']
    ink, cobalt = '#081636', '#03286E'
    rose = '#FC5BB0'
    if part == 'pod':
        wash(b,[(0,'#176CCD'),(.36,'#074FA8'),(.64,'#051E4B'),(.88,dark)])
        b.path(arc((.04,.63),(.3,.812),(.64,.925),(.958,.422))+[(1,1),(0,1)],CARBON)
        bwt(b,.571,.469,.38,.351,rose,ink,angle=4)
        msc(b,.876,.31,.173,.144,light,blue)
        b.word('Delphi',.604,.683,.109,.063,'bold',light,stretch=True)
        row(b,'MISSION|TRAK RACER|JAAQ',.318,.54,.697,.048)
        b.word('ADA',.208,.674,.079,.063,'serif',light)
        b.word('COSMETICS',.208,.718,.068,.025,'regular',light)
        b.oval(.3,.487,.014,.042,rose)
        b.word('CHANGE',.3,.565,.078,.049,'black',light)
        b.word('WORLD',.3,.61,.063,.036,'bold',light)
        b.word('businessolver',.192,.846,.113,.039,'bold',light)
    elif part == 'deck':
        wash(b,[(.06,ink),(.39,cobalt),(.74,'#0966BC'),(1,blue)])
        seam=arc((.012,.507),(.36,.712),(.577,.425),(.804,.014))
        b.path([(0,0),(.804,0)]+seam[::-1],CARBON)
        pin(b,seam,'#202D44',.012)
        b.word('CATO',.922,.573,.101,.099,'regular',light)
    elif part in ('cover','fin'):
        if part == 'fin':
            b=Fin(b,d)
            b.clear(ink)
        else:
            wash(b,[(0,cobalt),(.61,blue),(.94,'#043079')])
        edge=[(.94,.018),(.82,.011),(.5,.244),(.365,.387),(.246,.556),(.1,.721),(0,.797)]
        b.path([(0,0)]+edge,ink)
        b.path([(-.18,0),(.364,0),(.178,.699),(.093,1),(-.18,1)],CARBON)
        b.word(d.number,.095,.597,.158,.164,'bold',light,angle=8,stretch=True)
        band=[(.063,.959),(.233,.624),(.442,.724),(.559,.997),(.278,.984)]
        b.path(band,rose)
        # White angular insignia on the diagonal pink buttress.
        alpine(b,.299,.833,.221,.243,light)
        eni(b,.641,.46,.351,.239,light)
        b.word('avature',.764,.854,.181,.076,'round',light)
        b.word('MODO',.917,.802,.085,.043,'bold',light)
        b.word('CASINO',.917,.855,.091,.042,'bold',light)
        b.oval(.851,.691,.022,.066,rose)
        b.oval(.851,.691,.019,.056,cobalt)
        b.word('E',.851,.691,.022,.073,'bold',rose)
        alpine(b,.872,.177,.058,.094,light)
    elif part == 'cockpit':
        wash(b,[(0,'#0061B3'),(.66,blue),(1,cobalt)])
        b.word('MOBILIZE',.234,.306,.138,.136,'bold',light)
        b.word('ALPINE',.59,.411,.202,.104,'technical',light)
        b.path([(.847,0),(1,0),(1,.217),(.915,.093)],pink)
    elif part == 'tub':
        wash(b,[(0,blue),(.18,'#023777'),(.26,'#101722'),(1,CARBON)])
        b.path([(0,0),(.805,.007),(.902,.028),(.13,.057)],pink)
        b.word('MOSER WATCH',.089,.188,.132,.096,'regular',light)
        b.word('eToro',.772,.321,.137,.148,'round',light)
    elif part == 'nose':
        b.clear(blue)
        # The pink tongue runs to a round termination before the two-tone tip.
        edge = arc((.031,.733),(.025,.868),(.962,.885),(.967,.733))
        b.path([(0,0),(1,0),(.967,.733)]+edge[::-1],pink)
        b.path([(0,.922),(.195,.942),(.587,.947),(.806,.937),(1,.929),(1,1),(0,1)],CARBON)
        for x in (.202,.798):
            bwt(b,x,.057,.243,.023,ink,None,angle=16 if x<.5 else -16)
        b.word('A L P I N E',.5,.222,.984,.033,'bold',ink,angle=-90,stretch=True)
        b.word(d.number,.499,.417,.641,.101,'narrow',CARBON,stretch=True)
        panel_seams(b,(.377,.559))
        b.oval(.5,.594,.086,.016,ink)
        b.oval(.5,.594,.051,.009,pink)
        for x in (.384,.412):
            b.rect(x,.576,x+.011,.607,ink)
        bwt(b,.5,.642,.621,.043,ink,None)
        b.word('ARCTIC WOLF',.5,.695,.451,.025,'black',ink)
        supplier(b,.5,.731,.487,.024,ink)
        msc(b,.5,.763,.483,.025,ink,pink)
        eni(b,.501,.799,.532,.036,ink)
        alpine(b,.50,.895,.626,.058,light)
    elif part == 'frontEnd':
        wash(b,[(.06,'#F68BC0'),(.69,rose),(1,'#C62B71')])
        b.path([(0,.934),(.425,.909),(.744,.827),(1,.786),(1,1),(0,1)],CARBON)
        pin(b,[(0,.041),(.736,.054),(.998,.217)],ink,.022)
    elif part == 'frontWing':
        b.clear(CARBON)
        b.path([(0,0),(.89,0),(.973,.217),(.47,.263),(.165,.318),(0,.38)],rose)
        b.word('OAKBERRY',.75,.535,.319,.136,'bold',light)
        row(b,'eni|businessolver|eni',.17,.806,.837,.107)
    elif part == 'frontFlap':
        b.clear(pink)
        bwt(b,.49,.471,.722,.723,ink,light)
        b.rect(0,.944,1,1,ink)
    elif part == 'rearEnd':
        b.clear(CARBON)
        b.path([(0,0),(1,0),(.995,.303),(.072,.446),(0,.432)],pink)
        eni(b,.494,.191,.824,.16,ink)
        msc(b,.469,.615,.69,.122,light,CARBON)
        b.word('CRUISES',.478,.732,.538,.05,'bold',light)
    elif part == 'rearWing':
        b.clear(pink)
        b.rect(0,.829,1,1,CARBON)
    elif part == 'flap':
        b.clear(pink)
        bwt(b,.5,.492,.803,.794,ink,light)
    elif part == 'flapRear':
        b.clear(CARBON)
        b.word('A L P I N E',.5,.424,.766,.617,'bold',light,stretch=True)
    else:
        return False
    return True


def amr26(b, part, d, c):
    green, charcoal, lime, dark = d.art['colors']
    mint, teal, signal = '#048B7E', '#004742', '#E4F533'
    if part == 'pod':
        wash(b,[(0,'#262D34'),(.48,charcoal),(.89,dark)])
        b.path([(0,0),(1,0),(1,.406),(.87,.435),(.793,.272),
                (.29,.371),(.176,.478),(.031,.465)],green)
        b.path([(0,.935),(.869,.87),(1,.682),(1,1),(0,1)],teal)
        pin(b,arc((.574,.909),(.733,.917),(.822,.845),(.951,.73)),lime,.011)
        for i in range(24):
            u=.388+i*.0149
            y=.344-.132*(u-.388)
            m=.124+.848*((i+1)/24)**1.39
            for j in range(3):
                v=y-.026*j
                x=u+.0075*(j%2)
                b.path([(x-.009*m,v+.012*m),(x,v-.016*m),(x+.009*m,v+.012*m)],signal)
        b.word('aramco',.566,.461,.396,.211,'round',PAPER,angle=3,stretch=True)
        b.word('BOSS',.868,.316,.145,.12,'black',PAPER)
        b.word('aramco',.233,.471,.106,.039,'bold',PAPER)
        b.word('PROFORCE',.235,.535,.159,.059,'regular',PAPER)
        b.word('+',.322,.514,.017,.05,'bold','#00A8E9')
        row(b,'ELEMIS|public.com|UKG|MAREL|HRC|Peroni',.253,.721,.662,.043)
    elif part == 'deck':
        wash(b,[(0,teal),(.427,mint),(.98,green)])
        boundary = arc((.205,.842),(.333,.741),(.637,.273),(.723,.54))
        b.path([(0,1),(.029,.883)]+boundary+[(.816,1)],charcoal)
        # Interleaved triangles form the halftone on the turned-down shoulder.
        for j in range(5):
            for i in range(19):
                x=.395+i*.0187+.01*(j%2)
                y=.726+j*.052-.607*(x-.395)
                if x>.735+(y-.61)*.264:
                    continue
                m=.104+.906*((i+1)/19)**1.39
                h=.049*m
                a=.0137*m
                b.path([(x-a,y+h*.34),(x,y-h*.79),(x+a,y+h*.34)],signal)
                b.path([(x,y+h*.38),(x+2*a,y+h*.38),(x+a,y+h*1.41)],lime)
        b.word('MAADEN',.836,.452,.184,.092,'bold',PAPER)
        b.word('BOSS',.933,.694,.085,.076,'bold',PAPER)
    elif part == 'cover':
        wash(b,[(0,teal),(.48,green),(.871,mint),(1,green)])
        b.path([(0,.087),(.598,0),(.782,.253),(.924,.303),(1,.329),(1,0),(0,0)],dark)
        b.path([(.7,0),(1,0),(1,.328),(.812,.301)],CARBON)
        b.word('CW  CoreWeave',.809,.209,.198,.064,'bold',PAPER)
        b.word('MAADEN',.687,.522,.312,.107,'bold',PAPER,stretch=True)
        icon(b,.701,.388,.096,.119,(
             ((0,.91),(.248,.08),(.415,.08),(.175,.91)),
             ((.313,.899),(.558,.08),(.743,.08),(.981,.899),(.766,.899),(.649,.406),(.542,.899)),
        ),PAPER)
        b.word('Powered by',.259,.736,.146,.057,'regular',PAPER)
        b.word('Honda',.259,.824,.188,.083,'bold',PAPER,stretch=True)
        valvoline(b,.482,.832,.204,.088)
        b.oval(.899,.659,.023,.078,PAPER)
        b.word('E',.899,.661,.027,.085,'bold','#DA252C')
    elif part == 'fin':
        wash(b,[(0,'#062522'),(.714,teal)],horizontal=True)
        pin(b,[(0,.289),(.461,.101),(.941,.032)],'#2B9482',.009)
    elif part == 'cockpit':
        wash(b,[(0,teal),(.74,green),(1,'#064E45')])
        valvoline(b,.208,.346,.084,.331,stacked=True)
        b.word('BREITLING',.553,.43,.222,.082,'regular',PAPER)
        b.word('Cognizant',.855,.247,.192,.141,'regular',PAPER)
    elif part == 'tub':
        wash(b,[(0,green),(.358,teal),(1,'#011616')])
        curve=arc((0,.948),(.233,.452),(.649,.447),(1,.726))
        b.path(curve+[(1,1),(0,1)],CARBON)
        pin(b,curve,lime,.047)
        b.word('pepperstone',.129,.212,.176,.109,'bold',PAPER)
        wings(b,.134,.436,.191,.179,teal)
        b.word('COINPAYMENTS',.798,.715,.183,.141,'bold',PAPER)
        b.word('FT',.903,.887,.049,.112,'serif',PAPER)
    elif part == 'nose':
        b.clear(green)
        b.path([(0,.856),(.144,.923),(.472,.946),(.909,.918),(1,.844),(1,1),(0,1)],CARBON)
        b.word('cognizant',.5,.125,.655,.038,'regular',PAPER,stretch=True)
        b.word('MAADEN',.5,.327,.497,.022,'bold',PAPER)
        b.word(d.number,.5,.408,.684,.111,'bold',signal,stretch=True)
        panel_seams(b,(.289,.486))
        b.word('H',.502,.53,.344,.045,'black',PAPER,stretch=True)
        b.word('Honda',.5,.566,.365,.018,'bold',PAPER)
        for k,name in enumerate(('NexGen','xerox','NetApp')):
            b.word(name,.5,.664+.037*k,.623,.028,'round',PAPER,stretch=True)
        supplier(b,.5,.774,.532,.03)
        valvoline(b,.5,.84,.609,.082,stacked=True)
        wings(b,.5,.907,.489,.033,teal)
        b.word('CW',.5,.964,.279,.025,'fast',PAPER)
    elif part == 'frontEnd':
        wash(b,[(.03,'#01534C'),(.452,green),(.967,teal)])
        b.path([(0,.9),(.728,.892),(1,.924),(1,1),(0,1)],CARBON)
        stag(b,.453,.361,.397)
        b.word('GLENFIDDICH',.456,.684,.721,.148,'regular',PAPER,stretch=True)
    elif part == 'frontWing':
        b.clear(CARBON)
        b.word('cognizant',.505,.521,.774,.357,'regular',PAPER,stretch=True)
        b.rect(0,.965,1,1,teal)
    elif part == 'frontFlap':
        b.clear(dark)
        b.word('aramco',.49,.461,.781,.624,'round',PAPER,stretch=True)
    elif part == 'rearEnd':
        wash(b,[(0,teal),(.226,green),(.604,'#032725'),(1,dark)])
        b.path([(0,.532),(.475,.72),(1,.64),(1,1),(0,1)],CARBON)
        b.word('coinbase',.428,.14,.735,.103,'round',PAPER,stretch=True)
        b.word('servicenow',.456,.534,.672,.068,'bold',PAPER,stretch=True)
    elif part == 'rearWing':
        b.clear(CARBON)
        b.rect(0,0,1,.047,teal)
    elif part == 'flap':
        wash(b,[(0,'#0096D1'),(.78,'#0BB5E3'),(1,'#04A4D9')])
        b.word('aramco',.492,.482,.806,.672,'round',PAPER,stretch=True)
    elif part == 'flapRear':
        b.clear(CARBON)
        valvoline(b,.5,.381,.778,.639)
    else:
        return False
    return True


def gr(b, x, y, w, h, black, red):
    direction=-1 if b.left else 1
    b.word('G',x-direction*.205*w,y,w*.55,h,'fast',black,stretch=True)
    b.word('R',x+direction*.243*w,y,w*.501,h,'fast',red,stretch=True)
    icon(b,x,y,w,h,(((.45,.8),(.535,.699),(.546,.987),(.453,.909)),),red)


def vf26(b, part, d, c):
    white, red, charcoal, black = d.art['colors']
    darkred = '#AC141D'
    if part == 'pod':
        lower=arc((.048,.736),(.53,.935),(.687,.854),(.998,.604))
        b.path(lower+[(1,1),(0,1)],charcoal)
        b.path([(0,0),(.218,0),(.143,.467),(.228,.919),(.166,1),(0,1)],black)
        b.path([(0,.033),(.311,.07),(.523,.076),(.755,.03),(.274,.166),(.114,.129)],red)
        pin(b,[(.069,.019),(.31,.062),(.749,.02)],black,.027)
        haas(b,.506,.448,.615,.513,black,slope=.221)
        b.word('FIX',.884,.269,.093,.173,'narrow',black,stretch=True)
        b.word('NETWORK',.884,.382,.092,.032,'regular',black,stretch=True)
    elif part == 'deck':
        b.clear(white)
        b.path([(0,0),(.379,0),(.217,.109),(.026,.106)],black)
        pin(b,arc((0,.061),(.286,.082),(.638,.157),(.839,.019)),red,.017)
        b.path([(0,.482),(.225,.732),(.379,.825),(.822,.961),(.188,.913),(0,.816)],red)
        b.path([(0,.587),(.29,.881),(.122,.869),(0,.758)],black)
        b.path([(.079,.411),(.273,.601),(.213,.419),(.074,.236)],black)
        b.word('COMMSCOPE',.924,.471,.098,.088,'regular',charcoal)
        b.word('ORION180',.913,.283,.113,.09,'fast',black)
    elif part in ('cover','fin'):
        if part == 'fin':
            b=Fin(b,d)
        b.clear(white)
        b.path([(.711,0),(1,0),(1,.419),(.79,.391),(.754,.323)],red)
        b.word('RUCKUS',.819,.218,.134,.069,'bold',white,stretch=True)
        gr(b,.424,.589,.698,.473,black,red)
        b.oval(.814,.594,.016,.045,red)
        b.oval(.814,.594,.014,.038,white)
        b.word('E',.814,.594,.019,.058,'bold',red)
        b.path([(-.18,.844),(.299,.908),(.818,.975),(.958,.957),(.243,.993),(-.18,.977)],red)
        pin(b,arc((-.12,.833),(.36,.883),(.686,.988),(.968,.944)),black,.016)
    elif part == 'tub':
        b.clear(black)
        b.path([(0,0),(1,0),(1,.087),(.351,.074),(.228,.208),(.169,.602),(0,.58)],white)
        b.path([(0,.093),(.333,.094),(.238,.261),(.01,.29)],red)
        pin(b,[(.34,.067),(.782,.081),(1,.142)],red,.048)
        b.word('ORION180',.103,.358,.168,.061,'fast',black,stretch=True)
        b.word('I N S U R A N C E',.101,.414,.126,.024,'regular',black,stretch=True)
        b.word('UChicago',.741,.249,.073,.064,'bold',white)
        b.word('Medicine',.741,.329,.069,.061,'regular',white)
        b.word('infobip',.831,.381,.081,.074,'bold',white)
    elif part == 'cockpit':
        b.clear(white)
        b.path([(0,0),(.867,0),(.937,.172),(.86,.61),(.27,.406),(.047,.585),(0,.46)],black)
        b.word('VELLAMO',.475,.257,.197,.09,'regular',white)
        b.word('ORION180',.736,.275,.155,.086,'fast',white)
        ic(b,.261,.209,.118,.121,white)
        b.path([(.101,.926),(.39,.857),(.734,.922),(.407,.986)],red)
    elif part == 'nose':
        b.clear(white)
        b.path([(.064,0),(.936,0),(.929,.313),(.491,.362),(.073,.313)],black)
        b.path([(.103,.202),(.169,.294),(.5,.32),(.829,.294),(.895,.202),
                (.891,.337),(.496,.378),(.109,.337)],red)
        for x in (.008,.992):
            b.rect(x-.014,0,x+.014,.946,red)
        b.oval(.247,.081,.046,.009,red)
        b.oval(.247,.081,.041,.008,white)
        b.word('N',.247,.081,.061,.011,'regular',red)
        for i,col in enumerate(('#F8CE0F','#3C974B','#2667D5')):
            b.oval(.186+i*.036,.055,.011,.002,col)
        b.rect(.155,.398,.303,.427,black)
        b.rect(.303,.398,.439,.427,red)
        b.word('GR',.292,.413,.264,.021,'fast',white,stretch=True)
        for i,name in enumerate(('TOYOTA','GAZOO','Racing')):
            b.word(name,.637,.404+i*.0098,.302,.008,'fast',black,stretch=True)
        b.word(d.number,.5,.51,.613,.096,'narrow',black,stretch=True)
        usa(b,.5,.598,.533,.048)
        b.rect(.24,.644,.76,.712,red)
        b.word('H',.5,.667,.405,.047,'fast',white,stretch=True)
        haas(b,.499,.698,.527,.025,white)
        ic(b,.5,.754,.617,.049,black,True)
        b.word('ZOOMEX',.5,.81,.578,.021,'black',black,stretch=True)
        b.word('UChicago Medicine',.5,.85,.569,.019,'bold',black,stretch=True)
        b.word('ORION180',.5,.883,.584,.016,'fast',black,stretch=True)
        b.word('Mphasis',.5,.906,.497,.012,'regular',charcoal)
        supplier(b,.5,.932,.521,.02,black)
        b.word('COMMSCOPE',.5,.951,.509,.013,'regular',charcoal)
        playngo(b,.5,.972,.472,.018)
        b.rect(0,.993,1,1,red)
    elif part == 'frontEnd':
        b.clear(white)
        b.path([(0,0),(.204,0),(.267,.422),(.106,1),(0,1)],black)
        b.path([(0,.256),(.204,.579),(.021,.829)],red)
        b.path([(.183,1),(.674,.906),(.932,.817),(1,.884),(1,1)],black)
        b.word('HaasTooling',.549,.589,.554,.165,'fast',darkred,stretch=True)
        b.path([(.73,.692),(.921,.644),(.872,.701),(.881,.752)],red)
    elif part == 'frontWing':
        b.clear(black)
        b.path([(0,.921),(1,.762),(1,1),(0,1)],white)
        ic(b,.388,.448,.332,.397,white)
        b.word('Your',.608,.381,.098,.123,'regular',white)
        b.word('Trading Edge',.679,.542,.252,.129,'regular',white)
    elif part == 'frontFlap':
        b.clear(white)
        gr(b,.5,.487,.797,.778,black,red)
        b.rect(0,.017,1,.046,black)
    elif part == 'rearEnd':
        b.clear(white)
        pin(b,[(.03,.024),(.978,.024)],charcoal,.024)
        playngo(b,.453,.182,.721,.148)
        b.word('SINGHA',.494,.546,.662,.094,'serif',black,stretch=True)
        b.word('CORPORATION',.495,.624,.601,.038,'regular',black,stretch=True)
        # Gold-lion sponsor in its black-and-white race trim.
        icon(b,.487,.38,.38,.209,(
            ((.083,.116),(.28,.019),(.401,.104),(.392,.277),(.507,.406),(.769,.327),
             (.913,.444),(.819,.652),(.61,.634),(.528,.734),(.352,.469),(.247,.396),(.185,.273),(.028,.233)),
            ((.339,.493),(.459,.626),(.293,.931),(.121,.918),(.204,.838),(.215,.579)),
            ((.687,.601),(.807,.516),(.889,.934),(.721,.974),(.742,.813),(.637,.708)),
            ((.766,.393),(.695,.251),(.766,.132),(.963,.034),(.794,.251),(.925,.336),(.864,.541)),
        ),black)
        b.rect(0,.934,1,1,charcoal)
    elif part == 'flap':
        b.clear(red)
        haas(b,.5,.481,.918,.792,white)
    elif part == 'flapRear':
        b.clear(white)
        haas(b,.5,.411,.855,.668,red)
    elif part == 'rearWing':
        b.clear(red)
        b.rect(0,.924,1,1,charcoal)
    else:
        return False
    return True


def mcl40(b, part, d, c):
    orange, grey, cyan, dark = d.art['colors']
    teal = '#006975'
    if part == 'pod':
        wash(b,[(0,grey),(.782,dark)])
        b.path([(0,0),(.128,.016),(.396,.741),(.263,.707),(.168,.621),(0,.814)],orange)
        b.path([(.598,0),(1,0),(1,.491),(.753,.532)],orange)
        b.path([(0,.736),(.406,.843),(.803,.545),(1,.447),(1,1),(0,1)],CARBON)
        mastercard(b,.405,.529,.134,.243)
        okx(b,.589,.441,.146,.137,PAPER)
        b.word('VELO',.823,.336,.149,.143,'black',dark,angle=7,stretch=True)
        b.word('Team',.935,.621,.043,.045,'bold',PAPER)
        b.word('Bahrain',.935,.664,.076,.039,'regular',PAPER)
    elif part == 'deck':
        b.clear(dark)
        b.path([(0,0),(.122,0),(.047,.425),(.294,.897),(.227,.883),(0,.671)],orange)
        b.path([(.678,.022),(.748,.031),(.884,.263),(.954,.659),(1,.706),
                (1,1),(.814,1),(.77,.924),(.875,.783),(.839,.362)],orange)
        pin(b,arc((.202,.627),(.45,.917),(.811,.746),(.836,.352)),'#44444B',.022)
        b.word('FxPro',.908,.844,.089,.061,'regular',dark)
    elif part in ('cover','fin'):
        if part == 'fin':
            b=Fin(b,d)
        b.clear(grey)
        b.path([(-.18,0),(-.118,0),(.476,.996),(-.18,.996)],orange)
        b.path([(.532,0),(1,0),(1,1),(.883,1),(.711,.554)],orange)
        b.path([(.501,0),(1,0),(1,.272),(.773,.289),(.619,.211)],teal)
        b.word('allwyn',.776,.158,.181,.077,'round',PAPER,stretch=True)
        b.word('Gemini',.586,.578,.309,.163,'regular',PAPER,stretch=True)
        spark(b,.378,.604,.102,.267)
        dell(b,.19,.838,.172,.143,dark)
        cisco(b,.881,.812,.103,.127,dark)
        b.oval(.857,.418,.026,.067,'#874521')
        b.oval(.857,.418,.023,.056,orange)
        b.word('E',.857,.413,.023,.077,'bold','#89441F')
    elif part == 'cockpit':
        b.clear(dark)
        b.path([(0,.228),(.17,.519),(.375,.377),(.817,.319),(1,.551),(1,1),(0,1)],orange)
        b.word('freshworks',.278,.234,.251,.099,'regular',PAPER)
        b.word('FxPro',.76,.248,.186,.126,'bold',PAPER)
        cisco(b,.164,.726,.094,.36,dark)
    elif part == 'tub':
        b.clear(dark)
        b.path([(0,0),(.828,0),(.687,.389),(.447,.629),(0,.623)],orange)
        b.path([(0,.303),(.274,.325),(.333,.512),(.082,.529),(0,.433)],'#101A42')
        b.word('RICHARD MILLE',.16,.209,.242,.085,'bold',dark,stretch=True)
        b.word('DP WORLD',.166,.389,.198,.056,'bold',PAPER,stretch=True)
        pin(b,[(.015,.347),(.032,.425),(.056,.352)],cyan,.024)
        b.word('Jack Daniels',.839,.48,.145,.17,'elegant',PAPER)
    elif part == 'nose':
        b.clear(orange)
        b.path([(0,.741),(.224,.738),(.5,.776),(.781,.738),(1,.743),(1,1),(0,1)],dark)
        b.path([(.247,0),(.352,.044),(.498,.058),(.657,.044),(.759,0)],dark)
        b.rect(.317,.218,.683,.255,'#7E4A1A')
        b.rect(.329,.221,.671,.252,orange)
        b.word('Hilton',.5,.235,.293,.022,'serif',dark)
        b.word('FOR THE STAY',.5,.269,.288,.011,'regular',dark)
        b.word(d.number,.5,.347,.443,.113,'regular',grey,stretch=True)
        b.path([(.416,.435),(.50,.416),(.582,.435)],dark)
        b.rect(.494,.435,.506,.483,dark)
        panel_seams(b,(.183,.45))
        dell(b,.5,.526,.614,.042,dark)
        b.word('Deloitte.',.5,.585,.607,.026,'black',dark,stretch=True)
        b.word('webex',.5,.623,.639,.026,'regular',dark,stretch=True)
        b.word('by CISCO',.5,.645,.215,.008,'regular',dark)
        b.word('rubrik',.5,.669,.531,.022,'regular',dark,stretch=True)
        b.word('DEWALT',.5,.704,.53,.019,'black',dark,stretch=True)
        supplier(b,.5,.734,.482,.017,dark)
        spark(b,.5,.812,.575,.087)
        arrow(b,.5,.918,.446,.053,orange)
    elif part == 'frontEnd':
        b.clear(dark)
        b.path([(0,0),(1,0),(1,.806),(.404,.82),(.189,.391)],orange)
        workday(b,.668,.553,.455,.299,dark,dark)
        pin(b,[(.178,.86),(.57,.884),(.944,.858)],'#55402A',.02)
    elif part == 'frontWing':
        b.clear(dark)
        b.path([(.043,.506),(.87,.098),(.971,.114),(.923,.979),(.066,.937)],orange)
        b.word('ONEflight',.507,.592,.687,.276,'regular',dark,angle=5,stretch=True)
    elif part == 'frontFlap':
        b.clear(CARBON)
        mastercard(b,.441,.506,.241,.835)
    elif part == 'rearEnd':
        b.clear(dark)
        b.path([(0,0),(1,0),(.929,.489),(.743,.611),(0,.532)],orange)
        dropbox(b,.492,.246,.718,.146,dark)
        b.word('groq',.505,.665,.361,.081,'regular',PAPER,stretch=True)
        b.path([(.223,.634),(.279,.617),(.261,.65),(.289,.634),(.219,.714),(.236,.661),(.208,.672)],PAPER)
    elif part == 'rearWing':
        b.clear(orange)
        b.word('The New Money App',.5,.427,.822,.286,'regular',dark,stretch=True)
    elif part == 'flap':
        b.clear(orange)
        for x in (.215,.5,.785):
            okx(b,x,.494,.249,.519,dark)
    elif part == 'flapRear':
        b.clear(CARBON)
        b.word('McLaren',.48,.412,.631,.437,'fast',PAPER,stretch=True)
        arrow(b,.814,.243,.117,.226,orange)
    else:
        return False
    return True


def vcarb03(b, part, d, c):
    white, blue, yellow, dark = d.art['colors']
    red, electric, cash_green = '#ED0C23', '#0C328D', '#01CB42'
    if part == 'pod':
        wash(b,[(0,CARBON),(.41,dark),(.731,'#0B1221'),(1,dark)])
        b.path([(.007,.031),(.861,0),(1,.159),(.702,.635),(.262,.937),(.019,.69)],blue)
        pin(b,arc((.084,.283),(.156,.286),(.42,.293),(.684,.086)),electric,.03)
        # Long white teardrop, descending to the centre of the floor at the rear.
        top = arc((.167,.694),(.293,.269),(.786,.211),(.869,.006))
        bottom = arc((.843,.489),(.682,.878),(.323,.884),(.167,.694))
        b.path(top+[(.856,0),(.991,0),(.987,.186)]+bottom,white)
        b.word('VISA',.529,.497,.424,.328,'fast',blue,angle=11,stretch=True)
        pin(b,arc((0,.63),(.081,.618),(.101,.527),(.146,.429)),electric,.029)
        b.path([(.891,.48),(.971,.39),(1,.499),(1,.603)],dark)
    elif part == 'deck':
        b.clear(white)
        b.path([(0,0),(.591,0),(.35,.677),(.169,.891),(0,1)],blue)
        b.path([(0,.236),(.078,.132),(.235,.17),(.576,.032),(.288,.192),(.04,.523)],CARBON)
        pin(b,arc((.067,.862),(.172,.69),(.243,.695),(.337,.587)),electric,.061)
        b.path([(.778,.983),(.966,.716),(1,.427),(1,1)],blue)
        b.word('CONFLUENT',.691,.568,.244,.09,'regular',dark,stretch=True)
        b.oval(.844,.568,.017,.067,dark)
        b.oval(.844,.568,.014,.056,white)
        b.oval(.844,.568,.006,.029,dark)
        b.word('NordVPN',.866,.419,.107,.049,'bold',dark)
    elif part in ('cover','fin'):
        if part == 'fin':
            b=Fin(b,d)
        b.clear(white)
        b.path([(-.18,0),(.794,0),(.526,.197),(.196,.498),(-.097,.809),(-.18,.843)],dark)
        b.path(arc((-.12,.571),(.261,.841),(.342,.999),(.878,.996))+[(.864,1),(-.18,1)],blue)
        pin(b,arc((-.041,.757),(.14,.703),(.394,.991),(.438,.993)),electric,.042)
        b.oval(.832,.289,.295,.468,yellow)
        b.rect(.862,0,1,.538,yellow)
        bull(b,.529,.441,.611,.443,red,yellow,slope=.511)
        red_type(b,.524,.805,.297,.149,red)
        b.word('VISA',.856,.855,.085,.051,'fast',blue)
        b.word(d.number,.093,.58,.178,.184,'fast',red,PAPER,outline=8,stretch=True)
        ford(b,.172,.879,.127,.097,blue)
        b.word('RACING',.172,.958,.126,.041,'fast',white,stretch=True)
    elif part == 'cockpit':
        b.clear(white)
        b.path([(0,0),(.759,0),(.414,.12),(.076,.224)],blue)
        b.path([(0,.044),(.228,0),(.149,.242),(0,.343)],yellow)
        cash(b,.203,.541,.306,.151,dark,cash_green)
        b.word('dynatrace',.735,.601,.182,.111,'regular',dark)
        b.word('OCTAVE',.895,.59,.109,.106,'regular',dark)
    elif part == 'tub':
        b.clear(CARBON)
        b.path([(0,0),(.438,0),(.272,.217),(.204,.591),(0,.449)],white)
        b.path([(.231,0),(.776,0),(.669,.167),(.305,.247)],blue)
        b.word('HUGO',.118,.224,.183,.178,'black',red,stretch=True)
        mobil(b,.137,.619,.13,.076,white)
        b.path([(.668,0),(.815,0),(.872,.192),(.736,.315)],white)
        b.path([(.745,.044),(.964,.035),(.987,.241),(.762,.553)],yellow)
        bull(b,.76,.345,.216,.484,red,yellow,-.105)
    elif part == 'nose':
        b.clear(white)
        pair(b,.5,.062,.676,.069,red,yellow)
        red_type(b,.5,.106,.598,.033,red)
        b.word('VISA',.5,.161,.565,.043,'fast',blue,stretch=True)
        cash(b,.5,.211,.551,.029,dark,cash_green)
        tudor(b,.5,.262,.133,.037)
        b.word('TUDOR',.5,.302,.56,.026,'serif',dark,stretch=True)
        for side in (-1,1):
            b.path([(.5+.5*side,.289),(.5+.376*side,.463),(.5+.417*side,.696),
                    (.5+.5*side,.757)],blue)
            b.path([(.5+.5*side,.683),(.5+.436*side,.706),(.5+.5*side,.728)],red)
        panel_seams(b,(.383,.505))
        b.word(d.number,.5,.426,.636,.089,'fast',blue,stretch=True)
        b.word('VISA',.5,.547,.674,.042,'fast',dark,stretch=True)
        cash(b,.5,.592,.684,.029,dark,dark)
        b.word('dynatrace',.5,.626,.708,.023,'regular',dark,stretch=True)
        b.word('OCTAVE',.5,.654,.672,.02,'bold',dark,stretch=True)
        supplier(b,.5,.68,.622,.022,dark)
        b.rect(.312,.705,.688,.74,dark)
        b.rect(.336,.708,.665,.736,white)
        b.word('NEFT',.5,.721,.26,.017,'black',dark)
        b.path([(0,.766),(.205,.787),(.773,.787),(1,.766),(1,.971),(.74,.988),
                (.26,.988),(0,.971)],yellow)
        for s in (-1,1):
            b.path([(.5+.5*s,.733),(.5+.331*s,.765),(.5+.203*s,.789),(.5+.275*s,.834),
                    (.5+.5*s,.858)],red)
            pin(b,[(.5+.45*s,.795),(.5+.31*s,.811)],yellow,.0026)
        b.path([(0,.951),(.181,.974),(.697,.981),(1,.948),(1,1),(0,1)],CARBON)
        ford(b,.5,.938,.356,.023,blue)
        b.word('RACING',.5,.958,.334,.012,'bold',dark,stretch=True)
    elif part == 'frontEnd':
        b.clear(white)
        b.path([(0,0),(1,0),(1,.316),(.715,.169),(0,.123)],blue)
        b.path([(0,.83),(.448,.852),(1,.806),(1,1),(0,1)],dark)
        b.word('Cash App',.492,.484,.694,.218,'bold',dark,stretch=True)
    elif part == 'frontWing':
        b.clear(CARBON)
        b.path([(0,.01),(.982,0),(.941,.48),(.026,.38)],white)
        red_type(b,.496,.224,.606,.269,red)
        cash(b,.51,.723,.682,.332,white,cash_green)
    elif part == 'frontFlap':
        b.clear(white)
        b.rect(0,.928,1,1,dark)
        b.word('HUGO',.49,.453,.627,.686,'black',red,stretch=True)
    elif part == 'rearEnd':
        b.clear(CARBON)
        b.path([(0,0),(1,0),(.881,.122),(.271,.082),(0,.087)],blue)
        b.word('VISA',.522,.202,.374,.082,'fast',white,stretch=True)
        b.word('RB',.511,.349,.42,.171,'fast',white,stretch=True)
        pair(b,.521,.496,.544,.155,white,white)
        cash(b,.507,.604,.384,.06,white,white)
        b.word('HUGO',.512,.737,.408,.062,'black',white)
    elif part == 'rearWing':
        b.clear(CARBON)
        cash(b,.5,.506,.741,.79,white,cash_green)
    elif part == 'flap':
        b.clear(white)
        b.word('T U D O R',.5,.481,.536,.596,'serif',dark,stretch=True)
        for x in (.141,.859):
            tudor(b,x,.473,.101,.648)
    elif part == 'flapRear':
        b.clear(CARBON)
        cash(b,.5,.412,.711,.617,white,cash_green)
    else:
        return False
    return True
