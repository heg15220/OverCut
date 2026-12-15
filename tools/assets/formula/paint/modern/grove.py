"""Williams liveries. The pinstripes are constructed in the surface coordinate system."""
from math import cos, sin, tau

from livery import pin
from paint.modern.marks import CARBON, PAPER, arc, icon, panel_seams, row, supplier
from paint.modern.dorsal import Fin


NAVY = '#112041'
SKY = '#78D2F2'
ROSSO = '#ED2036'


def stripes(b, stations, vertical=False, bottom=None):
    """Expand a ribbon from stations (advance, ordinate, half-width)."""
    for ratio,ink in ((1,NAVY),(.885,SKY),(.676,NAVY),(.571,SKY),(.361,NAVY),(.285,ROSSO)):
        shape=[(x,v-ratio*r) for x,v,r in stations]
        shape+=[(x,v+ratio*(r if bottom is None else min(r,bottom-v))) for x,v,r in reversed(stations)]
        b.path([(v,u) for u,v in shape] if vertical else shape,ink)


def tick(b, x, y, w, h, color=NAVY):
    icon(b,x,y,w,h,(((.013,.456),(.329,.599),(.982,.01),(.368,.948)),),color)


def rexona(b, x, y, w, h, ink=NAVY):
    direction=-1 if b.left else 1
    tick(b,x-direction*w*.376,y,w*.241,h,ink)
    b.word('Rexona',x+direction*w*.127,y,w*.716,h*.813,'narrow',ink,stretch=True)


def jcb(b, x, y, w, h, yellow=True):
    fill='#F8AD1B' if yellow else PAPER
    b.rect(x-w/2,y-h/2,x+w/2,y+h/2,fill)
    b.rect(x-.45*w,y-.376*h,x+.45*w,y+.376*h,CARBON)
    b.word('JCB',x,y,w*.789,h*.524,'black',PAPER,stretch=True)


def w_mark(b, x, y, w, h, ink=NAVY):
    icon(b,x,y,w,h,(((.005,0),(.17,.007),(.33,.56),(.471,.16),(.544,.16),
                    (.693,.586),(.841,.01),(.988,.016),(.737,.996),(.655,.996),
                    (.506,.588),(.34,.99),(.246,.99)),),ink)


def petals(b, x, y, h, ink=PAPER):
    for k in range(12):
        a=k*tau/12
        b.path([(x+r*h/b.aspect*cos(a+off),y+r*h*sin(a+off))
                for r,off in ((.09,-.25),(.48,-.17),(.5,.123),(.255,.138))],ink)


