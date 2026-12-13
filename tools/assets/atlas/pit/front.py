"""RF-3D-02/03 RNF-02/03/05 §7.2. Pit elevations on the measured lane side.

Only long, surveyed walls facing the registered lane. The orthophoto gives
the roof runs, never the finish or the depth of a door reveal. Dimensions
of small fittings and subdivisions without a technical sheet are estimates.
"""
from atlasgeo import np, shp, LineString

# Minimum length of the main frontage (m). Exclude small ancillary structures,
# historic reconstructions, bridges and sites with bespoke pit buildings.
RUN = {7:200, 13:100, 16:95, 18:270, 29:200, 33:70, 40:90, 41:80, 45:54,
       48:290, 72:220, 78:140, 81:340, 95:260, 99:33, 106:35, 109:350,
       110:225, 118:140, 122:140, 143:180}
REFERENCES = {
    18:["https://www.circuitodenavarra.com/circuit"],
    29:["https://www.motorlandaragon.com/es/circuito-de-velocidad/ficha-tecnica-velocidad"],
    48:["https://www.circuitcat.com/wp-content/uploads/2017/01/Manual-del-Oficial-de-Carrera-2017.pdf#page=6",
        "https://www.circuitcat.com/wp-content/uploads/2024/04/RP-24HM-2024-CAT-v1-17042024.pdf#page=37"],
}


def facing(site, a, b):
    length = np.linalg.norm(b-a)
    if (site.id not in RUN or length < RUN[site.id] or not site.pit or not site.pit.mapped):
        return None
    along = (b-a)/length
    outward = along[[1,0]]*[1,-1]
    lane = site.pit.route
    centre = (a+b)*.5
    v = shp.get_coordinates(shp.shortest_line(shp.Point(centre),lane))[-1]-centre
    gap = v@outward
    if not 4 < gap < 25 or gap < .93*np.linalg.norm(v):
        return None
    # Guard the entire extension, including caps, not just the middle ray.
    limit = min(1.40, LineString([a,b]).distance(lane)-site.pit.guard-.25)
    if limit < .52:
        return None
    strip = shp.Polygon([a,b,b+outward*limit,a+outward*limit])
    if site.reserved.intersects(strip) or site.pit.drive.intersects(strip):
        return None
    return along,outward,float(length),float(limit)


