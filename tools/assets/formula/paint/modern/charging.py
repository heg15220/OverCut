"""Hand-shaped charging-animal silhouettes and partner marks common to the racing families."""
from livery import contrast, pin
from paint.modern.marks import CARBON, PAPER, arc, icon


RED = '#DE0926'
YELLOW = '#FFCB15'


def bull(b, x, y, w, h, fill=RED, line=YELLOW, slope=.0):
    """Dynamic long jump. Positive width points towards the front axle."""
    def shape(poly):
        return [(x+w*(u-.5),y+h*(v-.5-slope*(u-.5))) for u,v in poly]
    def paint(poly):
        pts=shape(poly)
        if line:
            pin(b,pts+pts[:1],line,h*.057)
        b.path(pts,fill)
    def crease(poly):
        if line:
            b.path(shape(poly),line)
    # Whip tail turns back into a pointed tuft above the haunch.
    paint([(.357,.292),(.239,.305),(.147,.256),(.097,.168),(.086,.098),(.111,.069),
           (.164,.084),(.169,.117),(.197,.068),(.135,.013),(.069,.034),(.047,.095),
           (.066,.212),(.107,.279),(.296,.398)])
    # Far legs, visible just beyond the folded limbs.
    paint([(.388,.431),(.281,.452),(.192,.611),(.097,.697),(.044,.751),(.017,.865),
           (.072,.857),(.11,.79),(.268,.671),(.443,.594)])
    paint([(.563,.527),(.579,.722),(.528,.869),(.572,.938),(.631,.907),(.681,.77),
           (.731,.728),(.762,.492)])
    # Shoulder, back, barrel and forehead.
    upper=arc((.176,.494),(.212,.104),(.326,.232),(.477,.189),12)
    upper+=arc((.477,.189),(.581,.162),(.684,.033),(.769,.148),12)
    upper+=arc((.769,.148),(.834,.204),(.793,.434),(.907,.537),10)
    paint(upper+[(.977,.714),(.952,.807),(.821,.766),(.774,.72),(.734,.638),
                 (.697,.643),(.622,.602),(.542,.518),(.47,.512),(.309,.562),
                 (.202,.628),(.13,.695),(.059,.836),(.012,.832),(.016,.774),
                 (.067,.659),(.123,.592)])
    # Horn tips and the muzzle. Carve out one line below the cheek.
    paint([(.859,.602),(.933,.559),(.995,.419),(.994,.524),(.973,.627),(.913,.738)])
    paint([(.841,.618),(.901,.758),(.91,.816),(.952,.897),(.877,.882),(.808,.715)])
    crease([(.809,.473),(.877,.654),(.875,.719),(.813,.614)])
    crease([(.881,.592),(.892,.528),(.94,.541)])
    crease([(.936,.708),(.957,.736),(.953,.695)])
    # Shoulder tendon, knee, split hoof and the line of the hind leg.
    paint([(.699,.451),(.692,.632),(.623,.792),(.633,.872),(.66,.898),(.706,.871),
           (.731,.836),(.783,.902),(.714,.973),(.614,.949),(.576,.837),(.627,.599)])
    crease([(.7,.376),(.685,.516),(.63,.655),(.655,.624),(.716,.506)])
    crease([(.741,.263),(.783,.299),(.784,.41),(.773,.349)])
    crease([(.406,.351),(.379,.521),(.316,.611),(.352,.611),(.414,.509)])
    crease([(.156,.603),(.086,.722),(.122,.705),(.194,.591)])
    crease([(.504,.396),(.426,.399),(.338,.463),(.423,.425)])
    crease([(.015,.768),(.054,.791),(.067,.837),(.054,.864),(.042,.816)])
    crease([(.739,.863),(.704,.966),(.728,.947)])


def pair(b, x, y, w, h, color=RED, sun=YELLOW):
    b.oval(x,y,w*.253,h*.475,sun)
    if color == sun:
        b.oval(x,y,w*.219,h*.421,b.sample(x,y-h*.51))
    for s in (-1,1):
        bull(b,x+s*w*.25,y+.037*h,-s*w*.498,h*.586,color,None)


def red_type(b, x, y, w, h, ink=RED, outline=None, angle=0):
    b.word('Red Bull',x,y,w,h,'bold',ink,outline,angle=angle,outline=6,stretch=True)


