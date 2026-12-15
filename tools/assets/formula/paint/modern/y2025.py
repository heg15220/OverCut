"""UV layouts keyed to the selected configurations in research/modern/2025.json."""
from paint.modern.arrow_24 import silver
from paint.modern.faenza_25 import bulls
from paint.modern.haas_23 import money
from paint.modern.sauber_23 import sauber
from paint.modern.trim import trim


PAINTERS = {
    'haas': money,
    'mercedes': silver,
    'kick-sauber': sauber,
    'racing-bulls': bulls,
}


def draw(b, part, d, c, l, alternate):
    if trim(b, part, d, c):
        return True
    painter = PAINTERS.get(d.team)
    return painter(b, part, d, c) if painter else False
