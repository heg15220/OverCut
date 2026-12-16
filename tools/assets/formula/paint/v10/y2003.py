"""2003 race versions, including Bridgestone's two Ferrari bodies and the R23B."""

from livery import pin, ribbon

from .marks import (
    BLACK, BLUE, RED, WHITE, YELLOW, allianz, bib, bmw, bridgestone, bull, bulls,
    castrol, container, credit, diamond, elf, fedex, fiat, gradient, hexagon,
    hsbc, leaper, letter, lucky, michelin, mild, mobil, packet, paint, panel_text,
    path, petronas, renault, sauber_sun, scuderia, shell, side, silver_flash, stack, star,
    vodafone, west,
)
from .toyota import avex, bristles, esso, karcher, nose_mark, panasonic, wella
from .y2001 import att, cs_block, european
from .y2002 import eds, ferrari as f2001b, jaguar as r3b, red_phone


def bar(b,p,d,c,l,alt):
    """BAR 005. The red engine stripe turns champagne along the back of the intake."""
    white,red,gold,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        lucky(b,.708,.443,.356,1.394,WHITE,tilt=16)
        pin(b,[(.219,.915),(.375,.934),(.734,.964),(.944,.968)],ink,.022)
        letter(b,'BRIDGESTONE',.399,.871,.162,.062,'fast',ink)
        bridgestone(b,.327,.16,.07,.187,ink)
    elif p=='deck':
        b.clear(white)
        letter(b,'LUCKY STRIKE',.664,.561,.441,.16,'black',ink)
        # Scallop at the shoulder where the red roundel crosses the top skin.
        lucky(b,.695,1.139,.344,.695,white,line=False)
        b.rect(.001,.369,.149,.981,ink)
    elif p=='cover':
        champagne='#D0C59C'
        line=[(.179,.04),(.527,.029),(.531,.502),
              ((.526,.621),(.554,.652),(.695,.687)),(1,.702)]
        path(b,line+[(1,0),(.1,0)],red)
        path(b,[(0,.0),(.53,.0),(.529,.504),
                ((.525,.622),(.548,.67),(.547,.693)),(.0,.79)],champagne)
        path(b,line[1:],white,.026)
        letter(b,'HONDA',.65,.805,.456,.182,'serif',red)
        b.oval(.861,.462,.056,.091,white)
        b.oval(.861,.462,.052,.084,red)
        letter(b,'E',.861,.459,.048,.077,'bold',white)
    elif p=='cockpit':
        b.clear(white)
        path(b,[(0,.0),(1,.0),(1,.209),(.831,.27),
                ((.446,.542),(.376,.423),(.0,.186))],red)
        letter(b,'HONDA',.423,.693,.33,.198,'serif',red)
    elif p=='tub':
        b.clear(white)
        for u,v,hue in ((.018,.596,ink),(.605,.714,gold),(.723,.806,red)):
            path(b,[(u,.003),(v,.006),(v+.023,.293),(u+.02,.292)],hue)
        letter(b,'BARf1.com',.862,.527,.167,.154,'regular',ink)
        letter(b,'INTERCOND',.098,.389,.132,.066,'bold',ink)
    elif p=='coverTop':
        b.clear(white)
        bridgestone(b,.433,.398,.408,.433,ink)
    elif p=='nose':
        letter(b,'LUCKY STRIKE',.498,.263,2.426,.091,'black',red,angle=-90)
        bib(b,d,.504,.558,.537,.094,'bold',ink)
        b.oval(.498,.717,.278,.023,'#2E57A0')
        b.oval(.497,.723,.228,.011,white)
        letter(b,'WORLD RACING',.501,.756,.595,.022,'bold',BLUE)
        bridgestone(b,.498,.832,.396,.061,ink)
        container(b,.5,.922,.232,.038,red)
        letter(b,'H',.502,.922,.161,.029,'black',white)
        letter(b,'BAR',.501,.962,.246,.017,'bold',ink)
    elif p=='fin':
        b.clear(white)
        container(b,.497,.5,.479,.454,ink)
        letter(b,'S',.497,.5,.363,.372,'bold',white)
        letter(b,'BAR',.497,.839,.559,.17,'bold',ink)
    elif p=='frontWing':
        b.clear(ink)
        letter(b,'STRIKE' if b.left else 'LUCKY',.527,.76,.692,.333,'black',white)
    elif p=='frontFlap':
        b.clear(ink)
        b.oval(.339,.514,.116,.473,white)
        b.oval(.339,.514,.107,.436,ink)
        letter(b,'LUCKY',.339,.376,.149,.221,'black',white)
        letter(b,'STRIKE',.339,.645,.151,.22,'black',white)
        return True
    elif p=='frontEnd':
        b.clear(ink)
        bridgestone(b,.326,.493,.224,.36,white)
    elif p=='rearEnd':
        b.clear(ink)
        letter(b,'INTERCOND',.478,.093,.818,.081,'bold',white)
        container(b,.48,.225,.124,.072,white)
        letter(b,'Q',.48,.225,.091,.052,'bold',ink)
    elif p=='flap':
        panel_text(b,'HONDA',white,red,'serif',.847,.773)
    elif p=='flapRear':
        panel_text(b,'LUCKY STRIKE',ink,white,'black',.865,.627)
    elif p=='rearLogo':
        b.clear(ink)


def tricolore(b,red):
    b.clear(red)
    for k,color in enumerate(('#138743',WHITE,red)):
        b.rect(.268+.151*k,.113,.419+.151*k,.832,color)
    pin(b,[(.268,.115),(.717,.115),(.717,.834),(.268,.834),(.268,.115)],WHITE,.018)


