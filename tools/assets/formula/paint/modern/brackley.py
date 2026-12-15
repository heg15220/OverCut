"""Brackley silver and carbon. Curved spray masks, lozenges and independent metallic star fields."""
from math import cos, sin, tau

from livery import pin
from paint.modern.dorsal import Fin, body_field
from paint.modern.marks import CARBON, PAPER, Spray, arc, icon, panel_seams, row, supplier, wash


def star(b, x, y, w, h, light=PAPER, shade=None, ring=True):
    """Three tapered blades with alternating facets. Ring optional for the tiny stars."""
    def radial(theta,r):
        return x+.5*w*r*sin(theta), y-.5*h*r*cos(theta)
    dark=shade or light
    if ring:
        hoop=[radial(k*tau/48,.94) for k in range(49)]
        pin(b,hoop,dark,h*.048)
        pin(b,hoop,light,h*.03)
    for k in range(3):
        a=k*tau/3
        b.path([(x,y),radial(a-tau/6,.14),radial(a,.939)],light)
        b.path([(x,y),radial(a,.94),radial(a+tau/6,.14)],dark)


def petronas(b, x, y, w, h, ink, field=PAPER):
    """Two interlocked drops enclosing an unpainted circular eye."""
    s=-1 if b.left else 1
    cy=y+.122*h
    icon(b,x,y,w,h,(
        ((.074,.566),(.381,.033),(.971,.033),(.772,.434),(.845,.634),(.56,.514),
         (.775,.143),(.472,.143),(.201,.56)),
        ((.451,.16),(.618,.174),(.902,.597),(.734,.632)),
    ),ink)
    b.oval(x,cy,.435*w,.37*h,ink)
    b.oval(x,cy,.311*w,.264*h,field)
    b.oval(x,cy,.231*w,.189*h,ink)
    pin(b,[(x-.044*s*w,y-.355*h),(x+.255*s*w,y+.035*h)],field,.043*h)


def amg(b, x, y, w, h, ink=PAPER, hybrid=True):
    s=-1 if b.left else 1
    z=y-h*.176 if hybrid else y
    H=.541*h if hybrid else h
    for i in range(5):
        cx=x+w*s*(-.482+.049*i)
        pin(b,[(cx,z+H*.47),(cx+w*.037*s,z-H*.47)],ink,H*(.181-.021*i))
    b.word('AMG',x+s*w*.141,z,w*.73,H,'fast',ink,stretch=True)
    if hybrid:
        b.word('HYBRID',x+s*w*.126,y+h*.279,w*.702,h*.283,'regular',ink,stretch=True)


def blackberry(b, x, y, w, h, ink):
    s=-1 if b.left else 1
    b.word('BlackBerry',x+s*.119*w,y+.05*h,w*.763,.905*h,'bold',ink,stretch=True)
    for i,j in ((-1,-1),(0,-1),(-1,0),(0,0),(0,1),(1,-.5),(1,.5)):
        u=x+s*w*(-.387+.073*i-.016*j)
        v=y+h*(.292*j-.082)
        icon(b,u,v,w*.052,h*.222,(((.131,0),(.782,0),(1,.243),(.889,.834),
                                    (.724,.972),(0,.985)),),ink)


def primax(b, x, y, w, h, ink=CARBON, oil=False):
    b.word('PETRONAS',x,y-h*.272,w*.97,h*.39,'bold',ink,stretch=True)
    b.word('SYNTIUM' if oil else 'PRIMAX',x,y+h*.22,w,h*.48,'fast',ink,stretch=True)


def flap_oil(b, d, x, w, ink, first=0):
    """Keep the two lines inside separate flaps, clear of the slot lips."""
    n=d.form['flaps']
    b.word('PETRONAS',x,(first+.478)/n,w*.967,.531/n,'bold',ink,stretch=True)
    b.word('SYNTIUM',x,(first+1.482)/n,w,.607/n,'fast',ink,stretch=True)


