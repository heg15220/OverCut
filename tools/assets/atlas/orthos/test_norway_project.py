"""SRS §7.2 RF-3D-02/03 RNF-05/07. NDH project registration and coverage."""
from types import SimpleNamespace
import json
import os
import unittest
from urllib.parse import parse_qs, urlparse

from norway_project import (BOUNDS, NUMBER, PROJECT, ROOT, aggregate, digest, export_url,
                            mosaic, np, register, source_ids, tiles, uv)


class TestProject(unittest.TestCase):
    def setUp(self):
        self.features = [{"attributes":dict(OBJECTID=i, TYPE="1", TILGANG="1",
            LAS_PROJECT_ID=NUMBER, LOWPS=.25, OPPLOSNING=.25, NAME=PROJECT,
            PUNKTTETTHET=5, AARSTALL=2022, SISTEFLYDATO=1659052800000)} for i in (27,19)]

    def test_only_matched_native_tiles(self):
        lower = dict(self.features[0]["attributes"], LOWPS=.75, OBJECTID=9)
        catalog = dict(features=self.features+[dict(attributes=lower)])
        ids = source_ids(catalog)
        self.assertEqual(ids,[19,27])
        args = parse_qs(urlparse(export_url("DTM",next(tiles()),ids)).query)
        rule = json.loads(args["mosaicRule"][0])
        self.assertEqual(rule["mosaicMethod"],"esriMosaicLockRaster")
        self.assertEqual(rule["lockRasterIds"],ids)
        self.assertEqual(args["size"],["2560,2560"])
        self.assertEqual(args["imageSR"],["25833"])
        for attr,bad in (("TILGANG","2"),("TYPE","2"),("AARSTALL",2023),
                         ("LOWPS",.75),("LAS_PROJECT_ID",14)):
            with self.subTest(attr=attr), self.assertRaises(ValueError):
                row = dict(self.features[0]["attributes"], **{attr:bad})
                source_ids(dict(features=[self.features[1],dict(attributes=row)]))

    def test_exact_native_centres_and_axis_direction(self):
        west,south,east,north = BOUNDS
        u,v = uv(np.array([west+.125,west+.375]),np.array([north-.125,north-.625]))
        np.testing.assert_array_equal(u,[0,1])
        np.testing.assert_array_equal(v,[0,2])
        for x,y in ((west,north-.5),(east,north-.5),(west+.5,south),(west+.5,north)):
            with self.assertRaises(ValueError):
                uv(np.array([x]),np.array([y]))
        self.assertEqual(sum((c-a)*(d-b) for a,b,c,d in tiles()), (east-west)*(north-south))

    def test_slope_and_sharp_edges(self):
        z,x = np.indices((4,12))
        surface = (10+x+2*z).astype("f4")
        # A single bad sample cannot move the road. Half-covered cells
        # retain a real eave elevation. Minority support cannot grow a roof.
        above = np.zeros_like(surface)
        above[0,0] = 100
        above[:,4:6] = 7
        above[:,8] = 9
        ground,height = aggregate(surface,above)
        np.testing.assert_array_equal(ground,[[14.5,18.5,22.5]])
        np.testing.assert_array_equal(height,[[0,7,0]])

    def test_road_deck_registration_and_bad_control(self):
        z,x = np.indices((40,40))
        dtm = (160+x*.125+z*.25).astype("f4")
        i = np.arange(280)%32
        trace = np.column_stack((i+.5,i+.5,i*.375-.125))
        site = SimpleNamespace(site={"heightBase":160},frames=trace,origin=np.zeros(2))
        self.assertEqual(register(site,dtm),(.125,0))
        for coord in ((8.5,7.5,6.),(-1,1,1)):
            with self.assertRaises(ValueError):
                trace[0] = coord
                register(site,dtm)

    @unittest.skipUnless(os.getenv("ATLAS_CHECK_NDH")=="1","requires NDH project and candidate")
    def test_original_project_and_candidate(self):
        dtm,objects,manifest = mosaic(ROOT/"raw")
        self.assertEqual(len(manifest["files"]),8)
        self.assertEqual(dtm.shape,(5116,5116))
        self.assertEqual(objects.shape,dtm.shape)
        self.assertTrue(np.all((dtm>90)&(dtm<250)))
        self.assertTrue(np.all((objects>=0)&(objects<31)))
        folder = ROOT/"candidate"/"atlas-lidar"
        meta = json.loads((folder/"54.json").read_bytes())
        self.assertEqual((meta["license"],meta["projectId"],meta["date"]),("CC BY 4.0",5922,2022))
        self.assertEqual((meta["n"],meta["sourceSpacingM"],meta["spacingM"]),(1200,.25,1))
        self.assertFalse(meta["hasClasses"])
        self.assertLess(abs(meta["verticalOffsetM"]),.03)
        for suffix,field in (("ground","groundSha256"),("f32","sha256")):
            path = folder / ("54."+suffix)
            self.assertEqual(digest(path),meta[field])
            values = np.fromfile(path,dtype="<f4")
            self.assertEqual(values.size,1440000)
            self.assertTrue(np.all(np.isfinite(values)&(values!=meta["nodata"])))
        # A rebuild on cross-sections that already use the NDH product must
        # produce the exact same elevation field as the first registration.
        self.assertEqual(meta["groundSha256"],
                         "2de07b4004ed0d6e778e246d93cc7176d4d3e03e6f990825baca142e8c416f52")


if __name__ == "__main__":
    unittest.main()
