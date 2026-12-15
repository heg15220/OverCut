"""BMS T93/30 de 1993. Secuencias separadas para cada una de las seis crestas."""
from paint.classic.craft import text, field
from paint.classic.marks import Patch, IVORY, INK, gy, agip, number, box


def teeth(b,edge,offset,yellow,paint,above):
    field(b,[(x,y+offset) for x,y in edge],yellow,above)
    field(b,edge,paint,above)


def chesterfield(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.rect(.008,.113,.154,.814,'#D5242E')
    q.type('C',.077,.484,.107,.594,'serif',IVORY)
    q.type('hesterfield',.564,.504,.819,.833,'serif',INK)
    q.rect(.058,.024,.094,.864,'#D5242E')


def lola93(b,p,d,c):
    red,white,yellow,black=d.art['colors']
    if p=='pod':
        b.clear(red)
        text(b,'Lucchini',.637,.541,.366,.402,white,'narrow')
        agip(b,.348,.577,.118,.322)
        b.rect(.125,.921,1,1,black)
        b.path([(.134,0),(.548,.071),(.753,.112),(.979,.19),(.99,.158),(.462,.017)],white)
    elif p=='deck':
        b.clear(red)
        b.path([(0,.923),(.258,.784),(.521,.723),(.772,.69),(.981,.603),
                (.958,.791),(.814,.917),(.104,.986)],yellow)
        b.path([(0,.945),(.251,.86),(.848,.773),(.962,.68),(.947,.824),
                (.762,.983),(.175,.993)],white)
        teeth(b,[(.446,.921),(.514,.749),(.482,.947),(.574,.757),(.525,.973),
                 (.689,.738),(.631,.978),(.776,.675),(.733,.953),(.874,.556),
                 (.821,.81),(.971,.418),(1,.377)],-.092,yellow,white,False)
        b.path([(.902,0),(1,0),(1,.612),(.91,.854)],white)
    elif p=='cover':
        b.clear(red)
        teeth(b,[(.186,.617),(.384,.453),(.331,.585),(.49,.437),(.45,.603),
                 (.615,.436),(.562,.626),(.741,.428),(.703,.629),(.87,.435),
                 (.832,.649),(.971,.474),(1,.598)],.142,yellow,white,True)
        chesterfield(b,.679,.285,.449,.197)
        text(b,'ALMAR',.408,.803,.171,.071,white)
    elif p=='cockpit':
        b.clear(white)
        b.path([(0,0),(.633,.024),(.87,.251),(.604,1),(0,1)],yellow)
        b.path([(0,0),(.491,0),(.74,.298),(.518,1),(0,1)],red)
    elif p=='tub':
        b.clear(white)
        b.path([(0,0),(.227,.287),(.121,.24),(.222,.654),(.098,.478),(.249,1),(0,1)],yellow)
        b.path([(0,.161),(.103,.263),(.038,.366),(.143,.618),(.047,.544),(.154,1),(0,1)],red)
        teeth(b,[(.528,1),(.659,.441),(.723,.761),(.777,.328),(.786,.581),
                 (.934,.203),(1,.224)],-.102,yellow,red,False)
    elif p=='nose':
        b.clear(white)
        text(b,'SECOL',.508,.317,.669,.066,yellow,'italic')
        gy(b,.498,.429,.579,.043,black)
        teeth(b,[(0,.436),(.077,.581),(.19,.46),(.263,.627),(.367,.426),
                 (.497,.639),(.626,.428),(.737,.627),(.81,.46),(.924,.581),(1,.436)],-.063,yellow,red,False)
        number(b,d.number,.492,.769,.744,.142,white)
    elif p=='frontEnd':
        b.clear(white)
        box(b,'BOSSINI',.42,.695,.681,.215,white,black,'serif')
    elif p in ('frontWing','frontFlap'):
        b.clear(red)
        if p=='frontFlap':
            b.path([(.833,1),(.955,0),(1,0),(1,1)],yellow)
            text(b,'FRAMON',.432,.51,.643,.337,white)
        return True
    elif p=='rearEnd':
        b.clear(black)
        b.rect(.316,.035,1,1,red)
        box(b,'Agip',.664,.217,.59,.109,yellow,black)
        text(b,'SECOL',.663,.361,.525,.086,white)
        number(b,d.number,.555,.585,.393,.208,white,'narrow')
    elif p in ('flap','flapRear'):
        b.clear(black)
        text(b,'Chesterfield',.501,.488,.846,.709,white,'serif')