def turquoise(b, silver, grey, cyan, dark, w07):
    """The W06 has two overlapping teal ribbons. W07 fades directly into the floor."""
    p=Spray(b,silver)
    x,y,e=p.x,p.y,p.transition
    upper=.557-.728*x+.228*x*x
    bottom=.433+.698*x-.446*x*x
    edge=e(.188,.464,x)*e(1.02,.851,x)
    band=e(upper-.048,upper+.058,y)*e(bottom+.171,bottom-.049,y)
    if w07:
        p.airbrush(grey,e(.296,.632,y))
        p.airbrush(dark,e(.54,.764,y))
        p.airbrush('#043E47',band*edge)
        p.airbrush(cyan,band*edge*e(.644,.276,y))
        p.airbrush(dark,e(.438,.139,x)*e(.073,.336,y))
    else:
        p.airbrush('#444953',e(.019,.292,y)*e(.686,.414,y))
        p.airbrush('#005E65',band*edge)
        p.airbrush(cyan,band*edge*e(.593,.241,y))
        p.airbrush('#168B92',e(.871,.659,y)*e(.453,.748,y)*edge*.812)
        p.airbrush('#90DEDB',e(.823,.721,y)*e(.527+.2*x,.883+.2*x,y)*edge*.681)
        p.airbrush(dark,e(.071,.252,y)*e(.312,.186,x))
    p.finish()


