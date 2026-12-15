"""Decoraciones de 1992 agrupadas por familia y aplicadas por chasis."""
from paint.classic.marks import paint_season
from paint.classic.bicester import march
from paint.classic.brescia import dallara
from paint.classic.chessington import bt60b
from paint.classic.faenza import minardi12
from paint.classic.hethel import lotus92
from paint.classic.magny import ligier
from paint.classic.maranello import transverse
from paint.classic.milton import mugen
from paint.classic.ockham import yamaha020
from paint.classic.palosco import fondmetal
from paint.classic.perugia import andrea_moda
from paint.classic.signes import venturi
from paint.classic.silverstone import jordan92
from paint.classic.witney import ben91, ben92_93
from paint.classic.woking import mp4

HANDLERS = {
    '1992-andrea-moda-c4b': andrea_moda,
    '1992-andrea-moda-s921': andrea_moda,
    '1992-benetton-b191b': ben91,
    '1992-benetton-b192': ben92_93,
    '1992-brabham-bt60b': bt60b,
    '1992-dallara-f192': dallara,
    '1992-ferrari-f92a': transverse,
    '1992-ferrari-f92at': transverse,
    '1992-fondmetal-gr01': fondmetal,
    '1992-fondmetal-gr02': fondmetal,
    '1992-footwork-fa13': mugen,
    '1992-jordan-192': jordan92,
    '1992-ligier-js37': ligier,
    '1992-lotus-102d': lotus92,
    '1992-lotus-107': lotus92,
    '1992-march-cg911b': march,
    '1992-mclaren-mp4-6b': mp4,
    '1992-mclaren-mp4-7a': mp4,
    '1992-minardi-m191b': minardi12,
    '1992-minardi-m192': minardi12,
    '1992-tyrrell-020b': yamaha020,
    '1992-venturi-lc92': venturi,
}


def draw(b, part, d, c, labels, alternate):
    return paint_season(HANDLERS, b, part, d, c)
