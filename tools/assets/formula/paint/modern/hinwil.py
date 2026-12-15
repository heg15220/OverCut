"""Hinwil entries with the anniversary edition and the first Alfa Romeo Sauber."""
from math import cos, sin, tau

from livery import pin
from paint.modern.dorsal import Fin, body_field
from paint.modern.marks import CARBON, PAPER, arc, icon, panel_seams, supplier, wash


def silanna(b, x, y, w, h, ink='#82373B', mark='#C72438'):
    direction=-1 if b.left else 1
    cx=x-direction*w*.383
    icon(b,cx,y,w*.237,h,(
        arc((.033,.368),(.041,-.174),(.748,-.034),(.834,.386))+[(1,.457),(.657,.403)],
        arc((.967,.636),(.964,1.176),(.253,1.034),(.172,.611))+[(0,.554),(.347,.601)],
    ),mark)
    b.word('Silanna',x+direction*.133*w,y,.714*w,.775*h,'regular',ink,stretch=True)


def brasil(b, x, y, w, h, ink):
    """Two interlocked navy chevrons. Keep their handedness on the left pod."""
    segments=[((0,.318),(.402,.012),(.779,.307),(.271,.683),(.51,.854),(.433,.969),
               (.065,.692),(.571,.317),(.408,.191),(.171,.38)),
              ((.263,.421),(.378,.36),(.476,.435),(.363,.509))]
    icon(b,x,y,w,h,segments+[[(1-u,1-v) for u,v in p] for p in segments],ink)


def banco(b, x, y, w, h, ink):
    s=-1 if b.left else 1
    for word,cx,width in (('Banco',.198,.404),('do',.488,.141),('Brasil',.785,.416)):
        b.word(word.upper(),x+s*w*(cx-.5),y+h*.043,w*width,.779*h,'black',ink,stretch=True)


def cnbc(b, x, y, w, h):
    for i,ink in enumerate(('#F9AB25','#ED751E','#D1083F','#603085','#1952B5','#059C52')):
        a=(i-2.5)*tau/12
        u=.372*sin(a)
        v=.489*cos(a)
        cx=x+w*(u if not b.left else -u)
        b.oval(cx,y+.057*h-h*v,w*.084,h*.097,ink)
        b.path([(x,y+.105*h),(cx-.074*w,y+.071*h-h*v),(cx+.074*w,y+.037*h-h*v)],ink)
    b.word('CNBC',x,y+h*.306,w*.962,h*.232,'black',CARBON,stretch=True)


