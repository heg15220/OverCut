"""Body graphics based on the photographs in research/modern/2015.json."""
from livery import pin
from paint.modern.dorsal import Fin
from paint.modern.grove import martini
from paint.modern.hinwil import early as sauber_early
from paint.modern.faenza import str10_11
from paint.modern.charging import rb11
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
        'force-india': vjm08,
        'lotus-f1': e23,
        'marussia': mr03b,
        'mclaren': mp430,
        'mercedes': turbo,
        'red-bull': rb11,
        'toro-rosso': str10_11,
        'sauber': sauber_early,
        'williams': martini,
    }.get(d.team)
    return painter(b, part, d, c) if painter else False


def vjm08(b, part, d, c):
    painted=silver(b,part,d,c)
    if d.id=='2015-force-india-vjm08':
        # Montreal, June 2015 (dcc1506ju26 and dcd1504ju241). Bare carbon
        # wraps the tip below the F1 mark. The later twin ducts stay unchanged.
        if part=='nose':
            lip=arc((0,.909),(.232,1.005),(.768,1.005),(1,.909))
            b.path(lip+[(1,1),(0,1)],CARBON)
        elif part=='tub':
            # Match both side charts to the edge of the silver crown.
            cheek=arc((.909,0),(.906,.198),(.866,.395),(.844,1))
            b.path(cheek+[(1,1),(1,0)],CARBON)
    return painted


def pdvsa(b, x, y, w, h, red, stacked=False, outline=False):
    """Woven circular emblem, on red vinyl or in the white knock-out version."""
    direction=-1 if b.left else 1
    h1=h*.563 if stacked else h
    width=h1/b.aspect
    width=min(width,w*(.537 if stacked else .209))
    cx=x if stacked else x-direction*(w-width)/2
    cy=y-h*.182 if stacked else y
    if outline:
        b.oval(cx,cy,width*.562,h1*.549,red)
    b.oval(cx,cy,width*.502,h1*.487,PAPER)
    for s in (-1,1):
        for a,z in ((.312,.12),(.132,.376),(-.088,.391),(-.278,.121)):
            pin(b,[(cx+width*(a-q*z)*s,cy+h1*(a+q*z)) for q in (-.97,.97)],red,h1*.043)
    ty=y+h*.324 if stacked else y
    tx=x if stacked else x+direction*width*.566
    b.word('PDVSA',tx,ty,w if stacked else w-width*1.186,h*(.25 if stacked else .691),
           'black',PAPER,red if outline else None,outline=8,stretch=True)