def build(site, batches, stats, a, b, base, top, floors, tint, seed, polygon):
    frame = facing(site,a,b)
    if frame is None or top-base < 2.7:
        return False
    axis,normal,span,lip = frame
    # Keep doors recessed inside the real building, including at a dogleg.
    def xy(x,z=0):
        return a+axis*x+normal*z
    def point(x,z,h):
        return (*xy(x,z),h)
    if not polygon.covers(LineString([xy(.45,-.4),xy(span-.45,-.4)])):
        return False
    import frontage
    shell,metal,doors,glass = (batches[k] for k in ("masonry","trim","garage","glass"))
    def bar(x0,x1,z,h,w,d,c):
        metal.beam(point(x0,z,h),point(x1,z,h),w,c,d,True)
    # The 281 m Navarra building includes non-garage rooms. Distribute the
    # remaining frontage to the closed ends, with the longer end at control.
    count = {18:29,29:35,48:50}.get(site.id,round(span/6.4))
    left = 5. if site.id==18 else .24
    right = left+7*count if site.id==18 else span-.24
    pitch = (right-left)/count
    lintel = min(top-.22,base+(3.6 if site.id==48 else 4.05))
    accent = {18:"#39424a",29:"#a35735",48:"#a71e28"}.get(site.id,"#45535d")
    steel = "#cdd2d3"
    for start,end in ((0,left),(right,span)):
        shell.face(xy(start),xy(end),base,lintel,tint)
        if end-start>12:
            frontage.glazing(glass,xy(start,.04),xy(end,.04),base+.8,lintel-.4,1,1,tint,seed)
    for i in range(count):
        x0 = left+pitch*i
        x1 = x0+pitch
        lo,hi = x0+.22,x1-.22
        shell.face(xy(x0),xy(lo),base,lintel,tint)
        shell.face(xy(hi),xy(x1),base,lintel,tint)
        shell.face(xy(lo),xy(lo,-.4),base,lintel,"#757e82")
        shell.face(xy(hi,-.4),xy(hi),base,lintel,"#62696c")
        # The lower and upper returns close both ends of the reveal.
        shell.quad(point(lo,0,base),point(lo,-.4,base),point(hi,-.4,base),point(hi,0,base),"#8c9295")
        shell.quad(point(lo,0,lintel),point(hi,0,lintel),point(hi,-.4,lintel),point(lo,-.4,lintel),"#4c5155")
        u = ((seed+i*3+i//5)%4)*.25
        doors.face(xy(lo,-.4),xy(hi,-.4),base,lintel,tint,[(u,1),(u,0),(u+.25,0),(u+.25,1)])
        for x in (lo,hi):
            metal.beam(point(x,-.035,base),point(x,-.035,lintel),.094,steel)
        bar(lo+.18,hi-.18,-.12,lintel-.15,.106,.056,"#efece0")
        # A projecting jamb and cantilever bracket cast real oblique shadows.
        x = x0+.08
        metal.beam(point(x,.03,lintel-.68),point(x,lip-.11,lintel-.05),.09,steel,.10,True)
        metal.beam(point(x,.06,base+.1),point(x,.06,base+.87),.135,accent)
    bar(0,span,lip*.48,lintel,lip,.185,steel)
    bar(0,span,lip-.038,lintel+.075,.065,.285,accent)
    bar(0,span,lip-.045,lintel+.229,.065,.032,steel)
    if top-lintel > .22:
        levels = max(1,floors-1)
        frontage.glazing(glass,a,b,lintel,top,levels,0,tint,seed)
        if top-lintel>2:
            for j in range(levels):
                h = lintel+(j+1)*(top-lintel)/levels
                bar(.05,span-.05,.14,h-.1,.36,.19,steel)
            for x in np.linspace(.1,span-.1,1+(17 if site.id==18 else count)):
                metal.beam(point(x,.08,lintel),point(x,.08,top),.155,steel)
    else:
        shell.face(a,b,lintel,top,tint)
    if site.id==18:
        for h in (.48,1.08):
            bar(0,span,-.31,top+h,.055,.06,steel)
        for x in np.linspace(.15,span-.15,1+round(span/2.5)):
            metal.beam(point(x,-.31,top),point(x,-.31,top+1.1),.072,steel)
    # Roof structures visible in the PNOA orthophotos, in wall-local metres.
    # No rooftop mesh is emitted on a changed footprint without a new fit.
    if site.id==48 and 299<span<302:
        for i in range(6):
            start = 1.5+48*i
            for z in (-3.2,-6.2,-11.2,-14.2):
                if not polygon.covers(LineString([xy(start,z),xy(start+38,z)])):
                    continue
                bar(start,start+38,z,top+.19,2.38,.22,steel)
                for k in range(19):
                    bar(start+2*k+.04,start+2*k+1.96,z,top+.33,2.24,.078,"#334355")
    if site.id==29 and 205<span<208:
        for x,w in ((46,10),(97,10),(145,16),(197,16)):
            bar(x-w/2,x+w/2,-13,top+.69,12,1.42,"#999993")
            bar(x-w/2-.14,x+w/2+.14,-13,top+1.48,12.28,.19,"#d1cfbf")
            bar(x-w/2+.44,x+w/2-.44,-6.98,top+1.12,.09,.38,"#465058")
    metrics = stats.setdefault("pitFront",dict(sources=REFERENCES.get(site.id,[]),runs=[],
        detail="Inferred finish and fittings. Counts estimated unless sourced."))
    metrics["runs"].append(dict(spanM=round(span,2),modules=count,projectionM=round(lip,3),
        laneClearanceM=round(LineString([a,b]).distance(site.pit.route)-lip,3)))
    return True
