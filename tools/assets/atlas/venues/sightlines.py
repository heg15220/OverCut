"""RF-3D-02/03/04 §7.2. Reviewed spectator aprons in Atlas metres.

Coordinates follow the original, east/south frames. A tall surface return
from a roof, pole or safety net is not evidence of a tree. Use only the
forecourts inspected here. Keep planted rows, mapped trees, woodland behind
the stands and all the trees on the coastal horizon at Phillip Island.
"""
import numpy as np
import shapely as shp

SOURCES = {
    94: ("https://geo4.service24.rlp.de/wms/rp_dop20.fcgi",
         "https://geobasis-rlp.de/data/dom1/current/tif/",
         "https://geobasis-rlp.de/data/dgm1/current/tif/"),
    105: ("https://www.motogp.com.au/shop/products/bass-strait-grandstand",
          "https://registry.opendata.aws/dataforgood-fb-forests/"),
}
SOURCES[70] = SOURCES[94]
# DOP20, DOM1 and DGM1. ©GeoBasis-DE / LVermGeoRP (2026), dl-de/by-2-0,
# http://www.lvermgeo.rlp.de [Daten bearbeitet]. Stand planimetry from
# Overture Maps Foundation and contributors and © OpenStreetMap contributors.
# Lines of peaks along the straight are from the T3/T4 roof edge, gantry
# and track fencing. Two joined forecourts follow the step between roofs.
STRAIGHT = (
    ((-289.1,335.7),(-54.4,105.2),(-62.8,96.6),(-297.6,327.2)),
    ((-51.5,109.),(41.7,17.5),(29.8,5.4),(-63.5,97.)),
)
# The covered corner and open terraces were checked independently on
# DOP20. The repeating 2.45–2.8 m peaks at Müllenbach align with the
# barrier posts. Preserve the tree line behind the top rows and exclude
# the unverified woodland end of the hairpin.
GP = (
    ((-504.3,504.3),(-456.3,506.2),(-455.9,495.2),(-503.9,493.3)),
    ((-592.6,739.7),(-566.1,637.0),(-575.,634.7),(-601.5,737.4)),
    ((-594.2,755.2),(-581.1,774.),(-589.3,779.8),(-602.4,760.9)),
    ((-606.1,1018.6),(-623.7,1041.6),(-636.,1032.1),(-618.3,1009.1)),
    ((-746.8,730.2),(-687.9,611.),(-675.9,616.9),(-734.8,736.1)),
    ((-785.6,1185.4),(-660.6,1053.1),(-665.8,1048.2),(-790.7,1180.5)),
    ((-800.9,1205.5),(-875.6,1323.4),(-881.,1319.9),(-806.4,1202.1)),
    ((-786.7,976.5),(-784.1,914.5),(-765.6,915.3),(-768.2,977.2)),
)
# Bass Strait is a temporary event installation. Sentinel-2 alone cannot
# resolve its forecourt. Use the traced front of that specific grandstand
# and only suppress Meta/WRI height predictions in its 6.1 m clear strip.
# This is an event-layout adjustment, not a vegetation survey.
BASS = (((-208.6,826.9),(-163.4,768.3),(-168.2,764.6),(-213.4,823.2)),)
REGIONS = {70:STRAIGHT,94:STRAIGHT+GP,105:BASS}


def filter_trees(site,trees):
    if site.id not in REGIONS or not len(trees):
        return trees
    if site.id==105:
        if ((site.lon,site.lat)!=(145.23639,-38.50306) or
                not any(f["kind"]=="grandstand" and f.get("name")=="Bass Strait"
                        and f.get("trace")==9 for f in site.context["features"])):
            return trees
    elif (site.lon,site.lat)!=(6.9475,50.33556):
        return trees
    x,z = np.asarray([t[:2] for t in trees]).T
    remove = np.zeros(len(trees),dtype=bool)
    for outline in REGIONS[site.id]:
        remove |= shp.contains_xy(shp.Polygon(outline),x,z)
    kept = [t for t,blocked in zip(trees,remove)
            if not (blocked and t[7] in ("crown","grove") and (site.id!=105 or t[9]))]
    if site.id==94:
        from venues import nuerburgring
        return nuerburgring.filter_trees(site,kept)
    return kept
