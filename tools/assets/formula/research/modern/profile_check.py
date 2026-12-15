"""RF-3D-01/02/04/05/06, RNF-02/03/04, SRS §7.2. Modern profile audit.

Sample the actual loft in all three resolutions without exporting or rendering.
The A and C stations are reconstruction datums, never claimed as chassis drawings.
Use period articles listed in hybrid() for 2011 and 2015–21. Compare later cars
to selected side and plan projections from FIA Appendix 1 (2022–25 §§9,10,11)
and Appendix C2 (2026 §§12,13,34 row 7). Ducts, impact tests and
non-visible internals are outside this visual review. See envelopes.json.
"""
import argparse
import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(HERE), str(HERE.parent / '.cache/atlas-libs')]
from design import Design, INDEX, load, research
from forebody import angle_table, close_tip, crown, fair


def arc(start, y, slope, end, stop):
    """Circle through both stations tangent to the profile at the first one."""
    dx, dz = end-start, stop-y
    h = (dx*dx+dz*dz)/(2*(slope*dx-dz))
    mid, centre = start+slope*h, y-h
    squared = h*h*(1+slope*slope)
    return lambda x: centre+math.copysign(math.sqrt(squared-(x-mid)**2), h)


def box(year, a, c):
    """Forward from the front axle, Z from reference, widths across both sides."""
    b = 875-c
    if c+a < 1830 or not (0 <= a <= 100 if year <= 2025 else a <= 150 and c+a <= 2030):
        raise ValueError(f'Check A datum {a} and C datum {c}')
    if year <= 2025:
        centre = b+100
        r = ((a-centre)**2 + 92**2)/184
        arch = arc(a, 553, -(a-centre)/(r-92), 1300, 235)
        offset = math.sqrt(6000**2/((a-b)**2+25**2)-.25)
        low_x, low_z = (a+b)/2+25*offset, 207.5-(a-b)*offset
        keel = arc(a, 220, -(a-low_x)/(220-low_z), 1100, 110)

    def cut(x):
        if year <= 2025:
            top = 645 if x <= centre else (645-r+math.sqrt(r*r-(x-centre)**2)
                                            if x <= a else arch(x))
            bottom = (0 if x < b else low_z+math.sqrt(6000**2-(x-low_x)**2)
                      if x <= a else keel(x) if x <= 1100 else 110)
            outer = (530+270*(b+140-x)/615 if x < b+140 else
                     410+120*(a-x)/(a-b-140) if x < a else 410-80*(x-a)/(1350-a))
            inner = (490 if x < b else 380+110*(a-500-x)/(a-500-b)
                     if x <= a-500 else 300+.16*(a-x) if x <= a
                     else 300-100*(x-a)/(1125-a) if x <= 1125 else max(0, 8*(1150-x)))
            depth = 305+110*(a-x)/(a-b) if b <= x <= a else 0
        else:
            top = min(645, math.sqrt(5500**2-(x+c-1000)**2)-4853)
            bottom = (75 if x < b else 195+30*(x-b)/955 if x <= 1830-c
                      else max(125, 225-100*(x+c-1830)/(c-830)))
            outer = (530+270*(b+140-x)/615 if x < b+140 else
                     400+130*(1830-c-x)/815 if x <= 1830-c
                     else 400-100*(x+c-1830)/(c-530))
            inner = (490 if x < b else 380+110*(1330-c-x)/455 if x <= 1330-c
                     else 268+.16*(2030-c-x) if x <= 2030-c
                     else 268-68*(x+c-2030)/(c-855) if x <= 1175 else max(0, 8*(1200-x)))
            depth = 300+115*(2030-c-x)/1155 if b <= x <= a else 0
        return bottom, top, inner, outer, depth
    return cut


def hybrid(year, a, c, tip):
    """Selected external bounds. The panel over the cell can sit above its structural skin.

    FIA 2011 arts. 3.11.1–2 and 15.4.3–4. 2015 arts. 3.7.9 and 3.11.1–2.
    2017, 2019, 2021 arts. 3.4.2–4. The minimum section between A and B is
    evaluated separately in cell_gap() under the structural height limit.
    """
    b = 875-c
    if c+a < 1799.99 or a >= 150:
        raise ValueError(f'Check A datum {a} and C datum {c}')
    slope = math.tan(math.radians(4.5))
    aft = b if year <= 2016 else -430
    fwd = 750 if year <= 2016 else 875

    def cut(x):
        top = 625 if x < a else max(220, 550-330*(x-a)/(tip-50-a))
        bottom = 100+35*(x+425)/875 if -425 <= x <= 450 else 0
        if year == 2011:
            top = 500 if abs(tip-50-x) < .001 else 625
            bottom = 100+100*(x+325)/775 if -325 <= x <= 450 else 0
        outer = max(330, 480-2*slope*(x-aft)) if aft <= x <= fwd else 900
        inner = min(450, 300+150*(a-x)/(a-b)) if x <= a else 0
        depth = min(400, 275+125*(a-x)/(a-b)) if x <= a else 0
        return bottom, top, inner, outer, depth
    return cut


