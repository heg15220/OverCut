"""Three distinct Ferrari packages. Austria 2020, early SF21 and launch SF-24.

The 2020 race entry has none of the black sponsorship from the Barcelona
test. The 2024 entry precedes the HP changes, including on the nose and
inside both frontal end plates. The numbers are Vettel 5, Leclerc 16/16.
"""
from livery import pin
from paint.modern.lettering import Nib
from paint.modern.marks import CARBON, PAPER, Spray, arc, icon, row, supplier, wash
from paint.modern.projection import flank
from paint.modern.scuderia import GIALLO, VERDE, badge, bank, flame, horse, nose_tip, parcel, pzero, scallop, weichai
from paint.modern.trim import nose_hardware, two_line

INK='#090B0D'


def ray_ban(b,x,y,w,h,ink=PAPER,slope=.246):
    """Calligraphic signature. Angular R and B, joined lowercase and a long y."""
    p=Nib(b,x,y,w,h,267,ink,slope)
    p.trace((4,26,3),(13,9,65,2,63,18,8),(62,32,31,53,18,61,7),
            (23,65,37,77,64,88,5))
    p.trace((26,15,4),(24,38,27,73,28,84,8))
    def loop(u,v):
        p.trace((u+21,v+3,4),(u+8,v-10,u-4,v+23,u+5,v+23,6),
                (u+12,v+23,u+19,v+9,u+22,v,4),
                (u+20,v+15,u+18,v+24,u+30,v+17,5))
    loop(60,47)
    p.trace((91,49,6),(90,72,97,77,110,47,5),(109,54,108,79,107,96,7))
    p.dot(121,48,8)
    p.trace((132,40,4),(139,14,181,-3,183,12,8),(181,24,164,37,148,42,6),
            (190,35,181,54,141,74,7))
    p.trace((141,24,5),(143,35,142,58,139,71,7))
    loop(180,45)
    p.trace((212,60,5),(220,52,219,43,222,45,6),(225,46,221,61,222,68,6),
            (228,53,238,36,240,45,6),(244,64,236,71,259,59,3))
    p.trace((250,18,2),(262,17,261,31,251,29,2),(243,27,243,21,250,18,2))


def aws(b,x,y,w,h):
    b.word('aws',x,y-h*.156,w,h*.623,'regular',PAPER,stretch=True)
    s=-1 if b.left else 1
    def q(u,v):
        return x+s*w*(u-.5),y+h*(v-.5)
    pin(b,arc(q(.034,.719),q(.312,1.012),q(.682,1.027),q(.944,.721)),
        PAPER,.065*h)
    pin(b,[q(.843,.708),q(.955,.683),q(.942,.836)],PAPER,.047*h)


def mission(b,x,y,w,h,ink):
    """Twin broken chevrons. The lower serif turns into the inverted W."""
    lead=[(.066,.008),(.198,.008),(.323,.509),(.142,.989),(.003,.989),(.194,.503)]
    cut=[(.742,.012),(.879,.012),(.989,.515),(.813,.987),(.673,.987),(.862,.519)]
    mid=[(.402,.008),(.564,.008),(.569,.257)]
    cross=[(.343,.79),(.47,.508),(.383,.242),(.517,.429),(.619,.429),
           (.654,.216),(.712,.517),(.614,.789),(.622,.602),(.476,.602)]
    icon(b,x,y,w,h,[lead,cut,mid,cross,[(1-a,1-z) for a,z in mid]],ink,upright=False)


def number(b,d,x,y,w,h):
    if d.year==2020:
        poly=[(.028,.017),(.967,.017),(.954,.233),(.351,.233),(.337,.389),
              (.783,.389),(.965,.494),(.96,.868),(.819,.978),(.186,.978),
              (.016,.876),(.016,.68),(.342,.68),(.345,.79),(.62,.79),
              (.616,.59),(.016,.585)]
        icon(b,x,y,w,h,(poly,),PAPER)
        for k,r in ((.979,.006),(.955,.004)):
            pin(b,[(x+(-1 if b.left else 1)*k*w*(u-.5),y+k*h*(v-.5))
                   for u,v in poly+poly[:1]],'#7E1526',r*h)
    elif d.year==2021:
        field=b.sample(x,y)
        low=arc((.636,.1),(.561,.327),(.509,.576),(.535,.727),13)
        arc1=arc((.535,.727),(.605,1.103),(.978,.988),(.984,.612),15)
        arc2=arc((.984,.612),(.975,.327),(.779,.347),(.713,.456),13)
        arc3=arc((.713,.456),(.762,.253),(.883,.171),(.96,.131),14)
        six=low+arc1+arc2+arc3+[(.871,.03)]
        one=[(.019,.426),(.256,.028),(.452,.027),(.398,.985),(.226,.985),
             (.292,.287),(.121,.553)]
        icon(b,x,y,w,h,(one,six),PAPER)
        b.oval(x+(-1 if b.left else 1)*.257*w,y+.173*h,.075*w,.116*h,field)
    else:
        one=[(.096,.241),(.315,.046),(.543,.046),(.374,.948),(-.008,.948),
             (.044,.745),(.231,.735),(.31,.339),(.088,.514)]
        six=arc((.972,.197),(.876,-.017),(.651,-.06),(.577,.274))
        six+=arc((.577,.274),(.495,.481),(.38,.982),(.671,.966))
        six+=arc((.671,.966),(.961,.972),(1.142,.272),(.675,.371))
        six+=arc((.675,.371),(.72,.257),(.754,.192),(.879,.312))
        base=b.sample(x,y)
        icon(b,x+.009*w,y+.009*h,w*1.06,h*1.091,(one,six),GIALLO)
        icon(b,x,y,w*.984,h*.949,(one,six),PAPER)
        b.oval(x+(-1 if b.left else 1)*w*.228,y+h*.137,.067*w,.085*h,base)


