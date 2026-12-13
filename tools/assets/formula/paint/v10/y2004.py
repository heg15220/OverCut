"""2004. BAR 006, Jaguar R5 and the China-specification R5B."""

from livery import pin

from .marks import (
    BLACK, BLUE, WHITE, bib, bulls, castrol, container, gradient, hexagon,
    leaper, letter, lucky, michelin, paint, path, side, stack,
)
from .y2001 import att
from .y2003 import bar as bar005


def bar(b,p,d,c,l,alt):
    """BAR 006. Red, champagne and black bars stop short of the white nose tip."""
    white,red,gold,ink=c['base'],c['second'],c['accent'],c['dark']
    champagne='#B9AF7D'
    if p=='pod':
        lucky(b,.747,.472,.345,1.289,white,tilt=14)
        b.rect(.028,.942,.908,1,ink)
        michelin(b,.451,.972,.17,.064,white)
        letter(b,'LUCKY STRIKE',.901,.058,.158,.046,'black',ink)
    elif p=='deck':
        b.clear(white)
        lucky(b,.747,1.153,.344,.75,white,line=False)
        letter(b,'LUCKY STRIKE',.674,.534,.474,.161,'black',ink)
        path(b,[(0,.0),(.345,.11),(.272,.348),(.0,.397)],ink)
    elif p=='cover':
        b.clear(white)
        path(b,[(.0,0),(1,.0),(1,.456),(.79,.487),(.0,.83)],ink)
        path(b,[(.421,0),(.714,0),(.795,.481),(.562,.584)],champagne)
        path(b,[(.743,.0),(1,.0),(1,.727),(.837,.56)],red)
        pin(b,[(.723,.0),(.794,.481),(.845,.596)],white,.019)
        letter(b,'HONDA',.551,.702,.515,.167,'serif',red,angle=6)
        lucky(b,.863,.167,.112,.171,white,tilt=0)
        b.oval(.877,.414,.048,.077,white)
        b.oval(.877,.414,.044,.067,red)
        letter(b,'E',.877,.414,.041,.067,'bold',white)
    elif p=='cockpit':
        b.clear(red)
        path(b,[(.0,.341),(.4,.627),(.791,.716),(1,.693),(1,1),(0,1)],white)
        container(b,.453,.464,.139,.109,ink)
        letter(b,'BAR',.453,.465,.114,.064,'fast',white)
        letter(b,'Ray-Ban',.848,.502,.207,.158,'italic',white)
    elif p=='tub':
        b.clear(white)
        for u,v,col in ((-.041,.2,red),(.208,.448,champagne),(.456,.733,ink)):
            path(b,[(u,.012),(v,.013),(v+.028,.27),(u+.031,.264)],col)
        letter(b,'Ray-Ban',.112,.139,.129,.135,'italic',white)
        letter(b,'INTERCOND',.336,.14,.181,.074,'bold',white)
        letter(b,'BARf1.com',.839,.491,.142,.118,'bold',ink)
        for k in (-1,0,1):
            b.path([(.158,.501),(.123+k*.018,.368+.038*abs(k)),(.158+k*.027,.354),
                    (.169,.478)],ink)
        letter(b,'BRITISH AMERICAN',.158,.546,.116,.052,'serif',ink)
        letter(b,'TOBACCO',.158,.611,.084,.047,'serif',ink)
    elif p=='nose':
        lucky(b,.5,.122,.643,.118,white,tilt=11)
        bib(b,d,.501,.375,.541,.091,'bold',ink)
        lucky(b,.5,.69,.59,.109,white,tilt=0)
        letter(b,'WORLD',.5,.789,.39,.022,'fast',BLUE)
        letter(b,'RACING',.5,.816,.428,.02,'bold',BLUE)
        container(b,.5,.895,.231,.049,red)
        letter(b,'H',.502,.895,.177,.034,'bold',white)
    elif p=='fin':
        b.clear(white)
        pin(b,[(.213,.86),(.999,.834)],ink,.016)
    elif p=='frontEnd':
        b.clear(ink)
        letter(b,'LUCKIES',.417,.528,.714,.264,'black',white)
    elif p=='rearEnd':
        b.clear(ink)
        stack(b,[('MAC',.094,.413,.096,'fast',white),
                 ('TOOLS',.17,.411,.052,'black',white)],x=.665)
        letter(b,'INTERCOND',.478,.29,.794,.082,'bold',white)
        b.oval(.321,.619,.269,.148,white)
        b.oval(.321,.619,.248,.137,ink)
        letter(b,'LUCKY',.323,.579,.385,.066,'black',white)
        letter(b,'STRIKE',.324,.662,.414,.067,'black',white)
    else:
        return bar005(b,p,d,c,l,alt)


