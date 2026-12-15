"""Hand-sketched charging animal and the red, blue and silver cars from Faenza."""
from livery import pin
from paint.modern.charging import bull, pair, red_type, splitfront
from paint.modern.dorsal import Fin, body_field
from paint.modern.marks import CARBON, PAPER, arc, icon, panel_seams, row, supplier, wash


def torero(b, x, y, w, h):
    """Lowered head, white horns, sharply drawn muscles and crimson haunches."""
    ruby,scarlet,cherry='#9C071D','#F1242C','#C91724'
    graphite,shadow,light='#201630','#421B36','#FEB9AF'
    def trace(a,b,c,d):
        return arc(a,b,c,d,15)
    def draw(body, paint, outline=PAPER, width=.014):
        pts=[(x+w*(u-.5),y+h*(v-.5)) for u,v in body]
        if outline:
            pin(b,pts+pts[:1],outline,h*width)
        b.path(pts,paint)
    def stroke(points, ink=PAPER, width=.011):
        pin(b,[(x+w*(u-.5),y+h*(v-.5)) for u,v in points],ink,width*h)
    # Trailing leg partly raised, upper haunches turning into the barrel.
    draw([(.021,.784),(.10,.618),(.18,.509),(.296,.513),(.34,.693),(.238,.712),
          (.163,.77),(.049,.856),(.005,.852)],ruby)
    draw(trace((.573,.178),(.431,.273),(.403,.211),(.319,.273))+
         trace((.319,.273),(.181,.285),(.174,.43),(.117,.477))+
         [(.071,.451),(.006,.423),(.085,.498),(.189,.529),(.212,.679),(.285,.714),
          (.353,.623),(.463,.656),(.531,.77)],cherry)
    draw([(.014,.921),(.102,.889),(.204,.777),(.274,.513),(.363,.52),(.335,.702),
          (.234,.802),(.187,.908),(.075,.941),(.048,.986),(.002,.976)],scarlet)
    draw([(.43,.384),(.413,.796),(.518,.873),(.603,.914),(.604,.803),
          (.537,.621),(.489,.527)],ruby)
    # Far foreleg tucked in below the chest.
    draw([(.574,.551),(.541,.717),(.583,.894),(.736,.982),(.815,.91),(.771,.829),
          (.693,.848),(.683,.629)],ruby)
    draw([(.787,.858),(.741,.889),(.786,.967),(.84,.888)],graphite,light)
    # Shoulder blade and neck. Sharp creases remain legible as the fin tapers.
    contour=trace((.356,.329),(.419,.186),(.522,.136),(.621,.065))
    contour+=trace((.621,.065),(.786,-.052),(.873,.271),(.843,.536))
    contour+=trace((.843,.536),(.829,.667),(.697,.737),(.637,.631))
    contour+=trace((.637,.631),(.559,.594),(.646,.961),(.554,.933))
    contour+=trace((.554,.933),(.463,.952),(.357,.603),(.356,.329))
    draw(contour,cherry)
    draw([(.547,.314),(.592,.418),(.582,.537),(.627,.634),(.516,.767),(.571,.861),
          (.603,.667),(.697,.584),(.594,.189)],ruby,None)
    draw([(.452,.269),(.513,.389),(.473,.737),(.422,.539),(.408,.312)],scarlet,None)
    # Neck folds in graduated tints.
    for i,ink in enumerate((PAPER,light,'#FDD3C9',PAPER,light)):
        off=.056*i
        path=trace((.426+.016*i,.221+off),(.587,.076+off),(.711,-.017+off),(.822,.372+off))
        stroke(path,shadow,.014)
        stroke([(u+.008,v+.007) for u,v in path],ink,.007)
    for path in (
            trace((.356,.321),(.29,.352),(.309,.558),(.268,.604)),
            trace((.272,.355),(.233,.28),(.188,.476),(.125,.486)),
            trace((.156,.747),(.09,.819),(.079,.857),(.068,.851)),
            trace((.318,.512),(.321,.829),(.227,.748),(.202,.863)),
            trace((.418,.296),(.385,.435),(.437,.649),(.485,.719)),
            trace((.391,.353),(.403,.599),(.421,.786),(.57,.907)),
            trace((.598,.172),(.657,.403),(.596,.587),(.531,.696)),
            trace((.583,.288),(.547,.357),(.621,.437),(.572,.613))):
        stroke(path,light,.012)
    # Face, lower lip and far horn.
    draw(trace((.826,.529),(.897,.658),(.934,.816),(.992,.856))+
         trace((.992,.856),(.922,.849),(.858,.761),(.801,.689)),PAPER,graphite,.019)
    face=trace((.651,.436),(.709,.263),(.836,.386),(.873,.568))
    face+=[(.924,.551),(.867,.609),(.85,.744),(.781,.79),(.754,.851),
           (.68,.822),(.659,.771),(.689,.684),(.637,.601)]
    draw(face,scarlet)
    draw([(.815,.672),(.847,.649),(.864,.684),(.802,.722),(.745,.771),(.773,.702)],graphite,None)
    draw([(.793,.677),(.82,.688),(.801,.706),(.779,.69)],PAPER,None)
    draw([(.689,.724),(.767,.756),(.821,.716),(.754,.807),(.679,.828),(.652,.811)],cherry)
    draw([(.668,.741),(.706,.758),(.71,.796),(.653,.788)],graphite,None)
    # Long near horn, small reflected line and raking foreleg.
    draw(trace((.85,.528),(.883,.547),(.896,.776),(.999,.781))+
         trace((.999,.781),(.92,.948),(.808,.689),(.809,.599)),PAPER,graphite,.024)
    stroke(trace((.821,.612),(.861,.788),(.939,.824),(.966,.798)),'#B3BAC2',.027)
    draw([(.471,.741),(.544,.849),(.613,.776),(.665,.847),(.759,.913),(.733,.972),
          (.604,.931),(.566,.964),(.522,.921)],ruby,graphite,.027)
    draw([(.522,.824),(.564,.78),(.578,.849),(.609,.834),(.574,.891),(.553,.899)],
         PAPER,None)
    stroke(trace((.525,.927),(.638,.921),(.664,.987),(.744,.935)),light,.013)


