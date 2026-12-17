"""Panel-level motifs for 1976 and 1986. RF-3D-02/05/06 and SRS 7.2.

The atlas mirrors geometry, but never lettering. Group components of
asymmetric badges in Patch to keep the reading order on both sides.
"""
from livery import contrast
from paint.classic.craft import flag_name, text, hardware, circle_e
from paint.classic.marks import (Patch, IVORY, INK, BLUE, RED, gy, agip, fiat,
                                 box, number, ford)
from paint.classic.partners import elf, pirelli, shell


def bmw(b,x,y,w,h):
    p=Patch(b,x,y,w,h)
    for r,col in ((.5,IVORY),(.47,INK),(.325,IVORY)):
        p.oval(.5,.5,r,r,col)
    for sign in (-1,1):
        p.path([(.5+u*sign,.5+v*sign) for u,v in
                [(0,0),(.30,0),(.28,.11),(.22,.21),(.13,.267),(0,.3)]],'#169AD1')
    p.type('BMW',.5,.1,.325,.083,'bold',IVORY)


def valvoline(b,x,y,w,h):
    p=Patch(b,x,y,w,h)
    p.path([(0,0),(.31,0),(.67,1),(.34,1)],'#283361')
    p.path([(.69,0),(1,0),(.695,.951),(.54,.485)],RED)


def inscribe(b,label,x,y,w,h,color=None):
    if not label:
        return
    ink=color or contrast(b.sample(x,y))
    if label=='Goodyear':
        gy(b,x,y,w,h,ink)
    elif label=='Pirelli':
        pirelli(b,x,y,w,h,ink)
    elif label=='elf':
        elf(b,x,y,w,h,ink)
    elif label=='Ford':
        ford(b,x,y,w,h)
    elif label=='Agip':
        agip(b,x,y,w,h)
    elif label=='FIAT':
        fiat(b,x,y,w,h)
    elif label=='HB':
        p=Patch(b,x,y,w,h)
        p.rect(0,0,.19,1,INK)
        p.rect(.25,0,.446,1,INK)
        p.rect(.15,.383,.336,.586,INK)
        p.rect(.545,0,.779,1,INK)
        p.oval(.772,.244,.21,.245,INK)
        p.rect(.53,.484,.761,1,'#DF5834')
        p.oval(.762,.742,.237,.259,'#DF5834')
    elif label=='Canon':
        box(b,label,x,y,w,h,IVORY,'#C72C24','serif',.048)
    elif label=='BMW':
        bmw(b,x,y,min(w,h/b.aspect),min(w*b.aspect,h))
    elif label=='Shell':
        shell(b,x,y,min(w,h/b.aspect*1.1),min(w*b.aspect*.91,h))
    elif label=='MARTINI':
        p=Patch(b,x,y,w,h)
        p.oval(.5,.5,.195,.5,RED)
        p.rect(0,.176,1,.824,IVORY)
        p.rect(.018,.222,.982,.778,INK)
        p.type(label,.5,.5,.87,.432,'bold',IVORY)
    elif label=='JPS':
        p=Patch(b,x,y,w,h)
        for k,ch in enumerate('JPS'):
            p.type(ch,.312+k*.193,.54 if k!=1 else .432,.409,.884,'serif',ink)
    elif label=='mase':
        p=Patch(b,x,y,w,h)
        p.rect(0,0,1,1,IVORY)
        p.type('mas',.381,.425,.68,.614,'black','#243B70')
        p.type('e',.827,.425,.207,.614,'black',RED)
        p.type('GENERATORS',.5,.836,.484,.11,'bold',INK)
    elif label=='LOTO':
        p=Patch(b,x,y,w,h)
        p.rect(0,0,1,1,IVORY)
        for k,ch in enumerate(label):
            u=.145+k*.237
            if ch=='O':
                p.oval(u,.5,.114,.417,RED)
                p.oval(u,.5,.071,.249,IVORY)
            else:
                p.type(ch,u,.5,.21,.805,'black',BLUE)
    elif label=='EL CHARRO':
        text(b,label,x,y,w,h,RED,'serif',edge=IVORY)
    elif label=='SIMOD':
        q=Patch(b,x,y,w,h)
        q.type('SIMOD',.5,.382,.983,.726,'fast',ink)
        q.type('SPORT',.831,.867,.307,.176,'fast',ink)
    else:
        face={'Marlboro':'serif','John Player Special':'serif','Copersucar':'round',
              'olivetti':'black','BARCLAY':'serif','GITANES':'black','Penthouse':'serif',
              'West':'serif','durex':'round','Valvoline':'fast',
              'TRAVELERS CHECKS':'bold','RIZLA+':'fast','Goodyear':'fast',
              'DATA GENERAL':'serif','Data General':'serif','De Longhi':'black',
              'PARNELLI JONES':'narrow','FIRST NATIONAL CITY':'condensed',
              'NATIONAL · HARRIS':'condensed','HB ALARMSYSTEMEN':'narrow',
              'ALARMSYSTEMEN':'narrow','DUCKHAMS':'fast','TENNECO':'fast',
              'Beatrice':'round','FUJITA':'fast',
              'MAPFRE':'black'}.get(label,'bold')
        text(b,label,x,y,w,h,ink,face)


