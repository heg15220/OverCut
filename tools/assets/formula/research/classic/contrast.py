"""Reproduce the 1988–95 image estimates from measured points, without downloads.

RF-3D-01/02/04/05/06, RNF-02/03/04, SRS §7.2–7.3.
Run from the repository with Python 3.10+ and no Blender dependencies:
    python tools/assets/formula/research/classic/contrast.py

Coordinates are image pixels in the recorded grid, origin at top left. The views
are different shots, often of different events. Never assume one lens or a
common ride height. The uncertainty terms are engineering allowances, not
confidence intervals. Rules and guides do not become published dimensions.
"""
import argparse
import ast
from collections import Counter
import json
from math import hypot, isfinite, sqrt
from pathlib import Path


def datum(record, name, fallback):
    return record['spec'].get(name, [fallback])[0]


def lateral(record, view):
    """Weak perspective, corrected for lateral parallax and camera roll.

    X positive towards the nose. Apparent separation of corresponding near and
    far tyres gives lateral foreshortening. Use the exposed rim plane for the
    near wheel and the visible tyre centre for the wheel on the opposite side.
    """
    xf, yf, xr, yr = view['hubs']
    dx, dy = view['nearMinusFar']
    # A studio shot can show the far wheels towards the centre on both
    # axles. In that case the horizontal parallax has opposite signs.
    dxr, dyr = view.get('rearMinusFar', (dx, dy))
    fl, ft, fz = view['frontPlate']
    rl, rt, rz = view['rearPlate']
    nx, nz = view['tip']
    tf, tr = view['tracks']
    swf, swr = view['sections']
    df, dr = view['diameters']
    fw, rw = view['spans']
    sign = 1 if xf > xr else -1
    base = tf + swf / 2
    bf = (tf + swf) / 2
    br = (tr + swr) / 2
    wb = datum(record, 'wheelbase', 0)
    if not wb:
        # Without a published axle spacing, visible tyre diameters are the
        # only absolute length references. Rims alone are not outside diameters.
        scales = [h / d for d, h in zip((df, dr), view['diametersPx']) if h]
        apparent = sum(scales) / len(scales)
        wb = round(abs(xf - xr) / sqrt(apparent**2 + (dy / base)**2 - (dx / base)**2) / 10) * 10
    sx = (abs(xf - xr) - sign * dx * (bf - br) / base) / wb
    sz = sqrt(sx**2 + (dx / base)**2 - (dy / base)**2)
    slope = (yf - yr - (dr - df) * sz / 2) / (xf - xr)

    def distance(x, hub, offset, shift=dx):
        if not x:
            return 0
        return sign * (x - hub + shift * offset / base) / sx

    def above(x, y, hub, center, offset, diameter, shift=dy):
        if not y:
            return 0
        # A small allowance for carcass deflection at rest. The loaded radius
        # changes with pressure and speed, a source of uncertainty in heights.
        return diameter / 2 - 7 + (center - y - shift * offset / base + (x - hub) * slope) / sz

    def upper(point):
        if not point:
            return 0
        return above(*point, xr, yr, br, dr, (dyr + dy) / 2)

    return {
        'wheelbase': wb,
        'leading': distance(fl, xf, bf - fw / 2),
        'rear': -distance(rt, xr, br - rw / 2, dxr),
        'nose': distance(nx, xf, bf),
        'tipHeight': above(nx, nz, xf, yf, bf, df),
        'plateTop': above(ft, fz, xf, yf, bf - fw / 2, df),
        'topR': above(rt, rz, xr, yr, br - rw / 2, dr, dyr),
        'rollHoop': upper(view.get('roll')),
        'roof': upper(view.get('camera', view.get('roll'))),
        'plateF': abs(ft - fl) / sx if ft and fl else 0,
        'plateR': abs(rt - rl) / sx if rt and rl else 0,
        'yawRatio': abs(dx / sx / base),
        'mmPerPixel': 1 / sx,
    }


def head_on(view, wheelbase):
    """Scale each plane by the closest axle, allowing for depth.

    Interpolate inverse scale between axles. If the second axle is obscured,
    the small perspective correction is approximate and has a larger allowance.
    """
    a, b, r, s = view['hubs']
    c, e = view['frontPlate']
    g, h = view['rearPlate']
    tf, tr = view['tracks']
    vf, vr = (b - a) / tf, (s - r) / tr
    q = vf / vr if vf and vr else 1.07
    if not c and q < 1:
        q = .86
    if q < 1 and c:
        q = 1.04
    width_f = (e - c) / vf * (1 - (q - 1) * 840 / wheelbase) if vf and c else 0
    width_r = (h - g) / (vr or vf / q) * (1 + (1 - 1 / q) * 390 / wheelbase) if g else 0
    return width_f, width_r, q


