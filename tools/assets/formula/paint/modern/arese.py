"""Alfa Romeo race liveries, C38 to C42.

A single cross and serpent is projected across the engine shell, spine,
shoulder return and side in the 2019–21 cars. The C42 reverses the cut of
the side graphic and introduces the two-storey signature and Italian DRS flag.
Reference configurations are recorded by chassis in research/modern.
"""
from livery import pin
from paint.modern.hinwil import alpine_panel, crest, quadrifoglio
from paint.modern.lettering import alfa
from paint.modern.marks import CARBON, PAPER, Spray, arc, icon, row, supplier, wash
from paint.modern.projection import flank
from paint.modern.silverstone import claro
from paint.modern.trim import nose_hardware, two_line

CRIMSON='#CA1529'
NAVY='#112134'


def hawk(b,x,y,w,h,ink):
    """Angular head and wing of the oil company symbol."""
    icon(b,x,y,w,h,(
        ((.028,.493),(.217,.074),(.811,.074),(.967,.289),(.697,.289),(.653,.225),
         (.356,.225),(.923,.838),(.824,.977),(.255,.367),(.184,.473),(.506,.838),
         (.395,.96),(.037,.567)),
        ((.511,.325),(.836,.325),(.985,.605),(.983,.773),(.855,.591),(.723,.547)),
    ),ink)


def orlen(b,x,y,w,h,ink):
    s=-1 if b.left else 1
    hawk(b,x-s*w*.365,y,.257*w,h*.952,ink)
    tx=x+s*w*.141
    b.word('ORLEN',tx,y,.688*w,.647*h,'black',ink,stretch=True)


def c41_plate(b,red,white):
    """The white field is shorter than the eagle. Put the bird towards
    the nose on both cheeks, keeping the lettering readable on either side.
    """
    b.clear(red)
    b.rect(.053,.259,.592,.707,white)
    b.word('ORLEN',.324,.489,.487,.302,'black',red,stretch=True)
    icon(b,.797,.506,.292,.583,(
        ((.006,.412),(.244,.075),(.674,.075),(.819,.225),(.698,.194),
         (.361,.194),(.305,.264),(.104,.528)),
        ((.314,.739),(.584,.387),(.734,.316),(.861,.331),(.937,.392),
         (.973,.510),(.955,.598),(.897,.517),(.809,.494),(.726,.53),
         (.374,.942),(.302,.856)),
        ((.388,.232),(.614,.232),(.520,.364),(.444,.336)),
    ),white)


def adler(b,x,y,w,h,ink):
    s=-1 if b.left else 1
    icon(b,x-s*w*.351,y,w*.304,h,(
        ((.023,.298),(.405,.235),(.575,.007),(.636,.229),(.971,.195),(.823,.406),
         (.59,.412),(.538,.571),(.897,.522),(.678,.913),(.335,.847),(.276,.472)),
    ),ink)
    b.oval(x-s*w*.337,y+h*.181,w*.051,h*.106,b.sample(x,y+h*.25))
    two_line(b,('ADLER','PELZER GROUP'),x+s*w*.138,y,w*.671,h*.731,ink,'black')


def lion(b,x,y,w,h,ink):
    """Small leaping lion with S scroll and an arched, raised forepaw."""
    icon(b,x,y-h*.098,w*.765,h*.738,(
        ((.162,.579),(.087,.555),(.041,.405),(.131,.311),(.105,.207),(.284,.244),
         (.385,.066),(.501,.227),(.429,.418),(.492,.526),(.72,.493),(.839,.583),
         (.78,.723),(.916,.927),(.682,.931),(.724,.844),(.667,.772),(.63,.809),
         (.65,.957),(.49,.959),(.531,.86),(.512,.704),(.333,.708),(.36,.918),
         (.166,.916),(.244,.83),(.231,.595),(.189,.534),(.218,.369),(.144,.415)),
        ((.211,.629),(.095,.642),(.052,.842),(.165,.802),(.181,.743),(.291,.725)),
        ((.451,.337),(.533,.219),(.589,.328),(.497,.421)),
    ),ink)
    q=arc((.76,.611),(.922,.622),(.969,.284),(.809,.272))
    q+=arc((.809,.272),(.613,.266),(.836,.562),(.823,.39))
    s=-1 if b.left else 1
    pin(b,[(x+s*w*.765*(u-.5),y+h*(v*.738-.467)) for u,v in q],ink,h*.046)
    b.word('SINGHA',x,y+h*.394,w*.903,h*.168,'bold',ink,stretch=True)


