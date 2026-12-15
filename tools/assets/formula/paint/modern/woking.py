"""McLaren — the Honda split, Renault papaya, triangular fade and the 2020 spectrum."""
from livery import pin
from paint.modern.dorsal import Fin, side_panel
from paint.modern.marks import (CARBON, PAPER, Spray, arc, arrow, icon, panel_seams,
                                row, supplier, wash)


def ntt(b, x, y, w, h, ink):
    line=arc((.959,.183),(.473,-.067),(-.222,.554),(.169,.877))
    pin(b,[(x+w*(u-.5),y+h*(v-.5)) for u,v in line],ink,h*.076)
    b.word('NTT Communications',x+w*.061,y+h*.117,w*.834,h*.364,'fast',ink,stretch=True)


def chandon(b, x, y, w, h, ink=PAPER):
    b.word('CHANDON',x,y,w,.616*h,'regular',ink,stretch=True)
    s=-1 if b.left else 1
    line=arc((.404,.06),(.321,.101),(.24,.688),(.428,.972))
    pin(b,[(x+s*w*(u-.5),y+h*(v-.5)) for u,v in line],ink,h*.023)
    b.oval(x-s*w*.099,y-h*.428,w*.009,h*.034,ink)


def sap(b, x, y, w, h, ground, ink):
    icon(b,x,y,w,h,(((.002,.002),(.991,.002),(.597,.997),(.002,.997)),),ground)
    s=-1 if b.left else 1
    b.word('SAP',x-s*.147*w,y-h*.089,w*.55,h*.528,'black',ink,stretch=True)


def old_honda(b, x, y, w, h):
    path=[(.031,.041),(.992,.031),(.914,.851),(.767,.971),(.229,.971),(.118,.841),(.031,.041)]
    pin(b,[(x+(u-.5)*w,y+(v-.5)*h) for u,v in path],PAPER,.042*h)
    icon(b,x,y,w,h,(((.189,.085),(.307,.078),(.382,.423),(.607,.423),(.697,.078),(.791,.078),
                   (.732,.938),(.614,.961),(.567,.612),(.419,.612),(.378,.941),(.274,.934)),),PAPER)


def hilton(b, x, y, w, h, ink=PAPER):
    b.rect(x-w/2,y-h/2,x+w/2,y+h/2,ink)
    b.rect(x-.47*w,y-.433*h,x+.47*w,y+.433*h,CARBON)
    b.word('Hilton',x,y,w*.864,h*.59,'serif',ink,stretch=True)


