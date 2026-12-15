"""La transformación del C4 de Chaves y el S921 de Simtek para Andrea Moda."""
from paint.classic.craft import text, field, stripe, hardware, circle_e, flag_name
from paint.classic.marks import Patch, IVORY, RED, gy, agip, box, number


def galp(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.path([(.011,.517),(.107,.098),(.404,.048),(.196,.64)],'#DB2D2A')
    q.type('GALP',.515,.581,.838,.688,'fast','#096240')


def c4(b,p,d,c):
    white,grey,blue,coal=d.art['colors']
    if p=='pod':
        b.clear(white)
        b.rect(0,.944,1,.97,grey)
        for x in (.238,.314,.446,.641,.892):
            hardware(b,x,.864,.008,.024)
    elif p=='cover':
        b.clear(grey)
        b.path([(0,0),(1,0),(1,.622),(.826,.558),(.674,.401),(.565,.243),
                (.468,.067)],white)
        b.path([(.529,0),(1,0),(1,.584),(.892,.531),(.762,.404),(.631,.213)],blue)
        text(b,'prima',.812,.246,.278,.119,white)
        gy(b,.824,.499,.132,.054,white)
    elif p=='deck':
        b.clear(white)
        field(b,[(0,.392),(.486,.43),(.871,.291),(1,.203)],grey,True)
        text(b,'COLONI',.708,.721,.284,.066,grey,'italic')
    elif p in ('cockpit','tub'):
        b.clear(white)
        field(b,[(0,.41),(.31,.329),(.704,.313),(1,.338)],grey,True)
        if p=='cockpit':
            text(b,'P. CHAVES',.738,.46,.188,.064,grey)
    elif p=='nose':
        b.clear(grey)
        stripe(b,[(.077,.163),(.5,.464),(.919,.163)],.008,white)
        number(b,d.number,.492,.629,.703,.129,white,'fast')
        b.rect(.126,.74,.876,.825,white)
        galp(b,.504,.787,.707,.069)
    elif p=='frontEnd':
        b.clear(white)
        gy(b,.398,.708,.531,.133,coal)
    elif p=='frontWing':
        b.clear(white)
        text(b,'euroteam',.488,.686,.491,.192,'#C12835','fast')
    elif p=='frontFlap':
        b.clear(white)
        galp(b,.45,.593,.692,.522)
        return True
    elif p=='rearEnd':
        b.clear(white)
        galp(b,.499,.134,.742,.138)
        number(b,d.number,.508,.611,.578,.257,coal,'bold')
    elif p in ('flap','flapRear'):
        b.clear(white)
        galp(b,.502,.49,.79,.78)


def andrea(b,x,y,w,h,interim=False):
    q=Patch(b,x,y,w,h)
    q.type('AN',.146,.497,.28,.92,'bold',IVORY)
    q.rect(.306,.057,.331,.954,IVORY)
    q.path([(.339,.056),(.391,.067),(.452,.132),(.482,.243),(.496,.482),
            (.483,.716),(.447,.873),(.388,.945),(.339,.955)],IVORY)
    q.type('REA',.702,.5,.394,.911,'bold',IVORY)
    if interim:
        for i,col in enumerate(('#267449',IVORY,'#CD342B')):
            q.rect(.683,.33+.091*i,.725,.413+.091*i,col)
    for i,letter in enumerate('MODA'):
        q.type(letter,.922+i*.019,.144+i*.216,.048,.193,'bold',IVORY)


def caffi_set(b,p):
    # Kyalami, identificación en dos tomas de Caffi y el perfil de Commons.
    if p=='cockpit':
        brand='#2A61A7'
        q=Patch(b,.799,.465,.33,.182)
        q.type('bi',.127,.532,.253,.834,'italic',brand)
        q.oval(.387,.517,.122,.471,IVORY)
        q.type('e',.388,.501,.179,.66,'italic','#161D35')
        q.type('sse',.754,.573,.456,.623,'italic',brand)
    else:
        green='#17824E'
        b.rect(.028,.291,.222,.451,green)
        b.rect(.035,.307,.215,.435,IVORY)
        box(b,'dribbling',.125,.372,.171,.117,green,IVORY,'serif')
        b.rect(.028,.547,.198,.681,'#BB3432')
        b.rect(.028,.641,.198,.681,'#597499')
        text(b,'FAAM',.11,.616,.14,.127,IVORY,'fast')


def marche(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    for j,(label,ink) in enumerate((('INDUSTRIA','#E3304D'),('REGIONE','#3DB07B'),
                                    ('MARCHE',IVORY))):
        y0=.055+j*.338
        q.path([(0,y0+.106),(.919,y0+.097),(1,y0+.178),(.117,y0+.192)],'#1867DA')
        q.type(label,.347,y0+.106,.666,.208,'bold',ink,IVORY,2)


def andrea_moda(b,p,d,c):
    black,white,yellow,coal=d.art['colors']
    interim=d.id.endswith('c4b')
    if p=='pod':
        b.clear(black)
        andrea(b,.491 if interim else .703,.532,.49 if interim else .441,.455 if interim else .511,interim)
        if interim:
            b.path([(.823,.613),(.894,.628),(.893,.818),(.819,.813)],'#262932')
        b.rect(.111,.961,.996,1,coal)
    elif p=='deck':
        b.clear(black)
        if interim:
            box(b,'IMI',.686,.674,.143,.09,white,coal)
    elif p=='cover':
        b.clear(black)
        if interim:
            circle_e(b,.861,.239,.062,.131)
            flag_name(b,'A. Caffi',('#117749',white,'#CD3728'),.84,.377,.159,.049,white,True)
        else:
            marche(b,.688,.567,.473,.399)
    elif p=='cockpit':
        b.clear(black)
        if interim:
            caffi_set(b,p)
    elif p=='tub':
        b.clear(black)
        if interim:
            caffi_set(b,p)
        else:
            gy(b,.787,.37,.176,.093,white)
    elif p=='nose':
        b.clear(black)
        gy(b,.49,.273,.636,.039,white)
        number(b,d.number,.499,.489,.761,.144,white,'fast')
        agip(b,.501,.665,.572,.101)
        if not interim:
            b.rect(.267,.847,.734,.865,RED)
            b.rect(.267,.866,.734,.884,white)
    elif p=='frontEnd':
        b.clear(black)
        if interim:
            text(b,'BOSBY',.416,.737,.684,.231,white,'black')
    elif p=='frontWing':
        b.clear(black)
        if not interim:
            b.rect(.047,.543,.193,.843,'#E65237')
    elif p=='frontFlap':
        b.clear(black)
        if interim:
            text(b,'FAGGIOLATI-PUMPS',.468,.514,.818,.339,white)
        return True
    elif p=='rearEnd':
        b.clear(black)
        if interim:
            box(b,'Agip',.516,.114,.83,.137,yellow,coal)
        else:
            box(b,'Agip',.628,.138,.539,.119,yellow,coal)
        b.rect(.112,.252,.887,.489,'#361E27')
        text(b,'LD',.624,.371,.48,.177,white,'fast')
        for k in range(3):
            b.rect(.139,.294+.064*k,.318,.327+.064*k,white)
        for t in (.248,.488):
            b.rect(.115,t,.878,t+.011,white)
        number(b,d.number,.527,.647,.571,.214,white)
    elif p in ('flap','flapRear'):
        b.clear(black)
        if p=='flap' and not interim:
            text(b,'iGuzzini',.49,.527,.693,.651,'#F4884C','bold')
        else:
            andrea(b,.499,.492,.848,.796,interim)
