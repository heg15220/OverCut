"""Hand-shaped sponsor lettering and body artwork for Maranello single-seaters."""
from math import cos, sin, pi
from livery import pin
from paint.modern.marks import CARBON, PAPER, arc, icon, panel_seams, row, supplier, tricolour

ROSSO = '#DC111C'
GIALLO = '#FFD42A'
VERDE = '#008B52'


def scallop(b, x, y, w, h, field=GIALLO, rim='#DB1321', border=PAPER):
    """Rounded shell with six deep fan slots, narrow foot and a small notch."""
    outer=arc((.013,.652),(-.012,-.196),(1.009,-.195),(.987,.652),40)
    shell=outer+[(.852,.799),(.834,.932),(.576,.946),(.497,.998),(.444,.946),
                 (.166,.932),(.15,.792)]
    for scale,paint in ((1.02,border),(.961,rim),(.814,field)):
        if paint:
            icon(b,x,y,w*scale,h*scale,(shell,),paint)
    for k in (-3,-2,-1,1,2,3):
        a=k*pi*.129
        end=.50+.422*sin(a)
        v=.536-.420*cos(a)
        icon(b,x,y,w,h,(((.50+.053*k,.756-.013*abs(k)),(end-.016,v-.014),
                           (end+.016,v-.014)),),rim)


def flame(b, x, y, w, h, ink=PAPER, bg=None):
    """Rounded plinth and three parallel tapered brush strokes."""
    if bg is None:
        bg=b.sample(x,y)
    b.oval(x,y+.197*h,.496*w,.282*h,ink)
    for i in range(3):
        u=.193*i+.047
        v=.154*abs(i-1)
        ta=arc((u+.213,.002+v),(u+.037,.146+v),(u+.367,.264+v),(u+.363,.587+v),12)
        tb=arc((u+.363,.587+v),(u+.289,.441+v),(u-.141,.233+v),(u+.213,.002+v),12)
        icon(b,x,y,w,h,([ (a-.035,z) for a,z in ta+tb ],),bg)
        icon(b,x,y,w,h,(ta+tb,),ink)


def bank(b, x, y, w, h, ink=ROSSO, field=None):
    s=-1 if b.left else 1
    emblem=min(.186*w,1.31*h/b.aspect)
    flame(b,x-s*(w-emblem)/2,y-h*.052,emblem,h*1.059,ink,field)
    b.word('Santander',x+s*(emblem+.024*w)/2,y+.051*h,w*.974-emblem,h*.875,
           'serif',ink,stretch=True)


def horse(b, x, y, w, h, tone=CARBON):
    """Rearing stallion. Tail fans to the right, front legs fold forward."""
    icon(b,x,y,w,h,(
        ((.327,.047),(.394,.115),(.409,.019),(.463,.096),(.56,.051),(.543,.139),
         (.587,.152),(.544,.202),(.648,.303),(.576,.291),(.592,.381),(.731,.503),
         (.768,.562),(.671,.718),(.591,.676),(.46,.606),(.32,.454),(.362,.313),
         (.403,.25),(.362,.212),(.261,.249),(.149,.238),(.135,.184),(.25,.113)),
        ((.427,.352),(.217,.356),(.119,.27),(.066,.284),(.01,.399),(.101,.414),
         (.108,.36),(.193,.443),(.417,.445)),
        ((.364,.406),(.205,.492),(.132,.454),(.092,.516),(.041,.61),(.117,.635),
         (.17,.548),(.241,.584),(.435,.531)),
        ((.496,.532),(.427,.695),(.599,.801),(.409,.919),(.338,.93),(.335,.979),
         (.457,.968),(.699,.82),(.562,.658),(.616,.59)),
        ((.654,.577),(.56,.698),(.71,.886),(.713,.979),(.629,.991),(.604,.963),
         (.633,.913),(.469,.727),(.544,.566)),
        ((.668,.496),(.804,.457),(.884,.314),(.863,.156),(.914,.196),(.877,.079),
         (.963,.182),(.977,.308),(.937,.271),(.921,.398),(.988,.372),(.95,.477),
         (.887,.512),(.948,.536),(.822,.567),(.726,.557)),
    ),tone)


def badge(b, x, y, w, h):
    shape=[(.019,.12),(.499,.014),(.978,.127),(.914,.564),(.77,.789),(.503,.987),
           (.246,.79),(.097,.559)]
    for scale,ink in ((1.,CARBON),(.923,GIALLO)):
        icon(b,x,y,w*scale,h*scale,(shape,),ink)
    tricolour(b,x,y-h*.387,w*.793,h*.046,(ROSSO,PAPER,VERDE) if b.left else (VERDE,PAPER,ROSSO))
    horse(b,x,y-.038*h,w*.606,h*.554)
    b.word('S F',x,y+h*.268,w*.391,h*.097,'serif',CARBON,stretch=True)


