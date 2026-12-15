"""Decoraciones de 1991 agrupadas por familia y aplicadas por chasis."""
from paint.classic.marks import paint_season
from paint.classic.bicester import house
from paint.classic.brescia import dallara
from paint.classic.chessington import brabham91
from paint.classic.faenza import minardi12
from paint.classic.gonfaron import jh25b, jh27
from paint.classic.grove import fw14_15
from paint.classic.hethel import lotus102b
from paint.classic.magny import ligier
from paint.classic.maranello import transverse
from paint.classic.milton import porsche
from paint.classic.modena import modena291
from paint.classic.ockham import honda020
from paint.classic.palosco import fa1me, fondmetal
from paint.classic.perugia import c4
from paint.classic.signes import lc91
from paint.classic.witney import ben91

HANDLERS = {
    '1991-ags-jh25b': jh25b,
    '1991-ags-jh27': jh27,
    '1991-benetton-b190b': ben91,
    '1991-benetton-b191': ben91,
    '1991-brabham-bt59y': brabham91,
    '1991-brabham-bt60y': brabham91,
    '1991-coloni-c4': c4,
    '1991-dallara-f191': dallara,
    '1991-ferrari-642': transverse,
    '1991-ferrari-642-2': transverse,
    '1991-ferrari-643': transverse,
    '1991-fondmetal-fa1m-e': fa1me,
    '1991-fondmetal-fomet-1': fondmetal,
    '1991-footwork-a11c': porsche,
    '1991-footwork-fa12': porsche,
    '1991-footwork-fa12c': porsche,
    '1991-leyton-house-cg911': house,
    '1991-ligier-js35': ligier,
    '1991-ligier-js35b': ligier,
    '1991-lola-lc91': lc91,
    '1991-lotus-102b': lotus102b,
    '1991-minardi-m191': minardi12,
    '1991-modena-291': modena291,
    '1991-tyrrell-020': honda020,
    '1991-williams-fw14': fw14_15,
}


def draw(b, part, d, c, labels, alternate):
    return paint_season(HANDLERS, b, part, d, c)
