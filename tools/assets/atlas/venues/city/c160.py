"""RF-3D-02/03 RNF-02/03/07 SRS §7.2. Las Vegas Strip Circuit, November 2025.

Pit building, race week structures and the hotels round the course.

Sources. Footprints and heights of the towers, the monorail and the wheel:
(c) OpenStreetMap contributors, ODbL 1.0, read on 2026-12-24. Event
structures: fieldwork/160/sheet.json. Storeys, colours, roofs and openings
were read on photographs that are not stored: Las Vegas Review-Journal
(2023 to 2026), US DHS (public domain, 2025), Clark County pit building
reports, Wikimedia Commons (Venetian 2007 and 2012, Paris 2012 and 2013,
Palazzo 2007). NV: window counts, the height reached by the guitar tower,
the position of palms and of the street clubs, interiors of the garages.
No hotel, team or sponsor mark is drawn. Lettering is OverCut or the city.
"""
from atlasgeo import np, shp, math, polygons
from venues.city import City

# Footprints in scene metres, x east, z south.
FEET = dict(
    bellagio=((-872.5,391.5),(-867.8,393.7),(-864.1,399.8),(-865.2,406.6),(-867.4,409.4),(-872.8,411.9),(-862.3,460.9),(-840.6,508.5),(-865,519.5),(-886.9,470),(-898.7,415),(-1002,415.6),(-1001.5,388.4),(-898.8,388),(-887.1,333.5),(-864.8,284.3),(-841.1,295),(-862,343.3)),
    bellagio_spa=((-951.8,603.1),(-952,678),(-978.2,677.9),(-978,603)),
    palace=((-1007.7,-20.4),(-844.5,-13.9),(-845.7,15.7),(-1008.9,9.2)),
    octavius=((-987.8,135.1),(-948.7,136.3),(-948.6,133.7),(-911.5,134.9),(-911.5,137.4),(-872.3,138.7),(-873.8,170.1),(-912.7,169.1),(-912.6,171),(-949.7,170.3),(-949.6,167.5),(-988.7,166.3)),
    julius=((-826.4,34.2),(-806.7,23.5),(-794.4,46.7),(-790.1,46.8),(-790.9,76.8),(-795.2,76.7),(-801.3,87.5),(-812.8,96.6),(-828.5,86.3),(-816.6,68.6),(-816.2,53.7)),
    julius2=((-826.4,34.2),(-837,13),(-836.5,-15.1),(-817.4,-48.3),(-797.6,-36.1),(-810.8,-15.2),(-813.9,-4.2),(-812.7,11.4),(-806.7,23.5)),
    forum=((-814.4,-96.8),(-799.2,-68.3),(-795.9,-69.3),(-792.3,-67.4),(-791.8,-64),(-759.3,-63.3),(-759.9,-39.7),(-795,-40.5),(-797.6,-36.1),(-822.8,-51.6),(-824.5,-49.1),(-830.6,-53.2),(-824,-63.8),(-835.6,-85.9)),
    nobu=((-799.9,-11.7),(-738.1,-10.1),(-738.8,17.5),(-800.7,15.9)),
    augustus=((-856.5,148.1),(-840.3,148.6),(-840.2,145.5),(-801.8,146.7),(-801.7,141.8),(-763,143),(-763.2,147.7),(-724.4,148.9),(-724.5,151.7),(-715.2,152),(-716.1,178.8),(-724.8,178.5),(-724.9,182),(-757.6,181),(-757.8,185.7),(-803.6,184.3),(-803.5,179.6),(-842.2,178.4),(-842.1,174.8),(-857.3,174.3)),
    chelsea=((-937.3,741.6),(-884.9,740.9),(-830.4,761.7),(-774.2,761.9),(-774,790.3),(-836.2,790),(-895,766.1),(-936.6,766.2)),
    cosmo=((-697.2,704.1),(-644.9,705.2),(-640.8,710.1),(-645.9,750.6),(-698.2,749.5)),
    cosmo_base=((-774.3,754.6),(-698.7,757),(-698.5,752.9),(-673.8,753.6),(-671.9,785.4),(-665.9,792.1),(-663.9,804.6),(-668.3,811.6),(-775.2,809.2)),
    jockey=((-873.8,709),(-804.6,710.1),(-804.8,733.3),(-874.3,732.3)),
    jockey2=((-767.5,717.2),(-698.4,718.5),(-698.4,742.4),(-767.7,740)),
    aria1=((-933.1,996.6),(-940.9,1012.9),(-945.3,1028.8),(-947.3,1059.4),(-945,1082.4),(-939,1104.7),(-934.1,1115.1),(-941,1122.5),(-936.8,1129.7),(-946,1139.3),(-956.9,1116.8),(-965.8,1089.3),(-968.9,1063.4),(-968.3,1039.8),(-962.6,1012.3),(-953,987.5),(-940.8,989.1),(-938.3,982.6)),
    aria2=((-968.3,1039.8),(-989.7,1047.6),(-1011.6,1053.2),(-1043.6,1054.7),(-1071,1050.8),(-1062.9,1037.7),(-1057,1038.5),(-1052.2,1029.9),(-1023.1,1028.6),(-998.3,1023.9),(-961.7,1009.5)),
    aria3=((-909.8,949.2),(-924.2,976.7),(-919.3,987.6),(-914.1,979.5),(-900.8,981.8),(-924.7,1011.3),(-945.3,1028.8),(-940.9,1012.9),(-933.1,996.6),(-938.3,982.6),(-940.8,989.1),(-953,987.5),(-940.4,966),(-924.4,947.9),(-903.9,929.9)),
    aria4=((-880.9,871.6),(-879.4,912.4),(-881,926.1),(-888,953.8),(-900.8,981.8),(-914.1,979.5),(-919.3,987.6),(-924.2,976.7),(-915.1,961.1),(-904.5,933.4),(-901.8,918.3),(-900.7,889.6),(-890.6,884.2),(-891.6,876.9)),
    aria5=((-885.8,946.3),(-879.9,916.4),(-861.2,909.6),(-842,905.3),(-807.7,902.5),(-811.5,912.3),(-814.4,912.3),(-815.6,915.2),(-818.8,915.1),(-822.5,925.3),(-847.5,928.6),(-866.3,935)),
    waldorf=((-650,1178.3),(-645.8,1204),(-685.3,1190),(-687.6,1196.1),(-713.9,1186.6),(-721.5,1165.7),(-714.1,1165.7),(-728.1,1127.6),(-701.8,1137.5),(-691.4,1162.4),(-658.6,1170.4),(-657.8,1175.4)),
    veer1=((-708.3,1010.3),(-682,1019.5),(-679.8,1059.8),(-709.8,1048.3)),
    veer2=((-767,1008.9),(-737.3,1020.4),(-737.1,1060.7),(-767.6,1049.5)),
    hollywood=((-452.4,738),(-405.9,641.1),(-402.7,642.6),(-399.3,640.7),(-393.8,641.6),(-390,645.7),(-389.5,649),(-385.7,650.8),(-403.8,689.1),(-400.5,690.5),(-414.6,720.2),(-418,718.9),(-425.3,734.3),(-425.5,742.5),(-417.7,758.8),(-414.1,757.1),(-400.9,785.7),(-404.1,787.2),(-385.5,826.3),(-388.8,827.8),(-391.9,834.8),(-397,836.5),(-402.3,834.7),(-405.1,835.9)),
    elara=((-243.2,876),(-232.5,863.1),(-238,863),(-237.9,859.2),(-229.5,859.4),(-225.7,854.8),(-99.7,855),(-99.8,876.3)),
    paris=((-407.1,426.1),(-393.9,413.1),(-351.1,456.4),(-341.2,456.3),(-296.7,411.4),(-282,425.9),(-325.3,469.5),(-325.1,478.6),(-282.1,522.4),(-296.8,536.7),(-339.6,493.1),(-349.5,493.1),(-392.5,535.5),(-406.4,521.6),(-363.5,479.2),(-363.5,470.2)),
    horseshoe=((-482.1,355.9),(-376.7,353.7),(-365.2,355.6),(-359.9,367.8),(-365.4,371.1),(-365.4,377.2),(-482.1,377.1),(-486.9,368)),
    horseshoe2=((-312.8,264.8),(-106.6,270.5),(-101.4,285.6),(-107,288.2),(-107.4,297),(-194.8,294.6),(-197.1,377.7),(-206.5,377.4),(-212.4,383.1),(-215,377.2),(-222.6,377),(-220.3,292.7),(-313.5,290.2),(-313.3,281.8),(-318.2,278.8)),
    flamingo=((-457.9,18.5),(-468.5,18.6),(-469.8,11.5),(-470.4,-59.1),(-459.6,-59.2),(-459.6,-61.8),(-450.9,-62),(-450.9,-70.2),(-390.5,-70.6),(-390.5,-49),(-449.8,-48.6),(-448.8,21.3),(-457.9,21.4)),
    flamingo2=((-330.2,103.8),(-330.5,124),(-475,124.8),(-475,117.1),(-495.2,117.3),(-495.6,11.7),(-474.3,11.6),(-473,15.8),(-472.5,104.5)),
    harrahs=((-274.6,-348.4),(-274.7,-329.2),(-294.9,-329.7),(-324.9,-300.4),(-325,-294.8),(-293.1,-262.4),(-306.5,-249.2),(-341.3,-283.9),(-352.2,-284.1),(-351.8,-315),(-335.3,-316.6),(-305.3,-348.7)),
    harrahs2=((-419.3,-306.4),(-418.4,-360.7),(-399.2,-360.4),(-400.2,-294.7),(-414.7,-294.9),(-414.5,-306.3)),
    linq=((-360.3,-163.1),(-362.7,-125.8),(-381.4,-126.3),(-383.5,-131.6),(-381.6,-210.6),(-415.1,-211.4),(-416,-177.4),(-424.7,-177.6),(-425,-168.1),(-442.5,-168.5),(-439,-181.4),(-440.1,-234.9),(-333.3,-231.1),(-327.9,-229.2),(-328.3,-211.4),(-359.3,-210.9),(-360,-183.6),(-269.5,-181.4),(-272.8,-123.7),(-288.5,-124.1),(-289.8,-161.4)),
    venetian=((-317.8,-549.5),(-222.4,-547.8),(-213,-551.4),(-156.7,-604.5),(-135.2,-582.7),(-182.9,-537),(-183.3,-526.3),(-137.4,-479.4),(-159.7,-457.6),(-212.9,-511.3),(-221.7,-515),(-318.7,-517.3)),
    venezia=((-219.9,-468),(-207.3,-468),(-207.2,-471),(-196.6,-470.8),(-196.7,-467.9),(-188.4,-467.9),(-190.3,-376.2),(-324.5,-377.4),(-322.7,-469.8),(-318.5,-469.8),(-318.3,-474.8),(-298.2,-474.6),(-298,-469.4),(-294.2,-469.3),(-294.8,-420.7),(-220.2,-419.5)),
    palazzo=((-74.1,-884),(-76,-818.2),(-79.8,-811.4),(-75.9,-809.3),(-77.7,-806.4),(-38.2,-784.6),(-53,-757),(-92.2,-779.1),(-94.1,-776.5),(-98,-778.5),(-101.5,-772.1),(-156.6,-734.4),(-163.4,-744.2),(-167.3,-741),(-171.1,-747),(-167.4,-750),(-174.9,-760.7),(-125.6,-792.8),(-127.9,-793.9),(-109.8,-827.5),(-107.3,-826.1),(-106.1,-884.2),(-95.6,-884.1),(-95.4,-890.2),(-85.8,-884.1)),
    wynn=((91.1,-993.7),(100.7,-1036.2),(99.8,-1101.1),(88.7,-1142.7),(56.5,-1201.1),(59.9,-1207.4),(75.6,-1214.6),(107.2,-1159.6),(119.6,-1117.7),(124.6,-1081.2),(123.2,-1027.8),(112.8,-987.2),(101.9,-986.5)),
    encore=((98,-1457.2),(110.7,-1470.6),(114.7,-1466.3),(120.9,-1472.1),(174.4,-1413.3),(204.9,-1393.1),(245.8,-1377.4),(243.6,-1357.6),(239.9,-1358.1),(237.8,-1351.2),(175.7,-1377.6),(127.7,-1418.8)),
    island=((-559.8,-896.1),(-483.1,-894),(-428.3,-946.5),(-422.6,-940.5),(-419.1,-945.6),(-415,-941.3),(-419.2,-937.1),(-413.6,-931.2),(-454.9,-892.8),(-454.5,-874.7),(-415.9,-832.4),(-421.8,-826.9),(-418,-822.7),(-421.7,-819.4),(-425.4,-823.5),(-432,-818.2),(-484,-873.3),(-560.2,-874.9),(-560.1,-883),(-565.5,-883.1),(-565.4,-888.2),(-559.9,-888.2)),
    mirage=((-880,-514.2),(-777.3,-516.7),(-735.1,-556.7),(-738.1,-560),(-724.2,-573.4),(-720.9,-570.1),(-706.9,-583.3),(-701.7,-577.5),(-697.5,-581.1),(-692,-566.9),(-760.1,-503.2),(-760.5,-497.1),(-695.8,-429.9),(-701.6,-423.8),(-697.3,-420.5),(-701.5,-416.5),(-705.5,-420.6),(-711.1,-415.2),(-779.4,-484.8),(-792.1,-489.9),(-880.7,-492.5),(-880.4,-500.7),(-886.3,-500.8),(-886.1,-506.6),(-880.2,-506.5)),
    signature=((-22.8,1036.6),(19.2,995.1),(37.2,1013.1),(-4.9,1054.6)),
    chateau=((-256.7,987.4),(-182.3,1059.9),(-182.3,1065.3),(-190.6,1073.3),(-203.8,1073.4),(-230.7,1046.7),(-256.6,1073.4),(-270.7,1073.5),(-278.6,1065.4),(-279,1062.1),(-249.2,1031.1),(-278.8,998.7),(-278.5,994.7),(-270.4,987.2)),
    hgv=((-215.7,-56.1),(-204.8,-56.2),(-204.9,-8.8),(-201.2,-8.7),(-201.3,0.4),(-206.4,0.5),(-206.6,13.4),(-201.1,13.3),(-201.1,22.2),(-204.5,22.3),(-204.8,69.3),(-215.8,69.4)),
    platinum=((328.2,322.5),(310.9,322.1),(310.5,289.3),(324,289.2),(324.2,292.1),(343.1,292.3),(343.2,298.7),(354.2,298.5),(355.1,368.5),(329,368.8)),
    doge=((-442.3,-515),(-388.2,-514.3),(-388.9,-490.4),(-462.5,-491.6)),
    arc=((-452.4,564.8),(-437.3,564.8),(-437.2,576.4),(-452.4,576.4)),
    opera=((-510,533.5),(-516.2,530.7),(-519.2,524.5),(-516.7,517),(-510,513.6),(-510,508.9),(-485.9,508.9),(-486,537.4),(-510,537.3)),
    box1=((-436,772.5),(-426.1,792.1),(-461.9,809.1),(-463.5,805.8),(-468.6,803.7),(-471.5,797.6),(-469.9,792.4),(-471.3,789.4)),
    box2=((-426.2,684.8),(-435.9,704.1),(-471.7,687.3),(-470.2,684.5),(-471.3,677.8),(-468.5,673),(-463.8,671.1),(-462.3,667.9)),
    station1=((-68.8,464),(-69.3,537.7),(-81.6,537.6),(-81.1,463.9)),
    station2=((-160.6,-266.8),(-160.1,-192.9),(-176.9,-192.8),(-177.5,-266.7)),
    station3=((-182.4,41.3),(-165.5,41.1),(-164.7,114.8),(-181.6,115)),
)

