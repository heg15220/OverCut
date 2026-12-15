"""2026 active front wings, exposed rims and shorter wheelbase.
Reference photographs, chassis descriptions and event variants live in research/modern/2026.json.
"""
from livery import pin
from paint.modern.projection import flank
from paint.modern.trim import trim
from paint.modern.charging import bull, cash, ford, mobil, pair, red_type, tudor
from paint.modern.marks import (CARBON, PAPER, alpine, arc, arrow, bwt, eni, icon,
                                haas, ic, msc, panel_seams, playngo, row, stag, supplier,
                                cisco, dell, dropbox, mastercard, okx, spark, usa,
                                valvoline, wash, wings, workday)


def draw(b, part, d, c, l, alternate):
    if trim(b,part,d,c):
        return True
    painter = {
        'alpine': a526,
        'aston-martin': amr26,
        'haas': vf26,
        'mclaren': mcl40,
        'racing-bulls': vcarb03,
        'williams': fw48,
    }.get(d.team)
    if not painter or not painter(b,part,d,c):
        return False
    if part=='cockpit':
        # The safety cell continues down to the underside ahead of the
        # radiators. Do not smear the last coloured texel down the bulkhead.
        b.path([(0,.864),(.311,.851),(.595,.77),(.861,.686),(1,.744),
                (1,1),(0,1)],'#0C0D10')
    return True


def a526(b, part, d, c):
    blue, pink, light, dark = d.art['colors']
    ink, cobalt = '#081636', '#03286E'
    rose = '#FC5BB0'
    if part in ('pod','deck','cover','fin'):
        flank(b,part,d,enstone,split=True)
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
    if part in ('pod','deck','cover','fin'):
        flank(b,part,d,silverstone,split=True)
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
        stag(b,.371,.342,.314)
        b.word('GLENFIDDICH',.391,.602,.524,.122,'regular',PAPER,stretch=True)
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
    if part in ('pod','deck','cover','fin'):
        flank(b,part,d,banbury,split=True)
        if part == 'deck':
            # Run the red keyline through the channel inside the slots.
            # The VF-26's downwash would split a side projection in three.
            b.path([(.222,0),(.415,.763),(.603,.811),(.941,.83),(1,.21),(1,0)],white)
            pin(b,arc((.235,.008),(.422,.177),(.704,.246),(.843,.068)),red,.044)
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
        b.word('HaasTooling',.45,.541,.394,.149,'fast',darkred,stretch=True)
        b.path([(.621,.631),(.768,.594),(.721,.65),(.737,.709)],red)
    elif part == 'frontWing':
        b.clear(black)
        b.path([(0,.921),(1,.762),(1,1),(0,1)],white)
        ic(b,.388,.448,.332,.397,white)
        b.word('Your',.608,.381,.098,.123,'regular',white)
        b.word('Trading Edge',.679,.542,.252,.129,'regular',white)
    elif part == 'frontFlap':
        b.clear(white)
        # Unequal wedges on the two active leaves. No large GR along the
        # leading face, which is white with a swept red and black line.
        b.path([(0,0),(.641,.49),(.889,.624),(1,.713),(1,.91),(.743,.824),(.324,.686),(0,.223)],red)
        b.path([(0,.075),(.402,.395),(.462,.455),(.301,.39),(.034,.719),(0,.804)],black)
        b.path([(.347,0),(.661,.162),(.747,.283),(.556,.253),(.337,.102)],black)
        b.path([(.27,0),(.566,.223),(.379,.445),(.301,.381),(.422,.253),(.186,0)],red)
        b.rect(0,.005,1,.039,black)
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
    if part in ('pod','deck','cover','fin'):
        flank(b,part,d,woking,split=True)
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
        b.path([(0,0),(1,0),(1,.744),(.262,.771),(.052,.263)],orange)
        workday(b,.356,.401,.274,.197,dark,dark)
        pin(b,[(.178,.86),(.57,.884),(.944,.858)],'#55402A',.02)
    elif part == 'frontWing':
        b.clear(dark)
        b.path([(.151,.321),(.766,.221),(.895,.226),(.867,.646),(.203,.755)],orange)
        b.word('ONEflight',.494,.474,.497,.216,'regular',dark,angle=4,stretch=True)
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
        b.word('ETIHAD',.5,.436,.723,.634,'technical','#CFBE9A',stretch=True)
    else:
        return False
    return True


