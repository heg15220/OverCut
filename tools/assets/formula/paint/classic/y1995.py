"""Decoraciones de 1995 agrupadas por familia y aplicadas por chasis."""
from paint.classic.marks import paint_season
from paint.classic.faenza import m195
from paint.classic.grove import fw16_17
from paint.classic.hinwil import c14
from paint.classic.independents import forti, pacific, simtek
from paint.classic.magny import js41
from paint.classic.maranello import transverse
from paint.classic.milton import hart
from paint.classic.ockham import tyrrell94
from paint.classic.signes import study95
from paint.classic.silverstone import peugeot
from paint.classic.witney import b195
from paint.classic.woking import mp4

HANDLERS = {
    '1995-benetton-b195': b195,
    '1995-ferrari-412t2': transverse,
    '1995-footwork-fa16': hart,
    '1995-forti-fg01': forti,
    '1995-jordan-195': peugeot,
    '1995-larrousse-lh95': study95,
    '1995-ligier-js41': js41,
    '1995-mclaren-mp4-10': mp4,
    '1995-mclaren-mp4-10b': mp4,
    '1995-mclaren-mp4-10c': mp4,
    '1995-minardi-m195': m195,
    '1995-pacific-pr02': pacific,
    '1995-sauber-c14': c14,
    '1995-simtek-s951': simtek,
    '1995-tyrrell-023': tyrrell94,
    '1995-williams-fw17': fw16_17,
    '1995-williams-fw17b': fw16_17,
}


def draw(b, part, d, c, labels, alternate):
    return paint_season(HANDLERS, b, part, d, c)