def pennant(b, x, y, w, h, red, white):
    """Scuderia pennant, with a pennon cut on the windward edge."""
    def shape(poly):
        return [(x+w*(u-.5),y+h*(v-.5)) for u,v in poly]
    base=shape([(.058,.024),(.989,.014),(.956,.744),(.849,1),(.78,.883),(.072,.833)])
    b.path(base,white)
    line=arc((-.011,.023),(.226,.055),(.682,.451),(.843,1))
    b.path(shape(line+[(.94,.701),(.968,.04)]),red)
    pin(b,base+base[:1],white,h*.016)
    badge(b,x+w*.269,y-.137*h,w*.245,h*.528)
    direction=-1 if b.left else 1
    cx=x-w*.127
    for v,word,s in ((.176,'SCUDERIA',1),(.26,'FERRARI',-1)):
        u=cx+direction*s*w*.279
        b.rect(u-w*.047,y+h*(v-.032),u+w*.047,y+h*(v+.032),red)
        b.word(word,cx-direction*s*w*.056,y+h*v,w*.419,h*.067,'fast',CARBON,stretch=True)


def parcel(b, x, y, w, h):
    gold='#F9B821'
    outline=[(.017,.119),(.203,.051),(.501,.019),(.801,.04),(.982,.121),
             (.959,.615),(.899,.717),(.502,.985),(.095,.723),(.037,.611)]
    for f,ink in ((1.,gold),(.923,'#301C11')):
        icon(b,x,y,w*f,h*f,(outline,),ink)
    b.word('ups',x,y+.004*h,w*.8,h*.566,'bold',gold,stretch=True)
    icon(b,x,y,w,h,(((.023,.203),(.266,.128),(.621,.105),(.954,.141),(.916,.092),
                     (.66,.052),(.332,.05),(.027,.129)),),gold)


def milano(b, x, y, w, h, ink=PAPER, field=ROSSO):
    """Two-tone circular crest with cross at left and curling serpent at right."""
    b.oval(x,y,w*.497,h*.497,ink)
    b.oval(x,y,w*.47,h*.47,field)
    b.oval(x,y,w*.358,h*.358,ink)
    b.oval(x,y,w*.329,h*.329,field)
    s=-1 if b.left else 1
    v=x-s*w*.169
    b.rect(v-.029*w,y-.268*h,v+.029*w,y+.257*h,ink)
    b.rect(x-.327*w if s>0 else x,y-.093*h,x if s>0 else x+.327*w,y-.031*h,ink)
    pin(b,[(x,y-.353*h),(x,y+.353*h)],ink,h*.024)
    pin(b,[(x+s*w*(.145+.088*sin(k*pi/9)),y+h*(k/90-.235)) for k in range(45)],ink,.058*h)
    b.word('ALFA',x,y-h*.399,.376*w,.071*h,'bold',ink,stretch=True)
    b.word('ROMEO',x,y+h*.39,.397*w,.065*h,'bold',ink,stretch=True)


def pzero(b, x, y, w, h):
    b.rect(x-.5*w,y-.5*h,x+.5*w,y+.5*h,GIALLO)
    supplier(b,x,y,w*.813,h*.594,ROSSO)


def weichai(b, x, y, w, h, ink):
    b.word('WEICHAI',x,y-.17*h,w,h*.607,'fast',ink,stretch=True)
    for s in (-1,1):
        cx=x+w*s*.154
        for u in (-1,0,1):
            pin(b,[(cx+w*u*.051,y+h*.184),(cx+w*u*.051,y+h*.454)],ink,.023*h)
        for u in (.21,.327,.45):
            pin(b,[(cx-w*.074,y+h*u),(cx+w*.074,y+h*u)],ink,.023*h)


def nose_tip(b, y, end, badge_y):
    tricolour(b,.5,y,.108,end-y)
    b.rect(.439,badge_y-.014,.561,badge_y+.014,GIALLO)
    horse(b,.5,badge_y,.084,.023)


