"""SRS §7.2 RF-SIM-12 RF-3D-02/03 RNF-05/07. NAIP pit road controls.

Plan coordinates (u,v) in metres at the grid. u follows the start straight
and v points to the driver's right. The frontage pair is measured ALONG
the service road relative to its crossing of the timing line, including
the bends. The registered revision pins the origin and axis. See PHOTO.md
for event variants, image interpretation and uncertainty.
"""
from atlasgeo import np
from pit.photo_extra import CONTROL as EXTRA


# revision, USDA NAIP tiles, independent source, frontageM, plan coordinates
CONTROL = {
    **EXTRA,
    # Oswego · alternate Turn 4 entry, Turn 2 exit
    19: (
        "37a29f35ae9364f4",
        ("ny_m_4307637_nw_18_060_20241004",),
        "https://www.oswegospeedway.com/downloads/get.aspx?i=722703",
        (-41, 47),
        (
            (-120,-9.6), (-112,-11.4), (-105,-13.6), (-98,-17.1), (-92,-20.4),
            (-86,-24.3), (-80,-28.3), (-73,-33.5), (-67,-36), (-60.3,-40.7),
            (-53.2,-44.3), (-45,-45.7), (-30.4,-45.3), (-16.1,-44.6), (22.7,-43.5),
            (43,-42.8), (53.4,-43.5), (63,-46.4), (70.8,-51.4), (77.3,-60.3),
            (82.6,-70.3), (86.2,-81), (87.6,-93.1), (85.8,-107.3), (81.5,-120.5),
            (75.1,-130.2), (67.6,-137.6), (56.9,-143.7), (48.4,-147.3), (37.3,-153.3),
            (27.4,-158.3), (17,-162.9), (4.2,-165.8),
        ),
    ),
    # Nashville · frontage around Turn 4 then along the quarter-mile
    57: (
        "f2d80815503ae79e",
        ("tn_m_3608658_ne_16_030_20250703", "tn_m_3608650_se_16_030_20250703",),
        "https://assets.starsnationaltour.com/competitors/2025/stars/ASA-Competition-Guide-Nashville-November-9-2025-F.pdf",
        (-146, 71),
        (
            (-167.8,-117), (-167.4,-103.8), (-165.6,-91.3), (-163.4,-78.4), (-159.3,-67),
            (-154.9,-57.1), (-147.2,-45.7), (-136.9,-35.7), (-121.1,-28.4), (-109.7,-24),
            (-96.1,-20.7), (-81,-20.3), (-49.8,-20.3), (-6.4,-20.3), (28.5,-20.7),
            (66.8,-21), (87,-21), (106,-20.4), (127,-20.2), (137,-21),
            (146,-24.5), (155,-30.6), (164.2,-38.3), (173,-47.1),
        ),
    ),
    # New Smyrna · channel between the two staging rows
    117: (
        "236380a8389f4e3c",
        ("fl_m_2908164_sw_17_030_20251030",),
        "https://assets.starsnationaltour.com/competitors/2025/stars/ASA-Competition-Guide-New-Smyrna-February-11-2025-Web.pdf",
        (-109, 114),
        (
            (-162.4,-48.6), (-158.2,-41.2), (-151.7,-33.1), (-143.3,-25.3), (-135.2,-20.2),
            (-124.6,-16.9), (-111,-16.3), (-83.8,-16.6), (-32,-17.3), (14.2,-17.9),
            (62.1,-18.2), (106.4,-18.6), (122.6,-18.9), (131.7,-20.5), (140.7,-24.7),
            (148.5,-31.2), (154.3,-38.3), (159.2,-47),
        ),
    ),
    # Stafford · long infield lane across the back of the small oval
    132: (
        "3bf7007424726cfb",
        ("ct_m_4107206_nw_18_060_20250802",),
        "https://staffordmotorspeedway.com/2024-oct-4-results/",
        (-124, 106),
        (
            (-99.9,-144.5), (-113.5,-138.7), (-125.4,-131), (-136.6,-122.1), (-144,-110.5),
            (-147.1,-100.1), (-147.8,-89.6), (-146.7,-80.8), (-142,-73), (-136.2,-67.6),
            (-128.9,-64.9), (-120.8,-63), (-103.4,-62.6), (-35.8,-62.6), (0.5,-62.6),
            (84.6,-62.6), (99.7,-62.6), (109.7,-64.5), (118.2,-68.4), (125.9,-75.4),
            (131.7,-84.6), (132.1,-95.8), (128.3,-108.2), (121.3,-119.8), (111.7,-129),
            (101.2,-136), (88.1,-140.6), (71.9,-143.3),
        ),
    ),
    # Oxford Plains · front branch at the infield fork
    134: (
        "3991690c042c279b",
        ("me_m_4407053_sw_19_030_20230823_20240103",),
        "https://oxfordplains.com/oxford-250",
        (-64, 63),
        (
            (-99.3,-83.9), (-98.8,-77.5), (-97.5,-70.3), (-96,-62.8), (-94.4,-55.4),
            (-91.3,-49.2), (-85.4,-46.1), (-76.7,-42.5), (-67.4,-38.9), (-56.6,-35.8),
            (-47.8,-34.8), (-31.4,-35), (-14.6,-35.5), (-0.2,-35.8), (24.2,-36.8),
            (32.2,-37.3), (39.9,-38.9), (51.8,-44.5), (67.5,-51.5), (80.1,-56.1),
            (85.8,-61), (89.4,-67.2), (90.9,-74.2), (92.2,-83.4), (94.3,-90.1),
        ),
    ),
    # Langley · front chute beyond the central wall
    142: (
        "29b7cc64893cb681",
        ("va_m_3707661_ne_18_030_20250620",),
        "https://langley-speedway.com/wp-content/uploads/2025/07/2025_WW_Rules_REV1.pdf",
        (-53, 43),
        (
            (-101.3,-51.6), (-97.4,-41.5), (-91.5,-32.4), (-84.9,-27), (-76,-23),
            (-66.9,-20.8), (-58.5,-19.6), (-48.4,-18.8), (-33.2,-18.3), (-5.4,-17.4),
            (16.5,-16.4), (38.2,-15.4), (52.7,-14.9), (61.8,-15.1), (70.7,-17.1),
            (78.3,-20.6), (85.7,-24.7), (91.3,-30.6), (96.8,-38.8),
        ),
    ),
    # Five Flags · both bends of the marked pit row
    144: (
        "c2889fc9d1693f2d",
        ("fl_m_3008738_nw_16_030_20250928", "fl_m_3008738_ne_16_030_20250928",
         "fl_m_3008730_sw_16_030_20250928", "fl_m_3008730_se_16_030_20250928",),
        "https://www.5flagsspeedway.com/downloads/get.aspx?i=1002794",
        (-133, 107),
        (
            (-156.8,-117.4), (-155.9,-103.7), (-152.7,-91), (-149.2,-79.5), (-144.4,-69),
            (-138.4,-57.5), (-131,-48), (-124,-39.4), (-114.5,-32.7), (-103.3,-28.5),
            (-90.9,-25.7), (-80,-23.7), (-58.7,-20.6), (-40.5,-19), (-18.5,-18),
            (13,-17.7), (35.9,-18), (53.8,-18.6), (66.8,-21.5), (79.3,-26.3),
            (93.6,-34.3), (105.7,-42.5), (116.5,-52.7), (126.1,-62.9), (130.3,-72.8),
            (132.8,-85.6),
        ),
    ),
}


def record(site):
    """Provide one centre between the fast and working lanes to registry."""
    if site.id not in CONTROL:
        return None
    revision, tiles, guide, frontage, uv = CONTROL[site.id]
    frame = site.frames[0]
    basis = np.array([[frame[4], -frame[3]], frame[3:5]])
    points = np.asarray(uv) @ basis + frame[:2]
    return dict(revision=revision, points=points.tolist(), frontageM=frontage,
                sources=[*("USDA NAIP " + tile for tile in tiles), guide])