def tudor(b, x, y, w, h, ink=RED, field=PAPER):
    icon(b,x,y,w,h,(
        ((.04,.04),(.24,.09),(.5,.018),(.76,.09),(.96,.04),(.946,.542),
         (.897,.674),(.749,.826),(.487,.982),(.23,.817),(.086,.639),(.044,.52)),
    ),ink)
    icon(b,x,y,w,h,(
        ((.195,.191),(.389,.191),(.389,.348),(.195,.348)),
        ((.598,.191),(.789,.191),(.789,.348),(.598,.348)),
        ((.188,.493),(.813,.493),(.746,.628),(.493,.801),(.253,.622)),
    ),field)


def cash(b, x, y, w, h, ink=CARBON, icon_ink='#01CE49',outboard=False):
    direction=-1 if b.left and not outboard else 1
    r=.101*w if outboard else min(h*.5/b.aspect,.114*w)
    u=x-direction*(w*.5-r)
    b.rect(u-r*.7,y-h*.51,u+r*.7,y+h*.51,icon_ink)
    b.rect(u-r,y-h*.37,u+r,y+h*.37,icon_ink)
    for dx in (-1,1):
        for dy in (-1,1):
            b.oval(u+r*dx*.69,y+h*dy*.358,r*.311,h*.153,icon_ink)
    b.word('$',u,y,r*1.061,h*.756,'fast',contrast(icon_ink) if icon_ink==ink else PAPER,stretch=True)
    b.word('Cash App',x+direction*1.19*r,y,w-2.55*r,h*.637,'bold',ink,stretch=True)


def ford(b, x, y, w, h, box='#0C2454'):
    b.oval(x,y,w*.5,h*.497,PAPER)
    b.oval(x,y,w*.477,h*.461,box)
    b.word('Ford',x,y,w*.737,h*.695,'elegant',PAPER,stretch=True)


def mobil(b, x, y, w, h, ink, one=False, reversed_out=False):
    """Use a separate red o on either side while the type always reads left to right."""
    direction=-1 if b.left else 1
    a=x-direction*w*.5
    for ch,u,v in (('M',.0,.243),('o',.261,.459),('b',.473,.665),
                   ('i',.681,.756),('l',.775,.828)):
        b.word(ch,a+direction*w*(u+v)/2,y+(.124*h if ch=='o' else 0),w*(v-u),h*(.704 if ch=='o' else 1),
               'bold',RED if ch=='o' and not reversed_out else ink,stretch=True)
    if one:
        centre=x+direction*w*.422
        if reversed_out:
            b.rect(centre-w*.079,y-h*.501,centre+w*.079,y+h*.501,ink)
            b.rect(centre-w*.069,y-h*.44,centre+w*.069,y+h*.44,'#D92438')
        b.word('1',centre,y,w*(.094 if reversed_out else .129),
               h*(.75 if reversed_out else 1.),'black',ink,stretch=True)


def infinity(b, x, y, w, h, field='#431B5C', lead=PAPER):
    """Truncated ellipse and the two bevelled faces of the central spike."""
    b.oval(x,y,w*.497,h*.489,lead)
    b.oval(x,y+h*.047,w*.476,h*.43,'#B9B2C7')
    b.oval(x,y-h*.017,w*.394,h*.378,field)
    b.path([(x,y-h*.303),(x-.244*w,y+.362*h),(x-.161*w,y+h*.482),(x,y-.071*h)],lead)
    b.path([(x,y-h*.303),(x+.245*w,y+.354*h),(x+.161*w,y+h*.482),(x,y-.071*h)],'#C6BECF')
    b.path([(x-.118*w,y+h*.539),(x,y-h*.109),(x+.12*w,y+h*.539)],field)


def total(b, x, y, w, h):
    b.word('TOTAL',x,y,w,h,'black',PAPER,stretch=True)


def rauch(b, x, y, w, h):
    b.oval(x,y,w*.495,h*.488,'#F13021')
    b.oval(x,y,w*.459,h*.406,'#FAC61D')
    s=-1 if b.left else 1
    b.oval(x-s*w*.292,y-h*.013,w*.072,h*.21,'#DD1E18')
    b.word('RAUCH',x+s*w*.078,y,.591*w,.414*h,'black','#243B18',stretch=True)


def splitfront(b, part, blue, red=RED):
    # The white-edged characters straddle the mainplane and the upper
    # elements. The upper and lower halves meet at .475 of a glyph.
    b.clear(blue)
    main=part=='frontWing'
    b.word('Bull' if b.left else 'Red',.562,.036 if main else .966,
           .784,1.539 if main else 1.362,'black',red,PAPER,outline=10,stretch=True)


