"""RF-3D-02/03/04 RNF-02/03/05/07 §7.2. Isolated Marina Bay mesh checks."""
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

sys.dont_write_bytecode=True
ATLAS=Path(__file__).resolve().parents[1]
CACHE=ATLAS.parent/".cache"
sys.path.insert(0,str(ATLAS))
from atlasgeo import np, Venue
from venues import flyer


class FlyerTests(unittest.TestCase):
    def test_isolation(self):
        site=SimpleNamespace(id=154)
        flyer.prepare(site)
        self.assertEqual(flyer.build(site,None,{}),[])

    @unittest.skipUnless("bpy" in sys.modules,"requires Blender and Atlas cache")
    def test_clearance(self):
        import bpy
        from earthwork import Ground
        from pit.deck import Lane
        site=Venue(155)
        site.pit=Lane(site)
        site.ground=Ground(site)
        site.height=site.ground.height
        flyer.prepare(site)
        flyer.prepare(site)
        layer=bpy.data.collections.new("Flyer")
        bpy.context.scene.collection.children.link(layer)
        with tempfile.TemporaryDirectory(dir=CACHE) as folder:
            site.path=Path(folder)
            stats={}
            objects=flyer.build(site,layer,stats)
            self.assertEqual(flyer.build(site,layer,stats),[])
            r=stats["flyer"]
            print(r)
            self.assertEqual(r["capsules"],28)
            self.assertLess(r["triangles"],30000)
            self.assertGreater(r["clearanceM"],1.)
            high=0
            for item in objects:
                n=item["name"]
                xyz=np.fromfile(site.path/(n+".position"),"<f4").reshape(-1,3)
                tri=np.fromfile(site.path/(n+".index"),"<u4").reshape(-1,3)
                a,b,c=xyz[tri].transpose((1,0,2))
                self.assertTrue(np.all(np.linalg.norm(np.cross(a-b,a-c),axis=1)>1.e-6),n)
                if "skypark" not in n:
                    high=max(high,xyz[:,1].max())
            print(stats["skypark"])
            self.assertEqual(stats["skypark"]["towers"],3)
            self.assertAlmostEqual(high-r["baseM"],165.,delta=.1)


if __name__=="__main__":
    result=unittest.TextTestRunner(verbosity=2).run(
        unittest.defaultTestLoader.loadTestsFromTestCase(FlyerTests))
    if not result.wasSuccessful():
        raise AssertionError("Singapore Flyer regression")
