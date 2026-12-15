"""Tyrrell. Del morro suspendido del 020 al largo pico del 023."""
from paint.classic.craft import text, field, stripe, circle_e
from paint.classic.marks import Patch, IVORY, RED, BLUE, bp, honda, gy, number, box
from paint.classic.partners import elf, essilor, shell, yamaha


def braun(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.type('BR',.186,.556,.381,.838,'narrow',ink)
    q.type('A',.486,.497,.176,.971,'narrow',ink)
    q.type('UN',.786,.556,.393,.838,'narrow',ink)


def club(b,x,y,w,h,ink):
    text(b,'CLUB',x,y-h*.246,w*.903,h*.411,ink,'black')
    text(b,'ANGLE',x,y+h*.258,w,h*.382,ink,'black')


def circlek(b,x,y,w,h,red):
    q=Patch(b,x,y,w,h)
    q.rect(0,0,1,1,red)
    q.oval(.499,.497,.451,.455,IVORY)
    q.type('K',.488,.496,.527,.646,'black',red)


def cabin(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.type('CABIN',.491,.501,.967,.83,'serif',IVORY)
    q.rect(.034,.952,.968,.988,IVORY)


def honda020(b,p,d,c):
    white,grey,red,coal=d.art['colors']
    if p=='pod':
        b.clear(grey)
        text(b,'CALBEE',.677,.442,.238,.186,white,'narrow')
        b.rect(.054,.957,1,1,coal)
    elif p=='cover':
        b.clear(grey)
        braun(b,.646,.465,.437,.307,white)
        text(b,'PIAA',.789,.203,.168,.085,white,'black')
        field(b,[(0,.82),(.754,.753),(1,.721)],white)
        text(b,'HONDA',.709,.843,.268,.067,grey,'serif')
    elif p in ('tub','cockpit'):
        b.clear(grey)
        path=[(0,.412),(.395,.431),(.598,.399),(.791,.402),(1,.481)]
        field(b,path,white,True)
        stripe(b,path,.029,red)
        if p=='tub':
            number(b,d.number,.125,.496,.192,.191,white,'bold')
        else:
            text(b,'EPSON',.523,.267,.683,.217,grey)
    elif p=='nose':
        b.clear(white)
        for x in (.035,.961):
            b.rect(x,0,x+.012,.985,red)
        circlek(b,.502,.123,.331,.074,red)
        text(b,'EPSON',.5,.272,.594,.039,BLUE)
        honda(b,.497,.342,.312,.063,BLUE)
        text(b,'HONDA',.503,.393,.363,.022,BLUE,'serif')
        text(b,'PIAA',.505,.448,.419,.043,BLUE,'black')
        shell(b,.496,.554,.417,.093)
        text(b,'Shell',.501,.629,.454,.034,red)
        number(b,d.number,.498,.761,.723,.133,BLUE)
        text(b,'Tyrrell',.499,.896,.443,.037,grey,'fast')
    elif p=='frontEnd':
        b.clear(white)
        essilor(b,.402,.69,.623,.213,grey)
    elif p in ('frontWing','frontFlap'):
        b.clear(white if p=='frontFlap' else coal)
        return True
    elif p=='rearEnd':
        b.clear(coal)
        gy(b,.486,.142,.672,.074,white)
        circlek(b,.503,.451,.54,.381,red)
    elif p in ('flap','flapRear'):
        b.clear(coal)
        braun(b,.505,.415,.558,.623,white)
        text(b,'T Y R R E L L',.5,.842,.537,.143,white,'bold')


def yamaha020(b,p,d,c):
    ilmor=d.year==1992
    new=d.id.endswith('021')
    navy,white,red,coal=d.art['colors']
    if p=='pod':
        b.clear(navy)
        if ilmor:
            club(b,.827,.531,.214,.361,white)
        else:
            text(b,'Tyrrell',.776,.537,.283,.187,white,'fast')
        b.rect(.091,.956,1,1,coal)
    elif p=='cover':
        b.clear(navy)
        if not ilmor:
            field(b,[(.193,1),(.438,.271),(.562,0),(1,0)],red)
            cabin(b,.721,.328,.353,.152)
        else:
            text(b,'Tyrrell',.672,.339,.451,.231,white,'fast')
        field(b,[(0,.851),(.143,.613),(.347,.529),(.89,.51),(1,.516)],white)
        if ilmor:
            text(b,'CALBEE',.754,.705,.233,.136,red,'narrow')
            text(b,'Mastrotto',.487,.706,.211,.073,navy,'serif')
            elf(b,.251,.719,.147,.097,navy)
        else:
            text(b,'CALBEE',.752,.697,.221,.123,red,'narrow')
            yamaha(b,.376,.701,.242,.112,navy)
            bp(b,.558,.689,.077,.139)
    elif p in ('tub','cockpit'):
        b.clear(navy)
        if ilmor or new:
            edge=[(0,.391),(.323,.349),(.547,.314),(.762,.225),(1,.198)]
            if ilmor:
                edge=[(0,.589),(.412,.511),(.746,.526),(1,.571)] if p=='cockpit' else [
                    (0,.383),(.371,.456),(.53,.441),(.801,.364),(1,.339)]
            if p=='tub' and new:
                edge=[(0,.409),(.157,.326),(.255,.186),(.352,0),(.374,0)]
            field(b,edge,white,True)
        if p=='tub':
            number(b,d.number,.131,.632 if ilmor else .521,.143 if ilmor else .183,.193,white)
            if ilmor:
                text(b,'ILMOR',.142,.232,.119,.052,navy)
            else:
                b.path([(.073,.986),(.487,.883),(1,.696),(1,.778),(.324,1)],white)
    elif p=='nose':
        b.clear(white if ilmor else navy)
        if new:
            b.path([(0,0),(1,0),(1,.364),(.777,.249),(.5,.223),(.246,.251),(0,.364)],white)
        number(b,d.number,.499,.593 if ilmor else .694,.657,.146,navy if ilmor else white)
        if ilmor:
            elf(b,.5,.787,.587,.089,navy)
        else:
            text(b,'Tyrrell',.501,.866,.438,.03,white,'fast')
    elif p=='frontEnd':
        b.clear(white)
        if not ilmor:
            text(b,'AUTODESK',.391,.693,.66,.146,navy,'serif')
    elif p in ('frontWing','frontFlap'):
        b.clear(navy if ilmor else coal)
        if p=='frontWing':
            gy(b,.414,.731,.692,.141,white)
        elif not ilmor:
            b.path([(0,.239),(.83,.065),(.986,.772),(.936,1),(.018,1)],red)
            cabin(b,.45,.539,.648,.379)
        return True
    elif p=='rearEnd':
        b.clear(coal)
        gy(b,.422,.58,.619,.073,white)
        if not ilmor:
            club(b,.487,.324,.536,.186,white)
    elif p in ('flap','flapRear'):
        b.clear(coal)
        if new:
            text(b,'Tyrrell',.501,.489,.699,.697,white,'fast')


def metal(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.path([(.371,.793),(.511,.063),(.582,.061),(.462,.869)],'#E01522')
    q.type('FONDMETAL',.496,.535,.972,.47,'black',IVORY)


def mild(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.type('MILD SEVEN',.493,.541,.979,.703,'serif',IVORY,'#253E7A',2)
    q.path([(.403,.092),(.484,.006),(.568,.101)],IVORY,.041)


def korean_pod(b,x,y,w,h,ink):
    # La inscripción en dos renglones del 023, con el taegeuk como O.
    q=Patch(b,x,y,w,h)
    q.type('K',.095,.291,.201,.431,'serif',ink)
    q.oval(.269,.288,.089,.224,ink)
    q.path([(.18,.288),(.192,.182),(.224,.105),(.268,.063),(.312,.103),
            (.343,.173),(.358,.294),(.338,.341),(.302,.299),(.275,.246),
            (.242,.321),(.227,.349),(.204,.35)],RED)
    q.path([(.181,.291),(.198,.34),(.234,.322),(.268,.248),
            (.293,.255),(.334,.332),(.356,.287)],IVORY,.043)
    q.type('REAN',.677,.284,.638,.426,'serif',ink)
    q.type('AIR',.246,.788,.483,.426,'serif',ink)


def tyrrell94(b,p,d,c):
    white,blue,sky,navy=d.art['colors']
    nokia=d.year==1995
    if p=='pod':
        b.clear(white)
        if nokia:
            korean_pod(b,.373,.459,.311,.38,navy)
            club(b,.815,.598,.224,.34,navy)
        else:
            club(b,.729,.672,.211,.266,BLUE)
        b.rect(.13,.947,.996,1,navy)
    elif p=='deck':
        b.clear(white)
        if nokia:
            b.path([(0,0),(.809,0),(.924,.603),(1,.874),(1,0)],blue)
            b.rect(.782,.139,.93,.87,blue)
            text(b,'NOKIA',.858,.507,.249,.172,white,'bold',90)
    elif p=='cover':
        b.clear(white)
        if nokia:
            edge=[(0,.751),(.314,.74),(.594,.704),(.786,.697),(1,.689)]
            field(b,edge,blue,True)
            stripe(b,edge,.035,sky)
            text(b,'NOKIA',.661,.437,.51,.176,white,'bold',13)
            yamaha(b,.356,.828,.234,.118,navy)
            circle_e(b,.899,.568,.052,.098)
        else:
            edge=[(0,.498),(.392,.437),(.713,.421),(1,.416)]
            field(b,edge,blue,True)
            mild(b,.682,.302,.479,.173)
            text(b,'Calbee',.731,.618,.279,.177,'#C72C3A','fast')
            yamaha(b,.419,.642,.269,.131,BLUE)
    elif p=='sill':
        b.clear(white)
        if nokia:
            number(b,d.number,.097,.509,.158,.281,navy)
            text(b,'HOXSIN',.547,.487,.303,.105,navy,'narrow')
            text(b,'FUTURES',.547,.599,.301,.067,navy,'narrow')
            b.rect(.718,.476,1,.592,RED)
            text(b,'Apan 777',.859,.536,.262,.074,white,'fast')
            for i in range(3):
                x=.195+.039*i
                b.path([(x,.596),(x+.065,.425),(x+.112,.425),(x+.041,.63)],RED)
        else:
            number(b,d.number,.51,.506,.328,.367,navy)
    elif p in ('tub','cockpit'):
        b.clear(white)
        if nokia:
            path=[(0,.564),(.23,.626),(.41,.613),(.65,.502),(.823,.296),(1,.237)]
            field(b,path,blue,True)
            stripe(b,path,.038,sky)
            if p=='cockpit':
                mild(b,.483,.362,.693,.213)
                b.path([(.117,0),(.882,0),(.661,.134),(.219,.185)],sky)
                b.path([(.084,0),(.084,.464),(.137,.524),(.722,.524),
                        (.813,.49),(.892,.401),(.944,.257),(.977,0)],white,.019)
        elif p=='tub':
            text(b,'Calbee',.148,.374,.163,.083,'#C72C3A','fast')
    elif p=='nose':
        b.clear(blue if nokia else white)
        if nokia:
            mild(b,.502,.218,.647,.063)
            yamaha(b,.496,.358,.622,.042,white)
            number(b,d.number,.495,.503,.617,.13,white)
            b.rect(0,.639,1,.682,sky)
            bp(b,.498,.796,.397,.077)
        else:
            yamaha(b,.503,.301,.591,.049,'#C72C3A')
            number(b,d.number,.499,.493,.639,.13,BLUE)
            bp(b,.5,.711,.458,.097)
            gy(b,.502,.819,.329,.024,navy)
    elif p=='frontEnd':
        b.clear(white)
        if not nokia:
            text(b,'Autodesk',.414,.743,.584,.141,navy,'serif')
    elif p in ('frontWing','frontFlap'):
        b.clear(white)
        if p=='frontWing':
            b.rect(0,.51,1,1,navy)
            metal(b,.5,.748,.746,.334)
        return True
    elif p=='rearEnd':
        b.clear(navy)
        metal(b,.495,.307,.829,.264)
        gy(b,.429,.57,.566,.069,white)
    elif p in ('flap','flapRear'):
        b.clear(navy)
        if nokia:
            text(b,'FONDMETAL',.498,.519,.926,.672,white,'black')
