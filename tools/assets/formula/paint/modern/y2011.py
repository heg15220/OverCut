"""Body graphics based on the photographs in research/modern/2011.json."""
from livery import pin
from paint.modern.marks import CARBON, PAPER, arc, icon, panel_seams, row, supplier, wash
from paint.modern.projection import flank
from paint.modern.lettering import Nib
from math import cos, sin, tau


def draw(b, part, d, c, l, alternate):
    painter = {
        'williams': fw33,
        'virgin': mvr02,
    }.get(d.team)
    return painter(b, part, d, c) if painter else False


def script(b,x,y,w,h,ink):
    """Connected italic strokes and the sharp rising underline."""
    pen=Nib(b,x,y,w,h,221,ink,-.069)
    pen.trace((2,29,2),(24,17,26,12,30,17,8),(32,34,26,56,31,76,5),
              (47,51,59,21,82,6,2))
    pen.trace((69,45,7),(61,56,53,75,68,64,5),(72,62,81,53,87,48,3))
    pen.dot(76,31,7)
    pen.trace((82,61,6),(90,46,99,29,92,44,5),(93,43,105,34,116,31,2))
    pen.trace((136,30,3),(120,23,96,55,109,55,6),(119,52,134,37,138,33,5),
              (130,50,109,99,90,94,5),(80,88,102,70,128,60,2))
    pen.trace((157,25,7),(143,46,138,58,162,36,3))
    pen.dot(164,14,7)
    pen.trace((171,23,6),(169,29,164,37,162,42,5),(176,32,193,10,188,28,5),
              (183,44,195,34,215,19,3))
    pen.trace((8,96,3),(53,76,147,50,219,43,5))


def marussia(b,x,y,w,h):
    icon(b,x,y,w,h,(
        ((0,.17),(.128,.032),(.5,.317),(.868,.032),(1,.17),(.84,.71),(.5,.964),(.17,.71)),
    ),'#173D79')
    icon(b,x,y,w,h,(
        ((.04,.179),(.501,.45),(.964,.177),(.743,.737),(.5,.814),(.259,.731)),
    ),PAPER)
    icon(b,x,y,w,h,(
        ((.169,.429),(.505,.606),(.83,.412),(.758,.625),(.497,.817),(.244,.634)),
    ),'#BF2327')


def qnet(b,x,y,w,h):
    b.word('QNET',x,y,w,h*.796,'bold',PAPER,stretch=True)
    icon(b,x,y,w,h,(((.157,.13),(.32,.213),(.488,.164),(.297,.352)),),'#EC843B')


def manor_side(b,d):
    red,black,white,_=d.art['colors']
    if b.layer=='pod':
        wash(b,[(0,'#2C3039'),(.518,black),(.924,CARBON)])
        end=arc((.759,.386),(.871,.388),(.926,.46),(.954,.659))
        end+=arc((.954,.659),(.974,.759),(.993,.818),(1,.832))
        b.path(end+[(1,0),(.782,0)],red)
        pin(b,end,white,.022)
        b.word('UST Global',.54,.339,.184,.043,'bold',white)
    else:
        wash(b,[(0,black),(.421,'#282B34'),(.606,black),(.771,CARBON)])
        edge=arc((.029,.405),(.225,.216),(.471,.079),(.548,.17))
        edge+=arc((.548,.17),(.601,.213),(.691,.324),(.794,.393))
        b.path([(0,0),(.812,0)]+edge[::-1],red)
        pin(b,edge,white,.021)
        b.word('MARUSSIA',.38,.337,.325,.075,'fast',white,angle=4,stretch=True)
        marussia(b,.606,.296,.079,.062)
        b.word('UST Global',.422,.441,.165,.044,'bold',white,angle=4,stretch=True)
        b.rect(.622,.03,.729,.113,white)
        b.word('CSC',.675,.071,.091,.054,'bold','#951A17',stretch=True)
        b.oval(.536,.215,.022,.049,white)
        b.oval(.536,.215,.02,.045,black)
        b.word('E',.536,.212,.017,.043,'regular',white)