def martini(b, part, d, c):
    white,blue,carmine,black=d.art['colors']
    y=d.year
    newer=y>=2017
    if part in ('fin','cover'):
        if part=='fin':
            b=Fin(b,d)
        b.clear(white)
        if y==2017:
            # Close around the roundel, then fan out on the tall outer blade.
            spine=arc((-.35,.012,.511),(.014,.099,.626),(.258,.732,.279),(.493,.732,.216))
            spine+=arc((.493,.732,.216),(.638,.743,.167),(.887,1.08,.121),(1.05,.814,.042))
        else:
            spine=arc((-.22,.515,.879),(.114,.571,.759),(.249,.72,.316),(.457,.724,.201))
            spine+=arc((.457,.724,.201),(.712,.781,.097),(.813,.885,.076),(1.04,.874,.061))
        stripes(b,spine,bottom=.962)
        b.oval(.466,.703,.086,.249,ROSSO)
        b.path([(.263,.605),(.412,.597),(.625,.613),(.673,.65),(.67,.836),(.402,.804),(.257,.841)],CARBON)
        b.word('MARTINI',.464,.713,.371,.146,'black',PAPER,stretch=True)
        if y==2018:
            b.word(d.number,.146,.628,.084,.184,'narrow',PAPER,stretch=True)
        else:
            b.word('randstad',.787,.222,.227,.135,'regular',NAVY,stretch=True)
            b.oval(.8,.497,.037,.11,ROSSO)
            b.oval(.8,.497,.034,.101,white)
            b.word('E',.8,.497,.056,.136,'bold',ROSSO)
            b.word('LIFE',.83,.672,.096,.071,'serif',NAVY)
    elif part=='deck':
        b.clear(white)
        stripes(b,arc((-.08,.099,.024),(.339,.033,.051),(.615,.018,.059),(1.04,.055,.049)))
        if y==2017:
            b.word('Canada Life',.327,.53,.229,.173,'serif',NAVY)
        if y==2015:
            b.word('Genworth',.84,.464,.207,.131,'regular',NAVY)
        if newer:
            for j in range(8):
                x=.659+j*.021
                pin(b,[(x,.122),(x+.014,.239)],'#83868B',.011)
    elif part=='pod':
        b.clear(white)
        b.path([(0,.638),(.248,.894),(.577,.981),(1,.999),(1,1),(0,1)],CARBON)
        rexona(b,.662 if newer else .628,.556 if newer else .457,.459 if newer else .494,.297)
        if y<2018:
            b.word('POWERED BY',.223,.507,.116,.055,'serif','#545760')
            b.word('Mercedes-Benz',.218,.609,.224,.103,'serif','#545760')
        else:
            jcb(b,.948,.133,.097,.129,False)
    elif part=='cockpit':
        b.clear(white)
        stripes(b,arc((-.02,.101,.109),(.295,.091,.103),(.839,.115,.098),(1.04,.091,.092)))
        if y<2018:
            if y>=2016:
                b.word('HACKETT',.508,.389,.297,.133,'serif',NAVY)
                b.word('L O N D O N',.508,.531,.161,.059,'serif',NAVY)
            b.word(d.number,.909,.721,.133,.247,'narrow' if newer else 'regular',NAVY,stretch=True)
        else:
            b.word('SMP RACING',.658,.471,.526,.172,'fast',NAVY)
    elif part=='tub':
        b.clear(white)
        stripes(b,arc((-.017,.019,.036),(.512,.027,.039),(.655,.142,.049),(.892,.613,.002)))
        b.path(arc((-.04,.636),(.15,.644),(.27,.415),(.761,.776))+[(1,.947),(1,1),(0,1)],CARBON)
        if y<2017:
            s=-1 if b.left else 1
            u=.13-s*.104
            b.rect(u-.022,.235,u+.022,.434,NAVY)
            b.word('BR',u,.331,.042,.113,'fast',PAPER,stretch=True)
            b.word('PETROBRAS',.13+s*.03,.335,.167,.112,'fast',NAVY,stretch=True)
        if y==2018:
            b.word('SMP RACING',.153,.258,.225,.154,'fast',NAVY,stretch=True)
    elif part=='nose':
        b.clear(white)
        for side in (-1,1):
            stripes(b,arc((-.01,.5+side*.366,.088),(.216,.5+side*.297,.09),
                          (.475,.5+side*.312,.088),(.874,.5+side*.553,.043)),True)
        panel_seams(b,(.205,.773))
        b.word(d.number,.5,.36,.451,.084,'black' if newer else 'bold',NAVY,stretch=True)
        if y==2018:
            tick(b,.5,.437,.242,.051)
            b.word('Rexona',.5,.504,.449,.03,'narrow',NAVY,stretch=True)
            b.word('Acronis',.5,.565,.438,.03,'regular',NAVY,stretch=True)
            b.word('Foin',.5,.623,.314,.03,'black',NAVY,stretch=True)
        elif y>=2016:
            b.word('avanade',.5,.544,.497,.031,'regular',NAVY,stretch=True)
            pin(b,[(.392,.516),(.482,.466),(.618,.512),(.432,.512),(.562,.481)],NAVY,.0024)
            if y==2017:
                b.word('WILLIAMS RACING',.5,.606,.56,.019,'fast',NAVY,stretch=True)
        else:
            b.word('HACKETT',.5,.664,.561,.032,'serif',NAVY,stretch=True)
            b.word('L O N D O N',.5,.698,.29,.017,'serif',NAVY,stretch=True)
        supplier(b,.5,.54 if y==2015 else .694,.563,.036,NAVY)
        b.word('ORIS',.5,.809,.582,.042,'bold',NAVY,stretch=True)
        b.word('Swiss Watches',.5,.853,.518,.019,'regular',NAVY,stretch=True)
        w_mark(b,.5,.971,.377,.016)
    elif part=='rearEnd':
        b.clear(CARBON)
        if newer:
            jcb(b,.495,.338,.612,.202)
        elif y==2015:
            s=-1 if b.left else 1
            b.word('Genworth',.494-s*.121,.39,.539,.106,'regular',PAPER,stretch=True)
            petals(b,.494+s*.313,.387,.133)
            b.word('W W I H U R I',.447,.568,.491,.091,'bold',PAPER,stretch=True)
        if y<2017:
            b.word('Esquire',.338,.695 if y==2015 else .515,.334,.091,'fast',PAPER,stretch=True)
    elif part=='frontEnd':
        b.clear(CARBON)
        if y<2017:
            b.word('KEMPPI' if y==2015 else 'W W I H U R I',.42,.482,.68,.274,'bold',PAPER,stretch=True)
    elif part in ('frontWing','frontFlap'):
        b.clear(CARBON)
        if part=='frontFlap' and y<2018:
            # The little outer cascade otherwise masks the final letters.
            rexona(b,.563,.447,.489,.59,PAPER)
    elif part=='rearWing':
        b.clear(PAPER)
        stripes(b,[(0,.5,.43),(1,.5,.43)],True)
    elif part in ('flap','flapRear'):
        b.clear(CARBON)
        if part=='flap':
            b.word('MARTINI',.5,.502,.814,.588,'black',PAPER,stretch=True)
    else:
        return False
    return True
