"""SRS §7.2 RF-3D-02/03/04. Event overlay footprints, filtered before survey.

The Tulsa temporary seat plan is constrained by measured walls and the
lower hall. These are estimated seating sections, not a seat inventory.
"""
import numpy as np
from shapely.geometry import Polygon,LineString

SOURCES={
    43:["https://www.lacoliseum.com/wp-content/uploads/2024/12/Coliseum_Technical_Guide_Draft2024.pdf#page=8",
        "https://www.lacoliseum.com/wp-content/uploads/2024/12/Coliseum_Technical_Guide_Draft2024.pdf#page=43",
        "https://www.lacoliseum.com/watch-the-coliseum-peristyle-restoration-in-real-time/",
        "https://www.nascar.com/news-media/2022/02/02/la-memorial-coliseum-2022-busch-light-clash-track-construction/"],
    74:["https://www.exposquare.com/location/river-spirit-expo-lower-level",
        "https://cdn.saffire.com/files.ashx?f=SageNet-Center-Layout.pdf&rid=ExpoSquare&t=fg",
        "https://ascsracing.com/news/chili-bowl-time-in-tulsa/"]
}


def features(site):
    result=[]
    local=site.id==43
    zone=site.track.buffer(8).union(site.infield)
    for f in site.context["features"]:
        if len(f["points"])<2 or f["kind"] not in ("building","service","grass","parking","road","path","canopy"):
            result.append(f)
            continue
        shape=LineString(f["points"])
        if local and zone.intersects(shape):
            continue
        if not local and f.get("sub")=="pavilion" and len(f["points"])>100:
            site.hall=np.array(f["points"])
            continue
        result.append(f)
    if local:
        return result

    # Main stands along the straights. Stepped ends leave the service
    # access and the structural columns clear. The east bleachers follow
    # the curved retaining wall, with a much shallower centre section.
    def sector(front,rear,h):
        pts=np.vstack([front,rear[::-1]])
        if not Polygon(pts).is_valid or site.track.distance(Polygon(pts))<6.9:
            raise ValueError("Tulsa grandstand clearance")
        result.append(dict(kind="grandstand",points=np.round(pts,2).tolist(),front=len(front),
            indoor=True,height=h,source="Expo Square lower level, estimated event bleachers"))
    for sign in (-1,1):
        for a,b in [(87,107),(108.6,130),(131.6,151)]:
            sector([[a,-4.8+sign*41.7],[b,-4.8+sign*41.7]],
                   [[a,-4.8+sign*54.3],[b,-4.8+sign*54.3]],7.8)
        sector([[151.8,-4.8+sign*41.8],[161.5,-4.8+sign*36.7],[168,-4.8+sign*31]],
               [[152.3,-4.8+sign*54.4],[169,-4.8+sign*49.7],[179,-4.8+sign*40.2]],7.7)
        sector([[168.6,-4.8+sign*30],[175,-4.8+sign*20.8],[179.6,-4.8+sign*10]],
               [[180,-4.8+sign*39.4],[181.8,-4.8+sign*25.8],[182,-4.8+sign*10.8]],6)
        sector([[85.4,-4.8+sign*41.4],[76,-4.8+sign*35.4],[68.7,-4.8+sign*28.6]],
               [[84.2,-4.8+sign*54.4],[68.4,-4.8+sign*47.7],[58.2,-4.8+sign*36.1]],7.5)
    for a,b in [(-27,-11),(11,27)]:
        sector([[59.4,-4.8+a],[59.4,-4.8+b]],[[47.2,-4.8+a],[47.2,-4.8+b]],8)
    return result