def turbo(b, part, d, c):
    """Silver Arrows W06 and W07. The #6 uses the red/carmine race identifier."""
    silver,grey,cyan,dark=d.art['colors']
    w07=d.year==2016
    if part=='pod':
        turquoise(b,silver,grey,cyan,dark,w07)
        b.word('PETRONAS',.698,.419,.474,.211,'bold',PAPER,'#195A66',angle=1,
               outline=4,stretch=True)
    elif part=='deck':
        wash(b,[(.012,'#8C969D'),(.43,silver),(.778,'#CFD3D7'),(.998,'#A9B7C3')])
        edge=arc((.331,1),(.296,.773),(.191,.529),(.002,.389))
        b.path(edge+[(0,1)],grey)
        pin(b,arc((.391,1),(.524,.929),(.938,.938),(.996,.969)),cyan,.036)
        primax(b,.173,.261,.146,.11)
    elif part=='cover':
        p=Spray(b,silver)
        x,y,e=p.x,p.y,p.transition
        cloud=.524-.536*x
        wing=e(.034,.535,x)*e(1.133,.606,x)
        if w07:
            p.airbrush('#373D46',e(.063,.233,y)*e(.969,.407,y))
            p.airbrush(dark,e(.155,.535,x)*e(.914,.664,y)*e(.138,.454,y))
        else:
            p.airbrush(grey,e(.04,.287,y)*e(.764,.607,y)*wing)
            patch=e(cloud-.073,cloud+.092,y)*e(.929,.548,y)*e(.113,.424,x)
            p.airbrush(dark,patch)
        p.finish()
        if not w07:
            b.path([(.129,.754),(.497,.176),(.654,.104),(.881,.794)],grey)
        star(b,.647,.49,.136,.398,PAPER,'#A4A7AB')
        amg(b,.347,.671,.192,.141)
        primax(b,.164,.859,.172,.111)
        b.oval(.791,.783,.035,.086,'#D81521')
        b.oval(.791,.783,.031,.073,grey)
        b.word('E',.791,.782,.037,.091,'bold','#D81521')
        if w07:
            b.word('BOSS',.865,.644,.124,.091,'serif',PAPER,stretch=True)
    elif part=='fin':
        b.clear(silver if w07 else grey)
        pin(b,[(0,.628),(.707,.178),(.986,.158)],'#777C85',.017)
        star(Fin(b,d),.647,.49,.136,.398,PAPER,'#A4A7AB')
    elif part=='cockpit':
        wash(b,[(0,dark),(.47,grey),(.803,'#747B82'),(1,silver)])
        b.word('BOSS',.182,.282,.197,.167,'serif',PAPER,stretch=True)
        if not w07:
            blackberry(b,.607,.373,.334,.196,PAPER)
    elif part=='tub':
        if w07:
            wash(b,[(0,'#D2DBDE'),(.347,silver),(.731,grey),(.862,dark)])
            edge=arc((0,.389),(.146,.492),(.291,.413),(.431,.48))
            b.path(edge+[(.249,.507),(0,.501)],cyan)
            pin(b,edge,grey,.011)
        else:
            wash(b,[(0,'#D2D7DB'),(.423,silver),(.819,'#959CA4'),(1,grey)])
            blackberry(b,.174,.391,.226,.103,dark)
            b.path([(0,.028),(.283,0),(.632,.009),(.194,.089)],cyan)
    elif part=='nose':
        b.clear(silver)
        for s in (-1,1):
            b.path([(.5+s*.489,0),(.5+s*.382,0),(.5+s*.481,.512)],cyan)
            pin(b,[(.5+s*.444,0),(.5+s*.469,.305)],'#7CD5D4',.0036)
        petronas(b,.5,.097,.309,.081,cyan)
        b.word('PETRONAS',.5,.161,.558,.029,'black',dark,stretch=True)
        if w07:
            b.rect(.257,.266,.743,.272,grey)
        else:
            blackberry(b,.5,.235,.631,.026,dark)
        panel_seams(b,(.331,.513))
        b.word(d.number,.5,.405,.451,.122,'bold','#CD1828','#761522',outline=2,stretch=True)
        b.word('QUALCOMM',.5,.601 if w07 else .685,.675,.021,'regular',dark,stretch=True)
        supplier(b,.5,.665 if w07 else .605,.682,.021,dark)
        primax(b,.5,.757,.65,.061,dark,True)
        star(b,.5,.896,.513,.097,CARBON,'#747980')
    elif part=='sill':
        b.clear(dark if w07 else silver)
        petronas(b,.51,.466,.281,.393,cyan,PAPER)
        b.word('PETRONAS',.514,.772,.498,.087,'black',PAPER if w07 else dark,stretch=True)
    elif part=='frontEnd':
        b.clear(dark)
        pin(b,[(.028,.718),(.334,.842),(.654,.797),(.951,.641)],'#383C44',.012)
        if w07:
            b.word('Qualcomm',.418,.346,.619,.126,'regular',PAPER)
    elif part=='frontWing':
        wash(b,[(0,silver),(.39,'#CBD2D7'),(.834,cyan),(.947,'#12575B'),(1,dark)])
        b.path([(0,0),(.299,0),(.419,.431),(.37,.911),(.298,1),(0,1)],dark)
        for i in range(3):
            pin(b,arc((.283+.05*i,.219),(.357+.038*i,.411),(.326+.063*i,.678),
                      (.221+.071*i,.922)),silver,.014)
    elif part=='frontFlap':
        b.clear(silver)
        b.path([(0,0),(.286,0),(.392,1),(0,1)],dark)
        if w07:
            flap_oil(b,d,.657,.389,dark)
        else:
            b.word('PETRONAS',.557,.103,.288,.109,'black',dark,stretch=True)
    elif part=='rearEnd':
        b.clear(dark if w07 else silver)
        if not w07:
            edge=arc((0,.668),(.369,.695),(.936,.556),(1,.149))
            pin(b,edge,'#8D959E',.023)
        b.word('EPSON',.556,.295,.496,.101,'bold',PAPER if w07 else dark,stretch=True)
    elif part=='rearWing':
        wash(b,[(0,'#161D21'),(.383,'#262D32'),(.653,'#394247'),(.86,'#62686B'),(1,dark)])
    elif part=='flap':
        wash(b,[(0,'#009B9B'),(.529,cyan),(1,'#079BA5')])
        b.word('PETRONAS',.5,.482,.907,.651,'bold',PAPER,stretch=True)
    elif part=='flapRear':
        b.clear('#41484C')
        b.rect(0,.761,1,1,dark)
    else:
        return False
    return True


def electric(b, x, y, w, h):
    s=-1 if b.left else 1
    amg(b,x,y-.247*h,w,.447*h,PAPER,False)
    b.word('EQ',x-s*.349*w,y+.271*h,.247*w,.397*h,'italic','#55B7DF',stretch=True)
    b.word('POWER+',x+s*.121*w,y+.271*h,.651*w,.371*h,'regular',PAPER,stretch=True)


def flag(b, x, y, w, h):
    s=-1 if b.left else 1
    b.rect(x-w*.5,y-h*.5,x+w*.5,y+h*.5,'#0E2034')
    b.rect(x-s*w*.469,y-h*.341,x,y+h*.341,PAPER)
    b.rect(x,y-h*.341,x+s*w*.469,y+h*.341,'#C50E30')


