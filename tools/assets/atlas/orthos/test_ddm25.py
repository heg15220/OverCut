"""RF-3D-02/03 RNF-05/07 SRS §7.2. Check pixel centres, orientation and source identity."""
import json
import os
import unittest

from ddm25 import META, OUTPUT, SHA, SOURCE, digest, np, read_tile, sample


class TestBareEarth(unittest.TestCase):
    def setUp(self):
        # South increases by 10 m per pixel, east by 2.5 m per pixel.
        self.tile = np.array([[180.1, 182.6, 185.1],
                              [190.1, 192.6, 195.1],
                              [200.1, 202.6, 205.1]])

    def query(self, east, north):
        return sample(self.tile, np.asarray(east), np.asarray(north))

    def test_exact_native_centres_and_fractional_station(self):
        actual = self.query([648010, 648035, 648015], [255990, 255965, 255977.5])
        np.testing.assert_allclose(actual, [180.1, 192.6, 185.6], rtol=0, atol=1e-8)

    def test_no_wrap_clamp_or_extrapolation(self):
        for east, north in ((648009.9, 255990), (648010, 255990.1),
                            (648060, 255990), (648010, 255940)):
            with self.subTest(east=east, north=north), self.assertRaisesRegex(ValueError, "outside DEM"):
                self.query(east, north)

    def test_never_mix_voids_into_road(self):
        for bad in (0., -9999., np.nan, np.inf, 65535.):
            self.tile[1, 1] = bad
            with self.subTest(bad=bad), self.assertRaisesRegex(ValueError, "Invalid DDM25"):
                self.query(648015, 255985)

    @unittest.skipUnless(os.getenv("ATLAS_CHECK_DDM") == "1", "requires the original Lechner archive")
    def test_real_tile_and_local_grid(self):
        tile, tile_sha = read_tile()
        self.assertEqual(tile.shape, (640, 960))
        meta = json.loads((OUTPUT/"53.json").read_bytes())
        self.assertEqual((meta["source"], meta["license"], meta["crs"]), (SOURCE, "CC BY 4.0", "EPSG:23700"))
        self.assertIn(META, meta["urls"])
        self.assertEqual((meta["sourceSpacingM"], meta["size"], meta["n"]), (25, 2210, 442))
        self.assertEqual(meta["inputs"][0]["tileSha256"], tile_sha)
        self.assertEqual(meta["inputs"][0]["sha256"], SHA)
        path = OUTPUT/"53.dem"
        self.assertEqual(digest(path), meta["sha256"])
        data = np.fromfile(path, dtype="<f4").reshape((442, 442))
        self.assertTrue(np.all((data > 169.) & (data < 325.)))
        np.testing.assert_allclose(data[[93, 221, 332], [121, 221, 313]],
                                   [180.362, 201.621, 257.000], rtol=0, atol=.05)


if __name__ == "__main__":
    unittest.main()
