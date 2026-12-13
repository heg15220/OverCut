"""SRS §7.2 RF-3D-02/03/04 RNF-02/03/05/07. Isolated Atlas 31 mesh tests."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from types import SimpleNamespace

sys.dont_write_bytecode = True
ATLAS = Path(__file__).resolve().parents[1]
CACHE = ATLAS.parent / ".cache"
sys.path[:0] = [str(ATLAS),str(CACHE/"atlas-libs"),str(CACHE/"atlas-ortho-libs")]
from atlasgeo import Venue, np
from venues import jerez_stands as meta


class TestJerezStand(unittest.TestCase):
    def test_skip_missing_data(self):
        for site in [SimpleNamespace(id=30),SimpleNamespace(id=31,lidar=SimpleNamespace(present=False))]:
            meta.prepare(site)
            self.assertEqual(meta.build(site,None,{},[]),[])

    @unittest.skipUnless((CACHE/"atlas-lidar/31.json").exists(),"requires Atlas 31 cache")
    def test_fit_and_registration(self):
        site = Venue(31)
        site.lon += .001
        meta.prepare(site)
        self.assertFalse(hasattr(site,"jerez_meta"))
        site.lon = -6.03417
        count = len(list(site.parts(("grandstand",))))
        meta.prepare(site)
        meta.prepare(site)
        self.assertEqual(len(list(site.parts(("grandstand",)))),count-1)
        bank,roof,_ = site.jerez_meta
        self.assertGreater(bank["samples"],1200)
        self.assertGreater(roof["samples"],600)
        self.assertLess(max(roof["p95M"],bank["p95M"]),.3)
        self.assertAlmostEqual(bank["plane"][1],.48,2)
        self.assertAlmostEqual(roof["plane"][1],-.093,2)

    @unittest.skipUnless("bpy" in sys.modules,"run with Blender 5.2")
    def test_seating_and_mesh_streams(self):
        import bpy
        from earthwork import Ground
        import stands as seating
        site = Venue(31)
        frames = site.frames.copy()
        features = json.dumps(site.context["features"])
        site.ground = Ground(site)
        site.height = site.ground.height
        meta.prepare(site)
        with tempfile.TemporaryDirectory(dir=CACHE,prefix="jerez-stand-test-") as tmp:
            site.path = Path(tmp)
            layer = bpy.data.collections.new("Jerez isolated")
            bpy.context.scene.collection.children.link(layer)
            stats = {}
            _,stands = seating.build(site,layer,stats)
            count = len(stands)
            groups = meta.build(site,layer,stats,stands)
            self.assertEqual(meta.build(site,layer,stats,stands),[])
            self.assertEqual(json.dumps(site.context["features"]),features)
            np.testing.assert_array_equal(frames,site.frames)
            survey = stats["jerezStands"]
            json.dumps(survey,allow_nan=False)
            self.assertGreater(survey["clearanceM"],2.9)
            self.assertGreater(survey["centerlineGapM"],15.5)
            self.assertLess(survey["triangles"],40000)
            self.assertEqual(len(groups),3)
            self.assertEqual(len(stands),count+10)
            self.assertEqual(sum(v["seats"] for v in stands[count:]),survey["seats"])
            self.assertEqual(len(set(v["id"] for v in stands)),len(stands))
            for stand in stands[count:]:
                self.assertFalse(stand["roof"])
                self.assertEqual(stand["rows"],12)
                self.assertAlmostEqual(stand["profile"][2],survey["rowRiseM"])
                for cut in stand["slices"]:
                    self.assertAlmostEqual(cut["b"]["y"]-cut["f"]["y"],stand["profile"][-1],delta=.0011)
            for group in groups:
                v = np.fromfile(site.path/(group["name"]+".position"),"<f4").reshape(-1,3)
                idx = np.fromfile(site.path/(group["name"]+".index"),"<u4").reshape(-1,3)
                a,b,c = v[idx].transpose((1,0,2))
                area = np.linalg.norm(np.cross(a-b,a-c),axis=1)*.5
                self.assertTrue(np.all(np.isfinite(area)&(area>1e-6)))
                _,points = np.unique(v,axis=0,return_inverse=True)
                faces = np.sort(points.ravel()[idx],axis=1)
                self.assertEqual(len(np.unique(faces,axis=0)),len(idx))
            print(json.dumps(survey,ensure_ascii=True))


if __name__=="__main__":
    result = unittest.TextTestRunner(verbosity=2).run(
        unittest.defaultTestLoader.loadTestsFromTestCase(TestJerezStand))
    if not result.wasSuccessful():
        raise AssertionError("Jerez stand regressions")