def mcl32(b, part, d, c):
    orange,grey,white,dark=d.art['colors']
    if part in ('fin','cover'):
        b=side_panel(b,part,d)
        b.clear(orange)
        edge=arc((.068,-.04),(.826,.043),(.887,.408),(.334,.974))
        edge+=arc((.334,.974),(.213,1.106),(.054,1.214),(-.076,1.318))
        b.path(edge+[(-.512,1.319),(-.512,-.04)],grey)
        pin(b,edge,white,.039)
        chandon(b,.14,.303,.332,.193)
        b.word('HONDA',.158,.483,.299,.123,'serif',white,stretch=True)
        b.word('HYBRID',.199,.591,.114,.048,'fast',white,stretch=True)
        b.word('CNN',.858,.209,.118,.137,'round',white,dark,stretch=True)
    elif part=='pod':
        wash(b,[(0,grey),(.361,'#16171C'),(.781,dark)])
        seam=arc((.026,.659),(.388,.481),(.598,.122),(1.04,-.006))
        b.path(seam+[(1,0),(0,0)],orange)
        pin(b,seam,white,.017)
        b.path(arc((.187,.681),(.407,.722),(.641,.58),(.882,.503))+
               arc((.882,.503),(.804,.958),(.705,.934),(.187,.681)),white)
    elif part=='deck':
        b.clear(orange)
        seam=arc((.047,.298),(.167,1.23),(.677,1.206),(.984,.456))
        b.path(seam+[(1,1),(0,1)],grey)
        pin(b,seam,white,.022)
        b.path([(0,0),(.443,0),(.266,.216),(.093,.413)],grey)
    elif part=='cockpit':
        b.clear(orange)
        pin(b,[(0,.097),(.423,.069),(.78,.118),(1,.42)],white,.021)
        b.word('RICHARD MILLE',.279,.394,.337,.078,'bold',white,stretch=True)
    elif part=='tub':
        b.clear(grey)
        edge=arc((-.03,.068),(.244,-.069),(.559,.042),(.734,.863))
        b.path(edge+[(1,1),(1,0)],orange)
        pin(b,edge,white,.018)
        b.word('RICHARD MILLE',.186,.304,.154,.072,'bold',white,stretch=True)
    elif part=='sill':
        b.clear(dark)
        b.word('JOHNNIE',.424,.359,.503,.163,'serif',white,stretch=True)
        b.word('WALKER',.414,.586,.487,.168,'serif',white,stretch=True)
    elif part=='nose':
        b.clear(orange)
        for t,ink in ((.144,white),(.116,grey)):
            b.path(arc((0,-.024),(.47,t),(.537,t),(1,-.024)),ink)
        panel_seams(b,(.344,.604))
        b.word(d.number,.5,.477,.724,.089,'bold',orange,white,outline=8,stretch=True)
        chandon(b,.5,.667,.738,.05)
        ntt(b,.5,.729,.653,.047,white)
        sap(b,.5,.787,.572,.066,white,orange)
        supplier(b,.5,.851,.416,.024)
        old_honda(b,.5,.918,.34,.053)
        b.word('McLaren',.5,.963,.242,.007,'italic',white)
    elif part in ('frontWing','frontFlap'):
        b.clear(orange)
        b.path([(0,.65),(.247,.8),(.68,.851),(.938,.729),(1,.646),(1,1),(0,1)],dark)
        if part=='frontWing':
            b.path([(.286,.032),(0,0),(0,.957),(.196,.784)],dark)
            pin(b,arc((.073,.654),(.26,.266),(.457,.208),(.593,.118)),white,.012)
    elif part=='frontEnd':
        b.clear(dark)
        b.path([(0,0),(.925,.033),(.875,.376),(.508,.554),(.249,.596),(.823,.815),
                (.911,.973),(.179,.889),(.072,.697)],orange)
    elif part=='rearEnd':
        b.clear(dark)
        b.path([(0,.094),(.723,.04),(1,.162),(1,.868),(.233,.855),(.071,.649)],orange)
        ntt(b,.473,.256,.72,.126,white)
        b.word('NRF',.454,.471,.314,.092,'bold',white,stretch=True)
        hilton(b,.41,.681,.314,.094)
    elif part in ('flap','flapRear','rearWing'):
        b.clear(orange)
        if part=='flap':
            chandon(b,.499,.503,.823,.859)
        elif part=='flapRear':
            b.clear(dark)
            b.word('McLaren',.5,.475,.784,.641,'fast',white,stretch=True)
    else:
        return False
    return True


def dell_name(b, x, y, w, h, ink=PAPER):
    s=-1 if b.left else 1
    b.word('DELL',x-s*.344*w,y,.301*w,.977*h,'bold',ink,stretch=True)
    b.word('Technologies',x+s*.161*w,y,.654*w,.881*h,'regular',ink,stretch=True)