def rb11(b, part, d, c):
    blue,purple,yellow,dark=d.art['colors']
    violet,red,navy='#9236A0','#E10920','#101434'
    if part=='pod':
        from paint.modern.marks import wash
        wash(b,[(0,purple),(.14,violet),(.375,'#55195E'),(.808,'#351743'),(1,dark)])
        limit=arc((.102,.879),(.32,.566),(.383,-.007),(.621,.004))
        b.path(limit+[(0,0),(0,1)],navy)
        pin(b,limit,'#C0B9D2',.009)
        infinity(b,.687,.337,.236,.395)
        b.word('I N F I N I T I',.675,.64,.376,.128,'regular',PAPER,stretch=True)
        b.word('Platform',.298,.408,.081,.037,'regular',PAPER)
        b.word('Computing',.298,.446,.09,.037,'regular',PAPER)
        b.word('at&t',.187,.407,.071,.061,'regular',PAPER)
        b.word('SIEMENS',.243,.617,.085,.043,'bold',PAPER)
        for k in range(5):
            pin(b,[(.219,.374+k*.014),(.244,.364+k*.014)],PAPER,.006)
        b.word(d.number,.926,.172,.051,.157,'fast',red,PAPER,outline=6,stretch=True)
    elif part=='deck':
        b.clear(blue)
        edge=arc((.304,1),(.446,.753),(.676,.838),(.958,.691))
        b.path(edge+[(1,.765),(1,1)],purple)
        pin(b,edge,'#C8B2CC',.009)
        b.word('exness',.81,.161,.174,.124,'regular',PAPER,stretch=True)
    elif part in ('cover','fin'):
        if part=='fin':
            from paint.modern.dorsal import Fin
            b=Fin(b,d)
        b.clear(blue)
        b.oval(.938,.177,.318,.579,yellow)
        b.path([(.922,0),(1,0),(1,.722),(.863,.704)],yellow)
        bull(b,.563,.454,.634,.539,red,PAPER,.309)
        b.word('RENAULT',.302,.839,.298,.128,'serif',PAPER,stretch=True)
        b.oval(.728,.845,.031,.083,PAPER)
        b.oval(.728,.845,.027,.077,blue)
        b.word('E',.728,.841,.026,.089,'regular',red)
    elif part=='cockpit':
        b.clear(blue)
        b.path([(.433,.04),(.995,.029),(1,.58),(.866,.541),(.749,.162)],purple)
        b.word('exness',.154,.426,.206,.137,'regular',PAPER,stretch=True)
        b.word('INFINITI',.728,.218,.153,.083,'regular',PAPER,stretch=True)
        b.word('Pepe Jeans',.866,.587,.171,.12,'elegant',PAPER,stretch=True)
    elif part=='sill':
        b.clear('#31123E')
        rauch(b,.476,.569,.781,.531)
    elif part=='tub':
        b.clear(navy)
        red_type(b,.159,.367,.284,.274,red,PAPER,angle=-7)
        b.path([(.786,.006),(1,0),(1,.579),(.877,.402)],yellow)
        bull(b,.821,.301,.214,.538,red,PAPER,-.099)
    elif part=='nose':
        from paint.modern.marks import panel_seams, supplier
        b.clear(blue)
        b.rect(0,0,1,.119,purple)
        infinity(b,.501,.038,.349,.052,purple)
        b.word('I N F I N I T I',.501,.09,.599,.022,'regular',PAPER,stretch=True)
        pair(b,.5,.167,.618,.074,red,yellow)
        red_type(b,.5,.229,.619,.038,red,PAPER)
        b.word('SINGHA',.5,.281,.472,.021,'serif',PAPER,stretch=True)
        b.oval(.5,.361,.304,.056,PAPER)
        b.oval(.5,.361,.294,.054,blue)
        b.word(d.number,.5,.362,.452,.067,'fast',red,PAPER,outline=6,stretch=True)
        b.rect(.153,.515,.847,.551,red)
        total(b,.5,.533,.606,.022)
        b.word('RENAULT',.5,.588,.662,.029,'bold',PAPER,stretch=True)
        supplier(b,.5,.631,.606,.027)
        b.word('CASIO',.5,.679,.514,.023,'black',PAPER,stretch=True)
        b.word('Pepe Jeans',.5,.717,.589,.025,'elegant',PAPER,stretch=True)
        b.path([(0,.737),(.5,.746),(1,.737),(1,1),(0,1)],yellow)
        for s in (-1,1):
            wing=[(.5+s*.498,.673),(.5+s*.396,.732),(.5+s*.257,.769),(.5+s*.372,.783),
                  (.5+s*.429,.826),(.5+s*.51,.855)]
            b.path(wing,red)
            pin(b,wing,PAPER,.004)
        infinity(b,.5,.902,.346,.043,yellow)
        b.path([(0,.99),(.311,.987),(.689,.987),(1,.99),(1,1),(0,1)],navy)
        panel_seams(b,(.298,.497))
    elif part=='frontEnd':
        b.clear(red)
        b.rect(0,0,1,.127,dark)
        b.rect(0,.881,1,1,dark)
        total(b,.479,.442,.845,.331)
    elif part in ('frontWing','frontFlap'):
        splitfront(b,part,blue,red)
    elif part=='rearEnd':
        b.clear(red)
        b.rect(0,0,1,.239,navy)
        b.rect(0,.132,1,.251,purple)
        s=-1 if b.left else 1
        b.word('I N F I N I T I',.471-s*.104,.191,.529,.054,'regular',PAPER,stretch=True)
        infinity(b,.475+s*.296,.197,.146,.069,purple)
        total(b,.471,.387,.789,.119)
    elif part=='rearWing':
        b.clear(blue)
        red_type(b,.5,.543,.804,.723,red,PAPER)
    elif part in ('flap','flapRear'):
        b.clear(navy if part=='flapRear' else purple)
        b.word('I N F I N I T I',.5,.411,.863,.487,'regular',PAPER,stretch=True)
    else:
        return False
    return True


