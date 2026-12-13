"""RF-3D-02/03 RNF-02/03/05 SRS §7.2. Run with the Atlas Python."""
from pathlib import Path
from types import SimpleNamespace
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from atlasgeo import np, shp, load, STAGE
from pit.front import RUN, facing


class FrontTests(unittest.TestCase):
    def setUp(self):
        line = shp.LineString([(0,-8),(300,-8)])
        self.site = SimpleNamespace(id=18, reserved=shp.box(0,-25,300,-17), pit=SimpleNamespace(
            route=line, mapped=True, guard=3.55, drive=line.buffer(3.55)))
        self.a,self.b = np.array([0.,0.]),np.array([281.,0.])

    def test_lane_side_only(self):
        self.assertEqual(facing(self.site,self.a,self.b)[3],1.4)
        self.assertIsNone(facing(self.site,self.b,self.a))
        self.assertIsNone(facing(self.site,self.a,self.b*.3))
        self.site.pit.mapped = False
        self.assertIsNone(facing(self.site,self.a,self.b))

    def test_no_contact_at_end_of_a_long_wall(self):
        self.site.reserved = shp.box(273,-3,294,-.4)
        self.assertIsNone(facing(self.site,self.a,self.b))
        self.site.reserved = shp.box(0,-25,300,-17)
        self.site.pit.route = shp.LineString([(0,-8),(230,-8),(281,-3.9)])
        self.assertIsNone(facing(self.site,self.a,self.b))

    @unittest.skipUnless((STAGE/"scene/18/blender.json").exists(),"requires Atlas scenes")
    def test_all_surveyed_elevations(self):
        for i in RUN:
            with self.subTest(id=i):
                stats = load(STAGE/f"scene/{i}/blender.json")["stats"]
                self.assertEqual(stats["pit"]["kind"],"survey")
                runs = stats["pitFront"]["runs"]
                self.assertGreater(len(runs),0)
                for r in runs:
                    self.assertGreaterEqual(r["laneClearanceM"],3.8)
                    self.assertLessEqual(r["projectionM"],1.4)
                    self.assertGreaterEqual(r["spanM"],RUN[i])
                if i in (18,29,48):
                    self.assertEqual([r["modules"] for r in runs],[{18:29,29:35,48:50}[i]])


if __name__=="__main__":
    unittest.main()