# Compact stroke drawings for Klien's Shanghai R5B. Vector lettering makes this
# reproducible on Blender hosts without CJK fonts. Grid 0..20, y descending.
SHANGHAI = {
    '滙': (
        ((1,1),(4,4)),((0,6),(3,8)),((1,13),(2,16),(5,6)),((2,15),(3,19)),
        ((7,19),(7,1),(19,1)),((7,19),(20,19)),((12,2),(8,9)),
        ((10,6),(10,17)),((14,3),(16,5)),((11,6),(19,6)),((14,6),(14,16)),
        ((10,9),(19,9)),((10,12),(19,12)),((10,16),(19,16)),
    ),
    '豐': (
        ((2,1),(2,8),(18,8),(18,1)),((10,0),(10,8)),
        ((4,2),(8,2)),((4,4),(8,4)),((4,6),(8,6)),((6,0),(6,7)),
        ((12,2),(16,2)),((12,4),(16,4)),((12,6),(16,6)),((14,0),(14,7)),
        ((1,10),(19,10)),((4,12),(16,12),(16,15),(4,15),(4,12)),
        ((6,15),(8,19)),((14,15),(12,19)),((0,19),(20,19)),
    ),
    '捷': (
        ((4,0),(4,19),(1,18)),((0,5),(7,5)),((0,13),(7,10)),
        ((8,2),(20,2)),((13,0),(13,17)),((8,5),(18,5),(18,11),(8,11)),
        ((7,8),(20,8)),((13,14),(18,14)),((10,12),(9,16),(6,19)),
        ((9,15),(13,18),(20,19)),
    ),
    '豹': (
        ((0,3),(9,0)),((0,4),(2,7)),((4,3),(5,5)),((9,3),(3,8),(0,9)),
        ((5,7),(8,11),(8,17),(6,20),(3,18)),((6,10),(3,12),(0,13)),
        ((7,13),(4,16),(0,18)),((14,0),(10,8)),((13,4),(19,4),(18,18),(16,19),(14,17)),
        ((12,9),(15,12)),
    ),
}


def logotype(b,name,x,y,w,h,ink):
    for i,c in enumerate(name):
        u=side(b,x,(i-.5)*.546*w)
        for stroke in SHANGHAI[c]:
            pts=[(side(b,u,(a-10)*w*.0217),y+(v-10)*h*.0495) for a,v in stroke]
            pin(b,pts,ink,h*(.051 if stroke[0][1]==stroke[1][1] else .073))


def dupont(b,x,y,w,h,ground):
    b.oval(x,y,w*.497,h*.489,WHITE)
    b.oval(x,y,w*.473,h*.442,ground)
    letter(b,'DU PONT',x,y,w*.832,h*.68,'narrow',WHITE)


def hangar(b,x,y,w,h):
    bulls(b,x,y-h*.152,w*.689,h*.558)
    letter(b,'HANGAR-7',x,y+h*.294,w,.304*h,'serif',WHITE)


