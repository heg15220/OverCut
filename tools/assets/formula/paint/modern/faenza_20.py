"""Three AlphaTauri race variants, matched to the Gasly side references.

The radial mark follows the shoulder on the AT01. It climbs to the flat
of the engine cover in 2021 and switches polarity on the AT03. The livery
is constructed on an elevation, then registered on the separate UV charts.
"""
from math import cos, radians, sin

from livery import pin
from paint.modern.marks import CARBON, PAPER, arc, icon, supplier
from paint.modern.projection import flank
from paint.modern.trim import air_inlet, nose_hardware, two_line


def alpha(b,x,y,w,h,ink,angle=0.):
    """Hairline ALPHA and block TAURI. The two words share one baseline."""
    sign=-1. if b.left else 1.
    a=radians(angle)
    def point(u,v):
        dx=(u-.5)*w*sign
        dz=(v-.5)*h
        return x+dx*cos(a)+dz*sin(a)/b.aspect,y+dz*cos(a)-dx*b.aspect*sin(a)
    for x0 in (0.,.383):
        pin(b,[point(x0,1),point(x0+.049,.007),point(x0+.096,1)],ink,h*.049)
        pin(b,[point(x0+.021,.588),point(x0+.077,.588)],ink,h*.044)
    pin(b,[point(.111,0),point(.111,.98),point(.18,.98)],ink,h*.047)
    pinch=[(.199,1),(.199,.016),(.25,.016)]
    pinch+=arc((.25,.016),(.299,.016),(.299,.521),(.249,.521),19)+[(.199,.521)]
    pin(b,[point(u,v) for u,v in pinch],ink,h*.046)
    for j in (.302,.37):
        pin(b,[point(j,0),point(j,1)],ink,h*.047)
    pin(b,[point(.302,.484),point(.37,.484)],ink,h*.047)
    x0,y0=point(.743,.507)
    b.word('TAURI',x0,y0,.523*w,h*1.028,'black',ink,angle=angle,stretch=True)


def orbit(b,x,y,w,h,ink,bg):
    """Interwoven ring, cut-out head and horns. The head faces the front axle."""
    def shape(pts,col=ink):
        icon(b,x,y,w,h,[pts],col,upright=False)
    # First circle, a curled upper hook, and the rising stroke feeding the crossbar.
    lower=arc((.494,.498),(.475,1.144),(.022,1.145),(.014,.509))
    upper=arc((.014,.509),(.012,.036),(.242,-.143),(.412,.116))
    bowl=arc((.371,.341),(.309,.242),(.19,.309),(.19,.497))
    eye=arc((.19,.497),(.19,.722),(.373,.722),(.378,.491))
    rise=arc((.378,.491),(.39,.181),(.459,.01),(.608,.002))
    reverse=arc((.609,.299),(.547,.302),(.5,.368),(.494,.498))
    shape(lower+upper+[(.375,.224)]+bowl+eye+rise+[(.609,.298)]+reverse)
    # Lower scythe and the racing bull cut through it.
    crescent=arc((.512,.73),(.647,.649),(.699,.569),(.651,.311))
    outside=arc((.875,.304),(.894,.903),(.674,1.128),(.453,.912))
    shape(crescent+[(.651,.002),(.991,.002),(.924,.304),(.875,.304)]+outside)
    shape([(.63,.152),(.63,.976),(.601,.976),(.601,.152)],bg)
    neck=arc((.59,.383),(.612,.238),(.669,.319),(.748,.449),18)
    face=arc((.748,.449),(.789,.522),(.745,.598),(.819,.683),13)
    horn=arc((.819,.683),(.771,.668),(.721,.618),(.693,.533),11)
    shape(neck+face+horn+[(.656,.606),(.659,.671),(.609,.672),(.577,.629),
                          (.546,.639),(.53,.517),(.559,.407)],bg)
    shape([(.727,.515),(.78,.667),(.748,.699),(.702,.696),(.686,.644),(.658,.597),
           (.674,.52),(.706,.522)])
    shape([(.701,.618),(.743,.581),(.754,.597),(.746,.626),(.72,.637)],bg)
    shape([(.688,.61),(.656,.646),(.656,.678),(.695,.666)],bg)
    shape([(.615,.635),(.666,.702),(.648,.744),(.609,.699),(.585,.705),(.618,.764),
           (.656,.773),(.674,.742),(.665,.666),(.648,.623)])
    shape([(.627,.619),(.657,.682),(.669,.735),(.651,.795),(.601,.795),
           (.584,.772),(.63,.768),(.643,.744),(.625,.713),(.612,.659)],bg)
    shape([(.639,.357),(.66,.384),(.679,.435),(.654,.418)])
    shape([(.657,.522),(.66,.475),(.638,.491),(.634,.546),(.668,.585)])