def vpower(b,x,y,w,h):
    s=-1 if b.left else 1
    scallop(b,x-s*.387*w,y,w*.183,h*.991)
    b.word('V-Power',x+s*.104*w,y+.06*h,.764*w,h*.865,'bold',PAPER,stretch=True)


def mark(b,x,y,w,h):
    s=-1 if b.left else 1
    x0=x-s*.323*w
    b.oval(x0,y,w*.152,h*.466,PAPER)
    b.oval(x0,y,w*.134,h*.373,INK)
    for i in range(3):
        dx=x-s*w*(.121-.094*i)
        pin(b,[(dx-w*.027*s,y-.365*h),(dx+w*.026*s,y+.37*h)],PAPER,.111*h)
    b.word('R',x+s*.291*w,y,w*.31,h*.92,'bold',PAPER,stretch=True)


def rosso(b,d):
    red,claret,acid,dark=d.art['colors']
    launch=d.year==2021
    if launch:
        # A soft, curved transition from wine on the rear spine into matte red
        # on the scallop. There is deliberately no straight vertical colour split.
        layer=Spray(b,claret)
        t=layer.x+.178*layer.y+.155*layer.y*layer.y
        layer.airbrush('#9E1423',layer.transition(.204,.425,t))
        layer.airbrush(red,layer.transition(.464,.705,t))
        layer.finish()
    else:
        b.clear(red)
    if b.layer=='pod':
        cut=arc((.002,.511),(.163,.671),(.671,.866),(.962,.793))
        b.path(cut+[(1,.805),(1,1),(0,1)],dark)
        if launch:
            washline=arc((.072,.359),(.204,.453),(.319,.593),(.374,.607))
            b.path(washline+[(.238,.722),(0,.737),(0,.482)],claret)
        scallop(b,.765,.626,.154,.249)
        parcel(b,.602,.693,.088,.166)
        row(b,'brembo|NGK|MARELLI|SKF|VISTA JET' if launch else 'Palantir|brembo|NGK|SKF|infor',
            .327,.811,.844,.027)
    else:
        if launch:
            mission(b,.546,.194,.241,.343,'#25BD48')
        else:
            strip=arc((.012,.392),(.176,.411),(.282,.388),(.36,.288))
            for i,tone in enumerate((INK,VERDE,PAPER)):
                pin(b,[(u,v-.011*i) for u,v in strip],tone,.019)
        number(b,d,.225,.272,.104 if launch else .06,.117)
        ray_ban(b,.397,.515,.226,.149,slope=.364)
        b.oval(.699,.208,.027,.059,PAPER)
        b.oval(.699,.208,.024,.054,red)
        b.word('E',.699,.208,.034,.054,'serif',PAPER)
        scallop(b,.739,.156,.039,.073)


