"""FW44 at Spa, FW45 in the Kraken era and the blue/white FW46."""
from livery import pin
from paint.modern.marks import CARBON, PAPER, Spray, arc, icon, row, supplier, wash
from paint.modern.projection import flank
from paint.modern.trim import air_inlet, nose_hardware, two_line

RED='#EB213F'
AZURE='#36C2F6'
NAVY='#102252'


def v(b,x,y,w,h,ink):
    icon(b,x,y,w,h,(((.002,.073),(.219,.073),(.429,.51),(.337,.779)),
        ((.325,.913),(.531,.064),(.692,.064),(.74,.363),(.832,.057),
         (1,.057),(.734,.951),(.586,.95),(.548,.61),(.481,.912))),ink)


def gulf(b,x,y,w,h):
    blue='#102649'
    for k,color in ((1.02,blue),(.955,PAPER),(.88,'#F68930')):
        b.oval(x,y,w*.481*k,h*.481*k,color)
    for k,color in ((1.02,blue),(.977,PAPER)):
        b.oval(x,y,w*.522*k,h*.207*k,color)
    b.word('Gulf',x,y,w*.743,h*.258,'black',blue,stretch=True)


def komatsu(b,x,y,w,h):
    b.word('KOMATSU',x,y,w,h*.851,'black',PAPER,stretch=True)
    s=-1 if b.left else 1
    cx=x+w*s*.226
    b.rect(cx-w*.052,y-h*.635,cx+w*.052,y-h*.391,PAPER)


def kraken(b):
    violet='#6052C4'
    wash(b,[(0,'#42348D'),(.392,violet),(.827,'#5546B1'),(1,'#493F98')])
    for x in (0,.952):
        b.rect(x,0,x+.048,1,CARBON)
    b.oval(.171,.477,.078,.368,PAPER)
    b.rect(.093,.481,.249,.825,PAPER)
    for i in range(4):
        x=.123+.032*i
        b.rect(x-.007,.589,x+.007,.885,violet)
        b.oval(x,.588,.007,.034,violet)
    b.word('kraken',.591,.465,.619,.824,'regular',PAPER,stretch=True)


def protein(b,x,y,w,h,symbol=True):
    s=-1 if b.left else 1
    if symbol:
        icon(b,x-w*.443*s,y,w*.106,h,(((0,.009),(.428,.536),(.428,.964),(.067,.964)),
             ((1,.009),(.572,.536),(.572,.964),(.942,.964))),'#EE6334')
    b.word('MYPROTEIN',x+w*.064*s*symbol,y,w*(.854 if symbol else 1.),h*.828,'bold',PAPER,stretch=True)


def venture(b,x,y,w,h):
    s=-1 if b.left else 1
    b.word('Dorilton.',x,y-h*.217,w,h*.481,'bold',PAPER,stretch=True)
    b.word('Ventures',x-s*.146*w,y+h*.268,w*.705,h*.327,'regular',PAPER,stretch=True)


def wings_name(b,x,y,w,h,two=False):
    extent=.594 if two else 1
    start=x-w*.5
    b.word('W I L L I A M S',start+w*extent*.51,y,w*extent,h,'bold',PAPER,stretch=True)
    if two:
        b.word('R A C I N G',start+w*.817,y,w*.344,h,'bold',AZURE,stretch=True)


def versa(b,x,y,w,h):
    s=-1 if b.left else 1
    icon(b,x-s*.331*w,y,.313*w,h,(((0,.459),(.176,.296),(.5,.706),(.82,.296),
        (1,.459),(.499,1)),),'#1093CF')
    icon(b,x-s*.331*w,y,.313*w,h,(((.116,.132),(.256,.05),(.5,.422),(.76,.05),
        (.88,.132),(.5,.615)),),'#E51D36')
    two_line(b,('V E R S A','INTEGRITY GROUP'),x+s*.161*w,y,w*.632,h*.502,PAPER)