def early(b, part, d, c):
    blue,yellow,white,dark=d.art['colors']
    navy='#101C5A'
    c35=d.year==2016
    if part=='pod':
        b.clear(blue)
        # Round the leading corner and recess the white plaque slightly to the rear.
        a=.153 if c35 else .182
        roof=arc((a,.463),(.356,.246),(.734,.054),(.891,.08))
        b.path(roof+[(.924,.126),(.981,.896),(.946,.953),(a+.066,.956)],white)
        roof=arc((a+.128,.457),(.408,.243),(.784,.071),(.877,.094))
        nose=arc((.877,.094),(.935,.085),(.942,.241),(.958,.61))
        sole=arc((.981,.939),(.873,.964),(.453,.941),(.366,.924))
        heel=arc((.366,.924),(a+.199,.901),(a+.085,.521),(a+.128,.457))
        b.path(roof+nose+sole+heel,yellow)
        brasil(b,.641,.414,.106,.311,navy)
        banco(b,.647,.671,.321,.112,navy)
    elif part=='deck':
        b.clear(blue)
        b.path([(0,0),(.134,0),(.064,.491),(.025,.908),(0,.965)],dark)
        pin(b,arc((0,.661),(.134,.421),(.211,.122),(.271,.008)),'#253C81',.009)
        for k in range(7):
            x=.685+.016*k
            pin(b,[(x,.054),(x-.008,.198)],navy,.009)
        b.oval(.57,.231,.021,.081,white)
        b.oval(.57,.231,.019,.071,blue)
        b.word('E',.57,.232,.027,.088,'regular','#E23237')
    elif part=='cover':
        b.clear(blue)
        b.path([(0,0),(.108,0),(.162,.44),(.018,1),(0,1)],dark)
        if c35:
            silanna(b,.779,.217,.227,.166,white,white)
        else:
            b.word('oerlikon',.795,.203,.228,.128,'fast',white,stretch=True)
        b.oval(.798,.856,.028,.081,white)
        b.oval(.798,.856,.025,.073,blue)
        b.word('E',.798,.857,.039,.096,'regular','#E23237')
    elif part=='fin':
        b.clear(blue)
    elif part=='cockpit':
        b.clear(blue)
        silanna(b,.226,.504,.255,.197,white,white)
    elif part=='tub':
        b.clear(blue)
        b.word(d.number,.196,.386,.106 if c35 else .129,.274,'black',white,stretch=True)
        if c35:
            pin(b,arc((.588,.015),(.739,.107),(.871,.186),(.966,.269)),yellow,.017)
    elif part=='nose':
        b.clear(blue)
        panel_seams(b,(.244,.482))
        if c35:
            for y in (.16,.618):
                b.rect(.297,y-.046,.703,y+.046,white)
                b.rect(.304,y-.044,.696,y+.044,blue)
                brasil(b,.5,y,.286,.061,white)
            b.word(d.number,.5,.72,.373,.068,'black',white,stretch=True)
            b.rect(.447,.785,.553,.804,'#ED1530')
            b.rect(.459,.792,.541,.797,white)
            b.rect(.481,.787,.516,.801,white)
            for s in (-1,1):
                outer=arc((.5+s*.496,.437),(.5+s*.455,.821),(.5+s*.309,.927),(.5,.927))
                inner=arc((.5,.882),(.5+s*.231,.882),(.5+s*.453,.787),(.5+s*.496,.437))
                b.path(outer+inner,yellow)
                pin(b,outer,white,.0017)
            b.rect(.447,.835,.553,.858,white)
            b.word('S',.5,.847,.085,.017,'fast',navy,stretch=True)
        else:
            silanna(b,.5,.077,.635,.031,white,white)
            b.word(d.number,.5,.267,.531,.074,'black',white,stretch=True)
            b.oval(.5,.388,.253,.05,white)
            b.oval(.5,.388,.234,.046,navy)
            b.oval(.5,.388,.17,.033,white)
            b.oval(.5,.388,.157,.031,blue)
            b.word('C F C',.5,.389,.24,.024,'serif',white)
            b.word('CHELSEA',.5,.348,.258,.009,'regular',white,stretch=True)
            b.oval(.5,.933,.042,.008,'#ED1530')
            b.word('S',.5,.933,.039,.009,'fast',white)
        supplier(b,.5,.535,.637,.028,white)
    elif part=='sill' and c35:
        b.clear(white)
        b.word('EDOX',.466,.548,.702,.167,'bold',dark,stretch=True)
        b.word('Swiss Watches',.466,.752,.647,.107,'regular',dark)
        b.word('X',.466,.302,.163,.119,'serif',dark)
        b.rect(.397,.213,.534,.237,dark)
        b.rect(.397,.37,.534,.393,dark)
    elif part=='frontEnd':
        b.clear(white)
        b.rect(0,.866,1,1,dark)
        silanna(b,.477,.438,.743,.324)
    elif part=='frontWing':
        b.clear(dark if not c35 else white)
        if c35:
            b.path([(0,0),(.321,0),(.483,1),(0,1)],dark)
        b.path([(0,.862),(1,.951),(1,1),(0,1)],dark)
    elif part=='frontFlap':
        b.clear(white)
        b.path([(0,0),(.248,0),(.321,1),(0,1)],dark)
    elif part=='rearEnd':
        b.clear(white)
        if c35:
            b.rect(.448,.143,.751,.315,'#7A265D')
            b.word('IFS',.598,.231,.21,.115,'fast',white,angle=31,stretch=True)
            for r,ink in ((.036,'#146546'),(.021,white),(.016,'#C50E1D')):
                b.rect(.177-r,.369-r*.57,.748+r,.461+r*.57,ink)
            b.word('Malbuner',.46,.414,.517,.069,'serif',white,stretch=True)
            b.word('POWER SLICE',.46,.522,.477,.047,'bold',dark,stretch=True)
            cnbc(b,.393,.657,.338,.202)
        else:
            silanna(b,.45,.301,.815,.156)
        b.path([(0,.907),(.356,.926),(.751,.802),(1,.643),(1,1),(0,1)],dark)
    elif part=='rearWing':
        b.clear(dark)
    elif part=='flap':
        b.clear(white)
        b.word('Sauber F1 Team',.495,.487,.911,.531,'regular',dark,stretch=True)
    elif part=='flapRear':
        b.clear(yellow)
        brasil(b,.104,.413,.136,.623,navy)
        banco(b,.572,.424,.743,.626,navy)
    else:
        return False
    return True


