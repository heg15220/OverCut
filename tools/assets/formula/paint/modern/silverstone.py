"""Early Silverstone outfits. The curved deck band changes width with the radiator package."""
from math import cos, sin, tau
from livery import pin
from paint.modern.marks import CARBON, PAPER, arc, bwt, icon, panel_seams, row, supplier, wash
from paint.modern.grove import jcb
from paint.modern.dorsal import Fin


def claro(b, x, y, w, h, ink):
    s=-1 if b.left else 1
    b.word('Claro',x-s*.083*w,y+.083*h,.842*w,h*.728,'bold',ink,stretch=True)
    for i in range(3):
        a=i*tau/8
        pin(b,[(x+s*w*(.264+.129*q*cos(a)),y+h*(.182-.373*q*sin(a))) for q in (1,1.79)],
            ink,h*.102)


def kingfisher(b, x, y, w, h, ink=PAPER, framed=False):
    """Tall leading and trailing letters with an optional second, boxed line."""
    direction=-1 if b.left else 1
    rec=h*(.637 if framed else 1.)
    mid=y-(h*.164 if framed else 0)
    for ch,u in (('K',-.44),('R',.44)):
        b.word(ch,x+u*direction*w,mid,w*.135,rec,'serif',ink,stretch=True)
    b.word('INGFISHE',x,mid,w*.745,rec*.756,'serif',ink,stretch=True)
    if framed:
        b.word('PREMIUM',x,y+h*.294,w*.447,h*.191,'serif',ink,stretch=True)
        a,z=x-w*.257,x+w*.257
        v,t=y+h*.142,y+h*.457
        pin(b,[(a,v),(z,v),(z,t),(a,t),(a,v)],ink,.016*h)


def quaker(b, x, y, w, h, ink=PAPER, text=True):
    s=-1 if b.left else 1
    cx=x-s*w*.299 if text else x
    a=w*.19 if text else w*.448
    if text:
        pts=[(cx+s*a*cos(t/43*tau+.853),y+h*.493*sin(t/43*tau+.853)) for t in range(32)]
    else:
        pts=[(cx+s*a*cos(t/43*tau+.487),y+h*.393*sin(t/43*tau+.487)) for t in range(44)]
    pin(b,pts,ink,h*.126)
    icon(b,cx,y,a*2,h,(((.363,.728),(.779,.743),(.991,.997),(.746,.984)),),ink)
    if text:
        b.word('QUAKER  STATE',x+s*w*.071,y,w*.847,h*.362,'fast',ink,stretch=True)


def united(b, x, y, w, h, ink=PAPER):
    b.word('UB',x,y+.153*h,.874*w,h*.506,'bold',ink,stretch=True)
    icon(b,x,y,w,h,(
        ((.582,.536),(.453,.219),(.163,.088),(.425,.285),(.249,.258),(.416,.422),(.302,.411)),
        ((.442,.462),(.581,.168),(.898,.069),(.62,.292),(.842,.188),(.661,.391),(.842,.362)),
    ),ink)
    b.word('GROUP',x,y+.473*h,w*.859,h*.101,'regular',ink,stretch=True)


def telmex(b, x, y, w, h, ink=PAPER):
    icon(b,x,y,w,h,(
        ((.173,.019),(.813,.019),(.816,.134),(.173,.127)),
        ((.17,.155),(.412,.154),(.5,.324),(.585,.154),(.819,.151),(.864,.616),
         (.714,.609),(.694,.318),(.519,.576),(.478,.576),(.269,.313),(.256,.609),(.109,.609)),
    ),ink)
    b.word('TELMEX',x,y+h*.847,w,h*.221,'bold',ink,stretch=True)


def challenge(b, x, y, w, h, ink):
    b.word('ROYAL',x,y-h*.261,w*.671,h*.486,'serif',ink,stretch=True)
    b.word('CHALLENGE',x,y+h*.248,w,h*.45,'serif',ink,stretch=True)