def stations(d, tip):
    mm = 1000
    start = d.dashY-.023
    s = d.form
    sill = d.floorZ+s['scuttleBottom']/mm if 'scuttleBottom' in s else .099
    knots = [(start, s['scuttleWidth']*.0005,
              sill, d.coaming, .51)]

    def section(x, w, low, high, k):
        return x, w*.0005, d.floorZ+low/mm, d.floorZ+high/mm, k

    for delta, *shape in s.get('stepTrace', []):
        knots.append(section(d.wb+delta/mm, *shape))
    knots.append(section(d.wb+.150, *s['noseRoot']))
    for delta, *shape in s['noseTrace']:
        knots.append(section(tip-delta/mm, *shape))
    if d.year>=2022:
        from foreflow import close
        d.tip=(tip,d.form['tip'],d.form['tipWidth'],d.form['tipDepth'])
        return close(d, fair(d, knots, start, d.wb, tip))
    return close_tip(d, fair(d, knots, start, d.wb, tip))


def shoulder_edges(d, rows):
    """Transverse polygon on the same roof/side/underbody angles as shell.py."""
    counts = d.level(18, 10, 6)
    top, side, bottom = angle_table(counts, math.pi*.238, d.feature('nostril-nose'))
    angles = top+side[1:]+bottom[1:]
    middle = min(range(len(angles)), key=lambda i: abs(angles[i]-math.pi/2))
    bounds = []
    for row in rows:
        if d.year>=2022:
            from foreflow import station
            half = [station(d,row,a) for a in angles]
        else:
            half = [crown(row, a) for a in angles]
        roof = [(abs(x)*1000, (row[3]-z)*1000) for x, _, z in half[:middle+1]]
        floor = [(abs(x)*1000, (z-row[2])*1000) for x, _, z in half[:middle-1:-1]]
        bounds.append((roof, floor))
    return bounds


def arc_loss(a, b, u, width, radius=None, *, corner=50):
    """Outermost intrusion of a polygon into a flat or arched face and corner.

    Work normal to a single station. A straight side of the polygon is
    closest to penetrating the arc at an endpoint or a parallel tangent.
    """
    half = .5*width
    offset = half-corner
    if radius is None:
        arcs = ((offset, half, offset, corner, corner),)
    else:
        contact = radius*offset/(radius-corner)
        elevation = radius-math.sqrt((radius-corner)**2-offset**2)
        arcs = ((0., contact, 0., radius, radius), (contact, half, offset, elevation, corner))
    x0 = z0 = worst = 0.
    for i in range(1, len(a)):
        x, z = a[i]
        x1 = x+(b[i][0]-x)*u
        z1 = z+(b[i][1]-z)*u
        if x1 <= x0:
            raise ValueError('Transverse edge folded')
        slope = (z1-z0)/(x1-x0)
        if radius is None and x0 <= offset:
            worst = max(worst, z0+slope*(min(offset, x1)-x0))
        tangent = slope/math.hypot(1, slope)
        for low, high, cx, cz, r in arcs:
            left, right = max(low, x0), min(high, x1)
            if right < left:
                continue
            at = min(right, max(left, cx+r*tangent))
            rise = cz-math.sqrt(max(0., r*r-(at-cx)**2))
            worst = max(worst, z0+slope*(at-x0)-rise)
        if x1 >= half:
            break
        x0, z0 = x1, z1
    return worst


def cell_gap(d, edge0, edge1, u, x, datum, c, width, depth, lo, hi):
    """Estimate the vertical room for the minimum cell profile in one YZ section.

    FIA 2011/2015–17 art. 15.4.4 and 2018–21 art. 15.4.3. The structural
    envelope excludes the upper fairing permitted from 2015. The outer
    rectangle at 2011–17 uses the full allowance for rounding the corners.
    For RV-CH-FRONT-MIN use Appendix 1 §10 in 2022–25 and Appendix C2 §13
    in 2026. Independent sections approximate the longitudinal 3D radius.
    This tests the space for each section, not the actual survival cell.
    """
    if d.year < 2022:
        corner = 25+25*(datum-x)/(datum+c-875)
        limit = 625 if d.year == 2011 else min(625, 525+100*(datum-x)/375)
        upper = arc_loss(edge0[0], edge1[0], u, width, corner=corner)
        lower = arc_loss(edge0[1], edge1[1], u, width, corner=corner)
        if d.feature('nose-ridges'):
            # Reserve the maximum possible inward displacement of the
            # channels over the entire width (shell.py, nose_shell).
            upper += d.form.get('ridgeHeight', .039)*.197*1000
        return min(limit, hi-upper)-lo-lower-depth
    if d.year < 2026:
        radius = 575+1925*(datum-x)/(datum+c-875)
    else:
        radius = 400+2100*(2030-c-x)/1155
    upper = arc_loss(edge0[0], edge1[0], u, width, radius)
    lower = arc_loss(edge0[1], edge1[1], u, width, 2500)
    return hi-lo-depth-upper-lower


