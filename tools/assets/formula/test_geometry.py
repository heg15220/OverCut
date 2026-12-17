"""RF-3D-01/02/04/05/06 and RNF-02/03/04, SRS §7.2–7.3, ADR-001.

Checks that run with Blender's Python *without* starting Blender or reading
large assets. The three actual meshes and four deliveries are measured by
probe.py, pack.mjs and fleet_check.py after export.
"""
from collections import Counter
import json
from types import SimpleNamespace
import unittest

from cowling import Envelope, interpolate
from design import Design, HERE, INDEX, load, research
from fleet_check import check_cover, inspect_delivery, rules
from forebody import fair
from forms import files
from metrology import ENVELOPES, dimensions
from publish import SECONDARY, primaries
from series import selection


def car(key):
    return Design(INDEX[key], research(INDEX[key]))


class Collection(unittest.TestCase):
    def test_mp422_open_wing(self):
        key = '2007-mclaren-mp4-22'
        d = car(key)
        self.assertNotIn('bridge-wing', d.art['special'])
        self.assertNotIn('bridgeStations', d.form)
        spec = load(HERE / 'research' / 'wing98' / '2007.json')[key]
        self.assertNotIn('bridge', spec)
        self.assertTrue(spec['arch'])  # The two curved nose stays remain.
        self.assertEqual(len(spec['split']), 1)
        self.assertEqual(len(spec['slots']), 2)

    def test_inventory(self):
        new = set(selection(['all']))
        original = {key for key, row in INDEX.items() if row['existing']}
        entries = {key for key, row in INDEX.items() if row['entered']}
        self.assertEqual(len(entries), 863)
        self.assertEqual(len(original), 155)
        self.assertEqual(len(new & entries), 708)
        self.assertEqual({k for k in new if INDEX[k].get('replacement')},
                         {'1993-mclaren-mp4-8', '2019-ferrari-sf90'})
        self.assertEqual(new - entries, set(SECONDARY))
        self.assertFalse(original & new)
        early = set(selection(list(map(str, range(1976, 1988)))))
        self.assertEqual(new - early, set(files()))
        self.assertEqual({INDEX[k]['year'] for k in entries}, set(range(1976, 2027)))
        active = primaries()
        pair = lambda k: (INDEX[k]['year'], INDEX[k]['teamRef'])
        self.assertTrue(active <= entries)
        self.assertEqual(Counter(map(pair, active)), Counter(set(map(pair, entries))))

    def test_heritage_panels_and_tandem(self):
        from heritage import PANEL

        early = selection(list(map(str, range(1976, 1988))))
        self.assertEqual(Counter(INDEX[k]['year'] for k in early), {
            1976: 29, 1977: 32, 1978: 37, 1979: 39, 1980: 24, 1981: 27,
            1982: 32, 1983: 26, 1984: 22, 1985: 22, 1986: 18, 1987: 20,
        })
        self.assertEqual(set(PANEL), {INDEX[k]['chassisId'] for k in early if INDEX[k]['year'] in (1976, 1986)})
        for key in early:
            with self.subTest(key=key):
                d = car(key)
                self.assertTrue(d.art['sources'])
                self.assertEqual(len(d.wheels), 6 if key in ('1976-tyrrell-p34', '1977-tyrrell-p34') else 4)
                self.assertLess(d.form['headY'], d.wb)
                self.assertGreater(d.rimZ - .041, .520, 'seat stations must be strictly ascending')
                for (x, y, z), w, r in d.wheels.values():
                    self.assertAlmostEqual(z, r)
                    self.assertGreater(w, 0)
                    self.assertLessEqual(y, d.wb)
        for key in ('1976-tyrrell-p34', '1977-tyrrell-p34'):
            tandem = car(key)
            for side in 'lr':
                front, middle, rear = [tandem.wheels['wheel_' + axle + side] for axle in 'fmr']
                self.assertAlmostEqual(front[0][1] - middle[0][1], .460)
                self.assertEqual(front[1:], middle[1:])
                self.assertLess(front[2], rear[2])

    def test_studio_pilots_for_2015_and_2017(self):
        entries = load(HERE/'research'/'modern'/'qa-pilots.json')
        self.assertEqual(set(entries), set(selection(['2015', '2017'])))
        for key, entry in entries.items():
            with self.subTest(key=key):
                row = INDEX[key]
                self.assertEqual(entry['teamId'], row['teamRef'])
                self.assertEqual(entry['carNumber'], str(research(row)['number']))
                self.assertIn(entry['carNumber'], row['numbers'])
                self.assertTrue(entry['driverId'])

    def test_stations_and_distinct_profiles(self):
        shapes = files()
        for field in ('noseTrace', 'noseRoot', 'chassisLoft', 'cowlTrace'):
            self.assertEqual(len({json.dumps(f[field]) for f in shapes.values()}), len(shapes), field)
        for key, form in shapes.items():
            with self.subTest(key=key):
                loft = form['chassisLoft']
                self.assertEqual(loft[-1][0], 1)
                self.assertGreater(loft[0][0], 0)
                nose = form['noseTrace']
                self.assertTrue({0, 50, 150} <= {p[0] for p in nose})
                self.assertEqual(nose[-1][0], 0)
                for seq in (loft, nose[::-1], form['cowlTrace']):
                    self.assertTrue(all(b[0] > a[0] for a, b in zip(seq, seq[1:])))
                for _, w, z0, z1, power in loft + nose:
                    self.assertTrue(w > 0 and z1 > z0 and 0.14 < power < 1.6)
                for _, base, crest, half, *_ in form['cowlTrace']:
                    self.assertGreater(crest, base)
                    self.assertGreater(half, 0)

    def test_one_construction_rule_per_year(self):
        for year in range(1976, 2027):
            for table, columns in [('rows', 'columns'), ('wheels', 'wheelColumns')]:
                rows = [r for r in ENVELOPES[table] if r[0] <= year <= r[1]]
                self.assertEqual(len(rows), 1, (table, year))
                self.assertEqual(len(rows[0]), len(ENVELOPES[columns]))
        for year, width in [(1992, 2150), (1993, 2000), (1998, 1800),
                            (2017, 2000), (2025, 2000), (2026, 1900)]:
            self.assertEqual(rules(year)['width'], width)
        self.assertEqual(ENVELOPES['maxWheelbase'], {
            '2022': 3600, '2023': 3600, '2024': 3600, '2025': 3600, '2026': 3400,
        })

    def test_chassis_specific_evidence(self):
        # The F3000 adaptation in Brazil had a different engine to the F188.
        self.assertIn('DFV 3.0', car('1988-dallara-3087').engine)
        self.assertIn('DFZ 3.5', car('1988-dallara-f188').engine)
        self.assertAlmostEqual(car('1990-benetton-b189b').wb, 2.690)
        self.assertAlmostEqual(car('1995-ferrari-412t2').floorZ, .030)
        for key, length in [('2002-arrows-a23', 4.520), ('2005-ferrari-f2004m', 4.545)]:
            model = car(key)
            self.assertEqual(model.evidence_type['length'], 'spec')
            self.assertAlmostEqual(model.measurements['length'], length)
            self.assertAlmostEqual(model.noseY - model.tailY, length, places=4)

    def test_mercedes_carryover_does_not_duplicate_bodywork(self):
        from research.modern.profile_check import measure
        from design import HERE, load

        # Mark Hughes' comparison of the two cars documents common hard
        # points. The actual value is still an estimate from photographs.
        a, b = map(car, ('2024-mercedes-f1-w15', '2025-mercedes-f1-w16'))
        self.assertEqual((a.wb, a.dashY, a.headY), (b.wb, b.dashY, b.headY))
        for field in ('noseTrace', 'chassisLoft', 'cowlTrace'):
            self.assertNotEqual(a.form[field], b.form[field])
        for d in (a, b):
            entry = load(HERE / f'research/modern/dimensions/{d.year}.json')[d.id]
            value, error, _ = entry['photo']['wheelbase']
            self.assertLessEqual(abs(value - 1000 * d.wb), error)
            self.assertEqual(d.evidence_type['wheelbase'], 'derived')
            self.assertGreater(d.tolerance['wheelbase'], 0)
            # Repositioning the cockpit changes the stations on the front tub.
            gaps = measure(d, entry['loftGuide'], mesh=False)
            self.assertGreaterEqual(gaps['corners'][0], 0, (d.id, gaps))

    def test_wing_allowance_preserves_original_reading(self):
        from design import group
        from metrology import evidence

        for key, wing, limit in [('2001-sauber-c20', 'wingF', 1400),
                                 ('2020-haas-vf-20', 'wingR', 1050)]:
            d = car(key)
            source = evidence(key, group(d.year), d.year)
            raw, error, _ = source['photo'][wing]
            target = 1000 * d.measurements[wing]
            self.assertEqual(d.evidence_type[wing], 'derived')
            self.assertGreater(raw, limit)
            self.assertAlmostEqual(target, limit - 1)
            self.assertLessEqual(abs(raw - target), error)

    def test_insert_keeps_cars_sharing_steering_and_wheels_independent(self):
        from design import DATA, load
        from publish import amend, signature

        installed = load(DATA/'formula-assets.json')
        key = '2019-mercedes-f1-w10'
        self.assertEqual(installed, amend(installed, installed))
        new_seat = {**installed['controls'][installed['cars'][key]['controls']], 'fixed': 'test'}
        old_tyres = installed['profiles'][installed['cars'][key]['tyres']]
        row = dict(installed['cars'][key], controls=0, tyres=0)
        update = dict(installed, controls=[new_seat], profiles=[old_tyres], cars={key: row})
        update['hash'] = signature(update)
        merged = amend(installed, update)
        self.assertEqual(merged['controls'][merged['cars'][key]['controls']], new_seat)
        for k, item in installed['cars'].items():
            for kind, field in (('controls', 'controls'), ('profiles', 'tyres')):
                if k == key and kind == 'controls':
                    continue
                self.assertEqual(merged[kind][merged['cars'][k][field]], installed[kind][item[field]])
        update['hash'] = 'mismatched'
        with self.assertRaisesRegex(ValueError, 'checksum'):
            amend(installed, update)

    def test_individual_halo_geometry_and_seat(self):
        from halo import fit, profile, profiles

        keys = selection([str(n) for n in range(2018, 2027)])
        self.assertEqual(len(keys), 62)
        self.assertIn('2019-ferrari-sf90', keys)
        self.assertEqual(set(keys), {k for n in range(2018, 2027) for k in profiles(n)})
        signatures = set()
        for key in keys:
            with self.subTest(key=key):
                d = car(key)
                mount = profile(key)
                self.assertTrue(mount['detail'])
                self.assertGreaterEqual(len(set(mount['views'])), 2)
                for i in mount['views']:
                    self.assertTrue(d.art['sources'][i]['sha256'])
                signatures.add(tuple(mount['plan'] + mount['section'] + mount['post']))
                fixed = d.dashY, d.headY, d.steerY
                fit(d)
                seat = d.cockpit.copy()
                fit(d)
                self.assertEqual(fixed, (d.dashY, d.headY, d.steerY))
                self.assertEqual(d.cockpit, seat)
                head, eye = seat['headM'], seat['eyeM']
                self.assertGreater(d.rimZ - head[1], .035)
                self.assertLess(d.rimZ - head[1], .10)
                self.assertLess(head[1] + .1496, seat['armM'])
                self.assertAlmostEqual(eye[1] - head[1], .014, places=5)
                self.assertAlmostEqual(head[2] - eye[2], .080, places=5)
                self.assertGreaterEqual(head[1] - d.steerZ, .12799)
        self.assertEqual(len(signatures), len(keys))

    def test_forebody_stations_provenance_and_control_surfaces(self):
        from foreflow import profile, station, surface_height
        from research.modern.profile_check import stations
        from math import pi

        keys = selection(['2022', '2023', '2024', '2025', '2026'])
        self.assertEqual(len(keys), 30)
        curves, pivots, short = set(), set(), set()
        for key in keys:
            with self.subTest(key=key):
                d = car(key)
                fit = profile(key)
                for i in fit['refs']:
                    self.assertTrue(d.art['sources'][i]['sha256'])
                self.assertIn('·', fit['note'])
                # Allow 58 mm behind and 52 mm ahead of the camera station.
                self.assertTrue(208 <= fit['cameras'][0] <= 398)
                tip = d.noseY - d.form['tipSetback']
                if d.year == 2026:
                    pivots.add(tuple(fit['bearings']))
                else:
                    curves.add((tuple(fit['lead']), tuple(fit['exit'])))
                    self.assertEqual(len(fit['lead']), 12)
                    self.assertEqual(len(fit['exit']), 12)
                    self.assertTrue(all(5 < x < 15 for x in fit['gaps']))
                    if d.feature('first-slot'):
                        short.add(key)
                        self.assertGreater(d.wingY - tip, .11)
                    else:
                        self.assertLess(d.wingY - tip, .08)
                for lod in (0, 1, 2):
                    d.lod = lod
                    rings = d.guide['nose'] = stations(d, tip)
                    self.assertTrue(all(r[0] > q[0] for q, r in zip(rings, rings[1:])))
                    for row in rings[::4]:
                        y, w, low, high, _ = row
                        self.assertAlmostEqual(station(d, row, pi/2)[0], w)
                        self.assertAlmostEqual(station(d, row, 0.)[2], high)
                        self.assertAlmostEqual(station(d, row, pi)[2], low)
                        x, _, z = station(d, row, .84*pi)
                        self.assertAlmostEqual(surface_height(d, x, y), z, places=7)
        self.assertEqual((len(curves), len(pivots)), (24, 6))
        self.assertEqual(short, {
            '2022-alfa-romeo-c42', '2022-alpine-a522', '2022-aston-martin-amr22',
            '2022-haas-vf-22', '2022-mclaren-mcl36', '2023-haas-vf-23',
            '2024-aston-martin-amr24', '2024-ferrari-sf-24', '2024-haas-vf-24',
            '2024-mclaren-mcl38', '2024-mercedes-f1-w15',
        })

    def test_sources_and_uncertainty(self):
        obj = SimpleNamespace(id='sample')
        obs = dict(sources=['test'], spec={'width': [1800, 0]},
                   photo={'width': [1790, 15, 0], 'wheelbase': [3000, 42, 0]})
        dimensions(obj, obs)
        self.assertEqual(obj.evidence_type, dict(width='spec', wheelbase='photo'))
        self.assertEqual(obj.measurements, dict(width=1.8, wheelbase=3.0))
        self.assertAlmostEqual(obj.tolerance['wheelbase'], .042)
        with self.assertRaisesRegex(ValueError, 'source index'):
            dimensions(obj, {**obs, 'spec': {'width': [1800, -1]}})
        with self.assertRaisesRegex(ValueError, 'implausible'):
            dimensions(obj, {**obs, 'photo': {'wheelbase': [3000, 0, 0]}})
        with self.assertRaisesRegex(ValueError, 'inconsistent derivation'):
            dimensions(obj, {**obs, 'derived': {'length': [4500, 50, 0]},
                             'derivation': {'length': [[3000, 0], [1000, 0]]}})


