"""UV layouts keyed to the selected configurations in research/modern/2024.json."""
from paint.modern.arrow_24 import silver
from paint.modern.enstone_22 import electric
from paint.modern.green import racing_green
from paint.modern.grove_22 import royal
from paint.modern.haas_23 import money
from paint.modern.maranello_20 import ferrari
from paint.modern.sauber_23 import sauber
from paint.modern.woking_22 import woking
from paint.modern.trim import trim


PAINTERS = {
    'haas': money,
    'mercedes': silver,
    'kick-sauber': sauber,
    'williams': royal,
    'aston-martin': racing_green,
    'alpine': electric,
    'mclaren': woking,
    'ferrari': ferrari,
}


def draw(b, part, d, c, l, alternate):
    if trim(b, part, d, c):
        return True
    painter = PAINTERS.get(d.team)
    return painter(b, part, d, c) if painter else False
