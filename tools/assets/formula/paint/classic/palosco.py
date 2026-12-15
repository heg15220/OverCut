"""Cuatro carrocerías de Fondmetal, de la herencia Osella al GR02."""
from paint.classic.craft import text, field, circle_e
from paint.classic.marks import Patch, IVORY, INK, BLUE, agip, gy, number, box


def sgomma(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.path([(.011,.379),(.055,.223),(.216,.088),(.687,.017),(.933,.012),
            (.967,.049),(.762,.114),(.363,.179),(.159,.299),(.128,.406)],IVORY)
    q.type('SgommaTutto',.513,.602,.954,.679,'fast',IVORY)
    q.path([(.734,.117),(.768,.008),(.829,.011),(.799,.103)],IVORY)


def plan(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.type('Lease Plan',.456,.559,.899,.833,'fast',BLUE)
    q.rect(.927,.08,.997,.97,'#EF6034')


def fa1me(b,p,d,c):
    navy,silver,white,black=d.art['colors']
    if p=='pod':
        b.clear(black)
        field(b,[(0,.209),(.369,.098),(.609,.092),(.983,.189),(1,.236)],silver,True)
    elif p=='deck':
        b.clear(silver)
        b.path([(0,0),(.66,0),(.781,.127),(.873,.287),(.924,.513),(.994,.83),(1,0)],navy)
        text(b,'FONDMETAL',.623,.583,.388,.133,navy,'black')
    elif p=='cover':
        b.clear(navy)
        text(b,'FONDMETAL',.581,.669,.652,.218,white,'black')
        text(b,'O. GROUILLARD',.806,.418,.206,.044,white)
    elif p=='tub':
        b.clear(navy)
        text(b,'brembo',.217,.811,.133,.05,white)
    elif p=='nose':
        b.clear(navy)
        agip(b,.501,.659,.536,.091)
        number(b,d.number,.492,.819,.865,.14,white)
    elif p=='frontWing':
        b.clear(black)
        b.rect(.039,.278,.987,.767,silver)
    elif p=='frontFlap':
        b.clear(silver)
        gy(b,.428,.482,.552,.291,INK)
        return True
    elif p=='rearEnd':
        b.clear(black)
        gy(b,.476,.201,.757,.114,white)
        number(b,d.number,.428,.568,.446,.238,white,'narrow')
    elif p in ('flap','flapRear'):
        b.clear(black)
        text(b,'FONDMETAL',.498,.519,.929,.684,white,'black')


def fondmetal(b,p,d,c):
    navy,silver,red,black=d.art['colors']
    fomet=d.year==1991
    gr02=d.id.endswith('02')
    yellow='#F6CF19'
    if p=='pod':
        b.clear(silver)
        if fomet:
            b.path([(.583,1),(.795,.018),(.871,0),(.657,1)],red)
            b.path([(.461,1),(.673,.028),(.712,0),(.499,1)],red)
            b.path([(.718,1),(.941,0),(1,0),(1,1)],red)
            b.path([(.893,1),(1,.404),(1,1)],navy)
        elif gr02:
            field(b,[(0,.11),(.441,.134),(.611,.169),(.686,.201),
                     (.753,.273),(.808,.442),(.851,.671),(.878,1),(1,1)],red,True)
            plan(b,.533,.523,.431,.223)
            text(b,'U.M. SISTEMI',.486,.752,.25,.081,navy,'bold')
            text(b,'PILOT',.286,.328,.147,.072,navy,'fast')
        else:
            b.path([(.684,0),(.889,.898),(1,.924),(1,0)],red)
            field(b,[(0,.171),(.538,.126),(.699,.128),(1,.154)],navy,True)
        b.rect(0,.851,1,1,black)
        for i,label in enumerate(('O.Z.', 'brembo','SKF','BBS')):
            text(b,label,.314+.165*i,.91,.096,.053,IVORY,'fast')
    elif p=='deck':
        if fomet:
            b.clear(silver)
            b.rect(.721,.008,.753,1,red)
            b.rect(.795,.009,.865,1,red)
            b.rect(.906,0,1,1,red)
        elif gr02:
            b.clear(red)
            field(b,[(0,.263),(.312,.219),(.824,.048),(1,0)],navy,True)
            b.path([(0,.329),(.181,.816),(.528,.944),(.659,.997),(0,1)],silver)
        else:
            b.clear(navy)
            b.path([(.717,0),(.687,1),(1,1),(1,0)],red)
            b.path([(.317,.899),(.645,.898),(.658,1),(.182,1)],silver)
    elif p=='cover':
        b.clear(navy)
        if fomet:
            text(b,'FONDMETAL',.622,.561,.582,.182,IVORY,'black')
            b.rect(.211,.899,.978,.921,silver)
        else:
            field(b,[(.421,0),(.497,.293),(.578,.436),(.793,.476),(1,.471)],red,True)
            sgomma(b,.738,.301,.359,.176)
            text(b,'FONDMETAL',.598,.684,.597,.16,IVORY,'black')
            if not gr02:
                circle_e(b,.86,.548,.027,.059)
    elif p=='cockpit':
        b.clear(navy)
        if fomet:
            text(b,'O. GROUILLARD',.647,.349,.293,.059,IVORY)
        else:
            text(b,'G. TARQUINI',.728,.451,.216,.063,IVORY)
    elif p=='tub':
        b.clear(navy)
        if not fomet:
            text(b,'FOPPAPEDRETTI',.138,.381,.237,.091,IVORY)
            box(b,'PILOT',.112,.591,.096,.137,IVORY,navy)
        if gr02:
            b.path([(.806,1),(.957,0),(1,0),(1,1)],red)
        else:
            b.path([(.727,1),(.861,0),(1,0),(1,1)],red)
    elif p=='nose':
        b.clear(navy)
        b.path([(0,.753 if gr02 else .69),(.504,.663 if gr02 else .613),
                (1,.753 if gr02 else .69),(1,1),(0,1)],red)
        agip(b,.5,.581,.516,.101)
        number(b,d.number,.5,.799,.821,.158,IVORY,'black')
        b.oval(.496,.931,.119,.021,IVORY)
    elif p=='frontEnd':
        b.clear(black)
        if gr02:
            b.path([(.044,.69),(.501,.571),(.807,.313),(.973,.597),
                    (.862,.968),(.133,1)],red)
            text(b,'3M',.386,.761,.457,.167,IVORY,'fast')
        else:
            b.path([(.049,.179),(.874,.631),(.988,.946),(.13,1)],yellow)
    elif p=='frontWing':
        b.clear(black)
        gy(b,.477,.681,.763,.234,IVORY)
    elif p=='frontFlap':
        b.clear(red if gr02 else black)
        return True
    elif p=='rearEnd':
        b.clear(black if gr02 else yellow)
        if fomet:
            text(b,'O·Z',.509,.211,.602,.141,black,'fast')
            text(b,'SPEEDLINE',.462,.407,.797,.099,red,'fast',10)
            number(b,d.number,.403,.606,.424,.225,black,'narrow')
        elif gr02:
            box(b,'Agip',.567,.166,.714,.147,yellow,black)
            text(b,'O·Z',.517,.394,.508,.113,IVORY,'fast')
            number(b,d.number,.421,.584,.477,.22,IVORY,'narrow')
        else:
            text(b,'CO.IND',.504,.409,.812,.123,black)
            text(b,'O·Z',.5,.191,.377,.112,black,'fast')
            number(b,d.number,.403,.601,.427,.195,black,'narrow')
    elif p in ('flap','flapRear','rearLogo'):
        b.clear(black)
        if p!='rearLogo' or gr02:
            text(b,'FONDMETAL',.496,.518,.916,.63,IVORY,'black')