def papaya_nose(b, d, orange, blue, dark):
    y=d.year
    b.clear(orange)
    if y>=2019:
        edge=arc((0,.903),(.33,.922),(.621,.942),(1,.903))
        b.path(edge+[(1,1),(0,1)],dark)
    panel_seams(b,(.311,.693))
    b.word(d.number,.5,.398,.633 if y==2018 else .396,.088,'fast',blue if y<2020 else '#694524',stretch=True)
    b.word('kimoa' if y==2018 else 'vype' if y==2019 else 'DUFRY',
           .5,.513,.637,.04,'regular',dark,stretch=True)
    b.word('DELL',.5,.59,.594,.034,'bold',dark,stretch=True)
    b.word('Technologies',.5,.625,.573,.018,'regular',dark,stretch=True)
    if y==2018:
        b.word('LUBRAX',.5,.782,.544,.028,'fast',dark,stretch=True)
        ntt(b,.5,.828,.601,.039,dark)
        sap(b,.5,.879,.421,.036,dark,orange)
        supplier(b,.5,.921,.401,.018,dark)
    else:
        b.word('Hilton',.5,.664,.322,.014,'serif',dark)
        b.word('CNBC',.5,.733 if y==2019 else .762,.454,.022,'black',dark,stretch=True)
        if y==2019:
            b.word('LUBRAX',.5,.776,.563,.024,'fast',dark,stretch=True)
            sap(b,.5,.82,.446,.036,dark,orange)
        else:
            b.word('S P L U N K',.5,.823,.512,.017,'regular',dark)
        supplier(b,.5,.867 if y==2019 else .894,.415,.017,dark)


def mcl33(b, part, d, c):
    orange,blue,white,dark=d.art['colors']
    if part in ('fin','cover'):
        if part=='fin':
            b=Fin(b,d)
        b.clear(orange)
        blue_edge=arc((-.13,.94),(.282,.744),(.508,.074),(.869,.019))
        b.path(blue_edge+[(1,-.046),(-.214,-.054)],blue)
        b.word(d.number,.218,.476,.151,.277,'fast',blue,white,angle=12,outline=7,stretch=True)
        b.word('PETROBRAS',.701,.656,.283,.101,'fast',dark,stretch=True)
    elif part=='pod':
        b.clear(orange)
        b.path(arc((0,.447),(.306,.776),(.828,.908),(1.056,.871))+[(1,1),(0,1)],dark)
        dell_name(b,.481,.624,.264,.098,dark)
    elif part=='deck':
        b.clear(orange)
        b.word('RENAULT',.189,.591,.176,.119,'bold',dark,angle=-6,stretch=True)
        pin(b,arc((.193,.171),(.472,.076),(.584,.129),(.766,.159)),'#FFB145',.011)
    elif part=='cockpit':
        b.clear(orange)
        b.word('logitech',.292,.276,.289,.102,'regular',dark,stretch=True)
    elif part=='tub':
        b.clear(orange)
        b.path(arc((0,.74),(.264,.708),(.455,.791),(1,.793))+[(1,1),(0,1)],dark)
        b.word('RICHARD MILLE',.175,.241,.179,.068,'bold',dark,stretch=True)
    elif part=='sill':
        b.clear(dark)
        b.word('kimoa',.512,.614,.481,.198,'regular',white,stretch=True)
    elif part=='nose':
        papaya_nose(b,d,orange,blue,dark)
    elif part in ('frontWing','frontFlap'):
        wash(b,[(0,blue),(.453,'#154DC1'),(.761,blue),(.928,dark)])
        b.path(arc((.382,0),(.204,.196),(.311,.723),(.181,1))+[(0,1),(0,0)],dark)
    elif part=='frontEnd':
        b.clear(orange)
        b.path([(.173,.127),(.613,.683),(.794,.516),(.599,.404)],dark)
        b.path([(0,.78),(.88,.891),(1,.692),(1,1),(0,1)],dark)
    elif part=='rearEnd':
        b.clear(orange)
        ntt(b,.427,.261,.643,.138,dark)
        b.word('NRF',.482,.469,.293,.091,'bold',dark,stretch=True)
        b.path([(0,.644),(1,.612),(1,1),(0,1)],dark)
    elif part in ('flap','flapRear','rearWing'):
        b.clear(blue)
        if part=='flap':
            chandon(b,.493,.493,.804,.93)
        elif part=='flapRear':
            b.clear(dark)
            b.word('kimoa.com',.5,.494,.514,.543,'bold',white,stretch=True)
    else:
        return False
    return True


