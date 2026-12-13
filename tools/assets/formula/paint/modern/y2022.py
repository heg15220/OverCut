"""Body graphics based on the photographs in research/modern/2022.json."""
from livery import pin
from paint.modern.marks import CARBON, PAPER, arc, icon, panel_seams, row, supplier, wash
from paint.modern.charging import matte


def draw(b, part, d, c, l, alternate):
    painter = {
        'red-bull': matte,
    }.get(d.team)
    return painter(b, part, d, c) if painter else False