def hybrid(b, part, d, c):
    """2015 Jerez, 2016 launch, 2017 early season before large side numbers."""
    red,white,yellow,black=d.art['colors']
    long=d.year==2015
    shark=d.year==2017
    if part=='pod':
        b.clear(red)
        seam=arc((0,.663),(.26,.712),(.852,.907),(.992,.669))
        b.path(seam+[(1,1),(0,1)],black)
        if not shark:
            pin(b,seam,white,.014)
        if long:
            scallop(b,.795,.427,.155,.442)
            parcel(b,.607,.478,.103,.362)
            milano(b,.302,.487,.078,.238,white,red)
            row(b,'brembo|NGK|MAGNETI|SKF|HAAS',.291,.731,.877,.058)
        elif shark:
            scallop(b,.734,.404,.154,.434)
            parcel(b,.576,.443,.089,.323)
            b.word('Ray-Ban',.36,.529,.241,.259,'elegant',white,angle=8,stretch=True)
            row(b,'brembo|NGK|MAGNETI|SKF|Swisse|infor',.248,.839,.879,.059)
        else:
            scallop(b,.751,.388,.166,.494)
            parcel(b,.559,.457,.092,.334)
            row(b,'CDS|brembo|NGK|MAGNETI|SKF',.194,.539,.887,.057)
            b.word('infor',.719,.883,.088,.085,'regular',white,stretch=True)
    elif part=='deck':
        b.clear(red)
        if long:
            seam=arc((.251,0),(.248,.44),(.114,.571),(-.003,.792))
            b.path(seam+[(0,0)],black)
            pin(b,seam,white,.023)
        elif shark:
            b.word('Alfa Romeo',.193,.556,.183,.095,'elegant',white,angle=-6,stretch=True)
            b.path([(.301,.483),(.266,.595),(.321,.609)],white)
            b.oval(.3,.55,.009,.031,VERDE)
        else:
            milano(b,.242,.578,.072,.301,white,red)
            b.path([(0,0),(.302,0),(.073,.242),(0,.386)],black)
        flame(b,.883,.639,.069,.214,white,red)
        if not long:
            b.word('HUBLOT',.771,.118,.145,.076,'bold',white)
    elif part=='cover':
        if long:
            b.clear(red)
            seam=arc((.327,0),(.253,.513),(.198,.791),(.236,1))
            b.path(seam+[(0,1),(0,0)],black)
            pin(b,seam,white,.026)
            pin(b,arc((.314,.067),(.297,.19),(.285,.284),(.258,.398)),VERDE,.013)
            pennant(b,.55,.564,.341,.714,red,white)
        elif shark:
            b.clear(red)
            edge=arc((0,.712),(.299,.694),(.423,.291),(.511,0))
            b.path(edge+[(0,0)],white)
            pin(b,[(x,y+.036) for x,y in edge],white,.012)
            pennant(b,.616,.521,.309,.694,red,white)
        else:
            b.clear(white)
            ridge=arc((.037,.853),(.247,.779),(.554,-.094),(.894,-.068))
            b.path(ridge+[(0,0)],red)
            b.path([(0,.935),(.337,.815),(.551,1),(0,1)],red)
            b.path([(0,.841),(.239,.761),(.458,.897),(.311,.94),(0,1)],black)
            pennant(b,.633,.519,.299,.694,red,white)
            for x,col in ((.952,ROSSO),(.974,VERDE)):
                b.rect(x,.011,x+.011,.374,col)
            scallop(b,.905,.509,.049,.153)
        b.oval(.821,.637,.031,.119,white)
        b.word('E',.821,.637,.045,.147,'serif',red)
    elif part=='fin':
        b.clear(red if long else white)
        if shark:
            for y,ink in ((.125,VERDE),(.204,red)):
                b.path([(.023,y),(.461,y),(.435,y+.037),(.018,y+.037)],ink)
            cut=arc((.006,.964),(.222,.991),(.502,.682),(.586,.031))
            b.path(cut+[(1,0),(1,1),(0,1)],red)
            pin(b,cut,white,.016)
        elif long:
            b.path([(0,0),(.241,0),(.218,1),(0,1)],black)
            pin(b,[(.241,0),(.218,1)],white,.024)
        else:
            b.path([(0,0),(1,0),(.915,.092),(.252,.479),(0,.989)],red)
    elif part=='cockpit':
        b.clear(red)
        if not long and not shark:
            b.path([(0,0),(.234,0),(.172,.198),(0,.451)],white)
            b.path([(0,.446),(.194,.21),(.422,.297),(.249,.856),(0,.887)],black)
        b.word('HUBLOT',.196,.545,.233,.202,'bold',white,stretch=True)
        if shark:
            b.word('Ray-Ban',.748,.554,.14,.123,'elegant',white)
        b.oval(.373,.371,.008,.031,white)
        b.oval(.397,.371,.008,.031,white)
    elif part=='tub':
        b.clear(red)
        seam=arc((0,.654),(.216,.43),(.391,.543),(.67,.723))
        more=arc((.67,.723),(.782,.782),(.872,.672),(1,.762))
        b.path(seam+more+[(1,1),(0,1)],black)
        if not (long or shark):
            b.path(seam+[(.69,.872),(.27,.783),(0,.861)],white)
            pin(b,more,white,.016)
        elif long:
            pin(b,seam+more,white,.013)
        badge(b,.082,.301,.067,.411)
        bank(b,.211,.251,.176,.141,white,red)
        if not shark:
            weichai(b,.238,.693,.119,.155,white if long else black)
        b.word('KASPERSKY',.718,.271,.168,.158,'regular',white,stretch=True)
    elif part=='nose':
        b.clear(red)
        weichai(b,.5,.119,.778,.059,white)
        panel_seams(b,(.205,.509))
        b.word(d.number,.5,.585 if shark else .427,.585,.075,'fast',white,black,outline=4,stretch=True)
        scallop(b,.5,.695 if shark else .643 if long else .639,.706,.102)
        if long:
            b.word('TNT',.5,.733,.583,.039,'black',white,stretch=True)
            b.word('KASPERSKY',.5,.79,.669,.026,'regular',white,stretch=True)
            pzero(b,.5,.837,.594,.031)
            nose_tip(b,.933,1,.916)
        elif shark:
            b.word('KASPERSKY',.5,.778,.671,.022,'regular',white,stretch=True)
            pzero(b,.5,.819,.573,.029)
            b.word('M A H L E',.5,.862,.596,.027,'black',white,stretch=True)
            nose_tip(b,.912,.997,.923)
        else:
            b.word('TNT',.5,.713,.541,.023,'black',white,stretch=True)
            b.word('KASPERSKY',.5,.742,.742,.021,'regular',white,stretch=True)
            pzero(b,.5,.773,.674,.025)
            b.word('M A H L E',.5,.81,.661,.029,'black',white,stretch=True)
            b.word('telcel',.5,.857,.69,.039,'fast',white,stretch=True)
            nose_tip(b,.928,.998,.917)
    elif part=='sill':
        b.clear(white)
        flame(b,.483,.485,.391,.529,red,white)
        if not long and not shark:
            for y,col in ((.921,VERDE),(.982,red)):
                b.rect(.017,y,.998,y+.018,col)
    elif part=='frontEnd':
        b.clear(red if long else white)
        if long:
            b.path([(0,0),(.998,0),(.996,.1),(.2,.159),(0,.09)],white)
        elif not shark:
            for y,col in ((.819,VERDE),(.875,red)):
                b.rect(0,y,1,y+.032,col)
        b.rect(0,.919,1,1,black)
        bank(b,.464,.486,.822,.391,white if long else red)
    elif part=='frontWing':
        b.clear(red)
        b.path([(0,0),(.423,0),(.315,.511),(.212,1),(0,1)],black)
        b.path([(.168,.026),(.989,.014),(.994,.291),(.383,.434)],white)
        if long:
            scallop(b,.247,.232,.149,.298)
        else:
            scallop(b,.396,.657,.121,.257)
            b.word('V-Power',.688,.661,.459,.221,'bold',white,stretch=True)
    elif part=='frontFlap':
        b.clear(white)
        b.path([(0,0),(.244,0),(.201,1),(0,1)],black)
        flame(b,.623,.519,.181,.892,red,white)
    elif part=='rearEnd':
        b.clear(white if shark else red)
        a,z=(.819,.683) if long else (.718,.594)
        b.path([(0,a),(1,z),(1,1),(0,1)],black)
        if not shark:
            pin(b,[(0,a),(1,z)],white,.009)
        s=-1 if b.left else 1
        scallop(b,.453-s*.269,.222,.127,.067)
        b.word('V-Power',.453+s*.078,.215,.527,.072,'bold',red if shark else white,stretch=True)
        b.rect(0,.277,1,.42,white)
        bank(b,.458,.345,.754,.101,red,white)
        b.word('OMR',.579,.469,.404,.081,'black',black if shark else white,stretch=True)
        b.word('MAHLE',.573,.565,.398,.057,'black',black if shark else white,stretch=True)
        if long:
            b.word('telcel',.541,.637,.439,.076,'fast',white,stretch=True)
    elif part=='rearWing':
        b.clear(white if long else red)
        b.path([(0,.788),(1,.822),(1,1),(0,1)],black)
    elif part in ('flap','flapRear'):
        b.clear(white)
        bank(b,.5,.491,.929 if long else .814,.737,red,white)
    else:
        return False
    return True
