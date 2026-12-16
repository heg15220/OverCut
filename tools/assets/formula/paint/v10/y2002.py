"""2002 • A23, early F2001B and the revised British GP Jaguar R3B."""

from livery import pin

from .marks import (
    BLACK, BLUE, RED, WHITE, bib, bridgestone, bull, bulls, container,
    diamond, fiat, gradient, hexagon, leaper, letter, michelin, orange_word,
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
        letter(b,'orange',.598,.491,.477,.455,'bold',orange)
        container(b,.904,.479,.085,.319,orange)
        letter(b,'orange',.904,.591,.08,.063,'bold',white)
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
        b.oval(.814,.283,.126,.234,'#F9CA32')
        bull(b,.704,.303,.269,.254,fill='#D22132',edge=white,outline=.052)
        letter(b,'Red Bull',.601,.54,.394,.174,'bold','#CA2332',white,outline=8)
        pin(b,[(.261,.71),(.611,.663),(.871,.699)],white,.019)
        letter(b,'COSWORTH',.555,.776,.381,.097,'bold',white)
        b.rect(.0,.873,1,1,orange)
    elif p=='cockpit':
        b.clear(black)
        b.rect(.352,.761,1,1,orange)
        letter(b,'orange',.6,.422,.223,.126,'bold',orange)
    elif p=='sill':
        b.clear(black)
        path(b,[(0,.824),(.143,.554),(.434,.527),(.314,.733)],orange)
        path(b,[(.488,.426),(.602,.416),(.826,.817),(.623,.804)],orange)
        path(b,[(.644,.288),(.882,.244),(.997,.243),(.996,.772),(.842,.715)],orange)
        letter(b,'LOST BOYS',.358,.367,.504,.124,'bold',white)
        diamond(b,.47,.216,.076,.094,RED,white)
        b.rect(0,.841,1,1,orange)
        letter(b,'BRIDGESTONE',.4,.916,.515,.067,'fast',black,white)
    elif p=='tub':
        b.clear(black)
        path(b,[(0,0),(1,0),(1,1),(.591,1),(.443,.787),(.371,.177),(.0,.149)],orange)
        pin(b,[(.442,.131),(.741,.097),(.919,.116)],'#D45B18',.013)
        letter(b,'LOST BOYS',.177,.343,.142,.097,'bold',white)
    elif p=='nose':
        letter(b,'orange',.5,.186,.611,.057,'bold',white)
        bib(b,d,.498,.47,.515,.065,'fast',black)
        diamond(b,.498,.663,.472,.073,'#BF342B',white)
        bridgestone(b,.504,.813,.548,.078,black,white)
        letter(b,'BRIDGESTONE',.5,.926,.481,.016,'fast',black)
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
        bulls(b,.498,.284,.654,.439)
        letter(b,'Red Bull',.495,.739,.807,.322,'bold',RED,white,outline=7)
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
        red_phone(b,.537,.476,.248,1.023,red)
        letter(b,'vodafone',.539,.503,.146,.069,'bold',white)
        shell(b,.804,.421,.172,.606,white)
        bridgestone(b,.307,.216,.062,.141,ink,white)
        letter(b,'A.M.D.',.352,.587,.093,.076,'bold',white)
        letter(b,'SKF',.321,.695,.063,.078,'bold',white)
        letter(b,'brembo',.342,.789,.088,.061,'regular',white)
    elif p=='deck':
        b.clear(red)
        red_phone(b,.532,.936,.228,.516,red)
        red_phone(b,.898,.501,.074,.155,red)
        if d.id!='2002-ferrari-f2001b':
            letter(b,'vodafone',.871,.738,.223,.106,'bold',white)
    elif p=='cover':
        path(b,[(.236,.805),(.681,.167),(.836,.387),(.936,.474),
                (.816,.803),(.418,.824)],white)
        letter(b,'Marlboro',.607,.616,.444,.268,'serif',ink,ink,outline=1)
        container(b,.879,.405,.081,.068,white)
        letter(b,'M',.881,.405,.053,.044,'bold',RED)
        pin(b,[(.111,.936),(.551,.862),(.926,.869)],'#BE161F',.023)
    elif p=='cockpit':
        letter(b,'Marlboro',.477,.641,.234,.112,'serif',white)
        container(b,.727,.381,.103,.071,white)
        letter(b,'AMD',.728,.38,.097,.044,'black',ink)
    elif p=='sill':
        b.clear(white)
        pin(b,[(.0,.927),(.326,.901),(.97,.871)],'#AC1B25',.043)
    elif p=='tub':
        scuderia(b,.144,.271,.073,.354)
        red_phone(b,.777,.468,.068,.37,red)
        pin(b,[(.277,.742),(.643,.776),(.911,.812)],'#A31A21',.011)
    elif p=='nose':
        # The number sits just forward of the seam and the four damper caps.
        letter(b,'Marlboro',.497,.249,2.053,.092,'serif',white,angle=-90)
        bib(b,d,.498,.622,.439,.069,'bold',ink,white)
        shell(b,.497,.711,.743,.086,white)
        red_phone(b,.5,.798,.518,.062,red)
        fiat(b,.501,.865,.565,.038)
        scuderia(b,.498,.921,.15,.032)
    elif p=='fin':
        b.clear(red)
        b.rect(.366,.0,.383,1,white)
    elif p=='frontWing':
        b.clear(white)
        b.rect(0,.888,1,1,red)
    elif p=='frontFlap':
        b.clear(white)
        container(b,.478,.247,.486,.46,red)
        red_phone(b,.477,.155,.095,.217,red)
        letter(b,'vodafone',.477,.353,.408,.126,'bold',white)
        letter(b,'BRIDGESTONE',.496,.741,.779,.185,'fast',ink)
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
        # Reused by the two Ferrari variants in y2003 through f2001b().
        # Each car has a separate UV strip on the forward radiator lip.
        if d.id in ('2002-ferrari-f2001b','2003-ferrari-f2002b','2003-ferrari-f2003-ga'):
            letter(b,'vodafone',.501,.508,.607,.681,'bold',white,ink,outline=6)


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
        leaper(b,.129,.19,.741,.59)
        letter(b,'JAGUAR',.693,.782,.303,.14,'serif',white)
        letter(b,'BECK’S',.84,.13,.189,.089,'bold',white)
    elif p=='cockpit':
        att(b,.755,.499,.326,.197,white)
        b.mark('hp',.348,.671,.123,.111)
        b.rect(0,.888,1,.928,red)
    elif p=='sill':
        b.clear(green)
        path(b,[(.0,.049),(.809,.117),(.972,.151),(.0,.853)],white)
        for k,col in ((1.0,BLACK),(.966,white),(.917,'#DC3E2C'),(.734,'#EFEAE2')):
            b.oval(.452,.469,.42*k,.748*k,col)
        b.path([(.034,.709),(.886,.068),(.898,.296),(.038,.989)],BLACK)
        letter(b,'BECK’S',.469,.504,.718,.189,'black',white,angle=22)
        letter(b,'+',.32,.226,.13,.121,'bold',red)
        pin(b,[(.0,.046),(.718,.106),(.985,.157)],red,.025)
    elif p=='tub':
        path(b,[(.36,.511),(.685,.351),(.755,.295),
                ((.845,.277),(.931,.447),(1,.668)),(1,1),(.378,1)],white)
        path(b,[(.36,.511),(.685,.351),(.755,.295),
                ((.845,.277),(.931,.447),(1,.668))],red,.014)
        b.oval(.764,.607,.071,.172,red)
        b.oval(.764,.607,.067,.159,white)
        letter(b,'DUPONT',.764,.607,.12,.207,'narrow',red)
    elif p=='nose':
        b.mark('hp',.5,.184,.356,.072)
        letter(b,'JAGUAR',.501,.309,.612,.037,'serif',white)
        att(b,.497,.429,.579,.042,white)
        bib(b,d,.502,.592,.593,.101,'bold',white)
        letter(b,'BECK’S',.499,.73,.573,.052,'bold',white)
        b.oval(.5,.91,.204,.025,'#C6C7CC')
        b.oval(.5,.91,.145,.017,'#922736')
        letter(b,'J',.5,.91,.102,.022,'italic',white)
    elif p=='frontWing':
        b.clear(white)
        gradient(b,white,green,.673,.899)
        b.rect(.0,.893,1,1,green)
    elif p=='frontFlap':
        b.clear(white)
        eds(b,.486,.527,.713,.735)
        return True
    elif p=='frontEnd':
        b.clear(white)
        letter(b,'HSBC',side(b,.431,-.128),.619,.487,.302,'serif',BLACK)
        hexagon(b,side(b,.431,.253),.619,.217,.339,red)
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