def milan(b,x,y,w,h,ink):
    """The cut-off cross, crown, human figure and the three coils of the biscione."""
    # Viewed from either side the cross stays forward of the serpent.
    def place(pts):
        return [(x+(.5-u)*w,y+(v-.5)*h) for u,v in pts]
    def paint(pts):
        b.path(place(pts),ink)
    paint([(.093,.134),(.211,.018),(.242,.542),(.403,.542),(.397,.679),
           (.277,.679),(.279,.976),(.175,.976),(.149,.677),(.011,.669),(.009,.542),(.133,.542)])
    for i in range(3):
        q=place([(.469+i*.076,.016)])[0]
        b.oval(*q,.021*w,.021*h,ink)
    paint([(.425,.057),(.649,.057),(.638,.091),(.432,.091)])
    paint([(.433,.153),(.708,.153),(.789,.101),(.928,.23),(.969,.343),
           (.941,.414),(.877,.473),(.789,.494),(.613,.472),(.749,.402),
           (.592,.382),(.558,.319),(.691,.324),(.66,.27),(.51,.265)])
    q=place([(.413,.237)])[0]
    b.oval(*q,.032*w,.034*h,ink)
    paint([(.406,.261),(.456,.251),(.522,.302),(.582,.296),(.593,.355),(.508,.361),
           (.448,.425),(.408,.406),(.48,.326)])
    line=arc((.878,.386),(.976,.557),(.47,.371),(.476,.533))
    line+=arc((.476,.533),(.49,.669),(.948,.49),(.944,.675))
    line+=arc((.944,.675),(.935,.866),(.501,.662),(.508,.834))
    line+=arc((.508,.834),(.512,.949),(.739,.904),(.755,.997))
    pin(b,place(line),ink,.109*h)
    pin(b,place(line[0:47]),ink,.135*h)