def nova(b, x, y, w, h):
    direction=-1 if b.left else 1
    cx=x-direction*.339*w
    icon(b,cx,y,w*.301,h,(((.453,0),(.928,.851),(.87,.982),(.02,.982),(.17,.695),
                            (.573,.703),(.306,.186)),),PAPER)
    b.oval(cx,y+.071*h,w*.068,h*.173,PAPER)
    b.word('NOVA',x+direction*.187*w,y-h*.224,w*.644,h*.478,'black',PAPER,stretch=True)
    b.word('Chemicals',x+direction*.182*w,y+h*.244,w*.64,h*.326,'regular',PAPER,stretch=True)


def cola(b, x, y, w, h, ink='#991B23'):
    direction=-1 if b.left else 1
    b.word('Simply',x-direction*.313*w,y+h*.153,w*.384,h*.604,'elegant',ink,stretch=True)
    b.word('COLA',x+direction*.188*w,y,w*.603,h,'serif',ink,stretch=True)


def str10_11(b, part, d, c):
    blue,red,gold,dark=d.art['colors']
    cola_year=d.year==2016
    blood='#E31921'
    if part=='pod':
        wash(b,[(0,'#2E346B'),(.21,blue),(.672,dark),(1,'#090913')])
        red_type(b,.673,.452,.416,.49 if cola_year else .417,blood,PAPER)
        b.word(d.number,.934,.208,.057,.137,'fast',blood,gold,outline=8,stretch=True)
        if not cola_year:
            b.word('RENAULT',.318,.509,.209,.119,'serif',PAPER,stretch=True)
        row(b,'FALCON|SPEED WEEK|SIEMENS' if not cola_year else 'FALCON|SPEED WEEK',.21,.458,.696,.051)
    elif part=='deck':
        wash(b,[(0,blue),(.574,'#2D3570'),(.82,'#333771'),(1,blue)])
        sweep=arc((.411,.903),(.573,.946),(.701,.817),(.812,.742))
        b.path(sweep+[(.907,.261),(.841,.219),(.77,.643),(.622,.797)],gold)
        b.path([(.826,.646),(.896,.326),(.954,.314),(.877,.758)],blood)
        b.path(arc((.489,.811),(.593,.781),(.634,.647),(.792,.626))+
               [(.739,.716),(.581,.812)],red)
    elif part in ('cover','fin'):
        if part=='fin':
            b=Fin(b,d)
        b.clear(blue)
        torero(b,.447,.586,.729,.785)
        b.oval(.841,.679,.033,.081,PAPER)
        b.oval(.841,.679,.029,.074,blue)
        b.word('E',.841,.672,.036,.087,'regular',PAPER)
    elif part=='cockpit':
        b.clear(blue)
        name='M. VERSTAPPEN' if cola_year else 'C. SAINZ'
        b.word(name,.184,.491,.222,.071,'bold',PAPER,stretch=True)
        b.word('SAPINDA',.744,.427,.155,.066,'regular',PAPER)
    elif part=='tub':
        b.clear(dark if not cola_year else blue)
        band=arc((0,.199),(.149,-.002),(.301,.062),(.389,.322))
        b.path(band+[(.418,.203),(.339,.006),(.224,.046),(.094,.069)],gold)
        pin(b,band,gold,.045)
        pin(b,arc((.082,.175),(.184,.088),(.284,.119),(.354,.315)),blood,.063)
        if not cola_year:
            nova(b,.204,.407,.196,.275)
        b.path([(.693,0),(.772,0),(.7,.282),(.618,.174)],blood)
        b.path([(.822,.055),(1,0),(1,.704),(.93,.512)],gold)
    elif part=='nose':
        wash(b,[(0,'#313D80'),(.381,'#1C2557'),(.79,blue)])
        pair(b,.5,.061,.544,.065,blood,gold)
        red_type(b,.5,.12,.581,.041,blood,PAPER)
        for s in (-1,1):
            b.path([(.5+.498*s,.088),(.5+.441*s,.343),(.5+.402*s,.428),(.5+.5*s,.461)],gold)
        b.word(d.number,.5,.313,.519,.071,'black',blood,gold,outline=6,stretch=True)
        panel_seams(b,(.398,.658))
        if cola_year:
            icon(b,.5,.514,.265,.033,(((0,.917),(.268,.076),(1,.02),(.863,.254),
                                        (.409,.297),(.341,.426),(.808,.426),(.743,.628),
                                        (.282,.653),(.246,.899)),),PAPER)
            b.word('EDIFICE',.5,.553,.581,.023,'fast',PAPER,stretch=True)
            b.word('CASIO',.5,.581,.313,.017,'black',PAPER,stretch=True)
            supplier(b,.5,.675,.702,.028)
        else:
            b.word('RENAULT',.5,.469,.724,.025,'serif',PAPER,stretch=True)
            supplier(b,.5,.538,.686,.028)
            nova(b,.5,.602,.672,.057)
            b.rect(.126,.674,.874,.717,blood)
            b.word('CEPSA',.5,.695,.691,.029,'fast',PAPER,stretch=True)
        b.path(arc((0,.798),(.247,.765),(.711,.765),(1,.798))+[(1,1),(0,1)],gold)
        for s in (-1,1):
            trace=[(.5+s*.499,.741),(.5+s*.427,.772),(.5+s*.456,.791),
                   (.5+s*.292,.847),(.5+s*.35,.876),(.5+s*.485,.897)]
            b.path(trace,blood)
            pin(b,trace,PAPER,.0032)
        b.oval(.5,.949,.117,.008,blue)
        b.word('Toro Rosso',.5,.947,.137,.007,'bold',PAPER)
    elif part=='frontEnd':
        b.clear(dark)
        b.word('SAPINDA',.451,.449,.754,.251,'bold',PAPER,stretch=True)
    elif part in ('frontWing','frontFlap'):
        splitfront(b,part,dark if cola_year else blue,blood)
    elif part=='rearEnd':
        if cola_year:
            wash(b,[(0,'#40528F'),(.343,blue),(.907,dark)])
            b.path([(0,.323),(1,.186),(1,.479),(.139,.531),(.006,.492)],PAPER)
            b.path([(0,.484),(.568,.516),(1,.479),(.67,.89),(.082,.843)],'#B91026')
            red_type(b,.521,.169,.437,.056,PAPER)
            pair(b,.841,.139,.214,.041,PAPER,gold)
            cola(b,.46,.374,.741,.121)
            b.oval(.515,.637,.185,.108,PAPER)
            b.oval(.515,.637,.173,.1,'#A50D1E')
            pin(b,[(.352,.602),(.675,.611)],PAPER,.006)
            b.word('COLA',.515,.657,.267,.047,'serif',PAPER)
            pin(b,[(.394,.704),(.63,.711)],PAPER,.006)
        else:
            b.clear(blood)
            b.word('CEPSA',.471,.283,.771,.152,'fast',PAPER,stretch=True)
            b.path([(0,.713),(.483,.825),(.972,.721),(1,1),(0,1)],dark)
    elif part in ('flap','flapRear','rearWing'):
        if cola_year:
            b.clear(blue if part!='flapRear' else PAPER)
            if part=='flap':
                pair(b,.5,.49,.561,.918,blood,gold)
            elif part=='flapRear':
                cola(b,.5,.419,.803,.637)
            else:
                red_type(b,.5,.502,.719,.693,blood,PAPER)
        else:
            b.clear(blood)
            b.word('CEPSA',.498,.419 if part=='flapRear' else .502,.814,.597,'fast',PAPER,stretch=True)
    else:
        return False
    return True