def streamlines(b, silver, grey, cyan, dark, w09):
    """Eight near parallel, intersecting traces on the W08, three on the W09."""
    p=Spray(b,silver)
    x,y,f=p.x,p.y,p.transition
    band=.482+.146*(1-x)-.206*(1-x)**2
    p.airbrush(grey,f(band-.227,band+.022,y))
    p.airbrush(dark,f(band-.021,band+.157,y))
    p.airbrush(dark,f(.291,.119,x)*f(.047,.248,y))
    if not w09:
        mask=f(.183,.556,x)*f(.389,.02,abs(y-.713+.325*x))
        p.airbrush('#10747C',mask)
        p.airbrush(cyan,mask*f(.768,.226,y)*.72)
    p.finish()
    if w09:
        for i,col in enumerate((cyan,'#198F96','#14787F')):
            line=arc((.119,.309),(.403,.644+.171*i),(.636,.556+.186*i),(.998,.464-.083*i))
            pin(b,line,col,.012+.002*i)
    else:
        for i,col in enumerate((cyan,'#41EEE9','#00B4B5','#007E81','#1CB3AC',
                                '#00747F','#04CBCA','#7CD3D9','#18959A')):
            line=arc((.191,.455+.014*i),(.378,.484+.025*i),(.686,.738+.007*i),
                     (1.109,.32-.027*i))
            pin(b,line,col,.009 if i%2 else .013)
        pin(b,arc((.332,.78),(.666,.804),(.786,.531),(1,.466)),cyan,.007)


def merc_wing(b, part, silver, grey, cyan, dark, w09, d):
    if part=='frontEnd':
        b.clear(dark)
        pin(b,[(.128,.776),(.393,.834),(.718,.728),(.916,.608)],'#454952',.018)
    elif part in ('frontWing','frontFlap'):
        wash(b,[(0,dark),(.232,dark),(.357,'#156572'),(.47,cyan),(.708,silver),(.91,'#D6DAE1')],True)
        for k,tint in enumerate((PAPER,grey,cyan,grey,dark)):
            x=.244+.051*k
            pin(b,arc((x,-.021),(x+.078,.272),(x+.083,.685),(x+.012,1.012)),tint,.017)
        if part=='frontFlap':
            flap_oil(b,d,.713,.362,dark)
            pin(b,[(0,.876),(.633,.882),(.871,.897),(.99,.901)],grey,.027)
    elif part=='rearEnd':
        wash(b,[(0,'#2E333C'),(.347,dark),(.936,CARBON)])
        b.word('EPSON',.476,.312,.568,.125,'bold',PAPER,stretch=True)
    elif part in ('flap','rearWing'):
        wash(b,[(0,dark),(.136,'#066D76'),(.298,'#0BB5B6'),(.477,cyan),
                (.735,'#09B6B7'),(.887,'#095E65'),(1,dark)],True)
        if part=='flap':
            b.word('PETRONAS',.5,.481,.879,.689,'bold',PAPER,stretch=True)
        else:
            for x in (.12,.162,.213,.788,.842,.896):
                pin(b,[(x,0),(x+.005,.505),(x+.017,.944)],cyan,.047)
            pin(b,[(0,.831),(.401,.906),(.761,.907),(1,.836)],'#303A43',.249)
    elif part=='flapRear':
        if w09:
            wash(b,[(0,'#C2CBD1'),(.137,'#D6DEE4'),(.636,'#AEB8C2'),(.996,'#889299')])
        else:
            wash(b,[(0,'#41474E'),(.362,CARBON),(.713,dark),(.996,'#2D3138')])
    else:
        return False
    return True


