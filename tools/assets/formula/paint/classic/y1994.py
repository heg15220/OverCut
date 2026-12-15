"""Decoraciones de 1994 agrupadas por familia y aplicadas por chasis."""
from paint.classic.marks import paint_season
from paint.classic.faenza import m194
from paint.classic.grove import fw16_17
from paint.classic.hethel import lotus107
from paint.classic.hinwil import c13
from paint.classic.independents import pacific, simtek
from paint.classic.magny import ligier
from paint.classic.maranello import transverse
from paint.classic.milton import matrix
from paint.classic.ockham import tyrrell94
from paint.classic.signes import tourtel
from paint.classic.silverstone import jordan92
from paint.classic.woking import mp4

HANDLERS = {
    '1994-ferrari-412t1b': transverse,
    '1994-footwork-fa15': matrix,
    '1994-jordan-194': jordan92,
    '1994-larrousse-lh94': tourtel,
    '1994-ligier-js39b': ligier,
    '1994-lotus-107c': lotus107,
    '1994-lotus-109': lotus107,
    '1994-mclaren-mp4-9': mp4,
    '1994-minardi-m193b': m194,
    '1994-minardi-m194': m194,
    '1994-pacific-pr01': pacific,
    '1994-sauber-c13': c13,
    '1994-simtek-s941': simtek,
    '1994-tyrrell-022': tyrrell94,
    '1994-williams-fw16': fw16_17,
    '1994-williams-fw16b': fw16_17,
}


def draw(b, part, d, c, labels, alternate):
    return paint_season(HANDLERS, b, part, d, c)