def swiss(b, x, y, w, h):
    b.rect(x-w/2,y-h/2,x+w/2,y+h/2,'#E22328')
    b.rect(x-.327*w,y-.112*h,x+.327*w,y+.112*h,PAPER)
    b.rect(x-.104*w,y-.324*h,x+.104*w,y+.324*h,PAPER)


def alpine_panel(b, part, dark):
    if part=='flap':
        b.clear(PAPER)
        b.word('Schweiz',.162,.45,.275,.48,'regular',dark,stretch=True)
        b.word('Suisse',.497,.45,.214,.48,'regular',dark,stretch=True)
        b.word('Svizzera',.83,.45,.279,.48,'regular',dark,stretch=True)
        for x in (.347,.649):
            swiss(b,x,.457,.069,.541)
    elif part=='rearWing':
        b.clear(dark)


def jubilee(b, x, y, w, h, metal):
    b.word('25',x+.028*w,y-h*.271,w*.401,h*.434,'elegant',metal,stretch=True)
    b.word('Years',x,y+h*.104,w,h*.416,'elegant',metal,stretch=True)
    b.word('in Formula One',x,y+h*.431,w*.72,h*.104,'regular',metal,stretch=True)


def power(b, x, y, w, h, ink):
    b.word('POWER',x,y-h*.193,w,.532*h,'fast',ink,stretch=True)
    b.word('powered by Silanna',x,y+h*.29,w*.964,.254*h,'regular',ink,stretch=True)