def panel(b,p,d,c,l,alternate,custom):
    from paint.classic.marks import PANELS
    if p not in PANELS:
        return False
    if custom(b,p,d,c,l):
        return True
    ink=contrast(b.sample(.5,.5))
    if p=='nose':
        inscribe(b,l['nose'],.5,.335,.713,.067)
        number(b,d.number,.50,.624,.471,.173,ink,'narrow')
        inscribe(b,'Goodyear' if d.tyre=='goodyear' else d.tyre.title(),.5,.83,.674,.039)
        for x in (.184,.816):
            hardware(b,x,.872,.044,.011)
    elif p=='pod':
        inscribe(b,l['side'],.521,.504,.724,.357)
    elif p=='cover' and not d.open_hoop:
        inscribe(b,l['cover'],.632,.552,.44,.227)
    elif p=='cockpit':
        flag_name(b,l['cockpit'],None,.37,.45,.361,.127,ink)
        circle_e(b,.87,.456,.063,.151)
    elif p=='tub':
        inscribe(b,l['cover'],.177,.39,.273,.136)
    elif p=='frontWing':
        # The continuous shovel wings run to the centreline. Leave the
        # inner part bare where the nose sits above the printed surface.
        shovel=d.year==1976 and d.team in ('brm','fittipaldi','ligier','march',
                                          'maki','penske','shadow','surtees',
                                          'tyrrell','wolf-williams','ensign')
        inscribe(b,l['front'],.638 if shovel else .537,.561,
                 .496 if shovel else .647,.191 if shovel else .367)
    elif p=='rearEnd':
        if d.year==1976 and d.team in ('ensign','penske','parnelli','surtees','tyrrell','fittipaldi'):
            # Plain, unnumbered plates were common on these early wings.
            if d.team=='parnelli':
                inscribe(b,'Goodyear',.517,.71,.542,.117,BLUE)
            elif d.team=='penske':
                flag_color=BLUE if d.id.endswith('pc3') else RED
                b.rect(0,.71,1,.762,flag_color)
                inscribe(b,'Goodyear',.496,.456,.636,.117,BLUE)
            elif d.team=='tyrrell':
                inscribe(b,'Goodyear',.487,.363,.67,.155)
            elif d.team=='surtees':
                inscribe(b,l['rear'],.5,.542,.662,.226)
        else:
            number(b,d.number,.488,.424,.524,.392,ink,'narrow')
            inscribe(b,l['endplate'],.45,.765,.561,.107)
    elif p in ('flap','flapRear'):
        label=l['rear']
        h=.394 if label in ('Goodyear','Pirelli','TEXACO','ALARMSYSTEMEN') else .567
        inscribe(b,label,.5,.5,.736,h)
    elif p=='frontEnd':
        for x in (.183,.812):
            hardware(b,x,.68,.052,.11)
    return True