def vcarb03(b, part, d, c):
    white, blue, yellow, dark = d.art['colors']
    red, electric, cash_green = '#ED0C23', '#0C328D', '#01CB42'
    if part in ('pod','deck','cover','fin'):
        flank(b,part,d,faenza,split=True)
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
        b.word('Cash App',.343,.364,.434,.142,'bold',dark,stretch=True)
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


def fw48(b,part,d,c):
    from paint.modern.grove_22 import gulf,komatsu
    from paint.modern.grove import w_mark
    blue,white,cyan,carbon=d.art['colors']
    navy='#09195D'
    if part in ('pod','deck','cover','fin'):
        flank(b,part,d,grove,split=True)
    elif part=='tub':
        b.clear(carbon)
        b.path([(0,0),(1,0),(1,.233),(.612,.141),(.164,.089),(0,.148)],blue)
        pin(b,arc((0,.086),(.379,.131),(.814,.095),(1,.343)),cyan,.007)
        b.word('Stephens',.131,.331,.174,.139,'elegant','#D2D7E1')
        b.word('brillio',.114,.122,.082,.054,'regular',white)
        b.word('betway',.754,.49,.117,.128,'bold',white)
        b.word('FX',.69,.314,.047,.115,'fast',white)
    elif part=='nose':
        wash(b,[(0,navy),(.352,'#18459B'),(.691,blue),(1,'#0E429D')])
        for s in (-1,1):
            b.path([(.5+s*.451,0),(.5+s*.50,0),(.5+s*.50,1),(.5+s*.395,.918)],navy)
            pin(b,[(.5+s*.456,.064),(.5+s*.449,.682),(.5+s*.383,.913),(.5,.963)],cyan,.0026)
        atlassian(b,.5,.195,.407,.057,white)
        b.word('ATLASSIAN',.5,.251,.626,.024,'bold',white,stretch=True)
        b.word('BARCLAYS',.5,.321,.642,.032,'serif',white,stretch=True)
        b.word(d.number,.5,.412,.544,.104,'fast',white,stretch=True)
        gulf(b,.5,.511,.315,.058)
        panel_seams(b,(.35,.554))
        b.word('KOMATSU',.5,.584,.718,.022,'black',white,stretch=True)
        b.word('betway',.5,.625,.482,.023,'bold',white,stretch=True)
        b.word('brillio',.5,.683,.446,.022,'regular',white,stretch=True)
        b.word('V A S T',.542,.734,.316,.016,'regular',white,stretch=True)
        pin(b,[(.246,.725),(.329,.725),(.281,.744),(.246,.725),(.302,.725),(.278,.734)],white,.0017)
        b.word('KEEPER',.553,.785,.395,.016,'bold',white,stretch=True)
        b.oval(.294,.785,.041,.008,white)
        b.oval(.294,.785,.031,.006,navy)
        b.word('K',.294,.785,.042,.007,'bold',white,stretch=True)
        supplier(b,.5,.845,.566,.018)
        w_mark(b,.5,.921,.318,.023,white)
        lip=arc((.031,.843),(.039,.958),(.067,.961),(.5,.961))
        lip+=[(1-x,y) for x,y in reversed(lip)]
        pin(b,lip,'#BC7446',.007)
        pin(b,[(x,y-.004) for x,y in lip],white,.002)
    elif part=='cockpit':
        wash(b,[(0,navy),(.418,blue),(.817,'#1B88D7')])
        # Claude is on the narrow rim ahead of Kraken on the cowl.
        b.word('Claude',.198,.369,.251,.159,'serif',white,stretch=True)
        for u,v in ((.035,.056),(.045,0),(.026,-.074),(-.009,.064)):
            pin(b,[(.046-u*.48,.369-v*.64),(.046+u*.48,.369+v*.64)],'#EF8961',.011)
    elif part=='frontEnd':
        b.clear(carbon)
        b.word('betway',.39,.435,.352,.141,'bold',white,stretch=True)
        b.word('JACKPOT CITY',.393,.598,.452,.087,'regular',white,stretch=True)
        pin(b,[(0,.87),(.677,.91),(1,.791)],navy,.021)
    elif part=='frontWing':
        b.clear(carbon)
        pin(b,[(.105,.973),(.447,.939),(.795,.942),(.973,.961)],'#8E9BB9',.016)
    elif part=='frontFlap':
        b.clear(carbon)
        atlassian(b,.554,.298,.186,.348,white)
        b.word('ATLASSIAN',.519,.754,.599,.211,'bold',white,stretch=True)
    elif part=='rearEnd':
        wash(b,[(0,'#1C52A7'),(.49,blue),(.729,navy)])
        b.path([(0,.347),(.999,.298),(1,1),(0,1)],white)
        komatsu(b,.462,.171,.798,.143)
    elif part=='rearWing':
        b.clear(carbon)
        b.rect(0,.945,1,1,navy)
    elif part=='flap':
        b.clear(carbon)
        b.word('ATLASSIAN',.503,.494,.862,.645,'bold',white,stretch=True)
    elif part=='flapRear':
        wash(b,[(0,'#087BCE'),(.576,'#1554AF'),(1,blue)])
        b.word('BARCLAYS',.517,.475,.72,.524,'serif',white,stretch=True)
        b.oval(.106,.481,.033,.194,white)
        b.oval(.115,.453,.02,.15,blue)
    else:
        return False
    return True