def ferrari(b,p,d,c,l,alt):
    """F2002B at Sepang and F2003-GA after Barcelona, including the enlarged gills."""
    early=d.id.endswith('f2002b')
    red,white,ink=c['base'],c['second'],c['dark']
    if p=='pod':
        u=.574 if early else .529
        red_phone(b,u,.477,.264,1.011,red)
        letter(b,'vodafone',u,.492,.129,.072,'bold',white)
        shell(b,.816,.418,.176,.616,white)
        fiat(b,.337,.206,.139,.077)
        if early:
            bridgestone(b,.277,.373,.068,.169,ink,white)
        for k,(a,z) in enumerate((('OMP','acer'),('MAGNETI','SKF'),('MAHLE','brembo'))):
            x=side(b,.289,(k-1)*.063)
            letter(b,a,x,.623,.059,.059,'fast',white)
            letter(b,z,x,.754,.06,.053,'bold',white)
    elif p=='deck':
        u=.574 if early else .529
        red_phone(b,u,.931,.246,.524,red)
        if d.id not in ('2003-ferrari-f2002b','2003-ferrari-f2003-ga'):
            letter(b,'vodafone',.869,.725,.216,.118,'bold',white)
        bridgestone(b,.371,.416,.089,.129,ink,white)
    elif p=='cover':
        shoulder=.858 if early else .943
        path(b,[(.1,.794),(.686 if early else .736,.121),(.852,.445),
                (.911,.499),(.872,shoulder),(.249,shoulder)],white)
        letter(b,'Marlboro',.627 if early else .661,.609 if early else .588,
               .451 if early else .419,.243 if early else .253,'serif',ink)
        if early:
            container(b,.841,.934,.062,.047,white)
            letter(b,'E',.84,.934,.029,.043,'bold',red)
        else:
            pin(b,[(.241,.967),(.637,.967),(.859,.956)],'#BD2026',.026)
    elif p=='cockpit':
        letter(b,'Marlboro',.482,.603,.207,.119,'serif',white)
        letter(b,'vodafone',.761,.817,.179,.078,'bold',white)
    elif p=='sill':
        b.clear(white)
        pin(b,[(0,.856),(.318,.826),(.684,.821),(.996,.797)],'#B8242D',.048)
        packet(b,.838,.235,.164,.188,red)
    elif p=='coverTop':
        b.clear(red)
        if early:
            bridgestone(b,.513,.449,.334,.493,ink,white)
        else:
            fiat(b,.49,.438,.571,.213)
    elif p=='tub':
        scuderia(b,.144,.271,.073,.354)
        red_phone(b,.756 if early else .747,.423,.064,.371,red)
        pin(b,[(.277,.671),(.643,.711),(.922,.763)],'#A31A21',.013)
    elif p=='nose':
        letter(b,'Marlboro',.49,.242,2.073,.099,'serif',white,angle=-90)
        bib(b,d,.503,.577,.504,.065,'bold',ink,white)
        shell(b,.498,.671,.731,.087)
        red_phone(b,.501,.754,.498,.063,red)
        container(b,.502,.809,.621,.024,BLUE,white,.0017)
        letter(b,'OLYMPUS',.501,.809,.549,.018,'bold',white)
        fiat(b,.5,.861,.571,.036)
        scuderia(b,.504,.921,.146,.032)
    elif p=='fin':
        tricolore(b,red)
    elif p=='frontFlap':
        # The two half-panels meet under the nose, carrying ONE tyre badge.
        b.clear(white)
        container(b,.284,.333,.301,.568,red)
        red_phone(b,.284,.248,.057,.342,red)
        letter(b,'vodafone',.284,.49,.263,.173,'bold',white)
        bridgestone(b,.298,.813,.476,.164,ink)
        bridgestone(b,1.,.51,.169,.619,ink)
        return True
    elif p=='frontEnd':
        b.clear(red)
        letter(b,'vodafone',.452,.661,.794,.269,'bold',white)
        pin(b,[(.0,.918),(.763,.918),(.962,.959)],'#BA1C2A',.02)
    elif p=='rearEnd' and not early:
        container(b,.466,.097,.891,.146,white)
        shell(b,side(b,.47,-.338),.097,.182,.093)
        letter(b,'V-Power',side(b,.47,.091),.096,.631,.077,'black',red)
        letter(b,'BRIDGESTONE',.465,.249,.848,.078,'fast',ink,white,outline=8)
        container(b,.454,.404,.831,.117,white)
        letter(b,'AMD',.433,.401,.68,.093,'black',ink)
        red_phone(b,.389,.604,.426,.235,red)
    else:
        return f2001b(b,p,d,c,l,alt)


def jaguar(b,p,d,c,l,alt):
    """R4. The white belt runs behind the little green 'all-new XJ' outer fence."""
    green,white,red,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='rearLogo' and d.id=='2003-jaguar-r4':
        b.clear(green)
        letter(b,'BECK’S',.5,.507,.574,.659,'bold',white)
    elif p=='pod':
        b.clear(green)
        border=[(.171,.55),(.244,.252),((.281,.21),(.39,.21),(.503,.214)),(.967,.177)]
        path(b,border+[(.977,.879),(.32,.865),(.247,.8)],white)
        path(b,border,red,.027)
        letter(b,'HSBC',side(b,.629,-.103),.51,.401,.327,'serif',BLACK)
        hexagon(b,side(b,.629,.216),.51,.188,.31,red)
        container(b,.771,.111,.14,.173,white)
        eds(b,.77,.111,.133,.13)
        castrol(b,.591,.093,.138,.086)
        if d.id!='2003-jaguar-r4':
            letter(b,'BECK’S',.925,.098,.132,.104,'bold',white)
    elif p=='deck':
        b.clear(green)
        gradient(b,ink,'#358455',.167,.72)
        gradient(b,'#358455',green,.72,.968)
        if d.id!='2003-jaguar-r4':
            letter(b,'BECK’S',.893,.707,.167,.096,'bold',white)
        letter(b,'JAGUAR',.631,.181,.289,.118,'serif',white)
        b.mark('hp',.823,.174,.062,.141)
    elif p=='cover':
        gradient(b,'#154735',green,.047,.963)
        leaper(b,.104,.153,.804,.632)
        letter(b,'BECK’S',.823,.103,.179,.086,'bold',white)
        letter(b,'JAGUAR',.714,.833,.305,.123,'serif',white)
    elif p=='cockpit':
        letter(b,'JAGUAR',.414,.615,.299,.136,'serif',white)
        b.mark('hp',.697,.72,.103,.127)
    elif p=='sill':
        b.clear(white)
        path(b,[(0,.0),(1,.054),(1,.238),(.746,.199),
                ((.493,.114),(.324,.603),(.0,.849))],white)
        path(b,[(0,.867),((.297,.629),(.383,.258),(.689,.214)),
                (.997,.19),(1,1),(0,1)],green)
        pin(b,[(0,.063),(.718,.069),(.966,.111)],red,.029)
        att(b,.221,.273,.342,.185,BLUE)
        leaper(b,.52,.313,.375,.264,'#C6CDBB')
        letter(b,'all-new',side(b,.605,-.118),.687,.286,.084,'bold','#D5D6C7')
        letter(b,'XJ',side(b,.605,.155),.681,.224,.183,'bold','#D5D6C7')
    elif p=='nose':
        letter(b,'JAGUAR',.501,.143,.574,.039,'serif',white)
        b.mark('hp',.5,.251,.407,.072)
        att(b,.499,.417,.641,.056,white)
        bib(b,d,.505,.676,.613,.089,'bold',white)
        b.oval(.5,.908,.197,.025,'#C6C7CC')
        b.oval(.5,.908,.137,.018,'#AD283C')
        letter(b,'J',.5,.908,.104,.022,'italic',white)
    elif p=='frontWing':
        b.clear(green)
        container(b,.474,.713,.773,.247,'#294B88',white,.009)
        michelin(b,.478,.709,.697,.173,white)
    elif p=='frontFlap':
        b.clear(white)
        eds(b,.438,.552,.65,.526)
        return True
    else:
        return r3b(b,p,d,c,l,alt)