def sf24(b,d):
    red,white,yellow,dark=d.art['colors']
    b.clear(red)
    if b.layer=='cowl':
        b.path([(.071,.451),(.191,.399),(.477,.399),(.665,.351),(.597,.584),
                (.553,.79),(0,1),(0,.513)],dark)
        # Leave both caps of the 16 below the sloping SF-24 fin. The
        # stripe and Santander baseline sit lower than the sail number.
        number(b,d,.226,.277,.112,.075)
        bank(b,.263,.354,.244,.056,PAPER,red)
        key=arc((.022,.439),(.137,.438),(.455,.382),(.681,.382))
        for j,tone in enumerate((yellow,white)):
            pin(b,[(u,v-.012*j) for u,v in key],tone,.013)
        b.word('ZCG',.671,.067,.067,.033,'bold',PAPER,stretch=True)
        b.oval(.665,.215,.017,.041,PAPER)
        b.oval(.665,.215,.015,.037,red)
        b.word('E',.665,.215,.018,.043,'bold',PAPER,stretch=True)
        scallop(b,.628,.287,.033,.055)
    else:
        base=arc((.117,.642),(.388,.941),(.765,.797),(1,.583))
        b.path(base+[(1,1),(0,1)],dark)
        shoulder=arc((.037,.941),(.273,.777),(.351,.547),(.619,.422))
        b.path(shoulder+[(.607,.034),(.003,.051)],dark)
        b.path(arc((.14,.137),(.361,.192),(.56,.121),(.749,.263))
               +[(1,.432),(1,0),(0,0)],red)
        # Thin yellow over white double stripe breaks outwards at the mouth.
        high=arc((.111,.435),(.253,.418),(.583,.317),(.792,.41))
        curve=arc((.792,.41),(.907,.446),(.908,.59),(.965,.699))
        for j,tint in enumerate((yellow,white)):
            pin(b,[(u-j*.015,v+j*.019) for u,v in high+curve],tint,.029)
        scallop(b,.784,.585,.133,.254,field='#FFD13A',rim='#B31724')
        two_line(b,('CEVA','L O G I S T I C S'),.633,.585,.133,.061,PAPER,'regular')
        two_line(b,('PERONI','NASTRO AZZURRO'),.633,.678,.116,.065,PAPER,'serif')
        b.word('0.0',.633,.725,.036,.021,'regular',PAPER,stretch=True)
        ray_ban(b,.456,.696,.193,.118,slope=.317)
        row(b,'brembo|NGK|MARELLI|SKF|VISTA JET',.279,.641,.819,.031)


def bonnet(b,d):
    red=d.art['colors'][0]
    b.clear(red)
    if d.year==2024:
        two_line(b,('PERONI','NASTRO AZZURRO'),.5,.047,.652,.045,PAPER,'serif')
        b.word('GENESYS',.5,.105,.65,.031,'regular',PAPER,stretch=True)
        b.rect(0,.141,1,.153,PAPER)
        b.rect(0,.154,1,.165,GIALLO)
        b.word('VGW',.5,.205,.684,.044,'bold',PAPER,stretch=True)
        b.word('P L A Y',.5,.246,.443,.022,'bold',GIALLO,stretch=True)
        number(b,d,.5,.317,.691,.097)
        nose_hardware(b,.387)
        scallop(b,.5,.481,.693,.112)
        aws(b,.5,.571,.451,.052)
        b.word('Palantir',.543,.644,.484,.033,'regular',PAPER,stretch=True)
        b.oval(.228,.639,.044,.009,PAPER)
        b.oval(.228,.639,.037,.007,red)
        supplier(b,.5,.704,.638,.037,PAPER)
        b.word('CELSIUS',.539,.762,.462,.022,'bold',PAPER,stretch=True)
        b.word('C',.24,.759,.175,.038,'fast',PAPER,stretch=True)
        flame(b,.5,.82,.22,.036,PAPER,red)
        b.word('Santander',.5,.865,.698,.034,'serif',PAPER,stretch=True)
        b.rect(.437,.929,.563,.974,GIALLO)
        horse(b,.5,.953,.079,.031)
    else:
        # The number is on the detachable forward panel, ahead of the
        # S-duct exit. Keep the 360 camera aft of the black chevrons.
        if d.year==2021:
            weichai(b,.5,.141,.624,.042,PAPER)
            mission(b,.5,.332,.625,.135,INK)
        else:
            b.word('WE RACE AS ONE',.5,.157,.527,.021,'bold',PAPER)
        nose_hardware(b,.257)
        nose_hardware(b,.517 if d.year==2021 else .544)
        if d.year==2021:
            number(b,d,.5,.591,.733,.082)
        else:
            number(b,d,.5,.607,.466,.075)
        scallop(b,.5,.707,.721,.102)
        if d.year==2020:
            b.word('HUBLOT',.5,.781,.694,.022,'bold',PAPER,stretch=True)
        b.word('Kaspersky',.5,.809 if d.year==2020 else .793,.751,.022,'bold',PAPER,stretch=True)
        pzero(b,.5,.843 if d.year==2020 else .831,.681,.026)
        b.word('MAHLE',.5,.878 if d.year==2020 else .869,.717,.024,'black',PAPER,stretch=True)
        nose_tip(b,.933,.999,.921)