def e23(b, part, d, c):
    black,gold,red,shade=d.art['colors']
    light='#F2DDA9'
    if part=='pod':
        b.clear(black)
        upper=arc((.031,.718),(.343,.765),(.784,.879),(.982,.591))
        lower=arc((.978,.661),(.779,.917),(.326,.784),(.031,.718))
        b.path(upper+lower,gold)
        b.word('EMC²',.668,.425,.356,.398,'serif',light,stretch=True)
        s=-1 if b.left else 1
        b.word('®',.668+s*.182,.569,.024,.048,'regular',light)
        row(b,'ELYSIUM|EMC²|Office 365',.44,.893,.883,.063,light)
        b.path([(.854,.167),(.918,.159),(.918,.246),(.865,.256)],gold)
        b.word(d.number,.889,.212,.031,.067,'fast',black)
    elif part=='deck':
        b.clear(black)
        for k,th in ((.45,.071),(.528,.027)):
            b.path([(.442,k),(.995,k),(.993,k+th),(.629,k+th*.31)],light)
        b.path([(0,.133),(.302,.034),(.117,.165),(.008,.272)],gold)
        b.path([(0,.113),(.011,.013),(.372,.021)],light)
        pin(b,arc((0,.313),(.209,.249),(.331,.14),(.474,.149)),shade,.017)
        b.word('powered by',.129,.351,.122,.041,'regular',PAPER)
        b.word('Mercedes-Benz',.116,.413,.15,.058,'serif',PAPER,stretch=True)
    elif part in ('cover','fin'):
        if part=='fin':
            b=Fin(b,d)
        b.clear(black)
        b.path([(.528,.028),(.721,0),(1,0),(1,.192)],light)
        pin(b,[(.617,.034),(.941,.087)],black,.016)
        # Reversed E and N of the geometric GENII inscription.
        x,y,w,h=.658,.596,.417,.311
        s=-1 if b.left else 1
        b.word('G',x-s*.372*w,y,w*.253,h,'fast',light,stretch=True)
        icon(b,x,y,w,h,(
            ((.261,.016),(.481,.016),(.457,.983),(.238,.983),(.245,.799),(.397,.799),
             (.403,.582),(.278,.582),(.284,.418),(.408,.418),(.418,.189),(.258,.189)),
            ((.508,.01),(.562,.01),(.554,.645),(.699,.01),(.769,.01),(.74,.993),
             (.687,.993),(.697,.354),(.553,.993),(.482,.993)),
            ((.812,.01),(.869,.01),(.847,.989),(.791,.989)),
            ((.932,.01),(.989,.01),(.962,.989),(.906,.989)),
        ),light)
        b.path([(0,.795),(.198,.898),(.273,.997),(.074,.978)],gold)
        pin(b,[(0,.825),(.304,.985)],black,.012)
        pdvsa(b,.365,.873,.226,.139,red,outline=True)
    elif part=='cockpit':
        b.clear(black)
        b.word('altran',.186,.331,.197,.193,'round',light,stretch=True)
        b.word('LOTUS F1 TEAM',.191,.489,.199,.055,'bold',light,stretch=True)
        b.path([(.993,.033),(.841,.034),(.739,.136),(.934,.081)],gold)
    elif part=='tub':
        b.clear(black)
        for i,width in ((.273,.04),(.332,.018)):
            b.path([(i,0),(i+width,0),(i+width+.113,.756),(i+.113,.794)],light)
        b.word('Microsoft',.143,.245,.224,.128,'regular',light,stretch=True)
        b.word('Dynamics',.143,.429,.227,.128,'regular',light,stretch=True)
        b.word('RICHARD MILLE',.794,.331,.174,.144,'bold',light)
    elif part=='nose':
        b.clear(black)
        for s in (-1,1):
            b.path([(.5+.5*s,.012),(.5+.459*s,.024),(.5+.46*s,.684),
                    (.5+.319*s,.938),(.5+.226*s,.976),(.5, .978),(.5,1),(.5+.5*s,1)],light)
            pin(b,[(.5+.434*s,.034),(.5+.451*s,.581)],gold,.003)
        for x in (.287,.5,.713):
            icon(b,x,.072,.118,.023,(((.5,0),(.62,.351),(.974,.371),(.721,.618),(.815,.971),
                                      (.5,.744),(.179,.971),(.271,.618),(.012,.371),(.379,.351)),),gold)
        b.word('LOTUS',.5,.248,1.486,.088,'serif',light,angle=-90,stretch=True)
        b.word(d.number,.5,.467,.436,.079,'fast',light,stretch=True)
        b.word('altran',.5,.56,.667,.039,'regular',light,stretch=True)
        supplier(b,.5,.625,.624,.029,light)
        pdvsa(b,.5,.741,.741,.118,red,stacked=True,outline=True)
        b.oval(.5,.91,.222,.046,light)
        b.oval(.5,.91,.207,.043,black)
        pin(b,[(.321,.918),(.5,.883),(.678,.918),(.5,.949),(.321,.918)],gold,.0015)
        b.word('LOTUS',.5,.917,.303,.016,'serif',light,stretch=True)
        panel_seams(b,(.395,.856))
    elif part=='frontEnd':
        b.clear(shade)
        b.oval(.159,.452,.091,.182,gold)
        b.word('Y',.158,.455,.101,.207,'bold',black)
        b.word('YOTAPHONE',.566,.46,.59,.167,'bold',light,stretch=True)
    elif part=='frontWing':
        b.clear(shade)
    elif part=='frontFlap':
        b.clear(red)
        pdvsa(b,.521,.475,.729,.804,red)
    elif part=='rearEnd':
        b.clear(black)
        b.rect(0,.176,1,.411,red)
        pin(b,[(0,.129),(1,.172)],gold,.012)
        pin(b,[(0,.465),(1,.417)],gold,.013)
        pdvsa(b,.467,.284,.803,.184,red)
        b.rect(.105,.495,.607,.799,gold)
        b.rect(.123,.507,.589,.641,black)
        b.word('S A X O',.356,.574,.392,.088,'serif',light,stretch=True)
        b.word('B A N K',.357,.715,.398,.076,'regular',black,stretch=True)
    elif part=='rearWing':
        b.clear(black)
        pin(b,[(0,.936),(1,.936)],gold,.017)
    elif part=='flap':
        b.clear(red)
        pdvsa(b,.497,.451,.871,.854,red)
    elif part=='flapRear':
        b.clear(red)
        b.word('Venezuela',.495,.418,.914,.631,'elegant',PAPER,stretch=True)
    else:
        return False
    return True