def enstone(b,d):
    blue,pink,light,dark=d.art['colors']
    ink,rose='#071A46','#FC65B5'
    if b.layer=='pod':
        wash(b,[(0,ink),(.24,'#07387F'),(.42,'#0876CB'),(.63,'#004DA8'),(.795,'#031A4B'),(1,dark)])
        heel=arc((.168,.631),(.198,.682),(.541,.794),(.698,.757))
        heel+=arc((.698,.757),(.789,.743),(.83,.477),(.983,.501))
        b.path(heel+[(1,1),(0,1)],CARBON)
        pin(b,heel,'#142B52',.006)
        bwt(b,.611,.603,.304,.214,rose,ink,angle=2)
        msc(b,.861,.496,.13,.083,light,blue)
        b.word('Delphi',.604,.797,.093,.044,'bold',light,stretch=True)
        row(b,'MISSION|TRAK RACER|JAAQ',.331,.537,.772,.023)
        b.word('ADA',.337,.662,.069,.043,'serif',light)
        b.word('COSMETICS',.337,.699,.063,.021,'regular',light)
        b.oval(.415,.599,.009,.018,rose)
        b.word('CHANGE',.415,.641,.057,.024,'black',light)
        b.word('WORLD',.415,.666,.048,.022,'bold',light)
        b.word('businessolver',.389,.735,.081,.017,'bold',light)
        b.word('CATO',.894,.302,.084,.061,'regular',light)
    else:
        wash(b,[(0,ink),(.31,blue),(.53,'#034D9B'),(.643,'#09233F'),(.876,CARBON)])
        line=arc((.108,.447),(.349,.263),(.484,.099),(.594,.008))
        b.path([(0,0),(.594,0)]+line[::-1]+[(0,.495)],ink)
        b.path([(0,.246),(.24,.134),(.183,.466),(.101,.68),(0,.783)],CARBON)
        b.word(d.number,.201,.272,.076,.064,'bold',light,angle=8,stretch=True)
        b.path([(.137,.453),(.269,.297),(.358,.376),(.431,.527),(.264,.51)],rose)
        alpine(b,.265,.42,.134,.173,light)
        eni(b,.474,.208,.195,.121,light)
        b.word('avature',.535,.355,.101,.034,'round',light,stretch=True)
        b.word('MODO',.638,.334,.041,.018,'bold',light)
        b.word('CASINO',.638,.356,.049,.017,'bold',light)
        b.oval(.592,.283,.01,.025,rose)
        b.oval(.592,.283,.008,.021,ink)
        b.word('E',.592,.283,.009,.026,'bold',rose)
        alpine(b,.626,.051,.041,.059,light)