def mvr02(b,part,d,c):
    red,black,white,_=d.art['colors']
    if part in ('pod','cover','deck','fin'):
        flank(b,part,d,manor_side,split=True)
        if part=='cover':
            # A narrow, red dorsal stripe runs aft from the hoop. Place its
            # white hairline on the interpolated crown of the fitted cowl.
            from surface import spline
            peak=d.backbone
            dz=peak-d.form['hoop']
            lower=d.form['uvCowlSill']
            xs=d.backY
            stations=spline([(y,hi+weight*dz) for y,_,hi,_,_,_,weight in d.form['cowlTrace']],5)
            seam=[((y-xs*.125)/(.875*xs),(peak+.024-z)/(peak+.004-lower))
                  for y,z in stations if y<1.484]
            b.path(seam+[(seam[-1][0],-.04),(seam[0][0],-.04)],red)
            pin(b,seam,white,.009)
    elif part=='nose':
        b.clear(red)
        b.path([(.028,0),(.972,0),(.991,1),(.009,1)],white)
        b.path([(.083,0),(.917,0),(.952,.772),(.937,.825),(.063,.825),(.048,.772)],black)
        for r,ink in ((.064,white),(.061,black)):
            b.oval(.5,.465,r/b.aspect,r,ink)
        b.word(d.number,.5,.466,.492,.087,'fast',white,stretch=True)
        b.word('Quick',.499,.61,.535,.037,'bold',white,stretch=True)
        supplier(b,.504,.667,.538,.023)
        b.word('Q',.502,.732,.412,.081,'round',white)
        b.word('Quantel',.499,.797,.53,.024,'regular',white,stretch=True)
        marussia(b,.504,.872,.509,.053)
        b.word('MARUSSIA',.5,.915,.594,.016,'fast',CARBON,stretch=True)
        script(b,.5,.95,.409,.046,red)
        b.oval(.5,.994,.138,.011,CARBON)
        for x in (.438,.498,.562):
            b.rect(x-.004,.983,x+.004,1,'#AAAEB2')
        panel_seams(b,(.279,.551))
    elif part=='tub':
        b.clear(red)
        edge=arc((0,.802),(.422,.746),(.683,.468),(1,.206))
        b.path(edge+[(1,1),(0,1)],black)
        pin(b,edge,white,.036)
        b.path([(.691,0),(1,0),(1,.416),(.785,.26)],white)
        b.word('Quantel',.629,.302,.109,.081,'bold',white)
    elif part=='cockpit':
        b.clear(red)
        b.path([(0,0),(.361,0),(.177,.065),(.091,.077),(.012,.139),(0,.202)],white)
        b.word('ARMIN',.674,.347,.166,.101,'bold',white,stretch=True)
        b.word('STROM',.674,.432,.151,.044,'regular',white,stretch=True)
        b.path([(0,.837),(.361,.879),(.56,.937),(1,.913),(1,1),(0,1)],black)
        pin(b,[(0,.826),(.361,.86),(.56,.924),(1,.89)],white,.029)
    elif part=='rearEnd':
        b.clear(black)
        b.path([(0,0),(1,0),(1,.331),(.349,.287),(0,.357)],red)
        qnet(b,.564,.199,.721,.172)
        b.word('Quantel',.466,.452,.736,.126,'round',white,stretch=True)
        b.word(d.number,.181,.787,.17,.103,'fast',red,stretch=True)
    elif part in ('flap','flapRear'):
        b.clear(red if part=='flap' else black)
        script(b,.5,.477,.761,.835,white)
    elif part=='rearWing':
        b.clear(red)
        b.rect(0,.944,1,1,black)
    elif part=='frontWing':
        b.clear(black)
        b.path([(0,.033),(.551,.041),(.881,.115),(1,.303),(1,.453),(0,.519)],red)
        pin(b,[(0,.519),(.55,.469),(1,.453)],white,.042)
        qnet(b,.344,.711,.501,.266)
    elif part=='frontFlap':
        b.clear(red)
        b.path([(0,.035),(1,.543),(1,.727),(0,.364)],black)
        qnet(b,.493,.479,.776,.636)
    elif part=='frontEnd':
        b.clear(black)
        marussia(b,.785,.361,.244,.326)
        script(b,.423,.433,.426,.541,white)
        b.word('MARUSSIA VIRGIN RACING',.454,.81,.697,.082,'regular',white,stretch=True)
        b.rect(0,.927,1,.954,'#B2B7BA')
    else:
        return False
    return True