def plan(view, wheelbase=None):
    """Cropped overhead view. Distances are measured between projected centres."""
    a, b, c, d = view['hubs']
    l, r = view['frontPlate']
    scale = view['track'] / hypot(a[0] - b[0], a[1] - b[1])
    direction = [(a[i] + b[i] - c[i] - d[i]) / 2 for i in range(2)]
    wb = hypot(*direction)
    arm = sum(direction[i] * (l[i] + r[i] - a[i] - b[i]) for i in range(2)) / (2 * wb)
    return {
        'wheelbase': wb * scale,
        'front': arm * (wheelbase / wb if wheelbase else scale),
        'wingF': hypot(r[0] - l[0], r[1] - l[1]) * scale,
    }


def footprint(view):
    """Project the lower plate corners onto the plane of the tyre contacts.

    These high angles put the front wing significantly closer to the lens
    than the axle. Back-project both ends separately through the homography
    from the contact quadrilateral to the *actual* track trapezoid. A corner
    just clear of the track and a partly hidden tyre print are estimates.
    """
    a, b, c, d = view['contacts']
    front, rear = view['tracks']

    def area(p, q, r):
        return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])

    # In the chassis plane, barycentric coordinates of D relative to ABC
    # are (-rear/front, rear/front, 1). Scale each image coordinate by
    # this known ratio at D. The two tracks need not be the same.
    def rectify(p):
        u = -rear / front * area(p, b, c) / area(d, b, c)
        v = rear / front * area(a, p, c) / area(a, d, c)
        w = area(a, b, p) / area(a, b, d)
        return ((v - u) * front - w * rear) / (2 * (u + v + w))

    left, right = map(rectify, view['frontPlate'])
    if not left < 0 < right:
        raise ValueError('inverted or invalid ground-plane trace')
    return right - left


def transverse(view):
    """Weak-perspective span on a high-angle telephoto.

    Scale the full projected transverse vector, including vertical parallax.
    Reading just its X component is unstable on the nearly lateral shots.
    """
    a, b = view['axle']
    c, d = view['frontPlate']
    vx, vy = b[0] - a[0], b[1] - a[1]
    return view['track'] * ((d[0] - c[0]) * vx + (d[1] - c[1]) * vy) / (vx * vx + vy * vy)


def adjacent_wheels(view):
    """Almost frontal long-lens photo without a documented front track.

    Average the two tyre heights. The period tyre diameter itself is an
    estimate in this case, so the resulting span needs a broad allowance.
    """
    a, b = view['frontPlate']
    pixel_diameter = sum(bottom - top for top, bottom in view['tyres']) / 2
    return hypot(a[0] - b[0], a[1] - b[1]) * view['diameter'] / pixel_diameter


def track(view):
    """Approximate axle span from the two vertical tyre silhouettes.

    Both observations use the *same* axle. They are the centre in x, the
    crown and the estimated contact height, in pixels. The slant between
    the two centres includes camera roll. Average both apparent heights to
    reduce first-order perspective error. Nominal period diameter and loaded
    deflection are independent scales, not functions of estimated track,
    wing span, legislative maximum or wheelbase.
    """
    a, b = view['tyres']
    if b[0] <= a[0] or a[2] <= a[1] or b[2] <= b[1]:
        raise ValueError('inverted tyre silhouette')
    span = hypot(b[0] - a[0], (b[1] + b[2] - a[1] - a[2]) / 2)
    height = (b[2] - b[1] + a[2] - a[1]) / 2
    return span * (view['diameter'] - view['deflection']) / height


def axial(view):
    """Height of the rear wing in low frontal and tail photographs.

    Use a unit normal to the projected contact baseline to account for camera
    roll. On a frontal shot, extrapolate the inverse scale and the projected
    ground from the two axles to the rear plate. Rear-only studio views use
    the adjacent axle and make no assumptions about a hidden front track.
    """
    a, b = view['groundRear']
    dx, dy = b[0] - a[0], b[1] - a[1]
    across = hypot(dx, dy)
    sr = across / view['tracks'][1]

    def above(p):
        return ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / across

    height = above(view['peak'])
    if 'groundFront' in view:
        c, d = view['groundFront']
        sf = hypot(d[0] - c[0], d[1] - c[1]) / view['tracks'][0]
        arm = view['plateAft'] / view['scaleBase']
        height = height * (1 + arm * (1 - sr / sf)) + arm * sr / sf * (above(c) + above(d)) / 2
    return height / sr