def liqui_moly(b,x,y,w,h):
    container(b,x,y,w,h,WHITE)
    for k,(word,col) in enumerate((('LIQUI','#183C81'),('MOLY','#A32039'))):
        v=y+(k-.5)*.476*h
        container(b,x,v,.946*w,.473*h,col)
        letter(b,word,x,v,.861*w,.376*h,'black',WHITE)


def jordan(b,p,d,c,l,alt):
    """EJ13. The Shanghai circuit outline, shoulder lettering and CCTV arc are separate."""
    yellow,black,white=c['base'],c['second'],c['accent']
    red='#BD282A'
    if p=='rearLogo' and d.id=='2003-jordan-ej13':
        b.clear(yellow)
        letter(b,'GAMETRAC',.5,.49,.672,.595,'bold',black)
    elif p=='pod':
        b.clear(yellow)
        path(b,[(.461,.0),(.836,.005),((.948,.012),(.933,.55),(1,.783)),(1,1),(.021,1),
                (.041,.678),((.211,.741),(.382,.743),(.335,.247)),(.278,.033)],black)
        letter(b,'BENSON',.661,.267,.461,.221,'fast',white)
        letter(b,'+ HEDGES',.651,.591,.509,.219,'fast',white)
        letter(b,'brother',side(b,.541,-.062),.902,.156,.101,'regular',yellow)
        container(b,side(b,.541,.112),.89,.154,.089,yellow)
        letter(b,'Labelling',side(b,.541,.113),.888,.142,.061,'regular',black)
    elif p=='deck':
        b.clear(yellow)
        path(b,[(.0,.019),(.326,.836),(.537,.968),(.895,.988),(.908,1),(.0,1)],black)
        if d.id!='2003-jordan-ej13':
            letter(b,'GAMETRAC',.867,.722,.211,.104,'bold',black)
        b.path([(.805,.603),(.879,.437),(.907,.601)],'#A82E27')
        pin(b,[(.31,.835),(.432,.939),(.588,.955)],white,.011)
    elif p=='cover':
        b.mark('Ford',.816,.153,.177,.118)
        for k,ch in enumerate('CCTV'):
            col=red if k==1 else '#232323'
            u=side(b,.69,.083*(k-1.5))
            letter(b,ch,u,.448,.09,.227,'black',col)
            letter(b,ch,u,.448,.064,.175,'bold',yellow)
            letter(b,ch,u,.448,.051,.131,'black',col)
    elif p=='cockpit':
        letter(b,'DAMOVO',.638,.482,.207,.109,'bold',red)
    elif p=='tub':
        path(b,[(0,.924),(.101,.874),(.233,.878),(.292,.99),(0,1)],black)
        letter(b,'SHANGHAI',.105,.451,.114,.066,'fast',black)
        letter(b,'CIRCUIT',.107,.546,.111,.065,'fast',black)
        pts=[(.13,.493),(.151,.493),(.157,.349),(.171,.367),(.167,.388),
             (.171,.396),(.182,.367),(.196,.385),(.194,.419),(.169,.422),
             (.173,.458),(.163,.489),(.197,.493),(.199,.464),(.204,.488),(.201,.524),(.13,.519),(.13,.493)]
        pin(b,[(x+.031,y+.06) for x,y in pts],red,.009)
        letter(b,'SICILY',.808,.47,.091,.087,'serif',black)
        pin(b,[(.756,.569),(.877,.576)],red,.014)
    elif p=='nose':
        letter(b,'BENSON',.658,.283,1.836,.052,'fast',black,angle=-90)
        letter(b,'+ HEDGES',.321,.29,1.964,.052,'fast',black,angle=-90)
        container(b,.501,.537,.634,.039,white)
        letter(b,'OLYMPUS',.5,.539,.584,.024,'bold',BLUE)
        letter(b,'JORDAN',.5,.631,.466,.024,'black',black)
        letter(b,'V10',.501,.67,.529,.047,'fast',red)
        bridgestone(b,.501,.806,.407,.062,black,white)
        bib(b,d,.503,.921,.222,.036,'fast',black)
    elif p=='fin':
        b.clear(yellow)
        b.mark('Ford',.524,.313,.455,.207)
        letter(b,'CCTV',.499,.512,.513,.106,'bold',black)
    elif p=='frontWing':
        b.clear(black)
        letter(b,'HEDGES' if b.left else 'BENSON',.509,.715,.672,.251,'black',white)
    elif p=='frontFlap':
        b.clear(black)
        container(b,.511,.477,.444,.659,black,white,.049)
        letter(b,'B+H',.512,.478,.356,.41,'fast',white)
        return True
    elif p=='frontEnd':
        b.clear(yellow)
        letter(b,'DAMOVO',.415,.694,.698,.19,'bold',red)
        pin(b,[(.048,.035),(.301,.121),(.733,.296)],'#D28518',.015)
    elif p=='rearEnd':
        b.clear(black)
        path(b,[(.0,.0),(.901,.0),(.965,.786),(.444,.76),(.127,.694)],yellow)
        letter(b,'BRIDGESTONE',.449,.081,.757,.063,'fast',black)
        liqui_moly(b,.432,.281,.721,.279)
        letter(b,'Jordan',.41,.577,.536,.102,'italic',black,angle=11)
    elif p in ('flap','flapRear'):
        panel_text(b,'BENSON + HEDGES',black,white,'black',.927,.594)


def siemens(b,x,y,w,h):
    letter(b,'SIEMENS',x,y-.234*h,w,.536*h,'black',WHITE)
    letter(b,'m',side(b,x,-.219*w),y+.32*h,.194*w,.321*h,'bold',RED)
    letter(b,'obile',side(b,x,.131*w),y+.298*h,.457*w,.365*h,'bold',WHITE)


def silver_nose_tip(b,ink,scarlet):
    gradient(b,'#DFDFE4','#676C79',.799,.877)
    gradient(b,'#676C79',ink,.877,.912)
    b.rect(0,.912,1,.968,ink)
    path(b,[(0,.939),((.337,.958),(.666,.958),(1,.939)),(1,1),(0,1)],scarlet)