def silver(b, part, d, c):
    """Hülkenberg early 2015, Pérez at Monza and Hülkenberg on the narrower 2016 package."""
    anthracite,silver,orange,black=d.art['colors']
    vjm09=d.year==2016
    nostrils=d.feature('nostril-nose')
    green='#0CA554'
    if part=='pod':
        wash(b,[(0,silver),(.311,'#CBD2D7'),(.618,silver),(.839,'#89969C'),(1,black)])
        # Two banana-shaped pinstripes separated by unpainted carbon.
        upper=arc((-.011,.209),(.432,.584),(.413,-.019),(.863,-.043))
        b.path(upper+[(0,0)],anthracite)
        pin(b,upper,orange,.079 if vjm09 else .054)
        pin(b,[(x,v+.046) for x,v in upper],black,.008)
        lower=arc((-.012,.557),(.358,.734),(.785,1.018),(.997,.607))
        b.path(lower+[(1,1),(0,1)],black)
        pin(b,[(x,v+.038) for x,v in lower],green,.047 if vjm09 else .033)
        b.word('SAHARA',.713,.383,.387,.239,'black',black,angle=10,stretch=True)
        b.word('Forceindia',.703,.573,.29,.097,'fast',black,angle=10,stretch=True)
        for k in range(2):
            x=.901 if b.left else .456
            y=(.171 if b.left else .399)+.056*k
            b.path([(x,y),(x+.053,y-.024),(x+.035,y+.021),(x,y+.025)],black)
        b.rect(.215,.474,.342,.567,black)
        b.word('UNIVA',.278,.522,.107,.041,'regular',PAPER,stretch=True)
        if nostrils:
            b.rect(.35,.449,.425,.581,black)
            for k,word in enumerate(('BLUE','MARLIN','IBIZA')):
                b.word(word,.388,.471+.043*k,.064,.035,'bold',PAPER,stretch=True)
        b.rect(.352,.722,.496,.854,black)
        b.word('VJM09' if vjm09 else 'VJM08',.422,.794,.123,.062,'fast',green,angle=-6,stretch=True)
    elif part=='deck':
        b.clear(silver)
        split=.831 if vjm09 else .746 if nostrils else .683
        upper=arc((-.004,.973),(.323,split+.115),(.537,split+.148),(.981,.033))
        lower=arc((.978,.06),(.537,split+.254),(.309,split+.274),(-.012,1.32))
        b.path(upper+[(1,0),(0,0)],anthracite)
        b.path(upper+lower,orange)
        pin(b,upper,black,.012)
        claro(b,.508,.466,.193,.19,PAPER)
        b.word('telcel',.242,.439,.158,.138,'fast',PAPER,stretch=True)
        for k in range(5):
            pin(b,[(.321,.362+k*.031),(.351,.362+k*.031)],PAPER,.011)
    elif part=='cover':
        wash(b,[(0,'#13161A'),(.314,'#101318'),(.781,black),(1,'#111419')])
        united(b,.893,.384,.069,.225)
        b.word('NEC',.697,.384,.251,.213,'bold',PAPER,stretch=True)
        kingfisher(b,.463,.705,.263,.237,framed=True)
        if vjm09 or nostrils:
            claro(b,.676,.82,.133,.119,PAPER)
        b.oval(.836,.831,.027,.093,PAPER)
        b.word('E',.836,.831,.032,.136,'bold','#D92842')
    elif part=='fin':
        b.clear(black)
    elif part=='cockpit':
        b.clear(anthracite)
        # Below the shoulder the cockpit samples its last visible row.
        # Close the stripe before that row so it cannot flood the skirt.
        pin(b,arc((.314,.889),(.553,.872),(.843,.873),(1,.803)),orange,.052)
        b.rect(0,.944,1,1,black)
        if vjm09:
            b.word('INTER',.233,.498,.133,.123,'bold',PAPER)
            icon(b,.233,.296,.057,.168,(((0,.497),(.457,.019),(.466,.938)),
                                          ((.567,.014),(1,.474),(.567,.956))),PAPER)
            b.oval(.801,.482,.065,.09,PAPER)
            b.word('SFC',.801,.489,.111,.135,'fast',anthracite)
        else:
            b.word('infinitum',.773,.556,.172,.12,'regular',PAPER)
    elif part=='tub':
        b.clear(black)
        band=arc((0,.091),(.15,.021),(.382,.053),(.713,.357))
        b.path(band+[(1,.431),(1,0),(0,0)],silver)
        pin(b,band+[(1,.424)],orange,.061)
        b.path([(0,.1),(.062,.092),(.001,.746)],silver)
        if not vjm09:
            challenge(b,.169,.377,.186,.33,PAPER)
        if not nostrils:
            b.path([(.601,.252),(.841,.049),(.984,.216),(.976,.706)],orange)
    elif part=='sill':
        b.clear(black)
        telmex(b,.397,.418,.511,.404)
    elif part=='nose':
        b.clear(silver)
        b.path([(.395,0),(.601,0),(.583,.075),(.429,.095)],anthracite)
        b.word('SMIRNOFF',.5,.153,.713,.029,'black',anthracite,stretch=True)
        pin(b,[(.113,.124),(.887,.124),(.887,.175),(.113,.175),(.113,.124)],black,.0018)
        claro(b,.504,.283,.702,.061,black)
        panel_seams(b,(.358,.497))
        b.word(d.number,.5,.546,.553,.066,'fast',black,stretch=True)
        if nostrils:
            if vjm09:
                b.word('bonovo',.5,.617,.631,.029,'round',anthracite,stretch=True)
                quaker(b,.5,.796,.232,.034,anthracite,False)
            else:
                quaker(b,.5,.616,.411,.061,black,False)
                challenge(b,.5,.687,.531,.057,black)
            supplier(b,.5,.739,.737,.027,black)
            united(b,.5,.856,.303,.066,black)
            pin(b,[(0,.879),(.281,.97),(.481,.993),(.746,.974),(1,.88)],orange,.014)
        else:
            for s in (-1,1):
                b.path([(.5+s*.499,.323),(.5+s*.467,.66),(.5+s*.345,.806),(.5+s*.184,.954),
                        (.5+s*.493,.929)],orange)
            united(b,.5,.628,.354,.085,black)
            challenge(b,.5,.722,.608,.07,black)
            supplier(b,.5,.796,.63,.03,black)
            quaker(b,.5,.866,.361,.056,black,False)
        b.word('F1',.5,.935,.266,.029,'fast',anthracite,stretch=True)
    elif part=='frontEnd':
        b.clear(black)
        if not vjm09:
            challenge(b,.451,.471,.722,.526,PAPER)
    elif part=='frontWing':
        b.clear(black)
        kingfisher(b,.608,.532,.579,.254)
        if not nostrils:
            b.word('INTER',.558,.824,.253,.091,'bold',PAPER)
    elif part=='frontFlap':
        b.clear(black)
        if nostrils and not vjm09:
            b.word('INTER',.631,.504,.318,.496,'bold',PAPER,stretch=True)
        elif not vjm09:
            # Montreal, early long nose. This spare panel sits on the
            # central plane below the nose, not on the adjustable blades.
            b.word('FIA',.351,.296,.071,.074,'fast',PAPER,stretch=True)
            b.word('ACTION',.519,.296,.241,.077,'black',PAPER,stretch=True)
            b.word('FOR ROAD SAFETY',.505,.385,.391,.072,'regular',PAPER,stretch=True)
            b.path(arc((.367,.301),(.119,.329),(.368,.502),(.571,.602))
                   +[(.503,.622),(.401,.551),(.365,.578),(.327,.56),
                     (.372,.519),(.291,.513),(.278,.495),(.349,.476)]
                   +arc((.349,.476),(.241,.411),(.177,.324),(.367,.306)),PAPER)
            b.path([(.306,.449),(.728,.438),(.721,.448),(.38,.487)],PAPER)
    elif part=='rearEnd':
        b.clear(black)
        quaker(b,.463,.312,.773,.177)
        if vjm09:
            b.word('BARBADOS',.489,.484,.523,.056,'bold',PAPER,stretch=True)
    elif part=='rearWing':
        b.clear(orange)
        b.path([(0,.839),(.426,.914),(1,.849),(1,1),(0,1)],black)
    elif part=='flap':
        b.clear(black)
        b.word('SMIRNOFF',.504,.483,.838,.707,'black',PAPER,stretch=True)
        b.rect(0,.965,1,1,orange)
    elif part=='flapRear':
        b.clear(black)
        kingfisher(b,.503,.479,.913,.783)
        b.rect(0,.964,1,1,orange)
    else:
        return False
    return True