def estrella(b, x, y, w, h):
    """Dark circular badge, white rim and scalloped red star cap."""
    from math import cos, sin, pi
    for radius,ink in ((.5,PAPER),(.479,'#192430'),(.457,'#1B2026')):
        b.oval(x,y,radius*w,radius*h,ink)
    b.oval(x,y-h*.428,w*.109,h*.111,PAPER)
    b.oval(x,y-h*.428,w*.094,h*.098,'#B6221E')
    b.path([(x+w*.087*sin(j*pi*.8),y-h*(.428+.089*cos(j*pi*.8))) for j in range(5)],PAPER)
    b.word('Estrella',x,y-h*.173,.791*w,.191*h,'serif',PAPER,stretch=True)
    b.word('Galicia',x,y+h*.047,.752*w,.197*h,'serif',PAPER,stretch=True)
    b.word('0,0',x,y+h*.302,.444*w,.165*h,'serif',PAPER,stretch=True)


def tomorrow(b, x, y, w, h, ink):
    from math import cos, sin, pi
    s=-1 if b.left else 1
    line=[(x+s*w*(.171*cos(t*pi/30)-.298),y+h*.432*sin(t*pi/30)) for t in range(8,53)]
    pin(b,line,ink,h*.105)
    b.word('A BETTER',x+s*w*.091,y-h*.102,w*.585,h*.232,'fast',ink,stretch=True)
    b.word('TOMORROW',x+s*w*.151,y+h*.151,w*.701,h*.211,'fast',ink,stretch=True)


def lando(b, x, y, w, h, color):
    """Open 4 with the deep vertical incision and a short, slanted foot."""
    icon(b,x,y,w,h,(((.123,.022),(.428,.022),(.373,.396),(.608,.396),(.657,.022),
                     (.947,.022),(.853,.628),(.019,.628)),
                    ((.544,.683),(.834,.683),(.774,.991),(.491,.991))),color)


def tri_fade(b, orange, blue):
    # The edge walks diagonally through three rows of alternating triangles.
    b.clear(orange)
    b.path([(-.4,-.01),(.603,-.01),(.537,.193),(.585,.398),(.49,.398),
            (.421,.628),(.476,.823),(.433,1.08),(-.4,1.08)],blue)
    for x,y,direction,ink in ((.624,.133,1,blue),(.678,.336,1,blue),(.576,.336,1,blue),
                               (.571,.334,-1,orange),(.623,.534,1,blue),(.584,.535,-1,blue),
                               (.48,.535,1,orange),(.472,.736,1,blue),(.43,.733,-1,orange),
                               (.524,.912,1,blue)):
        b.path([(x,y-direction*.104),(x+.052,y+direction*.101),(x-.052,y+direction*.101)],ink)


def speed_lines(b, points, tints, rise):
    for (x,y,w),tint in zip(points,tints):
        h=.019
        b.path([(x,y),(x-w*.44,y+rise-h/2),(x-w,y+rise*2),
                (x-w*.49,y+rise+h/2),(x-.018,y+h)],tint)


def rainbow(b, blue, dark):
    p=Spray(b,dark)
    x,y,f=p.x,p.y,p.transition
    p.airbrush(blue,f(.338,.401,x-.184*(y-.525)))
    p.airbrush('#298EE6',f(.414,.744,x)*f(.524,.149,abs(y-.526)))
    p.airbrush(dark,f(.125,.033,y+.362*x))
    p.airbrush(dark,f(.77,.94,y+.072*(1.-x)))
    p.finish()
    tints=['#DC4634','#F2710F','#FFAF24','#FFDA2A','#B3C53C','#2CBB67','#15B9D2','#2074DC',
           '#503BD8','#9B3CD2','#CA37AE','#EF49AB']
    for j,tint in enumerate(tints):
        x,y=.473-.014*j,.136+.049*j
        b.path([(x,y),(x-.112,y+.013),(x-.193-(j%3)*.013,y+.044),
                (x-.101,y+.052),(x-.029,y+.039)],tint)