class GroovedTyres(unittest.TestCase):
    """Keep the per-chassis measurements together across component boundaries."""

    @classmethod
    def setUpClass(cls):
        years = range(1998, 2010)
        cls.keys = set(selection([str(y) for y in years]))
        cls.sheets = {}
        for area in ('nose98', 'wing98', 'side98', 'upper98', 'rear98', 'instruments98'):
            cls.sheets[area] = {key: data for year in years for key, data in
                                load(HERE/'research'/area/f'{year}.json').items()}
        for part in ('pickups', 'mirrors'):
            cls.sheets[part] = load(HERE/'research'/'links98'/f'{part}.json')

    def test_only_new_cars_and_individual_profiles(self):
        self.assertEqual(len(self.keys), 93)
        for area, values in self.sheets.items():
            self.assertEqual(set(values), self.keys, area)
        # Compare actual geometry, never photo identifiers, badges or prose.
        for area, fields in (
                ('nose98', ('rows',)), ('wing98', ('loading', 'stays')),
                ('side98', ('breadth', 'intake', 'roll')),
                ('upper98', ('mouth', 'span', 'camera')),
                ('rear98', ('upper', 'panel', 'diffuser')),
                ('mirrors', ('casing', 'move', 'stay'))):
            profiles = {json.dumps([sheet[k] for k in fields], sort_keys=True)
                        for sheet in self.sheets[area].values()}
            self.assertEqual(len(profiles), len(self.keys), area)

    def test_installations_and_apertures(self):
        for key in sorted(self.keys):
            with self.subTest(key=key):
                year = INDEX[key]['year']
                side = self.sheets['side98'][key]
                rear = self.sheets['rear98'][key]
                mirrors = self.sheets['mirrors'][key]
                # The engine leaves the sidepod at the top or behind the
                # gearbox. Two sets of exhausts are never correct.
                self.assertNotEqual('pipe' in side, 'outlet' in rear)
                self.assertEqual('mirrorVane' in side, mirrors['stay'][0] == 'v')
                self.assertEqual('deck' in rear, year == 2009 and key != '2009-red-bull-rb5')
                w, h, r = mirrors['glass']
                self.assertGreaterEqual(w, 150 if year >= 2002 else 120)
                self.assertGreaterEqual(h, 50)
                self.assertTrue(0 < r <= 10)
                self.assertEqual(len(self.sheets['pickups'][key]['points']), 8)
                rows = self.sheets['nose98'][key]['rows']
                self.assertTrue(all(b[0] > a[0] for a, b in zip(rows, rows[1:])))
                self.assertTrue(all(w > 0 and h > z for _, w, z, h in rows))
                self.assertTrue(self.sheets['instruments98'][key]['refs'])

    def test_fixed_display_is_independent_of_control_shape(self):
        wheels = self.sheets['instruments98']
        self.assertTrue(wheels['1998-arrows-a19']['fixed'])
        self.assertFalse(wheels['1998-ferrari-f300']['fixed'])
        self.assertTrue(wheels['2007-mclaren-mp4-22']['fixed'])
        self.assertFalse(wheels['2009-mclaren-mp4-24']['fixed'])
        self.assertTrue(wheels['2009-red-bull-rb5']['fixed'])


