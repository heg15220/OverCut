"""Body graphics based on the photographs in research/modern/2020.json."""
from livery import pin
from paint.modern.charging import matte
from paint.modern.woking import papaya
from paint.modern.silverstone import rp20
from paint.modern.marks import CARBON, PAPER, arc, icon, panel_seams, row, supplier, wash
from paint.modern.enstone import works


def draw(b, part, d, c, l, alternate):
    painter = {
        'renault': works,
        'racing-point': rp20,
        'mclaren': papaya,
        'red-bull': matte,
    }.get(d.team)
    return painter(b, part, d, c) if painter else False