def mclaren(b,p,d,c,l,alt):
    """The MP4-17D from Monza, with the reshaped waist and silver Siemens nose."""
    silver,black,red,ink=c['base'],c['second'],c['accent'],c['dark']
    scarlet='#FB3728'
    if p=='pod':
        b.clear(ink)
        silver_flash(b,.672,.481,.741,1.08,ink,WHITE,.219)
        west(b,.724,.434,.412,.448)
        path(b,[(.334,.0),(.453,.066),(.641,.049),(.492,.026)],red)
    elif p=='deck':
        b.clear(black)
        gradient(b,'#808592','#273041',.015,.747)
        path(b,[(.273,.497),((.452,.618),(.675,.631),(.797,.597)),
                ((.672,.711),(.436,.665),(.273,.497))],scarlet)
        pin(b,[(.113,.236),(.731,.372),(.95,.203)],silver,.02)
        pin(b,[(.143,.744),(.609,.968),(.998,.978)],red,.018)
    elif p=='cover':
        gradient(b,'#737A84','#DFE2E9',.04,.694)
        gradient(b,'#DFE2E9','#8896A3',.695,.961)
        mobil(b,.689,.47,.301,.158,ink)
        u=side(b,.636,-.229)
        star(b,u,.673,.084,.144,ink)
        letter(b,'Mercedes-Benz',side(b,.636,.038),.675,.408,.126,'serif',ink)
        container(b,.875,.289,.112,.119,ink)
        letter(b,'BOSS',.875,.27,.099,.063,'serif',WHITE)
        letter(b,'HUGO BOSS',.875,.319,.092,.024,'bold',WHITE)
        pin(b,[(0,.958),(.618,.931),(.99,.901)],black,.046)
    elif p=='cockpit':
        b.clear(ink)
        path(b,[(0,.0),(1,0),(1,.559),(.61,.391),(.368,.343),(.0,.402)],silver)
        west(b,.409,.642,.169,.186,WHITE)
        path(b,[(.134,.861),(.568,.817),(.783,.699),(.66,.813),(.283,.889)],scarlet)
    elif p=='tub':
        from livery import blend
        path(b,[(.0,.0),(.807,.0),(.807,.479),(.642,.196),(.0,.204)],silver)
        for i in range(80):
            t=i/80.
            u=.799+t*.114
            path(b,[(u,.0),(u+.002,.0),(u+.002,.46+.32*t),(u,.46+.32*t)],
                 blend('#DFDFE4',ink,t))
        path(b,[(.723,.914),((.811,.879),(.905,.811),(.936,.469)),
                (.939,0),(1,0),(1,1),(.814,.998)],scarlet)
    elif p=='sill':
        b.clear(ink)
        gradient(b,'#2E3748',ink,.168,.72)
        siemens(b,.52,.412,.596,.448)
    elif p=='nose':
        gradient(b,silver,'#F1F1F3',.035,.379)
        gradient(b,'#F1F1F3','#DFDFE4',.379,.799)
        silver_nose_tip(b,ink,scarlet)
        west(b,.49,.133,.61,.06)
        bib(b,d,.501,.285,.557,.081,'bold',ink)
        mobil(b,.5,.429,.612,.048,ink)
        star(b,.503,.587,.466,.091,ink)
        b.path([(.256,.69),(.745,.69),(.571,.762),(.256,.762)],'#13204B')
        letter(b,'SAP',.432,.725,.283,.046,'bold',WHITE)
    elif p=='fin':
        b.clear(black)
    elif p=='frontWing':
        b.clear(ink)
        gradient(b,'#343441',silver,.402,.781)
        gradient(b,silver,black,.781,.95)
    elif p=='frontFlap':
        b.clear('#454A54')
        gradient(b,'#3A4251','#737C8D',.006,.991)
        siemens(b,.491,.469,.538,.683)
        return True
    elif p=='frontEnd':
        b.clear(black)
        mobil(b,.432,.638,.744,.317,WHITE)
    elif p=='rearEnd':
        b.clear(ink)
        stack(b,[('SCHÜCO',.122,.755,.093,'bold',WHITE),
                 ('LOCTITE',.249,.778,.111,'fast',WHITE),
                 ('Warsteiner',.387,.735,.077,'serif',WHITE)],x=.446)
        bib(b,d,.332,.585,.467,.186,'bold',WHITE)
        b.oval(.66,.622,.073,.04,WHITE)
        b.oval(.66,.622,.04,.021,red)
    elif p in ('flap','flapRear'):
        b.clear(black)
        silver_flash(b,.503,.429,1.168,1.41,ink,WHITE)
        west(b,.493,.407,.436,.547)


def trust(b,x,y,w,h,products=False):
    """Three scarlet blocks and a small black block by the large T."""
    k=.681 if products else 1
    v=y-(.169*h if products else 0)
    for i,j,col in ((0,0,RED),(1,0,RED),(1,1,RED),(2,1,RED),(2,2,RED),(0,2,BLACK)):
        container(b,side(b,x,(-.454+i*.09)*w),v+(j-1)*k*h*.331,
                  .093*w,.337*h*k,col)
    letter(b,'Trust',side(b,x,w*.139),v,.722*w,.999*h*k,'bold',BLACK)
    if products:
        letter(b,'COMPUTER PRODUCTS',x,y+h*.364,.984*w,.246*h,'narrow',BLACK)


def superfund(b,x,y,w,h):
    container(b,x,y,w,h,'#134D47')
    letter(b,'SUPERFUND',x,y,.973*w,.821*h,'fast',WHITE)


