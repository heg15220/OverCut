"""Dos libreas sucesivas de AGS, de la cuña blanca a la cinta tricolor."""
from paint.classic.craft import stripe, field, text, flag_name
from paint.classic.marks import Patch, IVORY, INK, RED, gy, number, ford
from paint.classic.partners import ags_badge, elf


def mta(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.path([(.002,.231),(.206,.231),(.206,.747),(.123,.747),
            (.123,.492),(.002,.492)],ink)
    q.path([(.002,.022),(.284,.022),(.284,.914)],ink,.071)
    q.type('mta',.674,.543,.594,.724,'black',ink)


def fiori(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    for dx,r in ((.189,.127),(.828,.112)):
        q.oval(dx,.466,r,.236,'#EFD389')
        q.oval(dx,.464,r*.807,.188,'#162464')
    q.path([(.038,.384),(.271,.237),(.49,.442),(.569,.173),(.729,.082),
            (.843,.289),(.996,.331),(.78,.263),(.66,.441),(.581,.349),
            (.455,.527),(.335,.441)],'#FFBF31')
    q.type('PAOLO FIORI',.498,.855,.947,.232,'bold',IVORY)


def jh25b(b,p,d,c):
    white,blue,yellow,black=d.art['colors']
    if p=='pod':
        b.clear(white)
        number(b,d.number,.657,.433,.091,.389,black,'narrow')
        text(b,'FAURE',.456,.534,.207,.226,black,'black')
        text(b,'ÉQUIPEMENT',.451,.739,.166,.057,black,'bold')
        b.rect(.074,.924,.781,.963,blue)
    elif p=='cover':
        b.clear(white)
        b.path([(.006,.61),(.353,.418),(.494,.488),(.63,.775),(.43,.861),(.191,.879)],blue)
        b.path([(.185,.454),(.314,.321),(.937,.922),(.812,.945)],blue)
        mta(b,.746,.549,.173,.082,'#D2961B')
    elif p=='deck':
        b.clear(white)
        b.path([(.083,.093),(.43,.382),(.816,.799),(.695,.741),(.202,.325)],blue)
        b.path([(.267,0),(.631,.141),(.84,.683),(.579,.414)],blue)
    elif p=='cockpit':
        b.clear(white)
        flag_name(b,'S. JOHANSSON',None,.26,.293,.154,.064,INK)
        gy(b,.843,.502,.142,.062,black)
    elif p=='tub':
        b.clear(white)
        b.path([(.328,.008),(.382,.0),(.824,.81),(.814,.864)],blue)
        b.path([(.473,.0),(.664,.0),(.779,.453),(.695,.29)],blue)
    elif p=='nose':
        b.clear(white)
        for offset,thick in ((.315,.096),(.47,.044)):
            b.path([(0,offset),(1,offset+.217),(1,offset+.217+thick),(0,offset+thick)],blue)
        number(b,d.number,.506,.784,.644,.144,blue)
        text(b,'AGS',.506,.934,.428,.035,blue,'fast')
    elif p=='frontEnd':
        b.clear(blue)
        text(b,'CAISSE GÉNÉRALE',.412,.508,.577,.132,white,'bold')
        text(b,'DU VAR',.409,.698,.288,.114,white)
    elif p=='frontWing':
        b.clear(black)
        b.rect(.035,.489,.932,.643,blue)
        b.rect(.033,.562,.096,.76,yellow)
    elif p=='frontFlap':
        b.clear(black)
        b.rect(.186,.288,.733,.654,yellow)
        b.rect(.219,.323,.699,.612,white)
        text(b,'FAURE',.465,.452,.358,.212,black)
        return True
    elif p=='rearEnd':
        b.clear(black)
        gy(b,.48,.201,.643,.057,white)
        mta(b,.463,.349,.318,.074,white)
        text(b,'FAURE',.482,.469,.476,.078,white)
        ford(b,.499,.589,.441,.094)
    elif p in ('rearWing','flap','flapRear'):
        b.clear(black)
        if p!='rearWing':
            for x in (.039,.961):
                b.rect(x-.023,.137,x+.023,.868,yellow)


def jh27(b,p,d,c):
    blue,azure,yellow,black=d.art['colors']
    orange='#F47918'
    red='#BD2632'
    if p=='pod':
        b.clear(blue)
        number(b,d.number,.892,.36,.076,.412,IVORY,'narrow')
        fiori(b,.656,.478,.176,.401)
        for i,k in enumerate(('EXIDE','FAURE','PIONEER')):
            text(b,k,.35,.415+i*.104,.074,.061,IVORY)
    elif p=='deck':
        b.clear(blue)
    elif p=='cover':
        b.clear(blue)
        b.path([(.797,-.01),(.821,.219),(.853,.52),(.861,.838),
                (.933,.989),(1,1),(1,0)],red)
        b.path([(.83,0),(.853,.225),(.889,.622),(.89,.834),(.963,.971),(1,1),(1,0)],orange)
        b.path([(.844,0),(.876,.236),(.919,.666),(.921,.847),(1,.957),(1,0)],yellow)
        text(b,'FILLING',.697,.297,.191,.085,IVORY,'serif')
        mta(b,.715,.583,.157,.088,IVORY)
        text(b,'FORMULE 1',.758,.795,.125,.027,IVORY)
    elif p in ('cockpit','tub'):
        b.clear(azure)
        line=([(0,.028),(.137,.331),(.241,.452),(.53,.49),(.87,.487),(1,.51)] if p=='cockpit'
              else [(0,.299),(.081,.344),(.192,.458),(.277,.602),(.449,1.)])
        field(b,line,blue)
        f=.131 if p=='cockpit' else .089
        stripe(b,line,f,yellow)
        stripe(b,line,f*.46,orange,f)
        stripe(b,line,f,red,f*1.46)
        if p=='tub':
            b.oval(.149,.627,.064,.148,IVORY)
            text(b,'Coca-Cola',.151,.62,.107,.116,red,'elegant',-27)
        else:
            flag_name(b,'G. TARQUINI',['#179350',IVORY,RED],.332,.251,.189,.06,blue,True)
    elif p=='nose':
        b.clear(azure)
        elf(b,.493,.564,.557,.073)
        number(b,d.number,.496,.733,.522,.11,IVORY,'black')
        ags_badge(b,.493,.893,.317,.043)
    elif p=='frontWing':
        b.clear(black)
    elif p=='frontEnd':
        b.clear(black)
        text(b,'CAISSE GÉNÉRALE',.401,.482,.543,.113,IVORY,'bold')
        text(b,'DU VAR',.398,.64,.231,.104,IVORY)
    elif p=='rearEnd':
        b.clear(black)
        gy(b,.451,.143,.774,.057,IVORY)
        for size,col in ((.167,IVORY),(.144,black),(.126,IVORY),(.109,'#B8984E')):
            b.oval(.488,.426,size,size*.625,col)
        text(b,'AGS',.49,.609,.302,.044,IVORY,'bold')
    elif p in ('rearWing','flap','flapRear'):
        b.clear(black)
        if p!='rearWing':
            for x in (.031,.969):
                b.rect(x-.021,.14,x+.021,.883,yellow)