def edifice(b, x, y, w, h, metal):
    icon(b,x,y-h*.28,w*.412,h*.388,(
        ((.121,.326),(.505,.059),(.984,.009),(.856,.281),(.617,.294),(.429,.407),(.809,.402),
         (.715,.612),(.339,.624),(.253,.768),(.712,.794),(.621,.944),(.137,.948),(.016,.885)),
    ),metal)
    b.word('EDIFICE',x,y+h*.109,w,h*.298,'fast',metal,stretch=True)
    b.word('CASIO',x,y+h*.424,w*.708,h*.203,'bold',metal,stretch=True)


def cola_plate(b, red, blue, silver, dark, y):
    if y==2017:
        b.clear(red)
        b.path([(0,0),(.137,.018),(.09,.478),(-.016,.587)],dark)
        cola(b,.49,.282,.754,.123,PAPER)
        b.word('by Red Bull',.533,.412,.523,.067,'bold',PAPER,stretch=True)
    else:
        wash(b,[(0,blue),(.216,dark),(.851,blue)])
        b.path([(.063,.368),(.829,.083),(.976,.106),(.139,.505)],silver)
        b.path([(.103,.499),(.985,.104),(.848,.52),(.231,.608)],red)
        b.word('COLA',.486,.289,.427,.093,'serif','#BE1730',angle=21,stretch=True)
        b.word('ORGANICS',.522,.401,.369,.047,'regular',silver,angle=21,stretch=True)
        b.word('by Red Bull',.555,.456,.279,.043,'bold',silver,angle=21,stretch=True)


