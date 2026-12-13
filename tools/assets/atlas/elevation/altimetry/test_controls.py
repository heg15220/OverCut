"""SRS §7.2 RF-3D-02/03/04 RNF-05/07. No network or staging writes."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import controls as alt


class NoShift:
    @staticmethod
    def transform(x, y, h, errcheck):
        return x, y, h


class Controls(unittest.TestCase):
    def test_require_high_and_canonical_digest(self):
        def beam(name, values):
            return dict(beam_name=name, series=[
                dict(name="Noise", photon_count=1, data=[[0, 0, 900]]),
                dict(name="High", photon_count=len(values), data=values),
            ])
        points = [[-36, 146, 180], [-36.1, 146, 181]]
        a, b = beam("gt1l", points), beam("gt1r", points)
        digest, rows = alt.select_high([a, b])
        self.assertEqual(len(rows["gt1l"]), 2)
        self.assertEqual(digest, alt.select_high([b, beam("gt1l", points[::-1])])[0])
        b["series"][1]["photon_count"] = 20
        with self.assertRaises(ValueError):
            alt.select_high([b])

    def test_block_gaps_outliers_and_edges(self):
        z = alt.np.arange(-4.0, 5.0)
        h = alt.np.full_like(z, 180)
        self.assertEqual(alt.quality(z, h), 0)
        self.assertIsNone(alt.quality(z + 4, h))
        self.assertIsNone(alt.quality(z * .5, h))
        self.assertIsNone(alt.quality(z, h + z * .15))
        h[0] += 4
        self.assertIsNone(alt.quality(z, h))

    def test_laser_centres_must_reach_the_axis(self):
        site = {"lat": -36, "lon": 146}
        track = alt.shp.LineString([[-10, 0], [10, 0]])
        region = track.buffer(5)
        def run(x, z):
            points = alt.np.column_stack((x, z))
            ll = points / alt.projection(-36) + [146, -36]
            triples = alt.np.column_stack((ll[:, ::-1], alt.np.full(len(points), 180.0)))
            return list(alt.crossings(site, track, region, triples, NoShift, NoShift))
        z = alt.np.arange(-9., 10.)
        hits = run(z * 0, z)
        self.assertEqual(len(hits), 1)
        self.assertEqual(hits[0]["s"], 10)
        self.assertEqual(hits[0]["ellipsoid"], 180)
        self.assertEqual(run(z, z * .01 + 2), [])
        self.assertEqual(run(z * 0, z + alt.np.where(z < 0, -6, 6)), [])

    def test_published_controls_and_granules(self):
        reviewed = alt.read(alt.HERE / "controls.json")
        sources = alt.read(alt.HERE / "inputs.json")
        self.assertEqual(set(reviewed), {"8", "40", "41", "105"})
        count = 0
        for number, rows in reviewed.items():
            orbits = sources[number]["passes"]
            self.assertEqual({row["granule"] for row in rows}, {o["granule"] for o in orbits})
            for row in rows:
                self.assertGreaterEqual(row["photons"], 6)
                self.assertLessEqual(row["mad"], .19)
                self.assertLess(abs(row["egm2008"] - row["ahd"]), .3)
                count += row["photons"]
        self.assertEqual(count, 324)


if __name__ == "__main__":
    unittest.main()
