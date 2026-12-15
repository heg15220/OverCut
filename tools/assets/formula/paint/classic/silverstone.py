"""Cuatro trazados de Jordan con la onda de Sasol y la cola Peugeot."""
from paint.classic.craft import text, field, stripe
from paint.classic.marks import Patch, IVORY, INK, gy, number, box
from paint.classic.partners import osama
from paint.classic.faenza import beta
from paint.classic.woking import lion


def sasol(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.path([(.202,.091),(.052,.095),(.022,.172),(.023,.367),(.044,.445),(.167,.456),
            (.189,.516),(.188,.759),(.16,.914),(.001,.918)],ink,.103)
    q.path([(.23,.944),(.316,.095),(.341,.094),(.409,.923)],ink,.111)
    q.path([(.614,.091),(.472,.095),(.443,.18),(.44,.381),(.464,.445),
            (.575,.448),(.608,.521),(.614,.752),(.588,.914),(.428,.919)],ink,.103)
    q.path([(.674,.131),(.82,.122),(.82,.904),(.674,.904),(.674,.121)],ink,.109)
    q.path([(.872,.039),(.87,.899),(.994,.899)],ink,.117)


def unipart(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.type('UNIPART',.5,.356,.94,.561,'black',ink)
    q.rect(.034,.734,.982,.833,ink)
    q.rect(.034,.899,.982,.966,ink)


def arisco(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.type('ARISCO',.487,.452,.946,.769,'black',ink)
    q.path([(.026,.966),(.535,.859),(.731,.943),(.936,.862)],ink,.034)


def jordan92(b,p,d,c):
    early=d.year==1992
    latest=d.year==1994
    blue=d.art['colors'][0]
    white=d.art['colors'][1] if early else IVORY if latest else d.art['colors'][2]
    sky=d.art['colors'][2] if early else d.art['colors'][1] if latest else '#80C9D7'
    red='#D52C39' if early else d.art['colors'][2 if latest else 1]
    coal=d.art['colors'][3]
    if p=='pod':
        b.clear(white)
        if latest:
            path=[(0,.468),(.24,.751),(.321,.779),(.439,.641),(.556,.435),
                  (.674,.283),(.784,.204),(.89,.197),(1,.201)]
            stripe(b,path,.03,blue)
            field(b,path,sky,True)
            field(b,[(0,.149),(.175,.498),(.299,.526),(.503,.276),
                     (.649,.129),(.779,.057),(1,.038)],blue,True)
            text(b,'GEAR',.367,.323,.126,.069,white)
            arisco(b,.746,.593,.397,.38,'#AE252A')
            text(b,'GRUPO DE SAO PAULO',.736,.861,.267,.039,blue)
            b.rect(0,.914,1,1,coal)
            unipart(b,.464,.832,.171,.089,blue)
        else:
            path=[(0,0),(.122,.196),(.349,.321),(.598,.176),(.714,.109),(1,.138)]
            field(b,path,sky,True)
            stripe(b,path,.035,blue)
            text(b,'BARCLAY',.677,.512,.457,.422,'#642039','serif')
            b.path([(.091,1),(.264,.51),(.49,.859),(.77,1)],'#D8D2BB')
            b.rect(0,.941,1,1,coal)
    elif p=='deck':
        b.clear(blue)
        path=[(0,.371),(.144,.159),(.283,.172),(.354,.277),(.481,.557),
              (.613,.661),(.768,.674),(.942,.445),(1,.482)]
        field(b,path,sky)
        stripe(b,path,.038,white)
        if latest:
            text(b,'UNIPART',.708,.82,.253,.088,blue)
        else:
            text(b,'YAMAHA' if early else 'ULIVETO',.333,.4,.27,.078,white)
    elif p=='cover':
        b.clear(blue)
        path=[(.392,.011),(.682,.137),(.926,.228),(.991,.369)]
        field(b,path,red if not latest else coal,True)
        stripe(b,path,.033,white)
        sasol(b,.627,.454,.504 if latest else .46,.219,IVORY)
        if early:
            text(b,'YAMAHA',.355,.724,.191,.069,white)
        elif latest:
            text(b,'GLASS MEDIC',.761,.099,.281,.073,'#EBC83E')
            text(b,'YEOMAN POLYMERS',.476,.631,.252,.038,IVORY,'serif')
            text(b,'GOLDEN MOTORS',.279,.662,.164,.038,IVORY)
            field(b,[(.511,1),(.771,.786),(1,.738)],'#126042')
            stripe(b,[(.511,.97),(.771,.756),(1,.708)],.03,sky)
        else:
            arisco(b,.846,.151,.163,.059,white)
            text(b,'YEOMAN POLYMERS',.597,.705,.344,.068,IVORY,'serif')
    elif p=='cockpit':
        b.clear(blue)
        b.path([(0,0),(.139,0),(.144,.247),(.203,.369),(.486,.454),
                (.706,.41),(1,.239),(1,0)],red)
        stripe(b,[(0,.251),(.208,.414),(.467,.532),(.772,.441),(1,.29)],.033,IVORY)
        if latest:
            b.rect(.016,.497,1,.727,'#176337')
            text(b,'IRELAND',.552,.602,.392,.139,white,'serif')
        else:
            osama(b,.658,.398,.281,.123,white)
    elif p=='sill':
        b.clear(white)
        if latest:
            b.path([(0,0),(1,0),(1,.57),(.761,.517),(.317,.459),(.03,.458)],sky)
            osama(b,.461,.292,.534,.142,blue)
            text(b,'Castrol',.49,.511,.407,.085,blue,'fast')
            text(b,'S.T.M.',.502,.694,.644,.183,blue)
            text(b,'A.VIDALE GROUP',.504,.851,.586,.079,blue)
    elif p=='tub':
        b.clear(blue)
        if latest:
            b.path([(0,.03),(.483,.078),(.91,.34),(1,.511),(1,0),(0,0)],red)
            stripe(b,[(0,.031),(.444,.074),(.756,.202),(.913,.339),(1,.496)],.022,white)
            b.path([(0,.255),(.352,.273),(.187,.516),(0,.558)],'#166239')
            text(b,'ARISCO',.304,.063,.151,.067,white)
            text(b,'TECNOFERRARI',.221,.218,.193,.094,IVORY,'narrow')
            text(b,'Diavia',.697,.546,.131,.074,IVORY,'fast')
        elif early:
            b.path([(0,0),(.434,0),(.292,.178),(.073,.136)],red)
            text(b,'ULIVETO',.159,.409,.187,.072,IVORY)
        else:
            b.path([(0,.436),(.186,.473),(.359,.958),(0,1)],white)
            text(b,'ULIVETO',.176,.214,.236,.092,IVORY,'serif')
            osama(b,.119,.586,.166,.11,blue)
    elif p=='nose':
        b.clear(blue)
        if early:
            b.rect(.001,0,1,.161,red)
            sasol(b,.491,.672,.683,.064,white)
        else:
            b.path([(0,0),(1,0),(1,.518),(.507,.734),(0,.538)],white)
            b.path([(.053,0),(.961,0),(.974,.474),(.5,.685),(.035,.501)],red)
            sasol(b,.501,.352,.711,.069,white)
            b.path([(0,.856),(.497,.49),(1,.863),(1,1),(0,1)],sky)
            text(b,'JORDAN',.49,.766,.502,.04,blue,'fast')
        gy(b,.493,.893,.486,.032,white if early else blue)
    elif p=='frontEnd':
        b.clear(blue)
        if early:
            osama(b,.418,.705,.637,.159,white)
        elif latest:
            text(b,'Bruno Magli',.386,.574,.51,.092,IVORY,'serif')
            text(b,'MERCATO bettella',.417,.792,.659,.084,IVORY,'fast')
        else:
            text(b,'Uliveto',.386,.586,.43,.099,IVORY,'serif')
            text(b,'Goodyear',.438,.781,.493,.087,IVORY,'fast')
    elif p in ('frontWing','frontFlap'):
        b.clear(blue if early or latest else coal)
        if p=='frontWing' and (early or latest):
            b.path([(0,.324),(.377,.338),(.721,.619),(.937,.388),(1,.322),
                    (1,1),(0,1)],sky)
        elif p=='frontFlap':
            b.path([(.018,.902),(.103,.057),(.537,.178),(.786,.734),(.807,1),(.045,1)],
                   red if not latest else sky)
            if latest:
                text(b,'FASTAR',.426,.511,.547,.271,blue,'fast')
            elif not early:
                text(b,'Globalot',.415,.511,.534,.29,IVORY)
            else:
                text(b,'ULIVETO',.399,.557,.437,.208,IVORY)
        return True
    elif p=='rearEnd':
        b.clear(blue if early or latest else coal)
        if not early:
            unipart(b,.504,.174,.768,.119,white)
        else:
            text(b,'BOSS',.513,.193,.611,.119,white,'serif')
        text(b,'Delicus' if latest else 'HART' if not early else 'JORDAN',
             .494,.33,.673,.079,white,'bold')
        number(b,d.number,.469,.606,.574,.247,white,'bold')
    elif p in ('flap','flapRear'):
        b.clear(coal if early else blue)
        sasol(b,.495,.493,.785,.685,IVORY)


def vitsan(b,x,y,w,h,ink):
    """Grafía cursiva de la banda sobre el cockpit del 195 en Spa."""
    q=Patch(b,x,y,w,h)
    q.path([(.002,.259),(.097,.25),(.076,.302),(.079,.781),(.302,.034),
            (.386,.0),(.297,.117),(.074,.92),(.027,.915),(.046,.8),(.024,.298)],ink)
    q.path([(.15,.915),(.199,.495),(.25,.492),(.209,.867),(.233,.92)],ink)
    q.oval(.127,.845,.026,.072,ink)
    q.path([(.218,.362),(.365,.29),(.401,.326),(.208,.404)],ink)
    q.path([(.39,.097),(.33,.311),(.29,.804),(.311,.862),(.359,.798),(.376,.657)],ink,.086)
    q.type('sa',.564,.683,.305,.533,'italic',ink)
    q.path([(.736,.918),(.768,.509),(.816,.509),(.803,.572),(.867,.48),
            (.903,.551),(.888,.87),(.915,.93),(.851,.921),(.865,.672),
            (.855,.592),(.8,.671),(.782,.917)],ink)
    q.path([(.774,.389),(.862,.352),(.937,.428),(.957,.566),(.94,.735),(.89,.821)],ink,.053)


def peugeot(b,p,d,c):
    white,teal,blue,coal=d.art['colors']
    yellow='#ECD335'
    red='#C62B36'
    if p=='pod':
        b.clear(white)
        field(b,[(0,.239),(.185,.347),(.273,.269),(.432,.14),(.577,.097),
                 (.735,.074),(.864,.108),(1,.212)],teal,True)
        beta(b,.784,.57,.318,.309)
        b.rect(0,.904,1,1,coal)
        text(b,'SCANIA',.352,.947,.129,.054,white,'fast')
        text(b,'CONTROL',.501,.931,.111,.032,white,'fast')
        text(b,'TECHNIQUES',.501,.969,.126,.032,white,'fast')
        unipart(b,.687,.944,.119,.078,white)
    elif p=='deck':
        b.clear(teal)
        b.path([(0,.363),(.196,.104),(.352,.117),(.491,.439),(.704,.596),
                (.838,.487),(1,.186),(1,0),(0,0)],blue)
        b.path([(.45,.412),(.601,.113),(.849,.148),(.975,.417),(.827,.628),
                (.631,.593)],yellow)
        text(b,'IRELAND',.714,.792,.253,.109,white,'serif')
    elif p=='cover':
        b.clear(blue)
        field(b,[(.363,.017),(.688,.183),(1,.283)],red,True)
        text(b,'TOTAL',.796,.143,.193,.071,white)
        b.path([(.38,.178),(.636,.172),(1,.246),(1,.553),(.321,.438)],white)
        text(b,'SERRA',.691,.358,.271,.119,INK,'serif')
        text(b,'index',.887,.45,.102,.049,INK,'italic')
        text(b,'PEUGEOT',.579,.611,.539,.186,white,'fast')
        field(b,[(0,.709),(.311,.819),(.735,.774),(1,.694)],teal)
        stripe(b,[(.213,.813),(.535,.812),(.772,.767),(1,.721)],.023,white)
        text(b,'IRELAND',.771,.846,.268,.078,white,'serif')
    elif p=='cockpit':
        b.clear(blue)
        b.path([(0,0),(.266,.304),(.716,.361),(.821,.219),(1,.117),(1,0)],white)
        vitsan(b,.581,.449,.231,.126,IVORY)
        text(b,'Marlboro',.861,.477,.187,.066,INK,'serif',0,IVORY,2)
    elif p in ('sill','tub'):
        b.clear(teal)
        if p=='sill':
            b.path([(0,.189),(.161,.346),(.341,.63),(.344,.817),(.012,.833)],white)
            text(b,'ULIVETO',.667,.539,.554,.148,white)
            osama(b,.664,.758,.371,.097,white)
        else:
            field(b,[(0,.318),(.252,.398),(.637,.286),(1,.539)],blue,True)
            b.path([(.11,0),(.457,.072),(.479,.265),(.104,.218)],yellow)
            text(b,'POLTI',.285,.168,.218,.127,red,'fast')
            b.oval(.171,.121,.023,.051,white)
            b.path([(.149,.125),(.163,.088),(.181,.129),(.174,.181)],blue,.009)
    elif p=='nose':
        b.clear(white)
        b.rect(.026,.033,.973,.168,yellow)
        text(b,'ULIVETO',.497,.233,.591,.05,blue)
        beta(b,.497,.428,.6,.078)
        box(b,'TOTAL',.506,.578,.674,.079,red,white)
        lion(b,.497,.768,.368,.095,blue)
        text(b,'PEUGEOT',.501,.864,.487,.034,blue,'serif')
    elif p=='frontEnd':
        b.clear(teal)
        text(b,'APE',.254,.488,.328,.169,white,'serif')
        text(b,'Diavia',.573,.631,.272,.098,white,'fast')
        text(b,'FUJITSU ICL',.386,.781,.578,.096,white,'serif')
    elif p in ('frontWing','frontFlap'):
        b.clear(red if p=='frontFlap' else teal)
        if p=='frontWing':
            b.rect(0,.637,1,1,yellow)
            text(b,'Uliveto',.535,.406,.418,.179,white,'italic')
        else:
            text(b,'TOTAL',.416,.427,.528,.318,white)
        return True
    elif p=='rearEnd':
        b.clear(white)
        beta(b,.511,.142,.704,.144)
        text(b,'APE',.514,.335,.613,.091,coal,'serif')
        number(b,d.number,.437,.597,.543,.251,coal,'bold')
    elif p in ('flap','flapRear'):
        b.clear(blue)
        text(b,'PEUGEOT',.498,.539,.798,.663,white,'fast')
