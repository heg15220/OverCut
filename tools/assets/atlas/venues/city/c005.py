"""St Petersburg waterfront. Dimensions and glazing locations from sheet 5."""
from venues.city.waterfront import OWN, prepare, construct, dome, IVORY, STEEL, BLUE
from atlasgeo import np, shp


def draw(g, item, p, y, h):
    name = item["name"]
    c, u, v, w, d = g.axes(p)
    if name == "The Dali Museum":
        g.extrude(p, y-.5, y+h, "#a29e94", "stone", IVORY)
        q = np.asarray(p.exterior.coords)
        for a, b in zip(q, q[1:]):
            for t in np.arange(2, h, 2):
                g.beam((*a, y+t), (*b, y+t), .055, "#736e68")
            for t in np.arange(0, 1, 3/np.linalg.norm(b-a)):
                e = a+(b-a)*t
                g.beam((*e, y), (*e, y+h), .06, "#736e68")
        # Ellipsoidal lobes on the two façades and the roof lens.
        for x, z, rx, rz, base, rise in [(-207,-31,8,7,0,22.9), (-227,-16,13.5,4.5,0,13.7),
                                          (-221,-36,13.5,6.5,17.6,4.2)]:
            center = g.survey.local(np.array([[x,z]]))[0]
            dome(g, center, np.array([.94,.342]), np.array([-.342,.94]), rx, rz,
                 y+base, rise, "#437582", 24, 8)
    elif name == "Dali garden dome":
        dome(g, c, u, v, w/2, d/2, y, h, "#cfdee2")
    elif name.endswith("colonnade"):
        g.extrude(p, y+h-1.6, y+h, IVORY, roof=IVORY, floor=True)
        for t in np.linspace(-.46, .46, 17):
            for side in (-1, 1):
                q = c+u*w*t+v*side*d*.36
                if p.contains(shp.Point(q)):
                    g.post(q, .46, y-.5, y+h-1.6, IVORY)
    elif name.endswith("glass drum"):
        g.facade(p, y-.4, y+h, 3, 2.4, IVORY, "#357587", IVORY, sill=.09, pier=.06)
    elif name == "Albert Whitted control tower":
        g.post(c, 4.2, y-.4, y+h-5, "#bb9978", sides=4)
        for level in np.arange(2, h-5, 2):
            g.post(c, 4.3, y+level, y+level+.28, "#917451", sides=4)
        g.post(c, 5.3, y+h-5, y+h-4.5, IVORY, sides=8)
        g.post(c, 4.4, y+h-4.5, y+h-.6, BLUE, "glass", 8, 5.2)
        g.post(c, 5.7, y+h-.6, y+h, IVORY, sides=8)
        g.post(c, .12, y+h, y+h+3.8, STEEL, sides=6)
    elif name == "Al Lang Stadium grandstand":
        g.extrude(p, y-.6, y+3, "#908c87", roof=STEEL)
        for i in range(13):
            r = p.buffer(-i*.65, join_style="mitre")
            g.extrude(r, y+3+i*.93, y+3.93+i*.93, "#858990", roof="#467390")
    elif name == "Albert Whitted terminal":
        g.facade(p, y-.3, y+h-2, 2, 3, "#e5d8bd", BLUE, "#b76846")
        for side in (-1, 1):
            a, b = c+v*d*.53*side, u*w*.52
            g.m["stone"].quad((*(a-b), y+h-2), (*(a+b), y+h-2), (*(c+b), y+h), (*(c-b), y+h), "#ac5238")
    else:
        return False
    return True


def build(site, layer, stats, stands):
    return construct(site, layer, stats, draw)