def drop(b, x, y, w, h, blue, border=PAPER):
    """Asymmetric drop, white inner cut and small upright stem."""
    body=arc((.07,.028),(.365,.081),(.956,.198),(.961,.552))
    body+=arc((.961,.552),(.976,1.128),(.031,1.123),(.046,.556))
    for k,tint in ((1.102,border),(1.,blue)):
        icon(b,x,y,w*k,h*k,(body,),tint)
    hole=arc((.229,.223),(.376,.245),(.746,.397),(.748,.585))
    hole+=arc((.748,.585),(.751,.898),(.228,.919),(.222,.593))
    icon(b,x,y,w,h,(hole,),PAPER)
    icon(b,x,y,w,h,(((.352,.24),(.502,.302),(.517,.535),(.411,.633),(.352,.557)),),blue)


def drop_type(b, x, y, w, h, blue):
    s=-1 if b.left else 1
    drop(b,x-s*.39*w,y,w*.207,h,blue)
    bwt(b,x+s*.125*w,y,w*.732,h*.809,blue)


def sportpesa(b, x, y, w, h, ink=PAPER):
    b.word('SportPesa',x,y,w,h,'bold',ink,stretch=True)


def bubbles(b, hue, silver):
    from random import Random
    # Condensation pattern from the early BWT scheme. A stable layout for both flanks.
    gen=Random(1703)
    for _ in range(151):
        x,y=gen.uniform(.437,.966),gen.uniform(.115,.657)
        if ((x-.701)/.297)**2+((y-.379)/.251)**2>1.:
            continue
        r=gen.uniform(.006,.033)
        w=r/b.aspect
        b.oval(x,y,w,r,'#773E5C')
        b.oval(x,y,w*.799,r*.778,silver)
        b.oval(x-w*.164,y+r*.114,w*.727,r*.744,hue)
        b.oval(x-w*.384,y-r*.441,w*.256,r*.231,PAPER)