def colors(d):
    a,b,red,dark=d.art['colors']
    return (b,a,red,dark) if d.year==2020 else (a,b,red,dark)


def honda(b,x,y,w,h,ink):
    b.word('HONDA',x,y,w,h,'serif',ink,stretch=True)


def shoulder(b,d):
    """Unfold the AT01 head over the shoulder rather than the side elevation.

    The muzzle is visible from above. Its open cheek points back towards the
    cowl, the ear points to the inlet, and the horn follows the rolled lip.
    Preserve the colours of the original projection at the two shared edges.
    """
    from PIL import Image
    from livery import Brush
    navy,white,_,_=colors(d)
    sheet=Brush(Image.new('RGB',(b.w,b.h),navy),b.left,b.aspect)
    # Dark behind the circle. Leave a small navy teardrop at the waist
    # in the bright outer ring and a strip between the ring and the inlet.
    sheet.path(arc((.091,.983),(.194,.681),(.13,.239),(.219,-.03))+
               [(.745,-.036),(.689,.232),(.694,.735),(.726,.814),(.939,.978),
                (1,.938),(1,1),(0,1)],white)
    sheet.path(arc((.263,-.016),(.236,.371),(.272,.551),(.365,.452))+
               arc((.365,.452),(.411,.339),(.422,.076),(.416,-.016)),navy)
    sheet.path(arc((.672,.552),(.822,.269),(.831,.047),(.987,-.04))+
               [(1,-.04),(1,.99),(.795,.896)],white)
    # Horns and poll of the charging bull. Thin negative highlights around
    # the eye and jaw keep the head legible from a moving overhead camera.
    ear=arc((.471,-.05),(.478,.102),(.504,.153),(.519,.234))
    brow=arc((.519,.234),(.551,.429),(.617,.31),(.676,.61))
    horn=arc((.613,.333),(.668,.419),(.675,.607),(.679,.821))
    muzzle=arc((.641,.367),(.596,.258),(.56,.121),(.568,-.029))
    sheet.path(ear+brow+[(.655,.565),(.61,.452),(.638,.639),(.565,.401),
                        (.545,.438),(.561,.648),(.526,.53),(.504,.428),
                        (.482,.26),(.471,.09)],navy)
    sheet.path(horn+[(.662,.753),(.64,.623)]+muzzle,navy)
    sheet.path([(.599,.303),(.572,.284),(.553,.311),(.562,.338),(.593,.334)],white)
    sheet.path([(.545,.401),(.586,.483),(.579,.526),(.544,.501)],white)
    sheet.path([(.539,.129),(.568,.052),(.547,.198),(.52,.164)],white)
    strip=bytes(round(255*min(1.,i/(b.h*.19),(b.h-1-i)/(b.h*.257))) for i in range(b.h))
    mask=Image.frombytes('L',(1,b.h),strip)
    b.img.paste(sheet.img,(0,0),mask.resize((b.w,b.h)))