def fw44(b,d):
    blue,navy,sky,dark=d.art['colors']
    b.clear(dark)
    if b.layer=='pod':
        b.path([(0,.057),(1,0),(1,.406),(.754,.607),(.482,.706),(.301,.536)],navy)
        b.path([(.337,.499),(.568,.342),(.796,.399),(.631,.572),(.512,.753)],blue)
        b.path([(.452,.313),(.597,.505),(.366,.568)],'#2C62D1')
        venture(b,.691,.665,.177,.121)
        return
    b.path([(.032,.321),(.453,.08),(.627,.164),(.784,.211),(.956,.351),
            (.551,.728),(.382,.565),(.271,.47),(.036,.391)],navy)
    b.path([(.174,.333),(.381,.153),(.481,.047),(.632,.207),(.562,.721),
            (.417,.641)],blue)
    b.path([(.226,.329),(.378,.168),(.411,.348),(.36,.526)],'#3D78DD')
    b.path([(.517,.479),(.639,.204),(.717,.279),(.549,.581)],'#2757CB')
    line=[(.033,.346),(.479,.04),(.676,.248)]
    pin(b,line,sky,.026)
    pin(b,[(.079,.383),(.314,.424),(.411,.574)],sky,.035)
    pin(b,[(.079,.399),(.306,.449),(.401,.591)],RED,.014)
    for i in range(4):
        x=.284+.034*i
        pin(b,[(x-.065,.188),(x,.117),(x+.065,.168)],RED,.007)
    b.word(d.number,.199,.298,.061,.132,'bold',PAPER,stretch=True)
    b.word('LAVAZZA',.594,.079,.137,.055,'black',PAPER,stretch=True)
    v(b,.553,.267,.096,.134,AZURE)
    b.word('BANG & OLUFSEN',.584,.417,.114,.028,'regular',PAPER,stretch=True)


def fw45(b,d):
    blue,navy,sky,dark=d.art['colors']
    b.clear(navy)
    if b.layer=='pod':
        b.path([(0,.266),(.24,.278),(.351,.495),(.632,.432),(1,.522),(1,1),(0,1)],'#0C1C3C')
        b.path([(.234,.821),(.538,.445),(.738,.721),(.493,.828)],blue)
        b.path([(.486,.511),(.595,.397),(.741,.733)],'#1B3EA8')
        low=arc((.175,.819),(.559,.913),(.707,.726),(1,.688))
        pin(b,low,sky,.015)
        pin(b,low[12:22],RED,.014)
        venture(b,.543,.704,.137,.082)
        return
    b.path([(0,0),(.873,0),(.752,.235),(.646,.244),(.448,.039),(.13,.242)],dark)
    b.path([(.282,.172),(.456,.047),(.645,.243),(.437,.581)],'#173E9E')
    b.path([(.381,.108),(.497,.039),(.614,.191),(.493,.221)],blue)
    b.path([(.513,.424),(.676,.238),(.729,.409),(.726,.444)],'#2754BB')
    pin(b,[(.077,.292),(.444,.032),(.635,.243)],sky,.013)
    pin(b,[(.095,.256),(.337,.095)],RED,.008)
    b.path([(.172,.431),(.354,.472),(.373,.521),(.271,.505)],sky)
    b.path([(.23,.411),(.332,.436),(.354,.466),(.24,.448)],RED)
    b.word(d.number,.214,.319,.116,.103,'fast',PAPER,RED,outline=5,stretch=True)
    b.word('DURACELL',.605,.09,.124,.046,'bold',PAPER,stretch=True)
    v(b,.356,.281,.093,.132,AZURE)