def minardi(b,p,d,c,l,alt):
    """PS03 with white Trust sidepods and the red, silver and black cockpit trim."""
    black,white,red,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='rearLogo' and d.id=='2003-minardi-ps03':
        b.clear(white)
        superfund(b,.498,.513,.684,.738)
    elif p=='pod':
        path(b,[(0,.287),(.211,.377),((.281,.691),(.421,.79),(.584,.833)),
                (.986,.921),(1,1),(0,1)],black)
        path(b,[(.22,.415),((.289,.703),(.444,.798),(.589,.838)),(.989,.925)],red,.025)
        trust(b,.694,.483,.498,.594,True)
        if d.id!='2003-minardi-ps03':
            superfund(b,.861,.103,.179,.104)
        letter(b,'Cofibra   Beta   minardi.it',.567,.934,.313,.056,'bold',white)
    elif p=='deck':
        b.clear(white)
        if d.id!='2003-minardi-ps03':
            superfund(b,.848,.658,.196,.134)
        path(b,[(0,0),(.93,.0),((.76,.204),(.507,.203),(.0,.428))],black)
        path(b,[(.0,.428),((.507,.203),(.76,.204),(.93,.0))],red,.023)
        bridgestone(b,.349,.537,.064,.125,black)
    elif p=='cover':
        superfund(b,.794,.158,.253,.111)
        european(b,.696,.435,.406,.185)
        letter(b,'Powered By',side(b,.457,-.033),.726,.18,.064,'regular',white)
        letter(b,'COSWORTH',.457,.84,.259,.095,'fast',white)
        pin(b,[(.147,.976),(.459,.934),(.967,.96)],red,.026)
    elif p=='cockpit':
        ribbon(b,lambda x: .691-.433*x,0,.129,white,red)
        letter(b,'MINARDI',.311,.392,.182,.076,'bold',white)
    elif p=='tub':
        path(b,[(0,0),(1,0),(1,1),(.771,.829),(.656,.434),(.431,.22),(.0,.115)],white)
        path(b,[(.0,.129),(.431,.243),(.656,.445),(.794,.867)],red,.034)
        trust(b,.828,.482,.129,.207)
        b.oval(.12,.387,.032,.144,'#214270')
        letter(b,'wilux',.12,.398,.049,.067,'regular',white)
    elif p=='sill':
        b.clear(black)
        letter(b,'STAYER',.388,.482,.663,.164,'black',white)
        superfund(b,.412,.787,.728,.173)
        container(b,.411,.212,.41,.13,white)
        letter(b,'HALFORDS',.411,.212,.361,.081,'bold',BLUE)
    elif p=='nose':
        b.clear('#303541')
        for s in (-1,1):
            b.rect(.5+s*.492,0,.5+s*.44,.958,white)
            pin(b,[(.5+s*.424,.0),(.5+s*.423,.598),(.5+s*.443,.928)],red,.007)
        container(b,.5,.122,.72,.061,white)
        trust(b,.5,.121,.646,.05)
        bib(b,d,.49,.273,.554,.087,'fast',red,white)
        letter(b,'STAYER',.5,.409,.63,.039,'black',white)
        container(b,.5,.477,.591,.05,white)
        trust(b,.5,.478,.54,.037)
        letter(b,'HALFORDS',.5,.539,.606,.035,'bold',white,BLUE)
        superfund(b,.499,.72,.574,.039)
        letter(b,'MINARDI',.5,.795,.381,.023,'bold',white)
        bridgestone(b,.498,.874,.318,.053,white)
    elif p=='frontWing':
        b.clear(black)
    elif p=='frontFlap':
        b.clear(white)
        letter(b,'muermans',.465,.74,.72,.23,'fast',ink)
        return True
    elif p=='frontEnd':
        b.clear(black)
        letter(b,'BRIDGESTONE',.431,.714,.751,.173,'fast',white)
    elif p=='rearEnd':
        b.clear(white)
        b.rect(0,.0,1,.139,black)
        letter(b,'BRIDGESTONE',.467,.218,.76,.072,'fast',black)
        letter(b,'JSP',.414,.43,.625,.166,'serif',ink)
        letter(b,'GALAXY',.377,.606,.487,.067,'bold',black)
    elif p=='flap':
        panel_text(b,'EUROPEAN',black,white,'fast',.861,.729)
    elif p=='flapRear':
        panel_text(b,'Muermans',white,BLUE,'bold',.821,.627)


def hanjin(b,x,y,w,h):
    u=side(b,x,-.381*w)
    b.oval(u,y,.104*w,h*.478,BLACK)
    b.oval(u,y,.092*w,h*.412,YELLOW)
    letter(b,'H',u,y,.113*w,.534*h,'fast',BLACK)
    letter(b,'HANJIN',side(b,x,.109*w),y,.752*w,.579*h,'black',BLACK)


def r23b(b,p,d,c,l,alt):
    """Post-Silverstone blue and yellow R23B, sponsors from Hockenheim and Hungary."""
    blue,yellow,white,navy=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        gradient(b,'#86C3EA',blue,.0,.32)
        gradient(b,blue,'#2C7BBA',.67,.88)
        b.rect(.0,.871,1,1,navy)
        mild(b,.735,.46,.352,.58,navy,white,True)
        letter(b,'CHARMILLES',side(b,.683,-.104),.934,.163,.068,'bold',white)
        michelin(b,side(b,.682,.102),.934,.206,.091)
    elif p=='deck':
        gradient(b,'#367CB6','#86C7E9',.0,.641)
        gradient(b,'#86C7E9',blue,.641,.986)
        mild(b,.744,.663,.39,.132)
        b.path([(.0,.008),(.747,.0),(.543,.124),(.0,.298)],yellow)
        pin(b,[(.0,.297),(.535,.124),(.759,.0)],navy,.022)
    elif p=='cover':
        b.clear(blue)
        path(b,[(.28,.0),(.997,.0),(.998,.316),(.735,.316),(.337,.389)],navy)
        mild(b,.649,.494,.428,.179,navy,white)
        path(b,[(.097,.691),(.529,.668),(.837,.613),(.995,.548),(1,1),(.0,1)],yellow)
        pin(b,[(.071,.689),(.542,.667),(.836,.611),(.994,.552)],navy,.029)
        letter(b,'RENAULT',.487,.787,.357,.132,'serif',BLACK)
        letter(b,'elf',.734,.803,.088,.108,'bold',white,navy,outline=8)
    elif p=='cockpit':
        b.clear(yellow)
        path(b,[(0,.0),(1,.0),(1,.249),(.617,.387),(.246,.293),(.0,.352)],blue)
        pin(b,[(.003,.362),(.246,.313),(.621,.397),(.992,.263)],navy,.038)
    elif p=='sill':
        b.clear(yellow)
        path(b,[(0,.838),(.576,.758),(.996,.779),(1,1),(.0,1)],navy)
        hanjin(b,.419,.567,.731,.228)
        letter(b,'www.renaultf1.com',.377,.901,.65,.082,'regular',white)
    elif p=='tub':
        b.clear(yellow)
        pin(b,[(.0,.034),(.573,.084),(.81,.133)],navy,.029)
        path(b,[(.77,.981),(.904,.0),(1,.0),(1,1)],blue)
        pin(b,[(.767,.985),(.899,.0)],navy,.039)
        letter(b,'elf',.056,.34,.11,.271,'bold',white,navy,outline=8)
        letter(b,'RENAULT',.213,.257,.131,.091,'serif',BLACK)
        letter(b,'elf',.793,.448,.081,.217,'bold',white,navy,outline=9)
    elif p=='nose':
        from .marks import marelli
        # The number is behind elf, on the yellow deck in Hungary.
        path(b,[(0,.0),(1,.0),(.966,.325),(.504,.354),(.025,.326)],navy)
        path(b,[(.063,.0),(.94,.0),(.917,.301),(.507,.332),(.073,.306)],blue)
        mild(b,.498,.169,1.55,.064,navy,white,slope=-90)
        letter(b,'RENAULT',.5,.412,.67,.026,'serif',BLACK)
        bib(b,d,.499,.478,.518,.065,'bold',white,navy)
        letter(b,'elf',.504,.563,.611,.067,'bold',white,navy,outline=9)
        renault(b,.5,.658,.371,.076,navy,'#535B6C')
        path(b,[(.0,.741),(.5,.706),(1,.741),(1,1),(0,1)],blue)
        pin(b,[(.0,.741),(.498,.704),(1,.74)],navy,.005)
        michelin(b,.5,.799,.647,.052)
        marelli(b,.497,.881,.568,.055,white)
        letter(b,'RENAULT F1 TEAM',.501,.933,.415,.012,'bold',navy)
    elif p=='fin':
        b.clear(blue)
        bib(b,d,.5,.672,.542,.381,'bold',white)
    elif p=='frontWing':
        b.clear(blue)
        b.rect(0,.156,1,.847,white)
        b.rect(.0,.848,1,1,navy)
    elif p=='frontFlap':
        b.clear(blue)
        mild(b,.438,.502,.507,.873,navy,white,True)
        return True
    elif p=='frontEnd':
        b.clear(white)
        letter(b,'RENAULT',.424,.64,.749,.279,'serif',BLACK)
    elif p=='rearEnd':
        b.clear(white)
        b.rect(0,.0,1,.112,navy)
        michelin(b,.48,.06,.801,.098)
        renault(b,.444,.402,.684,.403,'#393D48','#9196A0')
    elif p in ('flap','flapRear'):
        b.clear(blue)
        mild(b,.504,.471,.861,.677,navy,white)