class Curves(unittest.TestCase):
    def test_unequal_intervals_flat_and_sharp_steps(self):
        # The closest stations are just one millimetre apart.
        rows = [(.0, .45, .2), (.199, .55, .28), (.200, .720, .28),
                (.205, .720, .28), (.7, .969, .15), (1.15, .81, .10)]
        output = interpolate(rows, 20, extra=[.325])
        self.assertIn(.325, {p[0] for p in output})
        for row in rows:
            self.assertIn(row, output)
        for a, b in zip(rows, rows[1:]):
            for x, *fields in output:
                if a[0] <= x <= b[0]:
                    for v, p, q in zip(fields, a[1:], b[1:], strict=True):
                        self.assertTrue(min(p, q) - 1e-10 <= v <= max(p, q) + 1e-10)
        with self.assertRaisesRegex(ValueError, 'Non-monotone'):
            interpolate(rows + rows[-1:], 2)

    def test_forebody_station_retention_at_all_lods(self):
        model = SimpleNamespace(id='tub', floorZ=.045, guide={},
                                form={'chassisLoft': [[.5, 400, 180, 555, .38], [1, 320, 220, 520, .44]]})
        root = (1.65, .225, .225, .645, .42)
        end = (4.15, .045, .211, .240, .82)
        for lod in range(3):
            model.lod = lod
            model.level = lambda *levels: levels[model.lod]
            result = fair(model, [root, end], root[0], 3.4, end[0])
            self.assertEqual(result[0], root)
            self.assertEqual(result[-1], end)
            station = next(p for p in result if p[0] == 3.4)
            self.assertAlmostEqual(station[1], .160)
            self.assertAlmostEqual(station[3], .565)
            self.assertTrue(all(q[0] > p[0] for p, q in zip(result, result[1:])))
        model.form['chassisLoft'][-1][0] = .999
        with self.assertRaisesRegex(ValueError, 'cockpit stations'):
            fair(model, [root, end], root[0], 3.4, end[0])

    def test_cover_uses_reference_plane_and_season_specific_shoulders(self):
        def envelope(year, floor=.046):
            return Envelope(SimpleNamespace(year=year, floorZ=floor, backY=1.87))
        for year in (2004, 2019, 2020, 2022, 2023, 2025, 2026):
            a, b = envelope(year), envelope(year, .030)
            for x in a.stations:
                self.assertLessEqual(a.minimum(x), a.maximum(x))
                self.assertAlmostEqual(a.maximum(x) - b.maximum(x), .016)
        self.assertGreater(envelope(2020).minimum(.25), envelope(2019).minimum(.25))
        self.assertGreater(envelope(2026).minimum(.15), envelope(2025).minimum(.15))
        self.assertEqual(envelope(1994).stations, ())