def long_car(b, part, d, c):
    """W08 #44 (early season) and W09 #77."""
    silver,grey,cyan,dark=d.art['colors']
    w09=d.year==2018
    colour='#149FDE' if w09 else '#D41925'
    if part in ('cover','fin'):
        b,p=body_field(b,part,d,silver)
        x,y,f=p.x,p.y,p.transition
        mid=.597-.439*x+.201*x*x
        slope=f(.21,.036,abs(.268-.554*x-y))
        p.airbrush(grey,f(.27,.036,abs(y-mid))*f(.081,.596,x))
        p.airbrush(grey,f(.066,.371,y)*f(.898,.419,y)*f(.079,.402,x))
        p.airbrush(dark,f(.254,.602,x)*f(.034,.359,y)*f(.808,.472,y))
        p.airbrush(dark,f(.182,.013,x)*f(.774,.221,y))
        p.airbrush('#D8E0E7',slope*.334)
        p.finish()
        star(b,.62,.468,.144,.45,PAPER,'#939CA7')
        electric(b,.435,.683,.188,.128)
        b.oval(.827,.67,.029,.081,'#CE1429')
        b.oval(.827,.67,.027,.071,grey)
        b.word('E',.827,.664,.039,.096,'bold','#E22437')
        if w09:
            b.word(d.number,.124,.701,.164,.398,'fast',colour,grey,outline=8,stretch=True)
            b.word('Qualcomm',.853,.144,.182,.087,'bold',dark,stretch=True)
        else:
            b.word('BOSS',.937,.546,.113,.126,'serif',PAPER,stretch=True)
    elif part=='deck':
        wash(b,[(0,'#7A848F'),(.303,silver),(.713,'#CED7DF'),(.983,silver)])
        b.path(arc((.348,.995),(.281,.612),(.29,.446),(-.003,.227))+[(0,1)],grey)
        if w09:
            primax(b,.153,.579,.149,.153,PAPER)
        else:
            pin(b,arc((.421,.991),(.712,.946),(.864,.966),(.974,1.006)),cyan,.032)
    elif part=='pod':
        streamlines(b,silver,grey,cyan,dark,w09)
        b.word('PETRONAS',.688,.383 if w09 else .446,.481,.221,'bold',PAPER,
               '#384755' if w09 else '#055757',angle=2,outline=4,stretch=True)
        if w09:
            primax(b,.188,.376,.13,.123,PAPER)
    elif part=='cockpit':
        wash(b,[(0,dark),(.236,grey),(.491,silver),(.807,'#CFD6D9'),(.979,grey)])
        if w09:
            flag(b,.412,.322,.111,.162)
        else:
            b.word('BOSS',.138,.29,.198,.124,'serif',PAPER,stretch=True)
    elif part=='tub':
        wash(b,[(0,silver),(.204,'#CED4D9'),(.434,grey),(.633,dark)])
        for k,tint in enumerate((cyan,'#0B9EA7','#14424E','#1F9EA2')):
            line=arc((-.02,.556+.086*k),(.206,.191+.068*k),(.413,.251+.068*k),
                     (.667,.311+.037*k))
            pin(b,line,tint,.013+.004*k)
        pin(b,[(.573,.281),(.712,.312),(.892,.566),(.99,.784)],cyan,.021)
    elif part=='sill':
        b.clear(dark)
        for k,tint in enumerate(('#1D989E',cyan,'#36A7A8')):
            line=arc((0,.474+.105*k),(.156,.277+.109*k),(.384,.157+.151*k),
                     (.758,.164+.043*k))
            pin(b,line,tint,.024)
        if w09:
            petronas(b,.179,.485,.174,.394,cyan,PAPER)
    elif part=='nose':
        wash(b,[(0,'#CCD5DC'),(.321,silver),(.827,'#CBD6DB')])
        if w09:
            primax(b,.5,.083,.671,.061,grey,True)
            petronas(b,.5,.712,.449,.076,cyan,PAPER)
            supplier(b,.5,.811,.589,.025,dark)
        else:
            petronas(b,.5,.078,.373,.071,cyan,PAPER)
            b.word('PETRONAS',.5,.148,.483,.024,'bold',dark,stretch=True)
            b.word('Qualcomm',.5,.623,.668,.022,'regular',dark,stretch=True)
            supplier(b,.5,.68,.641,.021,dark)
            primax(b,.5,.757,.663,.059,dark,True)
        panel_seams(b,(.212,.401))
        b.word(d.number,.5,.305,.719,.118,'bold',colour,grey,outline=3,stretch=True)
        star(b,.5,.906,.579,.108,grey,'#697685')
    else:
        return merc_wing(b,part,silver,grey,cyan,dark,w09,d)
    return True
