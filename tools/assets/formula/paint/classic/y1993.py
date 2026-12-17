"""Decoraciones de 1993 agrupadas por familia y aplicadas por chasis."""
from paint.classic.marks import paint_season
from paint.classic.bicester import march
from paint.classic.faenza import m193
from paint.classic.grove import fw14_15
from paint.classic.hethel import lotus107
from paint.classic.hinwil import c12
from paint.classic.huntingdon import lola93
from paint.classic.magny import ligier
from paint.classic.maranello import transverse
from paint.classic.milton import mugen
from paint.classic.ockham import yamaha020
from paint.classic.signes import venturi
from paint.classic.silverstone import jordan92
from paint.classic.witney import ben92_93

from paint.classic.mp48 import mp48

HANDLERS = {
    '1993-mclaren-mp4-8': mp48,
    '1993-benetton-b193': ben92_93,
    '1993-benetton-b193b': ben92_93,
    '1993-ferrari-f93a': transverse,
    '1993-footwork-fa13b': mugen,
    '1993-footwork-fa14': mugen,
    '1993-jordan-193': jordan92,
    '1993-larrousse-lh93': venturi,
    '1993-ligier-js39': ligier,
    '1993-lola-t93-30': lola93,
    '1993-lotus-107b': lotus107,
    '1993-march-cg911c': march,
    '1993-minardi-m193': m193,
    '1993-sauber-c12': c12,
    '1993-tyrrell-020c': yamaha020,
    '1993-tyrrell-021': yamaha020,
    '1993-williams-fw15c': fw14_15,
}


def draw(b, part, d, c, labels, alternate):
    return paint_season(HANDLERS, b, part, d, c)