def hype(b, x, y, w, h, ink):
    b.word('HYPE',x,y-.171*h,w,.609*h,'fast',ink,stretch=True)
    b.word('ENERGY DRINKS',x,y+.326*h,.941*w,.233*h,'black',ink,stretch=True)


def vjm11_side(b,d):
    """2018 test version. The descending band crosses the dorsal seam."""
    pink,blue,raspberry,dark=d.art['colors']
    grey='#ACACB9'
    b.clear(pink)
    if b.layer=='cowl':
        b.path([(.026,.609),(.442,.048),(.547,.002),(.371,.348),(.149,.664)],raspberry)
        edge=arc((.027,.477),(.237,.383),(.449,.191),(.583,-.027))
        b.path([(-.03,-.061),(-.03,.473)]+edge,grey)
        b.path([(-.03,-.051),(-.02,.377)]+[(x,y-.059) for x,y in edge],PAPER)
        # Leave room between the number and the BWT title as it slopes
        # across the fin in the opposite direction to the lower lettering.
        bwt(b,.362,.151,.164,.112,blue,angle=19)
        b.word(d.number,.228,.269,.069,.113,'narrow',raspberry,angle=18,stretch=True)
        b.word('NEC',.584,.193,.161,.081,'bold',dark,stretch=True)
        b.word('HYPE',.712,.088,.096,.053,'black',dark,stretch=True)
        kingfisher(b,.518,.382,.181,.087,dark,True)
        b.word('W66',.379,.509,.101,.047,'bold',dark,stretch=True)
        b.oval(.71,.291,.022,.048,PAPER)
        b.word('E',.71,.289,.029,.047,'bold',raspberry)
        return
    b.path([(.087,.308),(.377,.29),(.203,.623),(.117,.759)],raspberry)
    b.path([(.09,.313),(.305,.288),(.144,.641),(.063,.712)],grey)
    curve=arc((.031,.616),(.457,.677),(.548,.926),(1.052,.788))
    b.path(curve+[(1,1),(0,1)],PAPER)
    b.path([(x,y+.055) for x,y in curve]+[(1,1),(0,1)],dark)
    row(b,'BARBADOS|JMX|UNIVA',.232,.482,.684,.029,dark)
    drop_type(b,.683,.665,.406,.219,blue)


def rp19_side(b,d):
    """Pérez at the second test. White waist, deep blue cover and rose edge.

    A wrap crosses the folded shoulder of the pod. Lay the two halves on
    one upright grid. Along the outermost fold the white base of the drop
    and the cropped lower bevel of the T remain visible in profile.
    """
    from paint.modern.marks import Spray
    pink,blue,magenta,dark=d.art['colors']
    air=Spray(b,pink)
    x,v,t=air.x,air.y,air.transition
    if b.layer=='cowl':
        air.airbrush(blue,t(.531,.473,v))
        air.airbrush('#11174B',.91*t(.04,.51,v))
        air.airbrush('#243179',.65*t(.302,.034,v)*t(.161,.804,x))
        air.finish()
        edge=arc((.018,.142),(.274,.093),(.547,-.103),(.823,.236))
        b.path(edge+[(1.023,.204),(.972,-.031),(.119,-.039)],pink)
        pin(b,edge,PAPER,.009)
        foot=arc((.069,.522),(.307,.523),(.507,.437),(.796,.287))
        b.path(foot+[(.89,.668),(.162,.632)],PAPER)
        b.path([(a,w+.061) for a,w in foot]+[(.887,.662),(.111,.666)],pink)
        sportpesa(b,.544,.189,.315,.112)
        b.word(d.number,.196,.309,.077,.186,'narrow','#D6125C',PAPER,
               angle=15,outline=8,stretch=True)
        b.word('BOMBARDIER',.774,.056,.123,.039,'bold',dark,stretch=True)
        b.oval(.694,.277,.024,.044,PAPER)
        b.word('E',.694,.277,.034,.054,'bold',magenta)
        claro(b,.618,.381,.097,.045,'#B42256')
        return
    slope=.397+.128*(1-x)
    floor=.914-.273*(x-.758)**2
    air.airbrush(PAPER,t(slope-.036,slope,v)*t(slope+.164,slope+.074,v))
    air.airbrush('#FDEBF4',t(.581,.942,v))
    air.airbrush(PAPER,t(floor-.151,floor-.099,v))
    air.airbrush(dark,t(floor-.023,floor+.031,v))
    air.finish()
    # Broad magenta arrow over the intake and dark grey diagonal return.
    outer=arc((.801,.39),(.917,.418),(.804,.61),(.997,.902))
    inner=arc((.833,.904),(.846,.728),(.779,.594),(.706,.414))
    b.path(outer+[(.997,.957),(.833,.904)]+inner,magenta)
    b.path([(.91,.679),(.757,.949),(.898,.944),(.999,.815),(.949,.734)],'#6E737E')
    b.path([(.958,.809),(.819,.893),(.88,.9),(.981,.882)],PAPER)
    drop_type(b,.606,.723,.423,.244,blue)
    b.word('Acronis',.235,.536,.094,.049,'regular',dark,stretch=True)
    b.word('UNIVA',.227,.613,.077,.044,'regular',dark,stretch=True)


