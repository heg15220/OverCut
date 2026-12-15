"""Original paint masks for the 2006 chassis without existing models."""

from .marks import paint
from .cologne import toyota
from .hinwil import bmw_sauber
from .leafield import sa05


ARTISTS = {
    '2006-super-aguri-sa05': sa05,
    '2006-bmw-sauber-f1-06': bmw_sauber,
    '2006-toyota-tf106b': toyota,
}


def draw(b, part, d, c, l, alternate):
    return paint(ARTISTS, b, part, d, c, l, alternate)