OWN = {"Pit building", "Pit building, stair tower at turn 1", "Pit building, terrace of turn 1", "Race control and paddock entrance",
       "Turn 3 hospitality stand", "Koval hospitality decks", "Team hospitality tent", "Paddock marquees", "Sphere zone stage",
       "Monorail viaduct on Sands Avenue", "Monorail viaduct on Harmon Avenue", "Motel north of turn 1, east block",
       "Motel north of turn 1, west block", "Ellis Island casino", "Platinum hotel", "Caesars Forum", "Wynn employee car park",
       "Residential block by Koval Lane", "Venetian Expo", "Palazzo podium", "Wynn podium", "Fashion Show mall", "Harrahs hotel",
       "Casino Royale", "Forum Shops", "LINQ hotel", "Flamingo hotel", "Vanderpump hotel", "Restaurant in front of Caesars Palace",
       "Paris podium", "Bellagio lakeside entrance building", "Fountain club, north volume", "Fountain club, south volume",
       "Fountain club stage deck", "Shops at Crystals", "Marriott Grand Chateau", "Signature tower 3", "Golf range building",
       "Guitar tower under construction"}

# Low blocks that Overture leaves without colour: box, wall, roof, height, floors.
BLOCKS = [((-1160, -200, -590, 195), "#e6dfcd", "#d6cfbe", 15, 3), ((-1160, 265, -600, 670), "#dccba6", "#c2a27e", 15, 3),
          ((-945, 690, -605, 812), "#46545f", "#8f9698", 20, 4), ((-545, 605, -120, 865), "#d8c8a8", "#b8b2a4", 18, 3),
          ((-475, -725, -125, -375), "#e7d9bd", "#cbc1ae", 20, 3), ((-575, -960, -300, -780), "#cf8f68", "#cdbfa8", 14, 3),
          ((-160, -1530, 410, -690), "#c9ab80", "#d2b98d", 14, 2), ((-1110, -730, -590, -335), "#e6e0d3", "#c9c5bb", 14, 2),
          ((-1130, -340, -555, -140), "#e2cfa9", "#d9d5ca", 18, 3), ((245, -225, 660, 260), "#d9a98c", "#b26e5c", 9, 3),
          ((245, 260, 660, 560), "#dfc6a0", "#b5735a", 9, 3), ((-540, 250, -100, 395), "#d9cdb8", "#b3aea2", 14, 3),
          ((-560, -200, -120, 250), "#e6ddd0", "#c4beb2", 13, 3), ((-1200, 860, -780, 1300), "#a9b2b6", "#9aa1a4", 18, 3)]

GLOW = ["#2a2f86", "#4636b4", "#6a3fd0", "#9444c9", "#c04aae", "#3a62d2", "#2c8bd8"]
LED = ["#c8247c", "#7a2fc4", "#2b52cf", "#1f9fc6", "#e0672a", "#d8a324", "#b3203a", "#2e2a72"]
NAVY, WHITE, STEEL, DARK = "#1b2233", "#eceeec", "#aab0b5", "#14161b"


def prepare(site):
    """Drop the shells of the towers modelled here and colour the low blocks."""
    towers = shp.STRtree(feet := [shp.Polygon(v) for v in FEET.values()])
    kept = []
    for f in site.context["features"]:
        if f["kind"] == "building" and f.get("source") != "fieldwork" and len(f["points"]) > 2:
            p = shp.make_valid(shp.Polygon(f["points"]))
            if any(p.intersection(feet[i]).area > .55*p.area and p.area > 40 for i in towers.query(p)):
                continue
            c = p.centroid
            for (a, b, x, z), wall, roof, high, floors in BLOCKS:
                if a < c.x < x and b < c.y < z:
                    f["colour"], f["roof_colour"] = wall, roof
                    if p.area > 2500 and (f.get("height") or 0) < high or not f.get("height") or f["height"] == 5:
                        f["height"], f["levels"] = (high, floors) if p.area > 900 else (5, 1)
                    break
        kept.append(f)
    site.context["features"] = kept


# -- shapes ------------------------------------------------------------------
def ccw(points):
    p = points if hasattr(points, "exterior") else shp.Polygon(points)
    return shp.orient_polygons(p)


def ring(p):
    return np.asarray(p.exterior.coords)[:, :2]


def quad(g, mat, pts, out, tint):
    """Four points (x, z, h) whose face looks along out."""
    p = np.asarray(pts, float)
    w = np.cross(p[1]-p[0], p[2]-p[0])
    if np.abs(w).max() < 1e-9:
        w = np.cross(p[2]-p[0], p[3]-p[0])
    if w@np.asarray(out, float) > 0:
        p = p[::-1]
    g.m[mat].quad(*map(tuple, p), tint)


def prism(g, points, low, high, tint, mat="stone", roof=True, floor=False):
    g.extrude(ccw(points), low, high, tint, mat, tint if roof is True else roof, floor)


def inset(p, d):
    """The same corners moved inwards by d, so two rings can be lofted."""
    q = ring(p)[:-1]
    a, b = q-np.roll(q, 1, 0), np.roll(q, -1, 0)-q
    a, b = (v/np.maximum(1e-9, np.hypot(*v.T))[:, None] for v in (a, b))
    n, m = (np.column_stack((-v[:, 1], v[:, 0])) for v in (a, b))
    s = n+m
    return q+s*(2*d/np.maximum(.7, (s**2).sum(1)))[:, None]


def loft(g, a, ha, b, hb, tint, mat="stone"):
    """Skin between two rings of equal length, counterclockwise in (x, z)."""
    for i in range(len(a)):
        j = (i+1) % len(a)
        g.m[mat].quad((*a[i], ha), (*b[i], hb), (*b[j], hb), (*a[j], ha), tint)


def circle(c, r, n=16, turn=0.):
    a = turn+np.arange(n)*2*math.pi/n
    return np.column_stack((c[0]+np.cos(a)*r, c[1]+np.sin(a)*r))


def dome(g, c, r, low, rise, tint, n=16, m=5, mat="stone"):
    rows = [(circle(c, r*math.cos(t), n), low+rise*math.sin(t)) for t in np.linspace(0, math.pi/2*.97, m+1)]
    for (a, x), (b, y) in zip(rows, rows[1:]):
        loft(g, a, x, b, y, tint, mat)


def drum(g, c, r, low, high, tint, mat="stone", n=16, roof=True):
    prism(g, circle(c, r, n), low, high, tint, mat, roof)


def mansard(g, p, low, rise, d, tint, top=None):
    p = ccw(p)
    b = inset(p, d)
    loft(g, ring(p)[:-1], low, b, low+rise, tint)
    q = shp.Polygon(b)
    if q.is_valid:
        g.m["stone"].roof(ccw(q), low+rise, top or tint)
    else:
        g.m["stone"].roof(p, low+rise*.2, top or tint)


def shaft(g, points, low, high, floors, bay, wall, glass, roof=None, pier=.3, sill=.3, band=None, out=.3, mat="stone", every=1):
    """Tower skin: a glass core with piers and floor bands standing proud.

    pier or sill zero leaves that direction out. The core and the bands never
    share a plane. `every` draws one band per that many floors.
    """
    p = ccw(points)
    tall = (high-low)/floors
    g.m[mat].roof(p, high, roof or wall)
    q = ring(p)
    for u, v in zip(q[:-1], q[1:]):
        size = float(np.hypot(*(v-u)))
        if size < .3:
            continue
        t = (v-u)/size
        n = np.array([t[1], -t[0]])
        g.m["glass"].face(u, v, low, high, glass)
        if pier and size > bay*.6:
            k = max(1, round(size/bay))
            w = size/k*pier
            for i in range(k+1):
                s = min(max(size*i/k, w/2), size-w/2)
                a, b = u+t*(s-w/2)+n*out, u+t*(s+w/2)+n*out
                g.m[mat].face(a, b, low, high, wall)
        elif pier:
            g.m[mat].face(u+n*out, v+n*out, low, high, wall)
        if sill:
            for i in range(every, floors+1, every):
                h = low+tall*i
                g.m[mat].face(u+n*(out+.06), v+n*(out+.06), h-tall*sill, h, band or wall)
    return p


def cornice(g, points, low, high, tint, over=.8, roof=None):
    p = ccw(ccw(points).buffer(over, join_style="mitre", mitre_limit=2))
    g.extrude(p, low, high, tint, "stone", roof or tint, True)


def pierced(g, a, b, low, high, holes, tint, dark, deep=.6, mat="stone"):
    """Wall from a to b with real openings; holes in metres (t, h above low)."""
    import mapbox_earcut as earcut
    a, b = np.asarray(a, float), np.asarray(b, float)
    size = float(np.hypot(*(b-a)))
    t = (b-a)/size
    n = np.array([t[1], -t[0]])
    face = shp.box(0, 0, size, high-low).difference(shp.union_all(holes))
    at = lambda p, back=0.: np.column_stack((a+t*p[:, :1]-n*back, low+p[:, 1]))
    for part in polygons(face):
        rings = [np.asarray(r.coords)[:-1, :2] for r in (part.exterior, *part.interiors)]
        q = np.vstack(rings)
        i = earcut.triangulate_float64(q, np.cumsum([len(r) for r in rings], dtype="u4")).reshape(-1, 3)
        x, y, z = (q[i[:, k]] for k in range(3))
        turn = (y[:, 0]-x[:, 0])*(z[:, 1]-x[:, 1])-(y[:, 1]-x[:, 1])*(z[:, 0]-x[:, 0])
        i = np.where((turn > 0)[:, None], i[:, ::-1], i)
        g.m[mat].add([tuple(v) for v in at(q)], i.ravel().tolist(), tint)
    g.m["glass"].face(a-n*deep, b-n*deep, low, high, dark)
    for hole in holes:
        q = np.asarray(hole.exterior.coords)[:, :2]
        c = q.mean(0)
        for u, v in zip(q[:-1], q[1:]):
            if max(u[1], v[1]) < .02:
                continue
            m = c-(u+v)/2
            f, r = at(np.array([u, v])), at(np.array([u, v]), deep)
            quad(g, mat, (f[0], f[1], r[1], r[0]), (*(t*m[0]), m[1]), tint)


def arch(x, wide, spring, base=0., n=6):
    a = np.linspace(0, math.pi, n+1)
    return shp.Polygon([(x-wide/2, base), (x+wide/2, base), *zip(x+np.cos(a)*wide/2, spring+np.sin(a)*wide/2)])


def arcade(g, a, b, low, high, bay, tint, dark, wide=.62, spring=.55, deep=.8, base=0.):
    size = math.dist(a, b)
    k = max(1, round(size/bay))
    w = size/k
    holes = [arch(w*(i+.5), w*wide, base+(high-low-base)*spring, base) for i in range(k)]
    pierced(g, a, b, low, high, holes, tint, dark, deep)