def anniversary(b, part, d, c):
    blue,white,gold,dark=d.art['colors']
    if part in ('fin','cover'):
        b=Fin(b,d) if part=='fin' else b
        b.clear(blue)
        edge=arc((-.283,.857),(.349,.947),(.444,-.031),(.778,.039))
        b.path(edge+[(1,-.005),(-.39,-.06)],dark)
        pin(b,edge,'#0D296A',.054)
        jubilee(b,.647,.599,.306,.523,gold)
        power(b,.822,.179,.221,.124,white)
        b.oval(.856,.697,.031,.083,'#DC273C')
        b.oval(.856,.697,.027,.073,blue)
        b.word('E',.856,.695,.031,.093,'bold',white)
    elif part=='deck':
        wash(b,[(0,'#1A3582'),(.618,blue),(.954,'#345FAE')])
        edge=arc((.091,.504),(.325,.665),(.68,.294),(.981,.486))
        pin(b,edge,gold,.058)
        pin(b,[(x,y-.053) for x,y in edge],gold,.012)
        b.path(arc((.467,1),(.706,.751),(.979,.716),(1,.694))+[(1,1)],white)
    elif part=='pod':
        wash(b,[(0,blue),(.337,'#18367D'),(.976,dark)])
        front=arc((.392,.988),(.473,.939),(.444,.132),(.494,.076))
        b.path(front+[(1,0),(1,.982)],white)
        tail=arc((.248,.132),(.255,.419),(.287,.826),(.328,.971))
        b.path(tail+[(.16,.981),(.122,.164)],white)
        # Squared competition number below the sloping shoulder, drawn on
        # the uninterrupted part of the panel so the upper stroke stays whole.
        w,h=.124,.265
        x,y=.357,.676
        sign=-1 if b.left else 1
        num=[(.124,.017),(.941,.017),(.992,.114),(.936,.89),(.851,.987),
             (.043,.987),(.059,.765),(.727,.765),(.738,.587),(.084,.587),
             (.028,.527),(.06,.099)]
        for points,ink in ((num,white),([(.281,.205),(.765,.205),(.762,.403),(.27,.403)],dark)):
            b.path([(x+sign*w*(u-.5),y+h*(v-.5)) for u,v in points],ink)
        b.rect(0,.945,1,1,dark)
    elif part=='cockpit':
        b.clear(blue)
        silanna(b,.306,.361,.351,.143,white,white)
        edge=arc((-.03,.612),(.276,.512),(.617,.496),(1,.358))
        pin(b,edge,gold,.039)
        b.path([(0,.656),(1,.431),(1,1),(.041,1)],white)
    elif part=='tub':
        b.clear(white)
        edge=arc((0,.148),(.341,.146),(.583,.153),(1,.226))
        b.path(edge+[(1,0),(0,0)],blue)
        pin(b,edge,gold,.022)
        b.path(arc((.031,.754),(.152,.69),(.588,.687),(1,.522))+[(1,1),(0,1)],dark)
    elif part=='sill':
        b.clear(blue)
        b.path([(0,.628),(.736,.448),(1,.294),(1,1),(0,1)],dark)
    elif part=='nose':
        b.clear(blue)
        for side in (-1,1):
            b.rect(.5+side*.382,0,.5+side*.456,.91,gold)
            b.rect(.5+side*.349,0,.5+side*.361,.91,gold)
        panel_seams(b,(.231,.448))
        jubilee(b,.5,.096,.691,.08,gold)
        supplier(b,.5,.326,.582,.023,white)
        b.word('EDOX',.5,.562,.604,.044,'bold',white,stretch=True)
        b.word('SWISS WATCHES',.5,.599,.58,.017,'regular',white,stretch=True)
        b.word('9',.5,.713,.48,.106,'fast',white,stretch=True)
        swiss(b,.5,.837,.158,.031)
        b.word('Swiss Premium Partner',.5,.882,.569,.011,'regular',white)
        b.rect(.374,.952,.626,.979,'#E81F2E')
        b.word('S',.5,.965,.17,.018,'fast',white,stretch=True)
    elif part=='frontEnd':
        b.clear(blue)
        b.path([(0,0),(.215,.865),(.021,.89)],gold)
        b.path([(0,.934),(.583,.865),(.931,.947),(1,1),(0,1)],dark)
        power(b,.562,.34,.597,.339,white)
    elif part=='frontWing':
        b.clear(dark)
    elif part=='frontFlap':
        wash(b,[(0,'#BC975D'),(.266,'#D6BA89'),(.642,gold),(.865,'#A78959')])
        b.path([(0,0),(.197,0),(.393,.613),(.147,1),(0,1)],dark)
    elif part=='rearEnd':
        wash(b,[(0,'#173E8A'),(.47,blue),(.885,'#0D1B48')])
        b.rect(.016,.262,.956,.302,gold)
        b.rect(.004,.334,.965,.554,dark)
        cnbc(b,.462,.442,.344,.192)
        b.word('CNBC',.462,.501,.332,.048,'black',PAPER,stretch=True)
    elif part in ('flap','rearWing'):
        alpine_panel(b,part,dark)
    elif part=='flapRear':
        b.clear(dark)
    else:
        return False
    return True