def fw46(b,d):
    navy,blue,white,dark=d.art['colors']
    spray=Spray(b,dark)
    x,y,f=spray.x,spray.y,spray.transition
    spray.airbrush('#112751',f(.794,.169,y)*f(.119,.455,x))
    spray.airbrush('#113E92',f(.25,.68,x)*f(.696,.327,y)*f(.141,.298,y))
    spray.finish()
    if b.layer=='pod':
        sweep=arc((.181,.816),(.364,.777),(.537,.521),(.648,.43))
        back=arc((.829,.669),(.656,.856),(.475,.908),(.181,.816))
        b.path(sweep+[(.829,.669)]+back,blue)
        b.path([(.331,.81),(.641,.444),(.726,.493),(.538,.665)],'#2563D1')
        pin(b,sweep,white,.009)
        pin(b,back[21:],RED,.011)
        komatsu(b,.633,.685,.273,.099)
        # Lead brand sitting between the raised shoulder and front lip.
        protein(b,.782,.527,.185,.054)
        return
    b.path([(0,0),(.857,0),(.759,.105),(.565,.289),(.444,.068),(.112,.263)],dark)
    b.path([(.324,.196),(.475,.061),(.649,.234),(.497,.288)],navy)
    b.path([(.382,.184),(.471,.081),(.523,.149),(.411,.185)],blue)
    pin(b,[(.022,.278),(.459,.049),(.682,.281)],white,.012)
    pin(b,[(.263,.29),(.322,.247),(.442,.237),(.566,.236),(.731,.258)],'#D0E0EF',.005)
    b.word(d.number,.194,.287,.122,.102,'fast',white,stretch=True)
    b.word('DURACELL',.601,.084,.127,.046,'bold',white,stretch=True)
    gulf(b,.262,.48,.077,.169)


def nose(b,d):
    first=d.year==2022
    latest=d.year==2024
    blue=d.art['colors'][1 if latest else 0]
    wash(b,[(0,'#122560'),(.302,blue),(.681,'#224DB6'),(1,NAVY)])
    for s in (-1,1):
        a=.5+.5*s
        line=arc((.5+.406*s,.006),(.5+.414*s,.403),(.5+.492*s,.829),(.5+.318*s,.992))
        pin(b,line,RED,.0049)
        pin(b,[(u-s*.025,v) for u,v in line],PAPER if latest else AZURE,.0041)
        if first:
            b.path(line+[(a,1),(a,0)],CARBON)
    if first:
        b.path([(0,0),(1,0),(1,.323),(.5,.407),(0,.323)],CARBON)
        pin(b,[(0,.283),(.5,.369),(1,.283)],AZURE,.014)
        pin(b,[(0,.31),(.5,.396),(1,.31)],RED,.014)
        b.word(d.number,.5,.268,.321,.112,'bold',PAPER,stretch=True)
        for k,name in enumerate(('sensia','Acronis','LAVAZZA','SOFINA')):
            b.word(name,.5,.494+.087*k,.606,.03,'bold',PAPER,stretch=True)
        b.path([(0,.782),(.39,.847),(.66,.847),(1,.782),(1,1),(0,1)],CARBON)
    else:
        if not latest:
            pin(b,[(0,.183),(.5,.263),(1,.183)],AZURE,.014)
        b.word(d.number,.5,.343,.76,.101,'fast',PAPER,None if latest else RED,outline=6,stretch=True)
        nose_hardware(b,.407)
        gulf(b,.5,.531,.43,.075)
        if latest:
            komatsu(b,.5,.67,.653,.03)
            two_line(b,('INGENUITY','COMMERCE'),.5,.733,.654,.034,PAPER,'regular')
            b.word('V A S T',.5,.787,.617,.022,'regular',PAPER,stretch=True)
        else:
            two_line(b,('Jumeirah','HOTELS & RESORTS'),.5,.641,.647,.046)
            two_line(b,('ITCloud.ca','An AppDirect Company'),.5,.751,.536,.035,PAPER,'bold')
        supplier(b,.5,.842,.689,.029)
    v(b,.5,.913,.369,.05,PAPER if latest else AZURE)
    air_inlet(b,.5,.974,.169)


