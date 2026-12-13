"""RF-SIM-12 RF-3D-02/03 RNF-05/07 §7.2. Infield service paths from NAIP.

Same representation as photo.CONTROL. On dirt ovals the working area is
event-dependent. The coordinates trace an observed access and surface.
The direction, blends and game stalls use the assumptions in PHOTO_EXTRA.md.
"""

CONTROL = {
    # Port Royal, feature race tractor pull strip and the asphalt return
    39: (
        "1889dfc1d2bfdd21",
        ("pa_m_4007729_se_18_060_20220428",),
        "https://www.portroyalspeedway.com/downloads/get.aspx?i=1060333#page=17",
        (-48, 41),
        (
            (-108,-34.2), (-103,-28.3), (-98,-25.1), (-93,-24.3),
            (-88,-26.1), (-82,-29.3),
            (-74,-31.2), (-65,-30), (-55,-29.4), (-40,-29.3), (10,-29.1),
            (39,-28.9), (50,-27.1), (58,-23.5), (65,-17.8), (71,-14.5),
            (78,-12.6), (86,-12.3), (100,-12.2), (121,-12), (131,-12.8),
            (140,-15), (149,-18.9), (158,-24), (166,-30.6), (176,-37.4),
            (185,-44), (191,-51), (194,-60),
        ),
    ),
    # Eldora, concrete lane behind the inner wall and Turn 1 driveway
    79: (
        "20a0b8e007392e7b",
        ("oh_m_4008444_nw_16_060_20250602","oh_m_4008443_ne_16_060_20250602"),
        "https://www.eldoraspeedway.com/forms/e24_race_procedures.pdf#page=3",
        (-55, 74),
        (
            (-105,-58), (-100,-50.5), (-94,-44.3), (-87,-39.8), (-81,-37.4),
            (-74,-34.6), (-66,-33), (-56,-32.6), (0,-32.4), (72,-32.1),
            (86,-32.3), (94,-33.5), (101,-35.6), (107,-38.5), (113,-42.5),
            (119,-48), (124,-54.5), (128,-63.3),
        ),
    ),
    # Knoxville, Turn 4 throat to the infield service road
    80: (
        "b445c451346364c6",
        ("ia_m_4109348_nw_15_060_20250821",),
        "https://www.knoxvilleraceway.com/downloads/get.aspx?i=1012784#page=13",
        (-59, 75),
        (
            (-133,-48), (-125,-40.7), (-117,-35.4), (-110,-32.6), (-102,-32.1),
            (-90,-36.7), (-81,-40.4), (-72,-44.3), (-63,-46.4), (-44,-47),
            (-5,-47.6), (40,-48), (76,-48.3), (87,-49.2), (96,-50.8),
            (105,-54.4), (114,-59.2), (122,-65.7), (128,-73.2), (132,-82), (135,-93),
        ),
    ),
    # Williams Grove, front pits via Turn 3 inside the white barrier
    88: (
        "19a500cd8ce61e71",
        ("pa_m_4007756_se_18_060_20220510",),
        "https://www.williamsgrove.com/downloads/get.aspx?i=1132078#page=35",
        (-123, 66),
        (
            (-111,-114.4), (-120,-112.8), (-130,-109.1), (-140,-107.6), (-150,-103.1),
            (-158,-96.3), (-164,-88), (-167,-78), (-168,-68.5), (-168,-58),
            (-167,-49), (-165,-40), (-161,-32.7), (-155,-27.9), (-147,-26.7),
            (-123,-27.5), (-60,-27.1), (0,-26.3), (66,-26.5), (75,-25.1),
            (80,-20.2), (84,-14.7), (89,-10.9), (97,-8.6), (109,-8.1),
        ),
    ),
    # Volusia, asphalt work area behind front-stretch wall
    91: (
        "865ac206ab2c9c54",
        ("fl_m_2908154_nw_17_030_20251030",),
        "https://volusiaspeedwaypark.com/wp-content/uploads/sites/14/2025/01/2025VSPGeneralRulebook.pdf#page=13",
        (-52, 48),
        (
            (-106,-31), (-101,-26.2), (-96,-23.4), (-90,-21.6), (-83,-20.9),
            (-74,-20.9), (-65,-20.9), (-57,-20.1), (0,-19.2), (46,-19), (56,-19.3),
            (64,-20.2), (73,-22.3), (81,-25.6), (90,-30.6), (97,-36.8),
        ),
    ),
}
