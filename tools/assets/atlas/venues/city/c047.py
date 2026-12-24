"""Grant Park, the Michigan Avenue skyline and temporary concert stages."""
from venues.city.waterfront import OWN, prepare, construct, building, IVORY, STEEL, BLUE
from venues import chicago
from atlasgeo import shp


def draw(g, item, p, y, h):
    name = item["name"]
    c, u, v, w, d = g.axes(p)
    if name == "Buckingham Fountain":
        return True  # Surveyed four-level fountain drawn below.
    if "stage" in name:
        for i in (-1, 1):
            a = c+v*i*(d/2-1)
            for side in (-1, 1):
                g.lattice(a+u*side*(w/2-1), u, 1.4, y, y+h, STEEL)
            g.truss(a-u*w*.48, a+u*w*.48, y+h-2, y+h, STEEL)
        g.extrude(p, y-.3, y+2.1, "#222232", roof="#38383c")
        g.extrude(p, y+h-.25, y+h, "#222232", roof="#48474c", floor=True)
        g.box(c, u, w*.8, .45, y+2, y+h-2, "#191924")
        for sign in (-1, 1):
            g.sign("OVERCUT", c+v*sign*.25-u*w*.34*sign, c+v*sign*.25+u*w*.34*sign,
                   y+h*.41, y+h*.71, "#181d33", "#f7ba09")
    elif name == "Columbus monument pedestal":
        for i in range(4):
            g.post(c, min(d/2, 8)/(1+i), y+h*i/4, y+h*(i+1)/4, "#aca595", sides=20)
    elif name in ("Metropolitan Tower", "Auditorium Building", "The Blackstone"):
        top = {"Metropolitan Tower": 92., "Auditorium Building": 44., "The Blackstone": 75.}[name]
        building(g, dict(item, floors=round(top/4.2)), p, y, top)
        if name == "The Blackstone":
            for j in range(9):
                g.box(c, u, w*(.92-.038*j), d*(.93-.05*j),
                      y+top+j*(h-top)/9, y+top+(j+1)*(h-top)/9, "#588e84")
        else:
            width = min(21., w*.7, d*.82)
            finish = h-13 if name == "Metropolitan Tower" else h
            g.facade(p.minimum_rotated_rectangle.intersection(
                shp.Point(c).buffer(width/2, cap_style="square")),
                y+top, y+finish, 8, 3, "#c8bcaa", BLUE, IVORY)
            if finish < h:
                g.post(c, width*.65, y+finish, y+h-2, "#808f8f", sides=4, top=.8)
                g.post(c, 1.1, y+h-2, y+h, "#e8d591", "lamp")
    else:
        return False
    return True


def build(site, layer, stats, stands):
    return construct(site, layer, stats, draw)+chicago.build(site, layer, stats)