def silverstone(b,d):
    green,charcoal,lime,dark=d.art['colors']
    teal,mint,signal='#004841','#069890','#E4F533'
    if b.layer=='pod':
        wash(b,[(0,teal),(.219,mint),(.352,'#17978F'),(.51,green),(.624,teal)])
        edge=arc((.16,.486),(.23,.438),(.357,.554),(.508,.51))
        edge+=arc((.508,.51),(.718,.474),(.76,.415),(.792,.513))
        b.path([(0,.48)]+edge+[(.84,.591),(.932,.502),(1,.527),(1,1),(0,1)],charcoal)
        pin(b,edge,'#567F80',.005)
        # Interleaved rows of increasingly large triangular flakes.
        for j in range(5):
            for i in range(30):
                u=.401+i*.0127+.0064*(j%2)
                v=.499-.099*(u-.401)-.023*j
                if u>.765+(v-.41)*.28:
                    continue
                m=.123+.881*((i+1)/30)**1.39
                h=.0202*m
                a=.0061*m
                b.path([(u-a,v+h*.34),(u,v-h*.79),(u+a,v+h*.34)],signal)
                b.path([(u,v+h*.38),(u+2*a,v+h*.38),(u+a,v+h*1.41)],lime)
        pin(b,arc((.534,.857),(.711,.78),(.774,.74),(.953,.692)),lime,.006)
        b.path([(.026,.756),(.427,.813),(.777,.798),(1,.676),(1,1),(0,1)],dark)
        b.word('aramco',.586,.598,.353,.137,'round',PAPER,angle=4,stretch=True)
        b.word('BOSS',.853,.54,.093,.059,'black',PAPER,stretch=True)
        b.word('aramco',.311,.576,.06,.02,'bold',PAPER)
        b.word('PROFORCE',.319,.619,.13,.04,'regular',PAPER,stretch=True)
        b.word('+',.391,.601,.015,.037,'bold','#00A8E9')
        row(b,'ELEMIS|public.com|UKG|MAREL|HRC|Peroni',.29,.707,.775,.023)
        b.word('MAADEN',.856,.249,.107,.041,'bold',PAPER)
        b.word('BOSS',.898,.344,.084,.047,'bold',PAPER)
    else:
        wash(b,[(0,teal),(.22,green),(.407,mint),(.537,green),(.736,teal)])
        line=arc((.066,.393),(.329,.221),(.455,.016),(.564,.017))
        b.path([(0,0),(.572,0)]+line[::-1]+[(0,.414)],'#041B1A')
        pin(b,line,'#11645C',.006)
        b.path([(.502,0),(.748,0),(.747,.161),(.654,.193),(.531,.103)],CARBON)
        b.word('CW  CoreWeave',.609,.074,.148,.037,'bold',PAPER,stretch=True)
        b.word('MAADEN',.459,.205,.171,.051,'bold',PAPER,stretch=True)
        icon(b,.461,.146,.069,.049,(
            ((0,.91),(.248,.08),(.415,.08),(.175,.91)),
            ((.313,.899),(.558,.08),(.743,.08),(.981,.899),(.766,.899),(.649,.406),(.542,.899)),
        ),PAPER)
        b.word('ASTON MARTIN',.317,.205,.139,.022,'regular',PAPER,angle=8)
        b.word('POWERED BY',.248,.367,.092,.019,'regular',PAPER,stretch=True)
        b.word('Honda',.248,.403,.133,.037,'bold',PAPER,stretch=True)
        valvoline(b,.278,.457,.138,.035)
        b.oval(.630,.289,.014,.032,PAPER)
        b.word('E',.630,.289,.015,.034,'bold','#DA252C')


def banbury(b,d):
    white,red,charcoal,black=d.art['colors']
    b.clear(white)
    if b.layer=='pod':
        lower=arc((.285,.813),(.446,.837),(.71,.767),(.943,.534))
        b.path([(0,.711)]+lower+[(1,.483),(1,1),(0,1)],charcoal)
        b.path([(0,0),(.262,0),(.37,.431),(.305,.797),(.197,1),(0,1)],black)
        haas(b,.618,.625,.436,.347,black,slope=.305)
        b.word('FIX',.864,.501,.042,.071,'narrow',black,stretch=True)
        b.word('NETWORK',.864,.548,.046,.017,'regular',black,stretch=True)
        b.word('COMMSCOPE',.916,.282,.088,.046,'regular',charcoal)
        b.word('ORION180',.896,.225,.083,.039,'fast',black)
        pin(b,arc((.108,.194),(.244,.246),(.522,.178),(.842,.109)),red,.008)
    else:
        b.path([(.514,0),(.75,0),(.69,.163),(.598,.176),(.577,.119)],red)
        b.word('RUCKUS',.574,.054,.084,.036,'bold',white,stretch=True)
        gr(b,.346,.225,.377,.269,black,red)
        b.oval(.575,.222,.011,.024,red)
        b.oval(.575,.222,.009,.02,white)
        b.word('E',.575,.221,.012,.026,'bold',red)
        b.path([(0,.389),(.266,.474),(.723,.365),(.719,.406),(.321,.523),(.104,.528)],red)
        pin(b,arc((.141,.405),(.362,.452),(.53,.387),(.75,.337)),black,.009)
        b.path([(0,.454),(.245,.498),(.377,.622),(.271,1),(0,1)],black)


