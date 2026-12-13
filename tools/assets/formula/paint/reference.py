"""Four worked examples. All markings are original paths or locally typeset."""
from livery import pin, ribbon, contrast
from math import pi, cos, sin


def reference(b,part,d,c,l,alternate=False):
    return {'1988-ags-jh23':jh23,'1996-benetton-b196':b196,'2011-virgin-mvr-02':mvr02,
            '2026-williams-fw48':fw48}[d.id](b,part,d,c,l)


def jh23(b,part,d,c,l):
    gold=c['second']
    ink='#0A1226'
    ivory='#FAF0D8'
    b.clear(ink) if part in ('pod','tub','cockpit','frontWing','frontEnd','nose','deck','cover') else None
    if part=='pod':
        b.rect(0,.122,1,.155,gold)
        b.word('FINANCIÈRE',.516,.394,.274,.122,'serif',gold,stretch=True)
        b.word('ROBUR',.516,.629,.265,.279,'serif',gold,stretch=True)
        b.rect(.378,.479,.655,.488,gold)
        b.word('14',.876,.574,.094,.291,'black',gold,stretch=True)
        b.word('GROUPE',.227,.719,.068,.054,'condensed',ivory)
    elif part=='tub':
        b.oval(.115,.465,.067,.135,gold)
        b.oval(.115,.465,.061,.101,ink)
        b.word('T.A.T.',.115,.468,.096,.156,'black',gold)
        b.word('TURBO EXPRESS',.114,.654,.119,.052,'fast',ivory)
        b.word('ROB U R',.11,.785,.075,.059,'black',gold)
        pin(b,[(0,.089),(.48,.098),(.87,.194),(1,.332)],gold,.013)
    elif part=='cockpit':
        b.word('P. STREIFF',.219,.504,.203,.179,'fast',gold)
        for i,col in enumerate(('#254FA9',ivory,'#EE3322')):
            b.rect(.015+i*.021,.39,.036+i*.021,.603,col)
    elif part=='deck':
        pin(b,[(0,.943),(1,.952)],gold,.023)
    elif part=='cover':
        b.rect(.407,.16,.99,.774,gold)
        b.word('BOUYGUES',.70,.47,.441,.263,'black',ink)
    elif part=='nose':
        b.oval(.5,.113,.322,.049,gold)
        b.word('DUNLOP',.5,.112,.515,.044,'fast',ivory)
        b.path([(.193,.256),(.245,.211),(.359,.198),(.641,.198),(.755,.211),
                (.807,.256),(.879,.854),(.795,.94),(.5,.964),(.205,.94),(.121,.854)],gold)
        b.word('elf',.50,.558,.61,.094,'black',ink,stretch=True)
        b.word('14',.50,.801,.574,.095,'black',ink,stretch=True)
        b.rect(.32,.33,.68,.336,'#C07724')
        b.oval(.5,.978,.124,.012,'#E55718')
    elif part=='frontEnd':
        b.word('TENNEH',.484,.509,.436,.152,'narrow',gold)
        b.word('FORD COSWORTH',.531,.777,.679,.094,'fast',gold)
        b.rect(.04,.878,1,.914,gold)
    elif part=='frontWing':
        b.word('Turbo EXPRESS',.51,.546,.65,.309,'fast',gold)
        b.rect(0,.046,1,.061,gold)
    elif part=='flap':
        b.rect(.074,.05,.926,.90,ivory)
        b.word('BOUYGUES',.5,.49,.791,.569,'black',ink,stretch=True)
    elif part in ('rearWing','rearLogo'):
        pass
    elif part=='rearEnd':
        b.clear(gold)
        b.rect(0,.078,1,.238,ink)
        b.word('Turbo',.464,.161,.616,.089,'fast',gold)
        b.word('elf',.492,.384,.712,.201,'black',ink)
        b.word('14',.48,.667,.622,.254,'black',ink)
    else:
        return False
    return True


