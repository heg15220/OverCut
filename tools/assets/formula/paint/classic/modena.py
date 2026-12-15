"""291 de Mauro Forghieri. Se reserva la cara del radiador en ambos pontones."""
from paint.classic.craft import text, circle_e
from paint.classic.marks import Patch, IVORY, INK, number, agip, gy, box, ital_flag


def radar(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.type('RADAR',.488,.469,.948,.726,'narrow',IVORY)
    q.path([(.541,.254),(.489,.673),(.527,.761),(.492,.994)],IVORY,.043)


def grana(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.path([(.014,.494),(.497,0),(.985,.488),(.509,1)],'#FFD332')
    q.type('GRANA',.499,.414,.56,.14,'bold',INK)
    q.type('PADANO',.505,.612,.655,.14,'bold',INK)


def victors(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.type('Victors',.492,.531,.901,.887,'serif',IVORY)
    q.path([(.014,.077),(.116,.051),(.164,.411),(.103,.307)],IVORY)


def modena291(b,p,d,c):
    indigo,yellow,red,coal=d.art['colors']
    if p=='pod':
        b.clear(indigo)
        b.rect(0,.875,1,1,red)
        b.rect(.751,.865,.904,.879,IVORY)
        grana(b,.816,.727,.083,.237)
        text(b,'BOSCH',.117,.81,.083,.049,IVORY,'bold')
    elif p=='deck':
        b.clear(indigo)
        victors(b,.688,.639,.241,.247)
        b.rect(.128,.641,.294,.851,yellow)
        agip(b,.156,.746,.043,.15)
        text(b,'Agip',.23,.749,.109,.147,INK,'bold')
    elif p=='cover':
        b.clear(indigo)
        radar(b,.752,.337,.293,.177)
        text(b,'Lamborghini',.376,.714,.214,.067,IVORY,'elegant')
        box(b,'Central Park',.675,.638,.394,.211,yellow,coal,'elegant')
        circle_e(b,.909,.435,.047,.094)
    elif p=='cockpit':
        b.clear(indigo)
        text(b,'Central Park',.753,.424,.252,.108,IVORY,'elegant')
    elif p=='tub':
        b.clear(indigo)
        text(b,'BOSS',.078,.767,.125,.061,IVORY,'serif')
        gy(b,.137,.327,.205,.092,IVORY)
        for k in range(5):
            x=.104+.028*k
            b.path([(x,.742),(x+.059,.523),(x+.068,.523),(x+.01,.742)],IVORY)
    elif p=='nose':
        b.clear(indigo)
        text(b,'Central Park',.496,.158,.661,.037,yellow,'elegant')
        grana(b,.502,.338,.351,.073)
        agip(b,.503,.479,.568,.091)
        number(b,d.number,.495,.663,.821,.151,IVORY,'bold')
        b.oval(.491,.868,.149,.031,IVORY)
        ital_flag(b,.491,.869,.228,.027)
    elif p=='frontEnd':
        b.clear(coal)
        text(b,'Bâtiments',.403,.594,.652,.138,IVORY,'serif')
        text(b,'& Ponts',.427,.764,.531,.133,IVORY,'serif')
    elif p=='frontWing':
        b.clear(coal)
        text(b,'ITALCOMPOSITI',.51,.737,.779,.172,IVORY,'fast')
        ital_flag(b,.241,.439,.132,.153)
    elif p=='frontFlap':
        b.clear(coal)
        text(b,'NOLAN',.449,.392,.541,.204,IVORY,'fast')
        gy(b,.452,.707,.571,.138,IVORY)
        return True
    elif p=='rearEnd':
        b.clear(coal)
        text(b,'Lamborghini',.485,.189,.779,.091,IVORY,'elegant')
        victors(b,.486,.365,.775,.162)
        number(b,d.number,.443,.612,.482,.207,yellow,'narrow')
    elif p in ('flap','flapRear'):
        b.clear(coal)
        for x in (.239,.757):
            victors(b,x,.491,.452,.756)