def woking(b,d):
    orange,grey,cyan,dark=d.art['colors']
    if b.layer=='pod':
        wash(b,[(0,dark),(.32,grey),(.612,'#151820'),(.876,dark)])
        b.path([(0,.11),(.282,.313),(.597,.841),(.484,.736),(.347,.691),(0,.797)],orange)
        b.path([(.573,.044),(.821,.327),(1,.376),(1,.56),(.835,.585),(.76,.423)],orange)
        b.path([(0,.721),(.274,.879),(.443,.792),(.633,.756),(.823,.606),(.969,.53),
                (1,.533),(1,1),(0,1)],CARBON)
        pin(b,arc((.138,.551),(.424,.473),(.679,.435),(.861,.328)),'#525357',.004)
        mastercard(b,.602,.682,.084,.118)
        okx(b,.735,.589,.113,.082,PAPER)
        b.word('VELO',.853,.503,.109,.072,'black',dark,angle=7,stretch=True)
        b.word('Team',.897,.565,.034,.018,'bold',PAPER)
        b.word('Bahrain',.897,.586,.064,.019,'regular',PAPER)
        b.word('FxPro',.876,.347,.085,.038,'regular',dark)
    else:
        b.clear(grey)
        b.path([(0,0),(.067,0),(.464,.604),(.29,.571),(.189,.553),(0,.724)],orange)
        b.path([(.417,0),(.744,0),(.74,.455),(.649,.383),(.519,.165)],orange)
        b.path([(.375,0),(.758,0),(.758,.137),(.582,.143),(.484,.104)],'#006D76')
        b.word('allwyn',.592,.081,.099,.039,'round',PAPER,stretch=True)
        b.word('Gemini',.424,.234,.189,.089,'regular',PAPER,stretch=True)
        spark(b,.294,.261,.064,.139)
        dell(b,.244,.421,.11,.072,dark)
        cisco(b,.665,.361,.066,.056,dark)
        b.oval(.589,.208,.015,.048,'#914720')
        b.oval(.589,.208,.013,.043,orange)
        b.word('E',.589,.204,.014,.034,'bold','#89441F')


def faenza(b,d):
    white,blue,yellow,dark=d.art['colors']
    red,electric='#ED0C23','#0C328D'
    if b.layer=='pod':
        wash(b,[(0,CARBON),(.41,dark),(.731,'#0B1221'),(1,dark)])
        b.path([(.033,.023),(.944,0),(1,.319),(.792,.621),(.43,.861),(.111,.725)],blue)
        pin(b,arc((.241,.351),(.497,.318),(.707,.357),(.779,.306)),electric,.029)
        b.path([(.502,.088),(.962,.056),(1,.391),(.947,.563),(.763,.481),(.61,.361),(.501,.296)],white)
        ab=arc((.35,.747),(.451,.481),(.765,.526),(.916,.401))
        bc=arc((.895,.462),(.899,.581),(.816,.626),(.776,.73))
        ca=arc((.776,.73),(.682,.837),(.417,.841),(.35,.747))
        b.path(ab+bc+ca,white)
        b.word('VISA',.628,.679,.277,.168,'fast',blue,angle=11,stretch=True)
        pin(b,arc((.142,.629),(.223,.621),(.301,.527),(.347,.445)),electric,.018)
        b.path([(.893,.51),(.977,.409),(1,.462),(1,.597)],dark)
        b.word('CONFLUENT',.743,.298,.192,.042,'regular',dark,stretch=True)
        b.oval(.859,.301,.014,.033,dark)
        b.oval(.859,.301,.011,.025,white)
        b.oval(.859,.301,.005,.013,dark)
        b.word('NordVPN',.857,.197,.09,.024,'bold',dark)
    else:
        b.clear(white)
        b.path([(0,0),(.479,0),(.343,.135),(.182,.317),(.034,.371),(0,.361)],dark)
        b.path(arc((.007,.161),(.244,.43),(.381,.47),(.726,.513))+[(.724,1),(0,1)],blue)
        pin(b,arc((.081,.383),(.123,.405),(.281,.542),(.357,.578)),electric,.025)
        b.oval(.649,.146,.167,.224,yellow)
        b.rect(.61,0,.751,.263,yellow)
        bull(b,.465,.17,.351,.221,red,yellow,slope=.408)
        red_type(b,.434,.338,.163,.077,red)
        b.word('VISA',.651,.363,.067,.027,'fast',blue)
        b.word(d.number,.214,.228,.115,.098,'fast',red,PAPER,outline=8,stretch=True)
        ford(b,.252,.504,.092,.077,blue)
        b.word('RACING',.252,.56,.091,.022,'fast',white,stretch=True)


