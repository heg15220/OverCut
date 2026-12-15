"""Monocascos MP4 de Honda, Peugeot y Mercedes de 1992 a 1995.

El cambio de suministrador se refleja en nariz, cubierta y placas. La punta
blanca continúa a ambos lados del monocasco. La posición del quiebro del
chevrón varía con la toma de refrigeración de cada iteración.
"""
from paint.classic.craft import (text, flag_name, killswitch, circle_e, hardware)
from paint.classic.marks import (Patch, IVORY, INK, RED, BLUE, number, gy, honda,
                                 mobil, marlboro, red_peak, box)
from paint.classic.partners import shell, chevrons, mclaren_crest
from paint.classic.y1988 import camozzi


def lion(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.path([(.337,.086),(.488,.095),(.549,.027),(.625,.124),(.633,.258),
            (.576,.321),(.729,.548),(.674,.704),(.74,.87),(.58,.878),
            (.551,.728),(.488,.651),(.365,.694),(.333,.801),(.409,.819),
            (.394,.884),(.157,.875),(.169,.794),(.234,.793),(.243,.654),
            (.414,.514),(.371,.38),(.071,.451),(.063,.391),(.317,.312),
            (.016,.257),(.041,.183),(.422,.238),(.395,.181),(.303,.163)],ink)
    q.path([(.659,.587),(.818,.471),(.764,.239),(.827,.116),(.964,.189)],ink,.051)
    q.rect(.052,.917,.978,.979,ink)


def mercedes(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.oval(.5,.501,.483,.485,ink)
    q.oval(.5,.501,.436,.443,IVORY)
    q.path([(.494,.039),(.587,.502),(.91,.779),(.503,.593),
            (.117,.752),(.428,.465)],ink)


def courtaulds(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.path([(.236,.043),(.53,.311),(.788,.096),(.888,.049),(.874,.165),
            (.66,.383),(.56,.497),(.78,.608),(.802,.714),(.55,.706),
            (.477,.573),(.217,.738),(.159,.679),(.388,.418),(.156,.095)],ink)
    q.oval(.736,.448,.097,.083,RED)
    q.type('Courtaulds',.499,.904,.991,.126,'serif',ink)


def team_name(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.type('McLaren',.48,.643,.893,.651,'bold',ink)
    q.path([(.674,.179),(.836,.014),(.998,.184),(.923,.211),(.839,.128),(.735,.218)],RED)


def stacked_mobil(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    mobil(b,x,y-h*.294,w,.342*h,False,ink)
    q.rect(.316,.46,.684,1,ink)
    q.type('1',.498,.727,.198,.411,'black',IVORY)


def abac(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.type('ABAC',.501,.548,.866,.773,'fast',IVORY)
    q.path([(.043,.079),(.313,.046),(.268,.199),(.018,.274)],IVORY)


def mp4(b,p,d,c):
    white,red,_,coal=d.art['colors']
    ayrton=d.year==1992
    v12=d.id.endswith('6b')
    pug=d.year==1994
    merc=d.year==1995
    a=d.id.endswith('-10')
    c_spec=d.id.endswith('-10c')
    cut=.281 if v12 else .355 if ayrton else .416 if pug else .57 if c_spec else .521 if a else .543
    main='A. SENNA' if ayrton else 'M. HÄKKINEN' if pug or a else 'M. BLUNDELL'
    if p=='pod':
        b.clear(white)
        b.path([(0,0),(cut+.081,0),(cut,.564),(cut-.062,.97),(cut-.143,1),(0,1)],red)
        if merc:
            stacked_mobil(b,.761,.489,.194,.621,coal)
        else:
            x=.754 if ayrton else .731
            shell(b,x,.397,.088,.273)
            text(b,'Shell',x,.731,.208,.289,coal,'black')
        b.rect(.124,.956,1,1,coal)
    elif p=='sill':
        b.clear(white)
        courtaulds(b,.431,.543,.279,.467,coal)
        if pug:
            text(b,'PEUGEOT',.499,.862,.441,.08,coal,'bold')
    elif p=='deck':
        b.clear(white)
        b.path([(0,0),(.16 if ayrton else .249,0),(cut+.081,.957),
                (cut+.143,1),(0,1)],red)
    elif p=='cover':
        b.clear(white)
        b.path([(0,0),(.024 if ayrton else .065,0),(.084 if ayrton else .143,.567),
                (.144 if ayrton else .278,1),(0,1)],red)
        if a:
            text(b,'Marlboro',.619,.442,.505,.266,coal,'serif')
        elif merc:
            text(b,'Marlboro',.697,.472,.372,.216,coal,'serif')
        else:
            text(b,'Marlboro',.662,.463,.409,.211,coal,'serif')
        text(b,'BOSS',.808,.221,.111,.056,coal,'serif')
        if ayrton:
            honda(b,.504,.717,.086,.146,coal)
            text(b,'HONDA',.719,.771,.312,.093,coal,'serif')
            text(b,'P O W E R E D   B Y',.716,.674,.229,.029,coal,'bold')
        elif pug:
            text(b,'PEUGEOT',.625,.722,.42,.122,coal,'serif')
            text(b,'PEUGEOT  SPORT',.623,.832,.214,.029,coal,'bold')
        else:
            mercedes(b,.361,.723,.069,.147,coal)
            text(b,'Mercedes-Benz',.638,.721,.457,.133,coal,'serif')
        killswitch(b,.896,.574,.039,.082)
    elif p=='cockpit':
        b.clear(white)
        b.path([(.84,0),(1,0),(1,.977),(.872,.674)],red)
        marlboro(b,.661,.389,.39,.189,coal,red)
        flag_name(b,main,None,.238,.308,.187,.079,coal)
    elif p=='tub':
        b.clear(white)
        # Cara rojiza del chasis hasta el arranque de la nariz desmontable.
        cut_x=.518 if ayrton else .463 if pug else .436
        b.path([(0,0),(cut_x,0),(.384,.392),(.299,.771),(.181,1),(0,1)],red)
        if pug:
            lion(b,.648,.302,.073,.176,coal)
        if merc and not a:
            b.path([(0,.819),(.272,.841),(.223,1),(0,1)],white)
        if ayrton:
            gy(b,.694,.381,.217,.092,coal)
    elif p=='nose':
        b.clear(white)
        b.path([(0,0),(1,0),(1,.423 if merc else .501),
                (.501,.27 if merc else .302),(0,.423 if merc else .501)],red)
        if ayrton or pug:
            text(b,'Marlboro',.498,.44,.863,.069,coal,'serif')
        else:
            team_name(b,.502,.394,.682,.064,coal)
        if ayrton:
            honda(b,.499,.544,.38,.093,coal)
            text(b,'HONDA',.497,.626,.482,.027,coal,'serif')
            number(b,d.number,.509,.748,.618,.132,red)
            shell(b,.502,.898,.364,.072)
            text(b,'Shell',.499,.958,.439,.032,coal,'black')
        elif pug:
            lion(b,.495,.51,.241,.059,coal)
            text(b,'PEUGEOT',.497,.566,.543,.029,coal,'serif')
            number(b,d.number,.497,.718,.67,.144,red)
            shell(b,.497,.898,.341,.074)
        else:
            mercedes(b,.5,.518,.402,.074,coal)
            text(b,'Mercedes-Benz',.497,.596,.711,.036,coal,'serif')
            mobil(b,.5,.681,.666,.047,True,coal)
            number(b,d.number,.497,.846,.599,.157,red)
            hardware(b,.494,.968,.052,.009)
    elif p=='frontEnd':
        b.clear(white)
        if ayrton:
            gy(b,.42,.611,.642,.163,coal)
        elif pug:
            for x in (.189,.46,.754):
                hardware(b,x,.733,.021,.047)
        else:
            hardware(b,.25,.623,.023,.048)
            hardware(b,.781,.61,.023,.048)
    elif p=='frontWing':
        b.clear(white)
        if d.id.endswith('7a'):
            b.rect(.168,.621,.784,.644,coal)
        if not (ayrton or a or pug):
            gy(b,.514,.576,.702,.22,coal)
    elif p=='frontFlap':
        b.clear(white)
        if ayrton:
            text(b,'Shell',.498,.462,.592,.438,coal,'black')
        if merc and not a:
            red_peak(b,.469,.46,.367,.877,red)
        return True
    elif p=='rearEnd':
        b.clear(red)
        if ayrton:
            b.path([(0,.0),(.442,.0),(.321,.26),(.0,.211)],coal)
            mclaren_crest(b,.551,.312,.451,.212)
            number(b,d.number,.51,.611,.59,.254,white,'bold')
        elif pug:
            b.path([(0,.0),(.557,0),(.464,.151),(0,.287)],coal)
            abac(b,.482,.149,.773,.141)
            b.path([(.274,.346),(.967,.301),(.758,.633),(.236,.494)],BLUE)
            b.rect(.217,.308,.907,.423,white)
            camozzi(b,.566,.362,.626,.104,BLUE)
            number(b,d.number,.334,.606,.462,.197,white)
        else:
            b.path([(.539,0),(1,0),(.981,.261),(.612,.243)],coal)
            text(b,'LOCTITE',.381,.152,.656,.113,white,'fast')
            abac(b,.416,.317,.751,.164)
            number(b,d.number,.327,.556,.381,.237,white,'bold')
    elif p in ('flap','flapRear'):
        b.clear(white)
        if p=='flap':
            text(b,'Marlboro',.498,.521,.899,.812,coal,'serif')
        else:
            chevrons(b,.497,.486,.961,.973,coal,red)
    elif p in ('rearWing','rearLogo'):
        b.clear(red)