def extrema(d, rows, datum, *, mesh=False):
    """Check all mesh knots and panel edges including each regulatory break."""
    c = round((d.wb-d.backY)*1000, 3)
    tip = round((d.guide['noseKnots'][-1][0]-d.wb)*1000, 3)
    section = hybrid(d.year, datum, c, tip) if d.year < 2022 else box(d.year, datum, c)
    span = {}
    points = [875-c, datum]
    if d.year < 2022:
        points.extend([-430, -325 if d.year == 2011 else -425, datum-375, 450,
                       750 if d.year <= 2016 else 875, tip-150, tip-50])
    else:
        points.extend([1015-c, datum-500, 1125, 1150] if d.year <= 2025
                      else [1015-c, 1330-c, 1830-c, 2030-c, 1175, 1200])
    shoulders = shoulder_edges(d, rows)
    for i, (q, r) in enumerate(zip(rows, rows[1:])):
        x0, x1 = [(s[0]-d.wb)*1000 for s in (q, r)]
        steps = max(1, math.ceil((x1-x0)/4))
        samples = [x0+(x1-x0)*j/steps for j in range(steps+1)]
        samples.extend(p for p in points if x0 < p < x1)
        for x in samples:
            u = (x-x0)/(x1-x0)
            _, w, lo, hi, _ = [m+(n-m)*u for m, n in zip(q, r)]
            w, lo, hi = 2000*w, (lo-d.floorZ)*1000, (hi-d.floorZ)*1000
            bottom, top, inner, outer, depth = section(x)
            margins = [('bottom', lo-bottom), ('top', top-hi), ('width', w-inner),
                       ('outside', outer-w), ('depth', hi-lo-depth)]
            if 875-c <= x <= datum:
                free = cell_gap(d, shoulders[i], shoulders[i+1], u, x, datum, c, inner, depth, lo, hi)
                margins.append(('corners', free))
            for tag, gap in margins:
                if gap < span.get(tag, (999,))[0]:
                    span[tag] = (round(gap, 3), round(x, 2))
    if mesh and (d.feature('nose-ridges') or 'thumbShoulder' in d.form):
        # A ridge or the cheek beside a narrow tab can sit higher than
        # the longitudinal centreline. Use the actual nose-shell vertices
        # at the sampled rings. Exclude intermediate fasteners and details.
        ys = {p[0] for p in rows}
        part = next(iter(d.parts.values()))
        elevations = [((y-d.wb)*1000, (z-d.floorZ)*1000) for _, y, z in part.pts
                      if y in ys and (y-d.wb > .150 or d.feature('nose-ridges'))]
        gap, x = min((section(x)[1]-z, x) for x, z in elevations)
        span['cheek'] = (round(gap, 3), round(x, 2))
    minimum = (850 if d.year <= 2016 else 1050 if d.year <= 2018 else
               1075 if d.year <= 2021 else 1150 if d.year <= 2025 else 1200)
    if d.year != 2011:
        span['length'] = (round(tip-minimum, 3), None)
    return span


