"""UV layouts keyed to the selected configurations in research/modern/2021.json."""
from paint.modern.arese import racing
from paint.modern.arrow_19 import silverarrows
from paint.modern.faenza_20 import tauri
from paint.modern.green import racing_green
from paint.modern.grove_19 import transitional
from paint.modern.haas_19 import rich
from paint.modern.maranello_20 import ferrari
from paint.modern.trim import trim


PAINTERS = {
    'williams': transitional,
    'aston-martin': racing_green,
    'alfa-romeo': racing,
    'haas': rich,
    'mercedes': silverarrows,
    'alphatauri': tauri,
    'ferrari': ferrari,
}


def draw(b, part, d, c, l, alternate):
    if trim(b, part, d, c):
        return True
    painter = PAINTERS.get(d.team)
    return painter(b, part, d, c) if painter else False