def jaguar(b,p,d,c,l,alt):
    """R5 at Monza and R5B-06, the lightened car No. 15 in China."""
    china=d.id.endswith('r5b')
    green,white,red,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        b.clear(white)
        path(b,[(.0,.0),(.563,.0),(.456,.584),(.543,.968),(.0,.878)],green)
        path(b,[(.0,.0),(.997,.0),(.994,.093),(.571,.157),(.223,.247),(.0,.336)],green)
        hexagon(b,.731,.528,.529,.918,red)
        b.rect(.021,.936,1,1,ink)
    elif p=='deck':
        b.clear(green)
        gradient(b,green,'#33865C',.293,.707)
        gradient(b,'#33865C',green,.707,.953)
        b.oval(.889,.788,.056,.117,white)
        b.oval(.889,.788,.051,.11,red)
        b.oval(.889,.788,.04,.084,white)
        container(b,.889,.85,.138,.093,ink)
        letter(b,'BECK’S',.889,.85,.129,.061,'bold',white)
        castrol(b,.525,.264,.141,.099)
    elif p=='cover':
        gradient(b,ink,green,.031,.818)
        leaper(b,.036,.096,.835,.747)
        castrol(b,.791,.734,.144,.074)
        letter(b,'BECK’S',.84,.097,.171,.071,'bold',white)
    elif p=='cockpit':
        b.clear(green)
        u=side(b,.43,-.057)
        if china:
            logotype(b,'滙豐',u,.514,.232,.185,white)
        else:
            letter(b,'HSBC',u,.521,.247,.17,'serif',white)
        hexagon(b,side(b,.434,.151),.521,.129,.159,red)
    elif p=='sill':
        b.clear(white)
        if china:
            logotype(b,'捷豹',.406,.653,.41,.224,ink)
        else:
            container(b,.18,.733,.129,.164,green)
            letter(b,'R',.236,.731,.201,.162,'fast',red)
            letter(b,'PERFORMANCE',.494,.762,.31,.053,'fast',ink)
    elif p=='tub':
        b.clear(green)
        line=[(.0,.099),((.249,.108),(.263,.357),(.49,.841))]
        path(b,line+[(.62,1),(.0,1)],white)
        path(b,line,red,.046)
        att(b,.096,.342,.152,.151,'#2E79AD')
        dupont(b,.794,.464,.144,.231,green)
        container(b,.624,.247,.115,.129,BLUE)
        michelin(b,.624,.249,.109,.094)
    elif p=='nose':
        dupont(b,.499,.122,.623,.059,green)
        letter(b,'UGS',.504,.233,.424,.037,'bold',white)
        hangar(b,.503,.375,.544,.082)
        letter(b,'15' if china else d.number,.502,.561,.588,.086,'bold',white)
        for k in range(5):
            b.oval(.507,.726-.011*k,.126-.012*k,.011,white)
        b.oval(.508,.666,.05,.011,white)
        pin(b,[(.496,.68),(.343,.671),(.317,.628)],white,.006)
        dupont(b,.502,.809,.416,.043,green)
        b.oval(.504,.912,.107,.021,white)
        b.oval(.504,.912,.087,.017,red)
        letter(b,'J',.507,.912,.069,.021,'italic',white)
    elif p=='fin':
        b.clear(green)
        hangar(b,.494,.467,.873,.464)
    elif p=='frontWing':
        b.clear(red)
        letter(b,'neer' if b.left else 'Pio',.594,.738,.703,.279,'fast',white)
    elif p=='frontFlap':
        b.clear(white)
        letter(b,'UGS',.427,.588,.286,.357,'bold',BLUE)
        path(b,[(.271,.411),(.355,.101),(.331,.387),(.325,.194),(.24,.212)],BLUE)
        return True
    elif p=='frontEnd':
        b.clear(white)
        letter(b,'HSBC',side(b,.421,-.094),.609,.482,.343,'serif',BLACK)
        hexagon(b,side(b,.429,.273),.611,.243,.281,red)
    elif p=='rearEnd':
        b.clear(green)
        container(b,.463,.215,.836,.119,BLUE)
        michelin(b,.464,.216,.806,.089)
        hangar(b,.398,.574,.591,.248)
    elif p=='flap':
        b.clear(white)
        for u in (.257,.743):
            hexagon(b,u,.518,.51,1.059,red)
    elif p=='flapRear':
        b.clear(white)
        if china:
            logotype(b,'滙豐',.341,.477,.428,.661,ink)
        else:
            letter(b,'HSBC',.357,.48,.509,.704,'serif',ink)
        hexagon(b,.756,.491,.273,.814,red)


ARTISTS = {
    '2004-bar-006': bar,
    '2004-jaguar-r5': jaguar,
    '2004-jaguar-r5b': jaguar,
}


def draw(b, part, d, c, l, alternate):
    return paint(ARTISTS, b, part, d, c, l, alternate)
