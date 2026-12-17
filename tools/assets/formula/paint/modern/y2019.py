"""UV layouts keyed to the selected configurations in research/modern/2019.json."""
from paint.modern.arese import racing
from paint.modern.arrow_19 import silverarrows
from paint.modern.enstone import works
from paint.modern.faenza import chrome
from paint.modern.grove_19 import transitional
from paint.modern.haas_19 import rich
from paint.modern.sf90 import sf90
from paint.modern.silverstone import pink
from paint.modern.woking import papaya
from paint.modern.trim import trim


PAINTERS = {
    'ferrari': sf90,
    'renault': works,
    'racing-point': pink,
    'mclaren': papaya,
    'toro-rosso': chrome,
    'williams': transitional,
    'alfa-romeo': racing,
    'haas': rich,
    'mercedes': silverarrows,
}


def draw(b, part, d, c, l, alternate):
    if trim(b, part, d, c):
        return True
    painter = PAINTERS.get(d.team)
    return painter(b, part, d, c) if painter else False