def tag(b, x, y, w, h):
    """Two-tone watch shield with an inset border."""
    for size,ground,cap in ((1,PAPER,PAPER),(.893,'#CF1334','#156149')):
        icon(b,x,y,w*size,h*size,(((0,0),(1,0),(1,.739),(.5,.997),(.002,.734)),),ground)
        b.rect(x-w*size/2,y-h*size/2,x+w*size/2,y-.09*h,cap)
    b.word('TAG',x,y-h*.271,w*.739,h*.265,'bold',PAPER,stretch=True)
    b.word('HEUER',x,y+h*.096,w*.747,h*.269,'narrow',PAPER,stretch=True)


def att(b, x, y, w, h):
    s=-1 if b.left else 1
    cx=x-s*.32*w
    b.oval(cx,y,.128*w,.49*h,PAPER)
    for k in range(5):
        edge=arc((-.117,-.284+.141*k),(-.052,-.148+.141*k),(.081,-.387+.141*k),(.123,-.234+.141*k))
        pin(b,[(cx+s*w*u,y+h*v) for u,v in edge],CARBON,.078*h)
    b.word('AT&T',x+s*.152*w,y,w*.618,h*.726,'regular',PAPER,stretch=True)


def bybit(b, x, y, w, h):
    s=-1 if b.left else 1
    b.word('B Y B',x-s*.167*w,y,w*.641,h*.917,'bold',PAPER,stretch=True)
    b.rect(x+s*.203*w,y-h*.524,x+s*.257*w,y+h*.395,'#EDA81D')
    b.word('T',x+s*.404*w,y,w*.182,h*.917,'bold',PAPER,stretch=True)


def oracle(b, x, y, w, h, slope=0.):
    """Rounded O and C, curved shoulder of R and open chevron A."""
    s=-1 if b.left else 1
    start=x-s*w*.5
    def path(line,thickness=.162):
        pin(b,[(start+s*w*u,y+h*(v-.5)+s*slope*(u-.5)) for u,v in line],PAPER,h*thickness)
    def half(u,dx):
        return arc((u,.079),(u+dx,.079),(u+dx,.919),(u,.919),14)
    path(half(.055,-.065)+half(.14,.065)[::-1]+[(.055,.079)])
    path([(.213,.987),(.213,.081)]+arc((.303,.081),(.359,.08),(.359,.553),(.303,.553),12)+
         [(.264,.553),(.329,.953)])
    path([(.362,.993),(.437,.072),(.445,.072),(.517,.984)])
    path([(.414,.688),(.5,.688)])
    path([(.677,.077)]+half(.588,-.066)+[(.669,.919)])
    path([(.706,0),(.706,.808),(.712,.916),(.827,.916)])
    path([(.988,.077)]+half(.886,-.056)+[(.991,.919)])
    path([(.845,.493),(.981,.493)])


