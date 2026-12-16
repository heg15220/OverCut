"""Original paint masks for the 2005 chassis without existing models."""

from livery import pin

from .marks import (
    BLACK, BLUE, RED, WHITE, bib, bridgestone, container, fiat, letter, paint,
    panel_text, path, scuderia, shell, side,
)
from .cologne import toyota
from .milton import red_bull
from .projection import Sail
from .y2002 import red_phone
from .y2003 import ferrari as f2003
from .y2004 import rand


def ferrari(b,p,d,c,l,alt):
    """F2004M, Australia–Malaysia, including the chin and the short gills."""
    red,white,ink=c['base'],c['second'],c['dark']
    if p=='pod':
        red_phone(b,.514,.524,.245,.928,red)
        letter(b,'vodafone',.514,.516,.193,.108,'bold',white,ink,outline=7)
        shell(b,.778,.446,.186,.579,white)
        for k,items in enumerate((('brembo','BBS'),('MAHLE','NGK'),('SACHS','SKF'))):
            u=side(b,.281,.077*(k-1))
            for j,text in enumerate(items):
                letter(b,text,u,.585+j*.117,.065,.051,'bold',white)
        bridgestone(b,.345,.216,.122,.091,ink,white)
    elif p=='deck':
        b.clear(red)
        red_phone(b,.487,.992,.229,.501,red)
        pin(b,[(.213,.616),(.47,.481),(.78,.28)],'#AB1728',.012)
        letter(b,'Marlboro',.747,.157,.259,.074,'serif',white)
    elif p in ('cover','fin'):
        b.clear(red)
        if p=='fin':
            b=Sail(b,d)
        path(b,[(.239,.431),(.37,.29),(.652,.101),(.748,.036),(.866,.177),
                (.863,.571),(.842,.711),(.244,.746)],white)
        letter(b,'Marlboro',.598,.499,.482,.244,'serif',ink)
        pin(b,[(.245,.746),(.656,.724),(.839,.711)],'#9F101A',.012)
    elif p=='sill':
        b.clear(white)
        path(b,[(0,.746),(.507,.777),(1,.854),(1,.953),(.4,.907),(0,.885)],red)
        pin(b,[(.026,.756),(.573,.787),(.877,.833)],'#DBA754',.012)
        container(b,.806,.357,.161,.253,white,ink,.012)
        path(b,[(.727,.239),(.883,.239),(.883,.392),(.803,.343),(.727,.392)],red)
        letter(b,'Marlboro',.806,.435,.129,.072,'serif',ink)
    elif p=='coverTop':
        b.clear(red)
        letter(b,'FIAT',.467,.427,.537,.246,'black',white)
    elif p=='rearLogo':
        # The front of the radiator lip has a separate UV chart from the deck.
        b.clear(red)
        letter(b,'vodafone',.501,.508,.607,.681,'bold',white,ink,outline=6)
    elif p=='nose':
        letter(b,'Marlboro',.495,.221,1.776,.124,'serif',white,angle=-90)
        bib(b,d,.507,.439,.511,.085,'serif',white,ink)
        shell(b,.499,.565,.716,.11,white)
        red_phone(b,.499,.684,.471,.093,red)
        container(b,.505,.753,.59,.034,white)
        letter(b,'OLYMPUS',.5,.754,.49,.022,'bold',BLUE)
        letter(b,'FIAT',.501,.811,.528,.045,'black',white)
        scuderia(b,.5,.907,.161,.037)
    elif p=='tub':
        scuderia(b,.093,.227,.072,.288)
        red_phone(b,.738,.401,.049,.336,red)
    elif p=='frontEnd':
        b.clear(red)
        letter(b,'vodafone',.461,.618,.806,.264,'bold',white)
        pin(b,[(.02,.919),(.705,.934),(.943,.982)],'#BA1C2A',.018)
    elif p=='frontWing':
        b.clear(white)
        b.rect(0,.928,1,1,red)
        b.rect(.001,.117,.962,.161,ink)
    elif p=='frontFlap':
        b.clear(white)
        from .marks import vodafone
        vodafone(b,.453,.242,.769,.355,red,True,white)
        bridgestone(b,.458,.738,.792,.223,ink)
        return True
    elif p in ('rearWing','flap','flapRear'):
        # Sepang. Both elements carry portions of one projected word.
        panel_text(b,'Marlboro',white,ink,'serif',.938,.853,.502)
        b.rect(0,.943,1,1,red)
    else:
        return f2003(b,p,d,c,l,alt)