def board(g, a, b, low, high, cells, seed=0, frame=.35):
    """LED wall: black frame and plain colour fields, no advertising."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    size = float(np.hypot(*(b-a)))
    t = (b-a)/size
    n = np.array([t[1], -t[0]])
    g.box((a+b)/2-n*.5, t, size, 1., low, high, DARK)
    r = np.random.default_rng(seed)
    x = np.linspace(frame, size-frame, cells+1)
    k = max(2, round((high-low)/3))
    y = np.linspace(low+frame, high-frame, k+1)
    s = r.integers(0, len(LED))
    for i in range(cells):
        for j in range(k):
            g.m["lamp"].face(a+t*x[i]+n*.05, a+t*x[i+1]+n*.05, y[j], y[j+1], LED[(s+(i+2*j)//3) % len(LED)])


def parasol(g, p, h, tint="#f4f3ee", r=1.5):
    g.beam((*p, h), (*p, h+2.5), .06, "#d9dbd8")
    q = circle(p, r, 6)
    for i in range(6):
        g.m["painted"].add([(*q[i], h+2.2), (*p, h+2.8), (*q[(i+1) % 6], h+2.2)], [0, 1, 2], tint)


def palm(g, p, high, turn):
    y = g.ground(p)
    g.post(p, .2, y-.2, y+high, "#8b7358", sides=5, top=.15)
    for i in range(11):
        a = turn+i*2*math.pi/11
        d = np.array([math.cos(a), math.sin(a)])
        s = np.array([-d[1], d[0]])
        lift, span = (1.1, 1.9) if i % 2 else (.35, 2.3)
        m, e = np.asarray(p)+d*span*.55, np.asarray(p)+d*span
        top, mid, end = y+high+.1, y+high+lift, y+high-.6+lift*.3
        for q in (((*p, top), (*(m+s*.42), mid), (*(m-s*.42), mid)), ((*(m+s*.42), mid), (*e, end), (*(m-s*.42), mid))):
            g.m["stone"].add(q, [0, 1, 2, 0, 2, 1], "#4e6b36" if i % 3 else "#5f7a40")


# -- event structures --------------------------------------------------------
class Frame:
    """Local axes of a straight building: s along the front, q outwards."""
    def __init__(self, g, o, u, n, y, slope=0.):
        self.g, self.o, self.u, self.n, self.y, self.slope = g, np.asarray(o, float), u, n, y, slope

    def xy(self, s, q):
        return self.o+self.u*s+self.n*q

    def at(self, s, q, h):
        return (*self.xy(s, q), self.y+self.slope*s+h)

    def quad(self, pts, out, tint, mat="painted"):
        quad(self.g, mat, [self.at(*p) for p in pts], (*(self.u*out[0]+self.n*out[1]), out[2]), tint)

    def box(self, s0, s1, q0, q1, h0, h1, tint, mat="painted", faces="fblrtu"):
        A = lambda s, q, h: (s, q, h)
        F = dict(f=([A(s0, q1, h0), A(s1, q1, h0), A(s1, q1, h1), A(s0, q1, h1)], (0, 1, 0)),
                 b=([A(s0, q0, h0), A(s1, q0, h0), A(s1, q0, h1), A(s0, q0, h1)], (0, -1, 0)),
                 l=([A(s0, q0, h0), A(s0, q1, h0), A(s0, q1, h1), A(s0, q0, h1)], (-1, 0, 0)),
                 r=([A(s1, q0, h0), A(s1, q1, h0), A(s1, q1, h1), A(s1, q0, h1)], (1, 0, 0)),
                 t=([A(s0, q0, h1), A(s1, q0, h1), A(s1, q1, h1), A(s0, q1, h1)], (0, 0, 1)),
                 u=([A(s0, q0, h0), A(s1, q0, h0), A(s1, q1, h0), A(s0, q1, h0)], (0, 0, -1)))
        for k in faces:
            self.quad(*F[k], tint, mat)

    def beam(self, a, b, wide, tint, mat="metal", deep=None):
        self.g.beam(self.at(*a), self.at(*b), wide, tint, mat, deep)

    def rail(self, s0, s1, q, h, tint="#c9d2d6", bay=3.5, rise=1.05):
        n = max(1, round((s1-s0)/bay))
        for i in range(n+1):
            s = s0+(s1-s0)*i/n
            self.beam((s, q, h), (s, q, h+rise), .05, tint)
        self.beam((s0, q, h+rise), (s1, q, h+rise), .07, tint)
        self.beam((s0, q, h+rise*.5), (s1, q, h+rise*.5), .04, tint)


# Strokes of the roof lettering in a cell 1 wide and 1 high.
def strokes(c):
    B = shp.box
    w = .24
    a = {"O": [B(0, 0, w, 1), B(1-w, 0, 1, 1), B(0, 0, 1, .2), B(0, .8, 1, 1)], "V": [shp.Polygon([(0, 1), (w*1.1, 1), (.62, 0), (.38, 0)]), shp.Polygon([(1-w*1.1, 1), (1, 1), (.62, 0), (.38, 0)])],
         "E": [B(0, 0, w, 1), B(0, 0, 1, .2), B(0, .4, .85, .6), B(0, .8, 1, 1)], "R": [B(0, 0, w, 1), B(0, .8, 1, 1), B(0, .38, 1, .56), B(1-w, .38, 1, 1), shp.Polygon([(.42, .38), (.7, .38), (1, 0), (.72, 0)])],
         "C": [B(0, 0, w, 1), B(0, 0, 1, .2), B(0, .8, 1, 1)], "U": [B(0, 0, w, 1), B(1-w, 0, 1, 1), B(0, 0, 1, .2)], "T": [B(0, .8, 1, 1), B(.5-w/2, 0, .5+w/2, 1)]}
    return shp.union_all(a[c])


def pit_building(g):
    """Three white balcony decks over 43 garages, terrace and roof sign."""
    # The long front edge of the mapped plan, from turn 17 to turn 1.
    a, b, c = (g.survey.local(np.array([p]))[0] for p in ((342.1, -890.2), (541.7, -664.2), (317.3, -868.4)))
    long = float(np.hypot(*(b-a)))
    u = (b-a)/long
    n = np.array([-u[1], u[0]])
    if (c-a)@n > 0:
        n = -n
    ground = np.array([g.ground(a+u*s+n*1.5) for s in np.linspace(4, long-4, 40)])
    slope, y = np.polyfit(np.linspace(4, long-4, 40), ground, 1)
    F = Frame(g, a, u, n, float(y), float(slope))
    deep, face = -30., -2.4
    # Ground floor: recessed bays with dark ceilings and lit back walls.
    count = 43
    pitch = long/count
    crew = ["#24487a", "#8a1f28", "#1f6f69", "#c26a1d", "#28324a", "#1d5c3a", "#4f86b8", "#8b9096", "#273a8c", "#a63c36"]
    F.box(0, long, deep+.6, -13.2, -1.2, 4.7, "#d9dbd9", faces="flrb")
    F.quad([(0, -13.2, .03), (long, -13.2, .03), (long, face, .03), (0, face, .03)], (0, 0, 1), "#8b8e90", "stone")
    for k in range(count+1):
        s = min(max(pitch*k, .35), long-.35)
        F.box(s-.35, s+.35, -13.2, face, -1.2, 4.7, "#c9cccd", faces="flr")
    for k in range(count):
        s0, s1 = pitch*k+.36, pitch*(k+1)-.36
        team = (k-4)//3 if 4 <= k < 34 else -1
        tint = crew[team] if team >= 0 else "#3c4248"
        if k == 21 or team < 0 and k % 3 == 1:       # cross passage and shut bays
            F.box(s0, s1, -3.4, -3.1, 0, 4.1, "#23272c" if k != 21 else "#0f1114", faces="f")
            for h in (1., 2., 3.):
                F.box(s0, s1, -3.1, -3.04, h, h+.05, "#3a4047", "metal", "f")
        else:
            F.box(s0, s1, -13.15, -12.9, 0, 3.3, tint, faces="ft")
            F.box(s0+.2, s1-.2, -12.2, -11.5, 0, 1., "#3b3f44", faces="ftlr")
            for q in (-10.5, -7.5, -4.5):
                F.box(s0+.6, s1-.6, q-.12, q+.12, 4.05, 4.12, "#f6f8ff", "lamp", "u")
            F.beam((s0+1.2, -11, 3.4), (s0+1.2, face-.4, 3.4), .1, "#8f979c")
            F.beam((s1-1.2, -11, 3.4), (s1-1.2, face-.4, 3.4), .1, "#8f979c")
        F.box(s0, s1, face-.7, face-.1, 3.55, 4.2, "#1a1d21", faces="fu")
        F.box(s0-.3, s1+.3, face-.04, face+.12, 4.2, 5.1, tint if team >= 0 else NAVY, faces="ful")
    F.quad([(0, -13.2, 4.2), (long, -13.2, 4.2), (long, face, 4.2), (0, face, 4.2)], (0, 0, -1), "#5c6166", "stone")
    # Decks: a band 1.4 m deep all round, soffit lights over the working lane.
    decks = ((5.1, 6.6), (10., 11.5), (14.9, 16.2))
    for low, high in decks:
        F.box(-1.2, long+1.2, deep-1.2, 0, low, high, WHITE, "painted")
        F.box(-1.2, long+1.2, 0, .04, low, low+.12, "#9da2a5", "metal", "f")
    for s in np.arange(3.5, long-2, 7.):
        F.box(s-.9, s+.9, -1.3, -1., 5.02, 5.1, "#fbfcff", "lamp", "ulrfb")
    for low, high in ((6.6, 10.), (11.5, 14.9)):
        F.box(.8, long-.8, -26.8, -3.2, low, high, "#22303c", "glass", "flr")
        F.box(.8, long-.8, -26.9, -26.8, low, high, "#dfe1df", "painted", "b")
        F.box(2, long-2, -27., -26.94, low+1., high-.9, "#26333e", "glass", "b")
        for i, s in enumerate(np.arange(.8, long-.5, 3.5)):
            F.box(s-.05, s+.05, -3.2, -3.05, low, high, "#d5d8d8", "metal", "flr")
            if i % 8 == 0:
                F.box(s-.1, s+.1, -3.2, -.3, low, high, "#e6e8e6", faces="flr")
                F.box(s-.1, s+.1, -29.8, -26.9, low, high, "#e6e8e6", faces="blr")
        F.rail(-.9, long+.9, -.12, low)
        F.rail(-.9, long+.9, deep-1., low, bay=7)
    # Colour strips on the parapets, one plain mark every five bays.
    for i, s in enumerate(np.arange(6, long-10, 14.)):
        for k, (low, high) in enumerate(decks[1:]):
            j = i+k
            ink, wall = ("#f3efe2", NAVY) if j % 3 else ("#14203c", "#d8a72e")
            p, q = F.xy(s, .1), F.xy(s+12, .1)
            z = F.y+F.slope*(s+6)
            if j % 2 == 0:
                g.sign("OVERCUT" if j % 4 else "LAS VEGAS", q, p, z+low+.25, z+high-.2, wall, ink)
    # Roof terrace: pavilions with low gables, glazing and a full rail.
    top = 16.2
    F.quad([(-.8, deep-.8, top+.02), (long+.8, deep-.8, top+.02), (long+.8, -.4, top+.02), (-.8, -.4, top+.02)], (0, 0, 1), "#b9bcbb", "stone")
    F.rail(-.9, long+.9, -.12, top, bay=5)
    F.rail(-.9, long+.9, deep-1., top, bay=7)
    for s0, s1 in ((14, 100), (112, 176), (184, 226), (236, 282)):
        q0, q1, eave = -25., -7., 19.4
        for s in np.arange(s0, s1+.1, (s1-s0)/max(1, round((s1-s0)/6))):
            F.box(s-.12, s+.12, q1-.12, q1+.12, top, eave, "#e8e9e7", "metal", "flrb")
            F.box(s-.12, s+.12, q0-.12, q0+.12, top, eave, "#e8e9e7", "metal", "flrb")
        F.box(s0, s1, q0+.5, q1-3.5, top, eave, "#2b3740", "glass", "flrb")
        if s0 == 14:
            continue
        mid = (q0+q1)/2
        F.quad([(s0-.6, q1+.9, eave), (s1+.6, q1+.9, eave), (s1+.6, mid, eave+2.2), (s0-.6, mid, eave+2.2)], (0, .3, 1), "#4b4f55")
        F.quad([(s0-.6, q0-.9, eave), (s1+.6, q0-.9, eave), (s1+.6, mid, eave+2.2), (s0-.6, mid, eave+2.2)], (0, -.3, 1), "#4b4f55")
        F.quad([(s0-.6, q1+.9, eave-.05), (s1+.6, q1+.9, eave-.05), (s1+.6, q0-.9, eave-.05), (s0-.6, q0-.9, eave-.05)], (0, 0, -1), "#d8d9d6")
        for q in (q1+.9, q0-.9):
            F.box(s0-.6, s1+.6, q-.03, q+.03, eave-.45, eave, "#23262b", faces="fb")
        for s in (s0-.6, s1+.6):
            F.quad([(s, q0-.9, eave), (s, q1+.9, eave), (s, mid, eave+2.2), (s, mid, eave+2.2)], (s-(s0+s1)/2, 0, 0), "#d8d9d6")
    for s in np.arange(104, 290, 9.):
        if all(not a-3 < s < b+3 for a, b in ((112, 176), (184, 226), (236, 282))):
            for q in (-10., -18.):
                parasol(g, F.xy(s, q), F.y+F.slope*s+top)
    # Raked roof sign 85 by 30 m: black field, red rim, OverCut mark.
    s0, s1, q0, q1 = 8., 93., -30.5, -.6
    rise = lambda s: 24.6-(s-s0)/(s1-s0)*4.3
    F.quad([(s0, q0, rise(s0)), (s0, q1, rise(s0)), (s1, q1, rise(s1)), (s1, q0, rise(s1))], (0, 0, 1), "#17181c")
    F.quad([(s0, q0, rise(s0)-.9), (s0, q1, rise(s0)-.9), (s1, q1, rise(s1)-.9), (s1, q0, rise(s1)-.9)], (0, 0, -1), "#2b2d32")
    rim = ((s0, q0, s0, q1, (-1, 0, 0)), (s1, q0, s1, q1, (1, 0, 0)), (s0, q1, s1, q1, (0, 1, 0)), (s0, q0, s1, q0, (0, -1, 0)))
    for x0, z0, x1, z1, out in rim:
        F.quad([(x0, z0, rise(x0)-.9), (x1, z1, rise(x1)-.9), (x1, z1, rise(x1)+.12), (x0, z0, rise(x0)+.12)], out, "#d02a26")
    lay = lambda p, lift: [(x, z, rise(x)+lift) for x, z in p]
    for x0, x1, z0, z1 in ((s0, s1, q1-1, q1), (s0, s1, q0, q0+1), (s0, s0+1, q0+1, q1-1), (s1-1, s1, q0+1, q1-1)):
        F.quad(lay([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], .1), (0, 0, 1), "#e23a30", "lamp")
    import mapbox_earcut as earcut
    wide, tall = 9.2, 18.5
    for i, letter in enumerate("OVERCUT"):
        for part in polygons(strokes(letter)):
            rings = [np.asarray(r.coords)[:-1, :2] for r in (part.exterior, *part.interiors)]
            q = np.vstack(rings)
            tri = earcut.triangulate_float64(q, np.cumsum([len(r) for r in rings], dtype="u4")).reshape(-1, 3)
            v = [F.at(s0+5+i*11.1+x*wide, -24.9+(1-z)*tall, rise(s0+5+i*11.1+x*wide)+.14) for x, z in q]
            for t in tri:
                p = np.array([v[k] for k in t])
                if np.cross(p[1]-p[0], p[2]-p[0])[2] > 0:
                    t = t[::-1]
                g.m["lamp"].add([v[k] for k in t], [0, 1, 2], "#f0563a")
    for s in np.arange(s0+3, s1, 10.):
        for q in (-29.5, -15.5, -1.6):
            F.beam((s, q, top), (s, q, rise(s)-.9), .3, "#e4e6e4")
        F.beam((s, -30, rise(s)-1.1), (s, -1, rise(s)-1.1), .35, "#5a6066")
    # Stair and plant blocks in navy metal, one glazed strip each.
    for s, w, h in ((2.5, 11, 23.2), (106, 6, 20.8), (178, 5, 20.8), (229, 6, 20.8)):
        F.box(s, s+w, deep-1.5, deep+7.5, -1., h, "#1c2130", faces="flrbt")
        F.box(s+w*.35, s+w*.65, deep-1.56, deep-1.5, 1., h-1.5, "#3b5163", "glass", "b")
    # Open stairs down to the paddock.
    for s in (60., 150., 245.):
        for k, (h0, h1) in enumerate(((0, 3.3), (3.3, 6.6), (6.6, 9.), (9., 11.5))):
            x0, x1 = (s, s+9) if k % 2 == 0 else (s+9, s)
            q = deep-2.6-(k % 2)*2.1
            F.beam((x0, q, h0), (x1, q, h1), 1.9, "#d4d7d6", "stone", .3)
            for o in (-.9, .9):
                F.beam((x0, q+o, h0+1.05), (x1, q+o, h1+1.05), .06, "#aab0b5")
        for h in (3.3, 6.6, 9.):
            F.box(s+(9 if h in (3.3, 9.) else -2.2), s+(11.2 if h in (3.3, 9.) else 0), deep-5.8, deep-1.2, h-.3, h, "#d4d7d6")
        for x in (s-1., s+10.):
            F.beam((x, deep-5.4, -.5), (x, deep-5.4, 11.), .25, "#c9cccb")
    return F, long


def turn_one(g):
    """Stair tower and the curved club that close the block at turn 1."""
    tower = g.plan(g.find("stair tower at turn 1")[0])
    y = g.base(tower)
    p = ccw(tower)
    g.extrude(p, y-1, y+20.4, "#181b23", "painted", "#e9e8e2")
    c, u, v, long, deep = g.axes(p)
    for k in (-1, 1):
        a = c+v*k*(deep/2+.04)
        s = (a-u*1.2, a+u*1.2)
        quad(g, "glass", [(*s[0], y+1), (*s[1], y+1), (*s[1], y+18.5), (*s[0], y+18.5)], (*(v*k), 0), "#3f5869")
    club = ccw(g.plan(g.find("terrace of turn 1")[0]).difference(p.buffer(.05)))
    if club.geom_type == "Polygon" and club.area > 20:
        y = float(np.median([g.ground(q) for q in ring(club)]))
        shaft(g, club, y-.4, y+4.2, 1, 2.4, "#d9dcdb", "#2a3843", pier=.07, sill=0, out=.08)
        cornice(g, club, y+4.2, y+5., WHITE, .9, "#cfd1ce")
        q = np.asarray(club.buffer(.5).exterior.segmentize(3.).coords)[:, :2]
        for a, b in zip(q[:-1], q[1:]):
            g.beam((*a, y+5), (*a, y+6), .05, "#c9d2d6")
            g.beam((*a, y+6), (*b, y+6), .06, "#c9d2d6")
        for a in circle(np.asarray(club.representative_point().coords)[0], 4.5, 5):
            if club.contains(shp.Point(a)):
                parasol(g, a, y+5)


def entrance(g):
    """Folded canopy over a stair hall, dark and red panels at its sides."""
    p = ccw(g.plan(g.find("Race control and paddock entrance")[0]))
    y = g.base(p)
    q = ring(p)[:-1]
    c = q.mean(0)
    k = int(((q-[287, 848])**2).sum(1).argmin())
    lift = {i: 1.8 if i == k else 0. for i in range(len(q))}
    n = len(q)
    lo = [(*v, y+9.6+lift[i]) for i, v in enumerate(q)]
    hi = [(*v, y+11.2+lift[i]) for i, v in enumerate(q)]
    for i in range(n):
        j = (i+1) % n
        quad(g, "painted", (lo[i], lo[j], hi[j], hi[i]), (*((q[i]+q[j])/2-c), 0), WHITE)
        for ends, h, out, tint in ((hi, y+11.2, 1, "#f1efe8"), (lo, y+9.6, -1, "#f7f7f2")):
            quad(g, "painted", (ends[i], ends[j], (*c, h), (*c, h)), (0, 0, out), tint)
    inner = ccw(p.buffer(-5))
    if inner.area > 30:
        shaft(g, inner, y-.4, y+9.2, 2, 3., "#dfe2e1", "#1f2a33", pier=.06, sill=.12, out=.08)
    for v in q:
        a = v+(c-v)*.12
        if g.free(a):
            g.post(a, .4, y-.5, y+9.8, "#a82a2a" if g.keep.distance(shp.Point(a)) > 60 else "#e4e6e4", "painted", 10)
    e = q[k]
    d = (c-e)/np.hypot(*(c-e))
    s = np.array([-d[1], d[0]])
    for o, tint in ((-6, "#b3242a"), (6, "#1b2030")):
        g.box(e+d*7+s*o, d, 9, 1.1, y-.4, y+9.8, tint)
    g.beam((*(e+d*2), y+.2), (*(e+d*13), y+5.4), 6., "#cfd2d1", "stone", .4)
    for o in (-3, -1, 1, 3):
        g.beam((*(e+d*2+s*o), y+1.2), (*(e+d*13+s*o), y+6.4), .12, "#5d666c")


def marquee(g, front, back, eave, ridge, fascia, bay=5., glazed=True, pins=0):
    """Frame tent between two lines of equal length. Front is glazed."""
    f, b = np.asarray(front, float), np.asarray(back, float)
    y = float(np.median([g.ground(p) for p in np.vstack((f, b))]))
    size = np.hypot(*(f[-1]-f[0]))
    k = max(1, round(size/bay))
    F, B = (np.array([v[0]+(v[-1]-v[0])*i/k for i in range(k+1)]) for v in (f, b))
    M = (F+B)/2
    out = (F[0]-B[0])/np.hypot(*(F[0]-B[0]))
    for i in range(k):
        j = i+1
        shade = "#f4f4f0" if i % 2 else "#eceded"
        quad(g, "painted", ((*F[i], y+eave), (*F[j], y+eave), (*M[j], y+ridge), (*M[i], y+ridge)), (*out*.2, 1), shade)
        quad(g, "painted", ((*B[i], y+eave), (*B[j], y+eave), (*M[j], y+ridge), (*M[i], y+ridge)), (*-out*.2, 1), shade)
        quad(g, "painted", ((*B[i], y-.3), (*B[j], y-.3), (*B[j], y+eave), (*B[i], y+eave)), (*-out, 0), "#e9eae7")
        a, c = F[i]-out*.12, F[j]-out*.12
        quad(g, "glass" if glazed else "painted", ((*a, y-.3), (*c, y-.3), (*c, y+eave), (*a, y+eave)), (*out, 0), "#30404b" if glazed else "#17181b")
        quad(g, "painted", ((*F[i], y+eave-fascia), (*F[j], y+eave-fascia), (*F[j], y+eave), (*F[i], y+eave)), (*out, 0), "#17191d")
    for i in range(k+1):
        g.beam((*F[i], y-.3), (*F[i], y+eave), .14, "#e4e6e4")
        for e in (F[i], B[i]):
            g.beam((*e, y+eave+.05), (*M[i], y+ridge+.05), .12, "#cfd2d2")
        if pins and i % pins == 0:
            q = M[i]+(F[i]-M[i])*.55
            h = y+eave+(ridge-eave)*.45
            c4 = circle(q, 1.7, 4, .785)
            for a in range(4):
                g.m["painted"].add([(*c4[a], h), (*q, h+2.4), (*c4[(a+1) % 4], h)], [0, 1, 2], "#fafaf6")
    for v, w in ((F[0], B[0]), (F[-1], B[-1])):
        m = (v+w)/2
        side = v-(F[0]+F[-1])/2
        quad(g, "painted", ((*v, y-.3), (*w, y-.3), (*w, y+eave), (*v, y+eave)), (*side, 0), "#e9eae7")
        quad(g, "painted", ((*v, y+eave), (*w, y+eave), (*m, y+ridge), (*m, y+ridge)), (*side, 0), "#e9eae7")
    return y, F, out


def tents(g):
    tent = g.find("Team hospitality tent")[0]
    q = g.survey.points(tent)
    for f, b in (((q[2], q[3]), (q[1], q[0])), ((q[3], q[4]), (q[0], q[5]))):
        y, F, out = marquee(g, f, b, 4.6, 6.3, 1.2, 5., True, 3)
        for a, c in zip(F[:-1], F[1:]):       # timber deck with planters
            t = (c-a)/np.hypot(*(c-a))
            g.box((a+c)/2+out*2.4, t, math.dist(a, c), 4.4, y-.2, y+.45, "#a07a4e", "stone")
            g.box((a+c)/2+out*4.3, t, 1.8, .5, y+.45, y+1.2, "#3f6a3a", "stone")
    q = g.survey.points(g.find("Paddock marquees")[0])
    marquee(g, (q[3], q[2]), (q[0], q[1]), 4.8, 7., .5, 5., True)
    d = (q[2]-q[3])/np.hypot(*(q[2]-q[3]))
    n = (q[3]-q[0])/np.hypot(*(q[3]-q[0]))
    for s in (2, 18, 34):
        p = q[3]+d*s+n*5
        if g.free(p, 1.5):
            y = g.ground(p)
            g.box(p, d, 1.4, .7, y-.2, y+6, "#5d2fb0", "lamp")


def decks(g, item, levels, high, frame, edge, bay=5., glass=None, roof=None, seats=False, skirt=None, first=0.):
    """Temporary building of open decks between a front and a back line."""
    q = g.survey.points(item)
    m = len(q)//2
    f, b = (q[:m], q[m:][::-1]) if m > 2 else (q[[1, 2]], q[[0, 3]])
    if m == 2:
        look = g.survey.facing(item)
        if ((f-b).mean(0))@look < 0:
            f, b = b, f
    L = np.insert(np.cumsum(np.hypot(*np.diff(f, axis=0).T)), 0, 0)
    k = max(1, round(L[-1]/bay))
    w = np.linspace(0, L[-1], k+1)
    f, b = (np.column_stack([np.interp(w, L, v[:, c]) for c in (0, 1)]) for v in (f, b))
    y = float(np.median([g.ground(p) for p in f]))
    out = (f-b)/np.hypot(*(f-b).T)[:, None]
    tall = (high-first)/levels
    P = np.vstack((f, b[::-1]))
    zone = ccw(P)
    for i in range(levels+1):
        h = y+first+tall*i
        if i == 0 and not first:
            h += .5
        top = None if i == levels and roof == "gable" else ("#4d7a3d" if i == levels and roof == "turf" else "#4a4d51")
        g.extrude(zone, h-(.9 if edge != "#c8322b" else .5), h, edge, "painted", top, True)
    for i in range(k+1):
        for p in (f[i], b[i], (f[i]+b[i])/2):
            g.beam((*p, y-.8), (*p, y+high), .22, frame, "painted")
        if skirt and i % 2 == 0 and i < k:
            quad(g, "painted", ((*b[i], y), (*b[min(k, i+2)], y), (*b[min(k, i+2)], y+high), (*b[i], y+high)), (*-out[i], 0), skirt)
    for lv in range(levels):
        lo, hi = y+first+tall*lv, y+first+tall*(lv+1)-.9
        for i in range(k):
            j = i+1
            o = out[i]
            if glass:
                back = 0. if not seats else 4.2
                quad(g, "glass", ((*(f[i]-o*back), lo), (*(f[j]-out[j]*back), lo), (*(f[j]-out[j]*back), hi), (*(f[i]-o*back), hi)), (*o, 0), glass)
                quad(g, "glass", ((*(b[i]+o*.1), lo), (*(b[j]+out[j]*.1), lo), (*(b[j]+out[j]*.1), hi), (*(b[i]+o*.1), hi)), (*-o, 0), glass)
            t = (f[j]-f[i])/np.hypot(*(f[j]-f[i]))
            if seats:
                for r in range(3):
                    c = (f[i]+f[j])/2-o*(1.1+r*.85)
                    g.box(c, t, math.dist(f[i], f[j])*.9, .5, lo+.02, lo+.5+r*.3, "#22252a", roof="#2c3036")
                    g.box(c-o*.28, t, math.dist(f[i], f[j])*.9, .1, lo+.5+r*.3, lo+1.+r*.3, "#22252a")
            for h in (.55, 1.05):
                g.beam((*(f[i]-o*.15), lo+h), (*(f[j]-out[j]*.15), lo+h), .06, "#c3cbd0")
        for e in (0, k):
            side = f[e]-f[k//2]
            if glass or skirt:
                quad(g, "glass" if glass else "painted", ((*f[e], lo), (*b[e], lo), (*b[e], hi), (*f[e], hi)), (*side, 0), glass or skirt)
    if roof == "gable":
        ridge = (f+b)/2
        F, B = f+out*2, b-out*2
        for i in range(k):
            j = i+1
            for side, sign in ((F, 1), (B, -1)):
                quad(g, "painted", ((*side[i], y+high), (*side[j], y+high), (*ridge[j], y+high+2.6), (*ridge[i], y+high+2.6)), (*(out[i]*sign*.2), 1), "#747a82" if i % 2 else "#6a7078")
                quad(g, "painted", ((*side[i], y+high-.05), (*side[j], y+high-.05), (*ridge[j], y+high+2.5), (*ridge[i], y+high+2.5)), (*(out[i]*sign*.2), -1), "#33363b")
                g.beam((*side[i], y+high), (*side[j], y+high), .5, edge, "painted")
        for e in (0, k):
            side = f[e]-f[k//2]
            quad(g, "painted", ((*F[e], y+high), (*B[e], y+high), (*ridge[e], y+high+2.6), (*ridge[e], y+high+2.6)), (*side, 0), "#1f2226")
            for v in (F, B):
                g.beam((*v[e], y+high), (*ridge[e], y+high+2.6), .5, edge, "painted")
                g.beam((*(f if v is F else b)[e], y), (*(f if v is F else b)[e], y+high), .5, edge, "painted")
    if roof == "turf":
        for i in range(k):
            for v in (f-out*.2, b+out*.2):
                g.beam((*v[i], y+high+1.1), (*v[i+1], y+high+1.1), .06, "#c3cbd0")
                g.beam((*v[i], y+high), (*v[i], y+high+1.1), .06, "#c3cbd0")
            if i % 2:
                parasol(g, (f[i]*.6+b[i]*.4), y+high, r=1.8)
                g.box(f[i]*.3+b[i]*.7, out[i], 2., 1., y+high, y+high+.7, "#e7e4da")
    return f, b, out, y


def skybox(g):
    """Vaulted suites behind the last row of the main grandstand and its screens."""
    q = g.survey.points(g.find("Main grandstand PG1")[0])
    f, b = q[:12], q[12:][::-1]
    a, c = b[0], b[-1]
    u = (c-a)/np.hypot(*(c-a))
    n = np.array([-u[1], u[0]])
    if (f[0]-b[0])@n < 0:
        n = -n
    long = float(np.hypot(*(c-a)))
    y0, y1 = (np.median([g.ground(p+n*30) for p in (a+u*s, a+u*(s+15))]) for s in (2, long-20))
    F = Frame(g, a, u, n, float(y0), float(y1-y0)/long)
    low, high = 15.6, 20.2
    F.box(0, long, -8, .2, low, low+.5, "#c8cbcb", "metal")
    F.box(0, long, -7.8, -.2, low+.5, high, "#2b3942", "glass", "f")
    F.box(0, long, -7.8, -.2, low+.5, high, "#dcdedc", "painted", "blr")
    arc = [(-3.8+math.cos(t)*4.9, high+math.sin(t)*2.6) for t in np.linspace(0, math.pi, 9)]
    k = round(long/11.4)
    for i in range(k):
        s0, s1 = long*i/k, long*(i+1)/k
        for (qa, ha), (qb, hb) in zip(arc, arc[1:]):
            F.quad([(s0, qa, ha), (s1, qa, ha), (s1, qb, hb), (s0, qb, hb)], (0, (qa+qb)/2+3.8, (ha+hb)/2-high+.6), "#e9ebea" if i % 2 else "#dcdfe0")
    for s, side in ((0, -1), (long, 1)):
        for (qa, ha), (qb, hb) in zip(arc, arc[1:]):
            F.quad([(s, qa, ha), (s, qb, hb), (s, -3.8, high), (s, -3.8, high)], (side, 0, 0), "#e9ebea")
    for i in range(k+1):
        s = min(long-.2, max(.2, long*i/k))
        F.box(s-.12, s+.12, -.2, 0, low+.5, high, "#23272c", faces="flr")
        for q in (-1.5, -7.6):
            F.beam((s, q, -.6), (s, q, low), .22, STEEL)
        if i < k:
            e = long*(i+1)/k
            F.beam((s, -7.6, .2 if i % 2 else low), (e, -7.6, low if i % 2 else .2), .12, STEEL)
            F.beam((s, -7.6, low*.5), (e, -7.6, low*.5), .12, STEEL)
    for i, item in enumerate(g.find("on the main grandstand")):
        p = np.asarray(g.plan(item).centroid.coords)[0]
        s = float((p-a)@u)
        F.box(s-6.2, s+6.2, -1.6, -.7, 21.4, 28.6, DARK)
        for r in range(4):
            for m in range(8):
                F.box(s-6+m*1.5, s-4.5+m*1.5, -.7, -.62, 21.7+r*1.65, 23.3+r*1.65, LED[(i*2+(m+r)//3) % 8], "lamp", "f")
        for o in (-4, 4):
            F.beam((s+o, -1.2, 19.5), (s+o, -1.2, 21.6), .35, "#2b2e33")
    for s in (0, long):       # end walls in blue green cloth
        e = f[0] if s == 0 else f[-1]
        side = -u if s == 0 else u
        base = a if s == 0 else c
        w = float((e-base)@n)
        o = base+side*.6
        z = y0 if s == 0 else y1
        quad(g, "painted", ((*o, z-.3), (*(o+n*w*.97), z-.3), (*(o+n*w*.97), z+3.2), (*o, z+15.6)), (*side, 0), "#1f7f93")


def gantries(g):
    for name in ("Start gantry", "Portal at the end of the pit straight"):
        p = g.plan(g.find(name)[0])
        c, u, v, long, deep = g.axes(p)
        y = g.road(p)
        y = g.base(p) if y is None else y
        low, high = (5.8, 7.6) if name == "Start gantry" else (5.6, 7.1)
        for k in (-1, 1):
            e = c+u*k*(long/2-.4)
            g.box(e, u, .8, 1., g.ground(e)-.6, y+high, "#17191e", "metal")
        g.box(c, u, long-1.6, 1., y+low, y+high, "#17191e", "metal")
        for k in (-1, 1):
            a, b = c+v*k*.54-u*(long/2-2.), c+v*k*.54+u*(long/2-2.)
            if (b-a)[0]*v[1]*k-(b-a)[1]*v[0]*k > 0:
                a, b = b, a
            g.sign("OVERCUT MANAGER" if name == "Start gantry" else "LAS VEGAS", a, b, y+low+.2, y+high-.2, "#14306a" if name == "Start gantry" else "#17191e", "#f3efe2")
        if name == "Start gantry":
            for i in range(5):
                e = c+u*(i-2)*1.25
                g.box(e, u, .62, .5, y+low-1.1, y+low, "#0d0e10")
                for h in (.3, .75):
                    for k in (-1, 1):
                        g.box(e+v*k*.27, u, .3, .06, y+low-h-.15, y+low-h+.15, "#7a1512", "lamp")
    for item in g.find("Lighting span"):
        p = g.plan(item)
        c, u, v, long, deep = g.axes(p)
        y = g.road(p)
        y = g.base(p) if y is None else y
        for k in (-1, 1):
            e = c+u*k*(long/2-.6)
            g.lattice(e, u, 1.1, g.ground(e)-.3, y+12.2, STEEL, 1.6, .1)
            g.box(e, u, 1.8, 1.8, g.ground(e)-.3, g.ground(e)+.9, "#1b1d20", "stone")
        for k in (-1, 1):
            g.truss(c-u*long/2+v*k*.6, c+u*long/2+v*k*.6, y+10.2, y+11.7, STEEL, .09, 1.6)
        for s in np.arange(-long/2+3, long/2-2, 5.):
            g.box(c+u*s, u, 1.4, .5, y+9.7, y+10.1, "#eef3ff", "lamp")


def stage(g):
    p = g.plan(g.find("Sphere zone stage")[0])
    c, u, v, long, deep = g.axes(p)
    look = g.survey.facing(g.find("Sphere zone stage")[0])
    y = g.base(p)
    g.box(c, u, long, deep, y-.3, y+1.4, "#1a1b20")
    g.box(c, u, long+1, deep+1, y+12.4, y+13.6, "#15151a")
    for a in (-1, 1):
        for b in (-1, 1):
            g.lattice(c+u*a*(long/2-.5)+v*b*(deep/2-.5), u, 1., y, y+12.4, "#3a3d44", 2., .09)
    n = v if v@look > 0 else -v
    g.box(c-n*(deep/2-1.), u, long-3, .5, y+1.4, y+11.5, "#26202c")
    for i in range(9):
        a = c-n*(deep/2-1.4)+u*(i-4)*(long-4)/9.
        g.box(a, u, (long-4)/9*.9, .1, y+2.2, y+10.8, GLOW[i % 7], "lamp")
    for a in (-1, 1):
        for o in (1.5, 3.5, 5.5):
            e = c+u*a*(long/2+o)
            g.box(e, u, .9, .9, y-.3, y+12., "#d6187f", "lamp")


# Beams of the monorail, OpenStreetMap ways 43875943 and 395310512.
RAILS = (
    ((912.5,-599.1),(645.9,-617.4),(283.1,-626),(274.3,-625.7),(262.1,-623.5),(251.1,-618.7),(241.6,-611.6),(237.2,-606.9),(228.2,-591.2),(224.9,-578.4),(225.7,-479),(234.5,-403.5),(233.7,-394),(231.5,-385.8),(227.3,-377.4),(221.7,-370.1),(214.9,-364.5),(200,-357.9),(184.4,-356.6),(-107.1,-361.8),(-117,-360.4),(-126.8,-357.5),(-143.9,-348.8),(-157.4,-336.4),(-168,-320.5),(-175,-298.2),(-176,-285.4),(-172.5,-40.7),(-173.1,-27.6),(-178.3,-5.4),(-180.6,10.3),(-178.3,191.3),(-177.3,203.1),(-175.1,213),(-171,223),(-164.4,232.6),(-156.1,240.9),(-147.4,246.9),(-138.4,251.3),(-94.6,263.6),(-79.6,273.4),(-74,279),(-65.7,291.7),(-61.2,304.6),(-60.4,311.5),(-62.9,397),(-68,413.1),(-76.1,431.6),(-78.8,447.9),(-78.6,565.3),(-76.7,640),(-76.1,1224.1),(-73.5,1267.3),(-66.5,1309.9)),
    ((-62.8,1309.3),(-70,1266.8),(-72.3,1224.2),(-73,640.1),(-65.9,556.1),(-65.8,446.5),(-65.3,437.5),(-58.7,396.7),(-56.1,311.4),(-56.8,304.3),(-61.4,289.7),(-70.3,275.8),(-76.5,269.5),(-84.6,263.6),(-92.9,259.4),(-137.1,247.3),(-145.6,243.3),(-153.6,237.6),(-161.2,230),(-167,221.6),(-173.1,202.4),(-174.2,174.4),(-167.5,141.8),(-166,128.6),(-169.9,-139.1),(-161.9,-178.6),(-162.3,-296.6),(-160.5,-306.7),(-154.1,-323),(-143.9,-337.3),(-137.8,-342.8),(-123.2,-351.6),(-105.9,-356.9),(-96.9,-357.8),(184.5,-352.3),(200.8,-353.7),(209.2,-356.5),(217.2,-360.8),(225.1,-367.7),(230.6,-374.8),(235.3,-383.6),(237.9,-392.8),(238.7,-403.8),(230.1,-479.4),(229,-502.5),(229.2,-577.7),(232.1,-589.6),(240.4,-603.9),(248.8,-611.9),(263.4,-619.4),(275.6,-621.4),(283.3,-621.4),(644.5,-613.1),(858.1,-598.6)),
)


# -- landmarks ---------------------------------------------------------------
def sphere(g):
    """Ball of 157 m cut by the ground, rows of light over a dark shell."""
    c = np.asarray(g.plan(g.find("Sphere")[-1]).centroid.coords)[0]
    c = np.array([409., -500.]) if np.hypot(*(c-[409, -500])) > 5 else c
    y = g.ground(c+[0, 70])
    R, mid, n = 78.5, 33.5, 84
    drum(g, c, 63, y-.6, y+8.6, "#1d2830", "glass", 48, False)
    for i in range(48):
        a = i*2*math.pi/48
        d = np.array([math.cos(a), math.sin(a)])
        g.beam((*(c+d*63.4), y-.4), (*(c+d*63.4), y+8.4), .35, "#c9ccd2")
        if i % 2 == 0:
            g.beam((*(c+d*69.5), y-.4), (*(c+d*71.5), y+8.2), .8, "#33353f", "painted")
    t = np.linspace(math.asin((8.2-mid)/R), math.pi/2*.985, 37)
    rows = [(circle(c, R*math.cos(v), n), y+mid+R*math.sin(v)) for v in t]
    under = circle(c, 63, n)
    loft(g, under, y+8.5, rows[0][0], rows[0][1], "#15171d", "painted")
    mix = lambda a, b, k: "#"+"".join(f"{round(int(a[i:i+2], 16)*(1-k)+int(b[i:i+2], 16)*k):02x}" for i in (1, 3, 5))
    for r, ((a, x), (b, z)) in enumerate(zip(rows, rows[1:])):
        lat = r/36
        for i in range(n):
            j = (i+1) % n
            w = math.sin(i*2*math.pi/n*3+lat*5.5)+.7*math.sin(i*2*math.pi/n*5-lat*9)
            k = (w+1.7)/3.4*(len(GLOW)-1)
            tint = mix(GLOW[int(k)], GLOW[min(len(GLOW)-1, int(k)+1)], k % 1)
            tint = mix(tint, "#15161f", .62 if r % 3 == 2 else .16)
            g.m["lamp"].quad((*a[i], x), (*b[i], z), (*b[j], z), (*a[j], x), tint)
    drum(g, c, R*math.cos(t[-1])+.1, rows[-1][1]-.2, rows[-1][1]+.25, "#2a2d38", "painted", 12)


def wheel(g):
    """Observation wheel of 167 m with 28 round cabins."""
    c = np.array([-137.2, -89.5])
    y = g.ground(c)
    hub, R = 88.6, 75.6
    at = lambda a, r, x=0.: (c[0]+x, c[1]+math.cos(a)*r, y+hub+math.sin(a)*r)
    n = 56
    white = "#e4e7ea"
    for i in range(n):
        a, b = i*2*math.pi/n, (i+1)*2*math.pi/n
        g.beam(at(a, R), at(b, R), 2., white, "painted")
        for x in (-1.6, 1.6):
            g.beam(at(a, R-2.8, x), at(b, R-2.8, x), .35, white, "painted")
        g.beam(at(a, R), at(a, R-2.8, 1.6), .3, white, "painted")
        g.beam(at(a, R), at(a, R-2.8, -1.6), .3, white, "painted")
        g.beam(at(a, R-1), at(a+.1*(-1)**i, 2.2, 3.2*(-1)**i), .1, "#c4cace")
    for i in range(28):
        o = np.array(at((i+.5)*2*math.pi/28, R+4.4))
        rows = [(circle(o[:2], 3.35*math.cos(t), 10), o[2]+3.35*math.sin(t)) for t in np.linspace(-1.45, 1.45, 7)]
        for k, ((a, p), (b, q)) in enumerate(zip(rows, rows[1:])):
            loft(g, a, p, b, q, "#e9ebec" if k in (0, 5) else "#33434f", "painted" if k in (0, 5) else "glass")
    for x in (-3.6, 3.6):
        g.beam((c[0]+x-2, c[1], y+hub), (c[0]+x+2, c[1], y+hub), 6.4, "#d6dadd", "painted")
    for x, z in ((-19, -26), (-19, 26), (19, -26), (19, 26)):
        g.beam((c[0]+x, c[1]+z, y-1), (c[0]+math.copysign(4.6, x), c[1], y+hub), 2.7, white, "painted")
    g.beam((c[0]+44, c[1], y-1), (c[0]+5, c[1], y+hub-1), 2.7, white, "painted")
    g.box(c, np.array([0, 1.]), 46, 16, y-.6, y+5.4, "#dfe2e3")
    g.box(c+[0, 0], np.array([0, 1.]), 30, 15, y+5.4, y+8., "#2b3b47", "glass", "#cfd3d4")


def eiffel(g):
    """Half scale lattice tower on four legs, brown gold, two platforms."""
    c = np.array([-497., 474.])
    y = float(np.median([g.ground(c+d) for d in ((-32, 0), (0, 32), (0, -32))]))
    gold = "#a47c45"
    # Outer half diagonal and leg width of the original, at half size.
    H = np.array([0, 7, 14, 21, 29, 36, 43, 50, 58, 68, 79, 90])
    D = np.interp(H, [0, 7, 14, 21, 29, 43, 58, 79, 90], [44, 38.6, 33.6, 29.2, 25., 19., 14., 9.8, 8.2])
    W = np.interp(H, [0, 29, 58, 90], [9., 6.2, 4.4, 4.1])
    dirs = [np.array(v, float) for v in ((1, 0), (0, 1), (-1, 0), (0, -1))]
    def leg(d, i):
        s = np.array([-d[1], d[0]])
        o, w = D[i], W[i]*.72
        return [np.array([*(c+d*o), y+H[i]]), np.array([*(c+d*(o-w)+s*w), y+H[i]]), np.array([*(c+d*max(0, o-2*w)), y+H[i]]), np.array([*(c+d*(o-w)-s*w), y+H[i]])]
    for d in dirs:
        rows = [leg(d, i) for i in range(len(H))]
        for k, (a, b) in enumerate(zip(rows, rows[1:])):
            thick = .95 if k < 4 else .7 if k < 8 else .5
            for i in range(4):
                j = (i+1) % 4
                g.beam(a[i], b[i], thick, gold, "painted")
                g.beam(a[i], b[j], thick*.45, gold, "painted")
                g.beam(a[j], b[i], thick*.45, gold, "painted")
                g.beam(b[i], b[j], thick*.5, gold, "painted")
        p = c+d*36.5
        g.box(p, np.array([.7071, .7071]), 13, 13, g.ground(p)-1., y+1.4, "#c9b48c", "stone")
    # Arches between neighbouring legs, below the first platform.
    for d, e in zip(dirs, dirs[1:]+dirs[:1]):
        a, b = c+d*36, c+e*36
        m, h = (a+b)/2, np.hypot(*(b-a))/2
        o = (m-c)/np.hypot(*(m-c))
        rows = []
        for t in np.linspace(.12, math.pi-.12, 15):
            for r, lift in ((1., 0.), (.88, 0.)):
                z = y+3+math.sin(t)*22*r
                lean = np.interp(z-y, [0, 29], [0, 12.4])
                rows.append((*(m+(a-m)*math.cos(t)*r-o*lean), z))
        for i in range(0, len(rows)-2, 2):
            g.beam(rows[i], rows[i+2], .7, gold, "painted")
            g.beam(rows[i+1], rows[i+3], .5, gold, "painted")
            g.beam(rows[i], rows[i+3], .3, gold, "painted")
    diamond = lambda r: ccw([c+d*r for d in dirs])
    for low, high, r in ((29, 34, 27.5), (58, 61, 16.2)):
        g.extrude(diamond(r), y+low, y+low+1.2, gold, "painted", "#8b7a5c", True)
        shaft(g, diamond(r-2.2), y+low+1.2, y+high, 1, 2.6, gold, "#3a3023", pier=.16, sill=.2, out=.1, mat="painted")
        cornice(g, diamond(r-1.6), y+high, y+high+.5, gold, .6, "#7c6440")
    H2 = np.linspace(90, 138, 13)
    R2 = np.interp(H2, [90, 110, 138], [8.2, 5.4, 3.5])
    for (a, r), (b, s) in zip(zip(H2, R2), zip(H2[1:], R2[1:])):
        for i in range(4):
            d, e = dirs[i], dirs[(i+1) % 4]
            g.beam((*(c+d*r), y+a), (*(c+d*s), y+b), .55, gold, "painted")
            g.beam((*(c+d*r), y+a), (*(c+e*s), y+b), .28, gold, "painted")
            g.beam((*(c+e*r), y+a), (*(c+d*s), y+b), .28, gold, "painted")
            g.beam((*(c+d*s), y+b), (*(c+e*s), y+b), .3, gold, "painted")
    g.box(c, np.array([.7071, .7071]), 7.4, 7.4, y+138, y+139.2, gold)
    g.box(c, np.array([.7071, .7071]), 5.6, 5.6, y+139.2, y+143.4, "#4a3a26", "glass", gold)
    g.box(c, np.array([.7071, .7071]), 7., 7., y+143.4, y+144.2, gold)
    dome(g, c, 2.6, y+144.2, 5, gold, 8, 3, "painted")
    g.beam((*c, y+148), (*c, y+165), .7, gold, "painted")


def balloon(g):
    p = g.plan(g.find("Paris balloon sign")[0])
    c = np.asarray(p.centroid.coords)[0]
    y = g.ground(c)
    R, mid = 10.8, 35.
    rows = [(circle(c, R*math.cos(t), 24), y+mid+R*math.sin(t)) for t in np.linspace(-1.36, 1.5, 15)]
    for r, ((a, x), (b, z)) in enumerate(zip(rows, rows[1:])):
        for i in range(24):
            j = (i+1) % 24
            gold = r in (5, 9) or r == 7 and i % 4 < 2 or r in (11, 3) and i % 3 == 0 or r == 13
            tint = "#d8ab3a" if gold else "#a8302c" if r == 6 and i % 2 else "#1f4aa8"
            g.m["painted"].quad((*a[i], x), (*b[i], z), (*b[j], z), (*a[j], x), tint)
    dome(g, c, 2.6, y+mid+R-.3, .8, "#d8ab3a", 10, 2, "painted")
    drum(g, c, 3.1, y+21.4, y+24.8, "#1f3f8f", "painted", 12)
    for a in circle(c, 3., 8):
        g.beam((*a, y+20.4), (*a, y+21.6), .25, "#d8ab3a", "painted")
    u = np.array([.7071, .7071])
    v = np.array([-u[1], u[0]])
    g.box(c, u, 13.2, 13.2, y+10.4, y+20.4, DARK, roof="#c9b98e")
    g.box(c, u, 14.6, 14.6, y+9.4, y+10.4, "#d8bb74")
    g.box(c, u, 14.6, 14.6, y+20.4, y+21.1, "#d8bb74")
    for k, d in enumerate((u, v, -u, -v)):
        s = np.array([-d[1], d[0]])
        for i in range(4):
            for j in range(3):
                e = c+d*6.63+s*(i-1.5)*3.
                quad(g, "lamp", ((*(e-s*1.45), y+11+j*3), (*(e+s*1.45), y+11+j*3), (*(e+s*1.45), y+13.9+j*3), (*(e-s*1.45), y+13.9+j*3)), (*d, 0), LED[(k*3+i+j)//2 % 8])
    drum(g, c, 2.6, y-.5, y+9.4, "#dcc79a", n=12)


def lens(g):
    """Long shade disc of the mall on two lattice shafts."""
    p = ccw(g.plan(g.find("Fashion Show canopy disc")[0]))
    c, u, v, long, deep = g.axes(p)
    y = g.ground(c)
    q = ring(p)[:-1]
    for k, (h, lift, tint, s) in enumerate(((37.6, 1.9, "#c9d3da", 1), (37.6, -1.9, "#eef0ef", -1))):
        half = c+(q-c)*.55
        a, b, e = (q, y+h), (half, y+h+lift*.8), y+h+lift
        for i in range(len(q)):
            j = (i+1) % len(q)
            quad(g, "metal" if s > 0 else "painted", ((*q[i], y+h), (*q[j], y+h), (*half[j], b[1]), (*half[i], b[1])), (0, 0, s), tint)
            quad(g, "metal" if s > 0 else "painted", ((*half[i], b[1]), (*half[j], b[1]), (*c, e), (*c, e)), (0, 0, s), tint)
    for k in (-1, 1):
        e = c+u*k*(long/2-35)
        if g.free(e, 3):
            g.lattice(e, u, 5., g.ground(e)-.5, y+45, "#b9c1c6", 5., .32)


def monorail(g):
    """Two beams on T columns, three stations and two trains."""
    lines = [shp.LineString(v) for v in RAILS]
    a, b = lines
    s = np.arange(0, a.length, 10.)
    p = np.array([a.interpolate(k).coords[0] for k in s])
    h = np.array([g.ground(v) for v in p])
    cross = np.array([g.keep.distance(shp.Point(v)) < 9 for v in p])
    road = np.array([g.site.frames[int(((g.site.frames[:, :2]-v)**2).sum(1).argmin()), 2] for v in p])
    need = np.where(cross, np.maximum(h, road)+8.6, h+7.6)
    from scipy.ndimage import gaussian_filter1d, maximum_filter1d
    level = np.maximum(gaussian_filter1d(maximum_filter1d(need, 9), 5), need)
    deck = lambda v: float(np.interp(a.project(shp.Point(v)), s, level))
    window = shp.box(-560, -700, 960, 1300)
    for line in lines:
        q = np.asarray(line.intersection(window).segmentize(26).coords)
        for u, v in zip(q[:-1], q[1:]):
            g.beam((*u, deck(u)+.85), (*v, deck(v)+.85), .72, "#c6c2b6", "stone", 1.7)
    for k in np.arange(12, a.length-5, 31.):
        for shift in (0, 5, -5, 9, -9, 13):
            u = np.asarray(a.interpolate(k+shift).coords)[0]
            v = np.asarray(b.interpolate(b.project(shp.Point(u))).coords)[0]
            m = (u+v)/2
            if math.dist(u, v) < 16 and window.contains(shp.Point(m)) and g.free(m, 1.8):
                y = deck(u)
                g.post(m, .85, g.ground(m)-.6, y-1.2, "#b7b3a8", sides=8)
                e = (v-u)/max(.1, math.dist(u, v))
                g.beam((*(u-e*.7), y-.6), (*(v+e*.7), y-.6), 1.5, "#b7b3a8", "stone", 1.3)
                break
    for name in ("station1", "station2", "station3"):
        q = ccw(FEET[name])
        c, u, v, long, deep = g.axes(q)
        y = deck(c)
        g.extrude(q, y-1.2, y-.2, "#c6c2b6", "stone", "#a5a6a3", True)
        for k in (-1, 1):
            g.box(c+v*k*(deep/2-.3), u, long, .3, y-.2, y+3.6, "#3d525e", "glass")
        g.box(c, u, long+4, deep+3, y+5.4, y+6., "#d9dcdc", "metal")
        for i in np.arange(-long/2+3, long/2, 11.):
            for k in (-1, 1):
                e = c+u*i+v*k*(deep/2-.8)
                g.beam((*e, y-.2), (*e, y+5.4), .3, "#dfe2e2")
                g.post(e, .6, g.ground(e)-.5, y-1.2, "#b7b3a8", sides=6)
    for line, start, body in ((a, 455., "#e8ebec"), (b, 2095., "#e8ebec")):
        for i in range(4):
            u, v = (np.asarray(line.interpolate(start+i*10.4+k).coords)[0] for k in (0, 10))
            t = (v-u)/math.dist(u, v)
            y = deck((u+v)/2)
            g.box((u+v)/2, t, 10., 2.7, y+.9, y+4.3, body)
            g.box((u+v)/2, t, 9.4, 2.78, y+2.5, y+3.7, "#20303c", "glass", None)
            g.box((u+v)/2, t, 10.02, 2.76, y+1.3, y+1.9, "#2456a8", roof=None)


# -- hotels ------------------------------------------------------------------
def tower(g, name, high, floors, wall, glass, **k):
    p = ccw(FEET[name])
    y = float(np.median([g.ground(v) for v in ring(p)[::3]]))
    top = k.pop("crown", None)
    shaft(g, p, y-1, y+high, floors, k.pop("bay", 4.2), wall, glass, **k)
    if top:
        cornice(g, p, y+high, y+high+top[0], top[1], top[2] if len(top) > 2 else .9)
    return p, y


def pediment(g, a, b, h, rise, deep, tint):
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = (b-a)/math.dist(a, b)
    n = np.array([t[1], -t[0]])
    m = (a+b)/2
    for o, d in ((n*.5, n), (-n*deep, -n)):
        quad(g, "stone", ((*(a+o), h), (*(b+o), h), (*(m+o), h+rise), (*(m+o), h+rise)), (*d, 0), tint)
    for e in (a, b):
        quad(g, "stone", ((*(e+n*.5), h), (*(e-n*deep), h), (*(m-n*deep), h+rise), (*(m+n*.5), h+rise)), (*((e-m)*.1), 1), "#d9d2c2")


def bellagio(g):
    cream, win = "#dcc79c", "#4e4a42"
    p, y = tower(g, "bellagio", 104, 30, cream, win, pier=.52, sill=.42, crown=(1.8, "#e9dab4", 1.4))
    mansard(g, p, y+105.8, 9, 4.5, "#c3a877", "#a8926a")
    p, y = tower(g, "bellagio_spa", 102, 30, cream, win, pier=.52, sill=.42, crown=(1.8, "#e9dab4", 1.4))
    mansard(g, p, y+103.8, 9, 4.5, "#c3a877", "#a8926a")
    c = np.array([-882., 401.])
    drum(g, c, 11, y+100, y+124, "#e2cfa4", n=12)
    cornice(g, circle(c, 11, 12), y+124, y+125.4, "#efe2c0", 1.)
    for a in circle(c, 9.4, 12):
        g.post(a, .6, y+125.4, y+134, "#efe2c0", sides=6)
    drum(g, c, 7.8, y+125.4, y+134, "#54616a", "glass", 12, False)
    cornice(g, circle(c, 10, 12), y+134, y+135.2, "#efe2c0", .6)
    dome(g, c, 9.4, y+135.2, 10, "#8f9d96", 12, 4)
    drum(g, c, 1.6, y+145, y+150, "#efe2c0", n=8)
    g.beam((*c, y+149), (*c, y+155), .5, "#c9a64a")
    # Village fronts on the lake, one volume per house.
    r = np.random.default_rng(7)
    line = shp.LineString([(-762, 470), (-745, 500), (-722, 545), (-700, 575), (-672, 598), (-640, 606)]) if False else None
    item = g.find("Bellagio lakeside entrance building")[0]
    p = ccw(g.plan(item))
    y = g.base(p)
    q = ring(p)
    for a, b in zip(q[:-1], q[1:]):
        if math.dist(a, b) > 6:
            arcade(g, a, b, y-.3, y+6, 4.4, "#e5d7b8", "#3b4148", .66, .55)
        else:
            g.m["stone"].face(a, b, y-.3, y+6, "#e5d7b8")
    cornice(g, p, y+6, y+6.7, "#efe4c8", .7)
    mansard(g, p.buffer(.4, join_style="mitre"), y+6.7, 2.3, 4.2, "#b9714c")
    # Clock tower and board at the south end of the lake.
    c = np.array([-679., 662.])
    y = g.ground(c)
    u = np.array([1., 0.])
    g.box(c, u, 11, 11, y-.5, y+27, "#e3d2a8", "stone")
    cornice(g, circle(c, 7.8, 4, math.pi/4), y+27, y+28.2, "#f0e4c6", .7)
    for k, d in enumerate(([0, 1], [1, 0], [0, -1], [-1, 0])):
        d = np.array(d, float)
        s = np.array([-d[1], d[0]])
        a, b = c+d*4.1-s*4.1, c+d*4.1+s*4.1
        if (b-a)[1]*d[0]-(b-a)[0]*d[1] < 0:
            a, b = b, a
        pierced(g, a, b, y+28.2, y+36, [arch(2.3, 2.6, 4.6, .8), arch(5.9, 2.6, 4.6, .8)], "#e3d2a8", "#4a4338", .8)
    g.box(c, u, 9.6, 9.6, y+36, y+37, "#f0e4c6", "stone")
    mansard(g, circle(c, 6.2, 4, math.pi/4), y+37, 5.5, 3.6, "#b9714c")


def lake(g):
    """Edge, bastions and the water show; a sheet of water where the ground has none."""
    p = ccw(g.plan(g.find("Bellagio lake")[0]).buffer(0))
    edge = p.simplify(1.2)
    c = np.asarray(p.centroid.coords)[0]
    level = float(np.quantile([g.ground(v) for v in ring(edge)], .3))
    club = shp.union_all([g.plan(v) for v in g.find("Fountain club")]).buffer(.5)
    g.m["glass"].roof(ccw(edge.buffer(-.4)), level+.12, "#1f5f60")
    q = np.asarray(edge.exterior.segmentize(5.4).coords)[:, :2]
    for i, (a, b) in enumerate(zip(q[:-1], q[1:])):
        if club.intersects(shp.LineString((a, b))) or not g.free((a+b)/2, 1.):
            continue
        y = max(g.ground(a), g.ground(b), level)
        t = (b-a)/max(.01, math.dist(a, b))
        g.box((a+b)/2, t, math.dist(a, b), .45, level-1., y+.12, "#d3c5a3", "stone")
        g.box((a+b)/2, t, math.dist(a, b), .4, y+.85, y+1.05, "#e9dec2", "stone")
        g.box(a, t, .55, .55, y+.1, y+1.25, "#e9dec2", "stone")
        for k in (.25, .5, .75):
            g.box(a+(b-a)*k, t, .2, .2, y+.1, y+.88, "#e9dec2", "stone", None)
    def jet(o, h, r=.42):
        if not p.buffer(-3).contains(shp.Point(o)) or club.intersects(shp.Point(o)):
            return
        for k, (r0, r1, z0, z1, tint) in enumerate(((r*.5, r, 0, .72, "#e6f0f3"), (r, r*1.9, .72, .93, "#f3f8f9"), (r*1.9, .05, .93, 1., "#f8fbfb"))):
            loft(g, circle(o, r0, 5), level+h*z0, circle(o, r1, 5), level+h*z1, tint, "painted")
    m = c+[-14, 0]
    for t in np.linspace(-1.05, 1.05, 47):
        o = m+[-52+92*math.cos(t), 112*math.sin(t)]
        jet(o, 12+22*abs(math.cos(t*4.5))+(24 if abs(t) < .16 else 0), .5)
    for k, o in enumerate((m+[8, -48], m+[14, 0], m+[8, 48])):
        for a in circle(o, 13, 14):
            jet(a, 13, .34)
        jet(o, 44 if k == 1 else 30, .8)


def fountain_club(g):
    for name in ("north", "south"):
        decks(g, g.find(f"Fountain club, {name}")[0], 3, 12, "#24262b", "#1b1c20", 5., "#5b6d78", "turf", True)
    item = g.find("Fountain club stage deck")[0]
    f, b, out, y = decks(g, item, 1, 1.2, "#1b1c20", "#1b1c20", 6.)
    k = len(f)//2
    c = (f[k]*.35+b[k]*.65)
    t = (f[k+1]-f[k-1])/math.dist(f[k+1], f[k-1])
    for s in (-5, 5):
        for o in (-3, 3):
            g.lattice(c+t*s+out[k]*o, t, .6, y+1.2, y+6., "#6d7276", 1.2, .06)
    g.box(c, t, 11.6, 7.6, y+6., y+6.7, "#1b1c20")


def caesars(g):
    white, win = "#ebe6da", "#5b6468"
    for name, high, floors in (("palace", 121, 30), ("octavius", 97, 23), ("augustus", 100, 26), ("forum", 71, 22), ("julius", 52, 16), ("julius2", 45, 14), ("nobu", 40, 12)):
        p, y = tower(g, name, high, floors, white, win, bay=3.8, pier=.46, sill=.34, crown=(2.2, "#f6f2e8", 1.6))
        if high > 90:
            c, u, v, long, deep = g.axes(p)
            for s in (-.3, .3) if long > 130 else (0,):
                for k in (-1, 1):
                    m = c+u*long*s+v*k*deep/2
                    a, b = m-u*long*.17, m+u*long*.17
                    if (b-a)[1]*v[0]*k-(b-a)[0]*v[1]*k < 0:
                        a, b = b, a
                    pediment(g, a, b, y+high+2.2, 7.5, deep*.4, white)
                    for i in range(7):
                        e = a+(b-a)*(i+.5)/7+v*k*1.2
                        g.post(e, 1.1, y+high-26, y+high, "#f6f2e8", sides=6)
    # Street sign on fluted piers, plain fields and the city name.
    c = np.array([-606., 62.])
    y = g.ground(c)
    if g.free(c, 6):
        u = np.array([0., 1.])
        g.box(c, u, 15, 5, y-.5, y+3., "#d9d2c0", "stone")
        for s in (-5.8, 5.8):
            for o in (-1.6, 1.6):
                g.post(c+[o, s], .85, y+3, y+24, "#f1ede2", sides=10)
        g.box(c, u, 11, 3.2, y+6, y+19, DARK)
        for k in (-1, 1):
            a, b = c+[1.65*k, 5.2*k], c+[1.65*k, -5.2*k]
            for i in range(5):
                for j in range(4):
                    e, f = a+(b-a)*i/5, a+(b-a)*(i+1)/5
                    g.m["lamp"].face(e, f, y+6.4+j*3, y+9.3+j*3, LED[(i+j+3)//2 % 8])
        g.box(c, u, 16, 5.4, y+24, y+27.5, "#efeade", "stone")
        for k in (-1, 1):
            g.sign("LAS VEGAS", c+[2.75*k, 7*k], c+[2.75*k, -7*k], y+24.4, y+27.1, "#efeade", "#9c2a24")
            pediment(g, c+[2.7*k, 8*k], c+[2.7*k, -8*k], y+27.5, 3., 2.6, "#efeade")
    # Round shopping corner, three tiers of columns.
    p = ccw(g.plan(g.find("Forum Shops")[0]))
    street(g, p, 20, 3, "#e2cfa9", "#3a4047", "#d9d5ca", columns="#f0e6cd")
    c = np.array([-606., -232.])
    y = g.ground(c)
    p = ccw(g.plan(g.find("Restaurant in front")[0]))
    y = g.base(p)
    shaft(g, p, y-.4, y+8.6, 2, 3.2, "#26262a", "#3a4c58", pier=.08, sill=.1, out=.15, mat="painted")
    cornice(g, p, y+8.6, y+10, "#e8702a", .5, "#f1efe8")


def near(g, a, b):
    return g.site.track.distance(shp.LineString((a, b)))


def street(g, p, high, floors, wall, glass, roof, columns=None, bay=5., mans=None, within=75.):
    """Podium: real openings on the walls that face the course, plain behind."""
    p = ccw(p.simplify(.5))
    y = g.base(p)
    g.m["stone"].roof(p, y+high, roof)
    tall = high/floors
    q = ring(p)
    for a, b in zip(q[:-1], q[1:]):
        size = math.dist(a, b)
        if size < .4:
            continue
        t = (b-a)/size
        n = np.array([t[1], -t[0]])
        m = (a+b)/2
        d = near(g, a, b)
        faces = d < within and g.site.track.distance(shp.Point(m+n*4)) < g.site.track.distance(shp.Point(m))-1.5
        if not faces or size < 3:
            g.m["stone"].face(a, b, y-1, y+high, wall)
            continue
        arcade(g, a, b, y-1, y+tall, bay, wall, glass, .64, .5, .9, 1.)
        for f in range(1, floors):
            k = max(1, round(size/bay))
            w = size/k
            holes = [shp.box(w*(i+.24), tall*.24, w*(i+.76), tall*.8) if f % 2 else arch(w*(i+.5), w*.5, tall*.52, tall*.2, 4) for i in range(k)]
            pierced(g, a, b, y+tall*f, y+tall*(f+1), holes, wall, glass, .5)
            g.beam((*(a+n*.2), y+tall*f), (*(b+n*.2), y+tall*f), .5, columns or wall, "stone", .45)
        g.beam((*(a+n*.35), y+high-.3), (*(b+n*.35), y+high-.3), 1., columns or wall, "stone", 1.)
        if columns:
            k = max(1, round(size/bay))
            for f in range(floors):
                for i in range(k+1):
                    e = a+(b-a)*i/k+n*.35
                    if g.free(e, .5):
                        g.post(e, .42, y-1 if f == 0 else y+tall*f+.2, y+tall*(f+1)-.35, columns, sides=6)
    if mans:
        mansard(g, p, y+high, mans[0], mans[1], mans[2])
    return p, y


def paris(g):
    p, y = street(g, g.plan(g.find("Paris podium")[0]), 16, 3, "#e3d2ac", "#414a50", "#77828a", columns="#efe2c2")
    # Steep grey roofs over the street range only.
    front = ccw(p.intersection(shp.box(-540, 400, -440, 600)).buffer(-1.))
    if front.geom_type == "Polygon":
        mansard(g, front.simplify(1.5), y+16, 6, 3.2, "#6f7a82", "#838d93")
    hotel, z = tower(g, "paris", 98, 31, "#dfcda4", "#59605e", bay=3.8, pier=.5, sill=.4, crown=(1.4, "#efe2c2", 1.))
    mansard(g, hotel, z+99.4, 11, 4., "#4c6b7c", "#5d7886")
    # Opera and city hall fronts beside the tower.
    o = ccw(FEET["opera"])
    street(g, o, 22, 3, "#e8d9b6", "#414a50", "#77828a", columns="#f2e8ce", bay=4.4)
    c = np.asarray(o.centroid.coords)[0]
    drum(g, c, 8.4, y+21, y+26, "#e8d9b6", n=16)
    dome(g, c, 8.4, y+26, 7.5, "#5f8a7c", 16, 5)
    drum(g, c, 1.3, y+33, y+36, "#e8d9b6", n=8)
    # Triumphal arch at two thirds.
    c = np.array([-444.8, 570.6])
    y = g.ground(c)
    a = [np.array(v) for v in ((-437.3, 564.8), (-437.2, 576.4), (-452.4, 576.4), (-452.4, 564.8))]
    for i in range(4):
        e, f = a[i], a[(i+1) % 4]
        w = math.dist(e, f)
        pierced(g, e, f, y-.5, y+27, [arch(w/2, w*.42 if w > 13 else 4., 15 if w > 13 else 10, .1, 8)], "#ddcba4", "#5a5142", 2.2)
    cornice(g, a, y+27, y+28.2, "#e9dcbb", .8)
    prism(g, ccw(a).buffer(-.6), y+28.2, y+31.5, "#ddcba4")


def west_side(g):
    """Glass towers at the south-west and the angular mall."""
    p, y = tower(g, "cosmo", 176, 51, "#c9d2d6", "#23333f", pier=0, sill=.2, crown=(8., "#2e2f6e", .1))
    c, u, v, long, deep = g.axes(p)
    q = ring(p)
    for i, (a, b) in enumerate(zip(q[:-1], q[1:])):       # lit crown
        t = (b-a)/math.dist(a, b)
        n = np.array([t[1], -t[0]])
        m = max(1, round(math.dist(a, b)/9))
        for k in range(m):
            g.m["lamp"].face(a+(b-a)*k/m+n*.35, a+(b-a)*(k+1)/m+n*.35, y+176.4, y+183.4, LED[(i+k)//2 % 8])
    tower(g, "chelsea", 184, 53, "#c9d2d6", "#23333f", pier=0, sill=.2, roof="#5b656b")
    p, y = tower(g, "cosmo_base", 30, 7, "#8e9aa0", "#2c3d49", bay=3.4, pier=.08, sill=.12, roof="#7f888c")
    tower(g, "jockey", 40, 12, "#cdb693", "#4d4a45", pier=.4)
    tower(g, "jockey2", 36, 11, "#cdb693", "#4d4a45", pier=.4)
    for k in range(1, 6):
        name = f"aria{k}"
        tower(g, name, (183, 78, 78, 163, 100)[k-1], (30, 13, 13, 27, 17)[k-1], "#aebcc4", "#38505f", pier=0, sill=.24, roof="#8b969b")
    tower(g, "waldorf", 164, 40, "#b9c4c9", "#4a6270", pier=.12, sill=.26, bay=5.)
    for name in ("veer1", "veer2"):
        tower(g, name, 132, 37, "#c9b45a", "#7f8a72", pier=.22, sill=.2, bay=6.)
    # The mall: shards of steel and glass with raked tops.
    mall = ccw(g.plan(g.find("Shops at Crystals")[0]).buffer(0).simplify(1.5))
    y = g.base(mall)
    x0, z0, x1, z1 = mall.bounds
    cuts = [((x0-5, z0+60), (x1+5, z0+25)), ((x0-5, z0+95), (x1+5, z0+128)), ((x0+60, z0-5), (x0+95, z1+5)), ((x0+135, z0-5), (x0+112, z1+5)), ((x0+30, z1+5), (x1+5, z0+40))]
    from shapely.ops import split
    parts = [mall]
    for a, b in cuts:
        parts = [q for m in parts for q in split(m, shp.LineString((a, b))).geoms if q.geom_type == "Polygon"]
    r = np.random.default_rng(12)
    for i, m in enumerate(parts):
        if m.area < 25:
            continue
        m = ccw(m)
        q = ring(m)[:-1]
        d = r.normal(size=2)
        d /= np.hypot(*d)
        c = q.mean(0)
        size = np.ptp(q@d)
        base, tilt = r.uniform(17, 24), r.uniform(5, 14)/max(1, size)
        rise = lambda v: y+base+np.maximum(-7, ((np.asarray(v)-c)@d)*tilt*1.2)
        for a, b in zip(q, np.roll(q, -1, 0)):
            g.m["glass" if i % 3 == 1 else "metal"].quad((*a, y-1), (*a, float(rise(a))), (*b, float(rise(b))), (*b, y-1), "#5b7180" if i % 3 == 1 else "#b3babf")
            if g.site.track.distance(shp.LineString((a, b))) < 90 and math.dist(a, b) > 5:
                t = (b-a)/math.dist(a, b)
                n = np.array([t[1], -t[0]])*.04
                k = round(math.dist(a, b)/4.5)
                for j in range(1, k):
                    e = a+(b-a)*j/k+n
                    g.m["painted"].face(e-t*.06, e+t*.06, y+(6 if i % 3 else 0), float(rise(e))-.2, "#7d868c")
                if math.dist(a, b) > 12:
                    g.m["glass"].face(a+t+n, b-t+n, y+.2, y+5.6, "#26343e")
        g.m["metal"].roof(m, rise, "#a4b0b8" if i % 2 else "#bcc5ca")


def south_corner(g):
    """Planet Hollywood side of the boulevard and the LED corner of turn 14."""
    tower(g, "hollywood", 112, 36, "#d6c3a0", "#5d5f5c", pier=.44, sill=.34, crown=(3., "#e8dabd", 1.2))
    for name in ("box1", "box2"):
        tower(g, name, 60, 18, "#d6c3a0", "#5d5f5c", pier=.5, sill=.4, crown=(2., "#e8dabd", 1.))
    tower(g, "elara", 183, 46, "#8fb2d4", "#355f8c", pier=.1, sill=.16, bay=5., roof="#8a979f")
    p = ccw(g.plan(g.find("Harmon Corner")[0]))
    y = g.base(p)
    shaft(g, p, y-.6, y+5.6, 1, 4., "#e6e5e0", "#26343e", pier=.12, sill=.1, out=.2)
    outer = ccw(p.buffer(.9, join_style="mitre", mitre_limit=2))
    g.extrude(outer, y+5.6, y+22.6, "#1a1c21", "painted", "#f1efe8", True)
    cornice(g, outer, y+22.6, y+24, "#ecebe6", .3, "#f1efe8")
    q = np.asarray(outer.exterior.segmentize(6.).coords)[:, :2]
    for i, (a, b) in enumerate(zip(q[:-1], q[1:])):
        if g.site.track.distance(shp.Point((a+b)/2)) > 62 or math.dist(a, b) < .5:
            continue
        t = (b-a)/math.dist(a, b)
        n = np.array([t[1], -t[0]])*.06
        for j in range(5):
            g.m["lamp"].face(a+n, b+n, y+6.2+j*3.2, y+9.3+j*3.2, LED[(i+j*2)//4 % 8])
    # Front of the shopping mile: plain walls with boards above the shops.
    for x, z, w, low, high, seed in ((-541, 700, 20, 13, 27, 3), (-541, 742, 26, 11, 24, 5), (-541, 790, 18, 14, 34, 8), (-539, 636, 16, 12, 24, 11)):
        c = np.array([x, z], float)
        if g.free(c, 1.2):
            y = g.ground(c)
            board(g, c+[0, w/2], c-[0, w/2], y+low, y+high, max(3, w//4), seed) if False else board(g, c-[0, w/2], c+[0, w/2], y+low, y+high, max(3, w//4), seed)
            for s in (-w/3, w/3):
                g.box(c+[.6, s], np.array([0, 1.]), .8, .8, y-.5, y+low, "#3b3e44", "stone")


def flamingo_side(g):
    """From the Horseshoe corner to Harrah's, east side of the boulevard."""
    for name in ("horseshoe", "horseshoe2"):
        tower(g, name, 80, 25, "#c7bda9", "#403c38", pier=.3, sill=.3, crown=(2., "#ddd5c4", .7))
    street(g, g.plan(g.find("Vanderpump")[0]), 45, 11, "#e6dcc8", "#2a2d32", "#b9bab8", bay=5.4)
    p = ccw(g.plan(g.find("Flamingo hotel")[0]))
    street(g, p, 13, 2, "#ead0c8", "#5a4048", "#d9cfc6", columns="#f4e6de", bay=6.)
    for name in ("flamingo", "flamingo2"):
        tower(g, name, 80, 28, "#edd3cc", "#b9667a", pier=.16, sill=.4, bay=5., crown=(2.4, "#f3e3dc", .8))
    # Fan of plumes over the entrance.
    c = np.array([-541., 22.])
    y = g.ground(c)
    if g.free(c, 2):
        for k in range(11):
            t = (k-5)*.26
            d = np.array([0, math.sin(t)])
            tint = ("#e8567f", "#f08a3c", "#f3a9b8")[k % 3]
            prev = None
            for s in np.linspace(0, 1, 6):
                o = c+[-.6*s-.15*(k % 2), 0]+d*13*s*(1+.2*s)
                h, w = y+9+math.cos(t)*13*s, .35+2.1*math.sin(math.pi*min(1, s*.82+.1))
                e = ((o[0], o[1]-w*math.cos(t), h+w*math.sin(t)), (o[0], o[1]+w*math.cos(t), h-w*math.sin(t)))
                if prev:
                    for out in (-1, 1):
                        quad(g, "lamp", (prev[0], prev[1], e[1], e[0]), (out, 0, 0), tint)
                prev = e
        g.box(c+[1.2, 0], np.array([0, 1.]), 24, 2.2, y+7.6, y+9., "#e0486e")
    street(g, g.plan(g.find("LINQ hotel")[0]), 15, 2, "#dfe2e4", "#33454f", "#d0d2d2", bay=6.)
    tower(g, "linq", 62, 19, "#e4e7e8", "#3a6079", pier=.24, sill=.34, crown=(1.8, "#f1f3f3", .4))
    street(g, g.plan(g.find("Harrahs hotel")[0]), 14, 2, "#e8dcc8", "#3a3440", "#f1efe8", columns="#b99a4e", bay=6.)
    tower(g, "harrahs", 104, 33, "#e9ddc9", "#5b5560", pier=.4, sill=.34, crown=(3., "#7a4a86", .6))
    tower(g, "harrahs2", 72, 23, "#e9ddc9", "#5b5560", pier=.4, sill=.34, crown=(2., "#7a4a86", .6))
    tower(g, "hgv", 52, 16, "#e6d9c4", "#59605e", pier=.4)
    for x, z, w, low, high, seed in ((-546, 176, 22, 14, 34, 21), (-546, 110, 12, 12, 26, 9), (-526, -296, 24, 15, 27, 13), (-548, -150, 26, 15, 38, 17)):
        c = np.array([x, z], float)
        if g.free(c, 1.2):
            y = g.ground(c)
            board(g, c-[0, w/2], c+[0, w/2], y+low, y+high, max(3, w//4), seed)
            for s in (-w/3, w/3):
                g.box(c+[.6, s], np.array([0, 1.]), .9, .9, y-.5, y+low, "#c9c4b8", "stone")
    p, y = street(g, g.plan(g.find("Casino Royale")[0]), 15, 3, "#efe6d6", "#3a4047", "#c9c6be", bay=4.6)
    c = np.array([-476., -396.])
    if p.buffer(-3).contains(shp.Point(c)):
        drum(g, c, 6, y+15, y+19, "#c43a32", n=14)
        dome(g, c, 6, y+19, 6, "#d8a23a", 14, 4, "painted")


def venetian(g):
    """Two pilastered slabs, the red brick bell tower and the palace front."""
    rose, blue = "#e3cdb6", "#6d8494"
    for name, high, floors in (("venetian", 132, 37), ("venezia", 92, 24)):
        p, y = tower(g, name, high-9, floors-2, rose, blue, bay=5.6, pier=.5, sill=.16, band="#c9ae98", crown=(1.4, "#f1e6d2", 1.))
        shaft(g, p, y+high-7.6, y+high, 1, 5.6, "#f1e6d2", "#5b6c76", pier=.42, sill=.3, out=.2)
        cornice(g, p, y+high, y+high+2.4, "#f4ead8", 1.6)
    p, y = tower(g, "palazzo", 184, 50, "#dcb98a", "#60788a", bay=5.6, pier=.5, sill=.16, band="#c49f72", crown=(1.8, "#efdcb8", 1.3))
    q = ccw(p.buffer(-3).simplify(2))
    if q.geom_type == "Polygon":
        shaft(g, q, y+185.8, y+192, 1, 5.6, "#efdcb8", "#5b6c76", pier=.4, sill=.3, out=.2)
        cornice(g, q, y+192, y+195, "#f1e2c2", 1.4)
    # Bell tower, 96 m with its gold figure.
    c = np.asarray(g.plan(g.find("Campanile")[0]).centroid.coords)[0]
    y = g.ground(c)
    a = math.pi/4+math.radians(8.5)
    sq = lambda r: ccw(circle(c, r*math.sqrt(2), 4, a))
    prism(g, sq(6.9), y-1, y+4, "#ded3c2")
    shaft(g, sq(6.), y+4, y+58, 1, 2.6, "#93594a", "#7d4638", pier=.5, sill=0, out=.35)
    q = ring(sq(6.02))
    for u, v in zip(q[:-1], q[1:]):
        for i in range(6):
            t = (v-u)/math.dist(u, v)
            n = np.array([t[1], -t[0]])*.4
            m = (u+v)/2+n+t*(.9 if i % 2 else -.9)
            g.m["glass"].face(m-t*.3, m+t*.3, y+10+i*8, y+11.6+i*8, "#2c2420")
    cornice(g, sq(6.), y+58, y+60, "#f0e8da", 1.)
    q = ring(sq(5.9))
    for u, v in zip(q[:-1], q[1:]):
        w = math.dist(u, v)
        pierced(g, u, v, y+60, y+68, [arch(w*(i+.5)/5, w*.13, 5.4, 1.1, 6) for i in range(5)], "#f0e8da", "#4b4a47", 1.2)
    cornice(g, sq(5.9), y+68, y+69.6, "#f0e8da", 1.)
    prism(g, sq(5.5), y+69.6, y+77, "#a4604e")
    q = ring(sq(5.5))
    for u, v in zip(q[:-1], q[1:]):
        t = (v-u)/math.dist(u, v)
        n = np.array([t[1], -t[0]])*.06
        g.m["stone"].face(u+t*2+n, v-t*2+n, y+71.4, y+75.4, "#efe4d2")
    cornice(g, sq(5.5), y+77, y+78, "#f0e8da", .7)
    top = circle(c, .25, 4, a)
    loft(g, ring(sq(5.7))[:-1], y+78, top, y+93, "#7d9a8a")
    g.beam((*c, y+92.5), (*c, y+96), .6, "#d8b13c")
    # Palace on the lagoon: open arcade, gallery, patterned pink wall.
    d = ccw(FEET["doge"])
    y = g.base(d)
    q = ring(d)
    g.m["stone"].roof(d, y+22, "#c9beab")
    for u, v in zip(q[:-1], q[1:]):
        size = math.dist(u, v)
        t = (v-u)/size
        n = np.array([t[1], -t[0]])
        arcade(g, u, v, y-1, y+6.5, 4.2, "#efe6da", "#3a3c40", .7, .5, 1.4, 1.)
        arcade(g, u, v, y+6.5, y+11.5, 2.1, "#f3ece0", "#4a4c50", .66, .55, .8)
        k = max(1, round(size/8))
        w = size/k
        pierced(g, u, v, y+11.5, y+21, [arch(w*(i+.5), 2.6, 4.8, 1.6, 6) for i in range(k)], "#e6bfae", "#46505a", .6)
        for i in range(k*4):
            e = u+(v-u)*(i+.5)/(k*4)
            g.box(e-n*.3, t, 1., .4, y+22, y+23.4, "#f3ece0", "stone")
        g.beam((*(u+n*.2), y+21.5), (*(v+n*.2), y+21.5), .8, "#f3ece0", "stone", 1.)
    # Round pavilion and the green domed stair house at the footbridge.
    # Estimate the pavilion from the measured east landing and its radius.
    bridge = g.plan(g.find("Treasure Island to the Venetian")[0])
    mid, axis, _, length, _ = g.axes(bridge)
    c = mid + (axis if axis[0] > 0 else -axis) * (length / 2 + 8.4)
    y = g.ground(c)
    drum(g, c, 8.4, y-1, y+13, "#e9d9bd", n=16)
    for a in circle(c, 8.9, 16):
        if g.free(a, .5):
            g.post(a, .4, y-1, y+12, "#f3e9d4", sides=6)
    cornice(g, circle(c, 8.8, 16), y+13, y+14.4, "#f3e9d4", .6)
    dome(g, c, 8.4, y+14.4, 7, "#6f9684", 16, 5)
    street(g, g.plan(g.find("Palazzo podium")[0]), 23, 4, "#e5d3ad", "#46505a", "#d9d3c5", columns="#f1e4c6", bay=6.)
    for c in (np.array([-196., -912.]), np.array([-229., -872.])):
        y = g.ground(c)
        drum(g, c, 6.2, y+20, y+28, "#efe0c0", n=14)
        dome(g, c, 6.4, y+28, 5.6, "#6f9684", 14, 4)
    # Exhibition halls: tall blank panels, slots with dark cloth by the road.
    p = ccw(g.plan(g.find("Venetian Expo")[0]))
    y = float(np.median([g.ground(v) for v in ring(p)]))
    g.extrude(p, y-3, y+23, "#e6dcc6", "stone", "#f1efe8")
    for u, v in zip(ring(p)[:-1], ring(p)[1:]):
        size = math.dist(u, v)
        if size < 14 or near(g, u, v) > 60:
            continue
        t = (v-u)/size
        n = np.array([t[1], -t[0]])
        k = round(size/11)
        for i in range(k+1):
            e = u+(v-u)*min(.995, max(.005, i/k))
            g.box(e+n*.3, t, 1.1, .7, y-3, y+22.4, "#d9cdb3", "stone")
            if i < k and i % 2 == 0:
                e = u+(v-u)*(i+.5)/k+n*.05
                g.m["painted"].face(e-t*1.1, e+t*1.1, y+7, y+18, "#2a2c33")
        g.beam((*(u+n*.4), y+22.6), (*(v+n*.4), y+22.6), 1.2, "#f3ead6", "stone", 1.3)
        g.beam((*(u+n*.4), y+5), (*(v+n*.4), y+5), .9, "#f3ead6", "stone", .8)


def wynn(g):
    bronze, cream = "#6d3f2a", "#d9c09a"
    for name, high, floors in (("wynn", 180, 45), ("encore", 184, 47)):
        p, y = tower(g, name, high, floors, cream, bronze, pier=0, sill=.2, roof="#b89a72", crown=(5., "#e6d2ae", .3))
        cornice(g, p, y+high+5, y+high+6, "#c9a878", .7)
    item = g.find("Wynn podium")[0]
    p = g.plan(item)
    street(g, p.simplify(1.), 15, 2, "#cdae82", "#4c5a56", "#d2b98d", bay=7., within=70)
    c = np.array([-30., -985.])
    y = g.ground(c)


def north_west(g):
    tower(g, "island", 108, 35, "#d08058", "#7d5a32", pier=.34, sill=.42, crown=(3.4, "#efe2cc", 1.2))
    tower(g, "mirage", 100, 29, "#ded8ca", "#a68241", pier=.1, sill=.5, crown=(2.6, "#efece4", .4))
    p = ccw(g.plan(g.find("Fashion Show mall")[0]))
    y = g.base(p)
    g.extrude(p, y-3, y+20, "#dcdddb", "stone", "#b9bab8")
    for a, b in zip(ring(p)[:-1], ring(p)[1:]):
        if math.dist(a, b) < 12 or near(g, a, b) > 130:
            continue
        t = (b-a)/math.dist(a, b)
        n = np.array([t[1], -t[0]])*.1
        k = round(math.dist(a, b)/9)
        g.m["glass"].face(a+n, b+n, y-3, y+5.4, "#33444f")
        for i in range(k+1):
            e = a+(b-a)*i/k
            g.box(e, t, .9, .8, y-3, y+19.6, "#c4c7c6", "stone")
        g.beam((*(a+n), y+6), (*(b+n), y+6), .9, "#b6202c", "painted", .9)
    # Concrete frame of the guitar tower with yellow edge protection.
    p = ccw(g.plan(g.find("Guitar tower")[0]))
    y = g.base(p)
    high, floors = 150., 40
    core = ccw(p.buffer(-7, join_style="mitre"))
    g.extrude(core, y, y+high+5, "#b3afa5", "stone", "#a9a59b")
    for i in range(floors+1):
        h = y+high*i/floors
        g.extrude(p, h-.35, h, "#b7b3a9" if i < floors-4 else "#e0b62a", "stone", "#a9a59b" if i > floors-2 else None, i > 1)
    q = np.asarray(p.buffer(-.8, join_style="mitre").exterior.segmentize(8.5).coords)[:-1]
    for e in q:
        g.beam((*e, y-1), (*e, y+high), .9, "#a9a59b", "stone")


def roadside(g):
    """Low buildings within a street of the course."""
    for name in ("Motel north of turn 1, east block", "Motel north of turn 1, west block"):
        p = ccw(g.plan(g.find(name)[0]))
        y = float(np.median([g.ground(v) for v in ring(p)]))
        g.facade(p, y-.5, y+7., 3, 4., "#e2d3b4", "#33414a", "#5a4632", sill=.5, pier=.55)
        mansard(g, p.buffer(.7, join_style="mitre"), y+7., 3.4, 6.5, "#5a4632")
        c, u, v, long, deep = g.axes(p)
        for k in (-1, 1):
            for s in np.arange(-long/2+8, long/2-6, 9.):
                e = c+u*s+v*k*(deep/2-1.6)
                g.box(e, u, 2.2, 2.6, y+7.2, y+9.2, "#e2d3b4", "stone", "#4a3a2a")
                w = e+v*k*1.33
                quad(g, "glass", ((*(w-u*.7), y+7.6), (*(w+u*.7), y+7.6), (*(w+u*.7), y+8.9), (*(w-u*.7), y+8.9)), (*(v*k), 0), "#33414a")
    for item in g.find("Residential block by Koval Lane"):
        p = ccw(g.plan(item))
        y = float(np.median([g.ground(v) for v in ring(p)]))
        g.facade(p, y-.5, y+8.4, 3, 4.4, "#d9a88c", "#33414a", "#b06a60", sill=.5, pier=.55, band="#e6bfa6")
        mansard(g, p.buffer(.8, join_style="mitre"), y+8.4, 2.8, 8., "#a95d50")
    p = ccw(g.plan(g.find("Ellis Island")[0]))
    y = g.base(p)
    street(g, p, 10, 2, "#c9a77d", "#30363c", "#b9bab8", bay=6., within=60)
    cornice(g, p, y+10, y+11.2, "#7a2430", .5, "#b9bab8")
    c = np.array([272., 386.])
    if g.free(c, 1.5):
        y = g.ground(c)
        g.box(c, np.array([0, 1.]), 1.2, 1., y-.5, y+17, "#7a2430")
        g.box(c+[-.4, 3.2], np.array([0, 1.]), 5.4, .8, y+9, y+16, "#d23a3a", "lamp")
    p = ccw(g.plan(g.find("Platinum hotel")[0]))
    y = g.base(p)
    street(g, p, 9, 2, "#c7b38f", "#2f4a4a", "#b9bab8", bay=6., within=60)
    tower(g, "platinum", 60, 17, "#d3c19d", "#2f4a4a", bay=4.8, pier=.2, sill=.36, crown=(2., "#b9a27a", .5))
    # Conference centre: thin flat roof over a glass front with white fins.
    p = ccw(g.plan(g.find("Caesars Forum")[0]).simplify(.6))
    y = g.base(p)
    shaft(g, p, y-1, y+11, 1, 3., "#f0eee8", "#40525e", pier=.12, sill=.06, out=.7)
    g.extrude(ccw(p.buffer(-.3)), y+11, y+18.6, "#eceae4", "painted", "#f1efe8")
    cornice(g, p, y+10.6, y+11.8, "#f7f6f1", 2.2, "#f1efe8")
    cornice(g, p.buffer(-.3), y+18.6, y+19.8, "#f7f6f1", 1.4, "#f1efe8")
    # Open car park of eight levels.
    p = ccw(g.plan(g.find("Wynn employee car park")[0]))
    y = g.base(p)
    g.facade(p, y-.6, y+24, 8, 8.5, "#e4dcc9", "#24282c", "#b9bab8", sill=.42, pier=.09, deep=.9)
    for q, tint in ((ring(p), "#e4dcc9"),):
        for a, b in zip(q[:-1], q[1:]):
            g.beam((*a, y+24.5), (*b, y+24.5), .3, tint, "stone", 1.1)
    # High towers on the south side of Harmon Avenue.
    p = ccw(g.plan(g.find("Marriott Grand Chateau")[0]))
    street(g, p, 14, 3, "#dccba8", "#4a4a46", "#cbb58a", bay=5.4)
    tower(g, "chateau", 124, 37, "#e2d3b0", "#6b655a", bay=4.4, pier=.34, sill=.34, crown=(3., "#f1e6cc", 1.))
    base = ccw(FEET["signature"])
    for d in ((0, 0), (0, 75), (-14, 159)):
        q = ccw([v+np.asarray(d) for v in ring(base)[:-1]])
        c, u, v, long, deep = g.axes(q)
        cross = ccw(shp.union_all([shp.Polygon([c+u*a*long*x+v*b*long*z for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]) for x, z in ((.5, .2), (.2, .5))]))
        y = g.ground(c)
        shaft(g, cross, y-1, y+141, 38, 4.4, "#dccba8", "#6a5a45", pier=0, sill=.34, roof="#e3ddd0")
        cornice(g, cross, y+141, y+145, "#e9dcc0", .6)


def golf(g):
    """Four open decks on a gentle curve, with the net poles of the range."""
    p = ccw(g.plan(g.find("Golf range building")[0]))
    y = g.base(p)
    q = ring(p)[:-1]
    front = q[q[:, 1] < 1183]
    front = front[np.argsort(front[:, 0])]
    g.extrude(ccw(p.buffer(-4.5)), y-.5, y+20, "#2a363f", "glass", "#d9dbda")
    for h in (4.6, 9.6, 14.6, 20.):
        g.extrude(p, y+h-.5, y+h, "#e8eaea", "painted", "#a9aeb0" if h < 20 else "#e2e4e4", True)
    for a, b in zip(front[:-1], front[1:]):
        k = max(1, round(math.dist(a, b)/6))
        for i in range(k+1):
            e = a+(b-a)*i/k+[0, .6]
            g.beam((*e, y-.6), (*e, y+20), .35, "#dfe2e2")
    g.box(np.array([128., 1194.]), np.array([1., 0]), 30, 14, y+20, y+22.4, "#c9cccb", roof="#3aa0b4")
    # Poles of 46 m and their cables round the field; the count is NV.
    posts = [np.array(v, float) for v in ((92, 1160), (88, 1124), (84, 1088), (82, 1052), (86, 1016), (112, 1000), (140, 997), (168, 996), (196, 997), (224, 1000), (248, 1016), (252, 1052), (250, 1088), (246, 1124), (242, 1160))]
    posts = [v for v in posts if g.free(v, 2.5)]
    for v in posts:
        z = g.ground(v)
        g.post(v, .5, z-.6, z+46, "#4b5054", "metal", 6, .26)
    for a, b in zip(posts[:-1], posts[1:]):
        if math.dist(a, b) < 45:
            for h in (12, 23, 34, 45.6):
                g.beam((*a, g.ground(a)+h), (*b, g.ground(b)+h), .07, "#5a6064")


def palms(g):
    """Tall fan palms on the median and the west pavement of the boulevard."""
    f = g.site.ribbons
    L = f[-1, 9]
    cor = getattr(g.site.dress, "cor", None) or getattr(g.site.dress, "corridor", None)
    built = [ccw(g.plan(v)) for v in g.items if v["kind"] not in ("tunnel", "fountain", "landmark") and g.plan(v).area > 3]
    built += [shp.Polygon(v) for v in FEET.values()]
    built += [shp.make_valid(shp.Polygon(v["points"])) for v in g.site.context["features"] if v["kind"] in ("building", "canopy", "grandstand") and len(v["points"]) > 2]
    tree = shp.STRtree(built)
    r = np.random.default_rng(160)
    n = 0
    for side, s0, s1, step, off in ((-1, 3110, 4940, 15., 4.2), (1, 3330, 4940, 24., 8.5), (-1, 5140, 5840, 34., 9.), (1, 560, 1360, 40., 14.)):
        for s in np.arange(s0, s1, step):
            v = [np.interp(s % L, f[:, 9], f[:, c]) for c in (0, 1, 3, 4, 10)]
            wall = 1.5
            if cor is not None and hasattr(cor, "wall"):
                w = cor.wall[side]
                wall = float(w[int(s/cor.length*len(w)) % len(w)])
            if not np.isfinite(wall) or wall > 14:
                wall = 1.5
            p = np.array(v[:2])+side*np.array(v[2:4])*(v[4]+wall+off+r.uniform(-.6, .6))
            if not g.free(p, 1.6) or tree.query(shp.Point(p).buffer(2.4), predicate="intersects").size:
                continue
            palm(g, p, r.uniform(9.5, 15.), r.uniform(0, 6))
            n += 1
    return n


def build(site, layer, stats, stands):
    g = City(site, layer)
    count = {}
    def run(f, *a):
        before = sum(len(b.tris) for b in g.m.values())
        r = f(g, *a)
        count[f.__name__] = count.get(f.__name__, 0)+(sum(len(b.tris) for b in g.m.values())-before)//3
        return r
    for f in (pit_building, turn_one, entrance, tents, skybox, gantries, stage, sphere, wheel, eiffel, balloon, lens, monorail,
              bellagio, lake, fountain_club, caesars, paris, west_side, south_corner, flamingo_side, venetian, wynn, north_west, roadside, golf):
        run(f)
    run(decks, g.find("Turn 3 hospitality stand")[0], 3, 12.4, "#24262a", "#c8322b", 6., None, "gable", False, "#1d1f23")
    run(decks, g.find("Koval hospitality decks")[0], 3, 11.6, "#24262a", "#24262a", 5., None, "gable", False, "#1d1f23")
    trees = run(palms)
    stats["vegas"] = dict(triangles=sum(count.values()), palms=trees, parts=count)
    print("VEGAS", stats["vegas"], flush=True)
    return g.finish()+g.signs()