def emulsion(b,d):
    navy,white,red,dark=colors(d)
    year=d.year
    b.clear(navy)
    if year==2020:
        edge=arc((.02,.909),(.549,.846),(.599,.955),(.737,.533))
        edge+=arc((.737,.533),(.818,.247),(.912,.498),(1,.367))
        b.path(edge+[(1,1),(0,1)],white)
        orbit(b,.497,.518,.644,.604,white,navy)
        if b.layer=='cowl':
            alpha(b,.557,.142,.338,.098,white)
            b.word(d.number,.19,.261,.078,.115,'regular',white,angle=13,stretch=True)
        else:
            honda(b,.74,.836,.237,.07,'#B31118')
            b.word('H Y B R I D',.74,.888,.114,.028,'regular','#A21A22',stretch=True)
    elif year==2021:
        edge=arc((0,.369),(.305,.288),(.268,.862),(.636,.743))
        edge+=arc((.636,.743),(.804,.683),(.924,.668),(1,.661))
        b.path(edge+[(1,1),(0,1)],white)
        pin(b,[(u,v-.023) for u,v in edge],white,.006)
        if b.layer=='cowl':
            orbit(b,.548,.224,.623,.545,white,navy)
            b.word(d.number,.202,.274,.087,.107,'regular',white,angle=12,stretch=True)
        else:
            alpha(b,.645,.598,.391,.094,white,1.3)
            honda(b,.725,.784,.231,.067,'#B00C19')
            b.word('e:TECHNOLOGY',.725,.839,.232,.034,'bold',dark,stretch=True)
    elif b.layer=='cowl':
        b.clear(white)
        orbit(b,.527,.185,.593,.574,navy,white)
        b.word(d.number,.196,.25,.082,.139,'fast',navy,stretch=True)
        base=arc((0,.336),(.199,.31),(.292,.439),(.476,.48))
        base+=arc((.476,.48),(.647,.505),(.781,.39),(1,.397))
        b.path(base+[(1,1),(0,1)],navy)
        pin(b,base,white,.011)
        b.word('HRC',.253,.479,.106,.042,'fast',white,stretch=True)
    else:
        edge=arc((.196,.927),(.418,.827),(.718,.697),(.922,.679))
        edge+=arc((.922,.679),(.955,.667),(.916,.44),(.957,.437))
        b.path(edge+[(1,.436),(1,1),(.12,1)],dark)
        pin(b,edge,white,.009)
        pin(b,[(u,v+.021) for u,v in edge],'#A6B0BC',.004)
        pin(b,arc((0,.349),(.42,.645),(.647,.358),(1,.387)),white,.008)
        alpha(b,.639,.653,.506,.12,white,7.1)


def bonnet(b,d):
    navy,white,red,dark=colors(d)
    y=d.year
    b.clear(navy)
    if y==2020:
        b.path([(0,0),(.197,.448),(.803,.448),(1,0),(1,1),(0,1)],white)
        b.path(arc((0,.911),(.238,.925),(.762,.925),(1,.911))+[(1,1),(0,1)],navy)
    if y==2022:
        for j in (.033,.069):
            edge=arc((j,.002),(j-.047,.768),(j-.067,.972),(.498,.984))
            pin(b,edge+[(1-u,v) for u,v in edge[::-1]],white,.004 if j>.05 else .008)
    orbit(b,.5,.068,.601,.062,white,navy)
    alpha(b,.5,.112,.587,.014,white)
    b.word(d.number,.5,.297,.488 if y!=2022 else .424,.104,
           'bold' if y==2022 else 'regular',white,stretch=True)
    nose_hardware(b,.407)
    ink=navy if y==2020 else white
    if y==2022:
        b.word('EPICOR',.5,.465,.517,.02,'bold',ink,stretch=True)
        b.word('ICM',.5,.513,.474,.033,'fast',ink,stretch=True)
        b.word('ZIBA',.5,.594,.436,.034,'bold',ink,stretch=True)
        b.word('FOODS',.5,.624,.325,.013,'regular',ink,stretch=True)
        supplier(b,.5,.682,.569,.024,ink)
        b.word('FLEXBOX',.5,.779,.456,.016,'bold',ink,stretch=True)
        orbit(b,.5,.896,.382,.043,white,navy)
    else:
        two_line(b,('C A S I O','E D I F I C E'),.5,.516,.388,.043,ink)
        supplier(b,.5,.591,.514,.025,ink)
        if y==2020:
            two_line(b,('MOOSE','C R A F T  C I D E R'),.5,.684,.488,.041,ink)
            b.word('myWorld',.5,.763,.402,.022,'regular',ink,stretch=True)
        else:
            b.word('ICM',.5,.68,.432,.03,'fast',ink,stretch=True)
        u=arc((.307,.87),(.291,.822),(.721,.822),(.693,.87))
        v=arc((.693,.87),(.69,.909),(.31,.909),(.307,.87))
        pin(b,u+v,ink,.003)
        b.word('H',.5,.867,.282,.046,'bold',ink,stretch=True)
        orbit(b,.5,.945,.364,.031,white,navy)
        air_inlet(b,y=.979)