def scheme(b,d):
    y=d.year
    if y==2022:
        c42_flank(b,d)
        return
    white,red,accent,dark=d.art['colors']
    field=Spray(b,red)
    x,v,t=field.x,field.y,field.transition
    field.airbrush('#DE2338',t(.07,.6,x)*t(.72,.298,v))
    field.airbrush('#72132D',t(.562,.046,x)*t(.112,.621,v))
    field.airbrush('#510A20',t(.63,.997,v))
    field.finish()
    if y==2021:
        edge=arc((-.011,.655),(.312,.679),(.507,.695),(.672,.504))
        edge+=arc((.672,.504),(.728,.432),(.871,.373),(1.035,.438))
        b.path(edge+[(1,0),(0,0)],white)
        pin(b,[(u,k+.034) for u,k in edge],white,.017)
        if b.layer=='cowl':
            milan(b,.362,.377,.288,.408,red)
            quadrifoglio(b,.501,.381,.084,.173)
            b.word(d.number,.172,.315,.079,.139,'fast',red,stretch=True)
            b.word('STELVIO' if b.left else 'GIULIA',.58,.088,.146,.028,'fast',red,stretch=True)
            alfa(b,.366,.183,.222,.067,red)
        b.word('MARELLI',.311,.796,.136,.037,'bold',white,stretch=True)
        b.rect(.553,.666,.811,.784,white)
        b.word('ORLEN',.682,.728,.222,.073,'black',CRIMSON,stretch=True)
        hawk(b,.727,.582,.089,.111,white)
    else:
        edge=arc((-.04,.636),(.315,.667),(.526,.523),(.68,.428))
        edge+=arc((.68,.428),(.757,.381),(.886,.414),(1,.382))
        if y==2020:
            edge=arc((-.034,.59),(.533,.642),(.515,.445),(.831,.414))
            edge+=arc((.831,.414),(.907,.409),(.942,.425),(1.019,.387))
        b.path(edge+[(1,1),(0,1)],white)
        if y==2019:
            pin(b,edge,NAVY,.019)
            pin(b,[(u,q-.018) for u,q in edge],white,.008)
        if b.layer=='cowl':
            milan(b,.374 if y==2019 else .365,.406,.288,.424,white)
            alfa(b,.615,.338,.196,.079,white)
            b.word('STELVIO' if b.left else 'GIULIA',.537,.084,.162,.031,'fast',white,stretch=True)
            quadrifoglio(b,.728,.143,.049,.097)
            b.word(d.number,.175,.306,.078 if y==2019 else .104,.131,'fast',
                   white if y==2019 else red,white,outline=8,stretch=True)
        if y==2020:
            orlen(b,.681,.693,.349,.165,CRIMSON)
            b.word('MARELLI',.229,.738,.148,.037,'bold',red,stretch=True)
        else:
            b.word('Sauber Engineering',.263,.684,.172,.031,'regular',NAVY,stretch=True)
    b.path(arc((0,.776),(.461,.779),(.588,.875),(1,.806))+[(1,1),(0,1)],dark)
    row(b,'C P | PIRELLI | OKUMA | MAGNETI MARELLI | CAMOZZI',.336,.859,.948,.029)
    if b.layer=='cowl':
        b.oval(.658,.207,.023,.052,red)
        b.oval(.658,.207,.02,.046,white)
        b.word('E',.658,.206,.03,.067,'regular',red,stretch=True)


def c42_flank(b,d):
    red,white,green,dark=d.art['colors']
    field=Spray(b,red)
    x,y,f=field.x,field.y,field.transition
    field.airbrush('#92112B',f(.427,.106,x))
    field.airbrush('#E02A43',f(.057,.491,x)*f(.871,.36,y))
    field.airbrush('#7C0C2E',f(.413,.883,y))
    field.finish()
    b.path([(.486,-.051),(1.04,-.05),(1.034,.945),(.768,.896)],white)
    if b.layer=='cowl':
        alfa(b,.379,.287 if not b.left else .261,.263,.245,white,stacked=True)
        quadrifoglio(b,.549,.187,.079,.169)
        b.word(d.number,.15,.328,.131,.126,'fast','#4B1227',stretch=True)
        b.word(d.number,.154,.318,.132,.129,'fast',white,stretch=True)
        b.word('Tonale',.487,.442,.098,.041,'italic',white,stretch=True)
        return
    b.path([(.539,.317),(1.031,.277),(1.039,.924),(.689,.896)],white)
    pin(b,arc((.539,.318),(.588,.496),(.649,.691),(.697,.891)),'#6B1326',.011)
    b.path(arc((.078,.448),(.387,.767),(.491,.932),(.838,.909))+[(1,.812),(1,1),(0,1)],dark)
    orlen(b,.794,.65,.263,.142,CRIMSON)
    b.word('sensetime',.526,.714,.103,.028,'bold',white,stretch=True)