def globe(b, x, y, h, field, ink):
    r=.5*h
    w=r/b.aspect
    b.oval(x,y,w,r,ink)
    for k in range(-2,3):
        v=k*.316
        u=.985*(1-v*v)**.5
        pin(b,arc((x-w*u,y+r*v),(x-w*.77,y+r*(v+.39)),(x+w*.74,y+r*(v+.333)),
                  (x+w*u,y+r*v)),field,.061*h)


def att(b, x, y, w, h, field, ink=PAPER):
    s=-1 if b.left else 1
    globe(b,x-s*.312*w,y,min(h,.349*w*b.aspect),field,ink)
    b.word('at&t',x+s*.201*w,y,.589*w,.84*h,'regular',ink,stretch=True)


def petroglyph(b, x, y, h, ink):
    r=h*.5
    rx=r/b.aspect
    for i in range(4):
        a=i*tau/4
        for j in range(3):
            off=.218*j
            pts=[(x+rx*(u*cos(a)-v*sin(a)),y+r*(u*sin(a)+v*cos(a)))
                 for u,v in ((-.599+off,-.798),(.0,-.17-off),(.592-off,-.798))]
            pin(b,pts,ink,.056*h)


def pdvsa(b, x, y, w, h, ink):
    s=-1 if b.left else 1
    petroglyph(b,x-s*w*.378,y,min(h,.23*w*b.aspect),ink)
    b.word('PDVSA',x+s*w*.125,y,w*.736,h*.677,'black',ink,stretch=True)


def ring(b, x, y, h, ink):
    for k in range(18):
        for j in range(3):
            a=(k+.39*j)*tau/18
            r=(.45-.095*j)*h
            rr=(.036-.005*j)*h
            b.oval(x+cos(a)*r/b.aspect,y+sin(a)*r,rr/b.aspect,rr,ink)


def disk(b, x, y, height, d, ink):
    b.oval(x,y,.5*height/b.aspect,.5*height,PAPER)
    b.word(d.number,x,y,.356*height/b.aspect*len(d.number),height*.546,'black',ink,stretch=True)