def panels(b,part,d):
    red,second,_,dark=d.art['colors']
    launch=d.year==2021
    ground=d.year==2024
    if part=='frontEnd':
        b.clear(red)
        b.rect(0,.875,1,1,INK)
        if launch:
            b.word('MISSIONWINNOW.COM',.486,.609,.834,.137,'bold',INK,stretch=True)
        elif ground:
            flame(b,.378,.428,.485,.538,PAPER,red)
    elif part=='rearEnd':
        b.clear(second if launch else dark)
        if ground:
            b.path([(0,0),(1,0),(.864,.409),(.046,.415)],red)
            vpower(b,.488,.254,.587,.135)
            sign=-1 if b.left else 1
            b.word('VGW',.465-.107*sign,.514,.319,.117,'bold',PAPER,stretch=True)
            b.word('PLAY',.465+.168*sign,.513,.198,.081,'bold',GIALLO,stretch=True)
        else:
            if not launch:
                b.path([(.059,.25),(.665,.015),(.896,.011),(.812,.706),
                        (.542,.814),(.152,.707)],red)
            else:
                mission(b,.264,.478,.189,.183,INK)
                two_line(b,('MISSION','WINNOW'),.564,.478,.404,.18,INK,'fast','fast',.5)
            vpower(b,.533,.245,.618,.119)
            if not launch:
                b.word('MAHLE',.457,.626,.358,.071,'black',PAPER,stretch=True)
    elif part=='frontWing':
        if ground:
            b.clear(dark)
            b.word('HCLSoftware',.297,.73,.526,.206,'bold',PAPER,stretch=True)
            aws(b,.329,.127,.517,.146)
            # The centre opening in the first blade has one small tricolour.
            for i,ink in enumerate(('#128152',PAPER,red)):
                b.rect(.835+.05*i,.775,.885+.05*i,.878,ink)
        else:
            b.clear(red)
            b.rect(0,.717,1,1,dark)
    elif part=='frontFlap':
        b.clear(red)
        if ground:
            b.rect(0,0,.063,1,dark)
            vpower(b,.451,.532,.477,.438)
        else:
            if launch:
                two_line(b,('MISSION','WINNOW'),.436,.277,.454,.373,INK,'fast','fast',.5)
            vpower(b,.453,.719,.443,.264)
    elif part=='rearWing':
        b.clear(red if not launch else second)
        if ground:
            b.rect(0,.738,1,1,INK)
            pin(b,[(.095,.055),(.095,.606),(.904,.606),(.904,.055)],GIALLO,.028)
            pin(b,[(.087,.071),(.087,.635),(.912,.635),(.912,.071)],PAPER,.022)
    elif part=='flap':
        if ground:
            b.clear(INK)
            b.word('F e r r a r i',.5,.539,.766,.622,'serif',PAPER,stretch=True)
            b.rect(.126,.184,.871,.233,PAPER)
        else:
            b.clear(second if launch else red)
            if launch:
                mission(b,.148,.456,.149,.551,INK)
                b.word('MISSIONWINNOW',.586,.497,.682,.399,'fast',INK,stretch=True)
    elif part=='flapRear':
        b.clear(INK)
        if launch:
            b.word('MISSIONWINNOW',.5,.468,.831,.593,'fast',PAPER,stretch=True)
    else:
        return False
    return True


def ferrari(b,part,d,c):
    red,_,_,dark=d.art['colors']
    ground=d.year==2024
    if part in ('pod','cover','fin','deck'):
        flank(b,part,d,sf24 if ground else rosso,split=True)
    elif part=='nose':
        bonnet(b,d)
    elif part=='cockpit':
        b.clear(red)
        if ground:
            aws(b,.19,.367,.151,.208)
        else:
            b.word('HUBLOT' if d.year==2020 else 'RICHARD MILLE',.234,.32,
                   .25,.091,'bold',PAPER,stretch=True)
    elif part=='tub':
        b.clear(red)
        belt=arc((0,.388),(.317,.34),(.55,.48),(.735,.706))
        b.path(belt+[(.752,.778),(.561,1),(0,1)],dark)
        if ground:
            for j,tint in enumerate((PAPER,GIALLO)):
                pin(b,[(.139+j*.018,0),(.183+j*.019,.158),(.214+j*.02,.342)],tint,.044)
            b.word('RICHARD MILLE',.213,.26,.162,.083,'bold',PAPER,stretch=True)
            mark(b,.217,.481,.081,.072)
        else:
            mark(b,.192,.317,.108,.133)
            b.word('Kaspersky',.731,.273,.178,.139,'regular',PAPER,stretch=True)
            if d.year==2021:
                mission(b,.291,.179,.106,.227,INK)
        badge(b,.069,.233,.056,.284)
    elif part=='sill' and not ground:
        b.clear(INK)
        row(b,'brembo|NGK|SKF|infor',.082,.783,.528,.163)
    else:
        return panels(b,part,d)
    return True
