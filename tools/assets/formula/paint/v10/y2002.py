"""2002 • A23, early F2001B and the revised British GP Jaguar R3B."""

from livery import pin

from .marks import (
    BLACK, BLUE, RED, WHITE, bib, bridgestone, bull, bulls, container,
    diamond, fiat, gradient, hexagon, hsbc, leaper, letter, michelin, orange_word,
    packet, paint, panel_text, path, scuderia, shell, side, vodafone,
)
from .y2001 import att


def arrows(b,p,d,c,l,alt):
    """Late A23: squared inlets, Orange side graphic, yellow intake and white Cosworth."""
    orange,black,white=c['base'],c['second'],c['accent']
    if p=='pod':
        path(b,[(0,0),(.227,.0),(.308,.206),
                ((.36,.637),(.498,.777),(.796,.812)),(.0,.763)],'#A63718')
        path(b,[(.0,.746),(.446,.809),(.897,.822),(1,.889),
                (.498,.887),(.206,.833)],orange)
        letter(b,'orange',.619,.493,.443,.418,'bold',orange)
        container(b,.891,.477,.091,.337,orange)
        letter(b,'orange',.891,.584,.081,.065,'bold',white)
    elif p=='deck':
        b.clear(orange)
        path(b,[(.0,.216),(.471,.306),(.683,.513),(.517,.47),
                (.207,.289),(.0,.393)],black)
        path(b,[(.0,.656),((.36,.62),(.691,.865),(1,.837)),
                (1,1),(0,1)],black)
        letter(b,'orange',.829,.639,.198,.127,'bold',white)
    elif p=='cover':
        b.clear(black)
        path(b,[(.572,.0),(1,.0),(1,.539),(.899,.514),(.75,.294)],orange)
        b.oval(.817,.307,.121,.217,'#F9CA32')
        bull(b,.716,.327,.258,.213,fill='#D22132',edge=white,outline=.052)
        letter(b,'Red Bull',.633,.551,.361,.182,'bold','#CA2332',white,outline=8)
        pin(b,[(.261,.71),(.611,.663),(.871,.699)],white,.019)
        letter(b,'COSWORTH',.555,.776,.381,.097,'bold',white)
        b.rect(.0,.873,1,1,orange)
    elif p=='cockpit':
        b.clear(black)
        b.rect(.352,.761,1,1,orange)
        letter(b,'orange',.6,.422,.223,.126,'bold',orange)
    elif p=='sill':
        b.clear(black)
        path(b,[(0,.804),(.199,.544),(.461,.566),(.314,.801)],orange)
        path(b,[(.519,.426),(.748,.337),(.861,.669),(.611,.674)],orange)
        letter(b,'LOST BOYS',.351,.364,.571,.116,'bold',white)
        diamond(b,.489,.184,.076,.094,RED,white)
        b.rect(0,.841,1,1,orange)
        letter(b,'BRIDGESTONE',.4,.916,.515,.067,'fast',black,white)
    elif p=='tub':
        b.clear(black)
        path(b,[(0,0),(1,0),(1,.871),(.846,.51),(.704,.227),(.363,.132),(.0,.149)],orange)
        pin(b,[(.617,.119),(.794,.253),(.924,.611)],'#E37416',.016)
        letter(b,'LOST BOYS',.177,.343,.142,.097,'bold',white)
    elif p=='nose':
        letter(b,'orange',.5,.186,.611,.057,'bold',white)
        bib(b,d,.498,.387,.52,.094,'fast',black,white)
        diamond(b,.498,.641,.472,.073,'#BF342B',white)
        letter(b,'LOST BOYS',.498,.711,.542,.027,'bold',white)
        bridgestone(b,.504,.788,.434,.074,black,white)
        container(b,.5,.884,.297,.049,white)
        letter(b,'P',.501,.884,.189,.033,'bold','#A42B21')
    elif p=='fin':
        b.clear(orange)
        b.oval(.817,.161,.192,.172,'#F5BB1C')
        bull(b,.626,.174,.519,.212,fill=RED,edge=white)
    elif p=='frontWing':
        b.clear(orange)
        b.rect(0,.0,1,.48,black)
        letter(b,'BRIDGESTONE',.506,.779,.627,.17,'fast',black,white,outline=7)
    elif p=='frontFlap':
        b.clear(black)
        bulls(b,.498,.304,.372,.482)
        letter(b,'Red Bull',.495,.736,.544,.392,'bold',RED,white,outline=7)
        return True
    elif p=='frontEnd':
        b.clear(orange)
        letter(b,'orange',.421,.614,.654,.382,'bold',white)
        b.rect(0,.883,1,.945,'#D64E14')
    elif p=='rearEnd':
        b.clear(black)
        b.rect(0,.0,1,.107,orange)
        b.rect(0,.291,1,.392,orange)
        letter(b,'LOST BOYS',.451,.199,.737,.098,'bold',white)
        bib(b,d,.366,.592,.478,.203,'bold',white)
    elif p in ('flap','flapRear'):
        b.clear(black)
        orange_word(b,.474,.509,.793,.736,orange)


