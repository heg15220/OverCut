"""UV layouts keyed to the selected configurations in research/modern/2023.json."""
from paint.modern.grove_22 import royal
from paint.modern.haas_23 import money
from paint.modern.sauber_23 import sauber
from paint.modern.trim import trim


PAINTERS = {
    'haas': money,
    'alfa-romeo': sauber,
    'williams': royal,
}


def draw(b, part, d, c, l, alternate):
    if trim(b, part, d, c):
        return True
    painter = PAINTERS.get(d.team)
    return painter(b, part, d, c) if painter else False