def nose(b,d,red,white,dark):
    y=d.year
    field=red if y==2022 else white
    ink=white if y==2022 else dark
    b.clear(field)
    if y<2022:
        for s in (-1,1):
            x=.5+s*.413
            b.rect(x,0,x+s*.134,1,red if y!=2019 else NAVY)
            b.rect(x-s*.015,0,x-s*.031,.921,white if y!=2019 else NAVY)
    else:
        b.path(arc((0,.78),(.33,.742),(.67,.742),(1,.78))+[(1,1),(0,1)],white)
        for s in (-1,1):
            b.path([(.5+s*.363,0),(.5+s*.368,.424),(.5+s*.479,.684),(.5+s*.539,.691),
                    (.5+s*.548,.029)],'#8E1029')
    nose_hardware(b,.427)
    nose_hardware(b,.697)
    if y==2020:
        orlen(b,.5,.136,.633,.044,CRIMSON)
        b.word(d.number,.5,.299,.594,.086,'black',dark,stretch=True)
        b.word('Alfa Romeo',.5,.379,.613,.023,'elegant',red,stretch=True)
        b.word('Marelli',.5,.545,.573,.037,'fast',ink,stretch=True)
    elif y==2019:
        b.word(d.number,.5,.283,.394,.12,'fast',dark,stretch=True)
        two_line(b,('MAGNETI','MARELLI'),.5,.524,.614,.063,dark,'bold','bold',.5)
    elif y==2021:
        b.word(d.number,.5,.299,.439,.104,'fast',red,stretch=True)
        b.word('Marelli',.5,.511,.61,.039,'fast',dark,stretch=True)
    else:
        alfa(b,.5,.116,.651,.044,white)
        b.word(d.number,.5,.301,.579,.085,'fast',white,stretch=True)
        b.word('ORLEN',.5,.398,.522,.033,'black',white,stretch=True)
        b.word('AMX',.5,.533,.566,.041,'fast',white,stretch=True)
    b.word('RICHARD MILLE',.5,.607,.681,.019,'regular',ink,stretch=True)
    b.word('Accelleron' if y==2022 else 'CARRERA',.5,.652,.622,.022,'fast',ink,stretch=True)
    supplier(b,.5,.739,.427,.019,ink)
    if y==2022:
        b.word('AMX',.5,.701,.285,.022,'fast',ink,stretch=True)
    crest(b,.5,.867 if y==2022 else .827,.299 if y<2022 else .326,.062)
    if y<2022:
        b.path([(0,.935),(1,.94),(1,1),(0,1)],dark)


def wings(b,part,d,red,white,dark):
    y=d.year
    if part=='frontEnd':
        if y==2019:
            b.clear(white)
            b.rect(0,.944,1,1,'#C6C7CC')
        elif y==2022:
            b.clear(white)
            hawk(b,.417,.283,.347,.319,CRIMSON)
            b.word('ORLEN',.398,.794,.423,.127,'black',CRIMSON,stretch=True)
        elif y==2021:
            c41_plate(b,red,white)
        else:
            b.clear(white)
            orlen(b,.498,.487,.786,.521,red)
    elif part in ('frontWing','frontFlap'):
        if y==2021:
            wash(b,[(0,white),(.921,'#ECEEF0'),(1,dark)])
            if part=='frontWing':
                b.clear(red)
                b.rect(0,0,1,.517,white)
        else:
            b.clear(CARBON)
        if y==2022 and part=='frontFlap':
            # The paired rising bars separate the two halves of the word.
            side=-1 if b.left else 1
            b.word('Acce',.424-.123*side,.296,.233,.245,'italic',white,stretch=True)
            b.word('eron',.424+.124*side,.297,.206,.244,'italic',white,stretch=True)
            for dx in (-.011,.015):
                x=.424+dx*side
                pin(b,[(x-.029*side,.469),(x+.032*side,.095)],white,.026)
    elif part=='rearEnd':
        if y==2022:
            b.clear(dark)
            b.word('FLOKI',.485,.286,.406,.079,'black',white,stretch=True)
            lion(b,.485,.587,.423,.389,white)
        else:
            b.clear(red)
            if y==2021:
                b.path([(0,.093),(.823,.148),(.981,.243),(1,.429),(.012,.389)],white)
                adler(b,.515,.251,.51,.159,dark)
            else:
                adler(b,.526,.343,.584,.171,white)
            b.path([(0,.44),(1,.435),(1,.592),(.087,.583)],dark)
            if y==2019:
                claro(b,.457,.667,.391,.131,white)
            b.path([(0,.9),(.617,.668),(.934,.77),(1,1),(0,1)],dark)
    elif part=='flapRear':
        b.clear(red)
        if y==2022:
            b.rect(0,0,.176,1,'#148449')
            b.rect(.176,0,.828,1,white)
            alfa(b,.502,.49,.608,.773,red)
        else:
            alfa(b,.491,.495,.707,.781,white)
    elif part in ('flap','rearWing'):
        if y==2019:
            alpine_panel(b,part,dark)
        elif part=='rearWing':
            b.clear(dark)
        else:
            b.clear(white if y==2020 else red)
            pigment=CRIMSON if y==2020 else white
            hawk(b,.147,.469,.165,.546,pigment)
            if y==2020:
                for x in (.334,.784):
                    b.word('ORLEN',x,.482,.328,.359,'black',pigment,stretch=True)
            else:
                b.rect(.229,.18,.462,.777,white)
                b.word('ORLEN',.346,.478,.222,.358,'black',red,stretch=True)
                b.rect(.569,.18,.934,.779,white)
                b.word('ORLEN',.752,.481,.306,.363,'black',red,stretch=True)
    else:
        return False
    return True