def grove(b,d):
    from paint.modern.grove_22 import gulf
    from paint.modern.grove import w_mark
    blue,white,cyan,carbon=d.art['colors']
    navy='#09195D'
    if b.layer=='pod':
        wash(b,[(0,blue),(.296,blue),(.39,'#2171C3'),(.513,navy),(.815,carbon)])
        wave=arc((.188,.493),(.392,.332),(.608,.359),(.957,.401))
        b.path(wave+[(1,.332),(1,.567),(.803,.614),(.623,.698),(.419,.615)],cyan)
        pin(b,wave,'#0C3C87',.012)
        high=arc((.209,.756),(.223,.46),(.421,.407),(.785,.622))
        low=arc((.785,.622),(.605,.767),(.406,.831),(.209,.756))
        b.path(high+low,white)
        pin(b,high,'#0C3365',.009)
        b.word('KOMATSU',.493,.672,.286,.103,'black',navy,stretch=True)
        b.word('BARCLAYS',.798,.489,.194,.069,'serif',white,stretch=True)
        b.oval(.672,.492,.014,.042,white)
        b.oval(.677,.486,.009,.031,cyan)
    else:
        wash(b,[(0,navy),(.314,'#0D3882'),(.492,blue),(.786,navy)])
        b.path([(.452,0),(.774,0),(.708,.21),(.622,.197),(.473,.23)],carbon)
        b.rect(.619,0,.74,.177,'#C77C4B')
        b.word('DURACELL',.546,.083,.123,.039,'black',white,stretch=True)
        # The blue light streaks turn into the upper pinstripe behind
        # the battery. Keep the main wordmark between the two keylines.
        blade=arc((.089,.289),(.197,.196),(.339,.048),(.459,.033))
        pin(b,blade,'#318ECB',.012)
        pin(b,[(u,v+.031) for u,v in blade],'#80C8F6',.008)
        pin(b,arc((.308,.178),(.419,.213),(.487,.204),(.533,.216)),'#BCE1F7',.011)
        pin(b,arc((.305,.23),(.403,.241),(.529,.228),(.631,.246)),'#589FE0',.016)
        b.word('ATLASSIAN',.363,.333,.286,.093,'bold',white,stretch=True)
        atlassian(b,.36,.176,.107,.144,white)
        b.word('kraken',.568,.325,.092,.044,'bold',white,stretch=True)
        pin(b,[(.065,.178),(.149,.177)],'#8DB4E6',.004)
        w_mark(b,.108,.217,.049,.043,'#92B3DE')
        pin(b,arc((.171,.496),(.264,.419),(.434,.451),(.692,.418)),cyan,.005)
        gulf(b,.236,.541,.052,.113)


def atlassian(b,x,y,w,h,ink):
    icon(b,x,y,w,h,(
        ((.03,.957),(.229,.429),(.294,.385),(.365,.457),(.566,.957)),
        ((.33,.253),(.452,.022),(.533,.022),(.97,.957),(.669,.957)),
    ),ink)