def pink_side(b, part, d):
    pink,blue,magenta,dark=d.art['colors']
    chrome='#A6A9B6'
    y=d.year
    if y>=2018:
        from paint.modern.projection import flank
        return flank(b,part,d,rp19_side if y==2019 else vjm11_side,split=True)
    if part=='pod':
        # The red horseshoe gathers the silver lines around the last of the bubbles.
        b.clear(pink)
        edge=arc((.956,-.021),(.599,.026),(.243,.147),(.243,.404))
        edge+=arc((.243,.404),(.25,.683),(.613,.863),(1.04,.761))
        b.path([(0,.215)]+edge+[(1,1),(0,1)],dark)
        for offset,tint in ((0,magenta),(.043,chrome),(.119,pink)):
            b.path(arc((1.04,-.04),(.636,.018),(.254+offset,.125),(.254+offset,.391))+
                   arc((.254+offset,.391),(.254+offset,.716-offset),(.793,.782-offset*.74),
                       (1.04,.709-offset*.62)),tint)
        bubbles(b,pink,chrome)
        drop_type(b,.707,.364,.396,.32,blue)
        b.word('FXTM',.166,.513,.139,.109,'bold',PAPER,stretch=True)
        row(b,'BARBADOS|JMX|BLUE MARLIN',.576,.896,.799,.052)
        united(b,.946,.279,.072,.191,dark)
    elif part=='deck':
        b.clear(pink)
        b.path([(.082,.083),(.717,.039),(.209,.112)],magenta)
        bubbles(b,pink,chrome)
        b.word('infinitum',.884,.479,.173,.084,'regular',PAPER)
    else:
        if part=='fin':
            b=Fin(b,d)
        b.clear(pink)
        for x1,tint in ((.527,magenta),(.459,chrome),(.37,pink)):
            shape=arc((-.276,.052),(x1,.107),(x1,.311),(.273,.558))
            shape+=arc((.273,.558),(.122,.749),(-.194,.879),(-.301,.926))
            b.path(shape,tint)
        drop_type(b,.041,.407,.338,.317,blue)
        b.word('W66.COM',.213,.889,.143,.044,'regular',dark,stretch=True)
        kingfisher(b,.476,.778,.218,.193,dark,True)
        b.word('NEC',.699,.532,.211,.157,'fast',dark,stretch=True)
        b.word('HYPE',.867,.213,.133,.119,'fast',dark,stretch=True)
        b.oval(.856,.724,.028,.074,PAPER)
        b.word('E',.856,.724,.036,.089,'bold',magenta)


