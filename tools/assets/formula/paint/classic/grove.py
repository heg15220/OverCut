"""Williams Renault. Las bandas mantienen el color de un paño al siguiente.

El FW14 va con el cinco rojo. El FW15C lleva el cero y la zapatilla de
Sega. Se distinguen las dos entregas de cada FW16 y FW17, y los dorsales
de Senna y Hill. El FW14B original de OverCut no pasa por este módulo.
"""
from paint.classic.marks import (Patch, IVORY, RED, BLUE, INK, box, number,
                                 camel_type, camel, gy, canon, breaker)
from paint.classic.partners import elf, labatt, maple, marelli, sanyo
from paint.classic.craft import (flag_name, text, field, stripe, lockup, ovalbox,
                                 killswitch, diamond, hardware)


def renault(b,x,y,w,h,ink):
    text(b,'RENAULT',x,y,w,h,ink,'serif')


def inseparable(b,x,y,w,h,ink):
    # En ambos lados el emblema de elf está junto al habitáculo.
    elf(b,x+.315*w,y,.315*w,h*.983,ink)
    b.oval(x+.061*w,y,.081*w,.505*h,'#2965B3')
    b.path([(x+.059*w,y-.381*h),(x+.127*w,y),
            (x+.061*w,y+.336*h),(x-.007*w,y)],RED)
    renault(b,x-.266*w,y,.471*w,.721*h,ink)


