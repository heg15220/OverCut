"""RF-3D-02/03/04 RNF-02/03/05/07 §7.2. Jerez in a separate Blender scene."""
from pathlib import Path
import tempfile
import sys
import unittest

sys.dont_write_bytecode = True
ATLAS = Path(__file__).resolve().parents[1]
CACHE = ATLAS.parent / ".cache"
sys.path[:0] = [str(ATLAS),str(CACHE/"atlas-libs"),str(CACHE/"atlas-ortho-libs")]
from atlasgeo import np, Venue
from venues import jerez


class TestJerez(unittest.TestCase):
    def test_isolation(self):
        class Site:
            id = 29
        jerez.prepare(Site())
        self.assertEqual(jerez.build(Site(),None,{},[]),[])
        self.assertAlmostEqual(jerez.LENGTH,303.31,delta=.01)

    def test_only_inferred_crowns_over_control_are_removed(self):
        from types import SimpleNamespace
        site = SimpleNamespace(id=31,lidar=SimpleNamespace(present=True,historic=False))
        tree = [93.59,-227.34,-.7,12.96,6.19,"broad","#3b5445","grove"]
        mapped = [*tree[:-1],"point"]
        distant = [417.03,-519.84,*tree[2:]]
        self.assertEqual(jerez.filter_trees(site,[tree,mapped,distant]),[mapped,distant])

    @unittest.skipUnless("bpy" in sys.modules,"requires Blender and PNOA site 31")
    def test_mesh(self):
        import bpy
        import architecture
        from earthwork import Ground
        from pit.deck import Lane
        site = Venue(31)
        site.pit = Lane(site)
        site.ground = Ground(site)
        site.height = site.ground.height
        n = len(site.context["features"])
        jerez.prepare(site)
        jerez.prepare(site)
        self.assertEqual(len(site.context["features"]),n-1)
        with tempfile.TemporaryDirectory(dir=CACHE) as folder:
            site.path = Path(folder)
            architecture.cladding(site)
            layer = bpy.data.collections.new("Jerez check")
            bpy.context.scene.collection.children.link(layer)
            stats = dict(buildings=0,garages=0)
            out = jerez.build(site,layer,stats,[])
            self.assertEqual(jerez.build(site,layer,stats,[]),[])
            info = stats["jerez"]
            self.assertLess(info["triangles"],25000)
            self.assertGreater(info["clearance"]["pitAxisM"],5.4)
            self.assertGreater(info["clearance"]["trackAxisM"],19)
            self.assertAlmostEqual(info["roofLevelsM"]["terrace"],9.77,delta=.03)
            self.assertAlmostEqual(info["roofLevelsM"]["office"],19.27,delta=.03)
            # Compare actual triangles with the existing tower, bridge and disc.
            import landmarks
            from mathutils.bvhtree import BVHTree
            record = next(r for r in landmarks.records(site) if r["kind"]=="saucer")
            groups = landmarks.batches()
            landmarks.saucer(landmarks.Detail(site,record,groups))
            ovni = [BVHTree.FromPolygons(group.verts,np.array(group.tris).reshape(-1,3),
                                         all_triangles=True)
                    for group in groups.values() if group.verts]
            for batch in out:
                name = batch["name"]
                v = np.fromfile(site.path/(name+".position"),"<f4").reshape(-1,3)
                idx = np.fromfile(site.path/(name+".index"),"<u4").reshape(-1,3)
                a,b,c = v[idx].transpose((1,0,2))
                self.assertTrue(np.all(np.linalg.norm(np.cross(a-b,a-c),axis=1)>1.e-6))
                tree = BVHTree.FromPolygons(v[:,[0,2,1]],idx,all_triangles=True)
                self.assertFalse(any(tree.overlap(part) for part in ovni),name)
                if name.endswith("plates"):
                    self.assertEqual(len(idx),86)
                if name.endswith("shutters"):
                    self.assertEqual(len(idx),172)


if __name__=="__main__":
    result = unittest.TextTestRunner(verbosity=2).run(
        unittest.defaultTestLoader.loadTestsFromTestCase(TestJerez))
    if not result.wasSuccessful():
        raise AssertionError("Jerez regressions")
