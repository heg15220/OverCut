"""Pacific, Simtek y Forti. Cinco decoraciones de 1994 y 1995."""
from paint.classic.craft import text, field, stripe, circle_e
from paint.classic.marks import Patch, IVORY, INK, RED, gy, number, ford, box, red_peak
from paint.classic.partners import lotus_disc
from paint.classic.silverstone import arisco


def korean_air(b,x,y,w,h,ink):
    """Rótulo de la tapa del S951 en una línea ascendente."""
    q=Patch(b,x,y,w,h)
    q.type('K',.055,.726,.114,.582,'serif',ink)
    q.oval(.159,.645,.056,.326,ink)
    q.path([(.106,.617),(.121,.432),(.143,.339),(.169,.315),(.198,.426),
            (.215,.601),(.201,.685),(.175,.549),(.149,.613),(.137,.72)],RED)
    q.path([(.106,.636),(.126,.697),(.143,.665),(.166,.539),(.19,.513),
            (.214,.597)],IVORY,.073)
    q.type('RE',.332,.583,.235,.608,'serif',ink)
    q.type('AN',.544,.487,.219,.611,'serif',ink)
    q.type('AIR',.834,.372,.315,.629,'serif',ink)


def igol(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.path([(.061,.883),(.341,.051),(.479,.013),(.216,.993)],'#C72A38')
    q.type('IGOL',.511,.574,.931,.603,'fast',ink)


def ursus(b,x,y,w,h,ink,sub=True):
    q=Patch(b,x,y,w,h)
    for k,i in enumerate('URSUS'):
        q.type(i,.101+k*.198,.291+.039*(k-2)**2,.177,.546 if sub else .673,'serif',ink)
    if sub:
        q.type('I C E L A N D',.498,.883,.698,.182,'bold',ink)


def pacific(b,p,d,c):
    early=d.year==1994
    paint,navy,other,coal=d.art['colors']
    pink=other if early else '#DF3683'
    gold='#F3CB56'
    if p=='pod':
        b.clear(paint)
        if early:
            b.path([(.102,.156),(.978,.104),(1,.89),(.498,.917),(.349,.863),
                    (.247,.69),(.181,.47)],IVORY)
            ursus(b,.64,.537,.502,.536,'#B22531')
        else:
            b.path([(.002,.481),(.562,.163),(.727,.268),(.929,1),(0,1)],IVORY)
            text(b,'MIA',.545,.446,.238,.201,navy,'black')
            text(b,'SYNTHETIC IGOL',.506,.734,.315,.113,navy,'fast')
        b.rect(.101,.94,.991,1,coal)
    elif p=='deck':
        b.clear(paint)
        if early:
            stripe(b,[(0,.267),(.352,.584),(.676,.561),(1,.283)],.068,navy)
        else:
            stripe(b,[(0,.144),(.451,.697),(.889,.622),(1,.393)],.019,gold)
    elif p=='cover':
        b.clear(paint)
        if early:
            text(b,'TAPMISER',.457,.735,.272,.091,'#436051','serif')
            text(b,'L A G E R',.458,.819,.186,.038,'#436051')
            b.rect(.038,.863,.997,.878,'#3F515C')
            b.rect(.049,.919,.992,.929,'#B22531')
            circle_e(b,.847,.371,.038,.078)
        else:
            text(b,'URSUS',.786,.153,.253,.086,IVORY,'serif')
            b.path([(0,.968),(.355,.629),(.77,.531),(.829,.049),(1,.02),(1,.234),
                    (.855,.632),(.334,.781)],navy)
            text(b,'SYNTHETIC UNIVERSAL',.506,.787,.344,.046,IVORY,'italic')
            b.rect(.35,.871,.998,.892,gold)
    elif p=='sill':
        b.clear(paint if early else navy)
        if early:
            b.path([(0,0),(.953,.213),(.624,.347),(.069,.31)],pink)
            text(b,'Créaset',.521,.504,.611,.172,'#241D28')
            text(b,'SYSTRAN',.449,.873,.391,.078,navy)
            b.path([(.269,.793),(.44,.596),(.599,.793),(.269,.793)],navy,.013)
            b.path([(.309,.752),(.448,.621),(.532,.758)],pink,.02)
        else:
            ursus(b,.431,.41,.476,.248,IVORY,False)
            text(b,'LOTUS',.456,.687,.309,.079,IVORY)
    elif p in ('tub','cockpit'):
        b.clear(paint)
        if early:
            path=[(0,.334),(.203,.364),(.393,.213),(.64,.131),(.872,.198),(1,.237)]
            stripe(b,path,.069,pink)
            stripe(b,[(0,.65),(.233,.498),(.537,.353),(.791,.319),(1,.461)],.086,navy)
        else:
            path=[(0,.351),(.379,.559),(.689,.489),(1,.316)]
            field(b,path,navy)
            stripe(b,path,.034,gold)
            if p=='tub':
                lotus_disc(b,.211,.366,.081,.19)
    elif p=='nose':
        b.clear(paint)
        if early:
            for x in (0,1):
                b.path([(x,.436),(.479,.68),(x,.631)],navy)
                b.path([(x,.533),(.221+.56*x,.836),(x,.677)],pink)
            text(b,'PACIFIC',.493,.281,.671,.061,navy,'fast')
            number(b,d.number,.492,.492,.617,.121,pink)
        else:
            box(b,'IGOL',.501,.224,.563,.121,IVORY,navy,'fast')
            b.rect(.036,.409,.971,.633,navy)
            number(b,d.number,.503,.529,.711,.151,IVORY)
            b.rect(.181,.718,.827,.737,gold)
            b.path([(.377,.739),(.499,.887),(.642,.736)],RED)
    elif p=='frontEnd':
        b.clear(paint if early else navy)
        if not early:
            text(b,'LOTUS',.417,.611,.464,.154,IVORY,'italic')
    elif p in ('frontWing','frontFlap'):
        b.clear(paint)
        if not early and p=='frontWing':
            b.path([(.214,1),(.561,.761),(.992,.264),(1,1)],IVORY)
        elif not early:
            text(b,'URSUS',.399,.557,.493,.364,IVORY,'serif')
        return True
    elif p=='rearEnd':
        b.clear(paint)
        if not early:
            for k,ink in enumerate((navy,IVORY,navy,IVORY)):
                b.rect(0,.047+.089*k,1,.122+.089*k,ink)
        b.rect(.166,.087,.838,.289,IVORY)
        igol(b,.496,.192,.477,.139,navy)
        number(b,d.number,.398,.534,.514,.237,pink if early else IVORY,'fast')
    elif p in ('flap','flapRear'):
        b.clear(paint)
        if not early:
            text(b,'SYNTHETIC UNIVERSAL',.497,.534,.846,.49,IVORY,'italic')


def mtv(b,x,y,w,h,sky):
    q=Patch(b,x,y,w,h)
    q.path([(.042,.91),(.042,.089),(.33,.029),(.633,.337),(.861,.026),
            (.958,.163),(.958,.844),(.747,.871),(.689,.57),(.421,.752),
            (.33,.588),(.342,.932)],'#DB2576')
    q.path([(.016,.901),(.016,.018),(.258,.009),(.451,.261),(.621,.019),
            (.846,.013),(.846,.871),(.616,.84),(.611,.443),(.436,.63),
            (.261,.437),(.259,.901)],sky)
    q.type('TV',.677,.513,.568,.441,'elegant','#D22B4D',INK,2)
    q.type('MUSIC TELEVISION',.503,.965,.889,.071,'narrow',IVORY)


def barbara(b,x,y,w,h,gold):
    q=Patch(b,x,y,w,h)
    q.path([(.298,.231),(.5,.008),(.731,.261),(.491,.997)],'#B77D2F')
    q.type('BARBARA',.504,.492,.968,.334,'bold',gold)


def russell(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.type('R',.139,.495,.279,.921,'black',IVORY)
    q.type('R U S S E L L',.646,.291,.663,.432,'bold',IVORY)
    q.type('ATHLETIC',.646,.741,.663,.311,'bold',IVORY)


def simtek(b,p,d,c):
    early=d.year==1994
    purple,navy,cyan,coal=d.art['colors']
    gold='#E1AB46'
    if p=='pod':
        b.clear(navy)
        if early:
            barbara(b,.469,.443,.224,.412,gold)
            text(b,'RUSSELL',.797,.653,.203,.087,IVORY)
        else:
            b.clear('#3B387A')
            b.path([(0,0),(.483,0),(.34,.638),(.204,1),(0,1)],coal)
            mtv(b,.777,.445,.203,.626,cyan)
            for idx,name in enumerate(('FOPEN','SANDLER','SBS')):
                text(b,name,.384+.11*idx,.881,.089,.059,IVORY,'fast')
        b.rect(.114,.879,1,1,coal)
    elif p=='deck':
        b.clear(purple)
        if not early:
            path=[(0,.289),(.213,.376),(.448,.623),(.716,.774),(1,.658)]
            stripe(b,path,.061,'#A092C9')
    elif p=='cover':
        b.clear(purple)
        if early:
            field(b,[(.487,.017),(.732,.133),(.998,.211)],IVORY,True)
            mtv(b,.68,.432,.314,.427,cyan)
            ford(b,.364,.721,.137,.117)
            text(b,'FORD',.809,.128,.107,.041,RED)
        else:
            field(b,[(0,.739),(.264,.544),(.554,.369),(.787,.269),(1,.231)],IVORY,True)
            korean_air(b,.761,.182,.359,.135,navy)
            mtv(b,.841,.553,.179,.336,cyan)
            text(b,'TENORAS',.483,.673,.371,.114,IVORY)
            text(b,"MEN’S",.478,.511,.154,.071,IVORY)
            circle_e(b,.929,.346,.043,.097)
    elif p=='cockpit':
        b.clear(purple)
        text(b,'simtek' if early else 'roccobarocco',.61,.457,.501,.103,IVORY,'fast')
    elif p=='sill':
        b.clear(navy)
        if early:
            russell(b,.463,.794,.637,.202)
        else:
            b.clear('#302C73')
            b.rect(.139,.102,.626,.503,IVORY)
            text(b,'UNO',.426,.334,.376,.14,navy,'fast',27)
            text(b,'COMMUNICATION',.498,.566,.634,.061,IVORY)
            text(b,'XTC',.507,.724,.729,.232,'#F2C625','fast')
    elif p=='tub':
        b.clear(purple)
        field(b,[(0,.244),(.26,.554),(.564,.651),(.836,.492),(1,.306)],navy)
        if early:
            text(b,'C.K.BLOOM',.702,.247,.166,.089,IVORY)
        else:
            barbara(b,.187,.178,.166,.148,gold)
    elif p=='nose':
        b.clear(purple)
        mtv(b,.498,.609,.503,.093,cyan)
        number(b,d.number,.496,.391,.593,.119,IVORY if early else gold,'narrow')
        ford(b,.5,.239,.424,.057)
        text(b,'simtek',.499,.817,.409,.038,IVORY,'fast')
    elif p=='frontEnd':
        b.clear(purple)
        if early:
            gy(b,.431,.737,.613,.137,gold)
        else:
            barbara(b,.432,.658,.581,.219,gold)
    elif p in ('frontWing','frontFlap'):
        b.clear(coal)
        if p=='frontWing':
            gy(b,.419,.791,.657,.102,gold)
        elif not early:
            barbara(b,.397,.569,.456,.448,gold)
        else:
            russell(b,.679,.498,.413,.337)
        return True
    elif p=='rearEnd':
        b.clear(purple)
        if early:
            mtv(b,.5,.256,.402,.256,cyan)
        else:
            text(b,'BRAKES',.489,.229,.596,.116,IVORY)
            ford(b,.491,.377,.441,.104)
        number(b,d.number,.429,.579,.469,.233,IVORY,'narrow')
    elif p in ('flap','flapRear'):
        b.clear(coal)
        if early:
            russell(b,.509,.49,.695,.768)
        else:
            barbara(b,.497,.496,.815,.946,gold)


def forti(b,p,d,c):
    yellow,blue,green,coal=d.art['colors']
    if p=='pod':
        b.clear(blue)
        b.rect(0,0,1,.143,yellow)
        b.rect(.919,0,1,1,yellow)
        text(b,'parmalat',.627,.506,.557,.387,yellow)
        for k,letter in enumerate(('CAMOZZI','CACIQUE','DURACELL')):
            text(b,letter,.417+.171*k,.873,.146,.069,IVORY)
    elif p=='deck':
        b.clear(yellow)
        b.path([(0,.08),(.248,.16),(.38,.51),(.181,.95),(0,1)],blue)
        text(b,'UNIMED',.71,.557,.269,.094,blue)
    elif p=='cover':
        b.clear(yellow)
        b.path([(0,0),(1,0),(1,.233),(.642,.289),(.219,.518)],IVORY)
        red_peak(b,.625,.202,.084,.093,RED)
        text(b,'Marlboro',.799,.157,.239,.097,blue,'serif')
        text(b,'parmalat',.638,.405,.451,.14,blue)
        circle_e(b,.901,.375,.047,.081)
        b.path([(0,.612),(.597,.578),(1,.532),(1,.767),(.23,.817),(0,.872)],blue)
        ford(b,.392,.727,.139,.081)
    elif p=='cockpit':
        b.clear(yellow)
        text(b,'UNIMED',.637,.471,.298,.061,blue)
    elif p=='sill':
        b.clear(yellow)
        b.rect(.098,.296,.821,.697,blue)
        b.rect(.114,.31,.802,.686,IVORY)
        arisco(b,.451,.509,.626,.279,'#B82829')
    elif p=='tub':
        b.clear(yellow)
        text(b,'Sadia',.222,.213,.197,.132,'#A0282D')
        text(b,'Pagliari',.157,.531,.143,.059,blue)
        gy(b,.826,.478,.217,.071,blue)
    elif p=='nose':
        b.clear(yellow)
        text(b,'Gillette',.496,.153,.556,.055,blue,'fast')
        number(b,d.number,.501,.463,.712,.127,blue)
        text(b,'parmalat',.498,.61,.774,.057,blue)
        text(b,'Kaiser',.497,.751,.543,.056,'#BE262C')
        ford(b,.502,.861,.363,.059)
    elif p=='frontEnd':
        b.clear(yellow)
        text(b,'Kaiser',.409,.662,.648,.302,'#BD1F25','narrow')
    elif p in ('frontWing','frontFlap'):
        b.clear(yellow if p=='frontWing' else blue)
        if p=='frontWing':
            b.rect(.004,.604,.997,.759,green)
        else:
            gy(b,.407,.608,.606,.168,yellow)
        return True
    elif p=='rearEnd':
        b.clear(yellow)
        text(b,'Kaiser',.501,.236,.749,.169,'#B52B38','narrow')
        number(b,d.number,.411,.587,.481,.243,blue)
    elif p in ('flap','flapRear'):
        b.clear(blue)
        text(b,'parmalat',.493,.481,.851,.73,yellow,'bold')
