"""Event structures for the four North American street surveys.

Survey coordinates determine footprints. Repeated modules, colours where not
specified, glazing, trusses and sculptural details are visual estimates.
"""
from atlasgeo import np, shp, math
from venues.city import City, tone
from measured import survey

OWN = {"hospitality", "pit_building"}
IVORY, STEEL, BLUE = "#f4f3ec", "#b3bac1", "#244964"


def prepare(site):
    """Replace overlapping map shells without clipping neighbouring blocks."""
    s = survey(site)
    landmarks = [s.polygon(i) for i in s.data["structures"] if i["kind"] == "landmark"
                 and "bridge" not in i["name"].lower()]
    tree = shp.STRtree(landmarks)
    kept = []
    for row in site.context["features"]:
        if row["kind"] == "building" and row.get("source") != "fieldwork" and len(row["points"]) >= 3:
            p = shp.make_valid(shp.Polygon(row["points"]))
            if any(p.intersection(landmarks[k]).area > .55*p.area for k in tree.query(p)):
                continue
        kept.append(row)
    site.context["features"] = kept


def pavilion(g, item, p, y, h):
    c, u, v, length, width = g.axes(p)
    name = item["name"]
    base = item.get("base") or 0
    roof = tone(item, "roof", IVORY)
    carts = {"Pit boxes and war wagons": 40, "Puestos de boxes": 24}
    trucks = "camiones" in name or name == "Television compound"
    count = carts.get(name, 45 if name == "Trackside suites 1-45" else max(1, round(length/5)))
    pitch = length/count
    # Pit carts and transporters are separated by open service aisles.
    if name in carts or trucks:
        for i in range(count):
            q = c+u*((i+.5)*pitch-length/2)
            col = ("#963535", BLUE, "#f5c127", "#383e45", IVORY)[i % 5]
            if trucks:
                g.box(q, u, min(2.6, pitch*.85), width*.95, y+.68, y+h, IVORY)
                g.box(q, u, min(2.63, pitch*.88), width*.96, y+1, y+1.5, col)
            else:
                w, d = min(4., pitch*.84), min(2., width*.85)
                g.box(q, u, w, d, y+.1, y+1, "#333a41")
                g.box(q, u, w+.12, d+.16, y+h-.18, y+h, col)
                for side in (-1, 1):
                    a = q+side*u*(w*.48)
                    g.post(a, .045, y+1, y+h, STEEL, sides=6)
                    g.box(q+side*u*w*.18, u, .55, .1, y+1, y+1.4, BLUE, "glass")
        return
    floor = y+base
    eave = y+h-min(1.8, (h-base)*.32)
    if base and "Rooftop" not in name:
        for sign in (-1, 1):
            a = c+sign*v*width*.46-u*length*.5
            for i in range(count):
                b = a+u*pitch
                g.beam((*a, y), (*b, floor), .09, STEEL)
                g.beam((*b, y), (*a, floor), .09, STEEL)
                a = b
    for level in ([floor, floor+(eave-floor)*.49] if eave-floor > 5 else [floor]):
        g.extrude(p, level-.18, level+.04, STEEL, roof="#b7ada1")
        for side in (-1, 1):
            a = c+v*side*width*.49
            g.rail(a-u*length/2, a+u*length/2, level+.04, IVORY)
    for side in (-1, 1):
        a = c+v*side*width*.5
        for i in range(count+1):
            b = a+u*(pitch*i-length/2)
            g.beam((*b, floor if "Rooftop" in name else y-.15), (*b, eave), .12, IVORY)
        edge = u*length/2
        g.m["painted"].quad((*(a-edge), eave), (*(a+edge), eave), (*(c+edge), y+h), (*(c-edge), y+h), roof)
        g.beam((*(a-edge), eave), (*(a+edge), eave), .2, roof, deep=.37)


def dome(g, c, u, v, rx, rz, y, rise, glass, ribs=20, rings=7):
    angles = np.arange(ribs) * (2*math.pi/ribs)
    ring = np.outer(np.cos(angles), u*rx)+np.outer(np.sin(angles), v*rz)
    for j in range(rings+1):
        a = j*math.pi/(2*rings)
        q = c+ring*math.cos(a)
        level = y+rise*math.sin(a)
        if j:
            for i in range(ribs):
                b, d = (*prev[i-1], last), (*prev[i], last)
                f, k = (*q[i], level), (*q[i-1], level)
                g.m["glass"].quad(b, d, f, k, glass)
                for end in (d, k, f):
                    g.beam(b, end, .07, STEEL)
        prev, last = q, level


def basin(g, p, y, h, levels):
    c = np.array(p.centroid.coords[0])
    radius = math.sqrt(p.area/math.pi)
    g.extrude(p, y-.5, y+.64, "#dbd6ca", roof=IVORY)
    water = p.buffer(-min(.55, radius*.13))
    g.extrude(water, y+.64, y+.69, "#46a2ac", "glass", roof="#46a2ac")
    for j in range(levels):
        r = radius*.47*(1-j/levels)
        low, top = np.interp([j, j+1], [0, levels], [y+.69, y+h])
        g.post(c, r*.52, low, top-.18, IVORY, sides=24, top=r*.8)
        g.post(c, r, top-.18, top, "#cac1b2", sides=32)
        for t in np.arange(12)*math.pi/6:
            u = np.array([math.cos(t), math.sin(t)])
            g.beam((*(c+u*r), top), (*(c+u*r*1.28), low), .085, "#bddde3", "glass")


def building(g, item, p, y, h):
    wall = tone(item, "wall", "#ded4c2")
    roof = tone(item, "roof", "#c5c6c3")
    glass = tone(item, "glass", "#527284")
    floors = item.get("floors") or max(1, round(h/3.6))
    g.facade(p, y-.45, y+h, floors, 3.4, wall, glass, roof, band=wall)
    g.extrude(p.buffer(.22), y+h-.52, y+h+.12, roof, roof=roof)


def construct(site, layer, stats, draw):
    g = City(site, layer)
    done = []
    for item in g.items:
        kind = item["kind"]
        if kind not in OWN | {"landmark", "fountain", "statue"}:
            continue
        p = shp.orient_polygons(g.plan(item))
        if p.area <= 0:
            raise ValueError(item["name"]+" needs a polygon")
        y, h = g.base(p), float(item["height"])
        if kind in OWN:
            pavilion(g, item, p, y, h)
        elif not draw(g, item, p, y, h):
            if kind == "fountain":
                basin(g, p, y, h, 1)
            elif kind == "statue":
                g.extrude(p, y-.3, y+h*.52, "#b9b3a5", roof=IVORY)
                c, u, v, w, d = g.axes(p)
                g.box(c, u, w*.76, d*.4, y+h*.65, y+h*.78, "#54665f")
                for sign in (-1, 1):
                    g.beam((*(c+u*w*.32*sign), y+h*.52), (*(c+u*w*.24*sign), y+h*.68), .38, "#54665f")
                g.post(c, .45, y+h*.78, y+h, "#54665f", top=.18)
            else:
                building(g, item, p, y, h)
        done.append(item["name"])
    stats["waterfront"] = done
    return g.finish()+g.signs()