def projections(record):
    """Reconstruct the photo rows. Each retained field has an explicit view."""
    result = {}
    raw = {}
    for key, view in record.get('traces', {}).items():
        if key == 'side':
            raw.update(lateral(record, view))
            raw['front'] = max(raw['leading'], raw['nose'])
        elif key == 'plan':
            raw.update(plan(view, datum(record, 'wheelbase', None)))
        elif key == 'footprint':
            raw['wingF'] = footprint(view)
        elif key == 'transverse':
            raw['wingF'] = transverse(view)
        elif key == 'adjacentWheels':
            raw['wingF'] = adjacent_wheels(view)
        elif key == 'axial':
            raw['topR'] = axial(view)
        elif key in ('trackFront', 'trackRear'):
            raw[key] = track(view)
        elif key == 'sideFront':
            # The wing overlaps the nose in the near-side shot of the JH24.
            # A second view of number 40 resolves the tip ahead of the blade.
            profile = lateral(record, dict(view, rearPlate=(0, 0, 0)))
            raw['front'] = max(profile['nose'], profile['leading'])
        elif key == 'sideHeight':
            profile = dict(view, tip=(0, 0), frontPlate=(0, 0, 0))
            raw['topR'] = lateral(record, profile)['topR']
        else:
            width_f, width_r, q = head_on(view, raw.get('wheelbase') or view['scaleBase'])
            raw.update(wingF=width_f, wingR=width_r, perspective=q)
        for field, margin in view.get('retain', {}).items():
            if field in result or field in record['spec']:
                raise ValueError(f'{key}: repeated {field}')
            if margin <= 0 or raw[field] <= 0:
                raise ValueError(f'{key}: missing extent for {field}')
            result[field] = [round(raw[field] / 5) * 5, margin, view['source']]
    return result


UNCONFIRMED = {'1993-march-cg911c', '1995-larrousse-lh95'}


def handlers(path):
    """Read the explicit model dispatch without importing PIL or Blender."""
    tree = ast.parse(path.read_text('utf-8-sig'), filename=str(path))
    for node in tree.body:
        if isinstance(node, ast.Assign) and getattr(node.targets[0], 'id', None) == 'HANDLERS':
            return Counter(ast.literal_eval(k) for k in node.value.keys)
    raise ValueError(f'{path}: lost year dispatch')


def check_wings(key, form):
    rows = form['frontStations']
    if len(rows) < 3 or rows[0][0] != 0 or rows[-1][0] != 1:
        raise ValueError(f'{key}: span does not cover the front wing')
    if any(len(r) != 3 for r in rows) or any(b[0] <= a[0] for a, b in zip(rows, rows[1:])):
        raise ValueError(f'{key}: inconsistent leading-edge stations')
    for field in ('fbContour', 'rbContour'):
        curve = form[field]
        if len(curve) < 3 or any(len(p) != 2 or not (0 <= p[0] <= 1 and 0 <= p[1] <= 1) for p in curve):
            raise ValueError(f'{key}: {field} outside normalised plate')
    if min(form['chord'], form['flapChord'], form['rearChord'], form['rearRise']) <= 0:
        raise ValueError(f'{key}: no wing extent')
    if type(form['rearAux']) is not int or form['rearAux'] < 0 or 'rearSweep' not in form:
        raise ValueError(f'{key}: incomplete rear wing')
    if form['wingMount'] not in {'plates', 'single', 'twin'}:
        raise ValueError(f'{key}: unknown rear wing mount')