def suisse(b,x,y,w,h):
    letter(b,'CREDIT',x,y-h*.253,w,.431*h,'bold','#154395')
    letter(b,'SUISSE',x,y+h*.257,w,.444*h,'bold','#AA2030')


def sauber(b,p,d,c,l,alt):
    """Sauber C22. Turquoise wave and MTC GSM board from the Imola and Monza cars."""
    blue,teal,yellow,ink=c['base'],c['second'],c['accent'],c['dark']
    red='#BD2632'
    if p=='pod':
        path(b,[(.124,.0),((.197,.312),(.356,.52),(.481,.238)),
                ((.663,.033),(.646,.562),(.994,.36)),(.999,.925),(.59,.929),
                ((.366,.826),(.283,.596),(.124,.0))],teal)
        path(b,[(.269,.456),(.413,.389),(.652,.473),(.542,.327),(.669,.402),
                (.786,.517),(.574,.451),(.619,.511)],'#1ABFB3')
        letter(b,'PETRONAS',.688,.666,.532,.314,'black',WHITE,ink,outline=5)
        letter(b,'MALAYSIA',.803,.258,.28,.134,'bold',red,WHITE,outline=6)
        letter(b,'SYNTIUM',.425,.337,.183,.111,'bold',yellow)
    elif p=='deck':
        b.clear(blue)
        path(b,[(.0,.167),(.531,.201),((.713,.194),(.747,.73),(.937,.521)),(1,.147),
                ((.889,.828),(.778,1),(.637,.744)),(.452,.479),(.043,.312)],teal)
        for k in range(5):
            letter(b,'SAUBER PETRONAS',.694,.187+k*.111,.401,.052,'bold','#224187')
    elif p=='cover':
        gradient(b,'#3050A5',blue,.18,.879)
        sauber_sun(b,.853,.339,.287,.524)
        letter(b,'Red Bull',.707,.714,.369,.202,'bold',red,WHITE,outline=8)
    elif p=='cockpit':
        path(b,[(.0,.649),(.341,.466),(.557,.654),(.945,.692),(.827,.852),(.0,.783)],teal)
        credit(b,.477,.662,.295,.084,WHITE)
    elif p=='sill':
        b.clear(yellow)
        # MTC's C hangs above a second, smaller open-centred roundel.
        u=side(b,.621,.156)
        navy='#19478D'
        for offset in (.016,0):
            col=navy if offset else WHITE
            letter(b,'M',side(b,.62,-.139-offset),.34+offset,.206,.239,'black',
                   navy if offset else red,angle=-6)
            letter(b,'T',side(b,.62,.007-offset),.342+offset,.136,.239,'fast',col)
            letter(b,'C',side(b,.62,.144-offset),.347+offset,.166,.231,'black',col)
        letter(b,'GSM',side(b,.62,-.066),.623,.267,.119,'bold',ink)
        b.oval(u,.612,.069,.112,navy)
        b.oval(u,.612,.045,.072,yellow)
        b.oval(u,.612,.021,.036,red)
        pin(b,[(.336,.417),(.824,.417)],yellow,.016)
    elif p=='tub':
        path(b,[(.617,.0),(.998,.0),(1,1),(.678,.804),(.724,.289)],WHITE)
        suisse(b,.791,.462,.119,.237)
        letter(b,'CATIA',.611,.237,.081,.066,'bold',WHITE)
    elif p=='nose':
        b.clear(blue)
        cs_block(b,.5,.127,.701,.116)
        letter(b,'Red Bull',.499,.273,.596,.039,'bold',red,WHITE,outline=5)
        bulls(b,.498,.33,.609,.071)
        bib(b,d,.501,.497,.509,.071,'fast',red,WHITE)
        letter(b,'CATIA',.499,.572,.424,.028,'bold',WHITE)
        b.oval(.5,.656,.237,.026,WHITE)
        b.oval(.5,.656,.21,.022,BLUE)
        letter(b,'sauber',.497,.654,.342,.023,'fast',WHITE)
        b.rect(0,.712,1,1,WHITE)
        bridgestone(b,.503,.767,.414,.051,ink)
        suisse(b,.5,.85,.523,.056)
        path(b,[(.361,.922),(.615,.896),(.652,.931),(.413,.937)],teal)
        b.oval(.5,.93,.153,.017,teal)
        b.oval(.5,.93,.113,.012,WHITE)
        b.oval(.5,.93,.077,.009,teal)
        letter(b,'PETRONAS',.5,.964,.38,.015,'black',teal)
    elif p=='frontWing':
        b.clear(blue)
        b.rect(.0,.0,1,.187,WHITE)
        pin(b,[(0,.733),(1,.733)],'#12253C',.074)
    elif p=='frontFlap':
        b.clear(WHITE)
        suisse(b,.356,.73,.331,.408)
        return True
    elif p=='frontEnd':
        b.clear(teal)
        letter(b,'PETRONAS',.435,.757,.727,.178,'black',WHITE)
    elif p=='rearEnd':
        b.clear(WHITE)
        suisse(b,.484,.211,.788,.243)
        letter(b,'BRIDGESTONE',.46,.417,.71,.066,'fast',ink)
    elif p in ('flap','flapRear'):
        b.clear(ink)
        credit(b,.5,.481,.854,.62)


