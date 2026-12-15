"""Original paint masks for the 2009 chassis without existing models."""

from .marks import paint
from .cologne import toyota
from .milton import rauch, red_bull
from .woking import mclaren
from .grove import williams
from .silverstone import force_india


ARTISTS = {
    '2009-force-india-vjm02': force_india,
    '2009-williams-fw31': williams,
    '2009-mclaren-mp4-24': mclaren,
    '2009-red-bull-rb5': red_bull,
    '2009-toyota-tf109': toyota,
}


def draw(b, part, d, c, l, alternate):
    if part=='number' and d.id=='2009-red-bull-rb5':
        b.clear(c['base'])
        rauch(b,.502,.507,.734,.717)
        return True
    return paint(ARTISTS, b, part, d, c, l, alternate)