def chrome(b, part, d, c):
    """STR12 – STR14. Silver, one charging animal per flank and the red shoulder."""
    blue,silver,red,dark=d.art['colors']
    y=d.year
    if part in ('fin','cover'):
        b,p=body_field(b,part,d,blue)
        x,z,t=p.x,p.y,p.transition
        p.airbrush('#1C2372',t(.113,.615,z))
        p.airbrush(dark,t(.618,1.023,z))
        p.airbrush('#112064',t(.48,.059,x))
        p.finish()
        bull(b,.568,.431,.702 if y==2017 else .647,.806,silver,'#182265',.343)
        if y==2017:
            b.path([(.242,1.183),(.759,.907),(1,.874),(1,1.156),(.633,1.236)],red)
        else:
            b.path([(.271,1.183),(.31,.961),(.726,.956),(1,.916),(1,1.083),(.633,1.226)],red)
            b.word('HONDA',.507,1.088,.312,.109,'serif',PAPER,angle=2,stretch=True)
        if y<2019:
            b.word('Acronis',.154,1.186,.177,.097,'regular',silver,stretch=True)
        if y==2017:
            b.word('SAI',-.117,.379,.11,.143,'black',red,stretch=True)
        else:
            b.word(d.number,.161,.591,.128,.294,'fast',red,stretch=True)
        pin(b,arc((.679,.734),(.768,.894),(.806,.786),(.879,.708)),silver,.022)
    elif part=='deck':
        wash(b,[(.022,'#152171'),(.314,blue),(.737,'#344FC7'),(.956,blue)])
        top=arc((.339,.361),(.516,.393),(.695,.447),(.973,.418))
        bottom=arc((.982,.815),(.81,.825),(.59,.804),(.382,.771))
        if y==2017:
            bottom=arc((.991,.849),(.691,.822),(.516,.738),(.336,.361))
        b.path(top+[(1.031,.312),(1.028,.815)]+bottom,red)
        if y==2018:
            b.word('HYBRID',.51,.683,.109,.053,'fast',PAPER,stretch=True)
    elif part=='pod':
        wash(b,[(0,blue),(.307,'#1D2D8F'),(.703,dark),(.914,CARBON)])
        red_type(b,.648,.534,.553,.546,silver,angle=3)
    elif part=='cockpit':
        wash(b,[(0,blue),(.841,dark)])
        if y==2019:
            b.word('myWorld',.279,.35,.256,.108,'regular',PAPER,stretch=True)
        elif y==2017:
            b.word('C. SAINZ',.286,.333,.146,.069,'bold',PAPER)
        else:
            b.word('GASLY',.283,.328,.142,.066,'bold',PAPER)
    elif part=='tub':
        wash(b,[(.071,blue),(.698,'#152079'),(.981,dark)])
        v=.569 if y==2017 else .237
        b.path(arc((-.011,v),(.227,v-.006),(.423,v-.043),(.646,v+.017))+
               [(.42,v+.193),(.232,v+.214),(0,v+.209)],red)
        bull(b,.784,.396,.214,.471,silver,'#202C7F',-.16)
        pin(b,[(.561,.11),(.699,.226),(.853,.411)],'#435EC9',.011)
    elif part=='sill':
        wash(b,[(0,blue),(.83,'#17265E')])
        if y==2017:
            from paint.modern.woking import estrella
            estrella(b,.184,.593,.233,.45)
            b.path([(.072,0),(.92,.01),(.952,.267),(.385,.336)],red)
        else:
            pin(b,arc((.212,.612),(.452,.497),(.488,.336),(.626,.262)),'#344CC1',.03)
    elif part=='nose':
        b.clear(blue)
        pair(b,.5,.077,.739,.073,silver,silver)
        red_type(b,.5,.148,.674,.042,silver)
        b.word(d.number,.5,.329,.683,.113,'fast',red,stretch=True)
        panel_seams(b,(.213,.456))
        edifice(b,.5,.522,.561,.073,silver)
        supplier(b,.5,.619,.571,.024,silver)
        edges=arc((0,.686),(.184,.668),(.838,.668),(1,.686))
        pin(b,edges,silver,.004)
        for side in (-1,1):
            b.path([(.5+.498*side,.681),(.5+.222*side,.677),(.5+.308*side,.709),
                    (.5+.462*side,.794),(.5+.507*side,.772)],silver)
        if y>2017:
            from paint.modern.woking import old_honda
            old_honda(b,.5,.85,.427,.071)
        if y==2019:
            b.word('myWorld',.5,.776,.521,.02,'regular',PAPER)
        b.oval(.5,.947,.12,.011,dark)
        b.word('Toro Rosso',.5,.947,.182,.008,'bold',red)
    elif part=='frontEnd':
        b.clear(red)
        red_type(b,.468,.444,.818,.446,PAPER)
    elif part in ('frontWing','frontFlap'):
        wash(b,[(0,dark),(.312,blue),(.556,'#334DC8'),(.814,blue),(.947,dark)])
        if y==2019:
            b.word('Bull' if b.left else 'Red',.462,.061 if part=='frontWing' else .88,
                   .739,1.078 if part=='frontWing' else 1.222,'bold',silver,stretch=True)
        else:
            b.word('Bull' if b.left else 'Red',.478,.073 if part=='frontWing' else .643,
                   .803,1.49 if part=='frontWing' else 1.117,'bold',silver,stretch=True)
        b.path([(.908,.211),(.964,.011),(1,0),(1,1),(.932,1)],red)
    elif part=='rearEnd':
        cola_plate(b,red,blue,silver,dark,y)
    elif part in ('flap','flapRear','rearWing'):
        wash(b,[(0,dark),(.21,blue),(.497,'#374DCC'),(.878,blue),(1,dark)])
        if part=='flapRear':
            b.clear(dark)
            for s in (-1,1):
                bull(b,.5+s*.237,.49,-s*.468,.812,silver,dark)
        else:
            red_type(b,.5,.887 if part=='flap' else .061,.894,1.638,silver)
    else:
        return False
    return True