class CompressedGeometry(unittest.TestCase):
    def test_extra_projection_is_independent_of_build_cover(self):
        envelope = dict(length=1810, margins={'side': -.04, 'roof': .04})
        probes = [dict(lod=n, cover=dict(envelope, projectedAreaMm2=44998.488)) for n in range(3)]
        check_cover(2020, probes, envelope)
        self.assertIn('projectedAreaMm2', probes[0]['cover'])
        with self.assertRaisesRegex(ValueError, 'cover changed'):
            check_cover(2021, probes, dict(envelope, length=1811))
        for area in (44990, 45100):
            probes[-1]['cover']['projectedAreaMm2'] = area
            with self.assertRaisesRegex(ValueError, 'projection LOD2'):
                check_cover(2020, probes, envelope)

    def exercise(self, *, nose=.04, contact=.05, side=940, wb=3400, width=1900,
                 delta=0, drift=0):
        measures = dict(width=width, length=wb + 1950 + delta, height=1090, wheelbase=wb,
                        trackFront=1530, trackRear=1470, front=1190, rear=760,
                        wingF=1800, wingR=1140, topR=902, tyreF=325, tyreR=415,
                        diamF=700, diamR=710)
        lateral = [-side, side]
        shape = dict(built={**measures, 'wingF': 1800 + drift}, lod=0, lateralMm=lateral)
        box = dict(warnings=0, triangles=124030, primitives=28,
                   dimensions=dict(contactMm=contact, witnessErrorMm=.02,
                                   values=measures, lateralMm=lateral),
                   profiles={name: dict(points=200, rmsMm=.015, maxMm=error)
                             for name, error in [('nose', nose), ('cowl', .07)]})
        return inspect_delivery(box, shape, rules(2026), 2026)

    def test_body_plane_is_not_a_tyre_boundary(self):
        self.assertEqual(self.exercise(width=1912)['width'], 1912)
        with self.assertRaisesRegex(ValueError, 'body lateral'):
            self.exercise(side=951)

    def test_damaged_delivery_cannot_pass(self):
        for message, changes in [('nose profile', dict(nose=.22)), ('tyre contact', dict(contact=-.3)),
                                 ('wheelbase', dict(wb=3401)), ('length sum', dict(delta=2)),
                                 ('wingF LOD0', dict(drift=.42))]:
            with self.subTest(message=message):
                with self.assertRaisesRegex(ValueError, message):
                    self.exercise(**changes)


if __name__ == '__main__':
    unittest.main()