def serpent(b, x, y, w, h, ink, field=None):
    """Milan cross and winding serpent. The legend follows the upper semicircle."""
    s=-1 if b.left else 1
    if field:
        b.oval(x,y,w*.497,h*.497,field)
    for r in (.481,.361):
        pin(b,[(x+w*r*sin(j*tau/56),y+h*r*cos(j*tau/56)) for j in range(57)],ink,.016*h)
    for k,ch in enumerate('ALFA ROMEO'):
        if ch==' ':
            continue
        a=(k-4.5)*.303
        b.word(ch,x+w*.422*sin(a)*s,y-h*.422*cos(a),w*.092,h*.074,'bold',ink,
               angle=-s*a*360/tau,stretch=True)
    pin(b,[(x,y-h*.361),(x,y+h*.363)],ink,.018*h)
    icon(b,x,y,w,h,(
        ((.277,.224),(.342,.184),(.342,.815),(.277,.777)),
        ((.145,.446),(.498,.446),(.498,.519),(.142,.519)),
        ((.604,.227),(.597,.19),(.642,.22),(.679,.195),(.719,.226)),
        ((.553,.285),(.59,.247),(.747,.271),(.801,.339),(.788,.384),
         (.673,.397),(.728,.367),(.716,.328),(.61,.35)),
    ),ink)
    snake=arc((.756,.351),(.839,.479),(.608,.406),(.602,.479),12)
    snake+=arc((.602,.479),(.591,.557),(.829,.45),(.781,.567),12)
    snake+=arc((.781,.567),(.759,.624),(.53,.538),(.622,.677),12)
    snake+=arc((.622,.677),(.638,.691),(.721,.619),(.657,.774),12)
    pin(b,[(x+s*w*(u-.5),y+h*(v-.5)) for u,v in snake],ink,.049*h)
    b.oval(x+s*w*.078,y-h*.143,w*.028,h*.027,ink)
    pin(b,[(x+s*w*.078,y-h*.109),(x+s*w*.076,y-h*.052)],ink,.019*h)


def quadrifoglio(b, x, y, w, h):
    b.path([(x,y-h*.511),(x-w*.5,y+h*.406),(x+w*.5,y+h*.404)],PAPER)
    for i in range(4):
        b.oval(x+.12*w*cos(i*tau/4),y+h*(.081+.119*sin(i*tau/4)),
               w*.092,h*.098,'#1E714D')
    pin(b,[(x,y+h*.094),(x+w*.143,y+h*.313)],'#1E714D',.021*h)


def crest(b, x, y, w, h):
    b.oval(x,y,w*.501,h*.498,'#113043')
    serpent(b,x,y,w,h,PAPER)
    s=-1 if b.left else 1
    b.oval(x-s*w*.141,y,.145*w,.231*h,PAPER)
    b.rect(x-s*w*.19,y-h*.256,x-s*w*.136,y+h*.264,'#C31022')
    b.rect(x-s*w*.338,y-h*.037,x-s*w*.01,y+h*.02,'#C31022')
    for j in range(3):
        b.oval(x+s*w*.183,y+h*(.146*j-.135),w*.091,h*.048,'#1E8752')


def alpha_name(b, x, y, w, h, ink=PAPER):
    # The underline starts inside the terminal o and tapers forwards.
    b.word('Alfa Romeo',x,y,w,.903*h,'elegant',ink,stretch=True)
    pin(b,[(x-w*.39,y+h*.417),(x+w*.348,y+h*.425),(x+w*.451,y+h*.352)],ink,h*.021)