def check_body(key, form):
    """Check the input of forebody.fair and cowling.sections without Blender.

    Front section dimensions are in millimetres, relative to the reference
    plane. In contrast, the cover loft uses metres and ground heights. Only
    compare like datums here. The mesh checks include the final ride height.
    """
    aft, root = form['chassisLoft'], form['noseRoot']
    nose, cover = form['noseTrace'], form['cowlTrace']

    def require_rows(rows, size, label):
        if any(len(row) != size or not all(map(isfinite, row)) for row in rows):
            raise ValueError(f'{key}: malformed {label} section')

    require_rows(aft + nose, 5, 'forebody')
    require_rows([root], 4, 'nose root')
    require_rows(cover, 7, 'engine cover')
    if (len(aft) < 2 or not 0 < aft[0][0] or aft[-1][0] != 1
            or any(b[0] <= a[0] for a, b in zip(aft, aft[1:]))):
        raise ValueError(f'{key}: cockpit stations must increase to the front axle')
    # Distances in this group count BACK from the tip towards the axle.
    if (len(nose) < 2 or nose[-1][0] != 0
            or any(b[0] >= a[0] for a, b in zip(nose, nose[1:]))):
        raise ValueError(f'{key}: nose stations must decrease to the tip')
    if not 0 < form['scuttleWidth'] <= 800:
        raise ValueError(f'{key}: invalid scuttle width')
    for _, width, low, high, power in aft + [(0, *root)] + nose:
        if not (2 <= width <= 800 and 0 <= low < high - 1 and .14 < power < 1.6):
            raise ValueError(f'{key}: invalid forebody section')
    # Secondary controls (including the pylon and livery guides) use
    # half-widths in metres and the point 50 mm behind the very tip.
    axle, cap = aft[-1], next((s for s in nose if s[0] == 50), None)
    if cap is None:
        raise ValueError(f'{key}: missing 50 mm nose guide')
    guides = (
        (form['noseBeam'], axle[1] / 2000),
        (form['noseBase'] - form['noseBulk'], (axle[3] - axle[2]) / 1000),
        (form['tipWidth'], cap[1] / 2000),
        (form['tipDepth'], (cap[3] - cap[2]) / 2000),
        (form['tip'] - form['noseBase'], (cap[2] + cap[3] - 2 * axle[3]) / 2000),
    )
    if any(not isfinite(actual) or abs(actual - expected) > .000501 for actual, expected in guides):
        raise ValueError(f'{key}: forebody controls disagree with their sections')
    if (len(cover) < 2 or not cover[0][0] < 0 < cover[-1][0]
            or any(b[0] <= a[0] for a, b in zip(cover, cover[1:]))):
        raise ValueError(f'{key}: cover stations must increase across the rear axle')
    for _, low, high, base, mid, neck, weight in cover:
        # The exposed Dallara deck flares a little just below the roll hoop.
        if not (0 <= low < high <= 1.5 and 0 < max(neck, mid) <= base <= .5
                and min(neck, mid) > 0 and 0 <= weight <= 1):
            raise ValueError(f'{key}: invalid engine cover section')
    if key.startswith('1995-'):
        # The last row is the inlet sill at backY + 12 mm. Exclude its
        # three closing sections. A shortfall at the FIA apex gets lifted
        # by the envelope, leaving a sharp dip just ahead of it unless the
        # authored skin already reaches the shoulder. The 4 mm difference
        # is the clearance used by this loft, not a separate regulation.
        crest = cover[:-3]
        apex = cover[-1][0] - .012 + .024 + form.get('intakeLead', 0.) - .250
        if not any(abs(t[0] - apex) < .0005 and t[2] >= form['hoop'] - .004001 for t in crest):
            raise ValueError(f'{key}: missing crest at the 1995 side-profile vertex')
        if any(b[2] < a[2] for a, b in zip(crest, crest[1:])):
            raise ValueError(f'{key}: engine cover dips before the inlet')


