"""RF-SIM-12 RF-3D-02/03 RNF-05/07 §7.2. Dirt oval infield controls."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from atlasgeo import STAGE, Venue, np, shp
from pit import photo
from pit.photo_extra import CONTROL
from pit.registry import Road, active_source, length, normal, register
from pit.pack import compact


class InfieldControls(unittest.TestCase):
    def test_control_coverage_and_provenance(self):
        self.assertEqual(set(CONTROL),{39,79,80,88,91})
        for i,control in CONTROL.items():
            with self.subTest(id=i):
                self.assertEqual(photo.CONTROL[i],control)
                revision,flights,guide,(start,end),points = control
                self.assertRegex(revision,r"^[0-9a-f]{16}$")
                self.assertTrue(flights)
                self.assertTrue(guide.startswith("https://"))
                self.assertGreaterEqual(end-start,78)
                self.assertTrue(shp.LineString(points).is_simple)
                self.assertTrue(np.all(np.asarray(points)[:,1]<0))

    @unittest.skipUnless((STAGE/"scene/39/frames.json").exists(),"requires Atlas survey inputs")
    def test_registered_frontage_and_clearance(self):
        for i,(revision,flights,guide,front,_) in CONTROL.items():
            with self.subTest(id=i):
                site = Venue(i,False)
                self.assertEqual(site.site["revision"],revision)
                self.assertEqual({f["id"] for f in site.ortho["flights"]},set(flights))
                self.assertIn(guide,active_source(site)["sources"])
                result = register(site)
                self.assertEqual((result["kind"],result["side"]),("survey",-1))
                self.assertEqual(compact(result),compact(register(site)))
                a,b = result["boxStartM"],result["boxEndM"]
                np.testing.assert_allclose(np.array([a,b])-result["lineM"],front,atol=.002)
                q = np.array(result["points"])
                d = length(q)
                road = Road(site)
                lap,lateral = road.project(q)
                self.assertEqual(np.count_nonzero(np.diff(lap)<-road.total/2),1)
                self.assertGreater(-lateral[(d>=a)&(d<=b)].max(),road.half+4)
                curvature = np.linalg.norm(np.gradient(normal(q),d,axis=0),axis=1)
                self.assertLess(float(curvature.max()),.10)
                strip = shp.LineString(q).buffer(3.75)
                for _,area in site.parts(("building","canopy","grandstand")):
                    self.assertFalse(strip.intersects(area))

    @unittest.skipUnless((STAGE/"scene/39/frames.json").exists(),"requires Atlas survey inputs")
    def test_reject_stale_origin(self):
        site = Venue(39,False)
        site.site["revision"] = "stale"
        with self.assertRaisesRegex(ValueError,"older lap"):
            register(site)


if __name__=="__main__":
    unittest.main()