def fw33(b, part, d, c):
    blue,white,maroon,dark=d.art['colors']
    light='#9DAEC1'
    if part in ('fin','cover'):
        b.clear(white)
        b.path(arc((-.03,.53),(.326,.514),(.671,.65),(1.05,.535))+[(1,.791),(0,.864)],dark)
        pin(b,arc((.007,.278),(.284,.461),(.371,.486),(.592,.53)),maroon,.031)
        b.word('randstad',.501,.704,.314,.124,'regular',white,stretch=True)
        pdvsa(b,.394,.91,.347,.143,maroon)
        att(b,.794,.324,.183,.161,white,dark)
    elif part=='pod':
        b.clear(white)
        # Three staggered, hooked tips narrow rapidly as they climb over the shoulder.
        for shift,ink in ((0,maroon),(.036,white),(.071,light),(.113,white),(.135,dark)):
            line=arc((.938,-.133),(.139+shift,.22),(.077+shift,.392),(.21+shift,.704))
            line+=arc((.21+shift,.704),(.265+shift,.854),(.291+shift,.929),(.337+shift,1.001))
            b.path(line+[(1,1),(1,-.12)],ink)
        disk(b,.737,.373,.319,d,dark)
        b.word('COSWORTH',.12,.311,.133,.066,'serif',dark)
    elif part=='deck':
        b.clear(white)
        b.word('randstad',.803,.266,.144,.097,'regular',dark)
        for tint,v in ((maroon,.566),(white,.636),(light,.689),(white,.779),(blue,.808)):
            b.path(arc((.145,.984),(.112,v-.16),(.645,v+.03),(1.02,v-.13))+
                   [(1.02,1.05),(.13,1.05)],tint)
        b.word('THOMSON REUTERS',.804,.872,.271,.067,'bold',white)
    elif part=='cockpit':
        b.clear(dark)
        b.path([(-.05,.22),(.876,.168),(1,.093),(1,.269),(.004,.41)],white)
        pin(b,[(0,.283),(.878,.223),(1,.155)],maroon,.04)
    elif part=='tub':
        b.clear(dark)
        att(b,.167,.359,.199,.259,dark)
        b.word('ORIS',.725,.494,.137,.151,'regular',white,stretch=True)
        b.path(arc((0,.109),(.389,.062),(.792,.041),(1.01,.71))+[(1,-.04),(0,-.04)],white)
        pin(b,[(0,.116),(.341,.085),(.447,.112)],light,.019)
    elif part=='nose':
        b.clear(white)
        for margin,ink in ((.05,maroon),(.074,white),(.099,blue)):
            b.path([(margin,0),(margin,.329)]+arc((margin,.329),(margin,.518),
                   (1-margin,.518),(1-margin,.329))+[(1-margin,0)],ink)
        b.path([(.092,.481),(.092,.798)]+arc((.092,.798),(.064,.992),(.941,.992),
               (.908,.798))+[(.908,.481)],dark)
        b.oval(.5,.086,.165,.039,white)
        b.oval(.5,.086,.135,.032,blue)
        icon(b,.5,.086,.3,.047,(((0,.678),(.282,.679),(.446,.103),(.634,.103),(.397,.84),
                                (0,.836)),((.351,.907),(.594,.908),(.724,.301),(1,.301),
                                         (1,.123),(.606,.12))),white)
        b.path([(.18,.134),(.244,.08),(.306,.134)],'#F6C42A')
        b.word('WILLIAMS F1',.5,.158,.58,.021,'bold',white,stretch=True)
        disk(b,.5,.347,.126,d,dark)
        supplier(b,.5,.515,.611,.03)
        icon(b,.5,.566,.478,.049,(((0,.83),(.323,.53),(.418,.514),(.69,0),(.772,.443),(.988,.75),
                                    (.884,.855),(.73,.688),(.684,.232),(.664,.911),(.51,.996)),),white)
        b.word('RIDGE',.5,.609,.467,.026,'bold',white,stretch=True)
        petroglyph(b,.5,.669,.096,white)
        b.word('PDVSA',.5,.746,.625,.04,'black',white,stretch=True)
        ring(b,.5,.805,.059,white)
        b.word('THOMSON',.5,.863,.551,.021,'bold',white,stretch=True)
        b.word('REUTERS',.5,.89,.486,.021,'bold',white,stretch=True)
    elif part=='rearEnd':
        b.clear(dark)
        s=-1 if b.left else 1
        ring(b,.447-s*.264,.354,.121,white)
        b.word('THOMSON',.427+s*.107,.296,.361,.081,'bold',white,stretch=True)
        b.word('REUTERS',.427+s*.107,.405,.342,.081,'bold',white,stretch=True)
    elif part=='frontEnd':
        b.clear(dark)
        b.word('ORIS',.437,.321,.746,.335,'regular',white,stretch=True)
        b.word('Swiss Watches',.424,.683,.691,.154,'regular',white,stretch=True)
        b.path([(.85,-.03),(1,.098),(1,1),(.792,1)],white)
    elif part in ('frontWing','frontFlap'):
        b.clear(white)
        if part=='frontWing':
            b.rect(.567,0,1.02,1,dark)
            b.rect(0,.775,1,1,dark)
        else:
            s=-1 if b.left else 1
            u=.314-s*.139
            b.oval(u,.474,.083,.32,dark)
            for k in range(4):
                v=.27+.121*k
                pin(b,arc((u-.086,v),(u-.063,v+.173),(u+.042,v+.163),(u+.078,v+.01)),white,.037)
            b.word('at&t',.314+s*.108,.49,.259,.474,'regular',dark,stretch=True)
    elif part in ('rearWing','flap','flapRear'):
        b.clear(white)
        if part=='flap':
            pdvsa(b,.5,.498,.847,.763,maroon)
        if part=='flapRear':
            b.word('Venezuela',.5,.516,.79,.631,'fast',dark,stretch=True)
    else:
        return False
    return True