def wings(b,part,d):
    navy,white,red,dark=colors(d)
    y=d.year
    if part in ('flap','flapRear'):
        b.clear(navy if y!=2022 else dark)
        if y==2021:
            honda(b,.501,.491,.852,.728,white)
        else:
            alpha(b,.5,.499,.875 if y==2020 else .79,.703,white)
    elif part=='rearLogo' and y==2021:
        b.clear(navy)
        b.word('ALPHATAURI.FASHION',.5,.526,.537,.372,'bold',white,stretch=True)
    elif part=='rearWing':
        b.clear(navy if y!=2022 else dark)
    elif part=='frontEnd':
        b.clear(navy if y!=2022 else dark)
        if y==2020:
            orbit(b,.461,.496,.484,.629,white,navy)
        elif y==2021:
            alpha(b,.511,.343,.778,.276,white)
            pin(b,[(0,.568),(1,.596)],white,.047)
            pin(b,[(0,.756),(1,.799)],white,.221)
        else:
            b.word('ZIBA',.308,.197,.543,.206,'bold',white,stretch=True)
            b.word('F O O D S',.323,.355,.318,.053,'regular',white,stretch=True)
            b.word('zibafoods.com',.393,.728,.596,.084,'regular',white,stretch=True)
    elif part=='rearEnd':
        b.clear(navy if y!=2022 else dark)
        if y==2020:
            orbit(b,.572,.251,.617,.362,white,navy)
            alpha(b,.455,.543,.598,.075,white)
        elif y==2021:
            alpha(b,.541,.249,.657,.107,white)
            pin(b,[(.018,.497),(.521,.5)],white,.026)
        else:
            alpha(b,.502,.287,.639,.083,white)
            b.rect(.096,.419,.803,.431,white)
            b.oval(.206,.565,.073,.06,white)
            b.word('R',.206,.566,.083,.061,'fast',dark)
            b.word('Rapid',.459,.566,.294,.082,'regular',white,stretch=True)
    elif part in ('frontWing','frontFlap'):
        main=part=='frontWing'
        b.clear(white if y==2020 else dark if y==2022 else navy)
        ink=navy if y==2020 else white
        if main and y==2022:
            s=-1 if b.left else 1
            b.word('A N D' if b.left else 'F I T S',.474-.196*s,.731,.296,.183,
                   'thin',ink,stretch=True)
            b.word('M I N D' if b.left else 'B O D Y',.474+.164*s,.731,.376,.187,
                   'bold',ink,stretch=True)
            b.word('EPICOR',.323,.136,.544,.068,'bold',ink,stretch=True)
            for idx,c in enumerate(('#007F54',PAPER,'#CD2D34')):
                b.rect(idx*.169,.003,(idx+1)*.169,.017,c)
        elif main:
            legend=('F I T S   B O D Y','A N D   M I N D')
            b.word(legend[b.left],.527,.568,.847,.278,'bold',ink,stretch=True)
        elif y==2022:
            b.word('TAURI' if b.left else 'ALPHA',.48,.495,.811,.753,
                   'black' if b.left else 'thin',ink,stretch=True)
        else:
            b.word('TAURI' if b.left else 'ALPHA',.503,.494,.834,.671,
                   'black' if b.left else 'thin',ink,stretch=True)
    else:
        return False
    return True


def tauri(b,part,d,c):
    navy,white,red,dark=colors(d)
    y=d.year
    if part in ('deck','pod','fin','cover'):
        flank(b,part,d,emulsion,split=True)
        if y==2020 and part=='deck':
            shoulder(b,d)
    elif part=='tub':
        b.clear(white if y!=2021 else navy)
        if y==2020:
            b.word('F I T S   B O D Y   A N D   M I N D',.189,.23,.293,.074,
                   'regular',navy,stretch=True)
            b.path([(.911,0),(1,0),(1,1),(.942,1),(.919,.15)],navy)
        elif y==2021:
            b.word('ALPHATAURI.FASHION',.173,.243,.279,.082,'bold',white,stretch=True)
            pin(b,[(0,.483),(.187,.481),(.457,.598),(.807,.632)],white,.031)
        else:
            for i,label in enumerate(('FASHION','MEETS','FUNCTION')):
                b.word(label,.132,.197+i*.087,.124,.076,'bold',dark,stretch=True)
            pin(b,[(0,.05),(.544,.079),(1,.324)],navy,.073)
    elif part=='cockpit':
        b.clear(white if y==2022 else navy)
        if y!=2022:
            b.word('myWorld',.276,.311,.239,.094,'regular',white,stretch=True)
        else:
            b.word('Buzz',.289,.315,.211,.136,'bold',navy,stretch=True)
            pin(b,[(.166,.283),(.128,.267),(.111,.334),(.146,.389),(.182,.339)],
                navy,.017)
    elif part=='nose':
        bonnet(b,d)
    elif part=='sill' and y<2022:
        b.clear(white if y==2020 else navy)
    else:
        return wings(b,part,d)
    return True