def pink(b, part, d, c):
    field,blue,magenta,dark=d.art['colors']
    y=d.year
    if part in ('fin','cover','pod','deck'):
        pink_side(b,part,d)
    elif part=='cockpit':
        b.clear(field)
        b.path([(0,.076),(.795,.079),(1,.182),(1,0),(0,0)],dark if y==2017 else PAPER)
        if y==2019:
            b.path([(-.02,.216),(.976,.201),(.873,.463),(-.01,.645)],PAPER)
            b.word('NEC',.308,.355,.193,.125,'bold',blue,stretch=True)
            claro(b,.079,.454,.128,.088,'#AD2450')
        else:
            claro(b,.244,.367,.231,.176,dark)
            if y==2018:
                b.word('NEC',.224,.56,.153,.096,'bold',PAPER)
    elif part=='sill':
        b.clear(dark)
        if y==2017:
            b.word('VJM10',.466,.743,.531,.119,'fast',magenta,stretch=True)
        else:
            b.rect(.096,.409,.798,.687,PAPER)
            b.word('RAVENOL',.434,.558,.634,.161,'black','#243469',stretch=True)
    elif part=='tub':
        b.clear(field)
        b.path(arc((0,.68),(.254,.794),(.526,.609),(1,.82))+[(1,1),(0,1)],dark if y==2017 else PAPER)
        b.path([(.004,.006),(.582,.017),(.941,.268),(.41,.107),(0,.156)],'#898891' if y!=2017 else dark)
        pin(b,arc((0,.05),(.39,.047),(.533,.074),(.88,.183)),magenta,.079)
        if y<2019:
            b.word('SAHARA',.159,.418,.224,.183,'black',dark,stretch=True)
            s=-1 if b.left else 1
            for v in (.345,.399):
                b.path([(.157-s*.121,v),(.157-s*.143,v),(.157-s*.137,v+.033),(.157-s*.116,v+.033)],dark)
        else:
            b.path([(.194,.545),(.311,.627),(.176,.451),(.134,.313)],magenta)
            pin(b,arc((0,.15),(.505,.156),(.587,.217),(.894,.249)),'#919197',.038)
            b.word('HACKETT',.064,.574,.089,.059,'regular',dark)
    elif part=='nose':
        b.clear(field)
        if y==2017:
            hype(b,.5,.122,.697,.071,dark)
            drop(b,.5,.221,.313,.056,blue)
            bwt(b,.5,.287,.556,.036,blue)
            pin(b,[(.112,.34),(.888,.34),(.888,.481),(.112,.481),(.112,.34)],dark,.004)
            b.rect(.116,.342,.884,.478,PAPER)
            b.word(d.number,.5,.408,.384,.103,'narrow',magenta,stretch=True)
            b.word('URALKALI',.5,.591,.534,.029,'bold',dark,stretch=True)
            supplier(b,.5,.663,.638,.035,dark)
            quaker(b,.5,.734,.272,.048,dark,False)
        elif y==2018:
            b.path([(0,.14),(.102,.213),(.884,.218),(1,.091),(1,.299),(0,.299)],PAPER)
            bwt(b,.5,.258,.752,.059,blue)
            hype(b,.5,.347,.635,.057,dark)
            b.word('URALKALI',.5,.406,.548,.021,'regular',dark,stretch=True)
            pin(b,[(.24,.432),(.76,.432),(.76,.483),(.24,.483),(.24,.432)],dark,.0014)
            b.word('SOFINA',.5,.458,.471,.026,'bold',dark,stretch=True)
            supplier(b,.5,.534,.646,.028,dark)
            b.rect(0,.569,1,1,PAPER)
            b.word(d.number,.5,.656,.468,.096,'narrow',magenta,stretch=True)
            b.word('W66',.5,.762,.319,.018,'bold',dark)
        else:
            b.rect(0,.064,1,.229,PAPER)
            bwt(b,.5,.139,.757,.069,blue)
            sportpesa(b,.5,.277,.725,.037,blue)
            b.word('NEC',.5,.343,.524,.044,'bold',blue,stretch=True)
            b.word('infinitum',.5,.403,.611,.024,'regular',dark,stretch=True)
            b.word('HACKETT',.5,.462,.458,.03,'serif',dark,stretch=True)
            b.word(d.number,.5,.579,.396,.092,'narrow',magenta,PAPER,outline=6,stretch=True)
            supplier(b,.5,.689,.578,.03,PAPER)
        if y<2019:
            united(b,.5,.847,.273,.079,dark)
            b.word('F1',.5,.937,.203,.027,'fast',dark,stretch=True)
        else:
            for k,ink in enumerate((blue,PAPER,field,dark)):
                r=.154-.036*k
                b.oval(.5,.91,r,r*.18,ink)
        panel_seams(b,(.061,.511))
    elif part=='frontEnd':
        if y==2017:
            b.clear(dark)
            b.path([(.036,.212),(.607,.086),(.846,.254),(.621,.773),(.297,.663)],field)
            bwt(b,.416,.373,.459,.217,blue)
        else:
            b.clear(PAPER)
            if y==2018:
                b.path([(0,0),(1,0),(.744,.406),(.127,.741)],field)
                bwt(b,.486,.404,.52,.256,blue)
            else:
                bwt(b,.439,.415,.762,.454,blue)
    elif part in ('frontWing','frontFlap'):
        b.clear(field)
        if y==2019:
            if part=='frontFlap':
                b.path([(.091,0),(.716,-.019),(.964,.841),(.963,1),(.083,1)],blue)
                b.word('Pesa' if b.left else 'Sport',.446,.462,.622,.621,'bold',PAPER,stretch=True)
                b.path([(0,0),(.074,0),(.117,1),(0,1)],magenta)
            else:
                b.path([(.027,0),(.944,0),(.778,.221),(.131,.311)],magenta)
        else:
            b.path([(.691,.073),(1,0),(1,1),(.853,.798)],dark)
            if part=='frontFlap':
                kingfisher(b,.352,.432,.451,.349,dark)
    elif part=='rearEnd':
        if y==2017:
            b.clear(dark)
            quaker(b,.429,.227,.681,.17)
            b.word('telcel',.471,.427,.401,.097,'fast',PAPER,stretch=True)
        else:
            b.clear(field)
            if y==2018:
                b.path([(0,.182),(1,.06),(1,.138),(0,.308)],PAPER)
                b.path([(0,0),(1,0),(1,.082),(0,.226)],magenta)
            else:
                b.path([(0,0),(1,0),(1,.357),(0,.506)],blue)
                jcb(b,.485,.221,.511,.155)
            b.word('telcel',.492,.515,.454,.085,'fast',dark,stretch=True)
            b.path([(0,.717),(.996,.541),(1,1),(0,1)],dark)
            b.word('1140' if y==2018 else 'infinitum',.62,.718,.414,.056,'bold',PAPER)
    elif part in ('flap','flapRear','rearWing'):
        if part=='flapRear':
            if y==2018:
                # Barcelona test. Pink shoulders frame the BWT title over
                # a separate black Kingfisher band on the trailing face.
                b.clear(dark)
                b.rect(0,0,1,.514,PAPER)
                b.path([(0,.513),(.102,.513),(.301,0),(0,0)],field)
                b.path([(1,.513),(.896,.513),(.703,0),(1,0)],field)
                bwt(b,.5,.256,.328,.412,blue)
                kingfisher(b,.495,.789,.785,.319)
            elif y<2019:
                b.clear(dark)
                kingfisher(b,.479,.478,.797,.759)
            else:
                b.clear(PAPER)
                bwt(b,.5,.538,.793,.843,blue)
        elif y==2017:
            b.clear(dark)
            b.word('JOHNNIE' if part=='flap' else 'WALKER',.501,.429,.827,.589,'serif',PAPER,stretch=True)
        elif y==2018:
            b.clear(PAPER)
            bwt(b,.5,.923 if part=='flap' else .021,.793,1.479,blue)
        else:
            b.clear(blue)
            sportpesa(b,.5,.895 if part=='flap' else .041,.879,1.187)
    else:
        return False
    return True