def toyota(b,p,d,c,l,alt):
    """TF103. Separate brush work at the airbox, inlet, monocoque, nose and leading edge."""
    white,red,blue,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='rearLogo' and d.id=='2003-toyota-tf103':
        b.clear(red)
        letter(b,'Travelex',.502,.504,.653,.685,'bold',white)
    elif p=='pod':
        path(b,[(0,0),(.398,.0),(.311,.739),(.071,.869),(.0,.733)],red)
        bristles(b,(.395,.0),(.309,.731),(.158,.191),red,.009,1)
        bristles(b,(.408,.0),(.302,.697),(-.116,-.153),white,.008,2)
        b.rect(.001,.886,1,1,ink)
        panasonic(b,.678,.536,.563,.337,blue)
        letter(b,'www.toyota-f1.com',side(b,.674,-.124),.939,.226,.06,'regular',white)
        letter(b,'team  TOYOTA',side(b,.674,.116),.939,.178,.06,'italic',white)
    elif p=='deck':
        b.clear(white)
        path(b,[(0,0),(.389,.0),(.37,.362),(.261,.756),(.0,.889)],red)
        bristles(b,(.389,.015),(.268,.771),(.181,.153),red,.01,4)
        path(b,[(.617,.194),(.833,.0),(1,.018),(1,.867),(.962,.912),(.672,.641)],red)
        bristles(b,(.587,.184),(.729,.718),(-.127,-.172),red,.014,5)
        bristles(b,(.734,.0),(.881,.13),(.136,.281),white,.012,6)
        avex(b,.726,.339,.147,.162)
        if d.id!='2003-toyota-tf103':
            letter(b,'Travelex',.876,.726,.198,.117,'bold',white)
    elif p=='cover':
        path(b,[(0,.0),(.197,.015),(.298,.723),(.396,1),(0,1)],red)
        bristles(b,(.223,.342),(.392,.97),(.155,.106),red,.012,7)
        esso(b,.847,.223,.154,.186)
        letter(b,'TOYOTA',.651,.607,.373,.163,'bold',red)
    elif p=='cockpit':
        b.clear(red)
        path(b,[(0,.0),(1,.0),(1,.762),(.513,.357),(.0,.311)],white)
        bristles(b,(.028,.319),(.792,.589),(.174,.281),white,.011,8)
        avex(b,.414,.67,.157,.154)
    elif p=='tub':
        b.clear(white)
        path(b,[(0,.106),(.283,.891),(.296,1),(0,1)],red)
        bristles(b,(.008,.196),(.274,.872),(.079,.189),red,.011,9)
        path(b,[(.291,.0),(.854,.0),(.925,.607),(.876,.932),(.566,1),(.399,.211)],red)
        bristles(b,(.312,.023),(.533,.834),(-.081,-.169),red,.011,10)
        karcher(b,.153,.202,.149,.124)
    elif p=='sill':
        b.clear(white)
        path(b,[(0,.0),(.532,.021),(.383,.332),(.167,.539),(.0,.66)],red)
        bristles(b,(.477,.024),(.139,.58),(.133,.059),red,.007,11)
        bristles(b,(.498,.021),(.152,.575),(-.117,-.136),white,.008,12)
        path(b,[(.942,.0),(.996,.0),(1,1),(.782,.873),(.846,.33)],red)
        bristles(b,(.979,.013),(.811,.78),(-.092,-.088),red,.006,19)
        b.rect(0,.808,1,1,ink)
        letter(b,'AOL Time Warner',.446,.903,.782,.099,'serif',white)
    elif p=='nose':
        b.clear(red)
        b.path([(0,0),(1,0),(1,.378),(.0,.299)],white)
        bristles(b,(0,.301),(.997,.369),(.243,.039),white,.019,13)
        b.path([(0,.932),(1,.817),(1,1),(0,1)],white)
        bristles(b,(0,.931),(.986,.819),(-.241,.049),white,.028,14)
        panasonic(b,.499,.132,.717,.038,blue)
        letter(b,'TOYOTA',.498,.201,.692,.037,'bold',red)
        bib(b,d,.499,.493,.568,.091,'fast',white)
        letter(b,'WELLA',.499,.61,.523,.036,'fast',white)
        letter(b,'EMC²',.501,.68,.432,.031,'bold',white)
        esso(b,.496,.783,.342,.043)
        nose_mark(b,.531,.93,.236,.029)
    elif p=='fin':
        b.clear(white)
        if not b.left:
            b.rect(.871,.0,1,1,red)
        nose_mark(b,.443,.463,.579,.352)
    elif p=='frontWing':
        # Same two-line Ebbon-Dacs mark as on the TF104 and TF105.
        from .cologne import wings
        wings(b,p,d,c)
    elif p=='frontFlap':
        b.clear(white)
        letter(b,'KDDI',.224,.28,.308,.342,'black',ink)
        letter(b,'TOYOTA',.351,.727,.539,.25,'bold',red)
        return True
    elif p=='frontEnd':
        b.clear(white if b.left else red)
        b.rect(0,.909,1,1,white if b.left else red)
        letter(b,'Travelex',.416,.718,.712,.218,'bold',ink if b.left else white)
    elif p=='rearEnd':
        b.clear(red)
        b.rect(0,0,1,.092,ink)
        wella(b,.455,.259,.75,.263)
        letter(b,'EMC²',.417,.627,.55,.103,'serif',white)
    elif p in ('flap','flapRear'):
        b.clear(white)
        panasonic(b,.497,.468,.878,.686,blue)


def hp_flag(b,x,y,w,h,ink,logo,slope=0):
    """Rotated panel and slanted, open stems of the early rectangular HP mark."""
    def at(a,z):
        return x+w*(a-.351*slope*z), y+h*(z+slope*a)
    b.path([at(-.5,-.479),at(.5,-.479),at(.5,.479),at(-.5,.479)],ink)
    b.oval(x,y,w*.305,h*.509,logo)
    # Stems keep their reading order on the opposite flank. Their ends cut
    # through the roundel rather than terminating in square font serifs.
    def glyph(pts,col):
        b.path([at((-1 if b.left else 1)*(a-.191*z),z) for a,z in pts],col)
    glyph([(-.227,.243),(-.227,-.509),(-.147,-.509),(-.147,-.184),
           (-.072,-.184),(-.043,-.174),(-.024,-.152),(-.014,-.122),
           (-.014,.243),(-.093,.243),(-.093,-.092),(-.147,-.092),
           (-.147,.243)], ink)
    glyph([(.023,.509),(.023,-.184),(.184,-.184),(.213,-.174),(.231,-.147),
           (.237,-.113),(.237,.164),(.232,.211),(.215,.237),(.185,.247),
           (.104,.247),(.104,.509)], ink)
    glyph([(.104,-.091),(.157,-.091),(.157,.153),(.104,.153)],logo)