def controls(d, guide):
    """Treat the photographic anchors as provenance, not another length estimate."""
    f = d.form
    photos = guide.get('photos', ())
    hashes = [s['sha256'] for s in d.art['sources'] if 'sha256' in s]
    if (len(set(photos)) < 2 or any(len(p) < 12 or not any(h.startswith(p) for h in hashes)
                                    for p in photos)):
        raise ValueError('Missing or unrelated photographic guide')
    if not guide.get('note') or not guide.get('comparison', '').startswith('https://'):
        raise ValueError('Missing comparison or interpretation')
    if not math.isfinite(guide['xaAheadMm']):
        raise ValueError('Missing A datum')
    if len(f['noseRoot']) != 4 or not all(map(math.isfinite, f['noseRoot'])):
        raise ValueError('Invalid root section')
    sizes = {'noseTrace': 5, 'chassisLoft': 5, 'stepTrace': 5,
             'cowlTrace': 7, 'finTrace': 3, 'plenumTrace': 5}
    for section, width in sizes.items():
        rows = f.get(section, [])
        if not rows:
            if section == 'stepTrace' and d.nose != 'stepped':
                continue
            if section == 'plenumTrace' and d.year < 2022 and not d.feature('intake-blister'):
                continue
            raise ValueError('Missing '+section)
        if any(len(p) != width or not all(map(math.isfinite, p)) for p in rows):
            raise ValueError(section+' contains invalid coordinates')
        if section == 'finTrace':
            if any(p[:2] == q[:2] for p, q in zip(rows, rows[1:])):
                raise ValueError('Duplicate fin station')
            if any(not 0 <= weight <= 1 for _, _, weight in rows):
                raise ValueError('Invalid fin adjustment')
            continue
        sign = -1 if section == 'noseTrace' else 1
        gaps = [sign*(q[0]-p[0]) for p, q in zip(rows, rows[1:])]
        if not gaps or min(gaps) <= 0:
            raise ValueError(section+' axis reverses or has too few stations')
        if section == 'stepTrace':
            if 'roundNose' in f:
                # shell.nose_shell applies this legacy exponent before
                # replacing the forebody with the individual stations.
                raise ValueError('roundNose would override the individual step sections')
            if rows[0][0] < 1 or rows[-1][0] > 140 or min(gaps) < 1:
                raise ValueError('Invalid step between the axle and the nose root')
        elif section == 'noseTrace':
            if rows[-1][0] != 0 or not {50, 150}.issubset({p[0] for p in rows}):
                raise ValueError('Missing cap, 50 or 150 mm section')
        elif section == 'cowlTrace':
            for _, low, high, base, belly, ridge, weight in rows:
                if low >= high or min(base, belly, ridge) <= 0 or not 0 <= weight <= 1:
                    raise ValueError('Invalid cowl section')
        elif section == 'plenumTrace' and any(min(p[1:]) <= 0 for p in rows):
            raise ValueError('Invalid plenum relief')


def measure(d, guide, mesh):
    controls(d, guide)
    a = guide['xaAheadMm']
    if mesh:
        from shell import nose_shell
        d.fit()
        skin = d.guide['coverSkin']
        if len(skin) < 2 or any(row[0][1] >= nxt[0][1] for row, nxt in zip(skin, skin[1:])):
            raise ValueError('Fitted cover stations reverse or are missing')
        if any(not all(map(math.isfinite, point)) for row in skin for point in row):
            raise ValueError('Nonfinite cover skin')
    else:
        tip = d.noseY-d.form['tipSetback']
    if d.year == 2011:
        w, lo, hi, k = next(q[1:] for q in d.form['noseTrace'] if q[0] == 50)
        area = w*(hi-lo)*math.gamma(1+.5*k)**2/math.gamma(1+k)
        if area < 9000:
            raise ValueError(f'50 mm section too small ({area:.1f} mm²)')
    worst = {}
    for lod in range(3):
        d.lod = lod
        if mesh:
            d.guide, d.parts = {}, {}
            nose_shell(d)
            ring = d.guide['nose']
        else:
            ring = stations(d, tip)
        for k, (gap, position) in extrema(d, ring, a, mesh=mesh).items():
            if k not in worst or gap < worst[k][0]:
                worst[k] = (gap, position, lod)
    return worst


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('selection', nargs='*', help='Year or full new chassis ID')
    parser.add_argument('--strict', action='store_true', help='Exit nonzero on any failed profile')
    parser.add_argument('--mesh', action='store_true', help='Fit complete chassis in Blender first')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:])
    factory = Design
    if args.mesh:
        from build import Car
        factory = Car
    selection = set(args.selection)
    missing = set(selection)
    count = bad = 0
    for sheet in sorted((HERE/'research/modern/dimensions').glob('20??.json')):
        for key, row in load(sheet).items():
            labels = {sheet.stem, key}
            if selection and not selection & labels:
                continue
            missing -= labels
            car = INDEX[key]
            if car['existing'] or car['year'] != int(sheet.stem):
                raise ValueError('Incorrect modern allocation '+key)
            count += 1
            d = factory(car, research(car))
            try:
                margins = measure(d, row['loftGuide'], args.mesh)
                errors = {k: v for k, v in margins.items() if v[0] < -.01}
                if errors or not args.strict:
                    print(key, errors or margins, flush=True)
                bad += bool(errors)
            except (KeyError, ValueError) as err:
                print(key, err, flush=True)
                bad += 1
            finally:
                if args.mesh and hasattr(d, 'finish'):
                    d.finish.mapping_for.cache_clear()
    print(f'{count} profiles, {count*3} LOD checks, {bad} to inspect', flush=True)
    if missing or not count:
        parser.error('No matching modern chassis for '+', '.join(sorted(missing)))
    if bad and args.strict:
        raise ValueError('Check the selected profiles')


if __name__ == '__main__':
    main()
