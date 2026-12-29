"""Fit the replacement lettering to the 1976–90 painted panels.

Brush coordinates follow the body from tail to nose on both flanks. Keep
plate borders, stripes, driver's markings and the geometry of the original.
"""
from livery import contrast


def fit_pair(state, x, y, w, h):
    """Keep the paired tyre-provider wordmark clear of the early wide noses."""
    part = state.region.rstrip('+').removesuffix('L')
    if part == 'frontWing' and state.d.form.get('shovel'):
        # On the continuous blade U increases from the outer plate to
        # the car centreline. The nose projects over the inner quarter.
        return .406, min(w, .557), min(h, .228)
    if part == 'nose' and y == .83 and w == .674:
        return x, .48, .034
    return x, w, h


def print_classic(original, b, state, label, text, *args, **kw):
    d = state.d
    part = state.region.rstrip('+').removesuffix('L')
    if not 1976 <= d.year <= 1990 or part not in ('pod', 'tub', 'rearEnd', 'fin', 'cover', 'frontWing', 'nose'):
        return original(b, text, *args, **kw)
    # The arch in studio_badges sends its already substituted letters one
    # at a time. Only these two engine covers need that arc tightened.
    arch = (part == 'cover' and d.id in ('1989-tyrrell-018', '1989-lola-lc89')
            and len(text or '') == 1 and text in 'DUNES')
    if label == text and not arch:
        return original(b, text, *args, **kw)
    return _fit(original, b, d, part, label, text, arch, *args, **kw)


def _fit(original, b, d, part, label, text, arch, x, y, w, h, face='bold',
         color=None, edge=None, angle=0, outline=3, stretch=False):
    key, team, year = d.id, d.team, d.year
    pattern = d.art.get('pattern')
    if part == 'frontWing' and year <= 1979 and d.form.get('shovel') and w > .4:
        x, w, h = .411, min(w, .524), min(h, .247)
    elif part == 'nose' and 1977 <= year <= 1979:
        if y == .335 and w == .713:
            w, h = .536, .057
        elif y == .83 and w == .674:
            w, h = .48, .034
    elif part == 'pod':
        # These grilles are separate meshes in front of the sidepod UVs.
        if key == '1976-shadow-dn8' and label == 'Tabatip':
            x, y, w = .491, .566, .243
        elif key in ('1977-shadow-dn8', '1978-shadow-dn8') and label == 'SHADOW':
            x, y, w, h = .373, .465, .536, .301
        elif team == 'brabham' and label == 'MARTINI' and x > .8:
            x, w = .862, .092
        elif key in ('1983-brabham-bt52', '1983-brabham-bt52b', '1984-brabham-bt53'):
            # Solid blue outboard plate conceals the centre of this panel.
            if label.upper() == 'PARMALAT':
                x, y, w, h = .912, .376, .141, .116
            elif label == 'Brabham':
                x, y, w, h = .912, .538, .129, .071
        elif key in ('1985-minardi-m185', '1986-minardi-m186') and label == 'SIMOD':
            x, y, w, h = .689, .316, .393, .206
        elif key == '1986-minardi-m185b' and label == 'BIOPTRON':
            color = '#102039'
        elif 1977 <= year <= 1985:
            # The ground-effect cars share two standard sign boxes. Test the
            # original box as well as the pattern so lettering inside badges
            # and separately painted one-off schemes stay in their frames.
            main = (w, h) in ((.724, .357), (.75, .30))
            if team == 'alfa-romeo' and 1980 <= year <= 1983 and main:
                x, w = .622, .589
            elif team in ('tyrrell', 'alfa-romeo') and pattern in ('belt', 'stripes'):
                if main or (label == 'elf' and w > .7):
                    y, h = .369, .26
                elif x > .70 and w > .25 and .68 < y < .70:
                    y = .569
                    color = contrast(b.sample(x, y))
            elif main and pattern in ('belt', 'stripes') and team != 'renault':
                y, h = .427, .316
            elif main and pattern == 'diagonal':
                x, y, w, h = .623, .459, .564, .29
            elif main and pattern == 'sweep' and team != 'williams' and key != '1985-brabham-bt54':
                x, y, w, h = .574, .388, .67, .259
    elif part == 'tub' and 1977 <= year <= 1985 and pattern == 'sweep':
        if team != 'williams' and not (team == 'brabham' and year >= 1983):
            if .17 < x < .18 and .38 < y < .4 and w > .25:
                x, y, w, h = .196, .293, .245, .124
                color = contrast(b.sample(x, y))
    elif part == 'rearEnd' and team == 'arrows' and year in (1989, 1990):
        if label == 'CAMOZZI' and angle:
            # Keep the diagonal between the black corner and the tyre.
            x, y, w, h = .486, .367, .663, .118
    elif part == 'fin' and key == '1990-benetton-b189b' and label == 'benetton':
        x, y, w, h = .746, .494, .369, .104
    elif part == 'cover':
        # Cut line of the engine cover below the airbox. On the Onyx the
        # red chevron swaps ends with the text on the reflected side.
        if team == 'onyx' and year in (1989, 1990):
            if label == 'Marlboro':
                x, y, w, h = (.776 if b.left else .728), .404, .189, .105
            elif year == 1989 and label == 'MONEYTRON':
                x, w, h = .569, .588, .149
        elif key == '1989-brabham-bt58' and label == 'Nippon Shinpan':
            x, y, w = .641, .614, .461
        elif team == 'mclaren' and year in (1989, 1990) and label == 'Marlboro':
            x, y, w, h = .698, .47, .426, .189
        elif arch:
            centre, delta, scale = ((.59, .043, .81) if team == 'tyrrell'
                                    else (.784, .02, .829))
            x, w, h = centre + delta + (x-centre)*scale, w*scale, h*.89
        elif year == 1990 and team == 'tyrrell' and label == 'PIAA':
            x, y, w, h = .853, .148, .14, .072
        elif key == '1990-williams-fw13b':
            if label == 'elf':
                x, y, w, h = .756, .745, .135, .152
            elif label.upper() == 'RENAULT':
                x, w = .477, .365

    return original(b, text, x, y, w, h, face, color, edge, angle, outline, stretch)
