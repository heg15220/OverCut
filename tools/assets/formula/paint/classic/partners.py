"""Inscripciones compuestas y escudos comunes entre temporadas."""
from paint.classic.marks import Patch, IVORY, RED, BLUE, INK, camel_type, camel, flag


def lm(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.rect(0,0,1,1,'#C42C34')
    q.rect(.026,.046,.974,.956,IVORY)
    q.rect(.026,.69,.974,.956,'#136989')
    q.type('LM',.497,.363,.739,.493,'black','#AA172A')


def faure(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.rect(.006,.007,.997,.995,IVORY)
    q.rect(.016,.792,.987,.967,ink)
    q.type('F',.134,.4,.21,.705,'narrow',ink)
    q.type('AURE',.608,.476,.69,.521,'narrow',ink)


def camel_panel(b,x,y,w,h,ink=BLUE,bg='#F6BF32'):
    b.rect(x-w/2,y-h/2,x+w/2,y+h/2,bg)
    camel_type(b,x,y-.048*h,.911*w,.434*h,ink)
    camel(b,x+.002*w,y-.272*h,.187*w,.332*h,ink)
    b.word('FILTERS',x,y+.326*h,.413*w,.102*h,'condensed',ink,stretch=True)


def pirelli(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    q.rect(.026,.035,.969,.154,ink)
    q.oval(.967,.21,.03,.175,ink)
    q.rect(.044,.27,.961,.381,ink)
    q.rect(.022,.035,.133,.97,ink)
    q.type('IRELLI',.601,.711,.742,.529,'black',ink)


def ags_badge(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.oval(.5,.501,.496,.486,IVORY)
    q.oval(.5,.502,.45,.431,'#173F76')
    q.type('AGS',.497,.503,.803,.469,'fast',IVORY)
    q.path([(.128,.807),(.502,.766),(.812,.777),(.407,.872)],RED)


def usfg(b,x,y,w,h,ink,sub=True):
    q=Patch(b,x,y,w,h)
    q.type('USF&G',.501,.383 if sub else .5,.979,.754 if sub else .971,
           'narrow',ink)
    if sub:
        q.type('ASSET MANAGEMENT',.498,.922,.944,.161,'bold','#1B253A')


def arrows_badge(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.path([(.203,.089),(.893,.088),(.499,.937),(.207,.937)],BLUE)
    q.path([(.227,.061),(.616,.701),(.916,.679),(.933,.894),(.514,.892)],RED)
    q.type('A',.531,.396,.424,.512,'black',IVORY)


def footwork(b,x,y,w,h,ink=RED):
    q=Patch(b,x,y,w,h)
    q.type('Footwork',.487,.592,.958,.765,'bold',ink)
    q.path([(.023,.037),(.384,.039),(.447,.204),(.118,.23)],ink)


def sevenup(b,x,y,w,h,tab=False):
    q=Patch(b,x,y,w,h)
    if tab:
        q.rect(0,0,1,1,'#0E6745')
    q.path([(.053,.108),(.637,.108),(.617,.231),(.312,.89),(.105,.93),
            (.409,.283),(.079,.282)],IVORY)
    q.oval(.517,.494,.125,.203,'#DC1F32')
    q.type('up',.776,.569,.348,.361,'fast',IVORY)


def gillette(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.type('Gillette',.503,.393,.957,.704,'fast',IVORY)
    q.rect(.026,.765,.977,.792,IVORY)
    q.type('G E L',.856,.911,.266,.144,'narrow',IVORY)


def sanyo(b,x,y,w,h,tab=True):
    q=Patch(b,x,y,w,h)
    if tab:
        q.rect(0,.09,1,.91,'#B31B2A')
    q.type('SANYO',.499,.509,.905,.658,'fast',IVORY)
    q.path([(.499,.167),(.46,.876),(.562,.616),(.651,.118)],IVORY)


def bulova(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    q.type('BULOVA',.497,.653,.947,.533,'regular',ink)
    q.path([(.406,.058),(.419,.174),(.438,.239),(.496,.268),(.566,.244),
            (.584,.175),(.594,.032)],ink,.058)
    q.rect(.492,.197,.508,.334,ink)


def riello(b,x,y,w,h,sub='Heating Systems'):
    q=Patch(b,x,y,w,h)
    q.type('RIELLO',.498,.391,.969,.669,'narrow',IVORY)
    if sub:
        q.type(sub,.502,.872,.921,.203,'bold',IVORY)


def bioptron(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.type('BIOPTRON',.501,.447,.947,.675,'round',IVORY)
    q.oval(.089,.078,.034,.099,IVORY)
    q.oval(.68,.872,.028,.078,IVORY)
    q.path([(.205,.839),(.71,.811),(.741,.902),(.231,.926)],'#455494')


def five(b,x,y,w,h,ink=BLUE):
    q=Patch(b,x,y,w,h)
    q.type('5',.497,.412,.914,.751,'black',ink)
    q.type('LA CINQ',.492,.906,.906,.129,'narrow',ink)


def malizia(b,x,y,w,h,ink=INK):
    q=Patch(b,x,y,w,h)
    q.type('Malizia',.486,.357,.967,.686,'italic',ink)
    q.type('U O M O',.734,.848,.464,.237,'black',ink)


def nikols(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    q.type('NIKOLS',.354,.544,.699,.512,'thin',ink)
    for k in range(5):
        a=.716+.049*k
        q.path([(a,.936),(a+.061,.067)],ink,.058)


def lucchini(b,x,y,w,h,red):
    q=Patch(b,x,y,w,h)
    q.type('Lucchini',.497,.403,.954,.702,'narrow',red,IVORY,5)
    q.type('HIGH PERFORMANCE STEEL',.5,.9,.962,.095,'bold',IVORY)


def lista(b,x,y,w,h,ink=INK):
    q=Patch(b,x,y,w,h)
    for k,col in enumerate(('#1F5698','#3773AA','#558BBC')):
        a=.092*k
        q.path([(a,1),(a+.122,.01),(a+.208,.01),(a+.084,1)],col)
    q.type('LiSTA',.638,.637,.681,.474,'bold',ink)


def stag(b,x,y,w,h):
    """Medallón con cornamenta ramificada del patrocinador del ER189."""
    q=Patch(b,x,y,w,h)
    q.oval(.5,.501,.496,.497,'#C7973E')
    q.oval(.5,.501,.477,.479,IVORY)
    q.oval(.5,.501,.445,.451,'#122C24')
    q.oval(.5,.283,.137,.142,'#FFC35E')
    q.oval(.5,.284,.108,.116,IVORY)
    q.rect(.472,.064,.529,.438,'#C49B48')
    q.rect(.393,.171,.608,.215,'#C49B48')
    q.path([(.373,.521),(.501,.448),(.632,.517),(.574,.756),
            (.496,.845),(.414,.781)],'#B6783E')
    q.path([(.492,.487),(.551,.536),(.512,.697),(.498,.807)],'#E4C696')
    q.oval(.494,.769,.059,.038,INK)
    for s in (-1,1):
        def branch(points,weight=.029):
            q.path([(.5+s*x0,y0) for x0,y0 in points],IVORY,weight)
        q.path([(.5+s*.089,.51),(.5+s*.24,.491),(.5+s*.168,.566),
                (.5+s*.124,.566)],'#BF8645')
        q.oval(.5+s*.082,.603,.021,.014,INK)
        branch([(.079,.471),(.211,.38),(.294,.291),(.294,.194)],.035)
        branch([(.207,.383),(.232,.28),(.209,.187)],.025)
        branch([(.185,.399),(.309,.374),(.371,.31)])
        branch([(.108,.451),(.273,.445),(.352,.397)])
        branch([(.271,.305),(.337,.292),(.37,.249)],.019)
        branch([(.289,.35),(.376,.371)],.018)
        branch([(.285,.274),(.268,.234)],.014)


def jagermeister(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.type('Jägermeister',.501,.532,.978,.828,'serif',IVORY,'#51221D',6)
    for k in (.182,.386,.635,.679,.836):
        q.path([(k-.018,.24),(k,.203),(k+.01,.318),
                (k+.001,.39),(k-.015,.319)],IVORY)


def longines(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    q.type('LONGINES',.5,.252,.982,.459,'serif',ink)
    for k in range(3):
        q.rect(.194+k*.067,.537+k*.083,.805-k*.067,.591+k*.085,ink)
    q.path([(.438,.743),(.572,.743),(.503,.955)],ink)


def sponsor_group(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    q.type('MAGNETI',.499,.118,.818,.211,'regular',ink)
    q.type('MARELLI',.501,.342,.846,.196,'regular',ink)
    q.type('WEBER',.501,.565,.91,.201,'black',ink)
    q.type('SKF',.226,.852,.427,.233,'black',ink)
    q.type('brembo',.742,.849,.447,.174,'round',ink)


def antar(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    q.type('antar',.5,.497,.948,.847,'italic',ink)
    q.path([(.073,.747),(.083,.953),(.923,.953),(.924,.917),(.097,.907)],ink)


def rhone(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.path([(.116,.134),(.071,.064),(.033,.173),(.012,.471),(.02,.721),
            (.047,.898),(.099,.891),(.112,.769)],IVORY,.059)
    q.type('rp',.063,.427,.081,.357,'fast',IVORY)
    q.type('RHÔNE-POULENC',.575,.517,.826,.744,'fast',IVORY)


def viel(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.type('VIEL',.544,.231,.659,.425,'regular',IVORY)
    q.type('& CIE',.5,.636,.893,.349,'regular',IVORY)
    q.type('FINANCE',.523,.922,.676,.094,'condensed',IVORY)


def camel_lotus(b,x,y,w,h,ink=BLUE):
    q=Patch(b,x,y,w,h)
    q.path([(.265,.831),(.738,.831),(.823,.919),(.121,.914)],ink)
    camel(b,x,y-h*.09,w*.818,h*.848,ink)
    b.word('LOTUS',x,y+h*.479,w*.621,h*.089,'bold',ink)


def lotus_disc(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.oval(.5,.501,.5,.5,'#155432')
    q.oval(.5,.501,.466,.458,'#E8CE4B')
    q.path([(.115,.599),(.201,.375),(.446,.177),(.55,.189),(.829,.408),
            (.884,.646),(.789,.731),(.278,.733)],'#144B34')
    q.type('A',.503,.356,.281,.373,'serif',IVORY)
    q.type('LOTUS',.501,.615,.612,.153,'bold',IVORY)


def diavia(b,x,y,w,h,ink=INK):
    q=Patch(b,x,y,w,h)
    q.type('Diavia',.586,.524,.787,.798,'fast',ink)
    q.rect(.026,.294,.15,.907,RED)
    q.rect(.057,.082,.108,.97,'#2E7D59')
    q.rect(.006,.373,.163,.542,IVORY)


def glass(b,x,y,w,h,label='AUTOGLASS',ink=INK):
    q=Patch(b,x,y,w,h)
    for k,color in enumerate(('#F9D438','#F59F20','#E45620','#D42C2E','#BA1725')):
        x0=.047+k*.15
        pts=[(x0,.5),(x0+.055,.032),(x0+.187,.032),(x0+.132,.5)]
        if k==4:
            pts[2]=(.975,.032)
        q.path(pts+pts[:1],IVORY,.048)
        q.path(pts,color)
    q.type(label,.498,.774,.961,.34,'bold',ink,IVORY,5)


def osama(b,x,y,w,h,ink=INK):
    q=Patch(b,x,y,w,h)
    q.type('osama',.386,.606,.701,.597,'italic',ink)
    q.path([(.747,.503),(.865,.061),(.999,.503),(.865,.922)],INK)
    q.path([(.802,.503),(.865,.273),(.935,.503),(.865,.734)],RED)


def shell(b,x,y,w,h):
    from math import pi, cos, sin
    q=Patch(b,x,y,w,h)
    yellow='#FFDC32'
    red='#CA201E'
    # Concha de nueve nervios con articulación rectangular en la base.
    outer=[(.499-.493*cos(i*pi/42),.521-.509*sin(i*pi/42)) for i in range(43)]
    q.path(outer+[(.977,.653),(.833,.775),(.791,.941),(.574,.941),
                  (.5,.991),(.432,.941),(.201,.941),(.171,.786),(.023,.663)],red)
    inner=[(.5-.425*cos(i*pi/36),.527-.452*sin(i*pi/36)) for i in range(37)]
    q.path(inner+[(.914,.589),(.779,.742),(.731,.865),(.256,.865),
                  (.213,.739),(.086,.608)],yellow)
    for k in range(1,9):
        a=(k-.421)*pi/8.14
        xt=.501-.436*cos(a)
        yt=.53-.461*sin(a)
        q.path([(xt-.028,yt),(xt+.022,yt),(.493-.196*cos(a),.833)],red)


def tag(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    q.path([(.079,.188),(.914,.006),(.718,.574),(.661,.33),(.51,.349),
            (.508,.788),(.423,.932),(.355,.386),(.199,.395)],ink)
    q.path([(.287,.124),(.565,.052),(.511,.163),(.282,.168)],ink)


def mclaren_crest(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.path([(.44,.003),(.92,.398),(.537,.398),(.117,.044)],IVORY)
    q.path([(.849,.003),(.933,.247),(.489,.789),(.146,.797)],IVORY)
    q.oval(.841,.381,.149,.139,'#F35324')
    q.type('McLAREN',.5,.922,.957,.119,'bold',IVORY)


def chevrons(b,x,y,w,h,ink=INK,red=RED):
    q=Patch(b,x,y,w,h)
    q.rect(0,.01,1,.987,IVORY)
    q.type('Marlboro',.497,.515,.605,.829,'serif',ink)
    for x0 in (.014,.829):
        q.path([(x0,.006),(x0+.157,.006),(x0+.157,.819),
                (x0+.078,.488),(x0,.819)],red)


def scm(b,x,y,w,h,ink=IVORY,inline=False):
    q=Patch(b,x,y,w,h)
    q.oval(.108,.403,.094,.341,ink)
    col=b.sample(x+.23*w,y-.07*h)
    q.path([(.071,.679),(.163,.132),(.121,.606),(.199,.653)],col)
    q.type('scm',.496 if inline else .604,.386,.524 if inline else .746,
           .631,'regular',ink)
    if inline:
        q.type('group',.889,.583,.21,.328,'regular',ink)
    else:
        q.type('group',.779,.865,.359,.206,'bold',ink)


def simod(b,x,y,w,h,ink=INK):
    q=Patch(b,x,y,w,h)
    q.type('SIMOD',.506,.517,.918,.824,'fast',ink)
    q.path([(.066,.075),(.295,.078),(.436,.547),(.401,.735)],ink)


def moneytron(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    q.type('MONEYTRON',.496,.523,.986,.861,'serif',ink)
    q.rect(.637,.12,.805,.181,ink)


def sirena(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.type('SIRENA',.5,.475,.774,.796,'narrow','#2469A0')
    q.path([(.062,.886),(.031,.507),(.062,.104)],RED,.073)
    q.path([(.923,.056),(.958,.522),(.923,.937)],RED,.069)


def xp(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    q.path([(.079,.014),(.242,.014),(.374,.234),(.291,.396)],ink)
    q.path([(.013,.971),(.516,.023),(.654,.023),(.164,.971)],ink)
    q.path([(.313,.649),(.392,.483),(.642,.963),(.461,.963)],ink)
    q.path([(.583,.224),(.721,.014),(.712,.974),(.573,.964)],ink)
    q.path([(.758,.027),(.851,.03),(.953,.103),(.983,.292),(.969,.486),
            (.883,.625),(.751,.648),(.751,.438),(.824,.431),(.85,.292),
            (.816,.221),(.757,.22)],ink)


def parcels(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.type('P A R C E L S',.494,.234,.944,.428,'condensed',ink)
    q.type('E X P R E S S',.494,.771,.944,.429,'condensed',ink)


def yamaha(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.type('YAMAHA',.5,.465,.952,.838,'narrow',ink)


def toshiba(b,x,y,w,h,ink=RED):
    q=Patch(b,x,y,w,h)
    q.type('TOSHIBA',.498,.441,.976,.796,'black',ink)
    q.rect(.034,.931,.966,.97,ink)


def elf(b,x,y,w,h,ink=IVORY,lozenge=False):
    q=Patch(b,x,y,w,h)
    if lozenge:
        q.path([(.008,.469),(.156,.019),(.318,.509),(.167,.981)],'#1963A7')
        q.path([(.166,.098),(.235,.488),(.165,.897),(.101,.49)],RED)
    q.type('elf',.68 if lozenge else .501,.497,.634 if lozenge else .963,
           .938,'black',ink)


def autopolis(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    q.type('AUT',.186,.568,.358,.652,'black',ink)
    q.type('POLIS',.817,.568,.362,.652,'black',ink)
    q.oval(.504,.488,.151,.481,ink)
    q.oval(.506,.488,.076,.238,'#DC2824')


def benetton_word(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    q.type('benetton',.499,.672,.983,.591,'regular',ink)
    for x0 in (.045,.568,.638):
        q.rect(x0,.017,x0+.015,.411,ink)


def italiya(b,x,y,w,h,pink,navy):
    # 伊太利屋. Cada ideograma ocupa una placa rosa inclinada. Se construyen
    # los trazos por separado para prescindir de la cobertura CJK de Arial.
    q=Patch(b,x,y,w,h)
    for k in (0,1,2):
        q.rect(.003,.084+.289*k,.123,.343+.289*k,pink)
        q.rect(.874,.084+.289*k,.997,.343+.289*k,pink)
    chars=[
        [[(.351,.045),(.073,.608)],[(.231,.337),(.211,.938)],
         [(.432,.108),(.872,.112),(.872,.592),(.379,.592)],
         [(.333,.344),(.982,.344)],[(.592,.081),(.59,.673),(.421,.932)]],
        [[(.083,.328),(.939,.328)],[(.482,.059),(.464,.393),(.321,.679),(.075,.852)],
         [(.531,.347),(.672,.651),(.923,.864)],[(.469,.712),(.583,.923)]],
        [[(.097,.168),(.484,.078)],[(.054,.348),(.508,.348)],[(.294,.129),(.281,.949)],
         [(.278,.364),(.079,.743)],[(.316,.381),(.499,.612)],[(.612,.203),(.608,.714)],
         [(.854,.081),(.861,.843),(.719,.913)]],
        [[(.059,.922),(.19,.587),(.187,.086),(.904,.086),(.879,.268),(.22,.269)],
         [(.253,.383),(.938,.383)],[(.497,.39),(.34,.568),(.836,.543),(.779,.44)],
         [(.589,.564),(.581,.902)],[(.319,.716),(.868,.709)],[(.208,.901),(.951,.892)]]]
    for i, strokes in enumerate(chars):
        def loc(pt):
            u,v=pt
            return .089+.184*i+.176*u+.056*(1-v),.066+.884*v
        q.path([loc(pt) for pt in ((0,0),(1,0),(1,1),(0,1))],pink)
        for stroke in strokes:
            q.path([loc(pt) for pt in stroke],navy,.083)


def capa(b,x,y,w,h,red=RED):
    q=Patch(b,x,y,w,h)
    q.type('CAPA',.512,.343,.928,.642,'fast',red)
    q.type('DYE   STUFFS',.496,.866,.895,.204,'bold',red)


def marelli(b,x,y,w,h,ink=BLUE,weber=True):
    q=Patch(b,x,y,w,h)
    q.type('MAGNETI',.498,.159 if weber else .238,.961,.288 if weber else .465,'black',ink)
    q.type('MARELLI',.498,.478 if weber else .748,.963,.297 if weber else .455,'black',ink)
    if weber:
        q.type('WEBER',.501,.839,.837,.286,'bold','#D1302C')


def carta_si(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    q.path([(.062,.04),(.938,.04),(.975,.12),(.976,.86),(.913,.971),
            (.087,.968),(.018,.888),(.016,.14),(.062,.04)],ink,.035)
    q.type('CartaSì',.504,.533,.881,.648,'serif',ink)


def lucchini_white(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    for k in range(3):
        start=.014+.052*k
        q.path([(start,.02),(start,.784-.171*k),(.241,.784-.171*k)],IVORY,.041)
    q.rect(.165,.008,.201,.361,IVORY)
    q.rect(.222,.008,.254,.361,IVORY)
    q.type('Lucchini',.636,.376,.701,.714,'narrow',IVORY)
    q.type('H I G H   P E R F O R M A N C E   S T E E L',.5,.937,.946,.082,'bold',IVORY)


def fineco_inline(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.rect(.018,.08,.157,.915,IVORY)
    q.path([(.022,.081),(.15,.081),(.022,.908)],BLUE)
    q.type('FINECO',.599,.523,.792,.812,'serif',IVORY)


def brooksfield(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    q.type('Brooksfield',.506,.213,.984,.409,'serif',ink)
    q.path([(.377,.938),(.415,.886),(.444,.641),(.495,.529),(.488,.805),
            (.617,.876),(.612,.741),(.652,.666),(.621,.891),(.493,.982)],ink)


def ferrari_suppliers(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h,reflect=True)
    for k,item in enumerate(('MAGNETI','MARELLI','WEBER')):
        q.type(item,.803,.153+.309*k,.356,.277,'bold' if k<2 else 'black',ink)
    q.path([(.296,.467),(.588,.291)],ink,.054)
    q.path([(.291,.936),(.572,.798)],ink,.047)
    q.type('arexons',.438,.611,.279,.271,'fast',ink)
    q.type('SKF',.147,.804,.237,.251,'bold',ink)


def ferrari_peak(b,x,y,w,h,driver,red=RED):
    q=Patch(b,x,y,w,h)
    q.rect(0,0,1,1,IVORY)
    q.path([(.026,.753),(.026,.034),(.971,.034),(.971,.762),(.512,.48)],red)
    q.type(driver,.494,.243,.719,.201,'bold',IVORY)
    q.type('Marlboro',.493,.789,.92,.339,'serif',INK)


def glass_band(b,x,y,w,h,label='AUTOGLASS'):
    q=Patch(b,x,y,w,h,reflect=True)
    q.path([(0,.924),(.062,.127),(.994,.067),(.997,.937)],IVORY)
    for k,color in enumerate(('#F9D438','#F59F20','#E45620','#D42C2E','#BA1725')):
        left=.062+k*.051
        q.path([(left,.834),(left+.041,.239),(left+.081,.239),(left+.041,.834)],color)
    q.type(label,.657,.502,.623,.525,'bold','#C32F37')


def burago(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.rect(.003,.002,.999,.987,'#F1AC25')
    q.rect(.02,.041,.978,.942,INK)
    q.oval(.132,.509,.105,.398,'#D82520')
    q.type('b',.131,.433,.147,.798,'bold',IVORY)
    q.type('urago',.642,.543,.681,.602,'bold',IVORY)


def geo(b,x,y,w,h,ink=INK,vertical=False):
    # Tres letras romboidales enlazadas del rótulo japonés. Los dos
    # primeros rombos tienen una entrada abierta y un tramo interior.
    q=Patch(b,x,y,w,h)
    for k in range(3):
        cx=.189+.311*k
        shape=[(.045,.306),(0,.437),(-.176,0),(0,-.441),(.163,0)]
        if k==0:
            shape=[(.042,.347),(0,.437),(-.177,0),(0,-.441),(.077,-.244)]
        if k==1:
            shape.extend([(.068,.262),(-.021,.067)])
        if k==2:
            shape.extend([(.045,.306)])
        strokes=[shape]
        if k==0:
            strokes.append([(-.018,.132),(.059,-.074),(.143,.117)])
        for stroke in strokes:
            pts=[(cx+u,.5+v) for u,v in stroke]
            if vertical:
                pts=[(1-v,u) for u,v in pts]
            q.path(pts,ink,.047 if vertical else .108)


def lamborghini_chrysler(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    q.type('Lamborghini',.493,.253,.929,.413,'italic',ink)
    q.path([(.021,.692),(.084,.526),(.178,.597),(.196,.849),
            (.116,.984),(.029,.89)],ink)
    q.type('CHRYSLER',.591,.769,.765,.361,'bold',ink)


def tdk(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    q.path([(.036,.711),(.135,.102),(.259,.731),(.036,.711)],ink,.139)
    q.type('TDK',.637,.488,.643,.773,'bold',ink)


def united_britain(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.rect(0,0,1,1,'#153371')
    for end in (0,1):
        q.path([(0,end),(1,1-end)],IVORY,.206)
        q.path([(0,end),(1,1-end)],'#B12636',.082)
    q.rect(.395,0,.605,1,IVORY)
    q.rect(0,.334,1,.666,IVORY)
    q.rect(.434,0,.57,1,RED)
    q.rect(0,.397,1,.603,RED)


def kidland(b,x,y,w,h,ink=BLUE):
    q=Patch(b,x,y,w,h)
    q.type('KiD LaND',.491,.448,.973,.601,'regular',ink)
    q.type('P A R K',.524,.862,.354,.167,'bold',ink)


def scaini(b,x,y,w,h,ink=INK):
    q=Patch(b,x,y,w,h)
    for k in range(3):
        q.path([(.073+.068*k,.971),(.122+.068*k,.04)],'#B91C37',.107)
    q.type('SCAINI',.664,.562,.629,.487,'black',ink)


def monteverdi(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    q.type('M O N T E V E R D I',.495,.568,.988,.721,'regular',ink)
    q.path([(.356,.069),(.417,.131),(.429,.091),(.397,.018)],ink)


def montemuseum(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    q.rect(.006,.161,.989,.202,'#D21C37')
    q.rect(.006,.099,.376,.122,ink)
    q.rect(.436,.099,.989,.122,ink)
    q.path([(.358,.053),(.397,.018),(.436,.053),(.392,.119)],ink)
    monteverdi(b,x,y-h*.104,w*.961,h*.311,ink)
    q.type('A U T O M U S E U M',.579,.651,.781,.132,'bold',ink)
    q.type('B I N N I N G E N   ·   B A S E L',.571,.865,.758,.126,'bold',ink)
    q.rect(.018,.561,.139,.811,RED)
    q.rect(.069,.584,.091,.784,ink)
    q.rect(.036,.655,.119,.713,ink)


def spal(b,x,y,w,h,ink='#AB1A28'):
    q=Patch(b,x,y,w,h)
    q.rect(.099,0,.901,1,IVORY)
    for u in (.099,.901):
        q.oval(u,.504,.093,.494,IVORY)
    q.path([(.063,.831),(.115,.768),(.159,.211),(.215,.15)],ink,.051)
    q.type('SPAL',.56,.516,.701,.716,'black',ink)


def nippon_shinpan(b,x,y,w,h,red='#C52D3C'):
    q=Patch(b,x,y,w,h)
    q.rect(.019,.007,.981,.65,IVORY)
    q.oval(.5,.639,.478,.359,IVORY)
    q.rect(.043,.024,.956,.636,red)
    q.oval(.501,.638,.456,.338,red)
    q.type('Nippon Shinpan',.498,.159,.851,.099,'serif',IVORY)
    q.oval(.493,.611,.36,.267,IVORY)
    q.oval(.496,.612,.189,.137,red)
    q.rect(.591,.573,.868,.646,red)


def essilor(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.type('essilor',.492,.502,.977,.652,'regular',ink)
    q.path([(.09,.962),(.245,.879),(.494,.834),(.759,.848),(.936,.909)],ink,.018)
    q.oval(.677,.137,.031,.087,ink)


def maple(b,x,y,w,h,red=RED,edge=IVORY):
    q=Patch(b,x,y,w,h)
    half=[(.499,.03),(.384,.267),(.282,.198),(.319,.503),(.16,.337),
          (.137,.431),(.015,.399),(.093,.622),(.04,.667),(.301,.791),
          (.267,.916),(.474,.862),(.466,.996)]
    pts=half+[(1-x,y) for x,y in reversed(half)]
    q.path(pts+pts[:1],edge,.061)
    q.path(pts,red)


def labatt(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    for u,v in ((.224,.317),(.765,.321),(.36,.237),(.641,.234)):
        q.oval(u,v,.117,.156,ink)
        q.oval(u,v,.104,.138,'#90743D')
        q.oval(u,v,.088,.12,'#442F18')
        q.oval(u,v,.077,.102,'#B09149')
        q.oval(u,v,.038,.057,'#96753D')
    maple(b,*q.point(.495,.258),w*.347,h*.443)
    q.type("Labatt's",.498,.755,.949,.462,'serif',ink)