def mvr02(b,part,d,c,l):
    red,black,white,_=d.art['colors']
    if part=='nose':
        b.clear(red)
        b.path([(.028,0),(.972,0),(.991,1),(.009,1)],white)
        b.path([(.083,0),(.917,0),(.952,.772),(.937,.825),(.063,.825),(.048,.772)],black)
        b.oval(.5,.485,.326,.065,white)
        b.oval(.5,.485,.319,.063,black)
        b.word('24',.5,.486,.534,.097,'fast',white,stretch=True)
        b.word('Quantel',.5,.614,.572,.045,'black',white)
        b.word('Q',.502,.744,.423,.094,'round',white)
        b.word('Virgin',.5,.911,.594,.062,'elegant',red,angle=11)
        for t in (.26,.68):
            b.rect(.02,t,.98,t+.001,'#101013')
            for x in (.12,.88):
                b.oval(x,t-.012,.009,.002,'#a4a8aa')
    elif part=='tub':
        b.clear(red)
        boundary=[(0,.866),(.167,.843),(.326,.836),(.539,.734),(.696,.594),(.979,.31),(1,.291)]
        b.path(boundary+[(1,1),(0,1)],black)
        pin(b,boundary,white,.046)
        b.path([(.633,0),(1,0),(1,.277),(.729,.181)],white)
        b.word('Quantel',.629,.45,.124,.12,'bold',white)
    elif part=='cockpit':
        b.clear(red)
        b.word('NIVEN',.646,.419,.173,.129,'narrow',white)
        b.word('Virgin',.419,.533,.137,.14,'elegant',white)
    elif part=='pod':
        b.clear(black)
        ribbon(b,lambda u:.048+.81*u**15,0,-1,white)
        ribbon(b,lambda u:.012+.716*u**14,0,-1,red)
        b.word('Cosworth',.184,.78,.149,.073,'elegant','#a8abae')
    elif part=='deck':
        b.clear(black)
        b.path([(.755,0),(1,0),(1,1),(.936,1),(.898,.303),(.775,.22)],white)
        b.path([(.778,0),(1,0),(1,1),(.963,1),(.927,.238),(.795,.139)],red)
        b.word('US Total',.476,.311,.217,.089,'bold',white)
    elif part=='cover':
        b.clear(black)
        path=[(0,.898),(.137,.686),(.345,.462),(.568,.304),(.677,.318),(.791,.541),(.935,.67),(1,.707)]
        b.path([(0,0),(1,0)]+path[::-1],red)
        pin(b,path,white,.043)
        b.word('MARUSSIA',.599,.731,.471,.131,'fast',white,stretch=True)
        b.word('UST Global',.573,.907,.229,.093,'bold',white)
        b.rect(.859,.135,.994,.313,white)
        b.word('CSC',.919,.225,.124,.129,'black',red)
        b.oval(.323,.74,.032,.114,'#994231')
    elif part=='fin':
        b.clear(red)
        b.rect(.631,.169,.947,.418,white)
        b.word('CSC',.788,.286,.28,.181,'black',red)
    elif part=='rearEnd':
        b.clear(black)
        b.rect(0,0,1,.28,red)
        b.word('QNET',.492,.182,.858,.139,'bold',white)
        b.path([(.19,.109),(.257,.15),(.39,.133),(.226,.188)],'#ee9223')
        b.word('Quantel',.484,.41,.867,.11,'round',white)
        b.word('24',.412,.713,.324,.163,'fast',red)
    elif part in ('flap','flapRear'):
        b.clear(red)
        b.word('Virgin',.498,.454,.54,.734,'elegant',white,angle=5,stretch=True)
    elif part=='frontWing':
        b.clear(black)
        b.path([(0,.559),(.777,.47),(1,.705),(1,1),(.03,1)],red)
        b.word('QNET',.5,.314,.548,.278,'bold',white)
    elif part=='frontEnd':
        b.clear(black)
        b.word('QNET',.476,.55,.749,.381,'bold',white)
        b.rect(0,.93,1,.965,red)
    else:
        return False
    return True