def tata(b,x,y,w,h,ink=WHITE,cut=BLACK):
    u=side(b,x,-.32*w)
    b.oval(u,y,.142*w,.463*h,ink)
    path(b,[(u-w*.121,y-h*.242),(u+w*.121,y-h*.242),(u+w*.021,y-h*.193),
            (u+w*.009,y+h*.492),(u-w*.012,y+h*.491),(u-w*.024,y-h*.18)],cut)
    letter(b,'TATA',side(b,x,.167*w),y,.643*w,.769*h,'black',ink)


def liqui(b,x,y,w,h):
    container(b,x,y,w,h,WHITE)
    for k,label in enumerate(('LIQUI','MOLY')):
        v=y+(k-.5)*.454*h
        container(b,x,v,w*.912,h*.439,BLUE if not k else RED)
        letter(b,label,x,v,w*.853,h*.377,'black',WHITE)


def jordan(b,p,d,c,l,alt):
    """EJ15B. Belgian round with split BE ON EDGE and galp on the rear."""
    yellow,ink,white=c['base'],c['second'],c['accent']
    red='#BF2224'
    if p=='pod':
        b.clear(yellow)
        path(b,[(.081,.408),(.372,.417),(.753,.418),(.367,.449)],ink)
        path(b,[(.984,.544),(.707,.558),(.997,.464)],ink)
        path(b,[(.005,.217),(.274,.374),(.212,.402)],ink)
        for word,u in (('BE',-.127),('ON',.133)):
            letter(b,word,side(b,.689,u),.389,.166,.178,'fast',ink)
        letter(b,'EDGE',.689,.654,.353,.178,'fast',ink)
        path(b,[(.011,.638),(.42,.806),(.785,.818),(.964,.751),
                (.996,.864),(1,1),(0,1)],ink)
        bridgestone(b,.638,.896,.225,.083,white)
    elif p=='deck':
        b.clear(yellow)
        pin(b,[(.0,.428),(.39,.651),(.717,.812)],'#D99B11',.008)
        letter(b,'RE/MAX',.864,.276,.14,.074,'fast',red)
        path(b,[(.147,.416),(.306,.449),(.461,.597),(.321,.475)],ink)
    elif p in ('cover','fin'):
        b.clear(yellow)
        if p=='fin':
            b=Sail(b,d)
        path(b,[(.288,.018),(1.073,.0),(1.063,.381),(.342,.365)],ink)
        pin(b,[(.34,.381),(1.041,.404)],red,.018)
        tata(b,.768,.247,.322,.16,white,ink)
        for k,swatch in enumerate(('#1D923F','#2465AB',RED)):
            a=.629+k*.013
            path(b,[(a,.451),(a+.017,.509),(a+.012,.552),(a-.018,.493)],swatch)
        letter(b,'PORTUGAL',.646,.597,.109,.032,'bold',ink)
        b.oval(.798,.551,.034,.064,white)
        letter(b,'E',.798,.552,.027,.063,'bold',red)
        path(b,[(.013,.598),(.072,.711),(.437,.91),(.184,.891)],ink)
    elif p=='cockpit':
        b.clear(yellow)
        letter(b,'RE/MAX',.318,.425,.228,.116,'fast',red)
        b.oval(.167,.427,.036,.071,white)
        b.oval(.167,.392,.031,.034,red)
        pin(b,[(.097,.175),(.313,.218),(.331,.167)],'#F0952A',.016)
    elif p=='tub':
        b.clear(yellow)
        path(b,[(.0,.067),(.328,.082),(.743,.0),(.962,.256),(.841,.269),
                (.352,.193),(.09,.279),(.0,.269)],ink)
        pin(b,[(.0,.294),(.501,.197),(.844,.274),(.995,.328)],red,.018)
        tata(b,.123,.175,.176,.124,white,ink)
        letter(b,'LIBID-X.com',.135,.439,.219,.109,'bold',BLUE)
        path(b,[(.069,.643),(.157,.724),(.224,.556),(.158,.819)],ink)
        b.oval(.143,.592,.013,.043,ink)
        letter(b,'15B',.203,.779,.056,.073,'bold',ink)
        liqui(b,.717,.427,.072,.272)
    elif p=='coverTop':
        b.clear(yellow)
        rand(b,.537,.47,.628,.374,ink)
    elif p=='sill':
        b.clear(yellow)
        path(b,[(0,.376),(.376,.875),(.688,.793),(.929,.364),(.999,.157),
                (1,1),(0,1)],ink)
    elif p=='nose':
        b.clear(yellow)
        letter(b,'BE ON EDGE',.506,.184,1.44,.084,'fast',ink,angle=-90)
        bib(b,d,.493,.422,.544,.064,'fast',ink)
        letter(b,'RE/MAX',.499,.532,.507,.036,'fast',red)
        tata(b,.5,.624,.556,.046,ink,yellow)
        bridgestone(b,.499,.728,.546,.034,ink,white)
        letter(b,'LIBID-X.com',.495,.804,.529,.022,'bold',BLUE)
        container(b,.5,.893,.374,.043,red)
        letter(b,'galp',.497,.89,.316,.025,'black',white)
    elif p=='frontEnd':
        b.clear(yellow)
        letter(b,'STEELBACK',.476,.577,.681,.191,'black',ink)
        letter(b,'CANADIAN PREMIUM BEER',.477,.743,.649,.08,'bold',ink)
        for k in (-1,1):
            u=.471+k*.384
            path(b,[(u,.447),(u+.013,.53),(u+.046,.513),(u+.025,.59),
                    (u+.038,.65),(u,.625),(u-.026,.657),(u-.018,.591),
                    (u-.042,.527),(u-.013,.529)],red)
    elif p=='rearEnd':
        b.clear(yellow)
        bridgestone(b,.425,.084,.737,.063,ink,white)
        letter(b,'AUTOCAR',.337,.191,.499,.076,'black',red)
        container(b,.467,.322,.837,.114,ink)
        for k in range(3):
            u=.127+k*.069
            path(b,[(u,.269),(u+.064,.269),(u+.117,.377),(u+.053,.377)],red)
        letter(b,'galp energia',side(b,.493,.08),.325,.571,.081,'bold',white)
        liqui(b,.321,.548,.316,.167)
    elif p in ('flap','flapRear'):
        panel_text(b,'BE    ON    EDGE',ink,white,'fast',.842,.568)
        pin(b,[(.143,.857),(.691,.858)],'#999893',.009)


