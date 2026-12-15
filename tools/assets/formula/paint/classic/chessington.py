"""Transición de MRD entre los BT59 y BT60, con tres libreas independientes."""
from paint.classic.craft import text, flag_name, field, stripe, circle_e
from paint.classic.marks import Patch, IVORY, INK, RED, bp, number, box
from paint.classic.partners import pirelli, yamaha


def mitsukoshi(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.type('MITSUKOSHI',.498,.391,.986,.695,'bold',ink)
    q.type('DEPARTMENT  STORES',.76,.91,.457,.175,'bold',ink)


def autumn(b,x,y,w,h,ink):
    # Símbolo de tres diamantes sobre el pod y la tapa del motor.
    q=Patch(b,x,y,w,h)
    for i,face in enumerate((RED,'#057761','#2281BC')):
        k=.173+i*.327
        q.path([(k-.174,.263),(k,.036),(k+.174,.263),(k,.486)],IVORY)
        q.path([(k-.132,.263),(k,.089),(k+.132,.263),(k,.43)],face)
    q.path([(.319,.446),(.507,.556),(.67,.446),(.556,.668),(.556,.834),
            (.421,.834),(.421,.651)],IVORY)
    q.type('YAMAZEN',.498,.924,.935,.132,'bold',ink)


def brabham91(b,p,d,c):
    navy,white,red,_=d.art['colors']
    bt59=d.id.endswith('59y')
    if p=='pod':
        b.clear(red if bt59 else navy)
        field(b,[(0,.243),(.317,.138),(.718,.117),(1,.128)],white,True)
        if bt59:
            number(b,d.number,.365,.519,.233,.552,white)
            # La A de AOBA pertenece a la deriva. En la pared roja del
            # BT59Y de Blundell está la doble onda de la marca de tejidos.
            text(b,'carvico',.827,.604,.252,.212,white,'round')
            q=Patch(b,.651,.538,.097,.36)
            for y in (.16,.462):
                q.path([(.073,y+.214),(.191,y+.163),(.303,y-.01),(.481,y-.071),
                        (.639,y-.033),(.789,y+.119),(.956,y+.183),(.912,y+.373),
                        (.743,y+.324),(.606,y+.227),(.496,y+.181),(.371,y+.208),
                        (.26,y+.39),(.063,y+.432)],white)
            q.oval(.271,.04,.108,.082,white)
            b.rect(.071,.928,1,1,INK)
            text(b,'YAMAZEN',.822,.979,.177,.054,white)
        else:
            b.rect(.053,.972,.994,1,white)
    elif p=='deck':
        b.clear(white)
        yamaha(b,.249,.714,.316,.173,red)
    elif p=='cover':
        b.clear(navy)
        if bt59:
            field(b,[(0,.858),(.558,.874),(.862,.9),(1,.863)],white)
            text(b,'YAMAHA',.292,.921,.242,.062,red,'fast')
        else:
            field(b,[(0,.956),(.619,.838),(1,.777)],white)
            field(b,[(.471,0),(.641,.034),(.802,.081),(1,.194)],white,True)
        mitsukoshi(b,.702,.331,.337,.139,white)
        if bt59:
            circle_e(b,.898,.233,.049,.097)
        else:
            bp(b,.884,.563,.084,.173)
    elif p=='cockpit':
        b.clear(navy)
        field(b,[(0,.667),(.388,.493),(.676,.259),(1,.162)],white)
        if bt59:
            b.rect(.194,.682,1,1,red)
            bp(b,.444,.611,.081,.14)
            flag_name(b,'BLUNDELL',None,.745,.492,.201,.057,navy)
        else:
            flag_name(b,'M. BRUNDLE',None,.753,.43,.241,.077,navy)
    elif p=='tub':
        b.clear(white)
        if bt59:
            field(b,[(0,.279),(.186,.337),(.424,.794),(.492,1)],red)
            field(b,[(.557,.884),(.683,.346),(.825,.175),(1,.041)],navy)
        else:
            for j,label in enumerate(('O.Z.', 'SHOWA', 'SHELL', 'BOSCH')):
                text(b,label,.068+.041*j,.617-.057*j,.106,.056,navy,'bold',-56)
            stripe(b,[(0,.179),(.273,.124),(.655,.14),(1,.092)],.027,navy)
    elif p=='nose':
        b.clear(navy)
        if bt59:
            b.path([(0,0),(1,0),(1,.416),(.496,.539),(0,.416)],red)
            b.path([(0,0),(1,0),(1,.37),(.496,.491),(0,.37)],white)
            number(b,d.number,.498,.609,.55,.124,white)
            yamaha(b,.501,.344,.792,.064,red)
        else:
            for a in (0,1):
                b.path([(a,0),(.497,.683)],white,.003)
            text(b,'AUTOBACS',.496,.422,.759,.057,'#F69439','fast')
            number(b,d.number,.501,.538,.527,.137,white,'fast')
            box(b,'YAMAZEN',.499,.735,.692,.055,red,white,'fast')
        bp(b,.503,.839,.416,.083)
        b.oval(.499,.953,.111,.022,white)
    elif p=='frontEnd':
        b.clear(navy)
        if not bt59:
            text(b,'MITSU',.35,.533,.474,.131,'#F9D158','fast')
        pirelli(b,.381,.762,.544,.148,white)
    elif p=='frontWing':
        b.clear(white)
        if not bt59:
            text(b,'SUMITOMO   MARINE',.528,.686,.856,.239,red,'fast')
    elif p=='frontFlap':
        b.clear(white)
        text(b,'M O D E L L O' if not bt59 else 'MITSUKOSHI',.491,.514,.835,.267,navy)
        return True
    elif p=='rearEnd':
        b.clear(navy)
        box(b,'AOBA',.492,.106,.881,.172,white,navy,'bold')
        text(b,'AUTOBACS',.496,.274,.793,.092,'#F88833','fast')
        if not bt59:
            text(b,'YAMAZEN',.502,.385,.68,.069,'#F1CA42','fast')
            number(b,d.number,.492,.611,.59,.274,white)
        else:
            b.rect(.108,.214,.849,.238,red)
    elif p in ('flap','flapRear'):
        b.clear(navy)
        pirelli(b,.497,.5,.934,.79,white)


def bt60b(b,p,d,c):
    pink,cyan,white,navy=d.art['colors']
    royal='#204399'
    if p=='pod':
        b.clear(cyan)
        text(b,'YAESU',.321,.541,.237,.501,white,'serif')
        text(b,'THE RADIO',.321,.239,.237,.084,white)
        autumn(b,.879,.536,.123,.583,white)
        stripe(b,[(0,.105),(.511,.088),(1,.062)],.021,white)
    elif p=='deck':
        b.clear(royal)
        field(b,[(0,.33),(.378,.268),(.729,.362),(1,.492)],cyan)
    elif p=='cover':
        b.clear(royal)
        field(b,[(0,1),(.264,.674),(.523,.273),(.604,0)],cyan,True)
        field(b,[(0,.832),(.395,.925),(.732,.883),(1,.842)],cyan)
        b.path([(.928,0),(1,0),(1,1),(.912,.884),(.869,.774),(.877,.594),(.928,.19)],pink)
        text(b,'JUDD V10',.717,.205,.317,.072,navy,'fast',edge=white,line=1)
        q=Patch(b,.671,.474,.197,.311)
        q.path([(.01,.5),(.399,0),(.949,.501),(.402,.998)],white)
        q.path([(.251,.507),(.499,.122),(.891,.496),(.541,.898)],'#E7496B')
        q.path([(.42,.525),(.645,.24),(.875,.498),(.667,.821)],white)
        text(b,'GalleyMatrix',.642,.736,.409,.126,'#F74F87','bold')
        circle_e(b,.859,.458,.046,.09)
    elif p=='cockpit':
        b.clear(royal)
        path=[(0,.325),(.141,.062),(.24,.041),(.278,.303),(.34,.459),
              (.414,.524),(.63,.448),(.801,.31),(1,.193)]
        stripe(b,path,.048,pink)
        stripe(b,path,.018,white,.049)
        flag_name(b,'DAMON HILL',None,.69,.609,.252,.078,white)
    elif p=='tub':
        b.clear(navy)
        field(b,[(0,.23),(.172,.307),(.35,.391),(.514,.543),(.653,.802),(.727,1),(1,1)],pink,True)
        text(b,'SIGNS',.147,.543,.172,.117,white,'serif')
        text(b,'OF THE TIMES',.148,.675,.168,.061,white)
    elif p=='nose':
        b.clear(pink)
        number(b,d.number,.497,.491,.678,.134,white,'fast',navy,3)
        autumn(b,.5,.697,.515,.131,navy)
    elif p=='frontEnd':
        b.clear(pink)
        text(b,'IMI PROMOTIONS',.384,.793,.657,.11,white,'serif')
    elif p in ('frontWing','frontFlap'):
        b.clear(pink)
        return True
    elif p=='rearEnd':
        b.clear(white)
        text(b,'BMS GROUP',.496,.162,.799,.101,navy)
        text(b,'Motorsport',.5,.341,.788,.099,cyan,'fast')
        number(b,d.number,.496,.633,.566,.32,navy)
    elif p in ('flap','flapRear'):
        b.clear(white)
        for x in (.141,.859):
            text(b,'ultra·tech',x,.481,.229,.529,'#AA4D6A','italic')
    elif p in ('rearWing','rearLogo'):
        b.clear(cyan)
