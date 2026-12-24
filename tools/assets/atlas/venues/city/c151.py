"""Long Beach. Shoreline Drive, Seaside Way and Rainbow Lagoon."""
from venues.city.waterfront import OWN, prepare, construct, basin, IVORY, BLUE, STEEL
from atlasgeo import np, math


def coaster(g, p, y):
    c, u, v, w, d = g.axes(p)
    if u[1] > 0:
        u = -u
    g.extrude(p, y+6, y+7.2, "#c2bab3", roof="#bc9b84", floor=True)
    for t in (.26, .72):
        for side in (-1, 1):
            q = c+u*(t-.5)*w+v*side*d*.24
            if g.free(q, 1.):
                g.post(q, .9, g.ground(q)-.5, y+6, STEEL, top=1.1)
    n = round(w/3)
    for i in range(n+1):
        t = i/n
        q = c+u*w*(t-.5)
        heights = [10, 20, 12, 17, 9]
        s = 4*t
        j = min(3, int(s))
        h = y+heights[j]+(heights[j+1]-heights[j])*(1-math.cos(math.pi*(s-j)))*.5
        a, b = q-v*d*.48, q+v*d*.48
        for sign, r in ((-1, a), (1, b)):
            g.beam((*r, y+7.2), (*r, h), .13, IVORY)
            if i:
                back = r-u*w/n
                for off in (.0, .45):
                    g.beam((*(r+v*sign*off), h), (*(back+v*sign*off), last), .2, BLUE)
                g.beam((*r, h), (*back, y+7.2), .11, IVORY)
                g.beam((*r, h), (*(q-v*sign*d*.48-u*w/n), last), .1, IVORY)
        g.beam((*a, h), (*b, h), .14, IVORY)
        last = h
    for side in (-1, 1):
        q = c+side*v*d*.46
        g.rail(q-u*w/2, q+u*w/2, y+7.2, IVORY)


def rainbow(g, p, y):
    g.extrude(p, y+5, y+5.6, IVORY, roof="#bcaf99", floor=True)
    # First eight survey stations trace the north edge of the deck.
    north = np.array(g.survey.points(g.find("Rainbow Bridge")[0])[:8])
    for i, x in enumerate(np.linspace(north[0,0]+.1, north[-1,0]-.1, 76)):
        z = np.interp(x, north[:,0], north[:,1])
        q = np.array([x,z+4.4])
        h = 4.65+.78*math.sin(i*.22)
        if i%7 == 3 and g.free(q-[0,2], 1):
            r = q-[0,2]
            g.post(r, .5, g.ground(r)-.3, y+3, IVORY, top=.65)
            for sign in (-1,1):
                g.beam((*r, y+3), (*(r+[0,sign*1.6]), y+5), .7, IVORY)
        last = (*q, y+5.6)
        for t in np.linspace(.1, math.pi*.54, 9):
            pt = (x, q[1]-4.4*(1-math.cos(t)), y+5.6+h*math.sin(t))
            g.beam(last, pt, .18, IVORY)
            last = pt
        g.post(pt[:2], .16, pt[2], pt[2]+.32, "#ffe8a4", "lamp", 6)


def wheel(g, c, y):
    u, v = np.eye(2)
    for sign in (-1, 1):
        a = c+v*sign*1.8
        for b in (-1, 1):
            g.beam((*(a+u*b*6), y), (*a, y+14), .48, IVORY)
        prev = (*(a+u*12.5), y+14)
        for i in range(1, 33):
            t = i*math.pi/16
            b = a+u*math.cos(t)*12.5
            height = y+14+12.5*math.sin(t)
            g.beam(prev, (*b, height), .23, IVORY)
            g.beam((*a, y+14), (*b, height), .095, STEEL)
            if sign == 1 and i%2 == 0:
                g.beam((*b, height), (*(b-v*3.6), height), .16, IVORY)
                col = ("#d04439", BLUE, "#e5aa33")[i%3]
                g.box(b-v*1.8, u, 1.6, 2.8, height-1.42, height-.6, col)
            prev = (*b, height)


def draw(g, item, p, y, h):
    name = item["name"]
    c, u, v, w, d = g.axes(p)
    if name.startswith("Coaster"):
        coaster(g, p, y)
    elif name.startswith("Rainbow Bridge"):
        rainbow(g, p, y)
    elif name == "Pike Ferris wheel":
        wheel(g, c, y)
    elif name == "Long Beach Arena":
        # Painted ocean bands and curved silhouettes on the circular facade.
        for i, col in enumerate(("#244a86","#245d92","#2f86b0","#5a9ec0","#7bb6d3","#a9cfe0")):
            g.extrude(p, y+h*i/6-.1, y+h*(i+1)/6, col)
        g.post(c, 59.4, y+h-.6, y+h+1, IVORY, sides=48, top=48)
        g.post(c, 48, y+h+1, y+h+3, IVORY, sides=48, top=5)
        for i in range(10):
            t = i*math.pi/5
            a = np.array([math.cos(t),math.sin(t)])
            b = np.array([-a[1],a[0]])
            g.box(c+a*61, b, 9, 7, y-.4, y+8, "#cccbbe", "stone")
            for j in range(20):
                def edge(k, side):
                    f = k/20
                    angle = t+.43*(f-.5)
                    r = c+59.25*np.array([math.cos(angle),math.sin(angle)])
                    return (*r, y+15+i%3*3+2*f+side*(math.sin(f*math.pi)**.65)*(1+f*2))
                g.m["painted"].quad(edge(j,-1),edge(j,1),edge(j+1,1),edge(j+1,-1),"#234161")
    elif name == "Dolphin fountain":
        basin(g, p, y, 2., 1)
        for sign in (-1, 1):
            last = (*(c-u*sign*1.9), y+2)
            for t in np.linspace(.12, 1, 10):
                end = (*(c+u*sign*(3.6*t-1.9)+v*.42*sign), y+2+4.5*math.sin(t*1.62))
                g.beam(last, end, .18+.5*math.sin(t*math.pi), "#46655f")
                last = end
    elif name == "Promenade rotunda":
        g.post(c, w/2, y-.3, y+5.6, "#ba9d89", sides=24)
        for t in np.arange(24)*math.pi/12:
            a = c+w*.46*np.array([math.cos(t),math.sin(t)])
            g.post(a, .24, y+5.6, y+h-1, IVORY)
        g.post(c, w/2, y+h-1, y+h, IVORY, sides=24, top=3)
    elif name == "Aquarium of the Pacific":
        g.facade(p, y-.4, y+13, 2, 4, IVORY, "#4c8993", IVORY)
        for i in range(3):
            last = None
            for t in np.linspace(0, math.pi, 16):
                q = c+u*w*((i+t/math.pi)/3-.5)
                height = y+13+7*math.sin(t)
                edge = ((*(q-v*d/2), height), (*(q+v*d/2), height))
                if last:
                    g.m["metal"].quad(*last, *edge[::-1], STEEL)
                last = edge
    else:
        return False
    return True


def build(site, layer, stats, stands):
    return construct(site, layer, stats, draw)