def papaya(b, part, d, c):
    """MCL34 in the opening rounds and MCL35's rainbow unveil."""
    orange,blue,white,dark=d.art['colors']
    spectrum=d.year==2020
    if part in ('fin','cover'):
        b=side_panel(b,part,d)
        if spectrum:
            b.clear(orange)
            b.path([(-.2,-.08),(1.2,-.08),(1.111,.358),(.585,.342),
                    (.467,.391),(-.174,1.009)],dark)
            b.path([(.256,.598),(.498,.189),(.721,.034),(1.078,.027),(1.09,.311),
                    (.692,.299),(.52,.338)],blue)
            pin(b,[(.974,.107),(.673,.133),(.529,.15),(.41,.309)],'#208FE6',.062)
            speed_lines(b,[(.571,.166+.019*j,.151-j*.002) for j in range(10)],
                        ['#1681CF' if j%2 else blue for j in range(10)],.049)
            dell_name(b,.711,.207,.324,.108)
            b.word('DARKTRACE',.758,.453,.211,.085,'regular',dark,stretch=True)
            tomorrow(b,.485,.709,.331,.369,dark)
            lando(b,.172,.583,.063,.272,white)
            b.word('ARROW',.626,1.048,.183,.094,'fast',dark,angle=-6,stretch=True)
            b.word('splunk>',.39,1.137,.171,.112,'bold',dark,stretch=True)
            b.word('RENAULT',.162,1.189,.177,.081,'bold',dark,stretch=True)
        else:
            tri_fade(b,orange,blue)
            lando(b,.168,.566,.076,.25,white)
            b.word('RICHARD MILLE',.824,.135,.206,.067,'bold',dark,stretch=True)
            b.path([(-.128,1.071),(.352,1.038),(.431,.928),(.432,1.273),(-.081,1.25)],blue)
            b.word('RENAULT',.229,.881,.229,.093,'bold',white,stretch=True)
            b.word('PETROBRAS',.237,1.115,.323,.127,'fast',white,stretch=True)
    elif part=='deck':
        b.clear(orange)
        if spectrum:
            pin(b,[(.219,.424),(.826,.187)],'#F88C21',.013)
            b.word('CNBC',.806,.592,.082,.08,'black',dark)
            # Only the outermost rolled shoulder turns blue in plan. Let
            # the band disappear in front of the opening leading lip.
            seam=arc((.006,.39),(.218,.545),(.56,.673),(.964,.896))
            b.path(seam+[(1,.969),(1,1),(0,1)],blue)
            b.path(arc((.004,.393),(.226,.608),(.26,.658),(.379,1))+[(0,1)],dark)
            pin(b,seam,'#115DC3',.013)
        else:
            # The blue reaches the outer sill aft of the pod. Use successive
            # triangular cutouts rather than a straight seam against papaya.
            b.path([(-.07,0),(.463,0),(.419,.23),(.503,.47),(.423,.47),
                    (.462,.71),(.399,1),(0,1)],blue)
            b.path([(.465,.23),(.54,.232),(.506,.434)],blue)
            b.path([(.395,.466),(.365,.711),(.437,.709)],orange)
            b.path([(.484,.549),(.523,.736),(.457,.736)],blue)
            b.path([(.388,.068),(.356,.234),(.426,.237)],orange)
            pin(b,[(.231,.407),(.347,.406)],'#162D7C',.006)
            b.word('PETROBRAS',.217,.752,.276,.119,'fast',white,stretch=True)
            b.word('RICHARD MILLE',.939,.498,.175,.057,'bold',dark,angle=88,stretch=True)
    elif part=='pod':
        if spectrum:
            rainbow(b,blue,dark)
            tomorrow(b,.714,.529,.381,.489,white)
        else:
            wash(b,[(0,orange),(.563,'#FC8B13'),(.792,'#CE5D0A'),(.796,dark)])
            # Oblique supplier marks on the lower cutout are too small to transcribe.
            for j in range(15):
                x=.263+j*.033
                tone='#A8ABAF' if j>8 else '#707985'
                pin(b,[(x-.009,.919),(x+.006,.847)],tone,.014+(j%4)*.005)
                if j%3==0:
                    pin(b,[(x-.016,.926),(x-.001,.85)],tone,.009)
    elif part=='cockpit':
        b.clear(orange)
        b.word('logitech',.401,.261,.186,.081,'regular',dark,stretch=True)
        b.word('splunk>' if spectrum else 'Hilton',.309,.547,.182,.095,'bold',dark)
    elif part=='tub':
        b.clear(orange)
        b.path(arc((0,.81),(.27,.817),(.641,.764),(1,.736))+[(1,1),(0,1)],dark)
        tomorrow(b,.232,.419,.173,.337,dark)
        b.word('RICHARD MILLE',.411,.207,.165,.074,'bold',dark,stretch=True)
        b.path([(.903,0),(1,0),(1,1),(.932,1)],dark)
        if spectrum:
            b.word('Coca-Cola',.38,.512,.083,.086,'elegant',dark)
    elif part=='sill':
        b.clear(dark)
        if spectrum and not d.form.get('vaneGraphic'):
            estrella(b,.174,.339,.183,.273)
    elif part=='nose':
        papaya_nose(b,d,orange,blue,dark)
        if spectrum:
            b.word('ARROW',.5,.71,.499,.019,'fast',dark)
    elif part=='frontEnd':
        b.clear(dark)
        b.path([(.084,.202),(.857,.212),(.896,.884),(.096,.868)],blue)
        if not spectrum:
            tomorrow(b,.441,.535,.578,.532,white)
    elif part in ('frontWing','frontFlap'):
        if part=='frontWing':
            b.clear(dark)
        else:
            wash(b,[(0,blue),(.402,'#1989DA' if spectrum else '#254AB2'),(.822,blue),(.987,dark)])
            b.path(arc((.392,.01),(.33,.273),(.373,.627),(.249,1))+[(0,1),(0,0)],dark)
            b.word('VELO' if spectrum else 'FxPro',.643,.488,.492,.499,
                   'regular' if spectrum else 'serif',white,stretch=True)
    elif part=='rearEnd':
        wash(b,[(0,'#1A2026' if spectrum else '#152860'),(.461,dark),(.811,CARBON)])
        estrella(b,.443,.278,.491,.343)
        hilton(b,.417,.533,.368,.114)
        for j in range(3):
            pin(b,[(.737+j*.058,.593),(.759+j*.058,.501)],'#6A737A',.016)
    elif part in ('flap','flapRear','rearWing'):
        wash(b,[(0,blue),(.487,'#2478CF' if spectrum else '#15308B'),(.866,blue),(.977,dark)])
        if part=='flap':
            if spectrum:
                b.word('DARK',.316,.526,.301,.572,'bold',white,stretch=True)
                b.word('TRACE',.68,.526,.401,.572,'regular',white,stretch=True)
                for x,y in ((.053,.348),(.099,.66),(.129,.211)):
                    pin(b,[(.083,.424),(x,y)],white,.03)
                    b.oval(x,y,.012,.062,white)
                b.oval(.083,.424,.016,.083,'#F0991C')
            else:
                dell_name(b,.5,.477,.84,.604)
        elif part=='flapRear':
            b.clear('#E52322')
            b.word('HUSKI CHOCOLATE',.5,.493,.895,.701,'black',white,stretch=True)
    else:
        return False
    return True
