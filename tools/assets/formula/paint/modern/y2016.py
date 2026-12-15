"""Body graphics based on the photographs in research/modern/2016.json."""
from livery import pin
from paint.modern.enstone import rs16
from paint.modern.dorsal import Fin
from paint.modern.kannapolis import first
from paint.modern.grove import martini
from paint.modern.hinwil import early as sauber_early
from paint.modern.faenza import str10_11
from paint.modern.brackley import turbo
from paint.modern.silverstone import silver
from paint.modern.marks import CARBON, PAPER, arc, icon, panel_seams, row, supplier, wash
from paint.modern.scuderia import hybrid
from paint.modern.trim import trim


def draw(b, part, d, c, l, alternate):
    if trim(b,part,d,c):
        return True
    painter = {
        'ferrari': hybrid,
        'force-india': silver,
        'mercedes': turbo,
        'toro-rosso': str10_11,
        'sauber': sauber_early,
        'williams': martini,
        'haas': first,
        'manor': mrt05,
        'renault': rs16,
    }.get(d.team)
    return painter(b, part, d, c) if painter else False


def manor(b, x, y, w, h, ink, angle=0):
    s=-1 if b.left else 1
    dy=w*b.aspect*angle*.0043
    b.word('MANOR',x-s*.259*w,y+s*dy,.464*w,h,'black',ink,angle=angle,stretch=True)
    b.word('RACING',x+s*.248*w,y-s*dy,.489*w,h,'thin',ink,angle=angle,stretch=True)


def shazam(b, x, y, h, tone):
    w=h/b.aspect
    b.oval(x,y,.5*w,.5*h,tone)
    for s in (-1,1):
        half=arc((.089,-.303),(.428,-.372),(.476,-.108),(.256,.108))
        half+=arc((.256,.108),(.094,.273),(-.025,.334),(-.127,.106))
        pin(b,[(x+u*s*w,y+v*s*h) for u,v in half],PAPER,.082*h)


def mrt05(b, part, d, c):
    blue,orange,white,dark=d.art['colors']
    if part in ('cover','fin'):
        if part=='fin':
            b=Fin(b,d)
        b.clear(blue)
        limit=arc((.231,.84),(.194,.682),(.151,.336),(.114,-.01))
        b.path(limit+[(0,-.01),(0,1.04),(.293,1.04)],dark)
        shape=arc((1.04,.691),(.649,.712),(.446,.934),(.299,.957))
        shape+=arc((.299,.957),(.233,.953),(.208,.591),(.141,-.01))
        b.path(shape+[(1.04,-.01)],white)
        field=arc((1.04,.632),(.634,.581),(.382,.904),(.298,.873))
        field+=arc((.298,.873),(.241,.865),(.199,.452),(.156,-.01))
        b.path(field+[(1.04,-.01)],orange)
        b.path([(-.11,-.03),(.743,-.03),(.178,.32),(.102,.424),(-.21,.75)],dark)
        manor(b,.552,.81,.298,.061,dark,angle=7)
        b.oval(.776,.502,.032,.082,white)
        b.word('E',.776,.502,.045,.099,'black',orange,stretch=True)
    elif part in ('deck','pod'):
        b.clear(blue)
        if part=='deck':
            b.path(arc((.212,-.04),(.181,.291),(.306,.612),(.289,1.05))+[(0,1),(0,0)],dark)
            b.path(arc((.218,-.044),(.252,.151),(.687,.039),(1.04,.036))+[(1,0)],white)
            for k in range(3):
                u=.266+k*.029
                b.path([(u,.953),(u+.114,.841),(u+.108,.885)],'#173E83')
        else:
            b.path(arc((.295,0),(.163,.668),(.294,.877),(1,1))+[(0,1),(0,0)],dark)
            b.word(d.number,.926,.193,.085,.174,'bold',white,stretch=True)
            for x in (.427,.573,.719):
                shazam(b,x-.061,.782,.054,blue)
                manor(b,x,.782,.091,.022,white)
    elif part=='cockpit':
        b.clear(blue)
        b.path([(0,0),(1,0),(1,.151),(.26,.177),(.102,.082),(0,.182)],white)
        b.path([(0,0),(1,0),(1,.086),(.42,.091),(.195,.011),(0,.09)],orange)
    elif part=='tub':
        b.clear(blue)
        b.path(arc((0,.664),(.192,.663),(.426,.816),(.995,.888))+[(1,1),(0,1)],dark)
        pin(b,[(0,.036),(.73,.071),(.971,.253)],white,.037)
        pin(b,[(0,.01),(.743,.048),(.976,.224)],orange,.034)
    elif part=='nose':
        b.clear(blue)
        for u,v,tint in ((.043,.905,white),(.111,.876,orange)):
            b.path([(u,0),(u,v)]+arc((u,v),(u,v+.067),(1-u,v+.067),(1-u,v))+
                   [(1-u,0)],tint)
        b.word('MANOR',.5,.084,.625,.034,'black',white,stretch=True)
        b.word('RACING',.5,.129,.648,.031,'thin',white,stretch=True)
        panel_seams(b,(.236,.388))
        b.word(d.number,.5,.317,.563,.082,'black',white,stretch=True)
        icon(b,.5,.559,.531,.067,(((.015,.989),(.317,.511),(.672,.511),(.393,.988)),
                                  ((.446,.018),(.782,.018),(.991,.401),(.673,.401)),
                                  ((.714,.475),(.99,.48),(.82,.792),(.538,.79))),white)
        b.word('PERTAMINA',.5,.616,.538,.025,'black',white,stretch=True)
        supplier(b,.5,.679,.514,.033)
        for i in range(-3,4):
            u=.5+i*.059
            v=.051 if i<0 else -.051
            pin(b,[(u+v,.803),(u-v,.87)],white,.0046)
    elif part=='frontEnd':
        b.clear(blue)
        manor(b,.423,.419,.557,.182,white)
        b.path([(0,.891),(.731,.849),(.741,.427),(1,.314),(1,1),(0,1)],dark)
    elif part in ('frontWing','frontFlap'):
        b.clear(CARBON)
        if part=='frontFlap':
            b.word('MANOR',.837,.333,.223,.275,'black',white,stretch=True)
            b.word('RACING',.837,.678,.223,.265,'thin',white,stretch=True)
    elif part=='rearEnd':
        s=-1 if b.left else 1
        b.clear(dark)
        shazam(b,.483-s*.279,.327,.134,blue)
        b.word('SHAZAM',.48+s*.109,.327,.493,.091,'black',white,stretch=True)
    elif part in ('flap','flapRear','rearWing'):
        b.clear(dark)
        if part=='flap':
            b.word('PERTAMINA',.5,.511,.924,.689,'black',white,stretch=True)
        elif part=='flapRear':
            manor(b,.5,.452,.915,.516,white)
    else:
        return False
    return True