def audit(folder):
    root = folder.parent.parent
    catalog = json.loads((root / 'catalog.json').read_text('utf-8-sig'))
    profiles = json.loads((folder / 'profiles.json').read_text('utf-8-sig'))
    counts = Counter()
    seen = set()
    for year in range(1988, 1996):
        expected = Counter(c['id'] for c in catalog if c['year'] == year and not c['existing'])
        dispatch = handlers(root / 'paint' / 'classic' / f'y{year}.py')
        forms = json.loads((root / 'forms' / f'{year}.json').read_text('utf-8-sig'))
        extra = folder.parent / 'aero' / 'dimensions' / f'{year}.json'
        aero = json.loads(extra.read_text('utf-8-sig')) if extra.is_file() else {}
        group = json.loads((folder / f'{year}.json').read_text('utf-8-sig'))
        entries = json.loads((folder / 'dimensions' / f'{year}.json').read_text('utf-8-sig'))
        if any(Counter(data.keys()) != expected for data in (forms, group, entries)) or dispatch != expected:
            raise ValueError(f'{year}: chassis mismatch between catalogue, shapes, liveries and dimensions')
        for key, row in entries.items():
            if key in seen or int(key[:4]) != year:
                raise ValueError(key)
            seen.add(key)
            check_wings(key, forms[key])
            check_body(key, forms[key])
            if not group[key].get('sources'):
                raise ValueError(f'{key}: missing reference notes')
            derived = row.get('derived', {})
            values = row['spec'] | row['photo'] | derived
            if len(values) != len(row['spec']) + len(row['photo']) + len(derived):
                raise ValueError(f'{key}: repeated dimension')
            for field, interval in derived.items():
                terms = row.get('derivation', {}).get(field)
                if (not terms or abs(sum(mm for mm, _ in terms) - interval[0]) > .001
                        or any(not 0 <= source < len(row['sources']) for _, source in terms)):
                    raise ValueError(f'{key}: invalid derivation for {field}')
            if ('side' in row.get('traces', {})) != (key in profiles):
                raise ValueError(f'{key}: side reference and profile notes differ')
            if key in profiles:
                guide = profiles[key]
                if min(guide['driverY'], guide['axleZ']) <= 0 or len(guide.get('coverZ', [])) not in (0, 6):
                    raise ValueError(f'{key}: malformed body stations')
            missing = {'wheelbase', 'trackFront', 'trackRear', 'wingF', 'wingR', 'topR'} - values.keys()
            missing.difference_update(aero.get(key, {}).get('photo', {}))
            if key in UNCONFIRMED:
                if values or aero.get(key, {}).get('photo'):
                    raise ValueError(f'{key}: study assigned real-world measurements')
            elif missing:
                raise ValueError(f'{key}: missing {sorted(missing)}')
            if any(not s.startswith(('https://', 'http://')) for s in row['sources']):
                raise ValueError(f'{key}: invalid source URL')
            for view in row.get('traces', {}).values():
                if not view['src'].startswith(('https://', 'http://')):
                    raise ValueError(f'{key}: missing image source')
                if not 0 <= view['source'] < len(row['sources']):
                    raise ValueError(f'{key}: missing reference')
                if min(*view['frame'], view['grid'][0]) <= 0:
                    raise ValueError(f'{key}: invalid scale')
                if 'tracks' in view and 'trackRear' in row['traces']:
                    if view['tracks'] != [values[f][0] for f in ('trackFront', 'trackRear')]:
                        raise ValueError(f'{key}: projection uses stale axle calibration')
            if projections(row) != row['photo']:
                raise ValueError(f'{key}: measured points and published estimates differ')
            for category in ('spec', 'photo', 'derived', 'nominal'):
                has_margin = category in ('photo', 'derived')
                for field, data in row.get(category, {}).items():
                    if len(data) != (3 if has_margin else 2) or data[0] <= 0 or (has_margin and data[1] <= 0):
                        raise ValueError(f'{key}: bad {category} format for {field}')
                    if not 0 <= data[-1] < len(row['sources']):
                        raise ValueError(f'{key}: bad source for {field}')
                if row.get(category):
                    counts[category] += 1
            counts.update(row.get('traces', {}).keys())
    if not profiles.keys() <= seen:
        raise ValueError('unknown chassis in profile notes')
    return len(seen), counts


def report(folder, key):
    """Resolve the selected picture, survey points and independent sources offline."""
    name = f'{key[:4]}.json'
    row = json.loads((folder / 'dimensions' / name).read_text('utf-8-sig')).get(key)
    if row is None:
        return None
    catalog = json.loads((folder.parent.parent / 'catalog.json').read_text('utf-8-sig'))
    car = next(c for c in catalog if c['id'] == key)
    art = json.loads((folder / name).read_text('utf-8-sig'))[key]
    guide = json.loads((folder / 'profiles.json').read_text('utf-8-sig')).get(key)
    form = json.loads((folder.parent.parent / 'forms' / name).read_text('utf-8-sig'))[key]
    extra = folder.parent / 'aero' / 'dimensions' / name
    aero = json.loads(extra.read_text('utf-8-sig')).get(key) if extra.is_file() else None
    return {
        'id': key, 'study': not car['entered'], 'unconfirmed': key in UNCONFIRMED, 'notes': art['notes'],
        'references': art['sources'], 'dimensions': row, 'aero': aero,
        'profileGuidesMm': guide, 'reconstructedMm': projections(row),
        'forebodyMm': {field: form[field] for field in ('scuttleWidth', 'chassisLoft', 'noseRoot', 'noseTrace')},
        'engineCoverM': form['cowlTrace'],
    }


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model', nargs='?', help='Optional catalogue ID, e.g. 1990-benetton-b189b')
    args = parser.parse_args()
    folder = Path(__file__).resolve().parent
    result = audit(folder)
    if args.model is None:
        print(result)
    elif not args.model[:4].isdigit() or not 1988 <= int(args.model[:4]) <= 1995:
        parser.error('expected a 1988–95 chassis ID')
    else:
        model = report(folder, args.model)
        if model is None:
            parser.error('unknown model')
        print(json.dumps(model, indent=2))
