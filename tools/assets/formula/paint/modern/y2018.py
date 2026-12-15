"""Body graphics based on the photographs in research/modern/2018.json."""
from livery import pin
from paint.modern.hinwil import c37
from paint.modern.faenza import chrome
from paint.modern.brackley import long_car
from paint.modern.woking import mcl33
from paint.modern.silverstone import pink
from paint.modern.kannapolis import first
from paint.modern.marks import CARBON, PAPER, arc, icon, panel_seams, row, supplier, wash
from paint.modern.grove import martini
from paint.modern.trim import trim


def draw(b, part, d, c, l, alternate):
    if trim(b,part,d,c):
        return True
    painter = {
        'williams': martini,
        'haas': first,
        'force-india': pink,
        'mclaren': mcl33,
        'mercedes': long_car,
        'toro-rosso': chrome,
        'sauber': c37,
    }.get(d.team)
    return painter(b, part, d, c) if painter else False
