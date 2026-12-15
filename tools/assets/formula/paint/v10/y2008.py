"""Original paint masks for the 2008 chassis without existing models."""

from .marks import paint
from .cologne import toyota
from .faenza import toro_rosso


ARTISTS = {
    '2008-toro-rosso-str2b': toro_rosso,
    '2008-toyota-tf108': toyota,
}


def draw(b, part, d, c, l, alternate):
    return paint(ARTISTS, b, part, d, c, l, alternate)
