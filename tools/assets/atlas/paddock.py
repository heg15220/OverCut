"""RF-3D-02/03/04, RNF-05/07, SRS §7.2. Pit access and disjoint footprints."""
from atlasgeo import np, shp, math, LineString
import re


def lanes(site):
    pieces = [LineString(f["points"]) for f in site.context["features"]
              if f["kind"]=="pit" and len(f["points"])>1]
    return shp.union_all(pieces) if pieces else None


def is_garage(site, p, pit_lines, sub, distance, span, depth):
    if span<=32 or depth<6 or span<=1.55*depth or distance>=160:
        return False
    if site.id==1 and p.distance(shp.Point(site.frames[0,:2]))<155 and span>45 and distance<50:
        return True
    return ((pit_lines is not None and pit_lines.distance(p)<27) or
            bool(re.search(r"\b(pits?|pitlane|boxes|garages?|paddock)\b",sub)))


def keep_clear(site, trees):
    """Filter inferred crowns only where a garage actually faces its pit road.

    Painted aprons often have no polygon in the vector tiles. A tree standing
    in the pit approach can originate in returns from an awning or in the
    land-cover classification. Do not remove measured municipal trees, rows
    or mapped points, or extend this trim past the ends of the door line.
    """
    pit = lanes(site)
    if not trees or pit is None:
        return trees
    strips = []
    for f, foot in site.parts(("building",)):
        if foot.area<120 or foot.distance(pit)>=45 or site.reserved.intersects(foot):
            continue
        dist=site.track.distance(foot)
        if dist>=160:
            continue
        p=shp.orient_polygons(foot.simplify(.11 if dist<160 else .48,preserve_topology=True))
        bounds=np.asarray(p.minimum_rotated_rectangle.exterior.coords)
        size=np.linalg.norm(np.diff(bounds,axis=0),axis=1)
        sub=(str(f.get("sub",""))+" "+str(f.get("name",""))).lower()
        if not is_garage(site,p,pit,sub,dist,size.max(),size.min()):
            continue
        edge=np.array(p.exterior.coords)
        for a,b in zip(edge[:-1],edge[1:]):
            length=math.dist(a,b)
            if length<=4.5:
                continue
            normal=(b-a)[[1,0]]*[1,-1]/length
            mid=(a+b)*.5
            to_lane=shp.get_coordinates(shp.shortest_line(shp.Point(mid),pit))[-1]-mid
            gap=np.linalg.norm(to_lane)
            if gap<45 and np.dot(normal,to_lane)>.6*gap:
                strips.append(shp.Polygon([a,b,b+normal*6,a+normal*6]))
    if not strips:
        return trees
    apron=shp.union_all(strips)
    shp.prepare(apron)
    x,z=np.asarray([t[:2] for t in trees]).T
    conflicts=shp.intersects_xy(apron,x,z)
    return [t for t,conflict in zip(trees,conflicts) if not conflict or t[7] not in ("crown","grove")]


def loudon_duplicate(site, feature, p):
    """2019 USGS profiles place raked seats at the front of the suites.

    The Overture T shape touches the rear edge of the grandstand polygon.
    Its long arm covers the upper seat rows, with a central connecting neck
    to the press box already modelled by landmarks. A separate flat-roof
    shed here would intersect those seats. Match only that surveyed outline.
    https://www.nhms.com/documents/track-pass-access-map.pdf
    https://usgs-lidar-public.s3.us-west-2.amazonaws.com/NH_Coastal_2_2019/ept.json
    """
    return (site.id==129 and feature.get("source")=="Overture" and
            abs(p.area-1996.19)<3 and p.centroid.distance(shp.Point(-107.54,-109.19))<.4)