def maison(b, x, y, w, h, ink):
    """Continuous loop of the accommodation partner, scaled to the panel."""
    half=arc((0,.93),(.382,.515),(-.14,.28),(-.117,.615),15)
    half+=arc((-.117,.615),(-.067,.926),(.609,1.199),(.458,.746),17)
    half+=arc((.458,.746),(.257,.375),(.177,.037),(0,.037),17)
    for s in (-1,1):
        pin(b,[(x+s*w*u,y+h*(v-.5)) for u,v in half],ink,h*.046)


def mr03b(b, part, d, c):
    orange,white,blue,dark=d.art['colors']
    if part=='pod':
        wash(b,[(0,'#1B449C'),(.357,blue),(.937,'#102269')])
        edge=arc((0,.421),(.378,.348),(.599,.012),(.976,.012))
        b.path(edge+[(1,0),(0,0)],orange)
        pin(b,edge,white,.049)
        left=.666
        s=-1 if b.left else 1
        b.word('FLE',left-s*.137,.458,.185,.369,'narrow',white,stretch=True)
        b.word('-BO',left+s*.086,.458,.16,.369,'narrow',white,stretch=True)
        for t in (-.011,.209):
            b.word('X',left+s*t,.512,.083,.486,'italic',orange,stretch=True)
        row(b,'ManorF1Team.com|@ManorF1Team|ManorF1Team',.194,.778,.842,.034)
    elif part=='deck':
        b.clear(orange)
        b.path([(.936,.171),(.96,.43),(.978,.741),(.941,.96),(.881,1),(1,1),(1,0)],white)
        b.path([(0,1),(.141,.813),(.629,.933),(.876,.972),(.948,.931),(.964,1)],white)
    elif part=='cover':
        b.clear(orange)
        b.path([(0,0),(1,0),(1,.033),(.633,.076),(.267,.409),(.023,.663)],white)
        s=-1 if b.left else 1
        maison(b,.57-s*.171,.586,.133,.375,white)
        b.word('airbnb',.57+s*.078,.583,.309,.224,'round',white,stretch=True)
        b.word('#JB17',.861,.201,.111,.091,'bold',white,stretch=True)
        b.oval(.856,.726,.031,.087,white)
        b.oval(.856,.726,.027,.077,orange)
        b.word('E',.856,.727,.033,.107,'regular',white,stretch=True)
    elif part=='fin':
        b.clear(white)
        pin(b,[(0,.872),(.369,.543),(.812,.301),(1,.302)],'#DFDFE0',.017)
    elif part=='cockpit':
        b.clear(orange)
        b.path([(.724,1),(.852,.579),(.963,.137),(1,.116),(1,1)],white)
    elif part=='tub':
        b.clear(white)
        seam=arc((.654,.863),(.743,.559),(.806,.337),(.861,0))
        b.path(seam+[(1,0),(1,1),(.654,1)],orange)
        b.path([(0,.701),(.324,.771),(.577,.746),(1,.863),(1,1),(0,1)],dark)
    elif part=='nose':
        b.clear(white)
        crown=arc((.059,.118),(.133,.292),(.868,.292),(.941,.118))
        b.path([(0,0)]+crown+[(1,0)],orange)
        b.oval(.286,.111,.042,.008,white)
        b.oval(.481,.123,.048,.009,white)
        b.oval(.481,.123,.041,.007,orange)
        b.word('N',.481,.124,.063,.01,'bold',white)
        b.path([(.687,.122),(.635,.141),(.741,.141)],'#FFBF37')
        b.word(d.number,.5,.424,.559,.086,'bold',orange,stretch=True)
        panel_seams(b,(.327,.508))
        maison(b,.5,.588,.389,.072,orange)
        b.word('airbnb',.5,.648,.63,.03,'round',orange,stretch=True)
        supplier(b,.5,.694,.675,.029,dark)
        low=arc((0,.751),(.181,.816),(.773,.816),(1,.751))
        b.path(low+[(1,1),(0,1)],orange)
        b.word('MANOR',.5,.916,.319,.013,'fast',white,stretch=True)
        arc_end=arc((0,.908),(.157,.949),(.854,.949),(1,.908))
        b.path(arc_end+[(1,1),(0,1)],CARBON)
    elif part=='frontEnd':
        b.clear('#F6381D')
        b.path([(0,.941),(1,.918),(1,1),(0,1)],dark)
    elif part=='rearEnd':
        # Suzuka and Abu Dhabi: only the outer chart is painted. The inner
        # face samples the plain rearEnd swatch when the atlas is packed.
        c['rearEnd']=dark
        b.clear(orange)
        b.rect(0,0,1,.311,blue)
        b.rect(0,.302,1,.35,white)
        b.path([(0,.164),(.243,.147),(.311,0),(0,0)],dark)
        pin(b,arc((.969,.39),(.923,.402),(.884,.521),(.906,.698)),dark,.024)
        b.path([(0,.895),(.491,.966),(1,.97),(1,1),(0,1)],dark)
    elif part in ('frontWing','frontFlap','flap','flapRear','rearWing'):
        b.clear(dark)
    else:
        return False
    return True


