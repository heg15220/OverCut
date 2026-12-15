"""UV layouts keyed to the selected configurations in research/modern/2020.json."""
from paint.modern.arese import racing
from paint.modern.charging import matte
from paint.modern.enstone import works
from paint.modern.faenza_20 import tauri
from paint.modern.grove_19 import transitional
from paint.modern.haas_19 import rich
from paint.modern.maranello_20 import ferrari
from paint.modern.silverstone import rp20
from paint.modern.woking import papaya
from paint.modern.trim import trim


PAINTERS = {
    'renault': works,
    'racing-point': rp20,
    'mclaren': papaya,
    'red-bull': matte,
    'williams': transitional,
    'alfa-romeo': racing,
    'haas': rich,
    'alphatauri': tauri,
    'ferrari': ferrari,
}


def draw(b, part, d, c, l, alternate):
    if trim(b, part, d, c):
        return True
    painter = PAINTERS.get(d.team)
    return painter(b, part, d, c) if painter else False