def diagonal(b, d):
    """RP20. A single sloping white cartouche between axle and intake.

    The asymmetric drop sits by the top of the fin on the right. On the left
    it is at the bottom of the sidepod. The word is upright in both views.
    """
    field,blue,magenta,dark=d.art['colors']
    b.clear(field)
    b.path([(.071,.109),(.174,.132),(.418,.439),(.216,.948),(-.012,.906)],'#DB7FAA')
    b.path([(.23,.331),(.323,.451),(.062,.604),(.099,.466)],'#BBBDC9')
    b.path([(.201,.647),(.421,.648),(.344,.721),(.487,.986),(.108,1)],'#D9799F')
    b.path([(.356,.773),(.721,.014),(.056,.017)],field)
    b.path([(.826,.794),(1.05,.616),(.926,.48),(.721,.63)],'#D75B9A')
    b.path([(.159,.512),(.281,.525),(.604,1.052),(.453,1.052)],magenta)
    b.path([(.162,.314),(.312,-.04),(.392,-.04),(.916,1.033),(.514,1.046)],PAPER)
    b.path([(.896,.507),(.728,.71),(.859,.917),(.976,.901)],field)
    b.path([(.636,.19),(.783,.208),(.728,.317),(.674,.302)],'#C8588A')
    b.word('BOMBARDIER',.719,.081,.099,.034,'bold',dark,stretch=True)
    b.word(d.number,.206,.348,.077,.182,'narrow','#BD155F',PAPER,outline=8,stretch=True)
    b.word('Acronis',.276,.681,.094,.041,'regular',dark)
    b.word('UNIVA',.408,.893,.092,.032,'regular',dark)
    b.oval(.68,.35,.027,.051,PAPER)
    b.word('E',.68,.35,.032,.066,'bold',magenta)
    # Rotate the drop silhouette in true side-elevation units.
    u,v=(.742,.757) if b.left else (.343,.256)
    shape=arc((-.35,-.544),(.21,-.439),(.493,-.151),(.462,.132))
    shape+=arc((.462,.132),(.386,.623),(-.35,.613),(-.437,.121))
    def mark(points,scale,tone):
        pts=[]
        for x,y in points:
            a=.857*x-.515*y
            z=.515*x+.857*y
            pts.append((u+(-1 if b.left else 1)*a*scale/b.aspect,v+z*scale))
        b.path(pts,tone)
    mark(shape,.405,PAPER)
    mark(shape,.368,blue)
    mark(shape,.241,PAPER)
    mark([(-.168,-.441),(.031,-.316),(.043,.082),(-.098,.114),(-.162,.014)],.334,blue)
    x,y=(.49,.435) if b.left else (.604,.597)
    bwt(b,x,y,.451,.325,blue,PAPER,angle=-29)
    b.word('BEST WATER TECHNOLOGY',.449 if b.left else .493,.61 if b.left else .659,.386,.044,
           'regular','#083B71',angle=-29,stretch=True)