def fw48(b,part,d,c,l):
    blue='#144BA8'
    white='#F9F9F5'
    cyan='#21C6F0'
    charcoal='#101521'
    navy='#09195D'
    if part=='pod':
        b.clear(charcoal)
        outline=[(.21,.573),(.245,.463),(.348,.326),(.613,.349),(.772,.443),(.628,.573),(.52,.632),(.322,.635)]
        b.path(outline,white)
        pin(b,outline+outline[:1],blue,.014)
        tide=[(.57,.249),(.715,.281),(.842,.379),(.997,.371),(1,0),(.382,0),(.139,.192),(.333,.234)]
        b.path(tide,cyan)
        pin(b,[(.156,.184),(.385,.197),(.545,.215),(.76,.272),(.935,.301)],'#00769c',.015)
        b.path([(0,0),(.995,0),(.995,.027),(.732,.119),(.569,.1),(.245,.054),(.04,.211)],blue)
        b.word('KOMATSU',.483,.472,.354,.152,'black',navy,stretch=True)
        b.word('BARCLAYS',.805,.158,.246,.096,'serif',white,stretch=True)
        b.oval(.17,.327,.036,.101,white)
        b.oval(.17,.327,.034,.093,'#E47629')
        b.rect(.128,.30,.209,.35,white)
        b.word('Gulf',.17,.325,.061,.055,'round',navy)
    elif part=='deck':
        b.clear(blue)
        b.path([(0,.89),(.36,.86),(.51,.845),(1,.73),(1,1),(0,1)],cyan)
        b.path([(0,0),(.23,.081),(.427,.194),(.591,.089),(.929,0)],navy)
        b.word('W',.785,.55,.158,.26,'fast',white)
    elif part=='tub':
        b.clear(charcoal)
        b.path([(0,0),(1,0),(1,.36),(.674,.218),(.143,.147),(0,.176)],blue)
        b.word('Stephens',.137,.437,.193,.178,'round','#ccd2d8')
        b.word('betway',.738,.53,.133,.167,'bold',white)
        b.word('FX',.69,.314,.047,.115,'fast',white)
    elif part=='nose':
        b.clear(blue)
        for s in (-1,1):
            b.path([(.5+s*.451,0),(.5+s*.50,0),(.5+s*.50,1),(.5+s*.395,.918)],navy)
            pin(b,[(.5+s*.456,.064),(.5+s*.449,.682),(.5+s*.383,.913),(.5,.963)],cyan,.0026)
        b.path([(.324,.238),(.434,.126),(.594,.239)],white)
        b.path([(.493,.154),(.566,.074),(.699,.239),(.634,.239)],white)
        b.word(d.number,.5,.426,.59,.117,'fast',white,stretch=True)
        b.word('Kraken',.5,.535,.47,.031,'bold',white)
        b.oval(.5,.704,.125,.032,white)
        b.oval(.5,.704,.113,.029,'#E47629')
        b.rect(.365,.697,.636,.711,white)
        b.word('Gulf',.5,.705,.183,.015,'black',navy)
        b.word('Stephens',.499,.855,.57,.028,'thin',white)
        b.rect(0,.975,1,1,white)
    elif part=='cover':
        b.clear(blue)
        b.path([(0,0),(1,0),(1,.344),(.722,.343),(.548,.563),(.13,.689),(0,.643)],navy)
        b.path([(.703,0),(1,0),(1,.462),(.727,.437)],charcoal)
        b.rect(.896,0,1,.476,'#CE773F')
        b.word('DURACELL',.805,.289,.174,.071,'black',white)
        b.word('ATLASSIAN',.544,.728,.431,.139,'bold',white,stretch=True)
        b.path([(.159,.797),(.208,.591),(.258,.791)],white)
        b.path([(.228,.549),(.251,.466),(.315,.791),(.273,.791)],white)
        b.word('KRAKEN',.869,.669,.172,.074,'bold',white)
        b.word('Claude',.871,.773,.133,.079,'serif',white)
        pin(b,[(0,.923),(.136,.855),(.392,.865),(.961,.892)],cyan,.012)
    elif part=='fin':
        b.clear(blue)
        b.path([(0,.23),(.31,.296),(.611,.179),(.316,.435),(0,.57)],navy)
    elif part=='cockpit':
        b.clear(blue)
        b.word('Stephens',.28,.53,.25,.13,'thin',white)
    elif part=='frontEnd':
        b.clear(charcoal)
        b.word('betway',.554,.477,.527,.203,'bold',white)
        b.word('JACKPOT CITY',.479,.728,.559,.122,'thin',white)
        pin(b,[(0,.945),(.686,.96),(1,.872)],navy,.023)
    elif part=='frontWing':
        b.clear(charcoal)
        b.rect(0,0,1,.424,white)
        b.word('BARCLAYS',.511,.216,.728,.297,'serif',blue)
        b.word('JACKPOT CITY',.499,.703,.671,.243,'bold',white)
    elif part=='rearEnd':
        b.clear('#254E99')
        b.path([(0,.358),(.999,.294),(1,1),(0,1)],white)
        b.word('KOMATSU',.501,.205,.817,.092,'black',white,stretch=True)
    elif part=='flapRear':
        b.clear(blue)
        b.word('BARCLAYS',.492,.461,.719,.536,'serif',white)
    else:
        return False
    return True