def verstappen(b, x, y, w, h, number, tint):
    if str(number)=='1':
        icon(b,x,y,w,h,(((.056,.226),(.473,.045),(.939,.045),(.943,.975),(.404,.975),
                         (.407,.342),(.057,.447)),),tint)
        return
    for side in (-1,1):
        icon(b,x+w*.25*side,y,w*.478,h,(
            ((0,.282),(0,.155),(.13,.04),(.862,.042),(.979,.173),(.98,.424),
             (.889,.49),(.981,.581),(.98,.837),(.857,.956),(.132,.956),(.01,.851),(.01,.702),
             (.256,.702),(.303,.761),(.681,.761),(.719,.712),(.719,.625),(.676,.585),
             (.379,.585),(.379,.392),(.683,.392),(.718,.351),(.718,.255),(.671,.221),
             (.301,.221),(.259,.282)),
            ((.143,.392),(.31,.392),(.31,.587),(.144,.587))),tint)


def red_nose(b, d, blue, red, yellow, dark):
    from paint.modern.marks import wings, supplier, panel_seams
    y=d.year
    b.clear(blue)
    pair(b,.5,.054,.691,.068,red,yellow)
    red_type(b,.5,.105,.579,.035,red)
    if y==2022:
        oracle(b,.5,.141,.763,.019)
    tag(b,.5,.164 if y==2020 else .212,.48,.064 if y==2020 else .081)
    panel_seams(b,(.271,.447))
    verstappen(b,.5,.351,.69 if y<2022 else .369,.109,d.number,red)
    if y==2017:
        b.word('Hisense',.5,.498,.601,.024,'fast',PAPER,stretch=True)
        supplier(b,.5,.562,.591,.025)
        b.word('citrix',.5,.625,.577,.027,'regular',PAPER,stretch=True)
        mobil(b,.5,.667,.528,.024,PAPER,True)
    elif y==2020:
        b.word('W66.COM',.5,.479,.577,.017,'regular',PAPER,stretch=True)
        b.word('citrix',.5,.518,.667,.031,'bold',PAPER,stretch=True)
        supplier(b,.5,.559,.574,.022)
        mobil(b,.5,.601,.618,.024,PAPER,True)
        b.word('H',.5,.653,.269,.037,'bold',PAPER,stretch=True)
        pin(b,[(.316,.627),(.684,.627),(.663,.677),(.337,.677),(.316,.627)],PAPER,.003)
    else:
        b.word('Cash App',.5,.468,.561,.018,'bold',PAPER,stretch=True)
        b.word('citrix',.5,.503,.601,.031,'regular',PAPER,stretch=True)
        b.word('Tezos',.5,.537,.542,.021,'bold',PAPER,stretch=True)
        b.path([(.208,.582),(.294,.551),(.392,.582),(.328,.582),(.297,.569),(.256,.582)],PAPER)
        b.word('ARCTIC',.554,.558,.338,.013,'bold',PAPER,stretch=True)
        b.word('WOLF',.554,.576,.314,.013,'bold',PAPER,stretch=True)
        supplier(b,.5,.606,.584,.019)
        b.word('infinitum',.5,.631,.593,.018,'regular',PAPER,stretch=True)
        mobil(b,.5,.667,.546,.021,PAPER,True)
    seam=arc((0,.761),(.258,.687),(.713,.687),(1,.761))
    b.path(seam+[(1,1),(0,1)],yellow)
    for s in (-1,1):
        upper=arc((.518,.675),(.426,.622),(.294,.708),(.168,.729))
        lower=arc((.168,.729),(.332,.718),(.392,.781),(.541,.823))
        panel=[(.5+u*s,v) for u,v in upper+lower]
        if y==2022:
            b.path([(.5+s*.469,.559),(.5+s*.393,.574),(.5+s*.474,.603)],yellow)
        b.path(panel,red)
        pin(b,panel,yellow,.007)
        pin(b,[(.5+s*.492,.731),(.5+s*.332,.698),(.5+s*.366,.714)],yellow,.005)
    if y==2017:
        wings(b,.5,.849,.498,.031,yellow,dark)
    elif y==2020:
        b.word('ASTON MARTIN',.5,.852,.647,.016,'regular',dark)
    # Reserve the central rubber inspection plug on the yellow panel.
    if y==2022:
        b.oval(.5,.949,.102,.008,dark)
    else:
        b.oval(.5,.912 if y==2017 else .884,.077,.007,dark)