def red_phone(b,x,y,w,h,red):
    vodafone(b,x,y,w,h,WHITE,False,red)


def ferrari(b,p,d,c,l,alt):
    """F2001B of the first rounds with the Vodafone 2002 graphics on the 2001 body."""
    red,white,gold,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        red_phone(b,.534,.474,.254,.973,red)
        letter(b,'vodafone',.539,.503,.133,.066,'bold',white)
        shell(b,.806,.405,.159,.577,white)
        bridgestone(b,.307,.216,.062,.141,ink,white)
        letter(b,'A.M.D.',.352,.587,.093,.076,'bold',white)
        letter(b,'SKF',.321,.695,.063,.078,'bold',white)
        letter(b,'brembo',.342,.789,.088,.061,'regular',white)
    elif p=='deck':
        b.clear(red)
        red_phone(b,.532,.936,.228,.516,red)
        red_phone(b,.898,.501,.074,.155,red)
        letter(b,'vodafone',.871,.738,.223,.106,'bold',white)
    elif p=='cover':
        path(b,[(.236,.805),(.681,.167),(.836,.387),(.936,.474),
                (.816,.803),(.418,.824)],white)
        letter(b,'Marlboro',.642,.58,.452,.239,'serif',ink)
        container(b,.879,.405,.081,.068,white)
        letter(b,'M',.881,.405,.053,.044,'bold',RED)
        pin(b,[(.111,.936),(.551,.862),(.926,.869)],'#BE161F',.023)
    elif p=='cockpit':
        letter(b,'Marlboro',.477,.641,.234,.112,'serif',white)
        container(b,.727,.381,.103,.071,white)
        letter(b,'AMD',.728,.38,.097,.044,'black',ink)
    elif p=='sill':
        b.clear(red)
        path(b,[(.0,.801),((.232,.677),(.364,.078),(.678,.04)),(.993,.012),(1,1),(0,1)],white)
        pin(b,[(.0,.927),(.326,.901),(.97,.871)],'#AC1B25',.043)
    elif p=='tub':
        scuderia(b,.144,.271,.073,.354)
        red_phone(b,.828,.474,.064,.305,red)
        pin(b,[(.277,.671),(.643,.711),(.922,.763)],'#A31A21',.013)
    elif p=='nose':
        packet(b,.5,.193,.711,.133,red)
        bib(b,d,.498,.382,.612,.092,'bold',ink,white)
        shell(b,.497,.513,.698,.111,white)
        red_phone(b,.5,.682,.489,.092,red)
        fiat(b,.501,.791,.504,.051)
        scuderia(b,.498,.887,.148,.037)
    elif p=='fin':
        b.clear(red)
        b.rect(.366,.0,.383,1,white)
    elif p=='frontWing':
        b.clear(white)
        b.rect(0,.888,1,1,red)
        letter(b,'BRIDGESTONE',.519,.727,.628,.173,'fast',ink)
    elif p=='frontFlap':
        b.clear(white)
        container(b,.428,.52,.417,.916,red)
        red_phone(b,.425,.354,.088,.43,red)
        letter(b,'vodafone',.427,.742,.33,.239,'bold',white)
        return True
    elif p=='frontEnd':
        letter(b,'vodafone',.425,.669,.717,.242,'bold',white)
        b.rect(0,.902,1,.947,red)
    elif p=='rearEnd':
        container(b,.475,.107,.897,.141,white)
        shell(b,side(b,.485,-.32),.112,.21,.103)
        letter(b,'Shell',side(b,.472,.104),.11,.533,.094,'black',ink)
        letter(b,'BRIDGESTONE',.461,.263,.842,.07,'fast',ink,white,outline=7)
        container(b,.471,.42,.856,.127,white)
        letter(b,'AMD',.426,.421,.658,.109,'black',ink)
        b.path([(.768,.389),(.851,.389),(.853,.452)],'#1B673E')
        red_phone(b,.437,.673,.449,.24,red)
    elif p in ('flap','flapRear'):
        panel_text(b,'Marlboro',white,ink,'serif',.855,.707)
        b.rect(0,.923,1,1,red)
    elif p=='rearLogo':
        b.clear(red)


def eds(b,x,y,w,h):
    u=side(b,x,-.219*w)
    b.oval(u,y,w*.253,h*.498,'#3465B4')
    letter(b,'EDS',side(b,x,.103*w),y,w*.702,h*.623,'italic','#1D3D7C',WHITE,outline=6)