def bull(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.type('Bull',.369,.546,.681,.763,'serif',IVORY)
    for i,ink in enumerate(('#1F79BB','#008D9F','#54B469','#B0CF44')):
        xs=.742+.0374*i
        q.path([(xs,.78),(.914+.024*i,.089+i*.053),(xs+.039,.953)],ink)


def racing_shoe(b):
    # La bota mira siempre hacia el morro.
    # Ajustar al espacio libre entre monocasco y neumático.
    b=Patch(b,.115,.568,.441,.755,reflect=True)
    b.path([(.126,.409),(.241,.352),(.375,.529),(.359,.811),(.321,.887),
            (.138,.864),(.159,.679),(.195,.605)],'#223F92')
    b.path([(.149,.564),(.237,.604),(.269,.709),(.28,.808),
            (.143,.875),(.083,.707)],IVORY)
    b.path([(.182,.648),(.229,.718),(.231,.801),(.136,.876),(.119,.832)],'#5869A1')
    b.path([(.189,.869),(.255,.658),(.326,.646),(.372,.71),
            (.474,.738),(.501,.806),(.484,.852),(.332,.898)],'#141825')
    b.path([(.193,.852),(.267,.672),(.331,.667),(.383,.742),
            (.461,.761),(.478,.797),(.448,.833),(.331,.873)],'#E32C27')
    b.path([(.289,.682),(.334,.674),(.411,.856),(.372,.857)],IVORY)
    b.rect(.229,.707,.278,.799,'#F9B635')
    b.rect(.238,.723,.267,.779,'#604536')
    b.path([(.202,.863),(.336,.876),(.458,.838),(.491,.816),
            (.481,.851),(.342,.896),(.203,.89)],IVORY)


def game_type(b,x,y,w,h):
    # Dos trazos con un canal del color de fondo.
    strip=b.sample(x,y)
    text(b,'SEGA',x,y,w,h,IVORY,'black')
    text(b,'SEGA',x,y,w*.968,h*.939,strip,'bold',edge=IVORY,line=5)
    text(b,'SEGA',x,y,w*.947,h*.871,IVORY,'bold')


def fw14_15(b,p,d,c):
    early=d.year==1991
    white,yellow,blue=(c['base'],c['second'],c['accent']) if early else (c['second'],c['accent'],c['base'])
    black=c['dark']
    if p=='pod':
        b.clear(white)
        canon(b,.54 if early else .583,.446 if not early else .522,.434 if early else .491,.406)
        if early:
            b.path([(.817,.0),(1,.0),(1,1),(.79,1),(.789,.779),(.794,.268)],blue)
            labatt(b,.888,.511,.183,.464)
        else:
            b.path([(.847,0),(1,0),(1,1),(.971,1),(.938,.566)],blue)
        b.rect(.205,.946,1,.988,black)
    elif p=='deck':
        b.clear(white)
        if not early:
            b.path([(.749,0),(1,0),(1,.524),(.972,.663),(.929,.526)],blue)
            text(b,"Labatt's",.923,.304,.14,.088,white,'serif',-18)
    elif p=='cover':
        b.clear(yellow)
        path=[(0,.492),(.123,.484),(.361,.495),(.587,.514),(.814,.523),(1,.535)]
        field(b,path,blue)
        inseparable(b,.594,.716,.647 if early else .718,.214 if early else .239,white)
        camel_type(b,.718 if early else .748,.284,.331 if early else .275,.156,blue)
        camel(b,.733,.425,.092,.121,blue)
        gy(b,.493,.452,.155,.05,blue)
        text(b,"Labatt's",.875,.462,.114,.044,blue,'serif')
        breaker(b,.92,.248,.041,.093)
    elif p=='cockpit':
        b.clear(blue)
        b.path([(0,0),(1,0),(1,.252),(.725,.275),(.568,.352),
                (.252,.343),(0,.286)],yellow)
        flag_name(b,'N. MANSELL' if early else 'D. HILL',None,.298,.205,.189,.071,blue)
        if not early:
            game_type(b,.75,.623,.467,.316)
        killswitch(b,.463,.208,.035,.121)
    elif p=='tub':
        b.clear(blue)
        b.path([(0,0),(.275,0),(.068,.211),(0,.223)],yellow)
        if early:
            text(b,"Labatt's",.113,.573,.188,.243,white,'serif')
            maple(b,.216,.624,.063,.151)
        else:
            racing_shoe(b)
        gy(b,.78,.433,.138,.074,white)
    elif p=='nose':
        b.clear(blue)
        b.path([(0,0),(1,0),(.994,.165),(.953,.229),
                (.882,.292),(.706,.342),(.512,.369),(.296,.344),
                (.125,.302),(.052,.227),(0,.17)],yellow)
        for side in (-1,1):
            if side<0:
                x=.179
            else:
                x=.821
            lockup(b,camel_type,x,.125,.552,.033,90*side,blue)
            lockup(b,camel,x+side*.144,.144,.271,.036,90*side,blue)
        camel_type(b,.497,.232,.709,.05,blue)
        camel(b,.5,.296,.233,.056,blue)
        renault(b,.498,.443,.809,.048,white)
        elf(b,.5,.561,.759,.093,white)
        number(b,d.number,.492,.748,.998,.174,'#EC291F' if early else white,
               'black' if early else 'bold',white if early else None,6)
        marelli(b,.497,.895,.577,.041,white,False)
        hardware(b,.5,.962,.049,.008)
    elif p=='frontEnd':
        b.clear(blue)
        bull(b,.391,.64,.585,.46)
    elif p=='frontWing':
        b.clear(black if early else blue)
        b.rect(.007,.542,.995,.979,white)
        canon(b,.494,.754,.755,.314)
    elif p=='frontFlap':
        b.clear(black if early else blue)
        gy(b,.49,.513,.721,.351,white)
        return True
    elif p=='rearEnd':
        b.clear(blue)
        if early:
            labatt(b,.514,.247,.814,.339,white)
            number(b,d.number,.568,.562,.812,.268,white,'bold')
        else:
            lockup(b,game_type,.272,.366,.94,.212,90)
            number(b,d.number,.672,.377,.61,.222,white,'bold')
    elif p=='rearWing':
        b.clear(black)
    elif p in ('flap','flapRear'):
        b.clear(white)
        canon(b,.5,.497,.772,.696)
    elif p=='rearLogo':
        b.clear(white)
        for x in (.238,.762):
            canon(b,x,.519,.372,.61)


def roth_badge(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    shape=[(0,.338),(.331,.238),(.425,.094),(.5,.021),(.594,.109),(.686,.239),
           (1,.329),(.953,.734),(.621,.821),(.538,.947),(.481,.981),
           (.399,.875),(.219,.805),(.034,.738)]
    for k,color in ((1,'#C6A15B'),(.938,IVORY),(.895,'#103068')):
        q.path([(.5+(x1-.5)*k,.5+(y1-.5)*k) for x1,y1 in shape],color)
    q.type('Rothmans',.5,.524,.854,.283,'bold',IVORY)
    for col,a in ((RED,.24),('#DAB059',.199),(IVORY,.153)):
        q.oval(.504,.211,.238*a,.476*a,col)
    q.path([(.403,.718),(.592,.708),(.505,.864)],'#E9BB57')


def racing_panel(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.rect(0,.02,1,.986,'#264273')
    q.type('RACING',.5,.53,.894,.791,'bold',IVORY)


def rtype(b,x,y,w,h,ink=IVORY):
    text(b,'Rothmans',x,y,w,h,ink,'bold')


def segafredo(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    dark='#191A21'
    q.rect(.056,.241,.956,.644,IVORY)
    q.path([(.616,.242),(.851,.015),(.944,.058),(.529,.851),(.367,.898)],RED)
    q.type('Segafredo',.472,.507,.929,.461,'fast',dark)
    q.type('ZANETTI',.524,.861,.448,.149,'black',dark)


def fw16_17(b,p,d,c):
    early=d.year==1994
    senna=d.id.endswith('-fw16')
    late=d.id.endswith('b')
    blue,white,gold,_=d.art['colors']
    blueink='#152C72'
    red='#BD2232'
    carbon='#171C2C'
    def stripes(path,width=.04):
        stripe(b,path,width,gold)
        stripe(b,path,.012,white,width)
        stripe(b,path,.014,red,width+.012)
        stripe(b,path,.007,white,width+.026)
    if p=='pod':
        b.clear(blue)
        # Diagonal posterior, nacida del borde blanco que rodea la toma.
        path=[(.0,.0),(.393 if early else .358,.0),(.199 if early else .227,1),(.0,1)]
        b.path(path,white)
        x1=.418 if early else .376
        x2=.225 if early else .25
        for offset,w,ink in ((0,.074,gold),(-.081,.021,blue),(-.111,.048,red)):
            b.path([(x1+offset,.0),(x1+offset+w,.0),
                    (x2+offset+w,1),(x2+offset,1)],ink)
        rtype(b,.694 if early else .667,.385 if early else .414,.433 if early else .492,.298 if early else .323,white)
        b.rect(.333,.969,1,1,carbon)
    elif p=='deck':
        b.clear(white)
        inside=.681 if early else .604
        path=[(0,.67),(.291,.721),(.357,.743),(.58,.814),(inside+.093,.801),
              (.809,.738),(.914,.659),(.993,.49)]
        field(b,path,blue)
        stripes(path,.061)
        if not early:
            b.path([(.026,0),(.881,0),(.73,.241),(.567,.262),(.367,.249)],blue)
        gy(b,.908,.399,.113,.029,blueink)
    elif p=='cover':
        b.clear(white)
        if early:
            curve=[(.0,.524),(.37,.552),(.613,.544),(.839,.557),(1,.558)]
            rtype(b,.732,.413,.363,.149,blueink)
            if late:
                stripes([(.401,.07),(.573,.139),(.681,.167),(.861,.157),(1,.133)],.039)
                roth_badge(b,.803,.151,.174,.198)
            else:
                roth_badge(b,.803,.151,.131,.196)
        else:
            curve=[(.0,.591),(.217,.61),(.441,.557),(.995,.522)]
            rtype(b,.689,.403,.401,.161,blueink)
            roth_badge(b,.791,.186,.098,.139)
        field(b,curve,blue)
        if early:
            inseparable(b,.587,.718,.704,.213,white)
            b.rect(.113,.889,1,1,white)
        else:
            inseparable(b,.594,.739,.661,.19,white)
            b.rect(.131,.886,1,.987,blue)
    elif p=='cockpit':
        b.clear(white)
        path=[(0,.666),(.184,.719),(.38,.783),(.647,.649),(.834,.534),(1,.459)]
        field(b,path,blue)
        stripes(path,.092)
        if senna:
            flag_name(b,'A. SENNA',['#04804E','#FBD02B','#1954A7'],.201,.267,.208,.077,blueink)
        else:
            flag_name(b,'D. HILL',None,.23,.299,.156,.064,blueink)
        roth_badge(b,.691,.299,.111,.272)
        killswitch(b,.426,.379,.049,.136)
    elif p=='tub':
        b.clear(blue)
        if early:
            line=[(0,.217),(.118,.151),(.211,0),(.376,-.133)]
            field(b,line,white,True)
            stripes(line,.058)
        else:
            b.path([(0,.0),(.229,.0),(.081,.353),(.0,.411)],white)
            text(b,'KOMATSU',.712,.619,.099,.063,white)
        gy(b,.104,.489,.137,.067,white)
    elif p=='sill':
        b.clear(blue)
        if early:
            b.oval(.491,.473,.331,.321,white)
            segafredo(b,.477,.436,.559,.472)
        else:
            box(b,'SANYO',.516,.532,.757,.356,white,RED,'black',.068)
    elif p=='nose':
        b.clear(blue)
        curve=[(0,.195),(.123,.243),(.316,.273),(.5,.282),(.691,.273),(.879,.238),(1,.195)]
        field(b,curve,white,True)
        stripe(b,curve,.03,gold if early else red)
        stripe(b,curve,.005,white,.03)
        stripe(b,curve,.011,red if early else gold,.035)
        stripe(b,curve,.004,white,.046)
        if early:
            roth_badge(b,.5,.148,.353,.067)
            renault(b,.5,.429,.793,.048,white)
            elf(b,.503,.526,.677,.082,white)
            number(b,d.number,.496,.727,.914,.179,white,'bold')
            marelli(b,.503,.878,.587,.041,white,False)
            b.rect(.472,.946,.511,.978,gold)
        else:
            rtype(b,.5,.131,.483,.038,blueink)
            number(b,d.number,.496,.422,.786,.118,white)
            renault(b,.5,.541,.8,.046,white)
            elf(b,.503,.638,.683,.084,white)
            b.path([(.196,.713),(.804,.713),(.83,.805),(.5,.834),(.158,.803)],'#F8EDBC')
            text(b,'Black',.5,.739,.481,.042,INK,'bold')
            text(b,'Tower',.5,.783,.533,.034,red,'bold')
            b.oval(.5,.816,.082,.013,red)
            marelli(b,.504,.913,.523,.047,white,False)
    elif p=='frontWing':
        b.clear(carbon if early else white)
        if early:
            b.rect(.011,.493,.99,.959,white)
            rtype(b,.5,.711,.803,.316,blueink)
        else:
            box(b,'SANYO',.5,.346,.738,.382,white,RED,'black',.029)
            rtype(b,.5,.763,.747,.272,blueink)
    elif p=='frontFlap':
        b.clear(carbon)
        roth_badge(b,.269,.366,.396,.689)
        gy(b,.49,.8,.71,.247,white)
        return True
    elif p=='frontEnd':
        b.clear(carbon)
        if early:
            box(b,'DIVELLA',.406,.699,.713,.303,white,'#8E173C','black',.035)
        else:
            b.clear(blue)
            b.path([(.049,.886),(.157,.433),(.329,.248),(.508,.284),(.781,.682),
                    (.895,.844),(.914,.933),(.031,.931)],red)
            b.oval(.424,.718,.293,.277,white)
            segafredo(b,.427,.694,.51,.399)
    elif p=='rearEnd':
        b.clear(white)
        if early:
            text(b,'RACING',.426,.136,.397,.052,blueink,'serif')
            number(b,d.number,.314,.505,.415,.267,blueink,'bold')
            if late:
                gy(b,.456,.304,.629,.072,blueink)
        else:
            gy(b,.465,.083,.696,.069,blueink)
            b.path([(.093,.131),(.857,.131),(.601,.411),(.074,.41)],red)
            b.oval(.444,.276,.281,.137,white)
            segafredo(b,.437,.266,.526,.236)
            number(b,d.number,.274 if not late else .363,.546,.376,.197,blueink,'bold')
    elif p in ('flap','flapRear'):
        b.clear(white)
        rtype(b,.496,.488,.813,.726,blueink)
    elif p=='rearWing':
        b.clear(carbon)
    elif p=='rearLogo':
        b.clear(white)
        for x in (.247,.753):
            rtype(b,x,.506,.426,.544,blueink)