def fedex_flap(b,navy,white,span=.886,cap=.6725,offset=.016):
    """The compact white mark on the FW25 and FW26 flaps.

    The d and E share a vertical. Read the arrow to the right on both
    sides. The E and x are outlined rather than filled in this livery.
    """
    b.clear(navy)
    sx,sy=span/1000,cap/250
    def x(u):
        return side(b,.498,offset+sx*(u-500))
    def y(v):
        return .52925+sy*(v-125)
    def fill(points,ink=white):
        b.path([(x(u),y(v)) for u,v in points],ink)
    def oval(u,v,w,h,ink):
        b.oval(x(u),y(v),w*sx,h*sy,ink)
    fill([(0,0),(174,0),(174,61),(77,61),(77,106),(160,106),
          (160,162),(77,162),(77,250),(0,250)])
    oval(261,165,109,89,white)
    oval(261,165,40,49,navy)
    fill([(308,166),(366,166),(366,204),(270,196),(270,166)],navy)
    fill([(202,146),(355,146),(355,179),(202,179)])
    oval(460,165,101,89,white)
    oval(462,165,36,39,navy)
    fill([(502,0),(751,0),(751,56),(660,56),(660,91),
          (861,91),(879,114),(902,91),(1000,91),(934,168),
          (1000,250),(895,250),(871,220),(846,250),(502,250)])
    fill([(580,17),(735,17),(735,39),(646,39),(646,108),
          (729,108),(729,142),(646,142),(646,194),(735,194),
          (735,233),(580,233)],navy)
    fill([(748,108),(838,108),(875,151),(912,108),(958,108),
          (904,168),(962,233),(906,233),(871,190),(836,233),
          (755,233),(808,169)],navy)
    fill([(741,123),(788,169),(741,217)],white)


def williams(b,p,d,c,l,alt):
    """FW25. Tapered navy nose slots, rotated HP square and BR endplates."""
    navy,white,steel,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='rearLogo' and d.id=='2003-williams-fw25':
        b.clear(navy)
        letter(b,'ORIS',.504,.516,.496,.619,'bold',white)
    elif p=='pod':
        b.clear(navy)
        path(b,[(0,0),(.44,0),(.369,.442),(.34,1),(.0,.936)],white)
        path(b,[(.394,.0),(.448,.0),(.371,.447),(.348,.991),(.311,.988),(.341,.421)],steel)
        hp_flag(b,.698,.462,.254,.772,white,navy,.256)
    elif p=='deck':
        b.clear(navy)
        path(b,[(0,0),(.876,.233),((.838,.877),(.612,.963),(.36,.828)),(.0,.937)],steel)
        path(b,[(0,0),(.832,.269),((.801,.724),(.579,.922),(.389,.774)),(.0,.867)],white)
        if d.id!='2003-williams-fw25':
            letter(b,'ORIS',.883,.483,.179,.146,'bold',white)
    elif p=='cover':
        path(b,[(.533,.0),(1,.0),(1,.431),(.841,.339),(.633,.091)],steel)
        path(b,[(.619,.0),(1,.0),(1,.343),(.899,.313),(.674,.04)],white)
        path(b,[(.0,.084),(.203,.319),(.412,.98),(.0,1)],white)
        pin(b,[(.017,.104),(.203,.336),(.425,.967)],steel,.021)
        allianz(b,.655,.46,.443,.217,white)
        letter(b,'BMW Power',.637,.68,.362,.107,'bold',white)
    elif p=='cockpit':
        b.clear(navy)
        letter(b,'NiQuitin CQ',.327,.389,.373,.154,'italic',white)
        pin(b,[(.0,.903),(.583,.966),(.75,.982)],steel,.01)
    elif p=='tub':
        b.clear(navy)
        path(b,[(.0,.0),(1,.0),(1,1),(.499,.764),(.307,.447),(.06,.099)],steel)
        path(b,[(.0,.0),(1,.0),(1,.96),(.563,.665),(.375,.42),(.101,.064)],white)
        container(b,.16,.509,.279,.259,navy,white,.008)
        u=side(b,.161,-.109)
        b.oval(u,.508,.024,.081,white)
        b.rect(u-.025,.492,u+.025,.518,navy)
        letter(b,'Castrol',side(b,.161,.026),.511,.204,.174,'fast',white)
    elif p=='nose':
        b.clear(white)
        hp_flag(b,.5,.136,.717,.097,navy,white)
        bib(b,d,.502,.383,.489,.071,'black',navy)
        letter(b,'Castrol',.495,.529,.573,.036,'fast',navy)
        for s in (-1,1):
            path(b,[(.5+s*.361,.659),(.5+s*.261,.661),(.5+s*.204,.751),
                    (.5+s*.031,.797),(.5+s*.031,.942),(.5+s*.312,.944)],steel)
            path(b,[(.5+s*.337,.668),(.5+s*.279,.669),(.5+s*.229,.758),
                    (.5+s*.046,.801),(.5+s*.046,.934),(.5+s*.287,.93)],navy)
        bmw(b,.5,.716,.352,.067)
        letter(b,'WILLIAMS',.499,.968,.371,.017,'regular',navy)
    elif p=='fin':
        b.clear(white)
        bmw(b,.482,.422,.567,.492)
    elif p=='frontWing':
        b.clear(white)
        hp_flag(b,.49,.645,.477,.441,navy,white)
    elif p=='frontFlap':
        fedex_flap(b,navy,white,.662,.644,.004)
        return True
    elif p=='frontEnd':
        b.clear(navy)
        allianz(b,.427,.595,.686,.349,white)
    elif p=='rearEnd':
        b.clear(white)
        container(b,.454,.13,.764,.111,navy)
        container(b,.454,.335,.764,.273,navy)
        letter(b,'BR',.445,.282,.671,.147,'fast',white)
        letter(b,'PETROBRAS',.425,.556,.687,.066,'fast',ink)
    elif p=='flap':
        panel_text(b,'i n v e n t',white,navy,'bold',.821,.519)
    elif p=='flapRear':
        panel_text(b,'BMW Power',white,ink,'fast',.799,.619)


ARTISTS = {
    '2003-bar-005': bar,
    '2003-ferrari-f2002b': ferrari,
    '2003-ferrari-f2003-ga': ferrari,
    '2003-jaguar-r4': jaguar,
    '2003-jordan-ej13': jordan,
    '2003-mclaren-mp4-17d': mclaren,
    '2003-minardi-ps03': minardi,
    '2003-renault-r23b': r23b,
    '2003-sauber-c22': sauber,
    '2003-toyota-tf103': toyota,
    '2003-williams-fw25': williams,
}


def draw(b, part, d, c, l, alternate):
    return paint(ARTISTS, b, part, d, c, l, alternate)