def oz(b,x,y,w,h,ink=BLACK,first='#2B63A0'):
    letter(b,'O',side(b,x,-.382*w),y,.223*w,h,'fast',first)
    letter(b,'Z',side(b,x,-.198*w),y+.123*h,.165*w,.744*h,'fast',first)
    letter(b,'J',side(b,x,-.05*w),y,.241*w,h,'fast',ink)
    letter(b,'ET',side(b,x,.268*w),y+.123*h,.433*w,.744*h,'fast',ink)


def lb_icon(b,x,y,w,h):
    letter(b,'LB',side(b,x,-.322*w),y,.31*w,h,'black',WHITE)
    letter(b,'Icon',side(b,x,.202*w),y,.539*w,.883*h,'bold',WHITE)


def minardi(b,p,d,c,l,alt):
    """Carry-over PS04B in Sepang trim, distinct from both the PS04 and PS05."""
    black,white,red=c['base'],c['second'],c['accent']
    if p=='pod':
        b.clear(white)
        lip=[(.0,.308),(.226,.554),(.419,.638),(.691,.64),(.984,.663)]
        path(b,lip+[(1,1),(0,1)],black)
        path(b,lip,red,.057)
        oz(b,.747,.349,.321,.477)
        letter(b,'Feedback',.757,.756,.174,.064,'regular',white)
        path(b,[(.689,.84),((.75,.802),(.786,.801),(.809,.823))],'#4990BF',.012)
        letter(b,'FONDMETAL',.412,.752,.126,.055,'bold',white)
        letter(b,'www.minardi.it    Beta    MIDAC    brembo',.649,.902,.544,.063,'bold',white)
    elif p=='deck':
        b.clear(white)
        path(b,[(.0,.0),(.241,.337),(.441,.227),(.819,.167),(.998,.238),
                (.997,.0)],black)
        pin(b,[(.272,.369),(.577,.298),(.962,.289)],red,.017)
        letter(b,'COSWORTH',.537,.174,.211,.061,'fast',white)
    elif p in ('cover','fin'):
        b.clear(black)
        if p=='fin':
            b=Sail(b,d)
        oz(b,.644,.445,.387,.249,white,white)
        container(b,.651,.68,.362,.12,BLUE)
        letter(b,'COSWORTH',.655,.681,.317,.082,'fast',white)
        path(b,[(.19,.961),(.353,.872),(.843,.867),(.901,1.012)],white)
        pin(b,[(.258,.921),(.576,.887),(.915,.898)],red,.017)
    elif p=='cockpit':
        b.clear(black)
        letter(b,'SPARCO',.426,.41,.178,.099,'fast',white)
        pin(b,[(.0,.743),(.542,.78),(.999,.777)],red,.033)
    elif p=='tub':
        b.clear(black)
        mask=[(.0,.281),(.211,.163),(.561,.211),(.788,.482),(.946,.756)]
        path(b,mask+[(.996,.98),(.0,.99)],white)
        pin(b,mask,red,.023)
        letter(b,'UPEX',.202,.117,.111,.063,'bold',white)
        letter(b,'Beta',.321,.172,.074,.054,'italic',white)
        path(b,[(.049,.101),(.085,.218),(.049,.34),(.017,.211)],BLUE)
        letter(b,'kpn',.053,.212,.048,.069,'bold',white)
        letter(b,'allegrini',.748,.677,.134,.082,'italic',black)
    elif p=='sill':
        b.clear(black)
        container(b,.431,.365,.458,.412,red)
        letter(b,'JVC',.431,.369,.393,.306,'bold',white)
        letter(b,'brembo',.496,.789,.313,.163,'fast',white)
    elif p=='coverTop':
        b.clear(white)
        letter(b,'SMP',side(b,.442,-.128),.357,.337,.212,'serif',BLUE)
        letter(b,'BANK',side(b,.442,.137),.407,.192,.106,'serif',BLUE)
        letter(b,'S',side(b,.442,.314),.518,.091,.272,'italic',BLUE)
    elif p=='nose':
        b.clear(black)
        for s in (-1,1):
            line=[(.5+s*.349,.0),(.5+s*.208,.264),(.5+s*.274,.516),(.5+s*.446,.831)]
            path(b,line+[(.5+s*.5,.833),(.5+s*.5,.0)],white)
            pin(b,line,red,.011)
        oz(b,.497,.151,.428,.059,white,white)
        bib(b,d,.502,.336,.367,.064,'fast',white)
        letter(b,'COSWORTH',.498,.539,.436,.027,'fast',white)
        letter(b,'CO',.463,.617,.171,.033,'black',white)
        letter(b,'2',.587,.631,.073,.018,'bold',white)
        container(b,.5,.695,.287,.03,red)
        letter(b,'JVC',.502,.695,.233,.021,'bold',white)
        letter(b,'B',.5,.804,.239,.069,'fast',white)
        path(b,[(.399,.777),(.489,.778),(.389,.815)],red)
    elif p in ('frontWing','frontFlap'):
        b.clear(black)
        if p=='frontFlap':
            lb_icon(b,.491,.706,.856,.395)
            return True
    elif p=='frontEnd':
        b.clear(black)
        container(b,.521,.654,.716,.258,'#E8E9EB')
        bridgestone(b,.521,.654,.702,.22,black)
    elif p=='rearEnd':
        b.clear(black)
        letter(b,'aloh@',.389,.189,.638,.088,'italic',white)
        bridgestone(b,.44,.302,.638,.071,white)
        letter(b,'KPN',.365,.528,.478,.104,'bold',white)
    elif p=='flap':
        b.clear(white)
        container(b,.403,.451,.614,.818,black)
        letter(b,'CO',.352,.441,.465,.579,'black',white)
        letter(b,'2',.643,.56,.11,.345,'bold',white)
        b.oval(.843,.483,.107,.374,black)
        b.oval(.843,.482,.1,.352,white)
        path(b,[(.843,.128),((.709,.14),(.705,.848),(.843,.834)),
                ((.945,.799),(.893,.482),(.843,.482)),
                ((.782,.488),(.769,.161),(.843,.128))],black)
        b.oval(.842,.291,.02,.073,black)
        b.oval(.842,.651,.02,.073,white)
    elif p=='flapRear':
        panel_text(b,'Muermans',black,white,'serif',.813,.603)
        letter(b,'G R O E P',.497,.881,.338,.098,'regular',white)

ARTISTS = {
    '2005-ferrari-f2004m': ferrari,
    '2005-jordan-ej15b': jordan,
    '2005-minardi-ps04b': minardi,
    '2005-red-bull-rb1': red_bull,
    '2005-toyota-tf105b': toyota,
}


def draw(b, part, d, c, l, alternate):
    if part=='number' and d.id=='2005-jordan-ej15b':
        b.clear(c['base'])
        pin(b,[(.348,.258),(.679,.579)],'#C6312C',.109)
        pin(b,[(.684,.221),(.441,.591)],BLUE,.087)
        letter(b,'LIBID-X',.515,.709,.636,.109,'black',BLUE)
        return True
    if part=='number' and d.id=='2005-ferrari-f2004m':
        b.clear(c['base'])
        bridgestone(b,.493,.264,.678,.346,BLACK,WHITE)
        for k,tone in enumerate(('#12863C',WHITE,c['base'])):
            b.rect(.205+.203*k,.623,.408+.203*k,.903,tone)
        pin(b,[(.205,.621),(.816,.621),(.816,.906),(.205,.906),(.205,.621)],WHITE,.011)
        return True
    return paint(ARTISTS, b, part, d, c, l, alternate)
