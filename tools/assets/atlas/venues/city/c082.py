"""Belle Isle. Temporary pit stalls, Scott fountain and island landmarks."""
from venues.city.waterfront import OWN, prepare, construct, basin, dome, IVORY, BLUE
from atlasgeo import np, math


def draw(g, item, p, y, h):
    name = item["name"]
    c, u, v, w, d = g.axes(p)
    if name.startswith("Fuente"):
        basin(g, p, y, h, 4)
        for t in np.arange(4)*math.pi/2+math.pi/4:
            axis = np.array([math.cos(t), math.sin(t)])
            g.box(c+axis*6.2, axis, 7, 3.8, y+.7, y+2.6, IVORY, "stone")
            g.post(c+axis*9, 1.65, y+2.6, y+3.6, IVORY)
            for a in (-1, 0, 1):
                q = c+axis*9+np.roll(axis,1)*[1,-1]*a
                for i in range(10):
                    def jet(k):
                        t = k/10
                        return (*(q+axis*t*5), y+3.6-2.9*t+8*t*(1-t))
                    g.beam(jet(i), jet(i+1), .085, "#bbddeb", "glass")
    elif name.startswith("Carill"):
        stone = "#bfbab1"
        g.post(c, 3.75, y-.5, y+20, stone, sides=8)
        g.post(c, 3.53, y+20, y+26, "#35353b", sides=8)
        for t in np.arange(8)*math.pi/4:
            axis = np.array([math.cos(t), math.sin(t)])
            q = c+axis*3.7
            for i in range(3):
                g.post(q, .82-.16*i, y+9*i, y+9*i+9, stone, sides=4)
            g.post(q, .46, y+27, y+h, stone, sides=4, top=.035)
            a = c+np.array([math.cos(t+.7854), math.sin(t+.7854)])*3.7
            mid = (a+q)*.5
            for b in (a, q):
                g.beam((*b, y+23.4), (*mid, y+26), .52, stone)
                g.beam((*b, y+26.7), (*mid, y+26.7), .4, stone)
        g.post(c, 4.12, y+19.7, y+20.1, IVORY, sides=8)
    elif name.startswith("Invernadero"):
        c = g.survey.local(np.array([[1099., -89.]]))[0]
        g.post(c, 10.4, y, y+11.8, "#88a6aa", "glass", 32)
        dome(g, c, u, v, 10.5, 10.5, y+11.8, 11., "#adc8cb", 32, 9)
        g.post(c, 1.8, y+22.3, y+h, IVORY, sides=12, top=.35)
        for side in (-1, 1):
            wing = np.array([0., side])
            for k in range(7):
                q = c+wing*(11.5+4*k)
                g.box(q, wing, 4, 9, y-.5, y+4.5, "#a5c5c6", "glass")
                for s in (-1, 1):
                    a, b = q+[s*4.5,0], wing*2
                    g.m["glass"].quad((*(a-b), y+4.5), (*(a+b), y+4.5), (*(q+b), y+7), (*(q-b), y+7), "#b7d0cf")
                    g.beam((*(a+b), y+4.5), (*(q+b), y+7), .17, IVORY)
            g.post(c+wing*36, 5, y, y+6, "#95aeb6", "glass", 8)
            g.post(c+wing*36, 5.3, y+6, y+9, IVORY, sides=8, top=1.)
    elif name.startswith("Casino"):
        g.facade(p, y-.3, y+8, 2, 4, "#dfc0a1", BLUE, "#b55b3d", band=IVORY)
        for i in range(6):
            g.extrude(p.buffer(.65-i*.65), y+8+i*.5, y+8.5+i*.5, "#ac4e34", roof="#bc6244")
        for t in np.linspace(-.46, .46, 14):
            a = c+u*w*t-v*d*.44
            g.post(a, .28, y, y+8, IVORY, sides=8)
    else:
        return False
    return True


def build(site, layer, stats, stands):
    return construct(site, layer, stats, draw)