def red_flank(b, part, d, blue, red, yellow, dark):
    from paint.modern.dorsal import side_panel
    from paint.modern.marks import row, wings
    y=d.year
    if part in ('fin','cover'):
        b=side_panel(b,part,d)
        b.clear(blue)
        if y==2017:
            # The black wedge above the bull is part of the full-height spine.
            b.path([(-.371,-.082),(.723,-.03),(.125,.941),(-.384,.84)],dark)
            b.oval(.948,.263,.236,.469,yellow)
            bull(b,.454,.414,.873,.768,red,yellow,.202)
            tag(b,.448,.988,.069,.189)
            b.word('TAGHeuer',.262,.988,.271,.131,'bold',PAPER,stretch=True)
            wings(b,.274,1.196,.212,.12,blue)
            b.word('ASTON MARTIN',.271,1.281,.178,.05,'regular',PAPER)
            pin(b,arc((.535,.942),(.673,1.021),(.887,.941),(1,.935)),red,.047)
        else:
            b.oval(.981,.303,.233,.474,yellow)
            if y==2020:
                bull(b,.597,.423,.671,.772,red,yellow,.313)
                verstappen(b,.159,.64,.162,.291,d.number,red)
                b.word('HONDA',.31,1.006,.364,.152,'serif',PAPER,stretch=True)
                b.word('HYBRID',.252,1.134,.148,.061,'fast',PAPER,stretch=True)
                pin(b,arc((.512,1.087),(.729,1.123),(.899,1.018),(1,.958)),red,.041)
            else:
                bull(b,.585,.455,.751,.803,red,yellow,.302)
                verstappen(b,.124,.685,.091,.277,d.number,red)
                red_type(b,.409,1.047,.397,.312,red)
                b.word('HRC',.097,1.001,.134,.102,'fast',PAPER,stretch=True)
                pin(b,arc((.67,1.22),(.839,1.071),(.956,1.008),(1,.977)),red,.036)
        b.rect(.922,0,1,.508,yellow)
        b.oval(.699,.844,.027,.073,'#DD485D')
        b.oval(.699,.844,.024,.066,blue)
        b.word('E',.699,.844,.036,.092,'bold',PAPER)
    elif part=='deck':
        b.clear(blue)
        f=arc((.331,.518),(.487,.572),(.661,.813),(.966,.612))
        if y==2017:
            f=arc((.355,.537),(.674,.574),(.672,.727),(.968,.537))
        elif y==2022:
            f=arc((.428,.348),(.596,.748),(.704,.799),(.957,.731))
        pin(b,f,red,.042 if y==2022 else .057)
    elif part=='pod':
        b.clear(blue)
        b.path(arc((0,.271),(.314,.659),(.394,.936),(1,.949))+[(1,1),(0,1)],dark)
        if y==2022:
            oracle(b,.585,.446,.519,.219,-.101)
            row(b,'IBM|SIEMENS',.158,.303,.552,.033)
            b.word('Tezos',.931,.407,.066,.074,'regular',PAPER)
            pin(b,[(.918,.237),(.918,.349),(.925,.362),(.936,.356),(.94,.324),
                   (.931,.305),(.924,.306),(.936,.261),(.906,.261)],PAPER,.011)
        else:
            if y==2017:
                red_type(b,.614,.531,.606,.566,red,angle=2)
            else:
                red_type(b,.626,.572,.557,.53,red,angle=4)
            row(b,'IBM|SIEMENS',.157,.316,.596,.039)
            if y==2020:
                b.word('myWorld',.964,.537,.066,.046,'regular',PAPER)
    elif part=='sill':
        b.clear(dark)
        rauch(b,.53,.614,.406,.407)
    elif part=='tub':
        b.clear(blue)
        pin(b,[(0,.314),(.299,.301),(.643,.281)],red,.042)
        if y!=2017:
            b.rect(.106,.212,.329,.418,blue)
        if y==2017:
            b.word('33',.041,.371,.047,.067,'bold',red,PAPER,outline=8,stretch=True)
        elif y==2020:
            b.word('ASTON MARTIN',.217,.308,.21,.103,'regular',PAPER,stretch=True)
        else:
            bybit(b,.218,.314,.161,.14)
            # On the RB18 this mark sits on the outboard floor fence.
            if y!=2022:
                rauch(b,.16,.851,.141,.212)
        b.path([(.723,.321),(.769,.123),(.914,.034),(1,.011),(1,.735),(.86,.694)],yellow)
        bull(b,.779,.343,.215,.422,red,yellow,-.021)
    elif part=='cockpit':
        b.clear(blue)
        b.word('citrix',.212,.412,.227,.157,'regular',PAPER,stretch=True)
        if y==2022:
            b.word('Cash App',.554,.297,.172,.074,'regular',PAPER)
        else:
            b.word('Mobil 1',.643,.221,.142,.066,'bold',PAPER)
    else:
        return False
    return True


