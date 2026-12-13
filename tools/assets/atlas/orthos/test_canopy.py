"""SRS §7.2 RF-3D-01/03 RNF-02/03/04/05/07. Offline spatial regression tests."""
import json
import os
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from atlasgeo import STAGE, Venue, cv, shp
from orthos.canopy import (EMPTY, PRODUCTION, REGISTRY, SOURCE, SITES, date_footprints,
                           digest, header, keys, load_canopy, np, save)


class CoverageTest(unittest.TestCase):
    def test_quadkey_seam_in_rudskogen(self):
        # The western strip crosses 11.25 E. Neither side may disappear.
        self.assertEqual(list(keys([1251697,8258125,1255143,8261576])), ["120021331","120030220"])
        self.assertEqual(list(keys([16158538,-4573904,16161375,-4571055])), ["311223130"])
        self.assertEqual(len(set(SITES)), 23)
        self.assertTrue({154,155,156,157}.issubset(SITES))
        self.assertNotIn(116, SITES)

    def test_source_geometry_and_dates_must_match(self):
        def patch(x, date):
            ring = [[x,0],[x,1],[x+1,1],[x+1,0],[x,0]]
            return dict(type="Feature", properties=dict(acq_date=date),
                        geometry=dict(type="Polygon", coordinates=[ring]))
        data = dict(type="FeatureCollection", features=[patch(1,"2018-02-02"),patch(-1,"2019-10-19")])
        query = [1.1,.1,1.3,.7]
        self.assertEqual(date_footprints(json.dumps(data).encode(),query),["2018-02-02"])
        data["features"][0]["properties"].clear()
        with self.assertRaises(ValueError):
            date_footprints(json.dumps(data).encode(),query)
        with self.assertRaises(ValueError):
            header(b"II*\x00")


class RegistrationTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.site = SimpleNamespace(id=40, x=-1, z=-1, size=2, lon=145., lat=-37.)
        self.raw = bytes([0,5,30,EMPTY])
        self.meta = dict(id=40, x=-1, z=-1, size=2, n=2, origin=[145.,-37.],
                         spacingM=1, nodata=EMPTY, source=SOURCE, sha256=digest(self.raw))
        (self.root/"40.u8").write_bytes(self.raw)
        save(self.root/"40.json",self.meta)

    def test_centres_south_positive_and_missing_values(self):
        values = load_canopy(self.site,4,self.root)
        self.assertEqual(values.dtype,np.float32)
        np.testing.assert_array_equal(values,np.array([
            [0,0,5,5],[0,0,5,5],[30,30,-9999,-9999],[30,30,-9999,-9999]]))

    def test_revised_track_frame_never_moves_the_observations(self):
        self.site.x -= 1
        self.site.z += 1
        values = load_canopy(self.site,2,self.root)
        np.testing.assert_array_equal(values,np.array([[-9999,30],[-9999,-9999]]))

    def test_invalid_fingerprint_and_datum_rejected(self):
        self.site.lon += .001
        with self.assertRaises(ValueError):
            load_canopy(self.site,2,self.root)
        self.site.lon = 145.
        (self.root/"40.u8").write_bytes(bytes([0,5,31,EMPTY]))
        with self.assertRaises(ValueError):
            load_canopy(self.site,2,self.root)

    def test_missing_optional_layer(self):
        self.site.id = 116
        self.assertIsNone(load_canopy(self.site,2,self.root))
        (self.root/"116.u8").write_bytes(self.raw)
        with self.assertRaises(ValueError):
            load_canopy(self.site,2,self.root)


@unittest.skipUnless(os.environ.get("ATLAS_CHECK_CANOPY") == "1", "Requires installed Geo inputs")
class InstalledCoverageTest(unittest.TestCase):
    def test_all_canopy_grids_registered_and_credited(self):
        for number in SITES:
            with self.subTest(site=number):
                site = Venue(number,with_returns=False)
                data = json.loads((PRODUCTION/f"{number}.json").read_bytes())
                self.assertEqual(data["url"],REGISTRY)
                self.assertEqual(data["license"],"CC BY 4.0")
                self.assertIn("Maxar",data["credit"])
                self.assertTrue(data["files"])
                for item in data["files"]:
                    self.assertTrue(item["dates"])
                    for kind in ("date","header","row"):
                        self.assertRegex(item[kind+"Sha256"],r"^[a-f0-9]{64}$")
                grid = load_canopy(site,round(site.size))
                self.assertIsNotNone(grid)
                known = grid >= 0
                self.assertGreater(known.mean(),.95)
                self.assertTrue(3 <= grid.max() < 120)
                if known.all() and site.size == data["size"]:
                    self.assertAlmostEqual((grid>=3).mean(), data["canopyFraction3m"],places=5)
                # Registration diagnostic for a narrow centre corridor. A
                # canopy may really overhang a small portion of the circuit.
                line = np.int32(np.rint(site.frames[:,:2]-site.origin-.5))
                corridor = np.zeros(grid.shape,"u1")
                cv.polylines(corridor,[line],False,1,7)
                self.assertLess(float((grid[corridor == 1] >= 3).mean()),.05)


@unittest.skipUnless(os.environ.get("ATLAS_CHECK_CROWNS") == "1", "Requires compiled survey.json")
class GeneratedCrownsTest(unittest.TestCase):
    def test_predictions_remain_separate_and_clear_of_racing_surface(self):
        for number in SITES:
            with self.subTest(site=number):
                result = json.loads((STAGE/f"scene/{number}/survey.json").read_bytes())
                self.assertEqual(result["sources"]["canopy"],
                                 digest((PRODUCTION/f"{number}.json").read_bytes()))
                trees = result["trees"]
                self.assertTrue(trees)
                self.assertEqual(sum(t[9] for t in trees),result["estimatedCanopyHeights"])
                self.assertFalse(any(t[8] and t[9] for t in trees))
                site = Venue(number,with_returns=False)
                centres = shp.points(np.array([t[:2] for t in trees]))
                radii = np.array([t[4]/2 for t in trees])
                clear = shp.distance(site.track,centres)-site.width/2-radii
                self.assertGreater(float(clear.min()),0)


if __name__ == "__main__":
    unittest.main()
