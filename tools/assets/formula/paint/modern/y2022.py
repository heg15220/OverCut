"""UV layouts keyed to the selected configurations in research/modern/2022.json."""
from paint.modern.arese import racing
from paint.modern.arrow_19 import silverarrows
from paint.modern.charging import matte
from paint.modern.enstone_22 import electric
from paint.modern.faenza_20 import tauri
from paint.modern.green import racing_green
from paint.modern.grove_22 import royal
from paint.modern.haas_19 import rich
from paint.modern.woking_22 import woking
from paint.modern.trim import trim


PAINTERS = {
    'red-bull': matte,
    'williams': royal,
    'aston-martin': racing_green,
    'alpine': electric,
    'mclaren': woking,
    'alfa-romeo': racing,
    'haas': rich,
    'mercedes': silverarrows,
    'alphatauri': tauri,
}


def draw(b, part, d, c, l, alternate):
    if trim(b, part, d, c):
        return True
    painter = PAINTERS.get(d.team)
    return painter(b, part, d, c) if painter else False