def matte(b, part, d, c):
    from paint.modern.marks import wings
    blue,red,yellow,dark=d.art['colors']
    y=d.year
    if part in ('fin','cover','deck','pod','sill','tub','cockpit'):
        return red_flank(b,part,d,blue,red,yellow,dark)
    if part=='nose':
        red_nose(b,d,blue,red,yellow,dark)
    elif part=='frontEnd':
        b.clear(blue if y==2020 else dark)
        if y==2020:
            mobil(b,.426,.423,.721,.405,PAPER,True)
        elif y==2022:
            b.word('ESSO',.331,.226,.569,.197,'black',PAPER,stretch=True)
        else:
            b.word('ESSO',.442,.441,.72,.428,'black',PAPER,stretch=True)
    elif part in ('frontWing','frontFlap'):
        b.clear(blue if y<2022 else dark)
        label='Bull' if b.left else 'Red'
        if y==2022:
            if part=='frontWing':
                b.word(label,.355,.665,.657,.654,'bold',red,stretch=True)
                s=-1 if b.left else 1
                b.word('Claro',.319,.113,.504,.077,'bold',PAPER,stretch=True)
                for start,end in [((.2,.06),(.19,.012)),((.243,.066),(.315,.021)),
                                  ((.265,.101),(.345,.099))]:
                    pin(b,[(.319+s*x,y) for x,y in (start,end)],PAPER,.016)
            else:
                bybit(b,.453,.399,.462,.408)
        else:
            b.word(label,.506,.122 if part=='frontWing' else .741,.917,
                   1.418 if part=='frontWing' else 1.078,'black',red,stretch=True)
    elif part=='rearEnd':
        b.clear(blue if y==2022 else dark)
        if y==2017:
            att(b,.526,.18,.574,.127)
            b.rect(.123,.267,.934,.305,red)
            mobil(b,.457,.393,.687,.112,PAPER,True)
        elif y==2020:
            b.path([(0,.185),(.866,.192),(.793,.861),(.146,.812)],red)
            att(b,.458,.123,.451,.104)
            b.word('ESSO',.44,.348,.616,.151,'black',PAPER,stretch=True)
        else:
            b.path([(.037,.135),(.834,.135),(.814,.415),(.064,.418)],red)
            mobil(b,.424,.275,.675,.132,PAPER,True,True)
            step=-1 if b.left else 1
            x=.377-step*.192
            b.word('Tezos',.377+step*.059,.543,.343,.088,'regular',PAPER,stretch=True)
            pin(b,[(x+step*u,v) for u,v in ((-.026,.476),(-.026,.573),(-.009,.589),
                       (.021,.583),(.032,.548),(.009,.531),(-.006,.532),(.017,.499),(-.055,.499))],PAPER,.011)
    elif y==2020 and part=='rearLogo':
        b.clear(dark)
        b.word('ASTON MARTIN',.5,.51,.881,.682,'regular',PAPER,stretch=True)
    elif part in ('flap','flapRear','rearWing'):
        b.clear(blue if y==2017 else dark)
        if y==2017 and part=='flap':
            red_type(b,.5,.469,.872,.833,red)
        elif y==2017 and part=='flapRear':
            pair(b,.5,.587,.953,1.257,red,yellow)
        elif y==2020 and part in ('flap','flapRear'):
            wings(b,.5,.479,.937,.991,dark)
        elif y==2022 and part=='flap':
            bybit(b,.5,.48,.764,.839)
        elif y==2022 and part=='flapRear':
            oracle(b,.501,.506,.823,.693)
    else:
        return False
    return True
