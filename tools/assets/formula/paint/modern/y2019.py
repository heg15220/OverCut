"""Body graphics based on the photographs in research/modern/2019.json."""
from livery import pin
from paint.modern.faenza import chrome
from paint.modern.woking import papaya
from paint.modern.silverstone import pink
from paint.modern.marks import CARBON, PAPER, arc, icon, panel_seams, row, supplier, wash
from paint.modern.enstone import works


def draw(b, part, d, c, l, alternate):
    painter = {
        'renault': works,
        'racing-point': pink,
        'mclaren': papaya,
        'toro-rosso': chrome,
    }.get(d.team)
    return painter(b, part, d, c) if painter else False
