"""Footwork. El lazo del V12, las bandas de Mugen y las teselas de 1994-95."""
from paint.classic.craft import text, circle_e
from paint.classic.marks import Patch, IVORY, INK, bp, gy, ford, box, number
from paint.classic.partners import shell, footwork, toshiba
from paint.classic.y1990 import arrows_ribbon


def blaupunkt(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.oval(.063,.486,.061,.428,'#105BAC')
    q.type('BLAUPUNKT',.565,.505,.854,.842,'fast',ink)


def footprint(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.path([(.004,.072),(.343,.298),(.589,.258),(.941,.018),(.782,.437),
            (.873,.517),(.498,.971),(.313,.672),(.086,.524)],ink)
    q.path([(.223,.448),(.355,.408),(.443,.54),(.301,.525)],IVORY)
    q.path([(.708,.414),(.819,.384),(.635,.596),(.527,.596)],IVORY)


def porsche(b,p,d,c):
    early=d.id.endswith('11c')
    cosworth=d.id.endswith('12c')
    white,red,navy,black=d.art['colors']
    if p=='pod':
        b.clear(white)
        if not early:
            y=.229 if cosworth else .153
            b.path([(.267,1),(.441,1),(.607,y),(.394,y)],red)
            blaupunkt(b,.776,.806,.337,.137,navy if cosworth else black)
            for i,label in enumerate(('OZ','SKF','BBS')):
                text(b,label,.222,.529+.111*i,.085,.064,black)
        b.rect(.053,.968,1,1,black)
    elif p=='deck':
        b.clear(white)
        if not early:
            b.path([(.003,.628),(.203,.832),(.367,.992),(.272,.99),(.05,.788)],red)
    elif p=='cover':
        b.clear(white)
        footwork(b,.648,.594 if early else .531,.584,.302,red if early else navy if cosworth else black)
        if cosworth:
            ford(b,.779,.247,.111,.096)
        else:
            text(b,'PORSCHE',.744,.246,.22,.059,black,'bold')
        shell(b,.254 if early else .342,.731,.081,.136)
        text(b,'Shell',.337 if early else .451,.759,.104,.062,black)
        circle_e(b,.918,.525,.037,.081)
    elif p=='cockpit':
        b.clear(white)
        b.path([(.483,0),(.838,0),(1,.474),(1,.987),(.929,1),(.621,.297)],red)
        text(b,'M. ALBORETO',.344,.451,.19,.054,black)
    elif p=='tub':
        b.clear(white)
        b.path([(0,.139),(.092,.255),(.316,1),(.092,1),(0,.726)],red)
        arrows_ribbon(b,.147,.534,.272,.817,red,white)
        b.path([(.312,.506),(.798,.153),(.991,.3),(1,.726),(.504,.943),(.34,.968)],red)
    elif p=='nose':
        b.clear(white)
        text(b,'Footwork',.496,.254,.49,.032,red,'italic')
        number(b,d.number,.499,.468,.699,.149,red,'bold')
        shell(b,.501,.702,.476,.102)
        text(b,'Shell',.499,.782,.487,.043,black)
        b.path([(0,.867),(.499,1),(1,.867),(1,1),(0,1)],red)
    elif p=='frontEnd':
        b.clear(white)
        text(b,'Shell',.411,.734,.517,.192,black)
    elif p in ('frontWing','frontFlap'):
        b.clear(white)
        if p=='frontFlap':
            footwork(b,.485,.467,.798,.473,red)
        elif not early:
            blaupunkt(b,.476,.722,.714,.151,black)
        return True
    elif p=='rearEnd':
        b.clear(white)
        b.path([(.087,.366),(.101,.922),(.877,.965)],red)
        text(b,'CAMOZZI',.488,.459,.976,.109,navy if cosworth else black,'black',-48)
        number(b,d.number,.749,.207,.406,.229,red,'bold')
    elif p in ('flap','flapRear'):
        b.clear(white)
        footwork(b,.5,.477,.934,.751,red)
    elif p in ('rearWing','rearLogo'):
        b.clear(black)
        if p=='rearLogo':
            blaupunkt(b,.509,.547,.684,.531,white)


def mugen(b,p,d,c):
    white,red,green,black=d.art['colors']
    fa13=d.year==1992
    fa14=d.id.endswith('14')
    if p=='pod':
        b.clear(white)
        if fa14:
            b.path([(.313,0),(.575,0),(.819,1),(.542,1)],red)
            b.path([(.114,.798),(.233,.761),(.512,.653),(.655,.986),(.08,.986)],'#CED2CF')
            text(b,'O.Z.  brembo',.308,.886,.231,.067,black,'fast')
        else:
            # FA13 y FA13B. Las dos bandas bajan hacia el eje delantero.
            b.path([(.044,0),(.243,0),(.458,1),(.235,1)],red)
            b.path([(.414,0),(.652,0),(.863,1),(.617,1)],red)
            if fa13:
                text(b,'O.Z.  brembo',.263,.862,.18,.063,white,'fast')
        b.rect(.09,.961,.996,1,black)
    elif p=='deck':
        b.clear(white)
        if not fa14:
            b.path([(.28,.984),(.459,.993),(.426,.914),(.33,.9)],red)
        else:
            toshiba(b,.41,.569,.284,.104,black)
    elif p=='cover':
        b.clear(white)
        b.path([(.498,0),(1,0),(1,.293),(.784,.27),(.696,.194)],red)
        footwork(b,.671,.457,.525,.233,black)
        b.path([(.031,.892),(.184,.458),(.412,.471),(.532,.85)],green)
        bp(b,.354,.689,.114,.193)
        text(b,'MUGEN',.733,.743,.151,.049,black,'fast')
        if not fa13:
            text(b,'Footwork',.58,.734,.114,.046,red,'fast')
        circle_e(b,.916,.292,.039,.087)
    elif p=='tub':
        b.clear(white)
        if fa14:
            b.path([(0,.077),(.159,.216),(.334,.911),(.167,.991)],red)
            b.path([(.441,.113),(.643,.261),(.928,.98),(.823,.89)],red)
        else:
            b.path([(0,.09),(.22,.163),(.459,.947),(.127,.958),(0,.713)],red)
            b.path([(.473,.149),(.619,.208),(.905,.929),(.765,.968)],red)
        if fa13:
            text(b,'TOSHIBA',.139,.249,.193,.069,black)
    elif p=='cockpit':
        b.clear(white)
        footprint(b,.793,.427,.126,.159,red)
    elif p=='nose':
        b.clear(white)
        footprint(b,.495,.274,.354,.064,red)
        number(b,d.number,.5,.453,.693,.148,red,'bold')
        b.rect(0,.622,1,.789,green)
        bp(b,.503,.704,.575,.119)
    elif p=='frontEnd':
        b.clear(white)
        if not fa14:
            b.path([(.123,.091),(.792,.638),(.12,.77)],red)
    elif p=='frontWing':
        b.clear(white if fa13 or fa14 else red)
        if fa13:
            b.path([(.036,.391),(.887,.248),(.946,.719),(.016,.769)],red)
            box(b,'M',.197,.616,.219,.281,white,green)
        elif fa14:
            b.rect(.001,.195,1,.671,red)
            footwork(b,.534,.772,.406,.12,black)
        else:
            b.rect(.004,.815,1,1,white)
    elif p=='frontFlap':
        b.clear(red)
        if fa13:
            box(b,'MUGEN',.197,.554,.277,.444,white,green,'fast')
        else:
            footwork(b,.478,.629,.65,.297,white)
        return True
    elif p=='rearEnd':
        b.clear(white)
        if fa14:
            # La prolongación sobre la rueda forma parte de la misma UV.
            footprint(b,.194,.252,.166,.193,red)
            footwork(b,.189,.39,.295,.088,red)
            number(b,d.number,.154,.635,.187,.283,red,'bold')
        else:
            footprint(b,.509,.218,.36,.226,red)
            footwork(b,.497,.381,.716,.119,red)
            number(b,d.number,.464,.635,.582,.31,red,'bold')
    elif p in ('flap','flapRear'):
        b.clear(white)
        if fa13:
            toshiba(b,.498,.51,.92,.699,black)
        else:
            text(b,'J A P A N',.501,.497,.694,.749,black,'serif')
            for x in (.094,.908):
                footprint(b,x,.519,.097,.509,red)
    elif p=='rearWing':
        b.clear(white if fa13 else black)


def tile(b,u,v,w,h,ink):
    b.path([(u,v-h),(u+w,v),(u,v+h),(u-w,v)],ink)


def lattice(b,origin,y0,dx,dy,pattern,palette,lean=1):
    """Trama en diagonal. Las filas pares quedan encajadas en las impares."""
    for j,line in enumerate(pattern):
        x0=origin+dx*(j%2)
        for i,k in enumerate(line):
            if k!='.':
                tile(b,x0+dx*i*2*lean,y0+j*dy,dx*1.013,dy*1.011,palette[k])


def uliveto(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.path([(.014,.196),(.183,.059),(.228,.169),(.784,.089),(.996,.177),
            (.93,.643),(.815,.783),(.76,.677),(.384,.803),(.07,.754)],ink)
    q.type('ULIVETO',.499,.475,.886,.457,'narrow',IVORY)
    q.type('ACQUA MINERALE',.518,.899,.672,.121,'bold',ink)


def lee(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.path([(.013,.524),(.482,.002),(.978,.482),(.505,.991)],ink)
    q.type('Lee Cooper',.496,.504,.819,.352,'narrow',IVORY)


def globe(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    for angle in range(2):
        cx,cy=.128+.056*angle,.402+.206*angle
        q.oval(cx,cy,.078,.297,IVORY)
        q.oval(cx,cy,.051,.23,'#C62B36')
    q.path([(.024,.831),(.096,.622),(.16,.395),(.251,.202)],IVORY,.053)
    q.type('GLOBE',.614,.356,.683,.587,'serif',IVORY)
    q.type('COMMUNICATIONS S.R.L.',.614,.812,.687,.182,'bold',IVORY)


def salmilano(b,x,y,w,h,blue):
    """Monza 1994. Cartela azul, doble ribete y escudo tricolor."""
    q=Patch(b,x,y,w,h)
    for j,ink in enumerate((blue,IVORY,blue)):
        radius=.31-.039*j
        q.rect(.116,.665-radius,.884,.665+radius,ink)
        for u in (.116,.884):
            q.oval(u,.665,.103-.014*j,radius,ink)
    q.type('SALMILANO',.5,.673,.903,.311,'serif',IVORY)
    q.type('SALUMI',.193,.226,.312,.138,'serif',blue)
    q.path([(.357,.052),(.556,.052),(.554,.286),(.46,.473),(.375,.287)],blue)
    q.path([(.411,.227),(.429,.139),(.494,.143),(.525,.278),(.439,.307)],IVORY)
    for j,ink in enumerate(('#D3212A',IVORY,'#19714C')):
        q.path([(.523,.095+j*.122),(.608,.016+j*.122),(.605,.114+j*.122),
                (.534,.181+j*.122)],ink)


def matrix(b,p,d,c):
    white,blue,red,coal=d.art['colors']
    green='#147141'
    yellow='#F1DD14'
    inks=dict(w=white,b=blue,r=red)
    if p=='pod':
        b.clear(white)
        b.rect(.807,0,1,1,blue)
        lattice(b,.607,.011,.041,.119,['.b.ww.','bb.w.','.bbb.w','..b.r','b.bbw.',
                                              'bb..w','.bbbb.','.br...','b.w...'],inks)
        q=Patch(b,.539,.499,.296,.599)
        q.path([(.049,.367),(.353,.002),(.439,.117),(.526,.015),(.635,.141),
                (.742,.026),(.961,.329),(.887,.469),(.991,.643),(.742,.971),
                (.633,.842),(.534,.993),(.428,.855),(.319,.978),(.069,.677),
                (.164,.521)],yellow)
        tile(b,.349,.388,.021,.073,yellow)
        q.type('matrix',.493,.438,.672,.226,'bold',coal)
        q.type('design',.511,.674,.645,.193,'bold',coal)
        for j in range(3):
            u=.138+j*.049
            b.rect(u,.72,u+.035,.769,blue)
            b.rect(u,.781,u+.035,.799,red)
            b.rect(u,.817,u+.035,.855,blue)
        b.rect(0,.946,1,1,coal)
    elif p=='deck':
        b.clear(white)
        b.rect(.839,0,1,1,blue)
        lattice(b,.677,.067,.041,.092,['b.bb.','..br.','b.bbw','..b.w','brbbb',
                                             '.bb..','.bbbw','.b.ww','b.b..','.bb..','..bw.'],inks)
    elif p=='cover':
        b.clear(white)
        b.path([(.522,0),(1,0),(1,.303),(.897,.532),(.814,.394),(.75,.49)],red)
        lattice(b,.582,.338,.039,.081,['..rrr.','.rrr..','...rwr','.rb...','..br..',
                                              '...r..','..b...'],inks)
        globe(b,.781,.201,.254,.189)
        salmilano(b,.486,.614,.242,.183,blue)
        ford(b,.281,.819,.127,.097)
    elif p=='sill':
        b.clear(white)
        lee(b,.508,.653,.839,.436,red)
        lee(b,.522,.277,.392,.182,red)
        tile(b,.223,.244,.065,.066,blue)
    elif p=='cockpit':
        b.clear(white)
        uliveto(b,.747,.438,.402,.191,green)
        tile(b,.503,.314,.068,.103,green)
    elif p=='tub':
        b.clear(blue)
        b.path([(0,0),(.151,0),(.351,.593),(.107,.981),(0,1)],white)
        lattice(b,.117,.086,.051,.133,['..w.','b...','.w.w','.b..','..wr',
                                              '.b..','.ww.'],inks)
        tile(b,.773,.572,.043,.076,red)
        gy(b,.666,.191,.179,.069,white)
    elif p=='nose':
        b.clear(blue)
        b.rect(0,0,1,.269,white)
        lattice(b,.049,.223,.129,.027,['b.ww','.bb.','.ww.','w..b','r.w.','..w.'],inks)
        uliveto(b,.498,.15,.887,.089,green)
        gy(b,.496,.471,.764,.046,white)
        number(b,d.number,.499,.646,.876,.175,white)
        ford(b,.497,.816,.598,.068)
    elif p=='frontEnd':
        b.clear(blue)
        tile(b,.195,.691,.068,.142,white)
        tile(b,.356,.691,.068,.142,red)
        tile(b,.501,.69,.068,.142,blue)
    elif p in ('frontWing','frontFlap'):
        b.clear(blue if p=='frontWing' else red)
        if p=='frontFlap':
            tile(b,.369,.513,.287,.56,white)
            text(b,'Unit',.381,.47,.216,.269,red)
        else:
            b.rect(.028,.137,.986,.641,red)
        return True
    elif p=='rearEnd':
        b.clear(white)
        b.path([(0,0),(.577,0),(.303,.151),(.404,.297),(.27,.463),
                (.335,.587),(.178,.74),(.315,.926),(0,1)],blue)
        lattice(b,.203,.153,.083,.061,['.b...','b.b.','.wb..','b...','.b...'],inks)
        text(b,'CABERG',.631,.121,.618,.084,blue,'fast')
        salmilano(b,.584,.406,.589,.139,blue)
        number(b,d.number,.652,.567,.544,.238,red,'bold')
    elif p in ('flap','flapRear'):
        b.clear(white)
        for x,y,k in ((.167,.271,blue),(.311,.761,blue),(.864,.616,red)):
            tile(b,x,y,.054,.309,k)
        b.rect(0,.923,1,1,blue)
    elif p=='rearWing':
        b.clear(coal)


def hype(b,x,y,w,h,ink,outline=False):
    q=Patch(b,x,y,w,h)
    if outline:
        q.type('HYPE',.496,.494,.961,.898,'fast','#103587',IVORY,4)
        q.type('HYPE',.499,.416,.962,.511,'fast','#E32173')
        q.rect(.052,.704,.91,.761,'#EFD73A')
        q.rect(.037,.796,.907,.911,'#24B5D9')
    else:
        q.type('hype',.49,.497,.944,.939,'fast',ink)


def unimat(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.type('UNIMAT',.492,.637,.98,.69,'regular',INK)
    q.path([(.686,.224),(.783,.092),(.983,.248)],'#142349')
    for i,ink in enumerate(('#CD2039','#1A7597','#DBA823')):
        u=.632+i*.056
        q.path([(u,.258),(u+.038,.154),(u+.117,.028),(u+.158,.023),
                (u+.087,.173),(u+.055,.258)],ink)


def hart(b,p,d,c):
    white,red,blue,coal=d.art['colors']
    yellow='#FAD232'
    pink='#DD3684'
    inks=dict(w=white,b=blue,r=red,m=pink)
    if p=='pod':
        b.clear(white)
        unimat(b,.702,.568,.485,.553)
        lattice(b,.462,.006,.04,.109,['rm.rmr.b.','..m..r.r','..m.r..m.'],inks)
        text(b,'SASOL',.262,.159,.137,.058,blue)
        b.rect(0,.927,1,1,coal)
    elif p=='deck':
        b.clear(white)
        lattice(b,.563,.053,.041,.093,['.r..m.','...m..','r...m.','..r.mm','...rm.',
                                              '..r...','.mr..m','...rr.','...mr.','..r..m','..m.r.'],inks)
        b.path([(0,0),(.286,0),(.374,.531),(.266,.982),(0,1)],blue)
    elif p=='cover':
        b.clear(white)
        b.path([(.599,.04),(.818,.231),(.75,.314),(.819,.51),(.936,.356),
                (1,.494),(1,0),(.709,0)],red)
        b.path([(0,.197),(.263,.332),(.447,.421),(.67,.646),(.551,.861),
                (.216,.952),(0,1)],blue)
        lattice(b,.642,.212,.049,.097,['..r..','...wr','.wr..','..ww.','..r..'],inks)
        text(b,'SASOL',.442,.667,.311,.123,white,'fast')
        tile(b,.61,.787,.061,.118,blue)
    elif p=='cockpit':
        b.clear(white)
        box(b,'TECNO FERRARI',.722,.361,.398,.119,red,white,'fast')
    elif p=='sill':
        b.clear(white)
        q=Patch(b,.248,.456,.281,.283)
        q.path([(.021,.028),(.851,.028),(.957,.182),(.928,.312),(.813,.402),
                (.967,.613),(.603,.614),(.531,.451),(.386,.447),(.39,.621),
                (.019,.621)],blue)
        q.rect(.386,.163,.561,.259,white)
        q.type('RICARDO',.49,.819,.941,.227,'black',blue)
        box(b,'LATI',.418,.751,.409,.162,blue,white,'black')
        text(b,'T E C H N O P O L Y M E R S',.417,.875,.522,.039,coal)
    elif p=='tub':
        b.clear(red)
        b.path([(0,0),(.226,0),(.399,.327),(.296,.86),(.104,1),(0,1)],white)
        lattice(b,.149,.174,.036,.089,['..m.w','..w..','w.rrw','.w.w.','b.r..',
                                              '..r..','.r.r.','..r.w'],inks)
        text(b,'hype',.785,.537,.138,.093,yellow,'fast')
    elif p=='nose':
        b.clear(red)
        b.rect(0,0,1,.198,white)
        lattice(b,.118,.145,.116,.024,['r..r','.m..','wr.w','m.w.','.w.w'],inks)
        text(b,'LATI',.483,.328,.6,.052,white)
        hype(b,.498,.44,.709,.068,yellow)
        number(b,d.number,.499,.678,.863,.159,yellow)
        b.oval(.502,.831,.204,.039,white)
        text(b,'Hart',.498,.829,.327,.036,blue,'italic')
    elif p=='frontEnd':
        b.clear(red)
        hype(b,.42,.662,.646,.213,yellow)
    elif p in ('frontWing','frontFlap'):
        b.clear(red)
        if p=='frontFlap':
            hype(b,.283,.5,.409,.402,yellow)
        elif p=='frontWing':
            text(b,'ENERGY DRINK',.466,.693,.682,.129,yellow)
        return True
    elif p=='rearEnd':
        b.clear(blue)
        hype(b,.51,.238,.798,.269,yellow,True)
        number(b,d.number,.47,.581,.605,.281,yellow)
    elif p in ('flap','flapRear'):
        b.clear(blue)
        hype(b,.496,.489,.956,.953,yellow,True)
    elif p=='rearWing':
        b.clear(blue)
