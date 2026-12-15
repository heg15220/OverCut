"""Body graphics based on the photographs in research/modern/2017.json."""
from livery import pin
from paint.modern.hinwil import anniversary
from paint.modern.faenza import chrome
from paint.modern.charging import matte
from paint.modern.brackley import long_car
from paint.modern.woking import mcl32
from paint.modern.silverstone import pink
from paint.modern.enstone import works
from paint.modern.kannapolis import first
from paint.modern.grove import martini
from paint.modern.marks import CARBON, PAPER, arc, icon, panel_seams, row, supplier, wash
from paint.modern.scuderia import hybrid
from paint.modern.trim import trim


def draw(b, part, d, c, l, alternate):
    if trim(b,part,d,c):
        return True
    painter = {
        'ferrari': hybrid,
        'williams': martini,
        'haas': first,
        'renault': works,
        'force-india': pink,
        'mclaren': mcl32,
        'mercedes': long_car,
        'red-bull': matte,
        'toro-rosso': chrome,
        'sauber': anniversary,
    }.get(d.team)
    return painter(b, part, d, c) if painter else False