def jaguar(b,p,d,c,l,alt):
    """R3B after the Silverstone package, square EDS block and DuPont oval on white."""
    green,white,red,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        b.clear(green)
        path(b,[(.266,.326),(.449,.228),(.878,.18),(.999,.224),
                (.999,.726),(.852,.871),(.357,.844),(.241,.536)],white)
        pin(b,[(.219,.322),(.501,.212),(.847,.169),(.995,.189)],red,.018)
        letter(b,'HSBC',.552,.497,.367,.351,'serif',BLACK)
        hexagon(b,.842,.498,.184,.303,red)
        container(b,.831,.085,.141,.129,white)
        eds(b,.832,.083,.131,.113)
        container(b,.588,.123,.119,.078,white)
        letter(b,'Castrol',.586,.124,.113,.061,'fast',red)
    elif p=='deck':
        b.clear(green)
        gradient(b,green,'#398B62',.134,.633)
        gradient(b,'#398B62',green,.633,.981)
        b.mark('hp',.72,.451,.114,.113)
        b.rect(.622,.731,.747,.854,white)
        eds(b,.686,.791,.126,.091)
        pin(b,[(.109,.021),(.416,.131),(.679,.104)],white,.016)
    elif p=='cover':
        gradient(b,ink,green,.03,.878)
        leaper(b,.052,.061,.832,.798)
        letter(b,'JAGUAR',.701,.798,.289,.125,'serif',white)
        letter(b,'BECK’S',.855,.1,.18,.081,'bold',white)
    elif p=='cockpit':
        att(b,.713,.645,.299,.209,white)
        b.mark('hp',.348,.671,.123,.111)
        b.rect(0,.888,1,.928,red)
    elif p=='sill':
        b.clear(green)
        path(b,[(.0,.049),(.809,.117),(.972,.151),(.0,.853)],white)
        for k,col in ((1.0,BLACK),(.966,white),(.917,'#DC3E2C'),(.734,'#EFEAE2')):
            b.oval(.433,.478,.402*k,.538*k,col)
        b.path([(.002,.563),(.859,.113),(.851,.351),(.0,.812)],BLACK)
        letter(b,'BECK’S',.426,.471,.696,.178,'black',white,angle=21)
        letter(b,'+',.317,.257,.131,.122,'bold',red)
        pin(b,[(.0,.046),(.718,.106),(.985,.157)],red,.025)
    elif p=='tub':
        path(b,[(.36,.511),(.685,.351),(.755,.295),
                ((.845,.277),(.931,.447),(1,.668)),(1,1),(.378,1)],white)
        path(b,[(.36,.511),(.685,.351),(.755,.295),
                ((.845,.277),(.931,.447),(1,.668))],red,.014)
        b.oval(.808,.548,.069,.101,red)
        b.oval(.808,.548,.066,.094,white)
        letter(b,'DUPONT',.809,.548,.106,.106,'narrow',red)
    elif p=='nose':
        b.mark('hp',.5,.184,.356,.072)
        letter(b,'JAGUAR',.501,.309,.612,.037,'serif',white)
        att(b,.497,.429,.579,.042,white)
        bib(b,d,.502,.592,.593,.101,'bold',white)
        letter(b,'BECK’S',.499,.73,.573,.052,'bold',white)
        b.oval(.5,.844,.129,.026,white)
        letter(b,'J',.5,.843,.113,.031,'italic',green)
    elif p=='frontWing':
        b.clear(white)
        gradient(b,white,green,.673,.899)
        b.rect(.0,.893,1,1,green)
    elif p=='frontFlap':
        b.clear(white)
        eds(b,.445,.507,.439,.657)
        return True
    elif p=='frontEnd':
        b.clear(white)
        hsbc(b,.431,.561,.731,.302,BLACK,True)
    elif p=='rearEnd':
        b.clear(white)
        container(b,.481,.106,.769,.109,BLUE)
        michelin(b,.478,.11,.737,.076,white)
        att(b,.438,.388,.797,.227,ink)
        bib(b,d,.37,.617,.469,.186,'regular',ink)
    elif p in ('flap','flapRear'):
        b.clear(white)
        letter(b,'HSBC',.355,.481,.503,.631,'serif',BLACK)
        hexagon(b,.747,.489,.257,.794)


ARTISTS = {
    '2002-arrows-a23': arrows,
    '2002-ferrari-f2001b': ferrari,
    '2002-jaguar-r3b': jaguar,
}


def draw(b, part, d, c, l, alternate):
    return paint(ARTISTS, b, part, d, c, l, alternate)