def b196(b,part,d,c,l):
    pale='#79B9DF'
    blue='#1B335D'
    white=c['base']
    green='#12834F'
    def packet(x,y,w,h):
        b.word('MILD',x,y-h*.249,w*.758,h*.435,'serif',white,blue,outline=8,stretch=True)
        b.word('SEVEN',x,y+h*.251,w,h*.423,'serif',white,blue,outline=8,stretch=True)
    if part=='pod':
        b.clear(blue)
        outline=[(.277,.359),(.337,.162),(.698,.154),(.715,.199),(.714,.789),(.23,.77),(.218,.657)]
        b.path(outline+outline[:1],green)
        pin(b,outline+outline[:1],white,.012)
        for i,word in enumerate(('BENETTON','SPORTSYSTEM')):
            b.word(word,.483,.367+i*.241,.382,.183,'condensed',white,stretch=True)
        packet(.856,.395,.213,.4)
        b.word('COMPAQ',.62,.832,.136,.069,'black',white)
        b.word('Rayon',.458,.832,.117,.068,'elegant',white)
        b.word('Brembo',.338,.833,.086,.06,'bold',white)
        b.rect(.729,0,.739,.93,white)
    elif part=='deck':
        b.clear(blue)
        b.path([(0,.14),(.363,.09),(.484,.14),(.305,.636),(.053,.791)],'#F7D040')
        pin(b,[(.08,.835),(.347,.634),(.493,.304)],'#DB2622',.051)
        b.path([(.488,.535),(.693,.827),(.716,.565),(.514,.209)],green)
        b.rect(.731,0,1,.67,white)
        b.rect(.738,.668,1,.7,pale)
    elif part=='cover':
        b.clear(blue)
        b.path([(.531,.004),(1,.004),(1,.371),(.582,.404)],pale)
        b.path([(.737,.025),(.937,.025),(.997,.114),(.98,.369),(.685,.362)],white)
        packet(.646,.486,.346,.371)
        b.word('RENAULT',.466,.821,.29,.145,'serif',white)
        b.word('elf',.728,.816,.122,.177,'black',white)
        b.oval(.643,.798,.017,.063,'#EA2C26')
        b.path([(.873,.865),(.978,.674),(1,.698),(1,1),(.818,1)],white)
    elif part=='tub':
        b.clear(white)
        b.path([(0,.738),(.25,.843),(.326,1),(0,1)],blue)
        b.path([(.286,0),(1,0),(1,1),(.185,1)],blue)
        b.path([(.348,0),(1,0),(1,1),(.259,1)],pale)
        b.path([(.958,0),(1,0),(1,1),(.97,1)],'#DE342C')
        packet(.742,.441,.188,.412)
        b.word('APE',.885,.656,.084,.173,'narrow',white)
    elif part=='sill':
        b.clear(white)
        b.rect(0,.592,1,1,blue)
        b.word('KINGFISHER',.45,.269,.793,.251,'serif','#7B273D',stretch=True)
        b.rect(.226,.419,.618,.551,'#ECC34C')
        b.word('PREMIUM',.425,.481,.328,.085,'narrow',blue)
        b.word('HYPE',.427,.778,.604,.253,'fast',white,stretch=True)
    elif part=='nose':
        b.clear(pale)
        b.path([(0,0),(1,0),(1,.351),(0,.351)],white)
        b.path([(0,.27),(.5,.307),(1,.27),(1,.349),(.5,.383),(0,.349)],blue)
        b.rect(0,.945,1,1,'#EA2524')
        b.word('3',.5,.558,.548,.181,'fast',blue,white,outline=6,stretch=True)
        b.word('elf',.5,.756,.386,.044,'black',blue)
        b.word('MILD SEVEN',.5,.858,.71,.039,'serif',white,blue,outline=5)
        b.oval(.5,.178,.097,.021,'#D9B124')
    elif part=='cockpit':
        b.clear(white)
        b.word('United Colors of Benetton',.392,.526,.588,.186,'serif',blue)
    elif part=='frontWing':
        b.clear(blue)
        b.path([(0,0),(1,0),(1,.71),(.045,.816)],pale)
        b.word('MILD SEVEN',.5,.423,.765,.426,'serif',white,blue,outline=8)
    elif part=='frontEnd':
        b.clear(blue)
        b.word('MILD SEVEN',.5,.58,.76,.345,'serif',white)
    elif part=='rearEnd':
        b.clear(blue)
        b.oval(.479,.323,.408,.144,'#4A6BAC')
        b.word('magneti',.469,.291,.566,.071,'fast',white)
        b.word('MARELLI',.46,.363,.574,.061,'fast',white)
        b.word('3',.487,.622,.377,.206,'fast',white)
    else:
        return False
    return True