def c37(b, part, d, c):
    from paint.modern.silverstone import claro
    white,red,navy,dark=d.art['colors']
    if part in ('fin','cover'):
        b,p=body_field(b,part,d,red)
        x,y,f=p.x,p.y,p.transition
        p.airbrush('#C11423',f(.088,.624,x))
        p.airbrush('#6D081A',f(.458,.069,x)*f(.889,.239,y))
        p.finish()
        b.path([(-.268,-.08),(.613,0),(.362,.123),(.066,.309),(-.271,.611)],dark)
        serpent(b,.556,.539,.291,.834,white)
        b.word(d.number,.141,.586,.133,.28,'bold',white,stretch=True)
        quadrifoglio(b,.794,.234,.081,.217)
        b.oval(.84,.726,.032,.081,white)
        b.oval(.84,.726,.029,.076,red)
        b.word('E',.84,.726,.031,.091,'regular',white)
    elif part=='deck':
        b.clear(white)
        edge=arc((-.022,.788),(.423,.837),(.532,.644),(.611,.422))
        edge+=arc((.611,.422),(.717,.223),(.785,.246),(1,.247))
        b.path(edge+[(1,0),(0,0)],red)
        pin(b,edge,navy,.073)
        pin(b,[(u,v-.055) for u,v in edge],white,.017)
    elif part=='pod':
        b.clear(white)
        b.path([(.002,.723),(.451,.856),(1,.901),(1,1),(.001,1)],dark)
        pin(b,arc((0,.044),(.256,.051),(.653,-.023),(.903,-.018)),navy,.028)
    elif part=='cockpit':
        b.clear(white)
        silanna(b,.323,.311,.269,.126,navy,navy)
        pin(b,arc((-.192,.642),(.131,.456),(.599,.457),(1,.487)),navy,.036)
        pin(b,arc((-.186,.592),(.137,.412),(.599,.418),(1,.447)),navy,.011)
        crest(b,.617,.591,.11,.283)
    elif part=='tub':
        b.clear(white)
        edge=arc((0,.12),(.42,.188),(.55,.126),(1,.414))
        pin(b,edge,navy,.036)
        pin(b,[(u,v+.061) for u,v in edge],navy,.013)
        b.word('CARRERA',.099,.267,.117,.06,'fast',red,stretch=True)
        b.word('RICHARD MILLE',.317,.277,.233,.066,'bold',navy,stretch=True)
        b.path([(.032,.657),(.462,.774),(.939,.711),(1,.991),(0,1)],dark)
    elif part=='sill':
        b.clear(white)
        b.path([(0,.361),(.633,.443),(.962,.613),(1,1),(0,1)],CARBON)
    elif part=='nose':
        b.clear(white)
        for s in (-1,1):
            pin(b,[(.5+s*.444,0),(.5+s*.389,.816),(.5+s*.418,.919)],navy,.0056)
            pin(b,[(.5+s*.374,0),(.5+s*.322,.816),(.5+s*.378,.919)],navy,.0023)
        panel_seams(b,(.162,.484))
        b.word(d.number,.5,.289,.583,.119,'fast',navy,stretch=True)
        supplier(b,.5,.411,.587,.027,red)
        claro(b,.5,.728,.512,.041,red)
        crest(b,.5,.829,.39,.073)
        b.word('S',.5,.926,.158,.028,'fast',red)
    elif part in ('frontWing','frontFlap'):
        b.clear(CARBON)
        pin(b,[(.047,.376),(.509,.331),(.978,.255)],'#393E41',.011)
    elif part=='frontEnd':
        b.clear(white)
        power(b,.537,.347,.637,.301,navy)
        b.rect(0,.81,1,1,CARBON)
    elif part=='rearEnd':
        b.clear(white)
        b.path([(0,0),(.325,0),(.12,.441),(.042,.861),(0,.833)],dark)
        b.word('Sauber F1 Team',.563,.269,.518,.059,'fast',navy,stretch=True)
        crest(b,.234,.262,.112,.081)
        claro(b,.491,.494,.446,.14,red)
    elif part in ('flap','rearWing'):
        alpine_panel(b,part,dark)
    elif part=='flapRear':
        b.clear(red)
        from paint.modern.lettering import alfa
        alfa(b,.495,.476,.676,.855,PAPER)
    else:
        return False
    return True