def rp20(b, part, d, c):
    field,blue,magenta,dark=d.art['colors']
    if part in ('fin','cover','pod','deck'):
        from paint.modern.projection import flank
        flank(b,part,d,diagonal)
    elif part=='cockpit':
        b.clear(PAPER)
        b.path([(0,.34),(.247,.418),(.296,.376),(.418,.212),(1,.307),(1,1),(0,1)],field)
        claro(b,.273,.447,.177,.167,'#A62653')
        bwt(b,.781,.217,.117,.077,blue)
    elif part=='tub':
        b.clear(field)
        b.path(arc((0,.318),(.206,.146),(.245,.264),(.499,.612))+[(.334,.187),(.13,.221)],magenta)
        b.path([(0,.719),(.102,.725),(.277,.606),(1,.671),(1,1),(0,1)],dark)
        b.word('Claro',.187,.449,.11,.087,'regular',PAPER,stretch=True)
    elif part=='sill':
        b.clear(dark)
        if not d.form.get('vaneGraphic'):
            b.path([(0,.014),(.298,.051),(.303,.901),(.013,.93)],PAPER)
            jcb(b,.157,.316,.231,.111)
    elif part=='nose':
        b.clear(field)
        b.word('BOMBARDIER',.5,.063,.583,.027,'bold',dark,stretch=True)
        claro(b,.5,.136,.577,.061,'#A22657')
        b.word(d.number,.5,.349,.625,.112,'narrow','#BD155F',PAPER,outline=7,stretch=True)
        panel_seams(b,(.179,.413))
        drop(b,.5,.551,.438,.067,blue)
        bwt(b,.5,.624,.718,.045,blue)
        jcb(b,.5,.687,.512,.03,False)
        b.word('telcel',.5,.738,.501,.027,'fast',dark,stretch=True)
        supplier(b,.5,.786,.641,.03,dark)
        b.rect(.353,.826,.647,.871,dark)
        b.word('K',.5,.844,.238,.027,'italic',field)
        for k,ink in enumerate((dark,PAPER,blue,field,dark)):
            r=.246-.044*k
            b.oval(.5,.947,r,r*.154,ink)
    elif part=='frontEnd':
        b.clear(PAPER)
        b.rect(0,.847,1,.96,magenta)
        bwt(b,.432,.47,.721,.411,blue)
    elif part in ('frontWing','frontFlap'):
        if part=='frontWing':
            b.clear(field)
            b.path([(0,0),(.86,0),(.791,.585),(.064,.531)],PAPER)
        else:
            b.clear(PAPER)
            bwt(b,.466,.498,.771,.928,blue)
    elif part=='rearEnd':
        b.clear('#ACB4C0')
        b.path([(0,0),(.61,0),(.19,.109),(.112,.301)],magenta)
        jcb(b,.446,.238,.491,.161)
        b.word('infinitum',.551,.548,.469,.071,'bold',dark,stretch=True)
    elif part in ('flap','flapRear','rearWing'):
        b.clear(PAPER)
        if part=='flapRear':
            bwt(b,.5,.536,.789,.837,blue)
        else:
            bwt(b,.5,.917 if part=='flap' else .025,.771,1.482,blue)
    else:
        return False
    return True
