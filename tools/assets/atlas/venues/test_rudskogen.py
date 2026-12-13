"""RF-3D-02/03 RNF-05/07 §7.2. Run with Blender in background for full QA."""
import os
from pathlib import Path
import sys
import unittest

sys.dont_write_bytecode = True
ATLAS = Path(__file__).resolve().parents[1]
CACHE = ATLAS.parent / ".cache"
sys.path[:0] = [str(ATLAS),str(CACHE/"atlas-libs"),str(CACHE/"atlas-ortho-libs")]
from atlasgeo import np, Venue
from venues import rudskogen as venue


class TestCrossings(unittest.TestCase):
    def test_isolated_and_not_built_twice(self):
        class Site:
            id = 54
        self.assertEqual(venue.build(Site(),None,{}),[])
        Site.id = 37
        self.assertEqual(venue.build(Site(),None,{"rudskogen":{}}),[])

    def test_separate_locations(self):
        for pair,distance in ((venue.FOOT,61.41),(venue.SIGN,21.40)):
            self.assertAlmostEqual(float(np.linalg.norm(np.subtract(*pair))),distance,delta=.03)
        self.assertGreater(venue.SIGN[0][1]-venue.FOOT[1][1],30)
        self.assertTrue(any("gatebil.no" in url for url in venue.SOURCES))
        self.assertIn("CC BY 4.0",venue.LICENSE)
        self.assertIn("Kartverket",venue.CREDIT)

    @unittest.skipUnless(os.getenv("ATLAS_CHECK_RUDSKOGEN")=="1","requires 2025 source DSM")
    def test_observed_top_elevations(self):
        comparison = venue.compare(CACHE/"atlas-remote-qa13"/"pit37-295026.tif")
        self.assertAlmostEqual(comparison["bridge"]["medianTopM"],10.599,delta=.01)
        self.assertAlmostEqual(comparison["finish"]["medianTopM"],6.458,delta=.01)

    @unittest.skipUnless("bpy" in sys.modules,"requires Blender and venue 37")
    def test_exported_mesh_and_clearances(self):
        import bpy
        from earthwork import Ground
        site = Venue(37)
        site.ground = Ground(site)
        site.height = site.ground.height
        # The builder emits binary attributes to site.path. Redirect all of
        # them before creating any batches to leave the shared scene intact.
        site.path = CACHE/"atlas-remote-qa13"/"blender-crossings"
        site.path.mkdir(parents=True,exist_ok=True)
        layer = bpy.data.collections.new("Rudskogen check")
        bpy.context.scene.collection.children.link(layer)
        stats = {}
        outputs = venue.build(site,layer,stats)
        self.assertEqual({o["name"] for o in outputs},
            {"atlas-rudskogen-"+s for s in ("finish","bridge","panels","deck","name")})
        self.assertEqual(site.lidar.measured,{})
        info = stats["rudskogen"]
        self.assertLess(info["triangles"],5300)
        self.assertGreater(info["clearance"]["roadM"],5.)
        self.assertGreater(info["clearance"]["pitM"],5.)
        self.assertGreater(info["clearance"]["minLowStructureFromPitAxisM"],3.75)
        self.assertGreater(info["clearance"]["minLowStructureFromRoadEdgeM"],.45)
        for out in outputs:
            name = out["name"]
            v = np.fromfile(site.path/(name+".position"),dtype="<f4").reshape(-1,3)
            idx = np.fromfile(site.path/(name+".index"),dtype="<u4").reshape(-1,3)
            self.assertEqual(len(idx),out["triangles"])
            a,b,c = v[idx].transpose((1,0,2))
            area = np.linalg.norm(np.cross(a-b,a-c),axis=1)*.5
            self.assertTrue(np.all(np.isfinite(area)&(area>1e-6)))
            if name.endswith("name"):
                # The removable sign is one face on the timing truss. Its
                # lower edge must be above the roadway and its two complete
                # triangles must cover the 12.8 x 1.2 m lettering rectangle.
                self.assertEqual(len(idx),2)
                self.assertAlmostEqual(float(area.sum()),12.8*1.2,delta=.01)
                self.assertAlmostEqual(float(v[:,1].min()),5.2,delta=.01)
                self.assertAlmostEqual(float(v[:,1].max()),6.4,delta=.01)
            if name.endswith("finish"):
                p,q = np.array(venue.PIT)
                normal = np.array([q[1]-p[1],p[0]-q[0]])/np.linalg.norm(q-p)
                self.assertGreater(np.abs((v[:,[0,2]]-p)@normal).min(),3.75)
                self.assertAlmostEqual(float(v[:,1].max()),6.45,delta=.01)
                self.assertTrue(np.all(v[(v[:,0]>98)&(v[:,2]<103),1]>4.7))
            if name.endswith("bridge"):
                self.assertAlmostEqual(float(v[:,1].max()),10.59,delta=.01)


if __name__=="__main__":
    result = unittest.TextTestRunner(verbosity=2).run(
        unittest.defaultTestLoader.loadTestsFromTestCase(TestCrossings))
    if not result.wasSuccessful():
        raise AssertionError("Rudskogen crossing regressions")