def mp430(b, part, d, c):
    graphite,silver,red,carbon=d.art['colors']
    vermilion='#FF2326'
    if part=='pod':
        wash(b,[(0,'#262832'),(.367,graphite),(.751,'#101117'),(1,carbon)])
        for k in range(10):
            x=.242+.063*k
            b.oval(x,.79-.013*(k-6)**2,.0014,.004,'#7B7B7D')
    elif part=='deck':
        b.clear(graphite)
        seam=arc((0,.241),(.377,.262),(.72,.198),(.996,.101))
        b.path(seam+[(1,0),(0,0)],silver)
        pin(b,seam,vermilion,.015)
        # Red crescent on the top surface of each radiator housing.
        a=arc((.659,.926),(.858,.834),(.943,.539),(.714,.367))
        z=arc((.714,.367),(.816,.547),(.828,.737),(.659,.926))
        b.path(a+z,red)
        pin(b,a,vermilion,.014)
    elif part=='cover':
        wash(b,[(0,'#9BA3B0'),(.46,silver),(.9,'#A7AEB7'),(1,silver)])
        b.word('HONDA',.402,.794,.369,.136,'serif',carbon,stretch=True)
        s=-1 if b.left else 1
        b.word('Mobil',.656-s*.044,.584,.232,.17,'bold',carbon,stretch=True)
        cx=.656+s*.125
        b.rect(cx-.037,.494,cx+.037,.673,carbon)
        b.word('1',cx,.584,.026,.146,'bold',silver,stretch=True)
        b.oval(.834,.767,.062,.105,carbon)
        b.oval(.834,.767,.055,.086,silver)
        b.word('Esso',.834,.759,.093,.091,'fast',carbon,stretch=True)
        for k in range(4):
            u=.778+.039*k
            pin(b,[(u,.294),(u,.149),(u+.037,.149),(u+.037,.264)],graphite,.004)
        b.word('KPMG',.844,.259,.135,.082,'fast',carbon,stretch=True)
        b.oval(.864,.481,.027,.077,vermilion)
        b.oval(.864,.481,.023,.067,silver)
        b.word('E',.864,.48,.032,.091,'regular',red,stretch=True)
    elif part=='fin':
        b.clear(silver)
    elif part=='cockpit':
        b.clear(silver)
        b.word('BUTTON',.153,.304,.154,.086,'bold',carbon,stretch=True)
        b.path([(0,.894),(.551,.704),(1,.782),(1,1),(0,1)],graphite)
        pin(b,[(0,.89),(.554,.702),(1,.778)],vermilion,.044)
    elif part=='tub':
        b.clear(graphite)
        b.path([(0,0),(1,0),(1,.062),(.819,.032),(.713,.038),(.236,.043),(0,.169)],vermilion)
        b.path([(0,.867),(.292,.892),(.503,.74),(.817,.833),(1,.671),(1,1),(0,1)],carbon)
    elif part=='nose':
        # The uninterrupted red U turns around the lower tip. The black
        # inner keyline is deliberately clear of the Honda monogram.
        b.clear(graphite)
        for margin,finish,tint in ((.007,.987,vermilion),(.106,.951,carbon),(.132,.939,silver)):
            a=arc((margin,.773),(margin,.974),(.154+margin,finish),(.5,finish))
            z=arc((.5,finish),(.846-margin,finish),(1-margin,.974),(1-margin,.773))
            b.path([(margin,0)]+a+z+[(1-margin,0)],tint)
        panel_seams(b,(.287,.505))
        b.word(d.number,.5,.349,.546,.082,'fast',carbon,stretch=True)
        supplier(b,.5,.557,.641,.026,carbon)
        b.path([(.214,.596),(.785,.596),(.518,.659),(.214,.659)],carbon)
        b.word('SAP',.422,.623,.356,.038,'bold',silver,stretch=True)
        b.word('Mobil',.5,.736,.562,.046,'bold',carbon,stretch=True)
        b.rect(.391,.766,.609,.805,carbon)
        b.word('1',.5,.785,.069,.032,'bold',silver,stretch=True)
        pin(b,[(.259,.837),(.741,.837),(.71,.902),(.622,.908),
               (.371,.908),(.295,.902),(.259,.837)],carbon,.0031)
        icon(b,.5,.872,.346,.055,(((.013,0),(.173,0),(.298,.36),(.709,.36),(.815,.008),
                                   (.969,0),(.89,1),(.746,1),(.671,.628),(.32,.628),
                                   (.221,1),(.121,1)),),carbon)
        b.oval(.5,.963,.097,.005,'#7A1218')
    elif part=='frontEnd':
        b.clear(graphite)
        b.word('CNN',.701,.475,.484,.378,'round',PAPER,carbon,outline=2,stretch=True)
    elif part=='rearEnd':
        b.clear(carbon)
        b.word('Segafredo',.321,.361,.537,.111,'elegant',PAPER,stretch=True)
        b.word('ZANETTI',.325,.449,.208,.041,'bold',PAPER,stretch=True)
        b.word('Hilton',.283,.552,.263,.077,'serif',PAPER,stretch=True)
    elif part in ('frontWing','frontFlap','flap','flapRear','rearWing'):
        b.clear(carbon)
        pin(b,[(0,.968),(1,.968)],'#292A31',.013)
    else:
        return False
    return True
