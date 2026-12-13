"""Body graphics based on the photographs in research/modern/2011.json."""
from livery import pin
from paint.modern.marks import CARBON, PAPER, arc, icon, panel_seams, row, supplier, wash
from math import cos, sin, tau


def draw(b, part, d, c, l, alternate):
    painter = {
        'williams': fw33,
    }.get(d.team)
    return painter(b, part, d, c) if painter else False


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