def racing(b,part,d,c):
    y=d.year
    red,white=(d.art['colors'][:2] if y==2022 else d.art['colors'][1::-1])
    dark=d.art['colors'][3]
    if part in ('cover','fin','deck','pod'):
        flank(b,part,d,scheme,split=True)
        if part=='deck' and y==2021:
            # The dark red shoulder runs underneath the white cowl.
            # An overhead Imola view resolves the depth of the painted strip.
            edge=arc((.261,.811),(.516,.528),(.656,.238),(.931,.183))
            edge+=arc((.931,.183),(.974,.176),(.995,.161),(1.,.107))
            b.path(edge+[(1.,.797),(.576,.875),(.239,.873)],red)
            pin(b,[(u,k+.051) for u,k in edge],PAPER,.011)
    elif part=='nose':
        nose(b,d,red,white,dark)
    elif part=='tub':
        b.clear(dark if y==2022 else white)
        if y==2022:
            b.path([(0,0),(.257,0),(.977,.628),(1,1),(.812,.967),(.292,.248),(0,.14)],red)
            b.word('Accelleron',.217,.537,.223,.181,'italic',PAPER,stretch=True)
            b.word('RICHARD MILLE',.344,.223,.123,.052,'regular',PAPER,stretch=True)
        else:
            b.path([(0,.672),(.24,.758),(.616,.718),(.966,.468),(1,.629),(1,1),(0,1)],dark)
            pin(b,arc((0,.115),(.417,.164),(.697,.206),(1,.333)),red if y!=2019 else NAVY,.034)
            lion(b,.076,.404,.087,.276,dark)
            b.word('CARRERA' if y==2021 else 'RICHARD MILLE',.319,.276,.214,.067,'fast',dark,stretch=True)
    elif part=='cockpit':
        b.clear(red if y in (2019,2020,2022) else white)
        b.word('CARRERA',.199,.391,.212,.12,'fast',PAPER if y!=2021 else dark,stretch=True)
        b.word('RICHARD MILLE',.641,.197,.224,.059,'regular',white if y!=2021 else dark,stretch=True)
        if y<2022:
            b.path([(0,.611),(.446,.654),(1,.513),(1,1),(0,1)],white)
            pin(b,arc((0,.621),(.313,.667),(.635,.63),(1,.506)),NAVY,.019)
    elif part=='sill':
        b.clear(white)
        if not d.form.get('vaneGraphic'):
            crest(b,.532,.331,.462,.344)
        b.path([(0,.647),(.23,.717),(.552,.769),(1,.569),(1,1),(0,1)],dark)
        if y==2020:
            b.word('RICHARD MILLE',.489,.856,.567,.079,'regular',white,stretch=True)
    else:
        return wings(b,part,d,red,white,dark)
    return True
