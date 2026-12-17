"""MP4/8 • Ayrton Senna, Monaco 1993. See research/pair/MP48.md."""
from paint.classic.craft import text, flag_name, hardware
from paint.classic.marks import number, gy, ford, marlboro
from paint.classic.partners import shell
from paint.classic.woking import courtaulds


def mp48(b,p,d,c):
    white,red,_,coal=d.art['colors']
    if p=='pod':
        b.clear(white)
        b.path([(0,0),(.399,0),(.538,.945),(.544,1),(0,1)],red)
        b.rect(.02,.947,1,1,coal)
        text(b,'COURTAULDS',.743,.093,.173,.055,coal)
        shell(b,.711,.392,.094,.341)
        text(b,'Shell',.711,.718,.214,.252,coal,'black')
    elif p=='sill':
        b.clear(white)
        b.path([(.674,0),(1,0),(1,1),(.954,1)],red)
        courtaulds(b,.426,.499,.238,.68,coal)
        for x in (.064,.908):
            hardware(b,x,.057,.016,.036)
        b.rect(0,.965,1,1,coal)
    elif p=='deck':
        b.clear(white)
        b.path([(0,0),(.152,0),(.399,1),(0,1)],red)
    elif p=='cover':
        b.clear(white)
        text(b,'Marlboro',.671,.489,.467,.245,coal,'serif')
        text(b,'HUGO',.815,.171,.061,.023,coal,'serif')
        text(b,'BOSS',.815,.215,.085,.056,coal,'serif')
        text(b,'GOODYEAR',.448,.659,.084,.023,coal)
    elif p=='cockpit':
        b.clear(white)
        b.path([(.796,0),(1,0),(1,1),(.914,.574)],red)
        marlboro(b,.453,.428,.431,.223,coal,red)
        flag_name(b,'A. SENNA',None,.218,.195,.16,.072,coal)
        courtaulds(b,.563,.783,.157,.352,coal)
    elif p=='tub':
        b.clear(white)
        b.path([(0,0),(.48,0),(.407,.334),(.32,.649),(.202,1),(0,1)],red)
        hardware(b,.52,.287,.014,.025)
    elif p=='nose':
        b.clear(white)
        b.path([(0,0),(1,0),(1,.384),(.499,.274),(0,.384)],red)
        text(b,'Marlboro',.501,.399,.824,.07,coal,'serif')
        number(b,d.number,.499,.572,.639,.125,red)
        shell(b,.5,.748,.416,.081)
        text(b,'Shell',.499,.812,.455,.039,coal,'black')
        gy(b,.499,.859,.538,.021,coal)
        ford(b,.5,.909,.493,.033)
        text(b,'McLaren',.502,.969,.188,.014,coal)
    elif p=='frontEnd':
        b.clear(white)
        gy(b,.477,.724,.751,.203,coal)
        text(b,'GOODYEAR',.182,.337,.123,.039,coal,'bold',76)
    elif p in ('frontWing','frontFlap'):
        b.clear(white)
        return p=='frontFlap'
    elif p=='rearEnd':
        b.clear(red)
        text(b,'K',.323,.178,.393,.28,white,'black',edge=coal,line=4)
        text(b,'KENWOOD',.327,.153,.358,.051,coal,'black',44)
        b.rect(.087,.376,.556,.71,white)
        b.path([(.103,.437),(.103,.683),(.405,.683)],red)
        text(b,'CAMOZZI',.321,.525,.435,.081,coal,'black',-38)
        number(b,d.number,.162,.849,.377,.243,white,edge=coal,width=4)
        ford(b,.421,.847,.263,.093)
    elif p in ('flap','flapRear'):
        b.clear(white)
        text(b,'Marlboro',.499,.501,.927,.709,coal,'serif')
    elif p in ('rearWing','rearLogo','coverTop'):
        b.clear(red)