def royal(b,part,d,c):
    first=d.year==2022
    latest=d.year==2024
    blue=d.art['colors'][1 if latest else 0]
    if part in ('fin','cover','deck','pod'):
        flank(b,part,d,{2022:fw44,2023:fw45,2024:fw46}[d.year])
    elif part=='nose':
        nose(b,d)
    elif part=='tub':
        b.clear(CARBON)
        edge=arc((0,.166),(.32,.063),(.582,.213),(1,.538))
        b.path([(0,0),(1,0)]+edge[::-1],blue)
        pin(b,edge,RED if not first else AZURE,.024)
        if not first:
            pin(b,[(x,y-.028) for x,y in edge],PAPER if latest else AZURE,.023)
        b.word('DURACELL' if first else 'Stephens',.164,.286,.185,.157,
               'bold' if first else 'serif',PAPER,stretch=True)
    elif part=='cockpit':
        wash(b,[(0,NAVY),(.252,blue),(.762,NAVY),(1,CARBON)])
        pin(b,arc((0,.277),(.31,.366),(.689,.265),(1,.172)),PAPER if latest else AZURE,.021)
        b.word('LATIFI' if first else 'ALBON',.184,.146,.094,.069,'bold',PAPER,stretch=True)
    elif part=='frontEnd':
        b.clear(CARBON)
        if not latest:
            b.word('Acronis',.315,.239,.504,.151,'regular',PAPER,stretch=True)
            cap=arc((.119,.599),(.048,.599),(.048,.747),(.119,.747))
            pin(b,cap+[(.545-u,1.346-v) for u,v in cap]+cap[:1],PAPER,.009)
            b.word('#CyberFit',.272,.674,.306,.075,'regular',PAPER,stretch=True)
    elif part=='rearEnd':
        b.clear(CARBON)
        if first:
            b.path([(0,.422),(.755,.598),(.893,.722),(0,.519)],AZURE)
            versa(b,.406,.293,.647,.166)
        elif latest:
            wash(b,[(0,NAVY),(.334,blue),(.61,NAVY),(1,CARBON)])
            b.path([(0,.375),(.569,.539),(.912,.49),(0,.658)],'#155BD7')
            komatsu(b,.449,.226,.642,.082)
        else:
            gulf(b,.364,.326,.383,.248)
    elif part in ('frontFlap','frontWing'):
        b.clear(CARBON)
        if part=='frontWing':
            if first:
                b.path([(0,.656),(.446,.784),(.8,.975),(.8,1),(0,1)],AZURE)
                b.path([(0,.833),(.489,.915),(.8,.992),(.8,1),(0,1)],RED)
                b.oval(.907,.798,.033,.128,PAPER)
                b.word('FIA',.907,.799,.053,.141,'fast',CARBON,stretch=True)
            elif latest:
                b.rect(0,.882,1,.945,PAPER)
                protein(b,.379,.698,.618,.279)
            else:
                b.path([(0,.771),(.203,.821),(.538,.921),(1,.996),(0,1)],AZURE)
                b.path([(0,.761),(.203,.821),(.102,1),(0,1)],blue)
        elif latest:
            # The blank outside and the white Dorilton mark on the inside
            # belong to opposite surfaces of the same endplate.
            venture(b,.335,.283,.522,.222)
            for x,y in ((.043,.252),(.207,.441),(.563,.371)):
                b.oval(x,y,.014,.025,'#C55328')
        else:
            side=-1 if b.left else 1
            x=.316-side*.175
            b.rect(x-.084,.169,x+.084,.367,PAPER)
            b.word('FT',x,.264,.141,.113,'serif',CARBON,stretch=True)
            b.word('F I N A N C I A L',.316+.095*side,.228,.319,.071,
                   'serif',PAPER,stretch=True)
            b.word('T I M E S',.316+.031*side,.318,.186,.067,
                   'serif',PAPER,stretch=True)
    elif part=='rearWing':
        b.clear(CARBON)
    elif part=='flap':
        b.clear(CARBON)
        wings_name(b,.496,.487,.825,.529,not latest)
    elif part=='flapRear':
        if first:
            b.clear(CARBON)
            b.word('SOFINA',.5,.434,.791,.568,'serif',PAPER,stretch=True)
        else:
            kraken(b)
    else:
        return False
    return True
